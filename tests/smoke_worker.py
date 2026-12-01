#!/usr/bin/env python3
"""Rauchtest im echten Betriebsmodus (Render-Worker + OffscreenCanvas) auf der gepackten index.html.
   smoke_worker.py [url] [fahrsekunden]   – ohne url: lokaler Server auf der gebauten index.html
   Ablauf: laden bis START → Enter → im Menü EXPLORE wählen → Vollgas halten (erster Sprunghügel bei Meter 606).
   Prüft: Modus bleibt "worker" (kein Rückfall auf "page"), keine Fehler aus Seite oder Worker, der Worker
   liefert laufend neue Bilder. Im Worker-Modus ist der Spielzustand von der Seite aus nicht lesbar, deshalb
   dienen HUD-Texte und ein Bildschirmfoto als Beleg."""
import sys, os, time, threading, http.server, socketserver, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Hd(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class Srv(socketserver.ThreadingMixIn, http.server.HTTPServer):
    request_queue_size = 128
    daemon_threads = True
    allow_reuse_address = True


url = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != '-' else None
drive_s = int(sys.argv[2]) if len(sys.argv) > 2 else 200
if not url or not url.startswith('http'):
    port = 8710 + (os.getpid() % 50)
    srv = Srv(('127.0.0.1', port), functools.partial(Hd, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%d/%s' % (port, url or 'index.html')
print('URL', url, flush=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--mute-audio',
        '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage', '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding']
STATE = """(()=>{const g=(f,d)=>{try{return f()}catch(e){return d}};const tx=i=>{const e=document.getElementById(i);return e?(e.innerText||'').replace(/\\s+/g,' ').slice(0,60):null};
  return {rt:g(()=>ST.rt,'?'), go:g(()=>GO.textContent,'?'), dis:g(()=>GO.disabled,null), ar:g(()=>sessionStorage.getItem('ar2rt'),'x'),
  errs:g(()=>ST.errs.slice(0,5),[]), rw:g(()=>__st.rw,null), fr:g(()=>__st.rw.fr,-1),
  ui:tx('ui'), sp:tx('sp'), msg:tx('msg'), pe:window.__pe.slice(0,5), ti:document.title}})()"""
BTNS = """Array.from(document.querySelectorAll('#sp *, #ui *')).filter(e=>e.offsetParent!==null&&!e.children.length).map(e=>{const r=e.getBoundingClientRect();
  return {t:(e.innerText||'').replace(/\\s+/g,' ').trim().slice(0,28), x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}}).filter(o=>o.t.length>1&&o.t.length<29).slice(0,60)"""
HUD = """(()=>{const tx=i=>{const e=document.getElementById(i);return e&&e.offsetParent!==null?(e.innerText||'').replace(/\\s+/g,' ').trim().slice(0,40):''};
  return {spd:tx('hspd'), sub:tx('hsub'), pos:tx('hpos'), time:tx('htime'), msg:tx('msg'), air:/BIG AIR/.test(document.body.innerText)}})()"""
bad = []


def say(*a):
    print(*a, flush=True)


with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=ARGS)
    ctx = b.new_context(viewport={'width': 480, 'height': 270}, device_scale_factor=1)
    pg = ctx.new_page()
    pe = []
    pg.on('pageerror', lambda e: pe.append(str(e)[:300]))
    pg.on('console', lambda m: m.type == 'error' and pe.append('console: ' + m.text[:300]))
    pg.add_init_script("window.__pe=[];addEventListener('error',e=>__pe.push(String(e.message)));"
                       "try{localStorage.setItem('ff_epoch','1');localStorage.setItem('afterrain2d',JSON.stringify({mus:0,snd:0,q:1,aa:2}))}catch(e){}")
    pg.goto(url)
    t0 = time.time()
    st = {}
    while time.time() - t0 < 900:
        time.sleep(5)
        try:
            st = pg.evaluate(STATE)
        except Exception as e:
            st = {'evalfail': str(e)[:100]}
            continue
        if st.get('go') in ('START', 'CONTINUE') and not st.get('dis'):
            break
    say('geladen nach', round(time.time() - t0), 's:', json.dumps(st, ensure_ascii=False)[:600])
    if st.get('rt') != 'worker':
        bad.append('Modus nicht worker: ' + str(st.get('rt')))
    pg.keyboard.press('Enter')
    time.sleep(15)
    last, lastset = None, None
    for step in range(9):
        hud = pg.evaluate(HUD)
        if hud['spd']:
            say('Rennen läuft, HUD:', hud)
            break
        bt = pg.evaluate(BTNS)
        names = [x['t'] for x in bt]
        say('Schritt', step, '| Knöpfe:', names[:30])
        pick = None
        for want in ('EXPLORE', 'FREE ROAM', 'DRIVE', 'GO', 'START', 'PLAY'):
            for x in bt:
                if x['t'].upper().startswith(want) and not (x['t'] == last and names == lastset):
                    pick = x
                    break
            if pick:
                break
        if not pick:
            time.sleep(10)
            continue
        last, lastset = pick['t'], names
        say('  klicke', pick)
        pg.mouse.click(pick['x'], pick['y'])
        time.sleep(14)
    st = pg.evaluate(STATE)
    f0 = st.get('fr', -1)
    hud = pg.evaluate(HUD)
    say('vor der Fahrt:', json.dumps(st, ensure_ascii=False)[:400], hud)
    if not hud['spd']:
        bad.append('kein Rennen gestartet (HUD leer)')
    pg.keyboard.down('ArrowUp')
    t1 = time.time()
    air = False
    vmax = 0
    while time.time() - t1 < drive_s:
        time.sleep(15)
        try:
            st = pg.evaluate(STATE)
            hud = pg.evaluate(HUD)
        except Exception as e:
            say('eval ging nicht:', str(e)[:100])
            continue
        air = air or hud['air']
        try:
            vmax = max(vmax, int(''.join(ch for ch in hud['spd'] if ch.isdigit()) or 0))
        except ValueError:
            pass
        say(round(time.time() - t1), 's Fahrt: fr', st.get('fr'), hud, '| rt', st.get('rt'), st.get('ar'), st.get('errs'))
        if st.get('rt') != 'worker' or st.get('ar') or air:
            break
    say('BIG AIR gesehen:', air, '| Höchsttempo laut HUD:', vmax)
    pg.keyboard.up('ArrowUp')
    if st.get('rt') != 'worker' or st.get('ar'):
        bad.append('Rückfall auf page: ' + str(st.get('ar')))
    if st.get('errs'):
        bad.append('Spielfehler: ' + str(st.get('errs')))
    if not (st.get('fr', -1) > f0 + 5):
        bad.append('Worker liefert keine neuen Bilder (%s → %s)' % (f0, st.get('fr')))
    if pe or st.get('pe'):
        bad.append('Seitenfehler: ' + str((pe + (st.get('pe') or []))[:4]))
    try:
        os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
        pg.screenshot(path=os.path.join(ROOT, 'shots', 'smoke_worker.png'), timeout=90000)
        say('Foto: shots/smoke_worker.png')
    except Exception as e:
        say('Foto ging nicht:', str(e)[:80])
    b.close()
say('ERGEBNIS:', 'OK' if not bad else 'FEHLER ' + json.dumps(bad, ensure_ascii=False))
sys.exit(1 if bad else 0)
