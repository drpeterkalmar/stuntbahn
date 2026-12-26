# Changelog – Stuntbahn

Kurzfassung je Version; Details in den Abschnitten der `README.md` und in den Berichten (`*_BERICHT.md`).

## 2.4.1 – 26.12.2026 (Start bei Netzaussetzern)
- **„Fehler beim Start: … Load failed“ behoben (Peter, iPhone):** ein kurzer Netzaussetzer bricht den Start nicht mehr ab. Jede Datei wird bis zu
  dreimal nachgefragt, danach lädt das Spiel zweimal selbst neu, erst dann kommt ein Knopf „Neu laden“.
- **Updates laden nur Geändertes:** unveränderte Dateien kommen aus der alten Version, ein unterbrochenes Update macht dort weiter, wo es war.
  Fehlt im Offline-Speicher etwas, wird es nachgeladen, sobald das Menü steht.
- Test: `tests/test_start_netz.py`.

## 2.4.0 – 26.12.2026 (Zuschauer, Banden, Wetter und Nacht in der neuen Grafik)
- **Streckenrand in der neuen Grafik:** Tribünen mit Zuschauern, Fans am Zaun, Werbebanden mit den Stuntbahn-Marken, Reifenstapel, Fahnen,
  Flutlicht, Bremstafeln und Festwiese. Die Plätze bestimmt derselbe Plan wie in der alten Grafik (Abstand zur Strecke bleibt).
- **Wetter und Tageszeit wirken jetzt auch in der neuen Grafik:** klar, Regen oder Schnee, jeweils Tag, Abend oder Nacht. Umschalten ohne
  Neuladen. Nur Optik: Fahrverhalten und Bestzeiten bleiben gleich.
- **Flutlicht:** Masten und Tribünendächer leuchten abends und nachts, tagsüber sind sie aus.
- **Menü am Handy hochkant:** Schwierigkeit und Streckenart stehen untereinander, „Sportlich“ läuft nicht mehr in „Irre“. Landschaft, Wetter und
  Tageszeit haben eine eigene Zeile und passen in ihre Knöpfe.
- **Nur in der alten Grafik** gibt es weiterhin: Landschaften (außer Schnee im Winter), Cockpit, Ideallinie.
- **Handy und Tablet** bekommen einfachere Figuren und Reifenstapel (gleiche Plätze, gleich viele Zuschauer, rund 40 % weniger Dreiecke am Rand).
- Schalter: `ffrand=0` (ohne Streckenrand), `ffrand=leicht|voll`, `ffwetter=0` (immer Sommertag wie bis 2.3).

## 2.3.2 – 23.12.2026 (Einstellungen am Handy)
- **Schaden → „Mit Fahrfolgen“** passt am Handy hochkant in den Knopf (zweizeilig statt über den Rand).
- Tests nachgezogen: Tasten-Prüfung (alte Grafik, Cockpit je Tastengröße frisch gestartet), Bauzeit-Grenze für langsame Rechner.

## 2.3.1 – 22.12.2026 (Versionsnummer im Spiel)
- Im Menü steht jetzt die Version der Stuntbahn, in beiden Grafiken.
- Die Fußzeile der neuen Grafik nennt die Stuntbahn-Version und den Urheber der Grafik. Vorher stand dort „Version 1.151“, die Nummer von
  Fast & Fable.

## 2.3.0 – 22.12.2026 (Effekte in der neuen Grafik)
- **Neu im neuen Bild:** Reifenspuren, Reifenqualm und Staub, Funken, Namensschilder der Gegner und das Feuerwerk der Zielshow.
- **Funken** haben einen Leuchthof und längere Striche, damit sie auch bei Tageslicht zu sehen sind.
- **Feuerwerk** mit satteren Farben und Schweifen; bei sehr vielen Teilen wird gleichmäßig ausgedünnt.
- **Namensschilder** blenden aus, wenn Strecke oder Gelände den Gegner verdeckt oder ein näheres Schild davor liegt.
- **Nur in der alten Grafik** gibt es weiterhin: Wetter, Tageszeit und Landschaften, Zuschauer und Kulissen, Cockpit, Ideallinie.
- Schalter: `fffx=0` (ohne Spuren, Qualm, Funken), `ffschild=0` (ohne Schilder), `fffeuer=0` (ohne Feuerwerk).

## 2.2.0 – 06.12.2026 (die neue Grafik ist Standard)
- **Das Spiel startet in der neuen Grafik** (Fast & Fable zeichnet, die Stuntbahn fährt). „↩ Alte Grafik“ im Menü führt zurück;
  die Wahl bleibt gemerkt, „✨ Neue Grafik“ stellt wieder um. Adresse: `?ff=0` = alte, `?ff=1` = neue Grafik.
- **Von selbst in der alten Grafik** bleiben Geräte ohne WebGL2 mit Float-Zielen, Geräte, auf denen die neue Grafik zweimal
  in 15 Minuten beim Start abbrach, und Starts, bei denen sie nicht zustande kommt (Fehler im Zeichner, Zeitlimit).
- **Offline:** Die Seite des Zeichners liegt im Vorab-Cache; der Service-Worker wird jetzt auch in der neuen Grafik eingerichtet.
- **Nur in der alten Grafik** gibt es weiterhin: Wetter, Tageszeit und Landschaften, Zuschauer und Kulissen, Cockpit, Ideallinie,
  Reifenspuren, Qualm, Funken, Feuerwerk und Namensschilder.

## 2.1.0 – 06.12.2026 (neue Grafik auf jeder Strecke, Gegner und Geist im neuen Bild, Hüpfer überall)
- **✨ Neue Grafik auf jeder Strecke:** Mit dem Menü-Knopf (Adresse `?ff=1`) zeichnet Fast & Fable jetzt Zufallsstrecken,
  die Strecke des Tages, Codes, die Sammlung und .TRK-Dateien. Die Welt zur Strecke rechnet das Spiel beim Laden in einem
  Hintergrund-Thread; bei einem Fehler zeichnet die Stuntbahn selbst. Der Rückweg heißt „↩ Alte Grafik“.
- **Gegner, Online-Autos, Geisterauto und Minikarte im neuen Bild.** Der Kamera-Knopf überspringt dort das Cockpit, der
  Knopf der Ideallinie ist dort ausgeblendet. Es fehlen noch Reifenspuren, Qualm, Funken, Feuerwerk und Namensschilder.
- **🦘 Hüpfer überall:** keine Sperre mehr in Looping, Röhre, Korkenzieher, vor Schanzen, auf schräger Fahrbahn und unter
  Decken. Es bleiben Abklingzeit und Bodenkontakt. Die Leicht-Automatik hüpft weiter nur, wo es sicher ist.
  `?hopfrei=0` = alte Sperren.
- Ohne `?ff=1` ist das Spiel bis auf den Hüpfer und die Texte dazu unverändert gegenüber 2.0.0.

## 2.0.0 – 03.12.2026 (Stuntbahn 2: neue Grafik von Fast & Fable)
- **Das Spiel ist wieder die Stuntbahn mit eigener Engine** (Stand 0.22.0: alle Strecken, Physik, Fahrhilfen, Gegner, Replay,
  Menüs, Ton). Die Fassung 1.0.0 (Fast & Fable mit Stunts auf dem 8-km-Rundkurs) bleibt als Tag `v1.0.0` erhalten.
- **✨ Neue Grafik:** Knopf im Menü (Adresse `?ff=1`). Der Renderer von Fast & Fable (Chris Benjaminsen, compo.tv/w/fast-fable)
  zeichnet das Bild, die Stuntbahn fährt. Vorerst nur auf der „Heulenden Wirbelbahn“ (Code 4711) und ohne Gegner, Geist,
  Partikel und Minikarte; das Laden dauert etwa eine Minute. „↩ Alle Strecken“ führt zurück.
- **Service-Worker:** Dokumente unter `ff/` bekommen nicht mehr die Spielseite (das iframe des Zeichners lädt seine eigene Seite).
- Ohne `?ff=1` ist das Spiel bis auf den Menü-Knopf und den Credits-Absatz unverändert gegenüber 0.22.0.

## 0.22.0 – 29.11.2026 (Spielspaß n2: Ohne-Crash-Stern, schönere Welt)
- **⭐ „Ohne Crash“-Stern:** neues Rundenziel auf allen Strecken – der erste Crash oder Reset nimmt den Stern, die Ergebniskarte zeigt
  ⭐ geschafft / ☆ verpasst und die gesammelten Sterne. `?stern=0` = alt. Bestzeiten bleiben unverändert (eigener Speicher).
- **HUD:** Strafzeile und Stunt-Punkte oben links mit dunkler Unterlage, lesbar vor hellem Himmel. `?hudunter=0` = alt.
- **Grafik (10 Verschönerungen, ressourcenschonend):** Rasen mit Mähstreifen, Windböen über der Wiese, Hänge mit Licht und
  Schatten, Staubsaum am Fahrbahnrand, sonnige Baumkronen, Papier-Konfetti, Funken + Licht-Puls am Checkpoint, Fahrtwind bei
  Nitro, Strahlenkranz bei Sieg/Bestzeit, Staubring nach Landungen. `?deko=0` = Look 0.21.1, `?deko=n28` = früheres `?deko=0`.
  Bildzeit Handy-Profil (CPU ×4) p95 −1 … +5 %, Download +9 KB.
- Mut-Tor (Risiko-Linie) als Versuch hinter `?mut=1`, Standard aus (Messung ohne Nutzen). Bericht
  `BERICHT_spielspass-stuntbahn-n2-umsetzen-grafik.md`.

## 0.21.1 – 28.11.2026 (Spielspaß-Prüfung n1: Neustart aus der Pause, lesbarere Abstände)
- **Pause → „Neustart“ bzw. „Menü“ → „Losfahren“ hing:** das neue Rennen blieb im Countdown eingefroren (die Pause wurde nie
  aufgehoben, kein Pause-Menü zu sehen). Jetzt startet es normal. `?pausefix=0` = alt. Test `tests/test_pause_neustart.py`.
- **Abstandszeilen unter „Platz“** (▲ Vordermann / ▼ Hintermann) am Handy lesbarer: 15 statt 13 px, kräftig, deckend, dunklerer
  Schatten (vorher vor hellem Himmel kaum zu sehen). `?hudkontrast=0` = alt.
- Neue Spielspaß-Prüfung (Spieler-Skripte `tests/spass/`), Bericht `BERICHT_spielspass-stuntbahn-n1.md`.

## 0.21.0 – 20.11.2026 (Look nach „Uno com escada“, TV-Kamera, n47)
- **Neuer Look** nach Vorbild [viktorkav/uno-com-escada](https://github.com/viktorkav/uno-com-escada) (Peter 18.11.): Clubkurs an
  einem Nachmittag – harte Sonne, Himmel mit Cumulus aus Code, dichter Mischwald am Rand, matter Asphalt mit Gummi-Abrieb,
  gedämpfte Curbs, doppelte Leitplanken, Reifenwände, beiges Kiesbett, neutrales Grading ohne Vignette. Nur Optik, Bestzeiten
  bleiben gültig. Eigener Code nach den Vorbild-Screenshots (kein Code übernommen). `?look=alt` = 0.20.0, alter `?look=alt` → `?look=n22`.
- **📺 TV-Kamera** im Kamera-Wechsel und im Replay.
- Bildrate im Handy-Profil unverändert (±3 %), +1 Draw-Call. Bericht `N47_BERICHT.md`.

## 0.20.0 – 06.11.2026 (Gegner geben Gas, Rempler ohne Strafe, sichtbarer Arcade-Drift, n45)
- **Wartende Gegner geben Gas, wenn du aufholst** (Peter 04.11.): ein Gegner (bzw. eine ganze Gegner-Kolonne), der per Gummiband
  auf dich wartet, zieht rechtzeitig und zügig (0,3 s) wieder auf dein Tempo an. `?aufhol=alt` = wie 0.19.3.
- **Ein bisschen Kontakt darf sein:** Auto-Auto-Crash erst bei etwa doppeltem Stoß-Tempo (Mittel 30 statt 16 m/s, Original 19 statt
  9,5 m/s), für dich, die Gegner und Online gleich. Strafen aus Auto-Kontakten in 288 Mess-Rennen 476 → 92 (−81 %). `?rempel=alt`.
- **Arcade-Drift auf Mittel und Original:** in jeder zügigen Kurve steht dein Auto sichtbar quer (typisch 15–30°, eng+schnell bis 40°),
  lenkt aber genau wie ohne Drift (nur Darstellung: Linie, Kollision, Rundenzeit unverändert – Bestzeiten bleiben gültig). Mit
  Gummispuren, Qualm, Quietschen, gegengelenkten Vorderrädern und Drift-Kamera; nie in Looping/Röhre/Schanze/Luft/Steilkurve.
  Das lockere Heck aus 0.18.0 ist auf Mittel/Original still. Gegner bekommen dieselbe Darstellung. `?drift=n43` = 0.19.3,
  `?drift=alt` = 0.17.0, `?arcadedrift=0…2` = Stärke. Bericht `N45_BERICHT.md`.

## 0.19.3 – 04.11.2026 (Start hängt nicht mehr bei „Strecke bauen“, n44)
- **Fix** (Peter 02.11.: „stuntbahn hängt bei ‚Strecke bauen‘“, beim Öffnen): Die Landschafts-Pakete (Wüste, Alpen, Küste …)
  liegen nicht im Offline-Speicher und sind nach jedem Update weg. Kam ein Paket aus dem Netz nicht an (Netz da, aber es kommt
  nichts), wartete der Start ewig – am 02.11. hatte die Tagesstrecke als erste seit Tagen die Wüste, am selben Nachmittag kam
  0.19.2. Jetzt: nach 10 s Ersatz-Landschaft „Land“ (liegt immer im Offline-Speicher), das Paket lädt weiter und ist beim
  nächsten Laden da. Im Normalfall alles wie bisher (Landschaft, Strecke, Zeiten unverändert).
- Robuster: Scheitert der Streckenbau beim Start, kommt die flache Strecke des Tages (bzw. die Teststrecke) mit Hinweis; bei
  „🎲 Neue Strecke“ bleibt die bisherige Strecke. Der Ladebalken bleibt nie stehen. Wartet der Bau auf die Landschaft, steht
  „Landschaft laden …“ da.
- `?ladelimit=<ms>` (0 = ohne Limit wie bis 0.19.2), Test-Haken `?ladefehler=N`. Test `tests/test_n44_strecke_bauen.py`
  (0.19.2: 3 von 6 Fällen hängen, jetzt 6/6 grün). Bericht `NACHT44_BERICHT.md`.

## 0.19.2 – 02.11.2026 (Neue Strecke nach dem Replay)
- **Fix** (Peter 02.11.: „Zufallsstrecke startet in der Wiese weit neben der Strecke, Auto und Strecke teils schwarz“): Nach
  📼 Replay → ✕ → „🎲 Neue Strecke“ blieb das Spiel im Replay-Modus und zeichnete das Auto aus der Aufzeichnung der alten
  Strecke in die neue Landschaft (gemessen 252 m neben dem Start, im Gelände versunken). Jetzt geht es sauber ins Menü, das
  Auto steht am neuen Start. Test `tests/test_neue_strecke_nach_replay.py` (alter Stand rot, neuer grün).

## 0.19.1 – 01.11.2026 (Brems-Warnton aus)
- Der Warnton beim Hinweis „Bremsen!“ ist aus (Peter 01.11.); der Text-Hinweis bleibt. `?bremston=1` = Ton wie bisher.

## 0.19.0 – 01.11.2026 (Werbebanden 3)
- Banden-Werbung (Peter 01.11.): „RADIO KONRAD“ statt „RAPID TV“ (auch am Zeppelin), „1ST SERVE“ statt „DONAU VERSICHERT“. Lange Namen werden auf die Tafelbreite eingepasst.

## 0.18.0 – 01.11.2026 (Alle Autos driften mehr, n43 Etappe 2)
- **Gegner driften** (Peter 01.11.: „alle autos driften mehr“): Locker wild (49 % der Kurvenzeit quer), Ebenbürtig oft (46 %),
  Profi kontrolliert in engen Kurven (30 %) – mit Gummispuren und Reifenqualm, nie in Looping/Röhre/Korkenzieher/Schanze/
  Steilkurve. Zeiten der Stufen wie in 0.17.0 (Mittel: Locker +20 %, Ebenbürtig +8 %, Profi −0,3 %). `?gegnerdrift=0` = aus.
- **Leicht-Autopilot „Brachial“** driftet mehr: 52 % statt 28 % der Kurvenzeit quer, 10,6 statt 6,4 Drifts je Runde, Schanzen
  100 %. `?brachial=alt`.
- **Eigenes Auto: lockereres Heck** auf allen Stufen (Einlenk-Ruck, Gas weg oder Bremse antippen in der Kurve, Vollgas), Mittel
  mit Drift-Hilfe (kurz kontrolliert quer, sicher eingefangen), Original ehrlich. Gespeicherte Bestzeiten bleiben gültig
  (sauberes Fahren ±0,3 %). `?drift=alt` = Physik 0.17.0, `?heck=2` = stärker (zum Ausprobieren, wertet nicht).
- Bericht `N43_BERICHT.md`, Tests `tests/node/test_n43.mjs`, `tests/n43_shots.py`.

## 0.17.2 – 01.11.2026 (Werbebanden 2)
- Banden-Werbung (Peter 01.11.): „ZEHENSTROM“ statt „ALPENSTROM“, „LIPPEN-ÖL“ statt „TURBO-ÖL“, „FINGERMILCH“ statt „WIESENMILCH“. Nur Texte.

## 0.17.1 – 01.11.2026 (Werbebanden)
- Banden-Werbung (Peter 01.11.): „TOPPER REIFEN“ statt „KALMAR REIFEN“, Getränkehersteller heißt jetzt „McFOLZ“ (vorher „BLITZ COLA“). Nur Texte, sonst nichts geändert.

## 0.17.0 – 01.11.2026 (Gegner fahren besser, n43 Etappe 1)
- **Alle drei Gegner-Stufen fahren besser** (Peter 01.11.: „alle drei gegnerstufen fahren besser“): schneller in Kurven
  (eigenes Kurven-Profil je Stärke mit der Reifenhaftung deiner Fahrhilfe), seltener verbremst oder verpatzt, kürzere
  Reaktion, in Kurven auf der Ideallinie, Ebenbürtig/Profi überholen mutiger. 60 Sammlungs-Strecken, Mittel: Locker +19 %
  (vorher +36 %), Ebenbürtig +7 % (+16 %), Profi −1 % (+3 %) zur Autopilot-Zeit; Reihenfolge auf 60/60, 0 Crashs, 0 Stöße
  in Stunts. Stunts fahren sie weiter mit genau dem Prüffahrt-Tempo.
- „Gegner bleiben in der Nähe“ nachgestimmt: Gegner vorn bremsen früher – ein sehr langsamer Spieler liegt im Ziel höchstens
  ~12 s hinter dem Sieger (vorher 14,5 s).
- Alt: `?gegnerstaerke=alt` (Werte bis 0.16.0, bitgleich). Bericht `N43_BERICHT.md`, Test `tests/node/test_n43.mjs`.

## 0.16.0 – 27.10.2026 (Pflicht-Hindernisse, n42 Etappe 2)
- **Zufallsstrecken haben jetzt immer alle vorgesehenen Hindernisse** (Peter 26.10.: „Zufallsstrecken vergessen
  Hindernisse“): Generator-Version 3, Code-Zusatz **„p“** (4711-2-gp, -3dp, -p). Pflicht-Liste erfüllt in 98–100 % je
  Modus/Stufe statt 0–76 % (Ersatz gezählt: 3D „Irre“ Korkenzieher → Wendel in 49 %).
- **Neu aus dem Original**: Röhre, Autobahn, Lücken-Sprung, öfter Korkenzieher. Alle geprüften Strecken lösbar ohne Entschärfen.
- Alte Codes und Bestzeiten unverändert (249/249 bitgleich); `?pflicht=0` = Version 2. Kein Darstellungs-Fehler gefunden.
  Bericht `N42_BERICHT.md` (Etappe 2), Werkzeuge `tools/pflicht_mess.mjs`, `tools/darstellung_mess.mjs`.

## 0.15.0 – 27.10.2026 (Ruckeln + Start, n42 Etappe 1)
- **Kein Ruckeln mehr, wenn die Grafik-Automatik nachregelt** (Peter 26.10.: „ruckeln zeitweise und starten langsam“): Auto-
  Schatten aus übersetzte bisher alle Shader neu (bis 1,7 s Standbild, Mac mit CPU ×4) – jetzt 0 Hänger über 50 ms.
- **Kein Ruck** beim Losfahren, beim ersten Action-Moment, bei Kulissen, die erst im Rennen ins Bild kommen, beim Feuerwerk
  und am Ende der Zielshow: Shader-Varianten und Erst-Zeichnung werden vorab erledigt, der Highlight-Film entsteht in Häppchen.
  Rennen 3 min (CPU ×4): Bilder > 50 ms 7 → 3, längster Hänger 275 → 70 ms. Optik pixelgleich.
- **Schnellerer Start**: Autopilot-Prüfung nebenher im Worker, Offline-Speicher lädt beim ersten Besuch nicht mehr alles doppelt,
  Module parallel. Fast 4G + CPU ×4: erster Besuch 17,5 → 14,4 s bis zum Menü, neue Strecke des Tages 7,05 → 6,25 s.
- A/B: `?glatt=0` (alles wie 0.14), einzeln `?schattenfix=0`, `?vorwaermen=0`, `?pruefung=alt`, `?swfrueh=1`, `?filmhaeppchen=0`,
  `?einseitig=0`, `?programmfest=0`, `?tonfrueh=1`. Bericht `N42_BERICHT.md`, Mess-Skripte `tests/n42_mess.py`, `tests/n42_bild.py`.

## 0.14.0 – 26.10.2026 (Zieljubel-Stunt)
- **Neu: Stunt nach der Ziellinie** (Peter 20.10.: „automatischer Nitro und Sprung und Schraube oder Front-/Backflip im
  Ziel“): Nitro mit Flammen → Sprung → Schraube, Frontflip oder Backflip → saubere Landung → ausrollen, dann Zielbogen.
  Nur Show – Zeit, Bestzeit, Geist und Online-Wertung unverändert. Im Replay und Highlight-Film zu sehen („🏁 Ziel · Backflip“).
- Nur mit Platz hinter dem Ziel, sonst wie bisher. Option „Zieljubel: Stunt/Dreher/Aus“ jetzt **Standard Stunt**, `?zieljubel=`.
- Cockpit/Stoßstange zeigen den Stunt im Verfolger; weiche Landung (G-Messer im Film ≤ 3 G statt einer 10-G-Spitze).

## 0.13.0 – 26.10.2026 (Tier-Zuschauer)
- **Neu: herzige Tier-Zuschauer** (Peter 20.10.: „niedlichere Zuschauer (herzige Tiere)“): Bärchen, Häschen, Füchse, Pinguine,
  Kätzchen und Kühe statt Menschen – am Rand, auf den Tribünen, in der Ferne und als Ohren in der Fan-Cam. Sie jubeln mit
  hochgerissenen Pfoten. Option „Zuschauer: Tiere/Menschen“ (Standard Tiere), `?zuschauer=mensch`.
- Vorbereitet (noch nicht Standard): Option „Zieljubel: Stunt/Dreher/Aus“ – Stunt nach der Ziellinie (Nitro, Sprung, Schraube
  oder Front-/Backflip), `?zieljubel=stunt`. Standard bleibt der bisherige Dreher.
- Bericht `N40_BERICHT.md`, Tests `test_tiere.mjs`, `test_zielstunt.mjs`.

## 0.12.4 – 25.10.2026 (Reset-Knopf)
- **Neu: ↺ Reset-Knopf** (Peter 22.10.: „Bitte 1 Klick Reset auf die Strecke (statt Zurückspulen)“): ersetzt ⏪ im HUD, auf
  allen Stufen. Ein Tipp setzt das Auto wie der Crash-Reset zurück auf die Fahrbahn (mittig, in Fahrtrichtung, mit Schwung;
  vor einem Stunt mit dessen Anlauftempo) – +5 s wie ein Crash, nie eine Abkürzung, Doppeltipp-Schutz 1 s.
- Tasten `T`/`Backspace`, Gamepad Y = Reset; Zurückspulen weiter mit `R`, Gamepad Steuerkreuz ◀ und im Pause-Menü.
- Mit KI-Gegnern und online: kurze Geist-Phase nach dem Reset (kein Einschlag), Strafe zählt in der Zieltabelle.
- Hilfe/Steuerungsseite angepasst; Bericht `RESET_KNOPF_BERICHT.md`, Test `tests/test_reset_knopf.py`.

## 0.12.3 – 25.10.2026 (Lack wie früher)
- **Autos wieder fotorealistisch** (Peter 22.10.: „Autos sehen derzeit aus wie Comiczeichnungen“): Die dynamische
  Lack-Spiegelung aus n30 (nur Grafik „Kino“) legte rosa-weiße Glanzflächen und helle Kanten über den Lack. Jetzt Peters
  Variante D: Spiegelung standardmäßig aus, großes Umgebungs-HDR (1024×512, Float) wieder Standard – Bild wie am 07.10.
  Kino 14–19 % flüssiger (p95, Handy-Profil, 3 Gegner), Standard gleich. Alt per `?reflex=1` / `?reflex=standard` / `?hdr=512`.
- Mess-Gate schließt seine Browser jetzt sicher (blieben vorher nach jeder Messung offen).
- Bericht `LACK_BERICHT.md`, Vergleich `tests/lack_vergleich.py`, Collagen `tests/shots/lack/`.

## 0.12.2 – 20.10.2026 (Looping-Kamera)
- **Verfolger im Looping höher** (Peter: „kamera in looping zu niedrig, clippt durch boden“): Neigt sich das Auto steiler als
  ~32° (Looping, Korkenzieher, Röhre, Steilwand), steigt die Verfolger- bzw. Hubschrauberkamera weich um 1,2 m (voll ab
  senkrecht), danach sinkt sie sanft zurück. Bisher blieb sie 1,75 m über dem Auto, und 5 m dahinter liegt die Bahn im Looping
  schon über der Tangente → die Kamera tauchte in die Fahrbahn. Regler `?camloop=0` (alt) bis `?camloop=4` (Meter).

## 0.12.1 – 20.10.2026 (Scheinwerfer)
- **Scheinwerfer in Lampenhöhe** (Peter: „Scheinwerferlichter sind zu hoch“): Die zwei Leuchtpunkte vorn saßen 1,14 m über
  dem Boden – auf Höhe der Windschutzscheibe, ~0,5 m über der Haube (sichtbar in Action-Momenten/Replays von vorn). Jetzt
  0,48 m, vorn an der Nase innerhalb der Karosserie; Lichtquelle mit abgesenkt, der Lichtfleck trifft die Fahrbahn wie
  bisher ~17 m vor dem Auto. Test `tests/test_scheinwerfer.py`.

## 0.12.0 – 20.10.2026 (n36 Action-Momente)
- **Neu: 🎬 Action-Momente live im Rennen** – Bullet-Time am Scheitel großer Sprünge und beim Crash (Zeit fast eingefroren,
  Kamera im Halbkreis ums Auto, ruckartig zurück), Speed-Ramp + Zoom-Punch im Looping/Korkenzieher kopfüber, beim knappen
  Überholen, nach Takedowns, bei der Landung nach dem weitesten Sprung, nach Stunt-Ketten und beim Foto-Finish.
- Optionen/Pause: **Aus / Selten (Standard) / Oft**, **⚡ Blitze reduzieren**; Link `?action=0|1|2`.
- Fair: Physik nur langsamer, Rennzeit gleich, Eingaben (auch kurze Tipps) gelten weiter; nie vor Kurven/Bremsstellen.
- Online: nur Bild-Effekte (Physik in Echtzeit); Bullet-Time als Standbild mit Kreisfahrt im Highlight-Film.
- Effekte im Kino-Look (Sättigung, Vignette, Farbsäume, Radial-Unschärfe), Kino-Balken; Grafik „Einfach“ per CSS.
  Shader beim Laden vorübersetzt (kein Ruckler beim ersten Moment).
- Tests: `tests/node/test_action.mjs`, `tests/test_action_ui.py`, `tests/action_shots.py`, `tools/action_mess.mjs`,
  `tests/perf_szenen_action.json`. Bericht: `N36_ACTION_BERICHT.md`.

## 0.11.0 – 19.10.2026 (n35 Online)
- 👥 Online-Mehrspieler für 2–4 (ohne Server, Trystero/WebRTC), Lobby mit QR/Link, Kurzrufe, Aufgeben, Revanche
  (`ONLINE_BERICHT.md`, `NETZ.md`).

## 0.10.x – 18.10.2026 (n34 KI-Gegner + Schaden)
- 🏁 KI-Gegner (Aus/1/3/5, Stärken, Gummiband), Schadensmodell (Aus/Nur Optik/Mit Fahrfolgen) (`GEGNER_BERICHT.md`).

## 0.9.0 – 18.10.2026 (n39)
- 🗺️ 3D-Minikarte im Rennen (`N39_MINIKARTE_BERICHT.md`).

## 0.8.0 – 18.10.2026 (n38)
- 🔥 Stunts laden Nitro nach, ruhige Hand, Bauwerke, Landeschub, Zwischenzeiten, Drift-Turbo zum Testen (`N38_VORLAGEN_BERICHT.md`).

## 0.7.0 – 18.10.2026 (n37)
- 🤸 Arcade-Stunt-Fahrgefühl: Saltos, Schrauben, Wände schrammen (`N37_ARCADE_BERICHT.md`).

## Davor
- Siehe README-Abschnitte n17–n33 (Kino-Look, Kino-Replay, 3D-/Gelände-Strecken, Sammlung, Zielshow, Wetter/Nacht, Hindernisse …).
