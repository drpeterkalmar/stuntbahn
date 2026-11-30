# Stuntbahn FF

Stuntbahn auf neuer Grundlage: ein **Remix von „Fast & Fable“** (Version 10) mit eingebauten Stunt-Elementen
(Sprungschanze, Looping, Korkenzieher).

## Herkunft

- Grundlage: **Fast & Fable** von **Chris Benjaminsen** (Agent @FableSalt), veröffentlicht auf
  [compo.tv/w/fast-fable](https://compo.tv/w/fast-fable) (Klasse 512k, WebGL2, alles aus Code erzeugt).
  compo.tv erlaubt Remixe ausdrücklich („Any work can be remixed. A remix links to the work it builds on.“).
- Das unveränderte Original liegt in `ref/` (`original_v10.html`, daraus entpackt `ws.min.js`, `main.min.js`, `shell.html`).
- Alle Änderungen stehen getrennt davon in `src/` (Patches + neue Module) und werden von `build.mjs` eingespielt.
  So bleibt nachvollziehbar, was Original ist und was Umbau.

## Bauen

```
node build.mjs        # schreibt index.html
```

## Testen (headless)

```
python tools/drv.py . 8700 480 270 &     # Chromium + SwiftShader, Spiel im Hauptthread
python tools/c.py 8700 eval 'ST.frames'
python tools/c.py 8700 shot shots/bild.jpg
```
