"""Loopi | One more Reel. 40 seconds. Run python story.py proof or python story.py film."""
from pathlib import Path
import os,sys,subprocess as sp,time,json
from math import sin,cos,radians,pi,exp
from functools import lru_cache
import numpy as np,cv2 as cv
from PIL import Image,ImageDraw,ImageFont
os.chdir(Path(__file__).resolve().parent)
cv.setNumThreads(3)
W,H=1080,1920
Y='#ffe363'; R='#ff4764'; G='#b4ff70'; K='#1f122e'; V='#7537e7'; C='#fffdfb'
def S(u):return max(0,min(1,u))
def E(a,b,n):
    x=S((n-a)/(b-a))
    return x*x*x*(10-15*x+6*x*x)
def P(a,b,n):return exp(-((n-a)/b)**2)
def pop(n,a,d=1):
    return 1-.52*(1-E(a-2*d,a+4*d,n))+.103*P(a+5*d,3*d,n)
def paste(bg,st,x,y,w,deg=0,opacity=1.,smear=0):
    if opacity<.002 or w<2:return
    h0,w0=st.shape[:2]; h=w*h0/w0
    H0,W0=bg.shape[:2]
    a=radians(deg)
    dx=abs(cos(a))*w/2+abs(sin(a))*h/2+3
    dy=abs(cos(a))*h/2+abs(sin(a))*w/2+4+smear
    L,T=max(0,int(x-dx)),max(0,int(y-dy))
    R,B=min(W0,int(x+dx+1)),min(H0,int(y+dy+1))
    if R<=L or B<=T:return
    m=cv.getRotationMatrix2D((w0/2,h0/2),deg,w/w0)
    m[:,2]+=(x-L-w0/2,y-T-h0/2)
    img=cv.warpAffine(st,m,(R-L,B-T))
    if smear>=2:img=cv.blur(img,(1,int(smear)),borderType=0)
    if opacity<.999:img=cv.convertScaleAbs(img,alpha=opacity)
    tile=bg[T:B,L:R]
    alpha=cv.cvtColor(cv.bitwise_not(img[:,:,3]),cv.COLOR_GRAY2BGR)
    cv.add(cv.multiply(tile,alpha,scale=1/255),cv.cvtColor(img,cv.COLOR_BGRA2BGR),dst=tile)
def zoom(im,k=1,deg=0,x=540,y=960,dx=0,dy=0):
    m=cv.getRotationMatrix2D((x,y),deg,k)
    m[:,2]+=(dx,dy)
    return cv.warpAffine(im,m,(W,H),borderMode=cv.BORDER_REFLECT_101)
def rush(im,u,x=540,y=960):
    if u<.04:return im
    lo=cv.resize(im,(432,768),interpolation=cv.INTER_LINEAR)
    z=sum(cv.warpAffine(lo,cv.getRotationMatrix2D((x*.4,y*.4),0,1+i*.04*u),(432,768),borderMode=4).astype('uint16') for i in range(1,7))
    return cv.addWeighted(im,1-.91*u,cv.resize((z//6).astype('u1'),(W,H)),.91*u,0)

@lru_cache(42)
def art(tag):
    name=Path('../night-shift/type/logo0.png') if tag=='logo' else Path('ink')/(tag+'.png')
    a=np.asarray(Image.open(name).convert('RGBA'))
    if tag not in ('loop','lock','bubble'):
        x,y,w,h=cv.boundingRect(a[:,:,3])
        a=a[y:y+h,x:x+w]
    a=cv.cvtColor(a,cv.COLOR_RGBA2BGRA)
    a[:,:,:3]=cv.multiply(a[:,:,:3],cv.cvtColor(a[:,:,3],cv.COLOR_GRAY2BGR),scale=1/255)
    return a
def title(im,tag,n,a,b,y,w,x=525,angle=0,drift=0,slow=False):
    start=24 if slow else 13
    u=E(a,a+start,n);v=E(b-13,b,n)
    if not u or v>=1:return
    s= .81+.19*u+.054*P(a+start*.95,start*.43,n)-.058*v
    dy=50*(1-u)-37*v+drift*sin((n-a)*.049)
    paste(im,art(tag),x,y+dy,w*s,angle+(1-u)*1.7,u*(1-v),21*(1-u)+17*v)
def glow(im,n,a,b,x,y,w,phase=0):
    if n<=a or n>=b:return
    f=(n-a)/(b-a)
    k=sin(pi*f)**.72
    paste(im,art('shine'),x+8*sin(f*4+phase),y-28*f,w*k,(f-.5)*40+phase*11,k)
def spritz(im,n,t,x,y,big=False):
    if n<t or n>t+49:return
    u=(n-t)/49
    for i in range(9 if big else 6):
        ph=1.26+2*pi*i/(9 if big else 6)
        length=(1.6 if big else 1.)*(50+(70+11*(i%4))*(1-(1-u)**3))
        glow(im,n,t+i%4*2,t+42+i%5,x+length*cos(ph),y+length*sin(ph)+64*u*u,27+(i%3)*12,i)
def trail(im,points,p,thickness=15,color=(104,222,255)):
    n=int(len(points)*p)
    if n<2:return
    poly=np.array(points[:n],np.int32)
    for w,c in [(thickness+10,(72,33,53)),(thickness,color)]:
        cv.polylines(im,[poly],False,c,w,cv.LINE_AA)
        cv.circle(im,poly[0],w//2,c,-1,cv.LINE_AA)
        cv.circle(im,poly[-1],w//2,c,-1,cv.LINE_AA)
def mark(im,n,where,shift=0):
    # Ink follows the camera to avoid masking the actual number.
    if where=='camera':
        k=E(540,615,n)-E(605,675,n)
        x=341-51*k;y=444+141*k
        a=566
    else:
        x=630+shift;y=419
        a=714
    if not a<n<a+105:return
    pts=[]
    for t in np.linspace(0,1,61):
        pts.append((x-115*(1-t)-87*sin(pi*t),y-134*(1-t)-50*sin(pi*t)))
    u=E(a,a+24,n);v=E(a+78,a+100,n)
    if v>=1:return
    k=1-v
    trail(im,pts,u*k,12)
    for sy in [-1,1]:
        tip=[(x-(60 if sy<0 else 15)*t,y+(7 if sy<0 else -60)*t) for t in np.linspace(0,1,23)]
        trail(im,tip,E(a+19,a+29,n)*k,12)
def stickers(im,n):
    if n<210:
        title(im,'one',n,-13,199,235,744,angle=2.3,drift=4)
        title(im,'reel',n,-10,200,420,421,angle=2.5,drift=5)
        title(im,'swear',n,105,191,553,371,x=767,angle=-5,drift=5)
        glow(im,n,15,98,225,424,82)
        glow(im,n,21,112,807,390,63,.7)
        glow(im,n,85,181,930,785,58,1)
        return
    if n<540:
        k=E(234,290,n)
        title(im,'limit',n,210,353,220+15*k,518,angle=1.6)
        title(im,'five',n,236,353,407,599,angle=1.6)
        title(im,'reset',n,350,536,220-76*E(440,483,n),445-31*E(440,483,n),angle=-1.3)
        title(im,'alarm',n,365,536,408-124*E(440,483,n),641-145*E(440,483,n),angle=-1.3)
        glow(im,n,267,344,877,373,73)
        glow(im,n,388,447,159,402,77)
        return
    if n<1140:
        title(im,'meet',n,544,706,212,649,angle=1)
        mark(im,n,'camera')
        title(im,'counts',n,704,897,156,531)
        title(im,'each',n,719,896,264,657)
        title(im,'scroll',n,895,1017,209,806,angle=1.35)
        title(im,'sleepier',n,1015,1138,243,835,angle=-1.35)
        for k in [662,782,902,1022]:
            if k<=n<k+51:
                f=(n-k)/51
                x=799+28*sin(f*3.1);y=438-8*sin(f*pi)+60*E(1010,1082,n)
                paste(im,art('plus'),x,y,132*pop(n,k,1.65),-7,1-E(k+27,k+48,n))
                spritz(im,n,k,745,y)
        if n>=1045:
            for i in range(3):
                f=(n-1046-18*i)/66
                if 0<f<1:paste(im,art('z'),410+68*f,550-175*f,52+26*f,-13+7*f,sin(pi*f)**.7)
        return
    if n<1290:
        title(im,'done',n,1140,1287,286,844)
        title(im,'right',n,1211,1288,473,514,angle=3.7)
        for x in [234,845]:glow(im,n,1220,1277,x,488,75)
        return
    if n<1545:
        title(im,'bonus',n,1291,1504,164,783,angle=1)
        title(im,'roll',n,1305,1501,280,649,angle=1)
        for k in [1352,1478]:
            if k<=n<k+51:
                f=(n-k)/51
                x=822+28*sin(f*3.1)
                paste(im,art('plus'),x,433,131*pop(n,k,1.65),-7,1-E(k+28,k+47,n))
                spritz(im,n,k,758,433)
        if n>=1501:
            title(im,'bonk',n,1500,1544,240,576,angle=6)
            spritz(im,n,1500,260,265)
        return
    if n<1710:
        title(im,'clock',n,1552,1663,245,702)
        return
    if n<1920:
        title(im,'paused',n,1663,1904,216,714)
        title(im,'until',n,1677,1904,370,610)
        return
    if n<2160:
        title(im,'both',n,1928,2156,346,822,slow=True)
        title(im,'rest',n,1989,2156,527,591,angle=2.7,slow=True)
        glow(im,n,1999,2059,821,972,79)
    else:
        title(im,'logo',n,2155,2431,340,673,x=539,slow=True)
        title(im,'call',n,2180,2431,563,716,x=539,slow=True)
        title(im,'android',n,2196,2431,697,401,x=539,slow=True)
        glow(im,n,2171,2247,912,255,61)
        glow(im,n,2203,2325,129,388,54)
        glow(im,n,2260,2396,860,714,55)
def break_time(im,n):
    u=E(1543,1586,n)
    v=E(1684,1710,n)
    a=u*(1-v)
    # Dim the image around the alert and move the eye from the capsule to the lock row.
    if n<1710:
        l=E(1543,1570,n)*(1-E(1699,1716,n)*.47)
        mini=cv.resize(im,(144,256),interpolation=cv.INTER_LINEAR)
        detail=cv.resize(cv.GaussianBlur(mini,(11,11),0),(1080,1920))
        im=cv.addWeighted(im,1-.91*l,detail,.26*l,0)
        im=cv.add(im,(14*l,3*l,7*l,0))
    cx=540
    cy=506+403*u+42*v-12*P(1585,7,n)
    sc=.46+.54*u+.04*P(1586,8,n)
    w=960*sc
    visible=E(1546,1563,n)*(1-v)
    if visible>0:
        paste(im,art('bubble'),cx,cy,w,opacity=visible,smear=45*P(1561,7,n))
        paste(im,art('sleeper'),cx-313*sc,cy+13*sc+4*sin(n*.13),260*sc,2*sin(n*.079),visible)
        for phase,coord in enumerate([(-407,-72),(-217,-108),(-405,75),(-254,88),(416,-110)]):
            paste(im,art('shine'),cx+coord[0]*sc,cy+coord[1]*sc,sc*(20+9*sin(phase*9+n*.11)),phase*10,visible)
    k=E(1561,1581,n)*(1-E(1650,1683,n))
    if k>.01:
        off=146*(1-E(1564,1582,n))
        dy=6*sin(n*.085)+51*(1-k)+10*P(1583,4,n)
        size=166*(.73+.27*k+.09*P(1585,5,n))
        paste(im,art('loop'),cx,1295+dy-off,size,opacity=k)
        paste(im,art('lock'),cx,1295+dy,size,opacity=k)
        spritz(im,n,1583,540,1261,True)
    return im
def source(n):
    d='hero' if n<210 or 1140<=n<1290 or n>=1920 else 'glass'
    im=cv.imread(f'{d}/{n}.jpg')
    if im is None:raise FileNotFoundError((d,n))
    return im
@lru_cache(2)
def gradient(night):
    h=702
    y,x=np.mgrid[:h,:1080].astype('f')
    a=np.clip(1-(y-(400 if night else 475))/200,0,1)
    a=a*a*(3-2*a)
    light=1.-((x-570)**2/1080**2)-.09*(y/702)
    c=np.array([89,23,47] if night else [207,159,197],dtype='f')
    c=np.uint8(np.clip(c+(light[:,:,None]**4)*np.array([54,28,33] if night else [39,76,55]),0,255))
    return c,cv.cvtColor(np.uint8(a*255),cv.COLOR_GRAY2BGR)
def scrim(im,n):
    night=n>1700
    col,a=gradient(night)
    u=E(1710,1742,n)*(1-E(1885,1909,n)) if night else E(236,265,n)*(1-E(465,500,n))
    if u<=0:return im
    aa=cv.convertScaleAbs(a,alpha=u)
    z=im[:702]
    z[:]=cv.add(cv.multiply(z,cv.bitwise_not(aa),scale=1./255),cv.multiply(col,aa,scale=1./255))
    return im
def frame(n):
    im=source(n)
    if 1543<=n<1710:im=break_time(im,n)
    if 1663<=n<1710:
        title(im,'paused',n,1663,1920,216,714)
        title(im,'until',n,1677,1920,370,610)
    if 1499<=n<=1516:
        shake=P(1505,3.6,n)
        im=zoom(im,1+.028*shake,1.33*shake*sin(n*1.7),dx=10*shake,dy=7*shake*sin(n*2))
    # An app switch swipes vertically. Reaction cuts follow the eyes. A soft star wipe leads to bedtime.
    if 528<=n<=551:
        d=round(1920*E(528,551,n))
        prev=im if n<540 else source(539)
        nxt=im if n>=540 else source(540)
        im=np.vstack((prev[d:],nxt[:d]))
        im=cv.blur(im,(1,1+round(95*P(540,5.8,n))))
    if abs(n-210)<9 or abs(n-1290)<9:
        a=210 if n<500 else 1290
        im=rush(im,.71*P(a,4.2,n))
    if abs(n-1140)<11:
        im=rush(im,.54*P(1140,4.7,n),506,795)
    if 1695<n<1723:
        p=P(1710,6.7,n)
        im=rush(im,.53*p)
        im=cv.addWeighted(im,1-.5*p,im,0,112*p)
    if 1900<=n<1920:
        im=nightwipe(im,n)
    elif 1920<=n<1945:
        im=nightwipe(im,n)
    if 235<=n<490 or 1710<=n<1910:im=scrim(im,n)
    stickers(im,n)
    return im
@lru_cache(1)
def starfield():
    y,x=np.mgrid[0:1920,0:1080].astype('f')
    x-=540;y-=966
    phi=np.arctan2(y,x)
    return np.sqrt(x*x+y*y)/np.clip(.81-.181*np.sin(phi*5+.15),.25,1.1)
def nightwipe(im,n):
    # Storybook iris. Frame edge is drawn in the star's gold.
    if n<1920:
        u=E(1900,1921,n);d=1900*(1-u)
    else:
        u=1-E(1919,1944,n);d=1900*(1-u)
    dist=starfield()
    a=np.clip((dist-d)/12,0,1)
    b=np.clip((dist-d-46)/11,0,1)
    aa=cv.cvtColor(cv.convertScaleAbs(a,alpha=255),cv.COLOR_GRAY2BGR)
    bb=cv.cvtColor(cv.convertScaleAbs(b,alpha=255),cv.COLOR_GRAY2BGR)
    bg=cv.multiply(cv.subtract(aa,bb),(115,212,255,0),scale=1/255)
    bg=cv.add(bg,cv.multiply(bb,(74,35,36,0),scale=1/255))
    return cv.add(bg,cv.multiply(im,cv.bitwise_not(aa),scale=1/255))

def sheet(frames,name='proof.jpg',w=180,columns=6):
    imgs=[]
    for n in frames:
        a=cv.resize(frame(n),(w,w*16//9),interpolation=cv.INTER_AREA)
        cv.putText(a,str(n),(3,20),0,.51,(0,0,0),3,16)
        cv.putText(a,str(n),(3,20),0,.51,(255,255,255),1,16)
        imgs.append(a)
    while len(imgs)%columns:imgs.append(np.zeros_like(imgs[0]))
    cv.imwrite(name,np.vstack([np.hstack(imgs[k:k+columns]) for k in range(0,len(imgs),columns)]),[1,96])
def encode(target):
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','bgr24','-video_size','1080x1920','-framerate','60','-i','pipe:0','-i','mix.wav','-map','0:v','-map','1:a','-vf','scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-threads','7','-crf','16','-preset','veryfast','-profile:v','high','-level','4.2','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-g','120','-movflags','+faststart','-af','volume=0dB','-c:a','aac','-b:a','256k','-ar','48000','-metadata','title=Loopi | One More Reel',target]
    ts=time.monotonic()
    with sp.Popen(cmd,stdin=-1) as pipe:
        for n in range(2400):
            im=frame(n)
            assert im.shape==(1920,1080,3) and im.dtype==np.uint8
            pipe.stdin.write(im.tobytes())
            if not n%120:print(n,round(time.monotonic()-ts,2),flush=True)
        pipe.stdin.close()
        if pipe.wait():raise RuntimeError('Encoder failed')
    print('Done',round(time.monotonic()-ts,2),flush=True)

if __name__=='__main__':
    if 'film' in sys.argv:
        encode('rendering.mp4')
        os.replace('rendering.mp4','Loopi-One-more-Reel-60fps.mp4')
    elif 'proof' in sys.argv:
        sheet([0,42,132,190,229,302,390,496,565,605,653,683,725,775,842,924,996,1076,1161,1237,1307,1376,1456,1491,1515,1561,1604,1648,1694,1738,1811,1887,1910,1964,2011,2101,2168,2209,2260,2399],'board.jpg',189,5)
    else:
        sheet(list(map(int,sys.argv[1:])),'details.jpg',252,4)
