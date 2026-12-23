"""Video 01 version 3: one phone, one day, ONE unbroken camera move (84 beats). Real size, metres.
blender -b --factory-startup --python day.py -- day <out dir> <WxH> <samples> <frames: 1-60 or b8,b14.5 (beats)> <fps> <feed dir>
Reuses the phone, lights and tiles of phone_studio.py; the monitor plays the pictures made by edits/01-intro/v3/feed.mjs."""
import os, sys, json, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); src = open(HERE + "/phone_studio.py", encoding="utf8").read(); cut = 'if SHOT == "lens":'; assert src.count(cut) == 1
exec(compile(src[:src.index(cut)], "phone_studio", "exec")); from mathutils import Quaternion
B = .4615768; FEED = a[6]; ST = json.load(open(HERE + "/../edits/01-intro/v3/story.json")); PH = "E:/Anekbit-Studio/assets/polyhaven/"
io = lambda u: u * u * u * (u * (6 * u - 15) + 10)
def track(keys, b):
    """Smooth path through [beat, v...] keys: no overshoot, no stops except where two keys are equal (monotone cubic)."""
    t = np.array([k[0] for k in keys], float); y = np.array([k[1:] for k in keys], float)
    if b <= t[0]: return y[0]
    if b >= t[-1]: return y[-1]
    h = np.diff(t)[:, None]; d = np.diff(y, axis=0) / h; m = np.zeros_like(y)
    for i in range(1, len(t) - 1):
        ok = d[i - 1] * d[i] > 0; w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
        with np.errstate(divide="ignore", invalid="ignore"): m[i] = np.where(ok, (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]), 0)
    i = int(np.searchsorted(t, b, "right") - 1); H_ = h[i]; s = (b - t[i]) / H_[0]
    return (1 + 2 * s) * (1 - s) ** 2 * y[i] + s * (1 - s) ** 2 * H_ * m[i] + s * s * (3 - 2 * s) * y[i + 1] + s * s * (s - 1) * H_ * m[i + 1]
def steer(b):
    k = ST["steer"]; i = max(j for j in range(len(k) - 1) if b >= k[j][0]); u = min(1, max(0, (b - k[i][0]) / (k[i + 1][0] - k[i][0]))); return k[i][1] + (k[i + 1][1] - k[i][1]) * io(u)
# ---- the room
def tex(name, scale, tint=1.0, rough=None, bump=.4):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; p = n.nodes["Principled BSDF"]; co = n.nodes.new("ShaderNodeTexCoord"); mp = n.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (scale,) * 3; n.links.new(co.outputs["Object"], mp.inputs[0])
    def im(k, c): t = n.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{PH}textures/{name}/{name}_{k}_2k.jpg"); t.image.colorspace_settings.name = c; n.links.new(mp.outputs[0], t.inputs[0]); return t
    hsv = n.nodes.new("ShaderNodeHueSaturation"); hsv.inputs["Value"].default_value = tint; n.links.new(im("diff", "sRGB").outputs[0], hsv.inputs["Color"]); n.links.new(hsv.outputs[0], p.inputs["Base Color"]); n.links.new(im("rough", "Non-Color").outputs[0], p.inputs["Roughness"])
    nm = n.nodes.new("ShaderNodeNormalMap"); nm.inputs[0].default_value = bump; n.links.new(im("nor_gl", "Non-Color").outputs[0], nm.inputs[1]); n.links.new(nm.outputs[0], p.inputs["Normal"]); return m
def flat(c, r=.4, metal=0):
    m = bpy.data.materials.new("flat"); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (*c, 1); p.inputs["Roughness"].default_value = r; p.inputs["Metallic"].default_value = metal; return m
def solid(loc, dim, mat, bev=.002, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=[math.radians(v) for v in rot]); o = bpy.context.object; o.scale = dim; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    m = o.modifiers.new("b", "BEVEL"); m.width = bev; m.segments = 5; o.data.materials.append(mat); return o
def cyl(loc, r, h, mat, bev=.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=r, depth=h, location=loc); o = bpy.context.object; o.data.materials.append(mat)
    if bev: m = o.modifiers.new("b", "BEVEL"); m.width = bev; m.segments = 4; m.limit_method = "ANGLE"
    for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4
    return o
def prop(name, loc, rz=0, s=1):
    f = [x for x in os.listdir(PH + "models/" + name) if x.endswith(".blend")][0]
    with bpy.data.libraries.load(PH + f"models/{name}/{f}") as (s_, d_): d_.objects = s_.objects
    e = bpy.data.objects.new(name, None); sc.collection.objects.link(e)
    for o in d_.objects:
        if o and o.type == "MESH":
            sc.collection.objects.link(o)
            if o.parent is None: o.parent = e
    e.location = loc; e.rotation_euler = R(0, 0, rz); e.scale = (s,) * 3; return e
blk = flat((.012, .012, .013), .38); WALL = .46
o = solid((0, -.62, -.02), (3.2, 2.16, .04), tex("oak_veneer_01", 1.3, .85), .004)
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, WALL, 1), rotation=(math.radians(90), 0, 0)); bpy.context.object.data.materials.append(tex("plastered_wall_04", .7, .95, bump=.25))
mx, my, mz = (0, .14, .335) if V else (.10, .14, .245)
solid((mx, my + .012, mz), (.560, .022, .330), blk, .006); solid((mx, my + .05, mz / 2), (.055, .018, mz), blk, .004); solid((mx, my + .04, .005), (.24, .17, .010), blk, .004)
bpy.ops.mesh.primitive_plane_add(size=1, location=(mx, my - .0002, mz + .003), rotation=(math.radians(90), 0, 0)); o = bpy.context.object; o.scale = (.546, .3071, 1); MM = flat((.003, .003, .003), .28); o.data.materials.append(MM)
n = MM.node_tree; MT = n.nodes.new("ShaderNodeTexImage"); MT.extension = "EXTEND"; me_ = n.nodes["Principled BSDF"]; me_.inputs["Emission Strength"].default_value = 1; me_.inputs["Specular IOR Level"].default_value = .12; n.links.new(MT.outputs[0], me_.inputs["Emission Color"]); BLACK = bpy.data.images.new("black", 8, 8)
SX, SY, SZ = (-.115, -.13, .125) if V else (-.265, -.05, .15); ANG = 6 if V else 14                       # the phone stand
solid((SX, SY + .012, SZ - .042), (.05, .022, .006), blk, .002, (0, 0, ANG)); solid((SX, SY + .021, SZ), (.03, .006, .09), blk, .002, (0, 0, ANG))
cyl((SX, SY + .021, (SZ - .045) / 2), .006, SZ - .045, blk); cyl((SX, SY + .021, .0045), .045, .009, blk, .002)
prop("potted_plant_04", (.30 if V else .62, .27 if V else .22, 0), 30)
if not V: prop("anthurium_botany_01", (-.52, .22, 0), 40)
else: prop("ceramic_vase_01", (-.34, .26, 0), 0, .6)
# window: the sun comes through real panes, so its light slides over wall and desk as the day passes
for y in (-1.0, -.62, -.24, .14): solid((-1.7, y, 1.2), (.03, .035, 1.7), blk, .001)
for z in (.35, .85, 1.35, 2.0): solid((-1.7, -.43, z), (.03, 1.2, .035), blk, .001)
solid((-1.7, -2.2, 1.2), (.03, 2.4, 4), blk, .001); solid((-1.7, -.4, 3.0), (.03, 3, 2.0), blk, .001); solid((-1.7, -.4, .1), (.03, 3, .5), blk, .001)
sl = bpy.data.lights.new("sun", "SUN"); sl.angle = math.radians(1.1); sun = bpy.data.objects.new("sun", sl); sc.collection.objects.link(sun)
sky = box((-1.45, -.7, 1.0), (1.1, 1.3), 1, aim=(0, 0, .1)); fill = box((.7, -1.5, 1.1), (1.2, .8), 1, aim=(0, 0, .15)); lamp = box((.75, .1, .75), (.22, .22), 1, ORANGE, aim=(.1, .1, .1)); glow = box((mx, .20, .30), (1.0, .4), 1, ORANGE, aim=(mx, 2, .5)); rimL = box((-.5, -.2, .35), (.12, .5), 1, aim=(0, -.35, .1))
bg = w.node_tree.nodes["Background"]
#        beat  sun W, r,g,b, elevation, azimuth | sky W | fill W | lamp W | glow W | world | rim
DAY = [[0, 7, 1, .60, .34, 27, -20, 9, 5, 0, 0, .25, .5], [6, 9, 1, .70, .46, 31, -23, 14, 7, 0, 0, .32, .5], [8, 11, 1, .84, .66, 36, -25, 30, 14, 0, 0, .55, 0], [18, 12, 1, .92, .82, 42, -30, 38, 17, 0, 0, .65, 0], [24, 12, 1, .92, .82, 42, -32, 36, 16, 0, 0, .65, 0], [31, 9, 1, .50, .22, 29, -38, 14, 6, 0, 0, .30, 0],
       [35, 4, 1, .32, .12, 23, -43, 6, 2.5, .8, .8, .12, .3], [38.5, 0, 1, .3, .1, 20, -46, 5, 1.6, 1.6, 2.4, .05, 1.2], [84, 0, 1, .3, .1, 20, -46, 4, 1.4, 1.6, 2.4, .05, 1.6]]
# ---- the phone's day
T, SB = screen("camos-home", 1.0); plain_back(); TA = [bpy.data.images.load(SCR + "camos-home.png"), bpy.data.images.load(SCR + "gamepados-racing-p.png")]
LENS = Vector(json.loads(os.environ.get("LENS", "[0.0194,0.0615,-0.006]")))        # centre of the main camera, on the phone itself
Qx = lambda d: Quaternion((1, 0, 0), math.radians(d)); Qy = lambda d: Quaternion((0, 1, 0), math.radians(d)); Qz = lambda d: Quaternion((0, 0, 1), math.radians(d))
FLAT0 = R(0, 0, 14).to_quaternion(); STAND = R(90, 90, 180 + ANG).to_quaternion(); LAND = R(90, 90, 0).to_quaternion(); PLAY = (0, -.36, .135) if V else (.10, -.36, .125); LEAN = -38; ENDP = (mx, -.40, .0062); FLAT1 = R(0, 0, -90).to_quaternion()
L0 = (.02, -.40, .0062) if V else (-.08, -.34, .0062)
POS = [[0, *L0], [3.6, *L0], [5.0, L0[0], L0[1] + .03, .11], [6.4, SX, SY, SZ], [36.4, SX, SY, SZ], [38.0, (SX + PLAY[0]) / 2, SY - .16, SZ + .07], [40, *PLAY], [62, *PLAY], [64.2, mx, -.38, .12], [66.6, *ENDP], [84, *ENDP]]
def pose(b):
    loc = Vector(track(POS, b)); s = lambda p, q: io(min(1, max(0, (b - p) / (q - p))))
    if b < 36: q = FLAT0.slerp(STAND, s(3.7, 6.4)) if b < 6.4 else STAND
    elif b < 40: q = STAND.slerp(Qx(LEAN) @ LAND, s(36.5, 40))
    elif b < 62: q = Qx(LEAN) @ Qy(24 * steer(b)) @ LAND
    else: q = (Qx(LEAN) @ LAND).slerp(FLAT1, s(62, 66.6))
    return loc, q
# ---- the camera: [beat, x,y,z, look x,y,z, focus x,y,z]. Two paths, joined inside the black of the phone's own lens.
FULL = (mx, my - (.372 if V else .664), mz + .003); C_ = (mx, my, mz + .003); D = Vector(STAND @ LENS) + Vector((SX, SY, SZ)); nb = STAND @ Vector((0, 0, -1)); L_ = lambda k: tuple(D + nb * k)
ST_ = (SX, SY, SZ)
if V:
    P1 = [[0, -.18, -.86, .28, *L0, *L0], [3.6, -.12, -.88, .33, 0, -.35, .03, *L0], [5.0, -.08, -.84, .27, 0, -.30, .09, -.02, -.30, .11], [6.9, *L_(.16), *D, *D], [8, *L_(.012), *D, *D]]
    P2 = [[8, *FULL, *C_, *C_], [11, FULL[0], FULL[1] + .006, FULL[2], *C_, *C_], [14, -.05, -1.32, .34, 0, 0, .225, *C_], [17.3, .03, -1.27, .33, 0, 0, .225, *C_], [19.6, *FULL, *C_, *C_], [29.6, FULL[0], FULL[1] + .012, FULL[2], *C_, *C_],
          [32.8, .06, -1.24, .36, 0, 0, .215, *C_], [36.4, -.02, -1.20, .35, 0, 0, .205, *C_], [40, 0, -1.10, .42, 0, 0, .150, 0, -.1, .24], [46, .02, -1.07, .42, 0, 0, .150, 0, -.1, .24], [52, -.01, -1.05, .41, 0, 0, .160, 0, -.05, .24], [55.2, *FULL, *C_, *C_], [61, FULL[0], FULL[1] + .010, FULL[2], *C_, *C_],
          [64.4, .03, -1.18, .40, 0, 0, .22, *C_], [68, .02, -1.08, .20, 0, -.36, .045, 0, -.40, .07], [74.5, -.01, -1.05, .18, 0, -.36, .045, 0, -.40, .07], [78, 0, -1.40, .33, 0, 0, .065, 0, -.12, .25], [84, 0, -1.36, .32, 0, 0, .065, 0, -.12, .25]]
else:
    P1 = [[0, -.42, -.80, .13, -.05, -.32, .02, *L0], [3.6, -.30, -.84, .17, -.09, -.28, .05, *L0], [5.0, -.30, -.80, .20, -.13, -.27, .10, -.09, -.30, .11], [6.9, *L_(.17), *D, *D], [8, *L_(.012), *D, *D]]
    P2 = [[8, *FULL, *C_, *C_], [11, FULL[0], FULL[1] + .008, FULL[2], *C_, *C_], [14, -.10, -.98, .30, -.045, 0, .205, *C_], [17.3, -.02, -.93, .28, -.035, 0, .205, *C_], [19.6, *FULL, *C_, *C_], [29.6, FULL[0], FULL[1] + .016, FULL[2], *C_, *C_],
          [32.8, .02, -1.02, .31, -.03, 0, .20, *C_], [36.4, .08, -.99, .33, .0, 0, .20, *C_], [40, .10, -1.12, .36, .10, 0, .185, .10, -.14, .2], [46, .12, -1.09, .36, .10, 0, .185, .10, -.14, .2], [52, .09, -1.05, .35, .10, 0, .185, .10, -.08, .2], [55.2, *FULL, *C_, *C_], [61, FULL[0], FULL[1] + .014, FULL[2], *C_, *C_],
          [64.4, .06, -.98, .31, .05, 0, .16, *C_], [68, mx + .02, -1.0, .16, mx, -.36, .035, mx, -.40, .07], [74.5, mx - .01, -.98, .15, mx, -.36, .033, mx, -.40, .07], [78, mx, -1.42, .33, mx, 0, .105, mx, -.12, .2], [84, mx, -1.37, .32, mx, 0, .105, mx, -.12, .2]]
# ---- the apps rise out of the phone; the third one is not lit yet
TI = [(tile(PUB + "camos-icon.png", (0, 0, 0), .066, .012), -.080, 67.3), (tile(PUB + "app-icon.png", (0, 0, 0), .066, .012), 0, 68.0), (tile(HERE + "/next-app.png", (0, 0, 0), .066, .012), .080, 72.0)]
g3 = TI[2][0].data.materials[0].node_tree.nodes["Principled BSDF"]
def frame(b):
    """Everything at one moment, as plain numbers -> keys. b in beats."""
    loc, q = pose(b); rig.location = loc; rig.rotation_quaternion = q; p = track(P1 if b < 8 else P2, b); cam.location = p[:3]; tgt.location = p[3:6]
    cam_d.dof.focus_distance = max(.012, (Vector(p[6:9]) - Vector(p[:3])).length); d = track(DAY, b); cam_d.dof.aperture_fstop = 5.6 + 8 * io(min(1, max(0, (b - 74.5) / 3.5)))
    sl.energy = d[0]; sl.color = d[1:4]; e, z = math.radians(d[4]), math.radians(d[5]); sun.rotation_euler = Vector((math.cos(e) * math.cos(z + .42), math.cos(e) * math.sin(z + .42), -math.sin(e))).to_track_quat("-Z", "Y").to_euler()
    sky.data.energy, fill.data.energy, lamp.data.energy, glow.data.energy = d[6:10]; bg.inputs[1].default_value = d[10]; rimL.data.energy = d[11]; warm = min(1, max(0, (b - 28) / 8)); cool = min(1, max(0, (b - 34) / 5)); sky.data.color = (1 - .65 * cool, .97 - .45 * cool, .92 + .08 * cool); fill.data.color = (1 - .3 * cool, 1 - .2 * cool, 1)
    bg.inputs[0].default_value = (.55 + .2 * warm, .6 - .2 * warm, .7 - .4 * warm, 1)
    for o, x, at in TI:
        u = min(1, max(0, (b - at) / 2.2)); s = 1 - (1 - u) ** 3; k = max(.001, s); o.scale = (k,) * 3; o.location = (mx + x * s, -.40, .008 + .064 * s + .0012 * math.sin(b * .8 + x * 30)); o.rotation_euler = R(90, 0, -70 * (1 - s) + 5 * math.sin(b * .35 + x * 20))
    g3.inputs["Emission Strength"].default_value = .55 + .5 * (.5 + .5 * math.sin((b - 72) * math.pi / 2 - 1.57)) if b > 72 else .55
rig.rotation_mode = "QUATERNION"; cam_d.dof.focus_object = None; cam_d.dof.aperture_fstop = 5.6; cam_d.lens = 45; cam_d.clip_start = .004
KEYS = [(rig, "location"), (rig, "rotation_quaternion"), (cam, "location"), (tgt, "location"), (cam_d.dof, "focus_distance"), (cam_d.dof, "aperture_fstop"), (sun, "rotation_euler")] + [(o, k) for o, _, _ in TI for k in ("location", "rotation_euler", "scale")]
def pin(f):
    for g in (f - 1, f, f + 1):
        b = (g - 1) / FPS / B; b = max(8, b) if (f - 1) / FPS / B >= 8 else min(b, 7.999); frame(b)
        for o, k in KEYS: o.keyframe_insert(k, frame=g)
# ---- render
sc.render.engine = "CYCLES"; cy = sc.cycles; p_ = bpy.context.preferences.addons["cycles"].preferences; p_.compute_device_type = "OPTIX"; p_.get_devices()
for dv in p_.devices: dv.use = dv.type == "OPTIX"
cy.device = "GPU"; cy.use_auto_tile = False; cy.samples = int(SPP); cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.denoiser = "OPTIX"; cy.max_bounces = 6; cy.sample_clamp_indirect = 4
sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .5; sc.render.use_persistent_data = True; sc.view_settings.view_transform = "Khronos PBR Neutral"
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.image_settings.file_format = "JPEG" if W * H < 2e6 else "PNG"; sc.render.image_settings.quality = 96; EXT = ".jpg" if W * H < 2e6 else ".png"
if FR[0] == "b": fr = [round(float(x.strip("b")) * B * FPS) + 1 for x in FR.split(",")]
else: q_ = [int(x) for x in FR.replace("/", "-").split("-")]; fr = range(q_[0], q_[1] + 1, q_[2] if len(q_) > 2 else 1)      # 1-900 or 1-900/2
os.makedirs(OUT, exist_ok=True)
for f in fr:
    o_ = f"{OUT}/{f:05d}{EXT}"
    if os.path.exists(o_) and FR[0] != "b": continue
    b = (f - 1) / FPS / B; pin(f); old = MT.image; fp = f"{FEED}/{f:05d}.jpg"; MT.image = bpy.data.images.load(fp) if os.path.exists(fp) else BLACK
    if old and old != BLACK: bpy.data.images.remove(old)
    T.image = TA[1 if b > 30 else 0]; SB.inputs["Emission Strength"].default_value = (io(min(1, max(0, (b - 2.0) / .7))) if b < 30 else 1.0) * (1 - .55 * io(min(1, max(0, (b - 66) / 3))))
    sc.frame_set(f); frame_b = b; sc.render.filepath = o_; bpy.ops.render.render(write_still=True)
