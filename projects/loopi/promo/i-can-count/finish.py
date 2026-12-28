"""I Can Count | edit, titles and compositing. Frames 0..1679 inclusive.
Run python finish.py proof or python finish.py film. Optional python finish.py 0 33 128 ...
"""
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
def col(s):return tuple(bytes.fromhex(s[1:]))[::-1]
def layer(im,crop=False):
    if crop:im=im.crop(im.getbbox())
    return cv.cvtColor(np.asarray(im.convert('RGBa')),cv.COLOR_RGBA2BGRA)
@lru_cache(None)
def file(s):
    return layer(Image.open('../night-shift/type/'+s+'.png').convert('RGBA'),True)
@lru_cache(None)
def font(f,s):return ImageFont.truetype('C:/Windows/Fonts/'+f+'.ttf',s)
@lru_cache(90)
def label(s,face='ariblk',color=C,stroke=0,slant=0,space=-8,sz=185,shade=0):
    f=font(face,sz)
    width=sum(f.getlength(g)+space for g in s)
    im=Image.new('RGBA',(int(width+260),sz*2+100))
    d=ImageDraw.Draw(im)
    for off in ([shade,0] if shade else [0]):
        x=100
        for g in s:
            d.text((x,sz+40+off),g,anchor='ls',font=f,fill=color if not off else K,stroke_width=stroke,stroke_fill=K)
            x+=f.getlength(g)+space
    z=layer(im,True)
    if slant:
        h,w=z.shape[:2]
        z=cv.warpAffine(z,np.float32([[1,-slant,h*slant],[0,1,0]]),(w+int(h*slant)+2,h))
    return z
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
def say(bg,s,y,w,c=C,x=525,angle=0,opacity=1,smear=0,face='ariblk',slant=.155,stroke=11):
    paste(bg,label(s,face,c,stroke,slant,-5 if face=='impact' else -8,190,8 if stroke else 0),x,y,w,angle,opacity,smear)
def zoom(im,k=1,deg=0,x=540,y=960,dx=0,dy=0):
    m=cv.getRotationMatrix2D((x,y),deg,k)
    m[:,2]+=(dx,dy)
    return cv.warpAffine(im,m,(W,H),borderMode=cv.BORDER_REFLECT_101)
def rush(im,u,x=540,y=960):
    if u<.04:return im
    lo=cv.resize(im,(432,768),interpolation=cv.INTER_LINEAR)
    z=sum(cv.warpAffine(lo,cv.getRotationMatrix2D((x*.4,y*.4),0,1+i*.04*u),(432,768),borderMode=4).astype('uint16') for i in range(1,7))
    return cv.addWeighted(im,1-.91*u,cv.resize((z//6).astype('u1'),(W,H)),.91*u,0)
def tint(a,f=1,add=0):
    return cv.addWeighted(a,f,a,0,add)
def get(n,d):
    im=cv.imread(f'{d}/{int(n)}.jpg')
    if im is None:raise FileNotFoundError(str((d,n)))
    return im
def bunny(n):return get(n,'hero')
def phone(n):return get(n,'device')
def cut(n):return get(n,'inserts')
def headline(im,n):
    y=round(244-50*(1-E(-4,6,n))-248*E(129,137,n))
    if y<=0:return
    im[:y]=[248,251,255]
    im[y:y+10]=col(K)
    paste(im,label('ME AT 11:59 PM',color=K,space=-9),540,y-87,821)
def hook(n):
    im=phone(n) if 33<=n<67 else bunny(n)
    u=max(P(i,3.45,n) for i in (0,33,67,101,136))
    im=rush(im,u*.66 if n<9 else u)
    if n<136:
        headline(im,n)
        start=pop(n,-1,1.15)
        w=856*start*(1+.047*P(68,4,n)+.085*E(101,132,n))
        say(im,'“ONE MORE',1391+12*sin(n*.11),w*.96,C,angle=3)
        say(im,'REEL.”',1578+12*sin(n*.11),w*.735,Y,angle=3)
    return im
def setup(n):
    if n<306:
        im=phone(n)
        if n<261:
            d=min(abs(n-f) for f in (136,153,171,187,204,221,238))
            if d<2:im=cv.blur(im,(1,19 if d==0 else 8))
        u=P(270,4,n)
        im=rush(im,u,530,680)
        if n>=270:
            im=zoom(im,1+.23*E(270,306,n),0,528,560)
        return im
    if n<339:
        im=bunny(n)
        say(im,'LOOPI AT...',365,704*pop(n,306),Y,angle=2)
        return im
    im=cut(max(n,340))
    if n>=374:
        u=E(374,407,n)
        im=zoom(im,1.25+.18*u,-5+9*u+1.5*sin(1.4*n),540,984,11*sin(1.32*n),7*cos(1.72*n))
    return tint(im,1-.945*E(393,408,n),63*P(339,2.9,n))
@lru_cache(4)
def silhouette(i):
    im=Image.new('L',(1120,1120))
    d=ImageDraw.Draw(im)
    if i==0:
        d.ellipse((71,71,1049,1049),fill=255)
        d.ellipse((124,124,996,996),fill=0)
        for j in range(12):
            x,y=cos(pi*j/6),sin(pi*j/6)
            d.line((560+367*x,560+367*y,560+414*x,560+414*y),fill=255,width=29)
        d.line((559,230,559,562,807,689),fill=255,width=42)
        d.ellipse((512,512,608,608),fill=255)
    if i==1:
        d.polygon([(468,105),(677,105),(677,867),(836,867),(836,1012),(284,1012),(284,867),(444,867),(444,333),(263,409),(263,226)],fill=255)
    if i==2:
        d.rounded_rectangle((110,215,1010,905),radius=163,fill=255)
        d.polygon([(447,351),(447,769),(791,560)],fill=0)
    if i==3:
        for k in (-1,1):
            mask=Image.new('L',im.size)
            ImageDraw.Draw(mask).ellipse((456,9,695,664),fill=255)
            im.paste(255,(0,0,1120,1120),mask.rotate(-k*21,center=(575,600),resample=2))
        d.ellipse((83,344,1037,1064),fill=255)
        for x in (382,738):d.ellipse((x-42,663,x+42,770),fill=0)
        d.arc((488,714,561,813),0,178,fill=0,width=20)
        d.arc((559,714,632,813),0,178,fill=0,width=20)
    return np.array(im)
@lru_cache(1)
def noise():
    return np.random.default_rng(152).normal(0,6,(1310,1210)).astype('int16')
def square(mask,w,deg,y=590):
    h0,w0=mask.shape
    m=cv.getRotationMatrix2D((w0/2,h0/2),deg,w/w0)
    m[:,2]+=(540-w0/2,y-h0/2)
    return cv.warpAffine(mask,m,(1080,1180))
def cards(n):
    bg=np.zeros((1920,1080,3),'u1')
    if n>=544:
        if 560<=n<=592:
            for k in [-1,1]:
                x=int(540+k*137+48*E(573,578,n)-66*E(582,589,n))
                u=(E(560,566,n) if k<0 else E(566,572,n))*(1-E(586,592,n))
                if u>.05:
                    y=950-int(15*u)
                    cv.ellipse(bg,(x,y),(43,int(63*u)),0,0,360,col(C),-1,cv.LINE_AA)
                    cv.ellipse(bg,(x+int(15*cos(n*.32)),y+5),(24,int(41*u)),0,0,360,col(K),-1,cv.LINE_AA)
                    cv.circle(bg,(x-8,y-int(23*u)),int(9*u),col(C),-1,cv.LINE_AA)
        return bg
    i,d=divmod(n-408,34)
    if d==0:return bg
    k=(d-1)/32
    j=E(22,32,d) if i==3 else 0
    plate=square(silhouette(i),[1022,953,1043,985][i]*(1.17-.22*k),((-1)**i)*(k-.5)*10)
    typ=label(['JUST','one','MORE','REEL?'][i],['ariblk','arialbi','ariblk','impact'][i],C,0,[.16,0,.03,0][i],-9,256)[:,:,3]
    words=square(typ,[727,674,823,793][i]*(.94+.075*k+.3*(1-E(0,8,d))+j*.17),2*sin(3*d)*j,590+int(30*sin(3*d)*j))
    a=cv.bitwise_xor(plate,words)
    a=242-cv.convertScaleAbs(a,alpha=.899)
    blur=round(117*(1-E(0,9,d))+105*j)
    if blur>1:a=cv.blur(a,(1,blur))
    u=(n*11)%120
    a=cv.add(a,noise()[u:u+1180,u:u+1080],dtype=cv.CV_8U)
    peak=[15,17,18,19][i]
    strength=(.17+.83*sin(pi/2*min(d/peak,(34-d)/(34-peak)))**.73)*(1.-.037*(1-P(peak,2.5,d)))
    if i==2 and d==peak:strength*=1.021
    bg[370:1550]=cv.cvtColor(cv.convertScaleAbs(a,alpha=strength),cv.COLOR_GRAY2BGR)
    return bg

def wipe(left,right,u,tilt=.25):
    edge=int(1190-2190*u)
    poly=np.array([(edge+int(H*tilt),0),(W+4,0),(W+4,H),(edge,H)],np.int32)
    mask=np.zeros((H,W),'u1')
    cv.fillConvexPoly(mask,poly,255)
    cv.copyTo(right,mask,left)
    cv.line(left,tuple(poly[0]),tuple(poly[-1]),col('#fdf2dc'),89,cv.LINE_AA)
    cv.line(left,tuple(poly[0]),tuple(poly[-1]),col('#c899ef'),50,cv.LINE_AA)
    return cv.blur(left,(round(6+121*sin(pi*u)),1))
def count(n):
    if n<681:
        im=bunny(n)
        if 623<=n:
            i=(n>=636)+(n>=653)
            a=[623,636,653][i]
            v=1-E(a,a+4,n)
            say(im,['I','CAN','COUNT.'][i],1280+v*45,[156,516,887][i]*pop(n,a),Y if i==2 else C,smear=v*111,angle=1.6)
        if n>=667:
            im=wipe(im,phone(n),E(667,683,n))
        if n<617:im=tint(im,E(601,615,n))
        return im
    im=phone(n)
    if n<714:
        if n<688:im=cv.blur(im,(1+round(85*(1-E(680,687,n))),1))
    elif n<748:
        u=P(731,4.3,n)
        im=rush(im,u,540,606)
        if n<720:im=tint(im,1,46*P(714,3,n))
    elif n<782:
        if n<755:im=rush(im,.73*P(748,3,n))
        if n>=754:
            say(im,'HIM AGAIN?!',1390,777*pop(n,754),Y,angle=5-1.7*E(755,780,n),face='impact')
    elif n<884:
        if n<792:im=tint(im,1,71*P(782,3.7,n))
        if abs(n-816)<6:im=cv.blur(im,(1+int(137*P(816,3,n)),1))
        if n>=865:
            im=tint(im,1,61*P(868,3,n))
        if 782<=n<816:
            say(im,'LIMIT',1215,469*pop(n,782),C,angle=3)
        elif n>=816:
            j=n>=850
            say(im,'+2' if j else '+1',1140,(421+36*j)*pop(n,850 if j else 816),Y if j else G,angle=-3+6*j)
            say(im,'BONUS',1367,492,C,angle=-3+6*j)
    else:
        v=E(884,901,n)
        im=tint(im,1-.56*v,28*P(903,2.7,n))
        scale=.35+.65*v+.071*P(900,4,n)
        paste(im,file('notice'),540,640+238*v,int(981*scale),opacity=E(884,891,n),smear=36*P(891,3,n))
        if n>=907:say(im,'NAP TIME.',1226,717*pop(n,907),Y,angle=3)
    return im
def shutters(im,n):
    h=round(393*P(952,9.,n))
    if h:im[:h]=0;im[-h:]=0
    return im
@lru_cache(1)
def receipt():
    dark='#30283b'
    im=Image.new('RGBA',(870,1470))
    d=ImageDraw.Draw(im)
    d.rectangle((14,35,856,1436),fill='#fff9e9')
    for x in range(14,854,21):
        for y,k in ((35,-1),(1436,1)):
            d.polygon([(x,y),(x+11,y+14*k),(x+21,y)],fill='#fff9e9')
    def line(y):
        for x in range(76,812,32):d.line((x,y,x+22,y),fill=dark,width=4)
    def typeat(x,y,s,sz,face='courbd',c=dark,anc='mm'):
        d.text((x,y),s,font=font(face,sz),fill=c,anchor=anc)
    typeat(435,144,'LOOPI',113,'ariblk')
    typeat(435,249,'NIGHT SHIFT  /  02:00 AM',42)
    line(333)
    typeat(80,408,'REEL',48,anc='lm')
    typeat(788,408,'QTY',48,anc='rm')
    line(472)
    for i,(name,num) in enumerate([('Rocket duck','03'),('DJ cat','01'),('Gym frog','01'),('Other chaos','07')]):
        typeat(80,553+i*91,name,57,anc='lm')
        typeat(788,553+i*91,num,57,anc='rm')
    line(912)
    typeat(435,1008,'12 REELS',121,'ariblk')
    typeat(435,1142,'PROMISED     01',54)
    rng=np.random.default_rng(65)
    x=144
    while x<723:
        w=int(rng.integers(3,15))
        d.rectangle((x,1227,x+w,1322),fill=dark)
        x+=w+int(rng.integers(2,10))
    typeat(435,1370,'THANK YOU. GO TO BED.',35)
    return layer(im)
@lru_cache(1)
def stamp():
    a=Image.new('RGBA',(750,257))
    d=ImageDraw.Draw(a)
    c='#ea264d'
    d.rounded_rectangle((9,9,740,248),radius=23,width=14,outline=c)
    d.rounded_rectangle((25,25,724,232),radius=13,width=4,outline=c)
    d.text((367,120),'BUSTED',anchor='mm',font=font('ariblk',153),fill=c)
    b=np.array(a)
    b[np.random.default_rng(2).random((257,750))>.943,3]=0
    return layer(Image.fromarray(b))
def receipts(n):
    if n<=1054:
        im=bunny(n)
        im=tint(im,1-.95*E(1040,1055,n))
        if n>=965:
            a=1-E(1040,1054,n)
            y=1273-150*E(1005,1018,n)
            say(im,'YOU SAID',y,658*pop(n,965),C,opacity=a)
            if n>=983:say(im,'ONE.',y+186,576*pop(n,983),R,opacity=a)
            if n>=1013:say(im,'I KEPT THE RECEIPTS.',1548,879*pop(n,1013),Y,face='impact',angle=1)
        return im
    if n<=1122:
        q=n>=1088
        if not q:
            im=bunny(972+n-1055)
            w=752+48*E(1055,1088,n)
            y=935-1334*(1-E(1051,1067,n))
            deg=-5+8*E(1055,1088,n)
        else:
            im=cut(173+int((n-1088)*.39))
            w=967+60*E(1088,1123,n)
            y=782+16*sin(n*.2)
            deg=-5+3*E(1088,1123,n)
        im=cv.resize(cv.GaussianBlur(cv.resize(im,(162,288)),(25,25),0),(1080,1920))
        im=tint(im,.665*E(1054,1064,n))
        paste(im,receipt(),540,y,w,deg,smear=80*P(1058,5,n))
        if n>=1095:
            sc=1+.53*(1-E(1095,1100,n))
            paste(im,stamp(),540,810,816*sc,12,E(1094,1098,n))
            if n<1107:im=zoom(im,1.034,0,dx=13*P(1100,3,n)*cos(3*n),dy=24*P(1100,2.7,n)*sin(3*n))
        if n<1088:
            say(im,'I KEPT THE RECEIPTS.',1548,879,Y,face='impact',angle=1)
        return im
    if n<=1169:
        t=n-1123
        im=cut(238+t if t<18 else 748+t-18)
        im=zoom(im,1.04+E(1142,1170,n)*.19,3*sin(n*.17),540,887)
        im=tint(im,1-.95*E(1156,1170,n))
        say(im,'3 DUCK',1276,719*pop(n,1123),angle=4)
        if n>=1131:say(im,'REELS?!',1460,854*pop(n,1131),G,angle=4)
        return im
    if n<=1222:
        im=bunny(n)
        im=tint(im,E(1169,1178,n))
        if n>=1175:say(im,'OK, FAIR.',1408,834*pop(n,1175),Y,angle=3)
        return rush(im,E(1214,1224,n))
    if n<=1257:
        im=phone(n)
        paste(im,file('logo0'),540,351,818*pop(n,1223))
        return rush(im,1-E(1222,1232,n))
    return bunny(n)
def product(n):
    im=phone(n)
    if n<1394:
        if n<1334:im=rush(im,1-E(1326,1334,n))
        if 1347<=n<=1362:im=rush(im,P(1354,4,n),660,1104)
        say(im,'SET YOUR LIMIT',312,898*pop(n,1327),C,angle=1.2,face='impact')
    else:
        if n<1402:im=cv.blur(im,(1+int(142*(1-E(1393,1402,n))),1))
        im=tint(im,1,48*P(1412,2.7,n))
        if 1426<=n<1435:im=rush(im,.38*P(1429,2.3,n))
        if n>=1471:
            im=zoom(im,1+.063*P(1475,4,n)+.072*P(1487,3,n),.82*sin(.39*n))
        say(im,'PICK A RESET TIME',314,927*pop(n,1394),Y,angle=-1,face='impact')
    return im

@lru_cache(3)
def result_bg(i):
    c=np.array(col(['#37b188','#7052e5','#376ae4'][i]))
    y,x=np.mgrid[0:884,0:1080]
    z=np.clip(.83+.48*np.exp(-((x-427)**2+(y-58)**2)/400000)-.00025*y,0,1.35)
    z+=np.random.default_rng(i).normal(0,.013,z.shape)
    return np.clip(c[None,None,:]*z[:,:,None],0,255).astype('u1')
def result(n,i):
    a=1497+34*i
    k=max(0,min(33,n-a))
    bg=np.empty((1920,1080,3),'u1')
    plate=bunny([67,628,1605][i]+k)
    plate=zoom(plate,1.055+.08*E(0,34,k),0,540,835)
    bg[:1036]=plate[[247,335,553][i]:[1283,1371,1589][i]]
    bg[1036:]=result_bg(i)
    cv.rectangle(bg,(0,1032),(1080,1042),col(C),-1)
    cv.circle(bg,(540,1043),115,col(K),-1,cv.LINE_AA)
    cv.circle(bg,(540,1036),111,col(C),-1,cv.LINE_AA)
    cv.circle(bg,(540,1036),98,tuple(map(int,result_bg(i)[160,700])),-1,cv.LINE_AA)
    if i==0:
        cv.fillConvexPoly(bg,np.array([[518,981],[598,1036],[518,1091]]),col(C),cv.LINE_AA)
    elif i==1:
        theta=np.arange(10)*pi/5-pi*.5+k*.013
        r=np.array([73,35]*5)
        cv.fillPoly(bg,[(np.array([540,1036])+np.stack([r*np.cos(theta),r*np.sin(theta)],1)).astype('int32')],col(Y),cv.LINE_AA)
    else:
        cv.circle(bg,(540,1036),63,col(C),8,cv.LINE_AA)
        cv.line(bg,(540,1036),(540,994),col(C),9,cv.LINE_AA)
        cv.line(bg,(540,1036),(576,1055),col(C),9,cv.LINE_AA)
    u=1+.034*P(7,4,k)
    paste(bg,label(['10','+2','7 AM'][i],space=-12,sz=280),526,1310,[387,449,724][i]*u)
    paste(bg,label(['REEL LIMIT','RANDOM BONUS','RESET TIME'][i],space=-3,sz=123),526,1517,[535,786,576][i])
    paste(bg,label('EXAMPLE',face='arialbd',space=22,sz=90),529,1657,261,opacity=.8)
    return bg
def closing(n):
    im=bunny(n)
    paste(im,file('logo0'),536,361,(654+27*E(1599,1679,n))*pop(n,1599,1.65))
    if n>=1610:
        paste(im,label('Reel limits for Android',face='arialbd',space=-4,sz=130),532,584,675,opacity=E(1610,1621,n))
    if n>=1633:
        u=E(1632,1645,n)
        say(im,'Good night.',1637+41*(1-u),508,Y,opacity=u,angle=3,slant=.05,stroke=8)
    return im
def ending(n):
    if n<1497:return product(n)
    if n<1599:return result(n,(n-1497)//34)
    return closing(n)
def frame(n):
    if n<136:return hook(n)
    if n<408:return setup(n)
    if n<602:return cards(n)
    if n<952:return shutters(count(n),n)
    if n<1327:return shutters(receipts(n),n)
    for a in [1497,1531,1565,1599]:
        if a-6<=n<a+6:
            x=round(1080*E(a-6,a+6,n))
            l=ending(min(a-1,n));r=ending(max(a,n))
            im=np.hstack((l[:,x:],r[:,:x]))
            return cv.blur(im,(1+round(72*P(a,2.6,n)),1))
    return ending(n)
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
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','bgr24','-video_size','1080x1920','-framerate','60','-i','pipe:0','-i','mix.wav','-map','0:v','-map','1:a','-vf','scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-threads','7','-crf','15','-preset','veryfast','-profile:v','high','-level','4.2','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-g','120','-movflags','+faststart','-af','volume=-1.7dB','-c:a','aac','-b:a','256k','-ar','48000','-metadata','title=Loopi | I Can Count',target]
    ts=time.monotonic()
    with sp.Popen(cmd,stdin=-1) as pipe:
        for n in range(1680):
            im=frame(n)
            assert im.shape==(1920,1080,3) and im.dtype==np.uint8
            pipe.stdin.write(im.tobytes())
            if not n%120:print(n,round(time.monotonic()-ts,2),flush=True)
        pipe.stdin.close()
        if pipe.wait():raise RuntimeError('Encoder failed')
    print('Done',round(time.monotonic()-ts,2),flush=True)
if __name__=='__main__':
    if 'film' in sys.argv:
        encode('export.mp4')
        os.replace('export.mp4','Loopi-I-Can-Count-60fps.mp4')
    elif 'proof' in sys.argv:
        sheet([18,53,97,121,159,199,253,291,320,361,389,423,459,494,529,573,615,629,641,662,674,694,741,765,805,832,875,895,923,973,995,1029,1073,1092,1105,1143,1188,1244,1266,1283,1302,1319,1332,1374,1418,1454,1507,1543,1576,1607,1623,1646,1677,1679])
    else:sheet(list(map(int,sys.argv[1:])),'parts.jpg',216,5)
