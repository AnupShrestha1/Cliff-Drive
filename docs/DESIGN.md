# Khatra Ghat: Cliff Road Tipper

"Khatra ghat" is Hindi for "danger pass". Working title.

## What it is
Drive a loaded Indian tipper truck along a crumbling one-lane ledge cut into a mountain, squeeze past whatever is
blocking it, reach the dump site and tip your load. Feel and look reference: the BeamNG "Cars vs Cliff Roads" videos
(pale rock, broken dirt ledge, huge drop, wheels hanging over the edge, long tumbling crashes, cab and wheel cameras).

## What makes it its own game
- The load is real. Boulders ride loose in the bed, shift the weight in corners and bounce out if you are rough.
  You are paid for what arrives.
- The tipper works. You reverse to the edge and raise the bed yourself; a raised bed also makes the truck top-heavy.
- The road breaks. Edge slabs crack, then drop, when a heavy wheel sits on them.
- The horn matters. Oncoming drivers and animals react to it.

## Rules of the road
- One rigid truck on six sprung wheels, loose rocks, real rigid-body crashes with dents and parts coming off.
- Falling costs the run back to the last milestone, not the whole job.
- Pay = load delivered + care bonus + time bonus. Money buys engine, brakes, tyres, suspension, body sides and paint.

## Approaches weighed
1. Three.js + Rapier physics, terrain made in code (chosen): tiny download, works on phones, fits the portals.
2. Unity WebGL: richer tools, but a much bigger download, which costs players on every portal.
3. Soft-body like BeamNG: the real reference tech, far too heavy for a browser. Dents and loose parts stand in for it.

## Limits
- Playable within 10 s, desktop + touch, landscape + portrait.
- Light enough for the web, in million bytes as the host sends them: at most 5 before somebody new can drive, 20 for the whole game, 30 unpacked. `npm run test:weight` checks it. Whatever the first road does not need is fetched later, behind the curtain, never while driving.
- No brand names, no real people, no religious or political imagery (portal rules).
- No switchbacks that stack road over road in this version; corners follow the mountain in and out instead.
