/* s1_jobs.js – Probe S1: Zusatz-Jobs im ws-Text (läuft im Hauptthread UND in jedem F&F-Welt-Worker).
   build.mjs setzt diesen Text per Patch S1-W0 hinter das B5-Prelude (Marke „B5 Ende“) und hängt per S1-W1 den Dispatcher S1K
   vorne in Ko() ein (neben SBK aus B5). Alle Helfer sind Original-Globals des ws-Texts: pr, ve, Uo, ie, Le, ee, oe, clamp,
   dazu sbLandColor aus dem B5-Prelude. Kein schließendes Skript-Tag in diesem Text (Inline-Einbettung)!

   s1Land(G) – Gelände aus dem klassik-Höhenraster (Export gelaende.hoehe, 5 m) im F&F-Geländeformat (wie Se()/sbLand):
     G.near  = {nx, nz, x0, z0, d, h: Float32Array (fertige Höhen, unter ebenerdiger Fahrbahn schon abgesenkt),
                rd: Float32Array (Abstand zum Fahrbahnrand in m, 1e9 = weit weg)}
     G.waters = [{y, x0, z0, x1, z1}]  Wasserflächen (Rechtecke) mit eigenem Spiegel (Material 8 wie ze())
     G.fern  = {nx, nz, x0, z0, d, h}  Fernring (klassik: 80-m-Raster bis ±2800 m)
     G.skip  = [x0, z0, x1, z1]        Zellen des Fernrings ganz innerhalb dieses Rechtecks entfallen (dort liegt das Nahraster)
   Ergebnis: Le (= 8) gepackte Teile; 0..Le-2 = Nahraster in z-Bändern, Le-1 = Fernring. main GS() fügt sie zu bw.terrain.
   Unterschiede zu sbLand (B5): Dreiecksteilung wie klassik (Diagonale (i+1,j)–(i,j+1), gfx/world.js:137), damit das Gelände
   genau die Fläche hat, die in klassik unter der Fahrbahn liegt; Wasser je Rechteck mit eigenem Spiegel; keine Absenkung hier
   (macht build.mjs mit Prüfung gegen die Fahrbahn-Dreiecke). */
function s1Land(G) {
  var out = s1LandGrid(G.near, (G.parts || Le) - 1, G.waters || [], null);
  out.push(s1LandGrid(G.fern, 1, [], G.skip)[0]);
  return out;
}
function s1LandGrid(G, NP, WA, SK) {
  var nx = G.nx, nz = G.nz, d = G.d, x0 = G.x0, z0 = G.z0, Y = G.h, RD = G.rd, N = nx * nz, S = new Float32Array(16 * N), VG = new Float32Array(N),
    out = [], i, j, k, o, hx, hz, L, b, Bq, j0, j1, q, c0, mn, w, wl, rd, x, z, cx, cz;
  for (j = 0; j < nz; j++)
    for (i = 0; i < nx; i++) {
      k = j * nx + i;
      o = 16 * k;
      hx = Y[j * nx + (i > 0 ? i - 1 : i)] - Y[j * nx + (i < nx - 1 ? i + 1 : i)];
      hz = Y[(j > 0 ? j - 1 : j) * nx + i] - Y[(j < nz - 1 ? j + 1 : j) * nx + i];
      L = Math.sqrt(hx * hx + 4 * d * d + hz * hz);
      x = S[o] = x0 + d * i;
      S[o + 1] = Y[k];
      z = S[o + 2] = z0 + d * j;
      S[o + 3] = hx / L;
      S[o + 4] = (2 * d) / L;
      S[o + 5] = hz / L;
      rd = RD ? RD[k] : 1e9;
      for (wl = null, q = 0; q < WA.length; q++) (w = WA[q]), x >= w.x0 - d && x <= w.x1 + d && z >= w.z0 - d && z <= w.z1 + d && (wl = w.y);
      sbLandColor(x, Y[k], z, Math.sqrt(hx * hx + hz * hz) / (2 * d), rd, wl);
      S[o + 6] = oe[0];
      S[o + 7] = oe[1];
      S[o + 8] = oe[2];
      for (q = 0; q < 7; q++) S[o + 9 + q] = ee[q];
      /* uv.x wie ce() der Bankett-Streifen: > 3,5 -> Kies-Bankett im Objekt-Shader (Mat 18/19, uv.y > 1,5), wie sbLand */
      VG[k] = rd < 6 ? Math.max(0, 5.7 - Math.max(rd, 0)) : 0;
    }
  for (b = 0; b < NP; b++) {
    Bq = new pr(12);
    j0 = Math.floor(((nz - 1) * b) / NP);
    j1 = Math.floor(((nz - 1) * (b + 1)) / NP);
    ie = VG;
    for (j = j0; j < j1; j++)
      for (i = 0; i < nx - 1; i++) {
        k = j * nx + i;
        if (SK && x0 + d * i >= SK[0] && x0 + d * (i + 1) <= SK[2] && z0 + d * j >= SK[1] && z0 + d * (j + 1) <= SK[3]) continue;
        ve(Bq, S, k + 1, k, k + nx, k + nx + 1); // Reihenfolge wie das Original zyklisch, Diagonale (i+1,j)–(i,j+1) wie klassik
      }
    ie = null;
    for (q = 0; q < WA.length; q++)
      for (w = WA[q], j = j0; j < j1; j++)
        for (i = 0; i < nx - 1; i++) {
          k = j * nx + i;
          cx = x0 + d * (i + 0.5);
          cz = z0 + d * (j + 0.5);
          if (cx < w.x0 || cx > w.x1 || cz < w.z0 || cz > w.z1) continue;
          mn = Math.min(Y[k], Y[k + 1], Y[k + nx], Y[k + nx + 1]);
          if (mn >= w.y) continue;
          for (o = 0; o < 4; o++)
            (c0 = 0 == o ? k : 1 == o ? k + nx : 2 == o ? k + nx + 1 : k + 1),
              Bq.v(S[16 * c0], w.y, S[16 * c0 + 2], 0, 1, 0, clamp((7 - (Y[c0] - w.y)) / 16, 0, 1), 0, 0, 8, 0, 0);
          Bq.quad(Bq.vc - 4, Bq.vc - 3, Bq.vc - 2, Bq.vc - 1);
        }
    out.push(Uo(Bq, 1));
  }
  return out;
}
/* Dispatcher (Patch S1-W1, vorne in Ko neben SBK): Ergebnisse unter dem Original-Kind „land“ (x = Teil 0..Le-1).
   S3: mit a.gen (Welt-Nr. des Seitentreibers s3.js) x = Teil + 100·gen, damit späte Teile einer ersetzten Welt erkennbar sind
   (s3.js verwirft sie und gibt GS() den Teil 0..Le-1); ohne gen wie bisher. */
function S1K(t, a, n) {
  var r, i;
  if ("s1land" == t) for (r = s1Land(a), i = 0; i < r.length; i++) n("land", r[i], a.gen ? i + 100 * a.gen : i);
  else return 0;
  return 1;
}
