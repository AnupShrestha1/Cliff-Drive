# Brief: Indian tipper truck, modelled in Blender, for a browser game

You are the 3D artist. Build a detailed, good-looking, game-ready Indian 6x4 tipper (dump truck) in Blender by script,
export it as GLB, look at your own renders, and keep improving until it would hold up as the hero object of a game in
which the camera sits 6-10 m from the truck, and also inside the cab.

## Tools
- Blender 5.3.1: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` (run with `--background --factory-startup --python-exit-code 1 --python <script>`).
- Python 3.10 with Pillow and numpy: `python`.
- Work only inside this folder. Do not download anything (no models, textures, fonts, images). You may look up
  reference facts and proportions. System fonts in C:\Windows\Fonts may be used to rasterise lettering into textures
  (Nirmala UI has Devanagari).

## Character
A hard-working stone-quarry tipper from the Indian hills: 10 wheels (single front, dual rear on two driven axles),
flat-nosed forward-control cab, steel rock body with ribbed sides and a cab guard, tail-hinged tipping. Right-hand
drive. Hand-painted truck art, a bit dusty and chipped, clearly loved by its driver.

Must be recognisably Indian:
- Cab in warm orange-yellow with painted borders; tipper body in a contrasting deep blue-green or red-brown with
  painted panels (lotus, peacock, tiger or eagle, marigolds, geometric borders, sunrise and mountains).
- Lettering: "HORN OK PLEASE" on the tailgate, "GOODS CARRIER" above the windscreen, "USE DIPPER AT NIGHT",
  "STOP" by the tail lamps, "ALL INDIA PERMIT". One or two of these also in Hindi. Must read correctly, never mirrored.
- Black tassels hanging from mirrors and bumper corners, a marigold garland across the windscreen top, a lemon-and-chillies
  charm under the front bumper, painted eyes or a face-like front, reflective red/yellow tape, mud flaps, a jerrycan,
  a spare wheel, side under-run guards, big wing mirrors, air horns on the roof.
- Number plate: the invented "GH 00 AT 0001".
Not allowed: any real maker's name, badge or logo; religious symbols or deities; flags, politics, real people.

## Coordinates (Blender, metres). These are exact, the physics uses them
- Truck faces -Y. +X is the truck's LEFT. Z up. Ground is z = 0. World origin is the root.
- Wheel radius 0.52. Wheel centres at z = 0.52.
  Front axle y = -2.60, x = +/-1.02 (tyre 0.29 wide).
  Rear axle 1 y = +1.28, rear axle 2 y = +2.65; each side is a dual pair centred at x = +/-0.92 (two tyres 0.27 wide, 0.33 apart).
- Cab front face about y = -3.95. Tail of body y = +3.80. Overall width 2.50 (mirrors excluded). Cab roof about z = 2.95.
- Tipper body, inside: y = -1.30 to +3.70, x = +/-1.13, floor z = 1.35, sides 1.10 high (top edge z = 2.45). Leave the inside empty:
  the game drops loose rocks in it. The floor and walls must be plain and flat inside.
- Leave clearance: the front wheels steer 38 degrees each way and every wheel moves up 0.18 m.

## Objects (exact names; each one its own object with its origin at the pivot; apply scale and rotation)
- `Truck` empty at the origin, parent of everything.
- `Chassis`: ladder frame, axles' fixed parts, propeller shaft, fuel tank, battery box, air tanks, spare wheel, mudguards, flaps, side guards, tail-lamp bar.
- `Cab`: outer shell with proper window openings, plus the interior visible from inside: dashboard with gauges, seats, roof lining, sun visor, a small fan, gear lever.
- `Door_L`, `Door_R` (origin on the front hinge line), `Mirror_L`, `Mirror_R` (origin at the mount), `Bumper` (with number plate and lower lamps).
- `Glass`: all windows as single-sided thin panes, own material `Glass`.
- `SteeringWheel`: on the right side of the cab; origin at the hub; its local Z axis is the column axis.
- `TipperBody`: origin at the tipping hinge (x 0, y +3.35, z 1.15). `Tailgate`: child of TipperBody, origin on its TOP hinge line (x 0, y about +3.75, z 2.42), swings out about local X.
- `Ram`: hydraulic ram under the front of the body, origin at its lower pin, pointing up along local Z.
- `Wheel_FL`, `Wheel_FR`, `Wheel_R1L`, `Wheel_R1R`, `Wheel_R2L`, `Wheel_R2R`: origin at the wheel centre, spinning about X. Real tread blocks, sidewall detail, painted hub, nuts. Dual wheels are one object. Share mesh data between identical wheels.
- Empties: `Cam_Driver` (driver's eye, right-hand seat), `Lamp_HL`, `Lamp_HR`, `Lamp_TL`, `Lamp_TR`, `Exhaust`.

## Materials (exact names, glTF-friendly Principled BSDF only)
`Paint_Cab`, `Paint_Body`, `Art` (textured painted panels and lettering), `Steel`, `DarkMetal`, `Rubber`, `Hub`, `Chrome`,
`Interior`, `Fabric`, `Glass`, `Lamp_Head`, `Lamp_Brake`, `Lamp_Reverse`, `Lamp_Indicator`, `Tassel`, `Garland`.
Textures: baked or painted by you, embedded in the GLB, at most two 2048 maps plus a few 512-1024 ones, JPEG where there is no alpha.
Add dust, chipped paint and rust at edges and low down through textures or vertex colours. Avoid flat untextured surfaces on large areas.

## Budget
- `truck.glb`: 35k-60k triangles in total, at most 5 MB, no Draco or meshopt compression.
- Cab, doors, bumper and body panels must be real, slightly subdivided meshes (a vertex about every 0.2-0.3 m), because the
  game dents them on impact. Bevel the visible hard edges, with weighted or auto smooth normals.
- `truck_low.glb`: the same truck for traffic, one object `TruckLow` with the wheels joined, 5k-8k triangles, at most 1 MB, same origin.

## How to work
1. Write `build_truck.py` (and helper scripts) so the whole thing rebuilds with one command. Save `truck.blend` too.
2. Render `renders/front34.png`, `rear34.png`, `side_left.png`, `front.png`, `rear.png`, `cab_inside.png` (from Cam_Driver),
   `tipped.png` (body raised 45 degrees, tailgate open), at 1280x720 with simple daylight. If EEVEE cannot run headless, use Cycles on CPU with few samples.
3. Look at every render critically: proportions, gaps, floating or intersecting parts, z-fighting, mirrored text, unreadable art,
   toy-like surfaces. Fix and re-render. Do at least four full rounds.
4. Write `check_truck.py`, which re-imports the GLBs into an empty scene and checks names, origins, coordinates, triangle counts, file size,
   wheel clearances and that the inside of the body is empty. It must pass.
5. Finish with a short report: what you built, triangle counts, file sizes, check results, anything you are not happy with.
