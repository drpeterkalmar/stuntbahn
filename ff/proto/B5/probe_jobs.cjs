// B5: Welt-Jobs des Originals über den echten Worker-Pfad tf() vermessen (nur lesen).
// ws.min.js wird in einen vm-Kontext geladen; tf() wird mit einem eigenen postMessage-Fänger gestartet, danach
// bekommt onmessage dieselben Nachrichten wie im Browser ({j, a}). Gemessen: Nachrichten-Schlüssel, Typen/Längen,
// Vertex-/Indexzahlen, Slices, qb, Material-Histogramm (gepackt: half-Float an Byte 22), Laufzeit.
// Aufruf: nice -n 10 node --max-old-space-size=700 ff/proto/B5/probe_jobs.cjs road land:0 chunk:29 ... [--json out.json]
const fs = require('fs'), vm = require('vm'), path = require('path');
const REF = path.join(__dirname, '..', '..', 'ref');
const args = process.argv.slice(2);
const jout = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const jobs = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--json');
const ws = fs.readFileSync(path.join(REF, 'ws.min.js'), 'utf8');
const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int8Array, Int16Array, ArrayBuffer, DataView, Map, Set, Object, Array, JSON, String, Number, parseInt, parseFloat, isNaN, isFinite, Date, Error, navigator: { userAgent: 'node' } });
let t0 = Date.now();
vm.runInContext(ws, ctx, { filename: 'ws.min.js' });
const tLoad = Date.now() - t0;
const posted = [];
ctx.postMessage = (m, tr) => posted.push(m);
vm.runInContext('tf()', ctx);
function half(h) { const s = h >> 15, e = (h >> 10) & 31, f = h & 1023; const v = e === 0 ? f / 1024 * Math.pow(2, -14) : e === 31 ? (f ? NaN : Infinity) : (1 + f / 1024) * Math.pow(2, e - 15); return s ? -v : v; }
function desc(v) {
  if (v == null) return v;
  if (ArrayBuffer.isView(v)) return v.constructor.name + '[' + v.length + ']';
  if (Array.isArray(v)) return 'Array[' + v.length + ']' + (v.length <= 8 && v.every(x => typeof x === 'number') ? JSON.stringify(v) : '');
  if (typeof v === 'object') return '{' + Object.keys(v).join(',') + '}';
  return typeof v === 'number' ? +v.toFixed(4) : v;
}
function stats(m) {
  const o = { k: m.k, x: typeof m.x === 'object' ? JSON.stringify(m.x).slice(0, 80) : m.x, keys: Object.keys(m).join(',') };
  for (const k of Object.keys(m)) if (k !== 'k' && k !== 'x') o[k] = desc(m[k]);
  if (m.a && m.pk) { // gepackt: 32 B/Vertex
    const nv = m.n / m.pk, f = new Float32Array(m.a.buffer, m.a.byteOffset, m.n >> 2), u16 = new Uint16Array(m.a.buffer, m.a.byteOffset, m.n >> 1);
    const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], mats = {};
    for (let i = 0; i < nv; i++) {
      for (let c = 0; c < 3; c++) { const v = f[8 * i + c]; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
      const mt = Math.round(half(u16[16 * i + 11])); mats[mt] = (mats[mt] || 0) + 1;
    }
    o.verts = nv; o.tris = m.ix ? m.ix.length / 3 : 0; o.bbox = bb.map(v => +v.toFixed(1)); o.matHist = mats;
    if (m.lx) o.lodTris = m.lx.length / 3;
    if (m.qb) o.qb = m.qb.map(q => q ? { bb: q.bb.map(v => +v.toFixed(0)), t: q.t.map(v => +v.toFixed(3)), y: q.y.map(v => +v.toFixed(1)), qUsed: Array.from(q.q).filter(v => v > -1e8).length } : null);
    if (m.bc) o.bc = m.bc.length / 3;
  } else if (m.a && !m.pk && m.k === 'road') {
    const st = 7, nv = m.n / st; o.verts = nv; o.tris = m.ix.length / 3; o.stride = st;
  } else if (m.m) {
    const mm = m.m; o.verts = mm.pos.length / 3; o.tris = mm.idx.length / 3;
    const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < mm.pos.length; i += 3) for (let c = 0; c < 3; c++) { const v = mm.pos[i + c]; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
    o.bbox = bb.map(v => +v.toFixed(3)); const mats = {}; for (const v of mm.mat) mats[v] = (mats[v] || 0) + 1; o.matHist = mats;
  } else if (m.a && m.k === 'glows') { o.glows = m.a.length / 8; o.first = Array.from(m.a.slice(0, 8)).map(v => +v.toFixed(2)); }
  return o;
}
const all = [];
for (const j of jobs) {
  const [name, argS] = j.split(':');
  let arg = argS === undefined ? undefined : (/^[-\d.]+$/.test(argS) ? +argS : JSON.parse(argS));
  posted.length = 0; t0 = Date.now();
  ctx.onmessage({ data: { j: name, a: arg } });
  const ms = Date.now() - t0;
  const res = { job: j, ms, msgs: posted.map(stats) };
  all.push(res);
  console.log(JSON.stringify(res));
}
console.error('ws geladen in', tLoad, 'ms; RSS', Math.round(process.memoryUsage().rss / 1048576), 'MB');
if (jout) fs.writeFileSync(jout, JSON.stringify({ tLoad, all }, null, 1));
