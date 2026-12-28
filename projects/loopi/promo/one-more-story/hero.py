"""One More Story • original mascot animation pass.
python hero.py proof 0 13 24 ...   -> small labelled frames in hero_src/board.jpg
python hero.py all             -> final loss-minimal 4:4:4 JPEGs in hero/
python hero.py 1140-1289 1992     -> re-render selected frames only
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
RANGES=((0,209),(1140,1289),(1920,2399))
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
    curl=0
    breathe=sin(n*pi/74.)
    if n<300:
        # She waves, catches herself, thinks twice and glances off toward the next Reel.
        up=E(-16,24)
        ask=U(64,112,151,193)
        push=E(162,214)
        x=-.098-.084*up+.207*E(56,118)-.065*E(161,212)+.027*sin(t*2.6)
        s=1.57+.119*up+.102*E(39,134)+.886*push+.028*P(28,11)
        z=-.621+.039*up+.047*sin(t*3.18)+.062*P(28,12)-.083*P(75,11)-.056*P(146,14)-.583*push
        tilt=6-12*up+14*E(57,103)-15*E(113,144)+11*E(146,195)
        pitch=-1-6*up+10*E(50,80)-11*E(80,102)+6*E(119,148)-4*push
        yaw=-8+13*up-18*E(51,87)+26*E(102,135)-14*E(136,168)
        wave=.44+.55*up-.15*P(39,6)-.99*E(45,79)
        waveRot=28*sin((n+5)*pi/15)+6
        kick=.65*P(23,11)-.38*P(44,9)+.42*P(99,16)+.35*P(171,15)
        flap=12*P(15,10)-9*P(37,12)+8*P(64,10)-8*P(93,12)+14*P(137,14)+6*P(167,9)
        roll=3.1*sin(2.8*t)
        think=U(70,94,156,185)
        lift=U(86,120,150,181)
        gx=.011-.068*E(47,60)+.117*E(100,112)-.069*E(136,150)+.028*E(170,190)
        gz=.023+.027*ask-.027*E(154,165)
        blink=max(P(49,3.6),P(147,3.7))
        brow=.72*U(53,75,135,159)
        scale=1.09+.03*up+.054*push+.05*P(103,15)
        jaw=.76*U(9,26,36,50)+.52*U(60,76,89,101)+.65*U(145,165,171,186)
        spark=.82+.16*sin(t*4)
        snooze=.12*ask+.09*P(182,9)+.482*push
        relief=.205*(1-ask)+.083
    elif n<1400:
        # Slowly nod off. On the bonus beat she wakes, the ears spring a few frames later.
        yawn=U(1140,1163,1171,1193)
        nap=U(1170,1200,1217,1230)
        alert=E(1215,1227)
        pop=P(1227,7)
        x=-.095+.123*E(1142,1209)-.13*E(1231,1289)
        s=1.78-.046*nap+.02*yawn+.055*pop+.086*E(1234,1289)
        z=-.631+.033*yawn-.22*nap+.163*pop-.075*P(1237,6)-.049*alert+.026*sin(t*4.)
        yaw=-8+6*nap+7*E(1222,1245)-8*E(1254,1288)
        tilt=-6+11*yawn+17*nap+3*pop-5*P(1235,9)+14*E(1240,1280)
        pitch=2-12*yawn+6*nap-12*pop-6*alert
        soft=.81*(1-alert)
        snooze=.63+.26*nap-.594*alert
        wave=0
        roll=1.34*sin(t*5.)+6*nap-3*pop
        think=.95*U(1142,1167,1177,1200)
        lift=.43*yawn
        blink= .23+.77*E(1145,1164)-E(1215,1224)+P(1256,3)
        scale=1+.27*alert+.079*pop-.13*E(1230,1270)
        kick=.33*yawn-.33*P(1218,7)+.79*pop-.26*P(1237,6)
        jaw=1.37*yawn+.84*U(1218,1227,1247,1263)
        gx=-.032+.023*alert+.046*E(1246,1257)-.058*E(1266,1278)
        gz=.012+.021*alert
        flap=7*yawn+24*P(1220,6)-17*P(1230,6)+16*P(1242,9)-4*P(1258,8)
        brow=.54*(1-E(1152,1170))-.89*U(1218,1230,1250,1275)
        night=.77+.18*nap-.637*alert
        spark=.97*alert
        relief=.11+.42*alert
        burst=.24*P(1228,16)
    else:
        # Long unbroken rhythm from side-eye to dreamland and the end card.
        eye=U(1926,1947,1971,1993)
        smile=U(1988,2003,2019,2039)
        drowse=E(2022,2073)
        nod=E(2069,2093)
        over=P(2091,9)-.52*P(2108,11)+.204*P(2128,13)
        curl=E(2080,2162)
        back=E(2160,2408)
        wave=0
        x=.016-.075*eye+.023*E(1972,2014)-.094*E(2052,2107)-.023*back+.012*breathe
        z=-1.112+.07*smile-.062*drowse-.068*over+.23*back+.026*breathe
        s=1.758+.042*eye+.034*smile+.006*breathe-.122*curl-.276*back
        blink=max(P(1976,4),.99*P(2043,6),E(2056,2082))
        scale=1.03+.094*smile
        wink=U(1982,1999,2019,2034)
        soft=.58+.22*eye-.515*smile+.253*drowse
        yaw=-7-5*eye+14*E(1966,1998)-3*drowse-3*nod
        tilt=-1-5*eye+9*E(1974,2007)-7*P(2045,18)+6*nod+4*over+1.3*breathe
        pitch=-1-4*smile+6*drowse+4*over-5*curl+1.2*breathe
        roll=1+2*eye-5*smile+2*nod
        gx=.03+.086*eye-.042*E(1960,1996)
        gz=-.005+.028*eye+.028*smile
        brow=1.02*eye-.59*smile
        think=.29*P(2051,20)
        snooze=.33+.092*eye-.168*smile+.36*drowse+.172*nod
        flap=5*P(1998,13)+4*P(2058,21)+8*over
        kick=.276*smile-.08*drowse+.143*over
        jaw=.655*smile+.549*P(2050,10)
        spark=.71*smile+.26
        night=.828+.172*drowse
        last=.61+.39*curl
    obj('Loopi',x,0,z,0,roll,0,s)
    obj('Head',0,0,.008-.031*snooze+.008*breathe,pitch,tilt,yaw)
    obj('Hood')
    obj('Sprout',0,-.27,.658,-4,6*sin(t*3.88)+flap*.68+2*breathe,4*sin(t*3.))
    obj('Wishing star',0,-.704,-.821+.018*breathe-.058*curl,1,-4+2.6*sin(t*3.45)+4*curl,0,.986+.009*breathe)
    for k in (-1,1):
        tag=str(k)
        ear=14+4*k+53*snooze+5.2*sin(t*4.6+k)+flap*(1-.24*k)
        obj('Ear'+tag,.428*k,.003,.48,5,k*ear,k*9)
        obj('Foot'+tag,.657*k,-.532,-.978+.098*k*kick-.066*curl,-14+4*sin(2.7*t+k),-k*(23+3*sin(t*3))+kick*17,k*8)
        up=wave if k==1 else 0.
        hand=think if k==1 else lift
        obj('Paw'+tag,k*(.463+.338*up-.235*hand-.082*curl),-.866-.133*up-.172*hand-.138*curl,-.721+.659*up+.419*hand+.016*breathe-.106*curl,6,-k*7+up*waveRot,0,1+.203*up)
        shut=max(blink,wink if k==1 else 0)
        ex=.389*k*gaze+gx
        ez=-.046+gz
        a=max(.001,1-shut**6)
        obj('Eye'+tag,ex,yt(ex,ez)-.027,ez,0,0,k*16,(a*scale,a*scale,max(.001,(1-shut)*scale*(1-.37*soft))))
        b=max(.0001,shut**3)
        obj('Lid'+tag,k*.393,-.758,-.048,-3,0,k*16,(b,b,-1.53*b if k==1 and wink>.53 else b))
        by=.272+.038*brow*k-.022*soft+.008*sin(4.5*t+k)
        bx=k*.404
        h=max(.001,.71*abs(brow)*(1-.55*blink)*ease(.24,.47,abs(brow)))
        obj('Brow'+tag,bx,yt(bx,by)-.018,by,-17,brow*15*k,k*18,(h,h,-h))
        obj('Pads'+tag,0,0,0,s=max(.001,ease(.3,.7,up)))
    smile=1-ease(.195,.33,jaw)
    jaw=max(.0001,(1-smile)*.47+.61*max(jaw-.3,0))
    obj('Smile',0,-.797*(1-smile),-.006-.1*(1-smile),s=max(.001,smile))
    obj('Yawn',0,-.798,-.145,s=(max(.001,jaw*1.09),max(.001,jaw),max(.001,jaw*1.01)))
    return m,dict(night=night,burst=burst,finale=last,relief=relief,spark=spark,soft=soft,pan=(x*.038,(s-2)*.053),t=n/60.,curl=curl)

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
    vtx=vtx.replace('uniform vec3 eye;', 'uniform vec3 eye; uniform float curl;')
    vtx=vtx.replace(' local=vertex;', (SRC/'ear.glsl').read_text()+'\n local=vertex;')
    quad=source.split('quad="""')[1].split('"""')[0]
    sh=(BUN/'light.frag').read_text().replace('uniform float t;','uniform float t, night,burst,relief,spark,soft;')
    sh=sh.replace(' float b=rough', '''
    vec3 rim=vec3(1.28,.49,.29)*pow(f,1.76)*wash(N,vec3(.44,.36,.6));
    vec3 rim2=vec3(.36,.51,1.1)*pow(f,1.82)*wash(N,vec3(-.54,.54,.41));
    vec3 blue=diffuse*vec3(.53,.502,.842)+o*(rim+rim2)*.88;
    blue+=vec3(.84,.32,.03)*pow(max(-N.z,0.),3.)*o*.74*exp(-dot(wp.xy,wp.xy)*.4);
    diffuse=mix(diffuse*vec3(1.,.968,1.)+o*(rim+rim2)*.42,blue,night);
    diffuse*=vec3(1.+.08*burst,1.-.03*burst,1.-.07*burst+.04*relief);
    if(id==5)diffuse+=vec3(.70,.27,.047)*night;
    float b=rough''')
    sh=sh.replace(' if(id==3)lit*=.56;', '''if(id==3){
        lit*=.46;
        float d=dot(local.xz,local.xz);
        lit+=vec3(.091,.033,.102)*smoothstep(.07,.16,-local.z)*(1.-soft);
        vec2 sp=(local.xz-vec2(.035,-.053))*vec2(1.,.79);
        float h=1.-smoothstep(.122,.153,sqrt(abs(sp.x))+sqrt(abs(sp.y)));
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
        p=((n-2094)/113+.333*j)%1.
        x=(.747+.135*p+.03*sin(p*pi*2))*ww
        y=(.547-.202*p)*hh
        r=(.011+.011*p)*ww
        a=sin(p*pi)**.55*ease(2094,2141,n)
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
    if n>=2094:zeds(img,n)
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
