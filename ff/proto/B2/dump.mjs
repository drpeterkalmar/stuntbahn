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
const { fahrbahnEcken, triNy, streckeExport } = await import(new URL('src/ff/ffexport.js', ROOT).href);   // S3: Export als gemeinsames Modul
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
// Fahrbahn-Eckpunkte (s, lat, Stück): gemeinsames Modul src/ff/ffexport.js (S3)
const tRV = performance.now();
const RV = fahrbahnEcken(track, layout);
const tRoadVert = ms(tRV);

// Flach/steil je Dreieck (Flächennormale aus der Wicklung = befahrene Seite, build.js:486)
const cosLim = Math.cos(A.steil * Math.PI / 180);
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
  // S3: Kopf aus dem gemeinsamen Modul src/ff/ffexport.js (dieselbe Rechnung wie im Browser-Worker)
  const header = streckeExport(track, layout, { arr, ds: A.ds, steil: A.steil, stufe: A.stufe, RV, tl, ideal, plan, themeId, art, verify: verifyInfo, erzeugt: new Date().toISOString() });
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
  return { datei: file, format: bin ? 'sbx' : 'json+base64', bytes, mb: r1(bytes / 1048576), fahrbahn_flach: { nv: header.fahrbahn.flach.nv, nt: header.fahrbahn.flach.nt }, fahrbahn_steil: { nv: header.fahrbahn.steil.nv, nt: header.fahrbahn.steil.nt }, bauwerke_mats: header.bauwerke.length, linie_punkte: header.linie.n, pruefung: pruefeExport(file) };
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
