# Brief: Three-wheeler (id: trike)
You are the 3D artist. Build one detailed, good-looking, game-ready truck in Blender by script, export it as GLB, look at your own renders, and keep improving until it is the hero object of a browser
game whose camera sits 6-10 m away and also inside the cab. `ref_*.png` in this folder show the truck now in the game. Keep its character, colours, sign texts and every size; the job is to make it far
better: silhouette, surfaces, real mechanical detail, painted texture, interior. The bar is your own three trucks in `../../euro`, `../../longnose` and `../../hauler` (see their renders). Match or beat them.

## Start from what exists
Read `../../hauler/build_truck.py`, `paint.py`, `layout.json` and `BRIEF.md` (yours, approved) and copy the scripts here as `build_truck.py` and `paint.py`. Keep the mesh helpers, tyres, hubs, export and render code; build new
bodywork, cab, bumper, chassis and paint. It must look like its own vehicle, never a recoloured hauler. Write only inside this folder. Do not download anything. Do not touch the folders above.

## Tools
- Blender: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe -b -t 4 --factory-startup --python-exit-code 1 -P <script>`. Always `-t 4`, one Blender at a time: other jobs share this computer.
- `python` is 3.10 with Pillow and numpy. Fonts in C:\Windows\Fonts may be rasterised into textures.
- The judge: `... -P ../check.py -- trike` run from this folder. It must print PASS. Do not change it or specs.json.

## Coordinates (Blender, metres): exact, the physics uses them
Truck faces -Y, +X is the truck's LEFT, Z up, ground z = 0. specs.json is in game axes: Blender y = -(its z), Blender z = its y.
- Wheels, radius 0.52, touching z = 0:
  - Wheel_F: centre (+0.00, -2.40, 0.52), steers, single tyre 0.29 wide
  - Wheel_R1L: centre (+0.99, +2.15, 0.52), dual pair: two tyres 0.27 wide, 0.33 apart, one object
  - Wheel_R1R: centre (-0.99, +2.15, 0.52), dual pair: two tyres 0.27 wide, 0.33 apart, one object
- Steered wheels turn 38 degrees each way and every wheel rises 0.18 m: nothing may be in that space.
- Bed, inside faces exactly at x +/-1.13, y -0.50 to +3.55, z 1.35 to 2.25: plain, flat, completely empty. Bed and tailgate outside within x +/-1.26.
- Front end y = -3.30, tail end y = +3.65. Width about 2.50 (judge: half width 1.20 to 1.325), mirrors excluded.
- Origins to keep: TipperBody hinge (+0.00, +3.20, 1.15), Tailgate top hinge (+0.00, +3.63, 2.22), Ram foot (+0.00, -0.08, 0.57), Exhaust (-0.75, +3.57, 0.74),
  Lamp_HL (+0.50, -3.20, 1.20), Lamp_TL (+0.92, +3.66, 0.62) and their mirror images. Lamp empties sit just in front of the lamps you model.
- Doors centred within 0.3 of (+/-0.8, -1.55, 1.8), mirrors within 0.3 of (+/-1.1, -2.30, 2.1).
- Two eye points, both inside the cab:
  1. Cam_Driver, the driver's real eye behind the wheel: (-0.30, -1.35, 2.32), seat and steering wheel arranged round it. Steering wheel hub (-0.30, -2.10, 1.82).
  2. The game's own cab camera: (-0.30, -2.62, 2.3), looking along -Y and 14 degrees down, 64 degrees tall, 95 wide. It sits just OUTSIDE the windscreen, so that no glass, wiper or pillar is ever in the picture:
     on the line through that point the windscreen lies 0.13 m behind it (y = -2.49, keep within 0.1). In front of the point nothing may show except the bonnet, wings and bumper low down, more than 14 degrees below the
     horizon: no visor, lamp, horn, railing, mirror arm or garland. `../eye.py` checks it and must print EYE PASS: `... -P ../eye.py -- <absolute path of the remodel folder> trike`. Render this view too, as `cab_game`.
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
- The average colour of `cab` must be #1f7a45 and of `body` #f2b41c, with only light wear, dust and shading over it. The player can repaint both in any colour, so every decal, number and sign on painted metal is its own neat shape on
  a solid dark or framed panel that looks right on red, blue, green, yellow or white. Never bake the paint colour into `Art`.
- Avoid texture bleeding: extend every tile's edge by 4 px outwards, keep UVs 12 px inside the rectangles, map curved and subdivided panels continuously. No thin dark hairlines, no repeating streaks.

## Budget
40k-60k triangles, at most 4 MB, no compression. Cab, doors, bumper and body panels need a vertex about every 0.25 m because the game dents them. Bevel visible hard edges. No interior faces that never show.

## Not allowed
Any real maker's or company's name, badge, logo or grille emblem, phone numbers, flags, religious symbols, real people. All lettering must read correctly and never mirrored, on both sides.

## This truck
A cheeky little three-wheeled cargo truck in the spirit of the small Asian three-wheel carriers, grown up to carry boulders. It should make people smile: small face, big heart.
- Cab: one narrow rounded green cab over a SINGLE front wheel on the centre line, in a proper front fork with leading arms, coil springs and a small mudguard. Rounded nose with two
  friendly round chrome-ringed headlamps, a small slotted air grille, cream waistband, yellow roof, small curved windscreen with one wiper, a thin chrome nudge bar, small indicator pods.
  Nose about 1.1 m wide at the front, widening softly to 1.6 m at the back of the cab.
- Bed: bright yellow drop-side style with pressed ribs, hinges and latches, a little rounded headboard with a rack. Sign on both sides "SMALL BUT TOUGH" with painted targets and flowers;
  tailgate "HORN PLEASE" and smaller "I AM ONLY LITTLE". Roof board "LITTLE KING" with little crowns.
- Chassis: slim ladder frame, leaf springs, small round fuel tank, toolbox, spare wheel only if it fits clear of everything.
- Interior: simple painted metal dash, one round gauge cluster, a bench in brown vinyl, a tiny garland on the mirror. RIGHT-hand drive. Plate yellow with black letters "GH 00 TW 0003".

## How to work
1. `build_truck.py` rebuilds everything with one command into `truck.glb`; also save `truck.blend`.
2. Render front34, rear34, side_left, front, rear, cab_inside (from Cam_Driver), cab_game, tipped into `renders/`, 1280x720 finals, small quick drafts.
3. Look at each render next to the reference and be a harsh critic: silhouette first, then proportions, gaps, floating or intersecting parts, unreadable art, toy-like surfaces. Fix and re-render, at least four rounds.
4. Finish when the judge prints PASS, eye.py prints EYE PASS and the renders stand up. End with a short report: triangles, size, and anything you are not happy with.
Work on your own to the end without asking questions.
