// node tests/gears.mjs : changing gear by hand
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const say = (ok, what, detail) => { console.log(ok ? 'PASS' : 'FAIL', what, '|', detail); if (!ok) process.exitCode = 1; };
const start = (truck) => new Sim(RAPIER, { level: LEVELS[0], startZ: 20, truck, quick: true });
const run = (s, secs, x, each) => { const bot = new Bot(s); for (let i = 0; i < secs * 60 && s.state === 'drive'; i++) { s.step({ ...bot.input(), throttle: 0, brake: 0, manual: true, ...x }); s.events.length = 0; if (each && each(s.truck)) return i / 60; } return secs; };
const kmh = (s) => (s.truck.speed * 3.6).toFixed(1) + ' km/h', GO = { throttle: 1 };

for (const id of ['tipper', 'electric', 'dumper']) {
  const s = start(id), t = s.truck;
  run(s, 5, GO); const first = t.speed;
  say(t.gear === 1 && t.advice === 1, `${id}: stays in 1st and asks for 2nd`, `gear ${t.gear}, ${kmh(s)}`);
  const gears = new Set();
  run(s, 6, GO, (q) => { if (q.advice === 1 && q.shift === 0) q.change(1); gears.add(q.gear); });
  say(t.speed > first * 1.4 && t.gear > 1, `${id}: shifting when asked goes faster`, `gears ${[...gears]}, ${kmh(s)}`);
  s.dispose();
}
{ const s = start(), t = s.truck; run(s, 11, GO, (q) => { if (q.advice === 1 && q.shift === 0) q.change(1); return q.gear === 4 && q.speed > 8; });
  while (t.gear > 1 && !t.change(-1)); say(t.gear > 1 && t.change(-1) === 'fast', 'will not go into a gear that is too low for the speed', `stopped at ${t.gear}, ${kmh(s)}`);
  run(s, 8, { brake: 1 }, (q) => q.speed < 0.2 && q.gear === 1); say(t.gear === 1, 'finds 1st again once stopped', `gear ${t.gear}`);
  t.change(1); run(s, 0.3, { hand: true }); say(t.gear === 2, 'but lets you pick 2nd to pull away in', `gear ${t.gear}`);
  t.low = true; say(t.change(1) === 'low', 'low range has two gears', `gear ${t.gear}`); s.dispose(); }
{ const far = (n) => { const s = start(), t = s.truck; for (let i = 1; i < n; i++) t.change(1); run(s, 4, GO); const d = t.pos.z - 20, a = t.advice; s.dispose(); return [d, a]; };
  const a = far(1), b = far(4); say(b[0] < a[0] * 0.6 && b[1] === -1, 'pulling away in 4th labours, and asks for a lower gear', `${b[0].toFixed(1)} m against ${a[0].toFixed(1)} m`); }
{ const s = start(), t = s.truck; run(s, 3, { brake: 1 }); const back = t.gear; const no = t.change(1); run(s, 3, GO); say(back === -1 && no === 'reverse' && t.gear === 1, 'BRAKE still reverses, GO still goes forward', `${back}, then ${t.gear}`); s.dispose(); }
{ const s = start(), t = s.truck; t.change(1); t.change(1); t.change(1); run(s, 3, { ...GO, manual: false }); say(t.gear < 4, 'handed back to automatic it sorts itself out', `gear ${t.gear}`); s.dispose(); }
