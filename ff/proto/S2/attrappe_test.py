#!/usr/bin/env python3
"""Probe S2 ohne Grafikkarte (Server, SwiftShader): klassik-Seite im ff-Modus mit der Attrappe ff/proto/S2/stub.html statt des
F&F-Zeichners. Prüft die klassik-Seite der Brücke (src/ff/ffmodus.js, Eingriffe in main.js/index.html), nicht das Bild:
  A. ohne ?ff=1: kein iframe, kein window.__ff, Adresse unverändert, klassik zeichnet (app.frames steigt)
  B. mit ?ff=1: Standard-Schalter gesetzt (Strecke 4711-2-gp), iframe über #c und unter #ui, pointer-events none, inert,
     kein Fokus; Rennen mit Autopilot; je Bild kommen Kamera und Auto an (Matrix orthonormal, Ursprung 0,54 m unter car.pos
     entlang „oben“, Kamera hinter dem Auto); Tastatur erreicht klassik (Taste C wechselt die Kamera); Touch-Tasten sichtbar.
Aufruf: /home/hermes/.hermes/hermes-agent/venv/bin/python ff/proto/S2/attrappe_test.py [--sek 6]
"""
import argparse, json, math, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ff', 'tools'))
from shot_gpu import INIT, serve  # noqa: E402

ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio']
OK, ERR = [], []


def pruef(name, cond, wert=None):
    (OK if cond else ERR).append('%s: %s' % (name, json.dumps(wert, ensure_ascii=False)[:300]))
    print(('ok   ' if cond else 'FEHL ') + name + ('' if cond else ' ' + json.dumps(wert, ensure_ascii=False)[:300]), flush=True)
    return cond


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sek', type=float, default=6, help='Rennzeit (s) bis zur Auswertung')
    ap.add_argument('--teile', default='ABC', help='welche Teile laufen (A ohne Schalter, B ff-Modus, C andere Strecke)')
    ap.add_argument('--out', default=os.path.join(ROOT, 'ff', 'proto', 'S2', 'out', 'attrappe_test.json'))
    a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    srv = serve(ROOT)
    base = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
    rep = {}
    with sync_playwright() as p:
        br = p.chromium.launch(headless=True, args=ARGS)
        # ---------- A: ohne Schalter ----------
        if 'A' in a.teile:
            cx = br.new_context(viewport={'width': 960, 'height': 540})
            cx.add_init_script(INIT)
            pg = cx.new_page()
            errsA = []
            pg.on('pageerror', lambda e: errsA.append(str(e)[:300]))
            pg.goto(base + '?nosw&seed=4711&d=2&g=1&p=1&q=0&startprobe=0&autopilot=0', wait_until='domcontentloaded', timeout=60000)
            pg.wait_for_function('window.__app && __app.ready', timeout=240000, polling=500)
            f1 = pg.evaluate('__app.frames')
            try:
                pg.wait_for_function('__app.frames > %d' % (f1 + 2), timeout=90000, polling=500)   # SwiftShader: ein klassik-Bild dauert Sekunden
            except Exception:
                pass
            f2 = pg.evaluate('__app.frames')
            A = pg.evaluate("({ff: typeof window.__ff, ifr: !!document.getElementById('ffbild'), url: location.search, key: __game.env.meta.key})")
            rep['A'] = {**A, 'frames': [f1, f2], 'pageerror': errsA}
            pruef('A ohne ?ff=1: kein iframe, kein __ff', A['ff'] == 'undefined' and not A['ifr'], A)
            pruef('A Adresse unverändert', A['url'] == '?nosw&seed=4711&d=2&g=1&p=1&q=0&startprobe=0&autopilot=0', A['url'])
            pruef('A klassik-Schleife läuft', f2 > f1, [f1, f2])
            pruef('A keine Seitenfehler', not errsA, errsA)
            cx.close()
        # ---------- B: ff-Modus mit Attrappe ----------
        if 'B' in a.teile:
            cx = br.new_context(viewport={'width': 960, 'height': 540}, has_touch=True)
            cx.add_init_script(INIT)
            pg = cx.new_page()
            errsB = []
            pg.on('pageerror', lambda e: errsB.append(str(e)[:300]))
            pg.on('console', lambda m: errsB.append('console ' + m.text[:200]) if m.type == 'error' else None)
            pg.goto(base + '?ff=1&ffsrc=ff/proto/S2/stub.html', wait_until='domcontentloaded', timeout=60000)
            pg.wait_for_function('window.__ff && __ff.bereit && window.__app && __app.ready', timeout=240000, polling=500)
            B = pg.evaluate("""(()=>{const f=document.getElementById('ffbild'),c=document.getElementById('c'),u=document.getElementById('ui'),cs=getComputedStyle(f);
              const q=new URLSearchParams(location.search);return {url:location.search,seed:q.get('seed'),d:q.get('d'),g:q.get('g'),p:q.get('p'),key:__game.env.meta.key,
              reihe:[...document.body.children].map(e=>e.id||e.tagName).slice(0,5),pe:cs.pointerEvents,inert:f.hasAttribute('inert'),tab:f.tabIndex,
              fokus:document.activeElement===f,passt:__ff.passt,plan:__ff.plan,frames:__ff.frames}})()""")
            rep['B'] = B
            pruef('B Standard-Schalter (Strecke 4711-2-gp)', B['key'] == '4711-2-gp' and B['seed'] == '4711' and B['g'] == '1' and B['p'] == '1', B)
            r = B['reihe']
            pruef('B iframe direkt nach #c und vor #ui', 'ffbild' in r and r.index('ffbild') == r.index('c') + 1 and r.index('ui') > r.index('ffbild'), r)
            pruef('B iframe ohne Zeiger/Fokus', B['pe'] == 'none' and B['inert'] and B['tab'] == -1 and not B['fokus'], B)
            pruef('B Radplan (Attrappe: v0 vorn links → klassik FL 0 …)', B['plan'] == [0, 1, 2, 3], B['plan'])
            pg.evaluate('__game.start({autopilot: true})')
            pg.wait_for_function('__game.race && __game.race.state==="running" && __game.race.time >= %s' % a.sek, timeout=180000, polling=200)
            # Tastatur: C = Kamera wechseln (klassik), muss trotz iframe ankommen
            cam0 = pg.evaluate('document.body.dataset.cam')
            pg.keyboard.press('KeyC'); time.sleep(0.6)
            cam1 = pg.evaluate('document.body.dataset.cam')
            pg.keyboard.press('KeyC'); pg.keyboard.press('KeyC'); pg.keyboard.press('KeyC'); pg.keyboard.press('KeyC'); pg.keyboard.press('KeyC')
            pruef('B Taste C erreicht klassik (Kamera wechselt)', cam0 != cam1, [cam0, cam1])
            T = pg.evaluate("""(()=>{const t=document.getElementById('touch');return {touch:t?getComputedStyle(t).display:null,halves:[...document.querySelectorAll('#touch .half')].map(e=>getComputedStyle(e).display)}})()""")
            rep['touch'] = T
            pruef('B Touch-Tasten sichtbar', T['touch'] not in (None, 'none'), T)
            # anhalten, damit letztes Bild und Physikstand zusammenpassen (eingefroren: Pose = car.pos ohne Zwischenbild)
            pg.evaluate('__game.freeze(true)')
            n0 = pg.evaluate("document.getElementById('ffbild').contentWindow.__s2.frames")
            pg.wait_for_function("document.getElementById('ffbild').contentWindow.__s2.frames > %d" % (n0 + 3), timeout=30000, polling=100)
            M = pg.evaluate('__ff.mess()')
            R = pg.evaluate("document.getElementById('ffbild').contentWindow.__rec.slice(-400)")
            car = pg.evaluate('(()=>{const c=__game.race.car,q=c.q;return {p:[c.pos.x,c.pos.y,c.pos.z],u:[2*(q.x*q.y-q.w*q.z),1-2*(q.x*q.x+q.z*q.z),2*(q.y*q.z+q.w*q.x)]}})()')   # oben = Lage-y-Achse
            rep['mess'] = M
            pruef('B Bilder an F&F übergeben', len(R) > 30, len(R))
            mit = [x for x in R if x['cars']]
            pruef('B Auto in den Bildern', len(mit) > 30, len(mit))
            bad = []
            for x in mit:
                b = x['cars'][0]['body']
                X, Y, Z = b[0:3], b[4:7], b[8:11]
                n = [math.sqrt(sum(v * v for v in V)) for V in (X, Y, Z)]
                d = [sum(X[i] * Y[i] for i in range(3)), sum(Y[i] * Z[i] for i in range(3)), sum(X[i] * Z[i] for i in range(3))]
                # rechtshändig mit X = links, Y = oben, Z = vorn: X = Y × Z
                cr = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]]
                if max(abs(v - 1) for v in n) > 1e-3 or max(abs(v) for v in d) > 1e-3 or max(abs(cr[i] - X[i]) for i in range(3)) > 1e-3:
                    bad.append({'n': n, 'd': d})
                cam = x['cam']
                if not (cam and len(cam['pos']) == 3 and len(cam['quat']) == 4 and 0.5 < cam['fovY'] < 2.2):
                    bad.append({'cam': cam})
            pruef('B Karosseriematrix orthonormal (X = Y × Z), Kamera vollständig', not bad, bad[:3])
            last = mit[-1]
            b, cam = last['cars'][0]['body'], last['cam']
            O, Z = b[12:15], b[8:11]
            # Ursprung = car.pos + oben · (−0,54) (Physikstand und letztes Bild liegen ≤ 1 Bild auseinander)
            diff = [O[i] - (car['p'][i] - 0.5395 * car['u'][i]) for i in range(3)]
            pruef('B Ursprung = car.pos − 0,5395·oben (eingefroren, < 2 cm)', math.sqrt(sum(v * v for v in diff)) < 0.02, diff)
            hinter = -sum((cam['pos'][i] - O[i]) * Z[i] for i in range(3))
            pruef('B Kamera hinter dem Auto (Verfolger, > 2 m)', hinter > 2, hinter)
            rd = last['cars'][0]['raeder']
            pruef('B 4 Räder mit o/i/t', isinstance(rd, list) and len(rd) == 4 and all(set(w) >= {'o', 'i', 't'} for w in rd), rd)
            sp = [w['i'] for w in mit[-1]['cars'][0]['raeder']]
            sp0 = [w['i'] for w in mit[-60]['cars'][0]['raeder']]
            pruef('B Räder rollen vorwärts (Abrollwinkel wächst)', all(sp[i] > sp0[i] for i in range(4)), [sp0, sp])
            pruef('B Messwerte (km/h, Bahnmeter)', (M.get('kmh') or 0) > 20 and (M.get('bahnmeter') or 0) > 20, M)
            pruef('B keine Seitenfehler', not errsB and not pg.evaluate('window.__errors||[]'), errsB + pg.evaluate('window.__errors||[]'))
            rep['beispiel'] = last
            pg.evaluate('__game.freeze(false)')
            cx.close()
        # ---------- C: ff-Modus, aber andere Strecke → Rückfall auf den klassik-Zeichner ----------
        if 'C' in a.teile:
            cx = br.new_context(viewport={'width': 960, 'height': 540})
            cx.add_init_script(INIT)
            pg = cx.new_page()
            errsC = []
            pg.on('pageerror', lambda e: errsC.append(str(e)[:300]))
            pg.goto(base + '?ff=1&ffsrc=ff/proto/S2/stub.html&seed=4712', wait_until='domcontentloaded', timeout=60000)
            pg.wait_for_function('window.__app && __app.ready && window.__ff', timeout=240000, polling=500)
            f1 = pg.evaluate('__app.frames')
            pg.wait_for_function('__app.frames > %d && __game.info().calls > 0' % (f1 + 2), timeout=120000, polling=500)
            C = pg.evaluate("""(()=>({key:__game.env.meta.key,passt:__ff.passt,vis:document.getElementById('ffbild').style.visibility,
              label:document.getElementById('fflabel').textContent,calls:__game.info().calls,frames:__ff.frames,url:location.search}))()""")
            rep['C'] = C
            pruef('C andere Strecke: F&F aus, iframe versteckt, Hinweis', C['passt'] is False and C['vis'] == 'hidden' and 'klassik' in C['label'], C)
            pruef('C klassik zeichnet selbst (Draw-Calls > 0), F&F bekommt keine Bilder', C['calls'] > 0 and C['frames'] == 0, C)
            pg.evaluate('__game.start({autopilot: true})')
            time.sleep(1.0)
            pruef('C Rennstart ohne Warten auf F&F', pg.evaluate('__game.mode') == 'race', pg.evaluate('__game.mode'))
            pruef('C keine Seitenfehler', not errsC, errsC)
            cx.close()
        br.close()
    srv.shutdown()
    rep['ok'], rep['fehler'] = OK, ERR
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(rep, open(a.out, 'w'), indent=1, ensure_ascii=False)
    print('%d ok, %d Fehler' % (len(OK), len(ERR)))
    sys.exit(1 if ERR else 0)


if __name__ == '__main__':
    main()
