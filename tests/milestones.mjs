// Calling the crane must put the truck, and its trailer, safely on the road at every milestone. node tests/milestones.mjs [truck[+t]] [road ...] ; exits 1 if not
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS, prepare } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Track } from '../src/sim/track.js';
await RAPIER.init();
const [rig = 'tipper', ...roads] = process.argv.slice(2), idle = { throttle: 0, brake: 0, steer: 0, hand: false, tip: 0, horn: false };
let bad = 0, n = 0;
for (const level of LEVELS) if (!roads.length || roads.includes(level.id)) {
  prepare(level, Track);
  let track;
  for (const z of level.milestones) {
    const sim = new Sim(RAPIER, { level, truck: rig.replace('+t', ''), trailer: rig.endsWith('+t'), startZ: z, track }), { truck, trailer } = sim, u = sim.u, total = sim.load.inBed;
    track = sim.track;
    let up = 1, t = 0;
    for (; t < 2.5 && sim.state === 'drive'; t += 1 / 60) { sim.step(idle); for (const r of trailer ? [truck, trailer] : [truck]) up = Math.min(up, 1 - 2 * (r.quat.x ** 2 + r.quat.z ** 2)); }
    const why = [sim.state !== 'drive' && `${sim.state} after ${t.toFixed(1)} s`, up < 0.95 && `leans to ${up.toFixed(2)}`, Math.abs(truck.pos.z - z) > 1 && `rolls to ${truck.pos.z.toFixed(1)}`, Math.abs(sim.u - u) > 0.4 && `slides to u ${sim.u.toFixed(1)}`, sim.load.inBed < total - 3 && `keeps ${sim.load.inBed} of ${total}`, truck.damage > 2 && `damage ${truck.damage.toFixed(0)}`].filter(Boolean);
    n++; if (why.length) { bad++; console.log('FAIL', rig, level.id, z, why.join(', ')); }
    sim.dispose();
  }
}
console.log(`${rig}: ${n - bad} of ${n} milestones are safe`);
process.exit(bad ? 1 : 0);
