import subprocess,sys,time,socket,struct
from ph import *
S=int(sys.argv[1]); q=lambda v,p:sorted(v)[int(p*(len(v)-1))] if v else float('nan')
r=subprocess.Popen([sys.executable,'rec.py',str(S),'u2.pkl'],stdout=subprocess.DEVNULL); time.sleep(3); hold=subprocess.Popen(A+['shell',f'input swipe 397 1005 398 1005 {(S-4)*1000}']); time.sleep(1); p=subprocess.Popen(A+["shell",f"/data/local/tmp/dq 192.168.1.1 {S-6}"],stdout=subprocess.PIPE,text=True)
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.settimeout(.3); Q=bytes([1,0,0,1,0,0,0,0,0,0])+b'\x06google\x03com\0\0\1\0\1'; e=time.time()+S-7; W=[]; n=0
while time.time()<e:
    n=(n+1)&0xffff; t=time.perf_counter(); s.sendto(struct.pack('>H',n)+Q,('192.168.1.1',53))
    try:
        while s.recv(600)[:2]!=struct.pack('>H',n): pass
        W.append((time.time(),(time.perf_counter()-t)*1000))
    except socket.timeout: pass
    time.sleep(.017)
off=None; H=[tuple(map(float,x.split())) for x in p.communicate()[0].splitlines()]; r.wait()
import pickle; P=[(a,a*1000-struct.unpack('<Q',b[:8])[0]/1e6) for a,b in pickle.load(open('u2.pkl','rb'))]; m=min(x for _,x in P)
T=[(a,x-m) for a,x in P]; H=[((h+m-2)/1000,x) for h,x in H if x>0]; t0=W[0][0]; fast=[[],[],[]]; slow=[[],[],[]]; line=[]
for k in range(0,S-6,2):
    g=[[x for a,x in L if k<=a-t0<k+2] for L in (T,H,W)]
    if all(g): (slow if q(g[0],.5)>9 else fast)[0].extend(g[0]); (slow if q(g[0],.5)>9 else fast)[1].extend(g[1]); (slow if q(g[0],.5)>9 else fast)[2].extend(g[2]); line.append('%.0f'%q(g[0],.5))
print('our stream, typical per 2 s:',*line)
for n,D in (('FAST moments',fast),('SLOW moments',slow)):
    for who,v in zip(('our stream phone->PC','UDP phone<->router','UDP PC<->router'),D):
        if v: print(n,who.ljust(21),'n %4d p50 %.1f p75 %.1f p95 %.1f'%(len(v),q(v,.5),q(v,.75),q(v,.95)))
