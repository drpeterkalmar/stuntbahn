#!/usr/bin/env python3
"""Erzeugt ff/proto/B4/patches.json und prüft jeden Anker im Original (ff/ref) mit str.count.
   Einmalig/bei Änderungen aufrufen: python3 ff/proto/B4/mk_patches.py  (schreibt nur nach ff/proto/B4/)."""
import json, os, sys
B4 = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(B4, '..', '..', 'ref')
P: list[dict] = [
 # ---------------- Boot ----------------
 dict(id='B4-0', file='main', zeile='main.js 5482-5483',
      find='\n/*@RW*/\nvar rf="undefined"!=typeof RWC?1:0,',
      replace='\n/*@RW*/\nvar FFR=self.FFR||{on:0};var rf="undefined"!=typeof RWC?1:0,',
      zweck='Global FFR gibt es immer: auf der Seite übernimmt es das Objekt aus ffb.js (steht VOR main), im Render-Worker-Blob (Text hinter dem Marker) ist es {on:0}; alle B4-Wächter `FFR.on` werfen also nie. Marker selbst bleibt erste Fundstelle.'),
 dict(id='B4-1', file='main', zeile='main.js 6078 (If)',
      find='if(rf)return ST.rt="worker",0;',
      replace='if(rf)return ST.rt="worker",0;if(FFR.on)return ST.rt="page (FFR)",0;',
      zweck='Hauptthread-Modus fest: If() liefert 0 wie bei „page (…)“; kein Render-Worker, kein OffscreenCanvas, Canvas #c bleibt der Seite (toDataURL, direkte Aufrufe).'),
 dict(id='B4-2', file='main', zeile='main.js 24016 (eS)',
      find='function eS(){',
      replace='function eS(){if(FFR.on)return[FFR.jobs(),[]];',
      zweck='Jobliste ersetzt: nur ["car",0..5] (Automodelle); kein road/land/br/tw/traf/far/glows. Phase 2 (ZL) leer.'),
 dict(id='B4-3', file='main', zeile='main.js 24521 (_S)',
      find='function _S(){',
      replace='function _S(){if(FFR.on)return;',
      zweck='Kein Chunk-Streaming des F&F-Kurses (sonst need() für 120-m-Chunks um cs, auch vor xL).'),
 dict(id='B4-4', file='main', zeile='main.js 23657 (loop)',
      find='function loop(t){var r=performance.now();',
      replace='function loop(t){if(FFR.on&&FFR.ready())return;var r=performance.now();',
      zweck='F&F-Schleife lädt nur noch (bL: Schritte, Shader Ts, Uploads) und endet, sobald FFR.ready(); danach treibt der Gast jedes Bild mit FFR.frame().'),
 # ---------------- Bild ----------------
 dict(id='B4-5', file='main', zeile='main.js 22706 (aL)',
      find='function aL(t){var r=dA(rk(t)),',
      replace='function aL(t){var r=FFR.on?FFR.cam(t):dA(rk(t)),',
      zweck='Kamera von außen: {eye,tg,up,right,fy,…} statt rk() (Auto-Feder) und dA() (Vorführ-Kamera, im Menüzustand zE() aktiv).'),
 dict(id='B4-6', file='main', zeile='main.js 19573 (Vk)',
      find='function Vk(t,r,a){IE||PT()?',
      replace='function Vk(t,r,a){IE||PT()||FFR.on?',
      zweck='Sichtbarkeit nach Kamera-Keil + Chunk-Rechteck (FE.own=0, jE) statt s-Fenster um cs; im Menüzustand ohnehin so (PT), hier fest.'),
 dict(id='B4-7', file='main', zeile='main.js 19690 (nE)', kette='A11 (gleicher Anker; Präfix-Einfügung verträgt sich)',
      find='function nE(){',
      replace='function nE(){if(FFR.on)return FFR.cars();',
      zweck='Fremde Autos statt KI/Verkehr/Deko-Verkehr: Einträge im Format von _A()/nE (q, car{ki,rk,…}), dazu M (volle Karosseriematrix, Original nimmt Ot.M), W (Räder), ff=1.'),
 dict(id='A12', file='main', zeile='main.js 23070-23072 (aL)', kette='A12 (identisch)',
      find='Kt=Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(',
      replace='Kt=!Ot.ff&&Math.abs(Math.sin(Ut[3]-Vt))<.7?xy(',
      zweck='Keine Federung xy() für ff-Einträge (xy tastet He(s,lat) der F&F-Strecke ab und ersetzt sonst Ot.M durch Kt.M/Kt.B).'),
 dict(id='A18', file='main', zeile='main.js 23153 (aL)', kette='A18 (identisch)',
      find='if(jt<300){var pr=',
      replace='if(jt<300&&!Ot.ff){var pr=',
      zweck='Keine Reifenspuren (bR) und damit keine Rad-Partikel (sR über vR) für ff-Einträge; beide rechnen in Strecken-s/lat und xz.'),
 dict(id='A15', file='main', zeile='main.js 22832 (ft)', kette='A15 (identisch)',
      find='[a,-.2,n]',
      replace='[t[8]-.2*t[4],t[9]-.2*t[5],t[10]-.2*t[6]]',
      zweck='Scheinwerfer-Richtung aus der Matrix (vorn − 0,2·oben) statt nur aus der Gier; flach bitgleich, im Looping richtig.'),
 dict(id='A15b', file='main', zeile='main.js 22831 (ft)', kette='A15b (identisch)',
      find='[.6*-a,-.8,.6*-n]',
      replace='[-.6*t[8]-.8*t[4],-.6*t[9]-.8*t[5],-.6*t[10]-.8*t[6]]',
      zweck='Rück-/Bremslicht-Richtung aus der Matrix (−0,6·vorn − 0,8·oben).'),
 dict(id='B4-8', file='main', zeile='main.js 23116-23127 (aL, Zweig Ot.car)',
      find='col:jl[tr.rk][1]}',
      replace='col:jl[tr.rk][1],W:Ot.W}',
      zweck='Radmatrizen des Eintrags an st() weiterreichen (Modell-Objekt {body,wheel,meta,ki,pk,col} bekommt W).'),
 dict(id='B4-9', file='main', zeile='main.js 22868 (st, Radschleife)',
      find='w.push({vao:m?m.w:a.wheel,',
      replace='a.W&&(g=a.W[v],M=Dw[t+"w"+v]||g,Dw[t+"w"+v]=g),w.push({vao:m?m.w:a.wheel,',
      zweck='Gelieferte Radmatrix W[v] statt Rechnung aus Karosserie·meta.wheels; Vorbild-Matrix pm aus Dw[id+"w"+v] (Bewegungsvektoren, TAA). Ohne W unverändert.'),
 dict(id='B4-10', file='main', zeile='main.js 19991 (YE)',
      find='function YE(t){',
      replace='function YE(t){if(FFR.on)return KE=0,null;',
      zweck='Tunnel-Licht/-Regensperre der RIDGE-TUNNEL-Röhre (Ut, Weltkoordinaten des F&F-Kurses) aus: qa.tu=null, KE=0.'),
 dict(id='B4-11', file='main', zeile='main.js 20940 (nT)',
      find='function nT(t,r,a,n,e){',
      replace='function nT(t,r,a,n,e){if(FFR.on)return FFR.nt(r,a,e);',
      zweck='Kuppen-/Mittelplanken-Abschattung der Scheinwerfer (aT/eT: Weltpunkt -> s/lat der F&F-Strecke) aus; FFR.nt = Zweig „weit weg von der Strecke“.'),
 dict(id='B4-12', file='main', zeile='main.js 24886 (begin)',
      find='function begin(t,r){',
      replace='function begin(t,r){if(FFR.on)return;',
      zweck='Kein Rennstart des Originals (Enter-Taste 24974, Start-Knopf, Gamepad Tz 23803): sonst G/ww, AUDIO.init(), Menü-Ablauf. Ohne den Patch sperrt nur GO.disabled (bleibt im Fremdmodus gesetzt, weil HS() nie wahr wird).'),
 dict(id='B4-13', file='main', zeile='main.js 23262 (aL, Ir)',
      find='nt(tt||!t[3].car,t[3].brk||0,t[3].car)',
      replace='nt(tt||FFR.hl||!t[3].car,t[3].brk||0,t[3].car)',
      zweck='Rücklicht-Grundhelligkeit der Fremdautos wie im Original bei eingeschaltetem Spielerlicht (tt hängt an lw, das im Fremdmodus null ist): FFR.hl = LOOK.lamp>0,3 oder env.hl.'),
 # ---------------- Hülle ----------------
 dict(id='B4-S1', file='shell', zeile='shell.html </head>',
      find='</head>',
      replace='<style>body>:not(#c):not(#bld):not(script){display:none!important}</style></head>',
      zweck='Startbild, Ladebalken, HUD, Menüs, Touch-Tasten unsichtbar; nur Canvas #c und die Urheberzeile #bld bleiben.'),
 dict(id='B4-S2', file='shell', zeile='shell.html <script id="nb">',
      find='<script id="nb">!function(){try{var t=document,',
      replace='<script id="nb">0&&function(){try{var t=document,',
      zweck='Globale Touch-/Gesten-/Doppeltipp-Abfänge der Hülle nie ausführen (würden die Bedienung des Gastes stören).'),
 dict(id='B4-S3', file='shell', zeile='shell.html <title>', kette='T1 (gleicher Anker, in der Kette überspringen)',
      find='<title>Fast &amp; Fable</title>',
      replace='<title>F&amp;F Render-Backend (Probe B4)</title>',
      zweck='Erkennbarer Titel der Probe-Seite.'),
]
src = {k: open(os.path.join(REF, f), encoding='utf8').read() for k, f in [('main', 'main.min.js'), ('ws', 'ws.min.js'), ('shell', 'shell.html')]}
bad = 0
for p in P:
    p.setdefault('count', 1)
    s = src[p['file']]
    have = s.count(p['find'])
    p['geprueft'] = have
    if have != p['count']:
        print('FEHLER', p['id'], have, file=sys.stderr); bad += 1
    if s.count(p['replace']) != 0:
        print('FEHLER Ersatz schon im Original', p['id'], file=sys.stderr); bad += 1
# Reihenfolge-/Überlappungsprobe: alle Patches nacheinander anwenden, jeder Ersatz danach genau 1×
t = dict(src)
for p in P:
    t[p['file']] = t[p['file']].replace(p['find'], p['replace'])
for p in P:
    c = t[p['file']].count(p['replace'])
    if c != p['count']:
        print('FEHLER Ersatz', p['id'], c, file=sys.stderr); bad += 1
for name in ['FFR']:
    for k in ('main', 'ws', 'shell'):
        import re
        n = len(re.findall(r'(?<![\w$.])' + name + r'(?![\w$])', src[k]))
        if n: print('FEHLER Name', name, 'kommt in', k, n, 'x vor', file=sys.stderr); bad += 1
order = ['id', 'file', 'find', 'replace', 'count', 'zweck', 'kette', 'zeile', 'geprueft']
out = [{k: p[k] for k in order if k in p} for p in P]
json.dump(out, open(os.path.join(B4, 'patches.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(len(out), 'Patches,', 'Fehler:', bad)
for p in out:
    print('%-6s %-5s count=%d Ersatz danach 1x  %s' % (p['id'], p['file'], p['geprueft'], p['find'][:60].replace('\n', '\\n')))
sys.exit(1 if bad else 0)
