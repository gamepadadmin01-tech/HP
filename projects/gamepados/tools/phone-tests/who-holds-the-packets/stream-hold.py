"""Phone sends a steady ~100 packets/s to this PC (plain shell tools, no app, nothing installed); next to it UDP questions and pings to the router.
python stream-hold.py <seconds> <phone ip> <adb serial>   Slow = the router's UDP answers typically over 10 ms in 2 s. Ping next to it says whether it is the radio."""
import ctypes, os, socket, struct, subprocess, sys, threading, time
S, PH, SER = int(sys.argv[1]), sys.argv[2], sys.argv[3]; R = '192.168.1.1'; now = time.perf_counter
ADB = r'D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe'
me = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); me.connect((R, 9)); PC = me.getsockname()[0]
r = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); r.bind((PC, 47799)); r.settimeout(.5)
p = subprocess.Popen([ADB, '-s', SER, 'shell', f'(for i in 1 2 3 4 5; do (e=$(($(date +%s)+{S+3})); while [ $(date +%s) -lt $e ]; do for j in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do echo x; sleep 0.008; done; done) & done; wait) | timeout {S+3} nc -u -p 47798 {PC} 47799'], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
t0 = now(); end = t0 + S; A = []; D_ = []; I = []
q = lambda v, x: sorted(v)[int(x * (len(v) - 1))] if v else float('nan')
def rx():
    while now() < end:
        try:
            d, w = r.recvfrom(2000); A.append(now() - t0)
            if len(sys.argv) > 4: r.sendto(b'x' * 20, w)          # 4th word 'echo': answer every packet like our server
        except OSError: pass
def knock():                       # keeps Windows' firewall open for the phone's answers
    while now() < end: r.sendto(b'k', (PH, 47798)); time.sleep(1)
def dns():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.settimeout(.3); n = 0
    while now() < end:
        n += 1; a = now(); s.sendto(struct.pack('>H', n) + bytes([1,0,0,1,0,0,0,0,0,0]) + b'\x06google\x03com\0\0\1\0\1', (R, 53))
        try:
            while s.recv(900)[:2] != struct.pack('>H', n): pass
            D_.append((a - t0, (now() - a) * 1000))
        except OSError: pass
        time.sleep(.017)
def ping():
    L = ctypes.WinDLL('iphlpapi'); L.IcmpCreateFile.restype = ctypes.c_void_p; h = ctypes.c_void_p(L.IcmpCreateFile()); b = ctypes.create_string_buffer(256)
    while now() < end:
        a = now()
        if L.IcmpSendEcho(h, ctypes.c_uint32(struct.unpack('<I', socket.inet_aton(R))[0]), b'x' * 28, 28, None, b, 256, 300): I.append((a - t0, (now() - a) * 1000))
        time.sleep(.03)
T = [threading.Thread(target=f) for f in (rx, knock, dns, ping)]; [t.start() for t in T]; [t.join() for t in T]; p.terminate()
slow = tot = 0; g = ([], [], [], []); line = []
for k in range(0, S, 2):
    a = [x for x in A if k <= x < k + 2]; d = [y for x, y in D_ if k <= x < k + 2]; i = [y for x, y in I if k <= x < k + 2]
    if not d or len(a) < 40: line.append('-'); continue
    m = q(d, .5); bundles = 1 + sum(y - x > .004 for x, y in zip(a, a[1:])); tot += 1; s = m > 10; slow += s
    line.append('%.0f%s' % (m, '*' if s else '')); g[2 * s].append(len(a) / bundles); g[2 * s + 1].extend(i)
print('phone packets %d (%.0f/s) | UDP typical ms per 2 s (* slow):' % (len(A), len(A) / S), *line)
print('SLOW %d of %d | packets per bundle: fast %.1f slow %.1f | ping typical: fast %.1f slow %.1f' % (slow, tot, q(g[0], .5), q(g[2], .5), q(g[1], .5), q(g[3], .5)))
if not A: print('nothing from the phone:', p.stderr.read()[:300])
