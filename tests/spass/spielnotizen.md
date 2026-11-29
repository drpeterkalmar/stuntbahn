# Spiel-Notizen Stuntbahn (für den nächsten Spielspaß-Lauf zuerst lesen)

Stand: Spielspaß-Prüfung n1, 28.11.2026, Version 0.21.0 → 0.21.1. Skript: `tests/spass/spieler.py g1|g2|g3 [hoch|quer|beide] [--live] [--q "&regler=0"] [--tag name]`,
Collagen + Kurzspur für den Richter: `python3 tests/spass/collage.py <ordner>…` → `tests/spass/shots/richter/`.

## Was der Skript-Spieler getan hat (nicht ändern, nur ergänzen)
- G1: frischer Speicher → Startmenü zeigt die **Strecke des Tages** (Code = Datum, Sportlich, „Leicht“ vorgewählt). „Losfahren“
  per Tap, Ampel/„LOS!“, im Leicht-Modus gibt der Autopilot Gas, der Daumen lenkt über die Bildhälften (◀ ▶ unten).
- G2: `?seed=4711&d=2&gegner=5&staerke=ebenbuertig`, Mittel, Daumen-Bot drückt digital ◀ ▶ GAS BREMSE nach dem Wunsch des
  Autopiloten (`race.ap.out`, Wechsel höchstens alle 0,12 s). Nitro/Hüpfer per Tap auf `#hud .xb[data-x=nitro|hop]`,
  absichtlich abkommen (GAS + ▶ 2,2 s), dann ↺ Reset (+5 s, Ereignis `mreset`).
- G3: `?seed=4711&d=1&gegner=5&staerke=locker`, Mittel; Sieg im Zeitraffer mit Autopilot-Eingaben (`__game.sim`), „Nochmal“,
  ⏸ → „Neustart“, Niederlage mit 45 % Gas, „Neue Strecke“.

## Gelernt
- **Bildschirmfotos kosten ~2 s** (Pixel 7, DPR 2,6) und bremsen die Spielzeit: 150 s Echtzeit ≈ 60–75 s Rennzeit. G2 erreicht
  das Ziel daher nur knapp; für ein sicheres Ziel in G2 länger laufen lassen (180 s) oder weniger Bursts.
- Der Sieg-Lauf auf „locker“ ist **nicht deterministisch**: meist Platz 1, einmal Platz 3. Für einen sicheren Sieg `staerke=locker`
  + Zeitraffer mit vollem Gas, für eine sichere Niederlage lieber `staerke=stark` (unbestätigt) statt nur weniger Gas
  (45 % Gas gab Platz 2–3, nicht sicher letzter).
- Show-Tacho (n24) zeigt bis 250 km/h mehr als die echte Geschwindigkeit – Richter verwirrt das („Tempo passt nicht“); in der
  Spur ist `kmh` die echte Geschwindigkeit.
- „+5 s Festgefahren“ = eingebautes automatisches Befreien, wenn das Auto im Gras steht. Kein Hänger.
- Pause → Neustart hing bis 0.21.0 (eingefroren im Countdown) – repariert in 0.21.1 (`?pausefix=0` = alt).
- Richter auf Collagen (Kacheln 300 px breit im Hochformat) übersehen kleine HUD-Zeilen („CP 2/3“ ist im Hochformat da!).
  Für F2 beim nächsten Mal zusätzlich je Ausrichtung einen HUD-Ausschnitt in voller Auflösung beilegen.

## Gelernt in n2 (29.11.2026, Version nach 0.21.1)
- **G3 war Zufall:** Sieg/Platz hing vom zufälligen Renn-Startwert ab (alter und neuer Stand gleich: 50–61 s für dieselbe Fahrt).
  Seit n2 startet G3 den Sieg-Lauf mit `seed: 14` (Platz 1, 51,5 s) und den zaghaften Lauf mit `seed: 11` (Platz 3–6). Umgebung
  `SIEG_RS`/`NIEDER_RS` zum Ändern. Alter Stand zum Vergleich: `WURZEL=<ordner> python3 tests/spass/spieler.py g3 …`.
- Neu im Bild: „⭐ Ziel: ohne Crash ins Ziel“ nach LOS, „☆ Stern verpasst“ auf der Karte nach einem Crash (G3 Niederlage hochkant).
- Richter-Spur: Bild und Zustand können ~2 s auseinanderliegen (Foto zuerst, Zustand danach) – das letzte G2-Bild zeigt dann noch
  die Fahrt, die Spur schon „finished“. Kein Hänger.
- Mut-Tor nur mit `?mut=1` (Standard aus).

## Ideen für den nächsten Lauf (unbestätigt)
- Abkürzungen/Weg A–B gibt es nicht (Abkürzen wird zurückgesetzt) → D1 bleibt 0,5; prüfen, ob Hüpfer-/Nitro-Einsatz als
  Risiko sichtbar wird (z. B. Nitro vor Kurve → Abflug).
- G3 um „Totalschaden“ (Optionen → 💥, Wrack) ergänzen: zweite Art der Niederlage.
- Online-Rennen, Replay/Highlights und Strecken-Import wurden nicht gespielt.
