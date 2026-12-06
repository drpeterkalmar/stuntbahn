// ff/proto/S3/neutral.mjs – Neutralitäts-Beleg Etappe S3: Welt- oder Export-Dateien feldweise vergleichen (Prüfsumme je Feld).
//   node ff/proto/S3/neutral.mjs <a.json> <b.json> [--ohne erzeugt,views.kurve] [--max 40] [--out bericht.json]
//   node ff/proto/S3/neutral.mjs <welt.json> --layout gel:4711:2 [--ohne views.kurve,views.stunt,views.oben]
//        = Weltbau im Prozess wie im Browser-Worker (src/ff/ffweltbau.js: buildTrack → streckeExport → baueWelt, ohne Datei)
//          gegen die Datei.
// Je Feld: Zahlenfelder ({dtype,n,comps,b64}) mit SHA-256 der Bytes, alles andere mit SHA-256 des JSON-Texts; Summen je Ebene.
// Auf dem Server: nice -n 10 node --max-old-space-size=700 ff/proto/S3/neutral.mjs …
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { createHash } from 'node:crypto';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const val = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const OHNE = (val('--ohne', '') || '').split(',').filter(Boolean);
const MAX = +val('--max', 40);
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

function enc(t) {
  const dtype = t instanceof Float32Array ? 'f32' : t instanceof Uint32Array ? 'u32' : t instanceof Int32Array ? 'i32' : t instanceof Uint16Array ? 'u16' : 'u8';
  return { dtype, n: t.length, comps: 1, b64: Buffer.from(t.buffer, t.byteOffset, t.byteLength).toString('base64') };
}
// wie build.mjs encDeep (Typed Array -> {dtype,n,comps,b64}); Ergebnis = derselbe JSON-Text wie world.json
const encDeep = (o) => (ArrayBuffer.isView(o) ? enc(o) : Array.isArray(o) ? o.map(encDeep) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, encDeep(v)])) : o);

/** Pfad -> Prüfsumme: Blätter (Zahlenfelder, Werte) und Teilbäume bis Tiefe 3 */
function felder(o, p = '', out = new Map(), d = 0) {
  if (OHNE.some((x) => p === x || p.startsWith(x + '.'))) return out;
  if (o && typeof o === 'object' && o.b64 != null && o.dtype) { out.set(p, sha(o.dtype + ':' + o.b64)); return out; }
  if (o && typeof o === 'object') {
    const keys = Object.keys(o).filter((k) => !OHNE.includes(p ? p + '.' + k : k));
    for (const k of keys) felder(o[k], p ? p + '.' + k : k, out, d + 1);
    if (d <= 3) out.set((p || '(alles)') + ' [Σ]', sha(JSON.stringify(keys.map((k) => [k, o[k]]))));
    return out;
  }
  out.set(p, sha(JSON.stringify(o)));
  return out;
}

const fileA = pos[0];
const A = JSON.parse(fs.readFileSync(fileA, 'utf8'));
let B, nameB;
if (val('--layout')) {
  const [art, seed, diff] = val('--layout').split(':');
  const { generate, galleryLayout, demoLayout } = await import(url.pathToFileURL(path.join(ROOT, 'src/track/generator.js')).href);
  const { genOpt } = await import(url.pathToFileURL(path.join(ROOT, 'src/track/pruefung.js')).href);
  const { weltAusLayout } = await import(url.pathToFileURL(path.join(ROOT, 'src/ff/ffweltbau.js')).href);
  const lay = art === 'galerie' ? galleryLayout() : art === 'demo' ? demoLayout() : generate(+seed, +diff, genOpt(art, 0, 3));
  const t0 = performance.now();
  const R = weltAusLayout(lay, { art, ansichten: false });
  B = encDeep(R.welt);
  nameB = `Weltbau im Prozess (src/ff/ffweltbau.js, ${Math.round(performance.now() - t0)} ms, Fehler ${R.fehler.length}, Schlüssel ${R.info.schluessel})`;
} else { B = JSON.parse(fs.readFileSync(pos[1], 'utf8')); nameB = pos[1]; }

const FA = felder(A), FB = felder(B);
const alle = [...new Set([...FA.keys(), ...FB.keys()])];
const blaetter = alle.filter((k) => !k.endsWith('[Σ]'));
const gleich = blaetter.filter((k) => FA.get(k) === FB.get(k)), anders = blaetter.filter((k) => FA.get(k) !== FB.get(k));
const summen = alle.filter((k) => k.endsWith('[Σ]') && k.split('.').length <= 2).map((k) => ({ feld: k, a: FA.get(k) || '-', b: FB.get(k) || '-', gleich: FA.get(k) === FB.get(k) }));
const bericht = { a: fileA, b: nameB, ohne: OHNE, felder: blaetter.length, gleich: gleich.length, anders: anders.length,
  abweichungen: anders.slice(0, MAX).map((k) => ({ feld: k, a: FA.get(k) || '(fehlt)', b: FB.get(k) || '(fehlt)' })), summen };
if (val('--out')) fs.writeFileSync(val('--out'), JSON.stringify(bericht, null, 1));
console.log(`A: ${fileA}\nB: ${nameB}\nohne: ${OHNE.join(',') || '-'}\nFelder (Blätter): ${blaetter.length}, gleich ${gleich.length}, verschieden ${anders.length}`);
for (const s of summen) console.log(`  ${s.gleich ? '=' : '≠'} ${s.feld.padEnd(28)} ${s.a}  ${s.b}`);
for (const x of bericht.abweichungen) console.log(`  ABWEICHUNG ${x.feld}: ${x.a} / ${x.b}`);
process.exit(anders.length ? 1 : 0);
