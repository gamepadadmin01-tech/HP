"""Music + sounds on the same beat grid as scene.js -> E:/.../media/mix.wav.  python sound.py"""
import numpy as np, librosa, soundfile as sf
SR=48000; B=0.4615768; T0=0.7244917; N=int(72*B*SR); A="E:/Anekbit-Studio/"; out=np.zeros((2,N),np.float32)
def load(p):
    y,_=librosa.load(p,sr=SR,mono=False); return np.atleast_2d(y).repeat(2,0)[:2] if y.ndim==1 else y
def put(y,beat,db=0,end=False):
    """end=True: the sound finishes on the beat (risers)."""
    i=int(beat*B*SR)-(y.shape[1] if end else 0); j=max(0,-i); i=max(0,i); y=y[:,j:j+N-i]; out[:,i:i+y.shape[1]]+=y*10**(db/20)
def fx(n,db=0,peak=.8):
    y=load(A+f"assets/sfx/fs-{n}.mp3"); y=y/np.abs(y).max()*peak; k=int(np.argmax(np.abs(y).max(0)>.12)); return y[:,k:]
m=load(A+"skills-src/video-shotcraft/assets/audio/bgm/cat-walk.mp3"); s=int((T0+56*B)*SR); m=m[:,s:s+N].copy(); m=m/np.abs(m).max()*.62
t=np.arange(N)/SR/B; duck=np.ones(N)
for h in (8,24,42,65.6): duck*=1-.45*np.exp(-np.clip(t-h,0,99)*2.2)*(t>=h)
fade=np.clip((72-t)/3.2,0,1); intro=.62+.38*(t>=8); out+=m*duck*fade*intro
for b,n,db in((8,804682,-3),(8,541029,-3),(24,475005,-6),(42,541029,-3),(65.6,804682,-6),(65.6,541029,-4)): put(fx(n),b,db)
put(fx(511868),8,-9,True); put(fx(774635),42,-10,True); put(fx(774635),65.6,-10,True); put(fx(774635),24,-13,True)
for k,b in enumerate((4,16,18.5,31,34,38,48,56,62)): put(fx((877977,745443)[k%2]),b-.55,-15)
put(fx(270435),18.5+.6,-8)
def click(f,ms,db):
    x=np.arange(int(SR*ms/1000))/SR; put(np.vstack([np.sin(2*np.pi*f*x)*np.exp(-x*90)]*2).astype(np.float32),0,-99); return np.vstack([np.sin(2*np.pi*f*x)*np.exp(-x*90)]*2).astype(np.float32)*10**(db/20)
put(click(1900,60,-9),26.9); put(click(1250,60,-12),26.98)                 # the blur switch
for b in range(57,62): put(click(1500,40,-17),b)                             # language flips
pk=np.abs(out).max(); out=np.tanh(out/pk*1.15)*.84; sf.write(A+"videos/2026-12-27-anekbit-intro/media/mix.wav",out.T,SR,subtype="PCM_24"); print("peak before",pk,"len",N/SR)
