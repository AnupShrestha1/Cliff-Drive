"""Renders the on-screen controls as small studio shots with see-through backgrounds.
blender -b -t 6 --factory-startup --python-exit-code 1 -P render.py -- [name ...]      then: python ../../tools/pack_controls.py
Picture plane is x right, y up; z points at the viewer. One unit is about the width of a pedal."""
import bpy, sys, os, math, random, json
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view
HERE = os.path.dirname(os.path.abspath(__file__))
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
C, D, O = bpy.context, bpy.data, bpy.ops

def lin(h):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
def mat(name, color, metal=0, rough=.5, glow=0, bump=0, scale=40, coat=0):
    m = D.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    if glow: b.inputs['Emission Color'].default_value = lin(color); b.inputs['Emission Strength'].default_value = glow
    if bump:
        t, u, c = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeBump'), n.new('ShaderNodeTexCoord')
        t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 5; u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .02
        L = m.node_tree.links; L.new(c.outputs['Object'], t.inputs['Vector']); L.new(t.outputs[0], u.inputs['Height']); L.new(u.outputs[0], b.inputs['Normal'])
    return m

def reset():
    O.wm.read_factory_settings(use_empty=True)
    s = C.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 96; s.cycles.use_denoising = True
    s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'; s.render.image_settings.color_mode = 'RGBA'
    w = D.worlds.new('w'); s.world = w; w.use_nodes = True; n, L = w.node_tree.nodes, w.node_tree.links # a softbox above, a dark floor, a bright horizon: what makes metal look like metal
    c, sep, r = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB'); mp = n.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1
    L.new(c.outputs['Generated'], sep.inputs[0]); L.new(sep.outputs['Y'], mp.inputs[0]); L.new(mp.outputs[0], r.inputs[0]); L.new(r.outputs[0], n['Background'].inputs[0])
    e = r.color_ramp.elements; e[0].color = (.05, .055, .06, 1); e[1].color = (1, 1, 1, 1)
    for p, v in ((.42, .1), (.5, .42), (.56, .3), (.78, .75)): q = e.new(p); q.color = (v, v * 1.01, v * 1.04, 1)
    n['Background'].inputs[1].default_value = .8
    for loc, size, power in (((-2.5, 4, 5), 3, 330), ((3.5, 1.5, 4), 2, 90)):
        l = D.lights.new('a', 'AREA'); l.size = size; l.energy = power; o = D.objects.new('a', l); o.location = loc; C.collection.objects.link(o)
        o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    M.clear()
    M.update(steel=mat('steel', '#c3c8cc', 1, .27, bump=.12, scale=9), chrome=mat('chrome', '#eef1f3', 1, .07), dark=mat('dark', '#23282c', 0, .42, bump=.12, scale=70), rubber=mat('rubber', '#1b1d1f', 0, .62, bump=.25, scale=60), tread=mat('tread', '#4a5055', 0, .5, bump=.2, scale=60),
             brass=mat('brass', '#e2a93a', 1, .13), black=mat('black', '#0b0d0e', 0, .3, coat=.4), yellow=mat('yellow', '#f3b412', 0, .35, coat=.4), white=mat('white', '#f6f7f7', 0, .4), red=mat('red', '#d8281c', 0, .35, coat=.4), green=mat('green', '#2f9a3f', 0, .3, coat=.5))
M = {}

def give(o, m, smooth=True):
    o.data.materials.clear(); o.data.materials.append(M[m] if isinstance(m, str) else m)
    if smooth and o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = True
    return o
def box(x, y, z, w, h, d, m, r=.05, seg=5, rot=(0, 0, 0)):
    O.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=rot); o = C.object; o.scale = (w, h, d); O.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = seg; o.modifiers.new('n', 'WEIGHTED_NORMAL'); return give(o, m)
def cyl(x, y, z, r, d, m, axis='z', bevel=.02, verts=96):
    rot = {'z': (0, 0, 0), 'x': (0, math.pi / 2, 0), 'y': (math.pi / 2, 0, 0)}[axis]
    O.mesh.primitive_cylinder_add(radius=r, depth=d, location=(x, y, z), rotation=rot, vertices=verts); o = C.object
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'; o.modifiers.new('n', 'WEIGHTED_NORMAL'); return give(o, m)
def ball(x, y, z, r, m, s=(1, 1, 1)):
    O.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=64, ring_count=32); o = C.object; o.scale = s; return give(o, m)
def ring(x, y, z, R, r, m, rot=(0, 0, 0)):
    O.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=(x, y, z), rotation=rot, major_segments=128, minor_segments=24); return give(C.object, m)
def rrect(w, h, r, n=14):
    p = []
    for cx, cy, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        p += [(cx + r * math.cos(math.radians(a + 90 * i / n)), cy + r * math.sin(math.radians(a + 90 * i / n))) for i in range(n + 1)]
    return p
def frame(loops, z, d, bevel, m):
    c = D.curves.new('f', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = d; c.bevel_depth = bevel; c.bevel_resolution = 6
    for q in loops:
        s = c.splines.new('POLY'); s.points.add(len(q) - 1); s.use_cyclic_u = True
        for i, (x, y) in enumerate(q): s.points[i].co = (x, y, 0, 1)
    o = D.objects.new('f', c); o.location.z = z; C.collection.objects.link(o); c.materials.append(M[m]); return o
def lathe(profile, y, z, m): # points (x, radius) turned about the x axis
    n, v, f = 96, [], []
    for x, r in profile: v += [(x, y + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    for i in range(len(profile) - 1): f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    e = D.meshes.new('l'); e.from_pydata(v, [], f); o = D.objects.new('l', e); C.collection.objects.link(o); return give(o, m)
def rock(x, y, z, r, seed, m):
    O.mesh.primitive_ico_sphere_add(subdivisions=5, radius=r, location=(x, y, z)); o = C.object; random.seed(seed)
    cuts = [(Vector([random.gauss(0, 1) for _ in range(3)]).normalized(), random.uniform(.62, .86) * r) for _ in range(16)]
    for q in o.data.vertices:
        for n, d in cuts:
            k = q.co.dot(n)
            if k > d: q.co -= n * (k - d)
    o.modifiers.new('n', 'WEIGHTED_NORMAL'); return give(o, m, False)

def shoot(name, w, h, cx=0, cy=0, wide=2.0, cam=None):
    """wide: how many units the picture spans from left to right."""
    s = C.scene; c = D.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = wide * max(1, h / w); o = D.objects.new('c', c); C.collection.objects.link(o); s.camera = o
    o.matrix_world = cam or Matrix.Translation((cx, cy, 10)); c.clip_end = 100
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.filepath = os.path.join(HERE, name + '.png'); O.render.render(write_still=True); print('shot', name)

def pedal_go():
    box(0, 0, 0, 1.12, 2.0, .16, 'steel', .07); box(0, .1, .09, .92, 1.62, .1, 'rubber', .05)
    for i in range(7): box(0, .75 - i * .185, .16, .76, .1, .12, 'tread', .035)
    for x in (-.41, .41): box(x, .19, .17, .05, 1.3, .06, 'steel', .02)
    box(0, -.62, .17, .8, .3, .08, 'steel', .04); cyl(0, -1.02, -.02, .1, .9, 'steel', 'x', .03)
    for x in (-.36, .36): cyl(x, -.9, .1, .045, .08, 'chrome', bevel=.015)
    shoot('pedal_go', 420, 780, 0, -.06, 1.17)
def pedal_brake():
    box(0, .66, -.12, .34, .8, .16, 'steel', .06); box(0, 0, 0, 1.62, 1.26, .16, 'steel', .1); box(0, 0, .09, 1.44, 1.08, .1, 'rubber', .06)
    for i in range(5):
        for j in range(3): box(-.54 + i * .27, .37 - j * .235, .17, .2, .165, .13, 'tread', .035)
    box(0, -.36, .17, 1.24, .27, .08, 'steel', .04)
    for x in (-.74, .74):
        for y in (-.55, .55): cyl(x, y, .09, .035, .05, 'chrome', bevel=.012)
    shoot('pedal_brake', 620, 644, 0, .215, 1.68)
def horn():
    p = [(-.2, .075), (.1, .08), (.35, .11), (.6, .19), (.78, .31), (.9, .47), (.96, .6), (.985, .625), (.99, .6), (.95, .5), (.86, .36), (.7, .2)]
    lathe(p, .05, 0, 'brass'); ring(.965, .05, 0, .605, .035, 'brass', (0, math.pi / 2, 0)); ring(-.28, -.12, .02, .19, .07, 'brass')
    for x, r in ((-.02, .11), (-.52, .13), (-.6, .15)): cyl(x, .05, 0, r, .07, 'brass', 'x', .02)
    cyl(-.4, .05, 0, .075, .5, 'brass', 'x'); ball(-.94, .05, 0, .36, 'rubber', (1.12, 1, 1))
    for x in (-1.1, -.94, -.78): ring(x, .05, 0, .355 if x == -.94 else .33, .018, 'rubber', (0, math.pi / 2, 0))
    shoot('horn', 640, 340, -.15, .05, 2.46)
def rocker(name, tip, face, glow=0):
    frame([rrect(1.0, 1.16, .16), rrect(.84, 1.0, .09)], 0, .08, .035, 'dark'); box(0, 0, -.12, .95, 1.1, .1, 'black', .02)
    m = mat('face', face, 0, .38, glow, coat=.3)
    box(0, 0, .0, .8, .96, .17, m, .05, rot=(math.radians(tip), 0, 0)); box(0, -.4, .1 + tip * .004, .34, .03, .03, 'white' if glow else 'dark', .012)
    shoot(name, 360, 414, 0, 0, 1.09)
def button():
    frame([rrect(1.06, 1.06, .17), rrect(.9, .9, .1)], 0, .08, .035, 'dark'); box(0, 0, 0, .86, .86, .16, mat('face', '#343b40', 0, .4, coat=.3), .07); shoot('button', 360, 360, 0, 0, 1.15)
def mirror():
    W, H = 1.0, 1.5
    frame([rrect(W + .15, H + .17, .2), rrect(W + .015, H + .015, .115)], 0, .09, .045, 'dark'); frame([rrect(W + .03, H + .03, .12), rrect(W - .015, H - .015, .1)], .1, .012, .008, 'chrome')
    cyl(.64, -.48, -.05, .035, .34, 'steel', 'x'); cyl(.64, .42, -.05, .035, .34, 'steel', 'x'); cyl(.8, -.03, -.05, .04, 1.1, 'steel', 'y')
    x, y = -.2, -.91 # the lucky tassel
    cyl(x, y - .01, .05, .008, .12, 'black', 'y'); ball(x, y - .08, .05, .042, 'yellow'); ball(x, y - .15, .05, .05, 'red'); random.seed(3)
    for i in range(46):
        a = random.uniform(-1, 1); q = cyl(x + a * .05, y - .32, .05 + random.uniform(-.03, .03), .008, .29, ('black', 'red', 'black', 'yellow')[i % 4], 'y', .002, 10); q.rotation_euler.y += 0; q.rotation_euler = (math.pi / 2, 0, 0); q.rotation_euler.z = 0; q.matrix_world = Matrix.Translation((x + a * .05, y - .18, .05)) @ Matrix.Rotation(a * .26, 4, 'Z') @ Matrix.Translation((0, -.14, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    for g in (.23,): cyl(x, y - g + .03, .05, .055, .035, 'yellow', 'y', .012)
    shoot('mirror', 720, 1104, .1, -.17, 1.5)
    k = 720 / 1.5; json.dump({'w': 720, 'h': 1104, 'glass': [round(360 + (-W / 2 - .1) * k), round(552 - (H / 2 + .17) * k), round(W * k), round(H * k)]}, open(os.path.join(HERE, 'mirror.json'), 'w'))
def gauge():
    ring(0, 0, 0, .92, .075, 'chrome'); ring(0, 0, .02, .82, .025, 'red'); cyl(0, 0, -.03, .86, .05, mat('face', '#14181b', 0, .8)); shoot('gauge', 600, 600, 0, 0, 2.03)
def tip(name, up, colour):
    box(0, 0, -.1, 1.1, 1.24, .3, 'yellow', .16, 8); ring(0, 0, .07, .42, .06, 'black'); cyl(0, 0, .1, .38, .16, colour, bevel=.07)
    s = 1 if up else -1; v = [(-.21, -.01 * s), (0, .23 * s), (.21, -.01 * s), (.075, -.01 * s), (.075, -.21 * s), (-.075, -.21 * s), (-.075, -.01 * s)]
    frame([v], .19, .006, .008, 'white')
    for x in (-.43, .43):
        for y in (-.5, .5): cyl(x, y, .05, .045, .03, 'steel', bevel=.012)
    shoot(name, 420, 474, 0, 0, 1.15)
def boulder():
    m = mat('rock', '#9aa0a3', 0, .85, bump=.7, scale=5); rock(-.52, -.2, 0, .56, 4, m); rock(.52, -.24, .1, .52, 9, m); rock(.02, .36, .05, .52, 21, m); shoot('boulder', 420, 360, 0, .02, 2.12)
def truck():
    O.import_scene.gltf(filepath=os.path.join(HERE, '../../public/models/truck.glb')); random.seed(5); m = mat('rock', '#a5a9ab', 0, .85, bump=.6, scale=4)
    for i in range(44): t = random.uniform(-1, 1); rock(random.uniform(-.8, .8), 1.2 + t * 2.2, 2.2 + (1 - t * t) * .62 + random.uniform(-.2, .15), random.uniform(.36, .5), i, m)
    for l in [o for o in C.scene.objects if o.type == 'LIGHT']: l.location = l.matrix_world.translation + Vector((0, 0, 0))
    sun = D.lights.new('s', 'SUN'); sun.energy = 3.5; so = D.objects.new('s', sun); so.rotation_euler = (math.radians(20), math.radians(-52), 0); C.collection.objects.link(so)
    # the nose points down -y in Blender, so look along +x from the truck's far side to have it face right
    cam = Matrix(((0, 0, -1, -20), (-1, 0, 0, 0), (0, 1, 0, 1.75), (0, 0, 0, 1)))
    shoot('truck', 640, 300, cam=cam, wide=8.6)

JOBS = {'pedal_go': pedal_go, 'pedal_brake': pedal_brake, 'horn': horn, 'rocker_off': lambda: rocker('rocker_off', -7, '#3a4247'), 'rocker_on': lambda: rocker('rocker_on', 7, '#e8b12a', .12), 'rocker_red': lambda: rocker('rocker_red', 7, '#dc2f20', .2),
        'button': button, 'mirror': mirror, 'gauge': gauge, 'tip_up': lambda: tip('tip_up', True, 'green'), 'tip_down': lambda: tip('tip_down', False, 'black'), 'boulder': boulder, 'truck': truck}
for k, f in JOBS.items():
    if want and k not in want: continue
    reset(); f()
