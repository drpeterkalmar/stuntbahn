#!/usr/bin/env python3
"""Client fuer drv.py:  c.py <port> eval '<js>' | shot <path> | pshot <path> | key <k> [up] | press <k> | click x y | goto [page] | logs | quit"""
import sys, json, socket
port = int(sys.argv[1]); op = sys.argv[2]; a = sys.argv[3:]
cmd = {'op': op}
if op == 'eval': cmd['js'] = a[0]
elif op in ('shot', 'pshot'): cmd['path'] = a[0]
elif op == 'key': cmd['k'] = a[0]; cmd['down'] = not (len(a) > 1 and a[1] == 'up')
elif op == 'press': cmd['k'] = a[0]
elif op == 'click': cmd['x'] = float(a[0]); cmd['y'] = float(a[1])
elif op == 'goto' and a: cmd['page'] = a[0]
s = socket.create_connection(('127.0.0.1', port + 1), timeout=600)
s.sendall((json.dumps(cmd) + '\n').encode())
f = s.makefile('rb'); r = json.loads(f.readline())
print(json.dumps(r.get('r', r), ensure_ascii=False)[:6000] if r.get('ok') else 'ERR ' + json.dumps(r)[:3000])
