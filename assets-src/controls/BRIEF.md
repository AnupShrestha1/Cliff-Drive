# Painted controls for a truck driving game

Use your built-in image generation (imagegen skill) for every picture. Do not draw them with code, SVG or Blender.
Work only inside this folder (assets-src/controls). Do not touch any other file, do not use git.
Look first at ../dash/sheet_dash.png, ../dash/sheet_wheels.png: the new pieces must look like they belong in the same truck
(realistic painted-photo game art, soft light from above, crisp, readable materials, not cartoon, not flat vector, not black mush).

They are on-screen controls over a bright or dark mountain road, shown SMALL (about 50 to 180 px). So: big simple shapes, clear light edge
on the silhouette, strong contrast between parts, no fine clutter, no text, no letters, no logos, no hands or feet.
Every picture: seen straight on, centred, transparent background (generate on flat magenta or green and key it out cleanly, no coloured fringe),
no cast shadow outside the object, trimmed to the object with about 2% margin.

1. `wheel.png` 1024x1024. A chunky old Indian lorry steering wheel made to be read at 150 px: thick black rim with finger grips and a band of
   woven red and yellow tape at the very top (so you can see how far it is turned), three stout spokes, a brass-ringed horn button in the middle.
   Transparent outside AND between the spokes. Perfect circle, centre exactly in the middle of the picture, even light because it rotates.
2. `pedal_go.png` about 420x760. A tall accelerator pedal: worn polished steel plate with thick black rubber ribs, rounded corners, a little hinge at the bottom.
3. `pedal_brake.png` about 620x560. A wide brake pedal of the same family: steel frame, black rubber pad with a bold cross-tread, short steel arm showing at the top.
   The two must be told apart at a glance by shape.
4. `horn.png` 512x512. A brass bulb horn, the old squeeze kind with a black rubber bulb, seen from the side, bell to the right. A bit comic, very shiny.
5. `rocker_off.png`, `rocker_on.png`, `rocker_red.png`, each 360x420. One chunky truck dashboard rocker switch in a dark bezel. Same shape, size and place in all three.
   off: charcoal, unlit, top half tipped out. on: bottom half pressed in, its face glowing warm yellow-green (#d8f04a). red: same as on but glowing red (#e5392a).
   **The upper 70% of the face must be blank and even**: the game prints a symbol there.
6. `symbols.png`, a sheet of ten separate bold pictograms, pure white on flat black, 2 rows of 5, each in its own 400x400 cell with 40 px clear margin,
   all with the same heavy line weight, in the style of the ISO dashboard symbols, in this order:
   engine block outline; headlamp with three beams; hazard warning double triangle; windscreen with wiper; parking brake (P in a circle with brackets - this P is the only letter allowed);
   exhaust brake (exhaust pipe with a down arrow); truck climbing a steep slope; differential lock (axle and four wheels with a cross); camera; pause (two bars).
7. `mirror.png` about 700x1040. A truck's wing mirror for the LEFT side of the cab: tall black housing with rounded corners, thin chrome inner rim, a stub of its steel
   arm at the lower right, and a small red-black-yellow braided tassel hanging from the bottom. **The glass area is completely transparent**, a tall rounded rectangle,
   as large as possible (housing no thicker than 9% of the width on each side).
8. `gauge.png` 700x700. One round speedometer: chrome bezel with a thin painted red ring, and a **completely blank flat near-black face** (no ticks, numbers, needle or glare).
9. `tip_up.png`, `tip_down.png`, each 420x480. Two buttons from a yellow industrial pendant control: yellow housing, big round push button, white arrow up on a green button, white arrow down on a black button.
10. `boulder.png` 400x360. Three heaped grey boulders. `truck.png` about 640x400: the orange-cab, teal-body Indian tipper from ../../public/models (see ../trucks for pictures), exact side view, facing right, heaped with boulders. Must read at 34 px wide.
11. `button.png` 360x360. A square blank push button in the same charcoal bezel as the rockers, blank face.

## Finish
- `layout.json`: for mirror.png the picture width and height and the transparent glass rectangle (`glass`: x, y, w, h in pixels, its bounding box); for gauge.png the centre x, y and radius
  of the blank face; for each rocker the rectangle (x, y, w, h) of the blank face where the symbol goes. Measure on the final pictures.
- `sheet.png`: everything on a mid-blue background, once large and once at real size (wheel 150 px, pedals 80 to 90 px wide, rockers 52 px wide, horn 60 px). Look at it yourself.
  Redo anything with fringe, stray text, a wheel that is not centred, rockers that do not line up, or anything that turns to mush at real size.
- Keep only the final PNGs, layout.json, sheet.png and any script used.
