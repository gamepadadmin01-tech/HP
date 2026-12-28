import csv
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt
from scipy.ndimage import maximum_filter1d
S = 48000
def read(duration):
    x,sr = sf.read(next(Path('.').glob(f'*-{duration}s-*.wav')) if duration==21 else sorted(Path('.').glob(f'*-{duration}s-*.wav'),key=lambda p:p.stat().st_mtime)[-1])
    assert sr==S
    return sosfilt(butter(2,65,btype='highpass',fs=S,output='sos'), x.mean(axis=1))
a,b=read(19),read(21)
mix=np.zeros(40*S)
def at(t):return round(t*S)
rows=[]
def place(x,start,end,cue,words,cut=None,trimdb=0,fade=.012):
    z=x[at(start):at(end)].copy()
    if cut:
        j,k=at(cut[0]-start),at(cut[1]-start)
        f=at(.005)
        z[j-f:j] += (z[k-f:k]-z[j-f:j])*np.linspace(0,1,f)
        z=np.r_[z[:j],z[k:]]
    fl=at(fade)
    z[:fl]*=np.linspace(0,1,fl)
    z[-fl:]*=np.linspace(1,0,fl)
    # Preserve varied phrasing. Match loud vowels across the two dry takes.
    mono=z[:len(z)//960*960].reshape(-1,960)
    level=20*np.log10(np.sqrt(np.mean(mono**2,axis=1))+1e-9)
    db=-16.6-np.percentile(level,90)+trimdb
    z*=10**(db/20)
    p=at(cue)
    mix[p:p+len(z)]=z
    print(cue, round((p+len(z))/S,3), round(db,1), round(20*np.log10(max(abs(z))),2),words)
    rows.append((cue,round((p+len(z))/S,4),round(60*cue),int(np.ceil((p+len(z))/800))-1,words))
place(a,.25,3.1,.25,"One more Reel. I swear.",trimdb=-.5)
place(a,3.60,6,3.60,"So I set Loopi to five Reels.")
place(a,6.30,8.80,6.3,"And I picked seven A.M. for my reset.")
place(a,9.27,11.87,9.30,"See that bunny by the camera?",cut=(10.75,10.83))
place(a,12.00,14.75,12.10,"Every new Reel, he counts.",cut=(13.46,13.64))
place(a,15.00,18.70,15.00,"And the longer I scroll, the sleepier he gets.")
place(b,.14,2.30,19.20,"Five. We're done, right?",cut=(1.12,1.23))
place(b,2.62,5.52,21.65,"Wait. Two surprise bonus Reels?",cut=(3.10,3.24))
place(b,5.970,8.40,25.00,"Oh, he's clocking out.",cut=(7.257,7.294),fade=.007)
place(b,8.90,12.60,27.90,"Now Loopi pauses Reels until seven.")
place(b,13.25,16.60,32.25,"I guess we both needed a break.",trimdb=-.6)
place(b,17.25,20.70,36.25,"Loopi. Set your scroll limit on Android.")
# Restrained lookahead peak control for a dry centered vocal bus.
peaks=maximum_filter1d(abs(mix),size=at(.021))
envelope=sosfilt(butter(2,55,btype='lowpass',fs=S,output='sos'),np.maximum(0,20*np.log10(peaks+1e-7)+6))
mix*=10**(-np.maximum(0,envelope)/20)
mix*=.76/np.max(abs(mix))
sf.write('../voice.wav', mix, S, subtype='PCM_24')
with open('narration.csv','w',newline='',encoding='utf8') as f:
    w=csv.writer(f)
    w.writerow(['start_seconds','end_seconds_exclusive','start_frame','end_frame_inclusive','text'])
    w.writerows(rows)

