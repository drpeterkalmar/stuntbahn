#!/usr/bin/env python3
"""Etappe S4a – Browser-Proben am Server (ohne Grafikkarte: SwiftShader), mit dem echten F&F-Zeichner, kleinste Einstellung
(ffscale=0.3, ffq=0, fftrees=0.2, fffps=1 = höchstens ein F&F-Bild je Sekunde), eine Seite, Strecke 4711-2-gp:
  G1 Rennen mit 3 Gegnern (Autopilot): F&F meldet 4 Autos, Foto (Zeichenpuffer) und Seitenfoto mit Minikarte, Kosten.
  G2 Rennen bis ins Ziel vorgespult (__game.sim): Zielshow und Kino-Replay laufen mit F&F (Fotos); danach Menü: nur noch das
     Spielerauto im F&F-Bild.
  G3 zweites Rennen (ohne Autopilot, Auto steht): der Geist der ersten Fahrt fährt voraus, F&F meldet 5 Autos und Geister-movers.
  G4 drittes Rennen mit 5 Gegnern (+ Geist = 7 Autos), Kosten; Kamerawechsel per Taste C durch alle Ansichten (kein Cockpit).
  G5 Rennen ohne Gegner und ohne Geist: Kosten mit 1 Auto. Lack-Uploads nach jedem Rennen.
  G6 Hochformat (450×800): Foto und Seitenfoto.
  G7 Streckenwechsel (4711-1-3dp): danach im Menü nur das Spielerauto, keine Seitenfehler.
Nur über den Starter (Sperre, Speicher-Käfig, Zeitlimit):
  ~/.hermes/profiles/fable/rogwait/browser_lauf.sh 1700 ~/.hermes/hermes-agent/venv/bin/python ff/proto/S4/browser_s4.py
Ergebnis: ff/proto/S4/out/browser_s4.json und .log, Fotos ff/shots/s4_*.png (nicht eingecheckt).
"""
import base64, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ff', 'tools'))
from shot_gpu import serve  # noqa: E402  (ThreadingHTTPServer an 127.0.0.1, Faden endet mit dem Prozess)

ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc']
SHOTS = os.path.join(ROOT, 'ff', 'shots')
OUTD = os.path.join(HERE, 'out')
OK, ERR = [], []
INIT = r"""
window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)+' @'+(e.filename||'').split('/').pop()+':'+e.lineno));
addEventListener('unhandledrejection',e=>__errs.push('rej '+String(e.reason&&e.reason.stack||e.reason)));
"""
IFR = "document.getElementById('ffbild').contentWindow"
TEIL = sys.argv[sys.argv.index('--teil') + 1] if '--teil' in sys.argv else 'G'
LOG = open(os.path.join(OUTD, 'browser_s4_%s%s.log' % (TEIL, '_q' + sys.argv[sys.argv.index('--ffq') + 1] if '--ffq' in sys.argv else '')), 'w') if os.path.isdir(OUTD) else None


def log(*a):
    t = time.strftime('%H:%M:%S') + ' ' + ' '.join(str(x) for x in a)
    print(t, flush=True)
    if LOG:
        LOG.write(t + '\n')
        LOG.flush()


def pruef(name, cond, wert=None):
    (OK if cond else ERR).append('%s: %s' % (name, json.dumps(wert, ensure_ascii=False)[:500]))
    log(('ok   ' if cond else 'FEHL ') + name + ' ' + json.dumps(wert, ensure_ascii=False)[:500])
    return cond


def png_aus(data_url, datei):
    with open(datei, 'wb') as f:
        f.write(base64.b64decode(data_url.split(',', 1)[1]))


def teil_geist(br, base, rep):
    """Geist-Foto (Entscheidung): größerer Zeichenpuffer (960×540, ffscale 0,6), erstes Rennen bis ins Ziel vorgespult, zweites
    Rennen mit stehendem Auto: bei Rennzeit ≥ 1,4 s anhalten (Geist wenige Meter voraus, Gegner daneben), Foto mit Raster und
    – gleiche Szene – ohne Raster (nur helle Lackierung). Danach Kosten mit derselben Kamera (Verfolger): ohne Gegner/Geist und
    mit 5 Gegnern + Geist."""
    cx = br.new_context(viewport={'width': 960, 'height': 540})
    cx.add_init_script(INIT + 'window.__noShow = true;')
    pg = cx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    ev = lambda js: pg.evaluate(js)

    def frames_abwarten(n, to=300000):
        f0 = ev('__ff.frames')
        pg.wait_for_function('__ff.frames >= %d' % (f0 + n), timeout=to, polling=500)

    def foto(name):
        ev('__ff.grab()')
        pg.wait_for_function('%s.__s3.png' % IFR, timeout=180000, polling=250)
        png_aus(ev('%s.__s3.png' % IFR), os.path.join(SHOTS, name))
        return 'ff/shots/' + name
    t0 = time.time()
    ffq = sys.argv[sys.argv.index('--ffq') + 1] if '--ffq' in sys.argv else '0'   # 1: mit TAA (Raster wird über die Bilder gemittelt)
    sx = '_q' + ffq if ffq != '0' else ''
    pg.goto(base + '?ff=1&ffscale=0.6&ffq=%s&fftrees=0.2&fffps=1&nosw&seed=4711&d=2&g=1&p=1&gegner=3' % ffq, wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_function('(() => { const f = window.__ff, j = f && f.job && f.job(); return !!(j && j.key === "4711-2-gp" && j.phase === "bereit" && __game.mode === "menu"); })()', timeout=900000, polling=1000)
    ev("(() => { const S = __game.store.settings; S.assist = 'medium'; S.ghost = true; S.cam = 'chase'; S.cine = false; })()")
    ev('__game.start({ autopilot: true })')
    pg.wait_for_function('__game.race && __game.race.state === "running"', timeout=300000, polling=500)
    ev('__game.sim(170)')
    pg.wait_for_function('__game.race && __game.race.state === "finished"', timeout=120000, polling=500)
    ev('__game.toMenu()')
    pg.wait_for_function('__game.mode === "menu"', timeout=60000, polling=500)
    ev('__game.start({ autopilot: false })')
    pg.wait_for_function('__game.race && __game.race.state === "running" && __game.race.time >= 1.4', timeout=480000, polling=100)
    ev('__game.freeze(true)')
    lage = ev("""(() => { const p = __game.race.car.pos, g = __game.ghostVis.root.position, d = (a) => Math.round(Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) * 10) / 10;
        return { rennzeit: __game.race.time, geist_m: d(g), geistSichtbar: __game.ghostVis.root.visible, gegner_m: __game.gegnerVis.autos.slice(0, __game.gegnerVis.aktiv).map((A) => d(A.car.root.position)),
                 gegner: __game.gegner.fahrer.map((x) => x.info.name) }; })()""")
    frames_abwarten(8)
    a = foto('s4_geist_raster%s_ff.png' % sx)
    ev('%s.S3.ohneRaster = true' % IFR)
    frames_abwarten(8)
    b = foto('s4_geist_ohneRaster%s_ff.png' % sx)
    ev('%s.S3.ohneRaster = false' % IFR)
    rep['geist'] = {'lage': lage, 'fotos': [a, b], 'mess': ev('__ff.mess().ff')}
    log('Geist', json.dumps(rep['geist'], ensure_ascii=False)[:900])
    pruef('Geist-Foto: Geist sichtbar, wenige Meter voraus, Gegner in der Nähe', lage['geistSichtbar'] and 2 < lage['geist_m'] < 40, lage)
    ev('__game.freeze(false)')
    if '--ohne-kosten' in sys.argv:
        rep['geist_errs'] = {'pageerror': errs, 'errs': ev('window.__errs'), 'errsI': ev('%s.__errs || []' % IFR), 'gesamt_s': round(time.time() - t0, 1)}
        pruef('Geist-Teil: keine Seitenfehler', not errs and not rep['geist_errs']['errs'] and not rep['geist_errs']['errsI'], rep['geist_errs'])
        cx.close()
        return
    kosten = {}
    for name, gegner, geist in (('allein', 0, False), ('5gegner_geist', 5, True)):
        ev('__game.toMenu()')
        ev("(() => { __game.store.settings.ghost = %s; __game.store.settings.cam = 'chase'; history.replaceState(history.state, '', location.pathname + location.search.replace(/gegner=\\d/, 'gegner=%d')); })()" % ('true' if geist else 'false', gegner))
        ev('__game.start({ autopilot: true })')
        pg.wait_for_function('__game.race && __game.race.state === "running" && __game.race.time >= 3', timeout=480000, polling=500)
        frames_abwarten(12)
        m = ev('({ msL: (__ff.msL || []).slice(-12), autos: __ff.autos, cam: __game.rig.mode, mitMs: __ff.mitMs, karteMs: __ff.karteMs })')
        m['median'] = sorted(m['msL'])[len(m['msL']) // 2]
        kosten[name] = m
    rep['kosten_scale06'] = kosten
    log('Kosten (ffscale 0,6, Verfolger)', json.dumps(kosten, ensure_ascii=False))
    pruef('Kosten gemessen mit derselben Kamera (1 Auto / 7 Autos)', kosten['allein']['autos'] == 1 and kosten['5gegner_geist']['autos'] == 7 and kosten['allein']['cam'] == kosten['5gegner_geist']['cam'] == 'chase', {k: (v['autos'], v['cam'], v['median']) for k, v in kosten.items()})
    rep['geist_errs'] = {'pageerror': errs, 'errs': ev('window.__errs'), 'errsI': ev('%s.__errs || []' % IFR), 'gesamt_s': round(time.time() - t0, 1)}
    pruef('Geist-Teil: keine Seitenfehler', not errs and not rep['geist_errs']['errs'] and not rep['geist_errs']['errsI'], rep['geist_errs'])
    cx.close()


def main():
    os.makedirs(SHOTS, exist_ok=True)
    teil = TEIL
    from playwright.sync_api import sync_playwright
    srv = serve(ROOT)
    base = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
    rep = {'start': time.strftime('%Y-%m-%d %H:%M:%S'), 'teil': teil, 'argv': sys.argv[1:]}
    Q = 'ff=1&ffscale=0.3&ffq=0&fftrees=0.2&fffps=1&nosw&seed=4711&d=2&g=1&p=1&gegner=3'
    try:
        with sync_playwright() as p:
            br = p.chromium.launch(headless=True, args=ARGS)
            if teil == 'geist':
                teil_geist(br, base, rep)
                br.close()
                return
            cx = br.new_context(viewport={'width': 800, 'height': 450})
            cx.add_init_script(INIT)
            pg = cx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
            ev = lambda js: pg.evaluate(js)

            def frames_abwarten(n, to=180000):   # n weitere F&F-Bilder
                f0 = ev('__ff.frames')
                pg.wait_for_function('__ff.frames >= %d' % (f0 + n), timeout=to, polling=500)

            def foto(name):
                ev('__ff.grab()')
                pg.wait_for_function('%s.__s3.png' % IFR, timeout=120000, polling=250)
                png_aus(ev('%s.__s3.png' % IFR), os.path.join(SHOTS, name))
                return 'ff/shots/' + name

            def seitenfoto(name):
                ev('__game.freeze(true)')
                try:
                    pg.screenshot(path=os.path.join(SHOTS, name), timeout=120000)
                except Exception as e:
                    log('Seitenfoto ' + name + ': ' + str(e)[:150])
                ev('__game.freeze(false)')
                return 'ff/shots/' + name

            def mess():
                return ev("""(() => { const m = __ff.mess(), w = %s; return { mode: m.mode, zustand: m.zustand, rennzeit: m.rennzeit, kmh: m.kmh, autos: m.ff.autos, autosMax: m.ff.autosMax, s4: m.ff.s4, ffMs: m.ff.ms,
                   msL: (__ff.msL || []).slice(-12), mitMs: m.ff.mitMs, karteMs: m.ff.karteMs, karteMax: m.ff.karteMax, karteN: m.ff.karteN, clip: m.ff.clip, frames: m.ff.frames,
                   geistSichtbar: !!(__game.ghostVis && __game.ghostVis.root.visible), gegner: __game.gegner ? __game.gegner.fahrer.map((g) => g.info.name) : [], cam: __game.rig.mode,
                   lacke: w.S3.lacke ? w.S3.lacke() : null }; })()""" % IFR)

            def rennen(autopilot, t_min=3):
                ev('__game.start({ autopilot: %s })' % ('true' if autopilot else 'false'))
                pg.wait_for_function('__game.race && __game.race.state === "running" && __game.race.time >= %s' % t_min, timeout=480000, polling=500)
                frames_abwarten(3)

            t0 = time.time()
            pg.goto(base + '?' + Q, wait_until='domcontentloaded', timeout=60000)
            pg.wait_for_function('(() => { const f = window.__ff, j = f && f.job && f.job(); return !!(j && j.key === "4711-2-gp" && j.phase === "bereit" && __game.mode === "menu"); })()', timeout=900000, polling=1000)
            log('bereit nach %.1f s' % (time.time() - t0))
            ev("(() => { const S = __game.store.settings; S.assist = 'medium'; S.ghost = true; S.cam = 'chase'; S.karte = '3d'; S.cine = true; })()")
            # G1: 3 Gegner
            rennen(True)
            m1 = mess()
            rep['G1'] = {'mess': m1, 'foto': foto('s4_g1_3gegner_ff.png'), 'seite': seitenfoto('s4_g1_3gegner_seite.png')}
            log('G1', json.dumps(m1, ensure_ascii=False)[:900])
            pruef('G1 Rennen mit 3 Gegnern: F&F meldet 4 Autos (klassik und Zeichner)', m1['autos'] == 4 and m1['s4'] and m1['s4']['autos'] == 4, {'autos': m1['autos'], 's4': m1['s4'], 'gegner': m1['gegner']})
            pruef('G1 Minikarte im F&F-Betrieb gezeichnet und #c auf die Karte beschnitten', (m1['karteN'] or 0) > 0 and 'round' in (m1['clip'] or ''), {'karteN': m1['karteN'], 'karteMs': m1['karteMs'], 'clip': m1['clip']})
            # G2: ins Ziel vorspulen → Zielshow → Kino-Replay → Menü
            st = ev('__game.sim(170)')
            pg.wait_for_function('__game.race && __game.race.state === "finished"', timeout=120000, polling=500)
            rep['G2'] = {'sim': {k: st.get(k) for k in ('state', 'time', 'lap')}}
            try:
                pg.wait_for_function('!!__game.show', timeout=60000, polling=500)
                frames_abwarten(3)
                rep['G2']['zielshow'] = {'mess': mess(), 'foto': foto('s4_g2_zielshow_ff.png')}
            except Exception as e:
                rep['G2']['zielshow'] = {'fehler': str(e)[:200]}
            try:
                pg.wait_for_function('!!__game.cine', timeout=150000, polling=1000)
            except Exception:
                ev('__game.startCine()')
            try:
                pg.wait_for_function('!!__game.cine && __game.mode === "replay"', timeout=60000, polling=500)
                frames_abwarten(4)
                rep['G2']['kino'] = {'mess': mess(), 'foto': foto('s4_g2_kino_ff.png'), 'cine': ev('__game.cineState()')}
            except Exception as e:
                rep['G2']['kino'] = {'fehler': str(e)[:200]}
            log('G2', json.dumps(rep['G2'], ensure_ascii=False)[:1500])
            pruef('G2 Zielshow und Kino-Replay laufen mit F&F (Fotos)', 'foto' in rep['G2'].get('zielshow', {}) and 'foto' in rep['G2'].get('kino', {}), {k: (v.get('mess', {}).get('autos'), v.get('fehler')) for k, v in rep['G2'].items() if isinstance(v, dict) and k != 'sim'})
            ev('__game.toMenu()')
            pg.wait_for_function('__game.mode === "menu"', timeout=60000, polling=500)
            frames_abwarten(3)
            mm = mess()
            rep['G2']['menu'] = mm
            pruef('G2 nach „Zurück ins Menü“: nur das Spielerauto im F&F-Bild', mm['autos'] == 1, {'autos': mm['autos'], 's4': mm['s4']})
            # G3: zweites Rennen, Auto steht, Geist fährt voraus
            rennen(False, 4)
            m3 = mess()
            rep['G3'] = {'mess': m3, 'foto': foto('s4_g3_geist_ff.png')}
            log('G3', json.dumps(m3, ensure_ascii=False)[:900])
            pruef('G3 zweites Rennen: Geist sichtbar, F&F meldet 5 Autos und Geister-movers (Raster)', m3['geistSichtbar'] and m3['autos'] == 5 and (m3['s4'] or {}).get('geist', 0) > 0, {'geist': m3['geistSichtbar'], 'autos': m3['autos'], 's4': m3['s4']})
            # G4: 5 Gegner (+ Geist), Kamerawechsel
            ev('__game.toMenu()')
            ev("history.replaceState(history.state, '', location.pathname + location.search.replace('gegner=3', 'gegner=5'))")
            rennen(True)
            frames_abwarten(6)
            m4 = mess()
            rep['G4'] = {'mess': m4, 'foto': foto('s4_g4_5gegner_ff.png')}
            log('G4', json.dumps(m4, ensure_ascii=False)[:900])
            pruef('G4 Rennen mit 5 Gegnern + Geist: F&F meldet 7 Autos', m4['autos'] == 7 and (m4['s4'] or {}).get('autos') == 7, {'autos': m4['autos'], 's4': m4['s4'], 'gegner': m4['gegner']})
            kam = []
            for i in range(6):
                pg.keyboard.press('c')
                frames_abwarten(2)
                mode = ev('__game.rig.mode')
                kam.append({'cam': mode, 'foto': foto('s4_g4_kamera_%d_%s_ff.png' % (i, mode)), 'autos': ev('__ff.autos')})
            rep['G4']['kameras'] = kam
            seq = [k['cam'] for k in kam]
            pruef('G4 Kamera-Knopf (Taste C): alle Ansichten außer Cockpit, kein Cockpit', 'cockpit' not in seq and {'far', 'bumper', 'track', 'tv', 'chase'} <= set(seq), seq)
            # G5: ohne Gegner, ohne Geist (Kosten)
            ev('__game.toMenu()')
            ev("(() => { __game.store.settings.ghost = false; history.replaceState(history.state, '', location.pathname + location.search.replace('gegner=5', 'gegner=0')); })()")
            ev("__game.cam('chase')")
            rennen(True)
            frames_abwarten(8)
            m5 = mess()
            rep['G5'] = {'mess': m5, 'foto': foto('s4_g5_allein_ff.png')}
            log('G5', json.dumps(m5, ensure_ascii=False)[:900])
            med = lambda L: sorted(L)[len(L) // 2] if L else None
            rep['kosten'] = {'ms_5gegner_geist': {'median': med(m4['msL']), 'werte': m4['msL']}, 'ms_allein': {'median': med(m5['msL']), 'werte': m5['msL']},
                             'mit_ms': [m4['mitMs'], m5['mitMs']], 'karte_ms': [m1['karteMs'], m4['karteMs'], m5['karteMs']], 'karte_max': m5['karteMax'],
                             'lacke': {'nach_G1': m1['lacke'], 'nach_G3': m3['lacke'], 'nach_G4': m4['lacke'], 'nach_G5': m5['lacke']}}
            log('Kosten', json.dumps(rep['kosten'], ensure_ascii=False))
            pruef('G5 ohne Gegner/Geist: 1 Auto', m5['autos'] == 1, m5['autos'])
            L = rep['kosten']['lacke']
            pruef('Lack-Uploads begrenzt (≤ 8 Fahrer + Spieler + Geist) und nach dem letzten Rennen ohne neue Fahrer unverändert', L['nach_G5'] and L['nach_G5']['uploads'] <= 10 and L['nach_G5']['uploads'] == L['nach_G4']['uploads'], L)
            # G6: Hochformat
            pg.set_viewport_size({'width': 450, 'height': 800})
            frames_abwarten(4)
            m6 = mess()
            rep['G6'] = {'mess': m6, 'foto': foto('s4_g6_hoch_ff.png'), 'seite': seitenfoto('s4_g6_hoch_seite.png'), 'groesse': ev('[innerWidth, innerHeight, %s.innerWidth, %s.innerHeight]' % (IFR, IFR))}
            log('G6', json.dumps(rep['G6'], ensure_ascii=False)[:600])
            pg.set_viewport_size({'width': 800, 'height': 450})
            # G7: Streckenwechsel
            ev('__game.toMenu()')
            a0 = ev('__ff.auftraege')
            ev('(() => { __game.newTrack(4711, 1, "3d", false, 3); return 1; })()')
            pg.wait_for_function('__ff.auftraege > %d' % a0, timeout=120000, polling=500)
            pg.wait_for_function('(() => { const j = __ff.job(); return !!(j && j.key === "4711-1-3dp" && (j.phase === "bereit" || j.phase === "rueckfall") && __game.mode === "menu"); })()', timeout=600000, polling=1000)
            frames_abwarten(3)
            m7 = mess()
            rep['G7'] = {'mess': m7, 'job': ev('__ff.job()'), 'foto': foto('s4_g7_wechsel_ff.png')}
            pruef('G7 nach dem Streckenwechsel: Welt bereit, nur das Spielerauto im Bild', rep['G7']['job']['phase'] == 'bereit' and m7['autos'] == 1, {'autos': m7['autos'], 'job': rep['G7']['job']['phase']})
            rep['errs'] = {'pageerror': errs, 'errs': ev('window.__errs'), 'errsI': ev('%s.__errs || []' % IFR), 'gesamt_s': round(time.time() - t0, 1)}
            pruef('keine Seitenfehler (klassik und iframe)', not errs and not rep['errs']['errs'] and not rep['errs']['errsI'], rep['errs'])
            br.close()
    except Exception as e:
        pruef('Ablauf ohne Ausnahme', False, str(e)[:600])
    finally:
        srv.shutdown()
        srv.server_close()
        rep['ok'], rep['fehler'] = len(OK), ERR
        with open(os.path.join(OUTD, 'browser_s4_%s%s.json' % (teil, '_q' + sys.argv[sys.argv.index('--ffq') + 1] if '--ffq' in sys.argv else '')), 'w') as f:
            json.dump(rep, f, ensure_ascii=False, indent=1)
        log('%d ok, %d Fehler' % (len(OK), len(ERR)))

    sys.exit(1 if ERR else 0)


if __name__ == '__main__':
    main()
