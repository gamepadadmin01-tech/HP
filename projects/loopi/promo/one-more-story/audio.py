"""Mix the original score, aligned story VO and soft tactile accents. All cues in film frames."""
from pathlib import Path
import soundfile as sf, numpy as np, os,csv
from scipy.signal import resample_poly,butter,sosfilt
os.chdir(Path(__file__).resolve().parent)
score,s=sf.read(next(Path().glob('music-40*.wav')))
voice,s1=sf.read('voice.wav')
fx,s2=sf.read(next(Path('../night-shift').glob('music-9*.wav')))
assert s==s1==s2==48000 and len(score)==len(voice)==s*40
fig=np.arange(len(voice))/s
duck=np.zeros(len(voice))
ts=[]
def stamp(t):
    x=int(t*1000+.5);return f'00:00:{x//1000:02},{x%1000:03}'
for j,row in enumerate(csv.DictReader(open('voice/narration.csv',encoding='utf-8-sig'))):
    a,b=map(float,[row['start_seconds'],row['end_seconds_exclusive']])
    duck=np.maximum(duck,np.interp(fig,[a-.19,a+.05,b-.05,b+.26],[0.,1.,1.,0.]))
    ts.append(str(j+1)+'\n'+stamp(a)+' --> '+stamp(b)+'\n'+row['text']+'\n')
Path('Loopi-One-more-Reel.srt').write_text('\n'.join(ts),encoding='utf-8')
env=np.interp(fig,[0.,.39,9.,16.,18.,20.,21.3,24.9,26.1,27.,28.,29.1,30.,34.,38.,39.66,40],[0,1,1.14,1.16,1.19,1.,1.2,1.01,.94,.84,.57,.74,.78,.86,.89,.82,0.])
track=score*(env*(1-.33*duck))[:,None]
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

hits=[('pop',9,-23,1.32),('tick',36,-25,1.21),('pop',111,-19,1.19),
      ('air',211,-22,1.4),('tick',243,-24,1.16),('pop',272,-21,1.16),('air',358,-24,1.12),
      ('pop',389,-21,1.35),('paper',458,-24,.89),('tick',503,-19,1.2),
      ('air',539,-21,1.19),('pop',577,-19,1.35),('tick',598,-23,1.5),('air',1089,-23,1.46),
      ('air',1141,-25,.98),('pop',1224,-16,1.54),('tick',1240,-21,1.59),
      ('paper',1291,-19,1.22),('hit',1505,-13,1.53),('pop',1509,-18,.85),
      ('air',1561,-21,1.46),('tick',1582,-18,.91),('hit',1583,-25,1.34),
      ('air',1708,-24,1.07),('tick',1778,-26,1.49),('air',1919,-25,1.13),
      ('tick',2010,-24,1.66),('air',2148,-29,.77),('pop',2176,-24,.88),('tick',2211,-26,1.29)]
for key,n,db,speed in hits:effect(key,n/60,db,speed)
for j,f in enumerate([662,782,902,1022,1352,1478]):
    effect('paper',(f-10)/60,-23.7,1.21+.08*(j%3),.14*(-1)**j,not j%2)
    effect('pop',f/60,-20.5,.97+j*.105,(-1)**j*.08)
    if j>=4:effect('tick',(f+7)/60,-23,1.35+.10*j)
# Give the final logo a single glint, cut from our previous Loopi cue.
chime,_=sf.read(next(Path('../i-can-count').glob('music-28*.wav')),start=round(24.09*s),stop=round(25.7*s))
chime*=10**(-23/20)/np.max(abs(chime))
chime[:960]*=np.linspace(0,1,960)[:,None]
chime[-4000:]*=np.linspace(1,0,4000)[:,None]
track[s*36:s*36+len(chime)]+=chime
bed=track.copy()
voice=sosfilt(butter(2,66,btype='highpass',fs=s,output='sos'),voice)
track+=voice[:,None]*.99
track=np.tanh(track*1.12)*.94
track[-4400:]*=np.linspace(1,0,4400)[:,None]
sf.write('mix.wav',track,s,'PCM_24')
print('duration',len(track)/s,'max sample dB',20*np.log10(np.max(abs(track))))
