// Stuntbahn klassik mit dem F&F-Zeichner (Schalter ?ff=1; S2 „fahrbar“, S3 „jede Strecke“).
// Physik, Eingabe (Tastatur, Touch-Tasten), Verfolgerkamera, Oberfläche und Ton bleiben klassik; das Bild kommt vom
// Fast-&-Fable-Renderer im Fremdmodus (ff/proto/B4 + B5 + S1 + S3), der in einem iframe gleichen Ursprungs läuft:
//   - F&F setzt hunderte Kurz-Globals, eigenes CSS und eigene Tasten-Listener – im iframe stört das klassik nicht.
//   - Das iframe liegt bildfüllend über dem (unbenutzten) klassik-Canvas #c und unter der Oberfläche #ui; es nimmt keine
//     Zeiger-Ereignisse und keinen Fokus an (pointer-events none, inert), Tasten und Touch gehen also an klassik.
//   - Je Bild ruft klassik (main.js drawFrame) synchron S3.frame im iframe auf: Kamera (three.js-Werte), Auto-Pose
//     (interpoliert wie carVis.sync) und Räder, umgerechnet in src/ff/ffmathe.js (Node-Probe: ff/proto/S2/node_check.mjs).
// S3 (Standard): Je geladener Strecke (neues env, loadTrack) rechnet der Worker src/ff/ffweltworker.js aus env.layout die Welt
//   (src/ff/ffweltbau.js), prüft deren Linien-Schlüssel gegen die Fahrlinie der Physik und schickt sie der Seite
//   ff/proto/S3/out/index.html (postMessage, Zahlenfelder als Transfer); die tauscht die Welt im laufenden Zeichner. Bis die
//   Welt steht, zeichnet niemand neu (oben ein Hinweis mit Fortschritt), startRace wartet. Ein neuer Auftrag beendet einen
//   laufenden (Worker terminate), späte Antworten tragen eine alte Auftragsnummer und verfallen. Fehler oder Zeitlimit bei
//   Umrechnung oder Laden: klassik zeichnet diese Strecke selbst (Rückfall, mit Hinweis), die nächste Strecke versucht es neu.
// S2 (?ffweg=s2, bis zur Abnahme): Seite ff/proto/S2/out/index.html mit fester world.json, nur Strecke ffkey (4711-2-gp).
// S4a: Seite ff/proto/S4/out/index.html (Treiber s3.js + s4.js). Neben dem Spieler fahren im F&F-Bild die KI-Gegner bzw.
//   Online-Autos und das Geisterauto mit (ffmitfahrer.js: Lage aus gegnerVis/ghostVis wie klassik sie darstellt, Umrechnung wie
//   beim Spieler, Aussehen je Fahrer fest, Geist gerastert durchscheinend). Die Minikarte zeichnet klassik wie bisher in den
//   eigenen Zeichenpuffer #c; im F&F-Betrieb liegt #c über dem iframe und ist per clip-path auf die Karte beschnitten (Lage und
//   Punkte = klassik). Der Knopf der Ideallinie (und ihre Einstellung) ist ausgeblendet, solange F&F zeichnet (S4 §5: offen).
// Ohne ?ff=1 wird diese Datei nicht geladen.
// URL: ffweg=s2, ffsrc= Seite, ffkey= (S2), ffq= F&F-Preset 0..3, ffscale= interne Auflösung 0,3..1, fflook= F&F-LOOK 0..12,
//      ffaa=0 (TAA aus), ffsync=0 (kein 1-Pixel-Warten), fftrees= Anteil Bäume, fffps= Bildrate deckeln, ffmodell= Auto 0..5,
//      ffzeit= Zeitlimit der Umrechnung in s (Standard 90), ffladezeit= Zeitlimit des Ladens im Zeichner in s (Standard 240),
//      fffehler=umrechnung|laden|zeit|schluessel (Test-Hebel für den Rückfall),
//      ffrand=0 (2.4: Streckenrand leer wie bis 2.3: keine Banden, Tribünen, Zuschauer), leicht|voll (Figuren; Standard: Touch = leicht),
//      ffwetter=0 (2.4: Wetter/Tageszeit aus, immer Sommertag wie bis 2.3; fflook= hält eine feste Stimmung),
//      ffmit=0 (S4: nur das Spielerauto, wie S3 – Mess-Hebel), ffkarte=0 (S4: Minikarte im F&F-Betrieb aus – Mess-Hebel).
import { koerper, radPlan, raeder, kamera, lackLinear } from './ffmathe.js';
import { linienSchluessel, artVon, puffer } from './ffweltbau.js';
import { Mitfahrer } from './ffmitfahrer.js';
import { Effekte, SPUR_GRUND } from './ffeffekte.js';
import { lookFuer, lampenAn } from './fflook.js';

export function ffStart(ctx) {
  const P = ctx.params;
  const WEG = P.get('ffweg') === 's2' ? 's2' : 's3';
  const KEY = WEG === 's2' ? P.get('ffkey') || '4711-2-gp' : null;
  const SRC = P.get('ffsrc') || (WEG === 's2' ? 'ff/proto/S2/out/index.html' : 'ff/proto/S4/out/index.html');
  const MIT = P.get('ffmit') !== '0', KARTE = P.get('ffkarte') !== '0';
  // S4b: Effekte aus den klassik-Zuständen (fffx=0: aus – Mess-Hebel); kleinste F&F-Stufe (ffq=0): nur jedes zweite Partikel
  const EFX = P.get('fffx') !== '0', QSTUFE = P.has('ffq') ? +P.get('ffq') : 3;
  // S4b: Namensschilder der Gegner als Ebene über dem Bild (ffschild=0: aus), Feuerwerk der Zielshow als Leuchtpunkte des Zeichners
  // (fffeuer=0: aus)
  const SCHILDER = P.get('ffschild') !== '0', FEUERWERK = P.get('fffeuer') !== '0';
  const FPS = Math.max(0, +(P.get('fffps') || 0));
  const WETTER = P.get('ffwetter') !== '0' && !P.has('fflook');
  // 2.4: Streckenrand – am Handy/Tablet (Touch) einfachere Figuren und Reifen, gleiche Plätze
  const RAND = P.get('ffrand') === '0' ? false : P.get('ffrand') === 'leicht' || (P.get('ffrand') !== 'voll' && matchMedia('(pointer: coarse)').matches) ? 'leicht' : true;
  const MODELL = P.has('ffmodell') ? Math.max(0, Math.min(5, +P.get('ffmodell') | 0)) : 0;
  const FEHLER = P.get('fffehler') || '';
  const ZEIT_UM = (FEHLER === 'zeit' ? 0.001 : Math.max(1, +(P.get('ffzeit') || 90))) * 1000;
  const ZEIT_LADEN = (Math.max(10, +(P.get('ffladezeit') || 240)) + 180) * 1000;   // klassik-Seite: Laden im Zeichner + Start des Zeichners
  const fq = new URLSearchParams();
  for (const [a, b] of [['ffq', 'q'], ['ffaa', 'aa'], ['ffscale', 'scale'], ['fflook', 'look'], ['ffsync', 'sync'], ['fftrees', 'trees'], ['ffladezeit', 'zeit']]) if (P.has(a)) fq.set(b, P.get(a));
  if (FEHLER === 'laden') fq.set('fehler', 'laden');

  const ifr = document.createElement('iframe');
  ifr.id = 'ffbild';
  ifr.title = 'F&F-Zeichner';
  ifr.src = SRC + (fq.toString() ? '?' + fq : '');
  ifr.setAttribute('aria-hidden', 'true');
  ifr.setAttribute('inert', '');
  ifr.tabIndex = -1;
  ifr.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;border:0;margin:0;padding:0;display:block;pointer-events:none;background:#0e1116';
  // S4: iframe UNTER #c (vor #c im DOM, darüber #ui). #c (klassik-Zeichenpuffer) ist im F&F-Betrieb per clip-path auf die
  // Minikarte beschnitten (sonst ganz), im Rückfall unbeschnitten (klassik zeichnet das ganze Bild). Eingaben laufen über #ui
  // (#touch, #karte); html/body haben touch-action none.
  ctx.canvas.before(ifr);
  // S4b: Ebene der Namensschilder über dem F&F-Bild, unter #c (Minikarte) und #ui
  const schildEbene = document.createElement('div');
  schildEbene.id = 'ffschilder';
  schildEbene.setAttribute('aria-hidden', 'true');
  schildEbene.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;contain:strict';
  ifr.after(schildEbene);
  let clipAlt = null;
  function clipKlassik(w) { if (w !== clipAlt) { clipAlt = w; ctx.canvas.style.clipPath = w; ctx.canvas.style.webkitClipPath = w; } }
  clipKlassik('inset(0 0 100% 0)');
  function karteClip() {
    const k = KARTE && ctx.karte ? ctx.karte() : null, r = k && k.an ? k.rect : null;
    if (!r || !(r.w > 8)) return clipKlassik('inset(0 0 100% 0)');
    const cw = ctx.canvas.clientWidth || innerWidth, ch = ctx.canvas.clientHeight || innerHeight;
    clipKlassik(`inset(${Math.round(r.y)}px ${Math.round(cw - r.x - r.w)}px ${Math.round(ch - r.y - r.h)}px ${Math.round(r.x)}px round ${r.rad ?? 12}px)`);
  }
  // S4 §5: Ideallinie gibt es im F&F-Bild nicht → Knopf oben rechts und die Einstellung ausblenden, solange F&F zeichnet
  const stil = document.createElement('style');
  stil.textContent = 'body[data-ffbild] #hud .rb.line, body[data-ffbild] .seg[data-g="line"], body[data-ffbild] .lbl:has(+ .seg[data-g="line"]), body[data-ffbild] .seg[data-g="line"] + .hint { display: none !important; }';
  document.head.appendChild(stil);
  document.body.setAttribute('data-ffbild', '');
  const lab = document.createElement('div');
  lab.id = 'fflabel';
  lab.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);padding:5px 12px;border-radius:8px;background:#000b;color:#fff;font:600 13px system-ui,sans-serif;pointer-events:none;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis';
  lab.textContent = 'F&F-Grafik lädt …';
  document.body.appendChild(lab);
  // Fokus nie im iframe (sonst bekäme F&F die Tasten)
  ifr.addEventListener('load', () => { try { if (document.activeElement === ifr) ifr.blur(); window.focus(); } catch { /* egal */ } });

  const ST = (window.__ff = { an: 1, weg: WEG, key: KEY, src: ifr.src, phase: 'boot', bereit: false, passt: null, frames: 0, ms: 0, gpu: 0, dt: 0, dtMax: 0, fps: 0, err: null, lost: null, pause: false, t0: performance.now(),
    auftraege: 0, ueberholt: 0, rueckfall: null, laufzeiten: [], auftrag: null });
  const BODY = new Float32Array(16);
  let S2 = null, W = null, plan = null, lack = null, paint = null, cut = true, letzt = 0, warte = [], label = lab.textContent, camAlt = null;   // Anfangstext merken, sonst blendet setLabel('') ihn nicht aus, wenn F&F sofort bereit ist
  const DTS = [];   // letzte Bildabstände (s) der gezeichneten F&F-Bilder

  function setLabel(t) { if (t !== label) { label = t; lab.textContent = t; lab.style.display = t ? 'block' : 'none'; } }
  let versteckt = false;   // eigenes Ausblenden (Rückfall); fremdes Ausblenden (Foto der Oberfläche, fahrt.py) bleibt unberührt
  function zeigen(an, text) {
    if (an !== !versteckt) {
      versteckt = !an; ifr.style.visibility = an ? '' : 'hidden';
      if (an) { document.body.setAttribute('data-ffbild', ''); clipAlt = null; } else { document.body.removeAttribute('data-ffbild'); clipKlassik('none'); ebenenAus(); }
    }
    if (an) karteClip();
    setLabel(text || '');
  }
  function seite() { try { W = ifr.contentWindow; S2 = W && (W.S3 || W.S2); } catch { W = null; S2 = null; } return S2; }
  function warteteLos() { const q = warte; warte = []; for (const f of q) try { f(); } catch (e) { console.error(e); } }
  function modelle() {   // Radplan des F&F-Modells (einmal) und Lack (bei Änderung in der Garage neu)
    if (!plan) { const M = S2 && S2.models(); if (!M || !M[MODELL]) return false; plan = radPlan(M[MODELL].wheels); ST.modell = M[MODELL].name; ST.plan = plan; }
    if (paint !== ctx.store.settings.paint) { paint = ctx.store.settings.paint; lack = lackLinear(paint); }
    return true;
  }

  /* ---------------- S4a: Mitfahrer ---------------- */
  const MF = new Mitfahrer({ koerper, raeder });
  const PLAENE = {};
  const planVon = (m) => { if (PLAENE[m]) return PLAENE[m]; const M = S2 && S2.models(); return M && M[m] ? (PLAENE[m] = radPlan(M[m].wheels)) : null; };
  const _r = { x: 0, y: 0, z: 0 }, _q = { x: 0, y: 0, z: 0, w: 1 };
  /** klassik-Lagen der fremden Autos dieses Bilds: so, wie klassik sie darstellt (gegnerVis.sync/syncReplay, ghost.sync haben
   *  car.root bzw. ghostVis.root schon gesetzt – dieselbe Interpolation, auch Arcade-Drift), Räder aus der Physik, wenn vorhanden */
  function mitfahrerQuellen() {
    const Q = [], mode = ctx.mode, gv = ctx.gegnerVis;
    if (gv && gv.aktiv && (mode === 'race' || mode === 'replay')) {
      const rec = mode === 'replay' ? ctx.gegnerRec : null, feld = rec ? null : ctx.feld, rp = ctx.replay;
      for (let i = 0; i < gv.aktiv; i++) {
        const A = gv.autos[i];
        if (!A || !A.car.root.visible) continue;
        const r = A.car.root;
        if (mode === 'replay') {
          const D = rec && rec[i];
          if (!D) continue;
          const f = rp ? Math.min(D.frames - 1, Math.max(0, Math.floor(Math.max(0, rp.t) * D.hz))) : 0;
          Q.push({ id: 'r' + i, info: { name: D.name, farbe: D.farbe }, pos: r.position, q: r.quaternion, nitro: D.data && (D.data[f * 8 + 7] & 4) ? 1 : 0 });
        } else {
          const g = feld && feld.fahrer[i];
          if (!g) continue;
          const c = g.car, v = c.speed ? c.speed() : 0;
          Q.push({ id: 'g' + (g.id ?? i), info: g.info, pos: r.position, q: r.quaternion, wheels: c.wheels, lenkVersatz: (c.arcade && c.arcade.beta) || 0, v,
            brake: c.input && c.input.brake > 0.2 && v > 1 ? 1 : 0, nitro: c.boost || 0, air: c.onGround === 0 && !c.surfaceKind && !c.crash });
        }
      }
    }
    const gh = ctx.ghost, gvis = ctx.ghostVis;
    if (gh && gh.data && gvis && gvis.root.visible && mode === 'race') {
      const r = gvis.root;
      _r.x = r.position.x; _r.y = r.position.y; _r.z = r.position.z; _q.x = r.quaternion.x; _q.y = r.quaternion.y; _q.z = r.quaternion.z; _q.w = r.quaternion.w;
      Q.push({ id: 'geist', geist: true, pos: _r, q: _q, nitro: gh.nitro ? gh.nitro() : 0 });
    }
    return Q;
  }

  /* ---------------- S3: Welt je Strecke ---------------- */
  let job = null, wk = null, gen = 0;
  const GITTER = new Map();   // S4b: Schlüssel der Welt → Raster der Spur-Flächen (die letzten drei Welten, für A → B → A)

  /* ---------------- S4b: Effekte (Reifenspuren, Qualm/Staub, Funken) ---------------- */
  // klassik baut seine Effekte unverändert (fx.step je Physikschritt, gegnerFx, Gegner-Stöße, fx.update je Bild); hier werden
  // je F&F-Bild nur deren CPU-Zustände gelesen (ffeffekte.js) und dem Seitentreiber s4b.js mitgegeben. fx.reset (Strecke laden,
  // Rennstart, Replay) und der Wechsel ins Menü leeren die Spuren im Zeichner und blenden ältere Partikel aus.
  const EF = new Effekte();
  let fxGehakt = null, modusAlt = null;
  function effekteBild() {
    const fx = EFX && !ST.fxAus ? ctx.fx : null;   // ST.fxAus: Mess-Hebel zur Laufzeit (Kosten mit/ohne Effekte, browser_s4b.py)
    if (!fx || !fx.skids) return null;
    if (fxGehakt !== fx) {
      fxGehakt = fx;
      const r0 = fx.reset;
      fx.reset = function () { const x = r0.apply(this, arguments); EF.zuruecksetzen(this); return x; };
      EF.zuruecksetzen(fx);
    }
    const m = ctx.mode;
    if (m !== modusAlt) { if (m === 'menu' && modusAlt !== null) EF.zuruecksetzen(fx); modusAlt = m; }
    return EF.bild(fx, m === 'race' || m === 'replay', job && job.phase === 'bereit' ? job.gitter : null, { teilAnteil: QSTUFE <= 0 ? 0.5 : 1, pyro: FEUERWERK ? ctx.pyro : null });
  }

  /* ---------------- S4b: Namensschilder der Gegner ---------------- */
  // klassik setzt seine Schild-Sprites in gfx/gegnervis.js nachbereiten (unverändert): sichtbar je nach Einstellung „Namen-Schilder“,
  // Abstand 6…260 m und nicht im Crash; 1,95 m über dem Auto in Welt-Oben; Größe wächst mit dem Abstand; Deckung zum Rand hin.
  // Hier je F&F-Bild genau diese Werte: Lage aus der klassik-Kamera projiziert (wie three.js ein Sprite zeichnet: Weltgröße in
  // Blicktiefe), das Bild = dieselbe Leinwand 256 × 64 (Startnummer im Lack-Kreis, Name). Verdeckung durch Hügel/Bauwerke: verdeckt().
  const SCHILD_EL = [];
  // Verdeckung: je Bild wird EIN Schild gegen Strecke und Gelände geprüft (reihum), die Deckung läuft weich nach (0,2 s)
  const SICHT = [], LISTE = []; let sichtDran = 0, sichtT = 0;
  function verdeckt(p, cam) {
    const w = ctx.env && ctx.env.world, c = cam.position;
    if (!w || !w.rayTrack) return false;
    let dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z; const L = Math.hypot(dx, dy, dz) || 1;
    dx /= L; dy /= L; dz /= L;
    if (w.rayTrack(c.x, c.y, c.z, dx, dy, dz, Math.max(0.1, L - 1.5), false, w._hs || (w._hs = {}))) return true;
    const h = w.terrain && w.terrain.height;
    if (h) for (let t = 2; t < L - 2; t += 1.5) if (c.y + dy * t < h(c.x + dx * t, c.z + dz * t) - 0.2) return true;
    return false;
  }
  function schildEl(i) {
    let E = SCHILD_EL[i];
    if (!E) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      c.style.cssText = 'position:absolute;left:0;top:0;width:256px;height:64px;transform-origin:0 0;display:none;will-change:transform,opacity';
      schildEbene.appendChild(c);
      E = SCHILD_EL[i] = { c, g: c.getContext('2d'), quelle: null, an: false };
    }
    return E;
  }
  function schilderBild() {
    const gv = ctx.gegnerVis, m = ctx.mode, cam = ctx.camera;
    let n = 0;
    LISTE.length = 0;
    if (SCHILDER && gv && gv.aktiv && (m === 'race' || m === 'replay') && !versteckt) {
      cam.updateMatrixWorld();
      const V = cam.matrixWorldInverse.elements, Pm = cam.projectionMatrix.elements;
      const Wd = ctx.canvas.clientWidth || innerWidth, Hd = ctx.canvas.clientHeight || innerHeight;
      const jetzt = performance.now(), nach = 1 - Math.exp(-Math.min(0.25, (jetzt - sichtT) / 1000) / 0.08);
      sichtT = jetzt; sichtDran = (sichtDran + 1) % gv.aktiv;
      for (let i = 0; i < gv.aktiv; i++) {
        const A = gv.autos[i], T = A && A.tag, map = T && T.material.map;
        if (!T || !T.visible || !A.car.root.visible || !map || !map.image) continue;
        const p = T.position;
        const vx = V[0] * p.x + V[4] * p.y + V[8] * p.z + V[12], vy = V[1] * p.x + V[5] * p.y + V[9] * p.z + V[13], vz = V[2] * p.x + V[6] * p.y + V[10] * p.z + V[14];
        if (vz > -0.3) continue;   // hinter der Kamera
        const cx = Pm[0] * vx + Pm[4] * vy + Pm[8] * vz + Pm[12], cy = Pm[1] * vx + Pm[5] * vy + Pm[9] * vz + Pm[13], cw = Pm[3] * vx + Pm[7] * vy + Pm[11] * vz + Pm[15];
        const sx = (cx / cw * 0.5 + 0.5) * Wd, sy = (0.5 - cy / cw * 0.5) * Hd;
        const w = T.scale.x * Pm[0] / -vz * Wd / 2, h = T.scale.y * Pm[5] / -vz * Hd / 2;
        if (sx + w / 2 < 0 || sx - w / 2 > Wd || sy + h / 2 < 0 || sy - h / 2 > Hd) continue;
        const Z = SICHT[i] || (SICHT[i] = { zu: false, k: 1 });
        if (i === sichtDran) Z.zu = verdeckt(p, cam);
        LISTE.push({ d: -vz, sx, sy, w, h, Z, T, map, frei: !Z.zu });
      }
      // Von vorn nach hinten: liegt ein Schild zu mehr als einem Drittel auf einem näheren, blendet es aus
      LISTE.sort((a, b) => a.d - b.d);
      for (let i = 0; i < LISTE.length; i++) {
        const { sx, sy, w, h, Z, T, map } = LISTE[i], g = Z.eng ? 0.2 : 0.35;
        let eng = false;
        for (let j = 0; j < i && !eng; j++) {
          const B = LISTE[j]; if (!B.frei) continue;
          const ux = Math.min(sx + w / 2, B.sx + B.w / 2) - Math.max(sx - w / 2, B.sx - B.w / 2), uy = Math.min(sy + h / 2, B.sy + B.h / 2) - Math.max(sy - h / 2, B.sy - B.h / 2);
          eng = ux > 0 && uy > 0 && ux * uy > g * w * h;
        }
        Z.eng = eng; if (eng) LISTE[i].frei = false;
        Z.k += ((LISTE[i].frei ? 1 : 0) - Z.k) * nach;
        if (Z.k < 0.03) continue;
        const E = schildEl(n++);
        if (E.quelle !== map.image) { E.quelle = map.image; E.g.clearRect(0, 0, 256, 64); E.g.drawImage(map.image, 0, 0, 256, 64); }
        E.c.style.transform = `translate(${(sx - w / 2).toFixed(1)}px,${(sy - h / 2).toFixed(1)}px) scale(${(w / 256).toFixed(4)},${(h / 64).toFixed(4)})`;
        E.c.style.opacity = String(Math.max(0, Math.min(1, T.material.opacity * Z.k)));
        if (!E.an) { E.c.style.display = ''; E.an = true; }
      }
    }
    for (let i = n; i < SCHILD_EL.length; i++) if (SCHILD_EL[i].an) { SCHILD_EL[i].c.style.display = 'none'; SCHILD_EL[i].an = false; }
    ST.schilder = n; ST.schilderZu = SICHT.filter((z) => z.zu).length;
  }

  function ebenenAus() {
    for (const E of SCHILD_EL) if (E.an) { E.c.style.display = 'none'; E.an = false; }
  }
  const schluesselVon = (env) => env.meta.key + '|' + linienSchluessel(env.track.line);
  function rueckfall(j, grund) {
    if (j.phase === 'rueckfall') return;
    j.phase = 'rueckfall'; j.grund = grund;
    ST.rueckfall = { key: j.key, gen: j.gen, grund, ms: Math.round(performance.now() - j.t0) };
    console.warn('F&F-Rückfall (klassik zeichnet):', j.key, grund);
    if (j.env === ctx.env && ctx.klassikZeichnet) try { ctx.klassikZeichnet(); } catch (e) { console.error(e); }   // Schatten backen (loadTrack hat es ausgelassen)
    if (j.env === ctx.env) warteteLos();
  }
  function nachricht(e) {
    const d = e.data || {};
    if (!job || d.gen !== job.gen) return;   // überholter Auftrag
    if (d.typ === 'fortschritt') { job.anteil = d.anteil; job.text = d.text; return; }
    if (job.phase !== 'umrechnung') return;
    if (d.typ === 'fehler') return rueckfall(job, 'Umrechnung: ' + String(d.text).split('\n')[0].slice(0, 140));
    if (d.typ !== 'fertig') return;
    job.tFertig = performance.now(); job.tUm = Math.round(job.tFertig - job.t0); job.info = d.info; job.weltFehler = d.fehler;
    const soll = FEHLER === 'schluessel' ? 'Test' : job.linie;
    if (d.info.schluessel !== soll) return rueckfall(job, `Welt passt nicht zur Strecke (Schlüssel ${d.info.schluessel} ≠ ${soll})`);
    job.welt = d.welt; job.phase = 'senden';
    // S4b: Raster der Flächen, die die Spur-Textur lesen (aus dem Worker; bleibt hier, die Welt geht an die Seite)
    job.gitter = d.gitter || null;
    if (job.gitter) { GITTER.set(job.wkey, job.gitter); if (GITTER.size > 3) GITTER.delete(GITTER.keys().next().value); }
    senden();
  }
  function senden() {
    if (!job || job.phase !== 'senden' || !seite() || !W.S3 || !W.S3.welt) return;   // Seite noch nicht da: im nächsten Bild noch einmal
    const t = performance.now();
    W.postMessage({ s3: 'welt', gen: job.gen, key: job.wkey, welt: job.welt }, location.origin, puffer(job.welt));
    job.welt = null; job.phase = 'laden'; job.tL0 = performance.now(); job.sendenMs = Math.round(job.tL0 - t);
  }
  function starte(env, wkey) {
    const alt = job, s = seite() && W.__s3;
    if (alt && alt.phase === 'umrechnung' && wk) { wk.terminate(); wk = null; ST.ueberholt++; }   // kein Stau: der laufende Auftrag ist überholt
    else if (alt && (alt.phase === 'senden' || alt.phase === 'laden')) ST.ueberholt++;
    job = { gen: ++gen, wkey, key: env.meta.key, env, linie: wkey.slice(wkey.lastIndexOf('|') + 1), t0: performance.now(), phase: 'umrechnung', anteil: 0, text: 'Strecke bauen' };
    ST.auftraege++; ST.auftrag = { gen: job.gen, key: job.key }; ST.bereit = false;
    // steht genau diese Welt (Schlüssel samt Fahrlinie) schon im Zeichner (z. B. A → B → A, B noch nicht geladen): weiterbenutzen
    if (s && s.key === wkey && s.phase === 'bereit' && !FEHLER) { job.gen = s.gen; job.phase = 'bereit'; job.tUm = 0; job.tLaden = 0; job.wieder = true; job.gitter = GITTER.get(wkey) || null; ST.bereit = true; ST.wiederbenutzt = (ST.wiederbenutzt || 0) + 1; return; }
    try {
      if (!wk) {
        wk = new Worker(new URL('./ffweltworker.js' + location.search, import.meta.url), { type: 'module' });
        wk.onmessage = nachricht;
        wk.onerror = (e) => { if (e.preventDefault) e.preventDefault(); if (job && job.phase === 'umrechnung') { if (wk) wk.terminate(); wk = null; rueckfall(job, 'Worker: ' + (e.message || 'nicht ladbar')); } };
      }
      const tp = performance.now();
      wk.postMessage({ gen: job.gen, layout: env.layout, art: artVon(env.meta), rand: RAND, fehler: FEHLER === 'umrechnung' ? 'umrechnung' : undefined });
      job.postMs = Math.round((performance.now() - tp) * 10) / 10;   // Hauptthread: layout klonen und abschicken
    } catch (e) { rueckfall(job, 'Worker: ' + (e && e.message)); }
  }
  /** neue Strecke? (neues env-Objekt mit anderem Schlüssel) -> Auftrag; Fortschritt der Seite und Zeitlimit prüfen */
  function lage() {
    const env = ctx.env;
    if (WEG !== 's3' || !env) return;
    if (!job || job.env !== env) {
      const wkey = schluesselVon(env);
      if (job && job.wkey === wkey && job.phase !== 'rueckfall') job.env = env;   // dieselbe Strecke neu geladen (z. B. Landschaft): Welt bleibt
      else starte(env, wkey);
    }
    if (job.phase === 'umrechnung' && performance.now() - job.t0 > ZEIT_UM) { if (wk) wk.terminate(); wk = null; return rueckfall(job, `Zeitlimit der Umrechnung (${Math.round(ZEIT_UM) / 1000} s)`); }
    if (job.phase === 'senden') senden();
    if ((job.phase === 'senden' || job.phase === 'laden') && performance.now() - job.t0 > ZEIT_UM + ZEIT_LADEN) return rueckfall(job, `Zeitlimit beim Laden im Zeichner (${Math.round((ZEIT_UM + ZEIT_LADEN) / 1000)} s)`);
    if (job.phase !== 'laden') return;
    const s = W && (W.__s3 || null);
    if (!s) return;
    if (s.gen === job.gen && s.phase === 'bereit') {
      job.phase = 'bereit'; job.tLaden = Math.round(performance.now() - job.tL0);
      const z = { key: job.key, gen: job.gen, umrechnung: job.tUm, worker: job.info && job.info.ms, post: job.postMs, senden: job.sendenMs, laden: job.tLaden, gesamt: Math.round(performance.now() - job.t0), uebernahme: s.uebernahmeMs, frei: s.frei,
        zeiten: { t0: Math.round(job.t0), fertig: Math.round(job.tFertig), gesendet: Math.round(job.tL0), bereit: Math.round(performance.now()) } };   // performance.now() der Seite (Proben: lange Aufgaben je Abschnitt)
      lampen((job.info && job.info.rand && job.info.rand.lampen) || []);
      ST.laufzeiten.push(z); if (ST.laufzeiten.length > 20) ST.laufzeiten.shift();
      ST.bereit = true; ST.tBereit = Math.round(performance.now() - ST.t0); ST.ffr = s.ffr; ST.weltMs = s.weltMs; ST.strecke = s.strecke;
      warteteLos();
    } else if (s.phase === 'fehler' && (s.errGen === job.gen || s.errGen == null)) rueckfall(job, 'Laden: ' + String(s.err).split('\n')[0].slice(0, 140));
  }
  function ladeText() {
    if (!job) return 'F&F-Grafik lädt …';
    const s = W && W.__s3;
    if (job.phase === 'umrechnung') return `Neue Grafik: Strecke umrechnen … ${Math.round(100 * (job.anteil || 0))} %`;
    if (!s || s.phase === 'boot') return 'Neue Grafik: Zeichner lädt …';
    return `Neue Grafik: Welt lädt … Kacheln ${s.gen === job.gen ? s.chunksDone : 0}/${s.gen === job.gen ? s.chunks : '?'}${s.gen === job.gen && s.terrain ? '' : ', Gelände'}`;
  }

  /* ---------------- 2.4: Wetter und Tageszeit ---------------- */
  // env.wetter/env.zeit/env.theme setzt klassik (wendeWetter: Strecke laden, Menü, Online-Gastgeber). Bei Wechsel schaltet der
  // Zeichner im nächsten Bild um; der Schnitt löscht den Verlauf von TAA/Unschärfe (sonst schimmert das alte Licht durch).
  let lookAlt = null, lampenListe = [];
  /** 2.4: Mast- und Tribünenlampen in die Glühliste des Zeichners (Ba: x, y, z, Größe, r, g, b, Stärke); tagsüber leer */
  function lampen(neu) {
    if (neu) lampenListe = neu;
    const B = W && W.Ba; if (!B || typeof B.push !== 'function') return;
    const an = WETTER ? lampenAn(lookAlt) : 0;
    B.length = 0; if (an) for (const [x, y, z, g] of lampenListe) B.push([x, y, z, g, 1, 0.9, 0.72, an]);
    ST.lampen = B.length;
  }
  function stimmung(env) {
    if (!WETTER || !env || !W || !W.FFR || !W.FFR.setLook) return;
    const l = lookFuer(env.wetter, env.zeit, env.theme);
    if (l === lookAlt) return;
    lookAlt = l; ST.look = W.FFR.setLook(l); cut = true; lampen();
  }

  /* ---------------- S2: feste Welt (ffweg=s2) ---------------- */
  function bildS2() {
    const env = ctx.env;
    ST.passt = !!env && env.meta.key === KEY && !ST.err;
    if (env && !ST.passt) { zeigen(false, KEY === '4711-2-gp' ? 'Neue Grafik nur auf Strecke 4711 – sonst „↩ Alle Strecken“' : `F&F-Welt nur für ${KEY} – hier zeichnet klassik`); cut = true; return false; }
    if (!ST.bereit) {
      const s = W && W.__s2;
      if (s) { ST.phase = s.phase; ST.err = s.err; if (s.err) setLabel('F&F-Grafik: Fehler – ' + String(s.err).slice(0, 90)); else setLabel(s.phase === 'welt' ? `F&F-Welt lädt … Kacheln ${s.chunksDone}/${s.chunks}${s.terrain ? '' : ', Gelände'}` : 'F&F-Grafik lädt …'); }
      if (!S2 || !S2.bereit()) return true;
      if (!modelle()) return true;
      ST.bereit = true; ST.tBereit = Math.round(performance.now() - ST.t0); ST.ffr = W.__s2.ffr; ST.weltMs = W.__s2.weltMs; ST.strecke = W.__s2.strecke;
      if (W.__s2.strecke && W.__s2.strecke !== KEY) { ST.err = `Welt ist ${W.__s2.strecke}, erwartet ${KEY}`; return bildS2(); }
      setLabel('');
      warteteLos();
    }
    return null;   // weiter: zeichnen
  }

  /** je Bild aus drawFrame: true = erledigt (F&F hat gezeichnet oder es lädt noch), false = klassik soll selbst zeichnen */
  function bild(o) {
    seite();
    const env = ctx.env;
    let key = null, g = null;
    if (WEG === 's2') { const r = bildS2(); if (r !== null) return r; }
    else {
      if (!env) return true;
      lage();
      const s = W && W.__s3;
      if (s && s.lost != null && !ST.lost) ST.lost = s.lost;
      ST.phase = job ? job.phase : 'boot';
      if (ST.lost != null) { zeigen(false, 'F&F-Grafik: WebGL-Kontext verloren – klassik zeichnet'); cut = true; return false; }
      if (job.phase === 'rueckfall') { zeigen(false, 'Neue Grafik: ' + job.grund + ' – klassik zeichnet diese Strecke'); cut = true; return false; }
      if (job.phase !== 'bereit' || !modelle()) { setLabel(ladeText()); cut = true; ebenenAus(); return true; }   // bis die Welt steht, zeichnet niemand neu
      key = job.key; g = job.gen;
    }
    zeigen(true);
    if (W.__s2 && W.__s2.lost != null && !ST.lost) { ST.lost = W.__s2.lost; setLabel('F&F-Grafik: WebGL-Kontext verloren'); }
    const now = performance.now();
    if (ST.pause) return true;
    if (FPS > 0 && letzt && now - letzt < 1000 / FPS - 2) return true;   // Bildrate deckeln (Rest der Bilder: nur Spiel)
    const dt = letzt ? Math.min(0.25, (now - letzt) / 1000) : o.dt || 1 / 60;
    letzt = now;
    stimmung(env);
    const pose = ctx.pose, cam = ctx.camera, race = ctx.race, carVis = ctx.carVis;
    const cars = [];
    if (pose && carVis && carVis.root.visible) {
      koerper(pose.pos, pose.q, BODY);
      const v = race ? race.car.speed() : 0;
      const brake = ctx.mode === 'race' && race && race.car.input && race.car.input.brake > 0.2 && v > 1 ? 1 : 0;
      cars.push({ id: 'spieler', model: MODELL, lack, body: BODY, raeder: raeder(pose.wheels || [], pose.lenkVersatz || 0, plan), v, brake, nitro: o.boost || 0, shadow: pose.air ? 0.3 : 1 });
    }
    // S4a: Mitfahrer (Gegner/Online-Autos, Geist) – höchstens 7 neben dem Spieler, die nächsten zur Kamera
    const tm = performance.now();
    const Q = MIT ? mitfahrerQuellen() : [];
    if (Q.length) MF.bilde(Q, [cam.position.x, cam.position.y, cam.position.z], MODELL, planVon, cars);
    ST.autos = cars.length; ST.mitMs = Math.round((0.95 * (ST.mitMs || 0) + 0.05 * (performance.now() - tm)) * 1000) / 1000;
    ST.autosMax = Math.max(ST.autosMax || 0, cars.length);
    cam.updateProjectionMatrix();
    const K = kamera(cam);
    // Kameraschnitt ohne blurCut (z. B. Kamerawechsel per Taste C): Sprung > 8 m oder Blick um > 45° gedreht → Verlauf von
    // TAA/Bewegungsunschärfe im F&F-Zeichner löschen
    if (camAlt) { const d = Math.hypot(K.pos[0] - camAlt.pos[0], K.pos[1] - camAlt.pos[1], K.pos[2] - camAlt.pos[2]), q = K.quat, p = camAlt.quat; if (d > 8 || Math.abs(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3]) < 0.92) cut = true; }
    camAlt = K;
    const tfx = performance.now(), fxd = effekteBild();
    ST.fxMs = Math.round((0.95 * (ST.fxMs || 0) + 0.05 * (performance.now() - tfx)) * 1000) / 1000;
    const r = S2.frame({ dt, cut: !!(o.cut || cut), cam: K, cars, env: { boost: o.boost || 0 }, key: key && job ? job.wkey : null, gen: g, fx: fxd });
    cut = false;
    if (r) schilderBild();
    if (r) {
      ST.frames++;
      ST.ms = Math.round((ST.frames === 1 ? r.ms : 0.95 * ST.ms + 0.05 * r.ms) * 10) / 10;
      (ST.msL || (ST.msL = [])).push(Math.round(r.ms)); if (ST.msL.length > 40) ST.msL.shift();   // S4: letzte Bildzeiten (Kosten-Probe)
      ST.gpu = r.gpu;
      if (ST.frames > 1) { DTS.push(dt); if (DTS.length > 120) DTS.shift(); }
      if (DTS.length) {
        const m = DTS.reduce((a, b) => a + b, 0) / DTS.length;
        ST.dt = Math.round(m * 10000) / 10; ST.dtMax = Math.round(Math.max(...DTS) * 10000) / 10; ST.fps = Math.round(10 / m) / 10;
      }
    } else if (W.__s2 && W.__s2.err) { ST.err = W.__s2.err; setLabel('F&F-Grafik: Fehler – ' + String(ST.err).slice(0, 90)); }
    return true;
  }

  // Test-/Mess-Haken (ff/proto/S2/fahrt.py, ff/proto/S3/browser_test.py): Foto aus dem F&F-Zeichenpuffer, Zeichnen anhalten, Messwerte
  ST.grab = () => (S2 ? S2.grab() : 0);
  ST.png = () => (W && W.__s2 ? W.__s2.png : null);
  ST.job = () => (job ? { gen: job.gen, key: job.key, phase: job.phase, grund: job.grund || null, anteil: job.anteil, umrechnung: job.tUm ?? null, laden: job.tLaden ?? null, info: job.info ? { ms: job.info.ms, kacheln: job.info.kacheln, schluessel: job.info.schluessel } : null, weltFehler: job.weltFehler || null } : null);
  ST.mess = () => {
    const race = ctx.race, env = ctx.env, s2 = W && W.__s2;
    const c = race && race.car;
    return {
      mode: ctx.mode, zustand: race && race.state, rennzeit: race ? Math.round(race.time * 1000) / 1000 : null, countdown: race ? Math.round(race.countdown * 100) / 100 : null,
      kmh: c ? Math.round(c.speed() * 36) / 10 : null, bahnmeter: race && env ? Math.round(env.track.line.s[race.tracker.idx] * 10) / 10 : null, runde: race ? race.tracker.lap : null,
      fortschritt: race ? Math.round(race.tracker.progress() * 10) / 10 : null, boden: c ? c.onGround : null,
      pos: c ? [c.pos.x, c.pos.y, c.pos.z].map((x) => Math.round(x * 100) / 100) : null,
      ff: { frames: ST.frames, ms: ST.ms, gpu: ST.gpu, gpuAvg: s2 && s2.gpu ? s2.gpu.avg : null, gpuMax: s2 && s2.gpu ? s2.gpu.max : null, cpu: s2 ? s2.cpu : null, bildMs: ST.dt, bildMsMax: ST.dtMax, fps: ST.fps, lost: ST.lost, err: ST.err,
        autos: ST.autos, autosMax: ST.autosMax, mitMs: ST.mitMs, karteMs: ST.karteMs, karteMax: ST.karteMax, karteN: ST.karteN, clip: clipAlt, s4: s2 ? { v: s2.v, autos: s2.autos, geist: s2.geistMover, lacke: s2.lacke, uploads: s2.lackUploads } : null,
        // S4b: Effekte – klassik-Seite (gelesene/gesetzte Spur-Abschnitte, Gründe des Verwerfens, Partikel/Funken des letzten Bilds) und Zeichner
        fx: { an: EFX, gen: EF.gen, ms: ST.fxMs, ...EF.stats, verworfen: Object.fromEntries(SPUR_GRUND.map((k, i) => [k, EF.stats.verworfen[i]]).slice(1)), warte: EF.nw,
          gitter: job && job.gitter ? { zellen: job.gitter.zellen, dreiecke: job.gitter.dreiecke, statik: job.gitter.statik, ms: job.gitter.ms } : null, seite: s2 && s2.fx ? { ...s2.fx } : null },
        schilder: ST.schilder ?? null, schilderZu: ST.schilderZu ?? null, feuerwerk: { ...EF.feuerStat, seite: s2 && s2.fx ? { feuer: s2.fx.feuer, feuerMax: s2.fx.feuerMax, feuerSumme: s2.fx.feuerSumme } : null } },
      klassikBilder: ctx.app.frames,
    };
  };
  const istRueckfall = () => !!(WEG === 's3' && (ST.lost != null || (job && job.env === ctx.env && job.phase === 'rueckfall')));
  return {
    bild,
    /** S4: Minikarte im F&F-Betrieb (aus main.js drawFrame, nach bild): klassik malt sie wie bisher in den eigenen Zeichenpuffer
     *  #c (karte.vorher = eigenes Bild mit 20/15 Hz, karte.kopie = Blit in die Ecke); #c ist auf die Karte beschnitten (karteClip) */
    karte(k, rect) {
      if (!KARTE || versteckt || !k || !k.sichtbar) return;
      const t = performance.now();
      k.vorher(rect); k.kopie(rect);
      const d = performance.now() - t;
      ST.karteN = (ST.karteN || 0) + 1; ST.karteMs = Math.round((ST.karteN === 1 ? d : 0.95 * ST.karteMs + 0.05 * d) * 1000) / 1000; ST.karteMax = Math.max(ST.karteMax || 0, Math.round(d * 10) / 10);
    },
    /** zeichnet F&F diese Strecke? (loadTrack: klassik-GPU-Arbeit wie Schatten backen/Shader übersetzen sparen; im Rückfall nein) */
    zeichnet: (key) => (WEG === 's2' ? key === KEY : (lage(), !istRueckfall())),
    /** steht die F&F-Welt der aktuellen Strecke? */
    bereit: () => (WEG === 's2' ? ST.bereit : (lage(), !!(job && job.env === ctx.env && job.phase === 'bereit'))),
    nachBereit: (f) => { if (WEG === 's2' ? ST.bereit : (lage(), (job && job.env === ctx.env && job.phase === 'bereit') || istRueckfall())) f(); else warte.push(f); },
    get status() { return ST; },
  };
}
