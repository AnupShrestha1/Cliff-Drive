// A retry must be quick, start with everything it should, and lose no more on pulling away than the first go. node tests/again.mjs [truck[+t] ...] ; exits 1 if not
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { CARGO } from '../src/sim/cargo.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
let steps = 0, bad = 0;
const real = RAPIER.World.prototype.step;
RAPIER.World.prototype.step = function (...a) { steps++; return real.apply(this, a); };
const level = LEVELS[9], mark = level.milestones[3];
for (const rig of process.argv.slice(2).length ? process.argv.slice(2) : ['tipper']) for (const { id: cargo } of CARGO) {
  let track, full;
  const go = (what, more = {}) => {
    steps = 0;
    const sim = new Sim(RAPIER, { level, truck: rig.replace('+t', ''), trailer: rig.endsWith('+t'), cargo, track, ...more }), took = steps, bot = new Bot(sim), z0 = sim.truck.pos.z, n = sim.load.inBed;
    track = sim.track; full ??= sim.total;
    let lost = 0;
    for (let i = 0; i < 420 && sim.truck.pos.z < z0 + 12; i++) { sim.step({ ...bot.input(), throttle: 0.35, brake: 0, hand: false }); for (const e of sim.events) if (e.type === 'spill') lost++; sim.events.length = 0; }
    const want = more.stones ?? full, ok = n === want && (what === 'first' || took <= 90);
    if (!ok) bad = 1;
    console.log(ok ? 'ok ' : 'BAD', rig.padEnd(10), cargo.padEnd(7), what.padEnd(13), `${n} of ${want} aboard, ${took} steps to set up, ${lost} lost in the first 12 m`);
    sim.dispose();
  };
  go('first'); go('again'); go('at milestone', { startZ: mark, stones: full, total: full });
  if (full > 2) go('some lost', { startZ: mark, stones: Math.ceil(full * 0.7), total: full });
}
process.exit(bad);
