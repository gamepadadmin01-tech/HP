"""I Can Count • original mascot animation pass.
python hero.py proof 0 13 24 ...   -> small labelled frames in hero_src/board.jpg
python hero.py all             -> final loss-minimal 4:4:4 JPEGs in hero/
python hero.py 306-339 678     -> re-render selected frames only
Based on the original Blender-exported bunny rig, new keyframe tracks and lighting.
"""
from pathlib import Path
from math import pi, cos, sin, exp, radians as rad, sqrt, copysign
import sys, time
HERE=Path(__file__).resolve().parent
BUN=HERE.parent/'night-shift'
SRC=HERE/'hero_src'
OUT=HERE/'hero'
sys.path.insert(0,str(BUN/'deps'))
import cv2, numpy as np, moderngl as gl
RANGES=((0,32),(67,135),(306,339),(602,713),(952,1054),(1170,1222),(1258,1326),(1599,1679))
def ease(a,b,t):
    u=min(1,max(0,(t-a)/(b-a)))
    return u*u*u*(10+u*(6*u-15))
def I(a,b,f):return a+(b-a)*f
def arc(a,b,t):return sin(pi*min(1,max(0,(t-a)/(b-a))))
def yt(x,z):
    h=np.arcsin(copysign(abs(z/.734)**(1/.89),z))
    r=cos(h)**.89*(1-.128*z/.734)
    return -.782*sqrt(max(0,r*r-x*x))
def pose(n):
    m={}
    def obj(name,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1):
        m[name]=((x,y,z),tuple(map(rad,(rx,ry,rz))),(s,)*3 if isinstance(s,(int,float)) else s)
    E=lambda a,b:ease(a,b,n)
    P=lambda a,w:exp(-((n-a)/w)**2)
    U=lambda a,b,c,d:E(a,b)*(1-E(c,d))
    x=z=rx=tilt=yaw=gx=gz=kick=wink=wave=waveRot=jaw=blink=snooze=soft=night=burst=last=relief=spark=think=lift=squeeze=brow=0.
    t=n/60
    gaze=scale=1.
    s=2.
    z=.19
    pitch=-3
    rock=roll=flap=0
    if n<50:
        # A high-energy hello. Leads with her hand, then ears follow through.
        x=-.165+.033*E(-4,20)+.013*sin(t*13.)
        z=.046+.228*E(-6,20)+.143*P(11,7)
        s=1.82+.151*E(-6,25)+.081*P(8,7)
        scale=1.19+.086*P(9,6)
        pitch=-3-3*E(6,23)
        tilt=-8+12*E(-2,19)+4*P(11,5)-2*P(25,5)
        roll=3*sin(t*10.)
        yaw=-7+9*E(-4,22)
        flap=13*P(8,5)-8*P(17,6)
        wave=.47+.54*E(-2,8)-.16*P(19,4)
        waveRot=29*sin(2*pi*(n+2)/15.)
        kick=.9*P(9,6)-.45*P(24,7)
        jaw=.88*U(1,8,20,27)
        gx=.018-.034*E(8,17)
        gz=.024
        spark=.95
    elif n<162:
        # Same camera through the crash zoom so it reads as one emphatic reaction.
        f=E(100,132)
        s=2.19+.136*E(67,99)+1.124*f+.127*P(124,5)
        z=.191+.067*P(75,6)+.249*f
        x=.103-.115*E(70,96)-.037*f
        pitch=-7+5*E(68,98)-3*P(117,9)
        tilt=11-17*E(73,98)+6*P(95,9)+12*E(100,128)
        yaw=6-11*E(72,93)+6*E(102,123)
        gx=-.029+.047*E(83,90)-.017*E(113,123)
        gz=.008+.026*E(83,94)
        blink=P(80,2.20)
        scale=1.048+.14*E(80,94)+.042*f
        think=.12+.89*E(100,124)
        jaw=.72*U(84,92,106,120)
        flap=-4+15*P(82,5)+8*P(111,6)
        brow=.7*E(85,95)-1.7*E(103,123)
        spark=.55+.45*f
    elif n<400:
        f=E(305,325)
        s=1.97+.16*E(305,339)
        z=.058-.16*E(320,345)
        x=-.13+.072*E(305,339)
        night=.82+.12*f
        jaw=.24+.99*U(305,318,327,342)
        blink=.28+.72*U(305,316,333,344)
        think=U(305,320,332,348)
        lift=.37*U(307,321,330,346)
        pitch=2-13*f+4*E(326,341)
        yaw=-12+12*f
        tilt=7-18*f+4*E(326,343)
        roll=-5
        snooze=.64+.11*f
        soft=.56
        kick=.44*P(319,10)
        flap=9*P(317,7)+4*P(333,5)
    elif n<830:
        # Squint and blink, lift into a hero pose, punctuate each syllable, swipe out.
        pop=E(607,628)
        cross=E(666,701)
        s=1.84+.14*pop+.077*P(628,5)+.069*P(644,5)+.106*P(659,4)-.43*cross
        x=-.123-.113*pop+4.34*cross
        z=-.18+.43*pop+.187*P(624,8)+.082*P(644,5)+.117*P(660,4)-.425*cross
        roll=-6+9*pop+34*cross
        tilt=7-12*pop-4*P(632,5)+5*P(641,5)+11*E(647,659)
        pitch=9-18*pop+3*P(637,6)+4*E(647,656)
        yaw=18-23*pop+7*E(651,664)+25*cross
        wave=E(620,639)+.13*P(638,4)-.09*P(645,4)+.092*P(659,4)
        waveRot=-8+11*P(641,3)-20*P(659,4)+22*cross
        gaze=.95
        gx=.041-.043*E(611,620)
        gz=.065*E(603,617)-.059*E(626,637)
        soft=.58*(1-pop)+.19*P(644,3)
        blink=P(611,2.5)
        jaw=.68*P(626,4)+.84*P(641,4)+1.04*P(656,5)
        brow=.86-1.86*pop
        scale=.99+.169*pop
        flap=8-15*P(627,6)+8*P(641,4)-11*P(657,4)
        burst=E(602,625)
        kick=-.55*P(617,7)+.72*P(629,6)+.57*P(657,6)
        spark=.9*pop
    elif n<1100:
        f=E(952,1055)
        x=-.111+.125*f
        z=.082-.142*P(993,10)+.109*E(998,1025)
        s=1.83+.569*f+.134*P(1020,8)
        pitch=7+5*P(991,10)-10*E(996,1023)
        yaw=-11+14*E(993,1026)
        tilt=-6+9*E(952,998)+5*E(1012,1032)
        snooze=.68+.16*f
        soft=.55+.18*P(987,10)-.35*P(1019,11)
        gz=-.012+.057*E(998,1011)-.034*E(1022,1036)
        gx=-.024+.025*E(1001,1016)
        blink=U(974,986,996,1010)+P(1043,4)
        jaw=U(971,986,994,1005)*.86
        think=.63*U(974,988,996,1012)
        night=.814+.138*f
        brow=.74+.23*P(990,9)-1.7*E(1000,1025)
        flap=3+11*P(999,8)-23*P(1020,8)
        kick=.21*sin(t*7.)
    elif n<1240:
        f=E(1169,1194)
        s=2.071+.052*P(1194,12)-.148*E(1195,1224)
        x=.023-.286*f
        z=-.014+.287*f+.18*P(1198,9)
        pitch=3-12*f
        yaw=2+6*f
        tilt=5-15*f+4*P(1212,5)
        roll=-3*P(1201,10)
        wink=U(1180,1192,1209,1221)
        wave=E(1176,1196)-.12*P(1211,5)
        waveRot=-17+29*sin(2*pi*(n-1194)/19.)
        scale=1.09+.128*f
        jaw=.87*U(1177,1189,1206,1216)
        blink=.94*P(1173,3)
        relief=.85*E(1170,1184)
        flap=8-11*P(1196,8)+8*P(1211,5)
        spark=f
        kick=.41*P(1196,6)
    elif n<1400:
        # Locked-off match cuts. No camera or root movement across the four stages.
        i=sum(n>=k for k in (1275,1292,1309))
        v=(n-(1258+17*i))/17.
        s=1.892
        x=-.025
        z=.133
        yaw=2
        pitch=-2
        tilt=3
        snooze=[0,.21,.58,.86][i]
        soft=[0,.21,.56,.91][i]
        scale=[1.14,1.02,1.,1.][i]
        gz=[.018,0,-.01,0][i]
        jaw=[0,.52,.94,0][i]*sin(v*pi)
        blink=[0,.12,.42,1.][i]
        night=[.0,.318,.702,1][i]
        relief=.55 if i==0 else 0
        spark=.74 if i==0 else .12
        brow=[0,.67,.45,0][i]
        t=8.68+.1*(n-1258)/60
    else:
        f=E(1599,1630)
        s=1.524+.212*f-.033*E(1634,1682)
        z=-.869+.322*f+.05*sin(4*t)
        x=-.088+.034*f
        tilt=1+8*E(1598,1646)+1.57*cos(4*t)
        yaw=-5+6*E(1598,1648)
        blink=1.
        soft=.68
        snooze=.794+.05*E(1598,1643)
        pitch=-3+5*E(1598,1631)+1.1*cos(t*5.)
        night=1.
        last=1.
        jaw=.58*P(1607,9)
        flap=7*P(1621,12)
    obj('Loopi',x,0,z,0,roll,0,s)
    obj('Head',0,0,.003-.038*snooze,pitch,tilt,yaw)
    obj('Hood')
    obj('Sprout',0,-.27,.658,-4,9*sin(t*5.1)+flap*.71,4*sin(t*3.))
    obj('Wishing star',0,-.704,-.805+.022*sin(5*t),1,-5+2.6*sin(t*4),0,.99)
    for k in (-1,1):
        tag=str(k)
        ear=13+4*k+53*snooze+4.7*sin(t*5.8+k)+flap*(1-.24*k)
        obj('Ear'+tag,.428*k,.003,.48,5,k*ear,k*9)
        obj('Foot'+tag,.657*k,-.532,-.978+.098*k*kick,-14+5*sin(3.6*t+k),-k*(23+3*sin(t*3))+kick*17,k*8)
        up=wave if k==1 else 0.
        hand=think if k==1 else lift
        obj('Paw'+tag,k*(.463+.338*up-.295*hand),-.866-.133*up-.164*hand,-.721+.659*up+.427*hand+.02*sin(5*t),6,-k*7+up*waveRot,0,1+.203*up)
        shut=max(blink,wink if k==1 else 0)
        ex=.389*k*gaze+gx
        ez=-.046+gz
        a=max(.001,1-shut**6)
        obj('Eye'+tag,ex,yt(ex,ez)-.027,ez,0,0,k*16,(a*scale,a*scale,max(.001,(1-shut)*scale*(1-.37*soft))))
        b=max(.0001,shut**3)
        obj('Lid'+tag,k*.393,-.758,-.048,-3,0,k*16,(b,b,-1.53*b if k==1 and wink>.53 else b))
        by=.272+.028*brow*k-.037*soft+.008*sin(4.5*t+k)
        bx=k*.404
        h=max(.001,.65*abs(brow)*(1-.5*blink)*ease(.24,.47,abs(brow)))
        obj('Brow'+tag,bx,yt(bx,by)-.018,by,-17,brow*15*k,k*18,(h,h,-h))
        obj('Pads'+tag,0,0,0,s=max(.001,ease(.3,.7,up)))
    smile=1-ease(.22,.34,jaw)
    obj('Smile',0,-.797*(1-smile),-.006-.1*(1-smile),s=max(.001,smile))
    obj('Yawn',0,-.796,-.145,s=(max(.001,jaw*1.21),max(.001,jaw),max(.001,jaw*.98)))
    return m,dict(night=night,burst=burst,finale=last,relief=relief,spark=spark,soft=soft,pan=(x*.038,(s-2)*.053),t=n/60.)

def mat(p,r,s):
    xx,yy,zz=s
    x,y,z=map(cos,r);u,v,w=map(sin,r)
    return np.array([[z*y*xx,(z*v*u-w*x)*yy,(z*v*x+w*u)*zz,p[0]],
            [w*y*xx,(w*v*u+z*x)*yy,(w*v*x-z*u)*zz,p[1]],[-v*xx,y*u*yy,y*x*zz,p[2]],[0,0,0,1]],np.float32)
def init(width=1080):
    global ctx,sky,scene,names,parents,pw,ph,meshes,bg,target,resolve
    ctx=gl.create_standalone_context(require=330)
    pw=width;ph=pw*16//9
    source=(BUN/'render.py').read_text()
    vtx=source.split('VTX="""')[1].split('"""')[0]
    quad=source.split('quad="""')[1].split('"""')[0]
    sh=(BUN/'light.frag').read_text().replace('uniform float t;','uniform float t, night,burst,relief,spark,soft;')
    sh=sh.replace(' float b=rough', '''
    vec3 rim=vec3(1.08,.42,.25)*pow(f,1.76)*wash(N,vec3(.44,.36,.6));
    vec3 rim2=vec3(.36,.51,1.1)*pow(f,1.82)*wash(N,vec3(-.54,.54,.41));
    vec3 blue=diffuse*vec3(.56,.51,.809)+o*(rim+rim2)*.88;
    blue+=vec3(.84,.32,.03)*pow(max(-N.z,0.),3.)*o*.74*exp(-dot(wp.xy,wp.xy)*.4);
    diffuse=mix(diffuse*vec3(1.,.968,1.)+o*(rim+rim2)*.42,blue,night);
    diffuse*=vec3(1.+.08*burst,1.-.03*burst,1.-.07*burst+.04*relief);
    if(id==5)diffuse+=vec3(.65,.235,.029)*night;
    float b=rough''')
    sh=sh.replace(' if(id==3)lit*=.56;', '''if(id==3){
        lit*=.46;
        float d=dot(local.xz,local.xz);
        lit+=vec3(.091,.033,.102)*smoothstep(.07,.16,-local.z)*(1.-soft);
        vec2 sp=(local.xz-vec2(.035,-.053))*vec2(1.,.79);
        float h=1.-smoothstep(.063,.093,sqrt(abs(sp.x))+sqrt(abs(sp.y)));
        lit+=vec3(1.,.89,.54)*h*spark;
    }''')
    sky=ctx.program(vertex_shader=quad,fragment_shader=(SRC/'sky.frag').read_text())
    scene=ctx.program(vertex_shader=vtx,fragment_shader=sh)
    bg=ctx.vertex_array(sky,[(ctx.buffer(np.array([-1,-1,3,-1,-1,3],'f4')),'2f','pos')])
    data=np.load(BUN/'stage.npz')
    names=list(data['names'][:17]);parents=list(data['parents'][:17])
    v=data['verts'].astype('f4')
    idx=data['indices'].reshape(-1,3)
    gr=v[idx[:,0],-1]
    indices=[idx[gr<17]]
    geo=[v]
    for k in (-1,1):
        for nm,orig,parent in [('Brow','Lid','Head'),('Pads','Foot','Paw'+str(k))]:
            sel=idx[gr==names.index(orig+str(k))]
            if nm=='Pads':sel=sel[v[sel[:,0],9]<.9]
            a=v[sel].copy().reshape(-1,v.shape[1])
            if nm=='Pads':
                a[:,0]*=1.01;a[:,2]*=.811;a[:,1]=a[:,1]*.812-.008
            a[:,-1]=len(names)
            off=sum(len(u) for u in geo)
            geo.append(a)
            indices.append(np.arange(off,off+len(a)).reshape(-1,3))
            names.append(nm+str(k));parents.append(names.index(parent))
    buf=ctx.buffer(np.vstack(geo).astype('f4').tobytes())
    ix=ctx.buffer(np.vstack(indices).astype('u4').tobytes())
    meshes=ctx.vertex_array(scene,[(buf,'3f 3f 2f 3f 4f','vertex','normal','tex','albedo','properties')],ix)
    scene['eye'].value=(0.,-11.6,0.)
    size=(pw,ph)
    target=ctx.framebuffer(ctx.renderbuffer(size,components=4,samples=4),ctx.depth_renderbuffer(size,samples=4))
    resolve=ctx.simple_framebuffer(size,components=4)
    print(ctx.info['GL_RENDERER'],pw,ph,flush=True)
def update(n):
    rig=np.zeros((32,4,4),dtype='f4')
    params,lights=pose(n)
    for i,(name,parent) in enumerate(zip(names,parents)):
        mm=mat(*params[name])
        rig[i]=mm if parent<0 else rig[parent]@mm
    scene['rig'].write(rig.transpose(0,2,1).tobytes())
    oc=[]
    for name,r,p in [('Head',.73,(0,0,0,1)),('Hood',.56,(0,.1,-.65,1)),('Wishing star',.34,(0,0,0,1)),
                 ('Foot-1',.22,(0,0,0,1)),('Foot1',.22,(0,0,0,1)),
                 ('Paw-1',.18,(0,0,0,1)),('Paw1',.18,(0,0,0,1)),
                 ('Ear-1',.2,(0,0,.26,1)),('Ear1',.2,(0,0,.26,1)),('Sprout',.1,(0,0,.18,1))]:
        m=rig[names.index(name)]
        oc.append([*(m@p)[:3],r*params['Loopi'][2][0]])
    scene['occ'].write(np.asarray(oc,'f4').tobytes())
    for p in (scene,sky):
        for key,val in lights.items():
            if key in p:p[key].value=val
def zeds(img,n):
    hh,ww=img.shape[:2]
    for j in range(3):
        p=((n-1599)/84+.333*j)%1.
        x=(.747+.135*p+.03*sin(p*pi*2))*ww
        y=(.477-.178*p)*hh
        r=(.011+.011*p)*ww
        a=sin(p*pi)**.55
        pts=np.array([[-.72,-.83],[.72,-.83],[-.72,.83],[.72,.83]])
        th=.15*cos(p*2*pi)
        pts=pts@np.array([[cos(th),sin(th)],[-sin(th),cos(th)]])
        b=max(0,int(x-2*r));c=max(0,int(y-2*r))
        rect=img[c:int(y+2*r),b:int(x+2*r)]
        add=rect.copy()
        q=(np.array([x-b,y-c])+r*pts).astype('int32')
        cv2.polylines(add,[q],False,(140,220,255),max(2,round(.55*r)),cv2.LINE_AA)
        cv2.addWeighted(rect,1.-a,add,a,0,dst=rect)
def render(n):
    update(n)
    target.use();target.clear()
    ctx.disable(gl.DEPTH_TEST)
    bg.render()
    ctx.enable(gl.DEPTH_TEST)
    meshes.render()
    ctx.copy_framebuffer(resolve,target)
    img=np.frombuffer(resolve.read(components=3,alignment=1),'u1').reshape(ph,pw,3)[::-1,:,::-1].copy()
    if n>=1599:zeds(img,n)
    return img
def run():
    args=sys.argv[1:]
    proof=args[0]=='proof'
    if proof:args=args[1:]
    init(324 if proof else 1080)
    if not args or args[0]=='all':ns=[n for a,b in RANGES for n in range(a,b+1)]
    else:
        ns=[]
        for arg in args:
            a,*b=map(int,arg.split('-'))
            ns+=list(range(a,b[0]+1)) if b else [a]
    start=time.monotonic();shots=[]
    for i,n in enumerate(ns):
        img=render(n)
        if proof:
            cv2.putText(img,str(n),(10,32),cv2.FONT_HERSHEY_SIMPLEX,.82,(9,9,9),3,cv2.LINE_AA)
            cv2.putText(img,str(n),(10,32),cv2.FONT_HERSHEY_SIMPLEX,.82,(252,252,248),1,cv2.LINE_AA)
            shots.append(cv2.resize(img,(207,368),interpolation=cv2.INTER_AREA))
        else:
            ok=cv2.imwrite(str(OUT/f'{n}.jpg'),img,[cv2.IMWRITE_JPEG_QUALITY,97,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
            if not ok:raise RuntimeError(n)
        if i%60==0:print(i,n,time.monotonic()-start,flush=True)
    if proof:
        while len(shots)%6:shots.append(np.zeros_like(shots[0]))
        cv2.imwrite(str(SRC/'board.jpg'),np.vstack([np.hstack(shots[i:i+6]) for i in range(0,len(shots),6)]),[cv2.IMWRITE_JPEG_QUALITY,95])
    print(len(ns),'frames ready',round(time.monotonic()-start,3),flush=True)
if __name__=='__main__':run()
