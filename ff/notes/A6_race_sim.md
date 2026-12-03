# A6 – Renntest ohne Browser: Stunt-Physik mit KI-Gegnern (`tests/node_race.cjs`)

Stand 01.12.2026, geprüft gegen `src/stunt_ws.js` (sha1 066b31b6…) und `src/patches.mjs` (77dd638e…, 24 Patches).
Zeilenangaben: `main.js` = lesbare Kopie `/home/hermes/dev/fastfable-ref/main.js` (gleiches Minifikat wie `ref/main.min.js`),
`stunt_ws.js` und `patches.mjs` = aktueller Stand in `src/`.

**Ergebnis heute: 30 FEHLER aus 9 Ursachen (B1–B9).** Mit den Korrekturen K1–K9 (Diff unten) meldet derselbe Test
`alles ok`. Geprüft wurde das an einer Kopie des Repos, in die beide Diffs eingespielt waren (33 Patches, 100,6 s).

## Aufruf und Aufbau

```
node --max-old-space-size=900 tests/node_race.cjs [--verbose] [--json datei.json]
```

* Ende: `alles ok` mit Exit 0, sonst die Liste `FEHLER [Ex] …` mit Exit 1. Laufzeit 82–106 s bei Last 6–9 auf 4 Kernen.
* Der Bau läuft bei jedem Aufruf frisch, wie in `build.mjs` (das Skript selbst wird nicht ausgeführt):
  * **ff:** `ref/main.min.js` plus alle Patches aus `src/patches.mjs` (find/count bzw. from/to). Gibt es `src/stunt_main.js`, wird es an `/*@MAINADD@*/` eingesetzt.
  * **ff, ws-Teil:** `ref/ws.min.js + '\n;' + src/stunt_ws.js`.
  * **orig:** die Originaldateien ohne Änderung.
  * Patchfehler erscheinen als `E0`.
* Vier Kindprozesse: ff/A, orig/A, ff/B, orig/B. ws und main laufen per `vm.runInThisContext` im globalen Namensraum, mit DOM-Stubs wie in `A4_nodesim.js`. Die Physik läuft direkt über `Tp(Ep)` mit 1/120 s.
  * **A:** Rennen.
  * **B:** Pulk, `bp`-Einzeltest, Sonderfälle, Verkehr, EXPLORE, Spieler von Hand, Determinismus.
* Die Messung greift nicht in die Physik ein:
  * Die 3D-Lage im Looping und Korkenzieher kommt aus einer **getrennten vm** (ws + stunt_ws).
  * `bp` und `zv` sind nur lesend umhüllt.
* `NODE_RACE_MOD=datei.cjs` spielt Versuchs-Korrekturen ein, ohne `src/` anzufassen. Die Ausgabe trägt dann den Hinweis „VERSUCHSBAU“.
* **In Node nicht prüfbar:** Bild (WebGL), Kamera im Bild, Ton, HUD/DOM. Geprüft werden nur die Eingangsgrößen:
  * `FF3cars`-Posen, Kollision, Physik.
  * Die Sichtbarkeitsprüfung `Kv`/`Vv` (main.js Z. 11342) hängt an der Kamera. Sie ist hier nicht realistisch, siehe K5c.
  * Die Spielerpose `FF3n` und der Bestzeit-Geist (A16) wurden nicht im Bild geprüft.

## Antworten auf die fünf Fragen

### 1. Rennen R, 6 Autos, 2 Runden, Spieler per Autopilot

* Keine Ausnahme, kein NaN in s/lat/v/ay; alle 6 Autos kommen ins Ziel.
* Im Rennen keine hängenden oder rückwärts fahrenden Autos, keines verlässt die Strecke.

Rundenzeiten in s, orig / ff:

| Auto | Runde 1 | Runde 2 | Ziel ff | mit K1–K9: R1 / R2 |
|---|---|---|---|---|
| 0 VEGA | 193,39 / 197,78 (+4,4) | 193,55 / 196,08 (+2,5) | 393,9 | +1,9 / +1,9 |
| 1 OKORO | 198,16 / 201,34 (+3,2) | 196,15 / 199,15 (+3,0) | 400,5 | +3,6 / +1,5 |
| 2 HALE | 202,18 / 204,60 (+2,4) | 196,96 / 202,41 (+5,4) | 407,0 | +0,5 / +2,9 |
| 3 MORI | 205,28 / 207,30 (+2,0) | 201,08 / 204,87 (+3,8) | 412,2 | +0,4 / +1,5 |
| 4 SAND | 208,71 / 212,30 (+3,6) | 203,87 / 207,36 (+3,5) | 419,6 | +1,8 / +1,4 |
| 5 YOU (Autopilot) | 226,71 / 228,54 (+1,8) | 223,27 / 225,09 (+1,8) | 453,6 | +1,8 / +1,8 |

**Erwartet sind etwa +1,5 s pro Runde.** Grund ist die längere Bahn:
* Looping 101 m Bahn auf 44 m s, Zeit in der Zone 2,43 s statt 1,02 s.
* Korkenzieher etwa +8 m.

**Die Gegner verlieren bis zu 4 s mehr**, vor allem durch B1 (Tempoverlust im Flug) und B2 (Randkontakt nach dem Sprung).

### 2. Stunt-Durchfahrten im Rennen (alle Autos, beide Runden; ff, in Klammern orig)

| Stunt | n | v ein | v min | Zeit Zone s | max\|lat\| | Hügel: Flug s / Gipfel m / Landestoß `ali` / Δv Flug / zv-Abzug / Randkontakt |
|---|---|---|---|---|---|---|
| hill@606 | 17 | 34,3–39,8 | 34,3–39,8 | 1,10 (1,09) | 3,84 (3,41) | 1,01–1,12 / 3,37 / 0,64 / −1,3…+5,7 / 0,0 / −3,2 |
| hill@2950 | 12 | 38,3–46,7 | **25,2**–46,7 | 1,07 (1,01) | 3,52 (4,78) | 1,12–1,28 / 4,04 / 0,71 / **−20,5**…0 / **−18,1** / **−15,0** |
| hill@5282 | 12 | 37,3–48,6 | **20,9**–44,3 | 1,02 (0,98) | 3,19 (2,66) | 1,11–1,34 / 4,28 / 0,73 / **−29,3**…+0,2 / **−24,0** / −5,9 |
| loop@5460 | 12 | 35,0–48,4 | 35,0–46,5 | 2,43 (1,02) | 1,81 (2,90) | Überhang max 0,04 m, Bahntempo/v 0,99–1,01, `c.ay` im Rahmen 0,00 |
| cork@5650 | 12 | 38,3–50,7 | 38,3–46,7 | 2,16 (1,79) | 2,03 (3,55) | Überhang max 0,02 m, Bahntempo/v 1,00 |

Im Rahmen wird die Streckung durch FFw korrekt geteilt (`FFw`, W1): Bahntempo/v liegt bei 1,00.

Mindesttempo, Spieler von Hand ohne Gas:
* Looping-Einfahrt mit 12 m/s, dann im Rahmen ≥ 12,5 m/s.
* Korkenzieher mit 10 m/s, dann ≥ 12,1 m/s.
* Annäherung an 14 m/s mit Rate 4/s.

### 3. Pulk: 6 Autos, 8 m Abstand, 35 m/s (ff, in Klammern orig)

| Test | Kontakte | Phantom | zurückgeschoben (s) | v min | Reihenfolge | ineinander | Überhang |
|---|---|---|---|---|---|---|---|
| a) Looping, Spitze 150 m davor (= auf Hügel 5282) | 92 (0) | **65** | −3,4 m | 23,3 (30,3) | 012345, 2 Wechsel (2) | – | 0,09 |
| a2) Looping zweireihig, lat ±1,3 | 334 (10) | **320** | −5,3 m | 24,2 (27,5) | 012345, 0 (2) | – | 0,06 |
| b) Korkenzieher, Spitze 90 m davor | 0 (0) | 0 | 0 | 35,0 (35,0) | unverändert | – | 0,03 |
| c) Hügel 5282, Spitze 150 m davor | 5 (11) | 0 | 0 | 23,3 (27,4) | unverändert | – | – |
| d) Kontrolle Gerade s≈2700 | 0 (0) | 0 | 0 | 35,0 (35,0) | unverändert | – | – |

* **Kontakte:** a hat 77 der 92 Kontakte im Looping, a2 hat 333.
* **Tempo:** Im Looping selbst bricht das Tempo nicht ein, v min im Rahmen entspricht v ein. Die 23–25 m/s in a, a2 und c stammen aus dem Flug über Hügel 5282 (B1).
* **Rempler:** Die Phantomkontakte schieben Autos um bis zu 5,3 m s zurück, das sind bis zu ~20 m Bahn. Dazu kommen bis zu 2 m Querversatz.
* Reihenfolgewechsel und „ineinander“ (> 0,3 s) traten im Pulk nicht auf.

**Zur Vermutung: Sie stimmt.**
* Der `bp`-Einzeltest setzt zwei Autos im Looping 8 m Bahn auseinander, das sind nur 1,8 m s. Dann melden 52 von 84 Lagen einen Kontakt. Im Korkenzieher (k ≤ 1,3) sind es 0 von 164.
* **Der Höhentest trennt die Autos nicht.** `c.ay` wird im 3D-Rahmen nicht gesetzt, Messwert 0,00. Die Lagen aus `at()` sind die der flachen Strecke. Einzelheiten unter B3.

### 4. Verkehr (traf:1) und EXPLORE

* **Verkehr fährt in Looping und Korkenzieher:**
  * 6 Fahrzeuge je Szenario.
  * Ragt 0,37 m über die Deckkante.
  * Ist auf der Bahn bis zu 4,3-mal schneller, als sein v angibt.
  * Erzeugt 462 bzw. 543 Phantomkontakte.
  * Kontakte gesamt 1120 (orig 272) bzw. rückwärts 946 (orig 609).
  * Siehe B3 und B7.
* **EXPLORE** (type X, Verkehr an, Abkürzungen offen): Runde geschafft in 220,3 s (orig 218,4 s), alle 5 Stunts durchfahren, 0 Kontakte, kein NaN.

### 5. Determinismus

* Zwei gleiche Läufe liefern identische Endzustände, sowohl bei ff als auch bei orig. Geprüft wurden 6 Autos plus Verkehr über 30 s, dazwischen alle anderen Szenarien.
* `Math.random` wird während der Simulation 0-mal aufgerufen.

---

## Befunde: Ursache und Korrektur

### B1 – Tempoverlust im Flug [E8]

**Messung**
* Rennen: 13 von 41 Sprüngen verlieren bei Vollgas ohne Bremse mehr als 3 m/s in der Luft. Schlimmster Fall: Auto 4 auf hill@5282, 49,7 → 21,7 m/s.
* Pulk c: bis −22,7 m/s.
* Spieler von Hand: 37,8 → 21,4 m/s (Hügel 5282) und 37,3 → 25,7 m/s (Hügel 2950).
* hill@606 liegt auf einer Geraden und zeigt 0,0.

**Ursache**
1. A20 (`patches.mjs` Z. 6) setzt im Flug den Grip auf 0,05.
2. Dadurch wird die Grip-Grenze `B = u*zl/N` (main.js Z. 10776) winzig.
3. Der Untersteuer-Faktor `D = |V|/B − 1` (Z. 10799) explodiert, sobald die Strecke krümmt, denn `V = I` ist der Kurvenanteil (Z. 10775).
4. Der Abzug `m -= 7*D*r` (Z. 10801) bremst dann.

Hügel 2950 liegt in einer Kurve mit R = 382 m, Hügel 5282 mit R ≈ 290 m, Hügel 606 auf einer Geraden. Ohne Reifenkontakt darf es keinen Reifen-Schrubbverlust geben.

**Korrektur K1a/K1b:** `D>0&&!t.aj&&(m-=7*D*r)` und `t.skid=m>10&&!t.aj?…`.

**Ergebnis:** Der zv-Abzug sinkt auf höchstens −1,1 m/s. Spieler von Hand: 37,8 → 37,2 m/s.

### B2 – Seitendrift im Flug endet am Fahrbahnrand [E18]

**Messung**
* Im Rennen enden 4 Sprünge in der Luft am Rand.
* Der Tempoabzug in zv am Rand beträgt bis zu −15 m/s (Auto 1, hill@2950).

**Ursache**
* Im Flug folgt das Auto der Kurve nicht. `x += (F − I)*r` (Z. 10858) dreht das Auto relativ zur Strecke, und mit Grip ×0,05 kann es nicht gegenlenken.
* Physikalisch ist das richtig: Bei 45 m/s und 1,2 s Flug ergibt sich in R = 382 m eine Drift von L²/2R ≈ 4 m. Die halbe Fahrbahnbreite ist 4,1 m.
* Danach greifen `wall` (Z. 10551–10578, bis −30 %) und die Randabzüge in zv.

**Korrektur**
* **K8 (Arcade):** Im Flug den Kurventerm `I` weglassen. Das Auto nimmt die Kurve mit, verifiziert.
* **Alternative:** Hügel 2950 und 5282 auf Geraden verlegen.
* **Ergebnis mit K8:** Randkontakt höchstens −1,4 m/s.

### B3 – Phantom-Kollisionen im Looping [E9]: Kollision rechnet in s/lat

**Messung**
* `bp`-Einzeltest: 52 von 84 Lagen melden Kontakt.
* Pulk a: 65 Phantome, Pulk a2: 320.
* Verkehr: 462 bzw. 543. orig: 0.

Beispiel Pulk a:
* logischer Abstand −4,6 m, echter −11,9 m
* Höhenunterschied 3,4 m
* k = 4,3

**Ursache** in `bp` (main.js Z. 11578):
1. `o = e*Bh(s_r, s_t)` (Z. 11580) ist der Längsabstand in s. Im Looping ist 1 m s bis zu 4,5 m Bahn (`FF3().k`, stunt_ws.js Z. 121).
2. Der Feinzweig (Z. 11611–11619) rechnet o und f aus `at()` neu, also aus der Lage der *flachen* Strecke P(s). Der Looping ist dort unbekannt.
3. Der Höhentest (Z. 11612, mit A10 `+c.ay`) vergleicht `at()[1]` plus `c.ay`.
   * `FFJ` setzt außerhalb von Hügeln `g = 0` (stunt_ws.js Z. 154) und damit `c.ay = 0` (Z. 170/171).
   * Im Rahmen ist ay also immer 0, deshalb trennt der Test nie.
   * Selbst ein gesetztes ay hülfe wenig: Zwei Autos 8 m Bahn auseinander liegen im Looping oft weniger als 2,5 m übereinander (Beispiel a2: 0,97 m).
4. Folgen:
   * Rückstoß über `Wh` (Z. 11651, mit W1 durch k geteilt): bis 5,3 m s zurück.
   * Querversatz bis 2 m.
   * Die KI-Vorausschau (Z. 11107, ebenfalls `Bh`) sieht die Autos zu nah.

**Korrektur K4a–c:**
* Längsabstand in Bahnmetern: `FFbh` mit `FFx(s)`, den kumulierten Zusatzmetern aus ∫k ds, gilt für `bp` und die KI-Vorausschau.
* Im 3D-Rahmen den `at()`-Feinzweig auslassen (`FFin`).

**Ergebnis:** Phantome 0, `bp`-Einzeltest 0 von 84, Pulk a/a2 ohne jeden Kontakt.

### B4 – Verkehr auf der Rampe wird durchfahren [E16]

**Messung:** Rennauto auf der Rampe, Verkehr 2 m davor in derselben Spur:

| Hügel | verfehlt | ab ay |
|---|---|---|
| hill@2950 | 9 von 84 | 2,53 m |
| hill@5282 | 9 von 84 | 2,53 m |
| hill@606 | 7 von 84 | 2,39 m |
| orig | 0 von 84 | – |

**Ursache**
* A10 (`patches.mjs` Z. 16) zählt `t.ay`/`r.ay` mit. Verkehr hat kein `ay`, der Wert ist 0.
* `FF3cars` (stunt_ws.js Z. 258–260) zeichnet ihn aber auf Rampenhöhe `FFg(s,lat)`.
* Nahe der Kuppe gilt deshalb Δh > 2,5 m, und es gibt keine Kollision.

**Korrektur K6:** Höhe `FFhy(c)` verwenden, also beim Verkehr die Rampenhöhe, bei Rennautos `c.ay`. Das wird direkt in A10 geändert.

**Ergebnis:** 0 von 84 verfehlt.

### B5 – Katapult am Hügel [E11]

**Messung**
* Teleport oder Reset auf die Kuppe: Flughöhe 985,8 m, nach 6 s noch in der Luft.
* Von neben der Rampe mit 3,6 m/s quer auf die Rampe: 1168 m.

**Ursache**
* `gs = (g − c.agl)/dt` (stunt_ws.js Z. 156) macht aus einer Höhenstufe von 2,6 m in 1/120 s ein Vertikaltempo von 312 m/s.
* Z. 167 löst damit den Flug aus.

Auslöser im Spiel:
* jeder Reset oder Respawn und der Teleport aus A4, solange `agl` nicht vorbelegt ist
* jedes Auto, das von außerhalb |lat| > S.W = pt + 0,55 auf die Rampe kommt

**Korrektur K2:** Bei einer Stufe nach oben über 0,25 m wird `gs = 0` gesetzt. Das Auto steht dann auf der Rampe.

**Ergebnis:** 3,1 m bzw. 3,2 m hoch, also ein normaler Sprung.

### B6 – KI im Flug wird hinter dem Hügelende auf die Straße gezeichnet [E12]

**Messung:** Lücke zwischen Flughöhe und gezeichneter Höhe bis 3,81 / 3,82 / 3,37 m, jeweils direkt hinter dem Zonenende (s = 2994 / 5326 / 650).

**Ursache**
* `FF3cars` (stunt_ws.js Z. 252) bricht mit `!(S = FFat(q[4]))` ab, die Flughöhe gilt also nur innerhalb [a, a+l].
* Der Flug dauert 1,0–1,34 s, das sind 40–60 m. Nach der Kuppe kommen aber nur noch 22 m Rampe.
* Die KI fällt sichtbar auf die Straße und springt bei der Landung zurück.
* Der Spieler ist nicht betroffen: `FF3n` (Z. 230) nutzt FFY.ay ohne Zonenprüfung.
* Im Bild ist das nicht prüfbar; geprüft wurde die Pose `q[1]`.

**Korrektur K3:** Außerhalb einer Zone `FFa(c)` und `FFp(c)` weiter anwenden, solange sie größer als 0,02 sind.

**Ergebnis:** Lücke 0.

### B7 – Verkehr in Looping und Korkenzieher [E13, E9, E10]

**Messung**
* Überhang 0,37 m: Lieferwagen mit hx 1,12, lat 1,95, Deckbreite 2,7.
* Bahntempo 4,27 × v: 14 m/s in s, auf der Bahn 59,8 m/s.
* Viele Phantomkontakte (B3).
* „ineinander“ bei Verkehr rückwärts: Autos 4/5 für 1,55 s bei s = 5628, Autos 0/2 für 0,42 s.

**Ursache**
* **Spurlage:** `Uv` (main.js Z. 11316–11319) setzt eine feste Spur |lat| = 1,95 (+po). FFfun wirkt nur auf Rennautos, denn FFJ wird nur in Tp für Autos aufgerufen (A1).
* **Tempo:** `np` rückt mit `t.s += u*t.v*r` vor (Z. 11464), ohne durch k zu teilen.

**Korrektur K5c**
* Verkehr fährt nicht durch Looping und Korkenzieher.
* Ab 120 m davor bremst er (`$v`, wie vor einer gesperrten Abkürzung, Z. 11451/11461).
* Unter 40 m wird er unsichtbar hinter den Abschnitt umgesetzt (`t.off = 2`, `t.rs`). Das Wiedereinsetzen übernimmt `np` wie im Original (Z. 11421–11428).

**Ergebnis**
* 0 Fahrzeuge im Rahmen.
* Kontakte 68 bzw. 259, weniger als orig mit 272/609, weil kein Verkehr mehr im Abschnitt fährt.
* Kein E10 mehr.

**Einschränkung:** `Kv` (Sichtbarkeit) ist in Node nicht realistisch. Im Browser kann ein sichtbares Verkehrsauto 30 m vor dem Abschnitt stehen bleiben, bis es aus dem Bild ist; so verhält sich auch das Original bei gesperrten Abkürzungen.

**Alternative**, nur angetestet und nicht als fertig geprüft: Vorschub durch `FF3(s).k` teilen und die Spur im Trichter auf das Deck klemmen.

### B8 – Spieler verlässt das Deck und fährt rückwärts durch den Korkenzieher [E7, E5]

**Messung**, Spieler von Hand, 30 m vor dem Stunt voll eingelenkt:
* Looping: Karosserie 4,07 m über der Deckkante, v min 0.
* Korkenzieher: 3,15 m über der Kante.
  * Das Auto dreht sich und fährt dann mit etwa 14 m/s rückwärts, 12 Rückwärts-Ereignisse von s = 5720 bis 5673.
* KI zum Vergleich: im Rennen höchstens 0,04 m Überhang, im Pulk a 0,09 m.
  * Nach Ausweichmanövern im Verkehrsszenario waren es 0,32 m (Zwischenlauf mit Korrekturen, aber ohne K7c).

**Ursache**
* **Grenzen:**
  * `fv` und `gW` (main.js Z. 10391/10481) kennen nur die Fahrbahnbreite aus `pt`. Für den Spieler läuft `Ev`/`wall` über `gW` (Z. 10557).
  * `FFfun` (stunt_ws.js Z. 79–88) zieht nur weich mit Rate 5/s.
* **Rückwärts:** Das Mindesttempo (Z. 176) wirkt unabhängig von der Fahrtrichtung. Es schiebt ein gedrehtes Auto rückwärts durch den Korkenzieher.

**Korrektur**

| Teil | Wirkung |
|---|---|
| K7a | Deckkante als Wand für den Spieler: `gW` wird auf `FFwd − hx` geklemmt |
| K7b | Die KI-Linie (`Iv`, Z. 10948) nutzt im Trichter und auf dem Deck eine schmalere Halbbreite (`FFpt`), damit die KI nicht an die Wand fährt |
| K7c | Harte Deckkante in FFfun für alle Rennautos, ohne Wandstoß, gegen Rempler und Ausweichen |
| K9 | Mindesttempo nur, wenn das Auto vorwärts zeigt (`cos(va) > 0,3`) |

**Ergebnis:** Überhang −0,41 m (Looping) und −0,53 m (Korkenzieher), v min 25/24 m/s, nicht mehr rückwärts.

Hinweis zu K7a: Eine erste Fassung klemmte `fv` für alle Autos. Die KI prallte dann im Korkenzieher an die Wand (45 → 38 m/s), und im Pulk b wechselte die Reihenfolge. Deshalb gilt die Wand nur für den Spieler, die KI wird über K7b/K7c geführt.

### B9 – Messbefund ohne eigene Ursache

E10 („ineinander“) und die übrigen E5/E8-Meldungen in den Verkehrsszenarien sind Folgen von B1, B3 und B7. Mit K1–K9 verschwinden sie.

### Hinweise ohne Fehlercode

* **Motor und Bremse wirken auch in der Luft** (zv Z. 10834–10859). Auch mit Korrekturen gilt: Δv im Flug liegt zwischen −6,4 und +5,7 m/s. Ob das gewollt ist, ist eine Designfrage; eine Option wäre `$`/`nt` bei `t.aj` auf 0 zu setzen.
* **Spurlage des Verkehrs bleibt** mit K5c 0,37 m über der Deckkante, wird aber nicht mehr gefahren. Der Test meldet E13 nur, wenn Verkehr wirklich in den Rahmen fährt.
* **Sonst korrekt:** Bahntempo im Rahmen (FFw/W1), Mindesttempo vorwärts, Landestoß `ali` ≤ 0,73, Gipfelhöhen 3,4–4,3 m, EXPLORE, Determinismus.

---

## Korrekturvorschlag als Diff (verifiziert)

**Prüfung**
* Beide Diffs wurden in eine Kopie des Repos eingespielt. `node --max-old-space-size=900 tests/node_race.cjs` lief dort in 100,6 s und lieferte `alles ok`, mit 33 Patches.
* Nach den Korrekturen:
  * Pulk a/a2/b/d ohne Kontakt.
  * Rundenzeiten +0,4…+3,6 s gegenüber orig.
  * Rennen mit 143 Kontakten (orig 156), davon 0 Phantome.
* Einzeln erproben: `FIXES=K1,K2,… NODE_RACE_MOD=a6_fix.cjs`. Die Datei liegt im Scratch und nicht im Repo; aus dem Diff lässt sie sich nachbauen.

**Abhängigkeiten**
* K4, K7a–c und K5c nutzen `FF3`, `FFat`, `FFwd` und `FFS[i].N/e/W` aus `stunt_ws.js`.
* K5c nutzt `Kv`, `$v` und `lt` aus main.
* K6 ersetzt A10.

```diff
--- a/src/patches.mjs
+++ b/src/patches.mjs
@@ -13,7 +13,7 @@
   { id: "A8", find: "k[0]=hy[0],k[1]=hy[1],k[2]=cv;", replace: "k[0]=hy[0],k[1]=hy[1],k[2]=cv,k[3]=v.M3?1:clamp((G?FFY.ay:0)/7,0,.7);" }, // Kontaktschatten Spieler ausblenden (uSz.w: 0=voll, 1=aus)
   { id: "A9", find: "(1-(Y.fz||0)),lw){var mt=G&&G.P", replace: "(1-(Y.fz||0)),lw&&!v.M3&&!(G&&FFY.ay>.02)){var mt=G&&G.P" }, // Spieler: Reifenspuren (bR) + Rauch/Gischt (sR) aus
   { id: "A19", find: "_r>0&&(Yr||Or)&&(Or=at(", replace: "_r>0&&(Yr||Or)&&!v.M3&&!(G&&FFY.ay>.02)&&(Or=at(" }, // Funken bei Wand-/Autokontakt im Flug/Looping aus
-  { id: "A10", find: "Math.abs(d[1]-m[1])>2.5", replace: "Math.abs(d[1]+(t.ay||0)-m[1]-(r.ay||0))>2.5" }, // Kollision: Hoehentest beruecksichtigt ay
+  { id: "A10", find: "Math.abs(d[1]-m[1])>2.5", replace: "Math.abs(d[1]+FFhy(t)-m[1]-FFhy(r))>2.5" }, // Kollision: Hoehentest mit Flughoehe ay bzw. Rampenhoehe des Verkehrs (K6)
   { id: "A11", find: "function nE(){", replace: "function nE(){return FF3cars(nE0())}function nE0(){" }, // KI/Verkehr-Posen-Wrapper: q[1]+=ay, pit+=ap, im Looping .M (Matrix) + .ff=1 + q[0..2]
   { id: "A12", find: "Kt=Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(", replace: "Kt=!Ot.ff&&Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(" }, // KI: Federung xy() bei .ff umgehen (sonst ueberschreibt Kt.M/Kt.B die .M)
   { id: "A13", find: "k[4*H+3]=1-zt[i][15]", replace: "k[4*H+3]=zt[i][3].ff?1:1-zt[i][15]" }, // Kontaktschatten KI/Verkehr bei .ff aus
@@ -23,6 +23,15 @@
   { id: "A15b", find: "[.6*-a,-.8,.6*-n]", replace: "[-.6*t[8]-.8*t[4],-.6*t[9]-.8*t[5],-.6*t[10]-.8*t[6]]" }, // Ruecklicht-Richtung aus Matrix (flach identisch: -0.6*fwd-0.8*up)
   { id: "A16", find: "M:model(i[0],i[1],i[2],i[3],i[4],0)", replace: "M:FF3g(o,M.la[s]||0,i)||model(i[0],i[1],i[2],i[3],i[4],0)" }, // Bestzeit-Geist: Flug/Looping aus s ableiten (Aufzeichnung kennt kein ay)
   { id: "W1", find: "function Wh(t,r){", replace: "function Wh(t,r){r=FFw(t,r);" }, // Vorrücken entlang s durch die Bahnstreckung im 3D-Rahmen teilen (Tempo = echtes Bahntempo)
+  { id: "K1a", find: "D>0&&(m-=7*D*r)", replace: "D>0&&!t.aj&&(m-=7*D*r)" }, // Flug: kein Untersteuer-Tempoabzug (Grip x0,05 aus A20 macht D riesig)
+  { id: "K1b", find: "t.skid=m>10?clamp(", replace: "t.skid=m>10&&!t.aj?clamp(" }, // Flug: kein Schleudern/Skid
+  { id: "K4a", find: "o=e*Bh(r.T?r.s:Ih(r),Ih(t))", replace: "o=e*FFbh(r.T?r.s:Ih(r),Ih(t))" }, // Kollision: Laengsabstand in Bahnmetern
+  { id: "K4b", find: "if(!r.X){if(d=at(Ih(t),t.lat),", replace: "if(!r.X&&!FFin(t,r)){if(d=at(Ih(t),t.lat)," }, // Kollision: im 3D-Rahmen keine at()-Lagen (flache Strecke) verwenden
+  { id: "K4c", find: "var st=i*Bh(n.T?n.s:Ih(n),f)", replace: "var st=i*FFbh(n.T?n.s:Ih(n),f)" }, // KI-Vorausschau in Bahnmetern
+  { id: "K7a", find: "function gW(t,r,a){", replace: "function gW(t,r,a){return FFlim(gW0(t,r,a),t,a)}function gW0(t,r,a){" }, // Spieler: Deckkante als Wand (gW -> Ev/zv)
+  { id: "K7b", find: "s=i*vt(f),c=pt(f),", replace: "s=i*vt(f),c=FFpt(f)," }, // KI-Linie: Halbbreite im Trichter/Deck
+  { id: "K8", find: "w+=(C-I+$*Math.sin(k)/Math.max(m,4))*r,x+=(F-I)*r", replace: "w+=(C-I*(t.aj?0:1)+$*Math.sin(k)/Math.max(m,4))*r,x+=(F-I*(t.aj?0:1))*r" }, // Flug: Auto folgt der Kurve (Arcade), sonst Wandstoss nach Sprung in der Kurve
+  { id: "K5c", find: "if(Zv(t,l,r),t.s=lt(t.s+u*t.v*r)", replace: "if((l=FFtq(t,l))<0)return;if(Zv(t,l,r),t.s=lt(t.s+u*t.v*r)" }, // Verkehr: vor Looping/Korkenzieher bremsen und dahinter umsetzen
   { id: "H1", file: "ws", find: "Jn(s,c,t,u,v),{B:yr(s,t),V:yr(c,t),s0:u,s1:v}", replace: "Jn(s,c,t,u,v),FFX.chunk(s,t,u,v),{B:yr(s,t),V:yr(c,t),s0:u,s1:v}" }, // Stunt-Geometrie in die Chunk-Statik
   { id: "B2", find: '<div class="kk">FAST &amp; FABLE</div>', replace: '<div class="kk">STUNTBAHN</div>', count: 3 }, // Kopfzeile der Menüs
 ];
```

```diff
--- a/src/stunt_ws.js
+++ b/src/stunt_ws.js
@@ -83,6 +83,7 @@
       x = x > 1 ? 1 : x;
       t = S.N + (S.W - S.N) * x * x * (3 - 2 * x) - 0.45 - (c.hx || 0.9);
       Math.abs(c.lat) > t && (c.lat += ((c.lat > 0 ? t : -t) - c.lat) * Math.min(1, 5 * dt));
+      s >= S.a && s <= S.a + S.l && Math.abs(c.lat) > (t = FFwd(S, s) - 0.05 - (c.hx || 0.9)) && (c.lat = c.lat > 0 ? t : -t); // harte Deckkante (Rempler, Ausweichen)
       return;
     }
 }
@@ -153,7 +154,7 @@
   }
   var g = S && "hill" == S.k && Math.abs(c.lat) <= S.W ? FFhh(S, s) : 0,
     vy = c.ayv || 0,
-    gs = (g - (c.agl || 0)) / dt,
+    gs = g - (c.agl || 0) > 0.25 ? 0 : (g - (c.agl || 0)) / dt, // Stufe nach oben (seitlich auf die Rampe, Teleport, Reset): kein Vertikaltempo
     tg;
   ((c.ay0 = a), (c.ap0 = c.ap || 0));
   if (c.aj) {
@@ -173,7 +174,7 @@
   c.ap = c.ap0 + (tg - c.ap0) * Math.min(1, dt * (c.aj ? 5 : 30));
   c.ali > 0 && (c.ali = Math.max(0, c.ali - 3 * dt));
   if (S && "hill" != S.k) {
-    c.v < 14 && (c.v += (14 - c.v) * Math.min(1, 4 * dt));
+    c.v < 14 && Math.cos(c.va == null ? c.yo : c.va) > 0.3 && (c.v += (14 - c.v) * Math.min(1, 4 * dt)); // nur vorwärts
   }
   if (c === G.P && "function" == typeof bonus) {
     tg = S && "hill" != S.k ? S : null;
@@ -249,7 +250,11 @@
       S,
       h,
       d;
-    if (!q || !G || "t" == (e.id + "")[0] || !(S = FFat(q[4]))) continue;
+    if (!q || !G || "t" == (e.id + "")[0]) continue;
+    if (!(S = FFat(q[4]))) {
+      c && (h = FFa(c)) > 0.02 && ((q[1] += h), (e.pit = (e.pit || 0) + FFp(c)), (e.ff = 1)); // Flug über das Hügelende hinaus
+      continue;
+    }
     d = q[3] - P(q[4])[3];
     if (Math.abs(Math.sin(d)) > 0.6) continue;
     if ("hill" == S.k) {
@@ -575,3 +580,68 @@
     }
   },
 };
+/* ===== Korrekturen aus notes/A6_race_sim.md (K4–K7) ===== */
+/* Bahnmeter statt s: im 3D-Rahmen ist 1 m s bis zu k m Bahn. FFx(s) = zusätzliche Bahnmeter bis s (stetig, monoton) */
+var FFB = null;
+function FFx(s) {
+  if (!FFB) {
+    FFB = [];
+    for (var i = 0, S, n, j, h, F, acc, c; i < FFS.length; i++) {
+      if ("hill" == (S = FFS[i]).k) continue;
+      n = Math.ceil(S.l / 0.1); h = S.l / n; c = new Float64Array(n + 1); acc = 0;
+      for (j = 0; j < n; j++) ((F = FF3(S.a + (j + 0.5) * h)), (acc += h * (F ? F.k : 1)), (c[j + 1] = acc));
+      FFB.push({ a: S.a, l: S.l, n: n, h: h, c: c, x: acc - S.l });
+    }
+  }
+  for (var x = 0, k = 0, B, u, m; k < FFB.length; k++) {
+    B = FFB[k];
+    if (s >= B.a + B.l) x += B.x;
+    else if (s > B.a) ((u = (s - B.a) / B.h), (m = Math.min(B.n - 1, u | 0)), (x += B.c[m] + (B.c[m + 1] - B.c[m]) * (u - m) - (s - B.a)));
+  }
+  return x;
+}
+/* Abstand a-b wie Bh, aber in Bahnmetern (nur Hauptstrecke, nicht über die Ziellinie hinweg) */
+function FFbh(a, b) {
+  var d = Bh(a, b);
+  return a < 1e6 && b < 1e6 && Math.abs(a - b) < 1e3 ? d + FFx(a) - FFx(b) : d;
+}
+/* liegt eines der beiden Fahrzeuge in einem 3D-Rahmen? (dann rechnet bp in s/lat statt mit at()-Lagen) */
+function FFin(t, r) {
+  var a = Ih(t), b = r.T ? r.s : Ih(r);
+  return (a < 1e6 && !!FF3(a)) || (b < 1e6 && !!FF3(b));
+}
+/* Höhe über der Fahrbahn für den Kollisions-Höhentest: Verkehr fährt auf der Rampe (so zeigt ihn FF3cars) */
+function FFhy(c) { return c.T ? (c.X ? 0 : FFg(c.s, c.lat)) : c.ay || 0; }
+/* Deckkante als Wand für den Spieler: im Looping/Korkenzieher die Fahrbahngrenzen aus gW (Ev, zv) auf das Deck klemmen. */
+function FFlim(b, s, hx) {
+  var S = s < 1e6 ? FFat(s) : null, m;
+  if (!S || !S.N) return b;
+  m = FFwd(S, s) - 0.05 - (hx || 0); // Karosseriekante = Deckkante (FFfun zielt 0,4 m weiter innen)
+  b[0] < -m && (b[0] = -m);
+  b[1] > m && (b[1] = m);
+  return b;
+}
+/* Fahrbahn-Halbbreite für die KI-Linie (Iv): im Looping/Korkenzieher und 70 m davor/danach höchstens das Deck (Trichter wie FFfun) */
+function FFpt(s) {
+  var w = pt(s);
+  for (var i = 0, S, x; i < FFS.length; i++)
+    if ((S = FFS[i]).N && s > S.a - 70 && s < S.a + S.l + 70) {
+      x = Math.max(S.a + S.e * S.l - s, s - (S.a + S.l - S.e * S.l), 0) / (70 + S.e * S.l);
+      x = x > 1 ? 1 : x;
+      return Math.min(w, S.N + (S.W - S.N) * x * x * (3 - 2 * x) - 0.6); // Iv zielt auf ±(c-1,1): Loop ±1,0, Korkenzieher ±1,2 – innerhalb FFfun (±1,35/1,55) und der Deckkante K7a/K7c (±1,75/1,95)
+    }
+  return w;
+}
+/* Verkehr fährt nicht durch Looping/Korkenzieher: wie vor einer gesperrten Strecke (np, G.fz) bremsen und unsichtbar hinter
+   den Abschnitt umsetzen (t.off=2, t.rs; Wiedereinsetzen übernimmt np wie im Original). l = Wunschtempo, -1 = umgesetzt. */
+function FFtq(t, l) {
+  for (var i = 0, S, a, b, o, inn; i < FFS.length; i++) {
+    if (!(S = FFS[i]).N) continue;
+    a = S.a - 30; b = S.a + S.l + 30; inn = t.s >= a && t.s <= b;
+    o = inn ? 0 : t.dir > 0 ? a - t.s : t.s - b;
+    if (o < 0 || o > 120) continue;
+    if ((o < 40 || t.v < 1) && !Kv(t)) return (t.off = 2), (t.rs = lt(t.dir > 0 ? b + 10 : a - 10)), -1;
+    return $v(o, l);
+  }
+  return l;
+}
```

Die Zeilennummern im Diff beziehen sich auf den Stand mit sha1 066b31b6. Ändert sich `src/stunt_ws.js` weiter, zeigt der Test mit `MOD …: n× gefunden` bzw. `E0`, welcher Anker nicht mehr passt.

## Messgrößen und Fehlercodes des Tests

**Messgrößen**

| Größe | Bedeutung |
|---|---|
| Phantom | `bp` meldet Kontakt, aber die echte Lage (getrennte vm, 3D-Rahmen) weicht ab: längs > 1,25 × Summe der gedrehten Halblängen oder mehr als 1,5 m übereinander |
| zv-Abzug | Summe der Tempoänderungen in `zv` während `aj`, bei Gas ohne Bremse und Handbremse |
| Randkontakt | Dasselbe, wenn das Auto am Rand liegt (`fv` ± 0,3) |
| Bahntempo/v | ∫k ds pro Zeit, geteilt durch v |
| ineinander | Überlappung länger als 0,3 s. Im 3D-Rahmen auf der Deckfläche gemessen (Bahnmeter, Δlat), sonst in echter 3D-Lage |
| Überhang | \|lat\| + hx − FFwd |

**Fehlercodes**

| Code | Bedeutung |
|---|---|
| E0 | Patch oder Marke nicht anwendbar |
| E1 | Ausnahme oder Kindprozess ohne Ergebnis |
| E2 | NaN |
| E3 | Nicht im Ziel bzw. EXPLORE-Runde nicht geschafft |
| E4 | Rundenzeit mehr als 10 s langsamer als orig |
| E5 | Hängt (v < 3 m/s länger als 3 s) oder fährt rückwärts (D sinkt in 0,5 s um mehr als 0,5 m) |
| E7 | Karosserie mehr als 0,15 m über der Deckkante |
| E8 | Zv-Abzug im Flug unter −3 m/s |
| E9 | Phantomkontakte bzw. `bp` meldet Kontakt bei 8 m Bahn |
| E10 | Autos länger als 0,3 s ineinander |
| E11 | Katapult (Flughöhe über 10 m) |
| E12 | FF3cars-Lücke über 0,5 m |
| E13 | Verkehr im Rahmen: Überhang über 0,15 m oder Bahntempo über 1,5 × v |
| E14 | Nicht deterministisch oder `Math.random` in der Simulation |
| E15 | Mindesttempo im Rahmen unterschritten |
| E16 | Verkehr auf der Rampe wird durchfahren |
| E17 | Bahntempo/v weicht im Rahmen mehr als 15 % ab |
| E18 | Randkontakt im Flug unter −3 m/s |
