/* ffr_demo.js – nur für out/probe.html: zeigt, dass FFR ohne F&F-Kurs zeichnet.
   Welt: Betonplatte 140×140 m (Oberkante y=0) + 12 Klötze, gebaut mit dem F&F-Weltbauer pr(12)/box() und per FFR.addChunk hochgeladen.
   Autos: 3 auf Kreisen am Boden (Räder über FFR.wheelMats → Patch B4-9), 1 frei im senkrechten Looping (Räder aus st() → nur B4-8 leer).
   Kamera: Kreisfahrt, übergeben als Position + Quaternion (three.js-Konvention) + senkrechter Bildwinkel.
   URL: ?look=0..12  ?q=0..3 (Preset)  ?aa=0|1  ?cars=0..4  ?still=SEKUNDEN (feste Zeit, für Fotos)  ?spin=0 (Kamera steht) */
(function () {
  var Q = new URLSearchParams(location.search),
    still = Q.has("still") ? +Q.get("still") : null,
    ncar = Q.has("cars") ? +Q.get("cars") : 4,
    P = (window.__probe = { frames: 0, ms: 0, err: null, last: null, t: 0 }),
    t0 = 0,
    prev = 0,
    tim = 0;
  function nrm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function crs(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  /* Quaternion einer Kamera, die von e nach g blickt (three.js: Blick −Z, oben +Y) */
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
  function world() {
    var B = new pr(12),
      i,
      a,
      r;
    box(B, -70, -1, -70, 70, 0, 70, [0.36, 0.36, 0.34], 11, 0, 0, 0, 0); // Betonplatte; Material 11 nutzt F&F für graue Sockelplatten (Shader-Bedeutung ungeprüft)
    for (i = 0; i < 12; i++)
      ((a = (i / 12) * 6.2832), (r = 30 + (i % 3) * 8), box(B, -1.6, 0, -1.6, 1.6, 1.5 + (i % 4) * 1.5, 1.6, [0.62, 0.45, 0.3], 0, a, Math.sin(a) * r, 0, Math.cos(a) * r));
    FFR.addChunk("demo", B);
  }
  function cars(t) {
    var L = [],
      i,
      R,
      w,
      a,
      x,
      z,
      yaw,
      M,
      ki,
      th,
      s,
      c,
      p;
    for (i = 0; i < Math.min(3, ncar); i++) {
      R = 10 + 5 * i;
      w = (i % 2 ? -1 : 1) * (14 / R);
      a = w * t + i * 2;
      x = R * Math.cos(a);
      z = R * Math.sin(a);
      yaw = Math.atan2(-Math.sin(a) * w, Math.cos(a) * w); // Fahrtrichtung = Ableitung der Kreisbahn
      ki = [0, 3, 4][i];
      M = model(x, 0, z, yaw, 0, -0.04 * (w > 0 ? 1 : -1));
      s = (14 * t) / FFR.models()[ki].wheelR;
      L.push({ id: "k" + i, model: ki, lack: [[0.62, 0.07, 0.05], [0.07, 0.2, 0.55], [0.8, 0.34, 0.05]][i], body: M, wheels: FFR.wheelMats(ki, M, (w > 0 ? 1 : -1) * 0.18, s, [0, 0, 0, 0]), v: 14, brake: i == 1 ? (Math.sin(t) > 0.3 ? 1 : 0) : 0, nitro: i == 2 ? 0.8 : 0 });
    }
    if (ncar > 3) {
      /* senkrechtes Looping (Radius 7 m) bei x = 28: Lage aus vorn f und oben u, X = u × f (links) */
      th = (t * 1.6) % 6.2832;
      R = 7;
      c = [Math.cos(th), Math.sin(th)];
      var f = [0, c[1], c[0]],
        u = [0, c[0], -c[1]];
      x = crs(u, f);
      p = [28, R - R * c[0], R * c[1]];
      M = new Float32Array([x[0], x[1], x[2], 0, u[0], u[1], u[2], 0, f[0], f[1], f[2], 0, p[0], p[1], p[2], 1]);
      L.push({ id: "loop", model: 5, lack: [0.82, 0.83, 0.84], body: M, steer: 0, spin: (t * 11) / 0.4, v: 11, brake: 0, shadow: 0 });
    }
    return L;
  }
  function tick(ts) {
    var dt = prev ? Math.min(0.1, (ts - prev) / 1e3) : 1 / 60,
      t,
      ang,
      e,
      g,
      qa,
      a;
    prev = ts;
    tim += dt;
    t = still != null ? still : tim;
    ang = Q.get("spin") === "0" ? 0.6 : 0.6 + 0.12 * t;
    e = [Math.sin(ang) * 34, 7, Math.cos(ang) * 34];
    g = [0, 1.5, 0];
    try {
      a = performance.now();
      qa = FFR.frame({ dt: still != null ? 1 / 60 : dt, time: t, cut: P.frames == 0, cam: { pos: e, quat: lookQuat(e, g, [0, 1, 0]), fovY: 0.85 }, cars: cars(t) });
      P.ms = 0.9 * P.ms + 0.1 * (performance.now() - a);
      P.last = qa && { fi: qa.fi, movers: qa.movers.length, statics: qa.statics.length, lamps: qa.lc ? Array.prototype.filter.call(qa.lc, function (v, i) { return i % 4 == 3 && v > 0; }).length : 0, glows: qa.glows, reset: qa.reset };
      P.frames++;
      P.t = t;
      P.frames % 60 || (document.title = "FFR " + P.frames + " Bilder, " + P.ms.toFixed(1) + " ms");
    } catch (x) {
      P.err = String((x && x.stack) || x);
      return;
    }
    requestAnimationFrame(tick);
  }
  FFR.onready = function () {
    try {
      world();
      FFR.setLook(Q.has("look") ? +Q.get("look") : 1);
      FFR.quality({ preset: Q.has("q") ? +Q.get("q") : 3, aa: Q.get("aa") === "0" ? 0 : 1 });
      FFR.resize();
      addEventListener("resize", function () {
        FFR.resize();
      });
      P.ready = performance.now();
      requestAnimationFrame(tick);
    } catch (x) {
      P.err = String((x && x.stack) || x);
    }
  };
})();
