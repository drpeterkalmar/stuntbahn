#!/usr/bin/env python3
"""Etappe S4b – Browser-Proben am Server (ohne Grafikkarte: SwiftShader) mit dem echten F&F-Zeichner, kleine Einstellung
(ffq=0, fftrees=0.2, fffps=1; ffscale 0,6 damit Spuren im Foto erkennbar sind), Strecke 4711-2-gp. Auslösen nur über die Test-Haken
von klassik (window.__game: start, sim mit festen Eingaben, freeze, cam, toMenu, newTrack), nicht über Zufall.
  --teil E  Effekte 1–3: Durchdrehen/Rutschen am Start (Spuren, Qualm), Aufprall an der Leitwand (Funken), neben der Fahrbahn (Staub);
            je Foto + Zahlen aus dem Zeichner; Menü, Neustart, Streckenwechsel: Zähler 0, Foto ohne alte Spuren.
  --teil S  Namensschilder (3 Gegner): Schilder über den Gegnern, an/aus über die Einstellung, Seitenfoto.
  --teil F  Feuerwerk der Zielshow (Ebene über dem F&F-Bild): Seitenfoto, Kosten.
  --teil K  Kosten (Drift mit 5 Gegnern, mit/ohne Effekte = fffx=0) und Speicher nach drei Rennen.
Nur über den Starter (Sperre, Speicher-Käfig, Zeitlimit):
  ~/.hermes/profiles/fable/rogwait/browser_lauf.sh 1500 ~/.hermes/hermes-agent/venv/bin/python ff/proto/S4/browser_s4b.py --teil E
Ergebnis: ff/proto/S4/out/browser_s4b_<teil>.json und .log, Fotos ff/shots/s4b_*.png (nicht eingecheckt). Bei jedem Zeitlimit
stehen Phase, Fehler und fehlgeschlagene Abrufe im Protokoll.
"""
import base64, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ff', 'tools'))
from shot_gpu import serve  # noqa: E402  (ThreadingHTTPServer an 127.0.0.1, Faden endet mit dem Prozess)

ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc']
SHOTS = os.path.join(ROOT, 'ff', 'shots')
OUTD = os.path.join(HERE, 'out')
OK, ERR, FEHLABRUF = [], [], []
INIT = r"""
window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)+' @'+(e.filename||'').split('/').pop()+':'+e.lineno));
addEventListener('unhandledrejection',e=>__errs.push('rej '+String(e.reason&&e.reason.stack||e.reason)));
"""
IFR = "document.getElementById('ffbild').contentWindow"
TEIL = sys.argv[sys.argv.index('--teil') + 1] if '--teil' in sys.argv else 'E'
LOG = open(os.path.join(OUTD, 'browser_s4b_%s.log' % TEIL), 'w') if os.path.isdir(OUTD) else None
ZUSTAND = """(() => { const f = window.__ff; let j = null, s = null; try { j = f && f.job && f.job(); } catch (x) {}
  try { const S = document.getElementById('ffbild').contentWindow.__s3; s = S ? { phase: S.phase, err: S.err, gen: S.gen, key: S.key, chunks: S.chunks, chunksDone: S.chunksDone, terrain: S.terrain, frames: S.frames } : null; } catch (x) {}
  return { mode: window.__game && __game.mode, zustand: window.__game && __game.race && __game.race.state, job: j, seite: s, ffErr: f && f.err, rueckfall: f && f.rueckfall, auftraege: f && f.auftraege, frames: f && f.frames }; })()"""


def log(*a):
    t = time.strftime('%H:%M:%S') + ' ' + ' '.join(str(x) for x in a)
    print(t, flush=True)
    if LOG:
        LOG.write(t + '\n')
        LOG.flush()


def pruef(name, cond, wert=None):
    (OK if cond else ERR).append('%s: %s' % (name, json.dumps(wert, ensure_ascii=False)[:600]))
    log(('ok   ' if cond else 'FEHL ') + name + ' ' + json.dumps(wert, ensure_ascii=False)[:600])
    return cond


def png_aus(data_url, datei):
    with open(datei, 'wb') as f:
        f.write(base64.b64decode(data_url.split(',', 1)[1]))


class Seite:
    def __init__(self, br, base, q, groesse=(800, 450), init=''):
        self.cx = br.new_context(viewport={'width': groesse[0], 'height': groesse[1]})
        self.cx.add_init_script(INIT + init)
        self.pg = self.cx.new_page()
        self.errs = []
        self.pg.on('pageerror', lambda e: self.errs.append(str(e)[:300]))
        self.pg.on('requestfailed', lambda r: FEHLABRUF.append((r.url.split('/')[-1][:80], str(r.failure)[:80])))
        self.pg.on('response', lambda r: FEHLABRUF.append((r.url.split('/')[-1][:80], r.status)) if r.status >= 400 else None)
        self.t0 = time.time()
        self.pg.goto(base + '?' + q, wait_until='domcontentloaded', timeout=90000)

    def ev(self, js):
        return self.pg.evaluate(js)

    def warte(self, js, to, was):
        """auf eine Bedingung warten; beim Zeitlimit Phase, Fehler und fehlgeschlagene Abrufe ins Protokoll"""
        try:
            self.pg.wait_for_function(js, timeout=to, polling=500)
            return True
        except Exception as e:
            try:
                z = self.ev(ZUSTAND)
            except Exception as e2:
                z = 'Zustand nicht lesbar: ' + str(e2)[:120]
            log('ZEITLIMIT ' + was + ' nach %.0f s' % (to / 1000), json.dumps(z, ensure_ascii=False)[:900], 'Abrufe:', FEHLABRUF[-8:], 'Seitenfehler:', self.errs[-5:])
            raise RuntimeError('Zeitlimit: ' + was) from e

    def bilder(self, n, to=240000):
        f0 = self.ev('__ff.frames')
        self.warte('__ff.frames >= %d' % (f0 + n), to, '%d F&F-Bilder' % n)

    def foto(self, name):
        self.ev('__ff.grab()')
        self.warte('%s.__s3.png' % IFR, 180000, 'Foto ' + name)
        png_aus(self.ev('%s.__s3.png' % IFR), os.path.join(SHOTS, name))
        return 'ff/shots/' + name

    def seitenfoto(self, name):
        try:
            self.pg.screenshot(path=os.path.join(SHOTS, name), timeout=120000)
        except Exception as e:
            log('Seitenfoto ' + name + ': ' + str(e)[:150])
        return 'ff/shots/' + name

    def bereit(self, key, was='Welt bereit'):
        self.warte('(() => { const f = window.__ff, j = f && f.job && f.job(); return !!(j && j.key === "%s" && j.phase === "bereit" && __game.mode === "menu"); })()' % key, 900000, was)
        log('%s nach %.1f s' % (was, time.time() - self.t0))

    def fx(self):
        return self.ev("""(() => { const m = __ff.mess(), c = __game.race && __game.race.car, f = __game.fx;
          return { mode: m.mode, zustand: m.zustand, rennzeit: m.rennzeit, kmh: m.kmh, cam: __game.rig.mode, fx: m.ff.fx, frames: m.ff.frames, ffMs: m.ff.ms, msL: (__ff.msL || []).slice(-8),
                   klassik: f ? { skidsN: f.skids.n, head: f.skids.head, teile: f.parts.p.filter((p) => p.life > 0).length, funken: f.sparks.p.filter((p) => p.life > 0).length, rich: f.rich } : null,
                   raeder: c ? c.wheels.map((w) => [w.contact ? 1 : 0, w.mat]) : null }; })()""")


GERADE = """(() => { const L = __game.env.track.line, n = L.n, sp = L.total / n, w = Math.round(70 / sp); let best = -1, bk = 1e9;
  for (let i = Math.round(60 / sp); i < n - 2 * w; i += 3) { let k = 0; for (let j = i; j < i + w; j++) k += Math.abs(L.tx[j] * L.tz[j + 1] - L.tz[j] * L.tx[j + 1]) + 3 * Math.abs(L.ty[j + 1] - L.ty[j]); if (k < bk) { bk = k; best = i; } }
  return { idx: best, krumm: Math.round(bk * 1e4) / 1e4, mProIdx: Math.round(sp * 1000) / 1000, n, cps: __game.race.cps.slice(0, 3) }; })()"""
KLASSIK = """(() => { const f = __game.fx, c = __game.race.car; return { t: Math.round(__game.race.time * 100) / 100, kmh: Math.round(c.speed() * 36) / 10, kopf: f.skids.head,
  qualm: f.parts.p.filter((p) => p.life > 0 && (p.col === 0xc4c4c2 || p.col === 0xd8d8d8)).length, teile: f.parts.p.filter((p) => p.life > 0).length, funken: f.sparks.p.filter((p) => p.life > 0).length,
  mat: c.wheels.map((w) => w.contact ? w.mat : -1), beta: c.arcade ? Math.round((c.arcade.beta || 0) * 100) / 100 : null, imp: Math.round((c.lastImpact || 0) * 10) / 10, crash: !!c.crash }; })()"""


ZURUECK = """((idx) => { __game.teleport(idx, 0); __game.cam('far'); return 1; })"""


def teil_e(br, base, rep):
    """Effekte 1–3 mit Fotos von hinten auf die Stelle: nach dem Manöver das Auto (angehalten, Szene eingefroren) 20–40 m vor die
    Stelle zurücksetzen und mit der hohen Verfolgerkamera („far“) nach vorn auf Spuren/Qualm/Funken schauen."""
    S = Seite(br, base, 'ff=1&ffscale=0.6&ffq=0&fftrees=0.2&fffps=1&nosw&seed=4711&d=2&g=1&p=1&gegner=0')
    S.bereit('4711-2-gp')
    S.ev("(() => { const s = __game.store.settings; s.assist = 'easy'; s.fahrstil = 'brachial'; s.ghost = false; s.cam = 'chase'; s.cine = false; })()")
    S.ev('__game.start({ autopilot: false })')
    S.warte('__game.race && __game.race.state === "running" && __game.race.time >= 0.1', 480000, 'Rennen läuft')
    g = S.ev(GERADE)
    mpi = g['mProIdx']
    log('Gerade', g)
    # T: Test-Splats direkt im Iframe (Stärke 1, halbe Breite 0,5 m und 0,13 m) 15 m vor und 3,5 m links neben dem Auto
    S.ev('__game.teleport(%d, 0)' % g['idx']); S.ev('__game.sim(0.3)'); S.ev("__game.cam('far')"); S.ev('__game.freeze(true)')
    S.bilder(3)
    rep['T0'] = S.foto('s4b_t0_ohne_ff.png')
    S.ev("""(() => { const c = __game.race.car, F = c.frame, p = c.pos; let f = [F.f.x, F.f.z]; const l = Math.hypot(f[0], f[1]) || 1; f = [f[0] / l, f[1] / l];
      const r = [-f[1], f[0]], m = [p.x + f[0] * 15 - r[0] * 3.5, p.z + f[1] * 15 - r[1] * 3.5], w = document.getElementById('ffbild').contentWindow, R = w.FFR, post = R.post;
      const T = new Float32Array(16); T.set([m[0] - f[0] * 5, m[1] - f[1] * 5, m[0] + f[0] * 5, m[1] + f[1] * 5, 0.5, 0, 1, 0, m[0] + r[0] * 2.5 - f[0] * 5, m[1] + r[1] * 2.5 - f[1] * 5, m[0] + r[0] * 2.5 + f[0] * 5, m[1] + r[1] * 2.5 + f[1] * 5, 0.13, 0, 0.3, 0]);
      let n = 0; R.post = function (qa, o) { const q = post.call(this, qa, o); if (n++ < 3) { qa.tk = T; qa.tkn = 2; } return q; }; return 1; })()""")
    S.bilder(4)
    rep['T1'] = S.foto('s4b_t1_testsplats_ff.png')
    S.ev('__game.freeze(false)')
    # 1: Vollbremsung aus 90 km/h (klassik: Bremsen > 0,5 über 6 m/s → Spur, Stärke 0,3), dann zurück vor die Stelle
    i1 = g['idx'] + int(40 / mpi)
    S.ev('__game.teleport(%d, 25)' % i1)
    S.ev('__game.freeze(true)')
    k0 = S.ev('__game.fx.skids.head')
    S.ev('__game.sim(0.3, { throttle: 1, steer: 0, brake: 0 })')
    S.ev('__game.sim(1.4, { throttle: 0, steer: 0.08, brake: 1 })')
    st1 = S.ev(KLASSIK)
    S.bilder(2)
    S.ev(ZURUECK + '(%d)' % (i1 - int(12 / mpi)))
    S.bilder(4)
    m1 = S.fx()
    rep['E1'] = {'k0': k0, 'klassik': st1, 'mess': m1, 'foto': S.foto('s4b_e1_spuren_ff.png')}
    log('E1', json.dumps({'k0': k0, 'klassik': st1, 'fx': m1['fx']}, ensure_ascii=False)[:1400])
    fx1 = m1['fx'] or {}
    pruef('E1 Spuren: klassik legt Abschnitte (Vollbremsung), der Zeichner bekommt sie als Splats', st1['kopf'] > k0 and fx1.get('gesetzt', 0) > 0 and ((fx1.get('seite') or {}).get('splatsSumme') or 0) > 0, {'kopf': [k0, st1['kopf']], **{k: fx1.get(k) for k in ('gelesen', 'gesetzt', 'verworfen')}, 'seite': fx1.get('seite')})
    # 2: Drift (Einlenken mit 65 km/h, Leicht + Brachial) → Spuren + Reifenqualm; eingefroren zurück vor die Stelle
    S.ev('__game.freeze(false)')
    i2 = g['idx'] + int(120 / mpi)
    S.ev('__game.teleport(%d, 18)' % i2)
    S.ev('__game.freeze(true)')
    k2 = S.ev('__game.fx.skids.head')
    ver2 = []
    for inp in ['{ throttle: 1, steer: 1, brake: 0 }'] * 4 + ['{ throttle: 1, steer: 0.2, brake: 0 }'] * 3:
        S.ev('__game.sim(0.15, %s)' % inp)
        ver2.append(S.ev(KLASSIK))
    S.bilder(2)
    S.ev(ZURUECK + '(%d)' % (i2 - int(14 / mpi)))
    S.bilder(4)
    m2 = S.fx()
    rep['E2'] = {'verlauf': ver2, 'mess': m2, 'foto': S.foto('s4b_e2_drift_qualm_ff.png')}
    log('E2', json.dumps({'verlauf': ver2[-3:], 'fx': m2['fx']}, ensure_ascii=False)[:1400])
    fx2 = m2['fx'] or {}
    pruef('E2 Qualm: Drift → Reifenqualm aus den klassik-Partikeln im Zeichner', max(v['qualm'] for v in ver2) > 0 and (fx2.get('qualm') or 0) > 0 and ((fx2.get('seite') or {}).get('teile') or 0) > 0, {'klassik_qualm': [v['qualm'] for v in ver2], 'kopf': [k2, ver2[-1]['kopf']], **{k: fx2.get(k) for k in ('teile', 'qualm', 'staub', 'ohneArt')}})
    # 2b: Staub – mit 45 km/h voll eingelenkt über den Rand auf die Wiese
    S.ev('__game.freeze(false)')
    i3 = g['idx'] + int(200 / mpi)
    S.ev('__game.teleport(%d, 13)' % i3)
    S.ev('__game.freeze(true)')
    ver3 = []
    for i in range(16):
        S.ev('__game.sim(0.15, { throttle: 1, steer: %s, brake: 0 })' % ('1' if i < 6 else '0'))
        st = S.ev(KLASSIK)
        ver3.append(st)
        if i >= 6 and st['mat'].count(8) >= 2 and st['teile'] > 12:
            break
    S.bilder(4)
    m3 = S.fx()
    rep['E2b'] = {'verlauf': ver3[-5:], 'mess': m3, 'foto': S.foto('s4b_e2b_staub_ff.png')}
    log('E2b', json.dumps({'verlauf': ver3[-3:], 'fx': m3['fx']}, ensure_ascii=False)[:1200])
    fx3 = m3['fx'] or {}
    pruef('E2b Staub: Räder auf der Wiese → Staub aus den klassik-Partikeln im Zeichner', (fx3.get('staub') or 0) > 0, {'klassik': ver3[-1], **{k: fx3.get(k) for k in ('teile', 'qualm', 'staub', 'ohneArt')}})
    # 3: Funken beim Aufprall – Auto 3,5 m anheben und fallen lassen (Karosserie schlägt auf, lastImpact > 3)
    S.ev('__game.freeze(false)'); S.ev("__game.cam('chase')")
    i4 = g['idx'] + int(60 / mpi)
    S.ev('(() => { __game.teleport(%d, 10); __game.race.car.pos.y += 3.5; return 1; })()' % i4)
    S.ev('__game.freeze(true)')
    ver4 = []
    for i in range(60):
        S.ev('__game.sim(0.04, { throttle: 0, steer: 0, brake: 0 })')
        st = S.ev(KLASSIK)
        ver4.append(st)
        if st['funken'] > 0:
            break
    S.ev('__game.sim(0.04)')
    S.bilder(3)
    m4 = S.fx()
    rep['E3'] = {'verlauf': ver4[-6:], 'mess': m4, 'foto': S.foto('s4b_e3_funken_ff.png')}
    log('E3', json.dumps({'letzte': ver4[-3:], 'fx': m4['fx']}, ensure_ascii=False)[:1400])
    fx4 = m4['fx'] or {}
    pruef('E3 Funken: Aufprall nach Fall aus 3,5 m – klassik erzeugt Funken, der Zeichner zeichnet sie als Striche', ver4[-1]['funken'] > 0 and ((fx4.get('seite') or {}).get('funkenMax') or 0) > 0, {'klassik': ver4[-1], 'seite': fx4.get('seite'), 'funken': fx4.get('funken')})
    S.ev('__game.freeze(false)')
    m3 = m4
    # 4: Menü – Zähler 0, Textur geleert (neue Generation)
    gen0 = ((m3['fx'] or {}).get('seite') or {}).get('gen')
    S.ev('__game.toMenu()')
    S.warte('__game.mode === "menu"', 60000, 'Menü')
    S.bilder(3)
    m4 = S.fx()
    sei = (m4['fx'] or {}).get('seite') or {}
    rep['E4'] = {'mess': m4, 'foto': S.foto('s4b_e4_menu_ff.png')}
    pruef('E4 nach „Zurück ins Menü“: 0 Splats, 0 Partikel, 0 Funken im Bild, neue Generation (Textur leer)', sei.get('splats') == 0 and sei.get('teile') == 0 and sei.get('funken') == 0 and sei.get('gen') != gen0, {'seite': sei, 'gen_vorher': gen0})
    # 5: Neustart – derselbe Start: keine alten Spuren im Bild
    S.ev('__game.start({ autopilot: false })')
    S.warte('__game.race && (__game.race.state === "countdown" || __game.race.state === "running")', 240000, 'Neustart')
    S.bilder(4)
    m5 = S.fx()
    sei5 = (m5['fx'] or {}).get('seite') or {}
    rep['E5'] = {'mess': m5, 'foto': S.foto('s4b_e5_neustart_ff.png')}
    pruef('E5 Neustart: Zähler 0, Spur-Generation neu', sei5.get('splats') == 0 and sei5.get('teile') == 0 and sei5.get('funken') == 0 and sei5.get('gen') != sei.get('gen'), {'seite': sei5})
    # 6: Streckenwechsel
    S.ev('__game.toMenu()')
    a0 = S.ev('__ff.auftraege')
    S.ev('(() => { __game.newTrack(4711, 1, "3d", false, 3); return 1; })()')
    S.warte('__ff.auftraege > %d' % a0, 120000, 'neuer Auftrag')
    S.bereit('4711-1-3dp', 'neue Welt bereit')
    S.bilder(3)
    m6 = S.fx()
    sei6 = (m6['fx'] or {}).get('seite') or {}
    rep['E6'] = {'mess': m6, 'job': S.ev('__ff.job()'), 'foto': S.foto('s4b_e6_wechsel_ff.png')}
    pruef('E6 Streckenwechsel: Welt bereit, Zähler 0, Raster der neuen Welt da', rep['E6']['job']['phase'] == 'bereit' and sei6.get('splats') == 0 and sei6.get('teile') == 0 and sei6.get('funken') == 0 and (m6['fx'] or {}).get('gitter'), {'seite': sei6, 'gitter': (m6['fx'] or {}).get('gitter')})
    rep['errs'] = {'pageerror': S.errs, 'errs': S.ev('window.__errs'), 'errsI': S.ev('%s.__errs || []' % IFR), 'abrufe': FEHLABRUF[-10:], 'gesamt_s': round(time.time() - S.t0, 1)}
    pruef('keine Seitenfehler (klassik und iframe)', not S.errs and not rep['errs']['errs'] and not rep['errs']['errsI'], rep['errs'])
    S.cx.close()


GLZ = """(() => { const w = document.getElementById('ffbild').contentWindow; if (window.gc) window.gc(); return { iframe: Object.assign({}, w.__glz), klassik: Object.assign({}, window.__glz),
  heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10, heapIframeMB: Math.round(w.performance.memory.usedJSHeapSize / 1048576 * 10) / 10 }; })()"""
GLZ_INIT = r"""
(function(){const Z=(window.__glz={buf:0,tex:0,vao:0,fb:0,rb:0});const P=window.WebGL2RenderingContext&&WebGL2RenderingContext.prototype;if(!P)return;
 const mk=(n,k)=>{const f=P[n];P[n]=function(){const r=f.apply(this,arguments);if(r)Z[k]++;return r}};
 const rm=(n,k)=>{const f=P[n];P[n]=function(x){if(x&&!x.__weg){Z[k]--;try{x.__weg=1}catch(e){}}return f.apply(this,arguments)}};
 mk('createBuffer','buf');rm('deleteBuffer','buf');mk('createTexture','tex');rm('deleteTexture','tex');mk('createVertexArray','vao');rm('deleteVertexArray','vao');
 mk('createFramebuffer','fb');rm('deleteFramebuffer','fb');mk('createRenderbuffer','rb');rm('deleteRenderbuffer','rb');})();
"""


def teil_s(br, base, rep):
    """Namensschilder: 3 Gegner, Rennen mit Autopilot; Seitenfoto mit Schildern, dann Schilder aus (wie die Einstellung beim Rennstart:
    gegnerVis.schilder) → keine; Zahl der Schilder in der Ebene = Zahl der sichtbaren klassik-Sprites im Bild."""
    S = Seite(br, base, 'ff=1&ffscale=0.6&ffq=0&fftrees=0.2&fffps=1&nosw&seed=4711&d=2&g=1&p=1&gegner=3')
    S.bereit('4711-2-gp')
    S.ev("(() => { const s = __game.store.settings; s.assist = 'medium'; s.ghost = false; s.cam = 'chase'; s.cine = false; s.gegnerSchilder = true; })()")
    S.ev('__game.start({ autopilot: true })')
    S.warte('__game.race && __game.race.state === "running" && __game.race.time >= 1.5', 480000, 'Rennen läuft')
    S.ev('__game.freeze(true)')
    S.bilder(4)
    lage = S.ev("""(() => { const c = __game.camera.position, gv = __game.gegnerVis; return gv.autos.slice(0, gv.aktiv).map((A) => ({ m: Math.round(c.distanceTo(A.car.root.position) * 10) / 10,
        schild: A.tag.visible, opa: Math.round(A.tag.material.opacity * 100) / 100, breite_m: Math.round(A.tag.scale.x * 100) / 100 })); })()""")
    n_an = S.ev('__ff.mess().ff.schilder')
    els = S.ev("[...document.querySelectorAll('#ffschilder canvas')].filter((c) => c.style.display !== 'none').map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), c.style.opacity]; })")
    rep['S1'] = {'lage': lage, 'schilder': n_an, 'rechtecke': els, 'seite': S.seitenfoto('s4b_s1_schilder_seite.png'), 'foto': S.foto('s4b_s1_schilder_ff.png'), 'gegner': S.ev('__game.gegner.fahrer.map((g) => g.info.nummer + " " + g.info.name)')}
    log('S1', json.dumps(rep['S1'], ensure_ascii=False)[:1200])
    sichtbar = len([x for x in lage if x['schild']])
    pruef('S1 Schilder: so viele in der Ebene wie klassik sichtbare Schild-Sprites hat (im Bild), mindestens eins', n_an >= 1 and n_an <= sichtbar, {'ebene': n_an, 'klassik_sichtbar': sichtbar, 'lage': lage})
    S.ev('__game.gegnerVis.schilder = false')
    S.ev('__game.freeze(false)'); S.bilder(2); S.ev('__game.freeze(true)'); S.bilder(2)
    n_aus = S.ev('__ff.mess().ff.schilder')
    rep['S2'] = {'schilder': n_aus, 'seite': S.seitenfoto('s4b_s2_ohne_schilder_seite.png')}
    pruef('S2 Einstellung aus (gegnerVis.schilder = false): keine Schilder', n_aus == 0, n_aus)
    S.ev('__game.gegnerVis.schilder = true; __game.freeze(false)')
    S.ev('__game.toMenu()'); S.warte('__game.mode === "menu"', 60000, 'Menü'); S.bilder(2)
    n_menu = S.ev('__ff.mess().ff.schilder')
    pruef('S3 im Menü: keine Schilder', n_menu == 0, n_menu)
    rep['errs'] = {'pageerror': S.errs, 'errs': S.ev('window.__errs'), 'errsI': S.ev('%s.__errs || []' % IFR), 'abrufe': FEHLABRUF[-10:], 'gesamt_s': round(time.time() - S.t0, 1)}
    pruef('keine Seitenfehler (klassik und iframe)', not S.errs and not rep['errs']['errs'] and not rep['errs']['errsI'], rep['errs'])
    S.cx.close()


def teil_k(br, base, rep):
    """Kosten und Speicher: drei Rennen mit 5 Gegnern (Autopilot, Drift in den Kurven). Rennen 1: Zeit je F&F-Bild mit Effekten,
    ohne (__ff.fxAus) und wieder mit (A/B/A je 8 Bilder). Jedes Rennen bis ins Ziel vorgespult → Zielshow mit Feuerwerk (Ebene über
    dem F&F-Bild; Rennen 1: Seitenfoto und Zeichenzeit), dann Menü: WebGL-Puffer/Texturen/VAOs (Zähler um create*/delete*) und Heap."""
    S = Seite(br, base, 'ff=1&ffscale=0.6&ffq=0&fftrees=0.2&fffps=1&nosw&seed=4711&d=2&g=1&p=1&gegner=5', init=GLZ_INIT)
    S.bereit('4711-2-gp')
    S.ev("(() => { const s = __game.store.settings; s.assist = 'medium'; s.ghost = false; s.cam = 'chase'; s.cine = false; s.gegnerSchilder = true; })()")
    rep['speicher'] = [{'nach': 'bereit', **S.ev(GLZ)}]
    med = lambda L: sorted(L)[len(L) // 2] if L else None
    for rn in (1, 2, 3):
        S.ev('__game.start({ autopilot: true })')
        S.warte('__game.race && __game.race.state === "running" && __game.race.time >= 0.5', 480000, 'Rennen %d läuft' % rn)
        S.ev('__game.sim(22)')
        S.bilder(3)
        if rn == 1:
            ab = {}
            for name, aus in (('mit1', False), ('ohne', True), ('mit2', False)):
                S.ev('__ff.fxAus = %s' % ('true' if aus else 'false'))
                S.bilder(2)
                f0 = S.ev('__ff.frames')
                S.bilder(8)
                m = S.fx()
                ab[name] = {'msL': S.ev('(__ff.msL || []).slice(-8)'), 'fx': {k: (m['fx'] or {}).get(k) for k in ('teile', 'funken', 'gesetzt', 'ms')}, 'seite': {k: ((m['fx'] or {}).get('seite') or {}).get(k) for k in ('splats', 'teile', 'teileMax', 'funkenMax', 'splatsSumme')}, 'autos': S.ev('__ff.autos'), 'frames': S.ev('__ff.frames') - f0}
                ab[name]['median'] = med(ab[name]['msL'])
            S.ev('__ff.fxAus = false')
            rep['kosten'] = ab
            log('Kosten A/B/A', json.dumps(ab, ensure_ascii=False)[:1500])
            rep['K1_foto'] = S.foto('s4b_k1_drift5_ff.png')
            # Namensschilder (5 Gegner): Ebene über dem Bild = sichtbare klassik-Schild-Sprites im Bild; aus → keine; wieder an
            S.ev('__game.freeze(true)')
            S.bilder(2)
            lage = S.ev("""(() => { const c = __game.camera.position, gv = __game.gegnerVis; return gv.autos.slice(0, gv.aktiv).map((A) => ({ m: Math.round(c.distanceTo(A.car.root.position) * 10) / 10,
                schild: A.tag.visible, opa: Math.round(A.tag.material.opacity * 100) / 100 })); })()""")
            n_an = S.ev('__ff.mess().ff.schilder')
            els = S.ev("[...document.querySelectorAll('#ffschilder canvas')].filter((c) => c.style.display !== 'none').map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), c.style.opacity]; })")
            rep['S1'] = {'lage': lage, 'schilder': n_an, 'rechtecke': els, 'seite': S.seitenfoto('s4b_s1_schilder_seite.png')}
            log('S1', json.dumps(rep['S1'], ensure_ascii=False)[:1000])
            sichtbar = len([x for x in lage if x['schild']])
            pruef('S1 Namensschilder: Ebene zeigt höchstens so viele wie klassik sichtbare Schild-Sprites hat, mindestens eins', 1 <= n_an <= sichtbar, {'ebene': n_an, 'klassik_sichtbar': sichtbar, 'rechtecke': els})
            S.ev('__game.gegnerVis.schilder = false'); S.ev('__game.freeze(false)'); S.ev('__game.sim(0.05)'); S.ev('__game.freeze(true)'); S.bilder(2)
            n_aus = S.ev('__ff.mess().ff.schilder')
            pruef('S2 Einstellung „Namen-Schilder“ aus: keine Schilder', n_aus == 0, n_aus)
            S.ev('__game.gegnerVis.schilder = true'); S.ev('__game.freeze(false)')
        f0 = S.ev('(__ff.mess().ff.feuerwerk.seite || {}).feuerSumme || 0')
        S.ev('__game.sim(175)')
        S.warte('__game.race && __game.race.state === "finished" && !!__game.show', 240000, 'Ziel %d' % rn)
        try:
            S.warte('(__ff.mess().ff.feuerwerk.seite || {}).feuerSumme > %d && __game.pyro.mesh && __game.pyro.mesh.visible && __game.pyro.tau > 1.0' % (f0 + 50), 400000, 'Feuerwerk %d' % rn)
            fw = S.ev('__ff.mess().ff.feuerwerk')
            if rn == 1:
                S.ev('__game.freeze(true)')
                S.bilder(1)
                rep['F1'] = {'feuerwerk': S.ev('__ff.mess().ff.feuerwerk'), 'ff': S.foto('s4b_f1_feuerwerk_ff.png'), 'msL': S.ev('(__ff.msL || []).slice(-6)'), 'tau': S.ev('__game.pyro.tau'), 'teile': S.ev('__game.pyro.plan.n')}
                S.ev('__game.freeze(false)')
                log('F1', json.dumps(rep['F1'], ensure_ascii=False)[:900])
            rep.setdefault('feuerwerk', []).append(fw)
        except Exception as e:
            rep.setdefault('feuerwerk', []).append({'fehler': str(e)[:200]})
        S.ev('__game.skipShow()')
        S.ev('__game.toMenu()')
        S.warte('__game.mode === "menu"', 60000, 'Menü %d' % rn)
        S.bilder(3)
        rep['speicher'].append({'nach': 'Rennen %d' % rn, **S.ev(GLZ), 'fx': (S.fx()['fx'] or {}).get('seite')})
        log('Speicher', json.dumps(rep['speicher'][-1], ensure_ascii=False)[:600])
    sp = rep['speicher']
    gleich = lambda a, b: {k: a[k] for k in ('buf', 'tex', 'vao', 'fb', 'rb')} == {k: b[k] for k in ('buf', 'tex', 'vao', 'fb', 'rb')}
    pruef('K Speicher: WebGL-Puffer/Texturen/VAOs nach Rennen 2 und 3 gleich (iframe und klassik)', gleich(sp[2]['iframe'], sp[3]['iframe']) and gleich(sp[2]['klassik'], sp[3]['klassik']), [{k: v for k, v in x.items() if k != 'fx'} for x in sp])
    k = rep.get('kosten') or {}
    pruef('K Kosten gemessen: mit/ohne/mit Effekten, Effekte im Bild nur in den Mit-Fenstern', all(k.get(n, {}).get('median') for n in ('mit1', 'ohne', 'mit2')) and (k['ohne']['seite']['teile'] or 0) == 0, {n: (v.get('median'), v.get('seite')) for n, v in k.items()})
    fw = rep.get('feuerwerk') or []
    pruef('F Feuerwerk als Leuchtpunkte des Zeichners in allen drei Zielshows', len(fw) == 3 and all(x.get('bilder', 0) >= 1 and ((x.get('seite') or {}).get('feuerMax') or 0) > 0 for x in fw), fw)
    rep['errs'] = {'pageerror': S.errs, 'errs': S.ev('window.__errs'), 'errsI': S.ev('%s.__errs || []' % IFR), 'abrufe': FEHLABRUF[-10:], 'gesamt_s': round(time.time() - S.t0, 1)}
    pruef('keine Seitenfehler (klassik und iframe)', not S.errs and not rep['errs']['errs'] and not rep['errs']['errsI'], rep['errs'])
    S.cx.close()


def teil_d(br, base, rep):
    """Fehlersuche Spuren: zeichnet der Zeichner Splats sichtbar? D0 ohne, D1 mit eingespeisten Test-Splats (Stärke 1, vor dem
    Auto quer und längs), D2 nach einer Vollbremsung (klassik-Spuren), mit Lage der Spuren relativ zur Kamera."""
    S = Seite(br, base, 'ff=1&ffscale=0.6&ffq=0&fftrees=0.2&fffps=1&nosw&seed=4711&d=2&g=1&p=1&gegner=0')
    S.bereit('4711-2-gp')
    S.ev("(() => { const s = __game.store.settings; s.assist = 'easy'; s.ghost = false; s.cam = 'chase'; s.cine = false; })()")
    S.ev('__game.start({ autopilot: false })')
    S.warte('__game.race && __game.race.state === "running" && __game.race.time >= 0.1', 480000, 'Rennen läuft')
    g = S.ev(GERADE)
    S.ev('__game.teleport(%d, 0)' % g['idx'])
    S.ev('__game.sim(0.5)')
    S.ev('__game.freeze(true)')
    S.bilder(3)
    rep['D0'] = S.foto('s4b_d0_ohne_ff.png')
    # Test-Splats: im Iframe FFR.post umhüllen – 6 m vor dem Auto ein Kreuz (halbe Breite 0,13 und 0,4), Stärke 1 und 0,3
    lage = S.ev("""(() => { const c = __game.race.car, F = c.frame, p = c.pos; const f = [F.f.x, F.f.z], l = Math.hypot(f[0], f[1]) || 1; f[0] /= l; f[1] /= l;
      const r = [-f[1], f[0]], m = [p.x + f[0] * 8, p.z + f[1] * 8]; const w = document.getElementById('ffbild').contentWindow, R = w.FFR, post = R.post;
      const T = new Float32Array(8 * 4), set = (i, a, b, h, s) => { T.set([a[0], a[1], b[0], b[1], h, 0, s, 0], 8 * i); };
      set(0, [m[0] - r[0] * 3, m[1] - r[1] * 3], [m[0] + r[0] * 3, m[1] + r[1] * 3], 0.13, 1);
      set(1, [m[0] - f[0] * 3, m[1] - f[1] * 3], [m[0] + f[0] * 3, m[1] + f[1] * 3], 0.4, 1);
      set(2, [m[0] + r[0] * 2 - f[0] * 4, m[1] + r[1] * 2 - f[1] * 4], [m[0] + r[0] * 2 + f[0] * 4, m[1] + r[1] * 2 + f[1] * 4], 0.13, 0.3);
      set(3, [m[0] - r[0] * 2 - f[0] * 4, m[1] - r[1] * 2 - f[1] * 4], [m[0] - r[0] * 2 + f[0] * 4, m[1] - r[1] * 2 + f[1] * 4], 0.13, 0.6);
      let n = 0; R.post = function (qa, o) { const q = post.call(this, qa, o); if (n++ < 3) { qa.tk = T; qa.tkn = 4; } return q; };
      return { auto: [p.x, p.y, p.z].map((x) => Math.round(x * 10) / 10), mitte: m.map((x) => Math.round(x * 10) / 10), kamera: __game.camera.position.toArray().map((x) => Math.round(x * 10) / 10) }; })()""")
    log('D1 Lage', lage)
    S.ev('__game.freeze(false)'); S.ev('__game.freeze(true)')
    S.bilder(4)
    rep['D1'] = {'lage': lage, 'foto': S.foto('s4b_d1_testsplats_ff.png')}
    # D2: Vollbremsung aus 90 km/h, Spuren hinter dem Auto; Kamera „far“
    S.ev('__game.freeze(false)')
    S.ev('__game.teleport(%d, 25)' % (g['idx'] + 30))
    S.ev('__game.freeze(true)')
    S.ev('__game.sim(0.3, { throttle: 1, steer: 0, brake: 0 })')
    k0 = S.ev('__game.fx.skids.head')
    S.ev('__game.sim(1.2, { throttle: 0, steer: 0.1, brake: 1 })')
    st = S.ev(KLASSIK)
    lage2 = S.ev("""(() => { const f = __game.fx.skids, P = f.pos, c = __game.camera.position, h = f.head; const out = [];
      for (let k = 1; k <= 8; k++) { const i = ((h - k * 6) % f.max + f.max) % f.max, o = i * 12; out.push({ p: [P[o], P[o + 1], P[o + 2]].map((x) => Math.round(x * 10) / 10), a: Math.round(f.alpha[i * 4] * 100) / 100, abstand: Math.round(Math.hypot(P[o] - c.x, P[o + 1] - c.y, P[o + 2] - c.z) * 10) / 10 }); }
      return { kamera: [c.x, c.y, c.z].map((x) => Math.round(x * 10) / 10), auto: __game.race.car.pos.toArray ? __game.race.car.pos.toArray().map((x) => Math.round(x * 10) / 10) : null, spuren: out }; })()""")
    log('D2', {'k0': k0, 'klassik': st, 'lage': lage2})
    S.bilder(4)
    rep['D2'] = {'k0': k0, 'klassik': st, 'lage': lage2, 'fx': S.fx()['fx'], 'foto': S.foto('s4b_d2_bremsen_chase_ff.png')}
    S.ev("__game.cam('far')"); S.ev('__game.freeze(false)'); S.ev('__game.freeze(true)'); S.bilder(3)
    rep['D2']['far'] = S.foto('s4b_d2_bremsen_far_ff.png')
    rep['errs'] = {'pageerror': S.errs, 'errs': S.ev('window.__errs'), 'errsI': S.ev('%s.__errs || []' % IFR), 'abrufe': FEHLABRUF[-10:]}
    log('D fertig', json.dumps(rep.get('D2', {}).get('fx'), ensure_ascii=False)[:600])
    S.cx.close()


def main():
    os.makedirs(SHOTS, exist_ok=True)
    from playwright.sync_api import sync_playwright
    srv = serve(ROOT)
    base = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
    rep = {'start': time.strftime('%Y-%m-%d %H:%M:%S'), 'teil': TEIL, 'argv': sys.argv[1:]}
    try:
        with sync_playwright() as p:
            br = p.chromium.launch(headless=True, args=ARGS)
            {'E': teil_e, 'S': teil_s, 'K': teil_k, 'D': teil_d}[TEIL](br, base, rep)
            br.close()
    except Exception as e:
        pruef('Ablauf ohne Ausnahme', False, str(e)[:600])
    finally:
        srv.shutdown()
        srv.server_close()
        rep['ok'], rep['fehler'] = len(OK), ERR
        with open(os.path.join(OUTD, 'browser_s4b_%s.json' % TEIL), 'w') as f:
            json.dump(rep, f, ensure_ascii=False, indent=1)
        log('%d ok, %d Fehler' % (len(OK), len(ERR)))
    sys.exit(1 if ERR else 0)


if __name__ == '__main__':
    main()
