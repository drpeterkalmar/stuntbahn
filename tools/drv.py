#!/usr/bin/env python3
"""Persistenter Headless-Treiber (SwiftShader) fuer Fast&Fable / Stuntbahn-FF.
Start:  drv.py <root-dir> [port=8700] [w=640] [h=360]
Kommandos per TCP (eine JSON-Zeile rein, eine JSON-Zeile raus), siehe c.py.
"""
import sys, os, json, time, threading, socket, base64, http.server, socketserver, functools, traceback
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.getcwd()
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8700
W = int(sys.argv[3]) if len(sys.argv) > 3 else 640
H = int(sys.argv[4]) if len(sys.argv) > 4 else 360

class Hd(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
class Srv(socketserver.ThreadingMixIn, http.server.HTTPServer):
    request_queue_size = 128; daemon_threads = True; allow_reuse_address = True

httpd = Srv(('127.0.0.1', PORT), functools.partial(Hd, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()

INIT = r"""
try{ sessionStorage.setItem('ar2rt','headless-test'); localStorage.setItem('ff_epoch','1');
  if(!localStorage.getItem('afterrain2d')) localStorage.setItem('afterrain2d', JSON.stringify({mus:0,snd:0})); }catch(e){}
if(!/[?&]audio=1/.test(location.search)){ window.AudioContext=undefined; window.webkitAudioContext=undefined; window.OfflineAudioContext=undefined; }
window.__errs=[]; window.addEventListener('error',e=>{window.__errs.push(String(e.message)+' @'+e.lineno+':'+e.colno)});
window.addEventListener('unhandledrejection',e=>{window.__errs.push('rej '+String(e.reason))});
(function(){ const g=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(t,a){ if(t==='webgl2'||t==='webgl'){ a=Object.assign({},a||{},{preserveDrawingBuffer:true}); }
    return g.call(this,t,a); }; })();
window.__raf=0; (function f(){window.__raf++;requestAnimationFrame(f)})();
"""
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl',
        '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-dev-shm-usage',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows']

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=ARGS)
        ctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1)
        pg = ctx.new_page(); logs = []
        pg.on('pageerror', lambda e: logs.append('PE ' + str(e)[:400]))
        pg.on('console', lambda m: logs.append('C ' + m.type + ' ' + m.text[:300]) if m.type in ('error', 'warning') else None)
        pg.add_init_script(INIT)
        page = sys.argv[5] if len(sys.argv) > 5 else 'index.html'
        pg.goto(f'http://127.0.0.1:{PORT}/{page}')
        ss = socket.socket(); ss.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        ss.bind(('127.0.0.1', PORT + 1)); ss.listen(4)
        print('ready', PORT, flush=True)
        while True:
            c, _ = ss.accept(); f = c.makefile('rwb')
            try:
                line = f.readline()
                if not line: c.close(); continue
                cmd = json.loads(line); op = cmd.get('op'); out = {'ok': True}
                try:
                    if op == 'eval':
                        out['r'] = pg.evaluate(cmd['js'])
                    elif op == 'shot':
                        q = cmd.get('q', 0.85); sel = cmd.get('sel', 'c')
                        d = pg.evaluate("(a)=>{const c=document.getElementById(a[0]);return c?c.toDataURL('image/jpeg',a[1]):''}", [sel, q])
                        if d:
                            open(cmd['path'], 'wb').write(base64.b64decode(d.split(',', 1)[1])); out['r'] = len(d)
                        else: out['ok'] = False
                    elif op == 'pshot':
                        pg.screenshot(path=cmd['path'], timeout=cmd.get('t', 60000))
                    elif op == 'key':
                        (pg.keyboard.down if cmd.get('down', True) else pg.keyboard.up)(cmd['k'])
                    elif op == 'press':
                        pg.keyboard.press(cmd['k'])
                    elif op == 'click':
                        pg.mouse.click(cmd['x'], cmd['y'])
                    elif op == 'goto':
                        logs.clear(); pg.goto(f"http://127.0.0.1:{PORT}/{cmd.get('page','index.html')}")
                    elif op == 'logs':
                        out['r'] = logs[-cmd.get('n', 30):]
                    elif op == 'quit':
                        f.write((json.dumps(out) + '\n').encode()); f.flush(); c.close(); break
                    else:
                        out = {'ok': False, 'e': 'unknown op'}
                except Exception as e:
                    out = {'ok': False, 'e': str(e)[:600]}
                f.write((json.dumps(out) + '\n').encode()); f.flush()
            finally:
                try: c.close()
                except Exception: pass
        b.close()

main()
