// Losing the whole load must still end the trip, and pay nothing.
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
import { payout } from '../src/save.js';
await RAPIER.init();
const level = LEVELS[0], sim = new Sim(RAPIER, { level, startZ: level.track.length - 58, stones: 0 }), bot = new Bot(sim, {});
let done;
while (sim.time < 40 && !done) { sim.step(bot.input()); done = sim.events.find((e) => e.type === 'done'); sim.events.length = 0; }
const r = done && payout(level, { ...done, falls: 0 }), half = payout(level, { delivered: 15, total: 30, damage: 0, time: 50, falls: 0 }), full = payout(level, { delivered: 30, total: 30, damage: 0, time: 60, falls: 0 });
console.log(done && r.sum === 0 && r.stars === 0 && half.sum < full.sum / 1.8 ? 'PASS' : 'FAIL', sim.state, sim.time.toFixed(1) + 's', JSON.stringify({ r, half, full }));
process.exit(done && r.sum === 0 ? 0 : 1);
