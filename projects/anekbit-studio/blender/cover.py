"""Cover stills for video 01: the room, phone and lights of day.py, with a closer camera and the phone big in front.
blender -b --factory-startup --python cover.py -- day <out dir> <WxH> <samples> <shots: pad,cam> <feed dir>"""
import os, sys
a_ = sys.argv[sys.argv.index("--") + 1:]; SHOTS = a_[4].split(","); FD = a_[5]
sys.argv = sys.argv[:sys.argv.index("--") + 1] + a_[:4] + ["1-1", "60", FD]
HERE_ = os.path.dirname(os.path.abspath(__file__)); s_ = open(HERE_ + "/day.py", encoding="utf8").read(); c_ = "os.makedirs(OUT, exist_ok=True)"; assert s_.count(c_) == 1
__file__ = HERE_ + "/day.py"; exec(compile(s_[:s_.index(c_)], "day", "exec")); os.makedirs(OUT, exist_ok=True)
sc.render.use_motion_blur = False
stand = [o for o in sc.objects if o.type == "MESH" and o.parent is None and abs(o.location.x - SX) < .02 and abs(o.location.y - SY) < .03 and o.location.z < SZ + .02 and max(o.dimensions) < .2 and o.name.startswith(("Cube", "Cylinder"))]
for e in sc.objects:
    if e.type == "EMPTY" and e.name.startswith("anthurium"):
        for o in e.children_recursive: o.hide_render = True
home = [o.location.copy() for o in stand]; print("stand", [o.name for o in stand])
# beat = time of day; feed = picture on the monitor; phone x,y,z + tilt; camera, look at; aperture; lamp/fill multiplier
CV = {"w": {"pad": dict(b=47, feed=1333, ph=(.015, -.42, .168), tilt=15, cam=(-.075, -.98, .33), look=(-.075, 0, .172), f=9, k=2.1),
            "cam": dict(b=15.5, feed=300, ph=(-.185, -.40, .150), cam=(-.10, -.98, .27), look=(-.10, 0, .205), f=11, k=1.0)},
      "v": {"pad": dict(b=47, feed=1333, ph=(0, -.52, .212), tilt=12, cam=(0, -1.08, .36), look=(0, 0, .285), f=10, k=2.1),
            "cam": dict(b=15.5, feed=300, ph=(0, -.56, .192), cam=(0, -1.08, .32), look=(0, 0, .285), f=11, k=1.0)}}["v" if V else "w"]
for n in SHOTS:
    c = CV[n]; b = c["b"]; frame(b); P = Vector(c["ph"]); rig.location = P; cam.location = c["cam"]; tgt.location = c["look"]
    rig.rotation_quaternion = Qx(LEAN) @ Qy(c["tilt"]) @ LAND if "tilt" in c else STAND
    dz = P - Vector((SX, SY, SZ)); 
    for o, h in zip(stand, home): o.hide_render = "tilt" in c; o.location = h + Vector((dz.x, dz.y, 0))
    cam_d.dof.focus_distance = (P - Vector(c["cam"])).length; cam_d.dof.aperture_fstop = c["f"]
    for l in (fill, lamp, glow): l.data.energy *= c["k"]
    MT.image = bpy.data.images.load(f"{FD}/{c['feed']:05d}.jpg"); T.image = TA[1 if b > 30 else 0]; SB.inputs["Emission Strength"].default_value = 1.0
    sc.render.filepath = f"{OUT}/{'v' if V else 'w'}-{n}.png"; sc.render.image_settings.file_format = "PNG"; bpy.ops.render.render(write_still=True)
