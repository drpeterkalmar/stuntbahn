// B5: Modellbaukasten t/lr vermessen (nur lesen). Jedes Modell wird mit Standardargumenten gebaut (M(name)),
// gemessen: Parameterliste, Vertices, Dreiecke, Bounding-Box (lokal, +z = vorne, +y = oben), Materialien, Rechenzeit.
// Aufruf: nice -n 10 node --max-old-space-size=700 ff/proto/B5/probe_models.cjs <von> <bis> out.json
// Autos: ... probe_models.cjs cars out_cars.json  (r({kind:k}) für k = 0..5, Maße aus meta + Geometrie)
const fs = require('fs'), vm = require('vm'), path = require('path');
const REF = path.join(__dirname, '..', '..', 'ref');
const ws = fs.readFileSync(path.join(REF, 'ws.min.js'), 'utf8');
const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int8Array, Int16Array, ArrayBuffer, DataView, Map, Set, Object, Array, JSON, String, Number, parseInt, parseFloat, isNaN, isFinite, Date, Error });
const T0 = Date.now();
// module/exports im Kontext: dann exportiert ws.min.js den Auto-Builder r über module.exports (ws.js:30894)
ctx.module = { exports: {} };
vm.runInContext(ws, ctx, { filename: 'ws.min.js' });
const tLoad = Date.now() - T0;
const kit = vm.runInContext('t', ctx);
function meas(o) {
  const P = o.pos, nv = P.length / 3, bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let nan = 0;
  for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { const v = P[i + c]; if (!isFinite(v)) { nan++; continue; } if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
  const mats = {}; for (const m of o.mat) mats[m] = (mats[m] || 0) + 1;
  return { v: nv, t: o.idx.length / 3, bb: bb.map(v => +v.toFixed(2)), size: [bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]].map(v => +v.toFixed(2)), mats, nan };
}
const mode = process.argv[2];
if (mode === 'args') { // Modelle mit Argumenten: node probe_models.cjs args '[["raceKit",[1,0]],…]' out.json
  const list = JSON.parse(process.argv[3]), out = [];
  for (const [n, a] of list) {
    const t0 = Date.now(); let r;
    try { const o = vm.runInContext('M', ctx).apply(null, [n].concat(a)); r = o && o.pos ? meas(o) : { err: 'kein Mesh' }; } catch (e) { r = { err: String(e.message).slice(0, 80) }; }
    r.name = n; r.args = a; r.ms = Date.now() - t0; out.push(r);
    console.log(n, JSON.stringify(a), r.err || `v ${r.v} t ${r.t} size ${r.size} mats ${JSON.stringify(r.mats)}`);
  }
  fs.writeFileSync(process.argv[4], JSON.stringify({ tLoad, out }, null, 0));
} else if (mode === 'cars') {
  const r = ctx.module.exports; // Auto-Builder r(t)
  const out = [];
  for (let k = 0; k < 6; k++) {
    const t0 = Date.now(), e = r({ kind: k }), m = e.meta, g = meas(e.body), w = meas(e.wheel);
    const W = m.wheels; // [[+x, r, +z], [-x, r, +z], [+x, r, -z], [-x, r, -z]]
    out.push({ kind: k, ms: Date.now() - t0, laenge: g.size[2], breite: g.size[0], hoehe: g.size[1], bbox: g.bb, radstand: +(W[0][2] - W[2][2]).toFixed(3), spur: +(W[0][0] - W[1][0]).toFixed(3), radR: m.wheelR, radD: +(2 * m.wheelR).toFixed(3), radBreite: m.wheelW, metaSize: m.size, roofZ: m.roofZ, body: { v: g.v, t: g.t, mats: g.mats }, wheel: { v: w.v, t: w.t, bb: w.bb }, lw: e.lw ? e.lw.length : 0 });
    console.log(JSON.stringify(out[out.length - 1]));
  }
  fs.writeFileSync(process.argv[3], JSON.stringify({ tLoad, cars: out }, null, 1));
} else {
  const names = Object.keys(kit).filter(k => typeof kit[k] === 'function');
  const from = +process.argv[2] || 0, to = Math.min(names.length, +process.argv[3] || names.length);
  const outF = process.argv[4];
  const res = [], tBudget = 150e3;
  for (let i = from; i < to; i++) {
    const n = names[i], fn = kit[n];
    const src = Function.prototype.toString.call(fn), params = (src.match(/^function\s*\(([^)]*)\)/) || [, '?'])[1];
    const t0 = Date.now(); let r;
    try { const o = vm.runInContext('M', ctx)(n); r = o && o.pos ? meas(o) : { err: 'kein Mesh' }; } catch (e) { r = { err: String(e.message).slice(0, 80) }; }
    r.name = n; r.i = i; r.params = params; r.ms = Date.now() - t0; res.push(r);
    if (Date.now() - T0 > tBudget) { console.error('Zeitbudget erreicht bei', i); break; }
  }
  fs.writeFileSync(outF, JSON.stringify({ tLoad, total: names.length, from, to, res }, null, 0));
  console.log('Modelle', names.length, 'gemessen', res.length, 'von', from, 'bis', res.length ? res[res.length - 1].i : '-', 'Fehler', res.filter(r => r.err).length, 'RSS', Math.round(process.memoryUsage().rss / 1048576), 'MB');
}
