#!/usr/bin/env node
/* node_probe.cjs – Beleg ohne Browser für Prototyp B4 (F&F als Render-Backend, FFR-Fremdmodus).
   Lädt out/ws.js + out/main.js + out/ffb.js (von build_probe.mjs: B4-Patches auf dem ORIGINAL ff/ref) mit DOM-Stubs per
   vm.runInThisContext – gleicher Global-Namensraum wie im Browser (Muster notes/A4_nodesim.js, tests/node_race.cjs).
   WebGL fehlt: Ps (VAO-Upload) ist eine Attrappe, render() fängt nur das Frame-Objekt qa ab, gl/ys/ac/nc werden als „da“ gesetzt.
   Geprüft: Boot-Patches (If, eS, _S, loop), Kamera (view/proj/vpn/pvp, TAA-Jitter, Vorbild), Autos (Karosserie- und Radmatrizen,
   Vorbild-Matrizen pm, Lack, Fernbereich), Lichtrichtung aus der Matrix (A15/A15b), keine F&F-Welt (xy, bR, sR, Ampeln, Rauch,
   Rotoren, Portal, Garage, Tunnel), Sichtbarkeit eigener Chunks (Kamera-Keil + Rechteck), Kontaktschatten, LOOK.
   Aufruf: nice -n 10 node --max-old-space-size=700 ff/proto/B4/node_probe.cjs   → Ausgabe + out/node_probe.json; Exit 0 = alles ok */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const OUT = path.join(__dirname, 'out');
const REP = { checks: [], ok: 0, fail: 0, ms: {}, werte: {} };
function check(name, cond, info) {
  REP.checks.push({ name, ok: !!cond, info });
  cond ? REP.ok++ : REP.fail++;
  console.log((cond ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 170) : ''));
}
const tic = () => Date.now();

/* ---------------- DOM-Stubs (wie notes/A4_nodesim.js) ---------------- */
function el(id) {
  return { id, style: {}, dataset: {}, textContent: '', innerHTML: '', className: '', disabled: true, width: 300, height: 300,
    addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, getContext() { return null; }, appendChild() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 360 }; }, querySelector() { return null; },
    querySelectorAll() { return []; }, focus() {}, setAttribute() {}, cloneNode() { return el(id); }, parentNode: { replaceChild() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } };
}
const els = {}, store = { ff_epoch: '1' };
let RAF = 0;
globalThis.window = globalThis.self = globalThis;
globalThis.location = { hash: '', href: 'http://local/probe.html', search: '' };
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = '' + v; }, removeItem: k => { delete store[k]; }, key: i => Object.keys(store)[i], get length() { return Object.keys(store).length; } };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { hidden: false, getElementById: id => els[id] || (els[id] = el(id)), createElement: () => el('x'), addEventListener() {}, body: el('body'), documentElement: el('html'), head: el('head') };
globalThis.screen = { width: 1280, height: 720 };
globalThis.innerWidth = 1280; globalThis.innerHeight = 720; globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = () => ++RAF; globalThis.addEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false }); globalThis.Worker = undefined;
const timers = [], st0 = globalThis.setTimeout;
globalThis.setTimeout = (f, ms) => { timers.push([f && f.name, ms]); return timers.length; }; // Rz plant Lz: nicht ausführen

/* ---------------- Laden (Reihenfolge wie out/probe.html: ws, ffb, main) ---------------- */
let t = tic();
for (const f of ['ws.js', 'ffb.js', 'main.js']) vm.runInThisContext(fs.readFileSync(path.join(OUT, f), 'utf8'), { filename: 'out/' + f });
globalThis.setTimeout = st0;
REP.ms.laden = tic() - t;
check('FFR nach dem Laden: Objekt aus ffb.js, von B4-0 in main übernommen (self.FFR), on=1, noch nicht bereit', FFR && FFR === self.FFR && FFR.on === 1 && FFR.ok === 0 && typeof FFR.frame === 'function', { on: FFR.on, ok: FFR.ok, ver: FFR.ver });
check('Rz hat nur Lz geplant (setTimeout 30 ms), Lz läuft hier nicht', timers.length === 1 && timers[0][1] === 30, timers);

/* ---------------- Boot-Patches ---------------- */
let r = If();
check('B4-1 If(): Modus „page (FFR)“, kein Render-Worker', r === 0 && ST.rt === 'page (FFR)', { r, rt: ST.rt });
let jobs = eS();
check('B4-2 eS(): nur die 6 Automodell-Jobs, Phase 2 leer', JSON.stringify(jobs) === JSON.stringify([[['car', 0], ['car', 1], ['car', 2], ['car', 3], ['car', 4], ['car', 5]], []]), jobs);
check('R.jobs() (aus eS in Lz, vor dem setTimeout-Rückruf von AUDIO.warm): AUDIO.warm ist die Attrappe', AUDIO.warm.ffr === 1 && !/AudioContext/.test(String(AUDIO.warm)), String(AUDIO.warm));
cs = 500; const st1 = steps.length;
_S();
check('B4-3 _S(): kein Chunk angefordert (iS leer, keine Schritte, keine Jobs)', Object.keys(iS).length === 0 && steps.length === st1 && JS.length === 0, { iS: Object.keys(iS).length, steps: steps.length - st1 });
FFR.on = 0;
r = If(); const rt0 = ST.rt;
const jobs0 = eS();
_S(); const req0 = Object.keys(iS).length, steps0 = steps.length - st1;
for (const k of Object.keys(iS)) delete iS[k];
steps.length = st1;
FFR.on = 1; ST.rt = 'page (FFR)';
check('Gegenprobe FFR.on=0: If/eS/_S wie im Original (Worker-Probe, volle Jobliste, Chunks um cs angefordert)',
  /^page \(this browser/.test(rt0) && jobs0[0][0][0] === 'road' && jobs0[0].some(j => j[0] === 'land') && req0 > 0,
  { rt0, phase1: jobs0[0].length, phase2: jobs0[1].length, chunksAngefordert: req0, schritte: steps0 });
const raf0 = RAF;
loop(16);
check('B4-4 loop() vor der Bereitschaft: läuft weiter (rAF neu angemeldet, bL/MS ohne Fehler)', RAF === raf0 + 1 && FFR.ok === 0, { raf: RAF - raf0 });

/* ---------------- „Laden“: Automodelle wie die Welt-Worker (Ko("car",k) → rx), GL als Attrappe ---------------- */
let VAO = 0;
globalThis.Ps = function (a, n, ix, pk) { return { v: { vao: ++VAO }, n: ix.length, g: 0, bf: [], pk: pk || 32, stub: 1 }; };
t = tic();
for (let k = 0; k < 6; k++) Ko('car', k, rx);
REP.ms.autos = tic() - t;
gl = new Proxy({}, { get: () => () => null }); ys = 1; ac = { stub: 'atlas' }; nc = { stub: 'leaf' };
let readyCalls = 0; FFR.onready = () => readyCalls++;
check('vorher: Spielerauto lw durch qd() gesetzt (wie im Original beim Laden)', !!lw, { lw: !!lw });
const raf1 = RAF;
loop(32);
check('B4-4 loop() nach der Bereitschaft: kehrt sofort zurück (keine rAF-Anmeldung), FFR.ok=1, onready 1×', RAF === raf1 && FFR.ok === 1 && readyCalls === 1, { raf: RAF - raf1, ok: FFR.ok, onready: readyCalls });
check('FFR.init: lw=null, Rauch Ow und Ampeln eE leer, xL=0, fade=1, LOOK gesetzt', lw === null && Ow.length === 0 && eE.length === 0 && xL === 0 && fade === 1 && nl === FFR.look, { look: nl, n: LOOKS[nl].n });
REP.werte.modelle = FFR.models().map(m => ({ ki: m.ki, name: m.name, size: m.size.map(x => +x.toFixed(3)), wheelR: m.wheelR, rad0: m.wheels[0] }));
/* Ursprung/Achsen der Automodelle: Hüllquader der Karosserie-Vertices (lokal) und alle 4 Radmitten von Modell 0 */
REP.werte.huellen = [0, 1, 2, 3, 4, 5].map(k => {
  const p = _l[k].m.pos, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], p[i + a])), (hi[a] = Math.max(hi[a], p[i + a]));
  return { ki: k, min: lo.map(x => +x.toFixed(3)), max: hi.map(x => +x.toFixed(3)) };
});
REP.werte.raeder0 = _l[0].meta.wheels.map(w => w.map(x => +x.toFixed(3)));
const H0 = REP.werte.huellen[0];
check('Automodell 0: Ursprung am Boden (Radmitte y = Radradius, Reifen berührt y=0), x symmetrisch, Räder vorn bei +z, Rad 0 links (+x)',
  Math.abs(_l[0].meta.wheels[0][1] - _l[0].meta.wheelR) < 1e-9 && Math.abs(H0.min[0] + H0.max[0]) < 0.05 && _l[0].meta.wheels[0][2] > 0 && _l[0].meta.wheels[0][0] > 0, { huelle: H0, raeder: REP.werte.raeder0 });
/* B4-12: begin() gesperrt, auch wenn der Start-Knopf freigegeben wäre */
GO.disabled = false;
begin({ preventDefault() {} }, -1);
check('B4-12 begin(): kein Rennstart (ww=0, G=null) selbst bei GO.disabled=false', ww === 0 && G === null, { ww, G });
GO.disabled = true;

/* ---------------- Zähler auf Funktionen, die im Fremdmodus nicht laufen dürfen ---------------- */
const CNT = {};
for (const n of ['xy', 'bR', 'sR', 'fE', 'wT', 'rotors', 'gantry', 'rE', 'Pd', 'nT', 'YE', 'rk', 'dA', 'JR', 'Tk']) {
  const f0 = globalThis[n]; CNT[n] = 0;
  globalThis[n] = function () { CNT[n]++; return f0.apply(this, arguments); };
}
let RENDER = [];
globalThis.render = function (qa) { RENDER.push(qa); };

/* ---------------- eigene Welt: 3 Klötze (pr(12) + box aus ws, wie B5 es liefern könnte) ---------------- */
function chunk(id, x0, z0, x1, z1) { const B = new pr(12); box(B, x0, 0, z0, x1, 2, z1, [0.5, 0.5, 0.5], 11, 0, 0, 0, 0); return FFR.addChunk(id, B); }
const chN = chunk('nah', -10, 15, 10, 35), chB = chunk('hinten', -10, -420, 10, -400), chF = chunk('fern', -10, 1500, 10, 1520);
check('addChunk: Rechteck bb aus den Vertices', JSON.stringify(chN.bb) === JSON.stringify([-10, 15, 10, 35]) && chN.y[0] === 0 && chN.y[1] === 2, { bb: chN.bb, y: chN.y });
/* gepackte Eingabe (Uo aus ws: 32 Byte/Vertex, wie die Welt-Worker liefern) → gleicher Hüllquader, dann wieder entfernen */
const Bp = new pr(12);
box(Bp, -10, 0, 15, 10, 2, 35, [0.5, 0.5, 0.5], 11, 0, 0, 0, 0);
const Up = Uo({ a: Bp.a, n: Bp.n, st: 12, ix: Bp.ix }), chP = FFR.addChunk('gepackt', Up);
check('addChunk mit gepacktem Puffer (Uo: pk=32, n in Byte): gleiches bb/y, danach removeChunk', Up.pk === 32 && JSON.stringify(chP.bb) === JSON.stringify(chN.bb) && chP.y[0] === 0 && chP.y[1] === 2 && (FFR.removeChunk('gepackt'), !FFR.world.chunks.gepackt && FFR.world.statics.length === 3),
  { pk: Up.pk, nByte: Up.n, vert: Up.n / Up.pk, idx: Up.ix.length, bb: chP.bb });

/* ---------------- unabhängige Mathematik (float64) ---------------- */
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) o[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k]; return o; };
const rot = (ax, an) => { const c = Math.cos(an), s = Math.sin(an); return ax === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : ax === 'y' ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
function quatOf(m) { // aus Rotationsmatrix (spaltenweise)
  const m00 = m[0], m01 = m[4], m02 = m[8], m10 = m[1], m11 = m[5], m12 = m[9], m20 = m[2], m21 = m[6], m22 = m[10], tr = m00 + m11 + m22; let s;
  if (tr > 0) { s = 0.5 / Math.sqrt(tr + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}
const maxd = (a, b) => { let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };
const maxrel = (a, b) => { let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(a[i] - b[i]) / Math.max(1, Math.abs(b[i]))); return d; };
const same = (a, b) => a && b && a.length === b.length && Array.prototype.every.call(a, (v, i) => v === b[i]);
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

/* Kamera: Weltlage = Ry(π+0,2)·Rx(−0,15)·Rz(0,05) (Blick etwa +z, leicht gesenkt und gerollt), three.js-Konvention */
Bf.width = 1280; Bf.height = 720;
const CR = mul(mul(rot('y', Math.PI + 0.2), rot('x', -0.15)), rot('z', 0.05)), POS = [3, 4, -10], FY = 0.8;
const camQ = quatOf(CR);
function viewOf(Rm, p) { // inverse(T·R) = Rᵀ · T(−p)
  const v = [Rm[0], Rm[4], Rm[8], 0, Rm[1], Rm[5], Rm[9], 0, Rm[2], Rm[6], Rm[10], 0, 0, 0, 0, 1];
  v[12] = -(Rm[0] * p[0] + Rm[1] * p[1] + Rm[2] * p[2]); v[13] = -(Rm[4] * p[0] + Rm[5] * p[1] + Rm[6] * p[2]); v[14] = -(Rm[8] * p[0] + Rm[9] * p[1] + Rm[10] * p[2]);
  return v;
}
function projOf(fy, asp, n, f) { const e = 1 / Math.tan(fy / 2); return [e / asp, 0, 0, 0, 0, e, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; }
const V1 = viewOf(CR, POS), P1 = projOf(FY, 1280 / 720, 0.25, 9600);

/* ---------------- Autos ---------------- */
const wA = [0, 1, 2, 3].map(v => model(20 + v, 1 + v * 0.1, 30 - v, 0.3 * v, 0.1, -0.2)); // beliebige, aber gültige Radmatrizen
const MD = new Float32Array([-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 6, 8, 25, 1]); // kopfüber (Looping-Scheitel), fährt +z
const travelE = [0.02, -0.01, 0, 0.03];
function cars(dz) {
  return [
    { id: 'A', model: 0, lack: [0.1, 0.5, 0.9], body: model(2, 0.5, 12 + dz, 0.3, 0.1, 0.2), wheels: wA.map(m => { const o = new Float32Array(m); o[14] += dz; return o; }), v: 12, brake: 1 },
    { id: 'B', model: 3, lack: [0.8, 0.1, 0.1], body: model(-4, 0, 20 + dz, -0.5, 0, 0), steer: 0.25, spin: 2 + dz, v: 10 },
    { id: 'C', model: 4, body: model(0, 0, 160 + dz, 0, 0, 0), v: 20 },
    { id: 'D', model: 5, lack: [0.9, 0.9, 0.2], body: (() => { const o = new Float32Array(MD); o[14] += dz; return o; })(), v: 15 },
    { id: 'E', model: 1, lack: [0.2, 0.7, 0.2], body: model(-10, 0, 30 + dz, 0.1, 0, 0), steer: 0.1, spin: 0.5, travel: travelE, v: 5 },
  ];
}
t = tic();
const C1 = cars(0);
const q1 = FFR.frame({ dt: 1 / 60, time: 3, cut: 1, cam: { pos: POS, quat: camQ, fovY: FY }, cars: C1 });
REP.ms.bild1 = tic() - t;
check('FFR.frame → aL → render: genau ein qa an render() übergeben', RENDER.length === 1 && RENDER[0] === q1, { render: RENDER.length });

/* Kamera */
check('Kamera: qa.eye = gelieferte Position', same(q1.eye, POS), q1.eye);
const dV = maxd(q1.view, V1);
check('Kamera: qa.view = inverse(Lage) aus Position + Quaternion (|Δ| < 2e-6)', dV < 2e-6, { maxAbs: dV });
const fwd = [-CR[8], -CR[9], -CR[10]];
check('Kamera: qa.fwd = Blickrichtung (−Z der Lage), qa.right = +X der Lage', Math.hypot(q1.fwd[0] - fwd[0], q1.fwd[1] - fwd[1], q1.fwd[2] - fwd[2]) < 1e-9 && Math.hypot(q1.right[0] - CR[0], q1.right[1] - CR[1], q1.right[2] - CR[2]) < 1e-9, { fwd: q1.fwd, right: q1.right });
const VPn1 = mul(P1, V1), dVPN = maxrel(q1.vpn, VPn1);
check('Projektion: qa.vpn = P(fovY senkrecht, 16:9, near 0,25, far 9600)·V (rel. < 2e-6)', dVPN < 2e-6, { maxRel: dVPN });
const J = VA[q1.fi % 8], Pj = P1.slice(); Pj[8] += (2 * (J[0] - 0.5)) / 1280; Pj[9] += (2 * (J[1] - 0.5)) / 720;
check('TAA: qa.proj = P + Jitter VA[fi%8] in proj[8]/[9]; qa.vp = proj·view', maxrel(q1.proj, Pj) < 2e-6 && maxrel(q1.vp, mul(Pj, V1)) < 2e-6 && Q.taa === 1,
  { fi: q1.fi, jitter: J, d8: q1.proj[8], d9: q1.proj[9] });
check('Schnitt (cut): qa.reset=1, qa.pvp = qa.vpn (kein Vorbild)', q1.reset === 1 && same(q1.pvp, q1.vpn), { reset: q1.reset });

/* Autos */
const mv = q1.movers, isBody = m => m.mask === 1;
REP.werte.movers1 = mv.length;
check('movers: A 1+4, B 1+4, C 1 (fern, ohne Räder), D 1+4, E 1+4 = 21; sonst nichts (kein Portal/Rotor/Boot/Hof)', mv.length === 21 && mv.filter(isBody).length === 5, { n: mv.length, karosserien: mv.filter(isBody).length });
function bodyOf(c) { return mv.find(m => isBody(m) && maxd(m.m, c.body) === 0); }
function wheelsAfter(b) { const i = mv.indexOf(b); return mv.slice(i + 1, i + 5); }
const bA = bodyOf(C1[0]), rkA = FFR.livery(0, [0.1, 0.5, 0.9]);
check('A: Karosserie-Matrix = geliefert (bitgleich), pm = m (erstes Bild), brk = 1, Lack per jl/Pd', !!bA && maxd(bA.pm, bA.m) === 0 && bA.brk === 1 && bA.vao === Hl['0_r' + rkA] && same(jl[rkA][1], [0.1, 0.5, 0.9]),
  { rk: rkA, far: bA && bA.far });
const wvA = bA ? wheelsAfter(bA) : [];
check('A: 4 Rad-movers = gelieferte W (bitgleich), vao = Radmodell 0, pm = m', wvA.length === 4 && wvA.every((m, i) => maxd(m.m, C1[0].wheels[i]) === 0 && maxd(m.pm, m.m) === 0 && m.vao === _l[0].wheel),
  wvA.map(m => [m.m[12], m.m[13], m.m[14]]));
const bB = bodyOf(C1[1]), wvB = bB ? wheelsAfter(bB) : [], nrB = _l[3].meta.wheelR;
const refB = FFR.wheelMats(3, C1[1].body, 0.35 * (0.25 / 0.35), (2 * nrB) / nrB), refB2 = FFR.wheelMats(3, C1[1].body, 0.25, 2);
const dB = Math.max(...wvB.map((m, i) => maxd(m.m, refB[i]))), dB2 = Math.max(...wvB.map((m, i) => maxd(m.m, refB2[i])));
check('B (ohne W): st() rechnet Räder selbst; FFR.wheelMats bildet das bitgleich nach (gleiche Eingaben)', wvB.length === 4 && dB === 0 && dB2 < 1e-6, { maxAbs: dB, maxAbsDirekt: dB2 });
check('B: Rad-pm ≠ m (Raddrehung im Bild: Bewegungsunschärfe), Karosserie-pm = m', wvB.length === 4 && maxd(wvB[0].pm, wvB[0].m) > 0 && maxd(bB.pm, bB.m) === 0, { d: wvB[0] && maxd(wvB[0].pm, wvB[0].m) });
const bC = bodyOf(C1[2]), iC = mv.indexOf(bC);
check('C (170 m): Karosserie mit far=true, keine Rad-movers', !!bC && bC.far === true && !(mv[iC + 1] && !isBody(mv[iC + 1]) && mv[iC + 1].vao === _l[4].wheel), { far: bC && bC.far });
const bE = bodyOf(C1[4]), wvE = bE ? wheelsAfter(bE) : [], refE = FFR.wheelMats(1, C1[4].body, 0.1, 0.5, travelE);
check('E (travel): W = FFR.wheelMats(…, Federweg) und genau so in den movers', wvE.length === 4 && wvE.every((m, i) => maxd(m.m, refE[i]) === 0), { y: wvE.map(m => +m.m[13].toFixed(4)) });

/* Lichter: Richtung aus der Matrix (A15/A15b) */
const lamps = [];
for (let i = 0; i < 8; i++) if (q1.lc[4 * i + 3] > 0) lamps.push({ p: [q1.lp[4 * i], q1.lp[4 * i + 1], q1.lp[4 * i + 2]], e: q1.lp[4 * i + 3], d: [q1.ld[3 * i], q1.ld[3 * i + 1], q1.ld[3 * i + 2]] });
REP.werte.lampen = lamps.map(l => ({ p: l.p.map(x => +x.toFixed(2)), e: +l.e.toFixed(2), d: l.d.map(x => +x.toFixed(3)) }));
const tTp = (M, x, y, z) => [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];
const xa5 = XA(_l[5].meta), pD = tTp(C1[3].body, 0, xa5[2], xa5[3] + 0.12), dD = norm3([0, 0.2, 1]);
const lD = lamps.find(l => Math.hypot(l.p[0] - pD[0], l.p[1] - pD[1], l.p[2] - pD[2]) < 1e-4);
check('D kopfüber: Scheinwerfer-Lampe an tT(M,…) mit Richtung vorn−0,2·oben = (0, 0,196, 0,981) – nicht (0, −0,2, 1)', !!lD && Math.hypot(lD.d[0] - dD[0], lD.d[1] - dD[1], lD.d[2] - dD[2]) < 1e-5, { lampe: lD && lD.d, soll: dD });
const xa0 = XA(_l[0].meta), MA = C1[0].body, pT = tTp(MA, 0, (xa0[6] + xa0[13]) / 2, -xa0[7] - 0.12);
const dT = norm3([-0.6 * MA[8] - 0.8 * MA[4], -0.6 * MA[9] - 0.8 * MA[5], -0.6 * MA[10] - 0.8 * MA[6]]);
const lT = lamps.find(l => Math.hypot(l.p[0] - pT[0], l.p[1] - pT[1], l.p[2] - pT[2]) < 1e-4);
check('A Bremslicht (brake=1): Lampe am Heck, Richtung −0,6·vorn − 0,8·oben aus der (geneigten) Matrix', !!lT && Math.hypot(lT.d[0] - dT[0], lT.d[1] - dT[1], lT.d[2] - dT[2]) < 1e-5, { lampe: lT && lT.d, soll: dT });

/* keine F&F-Welt, keine Strecken-Abhängigkeit */
check('nicht gelaufen: xy (Federung), bR/sR (Reifenspur/Partikel), fE/wT (Ampeln/Rauch), rotors/gantry/rE, rk/dA/JR/Tk', ['xy', 'bR', 'sR', 'fE', 'wT', 'rotors', 'gantry', 'rE', 'rk', 'dA', 'JR', 'Tk'].every(n => CNT[n] === 0), CNT);
check('nT (Kuppenabschattung) über FFR.nt: alle Lampen ohne Abschattung (lh=0)', CNT.nT > 0 && Array.prototype.every.call(q1.lh, (v, i) => i % 4 < 2 || v === 0), { nT: CNT.nT });
check('Tunnel/Garage/Umgebung: tu=null, tnc=0, gh aus, envOcc=0, fade=1, mix=1, pc=null', q1.tu === null && q1.tnc === 0 && q1.gh[2] === 0 && q1.gh[3] === 0 && q1.envOcc === 0 && q1.fade === 1 && q1.mix === 1 && q1.pc === null,
  { tu: q1.tu, gh: q1.gh, envOcc: q1.envOcc });
check('keine F&F-Fahrbahn/-Gelände/-Fernkulisse: road, land, terrain, far leer', !q1.road && !q1.land && !q1.terrain && !q1.far, { road: q1.road, land: q1.land, far: q1.far });

/* Sichtbarkeit eigener Chunks */
check('Chunks: „nah“ im Bild und in beiden Schatten-Kaskaden; „hinten“ (410 m hinter der Kamera) und „fern“ (1,5 km) verworfen',
  q1.statics.includes(chN) && !q1.statics.includes(chB) && !q1.statics.includes(chF) && q1.sc0.st.includes(chN) && q1.sc1.st.includes(chN) && !q1.sc1.st.includes(chB),
  { statics: q1.statics.map(d => d.id), sc0: q1.sc0.st.map(d => d.id), sc1: q1.sc1.st.map(d => d.id), FEown: FE.own });

/* Kontaktschatten (Straßen-Shader) */
const shIds = [];
for (let i = 0; i < 8; i++) shIds.push(q1.shad[4 * i] === 1e6 ? '-' : C1.find(c => Math.abs(c.body[12] - q1.shad[4 * i]) < 1e-6 && Math.abs(c.body[14] - q1.shad[4 * i + 1]) < 1e-6).id);
const iD = shIds.indexOf('D'), iA = shIds.indexOf('A');
check('Kontaktschatten: 5 Autos nach Abstand (A,B,D,E,C), Rest aus (1e6); D kopfüber ohne Schatten (w=1), A mit (w=0)',
  shIds.join('') === 'ABDEC---' && q1.shsz[4 * iD + 3] === 1 && q1.shsz[4 * iA + 3] === 0, { reihe: shIds.join(''), wD: q1.shsz[4 * iD + 3] });

/* ---------------- Bild 2: kein Schnitt, alles 1 m weiter, Kamera 0,5 m vor ---------------- */
const C2 = cars(1), POS2 = [3, 4, -9.5];
const q2 = FFR.frame({ dt: 1 / 60, cam: { pos: POS2, quat: camQ, fovY: FY }, cars: C2 });
const mv2 = q2.movers, bA2 = mv2.find(m => isBody(m) && maxd(m.m, C2[0].body) === 0), wvA2 = bA2 ? mv2.slice(mv2.indexOf(bA2) + 1, mv2.indexOf(bA2) + 5) : [];
check('Bild 2: reset=0, fi+1, pvp = vpn von Bild 1 (Vorbild für Bewegungsvektoren/TAA)', q2.reset === 0 && q2.fi === q1.fi + 1 && maxd(q2.pvp, q1.vpn) === 0, { fi: q2.fi });
check('Bild 2: Karosserie-pm von A = Matrix aus Bild 1; Rad-pm = W aus Bild 1', !!bA2 && maxd(bA2.pm, C1[0].body) === 0 && wvA2.length === 4 && wvA2.every((m, i) => maxd(m.pm, C1[0].wheels[i]) === 0 && maxd(m.m, C2[0].wheels[i]) === 0));
check('Bild 2: cvel = Kamerabewegung / dt = (0, 0, 30) m/s', Math.abs(q2.cvel[2] - 30) < 1e-6 && Math.abs(q2.cvel[0]) < 1e-9, q2.cvel);
const J2 = VA[q2.fi % 8];
check('Bild 2: neuer Jitter-Index', q2.proj[8] !== q1.proj[8] || q2.proj[9] !== q1.proj[9], { j1: J, j2: J2 });

/* ---------------- Bild 3: Schnitt ---------------- */
const q3 = FFR.frame({ dt: 1 / 60, cut: 1, cam: { pos: POS2, quat: camQ, fovY: FY }, cars: cars(2) });
const bA3 = q3.movers.find(isBody);
check('Bild 3 (cut): reset=1, Vorbild-Matrizen verworfen (pm = m)', q3.reset === 1 && same(q3.pvp, q3.vpn) && maxd(bA3.pm, bA3.m) === 0);

/* ---------------- andere Kamera-Eingaben ---------------- */
const q4 = FFR.frame({ dt: 1 / 60, cam: { view: q1.view, fovY: FY }, cars: [] });
check('cam.view (Sicht-Matrix) statt pos/quat: qa.view = geliefert (|Δ| < 2e-6), keine Autos → 0 movers', maxd(q4.view, q1.view) < 2e-6 && q4.movers.length === 0, { d: maxd(q4.view, q1.view) });
const q5 = FFR.frame({ dt: 1 / 60, cam: { pos: [0, 2, 0], tg: [0, 2, 10], up: [0, 1, 0], fovY: 1.0 }, cars: [] });
check('cam {pos,tg,up}: Blick +z, rechts = −x (vorn × oben)', Math.abs(q5.fwd[2] - 1) < 1e-12 && Math.abs(q5.right[0] + 1) < 1e-12 && Math.abs(q5.proj[5] - 1 / Math.tan(0.5)) < 1e-6, { fwd: q5.fwd, right: q5.right });

/* ---------------- Wetter/Tageszeit ohne Rennen ---------------- */
FFR.setLook(3);
const q6 = FFR.frame({ dt: 1 / 60, cam: { pos: POS, quat: camQ, fovY: FY }, cars: C1 });
check('LOOK 3 „NIGHT“ per FFR.setLook (Qd): nl, RAIN, Nebel ql im qa', nl === 3 && LOOKS[3].n === 'NIGHT' && q6.fogd === LOOKS[3].fog && Math.abs(q6.rain - 0.4 * LOOKS[3].rain) < 1e-12, { n: LOOKS[nl].n, fog: q6.fogd, rain: q6.rain });
check('Licht-Schalter hl aus LOOK.lamp>0,3 (wie tt des Spielerautos): Tag (LOOK 1) 0, Nacht (LOOK 3) 1', q1.hl === 0 && q6.hl === 1 && FFR.hl0 === 1, { lamp1: LOOKS[1].lamp, lamp3: LOOKS[3].lamp });
/* B4-13: Rücklicht der Fremdautos nachts – Lampe von E (ohne Bremse) mit hl=1 gegen hl=0 */
function lampAt(q, p) { for (let i = 0; i < 8; i++) if (q.lc[4 * i + 3] > 0 && Math.hypot(q.lp[4 * i] - p[0], q.lp[4 * i + 1] - p[1], q.lp[4 * i + 2] - p[2]) < 1e-4) return q.lc[4 * i + 3]; return 0; }
const xa1 = XA(_l[1].meta), pE = tTp(C1[4].body, 0, (xa1[6] + xa1[13]) / 2, -xa1[7] - 0.12);
const q7 = FFR.frame({ dt: 1 / 60, cam: { pos: POS, quat: camQ, fovY: FY }, cars: C1, env: { hl: 0 } });
const iE1 = lampAt(q6, pE), iE0 = lampAt(q7, pE);
check('B4-13 nachts: Rücklicht von E (Bremse 0) mit hl=1 genau 4,5× heller als mit hl=0 (nt: 0,1+0,35 statt 0,1)', iE0 > 0 && Math.abs(iE1 / iE0 - 4.5) < 1e-5 && q7.hl === 0, { hl1: iE1, hl0: iE0, verh: iE1 / iE0 });
/* optionale Effekt-Werte (env) */
const q8 = FFR.frame({ dt: 1 / 60, cam: { pos: POS, quat: camQ, fovY: FY }, cars: C1, env: { spd: 0.7, boost: 0.5, blur: 0.1, vpt: [0.5, 0.4], occ: 0.3, wet: 0.6 } });
check('env → qa: spd, bst, blur, vpt, envOcc, wet übernommen', q8.spd === 0.7 && q8.bst === 0.5 && q8.blur === 0.1 && q8.vpt[1] === 0.4 && q8.envOcc === 0.3 && q8.wet === 0.6);
/* höchstens 8 Autos */
const C9 = [];
for (let i = 0; i < 9; i++) C9.push({ id: 'n' + i, model: i % 6, body: model(-12 + 3 * i, 0, 20, 0, 0, 0), v: 0 });
const q9 = FFR.frame({ dt: 1 / 60, cam: { pos: POS, quat: camQ, fovY: FY }, cars: C9 });
check('9 gelieferte Autos → 8 Karosserien (Grenze 8, wie die 8 Kontaktschatten-/Lampenplätze)', q9.movers.filter(isBody).length === 8 && q9.movers.length === 40, { bodies: q9.movers.filter(isBody).length, movers: q9.movers.length });
check('keine F&F-Lichtpunkte: Ba (Job glows) leer, Glows nur von Autolampen', typeof Ba !== 'undefined' && Ba.length === 0 && q1.glows > 0, { Ba: Ba.length, glows1: q1.glows, glows6: q6.glows });
FFR.setLook(1);
REP.werte.qaFelder = Object.keys(q1).sort();
REP.werte.cnt = CNT;
REP.werte.renderAufrufe = RENDER.length;

/* ---------------- Ende ---------------- */
REP.ms.gesamt = Math.round(process.uptime() * 1000);
REP.rssMB = Math.round(process.memoryUsage().rss / 1e6);
fs.writeFileSync(path.join(OUT, 'node_probe.json'), JSON.stringify(REP, null, 1));
console.log(`\n${REP.ok} ok, ${REP.fail} FEHLER; Laden ${REP.ms.laden} ms, Autos ${REP.ms.autos} ms, Bild 1 ${REP.ms.bild1} ms, RSS ${REP.rssMB} MB → out/node_probe.json`);
process.exit(REP.fail ? 1 : 0);
