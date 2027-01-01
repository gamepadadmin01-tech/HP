"""Which kind of traffic waits on this PC? No phone, no admin, changes nothing. python pc-lanes.py <seconds> [router]
Asks the router the same small thing four ways at the same pace in the same seconds, and this PC itself once:
 dns  UDP question to the router        icmp  ping (same pace)        tcp  opening a connection (router port 80)
 burst  a second UDP question 2 ms after the first: if it comes back together with the first, arrivals are bundled
 self UDP to this PC itself: late here = Windows wakes programs late, not the Wi-Fi
Prints every 2 s, then the seconds where UDP was slow next to those where it was fast, and the steps between arrivals."""
import ctypes, socket, struct, sys, threading, time
S = int(sys.argv[1]); R = sys.argv[2] if len(sys.argv) > 2 else '192.168.1.1'
now = time.perf_counter; end = now() + S; t0 = now()
out = {k: [] for k in ('dns', 'icmp', 'tcp', 'self')}; arrivals = []; lost = 0
q = lambda v, p: sorted(v)[int(p * (len(v) - 1))] if v else float('nan')
ASK = bytes([1, 0, 0, 1, 0, 0, 0, 0, 0, 0]) + b'\x06google\x03com\0\0\1\0\1'
def dns():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.bind(('', 0)); sent = {}
    def rx():
        global lost
        s.settimeout(1)
        while now() < end + .3:
            try: d = s.recv(1500)
            except OSError: continue
            t = now(); k = struct.unpack('>H', d[:2])[0]
            if k in sent: a = sent.pop(k); out['dns'].append((a, (t - a) * 1000)); arrivals.append((t, k))
    th = threading.Thread(target=rx); th.start(); n = 0
    while now() < end:
        for _ in range(2):
            n = (n + 1) & 0xffff; sent[n] = now(); s.sendto(struct.pack('>H', n) + ASK, (R, 53)); time.sleep(.002)
        time.sleep(.030)
    th.join(); globals()['lost'] = len(sent)
def icmp():
    L = ctypes.WinDLL('iphlpapi'); L.IcmpCreateFile.restype = ctypes.c_void_p; h = ctypes.c_void_p(L.IcmpCreateFile())
    ip = struct.unpack('<I', socket.inet_aton(R))[0]; b = ctypes.create_string_buffer(256)
    while now() < end:
        a = now()
        if L.IcmpSendEcho(h, ctypes.c_uint32(ip), b'x' * 28, 28, None, b, 256, 300): out['icmp'].append((a, (now() - a) * 1000))
        time.sleep(.030)
def tcp():
    while now() < end:
        s = socket.socket(); s.settimeout(.5); a = now()
        try: s.connect((R, 80)); out['tcp'].append((a, (now() - a) * 1000))
        except OSError: pass
        s.close(); time.sleep(.12)
def own():
    r = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); r.bind(('127.0.0.1', 0)); r.settimeout(.5); w = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    def rx():
        while now() < end + .3:
            try: a = struct.unpack('d', r.recv(64))[0]; out['self'].append((a, (now() - a) * 1000))
            except OSError: pass
    threading.Thread(target=rx).start()
    while now() < end: w.sendto(struct.pack('d', now()), r.getsockname()); time.sleep(.030)
T = [threading.Thread(target=f) for f in (dns, icmp, tcp, own)]; [x.start() for x in T]; [x.join() for x in T]; time.sleep(.4)
g = {'fast': {k: [] for k in out}, 'slow': {k: [] for k in out}}; line = []
for k in range(0, S, 2):
    w = {n: [x for a, x in v if k <= a - t0 < k + 2] for n, v in out.items()}
    if not w['dns']: continue
    m = q(w['dns'], .5); line.append('%.0f' % m); c = 'slow' if m > 10 else 'fast'
    for n in w: g[c][n] += w[n]
print('UDP to the router, typical ms per 2 s:', *line, '| no answer:', lost)
for c in g:
    print(c, 'seconds:', ' | '.join('%s n%d p50 %.1f p95 %.1f' % (n, len(v), q(v, .5), q(v, .95)) for n, v in g[c].items() if v))
A = sorted(t for t, _ in arrivals); d = [round((b - a) * 1000, 1) for a, b in zip(A, A[1:])]
print('arrivals within 0.5 ms of the one before: %d %%' % (100 * sum(x < .5 for x in d) / max(1, len(d))))
