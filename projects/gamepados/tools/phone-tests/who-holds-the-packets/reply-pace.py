"""Does how often the PC answers make the PC hold packets? Phone streams ~170/s by shell tools; the answer pace changes every 6 s, in turn, in one run.
python reply-pace.py <rounds> <phone ip> <adb serial> [pace ...]   pace = least ms between answers, 0 = every packet, -1 = none. 4 paces x 2 rounds = 48 s.
First 1 s of each stretch is not counted. late = how much later than the quickest the phone's packets come in bundles, seen as the gap between bundles."""
import socket, struct, subprocess, sys, threading, time
RN, PH, SER = int(sys.argv[1]), sys.argv[2], sys.argv[3]; P = sys.argv[4:] or ['-1', '0', '30', '100']
# A pace may end in s (streaming mode on), b (background scan off) or sb: what our server sets while a phone is connected. Put back at the end.
# i / I: pings to the router next to it, one every ~10 ms / one after the other (~4 ms).
TUNE = [x.lstrip('-0123456789.') for x in P]; P = [float(x.rstrip('sbiI')) for x in P]; R = '192.168.1.1'; now = time.perf_counter; L = 6
ADB = r'D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe'; S = RN * len(P) * L
me = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); me.connect((R, 9)); PC = me.getsockname()[0]
r = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); r.bind((PC, 47799)); r.settimeout(.5)
cmd = f'(for i in 1 2 3 4 5; do (e=$(($(date +%s)+{S+4})); while [ $(date +%s) -lt $e ]; do for j in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do echo x; sleep 0.008; done; done) & done; wait) | nc -u -p 47798 {PC} 47799'
p = subprocess.Popen([ADB, '-s', SER, 'shell', cmd], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
import ctypes as C
W = C.WinDLL('wlanapi'); hW = C.c_void_p(); W.WlanOpenHandle(2, None, C.byref(C.c_ulong()), C.byref(hW)); pl = C.c_void_p(); W.WlanEnumInterfaces(hW, None, C.byref(pl)); GUID = (C.c_ubyte * 16).from_address(pl.value + 8)
def getw(op):
    n, p, t = C.c_ulong(), C.c_void_p(), C.c_ulong(); e = W.WlanQueryInterface(hW, C.byref(GUID), op, None, C.byref(n), C.byref(p), C.byref(t)); return C.c_int.from_address(p.value).value if not e else 'error %d' % e
def setw(op, v): return W.WlanSetInterface(hW, C.byref(GUID), op, 4, C.byref(C.c_int(v)), None)
print('Wi-Fi before: background scan %s, streaming %s' % (getw(2), getw(3)))
t0 = now(); end = t0 + S; A = []; Q = []; n = 0
q = lambda v, x: sorted(v)[int(x * (len(v) - 1))] if v else float('nan')
def rx():
    last = k = 0
    while now() < end:
        try: d, w = r.recvfrom(2000)
        except OSError: r.sendto(b'k', (PH, 47798)); continue
        t = now(); A.append(t - t0); g = P[int((t - t0) / L) % len(P)]
        if t - k > 1: k = t; r.sendto(b'k', (PH, 47798))          # once a second in every pace: keeps the firewall open
        if g >= 0 and (t - last) * 1000 >= g: last = t; r.sendto(b'x' * 20, w)
def dns():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.settimeout(.3); n = 0
    while now() < end:
        n += 1; a = now(); s.sendto(struct.pack('>H', n) + bytes([1,0,0,1,0,0,0,0,0,0]) + b'\x06google\x03com\0\0\1\0\1', (R, 53))
        try:
            while s.recv(900)[:2] != struct.pack('>H', n): pass
            Q.append((a - t0, (now() - a) * 1000))
        except OSError: pass
        time.sleep(.017)
r.sendto(b'k', (PH, 47798)); 
def tune():
    last = ''
    while now() < end:
        w = TUNE[int((now() - t0) / L) % len(P)]
        if w != last: last = w; setw(3, int('s' in w)); setw(2, int('b' not in w))
        time.sleep(.05)
    setw(3, 0); setw(2, 1)

def pings():
    X = C.WinDLL('iphlpapi'); X.IcmpCreateFile.restype = C.c_void_p; h = C.c_void_p(X.IcmpCreateFile()); b = C.create_string_buffer(256); ip = C.c_uint32(struct.unpack('<I', socket.inet_aton(R))[0])
    while now() < end:
        w = TUNE[int((now() - t0) / L) % len(P)]; a = now()
        if 'i' not in w and 'I' not in w: time.sleep(.02); continue
        X.IcmpSendEcho(h, ip, b'x', 1, None, b, 256, 100)
        if 'i' in w: time.sleep(max(0, .01 - (now() - a)))
T = [threading.Thread(target=f) for f in (rx, dns, tune, pings)]; [t.start() for t in T]; [t.join() for t in T]; p.terminate()
subprocess.run([ADB, '-s', SER, 'shell', 'pkill -f "nc -u -p 47798"'], stdin=subprocess.DEVNULL)
for i, g in enumerate(P):
    G, D, Cn, tr = [], [], 0, []
    for c in range(RN):
        a = (c * len(P) + i) * L + 1; b = a + L - 1; x = [t for t in A if a <= t < b]; d = [y for t, y in Q if a <= t < b]; Cn += len(x); D += d; tr.append('%.0f' % q(d, .5))
        z = [x[0]] if x else []
        for u, v in zip(x, x[1:]):
            if v - u > .003: G.append((v - z[-1]) * 1000); z.append(v)
    print('answers %-12s %-2s phone %3.0f/s | gap between arrivals typical %4.1f p95 %4.1f ms, %.1f packets each | UDP to router %4.1f p95 %4.1f (rounds %s)' % ({-1: 'none', 0: 'every packet'}.get(g, 'every %d ms' % g), TUNE[i], Cn / RN / (L - 1), q(G, .5), q(G, .95), Cn / max(1, len(G)), q(D, .5), q(D, .95), ' '.join(tr)))
print('Wi-Fi after: background scan %s, streaming %s' % (getw(2), getw(3)))
