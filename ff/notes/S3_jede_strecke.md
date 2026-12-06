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

## 3. Korpus in Node (`ff/proto/S3/korpus.mjs`, Ergebnis `ff/proto/S3/korpus.json`)

44 Strecken, je eine Zeile: Zufall Seed 4711/2026 × Schwierigkeit 1–3 × flach/Gelände/3D (18), Strecke des Tages 01.–07.12.2026
(Seed JJJJMMTT, Schwierigkeit 2, Streckenart Standard „Gelände“ wie `loadGenerated(daySeed(), 2, trackMode)`; 7), Sammlung
gleichmäßig verteilt (sam-001 … sam-250; 15), Demo, Galerie, Galerie-Gelände, eigenes TRK-Beispiel `demo-rundkurs` (aus
`src/track/showcase.js`; weitere eigene TRK-Dateien liegen nicht im Repo). Jede Strecke wird geladen wie im Spiel (Zufall/Tag:
`pruefeZufall` mit Varianten und Entschärfung; Sammlung/TRK: `parseTrk` → `trkToLayout`; sonst `prepare`), die Welt aus einem
strukturierten Klon des layouts gebaut wie im Worker (`weltAusLayout`), dann geprüft.

**Ergebnis [belegt: Lauf korpus.mjs, 44 Strecken, ~3 min am Server]:**
- Umrechnung: 44/44 ohne Fehler; Linien-Schlüssel der Welt = Fahrlinie der Physik bei 44/44 (dieselbe Strecke, auch nach
  Klonen des layouts); layout bei allen strukturiert klonbar.
- Dauer der Umrechnung in Node (buildTrack + Export + Welt): Median 1,36 s, höchstens 3,3 s; Größe der Zahlenfelder Median
  3,8 MB, höchstens 7,7 MB (sam-179); Fahrbahn bis 26 869 Dreiecke im Straßen-Shader, Statik bis 80 592 Dreiecke (Sammlung:
  Bauwerke der TRK-Szenerie), Bäume bis 10 265 (Sammlung 0–45, die TRK-Strecken haben kaum Baum-Platzierungen).
- Gelände über der Fahrbahn: 0 Strecken (Prüfung im Weltbau nach dem Absenken 0 Stellen, dazu jeder Linienpunkt außer Luft/Röhre
  gegen das abgesenkte Nahraster: 0). Bäume auf der Fahrbahn (Fuß in der Fläche eines Fahrbahn-Dreiecks): 0.
- Radprobe (Autopilot, ganze Runde, alle 20 m, nur mit 4 Rädern am Boden; je Rad zwei Punkte gegen die nächste Fläche der Welt
  – Straßen-Shader-Dreiecke, Statik, Gelände-Nahraster –, Grenze 2 cm): **29 von 44 ohne Ausfall**.
  - **Berührpunkt der Physik** (`wheels[k].hx/hy/hz`) ↔ Welt: höchstens 2 cm überall außer **@ spiral** (2 Strecken, 3 Proben,
    bis 8,4 cm). Dort berührt das Rad in der Physik das **Gelände** (`MAT.GRASS`, Normale (0, 1, 0)) über der Fahrbahnkante; die
    Welt senkt das Gelände neben der Fahrbahn ab (wie das klassik-Grafikfeld `Hr`), nächste Fläche ist die Fahrbahn 3–8 cm
    tiefer. Kein Fehler der Umrechnung, sondern Physik-Gelände ≠ Grafik-Gelände (klassik zeichnet dort ebenso) [abgeleitet aus
    `mat` und Normale der Ausfälle].
  - **gezeichnetes Rad** (F&F-Boden + Federweg wie `node_check.mjs`) ↔ Welt: 28 Proben über 2 cm auf 15 Strecken, höchstens
    8,6 cm (spiral, s. o.), sonst 2,0–5,7 cm @ tube_wall (8, Rad 15–19° gegen die Röhrenwand geneigt), straight (7, 130–135 km/h,
    Einfederung), cliff/cliff2 (6), tr_road (4), jump (2, Landung), tr_loop (2, 11–12° geneigt), loop, wall, tr_corklr (je 1).
    Ursache: F&F setzt das Rad entlang der Karosserie-Hochachse um den Federweg; steht das Auto schräg zur Fläche oder federt
    stark ein, liegt der unterste Radpunkt 2–6 cm neben der Fläche. Mangel der Rad-Darstellung (`src/ff/ffmathe.js`), nicht der
    Welt; nicht behoben (betrifft nicht die Umrechnung) [belegt: Lauf; Ursache abgeleitet aus Neigung und Tempo der Ausfälle].
  - Erster Lauf (v1) prüfte nur gegen Straßen-Shader-Fahrbahn, steile Fahrbahn und Linienrahmen: größte Gruppe „@ tube_wall“
    (44 Proben bis 31 cm) – das Rad fährt dort auf der Röhrenwand, einem Bauwerk (`MAT.WALL`), das die Welt als Statik zeichnet.
    Behoben in der Probe (Statik = alle Kachel-Dreiecke); danach ≤ 2,8 cm.

**Bausteine des Korpus (42 Arten)** – Fahrbahn-Dreiecke im Straßen-Shader (Flächen-ny ≥ 0,5) bzw. als Statik (Beton-Material in
Asphaltfarbe), Summe über alle Strecken, größter Radabstand, Ausfälle [belegt: Lauf korpus.mjs]:

| Baustein | Strecken | Shader | Statik | Rad max | Ausfälle | bekannter Mangel |
|---|---|---|---|---|---|---|
| tr_corklr | 21 | 15 621 | 28 167 | 2,7 cm | 1 | steiler Teil als Statik ohne Randlinien (S1 §5) |
| loop | 28 | 24 720 | 19 440 | 3,5 cm | 1 | Ring als Beton in Asphaltfarbe, Nähte (S1 §5) |
| tr_loop | 14 | 22 572 | 17 496 | 2,7 cm | 2 | wie loop |
| wall | 4 | 24 764 | 17 236 | 2,0 cm | 1 | Steilwand oben als Statik |
| spiral | 15 | 69 056 | 0 | 8,6 cm | 6 | Physik-Rad auf Gelände (s. o.) |
| straight | 28 | 32 560 | 0 | 3,2 cm | 7 | Rad-Darstellung bei Einfederung |
| tube_wall | 6 | 588 | 0 | 2,8 cm | 8 | Röhrenwand = Bauwerk-Statik (Beton), Rad geneigt |
| cliff / cliff2 | 8 / 3 | 954 / 120 | 0 | 5,7 / 2,9 cm | 4 / 2 | Rad-Darstellung |
| tr_road | 16 | 24 000 | 0 | 3,3 cm | 4 | Rad-Darstellung |
| jump | 18 | 132 | 0 | 5,3 cm | 2 | Landung (Einfederung) |
| alle übrigen 30 (bank, bridge, bumps, checkpoint, chicane, crest, halfpipe, rampUp/Down, slope2–4, start, tr_bank, tr_bankC, tr_chicane, tr_corkud, tr_hwy, tr_hwyT, tr_large, tr_pipe, tr_pipeT, tr_sf, tr_sharp, tube, turnL, turnS, waves, zigzag, zigzag2, Deko/Szenerie-Stücke) | – | nur Shader | 0 | ≤ 1,9 cm | 0 | – |

Halfpipe-, Röhren- und Tunnelwände sind keine Fahrbahn-Materialien, sondern Bauwerke und kommen als Statik (Material Beton) ins
Bild; ihre Optik ist in keinem Foto geprüft [ungeprüft].

## 4. Teil 2 – Welt zur Laufzeit tauschen (`ff/proto/S3/s3.js`, Seite `ff/proto/S3/out/index.html`)

Neue Seite, gebaut mit `ff/proto/S3/build.mjs` = S1-Bau mit `--ohne-welt --treiber ff/proto/S3/s3.js` (Patch-Kette B4 + B5 + S1
unverändert 44/44, sieben Inline-Skripte geparst, Shader-Probe ohne `SBWD` byte-gleich) [belegt: Lauf build.mjs]. Die Seite hat
keine `world.json` mehr; die Welt kommt per `postMessage({s3: 'welt', gen, key, welt})` vom Spiel (Zahlenfelder als Transfer) und
geht an `S3.welt(daten)`. `window.S3`/`__s3` sind zugleich `window.S2`/`__s2` (Werkzeuge von S2 laufen weiter).

Vor jeder neuen Welt gibt `aufraeumen()` die alte frei:
- Kacheln: `drop(id)` je Kachel (F&F-eigen: `Cs` löscht VAO und beide Puffer von Statik und Laub samt LOD-Index), auch solche,
  deren Job noch läuft; noch nicht verteilte Welt-Jobs (`sbchunk`, `s1land`) fliegen aus der Warteschlange `JS`.
- Fahrbahn: `Os()` gibt nur `{v, n}` zurück und merkt sich ihre Puffer nicht (Normalen, Gradienten, Index – `Cs` würde sie stehen
  lassen). `fahrbahnBauen()` schreibt beim Bau jedes `createBuffer`/`createVertexArray` mit und löscht genau diese.
- Gelände: `Cs(bw.terrain)`, Teil-Gelände `uS = []`; Statik-/Pflanzenlisten über `lists()` leer; `FFR.world` ohne Verweise.
- Späte Ergebnisse der alten Welt verfallen: Kachel-Nummern sind je Welt neu (`100000·Welt-Nr. + Kachel`; `got()` nimmt nur
  Antworten für eine angeforderte Nummer an, `MS()` verwirft hochgeladene Reste fremder Nummern selbst); Gelände-Teile tragen die
  Welt-Nr. (`s1_jobs.js`: `x = Teil + 100·gen`, ohne `gen` wie bisher) und ein Wrapper um `rx()` verwirft fremde.
- Startlinie `SBWD.sl` je Welt. Bei der ersten Welt zeichnet die Ladeschleife wie in S2 jedes 6. Bild aus der Startkamera
  (Shader übersetzen); bei einem Wechsel zeichnet niemand, bis die neue Welt steht.
- Test-Hebel `?fehler=laden` (vom Spiel: `fffehler=laden`): Übernahme wirft → Phase `fehler` mit `errGen` → Rückfall im Spiel.

## 5. Teil 3 – Anbindung im Spiel (`src/ff/ffmodus.js`, `src/ff/ffweltworker.js`, `src/main.js`, `index.html`)

```
loadTrack (main.js) ─ env = {track, layout, meta …} ─► ffZeichnet() → ffm.zeichnet() → lage(): neues env?
   Schlüssel = meta.key | linienSchluessel(env.track.line); gleich wie der laufende Auftrag → Welt bleibt (z. B. Landschaft neu)
   sonst Auftrag gen+1: laufender Worker-Auftrag → terminate (überholt), Worker neu
     ─► ffweltworker.js: weltAusLayout(layout) ─► {gen, typ: 'fertig', welt, info.schluessel}   (Fortschritt: 'fortschritt')
   Antwort mit alter gen → verworfen; Schlüssel ≠ Fahrlinie der Physik → Rückfall
     ─► iframe.postMessage({s3: 'welt', gen, key, welt}, Transfer) ─► s3.js S3.welt: alte Welt frei, neue laden
   je Bild bild(): bis __s3.gen = gen und phase 'bereit' → Hinweis „Neue Grafik: … %“, niemand zeichnet (return true)
                  danach S3.frame({…, key, gen}) – frame zeichnet nur, wenn key und gen zur geladenen Welt passen
   startRace: wartet wie in S2 auf ffm.bereit() (= Welt der aktuellen Strecke steht) bzw. Rückfall
```
- Rückfall je Strecke (klassik zeichnet diese Strecke selbst, iframe versteckt, Hinweis „Neue Grafik: <Grund> – klassik zeichnet
  diese Strecke“): Fehler im Worker, Worker nicht ladbar, Zeitlimit der Umrechnung (`ffzeit`, Standard 90 s), Schlüssel passt nicht,
  Fehler beim Laden im Zeichner oder Zeitlimit (`ffladezeit` 240 s im Zeichner; im Spiel 90 + 240 + 180 s inkl. Start des
  Zeichners), WebGL-Kontext verloren (alle Strecken). Im Rückfall backt `ctx.klassikZeichnet()` den statischen Schatten, den
  `loadTrack` im ff-Modus ausgelassen hat. Die nächste Strecke versucht es wieder mit F&F.
- Steht genau diese Welt schon im Zeichner (A → B → A, B noch nicht geladen), wird sie ohne neue Umrechnung weiterbenutzt.
- `?ffweg=s2`: der Weg von S2 (Seite `ff/proto/S2/out/index.html` mit `world.json`, nur 4711-2-gp, Kopf-Skript setzt dann wie
  bisher Seed 4711/d 2/Gelände) – bis zur Abnahme.
- Test-Hebel Rückfall: `fffehler=umrechnung` (Worker wirft), `fffehler=laden` (Zeichner wirft beim Übernehmen),
  `fffehler=zeit` (Zeitlimit 1 ms), `fffehler=schluessel` (Schlüsselvergleich scheitert).

| Datei | Eingriff |
|---|---|
| `index.html` (Kopf-Skript) | bei `ff=1` nur noch die Grafik-/Mess-Schalter ergänzen (`q=0`, `autopilot=0`, `startprobe=0`, `vorwaermen=0`, `actionwarm=0`, `vao=0`, `karte=aus`, `lod=0`, `impostor=0`, `nosw=1`); `seed=4711&d=2&g=1&p=1` nur noch mit `ffweg=s2`. Ohne `ff=1` sofort `return` (unverändert). |
| `src/main.js` `boot()` | Kontext für `ffStart` um `klassikZeichnet()` erweitert (statischen Schatten backen beim Rückfall); Kommentar S2/S3. Sonst unverändert gegenüber S2 (`ffZeichnet`, `startRace`-Warten, `drawFrame`-Haken). |
| `src/ff/ffmodus.js` | Aufträge je Strecke, Worker, Übergabe, Fortschritt, Rückfall, S2-Weg als Schalter, Mess-Haken `__ff.job()`, `__ff.laufzeiten`. |
| `src/ff/ffweltworker.js` (neu) | Modul-Worker: `weltAusLayout(layout)` → Welt mit Transferliste. |
