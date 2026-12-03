#!/usr/bin/env python3
"""Probe S2 „fahrbar“: automatische Testfahrt im ff-Modus (Stuntbahn klassik mit F&F-Zeichner) auf einem Rechner mit GPU (rog).

Ablauf (ein Seitenaufbau, schonend):
  1. eigener HTTP-Server auf der Repo-Wurzel; index.html?ff=1&<query> (Standardwerte für ?ff=1 setzt index.html selbst:
     Strecke 4711-2-gp, klassik-Grafik ohne Zeichnen/Messen); Kontext mit Touch, damit die klassik-Touch-Tasten erscheinen.
  2. warten, bis der F&F-Zeichner bereit ist (window.__ff.bereit: Renderer + Welt geladen) und klassik fertig (__app.ready).
  3. Rennen mit klassik-Autopilot starten (__game.start({autopilot: true})).
  4. Fotos zu Rennzeiten (Standard: Start im Countdown, 6 s, 15 s; „10:tv“ = mit klassik-Kamera tv). Je Foto: Spiel anhalten
     (__game.freeze), F&F-Bild aus dem Zeichenpuffer (S2.grab im iframe, toDataURL im selben Takt) als <name>_ff.png, F&F-Zeichnen
     pausieren (GPU ruht), dann Page.screenshot der ganzen Seite (<name>.png: F&F-iframe + klassik-Oberfläche, wie der Spieler sie
     sieht). Mit --zusammen statt dessen nur die Oberfläche (iframe und #c ausgeblendet, Hintergrund durchsichtig, keine
     WebGL-Fläche im Foto) + F&F-Bild per PIL. Danach weiter.
  5. Bericht <prefix>bericht<suffix>.json: Renderer, Ladezeiten, je Foto Messwerte (Rennzeit, km/h, Bahnmeter, Bildzeit,
     GPU-Zeit je F&F-Bild), Konsole/Seitenfehler.
Aufruf (rog, Repo-Wurzel):
  python ff/proto/S2/fahrt.py [--query "ffscale=0.6&ffq=3&fffps=30"] [--zeiten start,6,15] [--prefix ff/shots/s2_] [--suffix _v1]
"""
import argparse, base64, io, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ff', 'tools'))
from shot_gpu import INIT, RENDERER, serve  # noqa: E402

UI_AN = r"""(()=>{const s=document.documentElement.style,b=document.body.style,f=document.getElementById('ffbild'),c=document.getElementById('c');
window.__s2ui={h:s.background,b:b.background,f:f?f.style.visibility:'',c:c?c.style.visibility:''};
s.background='transparent';b.background='transparent';if(f)f.style.visibility='hidden';if(c)c.style.visibility='hidden';return 1})()"""
UI_AUS = r"""(()=>{const o=window.__s2ui||{},s=document.documentElement.style,b=document.body.style,f=document.getElementById('ffbild'),c=document.getElementById('c');
s.background=o.h||'';b.background=o.b||'';if(f)f.style.visibility=o.f||'';if(c)c.style.visibility=o.c||'';return 1})()"""
ZUSTAND = r"""(()=>{const t=document.getElementById('touch');return {ff:window.__ff?{bereit:__ff.bereit,phase:__ff.phase,passt:__ff.passt,err:__ff.err,lost:__ff.lost,frames:__ff.frames,tBereit:__ff.tBereit,ffr:__ff.ffr,weltMs:__ff.weltMs,strecke:__ff.strecke,modell:__ff.modell,plan:__ff.plan,src:__ff.src}:null,
app:window.__app?{ready:__app.ready,frames:__app.frames,build:__app.build}:null,url:location.href,touch:t?getComputedStyle(t).display:null,cam:document.body.dataset.cam,mode:document.body.dataset.mode,
s2:(()=>{try{const s=document.getElementById('ffbild').contentWindow.__s2;return {phase:s.phase,quality:s.quality,gpu:s.gpu,ms:s.ms,cpu:s.cpu,last:s.last,wf:s.wf,chunks:s.chunks,chunksDone:s.chunksDone,data:s.data,ffr:s.ffr,weltMs:s.weltMs}}catch(e){return String(e)}})()}})()"""


def bildwerte(raw):
    try:
        from PIL import Image, ImageStat
        im = Image.open(io.BytesIO(raw)).convert('L')
        st = ImageStat.Stat(im)
        return {'mean': round(st.mean[0], 1), 'std': round(st.stddev[0], 1), 'size': list(im.size)}
    except Exception as e:
        return {'pil': str(e)[:80]}


def zusammen(ff_raw, ui_raw, out):
    """F&F-Bild (interne Auflösung) auf Fenstergröße skalieren, klassik-Oberfläche (RGBA) darüber legen."""
    try:
        from PIL import Image
        ui = Image.open(io.BytesIO(ui_raw)).convert('RGBA')
        ff = Image.open(io.BytesIO(ff_raw)).convert('RGBA')
        if ff.size != ui.size:
            ff = ff.resize(ui.size, getattr(Image, 'Resampling', Image).BILINEAR)
        Image.alpha_composite(ff, ui).convert('RGB').save(out)
        return True
    except Exception as e:
        print('  Zusammensetzen ohne PIL nicht möglich: ' + str(e)[:120], flush=True)
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--query', default='ffscale=0.6&ffq=3&fffps=30')
    ap.add_argument('--zeiten', default='start,6,15', help='start = im Countdown, Zahl = Rennzeit in s, Zahl:kamera = mit klassik-Kamera (tv, far, track …)')
    ap.add_argument('--prefix', default='ff/shots/s2_')
    ap.add_argument('--suffix', default='')
    ap.add_argument('--size', default='1280x720')
    ap.add_argument('--timeout', type=int, default=170, help='Warten auf Bereitschaft (s)')
    ap.add_argument('--notouch', action='store_true')
    ap.add_argument('--zusammen', action='store_true', help='Foto = F&F-Zeichenpuffer + Oberfläche ohne WebGL-Fläche (PIL) statt Page.screenshot der Seite')
    ap.add_argument('--swiftshader', action='store_true')
    ap.add_argument('--profil', default=os.path.join(os.environ.get('TEMP') or os.environ.get('TMPDIR') or '.', 's2_chrome_profil'))
    a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    w, h = (int(v) for v in a.size.lower().split('x'))
    zeiten = [z for z in a.zeiten.split(',') if z]
    os.makedirs(os.path.dirname(os.path.abspath(a.prefix + 'x')) or '.', exist_ok=True)
    srv = serve(ROOT)
    url = 'http://127.0.0.1:%d/index.html?ff=1%s' % (srv.server_address[1], ('&' + a.query) if a.query else '')
    if a.swiftshader:
        args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    elif sys.platform.startswith('win'):
        args = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu']
    else:
        args = ['--ignore-gpu-blocklist', '--enable-gpu']
    rep = {'url': url, 'size': [w, h], 'console': [], 'pageerror': [], 'fotos': [], 'verlauf': []}
    t0 = time.time()
    with sync_playwright() as p:
        cx = p.chromium.launch_persistent_context(a.profil, headless=True, args=args, viewport={'width': w, 'height': h}, has_touch=not a.notouch)
        cx.add_init_script(INIT)
        pg = cx.new_page()
        pg.on('console', lambda m: rep['console'].append('%s: %s' % (m.type, m.text[:300])) if m.type in ('error', 'warning') and len(rep['console']) < 40 else None)
        pg.on('pageerror', lambda e: rep['pageerror'].append(str(e)[:600]) if len(rep['pageerror']) < 20 else None)
        pg.on('crash', lambda *_: (rep['pageerror'].append('SEITE ABGESTÜRZT (crash)'), print('Seite abgestürzt', flush=True)))
        pg.goto(url, wait_until='domcontentloaded', timeout=60000)
        rep['renderer'] = pg.evaluate(RENDERER)
        print('Renderer: %s' % rep['renderer'], flush=True)
        try:
            pg.wait_for_function('window.__ff && (__ff.err || __ff.lost || (__ff.bereit && window.__app && __app.ready))', timeout=a.timeout * 1000, polling=1000)
            rep['bereit'] = 'ok'
        except Exception as e:
            rep['bereit'] = 'TIMEOUT ' + str(e)[:160]
        rep['t_bereit'] = round(time.time() - t0, 1)
        rep['zustand_bereit'] = pg.evaluate(ZUSTAND)
        print('bereit: %s nach %.1f s %s' % (rep['bereit'], rep['t_bereit'], json.dumps(rep['zustand_bereit'], ensure_ascii=False)[:700]), flush=True)
        z = rep['zustand_bereit'] or {}
        ok = rep['bereit'] == 'ok' and z.get('ff') and z['ff'].get('bereit') and not z['ff'].get('err') and not z['ff'].get('lost')
        if ok:
            pg.evaluate('__game.start({autopilot: true})')
            rep['t_start'] = round(time.time() - t0, 1)
            f0 = pg.evaluate('__ff.frames')
            for i, zt0 in enumerate(zeiten):
                zt, _, kam = zt0.partition(':')   # „10:tv“ = Foto bei 10 s mit klassik-Kamera tv (vorher umschalten, danach zurück)
                name = ('start' if zt == 'start' else '%02ds' % int(float(zt))) + ('_' + kam if kam else '')
                if kam and zt != 'start':
                    try:
                        pg.wait_for_function("window.__ff && (__ff.err || __ff.lost || (__game.race && __game.race.time >= %s))" % (float(zt) - 0.9), timeout=45000, polling=100)
                    except Exception:
                        pass
                    pg.evaluate('(m) => __game.cam(m)', kam)
                if zt == 'start':
                    cond = "window.__ff && (__ff.err || __ff.lost || (__game.race && __game.race.state==='countdown' && __game.race.countdown<=1.6 && __ff.frames>%d))" % (f0 + 12)
                else:
                    cond = "window.__ff && (__ff.err || __ff.lost || (__game.race && (__game.race.time>=%s || __game.race.state==='finished')))" % float(zt)
                t1 = time.time()
                try:
                    pg.wait_for_function(cond, timeout=45000, polling=100)
                    wait = 'ok'
                except Exception as e:
                    wait = 'TIMEOUT ' + str(e)[:120]
                foto = {'name': name, 'soll': zt, 'wait': wait, 't_warte': round(time.time() - t1, 1)}
                try:
                    pg.evaluate('__game.freeze(true); __ff.grab()')
                    pg.wait_for_function('window.__ff && (__ff.png() || __ff.err || __ff.lost)', timeout=15000, polling=50)
                    foto['mess'] = pg.evaluate('__ff.mess()')
                    data = pg.evaluate('__ff.png()')
                    ff_raw = base64.b64decode(data.split(',', 1)[1])
                    pg.evaluate('__ff.pause = true')   # F&F zeichnet nicht mehr: GPU ruht, das letzte Bild bleibt stehen
                    f_ff, f_all = '%s%s%s_ff.png' % (a.prefix, name, a.suffix), '%s%s%s.png' % (a.prefix, name, a.suffix)
                    open(f_ff, 'wb').write(ff_raw)
                    foto['ff'] = {'datei': f_ff, 'bytes': len(ff_raw), **bildwerte(ff_raw)}
                    if a.zusammen:
                        # nur die klassik-Oberfläche (iframe und #c ausgeblendet, Hintergrund durchsichtig) + F&F-Bild per PIL
                        pg.evaluate(UI_AN)
                        pg.wait_for_timeout(150)
                        ui_raw = pg.screenshot(omit_background=True, timeout=30000)
                        pg.evaluate(UI_AUS)
                        f_ui = '%s%s%s_ui.png' % (a.prefix, name, a.suffix)
                        open(f_ui, 'wb').write(ui_raw)
                        foto['ui'] = {'datei': f_ui, 'bytes': len(ui_raw)}
                        if zusammen(ff_raw, ui_raw, f_all):
                            foto['datei'] = f_all
                            foto['art'] = 'zusammengesetzt (F&F-Zeichenpuffer + Oberfläche)'
                    else:
                        # ganze Seite, wie der Spieler sie sieht (Browser setzt iframe und Oberfläche zusammen); Spiel steht,
                        # F&F angehalten (Fahrt v1/v2: 7 Fotos ohne Kontextverlust)
                        pg.wait_for_timeout(120)
                        raw = pg.screenshot(timeout=30000)
                        open(f_all, 'wb').write(raw)
                        foto['datei'] = f_all
                        foto['art'] = 'Seite (Page.screenshot, Spiel angehalten, F&F pausiert)'
                        foto['seite'] = bildwerte(raw)
                    pg.evaluate('__ff.pause = false; __game.freeze(false)')
                except Exception as e:
                    foto['fehler'] = str(e)[:300]
                    try:
                        pg.evaluate(UI_AUS)
                        pg.evaluate('__ff.pause = false; __game.freeze(false)')
                    except Exception:
                        pass
                if kam:
                    foto['kamera'] = kam
                    pg.evaluate("__game.cam('chase')")
                rep['fotos'].append(foto)
                m = foto.get('mess') or {}
                print('%s: %s %s' % (name, wait, json.dumps({k: m.get(k) for k in ('zustand', 'rennzeit', 'countdown', 'kmh', 'bahnmeter', 'fortschritt', 'boden', 'ff')}, ensure_ascii=False)), flush=True)
                if foto.get('fehler') or (m.get('ff') or {}).get('lost') or (m.get('ff') or {}).get('err'):
                    print('  Abbruch: %s' % (foto.get('fehler') or m.get('ff')), flush=True)
                    break
            rep['zustand_ende'] = pg.evaluate(ZUSTAND)
            rep['mess_ende'] = pg.evaluate('__ff.mess()')
        try:
            rep['errors'] = pg.evaluate('window.__errors||[]')
            rep['errs'] = pg.evaluate('window.__errs||[]')
            rep['errs_ff'] = pg.evaluate("(()=>{try{return document.getElementById('ffbild').contentWindow.__errs||[]}catch(e){return String(e)}})()")
        except Exception as e:
            rep['errs'] = 'evaluate-Fehler ' + str(e)[:200]
        cx.close()
    srv.shutdown()
    rep['t'] = round(time.time() - t0, 1)
    out = '%sbericht%s.json' % (a.prefix, a.suffix)
    json.dump(rep, open(out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(json.dumps({k: rep.get(k) for k in ('renderer', 'bereit', 't_bereit', 'pageerror', 'console', 'errors', 'errs', 'errs_ff', 't')}, indent=1, ensure_ascii=False)[:3000])


if __name__ == '__main__':
    main()
