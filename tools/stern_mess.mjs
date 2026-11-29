// Spielspaß n2 – Messung „Ohne Crash“-Stern (src/game/stern.js), Messgröße aus BERICHT_spielspass-stuntbahn-n1.md Idee 2:
// Anteil der Strecken, auf denen der Stern zu holen ist (Ziel ohne Crash/Reset). Autopilot (Ideallinie, Profil-Tempo) und
// Bot mensch-touch (Daumen auf ◀ ▶, Mittel) je Schwierigkeit. Ziel laut n1: Autopilot 40–70 % auf Irre.
// Aufruf: node tools/stern_mess.mjs [--n=12] [--seeds=7,8] [--json=datei]
import path from 'path'; import url from 'url'; import fs from 'fs';
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const { generate } = await imp('src/track/generator.js');
const { verifySync } = await imp('src/track/verify.js');
const { MEDIUM_N24 } = await imp('src/game/race.js');
const { runBot } = await imp('tools/mittel_probe.mjs');
const N = +arg('n', 12), SEEDS = arg('seeds', '7,8').split(',').map(Number);
const res = {};
for (const d of [1, 2, 3]) {
  let n = 0, apOk = 0, apN = 0, mOk = 0, mN = 0, mZiel = 0;
  for (let s = 1; n < N && s < N * 5; s++) {
    let lay; try { lay = generate(s * 7919 + 13, d); } catch (e) { continue; }
    const v = verifySync(lay); if (!v.ok) continue;
    n++;
    const ap = runBot(v, { ...MEDIUM_N24 }, 'perfekt', 7); apN++; if (ap.ok && ap.crashes === 0) apOk++;
    for (const sd of SEEDS) { const m = runBot(v, { ...MEDIUM_N24 }, 'mensch-touch', sd); mN++; if (m.ok) mZiel++; if (m.ok && m.crashes === 0) mOk++; }
  }
  res[['', 'Sanft', 'Sportlich', 'Irre'][d]] = { strecken: n, autopilotSternProzent: Math.round(100 * apOk / apN), menschTouchSternProzent: Math.round(100 * mOk / mN), menschTouchZielProzent: Math.round(100 * mZiel / mN) };
  console.log(d, JSON.stringify(res[['', 'Sanft', 'Sportlich', 'Irre'][d]]));
}
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(res, null, 1));
