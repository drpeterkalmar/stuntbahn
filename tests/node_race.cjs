#!/usr/bin/env node
/* tests/node_race.cjs – Renntest OHNE Browser für die Stunt-Physik (Sprunghügel, Looping, Korkenzieher) mit KI-Gegnern.
   Vergleicht bei jedem Lauf frisch gebaut:  ff   = ref/main.min.js + alle Patches aus src/patches.mjs,
                                                    ref/ws.min.js + '\n;' + src/stunt_ws.js   (wie build.mjs, ohne es auszuführen)
                                             orig = ref/*.min.js unverändert
   Aufruf:  node --max-old-space-size=900 tests/node_race.cjs [--verbose] [--json datei.json]
   Ende:    'alles ok' (Exit 0) oder Liste 'FEHLER …' (Exit 1). Befunde, Ursachen, Korrekturen: notes/A6_race_sim.md
   Technik: je Variante und Gruppe ein Kindprozess (gleicher Global-Namensraum wie im Browser: ws + main per runInThisContext,
   DOM-Stubs wie notes/A4_nodesim.js). Physik direkt über Tp(Ep) (1/120 s, wie Ap ohne Render-Interpolation).
   Geometrie für die Auswertung (echte 3D-Lage im Looping usw.) kommt aus einer getrennten vm mit ws + stunt_ws.js,
   die Messung greift also nicht in die Spielphysik ein. Nicht prüfbar in Node: Rendern/WebGL, Kamera-Bild, Ton, DOM.
   Korrekturen erproben, ohne src/ anzufassen: NODE_RACE_MOD=datei.cjs (exportiert {stunt:[{id,find,replace}], stuntAppend, main:[…]});
   die Ausgabe trägt dann den Hinweis VERSUCHSBAU. Fehlercodes E0–E18: siehe notes/A6_race_sim.md. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), url = require('url'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const ARGV = process.argv.slice(2);
const cnt = (h, n) => { let c = 0, i = 0; while ((i = h.indexOf(n, i)) >= 0) { c++; i += n.length; } return c; };
const r1 = x => (x == null || !isFinite(x) ? x : Math.round(x * 10) / 10), r2 = x => (x == null || !isFinite(x) ? x : Math.round(x * 100) / 100);

/* ======================================================================= Kindprozess: Bau + Laden */
async function buildSources(variant) {
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const src = { ws: rd('ref/ws.min.js'), main: rd('ref/main.min.js') }, info = { patches: 0, errs: [] };
  let stunt = rd('src/stunt_ws.js');
  if (variant === 'ff') {
    /* Nur zum Erproben von Korrekturen ohne src/ zu ändern: NODE_RACE_MOD=datei.cjs exportiert
       { stunt: [{id, find, replace}], stuntAppend: '…', main: [{id, find, replace, count?}] }. stunt-Ersetzungen gelten für
       src/stunt_ws.js, main-Ersetzungen NACH den Patches aus src/patches.mjs. Ohne die Variable: genau der Bau von build.mjs. */
    const mod = process.env.NODE_RACE_MOD ? require(path.resolve(process.env.NODE_RACE_MOD)) : null;
    const sub = (k, txt, list) => { for (const p of list || []) { const have = cnt(txt, p.find); if (have !== (p.count || 1)) { info.errs.push(`MOD ${p.id}: ${have}× gefunden`); continue; } txt = txt.split(p.find).join(p.replace); } return txt; };
    const { patches } = await import(url.pathToFileURL(path.join(ROOT, 'src/patches.mjs')).href + '?t=' + Date.now());
    for (const p of patches) {
      const k = p.file || 'main';
      if (!src[k]) { info.errs.push(p.id + ': Datei ' + k + ' unbekannt'); continue; }
      if (p.from) { // Bereichs-Patch wie build.mjs
        const i = src[k].indexOf(p.from), j = i < 0 ? -1 : src[k].indexOf(p.to, i);
        if (cnt(src[k], p.from) !== 1 || j < 0) { info.errs.push(p.id + ': Bereich nicht eindeutig'); continue; }
        src[k] = src[k].slice(0, i) + p.replace + src[k].slice(j + p.to.length); info.patches++; continue;
      }
      const want = p.count || 1, have = cnt(src[k], p.find);
      if (have !== want) { info.errs.push(`${p.id}: ${have}× gefunden, ${want}× erwartet`); continue; }
      src[k] = src[k].split(p.find).join(typeof p.replace === 'function' ? p.replace(p.find) : p.replace); info.patches++;
    }
    if (mod) { info.mod = path.basename(process.env.NODE_RACE_MOD); stunt = sub('stunt', stunt, mod.stunt) + (mod.stuntAppend ? '\n;' + mod.stuntAppend : ''); }
    src.ws += '\n;' + stunt;
    if (fs.existsSync(path.join(ROOT, 'src/stunt_main.js'))) { // wie build.mjs: Marke /*@MAINADD@*/ im main
      if (cnt(src.main, '/*@MAINADD@*/') !== 1) info.errs.push('Marke /*@MAINADD@*/ fehlt');
      else src.main = src.main.replace('/*@MAINADD@*/', () => rd('src/stunt_main.js'));
    }
    if (mod) src.main = sub('main', src.main, mod.main);
  }
  return { src, info, stunt };
}
function installStubs() { // wie notes/A4_nodesim.js
  function el(id) {
    return { id, style: {}, dataset: {}, textContent: '', innerHTML: '', className: '', disabled: true, width: 300, height: 300,
      addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, getContext() { return null; }, appendChild() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 360 }; }, querySelector() { return null; },
      querySelectorAll() { return []; }, focus() {}, setAttribute() {}, cloneNode() { return el(id); }, parentNode: { replaceChild() {} },
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } };
  }
  const els = {}, store = { ff_epoch: '1' };
  globalThis.window = globalThis.self = globalThis;
  globalThis.location = { hash: '', href: 'http://local/index.html', search: '' };
  globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = '' + v; }, removeItem: k => { delete store[k]; }, key: i => Object.keys(store)[i], get length() { return Object.keys(store).length; } };
  globalThis.sessionStorage = { getItem: () => 'node', setItem() {}, removeItem() {} };
  globalThis.document = { hidden: false, getElementById: id => els[id] || (els[id] = el(id)), createElement: () => el('x'), addEventListener() {}, body: el('body'), documentElement: el('html'), head: el('head') };
  globalThis.screen = { width: 1280, height: 720 };
  globalThis.innerWidth = 640; globalThis.innerHeight = 360; globalThis.devicePixelRatio = 1;
  globalThis.requestAnimationFrame = () => 0; globalThis.addEventListener = () => {};
  globalThis.matchMedia = () => ({ matches: false }); globalThis.Worker = undefined;
}

/* ======================================================================= Kindprozess: Werkzeuge */
const V3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };
function makeTools(variant, geo) {
  const FF = variant === 'ff';
  const zones = Array.from(geo.FFS, S => ({ k: S.k, a: S.a, l: S.l, W: S.W, N: S.N || 0, S, id: S.k + '@' + S.a }));
  const zoneAt = s => { if (!(s < 1e6)) return null; for (const z of zones) if (s >= z.a && s <= z.a + z.l) return z; return null; };
  function flat(s) { const q = P(s), g = (P(s + 1.4)[1] - P(s - 1.4)[1]) / 2.8, n = Math.hypot(1, g), sh = Math.sin(q[3]), ch = Math.cos(q[3]); return { f: [sh / n, g / n, ch / n], r: [ch, 0, -sh], u: [-g * sh / n, 1 / n, -g * ch / n] }; }
  /* echte Lage (Fahrzeugmitte) wie die Darstellung sie zeigt: ff im Looping/Korkenzieher aus dem 3D-Rahmen FF3,
     auf Hügeln Fahrbahn + c.ay (Verkehr: FFg wie FF3cars); orig: at(s,lat) */
  function pose(c) {
    const s = c.T ? c.s : Ih(c), lat = c.lat;
    if (FF && s < 1e6) { const F = geo.FF3(s); if (F) { const h = c.T ? 0 : (c.ay || 0); return { s, p: V3.add(V3.add(F.p, V3.mul(F.r, lat)), V3.mul(F.u, h)), f: F.f, r: F.r, u: F.u, k: F.k }; } }
    const q = at(s, lat), h = FF ? (c.T ? geo.FFg(s, lat) : (c.ay || 0)) : 0, fr = flat(s);
    return { s, p: [q[0], q[1] + h, q[2]], f: fr.f, r: fr.r, u: fr.u, k: 1 };
  }
  function rel(a, b) { const A = pose(a), B = pose(b), d = V3.sub(B.p, A.p); return { along: V3.dot(d, A.f), lat: V3.dot(d, A.r), vert: V3.dot(d, A.u), dist: Math.hypot(d[0], d[1], d[2]), kA: A.k, kB: B.k }; }
  function logicLong(t, r) { const d = at(Ih(t), t.lat), m = at(r.T ? r.s : Ih(r), r.lat), b = Math.cos(d[3]), g = Math.sin(d[3]); return G.dir * ((m[0] - d[0]) * g + (m[2] - d[2]) * b); }
  function path(a, b) { // Bahnmeter zwischen a und b: ∫ k ds über den 3D-Rahmen (k springt am Übergang Einlauf/Schleife)
    const d = Math.abs(b - a); if (!FF || d === 0 || !(zoneAt(a) || zoneAt(b))) return d;
    const n = Math.max(2, Math.ceil(d / 0.05)); let acc = 0;
    for (let i = 0; i < n; i++) { const F = geo.FF3(a + (b - a) * (i + 0.5) / n); acc += (F ? F.k : 1) * d / n; }
    return acc;
  }
  return { FF, zones, zoneAt, pose, rel, flat, logicLong, path, geo, deck: (z, s) => geo.FFwd(z.S, s) };
}
function newRace(o) { // Rennzustand wie Xd() (nur Logik, Seed fest), vgl. notes/A4_nodesim.js race()
  o = Object.assign({ trk: 0, rev: 0, laps: 1, wx: 1, mir: 0, traf: 0, diff: 1, riv: 0, type: 'R', ev: -1, seed: 7 }, o || {});
  if (o.type == 'X') o.laps = 1e9;
  if (o.tier == null) o.tier = o.diff;
  o.lp = vu(o); if (o.sc == null) o.sc = Oh(o);
  G = xp(o); G.t = 0; G.cd = 0; G.quiet = 1; PAUSE = 0; G.P.ai = 1; // Spieler per Autopilot (Tp ruft Pv)
  return G;
}
const RESET = ['yo', 'hd', 'si', 'dr', 'dc', 'dh', 'hb', 'rv', 'ar', 'sq', 'so', 'sg', 'of', 'bt', 'nz', 'nf', 'skid', 'sb', 'rq', 'sl', 'jl', 'crp', 'bh', 'gh', 'stk'];
function place(c, s, lat, v, T, raw) { // Teleport wie __ff.teleport (A4), für jedes Auto; Stunt-Zustand passend vorbelegen (raw: nicht)
  const D = ((G.dir * (s - G.a)) % G.L + G.L) % G.L;
  c.bp = 0; c.bu = 0; c.D = D; c.lap = Math.max(0, Math.floor(D / G.L)); c.l0 = G.t; c.lat = lat; c.v = v;
  for (const f of RESET) c[f] = 0;
  c.va = 0; c.ws = -1;
  if (T.FF && !raw) { const h = T.geo.FFg(s, lat); c.ay = c.ay0 = c.agl = h; c.ayv = 0; c.aj = 0; c.ap = c.ap0 = 0; c.ali = 0; c.ati = 0; }
  G.pv = null; G.qy = null; jv = null;
}

/* ======================================================================= Kindprozess: Monitor (passiv) */
let CUR = null; // aktiver Monitor (für die bp-/zv-Hülle)
function installBpHook(T) {
  if (globalThis.__bp0) return;
  const bp0 = globalThis.__bp0 = bp;
  globalThis.bp = function (t, r, a, n) { // Tp ruft bp global auf → Hülle sieht jeden Kollisionstest
    const M = CUR, h0 = G.hit, vt = t.v, vr = r.v, Dt = t.D, Dr = r.D;
    G.hit = 0; bp0(t, r, a, n); const hit = G.hit; G.hit = h0 || hit;
    if (hit && M) M.contact(t, r, n, t.v - vt, r.v - vr, t.D - Dt, r.T ? 0 : r.D - Dr);
  };
  const zv0 = globalThis.__zv0 = zv; // Fahrphysik (Gegner über Iv, Spieler von Hand über Tp): Tempoänderung im Flug bei Gas ohne Bremse
  globalThis.zv = function (t, r, a) {
    const v0 = t.v, aj = t.aj; zv0(t, r, a);
    if (aj && CUR && a && a.th > 0 && !(a.br > 0) && !(a.hb > 0)) { // Randkontakt? (wall() klemmt lat an die fv-Grenze, Toleranz für Gier)
      const b = fv(Ih(t), t.lat, t.hx), w = t.lat <= b[0] + 0.3 || t.lat >= b[1] - 0.3;
      CUR.scrub(t, t.v - v0, w);
    }
  };
}
function makeMonitor(g, T, opt) {
  opt = opt || {};
  const M = { cont: { n: 0, zone: 0, ph: 0, rmax: 0, ex: [], byZone: {}, traf: 0, trafZone: 0, trafPh: 0 }, ev: [], passes: [], nan: null, overl: {}, orderChanges: 0, push: {}, traf: { steps: 0, ids: {}, over: -9, overEx: null, vk: 0, vkEx: null }, step: 0, vmin: {}, over: -9, overEx: null };
  const cs = g.cars.map(c => ({ c, cur: null, stuck: 0, stuckEv: 0, dS: [], aj: 0, D: c.D, s: Ih(c), scrub: 0, wl: 0 }));
  const byCar = new Map(cs.map(x => [x.c, x])), tprev = new Map();
  let lastOrder = null, lastKey = '';
  M.scrub = function (c, dv, wall) { const st = byCar.get(c); if (st) wall ? (st.wl += dv) : (st.scrub += dv); };
  M.contact = function (t, r, n, dvt, dvr, dDt, dDr) {
    const key = M.step + ':' + t.gi + ':' + (r.T ? 'T' + r.id : r.gi);
    const pt = M.push[t.gi] || (M.push[t.gi] = { back: 0, fwd: 0 }); dDt < 0 ? (pt.back += dDt) : (pt.fwd += dDt);
    if (!r.T) { const pr = M.push[r.gi] || (M.push[r.gi] = { back: 0, fwd: 0 }); dDr < 0 ? (pr.back += dDr) : (pr.fwd += dDr); }
    if (key === lastKey) return; lastKey = key; // je Schritt und Paar einmal zählen (3 Pässe)
    const st = Ih(t), sr = r.T ? r.s : Ih(r), z = T.zoneAt(st) || T.zoneAt(sr), R = T.rel(t, r), lo = T.logicLong(t, r);
    /* Phantom: bp meldet Kontakt, aber die echte (dargestellte) Lage ist längs deutlich weiter als der Abstand, mit dem bp
       rechnet, und die Boxen trennen sich dort – oder die Autos liegen > 1,5 m übereinander. (Schräglage/Gier ist in beiden gleich.) */
    const ext = c => { const y = c.T ? 0 : (c.yo || 0) + (c.dy || 0); return c.hz * Math.abs(Math.cos(y)) + c.hx * Math.abs(Math.sin(y)); };
    const hz = ext(t) + ext(r), ph = Math.abs(R.along) > 1.25 * hz || Math.abs(R.vert) > 1.5; // echte Lage längs klar getrennt bzw. übereinander
    const C = M.cont; C.n++; if (r.T) C.traf++;
    if (z) { C.zone++; C.byZone[z.id] = (C.byZone[z.id] || 0) + 1; if (r.T) C.trafZone++; }
    if (ph) { C.ph++; if (r.T) C.trafPh++; C.rmax = Math.max(C.rmax, Math.abs(R.along) / Math.max(0.3, Math.abs(lo))); if (C.ex.length < 3) C.ex.push({ t: r2(G.t), a: t.gi, b: r.T ? 'T' + r.id : r.gi, z: z ? z.id : '', sa: r1(st), sb: r1(sr), logik: r2(lo), echt: r2(R.along), vert: r2(R.vert), kA: r2(R.kA), kB: r2(R.kB) }); }
  };
  M.tick = function () {
    M.step++;
    const dt = Ep, FF = T.FF;
    for (const st of cs) {
      const c = st.c, s = Ih(c);
      if (!M.nan) for (const f of ['D', 'lat', 'v', 'ay', 'ayv', 'ap']) if (c[f] !== undefined && !Number.isFinite(c[f])) { M.nan = { t: r2(G.t), car: c.gi, f, s: r1(s) }; break; }
      if (G.t > (opt.t0 || 0) + 6 && c.v < 3) { st.stuck += dt; if (st.stuck > 3 && !st.stuckEv) { st.stuckEv = 1; M.ev.push({ k: 'haengt', car: c.gi, t: r1(G.t), s: r1(s) }); } } else { st.stuck = 0; st.stuckEv = 0; }
      if (M.step % 60 == 0) { st.dS.push(c.D); const n = st.dS.length; if (n > 1 && st.dS[n - 1] < st.dS[n - 2] - 0.5) M.ev.push({ k: 'rueckwaerts', car: c.gi, t: r1(G.t), s: r1(s), dD: r2(st.dS[n - 1] - st.dS[n - 2]) }); }
      if (s < 1e6 && Math.abs(c.lat) > pt(s) + 1.6) M.ev.push({ k: 'neben der Strecke', car: c.gi, t: r1(G.t), s: r1(s), lat: r2(c.lat) });
      const vm = M.vmin[c.gi] || (M.vmin[c.gi] = { v: 1e9, s: 0 }); if (c.v < vm.v) { vm.v = c.v; vm.s = s; }
      const z = T.zoneAt(s);
      if (!st.cur && z && Math.abs(s - (G.dir > 0 ? z.a : z.a + z.l)) < 8) st.cur = { car: c.gi, z: z.id, k: z.k, vin: c.v, vmin: c.v, vmax: c.v, tz: 0, latmax: 0, over: -9, air: 0, apex: 0, aymax: 0, vto: null, vld: null, ali: null, edge: 0, vminIn: 1e9, scrub: null, wall: null, pathD: 0, vdt: 0 };
      const dD = c.D - st.D, s0 = st.s; st.D = c.D; st.s = s;
      const p = st.cur, aj = FF ? c.aj | 0 : 0;
      if (p) {
        const zz = T.zones.find(q => q.id === p.z), inZ = s >= zz.a && s <= zz.a + zz.l;
        p.vmin = Math.min(p.vmin, c.v); p.vmax = Math.max(p.vmax, c.v); p.aymax = Math.max(p.aymax, c.ay || 0);
        if (aj) { p.air += dt; p.apex = Math.max(p.apex, c.ay); }
        if (aj && !st.aj) { p.vto = c.v; st.scrub = 0; st.wl = 0; } if (!aj && st.aj) { p.vld = c.v; p.ali = c.ali || 0; p.scrub = Math.min(p.scrub == null ? 0 : p.scrub, st.scrub); p.wall = Math.min(p.wall == null ? 0 : p.wall, st.wl); }
        if (inZ) {
          p.tz += dt; p.latmax = Math.max(p.latmax, Math.abs(c.lat));
          if (zz.k !== 'hill') {
            const o = Math.abs(c.lat) + c.hx - T.deck(zz, s); p.over = Math.max(p.over, o);
            if (o > M.over) { M.over = o; M.overEx = { car: c.gi, z: zz.id, s: r1(s), lat: r2(c.lat), hx: r2(c.hx) }; }
            if (G.dir * (s - zz.a) > 3 || G.dir * (zz.a + zz.l - s) < zz.l - 3) p.vminIn = Math.min(p.vminIn, c.v);
            if (Math.abs(dD) < 2) { p.pathD += T.path(s0, s); p.vdt += c.v * dt; } // echtes Bahntempo / v
          } else { const al = Math.abs(c.lat); if (al - c.hx < zz.W && al + c.hx > zz.W) p.edge += dt; }
        }
        const out = G.dir > 0 ? s > zz.a + zz.l : s < zz.a;
        if ((out && !aj) || s > 1e6 || Math.abs(s - zz.a - zz.l / 2) > 450) { st.cur = null; M.passes.push(p); }
      }
      st.aj = aj;
    }
    if (g.traf.length) for (const t of g.traf) { // Verkehr im Looping/Korkenzieher
      if (t.off || t.X) continue; const z = T.zoneAt(t.s); if (!z || z.k === 'hill') continue;
      const TR = M.traf; TR.steps++; TR.ids[t.id] = 1;
      const o = Math.abs(t.lat) + t.hx - T.deck(z, t.s); if (o > TR.over) { TR.over = o; TR.overEx = { id: t.id, z: z.id, s: r1(t.s), lat: r2(t.lat), hx: r2(t.hx), dir: t.dir }; }
      const w = tprev.get(t) || { s: t.s, path: 0, vdt: 0, n: 0 }; tprev.set(t, w); // gemessenes Bahntempo über 0,25 s (k über den Weg integriert)
      if (Math.abs(t.s - w.s) < 2) { w.path += T.path(w.s, t.s); w.vdt += t.v * Ep; w.n++; } w.s = t.s;
      if (w.n >= 30) { if (w.vdt > 0.5 && w.path / w.vdt > TR.vk) { TR.vk = w.path / w.vdt; TR.vkEx = { id: t.id, v: r1(t.v), bahn: r1(w.path / (w.n * Ep)), s: r1(t.s) }; } w.path = w.vdt = w.n = 0; }
    }
    for (const [t, w] of tprev) if (t.off || !T.zoneAt(t.s) || T.zoneAt(t.s).k === 'hill') tprev.delete(t);
    if (M.step % 2 == 0) { // echte Überlappung (3D) zweier Rennautos, Geister (gh>0) ausgenommen
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i].c, b = cs[j].c, o = M.overl[a.gi + '-' + b.gi] || (M.overl[a.gi + '-' + b.gi] = { cur: 0, max: 0, s: 0 });
        if (a.gh > 0 || b.gh > 0 || Math.abs(Bh(Ih(a), Ih(b))) > 12) { o.cur = 0; continue; }
        const sa = Ih(a), sb = Ih(b), inF = T.FF && (T.geo.FF3(sa) || T.geo.FF3(sb)); // im 3D-Rahmen auf der Deckfläche messen (Bahnmeter, Δlat), sonst echte 3D-Lage
        const R = inF ? { along: T.path(sa, sb), lat: b.lat - a.lat, vert: (a.ay || 0) - (b.ay || 0) } : T.rel(a, b);
        if (Math.abs(R.along) < a.hz + b.hz - 0.15 && Math.abs(R.lat) < a.hx + b.hx - 0.1 && Math.abs(R.vert) < 1.2) { o.cur += 2 * Ep; if (o.cur > o.max) { o.max = o.cur; o.s = Ih(a); } } else o.cur = 0;
      }
      const order = cs.map(x => x.c).sort((a, b) => b.D - a.D).map(c => c.gi).join('');
      if (lastOrder !== null && order !== lastOrder) M.orderChanges++; lastOrder = order;
    }
  };
  M.finish = function () { for (const st of cs) if (st.cur) { M.passes.push(st.cur); st.cur = null; } return M; };
  M.summary = function () {
    const ov = Object.entries(M.overl).filter(([, o]) => o.max > 0.05).map(([k, o]) => ({ k, t: r2(o.max), s: r1(o.s) })).sort((a, b) => b.t - a.t);
    const push = Object.fromEntries(Object.entries(M.push).map(([k, p]) => [k, [r2(p.back), r2(p.fwd)]]));
    const C = M.cont, TR = M.traf;
    return { cont: { n: C.n, zone: C.zone, ph: C.ph, rmax: r2(C.rmax), ex: C.ex, byZone: C.byZone, traf: C.traf, trafZone: C.trafZone, trafPh: C.trafPh },
      ev: M.ev.slice(0, 12), nev: M.ev.length, nan: M.nan, overl: ov.slice(0, 5), orderChanges: M.orderChanges, push,
      over: r2(M.over), overEx: M.overEx, vmin: Object.fromEntries(Object.entries(M.vmin).map(([k, o]) => [k, [r1(o.v), r1(o.s)]])),
      traf: { steps: TR.steps, n: Object.keys(TR.ids).length, over: r2(TR.over), overEx: TR.overEx, vk: r2(TR.vk), vkEx: TR.vkEx },
      passes: M.passes.map(p => ({ car: p.car, z: p.z, vin: r1(p.vin), vmin: r1(p.vmin), vminIn: p.vminIn < 1e8 ? r1(p.vminIn) : null, vmax: r1(p.vmax), tz: r2(p.tz), lat: r2(p.latmax), over: r2(p.over), air: r2(p.air), apex: r2(p.apex), aymax: r2(p.aymax), vto: r1(p.vto), vld: r1(p.vld), ali: r2(p.ali), edge: r2(p.edge), scrub: r1(p.scrub), wall: r1(p.wall), vr: p.vdt > 0 ? r2(p.pathD / p.vdt) : null })) };
  };
  CUR = M; return M;
}
function sim(g, M, stop, tmax) { const t1 = G.t + tmax; while (G.t < t1 && !stop()) { Tp(Ep); M.tick(); } M.finish(); }

/* ======================================================================= Kindprozess: Szenarien */
function scRace(T) { // Frage 1+2: Rennen R, 6 Autos (5 Gegner + Spieler per Autopilot), 2 Runden, Abkürzungen zu (Vergleich ohne Zufall der Abzweigwahl)
  const g = newRace({ type: 'R', riv: 5, laps: 2, sc: [0, 0, 0, 0, 0, 0] }), M = makeMonitor(g, T), t0 = Date.now();
  sim(g, M, () => g.cars.every(c => c.fin), 900);
  return Object.assign(M.summary(), { ms: Date.now() - t0, t: r1(G.t), cars: g.cars.map(c => ({ gi: c.gi, nm: c.nm, fin: c.fin, ft: r2(c.ft), lt: c.lt.map(r2), hx: r2(c.hx), hz: r2(c.hz) })) });
}
const PACKS = [ // Frage 3: Pulk 6 Autos, 8 m Abstand, 35 m/s (Spitze bei s0); Ende, wenn alle 30 m hinter send sind
  { id: 'a', name: 'Looping (Spitze 150 m davor = auf Hügel 5282)', s0: 5310, send: 5504 },
  { id: 'a2', name: 'Looping zweireihig (lat ±1,3)', s0: 5310, send: 5504, stag: 1 },
  { id: 'b', name: 'Korkenzieher (Spitze 90 m davor)', s0: 5560, send: 5734 },
  { id: 'c', name: 'Hügel 5282 (Spitze 150 m davor)', s0: 5132, send: 5326 },
  { id: 'd', name: 'Kontrolle Gerade s≈2700 ohne Stunt', s0: 2700, send: 2860, tmax: 5 },
];
function scPack(T, P) {
  const g = newRace({ type: 'R', riv: 5, laps: 3, sc: [0, 0, 0, 0, 0, 0] }); g.t = 20;
  g.cars.forEach((c, i) => place(c, P.s0 - 8 * i, P.stag ? (i & 1 ? -1.3 : 1.3) : 0, 35, T));
  const ord0 = g.cars.slice().sort((a, b) => b.D - a.D).map(c => c.gi).join('');
  const M = makeMonitor(g, T, { t0: 20 });
  sim(g, M, () => g.cars.every(c => G.dir * (Ih(c) - P.send) > 30), P.tmax || 14);
  return Object.assign(M.summary(), { id: P.id, name: P.name, ord0, ord1: g.cars.slice().sort((a, b) => b.D - a.D).map(c => c.gi).join(''), vend: g.cars.map(c => r1(c.v)), t: r1(G.t - 20) });
}
function scCollisionUnit(T) { // Kollisionsfunktion bp direkt: Abstand echt 8 m Bahn im 3D-Rahmen (darf nicht kollidieren); Rennauto/Verkehr gleichauf auf der Kuppe (muss kollidieren)
  const g = newRace({ type: 'R', riv: 1, laps: 3, traf: 1, sc: [0, 0, 0, 0, 0, 0] }); g.t = 20;
  const A = g.cars[0], B = g.cars[1], out = { frame: [], hill: [] };
  const hitOf = (t, r) => { const h0 = G.hit; G.hit = 0; globalThis.__bp0(t, r, Ep, 0); const h = G.hit; G.hit = h0; return h; };
  for (const z of T.zones) {
    if (z.k === 'hill') continue;
    let n = 0, hits = 0, worst = null;
    for (let s = z.a + 1; s < z.a + z.l - 1; s += 0.5) {
      // B so weit vor A, dass die echte Bahnlänge dazwischen 8 m beträgt (Kollisionsbox-Summe hz ≈ 4,5 m)
      let s2 = s, acc = 0; const step = 0.05;
      if (T.FF) { while (acc < 8 && s2 < z.a + z.l + 20) { const F = T.geo.FF3(s2 + step / 2); acc += step * (F ? F.k : 1); s2 += step; } } else s2 = s + 8;
      place(A, s, 0, 30, T); place(B, s2, 0, 30, T); A.gh = B.gh = 0;
      n++; const h = hitOf(A, B); if (h) { hits++; if (!worst || s2 - s < worst.ds) worst = { s: r1(s), ds: r2(s2 - s), echt: 8 }; }
    }
    out.frame.push({ z: z.id, n, hits, worst });
  }
  const tr = g.traf.find(t => !t.X); tr.gh = 0; tr.off = 0;
  for (const z of T.zones) {
    if (z.k !== 'hill') continue;
    let n = 0, miss = 0, ex = null;
    for (let s = z.a + 1; s < z.a + z.l - 1; s += 0.5) {
      place(A, s, -1.9, 30, T); A.gh = 0; tr.s = s + 2; tr.lat = -1.9; tr.v = 15; tr.dir = 1;
      n++; if (!hitOf(A, tr)) { miss++; if (!ex) ex = { s: r1(s), ay: r2(A.ay || 0) }; }
    }
    out.hill.push({ z: z.id, n, miss, ex });
  }
  return out;
}
function scRampSide(T) { // Hügel seitlich befahren: Auto neben der Rampe (|lat|>W) wechselt auf der Kuppe auf die Rampe; Teleport/Reset auf die Kuppe
  if (!T.FF) return { skip: 1 };
  const z = T.zones.find(q => q.k === 'hill' && q.a === 5282) || T.zones.find(q => q.k === 'hill'), out = [];
  for (const mode of ['Teleport/Reset auf die Kuppe', 'quer 3,6 m/s von neben die Rampe']) {
    const g = newRace({ type: 'R', riv: 1, laps: 3, sc: [0, 0, 0, 0, 0, 0] }); g.t = 20;
    const c = g.cars[0]; place(g.P, z.a - 1500, 0, 30, T);
    if (mode[0] === 'T') place(c, z.a + 14, 0, 30, T, true); else place(c, z.a + 10, z.W + 0.3, 30, T);
    let aymax = 0, air = 0, t = 0, err = null;
    try {
      while (t < 6) { if (mode[0] === 'q' && Ih(c) > z.a + 14 && c.lat > z.W - 0.6) c.lat -= 0.03; Tp(Ep); t += Ep; aymax = Math.max(aymax, c.ay || 0); if (c.aj) air += Ep; }
    } catch (e) { err = String(e); }
    out.push({ mode, z: z.id, aymax: r1(aymax), air: r2(air), still: c.aj ? 1 : 0, err });
  }
  return out;
}
function scRenderAI(T) { // FF3cars (KI-Darstellung, reine Funktion): Flughöhe c.ay muss auch hinter dem Zonenende gezeigt werden
  if (!T.FF) return { skip: 1 };
  const out = [];
  for (const z of T.zones.filter(q => q.k === 'hill')) {
    const g = newRace({ type: 'R', riv: 1, laps: 3, sc: [0, 0, 0, 0, 0, 0] }); g.t = 20;
    const c = g.cars[0]; place(g.P, (z.a + 2000) % 7900, 0, 30, T); place(c, z.a - 30, 0, 42, T);
    let worst = 0, ws = null, t = 0;
    while (t < 4) {
      Tp(Ep); t += Ep; const s = Ih(c);
      if (c.aj && c.ay > 0.05) { const q = at(s, c.lat), e = { car: c, q: [q[0], q[1], q[2], q[3], s, c.lat], id: 'r' + c.gi, pit: 0 }; FF3cars([e]); const d = c.ay - (e.q[1] - q[1]); if (d > worst) { worst = d; ws = s; } }
    }
    out.push({ z: z.id, end: z.a + z.l, worst: r2(worst), s: r1(ws) });
  }
  return out;
}
function scTraffic(T, rev) { // Frage 4: Verkehr traf:1 – Feld vor Hügel 5282, Verkehr fährt aus beiden Richtungen auf Looping/Korkenzieher zu
  // (zeitlich so gesetzt, dass er das Feld dort trifft; wer im Original-Code in den Rahmen fährt, wird gemessen)
  const g = newRace({ type: 'R', riv: 5, laps: 3, traf: 1, rev: rev ? 1 : 0, sc: [0, 0, 0, 0, 0, 0] }); g.t = 20;
  const s0 = rev ? 5800 : 5150, send = rev ? 5200 : 5800;
  g.cars.forEach((c, i) => place(c, s0 - G.dir * (10 * (i >> 1) + 3), (i & 1 ? -1.6 : 1.6) * G.dir, 32, T));
  const pool = g.traf.filter(t => !t.X && !t.ln && !t.off), spots = [[5380, 1, 14], [5580, -1, 15], [5580, 1, 8], [5900, -1, 14], [5300, 1, 10], [5230, 1, 12]]; // letzter: wird auf Hügel 5282 überholt/übersprungen
  spots.forEach((p, i) => { const t = pool[i]; if (!t) return; t.s = p[0]; t.dir = p[1]; t.v = t.v0 = p[2]; t.gh = 0; Uv(t); });
  const M = makeMonitor(g, T, { t0: 20 }), t0 = Date.now();
  sim(g, M, () => g.cars.every(c => G.dir * (Ih(c) - send) > 0), 40);
  // Spurlage aller Verkehrs-Fahrzeugtypen (ohne Mehrspur-Zonen Kl) mitten im schmalen Deck, beide Richtungen: Uv wie in np
  let lane = { over: -9, ex: null };
  for (const t of g.traf) if (!t.X && !t.ln) for (const z of T.zones) if (z.k !== 'hill') for (const d of [1, -1]) {
    const s = z.a + z.l / 2, keep = [t.s, t.dir, t.lat, t.po]; t.s = s; t.dir = d; t.po = 0; Uv(t);
    const o = Math.abs(t.lat) + t.hx - T.deck(z, s); if (o > lane.over) lane = { over: r2(o), ex: { k: t.k, hx: r2(t.hx), lat: r2(t.lat), z: z.id, deck: r2(T.deck(z, s)) } };
    t.s = keep[0]; t.dir = keep[1]; t.lat = keep[2]; t.po = keep[3];
  }
  return Object.assign(M.summary(), { ms: Date.now() - t0, t: r1(G.t - 20), rev: rev ? 1 : 0, lane });
}
function scExplore(T) { // Frage 4: EXPLORE (type X), Spieler allein per Autopilot, Verkehr an, Standard-Abkürzungen (auch Tunnel offen)
  const g = newRace({ type: 'X', riv: 0, traf: 1, wx: 3 }), M = makeMonitor(g, T), t0 = Date.now();
  sim(g, M, () => g.P.D >= g.L, 400);
  return Object.assign(M.summary(), { ms: Date.now() - t0, t: r1(G.t), D: r1(g.P.D), bn: g.P.bn, sc: g.sc.join('') });
}
function scHuman(T) { // Spieler von Hand (zv-Pfad mit Dl-Eingabe statt Autopilot): Hangabtrieb A2/FFsl, Grip im Flug A20, Mindesttempo
  const runs = [['Vollgas Hügel 5282 → Looping → Korkenzieher', 5150, 30, 1, 5800], ['Hügel 2950 Vollgas', 2850, 30, 1, 3060], ['Looping langsam (12 m/s, kein Gas)', 5440, 12, 0, 5520], ['Korkenzieher langsam (10 m/s, kein Gas)', 5630, 10, 0, 5740],
    ['Looping, ab 30 m davor voll nach links gelenkt', 5400, 30, 1, 5520, 1], ['Korkenzieher, ab 30 m davor voll nach rechts gelenkt', 5590, 30, 1, 5740, -1]], out = [];
  for (const [name, s0, v0, gas, s1, steer] of runs) {
    const g = newRace({ type: 'R', riv: 0, laps: 3, sc: [0, 0, 0, 0, 0, 0] }); g.t = 20; g.quiet = 0; // quiet 0: Boni/Stöße (bonus/Dp) laufen mit
    const p = g.P; p.ai = 0; p.hv = 0; place(p, s0, 0, v0, T);
    const M = makeMonitor(g, T, { t0: 20 }); let err = null, t = 0;
    try {
      while (t < 25 && G.dir * (Ih(p) - s1) < 0) {
        const w = p.va == null ? p.yo : p.va; Dl.st = steer && Ih(p) > s0 + 30 ? steer : Math.max(-1, Math.min(1, -0.35 * p.lat * G.dir - 2.5 * w)); Dl.th = gas; Dl.br = 0; Dl.nx = 0; Dl.hb = 0;
        Tp(Ep); M.tick(); t += Ep;
      }
    } catch (e) { err = String(e && e.stack).split('\n').slice(0, 2).join(' | '); }
    M.finish(); const S = M.summary();
    out.push({ name, t: r1(t), s: r1(Ih(p)), err, passes: S.passes, ev: S.ev, nan: S.nan, vmin: S.vmin[p.gi], steer: steer || 0, over: S.over });
    Dl.st = Dl.th = 0;
  }
  return out;
}
function stateHash(g) { return JSON.stringify(g.cars.map(c => [c.D, c.lat, c.v, c.yo, c.va, c.ay, c.ayv, c.ap, c.aj, c.lap, c.bp, c.bu, c.lt]).concat(g.traf.map(t => [t.s, t.lat, t.v, t.off]))); }
function scDet(T) { // Frage 5: zwei identische Läufe (Verkehr + Stunts + 6 Autos, 60 s) im selben Prozess, dazwischen andere Szenarien
  const g = newRace({ type: 'R', riv: 5, laps: 1, traf: 1 }); g.t = 0;
  g.cars.forEach((c, i) => place(c, 5100 - 10 * (i >> 1), i & 1 ? -1.6 : 1.6, 30, T));
  const t1 = G.t + 30; while (G.t < t1) Tp(Ep);
  return stateHash(g);
}

/* ======================================================================= Kindprozess: Ablauf */
async function child(variant, group) {
  const out = { variant, group, err: [], res: {} }, t0 = Date.now();
  const B = await buildSources(variant); out.build = B.info;
  installStubs();
  vm.runInThisContext(B.src.ws, { filename: variant + '-ws.js' });
  vm.runInThisContext(B.src.main, { filename: variant + '-main.js' });
  const geo = vm.createContext({ console }); // Geometrie für die Auswertung, getrennt von der Spielphysik
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'ref/ws.min.js'), 'utf8') + '\n;' + B.stunt, geo, { filename: 'geo.js' });
  const T = makeTools(variant, geo); installBpHook(T);
  out.zones = T.zones.map(z => ({ id: z.id, k: z.k, a: z.a, l: z.l, W: r2(z.W), N: z.N }));
  let mr = 0; const R0 = Math.random; Math.random = function () { mr++; if (mr === 1) out.mrAt = new Error().stack.split('\n').slice(2, 5).join(' <- '); return R0(); };
  const run = (k, f) => { const t1 = Date.now(); try { out.res[k] = f(); } catch (e) { out.err.push(k + ': ' + String(e && e.stack).split('\n').slice(0, 4).join(' | ')); } (out.tm = out.tm || {})[k] = Date.now() - t1; };
  if (group === 'A') run('race', () => scRace(T));
  else {
    let h1 = null, h2 = null;
    run('detA', () => { h1 = scDet(T); return 1; });
    for (const P of PACKS) run('pack_' + P.id, () => scPack(T, P));
    run('unit', () => scCollisionUnit(T));
    run('ramp', () => scRampSide(T));
    run('render', () => scRenderAI(T));
    run('traffic', () => scTraffic(T, 0));
    run('trafficRev', () => scTraffic(T, 1));
    run('explore', () => scExplore(T));
    run('human', () => scHuman(T));
    run('detB', () => { h2 = scDet(T); return 1; });
    out.res.det = { equal: h1 !== null && h1 === h2, len: h1 ? h1.length : 0, diffAt: h1 && h2 && h1 !== h2 ? [...h1].findIndex((ch, i) => ch !== h2[i]) : -1 };
  }
  out.mr = mr; out.ms = Date.now() - t0;
  process.stdout.write('\n@@RESULT@@' + JSON.stringify(out) + '\n');
}

/* ======================================================================= Eltern: Start, Vergleich, Ausgabe */
function spawnChild(variant, group) {
  return new Promise(res => {
    const p = cp.spawn(process.execPath, ['--max-old-space-size=700', __filename, '--child', variant, group], { stdio: ['ignore', 'pipe', 'pipe'] });
    let so = '', se = ''; p.stdout.on('data', d => (so += d)); p.stderr.on('data', d => (se += d));
    p.on('close', code => { const i = so.lastIndexOf('@@RESULT@@'); let r = null; if (i >= 0) try { r = JSON.parse(so.slice(i + 10).trim().split('\n')[0]); } catch (e) {} res(r || { variant, group, crash: 1, code, err: [('Kindprozess ' + variant + '/' + group + ' ohne Ergebnis, Exit ' + code + ': ' + (se || so).slice(-600))], res: {} }); });
  });
}
const pad = (s, n) => { s = String(s == null ? '–' : s); return s.length >= n ? s.slice(0, n - 2) + '… ' : s + ' '.repeat(n - s.length); };
const lpad = (s, n) => { s = String(s == null ? '–' : s); return s.length >= n ? s.slice(0, n) : ' '.repeat(n - s.length) + s; };
const fx = (x, d = 1) => (x == null || !isFinite(x) ? '–' : (+x).toFixed(d));
const mm = (a, d = 1) => { a = a.filter(x => x != null && isFinite(x)); return a.length ? (Math.min(...a) === Math.max(...a) ? fx(a[0], d) : fx(Math.min(...a), d) + '–' + fx(Math.max(...a), d)) : '–'; };
const mean = a => { a = a.filter(x => x != null && isFinite(x)); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; };

async function parent() {
  const t0 = Date.now(), verbose = ARGV.includes('--verbose');
  const jobs = [['ff', 'A'], ['orig', 'A'], ['ff', 'B'], ['orig', 'B']];
  const R = await Promise.all(jobs.map(([v, g]) => spawnChild(v, g)));
  const get = (v, g) => R.find(r => r.variant === v && r.group === g) || { res: {}, err: ['fehlt'] };
  const fA = get('ff', 'A'), oA = get('orig', 'A'), fB = get('ff', 'B'), oB = get('orig', 'B');
  const F = []; const err = (code, msg) => F.push(`FEHLER [${code}] ${msg}`);
  const evErr = (where, evs) => { // hängt/rückwärts je Art zusammengefasst
    const by = {}; for (const e of evs || []) if (e.k !== 'neben der Strecke') (by[e.k] = by[e.k] || []).push(e);
    for (const k in by) { const L = by[k]; err('E5', `${where}: ${k} ${L.length}× – Autos ${[...new Set(L.map(e => e.car))].join(',')}, s ${L[0].s}${L.length > 1 ? '…' + L[L.length - 1].s : ''}`); }
  };
  const out = []; const say = s => out.push(s);
  if (ARGV.includes('--json')) { const j = ARGV[ARGV.indexOf('--json') + 1]; if (j) fs.writeFileSync(j, JSON.stringify(R, null, 1)); }

  say(`node_race: Stuntbahn gegen Original, ohne Browser (Kindprozesse ${R.map(r => r.variant + '/' + r.group + ' ' + fx((r.ms || 0) / 1000) + ' s').join(', ')})`);
  const bi = fA.build || {}; say(`Bau ff: ${bi.patches || 0} Patches eingespielt${(bi.errs || []).length ? ', FEHLT: ' + bi.errs.join('; ') : ''}; Stunts: ${(fA.zones || []).map(z => z.id + (z.k === 'hill' ? '' : ' N=' + z.N)).join(', ')}`);
  if (bi.mod) say(`!!! VERSUCHSBAU mit Korrekturen aus NODE_RACE_MOD=${bi.mod} – nicht der Stand von src/ !!!`);
  if (verbose) for (const r of R) say(`   Zeiten ${r.variant}/${r.group}: ${JSON.stringify(r.tm || {})}`);
  for (const r of R) { for (const e of r.err || []) err('E1', `Ausnahme ${r.variant}/${r.group}: ${e}`); if ((bi.errs || []).length && r === fA) err('E0', 'Patch nicht anwendbar: ' + bi.errs.join('; ')); }
  for (const r of [fA, fB]) if (r.mr) err('E14', `Math.random während der Simulation (${r.variant}/${r.group}: ${r.mr}×, ${r.mrAt}) – Replays/Geister wären nicht deterministisch`);

  /* ---- Frage 1: Rennen ---- */
  const fr = fA.res.race, or = oA.res.race;
  if (fr && or) {
    say('\n1) Rennen R, 6 Autos (Spieler Autopilot), 2 Runden, Abkürzungen zu – Rundenzeiten [s] orig / ff (Δ)');
    say('   ' + pad('Auto', 12) + pad('Runde 1', 24) + pad('Runde 2', 24) + 'Ziel');
    let dmax = 0;
    for (const c of fr.cars) {
      const o = or.cars.find(x => x.gi === c.gi) || { lt: [] };
      const cell = i => `${fx(o.lt[i], 2)} / ${fx(c.lt[i], 2)} (${c.lt[i] != null && o.lt[i] != null ? (c.lt[i] - o.lt[i] >= 0 ? '+' : '') + fx(c.lt[i] - o.lt[i], 1) : '–'})`;
      say('   ' + pad(c.gi + ' ' + c.nm, 12) + pad(cell(0), 24) + pad(cell(1), 24) + (c.fin ? 'ja ' + fx(c.ft, 1) : 'NEIN'));
      if (!c.fin) err('E3', `Auto ${c.gi} ${c.nm} kommt im Rennen nicht ins Ziel (ff, ${fr.t} s)`);
      for (let i = 0; i < 2; i++) if (c.lt[i] != null && o.lt[i] != null) dmax = Math.max(dmax, c.lt[i] - o.lt[i]);
    }
    for (const c of or.cars) if (!c.fin) err('E3o', `Original: Auto ${c.gi} nicht im Ziel – Testaufbau prüfen`);
    if (dmax > 10) err('E4', `Rundenzeit bis ${fx(dmax)} s langsamer als das Original (erwartet ≈ +2 s für die längere Bahn in Looping/Korkenzieher)`);
    if (fr.nan) err('E2', `NaN im Rennen: ${JSON.stringify(fr.nan)}`);
  } else err('E1', 'Rennen ohne Ergebnis');

  /* ---- Frage 2: Stunt-Durchfahrten im Rennen ---- */
  if (fr) {
    say('\n2) Stunt-Durchfahrten im Rennen (ff; in Klammern orig): je Stunt alle Durchfahrten aller Autos');
    say('   ' + pad('Stunt', 11) + pad('n', 4) + pad('v ein', 14) + pad('v min', 14) + pad('Zeit Zone', 16) + pad('max|lat|', 12) + pad('Überh.', 8) + 'Hügel: Flug s / Gipfel m / Landestoß / Δv Flug / zv-Abzug / Randstoß');
    const zs = [...new Set(fr.passes.map(p => p.z))];
    for (const z of zs) {
      const P = fr.passes.filter(p => p.z === z), O = (or ? or.passes : []).filter(p => p.z === z);
      const hill = z.startsWith('hill');
      const dv = P.filter(p => p.vto != null && p.vld != null).map(p => p.vld - p.vto);
      say('   ' + pad(z, 11) + pad(P.length, 4) + pad(mm(P.map(p => p.vin)), 14) + pad(mm(P.map(p => p.vmin)) + (hill ? '' : ''), 14) + pad(fx(mean(P.map(p => p.tz)), 2) + ' (' + fx(mean(O.map(p => p.tz)), 2) + ')', 16) + pad(fx(Math.max(...P.map(p => p.lat)), 2) + ' (' + fx(Math.max(...O.map(p => p.lat), 0), 2) + ')', 12) + pad(hill ? '–' : fx(Math.max(...P.map(p => p.over)), 2), 8) +
        (hill ? `${mm(P.map(p => p.air), 2)} / ${fx(Math.max(...P.map(p => p.apex)), 2)} / ${fx(Math.max(...P.map(p => p.ali || 0)), 2)} / ${mm(dv)} / ${fx(Math.min(0, ...P.map(p => p.scrub || 0)))} / ${fx(Math.min(0, ...P.map(p => p.wall || 0)))}` : `ay im Rahmen max ${fx(Math.max(...P.map(p => p.aymax)), 2)}, vmin nach Einfahrt ${mm(P.map(p => p.vminIn))}, Bahntempo/v ${mm(P.map(p => p.vr), 2)}`));
    }
    const ev = fr.ev.filter(e => e.k !== 'neben der Strecke');
    say(`   hängt/rückwärts: ${ev.length ? JSON.stringify(ev) : 'keine'}; neben der Strecke: ${fr.ev.filter(e => e.k === 'neben der Strecke').length}; NaN: ${fr.nan ? JSON.stringify(fr.nan) : 'keins'}; Kontakte ${fr.cont.n} (orig ${or ? or.cont.n : '–'}), davon in Stunt-Zonen ${fr.cont.zone}, Phantom ${fr.cont.ph}; ineinander > 0,3 s: ${fr.overl.filter(o => o.t > 0.3).length}`);
    evErr('Rennen', ev);
    const lost = fr.passes.filter(p => p.scrub != null && p.scrub < -3);
    if (lost.length) { const w = lost.reduce((a, b) => (b.scrub < a.scrub ? b : a)); err('E8', `Tempoverlust im Flug: ${lost.length} von ${fr.passes.filter(p => p.vto != null).length} Sprüngen verlieren bei Vollgas ohne Bremse > 3 m/s in der Luft (schlimmster: Auto ${w.car} ${w.z} ${w.vto} → ${w.vld} m/s, zv-Abzug ${w.scrub} m/s)`); }
    const wl = fr.passes.filter(p => p.wall != null && p.wall < -3);
    if (wl.length) { const w = wl.reduce((a, b) => (b.wall < a.wall ? b : a)); err('E18', `Seitendrift im Flug: ${wl.length} Sprünge enden mitten in der Luft am Fahrbahnrand (Wandstoß, schlimmster Auto ${w.car} ${w.z}: ${w.wall} m/s) – Hügel liegt in einer Kurve, im Flug folgt das Auto der Kurve nicht`); }
    const vrb = fr.passes.filter(p => p.vr != null && Math.abs(p.vr - 1) > 0.15);
    if (vrb.length) err('E17', `Bahntempo im 3D-Rahmen weicht > 15 % von v ab (FFw/Streckung k): ${JSON.stringify(vrb.slice(0, 3).map(p => [p.car, p.z, p.vr]))}`);
    const ov = fr.passes.filter(p => p.over > 0.15);
    if (ov.length) err('E7', `Korridor: ${ov.length} Durchfahrten mit Karosserie > 0,15 m über der Deckkante (max ${fx(Math.max(...ov.map(p => p.over)), 2)} m)`);
    const slow = fr.passes.filter(p => p.vminIn != null && p.vminIn < 12);
    if (slow.length) err('E15', `Mindesttempo im 3D-Rahmen unterschritten: ${JSON.stringify(slow.slice(0, 3))}`);
    const ovl = fr.overl.filter(o => o.t > 0.3); if (ovl.length) err('E10', `Rennen: Autos stehen ineinander (echte 3D-Lage) ${JSON.stringify(ovl)}`);
    if (fr.cont.ph) err('E9', `Rennen: ${fr.cont.ph} Phantom-Kontakte (Kollision gemeldet, echte Bahnlage weit auseinander), z. B. ${JSON.stringify(fr.cont.ex[0])}`);
  }

  /* ---- Frage 3: Pulk ---- */
  say('\n3) Pulk: 6 Autos, 8 m Abstand, 35 m/s – Werte ff (orig)');
  say('   ' + pad('Test', 48) + pad('Kontakte', 10) + pad('Phantom', 9) + pad('echt/Logik', 11) + pad('zurück m', 13) + pad('v min', 13) + pad('Reihenfolge (Wechsel)', 23) + pad('ineinander', 11) + 'Überh.');
  for (const P of PACKS) {
    const f = fB.res['pack_' + P.id], o = oB.res['pack_' + P.id]; if (!f) { err('E1', 'Pulk ' + P.id + ' ohne Ergebnis'); continue; }
    const back = x => x ? Math.min(0, ...Object.values(x.push).map(p => p[0])) : null;
    const vmn = x => x ? Math.min(...Object.values(x.vmin).map(p => p[0])) : null;
    say('   ' + pad(P.id + ') ' + P.name, 48) + pad(f.cont.n + ' (' + (o ? o.cont.n : '–') + ')', 10) + pad(f.cont.ph + ' (' + (o ? o.cont.ph : '–') + ')', 9) + pad(f.cont.ph ? '×' + fx(f.cont.rmax, 1) : '–', 11) + pad(fx(back(f), 1) + ' (' + fx(back(o), 1) + ')', 13) + pad(fx(vmn(f)) + ' (' + fx(vmn(o)) + ')', 13) + pad(f.ord0 + '→' + f.ord1 + ' ' + f.orderChanges + (o ? ' (' + o.orderChanges + ')' : ''), 23) + pad(f.overl.length ? fx(Math.max(...f.overl.map(q => q.t)), 2) + ' s' : '–', 11) + (f.over > -9 ? fx(f.over, 2) : '–'));
    if (verbose) { say('      ff: ' + JSON.stringify({ ex: f.cont.ex, push: f.push, vmin: f.vmin, passes: f.passes.map(p => [p.car, p.z, p.vin, p.vmin, p.vto, p.vld, p.over]) })); }
    if (f.cont.ph) err('E9', `Pulk ${P.id}: ${f.cont.ph} Phantom-Kontakte – Kollision in s/lat, echte Bahn bis ×${fx(f.cont.rmax, 1)} länger (z. B. ${JSON.stringify(f.cont.ex[0])}); orig ${o ? o.cont.ph : '–'}`);
    const ovl = f.overl.filter(q => q.t > 0.3); if (ovl.length) err('E10', `Pulk ${P.id}: Autos stehen ineinander ${JSON.stringify(ovl)}`);
    evErr('Pulk ' + P.id, f.ev);
    if (f.nan) err('E2', `Pulk ${P.id}: NaN ${JSON.stringify(f.nan)}`);
    if (f.over > 0.15) err('E7', `Pulk ${P.id}: Karosserie ${fx(f.over, 2)} m über der Deckkante ${JSON.stringify(f.overEx)}`);
    const lost = f.passes.filter(p => p.scrub != null && p.scrub < -3); if (lost.length) err('E8', `Pulk ${P.id}: ${lost.length} Autos verlieren im Flug bei Vollgas > 3 m/s (zv-Abzug bis ${fx(Math.min(...lost.map(p => p.scrub)))} m/s)`);
  }
  const fu = fB.res.unit, ou = oB.res.unit;
  if (fu) {
    say('   bp direkt – Looping/Korkenzieher, Abstand 8 m echte Bahn (Soll: kein Kontakt): ' + fu.frame.map(x => `${x.z} ${x.hits}/${x.n} Kontakte${x.worst ? ' (Δs nur ' + x.worst.ds + ' m)' : ''}`).join(', ') + (ou ? ' | orig 8 m s: ' + ou.frame.map(x => x.hits + '/' + x.n).join(', ') : ''));
    say('   bp direkt – Rennauto auf der Rampe, Verkehr 2 m davor gleiche Spur (Soll: Kontakt): ' + fu.hill.map(x => `${x.z} verfehlt ${x.miss}/${x.n}${x.ex ? ' (ab ay=' + x.ex.ay + ')' : ''}`).join(', ') + (ou ? ' | orig verfehlt ' + ou.hill.map(x => x.miss + '/' + x.n).join(', ') : ''));
    for (const x of fu.frame) if (x.hits) err('E9', `bp: im ${x.z} melden ${x.hits} von ${x.n} Proben Kontakt, obwohl die Autos 8 m Bahn auseinander sind (Δs ${x.worst.ds} m) – Höhentest trennt nicht, c.ay=0 im Rahmen`);
    for (const x of fu.hill) if (x.miss) err('E16', `bp: auf ${x.z} wird Verkehr in ${x.miss} von ${x.n} Lagen durchfahren (Höhentest A10 zieht c.ay ab, Verkehr hat kein ay, wird aber auf der Rampe gezeigt)`);
  }

  /* ---- Sonderfälle ---- */
  say('\n   Sonderfälle (nur ff)');
  for (const x of fB.res.ramp || []) { say(`   Hügel seitlich: ${x.mode} (${x.z}): Flughöhe max ${x.aymax} m, Flugzeit ${x.air} s${x.still ? ' (fliegt nach 6 s noch)' : ''}`); if (x.aymax > 10) err('E11', `Katapult am Hügel: ${x.mode} → ${x.aymax} m hoch (${x.air} s Flug) – Vertikaltempo aus Höhensprung/dt`); }
  for (const x of fB.res.render || []) { say(`   KI-Darstellung FF3cars ${x.z}: größte Lücke Flughöhe→Bild ${x.worst} m bei s=${x.s} (Zonenende ${x.end})`); if (x.worst > 0.5) err('E12', `FF3cars: KI im Flug wird hinter ${x.z} (s>${x.end}) bis ${x.worst} m zu tief gezeigt (fällt sichtbar auf die Straße)`); }

  /* ---- Frage 4: Verkehr, EXPLORE, Rückwärts, Spieler von Hand ---- */
  say('\n4) Verkehr / EXPLORE / Spieler von Hand');
  for (const k of ['traffic', 'trafficRev']) {
    const f = fB.res[k], o = oB.res[k]; if (!f) continue;
    say(`   Verkehr traf:1${f.rev ? ' rückwärts (Zusatz)' : ''} (${f.t} s): Kontakte ${f.cont.n} (orig ${o ? o.cont.n : '–'}), mit Verkehr ${f.cont.traf}, davon in Stunt-Zonen ${f.cont.trafZone}, Phantom ${f.cont.ph} (orig ${o ? o.cont.ph : '–'}); Verkehr im Rahmen: ${f.traf.n} Fz.${f.traf.n ? `, Überhang gefahren ${fx(f.traf.over, 2)} m, gemessenes Bahntempo bis ${fx(f.traf.vk, 2)}×v ${f.traf.vkEx ? JSON.stringify(f.traf.vkEx) : ''}` : ''}; Spurlage aller Typen (Uv) mitten im Deck ${fx(f.lane.over, 2)} m über der Kante; hängt/rückwärts ${f.ev.filter(e => e.k !== 'neben der Strecke').length}; NaN ${f.nan ? 'JA' : 'nein'}`);
    if (f.traf.n && Math.max(f.traf.over, f.lane.over) > 0.15) err('E13', `Verkehr${f.rev ? ' (rückwärts)' : ''} im Looping/Korkenzieher ragt bis ${fx(Math.max(f.traf.over, f.lane.over), 2)} m über die Deckkante (feste Spur |lat|=1,95, kein Einfädeln) ${JSON.stringify(f.lane.ex)}`);
    if (f.traf.vk > 1.5) err('E13', `Verkehr${f.rev ? ' (rückwärts)' : ''} rast durch den Looping: v=${f.traf.vkEx.v} m/s, auf der Bahn ${f.traf.vkEx.bahn} m/s (×${fx(f.traf.vk, 2)}; np rückt s ohne Streckung vor)`);
    if (f.cont.ph) err('E9', `Verkehr${f.rev ? ' rückwärts' : ''}: ${f.cont.ph} Phantom-Kontakte ${JSON.stringify(f.cont.ex[0])}`);
    evErr('Verkehr' + (f.rev ? ' rückwärts' : ''), f.ev);
    if (f.nan) err('E2', `Verkehr: NaN ${JSON.stringify(f.nan)}`);
    if (f.over > 0.15) err('E7', `Verkehr${f.rev ? ' rückwärts' : ''}: Rennauto ${fx(f.over, 2)} m über der Deckkante ${JSON.stringify(f.overEx)}`);
    const lost = f.passes.filter(p => p.scrub != null && p.scrub < -3); if (lost.length) err('E8', `Verkehr${f.rev ? ' rückwärts' : ''}: ${lost.length} Sprünge mit > 3 m/s zv-Abzug in der Luft`);
    const ovl = f.overl.filter(q => q.t > 0.3); if (ovl.length) err('E10', `Verkehr${f.rev ? ' rückwärts' : ''}: Autos stehen ineinander ${JSON.stringify(ovl)}`);
  }
  const fe = fB.res.explore, oe = oB.res.explore;
  if (fe) {
    say(`   EXPLORE (Abkürzungen ${fe.sc}, Verkehr): Runde ${fe.D >= 7980 ? 'geschafft' : 'NICHT geschafft'} in ${fe.t} s (orig ${oe ? oe.t : '–'} s), Abzweige ${fe.bn}, Stunts durchfahren: ${[...new Set(fe.passes.map(p => p.z))].join(', ') || 'keine'}; Kontakte ${fe.cont.n}; hängt/rückwärts ${fe.ev.filter(e => e.k !== 'neben der Strecke').length}; NaN ${fe.nan ? 'JA' : 'nein'}`);
    if (fe.D < 7980) err('E3', `EXPLORE: Autopilot schafft die Runde nicht (D=${fe.D})`);
    evErr('EXPLORE', fe.ev);
    if (fe.nan) err('E2', `EXPLORE: NaN ${JSON.stringify(fe.nan)}`);
  }
  for (const [i, h] of (fB.res.human || []).entries()) {
    const o = (oB.res.human || [])[i] || {};
    const ps = h.passes.map(p => `${p.z} ein ${p.vin} min ${p.vmin}${p.vto != null ? ' Flug ' + p.air + ' s ' + p.vto + '→' + p.vld + ' m/s' : ''}${p.vminIn != null ? ' (nach Einfahrt ≥ ' + p.vminIn + ', Bahntempo/v ' + p.vr + ')' : ''}`).join('; ');
    say(`   Hand: ${h.name}: ${ps || 'keine Zone'}${h.steer ? '; Karosserie über der Deckkante max ' + fx(h.over, 2) + ' m' : ''}${h.err ? ' AUSNAHME ' + h.err : ''}; orig v min ${o.vmin ? o.vmin[0] : '–'}`);
    if (h.steer && h.over > 0.15) err('E7', `Spieler von Hand verlässt das Deck: ${h.name} → Karosserie ${fx(h.over, 2)} m über der Deckkante (FFfun zieht nur weich, die Fahrbahngrenzen gW/fv kennen das Deck nicht)`);
    if (h.err) err('E1', `Spieler von Hand (${h.name}): ${h.err}`);
    for (const p of h.passes) { if (p.scrub != null && p.scrub < -3) err('E8', `Spieler von Hand: ${p.z} ${p.vto} → ${p.vld} m/s in der Luft bei Vollgas (zv-Abzug ${p.scrub} m/s: Untersteuer-Abzug bei Grip×0,05)`); if (!h.steer && p.vminIn != null && p.vminIn < 12) err('E15', `Spieler von Hand: ${p.z} nur ${p.vminIn} m/s im Rahmen`); }
    evErr(`Spieler von Hand (${h.name})`, h.ev);
  }

  /* ---- Frage 5: Determinismus ---- */
  const fd = fB.res.det, od = oB.res.det;
  say(`\n5) Determinismus: zwei gleiche Läufe (6 Autos + Verkehr, 30 s über Hügel/Looping/Korkenzieher, dazwischen alle anderen Szenarien): ff ${fd && fd.equal ? 'identisch' : 'VERSCHIEDEN'} (orig ${od && od.equal ? 'identisch' : 'verschieden'}); Math.random in der Simulation: ff ${fA.mr || 0}+${fB.mr || 0}×, orig ${oA.mr || 0}+${oB.mr || 0}×`);
  if (!fd || !fd.equal) err('E14', `Zwei identische Läufe liefern verschiedene Endzustände (ff, erste Abweichung an Zeichen ${fd ? fd.diffAt : '?'})`);

  say(`\nLaufzeit ${fx((Date.now() - t0) / 1000)} s. Nicht in Node prüfbar: Bild (WebGL), Kamera im Bild, Ton, DOM/HUD – nur deren Eingangsgrößen (FF3cars, Kollision, Physik).`);
  console.log(out.join('\n'));
  if (F.length) { console.log('\n' + [...new Set(F)].join('\n')); console.log(`\n${new Set(F).size} FEHLER (Ursachen und Korrekturvorschläge: notes/A6_race_sim.md)`); process.exit(1); }
  console.log('\nalles ok'); process.exit(0);
}

if (ARGV[0] === '--child') child(ARGV[1], ARGV[2]).then(() => process.exit(0), e => { process.stdout.write('\n@@RESULT@@' + JSON.stringify({ variant: ARGV[1], group: ARGV[2], err: ['Abbruch: ' + String(e && e.stack)], res: {} }) + '\n'); process.exit(0); });
else parent();
