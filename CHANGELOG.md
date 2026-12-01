# Stuntbahn – Änderungen

## 1.0.0 (01.12.2026) – neue Grundlage: Remix von Fast & Fable

Die Stuntbahn ist jetzt ein Remix von **Fast & Fable** von Chris Benjaminsen (https://compo.tv/w/fast-fable, Fassung 10,
Spielversion 1.151). Das Original liegt unverändert in `ref/`, alles Eigene kommt als Patch-Kette und als Aufsatz dazu.

Neu gegenüber dem Original:
- drei Sprunghügel mit Flugphase (Streckenmeter 606, 2950, 5282), in die Fahrbahn eingebaut
- Looping (25 m hoch, bei 5460) mit eigener Kamera von der Seite, die heranfährt
- Korkenzieher (bei 5650)
- Bonus BIG AIR, LOOPING, CORKSCREW
- Gegner und Verkehr kommen mit den Stunts zurecht (Renntest ohne Browser: `tests/node_race.cjs`)
- Schriftzug, Zielbogen und Menüköpfe „STUNTBAHN“; die Herkunft steht im Schriftzug und in der Fußzeile

Weggefallen gegenüber 0.22.0 (eigene Engine): Streckenbau, .TRK-Import, die Streckensammlung, Online-Rennen, Cockpit.
Dieser Stand bleibt im Branch `klassik` und unter dem Tag `v0.22.0` erhalten; dort steht auch das alte Änderungsprotokoll.

Installierte Apps steigen von selbst um: Der Service-Worker hat denselben Dateinamen, lädt offene Fenster einmal neu und
räumt den alten Cache weg (`tests/sw_upgrade.py`).
