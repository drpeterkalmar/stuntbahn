// 2.4: Zuordnung Wetter × Tageszeit × Landschaft → Stimmung des F&F-Zeichners. Prüft gegen die LOOKS-Tabelle des Zeichners
// selbst (Name, Regen, Schnee, Licht), nicht nur gegen die eigene Liste.   Aufruf: node tests/node/test_fflook.mjs
import fs from 'fs';
import { lookFuer, LOOK, lampenAn } from '../../src/ff/fflook.js';
import { WETTER_IDS } from '../../src/track/wetter.js';
import { ZEIT_IDS } from '../../src/track/zeit.js';
import { THEME_IDS } from '../../src/track/themes.js';
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const html = fs.readFileSync(new URL('../../ff/proto/S4/out/index.html', import.meta.url), 'utf8');
const namen = {};
const a = html.indexOf('LOOKS=[{n:'), kopf = html.slice(a, html.indexOf('}],', a));
[...kopf.matchAll(/\{n:"([^"]+)"/g)].forEach((m, i) => (namen[i] = m[1]));
for (const m of html.matchAll(/LOOKS\[(\d+)\]=Object\.assign\(\{\},LOOKS\[\d+\],\{n:"([^"]+)"/g)) namen[+m[1]] = m[2];
ok(Object.keys(namen).length === 13, 'Zeichner hat 13 Stimmungen: ' + JSON.stringify(namen));
const SOLL = { SOMMERTAG: 'SUMMER DAY', SONNENUNTERGANG: 'SUNSET', NACHT: 'NIGHT', REGEN: 'HEAVY RAIN', WINTER: 'WINTER', SONNENREGEN: 'SUN SHOWER', REGENNACHT: 'RAIN AT NIGHT', WINTERMORGEN: 'WINTER SUNRISE', SCHNEENACHT: 'SNOW AT NIGHT' };
for (const k in SOLL) ok(namen[LOOK[k]] === SOLL[k], `${k} = ${SOLL[k]} (ist ${namen[LOOK[k]]})`);
const SCHNEE = new Set([5, 7, 11, 12]), REGEN = new Set([4, 8, 9, 10]), DUNKEL = new Set([3, 9, 12]);
for (const w of WETTER_IDS) for (const z of ZEIT_IDS) for (const t of THEME_IDS) {
  const l = lookFuer(w, z, t), wo = `${w}/${z}/${t}`;
  ok(l in namen, wo + ' liefert eine vorhandene Stimmung');
  ok(REGEN.has(l) === (w === 'regen'), wo + ': Regen genau bei Regen');
  ok(SCHNEE.has(l) === (w === 'schnee' || (t === 'winter' && w !== 'regen')), wo + ': Schnee bei Schnee oder Winterlandschaft');
  ok(DUNKEL.has(l) === (z === 'nacht'), wo + ': dunkel genau bei Nacht');
}
for (const w of WETTER_IDS) {   // Lampen am Streckenrand: tagsüber aus, nachts heller als abends
  const [t, a, z] = ['tag', 'abend', 'nacht'].map((x) => lampenAn(lookFuer(w, x, 'land')));
  ok(t === 0 && a > 0 && z > a, `${w}: Lampen Tag ${t}, Abend ${a}, Nacht ${z}`);
}
ok(lookFuer('klar', 'tag', 'land') === 1, 'klarer Tag = Sommertag wie bis 2.3');
ok(lookFuer(undefined, undefined, undefined) === 1 && lookFuer('quatsch', 'x', 'y') === 1, 'Unbekanntes = Sommertag');
console.log(`${bad ? 'ROT' : 'OK'} test_fflook: ${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
