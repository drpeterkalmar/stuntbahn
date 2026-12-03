#!/usr/bin/env node
// ff/proto/S1/build.mjs – Probe S1 „Erstes Bild“: eine klassik-Strecke im F&F-Renderer (Fremdmodus B4 + Welt-Jobs B5 + S1).
//
// Schritte:
//   1. klassik-Strecke exportieren: ff/proto/B2/dump.mjs (--seed/--diff/--g …) -> out/track.json (+ track.stats.json)
//   2. Export -> Weltdaten out/world.json (Base64-Felder {dtype,n,comps,b64} wie der Export):
//        road   = Fahrbahn-Dreiecke für den F&F-Straßen-Shader (v7 = x,y,z,lat,s,hw,flag; s + S0), alles mit Flächen-ny >= 0,5
//        land   = Höhenraster 289² (klassik-Grafikfeld, unter ebenerdiger Fahrbahn abgesenkt und gegen die Fahrbahn-Dreiecke geprüft),
//                 Abstand zum Fahrbahnrand (Bankett), Wasser-Rechtecke, Fernring (80 m bis ±2800 m)
//        chunks = 120-m-Kacheln für den Job sbchunk: Bauwerke (klassik-Material -> F&F-Material), steile Fahrbahn (Looping) als
//                 Statik, Bäume aus platzierungen.baeume (F&F-Baumbauer), F&F-Startportal; je Kachel Höhenausschnitt hg
//        cars   = Autos auf den klassik-Startplätzen (+ eines im Looping), views = Kameras start|kurve|stunt|oben
//   3. Patch-Kette auf das ORIGINAL ff/ref/*: B4 (ff/proto/B4/patches.json, ohne B4-S3), B5 (ff/proto/B5/patches.json), S1 (unten);
//      jeder Anker wird im jeweils aktuellen Text gezählt (muss genau 1× stehen), der Ersatz danach ebenso.
//   4. out/index.html: Hülle + <script id="sbwd"> (SBWD VOR main) + #ws + #ffb (B4 unverändert) + #js (main) + #s1 (Treiber);
//      alle Inline-Skripte werden geparst (vm.Script). Dazu out/build.json (Zahlen, Prüfungen).
//
// Aufruf: node ff/proto/S1/build.mjs [--seed 4711] [--diff 2] [--g | --flach | --3d | --demo] [--export vorhandener.json]
//         [--baeume 160 (max. Abstand der Bäume zur Fahrlinie, m)] [--out ordner]
// Auf dem Server: nice -n 10 node --max-old-space-size=700 ff/proto/S1/build.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const T00 = Date.now();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FF = path.resolve(HERE, '..', '..');
const argv = process.argv.slice(2);
const has = (k) => argv.includes(k);
const val = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const OPT = {
  seed: +val('--seed', 4711), diff: +val('--diff', 2),
  art: has('--demo') ? 'demo' : has('--flach') ? 'flach' : has('--3d') ? '3d' : 'g',
  exp: val('--export'), out: path.resolve(val('--out', path.join(HERE, 'out'))),
  treeMax: +val('--baeume', 160),
  // S2: anderer Seitentreiber (Inline-Skript-Id = Dateiname ohne Endung) und Titel; Standard = Probe S1 (s1.js)
  treiber: path.resolve(val('--treiber', path.join(HERE, 's1.js'))), titel: val('--titel', 'Stuntbahn S1 – klassik-Strecke im F&amp;F-Renderer'),
  S0: 1000, // Versatz der Bahnmeter s für den F&F-Straßen-Shader (B5 §2.4: Abstand zur Rest-Logik nahe s = 0)
  NY_RD: 0.5, // Fahrbahn-Dreiecke mit Flächen-ny >= 0,5 (<= 60°) -> Straßen-Shader, steilere (Looping) -> Statik
};
fs.mkdirSync(OPT.out, { recursive: true });
const LOG = [], ERR = [];
const log = (...a) => { const s = a.join(' '); LOG.push(s); console.log(s); };

/* =========================================================================================================== 1. Export */
const expFile = OPT.exp ? path.resolve(OPT.exp) : path.join(OPT.out, 'track.json');
if (!OPT.exp) {
  const a = ['--max-old-space-size=600', path.join(FF, 'proto', 'B2', 'dump.mjs'), '--seed', String(OPT.seed), '--diff', String(OPT.diff)];
  if (OPT.art === 'g') a.push('--g'); else if (OPT.art === '3d') a.push('--3d'); else if (OPT.art === 'demo') a.push('--demo');
  a.push('--export', expFile);
  const win = process.platform === 'win32';
  const t0 = Date.now();
  const st = execFileSync(win ? process.execPath : 'nice', win ? a : ['-n', '10', process.execPath, ...a], { maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'inherit'] });
  fs.writeFileSync(path.join(OPT.out, 'track.stats.json'), st);
  log(`dump.mjs: ${expFile} (${(fs.statSync(expFile).size / 1e6).toFixed(1)} MB) in ${Date.now() - t0} ms`);
}
const X = JSON.parse(fs.readFileSync(expFile, 'utf8'));
const TA = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, u8: Uint8Array };
function arr(o) { const b = Buffer.from(o.b64, 'base64'), ab = new ArrayBuffer(b.length); new Uint8Array(ab).set(b); return new TA[o.dtype](ab); }
function enc(t, comps) {
  const dtype = t instanceof Float32Array ? 'f32' : t instanceof Uint32Array ? 'u32' : t instanceof Int32Array ? 'i32' : t instanceof Uint16Array ? 'u16' : 'u8';
  return { dtype, n: comps ? t.length / comps : t.length, comps: comps || 1, b64: Buffer.from(t.buffer, t.byteOffset, t.byteLength).toString('base64') };
}
const hash = (i, k) => { let h = Math.imul(i ^ Math.imul(k + 1, 0x9e3779b9), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const V3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  nrm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };

/* ---------- Fahrlinie (alle 2 m) ---------- */
const L = X.linie, LN = L.n, LS = arr(L.s), LP = arr(L.pos), LT = arr(L.tan), LU = arr(L.oben), LR = arr(L.rechts), LH = arr(L.hw), LST = arr(L.stueck), LTY = arr(L.typ);
const lp = (i) => [LP[3 * i], LP[3 * i + 1], LP[3 * i + 2]], lt = (i) => [LT[3 * i], LT[3 * i + 1], LT[3 * i + 2]], lu = (i) => [LU[3 * i], LU[3 * i + 1], LU[3 * i + 2]], lr = (i) => [LR[3 * i], LR[3 * i + 1], LR[3 * i + 2]];
const pieceType = {}, pieceS = {};
for (let i = 0; i < LN; i++) {
  const p = LST[i];
  pieceType[p] = L.typen[LTY[i]];
  (pieceS[p] ||= [1e9, -1e9]); pieceS[p][0] = Math.min(pieceS[p][0], LS[i]); pieceS[p][1] = Math.max(pieceS[p][1], LS[i]);
}
const piecesOf = (typ) => Object.keys(pieceType).filter((p) => pieceType[p] === typ).map(Number);
log(`Strecke ${X.quelle.key} „${X.quelle.name}“: ${L.laenge.toFixed(1)} m, ${LN} Linienpunkte, Stücke: ${[...new Set(Object.values(pieceType))].join(' ')}`);

/* ---------- Gelände-Raster ---------- */
const G = X.gelaende, GN = G.nx, GD = G.step, GX0 = -G.ext, H0 = arr(G.hoehe), H = Float32Array.from(H0);
// Höhe im Raster mit derselben Dreiecksteilung wie klassik (Diagonale (i+1,j)–(i,j+1), gfx/world.js:137) und s1Land
function hAt(A, x, z) {
  const fi = (x - GX0) / GD, fj = (z - GX0) / GD, i = Math.max(0, Math.min(GN - 2, Math.floor(fi))), j = Math.max(0, Math.min(GN - 2, Math.floor(fj)));
  const u = Math.max(0, Math.min(1, fi - i)), v = Math.max(0, Math.min(1, fj - j)), k = j * GN + i;
  const a = A[k], b = A[k + 1], c = A[k + GN], d = A[k + GN + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
const waters = (G.wasser || []).map((w) => { const xs = w.ecken_xz.map((p) => p[0]), zs = w.ecken_xz.map((p) => p[1]); return { y: +w.y, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), fluss: w.fluss ? 1 : 0 }; });

/* ---------- Linien-Index (16-m-Eimer) ---------- */
const BK = 16, BO = -800, BNX = 100, bucket = new Map();
for (let i = 0; i < LN; i++) { const k = Math.floor((LP[3 * i] - BO) / BK) + BNX * Math.floor((LP[3 * i + 2] - BO) / BK); (bucket.get(k) || bucket.set(k, []).get(k)).push(i); }
function nearLine(x, z, R, filter) { // nächster Linienpunkt in xz innerhalb R (mit optionalem Filter)
  let best = R * R, bi = -1; const r = Math.ceil(R / BK), cx = Math.floor((x - BO) / BK), cz = Math.floor((z - BO) / BK);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const B = bucket.get(cx + dx + BNX * (cz + dz)); if (!B) continue;
    for (const i of B) { if (filter && !filter(i)) continue; const ex = LP[3 * i] - x, ez = LP[3 * i + 2] - z, q = ex * ex + ez * ez; if (q < best) { best = q; bi = i; } }
  }
  return bi;
}
// ebenerdig: Fahrlinie höchstens 1,5 m über dem Grafik-Gelände (Brücken, Looping-Oberteil, Sprungbögen zählen nicht)
const ground = new Uint8Array(LN);
for (let i = 0; i < LN; i++) ground[i] = LP[3 * i + 1] - hAt(H0, LP[3 * i], LP[3 * i + 2]) < 1.5 ? 1 : 0;

/* ===================================================================================================== 2a. Fahrbahn */
const F = X.fahrbahn;
const RG = ['flach', 'steil'].map((k) => ({ k, v: arr(F[k].v7), n: arr(F[k].nrm), ix: arr(F[k].idx), st: arr(F[k].stueck), nv: F[k].nv }));
const rdV = [], rdIx = [], steepTris = { pos: [], nrm: [] }, rdStat = { tris: 0, steil: 0, proStueck: {} };
for (const g of RG) {
  const map = new Int32Array(g.nv).fill(-1), v = g.v;
  for (let t = 0; t < g.ix.length; t += 3) {
    const I = [g.ix[t], g.ix[t + 1], g.ix[t + 2]];
    const P = I.map((q) => [v[7 * q], v[7 * q + 1], v[7 * q + 2]]);
    const n = V3.nrm(V3.crs(V3.sub(P[1], P[0]), V3.sub(P[2], P[0])));
    if (n[1] < OPT.NY_RD) { // steil oder überhängend (Looping; Wicklung = befahrene Seite, ny vorzeichenbehaftet): Statik mit Objekt-Shader
      for (let j = 0; j < 3; j++) { steepTris.pos.push(...P[j]); steepTris.nrm.push(g.n[3 * I[j]], g.n[3 * I[j] + 1], g.n[3 * I[j] + 2]); }
      rdStat.steil++; const pt = pieceType[g.st[I[0]]] || '?'; rdStat.proStueck[pt] = (rdStat.proStueck[pt] || 0) + 1;
      continue;
    }
    for (const q of I) if (map[q] < 0) {
      map[q] = rdV.length / 7;
      const s = v[7 * q + 4];
      rdV.push(v[7 * q], v[7 * q + 1], v[7 * q + 2], v[7 * q + 3], s >= 0 ? s + OPT.S0 : s, v[7 * q + 5], 0);
    }
    rdIx.push(map[I[0]], map[I[1]], map[I[2]]);
    rdStat.tris++;
  }
}
const road = { v: new Float32Array(rdV), ix: new Uint32Array(rdIx) };
log(`Fahrbahn: ${rdStat.tris} Dreiecke -> Straßen-Shader (${road.v.length / 7} Vertices), ${rdStat.steil} steile -> Statik ${JSON.stringify(rdStat.proStueck)}`);

/* ===================================================================================== 2b. Gelände unter die Fahrbahn */
const RD = new Float32Array(GN * GN).fill(1e9);
let lowered = 0;
for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
  const k = j * GN + i, x = GX0 + GD * i, z = GX0 + GD * j, li = nearLine(x, z, 30, (q) => ground[q]);
  if (li < 0) continue;
  const p = lp(li), r = lr(li), rx = Math.hypot(r[0], r[2]) || 1, lat = ((x - p[0]) * r[0] + (z - p[2]) * r[2]) / rx; // Querlage (m, rechts +)
  const rd = Math.abs(lat) - LH[li], ry = p[1] + r[1] * lat / rx;
  RD[k] = rd;
  if (ry - H[k] < 1.5) { // ebenerdig oder im Einschnitt
    const lim = rd < 0 ? ry - 0.3 : rd < 1.5 ? ry - 0.15 : 1e9;
    if (H[k] > lim) { H[k] = lim; lowered++; }
  }
}
// Prüfung gegen die Fahrbahn-Dreiecke (Straßen-Shader): Ecken, Kantenmitten, Schwerpunkt; Gelände muss >= 5 cm darunter liegen
function checkRoad(fix) {
  let bad = 0, worst = 0;
  const v = road.v, ix = road.ix;
  for (let t = 0; t < ix.length; t += 3) {
    const a = 7 * ix[t], b = 7 * ix[t + 1], c = 7 * ix[t + 2];
    const W = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]];
    for (const w of W) {
      const x = w[0] * v[a] + w[1] * v[b] + w[2] * v[c], y = w[0] * v[a + 1] + w[1] * v[b + 1] + w[2] * v[c + 1], z = w[0] * v[a + 2] + w[1] * v[b + 2] + w[2] * v[c + 2];
      if (y - hAt(H0, x, z) > 2) continue; // Brücke/Damm: Gelände bleibt
      const h = hAt(H, x, z);
      if (h > y - 0.05) {
        bad++; worst = Math.max(worst, h - y);
        if (fix) { const i = Math.max(0, Math.min(GN - 2, Math.floor((x - GX0) / GD))), j = Math.max(0, Math.min(GN - 2, Math.floor((z - GX0) / GD))); for (const k of [j * GN + i, j * GN + i + 1, (j + 1) * GN + i, (j + 1) * GN + i + 1]) H[k] = Math.min(H[k], y - 0.12); }
      }
    }
  }
  return { bad, worst: +worst.toFixed(3) };
}
const chk = [];
for (let pass = 0; pass < 5; pass++) { const r = checkRoad(true); chk.push(r); if (!r.bad) break; }
const chkEnd = checkRoad(false);
log(`Gelände: ${lowered} Rasterpunkte unter/neben ebenerdiger Fahrbahn abgesenkt; Prüfung Fahrbahn über Gelände je Durchgang ${JSON.stringify(chk)} -> Ende ${JSON.stringify(chkEnd)}`);
if (chkEnd.bad) ERR.push('Gelände ragt an ' + chkEnd.bad + ' Stellen durch die Fahrbahn');
// Fernring: Randpunkte bei ±ext an die Nahraster-Kante (Minimum − 0,5 m) anschließen; Zellen ganz innen entfallen (skip)
const FE = G.fern, FN = FE.n, FD = FE.step, FX0 = -FE.E, FH = Float32Array.from(arr(FE.hoehe)), EXT = G.ext;
for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) {
  const x = FX0 + FD * i, z = FX0 + FD * j;
  if (Math.abs(x) > EXT + 1e-3 || Math.abs(z) > EXT + 1e-3 || (Math.abs(Math.abs(x) - EXT) > 1e-3 && Math.abs(Math.abs(z) - EXT) > 1e-3)) continue;
  let m = 1e9;
  for (let t = -FD; t <= FD; t += GD) {
    const xx = Math.abs(Math.abs(x) - EXT) < 1e-3 ? x : Math.max(-EXT, Math.min(EXT, x + t)), zz = Math.abs(Math.abs(x) - EXT) < 1e-3 ? Math.max(-EXT, Math.min(EXT, z + t)) : z;
    m = Math.min(m, hAt(H, xx, zz));
  }
  FH[j * FN + i] = m - 0.5;
}
const land = {
  near: { nx: GN, nz: GN, x0: GX0, z0: GX0, d: GD, h: H, rd: RD },
  waters: waters.map((w) => ({ y: w.y, x0: w.x0, z0: w.z0, x1: w.x1, z1: w.z1 })),
  fern: { nx: FN, nz: FN, x0: FX0, z0: FX0, d: FD, h: FH },
  skip: [-EXT, -EXT, EXT, EXT],
};

/* ======================================================================================== 2c. Kacheln: Statik + Bäume */
const TILE = 120, TN = Math.ceil((2 * EXT) / TILE), tiles = new Map();
const tileOf = (x, z) => { const i = Math.max(0, Math.min(TN - 1, Math.floor((x + EXT) / TILE))), j = Math.max(0, Math.min(TN - 1, Math.floor((z + EXT) / TILE))); return 1000 + i + 100 * j; };
function tileGet(id) {
  let t = tiles.get(id);
  if (!t) { const i = (id - 1000) % 100, j = Math.floor((id - 1000) / 100); t = { id, i, j, bb: [-EXT + TILE * i, -EXT + TILE * j, -EXT + TILE * (i + 1), -EXT + TILE * (j + 1)], groups: new Map(), props: [], nTris: 0, nTrees: 0 }; tiles.set(id, t); }
  return t;
}
function addTri(P, N, mat, col, perVertexCol) { // P: 3×[x,y,z], N: 3×[nx,ny,nz]|null, col: [r,g,b] oder 3×[r,g,b]
  const cx = (P[0][0] + P[1][0] + P[2][0]) / 3, cz = (P[0][2] + P[1][2] + P[2][2]) / 3, t = tileGet(tileOf(cx, cz));
  const key = mat + (perVertexCol ? ':v' : ':' + col.join(','));
  let g = t.groups.get(key); if (!g) { g = { mat, pos: [], nrm: [], col: perVertexCol ? [] : col, pv: perVertexCol }; t.groups.set(key, g); }
  for (let j = 0; j < 3; j++) {
    g.pos.push(P[j][0], P[j][1], P[j][2]);
    const n = N ? N[j] : V3.nrm(V3.crs(V3.sub(P[1], P[0]), V3.sub(P[2], P[0])));
    g.nrm.push(n[0], n[1], n[2]);
    if (perVertexCol) g.col.push(...col[j]);
  }
  for (let j = 0; j < 3; j++) { t.bb[0] = Math.min(t.bb[0], P[j][0]); t.bb[1] = Math.min(t.bb[1], P[j][2]); t.bb[2] = Math.max(t.bb[2], P[j][0]); t.bb[3] = Math.max(t.bb[3], P[j][2]); }
  t.nTris++;
}
// klassik-Material (defs.js:107–123) -> F&F-Objekt-Shader (B5 §4.2); Farben linear (F&F rechnet linear)
const MATMAP = {
  1: { name: 'KERB', m: 0, kerb: 1 }, // Randstein rot/weiß (Streifen je Dreieck über uv.v)
  2: { name: 'CONCRETE', m: 11, c: [0.42, 0.41, 0.39] },
  3: { name: 'METAL', m: 4, c: [0.55, 0.56, 0.58] }, // Schanzenblech
  4: { name: 'WALL', m: 11, c: [0.62, 0.62, 0.6] }, // helle Leitwand
  5: { name: 'PAD', m: 11, c: [0.5, 0.49, 0.47] }, // Bodenplatte
  7: { name: 'STEEL', m: 4, c: [0.5, 0.52, 0.55] }, // Träger/Geländer/Torpfosten
  13: { name: 'PAINT', m: 0, vc: 1 }, // Vertexfarbe (Sprunghindernisse)
  14: { name: 'GLASS', m: 20, c: [0.1, 0.12, 0.14] },
};
const srgb2lin = (c) => Math.pow(Math.max(0, Math.min(1, c)), 2.2);
const gate = (X.platzierungen.tore || []).find((t) => t.type === 'start');
const inGate = (P) => { if (!gate) return 0; const d = V3.sub(P, gate.p); return Math.abs(V3.dot(d, gate.F)) < 3 && Math.abs(V3.dot(d, gate.R)) < 16 && d[1] > -1 ? 1 : 0; };
const bwStat = {};
for (const b of X.bauwerke) {
  const M = MATMAP[b.mat]; if (!M) { bwStat[b.name] = 'ohne Abbildung'; continue; }
  const pos = arr(b.pos), nrm = arr(b.nrm), uv = b.uv ? arr(b.uv) : null, col = b.col ? arr(b.col) : null, ix = arr(b.idx);
  let n = 0, gateCut = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const I = [ix[t], ix[t + 1], ix[t + 2]], P = I.map((q) => [pos[3 * q], pos[3 * q + 1], pos[3 * q + 2]]), N = I.map((q) => [nrm[3 * q], nrm[3 * q + 1], nrm[3 * q + 2]]);
    if (b.mat === 7 && inGate([(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3, (P[0][2] + P[1][2] + P[2][2]) / 3])) { gateCut++; continue; }
    if (M.kerb) {
      const vm_ = uv ? (uv[2 * I[0] + 1] + uv[2 * I[1] + 1] + uv[2 * I[2] + 1]) / 3 : 0, red = Math.floor(vm_ / 1.5) % 2 === 0;
      const c = red ? [0.42, 0.035, 0.03] : [0.66, 0.66, 0.64];
      addTri(P, N, 0, [c, c, c], true);
    } else if (M.vc && col) addTri(P, N, M.m, I.map((q) => [srgb2lin(col[3 * q]), srgb2lin(col[3 * q + 1]), srgb2lin(col[3 * q + 2])]), true);
    else addTri(P, N, M.m, M.c, false);
    n++;
  }
  bwStat[b.name] = `${n} Dreiecke -> Material ${M.m}` + (gateCut ? ` (${gateCut} Startportal-Dreiecke ersetzt durch F&F startGantry)` : '');
}
// steile Fahrbahn (Looping) als Statik: Beton-Material mit Asphalt-Farbe (F&F hat Asphalt nur im Straßen-Shader)
for (let t = 0; t < steepTris.pos.length; t += 9) {
  const P = [0, 1, 2].map((j) => steepTris.pos.slice(t + 3 * j, t + 3 * j + 3)), N = [0, 1, 2].map((j) => steepTris.nrm.slice(t + 3 * j, t + 3 * j + 3));
  addTri(P, N, 11, [0.14, 0.14, 0.135], false);
}
log('Bauwerke: ' + Object.entries(bwStat).map(([k, v]) => k + ' ' + v).join('; '));
// F&F-Startportal (Modellbaukasten „startGantry“ mit Argument [24] und Atlas-Feld Lr.gname wie F&F bei s = 68, ws.js:35818) über der klassik-Startlinie
if (gate) {
  const yaw = Math.atan2(gate.F[0], gate.F[2]);
  tileGet(tileOf(gate.p[0], gate.p[2])).props.push({ model: 'startGantry', key: '24', args: [24], x: gate.p[0], y: gate.p[1], z: gate.p[2], yaw, scale: 1, uv: [0.6445, 0.917, 0.3516, 0.041] });
}
// Bäume: Positionen aus klassik (platzierungen.baeume), Art/Größe nach F&F-Wald (Biom-Tabellen Rn, ws.js:37532: 6 und 0), LOD wie F&F nach Abstand zur Fahrbahn
const B = X.platzierungen.baeume, BX = arr(B.x), BZ = arr(B.z), BS = arr(B.s), BVv = arr(B.v);
const TREES = [[[16, 0.42], [10, 0.67], [1, 0.85], [6, 0.95], [18, 1]], [[14, 0.45], [10, 0.6], [1, 0.8], [0, 1]]];
const pick = (tab, r) => { for (const [t, p] of tab) if (r < p) return t; return tab[tab.length - 1][0]; };
const treeStat = { gesamt: BX.length, gesetzt: 0, zuWeit: 0, aufStrasse: 0, imWasser: 0, aussen: 0, lod: [0, 0, 0], typen: {} };
const TREEPOS = []; // x, y, z, scale je gesetztem Baum (Sichtprüfung der Kameras)
for (let i = 0; i < BX.length; i++) {
  const x = BX[i], z = BZ[i];
  if (Math.abs(x) > EXT - 5 || Math.abs(z) > EXT - 5) { treeStat.aussen++; continue; }
  const li = nearLine(x, z, OPT.treeMax);
  if (li < 0) { treeStat.zuWeit++; continue; }
  const dl = Math.hypot(LP[3 * li] - x, LP[3 * li + 2] - z);
  if (dl < LH[li] + 4) { treeStat.aufStrasse++; continue; }
  const y = hAt(H, x, z);
  if (waters.some((w) => x > w.x0 - 2 && x < w.x1 + 2 && z > w.z0 - 2 && z < w.z1 + 2 && y < w.y + 0.4)) { treeStat.imWasser++; continue; }
  const typ = pick(TREES[BVv[i] ? 1 : 0], hash(i, 7)), lod = dl < 32 ? 0 : dl < 74 ? 1 : 2;
  const scale = (0.85 + (0.45 * (BS[i] - 0.75)) / 1.25) * (lod === 2 ? 1.1 : 1);
  tileGet(tileOf(x, z)).props.push({ tree: typ, x: +x.toFixed(2), y: +(y - 0.15).toFixed(2), z: +z.toFixed(2), scale: +scale.toFixed(3), lod, hq: dl < 15 ? 1 : 0 });
  tileGet(tileOf(x, z)).nTrees++;
  TREEPOS.push(x, y, z, scale);
  treeStat.gesetzt++; treeStat.lod[lod]++; treeStat.typen[typ] = (treeStat.typen[typ] || 0) + 1;
}
log('Bäume: ' + JSON.stringify(treeStat));
// Kacheln -> sbChunk-Daten (B5: {c, tile, s0, s1, seed, tris:[{mat,pos,nrm,col}], props, hg})
const chunks = {};
let nTris = 0, nProps = 0;
for (const t of [...tiles.values()].sort((a, b) => a.id - b.id)) {
  if (!t.nTris && !t.props.length) continue;
  const tris = [...t.groups.values()].map((g) => ({ mat: g.mat, pos: new Float32Array(g.pos), nrm: new Float32Array(g.nrm), col: g.pv ? new Float32Array(g.col) : g.col }));
  const bb = t.bb, hg = { x0: bb[0] - 10, z0: bb[1] - 10, d: 5, nx: Math.ceil((bb[2] - bb[0] + 20) / 5) + 1, nz: Math.ceil((bb[3] - bb[1] + 20) / 5) + 1 };
  hg.h = new Float32Array(hg.nx * hg.nz);
  for (let j = 0; j < hg.nz; j++) for (let i = 0; i < hg.nx; i++) hg.h[j * hg.nx + i] = hAt(H, hg.x0 + 5 * i, hg.z0 + 5 * j);
  chunks[t.id] = { c: t.id, tile: bb.map((v) => +v.toFixed(2)), s0: 0, s1: 0, seed: 977 + 131 * t.id, tris, props: t.props, hg };
  nTris += t.nTris; nProps += t.props.length;
}
log(`Kacheln: ${Object.keys(chunks).length} mit ${nTris} Statik-Dreiecken und ${nProps} Objekten (Bäume, Portal)`);

/* =================================================================================== 2d. Autos und Kameras */
function bodyMat(p, fwd, up) { // Spalten: X = links = oben × vorn, Y = oben, Z = vorn, Ursprung Boden/Achsmitte (B4 §2.4)
  const f = V3.nrm(fwd), u0 = V3.nrm(up), u = V3.nrm(V3.sub(u0, V3.mul(f, V3.dot(u0, f)))), x = V3.crs(u, f);
  return [x[0], x[1], x[2], 0, u[0], u[1], u[2], 0, f[0], f[1], f[2], 0, p[0], p[1], p[2], 1].map((v) => +v.toFixed(5));
}
const SA = X.startaufstellung;
const carPlan = [[0, 0, [0.62, 0.05, 0.04]], [1, 3, [0.06, 0.2, 0.55]], [3, 2, [0.8, 0.36, 0.05]], [4, 4, [0.8, 0.8, 0.78]]]; // [Startplatz, F&F-Modell, Lack]
const cars = carPlan.filter(([pl]) => SA[pl]).map(([pl, model, lack], i) => ({ id: 'p' + pl, platz: pl, model, lack, body: bodyMat(SA[pl].pos, SA[pl].tan, SA[pl].oben) }));
// zusätzlich (Kür): ein Auto kopfüber im Scheitel des Loopings
const loopP = piecesOf('loop');
let loopTop = -1;
if (loopP.length) for (let i = 0; i < LN; i++) if (LST[i] === loopP[0] && (loopTop < 0 || LU[3 * i + 1] < LU[3 * loopTop + 1])) loopTop = i;
if (loopTop >= 0) cars.push({ id: 'loop', platz: -1, model: 1, lack: [0.85, 0.62, 0.04], body: bodyMat(lp(loopTop), lt(loopTop), lu(loopTop)), shadow: 0 });
log(`Autos: ${cars.map((c) => `${c.id} Modell ${c.model} @ ${c.body.slice(12, 15).map((v) => v.toFixed(1)).join(',')}`).join('; ')}`);
// Kameras
const views = {};
{ // start: Verfolgerkamera hinter Auto 1 (Startplatz 1, KESTREL GT), etwas zurück und erhöht, Blick leicht hinauf zum Startportal
  const c = SA[0], P = c.pos, f = V3.nrm(c.tan), u = V3.nrm(c.oben);
  views.start = { pos: V3.add(V3.add(P, V3.mul(f, -11)), V3.mul(u, 3.0)), tg: V3.add(V3.add(P, V3.mul(f, 2)), V3.mul(u, 4.0)), up: [0, 1, 0], fovY: 0.95, info: 'Verfolgerkamera hinter Startplatz 1' };
}
function pieceRange(typ, prefer) { const ps = piecesOf(typ); if (!ps.length) return null; const p = prefer != null && ps.includes(prefer) ? prefer : ps[0]; const idx = []; for (let i = 0; i < LN; i++) if (LST[i] === p) idx.push(i); return { p, idx }; }
// Bildlage eines Punkts (NDC −1..1, Bild 16:9) und Rahmen mehrerer Linienpunkte; Sichtprüfung gegen das Gelände-Raster
function ndc(v, P, aspect = 16 / 9) {
  const f = V3.nrm(V3.sub(v.tg, v.pos)), r = V3.nrm(V3.crs(f, [0, 1, 0])), u = V3.crs(r, f), q = V3.sub(P, v.pos), z = V3.dot(q, f), t = Math.tan(v.fovY / 2);
  return [V3.dot(q, r) / (z * t * aspect), V3.dot(q, u) / (z * t), z];
}
function frameOf(v, idxs) {
  const F = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, zmin: 1e9 };
  for (const i of idxs) { const [x, y, z] = ndc(v, lp(i)); F.x0 = Math.min(F.x0, x); F.x1 = Math.max(F.x1, x); F.y0 = Math.min(F.y0, y); F.y1 = Math.max(F.y1, y); F.zmin = Math.min(F.zmin, z); }
  return F;
}
function occl(v, P) { for (let k = 1; k < 120; k++) { const t = k / 120, q = V3.add(v.pos, V3.mul(V3.sub(P, v.pos), t)); if (t < 0.97 && Math.abs(q[0]) < EXT && Math.abs(q[2]) < EXT && hAt(H, q[0], q[2]) > q[1] + 0.5) return 1; } return 0; }
// Bäume in den Sichtlinien: Baum = senkrechter Zylinder (Radius 3,5 m × scale, Höhe 22 m × scale) – zählt Bäume, die eine der
// Sichtlinien Kamera -> Punkt schneiden, dazu Bäume näher als 10 m an der Kamera
function treeBlock(v, pts) {
  let x0 = v.pos[0], x1 = v.pos[0], z0 = v.pos[2], z1 = v.pos[2];
  for (const P of pts) { x0 = Math.min(x0, P[0]); x1 = Math.max(x1, P[0]); z0 = Math.min(z0, P[2]); z1 = Math.max(z1, P[2]); }
  const hit = new Set();
  for (let t = 0; t < TREEPOS.length; t += 4) {
    const tx = TREEPOS[t], ty = TREEPOS[t + 1], tz = TREEPOS[t + 2], sc = TREEPOS[t + 3], R = 3.5 * sc, top = ty + 22 * sc;
    if (tx < x0 - R || tx > x1 + R || tz < z0 - R || tz > z1 + R) continue;
    if (Math.hypot(tx - v.pos[0], tz - v.pos[2]) < 10 + R && v.pos[1] < top + 3) { hit.add(t); continue; }
    for (const P of pts) {
      const dx = P[0] - v.pos[0], dz = P[2] - v.pos[2], L2 = dx * dx + dz * dz; if (L2 < 1) continue;
      let u = ((tx - v.pos[0]) * dx + (tz - v.pos[2]) * dz) / L2; if (u <= 0.02 || u >= 0.98) continue;
      const qx = v.pos[0] + u * dx, qz = v.pos[2] + u * dz, qy = v.pos[1] + u * (P[1] - v.pos[1]);
      if (Math.hypot(tx - qx, tz - qz) < R && qy < top && qy > ty - 1) { hit.add(t); break; }
    }
  }
  return hit.size;
}
const SUN = V3.nrm([0.45, 0, 0.4]); // F&F LOOKS[1] SUMMER DAY sd = [.45,.8,.4] (waagrecht): Blick weg von der Sonne = Licht von hinten
{ // kurve: lange Kurve (turnL/bank) mit Gelände dahinter (+ Wasser in der Nähe); Kamera erhöht auf der Innen- oder Außenseite,
  // Abstand so, dass die Kurve samt 20 m Gerade je Seite ins Bild passt (|x| ≤ 0,85); keine Bäume in den Sichtlinien, Sonne möglichst von hinten
  let best = null;
  for (const typ of ['turnL', 'bank']) for (const p of piecesOf(typ)) {
    const R = pieceRange(typ, p), i0 = R.idx[0], i1 = R.idx[R.idx.length - 1], a = lp(i0), b = lp(i1), m = lp(R.idx[R.idx.length >> 1]), M = V3.mul(V3.add(a, b), 0.5);
    let out0 = V3.sub(m, M); out0[1] = 0; if (Math.hypot(out0[0], out0[2]) < 1) continue; out0 = V3.nrm(out0);
    const ext = []; for (let i = Math.max(0, i0 - 10); i <= Math.min(LN - 1, i1 + 10); i++) ext.push(i);
    const pts = []; for (let k = 0; k < ext.length; k += 3) pts.push(lp(ext[k]));
    for (const side of [1, -1]) for (const rot of [-0.5, -0.25, 0, 0.25, 0.5]) for (const hf of [0.32, 0.5, 0.7]) {
      const c = Math.cos(rot), s = Math.sin(rot), out = V3.nrm([side * (out0[0] * c - out0[2] * s), 0, side * (out0[0] * s + out0[2] * c)]);
      let v = null, D;
      for (D = 60; D <= 220; D += 10) {
        v = { pos: V3.add(V3.add(m, V3.mul(out, -D)), [0, hf * D, 0]), tg: V3.add(V3.add(m, V3.mul(out, 25)), [0, 2, 0]), up: [0, 1, 0], fovY: 0.8 };
        const F = frameOf(v, ext); if (Math.max(-F.x0, F.x1) <= 0.85 && Math.max(-F.y0, F.y1) <= 0.8 && F.zmin > 0) break;
      }
      if (D > 220) continue;
      v.pos[1] = Math.max(v.pos[1], hAt(H, v.pos[0], v.pos[2]) + 3);
      let occ = 0; for (const P of pts) occ += occl(v, P);
      const trees = treeBlock(v, pts);
      const bg = [60, 100, 150].map((dd) => hAt(H, m[0] + out[0] * dd, m[2] + out[2] * dd) - m[1]);
      const wat = waters.some((w) => Math.hypot(Math.max(w.x0, Math.min(w.x1, m[0])) - m[0], Math.max(w.z0, Math.min(w.z1, m[2])) - m[2]) < 150);
      const sun = -V3.dot(out, SUN); // > 0: Sonne im Rücken der Kamera
      const score = Math.max(-10, Math.min(...bg)) + (wat ? 6 : 0) - 4 * occ - 3 * trees + 8 * sun - D / 40 - (typ === 'bank' ? 30 : 0) - (side < 0 ? 2 : 0);
      if (!best || score > best.score) best = { score, typ, R, v, D, bg, wat, occ, trees, sun, side };
    }
  }
  if (best) views.kurve = { ...best.v, info: `Kurve „${best.typ}“ (Stück ${best.R.p}, s ${LS[best.R.idx[0]].toFixed(0)}–${LS[best.R.idx[best.R.idx.length - 1]].toFixed(0)}) von ${best.side > 0 ? 'innen' : 'außen'} aus ${best.D} m, Gelände dahinter ${Math.min(...best.bg).toFixed(0)}…${Math.max(...best.bg).toFixed(0)} m${best.wat ? ', Wasser in der Nähe' : ''}, Bäume in Sichtlinien ${best.trees}, Gelände verdeckt ${best.occ}, Sonne ${best.sun > 0 ? 'von hinten' : 'von vorn'} (${best.sun.toFixed(2)})` };
}
{ // stunt: Looping von der Seite (sonst Sprung); Seite, Abstand und Versatz so, dass keine Bäume/kein Gelände die Sicht verdecken
  const R = pieceRange('loop') || pieceRange('jump');
  if (R) {
    let c = [0, 0, 0]; for (const i of R.idx) c = V3.add(c, lp(i)); c = V3.mul(c, 1 / R.idx.length);
    let ymax = -1e9, ymin = 1e9; for (const i of R.idx) { ymax = Math.max(ymax, LP[3 * i + 1]); ymin = Math.min(ymin, LP[3 * i + 1]); }
    const side = V3.nrm([LR[3 * R.idx[0]], 0, LR[3 * R.idx[0] + 2]]), f = V3.nrm([LT[3 * R.idx[0]], 0, LT[3 * R.idx[0] + 2]]);
    const ctr = [c[0], (ymax + ymin) / 2, c[2]], D0 = Math.max(40, 2.6 * (ymax - ymin)), pts = R.idx.filter((_, k) => k % 3 === 0).map(lp);
    let best = null;
    for (const sgn of [1, -1]) for (const ang of [-0.5, -0.25, 0, 0.25, 0.5]) for (const dm of [1, 1.3, 1.7, 2.2]) for (const up of [-0.15, 0.3, 0.8]) {
      const D = D0 * dm, c0 = Math.cos(ang), s0 = Math.sin(ang), dir = V3.nrm(V3.add(V3.mul(side, sgn * c0), V3.mul(f, s0)));
      const pos = V3.add(ctr, V3.mul(dir, D));
      pos[1] = Math.max(hAt(H, pos[0], pos[2]) + 3, ctr[1] + up * (ymax - ymin));
      const v = { pos, tg: ctr, up: [0, 1, 0], fovY: 0.8 }, F = frameOf(v, R.idx);
      if (Math.max(-F.x0, F.x1) > 0.95 || Math.max(-F.y0, F.y1) > 0.9) continue;
      let occ = 0; for (const P of pts) occ += occl(v, P);
      const trees = treeBlock(v, pts), sun = -V3.dot(V3.nrm([ctr[0] - pos[0], 0, ctr[2] - pos[2]]), SUN);
      const score = -4 * occ - 3 * trees + 3 * sun - dm * 2 - Math.abs(ang) * 4 - Math.max(0, up) * 2;
      if (!best || score > best.score) best = { score, v, occ, trees, sun, D, ang, up };
    }
    if (best) views.stunt = { ...best.v, info: `${pieceType[R.p]} (Stück ${R.p}) von der Seite (${(best.ang * 57.3).toFixed(0)}° gedreht) aus ${best.D.toFixed(0)} m, Höhe ${ymin.toFixed(1)}–${ymax.toFixed(1)} m, Bäume in Sichtlinien ${best.trees}, Gelände verdeckt ${best.occ}, Sonne ${best.sun > 0 ? 'von hinten' : 'von vorn'}` };
  }
}
{ // oben: Übersicht schräg von Süden (Höhenwinkel 52°) auf die Mitte des Linien-Rahmens; Abstand so, dass die ganze Strecke ins Bild passt
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ys = 0;
  for (let i = 0; i < LN; i++) { x0 = Math.min(x0, LP[3 * i]); x1 = Math.max(x1, LP[3 * i]); z0 = Math.min(z0, LP[3 * i + 2]); z1 = Math.max(z1, LP[3 * i + 2]); ys += LP[3 * i + 1]; }
  const c = [(x0 + x1) / 2, ys / LN, (z0 + z1) / 2], el = 0.9, dir = [0, Math.sin(el), Math.cos(el)], all = [];
  for (let i = 0; i < LN; i += 3) all.push(i);
  let v = null, D;
  for (D = 300; D <= 3000; D += 20) {
    v = { pos: V3.add(c, V3.mul(dir, D)), tg: c.slice(), up: [0, 1, 0], fovY: 0.9 };
    // Ziel so verschieben, dass der Rahmen der Strecke mittig liegt (zwei Schritte)
    for (let k = 0; k < 2; k++) { const F = frameOf(v, all), f = V3.nrm(V3.sub(v.tg, v.pos)), r = V3.nrm(V3.crs(f, [0, 1, 0])), u = V3.crs(r, f), zt = D * Math.tan(v.fovY / 2);
      const sh = V3.add(V3.mul(r, ((F.x0 + F.x1) / 2) * zt * 16 / 9), V3.mul(u, ((F.y0 + F.y1) / 2) * zt)); v.tg = V3.add(v.tg, sh); v.pos = V3.add(v.pos, sh); }
    const F = frameOf(v, all); if (Math.max(-F.x0, F.x1, -F.y0, F.y1) <= 0.88) break;
  }
  views.oben = { ...v, info: `Übersicht schräg von Süden aus ${D} m (Höhenwinkel 52°)` };
}
for (const k in views) {
  const v = views[k], idx = []; for (let i = 0; i < LN; i += 2) idx.push(i);
  v.pos = v.pos.map((q) => +q.toFixed(2)); v.tg = v.tg.map((q) => +q.toFixed(2));
  const F = frameOf(v, idx.filter((i) => ndc(v, lp(i))[2] > 0)); v.rahmen = [F.x0, F.x1, F.y0, F.y1].map((q) => +q.toFixed(2)); // Bildrahmen aller Linienpunkte vor der Kamera
}
log('Kameras: ' + Object.entries(views).map(([k, v]) => `${k} (${v.info})`).join('; '));

/* ---------- world.json ---------- */
function encDeep(o) {
  if (ArrayBuffer.isView(o)) return enc(o);
  if (Array.isArray(o)) return o.map(encDeep);
  if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = encDeep(o[k]); return r; }
  return o;
}
const startS = X.start ? X.start.s : 12;
const world = {
  format: 'stuntbahn-s1-welt', version: 1, quelle: X.quelle, S0: OPT.S0,
  road: { v: road.v, ix: road.ix },
  land, chunks, cars, views,
  sbwd: { startS: startS + OPT.S0 },
};
const worldTxt = JSON.stringify(encDeep(world));
fs.writeFileSync(path.join(OPT.out, 'world.json'), worldTxt);
log(`world.json: ${(worldTxt.length / 1e6).toFixed(2)} MB`);

/* ===================================================================================== 3. Patch-Kette B4 + B5 + S1 */
const rd = (p) => fs.readFileSync(p, 'utf8');
const count = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
const src = { ws: rd(path.join(FF, 'ref', 'ws.min.js')), main: rd(path.join(FF, 'ref', 'main.min.js')), shell: rd(path.join(FF, 'ref', 'shell.html')) };
const SBQ = '"object"==typeof SBWD&&SBWD';
const S1JOBS = rd(path.join(HERE, 's1_jobs.js'));
const S1P = [
  { id: 'S1-W0', file: 'ws', find: '\n/*B5 Ende*/var t=function(){"use strict";', replace: '\n/*B5 Ende*/\n/*S1*/\n' + S1JOBS + '\n/*S1 Ende*/var t=function(){"use strict";',
    zweck: 'S1-Prelude (s1Land, s1LandGrid, S1K) hinter dem B5-Prelude: global im Hauptthread und in jedem Welt-Worker (Worker-Text = #ws)' },
  { id: 'S1-W1', file: 'ws', find: 'if(SBK(t,a,n));else if("road"==t)', replace: 'if(SBK(t,a,n)||S1K(t,a,n));else if("road"==t)',
    zweck: 'Job-Dispatcher Ko: Job s1land (Ergebnis als 8 × „land“ wie das Original)' },
  { id: 'S1-M1', file: 'main', find: 'step(fract(s/12.),.28)*wide', replace: 'step(fract(s/12.),.28)*wide${' + SBQ + '&&SBWD.noLanes?"*0.":""}',
    zweck: 'Straßen-Shader: gestrichelte Spur-Leitlinien bei |lat| = hw/2+0,2 (F&F: 4 Spuren bei 14,6 m) im Fremdmodus aus – Rennbahn ohne Spuren; ohne SBWD byte-gleich' },
  { id: 'S1-M2', file: 'main', find: 'if(gb>mk){mk=gb;', replace: 'if(gb${' + SBQ + '&&SBWD.noGrid?"*0.":""}>mk){mk=gb;',
    zweck: 'Straßen-Shader: F&F-Startraster-Kästen (4 Spuren, 8 m) aus; die Startlinie selbst (cq) bleibt; klassik stellt versetzt in 2 Spuren auf' },
  { id: 'S1-M3', file: 'main', find: 'e.fillText("FAST & FABLE",840,961,348)', replace: 'e.fillText("STUNTBAHN",840,961,348)',
    zweck: 'Schriftzug auf dem Startportal (Textur-Atlas, Feld gname) – wie Patch B3 der Remix-Kette src/patches.mjs' },
  { id: 'S1-M4', file: 'main', find: 'xS=[375,1150,200,880,200,460,150,400]', replace: 'xS=' + SBQ + '&&SBWD.xS||[375,1150,200,880,200,460,150,400]',
    zweck: 'Sichtweiten der Kacheln (Statik 1150 m, Vegetation 880 m, Kamera-Keil jE): im Fremdmodus aus SBWD.xS – die klassik-Welt ist 1,44 km groß, die Übersicht sieht sonst nur den halben Wald' },
  { id: 'S1-M5', file: 'main', find: 'Pi=("object"==typeof _?_:[0,0,0,0,0,0])', replace: 'Pi=(' + SBQ + '&&SBWD.noCenter?[-1,-1,-1,-1,-1,-1]:"object"==typeof _?_:[0,0,0,0,0,0])',
    zweck: 'Straßen-Shader: doppelte gelbe Mittellinie (Breiten aus dem ws-Global _ = [.045,.145,.07,.2,.55,.7], im Fremdmodus von B5 nicht erfasst) bei SBWD.noCenter aus – Rennbahn ohne Gegenverkehr. Band bei −1 m statt Breite 0: band(x,0,0,w) ergibt bei x = 0 noch 0,25 (dünne gelbe Linie, Foto s1_start_v3)' },
  { id: 'S1-S3', file: 'shell', find: '<title>Fast &amp; Fable</title>', replace: '<title>' + OPT.titel + '</title>', zweck: 'Titel (statt B4-S3)' },
];
const PB4 = JSON.parse(rd(path.join(FF, 'proto', 'B4', 'patches.json'))).filter((p) => p.id !== 'B4-S3');
const PB5 = JSON.parse(rd(path.join(FF, 'proto', 'B5', 'patches.json')));
const rep = [];
for (const [grp, list] of [['B4', PB4], ['B5', PB5], ['S1', S1P]]) for (const p of list) {
  const k = p.file, want = p.count || 1, have = count(src[k], p.find);
  if (have !== want) { ERR.push(`${p.id}: Anker ${have}× statt ${want}× in ${k}`); rep.push({ id: p.id, grp, file: k, anker: have }); continue; }
  const before = count(src[k], p.replace);
  src[k] = src[k].split(p.find).join(p.replace);
  const after = count(src[k], p.replace);
  if (after !== before + want) ERR.push(`${p.id}: Ersatz danach ${after}× (vorher ${before}×)`);
  rep.push({ id: p.id, grp, file: k, anker: have, ersatz: after });
}
log(`Patches: ${rep.filter((r) => r.ersatz).length}/${rep.length} angewendet (B4 ${PB4.length}, B5 ${PB5.length}, S1 ${S1P.length})`);
if (path.basename(OPT.treiber) === 's1.js') fs.writeFileSync(path.join(HERE, 'patches.json'), JSON.stringify(S1P.map((p) => ({ id: p.id, file: p.file, find: p.find, replace: p.id === 'S1-W0' ? '(Text von ff/proto/S1/s1_jobs.js zwischen /*S1*/ und /*S1 Ende*/)' : p.replace, count: 1, zweck: p.zweck })), null, 1) + '\n');

/* ======================================================================================== 4. Seite */
const SBWD = { rd: [-1e5, -1e5], sl: world.sbwd.startS - 68, O: [], W: [], noBr: 1, far: 0, noLanes: 1, noGrid: 1, noCenter: 1, xS: [375, 2000, 200, 1600, 200, 460, 150, 400], chunks: {} };
const sbwdTxt = '/* S1: SBWD muss VOR main.min.js stehen (Shader-Templates und Uniform-Caches, B5 §7). sl = Startlinie (klassik start.s + S0) − 68.\n' +
  '   URL-Schalter (wirken beim Laden, weil die Shader-Templates dann ausgewertet werden): spuren=1 Leitlinien, mitte=1 gelbe Mittellinie, raster=1 F&F-Startraster */\n' +
  'var SBWD=' + JSON.stringify(SBWD) + ';\n(function(q){/[?&]spuren=1/.test(q)&&(SBWD.noLanes=0);/[?&]mitte=1/.test(q)&&(SBWD.noCenter=0);/[?&]raster=1/.test(q)&&(SBWD.noGrid=0);})(location.search);';
const ffb = rd(path.join(FF, 'proto', 'B4', 'ffb.js')), s1 = rd(OPT.treiber), TID = path.basename(OPT.treiber).replace(/\.[^.]+$/, '');
const parts = { sbwd: sbwdTxt, ws: src.ws, ffb, main: src.main, [TID]: s1 };
for (const [n, s] of Object.entries(parts)) if (/<\/script/i.test(s)) ERR.push('</script in ' + n);
if (count(src.shell, '<!--@SCRIPTS@-->') !== 1) ERR.push('Marke <!--@SCRIPTS@--> fehlt in der Hülle');
const html = src.shell.replace('<!--@SCRIPTS@-->', () =>
  '<script id="sbwd">' + sbwdTxt + '</script><script id="ws">' + src.ws + '</script><script id="ffb">' + ffb + '</script><script id="js">' + src.main + '</script><script id="' + TID + '">' + s1 + '</script>');
const syn = {};
for (const [n, s] of Object.entries(parts)) { try { new vm.Script(s, { filename: n + '.js' }); syn[n] = 'ok'; } catch (e) { syn[n] = String(e); ERR.push(`Syntax ${n}: ${e}`); } }
let ni = 0;
for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) { if (/type="(importmap|application\/json)"/.test(m[1])) continue; ni++; try { new vm.Script(m[2], { filename: 'inline' + ni }); } catch (e) { ERR.push(`Syntax Inline-Skript ${ni} (${m[1].trim()}): ${e}`); } }
syn.inline = ni + ' Inline-Skripte geparst';
// Shader-Probe: Abschnitt mit den Shader-Templates mit und ohne SBWD auswerten, und zwar mit den Kurs-Globals des ws-Texts
// (_ Mittellinien-Breiten, W, O, E, q, U), die in der Seite vor main geladen sind – ohne sie fehlt die gelbe Mittellinie in der Probe.
// Prüft: ohne SBWD byte-gleich zum Original; mit SBWD Leitlinien, Startraster, Mittellinie, Kurs-Zonen und Überwege aus.
{
  const sec = (s) => s.slice(s.indexOf('var gl,'), s.indexOf('function Lc(t,r){'));
  let G = {};
  try {
    const cw = vm.createContext({ navigator: { userAgent: 'node' } });
    vm.runInContext(src.ws, cw, { filename: 'ws.js' });
    for (const k of ['_', 'W', 'O', 'E', 'q', 'U']) G[k] = vm.runInContext('typeof ' + k + '=="undefined"?undefined:' + k, cw);
  } catch (e) { ERR.push('Shader-Probe ws ' + e); }
  const run = (s, sb) => { const c = vm.createContext({ ...G, SBWD: sb }); vm.runInContext(sec(s), c); return c.qi; };
  try {
    const ref = run(rd(path.join(FF, 'ref', 'main.min.js')), undefined), q0 = run(src.main, undefined), q1 = run(src.main, SBWD);
    syn.shader = { wsGlobals: Object.keys(G).filter((k) => G[k] !== undefined).join(','), ohneSBWD_gleich: q0 === ref, mittellinieOhneSBWD: ref.includes('yl=BD(a,mix(mix(0.045,0.070,br)'),
      leitlinienAus: q1.includes('step(fract(s/12.),.28)*wide*0.'), rasterAus: q1.includes('if(gb*0.>mk)'), mittellinieAus: q1.includes('yl=BD(a,mix(mix(-1.000,-1.000,br),-1.000,cu),mix(mix(-1.000,-1.000,br),-1.000,cu)'),
      zonenAus: q1.includes('float cu=0.,'), randlinienOhneFenster: q1.includes('float wide=smoothstep(5.,7.,hw)*1.'), ueberwegAus: q1.includes('float xn=s-1e6;') };
    for (const k of ['ohneSBWD_gleich', 'mittellinieOhneSBWD', 'leitlinienAus', 'rasterAus', 'mittellinieAus', 'zonenAus', 'randlinienOhneFenster', 'ueberwegAus'])
      if (!syn.shader[k]) ERR.push('Shader-Probe ' + k + ': ' + JSON.stringify(syn.shader));
  } catch (e) { syn.shader = 'Fehler ' + e; ERR.push('Shader-Probe ' + e); }
}
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const info = { strecke: X.quelle, optionen: OPT, patches: rep, syntax: syn, fehler: ERR, log: LOG, gelaende: { abgesenkt: lowered, pruefung: chk, ende: chkEnd },
  dateien: { 'index.html': [html.length, sha(html)], 'world.json': [worldTxt.length, sha(worldTxt)] }, ms: Date.now() - T00 };
fs.writeFileSync(path.join(OPT.out, 'build.json'), JSON.stringify(info, null, 1));
if (ERR.length) { console.error(ERR.join('\n')); console.error(ERR.length + ' Fehler – index.html NICHT geschrieben'); process.exit(1); }
fs.writeFileSync(path.join(OPT.out, 'index.html'), html);
for (const [n, s] of Object.entries({ ws: src.ws, main: src.main })) fs.writeFileSync(path.join(OPT.out, n + '.js'), s); // für Node-Proben
log(`ok: out/index.html ${(html.length / 1e6).toFixed(2)} MB, Syntax ${JSON.stringify(syn)}, ${Date.now() - T00} ms`);
