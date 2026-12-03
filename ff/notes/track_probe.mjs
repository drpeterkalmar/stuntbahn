#!/usr/bin/env node
// track_probe.mjs - Strecken-Kern von "Fast & Fable" (ws.min.js) in Node laden und abfragen.
// Nur lesend: die Originaldatei wird nicht veraendert.
//
//   node notes/track_probe.mjs                  Kurzinfo (E, k, q, Abzweige) + Beispielwerte
//   node notes/track_probe.mjs 1200 2760 5650   P(s), at(s,+-hw), pt, ht, Steigung, Flags je s
//   node notes/track_probe.mjs --scan 10        Tabelle alle 10 m (TSV) ueber die Hauptschleife
//   node notes/track_probe.mjs --full ...       ganzes ws.min.js laden (~10 s) statt nur Kern (~1 s);
//                                               noetig fuer X()/rt()/tt() (Listen Xa/Qa/$a/Ja) und Objekt-/Mesh-Code;
//                                               P/at/pt/ht/vt/lt/I/B/K/Y/V/xt/or/dt/Dt/hr gehen auch im Kern-Modus
// Als Modul:  import { loadTrack } from './track_probe.mjs'; const T = loadTrack(); T.P(100);
//
// Konventionen (siehe A1_track_core.md): s in m entlang der Hauptschleife [0,E), Seitenstrassen s>=1e7.
// P(s) = [x, y, z, heading, kappa]; Vorwaerts = (sin h, cos h) in (x,z); +lat = (cos h, -sin h) = LINKS
// in Fahrtrichtung +s; kappa>0 = Linkskurve (Kruemmungsmittelpunkt bei at(s, 1/kappa)).
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WS = path.resolve(HERE, '..', 'ws.min.js');

export function loadTrack({ full = false, file = WS } = {}) {
  const src = fs.readFileSync(file, 'utf8');
  const ctx = vm.createContext({}); // kein module/document/postMessage -> kein module.exports, kein Worker-Start (tf())
  const A = 'var DS=2', B = 'var Mr=0,br=36'; // Kern = Strecke + Nebenstrassen (ws.js Z. 30895-32188)
  const a = src.indexOf(A), b = src.indexOf(B);
  const unique = a > 0 && b > a && src.indexOf(A, a + 1) < 0 && src.indexOf(B, b + 1) < 0;
  if (full || !unique) vm.runInContext(src, ctx, { filename: 'ws.min.js' });
  // 'var an,rn;' imitiert das Hoisting der spaeter deklarierten Globals, die bt() beim Aufbau abfragt
  else vm.runInContext('var an,rn;' + src.slice(a, b), ctx, { filename: 'ws.min.js#core' });
  ctx.__full = full || !unique;
  return ctx;
}

const r1 = (v, d = 2) => (typeof v === 'number' ? +v.toFixed(d) : v);
export const grade = (T, s) => (T.ht(s + 1) - T.ht(s - 1)) / 2; // dy/ds
// Ortsnamen wie main.js PLACES (Zeile ~8829, Kopie): Name des letzten Eintrags mit start <= s
export function place(T, s) {
  const q = T.q, P = [[0, 'HILLTOP'], [110, 'THE HILL ROAD'], [790, 'THE JUNCTION'], [1004, 'HARBOR BRIDGE'], [1340, 'PORT VIADUCT'],
    [q.dk, 'THE DOCKS'], [q.bv, 'PALM BOULEVARD'], [q.fl, 'THE FLATS'], [q.h1, 'THE RIDGE'], [q.cr, 'RIDGE CREST'],
    [q.cr + 320, 'THE DESCENT'], [q.h2, 'NORTH BRIDGE'], [q.ld + 40, 'THE BACK ROAD']];
  if (s >= T.et) { const o = T.ot[Math.floor((s - T.et) / 1e5)]; return o ? o.nm : '?'; }
  let r = P.length - 1; while (r > 0 && !(s >= P[r][0])) r--; return P[r][1];
}
export function flags(T, s) {
  const f = {
    bridge: T.I(s) ? 1 : 0, B: r1(T.B(s)), rail: r1(T.K(s)), median: r1(T.Y(s)), water: r1(T.V(s)),
    curb: T.xt(s) ? 1 : 0, branch: T.or(s), zone: T.J(s),
  };
  if (T.__full) { f.guardL = T.X(s, 1) ? 1 : 0; f.guardR = T.X(s, -1) ? 1 : 0; }
  return f;
}

function probe(T, s) {
  const p = T.P(s), hw = T.pt(s);
  return {
    s, place: place(T, s), P: p.map(v => r1(v, 4)), R: p[4] ? r1(1 / p[4], 1) : 'inf', hw: r1(hw),
    grade_pct: r1(100 * grade(T, s)), edgeL: T.at(s, hw).map(v => r1(v)), edgeR: T.at(s, -hw).map(v => r1(v)),
    ...(s < T.E ? flags(T, s) : {}),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const full = args.includes('--full');
  const t0 = Date.now();
  const T = loadTrack({ full });
  const ms = Date.now() - t0;
  const si = args.indexOf('--scan');
  if (si >= 0) {
    const step = +args[si + 1] || 10;
    const cols = ['s', 'x', 'y', 'z', 'heading', 'kappa', 'R', 'grade%', 'hw', 'bridge', 'rail', 'median', 'water', 'curb', 'branch', 'zone'];
    if (T.__full) cols.push('guardL', 'guardR');
    cols.push('place');
    console.log(cols.join('\t'));
    for (let s = 0; s < T.E; s += step) {
      const p = T.P(s), f = flags(T, s);
      const row = [s, r1(p[0]), r1(p[1]), r1(p[2]), r1(p[3], 4), r1(p[4], 5), p[4] ? Math.round(1 / p[4]) : 'inf', r1(100 * grade(T, s)), r1(T.pt(s)),
        f.bridge, f.rail, f.median, f.water, f.curb, f.branch, f.zone];
      if (T.__full) row.push(f.guardL, f.guardR);
      row.push(place(T, s));
      console.log(row.join('\t'));
    }
  } else {
    const ss = args.filter(a => /^-?\d+(\.\d+)?(e\d+)?$/.test(a)).map(Number);
    console.log(`geladen (${T.__full ? 'voll' : 'Kern'}) in ${ms} ms: E=${T.E} m, k=${T.k} Stuetzpunkte (DS=${T.DS} m), Segmente=${T.d.length}, Schliessstueck ab q.cn=${T.q.cn}`);
    console.log('q =', JSON.stringify(T.q));
    console.log('Abzweige ot:', T.ot.map(o => `${o.k}:${o.nm} kd${o.kd} a=${r1(o.a, 0)} b=${r1(o.b, 0)} L=${r1(o.L, 1)} s0=${o.s0}`).join(' | '));
    for (const s of ss.length ? ss : [0, 825, 1200, 2760, 5650]) console.log(JSON.stringify(probe(T, s)));
  }
}
