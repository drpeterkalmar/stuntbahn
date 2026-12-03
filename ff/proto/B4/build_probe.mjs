// build_probe.mjs – Prototyp B4 (F&F als Render-Backend): wendet proto/B4/patches.json auf das ORIGINAL in ff/ref an und schreibt
//   out/probe.html   entpackt wie ff/build.mjs dev.html: Hülle + <script id="ws"> + <script id="ffb"> + <script id="js"> + <script id="ffrdemo">
//                    (ffb.js VOR main: FFR.on=1 steht, bevor Rz()/Lz() laufen – siehe Kopf von ffb.js)
//   out/ws.js, out/main.js, out/ffb.js, out/ffr_demo.js   dieselben Skriptteile einzeln (für `node --check` und den Node-Beleg)
//   out/build.json   Trefferzahlen je Patch, Größen, SHA-256
// Aufruf: node ff/proto/B4/build_probe.mjs [--chain]
//   --chain  statt des Originals die bestehende Kette (src/patches.mjs + src/stunt_ws.js, wie ff/build.mjs) als Grundlage;
//            B4-Patches, deren Anker die Kette schon identisch ersetzt (Feld kette: „identisch“/„überspringen“), entfallen.
//            Ausgabe nach out_chain/ (nur Verträglichkeitsprobe, nicht für den Browser gedacht).
// Prüfung im selben Prozess (Regel: höchstens ein node-Prozess): jeder Anker genau count-mal, jeder Ersatz danach count-mal,
// Syntax aller Skriptteile und Inline-Skripte der Hülle per vm.Script (dasselbe Parsen wie `node --check`).
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const HERE = new URL('./', import.meta.url);
const FF = new URL('../../', import.meta.url);
const rd = (u) => fs.readFileSync(u, 'utf8');
const count = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
const CHAIN = process.argv.includes('--chain');
const OUT = new URL(CHAIN ? './out_chain/' : './out/', HERE);
const log = [], errs = [];

let src = { ws: rd(new URL('ref/ws.min.js', FF)), main: rd(new URL('ref/main.min.js', FF)), shell: rd(new URL('ref/shell.html', FF)) };

/* ---------- optional: bestehende Kette als Grundlage (wie ff/build.mjs, ohne package.json/pack.py) ---------- */
if (CHAIN) {
  const { patches, shellPatches } = await import(pathToFileURL(new URL('src/patches.mjs', FF).pathname).href);
  const apply = (list, key) => {
    for (const p of list) {
      const k = p.file || key;
      if (p.from) {
        const i = src[k].indexOf(p.from), j = i < 0 ? -1 : src[k].indexOf(p.to, i);
        if (count(src[k], p.from) !== 1 || j < 0) { errs.push(`Kette ${p.id}: Bereich nicht eindeutig`); continue; }
        src[k] = src[k].slice(0, i) + p.replace + src[k].slice(j + p.to.length); continue;
      }
      const want = p.count || 1, have = count(src[k], p.find);
      if (have !== want) { errs.push(`Kette ${p.id}: ${have}× statt ${want}×`); continue; }
      src[k] = src[k].split(p.find).join(typeof p.replace === 'function' ? p.replace(p.find) : p.replace);
    }
  };
  apply(patches, 'main'); apply(shellPatches, 'shell');
  src.ws += '\n;' + rd(new URL('src/stunt_ws.js', FF));
  src.shell = src.shell.replace('@VERSION@', 'chain+B4');
  log.push(`Kette: ${patches.length + shellPatches.length} Patches + src/stunt_ws.js angewendet`);
}

/* ---------- B4-Patches ---------- */
const P = JSON.parse(rd(new URL('patches.json', HERE)));
const rep = [];
for (const p of P) {
  if (CHAIN && p.kette && /identisch|überspringen/.test(p.kette)) { rep.push({ id: p.id, skip: 'Kette: ' + p.kette }); continue; }
  const k = p.file, want = p.count || 1;
  if (!src[k]) { errs.push(`${p.id}: Datei ${k} unbekannt`); continue; }
  const have = count(src[k], p.find);
  if (have !== want) { errs.push(`${p.id}: Anker ${have}× statt ${want}×`); rep.push({ id: p.id, have }); continue; }
  const before = count(src[k], p.replace);
  src[k] = src[k].split(p.find).join(p.replace);
  const after = count(src[k], p.replace);
  if (after !== before + want) errs.push(`${p.id}: Ersatz danach ${after}× (vorher ${before}×)`);
  rep.push({ id: p.id, file: k, anker: have, ersatz: after });
}

/* ---------- Zusammenbau wie ff/build.mjs (entpackt) ---------- */
const ffb = rd(new URL('ffb.js', HERE)), demo = rd(new URL('ffr_demo.js', HERE));
const parts = { ws: src.ws, main: src.main, ffb, ffr_demo: demo };
for (const [n, s] of Object.entries(parts)) if (/<\/script/i.test(s)) errs.push('</script in ' + n);
if (count(src.shell, '<!--@SCRIPTS@-->') !== 1) errs.push('Marke <!--@SCRIPTS@--> fehlt in der Hülle');
const html = src.shell.replace('<!--@SCRIPTS@-->', () =>
  '<script id="ws">' + src.ws + '</script><script id="ffb">' + ffb + '</script><script id="js">' + src.main + '</script><script id="ffrdemo">' + demo + '</script>');

/* ---------- Syntax: alle Skriptteile + alle Inline-Skripte der fertigen Seite ---------- */
const syn = {};
for (const [n, s] of Object.entries(parts)) {
  try { new vm.Script(s, { filename: n + '.js' }); syn[n] = 'ok'; } catch (e) { syn[n] = String(e); errs.push(`Syntax ${n}: ${e}`); }
}
let ni = 0;
for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (/type="(importmap|application\/json)"/.test(m[1])) continue;
  ni++;
  try { new vm.Script(m[2], { filename: 'inline' + ni }); } catch (e) { errs.push(`Syntax Inline-Skript ${ni} (${m[1].trim()}): ${e}`); }
}
syn.inline = ni + ' Inline-Skripte geparst';

/* ---------- Ausgabe ---------- */
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const info = { modus: CHAIN ? 'Kette + B4' : 'Original + B4', patches: rep, syntax: syn, fehler: errs, log,
  dateien: { 'probe.html': [html.length, sha(html)], 'ws.js': [src.ws.length, sha(src.ws)], 'main.js': [src.main.length, sha(src.main)], 'ffb.js': [ffb.length, sha(ffb)], 'ffr_demo.js': [demo.length, sha(demo)] } };
if (errs.length) { console.error(errs.join('\n')); console.error(errs.length + ' Fehler – nichts geschrieben'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(new URL('probe.html', OUT), html);
fs.writeFileSync(new URL('ws.js', OUT), src.ws);
fs.writeFileSync(new URL('main.js', OUT), src.main);
fs.writeFileSync(new URL('ffb.js', OUT), ffb);
fs.writeFileSync(new URL('ffr_demo.js', OUT), demo);
fs.writeFileSync(new URL('build.json', OUT), JSON.stringify(info, null, 1));
console.log(`ok ${info.modus}: ${rep.filter((r) => !r.skip).length} B4-Patches angewendet, ${rep.filter((r) => r.skip).length} übersprungen; probe.html ${html.length} Bytes; Syntax ${JSON.stringify(syn)}`);
for (const r of rep) console.log('  ' + (r.skip ? `${r.id} übersprungen (${r.skip})` : `${r.id} [${r.file}] Anker ${r.anker}×, Ersatz danach ${r.ersatz}×`));
