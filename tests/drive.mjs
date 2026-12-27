// node tests/drive.mjs [levelIndex|all] : lets the bot drive a road and prints what happened. JOB=1 sends out what the game does: the road's own load, on a trailer if it says so
import { createRequire } from 'node:module';
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS, jobOn } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const arg = process.argv[2] ?? 'all', pace = +(process.argv[3] ?? 1);
const list = arg === 'all' ? LEVELS : [LEVELS[+arg]];
for (const level of list) {
  const t0 = performance.now();
  const job = process.env.JOB ? jobOn(level, process.env.TRUCK) : { truck: process.env.TRUCK, tow: !!process.env.TRAILER, cargo: process.env.CARGO };
  const sim = new Sim(RAPIER, { level, truck: job.truck, trailer: job.tow, cargo: job.cargo });
  const t1 = performance.now();
  const bot = new Bot(sim, { pace });
  const log = [];
  let steps = 0, worst = 0;
  while (sim.state === 'drive' && !sim.atYard && sim.time < 500 && bot.still < 25) {
    const s0 = performance.now();
    sim.step(bot.input());
    worst = Math.max(worst, performance.now() - s0);
    steps++;
    for (const e of sim.events) if (['fallen', 'milestone', 'yard', 'break', 'waved', 'rockfall'].includes(e.type)) log.push(`${e.type}@${sim.truck.pos.z.toFixed(0)}`);
    sim.events.length = 0;
    if (process.argv[4] && steps % 60 === 0) console.log(sim.time.toFixed(0), 'z', sim.truck.pos.z.toFixed(1), 'u', sim.u.toFixed(2), 'v', sim.truck.speed.toFixed(1), 'g', sim.truck.gear, 'rpm', sim.truck.rpm.toFixed(0), 'gr', sim.truck.grounded, 'bed', sim.load.inBed, 'dmg', sim.truck.damage.toFixed(0));
  }
  const ms = performance.now() - t1;
  console.log(`${level.id}: ${sim.atYard ? 'REACHED YARD' : sim.state === 'fallen' ? 'FELL' : 'STUCK'} at z=${sim.truck.pos.z.toFixed(0)}/${sim.track.length} t=${sim.time.toFixed(0)}s stones=${sim.load.inBed}/${sim.total} dmg=${sim.truck.damage.toFixed(0)} | setup ${(t1 - t0).toFixed(0)}ms, ${(ms / steps).toFixed(2)}ms/step worst ${worst.toFixed(1)} | ${log.join(' ')}`);
  if (!sim.atYard) process.exitCode = 1;
  sim.dispose();
}
