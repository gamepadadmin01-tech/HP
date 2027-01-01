"""Reads the test server's log of a play: per 5 s the packets that came, how many waited each time, and the longest gap. Anchored on the file's last write.
python play-log.py [rotations.txt]   (adb logcat -d -v time lines with "rotation changed to": 1 = camera left, 3 = right)"""
import datetime as D, os, re, sys
p = os.path.join(os.environ['LOCALAPPDATA'], 'GamepadServer', 'test-logs', 'server.log')
L = open(p, encoding='utf-8', errors='replace').read().splitlines(); end = D.datetime.fromtimestamp(os.path.getmtime(p))
s = max(i for i, l in enumerate(L) if re.search(r'started 20\d\d', l)); start = D.datetime.strptime(re.search(r'started (\S+ \S+)', L[s])[1], '%Y-%m-%d %H:%M:%S.%f')
ix = [i for i in range(s, len(L)) if L[i].startswith('sessions=')]
if not ix: sys.exit('no blocks yet')
step = (end - start).total_seconds() / len(ix); rot = []
if len(sys.argv) > 1:
    for l in open(sys.argv[1], encoding='utf-8', errors='replace'):
        m = re.match(r'(\d\d)-(\d\d) (\d\d:\d\d:\d\d).*rotation changed to (\d)', l)
        if m: rot.append((D.datetime.strptime(f'{end.year}-{m[1]}-{m[2]} {m[3]}', '%Y-%m-%d %H:%M:%S'), m[4]))
print(f'started {start:%H:%M:%S}, blocks {len(ix)}, one every {step:.2f} s'); prev = None; T = {}
for k, i in enumerate(ix):
    t = start + D.timedelta(seconds=step * (k + 1)); ok = int(re.search(r' ok=(\d+)', L[i])[1]); d = ok - prev if prev is not None else 0; prev = ok
    b = re.search(r'drained: avg=([\d.]+) max=(\d+)', ' '.join(L[i + 1:i + 3])); g = re.search(r'longest=(\d+)', L[i + 1]) if i + 1 < len(L) else None
    if d < 350 or not b: continue
    side = {'1': 'LEFT', '3': 'RIGHT'}.get(next((r for a, r in reversed(rot) if a <= t), ''), '?'); slow = float(b[1]) >= 2.5
    T.setdefault(side, []).append(slow); print(f'{t:%H:%M:%S} {side:5} {d/5:4.0f}/s  {b[1]} waiting, max {b[2]}  gap {g[1] if g else "?"} ms {"SLOW" if slow else ""}')
for k, v in T.items(): print(k, 'slow', sum(v), 'of', len(v))
