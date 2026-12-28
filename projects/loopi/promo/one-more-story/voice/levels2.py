import soundfile as sf, numpy as np,sys
x,s=sf.read(sys.argv[1]); y=x.mean(axis=1)
e=20*np.log10(np.sqrt(np.mean(y.reshape(-1,480)**2,axis=1))+1e-9)
for a,b in [(0,2.5),(2.5,5.7),(5.7,8.65),(8.65,12.9),(12.9,16.9),(16.9,21)]:
    z=e[round(100*a):round(100*b)]
    print(a,b, [(db, np.min(np.where(z>db))/100+a, np.max(np.where(z>db))/100+a) for db in (-62,-52,-44)])
    print(np.round(20*np.log10(np.max(abs(y[round(a*s):round(b*s)]))),2))
