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

A new player is offered a **driving lesson** first: a short, safe road of its own, about two minutes long, that teaches one thing at a time, from the pedals to tipping the load. Mistakes only put you back a little way. It can be skipped, and "Driving lesson" in the menu brings it back at any time. Passing pays $200, once.

**Endless** opens once Quarry Road is delivered: one unbroken road that is made up afresh for every run, builds itself ahead of the truck and is taken away behind it. There is no dump yard and only one life. Every 100 m milestone pays on the spot for what is still in the bed, more and more as you go, and the money is yours even if you go over the edge.

Endless, and the last three roads (Rockfall Gully, Snow Line and Danger Pass), also have long climbs and descents, hairpins, rock that hangs over the road, fords and loose stones, and this is where the cab switches earn their place. The foot brake heats up on a long hill and fades: hold the truck with the exhaust brake (V) and low range (G) instead. Low range also gets you up, the diff lock (T) helps on loose stones, and a ford pushes the truck towards the edge while it cools the brakes. Fog closes in on Plank Bridge, Snow Line, Danger Pass and most Endless roads.

Every road is one job, with its load already chosen: boulders on Quarry Road and Rockfall Gully; watermelons, which roll and burst, on The Squeeze and Broken Shelf; goats, which jump when you honk and bail out under parachutes, on Goat Bend and Snow Line; sofas, piled above the sides, on Red Mud and Night Shift; and a grand piano, which pays the most and is all or nothing, on Plank Bridge and Danger Pass.

Red Mud, Broken Shelf and Snow Line are trailer jobs. The Hauler, the cab-over and the Long-nose pull one themselves; if you drive anything else, a truck is lent to you for the trip. A trailer carries 25 to 40 per cent more, cuts the corner on every bend, and tips sideways: pull up along the log and pour the load over the edge.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Accelerate / brake and reverse | W S or arrows | pedals |
| Steer | A D or arrows | drag round the wheel |
| Handbrake | Space | |
| Tip the bed up / down | E Q | TIP UP / DOWN (in the yard) |
| Horn | H | horn button |
| Camera (chase, far, cabin, wheel, cliff) | C | camera button |
| Automatic or manual gears | U | A / M button |
| Higher / lower gear (manual) | K J | arrow buttons |
| Back to the last milestone (not on Endless) | R twice (once if the truck is stuck or empty) | pause menu |
| Look round in the cabin | drag with the mouse | drag on the road |
| Both mirrors, pause | M, P | pause menu and button |
| Cab switches: engine, lights, hazard, wipers | I, L, B, N | switch panel |
| Cab switches: parking brake, exhaust brake, low range, diff lock | X, V, G, T | switch panel |

A gamepad works too: the D-pad flicks lights, parking brake, exhaust brake and low range. Press the right stick for manual gears; the shoulder buttons then change gear, and tip the bed once you are in the yard.

## Developer mode

Add `?dev` to the address (https://anupshrestha1.com.np/Cliff-Drive/?dev, or http://localhost:5188/?dev) and every road, truck, paint and part is unlocked, with $999,999 to spend. It has a save of its own, so your real progress stays as it was; "Leave dev mode" in the menu goes back to it.

Phones start at picture level 1, try level 2 after a smooth drive and go back down when it stutters. On a phone, add `?gfx=0` to `?gfx=3` to hold one level and see the speed; a tap on the bar shows the next level.

## Running it

```
npm install
npm run dev      # http://localhost:5188
npm run build    # static site in dist/
npm test         # a robot drives all ten roads to the yard
npm run test:yard   # the robot turns, reverses to the log and tips on every road
npm run test:switches # does every cab switch do its job
npm run test:gears    # changing gear by hand
npm run test:lesson   # the driving lesson: robots drive it, then the real game in a hidden Edge or Chrome
npm run test:pace     # the rule that picks a phone's picture level
npm run test:weight   # is the game still light: builds it, weighs it, and starts it in a hidden Edge or Chrome
npm run test:endless  # the endless road: shape, hazards, picture, pay, and a robot on six of them
bash tests/endless.sh long  # every truck and trailer on it, and two runs of 5 km (about half an hour)
node tests/endless-drive.mjs 7 1500 # one endless road: its number, how many metres, from where
npm run test:steep   # hills, hairpins, fords, overhangs, loose stones and hot brakes, one at a time
node tests/steep-drive.mjs turn euro 0 # one truck round a hairpin (0 to 3)
node tests/milestones.mjs euro+t # calling the crane is safe at every milestone
npm run test:parked  # a parked truck must not shed its heap
node tests/load.mjs 3 1.5  # how much of the load survives one road (0 to 9) at a given pace
npm run test:cargo  # every load must start full and stay put while parked
bash tests/loads.sh drive   # the watermelons, goats, sofas and piano on all ten roads (or: yard)
node tests/jobs.mjs         # every road's load suits every truck
bash tests/jobs.sh tipper   # every road and dump yard with the load it has in the game
node tests/again.mjs tipper  # a retry must be quick and start with the right load
node tests/pull.mjs 9 tipper # how much falls off just by pulling away gently (road, truck)
npm run test:trucks # the same ten roads in each of the older trucks, with and without their trailers
JOBS=6 bash tests/trucks.sh trike rocket army twelve electric dumper # and in the six newer ones
```

`lab.html` (development only) stages any road at any point and takes pictures of it. In its console, `lab.endless(7, 500)` goes 500 m along endless road 7, and `await lab.soak(-7, 3000)` drives it for 3 km and reports memory, drawing work and slow pictures (reload the page first: programs made for another road hide the ones that come too late).

## How it is put together

- `src/sim/` is the game with no graphics: road shapes, truck physics (Rapier), boulders, traffic, goats. It runs in Node, which is how the tests drive it.
- `src/view/` draws it with Three.js. `src/ui.js` is the menus and dials, styled by `src/menu.css` (between drives) and `src/style.css` (while driving); `src/signs.js` holds one hazard sign per road. `src/audio.js` makes every sound in code.
- `src/sim/endless.js` is the road without an end: it is laid in legs of 100 m, and any stretch can be worked out again from the road's number alone. `src/sim/planner.js` picks each leg's hazards by fixed rules of fairness. `src/sim/world.js` keeps ground and hazards only near the truck, `src/view/endlessterrain.js` draws it in sections, and what it pays is in `src/save.js`.
- `src/sim/shape.js` has the long hills and the hairpins, for hand-made roads and Endless alike.
- `src/view/cabview.js` is the driver's view: the camera sits inside the truck's own cab, with live dials, wipers, rain on the glass, door mirrors and the goat. Where they go is in `src/view/cabs.json`, which `node tools/measure_cabs.mjs` measures from the truck models. Run it again after changing a truck; with `--check` it only says whether the file is up to date.
- `src/levels.js` lists the ten roads, and what each one carries (`cargo`, and `tow` for a trailer). `src/sim/trucks.js` lists the trucks and their trailers: size, weight, axles, price.
- `src/lesson.js` is the driving lesson: its steps, what each says for touch, keys and gamepad, and when it is done. `src/school.js` and `src/school.css` show it, and its road is `LESSON` in `src/levels.js`.
- `src/sim/cargo.js` lists the loads: pay, weight, grip, how they stack and what is said when one falls. `src/view/cargoview.js` draws them, and their splats, parachutes and splinters. The models and pictures come from `assets-src/cargo/`.
- `assets-src/` holds the Blender models and the Python scripts that build them; `tools/make_textures.py` paints the rock, dirt and grass.
- `assets-src/controls/` makes the pedals, switches, horn, mirror housing and dial (`BRIEF.md` says what each should be). `tools/pack_controls.py` packs the pictures into `public/ui/`, so any of them can be repainted under the same file name.
- `assets-src/menu/` makes the logo, buttons, workshop parts and truck pictures, and keeps the photograph of each road. `tools/pack_menu.py` packs them into `public/ui/` and `public/roads/`.

## Publishing

`npm run build`, then push the contents of `dist/` to the `gh-pages` branch. For a game portal, build with `VITE_PLATFORM=crazygames` or `VITE_PLATFORM=playgama` set.
