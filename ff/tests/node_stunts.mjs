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
    ok(Math.abs(mx - S.H) < 0.05, 'Hügelhöhe'); ok(T.FFhh(S, S.a + 0.5) < 0.01, 'Hügelfuß nicht bündig'); continue;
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
    console.log(`   Kreuzung: kleinster Querabstand der Schenkel ${best.toFixed(2)} m (Deckbreite ${(2*S.N).toFixed(1)})`); ok(best > 2 * S.N + 0.5, 'Schenkel berühren sich');
    // Form: Breite der Schlaufe in der Seitenansicht, kleinster Krümmungsradius, Freiraum zwischen den Schenkeln (Deck gegen Deck + 1,7 m Fahrzeughülle)
    const q = T.P(S.a + S.l/2), sh = Math.sin(q[3]), ch = Math.cos(q[3]); const fx = p => (p[0]-q[0])*sh + (p[2]-q[2])*ch;
    const up = pts.filter(F => F.p[1] - q[1] > S.R), wid = Math.max(...up.map(F => fx(F.p))) - Math.min(...up.map(F => fx(F.p)));
    let rmin = 1e9; for (let i = 2; i < 399; i++) { const a = pts[i-1], b = pts[i+1], c = pts[i]; const d = Math.hypot(b.p[0]-a.p[0], b.p[1]-a.p[1], b.p[2]-a.p[2]); const da = Math.acos(Math.min(1, dot(a.f, b.f))); if (c.p[1] - q[1] > 0.5 && da > 1e-6) rmin = Math.min(rmin, d / da); }
    let clr = 1e9; for (let i = 0; i <= 400; i += 4) for (let j = i + 100; j <= 400; j += 4) { const A = pts[i], B = pts[j]; if (Math.hypot(A.p[0]-B.p[0], A.p[1]-B.p[1], A.p[2]-B.p[2]) > 14) continue;
      const wa = T.FFwd(S, S.a + S.l * i / 400), wb = T.FFwd(S, S.a + S.l * j / 400);
      for (let a = -1; a <= 1; a += 0.25) for (const h of [0, 0.85, 1.7]) for (let c = -1; c <= 1; c += 0.25) for (const g of [0, 0.85, 1.7]) { if (h && g) continue;
        const d = Math.hypot(...[0,1,2].map(k => A.p[k] + A.r[k]*a*wa + A.u[k]*h - B.p[k] - B.r[k]*c*wb - B.u[k]*g)); if (d < clr) clr = d; } }
    console.log(`   Form: Schlaufenbreite ${wid.toFixed(1)} m bei ${(2*S.R).toFixed(0)} m Höhe, kleinster Krümmungsradius ${rmin.toFixed(1)} m, Freiraum zwischen den Schenkeln ${clr.toFixed(2)} m`);
    ok(wid > 9, 'Schlaufe zu schmal'); ok(rmin > 3.5, 'Scheitel zu spitz'); ok(clr > 0.6, 'Schenkel zu nah');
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
// Bonus: einmal je durchfahrenem Stunt (BIG AIR bei der Landung, LOOPING / CORKSCREW beim Verlassen), nicht beim Drüberrollen
{
  const log = []; ctx.bonus = (n, t) => log.push(`${t} ${n}`); ctx.Dp = () => {};
  const pass = (S, v) => { const c = { D: S.a - 20, lat: 0, v, bp: 0 }; ctx.G.P = c; log.length = 0;
    for (let i = 0; i < 120 * 40 && c.D < S.a + S.l + 90; i++) { const F = T.FF3(T.lt(c.D)); c.D += v / 120 / (F ? F.k : 1); T.FFJ(c, 1 / 120); }
    return log.join(', '); };
  const res = T.FFS.map(S => `${S.k}@${S.a}: ${pass(S, 36) || '-'}`); console.log('Bonus bei 36 m/s: ' + res.join(' | '));
  for (const S of T.FFS) { const r = pass(S, 36); ok(S.k === 'hill' ? /^BIG AIR \d+$/.test(r) : r === (S.k === 'loop' ? 'LOOPING 100' : 'CORKSCREW 100'), `Bonus ${S.k}@${S.a}: "${r}"`); }
  ok(pass(T.FFS.find(S => S.k === 'hill'), 7) === '', 'Bonus beim langsamen Drüberrollen');
  delete ctx.bonus; delete ctx.Dp; delete ctx.G.P;
}
// Verfolgerkamera im 3D-Rahmen: bleibt über dem Deck (im Looping innen), in sinnvollem Abstand, ohne Sprung
for (const S of T.FFS) {
  if (S.k === 'hill') continue;
  for (const cam of (S.k === 'loop' ? [2] : [0, 1, 3])) {
    let prev = null, jump = 0, hmin = 9, dmin = 99, dmax = 0, upmin = 9, n = 0, offmax = 0;
    vm.runInContext(`var Pl = 1, yu = { cam: ${cam} }, cs = 0, kw = 0;`, ctx);
    for (let s = S.a - 6; s <= S.a + S.l + 6; s += 0.5) {
      const F = T.FF3(s), Ff = T.FFfr(s), D = 4.3 * [1, 1.922, 0.25, 1.3256, 2.7][cam], H = 1.9 * [1, 1.4505, 0.62, 1.1158, 1.9][cam];
      const flat = T.FFfr(s - D);
      const c = { eye: [0, 1, 2].map(i => flat.p[i] + flat.u[i] * H), tg: [0, 1, 2].map(i => Ff.p[i] + Ff.f[i] * 6 + Ff.u[i] * 0.9), up: [0, 1, 0], right: [1, 0, 0], c: { F3: F } };
      vm.runInContext(`cs = ${s}; kw = 1.2;`, ctx);
      T.FF3cam(c, 0.016);
      ok([...c.eye, ...c.tg, ...c.up, ...c.right].every(Number.isFinite), `Kamera NaN @${s}`);
      if (F && F.w > 0.999) {
        n++;
        // Höhe der Kamera über dem Deck an ihrer eigenen Bahnstelle
        // Höhe über dem Deck: kleinster Abstand der Kamera zur Deckfläche in der Umgebung (entlang Bahn-Oben)
        let hm = 99; for (let q = s - 6; q <= s + 0.5; q += 0.1) { const A = T.FFfr(q); const rel = [0,1,2].map(i => c.eye[i] - A.p[i]); if (Math.abs(dot(rel, A.f)) < 0.6) hm = Math.min(hm, dot(rel, A.u)); }
        hmin = Math.min(hmin, hm);
        const car = [0, 1, 2].map(i => F.p[i] + F.r[i] * 1.2);
        const d = Math.hypot(c.eye[0] - car[0], c.eye[1] - car[1], c.eye[2] - car[2]);
        dmin = Math.min(dmin, d); dmax = Math.max(dmax, d);
        upmin = Math.min(upmin, dot(c.up, F.u));
        // Auto im Bild: Winkel zwischen Blickachse (eye→tg) und Richtung eye→Auto
        const ax = [0,1,2].map(i => c.tg[i] - c.eye[i]), ca = [0,1,2].map(i => car[i] + F.u[i]*0.7 - c.eye[i]);
        offmax = Math.max(offmax, Math.acos(Math.min(1, dot(ax, ca) / Math.hypot(...ax) / Math.hypot(...ca))) * 57.3);
      }
      if (prev) jump = Math.max(jump, Math.hypot(c.eye[0] - prev[0], c.eye[1] - prev[1], c.eye[2] - prev[2]) / (0.5 * Ff.k));
      prev = c.eye.slice();
    }
    console.log(`Kamera ${S.k} Modus ${cam}: Höhe über Deck min ${hmin.toFixed(2)} m, Abstand zum Auto ${dmin.toFixed(1)}..${dmax.toFixed(1)} m, up·u min ${upmin.toFixed(2)}, Kameraweg höchstens ${jump.toFixed(2)}× Autoweg, Auto höchstens ${offmax.toFixed(0)}° neben der Blickachse (${n} Proben)`);
    ok(hmin > 0.9, 'Kamera zu tief/unter dem Deck'); ok(dmin > 1.5 && dmax < 14, 'Kameraabstand'); ok(cam === 2 || offmax < 24, 'Auto wandert aus dem Bild'); ok(upmin > 0.3, 'Kamera-Oben'); ok(jump < 2.6, 'Kamerasprung');
  }
}
// Looping, Verfolgermodi: Stunt-Kamera von der Seite – fester Standort, Auto im Blick, Abstand sinnvoll, nicht im Bauwerk.
// Ausschnitt: fov gilt waagrecht (aL: fy = min(2·atan(tan(fov/2)/Seitenverhältnis), 1,15)), Auto 4,3 m lang. Beim Schnitt weit
// (ganzes Looping im Bild), ab 135° eng, in Fahrtrichtung nie wieder weiter. Geprüft für 16:9, Handy 19,5:9 und 4:3, beide Fahrtrichtungen.
for (const S of T.FFS) {
  if (S.k !== 'loop') continue;
  const ribbon = []; for (let s = S.a; s <= S.a + S.l; s += 0.2) ribbon.push(T.FF3(s).p);
  // Bauwerk, wie es im Bild steht: Deckkanten (±N) und Unterkante des Kastenträgers (0,8 m), dazu die Fundamente (rund 1,5 m unter der Fahrbahn am Fuß)
  const hull = []; for (let s = S.a; s <= S.a + S.l; s += 0.2) { const F = T.FF3(s); for (const l of [-S.N, S.N]) for (const h of [0, -0.8]) hull.push([0,1,2].map(i => F.p[i] + F.r[i] * l + F.u[i] * h)); }
  { const q = T.P(S.a + S.l / 2); hull.push([q[0], q[1] - 1.5, q[2]]); }
  for (const [an, asp] of [['16:9', 16 / 9], ['Handy 19,5:9', 19.5 / 9], ['4:3', 4 / 3]]) for (const dir of [1, -1]) {
    ctx.Bf = { width: 900 * asp, height: 900 };
    vm.runInContext(`var Pl = ${dir}, yu = { cam: 1 }, cs = 0, kw = 0;`, ctx);
    let dmin = 99, dmax = 0, off = 0, clr = 99, eyeTV = null, moved = 0, nTV = 0, upmin = 9, fovs = [], edge = 99, shTop = 0, shCut = 0, fovTop = 0, seen = null, air = 0, airB = 0;
    const vHalf = fov => Math.min(Math.atan(Math.tan(fov / 2) / asp), 0.575) * 57.3;
    const list = []; for (let s = S.a - 4; s <= S.a + S.l + 4; s += 0.25) list.push(s); if (dir < 0) list.reverse();
    for (const s of list) {
      const F = T.FF3(s), Ff = T.FFfr(s), flat = T.FFfr(s - dir * 8.3);
      const c = { eye: [0,1,2].map(i => flat.p[i] + flat.u[i] * 2.76), tg: [0,1,2].map(i => Ff.p[i] + dir * Ff.f[i] * 6 + Ff.u[i] * 0.9), up: [0,1,0], right: [1,0,0], fov: 1.38, c: { F3: F } };
      vm.runInContext(`cs = ${s}; kw = 0.8;`, ctx); T.FF3cam(c, 0.016);
      ok([...c.eye, ...c.tg, ...c.up, ...c.right].every(Number.isFinite), `Stunt-Kamera NaN @${s}`);
      if (!F) continue;
      const u = ((s - S.a) / S.l - S.e) / (1 - 2 * S.e), deg = 360 * Math.min(u, 1 - u);
      if (deg <= 12) { ok(c.fov === 1.38, `Bildwinkel außerhalb der Stunt-Kamera verändert @${s}`); continue; } // davor/danach Verfolgerkamera
      nTV++; fovs.push(c.fov); if (eyeTV) moved = Math.max(moved, Math.hypot(...[0,1,2].map(i => c.eye[i] - eyeTV[i]))); else eyeTV = c.eye.slice();
      const car = [0,1,2].map(i => F.p[i] + F.r[i] * 0.8 + F.u[i] * 0.7), d = Math.hypot(...[0,1,2].map(i => car[i] - c.eye[i]));
      dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); upmin = Math.min(upmin, c.up[1]);
      const ax = [0,1,2].map(i => c.tg[i] - c.eye[i]), al = Math.hypot(...ax), f = ax.map(v => v / al), ca = [0,1,2].map(i => car[i] - c.eye[i]);
      const o = Math.acos(Math.min(1, dot(f, ca) / Math.hypot(...ca))) * 57.3, share = 4.3 / (2 * d * Math.tan(c.fov / 2)) * 100;
      off = Math.max(off, o);
      { // Auto ganz im Bild: Bug, Heck, Dach und Räder gegen den senkrechten und waagrechten Bildrand
        const Uw = [c.right[1]*f[2]-c.right[2]*f[1], c.right[2]*f[0]-c.right[0]*f[2], c.right[0]*f[1]-c.right[1]*f[0]];
        for (const [a, b] of [[2.15, 0], [-2.15, 0], [0, 0.7], [0, -0.7]]) { const q = [0,1,2].map(i => car[i] + F.f[i] * a + F.u[i] * b - c.eye[i]), z = dot(q, f);
          edge = Math.min(edge, vHalf(c.fov) - Math.abs(Math.atan2(dot(q, Uw), z)) * 57.3, c.fov / 2 * 57.3 - Math.abs(Math.atan2(dot(q, c.right), z)) * 57.3); }
      }
      if (Math.abs(u - 0.5) < 0.02) { shTop = share; fovTop = c.fov; }
      if (!seen) { // erstes Bild nach dem Schnitt: wie viel der Looping-Höhe liegt im Bild?
        shCut = share;
        const Uv = [c.right[1]*f[2]-c.right[2]*f[1], c.right[2]*f[0]-c.right[0]*f[2], c.right[0]*f[1]-c.right[1]*f[0]];
        const va = p => { const q = [0,1,2].map(i => p[i] - c.eye[i]); return Math.atan2(dot(q, Uv), dot(q, f)) * 57.3; };
        const ys = ribbon.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), h = vHalf(c.fov);
        air = h - Math.max(...hull.map(va)); airB = h + Math.min(...hull.map(va)); // Luft über dem Scheitel bzw. unter den Fundamenten bis zum Bildrand, in Grad (Bauwerk, nicht Mittellinie)
        seen = ribbon.filter(p => Math.abs(va(p)) <= h).map(p => p[1]); seen = (Math.max(...seen) - Math.min(...seen)) / (hi - lo) * 100;
      }
      for (const p of ribbon) clr = Math.min(clr, Math.hypot(p[0] - c.eye[0], p[1] - c.eye[1], p[2] - c.eye[2]));
    }
    const base = T.P(S.a + S.l / 2), mono = fovs.every((f, i) => !i || f <= fovs[i - 1] + 1e-9);
    if (asp > 1.7 && asp < 1.8) console.log(`Stunt-Kamera Looping (Fahrtrichtung ${dir > 0 ? '+' : '−'}): ${nTV} Proben, Standort fest (Bewegung ${moved.toFixed(2)} m), ${(eyeTV[1] - base[1]).toFixed(1)} m über der Fahrbahn, Abstand zum Auto ${dmin.toFixed(1)}..${dmax.toFixed(1)} m, Auto höchstens ${off.toFixed(1)}° neben der Blickachse, Abstand zur Bahnmitte mindestens ${clr.toFixed(1)} m`);
    console.log(`  Ausschnitt ${an}, Richtung ${dir > 0 ? '+' : '−'}: Bildwinkel ${fovs[0].toFixed(2)} rad beim Schnitt (${seen.toFixed(0)} % der Looping-Höhe im Bild, ${air.toFixed(1)}° Luft über dem Scheitel und ${airB.toFixed(1)}° unter dem Fuß, Auto ${shCut.toFixed(1)} % der Bildbreite) → ${fovTop.toFixed(2)} am Scheitel (Auto ${shTop.toFixed(1)} %) → ${fovs[fovs.length - 1].toFixed(2)} am Ausstieg; Auto mindestens ${edge.toFixed(1)}° vom Bildrand`);
    ok(nTV > 50 && moved < 0.01, 'Stunt-Kamera nicht fest'); ok(dmin > 25 && dmax < 50, 'Stunt-Kamera Abstand'); ok(clr > 6, 'Stunt-Kamera im Bauwerk'); ok(upmin > 0.99, 'Stunt-Kamera Oben');
    ok(fovs[0] >= 1 && fovs[0] <= 1.45 + 1e-9 && Math.abs(fovTop - 0.76) < 1e-6 && Math.abs(fovs[fovs.length - 1] - 0.76) < 1e-6 && mono, `Stunt-Kamera Zoom (${an}): weit beim Schnitt, eng am Scheitel und danach, nie wieder weiter`);
    ok(seen > 92, `Stunt-Kamera (${an}): beim Schnitt nur ${seen.toFixed(0)} % des Loopings im Bild`); ok(air > (asp > 2 ? 0.3 : 1.5) && airB > (asp > 2 ? 0.3 : 1.5), `Stunt-Kamera (${an}): Bauwerk beim Schnitt am Bildrand (oben ${air.toFixed(1)}°, unten ${airB.toFixed(1)}°)`); ok(shTop > 12, 'Stunt-Kamera: Auto am Scheitel zu klein'); ok(edge > 0.5, `Stunt-Kamera (${an}): Auto nicht ganz im Bild`);
  }
}
delete ctx.Bf; vm.runInContext('Pl = 1;', ctx);
// Fahrbahn-Mesh (te): mit den ws-Patches im Hügel um das Profil angehoben, sonst Punkt für Punkt wie im Original
{
  const { patches } = await import('../src/patches.mjs');
  let wsP = ws; for (const p of patches) if (p.file === 'ws') { const n = wsP.split(p.find).length - 1; ok(n === (p.count || 1), `ws-Patch ${p.id}: ${n}× gefunden`); wsP = wsP.split(p.find).join(p.replace); }
  const ctx2 = vm.createContext({ console }); vm.runInContext(wsP + '\n;' + st, ctx2, { filename: 'ws-gepatcht+stunt.js' });
  const A = T.te(), B = ctx2.te(), stp = A.st; let n = 0, dev = 0, out = 0, top = 0, rows = 0;
  ok(A.n === B.n && A.ix.length === B.ix.length, 'Fahrbahn-Mesh: Punktzahl geändert');
  for (let i = 0; i < A.n; i += stp) {
    const d = B.a[i + 1] - A.a[i + 1], lat = A.a[i + 3], s = A.a[i + 4];
    const S = s < 7980 ? T.FFS.find(S => S.k === 'hill' && s >= S.a && s <= S.a + S.l) : null;
    if (S) { const want = T.FFhh(S, s); n++; dev = Math.max(dev, Math.abs(d - want)); top = Math.max(top, d); if (Math.abs(lat) < 0.01) rows++; }
    else if (Math.abs(d) > 1e-6 || B.a[i] !== A.a[i] || B.a[i + 2] !== A.a[i + 2]) out++;
  }
  console.log(`Fahrbahn-Mesh: ${n} Punkte in ${rows} Querschnittszeilen angehoben (höchstens ${top.toFixed(2)} m, Abweichung vom Profil ${dev.toFixed(4)} m), außerhalb der Hügel ${out} Punkte verändert`);
  ok(rows >= 60 && top > 2.3 && top < 2.7, 'Fahrbahn im Hügel nicht angehoben'); ok(dev < 1e-4, 'Fahrbahnhöhe im Hügel weicht vom Profil ab'); ok(out === 0, 'Fahrbahn außerhalb der Hügel verändert');
}
console.log(bad ? bad + ' FEHLER' : 'alles ok'); process.exit(bad ? 1 : 0);
