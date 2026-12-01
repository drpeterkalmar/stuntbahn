/* ===== Stuntbahn-Erweiterung =====================================================================
   Läuft überall, wo das ws-Skript läuft: Hauptthread, Render-Worker, Welt-Worker.
   Die Strecke (s, lat) und die Physik des Originals bleiben unverändert auf der nominellen Linie P(s).
   Stunts sind Aufsätze:
     hill  = Sprunghügel: Höhenprofil über der Fahrbahn, Autos heben an der Kuppe ab (Flugphase FFJ)
     loop  = Looping, cork = Korkenzieher: in einem s-Intervall ersetzt ein voller 3D-Rahmen FF3(s) die Lage
   Geometrie kommt über FFX.chunk in die Chunk-Statik (Objekt-Shader, wirft Schatten, spiegelt sich). */
var FFS = [
  { k: "hill", a: 2950, l: 44, H: 2.6 },
  { k: "hill", a: 5282, l: 44, H: 2.6 },
  { k: "loop", a: 5460, l: 44, R: 12.5, A: 3.5, N: 2.7, e: 0.2273, cs: 1, c0: 75, c1: 48, cm: 22 },
  { k: "cork", a: 5650, l: 84, H: 5.2, U: 5, N: 2.9, e: 0.14 },
  { k: "hill", a: 606, l: 44, H: 2.4 },
];
var FFG = 13, // Fallbeschleunigung im Flug (m/s²), etwas über 9,81 = knackiger
  FFY = { ay: 0, ap: 0 },
  FFT = 6.2831853;
(function () {
  for (var i = 0; i < FFS.length; i++) FFS[i].W = pt(FFS[i].a + FFS[i].l / 2) + ("hill" == FFS[i].k ? 1.3 : 0.55);
})();
function FFat(s) {
  for (var i = 0, S; i < FFS.length; i++) if (s >= (S = FFS[i]).a && s <= S.a + S.l) return S;
  return null;
}
/* --- Sprunghügel: Höhe über der Fahrbahn --- */
function FFhh(S, s) {
  var L = S.l / 2,
    x = s - S.a - L,
    d = L - Math.abs(x);
  if (d <= 0) return 0;
  d = ((Math.sqrt(L * L + 1.7) - Math.sqrt(x * x + 1.7)) * L) / (Math.sqrt(L * L + 1.7) - 1.3038);
  var t = d / L,
    a = 0.35;
  return S.H * (t < a ? (t * t) / (a * (2 - a)) : (2 * t - a) / (2 - a));
}
function FFg(s, lat) {
  var S = FFat(s);
  return S && "hill" == S.k && Math.abs(lat) <= FFwd(S, s) ? FFhh(S, s) : 0;
}
/* Sprunghügel liegen in der echten Fahrbahn: te() hebt alle 7 Punkte jeder Querschnittszeile um das Profil an (Patch H3).
   Nur das Bild – Strecke und Gelände bleiben flach, die Physik rechnet FFhh dazu. So trägt der Hügel Belag, Markierung,
   Nässe und Schatten der Straße. Leitplanken, Zäune und Pfosten im Hügel entfallen (sie stünden im angehobenen Bankett). */
function FFdy(s) {
  var S = FFS ? FFat(s) : null;
  return S && "hill" == S.k ? FFhh(S, s) : 0;
}
function FFhz(s) {
  if (!FFS) return false;
  for (var i = 0, S; i < FFS.length; i++) if ("hill" == (S = FFS[i]).k && s >= S.a - 1 && s <= S.a + S.l + 1) return true;
  return false;
}
/* --- 3D-Rahmen: Mittellinie des Decks (o = Ausgabe [x,y,z]); legt die ideale Querachse in FFq ab --- */
var FFq = [1, 0, 0];
function FFc(S, s, o) {
  var q = P(s),
    h = q[3],
    sh = Math.sin(h),
    ch = Math.cos(h),
    u = (s - S.a) / S.l,
    fo = 0,
    yo = 0,
    wo = 0,
    a,
    b,
    c;
  if ("loop" == S.k) {
    a = (u - S.e) / (1 - 2 * S.e);
    ((a = FFT * (a < 0 ? 0 : a > 1 ? 1 : a)), (b = Math.sin(a)), (c = Math.cos(a)));
    ((fo = S.R * b), (yo = S.R * (1 - c)));
    /* Querversatz: bis zur Kreuzung der Schenkel (rund 55°) weich auf -A, dann gleichmäßig über den Scheitel nach +A */
    ((b = Math.min(1, a / 0.95)), (c = Math.min(1, (FFT - a) / 0.95)));
    wo = (-S.A * b * b * (3 - 2 * b) * c * c * (3 - 2 * c) * (Math.PI - a)) / (Math.PI - 0.95);
    ((FFq[0] = ch), (FFq[1] = 0), (FFq[2] = -sh));
  } else {
    ((a = FFT * (u - Math.sin(FFT * u) / FFT)), (b = Math.sin(a)), (c = Math.cos(a)));
    ((a = Math.sin(Math.PI * u)), (yo = S.H * (1 - c) + S.U * a * a), (wo = S.H * b));
    ((FFq[0] = ch * c), (FFq[1] = b), (FFq[2] = -sh * c));
  }
  ((o[0] = q[0] + sh * fo + ch * wo), (o[1] = q[1] + yo), (o[2] = q[2] + ch * fo - sh * wo));
  return o;
}
/* halbe Deckbreite an der Stelle s: Looping und Korkenzieher verjüngen sich im Einlauf von der Fahrbahnbreite auf S.N */
function FFwd(S, s) {
  if ("hill" == S.k) return pt(s) + 1.3; /* Außenkante der Fahrbahn-Querschnittszeile */
  if (!S.N) return S.W;
  var u = (s - S.a) / S.l,
    x = Math.min(u, 1 - u) / S.e;
  x = x < 0 ? 0 : x > 1 ? 1 : x;
  return S.W - (S.W - S.N) * x * x * (3 - 2 * x);
}
/* Einfädeln: ab 70 m vor dem schmalen Deck wird der Fahrkorridor sanft verengt (gilt für alle Autos, beide Richtungen) */
function FFfun(c, s, dt) {
  for (var i = 0, S, x, t; i < FFS.length; i++)
    if ((S = FFS[i]).N && s > S.a - 70 && s < S.a + S.l + 70) {
      x = Math.max(S.a + S.e * S.l - s, s - (S.a + S.l - S.e * S.l), 0) / (70 + S.e * S.l);
      x = x > 1 ? 1 : x;
      t = S.N + (S.W - S.N) * x * x * (3 - 2 * x) - 0.45 - (c.hx || 0.9);
      Math.abs(c.lat) > t && (c.lat += ((c.lat > 0 ? t : -t) - c.lat) * Math.min(1, 5 * dt));
      s >= S.a && s <= S.a + S.l && Math.abs(c.lat) > (t = FFwd(S, s) - 0.05 - (c.hx || 0.9)) && (c.lat = c.lat > 0 ? t : -t); /* harte Deckkante (Rempler, Ausweichen) */
      return;
    }
}
/* FF3(s) → null außerhalb; sonst {p Mittelpunkt, f vorn(+s), u oben, r quer(+lat), k Streckung |dp/ds|, w Einblendung 0..1} */
function FF3(s) {
  var S = FFat(s);
  if (!S || "hill" == S.k) return null;
  var e = 0.25,
    p0 = FFc(S, s - e, [0, 0, 0]),
    p1 = FFc(S, s + e, [0, 0, 0]),
    p = FFc(S, s, [0, 0, 0]),
    fx = p1[0] - p0[0],
    fy = p1[1] - p0[1],
    fz = p1[2] - p0[2],
    k = Math.hypot(fx, fy, fz) || 1e-9;
  ((fx /= k), (fy /= k), (fz /= k));
  var d = fx * FFq[0] + fy * FFq[1] + fz * FFq[2],
    rx = FFq[0] - fx * d,
    ry = FFq[1] - fy * d,
    rz = FFq[2] - fz * d,
    n = Math.hypot(rx, ry, rz) || 1e-9;
  ((rx /= n), (ry /= n), (rz /= n));
  var ux = fy * rz - fz * ry,
    uy = fz * rx - fx * rz,
    uz = fx * ry - fy * rx,
    m = 0.09 * Math.min(1, Math.max(0, Math.min(s - S.a, S.a + S.l - s)) / 0.8);
  ((p[0] += ux * m), (p[1] += uy * m), (p[2] += uz * m));
  m = (s - S.a) / S.l;
  m = Math.min(m, 1 - m) / 0.1;
  m = m < 0 ? 0 : m > 1 ? 1 : m;
  return {
    p: p,
    f: [fx, fy, fz],
    r: [rx, ry, rz],
    u: [ux, uy, uz],
    k: k / (2 * e),
    w: m * m * (3 - 2 * m),
    S: S,
  };
}
/* Deck-Rahmen für die Geometrie, alle drei Arten: {p, r, u} */
function FFd(S, s) {
  if ("hill" != S.k) return FF3(Math.min(S.a + S.l, Math.max(S.a, s)));
  var q = P(s),
    sh = Math.sin(q[3]),
    ch = Math.cos(q[3]),
    g = (FFhh(S, s + 0.3) - FFhh(S, s - 0.3)) / 0.6,
    n = Math.hypot(g, 1);
  return { p: [q[0], q[1] + FFhh(S, s), q[2]], r: [ch, 0, -sh], u: [(-g * sh) / n, 1 / n, (-g * ch) / n] };
}
/* ===== Physik-Haken (aus main: je Fixschritt, deterministisch) ===== */
function FFw(t, d) {
  if (t.bp) return d;
  var F = FF3(Ih(t));
  return F ? d / F.k : d;
}
function FFJ(c, dt) {
  var s = Ih(c),
    S = c.bp ? null : FFat(s),
    a = c.ay || 0;
  c.bp || FFfun(c, s, dt);
  FFbon(c, S, s, dt);
  if (!S && !a && !c.aj) {
    c.ay0 = 0;
    c.ap0 = c.ap || 0;
    c.ap = 0.6 * (c.ap || 0);
    c.agl = 0;
    return;
  }
  var g = S && "hill" == S.k && Math.abs(c.lat) <= FFwd(S, s) ? FFhh(S, s) : 0,
    vy = c.ayv || 0,
    gs = g - (c.agl || 0) > 0.25 ? 0 : (g - (c.agl || 0)) / dt /* Stufe nach oben (seitlich auf den Hügel, Teleport, Reset): kein Vertikaltempo, sonst Katapult */,
    tg;
  ((c.ay0 = a), (c.ap0 = c.ap || 0));
  if (c.aj) {
    ((vy -= FFG * dt), (a += vy * dt));
    c.ati = (c.ati || 0) + dt;
    if (a <= g) {
      ((a = g), (c.aj = 0), (c.ali = Math.min(1, Math.max(0, (gs - vy) / 14))), (vy = gs));
      c === G.P && "function" == typeof Dp && (Dp(4 + 10 * c.ali), c.ati > 0.55 && bonus(10 * Math.round(3 + 6 * Math.min(1, c.ati / 1.6)), "BIG AIR"));
      c.ati = 0;
    }
  } else if (gs < vy - FFG * dt - 0.03 && a > 0.3) {
    ((c.aj = 1), (vy -= FFG * dt), (a += vy * dt));
    a <= g && ((a = g), (c.aj = 0), (vy = gs));
  } else ((a = g), (vy = gs));
  ((c.agl = g), (c.ay = a), (c.ayv = vy));
  tg = Math.atan2(vy, Math.max(c.v, 6));
  c.ap = c.ap0 + (tg - c.ap0) * Math.min(1, dt * (c.aj ? 5 : 30));
  c.ali > 0 && (c.ali = Math.max(0, c.ali - 3 * dt));
  if (S && "hill" != S.k) {
    c.v < 14 && Math.cos(null == c.va ? c.yo : c.va) > 0.3 && (c.v += (14 - c.v) * Math.min(1, 4 * dt)); /* nur wenn das Auto vorwärts zeigt */
  }
}
/* Bonus für ein durchfahrenes Looping / einen Korkenzieher (nur Spieler): c.asi = Stunt, in dem das Auto gerade ist,
   c.awi = darin gefahrene Strecke in s. Ausgezahlt wird beim Verlassen. Muss vor dem frühen Ausstieg von FFJ laufen –
   hinter dem Stunt ist S leer, dort käme die Abfrage sonst nie an die Reihe. */
function FFbon(c, S, s, dt) {
  if (c !== G.P || "function" != typeof bonus) return;
  var tg = S && "hill" != S.k ? S : null,
    F;
  c.asi && c.asi !== tg && c.awi > 0.8 * c.asi.l && bonus(100, "loop" == c.asi.k ? "LOOPING" : "CORKSCREW");
  tg ? (c.asi === tg ? (c.awi += (c.v * dt) / ((F = FF3(s)) ? F.k : 1)) : ((c.asi = tg), (c.awi = 0))) : (c.asi = null);
}
/* Hangabtrieb in Fahrtrichtung +s (dy/ds) */
function FFsl(s, t) {
  if (t && t.aj) return 0;
  var S = FFat(s),
    n = (P(s + 1.4)[1] - P(s - 1.4)[1]) / 2.8;
  if (!S) return n;
  if ("hill" == S.k) return t && Math.abs(t.lat) > FFwd(S, s) ? n : n + (FFhh(S, s + 0.7) - FFhh(S, s - 0.7)) / 1.4;
  return 0.5 * FF3(s).f[1];
}
/* Darstellungswerte (zwischen zwei Fixschritten interpoliert) */
function FFa(c) {
  if (!c || (!c.ay && !c.ay0)) return 0;
  var f = "undefined" != typeof G && G && "undefined" != typeof Ep ? 1 + G.ac / Ep : 1;
  f = f < 0 ? 0 : f > 1 ? 1 : f;
  return c.ay0 + (c.ay - c.ay0) * f;
}
function FFp(c) {
  return c ? c.ap || 0 : 0;
}
/* ===== Darstellung ===== */
function FF3mat(F, lat, yaw, h) {
  var f = F.f,
    u = F.u,
    r = F.r,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  return new Float32Array([
    r[0] * c - f[0] * s,
    r[1] * c - f[1] * s,
    r[2] * c - f[2] * s,
    0,
    u[0],
    u[1],
    u[2],
    0,
    r[0] * s + f[0] * c,
    r[1] * s + f[1] * c,
    r[2] * s + f[2] * c,
    0,
    F.p[0] + r[0] * lat + u[0] * h,
    F.p[1] + r[1] * lat + u[1] * h,
    F.p[2] + r[2] * lat + u[2] * h,
    1,
  ]);
}
/* Spieler-Pose (Wrapper um ny): Globals cs, kw, Ew, Pl aus main */
function FF3n(n) {
  var h = G ? FFY.ay : 0;
  h && ((n.y += h), (n.oy += 0.35 * h));
  G && FFY.ap && (n.pit += FFY.ap);
  var F = G && FF3(cs);
  if (F) {
    var M = FF3mat(F, kw, (Pl < 0 ? Math.PI : 0) + Ew, h);
    ((n.M3 = M), (n.F3 = F), (n.x = M[12]), (n.y = M[13]), (n.z = M[14]));
    ((n.yaw = Math.atan2(M[8], M[10])), (n.pit = Math.asin(Math.max(-1, Math.min(1, M[9])))), (n.rol = Math.atan2(M[1], M[5])));
  }
  return n;
}
/* KI + Verkehr (Wrapper um nE): e.q = [x,y,z,yaw,s,lat] */
function FF3cars(L) {
  for (var i = 0; i < L.length; i++) {
    var e = L[i],
      c = e.car,
      q = e.q,
      F,
      S,
      h,
      d;
    if (!q || !G || "t" == (e.id + "")[0]) continue;
    if (!(S = FFat(q[4]))) {
      c && (h = FFa(c)) > 0.02 && ((q[1] += h), (e.pit = (e.pit || 0) + FFp(c)), (e.ff = 1)); /* Flug über das Hügelende hinaus */
      continue;
    }
    d = q[3] - P(q[4])[3];
    if (Math.abs(Math.sin(d)) > 0.6) continue;
    if ("hill" == S.k) {
      if (c) ((h = FFa(c)), (e.pit = (e.pit || 0) + FFp(c)));
      else if ((h = FFg(q[4], q[5]))) e.pit = (e.pit || 0) + Math.atan(((FFhh(S, q[4] + 0.7) - FFhh(S, q[4] - 0.7)) / 1.4) * (Math.cos(d) < 0 ? -1 : 1));
      h > 0.02 && ((q[1] += h), (e.ff = 1));
    } else if ((F = FF3(q[4]))) {
      ((e.M = FF3mat(F, q[5], d, c ? FFa(c) : 0)), (e.ff = 1), (q[0] = e.M[12]), (q[1] = e.M[13]), (q[2] = e.M[14]));
    }
  }
  return L;
}
/* Rahmen für beliebiges s: im Stunt der 3D-Rahmen, sonst die flache Fahrbahn */
function FFfr(s) {
  s = lt(s);
  var F = s < 1e6 ? FF3(s) : null;
  if (F) return F;
  var q = P(s),
    g = (P(s + 1.4)[1] - P(s - 1.4)[1]) / 2.8,
    n = Math.hypot(1, g),
    sh = Math.sin(q[3]),
    ch = Math.cos(q[3]);
  return { p: [q[0], q[1], q[2]], f: [sh / n, g / n, ch / n], r: [ch, 0, -sh], u: [(-g * sh) / n, 1 / n, (-g * ch) / n], k: 1, w: 0 };
}
/* Kamera (Wrapper um rk): im 3D-Rahmen fährt die Verfolgerkamera auf der Bahn hinter dem Auto her (eigener Rahmen
   D Meter Bahnlänge zurück) – so bleibt sie im Looping innen über dem Deck. In enger Krümmung rückt sie stufenlos
   näher (Bahn-Oben von Kamera und Auto höchstens rund 50° auseinander) und tiefer, sonst wandert das Auto aus dem Bild.
   Blickziel ist das Auto mit 1,2 m Vorhalt (in gekrümmter Bahn mehr). An den Rändern des Stunts eingeblendet. */
function FF3eye(D, g) {
  /* D Meter Bahnlänge hinter dem Auto: in kleinen s-Schritten zurück, Weg an den echten Punkten gemessen
     (die Streckung k springt am Übergang Einlauf/Schleife – mit k gerechnet würde die Kamera dort hüpfen) */
  for (var sc = cs, F = FFfr(cs), A, acc = 0, d, h, i = 0; i < 70 && acc < D; i++) {
    h = g * Math.min(0.3, 0.5 / F.k);
    A = FFfr(sc - h);
    d = Math.hypot(A.p[0] - F.p[0], A.p[1] - F.p[1], A.p[2] - F.p[2]) || 1e-6;
    if (acc + d > D) return FFfr(sc - (h * (D - acc)) / d);
    ((acc += d), (sc -= h), (F = A));
  }
  return F;
}
function FF3cam(c, dt) {
  var n = c && c.c,
    F = n && n.F3;
  if (!F) return c;
  var g = "undefined" != typeof Pl && Pl < 0 ? -1 : 1,
    m = "undefined" != typeof yu && yu ? yu.cam | 0 : 0,
    D = 4.3 * ([1, 1.922, 0.25, 1.3256, 2.7][m] || 1),
    H = 1.9 * ([1, 1.4505, 0.62, 1.1158, 1.9][m] || 1),
    w = F.w,
    st = cs,
    Fc = FF3eye(D, g),
    Ft = F,
    lo = 0.3 * D,
    md,
    i,
    e = [0, 0, 0],
    t = [0, 0, 0],
    U = [0, 0, 0],
    l,
    S = F.S,
    q,
    b,
    D0 = D,
    H0 = H,
    x,
    ok = function (A) {
      return A.u[0] * F.u[0] + A.u[1] * F.u[1] + A.u[2] * F.u[2] > 0.64;
    };
  if (!ok(Fc)) {
    for (i = 0; i < 6; i++) ((md = 0.5 * (lo + D)), ok(FF3eye(md, g)) ? (lo = md) : (D = md));
    Fc = FF3eye(lo, g);
    H *= 0.45 + (0.55 * lo) / (4.3 * ([1, 1.922, 0.25, 1.3256, 2.7][m] || 1));
  }
  /* Krümmt sich die Bahn zum Deck hin (Korkenzieher: Radius rund 20 m), läge die Kamera weit über der Deckebene des
     Autos und sähe steil aufs Dach; die ansteigende Bahn voraus fiele oben aus dem Bild. Deshalb absenken, bis die
     Erhebung über dem Auto der auf ebener Straße entspricht (nie tiefer als 1,1 m über dem eigenen Deck), und den
     Blick mit der Krümmung weiter voraus richten (1,2 m auf der Ebene, bis 2,7 m). Alles stetig, kein Sprung.
     Kennzahlen dazu: node tools/camprobe.mjs cork 1 */
  for (x = 0, b = 0, l = 0, i = 0; i < 3; i++) ((q = Fc.p[i] + Fc.u[i] * H - F.p[i]), (x += q * F.u[i]), (b -= q * F.f[i]), (l += Fc.u[i] * F.u[i]));
  x -= (Math.max(1, b) * H0) / D0;
  b = x < 0 ? 0 : x > 1.5 ? 1 : x / 1.5;
  x > 0 && (H -= Math.min(H - Math.min(H, 1.1), x / Math.max(0.4, l)));
  for (l = 1.2 + 1.5 * b * b * (3 - 2 * b), x = 0; x < l - 1e-6; ) ((q = Math.min(0.4, l - x)), (st += (g * q) / Ft.k), (Ft = FFfr(st)), (x += q));
  for (i = 0; i < 3; i++) {
    e[i] = Fc.p[i] + Fc.r[i] * kw * 0.6 + Fc.u[i] * H;
    t[i] = Ft.p[i] + Ft.r[i] * kw + Ft.u[i] * 0.9;
    c.eye[i] += (e[i] - c.eye[i]) * w;
    c.tg[i] += (t[i] - c.tg[i]) * w;
    U[i] = c.up[i] + (0.5 * (Fc.u[i] + F.u[i]) - c.up[i]) * w;
  }
  /* Looping: Stunt-Kamera. Am engen Scheitel passt keine Verfolgerkamera hinter das Auto, deshalb zeigt in der
     Schleife eine feste Kamera von der Seite zu (rund 39 m Abstand, Welt-Oben). Sie schwenkt mit und fährt heran:
     - beim Schnitt weit: das ganze Looping ist im Bild, man versteht sofort, was kommt. Der Bildwinkel richtet sich
       dafür nach dem Seitenverhältnis (16:9 rund 1,33 rad waagrecht, Handy 19,5:9 1,45, 4:3 1,06); der Blick wandert
       nur zu 8 % mit: das Bild ist fast auf die Looping-Mitte gerichtet, das Auto steht unten im Bild, und über dem
       Scheitel bleibt so viel Himmel wie unter den Fundamenten Wiese (gemessen am Bauwerk samt Deckbreite und
       0,8 m Kastenträger, nicht an der Mittellinie – die liegt am Scheitel 20 Bildzeilen tiefer).
     - bis 135° stufenlos eng (0,76 rad, Blick zu 75 % beim Auto: es ist dann rund 13 % der Bildbreite lang) und
       bleibt eng bis zum Ausstieg.
     Fotos dazu: nur eng zeigte der Einstieg bloß den Fuß mit Stützen vor dem Auto (4/10), nur weit war das Auto
     im Anstieg 6 % der Bildbreite klein. Der Zoom hängt am Fortschritt in Fahrtrichtung (auch rückwärts gefahrene
     Rennen). Das Auto bleibt bei jedem Seitenverhältnis ganz im Bild (Test).
     Harter Schnitt hinein und heraus (Bw = Verlauf von TAA/Unschärfe löschen).
     Die Cockpit-/Stoßstangensicht (Modus 2) bleibt auf der Bahn. */
  if ("loop" == S.k && 2 != m) {
    b = ((cs - S.a) / S.l - S.e) / (1 - 2 * S.e);
    x = (360 * (g < 0 ? 1 - b : b) - 12) / 123;
    x = x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
    b = 360 * Math.min(b, 1 - b) > 12 ? 1 : 0;
    b != FFY.tv && ((FFY.tv = b), "undefined" != typeof Bw && (Bw = 1));
    if (b) {
      q = P(S.a + S.l / 2);
      l = (S.cs || -1) * (S.A + S.N + 33);
      e = [q[0] + Math.cos(q[3]) * l, 0, q[2] - Math.sin(q[3]) * l];
      e[1] = Math.max(q[1] + 0.9 * S.R, we(e[0], e[2]) + 3);
      t = [q[0], q[1] + S.R, q[2]];
      for (i = 0; i < 3; i++) ((c.eye[i] = e[i]), (c.tg[i] = t[i] + (0.08 + 0.67 * x) * (F.p[i] + F.u[i] * 0.7 - t[i])), (U[i] = 1 == i ? 1 : 0));
      l = 2 * Math.atan(0.44 * ("undefined" != typeof Bf && Bf && Bf.height ? Bf.width / Bf.height : 1.78));
      l = l < 1 ? 1 : l > 1.45 ? 1.45 : l;
      c.fov = l + (0.76 - l) * x;
    }
  }
  l = Math.hypot(U[0], U[1], U[2]);
  if (l < 0.05) ((U = F.u.slice()), (l = 1));
  ((U[0] /= l), (U[1] /= l), (U[2] /= l));
  var d = [c.tg[0] - c.eye[0], c.tg[1] - c.eye[1], c.tg[2] - c.eye[2]],
    r = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]];
  l = Math.hypot(r[0], r[1], r[2]) || 1;
  ((c.up = U), (c.right = [r[0] / l, r[1] / l, r[2] / l]));
  return c;
}
function FF3g(s, lat, i) {
  var F = s < 1e6 ? FF3(s) : null;
  return F ? FF3mat(F, lat, i[3] - P(s)[3], 0) : null;
}
/* ===== Geometrie (Welt-Worker): Deck, Aufkantung, Unterseite, Träger, Stützen ===== */
var FFX = {
  cA: [0.25, 0.245, 0.235] /* Asphalt, warm-grau wie die trockene Fahrbahn */,
  cC: [0.4, 0.4, 0.38] /* Beton */,
  cJ: [0.17, 0.165, 0.16] /* Fugen, Anschluss */,
  cW: [0.7, 0.7, 0.66],
  cYl: [0.64, 0.52, 0.13],
  cR: [0.5, 0.13, 0.1],
  cS: [0.33, 0.35, 0.37] /* Stahl */,
  cO: [0.29, 0.16, 0.115] /* Träger: dunkles Rostbraun (heller wirkt es in der Sonne feuerwehrrot) */,
  cK: [0.08, 0.08, 0.085],
  cG: [0.6, 0.47, 0.12] /* Ringe am Korkenzieher: Signalgelb, hebt sich vom rostroten Träger ab */,
  cU: [0.29, 0.3, 0.31] /* Unterseite Kastenträger */,
  pt: function (F, a, o) {
    return [F.p[0] + F.r[0] * a + F.u[0] * o, F.p[1] + F.r[1] * a + F.u[1] * o, F.p[2] + F.r[2] * a + F.u[2] * o];
  },
  q: function (B, a, b, c, d, n0, n1, col, mat) {
    B.quad(
      B.v(a[0], a[1], a[2], n0[0], n0[1], n0[2], col[0], col[1], col[2], mat, 0, 0),
      B.v(b[0], b[1], b[2], n0[0], n0[1], n0[2], col[0], col[1], col[2], mat, 0, 0),
      B.v(c[0], c[1], c[2], n1[0], n1[1], n1[2], col[0], col[1], col[2], mat, 0, 0),
      B.v(d[0], d[1], d[2], n1[0], n1[1], n1[2], col[0], col[1], col[2], mat, 0, 0),
    );
  },
  tube: function (B, a, b, r, col, mat) {
    Ar(B, a[0], a[1], a[2], r, b[0], b[1], b[2], r, 6, col, col, mat);
  },
  leg: function (B, a, r, col, mat) {
    var y = we(a[0], a[2]) - 0.3;
    a[1] > y + 0.5 && FFX.tube(B, a, [a[0], y, a[2]], r, col, mat || 0);
  },
  /* Stütze mit Betonfundament */
  foot: function (B, a, r) {
    var y = we(a[0], a[2]);
    if (a[1] < y + 0.6 || a[1] > y + 6.5) return; /* nur niedrige Stützen; höher trägt der Kastenträger bzw. die Stützböcke */
    Ar(B, a[0], a[1], a[2], 0.8 * r, a[0], y + 0.3, a[2], r, 8, FFX.cO, FFX.cO, 0);
    box(B, -0.9, -0.5, -0.9, 0.9, 0.45, 0.9, FFX.cC, 11, 0, a[0], y, a[2]);
  },
  sc: function (v, k) {
    return [v[0] * k, v[1] * k, v[2] * k];
  },
  chunk: function (B, c, s0, s1) {
    for (var i = 0; i < FFS.length; i++) FFS[i].a >= s0 && FFS[i].a < s1 && FFX.build(B, FFS[i]);
  },
  build: function (B, S) {
    var X = FFX,
      hill = "hill" == S.k,
      Hk = hill ? 0.42 : 0.22,
      Bk = hill ? 0.45 : 0.3 /* Breite der Aufkantung */,
      n = Math.round(hill ? S.l : "loop" == S.k ? 112 : 84),
      T = hill ? 0 : 0.8 /* Kastenträger */,
      top = X.cA /* Fahrbelag wie die Straße; Beton (Mat 11) überstrahlt in der Sonne fast weiß */,
      dk = function (A, C, a, c, d) {
        for (var j = 0; j < a.length; j++) X.q(B, X.pt(A, a[j][0], 0), X.pt(A, a[j][1], 0), X.pt(C, c[j][1], 0), X.pt(C, c[j][0], 0), A.u, C.u, d && a[j][2] === top ? X.cJ : a[j][2], 0);
      },

      st = function (W) {
        var Wi = W - Bk; /* Innenkante der Aufkantung */
        return [
          [-Wi, -Wi + 0.3, top],
          [-Wi + 0.3, -Wi + 0.44, X.cW],
          [-Wi + 0.44, -0.24, top],
          [-0.24, -0.1, X.cYl],
          [-0.1, 0.1, top],
          [0.1, 0.24, X.cYl],
          [0.24, Wi - 0.44, top],
          [Wi - 0.44, Wi - 0.3, X.cW],
          [Wi - 0.3, Wi, top],
        ];
      },
      i,
      j,
      F0,
      F1,
      s0,
      s1,
      W0,
      W1,
      Wi0,
      Wi1,
      a0,
      a1,
      col,
      nu0,
      nu1,
      a,
      b,
      e,
      r0,
      r1,
      k0,
      k1;
    for (i = 0; i < n; i++) {
      ((s0 = S.a + (S.l * i) / n), (s1 = S.a + (S.l * (i + 1)) / n));
      ((F0 = FFd(S, s0)), (F1 = FFd(S, s1)));
      ((W0 = FFwd(S, s0)), (W1 = FFwd(S, s1)), (Wi0 = W0 - Bk), (Wi1 = W1 - Bk), (a0 = st(W0)), (a1 = st(W1)));
      hill || dk(F0, F1, a0, a1, 0); /* Hügel: die Fahrbahn selbst ist angehoben (FFdy), hier nur Aufkantung und Wangen */
      /* Aufkantung beidseits: innen hoch, oben Warnfarbe in Blöcken */
      ((k0 = Hk * Math.min(1, (hill ? FFhh(S, s0) : 9) / 0.5)), (k1 = Hk * Math.min(1, (hill ? FFhh(S, s1) : 9) / 0.5)));
      col = ((i / (n / (hill ? S.l / 2 : 44))) | 0) & 1 ? (hill ? X.cK : X.cR) : hill ? X.cYl : X.cW;
      for (j = -1; j <= 1; j += 2) {
        ((r0 = X.sc(F0.r, -j)), (r1 = X.sc(F1.r, -j)));
        X.q(B, X.pt(F0, j * Wi0, hill ? -0.4 : 0), X.pt(F0, j * Wi0, k0), X.pt(F1, j * Wi1, k1), X.pt(F1, j * Wi1, hill ? -0.4 : 0), r0, r1, hill ? X.cC : X.cS, hill ? 11 : 0);
        X.q(B, X.pt(F0, j * Wi0, k0), X.pt(F0, j * W0, k0), X.pt(F1, j * W1, k1), X.pt(F1, j * Wi1, k1), F0.u, F1.u, col, 0);
      }
      if (hill) {
        /* Betonwangen bis unter die Fahrbahn */
        for (j = -1; j <= 1; j += 2) {
          var g0 = at(s0, j * W0),
            g1 = at(s1, j * W1),
            nn = [j * F0.r[0], 0, j * F0.r[2]];
          X.q(B, X.pt(F0, j * W0, k0), [g0[0], g0[1] - 0.4, g0[2]], [g1[0], g1[1] - 0.4, g1[2]], X.pt(F1, j * W1, k1), nn, nn, X.cC, 11);
        }
        continue;
      }
      /* Kastenträger: Seitenflächen immer; Unterseite, Rückgrat, Rippen und Stützen nur, wo das Deck über der Fahrbahn liegt */
      ((nu0 = X.sc(F0.u, -1)), (nu1 = X.sc(F1.u, -1)));
      ((a = P(s0)[1] + 0.5), (b = P(s1)[1] + 0.5), (e = [0, 0, 0]));
      for (j = -1; j <= 1; j += 2) e[j + 1] = X.pt(F0, j * (W0 + 0.1), -T - 0.2)[1] > a && X.pt(F1, j * (W1 + 0.1), -T - 0.2)[1] > b ? 1 : 0;
      (e[0] || e[2]) && X.q(B, X.pt(F0, -W0, -T), X.pt(F0, W0, -T), X.pt(F1, W1, -T), X.pt(F1, -W1, -T), nu0, nu1, X.cU, 0);
      for (j = -1; j <= 1; j += 2) {
        X.q(B, X.pt(F0, j * W0, Hk), X.pt(F0, j * W0, -T), X.pt(F1, j * W1, -T), X.pt(F1, j * W1, Hk), X.sc(F0.r, j), X.sc(F1.r, j), X.cO, 0);
        e[j + 1] && e[1 - j] && 0 == i % 4 && X.tube(B, X.pt(F0, j * (W0 - 0.3), -T), X.pt(F0, 0, -T - 0.7), 0.12, X.cO, 0);
        e[j + 1] && 0 == i % 8 && F0.u[1] > 0.35 && X.foot(B, X.pt(F0, j * (W0 - 0.4), -T), 0.24);
      }
      e[0] && e[2] && Ar(B, (a = X.pt(F0, 0, -T - 0.7))[0], a[1], a[2], 0.4, (b = X.pt(F1, 0, -T - 0.7))[0], b[1], b[2], 0.4, 10, X.cO, X.cO, 0);
    }
    "loop" == S.k && X.portal(B, S, S.N);
    "cork" == S.k && X.arches(B, S, S.N);
  },
  /* Looping: selbsttragender Kastenträger-Ring (keine Türme – die lasen sich als Strommasten). Unten je Schenkel
     zwei Stützböcke an der Außenseite (V aus zwei Rohren auf Betonfundamenten), dazu kurze Querriegel zwischen
     den Innenkanten der Schenkel auf Höhe ihrer Kreuzung */
  portal: function (B, S, W) {
    var X = FFX,
      su = function (deg) {
        return S.a + S.l * (S.e + ((1 - 2 * S.e) * deg) / 360);
      },
      q = P(su(180)),
      sh = Math.sin(q[3]),
      ch = Math.cos(q[3]),
      i,
      j,
      k,
      F,
      e,
      g,
      f;
    for (i = 0; i < 4; i++) {
      F = FF3(su([40, 70, 290, 320][i]));
      j = i < 2 ? -1 : 1; /* aufsteigender Schenkel liegt bei -lat, absteigender bei +lat */
      e = X.pt(F, j * W, -0.4);
      g = 1.6 + 0.42 * (e[1] - q[1]);
      for (k = -1; k <= 1; k += 2) {
        f = [e[0] + j * ch * g + k * sh * 2.6, 0, e[2] - j * sh * g + k * ch * 2.6];
        f[1] = we(f[0], f[2]);
        if (e[1] < f[1] + 1) continue;
        Ar(B, f[0], f[1] + 0.3, f[2], 0.34, e[0], e[1], e[2], 0.24, 8, X.cO, X.cO, 0);
        box(B, -1, -0.6, -1, 1, 0.5, 1, X.cC, 11, 0, f[0], f[1], f[2]);
      }
    }
    for (i = 0; i < 2; i++) X.tube(B, X.pt(FF3(su([43, 49][i])), W, -0.45), X.pt(FF3(su([317, 311][i])), -W, -0.45), 0.2, X.cO, 0);
  },
  /* Korkenzieher: drei kräftige Stahlringe um die Rollachse (unten offen, auf Fundamenten), kurze Konsolen
     von den Deckrändern zum Ring – das Band hängt sichtbar in den Ringen */
  arches: function (B, S, W) {
    var X = FFX,
      us = [0.38, 0.5, 0.62] /* dort liegt das Deck im Ringbogen, beide Konsolen treffen den Ring */,
      i,
      j,
      s,
      q,
      sh,
      ch,
      cy,
      Rr = Math.hypot(W + 1, S.H + 1.7),
      a0 = -0.62,
      a1,
      p0,
      p1,
      F,
      e,
      d,
      g,
      y;
    for (i = 0; i < us.length; i++) {
      ((s = S.a + S.l * us[i]), (q = P(s)), (sh = Math.sin(q[3])), (ch = Math.cos(q[3])));
      g = Math.sin(Math.PI * us[i]);
      cy = q[1] + S.H + S.U * g * g;
      p0 = null;
      for (j = 0; j <= 30; j++) {
        a1 = a0 + (j / 30) * (Math.PI - 2 * a0);
        p1 = [q[0] + ch * Rr * Math.cos(a1), cy + Rr * Math.sin(a1), q[2] - sh * Rr * Math.cos(a1)];
        p0 && Ar(B, p0[0], p0[1], p0[2], 0.36, p1[0], p1[1], p1[2], 0.36, 8, X.cG, X.cG, 0);
        p0 = p1;
      }
      for (j = -1; j <= 1; j += 2) {
        e = [q[0] + j * ch * Rr * Math.cos(a0), cy + Rr * Math.sin(a0), q[2] - j * sh * Rr * Math.cos(a0)];
        y = we(e[0], e[2]);
        e[1] > y + 0.4 && Ar(B, e[0], e[1], e[2], 0.36, e[0], y + 0.3, e[2], 0.44, 8, X.cG, X.cG, 0);
        box(B, -1.1, -0.6, -1.1, 1.1, 0.5, 1.1, X.cC, 11, 0, e[0], y, e[2]);
      }
      F = FF3(s);
      for (j = -1; j <= 1; j += 2) {
        e = X.pt(F, j * W, -0.4);
        d = [(e[0] - q[0]) * ch - (e[2] - q[2]) * sh, e[1] - cy];
        g = Math.hypot(d[0], d[1]) || 1;
        d[1] / g > Math.sin(a0) && X.tube(B, e, [q[0] + (ch * d[0] * Rr) / g, cy + (d[1] * Rr) / g, q[2] - (sh * d[0] * Rr) / g], 0.2, X.cG, 0);
      }
    }
  },
};

/* ===== Korrekturen aus notes/A6_race_sim.md (K4–K7), geprüft mit tests/node_race.cjs ===== */
/* Bahnmeter statt s: im 3D-Rahmen ist 1 m s bis zu k m Bahn. FFx(s) = zusätzliche Bahnmeter bis s (stetig, monoton) */
var FFB = null;
function FFx(s) {
  if (!FFB) {
    FFB = [];
    for (var i = 0, S, n, j, h, F, acc, c; i < FFS.length; i++) {
      if ("hill" == (S = FFS[i]).k) continue;
      ((n = Math.ceil(S.l / 0.1)), (h = S.l / n), (c = new Float64Array(n + 1)), (acc = 0));
      for (j = 0; j < n; j++) ((F = FF3(S.a + (j + 0.5) * h)), (acc += h * (F ? F.k : 1)), (c[j + 1] = acc));
      FFB.push({ a: S.a, l: S.l, n: n, h: h, c: c, x: acc - S.l });
    }
  }
  for (var x = 0, k = 0, B, u, m; k < FFB.length; k++) {
    B = FFB[k];
    if (s >= B.a + B.l) x += B.x;
    else if (s > B.a) ((u = (s - B.a) / B.h), (m = Math.min(B.n - 1, u | 0)), (x += B.c[m] + (B.c[m + 1] - B.c[m]) * (u - m) - (s - B.a)));
  }
  return x;
}
/* Abstand a-b wie Bh, aber in Bahnmetern (nur Hauptstrecke, nicht über die Ziellinie hinweg) */
function FFbh(a, b) {
  var d = Bh(a, b);
  return a < 1e6 && b < 1e6 && Math.abs(a - b) < 1e3 ? d + FFx(a) - FFx(b) : d;
}
/* liegt eines der beiden Fahrzeuge in einem 3D-Rahmen? (dann rechnet die Kollision in s/lat statt mit at()-Lagen der flachen Strecke) */
function FFin(t, r) {
  var a = Ih(t),
    b = r.T ? r.s : Ih(r);
  return (a < 1e6 && !!FF3(a)) || (b < 1e6 && !!FF3(b));
}
/* Höhe über der Fahrbahn für den Kollisions-Höhentest: Verkehr fährt auf dem Hügel (so zeigt ihn FF3cars) */
function FFhy(c) {
  return c.T ? (c.X ? 0 : FFg(c.s, c.lat)) : c.ay || 0;
}
/* Deckkante als Wand für den Spieler: im Looping/Korkenzieher die Fahrbahngrenzen aus gW (Ev, zv) auf das Deck klemmen */
function FFlim(b, s, hx) {
  var S = s < 1e6 ? FFat(s) : null,
    m;
  if (!S || !S.N) return b;
  m = FFwd(S, s) - 0.05 - (hx || 0);
  b[0] < -m && (b[0] = -m);
  b[1] > m && (b[1] = m);
  return b;
}
/* Fahrbahn-Halbbreite für die KI-Linie: im Looping/Korkenzieher und 70 m davor/danach höchstens das Deck (Trichter wie FFfun) */
function FFpt(s) {
  var w = pt(s);
  for (var i = 0, S, x; i < FFS.length; i++)
    if ((S = FFS[i]).N && s > S.a - 70 && s < S.a + S.l + 70) {
      x = Math.max(S.a + S.e * S.l - s, s - (S.a + S.l - S.e * S.l), 0) / (70 + S.e * S.l);
      x = x > 1 ? 1 : x;
      return Math.min(w, S.N + (S.W - S.N) * x * x * (3 - 2 * x) - 0.6);
    }
  return w;
}
/* Verkehr fährt nicht durch Looping/Korkenzieher: wie vor einer gesperrten Strecke bremsen und unsichtbar hinter den
   Abschnitt umsetzen (t.off=2, t.rs; Wiedereinsetzen übernimmt das Original). l = Wunschtempo, -1 = umgesetzt. */
function FFtq(t, l) {
  for (var i = 0, S, a, b, o, inn; i < FFS.length; i++) {
    if (!(S = FFS[i]).N) continue;
    ((a = S.a - 30), (b = S.a + S.l + 30), (inn = t.s >= a && t.s <= b));
    o = inn ? 0 : t.dir > 0 ? a - t.s : t.s - b;
    if (o < 0 || o > 120) continue;
    if ((o < 40 || t.v < 1) && !Kv(t)) return ((t.off = 2), (t.rs = lt(t.dir > 0 ? b + 10 : a - 10)), -1);
    return $v(o, l);
  }
  return l;
}

/* ===== A5 Räumzonen: an Looping und Korkenzieher nichts aufstellen ==============================
   FFclr(s, lat, m) → true = hier nichts setzen. Zonen = alle FFS-Einträge mit k "loop" oder "cork"
   (Sprunghügel nicht): s in [a-m, a+l+m] und lat in [-c0, c1] (Standard je 30). Das Looping räumt weiter:
   auf der Seite der Stunt-Kamera (+lat) bis 48 m, im Bildhintergrund (-lat, Seeseite) bis 75 m, längs 22 m.
   m = cm (Standard 12) für Bäume, Büsche, Gras, Felsen,
   Gebäude und Deko; m = 62 für Strommasten. Ein Leitungsfeld fällt weg, sobald einer seiner Masten fällt.
   Aufrufe nur beim Chunk-Bau (Qn, Job "chunk") und im Job "glows" (Wa). Beides läuft erst nach dem
   ganzen ws-Skript, FFS ist dann initialisiert (beim Laden läuft keine Platzierung, in Node geprüft). */
function FFclr(s, lat, m) {
  for (var i = 0, S, k; i < FFS.length; i++)
    if (("loop" == (S = FFS[i]).k || "cork" == S.k) && ((k = null == m ? S.cm || 12 : m), s >= S.a - k && s <= S.a + S.l + k) && lat >= -(S.c0 || 30) && lat <= (S.c1 || 30)) return true;
  return false;
}
/* Ja-Einträge (Hütten, Türme, Mauern, Deko, Felsen, Schilder, km-Pfosten …) räumen.
   Leitpfosten (reflector) und Leitplanken-Enden (railEnd) bleiben stehen. */
function FFclrJ(R) {
  if (FFhz(R[0]) && Math.abs(R[1]) < pt(R[0]) + 1.7) return true; /* Sprunghügel: nichts im angehobenen Bankett */
  return FFclr(R[0], R[1]) && !/^(reflector|railEnd)$/.test(R[2]);
}
/* Variante für Weltkoordinaten (tree, Vr, Gr, Hr kennen nur x,z). Rechnet wie nearest(x,z) des Originals
   (nächster 2-m-Stützpunkt, dann Projektion auf dessen Tangente: s += d·(sin h, cos h), lat = d·(cos h, -sin h)),
   sucht aber nur unter den Stützpunkten der Zone (a-14 … a+l+14) statt über die ganze Runde.
   Vorfilter: Rechteck um die Zone (|lat| <= 32). Beides wird beim ersten Aufruf einmal berechnet. */
var FFclrZ = null;
function FFclrXZ(x, z) {
  var Z = FFclrZ, i, j, s, p, q, b, S, d, e, n;
  if (!Z) {
    Z = FFclrZ = [];
    for (i = 0; i < FFS.length; i++)
      if ("loop" == (S = FFS[i]).k || "cork" == S.k) {
        b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, p: [] };
        for (s = S.a - (S.cm || 12) - 2; s <= S.a + S.l + (S.cm || 12) + 2; s += 2) {
          q = P(s);
          b.p.push([q[0], q[2], Math.sin(q[3]), Math.cos(q[3]), s]);
          for (j = 0; j < 2; j++)
            ((p = at(s, j ? (S.c1 || 30) + 2 : -(S.c0 || 30) - 2)), (b.x0 = Math.min(b.x0, p[0])), (b.x1 = Math.max(b.x1, p[0])), (b.z0 = Math.min(b.z0, p[2])), (b.z1 = Math.max(b.z1, p[2])));
        }
        Z.push(b);
      }
  }
  for (i = 0; i < Z.length; i++)
    if (x >= (b = Z[i]).x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) {
      for (j = 0, d = 1e18; j < b.p.length; j++) {
        e = x - b.p[j][0];
        n = z - b.p[j][1];
        e * e + n * n < d && ((d = e * e + n * n), (q = b.p[j]));
      }
      e = x - q[0];
      n = z - q[1];
      if (FFclr(q[4] + e * q[2] + n * q[3], e * q[3] - n * q[2])) return true;
    }
  return false;
}
/* Attrappen-Puffer: Geräumtes wird normal erzeugt (gleicher Zufallsstrom, gleiche Seiteneffekte, alle
   übrigen Objekte bleiben exakt, wo sie waren), landet aber hier statt im Chunk. Ein schon umgeleiteter
   Puffer bleibt unverändert (verschachtelte Aufrufe, z. B. Hr in tree, Vr in Vr). */
var FFclrD = {};
function FFclrB(b) {
  if (b.ffd) return b;
  var d = FFclrD[b.st] || (FFclrD[b.st] = new pr(b.st));
  return ((d.ffd = 1), (d.n = 0), (d.vc = 0), (d.ix.length = 0), d);
}
