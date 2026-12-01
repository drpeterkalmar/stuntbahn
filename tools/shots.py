#!/usr/bin/env python3
"""Fotorunde über den laufenden Treiber (tools/drv.py, Port 8700).
   shots.py <satz> [wetter]     Sätze: hill, flug, loop, cork, alle
   Jede Aufnahme: JS-Vorbereitung (Teleport/Sim/Kamera) → warten bis Chunks da + n Bilder gerendert → Canvas als JPG."""
import sys, json, socket, time, os
PORT = 8700
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def call(cmd, t=900):
    s = socket.create_connection(('127.0.0.1', PORT + 1), timeout=t)
    s.sendall((json.dumps(cmd) + '\n').encode()); r = json.loads(s.makefile('rb').readline()); s.close()
    if not r.get('ok'): raise RuntimeError(str(r)[:500])
    return r.get('r')
def ev(js, t=900): return call({'op': 'eval', 'js': js}, t)
def wait_frames(n=3, tmax=600):
    f0 = ev('ST.frames'); t0 = time.time()
    while time.time() - t0 < tmax:
        time.sleep(4)
        st = ev('({f:ST.frames,v:__ff.visible()&&[0].every(function(d){var c=iS[((Ih(G.P)/120)|0)+d];return !!(c&&c.st)})})')
        if st['v'] and st['f'] >= f0 + n: return st
    return None
def ensure(wx=1, scale=1.0, lvl=2):
    if not ev('!!window.__ff'):
        t0 = time.time()
        while not ev('!!(window.GO && GO.disabled===false)'):
            time.sleep(5)
            if time.time() - t0 > 900: raise RuntimeError('lädt nicht')
        ev(open(os.path.join(ROOT, 'tools', 'ffctl.js')).read())
        ev('__ff.boot()')
        ev(f'__ff.quality({scale}, {lvl})')
    if not ev('!!G') or ev('G.o.wx') != wx or ev('G.o.type') != 'X':
        ev(f"__ff.start({{type:'X', wx:{wx}, traf:0, quiet:1}})")
        wait_frames(2)
# Kamera-Helfer in JS: Weltpunkt aus (s, lat, Höhe über Fahrbahn)
JS_AT = "function W(s,l,h){var e=at(s,l,h);return [e[0],e[1],e[2]]}"
def car(s, v=0, lat=0, sim=0):
    return f"__ff.cam(); __ff.pause(0); __ff.teleport({s},{v},{lat},1); (function(p){{p.ay=p.ap=p.aj=p.ayv=p.ay0=p.ap0=p.ali=p.ati=p.awi=0;p.asi=null}})(G.P); __ff.autopilot(1);" + (f"__ff.vhold({v}); __ff.sim({sim},1/120); __ff.vhold(null);" if sim else "") + "__ff.pause(1); __ff.syncCam();"
SETS = {
 'hill': [
  ('hill_schraeg', car(5262) + JS_AT + "__ff.cam(W(5262,9,3.2),W(5304,0,1.3),1.0);"),
  ('hill_seite', car(5262) + JS_AT + "__ff.cam(W(5304,26,4.5),W(5304,0,1.2),1.1);"),
 ],
 'flug': [
  ('flug_seite', car(5262, 40, 0, 1.45) + JS_AT + "var s=Ih(G.P);__ff.cam(W(s+4,17,2.2),W(s+2,0,2.4),1.0);"),
  ('flug_chase', car(5262, 40, 0, 1.45)),
 ],
 'loop': [
  ('loop_seite', car(5481.5, 30) + JS_AT + "__ff.cam(W(5482,46,9),W(5482,0,11),1.15);"),
  ('loop_schraeg', car(5466, 30) + JS_AT + "__ff.cam(W(5426,13,4.5),W(5482,0,10),1.15);"),
  ('loop_chase_einfahrt', car(5463.5, 30)),
  ('loop_chase_oben', car(5481.5, 30)),
 ],
 'cork': [
  ('cork_schraeg', car(5692, 30) + JS_AT + "__ff.cam(W(5628,11,4),W(5692,0,7),1.15);"),
  ('cork_seite', car(5692, 30) + JS_AT + "__ff.cam(W(5692,42,7),W(5692,0,8),1.2);"),
  ('cork_chase', car(5680, 30)),
 ],
 # Kurzrunde zur Abnahme: Looping von der Seite/schräg/Kamera am Scheitel, Korkenzieher von der Hangseite, Rampe
 'kurz': [
  ('loop_seite', car(5481.5, 30) + JS_AT + "__ff.cam(W(5482,46,9),W(5482,0,11),1.15);"),
  ('loop_schraeg', car(5474, 30) + JS_AT + "__ff.cam(W(5436,12,4.5),W(5482,0,10),1.15);"),
  ('loop_chase_oben', car(5481.5, 30)),
  ('cork_hang', car(5692, 30) + JS_AT + "__ff.cam(W(5645,-28,9),W(5692,0,8),1.15);"),
  ('hill_schraeg', car(5262) + JS_AT + "__ff.cam(W(5262,9,3.2),W(5304,0,1.3),1.0);"),
 ],
 'r2': [
  ('loop_seite', car(5481.5, 30) + JS_AT + "__ff.cam(W(5482,46,9),W(5482,0,11),1.15);"),
  ('loop_chase_oben', car(5481.5, 30)),
  ('loop_chase_auf', car(5474, 30)),
  ('cork_chase', car(5680, 30)),
  ('cork_seite', car(5692, 30) + JS_AT + "__ff.cam(W(5692,-44,8),W(5692,0,8),1.25);"),
 ],
 'r3': [
  ('loop_chase_oben', car(5481.5, 30)),
  ('loop_seite', car(5481.5, 30) + JS_AT + "__ff.cam(W(5482,52,10),W(5482,0,12.5),1.2);"),
  ('loop_chase_auf', car(5475, 30)),
 ],
 # r4: Stunt-Kamera im Looping (Spielkamera, kein freier Standort), neues Tragwerk von der Seite, Rampe
 'r4': [
  ('warm', car(5475, 30)),
  ('loop_tv_auf', car(5475, 30)),
  ('loop_tv_oben', car(5481.5, 30)),
  ('loop_tv_ab', car(5489, 30)),
  ('loop_seite', car(5481.5, 30) + JS_AT + "__ff.cam(W(5482,52,10),W(5482,0,12.5),1.2);"),
  ('hill_schraeg', car(5262) + JS_AT + "__ff.cam(W(5258,7,3.0),W(5304,0,1.3),1.0);"),
 ],
 # r5: Stunt-Kamera (weit, ganzes Looping im Bild) an drei Stellen + Einfahrt aus der Verfolgerkamera
 'r5': [
  ('warm', car(5475, 30)),
  ('loop_tv_oben', car(5481.5, 30)),
  ('loop_tv_auf', car(5475, 30)),
  ('loop_tv_ab', car(5489, 30)),
  ('loop_einfahrt', car(5466, 30)),
 ],
 'r6': [
  ('warm', car(5475, 30)),
  ('loop_tv_oben', car(5481.5, 30)),
  ('loop_tv_auf', car(5475, 30)),
  ('hill_schraeg', car(5262) + JS_AT + "__ff.cam(W(5258,7,3.0),W(5304,0,1.3),1.0);"),
  ('flug_seite', car(5262, 40, 0, 1.45) + JS_AT + "var s=Ih(G.P);__ff.cam(W(s+4,17,2.2),W(s+2,0,2.4),1.0);"),
 ],
 # r7: nach Räumzonen, Hügel in der Fahrbahn, Renntest-Korrekturen
 'r7': [
  ('warm', car(5475, 30)),
  ('loop_tv_oben', car(5481.5, 30)),
  ('loop_seite', car(5481.5, 30) + JS_AT + "__ff.cam(W(5482,52,10),W(5482,0,12.5),1.2);"),
  ('hill_schraeg', car(5262) + JS_AT + "__ff.cam(W(5258,7,3.0),W(5304,0,1.3),1.0);"),
  ('flug_seite', car(5262, 40, 0, 1.45) + JS_AT + "var s=Ih(G.P);__ff.cam(W(s+4,17,2.2),W(s+2,0,2.4),1.0);"),
  ('cork_hang', car(5692, 30) + JS_AT + "__ff.cam(W(5645,-28,9),W(5692,0,8),1.15);"),
 ],
 # r8: Stunt-Kamera von der Seeseite, Schatten im Flug von oben, Korkenzieher-Fahrerkamera nach Räumung
 'r8': [
  ('warm', car(5475, 30)),
  ('loop_tv_oben', car(5481.5, 30)),
  ('loop_tv_auf', car(5475, 30)),
  ('flug_oben', car(5262, 40, 0, 1.45) + JS_AT + "var s=Ih(G.P);__ff.cam(W(s-11,3.5,9.5),W(s+3,0,0.5),1.0);"),
  ('cork_chase', car(5680, 30)),
 ],
 # r9: Korkenzieher aus der Verfolgerkamera (Flugzustand nach Versetzen zurückgesetzt – v11_cork_chase war dadurch ungültig)
 'r9': [
  ('cork_chase', car(5680, 30)),
  ('cork_chase_oben', car(5692, 30)),
 ],
 # r10: Korkenzieher-Kamera flacher, Looping-Kamera enger (Einstieg, Anstieg, Scheitel, Abstieg), Zielbogen mit neuem Schriftzug
 'r10': [
  ('warm', car(5692, 30)),
  ('cork_chase_oben', car(5692, 30)),
  ('cork_chase', car(5680, 30)),
  ('loop_tv_ein', car(5472, 30)),
  ('loop_tv_auf', car(5475.5, 30)),
  ('loop_tv_oben', car(5481.5, 30)),
  ('ziel', car(40) + JS_AT + "__ff.cam(W(44,0,2.4),W(70,0,6),1.0);"),
  ('ziel_nah', car(40) + JS_AT + "__ff.cam(W(56,0,3),W(70,0,6.5),0.9);"),
 ],
 # r11: Looping-Kamera mit Zoom (weit beim Schnitt, eng ab 135°): Einstieg, Anstieg, Scheitel, Abstieg
 'r11': [
  ('warm', car(5472, 30)),
  ('loop_tv_ein', car(5472, 30)),
  ('loop_tv_auf', car(5475.5, 30)),
  ('loop_tv_oben', car(5481.5, 30)),
  ('loop_tv_ab', car(5489, 30)),
 ],
 # r12: Looping-Kamera beginnt mit dem ganzen Looping im Bild (Schnitt, Einstieg, Anstieg)
 'r12': [
  ('warm', car(5471, 30)),
  ('loop_tv_schnitt', car(5471, 30)),
  ('loop_tv_ein', car(5472.5, 30)),
  ('loop_tv_auf', car(5475.5, 30)),
 ],
 # r13: Schnittbild der Looping-Kamera mit Luft über dem Scheitel
 'r13': [
  ('warm', car(5471, 30)),
  ('loop_tv_schnitt', car(5471, 30)),
 ],
 'kurz2': [
  ('loop_chase_auf', car(5474, 30)),
  ('loop_chase_einfahrt', car(5462, 30)),
  ('cork_chase', car(5680, 30)),
  ('cork_seite', car(5692, 30) + JS_AT + "__ff.cam(W(5692,42,7),W(5692,0,8),1.2);"),
 ],
 'hill2': [
  ('hillroad_schraeg', car(588) + JS_AT + "__ff.cam(W(586,7,3.4),W(628,0,1.3),1.0);"),
  ('flats_schraeg', car(2930) + JS_AT + "__ff.cam(W(2930,8,3.2),W(2972,0,1.3),1.0);"),
 ],
}
if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'alle'
    wx = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    tag = sys.argv[3] if len(sys.argv) > 3 else ''
    ensure(wx)
    names = list(SETS) if which == 'alle' else which.split(',')
    os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
    for n in names:
        for name, js in SETS[n]:
            ev('(()=>{' + js + ' return 1})()')
            st = wait_frames(2)
            p = os.path.join(ROOT, 'shots', f'{tag}{name}.jpg')
            call({'op': 'shot', 'path': p, 'q': 0.9})
            print(name, st, os.path.getsize(p), flush=True)
    print('errs', ev('({e:window.__errs.slice(0,5), s:ST.errs.slice(0,5)})'))
