"""Loopi • Night Shift. Blender model and animation master."""
import bpy, math, sys, os
from math import sin,cos,pi,sqrt,copysign
from pathlib import Path
import numpy as np
from mathutils import Vector,Matrix
folder=Path(__file__).resolve().parent
os.chdir(folder)
sys.path.insert(0,str(folder))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
mats={}
def material(name,col,rough=.44,metal=0):
    m=bpy.data.materials.new(name)
    c=tuple((int(col[2*i:2*i+2],16)/255)**2.2 for i in range(3))
    m.diffuse_color=(*c,1)
    m.roughness=rough
    m.metallic=metal
    mats[name]=m
    return m
material('Vanilla','fff6ed',.48)
material('Mochi','fff7f0',.48)
material('Guava','ff90a9')
material('Strawberry','ee5176',.32)
material('Cream','fffefb',.37)
material('Pupil','2b1638',.17)
material('Ink','3a203f',.4)
material('Sprout','9fe36a',.45)
material('Lime','c8f365')
material('Stem','75b946')
material('Grape','ad86fa',.4)
material('Feet','ffc3c7')
material('Twinkle','ffce57',.44)
material('Tangerine','f28549')
material('Honey','ffbf53',.26,.35)
material('Rose','ff649e',.26,.13)
material('Pearl','ffe7fc',.18,.18)
material('Halo','b299f9',.2,.36)
material('LensLight','fffffd',.18)
groups={}
def group(n,parent=None):
    o=bpy.data.objects.new(n,None)
    scene.collection.objects.link(o)
    if parent:o.parent=groups[parent]
    o.empty_display_size=.06
    groups[n]=o
    return n
def make(name,geo,faces,mat,grp):
    m=bpy.data.meshes.new(name)
    m.from_pydata(geo,[],faces)
    m.update()
    ob=bpy.data.objects.new(name,m)
    scene.collection.objects.link(ob)
    ob.data.materials.append(mats[mat])
    ob.parent=groups[grp]
    m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),bool))
    return ob
def param(n,c,fn,mat,grp,u=40,v=22,rev=False):
    vs=[];fs=[]
    for i in range(v+1):
        for j in range(u):
            x,y,z=fn(2*pi*j/u,i/v)
            vs.append((x+c[0],y+c[1],z+c[2]))
            if i<v:
                a=i*u+j;b=i*u+(j+1)%u
                face=(a,b,b+u,a+u)
                fs.append(face[::-1] if rev else face)
    return make(n,vs,fs,mat,grp)
def ball(n,c,size,mat,grp,rot=0,r=36,expo=1):
    co,si=cos(rot),sin(rot)
    def f(a,b):
        h=(b-.5)*(pi-.0001)
        z=copysign(abs(sin(h))**expo,h)*size[2]
        x=cos(a)*cos(h)**expo*size[0];y=sin(a)*cos(h)**expo*size[1]
        return x*co-z*si,y,z*co+x*si
    return param(n,c,f,mat,grp,r,r//2)
def stroke(n,pts,w,mat,grp):
    pts=[Vector(p) for p in pts]
    vs=[];fs=[]
    for j,p in enumerate(pts):
        tangent=(pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)]).normalized()
        a=Vector((0.,-1.,0.));b=tangent.cross(a).normalized();a=b.cross(tangent).normalized()
        for i in range(12):
            v=2*pi*i/12
            vs.append(tuple(p+w*(a*cos(v)+b*sin(v))))
            if j<len(pts)-1:
                k=j*12+i;l=j*12+(i+1)%12
                fs.append((k,l,l+12,k+12))
    make(n,vs,fs,mat,grp)
    for p in [pts[0],pts[-1]]:ball(n+' tip',p,(w,)*3,mat,grp,r=16)
def marshmallow(n,c,r,mat,grp,points=5,depth=.44,taper=.16):
    def f(a,b):
        h=(b-.5)*(pi-.0001)
        radius=r*cos(h)*(1+taper*cos(points*(a-pi/2))*cos(h)**1.6)
        return radius*cos(a),r*depth*sin(h),radius*sin(a)
    return param(n,c,f,mat,grp,88,36,True)

bun=group('Loopi')
hood=group('Hood',bun)
head=group('Head',bun)
def face(a,b):
    h=(b-.5)*(pi-.0001)
    z=copysign(abs(sin(h))**.89,h)
    bulge=cos(h)**.89*(1-.128*z)
    return cos(a)*bulge,sin(a)*bulge*.782,z*.734
param('Sugar bun',(0,0,0),face,'Mochi',head,104,68)
def faceY(x,z):
    h=math.asin(copysign(abs(z/.734)**(1/.89),z))
    r=cos(h)**.89*(1-.128*z/.734)
    return -.782*sqrt(max(0,r*r-x*x))
for k in (-1,1):
    ear=group('Ear'+str(k),head)
    ball('Velvet ear',(0,.01,.403),(.217,.164,.521),'Vanilla',ear,r=52,expo=.94)
    ball('Peach inner',(0,-.111,.426),(.128,.062,.36),'Guava',ear,r=44)
    foot=group('Foot'+str(k),bun)
    ball('Foot',(0,0,0),(.231,.217,.277),'Vanilla',foot,r=40)
    for i in (-1,0,1):
        ball('Bean',(i*.082,-.184+.011*abs(i),.109-.033*abs(i)),(.036,.032,.043),'Guava',foot,r=24)
    for i in (-1,1):
        ball('Heart pad',(.033*i,-.205,-.047),(.064,.029,.085),'Guava',foot,rot=-.62*i,r=28)
    arm=group('Paw'+str(k),bun)
    ball('Paw',(0,0,0),(.214,.176,.156),'Vanilla',arm,rot=.36*k,r=40)
    eye=group('Eye'+str(k),head)
    ball('Glass eye',(0,0,0),(.14,.093,.166),'Pupil',eye,r=52)
    ball('Sparkle',(-.047,-.085,.065),(.043,.022,.04),'LensLight',eye,r=24)
    ball('Sparkle',(.045,-.087,-.026),(.018,.011,.017),'LensLight',eye,r=20)
    lid=group('Lid'+str(k),head)
    stroke('Sleepy',[(x,.012*x*x,-.021+2.07*x*x) for x in np.linspace(-.107,.107,18)],.023,'Ink',lid)
    for j in (-1,0,1):
        x=.656*k+j*.047
        stroke('Blush stitch',[(x+v,faceY(x+v,-.18+v*1.56)-.004,-.18+v*1.56) for v in (-.012,0,.012)],.0105,'Guava',head)
    ball('Cheek highlight',(.687*k,faceY(.687*k,-.126)-.006,-.126),(.024,.014,.015),'LensLight',head,r=16)
ball('Nose',(0,-.793,-.037),(.049,.032,.032),'Strawberry',head,r=30)
smile=group('Smile',head)
for k in [-1,1]:
    stroke('Kitten smile',[(k*u*.095,-.797,-.091-.04*sin(u*pi)) for u in np.linspace(0,1,16)],.0148,'Ink',smile)
yawn=group('Yawn',head)
ball('Yawn',(0,0,0),(.058,.023,.069),'Ink',yawn,r=24)
ball('Tongue',(0,-.021,-.031),(.04,.008,.025),'Guava',yawn,r=20)
leaf=group('Sprout',head)
stroke('Stem',[(0,0,.0),(.0,0,.12),(.018,0,.21)],.028,'Stem',leaf)
for k in [-1,1]:
    ball('Leaf',(.145*k,0,.23),(.194,.067,.101),'Lime' if k>0 else 'Sprout',leaf,.58*k,r=44)
    stroke('Vein',[(.052*k,-.047,.17),(.15*k,-.068,.23),(.218*k,-.063,.269)],.009,'Lime' if k<0 else 'Sprout',leaf)
ball('Sweater',(0,.05,-.656),(.694,.54,.535),'Grape',hood,r=48)
ball('Tail',(.721,.124,-.804),(.203,.17,.202),'Vanilla',hood)
pillow=group('Wishing star',bun)
marshmallow('Plush star',(0,0,0),.465,'Twinkle',pillow,5,.55,.188)
for k in (-1,1):
    stroke('Star eyes',[(.155*k+z,-.241+k*z*.18,-.042+4*z*z) for z in np.linspace(-.039,.039,10)],.014,'Ink',pillow)
    ball('Star blush',(.213*k,-.216,-.086),(.052,.013,.024),'Tangerine',pillow,r=24)
stroke('Star smile',[(z,-.249,-.086+5*z*z) for z in np.linspace(-.047,.047,12)],.011,'Ink',pillow)
for j in range(9):
    m=group('Spark'+str(j))
    if j%3==2:ball('Pearl',(0,0,0),(1.,1.,1.),'Pearl',m,r=32)
    else:marshmallow('Pop',(0,0,0),.82,'Honey' if j%3==0 else 'Rose',m,4 if j%2==0 else 5,.51,.205)
for j in range(2):
    ring=group('Ring'+str(j))
    def band(a,b):
        v=2*pi*b;r=1+.018*cos(v)
        return r*cos(a),.018*sin(v),r*sin(a)
    param('Orbit',(0,0,0),band,'Halo' if j==0 else 'Honey',ring,160,20,True)


import phone,motion,json
groups['Phone']=phone.make_phone()
names=list(groups.keys())
parents=[names.index(o.parent.name) if o.parent else -1 for o in groups.values()]
assert len(groups)<64
arrays=[]
for o in scene.objects:
    if o.type!='MESH':continue
    m=o.data
    m.calc_loop_triangles()
    def fetch(data,field,d=3,dtype=np.float32):
        v=np.empty(len(data)*d,dtype)
        data.foreach_get(field,v)
        return v.reshape((-1,d))
    li=fetch(m.loop_triangles,'loops',3,np.int32).flatten()
    vi=fetch(m.loops,'vertex_index',1,np.int32).flatten()[li]
    pos=fetch(m.vertices,'co')[vi]
    norm=fetch(m.corner_normals,'vector')[li]
    uv=fetch(m.uv_layers.active.data,'uv',2)[li] if m.uv_layers.active else np.zeros((len(li),2),np.float32)
    mat=o.data.materials[0]
    flag={'SCREEN':1,'Mochi':2,'Pupil':3,'LensLight':4,'Twinkle':5,'Halo':6}.get(mat.name,7 if mat.name.startswith('Phone') else 0)
    a=np.array([*mat.diffuse_color[:3],mat.roughness,mat.metallic,flag,names.index(o.parent.name)],np.float32)
    arrays.append(np.column_stack([pos,norm,uv,np.broadcast_to(a,(len(li),7))]))
mesh=np.vstack(arrays)
verts,inds=np.unique(mesh,axis=0,return_inverse=True)
print('Model',len(mesh)//3,'triangles',len(verts),'vertices',names,flush=True)
np.savez('stage.npz',verts=verts,indices=inds.astype('u4'),parents=parents,names=names)
if '--quick' in sys.argv:sys.exit(0)
# Keep a keyframed native master for retiming, relighting and new poses.
scene.render.fps=60;scene.frame_start=1;scene.frame_end=1080
scene.render.resolution_x=1080;scene.render.resolution_y=1920;scene.render.resolution_percentage=100
for f in list(range(0,1080,2))+[1079]:
    for n,(p,r,s) in motion.pose(f/60).items():
        if n=='Hood':continue
        o=groups[n]
        o.location=p;o.rotation_euler=r;o.scale=s
        for channel in ('location','rotation_euler','scale'):
            o.keyframe_insert(data_path=channel,frame=f+1)
cam=bpy.data.cameras.new('Portrait lens')
cam.sensor_fit='HORIZONTAL';cam.lens=36*motion.D/motion.W
scene.camera=bpy.data.objects.new('Portrait lens',cam)
scene.collection.objects.link(scene.camera)
scene.camera.location=(0,-motion.D,0)
scene.camera.rotation_euler=(pi/2,0,0)
for label,pos,size,power,tint in [('Main',(-4,-6,7),6,790,(1,.89,.77)),('Bounce',(5,-4,2),5,470,(.71,.78,1)),('Edge',(2,4,4),5,1250,(1,.62,.94))]:
    l=bpy.data.lights.new(label,'AREA')
    l.energy=power;l.size=size;l.color=tint
    o=bpy.data.objects.new(label,l)
    scene.collection.objects.link(o);o.location=pos
    o.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
scene.world=bpy.data.worlds.new('Lilac')
scene.world.color=(.49,.36,.81)
screen=bpy.data.materials['SCREEN']
screen.use_nodes=True
n=screen.node_tree.nodes.new('ShaderNodeTexImage')
n.image=bpy.data.images.load(str(folder/'home.png'));n.image.pack()
bs=screen.node_tree.nodes.get('Principled BSDF')
screen.node_tree.links.new(n.outputs['Color'],bs.inputs['Base Color'])
screen.node_tree.links.new(n.outputs['Color'],bs.inputs['Emission Color'])
bs.inputs['Emission Strength'].default_value=.55
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        a.spaces.active.region_3d.view_perspective='CAMERA'
        a.spaces.active.overlay.show_overlays=False
        a.spaces.active.shading.color_type='MATERIAL'
        a.spaces.active.shading.show_cavity=True
scene.frame_set(86)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Loopi-Studio.blend'),compress=True)
