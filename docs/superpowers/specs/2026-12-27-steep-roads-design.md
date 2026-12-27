# Steep roads, overhangs, fords and fog: design

Agreed in conversation on 2026-12-27. The user asked for climbs, descents and uncomfortable U-turns "so you can actually use some of the
features", then for overhanging cliffs and water crossings, then for fog that hides the view on the maps where it fits.
Items marked *(my call)* were filled in by Claude and can be changed.

## Intent

The cab has an exhaust brake, low range and a diff lock, and the roads never ask for them. Give the driver ground that does.

## What was measured first

- No road was steeper than 13% or tighter than 12 m.
- Steeper ground alone is not enough: the foot brake never tired, so it held any hill by itself. On 18% the tipper runs to 52 km/h in nine
  seconds rolling freely, 33 with the exhaust brake, 34 in low range, and walks down at 3 with both.
- The road is a function of z, so it cannot run back over itself. It can turn about 145 degrees round a spur or into a gully.

## What the player meets

- **Climbs** of 15 to 22%, some with a loose patch where the diff lock pays.
- **Long descents** of 14 to 20%, some ending in a hairpin.
- **Hairpins** of about 9 m radius, wide enough for every truck and trailer to get round.
- **Overhanging cliffs.** Rock juts over the road. It clears every truck and load, and the chase camera ducks.
- **Deep fords.** Water drags, pushes towards the drop, and takes more grip the faster you go.
- **Hot brakes.** Long foot braking heats them, then they smoke and fade. Engine braking keeps them cool; a ford cools them fast.
- **Fog banks** *(my call: monsoon, gorge and snow, never the sunny coast)*. You see about 35 m. Headlights reach a little further.
- A sign stands before each of them, and a one-time hint names the switch that helps.

## Where

Endless, gentle first. Of the ten: Rockfall Gully, Snow Line and Danger Pass get the terrain, longer roads and new target times.
Plank Bridge gets fog only. The other roads keep their shape. Hot brakes are the same everywhere, and must not fade on the older roads.

## Constraints

- The seven older roads keep their ground, hazards and drive exactly (`tests/same.mjs`).
- The robot gets every truck and trailer through. No new downloads. Endless still builds in small slices and stays level in memory.

## Approaches considered

1. **Shape the existing road (chosen):** height and centre line gain set pieces, still functions of z. Everything downstream keeps working.
2. **A free 3D path with true switchbacks.** Real U-turns, but it replaces the road, ground, physics, tests and camera.
3. **Steeper numbers in the existing waves.** Cheap, but gives short humps rather than long hills, and steepens the hard corners too.

## Not included

True stacked switchbacks, new models, and changes to pay.
