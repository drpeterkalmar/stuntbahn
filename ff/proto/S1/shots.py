#!/usr/bin/env python3
"""Probe S1: mehrere Fotos aus EINEM Seitenaufbau (Welt wird nur einmal geladen; schont den Laptop).

Nutzt Server/Init/Renderer-Abfrage aus ff/tools/shot_gpu.py. Ablauf: Seite mit der ersten Ansicht öffnen, warten bis
window.__s1.frames > N (Welt vollständig + N Bilder für TAA), Foto; dann __s1.setView(<nächste>) und wieder warten …
Je Foto ein JSON-Bericht (Renderer, Konsole, Seitenfehler, __s1) unter demselben Namen.

Aufruf (rog, im Repo-Wurzelverzeichnis):
  python ff/proto/S1/shots.py --views start,kurve,stunt,oben [--query "look=1"] [--frames 150] [--prefix ff/shots/s1_]
"""
import argparse, base64, json, os, sys, time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools'))
from shot_gpu import INIT, RENDERER, serve  # noqa: E402


def stats(path):
    """Mittelwert/Streuung der Helligkeit (leeres Bild erkennen); ohne PIL nur leer."""
    try:
        from PIL import Image, ImageStat
        st = ImageStat.Stat(Image.open(path).convert('L'))
        return {'mean': round(st.mean[0], 1), 'std': round(st.stddev[0], 1)}
    except Exception:
        return {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='ff/proto/S1/out')
    ap.add_argument('--page', default='index.html')
    ap.add_argument('--views', default='start,kurve,stunt,oben')
    ap.add_argument('--query', default='')
    ap.add_argument('--frames', type=int, default=150)
    ap.add_argument('--prefix', default='ff/shots/s1_')
    ap.add_argument('--suffix', default='')
    ap.add_argument('--size', default='1280x720')
    ap.add_argument('--timeout', type=int, default=240)
    ap.add_argument('--swiftshader', action='store_true')
    ap.add_argument('--dom', action='store_true', help='Foto per Page.screenshot (mit DOM-Zeile) statt aus dem WebGL-Zeichenpuffer')
    ap.add_argument('--profil', default=os.path.join(os.environ.get('TEMP') or os.environ.get('TMPDIR') or '.', 's1_chrome_profil'),
                    help='Chrome-Profil (bleibt erhalten: Shader-Cache der GPU spart beim nächsten Lauf Übersetzungszeit); leer = frisch')
    a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    w, h = (int(v) for v in a.size.lower().split('x'))
    views = [v for v in a.views.split(',') if v]
    os.makedirs(os.path.dirname(os.path.abspath(a.prefix + 'x')) or '.', exist_ok=True)
    srv = serve(os.path.abspath(a.root))
    q = 'view=' + views[0] + ('&' + a.query if a.query else '')
    url = 'http://127.0.0.1:%d/%s?%s' % (srv.server_address[1], a.page, q)
    if a.swiftshader:
        args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    elif sys.platform.startswith('win'):
        args = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu']
    else:
        args = ['--ignore-gpu-blocklist', '--enable-gpu']
    rep = {'url': url, 'size': [w, h], 'console': [], 'pageerror': [], 'fotos': []}
    t0 = time.time()
    with sync_playwright() as p:
        if a.profil:
            cx = p.chromium.launch_persistent_context(a.profil, headless=True, args=args, viewport={'width': w, 'height': h})
            br = None
        else:
            br = p.chromium.launch(headless=True, args=args)
            cx = br.new_context(viewport={'width': w, 'height': h})
        cx.add_init_script(INIT)
        pg = cx.new_page()
        pg.on('console', lambda m: rep['console'].append('%s: %s' % (m.type, m.text[:300])) if m.type in ('error', 'warning') and len(rep['console']) < 40 else None)
        pg.on('pageerror', lambda e: rep['pageerror'].append(str(e)[:600]) if len(rep['pageerror']) < 20 else None)
        pg.on('crash', lambda *_: (rep['pageerror'].append('SEITE ABGESTÜRZT (crash)'), print('Seite abgestürzt', flush=True)))
        pg.goto(url, wait_until='domcontentloaded', timeout=60000)
        rep['renderer'] = pg.evaluate(RENDERER)
        for i, v in enumerate(views):
            f = '%s%s%s.png' % (a.prefix, v, a.suffix)
            if i:
                time.sleep(3)  # GPU kurz ruhen lassen (die Seite zeichnet nach `hold` Bildern ohnehin nicht mehr)
            t1 = time.time()
            if i:
                ok = pg.evaluate('(v)=>window.__s1&&__s1.setView(v)', v)
                if not ok:
                    rep['fotos'].append({'view': v, 'fehler': 'unbekannte Ansicht'})
                    continue
            cond = 'window.__s1 && (__s1.err || (__s1.view==%s && (__s1.held || __s1.frames>%d)))' % (json.dumps(v), a.frames)
            try:
                pg.wait_for_function(cond, timeout=a.timeout * 1000, polling=500)
                wait = 'ok'
            except Exception as e:
                wait = 'TIMEOUT ' + str(e)[:160]
            try:
                s1 = pg.evaluate('(()=>{try{var s=Object.assign({},window.__s1);delete s.setView;delete s.grab;delete s.png;delete s.arr;delete s.tick;return s}catch(x){return String(x)}})()')
            except Exception as e:
                s1 = 'evaluate-Fehler ' + str(e)[:300]
            if isinstance(s1, dict):
                kurz = {k: s1.get(k) for k in ('phase', 'frames', 'held', 'gpu', 'lost', 'err', 'ms', 'weltMs', 'last')}
            else:
                kurz = s1
            print('%s: %s (%.1f s) %s' % (v, wait, time.time() - t1, json.dumps(kurz, ensure_ascii=False)[:600]), flush=True)
            info = {}
            try:
                if a.dom:
                    pg.screenshot(path=f, timeout=60000)
                else:
                    # Foto aus dem WebGL-Zeichenpuffer (toDataURL im selben Takt wie das Zeichnen, s1.js grab()):
                    # Page.captureScreenshot verlor auf dem rog danach den WebGL-Kontext
                    pg.evaluate('__s1.grab()')
                    pg.wait_for_function('window.__s1 && (__s1.png || __s1.err)', timeout=30000, polling=200)
                    data = pg.evaluate('__s1.png')
                    raw = base64.b64decode(data.split(',', 1)[1])
                    open(f, 'wb').write(raw)
                    info['bytes'] = len(raw)
                info.update(stats(f))
            except Exception as e:
                rep['fotos'].append({'view': v, 'datei': None, 'wait': wait, 'fehler': 'foto ' + str(e)[:300], 's1': s1})
                print('  Foto-Fehler: ' + str(e)[:300], flush=True)
                break
            rep['fotos'].append({'view': v, 'datei': f, 'wait': wait, 't': round(time.time() - t1, 1), 'bild': info, 's1': s1})
            print('  Foto %s %s' % (f, json.dumps(info)), flush=True)
            if isinstance(s1, dict) and (s1.get('err') or s1.get('lost')):
                print('  Abbruch: Fehler oder Kontextverlust', flush=True)
                break
            if info.get('std') is not None and info['std'] < 8:
                print('  Abbruch: Bild fast einfarbig (leer?)', flush=True)
                break
        try:
            rep['errs'] = pg.evaluate('window.__errs||[]')
        except Exception as e:
            rep['errs'] = 'evaluate-Fehler ' + str(e)[:200]
        (br or cx).close()
    srv.shutdown()
    rep['t'] = round(time.time() - t0, 1)
    out = '%sbericht%s.json' % (a.prefix, a.suffix)
    json.dump(rep, open(out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(json.dumps({k: rep[k] for k in ('renderer', 'pageerror', 'console', 'errs', 't')}, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
