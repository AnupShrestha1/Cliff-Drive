// The robot with a person's hands: keys are on or off, and it only changes its mind every 0.2 s. node tests/keys.mjs level
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
const i = +process.argv[2], level = LEVELS[i];
let from = 4, falls = 0, time = 0, track, stones; const log = [];
while (falls < 6) {
  const sim = new Sim(RAPIER, { level, startZ: from, stones, track }), bot = new Bot(sim, {});
  track = sim.track;
  let n = 0, held = { throttle: 0, brake: 0, steer: 0, hand: false, tip: 0, horn: false }, steer = 0;
  while (sim.state === 'drive' && !sim.atYard && sim.time < 300) {
    if (n++ % 12 === 0) { const w = bot.input(); held = { ...w, throttle: w.throttle > 0.25 ? 1 : 0, brake: w.brake > 0.25 ? 1 : 0, steer: Math.abs(w.steer) > 0.12 ? Math.sign(w.steer) : 0 }; }
    steer += Math.max(-DT * 2.4, Math.min(DT * 2.4, held.steer - steer)); // the same easing the game gives the keys
    sim.step({ ...held, steer });
    for (const e of sim.events) if (e.type === 'milestone') { from = e.z; stones = e.stones; }
    sim.events.length = 0;
  }
  time += sim.time;
  if (sim.atYard) { console.log(level.id.padEnd(8), 'YARD', 'falls', falls, log.join(' '), 'boulders', sim.load.inBed + '/' + sim.total, 'dmg', sim.truck.damage.toFixed(0), time.toFixed(0) + 's par', level.par); process.exit(); }
  falls++; log.push((sim.state === 'fallen' ? '@' : 'stuck@') + sim.truck.pos.z.toFixed(0));
}
console.log(level.id.padEnd(8), 'GAVE UP', log.join(' '));
