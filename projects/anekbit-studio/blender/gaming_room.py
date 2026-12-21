"""Anekbit Studio - gaming room, built entirely by script.

Run (headless):
  D:\\AKHIL\\tools\\blender-5.2.2-windows-x64\\blender.exe -b --factory-startup --python gaming_room.py -- [out.png] [samples] [WxH]

Units are metres. +Y points into the room (back wall at y = 2), +Z is up.
Free assets come from Poly Haven (CC0) in D:\\AKHIL\\tools\\downloads\\polyhaven.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.dirname(HERE)
HP = os.path.dirname(os.path.dirname(STUDIO))
E_STUDIO = r"E:\Anekbit-Studio"          # WD Elements USB drive: assets, renders, scenes (scripts stay in HP git)
PH = os.path.join(E_STUDIO, "assets", "polyhaven")
SHOTS = os.path.join(HP, "projects", "gamepados", "marketing", "store-graphics", "play-2026-11", "raw-4k")

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if len(argv) > 0 else os.path.join(E_STUDIO, "renders", "test_room_v1.png")
SAMPLES = int(argv[1]) if len(argv) > 1 else 160
RES = tuple(int(v) for v in argv[2].split("x")) if len(argv) > 2 else (1920, 1080)
SHOT = argv[3] if len(argv) > 3 else "wide"          # wide | close
PC_ROT, MOUSE_ROT, HS_ROT, CHAIR_ROT, CHAIR_XY = 90, 0, 200, 150, (0.95, 0.95)   # tuned by eye
USE_PLAYER, PLAYER_XY, PLAYER_ROT = True, (-0.2, 1.02), 195
PHONE_IMG, PHONE_UV_ROT, PHONE_FLIP, MONITOR_IMG = "home.png", False, True, "game.png"
PHONE_CENTER = None
sys.path.insert(0, HERE)
import props  # noqa: E402

ORANGE = (1.0, 0.36, 0.06)    # brand accent (warm orange)
VIOLET = (0.35, 0.12, 1.0)    # one cool fill so the orange pops


def srgb(h):
    """'#rrggbb' -> linear RGB tuple."""
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


# ---------------------------------------------------------------- materials
def pbr(name, color=(0.02, 0.02, 0.02), rough=0.5, metal=0.0, coat=0.0, smudge=0.0, smudge_scale=9.0):
    """smudge > 0 varies roughness with noise (fingerprints / wipe marks) so surfaces stop looking CG-perfect."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if smudge:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = smudge_scale
        nz.inputs["Detail"].default_value = 8
        nz.inputs["Roughness"].default_value = 0.65
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.35
        mr.inputs["From Max"].default_value = 0.7
        mr.inputs["To Min"].default_value = max(0.0, rough - smudge)
        mr.inputs["To Max"].default_value = min(1.0, rough + smudge)
        nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        nt.links.new(nz.outputs["Fac"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
    return m


def glow(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], o.inputs[0])
    return m


def screen(name, image_path, strength=1.0, uv_rect=None, rotate=False):
    """A lit screen showing an image (monitor / phone). uv_rect=(umin, vmin, umax, vmax) stretches the image over
    just that part of a model's UV map (for screens inside downloaded models); rotate turns it 90 degrees."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(image_path)
    tex.extension = "CLIP"
    if uv_rect:
        u0, v0, u1, v1 = uv_rect
        uvn = nt.nodes.new("ShaderNodeUVMap")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        comb = nt.nodes.new("ShaderNodeCombineXYZ")
        mu = nt.nodes.new("ShaderNodeMapRange")
        mv = nt.nodes.new("ShaderNodeMapRange")
        for mr, a, b in ((mu, u0, u1), (mv, v0, v1)):
            mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = a, b
        nt.links.new(uvn.outputs["UV"], sep.inputs[0])
        nt.links.new(sep.outputs["X"], mu.inputs["Value"])
        nt.links.new(sep.outputs["Y"], mv.inputs["Value"])
        if rotate:   # (u, v) -> (v, 1 - u)
            inv = nt.nodes.new("ShaderNodeMath")
            inv.operation = "SUBTRACT"
            inv.inputs[0].default_value = 1.0
            nt.links.new(mu.outputs["Result"], inv.inputs[1])
            nt.links.new(mv.outputs["Result"], comb.inputs["X"])
            nt.links.new(inv.outputs[0], comb.inputs["Y"])
        else:
            nt.links.new(mu.outputs["Result"], comb.inputs["X"])
            nt.links.new(mv.outputs["Result"], comb.inputs["Y"])
        nt.links.new(comb.outputs[0], tex.inputs["Vector"])
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = strength
    # thin glossy layer on top so the glass catches reflections
    gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.05
    gl.inputs["Color"].default_value = (0.04, 0.04, 0.04, 1)
    add = nt.nodes.new("ShaderNodeAddShader")
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tex.outputs["Color"], e.inputs["Color"])
    nt.links.new(e.outputs[0], add.inputs[0])
    nt.links.new(gl.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], o.inputs[0])
    return m


def textured(name, tex_id, scale=1.0, tint=(1, 1, 1)):
    d = os.path.join(PH, "textures", tex_id)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    uv = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(uv.outputs["UV"], mp.inputs["Vector"])

    def img(key, non_color):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(os.path.join(d, f"{tex_id}_{key}_1k.jpg"))
        if non_color:
            t.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
        return t

    diff = img("diff", False)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["B"].default_value = (*tint, 1)
    nt.links.new(diff.outputs["Color"], mix.inputs["A"])
    nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    rough = img("rough", True)
    nt.links.new(rough.outputs["Color"], b.inputs["Roughness"])
    nor = img("nor_gl", True)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(nor.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


M_BLACK = pbr("matte_black", (0.012, 0.012, 0.013), 0.55)
M_DESK = pbr("desk_top", (0.018, 0.017, 0.017), 0.35, coat=0.3, smudge=0.15, smudge_scale=4)
M_METAL = pbr("dark_metal", (0.05, 0.05, 0.055), 0.3, metal=1.0)
M_PLASTIC = pbr("plastic", (0.03, 0.03, 0.032), 0.4)
M_LEATHER = pbr("chair_leather", (0.015, 0.015, 0.016), 0.38, coat=0.2)
M_ACCENT = pbr("chair_accent", ORANGE, 0.4)
M_GLASS = pbr("tinted_glass", (0.12, 0.12, 0.14), 0.04)
M_GLASS.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 0.85
M_LED_O = glow("led_orange", ORANGE, 18)
M_LED_V = glow("led_violet", VIOLET, 10)
M_NEON = glow("neon_orange", ORANGE, 30)
M_KEYS = glow("key_glow", ORANGE, 4)
PM = {
    "case": pbr("kb_case", (0.028, 0.028, 0.03), 0.32, metal=1.0, smudge=0.12),
    "keycap": pbr("pbt_keycap", (0.016, 0.016, 0.017), 0.62, smudge=0.12, smudge_scale=40),
    "switch": glow("rgb_switch", ORANGE, 5),
    "legend": glow("legend", (1.0, 0.7, 0.45), 7),
    "underglow": glow("kb_underglow", ORANGE, 6),
    "mouse_shell": pbr("mouse_shell", (0.018, 0.018, 0.019), 0.42, smudge=0.15, smudge_scale=25),
    "mouse_wheel": pbr("mouse_wheel", (0.008, 0.008, 0.008), 0.7),
    "logo": glow("mouse_logo", ORANGE, 8),
    "mon_plastic": pbr("mon_plastic", (0.02, 0.02, 0.022), 0.45, smudge=0.1),
    "mon_metal": pbr("mon_metal", (0.06, 0.06, 0.065), 0.35, metal=1.0, smudge=0.1),
    "mat": pbr("mat_cloth", (0.012, 0.012, 0.013), 0.85),
    "stitch": pbr("mat_stitch", (0.09, 0.09, 0.09), 0.8),
    "ceramic": pbr("ceramic", (0.75, 0.72, 0.68), 0.12, coat=0.4, smudge=0.05),
    "coffee": pbr("coffee", (0.05, 0.02, 0.008), 0.05),
    "cable": pbr("cable", (0.01, 0.01, 0.011), 0.55),
}


# ---------------------------------------------------------------- mesh helpers
def obj_from_bm(name, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler = rot
    col.objects.link(ob)
    return ob


def bevel(ob, width=0.004, segs=3):
    md = ob.modifiers.new("bevel", "BEVEL")
    md.width = width
    md.segments = segs
    md.limit_method = "ANGLE"
    return ob


def box(name, size, loc, mat, rot=(0, 0, 0), bev=0.004):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    ob = obj_from_bm(name, bm, mat, loc, rot)
    if bev:
        bevel(ob, bev)
    return ob


def cyl(name, r, depth, loc, mat, rot=(0, 0, 0), segs=40):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=depth)
    return obj_from_bm(name, bm, mat, loc, rot, smooth=True)


def plane(name, w, h, loc, mat, rot=(0, 0, 0)):
    bm = bmesh.new()
    bm.loops.layers.uv.new("UVMap")          # grid only writes UVs into an existing layer
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, calc_uvs=True)
    bmesh.ops.scale(bm, vec=Vector((w, h, 1)), verts=bm.verts)
    return obj_from_bm(name, bm, mat, loc, rot)


def ring(name, r_major, r_minor, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r_major, minor_radius=r_minor,
                                     major_segments=48, minor_segments=8, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    return ob


# ---------------------------------------------------------------- Poly Haven importer
BK = os.path.join(E_STUDIO, "assets", "blenderkit")


def import_model(asset_id, target, rot_z=0.0, height=None, max_size=None, rot_x=0.0):
    """Append a model ("bk:<key>" = BlenderKit, else Poly Haven id), scale to a height or max size, rotate,
    and stand it at target (x, y, floor_z)."""
    if asset_id.startswith("bk:"):
        key = asset_id[3:]
        d = os.path.join(BK, key)
        path = os.path.join(d, key + ".blend")
    else:
        d = os.path.join(PH, "models", asset_id)
        path = next(os.path.join(d, f"{asset_id}_{r}.blend") for r in ("1k", "2k", "4k")
                    if os.path.exists(os.path.join(d, f"{asset_id}_{r}.blend")))
    before_imgs = set(bpy.data.images)
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = list(src.objects)
    objs = [o for o in dst.objects if o is not None and o.type not in ("CAMERA", "LIGHT")]
    for o in dst.objects:
        if o is not None and o not in objs:
            bpy.data.objects.remove(o)
    for o in objs:
        col.objects.link(o)
    for img in set(bpy.data.images) - before_imgs:          # fix texture paths relative to the asset folder
        p = img.filepath
        if p.startswith("//"):
            cand = os.path.join(d, p[2:])
            if os.path.exists(cand):
                img.filepath = cand
    roots = [o for o in objs if o.parent is None]
    bpy.context.view_layer.update()

    def bbox():
        pts = [o.matrix_world @ Vector(c) for o in objs if o.type == "MESH" for c in o.bound_box]
        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        return mn, mx

    mn, mx = bbox()
    s = (height / (mx.z - mn.z)) if height else 1.0
    if max_size:
        s = max_size / max(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z)
    tf = Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Rotation(rot_x, 4, "X") @ Matrix.Scale(s, 4)
    for r in roots:
        r.matrix_world = tf @ r.matrix_world
    bpy.context.view_layer.update()
    mn, mx = bbox()
    off = Vector((target[0] - (mn.x + mx.x) / 2, target[1] - (mn.y + mx.y) / 2, target[2] - mn.z))
    for r in roots:
        r.location += off
    bpy.context.view_layer.update()
    return objs, bbox()


# ================================================================ ROOM
plane("floor", 6, 6, (0, 0, 0), textured("floor", "brown_planks_05", 4, tint=(0.35, 0.3, 0.28)))
walls = textured("walls", "brushed_concrete", 3, tint=(0.09, 0.09, 0.1))
plane("wall_back", 6, 2.7, (0, 2.0, 1.35), walls, rot=(math.radians(90), 0, 0))
plane("wall_left", 6, 2.7, (-2.0, 0, 1.35), walls, rot=(math.radians(90), 0, math.radians(90)))
plane("ceiling", 6, 6, (0, 0, 2.7), pbr("ceiling", (0.05, 0.05, 0.05), 0.9), rot=(math.radians(180), 0, 0))

# cove LEDs: orange along the top of the back wall, violet along the left wall
box("cove_back", (4.0, 0.02, 0.02), (0, 1.98, 2.62), M_LED_O, bev=0)
box("cove_left", (0.02, 4.0, 0.02), (-1.98, 0, 2.62), M_LED_V, bev=0)

# ================================================================ DESK
TOP = 0.75
box("desk_top", (1.6, 0.75, 0.035), (0, 1.55, TOP - 0.0175), M_DESK, bev=0.006)
for x in (-0.74, 0.74):
    box(f"desk_leg_{x}", (0.05, 0.65, 0.715), (x, 1.55, (TOP - 0.035) / 2), M_METAL, bev=0.003)
box("desk_led", (1.5, 0.01, 0.01), (0, 1.9, TOP - 0.04), M_LED_O, bev=0)   # under-desk glow
props.desk_mat(col, PM, (0.08, 1.42, TOP), (0.9, 0.36))

# ---- monitor
MW, MH = 0.62, 0.35
mz = TOP + 0.13 + MH / 2
props.monitor_shell(col, PM, (0, 1.788, mz), MW, MH, TOP)
plane("monitor_screen", MW, MH, (0, 1.784, mz),
      screen("monitor_img", os.path.join(SHOTS, MONITOR_IMG), 1.6), rot=(math.radians(90), 0, 0))
plane("monitor_halo", MW * 0.8, MH * 0.7, (0, 1.82, mz), M_LED_V, rot=(math.radians(-90), 0, 0))  # bias light on the wall

# ---- PC tower: real BlenderKit "Gaming Computer Case" (old procedural box kept in git history)
USE_REAL_PC = True
if USE_REAL_PC:
    import_model("bk:pc_case", (-0.6, 1.66, TOP), rot_z=math.radians(PC_ROT), height=0.46)
else:
    px, py = -0.6, 1.62
    box("pc_case", (0.22, 0.44, 0.46), (px, py, TOP + 0.23), M_BLACK, bev=0.006)
    plane("pc_glass", 0.4, 0.42, (px + 0.111, py, TOP + 0.23), M_GLASS, rot=(math.radians(90), 0, math.radians(90)))
    for i, z in enumerate((0.33, 0.18)):
        ring(f"pc_fan_{i}", 0.055, 0.006, (px + 0.1, py + 0.12, TOP + z), M_LED_O if i == 0 else M_LED_V,
             rot=(0, math.radians(90), 0))
    box("pc_inner_glow", (0.005, 0.36, 0.38), (px + 0.09, py, TOP + 0.23), glow("pc_inner", ORANGE, 6), bev=0)

# ---- keyboard + mouse
KB_X, KB_Y = 0.04, 1.42
props.keyboard(col, PM, (KB_X, KB_Y, TOP + 0.003), rot_z=math.radians(-2))
import_model("bk:mouse", (0.4, 1.41, TOP + 0.003), rot_z=math.radians(MOUSE_ROT), max_size=0.125)
# cables: keyboard and mouse run back over the desk edge; monitor power drops behind
props.cable(col, "kb_cable", [(KB_X - 0.05, KB_Y + 0.075, TOP + 0.012), (KB_X - 0.07, 1.6, TOP + 0.004),
                              (-0.12, 1.85, TOP + 0.003), (-0.16, 1.93, TOP - 0.02), (-0.18, 1.95, TOP - 0.4)], PM["cable"])
props.cable(col, "mouse_cable", [(0.4, 1.473, TOP + 0.01), (0.41, 1.56, TOP + 0.005), (0.3, 1.74, TOP + 0.003),
                                 (0.22, 1.93, TOP), (0.2, 1.95, TOP - 0.4)], PM["cable"], radius=0.0016)
props.cable(col, "mon_cable", [(0.0, 1.84, mz - 0.08), (0.02, 1.9, TOP + 0.05), (0.05, 1.94, TOP + 0.002),
                               (0.06, 1.97, TOP - 0.3)], PM["cable"], radius=0.0028)
props.mug(col, PM, (0.34, 1.7, TOP))

# ---- THE HERO: phone running GamepadOS, on a small stand, landscape, tilted toward the camera
ph = bpy.data.objects.new("phone_rig", None)
col.objects.link(ph)
ph.location = (-0.2, 1.3, TOP + 0.052)
ph.rotation_euler = (math.radians(-25), 0, math.radians(32))   # leans back 25 deg, turned toward the camera
body = box("phone_body", (0.165, 0.0085, 0.077), (0, 0, 0), M_BLACK, bev=0.008)
scr = plane("phone_screen", 0.148, 0.0705, (0, -0.0044, 0),
            screen("phone_img", os.path.join(SHOTS, "controller.png"), 2.2), rot=(math.radians(90), 0, 0))
for o in (body, scr):
    o.parent = ph
box("phone_stand", (0.1, 0.07, 0.01), (-0.19, 1.32, TOP + 0.005), M_METAL, rot=(0, 0, math.radians(32)))
box("phone_stand_back", (0.08, 0.008, 0.07), (-0.185, 1.32, TOP + 0.04), M_METAL, rot=(math.radians(-25), 0, math.radians(32)))

# ---- neon sign on the back wall
cu = bpy.data.curves.new("neon_text", "FONT")
cu.body = "ANEKBIT LABS"
cu.align_x = "CENTER"
cu.size = 0.16
cu.extrude = 0.006
neon = bpy.data.objects.new("neon_sign", cu)
neon.location = (0, 1.985, 1.62)
neon.rotation_euler = (math.radians(90), 0, 0)
cu.materials.append(M_NEON)
col.objects.link(neon)

# ================================================================ CHAIR (procedural gaming chair)
USE_CHAIR = False        # procedural chair looked fake; wait for a real model
cx, cy, rz = 1.02, 1.32, math.radians(-35)
chair = bpy.data.objects.new("chair_rig", None)
col.objects.link(chair)
chair.location = (cx, cy, 0)
chair.rotation_euler = (0, 0, rz)
parts = [
    box("chair_seat", (0.52, 0.5, 0.09), (0, 0, 0.48), M_LEATHER, bev=0.025),
    box("chair_back", (0.5, 0.1, 0.78), (0, -0.25, 0.92), M_LEATHER, rot=(math.radians(-12), 0, 0), bev=0.03),
    box("chair_stripe", (0.08, 0.104, 0.6), (0, -0.25, 0.9), M_ACCENT, rot=(math.radians(-12), 0, 0), bev=0.01),
    box("chair_head", (0.3, 0.08, 0.12), (0, -0.33, 1.25), M_LEATHER, rot=(math.radians(-12), 0, 0), bev=0.03),
    box("chair_arm_l", (0.06, 0.32, 0.03), (-0.3, 0.02, 0.68), M_PLASTIC, bev=0.01),
    box("chair_arm_r", (0.06, 0.32, 0.03), (0.3, 0.02, 0.68), M_PLASTIC, bev=0.01),
    box("chair_arm_lp", (0.03, 0.03, 0.2), (-0.3, 0.0, 0.56), M_METAL),
    box("chair_arm_rp", (0.03, 0.03, 0.2), (0.3, 0.0, 0.56), M_METAL),
    cyl("chair_gas", 0.025, 0.36, (0, 0, 0.26), M_METAL),
]
for i in range(5):
    a = math.radians(90 + i * 72)
    parts.append(box(f"chair_leg_{i}", (0.3, 0.04, 0.03), (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.07), M_PLASTIC,
                     rot=(0, 0, a), bev=0.008))
    parts.append(cyl(f"chair_wheel_{i}", 0.025, 0.03, (math.cos(a) * 0.29, math.sin(a) * 0.29, 0.03), M_BLACK,
                     rot=(math.radians(90), 0, a)))
for p in parts:
    p.parent = chair
if not USE_CHAIR:
    for p in parts + [chair]:
        bpy.data.objects.remove(p, do_unlink=True)

# ================================================================ Poly Haven props
import_model("desk_lamp_arm_01", (0.66, 1.78, TOP), rot_z=math.radians(200), height=0.5)
import_model("bk:headset_stand", (0.62, 1.64, TOP), rot_z=math.radians(HS_ROT), height=0.3)
import_model("potted_plant_02", (-1.05, 1.55, 0), height=0.9)
_, (smn, smx) = import_model("steel_frame_shelves_02", (-1.65, 1.72, 0), rot_z=0, height=1.9)
import_model("gamepad", (-1.65, 1.6, smx.z), rot_z=math.radians(30), height=0.06)
import_model("bk:chair_gaming", (CHAIR_XY[0], CHAIR_XY[1], 0), rot_z=math.radians(CHAIR_ROT), height=1.25)
# ---- the player: BlenderKit "Luke", already posed looking at a phone; his phone shows GamepadOS
if USE_PLAYER:
    luke, _ = import_model("bk:character_luke", (PLAYER_XY[0], PLAYER_XY[1], 0), rot_z=math.radians(PLAYER_ROT),
                           height=1.76)
    for o in luke:
        if o.type == "MESH":
            for i, m in enumerate(o.data.materials):
                if m and m.name.startswith("PhoneLight"):
                    uvl = o.data.uv_layers.active.data
                    uvs = [uvl[li].uv for p in o.data.polygons if p.material_index == i for li in p.loop_indices]
                    rect = (min(u.x for u in uvs), min(u.y for u in uvs), max(u.x for u in uvs), max(u.y for u in uvs))
                    if PHONE_FLIP:   # the model's screen UVs run upside down: swap ends = 180-degree turn
                        rect = (rect[2], rect[3], rect[0], rect[1])
                    print("PHONE_UV", [round(r, 4) for r in rect])
                    o.data.materials[i] = screen("luke_phone_img", os.path.join(SHOTS, PHONE_IMG), 2.5,
                                                 uv_rect=rect, rotate=PHONE_UV_ROT)
                    pts = [o.matrix_world @ o.data.vertices[v].co for p in o.data.polygons if p.material_index == i
                           for v in p.vertices]
                    PHONE_CENTER = sum(pts, Vector()) / len(pts)
    print("PHONE_CENTER", PHONE_CENTER)

# ================================================================ LIGHT
lt = bpy.data.lights.new("ceiling_soft", "AREA")
lt.size = 2.0
lt.energy = 120
lt.color = srgb("#ffd9b8")
lo = bpy.data.objects.new("ceiling_soft", lt)
lo.location = (0.3, 0.6, 2.6)
col.objects.link(lo)

key = bpy.data.lights.new("phone_kicker", "AREA")   # small soft light to sculpt the phone and keyboard
key.size = 0.6
key.energy = 25
key.color = srgb("#ffb27a")
ko = bpy.data.objects.new("phone_kicker", key)
ko.location = (0.6, 0.9, 1.4)
ko.rotation_euler = (math.radians(55), 0, math.radians(130))
col.objects.link(ko)

world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.004, 0.006, 1)
scene.world = world

# ================================================================ CAMERA
cam_d = bpy.data.cameras.new("cam")
cam_d.lens = 30
cam = bpy.data.objects.new("cam", cam_d)
cam.location = (1.25, -0.75, 1.3)
col.objects.link(cam)
tgt = bpy.data.objects.new("cam_target", None)
tgt.location = (-0.2, 1.5, 1.12)
col.objects.link(tgt)
tc = cam.constraints.new("TRACK_TO")
tc.target = tgt
tc.track_axis = "TRACK_NEGATIVE_Z"
tc.up_axis = "UP_Y"
cam_d.dof.use_dof = True
cam_d.dof.focus_object = ph
cam_d.dof.aperture_fstop = 4.0
if SHOT == "close":       # product-style close-up of keyboard, mouse and phone
    cam_d.lens = 50
    cam.location = (0.5, 1.0, 0.99)
    tgt.location = (0.1, 1.43, 0.78)
    cam_d.dof.focus_object = None
    cam_d.dof.focus_distance = (Vector(cam.location) - Vector((0.05, 1.42, 0.78))).length
    cam_d.dof.aperture_fstop = 2.8
if SHOT == "ots" and PHONE_CENTER is not None:   # over the player's right shoulder: phone screen + monitor
    cam_d.lens = 35
    cam.location = PHONE_CENTER + Vector((0.34, -0.30, 0.30))
    tgt.location = PHONE_CENTER + Vector((-0.02, 0.40, -0.03))
    cam_d.dof.focus_object = None
    cam_d.dof.focus_distance = (Vector(cam.location) - PHONE_CENTER).length
    cam_d.dof.aperture_fstop = 2.8
scene.camera = cam

# ================================================================ RENDER
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for dev_type in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = dev_type
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == dev_type]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == dev_type
            scene.cycles.device = "GPU"
            print("render device:", dev_type, [d.name for d in gpus])
            break
    except Exception as e:  # noqa: BLE001
        print("no", dev_type, e)
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 8
scene.render.resolution_x, scene.render.resolution_y = RES
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
for look in ("AgX - Punchy", "Punchy"):
    try:
        scene.view_settings.look = look
        break
    except TypeError:
        pass
scene.view_settings.exposure = 0.6
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = OUT

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(E_STUDIO, "scenes", "gaming_room.blend"))
bpy.ops.render.render(write_still=True)
print("WROTE", OUT)
