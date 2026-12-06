# S4b – Reifenspuren, Qualm/Staub, Funken, Namensschilder, Feuerwerk im F&F-Bild (`?ff=1`)

Stand 06.12.2026, Branch `sb2`. Auftrag: `pedidos/sb2_s4b_effekte.md`. Kennzeichnung wie S1–S4a: **[belegt: Lauf …]** = ein Node-
oder Browser-Lauf hat die Zahl ausgegeben; **[belegt: Foto …]** = Foto angesehen; **[abgeleitet]** = aus dem Code gelesen, nicht
ausgeführt; **[ungeprüft]** = Code vorhanden, nie gelaufen. Bau-Absätze sind aus dem Code [abgeleitet], soweit nicht anders vermerkt.

## 1. Ergebnis in Kürze

(wird am Ende der Etappe gefüllt)

## 2. Bauform

```
klassik (unverändert): fx.step je Physikschritt (Spieler), gegnerFx → fx.gegnerStep (Gegner), Gegner-Stöße → fx.sparks.spawn,
  fx.trail (Zielshow), stuntPyro; fx.update je Bild (Partikel/Funken bewegen) – dieselben Zustände, Ereignisse und Schwellen
drawFrame → ffm.bild (ffmodus.js):
  effekteBild(): ffeffekte.js Effekte.bild(fx, Rennen/Replay?, Raster der gezeichneten Welt)
     - Spuren: neue Abschnitte aus dem Ringpuffer fx.skids (seit dem letzten F&F-Bild), gefiltert mit spurOk → Splats im Format
       des Zeichners (x0, z0, x1, z1, halbe Breite 0,13, 0, Stärke, 0), höchstens 256 je Bild, Rest wartet
     - Partikel: lebende fx.parts (nach dem letzten Zurücksetzen entstanden), Art nach Farbe (Qualm/Staub), Größe/Deckung wie klassik
     - Funken: lebende fx.sparks, Schweif = Weg der letzten 0,035 s, Glut aus der Restzeit
     - fx.reset (Strecke laden, Rennstart, Replay) und Wechsel ins Menü: neue Generation
  → S3.frame({…, fx}) im iframe; s4b.js setzt in FFR.post (nach aL, vor render):
     qa.tk/tkn/tkz (Splat-Textur El), pq() → qa.parts (Partikel-Durchgang vc.pt), gq() als Striche → qa.sks (Leuchtpunkte vc.gw)
Worker (ffweltworker.js): nach der Welt spurGitter(welt) = Raster der Dreiecke, die die Spur-Textur lesen → bleibt bei klassik
```

Weltkoordinaten sind in klassik und F&F gleich (ffmathe.js); die Orte der Effekte brauchen keine Umrechnung, nur die Lage der Autos.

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

