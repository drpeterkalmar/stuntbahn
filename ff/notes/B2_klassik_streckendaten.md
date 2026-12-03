# B2 – klassik-Streckendaten renderer-unabhängig (Stuntbahn klassik 0.22.0, Branch `sb2`)

Stand 03.12.2026. Werkzeug: `ff/proto/B2/dump.mjs` (Node, ohne Browser, ohne three.js). Statistik-Dateien der Läufe:
`ff/proto/B2/out/*.stats.json`. Kennzeichnung: **[belegt]** = von `dump.mjs` bzw. `grep` tatsächlich ausgegeben;
**[abgeleitet]** = aus dem Code gelesen, nicht ausgeführt. Belege als `Datei:Zeile` (Pfade relativ zu `src/`, sonst ausgeschrieben).

---

## 0. Kernaussagen

1. **Alle Streckendaten entstehen three-frei in `src/track/*`.** `buildTrack(layout)` (track/build.js:252) liefert reine JS-Objekte
   und TypedArrays: Fahrlinie mit Rahmen (`track.line`), Render-Geometrie je Material × 200-m-Chunk (`track.batches`),
   Kollisions-Dreieckssuppe (`track.col`), Gelände (5-m-Höhenraster 289² + Höhenfunktion), Bäume, Tore, Sprünge, Formen.
   **[belegt]** 0 von 145 `import`-Zeilen in `track/ physics/ ai/ core/` verweisen auf `three`, `gfx/` oder `ui/`;
   `dump.mjs` baut 7 Strecken + Baustein-Galerie in Node (Bau 0,4–2,1 s, RSS ≤ 252 MB).
2. **three.js beginnt erst in `gfx/world.js`** (`geo()` world.js:14–24 macht aus jedem Batch eine `BufferGeometry`). Auch die
   übrigen Planungen sind reine Rechnung und ohne Renderer aufrufbar: Deko/Kulissen (track/deco.js:79, kulisse.js:49,
   kulisse2.js:47), Tunnel-Läufe/Portale (track/tunnel.js), Vertex-AO (track/vao.js:106), Minikarte (track/kartegeo.js:39),
   Startaufstellung (game/rennfeld.js:40). **[belegt]** `dump.mjs` ruft planDeco, tunnelLaeufe, portalFront, portalGelaende,
   karteArten, startRaster, farLift in Node auf.
3. **`aRoad` ist kein globales s.** `aRoad = (x, hw + 100·Typ, z, md)` (build.js:476–480): x = Querlage in m, **rechts positiv**,
   relativ zur Mitte des gebauten Fahrbahn-Bands; y = halbe Breite + 100 × Typ (0 normal, 1 Start-Stück, 2 CP-Stück, +10 schmal);
   **z = Bogenlänge ab Anfang des jeweiligen Stücks** (`v = sAlong + info.sBase`, build.js:453–455, 473, 495; Sprunglücken
   nicht mitgezählt); w = md = Längsabstand zur Start-/CP-Linie (m) bzw. 999. **[belegt]** z beginnt in allen Stücken aller
   7 Strecken bei 0 (16/16 … 87/87) und stimmt nur im Start-Stück mit der Bahnmeter s überein: 98,4–99,8 % der Fahrbahnpunkte
   weichen um > 1 m ab.
4. **F&F-Straßenvertex (x,y,z,lat,s,hw,flag) ist vollständig herstellbar.** lat = −aRoad.x (F&F: links positiv), hw aus aRoad.y,
   s rechnet `dump.mjs` je Eckpunkt nach: Stück über das bitgleiche Kollisionsdreieck (`opt.tagCol`), dann Projektion auf
   `track.line` im Linienbereich des Stücks (Rückfall über die Längskoordinate f bei „Röhre mit Wand“ und .TRK-Korkenzieher).
   **[belegt]** in 7 Strecken 0 unsichere Zuordnungen, kein Dreieck mit s-Spanne > 20 m; größte s-Spanne innerhalb eines
   Dreiecks 4,4–6,5 m (≈ Stützpunktabstand).
5. **Flach/steil (Grenze 15°) [belegt]:** steil sind 35–62 % der Fahrbahn-Dreiecke – Looping/Korkenzieher bis 179°
   (kopfüber), Steilwand 68°, Steilkurven 28–32°, Spirale 20–21°, aber auch die **Kuppe (17°)** und .TRK-Straßen auf Hängen
   (18°). Bodenwellen (knapp 15°), Wellen (13°) und Gelände-Steigungen (≤ 13°) bleiben flach.
6. **Befahrbar ≠ „Fahrbahn“ [abgeleitet]:** Schanzen-Rampen (MAT.METAL, Profil `ramp` build.js:203–210), Randsteine (KERB) und
   Röhrenwände/Halfpipe (CONCRETE) haben Kollision, aber kein `aRoad` → sie liegen im Export bei den Bauwerken.
7. **Sprunghindernisse und .TRK-Szenerie sind fertige Dreiecke [abgeleitet; PAINT/GLASS-Zahlen in 3B belegt]** (MAT.PAINT mit Vertexfarbe + GLASS, obstacles.js:41–60,
   scenery.js:24–60), keine Platzierungslisten; nur der Variantenname steht in `jumps[].obstacle`. Bäume, Deko, Kulissen,
   Zuschauer sind dagegen Platzierungen (x/z/rot/s/v).
8. **Wasser ist keine Physik:** `terrain.waters` = Rechtecke mit Höhe (build.js:872–875, gelaende.js:607–613, trkterrain.js:133),
   gelesen nur von Grafik, Kamera (game/cinecam.js:75) und Platzierung (track/deco.js:103, build.js:963); die Physik kennt
   nur das Höhenfeld (Grube) und den Crash „Zu kurz“/„Abgestürzt“ (game/race.js:628–648) [abgeleitet, per grep].
9. **Selbstkreuzungen [belegt]:** flache und Gelände-Zufallsstrecken nur innerhalb der Spirale (sie überquert sich selbst,
   Δy 6 m); 3D-Strecke 4711-2-3dp genau 1 Überführung (= `meta.crossings` 1 des Generators); Demo und sam-001 keine.
10. **Exportformat umgesetzt** (`dump.mjs --export x.json|x.sbx`): JSON mit Base64-Feldern oder Binär + JSON-Kopf;
    2,8–7,8 MB je Strecke (JSON, 0,2–0,8 s), Demo als SBX 2,1 MB (0,09 s); **[belegt]** jeder Export wird zurückgelesen und geprüft
    (Längen, Indizes < nv, s ∈ [−1, Länge], alle „flach“-Dreiecke mit Normale nach oben) – 7/7 (+ Galerie) ohne Fehler.

---

## 1. Datenmodell

### 1.1 Koordinaten und Grundmaße [abgeleitet]

* Rechtshändig, **y oben, x Ost, z Süd** (Richtungen d: 0 O, 1 S, 2 W, 3 N; rechts = d+1; defs.js:99–100). F&F: y oben,
  +lat links in Fahrtrichtung (ff/notes/A1_track_core.md:12, 36); klassik B = T×N zeigt nach rechts → lat(F&F) = −x(klassik).
* Raster 30 × 30 Felder (defs.js:2), **TILE = 40 m** (20 m × WORLD_SCALE 2; defs.js:9–21), Feldmitte `tileX(i) = (i−15)·40+20`
  (defs.js:103), Welt ±600 m (WORLD_HALF defs.js:97).
* **ROAD_HW = 7,3125 m** (4,5 × 1,25 × 1,3; defs.js:29–38) → 14,6 m Fahrbahn; Ebene LEVEL_H 6 m (Importe 5 m, trkimport.js:11);
  Fahrbahn 0,06 m über Grund (ROAD_Y defs.js:96); Stunt-Maßstab 1,6 (Importe 1; defs.js:46–52, trkimport.js:228).

### 1.2 Layout-Quellen (Eingabe von buildTrack)

| Quelle | Funktion | Beleg |
|---|---|---|
| Zufall flach | `generate(seed, diff, opts)` → `flatBuild` (Rechteck-Rundkurs, Ausbeulungen, Stunts in Geraden, Checkpoints) | track/generator.js:149–166, 168–325 |
| Version „p“ (gv 3, Spiel-Standard) | `pflichtSuche` über Anläufe, seltene Original-Elemente zerlegt (`zerlegeSelten`) | generator.js:156–163, defs.js:85–93 (GEN_V = 3) |
| 3D / Hochstraße | `generate3d` (Schlüssel `…-3dp`) | generator3d.js:124–143 |
| Gelände | `generateGel` (Schlüssel `…-gp`) | generatorG.js:104–121 |
| Optionen je Art | `genOpt(mode, variant, gv)` | track/pruefung.js:9 |
| Strecken-Code | `${seed}-${diff}-p` / `-3dp` / `-gp` | generator.js:323, generator3d.js:140, generatorG.js:117 |
| .TRK-Import | `parseTrk(bytes)` → `trkToLayout(trk)` → `{pieces, decor, scenery, trk:{terr,horizon}, levelH 5, seed, stuntScale 1, meta}` | track/trk.js:70, trkimport.js:143–237 (Layout 227) |
| Sammlung | `assets/sammlung.bin` = 250 × 1802 Byte .TRK, `sammlung.json` spaltenweise (id `sam-001` …) | game/sammlung.js:17–24, 94–98 |
| Demo | `demoLayout()` (Rechteck mit Looping, Schanze, 2 CP) | generator.js:390–400 |
| Galerie | `galleryLayout()` (offene Baustein-Galerie „jedes Element einmal“ inkl. 3D-Teile; ohne n33-Hindernisse zigzag/tube_wall) | generator.js:416–440 |

Ein Layout-Stück ist `{type, i, j, d, m, lvl, h1?, …}` (Typ, Feld, Einfahrtsrichtung, Spiegelung/Kurvenrichtung ±1, Ebene an
Ein-/Ausfahrt; Sonderfelder z. B. `g`, `tilt0/1`, `surf`, `cp`, `sub`, `obst`, `sel`). Belegte Felder: `pieceCells`
(pieces.js:438–447).

**Spiel-Ablauf [abgeleitet]:** main.js:508–531 erzeugt das Layout, zeigt es sofort (`loadTrack`, main.js:713–764 →
`prepare` verify.js:13–19 → `buildWorld` main.js:728) und prüft im Worker mit dem Autopiloten (pruefung.js:12–18,
verify.js:57–69). Scheitert er, wird das Element entschärft (`defuse`, generator.js:366–387) und neu gebaut.
**[belegt]** `--verify` für die 5 Zufallsstrecken: alle ok, **0 Entschärfungen** (simulierte Autopilot-Zeit `ev.time`,
verify.js:64: 51 / 68 / 153 / 89 / 85 s) – die gezeigte Strecke ist hier also die generierte.

### 1.3 `buildTrack(layout, opt)` → Track-Objekt (track/build.js:252–790)

Ablauf: Gelände-Strecken werden zweimal gebaut (erst flach für die Linie, dann jedes Stück um seinen Höhenverlauf D(f)
angehoben; build.js:258–263, 318–328); .TRK-Gelände steht vorher fest (265–272). Jedes Stück baut über den
Piece-Builder `pb` (526–665) seine Fahrlinie (`pb.path` 372–429, `pb.ribbon` 498–505) und Geometrie (Profile 85–213,
Quader 344–369/506–525, Einzeldreiecke 534–541, Portale 631–664, Bögen/Stützen 582–613).

| Feld | Typ / Inhalt | Beleg |
|---|---|---|
| `line` (L) | **Fahrlinie** (Mitte der befahrenen Spur): `n`; `px,py,pz`; `tx,ty,tz` Tangente; `nx,ny,nz` **Hochachse N** (Fahrbahn-Normale, Querneigung eingedreht); `bx,by,bz` **B = T×N = rechts**; `s` Bogenlänge 3D (f32, kumuliert); `hw` halbe Breite; `lo/hi` Spielraum der Ideallinie; `air/loop/tube/wave` (u8); `piece` (u16); `grip`; `total`; `closed` (Ende = Anfang < 0,5 m) | build.js:686–711, Rahmen 386–400, Punkte 403–413 |
| `batches[]` | `{mat, chunk, pos f32×3, nrm f32×3, uv f32×2, road f32×4 \| null, col f32×3 \| null, idx u16/u32}` je Material × Chunk (200 m, Importe 400 m) | build.js:21, 31–39, 291–299, 763–773 |
| `col` | Kollisionssuppe: `pos` (9 f32/Dreieck), `nrm` (9 f32, glatte Vertex-Normalen), `mat` (u8/Dreieck), `piece` (i32, nur `opt.tagCol`) | build.js:274–305, 784 |
| `checkpoints[]`, `start` | `{idx}` = Index in `line`; Startlinie bei f = 12 m des Start-Stücks, CP bei f = 10 m (.TRK: Stückmitte) | build.js:720–727, pieces.js:236–247, build.js:672–675 |
| `jumps[]` | `{piece, lipF, lipY, lipDeg, landF, landLen, obstacle, E,F,R, base, lipIdx, landIdx, endIdx (, gen, win, short)}` | pieces.js:363, build.js:614, 728–741 |
| `humps[]`, `obstacles[]`, `marks[]` | Röhren-Buckel; n33-Hindernisse (Zickzack-Blöcke, Röhre mit Wand) mit Linien-Indizes; Warnflächen-Polygone (pos/nrm/uv) | build.js:282–284, 616–630, 742–748 |
| `decals[]` | Tore `{type:'start'\|'cp', p, F, R, lvl}`; .TRK zusätzlich `sign`, `car` | build.js:547–553, scenery.js:251, 262 |
| `shapes[]` | Geländeformen `pit` (Grube unter Sprung), `mound` (Kuppe), `pond` (Teich unter Brücke), `gorge` (Schlucht) im Stück-Rahmen E/F/R | build.js:566–581 |
| `terrain` | siehe 1.5 | build.js:751, 793–877 |
| `trees[]` | `{x,y,z,s,rot,v(0/1),keep?}` | build.js:757–760, 955–1000 |
| `pieces[]` | `{type, idx, lineStart, lineEnd, cells, chunk, stunt, sBase, exitDir}` | build.js:341, 669–670 |
| `bounds`, `stuntScale`, `gel` | Hüllbox der Kollision; Stunt-Maßstab; Gelände-Plan `{land, plan}` | build.js:776–789 |

**Fahrlinie [belegt]:** ungleichmäßig abgetastet – Punktabstand min 0,16–0,26 m (Looping), Median 0,83–1,19 m, max
2,45–3,73 m; Linien-hw min 3,5–3,6 m (.TRK 2,25 m), max 7,8 m (3D-Strecke 10,0 m). Die Linie ist **nicht immer
die Fahrbahnmitte** – Querlage Linie − aRoad.x > 0,5 m auf der breiten An-/Ausfahrt des Loopings (46 Punkte je Looping, bis
3,6 m: Band mittig, Linie mit Spurversatz, pieces.js:370–401), auf der Autobahn `tr_hwy` (bis 6,1 m), in der Röhre mit Wand
(Linie rollt um die Röhre, pieces_hind.js:119–142) und bei .TRK-Looping/Korkenzieher.

### 1.4 Kollisionswelt (physics/collide.js) [abgeleitet, Zahlen belegt]

* **Dreiecke + 3D-Raster:** die Suppe aus `track.col` wird in ein gleichförmiges Raster mit **4-m-Zellen** über die Hüllbox
  einsortiert (CSR: `start`/`items`, collide.js:5–43). Strahl gegen Dreiecke (`rayTrack` 46–69, lange Strahlen DDA 71–97),
  Treffer mit **interpolierter glatter Normale** (`_fill` 120–129) und **Material je Dreieck** (`mat` → Haftung/Rollwiderstand
  GRIP/ROLL defs.js:129–131).
* **Gelände separat** als Höhenfunktion `terrain.height(x,z)` (`rayTerrain` 132–158: 0,3-m-Schritte + Bisektion, Treffer
  mat 8 = Gras); `ray()` nimmt den näheren Treffer (161–165).
* Fahrbahn-Kollision = Render-Dreiecke (gleiche Punkte, gleiche Reihenfolge, build.js:485–490). **[belegt]** Render = Kollision
  in allen 7 Strecken (z. B. 24 180 = 24 180). Raster 98×11×58 (Demo) … 289×8×296 Zellen (sam-001).

### 1.5 Gelände

| Art | Höhe | Raster | Wasser | Beleg |
|---|---|---|---|---|
| flach generiert (flach, 3D, Demo) | Hügel-fbm, maskiert ab 1,4–4,5 Felder Abstand zur Strecke, Bergkranz r 840–1900 m, Formen pit/mound/pond | ±720 m, **5 m**, 289² Punkte; `H` exakt, `Hv` (grobe 20-m-Blöcke projiziert), `fine` (Blockmaske 72², TB 4); Physik = bilinear auf `H`, außerhalb `heightFn` | Rechtecke im Stück-Rahmen, y −2,6 (Grube) / −1,4 (Teich) | build.js:793–877, terrgrid.js:10–63 |
| Gelände (n22) | Landschaft `makeLandscape` + geplanter Höhenverlauf je Stück (Sockel, Brücke, Tunnel), Böschungen | wie oben; `H` = Physik (Tunnel ausgespart, `Hph`), `Hv` aus `Hvis` (Hügel über Tunnel), `Hr` = unter Fahrbahn abgesenkt; `wet(x,z)` | Gruben, Teiche, **Fluss in Schluchten** | gelaende.js:58–83, 89–268, 363–624 (Wasser 607–613) |
| .TRK | Feldecken-Höhen × LH, Kosinus-Glättung, Seebett per Distanzfeld | Physik = **exakte Funktion** `heightFn`; Raster nur Grafik (`Hr`) | ein Spiegel y −0,9 über das ganze Raster | trkterrain.js:16–135 |

Grafik nimmt `Hr || Hv || H` (gfx/world.js:117); `carveUnderRoads` senkt das Grafik-Raster 0,25 m unter Fahrbahnen
(trkterrain.js:140–171; nur Gelände/Importe, build.js:774–775). Außerhalb ±720 m zeichnet die Grafik einen Fernring
(80-m-Raster bis ±2800 m) aus `heightFn` + `farLift(Thema)` (world.js:181–232, themes.js:149).

### 1.6 Geometriepuffer je Material, `aRoad`

**Materialien** (defs.js:107–123): 0 ROAD Asphalt · 1 KERB Randstein · 2 CONCRETE Beton · 3 METAL Schanzenblech · 4 WALL
helle Leitwand · 5 PAD Bodenplatte · 6 LINE · 7 STEEL Träger/Geländer · 8 GRASS (nur Physik) · 9 WATER · 10 BANNER ·
11 DIRT Schotter · 12 ICE Eis · 13 PAINT Vertexfarbe · 14 GLASS. Fahrbahn = `ROAD_MATS {0, 11, 12}` (defs.js:125); Belag
Schotter/Eis nur bei .TRK-Stücken mit `surf` (defs.js:126, build.js:317, 456–459).

**Entstehung [abgeleitet]:** Querschnitte als Segmente `{a, b (x rechts, y Normale), mat, col, road, kerb}` (Profile
build.js:85–211, `PROFILES_3D` pieces_3d.js:42–80, `PROFILES_GEL` pieces_gel.js:26–80). `buildRun` (build.js:445–496)
zieht je Segment ein Band über die Stützpunkte (Punkt = Linienpunkt + B·x + N·y, 465–466); verwundene Fahrbahn wird quer
unterteilt (`splitTwisted` 41–68). UV der Bänder: u = Meter quer (Fahrbahn: u = x), v = Bogenlänge im Stück; Quader: Meter je
Fläche; Einzeldreiecke: ((x+z)/2, y/2).

**`aRoad` (nur ROAD/DIRT/ICE, build.js:475–480; Shader gfx/materials.js:192–194, 267–287):**

| Komponente | Inhalt | Einheit / Bezug |
|---|---|---|
| x | Querlage im Profil (`sg.a[0]`/`sg.b[0]`) | m, **rechts positiv**, relativ zur Mitte des gebauten Bands (bei `ribbon` die Bandmitte, nicht die Linie) |
| y | `hw + 100·Typ`; Typ 0 normal, 1 Start-Stück, 2 CP-Stück, +10 schmal (Looping-Spur oder hw < 3,2 m) | m |
| z | `sAlong + info.sBase`: Bogenlänge der Bandmitte **ab Stückanfang**, über mehrere Bänder eines Stücks weitergezählt, Luftstrecken ausgelassen (Kommentar build.js:476 nennt es „s entlang“) | m, je Stück ab 0 |
| w | md = f − markAt im Start/CP-Stück (Längsabstand zur Linie), sonst 999 | m |

Der Shader zeichnet daraus Randlinien bei |x| ≈ hw − 0,44, Mittelstrich `mod(z, 18) < 6`, Start-Schachbrett |md| < 1,35,
CP-Linie |md| < 0,35 (materials.js:267–287); Flicken/Risse/Spurrinnen/Nässe aus x, z, hw (materials.js:223–264,
gfx/wetter.js:86–93). Weil z je Stück neu beginnt, springt das Strichmuster an Stückgrenzen.

### 1.7 Szenerie und Platzierungen

| Was | Form | Beleg |
|---|---|---|
| Bäume | `track.trees` x,y,z,s,rot,v (+keep bei .TRK-Tannen); Generator: `placeTrees` + Waldrand (Look „Uno“); **Baumart erst in gfx je Thema** | build.js:757–760, 954–1000; gfx/kulisse.js:45–133 |
| Deko (Randstreifen, Kiesbetten, Reifenstapel, Leitplanken, Banner, Zaun, Tribünen, Zuschauer, Masten, Pflanzen, Felsen, Höfe) | `planDeco(track, {ideal, prof, tier, seed, veg, themeId})` → `{strips, marks, rails, fences, inst{art: [{x,z,rot,s,v,…}]}}`, keine Kollision, Mindestabstand je Art | track/deco.js:19–27, 79–453; aufgerufen gfx/deco.js:317 |
| Kulissen n20 | Arten `stand, crowd, flag, cam, portal, turbine, tower, block, crane, light` in `inst`; dazu `out.portal` (Start/Ziel), `out.sky` (Ballons, Zeppelin), `out.sea` (Boote), `out.hwy` (Hochstraße der Stadt) | track/kulisse.js:1–8, 49–224 |
| Kulissen n32 | einzelne Fans, Fangzäune, Banden, Startaufstellung (Farbe), Boxenmauer, Event-Gelände, Pyro, Picknick | track/kulisse2.js:5–17, 47–290 |
| Sprung-Hindernisse | Variante per Hash (Kanal, Busse, Bauernhof, Hafen, Zug, Zirkus; Gelände: Fluss) → PAINT/GLASS-Dreiecke in den Batches, Hauptkörper mit Kollision; Name in `jumps[].obstacle` | obstacles.js:1–39, 245–255; pieces.js:357–363 |
| .TRK-Szenerie | Häuser, Windmühle … als PAINT-Dreiecke mit Kollision; Tannen → trees; Schilder/Autos → decals | scenery.js:1–60, 241ff. |
| Tore | Stahl-Quader (Batches, Pfosten mit Kollision) + decal; Banner-Textur erst in gfx | build.js:547–553; gfx/world.js:268–282 |
| Leitplanken am Hang (nur Gelände) | STEEL-Batches + Kollisionswand | build.js:884–951 |
| n33-Hindernisse | `obstacles[]` (Blöcke, Wand), `marks[]` (Warnflächen), Geometrie in Batches | pieces_hind.js:35–182 |
| Tunnel | `tunnelLaeufe(track)` (Gelände-Tunnel, .TRK-Kastentunnel, Röhre mit Wand): Achse, Querschnitt, Portale; `portalFront`, `portalGelaende`, `tunnelAttr` | track/tunnel.js:48–99, 139–169, 211–268, 284–348 |

---

## 2. Trennung Daten / Grafik

| Ergebnis | entsteht in | three? | ohne Renderer? |
|---|---|---|---|
| Layout, Fahrlinie, Batches (pos/nrm/uv/aRoad/col/idx), Kollisionssuppe, Gelände-Raster + Höhenfunktion, Bäume, Tore, Sprünge, Formen | track/build.js + pieces*.js, gelaende.js, trkterrain.js, terrgrid.js, scenery.js, obstacles.js | nein | **ja [belegt]** |
| Kollisionsraster, Ideallinie, Tempo-Profil | physics/collide.js, ai/ideal.js, ai/profile.js | nein | **ja [belegt]** |
| Deko-/Kulissen-Plan | track/deco.js, kulisse.js, kulisse2.js | nein | **ja [belegt]** |
| Tunnel-Läufe, Portal-Front, Portal-Netz | track/tunnel.js | nein | **ja [belegt]** |
| Fernring-Höhen (farLift), Minikarte, Startaufstellung | track/themes.js, track/kartegeo.js, game/rennfeld.js | nein | **ja [belegt]** |
| Vertex-AO der Strecke | track/vao.js:68–109 (braucht CollisionWorld) | nein | ja [abgeleitet] |
| BufferGeometry je Batch | gfx/world.js:14–24, 82–89 | ja | – |
| Gelände-Mesh (adaptive Teilung, `computeVertexNormals`, AO-Strahlen), Fernring, Wasser-Ebenen | gfx/world.js:115–244 | ja | Daten ja, Mesh nein |
| Banner-Texturen (Canvas), Fernkulisse, Meer | gfx/world.js:51–65, 246–282; gfx/kulisse.js:177–276 (`buildBackdrop`), `buildSea` | ja | nein (nur Optik) |
| Baumart/-farbe je Thema, Deko-Modelle aus dem Plan, Tribünenformen, Fans | gfx/kulisse.js:45–133, gfx/deco.js:311ff., gfx/kulisse2.js:444ff. | ja | Plan ja, Modelle nein |
| Sprung-Warnstreifen | gfx/jumpdeck.js:30–99 (rechnet aus line/jumps/humps/marks) | ja | Daten ja |

Fazit: Für ein anderes Render-Backend genügt `buildTrack` + `planDeco` + `tunnel.js`; aus gfx/ müssten nur Kleinigkeiten
nachgebaut werden (Gelände-Dreiecksteilung, Wasser-Rechtecke, Banner, Baumarten, Warnstreifen) [abgeleitet].

---

## 3. Läufe von `dump.mjs` [belegt]

Bedingungen: Node v26.7.0, `nice -n 10 node --max-old-space-size=600`, ein Prozess, Server-Lastmittel ≈ 3–5 (4 Kerne; Zeiten
schwanken, kalt bis ×2 gegenüber warm). Deko-Planung Thema „land“ (im Look „Uno“ heißt „Automatisch“ = Land,
main.js:396–398), Stufe 2. „kalt“ = erster Bau im frischen Prozess, „warm“ = zweiter Bau im selben Prozess nach `--verify`
(Demo: zweiter kalter Lauf 410 ms). Generator-Version 3 („p“), Variante 0.
Volle Ausgaben: `ff/proto/B2/out/<name>.stats.json`.

**A – Überblick**

| Strecke | Key | Länge m | Linien-punkte | Elemente | BBox Linie x / y / z (m) | Selbstkreuzungen | Bau ms kalt / warm | prepare ms | Deko-Plan ms | RSS max MB | Export JSON MB |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Demo | demo | 1084,5 | 1010 | 17 | −340…20 / 0,1…23,3 / 216…420 | 0 | 383 / – | 483 | 199 | 145 | 2,8 |
| 4711-1 flach | 4711-1-p | 1748,2 | 1608 | 27 | −224…220 / 0,1…23,3 / −220…220 | 0 | 639 / 369 | 896 | 295 | 171 | 3,6 |
| 4711-2 flach | 4711-2-p | 2245,5 | 1965 | 39 | −220…180 / 0,1…23,3 / −460…260 | 1 (Spirale, Δy 6 m) | 844 / 363 | 1199 | 958 | 185 | 4,0 |
| 4711-3 flach | 4711-3-p | 4751,2 | 4462 | 89 | −466…500 / 0,1…23,3 / −500…500 | 2 (2 Spiralen, Δy 6 m) | 1134 / 434 | 1765 | 888 | 252 | 7,8 |
| 4711-2 Gelände | 4711-2-gp | 3001,2 | 2564 | 53 | −340…420 / 16,9…73,3 / −380…384 | 1 (Spirale, Δy 6 m) | 2130 / 658 | 2585 | 631 | 216 | 4,8 |
| 4711-2 Hochstraße | 4711-2-3dp | 2821,5 | 2374 | 53 | −260…500 / 0,1…23,3 / −380…260 | **1 Überführung** (s 755 über s 2530, Δy 6 m; Generator `crossings` 1) | 796 / 332 | 1144 | 544 | 214 | 4,9 |
| Bonus: Sammlung | sam-001 | 2561,2 | 2752 | 48 (+20 Deko-Stücke, 151 Szenerie) | −380…260 / 0,1…14,6 / −266…380 | 0 | 746 / – | 1099 | 518 | 248 | 7,0 |

(y-Maximum 23,3 m vermutlich Looping-Scheitel [abgeleitet]. prepare = buildTrack + CollisionWorld + Ideallinie + Tempo-Profil wie verify.js:13–19.)

**Elemente mit s-Bereich** (Stunts, Start/CP; Geraden/Kurven weggelassen – volle Liste mit Feld i,j,d,m,lvl,h1 per `--liste`):

* Demo: start@0–40 · loop@120–264 · checkpoint@399–439 · jump@653–776 · checkpoint@910–950
* 4711-1-p: start@0–40 · zigzag2@80–160 · checkpoint@563–603 · crest@603–685 · bank@685–780 · loop@820–964 · bank@1138–1233 · checkpoint@1233–1273 · bank@1479–1574
* 4711-2-p: start@0–40 · jump@80–203 · bank@243–338 · loop@607–751 · checkpoint@751–791 · checkpoint@1157–1197 · zigzag@1268–1388 · checkpoint@1580–1620 · spiral@1651–1857 · bridge@1857–1897 · slope2@1897–1977
* 4711-3-p: start · jump@120–243 · bank · checkpoint@958 · tube@1061–1141 · bank · jump@1562–1685 · checkpoint@2162 · spiral@2202–2408 · bridge · spiral@2448–2654 · tr_pipeT/tr_pipe/tr_pipeT@2765–2885 · bank · zigzag@3154–3274 · checkpoint@3386 · chicane · loop@3584–3728 · bank · bumps · loop@3975–4119 · tube_wall@4405–4496 · bank
* 4711-2-gp: start · spiral@80–286 · bridge · slope2 · tr_hwyT/tr_hwy/tr_hwyT@478–600 · checkpoint@806 · loop@846–990 · bumps · jump@1276–1400 · checkpoint@1574 · cliff@1654–1775 · bank@1936–2030 · checkpoint@2331 · zigzag@2442–2562
* 4711-2-3dp: start · wall@160–258 · checkpoint@320 · slope2@360–441 · slope2@1612–1692 · tr_bankC@1755–1850 · waves@1850–1971 · checkpoint@2003 · loop@2043–2187 · checkpoint@2227 · jump@2307–2430 · zigzag@2590–2710
* Pflicht-Elemente (`meta.pflicht.soll`) jeweils vollständig (`fehlt: []`).

**B – Geometrie je Material: Vertices / Dreiecke** (alle Batches haben position, normal, uv)

| MAT (id) | Zusatz-Attribut | demo | 4711-1 | 4711-2 | 4711-3 | 4711-2-g | 4711-2-3d | sam-001 |
|---|---|---|---|---|---|---|---|---|
| ROAD (0) | aRoad(4) | 2582/2544 | 9702/9582 | 8108/7998 | 24516/24180 | 12804/12610 | 12180/12004 | 11500/11260 |
| DIRT (11) | aRoad(4) | – | – | – | – | – | – | 264/258 |
| ICE (12) | aRoad(4) | – | – | – | – | – | – | 214/210 |
| KERB (1) | – | 1280/1264 | 2080/2052 | 2400/2356 | 4564/4468 | 2590/2544 | 1564/1536 | 2652/2592 |
| CONCRETE (2) | – | 2402/2384 | 2748/2700 | 4914/4528 | 23700/22116 | 7940/6722 | 13790/10888 | 16812/15906 |
| METAL (3) | – | 144/140 | – | 144/140 | 288/280 | 226/220 | 144/140 | – |
| WALL (4) | – | 2808/2800 | 4020/3964 | 5476/5380 | 11244/11060 | 7120/6944 | 11116/10832 | 11936/11456 |
| PAD (5) | – | 2360/2290 | 4630/4522 | 4994/4850 | 10826/10484 | 6614/6430 | 3866/3760 | 7156/6914 |
| STEEL (7) | – | 480/240 | 480/240 | 2256/1128 | 2520/1260 | 2760/1380 | 552/276 | 4848/2424 |
| PAINT (13) | color(3) | 4704/1752 | – | 1344/576 | 2688/1152 | 1320/660 | 1056/528 | 24728/23932 |
| GLASS (14) | – | 24/12 | – | 96/48 | 192/96 | 48/24 | 48/24 | 2448/1224 |
| **Summe** | | 16784/13426 | 23660/23060 | 29732/27004 | 80538/75096 | 41422/37534 | 44316/39988 | 82558/76176 |
| Batches / Chunks | | 23/5 | 40/10 | 50/11 | 95/23 | 56/12 | 52/12 | 60/14 |
| Kollisionsdreiecke | | 9662 | 18384 | 20548 | 55926 | 29534 | 35570 | 40594 |
| Kollisionsraster 4 m | | 98×11×58 | 118×10×118 | 108×11×188 | 248×11×258 | 198×23×198 | 198×11×168 | 289×8×296 |

Index überall u16 (kein Batch > 65 535 Vertices). LINE (6), GRASS (8), WATER (9), BANNER (10) kommen in Batches nicht vor.

**C – Fahrbahn (ROAD/DIRT/ICE) und s-Zuordnung**

| | demo | 4711-1 | 4711-2 | 4711-3 | 4711-2-g | 4711-2-3d | sam-001 |
|---|---|---|---|---|---|---|---|
| Dreiecke Render = Kollision | 2544 = 2544 | 9582 = 9582 | 7998 = 7998 | 24180 = 24180 | 12610 = 12610 | 12004 = 12004 | 11728 = 11728 |
| flach (< 15°) / steil | 1512 / 1032 | 3679 / 5903 | 4474 / 3524 | 10995 / 13185 | 8162 / 4448 | 5412 / 6592 | 5714 / 6014 |
| steil je Element | loop 1032 | bank 4815, loop 1032, crest 56 | bank 1605, loop 1032, spiral 887 | bank 9351, loop 2064, spiral 1770 | spiral 1764, bank 1652, loop 1032 | wall 4125, tr_bankC 1435, loop 1032 | tr_corklr 2082, tr_loop 2064, tr_bank 1484, tr_bankC 376, tr_road 8 |
| größte Neigung (≥ 10°) | loop 179° | loop 179°, bank 32°, crest 17° | loop 179°, bank 32°, spiral 20° | loop 179°, bank 32°, spiral 21°, bumps 15° | loop 179°, bank 30°, spiral 21°, bumps 15°, straight 13°, turnS 12°, turnL 10° | loop 179°, wall 68°, tr_bankC 30°, waves 13° | tr_loop/tr_corklr 179°, tr_bank(C) 28°, tr_road 18° |
| Belag | Asphalt | Asphalt | Asphalt | Asphalt | Asphalt | Asphalt | Asphalt 11260, Schotter 258, Eis 210 |
| Eckpunkte projiziert / f-Rückfall / Deko-Stück (s = −1) / ohne Dreieck | 2582/0/0/0 | 9702/0/0/0 | 8108/0/0/0 | 24476/40/0/0 | 12804/0/0/0 | 12180/0/0/0 | 10918/10/998/52 |
| Linie − aRoad.x > 0,5 m | loop 46 | loop 46 | loop 46 | loop 92, tube_wall 16 | tr_hwy(T) 100, loop 46 | loop 46 | tr_loop 120, tr_corklr 20 |
| aRoad.z ≠ s (Punkte); z beginnt je Stück bei 0 | 2540; 16/16 | 9660; 27/27 | 8066; 38/38 | 24434; 87/87 | 12762; 52/52 | 12138; 52/52 | 10866; 47/47 |
| größte s-Spanne in einem Dreieck (m) | 4,4 | 4,4 | 4,4 | 4,6 | 6,5 | 4,4 | 6,5 |
| Export flach nv/nt; steil nv/nt | 1554/1512; 1036/1032 | 3894/3679; 5998/5903 | 4640/4474; 3580/3524 | 11549/10995; 13403/13185 | 8430/8162; 4522/4448 | 5672/5412; 6676/6592 | 6014/5714; 6176/6014 |

„f-Rückfall“: Bänder, denen die Linie nicht folgt (Boden der Röhre mit Wand; .TRK-Korkenzieher) – s über die
Längskoordinate f im Stück-Rahmen. „ohne Dreieck“: 52 Fahrbahn-Vertices in sam-001 gehören zu keinem Dreieck (Bänder mit nur
einem Stützpunkt) und fehlen im Export ohne Folgen.

Zusatzlauf `--galerie` [belegt] (Baustein-Galerie: 65 Stücke, 25 Typen inkl. Korkenzieher quer/hoch, Klippe, Rampen, Röhre;
offene Strecke 4247,1 m): 10784 flach / 13376 steil, 0 unsichere Zuordnungen, 2 f-Rückfälle (tr_corklr), größte s-Spanne
5,9 m, Export 7,1 MB geprüft ok; Bau 1247 ms, RSS 240 MB (`ff/proto/B2/out/galerie.stats.json`).

**D – Gelände**

| | demo | 4711-1 | 4711-2 | 4711-3 | 4711-2-g | 4711-2-3d | sam-001 |
|---|---|---|---|---|---|---|---|
| Art | flach gen. | flach gen. | flach gen. | flach gen. | Gelände | flach gen. | .TRK |
| Raster | ±720 m, 5 m, 289² | = | = | = | = | = | = |
| feine Blöcke (von 72² = 5184) | 507 | 750 | 861 | 1716 | 1099 | 1055 | 2904 |
| Höhe Physik min…max (m) | 0…24,5 | 0…18,5 | −3…18,5 | −3…18,5 | −0,4…97 | −3,8…18,5 | −2,8…19,7 |
| Grafik-Feld | Hv | Hv | Hv | Hv | Hr | Hv | Hr |
| Wasser (davon Fluss) | 0 | 0 | 1 Teich | 1 Teich | 2 (1 Fluss) | 1 Grube | 1 See |
| Formen | – | mound 1 | pond 1 | pond 1 | pond 1, gorge 1 | mound 1, pit 1 | – |

**E – Platzierungen** (Deko: Thema land, Stufe 2)

| | demo | 4711-1 | 4711-2 | 4711-3 | 4711-2-g | 4711-2-3d | sam-001 |
|---|---|---|---|---|---|---|---|
| Bäume (`track.trees`) | 13469 | 14080 | 14080 | 14080 | 14080 | 14080 | 1700 |
| Deko-Instanzen gesamt | 7240 | 9193 | 10593 | 13644 | 12423 | 12025 | 11172 |
| – grass / flower / bush | 2386/484/109 | 3846/781/174 | 4940/997/226 | 7000/1489/417 | 6603/1338/271 | 6207/1251/278 | 5635/1137/244 |
| – laub / rock / farm | 3871/117/8 | 3869/118/8 | 3875/126/8 | 3864/115/8 | 3849/126/8 | 3872/115/8 | 3692/112/8 |
| – tyre (Reifenstapel) / banner / board | 104/25/1 | 179/49/11 | 224/37/12 | 422/117/31 | 65/22/20 | 88/50/10 | 188/20/6 |
| – stand (Tribüne) / crowd / flag | 7/48/22 | 7/50/27 | 9/52/21 | 12/47/30 | 3/17/18 | 6/41/29 | 5/42/14 |
| – cam / mast / hut / pyro | 4/4/3/1 | 4/6/4/6 | 4/7/5/9 | 4/13/10/16 | 1/9/3/15 | 4/6/4/8 | 4/6/4/9 |
| – zelt / foodtruck / schirm / parkauto | 6/4/4/17 | 6/4/4/19 | 6/4/4/16 | 6/4/4/17 | 6/4/4/20 | 6/4/4/17 | 4/3/3/17 |
| – turbine / portal / leitturm / leinwand | 6/2/1/1 | 6/2/1/1 | 6/2/1/1 | 6/2/1/1 | 6/2/1/1 | 6/2/1/1 | 6/0/1/1 |
| Fans (einzeln) | 448 | 541 | 537 | 642 | 293 | 461 | 486 |
| Randstreifen / Kiesbett / Weg (Läufe) | 6/4/2 | 10/9/2 | 11/13/2 | 30/33/2 | 13/15/2 | 18/8/2 | 20/15/1 |
| Deko-Leitplanken Läufe (Punkte) | 6 (107) | 12 (259) | 9 (269) | 25 (481) | 6 (110) | 11 (316) | 5 (60) |
| Fangzäune / Banden | 4/3 | 11/6 | 12/9 | 11/24 | 6/14 | 7/7 | 11/12 |
| Tore (decals) | Start 1, CP 2 | Start 1, CP 2 | Start 1, CP 3 | Start 1, CP 3 | Start 1, CP 3 | Start 1, CP 3 | Start 1, Schild 3 |
| Sprünge (Hindernis) | 1 (Bauernhof) | 0 | 1 (Zirkus) | 2 (Zirkus) | 2 (Fluss, Klippe ohne) | 1 (Kanal) | 1 (.TRK-Lücke) |
| n33 / Warnflächen / Röhren-Buckel | – / 0 / 0 | Zickzack / 6 / 0 | Zickzack / 10 / 0 | Zickzack, Röhre mit Wand / 12 / 1 | Zickzack / 10 / 0 | Zickzack / 10 / 0 | – |
| Tunnel-Läufe | 0 | 0 | 0 | 1 (Röhre mit Wand) | 0 | 0 | 3 (Kastentunnel) |

---

## 4. Exportformat (umgesetzt in `dump.mjs --export`)

**Container [belegt]:** `*.json` = ein JSON-Objekt; jedes Zahlenfeld ist `{dtype, n, comps, b64}` (dtype f32/u32/i32/u16/u8,
Little Endian, Länge n·comps). `*.sbx` = `"SBX1"` | u32 LE Kopflänge | JSON-Kopf (Felder `{dtype, n, comps, off, bytes}`,
off relativ zum Datenbeginn) | Daten 8-Byte-ausgerichtet. Demo: 2,8 MB JSON bzw. 2,1 MB SBX. Nach dem Schreiben liest
`dump.mjs` die Datei zurück und prüft Längen, Indizes, s-Bereich und Wicklung (`export.pruefung` in den Statistiken).

Konventionen im Kopf: Meter/Radiant; y oben, x Ost, z Süd; **lat links positiv** (F&F, ff/notes/A1_track_core.md:12;
klassik intern rechts positiv); `welt` = {TILE 40, GRID 30, WORLD_SCALE 2, STUNT_SCALE, ROAD_HW 7,3125, LEVEL_H, WORLD_HALF};
`quelle` = {key, name, art, seed, diff, gv, variante, verify}.

| Teil | Felder | Herkunft |
|---|---|---|
| **(a) `fahrbahn.flach` / `fahrbahn.steil`** | `v7` f32×7 = **x, y, z, lat, s, hw, flag** (F&F-Straßenformat, ff/notes/A2_road_mesh.md:11–13; flag = 0 neutral), `nrm` f32×3, `mark` u8 (klassik-Typ 0/1/2, +10 schmal), `md` f32, `belag` u8 (0 Asphalt, 1 Schotter, 2 Eis), `stueck` i32 (Layout-Index; < 0 Deko-Stück), `idx` u32; Trennung je Dreieck über die Flächennormale (Wicklung = befahrene Seite): flach ⇔ n_y ≥ cos 15° (`--steil` änderbar) | Batches ROAD/DIRT/ICE; lat = −aRoad.x, hw = aRoad.y mod 100; s = Projektion (Abschnitt 0, Punkt 4) |
| **(b) `bauwerke[]`** | je Material: `mat`, `name`, `pos` f32×3, `nrm` f32×3, `uv` f32×2, `col` f32×3 (nur PAINT), `idx` u32, `teile[]` = {chunk, v0, nv, i0, ni} (Chunk-Bereiche) | alle übrigen Batches |
| `zusatz.tunnelPortal` | neue Portalfront (pos/nrm/uv/col/idx), falls Tunnel – in den 7 Läufen leer (Tunnel dort nur Röhre/.TRK), Pfad **ungetestet** | tunnel.js:284–348 |
| **(c) `gelaende`** | `ext`, `step` (5 m), `nx` (289), `nb`, `TB`; `hoehe` f32 nx² (Grafik: Hr/Hv/H), `hoehePhysik` f32 nx² (H), `fein` u8 nb² (Blockmaske); `wasser[]` = {y, ecken_xz[4], fluss?}; `fern` = {step 80 m, E 2800 m, n 71, hoehe f32 n²} (innerhalb ±ext Nahraster − 2 m, außen farLift des Themas); `portalNetz` (skipZellen, pos, uv, idx), falls Tunnel (in den 7 Läufen nicht ausgelöst, **ungetestet**) | terrain, world.js:117/181–232, tunnel.js:211–268 |
| **(d) `platzierungen`** | `baeume` = Spalten x,y,z,rot,s (f32), v (i32); `deko.inst[art]` = Spalten wie Bäume + `extra[]` (z. B. Tribünenform, Maße w/d/h der Bauten), `deko.baender` (strips, rails, reifenspuren, zaeune), `deko.kulisse` (portal, sky, sea, hwy, fans, catchFences, banden, startGrid, boxenmauer, events, konfetti, ampel); `tore`, `spruenge` (obstacle, lip/land-Index und s, E/F/R), `buckel`, `hindernisse`, `warnflaechen`, `formen`, `tunnel` | trees, planDeco, decals, jumps, humps, obstacles, marks, shapes, tunnelLaeufe |
| **(e) `linie`** (alle `ds` = 2 m) | `s`, `pos`/`tan`/`oben`/`rechts` f32×3, `hw`, `art` u8 (0 Straße, 1 Looping/Korkenzieher, 2 Röhre/Tunnel, 3 Luft; kartegeo.js:18–34), `flags` u8 (1 air, 2 loop, 4 tube, 8 wave), `stueck` i32, `typ` u8 → `typen[]`, `idealLat` (Ideallinie, links positiv; ideal.js:198) | track.line (linear interpoliert, Vektoren normiert) |
| `linieRoh` | alle Originalpunkte: s, pos, tan, oben, rechts, hw, lo, hi, flags, stueck, grip | track.line |
| `checkpoints[]`, `start` | {idx, s, pos, tan, oben, rechts, hw} | build.js:726–727 |
| `startaufstellung[]` | 6 Plätze (2er-Reihen, 9 m, versetzt): {platz, reihe, spalte, s, lat, pos, tan, oben} | game/rennfeld.js:13, 40–65 |

Aufruf: `nice -n 10 node --max-old-space-size=600 ff/proto/B2/dump.mjs --seed 4711 --diff 2 [--g|--3d] --export out.json`
(weitere: `--demo`, `--galerie`, `--sam 1`, `--trk datei`, `--verify`, `--thema`, `--stufe`, `--ohne-deko`, `--ds`, `--steil`,
`--stats`, `--liste`). Export JSON 0,2–0,8 s, SBX (Demo) 0,09 s; die Exportdateien der Läufe liegen nur im Scratch-Verzeichnis
(reproduzierbar, nicht eingecheckt), die Statistiken unter `ff/proto/B2/out/`.

---

## 5. Offene Punkte / Hinweise für die F&F-Anbindung

* **Naht Start/Ziel:** kein Dreieck überspannt sie (**[belegt]** größte s-Spanne je Dreieck ≤ 6,5 m); zwischen letztem und
  erstem Stück springt s von `total` auf 0 [abgeleitet]. F&F hat dieselbe Naht bei E = 7980 m (A1_track_core.md:10);
  Strichmuster periodisch rechnen.
* **F&F-Road-VAO [abgeleitet]:** `Os()` bildet die lat/s-Gradienten zeilenweise nach gleichem s und richtet Normalen nach +y
  (ff/notes/A2_road_mesh.md:212–216). klassik liefert beliebige Dreiecke (eine Zeile je Linienpunkt, 2 Punkte je Fahrbahn-Band,
  Bänder je Stück getrennt) – prüfen, ob Os() das verträgt, sonst Gradienten selbst ableiten.
* **steil-Gruppe braucht Asphalt im Objekt-Pfad:** F&F hat Asphalt nur im Road-Shader (A2_road_mesh.md:169); Looping, Steilwand,
  Steilkurve, Spirale, Korkenzieher brauchen ein eigenes Material mit Normale. Die 15°-Grenze schneidet Kuppen (17°) und die
  Übergänge der Steilkurven an – Alternative: je Stück-Lauf statt je Dreieck einteilen.
* **flag-Abbildung offen:** klassik-Typ (Start/CP/schmal) steht in `mark`/`md`; F&F-flag bedeutet anderes (−1 Ort, −2 Zebra,
  ≤ 0,25 Brücke, 1 Querstraße; A2_road_mesh.md:194, 206). Vorschlag [abgeleitet]: Brücken-Decks (Profile `deck` build.js:99,
  `deck3` pieces_3d.js:44; lvl > 0) → 0,25, sonst 0.
* **hw im Röhrenboden [belegt]:** 4711-3 Röhre: Boden |lat| = 3,52 m, aber hw = 7,31 m (Profil `tube`: Boden ±b,
  build.js:152–169); Röhre mit Wand: Boden läuft bis |lat| = 0,02 m zusammen. Randlinien lägen außerhalb – für F&F
  hw = |lat|max des Bands setzen.
* **Bauwerks-Materialien** auf F&F-Material-IDs abbilden (Stride 12: pos3, nrm3, col3, mat1, uv2; A2_road_mesh.md:15–17;
  IDs A2_road_mesh.md:143–165, 290), z. B. CONCRETE/WALL/PAD → 11 Beton, STEEL/METAL → 4/12 Stahl, GLASS → 2 Glas
  (20 = Fenster), PAINT → Vertexfarbe [abgeleitet].
* **Deko hängt von Thema/Stufe ab** (planDeco-Parameter); Baumart, Banner-Texte, Fernkulisse entstehen erst in gfx – im Export
  nur Platz + Variante.
* **Spiel-Parität:** ohne `--verify` exportiert `dump.mjs` die ungeprüfte Fassung; das Spiel ersetzt sie, falls der Autopilot
  entschärft (hier 0 von 5). Strecken-Schalter per Umgebung (`STUNT_WELT`, `STUNT_BREIT`, `STUNT_STUNT`, `STUNT_PFLICHT` …,
  defs.js:8–93) ändern die Geometrie – der Export nennt die Maße im Kopf (`welt`).
* **.TRK-Deko-Stücke** (nicht befahrene Spuren, Kreuzungen) bekommen s = −1; deren Markierungen bräuchten eine eigene
  Längskoordinate.
