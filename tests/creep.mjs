import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
await RAPIER.init();
for (const z of [40, 95, 160, 240]) {
  const sim = new Sim(RAPIER, { level: { ...LEVELS[2], hazards: [] }, startZ: z });
  const p = sim.truck.pos.clone();
  for (let i = 0; i < 300; i++) sim.step({ throttle: 0, brake: 0, steer: 0 });
  const w = sim.truck.wheels;
  console.log(z, 'moved over 5s: x', (sim.truck.pos.x - p.x).toFixed(3), 'z', (sim.truck.pos.z - p.z).toFixed(3), 'dy', w.map((q) => q.dy.toFixed(3)).join(' '), 'omega', w.map((q) => q.omega.toFixed(3)).join(' '), 'cap', w.map((q) => q.sliding).join(''));
  sim.dispose();
}
