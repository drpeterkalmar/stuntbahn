// Stuntbahn klassik → F&F-Zeichner (Schalter ?ff=1), Etappe S4b: Reifenspuren, Qualm/Staub und Funken im F&F-Bild.
// Rein rechnend (kein DOM, kein three.js): läuft im Browser (src/ff/ffmodus.js, src/ff/ffweltworker.js) und in Node
// (ff/proto/S4/node_effekte.mjs).
//
// Quelle sind die CPU-Zustände, die klassik für sein eigenes Bild ohnehin führt (src/gfx/fx.js CarFX, unverändert):
//   - skids (SkidMarks): Ringpuffer der Gummispur-Abschnitte (4 Ecken je Abschnitt, Stärke je Ecke), gefüllt von fx.step
//     (Spieler) und fx.gegnerStep (Gegner) mit den Schwellen von klassik (Rutschen > 0,18, Bremsen, Arcade-Drift, Tempo, Belag).
//   - parts (Particles): Reifenqualm, Staub, Erde – bewegt von fx.update (Alter, Größe, Tempo, Auftrieb).
//   - sparks (Sparks): Funken (Aufprall/Schleifen des Spielers, Stöße und Schleifen der Gegner, Zielshow-Schweif, Stunt-Pyro).
// Daraus je F&F-Bild kompakte Zahlenfelder für den Seitentreiber ff/proto/S4/s4b.js, der sie mit den Mitteln des Zeichners malt:
// Splat-Textur der Reifenspuren (qa.tk/tkn/tkz), Partikel-Durchgang (pq → qa.parts), Leuchtpunkt-Striche (gq → qa.sks).
// Weltkoordinaten sind in beiden gleich (ffmathe.js: die F&F-Welt übernimmt die klassik-Koordinaten 1:1).
//
// Reifenspuren: Die Splat-Textur des Zeichners liegt waagrecht (Welt-XZ) um die Kamera; der Straßen-Shader und nach oben
// zeigende Statik bestimmter Materialien lesen sie an ihrer XZ-Stelle, ohne Höhe (ff/notes/S4b_effekte.md §3). spurGitter()
// legt deshalb je Welt (im Worker) ein Raster aller Dreiecke an, die die Textur lesen, und spurOk() lässt einen Abschnitt nur
// durch, wenn an seinen Ecken und Mitten keine solche Fläche in anderer Höhe liegt (sonst erschiene die Spur auch auf der
// Brücke darüber, der Straße darunter oder dem Mauerkopf daneben), wenn überhaupt eine da ist und wenn die Fläche nicht
// steiler als ~45° ist (die waagrechte Textur verzerrt dort). Lieber keine Spur als eine schwebende.
import { dragTerms, KIND } from '../game/zielshow.js';

/** Spur: halbe Breite (m, wie fx.js SkidMarks w), Anhebung der Ecken (lift), steilste Fläche (|ny|), Zellgröße des Rasters,
 *  größter Höhenabstand einer Fläche zum Spurpunkt, die noch als „Fläche des Autos“ gilt (m) */
/** Feuerwerk der Zielshow als Leuchtpunkte des Zeichners: höchstens so viele je Bild (der Zeichner hat 640, geteilt mit Lampen) */
export const FEUER_MAX = 520, KOPF_MAX = 260;

export const SPUR = { breite: 0.13, lift: 0.03, steil: 0.7, zelle: 4, ebene: 0.3 };
/** F&F zeichnet höchstens 256 Splats je Bild (El: Puffer 8192 B = 256 × 8 Floats); Warteschlange darüber hinaus */
export const SPUR_MAX = 256, SPUR_WARTE = 2048;
/** Statik-Materialien, deren Objekt-Shader die Spur-Textur liest (main.min.js: tkG = … m==9||m==11||(m>16&&m<20) … an.y>.6) */
const TRK_MAT = (m) => m === 9 || m === 11 || (m > 16 && m < 20);
const OFS = 32768;

/**
 * Raster der Flächen, die die Spur-Textur lesen: Fahrbahn des Straßen-Shaders (welt.road, v7 = x,y,z,lat,s,hw,flag) und
 * nach oben zeigende Statik (ny > 0,6) aus TRK_MAT (welt.chunks[id].tris). Die Dreiecke selbst (9 Zahlen) liegen in
 * SPUR.zelle-Zellen (jede Zelle, die ihr XZ-Rechteck berührt) – spurHoehen() prüft einen Punkt exakt gegen sie.
 * @returns {{zelle, keys:Uint32Array, start:Uint32Array, idx:Uint32Array, tri:Float32Array, zellen, dreiecke, statik}}
 */
export function spurGitter(welt) {
  const Z = SPUR.zelle, M = new Map(), T = [];
  let statik = 0;
  function tri(x0, y0, z0, x1, y1, z1, x2, y2, z2) {
    if (!(Math.abs((x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0)) > 1e-9)) return;   // senkrecht: liest die Textur nicht
    const t = T.length / 9;
    T.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
    const i0 = Math.floor(Math.min(x0, x1, x2) / Z), i1 = Math.floor(Math.max(x0, x1, x2) / Z);
    const k0 = Math.floor(Math.min(z0, z1, z2) / Z), k1 = Math.floor(Math.max(z0, z1, z2) / Z);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const key = (i + OFS) * 65536 + (k + OFS);
      const L = M.get(key);
      if (L) L.push(t); else M.set(key, [t]);
    }
  }
  const R = welt && welt.road;
  if (R && R.v && R.ix) {
    const v = R.v, ix = R.ix;
    for (let t = 0; t + 2 < ix.length; t += 3) {
      const a = 7 * ix[t], b = 7 * ix[t + 1], c = 7 * ix[t + 2];
      tri(v[a], v[a + 1], v[a + 2], v[b], v[b + 1], v[b + 2], v[c], v[c + 1], v[c + 2]);
    }
  }
  for (const id in (welt && welt.chunks) || {}) {
    for (const g of welt.chunks[id].tris || []) {
      if (!TRK_MAT(g.mat)) continue;
      const p = g.pos, n = g.nrm;
      for (let k = 0; k + 8 < p.length; k += 9) {
        // Flächennormale aus den Ecken, Vorzeichen nach den Eckennormalen (Wicklung ist nicht festgelegt)
        const ux = p[k + 3] - p[k], uy = p[k + 4] - p[k + 1], uz = p[k + 5] - p[k + 2], wx = p[k + 6] - p[k], wy = p[k + 7] - p[k + 1], wz = p[k + 8] - p[k + 2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        if (n && n.length > k + 8 && nx * (n[k] + n[k + 3] + n[k + 6]) + ny * (n[k + 1] + n[k + 4] + n[k + 7]) + nz * (n[k + 2] + n[k + 5] + n[k + 8]) < 0) ny = -ny;
        if (!(ny > 0.6)) continue;
        statik++;
        tri(p[k], p[k + 1], p[k + 2], p[k + 3], p[k + 4], p[k + 5], p[k + 6], p[k + 7], p[k + 8]);
      }
    }
  }
  const keys = Uint32Array.from(M.keys()).sort();
  const start = new Uint32Array(keys.length + 1);
  let n = 0;
  for (let i = 0; i < keys.length; i++) { start[i] = n; n += M.get(keys[i]).length; }
  start[keys.length] = n;
  const idx = new Uint32Array(n);
  for (let i = 0; i < keys.length; i++) idx.set(M.get(keys[i]), start[i]);
  return { zelle: Z, keys, start, idx, tri: Float32Array.from(T), zellen: keys.length, dreiecke: T.length / 9, statik };
}

function zelleIndex(G, i, k) {
  const key = (i + OFS) * 65536 + (k + OFS), K = G.keys;
  let lo = 0, hi = K.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1, x = K[m]; if (x === key) return m; if (x < key) lo = m + 1; else hi = m - 1; }
  return -1;
}

/** Höhen aller Spur-Flächen genau über bzw. unter (x, z) → out (Array), Rückgabe Anzahl */
export function spurHoehen(G, x, z, out) {
  out.length = 0;
  const j = zelleIndex(G, Math.floor(x / G.zelle), Math.floor(z / G.zelle));
  if (j < 0) return 0;
  const T = G.tri;
  for (let m = G.start[j]; m < G.start[j + 1]; m++) {
    const o = 9 * G.idx[m], x0 = T[o], z0 = T[o + 2], x1 = T[o + 3], z1 = T[o + 5], x2 = T[o + 6], z2 = T[o + 8];
    const d = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0);
    const a = ((x1 - x) * (z2 - z) - (x2 - x) * (z1 - z)) / d, b = ((x2 - x) * (z0 - z) - (x0 - x) * (z2 - z)) / d, c = 1 - a - b;
    if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
    out.push(a * T[o + 1] + b * T[o + 4] + c * T[o + 7]);
  }
  return out.length;
}

/** Gründe von spurOk */
export const SPUR_GRUND = ['ok', 'steil', 'keineFlaeche', 'andereEbene', 'ohneGitter'];
const _H = [], _Q = new Float32Array(21);
/**
 * Darf ein Spur-Abschnitt in die waagrechte Splat-Textur? Q = 4 Ecken wie im klassik-Ringpuffer (q0, q1 Startkante,
 * q2, q3 Endkante; je x, y, z, um SPUR.lift entlang der Flächennormale angehoben), ab Index o; ny = Flächenneigung.
 * 0 = ja; sonst Grund (SPUR_GRUND). Geprüft an den vier Ecken, den beiden Kantenmitten und der Mitte, je exakt gegen die
 * Dreiecke: jede Fläche, die dort die Textur liest, muss die Fläche des Autos sein (höchstens SPUR.ebene vom Spurpunkt
 * abzüglich der Anhebung), sonst erschiene die Spur auch auf ihr; an mindestens einem Punkt muss eine Fläche liegen.
 */
export function spurOk(G, Q, o, ny) {
  if (!G || !G.keys) return 4;
  if (!(Math.abs(ny) >= SPUR.steil)) return 1;
  const E = SPUR.ebene, lift = SPUR.lift * Math.abs(ny), P = _Q;
  for (let i = 0; i < 12; i++) P[i] = Q[o + i];
  for (let i = 0; i < 3; i++) { P[12 + i] = 0.5 * (P[i] + P[3 + i]); P[15 + i] = 0.5 * (P[6 + i] + P[9 + i]); P[18 + i] = 0.5 * (P[12 + i] + P[15 + i]); }
  let n = 0;
  for (let s = 0; s < 21; s += 3) {
    const py = P[s + 1] - lift;
    spurHoehen(G, P[s], P[s + 2], _H);
    for (const h of _H) { if (Math.abs(h - py) > E) return 3; n++; }
  }
  return n ? 0 : 2;
}

/**
 * Art eines klassik-Partikels nach seiner Farbe (fx.js spawn color): 0 = Qualm (grau/weiß: Reifenrauch 0xc4c4c2/0xd8d8d8,
 * Hüpfer-Staub 0xcfc6b4), 1 = Staub (Erd- und Sandtöne: 0xa88a5e, 0x8f7a58, 0xb89a6a, 0x9a8460, 0x6b5236, Gras 0x5e7d2a),
 * -1 = nicht übertragen (dunkler Wrack-Rauch, Feuer, Schweif in Gold/Blau, Pyro-Rauch rot, Gischt/Dampf (S6), Ersatz-Funken).
 */
export function partikelArt(c) {
  if (c === 0xd6dadf || c === 0xe2e6ec || c === 0xf2f4f6) return -1;      // Gischt, Kerb-Spritzer, Auspuffdampf: Wetter (S6)
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx < 100) return -1;                                                  // dunkler Rauch (Wrack)
  if (g > r && g > b) return g - b > 50 && mx <= 140 ? 1 : -1;              // Grasbüschel → Staub (F&F hat kein Grün)
  if (mx - mn <= 14) return mx >= 150 ? 0 : -1;                             // grau/weiß: Reifenrauch, Pyro-Rauch weiß
  if (r >= g && g >= b && mx <= 210 && r - b <= 0.6 * r) return b >= 0.85 * r ? 0 : 1;   // heller Hüpferstaub → Qualm, Erdtöne → Staub
  return -1;                                                                // Feuer, Gold/Blau (Schweif), Pyro rot, Ersatz-Funken
}

const frac = (x) => x - Math.floor(x);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const h1 = (x) => frac(Math.sin(x * 91.3458) * 47453.5453);   // wie h1 im Shader von pyro.js

/**
 * Leser der klassik-Effekte für den F&F-Zeichner. Je F&F-Bild bild(fx, an, gitter, opt) → Zahlenfelder:
 *   gen     Spur-Generation (neu = Splat-Textur leeren: Streckenwechsel, Menü, Neustart, Replay – alles, was klassik zurücksetzt)
 *   tk, tkn Splats im Format des Zeichners (8 Floats: x0, z0, x1, z1, halbe Breite, 0, Stärke, 0), höchstens SPUR_MAX
 *   teile, nt  Partikel (6 Floats: x, y, z, halbe Größe, Deckung, Art-Code des Partikel-Shaders: Qualm −0,5…−3,5, Staub −16,5…−19,5)
 *   funken, nf Funken (8 Floats: Kopf x, y, z, Schweif x, y, z, Glut 0…1, Stärke)
 *   feuer, nfe Feuerwerk der Zielshow (8 Floats: x, y, z, Größe, r, g, b, Stärke – farbiger Leuchtpunkt)
 */
export class Effekte {
  constructor() {
    this.gen = 1;
    this.kopf = -1;                              // gelesener Stand des Spur-Ringpuffers (fx.skids.head)
    this.warte = new Float32Array(8 * SPUR_WARTE); this.nw = 0;
    this.tk = new Float32Array(8 * SPUR_MAX);
    this.teile = new Float32Array(6 * 512);
    this.funken = new Float32Array(8 * 256);
    this.frisch = { p: 0, s: 0, pN: -1, sN: -1, p0: 0, s0: 0 };   // seit dem Zurücksetzen erzeugte Partikel/Funken (Ring-Zählung)
    this.stats = { gelesen: 0, gesetzt: 0, verworfen: [0, 0, 0, 0, 0], gekappt: 0, teile: 0, funken: 0, qualm: 0, staub: 0, ohneArt: 0 };
    this.feuer = new Float32Array(8 * FEUER_MAX);   // Feuerwerk: x, y, z, Größe (m), r, g, b, Stärke – Leuchtpunkt gq() des Zeichners
    this.feuerStat = { an: false, tau: 0, punkte: 0, rauch: 0, ohne: 0, gekappt: 0, bilder: 0 };
    this.probe = null;                           // Node-Probe: Array → je gelesenem Abschnitt [Ring-Index, 12 Eckwerte, ny, Grund, Stärke]
  }
  /** klassik hat seine Effekte zurückgesetzt (fx.reset) bzw. das Spiel ist im Menü: alte Spuren weg, alte Partikel nicht mehr zeigen */
  zuruecksetzen(fx) {
    this.gen++;
    this.nw = 0;
    this.kopf = fx && fx.skids ? fx.skids.head : -1;
    const F = this.frisch;
    F.p = F.s = 0;
    F.p0 = fx && fx.parts ? fx.parts.next : 0; F.pN = F.p0;
    F.s0 = fx && fx.sparks ? fx.sparks.next : 0; F.sN = F.s0;
  }
  /** neue Spur-Abschnitte aus dem Ringpuffer in die Warteschlange (gefiltert) */
  spurenLesen(sk, gitter) {
    const max = sk.max, head = sk.head;
    if (this.kopf < 0 || this.kopf >= max) { this.kopf = head; return; }
    let n = (head - this.kopf + max) % max;
    const P = sk.pos, A = sk.alpha, W = this.warte, st = this.stats;
    for (let c = 0; c < n; c++) {
      const i = (this.kopf + c) % max, a = A[i * 4];
      st.gelesen++;
      if (!(a > 0.05)) continue;                 // negativ = Spur im Schnee (S6), ≤ 0,05 legt klassik nicht
      const o = i * 12;
      const x0 = 0.5 * (P[o] + P[o + 3]), y0 = 0.5 * (P[o + 1] + P[o + 4]), z0 = 0.5 * (P[o + 2] + P[o + 5]);
      const x1 = 0.5 * (P[o + 6] + P[o + 9]), y1 = 0.5 * (P[o + 7] + P[o + 10]), z1 = 0.5 * (P[o + 8] + P[o + 11]);
      // Flächenneigung aus den Ecken (q1 − q0 quer, q2 − q0 längs)
      const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], wx = P[o + 6] - P[o], wy = P[o + 7] - P[o + 1], wz = P[o + 8] - P[o + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, ln = Math.hypot(nx, ny, nz) || 1;
      const g = spurOk(gitter, P, o, ny / ln);
      if (this.probe) this.probe.push([i, Array.from(P.subarray(o, o + 12)), ny / ln, g, a]);   // Node-Probe (ff/proto/S4/node_effekte.mjs)
      if (g) { st.verworfen[g]++; continue; }
      if (this.nw >= SPUR_WARTE) { W.copyWithin(0, 8 * (SPUR_WARTE >> 2)); this.nw -= SPUR_WARTE >> 2; st.gekappt += SPUR_WARTE >> 2; }
      const q = 8 * this.nw++;
      W[q] = x0; W[q + 1] = z0; W[q + 2] = x1; W[q + 3] = z1; W[q + 4] = SPUR.breite; W[q + 5] = 0; W[q + 6] = Math.min(1, a); W[q + 7] = 0;
    }
    this.kopf = head;
  }
  /** Ring-Zählung: wie viele Einträge hat klassik seit dem Zurücksetzen erzeugt (next läuft im Kreis über max) */
  static frischZaehlen(F, k, ring) {
    const nk = k + 'N', z = k;
    if (F[nk] < 0) { F[nk] = F[k + '0'] = ring.next; return; }
    F[z] += (ring.next - F[nk] + ring.max) % ring.max;
    F[nk] = ring.next;
  }
  /**
   * @param fx klassik CarFX (oder null)
   * @param an true = Rennen/Replay (klassik bewegt Partikel nur dort; im Menü nichts übertragen)
   * @param gitter spurGitter der gezeichneten Welt (null = keine Spuren)
   * @param opt { teilAnteil: 1 = alle Partikel, 0,5 = jedes zweite (kleinste Stufe); pyro: klassik-Feuerwerk (oder null) }
   */
  bild(fx, an, gitter, opt = {}) {
    const out = { gen: this.gen, tk: this.tk, tkn: 0, teile: this.teile, nt: 0, funken: this.funken, nf: 0, feuer: this.feuer, nfe: 0 };
    if (!fx || !fx.skids) return out;
    if (!an) { this.kopf = fx.skids.head; return out; }
    this.spurenLesen(fx.skids, gitter);
    // Splats: die ältesten zuerst, höchstens SPUR_MAX je Bild
    const n = Math.min(this.nw, SPUR_MAX);
    if (n) {
      this.tk.set(this.warte.subarray(0, 8 * n));
      this.warte.copyWithin(0, 8 * n, 8 * this.nw);
      this.nw -= n;
      this.stats.gesetzt += n;
    }
    out.tkn = n;
    const F = this.frisch;
    // Partikel (Qualm, Staub): Größe = Seitenlänge des klassik-Quads (size + grow · Alter) → halbe Größe im F&F-Partikel
    const PR = fx.parts;
    if (PR && PR.p) {
      Effekte.frischZaehlen(F, 'p', PR);
      const P = PR.p, T = this.teile, anteil = opt.teilAnteil == null ? 1 : opt.teilAnteil, schritt = anteil >= 1 ? 1 : Math.max(1, Math.round(1 / Math.max(0.05, anteil)));
      let nt = 0, q = 0, s = 0;
      for (let k = 0; k < P.length && nt < 512; k++) {
        const p = P[k];
        if (!(p.life > 0)) continue;
        if (F.p < PR.max && (k - F.p0 + PR.max) % PR.max >= F.p) continue;   // vor dem Zurücksetzen entstanden
        if (schritt > 1 && k % schritt) continue;
        const art = partikelArt(p.col);
        if (art < 0) { this.stats.ohneArt++; continue; }
        const t = 1 - p.life / p.max, sz = p.size + p.grow * t, al = Math.max(0, (1 - t) * p.a);
        if (al < 0.004) continue;
        const o = 6 * nt++;
        T[o] = p.x; T[o + 1] = p.y; T[o + 2] = p.z; T[o + 3] = 0.5 * sz; T[o + 4] = al;
        T[o + 5] = art ? -16.5 - 3 * frac(k * 0.6180339) : -0.5 - 3 * frac(k * 0.6180339);
        if (art) s++; else q++;
      }
      out.nt = nt; this.stats.teile = nt; this.stats.qualm = q; this.stats.staub = s;
    }
    // Funken: Kopf, Schweif = Weg der letzten 0,06 s (fx.js Sparks: 0,035 s; am rog mit Grafikkarte zu kurz), Glut aus der Restzeit, Stärke wie die F&F-Funken
    const SR = fx.sparks;
    if (SR && SR.p) {
      Effekte.frischZaehlen(F, 's', SR);
      const P = SR.p, U = this.funken;
      let nf = 0;
      for (let k = 0; k < P.length && nf < 256; k++) {
        const p = P[k];
        if (!(p.life > 0)) continue;
        if (F.s < SR.max && (k - F.s0 + SR.max) % SR.max >= F.s) continue;
        const t = Math.max(0, p.life / p.max), v = Math.hypot(p.vx, p.vy, p.vz) || 1;
        const L = Math.max(0.12, Math.min(1.6, v * 0.06)) / v;
        const o = 8 * nf++;
        U[o] = p.x; U[o + 1] = p.y; U[o + 2] = p.z;
        U[o + 3] = p.x - p.vx * L; U[o + 4] = p.y - p.vy * L; U[o + 5] = p.z - p.vz * L;
        U[o + 6] = Math.pow(t, 0.6) * (0.75 + 0.25 * frac(k * 0.7548777));
        U[o + 7] = 6 * Math.min(1, 5 * t);
      }
      out.nf = nf; this.stats.funken = nf;
    }
    // Feuerwerk der Zielshow (opt.pyro = klassik Pyro): Leuchtpunkte, Rauch an die Partikel
    out.nfe = this.feuerwerk(opt.pyro, out.nt);
    out.nt += this.feuerStat.rauch;
    return out;
  }
  /**
   * Feuerwerk der Zielshow (klassik gfx/pyro.js, Plan aus game/zielshow.js pyroPlan, Zeit pyro.tau, sichtbar = pyro.mesh.visible):
   * je Bild dieselbe Bahn wie der Vertex-Shader von pyro.js (dragTerms wie particleAt) und dieselben Farb-/Deckungsverläufe –
   * Funken, Glitzer und Glut als farbige Leuchtpunkte des Zeichners (gq, Tiefenprüfung, Bloom), Rauch als Partikel des Zeichners.
   * Konfetti (deckend) und Bodenschein (flach) trägt der Zeichner nicht: gezählt (ohne), nicht gezeigt.
   * Rückgabe: Anzahl Leuchtpunkte in this.feuer; Rauch wird an this.teile ab nt angehängt (Rückgabe über this.feuerStat.rauch).
   */
  feuerwerk(pyro, nt0) {
    const S = this.feuerStat, F = this.feuer, T = this.teile;
    S.an = !!(pyro && pyro.plan && pyro.mesh && pyro.mesh.visible);
    S.punkte = S.rauch = 0;
    if (!S.an) return 0;
    const P = pyro.plan, D = P.data, tau = pyro.tau;
    S.tau = tau; S.bilder++;
    let n = 0, nt = nt0, ohne = 0, gek = 0, ns = 0;
    const N2 = this.schweif || (this.schweif = new Float32Array(8 * FEUER_MAX));   // Schweife: erst nach allen Köpfen, soweit Platz ist
    // Mehr leuchtende Teile als KOPF_MAX: gleichmäßig ausdünnen (fester Zufall je Teil) statt die zuletzt gezündeten Bursts wegzulassen
    let leb = 0;
    for (let i = 0; i < P.n; i++) { const o = i * 16, a = tau - D[o + 3], k = D[o + 11]; if (a >= 0 && a <= D[o + 7] && (k === KIND.spark || k === KIND.glitter)) leb++; }
    const anteil = leb > KOPF_MAX ? KOPF_MAX / leb : 1;
    for (let i = 0; i < P.n; i++) {
      const o = i * 16, age = tau - D[o + 3], life = D[o + 7];
      if (age < 0 || age > life) continue;
      const kind = D[o + 11], u = age / life;
      if (kind === KIND.confetti || kind === KIND.ground) { ohne++; continue; }
      if (anteil < 1 && (kind === KIND.spark || kind === KIND.glitter) && frac(i * 0.7548777) > anteil) { gek++; continue; }
      const { f1, h2 } = dragTerms(D[o + 9], age), gy = -9.81 * D[o + 10];
      const x = D[o] + D[o + 4] * f1, y = D[o + 1] + D[o + 5] * f1 + gy * h2, z = D[o + 2] + D[o + 6] * f1;
      let size = D[o + 8], r = D[o + 12], g = D[o + 13], b = D[o + 14], al;
      if (kind === KIND.smoke) {
        if (nt >= 512) { gek++; continue; }
        const a5 = (1 - smooth(0.35, 1, u)) * smooth(0, 0.08, u) * 0.38;
        if (a5 < 0.004) continue;
        const q = 6 * nt++;
        T[q] = x; T[q + 1] = y; T[q + 2] = z; T[q + 3] = 0.25 * size * (0.4 + 1.2 * Math.sqrt(u)); T[q + 4] = a5; T[q + 5] = -0.5 - 3 * frac(i * 0.6180339);
        S.rauch++;
        continue;
      }
      if (kind === KIND.glow) {
        // Glut: wächst, weiß-gelb → Farbe → dunkler, blendet aus
        size *= 0.55 + 0.9 * u;
        const k = smooth(0, 0.35, u), d = 1 - 0.65 * u;
        r = (1 + (r - 1) * k) * d; g = (0.95 + (g - 0.95) * k) * d; b = (0.8 + (b - 0.8) * k) * d;
        al = (1 - smooth(0.55, 1, u)) * smooth(0, 0.06, age);
      } else {
        // Funke/Glitzer: kühlt ab (weiß → Farbe → rot), funkelt am Ende; Größe = Strichbreite des Originals × Hof
        const k = smooth(0, 0.15, u), d = 1 - 0.55 * smooth(0.6, 1, u);
        r = (1 + (r - 1) * k) * d; g = (0.97 + (g - 0.97) * k) * d; b = (0.88 + (b - 0.88) * k) * d;
        size *= (1 - 0.4 * u) * 1.9;
        al = 1 - smooth(0.7, 1, u);
        const w = D[o + 15];
        if (kind === KIND.glitter) al *= (h1(Math.floor(age * 22) + w * 97) >= 0.45 ? 1 : 0) * 1.4;
        else if (u > 0.55) al *= 0.55 + 0.45 * (h1(Math.floor(age * 30) + w * 31) >= 0.3 ? 1 : 0);
      }
      if (!(al > 0.01)) continue;
      if (n >= FEUER_MAX) { gek++; continue; }
      // Größe < 0 = runder Schein des Zeichners (voller Hof statt Sternchen mit Nadelkern); Farbe satter, sonst bleicht sie der Taghimmel aus
      const m = Math.max(r, g, b, 1e-3), hell = al * (kind === KIND.glow ? 1.5 : 1.8);
      r = m * Math.pow(r / m, 3); g = m * Math.pow(g / m, 3); b = m * Math.pow(b / m, 3);
      const q = 8 * n++;
      F[q] = x; F[q + 1] = y; F[q + 2] = z; F[q + 3] = -Math.max(0.12, size); F[q + 4] = r; F[q + 5] = g; F[q + 6] = b; F[q + 7] = hell;
      // Schweif: ein Glutstrich des Zeichners (Größe −100 − Glut, Farbfeld = Schweifende) auf der eigenen Bahn, bis 0,22 s zurück
      if (kind === KIND.spark && age > 0.05 && ns < FEUER_MAX) {
        const a2 = Math.max(0, age - 0.22), d2 = dragTerms(D[o + 9], a2), w2 = 8 * ns++;
        N2[w2] = x; N2[w2 + 1] = y; N2[w2 + 2] = z; N2[w2 + 3] = -100.35 - 0.6 * (1 - u);
        N2[w2 + 4] = D[o] + D[o + 4] * d2.f1; N2[w2 + 5] = D[o + 1] + D[o + 5] * d2.f1 + gy * d2.h2; N2[w2 + 6] = D[o + 2] + D[o + 6] * d2.f1;
        N2[w2 + 7] = 4 * al;
      }
    }
    const ks = Math.min(ns, FEUER_MAX - n);
    if (ks > 0) { F.set(N2.subarray(0, 8 * ks), 8 * n); n += ks; }
    S.punkte = n; S.ohne = ohne; S.gekappt += gek;
    return n;
  }
}
