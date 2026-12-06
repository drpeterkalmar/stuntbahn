/* s3.js – Etappe S3 „jede Strecke“: F&F-Zeichner als Bildquelle für Stuntbahn klassik (Schalter ?ff=1).
   Wie s2.js (iframe gleichen Ursprungs, KEIN eigener Bildtakt: klassik ruft je Bild S3.frame({dt, cut, cam, cars, env, key})),
   aber die Welt kommt zur Laufzeit als Daten (src/ff/ffmodus.js rechnet sie im Worker src/ff/ffweltworker.js aus der Strecke,
   die das Spiel gerade geladen hat, und schickt sie per postMessage hierher) statt aus world.json, und eine neue Welt ersetzt
   die alte im laufenden Zeichner:
     - frei: Kacheln per drop() (Statik/Laub samt LOD: VAO + Puffer), Fahrbahn (alle Puffer und das VAO, die Os() angelegt hat,
       werden beim Bau mitgeschrieben), Gelände (Cs: VAO + 2 Puffer), Teil-Gelände uS, Statik-/Pflanzenlisten (lists),
       noch nicht verteilte Welt-Jobs in der Warteschlange JS. Späte Ergebnisse der alten Welt verfallen: Kachel-Nummern sind je
       Welt neu (100000·Welt-Nr. + Kachel), Gelände-Teile tragen die Welt-Nr. (s1_jobs.js: x = Teil + 100·gen) und rx() verwirft
       fremde.
     - neu: wie s2.js (Fahrbahn per Os(), Gelände-Job s1land, Kacheln über need()/sbchunk), Startlinie SBWD.sl je Welt.
   Grundlage wie S1/S2: B4 (FFR, ffb.js unverändert) + B5 (Welt-Jobs) + S1-Patches; Bau: ff/proto/S3/build.mjs.
   Kein schließendes Skript-Tag in diesem Text (Inline-Einbettung)!
   URL (von klassik durchgereicht): ?q=0..3 ?aa=0|1 ?scale=0.3..1 ?look=0..12 ?sync=0|1 ?trees=0..1 wie s2.js;
        ?zeit=240 (s bis eine Welt fertig geladen sein muss), ?fehler=laden (Test-Hebel: Welt-Übernahme scheitert).
   Status: window.__s3 (= window.__s2) = {phase: boot|leer|welt|bereit|fehler, gen, key, weltNr, wechsel, frames, err, errGen, …};
   API: window.S3 (= window.S2): bereit(), status(), models(), grab(), frame(o), welt(daten). */
(function () {
  var Q = new URLSearchParams(location.search),
    S = (window.__s3 = window.__s2 = { v: "S3-1", phase: "boot", frames: 0, total: 0, err: null, errGen: null, t0: performance.now(), ms: 0, chunks: 0, chunksDone: 0, terrain: 0, road: 0, strecke: null, key: null, gen: null, weltNr: 0, wechsel: 0, weltMs: null, ladeMs: null, frei: null }),
    W = null,
    pending = null,
    roadGL = null,
    ersteWelt = 1,
    loopOn = 0,
    LIMIT = (Q.has("zeit") ? +Q.get("zeit") : 240) * 1e3;
  var API = (window.S3 = window.S2 = {});
  /* Urheberzeile des Originals (#bld, „A game by …“) bleibt sichtbar, klein unten rechts (wie s2.js) */
  (function () {
    var st = document.createElement("style");
    st.textContent = "#bld{left:auto!important;right:6px!important;bottom:3px!important;transform:none!important;font-size:9px!important;opacity:.6!important;padding:3px 5px!important}";
    document.head.appendChild(st);
  })();

  function fail(where, x) {
    S.err = where + ": " + String((x && x.stack) || x);
    S.errGen = S.gen;
    S.phase = "fehler";
    loopOn = 0;
  }
  FFR.onready = function () {
    S.ffr = Math.round(performance.now() - S.t0);
    try {
      glCanvas().addEventListener("webglcontextlost", function () {
        S.lost = Math.round(performance.now() - S.t0);
      });
      FFR.setLook(Q.has("look") ? +Q.get("look") : 1);
      S.quality = FFR.quality({ preset: Q.has("q") ? +Q.get("q") : 3, aa: Q.get("aa") === "0" ? 0 : 1, scale: Q.has("scale") ? Math.max(0.3, Math.min(1, +Q.get("scale"))) : 1 });
      FFR.resize();
      addEventListener("resize", function () {
        FFR.resize();
      });
      S.models = FFR.models();
      S.hc = navigator.hardwareConcurrency;
      S.phase = "leer";
      /* späte Gelände-Teile einer alten Welt verwerfen (x = Teil + 100·Welt-Nr., s1_jobs.js); Kacheln verfallen über got()/iS */
      var rx0 = rx;
      window.rx = function (t, r, a) {
        if (t == "land" && a >= 100) {
          if (Math.floor(a / 100) != S.weltNr) return void (S.verworfen = (S.verworfen || 0) + 1);
          a %= 100;
        }
        var t0 = performance.now(), x = rx0(t, r, a), d = performance.now() - t0;
        if (S.lade && d > S.lade.rxMax) ((S.lade.rxMax = Math.round(d)), (S.lade.rxArt = t));   // längste Annahme eines Worker-Ergebnisses (z. B. GS: Gelände zusammenfügen)
        return x;
      };
      if (pending) {
        var d = pending;
        pending = null;
        API.welt(d);
      }
    } catch (x) {
      fail("start", x);
    }
  };
  /* Startlinie: FFR.post (B4) setzt qa.sl = 0; hier wieder auf SBWD.sl (je Welt gesetzt) -> uSt im Straßen-Shader */
  var post0 = FFR.post;
  FFR.post = function (qa, o) {
    post0(qa, o);
    qa.sl = SBWD.sl || 0;
    return qa;
  };
  S.sync = Q.get("sync") !== "0";
  S.gpu = { n: 0, last: 0, max: 0, avg: 0 };
  var px1 = new Uint8Array(4);
  function glCanvas() {
    return typeof Bf != "undefined" && Bf && Bf.toDataURL ? Bf : document.querySelector("canvas");
  }

  /* alte Welt freigeben (Zählung in S.frei) */
  function aufraeumen() {
    var id, n = 0, j = 0, i;
    for (id in SBWD.chunks || {}) iS[id] && (drop(+id), n++);
    for (id in iS) +id >= 1000 && (drop(+id), n++);
    if (typeof JS != "undefined") for (i = JS.length - 1; i >= 0; i--) if (JS[i].j == "sbchunk" || JS[i].j == "s1land") (JS.splice(i, 1), j++);
    if (!sS) steps.length = 0;
    if (roadGL) {
      roadGL.b.forEach(function (b) {
        gl.deleteBuffer(b);
      });
      roadGL.v.forEach(function (v) {
        gl.deleteVertexArray(v);
      });
    }
    if (bw.terrain) Cs(bw.terrain);
    S.frei = { kacheln: n, jobs: j, fahrbahnPuffer: roadGL ? roadGL.b.length : 0, gelaende: bw.terrain ? 1 : 0 };
    roadGL = null;
    bw.road = null;
    bw.terrain = null;
    uS = [];
    SBWD.chunks = {};
    lists();
    FFR.world.road = null;
    FFR.world.terrain = null;
    FFR.world.statics = [];
    FFR.world.vegs = [];
  }
  /* Os() mit Mitschrift der angelegten Puffer/VAOs (Os gibt nur {v, n} zurück, Cs würde Puffer stehen lassen) */
  function fahrbahnBauen(R) {
    var cb = gl.createBuffer, cv = gl.createVertexArray, b = [], v = [], r;
    gl.createBuffer = function () {
      var x = cb.call(gl);
      b.push(x);
      return x;
    };
    gl.createVertexArray = function () {
      var x = cv.call(gl);
      v.push(x);
      return x;
    };
    try {
      r = Os({ a: R.v, n: R.v.length, ix: R.ix });
    } finally {
      delete gl.createBuffer;
      delete gl.createVertexArray;
      if (gl.createBuffer !== cb) gl.createBuffer = cb;
      if (gl.createVertexArray !== cv) gl.createVertexArray = cv;
    }
    roadGL = { b: b, v: v };
    return r;
  }

  /* neue Welt: d = {s3: "welt", gen (Auftrag von klassik), key, welt: {road, land, chunks, cars, views, sbwd, quelle, S0}} */
  API.welt = function (d) {
    if (!FFR.ok || S.phase == "boot") return void (pending = d);
    var t0 = performance.now(), Wd = d.welt, fr, id, D, n = 0, off;
    try {
      if (Q.get("fehler") == "laden") throw new Error("Test-Hebel fehler=laden");
      aufraeumen();
      S.wechsel += W ? 1 : 0;
      W = Wd;
      S.weltNr++;
      S.gen = d.gen;
      S.key = d.key;
      S.strecke = Wd.quelle && Wd.quelle.key;
      S.start = Wd.views && Wd.views.start ? { pos: Wd.views.start.pos, tg: Wd.views.start.tg, up: [0, 1, 0], fovY: Wd.views.start.fovY } : null;   // Startkamera der Welt (Proben)
      S.err = null;
      S.errGen = null;
      S.phase = "welt";
      S.tWelt = performance.now();
      S.weltMs = null;
      S.lade = { pflegeMax: 0, rxMax: 0, rxArt: null };   // Hauptthread-Zeiten beim Laden dieser Welt
      SBWD.sl = (Wd.sbwd && Wd.sbwd.startS != null ? Wd.sbwd.startS : 1012) - 68;
      bw.road = fahrbahnBauen(Wd.road);
      FFR.world.road = bw.road;
      S.road = Wd.road.ix.length / 3;
      var LA = Object.assign({}, Wd.land, { gen: S.weltNr });
      sS
        ? fz("s1land", LA)
        : steps.push(function () {
            Ko("s1land", LA, rx);
          });
      fr = Q.has("trees") ? Math.max(0, Math.min(1, +Q.get("trees"))) : 1;
      off = 1e5 * S.weltNr;
      for (id in Wd.chunks) {
        D = Object.assign({}, Wd.chunks[id], { c: +id + off });
        if (fr < 1)
          D.props = D.props.filter(function (p, i) {
            return p.tree == null || ((i * 0.6180339) % 1) < fr;
          });
        SBWD.chunks[+id + off] = D;
        n++;
      }
      S.chunks = n;
      S.chunksDone = 0;
      S.terrain = 0;
      for (id in SBWD.chunks) need(+id);
      S.uebernahmeMs = Math.round(performance.now() - t0);
      if (!loopOn) ((loopOn = 1), requestAnimationFrame(ladeTakt));
    } catch (x) {
      S.gen = d.gen;
      S.key = d.key;
      fail("welt", x);
    }
  };
  addEventListener("message", function (e) {
    var d = e.data;
    if (e.source !== parent || e.origin !== location.origin || !d || d.s3 !== "welt") return;
    API.welt(d);
  });

  /* Welt-Pflege je Bild (wie s2.js): Schritte ohne Worker, Kachel-Uploads, Sichtlisten -> FFR.world */
  function pflege() {
    var a, id, e, done = 0;
    for (a = performance.now(); steps.length && performance.now() - a < 30;) steps.shift()();
    MS();
    lists();
    for (id in SBWD.chunks) (e = iS[id]) && !e.req && done++;
    S.chunksDone = done;
    S.terrain = bw.terrain ? 1 : 0;
    FFR.world.road = bw.road;
    FFR.world.terrain = bw.terrain;
    FFR.world.statics = gw.slice();
    FFR.world.vegs = xw.slice();
    return done;
  }
  function sync(a) {
    var e;
    if (S.sync && typeof gl != "undefined" && gl) {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
      e = performance.now() - a;
      S.gpu.n++;
      S.gpu.last = Math.round(e * 10) / 10;
      S.gpu.max = Math.max(S.gpu.max, S.gpu.last);
      S.gpu.avg = Math.round((S.gpu.n == 1 ? e : 0.95 * S.gpu.avg + 0.05 * e) * 10) / 10;
    }
  }
  /* Ladeschleife bis die Welt vollständig ist. Nur bei der ersten Welt wird jedes 6. Bild gezeichnet (Startkamera der Welt;
     übersetzt die Shader, solange ohnehin nichts zu sehen ist); bei einem Wechsel zeichnet niemand, bis die neue Welt steht. */
  function ladeTakt() {
    if (!loopOn || S.phase != "welt") return void (loopOn = 0);
    try {
      var tp = performance.now(), done = pflege();
      tp = performance.now() - tp;
      if (S.lade && tp > S.lade.pflegeMax) S.lade.pflegeMax = Math.round(tp);   // Uploads (MS), Sichtlisten
      if (S.terrain && done == S.chunks && !pS.length) {
        S.phase = "bereit";
        S.weltMs = Math.round(performance.now() - S.tWelt);
        S.ladeMs = S.weltMs;
        S.cutNext = 1;
        ersteWelt = 0;
        loopOn = 0;
        return;
      }
      S.skip = (S.skip || 0) + 1;
      if (ersteWelt && (S.total == 0 || S.skip % 6 == 0)) {
        var v = W.views.start, a = performance.now();
        FFR.frame({ dt: 1 / 60, cut: S.total == 0, cam: { pos: v.pos, tg: v.tg, up: [0, 1, 0], fovY: v.fovY }, cars: [] });
        sync(a);
        S.total++;
      }
      if (performance.now() - S.tWelt > LIMIT) return fail("welt", "nach " + LIMIT / 1e3 + " s nicht vollständig (Kacheln " + done + "/" + S.chunks + ", Gelände " + S.terrain + ")");
    } catch (x) {
      return fail("laden", x);
    }
    requestAnimationFrame(ladeTakt);
  }

  /* ---------- Schnittstelle für klassik ---------- */
  API.bereit = function (gen) {
    return S.phase == "bereit" && (gen == null || gen === S.gen);
  };
  API.status = function () {
    return S;
  };
  API.models = function () {
    return S.models || (FFR.ok ? (S.models = FFR.models()) : null);
  };
  API.grab = function () {
    S.png = null;
    S.grabReq = 1;
    return 1;
  };
  function auto(c) {
    var M = new Float32Array(16), t = [0, 0, 0, 0], Wm = null, v, r;
    M.set(c.body);
    if (c.raeder && c.raeder.length == 4) {
      for (v = 0; v < 4; v++) t[v] = +c.raeder[v].t || 0;
      Wm = [];
      for (v = 0; v < 4; v++) ((r = c.raeder[v]), Wm.push(FFR.wheelMats(c.model | 0, M, +r.o || 0, +r.i || 0, t)[v]));
    }
    return { id: c.id, model: c.model | 0, lack: c.lack, livery: c.livery, body: M, wheels: Wm || undefined, steer: Wm ? 0 : c.steer || 0, spin: Wm ? 0 : c.spin || 0, travel: Wm ? undefined : [0, 0, 0, 0], v: +c.v || 0, brake: +c.brake || 0, nitro: +c.nitro || 0, shadow: c.shadow == null ? 1 : +c.shadow };
  }
  /* ein Bild; o = {dt, cut, cam: {pos, quat, fovY, shift?}, cars, env, key?, gen?} -> Kennzahlen oder null (keine fertige Welt
     bzw. Welt einer anderen Strecke als o.key/o.gen) */
  API.frame = function (o) {
    if (S.phase != "bereit" || (o.key != null && o.key !== S.key) || (o.gen != null && o.gen !== S.gen)) return null;
    var a = performance.now(), qa, t1;
    try {
      pflege();
      qa = FFR.frame({ dt: o.dt > 0 ? Math.min(o.dt, 0.1) : 1 / 60, cut: !!(o.cut || S.cutNext), cam: o.cam, cars: (o.cars || []).map(auto), env: o.env || {} });
      t1 = performance.now();
      sync(a);
      if (S.grabReq) {
        S.grabReq = 0;
        S.png = glCanvas().toDataURL("image/png");
      }
      S.cutNext = 0;
      S.frames++;
      S.total++;
      S.cpu = Math.round((0.95 * (S.cpu || t1 - a) + 0.05 * (t1 - a)) * 10) / 10;
      S.ms = Math.round((0.95 * (S.ms || performance.now() - a) + 0.05 * (performance.now() - a)) * 10) / 10;
      if (qa && S.frames % 30 == 1) S.last = { statics: qa.statics.length, vegs: qa.vegs.length, movers: qa.movers.length };
      S.wf = Wf.slice(-5);
      return { ms: performance.now() - a, gpu: S.gpu.last };
    } catch (x) {
      fail("bild", x);
      return null;
    }
  };
})();
