"""Music + sounds for version 3 -> media/mix3.wav. The song is re-cut on its own 16-beat phrases, so the quiet part falls on the evening and the second drop on the game."""
import numpy as np, librosa, soundfile as sf
SR=48000; B=0.4615768; T0=0.7244917; END=84; N=int(END*B*SR); A="E:/Anekbit-Studio/"; out=np.zeros((2,N),np.float32)
def load(p):
    y,_=librosa.load(p,sr=SR,mono=False); return np.atleast_2d(y).repeat(2,0)[:2] if y.ndim==1 else y
def put(y,beat,db=0,end=False):
    i=int(beat*B*SR)-(y.shape[1] if end else 0); j=max(0,-i); i=max(0,i); y=y[:,j:j+N-i]; out[:,i:i+y.shape[1]]+=y*10**(db/20)
def fx(n,db=0,peak=.8):
    y=load(A+f"assets/sfx/fs-{n}.mp3"); y=y/np.abs(y).max()*peak; k=int(np.argmax(np.abs(y).max(0)>.12)); return y[:,k:]
m=load(A+"skills-src/video-shotcraft/assets/audio/bgm/cat-walk.mp3"); m=m/np.abs(m).max()*.62; X=int(.02*SR)
for at,src,n in((0,56,32),(32,184,32),(64,232,20)):            # [edit beat, song beat, length]: every join keeps the place in the 16-beat phrase
    a=int((T0+src*B)*SR); L=int(n*B*SR); y=m[:,a-X:a+L].copy(); y[:,:2*X]*=np.sin(np.linspace(0,np.pi/2,2*X))**2 if at else 1; e=y.shape[1]
    y=np.concatenate([y,m[:,a+L:a+L+X]],1); y[:,-2*X:]*=np.cos(np.linspace(0,np.pi/2,2*X))**2; put(y,at-X/SR/B)
t=np.arange(N)/SR/B; g=(.72+.28*(t>=8))*np.clip((END-t)/2.2,0,1)
for h in (8,40,76): g*=1-.35*np.exp(-np.clip(t-h,0,99)*2.2)*(t>=h)
out*=g
for b,n,db in((8,804682,-4),(8,541029,-5),(40,804682,-4),(40,541029,-4),(76.4,541029,-6)): put(fx(n),b,db)
put(fx(511868),8,-10,True); put(fx(774635),40,-9,True); put(fx(774635),76.4,-14,True)
for k,b in enumerate((3.8,19.6,23.6,27.6,32.6,36.6,55.5,62.2)): put(fx((877977,745443)[k%2]),b-.35,-15)      # lens openings and the phone taking off
def tone(f,ms,db,d=90): x=np.arange(int(SR*ms/1000))/SR; return np.vstack([np.sin(2*np.pi*f*x)*np.exp(-x*d)]*2).astype(np.float32)*10**(db/20)
put(tone(1900,60,-15),2.0); put(tone(1300,60,-15),6.4); put(tone(900,70,-15),66.5)                         # screen on, phone clicks in, phone lands
for i,b in enumerate((67.6,68.4,72.4)): put(tone((660,880,990)[i],260,-19,16),b)                            # the app tiles
pk=np.abs(out).max(); out=np.tanh(out/pk*1.15)*.84; sf.write(A+"videos/2026-12-27-anekbit-intro/media/mix3.wav",out.T,SR,subtype="PCM_24"); print("peak",pk,"s",N/SR)
