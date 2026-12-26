// The last forty metres on every road: drive in, turn, reverse to the log, tip. node tests/yard.mjs [level|all]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
const which = process.argv[2] === undefined || process.argv[2] === 'all' ? LEVELS.map((_, i) => i) : [+process.argv[2]];
for (const i of which) {
  const sim = new Sim(RAPIER, { level: LEVELS[i], truck: process.env.TRUCK, trailer: !!process.env.TRAILER, cargo: process.env.CARGO, startZ: LEVELS[i].track.length - 58 }), bot = new Bot(sim, {});
  let t = 0, done = null; const log = [];
  while (t < 70 && sim.state === 'drive') {
    const was = bot.phase; sim.step(bot.input()); t += DT;
    if (bot.phase !== was) log.push(`${bot.phase}@${t.toFixed(0)}s`);
    for (const e of sim.events) if (e.type === 'done') done = e;
    sim.events.length = 0;
  }
  console.log(LEVELS[i].id.padEnd(8), sim.state.padEnd(6), t.toFixed(0) + 's', 'chute', sim.load.chute, 'yard', sim.load.yard, 'lost', sim.load.lost, 'of', sim.total, 'dmg', sim.truck.damage.toFixed(0), log.join(' '), done ? '' : `z ${(sim.truck.pos.z - sim.chute.z0).toFixed(1)} u ${sim.u?.toFixed(1)} tilt ${sim.truck.tilt.toFixed(2)}`);
}
