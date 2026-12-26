# Cliff Drive

Drive a loaded tipper truck along cliff roads that were never meant for one. Keep the wheels on the ledge, the boulders in the bed, and tip the lot over the edge at the far end.

**Play: https://anupshrestha1.com.np/Cliff-Drive/**

![The truck on the quarry road](docs/road.jpg)

Ten roads: a stranded bus to squeeze past, slabs that crack under the wheels, goats, mud, plank bridges, a night run, rockfalls, snow, and oncoming traffic with nowhere to go. Every boulder that arrives is worth money, and the ones heaped above the sides pay double, but they are also the first to bounce off. Money from each load buys brakes, tyres, springs, paint and nine more trucks, each with its own way of driving:

- **Three-wheeler**: cheap, narrow and light. Carries less, and leans.
- **Hauler**, **European cab-over** and **Long-nose**: a bonneted hill truck, a smooth motorway one and a chrome American.
- **Painted Rocket**: carved wood, bells and a tall crown, with high sides that keep the load in.
- **Six-by-six**: an army truck that drives all its wheels, for mud and snow.
- **Twelve-wheeler**: two steering axles and the biggest load without a trailer, but long in the bends.
- **Electric Tipper**: full pull from standstill, slows itself downhill, hums instead of rattling.
- **Quarry Dumper**: slow, strong, on huge tyres.

Boulders are only the first load. As roads open you are trusted with watermelons, which roll and burst; goats, which jump when you honk and bail out under parachutes; sofas, piled above the sides; and a grand piano, which pays the most and is all or nothing.

In the workshop the Hauler, the cab-over and the Long-nose can each swap its tipping bed for a jointed trailer. A trailer carries 25 to 40 per cent more boulders, cuts the corner on every bend, and tips sideways: pull up along the log and pour the load over the edge.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Accelerate / brake and reverse | W S or arrows | pedals |
| Steer | A D or arrows | drag round the wheel |
| Handbrake | Space | |
| Tip the bed up / down | E Q | TIP UP / DOWN (in the yard) |
| Horn | H | horn button |
| Camera (chase, cabin, wheel, cliff) | C | camera button |
| Back to the last milestone | R twice (once if the truck is stuck or empty) | pause menu |
| Both mirrors, pause | M, P | pause menu and button |
| Cab switches: engine, lights, hazard, wipers | I, L, B, N | switch panel |
| Cab switches: parking brake, exhaust brake, low range, diff lock | X, V, G, T | switch panel |

A gamepad works too: the D-pad flicks lights, parking brake, exhaust brake and low range.

## Running it

```
npm install
npm run dev      # http://localhost:5188
npm run build    # static site in dist/
npm test         # a robot drives all ten roads to the yard
npm run test:yard   # the robot turns, reverses to the log and tips on every road
npm run test:switches # does every cab switch do its job
npm run test:parked  # a parked truck must not shed its heap
node tests/load.mjs 3 1.5  # how much of the load survives one road (0 to 9) at a given pace
npm run test:cargo  # every load must start full and stay put while parked
bash tests/loads.sh drive   # the watermelons, goats, sofas and piano on all ten roads (or: yard)
node tests/again.mjs tipper  # a retry must be quick and start with the right load
node tests/pull.mjs 9 tipper # how much falls off just by pulling away gently (road, truck)
npm run test:trucks # the same ten roads in each of the older trucks, with and without their trailers
JOBS=6 bash tests/trucks.sh trike rocket army twelve electric dumper # and in the six newer ones
```

`lab.html` (development only) stages any road at any point and takes pictures of it.

## How it is put together

- `src/sim/` is the game with no graphics: road shapes, truck physics (Rapier), boulders, traffic, goats. It runs in Node, which is how the tests drive it.
- `src/view/` draws it with Three.js. `src/ui.js` is the menus and dials, styled by `src/menu.css` (between drives) and `src/style.css` (while driving); `src/signs.js` holds one hazard sign per road. `src/audio.js` makes every sound in code.
- `src/levels.js` lists the ten roads. `src/sim/trucks.js` lists the trucks and their trailers: size, weight, axles, price.
- `src/sim/cargo.js` lists the loads: pay, weight, grip, how they stack and what is said when one falls. `src/view/cargoview.js` draws them, and their splats, parachutes and splinters. The models and pictures come from `assets-src/cargo/`.
- `assets-src/` holds the Blender models and the Python scripts that build them; `tools/make_textures.py` paints the rock, dirt and grass.
- `assets-src/controls/` makes the pedals, switches, horn, mirror housing and dial (`BRIEF.md` says what each should be). `tools/pack_controls.py` packs the pictures into `public/ui/`, so any of them can be repainted under the same file name.
- `assets-src/menu/` makes the logo, buttons, workshop parts and truck pictures, and keeps the photograph of each road. `tools/pack_menu.py` packs them into `public/ui/` and `public/roads/`.

## Publishing

`npm run build`, then push the contents of `dist/` to the `gh-pages` branch. For a game portal, build with `VITE_PLATFORM=crazygames` or `VITE_PLATFORM=playgama` set.
