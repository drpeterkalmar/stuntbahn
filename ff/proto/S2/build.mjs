#!/usr/bin/env node
// ff/proto/S2/build.mjs – Bauskript der F&F-Seite für den Schalter ?ff=1 von Stuntbahn klassik (Probe S2 „fahrbar“).
// Baut mit dem S1-Bau (ff/proto/S1/build.mjs: klassik-Export → Weltdaten world.json, Patch-Kette B4 + B5 + S1 auf das
// Original ff/ref/*) die Seite ff/proto/S2/out/index.html, aber mit dem Treiber ff/proto/S2/s2.js statt s1.js: kein eigener
// Bildtakt, klassik ruft je Bild S2.frame(...) (src/ff/ffmodus.js lädt die Seite als iframe).
// Danach (ohne --ohne-probe) die Node-Probe ff/proto/S2/node_check.mjs gegen die frische world.json.
// Aufruf (Repo-Wurzel): nice -n 10 node --max-old-space-size=700 ff/proto/S2/build.mjs [--ohne-probe] [weitere S1-Schalter, z. B. --baeume 160]
// Die Strecke ist fest 4711-2-gp (Seed 4711, Schwierigkeit 2, Gelände, Generator 3); klassik lädt im ff-Modus genau diese
// (index.html: Standardwerte für ?ff=1).
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const ohneProbe = argv.includes('--ohne-probe');
const extra = argv.filter((a) => a !== '--ohne-probe');
const node = (args) => execFileSync(process.execPath, ['--max-old-space-size=700', ...args], { cwd: ROOT, stdio: 'inherit' });
node([path.join(ROOT, 'ff', 'proto', 'S1', 'build.mjs'), '--seed', '4711', '--diff', '2', '--g', '--out', path.join(HERE, 'out'),
  '--treiber', path.join(HERE, 's2.js'), '--titel', 'Stuntbahn S2 – F&amp;F-Zeichner für klassik (?ff=1)', ...extra]);
if (!ohneProbe) node([path.join(HERE, 'node_check.mjs'), '--welt', path.join(HERE, 'out', 'world.json')]);
