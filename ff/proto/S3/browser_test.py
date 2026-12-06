#!/usr/bin/env python3
"""Etappe S3 – Browser-Proben am Server (ohne Grafikkarte: SwiftShader), mit dem echten F&F-Zeichner, kleinste Einstellung
(ffscale=0.3, ffq=0, fftrees=0.2, fffps=1 = höchstens ein F&F-Bild je Sekunde):
  F  (a) drei Strecken – Gelände 4711-2-gp, 3D 4711-1-3dp, Sammlung sam-108 – werden von F&F gezeichnet: Welt bereit, je 10 s
         Autopilot, Foto (Zeichenpuffer + ganze Seite), Räder am Boden, keine Seitenfehler;
     (b) Tausch-Beleg: Besuche A B C A B C A (sechs Wechsel); nach jedem: WebGL-Puffer/-Texturen/-VAOs (Zähler um create*/delete*
         im iframe), JS-Speicher nach gc(), Zeiten (Umrechnung, Laden), lange Aufgaben (> 50 ms) je Abschnitt; Bild der Strecke A
         mit fester Kamera (Startkamera der Welt) nach dem ersten Laden und nach A → B → C → A bzw. … → A verglichen.
  R  Rückfall mit dem Test-Hebel fffehler=umrechnung: klassik zeichnet, Hinweis, Rennstart ohne Warten.
  S  schnelle Wechsel: nach der ersten Welt fünf Strecken unmittelbar nacheinander laden (ohne auf F&F zu warten); nur die
     letzte wird fertig umgerechnet und geladen, überholte Aufträge verfallen, die Welt im Zeichner ist die der letzten Strecke.
Nur über den Starter (Sperre, Speicher-Käfig, Zeitlimit):
  ~/.hermes/profiles/fable/rogwait/browser_lauf.sh 1700 ~/.hermes/hermes-agent/venv/bin/python ff/proto/S3/browser_test.py --teile F
Ergebnis: ff/proto/S3/out/browser_<teile>.json, Fotos ff/shots/s3_*.png (beides nicht eingecheckt).
"""
import argparse, base64, io, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ff', 'tools'))
from shot_gpu import serve  # noqa: E402  (ThreadingHTTPServer an 127.0.0.1, Faden endet mit dem Prozess)

ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc']
SHOTS = os.path.join(ROOT, 'ff', 'shots')
OK, ERR = [], []
INIT = r"""
window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)+' @'+(e.filename||'').split('/').pop()+':'+e.lineno));
addEventListener('unhandledrejection',e=>__errs.push('rej '+String(e.reason&&e.reason.stack||e.reason)));
(function(){const Z=(window.__glz={buf:0,tex:0,vao:0,fb:0,rb:0});const P=window.WebGL2RenderingContext&&WebGL2RenderingContext.prototype;if(!P)return;
 const mk=(n,k)=>{const f=P[n];P[n]=function(){const r=f.apply(this,arguments);if(r)Z[k]++;return r}};
 const rm=(n,k)=>{const f=P[n];P[n]=function(x){if(x&&!x.__weg){Z[k]--;try{x.__weg=1}catch(e){}}return f.apply(this,arguments)}};
 mk('createBuffer','buf');rm('deleteBuffer','buf');mk('createTexture','tex');rm('deleteTexture','tex');mk('createVertexArray','vao');rm('deleteVertexArray','vao');
 mk('createFramebuffer','fb');rm('deleteFramebuffer','fb');mk('createRenderbuffer','rb');rm('deleteRenderbuffer','rb');})();
window.__lt=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())__lt.push([Math.round(performance.timeOrigin+e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})}catch(e){}
"""
IFR = "document.getElementById('ffbild').contentWindow"


def pruef(name, cond, wert=None):
    (OK if cond else ERR).append('%s: %s' % (name, json.dumps(wert, ensure_ascii=False)[:400]))
    print(('ok   ' if cond else 'FEHL ') + name + ' ' + json.dumps(wert, ensure_ascii=False)[:400], flush=True)
    return cond


def png_aus(data_url, datei):
    b = base64.b64decode(data_url.split(',', 1)[1])
    with open(datei, 'wb') as f:
        f.write(b)
    return b


def bildvergleich(a, b):
    from PIL import Image
    import numpy as np
    A = np.asarray(Image.open(io.BytesIO(a)).convert('RGB')).astype(np.int16)
    B = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.int16)
    if A.shape != B.shape:
        return {'form': [A.shape, B.shape]}
    D = np.abs(A - B)
    return {'mittel': round(float(D.mean()), 2), 'anteil_ueber_24': round(float((D.max(axis=2) > 24).mean()), 4), 'max': int(D.max())}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--teile', default='F')
    ap.add_argument('--fahrt', type=float, default=10, help='Rennzeit (s) je Strecke beim ersten Besuch')
    ap.add_argument('--besuche', default='A,B,C,A,B,C,A')
    ap.add_argument('--vp', default='800x450')
    a = ap.parse_args()
    os.makedirs(SHOTS, exist_ok=True)
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    W, H = map(int, a.vp.split('x'))
    from playwright.sync_api import sync_playwright
    srv = serve(ROOT)
    base = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
    rep = {'teile': a.teile, 'start': time.strftime('%Y-%m-%d %H:%M:%S')}
    Q = 'ff=1&ffscale=0.3&ffq=0&fftrees=0.2&fffps=1&nosw'
    STR = {'A': ('4711-2-gp', '__game.newTrack(4711, 2, "gel", false, 3)'), 'B': ('4711-1-3dp', '__game.newTrack(4711, 1, "3d", false, 3)'),
           'C': ('sam-108', '(__game.mode!=="menu"&&__game.toMenu(), __game.loadImported("sam-108"))')}
    try:
        with sync_playwright() as p:
            br = p.chromium.launch(headless=True, args=ARGS)
            if 'F' in a.teile:
                cx = br.new_context(viewport={'width': W, 'height': H})
                cx.add_init_script(INIT)
                pg = cx.new_page()
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
                t0 = time.time()
                pg.goto(base + '?' + Q + '&seed=4711&d=2&g=1&p=1', wait_until='domcontentloaded', timeout=60000)
                besuche, bilder, fotos = [], {}, {}
                for nr, k in enumerate(a.besuche.split(',')):
                    key, cmd = STR[k]
                    tb = time.time()
                    if nr > 0:
                        pg.evaluate('(() => { %s; return 1; })()' % cmd)
                    pg.wait_for_function('(() => { const f = window.__ff, j = f && f.job && f.job(); return !!(j && window.__game && __game.env && __game.env.meta.key === %s && j.key === %s && (j.phase === "rueckfall" || (j.phase === "bereit" && __game.mode === "menu")) || (f && f.lost != null)); })()' % (json.dumps(key), json.dumps(key)), timeout=900000, polling=1000)
                    dauer = round(time.time() - tb, 1)
                    jb = pg.evaluate('__ff.job()')
                    if not pruef('F Besuch %d %s %s: Welt bereit (kein Rückfall)' % (nr, k, key), jb and jb['phase'] == 'bereit', jb):
                        break
                    pg.wait_for_timeout(1500)
                    pg.evaluate('window.gc && gc()')
                    pg.evaluate('%s.gc && %s.gc()' % (IFR, IFR))
                    st = pg.evaluate("""(() => { const f = window.__ff, w = %s, s = w.__s3; return { lauf: f.laufzeiten[f.laufzeiten.length - 1], job: f.job(), auftraege: f.auftraege, ueberholt: f.ueberholt, wieder: f.wiederbenutzt || 0,
                       buildMs: Math.round(__game.env.buildMs), glIframe: Object.assign({}, w.__glz), glKlassik: Object.assign({}, window.__glz), heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10,
                       s3: { phase: s.phase, gen: s.gen, weltNr: s.weltNr, wechsel: s.wechsel, chunks: s.chunks, weltMs: s.weltMs, uebernahme: s.uebernahmeMs, frei: s.frei, verworfen: s.verworfen || 0, ffr: s.ffr, strecke: s.strecke },
                       lt: window.__lt.slice(), ltI: w.__lt ? w.__lt.slice() : [], errsI: (w.__errs || []).slice() }; })()""" % IFR)
                    # lange Aufgaben dieses Besuchs nach Abschnitt (Zeiten absolut: timeOrigin + startTime)
                    z = (st['lauf'] or {}).get('zeiten') or {}
                    to = pg.evaluate('performance.timeOrigin')
                    lt = sorted({(x[0], x[1]) for x in st['lt'] + st['ltI']})
                    ab = {}
                    if z:
                        grenzen = [('umrechnung', z['t0'] + to, z['fertig'] + to), ('empfangen+senden', z['fertig'] + to - 1, z['gesendet'] + to + 1), ('laden', z['gesendet'] + to, z['bereit'] + to)]
                        for name, g0, g1 in grenzen:
                            xs = [d for (s0, d) in lt if s0 + d > g0 and s0 < g1]
                            ab[name] = {'max_ms': max(xs) if xs else 0, 'ueber_100': sum(1 for d in xs if d > 100), 'anzahl': len(xs)}
                    eintrag = {'nr': nr, 'strecke': k, 'key': key, 'warte_s': dauer, 'lauf': st['lauf'], 'klassik_loadTrack_ms': st['buildMs'], 'gl_iframe': st['glIframe'], 'gl_klassik': st['glKlassik'], 'heapMB': st['heapMB'],
                               's3': st['s3'], 'lange_aufgaben': ab, 'auftraege': st['auftraege'], 'ueberholt': st['ueberholt']}
                    print(json.dumps(eintrag, ensure_ascii=False)[:900], flush=True)
                    # Bild mit fester Kamera (Startkamera der Welt): klassik-Aufrufe pausieren, 6 Bilder (erstes mit Schnitt), Zeichenpuffer
                    png = pg.evaluate("""(() => { const w = %s, s = w.__s3; window.__ff.pause = true; let r = null;
                        for (let i = 0; i < 6; i++) { if (i === 5) w.S3.grab(); r = w.S3.frame({ dt: 1 / 60, cut: i === 0, cam: s.start, cars: [], key: s.key, gen: s.gen }); }
                        window.__ff.pause = false; return r ? s.png : null; })()""" % IFR)
                    if png:
                        bilder.setdefault(k, []).append(png_aus(png, os.path.join(SHOTS, 's3_%d_%s_start.png' % (nr, k))))
                    eintrag['bild_fest'] = bool(png)
                    if k not in fotos:   # erster Besuch: 10 s Autopilot und Foto
                        pg.evaluate('__game.start({ autopilot: true })')
                        tf = time.time()
                        pg.wait_for_function('__game.race && __game.race.state === "running" && __game.race.time >= %s && __game.race.car.onGround >= 4 && __game.state().up > 0.9' % a.fahrt, timeout=480000, polling=250)   # Foto mit allen Rädern am Boden, Auto aufrecht
                        f0 = pg.evaluate('__ff.frames')
                        pg.evaluate('__game.freeze(true); __ff.grab()')
                        pg.wait_for_function('%s.__s3.png' % IFR, timeout=60000, polling=250)
                        m = pg.evaluate('__ff.mess()')
                        ffpng = pg.evaluate('%s.__s3.png' % IFR)
                        fotos[k] = os.path.join(SHOTS, 's3_fahrt_%s_%s.png' % (k, key))
                        png_aus(ffpng, fotos[k].replace('.png', '_ff.png'))
                        pg.screenshot(path=fotos[k])
                        eintrag['fahrt'] = {'real_s': round(time.time() - tf, 1), 'mess': m, 'ffBilder': f0}
                        pruef('F %s %s: F&F zeichnet (Bilder > 3), 10 s Autopilot, Räder am Boden' % (k, key), f0 > 3 and m['rennzeit'] >= a.fahrt and (m['boden'] or 0) >= 3, {'ffBilder': f0, 'rennzeit': m['rennzeit'], 'boden': m['boden'], 'kmh': m['kmh'], 'bahnmeter': m['bahnmeter']})
                        pg.evaluate('__game.freeze(false); __game.toMenu()')
                        pg.wait_for_function('__game.mode === "menu"', timeout=60000, polling=500)
                    besuche.append(eintrag)
                rep['F'] = {'besuche': besuche, 'gesamt_s': round(time.time() - t0, 1), 'pageerror': errs, 'errs': pg.evaluate('window.__errs'), 'errsI': pg.evaluate('%s.__errs' % IFR), 'fotos': [os.path.relpath(f, ROOT) for f in fotos.values()]}
                # Auswertung Tausch
                gl = [(b['nr'], b['strecke'], b['gl_iframe'], b['heapMB']) for b in besuche]
                rep['F']['gl_verlauf'] = gl
                for k in ('A', 'B', 'C'):
                    v = [b for b in besuche if b['strecke'] == k]
                    if len(v) >= 2:
                        pruef('F Tausch: %s gleiche WebGL-Puffer/Texturen/VAOs bei jedem Besuch' % k, all(x['gl_iframe']['buf'] == v[0]['gl_iframe']['buf'] and x['gl_iframe']['tex'] == v[0]['gl_iframe']['tex'] and x['gl_iframe']['vao'] == v[0]['gl_iframe']['vao'] for x in v), [x['gl_iframe'] for x in v])
                heaps = [b['heapMB'] for b in besuche]
                rep['F']['heap'] = heaps
                if len(heaps) >= 7:
                    pruef('F Tausch: JS-Speicher wächst nicht von Runde zu Runde (Besuch 7 ≤ Besuch 4 + 15 MB)', heaps[6] <= heaps[3] + 15, heaps)
                if len(bilder.get('A', [])) >= 2:
                    vg = [bildvergleich(bilder['A'][0], x) for x in bilder['A'][1:]]
                    ref = bildvergleich(bilder['A'][0], bilder['B'][0]) if bilder.get('B') else None
                    rep['F']['bildvergleich_A'] = {'A1_gegen_spaeter': vg, 'A1_gegen_B1': ref}
                    pruef('F Bild A nach A→B→C→A gleich dem frischen Laden (mittlere Abweichung < 2, Referenz A↔B)', all(x.get('mittel', 99) < 2 for x in vg), {'vergleich': vg, 'referenz_A_B': ref})
                pruef('F keine Seitenfehler (klassik und iframe)', not errs and not rep['F']['errs'] and not rep['F']['errsI'], [errs, rep['F']['errs'], rep['F']['errsI']])
                cx.close()
            if 'S' in a.teile:
                cx = br.new_context(viewport={'width': W, 'height': H})
                cx.add_init_script(INIT)
                pg = cx.new_page()
                errsS = []
                pg.on('pageerror', lambda e: errsS.append(str(e)[:300]))
                pg.goto(base + '?' + Q + '&seed=4711&d=2&g=1&p=1', wait_until='domcontentloaded', timeout=60000)
                pg.wait_for_function('(() => { const f = window.__ff, j = f && f.job && f.job(); return !!(j && j.key === "4711-2-gp" && j.phase === "bereit" && __game.mode === "menu"); })()', timeout=900000, polling=1000)
                vor = pg.evaluate('({ auftraege: __ff.auftraege, ueberholt: __ff.ueberholt, weltNr: %s.__s3.weltNr })' % IFR)
                folge = [('4711-1-3dp', STR['B'][1]), ('sam-108', STR['C'][1]), ('4711-1-p', '__game.newTrack(4711, 1, "flat", false, 3)'), ('sam-108', STR['C'][1]), ('4711-1-3dp', STR['B'][1])]
                t0 = time.time()
                zeiten = []
                for key, cmd in folge:   # nacheinander laden (klassik), ohne auf F&F zu warten
                    pg.evaluate('(async () => { await %s; })()' % cmd)
                    zeiten.append([key, round(time.time() - t0, 2), pg.evaluate('__ff.job()')])
                t_last = time.time()
                pg.wait_for_function('(() => { const j = __ff.job(); return !!(j && __game.env.meta.key === "4711-1-3dp" && j.key === "4711-1-3dp" && (j.phase === "bereit" || j.phase === "rueckfall")); })()', timeout=600000, polling=500)
                nach = pg.evaluate('''(() => { const w = %s, s = w.__s3, j = __ff.job(); return { auftraege: __ff.auftraege, ueberholt: __ff.ueberholt, wieder: __ff.wiederbenutzt || 0, weltNr: s.weltNr, s3key: s.key, s3gen: s.gen, s3strecke: s.strecke, job: j,
                    verworfenLand: s.verworfen || 0, lade: s.lade, lauf: __ff.laufzeiten[__ff.laufzeiten.length - 1], gl: Object.assign({}, w.__glz) }; })()''' % IFR)
                nach['nach_letztem_s'] = round(time.time() - t_last, 1)
                rep['S'] = {'vor': vor, 'folge': [[z[0], z[1], z[2] and z[2]['phase']] for z in zeiten], 'dauer_folge_s': round(t_last - t0, 2), 'nach': nach, 'pageerror': errsS, 'errs': pg.evaluate('window.__errs'), 'errsI': pg.evaluate('%s.__errs' % IFR)}
                print(json.dumps(rep['S'], ensure_ascii=False)[:1500], flush=True)
                n_auf = nach['auftraege'] - vor['auftraege']
                pruef('S fünf Wechsel: Welt der letzten Strecke steht (Auftrag = Zeichner = 4711-1-3dp)', nach['job']['phase'] == 'bereit' and nach['s3strecke'] == '4711-1-3dp' and nach['s3gen'] == nach['job']['gen'], nach)
                pruef('S überholte Aufträge verfallen, kein Stau (Welten im Zeichner geladen ≤ Aufträge, letzte Welt bereit ≤ 60 s nach dem letzten Wechsel)', (nach['weltNr'] - vor['weltNr']) <= n_auf and nach['nach_letztem_s'] <= 60, {'auftraege': n_auf, 'ueberholt': nach['ueberholt'] - vor['ueberholt'], 'welten_geladen': nach['weltNr'] - vor['weltNr'], 'nach_letztem_s': nach['nach_letztem_s']})
                pruef('S keine Seitenfehler', not errsS and not rep['S']['errs'] and not rep['S']['errsI'], [errsS, rep['S']['errs'], rep['S']['errsI']])
                cx.close()
            if 'R' in a.teile:
                cx = br.new_context(viewport={'width': W, 'height': H})
                cx.add_init_script(INIT)
                pg = cx.new_page()
                errsR = []
                pg.on('pageerror', lambda e: errsR.append(str(e)[:300]))
                pg.goto(base + '?' + Q + '&fffehler=umrechnung&seed=4711&d=1&3d=1&p=1', wait_until='domcontentloaded', timeout=60000)
                pg.wait_for_function('window.__ff && __ff.rueckfall && window.__app && __app.ready && __game.mode === "menu"', timeout=300000, polling=500)
                f1 = pg.evaluate('__app.frames')
                pg.wait_for_function('__app.frames > %d && __game.info().calls > 0' % (f1 + 2), timeout=180000, polling=500)
                R = pg.evaluate("""(() => ({ rueckfall: __ff.rueckfall, sichtbar: document.getElementById('ffbild').style.visibility, label: document.getElementById('fflabel').textContent,
                    calls: __game.info().calls, frames: __app.frames, key: __game.env.meta.key }))()""")
                pg.evaluate('__game.start({ autopilot: true })')
                pg.wait_for_function('__game.race && (__game.race.state === "countdown" || __game.race.state === "running")', timeout=60000, polling=250)
                R['rennen'] = pg.evaluate('__game.race.state')
                try:
                    pg.screenshot(path=os.path.join(SHOTS, 's3_rueckfall.png'), timeout=120000)   # klassik zeichnet mit SwiftShader: ein Bild dauert Sekunden
                except Exception as e:
                    print('Foto Rückfall: ' + str(e)[:120], flush=True)
                rep['R'] = {**R, 'pageerror': errsR, 'errs': pg.evaluate('window.__errs')}
                pruef('R Rückfall gemeldet (Umrechnung), iframe versteckt, Hinweis', bool(R['rueckfall']) and R['sichtbar'] == 'hidden' and 'klassik zeichnet' in R['label'], R)
                pruef('R klassik zeichnet selbst (Draw-Calls > 0) und das Rennen startet ohne Warten', R['calls'] > 0 and R['rennen'] in ('countdown', 'running'), R)
                pruef('R keine Seitenfehler', not errsR and not rep['R']['errs'], [errsR, rep['R']['errs']])
                cx.close()
            br.close()
    finally:
        srv.shutdown()
        srv.server_close()
        rep['ok'], rep['fehler'] = len(OK), ERR
        with open(os.path.join(HERE, 'out', 'browser_%s.json' % a.teile), 'w') as f:
            json.dump(rep, f, ensure_ascii=False, indent=1)
        print('%d ok, %d Fehler' % (len(OK), len(ERR)), flush=True)
    sys.exit(1 if ERR else 0)


if __name__ == '__main__':
    main()
