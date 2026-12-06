# Stuntbahn 2, Etappe S4b: Reifenspuren, Qualm, Funken, Feuerwerk, Namensschilder im F&F-Bild

Gehört zu `pedidos/sb2_klassik_mit_ff_grafik.md` (Architektur) und folgt auf `pedidos/sb2_s4_mitfahrer_effekte.md`
(S4a, gebaut: `ff/notes/S4_mitfahrer.md`). Die Abschnitte **Regeln**, **Rechner** und **Umfang** aus
`pedidos/sb2_s3_jede_strecke.md` gelten unverändert und sind vor Beginn zu lesen.

## Stand der Urteile
- S3 (jede Strecke im neuen Bild), Auftraggeber am Handy, wörtlich: „Laufen beide flüssig. Erster link sieht viel besser
  aus.“ Die volle Stufe bleibt Standard.
- S4a (Gegner, Geist, Minikarte) hat der Auftraggeber noch **nicht** gesehen. Deshalb in S4b **nicht ändern**: die
  Darstellung des Geists (Raster, Lack), die Farben und Modelle der Gegner, Lage und Größe der Minikarte, die Reihenfolge
  der Kameras. Fällt dort ein Fehler auf: in die Notiz, nicht umbauen.

## Ausgangslage (Stand `5be2a2d`, Zweig `sb2`; `main` = Live 2.0.0 bleibt unberührt)
- klassik baut seine Effekte in `src/gfx/fx.js`: `CarFX.step(dt, car, state)` je Physikschritt (Bremsspuren als Band,
  Reifenqualm, Staub neben der Fahrbahn, Wrack-Rauch, Funken beim Aufprall), `gegnerFx()` in `src/main.js` für driftende
  Gegner, Feuerwerk in der Zielshow (`src/gfx/pyro.js`, Plan je Zieldurchgang in `main.js`), Namensschilder der Gegner
  als Sprites (`src/gfx/gegnervis.js`, `SCHILD`, Einstellung „Namen-Schilder“).
- Im F&F-Betrieb sieht man davon nichts: Das Bild kommt aus dem iframe, vom klassik-Canvas ist nur die Minikarte
  sichtbar (Beschnitt, `src/ff/ffmodus.js`).
- F&F hat eigene Effekte: Reifenspuren als Splats in eine Textur um die Kamera, Rauch und Gischt, Funken, Leuchtpunkte
  (`ff/notes/B4_ff_backend.md` §2.2 Felder `parts`, `mst`, `glows`, `sks`, `tk…`; §2.9; §7). Sie hängen am Kurs des
  Spenders (Bahnmeter und Querlage) und sind für fremde Autos abgeschaltet (Patches A12/A18). Ein Emitter in
  Weltkoordinaten fehlt.
- Wetter und Tageszeit von klassik sind im F&F-Bild noch nicht abgebildet (fester Sommertag; Etappe S6). **Gischt,
  Auspuffdampf und Schneespuren gehören deshalb zu S6**, nicht hierher.

## Was gebaut wird

Quelle ist immer das, woraus klassik seine Effekte baut (dieselben Zustände und Ereignisse, dieselben Schwellen), damit
im neuen Bild an denselben Stellen dasselbe passiert wie im alten. Gezeichnet wird mit den Mitteln des Spenders, damit
Licht, Tiefe und Kantenglättung passen.

### 1. Reifenspuren
- Bremst, driftet oder rutscht ein Auto (Spieler, Gegner, Online), bleiben im F&F-Bild Spuren unter den Rädern, an
  denen klassik sie auch legt. Sie liegen auf der Fahrbahn (auch in Schräglage, im Looping und in der Röhre: erst prüfen,
  was die Splat-Textur des Spenders dort kann; wo sie nicht kann, lieber keine Spur als eine schwebende).
- Nach Streckenwechsel, „Zurück ins Menü“ und Neustart sind die Spuren weg.

### 2. Qualm und Staub
- Reifenqualm beim Driften und Durchdrehen, Staub neben der Fahrbahn, für alle Autos, an den Rädern, die ihn in
  klassik erzeugen. Menge an die volle Stufe angepasst; in der kleinsten Stufe (`ffq=0`) weniger oder aus.

### 3. Funken
- Beim Aufprall und bei Berührungen (Spieler und Gegner) Funken an der Stelle, die klassik meldet.

### 4. Feuerwerk in der Zielshow
- Der Spender hat vermutlich kein Feuerwerk. Erst prüfen, ob seine Partikel oder Leuchtpunkte es tragen. Sonst ist hier
  – und nur hier – die Ausnahme erlaubt: das Feuerwerk von klassik (`pyro.js`) über dem F&F-Bild, mit derselben Kamera,
  nur während der Zielshow, mit durchsichtigem Grund. Es steht am Himmel; dass Bäume es nicht verdecken, ist hinnehmbar.
  Kosten messen (ein zweiter Grafik-Durchgang über das ganze Bild).

### 5. Namensschilder der Gegner
- Ist die Einstellung „Namen-Schilder“ an, steht über jedem Gegner im F&F-Bild sein Schild (Startnummer, Name,
  Lackfarbe) – in denselben Entfernungen sichtbar wie in klassik. Weg frei: als Ebene über dem Bild aus der Kamera
  gerechnet. Schilder hinter Hügeln oder Bauwerken dürfen durchscheinen, wenn das Verdecken teuer ist; in die Notiz.

### Reihenfolge und Abbruchregel
1 → 2 → 3 → 5 → 4. Jeder Teil endet mit Commit, Push und einem Absatz in der Notiz. Trägt der Zeichner des Spenders
einen Effekt nach etwa 40 Werkzeugaufrufen nicht (kein Bild oder nur mit tiefem Eingriff): diesen Effekt mit Befund in
die Notiz, weiter zum nächsten. Keine klassik-Ebene als Ersatz für 1 bis 3 (aufgeklebter Qualm ohne Tiefe ist
schlechter als keiner).

## Prüfungen
- **Node:** Die Orte der Effekte gehen durch dieselbe Umrechnung wie die Autos (`src/ff/ffmathe.js`): Für eine Fahrt
  mit Drift liegen alle gemeldeten Spurpunkte auf der F&F-Fahrbahn (Abstand wie in der Radprobe aus S4a).
- **Browser am Server** (Vorlage `ff/proto/S4/browser_s4.py`, kleinste Einstellung; die Spielzeit läuft dort mit
  4 Autos bei `ffscale=0.5` rund 15-mal langsamer als die Uhr): je Effekt ein Foto, auf dem man ihn sieht, und eine Zahl aus dem Zeichner
  (Spurpunkte, Partikel, Funken). Auslösen über die Test-Haken von klassik (`window.__game`), nicht über Zufall.
  Nach Menü und Streckenwechsel: Zähler 0, Foto ohne alte Spuren.
- **Prüfskripte protokollieren Phase und Fehler auch beim Zeitlimit.** Hintergrund: In der Gegenprüfung von S4a wurde
  einer von sechs Ladevorgängen binnen 420 s nicht bereit, die Phase war nicht protokolliert
  (`ff/notes/S4_mitfahrer.md` §12). Tritt das wieder auf: Phase, Fehler und fehlgeschlagene Abrufe in die Notiz. Nicht
  in S4b beheben (Etappe S5), außer die Ursache ist eine Zeile.
- **Kosten:** Zeit je F&F-Bild ohne und mit Effekten (Drift mit 5 Gegnern), Speicher nach drei Rennen (darf nicht
  wachsen: Puffer und Texturen zählen wie in S3).
- **Ohne `?ff=1` unverändert:** `git diff 5be2a2d -- src/track src/physics src/ai src/core src/net src/audio src/game
  src/gfx src/ui css ff/ref` ist leer. Braucht ein Effekt einen Wert, den klassik heute nur in `fx.js` berechnet: reine
  Funktion herausziehen und mit dem vorhandenen Test dazu belegen, oder im F&F-Teil aus denselben Zuständen neu
  rechnen (dann mit Node-Vergleich gegen `fx.js`).
- Notiz `ff/notes/S4b_effekte.md`, Probe wie in S3 (`probe_stuntbahn.sh`).

## Abnahme S4b
- In der Probe: Ein Drift hinterlässt Spuren und Qualm, ein Aufprall Funken, über den Gegnern stehen ihre Namen, im
  Ziel gibt es Feuerwerk – oder die Notiz sagt je Effekt, warum nicht.
- Danach urteilt der Auftraggeber am Handy.
