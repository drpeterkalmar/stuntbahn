# Stuntbahn 2, Etappe S3: Jede Strecke im F&F-Bild

Gehört zu `pedidos/sb2_klassik_mit_ff_grafik.md` (Architektur, Regeln, Abnahme). Dieser Text ist der Auftrag der Etappe S3
und der Fahrplan danach.

## Auftrag (Auftraggeber, 06.12.2026, wörtlich)
„Jetzt Stuntbahn: neue Grafik, altes Gameplay“

## Ausgangslage (Stand `61922ac`, Zweig `sb2` = `main` = Live 2.0.0)
- Live startet das Spiel mit eigener Engine (klassik, alle Strecken). Der Menü-Knopf „✨ Neue Grafik“ (`?ff=1`) zeigt den
  F&F-Zeichner, aber nur auf der einen vorgebauten Strecke 4711-2-gp (`ff/proto/S2/out/world.json`). Jede andere Strecke
  zeichnet klassik (Rückfall). Notiz: `ff/notes/S2_fahrbar.md`.
- Der Auftraggeber hat diese Fassung über den Probelink gesehen und freigegeben („Beide perfekt“, mit der
  Schmetterlingswiese). Wie flüssig sie am Handy fährt, ist nicht festgehalten.
- Die Umrechnung klassik-Strecke → F&F-Welt ist in Node schon allgemein: `ff/proto/B2/dump.mjs` (Export, 3 s) und der
  Welt-Teil von `ff/proto/S1/build.mjs` (mit Seitenbau 10 s) liefen am 06.12. ohne Fehler für `--seed 4712 --diff 3 --3d`
  (81 Stücke, 4,4 km, Looping, Korkenzieher, Röhre, Wand), `--sam 7` (Sammlung, TRK-Bausteine) und `--galerie` (alle
  Bausteine): je 71–85 Kacheln, Welt 7,5–7,8 MB als JSON. [belegt: Lauf, nur „rc 0, fehler 0“; kein Bild, keine Radprobe]
- Was fehlt: dieselbe Umrechnung im Browser, zur Laufzeit, für die Strecke, die der Spieler gerade gewählt hat.

## Ziel von S3
Mit `?ff=1` zeichnet der F&F-Zeichner **jede** Strecke des Spiels: Zufallsstrecken aus Code und Schwierigkeit (flach,
Gelände, 3D), Strecke des Tages, Sammlung, .TRK-Import, Demo und Galerie. Ein Streckenwechsel im Menü tauscht die Welt,
ohne die Seite neu zu laden. Gefahren wird wie bisher: Physik, Eingabe, Fahrhilfen, Kamera, HUD, Menüs und Ton sind klassik.

Nicht Teil von S3 (eigene Etappen, siehe unten): Gegner, Geist und Effekte im F&F-Bild, Minikarte, Speicher und Ladezeit
senken, Optik-Mängel der Welt (Looping-Material, Wasser, Belichtung), F&F als Standard, Service-Worker, Version, `main`.

## Teile

### 1. Umrechnung als gemeinsames Modul
- Der Welt-Teil von `ff/proto/S1/build.mjs` (Fahrbahn v7, Gelände absenken und prüfen, Kacheln, Statik, Bäume,
  Startportal, Startkamera) wird ein reines ES-Modul unter `src/ff/` ohne Node- und ohne DOM-Aufrufe. Es läuft in Node und
  in einem Browser-Worker. Ein- und Ausgabe sind Objekte mit Typed Arrays, kein Umweg über JSON und Base64.
- Der Export-Teil von `ff/proto/B2/dump.mjs` (Format: `ff/notes/B2_klassik_streckendaten.md` Abschnitt 4) wird ebenso
  ein Modul, das die Daten der im Spiel geladenen Strecke liefert.
- Es gibt danach EINE Fassung der Umrechnung: `dump.mjs` und `build.mjs` benutzen die Module.
- Beleg der Neutralität: Für 4711-2-gp liefert der neue Weg feldweise dieselbe Welt wie die heutige `world.json`
  (Prüfsumme je Feld; Abweichungen einzeln begründen). Die Node-Probe `ff/proto/S2/node_check.mjs` bleibt 45/45.
- Wo gerechnet wird, entscheidest du (Worker mit den fertigen Streckendaten oder Worker, der die Strecke aus ihrem
  Rezept noch einmal baut). Bedingungen: Es ist genau die Strecke, auf der die Physik fährt (gleiche Variante, gleiche
  Entschärfung durch die Autopilot-Prüfung), und der Hauptthread hängt dabei nie länger als 100 ms am Stück (messen).

### 2. Welt zur Laufzeit tauschen
- Die F&F-Seite bekommt die Welt als Daten (`S2.welt(daten)` oder ein neuer Treiber unter `ff/proto/S3/`), nicht mehr
  als feste Datei. Vor einer neuen Welt wird die alte freigegeben: Fahrbahn, Geländeteile, Kacheln (F&F kennt dafür
  `drop`), Statik- und Pflanzenlisten und alles, was dafür auf der Grafikkarte liegt.
- Beleg: sechs Wechsel zwischen drei Strecken. Zahl der WebGL-Puffer und -Texturen (Zähler um `createBuffer`/
  `deleteBuffer`, `createTexture`/`deleteTexture`) und JS-Speicher nach jedem Wechsel; kein Wachstum von Runde zu Runde.
  Strecke A sieht nach „A → B → A“ aus wie nach einem frischen Laden (gleiche Kamera, Bildvergleich).
- Geht der Tausch im laufenden Zeichner nicht sauber, ist der Rückweg ein neu geladenes iframe mit der neuen Welt. Das
  kostet die Ladezeit des Zeichners bei jedem Wechsel und gehört dann mit Zahl in die Notiz.

### 3. Anbindung im Spiel (`src/ff/ffmodus.js`, `src/main.js` nur hinter `?ff=1`)
- Die Beschränkung auf 4711-2-gp entfällt. `?ff=1` erzwingt keine Strecke mehr; es gilt die Streckenwahl des Spiels.
- Je `loadTrack`: Umrechnung starten, Welt übergeben, dann zeichnet F&F. Bis dahin zeichnet niemand neu, das Menü bleibt
  bedienbar, oben steht ein Hinweis mit Fortschritt. `startRace` wartet wie heute, bis die Welt steht.
- Schnelle Wechsel im Menü (fünf Strecken in drei Sekunden): Nur die letzte wird fertig umgerechnet und geladen,
  überholte Aufträge werden verworfen. Kein Stau, keine Welt der falschen Strecke unter dem Auto (Schlüssel prüfen).
- Fehler oder Zeitlimit bei Umrechnung oder Laden: klassik zeichnet diese Strecke selbst (Rückfall wie heute), mit Hinweis.
  Test-Hebel dafür in der Adresse.
- Bis zur Abnahme bleibt der heutige Weg (S2-Seite mit `world.json`) über einen Schalter erreichbar.
- Ohne `?ff=1` ändert sich nichts. Außerhalb von `src/main.js`, `index.html` und `src/ff/` bleibt der Spielcode
  unverändert: `git diff 61922ac -- src/track src/physics src/game src/ai src/core src/net src/audio` ist leer.

### 4. Prüfungen
- **Korpus in Node** (`ff/proto/S3/`): mindestens 40 Strecken, je eine Zeile Ergebnis. Seeds × Schwierigkeit 1–3 × flach,
  Gelände, 3D; Strecke des Tages für sieben Daten; 15 Strecken der Sammlung gleichmäßig verteilt; Demo; Galerie;
  TRK-Beispiele, soweit eigene im Repo liegen. Je Strecke: Umrechnung ohne Fehler; Räder gegen die F&F-Fahrbahn über die
  ganze Runde wie in `node_check.mjs` (Autopilot, alle 20 m; höchstens 2 cm, an steilen Stücken gegen Statik bzw.
  Linienrahmen); Gelände nirgends über der Fahrbahn; kein Baum auf der Fahrbahn; Dauer, Größe, Dreiecke, Bäume.
  Ausfälle nach „Grund @ Baustein“ gruppieren und die größten Gruppen beheben, den Rest als Mangel führen.
- **Bausteine:** Tabelle aller Bausteinarten des Korpus: über den Straßen-Shader oder als Statik gezeichnet, bekannter
  Mangel, Beleg.
- **Browser am Server** (ohne Grafikkarte, kleinste Einstellung, z. B. `ffscale=0.3&ffq=0&fftrees=0.2`), mit dem echten
  F&F-Zeichner: (a) drei verschiedene Strecken (Gelände, 3D, Sammlung) werden von F&F gezeichnet, je 10 s Autopilot,
  Auto im Foto auf der Fahrbahn, keine Seitenfehler; (b) der Tausch-Beleg aus Teil 2; (c) Rückfall mit dem Test-Hebel;
  (d) ohne `?ff=1` wie bisher (`ff/proto/S2/attrappe_test.py` Teil A).
- **klassik-Tests:** `tests/node/test_roehre_buckel.mjs`, `tests/node/test_n42.mjs` und die Tests unter `tests/node/`,
  die deine Änderungen berühren (einzeln starten, nicht `run_all.mjs` neben anderen Läufen).
- **Fotos mit Grafikkarte** sind in dieser Etappe Zugabe, kein Tor (siehe Rechner). Wenn ein Lauf gelingt: Start, ein
  Stunt-Baustein und eine Übersicht je einer Gelände-, einer 3D- und einer Sammlungs-Strecke.

### 5. Probe
- `ff/PROBE_DATEIEN.txt` nennt die Dateien der gebauten F&F-Seite, die mit in die Probe gehen. Bei einem neuen
  Seitenordner anpassen. `.gitignore` sperrt `ff/proto/**/out/`: Was das Spiel zur Laufzeit lädt, mit `git add -f`
  einchecken (wie `ff/proto/S2/out/index.html`), sonst fehlt es später im veröffentlichten Stand.
- Nach jedem Meilenstein veröffentlichen: `~/.hermes/profiles/fable/werkbank/probe_stuntbahn.sh`. Es nimmt den
  committeten Stand von `sb2`, lässt Notizen, Tests, Werkzeuge und das Original des Spenders weg und meldet die Adresse:
  `https://drpeterkalmar.github.io/spiele-probe/stuntbahn-sb2/?ff=1`.

## Regeln
- Gearbeitet wird im Zweig `sb2` im Arbeitsbaum `~/dev/stuntbahn-sb2`. `main` bleibt unberührt, nichts geht live.
- Nach jedem funktionierenden Schritt committen und pushen (`git pull --rebase origin sb2` davor).
- Das Repo ist öffentlich, auch dieser Zweig: keine absoluten Pfade (`~/` schreiben), keine Rechnernamen, Adressen aus
  privaten Netzen, Zugangsdaten oder Angaben zu Personen in Code, Notizen, Protokollen und Commit-Texten.
- Das Original des Spenders bleibt unverändert in `ff/ref/`; Eingriffe nur als Patch-Kette mit gezählten Ankern.
  Übernommen wird nur der Zeichner. Die Urheberzeile bleibt sichtbar.
- Kennzeichnung in der Notiz wie bisher: **[belegt: Foto …]**, **[belegt: Lauf …]**, **[abgeleitet]**, **[ungeprüft]**.

### Rechner
- **Server** (hier wird gebaut; er trägt andere Dienste und darf nicht ausfallen): immer nur EINE schwere Sache.
  Node mit `nice -n 10 node --max-old-space-size=700 …`, ein Prozess zur selben Zeit. Jeder Browser nur über
  `~/.hermes/profiles/fable/rogwait/browser_lauf.sh <sekunden> <befehl …>` (Sperre, Speicher-Käfig, Zeitlimit; kein
  zusätzliches `flock`). Rückgabe 75 = nicht gestartet (später erneut), 137 = Käfig überschritten (kleiner fahren),
  124 = Zeitlimit. Testserver nur an `127.0.0.1` und am Ende per PID beenden (`trap`); Prozesse nie über Textmuster
  beenden oder zählen.
- **Mac mit Grafikkarte:** nur über `~/.hermes/profiles/fable/werkbank/mac_foto.py <auftrag.json> --aus <ordner>
  --warte 330` (hält die Pausen selbst ein; Adressen nur unter `https://drpeterkalmar.github.io/`). Vorlagen:
  `~/.hermes/profiles/fable/werkbank/auftraege/sb_basis.json` (Spiel mit `?ff=1`) und `sb_ffallein.json` (nur die
  F&F-Seite). Stand 06.12. mittags: Beide Läufe brachen wegen Speicherdruck ab, bevor die Seite bereit war (Browser
  rund 620 MB bei der F&F-Seite allein, 970 MB mit dem Spiel). Höchstens drei Versuche in der ganzen Etappe, nach einem
  Abbruch nicht warten, sondern weiterarbeiten.
- **Laptop mit Grafikkarte (rog):** bleibt aus. `ff/proto/S2/fahrt_rog.sh` nicht starten, `ROG_FREIGABE` nicht setzen.
- Ist ein Rechner nicht erreichbar oder belegt: abschließen und berichten, nicht in Schleifen warten.

### Umfang
- Notiz `ff/notes/S3_jede_strecke.md` von Anfang an mitschreiben (Aufbau wie `S2_fahrbar.md`: Ergebnis in Kürze, Bauform,
  Eingriffe, Prüfungen mit Zahlen, was nicht geht, Bedienung, nächste Schritte).
- Reihenfolge: Teil 1 mit Neutralitäts-Beleg → Korpus → Teil 2 → Teil 3 → Browser-Prüfungen → Probe. Jeder Teil endet mit
  Commit, Push und einem Absatz in der Notiz.
- Bei etwa 190 Werkzeugaufrufen nichts Neues beginnen; dann Notiz, Probe, Bericht.

## Abnahme S3
- Korpus: jede Strecke umgerechnet, Radprobe bestanden oder als Mangel mit Baustein und Zahl geführt.
- Im Browser am Server zeichnet F&F drei verschiedene Strecken, der Tausch hinterlässt keinen wachsenden Speicher,
  der Rückfall greift, ohne `?ff=1` ist nichts anders.
- Die Probe ist veröffentlicht: Im Menü eine beliebige Strecke wählen, sie erscheint im F&F-Bild und ist fahrbar.
- Danach urteilt der Auftraggeber am Handy.

## Fahrplan nach S3 (Reihenfolge kann sich nach dem Handy-Urteil ändern)
- **S4 Mitfahrer und Effekte:** Gegner, Geist und Online-Autos als weitere F&F-Autos, Reifenspuren, Qualm, Funken,
  Nitro-Flammen, Ideallinie, Minikarte.
- **S5 Leichter und schneller:** klassik lädt im F&F-Betrieb keine eigene Grafik (`ff/notes/B3_klassik_laufzeit.md`
  E7/E8), Kacheln nach Abstand, Ladezeit, Bildstufen fürs Handy.
- **S6 Welt und Stimmung:** Looping- und Wand-Material, Wasser, Belichtung der Luftansichten, Wetter und Tageszeit von
  klassik auf die Looks von F&F.
- **S7 Umstieg:** F&F als Standard mit Rückfall auf den klassik-Zeichner, Service-Worker, Version, Freigabe-Kandidat.
  Der veröffentlichte Zweig bekommt dabei nur die Spieldateien (keine Notizen, Tests, Protokolle).
