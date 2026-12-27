// In the yard: a trailer's whole load clears the log from anywhere the game calls parked, and a boulder dropped there cannot roll a truck over. node tests/pour.mjs
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
/** Tips on one road, `out` metres further from the log than the robot would stop. */
function tip(truck, trailer, i, out = 0) {
  const sim = new Sim(RAPIER, { level: LEVELS[i], truck, trailer, startZ: LEVELS[i].track.length - 58 }), bot = new Bot(sim, {}), pour = bot.pour, up = sim.truck.pos.clone();
  bot.pour = function () { const { u } = sim.chute; sim.chute.u = u + out; try { return pour.call(this); } finally { sim.chute.u = u; } };
  let t = 0, lean = 1, parked = false;
  while (t < 70 && sim.state === 'drive') { sim.step(bot.input()); t += DT; sim.events.length = 0; lean = Math.min(lean, up.set(0, 1, 0).applyQuaternion(sim.truck.quat).y); if (bot.phase === 'tip') parked ||= sim.atLog; }
  const { chute, yard } = sim.load, { state, total } = sim; sim.dispose();
  return { state, chute, yard, total, lean, parked };
}
for (const rig of ['hauler', 'euro', 'longnose']) for (const out of [0, 0.35, 0.7]) {
  const r = tip(rig, true, 6, out), what = `${rig} and trailer, ${out} m further out: ${r.yard} of ${r.total} left on the yard`;
  assert(r.parked, `${what}, and it never counted as parked`); assert.equal(r.state, 'done', what); assert(r.yard <= r.total * 0.08, what);
  console.log('ok  ', what);
}
const r = tip('trike', false, 2);
assert(r.lean > 0.9, `the three-wheeler leaned to ${r.lean.toFixed(2)} over a boulder in the yard`); assert(r.chute > r.total * 0.9, `only ${r.chute} of ${r.total} delivered`);
console.log(`ok   three-wheeler stays up: ${r.chute} of ${r.total}`);
console.log('PASS pour');
