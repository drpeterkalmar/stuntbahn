// Validierung der Einhaengepunkte auf der Scratch-Kopie (nicht am Original).
// Aufruf: node verify_hooks.js <orig|A|B>
//  orig: unveraendertes ws.min.js;  A: cuts+loop;  B: bump
const fs = require('fs'), vm = require('vm');
const mode = process.argv[2] || 'orig';
let src = fs.readFileSync(mode === 'orig' ? '/home/hermes/dev/fastfable-ref/ws.min.js'
  : require('path').join(__dirname, 'ws.ffx.min.js'), 'utf8');
if (mode === 'A') src = src.replace('cuts:[],', 'cuts:[[3400,3440]],').replace('loops:[],', 'loops:[{s:3500,r:9,w:4,shift:6}],');
if (mode === 'B') src = src.replace('bumps:[],', 'bumps:[[3200,3300,3]],');
const ctx = { console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, ArrayBuffer, Map, Set, Object, Array, JSON, String, Number, parseInt, parseFloat, isNaN, Date, Error };
vm.createContext(ctx);
vm.runInContext(src + '\n;this.__g={te,Qn,Ko,ht,at,hr,pt,X:X};', ctx, { filename: 'ws' });
const G = ctx.__g, out = { mode };
const road = G.te();
out.road = { verts: road.vc, tris: road.ix.length / 3 };
// Fahrbahn-Hoehe an der Bump-Stelle (Mittellinie, Vertex der Mittelspalte r=3)
const row = Math.round(3250 / 2), off = 7 * (7 * row + 3);
out.ht3250 = +G.ht(3250).toFixed(3); out.roadVertexY3250 = +road.a[off + 1].toFixed(3);
out.terrain3250_lat12 = (() => { const p = G.at(3250, 12); return +G.hr(p[0], p[2]).toFixed(3); })();
out.guardrailX3420 = [G.X(3420, -1) ? 1 : 0, G.X(3420, 1) ? 1 : 0];
if (mode !== 'B') {
  const r = G.Qn(29), B = r.B;
  const hist = {}; for (let i = 0; i < B.n / 12; i++) { const m = B.a[12 * i + 9]; hist[m] = (hist[m] || 0) + 1; }
  out.chunk29 = { verts: B.n / 12, tris: B.ix.length / 3, sl: B.sl, matHist: hist };
  const msgs = [];
  G.Ko('chunk', 29, (k, p, x) => { if (k === 'stat') msgs.push({ k, bytes: p.n, verts: p.n / 32, tris: p.ix.length / 3, lodTris: p.lx.length / 3, qb: p.qb.map(q => q ? { y: q.y.map(v => +v.toFixed(1)) } : null) }); });
  out.msg = msgs[0];
}
console.log(JSON.stringify(out));
