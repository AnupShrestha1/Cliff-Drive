// A whole trip, start to pay slip, with chosen upgrades. node tests/trip.mjs level [steps between robot decisions] [engine,brakes,tyres,springs,sides]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
const i = +process.argv[2], every = +(process.argv[3] || 1), up = (process.argv[4] || '0,0,0,0,0').split(',').map(Number);
const upgrades = { engine: up[0], brakes: up[1], tyres: up[2], springs: up[3], sides: up[4] };
const sim = new Sim(RAPIER, { level: LEVELS[i], upgrades }), bot = new Bot(sim, {});
let inp, n = 0, done = null; const log = [];
while (sim.time < 330 && sim.state === 'drive') {
  if (n++ % every === 0) inp = bot.input();
  sim.step(inp);
  for (const e of sim.events) { if (e.type === 'spill') log.push(`spill@${sim.truck.pos.z.toFixed(0)}`); if (e.type === 'done') done = e; if (e.type === 'fallen') log.push('FELL@' + sim.truck.pos.z.toFixed(0)); }
  sim.events.length = 0;
}
console.log(LEVELS[i].id, 'every', every, 'up', up.join(''), sim.state, sim.time.toFixed(0) + 's', done ? `delivered ${done.delivered}/${done.total} chute ${done.chute} yard ${done.yard} dmg ${done.damage.toFixed(0)}` : `z ${sim.truck.pos.z.toFixed(0)}`, 'lost', sim.load.lost, log.slice(0, 12).join(' '));
