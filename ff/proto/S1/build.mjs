#!/usr/bin/env node
// ff/proto/S1/build.mjs – Probe S1 „Erstes Bild“: eine klassik-Strecke im F&F-Renderer (Fremdmodus B4 + Welt-Jobs B5 + S1).
//
// Schritte:
//   1. klassik-Strecke exportieren: ff/proto/B2/dump.mjs (--seed/--diff/--g …) -> out/track.json (+ track.stats.json)
//   2. Export -> Weltdaten out/world.json (Base64-Felder {dtype,n,comps,b64} wie der Export):
//        road   = Fahrbahn-Dreiecke für den F&F-Straßen-Shader (v7 = x,y,z,lat,s,hw,flag; s + S0), alles mit Flächen-ny >= 0,5
//        land   = Höhenraster 289² (klassik-Grafikfeld, unter ebenerdiger Fahrbahn abgesenkt und gegen die Fahrbahn-Dreiecke geprüft),
//                 Abstand zum Fahrbahnrand (Bankett), Wasser-Rechtecke, Fernring (80 m bis ±2800 m)
//        chunks = 120-m-Kacheln für den Job sbchunk: Bauwerke (klassik-Material -> F&F-Material), steile Fahrbahn (Looping) als
//                 Statik, Bäume aus platzierungen.baeume (F&F-Baumbauer), F&F-Startportal; je Kachel Höhenausschnitt hg
//        cars   = Autos auf den klassik-Startplätzen (+ eines im Looping), views = Kameras start|kurve|stunt|oben
//   3. Patch-Kette auf das ORIGINAL ff/ref/*: B4 (ff/proto/B4/patches.json, ohne B4-S3), B5 (ff/proto/B5/patches.json), S1 (unten);
//      jeder Anker wird im jeweils aktuellen Text gezählt (muss genau 1× stehen), der Ersatz danach ebenso.
//   4. out/index.html: Hülle + <script id="sbwd"> (SBWD VOR main) + #ws + #ffb (B4 unverändert) + #js (main) + #s1 (Treiber);
//      alle Inline-Skripte werden geparst (vm.Script). Dazu out/build.json (Zahlen, Prüfungen).
//
// Aufruf: node ff/proto/S1/build.mjs [--seed 4711] [--diff 2] [--g | --flach | --3d | --demo] [--export vorhandener.json]
//         [--baeume 160 (max. Abstand der Bäume zur Fahrlinie, m)] [--out ordner] [--ohne-welt (nur die Seite, S3)]
// S3: Schritt 2 (Welt) steht in src/ff/ffwelt.js, der Export in src/ff/ffexport.js (dump.mjs); hier nur noch Datei-Ein-/Ausgabe.
// Auf dem Server: nice -n 10 node --max-old-space-size=700 ff/proto/S1/build.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { baueWelt } from '../../../src/ff/ffwelt.js';   // S3: Welt-Teil als gemeinsames Modul (auch im Browser-Worker)

const T00 = Date.now();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FF = path.resolve(HERE, '..', '..');
const argv = process.argv.slice(2);
const has = (k) => argv.includes(k);
const val = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const OPT = {
  seed: +val('--seed', 4711), diff: +val('--diff', 2),
  art: has('--demo') ? 'demo' : has('--flach') ? 'flach' : has('--3d') ? '3d' : 'g',
  exp: val('--export'), out: path.resolve(val('--out', path.join(HERE, 'out'))),
  treeMax: +val('--baeume', 160),
  // S2: anderer Seitentreiber (Inline-Skript-Id = Dateiname ohne Endung) und Titel; Standard = Probe S1 (s1.js)
  treiber: path.resolve(val('--treiber', path.join(HERE, 's1.js'))), titel: val('--titel', 'Stuntbahn S1 – klassik-Strecke im F&amp;F-Renderer'),
  ohneWelt: has('--ohne-welt'), // S3: nur die Seite bauen (Welt kommt zur Laufzeit als Daten)
  S0: 1000, // Versatz der Bahnmeter s für den F&F-Straßen-Shader (B5 §2.4: Abstand zur Rest-Logik nahe s = 0)
  NY_RD: 0.5, // Fahrbahn-Dreiecke mit Flächen-ny >= 0,5 (<= 60°) -> Straßen-Shader, steilere (Looping) -> Statik
};
fs.mkdirSync(OPT.out, { recursive: true });
const LOG = [], ERR = [];
const log = (...a) => { const s = a.join(' '); LOG.push(s); console.log(s); };

/* =========================================================================================================== 1. Export */
const expFile = OPT.exp ? path.resolve(OPT.exp) : path.join(OPT.out, 'track.json');
if (!OPT.exp && !OPT.ohneWelt) {
  const a = ['--max-old-space-size=600', path.join(FF, 'proto', 'B2', 'dump.mjs'), '--seed', String(OPT.seed), '--diff', String(OPT.diff)];
  if (OPT.art === 'g') a.push('--g'); else if (OPT.art === '3d') a.push('--3d'); else if (OPT.art === 'demo') a.push('--demo');
  a.push('--export', expFile);
  const win = process.platform === 'win32';
  const t0 = Date.now();
  const st = execFileSync(win ? process.execPath : 'nice', win ? a : ['-n', '10', process.execPath, ...a], { maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'inherit'] });
  fs.writeFileSync(path.join(OPT.out, 'track.stats.json'), st);
  log(`dump.mjs: ${expFile} (${(fs.statSync(expFile).size / 1e6).toFixed(1)} MB) in ${Date.now() - t0} ms`);
}
let X = null, world = null, worldTxt = null, RW = null;
const TA = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array };
function arr(o) { const b = Buffer.from(o.b64, 'base64'), ab = new ArrayBuffer(b.length); new Uint8Array(ab).set(b); return new TA[o.dtype](ab); }
function enc(t, comps) {
  const dtype = t instanceof Float32Array ? 'f32' : t instanceof Uint32Array ? 'u32' : t instanceof Int32Array ? 'i32' : t instanceof Uint16Array ? 'u16' : 'u8';
  return { dtype, n: comps ? t.length / comps : t.length, comps: comps || 1, b64: Buffer.from(t.buffer, t.byteOffset, t.byteLength).toString('base64') };
}
// Export-Datei -> Typed Arrays (alle Base64-Felder {dtype, b64} auf einmal; die Rechnung liest dieselben Werte)
function decDeep(o) {
  if (Array.isArray(o)) return o.map(decDeep);
  if (o && typeof o === 'object') { if (o.b64 != null && o.dtype) return arr(o); const r = {}; for (const k in o) r[k] = decDeep(o[k]); return r; }
  return o;
}
function encDeep(o) {
  if (ArrayBuffer.isView(o)) return enc(o);
  if (Array.isArray(o)) return o.map(encDeep);
  if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = encDeep(o[k]); return r; }
  return o;
}
if (!OPT.ohneWelt) {
  X = decDeep(JSON.parse(fs.readFileSync(expFile, 'utf8')));
  /* ======================================================================== 2. Welt (src/ff/ffwelt.js, Abschnitte 2a–2d) */
  RW = baueWelt(X, { S0: OPT.S0, NY_RD: OPT.NY_RD, treeMax: OPT.treeMax, ansichten: true, log });
  ERR.push(...RW.fehler);
  world = RW.welt;
  worldTxt = JSON.stringify(encDeep(world));
  fs.writeFileSync(path.join(OPT.out, 'world.json'), worldTxt);
  log(`world.json: ${(worldTxt.length / 1e6).toFixed(2)} MB`);
}

/* ===================================================================================== 3. Patch-Kette B4 + B5 + S1 */
const rd = (p) => fs.readFileSync(p, 'utf8');
const count = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
const src = { ws: rd(path.join(FF, 'ref', 'ws.min.js')), main: rd(path.join(FF, 'ref', 'main.min.js')), shell: rd(path.join(FF, 'ref', 'shell.html')) };
const SBQ = '"object"==typeof SBWD&&SBWD';
const S1JOBS = rd(path.join(HERE, 's1_jobs.js'));
const S1P = [
  { id: 'S1-W0', file: 'ws', find: '\n/*B5 Ende*/var t=function(){"use strict";', replace: '\n/*B5 Ende*/\n/*S1*/\n' + S1JOBS + '\n/*S1 Ende*/var t=function(){"use strict";',
    zweck: 'S1-Prelude (s1Land, s1LandGrid, S1K) hinter dem B5-Prelude: global im Hauptthread und in jedem Welt-Worker (Worker-Text = #ws)' },
  { id: 'S1-W1', file: 'ws', find: 'if(SBK(t,a,n));else if("road"==t)', replace: 'if(SBK(t,a,n)||S1K(t,a,n));else if("road"==t)',
    zweck: 'Job-Dispatcher Ko: Job s1land (Ergebnis als 8 × „land“ wie das Original)' },
  { id: 'S1-M1', file: 'main', find: 'step(fract(s/12.),.28)*wide', replace: 'step(fract(s/12.),.28)*wide${' + SBQ + '&&SBWD.noLanes?"*0.":""}',
    zweck: 'Straßen-Shader: gestrichelte Spur-Leitlinien bei |lat| = hw/2+0,2 (F&F: 4 Spuren bei 14,6 m) im Fremdmodus aus – Rennbahn ohne Spuren; ohne SBWD byte-gleich' },
  { id: 'S1-M2', file: 'main', find: 'if(gb>mk){mk=gb;', replace: 'if(gb${' + SBQ + '&&SBWD.noGrid?"*0.":""}>mk){mk=gb;',
    zweck: 'Straßen-Shader: F&F-Startraster-Kästen (4 Spuren, 8 m) aus; die Startlinie selbst (cq) bleibt; klassik stellt versetzt in 2 Spuren auf' },
  { id: 'S1-M3', file: 'main', find: 'e.fillText("FAST & FABLE",840,961,348)', replace: 'e.fillText("STUNTBAHN",840,961,348)',
    zweck: 'Schriftzug auf dem Startportal (Textur-Atlas, Feld gname) – wie Patch B3 der Remix-Kette src/patches.mjs' },
  { id: 'S1-M4', file: 'main', find: 'xS=[375,1150,200,880,200,460,150,400]', replace: 'xS=' + SBQ + '&&SBWD.xS||[375,1150,200,880,200,460,150,400]',
    zweck: 'Sichtweiten der Kacheln (Statik 1150 m, Vegetation 880 m, Kamera-Keil jE): im Fremdmodus aus SBWD.xS – die klassik-Welt ist 1,44 km groß, die Übersicht sieht sonst nur den halben Wald' },
  { id: 'S1-M5', file: 'main', find: 'Pi=("object"==typeof _?_:[0,0,0,0,0,0])', replace: 'Pi=(' + SBQ + '&&SBWD.noCenter?[-1,-1,-1,-1,-1,-1]:"object"==typeof _?_:[0,0,0,0,0,0])',
    zweck: 'Straßen-Shader: doppelte gelbe Mittellinie (Breiten aus dem ws-Global _ = [.045,.145,.07,.2,.55,.7], im Fremdmodus von B5 nicht erfasst) bei SBWD.noCenter aus – Rennbahn ohne Gegenverkehr. Band bei −1 m statt Breite 0: band(x,0,0,w) ergibt bei x = 0 noch 0,25 (dünne gelbe Linie, Foto s1_start_v3)' },
  { id: 'S1-S3', file: 'shell', find: '<title>Fast &amp; Fable</title>', replace: '<title>' + OPT.titel + '</title>', zweck: 'Titel (statt B4-S3)' },
];
const PB4 = JSON.parse(rd(path.join(FF, 'proto', 'B4', 'patches.json'))).filter((p) => p.id !== 'B4-S3');
const PB5 = JSON.parse(rd(path.join(FF, 'proto', 'B5', 'patches.json')));
const rep = [];
for (const [grp, list] of [['B4', PB4], ['B5', PB5], ['S1', S1P]]) for (const p of list) {
  const k = p.file, want = p.count || 1, have = count(src[k], p.find);
  if (have !== want) { ERR.push(`${p.id}: Anker ${have}× statt ${want}× in ${k}`); rep.push({ id: p.id, grp, file: k, anker: have }); continue; }
  const before = count(src[k], p.replace);
  src[k] = src[k].split(p.find).join(p.replace);
  const after = count(src[k], p.replace);
  if (after !== before + want) ERR.push(`${p.id}: Ersatz danach ${after}× (vorher ${before}×)`);
  rep.push({ id: p.id, grp, file: k, anker: have, ersatz: after });
}
log(`Patches: ${rep.filter((r) => r.ersatz).length}/${rep.length} angewendet (B4 ${PB4.length}, B5 ${PB5.length}, S1 ${S1P.length})`);
if (path.basename(OPT.treiber) === 's1.js') fs.writeFileSync(path.join(HERE, 'patches.json'), JSON.stringify(S1P.map((p) => ({ id: p.id, file: p.file, find: p.find, replace: p.id === 'S1-W0' ? '(Text von ff/proto/S1/s1_jobs.js zwischen /*S1*/ und /*S1 Ende*/)' : p.replace, count: 1, zweck: p.zweck })), null, 1) + '\n');

/* ======================================================================================== 4. Seite */
const SBWD = { rd: [-1e5, -1e5], sl: world ? world.sbwd.startS - 68 : 0, O: [], W: [], noBr: 1, far: 0, noLanes: 1, noGrid: 1, noCenter: 1, xS: [375, 2000, 200, 1600, 200, 460, 150, 400], chunks: {} };
const sbwdTxt = '/* S1: SBWD muss VOR main.min.js stehen (Shader-Templates und Uniform-Caches, B5 §7). sl = Startlinie (klassik start.s + S0) − 68.\n' +
  '   URL-Schalter (wirken beim Laden, weil die Shader-Templates dann ausgewertet werden): spuren=1 Leitlinien, mitte=1 gelbe Mittellinie, raster=1 F&F-Startraster */\n' +
  'var SBWD=' + JSON.stringify(SBWD) + ';\n(function(q){/[?&]spuren=1/.test(q)&&(SBWD.noLanes=0);/[?&]mitte=1/.test(q)&&(SBWD.noCenter=0);/[?&]raster=1/.test(q)&&(SBWD.noGrid=0);})(location.search);';
const ffb = rd(path.join(FF, 'proto', 'B4', 'ffb.js')), s1 = rd(OPT.treiber), TID = path.basename(OPT.treiber).replace(/\.[^.]+$/, '');
const parts = { sbwd: sbwdTxt, ws: src.ws, ffb, main: src.main, [TID]: s1 };
for (const [n, s] of Object.entries(parts)) if (/<\/script/i.test(s)) ERR.push('</script in ' + n);
if (count(src.shell, '<!--@SCRIPTS@-->') !== 1) ERR.push('Marke <!--@SCRIPTS@--> fehlt in der Hülle');
const html = src.shell.replace('<!--@SCRIPTS@-->', () =>
  '<script id="sbwd">' + sbwdTxt + '</script><script id="ws">' + src.ws + '</script><script id="ffb">' + ffb + '</script><script id="js">' + src.main + '</script><script id="' + TID + '">' + s1 + '</script>');
const syn = {};
for (const [n, s] of Object.entries(parts)) { try { new vm.Script(s, { filename: n + '.js' }); syn[n] = 'ok'; } catch (e) { syn[n] = String(e); ERR.push(`Syntax ${n}: ${e}`); } }
let ni = 0;
for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) { if (/type="(importmap|application\/json)"/.test(m[1])) continue; ni++; try { new vm.Script(m[2], { filename: 'inline' + ni }); } catch (e) { ERR.push(`Syntax Inline-Skript ${ni} (${m[1].trim()}): ${e}`); } }
syn.inline = ni + ' Inline-Skripte geparst';
// Shader-Probe: Abschnitt mit den Shader-Templates mit und ohne SBWD auswerten, und zwar mit den Kurs-Globals des ws-Texts
// (_ Mittellinien-Breiten, W, O, E, q, U), die in der Seite vor main geladen sind – ohne sie fehlt die gelbe Mittellinie in der Probe.
// Prüft: ohne SBWD byte-gleich zum Original; mit SBWD Leitlinien, Startraster, Mittellinie, Kurs-Zonen und Überwege aus.
{
  const sec = (s) => s.slice(s.indexOf('var gl,'), s.indexOf('function Lc(t,r){'));
  let G = {};
  try {
    const cw = vm.createContext({ navigator: { userAgent: 'node' } });
    vm.runInContext(src.ws, cw, { filename: 'ws.js' });
    for (const k of ['_', 'W', 'O', 'E', 'q', 'U']) G[k] = vm.runInContext('typeof ' + k + '=="undefined"?undefined:' + k, cw);
  } catch (e) { ERR.push('Shader-Probe ws ' + e); }
  const run = (s, sb) => { const c = vm.createContext({ ...G, SBWD: sb }); vm.runInContext(sec(s), c); return c.qi; };
  try {
    const ref = run(rd(path.join(FF, 'ref', 'main.min.js')), undefined), q0 = run(src.main, undefined), q1 = run(src.main, SBWD);
    syn.shader = { wsGlobals: Object.keys(G).filter((k) => G[k] !== undefined).join(','), ohneSBWD_gleich: q0 === ref, mittellinieOhneSBWD: ref.includes('yl=BD(a,mix(mix(0.045,0.070,br)'),
      leitlinienAus: q1.includes('step(fract(s/12.),.28)*wide*0.'), rasterAus: q1.includes('if(gb*0.>mk)'), mittellinieAus: q1.includes('yl=BD(a,mix(mix(-1.000,-1.000,br),-1.000,cu),mix(mix(-1.000,-1.000,br),-1.000,cu)'),
      zonenAus: q1.includes('float cu=0.,'), randlinienOhneFenster: q1.includes('float wide=smoothstep(5.,7.,hw)*1.'), ueberwegAus: q1.includes('float xn=s-1e6;') };
    for (const k of ['ohneSBWD_gleich', 'mittellinieOhneSBWD', 'leitlinienAus', 'rasterAus', 'mittellinieAus', 'zonenAus', 'randlinienOhneFenster', 'ueberwegAus'])
      if (!syn.shader[k]) ERR.push('Shader-Probe ' + k + ': ' + JSON.stringify(syn.shader));
  } catch (e) { syn.shader = 'Fehler ' + e; ERR.push('Shader-Probe ' + e); }
}
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const info = { strecke: X ? X.quelle : null, optionen: OPT, patches: rep, syntax: syn, fehler: ERR, log: LOG, gelaende: RW ? RW.info.gelaende : null,
  dateien: { 'index.html': [html.length, sha(html)], ...(worldTxt ? { 'world.json': [worldTxt.length, sha(worldTxt)] } : {}) }, ms: Date.now() - T00 };
fs.writeFileSync(path.join(OPT.out, 'build.json'), JSON.stringify(info, null, 1));
if (ERR.length) { console.error(ERR.join('\n')); console.error(ERR.length + ' Fehler – index.html NICHT geschrieben'); process.exit(1); }
fs.writeFileSync(path.join(OPT.out, 'index.html'), html);
for (const [n, s] of Object.entries({ ws: src.ws, main: src.main })) fs.writeFileSync(path.join(OPT.out, n + '.js'), s); // für Node-Proben
log(`ok: out/index.html ${(html.length / 1e6).toFixed(2)} MB, Syntax ${JSON.stringify(syn)}, ${Date.now() - T00} ms`);
