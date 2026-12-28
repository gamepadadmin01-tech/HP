import soundfile as sf, numpy as np,sys
from pathlib import Path
for path in sys.argv[1:]:
    x,s=sf.read(path)
    if x.ndim>1:x=x.mean(1)
    pk=abs(x).max()
    rms=np.sqrt(np.mean(x**2))
    print(len(x),s,'peak',20*np.log10(pk),'rms',20*np.log10(rms))
    z=x.reshape(-1,480)
    db=20*np.log10(np.sqrt(np.mean(z*z,axis=1))+1e-9)
    for gate in [-46,-38]:
        j=np.flatnonzero(db>gate)
        seg=np.split(j,np.where(np.diff(j)>18)[0]+1)
        print('gate',gate)
        print([(float(d[0]/100),float(d[-1]/100+.01),round(float(np.max(db[d])),2)) for d in seg if len(d)>3])

