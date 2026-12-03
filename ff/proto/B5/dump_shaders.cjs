// B5: Shader-Quelltexte aus main.min.js gewinnen (nur lesen). Lädt ws.min.js (für O, W, _ usw.) und den
// Shader-Abschnitt von main.min.js ('var gl,' .. 'function Lc(t,r){') in einen vm-Kontext und schreibt jedes
// Programm (VS/FS) umgebrochen an ; { } nach ff/proto/B5/shaders/. Aufruf:
//   nice -n 10 node --max-old-space-size=700 ff/proto/B5/dump_shaders.cjs
const fs = require('fs'), vm = require('vm'), path = require('path');
const REF = path.join(__dirname, '..', '..', 'ref');
const OUT = path.join(__dirname, 'shaders');
const ws = fs.readFileSync(path.join(REF, 'ws.min.js'), 'utf8');
const mn = fs.readFileSync(path.join(REF, 'main.min.js'), 'utf8');
const a = mn.indexOf('var gl,'), b = mn.indexOf('function Lc(t,r){');
if (mn.split('var gl,').length !== 2 || mn.split('function Lc(t,r){').length !== 2) throw new Error('Marker nicht eindeutig');
const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int8Array, Int16Array, ArrayBuffer, Map, Set, Object, Array, JSON, String, Number, parseInt, parseFloat, isNaN, Date, Error });
const t0 = Date.now();
vm.runInContext(ws, ctx, { filename: 'ws.min.js' });
vm.runInContext(mn.slice(a, b), ctx, { filename: 'main.min.js[shader]' });
console.log('geladen in', Date.now() - t0, 'ms');
// Programme wie in Lc() (main.js:7169-7212), Bs=1 (WEBGL_provoking_vertex vorhanden)
const P = {
  st: ['gi', 'xi'], rd: ['Li', 'qi'], vg: ['Wi', '_i'], sk: ['li', 'ui'], sh: ['Hi', 'Gi'], shv: ['Vi', 'Ki'], stz: ['gi', 'Gi'],
  pt: ['Yi', 'Xi'], ms: ['Qi', '$i'], mu: ['fi', 'Zi'], gw: ['Ji', 'ts'], rn: ['as', 'ns'], ao: ['fi', 'os'], aob: ['fi', 'fs'],
  ssr: ['fi', 'is'], taa: ['fi', 'us'], tm: ['fi', 'hs'], tn: ['fi', 'vs'], mb: ['fi', 'ps'], bd: ['fi', 'Ms'], bu: ['fi', 'bs'],
  fin: ['fi', 'gs'], tks: ['di', 'mi'], tkd: ['fi', 'Mi'], lb: ['Li', 'Ni'], sky: ['fi', 'ci'],
};
function brk(s) {
  // an ; { } umbrechen, Einrückung nach Klammertiefe
  let out = '', d = 0, line = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\n') { if (line.trim()) out += '  '.repeat(d) + line.trim() + '\n'; line = ''; continue; }
    line += ch;
    if (ch === '{' || ch === ';' || ch === '}') {
      if (ch === '}') { d = Math.max(0, d - 1); }
      if (!(ch === ';' && /for\s*\([^)]*$/.test(line))) { out += '  '.repeat(ch === '{' ? d : d) + line.trim() + '\n'; line = ''; }
      if (ch === '{') d++;
    }
  }
  if (line.trim()) out += line.trim() + '\n';
  return out;
}
fs.mkdirSync(OUT, { recursive: true });
const sum = [];
for (const [k, [vs, fsn]] of Object.entries(P)) {
  let V, F;
  try { V = vm.runInContext(vs, ctx); F = vm.runInContext(fsn, ctx); } catch (e) { sum.push(k + ' FEHLER ' + e.message); continue; }
  fs.writeFileSync(path.join(OUT, k + '.vs.glsl'), brk(V));
  fs.writeFileSync(path.join(OUT, k + '.fs.glsl'), brk(F));
  sum.push(`${k}: VS ${vs} ${V.length} Z., FS ${fsn} ${F.length} Z.`);
}
// kursgebundene Tabellen aus ws, wie sie in den Road-Shader eingesetzt werden
const tabs = vm.runInContext('({O:typeof O=="object"?O:null,W:typeof W=="object"?W:null,_:typeof _=="object"?_:null,Si:Si,zi:zi,Pi:Pi,SJ:SJ,SB:SB,E:E,q:q})', ctx);
fs.writeFileSync(path.join(OUT, 'road_tables.json'), JSON.stringify(tabs, null, 1));
console.log(sum.join('\n'));
