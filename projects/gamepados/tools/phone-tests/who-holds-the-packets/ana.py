import pickle,struct,json,sys,statistics as S,bisect
tag=sys.argv[1]; P=pickle.load(open(tag+'.pkl','rb')); d=json.load(open(tag+'.json')); q=lambda v,p:sorted(v)[int(p*(len(v)-1))] if v else float('nan')
X=[]
for n,b in P:
    ts=struct.unpack('<Q',b[:8])[0]; f=b[9]&0x80; st=(struct.unpack('<H',b[8:10])[0]&0x7fff,b[10],b[11],b[12]*16+(b[0]&15),b[13]*16+(b[0]>>4)) if f else (struct.unpack('<H',b[8:10])[0]&0x7fff,b[10],b[11],b[12]*16,b[13]*16); X.append((ts/1e6,n*1000,st))
low=[]                                          # trip above the quickest of the 10 s around it
o=[a-t for t,a,_ in X]; base=min(o)
ts=[x[0] for x in X]; res={}
shift=d['seg'][0][1]*1000-min(t for t,_ in d['ev'])+30      # uptime with sleep -> the clock of touches and packets
d['seg']=[(r,a-shift/1000,b-shift/1000,v) for r,a,b,v in d['seg']]
E1=[(X[i][0],X[i][1],X[i][2][0]) for i in range(1,len(X)) if X[i][2][0]!=X[i-1][2][0]]; et=[e[0] for e in E1]
for rot,a,b,_ in d['seg']:
    R=res.setdefault(rot,dict(trip=[],gap=[],tap=[],in_=[],sec=0,lx=[],sent=0)); i,j=bisect.bisect(ts,a*1000),bisect.bisect(ts,b*1000); w=X[i:j]; R['sec']+=b-a; R['sent']+=len(w)
    R['trip']+=[y-x-base for x,y,_ in w]; R['gap']+=[v[1]-u[1] for u,v in zip(w,w[1:])]; R['lx']+=[s[3] for _,_,s in w if not s[0]]
    dn=[t for t,w in d['ev'] if w=='ACTION_DOWN' and a*1000-5<=t<=b*1000]
    for t in dn[::2]:                                   # tap A, stick, tap A, stick ...
        if 1:
            k=bisect.bisect_left(et,t-1)
            if k<len(et) and et[k]-t<45: R['in_'].append(et[k]-t); R['tap'].append(E1[k][1]-t-base)
for r,R in sorted(res.items()):
    f=lambda v:f"p50 {q(v,.5):.1f} p95 {q(v,.95):.1f} p99 {q(v,.99):.1f} max {q(v,1):.0f}"
    print({'90':'LEFT ','270':'RIGHT'}.get(r,r),f"{R['sec']:.0f} s, {R['sent']/R['sec']:.0f}/s\n   finger->sent   {f(R['in_'])} ms (n {len(R['in_'])})\n   sent->PC extra {f(R['trip'])}\n   finger->PC     {f(R['tap'])}\n   gaps at PC     {f(R['gap'])}  over 60 ms: {sum(g>60 for g in R['gap'])}\n   stick X rest   {q(R['lx'],0):.0f}..{q(R['lx'],.5):.0f}..{q(R['lx'],1):.0f}")

print('per turn: finger->PC p50 / trip p50, p95')
for rot,a,b,_ in d['seg']:
    w=[y-x-base for x,y,_ in X if a*1000<=x<=b*1000]; t=[E1[k][1]-t-base for t in [u for u,z in d['ev'] if z=='ACTION_DOWN' and a*1000-5<=u<=b*1000][::2] for k in [bisect.bisect_left(et,t-1)] if k<len(et) and et[k]-t<45]
    print({'90':'L','270':'R'}[rot],'%.0f/%.0f,%.0f'%(q(t,.5),q(w,.5),q(w,.95)),end='  ')
print()
