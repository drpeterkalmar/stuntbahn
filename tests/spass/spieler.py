# Spielspaß-Prüfung (Methode: ~/.hermes/skills/creative/3d-webgame-vision-loop/references/spielspass-pruefung.md)
# Skript-Spieler für drei Szenario-Gruppen, Handy hoch + quer (Pixel 7), stumm, EIN Browser, nach jeder Gruppe zu.
#   G1 Einstieg (erste 60 s): frischer Spieler (leerer Speicher), Menü, „Losfahren“ tippen, Gas/Lenken mit dem Daumen
#   G2 Kernschleife (2–3 min): Mittel + 5 Gegner, Daumen-Bot auf den Touch-Tasten (digital, wie ein Mensch),
#      Checkpoints, Stunts, Crash, Reset, Nitro/Hüpfer
#   G3 Fortschritt/Ende: Sieg (Autopilot-Eingaben im Zeitraffer), Ergebnis, „Nochmal“, Niederlage (zaghaft fahren),
#      Pause → Neustart, „Neue Strecke“
# Spur: tests/spass/shots/<gruppe>/trace_<ori>.json (Takt, Eingabe, Zustand, Ereignisse) + Bilder <ori>_NN_<was>.png
# Aufruf: python3 tests/spass/spieler.py g1|g2|g3 [quer|hoch|beide] [--live] [--q "&zusatz=1"]
#   --live: gegen https://drpeterkalmar.github.io/stuntbahn/ statt lokal
import sys, os, time, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from util import *

GRUPPE = sys.argv[1] if len(sys.argv) > 1 else 'g1'
ORI = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else 'beide'
LIVE = '--live' in sys.argv
ZUSATZ = sys.argv[sys.argv.index('--q') + 1] if '--q' in sys.argv else ''
TAG = sys.argv[sys.argv.index('--tag') + 1] if '--tag' in sys.argv else ''
LIVE_URL = 'https://drpeterkalmar.github.io/stuntbahn/'
SEED = '4711'
PORT = dict(PIXEL7_LAND, viewport={"width": 412, "height": 915})
DEVS = {'quer': PIXEL7_LAND, 'hoch': PORT}
OUT = os.path.join(HERE, 'shots', GRUPPE + (('_' + TAG) if TAG else ''))
os.makedirs(OUT, exist_ok=True)

# Ereignis-Spion: race.emit mitschreiben (je Rennen neu), Zähler der Spur
SPION = """() => { const r = __game.race; if (!r || r.__spy) return; const o = r.emit.bind(r); window.__spur = window.__spur || [];
  r.emit = (type, d = {}) => { const k = {}; for (const [a, b] of Object.entries(d)) if (typeof b !== 'object') k[a] = b;
    if (type !== 'count') window.__spur.push({ type, t: +r.time.toFixed(2), ...k }); return o(type, d); }; r.__spy = 1; }"""
ZUSTAND = """() => { const s = __game.state(), r = __game.race, c = r && r.car; const ts = window.__touchState || {};
  return { mode: s.mode, state: s.state, t: s.time && +s.time.toFixed(2), kmh: s.speed && Math.round(s.speed * 3.6), cp: s.cp, cps: s.cps, lap: s.lap,
    crashes: s.crashes, resets: s.resets, pen: s.penalties, stunts: r && r.stunts ? r.stunts.total : 0, onGround: s.onGround,
    pos: s.pos && s.pos.map((v) => +v.toFixed(1)), up: s.up && +s.up.toFixed(2), nan: s.pos ? !s.pos.every(Number.isFinite) : false,
    touch: { steer: ts.steer || 0, gas: ts.throttle || 0, bremse: ts.brake || 0 },
    platz: __game.ui.a && __game.ui.a.gegnerStand ? ((__game.ui.a.gegnerStand() || []).find((e) => e.spieler) || {}).platz : null,
    screen: document.body.dataset.mode, hud: !!document.querySelector('#hud.show') }; }"""
# Daumen: Touch-Taste (data-t L/R/G/B) per PointerEvent drücken/loslassen (wie Finger); Hälften-Modus über die Bildhälfte
DAUMEN = """([t, an]) => { const T = document.getElementById('touch'); const ids = { L: 41, R: 42, G: 43, B: 44 };
  const halves = T.classList.contains('halves');
  const el = [...T.querySelectorAll(halves ? '.half[data-t="' + t + '"]' : '.tb[data-t="' + t + '"]')].find((e) => e.getBoundingClientRect().width > 0);
  if (!el) return 'keine Taste ' + t; const b = el.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + b.height * 0.6;
  T.dispatchEvent(new PointerEvent(an ? 'pointerdown' : 'pointerup', { pointerId: ids[t], pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
  return 'ok'; }"""
# Daumen-Bot (Mensch am Handy): liest je Bild den Wunsch des Autopiloten (race.ap.out) und drückt digital ◀ ▶ GAS BREMSE;
# Reaktion: ein Daumen wechselt höchstens alle 0,12 s. Läuft in requestAnimationFrame (echte Zeit, echtes Bild).
BOT = """([an, zag]) => { if (window.__bot) { cancelAnimationFrame(window.__bot.id); for (const t of 'LRGB') window.__bot.down[t] && window.__bot.press(t, false); window.__bot = null; }
  if (!an) return 'aus'; const T = document.getElementById('touch'); const ids = { L: 51, R: 52, G: 53, B: 54 };
  const B = { down: {}, last: 0, n: 0, press(t, on) { const halves = T.classList.contains('halves');
      const el = [...T.querySelectorAll(halves ? '.half[data-t="' + t + '"]' : '.tb[data-t="' + t + '"]')].find((e) => e.getBoundingClientRect().width > 0);
      if (!el) return; const b = el.getBoundingClientRect();
      T.dispatchEvent(new PointerEvent(on ? 'pointerdown' : 'pointerup', { pointerId: ids[t], pointerType: 'touch', clientX: b.left + b.width / 2, clientY: b.top + b.height * 0.6, bubbles: true }));
      this.down[t] = on; } };
  const loop = (now) => { B.id = requestAnimationFrame(loop); const r = __game.race; if (!r || r.state !== 'running' || !r.ap || !r.ap.out) { for (const t of 'LRGB') B.down[t] && B.press(t, false); return; }
    if (now - B.last < 120) return; B.last = now; B.n++; const o = r.ap.out, halves = T.classList.contains('halves');
    const want = { L: o.steer < -0.15, R: o.steer > 0.15, G: !halves && o.throttle * zag > 0.45 && !(o.brake > 0.3), B: !halves && o.brake > 0.3 };
    for (const t of 'LRGB') if (!!B.down[t] !== want[t]) B.press(t, want[t]); };
  B.id = requestAnimationFrame(loop); window.__bot = B; return 'an'; }"""
SIEG_SIM = """([maxT, zag]) => { const G = __game; let t = 0; for (; t < maxT; t += 1 / 120) { const r = G.race; if (r.state === 'finished') break;
  const o = r.ap.out; G.sim(1 / 120, { steer: o.steer, throttle: o.throttle * zag, brake: o.brake }); } return { t, state: G.race.state }; }"""

SIEG_RS = int(os.environ.get('SIEG_RS', '14'))
NIEDER_RS = int(os.environ.get('NIEDER_RS', '11'))
LIVE_Q = '?'   # live: echte Seite inkl. Service Worker wie beim Nutzer


class Spieler:
    def __init__(s, pw, srv, ori):
        s.ori = ori; s.n = 0; s.spur = []; s.t0 = time.time(); s.bilder = []
        s.ses = Session(pw, LIVE_URL if LIVE else srv.base, device=DEVS[ori])
        if LIVE:
            s.ses.base = LIVE_URL
    def open(s, q):
        s.ses.open(q)
    def ev(s, js, a=None): return s.ses.ev(js, a)
    def z(s): return s.ev(ZUSTAND)
    def log(s, was, **k):
        try: s.ev(SPION)
        except Exception: pass
        e = s.ev("() => { const e = window.__spur || []; window.__spur = []; return e; }")
        z = s.z()
        rec = dict(takt=round(time.time() - s.t0, 2), was=was, zustand=z, ereignisse=e, **k)
        s.spur.append(rec)
        print(f'  [{rec["takt"]:6.1f}s] {was}: {z["state"]} t={z["t"]} {z["kmh"]} km/h CP {z["cp"]}/{z["cps"]} Crash {z["crashes"]} Platz {z["platz"]} {[x["type"] for x in e][:8]}', flush=True)
        return z
    def shot(s, was):
        s.n += 1
        name = f'{s.ori}_{s.n:02d}_{was}'
        p = os.path.join(OUT, name + '.png')
        s.ses.pg.screenshot(path=p)
        s.bilder.append(name + '.png')
        s.log('Bild ' + name)
        return name
    def burst(s, was, k=3, dt=0.18):
        for i in range(k):
            s.shot(f'{was}{chr(97 + i)}'); time.sleep(dt)
    def daumen(s, t, an): return s.ev(DAUMEN, [t, an])
    def warte_state(s, st, maxs=30):
        t0 = time.time()
        while time.time() - t0 < maxs:
            if s.ev("__game.race && __game.race.state") == st: return True
            time.sleep(0.1)
        return False
    def fertig(s):
        err = [e for e in s.ses.errors if 'GL Driver' not in e]
        s.spur.append(dict(takt=round(time.time() - s.t0, 2), was='Ende', fehler=err[:10], bilder=s.bilder))
        with open(os.path.join(OUT, f'trace_{s.ori}.json'), 'w') as f:
            json.dump(dict(gruppe=GRUPPE, ori=s.ori, live=LIVE, zusatz=ZUSATZ, seed=SEED, spur=s.spur), f, ensure_ascii=False, indent=1)
        pe = [e for e in err if e.startswith('PAGEERROR')]
        print(f'  {s.ori}: {len(s.bilder)} Bilder, pageerrors {len(pe)}, Fehler gesamt {len(err)} {err[:3]}', flush=True)
        s.ses.close()
        return pe


def g1(S):
    # frischer Spieler: kein Speicher, Startmenü wie beim ersten Besuch (Strecke des Tages / Standard)
    S.open(('?' if LIVE else '?nosw') + ZUSATZ)
    S.shot('menue')
    S.ses.tap('button[data-a=start]')
    time.sleep(0.4); S.shot('countdown')
    if not S.warte_state('running', 15): S.log('Countdown endet nicht')
    S.shot('los')
    # Daumen: im Leicht-Modus (Standard) gibt der Autopilot Gas, der Spieler lenkt mit den Bildhälften
    for t, dauer in (('L', 1.2), ('R', 1.2)):
        S.log(f'Daumen {t} drücken'); S.daumen(t, True); time.sleep(dauer * 0.6)
        S.shot(f'lenkt_{t}'); time.sleep(dauer * 0.4); S.daumen(t, False)
        S.log(f'Daumen {t} los')
    # Rest der ersten Minute: Daumen-Bot (lenkt wie der Autopilot es vorschlägt)
    S.ev(BOT, [True, 1.0]); t0 = time.time(); cp = S.z()['cp']; n = 0
    while time.time() - t0 < 48:
        time.sleep(0.5); z = S.z()
        if z['cp'] != cp and n < 4: S.burst('checkpoint', 2, 0.15); cp = z['cp']; n += 1
        if z['state'] == 'finished': break
    S.shot('nach60s')
    S.ev(BOT, [False, 1.0])


def g2(S):
    # Kernschleife: Mittel (Gas/Bremse/Lenken selbst), 5 Gegner, Daumen-Bot, 2–3 min
    S.open(('?' if LIVE else '?nosw') + f'&seed={SEED}&d=2&gegner=5&staerke=ebenbuertig' + ZUSATZ)
    S.ev("__game.setAssist('medium')")
    S.ev("__game.start({})")
    S.warte_state('running', 15); S.shot('start_mittel')
    S.ev(BOT, [True, 1.0]); t0 = time.time(); last = S.z(); nb = 0; extras = 0; reset_done = False; crash_done = False
    while time.time() - t0 < 150:
        time.sleep(0.3); z = S.z()
        if z['state'] == 'finished': S.shot('ziel'); break
        if z['cp'] != last['cp'] and nb < 10: S.burst('cp', 2, 0.12); nb += 2
        elif z['crashes'] > last['crashes'] and nb < 12: S.burst('crash', 3, 0.15); nb += 3
        elif z['stunts'] > last['stunts'] and nb < 12: S.burst('stunt', 2, 0.15); nb += 2
        if time.time() - t0 > 25 and extras == 0: S.log('Nitro tippen'); S.ses.tap('#hud .xb[data-x=nitro]'); S.burst('nitro', 2, 0.2); extras += 1
        if time.time() - t0 > 55 and not crash_done:
            # Fehler provozieren: Daumen hart rechts + Gas, bis Crash oder Wiese
            S.ev(BOT, [False, 1.0]); S.log('absichtlich abkommen'); S.daumen('G', True); S.daumen('R', True); time.sleep(2.2)
            S.shot('abgekommen'); S.daumen('R', False); S.daumen('G', False); crash_done = True
            S.log('Reset tippen'); S.ses.tap('button[data-a=reset]'); time.sleep(0.5); S.burst('nach_reset', 2, 0.3); reset_done = True
            S.ev(BOT, [True, 1.0])
        if time.time() - t0 > 90 and extras == 1: S.log('Hüpfer tippen'); S.ses.tap('#hud .xb[data-x=hop]'); S.burst('huepfer', 2, 0.2); extras += 1
        last = z
    S.shot('ende_g2')
    S.ev(BOT, [False, 1.0])


def g3(S):
    # Sieg: Mittel, 5 Gegner locker, Autopilot-Eingaben im Zeitraffer bis kurz vor Ziel, letzte Sekunden echt
    S.open(('?' if LIVE else '?nosw') + f'&seed={SEED}&d=1&gegner=5&staerke=locker' + ZUSATZ)
    S.ev("__game.setAssist('medium')")
    # n2: fester Renn-Startwert (SIEG_RS) – ohne ihn hing Sieg/Platz 2–3 vom Zufall ab (gleich bei altem und neuem Stand,
    # tests/spass/spielnotizen.md); 14 = Sieg in 0.21.1 und n2
    S.ev(f"__game.start({{ seed: {SIEG_RS} }})"); S.warte_state('running', 15); S.log('Start Sieg-Lauf')
    r = S.ev(SIEG_SIM, [400, 1.0]); S.log('Zeitraffer fertig', sim=r)
    time.sleep(1.0); S.shot('sieg_ergebnis')
    S.ses.tap('button[data-a=retry]'); time.sleep(0.6); S.shot('nochmal_countdown')
    ok = S.warte_state('running', 15); z = S.log('nach Nochmal', ok=ok)
    # Pause → Neustart
    S.ses.tap('button[data-a=pause]'); time.sleep(0.4); S.shot('pause')
    S.ses.tap('#pause button[data-a=restart]'); time.sleep(0.6); S.shot('neustart')
    ok = S.warte_state('running', 12); time.sleep(1.5); S.shot('nach_neustart'); S.log('nach Neustart', ok=ok)
    # Niederlage: zaghaft (40 % Gas) mit stärkeren Gegnern → letzter Platz
    S.ev(f"__game.start({{ seed: {NIEDER_RS} }})"); S.warte_state('running', 15)   # n2: fester Startwert (11 = langsamster Lauf)
    r = S.ev(SIEG_SIM, [600, 0.45]); S.log('Zeitraffer zaghaft fertig', sim=r)
    time.sleep(1.0); S.shot('niederlage_ergebnis')
    S.ses.tap('button[data-a=next]'); time.sleep(2.5); S.shot('neue_strecke')
    S.log('nach Neue Strecke')


with (Server(os.environ.get('WURZEL') or ROOT) if not LIVE else open(os.devnull)) as srv, sync_playwright() as pw:
    oris = ['hoch', 'quer'] if ORI == 'beide' else [ORI]
    alle_pe = []
    for ori in oris:
        print('==', GRUPPE, ori, 'live' if LIVE else 'lokal', ZUSATZ, flush=True)
        S = Spieler(pw, srv if not LIVE else None, ori)
        try:
            {'g1': g1, 'g2': g2, 'g3': g3}[GRUPPE](S)
        except Exception as e:
            S.spur.append(dict(was='AUSNAHME', fehler=str(e)[:400])); print('AUSNAHME', e, flush=True)
            try: S.shot('ausnahme')
            except Exception: pass
        alle_pe += S.fertig()
    print('pageerrors gesamt', len(alle_pe))
    sys.exit(1 if alle_pe else 0)
