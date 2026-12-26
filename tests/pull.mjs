// How much of a full load is lost pulling away gently, which no driver can help. node tests/pull.mjs road truck[+t] [cargo] [throttle]
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const [, , road = '0', rig = 'tipper', cargo = 'stones', throttle = '0.35'] = process.argv, t0 = performance.now();
const sim = new Sim(RAPIER, { level: LEVELS[+road], truck: rig.replace('+t', ''), trailer: rig.endsWith('+t'), cargo }), ms = performance.now() - t0, bot = new Bot(sim), z0 = sim.truck.pos.z, n = sim.load.inBed, at = [];
while (sim.truck.pos.z < z0 + 25 && sim.time < 40) { sim.step({ ...bot.input(), throttle: +throttle, brake: 0, hand: false }); for (const e of sim.events) if (e.type === 'spill') at.push((sim.truck.pos.z - z0).toFixed(1)); sim.events.length = 0; }
console.log(LEVELS[+road].id.padEnd(8), rig.padEnd(11), cargo.padEnd(7), `lost ${at.length} of ${sim.total}`, `(started with ${n}, setup ${ms.toFixed(0)}ms)`, at.join(' '));
