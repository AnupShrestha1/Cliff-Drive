// Every load starts full and stays put while the truck is parked. node tests/cargo.mjs [melons,goats,...] ; exits 1 if a piece goes missing
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { TRUCKS } from '../src/sim/trucks.js';
import { CARGO } from '../src/sim/cargo.js';
import { Sim } from '../src/sim/world.js';
await RAPIER.init();
let bad = 0;
// every vehicle, and each trailer; name one to try just that: node tests/cargo.mjs sofas dumper (or euro+t)
const rigs = TRUCKS.flatMap((t) => (t.trailer ? [[t.id, 0], [t.id, 1]] : [[t.id, 0]])).filter(([t, tr]) => !process.argv[3] || process.argv[3] === t + (tr ? '+t' : ''));
for (const cargo of (process.argv[2] && process.argv[2] !== 'all' ? process.argv[2] : CARGO.map((c) => c.id).join()).split(',')) for (const [truck, tr] of rigs) for (const i of [2, 9]) {
  const t0 = performance.now(), sim = new Sim(RAPIER, { level: LEVELS[i], truck, trailer: !!tr, cargo }), ms = performance.now() - t0;
  const c = sim.carrier, n = sim.load.inBed, tops = sim.stones.map((s) => { const t = s.body.translation(); return c.toLocal(c.pos.clone().set(t.x, t.y, t.z), c.pos.clone()).y - c.sideTop; });
  const out = sim.stones.filter((s) => { const t = s.body.translation(); return !c.inBed(c.pos.clone().set(t.x, t.y, t.z)); }).length;
  for (let k = 0; k < 420; k++) sim.step({ throttle: 0, brake: 0, steer: 0, hand: true });
  if (n !== sim.total || sim.load.inBed !== n || out) bad = 1;
  console.log(cargo.padEnd(7), (truck + (tr ? '+t' : '')).padEnd(10), LEVELS[i].id.padEnd(7), `${n}/${sim.total}, ${out} put back late, after 7 s ${sim.load.inBed}`, '| highest', Math.max(...tops).toFixed(2), 'm, over the sides', tops.filter((t) => t > 0).length, '| setup', ms.toFixed(0) + 'ms');
  sim.dispose();
}
process.exit(bad);
