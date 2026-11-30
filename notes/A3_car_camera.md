# A3 – Weltlage der Autos, Kamera, abhängige Effekte (Fast & Fable)

Quelle: `main.js` (prettier-Fassung von `main.min.js`, **gleiche Bezeichner**) und `ws.js`. Zeilennummern = `main.js`, außer mit „ws“ markiert. Nur gelesen, Originale unverändert. Alle Einhängepunkte in §7 sind in `main.min.js` genau einmal vorhanden (Python `str.count`). Die Ersatztexte kommen danach ebenfalls genau einmal vor. Eine Scratch-Kopie mit allen Patches plus Prelude besteht `node --check`.

## 0. Kurzfassung
1. **Autos speichern keine Weltkoordinaten.** Das Auto-Objekt (`Nh`, 9974-10052) kennt nur Streckenzustand. Die Weltlage wird **jeden Frame neu** aus `(s, lat)` berechnet, mit `s = Ih(t)`.
2. **Spieler:** `ak` (19009) spiegelt den Zustand in die Globals `cs, kw, cv, Ew, Pl, Pw, Jw, ry, ty`. `ny()` (18195) liefert daraus die Pose `{x,y,z,yaw,pit,rol,oy,og,ro,th}`. In `aL` (22705) entstehen die Matrizen über `xy()` (18258, Federung) oder `model()` (7047). `st()` (22834) legt Karosserie und 4 Räder als `movers` ab, die `render` (8195) zeichnet.
3. **Falle:** `xy()` holt die Höhe und Neigung **selbst aus `He(s,lat)`** (Radabtastung) und **ignoriert `v.y`/`v.pit`**. Ein Höhenversatz nur in `ny()` wirkt daher auf Kamera und Effekte, **nicht aufs Modell**. Lösung: im Flug `xy()` umgehen (A6) oder den Versatz in `xy()` einspeisen (A6').
4. **Andere Autos:** `nE()` (19690) → `q=[x,y,z,yaw,s,lat]` aus `at()`. Matrizen entstehen in `aL` 23056-23177 (ebenfalls `xy()`/`model()`). Geister laufen über `JR()` (22584).
5. **Kamera** `rk()` (18936): Position aus der `ny()`-Pose. **Richtung und Augenhöhe kommen von der Straße** (`P(cs+…)[3]`, `P(cs−o)[1]`), gefedert über `Aw`. `up` ≈ Welt-Y (nur kleiner Roll).
6. **Der Renderer kann volles 3D:** Modellmatrizen sind beliebig, lookAt `Hs` (6977) nimmt jedes `up`. Ein Looping ist also möglich, wenn man Matrix und Kamera liefert. **Die Effekte sind dagegen xz-basiert:** Kontaktschatten, Reifenspuren, Gischt- und Funkenhöhe = `v.y`. Im Flug und Looping müssen sie aus.
7. **Replay** = Eingabe-Aufzeichnung plus deterministische Neusimulation mit festem Schritt `Ep=1/120`. **Bestzeit-Geist** = je 10 m (Zeit, lat, Abzweig, hd). Gespeichert werden **weder Weltlagen noch s**; `s` ergibt sich aus dem 10-m-Index.

## 1. Frame-Ablauf
- `loop` 23657 → `ak(dt)` → `xfStep` → `drawNow` 23646 → `aL(dt)` → `render(qa)`.
- `ak` 19009-19083:
  - `Ap(dt)` (11917) läuft so: `ad()` setzt die Interpolation des Vorframes zurück. Danach folgen n× `Tp(Ep)` (11923). Zum Schluss interpoliert `rd()` (12328-12361) für die Darstellung `D, bu, lat, yo, hd, dy, v` aller Autos, mit `f = 1 + G.ac/Ep`.
  - Danach werden die Globals gesetzt (19014-19024): `Pl=G.dir`, `cs=Ih(P)`, `kw=P.lat`, `cv=P.v`, `Ew=P.hd`, `brake`, `Pw=0.35·si` (Radeinschlag), `Jw/ry/ty` aus `Vh()` (Mischung mit Abzweig), `m.jl → Aw.lat`.
  - `zw += ey()·cv·dt/uy` (Radrollwinkel, 19073). Partikel-Updates: `kR` 22218, `PR` 22262, `QT` 21715.
- `Tp` 11923-11990:
  - `Jp` (12272): Vorwerte `pv` merken, Eingaben aufnehmen oder abspielen.
  - Verkehr `np`, je Auto `Iv` (KI, 10940) oder `zv` (Spieler, 10693), danach `Zh` (Abzweigwechsel, **11943**).
  - Kollisionen `bp` (3 Pässe, 11957ff), Runden, Geist-Aufnahme 11979-11986.
- `aL` 22705-23527: Kamera, alle Automatrizen, Lichter, Schatten-Arrays, Partikel → Frame-Objekt `qa` (23460-23517).
- `render` 8195-8773:
  - Shadowmap 8219-8269.
  - G-Buffer: Straße 8376-8407, Statik 8408-8427, `movers` 8435-8446 (Überblendung `fd` 8447-8472, Glas 8475-8504).
  - Nebel/Gischt 8532-8557 und 8581-8598, SSR 8558-8579, Partikel 8599-8623, Regen 8676-8698, Glows/Funken 8699-8716.

## 2. Streckenrahmen (ws.js) und Konventionen
- `P(s)` (ws 31266) = `[x, y, z, heading, Krümmung]`, linear interpoliert aus den Tabellen `b, g, x, w, y` (ws 31017-31021). Die Hauptstrecke hat `DS=2 m`, Abzweige liegen ab Index `o` mit eigenem `ds`. **Kein Banking**, kein Hoch-Vektor.
- `at(s, lat, dy)` (ws 31282) = `[x+cos h·lat, y+dy, z−sin h·lat, h]`. Vorwärts ist `(sin h, 0, cos h)` (heading = atan2(dx, dz), ws 31930). Die Querachse ist `(cos h, 0, −sin h)` = **oben × vorn**.
- Weitere Funktionen:
  - `ht` (Höhe), `vt` (Krümmung), `pt` (halbe Fahrbahnbreite), `lt` (s normieren; Abzweig-s ≥ `et=1e7`), `ut` (Tabellenindex).
  - `He(s,lat)` (ws 41385): Fahrbahnhöhe quer, inklusive Bankett-Abfall und Gelände (`le`/`hr`). `Ge` übernimmt das für Abzweige.
  - `ay(s,lat)` (18192): 4 cm Bombierung auf schmalen Straßen.
  - `hr(x,z)` (ws 32137): Geländehöhe.
- `model(x,y,z,yaw,pit,rol)` (7047): Matrix column-major, Spalten **X=rechts, Y=oben, Z=vorn, T=Position**; rechts = oben×vorn passt zu `at()`. `+pit` = Nase hoch, `+rol` dreht X Richtung oben.
- Matrix-Helfer: `js(a,b)=a·b` (6959), `Ks` Translation, `Ys` Gier, `Xs` (+ = **Nase runter**), `tT(M,x,y,z)` (20915) = lokaler Punkt → Welt.
- Numerisch geprüft: `FF3mat` (§7-Prelude) mit flachem Rahmen ergibt bitgenau `model(at(s,lat), heading+Ew, 0, 0)`.

## 3. Weltlage Spieler (Aufgabe 1)
**Felder am Auto (`Nh` 9974):**
- `D` (Strecke seit Start in Fahrtrichtung), `lat`, `v`.
- `yo` (Gier relativ zur Straße), `va` (Bewegungswinkel; null = kein Schlupf), `hd` (Anzeige-Gier = yo + 0.05·si…, 10866), `si`.
- `bp/bu/b0` (Abzweig), `bi/bq/bn`, `jl`, `hx/hz` (halbe Breite/Länge), `skid`, `brk`, `nz/nf`, Drift-Felder. `dy` ist immer 0.
- **Kein x/y/z/h.** `.ay .ap .M3 .ff` werden nirgends benutzt (grep), für die Vertikalgeschwindigkeit nicht `.vy` nehmen (Name ist in `xy()` belegt), sondern z. B. `.ayv`.

**Pose `ny()`** 18195-18239:
- `n=at(cs,kw)`. Steigung `e=Pl·(P(cs+1.4)[1]−P(cs−1.4)[1])/2.8`, Krümmung `o=Pl·P(cs)[4]`, Bombierung `i=ay(cs,kw)`.
- Abzweig-Überblendung über `ty, Jw, ry` (18207-18214): Höhe, Steigung, Krümmung, Heading.
- Abseits der Fahrbahn (>1.4 m, nicht auf Brücke `I(cs)`, ws 31062): Gelände `hr` → `oy`, Gelände-Steigung (18216-18225).
- Ergebnis:
  - `x,z` aus `at`; `y = n[1]+i+oy`.
  - `yaw = heading+(Pl<0?π:0)+Ew`.
  - **Nicken** `pit = atan(e)` (Straßensteigung).
  - **Rollen** `rol = clamp(−cv²·κ·0.0035 − 0.25·sin Ew, ±0.09)` – eine reine Fliehkraft-Schräglage, keine Querneigung der Straße.
- Genau 3 Aufrufer (in der min neben der Definition): `rk` (Kamera), `JR` (Live-Geist, Globals getauscht 22615-22636), `DT` (21610, Untergrund-Audio).

**Matrizen** in `aL`:
- 22737: `g = xy("c", v.x, v.z, v.yaw, cs, kw, Straßen-heading, Jw|−1, ry, P(Jw)[3], wheels, cv, v.rol, dt)`. Läuft nur, wenn das Automodell `lw` geladen und keine Garage aktiv ist.
- 22739: `x = g ? g.M : model(v.x,v.y,v.z,v.yaw,v.pit,v.rol)`. Das ist der **Rad-/Bodenrahmen** (auch Basis für Reifenspuren, `qa.pc`).
- 22871: `it = g ? g.B : x`. Das ist die **gefederte Karosserie** (Lichter, Auspuff); in der Garage gilt ein eigenes `model`.

**Federung `xy()`** 18258-18363:
- Je Rad werden 2 Punkte (±0.11 m) abgetastet: `He(s',lat')` in **Streckenkoordinaten**, die Radposition über die Relativgier `n−f` nach s/lat umgerechnet. Mit Abzweig zählt das Maximum beider Straßen.
- Ebene über kleinste Quadrate: Höhe `z`, **Nicken** `K` (Längsneigung), **Rollen** `Y` (Querneigung). Der Rest je Rad `E[d]` (±0.12 m) ist der Radhub.
- Feder-Dämpfer je Auto-ID in `vy[id]`: Hub, Nick, Roll mit `dy=169`, `my=14.3`, Anschlag `My=0.085` (darüber 6× steifer), Einfederung `gy=0.03` (18244-18257).
  - Längsbeschleunigung → Nicken (`al`, `N`), `rol` → Rollen.
  - Geklemmt auf ±5 cm / ±0.05 / ±0.095 um die Ebene, Durchdringschutz 18345-18355.
  - Reset nach >2 Frames ohne Aufruf oder bei >4 m Sprung (18309).
- Rückgabe: `M = model(x_w, h̄−K·S̄−Y·L̄, z_w, yaw, atan K, atan Y)` (sofort; `h̄` = mittlere Radbodenhöhe, `S̄/L̄` = Mittel der Rad-z/x), `B` (gefedert, gleiche Form mit `y.y/y.p/y.r`), `d = E`. Weltposition `x_w, z_w` = `v.x, v.z`. **`v.y`/`v.pit` gehen nicht ein.**

**Räder `st()`** 22834-22870 (Spieler-Aufruf 22925; bei BUMPER-Kamera `J` unsichtbar):
- Karosserie-mover `m = u||e` mit LOD `YL` (23956) und Schatten-LOD `sv/sf`, dazu Glas-mover `wg`.
- Rad = `e · Ks(wx, wy+d[v], wz)` · (vorn `Ys(Pw)` Lenkung) · (links `Ys(π)·Xs(−zw)`, rechts `Xs(zw)`), mit `meta.wheels[v]=[x,y,z]` lokal.
- `pm` = Matrix des Vorframes (`Dw[id]`) für Bewegungsvektoren/TAA.

## 4. Andere Fahrzeuge
- `nE()` 19690-19765:
  - Für KI (`G.cars` ohne Spieler) und Verkehr (`G.traf`): `q = [at(s,lat)…, heading+(dir<0?π:0)+(KI: yo+dy), s, lat]`, dazu `pit = atan(dir·Steigung)` und `pose(t)`.
  - Querverkehr `X`: `ap(u,xl)` (11401) mit `St()`. Ohne laufendes Rennen gibt es Deko-Verkehr über `Xw` (18144).
- `aL` 23056-23177:
  - `Ht` = Fliehkraft-Roll, `Gt = Ot.M || model(q…, pit, Ht)`.
  - `Kt = xy(Ot.id,…)`, falls |sin(Gier−Straße)| < 0.7. Dann gilt `Yt=Kt.M` für die Räder und `Gt=Kt.B` für die Karosserie.
  - `st()` für KI und Geist. Verkehr hat eigene Räder (23133-23151). `Nt`/`fd` blendet Autos nahe der Kamera aus (23034, 23174).
- Geister `JR` 22584-22698:
  - (a) Live-Geist `G.gz`: deterministische Parallelsimulation (`Gx` 17383). Gezeichnet wird mit getauschten Globals über `ny()` und `model(n…)`.
  - (b) Bestzeit-Geist: `GR/_R/HR` (22447-22545) → `at(s,lat)+ay+Gelände`, Nicken aus ±1.3 m Höhendifferenz, Roll 0, `model(i…,0)`.

## 5. Kamera (Aufgabe 2)
- **Taste C:** `Cd()` 12768 → `MM(1)` 13719. Modi `dM=["CHASE","FAR","BUMPER","MID","WIDE"]`, Durchlaufreihenfolge `mM=[0,3,1,4,2]` (Index = `yu.cam`). Im Replay wechselt `sx("c")` 16821 zwischen TV-Crew und den Modi.
- **`rk(dt,reset)`** 18936-19008, Modus `a=yu.cam`:
  - **Ziel-Gier:** `P(cs+Pl·cv·0.5)[3]` (Straße 0.5 s voraus), gemischt mit Abzweig, +π bei Rückwärts-Richtung, `+0.1·sin(Ew−ro)`, dazu der Start-Schwenk `s(G.t)`.
  - **Abstand** `o = 4.3·iy[a]` mit `iy=[1,1.922,1,1.3256,2.7]`. **Höhe** `1.9·sy[a]` mit `sy=[1,1.4505,1,1.1158,1.9]`.
  - **Augen-Basis** `f = P(cs−Pl·o)[1] + n.oy` = Straßenhöhe am Kamerapunkt.
  - **Feder-Zustand `Aw`:**
    - Gier kritisch gedämpft (ω=3.4, 60-Hz-Unterschritte).
    - Weitere Raten: `lat` 2.6/s, `y` 6/s, Roll aus Gierrate 4/s, BUMPER-Nicken 10/s.
    - Reset `Aw=null` bei Moduswechsel und Replay.
  - **Stöße:** `KT`-Feder (18970, angestoßen 23302/23307) plus Rauschen ∝ Tempo·Nitro `Cl` und Bankett-Rumpeln `Fl`.
  - **Auge:** `[n.x−sin(Aw.yaw)·(o+KT2)+Querversatz, mix(n.y, Aw.y, .75)+Höhe, n.z−cos(Aw.yaw)·(…)]`. **Ziel:** n + 5 m voraus, +0.85 (+0.4 auf Brücken).
  - **BUMPER** (a==2): Auge = Auto + 0.4 m vorn + Höhe aus `meta.size`, Nicken `n.pit·cos Ew` geglättet, Ziel 10 m voraus. Das Spielerauto und die eigenen Flares sind dann aus (`J`, 22808).
  - **Abseits:** Auge ≥ Gelände + 0.7.
  - **Rückgabe:** `{eye, tg, c:n, right:[−cos,0,sin] (= vorn×oben), up≈(0,1,0) mit Roll A, fov=1.38+Nitro}`, zusätzlich `Wv` (Auge plus Blickrichtung, für die Partikel). Im Replay ohne gewählten Modus → `Tk`.
- **Weitere Kameras:**
  - `Tk` 19270-19348: TV-Kameras an der Strecke (`kk/Ak`), nutzt `v.x/y/z/yaw`, `cs`, `cv`.
  - `dA` 20350: Attract-Modus mit Skript-Einstellungen über `at(cs+…)`.
  - `$y`: Garage.
- **Projektion in `aL`** 22706-22736: `fy` aus fov und Seitenverhältnis, `_s`/`Cy` Projektion, `Hs(eye,tg,up)` View, TAA-Jitter. `qa.fwd`, `qa.cvel` (23406/23458).
- **Was die Kamera vom Auto nutzt:**
  - Globals `cs, kw, cv, Ew, Pl, ty/Jw/ry`.
  - Pose `n.x/y/z/oy/og/ro/yaw/pit`, `lw.meta.size`.
  - Außerdem `G.t`, `Cl`, `KT`, `Fl`.
  - **Nicht genutzt:** Matrizen, Federung, Karosserie-Roll.

## 6. Verbraucher der Auto-Weltlage (Aufgabe 3)
- **Shadowmap** (render 8219-8269): nutzt `movers[].m` sowie `sv/sf`. → Passt automatisch.
- **Kontaktschatten** (dunkles Rechteck im Straßen-Shader):
  - Spieler `aL` 22801-22804, die 8 nächsten Autos 23214-23224, über `uSh/uSz` (8379) in den Shader (~6419).
  - Eingang **nur x, z, cos/sin yaw, hx/hz**. `uSz.w` = Ausblendung (0 voll, 1 aus); **keine Höhe**.
  - Folge: im Flug oder Looping ausblenden (A8/A13).
- **Nasse Fahrbahn:**
  - SSR-Pass 8558-8579 spiegelt Autos automatisch.
  - `lmir()` im Shader spiegelt Lichter (`uLP/uLW`) und Rücklicht-Streifen (`uMP/uMW`, aus `_(…, i=1)`, max. 4).
- **Scheinwerfer/Rücklichter:**
  - `ft()` 22829 → `_()` 22763-22800 → `lp, lc, ld, lw, lh, lr, ls, lq, lmp, lmw` (qa 23496-23505) → `lamps()`/`lmir()`. Flares laufen über `ot()` 22817 → `gq`.
  - Position aus `tT(Karosserie)`, **Richtung nur aus yaw** `[sin, −0.2, cos]`.
  - Kuppen-Abschattung `nT` 20940 über `aT()` (Welt→s/lat, 20919).
  - Folge: Richtung aus der Matrix nehmen (A15/A15b).
- **Auspuffflamme und -licht:** `JA` 20868, `ht` 22875 über die Karosseriematrix → passt automatisch.
- **Reifenspuren:**
  - `bR` 22042 schreibt nach `uR` die Werte (x0,z0,x1,z1,Breite,Stärke). `El` 8054 zeichnet sie in 2 mitlaufende Draufsicht-Texturen, der Straßen-Shader liest sie mit `trk()`.
  - Eingang: Rad-xz aus der Radmatrix, rein 2D.
  - Folge: im Flug oder Looping aus (A9/A18).
- **Rauch/Staub/Schnee:** `sR` 21801 → `tR`, Update `kR`, Ausgabe `FR` 22371 → `parts`. Eingang: Rad-xz aus `bR`, Höhe **`v.y`** bzw. `q[1]`. Folge: aus (A9/A18).
- **Gischt/Sprühnebel (nass):** `lR` 21947 → `zR`/`AR`, Update `PR`, Ausgabe `qR` 22286 → `mst`. Eingang wie oben. Folge: aus.
- **Funken:** `XT` 21680 ← `aL` 23279-23320 (Stöße `VT` aus `Dp`, Wandkratzen). Eingang `at(cs±, kw±)` plus **`v.y`**. Folge: aus (A19).
- **Regen-Aussparung und Regen-Licht:** `qa.pc` 23521 (Matrix `x`), `uHl/uHd` 8690. → Passt automatisch.
- **Minimap:** `gHud` 13055-13121 über `at(Ih, 4·lat)` (x,z). Zeigt die nominelle Strecke.
- **Replay/Geist:** `Jp` 12272, Aufnahme 11979-11986, Abspielen `GR/_R/HR`. Eingang: Eingaben bzw. (t, lat, Abzweig, hd)/10 m. Details in §7(c).
- **Kollision Auto–Auto/Verkehr:**
  - `bp` 11578: Breitphase in s/lat (`Bh/Hh`), Schmalphase über `at()`-xz und Gier, OBB-Test `Mp` 11549.
  - Höhentest `|Δy|>2.5` (11612) über `at()`.
  - Folge: `ay` einrechnen (A10).
- **Wände/Rand:** `wall` 10551, `Ev` 10585, `gW` 10481, alles in s/lat. Folge: im Flug ggf. aus.
- **Verkehr:**
  - `np` 11408: Spuren in s/lat, Querverkehr `op`/`ap`.
  - Spawn-Sichtbarkeit `Vv`/`jv` (11325/12313).
- **Audio:** `AUDIO.pass` 23178-23213 (q, `r.right`) und `DT` 21610 (Untergrund unter den Rädern, nutzt `ny()`). Folge: Reifengeräusch im Flug aus.
- **Sonstiges:** `Nt` (Fade nahe Kamera) 23034, Fade des Geists nahe Spieler 22690, Culling `Wk` 23449 (m[12], m[14]), LOD `YL`. Nutzen Matrix oder xz → passt.

## 7. Einhängepunkte in `main.min.js` (Aufgabe 4)

**Prüfung:**
- Jeder Anker kommt genau 1× vor, jeder Ersatz danach ebenfalls genau 1×.
- Alle A-Hooks zusammen plus Prelude: `node --check` OK. Die Variante mit A6' statt A6 ebenfalls.
- Die neuen Namen `FFY, FFJ, FFsl, FF3, FF3mat, FF3n, FF3cars, FF3cam, FF3g, FFq, ny0, rk0, nE0` kommen weder in main.min.js noch in ws.min.js vor.
- Die Wrapper-Muster (`function X(){return W(X0())}function X0(){`) sind sicher, weil `ny`, `rk` und `nE` Top-Level-Deklarationen sind (gehoistet).

**Ladeweg:**
- `index.html` ist gepackt (`<script id="pk">`).
- `unpacked/index.html` enthält `<script id="ws">` (= ws.min.js) und `<script id="js">` (= main.min.js, 597197 Zeichen). Beide sind klassische Skripte im gemeinsamen Global-Scope.
- Das Prelude gehört **vor** `id="js"`, weil `ak(0),rk(1/60,1)` schon beim Laden laufen.
- Eine maschinenlesbare Fassung liegt in `notes/A3_hooks.json`.

### Prelude (Skizze, syntaktisch geprüft)
```js
/* Stunt-Prelude (Skizze) – in unpacked/index.html VOR <script id="js"> (main.min.js) einfuegen */
var FFY={ay:0,ap:0};                       // Flugwerte des gerade posierten Autos (Spieler bzw. Live-Geist)
// (a) Sprung: je Fixschritt Ep aus Tp (A1). Deterministisch! (kein Math.random/Frame-dt; Zufall nur G.R())
function FFJ(c,dt){ /* c.ay (m ueber Fahrbahn), c.ayv (m/s), c.ap (rad, + = Nase hoch) integrieren;
                       c.ay0=c.ay vorher merken -> Render-Interpolation mit f=1+G.ac/Ep */ }
function FFsl(s){var F=FF3(s,0);return F?F.f[1]:(P(s+1.4)[1]-P(s-1.4)[1])/2.8}   // A2
// (b) 3D-Rahmen: null ausserhalb; sonst {p:[x,y,z] Mittellinie, f:vorn (+s), u:oben}, f/u orthonormal
function FF3(s,lat){return null}
function FF3mat(F,lat,yawRel,h){           // Spalten wie model(): X=rechts=u x f, Y=u, Z=f, T=p+X*lat+u*h; Gier um u
  var f=F.f,u=F.u,r=[u[1]*f[2]-u[2]*f[1],u[2]*f[0]-u[0]*f[2],u[0]*f[1]-u[1]*f[0]],
      c=Math.cos(yawRel),s=Math.sin(yawRel),
      X=[r[0]*c-f[0]*s,r[1]*c-f[1]*s,r[2]*c-f[2]*s],Z=[r[0]*s+f[0]*c,r[1]*s+f[1]*c,r[2]*s+f[2]*c];
  return new Float32Array([X[0],X[1],X[2],0,u[0],u[1],u[2],0,Z[0],Z[1],Z[2],0,
    F.p[0]+r[0]*lat+u[0]*h,F.p[1]+r[1]*lat+u[1]*h,F.p[2]+r[2]*lat+u[2]*h,1]);
}
function FF3n(n){                          // A5: n = Pose aus ny0(); Globals cs,kw,Ew,Pl,G
  var h=G?FFY.ay:0;
  if(h){n.y+=h;n.oy+=h}                    // oy -> Kamera-Augenhoehe (rk: f=P(cs-Pl*o)[1]+n.oy)
  if(G&&FFY.ap)n.pit+=FFY.ap;
  var F=G&&FF3(cs,kw);
  if(F){var M=FF3mat(F,kw,(Pl<0?Math.PI:0)+Ew,h);
    n.M3=M;n.F3=F;n.x=M[12];n.y=M[13];n.z=M[14];
    n.yaw=Math.atan2(M[8],M[10]);n.pit=Math.asin(Math.max(-1,Math.min(1,M[9])));n.rol=Math.atan2(M[1],M[5]);}
  return n}
function FF3cars(L){                       // A11: Eintraege von nE0(); e.q=[x,y,z,yaw,s,lat]
  for(var i=0;i<L.length;i++){var e=L[i],c=e.car,F;
    if(c&&c.ay){e.q[1]+=c.ay;e.pit=(e.pit||0)+(c.ap||0);if(c.ay>.02)e.ff=1}
    if((F=FF3(e.q[4],e.q[5]))){e.M=FF3mat(F,e.q[5],e.q[3]-P(e.q[4])[3],c&&c.ay||0);e.ff=1;
      e.q[0]=e.M[12];e.q[1]=e.M[13];e.q[2]=e.M[14]}}
  return L}
function FF3cam(c,dt){                     // A14: c={eye,tg,c:pose,right,up,fov}
  var n=c.c,F=n&&n.F3;
  if(!F||(G&&G.rp&&ex&&!ex.m))return c;    // TV-Replay-Kamera (Tk) unangetastet
  var M=n.M3,p=[M[12],M[13],M[14]],f=F.f,u=F.u,D=4.3,H=1.9;   // ggf. *iy/sy[yu.cam]; an Intervallraendern einblenden
  c.eye=[p[0]-D*f[0]+H*u[0],p[1]-D*f[1]+H*u[1],p[2]-D*f[2]+H*u[2]];
  c.tg=[p[0]+5*f[0]+.85*u[0],p[1]+5*f[1]+.85*u[1],p[2]+5*f[2]+.85*u[2]];
  var d=[c.tg[0]-c.eye[0],c.tg[1]-c.eye[1],c.tg[2]-c.eye[2]],
      r=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]],l=Math.hypot(r[0],r[1],r[2])||1;
  c.up=u;c.right=[r[0]/l,r[1]/l,r[2]/l];   // Konvention rk: right = vorn x oben
  return c}
function FF3g(s,lat,i){return null}        // A16: Bestzeit-Geist (i=[x,y,z,yaw,pit,D,v])
function FFq(id,b){return id=="c"&&G?FFY.ay+Math.tan(FFY.ap)*b[2]:0}   // nur fuer Alternative A6'
```

### (a) Flugphase: Höhenversatz `t.ay`, Nickwinkel `t.ap` (relativ zur Straße)
**Prinzip:** `ay/ap` gehen in die Pose `ny()` ein (Wrapper A5 über `FFY`). Davon profitieren Kamera (über `oy`/`y`), BUMPER-Nicken, Replay-TV-Kamera, Funken- und Gischt-Höhe und Audio. Damit das **Modell** folgt, wird `xy()` im Flug umgangen (A6); das Modell nutzt dann `model(v.x, v.y, …, v.pit, …)`. Die Shadowmap folgt der Matrix von selbst. Kontaktschatten, Reifenspuren, Gischt und Funken werden ausgeblendet. Für KI-Sprünge gelten A11/A12/A13/A18 (über `.ff`).
- **A1** [a] main.js 11943 (Tp) – Flug-Physik je Fixschritt Ep für jedes Auto (n=Auto, t=Ep)
  - Anker: `Zh(n),o.fz&&tv(n),`
  - Ersatz: `Zh(n),FFJ(n,t),o.fz&&tv(n),`
- **A2** [a,b] main.js 10856 (zv) – Hangabtrieb: im Flug 0, im Looping Tangente statt P-Höhendifferenz
  - Anker: `(b?0:o*Math.cos(w)*(P(e+1.4)[1]-P(e-1.4)[1])/2.8*zl)`
  - Ersatz: `(b||t.ay>.02?0:o*Math.cos(w)*FFsl(e)*zl)`
- **A20** [a] main.js 10702 (zv) – optional: Grip im Flug fast 0
  - Anker: `u=l.gr*n.grip*Lv*(t!==n.P?fh.gm:1)`
  - Ersatz: `u=l.gr*n.grip*Lv*(t!==n.P?fh.gm:1)*(t.ay>.02?.05:1)`
- **A3** [a] main.js 19015-19018 (ak) – Spieler-Flugwerte (bereits interpoliert) in Global FFY
  - Anker: `cs=Ih(m),kw=m.lat,cv=m.v,Ew=m.hd||0,`
  - Ersatz: `cs=Ih(m),kw=m.lat,cv=m.v,Ew=m.hd||0,FFY.ay=m.ay||0,FFY.ap=m.ap||0,`
- **A4** [a] main.js 22628-22629 (JR) – Live-Geist: FFY um ny()-Aufruf tauschen
  - Anker: `ty=Jw<0?0:a.bp?1-n[0]:n[0],n=ny(),`
  - Ersatz: `ty=Jw<0?0:a.bp?1-n[0]:n[0],FFY.g=[FFY.ay,FFY.ap],FFY.ay=a.ay||0,FFY.ap=a.ap||0,n=ny(),FFY.ay=FFY.g[0],FFY.ap=FFY.g[1],`
- **A5** [a,b] main.js 18195 (ny) – Posen-Wrapper: ay/ap addieren, im Looping Pose+Matrix M3 aus 3D-Rahmen (wirkt auf Kamera rk, Live-Geist JR, Audio DT, Spieler-Matrix)
  - Anker: `function ny(){`
  - Ersatz: `function ny(){return FF3n(ny0())}function ny0(){`
- **A6** [a,b] main.js 22737-22738 (aL) – Spieler: Federung xy() im Flug/Looping umgehen (xy liest Höhe aus He(s,lat), ignoriert v.y)
  - Anker: `var g=lw&&!wy.on?xy("c",`
  - Ersatz: `var g=lw&&!wy.on&&!v.M3&&!(G&&FFY.ay>.02)?xy("c",`
- **A8** [a,b] main.js 22804 (aL) – Kontaktschatten Spieler ausblenden (uSz.w: 0=voll, 1=aus)
  - Anker: `k[0]=hy[0],k[1]=hy[1],k[2]=cv;`
  - Ersatz: `k[0]=hy[0],k[1]=hy[1],k[2]=cv,k[3]=v.M3?1:clamp((G?FFY.ay:0)/2.5,0,1);`
- **A9** [a,b] main.js 22925-22928 (aL) – Spieler: Reifenspuren (bR) + Rauch/Gischt (sR) aus
  - Anker: `(1-(Y.fz||0)),lw){var mt=G&&G.P`
  - Ersatz: `(1-(Y.fz||0)),lw&&!v.M3&&!(G&&FFY.ay>.02)){var mt=G&&G.P`
- **A19** [a,b] main.js 23315-23319 (aL) – Funken bei Wand-/Autokontakt im Flug/Looping aus
  - Anker: `_r>0&&(Yr||Or)&&(Or=at(`
  - Ersatz: `_r>0&&(Yr||Or)&&!v.M3&&!(G&&FFY.ay>.02)&&(Or=at(`
- **A10** [a] main.js 11612 (bp) – Kollision: Höhentest berücksichtigt ay
  - Anker: `Math.abs(d[1]-m[1])>2.5`
  - Ersatz: `Math.abs(d[1]+(t.ay||0)-m[1]-(r.ay||0))>2.5`
- **A11** [a,b] main.js 19690 (nE) – KI/Verkehr-Posen-Wrapper: q[1]+=ay, pit+=ap, im Looping .M (Matrix) + .ff=1 + q[0..2]
  - Anker: `function nE(){`
  - Ersatz: `function nE(){return FF3cars(nE0())}function nE0(){`
- **A12** [a,b] main.js 23070-23072 (aL) – KI: Federung xy() bei .ff umgehen (sonst überschreibt Kt.M/Kt.B die .M)
  - Anker: `Kt=Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(`
  - Ersatz: `Kt=!Ot.ff&&Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(`
- **A13** [a,b] main.js 23223 (aL) – Kontaktschatten KI/Verkehr bei .ff aus
  - Anker: `k[4*H+3]=1-zt[i][15]`
  - Ersatz: `k[4*H+3]=zt[i][3].ff?1:1-zt[i][15]`
- **A18** [a,b] main.js 23153 (aL) – KI: Reifenspuren + Rauch/Gischt bei .ff aus (sR emittiert nur nach bR im selben Frame)
  - Anker: `if(jt<300){var pr=`
  - Ersatz: `if(jt<300&&!Ot.ff){var pr=`
- **A16** [a,b] main.js 22674 (JR) – Bestzeit-Geist: Flug/Looping aus s ableiten (Aufzeichnung kennt kein ay)
  - Anker: `M:model(i[0],i[1],i[2],i[3],i[4],0)`
  - Ersatz: `M:FF3g(o,M.la[s]||0,i)||model(i[0],i[1],i[2],i[3],i[4],0)`

**Alternative zu A6** (Federung bleibt aktiv, die Landung federt ein, weil die Feder den Höhensprung sieht):
- **A6'** [a] main.js 18286 (xy) – ALTERNATIVE zu A6 (Flug): Flughöhe in die Rad-Bodenhöhen einspeisen -> Federung bleibt aktiv, Landung federt (FFq(id,b): id 'c' = Spieler, sonst Ot.id)
  - Anker: `T[d]=g,L+=b[0],S+=b[2],z+=g`
  - Ersatz: `g+=FFq(t,b),T[d]=g,L+=b[0],S+=b[2],z+=g`

**Hinweise (a):**
- **Interpolation:** `rd/ad` (12328-12377) interpolieren nur `D, bu, lat, yo, hd, dy, v`. Fürs Rendern `ay/ap` selbst interpolieren: in `FFJ` den Vorwert merken, dann `ay0 + (ay−ay0)·(1+G.ac/Ep)` (bei 120 Hz Physik sonst Treppen auf 144-Hz-Schirmen). A3 setzt `FFY` nach `Ap()`.
- **Landung bei A6:** Weil `xy` für das Spielerauto pausiert, wird `vy["c"]` neu aufgesetzt (>2 Frames). Die Landung ist dann ohne Einfedern. Wer Federung will, nimmt A6'; dort nur `FFq` für KI-IDs erweitern (`"r"+gi`).
- **`zv` lenkt im Flug weiter** auf s/lat. Zum Dämpfen dienen A20 (Grip) und A2 (Hangabtrieb 0). `wall()` klemmt `lat` weiterhin.
- **Live-Geist:** A4 tauscht `FFY`, weil `JR` `ny()` mit den Globals des Geists aufruft.

### (b) 3D-Rahmen im s-Intervall (Looping/Korkenzieher)
**Prinzip:** `(s, lat)` und die Physik bleiben auf der **nominellen** Linie `P(s)`. Diese muss im Intervall eine plausible flache Referenz bleiben (z. B. gerade durch den Looping-Fußpunkt), denn Minimap, KI, Wände, Kollision, Verkehr und Abzweige rechnen weiter damit. Nur die **Darstellung** wird ersetzt:
- `FF3(s,lat)` liefert `{p,f,u}`.
- `FF3mat` baut daraus die Matrix: X = u×f (= Querachse von `at`), Gier relativ um u.
- Diese Matrix wird an **allen Matrix-Erzeugern** eingesetzt: Spieler A5+A6+A7, KI/Verkehr A11+A12, Geister A4b+A16.
- Die Kamera kommt aus dem Rahmen (A14, ohne Autogier, Blick an den Intervallrändern einblenden).
- xz-Effekte aus: A8, A9, A13, A18, A19. Lichtrichtung aus der Matrix: A15/A15b.
- Physik-Hangabtrieb über `FFsl` = `F.f[1]` (A2). Fliehkraft und Mindesttempo oben sind Spiellogik.

Zusätzlich nur für (b):
- **A4b** [b] main.js 22647 (JR) – Live-Geist: 3D-Matrix aus Pose
  - Anker: `M:model(n.x,n.y,n.z,n.yaw,n.pit,n.rol)`
  - Ersatz: `M:n.M3||model(n.x,n.y,n.z,n.yaw,n.pit,n.rol)`
- **A7** [b] main.js 22739 (aL) – Spieler: Rad-/Karosseriematrix aus M3 (it=x, da g=0)
  - Anker: `x=g?g.M:model(v.x,v.y,v.z,v.yaw,v.pit,v.rol)`
  - Ersatz: `x=v.M3||(g?g.M:model(v.x,v.y,v.z,v.yaw,v.pit,v.rol))`
- **A14** [b] main.js 18936 (rk) – Kamera-Wrapper: im Looping eye/tg/up/right aus dem 3D-Rahmen
  - Anker: `function rk(t,r){`
  - Ersatz: `function rk(t,r){return FF3cam(rk0(t,r),t)}function rk0(t,r){`
- **A15** [b] main.js 22832 (ft) – Scheinwerfer-Richtung aus Matrix statt nur yaw (flach identisch: fwd-0.2*up)
  - Anker: `[a,-.2,n]`
  - Ersatz: `[t[8]-.2*t[4],t[9]-.2*t[5],t[10]-.2*t[6]]`
- **A15b** [b] main.js 22831 (ft) – Rücklicht-Richtung aus Matrix (flach identisch: -0.6*fwd-0.8*up)
  - Anker: `[.6*-a,-.8,.6*-n]`
  - Ersatz: `[-.6*t[8]-.8*t[4],-.6*t[9]-.8*t[5],-.6*t[10]-.8*t[6]]`

(A2, A5, A6, A8, A9, A11, A12, A13, A16, A18, A19 aus (a) sind auch für (b) nötig. A6 prüft schon `v.M3`.)

**Nicht im Umfang von A3, aber nötig:**
- Straßen-Mesh, `He(s,lat)` und Gelände-Klemmung im Intervall müssen aus derselben `FF3` kommen (ws.js-Baukasten).
- `aT()`-Rückprojektion (Welt→s, nur Hauptstrecke) liefert im Looping Unsinn. Sie betrifft nur die Scheinwerfer-Kuppenabschattung `nT` und ist unkritisch.
- Billboards der Partikel nutzen `qa.upv` (nie gesetzt) → Welt-Y.
- Die Kamera sollte im Rahmen nicht zu nah an die Fahrbahn kommen; einen Near-Plane-Test gibt es nicht.

### (c) Replay: was wird aufgezeichnet?
- **REPLAY-Knopf / geteilte Rennen:** Es gibt **keine Posen**. `Jp` (12317-12322) speichert je Fixschritt einen 7-Bit-Eingabecode (`$p(Dl)`), lauflängenkodiert in `ir.c/ir.n`, plus Einstellungsänderungen `ir.e` (12245).
  - Abspielen: `ox` 16771 → `Xd(n)`, neues Spiel mit gleichem Seed, `G.rp=t` → `Tp(Ep)` dekodiert über `Zp`.
  - Prüfung über Neusimulation der Zielzeit: `fd/id` 12412-12470 (`ir.bad`).
  - Der Live-Geist `G.gz` ist dieselbe Technik, parallel (`Gx` 17383).
  - Folge: **Stunt-Physik muss deterministisch im Fixschritt laufen** (A1; kein `Math.random`, nicht von Render-dt oder Render-Zustand abhängen). Dann werden Sprünge und Loopings automatisch korrekt nachgespielt.
- **Bestzeit-/Link-Geist:** Je 10 m `D` werden `rec` (Zeit), `rl` (lat auf 0.1 m), `rb` (Abzweig-Code `bp·1e6+b0+3e5`) und `rh` (hd auf 0.01 rad) aufgenommen (11979-11986), gespeichert als `{t,tt,la,ls,lh}` (12807).
  - Rekonstruktion: `GR/_R/HR` über `at()` + Bombierung + Gelände; Nicken aus der Höhendifferenz, Roll 0.
  - Es gibt **keine Höhe und keine Rahmen** → A16 muss den Flug oder Looping aus `s` (und `v=i[6]`) ableiten.
  - Das Datenformat lieber nicht ändern: Es geht in Share-Links ein.

## 8. `Ih` / `Wh` und Abzweige (Aufgabe 5)
- **`Ih(t)`** (10054) = `t.bp ? ot[t.bp−1].s0 + t.bu : lt(G.a + G.dir·t.D)`.
  - `G.a` = Start-s, `G.dir` = ±1, `D` = gefahrene Strecke in Fahrtrichtung (monoton, für Runden und Platzierungen).
  - Hauptstrecke s ∈ [0, E), Umbruch über `lt`.
- **`Wh(t, ds)`** (10085), `ds` in Fahrtrichtung:
  - Auf einem Abzweig: `bu += dir·ds` und `D = b0 + dir·nr(Abzweig, bu)`. `nr` (ws 32030) bildet über die Tabelle `tab` das Abzweig-u auf die äquivalente Hauptstrecken-Distanz ab.
  - Sonst `D += ds`.
  - Aufrufer: `zv` (10870), `Iv` (11301/11307), Kollision `bp` (11651), `Ev` (10612/10617).
- **Abzweige `ot[k]`** (ws 31893-31918):
  - Virtuelles s-Intervall `[s0, s0+L]` mit `s0 = et + 2e4 + 1e5·k` (`et = 1e7`).
  - Eigene Tabellenpunkte ab `o` mit Abstand `ds`.
  - Anschluss an die Hauptstrecke: `a` und `b`.
  - Verzweig- und Mündungszonen `m0/m1`; `[u0, u1]` = Bereich, in dem der Abzweig getrennt von der Hauptstrecke liegt.
  - `hw`, `kd` (Art), `ls/ll/dt` (Haupt-s, Querversatz und Winkel je u), `ha/hb`, `ob`, `dc`.
- Hilfsfunktionen:
  - `er(s)` = Abzweig-s → Haupt-s.
  - `Bh(a,b)` = vorzeichenbehaftete s-Differenz (gleicher Abzweig: direkt, sonst über `er`, gewickelt).
  - `_h(t)` = lat relativ zur Hauptstraße; `Hh` = lat-Differenz zwischen zwei Autos.
- **Wechsel `Zh(t)`** (10208-10261), je Fixschritt nach `zv/Iv`:
  - **Haupt → Abzweig `Qh`** (10177): wenn der Weltpunkt `at(s,lat)` in einer Mündungszone außerhalb der Hauptfahrbahn und innerhalb des Abzweig-Grundrisses liegt (Suche `rr()`, Höhentest gegen `hr`). Dann Newton-Projektion `Yh` auf (u, lat).
    - Gesetzt werden `bp=k+1`, `bu`, `b0` (D bleibt stetig) und `jl` (Quersprung, gleicht die Kamera in `ak` aus).
    - Gier wird um die Heading-Differenz gedreht (`Xh`: yo, va, hd).
  - **Abzweig → Haupt `$h`** (10192): bei `bu` außerhalb [0, L], oder außerhalb [u0, u1] jenseits des Rands `ha/hb`, oder wenn der Spieler im Parallelstück auf die Hauptfahrbahn wechselt. Rückprojektion über `Yh`, `D` wird per `Bh` korrigiert.
- **Gesperrte Strecke:** `tv/Jh` (10262-10291) schiebt Autos auf einem gesperrten Hauptstück (`G.sc[k]>1`, Route über den Abzweig) zurück.
- **`t.bi`** = Abzweig-**Absicht der KI** (`rv` 10292-10313, nur aus `Iv`):
  - Wird innerhalb von etwa 200 m vor `m0` gesetzt, wenn `G.sc[n]>1` (Pflicht) oder per Zufall `G.R()<p` (seeded, deterministisch).
  - `t.bq` merkt die Entscheidung je Runde.
  - `Iv` lenkt mit `bi` in den Abzweig (11009-11015, 11104, 11181-11214). Beim Spieler wirkt `bi` nicht.
  - `t.bn` = Abzweig-Zähler.
- **Zwei-Straßen-Mischung `Vh(t)`** (10106) → `Gh=[Gewicht, s_andere, lat_andere]`. Wirkt in:
  - Physik `zv` (10778-10787: Lenkhilfe und Heading-Kopplung),
  - `ny` (Höhe, Neigung, Heading),
  - `xy` (Max-Höhe beider Straßen),
  - Kamera-Gier (`ty`).

## 9. Offene Punkte / Risiken
- Die Kamera-Gier folgt der **Straße**, nicht dem Auto. Für Sprünge passt das. Im Looping übernimmt A14 komplett; an den Intervallgrenzen braucht es eine Überblendung, sonst springt das Bild.
- `xy()`-Reset und `Dw`-Vorframe-Matrizen sorgen beim Umschalten (A6/A7) für einen Frame mit großem Bewegungsvektor → evtl. `Bw=1` (TAA-Reset) beim Ein- und Austritt.
- Funktional (im Browser) ist nichts getestet. Geprüft sind nur Eindeutigkeit, Syntax und die Matrix-Mathematik in Node.
