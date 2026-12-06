# Stuntbahn 2, Etappe S4: Mitfahrer, Geist, Minikarte, Effekte im F&F-Bild

Gehört zu `pedidos/sb2_klassik_mit_ff_grafik.md` (Architektur) und folgt auf `pedidos/sb2_s3_jede_strecke.md` (dort stehen
die Abschnitte **Regeln**, **Rechner** und **Umfang**; sie gelten hier unverändert und sind vor Beginn zu lesen).

## Urteil des Auftraggebers zur Probe S3 (06.12.2026, Handy, wörtlich)
„Laufen beide flüssig. Erster link sieht viel besser aus. Bitte sprung immer freischalten.“

- „Beide“ = volle Stufe (`?ff=1`) und sparsame (`?ff=1&ffq=0&ffscale=0.7`). Die volle Stufe bleibt der Standard; an der
  Bildqualität wird nicht gespart, um Neues zu bezahlen.
- „Sprung immer freischalten“ ist erledigt (Commit `aa64525`: `HOP.frei`, `src/physics/extras.js`, `src/game/race.js`).

## Ausgangslage (Stand `aa64525`, Zweig `sb2`; `main` = Live 2.0.0 bleibt unberührt)
- Mit `?ff=1` zeichnet F&F jede Strecke (`ff/notes/S3_jede_strecke.md`). Im F&F-Bild fährt nur das Auto des Spielers.
- Es fehlen im Bild: KI-Gegner (bis 5, `src/ai/gegner.js`), Online-Autos, Geisterauto, Minikarte (im F&F-Betrieb per
  Kopf-Skript `karte=aus`), Ideallinie, Reifenspuren, Qualm, Funken, Gischt, Zielfeuerwerk. Kino-Replay, Zielshow,
  Hochformat und Cockpit-Kamera sind mit F&F nie gelaufen.
- F&F kann bis zu 8 Autos zeichnen (`ff/notes/B4_ff_backend.md`: `FFR.frame({cars})`, je Auto stabile Kennung, Modell
  0–5, Lack oder Lackierung, Karosserie-Matrix, Räder, Bremse, Nitro, Kontaktschatten). Jede neue Lackfarbe lädt ein
  Karosserie-Netz hoch: Farben einmal je Auto festlegen, nie je Bild.
- Reifenspuren, Rauch und Gischt des Spenders hängen an seinem eigenen Spiel und sind im Fremdmodus aus
  (`B4_ff_backend.md` §2.9, Patches A12/A18): Sie müssten für Weltkoordinaten neu angeschlossen werden.

## S4a: Mitfahrer, Geist, Minikarte, Kameras (dieser Auftrag)

### 1. Gegner und Online-Autos
- Jedes Auto, das klassik im Rennen zeigt, erscheint im F&F-Bild: Lage aus derselben Interpolation, die klassik für
  seine Darstellung benutzt (`src/gfx/gegnervis.js`), Umrechnung mit derselben Funktion wie beim Spieler
  (`src/ff/ffmathe.js`). `karteTick` und die Namensschilder lesen die Lagen aus `gegnerVis`; das muss weiter stimmen.
- Jeder Gegner behält über das ganze Rennen und über Rennen hinweg Modell und Farbe (aus seiner Kennung abgeleitet,
  deutlich vom Spieler und voneinander verschieden). Räder je Rad, wenn klassik die Werte hat, sonst Lenk- und Rollwinkel.
- Bremslicht und Nitro-Flamme auch für Gegner, wenn klassik die Werte liefert.
- Mehr als 7 fremde Autos: die 7, die der Kamera am nächsten sind.

### 2. Geisterauto
- Das Geisterauto (Einstellung „Geisterauto“) erscheint im F&F-Bild und ist auf den ersten Blick kein Gegner.
  Erst prüfen, was der Zeichner hergibt (helle Geister-Lackierung ohne Kontaktschatten; gerastert durchscheinend über
  einen Shader-Eingriff). Entscheidung per Foto: Geist neben Spieler und einem Gegner.
- Ist die Einstellung aus, zeichnet F&F keinen Geist.

### 3. Minikarte
- Die Minikarte ist im F&F-Betrieb sichtbar, an derselben Stelle und mit denselben Punkten wie in klassik
  (`src/gfx/minikarte.js`, `B3_klassik_laufzeit.md` E13: heute malt sie in den Hauptpuffer von klassik, den im
  F&F-Betrieb niemand sieht). Danach setzt das Kopf-Skript `karte=aus` nicht mehr.
- Kosten messen (Zeit je Bild mit und ohne Karte); wenn nötig, die Karte seltener zeichnen als das Bild.

### 4. Kameras und Abläufe, die mit F&F nie liefen
- Je einmal im Browser fahren und ansehen: Kamerawechsel durch alle Ansichten, Zielshow mit Zieljubel, Kino-Replay,
  Hochformat. Was mit wenig Aufwand zu richten ist, richten; den Rest mit Foto als Mangel führen.
- Cockpit: Der Innenraum ist eine eigene Szene von klassik und fehlt im F&F-Bild. Eine Ansicht ohne Innenraum ist
  schlechter als keine: Im F&F-Betrieb überspringt der Kamera-Knopf die Cockpit-Ansicht (sie steht auf der
  Wegfall-Liste des Hauptauftrags). Ohne `?ff=1` bleibt sie.

### 5. Ideallinie
- Der Knopf oben rechts schaltet in klassik die farbige Ideallinie. Im F&F-Bild gibt es sie nicht. Erst prüfen, ob die
  Leitlinien des Spenders im Straßen-Shader (in S1 abgeschaltet) eine Linie mit Querlage je Bahnmeter tragen können.
  Wenn das nicht in etwa 20 Werkzeugaufrufen steht: Knopf im F&F-Betrieb ausblenden und als offen führen. Kein toter
  Knopf im Bild.

### Prüfungen S4a
- **Node:** Gegner- und Geist-Lagen gehen durch dieselbe Umrechnung wie der Spieler (Probe wie
  `ff/proto/S2/node_check.mjs`: Räder mit Bodenkontakt gegen die F&F-Fahrbahn, für mindestens zwei Gegner über eine
  Runde). Zuordnung Kennung → Modell und Farbe ist stabil und kollisionsfrei für 5 Gegner.
- **Browser am Server** (`ff/proto/S3/browser_test.py` als Vorlage, kleinste Einstellung): Rennen mit 3 und mit 5
  Gegnern: F&F meldet 4 bzw. 6 Autos, Foto mit mindestens zwei Autos auf der Fahrbahn in verschiedenen Farben; zweites
  Rennen auf derselben Strecke zeigt den Geist; Minikarte im Seitenfoto; Kamerawechsel ohne Cockpit; keine Seitenfehler.
  Nach einem Streckenwechsel und nach „Zurück ins Menü“ bleibt kein Auto der alten Strecke im Bild.
- **Kosten:** Zeit je F&F-Bild mit 0 und mit 5 Gegnern, Zahl der Lack-Uploads nach drei Rennen (darf nicht wachsen).
- **Ohne `?ff=1` unverändert:** `git diff aa64525 -- src/track src/physics src/ai src/core src/net src/audio src/game` leer.
  In `src/gfx` nur verhaltensneutrale Auszüge (reine Funktion herausziehen), belegt mit den vorhandenen Tests dazu
  (`tests/node/test_gegner.mjs`: dieselben Ergebnisse wie auf `aa64525`, dort ist eine Prüfung schon rot).
- Notiz `ff/notes/S4_mitfahrer.md`, Probe wie in S3 (`probe_stuntbahn.sh`).

## S4b: Effekte (eigener Auftrag danach)
Reihenfolge nach Sichtbarkeit: (a) Reifenspuren und Qualm beim Driften für Spieler und Gegner, (b) Funken bei
Berührungen, (c) Gischt bei Nässe, (d) Zielfeuerwerk. Quelle sind die Ereignisse und Zustände, aus denen klassik seine
Effekte baut (`src/gfx/fx.js`, `race.events`); gezeichnet wird mit den Mitteln des Spenders, nicht mit einer
klassik-Ebene über dem Bild.

## Abnahme S4a
- In der Probe: Rennen mit Gegnern zeigt sie im neuen Bild, ein zweites Rennen zeigt den Geist, die Minikarte ist da,
  der Kamera-Knopf führt durch alle Ansichten ohne leeres Cockpit, kein Knopf ohne Wirkung.
- Danach urteilt der Auftraggeber am Handy.
