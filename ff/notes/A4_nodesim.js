/* A4_nodesim.js – Physik/Strecke von Fast & Fable OHNE Browser testen (Node, < 1 s Ladezeit, ~150 MB).
   Lädt ws.min.js + main.min.js mit minimalen DOM-Stubs (WebGL fehlt → Grafik/Lz() steigen still aus),
   danach sind alle globalen Spielfunktionen da (xp, Ap, Tp, Ih, at, P, PLACES, …) und __ff aus A4_ffctl.js.
   Aufruf:  node notes/A4_nodesim.js            (Demo)
            require('./A4_nodesim.js').race({type:'X', wx:3})   (eigene Tests)
   Grenzen: kein Xd()/Rendern/Streaming (DOM/GL fehlen) – race() baut G wie Xd() über xp(). */
var fs = require("fs"), vm = require("vm"), path = require("path");
var BASE = path.resolve(__dirname, "..") + "/";
function el(id) {
  return {
    id: id, style: {}, dataset: {}, textContent: "", innerHTML: "", className: "", disabled: true,
    addEventListener: function () {}, removeEventListener: function () {}, setPointerCapture: function () {},
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 640, height: 360 }; },
    getContext: function () { return null; }, appendChild: function () {}, querySelector: function () { return null; },
    querySelectorAll: function () { return []; }, focus: function () {}, setAttribute: function () {},
    cloneNode: function () { return el(id); }, parentNode: { replaceChild: function () {} },
    classList: { add: function () {}, remove: function () {} }, width: 300, height: 300,
  };
}
var els = {}, store = { ff_epoch: "1" };
globalThis.window = globalThis.self = globalThis;
globalThis.location = { hash: "", href: "http://local/index.html" };
globalThis.localStorage = {
  getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = "" + v; },
  removeItem: function (k) { delete store[k]; }, key: function (i) { return Object.keys(store)[i]; },
  get length() { return Object.keys(store).length; },
};
globalThis.sessionStorage = { getItem: function () { return "node"; }, setItem: function () {}, removeItem: function () {} };
globalThis.document = {
  hidden: false, getElementById: function (id) { return els[id] || (els[id] = el(id)); },
  createElement: function () { return el("x"); }, addEventListener: function () {}, body: el("body"), documentElement: el("html"), head: el("head"),
};
globalThis.screen = { width: 1280, height: 720 };
globalThis.innerWidth = 640; globalThis.innerHeight = 360; globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = function () { return 0; };
globalThis.addEventListener = function () {};
globalThis.matchMedia = function () { return { matches: false }; };
globalThis.Worker = undefined;
["ws.min.js", "main.min.js", "notes/A4_ffctl.js"].forEach(function (f) {
  vm.runInThisContext(fs.readFileSync(BASE + f, "utf8"), { filename: f });
});

// Rennzustand wie Xd() (nur Logik): Optionen wie im Spiel; seed fest → reproduzierbar
function race(o) {
  o = Object.assign({ trk: 0, rev: 0, laps: 1, wx: 0, mir: 0, traf: 0, diff: 0, riv: 0, type: "R", ev: -1, seed: 7 }, o || {});
  if (o.type == "X") o.laps = 1e9;
  if (o.tier == null) o.tier = o.diff;
  o.lp = vu(o); if (o.sc == null) o.sc = Oh(o);
  G = xp(o); G.t = 0; G.cd = 0; G.quiet = 1; PAUSE = 0;
  return G;
}
module.exports = { race: race, F: globalThis.__ff };

if (require.main === module) {
  race({ type: "X", wx: 3, sc: [0, 0, 0, 0, 0, 0] });
  console.log("E", E, "Start a", G.a, "dir", G.dir, "Spieler s", Ih(G.P), "lat", G.P.lat, "vm", G.P.c.vm);
  __ff.teleport(1500, 25, 0, true); __ff.autopilot(1); __ff.vhold(20);
  var t0 = Date.now(); var st = __ff.sim(10);
  console.log("10 s Autopilot @20 m/s:", JSON.stringify(st.race), (Date.now() - t0) + " ms");
  process.exit(0);
}
