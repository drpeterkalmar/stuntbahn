// B5: Baum-Typen des Original-Verteilers vermessen (über sbTree aus dem B5-Prelude, Patch W0 aus patches.json).
// Je Typ 0..38: Statik (Stamm/Äste, pr(12)) und Vegetation (Laub, pr(11)) – Vertices, Dreiecke, Höhe, Kronen-Ø, Materialien.
// Aufruf: nice -n 10 node --max-old-space-size=700 ff/proto/B5/probe_trees.cjs [out.json]
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const REF = path.join(__dirname, '..', '..', 'ref');
const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'patches.json'), 'utf8')).find((p) => p.id === 'W0');
let ws = fs.readFileSync(path.join(REF, 'ws.min.js'), 'utf8');
if (ws.split(P.find).length !== 2) throw new Error('W0-Anker nicht eindeutig');
ws = ws.replace(P.find, P.replace);
const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int8Array, Int16Array, ArrayBuffer, DataView, Map, Set, Object, Array, JSON, String, Number, Boolean, Symbol, parseInt, parseFloat, isNaN, isFinite, Date, Error, TypeError, Proxy, Reflect, navigator: { userAgent: 'node' } });
const t0 = Date.now();
vm.runInContext(ws, ctx);
vm.runInContext('we=function(){return 0};Mr=[]', ctx); // ebener Boden y=0 für Helfer, die we(x,z) fragen
const tLoad = Date.now() - t0, out = [];
function meas(B, st) {
  const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], mats = {};
  for (let i = 0; i < B.vc; i++) {
    for (let c = 0; c < 3; c++) { const v = B.a[st * i + c]; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
    if (st === 12) { const m = B.a[12 * i + 9]; mats[m] = (mats[m] || 0) + 1; }
  }
  return { v: B.vc, t: B.ix.length / 3, h: +(bb[4] - Math.min(0, bb[1])).toFixed(2), d: +Math.max(bb[3] - bb[0], bb[5] - bb[2]).toFixed(2), mats };
}
for (let ty = 0; ty <= 38; ty++) {
  for (const lod of [0, 2]) {
    const r = vm.runInContext(`(function(){var B=new pr(12),V=new pr(11),q=Oa;Oa=1;try{sbTree(B,V,h(4711+${ty}),0,0,0,${ty},1,${lod})}catch(e){Oa=q;return {err:String(e.message).slice(0,80)}}Oa=q;return {B:B,V:V}})()`, ctx);
    if (r.err) { out.push({ ty, lod, err: r.err }); continue; }
    out.push({ ty, lod, stat: meas(r.B, 12), veg: meas(r.V, 11) });
  }
}
for (const o of out) console.log(`Typ ${o.ty} lod ${o.lod}: ` + (o.err ? 'Fehler ' + o.err : `Statik v ${o.stat.v} t ${o.stat.t} mats ${JSON.stringify(o.stat.mats)} | Laub v ${o.veg.v} t ${o.veg.t} | Höhe ${Math.max(o.stat.h, o.veg.h)} m Ø ${Math.max(o.stat.d, o.veg.d)} m`));
console.log('ws geladen in', tLoad, 'ms');
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ tLoad, out }));
