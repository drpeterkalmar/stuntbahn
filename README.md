# Stuntbahn

Stunt-Rennspiel im Browser: Sprunghügel mit Flugphase, Looping und Korkenzieher auf einem 8-km-Rundkurs.

**Spielen:** https://drpeterkalmar.github.io/stuntbahn/

## Herkunft

Die Stuntbahn ist ein Remix von **Fast & Fable** von Chris Benjaminsen
([compo.tv/w/fast-fable](https://compo.tv/w/fast-fable), Fassung 10, Spielversion 1.151). Strecke, Grafik, Fahrphysik,
Wetter, Autos, Karriere, Verkehr und Ton stammen von dort. compo.tv erlaubt Remixe, wenn sie auf das Werk verweisen, auf
dem sie aufbauen; der Verweis steht im Schriftzug und in der Fußzeile des Startbilds und bleibt dort.

Von hier stammen die Stunts (Sprunghügel, Looping, Korkenzieher), ihre Physik, Kamera und Bauwerke.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `ref/` | das Original, unverändert (`original_v10.html`, daraus entpackt `ws.min.js`, `main.min.js`, `shell.html`) |
| `src/patches.mjs` | Patch-Kette auf das Original: jede Stelle mit erwarteter Trefferzahl, der Bau bricht bei Abweichung ab |
| `src/stunt_ws.js` | die Stunts: Form, Physik, Kamera, Geometrie, Räumzonen |
| `src/sw.js` | Vorlage des Service-Workers (offline spielbar) |
| `build.mjs` | baut `dev.html` (entpackt, für Tests), `index.html` (gepackt wie das Original, geht live) und `sw.js` |
| `tests/` | `node_stunts.mjs` (Form, Flug, Kamera, Bonus), `node_chunks.cjs` (Geometrie), `node_race.cjs` (ganze Rennen gegen das Original), `smoke_worker.py` und `sw_upgrade.py` (Browser) |
| `tools/` | Packer, Testtreiber, Fotorunden, `camprobe.mjs` (Kamera-Kennzahlen ohne Browser) |
| `notes/` | Analysen des Originals |

Ohne Patches erzeugt der Bau das Original Byte für Byte.

## Bauen und prüfen

```
npm test          # baut und fährt die drei Tests ohne Browser (rund 2 Minuten)
node build.mjs    # nur bauen
```

Die Versionsnummer steht in `package.json` und erscheint in der Fußzeile. GitHub Pages liefert den Stand von `main` aus;
live ist, was in `index.html` und `sw.js` eingecheckt ist. Nach dem Push vergleichen:
`curl -s --compressed https://drpeterkalmar.github.io/stuntbahn/ | sha256sum` gegen `sha256sum index.html`.

## Vorgänger

Bis 0.22.0 war die Stuntbahn ein eigenes Spiel auf three.js mit Streckenbau, .TRK-Import, Streckensammlung und
Online-Rennen. Dieser Stand liegt im Branch `klassik` und unter dem Tag `v0.22.0`.
