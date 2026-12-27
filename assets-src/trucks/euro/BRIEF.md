# Brief: European cab-over tipper (id: euro)
You are the 3D artist. Build one detailed, good-looking, game-ready truck in Blender by script, export it as GLB, look at
your own renders, and keep improving until it holds up as the hero object of a browser game whose camera sits 6-10 m away
and also inside the cab. The attached photo is the reference for shape, proportion and colour. It is a tipper in the game,
whatever the photo shows: every truck here carries loose boulders in an open bed and tips them out.

## Start from what exists
`../../truck/build_truck.py`, `paint.py`, `layout.json` and `BRIEF.md` are the first truck of this game, already approved.
Read them. Copy the scripts into this folder and rework them: keep the mesh helpers, tyres, wheel hubs, export and render code,
and build new bodywork, cab, bumper, chassis and painted texture. It must look like a different truck, not a recoloured one.
Write only inside this folder. Do not download anything.

## Tools
- Blender: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe -b -t 4 --factory-startup --python-exit-code 1 -P <script>`.
  Always `-t 4`, never more than one Blender at a time: another job shares this computer and memory is short.
- `python` is 3.10 with Pillow and numpy. Fonts in C:\Windows\Fonts may be rasterised into textures.
- The judge: `... -P ../check.py -- <id>` run from this folder. It must print PASS. Do not change it or specs.json.

## Coordinates (Blender, metres): exact, the physics uses them
Truck faces -Y, +X is the truck's LEFT, Z up, ground z = 0, wheels touch z = 0. specs.json is in game axes: Blender y = -(its z), Blender z = its y.
Wheel radius 0.52. Steered wheels are single tyres 0.29 wide; the others are dual pairs (two tyres 0.27 wide, 0.33 apart) as one object.
Overall width 2.50, mirrors excluded. Steered wheels turn 38 degrees each way and every wheel rises 0.18 m: nothing may be in that space.
The bed: inside faces exactly at the numbers given, plain and flat, and completely empty.

## Objects: exact names, each its own object with its origin at the pivot, scale and rotation applied
- `Truck` empty at the world origin, parent of everything (only `Tailgate` is a child of `TipperBody`).
- `Chassis` (frame, axles, tanks, mudguards, flaps, tail-lamp bar, everything fixed), `Cab` (bonnet and sleeper included, real window openings,
  furnished interior: dashboard with readable gauges, seats, roof lining), `Bumper` (with number plate), `Glass` (thin single-sided panes).
- `Door_L`, `Door_R` (origin on the front hinge line), `Mirror_L`, `Mirror_R` (origin at the mount).
- `SteeringWheel`: origin at the hub, local Z is the column axis. `Cam_Driver` empty at the driver's eye behind it, clear view out of the windscreen.
- `TipperBody`: origin at the tipping hinge. `Tailgate`: origin on its TOP hinge line, swings out about local X.
- `Ram`: hydraulic ram under the front third of the bed, origin at its lower pin, standing up along local Z.
- `Wheel_*` as named below, origin at the wheel centre, spinning about X. Share mesh data between identical wheels.
- Empties `Lamp_HL`, `Lamp_HR`, `Lamp_TL`, `Lamp_TR`, `Exhaust` (where the smoke leaves).

## Materials: exact names, plain Principled BSDF
`Paint_Cab`, `Paint_Body`, `Art`, `Steel`, `DarkMetal`, `Rubber`, `Hub`, `Chrome`, `Interior`, `Fabric`, `Glass`, `Lamp_Head`, `Lamp_Brake`,
`Lamp_Reverse`, `Lamp_Indicator`, and only if used `Tassel`, `Garland`. Nothing else.
One 2048 JPEG texture. The game repaints two rectangles of it, so keep them where they are (pixels from the top left: x, y, w, h):
`cab` = [0, 1290, 484, 368] and `body` = [492, 1290, 484, 368]. Every face using Paint_Cab samples only the first, every face using Paint_Body only
the second, and nothing else uses either. Put stripes, lettering and trim in other places, on `Art`. Light wear, dust and shading in the paint; no flat untextured large areas.

## Budget
30k-60k triangles, at most 4 MB, no compression. Cab, doors, bumper and body panels need a vertex about every 0.25 m because the game dents them.
Bevel visible hard edges. No interior faces that never show.

## Not allowed
Any real maker's or company's name, badge, logo or grille emblem, phone numbers, flags, religious symbols, real people. Do not copy the lettering
in the photo. The plate reads as given below. All lettering must read correctly and never mirrored, on both sides.

## How to work
1. Make `build_truck.py` rebuild everything with one command into `truck.glb`; also save `truck.blend`.
2. Render front34, rear34, side_left, front, rear, cab_inside (from Cam_Driver), tipped into `renders/`, 1280x720 finals, small quick drafts.
3. Look at each render next to the photo and be a harsh critic: silhouette first, then proportions, gaps, floating or intersecting parts, unreadable
   art, toy-like surfaces. Fix and re-render, at least four rounds.
4. Finish when the judge prints PASS and the renders stand up. End with a short report: triangles, size, and anything you are not happy with.
Work on your own to the end without asking questions.

## This truck
The clean white long-haul European lorry of the photo, as a rigid tipper on four axles.
- Cab: tall flat-fronted cab-over, y = -1.75 to -3.95, roof z about 3.05 with a sculpted roof air deflector rising to about 3.45 behind it. Big one-piece raked curved
  windscreen, dark sun visor with small lamps, a wide grey-black grille of horizontal bars split by body-colour strips, swept angular headlamps low at the
  corners, body-colour bumper with fog lamps and a step, rounded corner air vanes, big housed mirrors in black on arms, door steps behind the wheel arch.
  Modern and smooth: large radiused edges, tight panel gaps. No emblem: a plain blank strip where one would be.
- Body: smooth white high sides that echo the photo's curtain-side trailer: flat panels with fine vertical seams, a black top rail, and a row of
  strap buckles along the bottom edge over an aluminium sill. A dark grey bulkhead at the front. Pale grey side skirts and under-run rails between the axles, plastic mudguards.
- Paint_Cab and Paint_Body are both near-white, luminance about 0.85-0.92, faint dust and grey streaks only: the game multiplies colours over them.
- Clean graphics: one slim blue-grey stripe along the side, rear chevron board in red and yellow, reflective outline tape. Small text only: "RIDGELINE" on the visor or side.
- Interior: modern grey dash wrapped round the driver, screen-like gauge cluster, two seats, bunk shelf behind.
- LEFT-hand drive: driver at x about +0.55, eye height z about 2.45. Plate "RDG 0003", white with black letters, no country strip.
- Exhaust low on the right side behind the cab.
- Bed inside: x +/-1.13, y = -1.30 to +3.70, z = 1.35 to 2.65. Hinge (0, 3.45, 1.15). Tailgate top hinge (0, 3.78, 2.62). Tail end y = +3.80.
- Wheels: Wheel_FL/FR at x +/-1.02, y = -2.60. Three rear axles close together like the photo's trailer, all duals at x +/-0.92:
  Wheel_R1L/R1R y = +0.45, Wheel_R2L/R2R y = +1.62, Wheel_R3L/R3R y = +2.79. Silver steel rims. Eight wheel objects.
- Doors centred near (+/-1.24, -2.90, 1.85), mirrors near (+/-1.50, -3.70, 2.20). Front end y = -3.95.
- Judge id: euro
