"""Phone lying on the floor with tilt on, somebody tapping the pad: how often does the stick move by itself? (31 Dec 2026)
    python tools/floor-tilt-sim.py
OLD = 2.1.3 to 2.2.1: rests only when flat (20 deg) AND still for 1 s. NEW = 2.2.2 code 91: also rests once it lay within 5 deg of
flat for 1 s, taps or not, until it is lifted past 8 deg (TableRest in GyroAngle.kt). 200 readings a second, 45 deg = full stick."""
import math, random
D = math.radians


def run(lean, side, new, taps, secs=60, slope=1.3, seed=1):
    """lean = which way the phone leans on its camera bump, slope = how much (deg); side = +1 / -1 landscape"""
    rnd = random.Random(seed); still = 0.0; flat5 = 0.0; table = False; prev = (0, 0, 1); bad = full = n = 0
    for i in range(secs * 200):
        t = i / 200; jolt = .5 * math.exp(-((t * 1000) % 300) / 25) if taps else 0          # a tap every 0.3 s rocks it half a degree
        a, b = D(slope + rnd.gauss(0, .02) + jolt * rnd.choice((-1, 1))), D(lean + rnd.gauss(0, 1))
        ux, uy = side * math.sin(a) * math.sin(b), side * math.sin(a) * math.cos(b); uz = math.cos(a)
        moved = sum(abs(p - q) for p, q in zip((ux, uy, uz), prev)) > .006; prev = (ux, uy, uz)
        flat = abs(uz) >= math.cos(D(20)); still = 0 if moved or not flat else still + 1 / 200
        plane = math.degrees(math.asin(min(1, math.hypot(ux, uy))))
        flat5 = flat5 + 1 / 200 if plane < 5 else 0
        if flat5 >= 1: table = True
        if plane > 8: table = False
        rest = (flat and still >= 1) or (new and table)
        stick = 0 if rest else max(-1, min(1, math.degrees(math.atan2(ux, uy)) / 45))
        n += 1; bad += abs(stick) > .1; full += abs(stick) > .95
    return 100 * bad / n, 100 * full / n


for name, taps in (("nobody touches it", False), ("buttons are tapped", True)):
    print(f"\n{name}: share of the time the stick is off centre (in brackets: fully to one side)")
    for lean in (0, 60, 90):
        for side in (1, -1):
            o, w = run(lean, side, False, taps), run(lean, side, True, taps)
            print(f"  leaning {lean:2d} deg, landscape side {'A' if side > 0 else 'B'}:  old {o[0]:5.1f} % ({o[1]:5.1f} %)   new {w[0]:4.1f} % ({w[1]:4.1f} %)")
