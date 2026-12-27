# Steep Roads Implementation Plan

**Goal:** Ground that makes the cab switches worth using: climbs, descents, hairpins, overhangs, fords, hot brakes and fog.

**Architecture:** `src/sim/shape.js` holds the set pieces as pure functions of z (`Ramps` for height, `hairpin` for the line). `Track` uses them only
when a road has some, so older roads run the old formulas. Endless decides its set pieces in order, a leg at a time, and the planner keeps hazards off them.

**Spec:** `docs/superpowers/specs/2026-12-27-steep-roads-design.md`

## Global constraints

- `node tests/same.mjs` must stay unchanged for quarry, squeeze, goats, mud, bridge, night, shelf.
- The working tree already holds someone's uncommitted edits. Build on them, revert none, commit nothing unless asked.
- Scripts finish in about a minute; independent ones run together, six at most.

## Review focus

1. Stopping halfway up a climb, then pulling away: the truck must move. (Task 2)
2. Reversing back through a hairpin or down a climb on Endless: the same ground must be there. (Task 1)
3. Brakes already fully hot on a steep descent: the switches must still save the truck. (Task 3)
4. A tall load under an overhang must not touch the rock. (Task 2)
5. Leaving a road in the fog: the next road starts clear. (Task 4)

## Tasks

- [ ] **1. Climbs, descents, hairpins.** `Track.def.ramps [{z,len,grade}]`, `def.turns [{z,dir,r}]`; `EndlessTrack.pieces`. Test `tests/steep-track.mjs`:
  gradients reach their target within 2 points and never pass 24%; hairpins turn at least 135 degrees and are no tighter than 7.5 m; endless is the same built in one go or bit by bit.
- [ ] **2. Overhangs, fords, loose ground.** Zones `overhang`, `ford`, `loose`. Test `tests/steep-drive.mjs`: 4.2 m clear above every wheel track; the ford pushes towards the drop;
  the diff lock pulls harder on loose climbs; every truck restarts on 22%.
- [ ] **3. Hot brakes.** `Truck.heat` 0 to 1, `Truck.fade` 1 to 0.3. Test: foot brake alone fades on a long 18% descent; exhaust brake with low range stays under 0.3; a ford cools; older roads never fade for the robot.
- [ ] **4. Fog, signs, lamp, hints.** Zone `fog`; `Stage.setFog(k)`. Smoke from the wheels; a lamp on the dashboard and on the glass.
- [ ] **5. Three roads authored**, target times reset in the same proportion to the robot's time as before. `tests/same.json` rewritten for those only.
- [ ] **6. Everything run:** all suites, all trucks, and the game itself in the browser.
