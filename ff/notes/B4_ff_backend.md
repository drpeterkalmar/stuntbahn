# B4 – „Fast & Fable“ als Render-Backend („Fremdmodus“)

Stand 2026-12-03 · Grundlage: Original `ff/ref/*` (unverändert), lesbare Fassung `ff/notes/pretty/main.js` / `ws.js`
(Zeilennummern unten = pretty). Prototyp: `ff/proto/B4/` (patches.json, ffb.js, build_probe.mjs, node_probe.cjs, ffr_demo.js).
Kennzeichnung: **[gelaufen]** = in Node ausgeführt bzw. per `str.count` geprüft; **[abgeleitet]** = aus dem Code gelesen, nicht ausgeführt
(Browser/WebGL gibt es auf dem Server nicht).

## 0. Kernaussagen

1. **Fremdmodus mit 21 String-Patches auf dem Original und einem Zusatzskript `ffb.js` (16 KB).** ws.min.js bleibt unberührt.
   main.min.js bekommt 18 Patches: 14 neue (B4-0 … B4-13) und 4 aus der Stunt-Kette, die wörtlich übernommen werden (A12, A18, A15, A15b).
   Die Hülle bekommt 3 Patches. Jeder Anker steht genau 1× im Original **[gelaufen]**. Auch nach der kompletten Stunt-Kette
   (`src/patches.mjs`, 50 Patches, plus `stunt_ws.js`) stehen alle B4-Anker noch genau 1× da. 5 B4-Patches sind dort identisch
   enthalten und entfallen **[gelaufen]**.
2. **Boot:** Der Hauptthread-Modus „page“ ist fest gesetzt (B4-1 in `If`). Statt 39+11 Welt-Jobs baut der Fremdmodus nur die
   6 Automodelle (B4-2 in `eS`). Es werden keine Kurs-Chunks angefordert (B4-3 `_S`). Die F&F-Schleife `loop` läuft nur noch, bis alles bereit ist,
   und meldet sich danach selbst ab (B4-4). „Bereit“ heißt: Shader gelinkt (`Es/Ts`), Schilder-Atlas `ac`, Laub-Textur `nc` und
   die 6 Modelle `_l[k].{m,meta,wheel}` sind da. Himmel, Licht und Wetter (LOOKS, `cl`) hängen **nicht** am Kurs.
   Der Lade-Block `bL` („warm“, Start-Knopf, `xL=1`) wird nie wahr, weil `HS()` `bw.road/terrain/far` verlangt. Damit startet kein Menü,
   kein Rennen und kein Ton. `begin()` ist zusätzlich gesperrt (B4-12) **[gelaufen, Node]**.
3. **Pro Bild:** Der Gast ruft `FFR.frame({cam, cars, env})` auf. Daraus wird `aL(dt)` (mit Fremdkamera B4-5 und Fremdautos B4-7),
   dann `FFR.post`, dann `render(qa)`. Simulation (`ak`/`Tp`), Eingabe, Audio, HUD und Kamera-Logik (`rk`/`dA`) laufen nicht.
   Die Zählung in Node bestätigt das: `rk, dA, JR, Tk, xy, bR, sR, fE, wT, rotors, gantry, rE` jeweils 0 Aufrufe **[gelaufen]**.
4. **Kamera:** Möglich sind Position + Quaternion (three.js-Konvention: Blick −Z, oben +Y) oder eine Sicht-Matrix oder `pos/tg/up`.
   Dazu kommt der **senkrechte** Bildwinkel `fovY`. Die eigenen F&F-Kameras liefern dagegen einen *waagrechten* Winkel, den `aL` umrechnet
   und auf 1,15 rad begrenzt. Feste Werte: near 0,25, far 9600. Für TAA wird `VA[Cw%8]` in `proj[8]/[9]` addiert.
   Das Vorbild steckt in `Lw` (vpn), `Dw[id]` (Matrizen) und `Iw` (Auge); `cut` setzt alles zurück.
   In Node stimmen `qa.view` (Abweichung < 2e-6) und `qa.vpn` (relativ < 2e-6) mit einer unabhängigen Rechnung überein **[gelaufen]**.
5. **Autos:** 1–8 Einträge mit voller Karosseriematrix. Sie landen **bitgleich** in `qa.movers`.
   Die Räder kommen entweder als 4 Matrizen (B4-8/B4-9) oder werden aus `steer/spin/travel` berechnet, genau wie `st()` im Original
   (in Node bitgleich nachgerechnet). Die Vorbild-Matrizen `pm` stammen aus dem Vorbild und hängen an einer **stabilen id**.
   Der Lack läuft über `jl`/`Pd`. Scheinwerfer- und Bremslicht-Richtungen kommen aus der Matrix (A15/A15b), stimmen also auch kopfüber **[gelaufen]**.
6. **Was am F&F-Kurs hängt, ist aus:**
   - Federung `xy` und Reifenspur/Gischt `bR`/`sR` (ff-Einträge, A12/A18)
   - Kuppen-Abschattung der Scheinwerfer `nT`/`aT`/`eT` (B4-11) und Tunnel `YE` (B4-10)
   - Garagenhalle, Ampeln `eE`, Rauchsäulen `Ow`, Lichtpunkte `Ba`, Windräder/Portal/Boote/Hof (über `xL=0`)
   - Umgebungsverdeckung `envOcc`
   Was davon wieder gebraucht wird, setzt der Gast über `env` **[gelaufen]**.
7. **Chunks:** Im Fremdmodus ist `FE.own=0`. Sichtbar ist ein Chunk dann über sein **xz-Rechteck `bb`** und den Kamera-Keil `jE` (19921):
   - Bis 0,45·375 m ≈ 169 m immer sichtbar, ab 1150 m nie (Desktop; Handy 90/800 m), dazwischen nur im Keil.
   - Schattenwerfer zählen nach Abstand zu den Kaskaden-Zentren (Auge+17 m·vorn bis 95 m, Auge+150 m·vorn bis 330 m).
   - Räumliche 120-m-Kacheln eines 1,2 km-Geländes = 100 × `FFR.addChunk(id, mesh)`. Alle bleiben geladen, die Auswahl läuft je Bild.
   In Node: Chunk „nah“ sichtbar und in beiden Kaskaden, „hinten“ (410 m) und „fern“ (1,5 km) verworfen **[gelaufen]**.
8. **Kontaktschatten (`uSh/uSz`) gibt es nur im F&F-Straßen-Shader** (1× `uniform vec4 uSh[8]…`). Auf eigener Geometrie wirken sie nicht.
   Autoschatten kommen dort aus den Shadow-Maps (Kaskaden um die Kamera, nicht um ein Spielerauto) **[abgeleitet]**.
9. **Beleg:** `node_probe.cjs` lädt `ws + ffb + main` gepatcht mit DOM-Stubs. Es fängt `render()` ab und prüft **50/50 Punkte grün** **[gelaufen]**.
   `build_probe.mjs` schreibt `out/probe.html` (1,54 MB entpackt). Alle Skriptteile bestehen `node --check` **[gelaufen]**.
10. **Größte Risiken:**
    - Im Browser ist **nichts** geprüft: WebGL-Bild, Worker-Timing, umgekehrtes Z (`Gf`), Leistung.
    - F&F braucht im Wirt-Dokument seine **ganze Hülle** (DOM-Ids, CSS) und setzt hunderte Kurz-Globals auf `window`.
      klassik ist ES-Modul und schreibt nur `window.__*`, eine Kollision ist also unwahrscheinlich, aber ungeprüft.
    - Im page-Modus gibt es **kein** Wiederherstellen nach WebGL-Kontextverlust.
    - Fremdautos haben **keine Federung und keine Rad-LOD**. Scheinwerfer sind bei allen Fremdautos immer an, `uHl` gilt global.

---

## 1. Boot-Anatomie

### 1.1 Ablauf und Threads [abgeleitet; Ergänzung zu A4 §1/§7]
`rf || Rz()` (25147) → `Rz` (24917: Elemente `#c/#go/#on/#sp`, `CL()`, `GA()`, `setTimeout(Lz,30)`) → `Lz` (24926):
1. `AUDIO.warm()` per `setTimeout(…,0)` (24927-24934) – legt einen angehaltenen AudioContext an.
2. `If()` (6060) entscheidet **Render-Worker** (OffscreenCanvas, Seite reicht nur Eingaben/Ton durch) oder **„page“**.
   „page“ gilt bei `nf`/`sessionStorage.ar2rt` oder wenn `OffscreenCanvas/Worker/MessageChannel/transferControlToOffscreen` fehlen (6087-6097).
3. Im page-Modus: Gerätetest (24940-24950), `Lc(Bf,Uw)` (7142: `getContext("webgl2",{antialias:!1,alpha:!1,depth:!1,stencil:!1,powerPreference:"high-performance"})`),
   `sw()`, `fL()` (Qualität), `gz()` (24808) **oder** `xz()` (24838), dann `size()`, Listener, `requestAnimationFrame(loop)`.
4. `gz()` startet den **Welt-Worker-Pool**: `ez(<ws-Text>, cz())` (24679; `cz` 24752: 2–6 Worker = Kerne−1, Handy ≤ 2).
   Danach `XS()` (Atlas + Laub als `steps`) und `eS()` (Jobliste) → `fz(job)`. Die Ergebnisse gehen per `onmessage` direkt an `rx()` (24637).
5. `loop` (23657) → `bL(6)` (23755) arbeitet `steps` ab, ruft `Ts(0)` (Shader fertig?), `_S()` (Chunk-Streaming) und `oS()`.
   Sobald `HS()` (24567) wahr ist, läuft der „warm“-Block (23780-23800): `xL=1`, `aL`×14, `drawNow`, Vorschau. Danach folgen `warm2` (23805) und
   `GO.disabled=false` (23829-23837).

Threads im Fremdmodus: **Seite** (Rendern + FFR) + **Welt-Worker-Pool** (nur die 6 Auto-Jobs, danach untätig). Es gibt keinen Render-Worker.

### 1.2 Hauptthread erzwingen
- **B4-1** (If, 6078): Nach `if(rf)…` folgt `if(FFR.on)return ST.rt="page (FFR)",0;`. **[gelaufen]**: `ST.rt === "page (FFR)"`.
  Als Gegenprobe mit `FFR.on=0` meldet Node den Originalweg („page (this browser cannot draw in a worker)“).
- Ohne Patch ginge es auch mit `sessionStorage.ar2rt="…"` vor dem Laden (6087). Das gilt aber für den ganzen Tab und ist nicht robust.
- **B4-0** (5482-5483, Anker `\n/*@RW*/\nvar rf=`) sorgt dafür, dass `var FFR=self.FFR||{on:0}` immer existiert. Die Zeile steht hinter dem Marker,
  also auch im Render-Worker-Blob (A4 §7). Der Marker bleibt die erste Fundstelle.
- **Reihenfolge der Skripte:** `#ws` → **`#ffb`** → `#js` (main). `ffb.js` setzt `FFR.on=1`, *bevor* `Rz()` (letzte Zeile von main) `Lz` plant.
  Bei der Reihenfolge main → ffb hinge das am 30-ms-Timer, und der Parser darf zwischen zwei Skripten nachgeben.

### 1.3 Was beim Laden gebaut wird

| Was | Wo | Ergebnis | am F&F-Kurs? |
|---|---|---|---|
| Jobliste `Vo()` | ws 43772 | `road`, `car`×6, `land`×Le, `br`×ot.length, `tw`, `traf`×No.length, `far`, `glows`; Original: Phase 1 = 39, Phase 2 = 11 Jobs **[gelaufen]** | ja, außer `car` |
| `Ko("road")` → `te()` | ws 43783 | `bw.road` (Fahrbahn mit s/lat-Shader) | ja |
| `Ko("car",k)` → Modellbaukasten `r({kind})` | ws 43784 | `body` + `wheel` → `rx` → `fS` (24058) → `_l[k]={m,meta,wheel}`; Spielerauto `qd` (12701) → `lw` | **nein** |
| `land` (`Se`), `br` (`_e/ao`), `tw`, `traf` (`No`), `far` (`To`), `glows` (`Wa` → `Ba`) | ws 43792-43816 | Gelände, Brücken, Verkehr, Fernkulisse, Lichtpunkte | ja |
| `chunk` (`Qn(a)` → `stat`+`veg`) | ws 43821; Anforderung `need` 24498 über `_S` 24521 | 120-m-Abschnitte **entlang s** (`f=120`, `Ma=67`, `OS(a)`; Rechteck `OE(c)` aus fester Tabelle, A2), Upload schrittweise in `MS` (24132) | ja |
| `gar`, `cpk`, `rim`, `clod` | ws 43817-43820, 43785-43791 | Garagenhalle, Kennzeichen, Felgen, Auto-LOD (nur bei Bedarf) | gar: ja; Rest nein |
| Atlas `ac` (`Gw` 17731), Laub `nc` (`Vw` 18061) | `XS` 24659 (2 `steps`) | Texturen per Canvas-2D | nein |
| Shader | `prog/sh` 6586-6595, `As` 6596 (`KHR_parallel_shader_compile`), `Ts` 6603, `Es` 6583 (fertig oder > 60 s) | `ys=1` | nein |
| Himmel/Licht | `Qd` 12967 → `cl` 7804 (Sonne `Zs`, `el[]`, `ol=1` → `ll()` 7829 im render) | LOOKS[nl] | nein |

### 1.4 Kleinster Weg ohne eigenen Kurs (umgesetzt)
- **B4-2** `eS` (24016): `if(FFR.on)return[FFR.jobs(),[]]`. `FFR.jobs()` = `[["car",CARS[k].ki]…]` (6 Einträge) und schaltet `AUDIO.warm` stumm
  (Lz ruft es erst per `setTimeout(…,0)` auf, also nach `eS`) **[gelaufen]**.
- **B4-3** `_S` (24521): kein `need()`. Ohne den Patch fordert `_S` auch ohne Kurs Chunks um `cs` an (Gegenprobe: 3 Anforderungen) **[gelaufen]**.
- **B4-4** `loop` (23657): `if(FFR.on&&FFR.ready())return;` steht **vor** `requestAnimationFrame(loop)`. Bis zur Bereitschaft lädt die Schleife normal,
  danach tickt F&F nicht mehr. Ein leerer `loop`-Aufruf nach der Bereitschaft meldet kein rAF mehr an **[gelaufen]**.
- `FFR.ready()` prüft `gl`, dann `ys` (sonst `Es()` → `Ts(1)`), `ac && nc` und die 6 Modelle. Einmalig folgt `FFR.init()`:
  `lw=null`, `Ow=[]`, `eE=[]`, `xL=0`, `setLook`, `fade=1`, `Bw=1`, danach `onready`.
- Warum kein „warm“-Block und kein Startknopf: `HS()` verlangt `bw.road&&bw.terrain&&bw.far&&lw&&ac`, das wird nie wahr.
  Damit bleiben `GO.dataset.on`, `xL`, `yL` und `GO.disabled=false` aus. Enter (24974), der Startknopf (24964) und das Gamepad (`Tz`, 23803)
  laufen alle über `begin` (24886). **B4-12** sperrt `begin` zusätzlich, und der Test zeigt, dass selbst bei `GO.disabled=false` kein `G/ww` entsteht **[gelaufen]**.
- Kosten **[gelaufen, Node, 1 Kern, nice 10]**: ws+ffb+main laden 0,8–1,9 s; 6 Autos bauen 4,9–10,0 s
  (im Browser parallel in 2–6 Workern) **[abgeleitet]**; RSS ≈ 300 MB.

---

## 2. Bild-Anatomie

### 2.1 Ablauf (A3 §1) und was im Fremdmodus davon läuft
Original: `loop` 23657 → `uL()`, `ak(dt)` 19009 (Zeit `T`, mit `G` → `Ap` → n×`Tp`; ohne `G` → Vorführfahrt `pA/Qw` bzw. freie Tastenfahrt;
danach Partikel `kR/PR/QT`), `xfStep`, `drawNow` 23646 (`size()`, `CA()`, `aL(dt)`, `qa.mix/ok`, `render(qa)`), danach Audio.

Fremdmodus: `FFR.frame` setzt den Ruhezustand (`lw=null`, `cs=kw=cv=Ew=Pw=brake=Cl=Fl=ty=0`, `Pl=1`, `Jw=-1`).
Dazu setzt es `gw/xw/bw.*` aus `FFR.world`, `T` aus `o.time` oder `T+dt`, `fade`, `Bw` bei `cut`. Dann folgen `aL(dt)` → `FFR.post(qa)` → `render(qa)`.
`ak`, `size`, `CA` und das Audio laufen nicht. Die Größe setzt `FFR.resize()` (wie `size()` 23540: höchstens 2,4 MP, Vielfaches von 4, `Qc` legt die Puffer an).

### 2.2 Felder von `qa` (aL 23460-23525; gelaufen: 62 Felder) und Bedarf in `render` (8195-8773)
„Pflicht“ heißt: `render` liest das Feld ohne Ersatzwert.

| Feld | Bedeutung / Herkunft | render | Fremdmodus |
|---|---|---|---|
| `eye` `fwd` `right` | Auge; Blickrichtung `ua` (23406); rechts (`rk`: vorn×oben) | Pflicht (uCam, Schatten-Zentrum 8227, Reifenspur-Textur `El` 8086, Partikel `uR` 8606) | aus `cam` |
| `view` `proj` `vp` `vpn` `pvp` | `Hs(eye,tg,up)`; `Cy(_s(fy,asp,.25,9600),sh)` + Jitter; proj·view; ohne Jitter; Vorbild `Lw||h` | Pflicht (alle G-Buffer-Shader 8331-8342, AO/SSR 8569-8572, TAA 8638, Glows 8703) | aus `cam` |
| `cvel` | Kamerageschwindigkeit `(eye−Iw)/dt` (23458) | Regen `uCv` 8683, Tempo-Unschärfe 8740 | aus Kamerabewegung **[gelaufen]**: (0,0,30) m/s |
| `time` `dt` `fi` | `T`, Bildzeit, `Cw++` | Pflicht (Wind, Wolken, TAA-Index `fi%64`) | `o.time` / `o.dt` |
| `fogd` `rain` `wet` | `ql`, `0,4·RAIN·(1−KE)`, 1 | mit Ersatzwert aus LOOK (8204-8205, 8308) | LOOK; `env.fog/rain/wet` |
| `spd` `bst` `blur` `brake` `fade` `mix` `ok` | Tempo-, Nitro-, Kamera-Unschärfe, Spielerbremse (Ersatz für movers ohne `brk`), Abblendung, Ladeblende | 8736-8757 | 0/0/Original/0/1/1/1; `env.spd/boost/blur` |
| `envOcc` | `0,85·dt(s)` – Verdeckung je **F&F-Streckenstelle** (23479) | `uEnv.x` 8308 (Himmels-Spiegelung) | 0; `env.occ` |
| `tu` `tnc` | Tunnel RIDGE (`YE`) | 8312-8325, Bloom 8753 | null/0 (B4-10) |
| `gh` | Garagenhalle `Na()` | `uGh` 8313; GLSL `gHl` mit `step(.5,dot(uGh.zw,uGh.zw))` | `[0,0,0,0,0]` = aus |
| `road` `terrain` `land` `far` | `bw.*`, `KS()` | `E[g]&&bl` (8283, 8407), darf fehlen | null (`FFR.world.*`) |
| `statics` `vegs` `sc0` `sc1` | sichtbare Meshes je Kamera/Kaskade (23412-23446) | Pflicht (Arrays) | aus `FFR.world` per `jE` |
| `movers` | bewegte Modelle (s. 2.4) | Pflicht | Fremdautos |
| `shad` `shsz` `rd` `sl` `mr` | Kontaktschatten (8 Plätze), `[SJ,SB]`, Startlinie, Spiegel `Ov()` | nur im Straßen-Shader (8379-8383) | `post` füllt 8 Plätze (ohne Straße wirkungslos) |
| `lp lc ld lw lh lr ls lq` | 8 Spot-Lampen: Position+Typ (0,7 Scheinwerfer / −0,3 Rücklicht), Farbe·Stärke, Richtung, Kegel, Kuppen-Abschattung | `uLP…uLQ` 8360-8366, Regenkegel 8690 | aus Fremdautos (s. 2.5) |
| `lmp` `lmw` | 4 kleine Rücklicht-Punkte | `uMP/uMW` | dito |
| `parts` `mst` `mv` `mb` `glows` `sks` `tk` `tkn` `tkz` | Partikel, Gischtnebel (`qR` 22286), Leuchtpunkte/Funken, Reifenspur-Splats | mit Ersatzwerten | ohne Emitter 0; Glows nur von Autolampen **[gelaufen]**: 14 |
| `hl` `pc` `reset` | Licht an (`tt`), Positionslicht Spieler, Verlauf löschen (`Bw`) | `uHl` 8419, `uPc` 8692, TAA `uA` 8639 | `FFR.hl`, null, `cut` |
| optional: `gv` `off` `upv` `vpt` | Garagenansicht, offscreen, Partikel-Oben, Fluchtpunkt | 8272/8759/8607/8742 | `vpt` per `env.vpt` |

### 2.3 Kamera
- **Eingang Original:** `rk(t)` (18936) liefert `{eye,tg,c,right,up,fov}`, dabei ist `fov` **waagrecht** (1,38 rad + Tempo-Anteil).
  `dA` (20350) ersetzt das im Vorführzustand `zE()`. **B4-5** setzt `FFR.cam(t)` an diese Stelle.
  Das liefert `{eye,tg,c:pose0,right,up,fov,fy,sh}` und setzt `Wv` (Auge + waagrechte Blickrichtung) wie `rk`.
- **Bildwinkel:** `f = r.fy || min(2·atan(tan(fov/2)/aspect), aspect<1,2 ? 2·atan(eL(aspect)) : 1,15)` (22711). Gibt man `fy` mit,
  ist das der **senkrechte** Winkel ohne Begrenzung. `FFR.cam` übergibt `fovY` als `fy` **[gelaufen]**: `proj[5] = 1/tan(fovY/2)`.
- **Projektion** `_s` (6965): near 0,25, far 9600. Mit `EXT_clip_control` (`Gf=1`) gilt **umgekehrtes Z**
  (`o[10]=n/(f−n)`, `o[14]=nf/(f−n)`, Tiefentest GEQUAL 8280); sonst die übliche GL-Matrix. Node hat `Gf=0` und prüft nur diese.
- **Linsenverschiebung** `Cy` (18529) setzt `proj[8]=−sh[0]`, `proj[9]=−sh[1]` (über `cam.shift`).
- **TAA:** `VA` (20791, 8 Halton-Punkte), `l[8]+=2(d0−.5)/W`, `l[9]+=2(d1−.5)/H` (22730-22733), Verlauf `fi%64`. Aus bei `Q.taa=0` (Preset 0 oder `Hf=1`).
- **Vorbild (Bewegungsvektoren, TAA-Rückprojektion, Bewegungsunschärfe):**
  - Kamera: `pvp = Lw || vpn` und `Lw = vpn` (23469/23524)
  - Matrizen: `Dw[id]` bzw. `Dw[id+"b"]`/`Dw[id+"w"+v]` (22761, 22836, B4-9)
  - Auge: `Iw` für `cvel`
  - Rücksetzen: `Bw=1` → `Dw={}`, `Lw=Iw=null`, `qa.reset=1` (22736)
  **[gelaufen]** Bild 2 hat `pvp = vpn(Bild 1)` und Karosserie-/Rad-`pm` = Matrizen aus Bild 1; `cut` → `pm=m`, `reset=1`.
- **Sichtkeil für Chunks:** **B4-6** (`Vk` 19572) setzt immer `FE=WE(eye,tg,tanX,tanY)` (19899), also `own=0`.
  Im Vorführzustand `PT()` macht das Original es genauso, der Patch macht es nur unabhängig vom Zustand.

### 2.4 `movers` – Format (st 22834-22870, j 22760, render 8246-8252/8435-8504)
Ein Eintrag hat diese Felder:
`{vao, m, pm, mask, brk, far, pfc, pr, cs, sv, sf, fd, nl, gz}`
- `vao` = `{v:VAO, n:Indizes Karosserie, g:Indizes Glas danach, o, R:Radius, bf, pk}`. `Us` 6913 hängt Glas ans Ende (6949-6957).
- `m` / `pm` = Modell- bzw. Vorbild-Matrix (spaltenweise, Modellraum → Welt).
- `mask` = 1 für Karosserie (Lack, Lampen, `uBrake`), 0 sonst.
- `brk` = Bremslicht 0..1, `far` = nicht in die nahe Schatten-Kaskade.
- `pfc/pr` = Kulling in Schatten-Kaskaden (`Rl/Tl` 8127-8136); Haupt-Kulling über `Sl` (8164) mit `vao.R` und Matrix-Skalierung.
- `cs` = Farbschema (sonst `si`), `sv/sf` = Schatten-LOD, `fd` = Überblendung (<1 eigener Durchgang 8447-8472), `nl` = verdeckt.

Weitere Regeln:
- **Glas:** gleicher VAO, Indizes `[n, n+g)`, eigener Durchgang mit `uGlass=1` und Blending (8484-8504). Wird automatisch mitgezeichnet.
- **Autos im Zweig `Ot.car`** (23110-23131): `QL(ki,"r"+rk,jl[rk][1])` → `Pd` (12696) färbt das Body-Mesh um (`Ho`), lädt es hoch und legt es in `Hl` ab.
  `st(id,{body,wheel,meta,ki,pk,col,W},M,0,35·si,D/nr,min(.07,v·dt/nr),brk,_t>120,0,0)`:
  - Ab 120 m (waagrecht) nur Karosserie, `far=true`.
  - Ab 900 m gar nicht (`jt=_t`, weil `FE.own=0`) (23064).
  - LOD `YL` (23956) gilt nur mit `G`, im Fremdmodus also **immer volle Modelle**.
- **Modellraum (gelaufen):** X = links, Y = oben, Z = vorn. Ursprung = Boden in der Mitte zwischen den Achsen
  (Radmitte y = Radradius; Hülle Modell 0: x ±1,092, y 0,119…1,463, z −2,101…2,203).
  Rad v: 0 = vorn links (+x, +z), 1 = vorn rechts, 2/3 = hinten.
  Lenkung nur an v<2, rechte Räder `·Ys(π)·Xs(−Drehung)`. `FFR.models()` liefert Maße und Radmitten.
- **Bitgleichheit [gelaufen]:**
  - Gelieferte Karosserie- und Radmatrizen landen unverändert in `m` (Δ=0).
  - `FFR.wheelMats(ki, M, steer, spin, travel)` rechnet dieselben Matrizen wie `st()` (Δ=0, auch mit Federweg).
  - Ohne `W` erzeugt `st()` die Räder selbst; die Raddrehung des Bildes geht über `pm` in die Bewegungsunschärfe ein.
- **Grenze 8 Autos** (`FFR.cars`) passt zu 8 Lampen-/Kontaktschattenplätzen. **[gelaufen]** Bei 9 Autos entstehen 8 Karosserien und 40 movers.

### 2.5 Lichter (aL 22760-22833, 23225-23278)
- **Spot-Lampen (8 Plätze):** Scheinwerfer `ft(…,0,…)` sitzen an `tT(M,0,head.y,head.z+.12)`, Richtung **vorn−0,2·oben** (A15), Typ 0,7.
  Rücklicht `ft(…,1,…)` sitzt an `tT(M,0,(t6+t13)/2,−t7−.12)`, Richtung **−0,6·vorn−0,8·oben** (A15b), Typ −0,3.
  Im Original stehen dort `[a,−.2,n]` bzw. `[.6·−a,−.8,.6·−n]`, also nur die Gier; kopfüber zeigt das Licht dann in den Boden.
  **[gelaufen]** Auto D kopfüber: Richtung (0, 0,196, 0,981); A geneigt: Rücklicht = Matrix-Formel (Δ < 1e-5).
- **Platzvergabe:** Scheinwerfer der nächsten Autos unter 170 m (abzüglich bis zu 2 Plätzen für Rücklichter von Autos < 45 m, wenn die Kamera hinter ihnen ist),
  dann Rücklichter der Autos < 45 m, dann 4 kleine Punkte (`lmp`). Stärke Scheinwerfer `3,4·(1−p(110,170,d))`, mit `X=1+3·lamp` multipliziert.
- **Bremslicht je Auto:** `brk` geht in `uBrake` (Lampenglas) und in die Rücklicht-Stärke `nt(hl,brk,1)·…`.
  **Licht an/aus** ist **global**: `uHl` (8419) schaltet das Lampenglas aller Karosserien. Im Original folgt es dem Spielerauto (`tt` 22809).
  Der Fremdmodus nimmt `FFR.hl = LOOK.lamp>0,3` oder `env.hl`. **B4-13** gibt den Fremdautos die Rücklicht-Grundhelligkeit wie im Original mit Spielerlicht
  **[gelaufen]**: Rücklicht von E nachts mit hl=1 genau 4,5× heller (0,45 statt 0,1).
- **Glows (Leuchtpunkte)** an den Lampen über `ot` (22817) / `gq` (20898). Nitro-Flamme `JA` (20868) bei `nitro>0,05` und Abstand < 200 m.
- **Aus:** Kuppen-/Mittelplanken-Abschattung `nT` (20940 → `aT/eT` = Weltpunkt → s/lat der F&F-Strecke). **B4-11** ersetzt sie durch den Zweig „weit weg von der Strecke“ (`FFR.nt`).
  Ebenfalls aus: Spieler-Licht (`lw=null`), Ampeln, Straßenlampen `Ba`, NIGHT-Blinklichter (`bw.far.bc`, `iS[].bc`).

### 2.6 Schatten
- **Kaskaden** (render 8219-8269): Zentrum = `eye + fwd·17` (Radius 30 m) bzw. `eye + fwd·Al[1]` (Radius `Al[0]`; `Al=[210,150]`, Handy `[130,95]`).
  Tiefe 420 m entlang der Sonne `Zs`, Texel-gerastert (`Js` 7078), Größe `Q.sm` 1024–2048. Die Kaskaden hängen **nur an der Kamera**.
- **Schattenwerfer:** `sc0/sc1` = Statik über `Sk(pa,90,110)` / `Ok(pa,200,460)` → `jE` mit Kaskaden-Mittelpunkt (19932-19939).
  movers kommen alle in Frage, gefiltert über `far`/`Rl`/`Tl`/`Ll`.
- **Kontaktschatten** `shad/shsz`: 8× (x, z, cos, sin) + (hx, hz, v, Ausblendung), **nur `uniform vec4 uSh[8],uSz[8],uMo[4],uMl[2]`** im Straßen-Shader.
  `FFR.post` füllt sie nach Abstand und setzt sie bei Autos, die nicht aufrecht stehen (`M[5]≤0,9`) oder `shadow:0` haben, auf „aus“.
  Ohne F&F-Straße wirkt das nicht **[abgeleitet]**. Höhe kennt der Kontaktschatten nicht.

### 2.7 SSR / Spiegelung / Umgebung
- SSR ist ein Bildschirm-Durchgang (8558-8579, `uQ.x = Q.ssr` Schritte 10/14/20/52). Er braucht G-Buffer und Himmel `rc`, aber **keine Weltdaten**.
- `uEnv.x = envOcc` dämpft die Himmels-Spiegelung (unter Brücken, in Röhren). Ein Wert über 1,5 schaltet auf die Garagen-Umgebung (nur `wy.on`).
  Der Fremdmodus setzt 0, `env.occ` für Röhre/Tunnel. Dazu kommt AO `Q.ao` (8513).

### 2.8 Wetter / Tageszeit ohne Rennen
- `FFR.setLook(i)` → `Qd(i)` (12967) → `cl(i)` (7804): `nl`, Sonne `Zs`, `el[24]`, `ol=1` (Himmel neu), `kc[1]=null`, `Tc=0`. Dann `RAIN`, `ql`.
  **[gelaufen]**: LOOK 3 „NIGHT“ übernimmt `fogd` und `rain` richtig.
- Regen/Schnee: Teilchen um die Kamera (`vc.rn` 8676-8698, Menge `Q.rain·s.rd`). Nässe/Pfützen kommen aus LOOK (`wet`, `pud`, `ice`).
  Tempo und Kamerageschwindigkeit wirken über `cvel` mit.
- Qualität: `jf` (6205-6210): Preset 0–3 = Schatten 0/1024/1536/2048, AO, SSR 10/14/20/52, TAA, MB 0/6/8/16, Bloom 3–6.
  `FFR.quality({preset,aa,scale})` → `Xc` (7479). Die automatische Herabstufung (`Sw/Ww` in `loop` 23724-23734) läuft im Fremdmodus nicht.

### 2.9 Partikel / Gischt / Reifenspuren
- Reifenspuren = Splats `bR` (22042) in eine Textur um die Kamera (`El` 8054-8124). Rauch und Gischt `sR` (21801) laufen nur nach `bR` im selben Bild.
  Beides rechnet in s/lat der F&F-Strecke und ist für `ff`-Einträge aus (A18). Ein neuer Emitter in Weltkoordinaten bleibt offen.
- Funken `XT` nur mit `G`. Rauchsäulen `Ow` aus. Gischtnebel `qR` (22286) ist an die Kamera gebunden und bekommt ohne Emitter nichts.
  Partikel-Updates `kR/PR/QT` laufen in `ak`, also nicht.

---

## 3. Entwurf „Fremdmodus“ (umgesetzt in `proto/B4`)

### 3.1 Patches (Anker = Original; Volltext in `proto/B4/patches.json`)

| id | Stelle (pretty) | Wirkung |
|---|---|---|
| B4-0 | 5482 `/*@RW*/` | `var FFR=self.FFR\|\|{on:0}` |
| B4-1 | If 6078 | page-Modus fest |
| B4-2 | eS 24016 | Jobliste = 6 Autos |
| B4-3 | _S 24521 | kein Chunk-Streaming |
| B4-4 | loop 23657 | Schleife endet nach Bereitschaft |
| B4-5 | aL 22706 | Kamera `FFR.cam` |
| B4-6 | Vk 19572 | Sichtkeil statt s-Fenster |
| B4-7 | nE 19690 | Autoliste `FFR.cars` |
| A12 | aL 23070 | keine Federung `xy` für ff |
| A18 | aL 23153 | keine Reifenspur/Gischt für ff |
| A15/A15b | aL 22831-22832 | Lichtrichtung aus der Matrix |
| B4-8 | aL 23118 | `W` an `st` weiterreichen |
| B4-9 | st 22868 | Radmatrix `W[v]` + Vorbild `Dw` |
| B4-10 | YE 19991 | Tunnel aus |
| B4-11 | nT 20940 | Kuppen-Abschattung aus |
| B4-12 | begin 24886 | kein Rennstart |
| B4-13 | aL 23262 | Rücklicht-Grundhelligkeit |
| B4-S1 | Hülle `</head>` | alles außer `#c` und `#bld` unsichtbar |
| B4-S2 | Hülle `#nb` | Touch-/Gesten-Abfänge der Hülle aus |
| B4-S3 | Hülle `<title>` | Titel |

(a) **Simulation ruht:**
- kein `ak/Tp` (Schleife steht, `FFR.frame` ruft nur `aL`)
- keine Eingabe (Tasten nur bei `ww`, Start gesperrt)
- kein Ton (`AUDIO.warm` stumm, `AUDIO.init` nur aus `begin`)
- keine Menüs/HUD: `nb()`/`GA()` bauen DOM, das CSS B4-S1 blendet es aus, `gHud` läuft nur mit `G`

(b) **aL nimmt externe Kamera und Autos.** Das verallgemeinert die Haken der Stunt-Kette:
- **FF3cam** (A14, Wrapper um `rk`, nur im 3D-Rahmen) ersetzt B4-5 komplett.
- **FF3cars** (A11, Wrapper um `nE`, setzt `.M` + `.ff` für KI im Looping) ersetzt B4-7 komplett: Die Liste kommt von außen,
  jeder Eintrag hat `.M` (statt `FF3mat(F,lat,yaw,h)`), `.W` und `.ff=1`.
- **FF3mat** baute aus dem Streckenrahmen; hier rechnet der Gast. Spaltenkonvention gleich: X = links, Y = oben, Z = vorn.
- Die Kette ist verträglich **[gelaufen, `--chain`]**: B4-7 hängt sich vor A11 ein (gleicher Anker, Präfix), A12/A18/A15/A15b sind identisch.

(c) **Ersatzwerte für alles, was an s/lat hängt:**
- `cs=0`, `Pl=1`; Spielerpose `pose0` weit weg bei (1e6, 0, 1e6)
- `FE.own=0` → `Uk/Gk/jk/tA/XE` auf Kamera-Keil bzw. aus (`tA` 20021 und `XE` 20005 laufen nur mit `FE.own`)
- `envOcc=0`, `tu=null`, `gh` aus, `sl=0`, `pc=null`, `xL=0`
- PLACES-Einblendung, Minikarte und HUD hängen an `G`; Intro-Kamera `iL/uA` hängt am warm-Block → beides nie

Weiterhin auf F&F-Daten greifen nur unschädliche Rechenwerte zu: `P(0)` (Krümmung für `Ht`, ungenutzt, weil `M` gesetzt ist), `fk(0)` und `nearest(eye)` in `Vk` → `FE.rs` (nur für `envOcc`, das überschrieben wird).

### 3.2 Chunks: Auswahl im Original und im Fremdmodus
- **Original (`FE.own=1`):**
  - Chunk = s-Abschnitt (`OS(a)` 24511, Länge `f`). `_S` (24521) fordert im Fenster `win(OS(a),jS[0],jS[1])` (19495: s-Abstand zu `cs`, je Fahrtrichtung) an.
  - `MS` lädt in Raten hoch (Budget je Bild) und setzt `bb=OE(c)`, `qb` (6 Teil-Boxen), `sl` (Teilbereiche), `lod`.
  - Zeichnen: `Uk→win(s)`, dann `jk` (Tunnel-Keil `Wk`), dann `CS` (Teil-Boxen, Verdeckung).
  - Schatten: `Sk` mit Viertel-Bereichen `Fk`, `Ik/Ok` mit LOD.
- **Fremdmodus (`FE.own=0`):** `Uk(t,r,a) = t.bb ? jE(FE,t.bb,r,a) : 0` (19500). Damit bekommt jeder Chunk **genau ein Objekt `{v,n,o,pk,bf,bb}`**:
  - `jE` (19921): Abstand Kamera–Rechteck `e`. Sichtbar bei `e < 0,45·a`, unsichtbar bei `e > n`, dazwischen 4-Ecken-Test gegen den Keil
    (`WE`: halber Winkel aus `tanX`, ab 86° „weit“).
  - Statik: `xS=[375,1150,…]` → 169 m / 1150 m; Vegetation 90 m / 880 m; Handy `wS=[200,800,…]`.
  - Schatten: `Sk(pa,90,110)` und `Ok(pa,200,460)` → `jE` mit `p=17` bzw. `150` → Rechteck-Abstand zum Kaskaden-Mittelpunkt < 95 / 330 m.
  - `jk` → 1 (kein `Wk`), `CS` → ganzes Objekt (ohne `qb/sl`), `BS` → `lod` nur bei `yS()`.
- **Einhängen räumlicher Kacheln (Vorschlag, Prototyp `FFR.addChunk`):**
  - je 120-m-Kachel ein Mesh in **Weltkoordinaten** (`uM`=Einheit), Format wie die F&F-Statik:
    - ungepackt 12 Floats/Vertex: pos3, nrm3, col3, mat, uv2 (`pr(12)`, `box` ws 32348), Upload `Ps` (6678 → `Uo` packt auf 32 B)
    - **oder** gepackt `Uo` (ws 43543): pos f32×3, Normale 10:10:10, Farbe+Material f16×4, uv f32×2, `pk=32`
  - `addChunk` rechnet `bb` und `y` aus den Vertices **[gelaufen]**: ungepackt und gepackt ergeben dasselbe `bb`.
  - Alle 100 Kacheln bleiben geladen. Pro Bild prüft `aL` jede Kachel 3× mit `jE` (Bild + 2 Kaskaden) – billig.
    Der 1,2-km-Würfel ist in der Diagonale 1,7 km groß, deshalb fallen Kacheln über 1150 m Abstand weg. Bei Bedarf `xS[1]` anheben (eigener Patch) oder Nebel nutzen.
  - Gelände als ein großes Mesh ginge auch über `FFR.world.terrain`: wird ohne Kulling immer gezeichnet, kommt aber nicht in die Schatten-Auswahl.
  - Vegetation (`vc.vg`, Wind, Laub `nc`, 11 Floats, Layout `zs(pk,1)`) bräuchte den Upload-Weg `qs(…,1)+Fs` wie `MS`. **Nicht gebaut**, `FFR.world.vegs` ist vorbereitet.
  - Achtung beim Format (für B5): Material 0 mit `uv.x·uMr < −63` wird im Vertex-Shader verworfen (Spiegeltrick, 1× im Original).
    Material 6/7 = Atlas-Text, über 20,5 = Stoff-Animation.

---

## 4. Schnittstelle (`window.FFR`, `ffb.js`)
Der Name ist FFR statt FFB, weil `src/stunt_ws.js:627` schon `var FFB=null` belegt (gleicher Global-Namensraum).
```text
FFR.onready = fn(FFR)          einmal, wenn Shader + Atlas + Laub + 6 Autos da sind (danach steht die F&F-Schleife)
FFR.ready() -> 0|1
FFR.setLook(i) -> nl           LOOKS 0..12 (Wetter/Tageszeit); setzt Standard für hl
FFR.quality({preset 0..3, aa 0|1, scale}) -> {preset,sm,ao,ssr,taa,mb,bl,rain,scale}
FFR.resize(wCss?, hCss?, dpr?) -> [W,H]   ohne Argumente: Fenster; max. 2,4 MP
FFR.addChunk(id, mesh) / removeChunk(id) / clearWorld()
     mesh = pr(12)-Bauer {a:Float32Array, n:Floats, ix} | gepackt {a:Uint8Array, n:Byte, ix:Uint32Array, pk:32}
FFR.models() -> [{ki,name,size,wheelR,wheelW,wheels[4][3],exhaust}]
FFR.wheelMats(ki, body16, steer, spin, travel[4]?) -> 4 × Float32Array(16)   (bitgleich zu st())
FFR.livery(ki, [r,g,b]) -> Index in jl   (je neuer Farbe ein Upload des Body-Meshes, wird zwischengespeichert)
FFR.frame({
  dt, time?, cut?, fade?, norender?,
  cam:  {pos:[x,y,z], quat:[x,y,z,w], fovY} | {view:Float32Array(16), fovY} | {pos,tg,up,fovY};  shift:[sx,sy]?
  cars: [ {id (stabil!), model:0..5, lack:[r,g,b] | livery,
           body:Float32Array(16),                         // X links, Y oben, Z vorn, Ursprung Boden/Achsmitte
           wheels:[4×Float32Array(16)] | steer, spin, travel:[4],
           v, brake 0..1, nitro 0..1, shadow 0..1} ]       // bis 8
  env:  {hl, occ, spd, boost, blur, wet, rain, fog, vpt}  // alles optional
}) -> qa
```
- Kamera: three.js-Werte direkt übergeben (`camera.position`, `camera.quaternion`, `camera.fov·π/180` = vertikal). Beide Welten sind y-oben und rechtshändig.
- Autos aus klassik: Die three.js-Modellmatrix des Wagens muss auf die F&F-Achsen umgerechnet werden (X links, Z vorn).
  Liegt in klassik die Fahrtrichtung auf −Z, gilt `body = welt · Ry(π)`. Der Ursprung muss auf Bodenhöhe liegen. Die Räder entweder selbst liefern
  oder `steer/spin/travel` angeben (dann sitzen sie an den F&F-Radmitten des Modells).
- `id` muss über die Bilder gleich bleiben, sonst springen die Bewegungsvektoren für ein Bild. Bei Kameraschnitt `cut:1` übergeben.
- Pro Wagen gibt es **kein** Licht-an/aus, weil `uHl` global ist. `brake` gilt je Wagen.

---

## 5. Beleg ohne Browser

### 5.1 Anker [gelaufen: `python3 proto/B4/mk_patches.py`, `str.count`]
Jeder Anker steht genau 1× im Original, jeder Ersatz danach genau 1×. Der Ersatz steht vorher 0× im Original.
`FFR` kommt in ws/main/shell nicht vor. Zusätzlich geprüfte Fundstellen, je genau 1×:
```text
uniform vec4 uSh[8],uSz[8],uMo[4],uMl[2]                         (Kontaktschatten nur im Straßen-Shader)
float gHl(vec3 w){                                                 (Garagenhalle, aus bei uGh.zw=0)
uniform float uBrake,uMask,uLoc,uGlass,uRainK,uHl;                 (Lampenglas global über uHl)
getContext("webgl2",{antialias:!1,alpha:!1,depth:!1,stencil:!1,powerPreference:"high-performance"})
function HS(){if(!(bw.road&&bw.terrain&&bw.far&&lw&&ac))return 0;
"Enter"!=t.key||t.repeat||t.metaKey||t.ctrlKey||begin(t,-1)
function YL(t,r,a,n){if(!G||wy.on||IE||dw)return null;
pvp:Lw||h,
Q.taa){var d=VA[Cw%8];
c=Cy(_s(f,e,.25,9600),r.sh)
f=r.fy||Math.min(2*Math.atan(Math.tan(o/2)/e),e<1.2?2*Math.atan(eL(e)):1.15)
gl_Position=aC4.w<.5&&aU2.x*uMr<-63.?vec4(2.,2.,2.,1.):uVP*w
m=Js([t.eye[0]+t.fwd[0]*v,t.eye[1]-2,t.eye[2]+t.fwd[2]*v],h,p)
var Al=[210,150];
xS=[375,1150,200,880,200,460,150,400]
function Uk(t,r,a){return FE.own?win(t,r,a):t.bb?jE(FE,t.bb,r,a):0}
```
Die Patch-Anker (find → replace, alle 1×):
```text
B4-0  \n/*@RW*/\nvar rf="undefined"!=typeof RWC?1:0,   → …\nvar FFR=self.FFR||{on:0};var rf=…
B4-1  if(rf)return ST.rt="worker",0;                → …if(FFR.on)return ST.rt="page (FFR)",0;
B4-2  function eS(){                                 → function eS(){if(FFR.on)return[FFR.jobs(),[]];
B4-3  function _S(){                                 → function _S(){if(FFR.on)return;
B4-4  function loop(t){var r=performance.now();      → function loop(t){if(FFR.on&&FFR.ready())return;var r=…
B4-5  function aL(t){var r=dA(rk(t)),                → function aL(t){var r=FFR.on?FFR.cam(t):dA(rk(t)),
B4-6  function Vk(t,r,a){IE||PT()?                   → function Vk(t,r,a){IE||PT()||FFR.on?
B4-7  function nE(){                                 → function nE(){if(FFR.on)return FFR.cars();
A12   Kt=Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(        → Kt=!Ot.ff&&Math.abs(…
A18   if(jt<300){var pr=                             → if(jt<300&&!Ot.ff){var pr=
A15   [a,-.2,n]                                      → [t[8]-.2*t[4],t[9]-.2*t[5],t[10]-.2*t[6]]
A15b  [.6*-a,-.8,.6*-n]                              → [-.6*t[8]-.8*t[4],-.6*t[9]-.8*t[5],-.6*t[10]-.8*t[6]]
B4-8  col:jl[tr.rk][1]}                              → col:jl[tr.rk][1],W:Ot.W}
B4-9  w.push({vao:m?m.w:a.wheel,                     → a.W&&(g=a.W[v],M=Dw[t+"w"+v]||g,Dw[t+"w"+v]=g),w.push({vao:…
B4-10 function YE(t){                                → function YE(t){if(FFR.on)return KE=0,null;
B4-11 function nT(t,r,a,n,e){                        → function nT(t,r,a,n,e){if(FFR.on)return FFR.nt(r,a,e);
B4-12 function begin(t,r){                           → function begin(t,r){if(FFR.on)return;
B4-13 nt(tt||!t[3].car,t[3].brk||0,t[3].car)         → nt(tt||FFR.hl||!t[3].car,t[3].brk||0,t[3].car)
B4-S1 </head>                                        → <style>body>:not(#c):not(#bld):not(script){display:none!important}</style></head>
B4-S2 <script id="nb">!function(){try{var t=document, → <script id="nb">0&&function(){…
B4-S3 <title>Fast &amp; Fable</title>                → <title>F&amp;F Render-Backend (Probe B4)</title>
```

### 5.2 Bau [gelaufen]
- `node proto/B4/build_probe.mjs` → „ok Original + B4: 21 B4-Patches angewendet“.
  Es schreibt `out/probe.html` (1 537 726 B; Reihenfolge `#ws`, `#ffb`, `#js`, `#ffrdemo`) und die Teile `out/{ws,main,ffb,ffr_demo}.js`, dazu `build.json`.
  Alle 6 Inline-Skripte der Seite parsen fehlerfrei.
- `node --check` auf `out/ws.js`, `out/ffb.js`, `out/main.js`, `out/ffr_demo.js`, `node_probe.cjs` und `build_probe.mjs` → ok.
- `--chain` (bestehende Kette `src/patches.mjs` + `stunt_ws.js`, wie `ff/build.mjs`): 16 B4-Patches angewendet, 5 identische übersprungen, Syntax ok.
  Das ist nur eine Verträglichkeitsprobe; die Ausgabe `out_chain/` wurde danach gelöscht und lässt sich mit `--chain` neu erzeugen.
  Für die Probe-Seite wird die Kette **nicht** gebraucht: Die B4-Kopien von A12/A18/A15/A15b genügen.
- Beim ersten Bau gefunden: `</script` im Kommentar von ffb.js hätte das Inline-Skript abgeschnitten. Die Prüfung in `build_probe` hat das erkannt.

### 5.3 Node-Probe [gelaufen: `nice -n 10 node --max-old-space-size=700 proto/B4/node_probe.cjs` → 50 ok, 0 Fehler, 6 s, RSS 333 MB]
Aufbau wie `notes/A4_nodesim.js`: DOM-Stubs, `vm.runInThisContext(ws, ffb, main)`, `setTimeout` abgefangen (Lz läuft nicht).
Die Automodelle baut `Ko("car",k,rx)` direkt wie ein Welt-Worker. `Ps` ist eine VAO-Attrappe, `gl` ein Proxy, `render` fängt `qa` ab.
Ergebnis: `out/node_probe.json`. Geprüft:
- Boot: `If`, `eS`, `AUDIO.warm`-Attrappe, `_S`, `loop` vor und nach der Bereitschaft, `init`, `begin` gesperrt; Gegenprobe mit `FFR.on=0`.
- Kamera: `eye`, `view`, `fwd/right`, `vpn` gegen eine unabhängige float64-Rechnung; Jitter; `reset`; `pvp`; `cvel`; Eingabe als Sicht-Matrix bzw. `pos/tg/up`.
- Autos:
  - 21 movers ohne fremde Modelle
  - Karosserie- und Radmatrizen bitgleich; Rad-Rechnung bitgleich zu `st()`, auch mit Federweg
  - `far` ab 120 m, Lack über `jl`/`Hl`, `pm` aus dem Vorbild, `cut`, Grenze 8
- Lichter: Richtung kopfüber/geneigt, `hl` Tag/Nacht, B4-13 (Faktor 4,5).
- Kein F&F-Welt-Code: 0 Aufrufe von `xy, bR, sR, fE, wT, rotors, gantry, rE, rk, dA, JR, Tk`; `Ba` leer; `tu/gh/envOcc/road/land/far` leer.
- Chunks: `bb` ungepackt und gepackt (`Uo`), Sichtbarkeit nah/hinten/fern, Schatten-Kaskaden, `removeChunk`.
- Kontaktschatten: Reihenfolge nach Abstand, kopfüber aus.
- LOOK NIGHT: `fogd`, `rain`; `env`-Werte durchgereicht.

Nicht abgedeckt: `render()` selbst, echte `Ps/Uo`-Uploads, `Gf=1` (umgekehrtes Z), Worker, `ffr_demo.js` (nur Syntax).

---

## 6. Browser-Prüfschritte (später, Rechner mit GPU)
1. `ff/proto/B4/out/probe.html` über http öffnen. Erwartet:
   - Titel „F&F Render-Backend (Probe B4)“, nach dem Laden „FFR n Bilder, x ms“.
   - `__probe.err === null`, `__st.rt === "page (FFR)"`, `FFR.ok === 1`.
   - Keine Menüs, kein HUD, kein Ton, nur die Urheberzeile `#bld`.
2. Bild prüfen:
   - Betonplatte mit 12 Klötzen unter F&F-Himmel.
   - 3 Autos auf Kreisen, 1 Auto im senkrechten Looping bei x=28. Räder drehen, Vorderräder lenken.
   - Scheinwerfer zeigen vorn, im Looping die Bahn entlang (nicht in den Boden).
   - Schatten der Autos auf der Platte, auch beim Looping-Auto.
3. `?look=3` (Nacht): Lichtkegel auf der Platte, leuchtende Rück- und Scheinwerfergläser (`uHl`); A bremst periodisch, das Rücklicht wird heller.
4. `?q=0..3` und `?aa=0`: kein Fehler, Bild ändert sich (Schatten, SSR, MB).
   `?still=5&spin=0` ergibt ein ruhiges Standbild; nach etwa 1 s TAA darf es nicht flimmern oder geisterhaft verschmieren (Prüfung von `pm/pvp`).
5. Kamera schnell drehen: Bewegungsunschärfe ohne Doppelbilder. Mit `cut` (Neuladen) kein Schleier aus dem Vorbild.
6. Umgekehrtes Z (`Gf`) prüfen: `Vf` (EXT_clip_control) vorhanden? Ferne Klötze ohne Z-Fighting.
7. Leistung: `__probe.ms` (Zeit für `FFR.frame`) und die Bildrate bei Preset 3 und 1080p. Zur Einordnung: das Original-F&F auf demselben Rechner.
8. Ressourcen: `FFR.livery` nicht pro Bild mit neuen Farben aufrufen (jede Farbe = neues Body-Mesh). `performance.memory` beobachten.
9. Fensterwechsel/Tab verbergen: kein Fehler. WebGL-Kontextverlust (`WEBGL_lose_context`) → im page-Modus **kein** Wiederherstellen, also hier den Ablauf festlegen.
10. Danach Einbau in klassik (B6):
    - F&F-Hülle verstecken; `#c` über bzw. unter dem klassik-Canvas
    - je Bild `FFR.frame` aus der klassik-Schleife, `cam` = three.js-Kamera, Autos aus der klassik-Physik
    - prüfen, ob globale F&F-Listener (keydown/blur/visibilitychange) klassik stören

## 7. Offene Punkte / Risiken
- **Unbelegt im Browser:** Bild, Timing der Bereitschaft (Worker-Ergebnisse kommen asynchron, `XS`-Schritte über `bL`), `Ps/Uo`-Upload eigener Meshes, Leistung.
- **Hülle/DOM:** `Rz/nb/GA/CL/sw` erwarten die F&F-Elemente (`#c #go #on #sp #hmap #ws #js` und Menü-Ids).
  Im klassik-Dokument muss die F&F-Hülle (versteckt) mit hinein, samt F&F-CSS. Dessen globale Regeln (body, button …) können klassik beeinflussen.
- **Globale Namen:** F&F setzt hunderte Kurz-Globals (`G`, `Q`, `T`, `P`, `E`, `size`, `key`, `render`, `model`, `loop` …) auf `window`.
  klassik läuft als ES-Modul (index.html: `type="module"`), schreibt nur `window.__game/__app/__touchState/__soundRef` und sollte unberührt bleiben. Ungeprüft.
- **Welt-Worker:** Der Pool startet 2–6 Worker mit dem vollen ws-Text (0,8 MB) nur für 6 Autos. Optimierung möglich: `xz()`-Weg auf der Seite oder `sz(1)`.
- **Fremdautos:**
  - keine Federung (der Gast liefert die fertige Matrix), keine Rad-LOD (`YL` nur mit `G`), `far` ab 120 m ohne Räder
  - Scheinwerfer immer an, Licht-Glas global
  - Kontaktschatten nur mit F&F-Straße
- **Effekte, die neu gebaut werden müssten:** Reifenspuren/Rauch/Gischt in Weltkoordinaten (`bR/sR`), Funken, `envOcc` je Ort (z. B. Röhre),
  Tunnel-Licht, Vegetations-Upload (`qs` mit Layout 11), Kulling über 1150 m (`xS`).
- **Kette:** Ein Fremdmodus *zusätzlich* zur Stunt-Kette (gleiches Spiel, beide Modi) ist verträglich (`--chain`). Dann bleibt B4-7 vor A11, und `FF3cars` wird im Fremdmodus übergangen.
