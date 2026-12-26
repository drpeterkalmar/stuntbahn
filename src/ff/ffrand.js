// Streckenrand der neuen Grafik (2.4.0): Banden, Reifenmauern, Tribünen mit Zuschauern, Flutlicht, Rennleitung, Fahnen,
// Bremstafeln, Festwiese. Rein rechnend (Worker und Node), Test: tests/node/test_ffrand.mjs.
// WO etwas steht, entscheidet weiter klassik (track/deco.js planDeco: Abstände zur Fahrbahn, kein Wasser, nicht zu steil,
// nichts ineinander) – hier steht nur, WIE es im F&F-Zeichner aussieht: fertige Modelle aus dessen Baukasten (props) oder
// eigene Dreiecke (Tribüne, Menschen, Reifen, Fahnen, Tafeln – die hat der Baukasten nicht oder nur sehr schwer).
// Zweite Sicherung: Jeder Fußabdruck wird gegen die Fahrlinie geprüft (frei), Zweifelhaftes entfällt.
// Achsen wie im Plan: rot um +y, lokal +z zeigt zur Straße, lokal +x läuft an der Straße entlang.
const TAU = Math.PI * 2;
const HEMD = [[0.42, 0.06, 0.05], [0.07, 0.13, 0.32], [0.62, 0.6, 0.56], [0.55, 0.36, 0.09], [0.08, 0.2, 0.11], [0.26, 0.09, 0.2], [0.1, 0.25, 0.28], [0.05, 0.05, 0.055], [0.48, 0.2, 0.07], [0.28, 0.37, 0.48], [0.17, 0.17, 0.18], [0.03, 0.04, 0.08], [0.33, 0.28, 0.2], [0.5, 0.49, 0.47]];
const HOSE = [[0.05, 0.08, 0.17], [0.03, 0.03, 0.035], [0.27, 0.22, 0.15], [0.12, 0.13, 0.14], [0.1, 0.15, 0.26], [0.09, 0.07, 0.05]];
const HAUT = [[0.5, 0.34, 0.25], [0.42, 0.27, 0.19], [0.22, 0.13, 0.08], [0.55, 0.39, 0.3]];
const HAAR = [[0.03, 0.02, 0.015], [0.12, 0.06, 0.025], [0.32, 0.2, 0.07], [0.5, 0.05, 0.04], [0.7, 0.68, 0.62]];
const FAHNE = [[0.62, 0.04, 0.035], [0.75, 0.74, 0.7], [0.05, 0.14, 0.45], [0.82, 0.58, 0.04], [0.05, 0.32, 0.14], [0.78, 0.3, 0.04], [0.3, 0.06, 0.32], [0.05, 0.34, 0.4]];
const BETON = [0.42, 0.41, 0.39], STAHL = [0.4, 0.42, 0.45], DACH = [0.66, 0.67, 0.68], SITZ = [[0.05, 0.12, 0.3], [0.32, 0.05, 0.04], [0.07, 0.2, 0.1]];
const M_FARBE = 0, M_STAHL = 4, M_BETON = 11, M_GUMMI = 0;   // Materialien des F&F-Objekt-Shaders

// Banden: erfundene Marken wie in der alten Grafik (gfx/deco.js ADS, gleiche Reihenfolge = gleiches v); [Text, Grund, Schrift] linear
export const MARKEN = [
  ['TOPPER REIFEN', [0.002, 0.005, 0.009], [0.82, 0.502, 0.0]], ['McFOLZ', [0.48, 0.002, 0.019], [0.82, 0.82, 0.82]], ['ZEHENSTROM', [0.82, 0.82, 0.82], [0.001, 0.087, 0.327]], ['LIPPEN-ÖL', [0.002, 0.002, 0.002], [0.82, 0.119, 0.0]],
  ['STUNTBAHN', [0.001, 0.002, 0.004], [0.666, 0.666, 0.666]], ['FINGERMILCH', [0.019, 0.171, 0.023], [0.82, 0.82, 0.82]], ['RADIO KONRAD', [0.005, 0.01, 0.174], [0.82, 0.552, 0.062]], ['1ST SERVE', [0.751, 0.751, 0.718], [0.395, 0.006, 0.006]],
];
// 5×7-Punktschrift, je Zeichen 7 Zeilen (Bit 4 = links)
const SCHRIFT = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 14],
  H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  Ö: [10, 0, 14, 17, 17, 17, 14], c: [0, 0, 14, 16, 16, 16, 14], 1: [4, 12, 4, 4, 4, 4, 14], '-': [0, 0, 0, 14, 0, 0, 0], ' ': [0, 0, 0, 0, 0, 0, 0],
};

/** Schriftzug als Rechtecke [Spalte von, bis, Zeile von, bis]: erst waagrecht, dann gleiche untereinander zusammengefasst */
export function rechtecke(text) {
  const aus = [];
  [...text].forEach((ch, i) => {
    const Z = SCHRIFT[ch] || SCHRIFT[' '], offen = new Map();
    for (let r = 0; r < 7; r++) {
      const da = new Set();
      for (let c = 0; c < 5; c++) {
        if (!(Z[r] & (16 >> c))) continue;
        let e = c; while (e < 4 && Z[r] & (16 >> (e + 1))) e++;
        const k = c * 8 + e; da.add(k);
        if (offen.has(k)) offen.get(k)[3] = r; else { const q = [i * 6 + c, i * 6 + e, r, r]; offen.set(k, q); aus.push(q); }
        c = e;
      }
      for (const k of [...offen.keys()]) if (!da.has(k)) offen.delete(k);
    }
  });
  return aus;
}
const hash = (a, b) => { let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wahl = (T, r) => T[Math.min(T.length - 1, Math.floor(r * T.length))];

/** Grundflächen der Modelle: halbe Breite an der Straße, Tiefe zur Straße hin und nach hinten (m) – für die Sicherung */
export const FUSS = {
  banner: [3, 0.4, 0.4], tyre: [1.15, 0.45, 0.45], stand: [9.5, 0.5, 12.5], hut: [2.6, 2.6, 3.8], leitturm: [3.4, 3.4, 4.9], cam: [2.2, 1.1, 1.1], mast: [2, 1.9, 1.9],
  leinwand: [7.2, 2.8, 2.8], zelt: [2.9, 2.3, 2.3], foodtruck: [1.8, 1.3, 1.7], picnic: [0.9, 0.9, 0.9], flag: [0.2, 0.2, 0.2], board: [0.7, 0.2, 0.2], turbine: [3, 3, 3],
};

/** Bäume halten Abstand: liefert (x, z) → true, wenn dort Streckenrand steht. Vor Tribünen bleibt auch die Sicht zur Bahn frei. */
export function randSperre(deko, luft = 2.2) {
  const R = [], F = new Map(), C = 24, key = (i, j) => i * 4096 + j;
  const ein = (r, x, z) => { for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const k = key(i, j); if (!F.has(k)) F.set(k, []); F.get(k).push(R.length - 1); } };
  if (deko && deko.inst) for (const art of Object.keys(FUSS)) {
    const T = deko.inst[art]; if (!T) continue;
    const [bx, vz, hz] = FUSS[art], sicht = art === 'stand' ? 6 : art === 'leinwand' || art === 'banner' ? 3 : 0;
    for (let k = 0; k < T.n; k++) { R.push([T.x[k], T.z[k], Math.cos(T.rot[k]), Math.sin(T.rot[k]), bx + luft, vz + luft + sicht, hz + luft]); ein(Math.hypot(bx, Math.max(vz + sicht, hz)) + 2 * luft, T.x[k], T.z[k]); }
  }
  for (const f of (deko && deko.kulisse && deko.kulisse.fans) || []) { R.push([f.x, f.z, 1, 0, 1.6, 1.6, 1.6]); ein(2.4, f.x, f.z); }
  return (x, z) => (F.get(key(Math.floor(x / C), Math.floor(z / C))) || []).some((i) => { const [px, pz, c, s, bx, vz, hz] = R[i], dx = x - px, dz = z - pz, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < bx && lz < vz && lz > -hz; });
}

/**
 * @param deko  Export „platzierungen.deko“ (ffexport.js): inst (Spalten x, z, rot, s, v) + kulisse.fans
 * @param w     { hoehe(x, z), frei(x, z, rand) → true, wenn dort keine Fahrbahn ist, prop(x, z, p), tri(P, N, mat, col, jeEcke) }
 * @returns Zählung je Art { gesetzt, entfallen, dreiecke, menschen }
 */
export function baueRand(deko, w) {
  const st = { gesetzt: {}, entfallen: {}, je: {}, dreiecke: 0, menschen: 0, lampen: [] };   // lampen: [x, y, z, Größe] – leuchten abends und nachts (ffmodus.js)
  if (!deko || !deko.inst) return st;
  const leicht = !!w.leicht;   // Handy: gleiche Plätze und gleich viele Zuschauer, aber einfachere Figuren und Reifen
  let O = null;   // aktueller Standort { x, y, z, c, s }
  const an = (x, y, z, rot) => { O = { x, y, z, c: Math.cos(rot), s: Math.sin(rot) }; };
  const welt = (p) => [O.x + p[0] * O.c + p[2] * O.s, O.y + p[1], O.z - p[0] * O.s + p[2] * O.c];
  const dreh = (n) => [n[0] * O.c + n[2] * O.s, n[1], -n[0] * O.s + n[2] * O.c];
  const tri = (a, b, c, n, mat, col) => {   // Umlaufsinn nach der Normale richten (sonst fehlt die Fläche im Bild)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0) { const t = b; b = c; c = t; }
    const N = dreh(n); w.tri([welt(a), welt(b), welt(c)], [N, N, N], mat, [col, col, col], true); st.dreiecke++;
  };
  const quad = (a, b, c, d, n, mat, col) => { tri(a, b, c, n, mat, col); tri(a, c, d, n, mat, col); };
  /** Kasten mit unten/oben verschiedenen Maßen, ohne Boden: Mitte (x, z), Höhe y0…y1 */
  function kasten(x, y0, y1, z, w0, d0, w1, d1, mat, col, deckel = true, dz = 0, seiten = 4) {
    const a = w0 / 2, b = d0 / 2, e = w1 / 2, f = d1 / 2, z1 = z + dz;
    const u = [[x - a, y0, z + b], [x + a, y0, z + b], [x + a, y0, z - b], [x - a, y0, z - b]], o = [[x - e, y1, z1 + f], [x + e, y1, z1 + f], [x + e, y1, z1 - f], [x - e, y1, z1 - f]];
    const nn = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]];
    for (let k = 0; k < 4; k++) { if (k === 2 && seiten < 4) continue; const j = (k + 1) % 4; quad(u[k], u[j], o[j], o[k], nn[k], mat, col); }   // seiten 3 = ohne Rückseite
    if (deckel) quad(o[0], o[1], o[2], o[3], [0, 1, 0], mat, col);
  }
  /** Arm/Bein: vierkantiger Stab von a nach b, Breite w0 → w1 */
  function glied(a, b, w0, w1, col) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dy / l, uy = -dx / l;
    const ring = (p, h) => [[p[0] + ux * h, p[1] + uy * h, p[2] + h], [p[0] + ux * h, p[1] + uy * h, p[2] - h], [p[0] - ux * h, p[1] - uy * h, p[2] - h], [p[0] - ux * h, p[1] - uy * h, p[2] + h]];
    const A = ring(a, w0 / 2), B = ring(b, w1 / 2), nn = [[ux, uy, 0], [0, 0, -1], [-ux, -uy, 0], [0, 0, 1]];
    for (const k of [0, 2, 3]) { const j = (k + 1) % 4; quad(A[k], A[j], B[j], B[k], nn[k], M_FARBE, col); }   // ohne Rückseite
  }
  /** Zuschauer am Zaun (aus der Nähe zu sehen): zwei Beine, Schultern, Hals, Arme mit Ellbogen */
  function steher(k, pose, g) {
    const hemd = wahl(HEMD, hash(k, 1)), hose = wahl(HOSE, hash(k, 2)), haut = wahl(HAUT, hash(k, 3)), haar = wahl(HAAR, hash(k, 4)), br = 0.92 + 0.2 * hash(k, 6), kurz = hash(k, 7) < 0.6;
    for (const s of [-1, 1]) glied([s * 0.12 * g, 0, 0.02 * s], [s * 0.085 * g, 0.86 * g, 0], 0.12 * g, 0.165 * g, hose);
    kasten(0, 0.82 * g, 1.3 * g, 0, 0.33 * br * g, 0.2 * g, 0.42 * br * g, 0.23 * g, M_FARBE, hemd, false, 0, 3);
    kasten(0, 1.3 * g, 1.42 * g, 0, 0.42 * br * g, 0.23 * g, 0.17 * g, 0.14 * g, M_FARBE, hemd, false, 0, 3);
    kasten(0, 1.4 * g, 1.49 * g, 0, 0.1 * g, 0.1 * g, 0.1 * g, 0.1 * g, M_FARBE, haut, false, 0, 3);
    kasten(0, 1.47 * g, 1.6 * g, 0.01, 0.13 * g, 0.16 * g, 0.165 * g, 0.2 * g, M_FARBE, haut, false, 0, 3);
    kasten(0, 1.6 * g, 1.66 * g, 0.005, 0.165 * g, 0.2 * g, 0.18 * g, 0.21 * g, M_FARBE, haar, false);
    kasten(0, 1.66 * g, 1.73 * g, -0.005, 0.18 * g, 0.21 * g, 0.1 * g, 0.12 * g, M_FARBE, haar);
    const S = 0.215 * br * g, arm = (s, el, ha) => { glied([s * S, 1.33 * g, 0], el, 0.105 * g, 0.085 * g, hemd); glied(el, ha, 0.08 * g, 0.065 * g, kurz ? haut : hemd); };
    const hoch = (s) => arm(s, [s * (S + 0.2 * g), 1.47 * g, 0.04], [s * (S + (0.05 + 0.2 * hash(k, 8 + s)) * g), 1.76 * g, 0.08]);
    const still = (s) => (hash(k, 9) < 0.35 ? arm(s, [s * (S + 0.05 * g), 1.06 * g, 0.03], [s * 0.08 * g, 1.12 * g, 0.24]) : arm(s, [s * (S + 0.06 * g), 1.06 * g, 0], [s * (S + 0.05 * g), 0.82 * g, 0.06]));
    (pose === 1 || pose === 3 ? hoch : still)(-1); (pose === 1 || pose === 2 ? hoch : still)(1);
    if (pose === 3) {   // kleine Handfahne
      const px = -(S + 0.15 * g), py = 1.6 * g, f = wahl(FAHNE, hash(k, 5));
      kasten(px, py, py + 0.95, 0.1, 0.03, 0.03, 0.03, 0.03, M_STAHL, STAHL, false);
      for (const n of [1, -1]) quad([px, py + 0.45, 0.1], [px + 0.7, py + 0.38, 0.16], [px + 0.7, py + 0.85, 0.16], [px, py + 0.93, 0.1], [0, 0, n], M_FARBE, f);
    }
    st.menschen++;
  }
  /** Mensch auf der Tribüne (einfach), Füße (oder Sitzfläche) bei y; pose 0 steht, 1 Arme hoch, 2 ein Arm hoch, 3 mit Fahne, 9 sitzt */
  function mensch(x, y, z, k, pose, g = 1) {
    const hemd = wahl(HEMD, hash(k, 1)), hose = wahl(HOSE, hash(k, 2)), haut = wahl(HAUT, hash(k, 3)), haar = wahl(HAAR, hash(k, 4));
    const sitzt = pose === 9, b = (sitzt ? 0.02 : 0.82) * g;
    // Rückseiten entfallen (Rückwand dahinter), das spart ein Viertel der Dreiecke
    if (leicht) {   // Hose vorne/oben, Rumpf, Kopf, Haar nur oben: 18 statt 30 Dreiecke
      const a = 0.17 * g, v0 = z + (sitzt ? 0.42 : 0.1) * g, y1 = y + (sitzt ? 0.15 * g : b);
      if (sitzt) { quad([x - a, y - 0.02, v0], [x + a, y - 0.02, v0], [x + a, y1, v0], [x - a, y1, v0], [0, 0, 1], M_FARBE, hose); quad([x - a, y1, v0], [x + a, y1, v0], [x + a, y1, z], [x - a, y1, z], [0, 1, 0], M_FARBE, hose); }
      else kasten(x, y, y1, z, 0.28 * g, 0.2 * g, 0.34 * g, 0.22 * g, M_FARBE, hose, false, 0, 3);
    } else if (sitzt) kasten(x, y - 0.02, y + 0.15 * g, z + 0.2 * g, 0.36 * g, 0.46 * g, 0.34 * g, 0.44 * g, M_FARBE, hose, true, 0, 3);
    else kasten(x, y, y + b, z, 0.28 * g, 0.2 * g, 0.34 * g, 0.22 * g, M_FARBE, hose, false, 0, 3);
    kasten(x, y + b, y + b + 0.58 * g, z, 0.32 * g, 0.21 * g, 0.46 * g, 0.24 * g, M_FARBE, hemd, !leicht, 0, 3);
    const h0 = y + b + 0.62 * g;
    kasten(x, h0, h0 + 0.17 * g, z, 0.16 * g, 0.18 * g, 0.19 * g, 0.21 * g, M_FARBE, haut, false, 0, 3);
    if (leicht) quad([x - 0.1 * g, h0 + 0.15 * g, z + 0.115 * g], [x + 0.1 * g, h0 + 0.15 * g, z + 0.115 * g], [x + 0.09 * g, h0 + 0.25 * g, z - 0.1 * g], [x - 0.09 * g, h0 + 0.25 * g, z - 0.1 * g], [0, 0.9, 0.43], M_FARBE, haar);
    else kasten(x, h0 + 0.17 * g, h0 + 0.26 * g, z - 0.01, 0.2 * g, 0.22 * g, 0.15 * g, 0.16 * g, M_FARBE, haar, true, 0, 3);
    const ym = y + b + 0.5 * g, arm = (sx) => kasten(x + sx * 0.25 * g, ym, ym + 0.58 * g, z + 0.02, 0.1 * g, 0.1 * g, 0.08 * g, 0.08 * g, M_FARBE, haut, false, 0.08, 3);
    if (pose === 1 || pose === 3) arm(-1);
    if (pose === 1 || pose === 2) arm(1);
    if (pose === 3) {   // kleine Handfahne
      const px = x - 0.25 * g, py = ym + 0.5, f = wahl(FAHNE, hash(k, 5));
      kasten(px, py, py + 0.95, z + 0.1, 0.03, 0.03, 0.03, 0.03, M_STAHL, STAHL, false);
      for (const n of [1, -1]) quad([px, py + 0.45, z + 0.1], [px + 0.7, py + 0.38, z + 0.16], [px + 0.7, py + 0.85, z + 0.16], [px, py + 0.93, z + 0.1], [0, 0, n], M_FARBE, f);
    }
    st.menschen++;
  }
  function tribuene(k0) {
    const L = 18, N = 7, D = 1.5, H = 0.75, hk = (k) => 1.2 + k * H, sitz = SITZ[k0 % SITZ.length], hint = -0.25 - N * D;
    for (let k = 0; k < N; k++) {
      const v = -0.25 - k * D, h = hk(k), u = k ? hk(k - 1) : -1.5;
      quad([-L / 2, u, v], [L / 2, u, v], [L / 2, h, v], [-L / 2, h, v], [0, 0, 1], M_BETON, BETON);
      quad([-L / 2, h, v], [L / 2, h, v], [L / 2, h, v - D], [-L / 2, h, v - D], [0, 1, 0], M_BETON, BETON);
      for (const s of [-1, 1]) quad([s * L / 2, -1.5, v], [s * L / 2, -1.5, v - D], [s * L / 2, h, v - D], [s * L / 2, h, v], [s, 0, 0], M_BETON, BETON);
      kasten(0, h, h + 0.4, v - 0.95, L - 0.4, 0.42, L - 0.4, 0.42, M_FARBE, sitz);
      for (let i = 0; i < 28; i++) {
        const id = k0 * 977 + k * 31 + i, r = hash(id, 11);
        if (r > 0.84) continue;
        const x = (i - 13.5) * 0.61 + (hash(id, 12) - 0.5) * 0.14;
        if (r < 0.62) mensch(x, h + 0.4, v - 0.95, id, 9, 0.96 + 0.1 * hash(id, 13)); else mensch(x, h, v - 0.5, id, r < 0.7 ? 1 : r < 0.76 ? 2 : r < 0.78 ? 3 : 0, 0.94 + 0.12 * hash(id, 13));
      }
    }
    const ho = hk(N - 1) + 4;
    kasten(0, -1.5, ho, hint - 0.15, L, 0.3, L, 0.3, M_BETON, BETON);
    kasten(0, ho, ho + 0.22, (hint - 1) / 2 + 0.6, L + 1, N * D + 2.6, L + 1, N * D + 2.6, M_FARBE, DACH);
    quad([-L / 2 - 0.5, ho, 1.2], [-L / 2 - 0.5, ho, hint - 0.6], [L / 2 + 0.5, ho, hint - 0.6], [L / 2 + 0.5, ho, 1.2], [0, -1, 0], M_FARBE, DACH);
    for (const x of [-L / 2 + 0.3, 0, L / 2 - 0.3]) kasten(x, -1, ho, 0, 0.24, 0.24, 0.2, 0.2, M_STAHL, STAHL, false);
    kasten(0, -1, 1.05, 0.25, L, 0.16, L, 0.16, M_FARBE, wahl(FAHNE, hash(k0, 21)));
    for (const x of [-6, 0, 6]) {   // Leuchten unter der Dachkante
      kasten(x, ho - 0.16, ho, 0.7, 1.4, 0.3, 1.4, 0.3, M_FARBE, [0.8, 0.79, 0.74]);
      st.lampen.push([...welt([x, ho - 0.24, 0.7]), 0.7]);
    }
  }
  function reifen(k0) {   // 3 Stapel je 2,1 m, vier Reifen hoch; Stapel abwechselnd schwarz, rot, weiß lackiert
    const S = leicht ? 5 : 6, hr = 0.215, hinten = -0.75;
    for (let q = -1; q <= 1; q++) {
      const art = (((k0 * 3 + q) % 4) + 4) % 4, lack = art === 1 ? [0.5, 0.035, 0.03] : art === 3 ? [0.62, 0.62, 0.59] : null;
      for (let t = 0; t < 4; t++) {
        const h = k0 * 12 + (q + 1) * 4 + t, x = q * 0.72 + (hash(h, 31) - 0.5) * 0.07, z = (hash(h, 41) - 0.5) * 0.08, y0 = t * hr, g = 0.012 + 0.012 * hash(h, 51), d = 0.85 + 0.3 * hash(h, 52), col = lack ? lack.map((c) => c * d) : [g, g, g * 1.06];
        const pt = (i, r, y) => { const a = ((i + hash(h, 61)) / S) * TAU; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; };
        for (let i = 0; i < S; i++) {
          const m = ((i + 0.5 + hash(h, 61)) / S) * TAU, c = Math.cos(m), n = Math.sin(m);
          const verdeckt = n < 0 && ((q > -1 && c < -0.25) || (q < 1 && c > 0.25));   // hinten zum Nachbarstapel: von der Straße aus nie zu sehen
          if (n > hinten && !verdeckt) quad(pt(i, 0.35, y0 + 0.03), pt(i + 1, 0.35, y0 + 0.03), pt(i + 1, 0.3, y0 + hr), pt(i, 0.3, y0 + hr), [c * 0.9, 0.44, n * 0.9], M_GUMMI, col);   // von der Straße abgewandt: entfällt
          if (t < 3 || i < 1 || i > S - 2) continue;   // oberster Reifen: Deckel und dunkles Loch als Fächer
          tri(pt(0, 0.3, y0 + hr), pt(i, 0.3, y0 + hr), pt(i + 1, 0.3, y0 + hr), [0, 1, 0], M_GUMMI, col);
          tri(pt(0, 0.17, y0 + hr + 0.006), pt(i, 0.17, y0 + hr + 0.006), pt(i + 1, 0.17, y0 + hr + 0.006), [0, 1, 0], M_GUMMI, [0.004, 0.004, 0.004]);
        }
      }
    }
  }
  function fahne(v, k) {
    const f = FAHNE[((v % 8) + 8) % 8], f2 = FAHNE[(((v + 3) % 8) + 8) % 8], h = 6.6, N = 5, B = 2.1;
    kasten(0, -0.4, h, 0, 0.1, 0.1, 0.06, 0.06, M_STAHL, [0.6, 0.61, 0.62]);
    const ph = hash(k, 61) * TAU, pt = (i, y) => [0.04 + (i / N) * B, y - 0.12 * (i / N) ** 2, 0.16 * Math.sin(ph + i * 1.5) * (i / N)];
    for (let i = 0; i < N; i++) for (const n of [1, -1]) {
      quad(pt(i, h - 1.35), pt(i + 1, h - 1.35), pt(i + 1, h - 0.7), pt(i, h - 0.7), [0.3 * Math.cos(ph + i * 1.5), 0, n], M_FARBE, f);
      quad(pt(i, h - 0.7), pt(i + 1, h - 0.7), pt(i + 1, h - 0.05), pt(i, h - 0.05), [0.3 * Math.cos(ph + i * 1.5), 0, n], M_FARBE, f2);
    }
  }
  function bremstafel(v) {   // 150/100/50 m: drei, zwei, ein roter Schrägbalken
    const n = Math.max(1, 3 - (v | 0)), rot = [0.6, 0.03, 0.025], y0 = 0.85, y1 = 1.95;
    for (const x of [-0.45, 0.45]) kasten(x, -0.3, y0 + 0.2, -0.05, 0.07, 0.07, 0.07, 0.07, M_STAHL, STAHL, false);
    kasten(0, y0, y1, 0, 1.3, 0.06, 1.3, 0.06, M_FARBE, [0.75, 0.75, 0.72]);
    for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * 0.38; quad([x - 0.22, y0 + 0.1, 0.036], [x - 0.04, y0 + 0.1, 0.036], [x + 0.22, y1 - 0.1, 0.036], [x + 0.04, y1 - 0.1, 0.036], [0, 0, 1], M_FARBE, rot); }
  }
  /** Werbetafel vor dem Fangzaun der Bande: Fläche + Schrift aus Rechtecken (zusammenhängende Punkte einer Zeile = 1 Rechteck) */
  function werbung(v) {
    const [text, grund, schrift] = MARKEN[((v % 8) + 8) % 8], B = 2.72, y0 = 1.02, y1 = 1.8, z = 0.075;
    quad([-B, y0, z], [B, y0, z], [B, y1, z], [-B, y1, z], [0, 0, 1], M_FARBE, grund);
    const n = text.length * 6 - 1, p = Math.min(0.078, (2 * B - 0.4) / n), x0 = -n * p / 2, yo = (y0 + y1) / 2 + 3.5 * p;
    for (const [c, e, r, f] of rechtecke(text)) {
      const a = x0 + c * p, b = x0 + (e + 1) * p, o = yo - r * p, u = yo - (f + 1) * p;
      quad([a, u, z + 0.012], [b, u, z + 0.012], [b, o, z + 0.012], [a, o, z + 0.012], [0, 0, 1], M_FARBE, schrift);
    }
  }
  const prop = (model, args, o = {}) => (it, k) => w.prop(it.x, it.z, { model, key: String(args(k, it)), args: args(k, it), x: it.x, y: it.y + (o.dy || 0), z: it.z, yaw: it.rot + (o.yaw || 0), scale: o.s || 1, ...(o.uv ? { uv: o.uv(k) } : {}) });
  const eigen = (f) => (it, k) => { an(it.x, it.y, it.z, it.rot); f(it, k); };
  const zaun = prop('raceKit', (k) => [3, k % 5], { yaw: Math.PI / 2 });
  const mast = prop('floodMast', () => [22]);
  const BAU = {
    banner: (it, k) => { zaun(it, k); an(it.x, it.y, it.z, it.rot); werbung(it.v); },
    hut: prop('raceKit', (k) => [0, k % 3], { yaw: Math.PI }),
    leitturm: prop('raceKit', () => [0, 3], { yaw: Math.PI, s: 1.3 }),
    cam: prop('raceKit', (k) => [2, k % 2]),
    mast: (it, k) => { mast(it, k); for (let i = 0; i < 4; i++) st.lampen.push([it.x + 1.62 * Math.cos(i * Math.PI / 2 + 0.785), it.y + 21.4, it.z + 1.62 * Math.sin(i * Math.PI / 2 + 0.785), 1.5]); },
    leinwand: prop('billboard', () => [], { uv: (k) => (k & 1 ? [0, 0.4492, 1, 0.3223] : [0, 0.125, 1, 0.3223]) }),   // Atlas-Felder bbA/bbB
    zelt: prop('picnicShelter', () => []), foodtruck: prop('kiosk', () => []), picnic: prop('picnic', () => []),
    turbine: prop('turbine', () => [], { dy: -0.5 }),
    stand: eigen((it, k) => tribuene(k)), tyre: eigen((it, k) => reifen(k)), flag: eigen((it, k) => fahne(it.v, k)), board: eigen((it) => bremstafel(it.v)),
  };
  const passt = (it, F) => {   // Fußabdruck: Ecken, Seitenmitten und Mitte abseits jeder Fahrbahn
    const c = Math.cos(it.rot), s = Math.sin(it.rot), [bx, vz, hz] = F;
    for (const lx of [-bx, 0, bx]) for (const lz of [vz, (vz - hz) / 2, -hz]) if (!w.frei(it.x + lx * c + lz * s, it.z - lx * s + lz * c, 1)) return false;
    return true;
  };
  for (const art of Object.keys(BAU)) {
    const C = deko.inst[art]; if (!C) continue;
    for (let k = 0; k < C.n; k++) {
      const it = { x: C.x[k], z: C.z[k], rot: C.rot[k], v: C.v[k] };
      if (!passt(it, FUSS[art])) { st.entfallen[art] = (st.entfallen[art] || 0) + 1; continue; }
      it.y = w.hoehe(it.x, it.z); if (!isFinite(it.y)) continue;
      const d0 = st.dreiecke; BAU[art](it, k); st.je[art] = (st.je[art] || 0) + st.dreiecke - d0;
      st.gesetzt[art] = (st.gesetzt[art] || 0) + 1;
    }
  }
  // Zuschauer am Zaun (kulisse2.js out.fans): einzeln geplant, Pose aus dem Plan
  ((deko.kulisse && deko.kulisse.fans) || []).forEach((f, k) => {
    if (f.roof != null || !w.frei(f.x, f.z, 2.5)) { st.entfallen.fans = (st.entfallen.fans || 0) + 1; return; }
    an(f.x, w.hoehe(f.x, f.z) - 0.03, f.z, f.rot || 0);
    const d0 = st.dreiecke; if (leicht) mensch(0, 0, 0, 5000 + k, f.pose | 0, f.s || 1); else steher(5000 + k, f.pose | 0, f.s || 1); st.je.fans = (st.je.fans || 0) + st.dreiecke - d0; st.gesetzt.fans = (st.gesetzt.fans || 0) + 1;
  });
  return st;
}
