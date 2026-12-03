// B5: Verträglichkeit der B5-Anker mit der bestehenden Remix-Kette (src/patches.mjs) prüfen – nur im Speicher,
// schreibt nichts außer der Ausgabe. Aufruf: node ff/proto/B5/check_chain.mjs
import fs from 'fs';
import vm from 'vm';
import { patches } from '../../src/patches.mjs';
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const src = { ws: rd('../../ref/ws.min.js'), main: rd('../../ref/main.min.js') };
const count = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
let fail = 0;
for (const p of patches) {
  const k = p.file || 'main';
  if (!src[k] || p.from) continue; // Hüllen-Patches (shell) nicht nötig
  const have = count(src[k], p.find);
  if (have !== (p.count || 1)) { console.log('Remix-Patch', p.id, 'in', k, have, 'x (Hülle/anderer Stand)'); continue; }
  src[k] = src[k].split(p.find).join(typeof p.replace === 'function' ? p.replace(p.find) : p.replace);
}
const b5 = JSON.parse(rd('./patches.json'));
const res = [];
for (const P of b5) {
  const ref = count(rd(P.file === 'ws' ? '../../ref/ws.min.js' : '../../ref/main.min.js'), P.find), nachKette = count(src[P.file], P.find);
  res.push(`${P.id}: ref ${ref}x, nach Remix-Kette ${nachKette}x`);
  if (nachKette === 1) src[P.file] = src[P.file].split(P.find).join(P.replace); else fail++;
}
// zusätzlich: Syntax der Kombination (Remix + B5); stunt_ws.js wird wie in build.mjs angehängt
const wsAll = src.ws + '\n;' + rd('../../src/stunt_ws.js');
new vm.Script(wsAll, { filename: 'ws.remix+b5' });
new vm.Script(src.main, { filename: 'main.remix+b5' });
console.log(res.join('\n'));
console.log(fail ? fail + ' B5-Anker nach der Remix-Kette nicht eindeutig' : 'alle B5-Anker auch nach der Remix-Kette genau 1x; Syntax Remix+B5 ok');
