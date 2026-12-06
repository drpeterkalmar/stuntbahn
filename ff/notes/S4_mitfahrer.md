# S4a – Mitfahrer, Geist, Minikarte, Kameras im F&F-Bild (`?ff=1`)

Stand 06.12.2026, Branch `sb2`. Kennzeichnung wie S1–S3: **[belegt: Lauf …]** = ein Node- oder Browser-Lauf hat die Zahl
ausgegeben; **[belegt: Foto …]** = Foto angesehen; **[abgeleitet]** = aus dem Code gelesen, nicht ausgeführt; **[ungeprüft]** = Code
vorhanden, nie gelaufen. Auftrag: `pedidos/sb2_s4_mitfahrer_effekte.md` (nur S4a; S4b Effekte ist ein eigener Auftrag).

## 1. Ergebnis in Kürze

(wird am Ende der Etappe gefüllt)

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
- 4711-2-gp, 3 Gegner: **13 ok, 0 Fehler** (10,8 s); 4711-1-3dp, 5 Gegner: **15 ok, 0 Fehler** (9,7 s) [belegt: Lauf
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

(folgt)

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
  Rechteck, verdeckt kein HUD [belegt: Foto, Bildprüfer `s4_kontakt_seiten.png`]. Lauf G: `karteN` 221 Kopien in den ersten
  ~4 s Rennen, clip `inset(12px 509px 325px 178px round 12px)` [belegt: Lauf].
- **Kosten** (CPU-Zeit von `karte.vorher + kopie` je klassik-Bild, gleitendes Mittel): 0,25–0,75 ms; einmalig 111 ms beim ersten Bild
  (Shader der Karte übersetzen) [belegt: Lauf G, SwiftShader – dort ist auch die GPU-Arbeit CPU-Zeit]. Zum Vergleich ein F&F-Bild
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
  `s4_g2_kino_ff.png`: Steilkurve von oben, zwei Autos mit Licht auf der Fahrbahn [belegt: Lauf, Foto]. Kino-Look-Effekte von klassik
  (Tiefenschärfe, Balken als DOM bleiben) – Tiefenschärfe/Unschärfe der klassik-Pipeline gibt es im F&F-Bild nicht [abgeleitet].
- **Hochformat** 450×800 (Fenster im laufenden Rennen gedreht): F&F-Bild füllt das Fenster, iframe 450×800, HUD umgeordnet, Karte
  oben rechts [belegt: Foto `s4_g6_hoch_seite.png`, Lauf `groesse`].
- Gerichtet wurde nur das Cockpit; sonst war nichts zu richten [belegt: Lauf/Foto wie oben].

## 7. Teil 5 – Ideallinie

Nicht gebaut; **Knopf im F&F-Betrieb ausgeblendet** (`#hud .rb.line`, dazu in den Einstellungen die Zeile „Ideallinie“ samt Hinweis),
per Stil aus `ffmodus.js` an `body[data-ffbild]`; im Rückfall (klassik zeichnet) ist der Knopf wieder da [abgeleitet aus dem Code; im
Seitenfoto `s4_g1_3gegner_seite.png` oben rechts nur Reset, Kamera, Pause – kein Linien-Knopf, belegt: Foto]. Taste L schaltet weiter die
(unsichtbare) klassik-Linie.

Prüfung des Wegs (Lesen, ~4 Aufrufe): Der Straßen-Shader kennt je Fragment Bahnmeter `s` und Querlage `lat` (Fahrbahn-Ecken v7 =
x, y, z, lat, s, hw, flag), die abgeschalteten Leitlinien liegen aber bei **festem** |lat| = hw/2 + 0,2 (gestrichelt über
`fract(s/12)`). Eine Ideallinie braucht `lat_ideal(s)` und die Farbe aus dem Tempo-Profil je Bahnmeter: entweder ein neues
Vertex-Attribut je Fahrbahn-Ecke (der Export kennt `idealLat` schon wahlweise, `ffexport.js`) oder eine Daten-Textur je Strecke – beides
heißt neues VAO-Layout in `Os()`, neue Uniforms/Attribute im Straßen-Shader und Upload je Welt. Das steht nicht in 20 Aufrufen; offen
für S4b/S6 [abgeleitet].

## 8. Offen und bekannte Mängel

(folgt)

## 9. Bedienung, Schalter, Dateien

(folgt)
