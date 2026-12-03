# S1 – Erstes Bild: eine klassik-Strecke im F&F-Renderer

Stand 03.12.2026, Branch `sb2`. Prototyp: `ff/proto/S1/`.
Kennzeichnung: **[belegt: Foto …]** heißt, auf dem rog (AMD Radeon, ANGLE/Direct3D11, Chromium headless) fotografiert und mit dem
Bildprüfer angesehen. **[belegt: Lauf …]** heißt, ein Bau- oder Node-Lauf hat die genannten Zahlen ausgegeben.
**[abgeleitet]** heißt, aus dem Code gelesen und nicht ausgeführt.

## 1. Ergebnis in Kürze

@@KURZ@@

## 2. Aufbau

| Datei | Aufgabe |
|---|---|
| `ff/proto/S1/build.mjs` | Bauskript: klassik-Export (`ff/proto/B2/dump.mjs`) → Weltdaten `out/world.json` → Patch-Kette B4 + B5 + S1 auf das Original `ff/ref/*` → `out/index.html` (+ `out/build.json` mit Bau-Log, `out/ws.js`/`out/main.js` für Node-Proben). Schreibt `ff/proto/S1/patches.json` (S1-Patches als Liste). |
| `ff/proto/S1/s1_jobs.js` | Zusatz-Job `s1land` im Worker-Text (S1-Prelude hinter dem B5-Prelude): Gelände aus dem klassik-Höhenraster im F&F-Geländeformat, Wasser je Rechteck, Fernring. |
| `ff/proto/S1/s1.js` | Seitentreiber: lädt `world.json`, wartet auf `FFR.onready`, baut die Fahrbahn per `Os()` im Hauptthread, schickt `s1land` und die Kacheln (`sbchunk`) an die F&F-Worker, ruft je Bild `FFR.frame` mit fester Kamera und den Autos. Zustand in `window.__s1`. |
| `ff/proto/S1/node_check.cjs` | Node-Probe ohne Browser: echter Worker-Text (`out/ws.js`) im vm, Jobs `s1land` und `sbchunk` mit den echten Weltdaten, Zählung von Vertices, Dreiecken, Materialien, NaN, Indexgrenzen. |
| `ff/proto/S1/shots.py` | Fotoskript für den rog: ein Seitenaufbau, mehrere Ansichten (`__s1.setView`), je Foto Warten auf `__s1.frames > N`, Bericht mit Renderer, Konsole, Seitenfehler. Nutzt Server/Init aus `ff/tools/shot_gpu.py`. Chrome-Profil bleibt erhalten (GPU-Shader-Cache). |
| `ff/proto/B4/ffb.js` | unverändert übernommen (FFR-Zeichner). |
| `ff/proto/B5/custom_jobs.cjs`, `ff/proto/B5/patches.json` | unverändert übernommen (B5-Prelude mit `sbchunk`, `SBN`, `SBWD`-Schaltern). |

Reihenfolge der Inline-Skripte in `index.html`: `#sbwd` (globale `SBWD` – muss VOR main stehen, B5 §7) → `#ws` (Worker-Text mit B5- und
S1-Prelude) → `#ffb` → `#js` (main, gepatcht) → `#s1`. Alle sieben Inline-Skripte werden beim Bau mit `vm.Script` geparst
[belegt: Lauf build.mjs].

### 2.1 Patch-Kette
Alle Anker werden im jeweils aktuellen Text gezählt und müssen genau einmal vorkommen, der Ersatz danach ebenfalls. Ergebnis:
**43/43 Patches** (B4 20 ohne B4-S3, B5 16, S1 7) [belegt: Lauf build.mjs, `out/build.json`].

| id | Datei | Wirkung |
|---|---|---|
| S1-W0 | ws | S1-Prelude (`s1Land`, `s1LandGrid`, `S1K`) hinter das B5-Prelude (Marke `/*B5 Ende*/`). |
| S1-W1 | ws | Dispatcher `Ko()`: `if(SBK(t,a,n)\|\|S1K(t,a,n));…` – Job `s1land` liefert 8 × „land“ wie das Original. |
| S1-M1 | main | Straßen-Shader: gestrichelte Spur-Leitlinien (`step(fract(s/12.),.28)*wide`) bei `SBWD.noLanes` aus. |
| S1-M2 | main | Straßen-Shader: F&F-Startraster-Kästen (`gb`) bei `SBWD.noGrid` aus; die Startlinie bleibt. |
| S1-M3 | main | Schriftzug des Startportals im Textur-Atlas „FAST & FABLE“ → „STUNTBAHN“ (wie Patch B3 der Remix-Kette). |
| S1-M4 | main | Sichtweiten der Kacheln (`xS`, Statik 1150 m, Vegetation 880 m) im Fremdmodus aus `SBWD.xS` (2000/1600 m). |
| S1-S3 | shell | Seitentitel. |

Shader-Probe beim Bau: der Shader-Abschnitt von main wird in Node mit und ohne `SBWD` ausgewertet. Ohne `SBWD` ist der Shader-Text
byte-gleich zum Original, mit `SBWD` sind Leitlinien und Startraster aus [belegt: Lauf build.mjs, `syntax.shader`].

## 3. Datenweg je Weltteil

Strecke: Zufallsstrecke Seed 4711, Schwierigkeit 2, mit Gelände (`--seed 4711 --diff 2 --g`), Schlüssel `4711-2-gp`,
„Heulende Wirbelbahn“, 3001,2 m, 1502 Linienpunkte. Stücke: start, straight, spiral, bridge, slope2, turnS, tr_hwyT, tr_hwy, turnL,
checkpoint, **loop**, bumps, **jump**, cliff, bank, zigzag [belegt: Lauf build.mjs]. Eine zweite Strecke ist für das Stunt-Foto nicht
nötig (Looping Stück 15, Höhe 50,1–73,3 m).

**Fahrbahn → Straßen-Shader (rd).** Der Export liefert `fahrbahn.flach/steil.v7` schon im F&F-Straßenformat (x, y, z, lat, s, hw,
flag). `build.mjs` übernimmt jedes Dreieck mit Flächen-ny ≥ 0,5 (bis 60° Neigung) und verschiebt s um `S0 = 1000` (Abstand zur
Rest-Logik nahe s = 0, B5 §2.4). `s1.js` baut daraus im Hauptthread `bw.road = Os({a, n, ix})`. Ergebnis: **11 962 Dreiecke im
Straßen-Shader, 648 steile Dreiecke (nur Looping) als Statik** [belegt: Lauf build.mjs]. `Os()` bildet die lat/s-Gradienten je Dreieck
exakt, wenn `WEBGL_provoking_vertex` da ist (`Bs = 1` auf dem rog) [belegt: Lauf rog, `__s1.bs = 1`].
Startlinie: `SBWD.sl = start.s + S0 − 68`; `s1.js` setzt nach `FFR.post` wieder `qa.sl = SBWD.sl` (B4 setzt 0), damit `uSt` die
F&F-Startlinie an die klassik-Startlinie legt [abgeleitet; Foto siehe §4].

**Gelände → Job `s1land` (Worker) → `bw.terrain`.** Klassik-Grafikraster 289 × 289 à 5 m (±720 m), Dreiecksteilung wie klassik
(`gfx/world.js:137`). `build.mjs` senkt das Raster unter und neben ebenerdiger Fahrbahn ab (Querlage aus der Fahrlinie: unter der
Fahrbahn 0,3 m, im 1,5-m-Bankett 0,15 m unter Fahrbahnhöhe) und prüft danach jedes Fahrbahn-Dreieck an 7 Punkten gegen das Raster
(Gelände ≥ 5 cm darunter, Brücken/Dämme > 2 m ausgenommen). **1073 Rasterpunkte abgesenkt, Prüfung danach 0 Verstöße** (erster
Durchgang 2 Stellen mit 4,9 cm, nachgebessert) [belegt: Lauf build.mjs]. Bankett (Kies, Material 18) über den Abstand zum Fahrbahnrand
`rd`. Fernring: 71 × 71 à 80 m bis ±2800 m; Randpunkte an die Nahraster-Kante angeschlossen (Minimum − 0,5 m), innere Zellen
entfallen. Node: **8 Teile, 92 180 Vertices, 175 740 Dreiecke, Materialien 19 Gras 88 374 v, 18 Kies 3 228 v, 16 Fels 159 v, 8 Wasser
419 v; keine NaN, Indizes gültig, 5,7 s** [belegt: Lauf node_check.cjs].

**Wasser.** Klassik-Wasserrechtecke (`gelaende.wasser`) je mit eigenem Spiegel als Material-8-Quads im Geländeteil (wie `ze()`).
[belegt: Lauf node_check.cjs, Material 8 vorhanden; Foto siehe §4].

**Statik → Kacheln (120 m) → Job `sbchunk` (B5).** Klassik-Bauwerke je Material auf F&F-Materialien abgebildet:
KERB → 0 (rot/weiß je 1,5 m über uv.v), CONCRETE/WALL/PAD → 11 Beton, METAL/STEEL → 4 Stahl, PAINT → 0 mit Vertexfarbe,
GLASS → 20 Fensterglas. Dazu die steile Fahrbahn des Loopings als Material 11 in Asphaltfarbe (F&F hat Asphalt nur im Straßen-Shader).
Zahlen: KERB 2544, CONCRETE 6722, METAL 220, WALL 6944, PAD 6430, STEEL 1344 (36 Dreiecke des klassik-Startportals entfernt),
PAINT 660, GLASS 24 Dreiecke [belegt: Lauf build.mjs]. **81 Kacheln, 25 536 Statik-Dreiecke, 10 099 Objekte** [belegt: Lauf build.mjs].

**Bäume.** Positionen aus `platzierungen.baeume` (14 080), Art und Größe nach den F&F-Wald-Tabellen (Biome 6/0), Bau über die
F&F-Baumbauer im Job `sbchunk`. Gesetzt: **10 098**; weggelassen: 2807 außerhalb ±715 m (kein Nahgelände), 1175 weiter als 160 m von
der Fahrlinie; 0 auf der Fahrbahn, 0 im Wasser. LOD nach Abstand zur Fahrlinie (5068 mittel, 5030 fern; keiner näher als 32 m)
[belegt: Lauf build.mjs]. Node, 5 größte Kacheln: veg 584 344 v / 292 172 t (22,2 MB), stat 55 159 v, keine Fehler
[belegt: Lauf node_check.cjs].

**Startportal.** Das klassik-Portal (Stahl) ist durch das F&F-Modell `startGantry` (Argument 24, Atlas-Feld `gname`) über der
klassik-Startlinie ersetzt; Schriftzug per S1-M3 „STUNTBAHN“.

**Autos.** Startplatz 1 (`startaufstellung[0]`): Modell 0 KESTREL GT, rot. Weitere: Platz 2 Modell 3 blau, Platz 4 Modell 2 orange,
Platz 5 Modell 4 weiß. Kür: Modell 1 gelb kopfüber im Scheitel des Loopings (ohne Kontaktschatten). Karosseriematrix aus `pos/tan/oben`
der Startaufstellung, Räder über `FFR.wheelMats` [belegt: Lauf build.mjs, Positionen].

**Kameras** (URL `?view=`): `start` Verfolgerkamera 11 m hinter und 3 m über Startplatz 1; `kurve` die Kurve mit dem stärksten
Geländeanstieg dahinter (turnS, Stück 40, s 2372–2402), von innen erhöht; `stunt` Looping von der Seite (Seite mit tieferem Gelände);
`oben` Übersicht schräg von Süden über der ganzen Strecke. Freie Kamera: `?cam=x,y,z,tx,ty,tz[,fovY]`.

## 4. Fotos (rog)

@@FOTOS@@

## 5. Was nicht geht / Abweichungen

@@NICHT@@

## 6. Offene Punkte für den nächsten Schritt (fahrbarer Probelink: klassik-Schleife ruft FFR.frame)

@@OFFEN@@

## 7. Bedienung

```
# Server (Bau + Node-Probe)
nice -n 10 node --max-old-space-size=700 ff/proto/S1/build.mjs            # erzeugt den Export selbst (dump.mjs)
nice -n 10 node --max-old-space-size=700 ff/proto/S1/node_check.cjs --n 5
# rog (PowerShell)
cd $env:USERPROFILE\dev\stuntbahn-sb2; git pull --quiet; node ff/proto/S1/build.mjs
python ff/proto/S1/shots.py --views start,kurve,stunt,oben --frames 120 --prefix ff/shots/s1_
# zurückholen
scp -q 'rog:dev/stuntbahn-sb2/ff/shots/s1_*.png' ff/shots/
```
URL-Schalter von `out/index.html`: `view=start|kurve|stunt|oben`, `look=0..12` (1 = SUMMER DAY), `q=0..3`, `aa=0|1`, `t=` (Shader-Zeit),
`cam=x,y,z,tx,ty,tz[,fovY]`, `trees=0..1` (Anteil der Bäume), `world=datei.json`.
