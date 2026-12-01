// Patches auf die minifizierten Originale (ref/). `find` muss genau `count`-mal (Standard 1) vorkommen.
// A*-Haken: Auto-Lage, Kamera, Effekte (Herleitung: notes/A3_car_camera.md). H1: Zusatz-Geometrie je Chunk (notes/A2_road_mesh.md).
export const patches = [
  { id: "A1", find: "Zh(n),o.fz&&tv(n),", replace: "Zh(n),FFJ(n,t),o.fz&&tv(n)," }, // Flug-Physik je Fixschritt Ep fuer jedes Auto (n=Auto, t=Ep)
  { id: "A2", find: "(b?0:o*Math.cos(w)*(P(e+1.4)[1]-P(e-1.4)[1])/2.8*zl)", replace: "(b?0:o*Math.cos(w)*FFsl(e,t)*zl)" }, // Hangabtrieb: im Flug 0, im Looping Tangente statt P-Hoehendifferenz
  { id: "A20", find: "u=l.gr*n.grip*Lv*(t!==n.P?fh.gm:1)", replace: "u=l.gr*n.grip*Lv*(t!==n.P?fh.gm:1)*(t.aj?.05:1)" }, // optional: Grip im Flug fast 0
  { id: "A3", find: "cs=Ih(m),kw=m.lat,cv=m.v,Ew=m.hd||0,", replace: "cs=Ih(m),kw=m.lat,cv=m.v,Ew=m.hd||0,FFY.ay=FFa(m),FFY.ap=FFp(m)," }, // Spieler-Flugwerte (bereits interpoliert) in Global FFY
  { id: "A4", find: "ty=Jw<0?0:a.bp?1-n[0]:n[0],n=ny(),", replace: "ty=Jw<0?0:a.bp?1-n[0]:n[0],FFY.g=[FFY.ay,FFY.ap],FFY.ay=FFa(a),FFY.ap=FFp(a),n=ny(),FFY.ay=FFY.g[0],FFY.ap=FFY.g[1]," }, // Live-Geist: FFY um ny()-Aufruf tauschen
  { id: "A4b", find: "M:model(n.x,n.y,n.z,n.yaw,n.pit,n.rol)", replace: "M:n.M3||model(n.x,n.y,n.z,n.yaw,n.pit,n.rol)" }, // Live-Geist: 3D-Matrix aus Pose
  { id: "A5", find: "function ny(){", replace: "function ny(){return FF3n(ny0())}function ny0(){" }, // Posen-Wrapper: ay/ap addieren, im Looping Pose+Matrix M3 aus 3D-Rahmen (wirkt auf Kamera rk, Live-Geist JR, Au
  { id: "A6", find: "var g=lw&&!wy.on?xy(\"c\",", replace: "var g=lw&&!wy.on&&!v.M3&&!(G&&FFY.ay>.02)?xy(\"c\"," }, // Spieler: Federung xy() im Flug/Looping umgehen (xy liest Hoehe aus He(s,lat), ignoriert v.y)
  { id: "A7", find: "x=g?g.M:model(v.x,v.y,v.z,v.yaw,v.pit,v.rol)", replace: "x=v.M3||(g?g.M:model(v.x,v.y,v.z,v.yaw,v.pit,v.rol))" }, // Spieler: Rad-/Karosseriematrix aus M3 (it=x, da g=0)
  { id: "A8", find: "k[0]=hy[0],k[1]=hy[1],k[2]=cv;", replace: "k[0]=hy[0],k[1]=hy[1],k[2]=cv,k[3]=v.M3?1:clamp((G?FFY.ay:0)/7,0,.7);" }, // Kontaktschatten Spieler ausblenden (uSz.w: 0=voll, 1=aus)
  { id: "A9", find: "(1-(Y.fz||0)),lw){var mt=G&&G.P", replace: "(1-(Y.fz||0)),lw&&!v.M3&&!(G&&FFY.ay>.02)){var mt=G&&G.P" }, // Spieler: Reifenspuren (bR) + Rauch/Gischt (sR) aus
  { id: "A19", find: "_r>0&&(Yr||Or)&&(Or=at(", replace: "_r>0&&(Yr||Or)&&!v.M3&&!(G&&FFY.ay>.02)&&(Or=at(" }, // Funken bei Wand-/Autokontakt im Flug/Looping aus
  { id: "A10", find: "Math.abs(d[1]-m[1])>2.5", replace: "Math.abs(d[1]+FFhy(t)-m[1]-FFhy(r))>2.5" }, // Kollision: Hoehentest beruecksichtigt ay
  { id: "A11", find: "function nE(){", replace: "function nE(){return FF3cars(nE0())}function nE0(){" }, // KI/Verkehr-Posen-Wrapper: q[1]+=ay, pit+=ap, im Looping .M (Matrix) + .ff=1 + q[0..2]
  { id: "A12", find: "Kt=Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(", replace: "Kt=!Ot.ff&&Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(" }, // KI: Federung xy() bei .ff umgehen (sonst ueberschreibt Kt.M/Kt.B die .M)
  { id: "A13", find: "k[4*H+3]=1-zt[i][15]", replace: "k[4*H+3]=zt[i][3].ff?1:1-zt[i][15]" }, // Kontaktschatten KI/Verkehr bei .ff aus
  { id: "A18", find: "if(jt<300){var pr=", replace: "if(jt<300&&!Ot.ff){var pr=" }, // KI: Reifenspuren + Rauch/Gischt bei .ff aus (sR emittiert nur nach bR im selben Frame)
  { id: "A14", find: "function rk(t,r){", replace: "function rk(t,r){return FF3cam(rk0(t,r),t)}function rk0(t,r){" }, // Kamera-Wrapper: im Looping eye/tg/up/right aus dem 3D-Rahmen
  { id: "A15", find: "[a,-.2,n]", replace: "[t[8]-.2*t[4],t[9]-.2*t[5],t[10]-.2*t[6]]" }, // Scheinwerfer-Richtung aus Matrix statt nur yaw (flach identisch: fwd-0.2*up)
  { id: "A15b", find: "[.6*-a,-.8,.6*-n]", replace: "[-.6*t[8]-.8*t[4],-.6*t[9]-.8*t[5],-.6*t[10]-.8*t[6]]" }, // Ruecklicht-Richtung aus Matrix (flach identisch: -0.6*fwd-0.8*up)
  { id: "A16", find: "M:model(i[0],i[1],i[2],i[3],i[4],0)", replace: "M:FF3g(o,M.la[s]||0,i)||model(i[0],i[1],i[2],i[3],i[4],0)" }, // Bestzeit-Geist: Flug/Looping aus s ableiten (Aufzeichnung kennt kein ay)
  { id: "W1", find: "function Wh(t,r){", replace: "function Wh(t,r){r=FFw(t,r);" }, // Vorrücken entlang s durch die Bahnstreckung im 3D-Rahmen teilen (Tempo = echtes Bahntempo)
  { id: "K1a", find: "D>0&&(m-=7*D*r)", replace: "D>0&&!t.aj&&(m-=7*D*r)" }, // Flug: kein Untersteuer-Tempoabzug (Grip x0,05 aus A20 macht D riesig)
  { id: "K1b", find: "t.skid=m>10?clamp(", replace: "t.skid=m>10&&!t.aj?clamp(" }, // Flug: kein Schleudern/Skid
  { id: "K4a", find: "o=e*Bh(r.T?r.s:Ih(r),Ih(t))", replace: "o=e*FFbh(r.T?r.s:Ih(r),Ih(t))" }, // Kollision: Laengsabstand in Bahnmetern
  { id: "K4b", find: "if(!r.X){if(d=at(Ih(t),t.lat),", replace: "if(!r.X&&!FFin(t,r)){if(d=at(Ih(t),t.lat)," }, // Kollision: im 3D-Rahmen keine at()-Lagen (flache Strecke)
  { id: "K4c", find: "var st=i*Bh(n.T?n.s:Ih(n),f)", replace: "var st=i*FFbh(n.T?n.s:Ih(n),f)" }, // KI-Vorausschau in Bahnmetern
  { id: "K7a", find: "function gW(t,r,a){", replace: "function gW(t,r,a){return FFlim(gW0(t,r,a),t,a)}function gW0(t,r,a){" }, // Spieler: Deckkante als Wand
  { id: "K7b", find: "s=i*vt(f),c=pt(f),", replace: "s=i*vt(f),c=FFpt(f)," }, // KI-Linie: Halbbreite im Trichter/Deck
  { id: "K8", find: "w+=(C-I+$*Math.sin(k)/Math.max(m,4))*r,x+=(F-I)*r", replace: "w+=(C-I*(t.aj?0:1)+$*Math.sin(k)/Math.max(m,4))*r,x+=(F-I*(t.aj?0:1))*r" }, // Flug: Auto folgt der Kurve (Arcade), sonst Wandstoss nach Sprung in der Kurve
  { id: "K5c", find: "if(Zv(t,l,r),t.s=lt(t.s+u*t.v*r)", replace: "if((l=FFtq(t,l))<0)return;if(Zv(t,l,r),t.s=lt(t.s+u*t.v*r)" }, // Verkehr: vor Looping/Korkenzieher bremsen und dahinter umsetzen
  // Räumzonen an Looping und Korkenzieher (notes/A5_clear_zone.md): Bäume, Büsche, Masten, Leitungen, Hütten, Deko weg
  { id: "A5a", file: "ws", find: "var M=ba[a];if(p(M.s)){", replace: "var M=ba[a];if(p(M.s)&&!FFclr(M.s,M.lat,62)){" }, // Strommast (Liste ba, Holzmast 'pole') in [a-45, a+l+45] nicht setzen; damit entfallen auch seine Leitungen zum nächsten Masten
  { id: "A5b", file: "ws", find: "if(o&&Q&&e.wires&&Q.s-M.s<60)", replace: "if(o&&Q&&e.wires&&Q.s-M.s<60&&!FFclr(Q.s,Q.lat,62))" }, // Leitungsfeld zum nächsten Masten weglassen, wenn dieser geräumt ist (Feld wird im Chunk des ersten Masten gebaut, auch über Chunk-Grenzen)
  { id: "A5c", file: "ws", find: "var R=Ja[a],L=R[2],S=R[5];if(p(R[0]))", replace: "var R=Ja[a],L=R[2],S=R[5];if(p(R[0])&&!FFclrJ(R))" }, // Ja-Objekte (Hütte cabin, d3Tower, Trockenmauer dryWall, Deko dt*, stump, outcrop, km-Pfosten, …) in der Zone nicht setzen; reflector (Leitpfosten) und
  { id: "A5d", file: "ws", find: "(!(e=xa(n[2]))||n[11]&&Sa(n[0],n[1])>n[11]||f(n[2]", replace: "(!(e=xa(n[2]))||n[11]&&Sa(n[0],n[1])>n[11]||FFclrJ(n)||f(n[2]" }, // Lichtpunkte (Job glows, Ya) der geräumten Deko-Objekte dtCall/dtSub/dtCamp/d2* weglassen, sonst schwebt z. B. das Lagerfeuer-Licht von dtCamp (s 5650)
  { id: "A5e", file: "ws", find: "function tree(t,r,a,n,e,o,f,i){", replace: "function tree(t,r,a,n,e,o,f,i){FFclrXZ(n,e)&&(t=FFclrB(t),r=FFclrB(r));" }, // alle Bäume, Nadelbäume, Büsche, Blumen, Farne, Grasbüschel (tree-Typen 0..38) aus allen Aufrufstellen: in der Zone in Attrappen-Puffer umleiten (Zufal
  { id: "A5f", file: "ws", find: "function Vr(t,r,a,n,e,o,f){var i,s,c=o>=.6", replace: "function Vr(t,r,a,n,e,o,f){FFclrXZ(a,e)&&(t=FFclrB(t));var i,s,c=o>=.6" }, // Felsbrocken (Vr, auch die kleinen Begleitsteine) in der Zone umleiten; Anker mit Rumpfanfang, weil das Modul t ein lokales Vr gleicher Signatur hat
  { id: "A5g", file: "ws", find: "function Gr(t,r,a,n,e,o,f){", replace: "function Gr(t,r,a,n,e,o,f){FFclrXZ(a,n)&&(t=FFclrB(t));" }, // Gras-Gruppen (Gr, Vegetationspuffer) in der Zone umleiten
  { id: "A5h", file: "ws", find: "function Hr(t,r,a,n,e,o,f,i,s){", replace: "function Hr(t,r,a,n,e,o,f,i,s){FFclrXZ(a,e)&&(t=FFclrB(t));" }, // Grasbüschel am Fahrbahnrand (Jn) und an Nebenstraßen in der Zone umleiten (ragen sonst an Ein-/Auslauf durchs Deck)
  { id: "H3", file: "ws", find: "c.push(a.v(l[0],l[1]+u,l[2],s[r],e,o,", replace: "c.push(a.v(l[0],l[1]+u+FFdy(e),l[2],s[r],e,o," }, // Sprunghügel: Fahrbahn-Mesh anheben (nur Bild)
  { id: "H6a", file: "ws", find: "function X(t,r){return t>=et||r>0&&or(t)?0:", replace: "function X(t,r){return t>=et||r>0&&or(t)||FFhz(t)?0:" }, // Sprunghügel: keine Leitplanke im angehobenen Bankett
  { id: "H6b", file: "ws", find: "function rt(t,r){return t>=et||r>0&&or(t)?0:", replace: "function rt(t,r){return t>=et||r>0&&or(t)||FFhz(t)?0:" }, // dito Zäune
  { id: "H1", file: "ws", find: "Jn(s,c,t,u,v),{B:yr(s,t),V:yr(c,t),s0:u,s1:v}", replace: "Jn(s,c,t,u,v),FFX.chunk(s,t,u,v),{B:yr(s,t),V:yr(c,t),s0:u,s1:v}" }, // Stunt-Geometrie in die Chunk-Statik
  { id: "B2", find: '<div class="kk">FAST &amp; FABLE</div>', replace: '<div class="kk">STUNTBAHN</div>', count: 3 }, // Kopfzeile der Menüs
  { id: "B3", find: 'e.fillText("FAST & FABLE",840,961,348)', replace: 'e.fillText("STUNTBAHN",840,961,348)' }, // Schriftzug auf dem Start-/Zielbogen (Textur-Atlas)
  { id: "B4", find: 'title:"Fast & Fable",text:"Race my time in Fast & Fable"', replace: 'title:"Stuntbahn",text:"Race my time in Stuntbahn"' }, // Teilen-Dialog: der Link führt auf diese Seite
];
export const shellPatches = [
  // Installierbare App wie bisher: Manifest und Icon der Stuntbahn, Service-Worker (offline, löst die Fassung bis 0.22.0 ab).
  // Registriert wird nur über https (und auf localhost für tests/sw_upgrade.py); ?nosw schaltet ihn ab.
  { id: "P1", find: '<meta name="build" content="ii1">', replace: '<meta name="build" content="ii1"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png"><script>"serviceWorker"in navigator&&("https:"==location.protocol||"localhost"==location.hostname)&&!/[?&]nosw/.test(location.search)&&addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){})})</' + 'script>' },
  { id: "T1", find: "<title>Fast &amp; Fable</title>", replace: "<title>Stuntbahn</title>" },
  { id: "T2", find: 'apple-mobile-web-app-title" content="Fast &amp; Fable"', replace: 'apple-mobile-web-app-title" content="Stuntbahn"' },
  // Schriftzug auf dem Startbild: eigener Name, Herkunft bleibt im Schriftzug und in der Fußzeile sichtbar (compo.tv: Remix verlinkt das Original)
  { id: "T4", from: '<h1 id="wm"', to: "</h1>", replace: '<h1 id="wm" aria-label="Stuntbahn"><svg viewBox="0 0 1518 457" aria-hidden="true" font-family="\'Arial Black\',\'Helvetica Neue\',Helvetica,Arial,sans-serif" font-weight="900" font-style="italic"><text x="14" y="226" font-size="262" fill="#fdf3e6" textLength="1010" lengthAdjust="spacingAndGlyphs">STUNT</text><text x="330" y="442" font-size="262" fill="#f40231" textLength="900" lengthAdjust="spacingAndGlyphs">BAHN</text><text x="24" y="330" font-size="50" fill="#fdf3e6" textLength="280" lengthAdjust="spacingAndGlyphs">A FAST &amp; FABLE</text><text x="24" y="392" font-size="50" fill="#fdf3e6" textLength="150" lengthAdjust="spacingAndGlyphs">REMIX</text></svg></h1>' },
  { id: "T3", find: ">Version 1.151 - A game by Chris Benjaminsen<", replace: ">Stuntbahn @VERSION@ &middot; Remix of Fast &amp; Fable 1.151 - A game by Chris Benjaminsen (compo.tv/w/fast-fable)<" },
];
