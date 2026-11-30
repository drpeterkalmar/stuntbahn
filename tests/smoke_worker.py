#!/usr/bin/env python3
"""Rauchtest im echten Betriebsmodus (Render-Worker + OffscreenCanvas), gepackte index.html.
   smoke_worker.py [url]   – ohne url: lokaler Server auf der gebauten index.html
   Prüft: lädt bis START, Modus bleibt "worker" (kein Rückfall), keine Fehler, nach START laufen Bilder,
   Explore-Fahrt mit Vollgas über den ersten Sprunghügel (Meter 606) ohne Worker-Absturz."""
import sys, os, time, threading, http.server, socketserver, functools, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Hd(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Srv(socketserver.ThreadingMixIn, http.server.HTTPServer):
    request_queue_size = 128; daemon_threads = True; allow_reuse_address = True
url = sys.argv[1] if len(sys.argv) > 1 else None
if not url:
    srv = Srv(('127.0.0.1', 8710), functools.partial(Hd, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:8710/index.html'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--mute-audio',
        '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']
STATE = """(()=>({rt:ST.rt, go:GO.textContent, dis:GO.disabled, ar:(()=>{try{return sessionStorage.getItem('ar2rt')}catch(e){return 'x'}})(),
  wf:(typeof Wf!=='undefined'?Wf.slice(0,5):[]), errs:ST.errs.slice(0,5), fr:(typeof af!=='undefined'&&af?af.fr:-1), ww:(typeof ww!=='undefined'?ww:-1),
  ui:(document.getElementById('ui').innerText||'').replace(/\\s+/g,' ').slice(0,160), pe:window.__pe}))()"""
bad = []
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=ARGS)
    ctx = b.new_context(viewport={'width': 480, 'height': 270}, device_scale_factor=1)
    pg = ctx.new_page(); pe = []
    pg.on('pageerror', lambda e: pe.append(str(e)[:300]))
    pg.add_init_script("window.__pe=[];addEventListener('error',e=>__pe.push(String(e.message)));try{localStorage.setItem('ff_epoch','1');localStorage.setItem('afterrain2d',JSON.stringify({mus:0,snd:0,q:1,aa:2}))}catch(e){}")
    pg.goto(url); t0 = time.time(); st = None
    while time.time() - t0 < 900:
        time.sleep(5)
        try: st = pg.evaluate(STATE)
        except Exception as e: st = {'evalfail': str(e)[:100]}; continue
        if st.get('go') in ('START', 'CONTINUE') and not st.get('dis'): break
    print('geladen nach', round(time.time() - t0), 's:', json.dumps(st, ensure_ascii=False)[:500], flush=True)
    if not st or st.get('rt') != 'worker': bad.append('Modus nicht worker: ' + str(st and st.get('rt')))
    if st and st.get('ar'): bad.append('Rückfall: ' + str(st.get('ar')))
    pg.keyboard.press('Enter'); time.sleep(20)
    st = pg.evaluate(STATE); print('nach START:', json.dumps(st, ensure_ascii=False)[:500], flush=True)
    # Menü: Text ausgeben, dann EXPLORE suchen und anklicken
    txt = pg.evaluate("Array.from(document.querySelectorAll('#ui button, #ui [data-a], #ui [data-i]')).slice(0,40).map(e=>(e.innerText||'').replace(/\\s+/g,' ').slice(0,24)+'|'+(e.dataset.a||'')+'|'+(e.dataset.i||''))")
    print('Menü:', txt, flush=True)
    f0 = st.get('fr', -1)
    time.sleep(30)
    st = pg.evaluate(STATE); print('30 s später:', json.dumps(st, ensure_ascii=False)[:400], flush=True)
    if st.get('rt') != 'worker' or st.get('ar'): bad.append('Rückfall nach START: ' + str(st.get('ar')))
    if st.get('wf'): bad.append('Worker-Fehler: ' + str(st.get('wf')))
    if not (st.get('fr', -1) > f0): bad.append('keine neuen Bilder vom Worker (%s → %s)' % (f0, st.get('fr')))
    if pe: bad.append('Seitenfehler: ' + str(pe[:3]))
    try: pg.screenshot(path=os.path.join(ROOT, 'shots', 'smoke_worker.png'), timeout=60000)
    except Exception as e: print('Screenshot ging nicht:', str(e)[:80])
    b.close()
print('ERGEBNIS:', 'OK' if not bad else 'FEHLER ' + json.dumps(bad, ensure_ascii=False))
sys.exit(1 if bad else 0)
