// S4a – Node-Probe ohne Browser: Gehen Gegner- und Geist-Lagen durch dieselbe Umrechnung wie das Spielerauto und stehen ihre
// Räder auf der F&F-Fahrbahn? Ist die Zuordnung Fahrer → Modell und Lack stabil und kollisionsfrei?
// Muster ff/proto/S2/node_check.mjs (Räder gegen die Fahrbahn) und ff/proto/S3/korpus.mjs (Welt wie im Worker, Flächen der Welt):
//   1. Strecke wie im Spiel (pruefeZufall), Welt wie im Worker (weltAusLayout aus einem strukturierten Klon des layouts).
//   2. Rennen: Spieler mit Autopilot, GegnerFeld (Physik, keine Schiene), wie main.js startRace/gegnerSchritt. Je Gegner alle
//      20 m seines Wegs: Lage wie gfx/gegnervis.js sync (Physiklage, Arcade-Drift über arcadePose; im Browser zusätzlich
//      zwischen zwei Physikschritten interpoliert) → src/ff/ffmitfahrer.js Mitfahrer.bilde (koerper/raeder aus ffmathe.js wie beim
//      Spieler) → Radaufstand des gezeichneten Rads (F&F-Boden + Federweg an der klassik-Radlage, wie node_check.mjs) und
//      Berührpunkt der Physik gegen die nächste Fläche der Welt (Fahrbahn, Statik, Gelände). Grenze 2 cm, nur mit 4 Rädern am Boden.
//   3. Geist: Aufzeichnung des Spielers (race.ghostRec, gespeichert im Format von game/store.js: 8 Werte je Bild, 15 Hz), abgespielt
//      mit game/ghost.js; alle 20 m Mitfahrer.bilde (geist) → Bodenpunkt und Räder in Ruhelage gegen die Welt (der Geist hat keine
//      Einfederung: Abstand = Einfederung des Originals, deshalb nur berichtet, Grenze 8 cm wie node_check „Rad auf der Fahrbahn“).
//   4. Zuordnung: 300 Seeds × gegnerListe(5): gleicher Fahrer → dasselbe Aussehen (auch dasselbe Lack-Array), in jedem Feld keine
//      zwei gleichen (Modell, Lack), kein Gegner mit dem Modell des Spielers; Auswahl der 7 nächsten bei 9 Autos.
// Aufruf (Repo-Wurzel): nice -n 10 node --max-old-space-size=700 ff/proto/S4/node_mitfahrer.mjs [--strecke gel:4711:2] [--gegner 3]
//   [--out ff/proto/S4/out/node_mitfahrer.json]
import fs from 'fs';
import path from 'path';
import url from 'url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const val = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const OUT = path.resolve(ROOT, val('--out', 'ff/proto/S4/out/node_mitfahrer.json'));
const [ART, SEED, DIFF] = val('--strecke', 'gel:4711:2').split(':');
const NG = +val('--gegner', '3');
const GRENZE = 0.02;

await imp('tests/node/three_haken.mjs');
const { pruefeZufall } = await imp('src/track/pruefung.js');
const { prepare } = await imp('src/track/verify.js');
const { GEN_V } = await imp('src/track/defs.js');
const { Race } = await imp('src/game/race.js');
const { Ghost } = await imp('src/game/ghost.js');
const { ZIELJUBEL_STD } = await imp('src/game/zielstunt.js');
const { GegnerFeld, gegnerListe, FAHRER } = await imp('src/ai/gegner.js');
const { CAR_DEF } = await imp('src/physics/car.js');
const { arcadePose } = await imp('src/core/arcadedrift.js');
const FM = await imp('src/ff/ffmathe.js');
const MFM = await imp('src/ff/ffmitfahrer.js');
const { weltAusLayout, linienSchluessel } = await imp('src/ff/ffweltbau.js');

const r3 = (x) => Math.round(x * 1e3) / 1e3;
const ERR = [], OK = [];
const pruef = (name, cond, wert) => { (cond ? OK : ERR).push(name + ': ' + JSON.stringify(wert)); console.log((cond ? 'ok   ' : 'FEHL ') + name + ' ' + JSON.stringify(wert).slice(0, 300)); return cond; };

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

/* ---------- 1. Strecke und Welt ---------- */
const t0 = performance.now();
const R0 = await pruefeZufall(+SEED, +DIFF, ART, GEN_V);
const env = { ...(R0.env || prepare(R0.layout)), meta: { ...R0.layout.meta } }, L = env.track.line;
const WR = weltAusLayout(structuredClone(R0.layout), { art: ART });
const W = WR.welt;
pruef('Welt gebaut, Schlüssel = Fahrlinie der Physik', !WR.fehler.length && WR.info.schluessel === linienSchluessel(L), { key: env.meta.key, schluessel: WR.info.schluessel, fehler: WR.fehler.slice(0, 3) });
const RV = W.road.v, RI = W.road.ix, rd = [], st = [];
for (let k = 0; k < RI.length; k += 3) rd.push([0, 1, 2].map((j) => [RV[7 * RI[k + j]], RV[7 * RI[k + j] + 1], RV[7 * RI[k + j] + 2]]));
for (const id in W.chunks) for (const g of W.chunks[id].tris) for (let k = 0; k < g.pos.length; k += 9) st.push([0, 1, 2].map((j) => [g.pos[k + 3 * j], g.pos[k + 3 * j + 1], g.pos[k + 3 * j + 2]]));
const RG = raster(rd), SG = raster(st), N = W.land.near, ext = -N.x0;
const hAt = (x, z) => {
  const fi = (x - N.x0) / N.d, fj = (z - N.z0) / N.d, i = Math.max(0, Math.min(N.nx - 2, Math.floor(fi))), j = Math.max(0, Math.min(N.nz - 2, Math.floor(fj)));
  const u = Math.max(0, Math.min(1, fi - i)), v = Math.max(0, Math.min(1, fj - j)), k = j * N.nx + i, a = N.h[k], b = N.h[k + 1], c = N.h[k + N.nx], d = N.h[k + N.nx + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
};
const flaeche = (Q) => {
  let best = { art: 'keine', d: 1e9 };
  for (const tt of RG.at(Q[0], Q[2])) { const d = punktDreieck(Q, ...RG.tris[tt]); if (d < best.d) best = { art: 'Fahrbahn', d }; }
  for (const tt of SG.at(Q[0], Q[2])) { const d = punktDreieck(Q, ...SG.tris[tt]); if (d < best.d) best = { art: 'Statik', d }; }
  if (Math.abs(Q[0]) < ext - 1 && Math.abs(Q[2]) < ext - 1) { const d = Math.abs(hAt(Q[0], Q[2]) - Q[1]); if (d < best.d) best = { art: 'Gelände', d }; }
  return best;
};
const PLAN = FM.radPlan(CAR_DEF.wheels.map((w) => [-w.x, 0.35, -w.z]));   // F&F-Modell mit klassik-Radlagen (wie node_check.mjs)
const planVon = () => PLAN;
/** gezeichnete Radaufstände eines F&F-Eintrags (Bodenpunkt + Federweg entlang Y an der klassik-Radlage) */
function radPunkte(e) {
  const B = e.body, O = [B[12], B[13], B[14]], X = [B[0], B[1], B[2]], Y = [B[4], B[5], B[6]], Z = [B[8], B[9], B[10]];
  return PLAN.map((k, v) => { const w = CAR_DEF.wheels[k], t = e.raeder ? e.raeder[v].t : 0; return [0, 1, 2].map((i) => O[i] + X[i] * -w.x + Z[i] * -w.z + Y[i] * t); });
}

/* ---------- 2. Rennen mit Gegnern ---------- */
const race = new Race(env, { assist: 'easy', wreck: false, autopilot: true, extras: true, autoExtras: true, brakeHelp: 'hint', fahrstil: 'brachial', zieljubel: ZIELJUBEL_STD, seed: 4242, splitRef: null, countdown: 0.5 });
const feld = new GegnerFeld(env, { anzahl: NG, staerke: 'ebenbuertig', seed: 4242, startplatz: 'auto', wreckOn: false, assist: 'easy', aufholhilfe: false, schiene: 'nie' });
feld.spielerAufstellen(race);
race.mitGegnern = true;
const MF = new MFM.Mitfahrer({ koerper: FM.koerper, raeder: FM.raeder });
const DT = 1 / 120, I0 = { steer: 0, throttle: 0, brake: 0, steerRaw: 0, pitch: 0 };
const G = feld.fahrer.map((g) => ({ id: g.id, name: g.info.name, weg: 0, naechste: 20, last: null, proben: 0, kontakt: 0, maxRad: 0, maxKontakt: 0, ausfaelle: [], art: {} }));
const P0 = race.tracker.progress();
let k = 0;
// bis alle Gegner eine ganze Runde gefahren sind (nach dem Ziel des Spielers fährt das Feld weiter, wie main.js nach „finish“)
for (; k < 120 * 400 && !G.every((S) => S.weg > L.total - 5); k++) {
  race.step(DT, I0);
  feld.step(DT, race);
  const A = feld.ausweichen(race, DT); race.ap.avoid = A.versatz; race.ap.vCap = A.vCap;
  race.events.length = 0; feld.events.length = 0;
  feld.fahrer.forEach((g, i) => {
    const c = g.car, S = G[i];
    if (S.last) S.weg += Math.hypot(c.pos.x - S.last[0], c.pos.y - S.last[1], c.pos.z - S.last[2]);
    S.last = [c.pos.x, c.pos.y, c.pos.z];
    if (S.weg < S.naechste || S.weg > L.total - 5) return;
    S.naechste += 20; S.proben++;
    if (g.modus !== 'physik' || c.wheels.filter((w) => w.contact).length < 4) return;
    S.kontakt++;
    // Lage wie gegnervis.js sync (a = 1): Physiklage, Arcade-Drift
    let pose = { pos: c.pos, q: c.q };
    if (c.arcade && c.arcade.beta) { pose.frame = c.frame; pose = arcadePose(pose, c.frame, c.arcade.beta); }
    const [e] = MF.bilde([{ id: 'g' + g.id, info: g.info, pos: pose.pos, q: pose.q, wheels: c.wheels, lenkVersatz: pose.lenkVersatz || 0 }], [0, 0, 0], 0, planVon, []);
    radPunkte(e).forEach((Pt, v) => {
      const kk = PLAN[v], w = c.wheels[kk], fr = flaeche(Pt), fk = flaeche([w.hx, w.hy, w.hz]);
      S.maxRad = Math.max(S.maxRad, fr.d); S.maxKontakt = Math.max(S.maxKontakt, fk.d); S.art[fr.art] = (S.art[fr.art] || 0) + 1;
      const beta = (c.arcade && c.arcade.beta) || 0;
      if (fk.d > GRENZE) (S.physikAus ||= []).push({ weg: r3(S.weg), rad: kk, physik: r3(fk.d), flaecheKontakt: fk.art, mat: w.mat, kmh: r3(c.speed() * 3.6) });
      if (fr.d > GRENZE || fk.d > GRENZE) S.ausfaelle.push({ weg: r3(S.weg), rad: kk, gezeichnet: r3(fr.d), physik: r3(fk.d), flaeche: fr.art, flaecheKontakt: fk.art, arcadeBeta: r3(beta), kmh: r3(c.speed() * 3.6), federweg: r3(w.comp - FM.COMP0), t: r3(e.raeder[v].t), neigung: r3(Math.acos(Math.max(-1, Math.min(1, e.body[4] * w.nx + e.body[5] * w.ny + e.body[6] * w.nz))) * 57.3) });
      if (!beta) S.maxRadOhneDrift = Math.max(S.maxRadOhneDrift || 0, fr.d);
    });
  });
}
const zeitRennen = r3(race.simTime || k * DT);
for (const S of G) {
  S.maxRad = r3(S.maxRad); S.maxKontakt = r3(S.maxKontakt);
  console.log('Gegner ' + S.name + ': ' + JSON.stringify({ weg: Math.round(S.weg), proben: S.proben, kontakt: S.kontakt, maxRad: S.maxRad, maxKontakt: S.maxKontakt, ausfaelle: S.ausfaelle.length, flaechen: S.art }));
}
const gute = G.filter((S) => S.weg >= L.total - 30 && S.kontakt >= 0.5 * Math.floor(L.total / 20));
pruef('mindestens zwei Gegner über eine ganze Runde geprüft (alle 20 m, 4 Räder am Boden)', gute.length >= 2, G.map((S) => ({ name: S.name, weg: Math.round(S.weg), kontakt: S.kontakt, soll: Math.floor(L.total / 20) })));
// Berührpunkt der Physik ≤ 2 cm. Gezeichnetes Rad ≤ 2 cm, außer bei den zwei bekannten Ursachen, die dieselbe Umrechnung auch
// beim Spieler hat bzw. die klassik genauso zeigt: (a) Arcade-Drift – gegnervis.js stellt die Karosserie quer (arcadePose), die
// Drehung um die Hochachse hebt auf gewölbter Fahrbahn ein Rad an; (b) Karosserie > 2° gegen die Flächennormale am Rad geneigt –
// F&F setzt das Rad entlang der Karosserie-Hochachse um den Federweg (S3 §7 „Rad-Darstellung“, ffmathe.js).
for (const S of G) {
  const rest = S.ausfaelle.filter((a) => !a.arcadeBeta && a.neigung < 2), drift = S.ausfaelle.filter((a) => a.arcadeBeta), neig = S.ausfaelle.filter((a) => !a.arcadeBeta && a.neigung >= 2);
  S.ursachen = { arcadeDrift: drift.length, neigung: neig.length, rest: rest.length };
  // Berührpunkt der Physik > 2 cm: bekannt nur, wenn die nächste Fläche das Gelände ist (Physik-Gelände ≠ abgesenktes Grafik-Gelände
  // neben der Fahrbahn, S3 §7 „spiral“; klassik zeichnet dort genauso)
  const PA = S.physikAus || [], paRest = PA.filter((a) => a.flaecheKontakt !== 'Gelände');
  S.ursachen.physikGelaende = PA.length - paRest.length; S.ursachen.physikRest = paRest.length;
  pruef(`Gegner ${S.name}: Berührpunkte der Physik ≤ 2 cm (außer auf dem Gelände neben der Fahrbahn, bekannt); gezeichnete Räder ≤ 2 cm außer bei Arcade-Drift oder Neigung > 2° (bekannt)`, paRest.length === 0 && rest.length === 0, { maxRad: S.maxRad, maxKontakt: S.maxKontakt, proben: S.kontakt * 4, ausfaelle: S.ausfaelle.length, ursachen: S.ursachen, rest: rest.slice(0, 4), physikRest: paRest.slice(0, 4), physikGelaende: PA.slice(0, 3) });
}

/* ---------- 3. Geist aus der Spielerfahrt ---------- */
const geist = { proben: 0, maxBoden: 0, maxRad: 0, ueber8: 0, fertig: race.state === 'finished' };
if (race.state === 'finished') {
  const rec = race.ghostRec(), n = Math.floor(rec.length / 16), d = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) {   // wie store.js speichern/laden: Lage, Quaternion auf Int16, Tempo
    for (let q = 0; q < 3; q++) d[i * 8 + q] = Math.fround(rec[i * 16 + q]);
    for (let q = 0; q < 4; q++) d[i * 8 + 3 + q] = Math.round(rec[i * 16 + 3 + q] * 32767) / 32767;
    d[i * 8 + 7] = Math.round(rec[i * 16 + 14] * 100) / 100;
  }
  const gh = new Ghost({ hz: 15, frames: n, data: d, nitro: [] }), MG = new MFM.Mitfahrer({ koerper: FM.koerper, raeder: FM.raeder });
  let last = null, weg = 0, naechste = 20;
  for (let t = 0; t < n / 15; t += 1 / 60) {
    const P = gh.sample(t);
    if (last) weg += Math.hypot(P.pos.x - last[0], P.pos.y - last[1], P.pos.z - last[2]);
    last = [P.pos.x, P.pos.y, P.pos.z];
    const [e] = MG.bilde([{ id: 'geist', geist: true, pos: P.pos, q: P.q }], [0, 0, 0], 0, planVon, []);
    if (weg < naechste) continue;
    naechste += 20;
    const B = e.body, fb = flaeche([B[12], B[13], B[14]]);
    if (B[5] < 0.97 || fb.d > 0.5) continue;   // nur aufrecht und am Boden (Sprung, Looping: kein Vergleich in Ruhelage)
    geist.proben++;
    geist.maxBoden = Math.max(geist.maxBoden, fb.d);
    for (const Pt of radPunkte(e)) { const f = flaeche(Pt); geist.maxRad = Math.max(geist.maxRad, f.d); if (f.d > 0.08) { geist.ueber8++; if ((geist.stellen ||= []).length < 6) geist.stellen.push({ weg: r3(weg), d: r3(f.d), boden: r3(fb.d), obenY: r3(B[5]), kmh: r3(P.pos && d[Math.min(n - 1, Math.floor(t * 15)) * 8 + 7] * 3.6) }); } }
    geist.eintrag = { model: e.model, lack: e.lack, fade: e.fade, shadow: e.shadow, steer: e.steer, spin: r3(e.spin) };
  }
  geist.maxBoden = r3(geist.maxBoden); geist.maxRad = r3(geist.maxRad);
  // dieselbe Umrechnung wie beim Spieler: an jedem Aufzeichnungsbild k (t = k/15, keine Interpolation) Geist-Karosserie aus
  // Ghost.sample + Mitfahrer.bilde gegen koerper(Lage des Spielers in race.rec, ungerundet)
  let dPos = 0, dRot = 0;
  for (let i = 0; i < n; i++) {
    const P = gh.sample(i / 15), [e] = MG.bilde([{ id: 'geist', geist: true, pos: P.pos, q: P.q }], [0, 0, 0], 0, planVon, []);
    const Bs = FM.koerper(rec.slice(i * 16, i * 16 + 3), rec.slice(i * 16 + 3, i * 16 + 7).map((x, j, a) => x / Math.hypot(...a)));
    dPos = Math.max(dPos, Math.hypot(e.body[12] - Bs[12], e.body[13] - Bs[13], e.body[14] - Bs[14]));
    for (let j = 0; j < 11; j++) if (j % 4 !== 3) dRot = Math.max(dRot, Math.abs(e.body[j] - Bs[j]));
  }
  geist.gleichSpieler = { bilder: n, maxLage: +dPos.toExponential(2), maxAchse: +dRot.toExponential(2) };
}
console.log('Geist: ' + JSON.stringify(geist));
pruef('Geist: Aufzeichnung der Spielerfahrt abgespielt und alle 20 m geprüft', geist.fertig && geist.proben >= 0.5 * Math.floor(L.total / 20), geist);
pruef('Geist: dieselbe Umrechnung wie der Spieler (je Aufzeichnungsbild Lage ≤ 5 mm, Achsen ≤ 1e-3; Rundung des Speicherformats)', geist.gleichSpieler && geist.gleichSpieler.maxLage <= 0.005 && geist.gleichSpieler.maxAchse <= 1e-3, geist.gleichSpieler);
// nur berichtet: Räder des Geists in Ruhelage gegen die Welt (die Aufzeichnung hat keine Einfederung, 15 Hz linear dazwischen)
console.log('Geist Räder in Ruhelage (Bericht): ' + JSON.stringify({ maxBoden: geist.maxBoden, maxRad: geist.maxRad, ueber8cm: geist.ueber8, stellen: geist.stellen }));
pruef('Geist: Modell des Spielers, Geister-Lack, durchscheinend, ohne Kontaktschatten', geist.eintrag && geist.eintrag.model === 0 && geist.eintrag.fade < 0.5 && geist.eintrag.shadow === 0, geist.eintrag);

/* ---------- 4. Zuordnung Fahrer → Modell und Lack ---------- */
const seen = new Map(); let felder = 0, kollision = [], spielerGleich = 0, instabil = 0, arrayNeu = 0;
for (const sm of [0, 3]) for (let seed = 1; seed <= 300; seed++) {
  const liste = gegnerListe(5, 'ebenbuertig', seed * 7919 + sm);
  felder++;
  const looks = liste.map((g) => MFM.aussehen(g, sm));
  looks.forEach((a, i) => {
    const key = liste[i].name + '|' + sm, v = seen.get(key);
    if (!v) seen.set(key, a); else { if (v.model !== a.model || v.lack.join() !== a.lack.join()) instabil++; if (v.lack !== a.lack) arrayNeu++; }
    if (a.model === sm) spielerGleich++;
  });
  const sig = looks.map((a) => a.model + ':' + a.lack.join());
  if (new Set(sig).size !== sig.length) kollision.push(seed);
}
const tab = FAHRER.map((f) => ({ name: f.name, farbe: '#' + f.farbe.toString(16).padStart(6, '0'), modell: MFM.aussehen(f, 0).model, rang: MFM.aussehen(f, 0).rang }));
console.log('Fahrer → Modell (Spieler Modell 0): ' + JSON.stringify(tab));
pruef('Zuordnung: alle Fahrer der Liste haben einen festen Rang', FAHRER.every((f) => MFM.FAHRER_RANG[f.name]), FAHRER.map((f) => f.name));
pruef('Zuordnung stabil über 600 Felder (gleiches Modell, gleicher Lack, dasselbe Lack-Array)', instabil === 0 && arrayNeu === 0, { felder, instabil, arrayNeu });
pruef('Zuordnung kollisionsfrei für 5 Gegner (kein Feld mit zwei gleichen Modell+Lack) und nie das Modell des Spielers', kollision.length === 0 && spielerGleich === 0, { kollision: kollision.slice(0, 5), spielerGleich });
// gleiches Modell nur bei deutlich verschiedenem Lack (kleinster RGB-Abstand sRGB 0…255 zwischen zwei Fahrern mit gleichem Modell)
let minAbst = 1e9, paar = null;
for (let i = 0; i < FAHRER.length; i++) for (let j = i + 1; j < FAHRER.length; j++) {
  if (MFM.aussehen(FAHRER[i], 0).model !== MFM.aussehen(FAHRER[j], 0).model) continue;
  const a = FAHRER[i].farbe, b = FAHRER[j].farbe, dd = Math.hypot(((a >> 16) & 255) - ((b >> 16) & 255), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255));
  if (dd < minAbst) { minAbst = dd; paar = [FAHRER[i].name, FAHRER[j].name]; }
}
pruef('gleiches Modell nur bei deutlich verschiedenem Lack (RGB-Abstand > 150)', minAbst > 150, { minAbst: Math.round(minAbst), paar });
// Auswahl: 9 fremde Autos → die 7 nächsten zur Kamera
const neun = Array.from({ length: 9 }, (_, i) => ({ id: 'x' + i, info: { name: 'X' + i, farbe: 0x334455 + i }, pos: { x: (i % 2 ? 1 : -1) * (5 + 10 * i), y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }));
const aus = new MFM.Mitfahrer({ koerper: FM.koerper, raeder: FM.raeder }).bilde(neun, [0, 0, 0], 0, null, []);
pruef('9 fremde Autos: die 7 nächsten zur Kamera', aus.length === 7 && aus.every((e) => +e.id.slice(1) < 7), aus.map((e) => e.id));

const out = { strecke: { key: env.meta.key, laenge: r3(L.total), art: ART }, gegner: G.map((S) => ({ ...S, last: undefined, physikAus: (S.physikAus || []).slice(0, 20), ausfaelle: S.ausfaelle.slice(0, 20), anzahlAusfaelle: S.ausfaelle.length })), rennzeit: zeitRennen, geist, fahrer: tab, felder, ms: Math.round(performance.now() - t0), ok: OK.length, fehler: ERR };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`${OK.length} ok, ${ERR.length} Fehler (${out.ms} ms)${ERR.length ? ':\n  ' + ERR.join('\n  ').slice(0, 3000) : ''}`);
process.exit(ERR.length ? 1 : 0);
