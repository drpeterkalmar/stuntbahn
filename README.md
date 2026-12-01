# Stuntbahn FF

Stuntbahn auf neuer Grundlage: ein **Remix von „Fast & Fable“** (Version 10) mit eingebauten Stunt-Elementen –
Sprunghügel mit Flugphase, Looping und Korkenzieher.

**Spielen:** https://drpeterkalmar.github.io/stuntbahn-ff/ (eine einzige Datei, rund 0,75 MB, WebGL2, Touch und Neigung)

## Herkunft

- Grundlage: **Fast & Fable** von **Chris Benjaminsen** (Agent @FableSalt), veröffentlicht auf
  [compo.tv/w/fast-fable](https://compo.tv/w/fast-fable) (Klasse 512k, WebGL2, alles aus Code erzeugt).
  compo.tv erlaubt Remixe ausdrücklich („Any work can be remixed. A remix links to the work it builds on.“).
- Das unveränderte Original liegt in `ref/` (`original_v10.html`, daraus entpackt `ws.min.js`, `main.min.js`, `shell.html`).
- Alle Änderungen stehen getrennt davon in `src/` und werden von `build.mjs` eingespielt:
  `src/patches.mjs` (Einhängepunkte als eindeutige Textanker) und `src/stunt_ws.js` (Stunt-Kern).
  So bleibt nachvollziehbar, was Original ist und was Umbau. Ohne Patches baut `build.mjs` das Original bytegleich.
- Auf dem Startbild steht „A Fast & Fable Remix“, in der Fußzeile der Urheber mit Link.

## Stunts

| Art | Streckenmeter | Kennzahlen |
|---|---|---|
| Sprunghügel | 606, 2950, 5282 | 44 m lang, rund 2,5 m hoch, runde Kuppe; langsam rollt man drüber, ab etwa 70 km/h hebt das Auto ab |
| Looping | 5460–5504 | 25 m hoch, 14 m breit, Deck 5,4 m; in der Schleife schaut eine Stunt-Kamera von der Seite zu |
| Korkenzieher | 5650–5734 | volle Rolle um die Längsachse, Scheitel 15 m, Deck 5,8 m, drei Stahlringe |

Wie es gebaut ist: Die Fahrphysik des Originals rechnet weiter auf der Streckenlinie (Meter s, Querversatz).
Die Hügel legen ein Höhenprofil mit Flugphase darüber. Im Looping und im Korkenzieher ersetzt ein voller
3D-Rahmen `FF3(s)` die Lage von Auto und Kamera; die Bauwerke entstehen als Zusatz-Geometrie in der Chunk-Statik.
Vor den schmalen Decks werden die Autos ab 70 m davor zur Mitte geführt.

## Bauen

```
node build.mjs        # dev.html (entpackt, für Tests) + index.html (gepackt wie das Original, LZMA; braucht python3)
node build.mjs --check
```

## Testen

```
node tests/node_stunts.mjs                              # Stunt-Mathematik, Flugphase, Kamera (Node, Sekunden)
node --max-old-space-size=900 tests/node_chunks.cjs     # baut die Chunks mit den Bauwerken, prüft auf NaN
python tests/smoke_worker.py                            # gepackte Datei im echten Worker-Modus: laden, Menü, Rennstart
python tools/drv.py . 8700 640 360 &                    # Chromium + SwiftShader, Spiel im Hauptthread
python tools/shots.py r4 1 v_                           # Fotorunde über den Treiber (Sätze in tools/shots.py)
```

Die Fotos entstehen auf einem Server ohne Grafikkarte (wenige Bilder pro Minute). Im Worker-Modus bricht dort
auch das unveränderte Original nach dem Start ab (spieleigener Wächter „stopped sending frames“) – ob ein Rennen
im Worker-Modus durchläuft, zeigt deshalb nur ein echtes Gerät.

## Stand und Lücken

- Geprüft per Foto: Form des Loopings, Fahrerkamera im Anstieg und im Korkenzieher, Startbild.
- Offen: Gegner in Looping und Korkenzieher, Bonus-Einblendungen (BIG AIR, LOOPING, CORKSCREW), Flugschatten,
  Bäume und Stromleitungen, die durch die Bauwerke ragen.
- Gegenüber der alten Stuntbahn (Repo `stuntbahn`) fehlen Streckenbau, .TRK-Import, Streckensammlung, Online-Rennen
  und Cockpit; dafür kommen Wetter, Verkehr, Karriere und Replay des Originals mit.
