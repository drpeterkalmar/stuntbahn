// S4b – Wie viele Teile hat das klassik-Feuerwerk der Zielshow je Stufe (game/zielshow.js pyroPlan, gleiche Funktion wie im
// Spiel) und wie viele davon leuchten gleichzeitig? Vergleich mit den Leuchtpunkten des F&F-Zeichners (bc = 640 je Bild, geteilt
// mit Lampen, Bremslichtern und den S4b-Funken). Aufruf (Repo-Wurzel):
//   nice -n 10 node --max-old-space-size=700 ff/proto/S4/node_pyro.mjs [--strecke gel:4711:2]
import path from 'path';
import url from 'url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const argv = process.argv.slice(2);
const val = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const imp = (p) => import(url.pathToFileURL(path.join(ROOT, p)).href);
const [ART, SEED, DIFF] = val('--strecke', 'gel:4711:2').split(':');

await imp('tests/node/three_haken.mjs');
const { pruefeZufall } = await imp('src/track/pruefung.js');
const { prepare } = await imp('src/track/verify.js');
const { GEN_V } = await imp('src/track/defs.js');
const { pyroPlan, particleAt } = await imp('src/game/zielshow.js');
const { Effekte, FEUER_MAX } = await imp('src/ff/ffeffekte.js');

const R0 = await pruefeZufall(+SEED, +DIFF, ART, GEN_V);
const env = { ...(R0.env || prepare(R0.layout)), meta: { ...R0.layout.meta } };
const { pyroGeo, KIND } = await imp('src/game/zielshow.js');
const geo = pyroGeo(env.track);
const KN = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k]));
const out = {};
for (const tier of [0, 1, 2]) for (const best of [false, true]) {
  const P = pyroPlan(geo, { tier, best, easy: !best, seed: 'probe' });
  // je Teil 16 Zahlen: [3] Startzeit, [7] Lebensdauer, [11] Art (wie zielshow.js end-Berechnung)
  const D = P.data, arten = {};
  let gleichzeitig = 0, tMax = 0, leuchtGleich = 0;
  for (let i = 0; i < P.n; i++) { const k = KN[D[i * 16 + 11]] || D[i * 16 + 11]; arten[k] = (arten[k] || 0) + 1; }
  for (let t = 0; t <= Math.min(P.end + 0.5, 12); t += 0.05) {
    let n = 0, nl = 0;
    for (let i = 0; i < P.n; i++) { const o = i * 16, t0 = D[o + 3], L = D[o + 7]; if (t >= t0 && t < t0 + L) { n++; if (D[o + 11] !== KIND.confetti && D[o + 11] !== KIND.ground) nl++; } }
    if (n > gleichzeitig) { gleichzeitig = n; tMax = Math.round(t * 100) / 100; }
    leuchtGleich = Math.max(leuchtGleich, nl);
  }
  // Leser des F&F-Teils (src/ff/ffeffekte.js Effekte.feuerwerk) über die ganze Show, 30 Bilder je s: Leuchtpunkte und Rauch je Bild;
  // Gegenprobe der Bahn gegen particleAt (game/zielshow.js) für jedes 50. Teil zur Halbzeit seines Lebens
  const EF = new Effekte(), py = { plan: P, mesh: { visible: true }, tau: 0 };
  let pMax = 0, rMax = 0, nanN = 0;
  for (let t = 0; t <= P.end + 0.05; t += 1 / 30) {
    py.tau = t;
    const n = EF.feuerwerk(py, 0);
    pMax = Math.max(pMax, n); rMax = Math.max(rMax, EF.feuerStat.rauch);
    for (let j = 0; j < 8 * n; j++) if (!Number.isFinite(EF.feuer[j])) { nanN++; break; }
  }
  let bahnMax = 0;
  for (let i = 0; i < P.n; i += 50) {
    const t0 = D[i * 16 + 3], L = D[i * 16 + 7], k = D[i * 16 + 11];
    if (k === KIND.confetti || k === KIND.ground || k === KIND.smoke) continue;
    const ref = particleAt(P, i, t0 + 0.5 * L);
    py.tau = t0 + 0.5 * L; const n = EF.feuerwerk(py, 0);
    let best = 1e9; for (let j = 0; j < n; j++) best = Math.min(best, Math.hypot(EF.feuer[8 * j] - ref[0], EF.feuer[8 * j + 1] - ref[1], EF.feuer[8 * j + 2] - ref[2]));
    bahnMax = Math.max(bahnMax, best);
  }
  out[`stufe${tier}${best ? '_bestzeit' : ''}`] = { n: P.n, ende_s: Math.round(P.end * 100) / 100, gleichzeitig, bei_s: tMax, leuchtendGleichzeitig: leuchtGleich, arten,
    leser: { punkteMax: pMax, grenze: FEUER_MAX, rauchMax: rMax, gekappt: EF.feuerStat.gekappt, nanBilder: nanN, bahnAbweichungMax_m: Math.round(bahnMax * 1e4) / 1e4 } };
}
console.log(JSON.stringify({ strecke: env.meta.key, leuchtpunkteFF: 640, plaene: out }, null, 1));
