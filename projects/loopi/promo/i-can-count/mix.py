"""Original instrumental and sound-design cue sheet. 800 samples per frame."""
import soundfile as sf,numpy as np
from scipy.signal import resample,resample_poly, butter,sosfilt
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
src,s=sf.read(next(Path('.').glob('music-28*.wav')))
fx,s2=sf.read(next(Path('../night-shift').glob('music-9*.wav')))
assert s==s2==48000
track=np.zeros_like(src)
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

def lay(f,a,b,frames,gain,tail=.014,attack=.008,low=None):
    x=src[round(s*a):round(s*b)]
    m=round(800*frames)
    x=resample(x,m,axis=0)*gain
    if low:x=sosfilt(butter(3,low,fs=s,output='sos'),x,axis=0)
    for view,dt in ((x,attack),(x[::-1],tail)):
        v=round(s*dt)
        if v:view[:v]*=np.linspace(0,1,v)[:,None]
    i=round(f*800)
    track[i:i+m]+=x[:len(track)-i]
for i in range(3):
    lay(i*136,.0,2.257,136,[1.55,1.73,1.92][i],.045,.002,3400 if i==2 else None)
for j,f in enumerate((409,443,477,511)):
    a=[2.237,2.808,3.379,2.237][j]
    lay(f-1.4,a,a+.565,33.5,.77,.077,.011)
    effect('hit',f/60,-15,.93-j*.069)
# Drop at 612. 10 full beats, 3 muffled beats, 16 beats through the chimes.
step=60/105
st=4.548
lay(610.8,st-.02,st+step*10,341.2,.775,.016)
lay(950.8,st+step*10-.02,st+step*13,103.2,.63,.065,.016,1200)
lay(1053.8,st+step*16-.02,st+step*32+.013,546,.79,.009)
lay(1598.3,st+step*32-.007,24.86,81.7,2.3,.139,.011)
# Cartoon clicks, swipes and the joke pause.
events=[('pop',6,-13,1.21),('air',36,-19,1.4),('pop',67,-17,1.38),('air',105,-23,1.21),
        ('air',266,-16,.95),('pop',306,-15,.68),('hit',343,-14,1.34),('air',389,-21,1.08),
        ('pop',565,-18,1.34),('pop',571,-21,1.58),('air',611,-18,1.51),
        ('air',677,-14,1.4),('paper',683,-19,1.24),('air',725,-21,1.8),
        ('hit',756,-11,1.27),('pop',759,-15,.78),('air',813,-20,1.26),('hit',867,-16,1.55),
        ('hit',886,-16,.84),('tick',896,-11,1.03),('air',950,-24,1.45),('pop',987,-14,.74),
        ('paper',1056,-12,.97),('paper',1089,-15,1.33),('hit',1096,-10,1.11),('tick',1130,-14,1.67),
        ('pop',1183,-17,1.43),('air',1223,-16,1.13),('pop',1259,-19,1.29),
        ('air',1356,-17,1.35),('tick',1372,-15,1.2),('air',1395,-19,1.49),('tick',1444,-16,1.04),
        ('air',1478,-20,1.7),('air',1599,-23,1.63),('pop',1606,-15,.91),('tick',1636,-20,1.2)]
for i,f in enumerate([136,153,171,187,204,221,238]):
    effect('pop',f/60,-17,1.01+i*.105,(-1)**i*.26)
    effect('paper',(f-2)/60,-25,1.6,(-1)**i*.21)
for f in [342,351,359,367,375,383,391]:
    effect('tick',f/60,-19,1.7 if f%2 else 1.25)
for i,f in enumerate((624,636,653,782,816,850,1275,1292,1309,1497,1531,1565)):
    effect('pop',f/60,-19,1+.183*(i%3),.18*(-1)**i)
    if f>=1497:effect('paper',f/60,-16,1.06+(i%3)*.1)
for kind,f,db,speed in events:effect(kind,f/60,db,speed)
track[-4500:]*=np.linspace(1,0,4500)[:,None]
track=.86*np.tanh(1.94*track)
sf.write('mix.wav',track,s,'PCM_24')

