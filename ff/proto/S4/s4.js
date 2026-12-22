/* s4.js – Etappe S4a „Mitfahrer“: Zusatz zum Seitentreiber s3.js (der Bau hängt diesen Text direkt hinter s3.js an, ein
   Inline-Skript; ff/proto/S4/build.mjs). Ändert nichts am Original und nichts an der Patch-Kette (B4 + B5 + S1 wie S3).
     - Überblendung je Auto: klassik schickt für das Geisterauto fade < 1 mit (src/ff/ffmitfahrer.js). Nach aL() setzt FFR.post an
       allen movers dieses Autos (Karosserie und Glas: m === Karosseriematrix, Räder: m in seinen Radmatrizen) fd = fade und gz = 1.
       Das Original zeichnet solche movers in seinem eigenen Durchgang vc.stf (Raster-Verwerfen nach ign(gl_FragCoord), Glas
       mit gz), lässt sie im Tiefen-Vorpass weg und unter fd 0,5 auch in der Schattenkarte – so wie sein eigener Geist
       (Zweig Ot.gz in aL). Den Kontaktschatten schaltet shadow 0 ab (FFR.post von ffb.js).
     - Zähler für die Proben: Autos im letzten Bild (S.autos), Geister-movers (S.geistMover), Lacke (FFR.lv) und hochgeladene
       Karosserie-Netze (Hl: je Modell und Lack ein Upload, Pd im Original).
   Kein schließendes Skript-Tag in diesem Text (Inline-Einbettung)! */
(function () {
  var S = window.__s3, API = window.S3, frame0 = API.frame, post1 = FFR.post, fade = null;
  S.v = "S4-1";
  /* Fußzeile (2.3.1): eigene Versionsnummer der Stuntbahn und Urheber der Grafik statt „Version 1.151 - A game by …“ (Nummer des
     Originals). Nur der Text; data-b bleibt, daraus bildet das Original den Schlüssel seines Shader-Speichers. */
  (function () {
    var b = document.getElementById("bld"), v = "";
    try { v = (window.parent.__app && window.parent.__app.version) || ""; } catch (x) {}
    if (b) b.textContent = (v ? "Stuntbahn " + v + " · " : "") + "Grafik: Fast & Fable von Chris Benjaminsen";
  })();
  API.frame = function (o) {
    var i, c;
    fade = null;
    if (o && o.cars && !API.ohneRaster)   // API.ohneRaster = true: Geist nur mit heller Lackierung (Vergleichsfoto)
      for (i = 0; i < o.cars.length; i++)
        if ((c = o.cars[i]) && c.fade != null && c.fade < 1) (fade || (fade = {}))["F" + c.id] = Math.max(0.01, +c.fade);
    try {
      return frame0(o);
    } finally {
      fade = null;
    }
  };
  FFR.post = function (qa, o) {
    post1(qa, o);
    var L = FFR.last || [], mv = qa.movers || [], n = 0, i, j, e, f, m;
    if (fade)
      for (i = 0; i < L.length; i++) {
        e = L[i];
        if ((f = fade[e.id]) == null) continue;
        for (j = 0; j < mv.length; j++) {
          m = mv[j].m;
          if (m === e.M || (e.W && e.W.indexOf(m) >= 0)) ((mv[j].fd = f), (mv[j].gz = 1), n++);
        }
      }
    S.autos = L.length;
    S.geistMover = n;
    return qa;
  };
  API.lacke = function () {
    S.lacke = FFR.lv ? Object.keys(FFR.lv).length : 0;
    S.lackUploads = typeof Hl != "undefined" && Hl ? Object.keys(Hl).length : 0;
    return { lacke: S.lacke, uploads: S.lackUploads };
  };
})();
