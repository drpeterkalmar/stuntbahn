# A5 – Räumzonen an Looping und Korkenzieher (Fast & Fable, `ws.js`)

Stand: Code-Lesen plus Node-Läufe (vm, Scratch-Kopie unter `$TMPDIR`, kein Browser). Zeilen beziehen sich auf
`/home/hermes/dev/fastfable-ref/ws.js` (prettier-Kopie), Anker auf `ref/ws.min.js`.
Patches und Quelltext: `notes/A5_patches.json`. Prüfskript: `notes/A5_verify.mjs`.

---

## 0. Kurzfassung

* Was neben der Fahrbahn steht, entsteht pro Chunk in **`Qn(t)`** (38272–38956). Das passiert im Job „chunk“ (Welt-Worker über `onmessage`, ohne Worker `Ko` im Hauptthread) und dazu im Job „glows“ (`Wa`, Lichtpunkte).
  **Beim Laden läuft keine Platzierung.** Beim Laden entstehen nur Listen (`ba`, `Ja`, `kn`, `En`). Deshalb darf `FFclr` die Tabelle `FFS` direkt lesen.
  In Node geprüft: Während des Ladens wird `FFclr` 0-mal aufgerufen.
* **Acht Patches** (`A5a`–`A5h`), alle `count 1` in `ref/ws.min.js`, auch nach H1. Kein Anker überlappt H1. Dazu kommt der Block `FFclr` (eine Funktion plus drei Helfer), den du an `src/stunt_ws.js` anhängst.
* **Ergebnis in Node**, verglichen mit ref + H1 + `stunt_ws.js` ohne A5:
  * 67/67 Chunks laufen ohne Fehler, 0 NaN.
  * **63 Chunks sind bit-gleich.** Verändert sind nur die Chunks 44–47.
  * Weg sind 7 Masten, 9 Leitungsfelder, 24 Ja-Objekte (Hütte, Turm, Mauer, Deko, km-Pfosten), 32 Bäume, 1 044 Büsche/Blumen, 3 104 Grasstellen und 16 Felsen.
  * Leitplanken, Leitpfosten und Leitplanken-Enden sind **unverändert**.
* Die Pflanzen und Felsen werden über **Attrappen-Puffer** geräumt. Sie werden also wie bisher erzeugt, landen aber nicht im Chunk. So bleibt der Zufallsstrom des Chunks gleich, und **alles außerhalb der Zone steht exakt wie vorher**. Das ist geprüft: In den Chunks 44–48 ist pro Kategorie die Geometrie außerhalb der Zone gleich geblieben.

---

## 1. Kartierung: wer setzt was (Chunk t, s ∈ [120t, 120t+120))

Die Puffer in `Qn`: `s = new pr(12)` ist die Statik, `c = new pr(11)` die Vegetation.

Zufallsströme:
* `l = h(977+131t)` (Hauptstrom)
* `ur = h(7717+31t)`
* `tr = h(4411+53t)`
* `Ct` je Nebenstraße
* in `Jn`: `y = h(9091+37t)`

### 1a. In `Qn`, in Code-Reihenfolge

| Zeilen | Objektart | Liste / Regel | Primitive | in den Zonen? |
|---|---|---|---|---|
| 38287–38297 | **Strommasten (Holz) + Leitungen** | `ba` (beim Laden, IIFE 35150–35157), siehe §2 | `put(pole)`, `qa` → `Er` | **ja**: 5428, 5474, 5520 / 5612, 5658, 5704, 5750 |
| 38298–38300 | **Laternen** | `Ua()` 35176–35212 (lazy, Cache `Ia`): lamp, lamp2, floodMast, bridgeLamp. Ampeln „signal“ werden hier übersprungen, die setzt `Fn` 38528. Lichtpunkte kommen aus `Wa` 35213 | `put` | nein. Zwischen s 2828 und 6796 gibt es keine Laterne |
| 38301 | Weidezäune `na`, Steinreihen 284–462, Pfosten an q.b2/q.ld | `In` 37750 | `Fa` | nein |
| 38302–38343 | **Leitplanken** `X(r,±1)` → `guardrail` bei ±(pt+1,15) (gebogen mit `La`); **Zäune** `rt` → `fence` ±(pt+2,1); Mauer 598–634; Bordstein SJ+36…944; Kai; Brücken: `barrier`/`stayRail`/`railing` (`Y`/`K`) | 4-m-Raster | `put`+`La`, `Fa`, `wr` | Leitplanken **ja, sie bleiben** |
| 38344–38358 | Maschendraht `chainlink`, Gleise Docks | feste Listen | `put`+`La`, `Fa` | nein |
| 38359–38443 | **Ja-Objekte**: Gebäude, Türme, Deko, Felsen, Schilder, Leitpfosten … (siehe §1b) | `Ja` | `put` (+`za`-Sockel, `La` bei railEnd/dryWall, `Ta` bei rockNet), Schilder 38435–38441, pylon 38393–38428 | **ja** |
| 38444 | Bodenmarken (Ziffern, Pfützen) | `wn` 36724, Liste `dn` | Rohdreiecke | nein |
| 38445–38486 | geparkte Autos, Kastenwagen Garage | feste Listen | `put`/`wr` | nein |
| 38454 | Handgesetzte Gruppen an q.dk+400, q.fl, q.h1: Bäume, Häuser `Hn`/`Gn`, Baumreihen `Wn`, **3 Strommasten mit Leitungen** 38207–38222 | `Xn` 38128 | `tree`, `put`, `qa` | nein |
| 38487–38573 | Steg, Boote, Wege `ea`, Zäune q.ld/q.b2, Seeufer-Felsen (38518), Schuppen 112/296, Kreuzung `qn`/`Fn`, Widerlager, Fachwerk, Schrägseil, Brückenfelder | feste Werte | div. | nein |
| 38589–38599 | **feste Bäume** `En` (37290, s ≈ 100–954) | Liste | `tree` + `On` | nein |
| 38600–38624 | **Zufallsbäume**, bis 6,2 Versuche/m; Typ `Ln(Rn[J][0])`. Am Grat J=7: Typ 15 60 %, 14 15 %, 18 12 %, 1 13 % | `An`, `Pn` 37609, Abstand `ht` | `tree` | **ja** (die **Nadelbäume** auf den Fotos) |
| 38625–38638 | **Büsche/Blumen**, 11/m; Typ 8 oder `Rn[J][1]`. J=7: 21/22/37/33 | `Tn`, `Pn` | `tree` | **ja** („Blumenbeete und Büsche“) |
| 38639–38647 | **Gras-Gruppen**, 2,4/m (Hügelland) | `Pn` | `Gr` | **ja** |
| 38648–38655 | **Felsen**, 0,5/m (Hügelland) | `Pn` | `Vr` | **ja** |
| 38656 | Betonrinne mit Steinchen bei pt+2,25 am steilen Hang | `Yr` 33701 (`Kr`>0,28) | Rohdreiecke | nein (`Kr` ≈ ±0,2) |
| 38656–38679 | **Straßenrand-Bewuchs**, 17/m, lat pt+1,25…14; `Rn[J][2]`. J=7: Typ 4 (Gras) 90 %, 22 | – | `tree` | **ja** |
| 38680–38714 | Gras an Nebenstraßen (kd ≤ 1) | `ot` | `Hr` | nein (Nebenstraßen ≥ 340 m entfernt) |
| 38715–38790 | Hecken `Sn`, Palmkübel (J=4), Feldreihen (J=5) | Listen/Biome | `Qr`, `Zr`, `Sr` | nein |
| 38723–38729 | Liegestämme/Pilze (Typ 31/32), nur J 6/10 | – | `tree` | nein |
| 38791–38827 | Uferbäume (`V`), Bankett-Bewuchs an Nebenstraßen | – | `tree` | nein |
| 38828–38882 | J 6/8/10 alle 10 m: Bäume, Felsen, Totholz | `ur` | `tree`, `Vr`, `Ar` | nein (Zonen liegen in J=7, `ZC`>0,4) |
| 38883–38911 | Nebenstraßen-Bäume und -Felsen, Einfahrten `rn`/`an` mit Tor | – | `tree`, `Vr`, `ue`, `Fa` | nein |
| 38912–38954 | Uferfelsen + Treibholz, Büsche im Flachland ab q.h1−200 | – | `Vr`, `Ar`, `tree` | nein |
| 38955 | `lo` (Chunks 59/10); **`Jn`** 39001: Laub-/Kiesflecken `$n` am Bankett (flach), **Grasbüschel `Hr`** bei lat pt+0,3…1,2, Kies an Mündungen (`Vr`) | `y` | `$n`, `Hr`, `Vr` | Grasbüschel **ja** (ragen an Ein- und Auslauf durchs Deck), Flecken bleiben |

Danach folgt Hook H1 (`FFX.chunk`, Stunt-Geometrie) und `yr`.

### 1b. Ja-Liste und `tree`-Typen

**`Ja`**: statisch 35448, ergänzt beim Laden über `tn`/`C`/`G`/`O` (IIFE 35535–36589) und `cn` 36632, gefiltert in 37233. Nach Objektart:

* **Gebäude**: `cabin` (Hütte; c+320 = 5600 bei +18, **c+400 = 5680 bei −16**, l+210), `lookout` (Aussichtsturm; c+90 = 5370 bei −13, q.ld−9), `shed`, `barn`, `farmhouse`, `waterTower` (5430 bei +16), `radioTower` (5495 bei +36), `picnicShelter`.
  Dazu 3D-Deko `d3Tower` (**5480 bei −20,7**), `d3Bothy`, `d3Ruin`, `d3Chapel`, `d3Fold`, `d3Trail`; diese legt `O()` 36193 frei von `ba`/`Ja` ab.
  Sockel am Hang setzt `za` 35096; der Aufruf steckt im `put`-Argument.
* **Deko**: `dt*`/`d2*` (`G()` 36165), stump, logs, woodPile, outcrop (Felsnase), `dryWall` (Trockenmauer, mit `La` gebogen), `rockNet`.
* **Schilder**:
  * `sign` (Sonderzweig, zweites Schild gegenüber)
  * `signGantry`
  * `kmPost` (35860, alle 500 m beidseitig)
  * `chevron` (35844, enge Kurven)
  * `arrow` (35856, Fahrbahnpfeile)
  * streetSign, workSign, parkBoard, billboard
* **Leitpfosten** `reflector` (35846): alle 24 m auf Geraden ohne Leitplanke/Zaun, lat ±(pt+0,9).
  **Leitplanken-Enden** `railEnd` (35935).
* **Hochspannung** `pylon` (s 690–1400, 3568, 3768). Die Leitungen gehen zum nächsten Ja-pylon bis 400 m, mit 9 Abschnitten und 5,5 m Durchhang (38423–38428).

**`tree(t, r, rng, x, z, typ, skala, lod)`** (33996): Erst kommen Ausschlusstests (`lr`/`cr`/`Jr`/`Be`), danach wird gebaut, am Ende folgt `ra` (Ausweichen vor Nebenstraßen). Die Typen:

* 1 `Or`: Fichte, 14–22 m
* 16: hohe Kiefer
* `Br` + Tabelle `Nr` 32832:
  * 14: schlanker Nadelbaum, 6,5–9,5 m
  * 15: windgebeugte Krüppelkiefer, 2,6–4,2 m
  * 18: toter Baum
  * 10/11/12/13/17/19/20: Laubbäume und Sträucher
  * 21: Zwergstrauch mit gelben Blüten, 0,5 m
* Büsche/Blumen:
  * 3/8: Busch / Blütenbusch
  * 22: Heide-Blütenstrauch
  * 23: Farn
  * 25/26/34/36: Blumen
  * 33: Fels mit Blütenpolster
  * 35: Blütenstrauch
  * 37: Säulenstrauch
* Gras: 4 (Grasbüschel), 9 (Grasbüschel mit Rispen)
* 5/7: Palmen

Die Namen sind aus Parametern und Farben erschlossen, also vermutlich.

### 1c. Projektionsfunktion im Original

* `nearest(x,z)` (31302) liefert `[s, lat, i]`, nur für die Hauptschleife. Es prüft grob jeden 4. Stützpunkt, verfeinert ±4 und projiziert dann auf die Tangente:
  `s = 2i + d·(sin h, cos h)`, `lat = d·(cos h, −sin h)`.
* `sn(x,z)` (36610) verfeinert das mit Newton und wird von `cn` für Ja genutzt.

---

## 2. Strommasten und Leitungen im Detail

* **Liste `ba`** entsteht beim Laden (35150–35157). Ein Mast steht alle 46 m auf der rechten Seite, lat = −(pt(s) + 3,6 ± 0,5), in diesen Bereichen:
  * s 6–880, außer |s−SJ| < 22
  * s 2898–6740; zusätzlich steht 3068–4430 in Kurven ein Zwischenmast bei +23 m
  * s 7400–7940
* **Bau** (38287–38297): Steht Mast `a` im Chunk, wird `put(pole)` gesetzt. Danach wird, falls es `ba[a+1]` gibt und der Abstand **< 60 m** ist, für jeden der **10 Drähte** von `pole.wires` ein `qa(B, Pa(draht, Mast a), Pa(draht, m), 1,1…1,6)` gezogen. Dabei gilt `m = at(Q.s, Q.lat)` auf der Bodenhöhe `we`. `qa` (35136) besteht aus 7 Abschnitten `Er` (gekreuzte Bänder, 3 cm), der Durchhang ist eine Parabel.
* **Über Chunk-Grenzen:** Ein Feld gehört immer zum Chunk des **ersten** Masten. Den Endpunkt rechnet dieser Chunk selbst aus. Der Chunk des zweiten Masten weiß davon nichts.
  Deshalb prüfen die Patches beides: Fällt Mast a weg, dann fällt auch sein Feld (A5a). Fällt Mast a+1 weg, wird das Feld zu ihm im Chunk von a ausgelassen (A5b).
  Ein Feld über die ganze Zone mit beiden Masten draußen ist unmöglich, weil Felder < 60 m sind und die Räumbreite mindestens 44+90 m beträgt.
* Was gegenüber der Vorlage wegfällt:
  * Looping: Masten 5428, 5474, 5520 und die Felder 5382→5428→5474→5520→5566.
  * Korkenzieher: Masten 5612, 5658, 5704, 5750 und die Felder 5566→5612 … 5750→5796.
  * **Mast 5566 bleibt als einzelner Mast ohne Drähte stehen**, weil er außerhalb beider ±45-m-Bereiche liegt. Willst du ihn auch weg haben, gibt es zwei Wege: m für Masten auf 50 erhöhen (dann ist 5566 im Looping-Bereich), oder Masten ohne Vorgänger- und ohne Nachfolgefeld weglassen. Beides ist ungetestet.

---

## 3. Räumfunktion (Quelltext im JSON-Feld `FFclr`)

```js
FFclr(s, lat, m)   // true = hier nichts setzen. Zonen: FFS-Einträge k "loop"/"cork": s ∈ [a−m, a+l+m], |lat| ≤ 30; m = 12, Masten 45
FFclrJ(R)          // Ja-Eintrag: FFclr(R[0], R[1]), außer R[2] = reflector (Leitpfosten) oder railEnd (Leitplanken-Ende)
FFclrXZ(x, z)      // für tree/Vr/Gr/Hr (kennen nur Weltkoordinaten): Projektion wie nearest(), aber nur über die
                   // Stützpunkte der Zone (a−14 … a+l+14), Vorfilter Rechteck (|lat| ≤ 32); beides lazy einmal berechnet
FFclrB(b)          // Attrappe gleicher Stride (pr), wird geleert; ist b schon eine Attrappe, bleibt b (verschachtelte Aufrufe)
```

* **Ladezeit:** Es gibt keine Platzierung beim Laden. `FFclr` liest `FFS` direkt; Literale sind nicht nötig.
  Die Caches `var FFclrZ = null, FFclrD = {}` werden beim Laden gesetzt, also vor dem ersten Aufruf. Wo der Block in `stunt_ws.js` steht, ist egal.
  Wer `FFS` zur Laufzeit ändert, muss `FFclrZ = null` setzen. Die Worker lesen ohnehin den Skripttext.
* **Warum Attrappen statt `return`:** `tree`, `Vr`, `Gr` und `Hr` ziehen Zufallszahlen aus dem Chunk-Strom. Ein `return` würde alle späteren Objekte im selben Chunk verschieben.
  Mit der Attrappe bleibt alles gleich: Zufallsfolge, Seiteneffekte (`lr`→`Bt`) und `ut`-Abstandsliste. `On`/`Un`/`ra` laufen über leere Bereiche.
* **Warum lokale Projektion:** Mit `nearest()` kostete das Räumen in Node-vm 2,0 s (Chunk 45) bzw. 3,5 s (Chunk 47), denn Globals sind in vm langsam. Die lokale Variante braucht 26 bzw. 35 ms.
  Sie entscheidet **identisch zu `FFclr(nearest(x,z))`**: 24 927 Aufrufe in den Chunks 44–48, 0 Abweichungen.
  Außerhalb der Rechtecke kostet ein Aufruf nur den Vergleich, z. B. 2,6 ms für 3 379 Aufrufe in Chunk 30.
* Gemessen wird am **Standort** (Stamm bzw. Nennposition), nicht an der Ausdehnung. An den Rändern bleiben deshalb drei Pflanzen stehen, deren Krone in die Zone reicht: Typ 37 bei 5516/−28, Typ 33 bei 5638/+8, Typ 15 bei 5734/+30.
  Ja-Objekte zählen ebenfalls nach Nennposition. Gleich hinter dem Rand bleiben z. B. woodPile 5750, logs 5625 und waterTower 5430 (Radius 7) stehen.

---

## 4. Patches (Anker in `ref/ws.min.js`, je genau 1×, auch nach H1)

| id | ws.js | Ort | Wirkung |
|---|---|---|---|
| A5a | 38289 | Masten-Schleife in `Qn` | Mast in [a−45, a+l+45] nicht setzen, damit fehlt auch sein Feld |
| A5b | 38293 | ebenda | Feld zu geräumtem Folgemast weglassen |
| A5c | 38363 | Ja-Schleife in `Qn` | Ja-Objekte in der Zone weglassen, außer reflector/railEnd |
| A5d | 35424 | `Ya` (Job glows) | Lichtpunkte geräumter Deko weglassen (dtCamp 5650: 2 Lichter) |
| A5e | 33996 | `tree` | alle Bäume/Büsche/Blumen/Gras-Typen aller Aufrufstellen → Attrappe |
| A5f | 33615 | `Vr` (global) | Felsen → Attrappe |
| A5g | 33577 | `Gr` | Gras-Gruppen → Attrappe |
| A5h | 33548 | `Hr` | Grasbüschel (Fahrbahnrand `Jn`) → Attrappe |

Die Anker im Klartext. Der Ersatz setzt nur den Teil hinter dem Pfeil ein:

```
A5a  var M=ba[a];if(p(M.s)){                         → …if(p(M.s)&&!FFclr(M.s,M.lat,45)){
A5b  if(o&&Q&&e.wires&&Q.s-M.s<60)                   → …<60&&!FFclr(Q.s,Q.lat,45))
A5c  var R=Ja[a],L=R[2],S=R[5];if(p(R[0]))           → …if(p(R[0])&&!FFclrJ(R))
A5d  (!(e=xa(n[2]))||n[11]&&Sa(n[0],n[1])>n[11]||f(n[2]   → …>n[11]||FFclrJ(n)||f(n[2]
A5e  function tree(t,r,a,n,e,o,f,i){                 → …{FFclrXZ(n,e)&&(t=FFclrB(t),r=FFclrB(r));
A5f  function Vr(t,r,a,n,e,o,f){var i,s,c=o>=.6      → …{FFclrXZ(a,e)&&(t=FFclrB(t));var i,s,c=o>=.6
A5g  function Gr(t,r,a,n,e,o,f){                     → …{FFclrXZ(a,n)&&(t=FFclrB(t));
A5h  function Hr(t,r,a,n,e,o,f,i,s){                 → …{FFclrXZ(a,e)&&(t=FFclrB(t));
```

Hinweis zu A5f: `function Vr(t,r,a,n,e,o,f){` kommt zweimal vor, das Modul `t` hat ein lokales `Vr`. Deshalb reicht der Anker bis in den Rumpf.

**Einbau:**
1. Den Text aus `FFclr` an `src/stunt_ws.js` anhängen.
2. Die `patches` in `src/patches.mjs` übernehmen, z. B. mit `import a5 from '../notes/A5_patches.json' with { type: 'json' }` und dann `...a5.patches`.

---

## 5. Prüfung in Node

Aufbau:
* **base** = `ref/ws.min.js` + H1 (aus `src/patches.mjs`) + `src/stunt_ws.js`, so wie `build.mjs` das ws-Skript baut.
* **a5** = base + A5a–h + `FFclr`.

Beide wurden mit `node --check` geprüft und in einer vm wie in `tests/node_chunks.cjs` geladen, dann mit `Qn(c)` gebaut.
Für die Kategorien wurden alle Platzierungsaufrufe gekapselt (`put`/`wr` nach Modellname, `tree` nach Typ, `Vr`, `Gr`, `Hr`, `qa` …). Gezählt wurden die Vertices pro oberstem Aufruf; der Schwerpunkt wurde mit `nearest` auf s/lat abgebildet.

**(a)** 67/67 Chunks liefen in beiden Varianten ohne Exception und mit 0 NaN in Statik und Vegetation. `FFclr`-Aufrufe beim Laden: 0.

**(c)** **63 Chunks sind bit-gleich**: MD5 über Vertex- und Indexpuffer, Zahlen, Slices und LOD-Liste. Verändert sind nur die Chunks 44–47. Chunk 48 ist identisch.
Summe über alle Chunks:
* Statik: 9 067 230 → 8 986 805 V (−80 425), 4 215 761 → 4 169 883 D (−45 878)
* Vegetation: 7 609 564 → 7 454 440 V (−155 124), 3 804 782 → 3 727 220 D (−77 562)

**(b)** Verluste je Chunk. Sp. = Statik-Vertices, Veg. = Vegetations-Vertices, in Klammern die Zahl der Objekte.

| Chunk (s) | gesamt Statik V / D | gesamt Veg. V / D | Masten | Leitungen | Ja-Objekte | Bäume (1/14/15/18) | Büsche/Blumen | Gras | Felsen |
|---|---|---|---|---|---|---|---|---|---|
| 44 (5280–5400) | −560 / −280 | 0 | – | −560 (10 Drähte, Feld 5382→5428) | – | – | – | – | – |
| 45 (5400–5520) | −33 100 / −18 515 | −59 052 / −29 526 | −6 626 (2) | −1 120 (20) | −16 077 (16) | Sp. −1 644, Veg. −7 588 (14) | Sp. −7 516, Veg. −36 904 (373) | Veg. −14 560 (1 169) | −117 (3) |
| 46 (5520–5640) | −8 465 / −3 985 | −1 428 / −714 | −6 626 (2) | −1 680 (30) | – | Sp. −98, Veg. −324 (1) | Sp. −61, Veg. −720 (10) | Veg. −384 (31) | – |
| 47 (5640–5760) | −38 300 / −23 098 | −94 644 / −47 322 | −9 939 (3) | −1 680 (30) | −9 655 (8) | Sp. −2 748, Veg. −7 344 (17) | Sp. −12 604, Veg. −63 448 (661) | Veg. −23 852 (1 904) | −1 674 (13) |
| 48 (5760–5880) | 0 | 0 | – | – | – | – | – | – | – |

Ja-Objekte im Einzelnen (Statik-Vertices):
* Chunk 45: Trockenmauer 6× (−7 704), d3Tower (−3 901), outcrop 2× (−1 476), stump 3× (−1 368), dtCairn (−654), dtGrit (−520), kmPost 5500/5501 (−454)
* Chunk 47: Hütte `cabin` 5680 (−4 940, dazu 3 Sockel-Boxen −72), dtFeed (−1 315), dtGrit 2× (−1 040), stump 2× (−912), outcrop (−735), dtCamp (−641)

Pflanzen nach Typ, Summe 44–48 (Objekte; Statik / Vegetation V):
* Typ 21: 238 (−15 870 / −41 920)
* Typ 22: 413 (0 / −26 632)
* Typ 37: 172 (0 / −13 020)
* Typ 8: 98 (0 / −9 412)
* Typ 33: 107 (−4 311 / −8 120)
* Typ 35: 7
* Typ 3: 6
* Typ 23: 3
* Nadelbäume:
  * Typ 15: 18 (−2 302 / −7 076)
  * Typ 14: 6 (−976 / −3 280)
  * Typ 1: 5 (−538 / −4 900)
* toter Baum, Typ 18: 3 (−674 / 0)
* Gras:
  * Typ 4: 2 685 (Veg. −32 220)
  * `Gr`: 174 (−4 616)
  * Randbüschel `Hr`: 245 (−1 960)

Außerhalb der Zone ist pro Kategorie die Geometrie in allen fünf Chunks gleich geblieben. Die einzige Ausnahme sind zwei Randpflanzen, die je nach Bezugspunkt (Stamm oder Schwerpunkt) in oder außerhalb der Zone zählen.

**(d)** Unverändert, Zahl und Geometrie, in den Zonen liegend:
* `guardrail`: 30/30/30/26/24 Stücke in den Chunks 44–48, davon 44 in den Zonen
* `reflector`: 7 in den Zonen
* `railEnd` bei 5744
* flache Bankett-Flecken `$n`: 96

**Lichtpunkte (Job glows):** 1135 → 1133. Die beiden Lichter von dtCamp bei s 5648, lat +16 entfallen. Ohne A5d würden sie über dem leeren Platz schweben.

Die Zeiten aus Node-vm (dort sind Globals langsam) taugen nicht als Browser-Zahlen. Die Summe aller 67 Chunks war 532 s (base) gegen 540 s (a5), auf dem ausgelasteten Rechner also im Rauschen.

Nachvollziehen: `node --max-old-space-size=900 notes/A5_verify.mjs` prüft die Chunks 44–48 mit Aufschlüsselung (ca. 3–4 min). Mit `--all` werden zusätzlich alle 67 Chunks per Hash verglichen (ca. 15 min). Das Skript baut base/a5 aus den aktuellen Repo-Dateien nach `os.tmpdir()` und lässt das Repo unberührt.

---

## 6. Bewusst nicht geräumt / Grenzen

* **Leitplanken** (`guardrail`, `railEnd`), **Leitpfosten** (`reflector`), **Zäune/Brüstungen**: bleiben laut Auftrag.
  In den Zonen stehen nur Leitplanken auf der rechten Seite (−lat) und Leitpfosten links bei +5 m. Zäune gibt es dort keine.
* **Flache Bodenflecken** `$n` (Laub/Kies am Bankett, `Jn`) bleiben. Sie liegen unter Fahrbahnhöhe und ragen nicht ins Deck.
* **Laternen**: In den Zonen gibt es keine (Lücke s 2828–6796), deshalb kein Patch.
  Wandert ein Stunt in einen Bereich mit Laternen, wäre der Ort die Bedingung `p(g[a][0])&&"signal"!=g[a][3]` in `Qn` (38300) und für die Lichtpunkte die Schleife in `Wa` (35219). Das ist ungetestet und nicht im JSON.
* **Hochspannungsmasten `pylon`, Schuppen- und Turm-Lichter** (`_a`/`Ha`), **Hecken `Qr`, Palmkübel `Zr`, Feldreihen `Sr`, Totholz `Ar`, Rinne `Yr`**: kommen in den Zonen nicht vor und sind nicht gepatcht.
  Bei `pylon` müsste auch das Feld zum nächsten Ja-pylon (38424) geprüft werden, sonst hängt die Leitung ins Leere.
* **main.js** liest `Ja` nur für die Rotoren von Windrad und Windpumpe (`rotors`, main.js 19665). In den Zonen gibt es keine. Ein geräumtes Windrad hätte aber weiter einen Rotor.
  Die Kollision (`Rv`-Wandabstände in main.js) hängt nicht an diesen Objekten und bleibt unverändert.
* **Gelände**: Die Ausschlusskreise `kn` der geräumten Ja-Objekte bleiben. Das ist ohne Folgen, weil an diesen Stellen ohnehin nichts wachsen soll.
  Das Gelände unter der Hütte bleibt so, wie `we` es rechnet. A5 ändert keine Höhen.
* Hügel (`k:'hill'`) werden nicht geräumt.
