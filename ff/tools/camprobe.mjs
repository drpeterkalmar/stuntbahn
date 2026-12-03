// Kennzahlen der Verfolgerkamera im Korkenzieher/Looping, ohne Browser:  node tools/camprobe.mjs [cork|loop] [modi z. B. 013]
// Je Bahnstelle: Kamera im Rahmen des Autos (hinten/oben/seitlich), Blickneigung, und wo Auto und Bahn voraus im Bild liegen
// (Winkel zur Blickachse, + = oben). Halber senkrechter Bildwinkel am Handy (19,5:9) rund 21°, bei 16:9 rund 25°.
import vm from 'node:vm'; import fs from 'node:fs';
const ws = fs.readFileSync(new URL('../ref/ws.min.js', import.meta.url), 'utf8');
let st = fs.readFileSync(new URL(process.env.STUNT || '../src/stunt_ws.js', import.meta.url), 'utf8');
if (process.env.SUB) { const [a, b] = process.env.SUB.split('=>'); if (!st.includes(a)) throw new Error('SUB nicht gefunden'); st = st.split(a).join(b); } // Versuch: Textstelle ersetzen, ohne src/ anzufassen
const ctx = vm.createContext({ console }); vm.runInContext(ws + '\n;' + st, ctx, { filename: 'ws+stunt.js' });
const T = ctx, kind = process.argv[2] || 'cork', modes = (process.argv[3] || '013').split('').map(Number);
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, crs = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const ahead = (s, D) => { let F = T.FFfr(s), acc = 0, sc = s; for (let i = 0; i < 400 && acc < D; i++) { const A = T.FFfr(sc + 0.25); acc += Math.hypot(...sub(A.p, F.p)); sc += 0.25; F = A; } return F; };
export const rows = [];
for (const S of T.FFS) {
  if (S.k !== kind) continue;
  for (const cam of modes) {
    vm.runInContext(`var Pl = 1, yu = { cam: ${cam} }, cs = 0, kw = 0;`, ctx);
    const D = 4.3 * [1, 1.922, 0.25, 1.3256, 2.7][cam], H = 1.9 * [1, 1.4505, 0.62, 1.1158, 1.9][cam];
    console.log(`\n${S.k}@${S.a} Modus ${cam} (D ${D.toFixed(1)} m, H ${H.toFixed(2)} m)\n   s    u   Roll° | hinten  oben  seitl. Erhebung° | Blick° | Auto  Heck  Boden  +10m  +20m  +30m | Oben·u  Deck`);
    for (let s = S.a + 4; s <= S.a + S.l - 4; s += kind === 'cork' ? 6 : 2) {
      const F = T.FF3(s), Ff = T.FFfr(s), flat = T.FFfr(s - D);
      const c = { eye: [0,1,2].map(i => flat.p[i] + flat.u[i] * H), tg: [0,1,2].map(i => Ff.p[i] + Ff.f[i] * 6 + Ff.u[i] * 0.9), up: [0,1,0], right: [1,0,0], c: { F3: F } };
      vm.runInContext(`cs = ${s}; kw = 0;`, ctx); T.FF3cam(c, 0.016);
      const rel = sub(c.eye, F.p), back = -dot(rel, F.f), up = dot(rel, F.u), side = dot(rel, F.r);
      const f = nrm(sub(c.tg, c.eye)), U = crs(c.right, f);
      const ang = p => { const d = sub(p, c.eye); return Math.atan2(dot(d, U), dot(d, f)) * 57.3; };
      const P3 = (A, h) => [0,1,2].map(i => A.p[i] + A.u[i] * h);
      // Höhe der Kamera über dem Deck an ihrer eigenen Bahnstelle
      let hm = 99; for (let q = s - 14; q <= s + 0.5; q += 0.1) { const A = T.FFfr(q), r2 = sub(c.eye, A.p); if (Math.abs(dot(r2, A.f)) < 0.6) hm = Math.min(hm, dot(r2, A.u)); }
      const roll = Math.acos(Math.max(-1, Math.min(1, F.u[1]))) * 57.3;
      const row = { s, cam, back, up, side, elev: Math.atan2(up, back) * 57.3, pitch: Math.asin(dot(f, F.f) > 0 ? -dot(f, F.u) : 1) * 57.3, car: ang(P3(F, 0.7)), heck: ang([0,1,2].map(i => F.p[i] - F.f[i] * 2.1 + F.u[i] * 0.35)), deck: ang(P3(F, 0)), a10: ang(P3(ahead(s, 10), 0)), a20: ang(P3(ahead(s, 20), 0)), a30: ang(P3(ahead(s, 30), 0)), upu: dot(c.up, F.u), hm };
      rows.push(row);
      console.log(`${s.toFixed(0).padStart(5)} ${((s - S.a) / S.l).toFixed(2)} ${roll.toFixed(0).padStart(5)}  | ${back.toFixed(1).padStart(5)} ${up.toFixed(2).padStart(6)} ${side.toFixed(2).padStart(6)} ${row.elev.toFixed(0).padStart(7)}    | ${row.pitch.toFixed(0).padStart(5)}  | ${row.car.toFixed(0).padStart(4)} ${row.heck.toFixed(0).padStart(5)} ${row.deck.toFixed(0).padStart(5)} ${row.a10.toFixed(0).padStart(6)} ${row.a20.toFixed(0).padStart(5)} ${row.a30.toFixed(0).padStart(5)} | ${row.upu.toFixed(2).padStart(5)} ${hm.toFixed(2).padStart(6)}`);
    }
  }
}
