# Anforderungen Stuntbahn

Angelegt mit 2.4.0 (26.12.2026): nur die Regeln, die 2.4 berührt, und die Wünsche der letzten drei Releases. Wächst je Version mit.
Status: `gilt`, `ersetzt durch Axx`, `widerrufen (Datum)`. Nur Peters Wunsch ändert den Status.

| Nr | Wunsch | gilt ab | Status | Test | läuft im Standard? |
|---|---|---|---|---|---|
| A01 | Wetter ist nur Kosmetik: nie Grip, Physik, Autopilot, Strecke oder Bestzeit-Schlüssel (08.10.) | n32 | gilt | test_wetter.mjs, test_fflook.mjs | ja |
| A02 | „Deko mit Abstand zur Strecke“: nichts auf Fahrbahn, Rampen, Hochstraßen oder im Wasser | n40 | gilt | test_deco.mjs, test_ffrand.mjs | ja |
| A03 | Marken auf Banden sind erfunden | n40 | gilt | test_ffrand.mjs (nur MARKEN) | ja |
| A04 | Neue Grafik ist Standard, Rückfall auf die alte (06.12.) | 2.2.0 | gilt | test_grafikwahl.mjs | ja |
| A05 | Versionsnummer der Stuntbahn steht im Menü (22.12.) | 2.3.1 | gilt | Sichtprüfung Menübild | ja |
| A06 | Einstellungen passen am Handy hochkant in ihre Knöpfe (23.12.) | 2.3.2 | gilt | test_touch, Menü-Messung 320–430 px | ja |
| A07 | „scheinwerferlichter sind zu hoch“ | n4x | gilt | Sichtprüfung Nachtbild | ja |
| A08 | Wetter, Tageszeit und Streckenrand auch in der neuen Grafik (Auftrag „Verbessere Stuntbahn“, 26.12., Auswahl Hermes) | 2.4.0 | gilt | test_fflook.mjs, test_ffrand.mjs | ja |
| A09 | Handy und Tablet: leichter Streckenrand, gleiche Plätze und Zuschauerzahl (26.12., Auswahl Hermes) | 2.4.0 | gilt | test_ffrand.mjs | ja (Touch) |
| A10 | Start hält Netzaussetzer aus, sonst Knopf zum Neuladen (Fehlerbild vom iPhone, 26.12.) | 2.4.1 | gilt | tests/test_start_netz.py | ja |
