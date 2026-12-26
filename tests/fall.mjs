import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
await RAPIER.init();
const sim = new Sim(RAPIER, { level: LEVELS[0], startZ: 90 });
let n = 0, worst = 0, hits = 0, big = 0;
while (n++ < 60 * 16) {
  const s = performance.now();
  sim.step({ throttle: 1, brake: 0, steer: n > 30 ? -sim.track.side * 0.6 : 0 });
  worst = Math.max(worst, performance.now() - s);
  for (const e of sim.events) { if (e.type === 'hit') { hits++; big = Math.max(big, e.dv); } else if (['fallen', 'part'].includes(e.type)) console.log((n / 60).toFixed(1), e.type, e.s?.name || ''); }
  sim.events.length = 0;
  if (n % 60 === 0) console.log(' ', n / 60, 'below', (sim.track.hy(sim.truck.pos.z) - sim.truck.pos.y).toFixed(1), 'u', sim.track.uAt(sim.truck.pos.x, sim.truck.pos.z).toFixed(1), 'v', sim.truck.vel.length().toFixed(1), 'dmg', sim.truck.damage.toFixed(0), sim.state);
}
console.log('hits', hits, 'biggest', big.toFixed(1), 'worst step', worst.toFixed(1));
