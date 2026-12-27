// One truck through the hairpins of some endless roads, with the bends that lead into and out of them. node tests/hairpins.mjs truck[+t] seed [seed ...] ; exits 1 if it falls or sticks
import RAPIER from '@dimforge/rapier3d-compat';
import { EndlessTrack, endlessLevel } from '../src/sim/endless.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const [rig, ...seeds] = process.argv.slice(2); let bad = 0, n = 0;
for (const seed of seeds) {
  const t = new EndlessTrack(endlessLevel(+seed)); t.extend(1600);
  const turns = [...new Set(t.pieces)].filter((p) => p?.type === 'hairpin' && p.z < 1500);
  const q = turns[(+seed * 7) % turns.length]; // one from each road, early or late
  const things = [...t.legs.values()].flatMap((l) => [...l.zones.filter((o) => !o.type.startsWith('wide')), ...l.hazards]).map((o) => [o.z ?? o.bay, o.len || 0]);
  let from = Math.round(q.z - 72); while (things.some(([z, len]) => from > z - 16 && from < z + len + 16)) from--; // set it down on clear road
  const sim = new Sim(RAPIER, { level: endlessLevel(+seed), truck: rig.replace('+t', ''), trailer: rig.endsWith('+t'), startZ: from }), bot = new Bot(sim, { berth: 0.5 });
  while (sim.state === 'drive' && sim.truck.pos.z < q.z + 58 && sim.time < 120 && bot.still < 15) { sim.step(bot.input()); sim.events.length = 0; }
  const ok = sim.state === 'drive' && sim.truck.pos.z >= q.z + 58; n++; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', rig, `road ${seed} at ${q.z.toFixed(0)}, ${q.dir > 0 ? 'gully' : 'spur'} of ${q.r.toFixed(1)} m: ${sim.state} at ${sim.truck.pos.z.toFixed(0)}, ${sim.load.inBed}/${sim.total} aboard, dmg ${sim.truck.damage.toFixed(0)}`);
  sim.dispose();
}
process.exit(bad ? 1 : 0);
