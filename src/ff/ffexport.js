// Stuntbahn klassik -> neutrales Streckenformat (ff/notes/B2_klassik_streckendaten.md Abschnitt 4), Etappe S3.
// Reines ES-Modul ohne DOM- und Node-Aufrufe: läuft in Node (ff/proto/B2/dump.mjs schreibt daraus *.json/*.sbx) und im
// Browser-Worker (src/ff/ffweltworker.js: Welt für den F&F-Zeichner zur Laufzeit). Herausgelöst aus dump.mjs (Stand 02b7d42),
// Rechnung unverändert; Zahlenfelder gehen durch den Kodierer o.arr(typedArray, comps) – Standard: das Typed Array selbst.
// Eingabe: track = buildTrack(layout, { tagCol: true }) (Stück je Kollisionsdreieck, sonst wie im Spiel), layout.
// src/track, src/game werden nur importiert.
import { MAT, ROAD_MATS, TILE, GRID, ROAD_HW, LEVEL_H, WORLD_SCALE, WORLD_HALF, DIRS, tileX, tileZ } from '../track/defs.js';
import { PIECES } from '../track/pieces.js';
import { farLift } from '../track/themes.js';
import { tunnelLaeufe, portalFront, portalGelaende } from '../track/tunnel.js';
import { karteArten } from '../track/kartegeo.js';
import { startRaster } from '../game/rennfeld.js';

const MATN = Object.fromEntries(Object.entries(MAT).map(([k, v]) => [v, k]));
const BELAG = { [MAT.ROAD]: 0, [MAT.DIRT]: 1, [MAT.ICE]: 2 };
const r3 = (x) => Math.round(x * 1000) / 1000, r1 = (x) => Math.round(x * 10) / 10;
const roundDeep = (o, d = 3) => { const k = 10 ** d; return JSON.parse(JSON.stringify(o, (key, v) => (typeof v === 'number' ? (Number.isFinite(v) ? Math.round(v * k) / k : null) : ArrayBuffer.isView(v) ? Array.from(v, (x) => Math.round(x * k) / k) : v instanceof Set ? [...v] : v))); };

/** Fahrbahn-Eckpunkte: s (global), lat, hw, Typ; Stück über bitgleiche Kollisionsdreiecke (braucht track.col.piece = tagCol).
 *  -> { res: [{ b, S, piece, latL }], stats } */
export function fahrbahnEcken(track, layout) {
  const L = track.line, n = L.n;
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

/** Flächen-ny eines Dreiecks (Wicklung = befahrene Seite, build.js:486); entartet -> 1 (flach) */
export function triNy(P, a, b, c) {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
  return l < 1e-12 ? 1 : ny / l;   // entartet → flach
}

/**
 * Exportkopf der Strecke (Format „stuntbahn-klassik-strecke“ v1).
 * @param o { arr(ta, comps) Kodierer der Zahlenfelder (Standard: Typed Array), ds = 2 (Raster der Fahrlinie, m),
 *   steil = 15 (Grenze flach/steil, Grad), stufe = 2 (Deko-Stufe, nur Angabe), RV (fahrbahnEcken schon gerechnet),
 *   tl (tunnelLaeufe), ideal (computeIdeal; ohne: idealLat = 0), plan (planDeco; ohne: deko = null), themeId = 'land'
 *   (Fernring-Anhebung farLift), art, verify, erzeugt, werkzeug }
 */
export function streckeExport(track, layout, o = {}) {
  const L = track.line, n = L.n, T = track.terrain, HH = T.Hr || T.Hv || T.H;
  const A = { ds: o.ds ?? 2, steil: o.steil ?? 15, stufe: o.stufe ?? 2 };
  const RV = o.RV || fahrbahnEcken(track, layout), tl = o.tl || tunnelLaeufe(track), ideal = o.ideal || null, plan = o.plan || null;
  const themeId = o.themeId || 'land', art = o.art ?? null, verifyInfo = o.verify ?? null;
  const cosLim = Math.cos(A.steil * Math.PI / 180);
  const triClass = (P, a, b, c) => (triNy(P, a, b, c) >= cosLim ? 0 : 1);
  const gelaendeArt = T.gel ? 'gelaende (gelaende.js buildGelTerrain)' : T.imported ? 'trk (trkterrain.js buildTrkTerrain)' : 'flach-generiert (build.js buildTerrain)';
  const arr = (ta, comps = 1) => (o.arr ? o.arr(ta, comps) : ta);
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
    art: gelaendeArt, ext: T.ext, step: T.step, nx: T.nx, nb: T.nb, TB: 4,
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
    Lid[k] = ideal ? -(ideal.off[i] + (ideal.off[j] - ideal.off[i]) * t) : 0;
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
    format: 'stuntbahn-klassik-strecke', version: 1, erzeugt: o.erzeugt ?? null, werkzeug: o.werkzeug || 'ff/proto/B2/dump.mjs',
    quelle: { key: layout.meta && layout.meta.key, name: layout.meta && layout.meta.name, art, seed: layout.seed ?? null, diff: layout.diff ?? null, gv: layout.meta && layout.meta.gv, variante: layout.meta && layout.meta.variant, verify: verifyInfo },
    einheiten: 'Meter, Radiant', achsen: 'rechtshändig, y oben, x Ost, z Süd (wie three.js; F&F ebenso y oben, rechtshändig)', lat: 'links positiv (F&F-Konvention); klassik intern rechts positiv (B = T × N)',
    endian: 'little', welt: { TILE, GRID, WORLD_SCALE, STUNT_SCALE: track.stuntScale, ROAD_HW, LEVEL_H: layout.levelH ?? LEVEL_H, WORLD_HALF },
    fahrbahn: fahrbahnX, bauwerke, zusatz, gelaende: gel, platzierungen: platz, linie: linieX, linieRoh,
    checkpoints: track.checkpoints.map((c) => punkt(c.idx)), start: punkt(track.start.idx), startaufstellung: raster,
  };
  return header;
}
