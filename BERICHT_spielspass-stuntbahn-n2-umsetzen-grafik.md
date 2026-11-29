# Stuntbahn n2: Spielspaß-Ideen umsetzen und Grafik verschönern (29.11.2026)

Auftrag Peter (28.11.): „alles umsetzen, und die Grafik überall verschönern“. Basis: `BERICHT_spielspass-stuntbahn-n1.md` (0.21.1).
Ergebnis-Version **0.22.0**.

## Abschluss
- Neu: Auf jeder Strecke gibt es jetzt einen **Stern für eine Fahrt ohne Crash**. Ein Crash oder Reset kostet ihn. So kann man jetzt auch auf eine zweite Art verlieren.
- Die kleinen Zeilen oben links (Strafzeit, Stunt-Punkte) haben eine dunkle Unterlage. Sie sind jetzt auch vor hellem Himmel lesbar.
- 10 Verschönerungen: Rasen mit Mähstreifen, Wind über der Wiese, Hänge mit Licht und Schatten, Staub am Fahrbahnrand und sonnige Baumkronen. Dazu Funken am Checkpoint, Fahrtwind beim Nitro, Strahlen bei Sieg und Papier-Konfetti.
- Spielspaß-Note: **0,94 → 1,00**, alle Prüfpunkte bestanden.
- Kosten: Das Spiel läuft am Handy höchstens 5 % langsamer (erlaubt waren 10 %). Der Download wächst um 9 KB.
- Nicht übernommen: das „Mut-Tor“ (riskante Linie vor Kurven). Im Test brachte es keinen Zeitgewinn und kein zusätzliches Risiko. Es bleibt nur zum Ausprobieren mit `?mut=1`.
- Alter Look zum Vergleich: Link mit `?deko=0`.

SCHOEN-ERGEBNIS: spiel=stuntbahn note_vor=0.94 note_nach=1.00 gate=ja version=0.22.0 ideen_umgesetzt=2 verschoenerungen=10 p95_delta=+5%

## Neu in Alltagssprache
1. **⭐ Stern „Ohne Crash“** (Idee 2 aus n1)
   - Nach „LOS!“ erscheint kurz „⭐ Ziel: ohne Crash ins Ziel“.
   - Der erste Crash oder ↺ Reset nimmt den Stern: „☆ Stern ‚Ohne Crash‘ verloren“.
   - Im Ziel zeigt die Karte entweder „⭐ Ohne Crash geschafft! Neuer Stern · N ⭐ gesammelt“ oder „☆ Stern verpasst – schaffst du es ohne Crash?“.
   - Gilt auf allen Strecken und Stufen, nicht in reinen Autopilot-Vorführungen.
   - Die Sterne liegen in einem eigenen Speicher (`stuntbahn.v1.sterne`, je Strecke und Fahrhilfe). Bestzeiten und Einstellungen sind unverändert, eine Migration ist nicht nötig.
   - Regler: `?stern=0`.
2. **HUD-Unterlage** (Idee 3 aus n1)
   - Die Strafzeile „inkl. +5 s Strafe“ und die Stunt-Punkte oben links stehen auf einer halbdurchsichtigen dunklen Fläche wie die Minikarte.
   - Regler: `?hudunter=0`.
3. **Mut-Tor** (Idee 1 aus n1, umgebaut, **Standard aus**, siehe „Weggelassen“)
4. **Verschönerungen** (Abschnitt unten), Regler `?deko=0`.

## Tabelle M1…D3
Vorher = Endstand von n1 (0.21.1), aus dessen Bericht. Nachher = dieser Lauf, gleiche Szenarien und Seeds.

| ID | Prüfpunkt | vorher (0.21.1) | nachher | Beleg (Richter) |
|----|-----------|:---:|:---:|---|
| M1 | Eingabe wirkt sichtbar | 1 | 1 | |
| M2 | Rückmeldung Kernaktion | 1 | 1 | |
| M3 | Sieg + Niederlage + Neustart | 1 | 1 | g3: Platz 1 → Nochmal → Pause/Neustart → Platz 6 mit „☆ Stern verpasst“ |
| M4 | kein Hänger, Zähler richtig | 1 | 1 | ein Richter 0,5 für alt UND neu, siehe unten |
| F1 | Spieler/Ziel/Gefahr unterscheidbar | 1 | 1 | |
| F2 | HUD lesbar am Handy | 0,75 | **1** | alle vier Urteile 1 |
| F3 | Zustandswechsel sichtbar | 1 | 1 | |
| A1 | einheitlicher Stil | 1 | 1 | |
| A2 | lebendige Bewegung | 1 | 1 | |
| A3 | Saft | 1 | 1 | |
| D1 | Entscheidung in Minute 1 | 0,5 | **1** | „Ziel: ohne Crash“ + Stern geschafft/verpasst (g3 #1, #5, #6) |
| D2 | Neues alle 1–2 min | 1 | 1 | |
| D3 | Grund zum Weiterspielen | 1 | 1 | Stern-Zähler, Bestzeit |
| | **Gesamt** | **0,94** | **1,00** (13/13) | |
| | **Gate** (alle M = 1, F ≥ 0,8, Gesamt ≥ 0,7, kein Punkt schlechter) | ja | **ja** | |

**Richter** (vier getrennte Agenten, sehen nur Collagen und Kurzspuren in `tests/spass/shots/richter/n2/`, keinen Code; verblindet als A/B):

| Runde | Richter | neu | alt (0.21.1) |
|---|---|---|---|
| 1 (A = neu) | 1 | alles 1 | D1 0,5 |
| 1 | 2 | M4 0,5 | M4 0,5, D1 0,5 |
| 2 (A = alt) | 1 | alles 1 | D1 0,5, D3 0,5 |
| 2 | 2 | alles 1 | D1 0,5 |

- M4 0,5 (Runde 1, Richter 2), Begründung in einem dritten Aufruf mit festen Zahlen:
  - neu: „letztes G2-Bild zeigt noch die Fahrt, die Spur schon ‚finished‘“. Geprüft: Das Foto wird zuerst gemacht, der Zustand danach notiert. Fotos dauern am Pixel-Profil etwa 2 s, das Auto fuhr inzwischen ins Ziel. Kein Hänger.
  - alt: „Korkenzieher-Bild dunkel“, nach Aussage des Richters selbst schwach belegt.
  - Gewertet als Streuung (wie M4 in n1), M4 = 1.
- D1 = 1 stützt sich auf das Stern-Ziel. Der Richter merkte an: Es ist in den g3-Bildern zu sehen, in g1 (erste Minute) nur als kurze Einblendung nach LOS.
- **Erste Richter-Runde** (vor der Korrektur unten): neu M3 0,5 bei allen vier Urteilen.
  - Grund: Der G3-Sieg-Lauf landete viermal hintereinander auf Platz 2–3.
  - Ursache gemessen: Der Renn-Startwert war zufällig. Dieselbe Autopilot-Fahrt dauerte 50–61 s, beim alten Stand genauso (`?deko=0&stern=0` gleich verteilt). Logik-Fahrt in Node mit und ohne Stern: auf die Hundertstel gleich (46,52 s).
  - Korrektur: Seither startet der Sieg-Lauf in `tests/spass/spieler.py` mit festem Startwert (14) und der zaghafte Lauf mit Startwert 11.
  - Neu gefahren für **beide** Stände: alt `g3_alt_rs`, neu `g3_n2`. Ergebnis jeweils Platz 1 bzw. Platz 6/3.
- Alle Spieler-Läufe G1–G3, hoch und quer: **0 pageerrors, 0 Konsolenfehler**.

## Verschönerungen
**Ist-Rundgang vorher** (Menü, Start, Kurve, Cockpit, Überblick, Ziel, Ergebnis; hoch und quer; `tests/deko_shots.py`). Auffällig:
- große einfarbige Wiesen und Hänge („Knetmasse“), kaum Licht und Schatten an den Hängen
- Konfetti wirkt wie bunte Würfel
- Asphaltrand hart und sauber
- kein Effekt beim Checkpoint außer dem Banner
- Ergebnis ohne Feier, wenn man gewinnt

Nach Wirkung pro Kosten:

| # | Verschönerung | wo | Kosten | Regler (`?dekoaus=`) |
|---|---|---|---|---|
| 1 | Hänge mit Sonnen- und Schattenseite (warm/kühl) | Boden-Shader | 1 Skalarprodukt je Pixel | `hang` |
| 2 | Rasen nah: Mähstreifen (10 m) + Halmkörnung, kantenweich | Boden-Shader, < 130 m, nicht „Einfach“ | 2 Rauschwerte | `rasen` |
| 3 | Windböen ziehen als helle Wellen über die Wiese | Boden-Shader, Zeit | 2 Rauschwerte | `wind` |
| 4 | sonnige Baumkronen, schattiger Fuß | Impostor-Shader | 1 Skalarprodukt | `krone` |
| 5 | Staub-/Sandsaum an den Fahrbahnkanten | Straßen-Shader (Standard/Kino) | 2 Rauschwerte am Rand | `kante` |
| 6 | Checkpoint: Funkenfontänen links/rechts (fliegen mit) + goldener Licht-Puls am Bildrand | vorhandene Funken + CSS | 28 Funken, einmalig | `cpfx` |
| 7 | Fahrtwind-Streifen am Bildrand bei Nitro/Schub | CSS, nur während Nitro | Ebene im Compositor | `nitro` |
| 8 | Strahlenkranz hinter der Zeit bei Sieg, Bestzeit oder Stern | CSS, einmalig 7 s | – | `sieg` |
| 9 | Konfetti als Papierstreifen mit Glanz beim Kippen | Zielshow-Shader | 0 | `konfetti` |
| 10 | Staubring nach Landungen + kurzer Kamerastoß | vorhandene Teilchen | 16 Teilchen | `landung` |

- Alles im Spiel erzeugt: 0 neue Dateien, keine Fremd-Assets, keine externen Requests, offline wie bisher.
- Keine neuen Draw-Calls im Gelände (gemessen 85/96 Calls gleich).
- Kein Filter über alles (Peters Wunsch seit n17), kein Bloom/SSAO/Echtzeit-Schatten.
- „Bewegung reduzieren“: kein Kamerastoß, Streifen und Strahlen stehen still.
- Auf „Einfach“ bzw. bei „Deko sparsam“ der Automatik sind die Boden-Zusätze aus (bzw. halbiert bei Funken und Staub).
- `?deko=0` = Look 0.21.1. Was bis 0.21.1 `?deko=0` hieß (n28-Deko aus), heißt jetzt `?deko=n28`.

**Collagen vorher/nachher:**
- `tests/shots/deko/vergleich_n2_quer.jpg` und `vergleich_n2_hoch.jpg`
- Ausschnitte in voller Auflösung: `vergleich_n2_detail_ueberblick.jpg` und `vergleich_n2_detail_start.jpg`

## Messungen
`tests/perf_gate.py --ab vorher=<0.21.1>:: --ab nachher=`, im Wechsel, je 4 Runden, Median, je Szene 10 s. Profil: Pixel-7-Viewport, DPR 2,6, CPU ×4 gedrosselt, Metal headless, ungedeckelt.
Rohdaten: `tests/perf/2026-11-29_n2_*.json`.

| Szene | Gerät | vorher p50 / p95 (ms) | nachher p50 / p95 (ms) | p95 | Draw-Calls |
|---|---|---|---|---|---|
| Rennen Kino | quer | 11,30 / 14,95 | 11,70 / 15,65 | +5 % | 96 → 96 |
| Rennen Kino | hoch | 11,35 / 14,80 | 11,55 / 15,15 | +2 % | 85 → 85 |
| Rennen Einfach (niedrigste Stufe) | hoch | 2,35 / 3,95 | 2,35 / 4,00 | +1 % | 55 → 55 |
| Rennen Einfach | quer | 2,55 / 4,15 | 2,55 / 4,10 | −1 % | 66 → 66 |
| Start Kino (erste 10 s) | hoch | 8,65 / 11,05 | 9,10 / 11,60 | +5 % | 83 → 83 |

- Budget p95 ≤ +10 %: eingehalten. Niedrigste Stufe gleich (±1 %, im Rauschen von ±5–10 %).
- **Ladegröße:** Code +8,6 KB gzip (11 Dateien), keine neue Datei. Budget +1 MB.

## Weggelassene Ideen (mit Grund)
- **Idee 1 „Risiko-Abzweig über eine kleine Schanze“:**
  - Als echte Abkürzung nicht gebaut. Grund 1: Peters stehende Regel „Abkürzen darf sich nicht lohnen“. Grund 2: Die Strecke ist eine einzige Linie (Ortung, Checkpoints, Geister, Gegner, Minikarte); ein zweiter Weg wäre ein großer Umbau mit Risiko für alle Strecken.
  - Stattdessen gebaut: das **Mut-Tor**. Vor schnellen Kurven steht ein Tor auf der Innenseite, gegenüber der Ideallinie. Wer durchfährt, bekommt sofort Nitro und 1,2 s Schub ohne Tempo-Deckel, kommt aber von der falschen Seite in die Kurve.
  - Bot-Messung (`node tools/mut_mess.mjs`, mensch-touch, 6 Strecken Sportlich/Irre, 2 Zufallswerte):
    - Tor genommen in 22 % der Begegnungen (Ziel ≥ 30 %)
    - Crash im Abschnitt 0 % mit und ohne Tor (Ziel ≥ 2×)
    - Abflug ins Gras 100 % gegen 75 %
    - Abschnittszeit bei Treffer im Median **−0,78 s** (Verlust, Ziel +1,5 … +3 s)
  - Messgrößen verfehlt → **Standard aus**, nur `?mut=1` (ohne eigenes 3D-Tor, nur Logik und Einblendung „⭐ MUT-TOR“). Für einen echten Gewinn bräuchte es einen anderen Ort (z. B. Kurvenausgang) oder einen stärkeren Lohn. Das ist ein Kandidat für später.
- **Idee 2, Messgröße „Autopilot schafft den Stern in 40–70 %“:** nicht sinnvoll messbar. Jede Strecke wird vor der Freigabe vom Autopiloten crashfrei gefahren (100 %). Stattdessen der menschenähnliche Bot (`node tools/stern_mess.mjs`, 10 Strecken je Stufe, 2 Zufallswerte):

  | Stufe | Stern geholt | Ziel erreicht |
  |---|---|---|
  | Sanft | 85 % | 100 % |
  | Sportlich | 40 % | 100 % |
  | Irre | 10 % | 100 % |

  Der Stern ist deshalb auf allen Stufen an, nicht nur auf Irre. Sportlich liegt genau im Zielband, Irre ist eine echte Herausforderung.
- **Messgröße F2 per Pixel-Probe:** rechnerisch statt aus Fotos.
  - Gelb `#ffcf3d` auf der Unterlage vor Weiß: **6,6 : 1**. Blau `#9fe8ff`: 7,1 : 1. Ohne Unterlage vor Weiß: 1,5 : 1. Ziel ≥ 4,5 : 1.
  - Richter F2 = 1 in allen vier Urteilen.

## Tests
- Neu: `tests/node/test_spass_n2.mjs` (22 Prüfungen: Stern, Speicher ohne Migration, Mut-Tor-Lage und -Treffer, Schalter), in `npm run test:node` eingetragen.
- Gezielt grün: test_spass_n2, test_assists, test_reset, test_extras, test_lohn, test_drift, test_n45, test_zielshow, test_deco.
- `test_wetter` jetzt 199/199. Die Prüfung erwartete noch Pollen, die n47 abgeschaltet hat (offener Punkt aus n1/Kanban #628).
- Weiter offen aus #628 (nicht von n2, auf 0.21.0 gleich rot):
  - `test_gelaende` misst die Bauzeit gegen eine feste Schwelle von 250 ms (dieser Mac ~500 ms)
  - `test_touch` hochkant (n47-Kamera)
- Die volle Node-Sammlung braucht hier über 1 h und lief nicht ganz durch. Die Bildraten-Messung hätte sie verfälscht, daher die gezielte Auswahl der betroffenen Bereiche.
- Fahrgefühl, Rempler, Drift, Aufholen unverändert: test_drift, test_n45 und test_assists grün. Die Stern-Logik ändert keine Physik (Node-Fahrt mit/ohne Stern bitgleich).

## Live
- 0.22.0 live am 29.11.: `src/build.js` auf GitHub Pages = Build `4d7f8c4e7c` (= lokal), `index.html` HTTP 200, `schmuck.js`/`stern.js`/`mut.js` im Service-Worker.
- G3 gegen die Live-Seite (hochkant): Sieg Platz 1, Niederlage Platz 3, **0 pageerrors, 0 Konsolenfehler** (Spur `tests/spass/shots/g3_live_n2/trace_hoch.json`).

## A/B-Links
- Look 0.21.1: `https://drpeterkalmar.github.io/stuntbahn/?deko=0`
- ohne Stern: `?stern=0` · alte HUD-Zeilen: `?hudunter=0` · Mut-Tor an: `?mut=1`
- einzelne Verschönerungen aus: `?dekoaus=hang,rasen,wind,krone,kante,cpfx,nitro,sieg,konfetti,landung`

## Dateien
- `src/game/stern.js`, `src/game/mut.js`, `src/gfx/schmuck.js` (neu)
- Weichen in `race.js`, `ui.js`, `main.js`, `materials.js`, `kern/impostor.js`, `pyro.js`, `deko.js`, `css/style.css`
- Messwerkzeuge `tools/mut_mess.mjs`, `tools/stern_mess.mjs`; `tools/mittel_probe.mjs` (`runBot` mit `opt.pre`/`opt.mut`)
- Spieler G3 mit festem Startwert, `WURZEL=` für den alten Stand. Notizen: `tests/spass/spielnotizen.md`
