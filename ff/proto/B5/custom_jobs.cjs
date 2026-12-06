#!/usr/bin/env node
/* B5 – Eigene Welt-Jobs im ORIGINALFORMAT von Fast & Fable (Prototyp, nur Node/vm, kein Browser, keine GPU).
 *
 * Teil 1 (Prelude, läuft im ws-Kontext = Hauptthread UND jeder Welt-Worker):
 *   sbRoad(rows|{rows,tris|f,cols,brk})  -> wie te()  : pr(7)-Objekt {a:Float32Array(x,y,z,lat,s,hw,flag), n, st:7, ix, vc}
 *   sbLand(grid)                         -> wie Uo(Se(t),1) je Teil: Array[Le] gepackter Puffer {a:Uint8Array(32 B/Vertex), n, pk:32, ix}
 *   sbChunk({c,tile,s0,s1,tris,props,hg})-> wie Ko("chunk"): {stat, veg} = _o(Uo(pr12/pr11)) mit sl, lx, lq, qb, bc (+ sb {s0,s1,bb})
 *   dazu sbGlows(props) (wie Wa), SBK (Job-Dispatcher, Patch W1), SBJ (Job-Liste, Patch W3), SBN (need-Haken, Patch M1).
 * Teil 2 (Prüfstand): wendet die Patches aus PATCHES auf Kopien von ff/ref/*.min.js an (Original bleibt unverändert),
 *   lädt das gepatchte ws.min.js in einen vm-Kontext, startet den echten Worker-Main tf() mit einem postMessage-Fänger,
 *   schickt synthetische Daten als Jobs (ovaler Rundkurs 2004 m + Überführung, Hügelraster 241x241 à 5 m mit Teich,
 *   4 Kacheln mit 200 Bäumen + 20 Modellen + Bauwerks-Dreiecken) und vermisst die Nachrichten (Zahlen, Bereiche, MD5, Zeit).
 *   Danach Hauptthread-Seite: Upload-Funktionen aus dem GEPATCHTEN main.min.js (Os/Ps/qs/Fs/GS/YS/got/MS/IS/need …) mit
 *   Attrappen-gl im selben Kontext -> zeigt, dass rx() die Ergebnisse wie Original-Jobs annimmt (VAO-Layout, Zähler).
 *
 * Aufruf (vorher free -m prüfen):  nice -n 10 node --max-old-space-size=700 ff/proto/B5/custom_jobs.cjs [Optionen]
 *   --only road,land,chunk,glows,main   Teilprüfungen (Standard: alle)
 *   --write-patches                     schreibt ff/proto/B5/patches.json (Anker in ref/*.min.js geprüft, Syntax geprüft)
 *   --json <datei>                      Ergebnisse zusätzlich als JSON
 */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const FF = path.join(__dirname, '..', '..'), REF = path.join(FF, 'ref');
const ARGS = process.argv.slice(2);
const ONLY = ARGS.includes('--only') ? ARGS[ARGS.indexOf('--only') + 1].split(',') : ['road', 'land', 'chunk', 'glows', 'main'];
const JOUT = ARGS.includes('--json') ? ARGS[ARGS.indexOf('--json') + 1] : null;
const T00 = Date.now();

/* =====================================================================================================================
 * TEIL 1 – Prelude. Diese Funktionen werden per toString() in den ws-Text geschrieben (Patch W0) und laufen dort im
 * globalen ws-Namensraum: pr, wr, xa, Uo, kr, ve, h, p, v, vn, fbm, clamp, ee, oe, ie, Mr, Oa, we, Br, Or … sind die
 * Originalfunktionen/-variablen. In Node selbst werden sie NIE direkt aufgerufen.
 * ===================================================================================================================== */

/* Fahrbahn wie te(): Zeilen gleicher Spaltenzahl werden mit Quads verbunden (Wicklung wie te(), Os() dreht ohnehin nach +y).
   Eingabe A: Array von Zeilen, Zeile = Array von Spalten [x,y,z,lat,s,hw,flag]; null = neues Stück.
   Eingabe B: {f: Float32Array(Zeilen*cols*7), cols, brk:[Zeilenindex, an dem ein neues Stück beginnt …]}.
   Zusätzlich {tris:[[v0,v1,v2],…]} mit v = [x,y,z,lat,s,hw,flag] (Kreuzungsplatten, Flicken).
   Regeln für Os() (main.js:6766): alle Spalten einer Zeile haben dasselbe s; Nachbarzeilen haben verschiedenes s;
   getrennte Stücke liegen in getrennten s-Bereichen (Abstand > 20 m), sonst mischt die Zeilen-Gradientenschätzung. */
function sbRoad(R) {
  var B = new pr(7), rows = R && !R.length && !R.f ? R.rows || [] : R && R.f ? null : R || [], tris = (R && R.tris) || [], prev = null, w = 0, i, j, c, v, s0, nr, F, C, brk;
  if (R && R.f) {
    F = R.f; C = R.cols; nr = F.length / (7 * C); brk = {};
    for (i = 0; i < (R.brk || []).length; i++) brk[R.brk[i]] = 1;
    for (i = 0; i < nr; i++) {
      brk[i] && (prev = null);
      for (c = [], s0 = F[7 * C * i + 4], j = 0; j < C; j++) {
        v = 7 * (C * i + j);
        F[v + 4] !== s0 && w++;
        c.push(B.v(F[v], F[v + 1], F[v + 2], F[v + 3], F[v + 4], F[v + 5], F[v + 6]));
      }
      if (prev) for (j = 0; j + 1 < C; j++) B.quad(prev[j + 1], prev[j], c[j], c[j + 1]);
      prev = c;
    }
  } else
    for (i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!row || !row.length) { prev = null; continue; }
      for (c = [], j = 0; j < row.length; j++) {
        v = row[j];
        v[4] !== row[0][4] && w++;
        c.push(B.v(v[0], v[1], v[2], v[3], v[4], v[5], v[6] || 0));
      }
      if (prev && prev.length == c.length) for (j = 0; j + 1 < c.length; j++) B.quad(prev[j + 1], prev[j], c[j], c[j + 1]);
      prev = c;
    }
  for (i = 0; i < tris.length; i++) {
    for (j = 0; j < 3; j++) (v = tris[i][j]), B.v(v[0], v[1], v[2], v[3], v[4], v[5], v[6] || 0);
    B.ix.push(B.vc - 3, B.vc - 2, B.vc - 1);
  }
  B.sbw = { warnS: w };
  return B;
}

/* Gelände wie Se() Teile 4–7 (10-m-Raster), hier mit beliebigem Raster: Vertex = 16 Floats (pos, nrm, col, 7 Biom-Gewichte),
   Quads über die Original-Funktion ve() (Material = ne[argmax Gewichte], uv.x = ie[], uv.y = 2/3). Wasser wie ze() (Mat 8).
   grid: {nx,nz,x0,z0,d, h:Float32Array(nx*nz) Höhe, rd: Abstand zum Fahrbahnrand (m, <0 = unter der Fahrbahn),
          ry: Fahrbahnhöhe am nächsten Straßenpunkt, wl: Wasserspiegel|null, base:{y,mat,col,r}|null, hole: Uint8Array|null, parts}.
   Ergebnis: Array mit Le (=8) gepackten Teilen in z-Bändern -> main GS() fügt sie zu bw.terrain zusammen (YS: 40 Sichtteile). */
function sbLand(G) {
  var nx = G.nx, nz = G.nz, d = G.d || 5, x0 = G.x0, z0 = G.z0, H = G.h, RD = G.rd, RY = G.ry, wl = null == G.wl ? null : G.wl,
    NP = G.parts || Le, N = nx * nz, Y = new Float32Array(N), S = new Float32Array(16 * N), VG = new Float32Array(N), out = [],
    i, j, k, o, y, rd, hx, hz, L, b, Bq, j0, j1, q, c0, mn;
  for (k = 0; k < N; k++) {
    y = H[k];
    rd = RD ? RD[k] : 1e9;
    /* ebenerdige Fahrbahn (RY - Gelände < 1,2 m): Gelände unter und 2 m neben dem Rand absenken; Brücken/Rampen nicht */
    if (rd < 2 && RY && RY[k] - y < 1.2) y = Math.min(y, RY[k] - (rd < 0 ? 0.45 : 0.35));
    Y[k] = y;
  }
  for (j = 0; j < nz; j++)
    for (i = 0; i < nx; i++) {
      k = j * nx + i;
      o = 16 * k;
      hx = Y[j * nx + (i > 0 ? i - 1 : i)] - Y[j * nx + (i < nx - 1 ? i + 1 : i)];
      hz = Y[(j > 0 ? j - 1 : j) * nx + i] - Y[(j < nz - 1 ? j + 1 : j) * nx + i];
      L = Math.sqrt(hx * hx + 4 * d * d + hz * hz);
      S[o] = x0 + d * i;
      S[o + 1] = Y[k];
      S[o + 2] = z0 + d * j;
      S[o + 3] = hx / L;
      S[o + 4] = (2 * d) / L;
      S[o + 5] = hz / L;
      rd = RD ? RD[k] : 1e9;
      sbLandColor(S[o], Y[k], S[o + 2], Math.sqrt(hx * hx + hz * hz) / (2 * d), rd, wl);
      S[o + 6] = oe[0];
      S[o + 7] = oe[1];
      S[o + 8] = oe[2];
      for (q = 0; q < 7; q++) S[o + 9 + q] = ee[q];
      /* uv.x wie ce() der Bankett-Streifen: > 3,5 -> Kies-Bankett im Objekt-Shader (Mat 18/19, uv.y > 1,5) */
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
        (G.hole && G.hole[k]) || ve(Bq, S, k, k + nx, k + nx + 1, k + 1);
      }
    ie = null;
    if (null != wl)
      for (j = j0; j < j1; j++)
        for (i = 0; i < nx - 1; i++) {
          k = j * nx + i;
          mn = Math.min(Y[k], Y[k + 1], Y[k + nx], Y[k + nx + 1]);
          if (mn < wl) {
            for (q = 0; q < 4; q++)
              (c0 = 0 == q ? k : 1 == q ? k + nx : 2 == q ? k + nx + 1 : k + 1),
                Bq.v(S[16 * c0], wl, S[16 * c0 + 2], 0, 1, 0, clamp((7 - (Y[c0] - wl)) / 16, 0, 1), 0, 0, 8, 0, 0);
            Bq.quad(Bq.vc - 4, Bq.vc - 3, Bq.vc - 2, Bq.vc - 1);
          }
        }
    if (b == NP - 1 && G.base) {
      var bs = G.base, cx = x0 + (d * (nx - 1)) / 2, cz = z0 + (d * (nz - 1)) / 2, Rr = bs.r || 9e3, mt = null == bs.mat ? 8 : bs.mat, cr = bs.col || (8 == mt ? [1, 0, 0] : [0.1, 0.15, 0.07]);
      Bq.quad(
        Bq.v(cx - Rr, bs.y, cz - Rr, 0, 1, 0, cr[0], cr[1], cr[2], mt, 0, 0),
        Bq.v(cx - Rr, bs.y, cz + Rr, 0, 1, 0, cr[0], cr[1], cr[2], mt, 0, 0),
        Bq.v(cx + Rr, bs.y, cz + Rr, 0, 1, 0, cr[0], cr[1], cr[2], mt, 0, 0),
        Bq.v(cx + Rr, bs.y, cz - Rr, 0, 1, 0, cr[0], cr[1], cr[2], mt, 0, 0),
      );
    }
    out.push(Uo(Bq, 1));
  }
  return out;
}

/* Farbe + Biom-Gewichte je Vertex nach he() (ws.js:39308), ländlicher Zweig ohne kursgebundene Sonderfälle (s-Bereiche,
   Hafen, Ort): t,r,a = x,y,z; f = Hangneigung (tan); o = Abstand zum Fahrbahnrand; wl = Wasserspiegel. Schreibt oe[], ee[]. */
function sbLandColor(t, r, a, f, o, wl) {
  var c = fbm(0.03 * t, 0.03 * a), l = vn(0.21 * t, 0.21 * a), u = vn(0.9 * t + 3, 0.9 * a), hh = ee, dd, bb, i, x, w, y, kk, E = oe, A, R, Lb;
  hh[1] = 0.5 * p(0.6, 0.7, c) + p(0.75, 1.2, f) * 0.6;
  dd = p(0.5, 0.72, l);
  bb = 1.5 * (1 - p(1.3 - dd, 2.7 - 1.3 * dd, o));
  hh[2] = bb;
  hh[3] = 0;
  hh[4] = p(0.9, 1.4, f) * p(0.35, 0.6, l);
  hh[5] = 0;
  hh[6] = p(0.95, 1.4, f) * 0.7;
  for (dd = 0, i = 1; i < 7; i++) dd += hh[i];
  hh[0] = Math.max(0, 1 - dd);
  dd += hh[0];
  x = 0.1 + 0.05 * l;
  w = 0.15 + 0.06 * c;
  y = 0.07;
  kk = 0.82 + 0.26 * l + 0.12 * u;
  if (o < 30) {
    i = 1 - p(14, 30, o);
    A = i * p(0.52, 0.8, vn(0.55 * t + 41, 0.55 * a + 13)) * 0.4;
    R = i * p(0.55, 0.85, vn(0.23 * t + 7, 0.23 * a + 29)) * 0.4;
    x = v(x, 0.16, A) * (1 - R);
    w = v(w, 0.155, A) * (1 - 0.8 * R);
    y = v(y, 0.07, A) * (1 - R);
  }
  E[0] = (hh[0] * x + (0.31 * hh[1] + 0.33 * hh[2] + 0.38 * hh[4] + hh[6] * (0.5 + 0.06 * u)) * kk) / dd;
  E[1] = (hh[0] * w + (0.27 * hh[1] + 0.32 * hh[2] + 0.36 * hh[4] + hh[6] * (0.455 + 0.05 * u)) * kk) / dd;
  E[2] = (hh[0] * y + (0.21 * hh[1] + 0.29 * hh[2] + 0.33 * hh[4] + 0.37 * hh[6] * kk) * kk) / dd;
  if (null != wl && r - wl < 0.9) (Lb = p(0.9, -0.4, r - wl)), (E[0] = v(E[0], 0.17, Lb)), (E[1] = v(E[1], 0.18, Lb)), (E[2] = v(E[2], 0.17, Lb));
}

/* Räumlicher Chunk wie Ko("chunk") -> Qn(): Statik pr(12) + Vegetation pr(11), Slices, LOD, gepackt, qb, Baken bc.
   D: {c: Chunk-ID (Zahl >= SBW.C0), tile:[x0,z0,x1,z1], s0, s1 (für das s-Fenster win(), optional), seed,
       tris:[{mat, pos:[9k], nrm:[9k]|null (flach), uv:[6k]|null, col:[3]|[9k]}],
       props:[{model, x,y,z, yaw, scale, args, key, uv (= Atlas-Rechteck für Mat 7), col (= Farbmultiplikator)}] oder Baum {tree: Typ 0..38, x,y,z, scale, lod 0..2, hq},
       hg: {x0,z0,d,nx,nz,h} Höhenraster für Original-Helfer, die we(x,z) fragen (z. B. Ir, aa, Dr)} */
function sbChunk(D) {
  var B = new pr(12), V = new pr(11), T = D.tris || [], PP = D.props || [], tl = D.tile, rng = h(null != D.seed ? D.seed : 977 + 131 * (D.c | 0)),
    we0 = we, oa = Oa, i, j, q, m, n3, nn, cc, uu, kk, a0, b0, c0, ex, ey, ez, fx, fy, fz, nl;
  Mr = [];
  D.hg && (we = sbHg(D.hg));
  try {
    for (i = 0; i < T.length; i++) {
      q = T[i];
      n3 = q.pos.length / 9;
      for (j = 0; j < n3; j++) {
        if (!q.nrm) {
          a0 = 9 * j; ex = q.pos[a0 + 3] - q.pos[a0]; ey = q.pos[a0 + 4] - q.pos[a0 + 1]; ez = q.pos[a0 + 5] - q.pos[a0 + 2];
          fx = q.pos[a0 + 6] - q.pos[a0]; fy = q.pos[a0 + 7] - q.pos[a0 + 1]; fz = q.pos[a0 + 8] - q.pos[a0 + 2];
          nn = [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx];
          nl = Math.hypot(nn[0], nn[1], nn[2]) || 1;
          nn = [nn[0] / nl, nn[1] / nl, nn[2] / nl];
        }
        for (kk = 0; kk < 3; kk++) {
          b0 = 9 * j + 3 * kk;
          cc = q.col && q.col.length > 3 ? [q.col[b0], q.col[b0 + 1], q.col[b0 + 2]] : q.col || [0.5, 0.5, 0.5];
          uu = q.uv ? [q.uv[6 * j + 2 * kk], q.uv[6 * j + 2 * kk + 1]] : [0, 0];
          c0 = q.nrm ? [q.nrm[b0], q.nrm[b0 + 1], q.nrm[b0 + 2]] : nn;
          B.v(q.pos[b0], q.pos[b0 + 1], q.pos[b0 + 2], c0[0], c0[1], c0[2], cc[0], cc[1], cc[2], q.mat, uu[0], uu[1]);
        }
        B.ix.push(B.vc - 3, B.vc - 2, B.vc - 1);
      }
    }
    for (i = 0; i < PP.length; i++) {
      q = PP[i];
      if (null != q.tree) (Oa = null != q.hq ? q.hq : 1), sbTree(B, V, rng, q.x, q.y, q.z, q.tree, q.scale || 1, q.lod || 0), (Oa = oa);
      else if ((m = xa.apply(null, [q.model, q.key].concat(q.args || [])))) wr(B, m, q.x, q.y, q.z, q.yaw || 0, q.scale || 1, q.uv, q.col);
    }
  } finally {
    we = we0;
    Oa = oa;
  }
  sbSlice(B, tl);
  sbSlice(V, tl);
  var bc = Mr, st = sbQb(Uo(B, 1)), vg = sbQb(Uo(V, 1)), sb = { s0: null != D.s0 ? D.s0 : 0, s1: null != D.s1 ? D.s1 : 0, bb: [tl[0], tl[1], tl[2], tl[3]], c: D.c };
  Mr = 0;
  st.bc = bc;
  st.sb = sb;
  vg.sb = sb;
  return { stat: st, veg: vg };
}

/* Baum-Verteiler aus tree() (ws.js:33996) OHNE Ausschlusstests gegen die F&F-Strecke (lr/cr/Jr/Be), OHNE ra()
   (Ausweichen vor F&F-Nebenstraßen) und mit expliziter Höhe s statt we(x,z). Typen siehe Notiz §4. */
function sbTree(t, r, a, n, s, e, o, f, i) {
  var M, Q, w, pp, d, m, b, g, x, y, P, k;
  f = f || 1;
  i = i || 0;
  if (1 == o) Or(t, r, a, n, s, e, f, i);
  else if (0 == o || 2 == o || 6 == o) Br(t, r, a, n, s, e, o, f, i);
  else if (5 == o || 7 == o) jr(t, r, a, n, s, e, f, 7 == o, i);
  else if (3 == o || 8 == o)
    (M = GREEN[(a() * GREEN.length) | 0]),
      (Q = (0.7 + 0.9 * a()) * f),
      (w = a() < 0.3 ? 0.75 : 1),
      _r(r, a, n, s, e, Q, Q * (0.75 + 0.5 * a()), [M[0] * w, M[1] * w, M[2] * w], 8 == o ? qr[(a() * qr.length) | 0] : null, i);
  else if (9 == o) {
    /* Klammern nötig: ohne sie bindet das folgende else an das innere if (dangling else) -> Typen 4, 10–38 leer */
    for (pp = 0; pp < 4; pp++)
      if (((m = n + 0.8 * (a() - 0.5)), (b = e + 0.8 * (a() - 0.5)), (g = 0.8 + 0.6 * a()), Hr(r, a, m, s, b, g, 0.24, [0.22, 0.24, 0.13], 2), !i))
        for (d = 0; d < 2; d++)
          (x = 6.283 * h2(m + d, b)), (w = g * (0.3 + 0.25 * h2(b, m + d))), (y = Math.cos(x)), (P = Math.sin(x)), (k = 0.75 + 0.4 * h2(m, b + d)),
            Sr(r, m + y * w, s + 0.42 * g - 0.03, b + P * w, 0.2 * -P, 0, 0.2 * y, y * w, 0.42 * g, P * w, 0.4 * y, 0.9, 0.4 * P, 0.22 * k, 0.24 * k, 0.13 * k, 2, 0.5, 1);
  } else
    16 == o
      ? Or(t, r, a, n, s, e, f, i, 1)
      : 12 == o
        ? (Br(new pr(12), new pr(11), a, n, s, e, 12, f, i), Dr(t, r, n, s, e, f, i))
        : o > 9 && o < 22
          ? Br(t, r, a, n, s, e, o, f, i)
          : o > 21
            ? aa(t, r, a, n, s, e, o, f, i)
            : Hr(r, a, n, s, e, (0.32 + 0.42 * a()) * f, 0.3 + 0.25 * a(), a() < 0.25 ? [0.3, 0.28, 0.16] : [0.13 + 0.07 * a(), 0.19 + 0.07 * a(), 0.085], 3);
}

/* Slices wie yr() (ws.js:32271), aber räumlich: 0..3 = Kachel-Viertel (x<mitte, z<mitte), 4 = große Modelle (wr-Marke
   mk.x = 1e9, Radius*Skala > 30 m), 5 = Sonderfälle (> 1,5e9). Danach LOD-Indexliste über das Original kr(). */
function sbSlice(t, T) {
  var s = t.st, c = t.a, mk = t.mk || [], M = t.ix, Q = M.length, P8 = new Uint8Array(Q / 3), d = [0, 0, 0, 0, 0, 0], m = new Uint32Array(Q), b = 0, e, i, o,
    cx = (T[0] + T[2]) / 2, cz = (T[1] + T[3]) / 2;
  function g(x, z) {
    return x >= 1e9 ? (x > 15e8 ? 5 : 4) : (x < cx ? 0 : 1) + (z < cz ? 0 : 2);
  }
  for (e = 0; e < Q;)
    for (b < mk.length && mk[b] <= e ? ((i = mk[b + 1]), (o = g(mk[b + 2], mk[b + 3])), (b += 4)) : ((i = e + 3), (o = g(c[M[e] * s], c[M[e] * s + 2]))), d[o] += i - e; e < i; e += 3) P8[e / 3] = o;
  for (t.sl = [d[0], d[0] + d[1], d[0] + d[1] + d[2], Q - d[4] - d[5], Q - d[5]], d = [0, t.sl[0], t.sl[1], t.sl[2], t.sl[3], t.sl[4]], e = 0; e < Q; e += 3)
    (i = d[P8[e / 3]]), (m[i] = M[e]), (m[i + 1] = M[e + 1]), (m[i + 2] = M[e + 2]), (d[P8[e / 3]] = i + 3);
  t.ix = m;
  kr(t);
  return t;
}

/* Slice-Schranken qb wie _o() (ws.js:43631), Richtung fest statt jo() (Streckentangente): bb, r (gedrehtes Rechteck),
   y-Bereich, q = 2x32 Höhenprofil in 24-m-Streifen quer zur Richtung (für den Licht-/Schatten-Frustumtest Fk). */
function sbQb(t, dir) {
  var a, n, e, o, f, i, s, c, l, u, hx, hz, Q, vv, pv, dv, mv, b, g, x, w, y = t.ix, P = t.sl, k = y ? y.length : 0, E = t.pk >> 2, A = 0, R = 0, L = [null, null, null, null, null, null];
  if (!P || !E || !k) return t;
  dir = dir || [1, 0];
  for (u = new Float32Array(t.a.buffer, t.a.byteOffset, t.n >> 2); A < k;) {
    for (; R < 5 && A >= P[R];) R++;
    for (
      a = R < 5 ? P[R] : k,
        e = (n = L[R] || (L[R] = { bb: [1e9, 1e9, -1e9, -1e9], t: [dir[0], dir[1]], r: [1e9, 1e9, -1e9, -1e9], y: [1e9, -1e9], q: new Float32Array(64).fill(-1e9) })).r,
        o = n.y, hx = n.t[0], hz = n.t[1], Q = n.q, n = n.bb;
      A < a;
      A++
    ) {
      if (((i = u[(f = y[A] * E)]), (s = u[f + 2]), (c = u[f + 1]) < o[0] && (o[0] = c), c > o[1] && (o[1] = c), (l = s * hx - i * hz), (f = Math.floor(l / 24)), A % 3 > 1))
        for (b = Math.min(f, vv, pv), g = Math.max(f, vv, pv), x = Math.max(c, dv, mv), w = -Math.min(c, dv, mv); b <= g; b++)
          x > Q[31 & b] && (Q[31 & b] = x), w > Q[32 + (31 & b)] && (Q[32 + (31 & b)] = w);
      (pv = vv), (mv = dv), (vv = f), (dv = c), (c = i * hx + s * hz),
        i < n[0] && (n[0] = i), i > n[2] && (n[2] = i), s < n[1] && (n[1] = s), s > n[3] && (n[3] = s),
        c < e[0] && (e[0] = c), c > e[2] && (e[2] = c), l < e[1] && (e[1] = l), l > e[3] && (e[3] = l);
    }
  }
  for (R = 0; R < 6; R++) if ((n = L[R])) for (n.y[0] -= 2, n.y[1] += 2, f = 0; f < 2; f++) ((e = f ? n.r : n.bb)[0] -= 2), (e[1] -= 2), (e[2] += 2), (e[3] += 2);
  t.qb = L;
  return t;
}

/* Bilineare Höhenabfrage für we(x,z) während sbChunk (Original-Helfer fragen die Bodenhöhe selbst ab). */
function sbHg(g) {
  return function (x, z) {
    var fi = (x - g.x0) / g.d, fj = (z - g.z0) / g.d, i0 = Math.max(0, Math.min(g.nx - 2, Math.floor(fi))), j0 = Math.max(0, Math.min(g.nz - 2, Math.floor(fj))),
      ax = Math.max(0, Math.min(1, fi - i0)), az = Math.max(0, Math.min(1, fj - j0)), H = g.h, k = j0 * g.nx + i0;
    return (H[k] * (1 - ax) + H[k + 1] * ax) * (1 - az) + (H[k + g.nx] * (1 - ax) + H[k + g.nx + 1] * ax) * az;
  };
}

/* Lichtpunkte wie Wa() (ws.js:35213): je Modell die Mat-3-Flächen (emissiv) zu Clustern (0,5 m) zusammenfassen;
   8 Werte je Licht [x,y,z, Größe, r,g,b, Stärke] -> Job "glows" (main rx: Ba, nur die erste Liste zählt). */
function sbGlows(L) {
  var o = [], i, j, q, m, cl, key, c, ch, sh, kk, x, y, z;
  for (L = L || [], i = 0; i < L.length; i++) {
    if (!(m = xa((q = L[i]).model))) continue;
    for (cl = {}, j = 0; j < m.mat.length; j++)
      if (3 == m.mat[j])
        (key = Math.round(m.pos[3 * j] / 0.5) + "_" + Math.round(m.pos[3 * j + 1] / 0.5)),
          (c = cl[key] || (cl[key] = [0, 0, 0, 0, 0, 0, 0])),
          (c[0] += m.pos[3 * j]), (c[1] += m.pos[3 * j + 1]), (c[2] += m.pos[3 * j + 2]),
          (c[3] += m.col[3 * j]), (c[4] += m.col[3 * j + 1]), (c[5] += m.col[3 * j + 2]), c[6]++;
    for (key in cl)
      (c = cl[key]), (ch = Math.cos(q.yaw || 0)), (sh = Math.sin(q.yaw || 0)), (kk = q.scale || 1),
        (x = (c[0] / c[6]) * kk), (y = (c[1] / c[6]) * kk), (z = (c[2] / c[6]) * kk),
        o.push(q.x + ch * x + sh * z, q.y + y - 0.12, q.z - sh * x + ch * z, 1.5, c[3] / c[6], c[4] / c[6], c[5] / c[6], 0.2);
  }
  return new Float64Array(o);
}

/* Job-Dispatcher (Patch W1, vorne in Ko): Ergebnisse unter den ORIGINAL-Kinds, x wie im Original. */
function SBK(t, a, n) {
  var r, i;
  if ("sbroad" == t) n("road", sbRoad(a));
  else if ("sbland" == t) for (r = sbLand(a), i = 0; i < r.length; i++) n("land", r[i], i);
  else if ("sbchunk" == t) (r = sbChunk(a)), n("stat", r.stat, a.c), n("veg", r.veg, a.c);
  else if ("sbglows" == t) n("glows", { a: sbGlows(a) });
  else return 0;
  return 1;
}

/* Job-Liste beim Start (Patch W3 um Vo(), läuft nur im Hauptthread über eS()). Ohne SBWD unverändert. */
function SBJ(L) {
  if ("object" != typeof SBWD || !SBWD) return L;
  var o = [], i, j, nl = 0;
  for (i = 0; i < L.length; i++)
    (j = L[i][0]),
      "road" == j
        ? o.push(["sbroad", SBWD.road])
        : "land" == j
          ? nl++ || o.push(["sbland", SBWD.land])
          : "glows" == j
            ? o.push(SBWD.glows ? ["sbglows", SBWD.glows] : L[i])
            : ("br" == j && SBWD.noBr) || ("far" == j && 0 === SBWD.far) || o.push(L[i]);
  return o;
}

/* need()-Haken (Patch M1, nur Hauptthread): räumliche Chunk-IDs mit Daten in SBWD.chunks -> Job "sbchunk". */
function SBN(c) {
  var D = "object" == typeof SBWD && SBWD && SBWD.chunks && SBWD.chunks[c];
  if (!D) return 0;
  iS[c] ||
    ((iS[c] = { req: 1 }),
    sS
      ? fz("sbchunk", D)
      : steps.push(function () {
          Ko("sbchunk", D, rx);
        }));
  return 1;
}

const PRE_FUNCS = [sbRoad, sbLand, sbLandColor, sbChunk, sbTree, sbSlice, sbQb, sbHg, sbGlows, SBK, SBJ, SBN];
const PRELUDE = '/*B5*/var SBWD,SBW={v:"B5",C0:1000};' + PRE_FUNCS.map((f) => f.toString().replace(/\n\s*/g, '\n')).join('\n') + '\n/*B5 Ende*/';

/* =====================================================================================================================
 * Patches (Anker = Text in ff/ref/*.min.js, je genau 1x). Ersatz enthält den Anker bzw. dessen Funktion.
 * ===================================================================================================================== */
const SBQ = '"object"==typeof SBWD&&SBWD';
const PATCHES = [
  { id: 'W0', file: 'ws', find: 'var t=function(){"use strict";', replace: PRELUDE + 'var t=function(){"use strict";', count: 1,
    zweck: 'Prelude vor dem ersten var: sbRoad/sbLand/sbChunk/sbGlows/sbTree/sbSlice/sbQb/SBK/SBJ/SBN global im Hauptthread und in jedem Welt-Worker (Worker = Blob aus dem Text von #ws, main.js:24811)' },
  { id: 'W1', file: 'ws', find: 'function Ko(t,a,n){var e,f;if("road"==t)n("road",te());', replace: 'function Ko(t,a,n){var e,f;if(SBK(t,a,n));else if("road"==t)n("road",te());', count: 1,
    zweck: 'Job-Dispatcher Ko: neue Jobs sbroad/sbland/sbchunk/sbglows; Ergebnisse unter den Original-Kinds road/land/stat+veg/glows, damit main rx() sie unverändert annimmt; Aufräumen des Modell-Caches ga am Ende von Ko läuft weiter' },
  { id: 'W2', file: 'ws', find: 'a.bc&&(e.bc=a.bc),', replace: 'a.bc&&(e.bc=a.bc),a.sb&&(e.sb=a.sb),', count: 1,
    zweck: 'Worker-Post (tf, a()): Zusatzfeld sb = {s0,s1,bb,c} des räumlichen Chunks mitschicken (sonst gehen nur k,a,n,x,sl,pk,g,R,qb,bc,lx,lq,ix durch)' },
  { id: 'W3', file: 'ws', find: 'function Vo(){', replace: 'function Vo(){return SBJ(Vo0())}function Vo0(){', count: 1,
    zweck: 'Start-Jobliste (main eS() ruft Vo im Hauptthread): mit SBWD road->sbroad, land x8->1x sbland (liefert Le Teile), glows->sbglows, optional br/far weglassen' },
  { id: 'M1', file: 'main', find: 'function need(t){', replace: 'function need(t){if("function"==typeof SBN&&SBN(t))return;', count: 1,
    zweck: 'Chunk-Anforderung need(c): räumliche Chunk-IDs (Schlüssel in SBWD.chunks, ab 1000) als Job sbchunk mit den Daten; iS[c] wie im Original, also got()/MS()/drop() unverändert' },
  { id: 'M2', file: 'main', find: '(a=t.J.o).s0=t.c*f,a.s1=Math.min(E,a.s0+f),a.sl=r.sl,a.bb=OE(t.c),', replace: '(a=t.J.o).s0=r.sb?r.sb.s0:t.c*f,a.s1=r.sb?r.sb.s1:Math.min(E,a.s0+f),a.sl=r.sl,a.bb=r.sb?r.sb.bb:OE(t.c),', count: 1,
    zweck: 'Upload MS(): s0/s1/bb des Chunk-Datensatzes aus der Nachricht (sb) statt aus der Chunk-Nummer (c*120) und der festen Tabelle BE (OE, main.js:19878) – Grundlage für Sicht-/Schattenlisten (Uk/jE, B4)' },
  { id: 'M3', file: 'main', find: 'float wide=smoothstep(5.,7.,hw)*step(700.,s)*step(s,${"number"==typeof E?(E-70).toFixed(1):"7910."})', replace: 'float wide=smoothstep(5.,7.,hw)*${' + SBQ + '?"1.":"step(700.,s)*step(s,"+("number"==typeof E?(E-70).toFixed(1):"7910.")+")"}', count: 1,
    zweck: 'Road-Shader qi (Template-String, beim Laden von main ausgewertet): weiße Randlinien + Leitlinien im Fremdmodus nicht mehr an das Fenster 700 <= s <= E-70 gebunden' },
  { id: 'M4', file: 'main', find: 'float xn=s-${"object"==typeof q?(q.bv+13.5).toFixed(1):"2221.5"};', replace: 'float xn=s-${' + SBQ + '?"1e6":"object"==typeof q?(q.bv+13.5).toFixed(1):"2221.5"};', count: 1,
    zweck: 'Road-Shader: Haltelinien der Fußgängerüberwege bei s = q.bv+13,5+310n (2221,5/2531,5/2841,5) im Fremdmodus aus' },
  { id: 'M5', file: 'main', find: 'Si=("object"==typeof O?O:[])', replace: 'Si=(' + SBQ + '?SBWD.O||[]:"object"==typeof O?O:[])', count: 1,
    zweck: 'Brücken-Dehnfugen (Liste [s, Abstand, Anzahl] aus ws-Global O) im Fremdmodus aus SBWD.O (nur wo flag > 0)' },
  { id: 'M6', file: 'main', find: 'zi=("object"==typeof W?W:[])', replace: 'zi=(' + SBQ + '?SBWD.W||[]:"object"==typeof W?W:[])', count: 1,
    zweck: 'Mittellinien-Zonen (ws-Global W: breite Doppellinie 0,55–0,70 m in 844–1016, 1638–2868, 6780–6962) im Fremdmodus aus SBWD.W' },
  { id: 'M7', file: 'main', find: 'if(s>8500.){float u=mod(s-9000.,1000.);', replace: 'if(s>"+(' + SBQ + '?"1e9":"8500.")+"){float u=mod(s-9000.,1000.);', count: 1,
    zweck: 'Road-Shader mouthz() (String Ei, doppelte Anführungszeichen): Tunnel-Bypass-Logik für s > 8500 im Fremdmodus aus (Fremd-s darf dann > 8500 sein)' },
  { id: 'M8', file: 'main', find: 'sl:G&&G.a>1e3?G.dir*(G.a-(G.dir>0?70:66)):0,rd:[SJ,SB],', replace: 'sl:' + SBQ + '&&null!=SBWD.sl?SBWD.sl:G&&G.a>1e3?G.dir*(G.a-(G.dir>0?70:66)):0,rd:' + SBQ + '&&SBWD.rd||[SJ,SB],', count: 1,
    zweck: 'Frame-Objekt: uSt (Startraster bei |sl|+68 ± 27 m) und uRd = [SJ,SB] (Kreuzungs-Zeichnung bei |s-SJ| < 17…19) im Fremdmodus aus SBWD (z. B. rd:[-1e5,-1e5])' },
  { id: 'M9', file: 'main', find: '!fl&&"undefined"!=typeof ot&&ot.length>3', replace: '!fl&&!(' + SBQ + '&&(fl=new Float32Array(16).fill(-1e5)))&&"undefined"!=typeof ot&&ot.length>3', count: 1,
    zweck: 'Uniform-Cache uMo (Einfädel-/Abbiegemarkierungen an ot[0..3], s-gebunden; render, main.js:8384): im Fremdmodus -1e5 statt Werten der Original-Strecke (ungesetzt = 0 würde bei s < ~25 m Geister-Markierungen am Rand erzeugen)' },
  { id: 'M10', file: 'main', find: '!il&&"undefined"!=typeof ot&&ot.length>5', replace: '!il&&!(' + SBQ + '&&(il=new Float32Array(8).fill(-1e5)))&&"undefined"!=typeof ot&&ot.length>5', count: 1,
    zweck: 'Uniform-Cache uMl (Ausfahrten ot[4], ot[5]; mouthz/Markierungen, main.js:8388): im Fremdmodus -1e5' },
  { id: 'M11', file: 'main', find: '!wi&&"undefined"!=typeof ot&&ot.length>5&&(', replace: '!wi&&!(' + SBQ + '&&(wi=new Float32Array(12).fill(-1e5),yi=new Float32Array(4),ki=new Float32Array(16).fill(-1e5)))&&"undefined"!=typeof ot&&ot.length>5&&(', count: 1,
    zweck: 'Uniform-Caches uMk/uMq/uMw (Tunnelmund mouthz, Bypass ab s 8500; Ai/Ti/Ri aus ot, main.js:8393): im Fremdmodus -1e5 bzw. 0' },
  { id: 'M12', file: 'main', find: 'sl||"undefined"==typeof an||(', replace: 'sl||(' + SBQ + '&&(sl=new Float32Array(27)))||"undefined"==typeof an||(', count: 1,
    zweck: 'Uniform-Cache uFt (9 Schmutzeinträge an Feldweg-Einfahrten bei s = q.fl+261,5+370n usw., main.js:8395): im Fremdmodus Nullen (ft.z = 0 -> übersprungen)' },
];

/* =====================================================================================================================
 * TEIL 2 – Prüfstand
 * ===================================================================================================================== */
const log = (...a) => console.log(...a);
const md5 = (u8) => crypto.createHash('md5').update(Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength)).digest('hex').slice(0, 12);
const R = { patches: [], jobs: {}, main: {} };

function applyPatches(file, src) {
  for (const P of PATCHES.filter((p) => p.file === file)) {
    const c = src.split(P.find).length - 1;
    if (c !== P.count) throw new Error(`${P.id}: Anker ${c}x statt ${P.count}x`);
    src = src.split(P.find).join(P.replace);
    const c2 = src.split(P.replace).length - 1;
    R.patches.push({ id: P.id, file, ankerTreffer: c, ersatzTreffer: c2 });
    if (c2 !== P.count) throw new Error(`${P.id}: Ersatz ${c2}x`);
  }
  return src;
}
const wsRef = fs.readFileSync(path.join(REF, 'ws.min.js'), 'utf8'), mainRef = fs.readFileSync(path.join(REF, 'main.min.js'), 'utf8');
const wsP = applyPatches('ws', wsRef), mainP = applyPatches('main', mainRef);
new vm.Script(wsP, { filename: 'ws.b5.min.js' });
new vm.Script(mainP, { filename: 'main.b5.min.js' });
log('Patches angewandt + Syntax ok:', R.patches.map((p) => p.id + '(' + p.ankerTreffer + '→' + p.ersatzTreffer + ')').join(' '), '| Prelude', PRELUDE.length, 'Zeichen');
if (ARGS.includes('--write-patches')) {
  // auch gegen den Stand nach der bestehenden Remix-Kette prüfen (falls build.mjs-Ausgabe vorhanden) – nur Info
  const out = PATCHES.map((p) => ({ id: p.id, file: p.file, find: p.find, replace: p.replace, count: p.count, zweck: p.zweck }));
  fs.writeFileSync(path.join(__dirname, 'patches.json'), JSON.stringify(out, null, 1) + '\n');
  log('patches.json geschrieben:', out.length, 'Einträge');
}

/* ---------- ws (gepatcht) laden, Worker-Main tf() starten ---------- */
const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int8Array, Int16Array, ArrayBuffer, DataView, Map, Set, Object, Array, JSON, String, Number, Boolean, Symbol, parseInt, parseFloat, isNaN, isFinite, Date, Error, TypeError, Proxy, Reflect, navigator: { userAgent: 'node' } });
let t0 = Date.now();
vm.runInContext(wsP, ctx, { filename: 'ws.b5.min.js' });
R.tWsLoad = Date.now() - t0;
const posted = [];
ctx.postMessage = (m) => posted.push(m);
vm.runInContext('tf()', ctx);
function job(j, a) {
  posted.length = 0;
  const t1 = Date.now();
  ctx.onmessage({ data: { j, a } });
  const ms = Date.now() - t1, msgs = posted.slice();
  const err = msgs.find((m) => m.k === 'err');
  if (err) throw new Error('Worker-Fehler: ' + err.x.slice(0, 400));
  return { ms, msgs: msgs.filter((m) => m.k !== 'done') };
}
log('ws gepatcht geladen in', R.tWsLoad, 'ms; tf() läuft (Yo=1, postMessage abgefangen)');

/* ---------- Nachrichten vermessen ---------- */
function half(hv) { const s = hv >> 15, e = (hv >> 10) & 31, f = hv & 1023; const v = e === 0 ? (f / 1024) * Math.pow(2, -14) : e === 31 ? NaN : (1 + f / 1024) * Math.pow(2, e - 15); return s ? -v : v; }
function packedStats(m) {
  const nv = m.n / m.pk, F = new Float32Array(m.a.buffer, m.a.byteOffset, m.n >> 2), U16 = new Uint16Array(m.a.buffer, m.a.byteOffset, m.n >> 1), U32 = new Uint32Array(m.a.buffer, m.a.byteOffset, m.n >> 2);
  const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], mats = {}, uv = [1e9, 1e9, -1e9, -1e9], col = [1e9, -1e9], nlr = [1e9, -1e9];
  let nbad = 0, maxIx = 0;
  for (let i = 0; i < nv; i++) {
    for (let c = 0; c < 3; c++) { const v = F[8 * i + c]; if (!isFinite(v)) nbad++; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
    const p = U32[8 * i + 3], nx = ((p << 22) >> 22) / 511, ny = ((p << 12) >> 22) / 511, nz = ((p << 2) >> 22) / 511, nl = Math.hypot(nx, ny, nz);
    if (nl < nlr[0]) nlr[0] = nl; if (nl > nlr[1]) nlr[1] = nl;
    const mt = Math.round(half(U16[16 * i + 11])); mats[mt] = (mats[mt] || 0) + 1;
    for (let c = 0; c < 3; c++) { const v = half(U16[16 * i + 8 + c]); if (v < col[0]) col[0] = v; if (v > col[1]) col[1] = v; }
    const u = F[8 * i + 6], w = F[8 * i + 7]; if (u < uv[0]) uv[0] = u; if (w < uv[1]) uv[1] = w; if (u > uv[2]) uv[2] = u; if (w > uv[3]) uv[3] = w;
  }
  for (let i = 0; i < m.ix.length; i++) if (m.ix[i] > maxIx) maxIx = m.ix[i];
  const o = { k: m.k, x: m.x, keys: Object.keys(m).join(','), pk: m.pk, verts: nv, tris: m.ix.length / 3, ixMax: maxIx, ixOk: maxIx < nv, bbox: bb.map((v) => +v.toFixed(2)), mats, colRange: col.map((v) => +v.toFixed(3)), uvRange: uv.map((v) => +v.toFixed(2)), normLen: nlr.map((v) => +v.toFixed(3)), nanPos: nbad, md5a: md5(new Uint8Array(m.a.buffer, m.a.byteOffset, m.n)), md5ix: md5(m.ix) };
  if (m.sl) o.sl = Array.from(m.sl);
  if (m.lx) (o.lodTris = m.lx.length / 3), (o.lq = Array.from(m.lq)), (o.md5lx = md5(m.lx));
  if (m.qb) o.qb = m.qb.map((q) => (q ? { bb: q.bb.map((v) => +v.toFixed(1)), y: q.y.map((v) => +v.toFixed(1)), r: q.r.map((v) => +v.toFixed(1)), qBins: Array.from(q.q).filter((v) => v > -1e8).length } : null));
  if (m.bc) o.bc = m.bc.length / 3;
  if (m.sb) o.sb = m.sb;
  return o;
}
function roadStats(m) {
  const a = m.a, nv = m.n / 7, r = { min: [1e9, 1e9, 1e9, 1e9, 1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9, -1e9, -1e9, -1e9, -1e9] }, flags = {};
  for (let i = 0; i < nv; i++) for (let c = 0; c < 7; c++) { const v = a[7 * i + c]; if (v < r.min[c]) r.min[c] = v; if (v > r.max[c]) r.max[c] = v; if (c === 6) flags[v] = (flags[v] || 0) + 1; }
  return { k: m.k, keys: Object.keys(m).join(','), stride: 7, verts: nv, tris: m.ix.length / 3, ixType: m.ix.constructor.name, aType: m.a.constructor.name, min: r.min.map((v) => +v.toFixed(2)), max: r.max.map((v) => +v.toFixed(2)), flags, md5a: md5(new Uint8Array(a.buffer, a.byteOffset, 4 * m.n)), md5ix: md5(m.ix) };
}
/* Schlüssel der Original-Nachrichten (gemessen mit probe_jobs.cjs über das ungepatchte tf(), out/jobs_*.json) */
const REFKEYS = { road: 'k,a,n,x,sl,pk,ix', land: 'k,a,n,x,sl,pk,ix', stat: 'k,a,n,x,sl,pk,qb,bc,lx,lq,ix', veg: 'k,a,n,x,sl,pk,qb,lx,lq,ix', glows: 'k,a,n,x,sl,pk' };

/* ---------- synthetische Welt (reines Node, außerhalb vm) ---------- */
const HW = 7.3, LTOT = 2004, RAD = 150, LS = (LTOT - 2 * Math.PI * RAD) / 2, S0 = 2900; // Rundkurs s ∈ [2900, 4904]: frei von W-Zonen und Haltelinien des Originals
function ovalAt(u) { // Mittellinie: [x, z, heading h (vorwärts = (sin h, cos h)), Kurve?]
  u = ((u % LTOT) + LTOT) % LTOT;
  if (u < LS) return [-LS / 2 + u, -RAD, Math.PI / 2, 0];
  u -= LS;
  if (u < Math.PI * RAD) { const ph = -Math.PI / 2 + u / RAD; return [LS / 2 + RAD * Math.cos(ph), RAD * Math.sin(ph), Math.atan2(-Math.sin(ph), Math.cos(ph)), 1]; }
  u -= Math.PI * RAD;
  if (u < LS) return [LS / 2 - u, RAD, -Math.PI / 2, 0];
  u -= LS;
  const ph = Math.PI / 2 + u / RAD; return [-LS / 2 + RAD * Math.cos(ph), RAD * Math.sin(ph), Math.atan2(-Math.sin(ph), Math.cos(ph)), 1];
}
const ovalY = (u) => 9 + 4 * Math.sin((2 * Math.PI * u * 2) / LTOT) + 2.5 * Math.sin((2 * Math.PI * u * 5) / LTOT + 1) + 3 * Math.exp(-(((u - 265) / 40) ** 2));
function ovalBank(u) { // Querneigung (tan) in den Kurven, 30 m Übergang; Außenseite (+lat) höher
  const a = LS, b = LS + Math.PI * RAD, c = 2 * LS + Math.PI * RAD, sm = (x) => Math.max(0, Math.min(1, x / 30));
  const inC = (u0, u1) => Math.min(sm(u - u0 + 15), sm(u1 + 15 - u));
  return 0.105 * Math.max(inC(a, b), inC(c, LTOT));
}
const FLY = { x: 0, z0: -262, z1: -42, s0: 5000 }; // Überführung quer über die untere Gerade (z = -150), Länge 220 m
const flyY = (u) => { const L = FLY.z1 - FLY.z0, top = ovalY(LS / 2) + 7.4, g = 6.2; const t = Math.min(1, u / 70, (L - u) / 70); return g + (top - g) * (t * t * (3 - 2 * t)); };
function crossRow(cx, cy, cz, h, s, hw, bridge, bank) {
  const lat = bridge ? [-hw - 0.6, -hw, -hw / 2, 0, hw / 2, hw, hw + 0.6] : [-hw - 1.3, -hw - 0.8, -hw, 0, hw, hw + 0.8, hw + 1.3];
  const dy = bridge ? [0, 0, 0, 0, 0, 0, 0] : [-0.34, -0.06, 0, 0.04, 0, -0.06, -0.34], ch = Math.cos(h), sh = Math.sin(h);
  return lat.map((l, i) => [cx + ch * l, cy + dy[i] + l * (bank || 0), cz - sh * l, l, s, hw, bridge ? 0.25 : 0]);
}
function makeRoad() {
  const rows = [], center = [];
  for (let i = 0; i <= LTOT / 2; i++) { // Zeilen alle 2 m wie te() (DS = 2), letzte Zeile = Duplikat der ersten mit s = S0+LTOT
    const u = 2 * i, c = ovalAt(u), y = ovalY(u);
    rows.push(crossRow(c[0], y, c[1], c[2], S0 + u, HW, 0, ovalBank(u)));
    center.push([c[0], y, c[1], HW, 0]);
  }
  rows.push(null);
  for (let i = 0; i <= (FLY.z1 - FLY.z0) / 2; i++) {
    const u = 2 * i, y = flyY(u), br = y - 6.2 > 1.5;
    rows.push(crossRow(FLY.x, y, FLY.z0 + u, 0, FLY.s0 + u, HW, br, 0));
    center.push([FLY.x, y, FLY.z0 + u, HW, br ? 1 : 0]); // [4] = 1: aufgeständert (Gelände bleibt darunter stehen)
  }
  return { rows, center };
}
const terrain0 = (x, z) => 6 + 3.5 * Math.sin(x / 95) * Math.cos(z / 120) + 1.5 * Math.sin((x + z) / 41) - 7 * Math.exp(-(((x - 300) ** 2 + (z - 330) ** 2) / 90 ** 2));
function makeLand(center) {
  const nx = 241, nz = 241, d = 5, x0 = -600, z0 = -600, N = nx * nz, h = new Float32Array(N), rd = new Float32Array(N), ry = new Float32Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + d * i, z = z0 + d * j;
    let best = 1e18, bi = 0;
    // nur ebenerdige Stützpunkte zählen (Brückenteile der Überführung schränken das Gelände nicht ein)
    for (let c = 0; c < center.length; c++) { if (center[c][4]) continue; const dx = x - center[c][0], dz = z - center[c][2], q = dx * dx + dz * dz; if (q < best) (best = q), (bi = c); }
    const dist = Math.sqrt(best), C = center[bi], t0n = terrain0(x, z);
    rd[k] = dist - C[3]; ry[k] = C[1];
    // Damm/Einschnitt wie bei klassik: Gelände bis 14 m neben dem Rand an die Fahrbahnhöhe angleichen
    const w = Math.max(0, Math.min(1, (dist - C[3] - 1.5) / 12.5)), sw = w * w * (3 - 2 * w);
    h[k] = (C[1] - 0.35) * (1 - sw) + t0n * sw;
  }
  return { nx, nz, d, x0, z0, h, rd, ry, wl: 3.0, base: { y: -8, mat: 19, col: [0.11, 0.16, 0.07] } };
}
function sampler(G) { return (x, z) => { const fi = (x - G.x0) / G.d, fj = (z - G.z0) / G.d, i0 = Math.max(0, Math.min(G.nx - 2, Math.floor(fi))), j0 = Math.max(0, Math.min(G.nz - 2, Math.floor(fj))), ax = fi - i0, az = fj - j0, H = G.hY || G.h, k = j0 * G.nx + i0; return (H[k] * (1 - ax) + H[k + 1] * ax) * (1 - az) + (H[k + G.nx] * (1 - ax) + H[k + G.nx + 1] * ax) * az; }; }
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function boxTris(x0, y0, z0, x1, y1, z1) { // achsparallele Box als 12 Dreiecke (pos 9 je Dreieck)
  const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3], [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]], out = [];
  for (const f of F) out.push(...P[f[0]], ...P[f[1]], ...P[f[2]], ...P[f[0]], ...P[f[2]], ...P[f[3]]);
  return out;
}
function makeChunks(center, land) {
  const H = sampler(land), rnd = lcg(4711), tiles = [[4, 3], [5, 3], [4, 4], [5, 4]], chunks = {};
  const treeTypes = [0, 1, 2, 3, 8, 10, 11, 13, 14, 15, 16, 17, 19, 20, 4, 9, 22, 23, 25, 35];
  const others = [['tyres', 6], ['guardrail', 4], ['lamp', 2], ['billboard', 1], ['barn', 1], ['cone', 3], ['startGantry', 1], ['sedan', 1], ['raceKit', 1]];
  const dRoad = (x, z) => { let b = 1e18; for (const c of center) { const q = (x - c[0]) ** 2 + (z - c[2]) ** 2; if (q < b) b = q; } return Math.sqrt(b); };
  let oi = 0, olist = []; for (const [m, n] of others) for (let i = 0; i < n; i++) olist.push(m);
  tiles.forEach(([ix, iz], ti) => {
    const c = 1000 + ix + 10 * iz, tile = [-600 + 120 * ix, -600 + 120 * iz, -600 + 120 * (ix + 1), -600 + 120 * (iz + 1)], props = [], tris = [];
    for (let n = 0; n < 50; n++) { // 50 Bäume je Kachel, nicht auf der Fahrbahn
      let x, z, dr, tries = 0;
      do { x = tile[0] + 4 + 112 * rnd(); z = tile[1] + 4 + 112 * rnd(); dr = dRoad(x, z); } while (dr < HW + 4 && ++tries < 50);
      const ty = treeTypes[(rnd() * treeTypes.length) | 0];
      props.push({ tree: ty, x, y: H(x, z), z, scale: 0.85 + 0.3 * rnd(), lod: dr < 32 ? 0 : dr < 74 ? 1 : 2, hq: dr < 15 ? 1 : 0 });
    }
    for (let n = 0; n < 5; n++, oi++) { // 5 Modelle je Kachel = 20
      const m = olist[oi]; let x, z, yaw;
      if (m === 'guardrail' || m === 'tyres' || m === 'cone') { // am Fahrbahnrand der unteren Geraden (z = -150 → lat-Richtung -z)
        x = tile[0] + 20 + 25 * n; z = -RAD - (HW + (m === 'cone' ? -1.5 : 1.15 + (m === 'tyres' ? 1.4 : 0))); yaw = Math.PI / 2;
        if (z < tile[1] || z > tile[3]) { x = tile[0] + 30 + 20 * n; z = tile[1] + 60; yaw = 0; }
      } else { x = tile[0] + 30 + 15 * n; z = tile[1] + 25 + 10 * n; yaw = rnd() * 6.283; if (dRoad(x, z) < HW + 8) z += 30; }
      props.push({ model: m, x, y: m === 'cone' && Math.abs(z + RAD) < HW ? ovalY(x + LS / 2) : H(x, z), z, yaw, scale: 1 });
    }
    if (ix === 4 || ix === 5) { // Unterbau der Überführung (x = 0): Pfeiler (Beton, Mat 11) + Kastenträger (Mat 11) + Stahl-Geländer-Pfosten (Mat 4)
      const pier = [], girder = [], steel = [];
      for (let u = 40; u <= 180; u += 20) {
        const z = FLY.z0 + u; if (z < tile[1] || z >= tile[3] || Math.abs(z + RAD) < HW + 3) continue;
        const yd = flyY(u) - 1.3, g = H(0, z); if (yd - g < 1) continue;
        const x0 = ix === 4 ? -1.6 : 0, x1 = ix === 4 ? 0 : 1.6; // Pfeiler über die Kachelgrenze x = 0 aufgeteilt
        pier.push(...boxTris(x0, g - 0.5, z - 0.8, x1, yd, z + 0.8));
      }
      for (let u = 30; u < 190; u += 2) {
        const z = FLY.z0 + u; if (z < tile[1] || z >= tile[3]) continue;
        const ya = flyY(u), yb = flyY(u + 2), xa = ix === 4 ? -HW + 1 : 0, xb = ix === 4 ? 0 : HW - 1;
        girder.push(xa, ya - 1.25, z, xb, ya - 1.25, z, xb, yb - 1.25, z + 2, xa, ya - 1.25, z, xb, yb - 1.25, z + 2, xa, yb - 1.25, z + 2); // Untersicht
        const xs = ix === 4 ? -HW - 0.45 : HW + 0.45; if (u % 4 === 0) steel.push(...boxTris(xs - 0.06, ya, z - 0.06, xs + 0.06, ya + 1.1, z + 0.06));
      }
      pier.length && tris.push({ mat: 11, pos: pier, col: [0.55, 0.54, 0.5] });
      girder.length && tris.push({ mat: 11, pos: girder, col: [0.5, 0.49, 0.46] });
      steel.length && tris.push({ mat: 4, pos: steel, col: [0.6, 0.62, 0.64] });
    }
    // Höhenausschnitt der Kachel (+10 m Rand) für we() in Original-Helfern
    const hg = { x0: tile[0] - 10, z0: tile[1] - 10, d: 5, nx: 29, nz: 29, h: new Float32Array(29 * 29) };
    for (let j = 0; j < 29; j++) for (let i = 0; i < 29; i++) hg.h[j * 29 + i] = H(hg.x0 + 5 * i, hg.z0 + 5 * j);
    chunks[c] = { c, tile, s0: S0 + ti * 120, s1: S0 + ti * 120 + 120, seed: 977 + 131 * c, tris, props, hg };
  });
  return chunks;
}

/* ---------- Läufe ---------- */
const road = makeRoad();
let land = null, chunks = null, msgs = {};
if (ONLY.includes('road') || ONLY.includes('main')) {
  t0 = Date.now(); const J = job('sbroad', { rows: road.rows }); const st = roadStats(J.msgs[0]);
  st.ms = J.ms; st.keysWieOriginal = st.keys === REFKEYS.road; st.warnS = 0; R.jobs.road = st; msgs.road = J.msgs[0];
  log('\n[road] sbRoad: Vertices', st.verts, 'Dreiecke', st.tris, '| Bereiche x,y,z,lat,s,hw,flag min', st.min.join(' '), 'max', st.max.join(' '), '| flags', JSON.stringify(st.flags), '| Schlüssel wie Original:', st.keysWieOriginal, '| md5', st.md5a, st.md5ix, '|', J.ms, 'ms');
}
if (ONLY.includes('land') || ONLY.includes('chunk') || ONLY.includes('main')) {
  t0 = Date.now(); land = makeLand(road.center); R.tLandGrid = Date.now() - t0;
}
if (ONLY.includes('land') || ONLY.includes('main')) {
  const J = job('sbland', land);
  R.jobs.land = J.msgs.map(packedStats); R.jobs.landMs = J.ms; msgs.land = J.msgs;
  const tv = R.jobs.land.reduce((a, b) => a + b.verts, 0), tt = R.jobs.land.reduce((a, b) => a + b.tris, 0), mh = {};
  R.jobs.land.forEach((p) => { for (const k in p.mats) mh[k] = (mh[k] || 0) + p.mats[k]; });
  log('\n[land] sbLand (Raster 241x241 à 5 m, Maske in', R.tLandGrid, 'ms):', J.msgs.length, 'Teile (Le) | Vertices', tv, 'Dreiecke', tt, '| Mat-Histogramm', JSON.stringify(mh), '|', J.ms, 'ms');
  R.jobs.land.forEach((p) => log('   Teil', p.x, 'v', p.verts, 't', p.tris, 'bbox', p.bbox.join(','), 'uv', p.uvRange.join(','), 'col', p.colRange.join('..'), 'Schlüssel ok', p.keys === REFKEYS.land, 'ix ok', p.ixOk, '|n|', p.normLen.join('..'), 'NaN', p.nanPos, 'md5', p.md5a));
}
if (ONLY.includes('chunk') || ONLY.includes('main')) chunks = makeChunks(road.center, land);
if (ONLY.includes('chunk')) {
  R.jobs.chunks = {}; msgs.chunks = {};
  for (const c of Object.keys(chunks)) {
    const D = chunks[c], J = job('sbchunk', D);
    const st = J.msgs.map(packedStats);
    R.jobs.chunks[c] = { ms: J.ms, props: D.props.length, trees: D.props.filter((p) => p.tree != null).length, trisIn: D.tris.reduce((a, b) => a + b.pos.length / 9, 0), msgs: st };
    msgs.chunks[c] = J.msgs;
    for (const s of st) log(`\n[chunk ${c}] ${s.k}: Schlüssel ${s.keys} (wie Original+sb: ${s.keys === REFKEYS[s.k].replace(s.k === 'stat' ? 'bc,' : 'qb,', s.k === 'stat' ? 'bc,sb,' : 'qb,sb,')}) | v ${s.verts} t ${s.tris} LOD-t ${s.lodTris} | sl ${s.sl} | bc ${s.bc} | bbox ${s.bbox} | mats ${JSON.stringify(s.mats)} | uv ${s.uvRange} | |n| ${s.normLen.join('..')} NaN ${s.nanPos} | md5 ${s.md5a}/${s.md5ix} | ${J.ms} ms`);
  }
}
if (ONLY.includes('glows') || ONLY.includes('main')) {
  const L = [{ model: 'lamp', x: 10, y: 9, z: -160, yaw: Math.PI / 2 }, { model: 'floodMast', x: -60, y: 8, z: -175, yaw: 0 }, { model: 'raceKit', x: 40, y: 8, z: -60, yaw: 1 }];
  const J = job('sbglows', L), m = J.msgs[0];
  R.jobs.glows = { keys: Object.keys(m).join(','), keysWieOriginal: Object.keys(m).join(',') === REFKEYS.glows, n: m.a.length / 8, first: Array.from(m.a.slice(0, 8)).map((v) => +v.toFixed(2)), ms: J.ms };
  msgs.glows = m;
  log('\n[glows] sbGlows:', JSON.stringify(R.jobs.glows));
}

/* ---------- Hauptthread: Annahme durch main (gepatcht) mit Attrappen-gl ---------- */
if (ONLY.includes('main')) {
  let acorn; try { acorn = require('acorn'); } catch (e) { try { acorn = require(require('path').join(require('os').homedir(), 'dev/roentgen-am-kai-homepage/node_modules/acorn')); } catch (e2) { acorn = null; } }   // acorn: installiert oder aus einem Nachbarprojekt
  if (!acorn) throw new Error('acorn nicht gefunden (nur für das Herausschneiden der main-Funktionen nötig)');
  function topFns(src, names) { // Top-Level-Funktionsdeklarationen per Tokenizer herausschneiden (Strings/Templates/Regex korrekt)
    const want = new Set(names), out = {}; let depth = 0, cur = null, prev = null, startTok = null;
    for (const tk of acorn.tokenizer(src, { ecmaVersion: 'latest' })) {
      const ty = tk.type.label;
      if (depth === 0 && prev && prev.type.keyword === 'function' && ty === 'name' && want.has(tk.value) && !cur) cur = { name: tk.value, start: startTok.start };
      if (ty === '{' || ty === '${') depth++;
      else if (ty === '}') { depth--; if (depth === 0 && cur) { out[cur.name] = src.slice(cur.start, tk.end); cur = null; } }
      if (depth === 0 && tk.type.keyword === 'function') startTok = tk;
      prev = tk;
    }
    return out;
  }
  // Attrappen-WebGL: zählt Puffer, merkt VAO-Attribute und Pufferinhalt
  const GLC = { ARRAY_BUFFER: 34962, ELEMENT_ARRAY_BUFFER: 34963, STATIC_DRAW: 35044, DYNAMIC_DRAW: 35048, FLOAT: 5126, HALF_FLOAT: 5131, INT_2_10_10_10_REV: 36255, UNSIGNED_INT: 5125, TRIANGLES: 4 };
  const glrec = { buffers: {}, vaos: [], bytes: 0 }; let gid = 1, curVao = null; const bound = {};
  const glImpl = {
    createVertexArray() { const v = { id: gid++, attr: {} }; glrec.vaos.push(v); return v; },
    bindVertexArray(v) { curVao = v; },
    createBuffer() { const b = { id: gid++, bytes: 0, data: null, sub: 0 }; glrec.buffers[b.id] = b; return b; },
    bindBuffer(t, b) { bound[t] = b; if (t === GLC.ELEMENT_ARRAY_BUFFER && curVao) curVao.ebo = b; },
    bufferData(t, d) { const b = bound[t]; b.bytes = typeof d === 'number' ? d : d.byteLength; b.data = typeof d === 'number' ? null : d; glrec.bytes += b.bytes; },
    bufferSubData(t, off, d) { const b = t === GLC.ELEMENT_ARRAY_BUFFER && curVao ? curVao.ebo : bound[t]; b.sub += d.byteLength; },
    enableVertexAttribArray() {}, vertexAttribDivisor() {},
    vertexAttribPointer(l, sz, ty, no, st, of) { if (curVao) curVao.attr[l] = { sz, ty: Object.keys(GLC).find((k) => GLC[k] === ty), no, st, of, buf: bound[GLC.ARRAY_BUFFER].id }; },
    deleteVertexArray() {}, deleteBuffer() {},
  };
  const gl = new Proxy(Object.assign({}, GLC, glImpl), { get: (o, k) => (k in o ? o[k] : typeof k === 'string' && /^[A-Z0-9_]+$/.test(k) ? 0 : () => 0) });

  // (a) Shader-Strings: Abschnitt 'var gl,' .. 'function Lc(' aus ORIGINAL und GEPATCHT auswerten, mit/ohne SBWD
  const sec = (src) => src.slice(src.indexOf('var gl,'), src.indexOf('function Lc(t,r){'));
  const SBWDtest = { rd: [-1e5, -1e5], sl: 0, O: [], W: [] };
  vm.runInContext(sec(mainRef), ctx, { filename: 'main.ref[shader]' });
  const qiRef = ctx.qi;
  vm.runInContext('SBWD=undefined', ctx); vm.runInContext(sec(mainP), ctx, { filename: 'main.b5[shader]' });
  const qiP0 = ctx.qi;
  ctx.SBWD = SBWDtest; vm.runInContext(sec(mainP), ctx, { filename: 'main.b5[shader]+SBWD' });
  const qiP1 = ctx.qi, EiP1 = ctx.Ei;
  const pick = (s, a, n) => { const i = s.indexOf(a); return i < 0 ? null : s.slice(i, i + n); };
  R.main.shader = {
    ohneSBWD_identisch: qiP0 === qiRef,
    wide: pick(qiP1, 'float wide=', 46), xn: pick(qiP1, 'float xn=', 16), cu: pick(qiP1, 'float cu=', 14), ej: pick(qiP1, 'float ej=1e3,jt_,jg=0.,jv=0.;', 40), mouth: pick(EiP1, 'if(s>', 9),
    wideRef: pick(qiRef, 'float wide=', 46), cuRef: pick(qiRef, 'float cu=', 40),
  };
  log('\n[main] Road-Shader qi: ohne SBWD identisch zum Original:', R.main.shader.ohneSBWD_identisch, '| mit SBWD:', JSON.stringify([R.main.shader.wide, R.main.shader.xn, R.main.shader.cu, R.main.shader.ej, R.main.shader.mouth]));
  log('       Original:', JSON.stringify([R.main.shader.wideRef, R.main.shader.cuRef]));

  // (b) Upload-/Verwaltungsfunktionen aus dem GEPATCHTEN main herausschneiden und in denselben Kontext legen
  const names = ['rx', 'GS', 'YS', 'got', 'MS', 'bS', 'kS', 'NS', 'IS', 'OE', 'lists', 'need', 'drop', 'yS'];
  const fns = topFns(mainP, names);
  const miss = names.filter((n) => !fns[n]); if (miss.length) throw new Error('nicht gefunden: ' + miss);
  const BE = JSON.parse(mainP.slice(mainP.indexOf('BE=[') + 3, mainP.indexOf(']', mainP.indexOf('BE=[')) + 1));
  vm.runInContext('var bw={},iS={},pS=[],uS=[],CE=[],gw=[],xw=[],RL=0,sS=1,JSq=[],steps=[],xL=1,G=null,Uw=0,iL={h:0},ww=0,vw=0,_f=1,Wf=[],GO={dataset:{}},AL="",tS=0,JL=0,wy={on:0};function fz(j,a){JSq.push({j:j,a:a})}function hL(){}', ctx);
  ctx.BE = BE; ctx.performance = { now: () => Date.now() };
  vm.runInContext(Object.values(fns).join('\n'), ctx, { filename: 'main.b5[upload]' });
  ctx.gl = gl; vm.runInContext('Bs=1,Is=0', ctx); // WEBGL_provoking_vertex vorhanden (Chrome), wie Lc() main.js:7156

  // (c) Fahrbahn: Os() über rx("road") – eigene und Original-Fahrbahn, Gradienten aus loc4 (vG) auswerten
  function gradStats(vao) {
    const L = glrec.buffers[vao.attr[4].buf].data, n = L.length / 4, gl_ = [], gs_ = [];
    for (let i = 0; i < n; i++) { gl_.push(Math.hypot(L[4 * i], L[4 * i + 1])); gs_.push(Math.hypot(L[4 * i + 2], L[4 * i + 3])); }
    const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
    return { n, gradLat: [q(gl_, 0), q(gl_, 0.05), q(gl_, 0.5), q(gl_, 0.95), q(gl_, 1)], gradS: [q(gs_, 0), q(gs_, 0.05), q(gs_, 0.5), q(gs_, 0.95), q(gs_, 1)] };
  }
  const roadMsg = msgs.road;
  vm.runInContext('Is=0', ctx); ctx.rx('road', roadMsg, undefined);
  const vR = ctx.bw.road.v, isOwn = ctx.Is;
  R.main.road = { n: ctx.bw.road.n, posBytes: glrec.buffers[vR.attr[0].buf].bytes, dupVerts: isOwn, attr: vR.attr, grad: gradStats(vR) };
  log('[main] rx("road") eigene Fahrbahn: Indizes', R.main.road.n, '| Vertex-Bytes', R.main.road.posBytes, '(28 B/V) | durch Provoking-Vertex verdoppelt', isOwn, '| VAO', JSON.stringify(Object.fromEntries(Object.entries(vR.attr).map(([k, a]) => [k, `${a.sz}x${a.ty}@${a.of}/${a.st}`]))));
  log('       |grad lat| (min,p5,med,p95,max)', R.main.road.grad.gradLat.join(' '), '| |grad s|', R.main.road.grad.gradS.join(' '));
  posted.length = 0; ctx.onmessage({ data: { j: 'road' } }); const ref = posted.find((m) => m.k === 'road');
  vm.runInContext('Is=0', ctx); ctx.rx('road', ref, undefined); const vO = ctx.bw.road.v;
  R.main.roadOrig = { n: ctx.bw.road.n, dupVerts: ctx.Is, grad: gradStats(vO) };
  log('       Original te():  Indizes', R.main.roadOrig.n, '| verdoppelt', ctx.Is, '| |grad lat|', R.main.roadOrig.grad.gradLat.join(' '), '| |grad s|', R.main.roadOrig.grad.gradS.join(' '));
  vm.runInContext('Bs=0,Is=0', ctx); ctx.rx('road', roadMsg, undefined); R.main.roadNoPV = { n: ctx.bw.road.n, attrs: Object.keys(ctx.bw.road.v.attr).join(',') };
  log('       ohne Provoking-Vertex (Bs=0): Indizes', R.main.roadNoPV.n, 'Attribute', R.main.roadNoPV.attrs, '(Shader rechnet dann mit fwidth, OD=1)');
  vm.runInContext('Bs=1', ctx);

  // (c2) Neigungsgrenze: gerade Rampen mit Steigungswinkel θ (Zeilen alle 2 m, 7 Spalten, flacher Querschnitt) durch Os().
  //      Erwartet für s: |grad_xz s| = 1/|cos θ| (Os rechnet in der xz-Ebene); Normalen werden nach +y gedreht.
  const TH = [0, 15, 30, 45, 60, 75, 85, 89, 89.97, 95, 120, 175];
  const steepRows = [];
  TH.forEach((th, k) => {
    const r = (th * Math.PI) / 180;
    for (let i = 0; i <= 10; i++) { const u = 2 * i, s = 100 + 100 * k + u, cx = 40 * k, cy = 50 + u * Math.sin(r), cz = u * Math.cos(r); steepRows.push([-8.6, -8.1, -7.3, 0, 7.3, 8.1, 8.6].map((l) => [cx + l, cy, cz, l, s, 7.3, 0])); }
    steepRows.push(null);
  });
  const stMsg = job('sbroad', { rows: steepRows }).msgs[0];
  vm.runInContext('Is=0', ctx); ctx.rx('road', stMsg, undefined);
  { const v = ctx.bw.road.v, P = glrec.buffers[v.attr[0].buf].data, N = glrec.buffers[v.attr[2].buf].data, Lg = glrec.buffers[v.attr[4].buf].data, FN = glrec.buffers[v.attr[5].buf].data, nv = P.length / 7;
    const per = TH.map(() => ({ ny: [], fny: [], gs: [], gl: [] }));
    for (let i = 0; i < nv; i++) { const k = Math.floor((P[7 * i + 4] - 100) / 100); if (!per[k]) continue; per[k].ny.push(N[3 * i + 1]); per[k].fny.push(FN[3 * i + 1]); per[k].gs.push(Math.hypot(Lg[4 * i + 2], Lg[4 * i + 3])); per[k].gl.push(Math.hypot(Lg[4 * i], Lg[4 * i + 1])); }
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
    R.main.steep = TH.map((th, k) => ({ theta: th, wahreNy: +Math.cos((th * Math.PI) / 180).toFixed(3), nyGlatt: +med(per[k].ny).toFixed(3), nyFlach: +med(per[k].fny).toFixed(3), gradS: +med(per[k].gs).toFixed(3), gradSsoll: +(1 / Math.abs(Math.cos((th * Math.PI) / 180))).toFixed(3), gradLat: +med(per[k].gl).toFixed(3) }));
    log('[main] Neigungstest Os(): θ | wahre ny | ny glatt (loc2) | ny flach (loc5, fN) | |grad s| Median (loc4) | Soll 1/|cos θ| | |grad lat|');
    for (const r of R.main.steep) log(`       ${r.theta}° | ${r.wahreNy} | ${r.nyGlatt} | ${r.nyFlach} | ${r.gradS} | ${r.gradSsoll} | ${r.gradLat}`);
  }
  // (d) Gelände: 8 Teile -> GS() -> bw.terrain + YS-Sichtteile
  msgs.land.forEach((m, i) => ctx.rx('land', m, m.x));
  const T = ctx.bw.terrain;
  R.main.land = { n: T && T.n, pk: T && T.pk, teile: T && T.pt && T.pt.length, vbo: T && glrec.buffers[T.bf[0].id].bytes, ersterTeil: T && T.pt && T.pt[0] && { n: T.pt[0].n, bb: T.pt[0].bb.map((v) => +v.toFixed(0)), y: T.pt[0].y.map((v) => +v.toFixed(1)) }, attr: T && Object.fromEntries(Object.entries(T.v.attr).map(([k, a]) => [k, `${a.sz}x${a.ty}${a.no ? 'N' : ''}@${a.of}/${a.st}`])) };
  log('[main] rx("land") x8 -> bw.terrain: Indizes', R.main.land.n, 'pk', R.main.land.pk, '| Sichtteile (YS)', R.main.land.teile, '| VBO', R.main.land.vbo, 'B | VAO', JSON.stringify(R.main.land.attr), '| Teil 0', JSON.stringify(R.main.land.ersterTeil));

  // (e) Chunks: need(c) -> (SBN) Job sbchunk -> Worker -> rx("stat"/"veg") -> got -> MS() -> iS[c].st/.vg
  R.main.chunks = {};
  ctx.SBWD = Object.assign({}, SBWDtest, { chunks });
  for (const c of Object.keys(chunks).slice(0, ONLY.includes('chunk') ? 4 : 1)) {
    ctx.JSq.length = 0; ctx.need(+c);
    const q = ctx.JSq[0];
    if (!q || q.j !== 'sbchunk' || q.a !== chunks[c]) throw new Error('need(' + c + ') hat keinen sbchunk-Job erzeugt');
    const M = (msgs.chunks && msgs.chunks[c]) || job(q.j, q.a).msgs; // gleicher Job wie oben -> Nachrichten wiederverwenden
    for (const m of M) ctx.rx(m.k, m, m.x);
    ctx.MS();
    const e = ctx.iS[c], st = e.st, vg = e.vg;
    const d = (o) => o && { n: o.n, s0: o.s0, s1: o.s1, bb: o.bb, sl: o.sl, qb: o.qb && o.qb.filter(Boolean).length, lod: o.lod ? o.lod.n : 0, attr: Object.fromEntries(Object.entries(o.v.attr).map(([k, a]) => [k, `${a.sz}x${a.ty}${a.no ? 'N' : ''}@${a.of}/${a.st}`])) };
    R.main.chunks[c] = { job: q.j, req: e.req, bc: e.bc ? e.bc.length / 3 : 0, st: d(st), vg: d(vg) };
    log(`[main] need(${c}) -> Job ${q.j} -> MS(): req ${e.req} | st n ${st && st.n} s0/s1 ${st && st.s0}/${st && st.s1} bb ${st && st.bb} qb ${st && st.qb.filter(Boolean).length} LOD ${st && st.lod ? st.lod.n : '-'} | vg n ${vg && vg.n} | gw ${ctx.gw.length} xw ${ctx.xw.length} | VAO st ${JSON.stringify(R.main.chunks[c].st.attr)} vg ${JSON.stringify(R.main.chunks[c].vg && R.main.chunks[c].vg.attr)}`);
  }
  // (f) Startliste mit SBWD (W3/SBJ) – nur die Abbildung
  // (f0) Uniform-Caches M9–M12: Ersatz-Ausdrücke isoliert auswerten (Render-Funktion selbst läuft hier nicht)
  {
    const cut = (p) => p.replace.replace(/(\|\|\(|&&\()$/, '');
    const ex = PATCHES.filter((p) => /^M(9|1[0-2])$/.test(p.id)).map((p) => [p.id, cut(p)]);
    const run = (sb, ot) => { const c = vm.createContext({ Float32Array, SBWD: sb, ot, an: [[1, 1]] }); vm.runInContext('var fl,il,wi,yi,ki,sl;', c);
      return ex.map(([id, e]) => { const v = vm.runInContext(e, c); const arr = { M9: 'fl', M10: 'il', M11: 'wi', M12: 'sl' }[id]; const a = c[arr]; return `${id}:${!!v}/${a ? a.length + 'x' + a[0] : '-'}`; }).join(' '); };
    R.main.uniformCaches = { mitSBWD: run({ rd: [-1e5, -1e5] }, [{}, {}, {}, {}, {}, {}]), ohneSBWD: run(undefined, [{}, {}, {}, {}, {}, {}]) };
    log('[main] Uniform-Caches (Ausdruck → Wert/Cache): mit SBWD', R.main.uniformCaches.mitSBWD, '| ohne SBWD', R.main.uniformCaches.ohneSBWD);
  }
  ctx.SBWD = Object.assign({}, SBWDtest, { road: 'R', land: 'L', glows: 'G', noBr: 1 });
  R.main.jobliste = vm.runInContext('Vo().map(function(j){return j[0]+(j[1]!=null&&typeof j[1]!="object"?":"+j[1]:"")}).join(" ")', ctx);
  ctx.SBWD = undefined;
  R.main.joblisteOrig = vm.runInContext('Vo().map(function(j){return j[0]+(j[1]!=null?":"+j[1]:"")}).join(" ")', ctx);
  log('[main] Vo() mit SBWD:', R.main.jobliste, '\n       ohne SBWD:', R.main.joblisteOrig);
  R.main.glBytes = glrec.bytes;
}
R.tGesamt = Date.now() - T00;
R.rssMB = Math.round(process.memoryUsage().rss / 1048576);
log('\nGesamt', R.tGesamt, 'ms, RSS', R.rssMB, 'MB');
if (JOUT) fs.writeFileSync(JOUT, JSON.stringify(R, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v), 1));
