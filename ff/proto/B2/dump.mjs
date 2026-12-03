#!/usr/bin/env node
// ff/proto/B2/dump.mjs – Aufgabe B2: Streckendaten von „Stuntbahn klassik“ renderer-unabhängig herausholen.
//
// Baut eine Strecke in Node – ohne Browser, ohne three.js (src/track/*, src/physics/collide.js, src/ai/*, src/game/rennfeld.js
// importieren kein three) –, gibt eine Statistik als JSON auf stdout aus und schreibt mit --export <datei> alle Streckendaten
// in ein neutrales Format (Aufbau: siehe ff/notes/B2_klassik_streckendaten.md, Abschnitt 4):
//   *.json  JSON; Zahlenfelder als { dtype, n, comps, b64 } (Base64, Little Endian)
//   *.sbx   Binär: "SBX1" | u32 Kopflänge | JSON-Kopf (Felder { dtype, n, comps, off, bytes }) | Daten, 8-Byte-ausgerichtet
// src/ wird nur importiert, nichts verändert.
//
// Aufruf aus der Wurzel des Arbeitsbaums (Server: höchstens EIN node-Prozess, nice, Heap-Grenze):
//   nice -n 10 node --max-old-space-size=600 ff/proto/B2/dump.mjs --seed 4711 --diff 2 [--g | --3d] [--export out.json]
//   … --demo | --galerie | --sam 1 | --trk datei.trk
// Schalter: --gv N (Generator-Version; Standard GEN_V wie im Spiel = 3, Code-Zusatz „p“), --variant N, --verify (Autopilot-
// Prüfung wie im Spiel, kann Elemente entschärfen), --thema land|auto|<id> (Deko-Planung; Standard land = Spiel-Standard im
// Look „Uno“), --stufe 0|1|2 (Grafikstufe für Deko-Dichte), --ohne-deko, --ds 2 (Raster der Fahrlinie im Export, m),
// --steil 15 (Grenze flach/steil in Grad), --stats <datei> (Statistik zusätzlich als Datei), --liste (alle Elemente ausgeben)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../../', import.meta.url);
const SRC = new URL('src/', ROOT);
const T_ALL = performance.now();
const ms = (t) => Math.round(performance.now() - t);

// ---------------- Argumente ----------------
const argv = process.argv.slice(2);
const has = (k) => argv.includes(k);
const val = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const A = {
  seed: +val('--seed', 4711), diff: +val('--diff', 2), g: has('--g'), d3: has('--3d'), demo: has('--demo'), galerie: has('--galerie'),
  sam: val('--sam'), trk: val('--trk'), gv: val('--gv'), variant: +val('--variant', 0), verify: has('--verify'),
  thema: val('--thema', 'land'), stufe: +val('--stufe', 2), deko: !has('--ohne-deko'), exp: val('--export'), ds: +val('--ds', 2),
  steil: +val('--steil', 15), stats: val('--stats'), liste: has('--liste'),
};

// ---------------- Module (nacheinander: Seiteneffekte wie PIECES-Registrierung in definierter Reihenfolge) ----------------
const tImp = performance.now();
const imp = (p) => import(new URL(p, SRC).href);
const defs = await imp('track/defs.js');
const gen = await imp('track/generator.js');
const { buildTrack } = await imp('track/build.js');
const { PIECES } = await imp('track/pieces.js');
const { CollisionWorld } = await imp('physics/collide.js');
const { computeIdeal } = await imp('ai/ideal.js');
const { computeProfile } = await imp('ai/profile.js');
const { genOpt } = await imp('track/pruefung.js');
const { planDeco } = await imp('track/deco.js');
const { THEMES, themeFor, farLift } = await imp('track/themes.js');
const { tunnelLaeufe, portalFront, portalGelaende } = await imp('track/tunnel.js');
const { karteArten } = await imp('track/kartegeo.js');
const { startRaster } = await imp('game/rennfeld.js');
const tImport = ms(tImp);
const { MAT, ROAD_MATS, GEN_V, TILE, GRID, ROAD_HW, LEVEL_H, WORLD_SCALE, STUNT_SCALE, WORLD_HALF, DIRS, tileX, tileZ } = defs;
const MATN = Object.fromEntries(Object.entries(MAT).map(([k, v]) => [v, k]));
const BELAG = { [MAT.ROAD]: 0, [MAT.DIRT]: 1, [MAT.ICE]: 2 };

// ---------------- Layout ----------------
const tGen = performance.now();
let layout, art, mode = 'flat';
const gv = A.gv != null ? +A.gv : GEN_V;
if (A.demo) { layout = gen.demoLayout(); art = 'demo'; }
else if (A.galerie) { layout = gen.galleryLayout(); art = 'galerie'; }
else if (A.sam != null || A.trk) {
  const { parseTrk, TRK_BYTES } = await imp('track/trk.js');
  const { trkToLayout } = await imp('track/trkimport.js');
  let bytes, name;
  if (A.trk) { bytes = new Uint8Array(fs.readFileSync(A.trk)); name = path.basename(A.trk).replace(/\.[^.]*$/, ''); }
  else {
    const meta = JSON.parse(fs.readFileSync(new URL('assets/sammlung.json', ROOT), 'utf8'));
    const ids = meta.cols ? meta.cols.id : meta.tracks.map((t) => t.id);
    const id = /^sam-/.test(A.sam) ? A.sam : 'sam-' + String(+A.sam).padStart(3, '0');
    const k = ids.indexOf(id);
    if (k < 0) throw new Error('Sammlung: ' + id + ' nicht gefunden');
    const bin = fs.readFileSync(new URL('assets/sammlung.bin', ROOT));
    bytes = new Uint8Array(bin.buffer, bin.byteOffset + k * TRK_BYTES, TRK_BYTES);
    name = meta.cols ? meta.cols.name[k] : meta.tracks[k].name;
    art = 'sammlung';
  }
  const trk = parseTrk(bytes, name + '.trk'); trk.name = name;
  layout = trkToLayout(trk).layout;
  if (A.sam != null) layout.meta.key = /^sam-/.test(A.sam) ? A.sam : 'sam-' + String(+A.sam).padStart(3, '0');
  art = art || 'trk';
} else {
  mode = A.g ? 'gel' : A.d3 ? '3d' : 'flat';
  layout = gen.generate(A.seed, A.diff, genOpt(mode, A.variant, gv));
  art = mode;
}
const tGenerator = ms(tGen);

// Autopilot-Prüfung wie im Spiel (track/pruefung.js pruefeZufall, synchron): entschärft ggf. Elemente bzw. nimmt die nächste Variante
let verifyInfo = null, tVerify = 0;
if (A.verify) {
  const { verifySync } = await imp('track/verify.js');
  const tv = performance.now();
  for (let variant = A.variant; ; variant++) {
    const lay = variant === A.variant ? layout : gen.generate(A.seed, A.diff, genOpt(mode, variant, gv));
    const res = verifySync(lay);
    if (res.ok || mode === 'flat' || art !== mode || variant >= 3) {
      layout = res.layout;
      verifyInfo = { ok: res.ok, entschaerft: res.fixes, autopilotZeit_s: res.apTime != null ? +res.apTime.toFixed(2) : null, variante: variant, grund: res.reason || null };
      break;
    }
  }
  tVerify = ms(tv);
}

// ---------------- Bau wie prepare() (track/verify.js:13): buildTrack → CollisionWorld → Ideallinie → Tempo-Profil ----------------
const tB = performance.now();
const track = buildTrack(layout, { tagCol: true });   // tagCol: Stück je Kollisionsdreieck (nur Zusatz-Array, sonst wie im Spiel)
const tBau = ms(tB);
const mem1 = process.memoryUsage();
const tC = performance.now();
const world = new CollisionWorld(track);
const tKoll = ms(tC);
const tI = performance.now();
const ideal = computeIdeal(track.line, { track });
const tIdeal = ms(tI);
const tP = performance.now();
const prof = computeProfile(ideal, { jumps: track.jumps, startIdx: track.start.idx });
const tProf = ms(tP);
// Deko-Planung wie gfx/deco.js:317 (themeId, veg des Themas, Grafikstufe, Seed der Strecke)
const themeId = A.thema === 'auto' ? themeFor(layout, 'auto') : THEMES[A.thema] ? A.thema : 'land';
let plan = null, tDeko = 0;
if (A.deko) {
  const td = performance.now();
  plan = planDeco(track, { ideal, prof, tier: A.stufe, seed: layout.seed || 1, veg: THEMES[themeId].veg, themeId });
  tDeko = ms(td);
}
const tl = tunnelLaeufe(track);
const L = track.line, n = L.n;

// ---------------- Auswertung ----------------
const r3 = (x) => Math.round(x * 1000) / 1000, r1 = (x) => Math.round(x * 10) / 10;
const roundDeep = (o, d = 3) => { const k = 10 ** d; return JSON.parse(JSON.stringify(o, (key, v) => (typeof v === 'number' ? (Number.isFinite(v) ? Math.round(v * k) / k : null) : ArrayBuffer.isView(v) ? Array.from(v, (x) => Math.round(x * k) / k) : v instanceof Set ? [...v] : v))); };
const minmax = (a) => { let lo = Infinity, hi = -Infinity; for (const x of a) { if (x < lo) lo = x; if (x > hi) hi = x; } return [lo, hi]; };
const count = (arr, f) => { const o = {}; for (const x of arr) { const k = f(x); o[k] = (o[k] || 0) + 1; } return o; };

// Linie
const dsL = []; for (let i = 1; i < n; i++) dsL.push(L.s[i] - L.s[i - 1]);
const dsS = Float32Array.from(dsL).sort();
const flagN = (a) => a.reduce((q, x) => q + (x ? 1 : 0), 0);
const linie = {
  punkte: n, laenge_m: r1(L.total), rundkurs: L.closed, ds_m: { min: r3(dsS[0]), median: r3(dsS[dsS.length >> 1]), max: r3(dsS[dsS.length - 1]) },
  hw_m: minmax(L.hw).map(r3), flags: { luft: flagN(L.air), looping: flagN(L.loop), roehre: flagN(L.tube), welle: flagN(L.wave) },
  felder: 'px/py/pz, tx/ty/tz (Tangente), nx/ny/nz (Hochachse N), bx/by/bz (B = T×N = rechts), s, hw, lo/hi, air, loop, tube, wave, piece, grip',
};
// Elemente (Stücke) mit s-Bereich: erster Linienpunkt eines Stücks liegt einen Schritt hinter seiner Einfahrtskante → s0 vom Punkt davor
const elem = track.pieces.map((p, k) => {
  const pc = layout.pieces[k], hasLine = p.lineEnd >= p.lineStart;
  const s0 = hasLine ? L.s[Math.max(0, p.lineStart - 1)] : null, s1 = hasLine ? L.s[p.lineEnd] : null;
  return { k, typ: pc.type, name: PIECES[pc.type] ? PIECES[pc.type].name : '?', s: hasLine ? [r1(s0), r1(s1)] : null, feld: [pc.i, pc.j, pc.d, pc.m || 1, pc.lvl || 0, ...(pc.h1 != null ? [pc.h1] : [])], stunt: !!p.stunt, punkte: hasLine ? p.lineEnd - p.lineStart + 1 : 0 };
});
const elemente = {
  anzahl: elem.length, deko_stuecke: (layout.decor || []).length, szenerie: (layout.scenery || []).length,
  je_typ: count(elem, (e) => e.typ),
  liste: A.liste ? elem : elem.map((e) => `${e.typ}${e.s ? '@' + e.s[0] + '-' + e.s[1] : ''}`),
};

// Geometrie je Material
const jeMat = {};
let gx0 = Infinity, gx1 = -Infinity, gy0 = Infinity, gy1 = -Infinity, gz0 = Infinity, gz1 = -Infinity;
for (const b of track.batches) {
  const k = MATN[b.mat] || String(b.mat);
  const e = jeMat[k] || (jeMat[k] = { mat: b.mat, batches: 0, vertices: 0, dreiecke: 0, attribute: new Set(['position', 'normal', 'uv']), index: new Set() });
  e.batches++; e.vertices += b.pos.length / 3; e.dreiecke += b.idx.length / 3;
  if (b.road) e.attribute.add('aRoad(4)'); if (b.col) e.attribute.add('color(3)');
  e.index.add(b.idx instanceof Uint32Array ? 'u32' : 'u16');
  for (let i = 0; i < b.pos.length; i += 3) {
    const x = b.pos[i], y = b.pos[i + 1], z = b.pos[i + 2];
    if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; if (y < gy0) gy0 = y; if (y > gy1) gy1 = y; if (z < gz0) gz0 = z; if (z > gz1) gz1 = z;
  }
}
const summe = Object.values(jeMat).reduce((q, e) => ({ batches: q.batches + e.batches, vertices: q.vertices + e.vertices, dreiecke: q.dreiecke + e.dreiecke }), { batches: 0, vertices: 0, dreiecke: 0 });
const chunks = new Set(track.batches.map((b) => b.chunk)).size;

// Kollision
const colN = track.col.mat.length;
const kollision = {
  dreiecke: colN, je_mat: Object.fromEntries(Object.entries(count(track.col.mat, (m) => MATN[m] || m))),
  felder: 'pos (9 Floats je Dreieck, Suppe), nrm (9: Vertex-Normalen, glatt), mat (u8 je Dreieck)' + (track.col.piece ? ', piece (i32, nur mit tagCol)' : ''),
  raster: { zelle_m: world.cell, n: world.n, eintraege: world.items.length, ursprung: world.o.map(r1) },
  gelaende: 'separat: terrain.height(x,z) (Strahl: Abtasten 0,3 m + Bisektion, collide.js:132)',
};
// Fahrbahn-Dreiecke Render vs. Kollision (müssen gleich sein: build.js:485–490)
const roadRenderTris = track.batches.filter((b) => ROAD_MATS.has(b.mat)).reduce((q, b) => q + b.idx.length / 3, 0);
const roadColTris = track.col.mat.reduce((q, m) => q + (ROAD_MATS.has(m) ? 1 : 0), 0);

// ---------------- Fahrbahn-Eckpunkte: s (global), lat, hw, Typ; Stück über bitgleiche Kollisionsdreiecke ----------------
function roadVertices() {
  // Schlüssel = 9 Float32-Bitmuster eines Dreiecks (Render- und Kollisionsdreieck der Fahrbahn entstehen aus denselben Punkten in
  // derselben Reihenfolge, build.js:486–490). Je Dreieck statt je Punkt: Punkte an Stückgrenzen liegen doppelt (Start/Ziel-Naht!).
  const col = track.col, cu = new Uint32Array(col.pos.buffer, col.pos.byteOffset, col.pos.length);
  const pcOf = new Map();
  for (let t = 0; t < col.mat.length; t++) {
    if (!ROAD_MATS.has(col.mat[t])) continue;
    const o = t * 9;
    pcOf.set(cu[o] + ',' + cu[o + 1] + ',' + cu[o + 2] + ',' + cu[o + 3] + ',' + cu[o + 4] + ',' + cu[o + 5] + ',' + cu[o + 6] + ',' + cu[o + 7] + ',' + cu[o + 8], col.piece ? col.piece[t] : -1);
  }
  const P = track.pieces, res = [];
  const st = { vertices: 0, ohneStueck: 0, dekoStueck: 0, projiziert: 0, unsicher: 0, unsicherTyp: {}, fRueckfall: 0, fTyp: {}, dLat: [], dLatTyp: {}, resN: [], aRoadZ_vs_s: 0, dreieckeOhneTreffer: 0 };
  const zMin = new Map();   // kleinstes aRoad.z je Stück (Beleg: aRoad.z zählt je Stück ab 0, build.js:455/473)
  // Stück-Rahmen wie build.js:312–314 (F = DIRS[d], E = Einfahrtskante) und s(f) über die Linienpunkte des Stücks, falls f monoton
  const fCache = new Map();
  const fMap = (pc) => {
    if (fCache.has(pc)) return fCache.get(pc);
    const p = layout.pieces[pc], D = DIRS[p.d], E = [tileX(p.i) - D[0] * TILE / 2, tileZ(p.j) - D[1] * TILE / 2];
    const i0 = Math.max(0, P[pc].lineStart - 1), i1 = P[pc].lineEnd, fs = [], ss = [];
    for (let i = i0; i <= i1; i++) { fs.push((L.px[i] - E[0]) * D[0] + (L.pz[i] - E[1]) * D[1]); ss.push(L.s[i]); }
    let mono = fs.length > 1 && fs[fs.length - 1] - fs[0] > 1;
    for (let k = 1; k < fs.length && mono; k++) if (fs[k] < fs[k - 1] - 1e-3) mono = false;
    const r = !mono ? null : { E, F: D, sAt: (f) => { if (f <= fs[0]) return ss[0]; if (f >= fs[fs.length - 1]) return ss[ss.length - 1]; let a = 0, c = fs.length - 1; while (c - a > 1) { const m = (a + c) >> 1; if (fs[m] <= f) a = m; else c = m; } return ss[a] + (ss[c] - ss[a]) * (f - fs[a]) / Math.max(1e-9, fs[c] - fs[a]); } };
    fCache.set(pc, r);
    return r;
  };
  for (const b of track.batches) {
    if (!ROAD_MATS.has(b.mat)) continue;
    const nv = b.pos.length / 3, bu = new Uint32Array(b.pos.buffer, b.pos.byteOffset, b.pos.length);
    const S = new Float32Array(nv).fill(-1), piece = new Int32Array(nv).fill(-2), latL = new Float32Array(nv), I = b.idx;
    const k3 = (v) => bu[v * 3] + ',' + bu[v * 3 + 1] + ',' + bu[v * 3 + 2];
    for (let t = 0; t < I.length; t += 3) {
      const pc = pcOf.get(k3(I[t]) + ',' + k3(I[t + 1]) + ',' + k3(I[t + 2]));
      if (pc === undefined) { st.dreieckeOhneTreffer++; continue; }
      for (let q = 0; q < 3; q++) if (piece[I[t + q]] === -2) piece[I[t + q]] = pc;
    }
    for (let v = 0; v < nv; v++) {
      st.vertices++;
      const pc = piece[v];
      if (pc === -2) { st.ohneStueck++; continue; }
      if (pc >= 0) zMin.set(pc, Math.min(zMin.get(pc) ?? Infinity, b.road[v * 4 + 2]));
      if (pc < 0 || !P[pc] || P[pc].lineEnd < P[pc].lineStart) { st.dekoStueck++; continue; }
      const i0 = Math.max(0, P[pc].lineStart - 1), i1 = Math.min(n - 1, P[pc].lineEnd + 1);
      const vx = b.pos[v * 3], vy = b.pos[v * 3 + 1], vz = b.pos[v * 3 + 2], x0 = b.road[v * 4];
      // Punkt eines Fahrbahn-Laufs = Linienpunkt + B·x + N·y (build.js:465–466, x = aRoad.x): Treffer = kein Rest längs T und
      // Querlage gleich aRoad.x; die Höhe y im Profil (Auslauf der Steilwand, Banden) darf beliebig sein
      let best = Infinity, bs = -1, blat = 0, bn = 0, ba = 0, bl = 0;
      for (let j = i0; j < i1; j++) {
        const ax = L.px[j], ay = L.py[j], az = L.pz[j];
        const dx = L.px[j + 1] - ax, dy = L.py[j + 1] - ay, dz = L.pz[j + 1] - az, l2 = dx * dx + dy * dy + dz * dz;
        if (l2 < 1e-10) continue;
        let t = ((vx - ax) * dx + (vy - ay) * dy + (vz - az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const rx = vx - ax - dx * t, ry = vy - ay - dy * t, rz = vz - az - dz * t, ll = Math.sqrt(l2);
        const along = Math.abs((rx * dx + ry * dy + rz * dz) / ll);
        const Nx = L.nx[j] + (L.nx[j + 1] - L.nx[j]) * t, Ny = L.ny[j] + (L.ny[j + 1] - L.ny[j]) * t, Nz = L.nz[j] + (L.nz[j + 1] - L.nz[j]) * t;
        const Bx = L.bx[j] + (L.bx[j + 1] - L.bx[j]) * t, By = L.by[j] + (L.by[j + 1] - L.by[j]) * t, Bz = L.bz[j] + (L.bz[j + 1] - L.bz[j]) * t;
        const rn = Math.abs(rx * Nx + ry * Ny + rz * Nz), rb = rx * Bx + ry * By + rz * Bz, rl = Math.abs(rb - x0);
        const sc = 4 * along + rl + 0.5 * rn;
        if (sc < best) { best = sc; bs = L.s[j] + (L.s[j + 1] - L.s[j]) * t; blat = rb; bn = rn; ba = along; bl = rl; }
      }
      if (bs < 0) { st.dekoStueck++; continue; }
      if (ba > 1.0 || (bl > 0.5 && bn > 0.75)) {
        // Rückfall: Fahrbahn-Band, dem die Linie nicht folgt (Röhre mit Wand: Linie rollt um die Röhre, Boden bleibt unten,
        // pieces_hind.js:137–142) → s über die Längskoordinate f im Stück-Rahmen – nur gerade Stücke, Linie monoton in f
        const fm = PIECES[layout.pieces[pc].type] && !PIECES[layout.pieces[pc].type].turn ? fMap(pc) : null, fv = fm ? (vx - fm.E[0]) * fm.F[0] + (vz - fm.E[1]) * fm.F[1] : null;
        if (fm) { bs = fm.sAt(fv); st.fRueckfall++; const ty = layout.pieces[pc].type; st.fTyp[ty] = (st.fTyp[ty] || 0) + 1; S[v] = bs; latL[v] = NaN; continue; }
        st.unsicher++; const ty = layout.pieces[pc] ? layout.pieces[pc].type : '?'; st.unsicherTyp[ty] = (st.unsicherTyp[ty] || 0) + 1;
      }
      S[v] = bs; latL[v] = blat; st.projiziert++;
      st.dLat.push(Math.abs(blat - b.road[v * 4])); st.resN.push(ba);
      if (Math.abs(blat - b.road[v * 4]) > 0.5) { const ty = layout.pieces[pc].type; st.dLatTyp[ty] = (st.dLatTyp[ty] || 0) + 1; }
      if (Math.abs(b.road[v * 4 + 2] - bs) > 1) st.aRoadZ_vs_s++;
    }
    res.push({ b, S, piece, latL });
  }
  const q = (a, p) => { if (!a.length) return null; const s = Float32Array.from(a).sort(); return r3(s[Math.min(s.length - 1, Math.floor(p * s.length))]); };
  // s-Spanne je Dreieck (Interpolation im Shader): sollte ≤ Stützpunktabstand sein, große Werte = Naht/Fehlzuordnung
  let spanMax = 0, span20 = 0; const spanTyp = {};
  for (const { b, S, piece } of res) { const I = b.idx; for (let t = 0; t < I.length; t += 3) { const a = S[I[t]], c = S[I[t + 1]], d = S[I[t + 2]]; if (a < 0 || c < 0 || d < 0) continue; const sp = Math.max(a, c, d) - Math.min(a, c, d); if (sp > spanMax) spanMax = sp; if (sp > 20) { span20++; const pc = piece[I[t]], ty = (layout.pieces[pc] ? layout.pieces[pc].type : '?') + '#' + pc; (spanTyp[ty] = spanTyp[ty] || []).push([r1(a), r1(c), r1(d)]); } } }
  const stats = {
    vertices: st.vertices, ohne_stueck: st.ohneStueck, dreiecke_ohne_treffer: st.dreieckeOhneTreffer, deko_oder_ohne_linie: st.dekoStueck, projiziert: st.projiziert, f_rueckfall: st.fRueckfall, f_rueckfall_je_typ: st.fTyp, unsicher: st.unsicher, unsicher_je_typ: st.unsicherTyp,
    lat_linie_minus_aRoadX_m: { p50: q(st.dLat, 0.5), p99: q(st.dLat, 0.99), max: q(st.dLat, 1), ueber_0_5m: st.dLat.filter((x) => x > 0.5).length, ueber_0_5m_je_typ: st.dLatTyp },
    rest_laengs_T_m: { p99: q(st.resN, 0.99), max: q(st.resN, 1) },
    aRoad_z_weicht_von_s_ab: st.aRoadZ_vs_s, aRoad_z_beginnt_je_stueck_bei_0: [...zMin.values()].filter((z) => Math.abs(z) < 0.01).length + '/' + zMin.size,
    s_spanne_je_dreieck_max_m: r3(spanMax), dreiecke_s_spanne_ueber_20m: span20, ...(span20 ? { s_spanne_ueber_20m: spanTyp } : {}),
  };
  return { res, stats };
}
const tRV = performance.now();
const RV = roadVertices();
const tRoadVert = ms(tRV);

// Flach/steil je Dreieck (Flächennormale aus der Wicklung = befahrene Seite, build.js:486)
const cosLim = Math.cos(A.steil * Math.PI / 180);
function triNy(P, a, b, c) {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
  return l < 1e-12 ? 1 : ny / l;   // entartet → flach
}
function triClass(P, a, b, c) { return triNy(P, a, b, c) >= cosLim ? 0 : 1; }
const fahrbahn = { dreiecke: roadRenderTris, kollision_dreiecke: roadColTris, flach: 0, steil: 0, steil_je_typ: {}, neigung_max_grad_je_typ: {}, flach_in_stunts: 0, grenze_grad: A.steil, belag: {} };
for (const { b, piece } of RV.res) {
  const I = b.idx;
  fahrbahn.belag[['Asphalt', 'Schotter', 'Eis'][BELAG[b.mat]]] = (fahrbahn.belag[['Asphalt', 'Schotter', 'Eis'][BELAG[b.mat]]] || 0) + I.length / 3;
  for (let t = 0; t < I.length; t += 3) {
    const ny = triNy(b.pos, I[t], I[t + 1], I[t + 2]), c = ny >= cosLim ? 0 : 1;
    const pc = piece[I[t]], typ = pc >= 0 && layout.pieces[pc] ? layout.pieces[pc].type : pc === -1e6 ? 'szenerie' : pc < 0 ? 'deko-stueck' : '?';
    const deg = Math.round(Math.acos(Math.max(-1, Math.min(1, ny))) * 180 / Math.PI);
    if (!(fahrbahn.neigung_max_grad_je_typ[typ] >= deg)) fahrbahn.neigung_max_grad_je_typ[typ] = deg;
    if (c) { fahrbahn.steil++; fahrbahn.steil_je_typ[typ] = (fahrbahn.steil_je_typ[typ] || 0) + 1; }
    else { fahrbahn.flach++; if (pc >= 0 && track.pieces[pc] && track.pieces[pc].stunt) fahrbahn.flach_in_stunts++; }
  }
}
fahrbahn.eckpunkte = RV.stats;

// Gelände
const T = track.terrain, HH = T.Hr || T.Hv || T.H;
const fineN = T.fine ? T.fine.reduce((q, x) => q + x, 0) : null;
const gelaende = {
  art: T.gel ? 'gelaende (gelaende.js buildGelTerrain)' : T.imported ? 'trk (trkterrain.js buildTrkTerrain)' : 'flach-generiert (build.js buildTerrain)',
  raster: { ext_m: T.ext, schritt_m: T.step, nx: T.nx, punkte: T.nx * T.nx, bloecke: T.nb, feine_bloecke: fineN },
  hoehe_physik_m: minmax(T.H).map(r1), hoehe_grafik_m: minmax(HH).map(r1), grafik_feld: T.Hr ? 'Hr (unter Fahrbahn abgesenkt)' : T.Hv ? 'Hv' : 'H',
  physik: T.imported ? 'heightFn (exakt, Funktion)' : T.gel ? 'bilinear auf H (= Hph, Tunnel ausgespart)' : 'bilinear auf H, außerhalb heightFn',
  wasser: T.waters.length, wasser_fluss: T.waters.filter((w) => w.river).length, wet_funktion: !!T.wet,
};

// Platzierungen
const pl = {
  baeume: { anzahl: track.trees.length, je_v: count(track.trees, (t) => t.v), keep: track.trees.filter((t) => t.keep).length },
  tore_decals: count(track.decals, (d) => d.type),
  formen: count(track.shapes, (s) => s.type),
  spruenge: track.jumps.length, sprung_hindernisse: count(track.jumps, (j) => j.obstacle || '(keins)'),
  roehren_buckel: (track.humps || []).length, hindernisse_n33: count(track.obstacles || [], (o) => o.kind), warnflaechen: (track.marks || []).length,
  tunnel_laeufe: tl.length,
};
if (plan) {
  pl.deko_thema = themeId; pl.deko_stufe = A.stufe;
  pl.deko_inst = Object.fromEntries(Object.entries(plan.inst).map(([k, v]) => [k, v.length]));
  pl.deko_inst_summe = Object.values(plan.inst).reduce((q, v) => q + v.length, 0);
  pl.deko_baender = { randstreifen_kies_weg: count(plan.strips, (s) => s.kind), leitplanken_laeufe: plan.rails.length, leitplanken_punkte: plan.rails.reduce((q, r) => q + r.length, 0), reifenspuren_laeufe: plan.marks.length, zaeune: (plan.fences || []).length };
  pl.deko_kulisse2 = { fans: (plan.fans || []).length, fangzaeune: (plan.catchFences || []).length, banden: (plan.banden || []).length, startaufstellung_farbe: (plan.startGrid || []).length, boxenmauer: (plan.boxenmauer || []).length, events: (plan.events || []).length, portal: !!plan.portal, ballons: plan.sky ? plan.sky.balloons.length : 0, hochstrasse: (plan.hwy || []).length, boote: plan.sea ? plan.sea.boats.length : 0 };
}

// ---------------- Selbstkreuzungen der Fahrlinie (Draufsicht) ----------------
function kreuzungen() {
  const C = 16, cells = new Map(), hits = [];
  const kk = (i, j) => i * 100003 + j;
  for (let i = 0; i < n - 1; i++) {
    const x0 = Math.min(L.px[i], L.px[i + 1]), x1 = Math.max(L.px[i], L.px[i + 1]), z0 = Math.min(L.pz[i], L.pz[i + 1]), z1 = Math.max(L.pz[i], L.pz[i + 1]);
    for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let c = Math.floor(z0 / C); c <= Math.floor(z1 / C); c++) { const k = kk(a, c); let q = cells.get(k); if (!q) cells.set(k, q = []); q.push(i); }
  }
  const seen = new Set();
  for (const q of cells.values()) for (let u = 0; u < q.length; u++) for (let w = u + 1; w < q.length; w++) {
    const a = Math.min(q[u], q[w]), b = Math.max(q[u], q[w]);
    if (b - a < 2) continue;
    const id = a * 1e6 + b; if (seen.has(id)) continue; seen.add(id);
    let dsab = Math.abs(L.s[b] - L.s[a]); if (L.closed) dsab = Math.min(dsab, L.total - dsab);
    if (dsab < 30) continue;
    const ax = L.px[a], az = L.pz[a], adx = L.px[a + 1] - ax, adz = L.pz[a + 1] - az;
    const bx = L.px[b], bz = L.pz[b], bdx = L.px[b + 1] - bx, bdz = L.pz[b + 1] - bz;
    const den = adx * bdz - adz * bdx; if (Math.abs(den) < 1e-9) continue;
    const t = ((bx - ax) * bdz - (bz - az) * bdx) / den, v = ((bx - ax) * adz - (bz - az) * adx) / den;
    if (t < 0 || t > 1 || v < 0 || v > 1) continue;
    const ya = L.py[a] + (L.py[a + 1] - L.py[a]) * t, yb = L.py[b] + (L.py[b + 1] - L.py[b]) * v;
    hits.push({ a, b, sA: L.s[a] + (L.s[a + 1] - L.s[a]) * t, sB: L.s[b] + (L.s[b + 1] - L.s[b]) * v, x: ax + adx * t, z: az + adz * t, yA: ya, yB: yb });
  }
  // gleiche Stelle (Treffer an gemeinsamen Eckpunkten, dichte Linien) zusammenfassen
  hits.sort((p, q) => p.sA - q.sA);
  const out = [];
  for (const h of hits) { if (out.some((o) => Math.abs(o.sA - h.sA) < 8 && Math.abs(o.sB - h.sB) < 8)) continue; out.push(h); }
  const EIGEN = /loop|cork|spiral|tube_wall/;
  return out.map((h) => {
    const pa = L.piece[h.a], pb = L.piece[h.b], ta = layout.pieces[pa] ? layout.pieces[pa].type : '?', tb = layout.pieces[pb] ? layout.pieces[pb].type : '?';
    const dy = Math.abs(h.yA - h.yB), luft = !!(L.air[h.a] || L.air[h.b]);
    const artK = pa === pb && EIGEN.test(ta) ? 'eigenes Bauwerk' : dy >= 2.5 ? 'Brücke/Überführung' : 'höhengleich';
    return { art: artK, s: [r1(h.sA), r1(h.sB)], xz: [r1(h.x), r1(h.z)], y: [r1(h.yA), r1(h.yB)], dy: r1(dy), stuecke: [ta + '#' + pa, tb + '#' + pb], ...(luft ? { luft: true } : {}) };
  });
}
const kr = kreuzungen();
const kreuz = { anzahl: kr.length, je_art: count(kr, (k) => k.art), generator_meta: layout.meta && layout.meta.crossings != null ? layout.meta.crossings : undefined, liste: kr.slice(0, 24) };

// ---------------- Export ----------------
let exportInfo = null, tExport = 0;
if (A.exp) { const te = performance.now(); exportInfo = doExport(A.exp); tExport = ms(te); }

function lerpLine(s) {
  // Index i mit L.s[i] ≤ s ≤ L.s[i+1] (binäre Suche), Anteil t
  let lo = 0, hi = n - 1;
  if (s <= L.s[0]) return [0, 0];
  if (s >= L.s[n - 1]) return [n - 2, 1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L.s[m] <= s) lo = m; else hi = m; }
  const d = L.s[lo + 1] - L.s[lo];
  return [lo, d > 1e-9 ? (s - L.s[lo]) / d : 0];
}
function frameAt(i, t) {
  const j = Math.min(n - 1, i + 1), m = (a) => a[i] + (a[j] - a[i]) * t;
  const nr = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  return { p: [m(L.px), m(L.py), m(L.pz)], T: nr(m(L.tx), m(L.ty), m(L.tz)), N: nr(m(L.nx), m(L.ny), m(L.nz)), B: nr(m(L.bx), m(L.by), m(L.bz)), hw: m(L.hw), k: t < 0.5 ? i : j };
}

function doExport(file) {
  const bin = /\.sbx$|\.bin$/i.test(file);
  const blobs = [];
  let off = 0;
  const arr = (ta, comps = 1) => {
    const dtype = ta instanceof Float32Array ? 'f32' : ta instanceof Uint32Array ? 'u32' : ta instanceof Int32Array ? 'i32' : ta instanceof Uint16Array ? 'u16' : ta instanceof Uint8Array ? 'u8' : ta instanceof Int8Array ? 'i8' : null;
    if (!dtype) throw new Error('Typ?');
    const buf = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength);
    if (!bin) return { dtype, n: ta.length / comps, comps, b64: buf.toString('base64') };
    const pad = (8 - (off % 8)) % 8; if (pad) { blobs.push(Buffer.alloc(pad)); off += pad; }
    const d = { dtype, n: ta.length / comps, comps, off, bytes: buf.length };
    blobs.push(buf); off += buf.length;
    return d;
  };
  const F32 = (a) => Float32Array.from(a), U32 = (a) => Uint32Array.from(a);

  // (a) Fahrbahn: flach/steil, je Eckpunkt v7 = x,y,z,lat,s,hw,flag (F&F-Straßenformat; lat links positiv, flag 0 = neutral),
  //     dazu Normale, klassik-Markierungstyp (aRoad.y/100), Abstand zur Markierung md, Belag, Stück
  const grp = () => ({ v7: [], nrm: [], mark: [], md: [], belag: [], stueck: [], idx: [], nv: 0 });
  const G = [grp(), grp()];
  for (const { b, S, piece } of RV.res) {
    const nv = b.pos.length / 3, map = [new Int32Array(nv).fill(-1), new Int32Array(nv).fill(-1)], I = b.idx;
    for (let t = 0; t < I.length; t += 3) {
      const g = triClass(b.pos, I[t], I[t + 1], I[t + 2]), Gg = G[g];
      for (let q = 0; q < 3; q++) {
        const v = I[t + q];
        if (map[g][v] < 0) {
          map[g][v] = Gg.nv++;
          const ar = b.road, typ = Math.floor(ar[v * 4 + 1] / 100 + 0.001), hw = ar[v * 4 + 1] - typ * 100;
          Gg.v7.push(b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2], -ar[v * 4], S[v], hw, 0);
          Gg.nrm.push(b.nrm[v * 3], b.nrm[v * 3 + 1], b.nrm[v * 3 + 2]);
          Gg.mark.push(typ); Gg.md.push(ar[v * 4 + 3]); Gg.belag.push(BELAG[b.mat]); Gg.stueck.push(piece[v]);
        }
        Gg.idx.push(map[g][v]);
      }
    }
  }
  const outG = (Gg) => ({ nv: Gg.nv, nt: Gg.idx.length / 3, v7: arr(F32(Gg.v7), 7), nrm: arr(F32(Gg.nrm), 3), mark: arr(Uint8Array.from(Gg.mark)), md: arr(F32(Gg.md)), belag: arr(Uint8Array.from(Gg.belag)), stueck: arr(Int32Array.from(Gg.stueck)), idx: arr(U32(Gg.idx)) });
  const fahrbahnX = {
    steilGrenzeGrad: A.steil, flach: outG(G[0]), steil: outG(G[1]),
    v7: 'x,y,z, lat (m, links positiv = −aRoad.x), s (m Bahnmeter, Projektion auf track.line; −1 = Deko-Stück ohne Fahrlinie), hw (m), flag (0; F&F-Bedeutung frei)',
    markCodes: { 0: 'normal', 1: 'Start/Ziel (md = Abstand zur Linie längs, m)', 2: 'Checkpoint', '+10': 'schmal (Looping-Spur oder hw < 3,2 m)' },
    belagCodes: { 0: 'Asphalt (MAT.ROAD)', 1: 'Schotter (MAT.DIRT)', 2: 'Eis (MAT.ICE)' },
  };
  // (b) Bauwerke je Material (alle Chunks zusammen; teile = Chunk-Bereiche)
  const byMat = new Map();
  for (const b of track.batches) {
    if (ROAD_MATS.has(b.mat)) continue;
    let e = byMat.get(b.mat);
    if (!e) byMat.set(b.mat, e = { pos: [], nrm: [], uv: [], col: [], idx: [], nv: 0, teile: [] });
    const nv = b.pos.length / 3, i0 = e.idx.length;
    for (let i = 0; i < b.pos.length; i++) { e.pos.push(b.pos[i]); e.nrm.push(b.nrm[i]); }
    for (let i = 0; i < b.uv.length; i++) e.uv.push(b.uv[i]);
    if (b.col) for (let i = 0; i < b.col.length; i++) e.col.push(b.col[i]);
    for (let i = 0; i < b.idx.length; i++) e.idx.push(b.idx[i] + e.nv);
    e.teile.push({ chunk: b.chunk, v0: e.nv, nv, i0, ni: b.idx.length });
    e.nv += nv;
  }
  const bauwerke = [...byMat.entries()].sort((p, q) => p[0] - q[0]).map(([mat, e]) => ({
    mat, name: MATN[mat], nv: e.nv, nt: e.idx.length / 3, pos: arr(F32(e.pos), 3), nrm: arr(F32(e.nrm), 3), uv: arr(F32(e.uv), 2),
    ...(e.col.length ? { col: arr(F32(e.col), 3) } : {}), idx: arr(U32(e.idx)), teile: e.teile,
  }));
  // Zusatz: neue Tunnel-Portalfront (track/tunnel.js portalFront, nur Optik)
  const zusatz = {};
  if (tl.length) {
    const pf = portalFront(tl);
    if (pf.idx.length) zusatz.tunnelPortal = { nv: pf.pos.length / 3, pos: arr(F32(pf.pos), 3), nrm: arr(F32(pf.nrm), 3), uv: arr(F32(pf.uv), 2), col: arr(F32(pf.col), 3), idx: arr(U32(pf.idx)) };
  }
  // (c) Gelände: Grafik-Raster (wie gfx/world.js:117), Physik-Raster, feine Blöcke, Wasser, Fernring, Portal-Netz
  const waters = T.waters.map((w) => {
    const c = [[w.f0, w.r0], [w.f1, w.r0], [w.f1, w.r1], [w.f0, w.r1]].map(([f, r]) => [w.E[0] + w.F[0] * f + w.R[0] * r, w.E[2] + w.F[2] * f + w.R[2] * r]);
    return { y: w.y, ecken_xz: c, ...(w.river ? { fluss: 1 } : {}) };
  });
  const ringSt = T.ext / Math.round(T.ext / (40 * WORLD_SCALE)), ringE = ringSt * Math.round(1400 * WORLD_SCALE / ringSt), nr = Math.round(2 * ringE / ringSt) + 1;
  const lift = farLift(themeId, layout.seed || (layout.meta && layout.meta.seed) || 1, T.ext);
  const fern = new Float32Array(nr * nr);
  for (let j = 0; j < nr; j++) for (let i = 0; i < nr; i++) {
    const x = -ringE + i * ringSt, z = -ringE + j * ringSt;
    fern[j * nr + i] = Math.abs(x) < T.ext - 1 && Math.abs(z) < T.ext - 1 ? T.height(x, z) - 2 : lift ? lift(x, z, T.heightFn(x, z)) : T.heightFn(x, z);
  }
  const gel = {
    art: gelaende.art, ext: T.ext, step: T.step, nx: T.nx, nb: T.nb, TB: 4,
    hoehe: arr(Float32Array.from(HH)), hoehePhysik: arr(Float32Array.from(T.H)), fein: T.fine ? arr(Uint8Array.from(T.fine)) : null,
    hinweis: 'Punkt (i,j) bei x = −ext + i·step, z = −ext + j·step; Zeile j·nx + i. Grafik: feine Blöcke alle Punkte, grobe Blöcke (TB×TB Zellen) nur Ecken; Dreiecksteilung a,c,b / b,c,d (world.js:137)',
    wasser: waters, fern: { step: ringSt, E: ringE, n: nr, hoehe: arr(fern), hinweis: 'innerhalb ±ext = Nahraster (Höhe − 2 m), außerhalb farLift(Thema)' },
  };
  if (tl.length) {
    const pg = portalGelaende(T, tl, HH);
    if (pg.n) gel.portalNetz = { skipZellen: arr(Uint32Array.from(pg.skip)), nv: pg.n, pos: arr(F32(pg.pos), 3), uv: arr(F32(pg.uv), 2), idx: arr(U32(pg.idx)) };
  }
  // (d) Platzierungen
  const H = (x, z) => T.height(x, z);
  const cols = (list) => {
    const m = list.length, X = new Float32Array(m), Y = new Float32Array(m), Z = new Float32Array(m), Rt = new Float32Array(m), Sc = new Float32Array(m), V = new Int32Array(m);
    list.forEach((it, k) => { X[k] = it.x; Z[k] = it.z; Y[k] = it.y ?? H(it.x, it.z); Rt[k] = it.rot || 0; Sc[k] = it.s ?? 1; V[k] = it.v | 0; });
    const o = { n: m, x: arr(X), y: arr(Y), z: arr(Z), rot: arr(Rt), s: arr(Sc), v: arr(V) };
    const extra = list.map((it) => { const e = {}; for (const [k2, v2] of Object.entries(it)) if (!['x', 'y', 'z', 'rot', 's', 'v'].includes(k2)) e[k2] = v2; return e; });
    if (extra.some((e) => Object.keys(e).length)) o.extra = roundDeep(extra);
    return o;
  };
  const deko = plan ? {
    thema: themeId, stufe: A.stufe,
    inst: Object.fromEntries(Object.entries(plan.inst).map(([k, v]) => [k, cols(v)])),
    baender: roundDeep({ strips: plan.strips, rails: plan.rails, reifenspuren: plan.marks, zaeune: plan.fences || [] }),
    kulisse: roundDeep({ portal: plan.portal || null, sky: plan.sky || null, sea: plan.sea ? { boats: plan.sea.boats, coast: plan.sea.coast } : null, hwy: plan.hwy || null, fans: plan.fans || [], catchFences: plan.catchFences || [], banden: plan.banden || [], startGrid: plan.startGrid || [], boxenmauer: plan.boxenmauer || [], events: plan.events || [], konfetti: plan.konfetti || null, ampel: plan.ampel || null }),
    hinweis: 'Ergebnis von track/deco.js planDeco (x/z Welt, rot um +y, lokal +z zeigt zur Straße; y hier = terrain.height, die Grafik setzt auf die gezeichnete Fläche)',
  } : null;
  const platz = {
    baeume: cols(track.trees),
    deko,
    tore: roundDeep(track.decals),
    spruenge: roundDeep(track.jumps.map((j) => ({ piece: j.piece, obstacle: j.obstacle || null, lipIdx: j.lipIdx, landIdx: j.landIdx, endIdx: j.endIdx ?? null, sLip: L.s[j.lipIdx], sLand: L.s[j.landIdx], lipY: j.lipY ?? null, lipDeg: j.lipDeg ?? null, landLen: j.landLen ?? null, E: j.E, F: j.F, R: j.R, base: j.base, lipF: j.lipF, landF: j.landF }))),
    buckel: roundDeep(track.humps || []), hindernisse: roundDeep((track.obstacles || []).map((o) => ({ ...o }))), warnflaechen: roundDeep(track.marks || []),
    formen: roundDeep(track.shapes), tunnel: roundDeep(tl.map((R) => ({ art: R.art, i0: R.i0, i1: R.i1, A: R.A, D: R.D, B: R.B, len: R.len, tw: R.tw, H: R.H, wall: R.wall, faceIn: R.faceIn, faceOut: R.faceOut }))),
    hinweis: 'Sprunghindernisse (Schiffe, Busse …) sind als MAT.PAINT-Dreiecke in bauwerke enthalten; spruenge[].obstacle nennt die Variante',
  };
  // (e) Fahrlinie alle ds m + roh, Checkpoints, Start, Startaufstellung
  const kind = karteArten(track);
  const typen = [...new Set(layout.pieces.map((p) => p.type))], typIdx = new Map(typen.map((t, k) => [t, k]));
  const ns = Math.floor(L.total / A.ds + 1e-6) + 1, extraEnd = L.total - (ns - 1) * A.ds > 1e-3;
  const m = ns + (extraEnd ? 1 : 0);
  const Ls = new Float32Array(m), Lp = new Float32Array(m * 3), Lt = new Float32Array(m * 3), Ln = new Float32Array(m * 3), Lb = new Float32Array(m * 3), Lhw = new Float32Array(m), Lk = new Uint8Array(m), Lf = new Uint8Array(m), Lpc = new Int32Array(m), Lty = new Uint8Array(m), Lid = new Float32Array(m);
  for (let k = 0; k < m; k++) {
    const s = k < ns ? k * A.ds : L.total, [i, t] = lerpLine(s), F = frameAt(i, t), q = F.k;
    Ls[k] = s; Lp.set(F.p, k * 3); Lt.set(F.T, k * 3); Ln.set(F.N, k * 3); Lb.set(F.B, k * 3); Lhw[k] = F.hw; Lk[k] = kind[q];
    Lf[k] = (L.air[q] ? 1 : 0) | (L.loop[q] ? 2 : 0) | (L.tube[q] ? 4 : 0) | (L.wave[q] ? 8 : 0);
    Lpc[k] = L.piece[q]; Lty[k] = typIdx.get(layout.pieces[L.piece[q]] ? layout.pieces[L.piece[q]].type : '') ?? 255;
    // Ideallinie: Querversatz zur Mittellinie (ideal.off, rechts positiv → hier links positiv), gleiche Indizes wie track.line (ideal.js:146–153, 198)
    const j = Math.min(n - 1, i + 1);
    Lid[k] = -(ideal.off[i] + (ideal.off[j] - ideal.off[i]) * t);
  }
  const linieX = {
    ds: A.ds, n: m, laenge: L.total, rundkurs: L.closed, s: arr(Ls), pos: arr(Lp, 3), tan: arr(Lt, 3), oben: arr(Ln, 3), rechts: arr(Lb, 3), hw: arr(Lhw),
    art: arr(Lk), artCodes: { 0: 'Straße', 1: 'Looping/Korkenzieher', 2: 'Röhre/Tunnel', 3: 'Luft (Sprung)' }, flags: arr(Lf), flagBits: { 1: 'air', 2: 'loop', 4: 'tube', 8: 'wave' },
    stueck: arr(Lpc), typ: arr(Lty), typen, idealLat: arr(Lid),
  };
  const fl = new Uint8Array(n); for (let i = 0; i < n; i++) fl[i] = (L.air[i] ? 1 : 0) | (L.loop[i] ? 2 : 0) | (L.tube[i] ? 4 : 0) | (L.wave[i] ? 8 : 0);
  const inter = (a, b, c) => { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { o[i * 3] = a[i]; o[i * 3 + 1] = b[i]; o[i * 3 + 2] = c[i]; } return o; };
  const linieRoh = { n, s: arr(Float32Array.from(L.s)), pos: arr(inter(L.px, L.py, L.pz), 3), tan: arr(inter(L.tx, L.ty, L.tz), 3), oben: arr(inter(L.nx, L.ny, L.nz), 3), rechts: arr(inter(L.bx, L.by, L.bz), 3), hw: arr(Float32Array.from(L.hw)), lo: arr(Float32Array.from(L.lo)), hi: arr(Float32Array.from(L.hi)), flags: arr(fl), stueck: arr(Uint16Array.from(L.piece)), grip: arr(Float32Array.from(L.grip)) };
  const punkt = (idx) => { const F = frameAt(idx, 0); return roundDeep({ idx, s: L.s[idx], pos: F.p, tan: F.T, oben: F.N, rechts: F.B, hw: F.hw }, 4); };
  const raster = startRaster(L, track.start.idx, 6).map((p) => roundDeep({ platz: p.slot, reihe: p.reihe, spalte: p.spalte, s: L.s[p.idx] + (L.s[Math.min(n - 1, p.idx + 1)] - L.s[p.idx]) * p.frac, lat: -p.lat, pos: [p.px, p.py, p.pz], tan: [p.tx, p.ty, p.tz], oben: [p.nx, p.ny, p.nz] }, 4));
  const header = {
    format: 'stuntbahn-klassik-strecke', version: 1, erzeugt: new Date().toISOString(), werkzeug: 'ff/proto/B2/dump.mjs',
    quelle: { key: layout.meta && layout.meta.key, name: layout.meta && layout.meta.name, art, seed: layout.seed ?? null, diff: layout.diff ?? null, gv: layout.meta && layout.meta.gv, variante: layout.meta && layout.meta.variant, verify: verifyInfo },
    einheiten: 'Meter, Radiant', achsen: 'rechtshändig, y oben, x Ost, z Süd (wie three.js; F&F ebenso y oben, rechtshändig)', lat: 'links positiv (F&F-Konvention); klassik intern rechts positiv (B = T × N)',
    endian: 'little', welt: { TILE, GRID, WORLD_SCALE, STUNT_SCALE: track.stuntScale, ROAD_HW, LEVEL_H: layout.levelH ?? LEVEL_H, WORLD_HALF },
    fahrbahn: fahrbahnX, bauwerke, zusatz, gelaende: gel, platzierungen: platz, linie: linieX, linieRoh,
    checkpoints: track.checkpoints.map((c) => punkt(c.idx)), start: punkt(track.start.idx), startaufstellung: raster,
  };
  let bytes;
  if (!bin) { const s = JSON.stringify(header); fs.writeFileSync(file, s); bytes = Buffer.byteLength(s); }
  else {
    const h = Buffer.from(JSON.stringify(header), 'utf8'), pre = Buffer.alloc(8);
    pre.write('SBX1', 0, 'ascii'); pre.writeUInt32LE(h.length, 4);
    const pad = Buffer.alloc((8 - ((8 + h.length) % 8)) % 8, 0x20);
    const fd = fs.openSync(file, 'w'); fs.writeSync(fd, pre); fs.writeSync(fd, h); fs.writeSync(fd, pad);
    for (const b of blobs) fs.writeSync(fd, b);
    fs.closeSync(fd); bytes = fs.statSync(file).size;
  }
  return { datei: file, format: bin ? 'sbx' : 'json+base64', bytes, mb: r1(bytes / 1048576), fahrbahn_flach: { nv: G[0].nv, nt: G[0].idx.length / 3 }, fahrbahn_steil: { nv: G[1].nv, nt: G[1].idx.length / 3 }, bauwerke_mats: bauwerke.length, linie_punkte: m, pruefung: pruefeExport(file) };
}

// Export zurücklesen und Grundregeln prüfen (Längen, Indizes < nv, s im Bereich, Wicklung der flachen Fahrbahn nach oben)
function pruefeExport(file) {
  const buf = fs.readFileSync(file);
  let H, base = 0;
  if (buf.slice(0, 4).toString('ascii') === 'SBX1') { const hl = buf.readUInt32LE(4); H = JSON.parse(buf.slice(8, 8 + hl).toString('utf8')); base = 8 + hl; base += (8 - (base % 8)) % 8; }
  else H = JSON.parse(buf.toString('utf8'));
  const C = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array };
  const dec = (d) => {
    if (!d) return null;
    if (d.b64 != null) { const b = Buffer.from(d.b64, 'base64'); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); return new C[d.dtype](ab); }
    const ab = buf.buffer.slice(buf.byteOffset + base + d.off, buf.byteOffset + base + d.off + d.bytes); return new C[d.dtype](ab);
  };
  const fehler = [];
  let felder = 0;
  const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.dtype && o.comps) { felder++; const a = dec(o); if (a.length !== o.n * o.comps) fehler.push('Länge ' + o.dtype); return; } for (const v of Object.values(o)) walk(v); };
  walk(H);
  const chkIdx = (g, nv) => { const I = dec(g.idx); for (const i of I) if (i >= nv) { fehler.push('Index ≥ nv'); break; } return I; };
  const info = {};
  for (const k of ['flach', 'steil']) {
    const g = H.fahrbahn[k]; if (!g.nv) continue;
    const I = chkIdx(g, g.nv), v = dec(g.v7);
    let sBad = 0, down = 0, span = 0;
    for (let i = 0; i < g.nv; i++) { const s = v[i * 7 + 4]; if (!(s === -1 || (s >= -0.01 && s <= H.linie.laenge + 0.01))) sBad++; }
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 7, b = I[t + 1] * 7, c = I[t + 2] * 7;
      if (v[a + 4] >= 0 && v[b + 4] >= 0 && v[c + 4] >= 0) span = Math.max(span, Math.max(v[a + 4], v[b + 4], v[c + 4]) - Math.min(v[a + 4], v[b + 4], v[c + 4]));
      if (k === 'flach') { const ux = v[b] - v[a], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wz = v[c + 2] - v[a + 2]; if (uz * wx - ux * wz < -1e-6) down++; }
    }
    info[k] = { s_spanne_max_m: Math.round(span * 1000) / 1000 };
    if (sBad) fehler.push(k + ': s außerhalb ' + sBad);
    if (down) fehler.push(k + ': Dreiecke mit Normale nach unten ' + down);
  }
  for (const b of H.bauwerke) chkIdx(b, b.nv);
  return { ok: !fehler.length, felder, fehler, info };
}

// ---------------- Ausgabe ----------------
const mem2 = process.memoryUsage();
const out = {
  strecke: { key: layout.meta && layout.meta.key, name: layout.meta && layout.meta.name, art, seed: layout.seed ?? null, diff: layout.diff ?? null, gv: layout.meta ? layout.meta.gv ?? (art === 'flat' || art === 'gel' || art === '3d' ? 1 : null) : null, variante: layout.meta ? layout.meta.variant ?? 0 : 0, pflicht: layout.meta && layout.meta.pflicht ? { soll: layout.meta.pflicht.soll, fehlt: layout.meta.pflicht.fehlt } : undefined, verify: verifyInfo, thema_deko: plan ? themeId : null },
  zeiten_ms: { import: tImport, generator: tGenerator, verify: tVerify || undefined, bau_buildTrack: tBau, kollisionswelt: tKoll, ideallinie: tIdeal, tempoprofil: tProf, prepare_summe: tBau + tKoll + tIdeal + tProf, deko_plan: tDeko, fahrbahn_eckpunkte: tRoadVert, export: tExport || undefined, gesamt: ms(T_ALL) },
  speicher_MB: { rss_nach_bau: Math.round(mem1.rss / 1048576), rss_ende: Math.round(mem2.rss / 1048576), heap_ende: Math.round(mem2.heapUsed / 1048576), rss_max: Math.round(process.resourceUsage().maxRSS / 1024) },
  linie, elemente,
  bbox: {
    linie: { x: minmax(L.px).map(r1), y: minmax(L.py).map(r1), z: minmax(L.pz).map(r1) },
    geometrie: { x: [r1(gx0), r1(gx1)], y: [r1(gy0), r1(gy1)], z: [r1(gz0), r1(gz1)] },
    kollision: roundDeep(track.bounds, 1), gelaende_ext_m: T.ext,
  },
  geometrie: { chunks, je_mat: roundDeep(jeMat), summe },
  fahrbahn, kollision, gelaende, platzierungen: pl, kreuzungen: kreuz,
  ...(exportInfo ? { export: exportInfo } : {}),
};
const txt = JSON.stringify(out, null, 1);
if (A.stats) fs.writeFileSync(A.stats, txt);
console.log(txt);
