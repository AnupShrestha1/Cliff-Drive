import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const [li, a, b] = process.argv.slice(2).map(Number);
const sim = new Sim(RAPIER, { level: LEVELS[li] }), bot = new Bot(sim);
while (sim.time < b) {
  const i = bot.input();
  sim.step(i);
  if (sim.time > a) {
    const t = [];
    for (const c of [...Object.values(sim.truck.parts), ...sim.truck.bed.map((x) => x.c)]) sim.world.contactPairsWith(c, (o) => {
      const k = sim.info.get(o.handle);
      if (k?.kind === 'stone') return;
      let imp = 0, n = 0; sim.world.contactPair(c, o, (m) => { n += m.numSolverContacts(); for (let j = 0; j < m.numContacts(); j++) imp += m.contactImpulse(j); });
      if (n) t.push(`${c.tag}->${k?.kind}/${k?.part} ${imp.toFixed(0)}`);
    });
    console.log(sim.time.toFixed(2), 'v', sim.truck.speed.toFixed(2), 'th', i.throttle.toFixed(2), 'br', i.brake.toFixed(2), 'gear', sim.truck.gear, 'om', sim.truck.wheels.map((q) => (q.omega * 0.52).toFixed(1)).join(','), t.join(' | '));
  }
}
