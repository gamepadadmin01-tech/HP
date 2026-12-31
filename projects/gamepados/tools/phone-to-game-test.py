"""What really arrives in the game, per landscape side (owner, 31 Dec 2026: "check the packets reaching the PC server").

    python tools/phone-to-game-test.py record [out.json] [most seconds]     then:  ... report out.json

Reads the virtual Xbox pad on this PC about 1000 times a second (the same thing a game reads), and from the phone over adb: which side is
up, when a finger touched, and the tilt sensor. Works with the normal OSapp Server. Presses nothing, changes nothing. Record ends by
itself when each side had 60 s with the pad moving. Needs: phone on adb, OSapp Server connected, a controller open.
"""
import bisect, ctypes, json, math, re, statistics as st, subprocess, sys, threading, time
from datetime import datetime
ADB = r"D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe"
SIDE = {"1": "camera LEFT", "3": "camera RIGHT"}


def wall(s): return datetime.strptime(f"{datetime.now().year}-{s}", "%Y-%m-%d %H:%M:%S.%f").timestamp()
def pct(v, p): v = sorted(v); return v[min(len(v) - 1, int(p * len(v)))]


def record(out, most):
    dev = [l.split()[0] for l in subprocess.run([ADB, "devices"], capture_output=True, text=True).stdout.splitlines()[1:] if l.strip().endswith("device")]
    if not dev: sys.exit("No phone connected.")
    base = [ADB, "-s", dev[0], "shell"]
    sh = lambda c, t=10: subprocess.run(base + [c], capture_output=True, text=True, timeout=t, encoding="utf-8", errors="replace").stdout
    def clock():                       # PC clock minus phone clock, from the quickest of many questions
        best = (9, 0)
        for _ in range(15):
            a = time.time(); p = sh("date +%s.%N").strip(); b = time.time()
            if p: best = min(best, (b - a, (a + b) / 2 - float(p)))
        return best
    class Pad(ctypes.Structure): _fields_ = [("n", ctypes.c_uint32), ("b", ctypes.c_uint16), ("lt", ctypes.c_ubyte), ("rt", ctypes.c_ubyte), ("lx", ctypes.c_short), ("ly", ctypes.c_short), ("rx", ctypes.c_short), ("ry", ctypes.c_short)]
    get = ctypes.windll.xinput1_4.XInputGetState; ctypes.windll.winmm.timeBeginPeriod(1)
    pads, touches, sides, tilt, off, stop = [], [], [], [], [clock()], threading.Event()
    sides.append((time.time() - off[0][1], (re.search(r"mCurrentRotation=ROTATION_(\d+)", sh("dumpsys window displays")) or [0, "0"])[1]))
    sides[0] = (sides[0][0], str(int(sides[0][1]) // 90))
    def logs():
        p = subprocess.Popen(base + ["logcat -v time -T 1 -s MIUIInput:I WindowManager:I"], stdout=subprocess.PIPE, text=True, encoding="utf-8", errors="replace"); threading.Thread(target=lambda: (stop.wait(), p.kill()), daemon=True).start()
        for l in p.stdout:
            m = re.search(r"Display id=0 rotation changed to (\d)", l)
            if m: sides.append((wall(l[:18]), m[1]))
            m = re.search(r"windowName '(GamepadOS touch|com\.gamepad\.client).*action=(ACTION_(?:POINTER_)?(?:DOWN|UP)).*phoneEventTime=(\d+)", l)
            if m: touches.append((int(m[3]) / 1000, m[2]))
    def sensor():
        while not stop.is_set():
            try:
                t = sh("dumpsys sensorservice | grep -A 11 '^game_rotvec.*last'"); day = datetime.now().strftime("%m-%d ")
                for w, v in re.findall(r"wall=([\d:.]+)\) ([-\d., ]+)", t): tilt.append((wall(day + w), [float(x) for x in v.split(",")[:4]]))
            except Exception: pass
            stop.wait(.15)
    for f in (logs, sensor): threading.Thread(target=f, daemon=True).start()
    sys.setswitchinterval(.0003)      # the pad loop must not wait for the adb readers (first run looked only every ~22 ms)
    loops = []; prev = time.time(); saved = prev
    keep = lambda: json.dump(dict(pads=pads, touches=list(touches), sides=list(sides), tilt=list(tilt), off=off, active=active, loops=sorted(loops)[::50]), open(out, "w"))
    s = Pad(); last = [None] * 4; t0 = time.time(); active = {"1": 0., "3": 0.}; tick = t0; moved = 0
    while time.time() - t0 < most:
        now = time.time(); loops.append(now - prev); prev = now
        for i in range(4):
            if get(i, ctypes.byref(s)) == 0 and s.n != last[i]:
                if last[i] is not None: moved = now
                last[i] = s.n; pads.append((now, i, s.b, s.lt, s.rt, s.lx, s.ly, s.rx, s.ry))
        if now - tick > .5:
            r = sides[-1][1]
            if now - moved < 1 and r in active: active[r] += now - tick
            tick = now
            if min(active.values()) >= 60: break
        if now - saved > 30 and now - moved > 3 and pads: keep(); saved = now          # nothing is lost if this ends early
        time.sleep(.001)
    stop.set(); off.append(clock()); time.sleep(.5); keep()
    print("saved", out, {k: len(v) for k, v in dict(pads=pads, touches=touches, sides=sides, tilt=tilt).items()}, "seconds per side", active, "clock (wait, offset)", off)


def report(path):
    d = json.load(open(path)); off = min(d["off"])[1]; print(f"clock error at most {min(d['off'])[0] * 500:.0f} ms (the same for both sides)")
    sides = sorted((t + off, r) for t, r in d["sides"]); ts = [x[0] for x in sides]
    def side(t):
        i = bisect.bisect(ts, t) - 1
        if i < 0 or t - ts[i] < 1.5 or (i + 1 < len(ts) and ts[i + 1] - t < 1.5): return None
        return sides[i][1]
    pads = d["pads"]; lo = d.get("loops")
    if lo: print(f"this script looked every {st.median(lo) * 1000:.1f} ms, slow (95 of 100) {pct(lo, .95) * 1000:.1f}: update gaps shorter than that cannot be seen")
    # a tilt reading: how far the phone is turned like a wheel, seen from the player (same maths as MainActivity.onSensorChanged)
    def roll(q, r):
        x, y, z, w = q; X, Y = 2 * (x * z - y * w), 2 * (y * z + x * w)                 # world-up on the phone's own axes
        ux, uy = (-Y, X) if r == "1" else (Y, -X)
        return math.degrees(math.atan2(ux, uy)), math.hypot(ux, uy)
    for r, name in SIDE.items():
        p = [x for x in pads if side(x[0]) == r]
        if len(p) < 50: print(f"\n{name}: too little"); continue
        gaps = [(b[0] - a[0]) * 1000 for a, b in zip(p, p[1:]) if b[0] - a[0] < 2]; secs = len({int(x[0]) for x in p})
        print(f"\n{name}: {secs} s, {len(p) / secs:.0f} changes a second | gap typical {st.median(gaps):.1f}, slow (99 of 100) {pct(gaps, .99):.0f}, worst {max(gaps):.0f} ms | over 60 ms: {sum(g > 60 for g in gaps) * 60 / secs:.1f} a minute")
        edge = [b[0] for a, b in zip(p, p[1:]) if a[2] != b[2] or (a[3] == 0) != (b[3] == 0) or (a[4] == 0) != (b[4] == 0)]; lat = []
        for t, what in d["touches"]:
            t += off
            if side(t) != r: continue
            i = bisect.bisect_left(edge, t - .012)
            if i < len(edge) and edge[i] - t < .25: lat.append((edge[i] - t) * 1000)
        if lat: print(f"  finger to game : typical {st.median(lat):.0f}, slow (95 of 100) {pct(lat, .95):.0f}, worst {max(lat):.0f} ms ({len(lat)} presses and releases)")
        tm = [x[0] for x in p]; best = None; q = [(t + off, *roll(v, r)) for t, v in d["tilt"] if side(t + off) == r]; q = [x for x in q if x[2] > .2]
        for lag in range(-20, 301, 5):
            xy = []
            for t, a, _ in q:
                i = bisect.bisect_right(tm, t + lag / 1000) - 1
                if i >= 0 and abs(p[i][5]) < 32000 and t + lag / 1000 - tm[i] < .5: xy.append((a, p[i][5] / 327.67))
            if len(xy) < 100: continue
            mx, my = st.mean(x for x, _ in xy), st.mean(y for _, y in xy); sxx = sum((x - mx) ** 2 for x, _ in xy) or 1; k = sum((x - mx) * (y - my) for x, y in xy) / sxx
            err = math.sqrt(sum((y - my - k * (x - mx)) ** 2 for x, y in xy) / len(xy)); c = (err, lag, k, mx - my / k if k else 0, len(xy), math.sqrt(sxx / len(xy)))
            if best is None or c < best: best = c
        if best: print(f"  tilt to game   : late by {best[1]} ms, {best[2]:.2f} % of full steering per degree, middle at {best[3]:.1f} degrees, does not fit by {best[0]:.1f} % ({best[4]} readings, tilt spread {best[5]:.1f} degrees)")
        else: print("  tilt to game   : not enough readings")
        full = sum(abs(x[5]) > 32000 for x in p); print(f"  steering at full lock in {100 * full / len(p):.0f} % of the changes; phone from flat: {pct([math.degrees(math.asin(min(1, x[2]))) for x in q], .5) if q else 0:.0f} degrees")


if __name__ == "__main__":
    f = sys.argv[2] if len(sys.argv) > 2 else "phone-to-game.json"
    record(f, float(sys.argv[3]) if len(sys.argv) > 3 else 1200) if sys.argv[1] == "record" else report(f)
