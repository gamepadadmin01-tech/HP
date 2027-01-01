import subprocess,sys,time,struct,socket,collections
from ph import *
S=int(sys.argv[1]); gap=sys.argv[2]; only=sys.argv[3] if len(sys.argv)>3 else ''
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.setsockopt(socket.SOL_SOCKET,socket.SO_RCVBUF,1<<20); s.bind(("0.0.0.0",7777)); s.settimeout(.5)
p=subprocess.Popen(A+["shell",f"/data/local/tmp/us 192.168.1.37 {S-2} {gap} {only}"]); e=time.time()+S; V=collections.defaultdict(list)
hi=0
while time.time()<e:
    if time.time()-hi>1: hi=time.time(); [s.sendto(b'hi',('192.168.1.36',45100+i)) for i in range(6)]
    try: d,a=s.recvfrom(2048)
    except OSError: continue
    n=time.time()*1000
    if d[:1]==b'V' and d[2:4]==b'\0\0' and len(d)!=0: V[d[1]].append((n,n-struct.unpack('<Q',d[8:16])[0]/1e6))
    elif len(d)==20: s.sendto(b"ACK"+d[:8],a); V['app'].append((n,n-struct.unpack('<Q',d[:8])[0]/1e6))
q=lambda v,p:sorted(v)[int(p*(len(v)-1))]; b=min(t for v in V.values() for _,t in v)
N={0:'as the app',1:'plain',2:'NO CHECKSUM (cannot be bundled)',3:'every packet another size',4:'200 bytes',5:'plain, 2nd','app':'THE APP'}
for k,v in sorted(V.items(),key=str):
    t=[x[1]-b for x in v]; t0=v[0][0]; print(N[k].ljust(33),'n',len(v),'p50 %.1f p95 %.1f max %.0f'%(q(t,.5),q(t,.95),max(t)),'| per 4 s p50:',' '.join('%.0f'%q([x[1]-b for x in v if i<=(x[0]-t0)/1000<i+4] or [0],.5) for i in range(0,S-3,4)))
