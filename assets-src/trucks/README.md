# The other trucks

One folder each: `BRIEF.md` (what was asked for), `build_truck.py` and `paint.py` (which make `truck.glb`), and `renders/`.

1. Sizes live in `src/sim/trucks.js`. After changing one, run `node assets-src/trucks/specs.mjs` to refresh `specs.json`.
2. Rebuild from inside the truck's folder: `blender -b -t 4 --factory-startup --python-exit-code 1 -P build_truck.py`
3. Check it against the physics: `blender -b -t 4 --factory-startup --python-exit-code 1 -P ../check.py -- <id>` must print PASS.
4. From the project root, `python tools/pack_models.py <id>` writes the smaller copy the game loads: the painting as WebP, the shape as small steps, and the whole squeezed (`src/view/unpack.js` undoes it). `npm run test:models` compares every triangle with the original. The first truck, the passing traffic and the loads go the same way (`truck`, `truck_low`, `traffic`, `cargo`). Blender cannot read the packed files; always work from the ones in `assets-src`.

5. `-P ../eye.py -- <absolute path of this folder> <id>` must print EYE PASS: nothing is in front of the cab camera. `-P ../tip.py` with the same arguments must list only `Chassis`: the bed clears the cab when it tips.
6. The Workshop picture comes from `assets-src/menu/render.py` (`truck_<id>`), then `python tools/pack_menu.py`.

## The twelve-wheeler and the dumper

These two share `kit.py` (meshes, tyres, export, pictures) and `kit_paint.py` (brushes, dials, lettering). Each folder's `build_truck.py` and `paint.py` hold only that truck's own shapes and signs.

`remodel/brief.py` wrote the briefs. `fleet/` is the old builder that made the first, simpler versions of the six newest trucks. Nothing in the game comes from it now.

## The trailers

`trailers/build_trailer.py` makes all three side-tipping trailers. It borrows the mesh, tyre and paint helpers from the truck each one belongs to, and wears that truck's texture sheet in the game, so its GLB has no pictures in it.

1. Sizes are in `TRAILERS` in `src/sim/trucks.js`; run `node assets-src/trucks/specs.mjs` after changing one.
2. Build: `blender -b -t 4 --factory-startup --python-exit-code 1 -P assets-src/trucks/trailers/build_trailer.py -- <id>`
3. Check: `blender -b -t 4 --factory-startup --python-exit-code 1 -P assets-src/trucks/check_trailer.py -- <id>` must print PASS.
4. Pack: `python tools/pack_models.py trailer_<id>`

`bash tests/trucks.sh euro+t` drives a truck with its trailer (`+t`) down every road and tips it in every yard; `TRUCK=euro TRAILER=1 node tests/hill.mjs` is the hardest climb.
