#!/usr/bin/env python3
"""Packt die gebaute index.html wie das Original: beide Skripte (ws + js) als ein LZMA-Strom (lc=4, lp=0, pb=0, roh),
Base64 im Entpacker-Skript `pk` des Originals. Aufruf: pack.py <ein.html> <aus.html>"""
import sys, lzma, base64, re
src = open(sys.argv[1], encoding='utf-8').read()
orig = open(__file__.rsplit('/tools/', 1)[0] + '/ref/original_v10.html', encoding='utf-8').read()
a = src.index('<script id="ws">'); m = src.index('</script><script id="js">', a); b = src.index('</script>', m + 10)
ws = src[a + 16:m]; js = src[m + len('</script><script id="js">'):b]
data = (ws + '\0' + js).encode('utf-8')
comp = lzma.compress(data, format=lzma.FORMAT_RAW, filters=[{'id': lzma.FILTER_LZMA1, 'lc': 4, 'lp': 0, 'pb': 0, 'dict_size': 1 << 26, 'preset': 9 | lzma.PRESET_EXTREME, 'nice_len': 273, 'mf': lzma.MF_BT4, 'depth': 0}])
pa = orig.index('<script id="pk">'); pb = orig.index('</script>', pa)
pk = orig[pa:pb]
i = pk.index('atob("') + 6; j = pk.index('")', i)
tail = pk[j:]
tail2, n = re.subn(r'\),(\d+)\)\)\.split\(', lambda mo: '),%d)).split(' % len(data), tail, count=1)
assert n == 1
out = src[:a] + pk[:i] + base64.b64encode(comp).decode() + tail2 + '</script>' + src[b + len('</script>'):]
open(sys.argv[2], 'w', encoding='utf-8').write(out)
print('roh', len(data), '→ lzma', len(comp), '→ html', len(out.encode('utf-8')))
