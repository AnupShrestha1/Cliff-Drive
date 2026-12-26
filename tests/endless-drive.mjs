// The robot drives an endless road. node tests/endless-drive.mjs seed metres [from] ; TRUCK, TRAILER and CARGO as in tests/drive.mjs. Exits 1 unless it gets there.
import RAPIER from '@dimforge/rapier3d-compat';
import { endlessLevel } from '../src/sim/endless.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const seed = +(process.argv[2] ?? 1), metres = +(process.argv[3] ?? 600), from = +(process.argv[4] ?? 4), { TRUCK, TRAILER, CARGO } = process.env;
const sim = new Sim(RAPIER, { level: endlessLevel(seed), truck: TRUCK, trailer: !!TRAILER, cargo: CARGO, startZ: from }), bot = new Bot(sim, { berth: 0.5 }), end = from + metres;
let steps = 0, worst = 0, ms = 0, over = 0, slowAt = 0, slow = from;
while (sim.state === 'drive' && sim.truck.pos.z < end && sim.time < metres && bot.still < 25) {
  const s = performance.now(); sim.step(bot.input()); const t = performance.now() - s;
  ms += t; steps++; if (t > 12) over++; if (t > worst) worst = t;
  if (sim.time - slowAt > 60) { if (sim.truck.pos.z < slow + 12) break; slow = sim.truck.pos.z; slowAt = sim.time; } // not twelve metres in a minute: stuck
  sim.events.length = 0;
}
const z = sim.truck.pos.z, ok = z >= end && sim.state === 'drive';
/** The hazard nearest to a place, to know what was to blame. */
const near = () => { let best = 'open road', d = 40; for (const leg of sim.track.legs.values()) for (const q of [...leg.zones, ...leg.hazards]) { const a = q.z ?? q.bay, e = Math.max(0, a - z, z - a - (q.len || 0)); if (e < d) { d = e; best = `${q.type}${q.kind ? ' ' + q.kind : ''}@${a.toFixed(0)}${q.len ? '+' + q.len.toFixed(0) : ''}`; } } return best; };
const rig = `${sim.level.theme}${TRUCK ? ' ' + TRUCK : ''}${TRAILER ? '+t' : ''}${CARGO ? ' ' + CARGO : ''}`;
console.log(`${ok ? 'OK   ' : sim.state === 'fallen' ? 'FELL ' : 'STUCK'} seed ${seed} ${rig}: ${from} to ${z.toFixed(0)} m in ${sim.time.toFixed(0)} s, ${sim.load.inBed}/${sim.total} aboard, dmg ${sim.truck.damage.toFixed(0)}, ${(ms / steps).toFixed(2)} ms a step, worst ${worst.toFixed(0)}, ${over} over 12${ok ? '' : ` | ${near()}, radius ${(1 / Math.abs(sim.track.curvature(z))).toFixed(0)}, grade ${(Math.tan(sim.track.pitch(z)) * 100).toFixed(0)}%`}`);
process.exit(ok ? 0 : 1);
