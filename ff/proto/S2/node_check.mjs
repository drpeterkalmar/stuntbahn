// S2 – Node-Probe ohne Browser: Passen Auto-Pose, Räder und Kamera aus der klassik-Laufzeit zur F&F-Welt (world.json)?
// Muster ff/proto/B3/headless.mjs: Strecke 4711-2-gp wie im Spiel (?seed=4711&d=2&g=1&p=1 → generate + Autopilot-Prüfung),
// Rennen mit Autopilot, Bildschleife wie main.js bild()/render(), Kamera aus dem echten CameraRig. Je Prüfstelle
// (Bahnmeter ab Start 0 / 500 / 1000 m) wird mit derselben Umrechnung wie im Browser (src/ff/ffmathe.js) die
// F&F-Karosseriematrix gebildet und gegen die Fahrbahn-Dreiecke der F&F-Welt (world.json, Straßen-Shader) gemessen:
//   Abstand des F&F-Bodenpunkts (Ursprung) zur Fahrbahnebene, Vorwärtsachse Z gegen Richtung wachsender s, Achse X (links)
//   gegen Richtung wachsender lat (F&F: links positiv), Y gegen die Flächennormale, Radaufstandspunkte (F&F-Boden + Federweg)
//   gegen die Fahrbahn, Kamera hinter/über dem Auto und das Auto im Bild (Quaternion in three.js-Konvention, Blick −Z).
// Aufruf (Repo-Wurzel): nice -n 10 node --max-old-space-size=700 ff/proto/S2/node_check.mjs [--welt ff/proto/S2/out/world.json]
//   [--stellen 0,500,1000] [--out ff/proto/S2/out/node_check.json]
import fs from 'fs';
import path from 'path';
import url from 'url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const val = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const WELT = path.resolve(ROOT, val('--welt', fs.existsSync(path.join(HERE, 'out', 'world.json')) ? 'ff/proto/S2/out/world.json' : 'ff/proto/S1/out/world.json'));
const STELLEN = val('--stellen', '0,500,1000').split(',').map(Number);
const OUT = path.resolve(ROOT, val('--out', 'ff/proto/S2/out/node_check.json'));

await imp('tests/node/three_haken.mjs');
const THREE = await import('three');
const { generate } = await imp('src/track/generator.js');
const { genOpt } = await imp('src/track/pruefung.js');
const { verifySync } = await imp('src/track/verify.js');
const { Race } = await imp('src/game/race.js');
const { ZIELJUBEL_STD } = await imp('src/game/zielstunt.js');
const { CAR_DEF } = await imp('src/physics/car.js');
const { WORLD_SCALE } = await imp('src/track/defs.js');
const { arcadePose } = await imp('src/core/arcadedrift.js');
const { CameraRig } = await imp('src/gfx/camera.js');
const FM = await imp('src/ff/ffmathe.js');

const r3 = (x) => Math.round(x * 1e3) / 1e3;
const ERR = [], OK = [];
const pruef = (name, cond, wert) => { (cond ? OK : ERR).push(name + ': ' + JSON.stringify(wert)); return cond; };

// ---------- F&F-Welt: Fahrbahn-Dreiecke (v7 = x, y, z, lat, s, hw, flag) mit xz-Raster ----------
const W = JSON.parse(fs.readFileSync(WELT, 'utf8'));
const dec = (o) => { const b = Buffer.from(o.b64, 'base64'), ab = new ArrayBuffer(b.length); new Uint8Array(ab).set(b); return new ({ f32: Float32Array, u32: Uint32Array }[o.dtype])(ab); };
const RV = dec(W.road.v), RI = dec(W.road.ix), NT = RI.length / 3, CELL = 8, grid = new Map();
for (let t = 0; t < NT; t++) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let j = 0; j < 3; j++) { const a = 7 * RI[3 * t + j]; x0 = Math.min(x0, RV[a]); x1 = Math.max(x1, RV[a]); z0 = Math.min(z0, RV[a + 2]); z1 = Math.max(z1, RV[a + 2]); }
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) { const key = i * 100003 + k; (grid.get(key) || grid.set(key, []).get(key)).push(t); }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Fahrbahn unter/über P: Dreieck (xz-Projektion) mit dem kleinsten Abstand entlang der Normale; Gradienten von s und lat */
function fahrbahn(P) {
  const L = grid.get(Math.floor(P[0] / CELL) * 100003 + Math.floor(P[2] / CELL)) || [];
  let best = null;
  for (const t of L) {
    const V = [0, 1, 2].map((j) => { const a = 7 * RI[3 * t + j]; return [RV[a], RV[a + 1], RV[a + 2], RV[a + 3], RV[a + 4]]; });
    const d0 = [V[1][0] - V[0][0], V[1][2] - V[0][2]], d1 = [V[2][0] - V[0][0], V[2][2] - V[0][2]], q = [P[0] - V[0][0], P[2] - V[0][2]];
    const det = d0[0] * d1[1] - d0[1] * d1[0]; if (Math.abs(det) < 1e-9) continue;
    const u = (q[0] * d1[1] - q[1] * d1[0]) / det, v = (d0[0] * q[1] - d0[1] * q[0]) / det;
    if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
    const p = (k) => V[0][k] + u * (V[1][k] - V[0][k]) + v * (V[2][k] - V[0][k]);
    const A = V[0].slice(0, 3), e1 = sub(V[1].slice(0, 3), A), e2 = sub(V[2].slice(0, 3), A);
    let n = nrm(crs(e1, e2)); if (n[1] < 0) n = n.map((x) => -x);
    const dist = dot(sub(P, A), n);
    if (best && Math.abs(dist) >= Math.abs(best.dist)) continue;
    // Gradient einer Größe f im Dreieck: g = a·e1⊥ + … aus Gram-Matrix (in der Dreiecksebene)
    const g11 = dot(e1, e1), g12 = dot(e1, e2), g22 = dot(e2, e2), gd = g11 * g22 - g12 * g12;
    const grad = (k) => { const f1 = V[1][k] - V[0][k], f2 = V[2][k] - V[0][k], a = (f1 * g22 - f2 * g12) / gd, b = (f2 * g11 - f1 * g12) / gd; return [a * e1[0] + b * e2[0], a * e1[1] + b * e2[1], a * e1[2] + b * e2[2]]; };
    best = { t, dist, y: p(1), lat: p(3), s: p(4), n, gs: nrm(grad(4)), gl: nrm(grad(3)) };
  }
  return best;
}

// ---------- Strecke wie im Spiel (main.js loadGenerated: seed 4711, d 2, Gelände, Generator-Version 3 = Code „p“) ----------
const t0 = performance.now();
let res = null, variant = 0;
for (;; variant++) { const lay = generate(4711, 2, genOpt('gel', variant, 3)); res = verifySync(lay); if (res.ok || variant >= 3) break; }
const env = { ...res.env, meta: { ...res.layout.meta, apTime: res.apTime, fixes: res.fixes } };
const T = env.track, L = T.line;
const strecke = { key: env.meta.key, name: env.meta.name, laenge: r3(L.total), punkte: L.n, variante: variant, entschaerft: res.fixes, autopilotOk: res.ok, apZeit: res.apTime != null ? r3(res.apTime) : null, ms: Math.round(performance.now() - t0) };
pruef('Strecke = Welt', strecke.key === W.quelle.key && variant === (W.quelle.variante || 0) && !res.fixes, { klassik: strecke.key, welt: W.quelle.key, variante: variant, entschaerft: res.fixes });

// ---------- Rennen (Autopilot) wie startRace, Bildschleife wie bild()/render() mit 60 Bildern/s ----------
const race = new Race(env, { assist: 'easy', wreck: false, autopilot: true, extras: true, autoExtras: true, brakeHelp: 'hint', fahrstil: 'brachial', zieljubel: ZIELJUBEL_STD, seed: 12345, splitRef: null, countdown: 3 });
const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.25, 4000 * WORLD_SCALE);
const rig = new CameraRig(cam); rig.setTrackCams(T); rig.mode = 'chase'; rig.init = false;
rig.carBox = new THREE.Box3(new THREE.Vector3(-1.1, -0.6, -2.5), new THREE.Vector3(1.1, 1.4, 2.5));
const DT = 1 / 120, rdt = 1 / 60, tempo = 1.25;
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
const plan = FM.radPlan(CAR_DEF.wheels.map((w) => [-w.x, 0.35, -w.z]));   // F&F-Modell mit klassik-Radlagen (X = −x, Z = −z)
pruef('radPlan Identität', JSON.stringify(plan) === '[0,1,2,3]', plan);
let acc = 0, prevPose = null, prog0 = null, ziel = 0;
const stellen = [];
for (let f = 0; f < 60 * 90 && ziel < STELLEN.length; f++) {
  acc += rdt * tempo; let n = 0;
  while (acc >= DT && n < 14) { prevPose = race.car.snapshot(); race.step(DT, { steer: 0, throttle: 0, brake: 0, steerRaw: 0, pitch: 0 }); acc -= DT; n++; }
  for (const e of race.events) if (e.type === 'reset' || e.type === 'skip' || e.type === 'rewind') { rig.init = false; prevPose = null; }
  race.events.length = 0;
  const c = race.car, a = acc / DT;
  let pose;
  if (prevPose) {
    pose = { pos: { x: prevPose.p[0] + (c.pos.x - prevPose.p[0]) * a, y: prevPose.p[1] + (c.pos.y - prevPose.p[1]) * a, z: prevPose.p[2] + (c.pos.z - prevPose.p[2]) * a }, frame: c.frame };
    qa.set(...prevPose.q); qb.set(c.q.x, c.q.y, c.q.z, c.q.w); qa.slerp(qb, a); pose.q = { x: qa.x, y: qa.y, z: qa.z, w: qa.w };
  } else pose = { pos: c.pos, q: c.q, frame: c.frame };
  pose.air = c.onGround === 0 && !c.surfaceKind && !c.crash; pose.wheels = c.wheels; pose.vel = c.v;
  if (c.arcade && c.arcade.beta && (!race.autopilotOnly || race.arcadeAuch)) pose = arcadePose(pose, c.frame, c.arcade.beta);
  rig.boost = c.boost; rig.driftCam = race.brachial || !!race.arcade;
  rig.update(rdt, pose, race.state === 'wreck', env.world, c.speed());
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const prog = race.tracker.progress();
  if (prog0 == null) prog0 = prog;
  const weg = prog - prog0;
  // Prüfstelle: 0 m erst nach 30 Bildern (Kamera eingeschwungen, Countdown), sonst beim Überschreiten des Bahnmeters
  if ((STELLEN[ziel] === 0 && f === 30) || (STELLEN[ziel] > 0 && weg >= STELLEN[ziel])) {
    const B = FM.koerper(pose.pos, pose.q), O = [B[12], B[13], B[14]], X = [B[0], B[1], B[2]], Y = [B[4], B[5], B[6]], Z = [B[8], B[9], B[10]];
    const fb = fahrbahn(O), R = FM.raeder(c.wheels, pose.lenkVersatz || 0, plan);
    const rad = R.map((r, v) => { const k = plan[v], w = CAR_DEF.wheels[k], P = [0, 1, 2].map((i) => O[i] + X[i] * -w.x + Z[i] * -w.z + Y[i] * r.t), g = fahrbahn(P); return { v, k, kontakt: !!c.wheels[k].contact, comp: r3(c.wheels[k].comp), t: r3(r.t), o: r3(r.o), abstand: g ? r3(g.dist) : null }; });
    const K = FM.kamera(cam), qk = K.quat;
    const rot = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyQuaternion(new THREE.Quaternion(qk[0], qk[1], qk[2], qk[3])); return [v.x, v.y, v.z]; };
    const fw = rot(0, 0, -1), up = rot(0, 1, 0), toCar = sub([pose.pos.x, pose.pos.y, pose.pos.z], K.pos), dCar = Math.hypot(...toCar);
    const st = {
      stelle: STELLEN[ziel], bild: f, t: r3(race.simTime), zustand: race.state, weg: r3(weg), lineS: r3(L.s[race.tracker.idx]), kmh: r3(c.speed() * 3.6), luft: pose.air ? 1 : 0, bodenRaeder: c.onGround,
      ursprung: O.map(r3), fahrbahn: fb ? { abstand: r3(fb.dist), s: r3(fb.s), lat: r3(fb.lat), sMinusS0: r3(fb.s - W.S0), vorwaerts_gs: r3(dot(Z, fb.gs)), links_glat: r3(dot(X, fb.gl)), oben_n: r3(dot(Y, fb.n)) } : null,
      raeder: rad,
      kamera: { pos: K.pos.map(r3), fovYgrad: r3((K.fovY * 180) / Math.PI), abstand: r3(dCar), hinter: r3(-dot(sub(K.pos, O), Z)), ueber: r3(dot(sub(K.pos, O), Y)), blickAufsAuto: r3(dot(fw, nrm(toCar))), obenY: r3(up[1]) },
    };
    stellen.push(st);
    const p = 'Stelle ' + st.stelle + ' m';
    if (pruef(p + ' Fahrbahn gefunden', !!fb, st.ursprung) && fb) {
      pruef(p + ' Bodenpunkt auf der Fahrbahn (|Abstand| < 0,12 m)', Math.abs(fb.dist) < 0.12, fb.dist);
      pruef(p + ' Z = Richtung wachsender s (> 0,95)', dot(Z, fb.gs) > 0.95, dot(Z, fb.gs));
      pruef(p + ' X = Richtung wachsender lat (links, > 0,95)', dot(X, fb.gl) > 0.95, dot(X, fb.gl));
      pruef(p + ' Y = Fahrbahnnormale (> 0,97)', dot(Y, fb.n) > 0.97, dot(Y, fb.n));
      pruef(p + ' s der Welt = Bahnmeter klassik + S0 (±3 m)', Math.abs(fb.s - W.S0 - L.s[race.tracker.idx]) < 3 || Math.abs(fb.s - W.S0 - L.s[race.tracker.idx]) > L.total - 3, [fb.s - W.S0, L.s[race.tracker.idx]]);
    }
    for (const r of rad) if (r.kontakt) pruef(p + ' Rad ' + r.v + ' (Kontakt) auf der Fahrbahn (|Abstand| < 0,08 m)', r.abstand != null && Math.abs(r.abstand) < 0.08, r.abstand);
    pruef(p + ' Kamera hinter dem Auto (> 3 m)', st.kamera.hinter > 3, st.kamera.hinter);
    pruef(p + ' Kamera über dem Bodenpunkt (> 0,8 m)', st.kamera.ueber > 0.8, st.kamera.ueber);
    pruef(p + ' Auto in Blickrichtung (cos > 0,9)', st.kamera.blickAufsAuto > 0.9, st.kamera.blickAufsAuto);
    ziel++;
  }
}
pruef('alle Stellen erreicht', ziel === STELLEN.length, { erreicht: ziel, soll: STELLEN.length });

// ---------- ganze Runde (auch Looping, Sprung, Steilkurven): alle 20 m Bahnmeter Karosserie gegen den Streckenrahmen ----------
// Fahrbahn = Fahrlinie (Punkt P, Tangente T, Hochachse N, rechts B); im Looping liegt die Fahrbahn nicht im Straßen-Shader
// (steile Dreiecke = Statik), deshalb hier gegen den Rahmen der Linie: Abstand (O − P)·N und Radaufstand (W − P)·N, Achsen
// Y·N, Z·T, X·(−B). Gilt nur mit Bodenkontakt aller Räder; im Flug (Sprung) zählt nur, dass die Matrix eine Drehung bleibt.
const runde = { proben: 0, kontakt: 0, looping: 0, kopfueber: 0, flug: 0, maxAbstand: 0, maxRad: 0, minYN: 1, minZT: 1, minXB: 1, schlecht: [] };
if (!argv.includes('--ohne-runde')) {
  const R2 = new Race(env, { assist: 'easy', wreck: false, autopilot: true, extras: true, autoExtras: true, brakeHelp: 'hint', fahrstil: 'brachial', zieljubel: ZIELJUBEL_STD, seed: 12345, splitRef: null, countdown: 0.5 });
  const P0 = R2.tracker.progress();
  let naechste = 20;
  const lp = (i) => [L.px[i], L.py[i], L.pz[i]], lv = (a, i) => [a[0][i], a[1][i], a[2][i]];
  for (let k = 0; k < 120 * 150 && R2.state !== 'finished'; k++) {
    R2.step(DT, { steer: 0, throttle: 0, brake: 0, steerRaw: 0, pitch: 0 }); R2.events.length = 0;
    const weg = R2.tracker.progress() - P0;
    if (weg < naechste) continue;
    naechste += 20;
    if (weg > L.total - 5) break;
    const c = R2.car, i = R2.tracker.idx, B = FM.koerper(c.pos, c.q), O = [B[12], B[13], B[14]], X = [B[0], B[1], B[2]], Y = [B[4], B[5], B[6]], Z = [B[8], B[9], B[10]];
    const P = lp(i), T = nrm(lv([L.tx, L.ty, L.tz], i)), N = nrm(lv([L.nx, L.ny, L.nz], i)), Rb = nrm(lv([L.bx, L.by, L.bz], i));
    const kontakt = c.wheels.filter((w) => w.contact).length, loop = !!(L.loop && L.loop[i]);
    runde.proben++; if (loop) runde.looping++; if (Y[1] < 0) runde.kopfueber++;
    // Drehung: Spalten orthonormal, rechtshändig
    const ortho = Math.abs(dot(X, Y)) < 1e-4 && Math.abs(dot(Y, Z)) < 1e-4 && Math.abs(dot(X, Z)) < 1e-4 && Math.abs(dot(crs(Y, Z), X) - 1) < 1e-4;
    if (!ortho) runde.schlecht.push({ weg: r3(weg), grund: 'keine Drehung' });
    if (kontakt < 4) { runde.flug += kontakt === 0 ? 1 : 0; continue; }
    runde.kontakt++;
    const ab = dot(sub(O, P), N), yn = dot(Y, N), zt = dot(Z, T), xb = -dot(X, Rb);
    // Radaufstand: F&F-Boden + Federweg (comp − COMP0) an der klassik-Radlage (= Endpunkt des Feder-Strahls der Physik).
    // Genau gegen die Fahrbahn-Dreiecke der F&F-Welt, wo es sie gibt (Straßen-Shader, Flächen-ny ≥ 0,5); im Looping (steile
    // Fahrbahn = Statik) nur grob gegen die Ebene des Streckenrahmens.
    let genau = 0, grob = 0;
    c.wheels.forEach((w, k2) => {
      const d = CAR_DEF.wheels[k2], Wp = [0, 1, 2].map((j) => O[j] + X[j] * -d.x + Z[j] * -d.z + Y[j] * (w.comp - FM.COMP0)), g = fahrbahn(Wp);
      if (g && Math.abs(g.dist) < 1) genau = Math.max(genau, Math.abs(g.dist));   // Dreieck derselben Ebene (nicht die Fahrbahn unter dem Looping)
      else {   // Rahmen des Linienpunkts, der dem Rad am nächsten liegt (Krümmung im Looping)
        let bj = i, bd = 1e9;
        for (let j = Math.max(0, i - 12); j <= Math.min(L.n - 1, i + 12); j++) { const q = Math.hypot(Wp[0] - L.px[j], Wp[1] - L.py[j], Wp[2] - L.pz[j]); if (q < bd) { bd = q; bj = j; } }
        grob = Math.max(grob, Math.abs(dot(sub(Wp, lp(bj)), nrm(lv([L.nx, L.ny, L.nz], bj)))));
      }
    });
    runde.maxAbstand = Math.max(runde.maxAbstand, Math.abs(ab)); runde.maxRad = Math.max(runde.maxRad, genau); runde.maxRadGrob = Math.max(runde.maxRadGrob || 0, grob);
    runde.minYN = Math.min(runde.minYN, yn); runde.minZT = Math.min(runde.minZT, zt); runde.minXB = Math.min(runde.minXB, xb);
    if (genau > 0.03 || grob > 0.05 || yn < 0.97 || zt < 0.9 || xb < 0.9) runde.schlecht.push({ weg: r3(weg), s: r3(L.s[i]), loop, kmh: r3(c.speed() * 3.6), ursprung_N: r3(ab), radGenau: r3(genau), radGrob: r3(grob), yn: r3(yn), zt: r3(zt), xb: r3(xb), obenY: r3(Y[1]) });
  }
  const ganz = runde.proben >= Math.floor((L.total - 25) / 20);
  pruef('Runde: Proben über die ganze Runde (alle 20 m)', ganz, { proben: runde.proben, soll: Math.floor((L.total - 25) / 20) });
  pruef('Runde: Looping befahren und kopfüber geprüft', runde.looping > 0 && runde.kopfueber > 0, { looping: runde.looping, kopfueber: runde.kopfueber });
  pruef('Runde: mit Bodenkontakt Räder auf der Fahrbahn (F&F-Dreiecke ≤ 3 cm, Looping: Linienrahmen am Rad ≤ 5 cm), Achsen im Streckenrahmen', runde.schlecht.length === 0, runde.schlecht.slice(0, 6));
}
// Startplatz der S1-Welt (Auto „p0“, Modell 0) gegen die klassik-Startpose: gleicher Ort?
const p0 = W.cars.find((c) => c.id === 'p0');
const out = { welt: path.relative(ROOT, WELT), strecke, Y_BODEN: r3(FM.Y_BODEN), COMP0: +FM.COMP0.toFixed(5), stellen, startplatzWelt: p0 ? p0.body.slice(12, 15) : null, runde: { ...runde, maxAbstand: r3(runde.maxAbstand), maxRad: r3(runde.maxRad), maxRadGrob: r3(runde.maxRadGrob || 0), minYN: r3(runde.minYN), minZT: r3(runde.minZT), minXB: r3(runde.minXB) }, ok: OK.length, fehler: ERR };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ strecke, Y_BODEN: out.Y_BODEN, COMP0: out.COMP0 }));
for (const s of stellen) console.log(JSON.stringify({ stelle: s.stelle, t: s.t, zustand: s.zustand, kmh: s.kmh, weg: s.weg, lineS: s.lineS, fahrbahn: s.fahrbahn, raeder: s.raeder.map((r) => [r.v, r.k, r.kontakt ? 1 : 0, r.t, r.abstand]), kamera: s.kamera }));
console.log('Runde: ' + JSON.stringify({ ...out.runde, schlecht: out.runde.schlecht.length }));
console.log(`${OK.length} ok, ${ERR.length} Fehler${ERR.length ? ':\n  ' + ERR.join('\n  ') : ''}`);
process.exit(ERR.length ? 1 : 0);
