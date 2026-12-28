"""Mix original instrumental with matching foley against the camera beats."""
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from pathlib import Path
import subprocess as sp
import os
os.chdir(Path(__file__).resolve().parent)
track,rate=sf.read(next(Path('.').glob('music-18*.wav')))
fx,s=sf.read(next(Path('.').glob('music-9*.wav')))
assert rate==s==48000 and len(track)==18*rate
def effect(channel,t,db,speed=1,pan=0,reverse=False):
    start,stop,pk=dict(air=(.02,1.85,.774),pop=(1.973,2.274,2.03),paper=(5.08,5.42,5.285),tick=(5.43,5.74,5.545),hit=(6.844,7.289,6.955))[channel]
    clip=fx[int(s*start):int(s*stop)].copy()
    clip[:940]*=np.linspace(0,1,940)[:,None]
    clip[-940:]*=np.linspace(1,0,940)[:,None]
    if reverse:clip=clip[::-1]
    clip=resample_poly(clip,100,int(speed*100),axis=0)
    clip*=10**(db/20)/np.max(abs(clip))
    t0=int((t-((stop-pk) if reverse else (pk-start))/speed)*s)
    if t0<0:clip=clip[-t0:];t0=0
    clip=clip[:len(track)-t0]
    track[t0:t0+len(clip)]+=clip*[1-max(0,pan),1+min(0,pan)]
effect('pop',.13,-15,1.13)
effect('air',.65,-26,1.28)
effect('pop',1.26,-21,1.47,.3)
effect('air',2.39,-19,.86,.15)
effect('air',3.14,-25,1.29,-.24,True)
effect('tick',3.69,-20,1.72)
effect('air',4.91,-18,.99,0,True)
effect('pop',5.12,-17,1.2)
for i,t in enumerate([6,6.9,7.7,8.35,8.9,9.35,9.75,10.12,10.45,10.75,11.05]):
    if i<7:effect('paper',t-.12,-23,1.22+i*.076,-.22,i%2==1)
    effect('pop',t-.065,-21 if i<5 else -23,.92+i*.058,(-1)**i*.16)
effect('air',8.75,-24,1.5,.21)
effect('hit',11.32,-12,.77)
effect('pop',11.63,-17,.78)
effect('air',12.56,-20,1.45,-.2)
effect('tick',13.2,-12,.87)
effect('hit',13.22,-23,1.19)
effect('air',14.94,-23,1.25,.08,True)
effect('pop',15.4,-23,1.08)
track[-2600:]*=np.linspace(1,0,2600)[:,None]
track[:1600]*=np.linspace(0,1,1600)[:,None]
track*=.843/np.max(abs(track))
sf.write('mix.wav',track,s,'PCM_24')

