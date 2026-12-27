"""Models the silly cargo and photographs it for the menus.
blender -b -t 5 --factory-startup --python-exit-code 1 -P build.py      then: python ../../tools/pack_controls.py
Blender axes: x across the truck, -y towards the cab, z up. Each piece has its origin at the middle of its physics shape (src/sim/cargo.js)."""
import bpy, sys, os, math
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
C, D, O = bpy.context, bpy.data, bpy.ops
O.wm.read_factory_settings(use_empty=True)
def lin(h):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
def mat(name, color='#ffffff', metal=0, rough=.6, tex=None, double=False):
    m = D.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; b = n['Principled BSDF']; m.use_backface_culling = not double
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if tex: t = n.new('ShaderNodeTexImage'); t.image = D.images.load(os.path.join(HERE, tex)); m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    return m
M = dict(rind=mat('Rind', rough=.34, tex='rind.png'), flesh=mat('Flesh', rough=.42, tex='flesh.png'), cloth=mat('Cloth', rough=.92, tex='cloth.png'), wood=mat('Wood', '#5a3520', 0, .5), lacquer=mat('Lacquer', '#0c0c10', 0, .12),
         inner=mat('Inner', '#a8772c', .75, .35), ivory=mat('Ivory', '#f4efe2', 0, .35), brass=mat('Brass', '#d9a441', 1, .28), felt=mat('Felt', '#8e1f24', 0, .9), straw=mat('Straw', rough=.95, tex='straw.png'), twine=mat('Twine', '#c2502c', 0, .9), silk=mat('Silk', '#ffffff', 0, .7, double=True), silk2=mat('Silk2', '#e8372b', 0, .7, double=True), cord=mat('Cord', '#efe9da', 0, .9))

def give(o, m, smooth=True):
    o.data.materials.clear(); o.data.materials.append(M[m])
    for p in o.data.polygons: p.use_smooth = smooth
    return o
def bake(o):
    C.view_layer.objects.active = o; o.select_set(True)
    for m in list(o.modifiers): O.object.modifier_apply(modifier=m.name)
    O.object.transform_apply(location=True, rotation=True, scale=True); o.select_set(False); return o
def uvbox(o, s=1.0):
    uv = o.data.uv_layers.active or o.data.uv_layers.new()
    for p in o.data.polygons:
        n = [abs(v) for v in p.normal]; k = n.index(max(n))
        for i in p.loop_indices:
            c = o.data.vertices[o.data.loops[i].vertex_index].co; uv.data[i].uv = ((c.y, c.z) if k == 0 else (c.x, c.z) if k == 1 else (c.x, c.y)); uv.data[i].uv = uv.data[i].uv * s
    return o
def box(x, y, z, w, d, h, m, r=.03, seg=2, puff=0, rot=(0, 0, 0), uv=1.0):
    O.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); o = C.object; o.scale = (w, d, h); O.object.transform_apply(scale=True)
    if puff: # an upholstered cushion: more faces, swollen in the middle
        s = o.modifiers.new('s', 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.levels = 3; bake(o); H = (w / 2, d / 2, h / 2)
        for v in o.data.vertices:
            q = [v.co[i] / H[i] for i in range(3)]
            for i in range(3):
                if abs(abs(q[i]) - 1) < 1e-4: j, k = [n for n in range(3) if n != i]; v.co[i] += math.copysign(puff * (1 - q[j] ** 2) * (1 - q[k] ** 2), q[i])
            e = sorted(abs(c) for c in q)
            if e[1] > .99: v.co *= 1 - r * .6 # rounded off along the seams
            if e[0] > .99: v.co *= 1 - r * .8
    else: b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = seg; bake(o)
    give(o, m); uvbox(o, uv); o.rotation_euler = rot; o.location = (x, y, z); return bake(o)
def cyl(x, y, z, r, h, m, r2=None, n=10, rot=(0, 0, 0)):
    O.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, vertices=n, location=(x, y, z), rotation=rot); o = give(C.object, m); bake(o)
    for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4
    return o
def join(name, parts):
    O.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    C.view_layer.objects.active = parts[0]
    if len(parts) > 1: O.object.join()
    o = C.object; o.name = o.data.name = name; O.object.select_all(action='DESELECT'); return o
def outline(points, z, h, m, bevel=.012):
    c = D.curves.new('f', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = h / 2 - bevel; c.bevel_depth = bevel; c.bevel_resolution = 1
    s = c.splines.new('POLY'); s.points.add(len(points) - 1); s.use_cyclic_u = True
    for i, (x, y) in enumerate(points): s.points[i].co = (x, y, 0, 1)
    o = D.objects.new('f', c); o.location.z = z; C.collection.objects.link(o); C.view_layer.objects.active = o; o.select_set(True); O.object.convert(target='MESH'); o = C.object; bake(o); give(o, m, False); return uvbox(o)

def melon():
    O.mesh.primitive_uv_sphere_add(radius=1, segments=28, ring_count=16); o = give(C.object, 'rind'); o.scale = (.97, .97, 1.06); bake(o); s = cyl(0, 0, 1.075, .035, .1, 'wood', .02, 6)
    return join('Melon', [o, s])
def half():
    O.mesh.primitive_uv_sphere_add(radius=1, segments=24, ring_count=12); o = give(C.object, 'rind')
    O.object.mode_set(mode='EDIT'); O.mesh.select_all(action='SELECT'); O.mesh.bisect(plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_outer=True); O.object.mode_set(mode='OBJECT')
    O.mesh.primitive_circle_add(vertices=24, radius=.995, fill_type='TRIFAN', location=(0, 0, .0)); f = give(C.object, 'flesh', False); uv = f.data.uv_layers.active or f.data.uv_layers.new()
    for l in f.data.loops: c = f.data.vertices[l.vertex_index].co; uv.data[l.index].uv = (.5 + c.x * .5, .5 + c.y * .5)
    bake(f); return join('MelonHalf', [o, f])
def sofa(): # 1.84 wide, .84 high, .84 deep; you sit facing the tailgate (+y)
    p = [box(0, .01, -.235, 1.5, .74, .17, 'cloth', .03, uv=.9)]
    for s in (-1, 1):
        p += [box(s * .8, .0, -.11, .2, .8, .42, 'cloth', .05, 3, uv=.9), box(s * .8, .0, .11, .235, .82, .13, 'cloth', .06, 4, uv=.9), box(s * .375, .1, -.075, .69, .62, .2, 'cloth', .05, puff=.035, uv=.9)]
        p += [box(s * .375, -.21, .17, .7, .2, .44, 'cloth', .05, puff=.045, rot=(.17, 0, 0), uv=.9)]
        for y in (-.3, .33): p += [cyl(s * .78, y, -.37, .028, .1, 'wood', .042, 8)]
    p += [box(0, -.33, .06, 1.7, .16, .68, 'cloth', .06, 3, uv=.9)]
    return join('Sofa', p)
def piano(): # 1.48 wide, 1.0 high, 1.72 long; the keyboard end looks back at the tailgate (+y)
    rim = [(-.72, .52), (-.72, -.3), (-.70, -.5), (-.62, -.68), (-.48, -.8), (-.3, -.85), (-.13, -.82), (.0, -.72), (.1, -.55), (.2, -.36), (.36, -.2), (.54, -.12), (.66, -.02), (.72, .14), (.72, .52)]
    inside = [(x * .93, y * .94 + .005) for x, y in rim]
    p = [outline(rim, .09, .3, 'lacquer'), outline(inside, .243, .012, 'inner', .003)]
    for i in range(16): # strings over the gold plate
        x = -.6 + i * .078; far = max(y for y in [-.76 + max(0, (x + .28)) * .74]); p.append(box(x, (far + .42) / 2, .256, .006, .42 - far, .006, 'brass', .001, 1))
    p += [box(0, .67, .0, 1.44, .36, .1, 'lacquer', .015), box(-.69, .66, .1, .07, .36, .16, 'lacquer', .02), box(.69, .66, .1, .07, .36, .16, 'lacquer', .02), box(0, .53, .17, 1.44, .05, .16, 'lacquer', .012), box(0, .555, .075, 1.3, .012, .03, 'felt', .003, 1)]
    for i in range(28): p.append(box(-.627 + i * .04645, .7, .07, .0435, .28, .045, 'ivory', .005, 1))
    for i in range(27):
        if i % 7 not in (2, 6): p.append(box(-.604 + i * .04645, .645, .105, .024, .17, .035, 'lacquer', .005, 1))
    lid = outline([(x * 1.02, y * 1.02) for x, y in rim if y < .5] + [(.73, .36), (-.73, .36)], 0, .026, 'lacquer', .006) # propped open on the left, hinged on the long straight side
    lid.location = (.735, 0, 0); bake(lid); lid.rotation_euler = (0, -.62, 0); lid.location = (-.735, 0, .262); bake(lid); lid.scale = (1, 1, .74); p.append(bake(lid))
    a, b = Vector((.62, .05, .24)), Vector((.44, .0, .73)); m = (a + b) / 2; d = b - a; st = cyl(0, 0, 0, .012, d.length, 'brass', n=6); st.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); st.location = m; p.append(bake(st))
    for x, y in ((-.58, .42), (.58, .42), (-.34, -.6)): p += [cyl(x, y, -.22, .05, .42, 'lacquer', .078, 10), cyl(x, y, -.455, .042, .03, 'brass', n=10, rot=(0, math.pi / 2, 0)), cyl(x, y, -.43, .058, .02, 'brass', n=10)]
    p += [box(0, .36, -.2, .09, .05, .38, 'lacquer', .012), box(0, .37, -.4, .3, .1, .06, 'lacquer', .012)]
    for x in (-.08, 0, .08): p.append(box(x, .46, -.42, .035, .12, .014, 'brass', .005, 1))
    p += [box(0, .4, .33, .56, .02, .26, 'lacquer', .008, rot=(-.25, 0, 0)), box(-.07, .417, .34, .3, .006, .2, 'ivory', .001, 1, rot=(-.25, 0, 0))]
    return join('Piano', p)
def bale(): # a unit block, stretched to whatever the bed needs
    o = box(0, 0, 0, 1, .98, 1, 'straw', .05, 2); uv = o.data.uv_layers.active.data
    for l in uv: l.uv = (l.uv[0] * 1.0, l.uv[1] * .9)
    p = [o]
    for x in (-.25, .25): p.append(box(x, 0, 0, .02, 1.0, 1.02, 'twine', .012, 1))
    return join('Bale', p)
def chute(): # hangs over the goat, opening downwards; its cords meet at the origin
    n, rings, v, f, mi = 12, 6, [], [], []
    for i in range(rings + 1):
        a = i / rings * math.radians(78)
        for k in range(n * 2): t = k / (n * 2) * math.tau; b = 1 if k % 2 else 1.0 - .07 * math.sin(a); v.append((math.sin(a) * 1.05 * b * math.cos(t), math.sin(a) * 1.05 * b * math.sin(t), 1.1 + math.cos(a) * .72 - (.0 if k % 2 or i < rings else -.05)))
    for i in range(rings):
        for k in range(n * 2): q = (k + 1) % (n * 2); f.append((i * n * 2 + k, (i + 1) * n * 2 + k, (i + 1) * n * 2 + q, i * n * 2 + q)); mi.append(((k + 1) // 2) % 2)
    e = D.meshes.new('c'); e.from_pydata(v, [], f); o = D.objects.new('c', e); C.collection.objects.link(o); e.materials.append(M['silk']); e.materials.append(M['silk2'])
    for q, i in zip(e.polygons, mi): q.material_index = i; q.use_smooth = True
    p = [o]; last = rings * n * 2
    for k in range(1, n * 2, 4):
        a, b = Vector((0, 0, 0)), Vector(v[last + k]); d = b - a; c = cyl(0, 0, 0, .009, d.length, 'cord', n=4); c.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); c.location = d / 2; p.append(bake(c))
    return join('Chute', p)
things = [f() for f in (melon, half, sofa, piano, bale, chute)]
for o in things: print('MODEL', o.name, len(o.data.polygons), 'faces', [round(v, 2) for v in o.dimensions])
for im in D.images: im.pack()
O.object.select_all(action='DESELECT')
for o in things: o.select_set(True)
O.export_scene.gltf(filepath=os.path.join(ROOT, 'assets-src/cargo/cargo.glb'), export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP', export_image_quality=70, export_apply=True)

# ---- photographs for the menus and the counter
s = C.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 64; s.cycles.use_denoising = True; s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'; s.render.image_settings.color_mode = 'RGBA'
w = D.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .83, .95, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
for loc, size, power in (((-4, 5, 7), 3, 900), ((5, 3, 3), 3, 260), ((1, -5, 5), 2, 420)):
    l = D.lights.new('a', 'AREA'); l.size = size; l.energy = power; o = D.objects.new('a', l); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); C.collection.objects.link(o)
cam = D.cameras.new('c'); cam.type = 'ORTHO'; co = D.objects.new('c', cam); C.collection.objects.link(co); s.camera = co
def shoot(name, objs, at, wide, look=(.62, 1, .5), size=(440, 352)):
    for o in D.objects: o.hide_render = o.type == 'MESH' and o not in objs
    d = Vector(look).normalized(); co.location = Vector(at) + d * 12; co.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); cam.ortho_scale = wide
    s.render.resolution_x, s.render.resolution_y = size; s.render.filepath = os.path.join(HERE, name + '.png'); O.render.render(write_still=True); print('shot', name)
by = {o.name: o for o in things}
def copy(o, loc, rot=(0, 0, 0), k=1): q = o.copy(); q.location = loc; q.rotation_euler = rot; q.scale = (k,) * 3; C.collection.objects.link(q); return q
m, h = by['Melon'], by['MelonHalf']
shoot('melons', [copy(m, (-.75, -.5, 0), (.5, .9, 0)), copy(m, (.95, -.7, 0), (1.3, .3, 1)), copy(h, (.2, 1.1, -.25), (-1.25, .25, .25), .92)], (.05, 0, 0), 4.7)
tint = M['cloth'].node_tree; mix = tint.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1; mix.inputs[7].default_value = lin('#e0563f')
tex = next(n for n in tint.nodes if n.type == 'TEX_IMAGE'); tint.links.new(tex.outputs[0], mix.inputs[6]); tint.links.new(mix.outputs[2], tint.nodes['Principled BSDF'].inputs['Base Color'])
shoot('sofas', [by['Sofa']], (0, 0, -.02), 2.25); shoot('piano', [by['Piano']], (0, 0, .1), 2.3, (.7, 1, .62)); shoot('bale', [by['Bale']], (0, 0, 0), 1.9); shoot('chute', [by['Chute']], (0, 0, .9), 2.6)
O.import_scene.gltf(filepath=os.path.join(ROOT, 'assets-src/traffic/traffic.glb')); g = [o for o in D.objects if o.name.startswith('Goat')]
shoot('goats', g, (0, 0, .47), 1.42, (1, -.55, .3))
