#!/usr/bin/env node
/* node_check.cjs – Probe S1: Welt-Jobs ohne Browser prüfen (Node-vm, wie ff/proto/B5/custom_jobs.cjs).
   Lädt out/ws.js (gepatcht von build.mjs: B5-Prelude + S1-Prelude + Dispatcher), startet den echten Worker-Main tf() mit einem
   postMessage-Fänger und schickt die Jobs der Seite mit den echten Weltdaten aus out/world.json:
     s1land (ganzes Gelände)  -> 8 × „land“: Vertices, Dreiecke, Materialien, NaN, Index-Grenzen, Zeit
     sbchunk (alle oder --n N Kacheln) -> „stat“ + „veg“: Vertices/Dreiecke, Bytes, Zeit (Schätzung GPU-Speicher und Ladezeit)
   Aufruf: nice -n 10 node --max-old-space-size=700 ff/proto/S1/node_check.cjs [--n 6] [--json out/node_check.json] */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const OUT = path.join(__dirname, 'out');
const A = process.argv.slice(2), arg = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d);
const NMAX = +arg('--n', 1e9), JOUT = arg('--json', path.join(OUT, 'node_check.json'));
const T0 = Date.now();
const TA = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, u8: Uint8Array };
function dec(o) {
  if (!o || typeof o !== 'object') return o;
  if (Array.isArray(o)) return o.map(dec);
  if (o.b64 != null && o.dtype) { const b = Buffer.from(o.b64, 'base64'), ab = new ArrayBuffer(b.length); new Uint8Array(ab).set(b); return new TA[o.dtype](ab); }
  for (const k in o) o[k] = dec(o[k]);
  return o;
}
const W = dec(JSON.parse(fs.readFileSync(path.join(OUT, 'world.json'), 'utf8')));
const ws = fs.readFileSync(path.join(OUT, 'ws.js'), 'utf8');
const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int8Array, Int16Array, ArrayBuffer, DataView, Map, Set, Object, Array, JSON, String, Number, Boolean, Symbol, parseInt, parseFloat, isNaN, isFinite, Date, Error, TypeError, Proxy, Reflect, navigator: { userAgent: 'node' } });
let t = Date.now();
vm.runInContext(ws, ctx, { filename: 'ws.s1.js' });
const R = { wsLoadMs: Date.now() - t };
const posted = [];
ctx.postMessage = (m) => posted.push(m);
vm.runInContext('tf()', ctx);
function job(j, a) {
  posted.length = 0;
  const t1 = Date.now();
  ctx.onmessage({ data: { j, a } });
  const ms = Date.now() - t1, msgs = posted.slice(), err = msgs.find((m) => m.k === 'err');
  if (err) throw new Error('Worker-Fehler: ' + String(err.x).slice(0, 600));
  return { ms, msgs: msgs.filter((m) => m.k !== 'done') };
}
function half(hv) { const s = hv >> 15, e = (hv >> 10) & 31, f = hv & 1023; const v = e === 0 ? (f / 1024) * Math.pow(2, -14) : e === 31 ? NaN : (1 + f / 1024) * Math.pow(2, e - 15); return s ? -v : v; }
function stats(m) {
  const nv = m.n / m.pk, F = new Float32Array(m.a.buffer, m.a.byteOffset, m.n >> 2), U16 = new Uint16Array(m.a.buffer, m.a.byteOffset, m.n >> 1);
  const mats = {}, bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  let nan = 0, mx = 0;
  for (let i = 0; i < nv; i++) {
    for (let c = 0; c < 3; c++) { const v = F[8 * i + c]; if (!isFinite(v)) nan++; bb[c] = Math.min(bb[c], v); bb[c + 3] = Math.max(bb[c + 3], v); }
    if (m.k !== 'veg') { const mt = Math.round(half(U16[16 * i + 11])); mats[mt] = (mats[mt] || 0) + 1; }
  }
  for (let i = 0; i < m.ix.length; i++) mx = Math.max(mx, m.ix[i]);
  return { k: m.k, x: m.x, v: nv, t: m.ix.length / 3, bytes: m.n + 4 * m.ix.length, ixOk: mx < nv, nan, mats, bb: bb.map((v) => +v.toFixed(1)), sl: m.sl ? Array.from(m.sl) : null, qb: m.qb ? m.qb.filter(Boolean).length : 0, lod: m.lx ? m.lx.length / 3 : 0 };
}
/* Gelände */
let J = job('s1land', W.land);
R.land = { ms: J.ms, teile: J.msgs.map(stats) };
const sum = (a, k) => a.reduce((s, x) => s + x[k], 0), mh = {};
R.land.teile.forEach((p) => { for (const k in p.mats) mh[k] = (mh[k] || 0) + p.mats[k]; });
R.land.summe = { v: sum(R.land.teile, 'v'), t: sum(R.land.teile, 't'), bytes: sum(R.land.teile, 'bytes'), mats: mh, nan: sum(R.land.teile, 'nan'), ixOk: R.land.teile.every((p) => p.ixOk), teile: J.msgs.length, x: J.msgs.map((m) => m.x).join(',') };
console.log(`[s1land] ${J.msgs.length} Teile (x ${R.land.summe.x}), ${R.land.summe.v} v, ${R.land.summe.t} t, ${(R.land.summe.bytes / 1e6).toFixed(1)} MB, Materialien ${JSON.stringify(mh)}, NaN ${R.land.summe.nan}, Indizes ok ${R.land.summe.ixOk}, ${J.ms} ms`);
console.log('         Fernring (Teil 7): ' + JSON.stringify(R.land.teile[7]));
/* Kacheln */
const ids = Object.keys(W.chunks).sort((a, b) => W.chunks[b].props.length - W.chunks[a].props.length);
// zuerst die Kachel mit dem Startportal, dann die mit den meisten Objekten
const startId = ids.find((id) => W.chunks[id].props.some((p) => p.model === 'startGantry'));
const order = [startId, ...ids.filter((id) => id !== startId)].filter(Boolean).slice(0, NMAX);
R.chunks = { n: order.length, von: ids.length, ms: 0, stat: { v: 0, t: 0, bytes: 0 }, veg: { v: 0, t: 0, bytes: 0 }, fehler: [], liste: [] };
for (const id of order) {
  const D = W.chunks[id];
  try {
    J = job('sbchunk', D);
    const s = J.msgs.map(stats), st = s.find((m) => m.k === 'stat'), vg = s.find((m) => m.k === 'veg');
    R.chunks.ms += J.ms;
    for (const [k, m] of [['stat', st], ['veg', vg]]) if (m) { R.chunks[k].v += m.v; R.chunks[k].t += m.t; R.chunks[k].bytes += m.bytes; if (m.nan || !m.ixOk) R.chunks.fehler.push(id + ' ' + k + ' nan/ix'); }
    const e = { id: +id, ms: J.ms, props: D.props.length, trees: D.props.filter((p) => p.tree != null).length, st: st && { v: st.v, t: st.t, mats: st.mats, qb: st.qb, sl: st.sl }, vg: vg && { v: vg.v, t: vg.t } };
    R.chunks.liste.push(e);
    if (R.chunks.liste.length <= 3 || id === startId) console.log(`[sbchunk ${id}] ${J.ms} ms, Objekte ${e.props} (Bäume ${e.trees}), stat ${st.v} v / ${st.t} t mats ${JSON.stringify(st.mats)} qb ${st.qb} sl ${st.sl}, veg ${vg.v} v / ${vg.t} t`);
  } catch (x) {
    R.chunks.fehler.push(id + ': ' + String(x).slice(0, 300));
    console.log(`[sbchunk ${id}] FEHLER ${String(x).slice(0, 300)}`);
  }
}
console.log(`[sbchunk] ${order.length}/${ids.length} Kacheln in ${R.chunks.ms} ms: stat ${R.chunks.stat.v} v / ${R.chunks.stat.t} t (${(R.chunks.stat.bytes / 1e6).toFixed(1)} MB), veg ${R.chunks.veg.v} v / ${R.chunks.veg.t} t (${(R.chunks.veg.bytes / 1e6).toFixed(1)} MB), Fehler ${R.chunks.fehler.length}`);
R.ms = Date.now() - T0;
R.rssMB = Math.round(process.memoryUsage().rss / 1048576);
console.log(`Gesamt ${R.ms} ms, RSS ${R.rssMB} MB`);
fs.writeFileSync(JOUT, JSON.stringify(R, null, 1));
if (R.chunks.fehler.length || R.land.summe.nan || !R.land.summe.ixOk || R.land.summe.teile !== 8) process.exit(1);
