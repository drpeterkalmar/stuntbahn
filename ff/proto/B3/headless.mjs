// B3 – Stuntbahn klassik ohne Browser: Strecke bauen (wie main.js loadGenerated → pruefeZufall → loadTrack), Rennen mit
// Autopilot bzw. Fahrhilfe Leicht fahren und je Bild genau die Daten ausgeben, die ein fremdes Render-Backend (F&F) je Bild
// bräuchte: Auto-Pose (wie main.js render(): Zwischenbild aus prevPose/aktuellem Zustand, alpha = acc/DT), je Rad
// Lage/Einfederung/Drehwinkel/Lenkwinkel/Bodenkontakt (Formel wie gfx/carmesh.js sync, Radmitte aus der Physik) und die
// Kamera aus gfx/camera.js CameraRig (three.js nur als Mathe-Bibliothek, über tests/node/three_haken.mjs aus lib/).
// Nichts in src/ wird verändert; die Bildschleife ist main.js bild()/render() nachgebaut (Zeilen in der Notiz B3).
//
// Aufruf (vom Repo-Wurzelverzeichnis):
//   nice -n 10 node --max-old-space-size=600 ff/proto/B3/headless.mjs [--seed=4711] [--d=1] [--art=flat|gel|3d] [--gv=1]
//     [--modus=autopilot|leicht] [--fahrstil=brachial|sauber] [--sek=20] [--countdown=3] [--takt=30] [--tempo=1]
//     [--kamera=chase,cockpit] [--aspekt=1.7778] [--out=ff/proto/B3/out/lauf.json]
//   --takt   Bilder je Sekunde Echtzeit (Ausgabe je Bild); --tempo Spieltempo (Sim-Sekunden je Echtzeit-Sekunde, im Spiel
//            GAME_SPEEDS: Leicht/Original 1,25, Mittel 1,0). Standard 1 → ein Bild je 1/30 s Sim-Zeit.
//   --sek    Renndauer in Sim-Sekunden NACH dem Countdown (Countdown wie im Spiel 3 s, Auto steht mit Bremse).
import fs from 'fs';
import path from 'path';
import url from 'url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const ms = () => performance.now();

// three.js wie im Browser aus lib/ (Importmap-Ersatz) – nur für CameraRig/Quaternionen, kein Renderer
await imp('tests/node/three_haken.mjs');
const THREE = await import('three');
const { generate } = await imp('src/track/generator.js');
const { genOpt } = await imp('src/track/pruefung.js');
const { verifySync } = await imp('src/track/verify.js');
const { Race, GAME_SPEEDS } = await imp('src/game/race.js');
const { ZIELJUBEL_STD } = await imp('src/game/zielstunt.js');
const { CAR_DEF } = await imp('src/physics/car.js');
const { WORLD_SCALE } = await imp('src/track/defs.js');
const { arcadePose } = await imp('src/core/arcadedrift.js');
const { CameraRig, CAM_MODES } = await imp('src/gfx/camera.js');

const SEED = +arg('seed', 4711), DIFF = +arg('d', 1), ART = arg('art', 'flat'), GV = +arg('gv', 1);
const MODUS = arg('modus', 'autopilot'), FAHRSTIL = arg('fahrstil', 'brachial');
const SEK = +arg('sek', 20), COUNTDOWN = +arg('countdown', 3), TAKT = +arg('takt', 30), TEMPO = +arg('tempo', 1);
const KAMERAS = arg('kamera', 'chase,cockpit').split(',').filter((k) => CAM_MODES.includes(k));
const ASPEKT = +arg('aspekt', 16 / 9);
const OUT = path.resolve(ROOT, arg('out', 'ff/proto/B3/out/lauf.json'));
const DT = 1 / 120;   // main.js:80
const r4 = (x) => Math.round(x * 1e4) / 1e4, r6 = (x) => Math.round(x * 1e6) / 1e6;

// ---------- 1. Strecke wie im Spiel: Code „4711-1“ = seed 4711, Stufe 1, flach, Generator-Version 1 (ui.js:495 →
// main.js newTrack → loadGenerated → pruefeZufall: Autopilot-Probefahrt, ggf. entschärfen bzw. nächste Variante) ----------
let rss = process.memoryUsage().rss, rssMax = rss;
const merkRss = () => { rss = process.memoryUsage().rss; if (rss > rssMax) rssMax = rss; };
const t0 = ms();
let res = null, variant = 0;
for (;; variant++) {   // = track/pruefung.js pruefeZufall, synchron (verifySync statt verify)
  const lay = generate(SEED, DIFF, genOpt(ART, variant, GV));
  res = verifySync(lay);
  if (res.ok || ART === 'flat' || variant >= 3) break;
}
const tBau = ms() - t0;
const env = { ...res.env, meta: { ...res.layout.meta, apTime: res.apTime, fixes: res.fixes } };   // wie main.js loadTrack:718
const T = env.track, L = T.line;
merkRss();

// ---------- 2. Rennen wie main.js startRace (Einstellungen = Standardwerte aus game/store.js:69) ----------
const race = new Race(env, {
  assist: MODUS === 'leicht' ? 'easy' : MODUS === 'mittel' ? 'medium' : MODUS === 'original' ? 'original' : 'easy',
  wreck: false, autopilot: MODUS === 'autopilot', extras: true, autoExtras: true, brakeHelp: 'hint',
  fahrstil: FAHRSTIL, zieljubel: ZIELJUBEL_STD, seed: 12345, splitRef: null, countdown: COUNTDOWN,
});
// Kameras wie main.js:96/173 (fov 62°, near 0,25 m, far 4000 × Weltmaßstab), Streckenmasten wie loadTrack:746
const rigs = KAMERAS.map((mode) => {
  const cam = new THREE.PerspectiveCamera(62, ASPEKT, 0.25, 4000 * WORLD_SCALE);
  const rig = new CameraRig(cam);
  rig.setTrackCams(T);
  rig.mode = mode; rig.init = false;
  // rig.carBox: im Spiel aus dem Automodell (main.js carLocalBox) – nur für die Stoßstangen-Kamera; hier Ersatzwerte
  // aus carLocalBox (main.js:1603)
  rig.carBox = new THREE.Box3(new THREE.Vector3(-1.1, -0.6, -2.5), new THREE.Vector3(1.1, 1.4, 2.5));
  return { mode, cam, rig };
});

// ---------- 3. Bildschleife wie main.js bild() + render() ----------
const ZERO = { steer: 0, throttle: 0, brake: 0, steerRaw: 0, pitch: 0 };   // Autopilot/Leicht „Hände weg“
const D = CAR_DEF, hubY = (comp) => D.mountY - D.rest + comp;   // Radmitte über dem Federweg (car.js:374–381)
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qv = new THREE.Vector3();
const frames = [];
let acc = 0, prevPose = null, lastPos = null;
let weg = 0, vmax = 0, vmaxF = 0, steps = 0, tPhys = 0, tKam = 0, tPose = 0, ereig = {};
const ende = COUNTDOWN + SEK, rdt = 1 / TAKT;
const tLauf = ms();
while (race.simTime < ende - 1e-9 && race.state !== 'finished') {
  // (main.js:1341–1358) Akku in Sim-Zeit, höchstens 14 Schritte je Bild, prevPose = Zustand VOR dem letzten Schritt
  acc += rdt * TEMPO;
  let n = 0;
  const tp = ms();
  while (acc >= DT && n < 14) {
    prevPose = race.car.snapshot();
    race.step(DT, ZERO);
    acc -= DT; n++; steps++;
    const c = race.car;
    if (lastPos) { const d = Math.hypot(c.pos.x - lastPos[0], c.pos.y - lastPos[1], c.pos.z - lastPos[2]); if (d < 5) weg += d; }
    lastPos = [c.pos.x, c.pos.y, c.pos.z];
    vmax = Math.max(vmax, c.speed()); vmaxF = Math.max(vmaxF, c.fwdSpeed());
  }
  if (n >= 14) acc = 0;
  tPhys += ms() - tp;
  // handleEvents (main.js:1512–1518): versetzt → Kamera neu ansetzen, keine Zwischenbild-Interpolation
  for (const e of race.events) { ereig[e.type] = (ereig[e.type] || 0) + 1; if (e.type === 'reset' || e.type === 'skip' || e.type === 'rewind') { for (const R of rigs) R.rig.init = false; prevPose = null; } }
  race.events.length = 0;
  // Pose (main.js:1721–1738): Körper interpoliert, Räder aus dem aktuellen Physikzustand
  const tq = ms();
  const c = race.car, a = acc / DT;
  let pose;
  if (prevPose) {
    pose = { pos: { x: prevPose.p[0] + (c.pos.x - prevPose.p[0]) * a, y: prevPose.p[1] + (c.pos.y - prevPose.p[1]) * a, z: prevPose.p[2] + (c.pos.z - prevPose.p[2]) * a }, q: null, frame: c.frame };
    qa.set(prevPose.q[0], prevPose.q[1], prevPose.q[2], prevPose.q[3]); qb.set(c.q.x, c.q.y, c.q.z, c.q.w); qa.slerp(qb, a);
    pose.q = { x: qa.x, y: qa.y, z: qa.z, w: qa.w };
  } else pose = { pos: c.pos, q: c.q, frame: c.frame };
  pose.air = c.onGround === 0 && !c.surfaceKind && !c.crash;
  pose.wheels = c.wheels; pose.vel = c.v;
  const view0 = rigs.length ? rigs[0].rig.view : 'chase';
  if (c.arcade && c.arcade.beta && (!race.autopilotOnly || race.arcadeAuch) && view0 !== 'cockpit' && view0 !== 'bumper') pose = arcadePose(pose, c.frame, c.arcade.beta);
  // Räder: Weltlage der Radmitte = Pose · (x, mountY − rest + comp, z); Lenkwinkel nur vorn; Drehwinkel = Abrollwinkel
  // (carmesh.js:424–431: pivot.rotation.y = −steer, spin.rotation.x = −spin)
  qa.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
  const raeder = c.wheels.map((w) => {
    qv.set(w.x, hubY(w.comp), w.z).applyQuaternion(qa);
    return { p: [r4(pose.pos.x + qv.x), r4(pose.pos.y + qv.y), r4(pose.pos.z + qv.z)], c: r4(w.comp), rot: r4(w.spin), st: r4(w.steer), k: w.contact ? 1 : 0, m: w.contact ? w.mat : -1 };
  });
  tPose += ms() - tq;
  // Kamera (main.js:1773–1784): Verfolger/Cockpit … aus CameraRig, rdt = Echtzeit des Bilds, Tempo in m/s
  const tk = ms();
  const cams = {};
  for (const R of rigs) {
    const { rig, cam } = R;
    rig.boost = c.boost;
    rig.speedLook = race.assistKey === 'medium' && !race.autopilotOnly ? 1 : 0;
    rig.driftCam = race.brachial || !!race.arcade;
    const zs = race.state === 'finished' && !!race.zstunt && race.zstunt.tN != null;
    if (zs && !rig.zielStunt && (rig.mode === 'cockpit' || rig.mode === 'bumper')) rig.init = false;
    rig.zielStunt = zs;
    rig.update(rdt, pose, race.state === 'wreck', env.world, c.speed());
    cam.updateMatrixWorld();
    const v = cam.view && cam.view.enabled ? cam.view : null;
    cams[R.mode] = { p: [r4(cam.position.x), r4(cam.position.y), r4(cam.position.z)], q: [r6(cam.quaternion.x), r6(cam.quaternion.y), r6(cam.quaternion.z), r6(cam.quaternion.w)], up: [r4(cam.up.x), r4(cam.up.y), r4(cam.up.z)], fovY: r4(cam.fov), asp: r4(cam.aspect), near: cam.near, far: cam.far, view: rig.view, off: v ? [r4(v.fullWidth), v.fullHeight, v.offsetX, r4(v.offsetY), r4(v.width), v.height] : null };
  }
  tKam += ms() - tk;
  frames.push({
    t: r4(race.simTime), state: race.state, rz: r4(race.time), idx: race.tracker.idx, alpha: r4(a), n,
    pos: [r4(pose.pos.x), r4(pose.pos.y), r4(pose.pos.z)], q: [r6(pose.q.x), r6(pose.q.y), r6(pose.q.z), r6(pose.q.w)],
    kmh: r4(c.speed() * 3.6), vF: r4(c.fwdSpeed()), boden: c.onGround, luft: pose.air ? 1 : 0, nitro: r4(c.boost || 0),
    bremse: r4(c.input.brake || 0), lv: pose.lenkVersatz ? r4(pose.lenkVersatz) : 0, raeder: raeder, cam: cams,
  });
  if (frames.length % 30 === 0) merkRss();
}
const tGes = ms() - tLauf;
merkRss();
const simSek = race.simTime;

const out = {
  meta: {
    code: `${SEED}-${DIFF}${ART === 'gel' ? '-g' : ART === '3d' ? '-3d' : ''}${GV >= 3 ? 'p' : GV === 2 ? 'h' : ''}`, key: env.meta.key, name: env.meta.name,
    seed: SEED, diff: DIFF, art: ART, gv: GV, variante: variant, entschaerft: res.fixes, apZeit: res.apTime, ok: res.ok,
    modus: MODUS, assist: race.assistKey, autopilotOnly: race.autopilotOnly, fahrstil: race.fahrstil, brachial: race.brachial,
    countdown: COUNTDOWN, sek: SEK, takt: TAKT, tempo: TEMPO, spieltempoImSpiel: GAME_SPEEDS[race.assistKey], dt: DT,
    weltmassstab: WORLD_SCALE, strecke: { n: L.n, laenge: r4(L.total), geschlossen: !!L.closed, startIdx: T.start.idx, checkpoints: race.cps.length },
    auto: { raeder: D.wheels.map((w) => ({ x: w.x, z: w.z, vorn: !!w.front })), mountY: D.mountY, wheelR: D.wheelR, rest: D.rest, maxComp: D.maxComp, comp0: r6(D.mass * 9.81 / 4 / D.k) },
    kameras: KAMERAS, aspekt: ASPEKT,
    felder: {
      t: 'Sim-Zeit s (race.simTime)', state: 'countdown|running|reset|wreck|finished', rz: 'Rennzeit s', idx: 'Linienpunkt (Tracker)',
      alpha: 'Zwischenbild-Anteil acc/DT (main.js render)', n: 'Physikschritte in diesem Bild',
      pos: 'Auto-Mitte Welt (m), interpoliert', q: 'Auto-Lage Quaternion x,y,z,w (Auto: x rechts, y oben, z hinten)',
      kmh: '|v| km/h', vF: 'Tempo längs m/s', boden: 'Räder mit Kontakt', luft: 'Flug (alle Räder frei, nicht Looping/Röhre)',
      nitro: 'Nitro-Stärke 0…1 (Flammen)', bremse: 'Bremspedal 0…1 (Bremslicht im Rennen)', lv: 'Arcade-Drift Lenkversatz rad (Vorderräder zusätzlich)',
      raeder: 'FL, FR, HL, HR: p Radmitte Welt (Physik-Achse, Modell-Radmitte weicht ab), c Einfederung m, rot Abrollwinkel rad, st Lenkwinkel rad (> 0 rechts), k Bodenkontakt, m Belag (MAT, −1 frei)',
      cam: 'je Kameraart: p Position, q Lage (three.js, Blick −z), up, fovY senkrecht in Grad, asp, near, far, view (gezeigte Ansicht), off setViewOffset [fullW, fullH, x, y, w, h] (Cockpit)',
    },
  },
  statistik: {
    bilder: frames.length, physikSchritte: steps, simSek: r4(simSek), rennSek: r4(race.time), weg_m: r4(weg), vmax_kmh: r4(vmax * 3.6), vmaxLaengs_kmh: r4(vmaxF * 3.6),
    ms_bau_inkl_probefahrt: Math.round(tBau), ms_gesamt: Math.round(tGes), ms_physik: Math.round(tPhys), ms_kamera: Math.round(tKam), ms_pose: Math.round(tPose),
    ms_je_simSek: r4(tGes / simSek), ms_physik_je_simSek: r4(tPhys / simSek), ms_kamera_je_simSek: r4(tKam / simSek),
    rss_mb: Math.round(rss / 1048576), rss_max_mb: Math.round(rssMax / 1048576), ereignisse: ereig, crashs: race.crashes, endZustand: race.state,
  },
  frames,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
const S = out.statistik;
console.log(`Strecke ${out.meta.code} (${out.meta.name}, Schlüssel ${out.meta.key}): ${L.n} Linienpunkte, ${L.total.toFixed(0)} m, ${L.closed ? 'Rundkurs' : 'offen'}, Autopilot-Probefahrt ${res.ok ? res.apTime.toFixed(2) + ' s' : 'gescheitert'}, entschärft ${res.fixes}, Variante ${variant}; Bau+Probe ${S.ms_bau_inkl_probefahrt} ms`);
console.log(`Modus ${MODUS} (assist ${race.assistKey}${race.autopilotOnly ? ', reiner Autopilot' : ''}${race.brachial ? ', Brachial' : ''}), Countdown ${COUNTDOWN} s + ${SEK} s, ${TAKT} Bilder/s × Tempo ${TEMPO}: ${S.bilder} Bilder, ${S.physikSchritte} Schritte, Zustand ${S.endZustand}, Crashs ${S.crashs}`);
console.log(`Gefahrene Strecke ${S.weg_m.toFixed(1)} m, max. Tempo ${S.vmax_kmh.toFixed(1)} km/h (längs ${S.vmaxLaengs_kmh.toFixed(1)})`);
console.log(`Rechenzeit je Sim-Sekunde: gesamt ${S.ms_je_simSek.toFixed(2)} ms (Physik ${S.ms_physik_je_simSek.toFixed(2)}, Kamera ${S.ms_kamera_je_simSek.toFixed(2)} für ${KAMERAS.length} Rigs), RSS ${S.rss_mb} MB (max ${S.rss_max_mb} MB)`);
console.log(`Ereignisse: ${JSON.stringify(S.ereignisse)} → ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
