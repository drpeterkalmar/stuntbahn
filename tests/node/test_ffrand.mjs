// 2.4: Streckenrand der neuen Grafik (src/ff/ffrand.js) auf echten Strecken: genug da, nichts auf der Fahrbahn, kein Baum in
// Tribünen, Farben und Normalen gültig, Zeit und Größe im Rahmen; ohne Rand bleibt die Welt wie bis 2.3.
//   Aufruf: node --import ./tests/node/three_haken.mjs tests/node/test_ffrand.mjs
import { generate } from '../../src/track/generator.js';
import { buildTrack } from '../../src/track/build.js';
import { planDeco } from '../../src/track/deco.js';
import { weltAusLayout, weltMasse } from '../../src/ff/ffweltbau.js';
import { baueRand, randSperre, rechtecke, MARKEN, FUSS } from '../../src/ff/ffrand.js';
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const spalten = (L) => ({ n: L.length, x: L.map((o) => o.x), z: L.map((o) => o.z), rot: L.map((o) => o.rot || 0), s: L.map((o) => o.s ?? 1), v: L.map((o) => o.v | 0) });
for (const [seed, d] of [[4711, 2], [14, 2], [11, 1], [815, 3], [20261226, 2]]) {
  const wo = `Strecke ${seed}/${d}: `, lay = generate(seed, d);
  const mit = weltAusLayout(lay, { rand: true }), ohne = weltAusLayout(generate(seed, d), { rand: false }), r = mit.info.rand;
  ok(!mit.fehler.length, wo + 'keine Prüffehler ' + JSON.stringify(mit.fehler).slice(0, 200));
  ok(!mit.info.planFehler, wo + 'Plan steht ' + mit.info.planFehler);
  ok(r.gesetzt.stand >= 3 && r.gesetzt.banner >= 15 && r.gesetzt.fans >= 150 && r.gesetzt.mast >= 2, wo + 'Tribünen, Banden, Zuschauer, Flutlicht da: ' + JSON.stringify(r.gesetzt));
  ok(r.menschen >= 600 && r.menschen <= 3500, wo + 'Menschen ' + r.menschen);
  ok(r.lampen.length === 4 * r.gesetzt.mast + 3 * r.gesetzt.stand && r.lampen.length < 150 && r.lampen.every((l) => l.length === 4 && l.every(isFinite)), wo + 'Lampen je Mast und Tribüne ' + r.lampen.length);
  ok(r.dreiecke < 130000, wo + 'Dreiecke ' + r.dreiecke);
  // Handy-Fassung: gleiche Plätze, gleich viele Menschen und Lampen, deutlich weniger Dreiecke
  const le = weltAusLayout(generate(seed, d), { rand: 'leicht' }), l = le.info.rand;
  ok(!le.fehler.length && JSON.stringify(l.gesetzt) === JSON.stringify(r.gesetzt) && l.menschen === r.menschen && l.lampen.length === r.lampen.length, wo + 'leicht: gleiche Plätze und Menschen');
  ok(l.dreiecke < 0.68 * r.dreiecke, wo + `leicht: ${l.dreiecke} statt ${r.dreiecke} Dreiecke`);
  ok(!ohne.info.rand.dreiecke && ohne.info.rand.menschen === 0, wo + 'rand=false bleibt leer');
  const a = weltMasse(mit.welt), b = weltMasse(ohne.welt);
  ok(a.fahrbahnDreiecke === b.fahrbahnDreiecke, wo + 'Fahrbahn unverändert');
  ok(a.mb < 20, wo + 'Größe ' + a.mb + ' MB');
  // jedes Dreieck des Rands (Farbe je Ecke, Material 0/4/11) unabhängig gegen die Fahrlinie messen: nie über der Fahrbahn
  const t = buildTrack(lay), L = t.line, C = 12, Z = new Map(), key = (i, j) => i * 8192 + j;
  for (let i = 0; i < L.n; i++) { const k = key(Math.floor(L.px[i] / C), Math.floor(L.pz[i] / C)); if (!Z.has(k)) Z.set(k, []); Z.get(k).push(i); }
  const eng = (x, z) => { let m = 1e9; const ci = Math.floor(x / C), cj = Math.floor(z / C); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of Z.get(key(ci + i, cj + j)) || []) m = Math.min(m, Math.hypot(L.px[q] - x, L.pz[q] - z) - L.hw[q]); return m; };
  const plan = planDeco(t, { tier: 1, seed: lay.seed || 1, themeId: 'land' });
  const deko = { inst: Object.fromEntries(Object.entries(plan.inst).map(([k, v]) => [k, spalten(v)])), kulisse: { fans: plan.fans } };
  let naechste = 1e9, kaputt = 0, props = 0;
  for (const leicht of [false, true]) baueRand(deko, { leicht, hoehe: () => 0, frei: (x, z, rand) => eng(x, z) > rand, prop: (x, z) => { props++; naechste = Math.min(naechste, eng(x, z)); },
    tri: (P, N, mat, col) => { for (let j = 0; j < 3; j++) { if (![...P[j], ...N[j], ...col[j]].every(Number.isFinite) || Math.hypot(...N[j]) < 0.3) kaputt++; naechste = Math.min(naechste, eng(P[j][0], P[j][2])); } } });
  ok(kaputt === 0, wo + kaputt + ' kaputte Ecken');
  ok(props > 20, wo + 'Modelle ' + props);
  ok(naechste > 0.8, wo + 'engster Abstand zur Fahrbahnkante ' + naechste.toFixed(2) + ' m');
  // Bäume: keiner in den Grundflächen
  const sperre = randSperre(deko, 0); let imWeg = 0, baeume = 0;
  for (const c of Object.values(mit.welt.chunks)) for (const p of c.props) if (p.tree != null) { baeume++; if (sperre(p.x, p.z)) imWeg++; }
  ok(baeume > 3000 && imWeg === 0, wo + imWeg + ' von ' + baeume + ' Bäumen stehen im Streckenrand');
  console.log(`${wo}${r.menschen} Menschen, ${r.dreiecke} Dreiecke, ${a.mb} MB, engster Abstand ${naechste.toFixed(2)} m, Welt ${ohne.info.ms.gesamt} → ${mit.info.ms.gesamt} ms`);
}
// Reifenstapel ohne Löcher: von der Straße aus (60° links bis 60° rechts) trifft kein Sehstrahl zuerst eine Rückseite
for (const leicht of [false, true]) {
  const T = [], n1 = 24; baueRand({ inst: { tyre: spalten(Array.from({ length: n1 }, (_, i) => ({ x: i * 40, z: 0, rot: 0 }))) } }, { leicht, hoehe: () => 0, frei: () => true, prop: () => {}, tri: (P, N) => T.push([P, N[0]]) });
  let strahlen = 0, loch = 0;
  for (let i = 0; i < n1; i++) { const D = T.filter(([P]) => Math.abs(P[0][0] - i * 40) < 5);
    for (const w of [-60, -35, 0, 35, 60]) for (let u = -1; u <= 1; u += 0.05) for (const y of [0.1, 0.32, 0.53, 0.75]) {
      const a = (w * Math.PI) / 180, o = [i * 40 + 5 * Math.sin(a) + u * Math.cos(a), y + 0.6, 5 * Math.cos(a) - u * Math.sin(a)], d = [-Math.sin(a), -0.12, -Math.cos(a)]; let best = 1e9, vorn = null;
      for (const [[A, B, C], N] of D) { const e = B.map((v, k) => v - A[k]), f = C.map((v, k) => v - A[k]), h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(det) < 1e-9) continue;
        const s = o.map((v, k) => v - A[k]), uu = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (uu < 0 || uu > 1) continue; const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], vv = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (vv < 0 || uu + vv > 1) continue;
        const t = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det; if (t > 0 && t < best) { best = t; vorn = N[0] * d[0] + N[1] * d[1] + N[2] * d[2] < 0; } }
      if (vorn === null) continue; strahlen++; if (!vorn) loch++; } }
  ok(strahlen > 5000 && loch / strahlen < 0.004, `Reifenstapel (leicht ${leicht}): ${loch} von ${strahlen} Sehstrahlen durch Löcher`);
  console.log(`Reifenstapel leicht=${leicht}: ${loch} Löcher auf ${strahlen} Sehstrahlen`);
}
for (const [t] of MARKEN) { const P = new Set(); let doppelt = 0; for (const [c, e, r, f] of rechtecke(t)) for (let x = c; x <= e; x++) for (let y = r; y <= f; y++) { const k = x * 8 + y; if (P.has(k)) doppelt++; P.add(k); } ok(!doppelt && [...t].every((ch, i) => ch === ' ' || [...P].some((k) => Math.floor((k >> 3) / 6) === i)), `Schrift „${t}“: jedes Zeichen da, nichts doppelt`); }
ok(MARKEN.length === 8 && Object.keys(FUSS).length >= 14, 'acht Marken, alle Arten mit Grundfläche');
console.log(`${bad ? 'ROT' : 'OK'} test_ffrand: ${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
