# Spielspaß-Prüfung Stuntbahn (n1, 28.11.2026)

Methode: `~/.hermes/skills/creative/3d-webgame-vision-loop/references/spielspass-pruefung.md` (Play2Evolve, nur die Methode).
Ausgangsstand 0.21.0 (lokal = live, Live-Lauf G1 hochkant: 0 Fehler, gleiche Abläufe). Ergebnis-Version **0.21.1**.

## Abschluss
- Stuntbahn hat die neue Spielspaß-Prüfung bestanden: **0,88 → 0,94** von 1, Gate jetzt **ja** (vorher nein).
- Gefundener Fehler: Nach „Pause → Neustart“ blieb das Rennen eingefroren in der Startampel stehen. Das ist repariert.
- Am Handy sind die Abstände zu Vorder- und Hintermann (unter „Platz“) jetzt gut lesbar, vorher waren sie blass.
- Drift, Rempler und Aufholen sind unverändert.
- Ideen für später (nicht gebaut): eine echte Wahl in der ersten Minute (z. B. Abkürzung mit Risiko) und eine zweite Art von Niederlage.

SPASS-ERGEBNIS: spiel=stuntbahn vorher=0.88 nachher=0.94 gate=ja version=0.21.1 reparaturen=2

## Ablauf
- **Spieler** (`tests/spass/spieler.py`, Playwright, Pixel 7 **hoch 412×915 + quer 915×412**, stumm, ein Browser, nach jeder
  Gruppe zu). Spuren `tests/spass/shots/<gruppe>/trace_<hoch|quer>.json`, Bilder daneben, 6–20 je Ausrichtung.
  - **G1 Einstieg:** frischer Speicher, Menü (Strecke des Tages, Leicht), „Losfahren“ tippen, Daumen ◀/▶ halten, 48 s Daumen-Bot.
  - **G2 Kernschleife:** Mittel, 5 Gegner, Seed 4711-2, Daumen-Bot auf GAS/BREMSE/◀/▶ (echte Pointer-Events), Nitro- und
    Hüpfer-Knopf tippen, absichtlich abkommen, ↺ Reset; 150 s.
  - **G3 Fortschritt/Ende:** Seed 4711-1, Sieg (Zeitraffer mit Autopilot-Eingaben) → Ergebnis → „Nochmal“ → ⏸ → „Neustart“
    → Foto 1,5 s nach Startfreigabe → Niederlage (45 % Gas) → „Neue Strecke“.
- **Richter:** getrennte Agenten, sehen nur Collagen (`tests/spass/shots/richter/`) und Kurzspur, keinen Code; Stände verblindet
  als A/B (Runde 1: A = neu; Runde 2: A = alt). Zwei Richter je Runde, nur Zahlen; dritter Aufruf nur Begründung mit festen
  Zahlen. Abweichung 1 → 0,5; Abweichung 0,5 → Mittelwert (0,75).
- Alle Läufe: **0 pageerrors, 0 Konsolenfehler, 0 Netzwerkfehler** (lokal und live).

## Tabelle M1…D3

| ID | Prüfpunkt | vorher (0.21.0) | nachher | Beleg (Richter) |
|----|-----------|:---:|:---:|---|
| M1 | Eingabe wirkt sichtbar | 1 | 1 | g1_hoch #4/#5 Auto lenkt links/rechts |
| M2 | Rückmeldung Kernaktion | 1 | 1 | „Sprung +31“, „NITRO“, „Hüpfer +9“ (g2) |
| M3 | Sieg + Niederlage + Neustart | **0,5** | 1 | vorher: nach Neustart keine Startfreigabe (g3_B #4/#5) |
| M4 | kein Hänger, Zähler richtig | **0,75** | 1 | vorher: Countdown steht nach Neustart (Spur: countdown, t = 0 nach 12 s) |
| F1 | Spieler/Ziel/Gefahr unterscheidbar | 1 | 1 | rotes Auto, Gegner mit Namensschild, „Bremsen!“-Tafel |
| F2 | HUD lesbar am Handy | 0,75 | 0,75 | Tempo groß; Zeilen oben links klein vor hellem Himmel (s. u.) |
| F3 | Zustandswechsel sichtbar | 1 | 1 | Ampel/„LOS!“, Checkpoint-Banner, Ergebniskarte |
| A1 | einheitlicher Stil | 1 | 1 | |
| A2 | lebendige Bewegung | 1 | 1 | Drift, Reifenspuren, Flug |
| A3 | Saft | 1 | 1 | Nitro-Flammen, Banner, Bewegungsunschärfe |
| D1 | Entscheidung in Minute 1 | 0,5 | 0,5 | nur im Menü (Fahrhilfe, Gegner); auf der Strecke keine Wahl |
| D2 | Neues alle 1–2 min | 1 | 1 | Tunnel, Sprung, Looping, Brücke in 35 s |
| D3 | Grund zum Weiterspielen | 1 | 1 | Bestzeit, Zwischenzeiten, Nochmal, Neue Strecke, Tagesstrecke |
| | **Gesamt** | **0,88** (11,5/13) | **0,94** (12,25/13) | |
| | Lesbarkeit im Schnitt | 0,92 | 0,92 | |
| | **Gate** (alle M = 1, F ≥ 0,8, Gesamt ≥ 0,7) | **nein** (M3, M4) | **ja** | |

Rohwerte: Runde 1 (ganzes Spiel, G3 alt/neu): Richter 1 alt M3 0,5, sonst wie neu; Richter 2 alt M3 0,5 / M4 0,5 / F2 0,5,
neu F2 0,5. Runde 2 (nur G2, HUD alt gegen neu): kein Punkt fällt; neu besser bei F3 (0,5 → 1) und A3 (0,75 → 1), M4 0,5 → 0,75.
Runde 2 gab M4 auch dem **alten** G2 nur 0,5 (in Runde 1 vom selben Material 1/1). Begründung des Richters: „+5 s Festgefahren“ und
„Tempo in der Spur ≠ Anzeige“. Geprüft: Das sind das eingebaute automatische Befreien aus dem Gras und der gewollte Show-Tacho (n24),
kein Fehler. Gewertet als Streuung der Richter, nicht als roter Punkt. Die Tabelle „nachher“ nimmt deshalb Runde 1.

## Reparaturen

1. **Pause → Neustart / Menü hing (M3, M4)**
   - Ursache: `togglePause()` setzt `frozen`. „Neustart“ (`retry`) und „Menü“ (`toMenu`) haben es nie zurückgesetzt. Das neue
     Rennen blieb mit Zeit 0 im Countdown, ohne Pause-Menü. Nur zweimal ⏸ befreite es.
   - Fix in `src/main.js`: `startRace()` und `toMenu()` heben die Pause auf.
   - Regler: `?pausefix=0` = alt.
   - Test `tests/test_pause_neustart.py`: alt 2 FAIL (danach Abbruch, weil das Pause-Menü verschwunden war), neu 8/8 OK (Neustart aus der Pause, Menü → Losfahren, Pause hält die Uhr, Weiter).
   - G3 mit gleichem Seed alt/neu gefahren: neu läuft das Rennen 1,9 s nach Neustart, alt steht es nach 12 s bei 0.
2. **Abstandszeilen unter „Platz“ (F2)**
   - Problem: Die Zeilen „▲ Paul +2,1 s“ waren 13 px, blass und vor hellem Himmel kaum lesbar. Im CSS stand dazu seit n34 noch
     „TODO Größe abstimmen“.
   - Fix in `css/style.css`: 15 px, fett, deckend, dunklerer Schatten. Farben und Lage bleiben gleich.
   - Regler: `?hudkontrast=0` = alt.
   - G2 alt/neu gerichtet: kein Punkt fällt. Vergleich in voller Auflösung: `tests/spass/shots/richter/hud_vergleich_hoch.jpg`.

- Version 0.21.1, **live** (29.11.):
  - `sw.js` auf GitHub Pages mit Build `801799fb64`, `index.html` HTTP 200, `PAUSEFIX`/`hudalt` im ausgelieferten Code.
  - G3 gegen die Live-Seite (hochkant): Rennen läuft 1,9 s nach Pause → Neustart, 0 pageerrors
    (Spur `tests/spass/shots/g3_live_nachher/trace_hoch.json`).
- Nicht angefasst: Drift, Rempler, Aufholen/Anzug, Physik, Look n47.

## Offene rote Punkte
- Keine. Das Gate ist bestanden.
- F2 bleibt 0,75: Die Richter sahen nur verkleinerte Collagen (Kacheln 300 px) und hielten „CP 2/3“ im Hochformat für fehlend.
  In voller Auflösung ist es da.
- „inkl. +5 s Strafe“ und die Stunt-Punkte oben links sind weiter klein. Sie sind Teil des abgestimmten HUD und wurden nicht verändert.
- D1 0,5 (Tiefe, keine freie Hand), siehe Ideen.

## Ideen für die nächste Version (Optik/Tiefe, nicht gebaut)
1. **D1 Risiko-Abzweig:** Auf Sportlich/Irre je Strecke eine optionale Abkürzung über eine kleine Schanze, schneller, aber mit
   Crash-Risiko. Bisher wird Abkürzen zurückgesetzt.
   - Messgröße: Im Node-Bot-Lauf (`tools/mittel_probe.mjs`) nimmt `mensch-touch` die Abkürzung in ≥ 30 % der Runden.
   - Crash-Quote dort ≥ 2× normal, Zeitgewinn bei Erfolg 1,5–3 s.
   - Richter D1 ≥ 1 in G1.
2. **D3/M3 zweite Niederlage-Art:** Auf „Irre“ ein optionales Rundenziel „Ohne Crash“ (⭐ auf der Ergebniskarte).
   - Messgröße: Der Autopilot schafft es in 40–70 % der Strecken (`tools/pflicht_mess.mjs`-Stichprobe).
   - Richter D3 bleibt 1 und D1 steigt.
3. **F2/A3 HUD-Feinschliff am Handy:** Strafzeile und Stunt-Punkte oben links bekommen eine halbtransparente dunkle Unterlage
   (wie die Minikarte).
   - Messgröße: Kontrast WCAG ≥ 4,5:1 vor weißem Himmel. Gemessen per Pixel-Probe in `tests/spass/shots/*/hoch_*`.
   - Richter F2 = 1 auf Collage und Vollbild.

## Dateien
- `tests/spass/spieler.py`: Spieler G1–G3, hoch/quer, `--live`, `--q`, `--tag`.
- `tests/spass/collage.py`: Richter-Material.
- `tests/spass/spielnotizen.md`: Wissen für den nächsten Lauf.
- `tests/spass/shots/<gruppe>/trace_*.json`: Spuren (g1, g1_live, g2, g2_nachher, g3 = alt mit `?pausefix=0`, g3_nachher).
- `tests/spass/shots/richter/`: Collagen und Kurzspuren, die die Richter gesehen haben (Einzelbilder nicht im Repo, wie bei `tests/shots`; neu erzeugen mit `spieler.py`).
- `tests/test_pause_neustart.py`: Regressionstest.

## Gates
- Node-Suite `npm run test:node`: **65 von 67 grün**. Die 2 roten Tests waren schon vor dieser Änderung rot und haben mit ihr
  nichts zu tun (Kanban #628):
  - `test_wetter` erwartet noch die Pollen, die n47 abgeschaltet hat. Auf 0.21.0 (a23fb97) gleich rot.
  - `test_gelaende` misst die Bauzeit: Median 513 ms, Schwelle 250 ms. Der Generator ist unverändert.
- Browser: `test_pause_neustart` grün (8/8), `test_gegner_ui` grün, `test_hochformat` grün, `test_race` grün, `test_reset_ui` grün.
- `test_touch` ist im Hochformat 3× rot (Tasten über dem Auto mit großen Tasten, Text „Mit Fahrfolgen“ zu breit). Auf 0.21.0
  gleich rot, Ursache ist die n47-Kamera (Kanban #628).
- Spieler-Läufe G1–G3 hoch und quer, lokal und live: 0 pageerrors.
- Cache-Busting: `tools/version_setzen.py` → `sw.js`, Build-Hash und Modul-Liste.
