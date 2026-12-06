// 2.2: Wahl des Zeichners in index.html (Skript zwischen /*<grafikwahl>*/ und /*</grafikwahl>*/). Führt genau diesen Text per vm mit
// nachgebildetem location/history/localStorage/document aus und prüft die Rangfolge:
// Adresse > Gerät kann es nicht > Absturz-Schutz > gemerkte Wahl > neu.   Aufruf: node tests/node/test_grafikwahl.mjs
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(HERE, '../../index.html'), 'utf8');
const a = html.indexOf('/*<grafikwahl>*/'), b = html.indexOf('/*</grafikwahl>*/');
if (a < 0 || b < a) { console.log('FAIL Skript zwischen den Markierungen nicht gefunden'); process.exit(1); }
const SKRIPT = html.slice(a, b);

let bad = 0, n = 0;
const check = (ok, text) => { n++; if (!ok) bad++; console.log((ok ? 'OK   ' : 'FAIL ') + text); };
const MIN = 60 * 1000;

// Umgebung: search = Adresse, speicher = localStorage-Inhalt (null = localStorage wirft), webgl2/floatZiel = Fähigkeiten des Geräts
function lauf({ search = '', speicher = {}, webgl2 = true, floatZiel = true, jetzt = 1765000000000 } = {}) {
  const loc = { pathname: '/stuntbahn/', search, hash: '', ersetzt: null };
  const ls = speicher === null ? null : { ...speicher };
  const hoerer = {}, takte = [];
  const sandbox = {
    URLSearchParams, JSON, String,
    Date: { now: () => jetzt },
    location: { get pathname() { return loc.pathname; }, get search() { return loc.search; }, get hash() { return loc.hash; }, replace: (u) => { loc.ersetzt = u; } },
    history: { state: null, replaceState: (s, t, u) => { const i = u.indexOf('?'); loc.search = i < 0 ? '' : u.slice(i).split('#')[0]; } },
    document: {
      visibilityState: 'visible',
      createElement: () => ({ getContext: (art) => (art === 'webgl2' && webgl2 ? { getExtension: (name) => (/color_buffer_(half_)?float/.test(name) ? (floatZiel ? {} : null) : name === 'WEBGL_lose_context' ? { loseContext() {} } : null) } : null) }),
      addEventListener: (ev, fn) => { hoerer['doc:' + ev] = fn; },
    },
    addEventListener: (ev, fn) => { hoerer[ev] = fn; },
    setInterval: (fn) => { takte.push(fn); return takte.length; },
    clearInterval: () => { takte.length = 0; },
  };
  sandbox.window = sandbox;
  Object.defineProperty(sandbox, 'localStorage', { get() { if (ls === null) throw new Error('kein Speicher'); return { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } }; } });
  vm.runInNewContext(SKRIPT, sandbox);
  const q = new URLSearchParams(loc.search);
  return { G: sandbox.__grafik, q, loc, ls, hoerer, takt: () => takte.forEach((f) => f()), sandbox, doc: sandbox.document };
}
const merker = (r) => JSON.parse((r.ls && r.ls['stuntbahn.ffstart']) || '[]');

console.log('--- A: Standard und Adresse ---');
{
  const r = lauf();
  check(r.G.neu && r.G.grund === 'standard' && r.G.auto, 'ohne Schalter: neue Grafik (Standard)');
  check(r.q.get('ff') === '1' && r.q.get('ffauto') === '1' && r.q.get('q') === '0' && r.q.get('lod') === '0' && r.q.get('impostor') === '0', 'ff-Schalter stehen in der Adresse (ff=1, ffauto=1, q=0, lod=0, impostor=0)');
  check(!r.q.has('nosw'), 'der Service-Worker bleibt an (kein nosw)');
  check(!r.q.has('seed'), 'keine feste Strecke');
  check(merker(r).length === 1, 'Start ist vermerkt (Absturz-Schutz)');
}
{
  const r = lauf({ search: '?ff=0' });
  check(!r.G.neu && r.G.grund === 'adresse' && r.loc.search === '?ff=0' && merker(r).length === 0, '?ff=0: alte Grafik, Adresse unverändert, kein Vermerk');
}
{
  const r = lauf({ search: '?ff=1', speicher: { 'stuntbahn.grafik': 'alt' } });
  check(r.G.neu && r.G.grund === 'adresse' && !r.G.auto && !r.q.has('ffauto') && merker(r).length === 0, '?ff=1 schlägt die gemerkte Wahl; kein ffauto, kein Vermerk');
  check(r.q.get('q') === '0', '?ff=1: ff-Schalter gesetzt wie bisher');
}
{
  const r = lauf({ search: '?ff=1&ffweg=s2' });
  check(r.q.get('seed') === '4711' && r.q.get('d') === '2' && r.q.get('g') === '1', 'ffweg=s2: Strecke 4711-2-gp');
  const s = lauf({ search: '?seed=99&d=3' });
  check(s.G.neu && s.q.get('seed') === '99' && s.q.get('d') === '3' && s.q.get('ff') === '1', 'eigene Strecke in der Adresse bleibt, neue Grafik');
}

console.log('--- B: gemerkte Wahl, Gerät, Speicher ---');
{
  const r = lauf({ speicher: { 'stuntbahn.grafik': 'alt' } });
  check(!r.G.neu && r.G.grund === 'wahl' && r.loc.search === '', 'gemerkt „alt“: alte Grafik, Adresse leer');
  const s = lauf({ speicher: { 'stuntbahn.grafik': 'neu' } });
  check(s.G.neu && s.G.grund === 'standard', 'gemerkt „neu“: neue Grafik');
}
{
  const r = lauf({ webgl2: false });
  check(!r.G.neu && r.G.grund === 'geraet' && r.loc.search === '', 'kein WebGL2: alte Grafik');
  const s = lauf({ floatZiel: false });
  check(!s.G.neu && s.G.grund === 'geraet', 'WebGL2 ohne Float-Ziele: alte Grafik');
  const t = lauf({ webgl2: false, search: '?ff=1' });
  check(t.G.neu && t.G.grund === 'adresse', 'Adresse ?ff=1 gilt auch dann (Test-Hebel)');
}
{
  const r = lauf({ speicher: null });
  check(r.G.neu && r.G.grund === 'standard' && r.q.get('ff') === '1', 'ohne localStorage: neue Grafik, kein Fehler');
}

console.log('--- C: Absturz-Schutz ---');
{
  const T = 1765000000000;
  const r1 = lauf({ jetzt: T, speicher: { 'stuntbahn.ffstart': JSON.stringify([T - 2 * MIN]) } });
  check(r1.G.neu && merker(r1).length === 2, 'ein abgebrochener Start: neuer Versuch, zweiter Vermerk');
  const r2 = lauf({ jetzt: T, speicher: { 'stuntbahn.ffstart': JSON.stringify([T - 4 * MIN, T - 2 * MIN]) } });
  check(!r2.G.neu && r2.G.grund === 'absturz' && r2.ls['stuntbahn.grafik'] === 'alt' && !('stuntbahn.ffstart' in r2.ls) && r2.loc.search === '', 'zwei abgebrochene Starts in 15 min: alte Grafik, gemerkt, Vermerke weg');
  const r3 = lauf({ jetzt: T, speicher: { 'stuntbahn.ffstart': JSON.stringify([T - 40 * MIN, T - 20 * MIN]) } });
  check(r3.G.neu && merker(r3).length === 1, 'alte Vermerke (über 15 min) zählen nicht');
  const r4 = lauf({ jetzt: T, speicher: { 'stuntbahn.ffstart': 'kaputt{' } });
  check(r4.G.neu, 'kaputter Vermerk: neue Grafik, kein Fehler');
  // Seite wird verlassen, bevor die Grafik steht: kein Absturz
  const r5 = lauf({ jetzt: T });
  r5.hoerer.pagehide();
  check(merker(r5).length === 0, 'pagehide vor „bereit“: Vermerk weg');
  const r6 = lauf({ jetzt: T });
  r6.doc.visibilityState = 'hidden'; r6.hoerer['doc:visibilitychange']();
  const weg = merker(r6).length === 0;
  r6.doc.visibilityState = 'visible'; r6.hoerer['doc:visibilitychange']();
  check(weg && merker(r6).length === 1, 'verdeckt: Vermerk weg; wieder sichtbar: Vermerk wieder da');
  // neue Grafik steht: Vermerk weg, kein Wechsel
  const r7 = lauf({ jetzt: T });
  r7.sandbox.__ff = { err: null, lost: null, job: () => ({ phase: 'laden' }) }; r7.sandbox.__game = { mode: 'menu' };
  r7.takt();
  const noch = merker(r7).length === 1;
  r7.sandbox.__ff.job = () => ({ phase: 'bereit' }); r7.takt();
  check(noch && merker(r7).length === 0 && r7.loc.ersetzt === null, 'beim Laden bleibt der Vermerk, bei „bereit“ fällt er weg');
}

console.log('--- D: neue Grafik kommt nicht zustande ---');
{
  const r = lauf();
  r.sandbox.__ff = { err: null, lost: null, job: () => ({ phase: 'rueckfall', grund: 'Zeitlimit der Umrechnung (90 s)' }) }; r.sandbox.__game = { mode: 'race' };
  r.takt();
  check(r.loc.ersetzt === null && merker(r).length === 0, 'Rückfall im Rennen: kein Wechsel mitten in der Fahrt');
  r.sandbox.__game.mode = 'menu'; r.takt();
  check(r.loc.ersetzt === '/stuntbahn/?ff=0&ffrueck=1' && r.ls['stuntbahn.grafik'] === 'alt', 'im Menü: einmal in die alte Grafik (?ff=0), Wahl gemerkt');
  const s = lauf();
  s.sandbox.__ff = { err: 'WebGL2 fehlt', lost: null, job: () => null }; s.sandbox.__game = { mode: 'menu' };
  s.takt();
  check(s.loc.ersetzt === '/stuntbahn/?ff=0&ffrueck=1', 'Fehler im Zeichner: alte Grafik');
  // nach „bereit“ führt ein späterer Rückfall (andere Strecke) nicht mehr aus der neuen Grafik
  const t = lauf();
  t.sandbox.__ff = { err: null, lost: null, job: () => ({ phase: 'bereit' }) }; t.sandbox.__game = { mode: 'menu' };
  t.takt();
  t.sandbox.__ff.job = () => ({ phase: 'rueckfall', grund: 'x' }); t.takt();
  check(t.loc.ersetzt === null, 'Rückfall einer späteren Strecke: die neue Grafik bleibt');
  const u = lauf({ search: '?ff=1' });
  u.sandbox.__ff = { err: 'x', lost: null, job: () => null }; u.sandbox.__game = { mode: 'menu' }; u.takt();
  check(u.loc.ersetzt === null, 'mit ?ff=1 in der Adresse (Test) kein selbsttätiger Wechsel');
}

console.log('--- E: Neuladen ---');
{
  const erst = lauf();
  const zweit = lauf({ search: erst.loc.search, speicher: { 'stuntbahn.grafik': 'alt' } });
  check(!zweit.G.neu && zweit.G.grund === 'wahl' && zweit.loc.search === '', 'Neuladen nach „Alte Grafik“: alt, die selbst gesetzten Schalter sind aus der Adresse');
  const dritt = lauf({ search: erst.loc.search });
  check(dritt.G.neu && dritt.G.auto && dritt.loc.search === erst.loc.search, 'Neuladen in neuer Grafik: wieder neu, gleiche Adresse');
  const T = 1765000000000;
  const viert = lauf({ jetzt: T, search: erst.loc.search, speicher: { 'stuntbahn.ffstart': JSON.stringify([T - 3 * MIN, T - 1 * MIN]) } });
  check(!viert.G.neu && viert.G.grund === 'absturz' && viert.loc.search === '', 'Neuladen nach zwei Abbrüchen: der Schutz greift trotz ff=1 in der Adresse');
  const fuenft = lauf({ search: erst.loc.search + '&gegner=3' });
  check(fuenft.G.neu && fuenft.q.get('gegner') === '3', 'eigene Schalter in der Adresse bleiben erhalten');
}

console.log(bad ? `Grafikwahl: ${bad} von ${n} FEHLER` : `Grafikwahl: alle ${n} Prüfungen grün`);
process.exit(bad ? 1 : 0);
