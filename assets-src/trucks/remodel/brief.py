"""python brief.py : writes <id>/BRIEF.md for each remodel from specs.json and the origins of the present models"""
import json,struct,shutil
from pathlib import Path
H=Path(__file__).resolve().parent;S=json.loads((H/'specs.json').read_text())
EYE=dict(trike=(-.3,2.3,2.62),rocket=(-.5,2.35,2.85),army=(-.5,2.45,2.6),twelve=(-.5,2.4,4.35),electric=(.5,2.4,4.05),dumper=(.5,2.6,2.85))
GLASS=dict(trike=.13,rocket=.13,army=.28,twelve=.33,electric=.42,dumper=.12)
NAME=dict(trike='Three-wheeler',rocket='Painted Rocket',army='Six-by-six',twelve='Twelve-wheeler',electric='Electric Tipper',dumper='Quarry Dumper')
START=dict(trike='hauler',rocket='hauler',army='longnose',twelve='euro',electric='euro',dumper='longnose')
PAINT=dict(trike=('#1f7a45','#f2b41c'),rocket=('#c4262e','#1b6f8c'),army=('#5b6236','#4d5430'),twelve=('#1d4f9c','#e0861a'),electric=('#14a08f','#2b3640'),dumper=('#f0a818','#eba21a'))
LOOK=dict(
electric='''The newest truck on the mountain: a sleek battery-electric tipper that hums. It should look like next year's flagship, calm and expensive.
- Cab: tall smooth cab-over with a big one-piece curved, raked windscreen, dark A-pillars that make glass and side windows read as one band, a closed nose with no
  grille, a crisp full-width white light strip (Lamp_Head) with slim matrix headlamps at its ends, sculpted lower bumper with air curtains, flush door handles, sculpted roof fairing
  flowing back towards the bed, a neat gap filler behind the cab with a cooling grille. Large soft radii with sharp, deliberate character lines; tight even panel gaps.
- Between the axles: real battery packs in dark ribbed aluminium cases with cooling fins, orange high-voltage cables with proper connectors, a charging port with a small glowing ring, smooth aero side skirts.
- Bed: graphite, smooth pressed panels with fine ribs, satin top rail, thin turquoise accent line. Sign on both sides "ALL ROCK, NO SMOKE" with a lightning bolt; tailgate "SILENT. PLEASE LOOK."
- Interior: clean light-grey and charcoal, wide screen, slim wheel, two sculpted seats, teal stitching. Silver aero wheel hubs.
- No exhaust pipe anywhere (keep the Exhaust empty). LEFT-hand drive. Plate green with white letters "GH 00 EV 0001".''',
trike='''A cheeky little three-wheeled cargo truck in the spirit of the small Asian three-wheel carriers, grown up to carry boulders. It should make people smile: small face, big heart.
- Cab: one narrow rounded green cab over a SINGLE front wheel on the centre line, in a proper front fork with leading arms, coil springs and a small mudguard. Rounded nose with two
  friendly round chrome-ringed headlamps, a small slotted air grille, cream waistband, yellow roof, small curved windscreen with one wiper, a thin chrome nudge bar, small indicator pods.
  Nose about 1.1 m wide at the front, widening softly to 1.6 m at the back of the cab.
- Bed: bright yellow drop-side style with pressed ribs, hinges and latches, a little rounded headboard with a rack. Sign on both sides "SMALL BUT TOUGH" with painted targets and flowers;
  tailgate "HORN PLEASE" and smaller "I AM ONLY LITTLE". Roof board "LITTLE KING" with little crowns.
- Chassis: slim ladder frame, leaf springs, small round fuel tank, toolbox, spare wheel only if it fits clear of everything.
- Interior: simple painted metal dash, one round gauge cluster, a bench in brown vinyl, a tiny garland on the mirror. RIGHT-hand drive. Plate yellow with black letters "GH 00 TW 0003".''',
rocket='''A Pakistani painted truck in all its glory ("phool patti"): the most decorated object in the game, a moving palace. Rich, dense, handmade; every surface has something to look at.
- Cab: old round-nosed 1960s bonneted British-style truck, red: rounded bonnet, separate round headlamps on flowing wings, ornate grille in a gold frame, split windscreen, carved and painted wooden doors with brass studs.
- Crown ("taj"): a tall carved wooden prow over the cab roof rising to about z = 4.6, its scalloped edge trimmed with mirror-work, small pennants and finials, central painted oval of a mountain lake, two big rosettes, letters
  "QUEEN OF THE HILL ROAD" beneath. Give it real depth: carved frames, layered cut-outs, braces behind. It belongs to the Cab object and stays clear of the bed when that tips.
- Bed: high wooden sides divided into carved, framed panels, each with a different finely painted picture: peacock, partridge with flowers, bouquet, mountain lake, tiger, rose vase. Reflective-tape style chevrons and
  dots in between, a row of small painted leaf finials along the top OUTSIDE the inner wall planes, small hanging chains with bells below the side rail (part of TipperBody, so they tip with it). Tailgate: "SLOWLY BUT SURELY" in a painted frame.
- Bumper: deep chrome bumper with embossed pattern and hanging bells. Hubs red with gold flower centres.
- Interior: padded velvet with buttons, tassels, mirror-work above the windscreen, garland. RIGHT-hand drive. Plate yellow with black letters "HILL QUEEN 5".
- The art is painted, not clip art: shading strokes, outlines, petals with gradients. No religious texts or symbols, no flags of countries, no real people.''',
army='''A tough old six-wheel-drive ex-army truck now working for the road crew. All business: heavy, honest and well used, with crisp mechanical detail.
- Cab: angular bonneted 6x6: flat bonnet with side louvres, upright slatted grille in a brush guard, recessed round headlamps with stone guards, flat angular wings, split flat windscreen with top hinges and two wipers, riveted
  doors with external hinges and grab handles, canvas-look or steel roof with a round hatch and a row of work lamps, convoy marker rods on the front bumper.
- Kit: winch with cable in the heavy front bumper, tow hooks and shackles, jerrycans in a rack, shovel and pickaxe strapped to the side, spare wheel carrier behind the cab if there is room, raised air intake, upright exhaust stack with heat
  shield on the RIGHT behind the cab, big differential housings and driven front axle visible underneath.
- Tyres: single, wide and tall with a deep chunky cross-country tread. Olive steel wheels.
- Bed: olive steel with heavy outside ribs, tie-down hooks. Stencilled sign on both sides "MOUNTAIN ROAD WORKS" / "ROCK AND GRAVEL ONLY"; tailgate "KEEP BACK"; "6 X 6" on the doors. No national or military insignia, no stars.
- Satin olive paint with dust, chips and faded edges. Interior: bare green metal, black round gauges, canvas seats. RIGHT-hand drive. Plate black with white letters "66 X 0006".''',
twelve='''A big modern Indian-road construction 8x4: two steered front axles, two driven rear axles, an orange rock body. Strong, proud and a bit flashy.
- Cab: square-shouldered blue cab-over with a big black-and-silver bar grille, robust three-piece steel bumper with fold-down step, stone guards over stacked headlamps, dark sun visor, two chrome air horns and two amber beacons on the
  roof, deep steps, wide black mirrors, thin orange and white pinstripes. Small nose plate "MOUNTAIN LINE" and "12" on the doors.
- Bed: orange rock body with strong outside ribs, a thick top rail and a cab-guard lip at the front that stays below z = 3.0. Sign on both sides "BOULDER EXPRESS" with white mountain peaks; tailgate "KEEP DISTANCE" and smaller "12 TYRES. NO HURRY."
- Chassis: mudguards over all four axles, polished fuel tank on one side, air tanks and battery box on the other, upright exhaust behind the cab on the RIGHT, visible drive shafts and heavy leaf springs. Steel wheels with bright hubs and nut rings.
- Interior: grey dash wrapped round the driver, gauges, two seats, small garland. RIGHT-hand drive. Plate yellow with black letters "GH 00 BH 0012".''',
dumper='''A quarry dump truck, the king of the pit: massive, square and yellow, on enormous tyres. Everything looks twice as thick as it needs to be.
- Cab: a big square engine nose with a tall radiator grille of vertical bars and stacked round lamps each side; a platform deck above it with yellow safety railings and an access ladder on the LEFT front corner;
  an upright off-highway cab with big flat windows; the rock body's heavy canopy shields the cab, but it is modelled as part of the Cab object, ends before the bed and stays clear of it when tipping. Two amber beacons and flood lamps under the canopy.
- The railings must stay outside the driver's view: nothing between the eye point and the windscreen's lower half except the dash and wheel. Check the cab_inside render.
- Bed: thick V-ribbed rock body, heavy welded corner gussets, rubbing strakes, scraped and dusty steel where rock has bitten. Sign on both sides "STONE MOUNTAIN PIT" / "GIVE WAY OR GET FLATTER"; tailgate "KEEP BACK 50 M"; number "07" on nose and doors; black-yellow hazard stripes on bumper and corners.
- Chassis: huge tyres with deep rock lugs, wide mudguards, big suspension cylinders, thick frame rails, fat hydraulic tank, exhaust stack on the RIGHT behind the cab.
- Interior: rugged, black and grey, chunky gauges, one big seat and a trainer seat. LEFT-hand drive. Plate yellow with black letters "PIT 07".''')
f=lambda v:f'{v:+.2f}'
def origins(t):
    d=(H.parent/t/'truck.glb').read_bytes();n=struct.unpack_from('<I',d,12)[0];N=json.loads(d[20:20+n])['nodes']
    par={c:i for i,x in enumerate(N) for c in x.get('children',[])};o={}
    for i,x in enumerate(N):
        p=[0,0,0];k=i
        while k is not None:p=[a+b for a,b in zip(p,N[k].get('translation',[0,0,0]))];k=par.get(k)
        o[x['name']]=(p[0],-p[2],p[1])
    return o
for t in LOOK:
    s=S[t];b=s['bed'];o=origins(t);e=EYE[t];g=lambda k:'({:+.2f}, {:+.2f}, {:.2f})'.format(*o[k])
    wheels='\n'.join(f"  - Wheel_{w['name']}: centre ({f(w['x'])}, {f(-w['z'])}, {s['R']}), "+(f"steers, single tyre {2*h:.2f} wide" if w['steer'] else f"single tyre {2*h:.2f} wide" if h<.25 else "dual pair: two tyres 0.27 wide, 0.33 apart, one object") for w,h in zip(s['wheels'],s['grip']))
    txt=f'''# Brief: {NAME[t]} (id: {t})
You are the 3D artist. Build one detailed, good-looking, game-ready truck in Blender by script, export it as GLB, look at your own renders, and keep improving until it is the hero object of a browser
game whose camera sits 6-10 m away and also inside the cab. `ref_*.png` in this folder show the truck now in the game. Keep its character, colours, sign texts and every size; the job is to make it far
better: silhouette, surfaces, real mechanical detail, painted texture, interior. The bar is your own three trucks in `../../euro`, `../../longnose` and `../../hauler` (see their renders). Match or beat them.

## Start from what exists
Read `../../{START[t]}/build_truck.py`, `paint.py`, `layout.json` and `BRIEF.md` (yours, approved) and copy the scripts here as `build_truck.py` and `paint.py`. Keep the mesh helpers, tyres, hubs, export and render code; build new
bodywork, cab, bumper, chassis and paint. It must look like its own vehicle, never a recoloured {START[t]}. Write only inside this folder. Do not download anything. Do not touch the folders above.

## Tools
- Blender: `C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe -b -t 4 --factory-startup --python-exit-code 1 -P <script>`. Always `-t 4`, one Blender at a time: other jobs share this computer.
- `python` is 3.10 with Pillow and numpy. Fonts in C:\\Windows\\Fonts may be rasterised into textures.
- The judge: `... -P ../check.py -- {t}` run from this folder. It must print PASS. Do not change it or specs.json.

## Coordinates (Blender, metres): exact, the physics uses them
Truck faces -Y, +X is the truck's LEFT, Z up, ground z = 0. specs.json is in game axes: Blender y = -(its z), Blender z = its y.
- Wheels, radius {s['R']}, touching z = 0:
{wheels}
- Steered wheels turn 38 degrees each way and every wheel rises 0.18 m: nothing may be in that space.
- Bed, inside faces exactly at x +/-{b['x']}, y {f(-b['z1'])} to {f(-b['z0'])}, z {b['y0']} to {b['y1']}: plain, flat, completely empty. Bed and tailgate outside within x +/-1.26.
- Front end y = {f(-s['front'])}, tail end y = {f(-s['back'])}. Width about 2.50 (judge: half width 1.20 to {max(1.262,max(w['x'] for w in s['wheels'])+.335):.3f}), mirrors excluded.
- Origins to keep: TipperBody hinge {g('TipperBody')}, Tailgate top hinge {g('Tailgate')}, Ram foot {g('Ram')}, Exhaust {g('Exhaust')},
  Lamp_HL {g('Lamp_HL')}, Lamp_TL {g('Lamp_TL')} and their mirror images. Lamp empties sit just in front of the lamps you model.
- Doors centred within 0.3 of (+/-{s['door'][0]}, {f(-s['door'][2])}, {s['door'][1]}), mirrors within 0.3 of (+/-{s['mirror'][0]}, {f(-s['mirror'][2])}, {s['mirror'][1]}).
- Two eye points, both inside the cab:
  1. Cam_Driver, the driver's real eye behind the wheel: {g('Cam_Driver')}, seat and steering wheel arranged round it. Steering wheel hub {g('SteeringWheel')}.
  2. The game's own cab camera: ({f(e[0])}, {f(-e[2])}, {e[1]}), looking along -Y and 14 degrees down, 64 degrees tall, 95 wide. It sits just OUTSIDE the windscreen, so that no glass, wiper or pillar is ever in the picture:
     on the line through that point the windscreen lies {GLASS[t]:.2f} m behind it (y = {-e[2]+GLASS[t]:+.2f}, keep within 0.1). In front of the point nothing may show except the bonnet, wings and bumper low down, more than 14 degrees below the
     horizon: no visor, lamp, horn, railing, mirror arm or garland. `../eye.py` checks it and must print EYE PASS: `... -P ../eye.py -- <absolute path of the remodel folder> {t}`. Render this view too, as `cab_game`.
  The cab must be clear of the bed at every angle from flat to 50 degrees of tipping.

## Objects: exact names, each its own object with its origin at the pivot, scale and rotation applied
- `Truck` empty at the world origin, parent of everything (only `Tailgate` is a child of `TipperBody`).
- `Chassis` (frame, axles, tanks, mudguards, flaps, tail-lamp bar, everything fixed), `Cab` (real window openings, furnished interior: dashboard with readable gauges, seats, roof lining), `Bumper` (with number plate), `Glass` (thin single-sided panes).
- `Door_L`, `Door_R` (origin on the front hinge line), `Mirror_L`, `Mirror_R` (origin at the mount). `SteeringWheel`: origin at the hub, local Z is the column axis. `Cam_Driver` empty.
- `TipperBody`: origin at the tipping hinge. `Tailgate`: origin on its TOP hinge line, swings out about local X. `Ram`: origin at its lower pin, standing up along local Z.
- The `Wheel_*` objects above, origin at the wheel centre, spinning about X. Share mesh data between identical wheels.
- Empties `Lamp_HL`, `Lamp_HR`, `Lamp_TL`, `Lamp_TR`, `Exhaust`. Exactly these objects, nothing else.

## Materials: exact names, plain Principled BSDF
`Paint_Cab`, `Paint_Body`, `Art`, `Steel`, `DarkMetal`, `Rubber`, `Hub`, `Chrome`, `Interior`, `Fabric`, `Glass`, `Lamp_Head`, `Lamp_Brake`, `Lamp_Reverse`, `Lamp_Indicator`, and only if used `Tassel`, `Garland`. Nothing else.
One 2048 JPEG texture. The game repaints two rectangles of it, so keep them where they are (pixels from the top left: x, y, w, h): `cab` = [0, 1290, 484, 368] and `body` = [492, 1290, 484, 368].
Every face using Paint_Cab samples only the first, every face using Paint_Body only the second, and nothing else uses either.
- The average colour of `cab` must be {PAINT[t][0]} and of `body` {PAINT[t][1]}, with only light wear, dust and shading over it. The player can repaint both in any colour, so every decal, number and sign on painted metal is its own neat shape on
  a solid dark or framed panel that looks right on red, blue, green, yellow or white. Never bake the paint colour into `Art`.
- Avoid texture bleeding: extend every tile's edge by 4 px outwards, keep UVs 12 px inside the rectangles, map curved and subdivided panels continuously. No thin dark hairlines, no repeating streaks.

## Budget
40k-60k triangles, at most 4 MB, no compression. Cab, doors, bumper and body panels need a vertex about every 0.25 m because the game dents them. Bevel visible hard edges. No interior faces that never show.

## Not allowed
Any real maker's or company's name, badge, logo or grille emblem, phone numbers, flags, religious symbols, real people. All lettering must read correctly and never mirrored, on both sides.

## This truck
{LOOK[t]}

## How to work
1. `build_truck.py` rebuilds everything with one command into `truck.glb`; also save `truck.blend`.
2. Render front34, rear34, side_left, front, rear, cab_inside (from Cam_Driver), cab_game, tipped into `renders/`, 1280x720 finals, small quick drafts.
3. Look at each render next to the reference and be a harsh critic: silhouette first, then proportions, gaps, floating or intersecting parts, unreadable art, toy-like surfaces. Fix and re-render, at least four rounds.
4. Finish when the judge prints PASS, eye.py prints EYE PASS and the renders stand up. End with a short report: triangles, size, and anything you are not happy with.
Work on your own to the end without asking questions.
'''
    d=H/t;d.mkdir(exist_ok=True);(d/'BRIEF.md').write_text(txt,encoding='utf8')
    for q in('front34','rear34','side_left'):shutil.copy(H.parent/t/'renders'/f'{q}.png',d/f'ref_{q}.png')
    print(t,len(txt))
