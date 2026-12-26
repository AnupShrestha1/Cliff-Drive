// Drive through the rockfalls from slightly different starts: no truck may be tipped over the edge by a rock under its wheels. TRUCK=id TRAILER=1 node tests/rocks.mjs [road ...]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
const roads = process.argv.length > 2 ? process.argv.slice(2).map(Number) : LEVELS.map((_, i) => i + 1), id = (process.env.TRUCK || 'tipper') + (process.env.TRAILER ? '+t' : '');
let fell = 0, n = 0, slow = 0, high = 0;
for (const r of roads) for (const h of LEVELS[r - 1].hazards.filter((q) => q.type === 'rockfall')) for (let k = 0; k < 6; k++) {
  const sim = new Sim(RAPIER, { level: LEVELS[r - 1], truck: process.env.TRUCK, trailer: !!process.env.TRAILER, startZ: h.z - 13 - k * 0.7 }), bot = new Bot(sim);
  while (sim.state === 'drive' && sim.time < 45 && sim.truck.pos.z < h.z + 24) { sim.step(bot.input()); sim.events.length = 0; high = Math.max(high, sim.truck.pos.y - sim.track.hy(sim.truck.pos.z)); }
  n++;
  if (sim.state !== 'drive') { fell++; console.log(`FELL ${id} road ${r} rocks at ${h.z}, start ${(h.z - 13 - k * 0.7).toFixed(1)}`); } else if (sim.time >= 45) slow++;
  sim.dispose();
}
console.log(fell ? 'BAD' : 'good', id, `${n} rockfalls driven, ${fell} fell, ${slow} still picking their way through after 45 s, lifted ${high.toFixed(2)} m at most`);
process.exitCode = fell ? 1 : 0;
