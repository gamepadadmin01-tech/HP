# Does the Wi-Fi itself stop for a moment, again and again? (2026-12-23)
#
# Asks the router "are you there?" 100 times a second and looks for a regular beat in the slow answers. Our app and
# OSapp Server are not involved, so whatever it finds comes from the router or from this PC's Wi-Fi card.
# Run it once on the home router and once on a phone hotspot: a beat that shows only at home is the router's.
#
#   python wifi-beat.py 240 192.168.1.1        (seconds, router address; no admin rights, changes nothing)
#
# Found with it: the owner's home router (BSNL fibre box, 5 GHz channel 36) goes silent for 60-95 ms every 14.34 s
# (= 140 beacons of 102.4 ms). That was the "pauses of about 0.1 s while nothing is pressed" of December 2026.
import ctypes as C, ctypes.wintypes as W, datetime, math, socket, struct, sys, time

SECONDS, ROUTER = float(sys.argv[1]), sys.argv[2]
ip = C.WinDLL("iphlpapi")
ip.IcmpCreateFile.restype = W.HANDLE
ip.IcmpSendEcho.argtypes = [W.HANDLE, W.DWORD, C.c_void_p, W.WORD, C.c_void_p, C.c_void_p, W.DWORD, W.DWORD]

handle, target, buf = ip.IcmpCreateFile(), struct.unpack("<I", socket.inet_aton(ROUTER))[0], C.create_string_buffer(256)
pings, start = [], time.perf_counter()
print("started", datetime.datetime.now().strftime("%H:%M:%S"), "for", int(SECONDS), "s")
while time.perf_counter() - start < SECONDS:
    a = time.perf_counter()
    ok = ip.IcmpSendEcho(handle, target, b"x" * 8, 8, None, buf, 256, 1000)
    took = (time.perf_counter() - a) * 1000
    pings.append((a - start, took if ok else 1000.0))
    time.sleep(max(0, 0.01 - (time.perf_counter() - a)))


def strength(times, period):
    """1.0 = every moment falls on the beat, near 0 = no beat."""
    c = sum(math.cos(2 * math.pi * t / period) for t in times)
    s = sum(math.sin(2 * math.pi * t / period) for t in times)
    return math.hypot(c, s) / len(times)


ms = sorted(m for _, m in pings)
print(f"{len(ms)} answers: usual {ms[len(ms) // 2]:.1f} ms, 1 in 100 above {ms[int(len(ms) * 0.99)]:.0f} ms, worst {ms[-1]:.0f} ms")
for limit in (40, 60):
    slow = []
    for t, m in pings:
        if m >= limit and (not slow or t - slow[-1] > 1):
            slow.append(t)
    if len(slow) < 6:
        print(f"{limit}+ ms: {len(slow)} moments - too few for a beat")
        continue
    best, period = [], 5.0
    while period < min(150, SECONDS / 3):
        best.append((strength(slow, period), period))
        period += period * period / SECONDS / 10
    top = []
    for p, q in sorted(best, reverse=True):
        if all(abs(q - r) / r > 0.05 for _, r in top):
            top.append((p, q))
        if len(top) == 3:
            break
    print(f"{limit}+ ms: {len(slow)} moments, strongest beats " + ", ".join(f"every {q:.2f} s ({p:.2f})" for p, q in top)
          + f"; by chance up to {math.sqrt(math.log(300) / len(slow)):.2f}")
    print("   at", " ".join(f"{t:.1f}" for t in slow[:40]))
