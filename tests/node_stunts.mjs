// Node-Prüfung der Stunt-Mathematik: lädt ws.min.js + stunt_ws.js in eine vm (kein Browser).
import vm from 'node:vm'; import fs from 'node:fs';
const ws = fs.readFileSync(new URL('../ref/ws.min.js', import.meta.url), 'utf8');
const st = fs.readFileSync(new URL('../src/stunt_ws.js', import.meta.url), 'utf8');
const ctx = vm.createContext({ console });
vm.runInContext(ws + '\n;' + st, ctx, { filename: 'ws+stunt.js' });
const T = ctx; let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FEHLER', m); } };
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
for (const S of T.FFS) {
  if (S.k === 'hill') {
    let mx = 0, ms = 0; for (let s = S.a; s <= S.a + S.l; s += 0.25) { const h = T.FFhh(S, s); mx = Math.max(mx, h); ms = Math.max(ms, Math.abs(T.FFhh(S, s + .1) - T.FFhh(S, s - .1)) / .2); }
    console.log(`hill @${S.a}: W=${S.W.toFixed(2)} Hmax=${mx.toFixed(2)} maxSteigung=${(ms*100).toFixed(1)}% Fuss=${T.FFhh(S,S.a+1).toFixed(3)}`);
    ok(Math.abs(mx - S.H - 0.09) < 0.05, 'Hügelhöhe'); continue;
  }
  let len = 0, kmin = 9, kmax = 0, ymin = 9, ymax = -9, prev = null, edgeMin = 9, ortho = 0;
  const base = T.P(S.a)[1];
  for (let s = S.a; s <= S.a + S.l + 1e-9; s += 0.25) {
    const F = T.FF3(Math.min(s, S.a + S.l)); ok(!!F, 'FF3 null @' + s);
    ortho = Math.max(ortho, Math.abs(dot(F.f, F.u)), Math.abs(dot(F.f, F.r)), Math.abs(dot(F.u, F.r)), Math.abs(dot(F.f, F.f) - 1), Math.abs(dot(F.u, F.u) - 1));
    kmin = Math.min(kmin, F.k); kmax = Math.max(kmax, F.k);
    if (prev) len += Math.hypot(F.p[0]-prev[0], F.p[1]-prev[1], F.p[2]-prev[2]); prev = F.p;
    const nomY = T.P(s)[1];
    for (const a of [-S.W, S.W]) { const y = F.p[1] + F.r[1] * a - nomY; edgeMin = Math.min(edgeMin, y); }
    ymin = Math.min(ymin, F.p[1] - nomY); ymax = Math.max(ymax, F.p[1] - nomY);
  }
  const F0 = T.FF3(S.a), F1 = T.FF3(S.a + S.l), P0 = T.P(S.a), P1 = T.P(S.a + S.l);
  const e0 = Math.hypot(F0.p[0]-P0[0], F0.p[1]-P0[1], F0.p[2]-P0[2]), e1 = Math.hypot(F1.p[0]-P1[0], F1.p[1]-P1[1], F1.p[2]-P1[2]);
  console.log(`${S.k} @${S.a}: W=${S.W.toFixed(2)} Bahnlänge=${len.toFixed(1)} m (s-Länge ${S.l}), k=${kmin.toFixed(2)}..${kmax.toFixed(2)}, Höhe ${ymin.toFixed(2)}..${ymax.toFixed(2)}, tiefster Rand ${edgeMin.toFixed(2)}, Anschlussfehler ${e0.toFixed(3)}/${e1.toFixed(3)}, up0=${F0.u.map(v=>v.toFixed(2))} up1=${F1.u.map(v=>v.toFixed(2))}, ortho=${ortho.toExponential(1)}`);
  ok(e0 < 0.02 && e1 < 0.02, 'Anschluss'); ok(ortho < 1e-6, 'Orthonormalität'); ok(edgeMin > -0.25, 'Rand unter Fahrbahn'); ok(F0.u[1] > 0.99 && F1.u[1] > 0.99, 'up an den Enden');
  if (S.k === 'loop') { // Abstand der beiden Schenkel an der Kreuzung (Seitenansicht)
    let best = 1e9, bi = 0, bj = 0; const pts = []; for (let i = 0; i <= 400; i++) pts.push(T.FF3(S.a + S.l * i / 400));
    for (let i = 20; i < 190; i++) for (let j = 210; j < 380; j++) { const a = pts[i], b = pts[j]; // Abstand in der Ebene vorn/hoch
      const q = T.P(S.a + S.l/2), sh = Math.sin(q[3]), ch = Math.cos(q[3]); const dx = (a.p[0]-b.p[0])*sh + (a.p[2]-b.p[2])*ch, dy = a.p[1]-b.p[1], dl = (a.p[0]-b.p[0])*ch - (a.p[2]-b.p[2])*sh;
      const d2 = Math.hypot(dx, dy); if (d2 < 0.6) best = Math.min(best, Math.abs(dl)); }
    console.log(`   Kreuzung: kleinster Querabstand der Schenkel ${best.toFixed(2)} m (Deckbreite ${(2*S.W).toFixed(1)})`); ok(best > 2 * S.W + 0.5, 'Schenkel berühren sich');
  }
}
// Flugphase: Auto mit festem Tempo über den Hügel
globalThis; ctx.G = { a: 0, dir: 1, ac: 0 }; ctx.Ep = 1 / 120;
vm.runInContext('function Ih(t){return t.bp?0:lt(G.a+G.dir*t.D)}', ctx);
for (const v of [8, 20, 35, 50, 65]) {
  const S = T.FFS[1], c = { D: S.a - 5, lat: 0, v, bp: 0 }; let air = 0, maxh = 0, land = null, t = 0, off = null, impact = 0;
  for (let i = 0; i < 120 * 12; i++) { c.D += v / 120; t += 1 / 120; const was = c.aj; T.FFJ(c, 1 / 120); if (c.aj) { air += 1 / 120; if (off == null) off = c.D; } if (was && !c.aj) { land = c.D; impact = c.ali || 0; } maxh = Math.max(maxh, c.ay || 0); if (c.D > S.a + S.l + 5 && !c.aj && land) break; }
  console.log(`  Hügel @${S.a} v=${v} m/s: Abheben s=${off && off.toFixed(1)}, Flugzeit ${air.toFixed(2)} s, Gipfel ${maxh.toFixed(2)} m, Landung s=${land && land.toFixed(1)} (${land ? (land - off).toFixed(0) : '-'} m), Aufprall ${(impact||0).toFixed(2)}`);
}
console.log(bad ? bad + ' FEHLER' : 'alles ok'); process.exit(bad ? 1 : 0);
