"""Product-film shots of the unbranded Android phone (real size, metres), Cycles + OptiX.
blender -b --factory-startup --python phone_studio.py -- <shot> <out prefix> <WxH> <samples> <frames: 1,20 or 1-60> [fps]
The phone's screen glows under a glossy glass coat; the light is big soft boxes, like a photo studio."""
import bpy, sys, math, os
from mathutils import Vector, Euler
a = sys.argv[sys.argv.index("--") + 1:]; SHOT, OUT, RES, SPP, FR = a[:5]; FPS = int(a[5]) if len(a) > 5 else 60
W, H = map(int, RES.split("x")); V = H > W; SCR = "E:/Anekbit-Studio/assets/screens/"
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.fps = FPS
with bpy.data.libraries.load(r"E:\Anekbit-Studio\assets\blenderkit\phone_android\phone_android.blend") as (s, d): d.objects = ["screen", "glass", "body", "Generic Smartphone Obsidian Black"]
P = [o for o in d.objects if o.type == "EMPTY"][0]
for o in d.objects: sc.collection.objects.link(o)
for o in d.objects:
    if o.type == "MESH":
        m = o.modifiers.new("b", "BEVEL"); m.width = .00012; m.segments = 2; m.limit_method = "ANGLE"
        for p in o.data.polygons: p.use_smooth = True
rig = bpy.data.objects.new("rig", None); sc.collection.objects.link(rig); P.parent = rig; P.location = (0, .0015, -.0055)
scr = [o for o in d.objects if o.name.startswith("screen")][0]; sm = scr.data.materials[0]; nt = sm.node_tree
def screen(name, power=1.0):
    """A fresh screen material: picture as light, under a clear glossy layer."""
    nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new
    t = N("ShaderNodeTexImage"); t.image = bpy.data.images.load(SCR + name + ".png"); t.interpolation = "Cubic"; t.extension = "EXTEND"
    b = N("ShaderNodeBsdfPrincipled"); b.inputs["Base Color"].default_value = (.004, .004, .004, 1); b.inputs["Roughness"].default_value = .06; b.inputs["IOR"].default_value = 1.5
    b.inputs["Emission Strength"].default_value = power; L(t.outputs[0], b.inputs["Emission Color"]); o = N("ShaderNodeOutputMaterial"); L(b.outputs[0], o.inputs[0]); return t, b
def smudge():
    """Very faint uneven gloss on the back glass: real phones are never perfectly clean."""
    m = bpy.data.materials["phone_mat"]; t = m.node_tree; b = [n for n in t.nodes if n.type == "BSDF_PRINCIPLED"][0]; l = b.inputs["Roughness"].links[0]; src = l.from_socket
    n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 9; n.inputs["Detail"].default_value = 8; r = t.nodes.new("ShaderNodeMapRange"); r.inputs[3].default_value = 0; r.inputs[4].default_value = .09
    ad = t.nodes.new("ShaderNodeMath"); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(src, ad.inputs[0]); t.links.new(r.outputs[0], ad.inputs[1]); t.links.new(ad.outputs[0], b.inputs["Roughness"])
smudge()
def plain_back():
    """The model has a made-up maker's mark low on its back: use the plain glass around it instead."""
    t = bpy.data.materials["phone_mat"].node_tree; N = t.nodes.new; b = [n for n in t.nodes if n.type == "BSDF_PRINCIPLED"][0]
    co = N("ShaderNodeTexCoord"); sp = N("ShaderNodeSeparateXYZ"); t.links.new(co.outputs["Object"], sp.inputs[0]); parts = []
    for ax, c0, hw in ((0, 0, .013), (1, LOGO_Y, .013), (2, -.0055, .0035)):
        su = N("ShaderNodeMath"); su.operation = "SUBTRACT"; su.inputs[1].default_value = c0; ab = N("ShaderNodeMath"); ab.operation = "ABSOLUTE"; lt = N("ShaderNodeMath"); lt.operation = "LESS_THAN"; lt.inputs[1].default_value = hw
        t.links.new(sp.outputs[ax], su.inputs[0]); t.links.new(su.outputs[0], ab.inputs[0]); t.links.new(ab.outputs[0], lt.inputs[0]); parts.append(lt)
    m1 = N("ShaderNodeMath"); m1.operation = "MULTIPLY"; m2 = N("ShaderNodeMath"); m2.operation = "MULTIPLY"; t.links.new(parts[0].outputs[0], m1.inputs[0]); t.links.new(parts[1].outputs[0], m1.inputs[1]); t.links.new(m1.outputs[0], m2.inputs[0]); t.links.new(parts[2].outputs[0], m2.inputs[1])
    for name, val in (("Base Color", BACK[0]), ("Metallic", BACK[1]), ("Roughness", BACK[2])):
        l = b.inputs[name].links[0]; mx = N("ShaderNodeMix"); mx.data_type = "RGBA"; q = [i for i in mx.inputs if i.type == "RGBA"]; t.links.new(m2.outputs[0], mx.inputs[0]); t.links.new(l.from_socket, q[0]); q[1].default_value = val if isinstance(val, tuple) else (val, val, val, 1); t.links.new([o for o in mx.outputs if o.type == "RGBA"][0], b.inputs[name])
LOGO_Y = -.0475; BACK = ((.0062, .0042, .0088, 1), 0, .26)
def box(loc, size, power, col=(1, 1, 1), aim=(0, 0, 0)):
    l = bpy.data.lights.new("box", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = size; l.energy = power; l.color = col
    o = bpy.data.objects.new("box", l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); return o
def key(o, path, f, v, ease="BEZIER"):
    setattr(o, path, v); o.keyframe_insert(path, frame=f)
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
tgt = bpy.data.objects.new("tgt", None); sc.collection.objects.link(tgt); c = cam.constraints.new("TRACK_TO"); c.target = tgt; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"
cam_d.lens = 85; cam_d.sensor_width = 36; cam_d.clip_start = .01; cam_d.dof.use_dof = True; cam_d.dof.focus_object = tgt; cam_d.dof.aperture_fstop = 5.6
def surface(col=(.02, .014, .011), rough=.38):
    bpy.ops.mesh.primitive_plane_add(size=6); f = bpy.context.object; m = bpy.data.materials.new("floor"); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); n = m.node_tree.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 30; n.inputs["Detail"].default_value = 10; r = m.node_tree.nodes.new("ShaderNodeMapRange"); r.inputs[3].default_value = rough - .1; r.inputs[4].default_value = rough + .12
    m.node_tree.links.new(n.outputs[0], r.inputs[0]); m.node_tree.links.new(r.outputs[0], b.inputs["Roughness"]); f.data.materials.append(m); return f
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.010, .007, .006, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 1; BASE = 1
R = lambda x, y, z: Euler((math.radians(x), math.radians(y), math.radians(z)))
ORANGE = (1, .30, .08)

PUB = "D:/AKHIL/HP/projects/gamepados/website/frontend/public/"; LOGO = "D:/AKHIL/HP/projects/gamepados/marketing/anekbit-labs-logo/logo-square-1024.png"
def tile(img, loc, size=.09, depth=.016, r=.235):
    """A solid rounded tile with the picture on its face (logo, app icons)."""
    import bmesh
    bm = bmesh.new(); pts = []; h = size / 2; rr = size * r
    for cx, cy, a0 in ((h - rr, h - rr, 0), (-h + rr, h - rr, 90), (-h + rr, -h + rr, 180), (h - rr, -h + rr, 270)):
        for k in range(17): t = math.radians(a0 + 90 * k / 16); pts.append((cx + rr * math.cos(t), cy + rr * math.sin(t)))
    f = bm.faces.new([bm.verts.new((x, y, depth / 2)) for x, y in pts]); e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in e["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, -depth))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); uv = bm.loops.layers.uv.new("uv")
    for fc in bm.faces:
        for l in fc.loops: q = .985; l[uv].uv = ((l.vert.co.x / size) * q + .5, (l.vert.co.y / size) * q + .5)
    me = bpy.data.meshes.new("tile"); bm.to_mesh(me); o = bpy.data.objects.new("tile", me); sc.collection.objects.link(o); o.location = loc
    b = o.modifiers.new("b", "BEVEL"); b.width = .0022; b.segments = 6; b.limit_method = "ANGLE"
    m = bpy.data.materials.new("tile"); m.use_nodes = True; n = m.node_tree; pb = n.nodes["Principled BSDF"]; t = n.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(img); t.extension = "EXTEND"
    n.links.new(t.outputs[0], pb.inputs["Base Color"]); n.links.new(t.outputs[0], pb.inputs["Emission Color"]); pb.inputs["Emission Strength"].default_value = .5; pb.inputs["Roughness"].default_value = .32; pb.inputs["Coat Weight"].default_value = .6; pb.inputs["Coat Roughness"].default_value = .08; me.materials.append(m)
    for p_ in me.polygons: p_.use_smooth = len(p_.vertices) == 4
    return o
def hide_phone():
    for o in d.objects: o.hide_render = True
F = lambda beats: 1 + beats * .4615768 * FPS          # beats -> frame; every shot starts at frame 1
def move(o, path, a, b, beats, start=0): key(o, path, F(start), a); key(o, path, F(start + beats), b)
def linear():
    """Slow camera drifts must not ease in and out inside a cut."""
    cam_d.dof.aperture_fstop = cam_d.dof.aperture_fstop
    for o in (cam, tgt, *[x for x in sc.objects if x.type == "LIGHT"]):
        ad = o.animation_data
        if ad and ad.action:
            for ly in ad.action.layers:
                for st in ly.strips:
                    for cb in st.channelbags:
                        for fcv in cb.fcurves:
                            for kp in fcv.keyframe_points: kp.interpolation = "LINEAR"
dist = 1.0
if SHOT == "lens":            # macro of the cameras, a soft light sweeping over the glass (4 beats)
    screen("camos-home"); rig.rotation_euler = R(0, 180, 0); rig.location = (0, 0, .0062); surface()
    k = box((-.35, .1, .30), (.10, .5), 6, aim=(0, .05, 0)); box((.34, .30, .16), (.3, .4), 1.5, ORANGE); box((0, -.4, .5), (.6, .2), 1.6)
    move(k, "location", (-.42, .12, .26), (.16, .14, .30), 4); cam_d.lens = 90; cam_d.dof.aperture_fstop = 11
    X = -.018 if V else -.004; move(tgt, "location", (X, .050, .012), (X, .046, .012), 4); move(cam, "location", (X - .09, -.13, .17), (X + .01, -.15, .18), 4)
elif SHOT == "pad":           # the controller on the desk (3 beats)
    screen("gamepados-controller-p", 1.15); surface(); rig.location = (0, 0, .0062); rig.rotation_euler = R(0, 0, -90)
    box((-.5, .5, .5), (.7, .25), 6); box((.6, .3, .25), (.2, .7), 5, ORANGE); box((0, -.6, .6), (.8, .3), 1.2)
    cam_d.lens = 46 if V else 62; tgt.location = (0, 0, .006); move(cam, "location", (-.12, -.34, .26), (.03, -.30, .31), 4)
elif SHOT in ("stand", "home", "camset", "secure", "langs"):
    names = {"stand": ["camos-home"], "home": ["gamepados-home"], "camset": ["camos-camera"], "secure": ["camos-security"], "langs": ["gamepados-home", "gamepados-home-hi-IN", "gamepados-home-ja-JP", "gamepados-home-es-419", "gamepados-home-ko-KR", "gamepados-home-de-DE"]}[SHOT]
    T, _ = screen(names[0], 1.15); surface(); rig.location = (0, 0, .0795); rig.rotation_euler = R(88, 0, -16)
    box((-.6, -.15, .35), (.16, .9), 7); box((.5, .35, .3), (.25, .8), 8, ORANGE); box((0, -.7, .7), (.9, .3), 1.6)
    sx = 0 if V else -.072; z0 = .094 if V else .079; cam_d.lens = 58 if V else 56                       # wide: phone on the right, words on the left
    tgt.location = (sx, 0, z0); move(cam, "location", (sx + .07, -.46, .11), (sx - .05, -.43, .10), 6)
    if SHOT == "camset": z = .112; q = 0 if V else -.05; cam_d.lens = 70; move(tgt, "location", (q, 0, z + .012), (q, 0, z - .006), 3); move(cam, "location", (q + .06, -.36, .13), (q - .02, -.33, .115), 3)
    if SHOT == "home": rig.rotation_euler = R(88, 0, -40); key(rig, "rotation_euler", F(0), R(88, 0, -70)); key(rig, "rotation_euler", F(2.4), R(88, 0, -14))
    if SHOT == "secure":
        for o in sc.objects:
            if o.type == "LIGHT": o.data.energy *= .22
        box((.7, -.2, .5), (.5, .5), 1.6, (.35, .5, 1))
elif SHOT == "webcam":        # the real use: phone's cameras look at you, the monitor beside it shows you (5.5 beats)
    screen("camos-home"); plain_back(); surface((.05, .032, .022), .42)
    blk = bpy.data.materials.new("blk"); blk.use_nodes = True; q = blk.node_tree.nodes["Principled BSDF"]; q.inputs["Base Color"].default_value = (.012, .012, .013, 1); q.inputs["Roughness"].default_value = .38
    def solid(loc, dim, bev=.002, mat=blk, rot=(0, 0, 0)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=[math.radians(v) for v in rot]); o = bpy.context.object; o.scale = dim; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        m = o.modifiers.new("b", "BEVEL"); m.width = bev; m.segments = 5; o.data.materials.append(mat); return o
    mx, my, mz = (.0, .14, .27) if V else (.10, .14, .245)
    solid((mx, my + .012, mz), (.560, .022, .330), .006); solid((mx, my + .05, .13), (.055, .018, .26), .004); solid((mx, my + .04, .005), (.24, .17, .010), .004)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(mx, my - .0002, mz + .003), rotation=(math.radians(90), 0, 0)); sp_ = bpy.context.object; sp_.scale = (.546, .3071, 1)
    mm = bpy.data.materials.new("mon"); mm.use_nodes = True; n = mm.node_tree; e = n.nodes["Principled BSDF"]; MT = n.nodes.new("ShaderNodeTexImage"); e.inputs["Base Color"].default_value = (.003, .003, .003, 1); e.inputs["Roughness"].default_value = .22; e.inputs["Emission Strength"].default_value = 1.0; n.links.new(MT.outputs[0], e.inputs["Emission Color"]); sp_.data.materials.append(mm)
    px, py, pz = (-.02, -.42, .150) if V else (-.215, -.06, .15)
    rig.rotation_euler = R(90, 90, 180 + (10 if V else 14)); rig.location = (px, py, pz)          # sideways, cameras to the viewer
    ang = 10 if V else 14
    solid((px, py + .012, pz - .042), (.05, .022, .006), .002, rot=(0, 0, ang)); solid((px, py + .012, pz + .042), (.05, .022, .006), .002, rot=(0, 0, ang)); solid((px, py + .021, pz), (.03, .006, .09), .002, rot=(0, 0, ang))
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.006, depth=pz - .045, location=(px, py + .021, (pz - .045) / 2)); bpy.context.object.data.materials.append(blk)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=.045, depth=.009, location=(px, py + .021, .0045)); bpy.context.object.data.materials.append(blk); bm_ = bpy.context.object.modifiers.new("b", "BEVEL"); bm_.width = .002; bm_.segments = 4
    box((-.75, -.55, .45), (.35, .9), 13, aim=(-.1, 0, .15)); box((-.25, -.8, .12), (.10, .5), 2.2, aim=(px, py, pz)); box((.8, .1, .6), (.3, .9), 9, ORANGE, aim=(0, 0, .15)); box((0, -.9, .9), (1.2, .4), 5, aim=(0, 0, .15)); box((0, .95, .25), (1.6, .5), 7, ORANGE, aim=(0, 2, .35))
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 1.5, 1), rotation=(math.radians(90), 0, 0)); wl = bpy.data.materials.new("wall"); wl.use_nodes = True; wl.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.05, .032, .026, 1); bpy.context.object.data.materials.append(wl)
    cam_d.lens = 50 if V else 45; cam_d.dof.aperture_fstop = 4; cam_d.dof.focus_object = None; cam_d.dof.focus_distance = (1.2 if V else 1.0)
    if V: tgt.location = (0, 0, .235); move(cam, "location", (-.10, -1.42, .30), (.02, -1.28, .27), 5.5)
    else: tgt.location = (-.02, 0, .20); move(cam, "location", (-.16, -1.05, .30), (-.02, -.93, .26), 5.5)
    FOC = [(1, (cam.location - Vector((px, py, pz))).length)]
    key(cam_d.dof, "focus_distance", F(0), (1.01 if V else 1.0)); key(cam_d.dof, "focus_distance", F(1.4), (.97 if V else .97)); key(cam_d.dof, "focus_distance", F(2.6), (1.50 if V else 1.13))   # focus pulls from the phone to the picture
elif SHOT == "spin":          # CamOS turns round and comes back as the controller (4 beats), only soft light behind
    T, _ = screen("camos-home", 1.15); sx = 0 if V else -.078; rig.location = (0, 0, .0); cam_d.lens = 50 if V else 52; tgt.location = (sx, 0, .012 if V else 0); cam.location = (sx, -.52, .02)
    box((-.6, -.25, .3), (.16, .9), 7); box((.5, .35, .2), (.25, .8), 8, ORANGE); box((0, -.7, .7), (.9, .3), 2); box((.0, .9, .1), (1.2, .7), 1.6, ORANGE)
    for bt, rot in ((0, (90, 0, -12)), (.5, (90, 0, 0)), (2.3, (90, 0, 360)), (3.1, (90, 90, 368)), (4, (90, 90, 372))): key(rig, "rotation_euler", F(bt), R(*rot))
elif SHOT == "tilt":          # see-through: the phone being tilted, laid over the real monitor footage (8 beats)
    screen("gamepados-racing-p", 1.15); sc.render.film_transparent = True; cam_d.lens = 60; tgt.location = (0, 0, 0); cam.location = (0, -.20, .52); cam_d.dof.aperture_fstop = 8
    box((-.6, .35, .3), (.5, .3), 4.5, (.45, 1, .75)); box((.7, .1, .12), (.2, .7), 5, ORANGE); box((0, -.6, .5), (.8, .3), 2)
    for k in range(0, 81): bt = k / 10; key(rig, "rotation_euler", F(bt), R(8, 3 * math.sin(bt * .78), -90 - 20 * math.cos(bt * .78) * min(1, bt / 1.5)))
elif SHOT in ("logo", "camicon", "icons"):
    hide_phone(); surface(); z = .0475
    L = {"logo": [(LOGO, 0)], "camicon": [(PUB + "camos-icon.png", 0)], "icons": [(PUB + "camos-icon.png", -.056), (PUB + "app-icon.png", .056)]}[SHOT]
    for n, (im, x) in enumerate(L):
        o = tile(im, (x, 0, z)); a0 = {0: -75, 1: 75}[n]; key(o, "rotation_euler", F(0), R(90, 0, a0)); key(o, "rotation_euler", F(1.6), R(90, 0, a0 * -.10)); key(o, "rotation_euler", F(7), R(90, 0, a0 * -.02))
    box((-.6, -.15, .4), (.2, .9), 6); box((.5, .35, .3), (.25, .8), 7, ORANGE); box((0, -.6, .6), (.9, .3), 3)
    cam_d.lens = 60; dz = (.02 if V else .028); D = {"logo": .72, "camicon": .72, "icons": .95}[SHOT] * (1.25 if V else 1); tgt.location = (0, 0, z - dz); move(cam, "location", (.05, -D, .09), (-.02, -D * .93, .085), 7)
linear()
sc.render.engine = "CYCLES"; cy = sc.cycles; p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
for dv in p.devices: dv.use = dv.type == "OPTIX"
cy.device = "GPU"; cy.samples = int(SPP); cy.use_adaptive_sampling = True; cy.adaptive_threshold = .015; cy.use_denoising = True; cy.denoiser = "OPTIX"; cy.max_bounces = 8
sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .5; sc.render.use_persistent_data = True
sc.view_settings.view_transform = "Khronos PBR Neutral"      # keeps the brand orange true
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA" if sc.render.film_transparent else "RGB"
fr = [int(x) for x in FR.split(",")] if "," in FR or "-" not in FR else range(int(FR.split("-")[0]), int(FR.split("-")[1]) + 1)
for f in fr:
    if SHOT == "langs": T.image = bpy.data.images.load(SCR + names[min(5, int((f - 1) / (F(1) - 1)))] + ".png", check_existing=True)
    if SHOT == "spin" and f > F(1.4): T.image = bpy.data.images.load(SCR + "gamepados-controller-p.png", check_existing=True)
    if os.path.exists(f"{OUT}_{f:04d}.png"): continue
    if SHOT == "webcam":
        import json; c_ = json.load(open("E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/media/v2.json"))["call"]; n_ = c_["last"] - c_["first"]; k_ = round((f - 1) / FPS * 23.976) % (2 * n_); k_ = 2 * n_ - k_ if k_ > n_ else k_
        old = MT.image; MT.image = bpy.data.images.load(f"E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/media/{c_['dir']}/{c_['first'] + k_:04d}.jpg"); old and bpy.data.images.remove(old)
    sc.frame_set(f); sc.render.filepath = f"{OUT}_{f:04d}.png"; bpy.ops.render.render(write_still=True)
