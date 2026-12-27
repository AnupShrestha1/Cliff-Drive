// The last forty metres on every road: drive in, turn, reverse to the log, tip. node tests/yard.mjs [level|all]; JOB=1 gives each road its own load
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS, jobOn } from '../src/levels.js';
import { Track } from '../src/sim/track.js';
await RAPIER.init();
const which = process.argv[2] === undefined || process.argv[2] === 'all' ? LEVELS.map((_, i) => i) : [+process.argv[2]];
for (const i of which) {
  const track = new Track(LEVELS[i].track, LEVELS[i].hazards); let from = track.length - 58; while ([-12, -8, -4, 0, 4].some((d) => track.gap(from + d) > 0)) from -= 2; // not with the trailer hanging over a bridge
  const job = process.env.JOB ? jobOn(LEVELS[i], process.env.TRUCK) : { truck: process.env.TRUCK, tow: !!process.env.TRAILER, cargo: process.env.CARGO };
  const sim = new Sim(RAPIER, { level: LEVELS[i], truck: job.truck, trailer: job.tow, cargo: job.cargo, startZ: from }), bot = new Bot(sim, {});
  let t = 0, done = null; const log = [];
  while (t < 70 && sim.state === 'drive') {
    const was = bot.phase; sim.step(bot.input()); t += DT;
    if (bot.phase !== was) log.push(`${bot.phase}@${t.toFixed(0)}s`);
    for (const e of sim.events) if (e.type === 'done') done = e;
    sim.events.length = 0;
  }
  console.log(LEVELS[i].id.padEnd(8), sim.state.padEnd(6), t.toFixed(0) + 's', 'chute', sim.load.chute, 'yard', sim.load.yard, 'lost', sim.load.lost, 'of', sim.total, 'dmg', sim.truck.damage.toFixed(0), log.join(' '), done ? '' : `z ${(sim.truck.pos.z - sim.chute.z0).toFixed(1)} u ${sim.u?.toFixed(1)} tilt ${sim.truck.tilt.toFixed(2)}`);
}
