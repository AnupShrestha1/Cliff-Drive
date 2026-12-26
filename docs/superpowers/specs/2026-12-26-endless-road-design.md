# Endless road: design

Approved in conversation on 2026-12-26. Items marked *(my call)* were filled in by Claude and can be changed.

## Intent

One unbroken road that builds ahead of the truck and disappears behind it. It gives players a reason to come back
after the ten roads *(my reading of the why)*.

## Decided by the user

- One unbroken road, not a chain of stages.
- No dump yards at first.
- One life: going over the edge ends the run, and the money already earned is kept.

## What the player meets

```
 1,240 m    BEST 1,810 m     $2,350
 58/60 boulders      next milestone 60 m
```

- **Start:** an Endless entry after the ten roads, open once the first road has been delivered. Any truck or trailer
  the player owns works.
- **Road:** new every run, in one random landscape for the whole run. All current hazards can appear, always with clear
  road between them.
- **Difficulty:** gentle at first, then narrower with hazards closer together. Hardest from about 1,500 m.
- **Pay:** every milestone pays for each boulder still aboard. Later milestones pay more. Money is saved as it is earned.
- **End:** falling, emptying the bed or quitting ends the run. The result shows distance, best distance and earnings.
- There is no "back to the last milestone" in endless.

## Constraints

- The ten roads must look, drive and pay exactly as they do now.
- Memory and the number of physics bodies must stay level however far the truck goes.
- Building the next stretch must not cause a visible stutter. Check this on a real phone before polishing anything else.
- The simulation must keep running in Node without graphics, because the tests drive it that way.
- Almost no added download: no new models or textures.

## Approaches considered

1. **Short sections built in small slices ahead of the truck (chosen).** Reuses the current road and cliff shapes. Costs
   care in spreading the work over frames.
2. **The same sections built on a background thread.** Smoothest, but the physics ground still has to be added on the
   main thread, and it brings a second copy of the code to load. Keep it as the fallback if slices stutter on a phone.
3. **Long legs, each built whole and swapped behind a tunnel or landslide.** Simplest, but the road would not really be
   unbroken and every swap would be a long pause.

## Proof it works

- The test bot drives several kilometres on many random roads, with each truck and with trailers.
- The ten roads still pass their existing tests.
- Memory, physics bodies and drawn objects are level between 1 km and 5 km.
- Neighbouring sections meet with no gap and no step.

## Not included

Yards, a shared daily road, online leaderboards, and landscapes that change during a run.

## Left to the builder

Section length, how far ahead to build, exact pay and difficulty numbers, and the wording on the result screen.

## Before building

Other sessions have uncommitted work in the same files. Start once that work is committed.
