// Back up on every road and let go of the pedal: the truck must come to rest by itself. Press GO instead: it must stop and pull away. node tests/reverse.mjs [road number, or go; everything if left out]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
const idle = { throttle: 0, brake: 0, steer: 0, hand: false, tip: 0, horn: false };
const only = process.argv[2];
let bad = 0;
for (const level of LEVELS.filter((l, i) => only === undefined || String(i) === only)) for (const z of [60, 120, 200, ...(level.track.ramps || []).filter((q) => q.grade > 0).map((q) => q.z + q.len / 2 + 4)]) { // and halfway up any long climb
  const sim = new Sim(RAPIER, { level: { ...level, hazards: [] }, truck: process.env.TRUCK, trailer: !!process.env.TRAILER, startZ: z }), t = sim.truck;
  const run = (secs, input) => { for (let s = 0; s < secs; s += DT) sim.step({ ...idle, ...input }); };
  run(1.8, { brake: 1 });
  const from = t.speed, p = t.pos.clone(), y = p.y, speeds = [];
  if (t.grounded < t.wheels.length) { console.log('skip', level.id.padEnd(8), z, 'backed off the road before letting go'); sim.dispose(); continue; }
  let rest = null;
  for (let s = 0.5; s <= 6; s += 0.5) { run(0.5); speeds.push(t.speed.toFixed(1)); if (rest === null && Math.abs(t.speed) < 0.1) rest = s; }
  // Known and accepted: TRUCK=rocket fails at khatra 200, where it needs 3 s. Its brakes ease off just before it has stopped, and it was decided to leave them so. Do not loosen this for it.
  const ok = from < -1 && rest !== null && rest <= 2.5 && Math.abs(t.speed) < 0.1;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', level.id.padEnd(8), z, 'let go at', from.toFixed(1), '|', speeds.join(' '), '| rest', rest, 'rolled', t.pos.distanceTo(p).toFixed(1), 'climbed', (t.pos.y - y).toFixed(1));
  sim.dispose();
}
if (only === undefined || only === 'go') {
  const sim = new Sim(RAPIER, { level: { ...LEVELS[0], hazards: [] }, truck: process.env.TRUCK, trailer: !!process.env.TRAILER, startZ: 60 }), t = sim.truck;
  const run = (secs, input) => { for (let s = 0; s < secs; s += DT) sim.step({ ...idle, ...input }); };
  run(1.8, { brake: 1 });
  const from = t.speed;
  run(3, { throttle: 1 });
  const ok = from < -1 && t.speed > 1;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', 'GO while rolling back at', from.toFixed(1), '| 3s later', t.speed.toFixed(1));
  sim.dispose();
}
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
