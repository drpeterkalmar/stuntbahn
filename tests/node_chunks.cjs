// Baut die Chunks mit Stunts in Node (wie im Welt-Worker) und zählt, was dazukommt. Aufruf: node tests/node_chunks.cjs
const fs = require('fs'), vm = require('vm'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf('<script id="ws">') + 16, b = html.indexOf('</script>', a);
const src = html.slice(a, b), orig = fs.readFileSync(path.join(__dirname, '..', 'ref', 'ws.min.js'), 'utf8');
function load(s) { const ctx = { console }; vm.createContext(ctx); vm.runInContext(s + '\n;this.__g={Qn:Qn,FFS:typeof FFS!="undefined"?FFS:[]};', ctx, { filename: 'ws.js' }); return ctx.__g; }
const N = load(src), O = process.argv.includes('--vgl') ? load(orig) : null;
let bad = 0;
for (const S of N.FFS) {
  const c = Math.floor(S.a / 120), t0 = Date.now(), r = N.Qn(c), B = r.B, st = B.st, nv = B.n / st;
  let ymax = -1e9, nan = 0; for (let i = 0; i < B.n; i++) if (!isFinite(B.a[i])) nan++;
  for (let i = 0; i < nv; i++) ymax = Math.max(ymax, B.a[st * i + 1]);
  let line = `${S.k} @${S.a} → Chunk ${c}: ${nv} Vertices, ${B.ix.length / 3} Dreiecke, yMax ${ymax.toFixed(1)}, NaN ${nan}, ${Date.now() - t0} ms`;
  if (O) { const o = O.Qn(c).B; line += `  (Original: ${o.n / o.st} V, ${o.ix.length / 3} D → +${nv - o.n / o.st} V, +${(B.ix.length - o.ix.length) / 3} D)`; }
  console.log(line); if (nan) bad++;
}
process.exit(bad ? 1 : 0);
