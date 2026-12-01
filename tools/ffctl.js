/* A4_ffctl.js – Steuer-/Testhelfer für Fast & Fable (nur im 'page'-Modus: __st.rt beginnt mit "page").
   Einbinden nach dem Laden:  page.evaluate(open('notes/A4_ffctl.js').read())   → Namensraum window.__ff
   Ändert keine Dateien; hängt sich nur zur Laufzeit an globale Funktionen (rk, loop, Tp) an.
   Herleitung/Belege: notes/A4_control.md (Zeilennummern = main.js). */
(function () {
  
  var F = (window.__ff = {});

  F.mode = function () { return (window.__st && __st.rt) || ""; };          // "page (…)" | "worker"
  F.ready = function () { return !!(window.GO && GO.disabled === false); };  // Laden fertig, START aktiv
  F.boot = function () { if (!ww) begin(0, -1); return ww; };                // = Klick auf START/Enter (NICHT hostGo)

  // Qualität festnageln: scl = Auflösungsfaktor (0.3..1), lvl = Grafikstufe 0..3 (0 = LOW: keine Schatten/AO/TAA/MB)
  F.quality = function (scl, lvl) {
    ST.lvk = 1;                                 // automatische Absenkung + "zurück auf Max" aus (loop, ML)
    yu.q = (lvl == null ? 0 : lvl) + 1;         // PICTURE fest → cw gesetzt → ML() inaktiv
    yu.aa = 2;                                  // ANTIALIASING aus (Hf=1 → Q.taa=0)
    eg();                                       // cw, fL() → Xc(lvl), scale=_w[Ww][1], size()
    if (scl) { scale = scl; size(); }           // Faktor bleibt, solange fL() nicht erneut läuft
    return { q: ST.q, w: ST.w, h: ST.h, scale: ST.scale, Q: Q };
  };

  // Rennen / Zeitfahren / EXPLORE starten. Optionen wie Xd(): trk rev laps lp wx st mir traf diff tier riv type ev sc
  F.start = function (o) {
    o = Object.assign({ trk: 0, rev: 0, laps: 1, wx: 0, mir: 0, traf: 0, diff: 0, riv: 0, type: "R", ev: -1 }, o || {});
    var skip = o.skip !== false, quiet = !!o.quiet;
    delete o.skip; delete o.quiet;
    if (o.type == "X") o.laps = 1e9;
    if (o.tier == null) o.tier = o.diff;
    if (G) { PAUSE = 0; $d(); }                 // laufendes Rennen verlassen
    bd = null; pd.style.display = "none"; keys = {};
    AM();                                       // Startbildschirm (#sp) ausblenden
    Xd(o);
    if (skip) { G.t = 0; G.cd = 0; }            // Countdown 3-2-1 + "GO" überspringen
    if (quiet) G.quiet = 1;                     // keine Toasts/Boni/Erfolge/Wand-Wackler
    return F.state();
  };
  F.end = function () { PAUSE = 0; bd = null; pd.style.display = "none"; keys = {}; $d(); TM(); };
  F.visible = function () { return !!(G && !iL.h && iL.t >= iL.d); };      // Chunks da + eingeblendet

  // Kamera-/Pose-Globals aus G.P nachziehen (wie ak(), das bei PAUSE nichts tut) + Kamera einrasten
  F.syncCam = function () {
    var m = G.P, r = Vh(m);
    Pl = G.dir; cs = Ih(m); kw = m.lat; cv = m.v; Ew = m.hd || 0; brake = m.brk;
    if (typeof FFY != 'undefined') { FFY.ay = m.ay || 0; FFY.ap = m.ap || 0; }
    Pw = 0.35 * m.si; Jw = r[1]; ry = r[2]; ty = Jw < 0 ? 0 : m.bp ? 1 - r[0] : r[0];
    Aw = null; Bw = 1;
  };

  // Spielerauto auf Streckenkoordinate s (0 ≤ s < E=7980) setzen, Tempo v [m/s], Querablage lat [m] (0 = Mitte)
  F.teleport = function (s, v, lat, noHide) {
    var g = G, p = g.P;
    ad(g);                                                  // evtl. Render-Interpolation zurücktauschen
    var D = ((g.dir * (s - g.a)) % g.L + g.L) % g.L;        // Rennweg D, so dass Ih(P) == s
    if (g.o.type != "X" && D > g.L - 100) D -= g.L;         // knapp hinter der Linie: negativ wie Startaufstellung
    p.bp = 0; p.bu = 0; p.D = D;
    p.lap = Math.max(0, Math.floor(D / g.L)); p.l0 = g.t;  // kein Runden-/Zielereignis durch den Sprung
    p.lat = lat || 0; p.v = v || 0;
    p.yo = p.va = p.hd = p.si = p.dr = p.dc = p.dh = p.hb = p.rv = p.ar = p.sq = p.so = p.sg = p.of = 0;
    p.bt = p.nz = p.nf = p.skid = p.sb = p.rq = p.sl = p.jl = p.crp = p.bh = p.gh = 0;
    p.ws = -1;
    p.ay = p.ap = p.aj = p.ayv = p.ay0 = p.ap0 = p.ali = p.ati = p.awi = 0; p.asi = null; // Flugzustand der Stunts zurücksetzen: sonst schwebt ein im Flug versetztes Auto am neuen Ort
    p.agl = typeof FFg == 'function' ? FFg(s, lat || 0) : 0;
    g.pv = null; g.qy = null; jv = null;                    // Interpolations-/Sichtkegel-Puffer neu
    F.syncCam();
    if (!noHide) lL();                                      // Bild halten + Sim einfrieren, bis Chunks um s geladen
    return Ih(p);
  };
  F.move = function (ds) { Wh(G.P, ds); F.syncCam(); return Ih(G.P); };   // relativ entlang der Fahrtrichtung

  F.pause = function (on) { PAUSE = on ? 1 : 0; return PAUSE; };          // Sim steht, Bilder laufen weiter
  F.step = function (dt, n) {                                              // n Sim-Schritte à dt (≤0,2 s), ohne Bild
    var p0 = PAUSE; PAUSE = 0;
    for (var i = 0; i < (n || 1); i++) ak(dt || 1 / 60);
    PAUSE = p0; return F.state();
  };
  F.sim = function (sec, dt) {                                             // Zeitraffer nur Physik (wie Pp(), Z. 12038)
    dt = dt || 1 / 30;
    for (var t = 0; t < sec; t += dt) Ap(dt);
    F.syncCam(); return F.state();
  };

  // Hauptschleife umhüllen: fester Zeitschritt je Bild (F.dt) bzw. Ruhezustand (F.hold) + Einzelbild F.frame()
  F.installLoop = function () {
    if (F.L0) return;
    var L0 = (F.L0 = loop);
    F.dt = 0; F.hold = 0; F.lastT = -1;
    window.loop = function (t) {
      if (F.hold || t === F.lastT) return;                  // ruht bzw. doppelte rAF-Kette im selben Frame beenden
      F.lastT = t;
      return L0(F.dt > 0 ? qw + 1000 * F.dt : t > qw ? t : qw + 1000 / 60);
    };
  };
  F.fixedDt = function (dt) { F.installLoop(); F.dt = dt > 0 ? Math.min(dt, 0.1) : 0; return F.dt; };
  F.holdLoop = function (on) { F.installLoop(); F.hold = on ? 1 : 0; if (!on) requestAnimationFrame(loop); return F.hold; };
  F.frame = function (dt) {                                 // genau 1 Loop-Durchlauf synchron (Sim + Bild); danach F.shot()
    F.installLoop(); F.hold = 1;
    F.L0(qw + 1000 * Math.min(dt || 1 / 60, 0.1));
    return ST.frames;
  };

  // Kamera
  F.camMode = function (n) { yu.cam = n; Aw = null; Bw = 1; return dM[n]; };   // 0 CHASE 1 FAR 2 BUMPER 3 MID 4 WIDE
  F.cam = function (eye, tg, fov) {                         // freie Kamera (Welt-Koordinaten, y oben); F.cam() = aus
    if (!F.rk0) {
      var rk0 = (F.rk0 = rk);
      window.rk = function (t, r) {
        var c = rk0(t, r), f = F.c;
        if (!f) return c;
        var o = f.tg[0] - f.eye[0], z = f.tg[2] - f.eye[2], i = Math.hypot(o, z) || 1;
        Wv = [f.eye[0], f.eye[1], f.eye[2], o / i, z / i];
        return { eye: f.eye.slice(), tg: f.tg.slice(), c: c.c, right: [-z / i, 0, o / i], up: [0, 1, 0], fov: f.fov || c.fov };
      };
    }
    F.c = eye ? { eye: eye, tg: tg, fov: fov } : null; Bw = 1;
    return F.c;
  };
  F.camTrack = function (ds, side, h, fov, lookH) {         // ds m vor(+)/hinter(−) dem Auto, side m quer, h m hoch
    var s = Ih(G.P), e = at(lt(s + G.dir * ds), side || 0, h == null ? 2 : h), c = ny();
    return F.cam([e[0], e[1], e[2]], [c.x, c.y + (lookH == null ? 0.8 : lookH), c.z], fov || 1.0);
  };

  F.weather = function (i) { Qd(i); return LOOKS[nl].n; };  // 0..6 = Xl, 7..12 Sonderlooks (cu)
  F.autopilot = function (on) { G.P.ai = on ? 1 : 0; if (!on) G.P.hv = 0; return G.P.ai; };
  F.vhold = function (v) {                                  // Tempomat: v vor jedem 1/120-s-Schritt setzen
    if (!F.Tp0) {
      var T0 = (F.Tp0 = Tp);
      window.Tp = function (t) { if (F.v != null && G && G.P) G.P.v = F.v; return T0(t); };
    }
    F.v = v == null ? null : +v; return F.v;
  };
  F.input = function (o) {                                  // Tasten-Zustand (wie Pfeiltasten/Shift/Space)
    o = o || {}; keys.u = o.gas ? 1 : 0; keys.d = o.brake ? 1 : 0; keys.l = o.left ? 1 : 0; keys.r = o.right ? 1 : 0;
    keys.n = o.nitro ? 1 : 0; keys.h = o.handbrake ? 1 : 0; return keys;
  };

  F.shot = function (q) { return Bf.toDataURL("image/jpeg", q || 0.9); };   // nur Canvas (ohne HUD/DOM)
  F.hideDom = function (on) {                               // für page.screenshot: Overlays ausblenden
    var s = document.getElementById("__ffcss");
    if (!s) { s = document.createElement("style"); s.id = "__ffcss"; document.head.appendChild(s); }
    s.textContent = on === false ? "" : "#hud,#ui,#sp,#gr,#bld,#cr,#sn,#rec,#wp{visibility:hidden!important}";
  };

  F.state = function () {
    var p = G && G.P, s = p ? Ih(p) : cs;
    return {
      rt: F.mode(), frames: ST.frames, ft: Math.round(ST.ft), w: ST.w, h: ST.h, scale: ST.scale, q: ST.q, Ww: Ww,
      lvk: ST.lvk || 0, pause: PAUSE, look: LOOKS[nl] && LOOKS[nl].n, hidden: iL.h, mix: iL.mix,
      race: p ? {
        type: G.o.type, t: +G.t.toFixed(3), dir: G.dir, a: G.a, L: G.L, s: +s.toFixed(2), D: +p.D.toFixed(2),
        lat: +p.lat.toFixed(2), v: +p.v.toFixed(2), lap: p.lap, fin: p.fin, ai: p.ai, bp: p.bp,
        place: PLACES[Yl(s)][1], cam: dM[yu.cam], free: !!F.c,
      } : null,
    };
  };
  F.until = function (fn, ms, every) {                      // Promise: warten, bis fn() wahr (page.evaluate wartet mit)
    var t0 = performance.now();
    return new Promise(function (res, rej) {
      (function poll() {
        var ok = false;
        try { ok = fn(); } catch (e) {}
        if (ok) return res(F.state());
        if (performance.now() - t0 > (ms || 120000)) return rej(new Error("__ff.until timeout"));
        setTimeout(poll, every || 250);
      })();
    });
  };
  F.frames = function (n, ms) { var f0 = ST.frames; return F.until(function () { return ST.frames >= f0 + (n || 1); }, ms); };
})();
