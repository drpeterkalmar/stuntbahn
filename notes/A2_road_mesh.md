# A2 – Fahrbahn-Mesh & Mesh-Builder-API (Fast & Fable, `ws.js`)

Stand: Code-Lesen + Node-Experimente (vm-Sandbox, nur lesend, Original unverändert).
Zeilennummern: `ws.js`/`main.js` (prettier). Hook-Snippets: `ws.min.js`, Eindeutigkeit per Python `str.count` geprüft (= 1).
Werkzeuge zum Nachvollziehen: `notes/a2_tools/` (Patcher auf eine KOPIE + Verifikation).

---

## 0. Kurzfassung

* **Die Fahrbahn ist EIN globales Mesh** (kein Chunking): `te()` (ws.js:39084–39139) baut alle 2 m (DS) eine Querschnittszeile mit
  7 Vertices über `at(s, lat)`. Das Vertexformat hat **Stride 7**: `x,y,z, lat, s, hw, flag`. Es gibt **keine Normalen, Farben oder Material-IDs**.
  Markierungen, Rinnstein, Zebrastreifen, Dehnfugen, Startraster, Flicken und Nässe macht der **Road-Fragment-Shader** `qi`
  (main.js:6409–6419) prozedural aus `lat/s/hw/flag`.
* Alle **übrige Welt-Geometrie** (Leitplanken, Brückenkörper, Gebäude …) steckt in **Chunk-Meshes** mit 120 m Länge
  (`Qn(c)`, ws.js:38272–38956, 67 Chunks). Sie werden im Worker mit dem Builder **`pr(12)`** gebaut, haben **Stride 12**
  (`pos3, nrm3, col3, mat1, uv2`) und werden mit dem **Objekt-Shader** `gi/xi` gerendert, der nach Material-ID verzweigt.
  Sie werfen Schatten (Shadow-Listen) und landen im G-Buffer, also auch in SSR und Spiegel.
* **Minimaler Weg für eigene 3D-Geometrie:** Hook im Chunk-Builder (`…Jn(s,c,t,u,v),FFX.chunk(s,t,u,v),{B:yr(s,t)…`) und Dreiecke
  direkt in `pr` schreiben (`B.v(...)`, `B.quad(...)`, `box/Ar/Tr`). Das ist **verifiziert**: +2 762 Vertices / +2 760 Dreiecke in Chunk 29,
  Materialien landen korrekt.
* **Fahrbahn unterdrücken** = Quad-Emission in `te()` überspringen (verifiziert: −240 Dreiecke für 40 m).
  **Verformen konsistent** = Mittellinien-Höhen `g[]` direkt nach der Strecken-Init patchen. Dann folgen Road-Mesh, Terrain, Leitplanken
  und die (streckenrelative) Physik im Main-Thread (verifiziert: `ht(3250)` 6,3 → 9,3 m).
* Für **Looping/Korkenzieher** ist der Road-Shader ungeeignet. `Os()` zwingt alle Normalen nach +y und rechnet Gradienten in der xz-Ebene.
  Deck und Gerüst gehören deshalb in den Chunk/Objekt-Pfad.

---

## 1. Aufbau von `ws.min.js` / `ws.js`

| Zeilen ws.js | Inhalt |
|---|---|
| 1–27972 | `var t = (function(){…})()`: **Modell-Baukasten** (Closure). Liefert Objekt `lr` mit >200 prozeduralen Modellen (207 Einträge in `lr`, dazu `bn`/`Aa`). Global erreichbar als `t`. |
| 27973–30893 | `function r(t)`: Auto-Builder (Karosserie/Räder), dazu `a`, `n`, `o` (LOD-Vereinfachung). 30894: `module.exports` |
| 30895–31501 | **Strecke**: Konstanten, Segmentliste `d`, Mittellinien-Arrays, `at/pt/ht/P/nearest/Dt` |
| 31502–32166 | Nebenstrecken `Nt`→`ot` (Abkürzungen, 2 Tunnel-Bypässe), Terrain-Hilfen, **Welt-Builder `pr`** (32153) |
| 32189–35150 | Instanzierung/Platzierung: `wr, yr, kr, box, Er, Ar, Tr, Sr, M, xa, put, La, Fa, qa …` |
| 35150–38270 | Szenerie-Listen (`Ja`, `rn/an`, Lampen …) |
| 38272–38956 | **`Qn(chunk)`**: Chunk-Statik (Leitplanken, Brücken, Gebäude, Bäume) |
| 39084–39206 | **`te()`** Fahrbahn-Mesh, `ae()` Tunnel-Bypass-Fahrbahn |
| 39583–39758 | `Se()`: Terrain („land“, 8 Teile) inkl. Bankett-Streifen und Meer |
| 40807 ff. | `_e()/Ie()/ao()`: Nebenstrecken-Meshes („br“) |
| 42528 | `To()`: Fernkulisse („far“) |
| 43543–43771 | Packen/Optimieren: `Uo, Wo, _o, Go` |
| 43772–43888 | Job-Liste `Vo`, Job-Dispatcher `Ko`, Worker-Main `tf` |

`ws.min.js` steht in `index.html` als **`<script id="ws">`** (unpacked/index.html @116750). Daraus folgt:
1. Es läuft **im Hauptthread** als klassisches Skript, d. h. alle Top-Level-Funktionen sind global und main.js ruft `at/P/ht/hr/Ko…` direkt auf.
2. main.js baut die **Worker aus dessen Textinhalt** (`document.getElementById("ws").textContent` → Blob-URL, main.js:24811, 24683).

**Patches müssen deshalb im Text des ws-Skripts stehen.** Laufzeit-Monkeypatches im Hauptthread erreichen die Worker nicht.

---

## 2. Modell-Baukasten `t`/`lr` (Arrays t, r, a, n, e, o)

`L(u)` (ws.js:32–34) setzt den Zustand zurück: `t=[] r=[] a=[] n=[] e=[] o=[]`, außerdem `s=[]` und `c={}`, den Seed `l = u||7` und die Flächenschwelle `f`.

| Array | Bedeutung (Beleg `X()` ws.js:411–420, `T()` 323–330) |
|---|---|
| `t` | Positionen xyz (3/Vertex) → `pos` |
| `r` | Normalen xyz (3/Vertex) → `nrm` |
| `a` | Farbe rgb 0..1 (sRGB-artig, Shader macht `pow(c,2.2)`) → `col` |
| `n` | **Material-ID** (1/Vertex) → `mat` |
| `e` | UV (2/Vertex) → `uv` |
| `o` | Indexliste (Dreiecke) → `idx` |
| `s` | Index-Bereichspaare, die von der Verdeckungsbereinigung ausgenommen sind (vermutlich; z. B. Text, `qt()` 887) |
| `c` | Vertex-Flags aus `tt()` (vermutlich ebenfalls Sonderbehandlung) |

`T(i)` (35–332) schließt ab. Ohne `lr.raw` läuft zuerst eine Bereinigung koplanarer, gleich orientierter, überlappender Dreiecke
(gegen Z-Fighting). Dabei gilt die Priorität Material 3/6/7 > 2/20 > Rest (Zeile 105). Rückgabe:
`{pos,nrm,col,mat:Float32Array, uv:Float32Array, idx:Uint32Array}` (+ `wires`).

Wichtigste Primitive (Closure-intern, nur innerhalb der IIFE nutzbar):

| Fn | Zeile | Signatur / Zweck |
|---|---|---|
| `X(p,n,col,mat,u,v)` | 411 | Vertex anhängen, liefert Index |
| `Z(a,b,c,col,mat)` | 421 | Dreieck mit Flachnormale |
| `J(a,b,c,d,col,mat[,normals4])` | 428 | Quad. Mat 6/7 bekommt 0/1-UV, Mat 20 ein Fenster-Raster-UV |
| `$(a,b,c,d,col,mat,refN)` | 480 | Quad, Wicklung nach Referenznormale |
| `ft(x0,y0,z0,x1,y1,z1,col,mat)` | 551 | achsparallele Box; `st()` 564 = an x gespiegeltes Paar |
| `ot(p0,p1,w,d,col,mat,caps)` | 531 | Balken/Quader zwischen zwei Punkten (Stahlprofil!) |
| `D(c0,c1,w0,d0,w1,d1,col,mat)` | 350 | Pyramidenstumpf zwischen zwei horizontalen Rechtecken |
| `ht(p0,p1,r0,r1,seg,col,mat,caps)` | 576 | Zylinder/Kegel (glatt), Deckel per Bitmaske 1/2; `vt(pts,r,…)` 595 = Rohr entlang Polyline |
| `pt(c,axis,profile[[r,h]],seg,col,mat,smooth,a0,a1)` | 598 | Rotationskörper (Drehen) |
| `dt(c,rx,ry,rz,col,mat,seg)` | 634 | Ellipsoid |
| `bt(poly2D,z0,z1,col,mat,map,caps)` | 712 | **Extrusion** eines 2D-Polygons (z. B. Leitplanken-W-Profil, 2982 ff.) |
| `rt/nt` | 486/510 | Stoffgitter (Mat 21/23 bzw. 22, Windanimation) |
| `gt/xt` | 740/747 | Vertex-Tönung (Schmutz/AO), überspringt Mat 2/3/6/7/20 |
| `wt, yt, kt, Et, At, mt` | 756–866 | Geländer, Pfosten, Pyramide, Reihe, monotone Spline, Fels |

Eigene `lr`-Modelle werden **innerhalb** der IIFE eingefügt, Anker `for(var gn in bn)lr[gn]=Ea(bn[gn]);` (count 1).
Aufruf von außen dann mit `M(name,…)` oder gecacht `xa(name,key,…)` (34957/34963). `t.raw=1` überspringt die teure Bereinigung in `T()`.

---

## 3. Welt-Builder `pr` + Platzierung (läuft im Worker)

`function pr(st)` (32153): `a: Float32Array` (wächst, `need()` 32170), `n` = Floats, `st` = Stride, `ix: []`, `vc` = Vertexzahl.
* `pr.prototype.v(...floats)` → Index (32180)
* `quad(a,b,c,d)` → `ix.push(a,b,c, a,c,d)` (32186)
* Rohdreiecke: `B.ix.push(i0,i1,i2)`

**Strides**
* `pr(12)` Statik: `[x,y,z, nx,ny,nz, r,g,b, mat, u,v]`
* `pr(11)` Vegetation: ohne `mat`, siehe `Sr` 32470
* `pr(7)` Fahrbahn: siehe §5

Helfer (alle global):

| Fn | Zeile | Zweck |
|---|---|---|
| `box(B,x0,y0,z0,x1,y1,z1,col,mat,rotY,ox,oy,oz)` | 32348 | Box, um Y gedreht, verschoben |
| `Ar(B,x0,y0,z0,r0,x1,y1,z1,r1,seg,col0,col1,mat)` | 32397 | offenes Rohr/Kegel zwischen 2 Punkten (**Gerüst-Rohre**) |
| `Tr(B,x,y0,y1,z,r,seg,col,mat,capH)` | 32436 | senkrechter Zylinder + Kappe |
| `Er(B,p0,p1,halbBreite,col,mat)` | 32375 | gekreuzte Bänder (Draht/dünner Stab) |
| `qa(B,p0,p1,durchhang,r,seg)` | 35136 | durchhängendes Kabel |
| `wr(B,model,x,y,z,rotY,scale,uvRect,colMul)` | 32207 | Modell `{pos,nrm,col,mat,uv,idx}` instanzieren; schreibt Marker `B.mk=[ix0,ix1,x|1e9,z]` |
| `put(B,model,s,lat,rotY,scale,uv,colMul,dy,useRoadY)` | 35053 | an `at(s,lat)` platzieren. Höhe `we()` oder (Flag) Fahrbahnhöhe. **Kollisionstest mit der Fahrbahn verwirft das Objekt**, außer `useRoadY` ist gesetzt |
| `La(B,model,putRes,s,useRoadY,followW,latOnly,n)` | 35016 | zuletzt platziertes Modell entlang der Kurve biegen (Leitplanken) |
| `Fa(B,s,lat,len,w,y0,y1,col,mat,useRoadY,rotY)` | 35145 | streckenausgerichtete Box |
| `at(s,lat,dy)` / `we(x,z)` / `hr(x,z)` | 31282 / 39504 / 32137 | Weltpunkt+Heading / sichtbare Bodenhöhe / Terrain+Nebenstraßen |

Orientierung in `wr`: lokales **+z = Fahrtrichtung** `(sin h, cos h)`, lokales **+x = +lat-Richtung** von `at()` `(cos h, −sin h)`.

**Abschluss je Chunk** (`Qn` Ende, 38955: `{B: yr(s,t), V: yr(c,t)}`):
* `yr` (32271) sortiert die Dreiecke in 6 Index-Slices. Slices 0–3 sind 30-m-Viertel, bestimmt über das nächste Strecken-s des ersten Vertex oder des `mk`-Ursprungs. Slice 4 sind große Modelle (Radius·Skalierung > 30 m), Slice 5 Sonderfälle (`Ja[i][15]`).
* `kr` (32317) erzeugt die LOD-Indexliste `lx`, die Dreiecke mit **allen** Kanten < 0,5 m weglässt.

**Packen** `Uo` (43543) erzeugt 32 B/Vertex:
* `f32 xyz`
* `INT_2_10_10_10_REV` Normale
* 4× `half` = rgb + mat
* `f32 uv`

Dazu kommen Vertex-Welding `Wo` (43585) und pro Slice Bounds `_o` (43631: `qb` = bb, gedrehtes Rechteck, y-Bereich, Horizont).
GPU-Layout dazu: `zs()` main.js:6665–6677 (loc0 vec3 @0, loc1 vec4 int2101010 @12, loc2 vec4 half @16, loc3 vec2 @24).

---

## 4. Material-IDs (Objekt-Shader `xi`, main.js:6285, `int m=int(vM.x+.5)`)

| ID | Bedeutung (Beleg im FS) | für Stunts |
|---|---|---|
| 0 | Standard diffus (Putz/Lack/Kunststoff, rough .72). `uv.y==.5` → Retroreflektor | **„Asphalt“-Ersatz** mit dunkler Farbe (~0.3) |
| 1 | Autolack (Clearcoat, Flakes, Regentropfen, Schmutz) | – |
| 2 | Glas, dunkel spiegelnd (bei Autos Leuchten-Maske) | – |
| 3 | Emissiv (Lampen; nachts/Tunnel aktiv) | Lichter |
| 4 | Metall glänzend (`metal=.6`, F0 .22–.42; Leitplanke, Geländer) | **Stahl (blank/lackiert)** |
| 5 | Rückleuchten-Streuscheibe (Bremslicht) | – |
| 6 / 7 | Atlas-Textur (6 Kennzeichen, 7 Schild/Plakat verwittert). `col.r>1.5` → leuchtend | Beschilderung |
| 8 | Wasser | – |
| 9 | Boden generisch (Gras/Erde nach Farbe) | – |
| 10 | Holz (Maserung, Moos) | – |
| 11 | Beton mit 3-m-Fugen (Brückenkörper, Fundamente) | **Beton** |
| 12 | genietete, rostige Stahlbleche (Fachwerkbrücke `truss`) | **Stahlgerüst** |
| 13 | Wellblech | – |
| 14 | Fassade mit prozeduralen Fenstern | – |
| 15 | Reifengummi | – |
| 16 | Fels | – |
| 17 | Pflaster/Platten 1,2 m | – |
| 18 / 19 | Erde/Schotter bzw. Gras. Mit `uv.y>1.5` Feldweg-Modus der Nebenstrecken (uv = lat, s) | – |
| 20 | Fenster (nachts beleuchtet, uv-Raster) | – |
| 21–23 | Stoff (Wind im VS `cloth()`, empfängt keine Schatten, Rückseite beleuchtet) | Fahnen/Banner |

Reifenspuren (`trk`) gibt es nur auf nach oben zeigenden Flächen mit Mat 9/11/17–19.
**Echten Asphalt gibt es im Objekt-Shader nicht. Asphalt existiert nur im Road-Shader.**
Sonderwerte bei Mat 0: `uv.x < -63` blendet aus, `uv.y=-9` setzt eine Klasse. Für eigene Geometrie deshalb **uv = (0,0)** verwenden.

---

## 5. Strecke (Mittellinie)

* Arrays (31017): `b`=x, `g`=Höhe y, `x`=z, `w`=Heading, `y`=Krümmung. `k`=3991 Samples, `DS`=2 m, `E`=7980 m (geschlossener Rundkurs).
  Abgeleitet (2. IIFE 31345–31387): `A/R`=cos/sin(w), `L/S`=Böschungsprofile, `z`=geglättete Höhe für das Terrain.
* Erzeugung: 1. IIFE 31068–31161 (Segmente `d` 30940 integriert und geglättet, Hermite-Schluss zum Start).
  Marker `q` = {dn:1640, dk:1800, bv:2208, fl:2868, h1:4460, cr:5280, h2:6800, rp:6830, b2:6960, ld:7320, g:7380, cn:7840}, `SJ`=825 (Start/Ziel-Kreuzung), `SB`=1014 (Brücke).
* `P(s)` → `[x,y,z,heading,curv]` (31266). `at(s,lat,dy)` = `[x+cos h·lat, y+dy, z−sin h·lat, h]` (31282, **keine Querneigung**).
  `ht(s)` Höhe, `pt(s)` halbe Breite (3,7 / 4,1 / 8 m, Start ±6), `B(s)` Brückenfaktor, `I(s)` auf Brücke, `xt(s)` Ortsdurchfahrt, `gt(s)` Abstand zum Fußgängerüberweg (q.bv+13,5+310n).
* Nebenstrecken `ot` (Nt 31502): Samples hängen hinter der Hauptstrecke in denselben Arrays (`o`=Startindex, `n`, `ds`), `kd` 0–3 Abkürzungen, `kd` 4 = 2 Tunnel-Bypässe.

---

## 6. Fahrbahn-Mesh `te()` (ws.js:39084–39139), Job `"road"`

```
for t in 0..k-1:  e=t*DS, o=pt(e), f=B(e), i=f>.3
  Spalten s = i ? [-o-.6,-o,-o/2,0,o/2,o,o+.6]          (Brücke: keine Kante)
                : [-o-1.3,-o-.8,-o,0,o,o+.8,o+1.3]      (Bankett 0,8 m, Böschung 0,5 m)
  dy (nicht Brücke, nicht |e-SJ|<17): Außen −0.34, Bankett −0.06, Mitte +0.04 (Dachprofil)
  v(x,y+dy,z, lat=s[r], s=e, hw=o, flag)                  ← Position via at(e, lat)
  flag = f>0 ? 0.25·B : xt(e) ? (gt(e)<2.1 ? −2 : −1) : 0
  quads zwischen Zeile t-1 und t (6 je Zeile)
```

* **Teil 2** (39104–39136): **Querstraße an Start/Ziel** (SJ, beidseitig bis |300/340| m, 13 Spalten). Rahmen `Lt/Pt` (31409/31428), `s = 2000 ± Q`, `hw=8,7`, `flag=1`. Im Shader ist das `cross`, mit Eckausrundung `wt`.
* **Teil 3**: `ae()` (39141) Tunnel-Bypässe `kd==4`, 7 Spalten (hw 4,1), `s = 9000+1000·(ot-Index−4)+a·ds`. Die Enden werden auf den Hauptfahrbahnrand gesnappt (nahtloser Übergang).
* Gemessen (Node):

  | | Wert |
  |---|---|
  | Vertices | 34 083 |
  | Dreiecke | 56 246 (Hauptring 7·3991 = 27 937 Vertices) |
  | Flags | 0: 24 864, −1 (Stadt/Rinnstein): 4 284, −2 (Zebra): 28, (0,0.25] Brücke: 3 542, 1 (Querstraße): 1 365, Bypässe s≥9000: ~4 700 |

  Beispielzeilen: s=400 → lat [−5…5], hw 3,7. s=1100 → Brücke, flach, lat ±8,6. s=2000 → Ort, flag −1.

**Transport/Rendering**
* Worker postet `{k:"road", a:Float32Array(stride 7), n, ix:Uint32Array}`.
* main `rx()` (24638) ruft `bw.road = Os(r)` auf (main.js:6766–6912):
  * glatte Normalen aus den Flächen, **Flächennormale immer auf +y gedreht** (6784, 6858)
  * VAO loc0 pos, loc1 `vec4(lat,s,hw,flag)` (stride 28)
  * loc2 Normale; bei `WEBGL_provoking_vertex` zusätzlich loc4 = analytische Gradienten von lat/s **über xz** (zeilenweise nach gleichem `s`, 6814–6836) und loc5 = Flachnormale
* Programm `vc.rd = prog(Li,qi)` (7178, VS 6387–6389, FS 6409–6419). Draw: `bl(t.road)` **ganz, ohne Culling**:
  * G-Buffer-Pass main.js:8407
  * Lampen-Puffer 6468
* Die Fahrbahn ist **nicht** im Shadow-Caster-Pass, empfängt aber Schatten (`shadow()`, uSh-Rechtecke).
* Markierungen/Details im FS über `vR=(lat,s,hw,flag)`:
  * Randlinien `we`, Mittellinie `yl` (Parameter aus ws-Global `_`→`Pi`, Zonen `W`→`zi`)
  * Leitlinien alle 12 m, Zebra (flag −2), Haltelinien (`q.bv`), Startraster (`uSt`)
  * Brücken-Dehnfugen aus ws-Global `O`→`Si`, Bankett/Kies `shd`, Rinne `gut` (flag ≤ −0,5)
  * Flicken/Risse, Nässe/Pfützen, Schnee, Reifenspuren, Einmündungen (`uMo/uMl/uMw`)

  **main.js liest beim Shaderbau die ws-Globals `O, W, _, E, q`.**

**Was NICHT in `te()` liegt**

| Element | Ort |
|---|---|
| Leitplanken | `Qn`-4-m-Schleife 38302–38343: `X(r,±1)` → `guardrail` (Modell 2982, W-Profil per `bt`, Mat 4, Abstandhalter Mat 10) bei lat ±(pt+1,15), per `La` gebogen. Zäune `rt(r,±1)`, Beton-/Stahl-Brüstungen `barrier/stayRail/railing` bei `K(r)>0.99`, Mittelbarriere bei `Y(r)>0.99`, Maschendraht `chainlink` |
| Brückenkörper | `Qn` 38527–38573: `abut` (Widerlager), `truss` (SB…SB+150, Mat 12), `stayTower/stayCables` (q.b2+100/+260), `span` (Deck-Unterbau je 50 m auf Fahrbahnhöhe), `bent` (Pfeiler). Das Deck-Oberteil ist die Fahrbahn selbst (flag>0) |
| Randsteine | Keine eigene Geometrie. Die Querschnittskante (−0,06/−0,34) bildet das Bankett; Rinnstein und Bordkante malt der Shader (flag −1). Das anschließende Bankett/Gehsteig-Terrain kommt aus `Se()` (39583, Streifen ab pt+0,7, erste Spalte = Fahrbahnhöhe − 0,2, Materialien über `ve()`/`ne=[19,18,18,11,16,17,18]`). Auf Brücken und bei \|s−SJ\|<17 entfällt es (39654) |

---

## 7. Chunking, Worker-Protokoll, Renderer (für die Hooks relevant)

**Jobs.** `Vo()` (43772): `road`, `car×6`, `land×8`, `br×6`, `tw`, `traf×N`, `far`, `glows`. Chunks werden bei Bedarf über `need(c)` angefordert (main.js:24498 → `fz("chunk",c)`).

**Worker** (`tf()` 43849):
* Eingang: `{j, a, i}`, optional `{port}` (MessagePort-Übergabe).
* Ausgang:
  * `{k, a(Uint8Array gepackt | Float32Array), n, x, sl, pk, ix, lx, lq, qb, bc, g, R}` mit transferierten Buffern
  * oder `{k, x, m:{pos,nrm,col,mat,uv,idx}}`
  * Statusmeldungen `{k:"done"}` / `{k:"err",x}`
* `Ko("chunk",c)` liefert `"stat"` (B) und `"veg"` (V).

**Main** (main.js):
* `gz()` 24808: Anzahl Worker = `cz()` 2–6. Ohne Worker baut `Ko` im Hauptthread.
* Queue `JS`/`iz()` 24735, Ergebnis-Router `rx()` 24637.
* `"stat"` → `got()` 24128 → Upload-Queue `MS()` 24132 (`qs/Fs` 6694/6712, inkrementelles bufferSubData) → `iS[c].st` → `lists()` 24069 → `gw`.

**Pro Frame** (23412–23446):
* Hauptpass: `Uk/win` (s-Fenster ca. 375 m hinter / 1150 m vor der Kamera) + `CS` (Slice-Frustum mit `qb`).
* Schatten-Kaskaden: `ba.st` (`Sk(…,90,110)`) / `ga.st` (`Ok`).
* Shadow-Pass 8219–8270 zeichnet `d.st` → **Chunk-Statik wirft Schatten**. G-Buffer `oC/oA/oV` → SSR.

**Chunk-Raster.** `f`=120 m, `Ma`=67. Chunk c = s∈[120c, 120c+120). Hartkodierte Chunk-Bboxen `BE` (main.js:19878) dienen Streaming und Sicht-Auswahl.

**Cache.** Kein IndexedDB-/Welt-Cache. localStorage enthält nur Settings (`afterrain2d`) und Vorschau-JPEGs (`ff_pv_*`, 14478 ff.). **Jeder Start baut die Welt neu**, Änderungen wirken sofort.

---

## 8. Einhängepunkte (ws.min.js, alle `count == 1` geprüft) und Rezept

| # | Anker (exakt) | Ersetzen durch | Zweck |
|---|---|---|---|
| P0 | `var t=function(){"use strict";` | `var FFX={…};` + Anker | Konfig und Hook-Funktionen, global in Main **und** Worker |
| H1 | `Jn(s,c,t,u,v),{B:yr(s,t),V:yr(c,t),s0:u,s1:v}` | `Jn(s,c,t,u,v),FFX.chunk(s,t,u,v),{B:yr(s,t),…}` | **Zusatz-Mesh** in Chunk-Statik (s = `pr(12)`, t = Chunk, u..v = s-Bereich) |
| H2 | `if(t)for(r=0;r<6;r++)a.quad(n[t-1][r+1],n[t-1][r],c[r],c[r+1]);n.push(c)}` | `if(t&&!FFX.cut(e))for(…` | Fahrbahn-Segment (e−2, e] **weglassen** |
| H3 | `c.push(a.v(l[0],l[1]+u,l[2],s[r],e,o,` | `…l[1]+u+FFX.dy(e,s[r]),…` | Fahrbahn **nur visuell** anheben (Physik/Terrain unverändert) |
| H4 | `y[k-1]=y[0]}()` | `y[k-1]=y[0]}(),FFX.track()` | `g[]` nach der Strecken-Init patchen, **vor** `z/Ct`-Init → Mesh, Terrain, Platzierung und Physik konsistent |
| H5 | `if(!(Math.abs(2*r+1-SJ)<17\|\|I(2*r)\|\|I(2*r+2)))` | `…\|\|FFX.cut(2*r+2)))` | Bankett-Streifen (Terrain) im Intervall weglassen |
| H6 | `function X(t,r){return t>=et\|\|r>0&&or(t)?0:` | `…or(t)\|\|FFX.cut(t)?0:` | Leitplanken weg. Analog `function rt(t,r){return t>=et\|\|r>0&&or(t)?0:` für Zäune; Brüstungen über `Y/K` (31183–31188) |
| H7 | `for(var gn in bn)lr[gn]=Ea(bn[gn]);` | `lr.myLoop=function(…){L();…;return T()};` + Anker | eigenes Modell mit Closure-Primitiven (`J, ot, ht, bt …`) |

**Minimal-Rezept „Mesh an Weltposition“ (H1 + P0)**
```js
FFX.chunk = function(B, c, s0, s1){            // B = new pr(12) des Chunks c
  if (S < s0 || S >= s1) return;               // nur im Chunk, der den Anker-s enthält
  var p = at(S, LAT), h = p[3], cf = Math.cos(h), sf = Math.sin(h);   // fwd=(sf,cf), lat=(cf,-sf)
  var i0 = B.v(x,y,z, nx,ny,nz, r,g,b, MAT, 0,0); /* … */ B.quad(i0,i1,i2,i3); // oder B.ix.push(a,b,c)
  Ar(B, x0,y0,z0,.12, x1,y1,z1,.12, 6, [.5,.52,.55],[.5,.52,.55], 4);        // Stahlrohr
  // oder Modell: wr(B, myModel, x, y, z, h, 1)  (myModel = {pos,nrm,col,mat,uv,idx})
};
```
* Wicklung ist egal: `CULL_FACE` ist aus (8216), der FS dreht N zum Betrachter. Normalen müssen trotzdem Einheitslänge haben.
* Farbe sRGB-artig. Mat 0 + dunkelgrau ≈ Asphalt, Mat 11 Beton, Mat 4/12 Stahl.
* Schatten, SSR, Nebel, Lampen und Spiegel gibt es automatisch.

**Verifikation** (`notes/a2_tools/`, Node, Kopie von ws.min.js):

| Lauf | Fahrbahn-Dreiecke | Chunk 29 roh (Vertices/Dreiecke) | gepackt | ht(3250) / Fahrbahn-y / Terrain lat 12 |
|---|---|---|---|---|
| Original | 56 246 | 128 437 / 57 909 | 93 924 V, 3,0 MB | 6,30 / 6,34 / 6,656 |
| A: `cuts [[3400,3440]]` + Loop s=3500 (r 9, Breite 4, Versatz 6) | **56 006** (−240) | **131 199 / 60 669** (+2 762 / +2 760). Mat-Histo: Mat0 +194 (Deck), Mat4 +2 304 (Rohre), Mat12 +264 (Stützen). Alles in Slice 0, `qb.y` max 25,6 → 26,7 | 96 680 V | unverändert |
| B: `bumps [[3200,3300,3]]` | 56 246 | – | – | **9,30 / 9,34 / 8,042** |

Nicht ausgeführt: H6 (an s=3420 steht ohnehin keine Leitplanke), H3, H5 (nur Syntaxcheck der gepatchten Kopie). **Kein Browser-Test.**

---

## 9. Fallstricke

1. **Looping im Road-Pfad unmöglich ohne main.js-Änderung.** `Os()` erzwingt Normalen mit y ≥ 0 und berechnet lat/s-Gradienten über xz.
   Bei senkrechten oder überhängenden Flächen gibt es falsches Licht und kaputte Markierungs-Ableitungen. Für Rampen mit moderater Steigung funktionieren H3/H4.
2. **Physik ist streckenrelativ.** Das Auto nutzt `P(s)[1]`/`hr` aus ws (z. B. main.js:18205–18225), eine Höhe pro s.
   Rampen über H4 wirken mit, Loops und Korkenzieher brauchen eine eigene Physik. Ein reines Mesh ist nur Optik.
3. Das Hook-Mesh gehört **genau einem** Chunk (dem Chunk des Anker-s). Sichtbar ist es nur, wenn dieser Chunk geladen ist und im s-Fenster liegt (≤ 1150 m voraus).
   Lange Bauwerke zählen nicht als Chunk-übergreifend. Dreiecke werden per nächstem Strecken-s auf die Slices 0–3 geklemmt, die Bounds kommen aus den echten Vertices.
4. LOD `lx` wirft Dreiecke weg, deren drei Kanten alle < 0,5 m sind. Sehr feine Details verschwinden auf Distanz (beim Mobil-Profil `yS()` früher).
5. `put()` verwirft Objekte auf der Fahrbahn (Kollisionstest), außer mit `useRoadY` (10. Argument). Mit `wr()` direkt gibt es keinen Test.
6. `te()` erzeugt Zeilen über `at()` bei exakt `t·DS`. Wenn eigene Vertices in den Road-Mesh sollen, braucht jede Zeile gleiches `s` und gleiche Spaltenzahl, sonst rechnet `Os()` die Gradienten falsch.
7. Wird die Fahrbahn weggelassen, ohne das Terrain anzupassen, wird darunter das 10-m-Grundterrain (`Se` Teile 4–7) bzw. der Rest-Bankettstreifen sichtbar.
8. `FFX` muss **im ws-Skripttext** stehen (Worker = Blob aus `#ws`). Es braucht deterministische Werte, weil Main-Thread und alle Worker identisch rechnen müssen.
