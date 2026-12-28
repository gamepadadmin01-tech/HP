from pathlib import Path
import sys,os,time,subprocess,math
HERE=Path(__file__).resolve().parent
os.chdir(HERE)
sys.path.insert(0,'deps')
import numpy as np, cv2, moderngl as gl
from motion import pose,W,D,ease,mix
from math import sin,cos,pi
ctx=gl.create_standalone_context(require=330)
print('Render device',ctx.info['GL_RENDERER'],flush=True)
final=sys.argv[1]=='film'
pw=1080 if final or sys.argv[1]=='hero' else 432
ph=pw*16//9
samples=4
VTX="""#version 330
in vec3 vertex,normal, albedo;
in vec2 tex;
in vec4 properties;
uniform mat4 rig[32];
out vec3 wp,wn,base,local;
out vec2 uv;
out float rough,metal;
flat out int id,part;
uniform vec3 eye;
void main(){
 part=int(properties.w+.5);
 mat4 tr=rig[part];
 wp=(tr*vec4(vertex,1.)).xyz;
 wn=mat3(transpose(inverse(tr)))*normal;
 local=vertex;
 base=albedo;
 rough=properties.x;
 metal=properties.y;
 id=int(properties.z+.5);
 uv=tex;
 float z=wp.y-eye.y;
 gl_Position=vec4(wp.x*4.83333333,wp.z*2.71875,z*1.016-.82,z);
}"""
quad="""#version 330
in vec2 pos;
out vec2 coord;
void main(){coord=(1.+pos)*.5;gl_Position=vec4(pos,0.,1.);}
"""
scene=ctx.program(vertex_shader=VTX,fragment_shader=Path('light.frag').read_text())
sky=ctx.program(vertex_shader=quad,fragment_shader=Path('sky.frag').read_text())
rect=ctx.buffer(np.array([-1,-1,3,-1,-1,3],'f4'))
bg=ctx.vertex_array(sky,[(rect,'2f','pos')])
data=np.load('stage.npz')
names=list(data['names'])
parents=list(data['parents'])
geo=ctx.buffer(data['verts'].astype('f4').tobytes())
def batch(back):
    idx=data['indices'].reshape(-1,3)
    gr=data['verts'][idx[:,0],-1]
    ids=idx[((gr>=17)&(gr<28))==back]
    return ctx.vertex_array(scene,[(geo,'3f 3f 2f 3f 4f','vertex','normal','tex','albedo','properties')],ctx.buffer(ids.tobytes()))
meshes=batch(False);trims=batch(True)
import finish
titles=finish.make_titles(ctx,rect)
defocus=ctx.program(vertex_shader=quad,fragment_shader="""#version 330
in vec2 coord;
uniform sampler2D layer;
out vec4 color;
uniform float t;
void main(){
 vec4 c=vec4(0.);
 for(int i=0;i<9;i++){
    float a=float(i)*2.39996;
    vec2 uv=coord+.00199*sqrt(float(i))*vec2(cos(a),.5625*sin(a));
    c+=textureLod(layer,uv,1.3);
 }
 c/=9.;
 float night=smoothstep(7.74,11.25,t);
 float mask=smoothstep(.74,.882,coord.y);
 vec3 off=mix(vec3(.942,.856,1.),vec3(.202,.135,.451),night);
 c.rgb=mix(c.rgb,off*c.a,.36+.57*mask);
 color=c*.86;
}""")
blur=ctx.vertex_array(defocus,[(rect,'2f','pos')])
small=(pw//2,ph//2)
tmp=ctx.framebuffer(ctx.renderbuffer(small,4,samples=4),ctx.depth_renderbuffer(small,samples=4))
frost=ctx.texture(small,4)
frost.repeat_x=False;frost.repeat_y=False
cold=ctx.framebuffer(frost)
size=(pw,ph)
target=ctx.framebuffer(ctx.renderbuffer(size,components=4,samples=samples),ctx.depth_renderbuffer(size,samples=samples))
resolve=ctx.simple_framebuffer(size,components=4)
scene['screenImage'].value=0
scene['dash'].value=1
scene['eye'].value=(0.,-D,0.)
def tex(im):
    pic=ctx.texture((im.shape[1],im.shape[0]),3,im.tobytes(),alignment=1)
    pic.repeat_x=False;pic.repeat_y=False
    pic.build_mipmaps()
    pic.filter=(gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR)
    return pic
def load(file):return cv2.cvtColor(cv2.imread(str(file)),cv2.COLOR_BGR2RGB)
home,nap=map(lambda img:tex(load(img)),['home.png','nap.png'])
display=tex(load('plates/300.jpg'))
def mat(p,r,s):
    a,b,c=r;xx,yy,zz=s
    x,y,z=map(cos,r);u,v,w=map(sin,r)
    return np.array([[z*y*xx,(z*v*u-w*x)*yy,(z*v*x+w*u)*zz,p[0]],
            [w*y*xx,(w*v*u+z*x)*yy,(w*v*x-z*u)*zz,p[1]],[-v*xx,y*u*yy,y*x*zz,p[2]],[0,0,0,1]],np.float32)
def update(t):
    rig=np.zeros((32,4,4),dtype='f4')
    params=pose(t)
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
    scene['t'].value=t;sky['t'].value=t
def render(t):
    update(t)
    tmp.use();tmp.clear(0,0,0,0);ctx.enable(gl.DEPTH_TEST)
    trims.render()
    ctx.copy_framebuffer(cold,tmp);frost.build_mipmaps()
    target.use();target.clear(0,0,0,1)
    ctx.disable(gl.DEPTH_TEST)
    bg.render()
    frost.use(0)
    ctx.enable(gl.BLEND);ctx.blend_func=gl.ONE,gl.ONE_MINUS_SRC_ALPHA
    defocus['t'].value=t;blur.render();ctx.disable(gl.BLEND)
    home.use(1)
    if t<4.72:home.use(0)
    elif t<12.0:
        if t<11.64:
            pic=load('plates/'+str(max(300,round(60*t)))+'.jpg')
            display.write(pic.tobytes(),alignment=1);display.build_mipmaps()
        display.use(0)
    else:nap.use(0)
    ctx.enable(gl.DEPTH_TEST)
    meshes.render()
    ctx.disable(gl.DEPTH_TEST)
    titles(t)
    ctx.copy_framebuffer(resolve,target)
    return resolve.read(components=3,alignment=1)
def proof():
    for st in sys.argv[2:]:
        t=float(st)
        img=np.frombuffer(render(t),dtype='u1').reshape(ph,pw,3)[::-1,:,::-1]
        cv2.imwrite('shot'+st+'.png',img)
def movie():
    start=time.monotonic()
    cmd=['ffmpeg','-y','-v','warning','-f','rawvideo','-pixel_format','rgb24','-video_size','1080x1920','-framerate','60','-i','pipe:0','-vf','vflip,scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p','-an','-c:v','libx264','-threads','5','-crf','14','-preset','veryfast','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-g','120','-movflags','+faststart','master.mp4']
    cv2.setNumThreads(2)
    with subprocess.Popen(cmd,stdin=-1) as ff:
        for i in range(1080):
            t=i/60
            moving=any(a<t<b for a,b in [(2.07,3.51),(4.61,5.23),(7.15,8.98),(10.97,11.37),(12.28,12.83),(14.66,15.28)])
            if moving:
                frames=[np.frombuffer(render(t+k/60),np.uint8) for k in [-.198,0,.198]]
                rgb=cv2.addWeighted(cv2.addWeighted(frames[0],.5,frames[2],.5,0),.63,frames[1],.37,0).tobytes()
            else:rgb=render(t)
            if i%60==0:print('Frame',i,'elapsed',round(time.monotonic()-start,2),flush=True)
            ff.stdin.write(rgb)
        ff.stdin.close()
        if ff.wait():raise RuntimeError('Could not write movie')
    print('Complete',time.monotonic()-start)
if __name__=='__main__':
    if final:movie()
    else:proof()
