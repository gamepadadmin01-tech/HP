# stand-in PC: answers like the PC, keeps EVERY packet with its arrival time. Key bytes are never written.
import socket,sys,time,struct,collections,pickle
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.setsockopt(socket.SOL_SOCKET,socket.SO_RCVBUF,1<<20); s.bind(("0.0.0.0",7777)); s.settimeout(.5)
S=float(sys.argv[1]); t0=time.time(); P=[]; Q=[]; sizes=collections.Counter()
while time.time()-t0<S:
    try: d,a=s.recvfrom(2048)
    except socket.timeout: continue
    n=time.time(); sizes[len(d)]+=1
    if d[:2]==b"17" and b"." in d[:12]: Q.append((n,d)); continue
    if len(d)==20: s.sendto(b"ACK"+d[:8],a); P.append((n,d[:16]))
pickle.dump(Q,open(sys.argv[2]+"x","wb")) if Q else None
pickle.dump(P,open(sys.argv[2],'wb')); print(len(P),dict(sizes))
