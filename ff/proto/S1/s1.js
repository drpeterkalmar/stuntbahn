/* s1.js – Probe S1 „Erstes Bild“: eine Strecke von Stuntbahn klassik, gezeichnet vom F&F-Renderer im Fremdmodus.
   Grundlage: B4 (FFR, ffb.js unverändert: nur Zeichner, keine F&F-Welt, kein Menü/Ton/Rennen) + B5 (Welt-Jobs im F&F-Format)
   + S1-Patches (s1land, Spur-Leitlinien/Startraster aus). Kein schließendes Skript-Tag in diesem Text (Inline-Einbettung)!
   Ablauf:
     1. world.json (von build.mjs aus dem klassik-Export erzeugt) laden; FFR.onready abwarten (Shader, Atlas, Laub, 6 Autos).
     2. Fahrbahn: direkt per Os() im Hauptthread (v7 = x,y,z,lat,s,hw,flag schon im F&F-Straßenformat) -> bw.road (Straßen-Shader rd).
        Gelände: Job „s1land“ an den Worker-Pool (fz) -> 8 × „land“ -> rx/GS -> bw.terrain.
        Statik + Bäume je 120-m-Kachel: SBWD.chunks + need(c) -> SBN (Patch M1) -> Job „sbchunk“ -> rx/got -> je Bild MS() -> iS[c].
     3. Je Bild: MS(), lists() -> FFR.world.statics/vegs (FFR.frame setzt daraus gw/xw), bw.road/terrain -> FFR.world, dann FFR.frame
        mit fester Kamera (?view) und den Autos auf den klassik-Startplätzen.
   URL: ?view=start|kurve|stunt|oben  ?look=0..6 (1 = SUMMER DAY)  ?q=0..3  ?aa=0|1  ?t=Sekunden (Shader-Zeit, Standard 20)
        ?cam=x,y,z,tx,ty,tz[,fovY]  ?trees=0..1 (Anteil der Bäume)  ?world=datei.json
   Status: window.__s1 = {phase, frames (Bilder seit vollständiger Welt), err, ...}; Fotos warten auf frames > 150. */
(function () {
  var Q = new URLSearchParams(location.search),
    view = Q.get("view") || "start",
    S = (window.__s1 = { v: "S1-1", phase: "boot", view: view, frames: 0, total: 0, err: null, t0: performance.now(), ms: 0, fps: 0, chunks: 0, chunksDone: 0, terrain: 0, road: 0 }),
    W = null,
    started = 0,
    prev = 0,
    tFix = Q.has("t") ? +Q.get("t") : 20;

  function fail(where, x) {
    S.err = where + ": " + String((x && x.stack) || x);
    S.phase = "fehler";
    document.title = "S1 Fehler";
  }
  /* {dtype, n, comps, b64} -> TypedArray (rekursiv) */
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

  /* ---------- Laden ---------- */
  fetch(Q.get("world") || "world.json")
    .then(function (r) {
      if (!r.ok) throw new Error("world.json HTTP " + r.status);
      return r.json();
    })
    .then(function (j) {
      W = dec(j);
      S.data = performance.now() - S.t0;
      S.strecke = W.quelle && W.quelle.key;
      go();
    })
    .catch(function (x) {
      fail("world.json", x);
    });
  FFR.onready = function () {
    S.ffr = performance.now() - S.t0;
    go();
  };
  /* Startlinie: FFR.post (B4) setzt qa.sl = 0 (F&F-Startraster aus); hier wieder auf SBWD.sl (Patch M8-Wert) -> uSt im Straßen-Shader */
  var post0 = FFR.post;
  FFR.post = function (qa, o) {
    post0(qa, o);
    qa.sl = SBWD.sl || 0;
    return qa;
  };
  /* Messung: Ankunft der Worker-Ergebnisse (erstes/letztes je Art) und Dauer der ersten Bilder */
  var rx0 = window.rx;
  S.arr = {};
  window.rx = function (k, r, a) {
    var t = Math.round(performance.now() - S.t0), e = S.arr[k] || (S.arr[k] = [t, t, 0]);
    e[1] = t;
    e[2]++;
    return rx0(k, r, a);
  };
  S.tick = [];
  /* Ansicht zur Laufzeit wechseln (shots.py: ein Seitenaufbau, mehrere Fotos); frames zählt danach neu, TAA-Verlauf wird gelöscht */
  S.setView = function (v) {
    view = S.view = v;
    S.frames = 0;
    S.held = 0;
    S.cutNext = 1;
    S.gpu = { n: 0, last: 0, max: 0, avg: 0 };
    return !!(W && W.views[v]);
  };
  /* GPU schonen (rog fiel bei Dauerlast aus): während des Weltaufbaus nur jedes 6. Bild zeichnen, nach `hold` fertigen Bildern
     (Standard 80; TAA ist dann eingeschwungen) gar nicht mehr – das letzte Bild bleibt stehen und wird fotografiert. */
  S.hold = Q.has("hold") ? +Q.get("hold") : 40;
  S.held = 0;
  /* GPU-Zeit je Bild messen und Rückstau verhindern: nach jedem FFR.frame 1 Pixel lesen (wartet, bis die GPU fertig ist).
     Ohne das stapelte Chromium headless (ANGLE/D3D11) in der Ansicht „kurve“ ungedrosselt Bilder auf, und beim Foto
     (Lesen des Puffers) ging der WebGL-Kontext verloren (rog, 3 von 3 Läufen). ?sync=0 schaltet es ab. */
  S.sync = Q.get("sync") !== "0";
  S.gpu = { n: 0, last: 0, max: 0, avg: 0 };
  var px1 = new Uint8Array(4);
  /* Foto aus dem Zeichenpuffer: grab() zeichnet ein weiteres Bild und liest den Canvas im selben Takt per toDataURL aus
     (S.png). Grund: Page.captureScreenshot von Chromium headless (ANGLE/D3D11, rog) verlor danach den WebGL-Kontext
     (Konsole „CONTEXT_LOST_WEBGL“, folgende Fotos leer). Die DOM-Zeile „A game by …“ ist dann nicht im Bild. */
  S.grab = function () {
    S.png = null;
    S.grabReq = 1;
    return 1;
  };
  function glCanvas() {
    return typeof Bf != "undefined" && Bf && Bf.toDataURL ? Bf : document.querySelector("canvas");
  }

  function go() {
    if (started || !W || !FFR.ok) return;
    started = 1;
    try {
      /* Kontextverlust mitschreiben (Zeitpunkt in ms seit Seitenstart) */
      glCanvas().addEventListener("webglcontextlost", function () {
        S.lost = Math.round(performance.now() - S.t0);
      });
      S.phase = "welt";
      FFR.setLook(Q.has("look") ? +Q.get("look") : 1);
      FFR.quality({ preset: Q.has("q") ? +Q.get("q") : 3, aa: Q.get("aa") === "0" ? 0 : 1 });
      FFR.resize();
      addEventListener("resize", function () {
        FFR.resize();
      });
      S.bs = Bs; // 1 = WEBGL_provoking_vertex da: Os() rechnet je Dreieck exakte lat/s-Gradienten
      /* Fahrbahn (Straßen-Shader) – Os() erwartet {a, n (Anzahl Floats), ix} wie die Worker-Nachricht von te() */
      var R = W.road;
      bw.road = Os({ a: R.v, n: R.v.length, ix: R.ix });
      FFR.world.road = bw.road;
      S.road = R.ix.length / 3;
      /* Gelände als Worker-Job (Ergebnis kommt als 8 × „land“ über rx/GS) */
      sS ? fz("s1land", W.land) : steps.push(function () {
        Ko("s1land", W.land, rx);
      });
      /* Kacheln: Bäume ausdünnen (?trees), dann über need() -> SBN -> Job sbchunk */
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
      S.workers = typeof ZS != "undefined" ? ZS.length : -1;
      S.queue = typeof JS != "undefined" ? JS.length : -1;
      S.hc = navigator.hardwareConcurrency;
      S.tGo = Math.round(performance.now() - S.t0);
      for (id in SBWD.chunks) need(+id);
      requestAnimationFrame(tick);
    } catch (x) {
      fail("start", x);
    }
  }

  /* ---------- Kamera ---------- */
  function nrm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function crs(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  /* Quaternion einer Kamera, die von e nach g blickt (three.js: Blick −Z, oben +Y) – wie ffr_demo.js (B4) */
  function lookQuat(e, g, up) {
    var z = nrm([e[0] - g[0], e[1] - g[1], e[2] - g[2]]),
      x = nrm(crs(up, z)),
      y = crs(z, x),
      m00 = x[0], m01 = y[0], m02 = z[0], m10 = x[1], m11 = y[1], m12 = z[1], m20 = x[2], m21 = y[2], m22 = z[2],
      tr = m00 + m11 + m22,
      s;
    if (tr > 0) return ((s = 0.5 / Math.sqrt(tr + 1)), [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]);
    if (m00 > m11 && m00 > m22) return ((s = 2 * Math.sqrt(1 + m00 - m11 - m22)), [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]);
    if (m11 > m22) return ((s = 2 * Math.sqrt(1 + m11 - m00 - m22)), [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]);
    return ((s = 2 * Math.sqrt(1 + m22 - m00 - m11)), [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]);
  }
  function camera() {
    var c = Q.get("cam"), v, p;
    if (c) {
      p = c.split(",").map(Number);
      v = { pos: p.slice(0, 3), tg: p.slice(3, 6), up: [0, 1, 0], fovY: p[6] > 0 ? p[6] : 0.9 };
    } else v = W.views[view] || W.views.start;
    return { pos: v.pos, quat: lookQuat(v.pos, v.tg, v.up || [0, 1, 0]), fovY: v.fovY };
  }
  /* Autos: Karosseriematrix aus build.mjs (X links, Y oben, Z vorn; Ursprung Boden/Achsmitte), Räder wie st() über FFR.wheelMats */
  function cars() {
    return W.cars.map(function (c) {
      var M = new Float32Array(c.body);
      return { id: c.id, model: c.model, lack: c.lack, body: M, wheels: FFR.wheelMats(c.model, M, 0, c.spin || 0, [0, 0, 0, 0]), v: 0, brake: c.brake || 0, shadow: c.shadow };
    });
  }

  /* ---------- je Bild ---------- */
  function tick(ts) {
    var dt = prev ? Math.min(0.25, (ts - prev) / 1e3) : 1 / 60,
      a,
      id,
      e,
      done = 0,
      qa;
    prev = ts;
    try {
      /* ohne Worker (sS=0) landen Jobs in steps – die F&F-Schleife läuft nicht mehr, also hier abarbeiten */
      for (a = performance.now(); steps.length && performance.now() - a < 30;) steps.shift()();
      MS(); // Chunk-Uploads (Budget ohne G/Uw unbegrenzt)
      lists(); // gw/xw aus iS
      for (id in SBWD.chunks) (e = iS[id]) && !e.req && done++;
      S.chunksDone = done;
      S.terrain = bw.terrain ? 1 : 0;
      S.terrain && !S.tLand && (S.tLand = Math.round(performance.now() - S.t0));
      done == S.chunks && !S.tChunks && (S.tChunks = Math.round(performance.now() - S.t0));
      FFR.world.road = bw.road || FFR.world.road;
      FFR.world.terrain = bw.terrain || FFR.world.terrain;
      FFR.world.statics = gw.slice();
      FFR.world.vegs = xw.slice();
      if (S.phase == "welt" && S.terrain && done == S.chunks && !pS.length) {
        S.phase = "bereit";
        S.weltMs = Math.round(performance.now() - S.t0);
        S.frames = 0;
        S.cutNext = 1;
      }
      S.skip = (S.skip || 0) + 1;
      if (!S.grabReq && ((S.phase == "welt" && S.total > 0 && S.skip % 6) || (S.phase == "bereit" && S.hold > 0 && S.frames >= S.hold))) {
        S.held = S.phase == "bereit" ? 1 : 0;
        S.phase == "welt" && performance.now() - S.t0 > 180e3 && fail("welt", "nach 180 s nicht vollständig (Kacheln " + done + "/" + S.chunks + ", Gelände " + S.terrain + ")");
        S.phase != "fehler" && requestAnimationFrame(tick);
        return;
      }
      a = performance.now();
      qa = FFR.frame({ dt: 1 / 60, time: tFix, cut: S.total == 0 || S.cutNext, cam: camera(), cars: cars() });
      if (S.sync && typeof gl != "undefined" && gl) {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
        e = performance.now() - a;
        S.gpu.n++;
        S.gpu.last = Math.round(e * 10) / 10;
        S.gpu.max = Math.max(S.gpu.max, S.gpu.last);
        S.gpu.avg = Math.round((S.gpu.n == 1 ? e : 0.9 * S.gpu.avg + 0.1 * e) * 10) / 10;
      }
      if (S.grabReq) {
        S.grabReq = 0;
        S.png = glCanvas().toDataURL("image/png");
      }
      S.cutNext = 0;
      S.ms = 0.9 * S.ms + 0.1 * (performance.now() - a);
      S.tick.length < 12 && S.tick.push([Math.round(a - S.t0), Math.round(performance.now() - a), S.phase[0]]);
      S.total++;
      S.phase == "bereit" && S.frames++;
      S.fps = 0.95 * S.fps + 0.05 * (1 / Math.max(dt, 1e-3));
      if (qa && S.total % 30 == 1)
        S.last = { statics: qa.statics.length, vegs: qa.vegs.length, movers: qa.movers.length, land: qa.land ? qa.land.length : -1, sc0: qa.sc0.st.length + qa.sc0.vg.length, sc1: qa.sc1.st.length + qa.sc1.vg.length };
      S.wf = Wf.slice(-5); // F&F-Fehlerliste (Worker-Fehler „worker …“, Upload …)
      S.total % 60 || (document.title = "S1 " + S.phase + " " + S.frames + " Bilder, " + S.ms.toFixed(1) + " ms");
      if (S.phase == "welt" && performance.now() - S.t0 > 180e3) return fail("welt", "nach 180 s nicht vollständig (Kacheln " + done + "/" + S.chunks + ", Gelände " + S.terrain + ")");
    } catch (x) {
      return fail("bild", x);
    }
    requestAnimationFrame(tick);
  }
})();
