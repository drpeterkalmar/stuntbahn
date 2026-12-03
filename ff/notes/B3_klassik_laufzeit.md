# B3 – klassik-Laufzeit: Render-Taille, Szenen-Inventar, Headless-Lauf

Stand: Arbeitsbaum `/home/hermes/dev/stuntbahn-sb2` (Branch sb2, klassik 0.22.0, three r186), 03.12.2026.
Prototypen: `ff/proto/B3/headless.mjs` (Pflicht), `ff/proto/B3/inventar.mjs` (Zusatz: gemessenes Szenen-Inventar).
Ausgaben: `ff/proto/B3/out/lauf.json`, `lauf_leicht.json`, `lauf_hoch.json`, `inventar.json`. Nichts in `src/` geändert.

## Kernaussagen

1. **Die Spiellogik ist renderfrei.** `track/`, `physics/`, `ai/`, `core/` und fast ganz `game/` importieren kein three.js.
   Kamera (`gfx/camera.js` CameraRig) und Kino-Kamera (`game/cinecam.js`) brauchen three nur als Mathe bzw. gar nicht.
   **Belegt:** `headless.mjs` baut Strecke 4711-1, fährt 23 Sim-s mit Autopilot bzw. Leicht und liefert je Bild Auto, 4 Räder
   und Kamera-Pose aus dem echten CameraRig. Dazu braucht es nur `tests/node/three_haken.mjs`, kein DOM und keinen Renderer.
2. **Die Render-Taille ist eine Funktion:** `main.js drawFrame()` (2067–2097) zeichnet jedes sichtbare Bild (Minikarte,
   Lack-Spiegel, Kino-Look/Post/`renderer.render`, Cockpit- und Scheiben-Overlay, Kopie der Karte). Daneben gibt es sieben
   Nebenstellen, die ebenfalls GPU-Arbeit machen:
   - Cockpit-Spiegel 1841
   - Erst-Zeichnung 1382/1986–2025
   - Start-Probe 373
   - Schatten backen 451/738
   - Shader vorübersetzen 337/353/752
   - GPU-Arbeit beim Laden: PMREM in `env.js:96–123`, Himmels-Würfel in `uno.js:58`, KTX2 in `materials.js:23`
   - Clip-Aufnahme 1138/1882
3. **Je Bild reichen dem Backend Kamera plus Autos.** Die Autos kommen als Körper-Pose plus 4 × (Einfederung,
   Abrollwinkel, Lenkwinkel, Kontakt). Das ist genau der Datensatz, den `race.rec` ohnehin mit 60 Hz aufzeichnet
   (`race.js:1754–1762`, 16 Floats). Die Pose zeichnet das Spiel interpoliert (`main.js:1721–1738`), die Räder aus dem
   letzten Physikschritt.
4. **Einhängen braucht ~15 Eingriffsstellen in `main.js`**, alle hinter einem Schalter (Liste in §2.2). UI, Physik, Eingabe,
   Replay, Highlights und Kamera bleiben unverändert.
   **Fallstrick:** `track.decoPlan` entsteht als Nebenwirkung von `gfx/deco.js:317–320` (buildDeco). Lesen tun ihn
   Spiel-Teile: `cinecam.js:154/251` (Fan-Cam, Zielbogen) und `main.js:426/1644`. Ohne buildWorld muss man `planDeco`
   (rein, `track/deco.js`) selbst aufrufen.
5. **Ohne Umleitung würde viel umsonst geladen und gerechnet:**
   - Themen-Pakete (HDRI + PMREM, sky.jpg, KTX2-Boden/-Fels, Pflanzen-Atlas)
   - 15 KTX2-Grundtexturen samt WASM-Transcoder
   - 4 Auto-GLBs (1,4 MB)
   - buildWorld: 1,6 s CPU in Node, 452 k Dreiecke
   - Vertex-AO
   - Impostor-Atlanten
   - Shader-Vorwärmen
   - Start-Probe (24 Bilder mit `readPixels`)
   - Qualitäts-Autopilot mit GPU-Zeitabfragen
   - Service-Worker-Vorab-Cache (35 der 39 `assets/`-Einträge in sw.js sind klassik-Grafik)

   Schalter und Stellen: §2.4.
6. **Das Automodell weicht von der Physik ab.** Rad-x und Radradius des Modells sind nicht die der Physik
   (Modell FL x = 0,827 / HL x = 0,938 m gegen Physik 0,86 / 0,88 m; rVis 0,360 gegen wheelR 0,345 m). Die Formel aus
   `carmesh.js:424–431` mit den gemessenen Konstanten steht in §3.3. F&F muss die Räder seines eigenen Modells mit
   (comp − comp0) einfedern, nicht die Physik-Radmitten übernehmen.

## Belegt (gelaufen) – Zahlen der Prototypen

Alle Läufe einzeln mit `nice -n 10 node --max-old-space-size=600 …` (Node 26.7), Server mit Fremdlast (Load 6–7).

| Lauf | Aufruf | Ergebnis |
|---|---|---|
| Autopilot (Standard) | `headless.mjs` | Strecke 4711-1 „Heulende Wirbelbahn“: 1227 Linienpunkte, 1584 m, Rundkurs, Autopilot-Probefahrt 44,14 s, nicht entschärft, Bau + Probefahrt 1061 ms. 690 Bilder (3 s Countdown + 20 s), 2760 Schritte, **627,5 m, max. 184,7 km/h, 14,0 ms Rechenzeit je Sim-Sekunde** (Physik 9,8 · 2 Kamera-Rigs 3,3), **RSS 141 MB**, 0 Crashs, JSON 636 KB |
| Leicht (Store-Standard: Brachial, Extras auto) | `--modus=leicht --out=…/lauf_leicht.json` | 657,7 m, max. 188,3 km/h, 2 × Nitro automatisch, **26,6 ms je Sim-s** (Physik 22,0: Drift-Regler), RSS 151 MB |
| Hochformat, 4 Kameras | `--aspekt=0.4615 --kamera=chase,cockpit,bumper,tv --sek=8 --countdown=0.5` | Verfolger fovY 64,6° → 90,9° (waagrecht ~50°), Cockpit 75° senkrecht (Kappe), viewOffset y 0,20; TV 24,7–25,3°; 22,2 ms je Sim-s (4 Rigs 7,4) |
| Inventar | `inventar.mjs` | 137 Zeichen-Objekte (103 Mesh, 30 InstancedMesh, 4 Sprite), 451 699 Dreiecke (Instanzen ausmultipliziert), buildWorld 1603 ms (Node, Stufe Kino, Thema Land), RSS 203 MB, keine Fehler |

**Weitere belegte Einzelheiten aus `lauf.json`:**
- Mit Takt 30 und Tempo 1 hat jedes Bild genau 4 Schritte und alpha = 0. Das gezeichnete Auto liegt damit genau einen
  Physikschritt (8,3 ms) hinter dem Physikzustand, die Räder nicht. Im Browser schwankt alpha mit dem Bildabstand.
- Verfolger 5,3–7,6 m hinter dem Auto, fovY 62° im Stand bis 69,8° bei 181 km/h.
- Keine null-Felder in den drei Läufen. In den 20 s auf 4711-1 hatten alle Räder immer Bodenkontakt (keine Sprünge),
  Belag immer ROAD (0). Lenkwinkel vorn −0,19…0,11 rad, hinten 0; Einfederung 0,021–0,232 m. `rot` ist der
  aufsummierte Abrollwinkel, nicht modulo 2π (1820 rad ≈ 628 m / 0,345 m).
- Cockpit 16:9: fovY 46,69° (= 75° waagrecht) mit `setViewOffset(1.7778, 1, 0, 0.18, 1.7778, 1)`.
- Ruhe-Einfederung 0,0455 m (= mass·g/4/k).

## 1. Abhängigkeitskarte `src/**`

Gemessen per Import-Scan (Python, `import … from`, `THREE.X`-Verwendung, DOM-Zugriffe). Belegt durch die Läufe: alles, was
`headless.mjs`/`inventar.mjs` importieren, läuft in Node.

| Klasse | Module |
|---|---|
| **A. Ohne three, ohne DOM** (reine Logik, Node-fähig) | `track/*` (alle 35, auch Generatoren, `verify`, `pruefung`, `deco.js` = planDeco, `kulisse*.js` = Planung, `themes/wetter/zeit.js` = Daten); `physics/*` (7); `ai/*` (5); `core/*` (5); `game/`: action, cinecam, highlights, jumpassist, lohn, mut, online*, race, rennfeld, replay, sammlung, stunts, warn, zielshow, zielstunt; `gfx/`: carlod, gauges, schmuck, tierform, kern/autopilot (GrafikAutopilot; nur `GpuZeit` braucht `gl`), kern/oktaeder, kern/taau_mathe, kern/startprobe (bis auf `messeBilder`: rAF + readPixels); `net/*` (ohne gfx; bc/trystero brauchen Browser-APIs); `ui/qr`, `ui/n40optionen` |
| **B. three nur als Mathe** | `gfx/camera.js` (schreibt eine PerspectiveCamera: position/up/lookAt/fov/setViewOffset), `game/ghost.js` (Slerp, schreibt `vis.root`-Pose) |
| **C. DOM/Speicher, ohne gfx** | `game/input.js` (Tasten, Gamepad, Neigen), `game/store.js`, `game/trklib.js`, `game/stern.js` (localStorage), `audio/sound.js` (WebAudio), `ui/ui.js` (116 KB DOM; importiert aus gfx nur Konstanten: PAINTS, LINE_LEVELS, BLUR_LEVELS, SCH), `ui/online.js`, `ui/gmeter.js` + `ui/minimap.js` (2D-Canvas), `ui/cliprec.js` (kopiert das **WebGL-Canvas** per drawImage → MediaRecorder) |
| **D. Szene, Geometrie, Materialien** (three-Objekte; Canvas-Texturen über `document`) | `gfx/world.js` (Banner-Canvas), `deco.js` (GLB + fetch + Canvas), `deko.js`, `kulisse.js`, `kulisse2.js`, `tiere.js`, `jumpdeck.js` (Canvas), `carmesh.js` (GLB, Canvas), `gegnervis.js` (Canvas-Schild), `schadenvis.js`, `schadenlook.js`, `fx.js`, `pyro.js`, `lineviz.js`, `zeit.js`, `wetter.js`, `cockpitmat.js`, `kern/impostor.js` (TextureLoader) |
| **E. Renderer/GPU** | `main.js`, `gfx/materials.js` (makeMaterials klärt ein Render-Target, KTX2-Lader `detectSupport(renderer)`), `env.js` (PMREM, Schatten backen), `themes.js` (KTX2, PMREM über env), `uno.js` (CubeCamera-Bake), `kinolook.js`, `post.js`, `kern/taau.js`, `kern/reflex.js`, `minikarte.js`, `cockpit.js` (eigene Szene + Spiegel-RT), `scheibe.js`, `quality.js` (Pixeldichte, Schattenkarte; selbst ohne three-Import, bekommt renderer/sun übergeben) |

Geprüft mit grep: In `track/ physics/ ai/ core/ game/ net/` importiert nur `game/ghost.js` three. Aus gfx/ui/audio
importiert dort nur `game/replay.js`, und zwar `gfx/gauges.js` (selbst three-frei).

### main.js (2225 Zeilen) – Gliederung

| Zeilen | Inhalt |
|---|---|
| 1–84 | Imports, VBUILD, `DT = 1/120` (80), URL-Parameter, `window.__app` |
| 85–141 | **GPU-Objekte:** WebGLRenderer auf `#c` (86–94), Scene/Camera (95–97), Quality (104), KinoLook bzw. Post (111/120), Mip-Bias in ShaderChunk (118), Reflex-Schalter (129–131), ImpostorBibliothek (133), Minikarte (141) |
| 143–162 | resize/orientationchange (setPixelRatio, setSize, camera.aspect, Hoch/Quer) |
| 164–232 | Input, Store, UI, CameraRig, Sound, Bibliotheken; globaler Zustand (env, race, replay, gegner, onl, schaden, mode, cine, show, acc/timeScale, prevPose, blurCut, act) |
| 234–254 | ghostify, startRueckfall |
| **256–358 Boot** | Himmel/Nebel/Sonne (261–273), ThemeManager + prefetch (274–276), Auto/Deko/KTX2 laden (277–278), makeMaterials (280), makeCar + Bremslicht + Scheinwerfer + Geist (282–306), DynReflex (300–304), GegnerVis/Trümmer/Cockpit/LineViz/CarFX/PyroFX/AirMotes/Scheibe (307–314), erste Strecke (316–323), Vorwärmen (324–325), startAutopilot (326), **Menü-Verdrahtung `ui.bind` (330–334)**, Drop, Menü, Hintergrund-Vorwärmen (337), **Service Worker (340)**, Ton (341), ?race/?raum (342–346), Auto-LOD nachladen + compileAsync (348–354), GpuZeit (356), rAF (357) |
| 360–384 | **Qualitätsautomatik** startAutopilot: Gerätespeicher bzw. Start-Probe `messeBilder(render)` |
| 386–501 | Thema/Wetter/Tageszeit: themeOf, wendeWetter, nachtAufbauen, schattenNeu, zeitAnwenden (Shader neu übersetzen), tunnelAuto, setZeit/setWetter |
| **502–590 Strecke bauen (generiert)** | modeOf, **loadGenerated** (Cache → loadTrack; sonst Worker-Prüfung nebenher bzw. pruefeZufall), Prüf-Worker (pruefungStarten/Fertig/Abwarten) |
| 592–711 | .TRK-Import (loadImported mit probeLap, playImported, importFiles, deleteImported, initDrop), geparkte Autos |
| **713–764 loadTrack** | prepare → `themes.use` (722) → wendeWetter → Impostor vorladen (726) → **buildWorld** (728) → Vögel → Reflex-Ebene → `scene.add` → Tunnel-Shader → geparkte Autos → **bakeStaticShadow** (738) → zeitAnwenden → vaoAuftrag (744) → `rig.setTrackCams` → `lineViz.build` → `karte.setTrack` → programmfest → quality → **compileAsync** (752) → pyro.prepare → erstFaellig → Vorschau-Race |
| 766–922 | Online (onlineApp, OnlineSpiel/Ansicht laden, startOnlineRace, Kurzrufe, onlineNachFrame) |
| 924–1045 | **startRace** (924–989), retry, newTrack, setTheme, setZuschauer, setAssist, setPaint, toMenu |
| 1046–1079 | Schaden (schadenBild, schadenTreffer), gegnerAus, gegnerStand |
| **1080–1166 Replay/Highlights/Film** | startReplay (Replay aus `race.rec`), marksOf, ensureFilm/buildFilm, Film in Häppchen (filmStart/filmSchritt), **startCine** (CineCam, FilmPlayer, ClipRecorder 1138), endCine |
| 1167–1253 | Zielshow (showTau, startShow, showTick, **showCamera**, endShow, pyroTick) |
| 1255–1303 | Ton im Kino-Replay, Ideallinie, **cycleCam**, rotated (Drehen → Pause), resetCar, togglePause |
| **1305–1391 Rennschleife** | `frame`/`bild`: Eingabe + Tasten (1322–1334); **fester Sim-Schritt 1/120 s mit Akku** `acc += rdt·timeScale·act.physK` (1341), höchstens 14 Schritte, sonst Akku verwerfen (1345–1358); vor jedem Schritt `prevPose = car.snapshot()` (1346); Gegner/Online/Schaden/Geist/fx je Schritt; Replay-/Film-Uhr (1363–1376); GPU-Zeit um `render()` (1380–1385); Vertex-AO-Häppchen (1389–1390) |
| 1393–1437 | schadenSchritt, Gegner-Schritt/-Funken |
| 1438–1511 | Action-Momente (Zeitlupe, Tipp-Speicher, **actionKamera** 1496–1511) |
| 1512–1539 | handleEvents (Reset/Skip/Rewind → `rig.init = false`, `prevPose = null`; Ziel → Zielshow) |
| 1541–1605 | Cockpit-Layout (DOM-Maße), cockpitValues, G-Meter, carLocalBox |
| 1607–1675 | Schmuck-Ereignisse, Pyro an Stunts, Jubel (decoUniforms.uCheer) |
| **1676–1884 render** | Uniform-Zeit (1680–1691), Wetter/Luft (1693–1711), **Pose + Interpolation** (1714–1739: `a = acc/DT`, lerp/slerp prevPose → car; Replay aus `replay.pose()`), Bremslicht (1743–1750), Kulissen-Ticks/Ampel (1751–1761), **Kamera:** Menü-Kreisfahrt (1762–1772), Kino/Show/Rig/Action (1782–1784), Sonne folgt Auto (1786–1788), Nitro/Geist/Karte/Gegner/fx/Schaden/Ideallinie (1790–1820), Himmel an der Kamera (1821), HUD/Ton (1822–1825), Cockpit inkl. Spiegel-RT (1834–1843), G-Meter, Kino-/Action-Effekte (1855–1879), **drawFrame** (1880), Clip-Bild (1882) |
| 1886–1933 | cineFx, **cineCamera** (CineCam → camera, Bullet-Time-Kreisfahrt) |
| 1935–2065 | Reflex-Optionen/Vorwärmen, actionVorwaermen, **Erst-Zeichnung** (1975–2025), programmfest (2026–2057), **vorwaermenHintergrund** (2059–2065) |
| **2066–2097 drawFrame** | `karte.vorher` → reflNaechste → Auto-LOD → `reflex.update` → `kino.render` (bzw. `post.render`/`renderer.render`) + Overlay (Scheibe, Cockpit) → `karte.kopie` |
| 2099–2140 | karteTick, heatOf |
| 2142–2223 | Debug-API `window.__game` (sim, teleport, drawOnce, bild, manuell …) |

## 2. Render-Taille

### 2.1 Alle Stellen mit Zeichnen oder GPU-Arbeit (abgeleitet aus dem Code, nicht im Browser gelaufen)

| Stelle | Datei:Zeile | Wann | Was |
|---|---|---|---|
| Renderer + Canvas `#c` | main.js:86–94 | Start | WebGL2, antialias, Tonemapping Neutral, PCF-Schatten |
| Pixeldichte, Größe | main.js:144–156, quality.js:22–26 | resize, Stufenwechsel | `setPixelRatio`/`setSize` (Zeichenpuffer in voller Größe) |
| Mip-Bias | main.js:118, materials.js:11 (kern/taau.js) | Start | ändert `THREE.ShaderChunk` (alle Shader) |
| KTX2 vorladen | main.js:278 → materials.js:23–36 | Start | WASM-Transcoder, 15 Texturen (asphalt/concrete/grass/pad/metal × diff/nor/arm) |
| Platzhalter-Schatten-RT | materials.js:49–52, 566 | makeMaterials | 1×1-DepthTexture leeren |
| Themen-Paket | themes.js:55–78 (main.js:274/514/722) | je Landschaft | sky.jpg, **env.hdr → PMREM** (env.js:96–123), KTX2-Boden/-Fels, Pflanzen-Atlas |
| Himmels-Würfel (Look „Uno“) | uno.js:33–76 (über themes.js:147) | je Landschaft | CubeCamera 6 × 512² Halbfloat |
| Impostor-Atlanten | main.js:133/726, kern/impostor.js:17–30 | je Strecke (ab Standard) | Texturen laden; gebacken wird offline (`tools/build_impostor.*`), zur Laufzeit nicht |
| **Statischer Schatten** | env.js:126–159 (main.js:738, 451) | je Strecke und Lichtwechsel | Tiefenkarte 1024/2048/4096² der Ebene 1 |
| Vertex-AO | main.js:744, 1389; world.js:29–49 | erste Bilder | CPU, danach Attribut-Upload |
| Nacht-Lichtkarte | main.js:427, zeit.js:322–340 | Abend/Nacht | CPU → DataTexture |
| Shader neu übersetzen | main.js:457–460 (Tageszeit), 736 (Tunnel) | Wechsel | `needsUpdate` auf allen Materialien |
| **Shader vorübersetzen** | main.js:752 (compileAsync), 337 → 2059–2065 (kino.vorwaermen kinolook.js:563–606, Cockpit), 353 (Auto-LOD), minikarte.js:274 | Laden/Menü | Programme bauen |
| **Erst-Zeichnung** | main.js:1382 → 1986–2025 | 1× je Strecke | ganze Szene in 1×1-Ziele (MSAA 4/0), 1 Pixel Bildschirm, Cockpit, Spiegel, Karte |
| Vorwärmen Reflex/Action | main.js:324–325 → 1950–1964 | Laden | `render()` bzw. 4 × `drawFrame` (nur ohne GLATT.vorwaermen) |
| **Start-Probe** | main.js:373, startprobe.js:77–90 | 1. Start je Gerät | 24 × `render(1/60)` + `readPixels` |
| GPU-Zeit | main.js:356, 1383–1385; kern/autopilot.js GpuZeit | je Bild (Automatik) | Timer-Query um `render()` |
| Qualitätsautomatik | main.js:1319, quality.js:43–61/103–139 | je Bild | Renderskala, Deko, Auto-Schatten, Stufe → wirkt auf Renderer/Kino |
| **Hauptbild** | main.js:2067–2097 | je Bild | siehe unten |
| – Minikarte | minikarte.js:317–340 (vorher, eigenes RT 20/15 Hz), 343–360 (kopie in die Ecke) | je Bild | eigene Szene + Blit in den Hauptpuffer |
| – Lack-Spiegelung | kern/reflex.js:78–90 | je Bild (nur ?reflex=1) | 1 Würfelseite |
| – Kino-Look | kinolook.js:733–875 | je Bild (Standard/Kino) | Szene → RT (Renderskala, MSAA 4 auf Kino), TAAU-Resolve (kern/taau.js:285–325, Standard aus), SSAO, Bloom 3–4 Stufen, DOF, Unschärfe, Sonnen-Sicht, Endbild; danach `overlay` |
| – alter Weg | post.js:150–201 bzw. `renderer.render` (main.js:2094) | ?look=n22 bzw. Einfach | Unschärfe-RT oder direkt |
| – Overlays | scheibe.js:62–75 (Regen), cockpit.js:622–629 (Cockpit-Szene über dem Bild) | Cockpit/Stoßstange | `autoClear = false` |
| **Cockpit-Spiegel** | main.js:1841 → cockpit.js:586–619 | jedes 4. Bild im Cockpit | ganze Weltszene in 256×80-RT |
| **Clip-Aufnahme** | main.js:1138, 1882; cliprec.js:14–57 | Kino-Replay „🎥 Video“ | `drawImage(webglCanvas)` je Bild → MediaRecorder |
| Debug | main.js:2153 (renderer.info), 2215 (drawOnce), 2222 (bild) | Tests | – |

### 2.2 Umleiten auf einen fremden Renderer – konkrete Eingriffsstellen (abgeleitet)

Ziel: three.js behält einen eigenen, unsichtbaren Mini-Canvas, das F&F-Canvas zeigt das Bild. Vorschlag: ein Schalter
`BACKEND` (z. B. `?backend=ff`), sonst bleibt alles wie heute.

| # | Stelle | Eingriff |
|---|---|---|
| E1 | main.js:86–87 | `canvas = BACKEND ? document.createElement('canvas') : #c` (nicht im DOM, `antialias: false`); `#c` (bzw. eigenes F&F-Canvas) an `backend.init({ canvas, dpr })`. **Zwei WebGL2-Kontexte auf der Seite:** den three-Kontext 1×1 halten |
| E2 | main.js:144–156 resize | im Backend-Betrieb `renderer.setSize(1, 1, false)` und `backend.resize(w, h, quality.pixelRatio())`. `camera.aspect = w/h` muss bleiben: rig, cine, Hochformat-Regeln und `.project(camera)` in 905/1865 rechnen damit |
| E3 | **main.js:2067 drawFrame** | erste Zeile: `if (BACKEND) { BACKEND.frame(kamera(), autos(), o.dt, fx(o)); return; }`. Damit entfallen Minikarte (vorher/kopie), Lack-Spiegel, LOD, Kino/Post/Render, Overlays |
| E4 | main.js:1841 | `cockpit.renderMirror` überspringen (sonst ganze Szene in ein RT). Stufe 1: Cockpit-Ansicht aus (CAM_MODES ohne 'cockpit') oder Cockpit-HUD, weil der Innenraum eine three-Overlay-Szene ist |
| E5 | main.js:1382 + 337 + 353 + 752 + 756 | Erst-Zeichnung, Hintergrund-Vorwärmen, LOD-compile, compileAsync, pyro.prepare aus. Per URL heute: `?vorwaermen=0` **und** `?actionwarm=0`, sonst zeichnet actionVorwaermen 4 Bilder (1961–1963) |
| E6 | main.js:326/363–384, 1319, 1380–1385 | Start-Probe und Autopilot aus: heute `?startprobe=0&autopilot=0&q=<Stufe>`. Die Regelgrößen (Renderskala, Deko, Auto-Schatten, Kino-Stufe) wirken nicht auf F&F. F&F regelt selbst. Die feste Stufe bleibt als Detailgrad der Daten (deco-Plan, fx.rich, Wetter-Look) |
| E7 | main.js:274–278, 514, 722, 726 | ThemeManager/KTX2/HDRI/Impostor/Auto-GLB/Deko-Assets nicht laden; nur `env.theme = themeOf(layout)` (396) setzen. Thema, Wetter und Zeit gehen als Daten an `backend.buildWorld` bzw. `backend.setLook` |
| E8 | **main.js:728 buildWorld** (+730 Vögel, 732, 737 geparkte Autos) | statt dessen `backend.buildWorld(track, szene)`. **Dazu `track.decoPlan = planDeco(track, { ideal, prof, tier, seed, veg, themeId })`** wie gfx/deco.js:317–320, sonst fehlen Fan-Cam/Zielbogen-Standorte (cinecam.js:154/251) und Pyro (main.js:1644) |
| E9 | main.js:738, 451 | bakeStaticShadow aus (`env.bakedDir` trotzdem setzen) |
| E10 | main.js:744/1389 | vaoAuftrag aus (heute `?vao=0`) |
| E11 | main.js:750, 1686–1691, 1751–1761, 1805–1820 | programmfest, Deko-lite-Schalter und Uniform-Ticks laufen leer. Brauchbare Daten (Ampel, Jubel, Ideallinie, Pyro-tau) dem Backend als `fx` reichen |
| E12 | main.js:1719/1738 `carVis.sync`, 1796 Geist, 1800–1804 `gegnerVis.sync` | Daten dafür ins `autos`-Feld. **Achtung:** karteTick (2117–2127) und rufeBild (899–901) lesen Gegner-Lagen aus `gegnerVis.autos[i].car.root`. Die Interpolation (gegnervis.js:97–107) als reine Funktion herausziehen oder gegnerVis ohne Modelle laufen lassen |
| E13 | Minikarte main.js:141, 748, 2068/2091 | zeichnet in den three-Hauptpuffer (Ecke) → im Backend-Betrieb unsichtbar. Stufe 1: `?karte=aus` oder den three-Canvas selbst als kleines sichtbares Overlay an `ui.karte` (dann in `kopie` den Viewport auf 0/0 statt Bildschirm-Ecke) |
| E14 | main.js:1138/1882 ClipRecorder | `new ClipRecorder(backend.canvas, …)`. F&F muss im selben Task kopierbar sein (`preserveDrawingBuffer` oder `rec.frame` direkt nach `backend.frame`) |
| E15 | index.html:156–166, main.js:340, sw.js (39 `assets/`-Einträge: 27 × tex, 4 × car, 2 × sky, 1 × hdr, 1 × deco, 2 × snd, 2 × sammlung) | eigene Vorab-Liste für den Backend-Betrieb: die 35 Grafikdateien weglassen, Ton und Streckensammlung (`assets/sammlung.bin/json`, game/sammlung.js) behalten; sonst lädt der Service Worker klassik-Grafik umsonst (bzw. `?nosw`) |

**Bildeffekte ohne Kino-Look fallen von selbst auf DOM zurück.** Ist `kino.pipeline` aus, zeichnet main.js
Action-Blitz/Vignette, Tempo-Streifen und Kino-Weißblitz als CSS: `ui.actionFx(afx, !kinoAn)` (1873),
`ui.cineFx(…, !(kino && kino.pipeline))` (1895), `ui.boost` (1795). Mit `kino = null` bzw. Stufe Einfach bleiben diese
Effekte also sichtbar, ohne dass F&F sie kennt. DOF, Bewegungsunschärfe, Hitzeflimmern und Feuerwerksblitz kämen dann
aus den `fx`-Daten.

### 2.3 Vorschlag schmale Schnittstelle

```js
// src/backend/<name>.js – main.js ruft nur diese Funktionen (alle anderen Module unverändert)
backend = {
  canvas,                                   // sichtbare Leinwand (eigener WebGL2-Kontext)
  async init({ canvas, dpr }),              // statt main.js:86–141 (GPU-Teil)
  async buildWorld(track, szene),           // je Strecke, statt loadTrack:722–752
  //   track: batches[{ mat, chunk, pos, nrm, uv, road(aRoad vec4)?, col?, idx }], terrain{ ext, step, nx, H/Hr, height(x,z), waters },
  //          decals (start/cp/sign/car), jumps, obstacles, bounds, line (px/py/pz, tx…, bx…, nx…, s, loop, tube, air), decoPlan (planDeco), Tunnel-Läufe
  //   szene: { themeId, themeDef, wetter, zeit, tier, seed, sunDir? }
  setLook({ wetter, zeit, tier }),          // statt wendeWetter/zeitAnwenden – ohne Neubau
  frame(kamera, autos, dt, fx),             // je Bild, statt drawFrame (main.js:2067)
  //   kamera: { pos[3], quat[4], up[3], fovY (Grad, senkrecht), aspect, near, far, viewOffset: null | [fullW, fullH, x, y, w, h], schnitt, ansicht }
  //   autos:  [{ id: 'spieler'|'geist'|'g<n>'|'o<pid>', sichtbar, pos[3], quat[4], raeder: [{ comp, spin, steer, kontakt }] × 4 (FL, FR, HL, HR),
  //             lenkVersatz, nitro 0…1, bremse 0…1, lack, geist (durchsichtig), lodHinweis? }]
  //   fx:     { run, speed, boost, cut, dof?, flash?, white, whip?, action?, heat?, weltUhr, ampel:[an, los], jubel:{x,z,w}, pyroTau, ideallinie? }
  resize(w, h, dpr),                        // statt renderer.setSize (main.js:149)
  ereignis(e),                              // optional: race.events (crash, stunt/landing, checkpoint, nitro, hop, reset …) → Partikel/Funken im Backend
  dispose(),
};
```

- **Kamera:** `camera.position/quaternion/up/fov/aspect/near/far` nach `rig.update` bzw. `cineCamera`/`showCamera`/
  `actionKamera` (main.js:1762–1784, 1900–1933, 1206–1217, 1496–1511). `fov` ist der senkrechte Bildwinkel in Grad
  (three.js). Im Cockpit kommt eine asymmetrische Projektion dazu (`setViewOffset`, camera.js:446–448). F&F muss die
  Verschiebung oder eine Projektionsmatrix übernehmen.
- **Autos:** dieselben Größen, die `race.rec` aufzeichnet (race.js:1760: pos, q, steerAng, spin vorn/hinten,
  comp × 4, Tempo, Drehzahl). Ein Backend kann Rennen, Replay und Kino-Replay damit gleich behandeln. Im Replay liefert
  `replay.pose()`/`phys()` die Werte (replay.js:52–74).
- **Achsen:** Welt y oben, Meter, Weltmaßstab 2. Auto-lokal x rechts, y oben, z hinten (vorwärts = −z). Quaternion x,y,z,w.

### 2.4 Was umsonst geladen bzw. gerechnet würde – Schalter (heute vorhanden) und Stellen

| Posten | Stelle | heutiger Schalter |
|---|---|---|
| HDRI env.hdr → PMREM, sky.jpg | themes.js:61–64, env.js:96–123 | keiner (`?hdr=512` nur kleiner) → E7 |
| KTX2 (15 Grund- + Themen-Texturen, WASM) | main.js:278, materials.js:23–47, themes.js:67–68 | `?ktx=0` (dann aber WebP: materials.js:102) → E7 |
| Themen-Pakete `assets/themes/<sky>/…`, Pflanzen-Atlas | themes.js:55–78 | keiner → E7 |
| Auto-GLB 872 KB + LOD 249/171 KB + geparkte 106 KB | carmesh.js:34–75, main.js:277/348 | `?lod=0` (nur LOD) → E7; Box/Radlagen als Konstanten (§3.3) |
| Deko-Assets (veg_atlas, rocks.glb, Kies) | deco.js:25–44 | `?deko=aus` (buildWorld ohne Deko), `?deko=n28` (ohne Vögel/Luft/Wolken/Bremslicht) |
| buildWorld (1,6 s CPU in Node, 42 520 AO-Strahlen, 452 k Dreiecke) | main.js:728 | keiner → E8 |
| Impostor-Atlanten | main.js:133/726 | `?impostor=0` |
| Shader-Vorübersetzen, Erst-Zeichnung | main.js:337/353/752/1382, kinolook.js:563 | `?vorwaermen=0` + `?actionwarm=0` (bzw. `?glatt=0`) |
| Start-Probe, GPU-Zeit, Autopilot | main.js:326/356/1319 | `?startprobe=0`, `?autopilot=0`, `?q=0…2` |
| Statischer Schatten, Vertex-AO | main.js:738/451, 744 | `?vao=0`; Schatten: keiner → E9 |
| Lack-Spiegel | main.js:129/300 | Standard schon aus (nur `?reflex=1`) |
| Kino-Look-Durchgänge | main.js:111 | `?look=0` (Einfach: direkt) bzw. `?look=n22` (Post) |
| Minikarte | main.js:141/2068 | `?karte=aus` |
| Service-Worker-Vorab-Cache | index.html:156–166, sw.js | `?nosw` |

## 3. Szenen-Inventar nach buildWorld plus Autos

### 3.1 Welt (belegt: `inventar.mjs`, Strecke 4711-1, Thema Land, Stufe Kino, ohne Impostor-Atlas)

| Gruppe | Objekte (Name: Art, Material) | Dreiecke |
|---|---|---|
| Strecke | `trk<MAT>@<Kachel>`: je Material und Kachel ein Mesh (world.js:82–89). 4711-1: ROAD 10 Meshes/2452, KERB 9/3464, PAD 10/4904, STEEL 3/108. Attribute position, normal, uv, **aRoad** (Markierungen, nur Fahrbahn-Mats), color optional | 10 928 |
| Gelände | `terrain-near` (Mesh, M.grass, Vertex-AO als color), `terrain-far` (Fernring) | 32 808 + 9 152 |
| Bäume | `trees0`/`trees1` (InstancedMesh, M.tree[0/1] Karten, 7031 + 7049 Instanzen; ab Standard mit Atlas: Impostors) | 84 480 |
| Deko (gfx/deco.js) | deco-tyres (InstancedMesh, PAINT, 307 Reifenstapel = **85 960**), deco-laub (3889 Inst.), deco-grass (4195 Inst.), deco-rocks0–2 (GLB-Felsen), deco-strips, deco-stands (PAINT), deco-marks (MeshBasic), deco-rails, deco-railposts, deco-bushes, deco-farms, deco-masts, deco-boardposts, deco-huts, deco-fence, deco-signs, deco-crowd | ~171 000 |
| Kulisse (gfx/kulisse.js) | kulisse-horizont (ShaderMaterial), kulisse-nah (PAINT), kulisse-ballons (4 × InstancedMesh), -fahnen, -fahnenmasten, -windraeder, -rotoren, -kamerakraene, -portal-tafel | ~6 400 |
| Kulisse 2 (gfx/kulisse2.js) | kulisse2-bauten (PAINT, 6155), -zuschauer (InstancedMesh, MeshStandard mit Shader-Haltung, 363 Fans geplant, nah vorausgewählt), -zuschauer-schatten, **-ampel** (Shader, 5 Lichter), -leinwand | ~6 500 |
| Banner | `banner` 6 × Mesh (MeshStandard mit Canvas-Textur „START • ZIEL“/„CHECKPOINT“, world.js:268–282); Schilder `signs` (hier keine) | 12 |
| Vögel | `deko-voegel` (Shader, 24 Instanzen, Bahn im Shader) | 192 |
| Szene oben | sky (Shader-Kugel 5000 m), skids (Shader, 1600 Segmente), particles (InstancedMesh 260), sparks (MeshBasic, 160 Funken), pyro (Shader, 2469 Instanzen), ideal-line (Shader), deko-luft (Shader) | 13 648 |

Gesamt mit Auto und Geist: 137 Zeichen-Objekte, 451 699 Dreiecke. Licht: Sonne (DirectionalLight mit Echtzeit-Schatten nur
fürs Auto, Karte 1024), `scene.environment` (PMREM aus env.hdr), `THREE.Fog`. Nachts zusätzlich ein Scheinwerfer
(SpotLight am Auto), Leuchtpunkte (glowMesh) und Laternen (InstancedMesh PAINT, main.js:422–445). Wasser (M.water) und
geparkte Autos (InstancedMesh je Teil, main.js:689–711) kommen auf 4711-1 nicht vor.

### 3.2 MAT-ID (track/defs.js:107–123) → Material (gfx/materials.js:575–628, belegt im Inventar)

| ID | Name | Material (alle MeshStandardMaterial + Shader-Patches: statischer Schatten, Vertex-AO, Tunnel) |
|---|---|---|
| 0 | ROAD | asphalt diff/nor/arm (1/5 m), Farbe #d0d0cc, roughness 1, **patchRoad** (Markierungen aus aRoad, Detail-Normalmap, Nässe/Pfützen, Nacht-Spiegelungen) |
| 1 | KERB | Canvas-Textur rot/weiß + concrete_nor, roughness 0,62 |
| 2 | CONCRETE | concrete (1/3,5), Albedo-Faktor lin(2,7, 2,65, 2,55) |
| 3 | METAL | Riffelblech metal (1/3), roughness 1,35, metalness 0,08 |
| 4 | WALL | concrete (1/2,5), lin(3,4, 3,35, 3,25) |
| 5 | PAD | pad (1/4), lin(1,15) |
| 6 | LINE | **kein eigenes Material** → world.js:83 nimmt CONCRETE (Start/Ziel kommt über aRoad) |
| 7 | STEEL | Farbe #9aa3ad, roughness 0,35, metalness 0,9 |
| 8 | GRASS | **kein M[8]** – Gelände nutzt `M.grass` (grass-Set, Vertexfarben, polygonOffset, patchGrass, Themen-Texturen) |
| 9 | WATER | kein M[9] – `M.water` (transparent 0,88, patchWater) |
| 10 | BANNER | weiß, roughness 0,6 |
| 11 | DIRT | pad (1/3) bräunlich, patchRoad |
| 12 | ICE | asphalt, bläulich, roughness 0,22, patchRoad |
| 13 | PAINT | Vertexfarben (Häuser, Tribünen, Reifenstapel, Laternen …), Schnee-Patch |
| 14 | GLASS | dunkel, roughness 0,06, metalness 0,7 |
| – | M.portal, M.tree[0/1] | Tunnel-Stirnwand (concrete + Vertexfarben); Baumkarten (alphaTest 0,42, alphaToCoverage) |

### 3.3 Dynamische Objekte je Bild und die Quelle ihrer Weltmatrix

| Objekt | three-Objekt (Datei:Zeile) | Quelle je Bild |
|---|---|---|
| **Spielerauto Karosserie** | `carVis.root` (carmesh.js:217; sync 420–423) | Pose = lerp/slerp(`prevPose`, `race.car`, acc/DT) (main.js:1721–1731); Mittel/Original zusätzlich `arcadePose` (1737, Drift-Darstellung); Replay `replay.pose()` |
| **4 Räder** | `wheels[k].pivot` (Lenken, Federn) → `spin` (Abrollen) (carmesh.js:276–284, 424–431) | `race.car.wheels[i]`: comp, steer, spin aus dem letzten Schritt, **nicht interpoliert**. Replay: `phys()` (Lenkwinkel nur vorn, Spin vorn/hinten je achsweise) |
| Radformel (belegt mit GLB-Werten) | | `M_rad = M_auto · T(bx, min(0,12 − (0,36 + 0,345 − comp) + rVis, by + 0,22), bz) · R_y(−steer − lenkVersatz_vorn) · R_x(−spin)`; rVis 0,360; Basis FL (−0,8271, −0,1795, −1,36), FR (0,8271, −0,1795, −1,36), HL (−0,9379, −0,1818, 1,36), HR (0,9379, −0,1771, 1,36); Physik-Radmitte zum Vergleich (±0,86/±0,88, 0,12 − 0,36 + comp, ∓1,36) |
| Auto-Box (Stoßstangen-Kamera, Unschärfe-Maske) | main.js:1597–1605 | belegt: min (−1,137, −0,58, −2,481), max (1,138, 0,658, 2,273); Auto 55 659 Dreiecke (LOD 0) |
| Lenkeinschlag | car.steerAng (car.js:335–336) | Rate steerSpeed, max steerMax/(1 + v/15) + 0,035 |
| Federung | wheels[i].comp (car.js:376–381) | Strahl je Rad von (x, mountY, z) entlang −Oben, Länge rest + wheelR |
| Kontaktschatten | `contact-shadow` (carmesh.js:317, 432–440) | Räder mit Kontakt, Mittel der Radhöhen |
| Bremslicht | `deko-bremslicht` (deko.js:323–340) | `car.input.brake > 0,2 && v > 1` bzw. Verzögerung > 5 m/s² (main.js:1743–1750) |
| Nitro-/Auspuffflammen | `nitro`-Gruppe: 2 × 2 Kegel (Shader) + 2 Sprites (carmesh.js:123–160) | `race.car.boost` (main.js:1792), Replay `replay.nitro()`; Hitzeflimmern an `EXHAUST` (2133–2140) |
| Scheinwerfer | SpotLight + `scheinwerfer-glanz` (main.js:290–296, 462–466) | nur Abend/Nacht |
| Geist | `ghostVis.root` (main.js:298–306) | `ghost.sync` (ghost.js:28–33): gespeicherte Bestfahrt (8 Floats/Bild) bei `race.time`, slerp |
| Gegner/Online | `gegnerVis.autos[i]` (gegnervis.js:57–68) | `gegner.fahrer[i].car`, interpoliert mit `merke()` vor jedem Schritt (main.js:1347; gegnervis.js:90–124); Replay `syncReplay` (Aufnahme 8 Floats); Namensschild-Sprite |
| Trümmer, Dellen | TruemmerVis (schadenvis.js:140–173), schadenZeigen (78–115) | Wurf-Physik **in gfx** (`schritt(dt, world)`); Dellen verformen die Auto-Geometrie (nur mit Schadensmodell, Standard aus) |
| Reifenspuren | `skids` (fx.js:31–93), Ringpuffer | `fx.step` je Physikschritt aus Rad-Kontaktpunkt/-Normale (fx.js:224–) |
| Partikel, Funken | `particles` (fx.js:95–160), `sparks` (162–208) | CPU-Teilchen in fx (Staub, Qualm, Gischt, Landung, Schmuck-Ereignisse, Pyro an Stunts) |
| Feuerwerk | `pyro` (pyro.js:107–158) | Plan `pyroGeo(track)` + Zeit seit der Ziellinie `tau` (main.js:1237–1253) |
| Vögel, Luft-Teilchen | `deko-voegel`, `deko-luft` (deko.js:124–311) | Bahn im Shader (uTime); Luft um die Kamera (main.js:1696–1711) |
| Zuschauer/Tiere, Jubel | `kulisse2-zuschauer` | `kulisse2Tick(camera)` (main.js:1759), `decoUniforms.uCheer` (1661–1675) |
| Startampel | `kulisse2-ampel` | `ampelAus(race.state, countdown, time)` (main.js:1761) |
| Checkpoint-Tore | Portale in den Strecken-Batches + `banner` | statisch; Durchfahrt nur HUD/Funken (schmuckEreignis 1612–1633). **Mut-Tore** werden nicht in 3D gezeichnet (nur HUD, ui.js:916) |
| Ideallinie | `ideal-line` (lineviz.js:93–134; update 164–223) | Farbe je Punkt aus der Bremsrechnung (warn.js), Sichtbarkeit je Fahrhilfe |
| Minikarte | eigene Szene + RT (minikarte.js) | pose.pos, car.v, frame.f, tracker.idx, Checkpoints; Gegner aus gegnerVis-Roots |
| Himmel, Sonne | `sky`, DirectionalLight | sky an der Kamera (1821); Sonnen-Ziel folgt dem Auto (1786–1788) |

## 4. Kamera

Belegt (headless) für Verfolger, Cockpit, Stoßstange und TV, quer und hoch. Die übrigen Werte sind aus dem Code abgeleitet.

- **Je Bild:** `camera.position`, `camera.up`, Blick über `lookAt` bzw. Quaternion (Cockpit), `fov` (senkrecht, Grad,
  three.js), `aspect = innerWidth/innerHeight` (main.js:150), near 0,25 m, far 8000 m (4000 × Weltmaßstab, main.js:96).
  Bei jedem Schnitt `blurCut` bzw. `rig.init = false` (Reset/Rewind/Kamerawechsel) – für TAA- oder Unschärfe-Verlauf
  im Backend.
- **CameraRig** (Klasse camera.js:61, `update` 181–360), Arten chase/cockpit/far/bumper/track/tv (`CAM_MODES` 11):
  - **Verfolger:** 5 m hinter, 1,75 m über dem Auto. Im Flug waagrecht; im Looping +1,2 m entlang Oben.
    Verdeckungsstrahlen gegen `env.world` (362–395, deshalb braucht die Kamera die Kollisionswelt).
    fov 62° + Tempo (bis +14°, über 70 m/s bis +6°) + Nitro +8°.
  - **Hubschrauber:** 11,5 m / 3,8 m.
  - **Stoßstange:** vor der Nase (carBox), fov +6°.
  - **TV:** 32 m seitlich, 9 m hoch, Tele 9–24°.
  - **Streckenmasten:** 18–55°.
- **Cockpit** (399–449): Augenpunkt (−0,34, 0,45, 0,12), Lage geglättet, Federung ausgeglichen, Kopfnicken aus G-Kräften.
  Festes waagrechtes Sichtfeld 75° (`cockpitFov`, 27–30; senkrecht auf 34–75° geklemmt). Horizont ins obere Drittel per
  **`setViewOffset(aspect, 1, 0, 0,5 − horizon, aspect, 1)`**, horizon 0,32 quer / 0,30 hoch.
  Belegt: offsetY 0,18 quer, 0,20 hoch.
- **Hochformat** (`portraitK`, 37–38): Verfolger höher/weiter weg, vfov 88°, höchstens ~96°, Blick in die Kurve voraus
  (aimAhead 132–162). Belegt: fovY 90,9° hoch = ~50° waagrecht. TV-Tele × 1,6.
- **Weitere Kameras außerhalb des Rigs:**
  - **CineCam** (game/cinecam.js, rein rechnend; update 359–507): pos/look/up/fov/focus/dof/whip/fan. Hochformat: Ausschnitt
    über die Breite (492–499). Bullet-Time-Kreisfahrt in main.js:1913–1930.
  - Zielshow-Zielbogen (main.js:1206–1217).
  - Menü-Kreisfahrt: r 7,5 m, h 2,2 m (1762–1772).
  - Action-Momente überschreiben Position, Blick und fov (1496–1511; Cockpit/TV nur Bildeffekte).

## 5. Eingabe und Steuerung (bleibt unverändert)

- **Fahrhilfen** (race.js:56–60, Store-Standard `easy`):
  - Leicht: steerPull 0,82, Tempo-Automatik, Autopilot in Stunts, freies Lenken, Magnet, Luft 1, Zurückspulen auto,
    Ideallinie; Mitlenk-Modell LEICHT (105); Fahrstil Brachial/Sauber.
  - Mittel: MEDIUM_N24 (48: Haftung, TCS, ESC, Bremshinweis, Gas-Rampe 0,45 s, Sprung-Hilfe, Touch-Rampe, Spieltempo 1,0).
  - Original: keine Hilfen.
  - Spieltempo: Leicht/Original 1,25, Mittel 1,0 (GAME_SPEEDS 64–65).
- **Tastatur** (input.js:88–101, main.js:1322–1334):
  - Pfeile/WASD (Lenkung digital gerampt)
  - Leertaste Hüpfer
  - N/Shift Nitro
  - T/Backspace Reset
  - R Zurückspulen
  - C Kamera
  - L Ideallinie
  - M Karte groß
  - Esc/P Pause
- **Gamepad** (input.js:60–87):
  - Stick: Lenken bzw. in der Luft nicken
  - RT/A Gas, LT/X Bremse
  - B Hüpfer, RB Nitro
  - Y Reset
  - Steuerkreuz ◀ Zurückspulen
  - LB Kamera
  - Back Ideallinie
  - Start Pause
- **Touch** (ui.js:95–99, 1254–1291):
  - Leicht: Bildschirmhälften links/rechts (`halves`, Gas automatisch).
  - Mittel/Original: Pads ◀ ▶ links, BREMSE/GAS rechts.
  - Mehrfinger über pointerId.
  - Mittel: Touch-Rampe (TOUCH_RAMP, input.js:18–23).
  - Neigen optional (input.js:48–59).
- **Extras:**
  - Hüpfer 🦘 (3,5 m, Abklingzeit 3 s ab Absprung) und Nitro 🔥 (3 s + 0,7 s, Abklingzeit 5 s ab Ende der Wirkung;
    extras.js:12–48).
  - Knöpfe lösen bei pointerdown aus (ui.js:120–127).
  - Leicht nutzt sie automatisch (autoExtras).
  - Stunt-Punkte verkürzen die Nitro-Abklingzeit (lohn.js).
- **HUD-Knöpfe** (ui.js:78–89): Ideallinie, ↺ Reset (+5 s, RESET_GAP 1 s), 🎥 Kamera (cycleCam main.js:1282), ⏸ Pause,
  💬 Online.
- **Drehen** quer ↔ hoch: Touch lösen und Pause am Touch-Gerät (main.js:1291–1299).

## 6. Prototyp `headless.mjs` – Aufbau

- **Strecke wie im Spiel:**
  - Code „4711-1“ (ui.js:495 → newTrack → loadGenerated) entspricht `generate(4711, 1, genOpt('flat', 0, 1))`.
  - Die Probefahrt wie `pruefeZufall` läuft synchron über `verifySync`.
  - `env.meta` wie loadTrack:718.
- **Rennen wie startRace** mit den Store-Standardwerten. `--modus=autopilot` (`autopilot: true`) oder `leicht`
  (Hände weg, Brachial).
- **Bildschleife wie bild()/render():** Akku `acc += 1/takt · tempo`, ≤ 14 Schritte, `prevPose` vor jedem Schritt,
  Ereignisse wie handleEvents, Pose interpoliert, arcadePose, Räder aus `car.wheels`.
- **Kamera:** CameraRig je gewünschter Art mit `PerspectiveCamera(62, aspekt, 0.25, 8000)`, `setTrackCams`. carBox aus dem
  Ersatzwert von main.js:1603; die gemessene Box steht in §3.3.
- **Ausgabe:** `meta` (Strecke, Auto-Konstanten, Feldbeschreibung), `statistik`, `frames[]`.
- **Optionen:** `--art=gel|3d --gv=2|3` (andere Codes), `--tempo=1.25` (Spieltempo Leicht), `--takt=60`,
  `--kamera=…`, `--aspekt=…`.
- **Nicht nachgebaut:** Action-Momente (Zeitlupe, Kamera-Zoom; im Autopilot-Start ohnehin aus), Gegner, Geist,
  Schaden, Kino-Replay-Kamera (CineCam liefe genauso ohne DOM; nicht ausprobiert).

## Abgeleitet (nicht gelaufen), offene Punkte und Prozess

1. Die Eingriffe E1–E15 sind nicht gebaut. Zwei WebGL2-Kontexte (three 1×1 + F&F) sind im Browser nicht geprüft
   (Handy: Speicher, Kontextverlust).
2. **Cockpit-Innenraum und Innenspiegel** sind three-Overlays (cockpit.js:148–152, 586–629). Im Backend-Betrieb fehlen
   sie. Stufe 1 deshalb ohne Cockpit-Ansicht, oder F&F baut einen Innenraum. Die Cockpit-Szene baut ihre Teile erst in
   `layout()` auf und ist deshalb im Inventar leer.
3. **Minikarte** zeichnet in den three-Hauptpuffer. Lösung offen: three-Canvas als sichtbares kleines Overlay oder ein
   2D-Ersatz.
4. **Partikel und Spuren** leben als CPU-Zustand in three-Puffern (fx.js). F&F braucht sie als Daten (Instanzpuffer)
   oder simuliert sie aus `race.events` neu.
5. Bildeffekte des Kino-Looks (Unschärfe, DOF, Bloom, Hitzeflimmern, Feuerwerksblitz, Action-Farbeffekte): F&F hat
   eigene Effekte. Ohne Kino-Look greifen die DOM-Fallbacks (§2.2).
6. Clip-Aufnahme mit F&F-Canvas, Service-Worker-Liste für F&F-Assets, Qualitätsregelung von F&F statt klassik-Automatik.
7. Das gemessene Inventar gilt für eine flache Stufe-1-Strecke ohne Stunts (keine CONCRETE/WALL/METAL-Batches, kein
   Wasser, kein Tunnel), Thema Land, Tag, ohne Impostor-Atlas. Gelände-/3D-Codes sind mit
   `inventar.mjs --seed=… --d=…` messbar; dort ist die Generator-Option fest `{}`, also nur flach.
8. **Regelverstoß bei den Läufen:** Beide `inventar.mjs`-Läufe wurden mit `free -m … && node …` gestartet. Der Speicherwert
   wurde also nur ausgegeben, nicht als Bedingung geprüft.
   - 1. Versuch: brach ab, weil `self` fehlte. Sein Speicherwert ist nicht mehr nachvollziehbar.
   - 2. Versuch: startete bei **1760 MB verfügbar** (Regel: ≥ 2000 MB). Er belegte 203 MB RSS und lief ohne erkennbare
     Folgen durch.
   - Die beiden ersten `headless.mjs`-Läufe waren ebenfalls unbedingt verkettet, starteten aber bei 2193 bzw. 2239 MB.
   - Der Hochformat-Lauf startete mit echter Bedingung bei 2059 MB.

   Alle Läufe dauerten unter 3 min. Es war jeweils nur ein node-Prozess aktiv, keiner läuft weiter.
9. Belege (Datei:Zeile) wurden nach dem Schreiben per Skript geprüft: ~150 Stellen auf Stichwort ±3 Zeilen,
   Abweichungen korrigiert. Die Zeilen beziehen sich auf den Stand vom 03.12.2026 (main.js 2225 Zeilen).
