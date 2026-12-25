"""How many "who is there?" calls does the PC send into the Wi-Fi at once, and does the router answer slower because of them?

    python wifi-calls.py [seconds=60] [router=the default gateway]

Reads only: the network card's own counter (250x a second) and a ping to the router (100x a second). No admin rights,
nothing is changed. Run it while the PC server is running and nobody plays. Written 2026-12-25 for the repair of
announce.rs: PC server 2.3.0-2.4.1 called 60 addresses at once, once a second for 12 s, and 5.6 % of the answers right
after such a burst took longer than 20 ms (0.4 % without calls). 2.4.2 sends a few at a time and at most about 3 a
second while a phone is connected.
"""
import ctypes as C, ctypes.wintypes as W, socket, struct, subprocess, sys, threading, time

SECONDS = float(sys.argv[1]) if len(sys.argv) > 1 else 60.0
ROUTER = sys.argv[2] if len(sys.argv) > 2 else subprocess.run(
    ["powershell", "-NoProfile", "-Command",
     "(Get-NetRoute -DestinationPrefix 0.0.0.0/0 | Sort-Object RouteMetric | Select-Object -First 1).NextHop"],
    capture_output=True, text=True).stdout.strip()
ip = C.WinDLL("iphlpapi"); C.WinDLL("winmm").timeBeginPeriod(1)
ip.IcmpCreateFile.restype = W.HANDLE
ip.IcmpSendEcho.argtypes = [W.HANDLE, W.DWORD, C.c_void_p, W.WORD, C.c_void_p, C.c_void_p, W.DWORD, W.DWORD]
ADDR = struct.unpack("<I", socket.inet_aton(ROUTER))[0]
card = C.c_ulong(0); ip.GetBestInterface(ADDR, C.byref(card))
t0 = time.perf_counter(); now = lambda: time.perf_counter() - t0
pings, count, stop = [], [], False


def pinger():
    h, buf = ip.IcmpCreateFile(), C.create_string_buffer(256)
    while not stop:
        s = now(); ok = ip.IcmpSendEcho(h, ADDR, b"x" * 8, 8, None, buf, 256, 1000)
        pings.append((s, (now() - s) * 1000 if ok else 1000.0)); time.sleep(max(0, 0.01 - (now() - s)))


def counter():   # MIB_IF_ROW2: InterfaceIndex at 8, OutNUcastPkts (broadcast + multicast sent) at 1296
    row, last = C.create_string_buffer(1352), None
    while not stop:
        C.memset(row, 0, 1352); struct.pack_into("<I", row, 8, card.value); ip.GetIfEntry2(row)
        v = struct.unpack_from("<Q", row, 1296)[0]
        if v != last: count.append((now(), v)); last = v
        time.sleep(0.004)


print(f"router {ROUTER}, {SECONDS:.0f} s ...", flush=True)
for f in (pinger, counter): threading.Thread(target=f, daemon=True).start()
time.sleep(SECONDS); stop = True; time.sleep(0.1)

groups = []   # [first, last, calls]: calls less than 25 ms apart belong together
for (_, a), (t, b) in zip(count, count[1:]):
    if groups and t - groups[-1][1] < 0.025: groups[-1][1] = t; groups[-1][2] += b - a
    else: groups.append([t, t, b - a])
total = sum(g[2] for g in groups); biggest = max([g[2] for g in groups] or [0])
print(f"calls sent: {total} = {total / SECONDS:.0f} a second; most at once: {biggest}; seconds with 45 or more at once: "
      f"{len({int(g[0]) for g in groups if g[2] >= 45})}")


def show(name, rows):
    m = sorted(rows); n = len(m)
    if n < 20: print(f"  {name:<28} (too few answers)"); return
    print(f"  {name:<28} {n:5d} answers  typical {m[n // 2]:5.1f} ms  95 of 100 under {m[int(n * .95)]:5.1f}  "
          f"over 20 ms: {100 * sum(x > 20 for x in m) / n:4.1f} %  over 40 ms: {100 * sum(x > 40 for x in m) / n:4.1f} %")


near = lambda lo, hi: [(g[0] - .005, g[1] + .15) for g in groups if lo <= g[2] <= hi]
inside = lambda w: [x for t, x in pings if any(a <= t <= b for a, b in w)]
print("router's answers:")
show("right after 45+ at once", inside(near(45, 10 ** 9)))
show("right after 5-44 at once", inside(near(5, 44)))
busy = near(5, 10 ** 9)
show("no calls near", [x for t, x in pings if not any(a <= t <= b for a, b in busy)])
