# Spielspaß-Prüfung n1 (28.11.2026): Pause → „🔁 Neustart“ bzw. Pause → „☰ Menü“ → „Losfahren“ darf nicht eingefroren
# hängen bleiben (bis 0.21.0 blieb die Pause intern an: Countdown stand still, kein Pause-Menü sichtbar).
# Echte Taps, Pixel 7 quer, stumm. Aufruf: python3 tests/test_pause_neustart.py   (Zusatz-URL als 1. Argument, z. B. "&pausefix=0")
import sys, time
sys.path.insert(0, 'tests')
from util import *

Q = '?nosw&seed=1000&d=1' + (sys.argv[1] if len(sys.argv) > 1 else '')
bad = 0
def ok(c, m):
    global bad
    print(('OK   ' if c else 'FAIL ') + m, flush=True)
    if not c: bad += 1

def laeuft(s, maxs=12):
    t0 = time.time()
    while time.time() - t0 < maxs:
        st = s.ev("({ st: __game.race.state, t: __game.race.time })")
        if st['st'] == 'running' and st['t'] > 0.3: return True
        time.sleep(0.2)
    return False

with Server() as srv, sync_playwright() as pw:
    s = Session(pw, srv.base, device=PIXEL7_LAND)
    s.open(Q)
    s.ev("__game.setAssist('medium')")
    s.tap('button[data-a=start]')
    ok(laeuft(s), 'Start: Rennen läuft')
    # Pause → Neustart
    s.tap('#hud button[data-a=pause]')
    ok(s.ev("document.querySelector('#pause .card') !== null && getComputedStyle(document.getElementById('pause')).display !== 'none'"), 'Pause-Menü offen')
    s.tap('#pause button[data-a=restart]')
    ok(laeuft(s), 'Pause → Neustart: Countdown läuft ab, Rennen fährt')
    t1 = s.ev("__game.race.time"); time.sleep(1.0); t2 = s.ev("__game.race.time")
    ok(t2 > t1 + 0.3, f'Rennuhr läuft nach Neustart ({t1:.2f} → {t2:.2f})')
    # Pause → Menü → Losfahren
    s.tap('#hud button[data-a=pause]')
    s.tap('#pause button[data-a=menu]')
    time.sleep(0.5)
    s.tap('button[data-a=start]')
    ok(laeuft(s), 'Pause → Menü → Losfahren: Rennen fährt')
    # Pause → Weiter (darf weiter funktionieren)
    s.tap('#hud button[data-a=pause]'); t1 = s.ev("__game.race.time"); time.sleep(0.6)
    ok(abs(s.ev("__game.race.time") - t1) < 0.05, 'Pause hält die Uhr an')
    s.tap('#pause button[data-a=resume]'); time.sleep(0.8)
    ok(s.ev("__game.race.time") > t1 + 0.3, 'Weiter: Uhr läuft wieder')
    pe = [e for e in s.errors if e.startswith('PAGEERROR')]
    ok(not pe, f'0 pageerrors {pe[:3]}')
    s.close()
print('Pause/Neustart: ' + (f'{bad} FEHLER' if bad else 'alle Prüfungen grün'))
sys.exit(1 if bad else 0)
