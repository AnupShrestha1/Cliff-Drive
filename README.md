# खतरा घाट · Khatra Ghat

Drive a loaded Indian tipper truck along cliff roads that were never meant for one. Keep the wheels on the ledge, the boulders in the bed, and tip the lot over the edge at the far end.

**Play: https://anupshrestha1.com.np/Cliff-Drive/**

![The truck on the quarry road](docs/road.jpg)

Ten roads: a stranded bus to squeeze past, slabs that crack under the wheels, goats, mud, plank bridges, a night run, rockfalls, snow, and oncoming traffic with nowhere to go. Money from each load buys brakes, tyres, springs and paint.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Accelerate / brake and reverse | W S or arrows | pedals |
| Steer | A D or arrows | drag round the wheel |
| Handbrake | Space | |
| Tip the bed up / down | E Q | TIP UP / DOWN (in the yard) |
| Horn | H | horn button |
| Camera (chase, cabin, wheel, cliff) | C | camera button |
| Back to the last milestone | R | pause menu |
| Mirror, pause | M, P | pause menu and button |
| Headlights | L | on by themselves at night |

A gamepad works too.

## Running it

```
npm install
npm run dev      # http://localhost:5188
npm run build    # static site in dist/
npm test         # a robot drives all ten roads to the yard
npm run test:yard   # the robot turns, reverses to the log and tips on every road
```

`lab.html` (development only) stages any road at any point and takes pictures of it.

## How it is put together

- `src/sim/` is the game with no graphics: road shapes, truck physics (Rapier), boulders, traffic, goats. It runs in Node, which is how the tests drive it.
- `src/view/` draws it with Three.js. `src/ui.js` and `src/style.css` are the menus and dials. `src/audio.js` makes every sound in code.
- `src/levels.js` lists the ten roads.
- `assets-src/` holds the Blender models and the Python scripts that build them; `tools/make_textures.py` paints the rock, dirt and grass.

## Publishing

`npm run build`, then push the contents of `dist/` to the `gh-pages` branch. For a game portal, build with `VITE_PLATFORM=crazygames` or `VITE_PLATFORM=playgama` set.
