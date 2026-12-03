# A4 – Steuer- und Testrezept „Fast & Fable“ (headless, per JavaScript)

Grundlage: `main.js` (prettier-Fassung von `main.min.js`, 25 147 Z.; **alle Zeilennummern = main.js**) und `ws.js`.
Ich habe keinen Browser gestartet. Die Spiellogik (Rennzustand, Teleport, Runden, Autopilot, Tempomat, Reset, Kamera-Pose)
habe ich aber **in Node nachgeprüft**: Die Originaldateien `ws.min.js` und `main.min.js` laufen dort mit DOM-Stubs
(`notes/A4_nodesim.js`). Alles, was DOM oder WebGL braucht, ist aus dem Code abgeleitet und **im Browser noch ungetestet** (⚠).

Neue Hilfsdateien (die Originaldateien sind unverändert):
- `notes/A4_ffctl.js`: Bündelt alle Rezepte als `window.__ff` (Einbinden per `page.evaluate(<Dateiinhalt>)`).
- `notes/A4_nodesim.js`: Physik und Strecke ohne Browser (`node notes/A4_nodesim.js`, ~80 MB, 10 s Simulation in ~40 ms).

---

## 0. Kurzrezept (Playwright, Modus „page“)

```python
INIT = r"""
try{
  localStorage.setItem('ff_epoch','1');            // sonst löscht Zl() (Z. 8862-8881) beim 1. Start 'ar2rt'
  sessionStorage.setItem('ar2rt','headless-test'); // If() Z. 6087-6097 → ST.rt = "page (headless-test)"
  localStorage.setItem('afterrain2d', JSON.stringify({q:1,aa:2,mus:0,snd:0,mv:0,sv:0,cam:0,cf:1,hn:0,tb:0,sc:0,tk:1}));
}catch(e){}
(function(){const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,a){
  if(t==='webgl2'||t==='webgl')a=Object.assign({},a||{},{preserveDrawingBuffer:true});return g.call(this,t,a)}})();
"""
pg.add_init_script(INIT); pg.goto(url)
pg.wait_for_function("window.GO && GO.disabled===false", timeout=900_000, polling=2000)  # Laden fertig (~3 min)
assert pg.evaluate("__st.rt").startswith("page")       # sonst läuft alles im Worker → G unerreichbar
pg.evaluate(open('notes/A4_ffctl.js').read())
pg.evaluate("__ff.boot()")                              # = START-Klick/Enter → begin(0,-1)  (NICHT hostGo)
pg.evaluate("__ff.quality(0.6, 0)")                     # LOW, AA aus, Auflösung 60 %, Automatik aus
pg.evaluate("__ff.start({type:'X', wx:3, traf:0, sc:[0,0,0,0,0,0], quiet:1})")   # EXPLORE, NIGHT
pg.evaluate("__ff.until(__ff.visible, 600000, 1000)")  # Chunks geladen + eingeblendet
pg.evaluate("__ff.teleport(1500, 25, 0)")              # s=1500 m, 25 m/s, Mitte
pg.evaluate("__ff.until(__ff.visible, 600000, 1000)")
pg.evaluate("__ff.pause(1); __ff.camTrack(12, 5, 2.5, 1.0)")   # einfrieren + freie Kamera
pg.evaluate("__ff.frames(2)")
jpg = pg.evaluate("__ff.shot(0.9)")                     # dataURL nur des WebGL-Canvas #c (ohne HUD)
```
**Achtung, `drv.py`:** Das INIT dort setzt nur `ar2rt`. Ein frischer Kontext löscht den Schlüssel beim ersten Laden (Zl),
dieses erste Laden läuft also im **Worker-Modus**. Deshalb muss `ff_epoch` wie oben ergänzt werden.
Alternative für einen eigenen Testbuild: Im entpackten HTML `<script id="js">` umbenennen. Dann ist `p` in If() `null`,
und das Spiel läuft immer im Modus „page (this browser cannot draw in a worker)“ (Z. 6075, 6092-6094).
`ws` muss bleiben, weil Z. 6074 und 24811 es lesen.

---

## 1. Startablauf

### 1.1 Boot (Seite)
`rf || Rz()` (Z. 25147) startet den Ablauf: Rz → Lz (24926) → If() (6060).
- Im Modus „page“ gibt If() `0` zurück. Dann folgen der Gerätetest (24940-24950: Desktop ⇒ `Ww=0`, `jw=0`) und `Lc()` (WebGL2, 7142).
  Danach `sw()` (17502: Einstellungen laden), `fL()`, `gz()` (Geometrie bauen Pool-Worker aus dem `ws`-Skript) und `requestAnimationFrame(loop)`.
- **Bereit**, wenn `GO.dataset.on` gesetzt ist (23780) und danach `GO.disabled=false` mit Text „START“/„CONTINUE“ (23829-23837).
  Fortschritt: `__st.pct`, `__st.stage` (zL, 23861-23905), danach wird `#on` per `onUp()` aktiv (24865).

### 1.2 `hostGo()` und `begin()`
- `hostGo(t)` (5811) setzt nur `ww=1` und ruft `AUDIO.init()` auf. Gebraucht wird es **nur im Worker-Modus** auf der Seite:
  Die Seite fängt den Klick auf `#on` bzw. Enter ab (qf 5852/5854), und der Worker meldet `"hostBegun"` (Sf 5789, begin 24895).
  Der echte Start läuft dann im Worker.
- Im Modus „page“ ist `hostGo` **nicht verdrahtet**. Wer es aufruft, setzt `ww=1`. Danach bricht `begin()` sofort ab
  (`if (ww) …`, 24887), und der Zustand bleibt halb gestartet: kein Menü, kein qd(), kein sbGo().
- **Richtig ist `begin(0, -1)`** (24886-24912). Das ist derselbe Weg wie ein Klick auf `#on` oder Enter (24965/24974).
  Er setzt `ww=1`, ruft `AUDIO.init()`, `sz()`, qd() (Spielerauto-Modell), tg() (Lautstärken) und TM() (Hauptmenü) auf,
  danach `sbGo()` (Overlay „Starting graphics engine“; nur DOM).

### 1.3 Rennen starten: `Xd(o)` (Z. 12914-12966)
Alle Menüs münden in `Xd`. EXPLORE: 13893-13897, QUICK RACE: 14639-14651, TIME TRIAL: 14677, Karriere: zM 13931,
Neustart im Pausenmenü: 15889.

| Feld | Werte / Wirkung (Beleg) |
|---|---|
| `trk` | 0 (einzige Strecke `Vl[0]`="FABLE CIRCUIT", Rundkurs, 8824) |
| `rev` | 0 vorwärts / 1 rückwärts → `G.dir=±1`, Start `G.a=70` bzw. `66` (xp 11687-11688) |
| `laps` | Runden (UI 1-9, 14554); EXPLORE `1e9` |
| `lp` | Route 0 FULL LAP / 1 HARBOR LOOP / 2 RIDGE LOOP (su 8966, vu 8978; RIDGE: Start + `wp=3260`) |
| `wx` | Wetter 0 AFTER RAIN, 1 SUMMER DAY, 2 SUNSET, 3 NIGHT, 4 HEAVY RAIN, 5 WINTER, 6 FOG AT DAWN (Xl 8851) → Grip `Xl[wx].g` (11698) |
| `st` | optionaler Sonder-Look >1: 7 SNOWSTORM, 8 SUN SHOWER, 9 RAIN AT NIGHT, 10 THUNDERSTORM, 11 WINTER SUNRISE, 12 SNOW AT NIGHT (cu 8967, hu 8974-8977, LOOKS[7..12] 7847-7985) |
| `mir` | 1 = gespiegelt (Canvas-CSS `scaleX(-1)` 12945, Lenkung invertiert 12759) |
| `traf` | Verkehr 0 keiner / 1 = 24 Fz. / 2 = 44 Fz. / 3 = 12 Fz. (+ Querverkehr; 11783, 11849) |
| `riv` | Gegner 0..5 (UI 1-5). Spieler startet hinten; bei `type:'T'` immer 0 (12921) |
| `diff`, `tier` | KI-Stärke 0 EASY / 1 MEDIUM / 2 HARD (hh 9735, Mh 9742) |
| `type` | `'R'` Rennen, `'S'` Zeitfahren, `'T'` gegen die Uhr (rechnet zum Start bis 900 s Referenzfahrt, Pp 12038, also teuer), `'D'` Duell (riv 1), `'X'` EXPLORE |
| `ev` | −1 frei, sonst Karriere-Index (dann `zM(i, tier)` nehmen) |
| `sc` | Abkürzungen je `ot[i]` (6 Stück): 0 gesperrt / 1 offen / 2 Pflicht (Oh 10062). In EXPLORE sind alle offen |
| `seed` | wird **immer** durch `Math.random` ersetzt (12918). Reproduzierbar nur mit `var R=Math.random; Math.random=()=>.5; Xd(o); Math.random=R;` |

Auto und Lackierung: `yu.own[i]=1; Fu(i)` (9399) **vor** Xd. Xd ruft `qd()` (12701) auf und lädt so das Modell.
Fremde Automodelle werden erst in der 2. Ladephase gebaut (eS 24016). Bereit ist eines, sobald `_l[CARS[i].ki].wheel` existiert
(sonst Verzögerung über `rS`, 12707). CARS: 0 KESTREL GT … 5 HAULAWAY (8786).

Rohschnipsel ohne Helfer (Modus „page“, nach `begin(0,-1)`):
```js
AM(); Xd({trk:0,rev:0,laps:1e9,wx:3,mir:0,traf:0,diff:0,riv:0,type:'X',ev:-1}); G.t=0; G.cd=0;          // EXPLORE Nacht
AM(); Xd({trk:0,rev:0,laps:2,wx:4,mir:0,traf:0,diff:1,tier:1,riv:3,type:'R',ev:-1}); G.t=0; G.cd=0;    // Rennen 3 Gegner
AM(); Xd({trk:0,rev:0,laps:1,wx:1,mir:0,traf:0,diff:0,riv:0,type:'S',ev:-1}); G.t=0; G.cd=0;           // Zeitfahren
AM(); Xd({trk:0,rev:0,laps:1e9,wx:4,st:10,mir:0,traf:0,diff:0,riv:0,type:'X',ev:-1});                  // Gewitter
AM(); zM(10, 1);                                                                                        // Karriere-Event 10 "WHITEOUT"
PAUSE=0; bd=null; pd.style.display='none'; keys={}; $d(); TM();                                         // zurück ins Menü
```
`AM()` (13768) blendet den Startbildschirm `#sp` aus. Das macht sonst `show()` (13155).
`__ff.start(o)` erledigt dasselbe samt Vorgaben, beendet ein laufendes Rennen und überspringt den Countdown.

### 1.4 Countdown und Intro überspringen
- Countdown: `G.t` beginnt bei −3,8 (11699). Die Physik läuft erst ab `t≥0` (Tp 11933). Die HUD-Ziffern zeigt gHud 12997-12998.
  **`G.t = 0; G.cd = 0;`** direkt nach Xd unterdrückt Wartezeit, Ziffern und „GO“. In Node geprüft: Bei t<0 steht das Auto.
  Damit entfällt auch der Start-Kameraschwenk (rk 18948 wirkt nur bei `G.t<−0,9`).
- EXPLORE setzt bereits `t=-0.01, cd=0` (12936). Ohne Korrektur blitzen kurz „1“ und „GO“ auf (nur DOM `#msg`).
- **Ladeblende** bei jedem Rennstart: `uL()` setzt den Schlüssel „r“, `lL()` setzt `iL.h=1` (23570-23581). Solange gilt,
  läuft die Simulation mit dt=0 (loop 23671), und es wird das eingefrorene Vorbild gezeigt (Wc 7311).
  Erst wenn alle Chunks um `cs` geladen sind (pL/vL 23599-23620, 4 Frames in Folge, xfStep 23628), folgt eine Überblendung von 0,3 s.
  **Warten auf** `G && !iL.h && iL.t >= iL.d` (= `__ff.visible()`; `iL` ist auch als `__st.xf` erreichbar, 23739).
- Ziel: Bei `D ≥ laps·L` ruft das Spiel `zp()` auf (12034). Dann übernimmt die KI, nach 2,8 s folgt der Ergebnisschirm (13123). EXPLORE endet nie.

---

## 2. Spielerauto versetzen, Tempo, Reset

### 2.1 Datenmodell
- `G` stammt aus `xp(o)` (11683-11890) und enthält u. a.:
  - `a` (Start-s), `dir` (±1), `L` (Rundenlänge = `E` = 7980 m), `laps`, `t` (Rennzeit)
  - `cars` (Spieler = `G.P`), `traf`, `sc`, `quiet`, `pv`/`pw`/`sw` (Render-Interpolation)
- Autoobjekt (Nh 9974-10052):
  - Rennweg `D`, Querablage `lat` (m, 0 = Mittellinie), Tempo `v` (m/s), Karosserie-/Bewegungswinkel `yo`/`va`, Anzeigewinkel `hd`, Lenkung `si`
  - Runde `lap`, Rundenstart `l0`, Rundenzeiten `lt`, Ziel `fin`/`ft`
  - Abzweig-Teil `bp` (0 = Hauptstrecke) mit Position `bu`, KI-Schalter `ai`
- **Streckenposition** `s = Ih(car) = lt(G.a + G.dir·D)` (10054); auf einem Abzweig gilt `ot[bp-1].s0+bu`.
  Bewegung entlang der Strecke über `Wh(car, ds)` (10085).
- **Runden** zählt Tp 11946-11954 so: Ist `floor(D/L) > lap`, dann gilt die Runde als fertig, und es kommen `Sp()`-Toast oder Ziel.
- Interpolation: `Ap()` rechnet in 1/120-s-Schritten (Ep 11916, max. 24 pro Aufruf) und **vertauscht danach Felder zum Rendern**
  (rd 12328, ad 12363). Teleport ist dagegen robust, weil ad() nur unveränderte Werte zurückschreibt und rd Sprünge über 3 m nicht interpoliert.
- Kamera und Auto-Pose stehen in **globalen Variablen**: `cs, kw, cv, Ew, Pl, Jw, ry, ty`. Gesetzt werden sie **nur in `ak()`** (19013-19024),
  und ak() tut bei `PAUSE` nichts (19011). Nach einem Teleport bei Pause müssen sie also nachgezogen werden (`__ff.syncCam()`).
  Die Render-Pose des Spielers berechnet `ny()` (18195-18239). Die Höhe ist **immer die Straßenhöhe**, eine Vertikalphysik gibt es nicht.
  Für Sprünge braucht es eigenen Zustand plus Versatz in ny(); Kamera (rk ruft ny) und Wagen folgen dann.

### 2.2 Teleport (in Node verifiziert; `__ff.teleport(s, v, lat)`)
```js
var g=G, p=g.P; ad(g);
var D=((g.dir*(s-g.a))%g.L+g.L)%g.L;                    // so dass Ih(P)==s (0 ≤ s < 7980)
if (g.o.type!='X' && D>g.L-100) D-=g.L;                 // knapp vor der Linie: negativ wie Startaufstellung
p.bp=0; p.bu=0; p.D=D; p.lap=Math.max(0,Math.floor(D/g.L)); p.l0=g.t;   // kein falsches Runden-/Zielereignis
p.lat=lat||0; p.v=v||0;
p.yo=p.va=p.hd=p.si=p.dr=p.dc=p.dh=p.hb=p.rv=p.ar=p.sq=p.so=p.sg=p.of=p.bt=p.nz=p.nf=p.skid=p.sb=p.rq=p.sl=p.jl=p.crp=p.bh=p.gh=0;
p.ws=-1; g.pv=null; g.qy=null; jv=null;                 // Puffer neu (Jp 12290/12309, Sichtkegel Vv 11325)
/* Globals wie ak(): */ var r=Vh(p); Pl=g.dir; cs=Ih(p); kw=p.lat; cv=p.v; Ew=0; brake=0; Pw=0; Jw=r[1]; ry=r[2]; ty=Jw<0?0:r[0];
Aw=null; Bw=1;                                          // Kamera einrasten, TAA/Bewegungsunschärfe-Verlauf löschen
lL();                                                   // Bild halten + Sim einfrieren, bis Chunks um s geladen sind
```
Node-Ergebnisse:
- EXPLORE `s=1500` ergibt `D=1430`.
- Rückwärts (`a=66`): `s=5000` ergibt `D=3046`, `s=60` ergibt `D=6`.
- Teleport auf `s=a−10` in einem 2-Runden-Rennen, danach Überfahren der Linie: `lap` bleibt 0.
  **Ohne** die Korrektur `D-=L` zählt eine Runde nach 1,33 s.
- Relativ verschieben: `Wh(G.P, 100)` gibt +100 m (`__ff.move(ds)`).

Streaming: Geladen werden 120-m-Chunks (67 Stück) um `cs`, Fenster etwa −450/+1400 m (jS 24520, _S 24526-24541, win 19495).
Nach weiten Sprüngen also `lL()` + warten, oder bei `PAUSE` mit `vL()` prüfen (`r=vL(); r[0]>=r[1]`).

### 2.3 Vorhandene Reset- und Teleport-Funktionen
- **`FX2rst()`** (15600-15671), „B · BACK ON THE ROAD“:
  - Es ändert nur die **Querposition** (freie Spur, bei Blockade 12× je 6 m zurück) und setzt `v` und alle Drift-/Schlupfzustände auf 0.
  - Bedingungen: `!ai && !fin && G.t>0 && !PAUSE && (so>3 || v<3)`.
  - Auslöser sind `Dl.rs=1` (Taste B/Backspace 17494, Touch-RESET 17617, Pad BACK 12756), das Jp pro Schritt abarbeitet (12323),
    sowie `p.rq=1` (Kriechen >4 s 10816, Rückwärts-Klemme 10827), das Tp direkt nach zv abarbeitet (11942).
  - Node: lat 3,0 wird zu −4,0, v=0.
- KI-Reset: Iv 11255 (`rq || so>4` setzt Querlage zurück und `gh=2`, Geist).
- `$h(car, s)` (10192): wechselt vom Abzweig zurück auf die Hauptstrecke.
- `Pp(t)` (12038-12060) ist die **eingebaute kopflose Referenzfahrt** und das Vorbild für Tests:
  `G=xp(o); G.P.ai=1; G.P.hv=1; G.P.va=null; G.t=0; G.quiet=1; G.ref=1; while(…) Ap(1/30)`.

### 2.4 Tempo, Autopilot, Eingabe
- `G.P.v` in m/s. HUD-Anzeige = `v·vk·3,6` km/h (13040). Höchsttempo `G.P.c.vm` (KESTREL ≈ 42,5 m/s).
- **Autopilot:** `G.P.ai=1`. Dann ruft Tp `Pv()` auf und fährt per KI `Iv` mit Tempo 0,9 (11937-11941).
  Node: 5 s von 25 m/s auf 38 m/s, lat ≈ −1,9.
  ⚠ Die KI nimmt offene Abkürzungen (in EXPLORE hatte sie nach 60 s „DOCK ALLEY“ genommen, `bp=3`).
  Für Tests auf der Hauptstrecke deshalb `sc:[0,0,0,0,0,0]`.
- **Tempomat:** Tp umhüllen und v vor jedem 1/120-s-Schritt setzen (`__ff.vhold(v)`). Ap ruft `Tp` global auf (11920), deshalb greift die Hülle.
  Node: Autopilot + 20 m/s ergibt in 3 s genau 60,3 m.
- Gas und Lenkung von Hand: `keys.u/d/l/r/n/h = 1` (Fd 12721-12726 liest das in jedem ak), oder Playwright `keyboard.down('ArrowUp')`.
  Bei Fensterwechsel (blur, 17638), Rennstart (Ud 12826) und Pausenende setzt das Spiel `keys={}` zurück.
- Lenkhilfe: `yu.as` 0..3 bzw. `HELP=[0,.35,.6,.85]` (10691). Bei `as=3` folgt das Auto Kurven zu 85 % selbst.

### 2.5 Streckenkoordinaten (aus ws.min.js in Node ausgelesen)
`E=7980`, Abtastung `DS=2`, Chunk `f=120`, `Ma=67`, Abzweige liegen bei `s ≥ et = 1e7`.
- `P(s)` liefert `[x,y,z,yaw,Krümmung]`, `at(s,lat,dy)` liefert `[x,y,z,yaw]`, `pt(s)` die halbe Fahrbahnbreite (3,7 m, auf Brücken 8, am Start 9,7).
- `lt(s)` rechnet modulo E. `nearest(x,z)` gibt `[s,lat,i]` zurück. y zeigt nach oben, die Fahrtrichtung ist `(sin yaw, cos yaw)`.
- `lat<0` ist wahrscheinlich die rechte Spur: Startaufstellung und KI-Linie liegen bei ≈ −2,4. Das ist ein Indiz, nicht geprüft.

| s (m) | Ort (PLACES 8829-8849, Toast im HUD) | s (m) | Ort |
|---|---|---|---|
| 0 / 70 | HILLTOP / Startlinie | 2868 | THE FLATS |
| 110 | THE HILL ROAD | 4460 | THE RIDGE |
| 790 | THE JUNCTION | 5280 / 5600 | RIDGE CREST / THE DESCENT |
| 1004–1640 | HARBOR BRIDGE (Brücke) | 6800 | NORTH BRIDGE (Brücke 6960–7320) |
| 1340 | PORT VIADUCT | 7360 | THE BACK ROAD |
| 1800 / 2208 | THE DOCKS / PALM BOULEVARD | Abzweige | FIELD CUT 4150→4650, FOREST PASS 4690→5110, DOCK ALLEY 1836→2396, QUARRY CLIMB 7420→7760, RIDGE TUNNEL 2893↔6580 |

---

## 3. Einstellungen (`localStorage['afterrain2d']`) und Bildqualität

`load()` (12653-12677) übernimmt **nur Schlüssel, die im Standard-`yu` (9324-9374) vorkommen und denselben Typ haben**.
`cam` gilt nur mit `cf:1`, sonst wird FAR erzwungen; `as` gilt nur mit `af:1` (12667-12668). `dbg/rt/ul` werden immer auf 0 gesetzt (12670).

| Schlüssel | Bedeutung (Beleg) | schnellster Testwert |
|---|---|---|
| `q` | PICTURE 0 AUTO, 1 LOW, 2 MEDIUM, 3 HIGH, 4 ULTRA. Setzt `cw=q−1` und damit Preset `jf[q−1]` (15464-15472, eg 15848) | **1** |
| `aa` | ANTIALIASING 0 = auto (Desktop an), 1 an, 2 aus (oL 23534, Hf 23538, Xc 7482) | **2** |
| `mus`, `snd`, `mv`, `sv` | Musik/Ton an-aus, Lautstärke 0..10 (tg 15818, iM 13573) | **0,0,0,0** |
| `cam` + `cf` | Kamera 0 CHASE, 1 FAR, 2 BUMPER, 3 MID, 4 WIDE (dM 13717) | `cam:0, cf:1` |
| `hn` | Hinweiszeile im Rennen (13017) | 0 |
| `tb`, `tm`, `ts`, `tt`, `tg`, `sc` | Touch-Bedienelemente / Steuerkarte auf dem Startbildschirm | `tb:0, sc:0` |
| `as` + `af` | Lenkhilfe 0..3 | nach Bedarf |
| `mph` | Anzeige in mph | – |
| `fps` | wird nirgends benutzt | – |

**Eine Auflösungsskala gibt es nicht als Einstellung.** Sie lebt nur zur Laufzeit in `scale`.
- Presets `jf` (6205-6210):
  `[{sm:0,ao:0,ssr:10,taa:0,mb:0,bl:3,rain:300}, {sm:1024,…}, {sm:1536,ao:1,…}, {sm:2048,ao:1,ssr:52,taa:1,mb:16,bl:6,rain:1400}]`
  (sm Schattenkarte, ao, ssr Schritte, taa, mb Bewegungsunschärfe, bl Bloom-Stufen, rain Tropfen).
- Leiter `_w` (17715-17724): `Ww` 0..7 entspricht `[Preset, scale]` = [3,1] [3,.85] [2,.85] [2,.7] [1,.7] [1,.56] [0,.56] [0,.45].
  Daraus macht `fL()` (23537) `Xc()` und `scale`. `size()` (23540) wird in jedem Frame aufgerufen und rechnet Canvas = `innerWidth·dpr·scale` (max. 2,4 MP).

**Automatische Qualitätsregelung – unbedingt festnageln:**
1. loop 23722-23734:
   - Frames >24 ms zählen `Sw` hoch. Ab 10 (bzw. 36) solchen Frames folgt `Ww++` und damit eine Stufe schlechter.
   - **Falle:** Ist nach 4 Stufen die Framezeit immer noch über 80 % des Ausgangswerts, setzt das Spiel `Ww=0` (**volle Qualität!**) und `ST.lvk=1`.
     Unter SwiftShader ist das durchaus wahrscheinlich.
   - `yu.q` hält das **nicht** an, die Auflösung sinkt trotzdem.
2. `ML()` 23744-23754: passt im Rennen hoch und runter, aber nur bei PICTURE=AUTO (`!cw`).

Festnageln (`__ff.quality(scl, lvl)`), wirkt sofort:
```js
ST.lvk=1; yu.q=1; yu.aa=2; eg(); scale=0.6; size();   // eg → cw="0", fL → Xc(0) = jf[0], TAA aus
```
Danach ruft nichts mehr `fL()` auf (Aufrufer nur 15848, 23731, 23747, 23752, 24958), `scale` bleibt also.
`toDataURL` liefert die **interne** Auflösung. Für Fotos daher eher `scale=1` bei kleinem Viewport (z. B. 960×540) mit LOW.
⚠ Ungetestet: weiter sparen mit `jf[0].ssr=0; jf[0].rain=0; jf[0].bl=1; eg();` (Shader brechen bei `NS<1` ab).
⚠ Ganz ohne Audio-Graph: vor `begin` `AUDIO.init=function(){}`. `AUDIO.ctx` bleibt dann `null`, und alle Audiopfade sind darauf abgefragt.

---

## 4. Pause, Zeitlupe, fester Zeitschritt, Einzelschritt

- **Anhalten und trotzdem rendern:** `PAUSE=1` (globale Variable 8776).
  ak() kehrt sofort zurück (19011), Partikel stehen (19072), loop() rendert weiter (drawNow 23678).
  **Nicht `sg()`** benutzen (15874): Das öffnet das Pausenmenü und hält den Audio-Kontext an.
  Die Kamera gleitet während der Pause weiter zum Ziel. Sofort einrasten mit `Aw=null`.
- **Einzelschritt:**
  - `PAUSE=0; ak(1/60); PAUSE=1;` (`__ff.step(dt,n)`): Physik + `T` + Partikel + Kamera-Globals. dt ≤ 0,2 s, weil Ap höchstens 24×1/120 s rechnet (11920).
  - Reine Physik: `Ap(dt)`, ein Teilschritt `Tp(Ep)` (Ep=1/120).
- **Zeitraffer ohne Bild:** `for(..) Ap(1/30)` wie Pp() (`__ff.sim(sec)`). Node: 60 s Simulation in 0,1 s. Danach `syncCam()`.
- **Fester Zeitschritt / Zeitlupe:** loop rechnet `dt=min(0.1,(t−qw)/1e3)` (23664).
  Eine Hülle übergibt `t = qw + 1000·dt`, dann bekommt jedes Bild genau `dt` (`__ff.fixedDt(1/60)`, Zeitlupe z. B. `1/240`).
  Das schaltet nebenbei die Absenkung aus, weil dt < 24 ms ist.
  `qw` darf nicht von Hand auf `performance.now()` gesetzt werden: Ein negatives dt verschiebt den Akku `G.ac`.
- **Bild für Bild:** `__ff.holdLoop(1)` hält die rAF-Kette an. `__ff.frame(dt)` macht dann genau einen synchronen loop-Durchlauf (Simulation + Render).
  Direkt danach in **derselben** evaluate-Runde `__ff.shot()` aufrufen; das geht auch ohne `preserveDrawingBuffer`.
  Weiter mit `__ff.holdLoop(0)`. Doppelte Ketten fängt die Hülle über den rAF-Zeitstempel ab.
- Warten: `__st.frames` zählt jeden loop-Durchlauf (23722), `__ff.frames(n)` liefert ein Promise.

---

## 5. Kamera

- Modi `yu.cam`: 0 CHASE, 1 FAR, 2 BUMPER, 3 MID, 4 WIDE. Taste C/`Cd()` schaltet in der Reihenfolge `mM=[0,3,1,4,2]` weiter (12768, 13718).
  - Setzen: `yu.cam=n; Aw=null;` (+ `Sd()` speichert).
  - Abstand `4,3·iy`, Höhe `1,9·sy` (18244-18247, iy=[1,1.922,1,1.3256,2.7]).
  - FOV horizontal 1,38 rad, dazu ein Speed-/Nitro-Zuschlag (19004).
  - **BUMPER blendet den eigenen Wagen aus** (`J`, 22808/22925), mit freier Kamera also nicht verwenden.
- Ablauf: `aL()` (22705) ruft `dA(rk(t))` auf.
  - `rk()` (18936-19008) liefert `{eye, tg, c:Pose(ny), right, up, fov, [fy], [sh]}`.
  - `dA()` (20350) ersetzt die Kamera nur in der Menü-Vorführung (zE 19863).
  - In Wiederholungen kommen TV-Kameras (`Tk` 19270), in der Garage `$y`.
  - Vertikales FOV = `r.fy || min(2·atan(tan(fov/2)/aspect), 1,15)` (22711).
- **Freie Kamera** über eine Hülle um `rk` (`__ff.cam(eye, tg, fov)` / `__ff.camTrack(ds, side, h, fov)`, in Node geprüft):
  ```js
  var rk0=rk; rk=function(t,r){var c=rk0(t,r),f=window.__cam; if(!f) return c;
    var o=f.tg[0]-f.eye[0], z=f.tg[2]-f.eye[2], i=Math.hypot(o,z)||1; Wv=[f.eye[0],f.eye[1],f.eye[2],o/i,z/i];
    return {eye:f.eye.slice(), tg:f.tg.slice(), c:c.c, right:[-z/i,0,o/i], up:[0,1,0], fov:f.fov||c.fov};};
  // Beispiel: 15 m vor dem Auto, 5 m seitlich, 2,5 m hoch, Blick aufs Auto
  var e=at(lt(Ih(G.P)+G.dir*15),5,2.5), c=ny(); window.__cam={eye:[e[0],e[1],e[2]], tg:[c.x,c.y+0.8,c.z], fov:1.0}; Bw=1;
  ```
  - `right` wird für Shader und Partikel gebraucht (8606, 23389), `Wv` für Partikel-Culling (22379), `Bw=1` setzt den Verlauf von TAA und Bewegungsunschärfe zurück (22736).
  - Culling/LOD richten sich nach der Kamera (Vk 19572, `FE.own`), **Streaming aber nach `cs`** (Auto-Position).
    Die Kamera sollte deshalb höchstens etwa 300 m vom Auto entfernt bleiben; für andere Orte das Auto hinteleportieren.
  - Im Menü ohne `G` müsste man `dA` statt `rk` umhüllen (⚠).

---

## 6. Titel, Credits, Version, Ortsnamen (alle Schnipsel auf Eindeutigkeit geprüft)

**HTML** (gepackt und entpackt gleich; im gepackten `index.html` stecken die Skripte LZMA-gepackt in `<script id="pk">`
und werden als `ws`/`js` angehängt):
- `<title>Fast &amp; Fable</title>`, `<meta name="apple-mobile-web-app-title" content="Fast &amp; Fable">`
- Logo: `<h1 id="wm" aria-label="Fast &amp; Fable"><svg viewBox="48 259 1518 457">` mit 15 `<path>` und Inline-Skript,
  das die Pfaddaten dekodiert. Umbenennen heißt: `<svg>…</svg><script>…</script>` im `h1` ersetzen.
- **Credit-Zeile**: `<div id="bld" data-b="round 151 · build d8e0c0774 · release, packed">Version 1.151 - A game by Chris Benjaminsen</div>`.
  Sie ist immer sichtbar (fixed, unten Mitte, z-index 9) und auch im Rennen (kein JS blendet sie aus).
  **Natürlicher Ort für den Herkunftsvermerk.**
  Achtung: `#bld`-`data-b` dient als Cache-Schlüssel der Vorschaubilder `ff_pv_<build>_` (ab 14478-14480). Ändern ist unkritisch, die Vorschauen werden neu gerendert.
- `<html data-b="round 151 …">`, `<meta name="build" content="ii1">` (`ST.build:"ii1"` 17674).

**main.min.js** (je genau 1×):

| Schnipsel | Wo / Zweck (main.js) |
|---|---|
| `"><div class="kk">FAST &amp; FABLE</div><h2>'+kd` | Kopf jedes Menüs (draw 13188) |
| `<div class="kk">FAST &amp; FABLE</div><h2>CAREER</h2>` | Karriere (14253) |
| `<div class="kk">FAST &amp; FABLE</div><h2>RESULT</h2>` | Ergebnis-Vorwärmung (lg 15966) |
| `{title:"Fast & Fable",text:"Race my time in Fast & Fable"` | Teilen (17165) |
| `another version of Fast &amp; Fable</b>` | Text zu Share-Links (17286) |
| `["FAST & FABLE GRAND PRIX",0,2,2` und `"FAST & FABLE GRAND PRIX":"Champagne Light"` | Karriere-Event 14 **und** Musikzuordnung `Wd` (12846-12864, Schlüssel = Eventname → nur zusammen umbenennen) |
| `e.fillText("FAST & FABLE",840,961,348)` | Textur-Atlas, Start-/Ziel-Banner (18001) |
| `o(0,0,"FBL 5·2","FAST&FABLE",1)` | Nummernschild des Spielerautos (17770) |
| `c="fast-and-fable-"` | Dateiname von Videoaufnahmen (25103) |
| `Vl=[{n:"FABLE CIRCUIT"` | Streckenname (8824); erscheint nur im Share-Text (17269) |
| `.game="afterrain-2"` | Analytics-Kennung, sendet nichts (24862; es gibt kein fetch/XHR/Beacon) |

**ws.min.js** (Schilder in der 3D-Welt): `en(-.3,3.1,-.05,"FABLE",1,A,0,1)`, `en(.25,-.3,-.06,"FABLE",.6,[.2,.95,1],3,1)`, `en(.2,4.55,-7.53,"FABLE WORKS"`.

**Ortsnamen im Rennen:** gHud 13122-13123 `var I=Yl(Ih(a));… toast(PLACES[I][1])` (eindeutig: `toast(PLACES[I][1])`).
Das ist ein Toast in `#tst` für 1,5 s, sobald ein neuer Abschnitt beginnt (`r.t>1`, nicht im Ziel). Die Liste steht in `PLACES` (8829-8849),
die Namen der Abzweige kommen aus `ot[].nm` (ws). Weitere Texte: Eventnamen `du[i][0]` (8985ff.), Wetter `Xl`/`cu`/`LOOKS[i].n`,
Schild-Atlas („RIDGE TUNNEL“ u. a., Gw 17731ff.).
**Nicht umbenennen:** Speicherschlüssel `afterrain2d`, `ff_epoch`, `ff_pv_*`, `ffsr`, `ar2rt` (Spielstände, Moduswahl).
`_p()` (12186) ist ein Versions-Hash aus `Np=62`, Rundenlänge `E` und den Tuning-Werten. Ändern Stunt-Strecken `E`, passen alte Share-Links und Geister nicht mehr (das ist so gewollt).

---

## 7. Worker (`rf=1`) und Hauptthread – Regeln für neuen Code

- **Worker-Blob** (If 6122-6127): `"var RWC="+JSON+";\n"` + Text von `<script id="ws">` + `"\n;\n"` + `js.textContent.slice(js.indexOf("/*@RW*/"))`.
  - Also main.js **5482 bis Ende** (in main.min.js „Zeile“ 3 nach `\n/*@RW*/\n`).
  - Die Zeilen **1–5481 (AUDIO-Modul) laufen nur auf der Seite.**
  - Zusätzlich laufen 2–6 Pool-Worker nur mit `ws` (6127, 6155-6175; im Modus „page“ startet sie `ez`, 24679).
  - `ws`-Code läuft also in drei Umgebungen.
- `RWC` (6102-6120) enthält: `hr` (location.href), `ls` (**nur `afterrain2d`**), Viewport/dpr/Screen, UA, Audiozustand, Tracks, `el:{go:{disabled}}`, `pv` (Vorschauen).
- Im Worker ersetzt Shim-Code (5698-5775) die echten Objekte:
  - `window=self`; `localStorage` liegt in RWC.ls, Schreibzugriffe gehen als `"ls"` an die Seite.
  - `document.getElementById(id)` liefert ein Proxy-Element: nur `style.*`/`dataset.*` setzen, dazu `textContent, innerHTML, className, disabled, ariaValueNow`,
    `addEventListener` (Ereignisse kommen serialisiert, `target` ist eine Kette aus `{dataset:{i,a}}`), `getBoundingClientRect`. `querySelector` liefert `null`.
  - `document.createElement()` liefert **immer** eine `OffscreenCanvas(1,1)`. `document.body`, `location`, `sessionStorage` und `matchMedia` gibt es nicht.
  - `AUDIO` ist ein Stub, der Aufrufe per `"au"` weiterleitet.
  - `requestAnimationFrame` wird von der Seite getaktet (`"t"`-Nachrichten, Cf 5994).
- **Regeln für neuen Code, der in beiden Umgebungen läuft:**
  1. Hinter dem Marker einfügen; vor dem Marker läuft er nur auf der Seite und kennt dort `rf` noch nicht.
     `"/*@RW*/"` steht **zweimal** in main.min.js: als Marker und als String in If(). Die **erste** Fundstelle muss der Marker bleiben,
     also diesen Text nicht davor einfügen, und der Minifier muss den Kommentar erhalten.
     Eindeutiger Anker: `\n/*@RW*/\n`.
  2. Kein echtes DOM. Reines DOM nur hinter `if(!rf)`. Aus dem Worker heraus über RPC:
     `rf ? of.push(["","c","name",[args]]) : name(args)` plus auf der Seite `void 0!==Sf&&(Sf.name=function(){…})`
     (Muster: Sf 5776, Sf.fs 15587, Sf.tilt 15822, Sf.rv 16201, Sf.rpCp 17172). Die Seite führt `Sf[n[2]].apply` aus (5951).
  3. Neue Einstellungen gehören **in den `yu`-Standard (9324)**. Sonst wirft `load()` sie weg, und neue localStorage-Schlüssel kommen im Worker nicht an.
  4. Alles liegt in **einem** globalen Namensraum (ws + js). Kurze Namen kollidieren mit Minifizier-Globals (`ff`, `G`, `Q`, `E`, `P`, `t`, `f`, `q` …). Ein eigenes Präfix verwenden, etwa `__stx`.
  5. Fehler: Ein Fehler in den ersten 120 Frames im Worker löst `kf` aus (5569-5571, 5578), dann `hostFail`.
     Das Spiel fällt dauerhaft in den Modus „page“ zurück, der Grund steht in `sessionStorage.ar2rt`.
     Auch der **Watchdog** löst das aus: kein Worker-Lebenszeichen für 3 s bzw. 20 s vor dem Start (Cf 6003-6007), was unter SwiftShader passieren kann.
     Nach Testläufen deshalb `__st.rt` und `sessionStorage.ar2rt` prüfen.
  6. Im Worker-Modus sind `G`/`ST` auf `window` nur die leeren Seitenkopien (`__st.rw={fr,st}`). Steuerung und `toDataURL` funktionieren **nur im Modus „page“**,
     im Worker-Modus gehört der Canvas der OffscreenCanvas.

---

## 8. Einhängepunkte in `main.min.js` (je genau 1× vorhanden, geprüft)

| Schnipsel | Zweck | main.js |
|---|---|---|
| `\n/*@RW*/\n` | Grenze Seite/Worker | 5482 |
| `var Sf={uiPut:` | RPC-Tabelle Worker→Seite | 5776 |
| `function hostGo(t){` / `function begin(t,r){` | Start | 5811 / 24886 |
| `function If(){` / `function Lz(){` / `rf\|\|Rz()` | Modus-/Boot-Entscheidung | 6060 / 24926 / 25147 |
| `jf=[{sm:0` / `_w=[[3,1]` / `function fL(){` / `function size(){` / `function eg(){` | Qualität/Auflösung | 6205 / 17715 / 23537 / 23540 / 15847 |
| `function load(){` / `ST=window.__st={` | Einstellungen / Status | 12653 / 17658 |
| `function Xd(t){` / `function xp(t){` / `function Qd(t){` / `function $d(){` | Rennstart / Rennzustand / Wetter-Look / Ende | 12914 / 11683 / 12967 / 12970 |
| `function ak(t){if(G){if(PAUSE)return;` | Sim-Schritt pro Frame | 19009 |
| `var Ep=1/120;` / `function Ap(t){` / `function Tp(t){` / `function zv(t,r,a){` | Physik (Akku, Teilschritt, Spielerauto) | 11916-11923 / 10693 |
| `function Ih(t){` / `function Wh(t,r){` / `function Jp(t){` / `function rd(t){` / `function ad(t){` | Streckenposition, Bewegung, Eingabe/Reset, Interpolation | 10054 / 10085 / 12272 / 12328 / 12363 |
| `function FX2rst(){` | Zurück auf die Straße | 15600 |
| `function ny(){` / `function rk(t,r){` / `function aL(t){var r=dA(rk(t))` / `function dA(t){` / `function Tk(t,r){` | Pose / Kamera / Frame-Aufbau | 18195 / 18936 / 22705 / 20350 / 19270 |
| `function loop(t){` / `function drawNow(t){` / `function xfStep(t){` / `function ML(t){` / `function render(t){` | Hauptschleife, Ladeblende, Qualitätsautomatik, Rendern | 23657 / 23646 / 23621 / 23744 / 8195 |
| `function gHud(){` / `toast(PLACES[I][1])` / `PLACES=[[0,"HILLTOP"]` | HUD, Ortsname | 12980 / 13123 / 8829 |
| `Xl=[{n:"AFTER RAIN"` / `Vl=[{n:"FABLE CIRCUIT"` / `function Zl(){` | Wetterliste / Strecke / Epoch-Löschung | 8851 / 8824 / 8862 |
| `function sg(t){` / `function TM(){` / `function LM(){` / `function AM(){` / `function MM(t){` / `function Cd(){` | Pause-Menü / Menüs / Kamera | 15874 / 13785 / 13886 / 13768 / 13719 / 12768 |
| `Np=62` / `function _p(){` | Versions-Hash | 12121 / 12186 |

---

## 9. Offen / ungetestet (⚠)
- Im Browser nicht ausprobiert: begin(0,-1), Xd/`__ff.start`, `__ff.quality` (eg/size), Ladeblende nach Teleport (lL/xfStep), loop-Hülle und Einzelbild,
  freie Kamera im Bild, `toDataURL`, AUDIO-Stub, Abschalten über `id="js"`.
  Logik und Formeln sind in Node bestätigt.
- `lat`-Vorzeichen (links/rechts) nur per Indiz bestimmt.
- Abzweige (`bp>0`): Der Teleport setzt das Auto immer auf die Hauptstrecke. Zum Platzieren auf einem Abzweig `bp`/`bu`/`b0` analog zu Qh (10177) setzen (nicht ausgearbeitet).
