"""Product photography. Map the app's UI and original cartoons onto the Loopi phone."""
from pathlib import Path
from math import sin,cos,pi,exp,radians
import sys,os,time
P=Path(__file__).resolve().parent
O=P/'glass';O.mkdir(exist_ok=True)
args=sys.argv[1:]
sys.path.insert(0,str(P.parent/'night-shift'))
sys.argv[1:]=['hero']
import render as r
import cv2 as cv,numpy as np
from functools import lru_cache
cv.setNumThreads(2)
r.titles=lambda t:None
original=r.pose
read=r.load
r.load=lambda _:screen
def lerp(a,b,x):return a+(b-a)*x
def S(x):return min(1,max(0,x))
def E(a,b,n):
    u=S((n-a)/(b-a))
    return u**3*(10+u*(-15+6*u))
def peak(n,a,w):return exp(-((n-a)/w)**2)
@lru_cache(maxsize=6)
def ui(name):return read(P/(name+'.png'))
def slide(prev,next,progress,reverse=False):
    if progress<=0:return prev
    if progress>=1:return next
    x=int(1080*progress)
    z=prev.copy()
    if reverse:z[138:2270]=np.hstack((next[138:2270,1080-x:],prev[138:2270,:1080-x]))
    else:z[138:2270]=np.hstack((prev[138:2270,x:],next[138:2270,:x]))
    return cv.blur(z,(1+round(sin(pi*progress)*53),1))
def highlight(img,cx,cy,w,h,n,a,b):
    u=E(a,a+15,n)*(1-E(b-10,b,n))
    if not u:return
    r=34
    x=round(cx-w/2);y=round(cy-h/2)
    m=np.zeros((2340,1080),np.uint8)
    pts=[]
    for j,(xx,yy) in enumerate([(x+w-r,y+r),(x+w-r,y+h-r),(x+r,y+h-r),(x+r,y+r)]):
        for t in np.linspace((j-1)*pi/2,j*pi/2,35):pts.append((round(xx+r*cos(t)),round(yy+r*sin(t))))
    cv.fillConvexPoly(m,np.asarray(pts),255,cv.LINE_AA)
    soft=cv.resize(cv.GaussianBlur(cv.resize(m,(270,585)),(31,31),0),(1080,2340))
    mix=cv.addWeighted(img,1-.21*u,img,0,0)
    cv.copyTo(img,m,mix)
    cv.polylines(mix,[np.asarray(pts)],True,(126,78,245),int(10*u)+1,cv.LINE_AA)
    cv.addWeighted(img,1-u,mix,u,0,dst=img)
def tap(img,x,y,f):
    if not 0<=f<27:return
    u=S(f/26)
    out=img.copy()
    cv.circle(out,(x,y),int(36+108*(1-(1-u)**2)),(255,192,70),9,16)
    cv.circle(out,(x,y),int(26+9*sin(2*pi*u)),(255,244,221),-1,16)
    cv.circle(out,(x,y),int(26+9*sin(2*pi*u)),(173,110,243),5,16)
    cv.addWeighted(out,.96*(1-u),img,.04+.96*u,0,dst=img)
def glass(n):
    global screen
    ease=lambda a,b:E(a,b,n)
    pop=lambda a,w:peak(n,a,w)
    # Local screen positions in pixels, projected to an explicit point on the portrait.
    ux=540;uy=125;cx=540;cy=537
    if n<540:
        t=5.21+(n-210)/183
        k=ease(229,292);l=ease(324,397);v=ease(430,485)
        q=ease(210,257)
        s=1.30+.22*q+1.42*k-.035*l-1.51*v+.07*pop(285,14)
        rx=-5+5*k+5*v
        ry=-10+14*q-8*k+9*l-8*v
        rz=65-72*q-1*k+16*l-17*v
        ux=540-224*k+430*l-206*v
        uy=1170-222*k+214*v
        cy=1055-185*k+130*v+340*(1-q)
        cx=540+237*(1-q)-8*l
        screen=slide(ui('plan'),ui('review'),ease(446,468)).copy()
        highlight(screen,306,951,417,139,n,252,352)
        highlight(screen,776,951,416,139,n,362,451)
        tap(screen,432,977,n-268)
        tap(screen,891,987,n-386)
        tap(screen,689,1976,n-501)
    elif n<1710:
        screen=read(P/'feed'/f'{n}.jpg')
        t=7.04+(n-540)/271
        u=ease(540,615)-ease(605,675)
        j=ease(1003,1110)
        if n>=1290:j=0
        f=(n-540)/132
        s=1.92+1.50*u+1.75*j+.06*sin(f*2.27)
        rx=2.1*cos(f*.94)
        ry=-3.3*cos(f*1.7)+2.8*u-3.8*j
        rz=-6*cos(f*1.3)+5*u+3*j
        cy=440+145*u+274*j+8*sin(f)
        if n>=1290:
            s=1.89+.061*cos(f*3)+.092*pop(1505,4)+.46*ease(1511,1573)
            ry=-4+6*ease(1290,1440)-2*ease(1500,1557)
            rz=8-14*ease(1310,1490)+6*ease(1490,1557)
            rx=-3+3*ease(1290,1557)
            cy=438+69*ease(1510,1553)+11*pop(1505,3)
    else:
        screen=ui('nap').copy()
        t=11.02+(n-1710)/368
        k=ease(1720,1790);l=ease(1835,1926)
        s=1.40+.93*k-.86*l
        rx=6-6*k
        ry=7-10*k+4*l
        rz=19-25*k+12*l
        uy=1170+179*k-179*l
        cy=1040-161*k+142*l
        highlight(screen,540,1551,967,187,n,1770,1889)
    rot=tuple(map(radians,(rx,ry,rz)))
    pos=(.943*(ux/540-1),-.115,2.043167*(1-uy/1170),1.)
    mat=r.mat((0,.1,0),rot,(s,s,s))
    xx,yy,zz,_=mat@pos
    scale=2610/(11.6+yy)
    x=float((cx-540)/scale-xx)
    z=float((960-cy)/scale-zz)
    def override(t):
        p=original(t)
        p['Loopi']=((13.,0,0),(0,0,0),(1,1,1))
        p['Phone']=((x,.1,z),rot,(s,)*3)
        return p
    r.pose=override
    a=np.frombuffer(r.render(t),np.uint8).reshape(1920,1080,3)
    return cv.cvtColor(cv.flip(a,0),cv.COLOR_RGB2BGR)
def board():
    samples=[219,252,300,359,400,437,480,520,551,608,654,698,777,841,890,958,1061,1132,1312,1358,1459,1512,1552,1634,1715,1759,1806,1858,1910,1919]
    ims=[]
    for i in samples:
        z=cv.resize(glass(i),(198,352),interpolation=3)
        cv.putText(z,str(i),(3,348),0,.56,(0,0,0),3,16)
        cv.putText(z,str(i),(3,348),0,.56,(255,255,255),1,16)
        ims.append(z)
    cv.imwrite(str(P/'glass-board.jpg'),np.vstack([np.hstack(ims[k:k+6]) for k in range(0,30,6)]))
if __name__=='__main__':
    if 'proof' in args:board()
    else:
        start=time.time()
        for a,b in [(210,540),(540,1140),(1290,1710),(1710,1920)]:
            if not ('all' in args or str(a) in args):continue
            for i in range(a,b):
                img=glass(i)
                assert cv.imwrite(str(O/f'{i}.jpg'),img,[cv.IMWRITE_JPEG_QUALITY,97,cv.IMWRITE_JPEG_SAMPLING_FACTOR,cv.IMWRITE_JPEG_SAMPLING_FACTOR_444])
                if i%120==0:print(i,round(time.time()-start,1),flush=True)
        print('Done',time.time()-start)
