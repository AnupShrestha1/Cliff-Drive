# Dashboard art for a truck driving game

Use your built-in image generation (imagegen skill) for every picture. Do not draw them with code, SVG or Blender.
Work only inside this folder (assets-src/dash). Do not touch any other file, do not use git.

The game shows a flat 2D dashboard across the bottom of the screen in the driver's view. The road is seen above it.
The game draws the needles, numbers and lamps live on top, so **every dial face must be blank: plain flat near-black, no numbers, ticks, needles, letters or glass glare**.

## 1. Four dashboards: dash_tipper.png, dash_hauler.png, dash_euro.png, dash_longnose.png
- Wide picture, about 3:1 (generate as wide as the tool allows, crop to 3:1), at least 1800 px wide.
- Seen straight on from the driver's seat, flat and level, no strong perspective. **Left-right centred on the driver**: the dial cluster is in the exact middle.
- ONLY the dashboard: no steering wheel, no hands, no windscreen, no pillars, no doors, no road, no seats.
- The top edge is a soft padded cowl, a gentle hump over the dials and lower at both sides. Everything above it is transparent.
  (Generate on a flat pure magenta or green background and key it out cleanly; no coloured fringe left.)
- The dashboard fills the full width, and continues down to the bottom edge.
- Dial cluster in the middle, in this arrangement: big round dial, small round dial above another small round dial in the centre, big round dial.
  The two big dials are the same size, about 26% of the picture height or larger, and are high up, right under the cowl, because the steering wheel covers the lower half.
- Left and right thirds: believable truck things such as vents, chunky switches, a radio, a glovebox. No readable text, no brand names, no logos.
- Look: realistic painted-photo game art, soft daylight from above, crisp and clean, mid-dark so white needles read well. Not cartoon, not dirty black mush: materials must be readable.

Characters:
- tipper: 1980s working truck. Dark olive-black painted metal, amber trim line, chrome-ringed dials, worn wood-grain panel, big toggle switches.
- hauler: older bonneted truck. Painted deep red metal dashboard, cream panel around the dials, chrome bezels, one round chrome vent each side.
- euro: modern European cab-over. Soft-touch charcoal and light grey plastic, thin satin metal rings, neat rectangular vents, a blank dark screen to the right.
- longnose: classic American long-nose. Rich burgundy padded vinyl with stitching, polished walnut panel, many chrome bezels and toggle switches.

## 2. Four steering wheels: wheel_tipper.png, wheel_hauler.png, wheel_euro.png, wheel_longnose.png
- Square, 1024x1024, transparent outside AND in the gaps between the spokes. Perfectly front-on, perfect circle, wheel centre exactly at the picture centre, rim touching about 2% from the edges. It will be rotated by code.
- Even soft light (no strong shadow on one side, since it spins). No badge text, no logos, no hands.
- tipper: thin black rim, two-spoke lower Y, plain round horn button, small wraps of amber tape on the rim. hauler: thin cream bakelite rim, three chrome spokes. euro: thick modern leather, four spokes, grey hub pad. longnose: polished wood rim, three drilled chrome spokes.

## 3. A nodding goat for the top of the dashboard (the joke)
- goat_body.png and goat_head.png: a glossy plastic bobble toy of a cheeky white mountain goat wearing a tiny yellow hard hat, slightly cross-eyed. Same style and light. The body sits with a round base and a visible little spring at the neck, no head. The head is separate, facing the viewer, neck centre at the bottom middle.
- Transparent, trimmed, about 512 px tall each. Generate the whole toy once first, then make the two parts match it.

## Finish
- `layout.json`: for each dash, the picture width and height, and for the four dials (`bigL`, `bigR`, `smallT`, `smallB`) the centre x, y and radius of the **blank face inside its ring**, in pixels. Measure them on the final picture, and check by drawing thin circles on top in `check_<truck>.png`. They must land on the ring's inner edge within 3 px. Also the y of the cowl's top edge at the centre (`top`).
- `sheet.png`: all pictures on a mid-blue background, so leftover fringe shows. Look at it yourself, and redo anything with fringe, text, an off-centre cluster, or non-round dials.
- Keep only final PNGs, check pictures, layout.json, sheet.png and any script used.
