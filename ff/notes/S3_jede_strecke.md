# S3 – Jede Strecke im F&F-Bild (`?ff=1`)

Stand 06.12.2026, Branch `sb2`. Kennzeichnung wie S1/S2: **[belegt: Lauf …]** = ein Node- oder Browser-Lauf hat die Zahl
ausgegeben; **[belegt: Foto …]** = Foto angesehen; **[abgeleitet]** = aus dem Code gelesen, nicht ausgeführt; **[ungeprüft]** = Code
vorhanden, nie gelaufen. Auftrag: `pedidos/sb2_s3_jede_strecke.md`.

## 1. Ergebnis in Kürze

(wird am Ende der Etappe ausgefüllt)

## 2. Teil 1 – Umrechnung als gemeinsames Modul

| Datei | Inhalt |
|---|---|
| `src/ff/ffexport.js` (neu) | Export-Teil von `ff/proto/B2/dump.mjs`: `fahrbahnEcken(track, layout)` (Bahnmeter/Querlage/Stück je Fahrbahn-Eckpunkt), `triNy`, `streckeExport(track, layout, o)` = Kopf im Format `stuntbahn-klassik-strecke` v1 (B2 §4). Zahlenfelder gehen durch den Kodierer `o.arr(ta, comps)`; Standard = Typed Array unverändert (Browser), `dump.mjs` gibt seinen Base64-/SBX-Kodierer hinein. `ideal`/`plan` (Ideallinie, Deko) sind wahlweise: ohne sie ist `idealLat` 0 und `deko` null – beides liest die Welt nicht. |
| `src/ff/ffwelt.js` (neu) | Welt-Teil von `ff/proto/S1/build.mjs` (Abschnitte 2a–2d): `baueWelt(X, o)` → `{welt, log, fehler, info}`; Fahrbahn v7, Gelände absenken und prüfen, Fernring, Kacheln (Statik, Bäume, Startportal), Autos, Kameras. Die Foto-Kameras `kurve/stunt/oben` (lange Suche) nur mit `o.ansichten`; `start` immer. |
| `src/ff/ffweltbau.js` (neu) | `weltAusLayout(layout, o)`: `buildTrack(layout, {tagCol: true})` → `streckeExport` → `baueWelt` (so rechnet der Browser-Worker), `linienSchluessel(line)` (Prüfsumme der Fahrlinie), `puffer()` (Transferliste), `weltMasse()`. |
| `ff/proto/B2/dump.mjs` | rechnet Fahrbahn-Eckpunkte und Exportkopf über `src/ff/ffexport.js`; Statistik, Datei-Ausgabe und Rücklese-Prüfung bleiben hier. |
| `ff/proto/S1/build.mjs` | liest die Export-Datei, dekodiert alle Base64-Felder auf einmal (`decDeep`) und ruft `baueWelt`; Patch-Kette und Seite unverändert. Neuer Schalter `--ohne-welt` (nur die Seite, für S3). |
| `ff/proto/S3/neutral.mjs` (neu) | Neutralitäts-Probe: zwei Welt-/Export-Dateien feldweise vergleichen (SHA-256 je Zahlenfeld bzw. JSON-Wert, Summen je Ebene) oder mit `--layout art:seed:diff` den Weltbau im Prozess (Worker-Weg, ohne Datei) gegen eine Datei. |

**Neutralität [belegt: Lauf neutral.mjs, Commit dieses Teils]:**

| Vergleich | Felder | gleich |
|---|---|---|
| `ff/proto/S2/out/world.json` (heute, eingecheckt) ↔ neuer Weg über Datei (`S1/build.mjs --seed 4711 --diff 2 --g`) | 72 422 | 72 422; die Datei ist byte-gleich (SHA-256 `6eb0b326…`), ebenso `index.html` (`d821efd0…`) |
| dieselbe `world.json` ↔ Weltbau im Prozess wie im Worker (`--layout gel:4711:2`, ohne die Foto-Kameras kurve/stunt/oben) | 72 377 | 72 377 (2,1 s) |
| alte Läufe vom 06.12. (`--seed 4712 --diff 3 --3d`, `--sam 7`, `--galerie`): Export `track.json` alt ↔ neu (ohne Zeitstempel `erzeugt`) | 23 895 / 22 558 / 20 865 | alle |
| dieselben: `world.json` alt ↔ neu | 72 097 / 2 300 / 73 101 | alle |

Abweichungen: keine. Node-Probe `ff/proto/S2/node_check.mjs` gegen die neue `world.json`: **45 ok, 0 Fehler** (Runde 149 Proben,
Räder ≤ 0,8 cm, Looping ≤ 0,9 cm) [belegt: Lauf, 5,2 s].

**Wo gerechnet wird (Entscheidung):** Worker, der die Strecke aus ihrem Rezept noch einmal baut. Das Spiel schickt `env.layout`
(klein, strukturiert klonbar) an `src/ff/ffweltworker.js`; der baut mit derselben Funktion `buildTrack` wie `prepare()` im Spiel.
Variante und Entschärfung der Autopilot-Prüfung stecken in `layout.pieces`, also ist es dieselbe Strecke; belegt wird das je Strecke
mit dem Linien-Schlüssel (Prüfsumme der Fahrlinie) gegen `env.track.line` – im Korpus (§3) und im Spiel vor dem Übergeben der Welt.
Die fertigen Streckendaten aus dem Hauptthread zu schicken ginge nicht ohne Umweg: Das Spiel baut ohne `tagCol`, und die Bahnmeter
der Fahrbahn-Eckpunkte brauchen das Stück je Kollisionsdreieck.
