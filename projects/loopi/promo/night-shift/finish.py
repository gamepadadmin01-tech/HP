# OpenGL title animation. Matte scrolls in independently per word.
import numpy as np
import cv2, json
from math import sin,cos,exp,pi
from motion import ease
from pathlib import Path
import moderngl as gl
def make_titles(ctx,rect):
    plate=ctx.program(vertex_shader="""#version 330
    in vec2 pos;
    uniform vec4 placement;
    out vec2 uv;
    void main(){
      uv=.5*pos+.5;
      gl_Position=vec4(placement.xy+pos*placement.zw,0.,1.);
    }""",fragment_shader="""#version 330
    uniform sampler2D words;
    in vec2 uv;
    out vec4 color;
    uniform float opacity;
    void main(){
      vec2 p=vec2(uv.x,1.-uv.y);
      if(p.x<0. || p.x>1. || p.y<0. || p.y>1.) discard;
      color=texture(words,p);
      color.a*=opacity;
    }""")
    vao=ctx.vertex_array(plate,[(rect,'2f','pos')])
    labels=json.loads(Path('type/data.json').read_text())
    pieces={}
    for key in labels:
        for img,x,w in labels[key]:
            mat=cv2.imread('type/'+img+'.png',-1)
            a,b,c,h=cv2.boundingRect(mat[:,:,3].copy())
            a=max(a-4,0);b=max(b-4,0);c=min(mat.shape[1]-a,c+8);h=min(mat.shape[0]-b,h+8)
            crop=mat[b:b+h,a:a+c]
            crop=cv2.cvtColor(crop,cv2.COLOR_BGRA2RGBA)
            edge=crop[:,:,3]==0
            crop[edge,:3]=np.median(crop[~edge,:3],axis=0)
            tex=ctx.texture((c,h),4,crop.tobytes())
            tex.build_mipmaps();tex.repeat_x=False;tex.repeat_y=False
            pieces[img]=(tex,(a+c/2)/1.5-600,(b+h/2)/1.5-200,c/1.5,h/1.5)
    def draw(t):
        ctx.enable(gl.BLEND)
        ctx.blend_func=gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA
        def caption(key,t0,t1,y,s=1.,speed=.52):
            if t<t0 or t>t1:return
            for j,(word,_,_) in enumerate(labels[key]):
                delay=t-t0-j*.055
                reveal=ease(0,speed,delay)
                if delay<=0:continue
                hide=ease(t1-.345,t1,t)
                tex,x,dy,w,h=pieces[word]
                scale=s*(.831+.169*reveal+.026*exp(-((delay-speed*.92)/.15)**2))*(1+.016*(t-t0))
                cy=y+dy*scale+91*(1-reveal)-81*hide
                cx=x*s*(.97+.03*reveal)
                tex.use(0)
                plate['placement'].value=(cx/540,1-cy/960,w*scale/1080,h*scale/1920)
                plate['opacity'].value=ease(0,.27,delay)*(1-hide)
                vao.render()
        caption('one',.529,2.38,304,.871)
        caption('set',2.42,4.94,311,1.)
        caption('count',4.98,8.19,309,1.)
        caption('awake',8.25,11.05,335,.989)
        caption('said',11.02,12.46,310,1.01,.322)
        caption('rest',12.29,14.97,319,.99)
        def popup(name,y,scale,alpha):
            tex,_,_,w,h=pieces[name]
            tex.use(0)
            plate['placement'].value=(0,1-y/960,w*scale/1440,h*scale/2560)
            plate['opacity'].value=alpha
            vao.render()
        if 8.67<t<11.43:
            ts=[8.35,8.9,9.35,9.75,10.12,10.45,10.75,11.05]
            # Match the counter when the incoming panel crosses 70 percent.
            ts=[b-.38982*min(.335,(b-a)*.81) for a,b in zip([7.7]+ts,ts)]
            k=max(i for i,b in enumerate(ts) if t>=b)
            u=t-ts[k]
            a=ease(8.67,9.07,t)*(1-ease(11.13,11.4,t))
            popup('num'+str(5+k),530-33*(1-a),(.94+.10*exp(-((u-.045)/.067)**2))*(.79+.21*a),a)
        if 12.86<t<14.95:
            a=ease(12.86,13.25,t)
            fade=1-ease(14.54,14.91,t)
            size=.18+.82*a+.041*exp(-((t-13.247)/.084)**2)
            popup('notice',568+96*(1-a)+26*(1-fade),size*(.72+.28*fade),min(fade,ease(12.86,13.08,t)))
        caption('logo',14.99,18.64,351,1.04,.58)
        caption('desc',15.29,18.64,1480,1.00)
        if t>15.42:
            tex,_,_,w,h=pieces["z0"]
            tex.use(0)
            for i in range(3):
                a=(t-15.42)-i*.48
                if a<0:continue
                p=(a/1.55)%1.
                x=755+108*p+21*sin(p*6.283)
                y=741-238*p
                k=.41+p*.52
                plate['placement'].value=(x/540-1,1-y/960,k*w/1080,k*h/1920)
                plate['opacity'].value=sin(p*pi)**.66
                vao.render()
        ctx.disable(gl.BLEND)
    return draw
