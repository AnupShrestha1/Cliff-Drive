"""Renders the pictures the menus are made of: lettering, buttons, workshop parts, trucks. Borrows the studio from ../controls/render.py.
blender -b -t 6 --factory-startup --python-exit-code 1 -P render.py -- FONT.ttf [name ...]      then: python tools/pack_menu.py
FONT is Barlow Condensed Black, unpacked from node_modules/@fontsource/barlow-condensed with fontTools."""
import sys, os
ME = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index('--') + 1:]
FONT, names = args[0], args[1:]
src = open(os.path.join(ME, '../controls/render.py'), encoding='utf8').read().split('\nJOBS = ')[0]
exec(compile(src, 'studio', 'exec')); HERE = ME

def word(txt, x, y, size, face, side, depth=.16, rot=0, z=0, space=1.02):
    """Moulded lettering: an enamel face on a thick dark body."""
    out = []
    for grow, zz, d, m in ((.055, -.1, depth, side), (.022, .04, depth, 'chrome'), (0, .12, depth, face)):
        c = D.curves.new('t', 'FONT'); c.font = D.fonts.load(FONT, check_existing=True); c.body = txt; c.size = size; c.extrude = d; c.offset = grow; c.bevel_depth = .018; c.bevel_resolution = 5; c.space_character = space
        o = D.objects.new('t', c); C.collection.objects.link(o); o.location = (x, y, z + zz); o.rotation_euler.z = rot; c.materials.append(M[m]); out.append(o)
    C.view_layer.update(); return out
def view(px, py, pz, lens=70):
    """A camera looking at a point near the middle, for things that want depth."""
    p = Vector((px, py, pz)); z = p.normalized(); x = Vector((0, 1, 0)).cross(z).normalized(); y = z.cross(x)
    return Matrix.Translation(p) @ Matrix((x, y, z)).transposed().to_4x4()

def logo():
    M.update(sun=mat('sun', '#ffbe14', 0, .28, coat=.8), body=mat('body', '#1a1412', 0, .45), cream=mat('cream', '#fff6e0', 0, .3, coat=.7), stone=mat('stone', '#8f877c', 0, .85, bump=.7, scale=5))
    # CLIFF, with its last letter going over the edge
    x = -2.02
    for ch in 'CLIF': x += word(ch, x, .2, 2.05, 'cream', 'body')[2].dimensions.x + (.0 if ch == 'I' else -.02) + .1
    word('F', x - .17, .2, 2.05, 'cream', 'body', rot=math.radians(-15))
    word('DRIVE', -2.02, -1.5, 2.3, 'sun', 'body', space=1.03)
    for i, (a, b, r) in enumerate(((1.6, .3, .27), (1.94, -.02, .2), (1.4, .02, .15), (2.04, .42, .13), (2.1, -.44, .14))): rock(a, b, .42, r, i + 3, 'stone')
    shoot('logo', 1500, 1150, cam=Matrix.Translation((.12, .2, 0)) @ view(-1.6, -2.4, 11), wide=5.2)

def slab(name, face, w, h, rim='chrome', bolts=True):
    box(0, 0, -.12, w, h, .3, 'body', .16, 8); frame([rrect(w - .03, h - .03, .15), rrect(w - .15, h - .15, .1)], .06, .03, .022, rim)
    box(0, 0, .03, w - .17, h - .17, .22, face, .09, 8)
    if bolts:
        for a in (-1, 1): 
            for b in (-1, 1): cyl(a * (w / 2 - .22), b * (h / 2 - .22), .15, .034, .04, 'steel', bevel=.012)
    shoot(name, round(w * 200) + 16, round(h * 200) + 16, 0, 0, w + .08)
def plates():
    M.update(body=mat('body', '#121416', 0, .4), sun=mat('sun', '#ffb80a', 0, .3, coat=.7), coal=mat('coal', '#262c31', .35, .42, bump=.06, scale=60), oxblood=mat('ox', '#8e1620', 0, .3, coat=.7))
def rimmed():
    """An empty chrome surround, for panels whose middle is leather or a photograph."""
    plates(); frame([rrect(2, 2, .2), rrect(1.8, 1.8, .11)], 0, .05, .035, 'chrome'); shoot('rim', 416, 416, 0, 0, 2.08)

def engine():
    red = mat('r', '#c4241c', 0, .3, coat=.7)
    box(0, -.05, 0, 1.2, .8, .9, 'dark', .08); box(0, -.55, 0, .9, .3, .7, 'steel', .1)
    for s in (-1, 1):
        o = box(s * .42, .42, 0, .34, .36, .98, red, .09, rot=(0, 0, -s * .62))
        for i in range(4): q = cyl(s * .74, .1, -.36 + i * .24, .06, .34, 'chrome', 'x', .02); q.rotation_euler.y += s * .4
        cyl(s * .84, -.12, 0, .085, 1.0, 'chrome', 'z', .03)
    cyl(0, .72, .02, .4, .2, 'chrome', 'y', .06); cyl(0, .84, .02, .34, .06, 'dark', 'y', .02)
    cyl(0, -.25, .52, .27, .12, 'steel', bevel=.03); cyl(0, -.25, .6, .1, .08, 'chrome'); cyl(-.38, .1, .52, .14, .1, 'steel', bevel=.02); cyl(.36, .16, .52, .12, .1, 'steel', bevel=.02)
    ring(0, -.06, .56, .33, .022, 'rubber'); shoot('part_engine', 480, 420, cam=view(3.4, 2.4, 8), wide=2.5)
def brakes():
    red = mat('r', '#d3281e', 0, .28, coat=.8)
    cyl(0, 0, 0, .95, .1, 'steel', bevel=.02); cyl(0, 0, -.16, .95, .08, 'steel', bevel=.02); ring(0, 0, .055, .93, .012, 'chrome'); ring(0, 0, .055, .52, .012, 'chrome')
    cyl(0, 0, .1, .46, .26, 'dark', bevel=.05); cyl(0, 0, .26, .18, .14, 'chrome', bevel=.04)
    for i in range(6): a = i * math.pi / 3; cyl(.32 * math.cos(a), .32 * math.sin(a), .27, .05, .1, 'chrome', bevel=.015)
    for i in range(24): a = i * math.pi / 12; cyl((.62 + .1 * (i % 3)) * math.cos(a), (.62 + .1 * (i % 3)) * math.sin(a), .045, .032, .03, 'black', bevel=.004)
    arc = [math.radians(18 + i * 2.6) for i in range(25)]; M['cal'] = red; frame([[(1.1 * math.cos(a), 1.1 * math.sin(a)) for a in arc] + [(.66 * math.cos(a), .66 * math.sin(a)) for a in arc[::-1]]], .0, .2, .06, 'cal')
    for d in (34, 64): a = math.radians(d); cyl(.88 * math.cos(a), .88 * math.sin(a), .27, .1, .05, 'steel', bevel=.015)
    shoot('part_brakes', 480, 420, cam=view(-4.2, 2.2, 8), wide=2.8)
def tyres():
    for z in (-.2, 0, .2): cyl(0, 0, z, .9, .22, 'rubber', bevel=.07)
    for i in range(30):
        a = i * math.tau / 30
        for s in (-1, 1): b = a + s * .05; box(.93 * math.cos(b), .93 * math.sin(b), s * .15, .15, .12, .28, 'rubber', .025, 2, rot=(0, 0, b))
    ring(0, 0, .3, .72, .05, 'rubber'); cyl(0, 0, .26, .56, .16, 'chrome', bevel=.05); cyl(0, 0, .33, .44, .06, 'dark', bevel=.02); cyl(0, 0, .38, .3, .12, 'chrome', bevel=.05); cyl(0, 0, .47, .14, .12, 'chrome', bevel=.04)
    for i in range(8): a = i * math.tau / 8; cyl(.38 * math.cos(a), .38 * math.sin(a), .39, .042, .08, 'chrome', bevel=.012)
    shoot('part_tyres', 480, 420, cam=view(-4.6, 1.6, 8), wide=2.6)
def springs():
    c = D.curves.new('s', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .088; c.bevel_resolution = 8; s = c.splines.new('POLY'); n = 420; s.points.add(n - 1)
    for i in range(n): t = i / (n - 1); a = t * math.tau * 5.5; s.points[i].co = (.44 * math.cos(a), -.66 + 1.32 * t, .44 * math.sin(a), 1)
    o = D.objects.new('s', c); C.collection.objects.link(o); c.materials.append(M['yellow'])
    cyl(0, 0, 0, .2, 1.3, 'chrome', 'y'); cyl(0, -.5, 0, .27, .7, 'dark', 'y', .04)
    for y in (-.8, .8): cyl(0, y, 0, .58, .12, 'steel', 'y', .04); ring(0, y * 1.27, 0, .13, .07, 'steel')
    for o in list(C.scene.objects):
        if o.type in ('MESH', 'CURVE'): o.matrix_world = Matrix.Rotation(math.radians(-24), 4, 'Z') @ o.matrix_world
    shoot('part_springs', 480, 420, cam=view(0, 2.6, 8), wide=2.75)
def sides():
    wood = [mat('w%d' % i, k, 0, .6, bump=.5, scale=7) for i, k in enumerate(('#b9783a', '#a5662c', '#c98a48', '#99602c'))]
    for i in range(4): box(0, -.6 + i * .4, 0, 2.1, .34, .14, wood[i], .035)
    for x in (-.78, 0, .78):
        box(x, 0, .11, .17, 1.72, .08, 'steel', .025)
        for i in range(4): cyl(x, -.6 + i * .4, .17, .045, .05, 'chrome', bevel=.015)
    shoot('part_sides', 480, 420, cam=view(-3.4, 1.8, 8), wide=2.6)

def star(name, m, rim):
    p = [((.98 if k % 2 == 0 else .47) * math.cos(math.pi / 2 + k * math.pi / 5), (.98 if k % 2 == 0 else .47) * math.sin(math.pi / 2 + k * math.pi / 5)) for k in range(10)]
    for k, z, d, q in ((1, -.08, .07, rim), (.74, .08, .05, m)): frame([[(x * k, y * k) for x, y in p]], z, d, .07, q)
    shoot(name, 360, 360, 0, .06, 2.2)
def money():
    note = mat('n', '#4f9a55', 0, .7); edge = mat('e', '#cfe0c4', 0, .8)
    for i, (r, z) in enumerate(((-.1, 0), (.07, .3), (-.02, .6))):
        for k in range(5): box(0, 0, z + k * .05, 1.7, .86, .044, note if k % 2 == 0 else edge, .02, 2, rot=(0, 0, r))
        box(0, 0, z + .1, .36, .88, .25, 'yellow', .02, 2, rot=(0, 0, r))
    cyl(0, 0, .9, .13, .02, 'yellow')
    shoot('money', 420, 340, cam=view(2.6, -6, 7), wide=2.75)
def lock():
    box(0, -.3, 0, 1.2, .95, .45, 'brass', .12, 8); frame([[(x, y + .3) for x, y in rrect(.86, 1.1, .42)], [(x, y + .3) for x, y in rrect(.56, .8, .27)]], 0, .06, .05, 'chrome'); cyl(0, -.2, .23, .12, .05, 'black'); box(0, -.4, .23, .09, .3, .04, 'black', .02)
    shoot('lock', 260, 300, 0, .06, 1.42)

def rig(name, model, z=1.45, wide=7.7):
    O.import_scene.gltf(filepath=os.path.join(ME, '../truck/truck.glb' if model == 'truck' else '../trucks/trailers/%s.glb' % model[8:] if model.startswith('trailer_') else '../trucks/%s/truck.glb' % model))
    sun = D.lights.new('s', 'SUN'); sun.energy = 4; so = D.objects.new('s', sun); so.rotation_euler = (math.radians(42), 0, math.radians(-34)); C.collection.objects.link(so)
    at = Vector((0, -.1, z)); p = at + Vector((-11, -13, 3.6)); q = (at - p).to_track_quat('-Z', 'Z' if False else 'Y')
    shoot(name, 640, 400, cam=Matrix.Translation(p) @ q.to_matrix().to_4x4(), wide=wide)

def go(): plates(); slab('btn_go', 'sun', 3, 1)
def dark(): plates(); slab('btn_dark', 'coal', 2, 1, 'steel', False)
def red(): plates(); slab('btn_red', 'oxblood', 2, 1, 'chrome', False)
JOBS = dict(logo=logo, btn_go=go, btn_dark=dark, btn_red=red, rim=rimmed, engine=engine, brakes=brakes, tyres=tyres, springs=springs, sides=sides, money=money, lock=lock,
    star=lambda: (plates(), star('star', 'sun', 'body')), star_no=lambda: (plates(), star('star_no', 'coal', 'body')),
    truck_tipper=lambda: rig('truck_tipper', 'truck'), truck_hauler=lambda: rig('truck_hauler', 'hauler'), truck_euro=lambda: rig('truck_euro', 'euro'), truck_longnose=lambda: rig('truck_longnose', 'longnose'),
    **{'truck_' + t: (lambda t=t: rig('truck_' + t, t, *((1.85, 8.1) if t == 'rocket' else ()))) # its crown is tall
        for t in ('trike', 'rocket', 'army', 'twelve', 'electric', 'dumper')})
for k, f in JOBS.items():
    if names and k not in names: continue
    reset(); C.scene.cycles.samples = 40; f()
