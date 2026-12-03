/* ffb.js – Prototyp B4: „Fast & Fable“ als Render-Backend („Fremdmodus“).
   Klassisches Skript im selben Dokument (gemeinsamer Global-Namensraum, Modus „page“), Reihenfolge der Skript-Elemente:
   #ws (ws.min.js) → #ffb (diese Datei) → #js (main.min.js, gepatcht). Kein schließendes Skript-Tag in diesem Text (Inline-Einbettung)!
   ffb.js steht VOR main: so ist FFR.on=1 sicher gesetzt, bevor Rz() (letzte Zeile von main) Lz() plant; Patch B4-0
   (`var FFR=self.FFR||{on:0}`) übernimmt dieses Objekt. Alle Zugriffe auf main-Globals stehen in Methoden (spät gebunden).
   Gegenstück: die Patches B4-* in proto/B4/patches.json (main.min.js), Herleitung notes/B4_ff_backend.md.
   Name FFR statt FFB: src/stunt_ws.js:627 belegt `var FFB=null` (Bahnmeter-Cache der Stunt-Kette).

   Öffentliche Schnittstelle (alles synchron, Hauptthread):
     FFR.onready = fn        Rückruf, sobald Shader, Atlas, Laub-Textur und alle 6 Automodelle da sind
     FFR.ready()             1 = zeichenbereit (prüft und initialisiert beim ersten Erfolg)
     FFR.setLook(i)          LOOKS-Index 0..12 (Wetter/Tageszeit, wie Qd beim Rennstart)
     FFR.quality({preset 0..3, aa 0|1, scale})   Preset jf[], TAA an/aus, interne Auflösung
     FFR.resize(w,h,dpr)     Canvas-Größe in CSS-Pixeln (ohne Argumente: Fenster)
     FFR.addChunk(id, mesh)  statische Geometrie (pr(12)-Bauer {a,n,ix} oder gepackt {a,n,ix,pk}); bb wird berechnet
     FFR.removeChunk(id), FFR.clearWorld()
     FFR.models()            Maße der 6 Automodelle (Radmitten lokal, Radradius, Größe)
     FFR.wheelMats(ki, body, steer, spin, travel)   Radmatrizen genau wie st() im Original
     FFR.livery(ki, rgb)     Lack -> Index in jl (Rivalen-Lacke; Body-Mesh wird per Ho() umgefärbt)
     FFR.frame({dt, time, cut, fade, cam, cars, env, norender})  ein Bild: aL + render, gibt qa zurück
       cam  = {pos:[x,y,z], quat:[x,y,z,w], fovY} | {view:Float32Array(16), fovY} | {pos, tg, up, fovY}; optional shift:[sx,sy]
       cars = bis 8 × {id (stabil!), model 0..5, lack:[r,g,b] | livery, body:Float32Array(16),
                       wheels:[4×Float32Array(16)] | (steer, spin, travel:[4]), v, brake 0..1, nitro 0..1, shadow 0..1}
       env  = {hl, occ, spd, boost, blur, wet, rain, fog, vpt}  (alles optional) */
var FFR = (function (R) {
  var CAM0 = { pos: [0, 2, -8], tg: [0, 1, 0], fovY: 0.9 };
  R.on = 1;
  R.ok = 0;
  R.ver = "B4-proto-1";
  R.frames = 0;
  R.look = R.look != null ? R.look : 1;
  R.world = { chunks: {}, statics: [], vegs: [], road: null, terrain: null, far: null };
  R.lv = {};
  R.last = [];
  R.cur = null;
  /* Attrappen-Pose für den Spielerpfad in aL (lw ist null, also nur Rechenwerte): weit weg, damit der
     Kontaktschatten-Platz 0 und die Flare-Richtungsrechnung nichts treffen */
  R.pose0 = { x: 1e6, y: 0, z: 1e6, yaw: 0, pit: 0, rol: 0, th: 0, ro: 0, oy: 0, og: 0 };

  /* kein Audio-Kontext: Lz() plant AUDIO.warm() per setTimeout(…,0) – das legt einen (angehaltenen) AudioContext an.
     Der Aufruf schlägt AUDIO.warm erst zur Laufzeit nach, darum genügt der Austausch hier oder spätestens in R.jobs()
     (eS() läuft in Lz() synchron vor dem setTimeout-Rückruf). AUDIO.init() käme nur aus begin() (Patch B4-12 sperrt). */
  R.mute = function () {
    try {
      window.AUDIO && AUDIO.warm && !AUDIO.warm.ffr && ((AUDIO.warm = function () {}), (AUDIO.warm.ffr = 1));
    } catch (e) {}
  };
  R.mute();

  /* ---------- Boot: Jobliste (Patch B4-2 in eS) und Bereitschaft (Patch B4-4 in loop) ---------- */
  R.jobs = function () {
    var j = [],
      k;
    R.mute();
    for (k = 0; k < CARS.length; k++) j.push(["car", CARS[k].ki]);
    return j; // nur die 6 Automodelle; kein road/land/chunk/br/far/glows/tw/traf
  };
  R.ready = function () {
    var k, m;
    if (R.ok) return 1;
    if (!gl) return 0;
    if (!ys) {
      if (!Es()) return 0; // parallele Shader-Übersetzung läuft noch (bL ruft Ts(0) je Bild)
      Ts(1); // ohne KHR_parallel_shader_compile: jetzt synchron fertigstellen (Uniforms, Himmel ll())
    }
    if (!ac || !nc) return 0; // Schrift-/Schilderatlas und Laub-Textur (Schritte aus XS())
    for (k = 0; k < CARS.length; k++) if (!(m = _l[CARS[k].ki]) || !m.m || !m.meta || !m.wheel) return 0;
    R.ok = 1;
    R.init();
    if (typeof R.onready == "function")
      try {
        R.onready(R);
      } catch (e) {
        R.err = String((e && e.stack) || e);
      }
    return 1;
  };
  R.init = function () {
    lw = null; // Spielerpfad "c" in aL ruht: kein xy(), kein st("c"), keine Spieler-Lichter, keine Reifenspur
    Ow = []; // Rauchsäulen der F&F-Welt (wT) aus
    eE = []; // Ampeln am Boulevard (fE) aus
    xL = 0; // Sicherung: HS() wird ohne bw.road/terrain/far nie wahr, also kein „warm“-Block, keine Rotoren/Portale/Boote/Hof
    R.setLook(R.look);
    fade = 1; // global, sonst setzt es nur loop() (Startwert 0 = schwarzes Bild)
    Bw = 1;
  };

  /* ---------- Einstellungen ---------- */
  R.setLook = function (i) {
    Qd(i | 0); // cl(): nl, Sonnenrichtung Zs, Licht-Uniforms el, Himmel neu (ol=1); RAIN, ql
    R.look = nl;
    R.hl0 = LOOKS[nl].lamp > 0.3 ? 1 : 0; // wie das Original für das Spielerauto (tt): Licht an bei Dämmerung/Nacht
    return nl;
  };
  R.quality = function (p) {
    p = p || {};
    p.aa != null && (Hf = p.aa ? 0 : 1); // Hf=1: TAA aus (Xc)
    Xc(p.preset != null ? p.preset | 0 : _f);
    if (p.scale != null) ((scale = +p.scale), R.resize());
    return { preset: _f, sm: Q.sm, ao: Q.ao, ssr: Q.ssr, taa: Q.taa, mb: Q.mb, bl: Q.bl, rain: Q.rain, scale: scale };
  };
  R.resize = function (w, h, dpr) {
    if (w == null) ((w = innerWidth), (h = innerHeight));
    var e = Math.min(dpr || devicePixelRatio || 1, 2),
      o = scale,
      f = w * e * h * e,
      W,
      H;
    f > 24e5 && (e *= Math.sqrt(24e5 / f)); // wie size(): höchstens 2,4 MP
    W = Math.max(64, -4 & Math.round(w * e * o));
    H = Math.max(64, -4 & Math.round(h * e * o));
    Bf.style.width = w + "px";
    Bf.style.height = h + "px";
    (Bf.width == W && Bf.height == H) || ((Bf.width = W), (Bf.height = H));
    Qc(W, H); // interne Puffer (G-Buffer, TAA, Bloom …)
    ST.w = W;
    ST.h = H;
    ST.scale = o;
    Bw = 1;
    return [W, H];
  };

  /* ---------- Welt (statische Geometrie) ---------- */
  R.addChunk = function (id, B, opt) {
    opt = opt || {};
    R.removeChunk(id);
    var pk = B.pk || 0,
      n = B.n,
      st = pk ? pk >> 2 : B.st || 12,
      F = pk ? new Float32Array(B.a.buffer, B.a.byteOffset, n >> 2) : B.a,
      cnt = pk ? (n / pk) | 0 : (n / st) | 0,
      bb = [1e9, 1e9, -1e9, -1e9],
      y = [1e9, -1e9],
      j,
      x,
      z,
      yy,
      d;
    for (j = 0; j < cnt; j++)
      ((x = F[j * st]),
        (yy = F[j * st + 1]),
        (z = F[j * st + 2]),
        x < bb[0] && (bb[0] = x),
        x > bb[2] && (bb[2] = x),
        z < bb[1] && (bb[1] = z),
        z > bb[3] && (bb[3] = z),
        yy < y[0] && (y[0] = yy),
        yy > y[1] && (y[1] = yy));
    d = Ps(B.a, n, B.ix instanceof Uint32Array ? B.ix : new Uint32Array(B.ix), pk || void 0); // ohne pk packt Ps per Uo
    d.bb = bb; // xz-Rechteck: Uk/jE (Kamera-Keil, Entfernung), Schatten-Kaskaden
    d.y = y;
    d.id = id;
    d.s0 = d.s1 = 0;
    R.world.chunks[id] = d;
    R.rebuild();
    return d;
  };
  R.removeChunk = function (id) {
    var d = R.world.chunks[id];
    d && (gl && Cs(d), delete R.world.chunks[id], R.rebuild());
  };
  R.clearWorld = function () {
    for (var k in R.world.chunks) R.removeChunk(k);
  };
  R.rebuild = function () {
    var k,
      s = [];
    for (k in R.world.chunks) s.push(R.world.chunks[k]);
    R.world.statics = s;
  };

  /* ---------- Autos ---------- */
  R.models = function () {
    return CARS.map(function (c) {
      var m = _l[c.ki] && _l[c.ki].meta;
      return m ? { ki: c.ki, name: c.n, size: m.size, wheelR: m.wheelR, wheelW: m.wheelW, wheels: m.wheels, exhaust: m.exhaust } : null;
    });
  };
  R.livery = function (ki, c) {
    var key = ki + ":" + [0, 1, 2].map(function (i) {
      return (+c[i]).toFixed(3);
    });
    R.lv[key] == null && ((R.lv[key] = jl.length), jl.push([ki, [+c[0], +c[1], +c[2]]]));
    return R.lv[key];
  };
  /* Radmatrizen wie st() im Original (gleiche Rechenfolge, also bitgleich): Karosserie · T(Radmitte + Hub)
     · Lenkung (nur vorn, Ys) · rechts Ys(π)·Xs(−Drehung), links Xs(Drehung). Lokal: X = links, Y = oben, Z = vorn. */
  R.wheelMats = function (ki, e, o, i, h) {
    var d = _l[ki].meta.wheels,
      W = [],
      v,
      b,
      g;
    for (v = 0; v < 4; v++) {
      b = d[v][1] + (h ? h[v] : 0);
      g = js(e, Ks(d[v][0], b, d[v][2]));
      v < 2 && (g = js(g, Ys(o)));
      g = d[v][0] < 0 ? js(js(g, Ys(Math.PI)), Xs(-i)) : js(g, Xs(i));
      W.push(g);
    }
    return W;
  };
  function f32(m) {
    var a = new Float32Array(16); // immer kopieren: Dw merkt sich die Referenz als Vorbild-Matrix
    a.set(m);
    return a;
  }
  /* Einträge im Format von nE()/_A() (Zweig Ot.car in aL): q=[x,y,z,yaw,s,lat], car={ki,rk,…}, dazu
     M = volle Karosseriematrix (Original: Gt=Ot.M||model(…)), W = 4 Radmatrizen (Patch B4-8/B4-9),
     ff = 1 (Patches A12/A18: keine Federung xy(), keine Reifenspur/Gischt) */
  R.cars = function () {
    var L = [],
      src = (R.cur && R.cur.cars) || [],
      i,
      c,
      ki,
      m,
      M,
      W,
      q,
      sz,
      nr,
      rk,
      sh;
    for (i = 0; i < src.length && L.length < 8; i++) {
      c = src[i];
      ki = c.model | 0;
      m = _l[ki];
      if (!m || !m.wheel || !m.meta || !c.body) continue;
      M = f32(c.body);
      sz = m.meta.size || [1.84, 1.45, 4.3];
      nr = m.meta.wheelR || uy;
      rk = c.livery != null ? c.livery | 0 : R.livery(ki, c.lack || Gl[(i + 1) % Gl.length][1]);
      W = c.wheels && c.wheels.length == 4 ? c.wheels.map(f32) : c.travel ? R.wheelMats(ki, M, c.steer || 0, c.spin || 0, c.travel) : void 0;
      q = [M[12], M[13], M[14], Math.atan2(M[8], M[10]), 0, 0];
      sh = c.shadow != null ? +c.shadow : M[5] > 0.9 ? 1 : 0;
      L.push({
        q: q,
        vi: 0,
        car: { ki: ki, rk: rk, si: (c.steer || 0) / 0.35, D: (c.spin || 0) * nr, v: c.v || 0, brk: c.brake || 0, nf: c.nitro || 0, yo: 0, dy: 0, hx: sz[0] / 2, hz: sz[2] / 2, skid: 0, gi: i },
        ds: 0,
        k: 0,
        v: c.v || 0,
        rv: 0,
        id: "F" + (c.id != null ? c.id : i),
        pose: (function (q) {
          return function () {
            return q;
          };
        })(q),
        pit: 0,
        brk: c.brake || 0,
        M: M,
        W: W,
        ff: 1,
        sh: sh,
      });
    }
    R.last = L;
    return L.slice();
  };

  /* ---------- Kamera (Patch B4-5 in aL) ---------- */
  function qrot(q, x, y, z) {
    var qx = q[0],
      qy = q[1],
      qz = q[2],
      qw = q[3],
      ix = qw * x + qy * z - qz * y,
      iy = qw * y + qz * x - qx * z,
      iz = qw * z + qx * y - qy * x,
      iw = -qx * x - qy * y - qz * z;
    return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
  }
  R.cam = function () {
    var c = (R.cur && R.cur.cam) || R.lastCam || CAM0,
      e,
      f,
      u,
      r,
      l,
      q,
      m;
    R.lastCam = c;
    if (c.view) {
      // Sicht-Matrix (spaltenweise, Welt -> Kamera): Zeilen = rechts, oben, hinten
      m = c.view;
      u = [m[1], m[5], m[9]];
      f = [-m[2], -m[6], -m[10]];
      e = [-(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]), -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]), -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14])];
    } else {
      e = [+c.pos[0], +c.pos[1], +c.pos[2]];
      if (c.quat) {
        // three.js-Konvention: Kamera blickt entlang lokal −Z, oben = lokal +Y
        q = c.quat;
        l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
        q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
        f = qrot(q, 0, 0, -1);
        u = qrot(q, 0, 1, 0);
      } else {
        f = [c.tg[0] - e[0], c.tg[1] - e[1], c.tg[2] - e[2]];
        l = Math.hypot(f[0], f[1], f[2]) || 1;
        f = [f[0] / l, f[1] / l, f[2] / l];
        u = c.up || [0, 1, 0];
      }
    }
    r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; // rechts = vorn × oben (wie rk)
    l = Math.hypot(r[0], r[1], r[2]) || 1;
    r = [r[0] / l, r[1] / l, r[2] / l];
    var fy = c.fovY > 0 ? +c.fovY : 0.9,
      a = Bf.width / Bf.height,
      h = Math.hypot(f[0], f[2]) || 1;
    Wv = [e[0], e[1], e[2], f[0] / h, f[2] / h]; // wie rk/Tk: Auge + waagrechte Blickrichtung (Partikel)
    return { eye: e, tg: [e[0] + f[0], e[1] + f[1], e[2] + f[2]], c: R.pose0, right: r, up: u, fov: 2 * Math.atan(Math.tan(fy / 2) * a), fy: fy, sh: c.shift };
  };

  /* Scheinwerfer-Kuppenabschattung (Patch B4-11): Zweig „Lampe weit weg von der F&F-Strecke“ des Originals nT */
  R.nt = function (r, a, e) {
    var v = Math.hypot(r[0], r[2]);
    a[2] = a[3] = 0;
    e.fill(0);
    v < 0.3 || wy.on || ((a[0] = r[0] / v), (a[1] = r[2] / v));
  };

  /* ---------- ein Bild ---------- */
  /* env-Schlüssel -> qa-Feld: Tempo-Unschärfe (spd 0..1,2), Nitro-Effekt (bst), Bewegungsunschärfe der Kamera (blur),
     Nässe (wet), Regen-Stärke (rain), Nebeldichte (fogd), Fluchtpunkt der Tempo-Unschärfe (vpt [u,v] 0..1) */
  var OVR = { spd: "spd", boost: "bst", blur: "blur", wet: "wet", rain: "rain", fog: "fogd", vpt: "vpt" };
  R.frame = function (o) {
    if (!R.ok && !R.ready()) return null;
    o = o || {};
    var dt = o.dt > 0 ? Math.min(+o.dt, 0.25) : 1 / 60,
      qa;
    R.cur = o;
    R.hl = o.env && o.env.hl != null ? (o.env.hl ? 1 : 0) : R.hl0 | 0; // Patch B4-13: Rücklicht-Grundhelligkeit der Fremdautos
    T = o.time != null ? +o.time : T + dt; // Shader-Zeit (Wind, Wolken, Flackern)
    fade = o.fade != null ? +o.fade : 1;
    (o.cut || !R.frames) && (Bw = 1); // Schnitt: Verlauf von TAA/Bewegungsunschärfe löschen (Dw, Lw, Iw)
    /* ruhender Spielzustand wie in BA() (Ereignis-Vorschau): kein G, kein Spielerauto */
    lw = null;
    cs = kw = cv = Ew = Pw = brake = Cl = Fl = ty = 0;
    Pl = 1;
    Jw = -1;
    gw = R.world.statics;
    xw = R.world.vegs;
    bw.road = R.world.road;
    bw.terrain = R.world.terrain;
    bw.far = R.world.far;
    qa = aL(dt);
    R.post(qa, o);
    o.norender || render(qa);
    R.cur = null;
    R.frames++;
    return qa;
  };
  R.post = function (qa, o) {
    var env = o.env || {},
      y = qa.shad,
      k = qa.shsz,
      e = qa.eye,
      L = R.last.slice(),
      i,
      c,
      M,
      a;
    qa.envOcc = env.occ != null ? +env.occ : 0; // Original: 0,85·dt(s) der F&F-Strecke (Umgebungsverdeckung, uEnv.x)
    qa.hl = R.hl; // uHl (Lampen-Glas der Karosserien leuchtet) und Lichtkegel im Regen (Lampe 0)
    for (i in OVR) env[i] != null && (qa[OVR[i]] = env[i]); // optionale Effekt-Werte des Gastes
    qa.gh = [0, 0, 0, 0, 0]; // Garagenhalle aus (uGh.zw = 0)
    qa.tu = null; // Tunnel aus (YE ist per B4-10 schon aus)
    qa.tnc = 0;
    qa.sl = 0;
    qa.pc = null;
    qa.mix = 1; // drawNow setzt sonst iL.mix (Ladeblende)
    qa.ok = 1;
    /* Kontaktschatten (nur im Straßen-Shader, 8 Plätze): die 8 nächsten fremden Autos */
    L.sort(function (p, q) {
      return Math.hypot(p.q[0] - e[0], p.q[2] - e[2]) - Math.hypot(q.q[0] - e[0], q.q[2] - e[2]);
    });
    for (i = 0; i < 8; i++)
      (c = L[i])
        ? ((M = c.M),
          (a = Math.atan2(M[8], M[10])),
          (y[4 * i] = M[12]),
          (y[4 * i + 1] = M[14]),
          (y[4 * i + 2] = Math.cos(a)),
          (y[4 * i + 3] = Math.sin(a)),
          (k[4 * i] = c.car.hx),
          (k[4 * i + 1] = c.car.hz),
          (k[4 * i + 2] = c.v),
          (k[4 * i + 3] = 1 - Math.max(0, Math.min(1, c.sh))))
        : ((y[4 * i] = 1e6), (y[4 * i + 1] = y[4 * i + 2] = y[4 * i + 3] = 0), (k[4 * i] = k[4 * i + 1] = 1), (k[4 * i + 2] = k[4 * i + 3] = 0));
    return qa;
  };
  return R;
})(self.FFR || {});
