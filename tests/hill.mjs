// The stickiest climb: can a truck, with or without its trailer, pull away again after stopping in the mud? TRUCK=id TRAILER=1 node tests/hill.mjs [from]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
const sim = new Sim(RAPIER, { level: LEVELS[3], truck: process.env.TRUCK, trailer: !!process.env.TRAILER, startZ: +(process.argv[2] ?? 298) }), bot = new Bot(sim);
let t = 0, best = 0;
for (; t < 60 && sim.state === 'drive' && sim.truck.pos.z < 335; t += DT) { sim.step(bot.input()); sim.events.length = 0; best = Math.max(best, sim.truck.pos.z); }
let steep = 0; for (let z = 285; z < 335; z++) steep = Math.max(steep, Math.tan(sim.track.pitch(z)));
console.log(best >= 335 ? 'good' : 'BAD: bogged down', `${process.env.TRUCK || 'tipper'}${process.env.TRAILER ? '+trailer' : ''} reached z=${best.toFixed(0)} in ${t.toFixed(0)}s, climb up to ${(steep * 100).toFixed(0)}%`);
process.exitCode = best >= 335 ? 0 : 1;
