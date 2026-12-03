// Stuntbahn klassik mit dem F&F-Zeichner (Schalter ?ff=1, Probe S2 „fahrbar“).
// Physik, Eingabe (Tastatur, Touch-Tasten), Verfolgerkamera, Oberfläche und Ton bleiben klassik; das Bild kommt vom
// Fast-&-Fable-Renderer im Fremdmodus (ff/proto/B4 + B5 + S1/S2), der in einem iframe gleichen Ursprungs läuft:
//   - F&F setzt hunderte Kurz-Globals, eigenes CSS und eigene Tasten-Listener – im iframe stört das klassik nicht.
//   - Das iframe liegt bildfüllend über dem (unbenutzten) klassik-Canvas #c und unter der Oberfläche #ui; es nimmt keine
//     Zeiger-Ereignisse und keinen Fokus an (pointer-events none, inert), Tasten und Touch gehen also an klassik.
//   - Je Bild ruft klassik (main.js drawFrame) synchron S2.frame im iframe auf: Kamera (three.js-Werte), Auto-Pose
//     (interpoliert wie carVis.sync) und Räder, umgerechnet in src/ff/ffmathe.js (Node-Probe: ff/proto/S2/node_check.mjs).
// Die F&F-Welt ist vorgebaut (ff/proto/S2/build.mjs) und gilt nur für die Strecke KEY; jede andere Strecke zeichnet klassik
// wie gewohnt (Rückfall). Ohne ?ff=1 wird diese Datei nicht geladen.
// URL: ffsrc= Seite (Standard ff/proto/S2/out/index.html), ffkey= Strecken-Schlüssel der Welt, ffq= F&F-Preset 0..3,
//      ffscale= interne Auflösung 0,3..1, fflook= F&F-LOOK 0..12, ffaa=0 (TAA aus), ffsync=0 (kein 1-Pixel-Warten),
//      fftrees= Anteil Bäume, fffps= Bildrate deckeln (z. B. 30; 0 = jedes Bild), ffmodell= F&F-Automodell 0..5.
import { koerper, radPlan, raeder, kamera, lackLinear } from './ffmathe.js';

export function ffStart(ctx) {
  const P = ctx.params;
  const KEY = P.get('ffkey') || '4711-2-gp';
  const SRC = P.get('ffsrc') || 'ff/proto/S2/out/index.html';
  const FPS = Math.max(0, +(P.get('fffps') || 0));
  const MODELL = P.has('ffmodell') ? Math.max(0, Math.min(5, +P.get('ffmodell') | 0)) : 0;
  const fq = new URLSearchParams();
  for (const [a, b] of [['ffq', 'q'], ['ffaa', 'aa'], ['ffscale', 'scale'], ['fflook', 'look'], ['ffsync', 'sync'], ['fftrees', 'trees']]) if (P.has(a)) fq.set(b, P.get(a));

  const ifr = document.createElement('iframe');
  ifr.id = 'ffbild';
  ifr.title = 'F&F-Zeichner';
  ifr.src = SRC + (fq.toString() ? '?' + fq : '');
  ifr.setAttribute('aria-hidden', 'true');
  ifr.setAttribute('inert', '');
  ifr.tabIndex = -1;
  ifr.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;border:0;margin:0;padding:0;display:block;pointer-events:none;background:#0e1116';
  ctx.canvas.after(ifr);   // über #c (wird im ff-Modus nicht gezeichnet), unter #ui
  const lab = document.createElement('div');
  lab.id = 'fflabel';
  lab.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);padding:5px 12px;border-radius:8px;background:#000b;color:#fff;font:600 13px system-ui,sans-serif;pointer-events:none;white-space:nowrap';
  lab.textContent = 'F&F-Grafik lädt …';
  document.body.appendChild(lab);
  // Fokus nie im iframe (sonst bekäme F&F die Tasten)
  ifr.addEventListener('load', () => { try { if (document.activeElement === ifr) ifr.blur(); window.focus(); } catch { /* egal */ } });

  const ST = (window.__ff = { an: 1, key: KEY, src: ifr.src, phase: 'boot', bereit: false, passt: null, frames: 0, ms: 0, gpu: 0, dt: 0, dtMax: 0, fps: 0, err: null, lost: null, pause: false, t0: performance.now() });
  const BODY = new Float32Array(16);
  let S2 = null, W = null, plan = null, lack = null, cut = true, letzt = 0, warte = [], label = lab.textContent, camAlt = null;   // Anfangstext merken, sonst blendet setLabel('') ihn nicht aus, wenn F&F sofort bereit ist
  const DTS = [];   // letzte Bildabstände (s) der gezeichneten F&F-Bilder

  function setLabel(t) { if (t !== label) { label = t; lab.textContent = t; lab.style.display = t ? 'block' : 'none'; } }
  function laden() {
    const s = W && W.__s2;
    if (!s) return;
    ST.phase = s.phase; ST.err = s.err; ST.lost = s.lost ?? null;
    if (s.err) setLabel('F&F-Grafik: Fehler – ' + String(s.err).slice(0, 90));
    else setLabel(s.phase === 'welt' ? `F&F-Welt lädt … Kacheln ${s.chunksDone}/${s.chunks}${s.terrain ? '' : ', Gelände'}` : 'F&F-Grafik lädt …');
  }
  function init() {
    const M = S2.models();
    plan = radPlan(M[MODELL].wheels);
    lack = lackLinear(ctx.store.settings.paint);
    ST.bereit = true;
    ST.tBereit = Math.round(performance.now() - ST.t0);
    ST.ffr = W.__s2.ffr; ST.weltMs = W.__s2.weltMs; ST.strecke = W.__s2.strecke; ST.modell = M[MODELL] && M[MODELL].name; ST.plan = plan;
    if (W.__s2.strecke && W.__s2.strecke !== KEY) ST.err = `Welt ist ${W.__s2.strecke}, erwartet ${KEY}`;
    setLabel('');
    const q = warte; warte = [];
    for (const f of q) try { f(); } catch (e) { console.error(e); }
  }

  /** je Bild aus drawFrame: true = erledigt (F&F hat gezeichnet oder lädt noch), false = klassik soll selbst zeichnen */
  let versteckt = false;   // eigenes Ausblenden (Rückfall); fremdes Ausblenden (Foto der Oberfläche, fahrt.py) bleibt unberührt
  function zeigen(an, text) {
    if (an === !versteckt) return;
    versteckt = !an;
    ifr.style.visibility = an ? '' : 'hidden';
    setLabel(text || '');
  }
  function bild(o) {
    try {
      W = ifr.contentWindow;
      S2 = W && W.S2;
    } catch { S2 = null; }
    const env = ctx.env;
    // andere Strecke (oder Welt passt nicht): Rückfall auf den klassik-Zeichner, auch während F&F noch lädt
    ST.passt = !!env && env.meta.key === KEY && !ST.err;
    if (env && !ST.passt) { zeigen(false, KEY === '4711-2-gp' ? 'Neue Grafik nur auf Strecke 4711 – sonst „↩ Alle Strecken“' : `F&F-Welt nur für ${KEY} – hier zeichnet klassik`); cut = true; return false; }
    if (!ST.bereit) {
      if (!S2 || !S2.bereit()) { laden(); return true; }   // F&F lädt noch: klassik zeichnet nicht (GPU frei fürs Laden)
      init();
      if (ST.err) return bild(o);
    }
    zeigen(true);
    if (W.__s2.lost != null && !ST.lost) { ST.lost = W.__s2.lost; setLabel('F&F-Grafik: WebGL-Kontext verloren'); }
    const now = performance.now();
    if (ST.pause) return true;
    if (FPS > 0 && letzt && now - letzt < 1000 / FPS - 2) return true;   // Bildrate deckeln (Rest der Bilder: nur Spiel)
    const dt = letzt ? Math.min(0.25, (now - letzt) / 1000) : o.dt || 1 / 60;
    letzt = now;
    const pose = ctx.pose, cam = ctx.camera, race = ctx.race, carVis = ctx.carVis;
    const cars = [];
    if (pose && carVis && carVis.root.visible) {
      koerper(pose.pos, pose.q, BODY);
      const v = race ? race.car.speed() : 0;
      const brake = ctx.mode === 'race' && race && race.car.input && race.car.input.brake > 0.2 && v > 1 ? 1 : 0;
      cars.push({ id: 'spieler', model: MODELL, lack, body: BODY, raeder: raeder(pose.wheels || [], pose.lenkVersatz || 0, plan), v, brake, nitro: o.boost || 0, shadow: pose.air ? 0.3 : 1 });
    }
    cam.updateProjectionMatrix();
    const K = kamera(cam);
    // Kameraschnitt ohne blurCut (z. B. Kamerawechsel per Taste C): Sprung > 8 m oder Blick um > 45° gedreht → Verlauf von
    // TAA/Bewegungsunschärfe im F&F-Zeichner löschen
    if (camAlt) { const d = Math.hypot(K.pos[0] - camAlt.pos[0], K.pos[1] - camAlt.pos[1], K.pos[2] - camAlt.pos[2]), q = K.quat, p = camAlt.quat; if (d > 8 || Math.abs(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3]) < 0.92) cut = true; }
    camAlt = K;
    const r = S2.frame({ dt, cut: !!(o.cut || cut), cam: K, cars, env: { boost: o.boost || 0 } });
    cut = false;
    if (r) {
      ST.frames++;
      ST.ms = Math.round((ST.frames === 1 ? r.ms : 0.95 * ST.ms + 0.05 * r.ms) * 10) / 10;
      ST.gpu = r.gpu;
      if (ST.frames > 1) { DTS.push(dt); if (DTS.length > 120) DTS.shift(); }
      if (DTS.length) {
        const m = DTS.reduce((a, b) => a + b, 0) / DTS.length;
        ST.dt = Math.round(m * 10000) / 10; ST.dtMax = Math.round(Math.max(...DTS) * 10000) / 10; ST.fps = Math.round(10 / m) / 10;
      }
    } else if (W.__s2.err) { ST.err = W.__s2.err; setLabel('F&F-Grafik: Fehler – ' + String(ST.err).slice(0, 90)); }
    return true;
  }

  // Test-/Mess-Haken (ff/proto/S2/fahrt.py): Foto aus dem F&F-Zeichenpuffer, Zeichnen anhalten, Messwerte
  ST.grab = () => (S2 ? S2.grab() : 0);
  ST.png = () => (W && W.__s2 ? W.__s2.png : null);
  ST.mess = () => {
    const race = ctx.race, env = ctx.env, s2 = W && W.__s2;
    const c = race && race.car;
    return {
      mode: ctx.mode, zustand: race && race.state, rennzeit: race ? Math.round(race.time * 1000) / 1000 : null, countdown: race ? Math.round(race.countdown * 100) / 100 : null,
      kmh: c ? Math.round(c.speed() * 36) / 10 : null, bahnmeter: race && env ? Math.round(env.track.line.s[race.tracker.idx] * 10) / 10 : null, runde: race ? race.tracker.lap : null,
      fortschritt: race ? Math.round(race.tracker.progress() * 10) / 10 : null, boden: c ? c.onGround : null,
      pos: c ? [c.pos.x, c.pos.y, c.pos.z].map((x) => Math.round(x * 100) / 100) : null,
      ff: { frames: ST.frames, ms: ST.ms, gpu: ST.gpu, gpuAvg: s2 && s2.gpu ? s2.gpu.avg : null, gpuMax: s2 && s2.gpu ? s2.gpu.max : null, cpu: s2 ? s2.cpu : null, bildMs: ST.dt, bildMsMax: ST.dtMax, fps: ST.fps, lost: ST.lost, err: ST.err },
      klassikBilder: ctx.app.frames,
    };
  };
  return {
    bild,
    /** zeichnet F&F die Strecke dieses Schlüssels? (loadTrack: klassik-GPU-Arbeit wie Schatten backen/Shader übersetzen sparen) */
    zeichnet: (key) => key === KEY,
    bereit: () => ST.bereit,
    nachBereit: (f) => { if (ST.bereit) f(); else warte.push(f); },
    get status() { return ST; },
  };
}
