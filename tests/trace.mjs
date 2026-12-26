import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { Euler } from 'three';
await RAPIER.init();
const [li, a, b, every = 6] = process.argv.slice(2).map(Number);
const sim = new Sim(RAPIER, { level: LEVELS[li] }), bot = new Bot(sim);
let n = 0;
while (sim.time < b && sim.state === 'drive') {
  sim.step(bot.input());
  if (sim.time > a && n++ % every === 0) {
    const e = new Euler().setFromQuaternion(sim.truck.quat, 'YXZ'), l = sim.truck.body.linvel(), w = sim.truck.body.angvel();
    console.log(sim.time.toFixed(2), 'z', sim.truck.pos.z.toFixed(1), 'y-road', (sim.truck.pos.y - sim.track.hy(sim.truck.pos.z)).toFixed(2), 'pitch', (e.x * 57).toFixed(1), 'roll', (e.z * 57).toFixed(1), 'vy', l.y.toFixed(2), 'w', w.x.toFixed(2), w.y.toFixed(2), w.z.toFixed(2), 'steer', sim.truck.steer.toFixed(2), 'load', sim.truck.wheels.map((q) => (q.load / 1000).toFixed(0)).join(','), 'yc', sim.truck.wheels.map((q) => (q.yc - 0.52).toFixed(2)).join(','), 'bed', sim.load.inBed, sim.events.map((e) => e.type + (e.dv ? e.dv.toFixed(2) + e.part + '/' + e.other : '')).join(' '));
  }
  sim.events.length = 0;
}
