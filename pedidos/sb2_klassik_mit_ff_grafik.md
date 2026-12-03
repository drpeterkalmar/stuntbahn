# Stuntbahn 2: klassik-Spiel mit der Grafik von Fast & Fable

## Auftrag (Peter, 03.12.2026, wörtlich)
„stuntbahn ff hat jetzt super grafik aber du hast einfach fast and fable kopiert und stuntbahn draufgeschrieben.
jetzt möchte ich bei selber grafik: stuntbahn strecken und steuerung.“

## Was das heißt
- **Grafik:** wie die Live-Fassung 1.0.0 (Remix von Fast & Fable): Renderer, Licht, Himmel, Wetter, Gelände, Wald, Autos.
- **Strecken:** die der Stuntbahn bis 0.22.0 (Branch `klassik`): Zufallsstrecken aus Code + Schwierigkeit, Strecke des
  Tages, Sammlung, .TRK-Import; alle Bausteine (Looping, Schanze, Röhre, Steilkurve, Korkenzieher, Slalom …).
- **Steuerung:** die der Stuntbahn bis 0.22.0: eigene Fahrphysik, Fahrhilfe-Stufen, Touch-Tasten, Hüpfer, Nitro, Reset.

## Architektur
klassik bleibt das Spiel, Fast & Fable (F&F) wird Zeichner.

| Teil | kommt von |
|---|---|
| Strecken, Physik, Eingabe, Fahrhilfen, Gegner, Replay, Menüs, HUD, Ton | klassik (unverändert) |
| Renderer, Shader, Himmel, Wetter, Automodelle, Bäume/Kulissen-Modelle | F&F (Original in `ff/ref/`, Patch-Kette) |
| Brücke | neu: klassik liefert je Strecke Fahrbahn, Bauwerke, Gelände, Platzierungen und je Bild Kamera + Auto-Lagen |

Verworfen:
- F&F als Spiel behalten und nur Strecken tauschen: Dort kleben die Autos als (Meter, Querlage) an einer Linie. Jeder
  klassik-Baustein müsste einzeln nachgebaut werden, und die Steuerung bliebe die von F&F.
- Die F&F-Optik in three.js nachbauen: Das hat bei n46/n47 und beim Kino-Look Runden gekostet und die Vorlage nicht erreicht.

## Stufen
0. Analysen (`ff/notes/B2…B5`), Entscheidung der Schnittstellen.
1. **Erstes Bild:** eine klassik-Strecke (Fahrbahn, Bauwerke, Gelände) im F&F-Renderer, ein F&F-Auto darauf, Kamera von klassik.
2. **Fahrbar:** klassik läuft ganz (Menü, Rennen, Touch), das sichtbare Bild kommt von F&F. Probelink für Peters Handy.
3. **Welt wie F&F:** Gelände-Shader, Wald und Kulissen aus dem F&F-Baukasten, Straßen-Shader mit Markierung, Wetter/Tageszeit.
4. Gegner, Geist, Effekte (Qualm, Spuren, Nitro-Flammen), Bildrate am Handy.
5. Abnahme am Handy, dann erst ersetzt die neue Fassung die Live-Stuntbahn.

## Abnahme
- Strecke `4711-1`, Strecke des Tages und eine Sammlungs-Strecke starten und sind fahrbar (Leicht, Mittel, Original).
- Bestzeiten/Geister der alten Stuntbahn bleiben gültig (Physik und Strecken sind bitgleich; Node-Tests von klassik grün).
- Der Bildprüfer benotet Fotos der neuen Fassung gegen Fotos von 1.0.0 (gleiche Benotungsfrage) höchstens einen Punkt darunter.
- Peter hat den Probelink am Handy gesehen.

## Was voraussichtlich wegfällt oder später kommt
- Cockpit-Kamera (eigene 3D-Innenansicht von klassik), Schadens-Optik, Landschafts-Themen von klassik (ersetzt durch die
  F&F-Welt), Kino-Look/TAAU von klassik (ersetzt durch den F&F-Renderer), die Automodelle von klassik (ersetzt durch F&F-Autos).
- Karriere, Verkehr und der 8-km-Kurs von F&F (sie gehören zum fremden Spiel).

## Regeln
- Live (`main`) bleibt 1.0.0, bis Peter die neue Fassung am Handy abgenommen hat. Gearbeitet wird im Branch `sb2`.
- Herkunft bleibt sichtbar: „Grafik: Remix of Fast & Fable – A game by Chris Benjaminsen (compo.tv/w/fast-fable)“.
- Probelink in eigenem Pages-Repo ohne Service-Worker und ohne Manifest.
