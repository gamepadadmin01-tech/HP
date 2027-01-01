"""After a play: the test server's PLAY lines next to the side the phone was on. Nothing runs during the play.
python play-report.py [minutes back, default 120]   Phone by USB cable with USB debugging, AFTER the play (Android keeps its last turns; read them the same day)."""
import datetime as D, os, re, subprocess, sys
ADB = r'D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe'; back = int(sys.argv[1]) if len(sys.argv) > 1 else 120
d = os.path.join(os.environ['LOCALAPPDATA'], 'GamepadServer', 'test-logs'); now = D.datetime.now(); P = []; day = None; prev = None
lines = [l for f in ('connection-record.old.log', 'connection-record.log') if os.path.exists(os.path.join(d, f)) for l in open(os.path.join(d, f), encoding='utf-8', errors='replace')]
t = now.replace(microsecond=0); out = []                       # lines carry the time only: walk back from now, a jump forward = the day before
for l in reversed(lines):
    m = re.match(r'(\d\d):(\d\d):(\d\d)\.\d+  (.*)', l)
    if not m: continue
    x = t.replace(hour=int(m[1]), minute=int(m[2]), second=int(m[3]))
    if x > t + D.timedelta(seconds=90): x -= D.timedelta(days=1)
    t = x
    if (now - x).total_seconds() > back * 60: break
    out.append((x, m[4]))
out.reverse(); turns = []
try:
    def sh(c): return subprocess.run([ADB, '-d', 'shell', c], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=30).stdout
    off = now - D.datetime.strptime(sh("date '+%Y-%m-%d %H:%M:%S'").strip(), '%Y-%m-%d %H:%M:%S')
    for m in re.finditer(r'(\d\d-\d\d \d\d:\d\d:\d\d)\.\d+ ROTATION_\d+ to ROTATION_(\d+)', sh('dumpsys window displays')): turns.append((m[1], m[2]))
    for m in re.finditer(r'(\d\d-\d\d \d\d:\d\d:\d\d)\.\d+ .*rotation changed to (\d)', sh("logcat -d -v time | grep 'rotation changed to'")): turns.append((m[1], str(int(m[2]) * 90)))
    turns = sorted({(D.datetime.strptime(f'{now.year}-{a}', '%Y-%m-%d %H:%M:%S') + off, b) for a, b in turns})
except Exception as e: print('no phone by cable, sides unknown:', e)
def side(x):
    s = {b for a, b in turns if x - D.timedelta(seconds=5) < a <= x}; b = next((b for a, b in reversed(turns) if a <= x), None)
    return 'turning' if s else {'90': 'LEFT', '270': 'RIGHT', '0': 'upright'}.get(b, '?')
T = {}
for x, l in out:
    if not l.startswith('PLAY'):
        if re.match(r'STALL .*(HELD|stopped)|ROAM|PING', l) and max([int(v) for v in re.findall(r'(\d+) ms', l)] or [0]) >= 150: print(x.strftime('%H:%M:%S'), '        ', l[:150])
        continue
    s = side(x); v = [float(re.search(p, l)[1]) for p in (r'waiting ([\d.]+)', r'typical ([\d.]+)', r'p95 ([\d.]+)', r'gap (\d+)', r'busy (\d+|\?)'.replace('|\\?', ''))] if 'busy ?' not in l else None
    if v: T.setdefault((re.search(r'AP (\w+)', l)[1], s), []).append(v)
    print(x.strftime('%H:%M:%S'), s.ljust(8), l[8:])
print(); q = lambda v, p: sorted(v)[int(p * (len(v) - 1))]
for (ap, s), v in sorted(T.items()): print(f'network {ap} {s:8} {len(v)*5/60:5.1f} min | slow {sum(x[0] >= 2.5 for x in v)} of {len(v)} | late typical {q([x[1] for x in v], .5):.1f}, p95 {q([x[2] for x in v], .5):.1f} ms | worst gap {max(x[3] for x in v):.0f} ms | PC busy {q([x[4] for x in v], .5):.0f} %')
if not T: print('no play recorded in the last', back, 'minutes')
