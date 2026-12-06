# S4a – Mitfahrer, Geist, Minikarte, Kameras im F&F-Bild (`?ff=1`)

Stand 06.12.2026, Branch `sb2`. Bau-Absätze sind aus dem Code [abgeleitet], soweit nicht anders gekennzeichnet. Kennzeichnung wie S1–S3: **[belegt: Lauf …]** = ein Node- oder Browser-Lauf hat die Zahl
ausgegeben; **[belegt: Foto …]** = Foto angesehen; **[abgeleitet]** = aus dem Code gelesen, nicht ausgeführt; **[ungeprüft]** = Code
vorhanden, nie gelaufen. Auftrag: `pedidos/sb2_s4_mitfahrer_effekte.md` (nur S4a; S4b Effekte ist ein eigener Auftrag).

## 1. Ergebnis in Kürze

- Mit `?ff=1` fahren im F&F-Bild jetzt alle Autos mit, die klassik im Rennen zeigt: KI-Gegner (bis 5) und – über denselben Weg –
  Online-Autos, dazu das Geisterauto; im Replay/Kino-Replay die Gegner aus der Aufzeichnung. Lage aus der Darstellung von klassik
  (`gegnerVis`/`ghostVis`), Umrechnung wie beim Spieler, Aussehen je Fahrer fest (§3). Browser am Server: 3 Gegner → 4 Autos, 5 Gegner
  + Geist → 7 Autos, nach Menü und Streckenwechsel nur noch das Spielerauto [belegt: Lauf G 11/11].
- Geist: helle Lackierung, ohne Kontaktschatten, gerastert durchscheinend über den Raster-Durchgang des Originals (kein Shader-Patch);
  entschieden per Fotovergleich gegen „nur helle Lackierung“ (§4).
- Minikarte im F&F-Betrieb sichtbar, an derselben Stelle mit denselben Punkten wie in klassik; Kosten 0,25–1,7 ms je klassik-Bild am Server (§5).
- Kamera-Knopf: Verfolger, Hubschrauber, Stoßstange, Strecke, TV – das Cockpit wird im F&F-Betrieb übersprungen. Zielshow,
  Kino-Replay und Hochformat laufen mit F&F (Fotos, §6).
- Ideallinie im F&F-Bild nicht gebaut, ihr Knopf (und die Einstellung) ist im F&F-Betrieb ausgeblendet (§7).
- Kosten am Server (SwiftShader, Zeichenpuffer 576×324, Verfolger): F&F-Bild Median 2,9 s mit 1 Auto, 6,6 s mit 7 Autos (5 Gegner +
  Geist + Spieler) [belegt: Lauf `browser_s4_geist.json`]. Mit Grafikkarte nicht gemessen (§10).

## 2. Bauform

```
render() (main.js, unverändert): gegnerVis.sync/syncReplay, ghost.sync, karteTick … setzen wie bisher car.root / ghostVis.root
drawFrame → ffm.bild(o) (ffmodus.js):
   Spieler wie S3 + mitfahrerQuellen(): je sichtbarem gegnerVis-Auto Lage aus car.root (= dieselbe Interpolation samt
   Arcade-Drift, mit der klassik es darstellt), Räder aus der Physik (Rennen/Online) bzw. keine (Replay); Geist aus ghostVis.root
   → ffmitfahrer.js Mitfahrer.bilde: die 7 nächsten zur Kamera, koerper/raeder aus ffmathe.js (wie beim Spieler),
     Aussehen je Fahrer fest (Name → Modell, Lack = klassik-Lack), Geist: Modell des Spielers, Geister-Lack, fade 0,42, shadow 0
   → S3.frame({… cars}) im iframe; s4.js setzt an den movers des Geists fd/gz (Durchgang vc.stf des Originals)
   danach ffm.karte(karte, ui.karte): klassik malt die Minikarte wie bisher in #c; #c liegt über dem iframe, clip-path = Karte
```

## 3. Teil 1 – Gegner und Online-Autos

**Bau** (`src/ff/ffmitfahrer.js` neu, `src/ff/ffmodus.js` `mitfahrerQuellen()`):
- Lage: je sichtbarem Auto in `gegnerVis.autos[i].car.root` (Position, Quaternion). `gegnerVis.sync` (Rennen, auch online über
  `onlVis`) bzw. `syncReplay` (Replay/Kino-Replay) hat sie im selben Bild schon gesetzt – dieselbe Interpolation zwischen zwei
  Physikschritten und derselbe Arcade-Drift (`arcadePose`), mit denen klassik das Auto darstellt. `gegnerVis` selbst ist unverändert,
  `karteTick`, Namensschilder und Kurzrufe lesen weiter dieselben Lagen [abgeleitet; `git diff aa64525 -- src/gfx` leer, belegt: Lauf git].
- Umrechnung: `koerper`/`raeder` aus `ffmathe.js` wie beim Spieler; Räder je Rad aus der Physik (`car.wheels`: Einfederung, Lenkung,
  Abrollen; Online: `FremdAuto.wheels`), Vorderräder mit dem Arcade-Lenkversatz. Replay: die 15-Hz-Aufzeichnung hat keine Räder →
  Lenkwinkel 0, Abrollwinkel aus dem gefahrenen Weg.
- Bremslicht wie beim Spieler (`input.brake > 0,2` bei v > 1 m/s; Online-Autos ohne Eingabe → aus), Nitro = `car.boost`, im Replay
  Bit 4 der Aufzeichnung; Kontaktschatten im Flug 0,3.
- Aussehen je **Fahrer** (Name aus `ai/gegner.js FAHRER`), nicht je Startplatz: Die Startaufstellung hängt am Seed des Rennens, der
  bei jedem Start neu gewürfelt wird (`startRace`: `seed: Math.random()`), derselbe Fahrer bekommt also bei jedem Rennen eine andere
  Nummer. Lack = klassik-Lack des Fahrers (passt zu Minikarte, Namensschild und Liste), Modell aus festem Rang 1…5 = die fünf
  F&F-Modelle ohne das des Spielers. Gleiches Modell nur bei stark verschiedenem Lack: Rita (blau)/Lotte (gelb), Kalle (grün)/Svenja
  (karmin), Paul (petrol)/Nina (orange); Bruno (lila) und Hugo (grau) fahren je eins allein. Online-Spieler: Rang aus dem Namen
  (Prüfsumme). Die Lack-Arrays werden je Fahrer einmal gebaut (F&F lädt je neuer Farbe ein Karosserie-Netz hoch).
- Mehr als 7 fremde Autos (Gegner/Online + Geist): die 7 nächsten zur Kamera.

**Node-Probe** `ff/proto/S4/node_mitfahrer.mjs` (Welt wie im Worker, GegnerFeld mit Physik, Spieler mit Autopilot, je Gegner alle 20 m
seines Wegs über eine ganze Runde):
- 4711-2-gp, 3 Gegner: **13 ok, 0 Fehler** (13,3 s); 4711-1-3dp, 5 Gegner: **15 ok, 0 Fehler** (9,7 s) [belegt: Lauf
  `node_mitfahrer.json`, `node_mitfahrer_3d.json`].
- Berührpunkte der Physik gegen die Welt: 0 cm auf 4711-2-gp (3 × 548–552 Radproben); auf 4711-1-3dp 0–1 cm, zweimal 3,7/4,9 cm mit
  dem Rad auf dem **Gelände neben der Fahrbahn** (Physik-Gelände ≠ abgesenktes Grafik-Gelände, derselbe bekannte Fall wie S3 §7 @ spiral).
- Gezeichnete Räder (F&F-Boden + Federweg an der klassik-Radlage, wie `node_check.mjs`) ≤ 2 cm außer bei zwei bekannten Ursachen:
  (a) **Arcade-Drift**: klassik stellt die Karosserie der Gegner bis 38° quer (`gegnervis.js` → `arcadePose`), die Drehung um die
  Hochachse hebt auf gewölbter Fahrbahn ein Rad an: 2,1–3,8 cm (4711-2-gp 22 von 1 652 Radproben), auf 4711-1-3dp bis 8,1 cm und einmal
  14,4 cm (Statik, 112 km/h) – klassik zeigt dieselbe Lage; (b) **Karosserie > 2° gegen die Fläche geneigt** (S3 §7 „Rad-Darstellung“:
  F&F setzt das Rad entlang der Karosserie-Hochachse): 2,4–5,1 cm an zwei Stellen bei 116–135 km/h. Ohne diese Ursachen: kein Rad über
  2 cm [belegt: Lauf, Ursachen je Probe gezählt].
- Zuordnung: alle 8 Fahrer mit festem Rang; über 600 Felder zu je 5 Gegnern (Spieler-Modell 0 und 3) gleicher Fahrer → dasselbe Modell,
  derselbe Lack, dasselbe Array; kein Feld mit zwei gleichen (Modell, Lack); nie das Modell des Spielers; gleiches Modell nur mit
  RGB-Abstand ≥ 184 (Kalle/Svenja); 9 fremde Autos → die 7 nächsten [belegt: Lauf].

**Browser am Server** (`ff/proto/S4/browser_s4.py`, Teil G: SwiftShader, 800×450, `ffscale=0.3&ffq=0&fftrees=0.2&fffps=1`, 4711-2-gp;
**11 ok, 0 Fehler**, 453 s) [belegt: Lauf `browser_s4_G.json`]:
- Rennen mit 3 Gegnern (Autopilot): F&F meldet **4 Autos** (klassik-Liste und `FFR.last` im Zeichner); Gegner Svenja Schikane,
  Lotte Looping, Hugo Haarnadel. Rennen mit 5 Gegnern + Geist: **7 Autos**.
- Fotos (Zeichenpuffer 240×132) `ff/shots/s4_g1_3gegner_ff.png`, `s4_g4_5gegner_ff.png`, Kamera-Fotos: mehrere Autos auf der
  Fahrbahn in verschiedenen Farben (rot = Spieler, schwarz/dunkel, orange, weiß), alle auf dem Boden, nichts schwebt; im TV-Bild zwei
  Autos Seite an Seite mit Nitro-Flamme [belegt: Foto, Bildprüfer über Kontaktbogen `s4_kontakt_1.png`/`_2.png`].
- Nach „Zurück ins Menü“ und nach dem Streckenwechsel auf 4711-1-3dp: **1 Auto** (nur das Spielerauto) im F&F-Bild [belegt: Lauf].
- Keine Seitenfehler in Spiel und iframe [belegt: Lauf].

## 4. Teil 2 – Geisterauto

**Bau:** Quelle `ghostVis.root` (von `ghost.sync` im selben Bild gesetzt, nur wenn klassik den Geist zeigt: Einstellung
„Geisterauto“ an, nicht Leicht, Geist-Daten zur Strecke vorhanden, Modus Rennen). Modell des Spielers, Lack [0,80; 0,88; 1,00]
(linear, hell bläulich-weiß, kein Fahrer hat ihn), `shadow 0` (kein Kontaktschatten), `fade 0,42`. Der Zeichner kennt für seinen
eigenen Geist schon einen Raster-Durchgang (`vc.stf`: Fragment verworfen, wenn `ign(gl_FragCoord…) ≥ fd`; Glas mit `gz`; nicht im
Tiefen-Vorpass; unter fd 0,5 nicht in der Schattenkarte). `ff/proto/S4/s4.js` setzt deshalb nach `aL()` in `FFR.post` an allen movers
des Geists (Karosserie/Glas: `m === Karosseriematrix`, Räder: `m` aus seinen Radmatrizen) `fd = 0,42` und `gz = 1` – kein Eingriff in
das Original, Patch-Kette unverändert 44/44 [belegt: Lauf build.mjs]. Ist die Einstellung aus, schickt klassik keinen Geist
(`ghostVis.root.visible` falsch) [belegt: Lauf G5: ohne Geist 1 Auto].

**Node-Probe:** Geist aus der eigenen Fahrt (race.ghostRec im Speicherformat von `store.js`, 15 Hz, Quaternion auf Int16) mit
`game/ghost.js` abgespielt: an allen 6 011 bzw. 4 737 Aufzeichnungsbildern ist die F&F-Karosserie des Geists gleich der des Spielers
(Lage ≤ 0,06 mm, Achsen ≤ 5·10⁻⁵) – dieselbe Umrechnung [belegt: Lauf `node_mitfahrer.json`, `_3d.json`]. Räder des Geists in
Ruhelage (die Aufzeichnung hat keine Einfederung, dazwischen linear): Bodenpunkt bis 15 cm, Räder bis 19 cm neben der Fläche
(4711-2-gp: 23 von 516 Radproben über 8 cm, 4711-1-3dp: 14 von 436) – nur berichtet, klassik zeigt den Geist ebenso starr [belegt: Lauf].

**Browser:** zweites Rennen auf derselben Strecke: Geist sichtbar, F&F meldet 5 Autos, 5 Geister-movers mit Raster [belegt: Lauf G3].
**Entscheidung per Foto** (Zeichenpuffer 576×324, gleiche eingefrorene Szene, Geist 16 m voraus, Gegner bei 4,5/10/20 m):
`ff/shots/s4_geist_raster_q1_ff.png` (Raster) gegen `s4_geist_ohneRaster_q1_ff.png` (nur helle Lackierung, Hebel `S3.ohneRaster`).
Bildprüfer: ohne Raster „sieht aus wie ein gewöhnlicher weißer Gegner“, mit Raster „auf den ersten Blick kein normales Auto“, aber
körnig („wie Rauschen“); er wählt das Raster [belegt: Foto, `s4_geist_vergleich_q1.png`, TAA an mit `ffq=1`]. Ohne TAA (`ffq=0`,
Probenstufe) wirkt der kleine Geist wie ein grobes Raster/Rauschen [belegt: Foto `s4_geist_vergleich.png`]. **Gewählt: Raster**
(fade 0,42). Wie es mit Grafikkarte und voller Stufe in Bewegung wirkt, zeigt nur das Handy [ungeprüft]. Möglicher nächster Schritt,
falls es körnig bleibt: echte Transparenz nach dem TAA oder ein Leuchtsaum – beides braucht einen Shader-Eingriff.
Bekannt: Der Geist bekommt nachts Scheinwerfer wie jedes Auto (Lampenplätze des Originals), Bremslicht nie [abgeleitet].

## 5. Teil 3 – Minikarte

**Bau:** klassik malt die Karte wie bisher selbst (`gfx/minikarte.js` unverändert: `karte.vorher` = eigenes Bild mit 15 Hz bei Stufe
Einfach bzw. 20 Hz, `karte.kopie` = Blit in die Ecke des Zeichenpuffers `#c`). Im F&F-Betrieb ruft `drawFrame` nach `ffm.bild` jetzt
`ffm.karte(karte, ui.karte)` (beides, wenn `karte.sichtbar`, d. h. wie in klassik nur im laufenden Rennen). Damit man `#c` sieht, liegt
das iframe jetzt **unter** `#c` (vor `#c` im DOM, darüber weiter `#ui`), und `#c` ist per `clip-path: inset(… round 12px)` genau auf
das Rechteck der Karte (`ui.karte`, dieselbe Lage wie in klassik) beschnitten; ohne Karte `inset(0 0 100% 0)` (ganz weg), im Rückfall
`none` (klassik zeichnet das ganze Bild). Eingaben laufen unverändert über `#ui` (`#touch`, `#karte`); `html, body` haben
`touch-action: none`. Das Kopf-Skript setzt `karte=aus` nicht mehr. Mess-Hebel `ffkarte=0`.
- Lage und Punkte = klassik (Spieler, Geist, Gegner aus `karteTick`, unverändert) [abgeleitet].
- Seitenfotos `ff/shots/s4_g1_3gegner_seite.png` (quer) und `s4_g6_hoch_seite.png` (hoch): Karte oben links neben Zeit/Platz bzw.
  oben rechts unter den Knöpfen, mit Strecke, farbigen Punkten und Spielerpfeil; F&F-Bild dahinter vollständig, kein schwarzes
  Rechteck, verdeckt kein HUD [belegt: Foto, Bildprüfer `s4_kontakt_seiten.png`]. Lauf G: `karteN` 221 Kopien bis zur ersten
  Messung (Rennzeit ≥ 3 s plus drei F&F-Bilder), clip `inset(12px 509px 325px 178px round 12px)` [belegt: Lauf].
- **Kosten** (CPU-Zeit von `karte.vorher + kopie` je klassik-Bild, gleitendes Mittel): 0,25–0,46 ms im Fenster 800×450 (Lauf G),
  0,84–1,71 ms im Fenster 960×540 (Lauf geist); einmalig 111 bzw. 127 ms beim ersten Bild (Shader der Karte übersetzen) [belegt: Lauf G, SwiftShader – dort ist auch die GPU-Arbeit CPU-Zeit]. Zum Vergleich ein F&F-Bild
  700–1 000 ms auf demselben Rechner. Seltener zeichnen ist nicht nötig; die Karte zeichnet ohnehin nur mit 15/20 Hz neu.

## 6. Teil 4 – Kameras und Abläufe

- **Cockpit übersprungen:** `cycleCam` (Knopf, Taste C, Replay) überspringt `cockpit`, wenn F&F zeichnet; beim Rennstart wird ein
  gespeichertes `cockpit` im F&F-Betrieb zum Verfolger (`camStart()`, die gespeicherte Wahl bleibt). Ohne `?ff=1` und im Rückfall
  unverändert (`FF && … && ffZeichnet()`). Lauf G: sechsmal Taste C → `far, bumper, track, tv, chase, far`, kein Cockpit [belegt: Lauf].
- **Alle Ansichten mit F&F** (Fotos `ff/shots/s4_g4_kamera_{0..4}_*_ff.png`): Hubschrauber, Stoßstange (sauber, kein Teil des eigenen
  Autos im Bild), Strecke, TV, Verfolger – kein schwarzes Bild, keine Kamera im Auto, Autos auf dem Boden [belegt: Foto, Bildprüfer].
  Bei dieser Strecke verdeckt die Brücke in Hubschrauber- und Streckenkamera einen Teil des Bilds (klassik-Kamera, keine F&F-Sache)
  [abgeleitet].
- **Zielshow:** Rennen bis ins Ziel vorgespult (`__game.sim`), Zielshow-Kamera zeichnet F&F (4 Autos), Foto `s4_g2_zielshow_ff.png`:
  Zielbogen mit Wimpeln, Auto am linken Bildrand angeschnitten [belegt: Foto]. Ob klassik an derselben Stelle genauso schneidet, ist
  nicht verglichen [ungeprüft]; die Kamera ist dieselbe (Lage, Quaternion, Bildwinkel; keine Linsenverschiebung in der Zielshow)
  [abgeleitet]. **Zieljubel/Feuerwerk** fehlt im F&F-Bild (S4b) [abgeleitet].
- **Kino-Replay:** startet nach der Zielshow von selbst, F&F zeichnet Spieler und die 3 Gegner aus der Aufzeichnung (4 Autos), Foto
  `s4_g2_kino_ff.png`: Steilkurve von oben, zwei Autos mit Licht auf der Fahrbahn [belegt: Lauf, Foto]. Die Kino-Balken (DOM) bleiben;
  Tiefenschärfe/Unschärfe der klassik-Nachbearbeitung gibt es im F&F-Bild nicht [abgeleitet].
- **Hochformat** 450×800 (Fenster im laufenden Rennen gedreht): F&F-Bild füllt das Fenster, iframe 450×800, HUD umgeordnet, Karte
  oben rechts [belegt: Foto `s4_g6_hoch_seite.png`, Lauf `groesse`].
- Gerichtet wurde nur das Cockpit; sonst war nichts zu richten [belegt: Lauf/Foto wie oben].

## 7. Teil 5 – Ideallinie

Nicht gebaut; **Knopf im F&F-Betrieb ausgeblendet** (`#hud .rb.line`, dazu in den Einstellungen die Zeile „Ideallinie“ samt Hinweis),
per Stil aus `ffmodus.js` an `body[data-ffbild]`; im Rückfall (klassik zeichnet) ist der Knopf wieder da [abgeleitet aus dem Code; im
Seitenfoto `s4_g1_3gegner_seite.png` oben rechts drei Knöpfe: Reset, Kamera, Pause – kein Linien-Knopf (Einstellung „Ideallinie“
steht auf „soft“, klassik zeigte ihn), belegt: Foto, Bildprüfer auf dem Ausschnitt]. Taste L schaltet weiter die
(unsichtbare) klassik-Linie.

Prüfung des Wegs (Lesen, ~4 Aufrufe): Der Straßen-Shader kennt je Fragment Bahnmeter `s` und Querlage `lat` (Fahrbahn-Ecken v7 =
x, y, z, lat, s, hw, flag), die abgeschalteten Leitlinien liegen aber bei **festem** |lat| = hw/2 + 0,2 (gestrichelt über
`fract(s/12)`). Eine Ideallinie braucht `lat_ideal(s)` und die Farbe aus dem Tempo-Profil je Bahnmeter: entweder ein neues
Vertex-Attribut je Fahrbahn-Ecke (der Export kennt `idealLat` schon wahlweise, `ffexport.js`) oder eine Daten-Textur je Strecke – beides
heißt neues VAO-Layout in `Os()`, neue Uniforms/Attribute im Straßen-Shader und Upload je Welt. Das steht nicht in 20 Aufrufen; offen
für S4b/S6 [abgeleitet].

## 8. Kosten, klassik-Tests

**Kosten je F&F-Bild** (Zeit von `S3.frame`, am Server mit SwiftShader – dort ist die GPU-Arbeit CPU-Zeit; Median über 12 Bilder):

| Lauf | Zeichenpuffer | Kamera | 1 Auto (ohne Gegner/Geist) | 7 Autos (5 Gegner + Geist) |
|---|---|---|---|---|
| geist (`ffscale=0.6`, 960×540) | 576×324 | Verfolger | 2 930 ms | 6 640 ms (3 063–9 538) |
| G (`ffscale=0.3`, 800×450) | 240×132 | 1 Auto: Hubschrauber, 7 Autos: Verfolger | 730 ms | 1 038 ms |

[belegt: Lauf `browser_s4_geist.json`, `browser_s4_G.json`]. Im Lauf G hatte der Kamera-Knopf die gespeicherte Wahl auf Hubschrauber
gestellt; vergleichbar ist nur die erste Zeile. Die JS-Seite der Mitfahrer (`mitfahrerQuellen` + `Mitfahrer.bilde`) kostet
0,01–0,14 ms je Bild [belegt: Lauf G und geist]. Die Bildqualität der vollen Stufe ist nicht gesenkt; ferne Autos (> 120 m) zeichnet das Original
ohnehin nur als Karosserie. Mit Grafikkarte: nicht gemessen (§10).

**Lack-Uploads** (Karosserie-Netze im Zeichner, `Hl` je Modell und Lack): nach Rennen 1 (3 Gegner) 5, nach Rennen 2 (3 Gegner, Geist)
7, nach Rennen 3 (5 Gegner) 10, nach Rennen 4 (ohne Gegner) 10 [belegt: Lauf G]. Je Bild kommt nichts dazu; neue Uploads nur für
Fahrer, die zum ersten Mal mitfahren (die Aufstellung wird je Rennen neu gewürfelt) – höchstens 8 Fahrer + Spieler + Geist = 10 je
Spielermodell [abgeleitet].

**klassik-Tests:** `git diff aa64525 -- src/track src/physics src/ai src/core src/net src/audio src/game src/gfx` ist leer – auch
`src/gfx` blieb unverändert, es gibt keinen Auszug [belegt: Lauf git]. `tests/node/test_gegner.mjs`: 71 OK, 1 FAIL = „Gegner Aus:
12 Rennen bitgleich zur Basis“, die Prüfung, die laut Auftrag schon auf `aa64525` rot ist [belegt: Lauf, 35 s]. Ohne `?ff=1` lädt das
Spiel kein F&F-Modul; die geänderten Stellen in `src/main.js` greifen nur mit `FF` (`camStart`/`cycleCam`: `FF && … && ffZeichnet()`,
`drawFrame`: nach `FF && ffm && ffm.bild`), die Kontext-Getter werden nur im F&F-Betrieb gelesen [abgeleitet].

## 9. Offen und bekannte Mängel

- **Online-Autos** nur über den Code-Weg belegt (dieselbe Quelle `gegnerVis.sync(onlVis)`, `FremdAuto.wheels`); kein Online-Rennen im
  Browser gefahren [ungeprüft].
- **Namensschilder** der Gegner (three-Sprites in der klassik-Szene) erscheinen im F&F-Bild nicht; die Kurzrufe (DOM) schon
  [abgeleitet]. Nicht Teil des Auftrags, aber eine sichtbare Lücke.
- **Geist:** im Standbild ohne Grafikkarte körnig (§4); nachts mit Scheinwerfern; Räder starr wie in klassik.
- **Räder:** Arcade-Drift (klassik dreht die Karosserie der Gegner bis 38° quer) und Schräglage > 2° lassen gezeichnete Räder 2–14 cm
  neben der Fläche stehen (§3) – dieselbe Rad-Darstellung wie beim Spieler (S3 §7), nicht behoben.
- **Farben:** Svenja (karmin) und Nina (orange) liegen nah am Standard-Rot des Spielers (RGB-Abstand 67/75); sie fahren andere Modelle.
  Im Kino-Foto waren Spieler und Svenja aus der Ferne beide „rot“ [belegt: Foto]. Änderbar über einen Ersatzlack bei zu kleinem Abstand
  (dann weicht die Farbe von Karte/Liste ab).
- **Zieljubel/Feuerwerk**, Reifenspuren, Qualm, Funken, Gischt: S4b.
- **Ideallinie:** nicht gebaut, Knopf ausgeblendet (§7).
- **Zielshow:** Auto im Foto am Bildrand angeschnitten – Vergleich mit klassik an derselben Stelle fehlt [ungeprüft].
- Kosten mit Grafikkarte und das Gefühl am Handy: offen (§10).

## 10. Bedienung, Schalter, Dateien

Aufruf wie S3: `index.html?ff=1`; Gegner wie in klassik über die Einstellungen (oder `&gegner=1…5`), Geist über die Einstellung
„Geisterauto“ (nicht auf Leicht; erscheint ab dem zweiten Rennen mit denselben Einstellungen).

| Schalter | Wirkung |
|---|---|
| `ffmit=0` | nur das Spielerauto im F&F-Bild (wie S3; Mess-Hebel) |
| `ffkarte=0` | Minikarte im F&F-Betrieb aus (Mess-Hebel) |
| `ffsrc=ff/proto/S3/out/index.html` | Seite der Etappe S3 (ohne Raster für den Geist) |
| alle Schalter von S3 | unverändert (`ffweg`, `ffzeit`, `ffladezeit`, `fffehler`, `ffscale`, `ffq`, `fftrees`, `fffps`, …) |

Neue Dateien: `src/ff/ffmitfahrer.js`, `ff/proto/S4/s4.js`, `ff/proto/S4/build.mjs`, `ff/proto/S4/out/index.html` (gebaute Seite,
`git add -f`, in `ff/PROBE_DATEIEN.txt`), `ff/proto/S4/node_mitfahrer.mjs`, `ff/proto/S4/browser_s4.py`, diese Notiz.
Geändert: `src/ff/ffmodus.js` (Mitfahrer, Karte/clip-path, iframe unter `#c`, Stil gegen den Linien-Knopf, Seite S4, Messwerte),
`src/main.js` (Kontext-Getter für `ffStart`, `drawFrame` → `ffm.karte`, `camStart()` statt zweimal derselben Zeile, `cycleCam`
überspringt Cockpit), `index.html` (Kopf-Skript setzt `karte=aus` nicht mehr), `ff/PROBE_DATEIEN.txt`. Nicht geändert: `src/gfx`,
`src/ui`, `css`, `ff/ref`, Patch-Kette.
Lokal, nicht eingecheckt: `ff/proto/S4/out/*.json|*.log|*.stdout|main.js|ws.js|s4.js` (Läufe, Zwischenstand des Baus), Fotos
`ff/shots/s4_*.png`.

Neu bauen: `nice -n 10 node --max-old-space-size=700 ff/proto/S4/build.mjs`; Node-Probe `… ff/proto/S4/node_mitfahrer.mjs
[--strecke 3d:4711:1 --gegner 5]`; Browser: `~/.hermes/profiles/fable/rogwait/browser_lauf.sh 1700 ~/.hermes/hermes-agent/venv/bin/python
ff/proto/S4/browser_s4.py` (Teil G) bzw. `--teil geist [--ffq 1 --ohne-kosten]`.

## 11. Probe und Mac

- Probe veröffentlicht mit `probe_stuntbahn.sh`: https://drpeterkalmar.github.io/spiele-probe/stuntbahn-sb2/?ff=1 , Stand `08d45d0`
  (live nach 35 s; `ff/proto/S4/out/index.html` und `src/ff/ffmitfahrer.js` dort abrufbar, `ffmodus.js` lädt die S4-Seite)
  [belegt: Lauf Skript, curl]. Die festen Stände `stuntbahn-s3`/`stuntbahn-s3b` sind nicht angefasst.
- Mac mit Grafikkarte, Versuch 1 (Auftrag: 5 Gegner + Geist auf 4711-2-gp, volle Stufe `ffscale=0.6&ffq=2&fffps=20`, 844×390):
  **abgebrochen nach 6,7 s wegen Speicherdruck am Mac** (Druckstufe 2), kein Foto [belegt: Lauf `mac_foto.py`, Ergebnis
  `abgebrochen_speicher`]. Versuch 2 direkt danach: vom Werkzeug nicht gestartet („Pause läuft noch 562 s“ nach dem
  Speicher-Abbruch) [belegt: Lauf]; laut Auftrag nicht gewartet. Kosten mit Grafikkarte und Aussehen des Geists in voller Stufe
  bleiben damit offen – nächster Beleg am Handy über die Probe.

## 12. Gegenprüfung (Fable, 06.12.2026, nach dem Helfer)

Veröffentlichte Probe (Stand `46ae17d`), Test-Browser am Server (SwiftShader, kleinste Stufe), Tagesstrecke `20261206-2-gp` (die
Strecke, die beim Antippen kommt), `gegner=3`. Fotos und Protokolle lokal unter `ff/shots/live_s4a/`.

- **Mitfahrer:** F&F meldet 4 Autos im Rennen, 1 Auto im Menü davor und danach, im zweiten Rennen wieder 4 (andere Fahrer).
  Keine Seiten-, Konsolen- oder HTTP-Fehler [belegt: Lauf `s4a_live.json`].
- **Minikarte und Knöpfe:** Karte im Seitenfoto links oben neben Zeit und Platz, verdeckt keine Anzeige; oben rechts Reset, Kamera,
  Pause (kein Linien-Knopf) [belegt: Foto `s4a_rennen1.png`, `s4a_rennen2.png`].
- **Kameras:** sechsmal Taste C ergibt far, bumper, track, tv, chase, far [belegt: Lauf].
- **Geist:** in diesem Lauf nicht zu sehen (die erste Fahrt wurde abgebrochen, Stufe Leicht). Für den Geist gelten Lauf G3 und das
  Vergleichsfoto aus §4; der Bildprüfer nennt das Raster dort „wie ein Bildfehler“ – Urteil am Handy steht aus.
- **Helle Fläche unter dem Auto** (Foto `s4a_rennen1.png`, vom Bildprüfer als möglicher Darstellungsfehler gemeldet): Fotoreihe über
  denselben Sprung mit Bodenkontakt und Höhe je Foto (4 Räder → 0 → 0 → 0 → 4, Höhe 39,4 → 47,1 → 39,3 m). Die Fläche ist die
  Schanze unter dem fliegenden Auto; im nächsten Foto ist sie weg, sie hängt nicht am Auto [belegt: `sprung/sprung_bogen.png`].
  Der Hüpfer-Knopf steht in der Luft auf „gesperrt“ (Grund `air`), am Boden auf frei.
- **Laden:** 6 Ladevorgänge der S4-Seite auf der Probe. 5 waren bereit (3 gemessen: 52, 56 und 63 s bei `ffscale=0.5`). **Einer
  wurde binnen 420 s nicht bereit** (zweite Seite im selben Browser, mit `ffmit=0`); die Phase ist nicht protokolliert. Dieselbe Folge
  (Standard → `ffmit=0` → Standard) lief danach ohne Befund durch [belegt: Lauf `s4a_haenger`]. Ursache offen; Prüfskripte
  protokollieren ab jetzt Phase und Fehler auch beim Zeitlimit. Gehört zu S5 (Speicher und Ladezeit).
- **Am Server unspielbar langsam ist normal:** Mit 4 Autos läuft die Spielzeit dort etwa 15-mal langsamer als die Uhr (5 s Rennen in
  rund 85 s). Das sagt nichts über Geräte mit Grafikkarte.
- **Geschützte Ordner:** `git diff aa64525 -- src/track src/physics src/ai src/core src/net src/audio src/game src/gfx src/ui css ff/ref`
  ist leer [belegt].

