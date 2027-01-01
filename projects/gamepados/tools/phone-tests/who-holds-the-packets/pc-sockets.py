"""Does the way a program opens its UDP socket escape the hold? No phone, no admin, changes nothing. python pc-sockets.py <seconds> [router]
All sockets ask the router the same question at the same pace; slow seconds are those where the plain socket waits over 10 ms."""
import socket, struct, sys, threading, time, ctypes
S = int(sys.argv[1]); R = sys.argv[2] if len(sys.argv) > 2 else '192.168.1.1'
now = time.perf_counter; t0 = now(); end = t0 + S
q = lambda v, p: sorted(v)[int(p * (len(v) - 1))] if v else float('nan')
ASK = bytes([1, 0, 0, 1, 0, 0, 0, 0, 0, 0]) + b'\x06google\x03com\0\0\1\0\1'
def plain(s): pass
def uro_on(s): s.setsockopt(17, 3, 65527)            # UDP_RECV_MAX_COALESCED_SIZE: "give me bundles"
def uro_off(s): s.setsockopt(17, 3, 0)
def connected(s): s.connect((R, 53))
def pktinfo(s): s.setsockopt(0, 19, 1)
def smallbuf(s): s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 0)
out = {}; note = {}
def lane(name, prep, delay):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.bind(('', 0)); v = out[name] = []; sent = {}
    try: prep(s)
    except OSError as e: note[name] = str(e)[:60]
    s.settimeout(1)
    def rx():
        while now() < end + .3:
            try: d = s.recv(65535)
            except OSError: continue
            t = now(); k = struct.unpack('>H', d[:2])[0]
            if k in sent: a = sent.pop(k); v.append((a, (t - a) * 1000))
    th = threading.Thread(target=rx); th.start(); time.sleep(delay); n = 0
    while now() < end:
        n += 1; sent[n] = now()
        try: s.send(struct.pack('>H', n) + ASK) if name == 'connected' else s.sendto(struct.pack('>H', n) + ASK, (R, 53))
        except OSError: pass
        time.sleep(.045)
    th.join()
L = [plain, uro_on, uro_off, connected, pktinfo, smallbuf]
T = [threading.Thread(target=lane, args=(f.__name__, f, i * .007)) for i, f in enumerate(L)]; [t.start() for t in T]; [t.join() for t in T]
g = {c: {n: [] for n in out} for c in ('fast', 'slow')}; line = []
for k in range(0, S, 2):
    w = {n: [x for a, x in v if k <= a - t0 < k + 2] for n, v in out.items()}
    if not w['plain']: continue
    m = q(w['plain'], .5); line.append('%.0f' % m); c = 'slow' if m > 10 else 'fast'
    for n in w: g[c][n] += w[n]
print('plain, typical ms per 2 s:', *line); print(note or '')
for c in g: print(c, ' | '.join('%s n%d %.1f/%.1f' % (n, len(v), q(v, .5), q(v, .95)) for n, v in g[c].items() if v))
