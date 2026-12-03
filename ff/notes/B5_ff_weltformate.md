# B5 – F&F-Welt-Jobs und -Formate: wie fremde Weltdaten in die Renderpfade kommen

Stand 03.12.2026. Grundlage: `ff/ref/*.min.js` (unverändert), `ff/notes/pretty/{ws,main}.js` (Zeilen unten beziehen sich darauf), Node-Probes in `ff/proto/B5/`.
Lieferteile: diese Notiz, `ff/proto/B5/custom_jobs.cjs` (Prototyp), `ff/proto/B5/patches.json` (16 Anker).
Hilfsprobes: `dump_shaders.cjs` (GLSL nach `shaders/`), `probe_jobs.cjs`, `probe_models.cjs`, `probe_trees.cjs`, `check_chain.mjs`. Messdaten liegen in `out/*.json`.

## 0. Kernaussagen

1. **Alle Welt-Geometrie läuft über EINEN Dispatcher** `Ko(job,arg,post)` (ws.js:43781). Die Startliste kommt aus `Vo()` (ws.js:43772), der Worker-Main ist `tf()` (ws.js:43849). Im Hauptthread nimmt `rx(kind,msg,x)` an (main.js:24637). Eigene Jobs brauchen nur einen Zweig vorne in `Ko` (Patch W1). Die Ergebnisse werden **unter den Original-Kinds** `road`/`land`/`stat`+`veg`/`glows` gepostet, so bleibt die ganze main-Seite unverändert. *Belegt (gelaufen).*
2. **Zwei Vertexformate decken alles ab** (außer der Straße):
   - Gepackt mit 32 B/Vertex (`Uo(B,1)`, ws.js:43543): pos 3×f32, Normale `INT_2_10_10_10_REV`, Farbe+Material 4×half, uv 2×f32. Gilt für land, far, stat, Bauwerke und Gebäude.
   - Vegetation: dasselbe Layout, aber Farbe 3×half ohne Material. uv.y trägt den Wind und die Atlas-Kachel.
   - Straße: eigenes Float32-Format mit **Stride 7** `x,y,z,lat,s,hw,flag`.
3. **Fremde Fahrbahn: das Format geht 1:1.** `sbRoad` liefert 7798 Vertices und 13 344 Dreiecke. `Os()` baut daraus sauberen Gradienten: |∇lat| = 1,000 überall, |∇s| = 0,946…1,061 (Kurve R=150, lat ±8,6). Das Original hat Ausreißer bis 5999. *Belegt.*
   **Aber** der Road-Shader ist an die Original-Strecke gebunden:
   - Randlinien nur bei 700 ≤ s ≤ 7910.
   - Haltelinien bei s = 2221,5 + 310n.
   - Doppel-Mittellinien-Zonen aus `W`, Dehnfugen aus `O`.
   - Startraster bei |uSt|+68 m, Kreuzung bei uRd.
   - Einfädel-, Tunnel- und Schmutz-Uniforms aus `ot`/`an`.
   12 main-Patches (M3–M12) schalten das hinter `SBWD` ab. Ohne `SBWD` bleibt der Shader-Text byte-gleich zum Original. *Belegt (Shader-Text und Uniform-Ausdrücke).*
4. **Neigung:** `Os()` dreht jede Normale nach +y (gemessen: 95° → ny = +0,087, 175° → +0,996). Der s-Gradient wächst mit 1/|cos θ|. Folgen:
   - Bis ~75° (|∇s| ≤ 4) ist das brauchbar.
   - 85–90° wird es numerisch heikel (∇s = 11 … 1910).
   - **Überhang, Looping, Korkenzieher und Röhren-Decke** werden falsch beleuchtet (Licht von oben). Sie gehören in die Chunk-Statik (Asphalt-ähnliches Material) oder brauchen einen weiteren Patch in `Os`.
5. **Gelände:** `Se(t)` liefert Le = 8 Teile:
   - 0–3: Streifen entlang der Strecke,
   - 4–6: 10-m-Raster,
   - 7: Fernring/Meer.
   Farbe und Biom-Gewichte werden **im Worker je Vertex** berechnet (`he`, ws.js:39308). Das Material je Quad ist `ne[argmax]` (ws.js:39446), Wasser ist Material 8 (`ze`). `sbLand(grid)` erzeugt dasselbe Format aus einem 241×241-Raster: 67 665 Vertices, 127 368 Dreiecke in 3,6 s. main `GS/YS` fügt es zu `bw.terrain` zusammen (40 Sichtteile). *Belegt.*
6. **Chunk-Statik:** Builder `pr(12)` (Statik) und `pr(11)` (Laub). Danach kommen Slices (`yr`), LOD-Indexliste (`kr` → `lx/lq`), Packen, Slice-Schranken `qb` (`_o`) und Baken `bc`. `sbChunk` liefert das komplett. 4 Kacheln mit 200 Bäumen, 20 Modellen und Bauwerks-Dreiecken ergeben 1,9 s. Über `need → Job → rx → got → MS` (gepatcht) entstehen dieselben VAOs wie im Original. *Belegt.*
7. **Bäume sind normale Dreiecke im Chunk:**
   - Stamm und Äste liegen in der Statik (Material 10 Holz), das Laub im veg-Puffer.
   - Wind wird im Vertex-Shader gerechnet (`wind(aP,fract(aU.y),uTime)`), das Blattalpha per Atlas-Textur und `discard`.
   - Schatten kommen aus dem eigenen Pass `shv`.
   - LOD entsteht nur als zweite Indexliste (lx). Es gibt **keine Instanzen und keine Impostor**.
8. **Räumliche Chunks** brauchen zusätzlich `sb={s0,s1,bb,c}`: Patch W2 schickt es mit, Patch M2 nimmt es in `MS` an. Dazu kommen 5 Slice-Grenzen und `qb` je Slice. Problem: Das Original wählt Slices **nach s-Vierteln** (`Sk`, main.js:19351–19366). Für reine Raumkacheln muss B4 die Sichtwahl auf `bb/qb` umstellen; ein Bb-Pfad existiert schon (`jE`, main.js:19501).
9. **Patch-Lage:** 16 Anker (4 × ws, 12 × main). Jeder kommt in `ref/*.min.js` genau einmal vor und **auch nach der bestehenden Remix-Kette** `src/patches.mjs` genau einmal. Die Syntax von Remix + B5 wurde geprüft. *Belegt (check_chain.mjs).*
10. **Größte Risiken:**
    - `SBWD` muss **vor** dem Laden von main.min.js stehen, weil die Shader-Templates beim Laden ausgewertet werden. Läuft das Rendern im Render-Worker, gilt das auch dort.
    - Die Uniform-Caches `fl/il/wi/sl` werden einmal gefüllt; einen Weltwechsel zur Laufzeit gibt es nicht.
    - Slices und Sichtbarkeit sind s-basiert (B4).
    - Überhänge und Loopings im Road-Pfad.
    - Kein GPU-Test: Aussehen ungeprüft.

---

## 1. Job-Typen: Erzeugung (ws) → Nachricht → Annahme (main) → Zeichnen

### 1.1 Ablauf
- `eS()` (main.js:24016) holt `Vo()` und reiht jeden Job ein: mit Workern über `fz(job,arg)`, sonst `steps.push(()=>Ko(job,arg,rx))`. Chunks kommen später über `need(c)` (main.js:24498) und `drop(c)` (24507).
- `tf()` (ws.js:43849): `onmessage({j,a})` → `Ko(j,a,post)` → `post(kind,obj,x)` baut `{k,a,n,x,sl,pk[,qb][,bc][,lx,lq],ix}`, die Puffer gehen als Transfer mit (ws.js:43864–43870). Am Ende wird `{k:"done"}` gesendet.
- `rx()` (main.js:24637–24658) verteilt nach `k`.

```js
// ws.min.js  (Dispatcher, Anfang)
function Ko(t,a,n){var e,f;if("road"==t)n("road",te());
// ws.min.js  (Jobliste)
r.push(["far"],["glows"]),r}
// ws.min.js  (Post, Zusatzfelder)
a.bc&&(e.bc=a.bc),
```

### 1.2 Tabelle der Jobs (Original, gemessen mit `probe_jobs.cjs`, Node, ein Kern)

| Job (Vo) | ws-Erzeuger | Nachricht(en) | Format | main-Annahme | Gemessen (Original) |
|---|---|---|---|---|---|
| `road` | `te()` ws.js:39084 | `road` | Float32 Stride 7 + `ix` u32 | `bw.road=Os(r)` main.js:6766 | 34 083 v, 56 246 t, 1,7 s |
| `car,k` 0–5 | `r({kind})` ws.js:~30420/30894 | `body` (+meta), `wheel` | ungepackt `{pos,nrm,col,mat,uv,idx}` | `fS()` main.js:24058 | Karosserie 66 192 v / 77 282 t, Rad 8 018 v |
| `land,t` 0–7 | `Se(t)` ws.js:39583 | `land` (x=t) | gepackt 32 B | `GS()` main.js:24572 → `YS()` 40 Sichtteile | land:0 33 440 v / 56 440 t (11 s); land:7 Fernring ±9,8 km 7 207 v |
| `br,t` 0–5 | `_e(t)`, `ao(t,j)` | `br` (j=-1 Haupt + `ni,np,cl`; j=0..4 Teile), `bv` | gepackt | `hS()` 24075, `dS()` 24096, Sicht `mS()` 24105 (Cluster-bb + Distanz) | nicht gemessen |
| `tw` | `M("wheelOf",f)` f<9 | `tw` ×9 | ungepackt | `DL[a]=Us(r)` 6913 | je ~900–1 560 v |
| `traf,i` 0–25 | `M(No[i]…)` | `traf` (+`wh`) | ungepackt | `IL()` 23924 | traf:0 13 594 v / 5 571 t |
| `far` | `To()` ws.js:42528 | `far` (+`bc`) | gepackt | `bw.far=Ps()` + `YS(…,64)` main.js:24641 | 398 436 v / 240 982 t, bbox ±7 km, 175 Baken, 12,9 s |
| `glows` | `Wa()` | `glows` `{a:Float64Array}` 8 Werte je Licht | – | `Ba` (nur erste Liste) main.js:24656 | 1 135 Lichter |
| `chunk,c` (über need) | `Qn(c)` ws.js:38272 | `stat` (+`qb,bc,lx,lq`), `veg` (+`qb,lx,lq`) | gepackt | `got()`→`MS()` 24128/24132 → `IS()` 24491 | chunk 29: stat 93 924 v / 57 909 t, veg 87 252 v / 43 626 t, 51,5 s inkl. Modell-Cache |
| `gar`, `cpk`, `rim`, `clod` | Garage, Kennzeichen, Felgen, Auto-LOD | `gin`, `cpk`, `rim`, `lb/lw` | – | Menü/Garage | nicht relevant |

### 1.3 Gepacktes Format (Uo, ws.js:43543) und Nachrichtenfelder
- 32 B je Vertex (`pk=32`):

| Bytes | Inhalt | Kodierung |
|---|---|---|
| 0–11 | pos | 3 × f32 |
| 12–15 | Normale | `INT_2_10_10_10_REV`, normiert |
| 16–23 | r,g,b,**mat** | 4 × half |
| 24–31 | uv | 2 × f32 |

  - Vegetation: Bytes 16–21 r,g,b, kein Material.
  - VAO (gemessen mit Attrappen-gl): `0:3xFLOAT@0/32 1:4xINT_2_10_10_10_REV(N)@12/32 2:4xHALF_FLOAT@16/32 3:2xFLOAT@24/32`; bei veg `2:3xHALF_FLOAT`.
- `sl`: 5 Index-Grenzen (Slices 0–3, große Modelle, Sonderfälle), erzeugt von `yr()` ws.js:32271.
- `lx/lq`: LOD-Indexliste mit eigenen Slice-Grenzen, erzeugt von `kr()` ws.js:32317.
- `qb[6]`: je Slice `{bb[x0,z0,x1,z1], t(Richtung), r(gedrehtes Rechteck), y[min,max], q(64 Höhenprofil)}`, erzeugt von `_o()` ws.js:43631. Verbraucher ist `Fk()` main.js:19417 (Licht-/Schatten-Frustum).
- `bc`: Baken-Positionen (xyz…), gesammelt in `Mr` während des Baus. Nachts blinken sie, main.js:23357–23368.

### 1.4 Upload und Zeichnen (main)
- **Upload:**
  - `Ps(a,n,ix,pk)` (main.js:6678): VAO für gepackt oder ungepackt.
  - `qs/Fs` (6694/6712): Upload in Portionen. `MS()` hat ein Byte-Budget je Frame (1 MiB × Faktor, main.js:24138) und ein Zeitbudget für `qb` (`kS`).
  - Danach setzt `MS` `s0,s1,sl,bb,qb` und `IS()` (LOD `Ds(lx)`); erst dann `h.st`/`h.vg` und `lists()`.
- **Schattenpass** (main.js:8228–8266), je Kaskade:
  - `vc.sh` für die `d.st`-Listen (Statik-Slices u. a.; Uniform `uWnd` für Stoff) und Bewegtes,
  - `vc.shv` für `d.vg` (Laub mit Blattalpha).
- **G-Buffer** (main.js:8272–8474), in dieser Reihenfolge:
  1. optional Tiefen-Vorpass `vc.stz` über `E=(t.land||[t.terrain]).concat(t.far,t.statics)` (8282),
  2. **Straße zuerst** `vc.rd`/`vc.rdl`: `t.road&&bl(t.road)` (8407),
  3. `vc.st` für E mit `uLoc=0` (8408–8427),
  4. Autos und Bewegtes mit `uLoc=1` (8428–8446), `vc.stf` (8449),
  5. `vc.vg` für `t.vegs` mit `uDt,uWnd,uLeaf` (8473),
  6. `vc.sk`.
  Programme: `vc.st=prog(gi,xi)`, `vc.rd=prog(Li,qi)`, `vc.vg=prog(Wi,_i)`, `vc.sh=prog(Hi,Gi)`, `vc.shv=prog(Vi,Ki)` (main.js:7169–7183).
- **Culling und LOD:**
  - Gelände und far: `YS` teilt die Indexliste in 40 bzw. 64 gleich große Stücke mit bb/y. `KS()` (24598) testet je Stück das Frustum (`jk/AS/PS`).
  - Chunks: `Sk()` (19351) wählt Slice o, wenn das s-Fenster `[s0+30o, s0+30(o+1)]` sichtbar ist (`win`) **und** `Fk(t,o)` zutrifft.
  - Ganzer Chunk: `Uk()` (19500) prüft `FE.own ? win(t) : t.bb ? jE(FE,t.bb) : 0`.
  - LOD-Wahl: 24496.

### 1.5 Was an Kurs-Meter s gebunden ist
| Stelle | Bindung | Fremdmodus |
|---|---|---|
| Chunk-ID c ↔ s-Bereich `c*120…+120`, `bb=OE(c)` aus Tabelle `BE` (main.js:24156–24159, 19892) | hart | M2: `sb` aus der Nachricht |
| Slice-Wahl nach s-Vierteln (`Sk`) | hart | B4 (bb-Pfad) |
| Road-Shader: `wide` (700…E-70), `xn` (q.bv+13,5), `cu` (W), `ej` (O), `mouthz` (s>8500), uSt, uRd, uMo/uMl/uMk/uMq/uMw (`ot`), uFt (`an/rn`) | Template-Konstanten bzw. Uniforms | M3–M12 |
| Gelände-Farbe `he()`: Sonderfälle nach s (Hafen, Ort, Bankett-Streifen aus `ce`) | im Worker | `sbLandColor` (nur ländlicher Zweig) |
| Bäume/Modelle: `tree()` prüft gegen die Strecke (`lr/cr/Jr/Be`); `put()` platziert über `at(s,lat)` | im Worker | `sbChunk` mit Weltkoordinaten |
| far/To(), glows/Wa(), br (ot) | Original-Welt | weglassen oder ersetzen (W3) |

---

## 2. Straße

### 2.1 Format (te(), ws.js:39084–39139; A2_road_mesh.md)
- Je Vertex 7 × f32: `x,y,z, lat (m quer, + rechts), s (m längs), hw (halbe Breite), flag`. Dazu `ix` (u32).
- Zeilen alle 2 m mit gleichem s; Quads verbinden die Nachbarzeilen.
- `flag` (Shader rd.fs.glsl:399/415):

| flag | Bedeutung |
|---|---|
| > 0,5 | `cross`: Kreuzungsplatte, lat/s-Rollen für die Ableitungen getauscht |
| 0 < flag ≤ 0,5 | Brücke: `br = clamp(4·flag)` → Dehnfugen, Brückenrand, dunkler |
| ≤ -0,5 | `kb`: Bordstein/Rinne am Rand |
| ≤ -1,5 (xk = clamp(-flag-1) ≥ 0,5) | `xk`: Zebrastreifen-Zone |

### 2.2 Os() (main.js:6766) → VAO
- Mit `WEBGL_provoking_vertex` (Bs=1) werden Vertices verdoppelt; gemessen: 2 505 von 7 798 eigenen, 11 444 im Original. Attribute:
  - loc0 pos `3f@0/28`
  - loc1 `(lat,s,hw,flag)` `4f@12/28`
  - loc2 glatte Normale
  - loc4 `vG` = (∇lat.xz, ∇s.xz) flach
  - loc5 `fN` flache Normale
- Ohne Extension: nur loc0–2, der Shader nimmt `fwidth`.
- Die Gradienten schätzt Os aus den Nachbarzeilen **in der xz-Ebene**, der Shader projiziert über `fN` (`ftq`, `gD`, rd.fs.glsl:400–401).
- Normalen werden nach +y gedreht.

### 2.3 Was der Road-Shader aus lat/s/hw/flag macht (rd.fs.glsl aus `qi`, dump_shaders.cjs)
| Element | Bedingung (Zeile) | kursgebunden? |
|---|---|---|
| Mittellinie gelb, doppelt: Band |lat| 0,045–0,145 (Brücke 0,07–0,20); in `cu`-Zonen 0,55–0,70 | 516, Farbe 524 | `cu` aus `W` (M6). Linie selbst überall |
| Randlinie weiß: |lat| ∈ [hw-0,5, hw-0,36], nur wenn `wide` | 513/517 | `wide = smoothstep(5,7,hw)·step(700,s)·step(s,E-70)` → **M3** |
| Leitlinien bei |lat| = hw/2+0,2, Strich 3,36 m alle 12 m (`fract(s/12)<.28`) | 518 | an `wide` gekoppelt (14,6 m Breite ergibt 4 Spuren) |
| schmale Straße (hw<4,5): Randlinie `weg` | 520 | nein |
| Zebrastreifen (Periode 1,1 m quer) bei flag `xk` | 525 | nein (flag) |
| Haltelinien `xn` bei s = q.bv+13,5+310n | 535–537 | **M4** |
| Startraster bei s = |uSt|+41…95 (Plätze alle 8 m, |lat| 2,3 bzw. 5,3) | 542–551 | **M8** (`SBWD.sl`; aus: großer Wert) |
| Dehnfugen `ej` aus Liste `Si=O` (nur Brücke) | 449–466 | **M5** |
| Tunnelmund `mouthz`, Bypass s>8500 | 357–393, 682 | **M7**, **M11** |
| Einfädel-/Abbiegemarkierungen (`uMo`, `uMl`, `uMq`) | 611–679 | **M9**, **M10** (Nullen allein reichen nicht: Geister bei s<~25) |
| Schmutzeinträge an Einfahrten (`uFt`, 9 Stück) | 626–640 | **M12** |
| Kreuzung `SJ,SB=uRd` | 404, 416 | **M8** |
| Flicken `patch_`, Risse, Öl, Nässe/Pfützen (`uRainK`, `uEnv`), Schnee/Frost `uFz` | 424–509, 695–742 | nein (Rauschen in s/lat/Welt) |
| Auto-Schatten `uSh/uSz` | 644–655 | dynamisch |

```js
// main.min.js – Anker (je 1×)
float wide=smoothstep(5.,7.,hw)*step(700.,s)*step(s,${"number"==typeof E?(E-70).toFixed(1):"7910."})
float xn=s-${"object"==typeof q?(q.bv+13.5).toFixed(1):"2221.5"};
Si=("object"==typeof O?O:[])      zi=("object"==typeof W?W:[])      if(s>8500.){float u=mod(s-9000.,1000.);
sl:G&&G.a>1e3?G.dir*(G.a-(G.dir>0?70:66)):0,rd:[SJ,SB],
!fl&&"undefined"!=typeof ot&&ot.length>3   !il&&"undefined"!=typeof ot&&ot.length>5   !wi&&"undefined"!=typeof ot&&ot.length>5&&(   sl||"undefined"==typeof an||(
```

### 2.4 Bedingungen für eine fremde Fahrbahn (14,6 m, Rundkurs 1,5–5 km, Stücke, Kreuzungen, Kuppen)
*Belegt (gelaufen):* Ein ovaler Rundkurs (2 004 m, Kurven R=150 mit 6 % Querneigung, Kuppe +3 m) und eine Überführung (220 m, flag 0,25, getrenntes s-Stück 5000–5220) laufen durch `sbRoad` → `rx("road")` → `Os`. Die Schlüssel sind identisch zum Original, die Gradienten sauber (s. §0.3). Mit `SBWD` ändert sich der Shader-Text nur an den gepatchten Stellen (`wide…*1.`, `xn=s-1e6`, `cu=0.`, keine Fugen, `if(s>1e9)`).
*Abgeleitet (nicht gelaufen, kein GPU):*
- **Regeln für sbRoad-Zeilen:**
  - je Zeile ein s, Nachbarzeilen verschieden;
  - lat linear quer, `hw = 7,3`;
  - Spalten mindestens bei ±(hw-0,6), ±hw und ±(hw+0,6…1,3), damit Linien und Bankettkante Stützstellen haben;
  - **getrennte Stücke: eigener s-Bereich** (Abstand > 20 m), `null`-Zeile dazwischen.
- **Rundkurs:** Die letzte Zeile verdoppelt die erste mit s+L, dort keine Verbindung. Wenn L/12 ganzzahlig ist, bleibt die Strichphase an der Naht stetig (2 004 = 167·12).
- s besser ab ~100 m beginnen lassen: Sicherheitsabstand zu Rest-Logik nahe s=0, und mit M8 liegt das Startraster bei |sl|+68.
- **Kreuzungen:** Eine Fläche hat genau ein s/lat, Überlappungen flimmern (Z-Fighting). Die Querstraße endet daher am Rand der Hauptfahrbahn. Die Original-Kreuzungslogik (`cross`-Flag, `SJ/SB`, `jZ`) gilt für **eine** Kreuzung bei s=SJ und ist mit M8 aus. Wer Kreuzungsmarkierungen will, legt eine `cross`-Platte (flag 1) mit vertauschtem lat/s an (nicht geprüft).
- **Neigung** (Messung `Os`, `custom_jobs --only main`):

| θ | 0° | 30° | 60° | 75° | 85° | 89° | 89,97° | 95° | 120° | 175° |
|---|---|---|---|---|---|---|---|---|---|---|
| ny (Os) | 1 | 0,866 | 0,5 | 0,259 | 0,087 | 0,017 | 0,001 | **+0,087** | **+0,5** | **+0,996** |
| |∇s| | 1 | 1,155 | 2 | 3,86 | 11,5 | 57 | 1 910 | 11,5 | 2 | 1,004 |

  - Steigung und Gefälle (Kuppen, Schanzen) sind bis ~75° unkritisch. Steilkurven mit Querneigung sind ebenso unkritisch, ∇lat bleibt 1, weil quer in xz gemessen wird.
  - Ab ~85° drohen Linienflimmern und Ableitungsfehler.
  - Überhänge (Looping, Korkenzieher, Röhre) bekommen falsche Normalen. Lösung A: diese Abschnitte als Statik mit Material 11/17 oder einem eigenen Asphalt-Zweig. Lösung B: Patch in `Os`, damit die Normale nicht umgedreht wird, z. B. über flag-Bit; Licht- und Schattenwege des rd-Shaders sind dann ungeprüft.

---

## 3. Gelände

### 3.1 Se(t) (ws.js:39583–39758)
- Le = 8 Teile:
  - Teile 0–3 (2 Seiten × Te=2): Streifen entlang der Strecke. Querstützstellen kommen aus `ce()`, die Abstände `pe=[0,7…49 m]` (ws.js:39465). `ie` = Querabstand je Vertex wird uv.x.
  - Teile 4–6 (Re=3): 10-m-Raster über die Strecken-bbox. Punkte weiter als 390 m von der Strecke werden gesondert behandelt (ws.js:39689–39690). Die Höhe kommt aus `ge()`, Wasser wird mit `ze()` gelegt.
  - Teil 7: zusätzlich Fernring und Meer (ws.js:39745–39758).
- Zwischenformat: 16 Floats je Vertex (pos, nrm, col, 7 Biom-Gewichte).
  - `he(x,y,z,s-Index,Seite,Abstand,Neigung)` schreibt die Farbe nach `oe[]` und die Gewichte nach `ee[]`.
  - `ve(B,S,a,b,c,d)` (ws.js:39418) macht daraus ein **Quad mit 4 eigenen Vertices**: Material `ne[argmax Σ Gewichte]`, uv.x = `ie[v]`, uv.y = 2/3.
- Farbe und Biom entstehen also **im Worker je Vertex**. Der Shader (`st`, Zweig m 9/18/19, st.fs.glsl:706–803) ergänzt Rauschen, Gras und Kies, Bankett-Zeichnung (uv.y>1,5, uv.x = Querabstand, 715–780), Reifenspuren und Schnee.
- Gemessene Material-Histogramme: land:0 {11,17,18,19}, land:4 {8,11,16,17,18,19}.
- **Wasser:** `ze()` legt Quads mit Material 8 auf Spiegelhöhe, Farbe r = Tiefenmaß (Shader: `dp=vC.r*16-7`, st.fs.glsl:606).
- **far/To()** (ws.js:42528): Fernkulisse aus Bergen (Material 9 mit uv.y>63 = Felswand-Schichten mit Baumgrenze, st.fs.glsl:643), Fernstadt (`farBlock/farTank/farStack`) und Kränen, 175 Baken. main zeichnet sie wie Gelände (YS mit 64 Teilen).

### 3.2 sbLand(grid) – gleiches Format, gleicher Shader (Prototyp)
- Eingabe:
  - `{nx,nz,x0,z0,d,h,rd,ry,wl,base,hole}`: Höhenraster;
  - `rd` = Abstand zum Fahrbahnrand (negativ = darunter);
  - `ry` = Fahrbahnhöhe am nächsten Punkt (Maske „Straßennähe“);
  - `wl` = Wasserspiegel;
  - `base` = Grundplatte bis 9 km;
  - `hole` = Löcher, z. B. für Tunnelportale.
- Ablauf:
  1. Gelände unter ebenerdiger Fahrbahn absenken (0,35–0,45 m; nicht unter Brücken, wo RY−Gelände > 1,2 m).
  2. Normalen aus zentralen Differenzen.
  3. `sbLandColor` (ländlicher Zweig von `he`, ohne s-Sonderfälle): Farbe und 7 Gewichte.
  4. Quads über die **Original-Funktion `ve`**, Wasser-Quads wie `ze` (Material 8).
  5. 8 z-Bänder → 8 `land`-Nachrichten.
- *Belegt:* 241×241 à 5 m ergibt 67 665 Vertices, 127 368 Dreiecke. Materialien: 19 = 58 300, 18 = 2 422 (Bankett nahe Straße), 8 = 6 943 (Teich). |n| 0,999…1,001, keine NaN, Indizes gültig, Schlüssel = Original. 3,6 s plus 0,27 s Maske. main: `GS` ergibt `bw.terrain` mit 382 104 Indizes, VBO 2,17 MB, 40 Sichtteile.
- *Abgeleitet:*
  - `YS` schneidet nach Dreiecksreihenfolge, die Sichtteile werden daher 1 200 × 35 m-Streifen. Besser ist eine kachelweise Reihenfolge (z. B. 8 × 5 Kacheln), dann wird das Culling wirksam.
  - Bankett-Optik (uv.x) ist nur angenähert; das Aussehen ist ungeprüft.
  - Bauwerks-Dämme und Einschnitte macht der Aufrufer im Höhenraster (wie im Prototyp, 14 m Übergang).

---

## 4. Chunk-Statik und Modellbaukasten

### 4.1 Builder und Ablauf von Qn (ws.js:38272) / Ko "chunk" (ws.js:43821–43829)
- `B=new pr(12)` (Statik: pos3, nrm3, col3, mat1, uv2) und `V=new pr(11)` (Laub: pos3, nrm3, col3, uv2). `Mr=[]` sammelt Baken.
- Danach Slices `yr()`, LOD `kr()`, `Uo(B,1)` (packen), `_o(…,c)` (qb über die Streckentangente `jo`), `bc=Mr`.
- `sbChunk` baut das nach. Unterschiede:
  - Slices **räumlich** (Viertel der Kachel; 4 = Großmodelle über die wr-Marke; 5 = Sonderfälle) über `sbSlice` und dann das **Original-`kr`**;
  - `qb` mit fester Richtung (`sbQb`);
  - Zusatzfeld `sb`.

### 4.2 Material-IDs des Objekt-Shaders (`gi/xi` → st.fs.glsl, `int m=int(vM.x+.5)` Z. 493)
Texturkoordinate `q` ist weltbezogen: xz auf Flächen mit |n.y|>0,6, sonst zy oder xy (494–511). Muster hängen also nicht von uv ab.
| m | Aussehen (Zeile) |
|---|---|
| 0 | Standard matt lackiert/Kunststoff, vertikale Schlieren, rau 0,72 (525) |
| 1 | Autolack (Livery `cLv`, Klarlack, Fresnel) (537, 1060–1095) |
| 2 | Glas: Autoscheiben und Lampengläser (Env-Reflexion; `uMask`: Scheinwerfer/Rücklicht) (557, 1111) |
| 3 | **emissiv**: Lampen, Leuchtschrift; nachts und bei Bremslicht hell (997) |
| 4 | Metall/Stahl/Chrom, z. B. **Leitplanke**, Masten (metal 0,6, rau 0,16–0,38) (570) |
| 5 | Rückstrahler/Rücklicht-Prismen (1073) |
| 6 / 7 | Atlas-Textur (uv = Atlas-Koordinate): Schilder, Werbung; 7 mit Verwitterung (578/591) |
| 8 | **Wasser** (Wellen, Tiefe aus col.r, Schaum, Spiegelung) (606) |
| 9 | Gelände/Gras nach Farbe; **uv.y>63**: Felswand-Kulisse mit Schichten und Baumgrenze (643/706) |
| 10 | **Holz / Rinde** (Maserung, Moos; Baumstämme) (804) |
| 11 | **Beton** (Fugenraster 3 m, Poren, Flecken) (814) |
| 12 | lackierter Stahl mit Rost und Nieten (0,3-m-Raster): Stahlbau, Container (879) |
| 13 | Wellblech (0,92-m-Bahnen, 2,4-m-Stöße, Rost) (896) |
| 14 | Fassade mit Fensterraster 3,1 × 3,3 m (nachts Lichter), oben Dach rau (910) |
| 15 | **Gummi/Reifen** (Flanke, Profil): Reifenstapel, Räder (936) |
| 16 | **Fels/Stein** (fbm, Risse) (946) |
| 17 | Pflaster, Gehweg, Bordstein (Raster 1,2 m; Bordsteinkante bei uv.y>1,5 & uv.x<-1) (814/839) |
| 18 | Erde/Kies-Bankett (Gras 0; Schnee-Sonderzweig 1021) (706) |
| 19 | Gras (706) |
| 20 | Fensterglas Gebäude (dunkel, spiegelnd; beleuchtete Fenster über uv/id) (957–972) |
| >20 (21, 22) | **Stoff**: Banner, Fahnen, Planen; Wind im VS (`cloth`, st.vs.glsl:106), beidseitig beleuchtet (1065) |
Asphalt-Fahrbelag gibt es **nur im rd-Shader**, nicht als Material. Für Fahrbahn in der Statik (Looping) kommt 11 (Beton) oder 17 in Frage, oder man ergänzt einen Zweig.

### 4.3 Modellbaukasten (t/lr; `M(name,…)` ws.js:34957, Cache `xa(name,key,…)` ws.js:34963)
`probe_models.cjs` hat 219 Modelle mit Standardargumenten gebaut (`out/models_a.json`, 25,5 s). Format: `{pos,nrm,col,mat,uv,idx}`, lokal +y oben, +z vorn. Liste: Name B×H×T (m) / Dreiecke.
* **Leitplanken/Absperrung/Straßenzubehör**: `guardrail` 0.44×0.82×4/258, `barrier` 0.62×0.91×4.01/312, `railing` 0.18×1.21×4.18/168, `stayRail` 0.3×1.64×4.1/138, `railEnd` 0.92×0.9×3.64/300, `bollard` 0.94×0.8×1.74/278, `bollards` 0.24×0.93×5.04/636, `barricade` 3.5×1.97×1.07/438, `cone` 0.38×0.73×0.38/116, `roadworks` 2×1.38×0.68/212, `ybuf` 2.6×1.56×2.67/140, `drain` 0.92×0.04×0.72/182, `manhole` 1×0.05×1/217
* **Zäune/Mauern/Tore**: `fence` 0.21×1.43×4.01/320, `chainlink` 0.36×2.41×12.22/632, `yfen` 0.39×3.33×12.12/240, `fieldGate` 4.3×1.82×3.21/698, `gate` 14.5×7.74×1.6/534, `yardWall` 0.6×3.3×4.3/156, `yardGate` 6.36×3.7×3.15/439, `ygate` 17.22×3.58×2.15/696, `dryWall` 0.68×1.53×4/517
* **Reifen**: `tyres` 0.8×0.8×2.25/672, `wheelOf` (nur mit Arg.)
* **Rennbetrieb/Start**: `startGantry` 25.9×11.9×2.16/5305, `startLit` (nur mit Arg.), `raceKit` 5×12.6×6.31/1630, `garageKit` 6.41×1.15×5.8/638, `garageHall` 35.6×14×23.64/115495, `garageDyno` (nur mit Arg.), `viewer` 0.58×1.56×0.76/291
* **Laternen/Licht/Signale**: `lamp` 3.43×9.6×0.45/597, `lamp2` 6.3×10.5×0.8/618, `bridgeLamp` 5.81×11.33×0.68/687, `floodMast` 3.83×30.3×3.66/1520, `neonPole` 3×6.4×0.7/744, `neonRoof` 10.3×4.22×2.4/427, `ymast` 2.55×18.84×2.55/174, `signal` 9.04×7.04×0.96/1458, `trafficLight` 10.7×9.98×1.27/1303, `pedSignal` 1.2×3.34×1.53/368, `ycctv` 1.96×6.9×0.64/114, `clock` 1.12×5.19×0.6/504
* **Schilder**: `sign` 0.62×2.95×0.26/303, `streetSign` 1.24×3.19×1.15/272, `workSign` 1.19×1.71×0.85/152, `chevron` 0.6×1.9×0.15/161, `arrow` 2.14×3.2×0.38/254, `kmPost` 0.32×1.06×0.27/101, `reflector` 0.12×1.08×0.04/48, `signGantry` 21.6×9.1×3.39/2802, `busStop` 0.98×3.2×0.33/202, `parkBoard` 2.6×2.46×0.6/209, `mileStone` 0.46×1.02×0.27/130, `adPillar` 1.83×4.4×1.92/550, `ysign` 4.76×3.8×0.29/180
* **Banner/Werbung/Stoff**: `billboard` 14.24×13.62×5.5/1999, `billboard2` 18.24×15.33×5.67/2532, `windsock` 0.63×6.06×2.56/193
* **Gebäude**: `waterTower` 8.3×18.24×9.21/4082, `shed` 16.1×6.83×19.55/3643, `silo` 10.01×15.55×5.57/5190, `warehouse` 41.5×12.3×28.39/7359, `tank` 16.04×11.95×15.08/4626, `office` 12.26×11.3×8.53/3946, `shop` 13.55×16.5×12.24/3361, `arcadeBlock` 30×15.3×14.1/6789, `tower` 19.75×71.84×15.6/5554, `mall` 72×25.6×64/19945, `kiosk` 3.6×3.35×2.9/794, `cafe` 7.7×2.55×2.6/1525, `gatehouse` 10.3×5.4×9.64/1849, `barn` 22.31×17.6×19.9/3404, `farmhouse` 9.9×10.3×10.14/3160, `cabin` 8.8×6.42×8.04/1937, `villa` 20.9×10.8×19.7/1552, `diner` 18.09×6.5×9/2894, `gasStation` 19.64×7.6×19.13/2714, `domeHall` 71.68×35.52×82.84/12938, `elevator` 16.71×25×20.56/2983, `lookout` 6×4.66×5.5/1053, `picnicShelter` 5.8×3.31×4.57/813, `busShelter` 2.05×3×5.83/645, `phoneBox` 1.03×2.66×1.03/468, `stall` 3×2.47×2.2/447, `ytshed` 70.37×11.85×28.11/4163, `yhbay` 60.28×25.1×39.25/2674, `ycold` 58.28×14.68×27.81/3538, `ywshop` 39.1×10.9×17/2024, `yfuel` 11.58×6×12.03/994, `ypcab` 9.64×5.84×4.27/1587, `ytfarm` 29.6×12.8×32.8/2311, `ysilo` 39.48×21.17×6.99/1423, `ystock` 28.9×9.42×10.92/911, `d3Tower` 6.41×17.52×5.62/1595, `d3Ruin` 8.9×7×5.58/717, `d3Chapel` 4.25×8.3×7.72/929, `d3Bothy` 6.46×5.27×3.8/1310, `d3Fold` 7.31×2.69×7.35/516, `radioTower` 51.6×66×51.6/3408, `farBlock` 31×12.2×20.7/239, `farTank` 18.27×11.92×16.83/275, `farStack` 7.52×7.8×49.7/108
* **Industrie/Hafen**: `pumpjack` 4.06×7.68×10.86/2283, `containers` 2.61×5.2×24.85/3663, `crane` 76.54×59.8×23.2/6034, `stsCrane` 76.58×61.9×28/8399, `yrtg` 25.44×20.63×11.4/1270, `straddle` 5.94×14.9×12.32/3319, `reachStacker` 12.2×9.56×11.06/2455, `forklift` 1.26×3.1×3.64/1642, `pipeRack` 3×2×6.52/1292, `manifold` 8.74×11×12.66/2073, `tug` 9.48×12.7×28.4/1640, `ship` 36.56×36.17×201.05/8897, `quay` 1.81×9.4×4/48, `pier` 5.61×11.01×22.61/1239, `ycont` 2.54×2.6×12.24/966, `yspr` 3×2.2×12.44/368, `ytrl` 2.82×4×12.28/801, `yclut` 4.2×1.31×2.4/108, `ypost` 0.4×0.98×0.32/68, `ypl` 1.2×0.79×1/53, `yrope` (nur mit Arg.), `ycb` (nur mit Arg.), `yrfg` (nur mit Arg.), `turbine` 66.66×118.45×12.77/526, `rotorOf` 66.66×71.73×3.5/306, `windpump` 6.18×12.09×4.75/1061, `transformer` 3.4×9.01×1/953, `pallets` 4.94×1.15×1.19/1153, `reels` 3.66×2.32×4.57/913, `anchor` 1.96×2.72×1.74/276, `buoy` 2.34×3.05×2/206
* **Brücken/Masten**: `truss` 18.76×12.42×60.5/20789, `span` 17.88×2.33×50.04/1636, `bent` 17.24×17.95×2.8/1419, `abut` 42.07×9.8×9.32/732, `stayTower` 25.18×87.5×6.12/4394, `stayCables` 17.4×58.08×90.69/1728, `pylon` 18.64×38.02×9.3/6100, `pole` 5.53×11.13×1.21/1508
* **Fahrzeuge**: `sedan` 2.22×1.47×4.74/6948, `hatch` 2.22×1.5×4.24/6937, `suv` 2.41×1.82×4.9/7283, `van` 2.58×2.66×6/7479, `pickup` 2.46×1.92×5.74/7032, `boxTruck` 2.75×3.63×8.21/10060, `semi` 3×4.07×18.2/20089, `tanker` 3×4.26×18.18/17318, `farmTractor` 2.36×2.85×4.05/1172, `dumpTruck` 3.76×4.33×8.6/1096, `scooter` 0.69×1.27×1.88/765, `bicycle` 0.54×1.04×1.71/465, `wagon` 3.8×4.05×16/2216, `rowboat` 1.36×0.56×3.6/124, `ytrac` 2.6×3.3×5.26/855, `hayWagon` 2.64×2.69×7.05/828, `boatTrailer` 2.34×1.49×6.51/648, `skipWagon` 1.43×1.89×5/349, `mover` 12.9×1.57×7.35/50, `plough` 1.66×1.12×3.65/350
* **Fels/Holz/Natur**: `outcrop` 3.61×2.43×3.13/286, `stump` 2.01×0.76×1.35/219, `logs` 5.42×2.12×2.44/546, `woodPile` 1.24×1.35×4.81/644, `quarry` 11.4×12.63×25.89/3425, `quarryKit` 14×8.4×11.3/1560, `rockNet` 2.76×3.61×4.21/293, `hay` 1.7×1.47×1.85/172
* **Stadtmöbel/Deko**: `hydrant` 0.42×0.8×0.4/576, `dumpster` 3.06×1.37×2.02/507, `bench` 1.8×0.99×0.76/256, `bin` 0.63×1.22×0.66/296, `planter` 3.07×1.48×1.08/376, `bikeRack` 3.44×1.04×1.82/1174, `fireEscape` 4.44×12.4×1.15/1178, `balcony` 3.06×1.99×1.12/431, `utilBox` 1.4×1.47×0.55/237, `fountain` 8.8×3.75×8.8/988, `statue` 4.16×5.07×3.79/1072, `meter` 0.22×1.46×0.16/259, `mailbox` 0.22×1.42×0.58/95, `scarecrow` 1.97×2.18×0.72/280, `picnic` 1.8×0.77×1.68/196, `postBox` 0.52×1.44×0.56/236, `newsBox` 1.1×1.34×0.46/386, `vending` 0.95×1.9×0.84/188, `treeGuard` 1.5×5.02×1.5/370, `treeGrate` 1.6×0.1×1.6/210, `crates` 2.41×1.83×1.35/620, `lifebuoy` 0.92×2.16×0.29/256, `ropeCoil` 1.41×0.27×0.91/336, `nets` 5.35×1.96×1.46/389, `piles` 2.49×3.03×0.42/338, `trough` 2.8×1.3×1.28/281, `drums` 2.46×1.01×1.25/870, `hives` 3×1.8×0.66/651, `pivot` 4.9×4.38×40.15/1336, `dtCall` 0.5×3.22×0.37/316, `dtGrit` 1.24×2.28×1.26/214, `dtTrail` 1.8×3.15×1.38/620, `dtHide` 2.68×6.16×3.12/784, `dtFeed` 3.48×2.71×2.12/452, `dtBeat` 2×2.8×0.72/318, `dtChurn` 1.9×2.2×1.6/727, `dtBales` 4.21×1.77×5/1716, `dtCairn` 1.58×1.47×1.54/238, `dtCamp` 4.4×1.35×3.56/252, `dtStile` 1.34×2.5×1.61/399, `dtSub` 2.8×2.6×2.57/702, `d2Lite` 2.3×7.23×2.95/1025, `d2Blast` 1.16×3.42×0.63/482, `d2Marsh` 2.63×2.87×2.26/484, `d3Trail` 6.05×3.72×1.9/424, `shrine` 0.95×2.36×0.92/311, `ctrlBox` 1.08×1.64×0.59/204
* **Sonstige**: `farCrane` 76×65.7×22/461, `vgr` (nur mit Arg.)
* Mit Argumenten (`probe_models.cjs args`, `out/models_args.json`):
  - `raceKit` [0..4,x]: 5 Teile, 376–1 630 t;
  - `startGantry` [24] 25,9 × 11,9 × 2,2 m / 5 305 t;
  - `tyres` [1] 0,75 × 0,8 × 0,77 / 224 t, [2] / 448 t;
  - `guardrail` [1] 1-m-Stück / 118 t (Mat 4);
  - `fence` [1].
  - `startLit` braucht weitere Argumente.

### 4.4 Platzier-API (ws.js)
| Funktion | Zweck |
|---|---|
| `wr(B,m,x,y,z,yaw,scale,atlas,tint)` (32207, Transformation ab 32236) | **Kern.** Lokal +z (vorn) wird Welt (sin yaw, 0, cos yaw): X = x+cos·lx+sin·lz, Z = z−sin·lx+cos·lz. Skala gleichmäßig, Normale mitgedreht. `atlas` = Atlas-Rechteck für Mat 7 (Schilder), `tint` = Farbmultiplikator [r,g,b]. Bei aktivem `Mr` Baken (`xr`); große Modelle bekommen die Slice-Marke `mk` (Slice 4). *Belegt im Prototyp.* |
| `put(B,m,s,lat,yaw,scale,uv,col,dy,c)` (35053) | s-basiert: `at(s,lat)` → Weltpunkt + Kurs. Schiebt das Modell aus der Fahrbahn (Fußabdruck `ka`, +0,55 m), Kollision `ya`, Höhe `we(x,z)`, dann `wr`. |
| `tn(s,lat,name,yaw,args,…)` (35509) | Liste `Ja` der s-Platzierungen (z. B. raceKit bei s 38–77) |
| `La`, `qa`, `Fa`, `box`, `Ar/Tr` (35016, 35136, 35145, 32348, 32397/32436) | Reihen/Streuung entlang s, Box-Primitive (gedreht), Rohr/Zylinder |
| `xa(name,key,…args)` | Modell-Cache je Job; wird in `Ko` am Ende geleert |
**Für Stuntbahn:** `wr` mit Weltkoordinaten. yaw im Bogenmaß; F&F-vorn = (sin yaw, cos yaw) in x/z, den klassik-Gierwinkel gegebenenfalls in Vorzeichen und Achse angleichen. Die s-basierten Helfer (`put/La/qa/Fa`) brauchen die F&F-Strecke (`at`, `we`) und passen nicht.

### 4.5 Bäume im Original
- Verteiler `tree(B,V,rng,x,z,Typ,Skala,lod)` (ws.js:33996). Er prüft gegen die Strecke (`lr/cr/Jr/Be`), nimmt die Höhe aus `we`, verzweigt nach Typ (Tabelle) und weicht danach mit `ra()` vor Nebenstraßen aus.
- **Draw-Pfad:** Stamm und Äste als Dreiecke in der Statik (Material 10), Laub in `V` (pr(11), Atlas-Kachel über uv, Windgewicht = `fract(uv.y)`).
  - Gezeichnet mit `vc.vg` (Wind im VS, vg.vs.glsl:47/63–72; Alpha-Test `leafA`+`discard`, vg.fs.glsl:328–329).
  - Schatten über `vc.shv` (main.js:8255).
  - LOD = zweite Indexliste aus `kr` (Prototyp: 9 796 statt 10 208 Laub-Dreiecke in Kachel 1034).
  - Keine Instanzierung, keine Impostor (im Code nicht gefunden).
- `sbTree` = derselbe Verteiler ohne Streckenprüfungen, mit expliziter Höhe. *Belegt* (`probe_trees.cjs`, lod 0, Höhe/Ø in m, Dreiecke Statik/Laub, Summe bei lod 2):

| Typ | Funktion | Höhe | Ø | t Statik | t Laub | t lod 2 |
|---|---|---|---|---|---|---|
| 0 | Br | 14.22 | 10.5 | 254 | 552 | 128 |
| 1 | Or | 19.62 | 9.93 | 402 | 434 | 130 |
| 2 | Br | 7.29 | 9.81 | 292 | 694 | 128 |
| 3 | _r (Busch) | 1.96 | 3.32 | 0 | 68 | 18 |
| 4 | Hr (Gras) | 0.61 | 0.83 | 0 | 6 | 6 |
| 5 | jr | 16.31 | 3.91 | 140 | 698 | 84 |
| 6 | Br | 15.48 | 16.44 | 212 | 572 | 128 |
| 7 | jr | 10.44 | 8.45 | 223 | 520 | 76 |
| 8 | _r (Busch) | 1.36 | 2.41 | 0 | 56 | 18 |
| 9 | Hr+Sr (Büschel) | 1.2 | 2.18 | 0 | 32 | 16 |
| 10 | Br | 13.17 | 6.71 | 154 | 292 | 128 |
| 11 | Br | 20.98 | 7.04 | 160 | 340 | 110 |
| 12 | Br+Dr | 7.9 | 11.49 | 258 | 350 | 122 |
| 13 | Br | 12.11 | 16.21 | 278 | 736 | 128 |
| 14 | Br | 14.13 | 11.38 | 206 | 372 | 124 |
| 15 | Br | 8.22 | 6.38 | 146 | 184 | 86 |
| 16 | Or(…,1) | 26.69 | 8.85 | 408 | 454 | 130 |
| 17 | Br | 13.74 | 4.01 | 160 | 288 | 98 |
| 18 | Br | 9.49 | 4.14 | 268 | 0 | 50 |
| 19 | Br | 4.21 | 4.97 | 140 | 308 | 128 |
| 20 | Br | 2.62 | 3.2 | 164 | 248 | 74 |
| 21 | Br | 1.58 | 2.02 | 78 | 100 | 100 |
| 22 | aa | 0.8 | 1.95 | 0 | 46 | 18 |
| 23 | aa | 0.41 | 1.84 | 0 | 72 | 32 |
| 24 | aa | 2.38 | 1.67 | 48 | 12 | 12 |
| 25 | aa | 2.65 | 2.78 | 0 | 28 | 14 |
| 26 | aa | 0.61 | 0.81 | 0 | 16 | 10 |
| 27 | aa | – | – | – | – | (leer mit Standardargumenten) |
| 28 | aa | 1.36 | 1.64 | 22 | 84 | 40 |
| 29 | aa | 1.26 | 0.96 | 0 | 12 | 10 |
| 30 | aa | – | – | – | – | (leer mit Standardargumenten) |
| 31 | aa | 1.05 | 8.47 | 58 | 10 | 68 |
| 32 | aa | 0.43 | 0.97 | 60 | 0 | 60 |
| 33 | aa | 0.71 | 1.44 | 12 | 42 | 30 |
| 34 | aa | 1.1 | 0.67 | 0 | 10 | 8 |
| 35 | aa | 0.72 | 2.53 | 0 | 56 | 18 |
| 36 | aa | 1.17 | 0.94 | 0 | 24 | 10 |
| 37 | aa | 1.99 | 1.31 | 0 | 40 | 18 |
| 38 | aa | 0.58 | 1.93 | 0 | 14 | 8 |

### 4.6 Räumlicher Chunk: was zusätzlich nötig ist
- `sb:{s0,s1,bb,c}`: W2 schickt es mit, M2 übernimmt `s0/s1/bb` in `MS` (sonst `c*120` und `BE`-Tabelle).
- `sl` (5 Grenzen) und `qb` je Slice; Bedeutung bisher **s-Viertel** (`Sk`). Bei Raumkacheln ist die Slice-Wahl entweder auf `qb[o].bb` umzustellen (B4) oder s0/s1 je Kachel aus der nächsten Kurs-Position zu bilden (Prototyp: Kachel-Fenster 120 m).
- `lx/lq` (LOD) über das Original-`kr`; `bc` (Baken; leer, solange kein Modell `Mr` füllt).
- Chunk-IDs ab 1000 (`SBW.C0`), damit es keine Kollision mit Original-Chunks (0…~66) gibt. `need(c)` mit Daten in `SBWD.chunks[c]` startet den Job `sbchunk` (M1); `iS[c]`/`got`/`drop` bleiben unverändert.
- Alternative (abgeleitet): Der Brücken-Pfad `br` hat schon **räumliche Cluster** (`cl`: bb, Indexbereich, Sichtdistanz D; `mS()` main.js:24105). Er hängt aber an `ot[t]` (s0/s1/bb über `UE`).

---

## 5. Autos
- `Ko("car",k)` → `r({kind:k})` (Auto-Baukasten, module.exports ws.js:30894) → `body` mit `meta` (wheelR, wheels, size, roofZ …) und `wheel`. main `fS()` (24058), Menütabelle `CARS` (main.js:8786), Ersatzmaße `Wl` (8795).
- Gemessen (`probe_models.cjs cars`, `out/cars.json`; Länge, Breite, Höhe aus der Geometrie-bbox inkl. Spiegel; Radstand und Spur aus `meta.wheels`):

| k | Name | Länge | Breite | Höhe | Radstand | Spur | Rad-Ø | Radbreite | Karosserie v / t | Rad v / t |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | KESTREL GT | 4.3 | 2.18 | 1.34 | 2.63 | 1.53 | 0.686 | 0.249 | 66192 / 77282 | 8018 / 7192 |
| 1 | PIER NINE | 4.26 | 2.1 | 1.15 | 2.5 | 1.458 | 0.67 | 0.255 | 63174 / 75598 | 7430 / 6688 |
| 2 | MARLOW S | 4.95 | 2.19 | 1.36 | 2.95 | 1.546 | 0.69 | 0.255 | 67508 / 79978 | 7850 / 7048 |
| 3 | PACIFICA X | 4.67 | 2.22 | 1.51 | 2.74 | 1.568 | 0.75 | 0.265 | 70902 / 81742 | 7430 / 6688 |
| 4 | DOCKHAND | 4.79 | 2.23 | 1.22 | 2.72 | 1.561 | 0.71 | 0.29 | 65746 / 77870 | 7220 / 6508 |
| 5 | HAULAWAY | 4.89 | 2.27 | 1.68 | 2.85 | 1.575 | 0.8 | 0.285 | 68616 / 79790 | 7262 / 6544 |
- 63–71 k Vertices je Karosserie: als eigenes `movers`-Objekt (uLoc=1) zeichnen. In der Statik ist das zu teuer, und die Modelle `sedan…semi` des Baukastens (6,9–20 k t) sind die Verkehrsvarianten.

---

## 6. Prototyp `custom_jobs.cjs` und `patches.json`
- **Aufbau:** Teil 1 = Prelude-Funktionen (laufen im ws-Text über Patch W0): `sbRoad`, `sbLand`, `sbLandColor`, `sbChunk`, `sbTree`, `sbSlice`, `sbQb`, `sbHg`, `sbGlows`, `SBK`, `SBJ`, `SBN`; globale Namen `SBW`, `SBWD`. Teil 2 = Prüfstand:
  1. Patches auf Kopien anwenden, Trefferzahl prüfen, `vm.Script`-Syntax prüfen.
  2. ws laden, `tf()` mit postMessage-Fänger starten.
  3. Jobs mit synthetischen Daten schicken.
  4. Funktionen aus dem **gepatchten main** (`rx, GS, YS, got, MS, IS, NS, need, drop, …`, mit acorn ausgeschnitten) mit Attrappen-gl laufen lassen.
- **Lauf** `nice -n 10 node --max-old-space-size=700 ff/proto/B5/custom_jobs.cjs --write-patches --json ff/proto/B5/out/run_all.json` → exit 0, **16,4 s, RSS 204 MB** (ws-Laden 8,2 s). Log in `out/run_all.log`.

| Job | Ergebnis (belegt) | Prüfsumme a / ix (md5, 12 Zeichen) | Zeit |
|---|---|---|---|
| sbroad (Oval 2 004 m + Überführung 220 m) | 7 798 v, 13 344 t; x ±424, y 1,7…21,1, lat ±8,6, s 2900…5220, hw 7,3, flag {0: 7 119, 0,25: 679} | 0fb55fb34a0b / cc46b09dc27a | 14 ms |
| sbland (241², 5 m, Teich) | 8 Teile, 67 665 v, 127 368 t; Mat {19: 58 300, 18: 2 422, 8: 6 943} | Teil 0: a0946119531d / 2d6f06f4ca4e | 3,6 s |
| sbchunk ×4 (je 50 Bäume + 5 Modelle, Pfeiler/Träger/Geländer) | stat 43 374 v / 35 982 t (LOD 17 332), veg 75 628 v / 38 018 t (LOD 36 792); Schlüssel = Original + `sb` | 1034 stat 256fb4d6357d / c91c6e7684c6 | 1,9 s |
| sbglows (lamp, floodMast, raceKit) | 45 Lichter, Schlüssel = Original | – | 72 ms |
| main-Annahme | `rx("road")` 40 032 Indizes; `land`×8 → `bw.terrain` 382 104 Indizes / 40 Teile; `need(1034…1045)` → Job `sbchunk` → `MS` → `iS[c].st/.vg` mit s0/s1/bb aus `sb`, qb 4, LOD; Uniform-Caches mit SBWD gefüllt (-1e5 bzw. 0), ohne SBWD Original-Logik; `Vo()` mit SBWD → `sbroad … sbland … sbglows` (br weggelassen) | – | – |

- **patches.json** (16 Einträge `{id,file,find,replace,count,zweck}`):

| ID | Datei | Wirkung |
|---|---|---|
| W0 | ws | Prelude |
| W1 | ws | Ko-Zweige |
| W2 | ws | Feld `sb` im Post |
| W3 | ws | Vo → SBJ |
| M1 | main | need → SBN |
| M2 | main | MS übernimmt `sb` |
| M3–M7 | main | Shader-Templates |
| M8 | main | Frame `sl/rd` |
| M9–M12 | main | Uniform-Caches |

  Alle prüfen `"object"==typeof SBWD&&SBWD`: ohne `SBWD` ist das Verhalten wie im Original (Shader-Text byte-gleich, belegt). `check_chain.mjs`: Anker ref 1× und nach `src/patches.mjs` 1×, Syntax Remix + B5 + `stunt_ws.js` ok.
- **Nutzung** (abgeleitet):
  1. `SBWD={road:{rows|f,cols,brk}, land:grid, chunks:{id:daten}, glows:[…], rd:[-1e5,-1e5], sl:<Startraster>, O:[], W:[], noBr:1, far:0|undefined}` **vor** main.min.js setzen. Im Hauptthread und gegebenenfalls im Render-Worker (B4) setzen; die Welt-Worker bekommen alles über die Job-Argumente.
  2. Chunks über `need(id)` anfordern; Sichtbarkeit und Streaming regelt B4.

## 7. Offene Punkte und Risiken
- **Kein GPU-Lauf:** Linienbild, Bankett, Laub und Licht sind nicht angesehen. Die Formate und die Annahme sind belegt, die Optik nicht.
- **s-gebundene Sichtwahl** (`Sk`, `win`, `Uk`) gegenüber räumlichen Kacheln: B4.
- **Ladezeitpunkt:** M3–M7 wirken nur, wenn `SBWD` vor der Auswertung der Shader-Templates existiert. M9–M12 cachen einmalig, ein Weltwechsel braucht `fl=il=wi=sl=null` (nicht gepatcht).
- **Looping und Überhang** im rd-Pfad: falsche Normale (gemessen). Sie gehören in die Statik oder brauchen einen `Os`-Patch.
- Leitlinien bei hw/2+0,2 gehören fest zu den Randlinien. Für eine Rennbahn ohne Spuren ist ein Zusatzpatch nötig (Anker `step(fract(s/12.),.28)*wide` ist 1×).
- `sbTree`-Typen 27 und 30 bleiben mit Standardargumenten leer. Typ 12 baut zuerst einen Wegwerf-Baum (nur für die Zufallsfolge), dann `Dr(…)`; der Zweck ist nicht geprüft.
- `probe_trees.cjs` hat im eigenen Verteiler einen Fehler gefunden: ein dangling `else` ließ die Typen 4 und 10–38 leer. Der Fehler ist behoben, alle Messwerte oben stammen aus dem korrigierten Lauf.
- `sbChunk` ruft Original-Helfer mit `we` = Höhenraster der Kachel auf (`hg`); ohne `hg` würden sie die F&F-Geländehöhe nehmen.
- Laufzeit im Browser-Worker nicht gemessen. Node: 0,3–0,8 s je 120-m-Kachel mit 55 Objekten; der Original-Chunk 29 brauchte 51 s mit Modell-Cache.
