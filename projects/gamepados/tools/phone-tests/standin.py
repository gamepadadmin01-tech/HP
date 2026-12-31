# stand-in for the PC: reads the app's 20-byte packets, answers ACK + timestamp, writes down every change. Presses nothing.
# standin.py <seconds> [mute from-to ...]
import socket,sys,time,struct,collections
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.bind(("0.0.0.0",7777)); s.settimeout(.5)
S=float(sys.argv[1]); mute=[tuple(map(float,a.split('-'))) for a in sys.argv[2:]]; t0=time.time(); sec=collections.Counter(); last=None; gaps=[]; prev=None; keys=set(); sizes=collections.Counter(); out=[]
while time.time()-t0<S:
    try: d,a=s.recvfrom(2048)
    except socket.timeout: continue
    now=time.time()-t0
    if any(x<=now<y for x,y in mute): last=None; continue
    sizes[len(d)]+=1
    if len(d)!=20: continue
    ts,b,lt,rt,lx,ly,rx,ry,k=struct.unpack("<QHBBBBBBI",d); keys.add(hex(k)); s.sendto(b"ACK"+d[:8],a)
    if last: gaps.append((now-last,now))
    last=now; sec[int(now)]+=1; st=(b&0x7fff,lt,rt,lx,ly,rx,ry)
    if st!=prev: out.append((round(now,3),)+st); prev=st
open("standin.log","w").write("\n".join(map(str,out))); gaps.sort(reverse=True)
print("packets",sum(sec.values()),"keys",keys,"other sizes",{k:v for k,v in sizes.items() if k!=20}); print("longest gaps ms @s",[(round(g*1000),round(t,1)) for g,t in gaps[:6]]); print("per second",[sec[i] for i in range(int(S))]); print("last state",prev)
