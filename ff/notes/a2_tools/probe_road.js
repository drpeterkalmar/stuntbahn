// Probe: ws.min.js in a vm sandbox laden und die Fahrbahn-Erzeugung te() vermessen (nur lesen)
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync('/home/hermes/dev/fastfable-ref/ws.min.js', 'utf8');
const ctx = { console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, ArrayBuffer, Map, Set, Object, Array, JSON, String, Number, parseInt, parseFloat, isNaN, Date, Error };
vm.createContext(ctx);
let t0 = Date.now();
vm.runInContext(src + '\n;this.__g={te,at,pt,ht,B,I,xt,gt,P,Qn,Ko,Vo,Uo,_o,yr,pr,wr,box,M,xa,put,La,Fa,lr:t};', ctx, { filename: 'ws.min.js' });
const G = ctx.__g;
const k = vm.runInContext('k', ctx), E = vm.runInContext('E', ctx), q = vm.runInContext('q', ctx);
console.log('init ms', Date.now() - t0, 'k', k, 'E', E, 'DS', vm.runInContext('DS', ctx), 'Ma(chunks)', vm.runInContext('Ma', ctx), 'f(chunk len)', vm.runInContext('f', ctx));
console.log('SJ', vm.runInContext('SJ', ctx), 'SB', vm.runInContext('SB', ctx), 'q', JSON.stringify(q));
console.log('ot', vm.runInContext('ot.map(function(o){return [o.kd,o.o,o.n,o.ds,o.hw,+o.L.toFixed(1),o.a,o.b]})', ctx).map(x => JSON.stringify(x)).join(' '));
t0 = Date.now();
const road = G.te();
console.log('te ms', Date.now() - t0, 'stride', road.st, 'floats', road.n, 'verts', road.vc, road.n / 7, 'idx', road.ix.length, 'tris', road.ix.length / 3);
const a = road.a;
// Klassen nach s-Wertebereich
let cls = { main: 0, fan: 0, tunnel: 0 }, flags = {};
for (let i = 0; i < road.vc; i++) {
  const s = a[7 * i + 4], fl = a[7 * i + 6];
  if (s >= 9000) cls.tunnel++; else if (s > 1975 && s < 2025 && a[7 * i + 5] == 8.7) cls.fan++; else cls.main++;
  const key = fl === 0 ? '0' : fl < 0 ? String(fl) : (fl == 1 ? '1' : '(0,0.25]');
  flags[key] = (flags[key] || 0) + 1;
}
console.log('vertex classes', JSON.stringify(cls), 'flag hist', JSON.stringify(flags));
console.log('main verts expected 7*k =', 7 * k);
function dumpRow(ti) { const r = []; for (let c = 0; c < 7; c++) { const o = 7 * (7 * ti + c); r.push(Array.from(a.slice(o, o + 7)).map(v => +v.toFixed(3))); } return r; }
for (const s of [0, 400, 1100, 2000]) { const ti = Math.round(s / 2); console.log('row s=' + s, JSON.stringify(dumpRow(ti))); }
// Vergleich mit at()
const p = G.at(400, G.pt(400)); console.log('at(400,pt)', p.map(v => +v.toFixed(3)), 'ht(400)', +G.ht(400).toFixed(3));
// Indexstruktur: erste 2 Quads
console.log('first idx', Array.from(road.ix.slice(0, 12)));
fs.writeFileSync('/tmp/probe_road.json', JSON.stringify({ k, E, q, verts: road.vc, tris: road.ix.length / 3, cls, flags }));
