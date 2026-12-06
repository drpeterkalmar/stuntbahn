// ff/proto/S3/korpus.mjs – Korpus Etappe S3: jede Strecke wie im Spiel laden, die F&F-Welt wie im Browser-Worker bauen
// (src/ff/ffweltbau.js mit einem strukturierten Klon des layouts, also ohne gemeinsame Objekte mit der Physik) und prüfen:
//   - Umrechnung ohne Fehler, Linien-Schlüssel der Welt = Fahrlinie der Physik (dieselbe Strecke)
//   - Räder gegen die F&F-Welt über die ganze Runde wie ff/proto/S2/node_check.mjs (Autopilot, alle 20 m, alle 4 Räder mit
//     Kontakt), Grenze 2 cm, je Rad zwei Punkte gegen die nächste Fläche der Welt (Straßen-Shader-Dreiecke, Statik = Bauwerke
//     samt steiler Fahrbahn, Gelände-Nahraster; 3D-Abstand Punkt–Dreieck):
//       „Kontakt“ = Berührpunkt der Physik (car.wheels[k].hx/hy/hz) – liegt die Fläche der Welt da, wo die Physik fährt?
//       „Rad“     = Aufstandspunkt des gezeichneten Rads (F&F-Boden + Federweg wie node_check.mjs) – berührt das Bild-Rad die Fläche?
//   - Gelände nirgends über der Fahrbahn (Prüfung im Weltbau + Linienpunkte gegen das Nahraster), kein Baum auf der Fahrbahn
//   - Dauer, Größe, Dreiecke, Bäume; je Bausteinart Fahrbahn-Dreiecke im Straßen-Shader bzw. als Statik
// Aufruf (Repo-Wurzel; ein Prozess je Block, Ergebnis wird an die Datei angehängt):
//   nice -n 10 node --max-old-space-size=700 ff/proto/S3/korpus.mjs [--von 0] [--bis 44] [--out ff/proto/S3/out/korpus.jsonl]
//   nice -n 10 node ff/proto/S3/korpus.mjs --liste            (nur die Streckenliste)
//   nice -n 10 node ff/proto/S3/korpus.mjs --auswerten [--out …jsonl] [--json ff/proto/S3/korpus.json]
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const val = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const OUT = path.resolve(ROOT, val('--out', 'ff/proto/S3/out/korpus.jsonl'));
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const r3 = (x) => Math.round(x * 1e3) / 1e3;
const GRENZE = 0.02;   // höchstens 2 cm Rad ↔ Fahrbahn

/* ---------- Streckenliste (fest, 44 Strecken) ---------- */
const SAM = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/sammlung.json'), 'utf8'));
const samIds = SAM.cols ? SAM.cols.id : SAM.tracks.map((t) => t.id), samNames = SAM.cols ? SAM.cols.name : SAM.tracks.map((t) => t.name);
const LISTE = [];
for (const seed of [4711, 2026]) for (const diff of [1, 2, 3]) for (const mode of ['flat', 'gel', '3d']) LISTE.push({ id: `zufall ${seed}-${diff} ${mode}`, art: mode, gen: { seed, diff, mode } });
for (let d = 1; d <= 7; d++) LISTE.push({ id: `tag 2026-12-0${d}`, art: 'gel', gen: { seed: 20261200 + d, diff: 2, mode: 'gel' } });   // Strecke des Tages: daySeed, d 2, Streckenart Standard (gel)
for (let i = 0; i < 15; i++) { const k = Math.round((i * (samIds.length - 1)) / 14); LISTE.push({ id: samIds[k], art: 'sammlung', sam: k }); }
LISTE.push({ id: 'demo', art: 'demo', fest: 'demo' }, { id: 'galerie', art: 'galerie', fest: 'galerie' }, { id: 'galerie gel', art: 'galerie', fest: 'galerieGel' });
for (const s of (await imp('src/track/showcase.js')).SHOWCASE) LISTE.push({ id: s.id, art: 'trk', show: s.id });
if (argv.includes('--liste')) { LISTE.forEach((t, i) => console.log(i, t.id)); process.exit(0); }

/* ---------- Auswertung der Ergebnisdatei ---------- */
if (argv.includes('--auswerten')) {
  const rows = fs.readFileSync(OUT, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const last = new Map(); for (const r of rows) last.set(r.nr, r);
  const R = [...last.values()].sort((a, b) => a.nr - b.nr);
  const gruppen = {}, bau = {};
  for (const r of R) {
    for (const g of r.ausfaelle || []) { const k = g.grund + ' @ ' + g.typ; (gruppen[k] ||= { n: 0, strecken: new Set(), max: 0 }); gruppen[k].n++; gruppen[k].strecken.add(r.id); gruppen[k].max = Math.max(gruppen[k].max, g.wert || 0); }
    for (const [t, v] of Object.entries(r.bausteine || {})) { const b = (bau[t] ||= { shader: 0, statik: 0, strecken: 0, radMax: 0, ausfaelle: 0 }); b.shader += v.shader; b.statik += v.statik; b.strecken++; b.radMax = Math.max(b.radMax, v.radMax || 0); b.ausfaelle += v.ausfaelle || 0; }
  }
  const G = Object.entries(gruppen).map(([k, v]) => ({ gruppe: k, proben: v.n, strecken: v.strecken.size, max_m: r3(v.max), beispiele: [...v.strecken].slice(0, 4) })).sort((a, b) => b.proben - a.proben);
  const sum = { strecken: R.length, bestanden: R.filter((r) => r.ok).length, umrechnungFehler: R.filter((r) => r.fehler && r.fehler.length).length,
    msGesamt: { min: Math.min(...R.map((r) => r.ms ? r.ms.gesamt : 0)), max: Math.max(...R.map((r) => r.ms ? r.ms.gesamt : 0)) }, mb: { max: Math.max(...R.map((r) => r.masse ? r.masse.mb : 0)) } };
  const out = { zusammenfassung: sum, gruppen: G, bausteine: bau, strecken: R.map((r) => ({ nr: r.nr, id: r.id, key: r.key, ok: r.ok, laenge: r.laenge, ms: r.ms, masse: r.masse, rad: r.rad && { proben: r.rad.proben, kontakt: r.rad.kontakt, maxKontakt: r.rad.maxKontakt, maxRad: r.rad.maxRad, kontaktArt: r.rad.kontaktArt, radArt: r.rad.radArt }, gelaende: r.gelaende, baeumeAufFahrbahn: r.baumAufFahrbahn, schluessel: r.schluesselGleich, ausfaelle: (r.ausfaelle || []).length, fehler: r.fehler })) };
  if (val('--json')) fs.writeFileSync(path.resolve(ROOT, val('--json')), JSON.stringify(out, null, 1) + '\n');
  console.log(JSON.stringify(sum));
  for (const g of G) console.log(`${String(g.proben).padStart(4)} Proben, ${g.strecken} Strecken, max ${g.max_m} m: ${g.gruppe}  (${g.beispiele.join(', ')})`);
  for (const r of out.strecken) console.log(`${String(r.nr).padStart(2)} ${r.ok ? 'ok ' : 'AUS'} ${String(r.id).padEnd(24)} ${String(r.key).padEnd(14)} ${r.laenge} m, ${r.ms && r.ms.gesamt} ms, ${r.masse && r.masse.mb} MB, Fahrbahn ${r.masse && r.masse.fahrbahnDreiecke}/Statik ${r.masse && r.masse.statikDreiecke}, Bäume ${r.masse && r.masse.baeume}, Kontakt/Rad max ${r.rad ? r.rad.maxKontakt + '/' + r.rad.maxRad : '-'} m (${r.rad ? r.rad.kontakt + '/' + r.rad.proben : ''}), Ausfälle ${r.ausfaelle}${r.fehler && r.fehler.length ? ' FEHLER ' + r.fehler.join('; ') : ''}`);
  process.exit(0);
}

/* ---------- Module wie im Spiel ---------- */
await imp('tests/node/three_haken.mjs');
const { generate, demoLayout, galleryLayout, galleryGelLayout } = await imp('src/track/generator.js');
const { pruefeZufall } = await imp('src/track/pruefung.js');
const { prepare } = await imp('src/track/verify.js');
const { parseTrk, TRK_BYTES } = await imp('src/track/trk.js');
const { trkToLayout } = await imp('src/track/trkimport.js');
const { showcaseBytes } = await imp('src/track/showcase.js');
const { Race } = await imp('src/game/race.js');
const { ZIELJUBEL_STD } = await imp('src/game/zielstunt.js');
const { CAR_DEF } = await imp('src/physics/car.js');
const { GEN_V } = await imp('src/track/defs.js');
const FM = await imp('src/ff/ffmathe.js');
const { weltAusLayout, linienSchluessel, weltMasse } = await imp('src/ff/ffweltbau.js');
const SAMBIN = fs.readFileSync(path.join(ROOT, 'assets/sammlung.bin'));
void generate;

async function laden(t) {
  if (t.gen) {   // wie main.js loadGenerated ohne Speicher: pruefeZufall (Varianten, Entschärfung) -> layout + geprüfte Umgebung
    const r = await pruefeZufall(t.gen.seed, t.gen.diff, t.gen.mode, GEN_V);
    return { layout: r.layout, env: r.env || prepare(r.layout), variante: r.variant, entschaerft: r.fixes, apOk: r.ok, apZeit: r.apTime };
  }
  let layout;
  if (t.fest) layout = t.fest === 'demo' ? demoLayout() : t.fest === 'galerie' ? galleryLayout() : galleryGelLayout();
  else {   // wie main.js loadImported: parseTrk -> trkToLayout, Schlüssel und Name setzen
    const bytes = t.sam != null ? new Uint8Array(SAMBIN.buffer, SAMBIN.byteOffset + t.sam * TRK_BYTES, TRK_BYTES) : showcaseBytes(t.show);
    const name = t.sam != null ? samNames[t.sam] : t.id;
    const trk = parseTrk(bytes, name + '.trk'); trk.name = name;
    layout = trkToLayout(trk).layout; layout.meta.key = t.id; layout.meta.name = name;
  }
  return { layout, env: prepare(layout), variante: 0, entschaerft: 0 };
}

/* ---------- Geometrie-Helfer ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function raster(tris, CELL = 8) {   // tris: Liste [[A,B,C], …] -> xz-Raster
  const g = new Map();
  tris.forEach((T, t) => {
    const x0 = Math.min(T[0][0], T[1][0], T[2][0]), x1 = Math.max(T[0][0], T[1][0], T[2][0]), z0 = Math.min(T[0][2], T[1][2], T[2][2]), z1 = Math.max(T[0][2], T[1][2], T[2][2]);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) { const key = i * 100003 + k; (g.get(key) || g.set(key, []).get(key)).push(t); }
  });
  return { g, tris, CELL, at: (x, z) => g.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || [] };
}
function inXZ(T, x, z) {   // baryzentrisch in der xz-Projektion -> [u, v] oder null
  const d0 = [T[1][0] - T[0][0], T[1][2] - T[0][2]], d1 = [T[2][0] - T[0][0], T[2][2] - T[0][2]], q = [x - T[0][0], z - T[0][2]];
  const det = d0[0] * d1[1] - d0[1] * d1[0]; if (Math.abs(det) < 1e-9) return null;
  const u = (q[0] * d1[1] - q[1] * d1[0]) / det, v = (d0[0] * q[1] - d0[1] * q[0]) / det;
  return u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4 ? null : [u, v];
}
function fahrbahnAbstand(RG, P) {   // wie node_check fahrbahn(): Dreieck unter/über P mit kleinstem |Abstand| entlang der Normale
  let best = null;
  for (const t of RG.at(P[0], P[2])) {
    const T = RG.tris[t]; if (!inXZ(T, P[0], P[2])) continue;
    let n = nrm(crs(sub(T[1], T[0]), sub(T[2], T[0]))); if (n[1] < 0) n = n.map((x) => -x);
    const d = dot(sub(P, T[0]), n);
    if (!best || Math.abs(d) < Math.abs(best)) best = d;
  }
  return best;
}
function punktDreieck(P, A, B, C) {   // Abstand Punkt–Dreieck in 3D (Ericson, Real-Time Collision Detection 5.1.5)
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

/* ---------- eine Strecke ---------- */
async function pruefe(nr, t) {
  const row = { nr, id: t.id, art: t.art, ok: false, fehler: [], ausfaelle: [] };
  const tL = performance.now();
  const S = await laden(t);
  const env = { ...S.env, meta: { ...S.layout.meta } }, L = env.track.line, P = S.layout.pieces;
  row.key = S.layout.meta.key; row.name = S.layout.meta.name; row.laenge = Math.round(L.total); row.variante = S.variante; row.entschaerft = S.entschaerft;
  row.msLaden = Math.round(performance.now() - tL);
  const typAn = (i) => (P[L.piece[i]] ? P[L.piece[i]].type : '?');
  // Welt wie im Worker: strukturierter Klon (postMessage), eigener Bau
  let lay2;
  try { lay2 = structuredClone(S.layout); row.layoutKB = Math.round(JSON.stringify(S.layout).length / 1024); } catch (e) { row.fehler.push('layout nicht klonbar: ' + e.message); return row; }
  let WR;
  try { WR = weltAusLayout(lay2, { art: t.art, mitExport: true }); } catch (e) { row.fehler.push('Umrechnung: ' + String(e && e.stack || e).slice(0, 300)); return row; }
  const W = WR.welt;
  row.fehler.push(...WR.fehler);
  row.ms = WR.info.ms; row.masse = weltMasse(W);
  row.schluesselGleich = WR.info.schluessel === linienSchluessel(L);
  if (!row.schluesselGleich) row.fehler.push(`Linien-Schlüssel ${WR.info.schluessel} ≠ Physik ${linienSchluessel(L)}`);
  row.gelaende = { pruefung: WR.info.gelaende.ende, abgesenkt: WR.info.gelaende.abgesenkt };
  // Fahrbahn der Welt: Straßen-Shader-Dreiecke + steile Fahrbahn (Statik, Material 11 in Asphaltfarbe)
  const RV = W.road.v, RI = W.road.ix, rd = [];
  for (let k = 0; k < RI.length; k += 3) rd.push([0, 1, 2].map((j) => [RV[7 * RI[k + j]], RV[7 * RI[k + j] + 1], RV[7 * RI[k + j] + 2]]));
  const st = [];   // Statik: alle Kachel-Dreiecke (Bauwerke, Randsteine, Röhren, steile Fahrbahn in Asphaltfarbe)
  let steil = 0;
  for (const id in W.chunks) for (const g of W.chunks[id].tris) { const sf = g.mat === 11 && !ArrayBuffer.isView(g.col) && g.col[0] === 0.14 && g.col[2] === 0.135; for (let k = 0; k < g.pos.length; k += 9) { st.push([0, 1, 2].map((j) => [g.pos[k + 3 * j], g.pos[k + 3 * j + 1], g.pos[k + 3 * j + 2]])); if (sf) steil++; } }
  const RG = raster(rd), SG = raster(st);
  row.steil = steil;
  // Bausteine: Fahrbahn-Dreiecke je Stückart im Straßen-Shader (ny >= 0,5) bzw. als Statik (aus dem Export, wie baueWelt)
  const bausteine = {};
  for (const k of ['flach', 'steil']) {
    const F = WR.export.fahrbahn[k], v = F.v7, ix = F.idx, stk = F.stueck;
    for (let q = 0; q < ix.length; q += 3) {
      const A = [v[7 * ix[q]], v[7 * ix[q] + 1], v[7 * ix[q] + 2]], B = [v[7 * ix[q + 1]], v[7 * ix[q + 1] + 1], v[7 * ix[q + 1] + 2]], C = [v[7 * ix[q + 2]], v[7 * ix[q + 2] + 1], v[7 * ix[q + 2] + 2]];
      const ny = nrm(crs(sub(B, A), sub(C, A)))[1], pc = stk[ix[q]], typ = P[pc] ? P[pc].type : pc < 0 ? 'deko/szenerie' : '?';
      const b = (bausteine[typ] ||= { shader: 0, statik: 0, radMax: 0, ausfaelle: 0 });
      if (ny < 0.5) b.statik++; else b.shader++;
    }
  }
  // Gelände über Fahrbahn: zusätzlich jeder Linienpunkt (nicht Luft, nicht Röhre) gegen das abgesenkte Nahraster
  const N = W.land.near, hAt = (x, z) => {
    const fi = (x - N.x0) / N.d, fj = (z - N.z0) / N.d, i = Math.max(0, Math.min(N.nx - 2, Math.floor(fi))), j = Math.max(0, Math.min(N.nz - 2, Math.floor(fj)));
    const u = Math.max(0, Math.min(1, fi - i)), v = Math.max(0, Math.min(1, fj - j)), k = j * N.nx + i, a = N.h[k], b = N.h[k + 1], c = N.h[k + N.nx], d = N.h[k + N.nx + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  const ext = -N.x0;
  let unter = 0, unterMax = 0; const unterTyp = {};
  for (let i = 0; i < L.n; i++) {
    if (L.air[i] || L.tube[i] || Math.abs(L.px[i]) > ext - 6 || Math.abs(L.pz[i]) > ext - 6 || L.ny[i] < 0.5) continue;
    const h = hAt(L.px[i], L.pz[i]) - L.py[i];
    if (h > 0.05) { unter++; unterMax = Math.max(unterMax, h); unterTyp[typAn(i)] = (unterTyp[typAn(i)] || 0) + 1; }
  }
  row.gelaende.liniePunkteUnterGelaende = unter; row.gelaende.unterMax = r3(unterMax); row.gelaende.unterTyp = unterTyp;
  if (WR.info.gelaende.ende.bad) row.ausfaelle.push({ grund: 'Gelände über Fahrbahn (Weltbau-Prüfung)', typ: '?', wert: WR.info.gelaende.ende.worst });
  for (const [typ, n] of Object.entries(unterTyp)) row.ausfaelle.push({ grund: 'Gelände über Linienpunkt', typ, n, wert: r3(unterMax) });
  // Bäume auf der Fahrbahn: Fuß in der xz-Fläche eines Fahrbahn-Dreiecks und Fahrbahn zwischen Fuß −1,5 m und Krone
  let baum = 0;
  for (const id in W.chunks) for (const p of W.chunks[id].props) {
    if (p.tree == null) continue;
    for (const G of [RG, SG]) for (const tt of G.at(p.x, p.z)) {
      const T = G.tris[tt], uv = inXZ(T, p.x, p.z); if (!uv) continue;
      const y = T[0][1] + uv[0] * (T[1][1] - T[0][1]) + uv[1] * (T[2][1] - T[0][1]);
      if (y > p.y - 1.5 && y < p.y + 22 * p.scale) { baum++; break; }
    }
  }
  row.baumAufFahrbahn = baum;
  if (baum) row.ausfaelle.push({ grund: 'Baum auf der Fahrbahn', typ: '?', n: baum, wert: 0 });
  // Räder über die ganze Runde (Autopilot, alle 20 m) – wie node_check.mjs, Grenze 2 cm; je Rad Berührpunkt der Physik und
  // Aufstandspunkt des gezeichneten Rads gegen die nächste Fläche der Welt
  const flaeche = (Q) => {
    let best = { art: 'keine', d: 1e9 };
    for (const tt of RG.at(Q[0], Q[2])) { const d = punktDreieck(Q, ...RG.tris[tt]); if (d < best.d) best = { art: 'Fahrbahn', d }; }
    for (const tt of SG.at(Q[0], Q[2])) { const d = punktDreieck(Q, ...SG.tris[tt]); if (d < best.d) best = { art: 'Statik', d }; }
    if (Math.abs(Q[0]) < ext - 1 && Math.abs(Q[2]) < ext - 1) { const d = Math.abs(hAt(Q[0], Q[2]) - Q[1]); if (d < best.d) best = { art: 'Gelände', d }; }
    return best;
  };
  const rad = { proben: 0, kontakt: 0, flug: 0, looping: 0, maxKontakt: 0, maxRad: 0, kontaktArt: {}, radArt: {}, fertig: false, simZeit: 0 };
  const R2 = new Race(env, { assist: 'easy', wreck: false, autopilot: true, extras: true, autoExtras: true, brakeHelp: 'hint', fahrstil: 'brachial', zieljubel: ZIELJUBEL_STD, seed: 12345, splitRef: null, countdown: 0.5 });
  const P0 = R2.tracker.progress(), DT = 1 / 120;
  let naechste = 20;
  for (let k = 0; k < 120 * 240 && R2.state !== 'finished'; k++) {
    R2.step(DT, { steer: 0, throttle: 0, brake: 0, steerRaw: 0, pitch: 0 }); R2.events.length = 0;
    const weg = R2.tracker.progress() - P0;
    if (weg < naechste) continue;
    naechste += 20;
    if (weg > L.total - 5) break;
    const c = R2.car, i = R2.tracker.idx, B = FM.koerper(c.pos, c.q), O = [B[12], B[13], B[14]], X = [B[0], B[1], B[2]], Y = [B[4], B[5], B[6]], Z = [B[8], B[9], B[10]];
    rad.proben++; if (L.loop && L.loop[i]) rad.looping++;
    const kontakt = c.wheels.filter((w) => w.contact).length;
    if (kontakt < 4) { if (!kontakt) rad.flug++; continue; }
    rad.kontakt++;
    const typ = typAn(i), b = (bausteine[typ] ||= { shader: 0, statik: 0, radMax: 0, ausfaelle: 0 });
    c.wheels.forEach((w, k2) => {
      const d = CAR_DEF.wheels[k2], Wp = [0, 1, 2].map((j) => O[j] + X[j] * -d.x + Z[j] * -d.z + Y[j] * (w.comp - FM.COMP0));
      const fk = flaeche([w.hx, w.hy, w.hz]), fr = flaeche(Wp);
      rad.maxKontakt = Math.max(rad.maxKontakt, fk.d); rad.maxRad = Math.max(rad.maxRad, fr.d);
      rad.kontaktArt[fk.art] = (rad.kontaktArt[fk.art] || 0) + 1; rad.radArt[fr.art] = (rad.radArt[fr.art] || 0) + 1;
      b.radMax = Math.max(b.radMax, r3(Math.max(fk.d, fr.d)));
      if (fk.d > GRENZE) { b.ausfaelle++; row.ausfaelle.push({ grund: `Berührpunkt der Physik > 2 cm von der Welt (nächste Fläche ${fk.art})`, typ, s: r3(L.s[i]), kmh: r3(c.speed() * 3.6), rad: k2, wert: r3(fk.d), mat: w.mat, n: [r3(w.nx), r3(w.ny), r3(w.nz)] }); }
      if (fr.d > GRENZE) { b.ausfaelle++; row.ausfaelle.push({ grund: `gezeichnetes Rad > 2 cm von der Welt (nächste Fläche ${fr.art})`, typ, s: r3(L.s[i]), kmh: r3(c.speed() * 3.6), rad: k2, wert: r3(fr.d), neigung: r3(Math.acos(Math.max(-1, Math.min(1, dot(Y, [w.nx, w.ny, w.nz])))) * 57.3) }); }
    });
  }
  rad.fertig = R2.state === 'finished' || naechste > L.total - 25; rad.simZeit = r3(R2.simTime || 0);
  rad.maxKontakt = r3(rad.maxKontakt); rad.maxRad = r3(rad.maxRad);
  const soll = Math.floor((L.total - 25) / 20);
  if (rad.proben < soll) row.ausfaelle.push({ grund: 'Runde nicht ganz geprüft (Autopilot)', typ: typAn(R2.tracker.idx), n: rad.proben, wert: 0, soll });
  row.rad = rad; row.bausteine = bausteine;
  row.ok = !row.fehler.length && row.schluesselGleich && !row.ausfaelle.length;
  return row;
}

const von = +val('--von', 0), bis = Math.min(LISTE.length, +val('--bis', LISTE.length));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
for (let i = von; i < bis; i++) {
  const t0 = performance.now();
  let row;
  try { row = await pruefe(i, LISTE[i]); } catch (e) { row = { nr: i, id: LISTE[i].id, ok: false, fehler: ['Probe: ' + String(e && e.stack || e).slice(0, 400)], ausfaelle: [] }; }
  row.msProbe = Math.round(performance.now() - t0);
  fs.appendFileSync(OUT, JSON.stringify(row) + '\n');
  console.log(`${i} ${row.ok ? 'ok' : 'AUS'} ${row.id} ${row.key || ''} ${row.msProbe} ms, Welt ${row.ms ? row.ms.gesamt : '-'} ms, Ausfälle ${row.ausfaelle.length}${row.fehler.length ? ', Fehler: ' + row.fehler.join(' | ').slice(0, 200) : ''}`);
}
