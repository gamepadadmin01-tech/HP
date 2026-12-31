"""Compares the two landscape sides of a real phone while a PERSON holds it and taps the controller (owner, 31 Dec 2026: "i felt
the latency gap in one landscape mode and not in other").

    python tools/phone-side-test.py [seconds]          default 120

Before: phone connected with adb over Wi-Fi, auto-rotate on, GamepadOS open with a CONTROLLER on screen.
During: hold it as in a game and keep tapping buttons and moving both sticks, connected to the PC; change the side about every 25 seconds, so each side comes up twice.
Per side it says: touch = from the finger to our app (Xiaomi phones log it), wifi = there and back between phone and router,
signal in dBm, resent = frames the radio had to repeat (keep it to 240 s: the phone remembers 4 minutes). The script presses nothing and changes no setting. Test on the phone's own record: --self <logcat file>.
"""
import re, statistics as st, subprocess, sys, threading, time
from datetime import datetime

ADB = r"D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe"; APP = "com.gamepad.client"
SIDES = {"0": "upright", "1": "landscape, top of the phone LEFT", "2": "upside down", "3": "landscape, top of the phone RIGHT"}
TOUCH = re.compile(r"^(\d\d-\d\d \d\d:\d\d:\d\d\.\d+).*ViewRootImpl windowName '(GamepadOS touch|com\.gamepad\.client[^']*)'.*action=(ACTION_\w+).*phoneEventTime=(\d+)")


def delay(line):
    """(wall time in s, window, ms from the finger to the app) from one log line, or None"""
    m = TOUCH.search(line)
    if not m or "MOVE" in m.group(3): return None
    got = datetime.strptime(f"{datetime.now().year}-{m.group(1)}", "%Y-%m-%d %H:%M:%S.%f").timestamp()
    return got, m.group(2).split("/")[0], got * 1000 - int(m.group(4))


def words(v, unit="ms"):
    if not v: return "nothing measured"
    v = sorted(v); return f"typical {st.median(v):.1f}, slow (95 of 100) {v[min(len(v) - 1, int(len(v) * .95))]:.1f}, worst {v[-1]:.1f} {unit} ({len(v)})"


if "--self" in sys.argv:
    d = [x for x in map(delay, open(sys.argv[-1], encoding="utf-8", errors="replace")) if x]
    for w in sorted({x[1] for x in d}): print(w, words([x[2] for x in d if x[1] == w]))
    sys.exit()

up = [l.split()[0] for l in subprocess.run([ADB, "devices"], capture_output=True, text=True).stdout.splitlines()[1:] if l.strip().endswith("device")]
if not up: sys.exit("No phone connected.")
base = [ADB, "-s", up[0], "shell"]
sh = lambda c: subprocess.run(base + [c], capture_output=True, text=True, timeout=15, encoding="utf-8", errors="replace").stdout
gate = re.search(r"via (\S+)", sh("ip route get 8.8.8.8")); gate = gate.group(1) if gate else "192.168.1.1"
seconds = int(next((a for a in sys.argv[1:] if a.isdigit()), 120)); end = time.time() + seconds
touches, pings, looks, reports = [], [], [], []


def follow(cmd, use):
    p = subprocess.Popen(base + [cmd], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace")
    threading.Timer(seconds + 1, p.kill).start()
    for line in p.stdout: use(line)


def on_ping(line):
    m = re.search(r"icmp_seq=(\d+).*time=([\d.]+)", line)
    if m: pings.append((time.time(), int(m.group(1)), float(m.group(2))))


def on_event(line):
    """The touch screen's own reports: how often it tells the phone that a finger moved"""
    m = re.search(r"\[\s*([\d.]+)\].*SYN_REPORT", line)
    if m: reports.append((time.time(), float(m.group(1)) * 1000))


def on_log(line):
    d = delay(line)
    if d: touches.append(d)


jobs = [threading.Thread(target=follow, args=("logcat -v time -T 1 -s MIUIInput:I", on_log), daemon=True),
        threading.Thread(target=follow, args=(f"ping -i 0.2 {gate}", on_ping), daemon=True)]
panel = re.search(r"add device \d+: (\S+)(?:(?!add device)[\s\S])*?ABS_MT_POSITION_X", sh("getevent -lp 2>/dev/null"))
if panel: jobs.append(threading.Thread(target=follow, args=(f"getevent -lt {panel.group(1)}", on_event), daemon=True))
offset = time.time() - float(sh("date +%s.%N") or 0)                                      # PC clock minus phone clock
for j in jobs: j.start()
print(f"measuring {seconds} s against the router {gate}", flush=True)
while time.time() < end:
    out = sh("dumpsys window displays | grep -m1 -oE 'mCurrentRotation=ROTATION_[0-9]+'; cmd wifi status | grep -m1 -oE 'RSSI: -?[0-9]+'; dumpsys window windows | grep -m1 -o 'GamepadOS touch'; dumpsys SurfaceFlinger | grep -m1 -oE 'activeMode=[^,]*|refresh-rate[^:]*: [0-9.]+'")
    r = re.search(r"ROTATION_(\d+)", out); s = re.search(r"RSSI: (-?\d+)", out)
    if r: looks.append((time.time(), str(int(r.group(1)) // 90 if int(r.group(1)) > 3 else int(r.group(1))), int(s.group(1)) if s else None, "GamepadOS touch" in out, "Hz" in out and re.search(r"([\d.]+) ?Hz", out).group(1)))
    time.sleep(.4)
time.sleep(1.5)


def radio():
    """[(time, frames sent, frames sent again)] since boot, one every 3 s: the phone's own record of its last 4 minutes"""
    boot = time.time() - float(sh("cat /proc/uptime").split()[0])
    rows = re.findall(r"timestamp_ms=(\d+),rssi=-?\d+,link_speed_mbps=\d+,total_tx_success=(\d+),total_tx_retries=(\d+)", sh("dumpsys wifi"))
    return sorted({(boot + int(t) / 1000, int(n), int(again)) for t, n, again in rows})


air = radio()


def side(t):
    """The side at that moment; None within 1.5 s of a change"""
    near = {(r, pad) for w, r, s, pad, hz in looks if abs(w - t) < 1.5}          # only while a controller is open
    return near.pop()[0] if len(near) == 1 and next(iter(near))[1] else None


for r in sorted({x[1] for x in looks}):
    mine = [x for x in looks if x[1] == r and x[3]]
    if len(mine) < 8: continue
    print(f"\n{SIDES[r]}: {len(mine)} looks with a controller open, screen {' / '.join(sorted({str(x[4]) for x in mine if x[4]})) or '?'} Hz")
    print("  touch :", words([d for t, w, d in touches if w in ("GamepadOS touch", APP) and side(t + offset) == r]))
    at = [ms for w, ms in reports if side(w) == r]; gaps = [b - a for a, b in zip(at, at[1:]) if 0 < b - a < 40]     # longer = finger up
    print("  panel :", words(gaps, "ms between two reports of a moving finger"))
    p = list({x[1]: x for x in pings if side(x[0]) == r}.values()); print("  wifi  :", words([x[2] for x in p]), f"| over 20 ms: {sum(x[2] > 20 for x in p)}")
    air_side = [(b[1] - a[1], b[2] - a[2]) for a, b in zip(air, air[1:]) if side(a[0]) == side(b[0]) == r]; n = sum(x[0] for x in air_side)
    print("  resent:", f"{100 * sum(x[1] for x in air_side) / n:.0f} % of {n} frames had to be sent again" if n > 0 else "not known")
    sig = [x[2] for x in mine if x[2]]; print("  signal:", f"{st.mean(sig):.0f} dBm (weakest {min(sig)})" if sig else "not known")
got = {x[1] for x in pings}
print(f"\nwifi answers missing in all: {max(got) - min(got) + 1 - len(got) if got else 'all'}")
