"""Mix the two original Sound takes against the frame-accurate animation."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from subprocess import run
import os
os.chdir(Path(__file__).resolve().parent)
music,sr=sf.read(next(Path('.').glob('music-16*.wav')))
sounds,s=sf.read(next(Path('.').glob('music-10*.wav')))
assert sr==s==48000
secs=np.arange(len(music))/s
level=np.interp(secs,[0,5.94,6.25,7.52,7.78,8.89,9.27,10.44,11,11.86,12.1,15.52,15.72,16],[0,0,-1.8,-1.8,-6,-6,-1,0,1,1,5,5,0,-45])
out=music*10**(level[:,None]/20)
def fx(part,time,db=-15,rate=1,pan=0):
    a,b={'pop':(.062,.42),'swish':(1.27,1.86),'voice':(3.16,4.14),'flop':(5.78,6.35),'snore':(7.28,8.66)}[part]
    samp=sounds[round(a*s):round(b*s)].copy()
    f=960 if part not in ('pop','flop') else 220
    samp[:f]*=np.linspace(0,1,f)[:,None]
    samp[-f:]*=np.linspace(1,0,f)[:,None]
    samp=resample_poly(samp,100,round(rate*100),axis=0)
    samp*=10**(db/20)/np.max(abs(samp))
    start=round(s*time)
    out[start:start+len(samp)]+=samp[:len(out)-start]*[1-max(0,pan),1+min(0,pan)]
fx('pop',.086,-13,1.1)
fx('voice',.82,-16,1.54)
fx('swish',1.51,-13,.93)
fx('pop',1.967,-10,1.1)
for i,beat in enumerate([3.04,3.56,4.08,5.1,5.62,6.14,6.91,7.42,7.93,8.45,9.45]):
    p=(-1)**i*.24
    fx('swish',beat-.299,-18,1.25+(i%3)*.13,p)
    fx('pop',beat-.036,(-13 if i in (2,5,10) else -18),1.26-.04*i,-p)
fx('voice',4.05,-15,1.27)
fx('flop',5.7,-12,1.27)
fx('pop',6.026,-12,1.59)
fx('voice',7.61,-10,.68)
fx('swish',9.822,-15,1.61)
fx('flop',10.22,-11,.86)
fx('flop',11.47,-10,.71)
fx('pop',11.94,-16,.83)
fx('snore',12.22,-15,.84)
fx('snore',14.06,-16,.76)
fx('swish',15.435,-14,1.12)
fx('pop',15.74,-15,1.57)
out[:192]*=np.linspace(0,1,192)[:,None]
out[-1440:]*=np.linspace(1,0,1440)[:,None]
sf.write('mix.wav',out/max(abs(out).max(),.72)*.88,s,subtype='PCM_24')
if Path('picture.mp4').exists():
    run(['ffmpeg','-y','-v','error','-i','picture.mp4','-i','mix.wav','-c:v','copy','-c:a','aac','-b:a','224k','-ar','48000','-movflags','+faststart','-metadata','title=Loopi | One More Reel','Loopi-One-More.mp4'],check=True)

