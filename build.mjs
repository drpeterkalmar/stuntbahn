// Baut index.html aus dem unveränderten Original (ref/) + Patches (src/patches.mjs) + neuen Modulen (src/*.js).
// Aufruf: node build.mjs [--check]
import fs from 'fs';
import { patches, shellPatches } from './src/patches.mjs';
const rd = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
let src = { ws: rd('./ref/ws.min.js'), main: rd('./ref/main.min.js'), shell: rd('./ref/shell.html') };
const count = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
let fail = 0;
function apply(list, key) {
  for (const p of list) {
    const k = p.file || key, want = p.count || 1, have = count(src[k], p.find);
    if (have !== want) { console.error(`PATCH FEHLT [${p.id}] in ${k}: ${have}× gefunden, ${want}× erwartet`); fail++; continue; }
    src[k] = src[k].split(p.find).join(typeof p.replace === 'function' ? p.replace(p.find) : p.replace);
  }
}
apply(patches, 'main'); apply(shellPatches, 'shell');
const add = f => fs.existsSync(new URL(f, import.meta.url)) ? rd(f) : '';
// Neue Module: stunt_ws.js läuft überall, wo ws läuft (Hauptthread, Render-Worker, Welt-Worker); stunt_main.js nach /*@RW*/ (Hauptthread + Render-Worker).
const wsAdd = add('./src/stunt_ws.js'), mainAdd = add('./src/stunt_main.js');
let ws = src.ws + (wsAdd ? '\n;' + wsAdd : '');
let main = src.main;
if (mainAdd) {
  if (count(main, '/*@MAINADD@*/') !== 1) { console.error('Marke /*@MAINADD@*/ fehlt (Patch nötig)'); fail++; }
  main = main.replace('/*@MAINADD@*/', mainAdd);
}
for (const [n, s] of [['ws', ws], ['main', main]]) if (/<\/script/i.test(s)) { console.error('</script in ' + n); fail++; }
if (fail) { console.error(fail + ' Fehler – nichts geschrieben'); process.exit(1); }
const html = src.shell.replace('<!--@SCRIPTS@-->', () => '<script id="ws">' + ws + '</script><script id="js">' + main + '</script>');
if (!process.argv.includes('--check')) fs.writeFileSync(new URL('./index.html', import.meta.url), html);
console.log('ok', patches.length + shellPatches.length, 'Patches,', html.length, 'Bytes');
