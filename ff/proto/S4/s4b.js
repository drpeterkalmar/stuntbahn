/* s4b.js – Etappe S4b „Effekte“: Zusatz zum Seitentreiber s3.js + s4.js (der Bau hängt diesen Text direkt dahinter, ein
   Inline-Skript; ff/proto/S4/build.mjs). Ändert nichts am Original und nichts an der Patch-Kette (B4 + B5 + S1 wie S3/S4a).
   klassik schickt je Bild o.fx (src/ff/ffeffekte.js, aus den CPU-Zuständen von src/gfx/fx.js): Spur-Splats im Format des
   Zeichners, Partikel und Funken. Nach aL() setzt FFR.post:
     - Reifenspuren: qa.tk/qa.tkn = Splats dieses Bilds, qa.tkz = Generation. Der Zeichner malt sie in seine Spur-Textur um die
       Kamera (El im Original: MAX-Mischung, Alpha-Kanal = Gummi; der Straßen-Shader dunkelt die Fahrbahn ab A > 0,4). Eine neue
       Generation (Streckenwechsel, Menü, Neustart, Replay) leert die Textur (El: tkz !== yl.z → Verschiebung 1e5).
     - Qualm/Staub: je Partikel pq() an qa.parts (Partikel-Durchgang vc.pt mit Tiefen-Weichzeichnung, Licht aus Himmel, Sonne
       und Lampen; Art-Code −0,5…−3,5 = Rauch, −16,5…−19,5 = Staub).
     - Funken: je Funke gq() als Strich (Größe −100 − Glut, Farbfeld = Schweifende) hinter die Leuchtpunkte und Funken des
       Originals (qa.sks; Durchgang vc.gw mit Tiefenprüfung, danach Bloom).
     - Feuerwerk der Zielshow: je Funke/Glut ein farbiger Leuchtpunkt gq() (Größe in m, Farbe, Stärke – wie die Lampen des
       Originals), ebenfalls in qa.sks; der Rauch der Bursts kommt mit den Partikeln.
   Zähler für die Proben: window.__s3.fx. Kein schließendes Skript-Tag in diesem Text (Inline-Einbettung)! */
(function () {
  var S = window.__s3, API = window.S3, frame0 = API.frame, post1 = FFR.post, fx = null, gen = 0, TK = new Float32Array(8 * 256), P3 = [0, 0, 0];
  S.v = "S4b-3";
  var F = (S.fx = { bilder: 0, splats: 0, splatsSumme: 0, teile: 0, teileMax: 0, funken: 0, funkenMax: 0, gen: 0, eigeneTeile: 0, eigeneFunken: 0, leer: 0, feuer: 0, feuerMax: 0, feuerSumme: 0 });
  API.frame = function (o) {
    fx = (o && o.fx) || null;
    try {
      return frame0(o);
    } finally {
      fx = null;
    }
  };
  FFR.post = function (qa, o) {
    post1(qa, o);
    var d = fx, i, n, a, t, g0, g, T, U;
    if (d) {
      if (d.gen !== gen) ((gen = d.gen), F.leer++);
      F.bilder++;
      F.gen = gen;
      /* Reifenspuren */
      n = Math.min(d.tkn | 0, 256);
      if (n > 0) {
        TK.set(d.tk.subarray(0, 8 * n));
        qa.tk = TK;
      }
      qa.tkn = n;
      F.splats = n;
      F.splatsSumme += n;
      /* Qualm und Staub */
      F.eigeneTeile = qa.parts | 0;
      t = qa.parts | 0;
      T = d.teile;
      for (i = 0; i < (d.nt | 0); i++) ((a = 6 * i), (t = pq(t, T[a], T[a + 1], T[a + 2], T[a + 3], T[a + 4], T[a + 5])));
      F.teile = t - F.eigeneTeile;
      F.teileMax = Math.max(F.teileMax, F.teile);
      qa.parts = t;
      /* Funken */
      g0 = qa.glows | 0;
      F.eigeneFunken = qa.sks | 0;
      g = g0 + F.eigeneFunken;
      U = d.funken;
      for (i = 0; i < (d.nf | 0); i++) {
        a = 8 * i;
        P3[0] = U[a];
        P3[1] = U[a + 1];
        P3[2] = U[a + 2];
        g = gq(g, P3, -100 - U[a + 6], U[a + 3], U[a + 4], U[a + 5], U[a + 7]);
      }
      /* Leuchthof je Funke (S4b-3): der Strich des Zeichners ist höchstens 3 Bildpunkte breit und am Tag kaum zu sehen; runder
         Schein (Größe < 0) am Kopf, höchstens 120 je Bild (640 Leuchtpunkte teilen sich Lampen, Funken und Feuerwerk) */
      for (i = 0; i < Math.min(d.nf | 0, 120); i++) {
        a = 8 * i;
        P3[0] = U[a];
        P3[1] = U[a + 1];
        P3[2] = U[a + 2];
        t = U[a + 6];
        g = gq(g, P3, -0.05 - 0.05 * t * (0.4 + (i * 0.618) % 1), 1, 0.22 + 0.34 * t * t, 0.03 + 0.14 * t * t * t, 0.4 * U[a + 7] * t);
      }
      F.funken = g - g0 - F.eigeneFunken;
      F.funkenMax = Math.max(F.funkenMax, F.funken);
      /* Feuerwerk der Zielshow: farbige Leuchtpunkte (Größe in m, Farbe r, g, b, Stärke) */
      a = g;
      U = d.feuer;
      for (i = 0; i < (d.nfe | 0); i++) {
        t = 8 * i;
        P3[0] = U[t];
        P3[1] = U[t + 1];
        P3[2] = U[t + 2];
        g = gq(g, P3, U[t + 3], U[t + 4], U[t + 5], U[t + 6], U[t + 7]);
      }
      F.feuer = g - a;
      F.feuerMax = Math.max(F.feuerMax, F.feuer);
      F.feuerSumme += F.feuer;
      qa.sks = g - g0;
    }
    qa.tkz = gen;
    return qa;
  };
})();
