#!/usr/bin/env node
// ff/proto/S3/build.mjs – Bauskript der F&F-Seite für den Schalter ?ff=1 von Stuntbahn klassik (Etappe S3 „jede Strecke“).
// Baut mit dem S1-Bau (ff/proto/S1/build.mjs: Patch-Kette B4 + B5 + S1 auf das Original ff/ref/*) die Seite
// ff/proto/S3/out/index.html mit dem Treiber ff/proto/S3/s3.js, aber OHNE Welt (--ohne-welt): Die Welt rechnet das Spiel zur
// Laufzeit aus der geladenen Strecke (src/ff/ffweltworker.js) und schickt sie der Seite (S3.welt per postMessage).
// Aufruf (Repo-Wurzel): nice -n 10 node --max-old-space-size=700 ff/proto/S3/build.mjs
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
execFileSync(process.execPath, ['--max-old-space-size=700', path.join(ROOT, 'ff', 'proto', 'S1', 'build.mjs'), '--ohne-welt', '--out', path.join(HERE, 'out'),
  '--treiber', path.join(HERE, 's3.js'), '--titel', 'Stuntbahn S3 – F&amp;F-Zeichner für jede klassik-Strecke (?ff=1)', ...process.argv.slice(2)], { cwd: ROOT, stdio: 'inherit' });
