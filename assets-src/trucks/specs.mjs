// node assets-src/trucks/specs.mjs : writes specs.json, the truck sizes the Blender side reads, from src/sim/trucks.js
import { writeFileSync } from 'node:fs';
import { TRUCKS, COUPLING } from '../../src/sim/trucks.js';
const out = {};
for (const t of TRUCKS) out[t.id] = { R: t.R, front: t.front, back: t.back, hinge: t.hinge, bed: t.bed, grip: t.wheels.map((w) => +(w.w + 0.035).toFixed(3)), door: t.door, mirror: t.mirror, wheels: t.wheels.map(({ name, x, z, steer }) => ({ name, x, z, steer })) };
const rail = { hauler: 1.04, euro: 1.09, longnose: 1.05 }; // top of each tractor's bare frame rails
out.trailers = {};
for (const t of TRUCKS) if (t.trailer) {
  const r = t.trailer; // swing: how far the tractor's tail corner reaches from the kingpin; neck: the lowest the trailer may hang above it
  out.trailers[t.id] = { R: t.R, front: r.front, back: r.back, hinge: r.hinge, bed: r.bed, king: r.king, coupling: COUPLING, swing: +(Math.hypot(t.back - r.king, 1.25) + 0.12).toFixed(3), neck: 1.32, rail: rail[t.id], wheels: r.wheels.map(({ name, x, z }) => ({ name, x, z })) };
}
writeFileSync(new URL('./specs.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
