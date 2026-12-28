"""Keyframe and render the original Loopi phone model. Run python device.py all, or python device.py proof."""
from pathlib import Path
from math import sin, cos, radians, pi
import sys,time,os
P=Path(__file__).resolve().parent
OUT=P/'device'
OUT.mkdir(exist_ok=True)
args=sys.argv[1:]
sys.path.insert(0,str(P.parent/'night-shift'))
sys.argv[1:]=['hero']
import render as r
import cv2, numpy as np
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
r.titles=lambda t:None
cv2.setNumThreads(2)
poses=r.pose
read=r.load
r.load=lambda _:screen
for tex,src,clock in [(r.home,'home.png','11:59'),(r.nap,'nap.png','2:00')]:
    data=read(src)
    data[63:136,46:198]=data[63:136,45:46]
    img=Image.fromarray(data[:150,:302])
    ImageDraw.Draw(img).text((117,98),clock,font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',40),fill='#241e35',anchor='mm')
    data[:150,:302]=np.asarray(img)
    tex.write(data.tobytes(),alignment=1)
    tex.build_mipmaps()
@lru_cache(maxsize=16)
def frame(i):
    a=read('plates/%s.jpg'%[300,365,420,466,503,537,563,588,611,630,648,665][i-1])
    a[70:134,50:210]=a[70:134,44:45]
    im=Image.fromarray(a[:150,:280])
    ImageDraw.Draw(im).text((117,98),'2:00' if i>7 else '12:00',font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',40),fill='white',anchor='mm')
    a[:150,:280]=np.asarray(im)
    return a
def smooth(x):
    x=min(1,max(0,x))
    return x*x*x*(10+x*(6*x-15))
def shots(n):
    global screen
    s=None
    def E(a,b):return smooth((n-a)/(b-a))
    def segment(a,b):return (n-a)/(b-a)
    if n<67:
        t=2.83+1.51*(1-(1-segment(33,67))**2)
    elif n<=305 or 667<=n<=951:
        early=n<306
        i=sum(n>=a for a in (136,153,171,187,204,221,238,667,748,782,816,850))
        t=5.32+.0175*(n-136) if early else 8.73+.0086*(n-667)
        screen=frame(i)
        if n<306 or 748<=n<782:
            f=min(n,269)
            insert=P/'inserts'/('%d.jpg'%(f if early else n))
            if insert.exists():
                v=read(insert)
                v=cv2.resize(v,(1080,1920),interpolation=cv2.INTER_AREA)
                screen=screen.copy()
                a=np.minimum(1.,np.minimum(np.arange(1920)/120.,np.arange(1919,-1,-1)/115.))[:,None,None].astype('f')
                screen[312:2232]=screen[312:2232]*(1-a)+v*a
                screen[2075:]=frame(i)[2075:]
        if early:
            u=segment(136,270)
            k=E(253,296)
            s=1.50+.31*u+1.71*k
            ry=-6+11*u+2*k
            rz=-17+20*u+3*k
            rx=2-4*k
            z=-.11-.41*u-4.89*k
            x=.20-.38*u-.71*k
        elif n<748:
            u=E(699,741)
            s=1.48+2.23*u+.072*sin(n*.062)
            ry=-12+19*u+6*E(667,705)
            rz=-25+28*u
            rx=1
            x=.07-1.58*u
            z=-.36-5.33*u
        elif n<782:
            u=segment(748,782)
            s=1.66+.29*u
            ry=-6+7*u
            rz=10-13*u
            rx=3
            x=0
            z=-.3-.28*u
        else:
            u=segment(782,816) if n<816 else segment(816,850) if n<850 else E(850,924)
            phase=0 if n<816 else 1 if n<850 else 2
            s=[3.39+.28*u,3.54+.26*u,3.77-.39*u][phase]
            ry=[-11+4*u,10-4*u,6-6*u][phase]
            rz=[-8+5*u,7-5*u,5-5*u][phase]
            rx=0
            x=-.033*ry*s
            z=-1.76*s+1.08
    elif n<=1257:
        t=12.49+1.35*segment(1223,1258)
    elif n<1394:
        t=3.76+.5*segment(1327,1394)
        u=E(1337,1369)
        s=1.5+1.00*u
        ry=6-11*u
        rz=12-19*u
        rx=1
        x=-.08-.39*u
        z=-.24+1.31*u
    else:
        u=E(1413,1450)
        v=E(1460,1499)
        t=13.02+1.5*segment(1394,1497)
        s=1.34+.91*u-.86*v
        ry=-7+11*u-5*v
        rz=-17+16*u+8*v
        rx=2-4*u
        x=.07+.04*u-.14*v
        z=-.39+.79*u-1.3*v
    def override(t):
        d=poses(t)
        d['Loopi']=((13,0,0),(0,0,0),(1,1,1))
        if s is not None:d['Phone']=((x,.1,z),tuple(map(radians,(rx,ry,rz))),(s,)*3)
        return d
    r.pose=override
    a=np.frombuffer(r.render(t),np.uint8).reshape(1920,1080,3)
    return cv2.cvtColor(cv2.flip(a,0),cv2.COLOR_RGB2BGR)
ranges=[(33,66),(667,747),(782,951),(1223,1257),(1327,1496),(136,305),(748,781)]
if __name__=='__main__':
    if 'proof' in args:
        samples=[33,49,136,265,302,685,712,731,760,782,825,866,922,1234,1329,1375,1402,1449,1482,1496]
        cells=[]
        for n in samples:
            im=cv2.resize(shots(n),(198,352),interpolation=cv2.INTER_AREA)
            cv2.putText(im,str(n),(6,346),0,.56,(0,90,255),2)
            cells.append(im)
        cv2.imwrite(str(P/'device.jpg'),np.vstack([np.hstack(cells[k:k+5]) for k in range(0,20,5)]))
    else:
        ts=time.time()
        for a,b in ranges:
            if 'base' in args and a in (136,748) or 'feed' in args and a not in (136,748):continue
            for n in range(a,b+1):
                if a in (136,748):assert (P/'inserts'/('%s.jpg'%min(n,269) if a==136 else '%s.jpg'%n)).exists()
                cv2.imwrite(str(OUT/('%s.jpg'%n)),shots(n),[1,97])
            print(a,b,round(time.time()-ts,1),flush=True)
