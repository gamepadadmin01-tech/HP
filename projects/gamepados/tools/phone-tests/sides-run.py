"""Real app + real test server: presses a button and moves the stick all the time, ROTATE after each stretch, and reads the server's own log live.
python sides-run.py <stretches> [seconds each]   Phone by USB cable (so adb does not use the Wi-Fi), GamepadOS open, test server running. Positions: POCO X6 Pro, Standard Controller."""
import os, re, sys, threading, time
from ph import *
N = int(sys.argv[1]); S = int(sys.argv[2]) if len(sys.argv) > 2 else 24
LOG = os.path.join(os.environ['LOCALAPPDATA'], 'GamepadServer', 'test-logs', 'server.log'); B = []; go = True
def watch():
    f = open(LOG, encoding='utf-8', errors='replace'); f.seek(0, 2); part = ''; p = None; ok = d = pw = 0; last = None
    while go:
        part += f.read(); *L, part = part.split('\n')
        for l in L:
            if l.startswith('sessions='): ok = int(re.search(r' ok=(\d+)', l)[1]); w = int(re.search(r'pad_writes=(\d+)', l)[1]); d = 0 if p is None else ok - p; dw = w - pw; p, pw = ok, w
            m = re.search(r'longest=(\d+)', l); last = int(m[1]) if m else last
            m = re.search(r'drained: avg=([\d.]+) max=(\d+)', l)
            if m and p is not None: B.append((time.time(), d / 5, float(m[1]), int(m[2]), last, dw))
        time.sleep(.1)
pad = lambda: 'GamepadOS touch' in sh("dumpsys window windows | grep -o 'GamepadOS touch' | head -1")
if not pad():
    tap('Play', True); time.sleep(1); print('open', tap('Play Standard Controller')); time.sleep(4)
if not pad(): raise SystemExit('controller not on screen')
shot('sides0'); threading.Thread(target=watch, daemon=True).start(); R = {'90': 'LEFT', '270': 'RIGHT'}; seg = []
for n in range(N):
    if not pad(): print('controller closed, stop'); break
    rot = re.search(r'ROTATION_(\d+)', sh("dumpsys window displays | grep -m1 -oE 'mCurrentRotation=ROTATION_[0-9]+'"))[1]; a = time.time()
    sh(f"e=$(($(date +%s)+{S})); while [ $(date +%s) -lt $e ]; do input swipe 1705 688 1850 688 300; input tap 397 1005; input swipe 1850 688 1705 600 300; done", S + 20)
    seg.append((R.get(rot, rot), a, time.time())); sh('input tap 1613 76'); time.sleep(1.5)
time.sleep(5.5); go = False; T = {}
for side, a, b in seg:
    x = [q for q in B if a + 5 <= q[0] <= b + .5 and q[1] > 40]; T.setdefault(side, []).extend(x)
    print(side.ljust(5), ' | '.join('%.0f/s waiting %.2f max %d gap %s' % (q[1], q[2], q[3], q[4]) for q in x))
for k, v in T.items(): print(k, 'blocks', len(v), 'SLOW (2.5 or more waiting):', sum(q[2] >= 2.5 for q in v), 'mean waiting %.2f' % (sum(q[2] for q in v) / max(1, len(v))))
