// Probe 2: Chunk-Statik (Qn) + Ko("chunk") Nachrichtenformat; Material-Histogramm (nur lesen)
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync('/home/hermes/dev/fastfable-ref/ws.min.js', 'utf8');
const ctx = { console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, ArrayBuffer, Map, Set, Object, Array, JSON, String, Number, parseInt, parseFloat, isNaN, Date, Error };
vm.createContext(ctx);
vm.runInContext(src + '\n;this.__g={Qn,Ko,Uo,_o,pr,wr,box,M,xa,put,La,Fa,at,pt};', ctx, { filename: 'ws.min.js' });
const G = ctx.__g;
const chunks = process.argv.slice(2).map(Number);
for (const c of chunks) {
  let t0 = Date.now();
  const r = G.Qn(c);
  const B = r.B, st = B.st, nv = B.n / st;
  const hist = {};
  for (let i = 0; i < nv; i++) { const m = B.a[st * i + 9]; hist[m] = (hist[m] || 0) + 1; }
  console.log('chunk', c, 's0..s1', r.s0, r.s1, 'ms', Date.now() - t0, 'B verts', nv, 'tris', B.ix.length / 3, 'sl', JSON.stringify(B.sl), 'lx tris', B.lx.length / 3, 'lq', JSON.stringify(B.lq), 'mk entries', (B.mk || []).length / 4);
  console.log('  mat hist (verts):', JSON.stringify(hist));
  console.log('  V (veg) stride', r.V.st, 'verts', r.V.n / r.V.st, 'tris', r.V.ix.length / 3);
}
// Nachrichtenformat ueber Ko (wie im Worker), nur erster Chunk
const msgs = [];
G.Ko('chunk', chunks[0], function (kind, payload, x) {
  const o = { kind, x: JSON.stringify(x) };
  if (payload) for (const key of Object.keys(payload)) { const v = payload[key]; o[key] = v && v.constructor && v.constructor.name !== 'Object' && v.length !== undefined ? v.constructor.name + '[' + v.length + ']' : (typeof v === 'object' ? 'obj' : v); }
  msgs.push(o);
});
console.log('Ko chunk msgs', JSON.stringify(msgs));
