# S4b – Reifenspuren, Qualm/Staub, Funken, Namensschilder, Feuerwerk im F&F-Bild (`?ff=1`)

Stand 06.12.2026, Branch `sb2`. Auftrag: `pedidos/sb2_s4b_effekte.md`. Kennzeichnung wie S1–S4a: **[belegt: Lauf …]** = ein Node-
oder Browser-Lauf hat die Zahl ausgegeben; **[belegt: Foto …]** = Foto angesehen; **[abgeleitet]** = aus dem Code gelesen, nicht
ausgeführt; **[ungeprüft]** = Code vorhanden, nie gelaufen. Bau-Absätze sind aus dem Code [abgeleitet], soweit nicht anders vermerkt.

## 1. Ergebnis in Kürze

Im F&F-Bild erscheinen jetzt aus den Zuständen von klassik: Reifenspuren (Drift-Foto zeigt gebogene Spuren hinter den
Hinterrädern), Reifenqualm (weiche Wölkchen, Foto), Funken (Zahl im Zeichner, auf dem Foto nicht zu sehen), Staub (Zahl), die
Namensschilder der Gegner als Ebene über dem Bild (Foto) und das Feuerwerk der Zielshow als farbige Leuchtpunkte des Zeichners
(in allen drei Zielshows, Foto schwach). Menü, Neustart und Streckenwechsel leeren alles. Keine neuen Patches am Original, klassik
ohne `?ff=1` unverändert. Offen: Kosten mit/ohne (Hebel wirkungslos), leichter Puffer-Zuwachs im iframe, ein kleines Namensschild
ohne Auto, Helligkeit des Feuerwerks.

Probe: https://drpeterkalmar.github.io/spiele-probe/stuntbahn-sb2/?ff=1 – Stand b22e3e0 (live nach 40 s) [belegt: probe_stuntbahn.sh].

## 2. Bauform

```
klassik (unverändert): fx.step je Physikschritt (Spieler), gegnerFx → fx.gegnerStep (Gegner), Stöße/Kontrollpunkt → fx.sparks.spawn,
  pyroTick → pyro.set(tau) (Zielshow), gegnervis nachbereiten → Schild-Sprites; fx.update je Bild – dieselben Zustände, Ereignisse, Schwellen
drawFrame → ffm.bild (ffmodus.js):
  effekteBild(): ffeffekte.js Effekte.bild(fx, Rennen/Replay?, Raster der gezeichneten Welt, { pyro })
     - Spuren: neue Abschnitte aus dem Ringpuffer fx.skids (seit dem letzten F&F-Bild), gefiltert mit spurOk → Splats im Format
       des Zeichners (x0, z0, x1, z1, halbe Breite 0,13, B 0, Stärke, RG 0), höchstens 256 je Bild, Rest wartet
     - Partikel: lebende fx.parts (nach dem letzten Zurücksetzen entstanden), Art nach Farbe (Qualm/Staub), Größe/Deckung wie klassik
     - Funken: lebende fx.sparks, Schweif = Weg der letzten 0,035 s, Glut aus der Restzeit
     - Feuerwerk: solange pyro.mesh sichtbar ist, jedes Teil des Pyro-Plans zur Zeit pyro.tau (Bahn = particleAt/Vertex-Shader)
     - fx.reset (Strecke laden, Rennstart, Replay) und Wechsel ins Menü: neue Generation
  → S3.frame({…, fx}) im iframe; s4b.js setzt in FFR.post (nach aL, vor render):
     qa.tk/tkn/tkz (Splat-Textur El), pq() → qa.parts (Partikel-Durchgang vc.pt), gq() als Striche bzw. farbige Punkte → qa.sks (vc.gw)
  schilderBild(): Namensschilder als Ebene #ffschilder über dem iframe (unter #c/#ui), Lage aus der klassik-Kamera
Worker (ffweltworker.js): nach der Welt spurGitter(welt) = Raster der Dreiecke, die die Spur-Textur lesen → bleibt bei klassik
```

Weltkoordinaten sind in klassik und F&F gleich (ffmathe.js reicht die Kameraposition unverändert durch) [abgeleitet]; die Orte der
Effekte brauchen keine Umrechnung. Die Node-Probe vergleicht die Spurpunkte deshalb direkt mit der Welt aus `weltAusLayout`.

## 3. Teil 1 – Reifenspuren

**Was der Zeichner kann (gelesen in `ff/notes/pretty/main.js`, `El` 8054–8124, `bR` 22042, Shader `pi`/`di`/`mi`/`Mi` im
Minifikat)** [abgeleitet]:
- Zwei Spur-Texturen RGBA8 (Ping-Pong, je 1024² bei `_f > 1`, sonst 512²) liegen **waagrecht in Welt-XZ** um einen Punkt vor der
  Kamera: nah 128 m (bzw. 64 m) Kantenlänge, 30 m voraus; fern 512 m, 120 m voraus. Je Bild verschiebt `Mi` den Inhalt mit der Kamera,
  lässt R/G/B abklingen (1,8 s / 4–9 s / 600 s) und **A (Gummi) gar nicht**; dann malt `di/mi` die Splats des Bilds (`qa.tk`, 8 Floats:
  x0, z0, x1, z1, halbe Breite, B, Stärke, RG; höchstens 256, Puffer 8 KB) mit MAX-Mischung. `qa.tkz` ≠ letzter Wert → Verschiebung
  1e5 = Textur leer.
- Lesen: der Straßen-Shader (`qi`) an **jeder** Fahrbahnstelle über deren XZ (`trk(wp,…)`, ohne Höhe); die Statik (`xi`) nur bei nach oben
  zeigender Fläche (`an.y > .6`) und Material 9, 11, 17–19 (10 bei Schnee). Gummi dunkelt die Fahrbahn ab A > 0,4
  (`tks = clamp((A−.4)·2,8)`, Farbe × 0,17…0,47). Das Gelände liest sie nicht.
- Folgen für klassik-Strecken: Fahrbahn mit Flächen-ny ≥ 0,5 geht an den Straßen-Shader, steilere/überhängende (Looping-Oberteil,
  Röhrenwand) als Statik mit Material 11 – die liest wegen `an.y > .6` nie. **Im Looping-Oberteil und an Röhrenwänden kann der
  Zeichner keine Spur zeigen.** Auf Fahrbahn bis 60° Querneigung schon, aber quer gestreckt (1/cos: 45° → 1,4-fach, 60° → 2-fach).
  Gefährlich sind **zweite Ebenen**: Eine Spur unter einer Brücke erschiene auch auf der Brücke (gleiche XZ), eine Spur neben einer
  Leitwand auf deren Mauerkopf (Material 11, nach oben).

**Bau** (`src/ff/ffeffekte.js`, `ff/proto/S4/s4b.js`, `src/ff/ffweltworker.js`, `src/ff/ffmodus.js`):
- Quelle: der Spur-Ringpuffer von klassik (`fx.skids`: 1 600 Abschnitte, 4 Ecken, Stärke), gefüllt von `fx.step`/`fx.gegnerStep` mit
  denselben Schwellen (Rutschen > 0,18, Bremsen > 0,5 über 6 m/s, Arcade-Drift, nicht auf Gras) – auch für Gegner, an den Rädern, die
  klassik sieht (Arcade-Versatz eingeschlossen). Ein Abschnitt wird ein Splat: Mitte der Startkante → Mitte der Endkante, halbe Breite
  0,13 m (klassik `w`), Stärke = klassik-Stärke (≤ 1). Schneespuren (negativ) nicht (S6).
- Filter `spurOk` (lieber keine Spur als eine schwebende): Fläche steiler als |ny| < 0,7 (~45°) → nein; an den vier Ecken, beiden
  Kantenmitten und der Mitte alle Dreiecke, die die Textur lesen, exakt in XZ: liegt eins davon mehr als 0,3 m neben dem Spurpunkt
  (abzüglich 3 cm Anhebung der klassik-Ecken) → nein („andere Ebene“); keins da → nein. Das Raster dafür (`spurGitter`: Fahrbahn des
  Straßen-Shaders + Statik 9/11/17–19 nach oben, Dreiecke in 4-m-Zellen) rechnet der Welt-Worker mit; es bleibt bei klassik
  (A → B → A: die letzten drei Welten).
- Zurücksetzen: `fx.reset` (Strecke laden, Rennstart, Kino-Replay) wird im F&F-Betrieb zur Laufzeit umhüllt, dazu der Wechsel ins
  Menü → neue Generation → `qa.tkz` neu → Textur leer. Abweichung von klassik: dort bleiben die Spuren im Menü stehen (Menü ruft kein
  `fx.reset`); der Auftrag verlangt sie weg.
- Verblassen: klassik blendet Spuren nach 20–35 s aus (DEKO); im Zeichner verblasst A nicht, die Spuren verlassen nur das Fenster um
  die Kamera (nah 128 m, fern 512 m). Nicht angeglichen (bräuchte einen Patch an `El`, uDk.w) [abgeleitet].

**Node-Probe** `ff/proto/S4/node_effekte.mjs` (Welt und Raster wie im Worker, Spieler mit Autopilot, Gegner mit Arcade-Drift, klassik
`CarFX` wie `main.js` im F&F-Betrieb (`rich`), Leser `Effekte.bild` wie im Browser je 1/60 s; jeder durchgelassene Abschnitt an 7 Punkten
exakt gegen alle Flächen der Welt):

| | 4711-2-gp, 3 Gegner | 4711-1-3dp, 5 Gegner |
|---|---|---|
| Abschnitte gelesen / durchgelassen | 33 286 / 31 488 (94,6 %) | 52 903 / 50 147 (94,8 %) |
| verworfen: andere Ebene / keine Fläche / steil | 1 769 / 29 / 0 | 2 555 / 201 / 0 |
| Geisterspuren (zweite Spur-Fläche > 0,3 m daneben) | **0** | **0** |
| Raster (Zellen, Dreiecke, davon Statik, Größe, Zeit) | 3 165, 19 149, 7 187, 898 KB, 65 ms | 2 539, 9 952, 5 526, 522 KB, 26 ms |
| Radprobe Berührpunkte ohne Drift: Median / p95 / max | 0,2 / 1,8 / 9,4 cm | 0,1 / **2,2** / 6,7 cm |
| mit Arcade-Drift (Spur-Fläche): Median / p95 / max | 0,2 / 1,8 / 13,2 cm | 0,2 / 2,5 / 13,9 cm |
| Splats je Bild höchstens | 22 (Grenze 256) | 35 |

[belegt: Lauf `node_effekte.json` 7 ok / 0 Fehler, `node_effekte_3d.json` 6 ok / 1 Fehler]. Der eine Fehler ist die Radprobe auf
4711-1-3dp: 141 von 1 784 Berührpunkten (7,9 %) liegen 2–6,7 cm neben der nächsten Fläche der Welt (immer Fahrbahn) – die Grenze 2 cm
bei 95 % ist um 0,2 cm überschritten. Die Ursache ist nicht untersucht [ungeprüft]; die Spur selbst ist davon nicht berührt: Der
Splat ist zweidimensional und erscheint auf der Fläche, die an seiner XZ-Stelle liegt, und dass das die Fläche des Autos ist, sichert die
Ebenen-Prüfung (0 Geisterspuren in beiden Läufen). Beispiele „andere Ebene“: 4711-2-gp an der Brücke (Fahrbahn 24,7 m, Brücke 30,6 m
darüber), 4711-1-3dp neben einer 30 cm tiefer liegenden Fläche. Nach `fx.reset` + Zurücksetzen: neue Generation, 0 Splats [belegt: Lauf].

**Stärke im Zeichner** (Splat-Shader `di`/`mi` im Minifikat) [abgeleitet]: Feld 6 (Stärke C) ergibt im Alpha-Kanal A = 0,4 + 0,6·C
(nur wenn C > 0), der Straßen-Shader dunkelt mit (A − 0,4)·2,8. klassik-Bremsspur (C = 0,3) → halbe Abdunklung, Drift (C bis 1) →
volle. Das Original schreibt für sein eigenes Auto C = (S − 0,15)/0,7, beim Bremsen ≈ 0,36 – dieselbe Größenordnung. Felder 5 (B,
Schneepflug) und 7 (RG, Wasser verdrängen) bleiben 0: Regen- und Schneespuren gehören zu S6.

**Browser** (`ff/proto/S4/browser_s4b.py --teil E`, SwiftShader, 800×450, `ffscale=0.6&ffq=0&fftrees=0.2&fffps=1`, Strecke
4711-2-gp, ohne Gegner; Auslösen über `__game.teleport`/`sim` mit festen Eingaben):
- Vollbremsung aus 90 km/h: klassik legt 88 Abschnitte, alle 88 gehen als Splats an den Zeichner, 0 verworfen [belegt: Lauf
  browser_s4b_E 18:16]. Auf dem Foto danach (`s4b_e1_spuren_ff.png`, Auto 12 m vor die Stelle zurückgesetzt, hohe Kamera) sieht der
  Bildprüfer keine Spur [belegt: Foto]. Vermutete Ursache: 0,26 m breite Linie bei 480×268 Bildpunkten und flachem Blick – der
  Straßen-Shader liest die Spur-Textur mit Mip-Stufe log2(Bildpunkt-Fußabdruck / 0,125 m); ab Stufe ~1,5 fällt A einer schmalen
  Bremsspur (0,58) unter die Schwelle 0,4 [abgeleitet, nicht gemessen]. Am Handy (volle Auflösung) wäre der Fußabdruck 3- bis 4-mal
  kleiner [abgeleitet].
- Drift (45 km/h eingelenkt, Leicht + Brachial): klassik 270 Abschnitte, Foto `s4b_e2b_staub_ff.png` zeigt hinter den Hinterrädern
  zwei lange dunkle, gebogene Spuren entlang des Driftbogens [belegt: Foto, Lauf browser_s4b_E 18:19]. Der Bildprüfer sieht dazu
  weitere geschwungene dunkle Linien auf der ganzen Fahrbahn – die Teernähte des F&F-Straßen-Shaders (`tsn`, gibt es auch auf Fotos
  ohne jede Fahrt) und Spuren der Anläufe davor [abgeleitet].
- Test-Splats direkt im iframe (Stärke 1, 1 m breit, `s4b_t1_testsplats_ff.png`): lagen hinter einem Betonblock, Foto ohne
  Aussage; Differenzbild gegen `s4b_t0` zeigt nur flächiges Rauschen [belegt: Foto, ohne Ergebnis].
- Menü, Neustart, Streckenwechsel (4711-2-gp → 4711-1-3dp): danach 0 Splats, 0 Partikel, 0 Funken im Bild, neue Generation (=
  Textur geleert), Raster der neuen Welt da (2 539 Zellen, 29 ms im Worker) [belegt: Lauf browser_s4b_E 18:20–18:22, in drei Läufen
  gleich]. Foto nach dem Menü `s4b_e4_menu_ff.png` [nicht angesehen].
- Keine Seitenfehler in klassik und iframe, keine fehlgeschlagenen Abrufe [belegt: Lauf, alle drei E-Läufe].

## 4. Teil 2 – Qualm und Staub

**Bau:** lebende klassik-Partikel (`fx.parts`, nur die seit dem letzten Zurücksetzen entstandenen) → `pq()` des Zeichners (Partikel-
Durchgang `vc.pt` mit Tiefen-Weichzeichnung, Licht aus Himmel/Sonne/Lampen). Ort, Größe (size + grow·Alter, halbiert), Deckung
((1 − Alter)·a) wie klassik; Art nach Farbe (`partikelArt`): grau/weiß → Rauch-Code −0,5…−3,5, Erdtöne und Grasbüschel → Staub-Code
−16,5…−19,5. Nicht übertragen: Gischt, Kerb-Spritzer, Auspuffdampf (Wetter, S6), dunkler Wrack-Rauch und Feuer (der Zeichner hat
dafür keine Art) [abgeleitet]. Kleinste Stufe `ffq=0`: jedes zweite Partikel. Höchstens 512 je Bild.
- Drift: klassik 68 Rauch-Partikel, im Zeichner 34 (jedes zweite), alle als Rauch erkannt [belegt: Lauf browser_s4b_E 18:19]. Foto
  `s4b_e2b_staub_ff.png`: weiche, halbdurchsichtige graue Wölkchen an den Hinterrädern und eine Spur einzelner Wölkchen dahinter
  [belegt: Foto]. Sie liegen flach und klein am Boden, weil die Szene für das Foto eingefroren war (`fx.update` läuft eingefroren
  nicht, die Partikel steigen und wachsen nicht) [abgeleitet].
- Staub: erster E-Lauf (17:37, Auto am Start voll eingelenkt auf die Wiese): klassik 46 Partikel, im Zeichner 23, alle als Staub
  erkannt [belegt: Lauf 17:37; Protokoll von späteren Läufen überschrieben, Werte aus der Ausgabe]. Kein Foto mit Staub: der
  Versuch „mit 45 km/h über den Rand“ blieb auf dem Asphalt (die Lenkhilfe von Leicht hält das Auto auf der Fahrbahn) [belegt: Lauf].

## 5. Teil 3 – Funken

**Bau:** lebende klassik-Funken (`fx.sparks`: Schleifen/Aufschlag der Karosserie, Gegner-Stöße, Kontrollpunkt-Kranz, Zielshow) →
`gq()` als Strich (Kopf, Schweif = Weg der letzten 0,035 s, Glut aus der Restzeit) in die Leuchtpunkte/Funken des Originals (`qa.sks`,
Tiefenprüfung, Bloom) [abgeleitet]. Höchstens 256 je Bild.
- Auto 3,5 m angehoben und fallen gelassen: klassik 17 Funken, im Zeichner bis 27 je Bild [belegt: Lauf browser_s4b_E 18:19]; im Lauf
  davor (17:49) 26/26 [belegt: Lauf]. Das Foto `s4b_e3_funken_ff.png` (Verfolgerkamera dicht hinter dem Auto) zeigt keine Funken
  [belegt: Foto] – die Funken entstehen an `car.scrapeP` unter der Karosserie und sind von hinten verdeckt; bei `ffq=0` und 480 px
  Breite ist ein Strich ein bis zwei Bildpunkte [abgeleitet]. Sichtbarkeit der Funken im Bild: **nicht belegt**.

## 6. Teil 5 – Namensschilder der Gegner

**Bau** (`src/ff/ffmodus.js` `schilderBild`, Ebene `#ffschilder` über dem iframe, unter `#c`/`#ui`) [abgeleitet]: klassik setzt seine
Schild-Sprites in `gfx/gegnervis.js` unverändert (sichtbar je nach Einstellung „Namen-Schilder“, Abstand 6…260 m, nicht im Crash;
1,95 m über dem Auto; Größe wächst mit dem Abstand; Deckung zum Rand hin). Je F&F-Bild werden genau diese Werte übernommen: Ort aus
der klassik-Kamera projiziert, Größe wie three.js ein Sprite zeichnet (Weltgröße in Blicktiefe), Deckung = Sprite-Deckung, Bild =
dieselbe Leinwand 256 × 64 (Startnummer im Lack-Kreis, Name) – einmal je Gegner in ein eigenes Canvas kopiert, danach nur
CSS-Transform. Nichts hinter der Kamera, nichts außerhalb des Bildes, nichts im Menü oder beim Laden. **Verdeckung durch Hügel und
Bauwerke: keine** (Schilder scheinen durch, wie der Auftrag erlaubt) – Verdecken bräuchte die Tiefe des F&F-Bilds (Rücklesen) oder
einen Strahltest gegen die Welt je Schild und Bild. Schalter `ffschild=0`: aus.

**Browser** (`browser_s4b.py --teil K`, 5 Gegner, Autopilot, 22 s Rennzeit) [belegt: Lauf browser_s4b_K 18:41]: klassik zeigt 5
Schild-Sprites (12,5 / 16,6 / 26,9 / 63,2 / 92 m), die Ebene 2 (die übrigen liegen außerhalb des Bildausschnitts); Einstellung aus
(`gegnerVis.schilder = false`) → 0 Schilder [belegt: Lauf]. Seitenfoto `s4b_s1_schilder_seite.png`: Schild „2 Rita Rasant“ (blauer
Kreis, lesbar) sitzt auf dem blauen Gegner vor dem Spieler [belegt: Foto]. Ein zweites, sehr kleines Schild (40 × 10 px, grüner Kreis)
steht laut Bildprüfer über leerer Fahrbahn ohne Auto darunter [belegt: Foto]. **Nicht geklärt**, ob das ein verdecktes Auto auf
einem anderen Streckenteil ist (63 oder 92 m entfernt; Durchscheinen ist erlaubt) oder ein Fehler der Projektion – dafür fehlt eine
Fotoreihe mit Bildschirmkoordinaten je Gegner [ungeprüft].

## 7. Teil 4 – Feuerwerk der Zielshow

**Prüfung zuerst** (Auftrag: tragen Partikel oder Leuchtpunkte des Spenders das Feuerwerk?): Der Spender hat kein Feuerwerk, aber
farbige Leuchtpunkte (`gq(t, Ort, Größe m, r, g, b, Stärke)`, wie seine Ampel- und Lampenlichter; Tiefenprüfung, Bloom; 640 je Bild,
geteilt mit Lampen und Funken) und Partikel (`pq`, 512). Das klassik-Feuerwerk (`game/zielshow.js` `pyroPlan`, gezeichnet von
`gfx/pyro.js` als ein instanziertes Mesh) hat je Stufe (`ff/proto/S4/node_pyro.mjs`, 4711-2-gp) [belegt: Lauf node_pyro.json]:

| Stufe | Teile | gleichzeitig | davon leuchtend | Arten |
|---|---|---|---|---|
| 0 Einfach | 417 | 185 | 182 | 410 Funken, 4 Glut, 3 Bodenschein |
| 0 Bestzeit | 753 | 362 | 359 | 738 Funken, 12 Glut, 3 Bodenschein |
| 1 Standard | 1 371 | 706 | 505 | + 198 Konfetti, 20 Rauch |
| 2 Kino | 2 469 | 1 149 | 826 | + Konfetti, Rauch |

klassik läuft im F&F-Betrieb auf „Einfach“ (Stufe 0) [abgeleitet: `race.pyroOpt.tier = quality.tier`]; dort tragen die Leuchtpunkte
das ganze Feuerwerk außer dem flachen Bodenschein. **Deshalb keine Ausnahme-Ebene:** Funken, Glitzer und Glut gehen als farbige
Leuchtpunkte in den Zeichner, der Rauch der Bursts als Partikel. Eine erste Fassung mit klassik-Ebene (zweiter WebGL-Zusammenhang über
dem Bild) wurde vor dem ersten Lauf verworfen und nie eingecheckt.

**Bau** (`ffeffekte.js` `Effekte.feuerwerk`, `s4b.js`) [abgeleitet]: solange klassik das Feuerwerk zeigt (`pyro.mesh.visible`), je Teil
zur Zeit `pyro.tau` dieselbe Bahn wie der Vertex-Shader (`dragTerms`, wie `particleAt`) und dieselben Verläufe: Glut wächst und
glüht weiß-gelb → Farbe → dunkler; Funken kühlen weiß → Farbe → rot und funkeln am Ende (gleicher Zufall `h1`); Größe = Strichbreite
× 2,5 als Lichthof, Stärke 1,6 (Glut 2,2). Konfetti (deckend) und Bodenschein (flach auf der Fahrbahn) trägt der Zeichner nicht:
gezählt, nicht gezeigt. Höchstens 400 Punkte je Bild. Schalter `fffeuer=0`: aus.

**Node** (`node_pyro.mjs`, 30 Bilder je s über die ganze Show) [belegt: Lauf node_pyro.json]: Stufe 0: höchstens 180 Punkte je Bild,
nichts gekappt, Bahn = `particleAt` (Abweichung 0 m), keine NaN; Stufe 0 Bestzeit: 360 Punkte, nichts gekappt. Stufe 1/2 würden bei
400 gekappt (betrifft den F&F-Betrieb nicht, solange klassik dort auf Einfach läuft).

**Browser** (Teil K, drei Rennen bis ins Ziel) [belegt: Lauf browser_s4b_K 18:44–18:51]: in allen drei Zielshows Feuerwerk im
Zeichner, bei τ ≈ 1,1–1,2 s 138 / 118 / 120 Leuchtpunkte (höchstens 144), 3 Bodenschein-Teile nicht gezeigt, nichts gekappt; Plan
mit 753 Teilen = Stufe 0 Bestzeit (bestätigt: klassik läuft im F&F-Betrieb auf Einfach). Foto `s4b_f1_feuerwerk_ff.png` (τ = 1,2 s,
Fontänen am Zielbogen): der Bildprüfer sieht eine senkrechte Säule von 25–40 winzigen weiß-goldenen Punkten (1–3 px) neben dem
Zielbogen-Pfeiler, schwach gegen den Taghimmel, keine farbigen Bursts [belegt: Foto] – bei τ = 1,2 s gibt es nach dem Plan nur die
goldenen Fontänen, die Raketen platzen später [abgeleitet]. Bei `ffq=0` ist der Bloom des Zeichners aus [ungeprüft]; ob das Feuerwerk
auf der vollen Stufe am Handy hell genug ist: **nicht belegt** (Größe/Stärke nicht abgestimmt).

## 8. Kosten und Speicher

- **Zeit je F&F-Bild mit/ohne Effekte: nicht belegt.** Teil K (5 Gegner, Drift im Autopilot) misst je 8 Bilder mit / ohne
  (Laufzeit-Hebel `__ff.fxAus`) / mit: Median 2 839 / 2 817 / 2 130 ms [belegt: Lauf browser_s4b_K 18:40] – aber auch im
  Ohne-Fenster kamen weiter Splats und Partikel im Zeichner an (Splat-Summe 3 334 → 3 751), der Hebel hat nicht gewirkt; Ursache
  nicht gefunden [belegt: Lauf, Ursache ungeprüft]. Die Bildzeiten schwanken in SwiftShader ohnehin um ±30 % je nach Blick.
- Zeit des Lesers auf der klassik-Seite (`ffeffekte.js` je Bild, geglättet, 6 Autos): 0,66–1,7 ms in SwiftShader [belegt: Lauf
  browser_s4b_K, `fx.ms`]; Node, 4 Autos: siehe §10. Raster im Worker: 25–90 ms je Welt [belegt: Lauf].
- **Speicher nach drei Rennen** (Zähler um create*/delete* wie S3; Rennen bis ins Ziel, Zielshow, Menü) [belegt: Lauf browser_s4b_K]:

| nach | iframe Puffer/Texturen/VAOs/FB | klassik Puffer/Texturen/VAOs | Heap |
|---|---|---|---|
| bereit | 416 / 33 / 244 / 24 | 4 / 8 / 1 | 106,3 MB |
| Rennen 1 | 426 / 33 / 249 / 24 | 13 / 9 / 4 | 114,1 MB |
| Rennen 2 | 430 / 33 / 251 / 24 | 13 / 9 / 4 | 114,7 MB |
| Rennen 3 | 432 / 33 / 252 / 24 | 13 / 9 / 4 | 115,0 MB |

  Texturen und Framebuffer bleiben gleich, klassik bleibt ab Rennen 1 gleich; im iframe kommen je Rennen Puffer und VAOs dazu (+10,
  +4, +2), abnehmend. Prüfung „Rennen 2 = Rennen 3“ damit **nicht bestanden**. S4b legt im iframe keine WebGL-Objekte an (Splats,
  Partikel, Leuchtpunkte gehen in vorhandene Puffer des Zeichners) [abgeleitet]; ob der Zuwachs schon in S4a bestand, ist nicht
  verglichen [ungeprüft].

## 9. Ladevorgänge

Alle Ladevorgänge der Etappe wurden bereit: je Lauf „Welt bereit“ nach 57–109 s, Streckenwechsel 4711-2-gp → 4711-1-3dp in drei
E-Läufen bereit, keine Seitenfehler, keine fehlgeschlagenen Abrufe [belegt: Läufe browser_s4b_E/D/K]. Die Skripte protokollieren beim
Zeitlimit Phase, Fehler und Abrufe (`Seite.warte`); es trat keins auf.

## 10. Node-Proben

- `ff/proto/S4/node_effekte.mjs`: siehe Tabelle in §3 (Spuren auf der F&F-Fläche, 0 Geisterspuren auf zwei Strecken; Radprobe
  4711-1-3dp p95 2,2 cm > 2 cm) [belegt: Lauf node_effekte.json, node_effekte_3d.json].
- `ff/proto/S4/node_pyro.mjs`: Feuerwerk je Stufe und Leser, siehe §7 [belegt: Lauf node_pyro.json].
- Nach `fx.reset` + Zurücksetzen: neue Generation, 0 Splats, 0 Partikel, 0 Funken [belegt: Lauf node_effekte].

## 11. Offen und nicht belegt

- Sichtbarkeit einer schmalen Bremsspur und der Funken auf Fotos der kleinsten Stufe: nicht belegt (Zahlen aus dem Zeichner ja).
- Staub: Zahl belegt (Lauf 17:37), kein Foto.
- Feuerwerk: Helligkeit/Größe am Handy nicht abgestimmt; Bodenschein und (ab Stufe 1) Konfetti fehlen.
- Zweites, kleines Namensschild ohne Auto darunter (§6): nicht geklärt.
- Kosten mit/ohne Effekte: nicht gemessen (Hebel wirkungslos, §8). Speicher: Puffer/VAOs im iframe wachsen leicht (§8).
- Ein großes flaches beiges Feld unten rechts auf `s4b_e2_drift_qualm_ff.png` (gerade Kante, Betonfugen, liegt am Boden, nicht am
  Auto): vermutlich Landschaft (Betonfläche nahe der Kamera), nicht geklärt [ungeprüft].
- Verblassen: klassik blendet Spuren nach 20–35 s aus, der Zeichner nie (nur Fenster um die Kamera) – nicht angeglichen.
- Spuren der Gegner: liest der Leser mit (gleicher Ringpuffer), im Browser nicht einzeln geprüft.
- Mac-Foto (Grafikkarte): nicht versucht (Werkzeug-Budget, §12).

## 12. Dateien, Schalter, Eingriffe

- Neu: `src/ff/ffeffekte.js` (Leser, Raster, Feuerwerk), `ff/proto/S4/s4b.js` (Seitentreiber-Zusatz, Marke `S4b-2`),
  `ff/proto/S4/node_effekte.mjs`, `ff/proto/S4/node_pyro.mjs`, `ff/proto/S4/browser_s4b.py`, diese Notiz.
- Geändert: `src/ff/ffmodus.js` (Effekt-Leitung, Raster-Ablage, Namensschilder-Ebene, Messwerte), `src/ff/ffweltworker.js`
  (Raster mitrechnen), `ff/proto/S4/build.mjs` (s4b.js anhängen), gebaute Seite `ff/proto/S4/out/index.html`.
- `src/main.js` (nur F&F-Betrieb): ctx-Getter `fx`, `pyro`; `fx.rich = true`, wenn F&F zeichnet. `src/gfx`, `index.html`: unverändert.
  `git diff 5be2a2d -- src/track src/physics src/ai src/core src/net src/audio src/game src/gfx src/ui css ff/ref` leer [belegt: Lauf].
- Patches an F&F: keine neuen (Kette B4 20 + B5 16 + S1 8 = 44/44, wie S4a) [belegt: Lauf build.mjs]; s4b.js hängt sich nur in
  `FFR.post`/`S3.frame` ein und nutzt `pq`, `gq`, `qa.tk/tkn/tkz` des Originals.
- Neue Schalter: `fffx=0` (Effekte aus), `ffschild=0` (Namensschilder aus), `fffeuer=0` (Feuerwerk aus); Laufzeit `__ff.fxAus`
  (Messhebel, wirkt laut §8 nicht).

## 13. Gegenprüfung (Fable, 06.12. abends)

Stand: Probe `stuntbahn-s4b` = sb2 `512276c` (S4b + 2.2.0, die neue Grafik ist Standard). Vier Läufe im Testbrowser am Server
(SwiftShader, 800 × 450, `ffscale=0.6` bzw. `0.5`, `ffq=0`, Verfolgerkamera, Seitenfotos mit Zustandswerten). Fotos und Protokolle
in `ff/shots/live_s4b/` (nicht eingecheckt). Lauf 1 gegen die Dateien der Probe über einen Server an 127.0.0.1 (die Veröffentlichung
hing bei GitHub), Läufe 2–4 gegen die veröffentlichte Probe.

**Belegt**
- Laden ohne Schalter: neue Grafik bereit nach 51–71 s, kein Seitenfehler. Einzige Meldung: 404 für `sw.js` – die Probe hat keinen
  Service-Worker, und seit 2.2.0 wird er auch in der neuen Grafik eingerichtet. Der Fehler wird abgefangen, in der Probe ohne Folge.
- Reifenspuren: Nach 10–15 s Rennen mit 3 Gegnern liegen sichtbare dunkle, geschwungene Spuren auf der Fahrbahn (Fotos
  `s4b_schilder_10s.png`, `s4b_k_14s_marken.png`). Vollbremsung 81 → 11 km/h: klassik 88 Abschnitte, Zeichner 88, 0 verworfen.
- Namensschilder: vier Stichproben (Start, 6 s, 14 s, 26 s). Vor jedem Foto lag an der in klassik gerechneten Bildlage jedes Gegners
  eine Marke über der Seite: je 1 Gegner im Bild, Marke auf dem Auto, Schild darüber; die Gegner hinter der Kamera ohne Schild.
  Die Zahl im Schild ist die Startnummer, nicht der Platz. Bei 22 m Abstand ist das Schild 43 × 11 px groß und nicht lesbar – gleiche
  Größe wie das Sprite in klassik (dieselbe Skalierung).
- Menü leert alles (Splats, Partikel, Funken und Schilder 0, 1 Auto), ein neues Rennen beginnt leer.
- Zielshow: Das Feuerwerk kommt (152–168 Leuchtpunkte, danach Pause). Auf dem Foto eine Kugel kleiner rosa, hellblauer und weißer
  Punkte am Himmel und zwei goldene Fontänen am Zieltor, ohne Leuchten und ohne Schweife. Der Bildprüfer: „eher schwach, wie
  verstreute Sternchen“. Gemessen nur in der kleinsten Stufe.
- Funken: Zahl in klassik gleich Zahl im Zeichner (29, 32, 40, 45).

**Nicht belegt**
- Funken im Bild: auf keinem von vier Fotos zu sehen, wie schon beim Helfer. Ob zu klein für 480 × 270, verdeckt oder falsch
  gezeichnet, ist offen.
- Reifenqualm: In meinen Läufen entstand schon in klassik kein Qualm (Lauf 1: Autopilot an, die festen Eingaben galten nicht;
  Lauf 2: Stufe Leicht lenkt selbst – Anzeige „Autopilot lenkt“ – und lässt das Auto nicht rutschen). Beleg bleibt das Foto des
  Helfers `s4b_e2b_staub_ff.png` (dezente Wölkchen, Szene eingefroren).
- Bremsspur direkt hinter dem Auto: Nach der Bremsung steht die Verfolgerkamera über der Spur, der sichtbare Rest liegt unter dem
  Tacho. Dafür taugt nur der Blick von hinten auf die Stelle (wie in `browser_s4b.py`).
- Schild über leerer Fahrbahn (Foto des Helfers `s4b_s1_schilder_seite.png`): nicht nachgestellt. Naheliegend nach dem Code: Die
  Ebene kennt keine Verdeckung durch Gelände und Bauwerke, ein weit entferntes Auto hinter einer Kuppe zeigt sein Schild [abgeleitet].
- Kosten mit und ohne Effekte, Speicher über drei Rennen: nicht nachgemessen. Zeit je Bild in den Läufen 1,9–2,8 s (4 Autos, mit
  Effekten), ohne Vergleichswert.
- 5 Gegner: Der Lauf riss beim Laden den Speicher-Käfig (1614 MB).
- Grafikkarte, Handy: nichts.

**Fehler der Prüfung selbst (für spätere Läufe)**
- Manöver mit festen Eingaben nur mit `autopilot: false` und nicht in Stufe Leicht (`assist` `medium` oder `original`).
- Eingefroren wachsen und steigen Partikel nicht; Qualm wirkt auf solchen Fotos kleiner als im Spiel.
- Der Bildprüfer zählte am Start vier Autos, wo nach den Zahlen eins vor der Kamera stand. Geklärt hat es erst das Foto mit Marken.

**Für die Nacharbeit**
1. Funken: sichtbar nachweisen (Foto aus der Nähe in größerer Stufe) oder Größe und Helligkeit anheben.
2. Feuerwerk: größer und heller, Bodenschein; in der Standard-Stufe ansehen.
3. Schilder: nicht zeigen, wenn Gelände oder Bauwerk zwischen Kamera und Auto liegt (Höhen aus dem Spur-Gitter).
4. Mess-Hebel `fxAus` wirkt nicht; Kosten mit `fffx=0` in zwei Ladevorgängen vergleichen.
5. Nicht übertragene Partikel-Arten (Sprung, Nitro, Wrack-Rauch, Feuer) auflisten und entscheiden.

## 14. Nacharbeit mit Grafikchip (22.12.2026, rog17, Browser auf der eingebauten AMD Radeon, D3D11) → 2.3.0
- **Funken:** Der Strich des Zeichners war am Tag kaum zu sehen. Jetzt Schweif 0,06 s statt 0,035 s, Stärke 6 statt 2,3 und ein runder Leuchthof
  je Funke (höchstens 120 je Bild, s4b.js). An der Wand im Foto belegt; beim Aufprall mit Zurücksetzen weiter kaum sichtbar.
- **Feuerwerk:** runder Schein statt Sternchen, sattere Farben, Glutstrich als Schweif (bis 0,22 s), KOPF_MAX 260 mit gleichmäßiger Ausdünnung,
  FEUER_MAX 520. Vor Sonne und hellen Wolken bleibt es blass. Bodenschein nicht gebaut.
- **Namensschilder:** verdeckt() prüft je Bild ein Schild gegen Strecke (world.rayTrack) und Gelände; überlappende Schilder: das nähere gewinnt.
- **Qualm und Spuren:** im Foto belegt (bis 167 Qualm-Teile je Bild).
- **Kosten** (5 Gegner, je 2 Läufe zu 14 s, ohne Bildratendeckel, mit gegen ohne fffx/ffschild/fffeuer), Median: 1280×720 18,5/19,2 gegen
  18,2/18,2 ms; Handyformat (nur Fenstergröße, kein Handy) 20,8/21,0 gegen 20,5/20,7 ms. p95 höchstens +0,6 ms.
- **Ungeprüft:** echtes Handy, NVIDIA-Karte, Speicher über mehrere Rennen, Feuerwerk in den Stufen 0/1 im Bild.
