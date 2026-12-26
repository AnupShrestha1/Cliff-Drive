// A truck standing still keeps its whole heap. node tests/parked.mjs ; exits 1 if any road loses a boulder in 12 s
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
await RAPIER.init();
let bad = 0;
for (const z of [60, 100, 180]) for (const i of [1, 2, 3, 9]) {
  const sim = new Sim(RAPIER, { level: { ...LEVELS[i], hazards: [] }, truck: process.env.TRUCK, trailer: !!process.env.TRAILER, cargo: process.env.CARGO, startZ: z }), n = sim.load.inBed;
  for (let k = 0; k < 720; k++) sim.step({ throttle: 0, brake: 0, steer: 0, hand: true });
  const a = sim.truck.pos.z, lost = n - sim.load.inBed; if (lost > 0) bad = 1;
  console.log(LEVELS[i].id, 'z', z, 'lost', lost, 'of', n, 'moved', (a - z).toFixed(2), 'tilted', (sim.trailer || sim.truck).toWorld(0, 1, 0, sim.truck.pos.clone()).sub((sim.trailer || sim.truck).pos).y.toFixed(3), 'state', sim.state);
  sim.dispose();
}
process.exit(bad);
