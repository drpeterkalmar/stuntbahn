#!/usr/bin/env node
// ff/proto/S4/build.mjs – Bauskript der F&F-Seite für ?ff=1 (Etappe S4a „Mitfahrer“): wie ff/proto/S3/build.mjs (S1-Bau mit
// Patch-Kette B4 + B5 + S1 auf das Original ff/ref/*, ohne Welt), aber mit dem Treiber s3.js + s4.js (Überblendung je Auto
// für das Geisterauto, Zähler). Der zusammengesetzte Treiber liegt als ff/proto/S4/out/s4.js (Zwischenstand, nicht im Repo);
// die Seite ff/proto/S4/out/index.html lädt das Spiel zur Laufzeit (mit git add -f eingecheckt, ff/PROBE_DATEIEN.txt).
// Aufruf (Repo-Wurzel): nice -n 10 node --max-old-space-size=700 ff/proto/S4/build.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const OUT = path.join(HERE, 'out');
fs.mkdirSync(OUT, { recursive: true });
const s3 = fs.readFileSync(path.join(ROOT, 'ff', 'proto', 'S3', 's3.js'), 'utf8'), s4 = fs.readFileSync(path.join(HERE, 's4.js'), 'utf8');
// S4b: Effekte (Reifenspuren, Qualm/Staub, Funken aus den klassik-Zuständen) – ff/proto/S4/s4b.js hinter s4.js
const s4b = fs.readFileSync(path.join(HERE, 's4b.js'), 'utf8');
for (const [n, t] of [['s3.js', s3], ['s4.js', s4], ['s4b.js', s4b]]) if (/<\/script/i.test(t)) throw new Error(n + ' enthält ein schließendes Skript-Tag');
const treiber = path.join(OUT, 's4.js');
fs.writeFileSync(treiber, s3 + '\n' + s4 + '\n' + s4b);
execFileSync(process.execPath, ['--max-old-space-size=700', path.join(ROOT, 'ff', 'proto', 'S1', 'build.mjs'), '--ohne-welt', '--out', OUT,
  '--treiber', treiber, '--titel', 'Stuntbahn S4 – F&amp;F-Zeichner für klassik (?ff=1): jede Strecke, Mitfahrer, Effekte', ...process.argv.slice(2)], { cwd: ROOT, stdio: 'inherit' });
