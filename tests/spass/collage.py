# Richter-Material: je Gruppe/Ausrichtung eine Collage (Bilder nummeriert, zeitliche Reihenfolge) + kurze Spur als Text.
# Aufruf: python3 tests/spass/collage.py <gruppenordner> [...]   → tests/spass/shots/richter/<ordner>_<ori>.jpg + _spur.txt
import sys, os, json
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'shots', 'richter'); os.makedirs(OUT, exist_ok=True)
try: FONT = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 34)
except Exception: FONT = ImageFont.load_default()

def collage(ordner, ori):
    d = os.path.join(HERE, 'shots', ordner)
    files = sorted(f for f in os.listdir(d) if f.startswith(ori + '_') and f.endswith('.png'))
    if not files: return None
    tw, th = (300, 666) if ori == 'hoch' else (640, 288)
    cols = 6 if ori == 'hoch' else 3
    rows = (len(files) + cols - 1) // cols
    C = Image.new('RGB', (cols * tw, rows * th), (20, 20, 20)); g = ImageDraw.Draw(C)
    for i, f in enumerate(files):
        im = Image.open(os.path.join(d, f)).convert('RGB').resize((tw - 6, th - 6))
        x, y = (i % cols) * tw, (i // cols) * th
        C.paste(im, (x + 3, y + 3))
        g.rectangle([x + 3, y + 3, x + 64, y + 44], fill=(255, 230, 0)); g.text((x + 10, y + 6), str(i + 1), fill=(0, 0, 0), font=FONT)
    p = os.path.join(OUT, f'{ordner}_{ori}.jpg'); C.save(p, quality=82)
    # Spur kurz: Bildnummer → Zustand + Ereignisse dazwischen
    T = json.load(open(os.path.join(d, f'trace_{ori}.json')))
    L, ev = [], []
    for r in T['spur']:
        ev += [e['type'] for e in r.get('ereignisse', []) if e['type'] not in ('brakehint', 'xgain', 'xready')]
        z = r.get('zustand')
        if not z: continue
        if r['was'].startswith('Bild'):
            n = files.index(r['was'].split(' ', 1)[1] + '.png') + 1 if r['was'].split(' ', 1)[1] + '.png' in files else '?'
            L.append(f"Bild {n}: Bildschirm={z['screen']} Rennen={z['state']} Zeit={z['t']} Tempo={z['kmh']} CP={z['cp']}/{z['cps']} Crashs={z['crashes']} Resets={z['resets']} Platz={z['platz']} Daumen={z['touch']} | Ereignisse seit vorher: {ev}")
            ev = []
        else:
            L.append(f"  Eingabe/Schritt: {r['was']} → Rennen={z['state']} Zeit={z['t']} Tempo={z['kmh']} | Ereignisse: {ev}"); ev = []
    open(os.path.join(OUT, f'{ordner}_{ori}_spur.txt'), 'w').write('\n'.join(L) + '\n')
    return p

for o in sys.argv[1:]:
    for ori in ('hoch', 'quer'):
        print(collage(o, ori))
