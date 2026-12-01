#!/usr/bin/env python3
"""Umstieg installierter Apps im echten Browser: Service-Worker der alten Stuntbahn (Tag v0.22.0, eigene Engine) → neue Stuntbahn.
   sw_upgrade.py            – braucht Playwright und den Tag v0.22.0 im Repo; vorher `node build.mjs`
   Der Testserver liefert wie GitHub Pages unter /stuntbahn/ mit `Cache-Control: max-age=600` aus.
   A  alte Fassung laden, ihren Service-Worker registrieren, Seite kommt aus dem alten Cache
   B  Server liefert die neue Fassung → nach einem Neuladen steht ohne Zutun die neue Stuntbahn da, der alte Cache ist weg,
      die Seite lädt danach nicht weiter neu (keine Schleife)
   C  Server tot → Neuladen zeigt die neue Stuntbahn aus dem Cache; Server träge (15 s) → nach rund 5 s aus dem Cache
   D  nächste Fassung (anderer Inhalt, anderer Hash) → schon das erste Neuladen zeigt sie, kein erzwungenes Neuladen
   E  frisches Profil → die Seite registriert den Service-Worker selbst, danach offline spielbar"""
import sys, os, time, threading, http.server, socketserver, subprocess, tempfile, shutil, hashlib, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAG = 'v0.22.0'
tmp = tempfile.mkdtemp(prefix='swup_')
alt, neu, neu2 = (os.path.join(tmp, n) for n in ('alt', 'neu', 'neu2'))
os.makedirs(alt)
subprocess.run('git -C "%s" archive %s | tar -x -C "%s"' % (ROOT, TAG, alt), shell=True, check=True)
for d in (neu, neu2):
    os.makedirs(d)
    for f in ('index.html', 'sw.js', 'manifest.webmanifest'):
        shutil.copy(os.path.join(ROOT, f), d)
    shutil.copytree(os.path.join(ROOT, 'icons'), os.path.join(d, 'icons'))
# neu2 = "nächste Fassung": anderer Inhalt (build-Marke ii2), Service-Worker mit dem dazu passenden Hash
h = open(os.path.join(neu2, 'index.html'), encoding='utf-8').read()
assert h.count('<meta name="build" content="ii1">') == 1
open(os.path.join(neu2, 'index.html'), 'w', encoding='utf-8').write(h.replace('<meta name="build" content="ii1">', '<meta name="build" content="ii2">'))
hash2 = hashlib.sha256(open(os.path.join(neu2, 'index.html'), 'rb').read()).hexdigest()[:10]
s = open(os.path.join(neu2, 'sw.js'), encoding='utf-8').read()
hash1 = re.search(r"const VERSION = '([0-9a-f]{10})'", s).group(1)
assert hash1 == hashlib.sha256(open(os.path.join(ROOT, 'index.html'), 'rb').read()).hexdigest()[:10], 'sw.js passt nicht zur index.html – erst node build.mjs'
open(os.path.join(neu2, 'sw.js'), 'w', encoding='utf-8').write(s.replace(hash1, hash2))
now = time.time()
for d, age in ((alt, 300), (neu, 200), (neu2, 100)):  # klar getrennte Änderungszeiten, sonst antwortet der Testserver fälschlich 304
    for b, _, fs in os.walk(d):
        for f in fs:
            os.utime(os.path.join(b, f), (now - age, now - age))

st = {'dir': alt, 'tot': False, 'traege': 0, 'n': 0, 'log': None}


class Hd(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def translate_path(self, path):
        path = path.split('?', 1)[0].split('#', 1)[0]
        if not path.startswith('/stuntbahn/'):
            return os.path.join(tmp, '__nichts__')
        rel = path[len('/stuntbahn/'):] or 'index.html'
        return os.path.join(st['dir'], *[x for x in rel.split('/') if x not in ('', '.', '..')])

    def do_GET(self):
        st['n'] += 1
        if st['log'] is not None:
            st['log'].append((time.time(), self.path.split('?')[0].replace('/stuntbahn/', '') or 'index.html'))
        if st['tot']:
            try:
                self.connection.close()
            except Exception:
                pass
            return
        if st['traege'] and self.path.split('?')[0] in ('/stuntbahn/', '/stuntbahn/index.html'):
            time.sleep(st['traege'])
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def end_headers(self):
        self.send_header('Cache-Control', 'max-age=600')
        super().end_headers()


class Srv(socketserver.ThreadingMixIn, http.server.HTTPServer):
    request_queue_size = 256
    daemon_threads = True
    allow_reuse_address = True


port = 8760 + (os.getpid() % 30)
srv = Srv(('127.0.0.1', port), Hd)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://localhost:%d/stuntbahn/' % port
fails = []


def ok(cond, text):
    print(('  ok   ' if cond else '  FEHLER ') + text, flush=True)
    if not cond:
        fails.append(text)


def ev(page, js, default=None):
    """evaluate, das ein Neuladen mitten im Aufruf übersteht"""
    for _ in range(40):
        try:
            return page.evaluate(js)
        except Exception as e:
            if 'context' in str(e).lower() or 'navigat' in str(e).lower() or 'closed' in str(e).lower():
                time.sleep(0.25)
                continue
            raise
    return default


INFO = """async () => {
  const ks = (await caches.keys()).filter(k => k.startsWith('stuntbahn-'));
  const c = navigator.serviceWorker.controller;
  const m = document.querySelector('meta[name=build]');
  return { neu: !!document.documentElement.getAttribute('data-b'), build: m ? m.content : null, alt: !!document.querySelector('script[src="src/main.js"]'),
           caches: ks, ctl: c ? c.scriptURL : null, title: document.title };
}"""


def warte(page, pred, sek, was):
    t0 = time.time()
    i = None
    while time.time() - t0 < sek:
        i = ev(page, INFO)
        if i and pred(i):
            return i, time.time() - t0
        time.sleep(0.5)
    print('  (Zeit abgelaufen bei: %s; letzter Stand %s)' % (was, i))
    return i, time.time() - t0


def laden(page, sek=60):
    try:
        page.reload(wait_until='domcontentloaded', timeout=sek * 1000)
    except Exception as e:
        print('  (reload:', str(e).split('\n')[0][:120], ')')


with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    try:
        ctx = br.new_context(viewport={'width': 480, 'height': 270})
        page = ctx.new_page()
        nav = []
        page.on('framenavigated', lambda f: nav.append(time.time()) if f == page.main_frame else None)

        print('A  alte Fassung', TAG)
        page.goto(BASE, wait_until='domcontentloaded', timeout=90000)
        page.evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => 1)")
        i, _ = warte(page, lambda i: len(i['caches']) == 1, 120, 'alter Cache')
        alt_cache = (i['caches'] or ['?'])[0]
        n_alt = ev(page, "caches.open(%r).then(c => c.keys()).then(k => k.length)" % alt_cache)
        laden(page)
        i, _ = warte(page, lambda i: i['ctl'] and i['alt'], 60, 'alte Seite unter altem Service-Worker')
        ok(bool(i and i['alt'] and not i['neu'] and i['ctl']), 'alte Stuntbahn läuft unter ihrem Service-Worker (Cache %s, %s Dateien)' % (alt_cache, n_alt))

        print('B  Server liefert die neue Fassung, einmal neu laden')
        st['dir'] = neu
        n0 = len(nav)
        st['log'] = []
        t_b = time.time()
        laden(page)
        i, dt = warte(page, lambda i: i['neu'] and i['caches'] == ['stuntbahn-' + hash1], 90, 'neue Seite, alter Cache weg')
        ok(bool(i and i['neu'] and not i['alt']), 'neue Stuntbahn steht ohne Zutun da (nach %.1f s, build %s)' % (dt, i and i['build']))
        erst = {}
        for t, pfad in st['log']:
            erst.setdefault(pfad, t - t_b)
        st['log'] = None
        print('       Ablauf ab dem Neuladen: alte Seite nach %.1f s; Browser fragt sw.js nach %s s, neue index.html nach %s s; Wechsel auf die neue Seite nach %s s; Anfragen an alte Dateien: %d'
              % (nav[n0] - t_b if len(nav) > n0 else -1, '%.1f' % erst['sw.js'] if 'sw.js' in erst else '–', '%.1f' % erst['index.html'] if 'index.html' in erst else '–',
                 '%.1f' % (nav[n0 + 1] - t_b) if len(nav) > n0 + 1 else '–',
                 sum(1 for k in erst if k.startswith(('src/', 'assets/', 'lib/', 'vendor/')))), flush=True)
        ok(bool(i and i['caches'] == ['stuntbahn-' + hash1]), 'nur noch der neue Cache: %s' % (i and i['caches']))
        n1 = len(nav)
        time.sleep(10)
        ok(len(nav) == n1, 'danach kein weiteres Neuladen in 10 s (Navigationen beim Umstieg: %d)' % (n1 - n0))
        lauf = ev(page, "({ canvas: !!document.querySelector('canvas') })")
        ok(bool(lauf and lauf['canvas']), 'das Spiel hat sein Canvas aufgebaut')

        print('C  ohne Netz und mit trägem Netz')
        st['tot'] = True
        laden(page)
        i, dt = warte(page, lambda i: i['neu'], 30, 'offline')
        ok(bool(i and i['neu']), 'Server tot: neue Stuntbahn kommt aus dem Cache (%.1f s)' % dt)
        st['tot'] = False
        st['traege'] = 15
        t0 = time.time()
        laden(page)
        i, _ = warte(page, lambda i: i['neu'], 30, 'träge')
        dt = time.time() - t0
        ok(bool(i and i['neu']) and dt < 11, 'Server antwortet erst nach 15 s: Seite steht nach %.1f s aus dem Cache' % dt)
        st['traege'] = 0
        time.sleep(max(0, 17 - dt))  # die träge Antwort noch ankommen lassen

        print('D  nächste Fassung')
        st['dir'] = neu2
        n0 = len(nav)
        laden(page)
        i, dt = warte(page, lambda i: i['neu'], 30, 'nächste Fassung')
        ok(bool(i and i['build'] == 'ii2'), 'schon das erste Neuladen zeigt die nächste Fassung (build %s)' % (i and i['build']))
        time.sleep(12)
        ok(len(nav) - n0 == 1, 'kein erzwungenes Neuladen bei der nächsten Fassung (Navigationen: %d)' % (len(nav) - n0))
        laden(page)
        i, _ = warte(page, lambda i: i['neu'] and i['caches'] == ['stuntbahn-' + hash2], 30, 'Cache der nächsten Fassung')
        ok(bool(i and i['caches'] == ['stuntbahn-' + hash2]), 'Cache gewechselt: %s' % (i and i['caches']))
        ctx.close()

        print('E  frisches Profil')
        ctx = br.new_context(viewport={'width': 480, 'height': 270})
        page = ctx.new_page()
        page.goto(BASE, wait_until='load', timeout=90000)
        i, dt = warte(page, lambda i: i['caches'] == ['stuntbahn-' + hash2], 60, 'Erstinstallation')
        n_neu = ev(page, "caches.open(%r).then(c => c.keys()).then(k => k.map(r => new URL(r.url).pathname.replace('/stuntbahn/', '')))" % ('stuntbahn-' + hash2))
        ok(bool(i and i['caches'] == ['stuntbahn-' + hash2]), 'die Seite registriert den Service-Worker selbst (%.1f s); im Cache: %s' % (dt, n_neu))
        st['tot'] = True
        laden(page)
        i, dt = warte(page, lambda i: i['neu'], 30, 'offline nach Erstinstallation')
        ok(bool(i and i['neu']), 'danach ohne Netz spielbar (%.1f s)' % dt)
        ico = ev(page, "fetch('icons/icon-192.png').then(r => r.ok && r.headers.get('content-type'))")
        ok(ico == 'image/png', 'Icon kommt offline aus dem Cache (%s)' % ico)
        ctx.close()
    finally:
        br.close()
        srv.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)

print('alles ok' if not fails else '%d FEHLER' % len(fails))
sys.exit(1 if fails else 0)
