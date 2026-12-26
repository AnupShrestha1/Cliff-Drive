// node tests/window.mjs level z0 z1 : close look at one stretch, starting shortly before it
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS, prepare } from '../src/levels.js';
import { Track } from '../src/sim/track.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const [li, a, b] = process.argv.slice(2).map(Number);
const level = prepare(LEVELS[li], Track);
const sim = new Sim(RAPIER, { level, startZ: a }), bot = new Bot(sim), t = sim.track;
console.log(level.id, 'zones', level.track.zones.map((z) => z.type + '@' + z.z + '+' + z.len).join(' '), '| hazards', level.hazards.map((h) => h.type + '@' + (h.bay ?? h.z)).join(' '));
let n = 0;
while (sim.truck.pos.z < b && sim.state === 'drive' && sim.time < 45) {
  const i = bot.input();
  sim.step(i);
  const hit = sim.events.filter((e) => e.type === 'hit' || e.type === 'break' || e.type === 'crumble').map((e) => e.type + ':' + (e.part || '') + '/' + (e.other || '') + (e.dv?.toFixed(1) || ''));
  sim.events.length = 0;
  if (n++ % 40 === 0 || hit.length) { const z = sim.truck.pos.z; console.log(sim.time.toFixed(1), 'z', z.toFixed(1), 'u', sim.u.toFixed(2), 'want', bot.want?.toFixed(2), 'v', sim.truck.speed.toFixed(1), 'str', sim.truck.steer.toFixed(2), 'R', (1 / t.curvature(z)).toFixed(0), 'W', (-t.halfDrop(z)).toFixed(1) + '..' + t.halfWall(z).toFixed(1), 'gr', sim.truck.wheels.map((w) => (w.contact ? 1 : 0)).join(''), hit.slice(0, 3).join(' ')); }
}
console.log(sim.state);
