# Endless Road Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an Endless entry: one unbroken random road that builds ahead of the truck and is dropped behind it, one life, paid at every milestone.

**Architecture:** `EndlessTrack` extends the existing `Track`. It plans hazards and solves the centre line in 100 m legs, and every shape stays a pure function of `z`. `Sim` keeps physics only near the truck. The view turns the same shapes into meshes in small jobs, one per frame. The ten roads keep using the current code path.

**Tech Stack:** Three.js 0.188, Rapier 0.21 (compat), Vite 8, plain Node scripts for tests. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-endless-road-design.md`

## Global Constraints

- The ten roads must look, drive and pay exactly as they do now.
- Memory and the number of physics bodies must stay level however far the truck goes.
- Building the next stretch must not cause a visible stutter. Check on a real phone before polishing anything else.
- The simulation must keep running in Node without graphics.
- No new models, textures or packages.
- Pay is kept after a fall. There is no "back to the last milestone" in endless.
- Player-facing text is English, in the plain voice of `src/ui.js`.
- **Before Task 1:** the other sessions' work in this folder must be committed. Then branch `endless` from it. Never commit their files.
- Test scripts: each finishes in about a minute. Run independent ones together, at most six at a time.

## What was measured while planning (desktop, outside the browser)

| Finding | Consequence |
|---|---|
| Solving 100 m legs with 100 m spare on each side matched one long solve to under 0.0001 mm (12 passes) | Legs are safe. Use a **fixed** pass count: the current early exit depends on the whole road and shifted it 3.6 mm |
| With 40 passes all 240 sampled legs could hold a bridge with a straight approach; with 12 passes only 55 could | 40 passes |
| 25 m of ground: about 10 ms for shapes, 5 ms for colliders, rare spikes over 60 ms | Split into jobs of one sheet or one collider |
| With today's loads (60 to 72 boulders) the bot fell where a bridge followed a 13 m bend by 14 m, and stuck in mud on an 11% climb | Planner rules in Task 2 |

## Review Focus

1. **Reversing a long way.** The ground must still be there, bridges included. (Task 3)
2. **The builder falls behind** on a slow device or at speed. The truck must never drive off the end of the built road. (Task 3)
3. **The tab is closed mid-run.** Money and best distance up to the last milestone are kept. (Task 6)
4. **A run ends before the first milestone.** The result shows the distance and $0, with no crash or `NaN`. (Task 6)
5. **An oncoming vehicle appears mid-run.** No freeze: adding a light makes Three.js rebuild every material. (Task 5)

## Files

| File | Responsibility |
|---|---|
| `src/sim/track.js` (modify) | Expose the pieces `EndlessTrack` needs |
| `src/sim/endless.js` (create) | `EndlessTrack`, `endlessLevel` |
| `src/sim/planner.js` (create) | Chooses hazards for one leg |
| `src/sim/world.js` (modify) | Rolling ground and hazards; how an endless run ends |
| `src/view/terrain.js` (modify) | Share sheet geometry, plants and rubble by range |
| `src/view/endlessterrain.js` (create) | Sections, haze, valley tiles, water |
| `src/view/props.js`, `levelview.js` (modify) | Props added and removed per leg |
| `src/save.js`, `main.js`, `ui.js`, `style.css` (modify) | Pay, best distance, menu, HUD, result |
| `src/dev/lab.js` (modify) | `lab.endless(seed, z)` |
| `tests/endless-track.mjs`, `endless-plan.mjs`, `endless-roll.mjs`, `endless-pay.mjs`, `endless-drive.mjs`, `same.mjs` (create) | Tests |

---

### Task 1: A road that can be extended

**Files:** Modify `src/sim/track.js`; create `src/sim/endless.js`, `tests/same.mjs`, `tests/endless-track.mjs`

**Interfaces — Produces:**
- `Track.prototype.lay(hazards)`: everything the constructor now does from `layLine` onwards. `Track.prototype.halfAt(z)` and `roughAt(z)` return `halfBase` and `rough`, and replace direct uses in `halfDrop`, `halfWall`, `roadY`. `Track.prototype.potholesNear(z)` returns `this.potholes`. `Track.prototype.fitFor(h)` returns one `fits` entry. `export function solveBend(base, b)`.
- `Track.prototype.sheet(name, z0, z1, step)`, name `'road' | 'drop' | 'wall'`, returns the same fields as today's sheets. `build()` calls it three times.
- `LEG = 100`, `endlessLevel(seed)` → `{ id: 'endless', name: 'Endless', hi: 'अनंत', endless: true, ready: true, theme, rain, stones: 60, milestones: [], hazards: [], track: { seed, side } }`
- `class EndlessTrack extends Track { constructor(level); extend(toZ); solvedTo: number; legs: Map<number, Leg> }` where `Leg = { n, zones, hazards, milestone }`

**Values:** `length = 1e9` (finite, so `smooth()` never sees `Infinity - Infinity`). Waves `[19, 135]` and `[2.9, 61]`, scaled by `0.65 + 0.35 * smooth(0, 1500, z)`; the first wave's phase drifts by `1.2 * noise1(z * 0.004, seed + 1)`. Hills `[2.6, 190]` and `[0.3, 55]`, grade 0. `halfAt` goes 2.7 → 2.4 and `roughAt` 0.8 → 1.35 over 0 to 1,500 m. Potholes per 100 m go 4 → 10. Theme is one of coast, monsoon (rain 0.5), gorge, snow, chosen by the seed.

- [ ] **Step 1: Record the ten roads.** `tests/same.mjs` hashes, for every level after `prepare`, all three sheets of `track.build()` and `cx`/`hy`/`halfDrop` at each metre. `--write` saves `tests/same.json`; without it, assert equality. Run `node tests/same.mjs --write` **before touching `track.js`**. Also save the output of `npm test`, `npm run test:yard` and `npm run test:trucks`, and the size of a fresh build, to compare against in Task 7.
- [ ] **Step 2: Refactor `Track`** into the methods above. Run `node tests/same.mjs`. Expected: `10 roads unchanged`.
- [ ] **Step 3: Write `tests/endless-track.mjs`.** At this stage `extend` uses a stub that puts one 15 m bridge at `100n + 50` in every fourth leg.

```js
const all = new EndlessTrack(endlessLevel(5)); all.extend(3000);
const bit = new EndlessTrack(endlessLevel(5)); for (let z = 100; z <= 3000; z += 100) bit.extend(z);
for (let z = -20; z < 3000; z++) assert(Math.abs(all.cx(z) - bit.cx(z)) < 1e-6);       // same however it is built
const before = bit.cx(1500); bit.extend(4000); assert.equal(bit.cx(1500), before);      // the past never moves
for (let z = 20; z < 2950; z++) { assert(1 / Math.abs(all.curvature(z)) > 11.9); assert(Math.abs(Math.tan(all.pitch(z))) < 0.13); }
const a = all.sheet('drop', 500, 525, 1), b = all.sheet('drop', 525, 550, 1), w = a.cols * 3;
assert.deepEqual(a.pos.slice(-w), b.pos.slice(0, w));                                    // sections meet exactly
assert.deepEqual(endlessLevel(6), endlessLevel(6));                                      // a seed always gives the same road
```

- [ ] **Step 4: Run it.** Expected: FAIL, module not found.
- [ ] **Step 5: Implement `EndlessTrack`.** `extend(toZ)` plans legs up to `toZ + 200`, then solves each missing leg over `[start - 100, end + 100]`, exactly 40 passes, bend weight 3, bridges `3e5` from `z - 30` to `z + len + 10`, and keeps only its own 100 m.
- [ ] **Step 6: Run both tests.** Expected: PASS.
- [ ] **Step 7: Commit** `track.js`, `endless.js`, the two tests and `same.json`: "Let a road be laid leg by leg".

### Task 2: Hazards that are always fair

**Files:** Create `src/sim/planner.js`, `tests/endless-plan.mjs`; modify `src/sim/endless.js`

**Interfaces — Produces:** `hardness(z)` → 0..1, `smooth(0, 1500, z)`. `planLeg(n, rand, { theme, last, gradeOver(a, b), bridgeFits(zone) })` → `Leg`. Zones and hazards use the exact shapes in `src/levels.js`.

**Rules:**
- Leg 0 has nothing in it. Each later leg `n` has `milestone = 100n`, and nothing within 8 m of it.
- One feature per leg at first. A second is added with chance `hardness`. Features in a leg are at least 14 m apart.
- Never the same kind twice in a row. Mud only in monsoon, ice only in snow.
- `oncoming` and `bridge` take the whole leg. Oncoming: `wide-wall` zone at `100n + 10`, len 20, amount 2.7; `bay = 100n + 20`, `from = 100n + 58`.
- Bridge: len 12 to 17, `z` between `100n + 40` and `100n + 74`. `bridgeFits` solves the line with the bridge in it and needs radius ≥ 40 m from `z - 22` to `z + len + 5`, and ≥ 12 m everywhere. If nothing fits, draw another kind.
- Mud and ice need `gradeOver` < 0.05 across their length. If nothing fits, draw another kind.
- Slabs 7 to 9 m, growing to 16. Rockfall 5 to 10. Goats 3 to 5. Slide 11 to 14 with a `wide-drop` 20 m long, amount 0.8. Stream 8 m. Mud and ice 16 to 28 m. Bank 16 to 28 m, amount 0.5 to 1.

- [ ] **Step 1: Write `tests/endless-plan.mjs`:** seeds 1 to 40, 30 legs each. Assert each rule above, plus: every theme appears, every hazard kind appears, the same seed gives a deeply equal plan, and mean features per leg over legs 16 to 30 is at least 1.4 times that over legs 1 to 5.
- [ ] **Step 2: Run it.** Expected: FAIL, `planLeg` not found.
- [ ] **Step 3: Implement `planLeg`** and replace the stub in `extend`. Add `fits` through `fitFor` once the leg is solved.
- [ ] **Step 4: Run** `endless-plan`, `endless-track` and `same`. Expected: PASS.
- [ ] **Step 5: Commit:** "Plan fair hazards for an endless road".

### Task 3: Physics that rolls with the truck

**Files:** Modify `src/sim/world.js`; create `tests/endless-roll.mjs`, `tests/endless-drive.mjs`

**Interfaces — Produces:**
- `sim.addZone(z)` and `sim.addHazard(h)`, split out of `buildHazards` in the same order (so the ten roads draw the same random numbers). Each returns the things it made. `sim.removeThings(list)` undoes it, including `info` and the `slabs`, `planks`, `beams`, `vehicles`, `goats`, `falls` lists.
- `sim.roll(jobs = 1)`: does at most `jobs` pieces of building or clearing. `sim.step` calls it once.
- `sim.groundReady(z0, z1)` → boolean.
- Events `{ type: 'leg', add: Leg, things }`, `{ type: 'leg', drop: n }` and `{ type: 'spent' }`. `sim.distance` = whole metres of `progress`.

**Values:** ground sections 25 m, colliders from 75 m behind to 100 m ahead of the truck. Hazards from 200 m behind to 200 m ahead. Centre line solved to 800 m ahead. Spilled boulders and fallen rocks more than 75 m behind are retired.

**Behaviour:** the window follows the truck, not its furthest point, so ground, slabs and bridges come back when it reverses. Goats, rockfalls and oncoming vehicles do not come back once passed. If ground within 50 m of the truck is missing, `roll` builds it at once whatever the budget. Endless skips the chute, the logs and the yard. An empty bed for 1.6 s sets `state = 'done'` and emits `spent`.

- [ ] **Step 1: Write `tests/endless-roll.mjs`,** moving the truck body directly rather than driving:

```js
// 1 km and 4 km in: the same amount of everything
assert(Math.abs(at4k.bodies - at1k.bodies) <= 40); assert(at4k.colliders <= at1k.colliders * 1.3); assert(at4k.info <= at1k.info * 1.3);
// going back 300 m over a bridge: a ray straight down at every metre hits road, plank or beam
// starved builder: replace sim.roll with () => sim.roll.call(sim, 0) and drive at 14 m/s for 400 m; groundReady(z, z + 50) at every step
// emptying the bed: 'spent' once, state 'done'; falling: 'fallen' once, no 'spent'
```

- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.** Run `endless-roll` and `same`, then `bash tests/all.sh`. Expected: PASS, and all ten roads `REACHED YARD`. If `all.sh` hits its own 50 s limit because of today's heavier loads, raise the limit and say so.
- [ ] **Step 4: Write `tests/endless-drive.mjs seed metres`.** The bot drives and prints `OK`, `FELL` or `STUCK` with the hazard nearest to the truck, boulders left and ms per step. Honour `TRUCK` and `TRAILER` as `tests/drive.mjs` does.
- [ ] **Step 5: Drive** seeds 1 to 12 for 600 m, six at a time, starting half of them at 1,500 m. Expected: 12 `OK`. Fix the planner rule for any failure. Do not weaken the bot check.
- [ ] **Step 6: Commit:** "Roll the ground and hazards along with the truck".

### Task 4: Cliffs that build ahead, then the phone check

**Files:** Modify `src/view/terrain.js`, `src/view/levelview.js`, `src/dev/lab.js`; create `src/view/endlessterrain.js`; extend `tests/same.mjs`

**Interfaces — Produces:** from `terrain.js`: `sheetGeometry(track, sheet, name, theme, inner)`, `plantRange(track, theme, sheets, [z0, z1], r, low)` and `rubbleRange(...)`, each returning a `Group`. `class EndlessTerrain { root; constructor(track, theme, { low }); update(z); tick(t); dispose() }`, matching what `LevelView` uses from `buildTerrain`.

**Values:** detail 25 m sections from −75 m to +250 m, plants per 50 m. Coarse 50 m sections (step 2.5) from −400 m to +600 m. A coarse section is removed only when the detail covering it is on screen. Fog density is at least 0.0035, so the far end at 600 m is about 1% visible. Valley tiles 200 m long from −600 m to +800 m, offset by `rawX(z) * 0.4`. Water follows the truck.

- [ ] **Step 1: Extend `same.mjs`** with a hash of every geometry attribute and instance matrix from `buildTerrain` for all ten roads (it runs in Node with `A.tex = {}`). Write the hashes before editing.
- [ ] **Step 2: Extract the helpers.** The random numbers must be drawn in the same order. Run `same`. Expected: unchanged.
- [ ] **Step 3: Seams.** Build each sheet one metre longer at both ends, compute normals over all of it, then index only the inner part. Add to `endless-track.mjs`: normals on the shared row of neighbouring sections differ by less than 0.001.
- [ ] **Step 4: Implement `EndlessTerrain`** with a queue of small jobs (one sheet, one geometry, one plant group). `update` runs jobs until 3 ms have gone, at least one per frame, nearest first. Dispose geometry and instance buffers of dropped sections.
- [ ] **Step 5: Add `lab.endless(seed, z)`** and take pictures at 0, 700 and 2,000 m in all four themes, from chase, cabin and mirror. Look for seams, light steps, a visible end of the road and popping. Fix what shows.
- [ ] **Step 6: Phone check, with the user.** Serve with `npm run dev -- --host` and drive 1 km of endless and Danger Pass on a real phone, logging frame times. Pass: the 95th-percentile frame is no worse than 1.15 times Danger Pass, and no building job takes over 12 ms. **Stop and show the user the numbers.** If it fails, move sheet building to a worker (approach 2 in the spec) before going on.
- [ ] **Step 7: Commit:** "Draw an endless road in sections".

### Task 5: Hazards and signs that come and go

**Files:** Modify `src/view/props.js`, `src/view/levelview.js`

**Interfaces — Consumes:** the `leg` events from Task 3. **Produces:** `props.addLeg(leg, things)`, `props.dropLeg(n)`. The current `build…` methods take the list they draw and the group they add to, and the constructor calls them with the whole road, so the ten roads are unchanged. Streams move into the leg's group.

- One headlight `SpotLight` lives in the scene for the whole endless run and is moved to the nearest live oncoming vehicle.
- Warning-board textures are cached by their text. Milestones read the distance driven: `100`, `200` and so on.
- Before the curtain opens, one of each prop is compiled off screen with `renderer.compile`.

- [ ] **Step 1: Add a dev check, `lab.soak(seed, metres)`:** the bot drives with the view attached and it returns `renderer.info.memory` and draw calls at each kilometre, the longest frame, and `renderer.info.programs.length` after 200 m and at the end.
- [ ] **Step 2: Run `lab.soak(3, 3000)`.** Expected before the change: hazards are missing after the first 200 m.
- [ ] **Step 3: Implement.** Expected: geometries, textures and draw calls at 3 km are within 15% of 1 km, draw calls are at most 1.5 times Danger Pass, and the program count does not change after 200 m.
- [ ] **Step 4: Compare pictures** of all ten roads at two points each with ones taken before the change. Expected: no visible difference.
- [ ] **Step 5: Commit:** "Bring hazards and signs in and out with the road".

### Task 6: The run: menu, pay, HUD, result

**Files:** Modify `src/save.js`, `src/main.js`, `src/ui.js`, `src/style.css`; create `tests/endless-pay.mjs`

**Interfaces — Produces:** `milestonePay(n, aboard)` in `save.js`; new save fields `far: 0` (best metres) and `runs: 0`; `ui.ended(result)`.

**Pay:** `round10(min(780, 120 + 60 * (n - 1)) * aboard / 60)`. A full load earns about $7,700 over 1,500 m, against $7,000 base pay for Danger Pass.

- [ ] **Step 1: Write `tests/endless-pay.mjs`:**

```js
assert.equal(milestonePay(1, 60), 120); assert.equal(milestonePay(12, 60), 780); assert.equal(milestonePay(40, 60), 780);
assert.equal(milestonePay(12, 30), 390); assert.equal(milestonePay(5, 0), 0);
```

- [ ] **Step 2: Implement `milestonePay`.** Run. Expected: PASS.
- [ ] **Step 3: Menu.** Endless is `pick === LEVELS.length`, last in the road list, shut until `save.open > 1`. Facts line: `Best 1,810 m · 60 boulders`. Tip: `One life. Every milestone pays for what is still in the bed.` While shut: `Deliver on Quarry Road to open it.` Each start uses a new random seed. The workshop opened from endless goes to the last normal road, so `LEVELS[index]` stays valid.
- [ ] **Step 4: Driving.** At each milestone add the pay to `save.money`, set `save.far = max(save.far, sim.distance)`, call `store()`, and toast `+$540` with `52 of 60 boulders on board`. The HUD's progress strip is replaced by distance, best and money earned this run, plus metres to the next milestone. Boulder count stays where it is.
- [ ] **Step 5: Ending.** `fallen` plays the tumble, then shows the result. `spent` shows it after 0.9 s. The pause menu offers `Keep driving` and `End this run`, with no milestone rescue, and `R` does nothing. Result: a heading (`Over the edge`, `Nothing left to carry` or `Run ended`), distance, `New best` when beaten, earnings, and buttons `Drive again`, `Workshop`, `All roads`. The coach never mentions milestones to go back to or the dump yard.
- [ ] **Step 6: Check in the browser** with `window.__game`, desktop and 375 × 812: a fall at 40 m shows the distance and $0; a fall after milestone 2 shows the sum of both; reloading the page mid-run keeps the money and best distance; an old save without `far` loads; then one of the ten roads still pays, rescues and unlocks as before.
- [ ] **Step 7: Commit:** "Add Endless to the menu, with pay at every milestone".

### Task 7: Prove it over distance

**Files:** Modify `package.json`, `README.md`

- [ ] **Step 1:** Add `"test:endless"`, which runs the endless tests, at most six at a time.
- [ ] **Step 2: Bot drives,** in batches: tipper, 24 seeds × 1,500 m; each other truck and each trailer, 4 seeds × 1,000 m from 1,000 m in; two seeds × 5,000 m. Expected: all `OK`. Report any failure with its seed and hazard.
- [ ] **Step 3:** `lab.soak(9, 5000)`: the limits from Task 5 hold between 1 km and 5 km.
- [ ] **Step 4:** `npm run build`. Compare `dist` with a build from before Task 1. Expected: under 15 KB more, compressed.
- [ ] **Step 5:** Run `same`, `npm test`, `npm run test:yard` and `npm run test:trucks`. Expected: no change from the results recorded before Task 1.
- [ ] **Step 6:** Add Endless to the README's road list and test commands. Commit: "Test endless over distance and describe it".
