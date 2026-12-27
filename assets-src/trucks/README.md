# The other trucks

One folder each: `BRIEF.md` (what was asked for), `build_truck.py` and `paint.py` (which make `truck.glb`), and `renders/`.

1. Sizes live in `src/sim/trucks.js`. After changing one, run `node assets-src/trucks/specs.mjs` to refresh `specs.json`.
2. Rebuild from inside the truck's folder: `blender -b -t 4 --factory-startup --python-exit-code 1 -P build_truck.py`
3. Check it against the physics: `blender -b -t 4 --factory-startup --python-exit-code 1 -P ../check.py -- <id>` must print PASS.
4. From the project root, `node tools/pack_truck.mjs assets-src/trucks/<id>/truck.glb public/models/<id>.glb` writes the smaller copy the game loads.

## The six in `fleet/`

The three-wheeler, Rocket, six-by-six, twelve-wheeler, electric and dumper share one builder: `fleet/build.py` makes the chassis, bed, wheels and doors from `specs.json`, `fleet/bodies.py` holds the six fronts, and `fleet/paint.py` paints the signs. From this folder:

1. Paint: `python fleet/paint.py <id>`
2. Build: `blender -b -t 4 --factory-startup --python-exit-code 1 -P fleet/build.py -- <id> model`. In place of `model`, `draft front34 rear34` or `render front34` takes pictures.
3. Check and pack as in steps 3 and 4 above.
4. The Workshop picture comes from `assets-src/menu/render.py` (`truck_<id>`), then `python tools/pack_menu.py`.

## The trailers

`trailers/build_trailer.py` makes all three side-tipping trailers. It borrows the mesh, tyre and paint helpers from the truck each one belongs to, and wears that truck's texture sheet in the game, so its GLB has no pictures in it.

1. Sizes are in `TRAILERS` in `src/sim/trucks.js`; run `node assets-src/trucks/specs.mjs` after changing one.
2. Build: `blender -b -t 4 --factory-startup --python-exit-code 1 -P assets-src/trucks/trailers/build_trailer.py -- <id>`
3. Check: `blender -b -t 4 --factory-startup --python-exit-code 1 -P assets-src/trucks/check_trailer.py -- <id>` must print PASS.
4. Pack: `node tools/pack_truck.mjs assets-src/trucks/trailers/<id>.glb public/models/trailer_<id>.glb`

`bash tests/trucks.sh euro+t` drives a truck with its trailer (`+t`) down every road and tips it in every yard; `TRUCK=euro TRAILER=1 node tests/hill.mjs` is the hardest climb.
