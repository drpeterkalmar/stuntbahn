// Spielspaß n2 – Messung Mut-Tor (src/game/mut.js), Messgrößen aus BERICHT_spielspass-stuntbahn-n1.md, Idee 1:
//   • Bot mensch-touch nimmt das Tor in ≥ 30 % der Fälle (Bot entscheidet je Tor mit Wahrscheinlichkeit p; „genommen“ = durch
//     das Tor gefahren, nicht nur versucht)
//   • Crash-/Abflug-Quote im Abschnitt Tor → 40 m hinter dem Scheitel ≥ 2× so hoch wie ohne Versuch
//   • Zeitgewinn bei Erfolg 1,5–3 s (gleiche Strecke und gleicher Zufall: Läufe „nie“ gegen „immer versuchen“, nur Läufe ohne
//     Crash im Tor-Abschnitt, Differenz je Treffer)
// Der Bot zündet Nitro an den geplanten Stellen (wie „Extras automatisch“), sobald er bereit ist – sonst brächte das Tor nichts.
// Aufruf: node tools/mut_mess.mjs [--seeds=7,8,9] [--p=0.5] [--n=10] [--json=datei]
import path from 'path'; import url from 'url'; import fs from 'fs';
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const { generate } = await imp('src/track/generator.js');
const { verifySync } = await imp('src/track/verify.js');
const { MEDIUM_N24 } = await imp('src/game/race.js');
const { runBot } = await imp('tools/mittel_probe.mjs');
const { rng } = await imp('src/core/util.js');

const SEEDS = arg('seeds', '7,8,9').split(',').map(Number), P_WAHL = +arg('p', 0.5), N = +arg('n', 10);
const set = { ...MEDIUM_N24 };

// Strategie: 'nie' | 'immer' | 'zufall' (p je Tor, eigener Zufall je Lauf)
function fahrt(v, seed, strat) {
  const L = v.env.track.line;
  const R = rng(seed * 31 + 5), wahl = new Map();
  const log = [];   // je Tor-Begegnung { k, try, hit, bad }
  let cur = null;
  const winEnd = (G) => G.apex;   // Abschnitt bis 40 m hinter dem Scheitel (s. u.)
  const pre = (race, mid) => {
    const i = race.tracker.idx;
    // Nitro wie „Extras automatisch“
    const X = race.xplan || (race.xplan = race.planExtras());
    if (race.charges.nitro >= 1 && race.nitroT < 0 && race.car.onGround >= 2 && X.spots && X.spots.some((S) => race.inRange(i, S.i0, S.i1))) race.requestNitro();
    mid.shift = 0;
    for (let k = 0; k < race.gates.length; k++) {
      const G = race.gates[k];
      const d = L.s[G.idx] - L.s[i];
      const key = k + ':' + race.tracker.lap;
      if (d > 0 && d < 100) {
        if (!wahl.has(key)) wahl.set(key, strat === 'immer' ? true : strat === 'nie' ? false : R() < P_WAHL);
        // Seitenversatz zur Tormitte: Mitte-Regler zielt aufs Tor (Basislinie = Fahrbahnmitte → shift = lat)
        if (wahl.get(key)) mid.shift = G.lat * 0.9 * Math.min(1, (100 - d) / 40);
      }
    }
  };
  const seg = new Map();   // key → { t0, t1 } Abschnittszeit 100 m vor dem Tor bis 60 m hinter dem Scheitel
  const hook = (race) => {
    const i = race.tracker.idx;
    for (let k = 0; k < race.gates.length; k++) {
      const G = race.gates[k], key = k + ':' + race.tracker.lap, si = L.s[i];
      if (si >= L.s[G.idx] - 100 && si < L.s[G.idx] && !seg.has(key)) seg.set(key, { t0: race.time });
      const S = seg.get(key);
      if (S && S.t1 == null && si >= L.s[G.apex] + 60 && si < L.s[G.apex] + 90) S.t1 = race.time;
    }
    // Abschnitte verfolgen: Beginn am Tor, Ende 40 m hinter dem Scheitel
    for (let k = 0; k < race.gates.length; k++) {
      const G = race.gates[k], key = k + ':' + race.tracker.lap;
      if (!cur && i >= G.idx && i <= G.idx + 3 && !log.some((x) => x.key === key)) { cur = { key, k, try: !!wahl.get(key), hit: false, bad: 0, c0: race.crashes + (race.manResets || 0) + (race.rewinds || 0) + (race.shortcuts || 0) }; log.push(cur); }
    }
    for (const e of race.events) if (e.type === 'mut') { const x = log.find((y) => y.k === e.k && y.key === e.k + ':' + race.tracker.lap) || cur; if (x) x.hit = true; }
    if (cur) {
      const G = race.gates[cur.k];
      const end = L.s[G.apex] + 40;
      cur.bad = race.crashes + (race.manResets || 0) + (race.rewinds || 0) + (race.shortcuts || 0) - cur.c0;
      if (race.tracker.dist > L.hw[i] + 0.5) cur.ab = true;
      if (L.s[i] > end || L.s[i] < L.s[G.idx] - 50) cur = null;
    }
  };
  const x = runBot(v, set, 'mensch-touch', seed, hook, { mut: true, pre });
  return { ...x, log, seg };
}

const tracks = [];
for (let s = 1; tracks.length < N && s < N * 6; s++) {
  for (const d of [2, 3]) {
    if (tracks.length >= N) break;
    let lay; try { lay = generate(s * 7919 + 13, d); } catch (e) { continue; }
    const v = verifySync(lay);
    if (!v.ok) continue;
    v.env.meta = { diff: d };
    tracks.push([`S${s * 7919 + 13}/${d}`, v]);
  }
}
let abT = 0, abN = 0, enc = 0, tries = 0, hits = 0, badT = 0, nT = 0, badN = 0, nN = 0, gains = [], gatesN = 0, firstS = [];
const zeilen = [];
for (const [tn, v] of tracks) {
  let ng = 0;
  for (const seed of SEEDS) {
    const z = fahrt(v, seed, 'zufall');
    const a = fahrt(v, seed, 'nie'), b = fahrt(v, seed, 'immer');
    ng = z.log.length ? Math.max(ng, new Set(z.log.map((x) => x.k)).size) : ng;
    for (const e of z.log) { enc++; if (e.try) { tries++; nT++; if (e.bad) badT++; if (e.hit) hits++; } else { nN++; if (e.bad) badN++; } }
    const hb = b.log.filter((e) => e.hit).length, bb = b.log.some((e) => e.bad), ba = a.log.some((e) => e.bad);
    for (const e of b.log) {
      if (!e.hit || e.bad) continue;
      const ea = a.log.find((y) => y.key === e.key), A = a.seg.get(e.key), B = b.seg.get(e.key);
      if (ea && !ea.bad && A && B && A.t1 != null && B.t1 != null) gains.push((A.t1 - A.t0) - (B.t1 - B.t0));
    }
    for (const e of z.log) { if (e.try) abT += e.ab ? 1 : 0; else abN += e.ab ? 1 : 0; }
    zeilen.push(`| ${tn} | ${seed} | ${z.log.length} | ${z.log.filter((e) => e.try).length} | ${z.log.filter((e) => e.hit).length} | ${z.log.filter((e) => e.bad).length} | ${a.ok ? a.time.toFixed(2) : '–'} | ${b.ok ? b.time.toFixed(2) : '–'} (${hb} Treffer${bb ? ', Crash' : ''}) |`);
  }
  // erstes Tor: Meter ab Start (Minute 1?)
  const { Race } = await imp('src/game/race.js');
  const r = new Race(v.env, { mut: true });
  gatesN += r.gates.length;
  if (r.gates.length) firstS.push(r.gates[0].s);
}
console.log('| Strecke | Zufall | Tore | versucht | getroffen | Crash/Reset im Abschnitt | Zeit nie | Zeit immer |');
console.log('|---|---|---|---|---|---|---|---|');
for (const z of zeilen) console.log(z);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const res = {
  strecken: tracks.length, toreJeStrecke: +(gatesN / tracks.length).toFixed(2), erstesTorMedianM: Math.round(med(firstS)),
  begegnungen: enc, genommenQuote: +(hits / Math.max(1, enc)).toFixed(3), versuchQuote: +(tries / Math.max(1, enc)).toFixed(3),
  trefferJeVersuch: +(hits / Math.max(1, tries)).toFixed(3),
  crashQuoteMit: +(badT / Math.max(1, nT)).toFixed(3), crashQuoteOhne: +(badN / Math.max(1, nN)).toFixed(3),
  crashFaktor: +((badT / Math.max(1, nT)) / Math.max(1e-9, badN / Math.max(1, nN))).toFixed(2),
  abflugQuoteMit: +(abT / Math.max(1, nT)).toFixed(3), abflugQuoteOhne: +(abN / Math.max(1, nN)).toFixed(3),
  gewinnJeTrefferMedianS: +med(gains).toFixed(2), gewinnN: gains.length, gewinne: gains.map((g) => +g.toFixed(2)),
};
console.log(JSON.stringify(res, null, 1));
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify({ res, zeilen }, null, 1));
