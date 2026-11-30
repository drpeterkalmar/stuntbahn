# A1 – Strecken-Kern von „Fast & Fable“ (ws.js 30895–32188 + Verwender)

Stand: Code-Archäologie, nur lesend. Zeilennummern = `ws.js` (prettier-Fassung von `ws.min.js`), bzw. `main.js` wo vermerkt.
Belege per Node (vm-Laden von `ws.min.js`) und per Scope-Analyse (acorn + eslint-scope über ws.js/main.js: alle globalen
Referenzen mit Zeile + umschließender Funktion). Daten-Nebenprodukte: `notes/track_probe.mjs` (Lade-/Abfrage-Skript),
`notes/A1_scan10.tsv` (alle 10 m: Geometrie, Breite, Flags, Wand-/Geländeabstände).

## 0. Kurzfazit

* Hauptschleife: **E = 7980 m**, **k = 3991** Stützpunkte à **DS = 2 m** (Index k−1 = Duplikat von 0). 72 Segmente (7840 m) + 140 m automatisches Hermite-Schließstück (ab `q.cn` = 7840).
* Mittellinie = integrierte, geglättete Krümmungs-/Steigungsfolge aus der Segmentliste `d` (30940). **Keine Querneigung** (kein Bank-Wert irgendwo); nur 4 cm Dachprofil + Bankett-Abfall, Wagen-Rollwinkel rein optisch.
* +lat = **links** in Fahrtrichtung +s, κ > 0 = **Linkskurve** (per Node verifiziert); Kurs dreht netto genau +2π (linksherum).
* Gerade + eben + frei (keine Brücke/Abzweig/Kreuzung) **≥ 200 m gibt es praktisch nicht**; beste Kandidaten: PALM BOULEVARD West-Ende **≈ 2660–2862** (0 %, R ≥ 510 m) und RIDGE CREST→DESCENT **≈ 5578–5772** (−1…−2.6 %, R ≥ 530 m). Lange gerade+ebene Stücke sind nur die Brückendecks (1018–1636, 6964–7316).
* Viele Funktionen enthalten **absolute s-Meter** (v. a. s < 1640, Nebenstraßen-Ankerpunkte, Objektlisten) und `main.js` hat mit `Rv` eine **an k gekoppelte** Wandabstands-Tabelle → Segmentlängen nicht ändern, Stunts besser „in place“ (Höhe/Overlay) einbauen.

## 1. Datei-/Ladestruktur (korrigierte Annahmen)

* `ws.js` Z. 1–30893: Modul `t` (Fahrzeug-Mesh-Generator, IIFE), Z. 30894 `module.exports` (in Node landet dort `r`). **Ab 30895 globale Skript-Ebene**: Strecke, Gelände, Objekte, Worker-Jobs `Ko` (43781: "road", "land", "chunk", "br", "far" …), Worker-Start `tf()` (43849, nur wenn `importScripts` existiert).
* `ws.min.js` ist byte-gleich mit `<script id="ws">`, `main.min.js` mit `<script id="js">` in `unpacked/index.html`. Beide laufen im Hauptthread im **selben globalen Namensraum** (keine Top-Level-Namenskollision, geprüft) → main.js ruft `P`, `at`, `pt`, `K`, `Y`, `X`, `O`, `W`, `_` … direkt. ws läuft zusätzlich als Blob-Worker (Meshes). Änderungen an der Strecke müssen also in **ws.min.js** passieren (gilt dann für Physik *und* Worker-Meshes).
* Textfallen: `function P(`, `function at(`, `function X(`, `function rt(`, `function Dt(`, `var d=[[`, `var Nt=[` kommen im Modul `t` zusätzlich lokal vor → nur die unten (§8) gelisteten, geprüft eindeutigen Schnipsel verwenden.
* Physikzustand (main.js 10054, 10693): **nicht s**, sondern `t.D` (gefahrene Distanz), `t.lat`, `t.v`, `t.yo` (Gier rel. Tangente), `t.va` (Geschwindigkeitswinkel rel. Tangente), `t.bp/t.bu` (Seitenstraße+Position). `s = Ih(t) = lt(G.a + G.dir·D)` bzw. `ot[bp−1].s0 + bu`. Rennen können **rückwärts** (`G.dir = −1`, Event-Flag „REVERSE“) und **gespiegelt** („MIRROR“, `G.o.mir` dreht Lenkung) laufen. Vertikal gibt es **keinen Zustand** (kein Springen): Auto-y = Straßenoberfläche (`ny` 18195, `xy` 18258 via `He`, `_R` 22447).

| Annahme (Auftrag) | Befund |
|---|---|
| `P(s)` → [x, y, z, heading, κ] | ✓ (31266); lineare Interpolation der 2-m-Arrays |
| `at(s, lat)` → [x, y, z, heading] | ✓ + optionaler 3. Parameter dy (31282); flacher Querschnitt (y = Mittellinie) |
| `pt(s)` halbe Fahrbahnbreite | ✓ (31286), inkl. Nebenstraßen (`ot[i].hw` = 3 bzw. 4.1) |
| `ht/vt/lt` | ✓ Höhe/κ/Wrap; `lt` mappt zusätzlich Seitenstraßen-s jenseits ihrer Enden auf die Hauptschleife |
| `b,x` Mittellinie, `g` Höhe | ✓, aber Arrays enthalten **ab Index k auch die Seitenstraßen** (Länge 5221) |
| `A,R` Tangente | ✓ präziser: `A = cos w = dz/ds`, `R = sin w = dx/ds`, nur Hauptschleife, nur für `Dt` |
| `k` Anzahl, `E` Länge | ✓ k = 3991 (inkl. Duplikat-Endpunkt), E = (k−1)·DS = 7980 |
| `ot` ab `et`=1e7, je Ast 1e5 | ✓ genau `s0 = 1e7 + 2e4 + 1e5·i` (31896) |
| `q` benannte Positionen | ✓ = Segment-**Start vor Glättung** (+ `q.cn`) |
| `Dt(x,z)` Geländehöhe | teilweise: Basisgelände mit Straßeneinbettung; **vollständig** ist `hr(x,z)` (32137, + Seitenstraßen + Tunnelhügel), für Objekte `we(x,z)` (39504) |

Koordinaten: y oben; Vorwärts = (sin h, cos h) in (x, z); +lat-Richtung = (cos h, −sin h). Linke/rechte Seite gilt für Fahrtrichtung +s (G.dir = +1). Lenkung links → `a.st > 0` → lat wächst (main 12745ff.); Querverkehr an der Kreuzung fährt rechts → Rechtsverkehr.

## 2. Tabelle Top-Level 30895–31400 (+ Kern bis 32188)

„ws n×/main n×“ = Anzahl globaler Referenzen (Scope-Analyse), danach wichtige Verwender `Funktion:Zeile`.

### 2a. Konstanten & Hilfsfunktionen
| Name | Zeile | Wert / Signatur → Rückgabe | Bedeutung | Verwender |
|---|---|---|---|---|
| `DS` | 30895 | 2 | Stützpunktabstand (m) | ws 32×; main `aT`:20938 |
| `f` | 30896 | 120 | Chunk-Länge entlang s für Szenerie (`Ma=ceil(E/f)`=67, 34955) | ws `Xn/Qn/yr`; main 19× (Chunk-Streaming `tA`,`Sk`,`OS`…) |
| `i` | 30897 | 6.3 | Grundniveau flaches Land (Flats/Docks liegen auf 6.3) | IIFE 31385 (z-Klemme i+0.6), `Dt` 31484/85 |
| `SJ` | 30898 | 825 | s der Kreuzung THE JUNCTION (Querstraße) | ws 96×; main `Xw`,`TT`,`yR`,`aL` (Shader `uRd.x`) |
| `SB` | 30899 | 1014 | Beginn Brückendeck 1 (HARBOR BRIDGE) | `B`,`O`,`W`,`Ua`,`Qn`; main `rk`, `aL` (`uRd.y`) |
| `s` | 30900 | 890 | Ende der Leitpfosten-Reihe `ba` (35152) | nur 35152 |
| `c` | 30901 | 926 | **unbenutzt** (`K` nutzt Literal 926) | – |
| `l` | 30902 | 150 → **31697: `l = 6.4`** | nach Überschreiben: Tunnel-Lichthöhe RIDGE TUNNEL | `Ua`:35194; main `mk`:19139, `YE`:19997 |
| `u` | 30903 | 1330 | Ende Hafenwasser unter Brücke 1 (≈ PORT VIADUCT 1340) | `V`, `To` |
| `h(seed)` | 30904 | → `fn()` ∈ [0,1) | mulberry32-PRNG | ws 25×, main `Nv`,`Iv`,`xp` |
| `v(a,b,t)` | 30911 | a+(b−a)t | lerp | überall |
| `clamp(x,lo,hi)` | 30914 | | Klemmen | ws 36×, main 168× |
| `p(e0,e1,x)` | 30917 | 0…1 | smoothstep (auch fallend, wenn e0>e1) | ws 201×, main 59× |
| `h2(x,y)` | 30920 | [0,1) | sin-Hash | ws/main Deko |
| `vn(x,y)` | 30924 | [0,1) | Value-Noise | `fbm`,`Vt`,`ar`… |
| `fbm(x,y)` | 30931 | ≈0.03…0.97 | 4-Oktaven-Noise | `Dt`,`Vt`,`he` |
| `C(tab,s)` | 31031 | Wert | stückweise linear in `[[s,val],…]`, Enden geklemmt | `X`,`bt`, IIFE 31383 |
| `m(len,deg,slope,name)` | 31014 | `[len, deg·π/180/len, slope, name]` | Segment-Konstruktor (Winkel→κ) | nur in `d` |

### 2b. Daten-Arrays
| Name | Zeile | Inhalt |
|---|---|---|
| `d` | 30940–31013 | **Segmentliste**, 72 Einträge `[Länge m, κ rad/m, Steigung dy/ds, Name?]`; 0–20 roh, 21–71 via `m()`; Namen → `q` |
| `b,g,x,w,y` | 31017–31021 | je Stützpunkt: x, **Höhe**, z, heading w, κ. 0…k−1 Hauptschleife, ab k Seitenstraßen (`ot[i].o` Offset) |
| `k`,`E`,`F` | 31022/23/30 | 3991 / 7980 / 3920 (Samples aus `d`, = q.cn/DS) |
| `A,R` | 31024/25 | cos w, sin w (Hauptschleife) – nur `Dt` |
| `L,S` | 31026/27 | Gelände-Querneigung links (`C(D,s)`) / rechts (`C(N,s)`) je Sample – nur `Dt` |
| `z` | 31028 | Gelände-Basishöhe an der Mittellinie: `g`, aber für s>850 `v(min(g, i+0.6), g, dt(s))` → im Flachland (dt=0) Gelände ≤ 6.9 m, auch wenn Straße höher liegt (31385) |
| `q` | 31029 | dn 1640, dk 1800, bv 2208, fl 2868, h1 4460, cr 5280, h2 6800, rp 6830, b2 6960, ld 7320, g 7380, cn 7840 |
| `D`, `N` | 31036 / 31053 (+31350–31378) | Gelände-Querneigung (dy/dlat) **D = links (+lat), N = rechts (−lat)**; 0–740 absolut, Rest q-relativ |
| `O` | 31162 | **Brücken-Dehnfugen** `[s0, Abstand, Anzahl]`: alle 50 m ab SB bzw. q.b2+44, Einzelfugen SB−6, q.dn, q.b2−4, q.ld+4 → main Straßen-Shader (`Si` 6390 → GLSL `ej`) und `CT` 21597 (Fugen-Sound) |
| `U` | 31170 | 5 = Bohlen-/Fugenabstand DOCK ALLEY (kd 2) → main `CT`, Shader `xi` 6285 |
| `W` | 31171 | Fenster `[s0,s1,±]` für breite Mittellinien-Markierung (`cu` im Shader, main `zi` 6401) |
| `_` | 31179 | Mittellinien-Offsets [normal in/out, Brücke in/out, breit in/out] = 0.045/0.145/0.07/0.2/0.55/0.7 m (main `Pi` 6406) |
| `et,ot,ft,st,ct` | 31245–31249 | 1e7 (s-Basis Seitenstraßen), Liste Seitenstraßen, 3 (hw Seitenstraße), 4.1 (hw Tunnelstraße kd 4), 2.64 (Zusatzbreite Tunnel-Überleitung) |
| `wt`,`yt`,`kt`,`Et`,`At` | 31388–31395 | Kreuzung: Eckradien `[[12.5,17,7.5],[12.18,15.875,6.375]]`, Querstraßen-Ausdehnung [−300, 340] m, Frame-Cache, letzte `Rt`-Koordinaten (Et = entlang Querstraße/+lat, At = entlang Hauptstraße) |

### 2c. Strecken-Funktionen (Hauptteil)
| Name | Zeile | Signatur → Rückgabe | Bedeutung / Logik | Verwender (Auswahl) |
|---|---|---|---|---|
| `I(s)` | 31062 | bool | **Brückendeck** (1004, q.dn) ∪ (q.b2, q.ld): Gelände wird *nicht* an Straße angeböscht (`Dt` 31489 return), Auto-Pose ohne Geländemischung | ws `Dt`,`ur`,`He`…16×; main `ny`:18219, `mk`, `wk`, `Tk`, `_R`:22471 |
| `B(s)` | 31065 | 0…1 | Deck-Gewicht (SB−10→SB−2 rauf, q.dn±4 runter; q.b2−8→q.b2, q.ld→q.ld+8) → Straßenmesh-Profil/Flag (`te` 39092), kein Dachprofil (`He`) | main `TT`,`DT`:21633, `bR`,`yR`, Audio `loop`:23709 |
| IIFE | 31068–31161 | – | **Aufbau der Mittellinie** (§3) | – |
| `V(s)` | 31180 | 0…1 | Wasser unter Brücke (992…u=1330; q.b2+6…q.ld−6) → `Dt` zieht Gelände auf −7 | `Dt`, Vegetation `An/Pn/Qn/je`; main `wT`:21483 |
| `K(s)` | 31183 | 0…1 | **Brückengeländer-Zone** (918/926…q.dn+92/100; q.b2−30…q.ld+30) → seitl. Grenze pt+0.15−a | main `fv`:10397, `vv`:10434 (Rv-Klemme), `gW`, `mk`, `wk`, `eT` |
| `Y(s)` | 31186 | 0…1 | **Mittelleitplanke** (930/944…q.dn+106; q.b2−36…q.ld+36) → Autos bleiben auf ihrer Seite (±Y·(0.4+a)) | main `fv`:10398, `gW`, `Iv` (KI-Spur), `eT` |
| `X(s,side)` | 31189 | bool | **Leitplanke** (side −1 = rechts/−lat, +1 = links): s<900 aus Listen `Xa`(rechts)/`Qa`(links) 35430; sonst `dt>0.6` und Querneigung `C(N bzw. D) < −0.08` (abfallendes Gelände); 0 an Abzweigen | ws Platzierung `Qn`:38307 (Modell bei ±(pt+1.15)); main `fv`/`gW` (Grenze pt+1.05−a statt pt+1.4) |
| `ZF(s)` | 31192 | 0…1 | Farmland-Zone THE FLATS (q.fl−30…q.h1+30) | `rt`,`Mt`,`bt`, Vegetation |
| `ZC(s)` | 31195 | 0…1 | RIDGE-CREST-Zone (q.cr−40…q.cr+520) | Vegetation/Farbe `he` |
| `Z(s)` | 31198 | 0…1 | Nordbrücken-/Back-Road-Zone (q.h2−150…q.b2+40, q.ld−40…q.g+140) | `Mt`,`bt`, Vegetation |
| `J(s)` | 31204 | 0…10 | Zonen-/Biom-Index: 0 Start (s<110 ∨ s>E−90), 1 <770, 2 <q.dk, 3 <q.bv, 4 <q.fl−60, 5 <q.h1−30, 6 <q.cr−30, 7 <q.cr+470, 8 <q.h2−110, 9 <q.g+30, 10 | `tt`, `Qn` (Vegetationstabellen `Rn[J]`) |
| `tt(s)` | 31230 | 0/1 | bebaut: J 2–4 oder J 5 ≤170 m an Scheune/Diner/Tankstelle/Silo (`Ja`) | Objektfilter 37233, Schilder `Ye` |
| `rt(s,side)` | 31237 | bool | **Zaun** (s<900: nur rechts aus `$a`; sonst ZF>0.6) | `Qn`:38312 (bei ±(pt+2.1)) |
| `nt(s,lat)` | 31240 | 0…1 | Hafenbecken rechts der DOCKS (s q.dk+14…+262, lat −70…−300) → Wasser | `Dt`, `To` |
| `lt(s)` | 31250 | s | Wrap auf [0,E); Seitenstraßen-s außerhalb [s0, s0+L] → Hauptschleife (vor a / nach b) | ws 11×, main 41× (`Ih`,`Bh`…) |
| `ut(s)` | 31259 | Index (float) | Hauptschleife `clamp(lt/DS,0,k−1.001)`, Seitenstraße `o + (s−s0)/ds` | `P`,`ht`,`vt` |
| `P(s)` | 31266 | [x,y,z,h,κ] | Rahmen an s | main 38× (`zv`:10697, Steigung 10856, `ny`, `Yh`…) |
| `ht(s)` | 31272 | y | Höhe Mittellinie | `Dt`,`ar`,`He`; main `Zh`,`eT` |
| `vt(s)` | 31277 | κ | Krümmung | Schilder 35787ff.; main `qv` (Kurvengeschw.), `Iv` (KI) |
| `at(s,lat,dy)` | 31282 | [x,y,z,h] | `[x+cos h·lat, y+dy, z−sin h·lat, h]` | ws 129×, main 47× |
| `pt(s)` | 31286 | hw | `v(3.7,8,p(SJ+4,SJ+38))`; >q.fl−60 → 4.1; >q.h2−40 → 8; >q.ld+30 → 3.7; +6·(1−p(66,106)) Startbereich; +6·p(E−70,E−20) | ws 131×, main 37× |
| `dt(s)` | 31296 | 0…1 | „Hügeligkeit“: s<900 `1−p(560,760)`, sonst Ridge (q.h1…q.h2) ∪ Back Road (ab q.g) → Geländerauschen, z-Klemme, Leitplanken | `X`,`Dt`, Vegetation; main `wT`, `aL` (envOcc) |
| `nearest(x,z)` | 31302 | [s, lat, idx] | grobe Suche jedes 4. Sample + ±4 Verfeinerung, nur Hauptschleife | ws 32×, main `Zh`,`Vk`,`aT`,`yR` |
| `mt(s)` | 31318 | 0…1 | Fels-Böschung **links** s 206–326 (`Dt` +2.3 m Wall, Felsen in `Qn`) | `Dt`,`Qn`,`he` |
| `Mt(s,side)` | 31321 | 0…1 | Wiesen-/Pflege-Grün-Gewicht für Geländefarbe | nur `he`:39310 |
| `bt(s,side)` | 31324 | 0…1 | **Straßengraben** (ab q.fl+10, nicht an Abzweigen/Einfahrten `rn/an`) → `Dt` −0.3 m bei 3.3 m neben Rand | `Dt`:31499, `Jn` |
| `gt(s)` | 31338 | m | Abstand zum nächsten Zebrastreifen PALM BOULEVARD (q.bv+13.5 + n·310, n=0..2 → 2221.5/2531.5/2841.5) | `Dt` (Bordsteinabsenkung), `te` (Flag −2) |
| `xt(s)` | 31342 | bool | Bordstein/Gehweg (SJ+16…1004, q.dn+96…q.fl−60) | `Dt`,`te`,`Qn`; main `DT`,`bR` |
| IIFE | 31345–31387 | – | ergänzt `D/N` q-relativ, baut `A,R,L,S,z` | – |
| `Tt()` | 31396 | Frame | Kreuzungsrahmen an `at(SJ,0)` | `Rt`,`Lt`,`St`,`qn` |

### 2d. Kern 31400–32188 (kurz)
`Rt(x,z,a,n)` 31403 in Querstraßen-Korridor? (setzt Et/At) · `Lt` 31409 Querstraßen-lokal→Welt · `St(t)` 31413 Höhenprofil Querstraße (+18.2 m links / +9.1 m rechts) · `zt/Pt/qt` 31422–31435 Eck-Bordstein/Oberfläche Kreuzung · `Ft` 31436 Ausgabe von `Dt` (s, lat, |lat|, Seitenstraßen-Info) · `Ct` Cache · **`Dt(x,z)` 31438** Basisgelände (Shepard-Mittel über jedes 8. Sample von z + Querneigung·lat, fbm-Rauschen×dt, Wasser −7, Böschung zur Straße mit Breite 9+1.5·Δh, Bordsteine, Gräben; bei `I(s)` ohne Böschung) · `Nt` 31502 Seitenstraßen-Definitionen · `It/Bt` Ausgabe-Arrays · `Ot/Ut/Wt/jt/Yt/Xt/Qt` RIDGE-TUNNEL-Hügel & Tunnel · `_t,Ht,Gt` Tunnelstraßen-Geometrie · `Vt` 31649 Hügel über Tunnel · `Kt,$t,Zt,Jt,tr` Tunnel-Logik · `rr` 31829 nächster Punkt in Index-Bereich · **`ar(i,def)` 31844 baut Seitenstraße i, hängt sie an b/g/x/w/y an** · `nr/er` 32030/35 Seitenstraßen-s → Hauptschleifen-s (Fortschritt) · `or(s)` 32040 Abzweig-Mündungszone · `fr/ir/cr` Tunnelmündungen · `lr/ur` 32093/105 Seitenstraßen-Einbettung · **`hr(x,z)` 32137 = Bodenhöhe** · `vr` Mündungs-Fit (main Shader `Ti`) · `pr` Vertexpuffer · 32167 `Nt.forEach → ot.push(ar(..))`.

Seitenstraßen (`ot`, per Node): 0 FOREST PASS kd0 a=4690 b=5110 L=201.7 · 1 FIELD CUT kd1 4150→4650 L=299.7 · 2 DOCK ALLEY kd2 1836→2396 L=439.2 · 3 QUARRY CLIMB kd3 7420→7760 L=231.7 · 4 RIDGE TUNNEL kd4 2893→6580 L=630.1 · 5 RIDGE TUNNEL kd4 6380→3080 L=643.4. Mündungszonen (m0/m1, Hauptschleifen-s): 4690–4704/5093–5110, 4150–4168/4630–4650, 1836–1861/2371–2396, 7420–7438/7742–7760, 2893–2924/6552–6580, 6380–6423/3050–3080.

## 3. Mittellinie, Höhe, Querneigung, Breite

**Erzeugung (IIFE 31068–31161):**
1. 31073–31076: je Segment `n = round(len/DS)` Samples; κ → Array `a`, Steigung → `n`; `q[name] = Startindex·DS`.
2. 31091: Box-Glättung (Funktion `o` 31077, Fenster 2r+1, Ränder geklemmt): κ `o(o(a,6),5)` (≈ ±22 m), Steigung `o(o(n,8),8)` (≈ ±32 m). → Geraden in `d` werden effektiv an jedem Ende ~22 m kürzer.
3. 31092–31102: Start x=0, y=52, z=0, heading 0.35. Je Sample push (b,g,x,w,y), dann `heading += κ·DS; x += sin(h)·DS; z += cos(h)·DS; y += slope·DS`.
4. 31103–31147 Schließstück: kubische Hermite-Kurve (xz) vom Ende (Richtung M) zurück zu (0,0) mit Richtung 0.35, Tangentenlänge 1.25·|Ende|; 600 Unterschritte, auf DS neu abgetastet; Höhe Hermite von Endhöhe/Endsteigung auf 52 m mit Steigung −0.01; κ = Δheading/DS. `q.cn = F·DS = 7840`, Länge 140 m.
5. 31148–31160: `k = b.length`, `E = (k−1)·DS`; letzter Punkt = (0,52,0), heading 0.35+2π; κ des Schließstücks 3× geglättet; `y[k−1]=y[0]`.
6. 31345–31387: `A,R,L,S,z` für `Dt`. 32167: Seitenstraßen werden **hinten an dieselben Arrays** angehängt (`ar`).

**Segmente** (`d`, s0 = Start vor Glättung, L in m, L/R = Links-/Rechtskurve mit Gesamtwinkel und Radius):
```
 #    s0    L Geometrie       Steig q    │  #    s0    L Geometrie       Steig q
 0     0   40 L11.5° R200       -1%      │ 36  3580  140 R73.1° R110        0%
 1    40   56 L37.7° R85      -6.4%      │ 37  3720   80 gerade             0%
 2    96   36 gerade          -6.4%      │ 38  3800  150 L72.8° R118        0%
 3   132   46 R32.9° R80      -6.4%      │ 39  3950   30 gerade             0%
 4   178   56 L20.1° R160     -6.4%      │ 40  3980  100 R60.8° R94         0%
 5   234   46 L69.4° R38      -6.4%      │ 41  4080   70 gerade             0%
 6   280   46 gerade          -6.4%      │ 42  4150   60 R32.8° R105        0%
 7   326   30 R28.6° R60      -6.4%      │ 43  4210  230 L144.5° R91        0%
 8   356   46 L8.8° R300      -6.4%      │ 44  4440   20 gerade             0%
 9   402   60 L101.1° R34     -6.4%      │ 45  4460  150 L40° R215          5% h1
10   462   52 gerade          -6.4%      │ 46  4610  120 R70° R98           6%
11   514   26 L16.6° R90      -6.4%      │ 47  4730  100 gerade             6%
12   540    8 R5.7° R80       -6.4%      │ 48  4830  140 L150° R53        5.5%
13   548   38 R27.2° R80     -5.56%      │ 49  4970  120 gerade             5%
14   586  164 gerade         -5.56%      │ 50  5090   90 R80° R64           4%
15   750   28 R13.4° R120    -5.56%      │ 51  5180  100 gerade             3%
16   778   26 R12.4° R120        0%      │ 52  5280  300 L60° R286          0% cr
17   804   54 gerade             0%      │ 53  5580  200 gerade            -2%
18   858   60 L13.8° R250      3.6%      │ 54  5780  120 R50° R138       -3.9%
19   918  100 gerade           3.6%      │ 55  5900  120 L70° R98        -3.9%
20  1018  622 gerade             0%      │ 56  6020   60 gerade          -3.9%
21  1640  160 gerade          -3.6% dn   │ 57  6080  110 R79° R80        -3.9%
22  1800  220 gerade             0% dk   │ 58  6190   60 gerade          -3.9%
23  2020  188 L90° R120          0%      │ 59  6250  130 L69° R108       -3.9%
24  2208  300 gerade             0% bv   │ 60  6380   60 gerade          -3.9%
25  2508   80 R12° R382          0%      │ 61  6440  140 R50° R160       -3.9%
26  2588   80 L12° R382          0%      │ 62  6580   60 gerade          -3.9%
27  2668  200 gerade             0%      │ 63  6640  160 R60° R153         -2%
28  2868  200 R30° R382          0% fl   │ 64  6800   30 gerade             0% h2
29  3068   72 gerade             0%      │ 65  6830  130 gerade          4.46% rp
30  3140  130 L56° R133          0%      │ 66  6960  360 gerade             0% b2
31  3270   20 gerade             0%      │ 67  7320   60 gerade             0% ld
32  3290  140 R71.6° R112        0%      │ 68  7380  120 R40° R172        6.6% g
33  3430   30 gerade             0%      │ 69  7500  160 L130° R71        7.5%
34  3460  100 L85.3° R67         0%      │ 70  7660  100 gerade           7.5%
35  3560   20 gerade             0%      │ 71  7760   80 R60° R76         7.5%
```
(+ Schließstück 7840–7980, Hermite.) Höhe: max 52.0 m (Start/Ziel), min 6.3 m (Kreuzung/Flats/Docks); Brückendeck 1 = 12.06 m, Brücke 2 = 12.4 m. Engster Radius 34 m bei s≈424.

**Höhe:** ausschließlich aus den Segment-Steigungen integriert (kein Höhenprofil separat). Gelände wird in `Dt` an die Straße angeböscht (Ausnahme `I(s)`); `z`-Klemme sorgt im Flachland dafür, dass erhöhte Straße einen Damm bekommt (z. B. Nordbrücken-Rampe s 6860: g = 7.9, z = 6.9).

**Querneigung: keine.** `P` hat keinen Roll-Wert, `at()` setzt alle Querpunkte auf Mittellinienhöhe. Nur:
* Dachprofil/Bankett im Straßenmesh `te()` 39094–39099: Querpunkte ±(hw+1.3), ±(hw+0.8), ±hw, 0 mit Δy −0.34/−0.06/0/+0.04 (auf Brücken (B>0.3) und |s−SJ|<17 flach, dort ±(hw+0.6)).
* `He(s,lat)` 41385 (Rad-Aufstandshöhe, main `xy`): ht + 0.04·(1−|lat|/hw); jenseits Rand −0.075·o …−0.34 bei 1.3 m, dann Gelände.
* main `ay()` 18192: 4 cm Wölbung für die Kamera-/Autopose; `ny` 18235 Rollwinkel `clamp(−cv²·κ·0.0035 − …, ±0.09)` = reine Karosserie-Neigung.
* Physik: nur Längsneigung, `(P(e+1.4)[1]−P(e−1.4)[1])/2.8·zl` (main 10856, nur Spieler).

**Breite:** `pt(s)` (s. Tabelle). Effektive Werte: 9.7 bei s=0 (Startbereich), 3.7 Hill Road, 8 ab ≈863 (nach Kreuzung, inkl. Brücke 1, Docks, Boulevard), 4.1 ab 2808→2888 (Flats/Ridge/Descent), 8 ab 6760→6840 (Nordbrücke), 3.7 ab 7350→7430. Fahrbare Grenze (main `fv` 10391/`gW` 10481): pt+1.4 (offen), pt+1.05 (Leitplanke `X`), pt+0.15 (Brückengeländer `K`), Mitte (Leitplanke `Y`) und Wandabstände aus `Rv` (main 10674, dekodiert in `vv`/`gE`).

## 4. Kennzahlen (Node)
E = 7980 · k = 3991 · F = 3920 · b.length = 5221 · Netto-Drehung (w[k−1]−0.35)/2π = 1.0000 · `ot`-s0: 10 020 000 + 100 000·i · `Ma` = 67 Chunks · `Rv[0]`-Länge 7980 = 2 Seiten × 3990 (= k−1) Samples.

## 5. Stunt-Kandidaten (Scan alle 2 m, `A1_scan10.tsv`)
Ausschlüsse: Brückenzonen (I, B>0, K>0 oder Y>0 → 918…1746, 6924…7356), Kreuzung |s−SJ|<60, Start/Ziel s<150 ∨ s>E−150, Abzweig-Mündungen m0/m1 ± 30 m. Kriterium „streng“ (R ≥ 1000 m, |Steigung| ≤ 1 %, ≥ 200 m): **kein Treffer**.

| # | s-Intervall | Ort | Geometrie | Breite hw | Konflikte / Umfeld |
|---|---|---|---|---|---|
| 1 | **2660–2862** (Seg. 27 2668–2868) | PALM BOULEVARD West-Ende | R ≥ 510 (2672–2862 R ≥ 1000), 0 %, y = 6.3, Sehnenabw. 0.15 m | 8 → ab 2808 Verjüngung auf 4.1 (bei 2862: 5.1) | Bordstein bis 2808; **Zebrastreifen+Ampel 2841.5** (`Co[3]`, `gt`); Verkehrszone `Kl[0]` bis 2798; Wandabstand ≥ 2.1 m beidseits; danach Kurve „fl“ |
| 2 | **5578–5772** (Seg. 53 5580–5780) | RIDGE CREST → THE DESCENT | R ≥ 532, −0.9…−2.6 %, y 47.2→43.4 | 4.1 (8.2 m Fahrbahn) | Leitplanke rechts (−lat) ~85 %, Gelände rechts fällt (N≈−0.17), links steigt (D≈+0.08); Graben links (`bt`); Wandabst. rechts 1.0 / links 2.0 m |
| 3 | 2220–2340 (Seg. 24 „bv“) | PALM BOULEVARD | gerade, 0 % | 8 | nur 120 m frei: DOCK-ALLEY-Mündung 2371–2396; Zebrastreifen 2221.5/2531.5; Bordstein, Verkehr |
| 4 | 1892–2006 (Seg. 22 „dk“) | THE DOCKS | gerade, 0 % | 8 | 114 m; davor DOCK-ALLEY-Start 1836–1861, Hafenbecken rechts |
| 5 | 6810–6924 (Seg. 65 „rp“) | NORTH BRIDGE Rampe | gerade, +4.5 % | 6.8–8 | 114 m, Damm (z-Klemme), danach Brücke |
| 6 | 600–736 (Seg. 14) | THE HILL ROAD | gerade, −5.6 % | 3.7 | 136 m, schmal, Leitplanken (Xa/Qa) |
| 7 | 4986–5072 / 4740–4820 | THE RIDGE | gerade, +5…6 % | 4.1 | < 90 m |
| B1 | Deck 1018–1636 (Gerade gesamt 926–2006 = 1080 m, Δheading 0.4°) | HARBOR BRIDGE / PORT VIADUCT | gerade, 0 %, y = 12.06 | 8 | **Brücke**: `I/B/K/Y/V`, Mittelleitplanke, Geländer pt+0.15, Dehnfugen alle 50 m, Wasser bis 1330 |
| B2 | Deck 6964–7316 (Gerade 6810–7368) | NORTH BRIDGE | gerade, 0 %, y = 12.4 | 8 | wie B1, Wasser darunter |

Tunnel: Die Hauptschleife hat keinen Tunnel; RIDGE TUNNEL sind die Seitenstraßen 4/5 (Mündungen s. §2d).

## 6. Hart kodierte s-Werte (Auswahl, vollständig für den Kern)
| Wo | Zeile | absolute s (m) | relativ (wandert mit) |
|---|---|---|---|
| Konstanten | 30898–30903 | SJ 825, SB 1014, s 890, u 1330 | – |
| `I` / `xt` | 31062 / 31342 | 1004; SJ+16 | q.dn, q.b2, q.ld / q.dn+96, q.fl−60 |
| `B`, `O`, `W` | 31065/31162/31171 | SB (−10,−6,−22…) , SJ+19/49 | q.dn, q.fl, q.h2, q.b2, q.ld |
| `V` / `K` / `Y` | 31180/83/86 | 992, 1032, 1330 / 918, 926 / 930, 944 | q.dn, q.b2, q.ld |
| `X`, `rt` + Listen `Xa/Qa/$a` | 31189/31237, 35430–35443 | <900: [0,84],[146,372],[390,476],[636,700] (re.), [452,600],[664,800] (li.), Zaun [84,146],[476,636] | dt, D/N |
| `J` | 31204 | 110, 770 | E−90, q.* |
| `pt` | 31286 | SJ+4/+38, 66, 106 | q.fl, q.h2, q.ld, E−70/−20 |
| `dt` / `Mt` / `mt` | 31296/31321/31318 | 900, 560, 760 / 900, 640, 715, 735, 790 / 206, 230, 300, 326 | q.h1, q.h2, q.g |
| `D`/`N` | 31036/31053 | Stützstellen 0…740 | ab q.dn: q.h1, q.cr, q.h2, q.g, E−140, E |
| `z` | 31385 | 850 | – |
| `Dt` | 31438 | Gräben 70–300 (links), 600–745 (rechts); Querstraße SJ | q.fl (`bt`) |
| `nt`, `gt`, `bt` | 31240/31338/31324 | – | q.dk; q.bv+13.5+310n; q.fl, E−190/−150 |
| Kreuzung `Tt…qt`, `te`, `He` | 31396–31435, 39098, 41392 | SJ, SJ±17 | – |
| **`Nt` Seitenstraßen a/b** | 31502–31563 | 4690/5110, 4150/4650, 1836/2396, 7420/7760, 2893/6580, 6380/3080 | – |
| `Ot` Tunnelhügel | 31566 | Weltkoordinaten M, H (xz) | – |
| `ba` Pfosten, `Ua` Laternen | 35150, 35176 | 6…890; 20…, 940, 960 | q.fl, q.h2, q.ld, q.dn, q.bv, q.dk, q.b2, q.g |
| `Ja` Gebäude/Props | 35448ff. | 46 Einträge s 52…1640 | 13× SJ±… |
| `rn/an` Einfahrten, `En` Bäume | 35512, 37290/37515 | En 100…954 | q.h1, q.cr, q.g, q.fl, q.bv |
| `Co` Ampeln, `No` Autos | 43385, 43391 | No: 53, 202, 370, 622, 789… | SJ, q.bv+13.5/+323.5/+633.5 |
| `KEY/Lo/So` Intro-Kamera | 43288–43358 | s(t) 22…1866 | – |
| main `PLACES`/`Kl`/`Vl` | main 8829/8825/8824 | 110, 790, 1004, 1340 / 885 / Start a=70 | q.* |
| main Straßen-Shader | main 6419 | `step(700.,s)`, Fallback 7910 (=E−70), Querstraße s−2000, Tunnel s>8500/9000 | O, W, _, SJ/SB-Uniform |
| main `DT`/`yR`/`rk`/`aL` | 21545, 22204, 18944, 23483 | Abstand zu SJ (10/60), s 20/70, 520/600; SB−70/+20; Startlinie G.a−70/66 | q.dn, q.b2, q.ld |
| **main `Rv`** | main 10674 | 2×3990 Zeichen = Wandabstand je 2-m-Sample (`gE`: Index (s/2) mod 3990) | **an k gekoppelt** |

Folge: Segmente vor ≈1640 m verlängern/einfügen verschiebt fast alles; danach nur noch Absolutwerte (Nt-Anker, Rv, Objektlisten, Shader). Sicherster Weg: Segmentlängen unverändert lassen, Stunts als Höhen-Modifikation von `g` in einem bestehenden Intervall (Hook nach dem Aufbau) plus eigener Logik.

## 7. ws.min.js in Node laden
```js
import vm from 'node:vm'; import fs from 'node:fs';
const src = fs.readFileSync('ws.min.js', 'utf8');
const T = vm.createContext({});            // ohne module/document/postMessage: kein module.exports, kein Worker-Start
vm.runInContext(src, T);                   // voll: ~10 s, ~80 MB RSS
T.P(1200); T.at(1200, 3.5); T.pt(2760); T.E; T.q;
// schnell (~1 s, identische Arrays geprüft): nur Kern; 'var an,rn;' ersetzt das Hoisting später deklarierter Globals
const a = src.indexOf('var DS=2'), b = src.indexOf('var Mr=0,br=36');
const T2 = vm.createContext({});
vm.runInContext('var an,rn;' + src.slice(a, b), T2);   // X/rt/tt/Objekte/Za-Listen brauchen den Vollmodus
```
Skript: `node notes/track_probe.mjs [s …] | --scan 10 [--full]` (Ausgabe JSON bzw. TSV; Modul-Export `loadTrack`, `grade`, `flags`, `place`).

## 8. Einhängepunkte (jeder Schnipsel per Python `str.count` == 1 geprüft; Code-Block = 1:1 kopierbar)

**ws.min.js** (`ws.js`-Zeile · Zweck, darunter Schnipsel)
```
# 30895 Konstanten
var DS=2,f=120,i=6.3,SJ=825,SB=1014,s=890,c=926,l=150,u=1330;
# 30940 Segmentliste Anfang
var d=[[40,.005,-.01],
# 31012 Segmentliste Ende + m()
m(80,-60,.075)];function m(t,r,a,n){return[t,.0174533*r/t,a,n]}
# 31160 NACH Aufbau, VOR A/R/z, Dt-Cache, Seitenstraßen -> hier g[] (Höhen) ändern
y[k-1]=y[0]}();
# 31062 Brücken-Flag (keine Böschung)
function I(t){return t>1004&&t<q.dn||t>q.b2&&t<q.ld}
# 31065 Deck-Gewicht
function B(t){return Math.max(p(SB-10,SB-2,t)
# 31183 Brückengeländer
function K(t){return Math.max(p(918,926,t)
# 31186 Mittelleitplanke
function Y(t){return Math.max(p(930,944,t)
# 31189 Leitplanke
function X(t,r){return t>=et||r>0&&or(t)?0:t<900?Za(r<0?Xa:Qa,t)
# 31266 Rahmen
function P(t){var r=ut(t),a=0|r,n=r-a;return[
# 31272 Höhe
function ht(t){var r=ut(t),a=0|r;return v(g[a],g[a+1],r-a)}
# 31282 Weltpunkt
function at(t,r,a){var n=P(t);return[n[0]+Math.cos(n[3])*r,n[1]+(a||0),n[2]-Math.sin(n[3])*r,n[3]]}
# 31286 Breite
function pt(t){if(t>=et&&(t=lt(t))>=et)return ot[
# 31436 Gelände (Cache Ct!)
var Ft=[0,0,0,1e9,0,0,0],Ct=null;function Dt(t,r){
# 31502 Seitenstraßen-Defs
var Nt=[["FOREST PASS",
# 32167 Seitenstraßen-Aufbau
Nt.forEach(function(t,r){ot.push(ar(r,t)),4==r&&$t(),5==r&&Zt()})
# 32189 Ende Kern (Teil-Laden)
var Mr=0,br=36
# 39084 Straßenmesh (Worker-Job "road")
function te(){
# 41385 Oberflächenhöhe je Rad
function He(t,r){
```

**main.min.js** (`main.js`-Zeile · Zweck)
```
# 10054 s eines Autos
function Ih(t){return t.bp?ot[t.bp-1].s0+t.bu:lt(G.a+G.dir*t.D)}
# 10693 Physik-Update
function zv(t,r,a){
# 10856 Steigungsterm (nur Spieler)
(b?0:o*Math.cos(w)*(P(e+1.4)[1]-P(e-1.4)[1])/2.8*zl)
# 10870 Positions-Integration
Wh(t,m*Math.cos(w)*r/Math.max(.4,1-c*i)),t.lat=o*c,wall(t,e,r)
# 10391 seitl. Grenzen
function fv(t,r,a){
# 10481 seitl. Grenzen inkl. Rv
function gW(t,r,a){
# 10551 Wandkollision
function wall(t,r,a){
# 10674 Wandabstände je 2 m
Rv=["
# 18195 Spieler-/Kamerapose
function ny(){
# 18231   daraus y / Nick
y:n[1]+i+l
# 18234
pit:Math.atan(e)
# 18258 Radaufhängung (He)
function xy(
# 22471 Geister/Replay-Pose
s>1.4&&!I(e)&&(c+=p(1.4,2.6,s)*(hr(f[0],f[2])-c))
# 8829 Ortsnamen
PLACES=[[0,"HILLTOP"]
```

Hinweise: Höhenänderungen an `g` müssen **vor** dem IIFE 31345 (baut `z` aus `g`) und vor dem ersten `Dt`-Aufruf (Cache `Ct`, wird schon beim Seitenstraßen-Aufbau 32167 gefüllt) passieren → Hook `y[k-1]=y[0]}();`. Später geändert: `Ct=null` setzen und `z` neu rechnen; Worker-Meshes (`te`, `Se`, Chunks) entstehen aus denselben Arrays, da ws.min.js in beiden Kontexten läuft.

## 9. Unsicherheiten
* Namensdeutungen der Zonen (`ZC`, `Z`, `Mt`, `tt`) aus Verwendung erschlossen, nicht aus Klartext.
* Kandidaten-Scan nutzt Glättungs-Effektivwerte; Objekte neben der Fahrbahn (Laternen, Palmen `En` bei pt+5.2) nur über `Rv`-Wandabstand erfasst.
* Links/Rechts gilt für G.dir = +1; in REVERSE-Rennen gespiegelt.
