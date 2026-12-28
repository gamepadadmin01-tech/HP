"""Loopi's studio handset. Blender coordinates: X right, Z up, front faces -Y.

No modifiers, external assets or shader node dependencies. Each material is
batched into a single mesh with positions in the handset's local coordinates.
SCREEN is a planar UV-mapped 1080:2340 display, ready for the live artwork.
"""

from math import sin, cos, pi
import bpy


def make_phone():
    scene = bpy.context.scene
    root = bpy.data.objects.new('Phone', None)
    scene.collection.objects.link(root)
    root.empty_display_size = 0.25
    batches = {}

    def finish(name, rgb, metal=0.0, rough=0.32):
        label = 'Phone · ' + name if name != 'SCREEN' else name
        mat = bpy.data.materials.get(label) or bpy.data.materials.new(label)
        mat.diffuse_color = (*rgb, 1.0)
        mat.metallic = metal
        mat.roughness = rough
        batches[mat] = ([], [])
        return mat

    rail = finish('Brushed lavender', (.56, .484, .742), .84, .295)
    bevel = finish('Diamond cut', (.875, .806, .985), .96, .107)
    alloy = finish('Lilac hardware', (.435, .357, .647), .81, .215)
    cover = finish('Frosted orchid', (.66, .548, .897), .18, .36)
    seal = finish('Gasket', (.039, .027, .067), .18, .49)
    antenna = finish('Antenna', (.272, .204, .394), .08, .43)
    graphite = finish('Graphite', (.041, .035, .064), .73, .23)
    dark = finish('Port recess', (.003, .002, .007), .05, .66)
    glass = finish('Black glass', (.006, .004, .013), .19, .106)
    ring = finish('Lens coating', (.023, .033, .089), .59, .157)
    iris = finish('Indigo', (.025, .012, .058), .33, .076)
    flare = finish('Cobalt', (.056, .13, .332), .68, .185)
    gleam = finish('Ice', (.402, .586, .895), .51, .164)
    porcelain = finish('Flash', (.995, .884, .657), .085, .38)
    cream = finish('Diffuser', (.843, .686, .465), .24, .30)
    foil = finish('Sprout', (.92, .829, .986), .78, .14)
    screen = finish('SCREEN', (1., 1., 1.), 0., .1)

    def outline(x, z, r, n):
        """Rounded rectangle (half extents), CCW in the front view."""
        points = []
        # Capsules and circular profiles share this contour. Skip their
        # zero-length straight edges so the exported triangles stay valid.
        for q, (i, j) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for k in range(n + (int(x > r + 1e-8) if q % 2 == 0 else int(z > r + 1e-8))):
                a = (q + k / n) * pi / 2
                points.append(((x-r)*i + cos(a)*r, (z-r)*j + sin(a)*r))
        return points

    def orient(x, z, h, side):
        if side == 'front': return x, -h, z
        if side == 'back': return -x, h, z
        if side == 'right': return h, x, z
        if side == 'left': return -h, -x, z
        if side == 'top': return x, z, h
        if side == 'bottom': return x, -z, -h
        raise ValueError(side)

    def loft(mat, center, layers, side='front', caps=False, turn=0.):
        """Each layer contains a planar contour and its height along the normal."""
        vertices, faces = batches[mat]
        cx, cy, cz = center
        c, s = cos(turn), sin(turn)
        start = previous = len(vertices)
        for contour, h in layers:
            row = len(vertices)
            for u, v in contour:
                x, y, z = orient(u*c-v*s, v*c+u*s, h, side)
                vertices.append((cx+x, cy+y, cz+z))
            n = len(contour)
            if row > start:
                assert row-previous == n
                for i in range(n):
                    j = (i+1) % n
                    faces.append((previous+i, previous+j, row+j, row+i))
            previous = row
        if caps:
            # A disconnected planar cap avoids smearing the edge normals
            # across the glass. The display itself uses a plain triangle fan.
            for first, reverse in [(start, True), (row, False)]:
                if row == start and reverse:
                    continue
                ri = first
                if row != start:
                    ri = len(vertices)
                    vertices.extend(vertices[first:first+n])
                mid = len(vertices)
                vertices.append(tuple(sum(v[d] for v in vertices[ri:mid])/n for d in range(3)))
                for i in range(n):
                    a, b = ri+i, ri+(i+1) % n
                    faces.append((mid, b, a) if reverse else (mid, a, b))

    def rim(mat, center, x, z, radius, profile, side='front', n=12, caps=False):
        layers = [(outline(x-d, z-d, radius-d, n), h) for h, d in profile]
        loft(mat, center, layers, side, caps)

    def disc(mat, center, profile, side='back', n=56, caps=False):
        layers = [([(r*cos(i*2*pi/n), r*sin(i*2*pi/n)) for i in range(n)], h)
                  for h, r in profile]
        loft(mat, center, layers, side, caps)

    # A broad satin rail bordered by two glints and narrow shadow gaps.
    # All three quarters share the same corner centers.
    origin = (0, 0, 0)
    edge = (origin, 1., 2.10, .295)
    rim(rail, *edge, [(-.090,.006),(-.086,.0025),(-.081,.0005),(-.076,0),
                      (.076,0),(.081,.0005),(.086,.0025),(.090,.006)], n=25)
    rim(bevel, *edge, [(-.101,.024),(-.099,.017),(-.090,.006)], n=25)
    rim(bevel, *edge, [(.090,.006),(.098,.016),(.099,.022)], n=25)
    rim(seal, *edge, [(-.106,.031),(-.101,.024)], n=25)
    rim(seal, *edge, [(.099,.022),(.102,.027)], n=25)
    rim(cover, *edge, [(-.110,.052),(-.1097,.043),(-.108,.036),(-.106,.031)], n=25, caps=True)
    # Keep the bezel open behind the screen to avoid nearly coplanar
    # surfaces during the wide product shot.
    rim(glass, *edge, [(.102,.027),(.107,.029),(.112,.033),(.114,.038),
                      (.1148,.044),(.1148,.060)], n=25)
    w = .943
    rim(screen, origin, w, w*2340/1080, .238, [(.115,0)], n=28, caps=True)

    # Earpiece slit in the glass border above the displayed area.
    rim(dark, (0,0,2.0545), .138,.0054,.0054, [(.1151,0)], n=6, caps=True)
    for i in range(-8,9):
        disc(graphite, (i*.015,0,2.0545), [(.1153,.0027)], side='front', n=8, caps=True)

    # Ceramic antenna dividers on both rails, wrapping into the eased edges.
    for sign in (-1,1):
        for z in [-1.575,1.58]:
            verts, faces = batches[antenna]
            base = len(verts)
            for y, inset in [(-.096,.013),(-.090,.0055),(-.086,.002),(-.081,0),
                             (-.076,-.0004),(.076,-.0004),(.081,0),(.086,.002),
                             (.090,.0055),(.095,.0115)]:
                verts.extend([(sign*(1-inset),y,z-.012),(sign*(1-inset),y,z+.012)])
                n = len(verts)
                if n > base+2:
                    f = (n-4,n-2,n-1,n-3)
                    faces.append(f if sign>0 else f[::-1])

    for side, z, length in [('right', .753, .334), ('right', .075, .168),
                            ('left', .947, .107)]:
        o = (0,0,z)
        rim(seal,o,.039,length+.006,.039,[(1.0005,0),(1.002,.001)], side, 7, True)
        rim(bevel,o,.031,length,.031,[(1.002,0),(1.015,0),(1.019,.002),(1.022,.006)],side,8)
        rim(alloy,o,.025,length-.006,.025,[(1.022,0),(1.023,.004)], side,8,True)

    # Port details for the low-angle product reveal.
    rim(graphite,origin,.132,.044,.044,[(2.1005,0),(2.101,.004)], 'bottom',9,True)
    rim(dark,origin,.126,.038,.038,[(2.1014,0)], 'bottom',9,True)
    rim(alloy,origin,.086,.008,.008,[(2.1019,0)],'bottom',6,True)
    for i in range(6):
        disc(dark,(.283+i*.061,0,0),[(2.1005,.018)],'bottom',18,True)
    disc(dark,(-.25,0,0),[(2.1005,.012)],'bottom',18,True)
    disc(dark,(.32,0,0),[(2.1005,.013)],'top',18,True)
    rim(graphite,(-.51,0,0),.156,.041,.024,[(2.1005,0),(2.1005,.004)],'bottom',6)
    disc(dark,(-.399,0,0),[(2.1008,.012)],'bottom',18,True)

    # Camera stacks: machined housing, polished rims, recessed baffles,
    # slightly convex coated glass and a tiny glint under each lens.
    for z, size in [(1.686,.985),(1.184,1.025),(.682,.95)]:
        o = (.649,0,z)
        def lens(mat, *profile, caps=False, n=80):
            disc(mat,o,[(h,r*size) for h,r in profile],n=n,caps=caps)
        lens(seal,(.1101,.228),(.113,.222),(.118,.219))
        lens(alloy,(.118,.219),(.125,.215),(.166,.215),(.172,.212))
        lens(bevel,(.172,.212),(.178,.207),(.179,.201),(.179,.195))
        lens(graphite,(.179,.195),(.178,.189),(.176,.185),(.176,.168))
        lens(glass,(.176,.168),(.177,.119))
        lens(ring,(.177,.119),(.177,.111),(.173,.108),(.173,.100))
        lens(graphite,(.173,.100),(.172,.094),(.171,.090))
        lens(iris,(.171,.090),(.176,.071),(.178,.062))
        lens(ring,(.178,.062),(.180,.053))
        lens(glass,(.180,.053),(.182,.032),(.1824,.014),caps=True)
        for color,xoff,zoff,r in [(flare,.041,.037,.016),(gleam,.048,.040,.0065),
                                  (flare,-.033,-.025,.009)]:
            disc(color,(o[0]+xoff,0,z+zoff),[(.1826 if color==flare else .183,r)],n=18,caps=True)

    strobe=(.236,0,1.56)
    disc(alloy, strobe, [(.1101,.098),(.115,.092),(.116,.086)],n=42)
    disc(cream, strobe, [(.116,.086),(.117,.067)],n=42)
    disc(porcelain, strobe, [(.117,.067),(.118,.050)],n=42,caps=True)
    disc(graphite, (.236,0,1.311), [(.1102,.038),(.114,.033)],n=32)
    disc(glass, (.236,0,1.311), [(.114,.033),(.115,.026)],n=32,caps=True)

    # A small stamped sprout motif on the satin back.
    for sign in (-1,1):
        length=.184 if sign>0 else .15
        layers=[]
        for k, h in [(1,.1102),(.964,.1126),(.88,.1135),(.58,.115)]:
            pts=[]
            for j in range(48):
                a=j*2*pi/48
                pts.append((length*k*cos(a), length*.504*k*sin(a)*(.76+.24*abs(sin(a)))))
            layers.append((pts,h))
        loft(foil,(-sign*length*.87,0,length*.52),layers,'back',True,
             turn=sign*(.56 if sign>0 else .48))
    rim(foil,(0,0,-.072),.024,.107,.024,[(.1101,0),(.113,.003),(.114,.006)],'back',8,True)

    for material, (verts, faces) in batches.items():
        if not verts: continue
        mesh=bpy.data.meshes.new(material.name)
        mesh.from_pydata(verts,[],faces)
        mesh.materials.append(material)
        for polygon in mesh.polygons:
            polygon.use_smooth=True
        if material==screen:
            uv=mesh.uv_layers.new(name='Display UV')
            for i,loop in enumerate(mesh.loops):
                x,_,z=mesh.vertices[loop.vertex_index].co
                uv.data[i].uv=(min(1.,max(0.,x/(2*w)+.5)), min(1.,max(0.,z/(2*w*2340/1080)+.5)))
        mesh.update()
        obj=bpy.data.objects.new(material.name,mesh)
        scene.collection.objects.link(obj)
        obj.parent=root
    return root
