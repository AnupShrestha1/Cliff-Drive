// A sofa or a piano lies behind the truck as it backs up to the log. The truck must still reach the log and tip, and what it shoves must go over the edge. node tests/pinned.mjs [truck]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
import { TRUCKS } from '../src/sim/trucks.js';
await RAPIER.init();
let bad = 0;
for (const truck of process.argv[2] ? [process.argv[2]] : TRUCKS.map((q) => q.id)) for (const cargo of ['sofas', 'piano']) {
  const level = LEVELS[5], find = new Sim(RAPIER, { level }), startZ = find.track.length - 58;
  find.dispose();
  const sim = new Sim(RAPIER, { level, truck, cargo, startZ }), bot = new Bot(sim, {}), t = sim.truck;
  let time = 0, put = null;
  while (time < 60 && sim.state === 'drive') {
    sim.step(bot.input()); time += DT; sim.events.length = 0;
    if (put || bot.phase !== 'back' || t.speed > -0.5) continue;
    const tail = t.toWorld(0.3, 0, t.spec.back - 0.55, t.pos.clone()), u = sim.track.uAt(tail.x, tail.z);
    if (u > sim.chute.u + 1.6) continue; // not until there is no room left for it to tumble aside
    put = sim.stones.find((s) => s.body && s.inBed);
    put.body.setTranslation({ x: tail.x, y: sim.track.hy(tail.z) + 0.55, z: tail.z }, true); put.body.setLinvel({ x: 0, y: 0, z: 0 }, true); put.body.setAngvel({ x: 0, y: 0, z: 0 }, true); put.body.setRotation(t.quat, true);
  }
  const short = sim.stones.filter((s) => s.over && s.body && !s.landed).length, ok = put && sim.state === 'done' && !short;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', truck.padEnd(9), cargo.padEnd(6), put ? '' : 'never put down', sim.state, time.toFixed(0) + 's', 'left in the yard', sim.load.yard, 'shoved but still there', short);
  sim.dispose();
}
console.log(bad ? `FAIL pinned: ${bad}` : 'PASS pinned');
process.exit(bad ? 1 : 0);
