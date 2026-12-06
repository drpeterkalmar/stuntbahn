// S4b – Node-Probe ohne Browser: Liegen die Reifenspuren, die klassik für eine Fahrt mit Drift legt, im F&F-Bild auf der
// F&F-Fahrbahn? Werden sie dort, wo die waagrechte Spur-Textur des Zeichners nicht trägt (steile Fläche, zweite Ebene darüber oder
// darunter), verworfen? Kommen Qualm, Staub und Funken aus denselben Zuständen?
// Muster ff/proto/S4/node_mitfahrer.mjs (Strecke wie im Spiel, Welt wie im Worker, Rennen mit Autopilot und Gegnern):
//   1. Welt wie im Worker (weltAusLayout) und das Raster der Spur-Flächen wie im Worker (ffeffekte.js spurGitter).
//   2. Rennen: Spieler mit Autopilot (bremst vor Kurven, rutscht), GegnerFeld mit Arcade-Drift; je Physikschritt klassik-Effekte
//      wie main.js (fx.step für den Spieler, fx.gegnerStep für Gegner in voller Physik), je Bild fx.update und der Leser
//      ffeffekte.js Effekte.bild (dieselbe Funktion wie im Browser) mit Mitschrift jedes gelesenen Abschnitts.
//   3. Jeder durchgelassene Abschnitt: an Anfang, Mitte, Ende alle Flächen, die die Spur-Textur lesen (Straßen-Shader-Dreiecke und
//      nach oben zeigende Statik der Spur-Materialien), exakt per Dreieck in XZ: keine zweite Ebene (sonst Geisterspur auf der
//      Brücke), und die Fläche des Autos liegt 3 cm (Anhebung der klassik-Ecken) unter dem Spurpunkt (Grenze ±2 cm wie die
//      Radprobe aus S4a). Verworfene: Gründe gezählt, Beispiele.
// Aufruf (Repo-Wurzel): nice -n 10 node --max-old-space-size=700 ff/proto/S4/node_effekte.mjs [--strecke gel:4711:2] [--gegner 3]
//   [--out ff/proto/S4/out/node_effekte.json]
import fs from 'fs';
import path from 'path';
import url from 'url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const val = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const OUT = path.resolve(ROOT, val('--out', 'ff/proto/S4/out/node_effekte.json'));
const [ART, SEED, DIFF] = val('--strecke', 'gel:4711:2').split(':');
const NG = +val('--gegner', '3');

await imp('tests/node/three_haken.mjs');
const THREE = await import('three');
const { pruefeZufall } = await imp('src/track/pruefung.js');
const { prepare } = await imp('src/track/verify.js');
const { GEN_V } = await imp('src/track/defs.js');
const { Race } = await imp('src/game/race.js');
const { ZIELJUBEL_STD } = await imp('src/game/zielstunt.js');
const { GegnerFeld } = await imp('src/ai/gegner.js');
const { CarFX } = await imp('src/gfx/fx.js');
const EFM = await imp('src/ff/ffeffekte.js');
const { weltAusLayout, linienSchluessel } = await imp('src/ff/ffweltbau.js');

const r3 = (x) => Math.round(x * 1e3) / 1e3;
const ERR = [], OK = [];
const pruef = (name, cond, wert) => { (cond ? OK : ERR).push(name + ': ' + JSON.stringify(wert)); console.log((cond ? 'ok   ' : 'FEHL ') + name + ' ' + JSON.stringify(wert).slice(0, 400)); return cond; };

/* ---------- Geometrie (wie ff/proto/S3/korpus.mjs) ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function raster(tris, CELL = 8) {
  const g = new Map();
  tris.forEach((T, t) => {
    const x0 = Math.min(T[0][0], T[1][0], T[2][0]), x1 = Math.max(T[0][0], T[1][0], T[2][0]), z0 = Math.min(T[0][2], T[1][2], T[2][2]), z1 = Math.max(T[0][2], T[1][2], T[2][2]);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) { const key = i * 100003 + k; (g.get(key) || g.set(key, []).get(key)).push(t); }
  });
  return { tris, at: (x, z) => g.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || [] };
}
function punktDreieck(P, A, B, C) {   // Ericson 5.1.5
  const ab = sub(B, A), ac = sub(C, A), ap = sub(P, A), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return Math.hypot(...ap);
  const bp = sub(P, B), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return Math.hypot(...bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return Math.hypot(...sub(P, [A[0] + v * ab[0], A[1] + v * ab[1], A[2] + v * ab[2]])); }
  const cp = sub(P, C), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return Math.hypot(...cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return Math.hypot(...sub(P, [A[0] + w * ac[0], A[1] + w * ac[1], A[2] + w * ac[2]])); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return Math.hypot(...sub(P, [B[0] + w * (C[0] - B[0]), B[1] + w * (C[1] - B[1]), B[2] + w * (C[2] - B[2])])); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return Math.hypot(...sub(P, [A[0] + ab[0] * v + ac[0] * w, A[1] + ab[1] * v + ac[1] * w, A[2] + ab[2] * v + ac[2] * w]));
}

/* ---------- 1. Strecke, Welt, Raster ---------- */
const t0 = performance.now();
const R0 = await pruefeZufall(+SEED, +DIFF, ART, GEN_V);
const env = { ...(R0.env || prepare(R0.layout)), meta: { ...R0.layout.meta } }, L = env.track.line;
const WR = weltAusLayout(structuredClone(R0.layout), { art: ART });
const W = WR.welt;
pruef('Welt gebaut, Schlüssel = Fahrlinie der Physik', !WR.fehler.length && WR.info.schluessel === linienSchluessel(L), { key: env.meta.key, schluessel: WR.info.schluessel });
const tg = performance.now(), G = EFM.spurGitter(W), gitterMs = Math.round(performance.now() - tg);
// Radprobe wie S4a: nächste Fläche der ganzen Welt (Fahrbahn, alle Statik einschließlich Randsteinen, Gelände)
const rdA = [], stA = [];
for (let q = 0; q < W.road.ix.length; q += 3) rdA.push([0, 1, 2].map((j) => [W.road.v[7 * W.road.ix[q + j]], W.road.v[7 * W.road.ix[q + j] + 1], W.road.v[7 * W.road.ix[q + j] + 2]]));
for (const id in W.chunks) for (const g of W.chunks[id].tris) for (let q = 0; q < g.pos.length; q += 9) stA.push([0, 1, 2].map((j) => [g.pos[q + 3 * j], g.pos[q + 3 * j + 1], g.pos[q + 3 * j + 2]]));
const RGa = raster(rdA), SGa = raster(stA), NL = W.land.near, extL = -NL.x0;
const hAtL = (x, z) => {
  const fi = (x - NL.x0) / NL.d, fj = (z - NL.z0) / NL.d, i = Math.max(0, Math.min(NL.nx - 2, Math.floor(fi))), j = Math.max(0, Math.min(NL.nz - 2, Math.floor(fj)));
  const u = Math.max(0, Math.min(1, fi - i)), v = Math.max(0, Math.min(1, fj - j)), k = j * NL.nx + i, a = NL.h[k], b = NL.h[k + 1], c = NL.h[k + NL.nx], d = NL.h[k + NL.nx + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
};
const naechste = (Q) => {
  let best = { art: 'keine', d: 1e9 };
  for (const tt of RGa.at(Q[0], Q[2])) { const d = punktDreieck(Q, ...RGa.tris[tt]); if (d < best.d) best = { art: 'Fahrbahn', d }; }
  for (const tt of SGa.at(Q[0], Q[2])) { const d = punktDreieck(Q, ...SGa.tris[tt]); if (d < best.d) best = { art: 'Statik', d }; }
  if (Math.abs(Q[0]) < extL - 1 && Math.abs(Q[2]) < extL - 1) { const d = Math.abs(hAtL(Q[0], Q[2]) - Q[1]); if (d < best.d) best = { art: 'Gelände', d }; }
  return best;
};
console.log('Raster: ' + JSON.stringify({ zellen: G.zellen, eintraege: G.idx.length, dreiecke: G.dreiecke, statik: G.statik, kb: Math.round((G.tri.byteLength + G.idx.byteLength + G.keys.byteLength + G.start.byteLength) / 1024), ms: gitterMs }));

// exakte Flächen, die die Spur-Textur lesen: Straßen-Shader-Dreiecke + nach oben zeigende Statik der Spur-Materialien
const TRK = (m) => m === 9 || m === 11 || (m > 16 && m < 20);
const flaechen = [];
{
  const v = W.road.v, ix = W.road.ix;
  for (let t = 0; t < ix.length; t += 3) flaechen.push([0, 1, 2].map((j) => [v[7 * ix[t + j]], v[7 * ix[t + j] + 1], v[7 * ix[t + j] + 2]]));
  for (const id in W.chunks) for (const g of W.chunks[id].tris) {
    if (!TRK(g.mat)) continue;
    const p = g.pos, n = g.nrm;
    for (let k = 0; k < p.length; k += 9) {
      const A = [p[k], p[k + 1], p[k + 2]], B = [p[k + 3], p[k + 4], p[k + 5]], C = [p[k + 6], p[k + 7], p[k + 8]];
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...N) || 1; N = N.map((x) => x / l);
      if (N[0] * (n[k] + n[k + 3] + n[k + 6]) + N[1] * (n[k + 1] + n[k + 4] + n[k + 7]) + N[2] * (n[k + 2] + n[k + 5] + n[k + 8]) < 0) N = N.map((x) => -x);
      if (N[1] > 0.6) flaechen.push([A, B, C]);
    }
  }
}
const CELL = 8, FG = new Map();
flaechen.forEach((T, t) => {
  const x0 = Math.min(T[0][0], T[1][0], T[2][0]), x1 = Math.max(T[0][0], T[1][0], T[2][0]), z0 = Math.min(T[0][2], T[1][2], T[2][2]), z1 = Math.max(T[0][2], T[1][2], T[2][2]);
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) { const key = i * 100003 + k; (FG.get(key) || FG.set(key, []).get(key)).push(t); }
});
/** alle Höhen der Spur-Flächen genau über/unter (x, z) */
function hoehen(x, z) {
  const out = [];
  for (const t of FG.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || []) {
    const [A, B, C] = flaechen[t], d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]);
    if (Math.abs(d) < 1e-9) continue;
    const a = ((B[0] - x) * (C[2] - z) - (C[0] - x) * (B[2] - z)) / d, b = ((C[0] - x) * (A[2] - z) - (A[0] - x) * (C[2] - z)) / d, c = 1 - a - b;
    if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
    out.push(a * A[1] + b * B[1] + c * C[1]);
  }
  return out;
}

/* ---------- 2. Rennen mit klassik-Effekten ---------- */
const race = new Race(env, { assist: 'easy', wreck: false, autopilot: true, extras: true, autoExtras: true, brakeHelp: 'hint', fahrstil: 'brachial', zieljubel: ZIELJUBEL_STD, seed: 4242, splitRef: null, countdown: 0.5 });
const feld = new GegnerFeld(env, { anzahl: NG, staerke: 'ebenbuertig', seed: 4242, startplatz: 'auto', wreckOn: false, assist: 'easy', aufholhilfe: false, schiene: 'nie' });
feld.spielerAufstellen(race);
race.mitGegnern = true;
const fx = new CarFX({ add() {}, remove() {} });
fx.rich = true;   // wie main.js im F&F-Betrieb
const cam = { quaternion: new THREE.Quaternion(), position: new THREE.Vector3() };
const EF = new EFM.Effekte();
EF.probe = [];
EF.zuruecksetzen(fx);
const DT = 1 / 120, I0 = { steer: 0, throttle: 0, brake: 0, steerRaw: 0, pitch: 0 };
const weg = feld.fahrer.map(() => ({ w: 0, last: null })), HERKUNFT = new Array(fx.skids.max);
const sum = { bilder: 0, tkn: 0, tknMax: 0, nt: 0, ntMax: 0, nf: 0, nfMax: 0, qualm: 0, staub: 0, spielerAbschnitte: 0, gegnerAbschnitte: 0 };
let k = 0, kopf = fx.skids.head;
for (; k < 120 * 400 && !weg.every((S) => S.w > L.total - 5); k++) {
  race.step(DT, I0);
  feld.step(DT, race);
  const A = feld.ausweichen(race, DT); race.ap.avoid = A.versatz; race.ap.vCap = A.vCap;
  const merk = (h0, wer, beta) => { for (let h = h0; h !== fx.skids.head; h = (h + 1) % fx.skids.max) HERKUNFT[h] = { wer, drift: !!beta }; };
  let h0 = fx.skids.head;
  fx.step(DT, race.car, race.state);
  merk(h0, 'spieler', race.car.arcade && race.car.arcade.beta);
  feld.fahrer.forEach((g, i) => { if (g.modus === 'physik' && g.zustand !== 'start') { h0 = fx.skids.head; fx.gegnerStep(DT, g.car, i, true); merk(h0, 'g' + i, g.car.arcade && g.car.arcade.beta); } });
  // Herkunft der neuen Abschnitte (Spieler: Spur-Nummern 0…3 in fx.skids.last; hier nur Zählung über den Kopf je Aufrufer)
  race.events.length = 0; feld.events.length = 0;
  feld.fahrer.forEach((g, i) => { const c = g.car, S = weg[i]; if (S.last) S.w += Math.hypot(c.pos.x - S.last[0], c.pos.y - S.last[1], c.pos.z - S.last[2]); S.last = [c.pos.x, c.pos.y, c.pos.z]; });
  if (k % 2 === 1) {   // ein F&F-Bild je 1/60 s
    cam.position.set(race.car.pos.x, race.car.pos.y + 3, race.car.pos.z + 6);
    fx.update(1 / 60, cam);
    const o = EF.bild(fx, true, G);
    sum.bilder++; sum.tkn += o.tkn; sum.tknMax = Math.max(sum.tknMax, o.tkn); sum.nt += o.nt; sum.ntMax = Math.max(sum.ntMax, o.nt); sum.nf += o.nf; sum.nfMax = Math.max(sum.nfMax, o.nf);
    sum.qualm += EF.stats.qualm; sum.staub += EF.stats.staub;
    // Splat-Format des Zeichners: 8 Floats, halbe Breite 0,13, Stärke 0…1
    for (let j = 0; j < o.tkn; j++) if (!(o.tk[8 * j + 4] === Math.fround(0.13) && o.tk[8 * j + 6] > 0.05 && o.tk[8 * j + 6] <= 1)) { sum.formatFehler = (sum.formatFehler || 0) + 1; break; }
  }
  kopf = fx.skids.head;
}
const rennzeit = r3(k * DT);
console.log('Fahrt: ' + JSON.stringify({ rennzeit, spielerZustand: race.state, gegnerWeg: weg.map((S) => Math.round(S.w)), ...sum, stats: EF.stats }));

/* ---------- 3. Abschnitte gegen die Flächen der Welt ---------- */
// Achtung: Der Ring wird bei langen Fahrten überschrieben; die Herkunft gilt für den zuletzt geschriebenen Abschnitt je Index,
// die Mitschrift des Lesers kommt aber spätestens ein Bild (2 Physikschritte) nach dem Schreiben – passt.
const P = EF.probe, LIFT = EFM.SPUR.lift;
const ausw = { gelesen: P.length, durch: 0, gruende: {}, punkte: 0, ohneFlaeche: 0, geister: [], abw: [], abwDrift: [], abwRest: [], weit: {}, radprobe: [], herkunft: {}, beispiele: {} };
for (const e of P) {
  const [ri, Q, ny, g] = e, H0 = HERKUNFT[ri] || { wer: '?', drift: false };
  const grund = EFM.SPUR_GRUND[g];
  ausw.gruende[grund] = (ausw.gruende[grund] || 0) + 1;
  const hk = ausw.herkunft[H0.wer] || (ausw.herkunft[H0.wer] = { gelesen: 0, durch: 0, drift: 0 });
  hk.gelesen++; if (H0.drift) hk.drift++;
  if (g) { const B = ausw.beispiele[grund] || (ausw.beispiele[grund] = []); if (B.length < 3) B.push({ wer: H0.wer, p: Q.slice(0, 3).map(r3), ny: r3(ny), hoehen: hoehen(Q[0], Q[2]).map(r3) }); continue; }
  ausw.durch++; hk.durch++;
  const pts = [0, 3, 6, 9].map((o) => Q.slice(o, o + 3));
  pts.push([0, 1, 2].map((i) => 0.5 * (Q[i] + Q[3 + i])), [0, 1, 2].map((i) => 0.5 * (Q[6 + i] + Q[9 + i])));
  pts.push([0, 1, 2].map((i) => 0.5 * (pts[4][i] + pts[5][i])));
  pts.forEach(([px, py0, pz], pi) => {
    const py = py0 - LIFT * Math.abs(ny), H = hoehen(px, pz);
    ausw.punkte++;
    if (!H.length) { ausw.ohneFlaeche++; return; }
    // Fläche des Autos = nächste Höhe; jede Fläche weiter als SPUR.ebene daneben zeigte die Spur auf einer anderen Ebene
    let best = 1e9; for (const h of H) if (Math.abs(py - h) < Math.abs(best)) best = py - h;
    // Radprobe: nur die Kantenmitten (= Berührpunkte der Räder aus der Physik); Ecken (±0,13 m entlang der Querachse des
    // Autos) und Mitte (Sehne bis 3 m über Kuppen) nur berichtet
    (pi === 4 || pi === 5 ? (H0.drift ? ausw.abwDrift : ausw.abw) : ausw.abwRest).push(best);
    // Berührpunkt (Kantenmitte) gegen die nächste Fläche der ganzen Welt (wie die Radprobe S4a), wenn die Spur-Fläche > 2 cm weg ist
    if ((pi === 4 || pi === 5) && Math.abs(best) > 0.02) { const f = naechste([px, py, pz]); ausw.weit[f.art + (f.d <= 0.02 ? '≤2cm' : '>2cm')] = (ausw.weit[f.art + (f.d <= 0.02 ? '≤2cm' : '>2cm')] || 0) + 1; if (!H0.drift) ausw.radprobe.push(f.d); }
    else if (pi === 4 || pi === 5) { if (!H0.drift) ausw.radprobe.push(Math.abs(best)); }
    if (H.some((h) => Math.abs(py - h) > EFM.SPUR.ebene)) ausw.geister.push({ wer: H0.wer, p: [r3(px), r3(py0), r3(pz)], hoehen: H.map(r3) });
  });
}
const vert = (X) => { const A = X.map(Math.abs).sort((a, b) => a - b), q = (f) => r3(A[Math.min(A.length - 1, Math.floor(f * A.length))] || 0); return { n: A.length, median: q(0.5), p95: q(0.95), max: r3(A[A.length - 1] || 0), ueber2cm: A.filter((x) => x > 0.02).length, ueber5cm: A.filter((x) => x > 0.05).length }; };
const abw = vert(ausw.abw), abwDrift = vert(ausw.abwDrift), abwRest = vert(ausw.abwRest), radprobe = vert(ausw.radprobe);
console.log('Abschnitte: ' + JSON.stringify({ gelesen: ausw.gelesen, durch: ausw.durch, gruende: ausw.gruende, herkunft: ausw.herkunft, punkte: ausw.punkte, ohneFlaeche: ausw.ohneFlaeche, geister: ausw.geister.length, abw, abwDrift, abwRest, radprobe, weit: ausw.weit, beispiele: ausw.beispiele }).slice(0, 2400));
pruef('Fahrt mit Drift legt Spuren (klassik-Ringpuffer), der Leser übergibt sie im Splat-Format des Zeichners', ausw.gelesen > 200 && sum.tkn > 100 && !sum.formatFehler && sum.tknMax <= EFM.SPUR_MAX, { gelesen: ausw.gelesen, gesetzt: sum.tkn, tknMax: sum.tknMax, formatFehler: sum.formatFehler || 0 });
pruef('kein durchgelassener Spurpunkt über/unter einer zweiten Fläche, die die Spur-Textur liest (keine Geisterspur)', ausw.geister.length === 0, ausw.geister.slice(0, 5));
pruef('Berührpunkte der Spur (Kantenmitten, ohne Arcade-Drift) auf der Welt wie die Radprobe S4a: nächste Fläche ≤ 2 cm bei 95 %; Abstand zur Spur-Fläche darunter und mit Drift nur berichtet', radprobe.n > 0 && radprobe.p95 <= 0.02, { radprobe, spurFlaecheOhneDrift: abw, spurFlaecheMitDrift: abwDrift, eckenMitte: abwRest, ueber2cmNaechste: ausw.weit });
pruef('durchgelassene Spurpunkte ohne Fläche genau darunter (Rand der Fahrbahn) ≤ 10 %', ausw.ohneFlaeche <= 0.1 * ausw.punkte, { ohneFlaeche: ausw.ohneFlaeche, punkte: ausw.punkte });
pruef('Qualm und Staub aus den klassik-Partikeln übertragen (Art nach Farbe), Funkenpfad ohne Fehler', sum.qualm > 0 && sum.ntMax <= 512 && sum.nfMax <= 256, { qualmSumme: sum.qualm, staubSumme: sum.staub, ntMax: sum.ntMax, nfMax: sum.nfMax, ohneArt: EF.stats.ohneArt });
// Zurücksetzen (Streckenwechsel, Menü, Neustart): danach keine alten Partikel/Funken, keine alten Abschnitte
fx.reset();
EF.zuruecksetzen(fx);
const o2 = EF.bild(fx, true, G);
pruef('nach dem Zurücksetzen: neue Generation, 0 Splats, 0 Partikel, 0 Funken', o2.tkn === 0 && o2.nt === 0 && o2.nf === 0 && o2.gen > 1, { gen: o2.gen, tkn: o2.tkn, nt: o2.nt, nf: o2.nf });

const out = { strecke: { key: env.meta.key, laenge: r3(L.total), art: ART, gegner: NG }, gitter: { zellen: G.zellen, eintraege: G.idx.length, dreiecke: G.dreiecke, statik: G.statik, ms: gitterMs },
  fahrt: { rennzeit, ...sum, stats: EF.stats }, abschnitte: { ...ausw, abw, abwDrift, abwRest, radprobe, geister: ausw.geister.slice(0, 20) }, ms: Math.round(performance.now() - t0), ok: OK.length, fehler: ERR };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`${OK.length} ok, ${ERR.length} Fehler (${out.ms} ms)${ERR.length ? ':\n  ' + ERR.join('\n  ').slice(0, 3000) : ''}`);
process.exit(ERR.length ? 1 : 0);
