"""Detailed desk props for the Anekbit gaming room: keyboard (every key), mouse, monitor shell, cables, mat, mug.

All sizes in metres. Each builder takes the collection to link into and a dict of materials.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

U = 0.01905  # one keyboard unit (19.05 mm)


# ---------------------------------------------------------------- helpers
def _obj(name, bm, mat, col, smooth=False, mats=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
    for m in (mats or [mat]):
        if m:
            me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def _bevel(ob, w, segs=3, harden=True):
    md = ob.modifiers.new("bevel", "BEVEL")
    md.width = w
    md.segments = segs
    md.limit_method = "ANGLE"
    md.harden_normals = harden
    return ob


def _cube(bm, size, loc=(0, 0, 0), top_inset=None):
    """Add a box (bottom at loc.z) into an existing bmesh. top_inset=(ix, iy_front, iy_back) tapers the top face."""
    r = bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in r["verts"]:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z = (v.co.z + 0.5) * sz
        if top_inset and v.co.z > sz / 2:
            ix, iyf, iyb = top_inset
            v.co.x = math.copysign(sx / 2 - ix, v.co.x)
            v.co.y = (sy / 2 - iyb) if v.co.y > 0 else -(sy / 2 - iyf)
        v.co += Vector(loc)
    return r["verts"]


def _parent(children, parent):
    for c in children:
        c.parent = parent


# ---------------------------------------------------------------- keyboard
_ROWS = [  # (label or None for a gap, width in units)
    [("Esc", 1), (None, 1), ("F1", 1), ("F2", 1), ("F3", 1), ("F4", 1), (None, .5), ("F5", 1), ("F6", 1), ("F7", 1),
     ("F8", 1), (None, .5), ("F9", 1), ("F10", 1), ("F11", 1), ("F12", 1), (None, .25), ("PrtSc", 1), ("ScrLk", 1),
     ("Pause", 1)],
    [("`", 1)] + [(c, 1) for c in "1234567890-="] + [("Back", 2), (None, .25), ("Ins", 1), ("Home", 1), ("PgUp", 1)],
    [("Tab", 1.5)] + [(c, 1) for c in "QWERTYUIOP[]"] + [("\\", 1.5), (None, .25), ("Del", 1), ("End", 1), ("PgDn", 1)],
    [("Caps", 1.75)] + [(c, 1) for c in "ASDFGHJKL;'"] + [("Enter", 2.25)],
    [("Shift", 2.25)] + [(c, 1) for c in "ZXCVBNM,./"] + [("Shift", 2.75), (None, 1.25), ("^", 1)],
    [("Ctrl", 1.25), ("Win", 1.25), ("Alt", 1.25), ("", 6.25), ("Alt", 1.25), ("Fn", 1.25), ("Menu", 1.25),
     ("Ctrl", 1.25), (None, .25), ("<", 1), ("v", 1), (">", 1)],
]
_ROW_H = [0.0100, 0.0112, 0.0104, 0.0098, 0.0101, 0.0103]   # OEM-style sculpted row heights
_ROW_TILT = [-7, -4, -1, 1.5, 4, 6]                         # degrees, sculpted profile


def keyboard(col, m, loc, rot_z=0.0, tilt_deg=3.0):
    """Tenkeyless mechanical keyboard. Returns the root empty. m needs: case, keycap, switch, legend, underglow."""
    root = bpy.data.objects.new("keyboard_rig", None)
    col.objects.link(root)
    width_u, rows = 18.25, len(_ROWS)
    margin = 0.011
    depth = (rows + 0.5) * U + 2 * margin
    width = width_u * U + 2 * margin
    case_h = 0.016

    # case: wedge (taller at the back)
    bm = bmesh.new()
    vs = _cube(bm, (width, depth, case_h))
    for v in vs:
        if v.co.z > case_h / 2 and v.co.y > 0:
            v.co.z += 0.006
    case = _bevel(_obj("kb_case", bm, m["case"], col, smooth=True), 0.003, 4)

    keys_bm, sw_bm = bmesh.new(), bmesh.new()
    legends = []
    for r, row in enumerate(_ROWS):
        y_u = (rows - 1 - r) + (0.5 if r == 0 else 0)          # F-row sits half a unit further back
        y = -depth / 2 + margin + (y_u + 0.5) * U
        slope = 0.006 * (y + depth / 2) / depth                 # follows the wedge
        x_u = 0.0
        for label, w in row:
            if label is None:
                x_u += w
                continue
            cx = -width / 2 + margin + (x_u + w / 2) * U
            x_u += w
            base_z = case_h + slope + 0.0045                   # keycap floats above the plate (switch visible)
            kw, kd, kh = w * U - 0.0016, U - 0.0016, _ROW_H[r]
            vs = _cube(keys_bm, (kw, kd, kh), (cx, y, base_z), top_inset=(0.0021, 0.0034, 0.0016))
            pivot = Vector((cx, y, base_z))
            bmesh.ops.rotate(keys_bm, verts=vs, cent=pivot, matrix=Matrix.Rotation(math.radians(_ROW_TILT[r]), 3, "X"))
            _cube(sw_bm, (0.014, 0.014, 0.0048), (cx, y, case_h + slope))   # RGB switch: glows between the caps
            if label:
                cu = bpy.data.curves.new(f"lg_{r}_{label}", "FONT")
                cu.body = label
                cu.size = 0.0058 if len(label) == 1 else 0.0032
                cu.align_x, cu.align_y = "CENTER", "CENTER"
                cu.materials.append(m["legend"])
                lo = bpy.data.objects.new(f"legend_{r}_{label}", cu)
                # centre of the (tapered, tilted) top face, 0.15 mm above it
                rot = Matrix.Rotation(math.radians(_ROW_TILT[r]), 3, "X")
                lo.location = pivot + rot @ Vector((0, 0.0009, kh + 0.00015))
                lo.rotation_euler = (math.radians(_ROW_TILT[r]), 0, 0)
                col.objects.link(lo)
                legends.append(lo)
    keys = _bevel(_obj("kb_keycaps", keys_bm, m["keycap"], col, smooth=True), 0.0011, 3)
    switches = _obj("kb_switches", sw_bm, m["switch"], col)
    _parent([case, keys, switches] + legends, root)
    root.location = loc
    root.rotation_euler = (math.radians(tilt_deg), 0, rot_z)
    return root, (width, depth)


# ---------------------------------------------------------------- mouse
def mouse(col, m, loc, rot_z=0.0):
    """Ergonomic gaming mouse. m needs: mouse_shell, mouse_wheel, logo."""
    root = bpy.data.objects.new("mouse_rig", None)
    col.objects.link(root)
    a, b, c = 0.032, 0.062, 0.040          # half width, half length, height
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co
        hump = 0.62 + 0.5 * max(-1.0, min(1.0, -y))       # tallest toward the palm (back, -y)
        hump = max(0.55, min(1.08, hump))
        nx = x * a * (1 - 0.13 * max(0.0, y))             # narrower front
        ny = y * b
        nz = max(z, -0.05) * c * (hump if z > 0 else 0.15)
        v.co = Vector((nx, ny, nz))
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= zmin
    shell = _obj("mouse_shell", bm, m["mouse_shell"], col, smooth=True)
    sub = shell.modifiers.new("smooth", "SUBSURF")
    sub.levels = sub.render_levels = 1

    # button split groove + scroll wheel
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=0.0095, radius2=0.0095, depth=0.0075)
    wheel = _obj("mouse_wheel", bm, m["mouse_wheel"], col, smooth=True)
    wheel.location = (0, 0.03, 0.0165)
    wheel.rotation_euler = (0, math.radians(90), 0)
    groove = _obj_box("mouse_groove", (0.0009, 0.05, 0.004), (0, 0.035, 0.0215), m["mouse_wheel"], col,
                      rot=(math.radians(-17), 0, 0))
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=0.0055)
    logo = _obj("mouse_logo", bm, m["logo"], col)
    logo.location = (0, -0.028, 0.0402)
    logo.rotation_euler = (math.radians(12), 0, 0)
    _parent([shell, wheel, groove, logo], root)
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    return root


def _obj_box(name, size, loc, mat, col, rot=(0, 0, 0)):
    bm = bmesh.new()
    _cube(bm, size, (0, 0, -size[2] / 2))
    ob = _obj(name, bm, mat, col)
    ob.location, ob.rotation_euler = loc, rot
    return ob


# ---------------------------------------------------------------- monitor
def monitor_shell(col, m, center, mw, mh, desk_z):
    """Thin-bezel monitor body, rounded back housing and a V-shaped stand. center = middle of the screen."""
    cx, cy, cz = center
    parts = []
    bez = _bevel(_obj_box("mon_bezel", (mw + 0.007, 0.009, mh + 0.007), (cx, cy + 0.0045, cz), m["mon_plastic"], col),
                 0.002)
    chin = _bevel(_obj_box("mon_chin", (mw + 0.007, 0.011, 0.012), (cx, cy + 0.0055, cz - mh / 2 - 0.006),
                           m["mon_plastic"], col), 0.002)
    back = _bevel(_obj_box("mon_back", (mw * 0.62, 0.045, mh * 0.6), (cx, cy + 0.03, cz - 0.01), m["mon_plastic"], col),
                  0.018, 5)
    neck = _bevel(_obj_box("mon_neck", (0.045, 0.022, cz - desk_z - 0.02), (cx, cy + 0.07, (cz + desk_z) / 2 - 0.02),
                           m["mon_metal"], col, rot=(math.radians(-8), 0, 0)), 0.004)
    parts += [bez, chin, back, neck]
    for s in (-1, 1):   # V-shaped feet
        foot = _bevel(_obj_box(f"mon_foot_{s}", (0.03, 0.2, 0.008), (cx + s * 0.06, cy + 0.02, desk_z + 0.004),
                               m["mon_metal"], col, rot=(0, 0, math.radians(s * 28))), 0.003)
        parts.append(foot)
    return parts


# ---------------------------------------------------------------- cables, mat, mug
def cable(col, name, pts, mat, radius=0.0019):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu)
    col.objects.link(ob)
    return ob


def desk_mat(col, m, center, size):
    w, d = size
    cx, cy, z = center
    top = _bevel(_obj_box("mat_top", (w, d, 0.003), (cx, cy, z + 0.0015), m["mat"], col), 0.0012, 2)
    rim = _bevel(_obj_box("mat_stitch", (w + 0.003, d + 0.003, 0.0026), (cx, cy, z + 0.0013), m["stitch"], col), 0.001, 2)
    return [top, rim]


def mug(col, m, loc):
    cx, cy, z = loc
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=0.04, radius2=0.042, depth=0.095)
    top = [f for f in bm.faces if all(v.co.z > 0.04 for v in f.verts)]
    bmesh.ops.delete(bm, geom=top, context="FACES_ONLY")          # open top, so it is a cup
    body = _obj("mug_body", bm, m["ceramic"], col, smooth=True)
    body.location = (cx, cy, z + 0.0475)
    sol = body.modifiers.new("shell", "SOLIDIFY")
    sol.thickness = 0.004
    _bevel(body, 0.0015, 2, harden=False)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=0.036, radius2=0.036, depth=0.002)
    coffee = _obj("mug_coffee", bm, m["coffee"], col, smooth=True)
    coffee.location = (cx, cy, z + 0.08)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.025, minor_radius=0.0055, major_segments=40, minor_segments=12,
                                     location=(cx + 0.045, cy, z + 0.05), rotation=(math.radians(90), 0, 0))
    handle = bpy.context.active_object
    handle.name = "mug_handle"
    handle.data.materials.append(m["ceramic"])
    return [body, coffee, handle]
