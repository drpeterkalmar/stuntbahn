#!/usr/bin/env python3
"""Fotos einer WebGL-Seite auf einem Rechner mit Grafikkarte (rog, Windows) oder ohne (Server, SwiftShader).

Startet einen eigenen HTTP-Server (Thread), öffnet die Seite headless, wartet auf eine JS-Bedingung, schreibt Fotos
und einen JSON-Bericht (Renderer, Konsole, Seitenfehler, Messwerte aus einem JS-Ausdruck).

Aufruf:
  python ff/tools/shot_gpu.py --root ff/proto/B4/out --page probe.html --query "still=5&spin=0" \
      --wait "window.__probe && (__probe.frames>120 || __probe.err)" --probe "JSON.stringify(__probe)" \
      --out ff/shots/b4_demo.png [--size 1280x720] [--shots 3 --gap 400] [--timeout 240] [--canvas "#c"]
"""
import argparse, json, os, sys, threading, time
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

INIT = r"""
(function(){const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,a){
  if(t==='webgl2'||t==='webgl')a=Object.assign({},a||{},{preserveDrawingBuffer:true});return g.call(this,t,a)}})();
window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)+' @'+(e.filename||'').split('/').pop()+':'+e.lineno));
addEventListener('unhandledrejection',e=>__errs.push('rej '+String(e.reason&&e.reason.stack||e.reason)));
"""

RENDERER = r"""(()=>{try{const c=document.createElement('canvas'),g=c.getContext('webgl2');if(!g)return 'kein webgl2';
const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)}catch(x){return 'Fehler '+x}})()"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def serve(root):
    ThreadingHTTPServer.request_queue_size = 128
    srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', required=True)
    ap.add_argument('--page', default='index.html')
    ap.add_argument('--query', default='')
    ap.add_argument('--wait', default='document.readyState==="complete"')
    ap.add_argument('--probe', default='null')
    ap.add_argument('--out', required=True)
    ap.add_argument('--size', default='1280x720')
    ap.add_argument('--dpr', type=float, default=1)
    ap.add_argument('--shots', type=int, default=1)
    ap.add_argument('--gap', type=int, default=500)
    ap.add_argument('--timeout', type=int, default=240)
    ap.add_argument('--canvas', default='')
    ap.add_argument('--swiftshader', action='store_true')
    ap.add_argument('--mobile', action='store_true')
    a = ap.parse_args()

    from playwright.sync_api import sync_playwright
    w, h = (int(v) for v in a.size.lower().split('x'))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)) or '.', exist_ok=True)
    srv = serve(os.path.abspath(a.root))
    url = 'http://127.0.0.1:%d/%s%s' % (srv.server_address[1], a.page, ('?' + a.query) if a.query else '')
    if a.swiftshader:
        args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    elif sys.platform.startswith('win'):
        args = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu']
    elif sys.platform == 'darwin':
        args = ['--use-angle=metal', '--ignore-gpu-blocklist']
    else:
        args = ['--ignore-gpu-blocklist', '--enable-gpu']
    rep = {'url': url, 'size': [w, h], 'console': [], 'pageerror': [], 'shots': []}
    t0 = time.time()
    with sync_playwright() as p:
        br = p.chromium.launch(headless=True, args=args)
        cx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=a.dpr, has_touch=a.mobile, is_mobile=a.mobile)
        cx.add_init_script(INIT)
        pg = cx.new_page()
        pg.on('console', lambda m: rep['console'].append('%s: %s' % (m.type, m.text[:300])) if m.type in ('error', 'warning') and len(rep['console']) < 40 else None)
        pg.on('pageerror', lambda e: rep['pageerror'].append(str(e)[:600]) if len(rep['pageerror']) < 20 else None)
        pg.goto(url, wait_until='domcontentloaded', timeout=60000)
        rep['renderer'] = pg.evaluate(RENDERER)
        try:
            pg.wait_for_function(a.wait, timeout=a.timeout * 1000, polling=500)
            rep['wait'] = 'ok'
        except Exception as e:
            rep['wait'] = 'TIMEOUT ' + str(e)[:200]
        rep['t_wait'] = round(time.time() - t0, 1)
        base, ext = os.path.splitext(a.out)
        for i in range(a.shots):
            f = a.out if a.shots == 1 else '%s_%d%s' % (base, i, ext)
            try:
                if a.canvas:
                    import base64
                    d = pg.evaluate("(s)=>document.querySelector(s).toDataURL('image/png')", a.canvas)
                    open(f, 'wb').write(base64.b64decode(d.split(',', 1)[1]))
                else:
                    pg.screenshot(path=f)
                rep['shots'].append(f)
            except Exception as e:
                rep['shots'].append('FEHLER ' + str(e)[:200])
            if i + 1 < a.shots:
                pg.wait_for_timeout(a.gap)
        try:
            rep['probe'] = pg.evaluate('(()=>{try{return ' + a.probe + '}catch(x){return "probe-Fehler "+x}})()')
        except Exception as e:
            rep['probe'] = 'FEHLER ' + str(e)[:300]
        rep['errs'] = pg.evaluate('window.__errs||[]')
        br.close()
    srv.shutdown()
    rep['t'] = round(time.time() - t0, 1)
    json.dump(rep, open(os.path.splitext(a.out)[0] + '.json', 'w'), indent=1, ensure_ascii=False)
    print(json.dumps(rep, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
