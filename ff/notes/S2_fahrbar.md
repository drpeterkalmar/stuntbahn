# S2 – Fahrbare Probe: klassik fährt, F&F zeichnet (`?ff=1`)

Stand 03.12.2026, Branch `sb2`, letzter Code-Stand `8347f5c`. Kennzeichnung wie S1: **[belegt: Foto …]** = auf dem rog (AMD Radeon
iGPU 0x1681, ANGLE/D3D11, Chromium headless, Fenster 1280×720) fotografiert und mit dem Bildprüfer angesehen; **[belegt: Lauf …]** =
ein Node-/Browser-Lauf hat die Zahl ausgegeben; **[abgeleitet]** = aus dem Code gelesen, nicht ausgeführt; **[ungeprüft]** = Code
vorhanden, nie gelaufen.

**rog gesperrt:** Der rog ist am 03.12. dreimal ausgefallen (17:37, ~20:37, ~20:48), zweimal davon kurz nach S2-Testfahrten
(Abschnitt 8). Seit dem Stopp des Auftraggebers läuft auf dem rog nichts mehr; `fahrt_rog.sh` bricht ohne `ROG_FREIGABE=1` ab, bevor es
den rog überhaupt anspricht [belegt: Lauf, rc 4].

## 1. Ergebnis in Kürze

**Fährt:** `index.html?ff=1` startet Stuntbahn klassik auf der Strecke 4711-2-gp. Physik, Eingabe (Tastatur, Touch-Tasten),
Verfolgerkamera, HUD, Menüs und Ton sind klassik; das Bild zeichnet der F&F-Renderer (Fremdmodus B4 + Welt S1) in einem iframe gleichen
Ursprungs, dem die klassik-Schleife je Bild (`drawFrame`) Kamera, Auto-Pose und Räder übergibt. Ohne `?ff=1` bleibt klassik unverändert
(§6, §7).

- **Testfahrt rog v2 (klassik-Autopilot, 15 s Rennzeit, Commit `c12e860`, F&F-Preset 3, interne Auflösung 1280×720, ≤ 30 F&F-Bilder/s)**
  [belegt: Lauf fahrt.py v2, `ff/shots/s2_bericht_v2.json`]: bereit nach 49,2 s (F&F-Renderer 24,4 s, Welt 42,9 s ab Seitenstart),
  keine Seitenfehler, kein Kontextverlust.

  | Foto (`ff/shots/`) | Rennzeit | Tempo Physik | HUD-Tacho | Bahnmeter | F&F-Bild inkl. GPU-Warten | GPU-Mittel | Bildabstand | Note |
  |---|---|---|---|---|---|---|---|---|
  | `s2_start_v2.png` | Countdown 1,54 s | 0 km/h | 0 | 10 m | (Ladespitzen) | – | 41,5 ms | 8 |
  | `s2_06s_v2.png` | 6,03 s | 101,5 km/h | 155 | 163,4 m | 20,5 ms | 18,7 ms | 33,6 ms (29,8/s) | 7 |
  | `s2_10s_tv_v2.png` (klassik-Kamera „tv“) | 10,13 s | 136,5 km/h | 178 | 275,8 m | 24,5 ms | 22,9 ms | 35,8 ms (27,9/s) | 6 |
  | `s2_15s_v2.png` | 15,05 s | 71,0 km/h | 124 | 473,8 m | 22,0 ms | 20,5 ms | 33,6 ms (29,7/s) | 8 |

  „HUD-Tacho“ ist der klassik-Show-Tacho (`core/showspeed.js`: 101,5 → 155, 136,5 → 178,7, 71 → 124,9), „Tempo Physik“ = |v|·3,6 –
  beides passt zueinander. „F&F-Bild“ = Dauer von `S2.frame` einschließlich 1-Pixel-Lesen (wartet auf die GPU). Je Foto zusätzlich das
  F&F-Bild aus dem Zeichenpuffer im Moment des Anhaltens (`*_ff.png`).
- **Im Foto belegt** [belegt: Fotos v2, Bildprüfer]: Auto (F&F-Modell KESTREL GT im klassik-Lack) von hinten auf der Fahrbahn, in
  Fahrtrichtung, nicht gespiegelt (Kennzeichen lesbar), Kamera hinter/über dem Auto, im Countdown hinter der karierten Startlinie;
  Seitenansicht (tv): Räder rund, in den Radhäusern, auf dem Asphalt, Auto parallel zur Fahrbahn; klassik-HUD (Zeit, CP 0/3, Countdown,
  Tacho/Gang/G), Knöpfe (Ideallinie, Reset, Kamera, Pause, „Leicht“), Touch-Tasten (◀ ▶, Hüpfer, Nitro) sichtbar und lesbar; keine
  schwarzen Flächen oder Löcher. Lenkeinschlag ist in keinem Foto zu erkennen (Geradeausfahrt).
- **Node-Probe (ohne GPU, gleiche Umrechnung wie im Browser): 45/45** [belegt: Lauf node_check.mjs, §5] – an Bahnmeter 0/500/1000 und
  über die ganze Runde alle 20 m inklusive Looping (kopfüber) und Sprung: Räder mit Bodenkontakt höchstens 0,8 cm neben der
  F&F-Fahrbahn, Achsen im Streckenrahmen.
- **Nicht geprüft / geht nicht:** §9 (u. a. nur diese eine Strecke, keine Gegner/Geist/Partikel im F&F-Bild, Minikarte und
  Cockpit-Innenraum fehlen, Ladezeit ~50 s, Handy ungeprüft; die letzten Code-Änderungen nach v2 nur ohne GPU geprüft).

## 2. Bauform (iframe, wie vorgeschlagen)

```
index.html?ff=1 ──(Kopf-Skript setzt fehlende Schalter, §3)──► src/main.js (klassik, ES-Modul)
  boot(): import('./ff/ffmodus.js').ffStart(ctx) ─► <iframe id=ffbild src=ff/proto/S2/out/index.html?q=…&scale=…>
                                                     (direkt nach #c, vor #ui; pointer-events none, inert, tabIndex −1)
  Schleife bild() → render(): Physik, Kamera-Rig, HUD … → drawFrame(o)
  drawFrame: ffm.bild(o) ─► iframe.contentWindow.S2.frame({dt, cut, cam, cars, env})   (synchron, gleicher Ursprung)
                             └─ s2.js: MS()/lists() (Kachel-Uploads, Sichtlisten) → FFR.frame (B4) → 1 Pixel lesen
```
- F&F setzt hunderte Kurz-Globals (`G`, `Q`, `T`, `render`, `loop` …), eigenes CSS (B4-S1 `body>:not(#c)…{display:none}`) und eigene
  Tasten-Listener – im iframe gehören sie dessen Fenster. Belegt: Taste C erreicht klassik (Kamera wechselt), Touch-Tasten sichtbar
  [belegt: Lauf attrappe_test.py B]; klassik-HUD vollständig über dem F&F-Bild [belegt: Fotos v1/v2].
- Klassik zeichnet im ff-Modus nicht (`drawFrame` kehrt nach `ffm.bild` zurück). Solange F&F lädt, zeichnet niemand; das Menü (DOM)
  bleibt bedienbar, oben steht „F&F-Welt lädt … Kacheln n/81“. `startRace` wartet auf `ffm.bereit()` [abgeleitet; die Testfahrten
  starten erst nach `__ff.bereit`].
- **Rückfall:** Ist die geladene Strecke nicht 4711-2-gp (anderer Code im Menü, `?ff=1&seed=…`) oder meldet F&F einen Fehler, wird das
  iframe versteckt und klassik zeichnet wie immer – auch schon, während F&F noch lädt [belegt: Lauf attrappe_test.py C].
- **Welt:** vorgebaut, nur für 4711-2-gp: `ff/proto/S2/build.mjs` = S1-Bau mit dem Treiber `s2.js` (44/44 Patches, 7 Inline-Skripte
  geparst, Shader-Probe ohne `SBWD` byte-gleich) [belegt: Lauf build.mjs]. Die Seite lädt `world.json` (5,3 MB) und baut wie S1
  Fahrbahn, Gelände, 81 Kacheln mit 10 098 Bäumen; bis dahin läuft im iframe eine eigene schonende Ladeschleife (jedes 6. Bild), danach
  hat die Seite keinen eigenen Bildtakt mehr.
- Die Urheberzeile des Originals (`#bld`, „Version 1.151 – A game by Chris Benjaminsen“) bleibt sichtbar, klein unten rechts; in v1
  lag sie über dem klassik-Tacho [belegt: Fotos s2_06s_v1.png → s2_start_v2.png].

## 3. Eingriffe in klassik (alle hinter `?ff=1`)

| Datei:Zeile | Eingriff |
|---|---|
| `index.html:17–29` | Kopf-Skript vor den Modulen: bei `ff=1` fehlende Schalter per `history.replaceState` ergänzen: `seed=4711&d=2&g=1&p=1` (nur ohne eigenen Seed), `q=0`, `autopilot=0`, `startprobe=0`, `vorwaermen=0`, `actionwarm=0`, `vao=0`, `karte=aus`, `lod=0`, `impostor=0`, `nosw=1` (B3 §2.4). Ohne `ff=1` sofort `return`. |
| `src/main.js:84–86` | `FF`, `ffm`, `ffPose`, `ffZeichnet()` (= ff-Modus und Strecke passt zur F&F-Welt) |
| `src/main.js:262–266` | `boot()`: als Erstes `import('./ff/ffmodus.js')` + `ffStart(ctx)`; scheitert das, läuft klassik normal weiter |
| `src/main.js:459` | `schattenNeu`: nicht backen, wenn F&F zeichnet |
| `src/main.js:749`, `:763` | `loadTrack`: `bakeStaticShadow` und `compileAsync` nur, wenn klassik zeichnet (B3 E5/E9) |
| `src/main.js:937` | `startRace`: im ff-Modus erst nach `ffm.bereit()` |
| `src/main.js:1854` | Cockpit-Innenspiegel nicht rendern, wenn F&F zeichnet (B3 E4) |
| `src/main.js:1892` | `ffPose = pose` (interpolierte Pose des Bilds, wie `carVis.sync`) |
| `src/main.js:2082` | `drawFrame`: `if (FF && ffm && ffm.bild(o)) return;` (B3 E3) |
| `src/ff/ffmodus.js` (neu) | iframe, Ladeanzeige, je Bild Umrechnung + `S2.frame`, Rückfall, Kameraschnitt bei Sprung > 8 m oder Drehung > 45°, Bildraten-Deckel `fffps`, Mess-Haken `window.__ff` (`mess()`, `grab()`, `png()`, `pause`) |
| `src/ff/ffmathe.js` (neu) | reine Umrechnung, auch in Node (§4) |
| `ff/proto/S1/build.mjs` | Schalter `--treiber`/`--titel` (Standard unverändert s1.js; `patches.json` nur beim S1-Treiber) |

Außerhalb von `src/main.js` und `index.html` ist kein klassik-Modul geändert: `git diff e7620e8 -- src/track src/physics src/game src/ai
src/core src/gfx src/ui src/audio src/net` ist leer [belegt: Lauf git]. Nicht umgeleitet (klassik lädt es im ff-Modus weiter, B3 E7/E8):
Themen-Paket mit HDRI → PMREM, Himmel, Auto-GLB, KTX2, `buildWorld` (CPU; die Geometrie wird nie hochgeladen). Mindestens ein
klassik-Shader wurde trotzdem übersetzt (Konsolen-Warnung `THREE.WebGLProgram … X4122` in v1 und v2) [belegt: Lauf v1/v2]; welcher,
ist nicht untersucht (Kandidat PMREM).

## 4. Achsen und Umrechnung (`src/ff/ffmathe.js`)

- Welt: klassik und F&F identisch (die S1-Welt übernimmt klassik-Koordinaten 1:1).
- Karosserie: `body = klassik-Lage · T(0, Y_BODEN, 0) · Ry(π)`: Spalten X = −rechts (links), Y = oben, Z = −hinten (vorn); Ursprung =
  Boden unter dem Auto in Ruhelage, `Y_BODEN = mountY − rest + COMP0 − wheelR = −0,5395 m`, `COMP0 = m·g/4/k = 0,04555 m`.
- Räder: F&F rechnet die Räder seines Modells (`FFR.wheelMats` wie `st()`), je Rad einzeln (eigener Lenk-/Abrollwinkel, Federweg);
  Zuordnung über die Seiten der Radmitten (`radPlan`, KESTREL GT: [0, 1, 2, 3]) [belegt: Lauf v1/v2, `__ff.plan`].
  Federweg `t = comp − COMP0` (−0,30…+0,25 m), Lenkung `o = −(steer + Arcade-Lenkversatz vorn)`, Abrollen `i = spin`.
  Damit liegt der Radaufstand von F&F genau am Endpunkt des Feder-Strahls der klassik-Physik. Vorzeichen aus `Ys`/`Xs`
  (`ff/notes/pretty/main.js:7065–7073`) [abgeleitet]; Abrollwinkel wachsen beim Vorwärtsfahren [belegt: Lauf attrappe_test.py B];
  Lenkrichtung im Bild [ungeprüft].
- Kamera: `{pos, quat}` der three.js-Kamera (Blick −Z, oben +Y), `fovY = 2·atan(1/P[5])`, Linsenverschiebung `[−P[8], −P[9]]`
  (Cockpit-`setViewOffset`, [ungeprüft]); Schnitt bei `blurCut` des Spiels oder bei Kamerasprung.
- Auto-Werte: Lack = klassik-Lackwahl (sRGB → linear), Bremslicht wie klassik (Pedal > 0,2 bei v > 1 m/s), Nitro = `boost`,
  Kontaktschatten im Flug 0,3; Auto nur, wenn klassik es zeigen würde (nicht im Cockpit).

## 5. Node-Probe `ff/proto/S2/node_check.mjs` [belegt: Lauf `8347f5c`, 45 ok / 0 Fehler, ~40 s auf dem ausgelasteten Server]

Strecke wie im Spiel (`generate(4711, 2, genOpt('gel', v, 3))` + Autopilot-Prüfung): Schlüssel 4711-2-gp, Variante 0, nicht
entschärft, Autopilot 88,7 s → dieselbe Strecke wie `world.json` (Variante 0). Rennen mit Autopilot, Bildschleife wie `bild()/render()`,
Verfolgerkamera aus dem echten `CameraRig`.

| Bahnmeter | Zustand | km/h | Bodenpunkt ↔ F&F-Fahrbahn | Z·∇s | X·∇lat | Y·n | Räder (Kontakt) | Kamera hinter / über / Blick aufs Auto |
|---|---|---|---|---|---|---|---|---|
| 0 | Countdown | 0 | 0,000 m | 1,000 | 1,000 | 1,000 | 4 × 0 mm | 5,0 m / 2,29 m / 0,972 |
| 500 | Fahrt | 128,9 | −0,014 m | 0,996 | 0,996 | 1,000 | 4 × 0 mm | 7,7 m / 2,26 m / 0,989 |
| 1000 | Fahrt | 121,2 | −0,015 m | 0,999 | 0,999 | 1,000 | 4 × 0 mm | 7,2 m / 2,52 m / 0,986 |

Zusätzlich `s` der F&F-Fahrbahn unter dem Auto = klassik-Bahnmeter + S0 (±1 m). **Ganze Runde** (alle 20 m, 149 Proben, davon 138 mit
allen Rädern am Boden, 4 im Looping, 2 kopfüber, 7 ganz in der Luft): Radaufstand gegen die F&F-Fahrbahn-Dreiecke höchstens 0,8 cm,
im Looping (dort ist die Fahrbahn Statik) gegen den Linienrahmen am Rad höchstens 0,9 cm; Y·N ≥ 0,998, Z·T ≥ 0,939 und X·(−B) ≥ 0,94
(Schräglauf beim Driften); die Karosseriematrix bleibt auch im Flug eine Drehung. Der Bodenpunkt selbst liegt bei Tempo bis 14,6 cm
unter der Fahrbahnebene – das ist die Einfederung über die Ruhelage (Abtrieb), die F&F über den Federweg der Räder ausgleicht.

## 6. Proben ohne Grafikkarte: `ff/proto/S2/attrappe_test.py` (Server, SwiftShader, Attrappe `stub.html` statt F&F)

- **A ohne `?ff=1`:** kein iframe, kein `window.__ff`, Adresse unverändert, klassik-Schleife läuft, keine Seitenfehler [belegt: Lauf, 4/4].
- **B mit `?ff=1`:** Standard-Schalter gesetzt (Strecke 4711-2-gp); iframe direkt nach `#c` und vor `#ui`, `pointer-events: none`, `inert`,
  kein Fokus; Taste C erreicht klassik; Touch-Tasten sichtbar; je Bild Kamera und Auto übergeben; Karosseriematrix orthonormal und
  rechtshändig; eingefroren Ursprung = car.pos − 0,5395·oben (< 2 cm); Kamera hinter dem Auto; Abrollwinkel wachsen; Messwerte (101,8 km/h,
  Bahnmeter 166,4 bei 6,1 s); keine Seitenfehler [belegt: Lauf mit dem Stand `8fdbb9b`, 15/15].
- **C `?ff=1&seed=4712` (andere Strecke):** F&F aus, iframe versteckt, Hinweis „F&F-Welt nur für 4711-2-gp – hier zeichnet klassik“;
  klassik zeichnet selbst (Draw-Calls > 0), F&F bekommt keine Bilder; Rennstart ohne Warten; keine Seitenfehler [belegt: Lauf, 4/4].
- Erster Lauf (`d9b7ea9`): 2 Fehlschläge der Probe selbst (A: SwiftShader brauchte > 1,5 s je klassik-Bild; B: Auto-Lage erst nach dem
  Datentransfer gelesen) – behoben durch Warten auf neue Bilder bzw. Einfrieren vor dem Vergleich.

## 7. Vorhandene klassik-Tests (Node), ohne `?ff=1` unverändert

Kein Node-Test kann `src/main.js` laden (DOM, Renderer); die Logik-Module sind unverändert (git diff leer, §3). Gelaufen, einzeln und
mit `nice` auf dem ausgelasteten Server [belegt: Lauf]:
- `test_roehre_buckel.mjs` (der einzige Node-Test, der `src/main.js` liest): alle Prüfungen grün.
- `test_n42.mjs` (Prüf-Worker-Weg, über den der ff-Modus die Strecke lädt): „alle OK“.
- `test_generator.mjs`: 17 OK, 0 Fehler, dann durch das Zeitlimit meines Werkzeugs (420 s) abgebrochen – unvollständig.
- `build_hash.mjs` (kein Teil von `run_all.mjs`): 38 von 38 Strecken-Hashes weichen von der Referenz `data/build_hash_n22.json` ab.
  Das liegt nicht an S2 (die Strecken-Module sind unverändert); die Ursache ist nicht untersucht (Referenz von n22).
- Nicht gelaufen: die übrigen ~70 Dateien von `run_all.mjs` (Server ausgelastet, Auftrag: nur das Nötige).
Dazu Teil A der Attrappen-Probe (§6) im Browser.

## 8. Testfahrten auf dem rog und die Ausfälle

Ablauf `fahrt.py` (über `fahrt_rog.sh` und die Sperre `rog-gpu`): eigener HTTP-Server auf der Repo-Wurzel, Chromium headless
(`--use-angle=d3d11`, Profil `%TEMP%\s2_chrome_profil`), Fenster 1280×720 mit Touch, `index.html?ff=1&ffscale=…&ffq=3&fffps=30`;
warten auf `__ff.bereit && __app.ready`; `__game.start({autopilot: true})`; je Foto Spiel anhalten, F&F-Zeichenpuffer, F&F pausieren,
Page.screenshot der Seite, weiter. Belastung je Lauf: zwei WebGL-Kontexte in einem Tab (klassik nur beim Laden, F&F: Shader-Übersetzung,
Upload von 81 Kacheln/10 098 Bäumen, dann Dauerzeichnen ≤ 30 Bilder/s mit 15–25 ms GPU je Bild, also rund 50–75 % GPU), bis 6
F&F-Welt-Worker + klassik-Prüf-Worker beim Laden, 3–4 Seitenfotos; längstes einzelnes Bild beim Laden 14 s GPU-Warten (erste Zeichnung).

| Zeit (Sperr-Protokoll `rogwait/gpu.log`) | Lauf | Befehl / Einstellung | Dauer | Ergebnis |
|---|---|---|---|---|
| 20:29:24–20:30:58 | **S2 v1** (`d9b7ea9`) | `rog-gpu bash ff/proto/S2/fahrt_rog.sh _v1 "ffscale=0.6&ffq=3&fffps=30"` – F&F intern 768×432, Fotos start/6/15 | 94 s gesamt, Browser 66,8 s (davon 50,1 s Laden, ~13 s Fahrt) | ok, 3 Fotos |
| 20:31:43–20:34:37 | Schmetterlingswiese (anderer Helfer) | `…schmetterlingswiese-tal … haenger` | 174 s | rc 0 |
| 20:35:25–20:42:25 | Schmetterlingswiese | `…tempo_H` | 420 s | rc 124 (Zeitlimit) – **Ausfall ~20:37 in diesem Lauf**, 6,5 min nach Ende von S2 v1 |
| 20:43:10–20:44:51 | **S2 v2** (`c12e860`) | `rog-gpu bash ff/proto/S2/fahrt_rog.sh _v2 "ffscale=1&ffq=3&fffps=30" "start,6,10:tv,15"` – F&F intern 1280×720 | 101 s gesamt, Browser 66,9 s (49,2 s Laden, ~14 s Fahrt) | ok, 4 Fotos; gestartet ~6 min nach dem Ausfall von 20:37, ohne vorher das Ereignisprotokoll zu lesen (der Ausfall war mir nicht bekannt) |
| 20:45:36–20:48:07 | Schmetterlingswiese | `…tempo_H2` | 151 s | rc 0 – **Ausfall ~20:48** am Ende dieses Laufs, ~3 min nach Ende von S2 v2 |
| 20:49:22–20:49:37 | S2 v3 (`8fdbb9b`) | wie v2 | 15 s | rog nicht erreichbar („offline, last seen 1m ago“) → nichts auf dem rog gelaufen |

Danach Stopp des Auftraggebers: kein weiterer Zugriff. Ob die S2-Läufe die Ausfälle mit verursacht haben, ist nicht geklärt (beide
Ausfälle fielen in Läufe des anderen Helfers, je 3–7 min nach einem S2-Lauf). Neu in `fahrt_rog.sh`: nur mit `ROG_FREIGABE=1`, dann nur,
wenn der rog ≥ 20 min läuft und in den letzten 2 h kein Ereignis 41/6008 hat (reine Lese-Abfrage) [Freigabe-Sperre belegt: Lauf rc 4;
Ereignis-Prüfung ungeprüft].

**Fotomethode – Korrektur:** In v1/v2 sollte ein Foto aus zwei Ebenen entstehen (F&F-Zeichenpuffer + Oberfläche ohne iframe). `ffmodus.js`
blendete das iframe aber im nächsten klassik-Bild wieder ein; die „Oberflächen“-Aufnahmen enthielten das ganze Bild (0 % durchsichtige
Pixel) [belegt: Messung der `_ui.png`]. Die Fotos `s2_*_v1/v2.png` sind also Page.screenshot-Aufnahmen der ganzen Seite, aufgenommen bei
angehaltenem Spiel und pausiertem F&F – 7 Aufnahmen ohne Kontextverlust. Seit `8fdbb9b` hat `ffmodus.js` einen eigenen Merker fürs
Ausblenden, `fahrt.py` nimmt ausdrücklich die ganze Seite (`--zusammen` = Ebenen-Variante); beides ist auf dem rog **[ungeprüft]**.

## 9. Was nicht geht / ungeprüft

- **Nur Strecke 4711-2-gp** (Welt in Node vorgebaut); andere Strecken zeichnet klassik.
- **Nach v2 nur ohne GPU geprüft:** Rückfall-Umbau in `ffmodus.js` (Attrappe B/C grün), Foto-Modus „Seite“ von `fahrt.py`, Schutz in
  `fahrt_rog.sh`, Node-Probe über die ganze Runde. Looping und Sprung sind im F&F-Bild nie gesehen (Fahrten endeten bei Bahnmeter 474).
- **Ladezeit ~50 s** bis zum ersten fahrbaren Bild (rog).
- **Nicht im F&F-Bild:** Gegner, Geist, Online-Autos, Reifenspuren/Rauch/Funken/Gischt, Feuerwerk, Ideallinie, Nacht-Lichter, klassik-
  Wetter/Tageszeit (F&F-LOOK 1 „SUMMER DAY“ fest), Kino-Effekte; Minikarte fehlt (`karte=aus`); Cockpit ohne Innenraum [abgeleitet].
- **Kamera-Sonderwege ungeprüft:** Kino-Replay, Zielshow, Hochformat, Cockpit-Linsenverschiebung.
- **Bewegungsunschärfe/TAA** beim Fahren: nur in den `_ff.png` im Moment des Anhaltens zu sehen; wie es wirkt, zeigt erst ein echtes Gerät.
- **Speicher:** klassik lädt weiter Grafik, die es nicht zeichnet (HDRI/PMREM, KTX2, Auto-GLB, `buildWorld`); sein Zeichenpuffer bleibt
  in voller Größe angelegt; zwei WebGL-Kontexte. Am Handy nicht gemessen.
- Welt-Mängel aus S1 (Looping-Material, Wasser, dunkle Innenflächen) unverändert – nicht Thema von S2.

## 10. Bedienung

```
# Server: F&F-Seite bauen (S1-Bau mit Treiber s2.js) + Node-Probe (45 Prüfungen)
nice -n 10 node --max-old-space-size=700 ff/proto/S2/build.mjs          # -> ff/proto/S2/out/{index.html,world.json,node_check.json}
nice -n 10 node --max-old-space-size=700 ff/proto/S2/node_check.mjs     # nur die Probe
/home/hermes/.hermes/hermes-agent/venv/bin/python ff/proto/S2/attrappe_test.py [--teile ABC]   # ohne GPU (SwiftShader), A+B+C ~5 min
# rog – NUR nach ausdrücklicher Freigabe durch den Auftraggeber (sanfte Einstellung, prüft den Stand nach v2):
ROG_FREIGABE=1 /home/hermes/.hermes/profiles/fable/rogwait/rog-gpu bash ff/proto/S2/fahrt_rog.sh _v3 "ffscale=0.6&ffq=2&fffps=20" "start,6,15"
# selbst spielen (Rechner mit GPU; Repo-Wurzel per HTTP, vorher ff/proto/S2/build.mjs):
#   http://<host>/index.html?ff=1   (Menü → Start; Tasten/Touch wie klassik)
#   &race=1 sofort ins Rennen, &ffq=0..3 F&F-Preset, &ffscale=0.6 interne Auflösung, &fffps=30 Bildrate deckeln,
#   &fflook=0..12 F&F-Wetter/Tageszeit, &ffmodell=0..5 F&F-Auto, &ffsync=0 ohne 1-Pixel-Warten
```
Fotos und Berichte liegen in `ff/shots/` (gitignoriert, nur im Arbeitsbaum des Servers): `s2_{start,06s,10s_tv,15s}_v2.png` (+ `_ff.png`),
`s2_{start,06s,15s}_v1.png`, `s2_bericht_v1.json`, `s2_bericht_v2.json`.

## 11. Nächste Schritte

1. **Testfahrt v3 nach Freigabe** (Befehl oben): prüft den Stand nach v2 (Rückfall-Umbau, Foto-Modus) auf der GPU.
2. **Beliebige Strecke zur Laufzeit umrechnen:** den Welt-Umbau aus `ff/proto/S1/build.mjs` (Fahrbahn-v7, Gelände absenken/prüfen,
   Kacheln, Bäume) als Browser-Modul in einen Worker legen; Eingabe = dieselben Daten, die `ff/proto/B2/dump.mjs` aus `env.track`
   exportiert. Dann zeichnet F&F jede Strecke, die Welt geht je `loadTrack` an das iframe (`S2.welt(daten)` statt `world.json`).
   Messen: Dauer am Handy (Node heute 1,5–6 s).
3. **Handy-Probelink:** eigenes Pages-Repo ohne Service Worker/Manifest, Probe startet ohne URL-Schalter im ff-Modus, F&F-Seite +
   `world.json` mit ausliefern; dort Bildrate, Speicher (zwei WebGL-Kontexte) und Touch prüfen.
4. Ladezeit und Speicher senken (Kacheln nach Abstand nachladen, F&F-Shader-Cache, klassik-Grafik im ff-Modus nicht laden: B3 E7/E8).
5. Gegner/Geist als weitere F&F-Autos (bis 8), Reifenspuren/Partikel aus `race.events`, Minikarte als kleiner klassik-Canvas.
