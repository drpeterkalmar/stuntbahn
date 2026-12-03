// Baut index.html aus dem unveränderten Original (ref/) + Patches (src/patches.mjs) + neuen Modulen (src/*.js).
// Aufruf: node build.mjs [--check]   → dev.html (entpackt) + index.html (gepackt) + sw.js (Inhalts-Hash der index.html)
// Die Versionsnummer steht in package.json und erscheint in der Fußzeile des Startbilds.
import fs from 'fs';
import { patches, shellPatches } from './src/patches.mjs';
const rd = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
let src = { ws: rd('./ref/ws.min.js'), main: rd('./ref/main.min.js'), shell: rd('./ref/shell.html') };
const count = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
let fail = 0;
function apply(list, key) {
  for (const p of list) {
    const k = p.file || key;
    if (p.from) { // Bereichs-Patch: alles von der (eindeutigen) Marke `from` bis einschließlich der nächsten Marke `to` ersetzen
      const i = src[k].indexOf(p.from), j = i < 0 ? -1 : src[k].indexOf(p.to, i);
      if (count(src[k], p.from) !== 1 || j < 0) { console.error(`PATCH FEHLT [${p.id}] in ${k}: Bereich nicht eindeutig`); fail++; continue; }
      src[k] = src[k].slice(0, i) + p.replace + src[k].slice(j + p.to.length); continue;
    }
    const want = p.count || 1, have = count(src[k], p.find);
    if (have !== want) { console.error(`PATCH FEHLT [${p.id}] in ${k}: ${have}× gefunden, ${want}× erwartet`); fail++; continue; }
    src[k] = src[k].split(p.find).join(typeof p.replace === 'function' ? p.replace(p.find) : p.replace);
  }
}
apply(patches, 'main'); apply(shellPatches, 'shell');
const version = JSON.parse(rd('./package.json')).version;
if (count(src.shell, '@VERSION@') !== 1) { console.error('Marke @VERSION@ fehlt in der Hülle (Patch T3)'); fail++; }
src.shell = src.shell.replace('@VERSION@', version);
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
console.log('ok', patches.length + shellPatches.length, 'Patches,', html.length, 'Bytes (dev.html, entpackt), Version', version);
if (!process.argv.includes('--check')) {
  // dev.html = entpackt (Tests, Fehlersuche); index.html = gepackt wie das Original (LZMA im Entpacker-Skript), das geht live
  fs.writeFileSync(new URL('./dev.html', import.meta.url), html);
  const { execFileSync } = await import('node:child_process');
  const dir = new URL('.', import.meta.url).pathname;
  process.stdout.write(execFileSync('python3', [dir + 'tools/pack.py', dir + 'dev.html', dir + 'index.html']).toString());
  // Service-Worker: Cache-Name aus dem Inhalts-Hash der ausgelieferten Seite – jede neue Fassung löst den alten Cache ab
  const { createHash } = await import('node:crypto');
  const hash = createHash('sha256').update(fs.readFileSync(new URL('./index.html', import.meta.url))).digest('hex').slice(0, 10);
  const sw = rd('./src/sw.js');
  if (count(sw, '@HASH@') !== 1) { console.error('Marke @HASH@ fehlt in src/sw.js'); process.exit(1); }
  fs.writeFileSync(new URL('./sw.js', import.meta.url), sw.replace('@HASH@', hash));
  console.log('sw.js', hash);
}
