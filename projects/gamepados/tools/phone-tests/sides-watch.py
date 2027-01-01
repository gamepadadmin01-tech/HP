"""Only watches while he plays: every 5 s of the test server's log next to the side the phone is on. python sides-watch.py <most seconds>. Phone by USB cable. Ends 25 s after the play stops."""
import os, re, sys, subprocess, time
from ph import *
LOG = os.path.join(os.environ['LOCALAPPDATA'], 'GamepadServer', 'test-logs', 'server.log'); end = time.time() + int(sys.argv[1]); f = open(LOG, encoding='utf-8', errors='replace'); f.seek(0, 2)
part = ''; p = None; d = dw = pw = last = 0; T = {}; rot = []; played = 0; R = {'90': 'LEFT', '270': 'RIGHT'}
net = subprocess.run('netsh wlan show interfaces', capture_output=True, text=True, errors='replace').stdout
print('PC network:', *re.findall(r'^\s+(?:SSID|Channel|Signal)\s+: (.+?)\s*$', net, re.M), flush=True)
while time.time() < end and not (played and time.time() - played > 25):
    m = re.search(r'ROTATION_(\d+)', sh("dumpsys window displays | grep -m1 -oE 'mCurrentRotation=ROTATION_[0-9]+'")); rot.append((time.time(), R.get(m[1], m[1]) if m else '?'))
    part += f.read(); *L, part = part.split('\n')
    for l in L:
        if l.startswith('sessions='): ok = int(re.search(r' ok=(\d+)', l)[1]); w = int(re.search(r'pad_writes=(\d+)', l)[1]); d = 0 if p is None else ok - p; dw = w - pw; p, pw = ok, w
        m = re.search(r'longest=(\d+)', l); last = int(m[1]) if m else last
        m = re.search(r'handle time.*drained: avg=([\d.]+) max=(\d+)', l)
        if m and d > 200:
            played = time.time(); s = {x for t, x in rot if t > played - 5.2}; s = s.pop() if len(s) == 1 else 'TURNING'; T.setdefault(s, []).append((float(m[1]), last, dw / 5))
            print(time.strftime('%H:%M:%S'), s.ljust(7), '%3.0f/s waiting %s max %s gap %d ms, pad changes %.0f/s' % (d / 5, m[1], m[2], last, dw / 5), flush=True)
    time.sleep(.5)
for k, v in T.items(): print(k, 'blocks', len(v), '| slow', sum(x[0] >= 2.5 for x in v), '| waiting %.2f | longest gap %d ms | pad changes %.0f/s' % (sum(x[0] for x in v) / len(v), max(x[1] for x in v), sum(x[2] for x in v) / len(v)))
if not T: print('no play seen')
