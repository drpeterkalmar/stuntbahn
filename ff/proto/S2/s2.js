/* s2.js – Probe S2 „fahrbar“: F&F-Zeichner als Bildquelle für Stuntbahn klassik (Schalter ?ff=1 im klassik-Spiel).
   Läuft in einem iframe gleichen Ursprungs (klassik: src/ff/ffmodus.js); diese Seite hat KEINEN eigenen Bildtakt im Spiel:
   klassik ruft je Bild synchron S2.frame({dt, cut, cam, cars, env}) aus seiner Schleife (drawFrame).
   Grundlage wie S1 (ff/proto/S1/s1.js): B4 (FFR, ffb.js unverändert) + B5 (Welt-Jobs) + S1-Patches; Bauskript ff/proto/S2/build.mjs.
   Kein schließendes Skript-Tag in diesem Text (Inline-Einbettung)!
   Ablauf:
     1. world.json laden (dieselbe Welt wie S1: Strecke 4711-2-gp), FFR.onready abwarten (Shader, Atlas, Laub, 6 Automodelle).
     2. Welt aufbauen wie S1 (Fahrbahn per Os(), Gelände-Job s1land, Kacheln über need()/sbchunk). Bis die Welt vollständig ist,
        läuft hier eine eigene, schonende Schleife (Uploads; nur jedes 6. Bild wird gezeichnet, mit der Startkamera der Welt).
     3. Danach steht die eigene Schleife; S2.frame zeichnet je Aufruf genau ein Bild (MS/lists wie S1, dann FFR.frame).
        Autos kommen von klassik schon in F&F-Achsen (src/ff/ffmathe.js); die Räder rechnet FFR.wheelMats je Rad
        (eigener Lenk-/Abrollwinkel und Federweg je Rad).
   URL (von klassik durchgereicht): ?q=0..3 (Preset, Standard 3) ?aa=0|1 ?scale=0.3..1 (interne Auflösung) ?look=0..12 (1 = SUMMER DAY)
        ?sync=0|1 (Standard 1: nach jedem Bild 1 Pixel lesen = auf die GPU warten, kein Rückstau; rog, S1 §5) ?trees=0..1 ?world=datei.json
   Status: window.__s2 = {phase: boot|welt|bereit|fehler, frames, err, ffr, weltMs, gpu, ms, ...}. */
(function () {
  var Q = new URLSearchParams(location.search),
    S = (window.__s2 = { v: "S2-1", phase: "boot", frames: 0, total: 0, err: null, t0: performance.now(), ms: 0, chunks: 0, chunksDone: 0, terrain: 0, road: 0, strecke: null }),
    W = null,
    started = 0,
    loopOn = 0;
  var API = (window.S2 = {});
  /* Urheberzeile des Originals (#bld, „A game by …“) bleibt sichtbar, aber klein in der Ecke unten rechts: in der Mitte unten
     liegt im Spiel der klassik-Tacho (Foto s2_06s_v1: beide überdeckten sich) */
  (function () {
    var st = document.createElement("style");
    st.textContent = "#bld{left:auto!important;right:6px!important;bottom:3px!important;transform:none!important;font-size:9px!important;opacity:.6!important;padding:3px 5px!important}";
    document.head.appendChild(st);
  })();

  function fail(where, x) {
    S.err = where + ": " + String((x && x.stack) || x);
    S.phase = "fehler";
    document.title = "S2 Fehler";
  }
  function dec(o) {
    var k, b, u, i, T;
    if (!o || typeof o != "object") return o;
    if (Array.isArray(o)) return o.map(dec);
    if (o.b64 != null && o.dtype) {
      b = atob(o.b64);
      u = new Uint8Array(b.length);
      for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      T = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, u8: Uint8Array }[o.dtype];
      return new T(u.buffer);
    }
    for (k in o) o[k] = dec(o[k]);
    return o;
  }

  fetch(Q.get("world") || "world.json")
    .then(function (r) {
      if (!r.ok) throw new Error("world.json HTTP " + r.status);
      return r.json();
    })
    .then(function (j) {
      W = dec(j);
      S.data = Math.round(performance.now() - S.t0);
      S.strecke = W.quelle && W.quelle.key;
      go();
    })
    .catch(function (x) {
      fail("world.json", x);
    });
  FFR.onready = function () {
    S.ffr = Math.round(performance.now() - S.t0);
    go();
  };
  /* Startlinie: FFR.post (B4) setzt qa.sl = 0; hier wieder auf SBWD.sl -> uSt im Straßen-Shader (wie S1) */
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

  function go() {
    if (started || !W || !FFR.ok) return;
    started = 1;
    try {
      glCanvas().addEventListener("webglcontextlost", function () {
        S.lost = Math.round(performance.now() - S.t0);
      });
      S.phase = "welt";
      FFR.setLook(Q.has("look") ? +Q.get("look") : 1);
      S.quality = FFR.quality({ preset: Q.has("q") ? +Q.get("q") : 3, aa: Q.get("aa") === "0" ? 0 : 1, scale: Q.has("scale") ? Math.max(0.3, Math.min(1, +Q.get("scale"))) : 1 });
      FFR.resize();
      addEventListener("resize", function () {
        FFR.resize();
      });
      var R = W.road;
      bw.road = Os({ a: R.v, n: R.v.length, ix: R.ix });
      FFR.world.road = bw.road;
      S.road = R.ix.length / 3;
      sS ? fz("s1land", W.land) : steps.push(function () {
        Ko("s1land", W.land, rx);
      });
      var fr = Q.has("trees") ? Math.max(0, Math.min(1, +Q.get("trees"))) : 1,
        id,
        D,
        n = 0;
      SBWD.chunks = {};
      for (id in W.chunks) {
        D = W.chunks[id];
        if (fr < 1)
          D.props = D.props.filter(function (p, i) {
            return p.tree == null || ((i * 0.6180339) % 1) < fr;
          });
        SBWD.chunks[id] = D;
        n++;
      }
      S.chunks = n;
      S.hc = navigator.hardwareConcurrency;
      for (id in SBWD.chunks) need(+id);
      S.models = FFR.models();
      loopOn = 1;
      requestAnimationFrame(ladeTakt);
    } catch (x) {
      fail("start", x);
    }
  }

  /* Welt-Pflege je Bild (wie S1 tick): Schritte ohne Worker, Kachel-Uploads, Sichtlisten -> FFR.world */
  function pflege() {
    var a, id, e, done = 0;
    for (a = performance.now(); steps.length && performance.now() - a < 30;) steps.shift()();
    MS();
    lists();
    for (id in SBWD.chunks) (e = iS[id]) && !e.req && done++;
    S.chunksDone = done;
    S.terrain = bw.terrain ? 1 : 0;
    FFR.world.road = bw.road || FFR.world.road;
    FFR.world.terrain = bw.terrain || FFR.world.terrain;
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
  /* Ladeschleife (nur bis die Welt vollständig ist): jedes 6. Bild zeichnen (Startkamera der Welt), sonst nur Uploads */
  function ladeTakt() {
    if (!loopOn || S.phase != "welt") return;
    try {
      var done = pflege();
      if (S.terrain && done == S.chunks && !pS.length) {
        S.phase = "bereit";
        S.weltMs = Math.round(performance.now() - S.t0);
        S.cutNext = 1;
        loopOn = 0;
        return;
      }
      S.skip = (S.skip || 0) + 1;
      if (S.total == 0 || S.skip % 6 == 0) {
        var v = W.views.start, a = performance.now();
        FFR.frame({ dt: 1 / 60, cut: S.total == 0, cam: { pos: v.pos, tg: v.tg, up: [0, 1, 0], fovY: v.fovY }, cars: [] });
        sync(a);
        S.total++;
      }
      if (performance.now() - S.t0 > 240e3) return fail("welt", "nach 240 s nicht vollständig (Kacheln " + done + "/" + S.chunks + ", Gelände " + S.terrain + ")");
    } catch (x) {
      return fail("laden", x);
    }
    requestAnimationFrame(ladeTakt);
  }

  /* ---------- Schnittstelle für klassik ---------- */
  API.bereit = function () {
    return S.phase == "bereit";
  };
  API.status = function () {
    return S;
  };
  API.models = function () {
    return S.models || (FFR.ok ? (S.models = FFR.models()) : null);
  };
  /* Foto aus dem Zeichenpuffer im selben Takt wie das Zeichnen (Page.screenshot verlor auf dem rog den WebGL-Kontext, S1 §5) */
  API.grab = function () {
    S.png = null;
    S.grabReq = 1;
    return 1;
  };
  /* Auto von klassik (F&F-Achsen) -> FFR-Eintrag; Räder je Rad mit eigenem Lenk-/Abrollwinkel und Federweg */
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
  /* ein Bild; o = {dt, cut, cam: {pos, quat, fovY, shift?}, cars: [...], env: {...}} -> Kennzahlen oder null (Welt noch nicht fertig) */
  API.frame = function (o) {
    if (S.phase != "bereit") return null;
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
      S.cpu = Math.round((0.95 * (S.cpu || t1 - a) + 0.05 * (t1 - a)) * 10) / 10; // FFR.frame bis zur Rückkehr (CPU, ohne GPU-Warten)
      S.ms = Math.round((0.95 * (S.ms || performance.now() - a) + 0.05 * (performance.now() - a)) * 10) / 10; // inkl. 1-Pixel-Warten
      if (qa && S.frames % 30 == 1) S.last = { statics: qa.statics.length, vegs: qa.vegs.length, movers: qa.movers.length };
      S.wf = Wf.slice(-5);
      return { ms: performance.now() - a, gpu: S.gpu.last };
    } catch (x) {
      fail("bild", x);
      return null;
    }
  };
})();
