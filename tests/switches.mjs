// node tests/switches.mjs : does each switch in the cab do what its label says?
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { SWITCHES } from '../src/switches.js';
await RAPIER.init();
const start = (id, z, truck) => new Sim(RAPIER, { level: LEVELS.find((l) => l.id === id), startZ: z, truck });
const run = (sim, secs, extra, until) => { const bot = new Bot(sim); for (let i = 0; i < secs * 60 && sim.state === 'drive'; i++) { const b = bot.input(); sim.step({ ...b, throttle: 0, brake: 0, ...extra(b, sim) }); sim.events.length = 0; if (until && until(sim)) return i / 60; } return secs; };
const say = (ok, what, detail) => { console.log(ok ? 'PASS' : 'FAIL', what, '|', detail); if (!ok) process.exitCode = 1; };
const f = (n) => n.toFixed(2);
{ const bad = SWITCHES.filter((s) => !['lights', 'hazard'].includes(s.id) && !(s.note && s.offNote && s.note !== s.offNote)).map((s) => s.id);
  say(!bad.length, 'every switch explains itself both on and off', bad.join(', ') || 'all have a line for each'); }
{ const go = (x) => { const s = start('quarry', 20); run(s, 9, () => ({ throttle: 1, ...x }), (q) => q.time > 8); const d = s.truck.speed; s.dispose(); return d; };
  const free = go({}), park = go({ hand: true }), off = go({ off: true }), low = go({ low: true });
  say(Math.abs(park) < 0.3, 'parking brake holds against full throttle', `${f(park)} m/s, without it ${f(free)} m/s`);
  say(off < 0.3, 'engine off: throttle does nothing', `${f(off)} m/s`);
  say(low < 5.6 && low > 3, 'low range keeps to a crawl', `${f(low * 3.6)} km/h against ${f(free * 3.6)} at full throttle`); }
{ const slow = (x) => { const s = start('quarry', 20); run(s, 12, () => ({ throttle: 1 }), (q) => q.truck.speed > 6); const v = s.truck.speed; run(s, 2, () => x); const e = s.truck.speed; s.dispose(); return v - e; };
  const a = slow({}), b = slow({ retard: true }), c = slow({ off: true });
  say(b > a * 1.4, 'exhaust brake slows the truck', `lost ${f(b)} m/s in 2 s against ${f(a)} coasting, ${f(c)} with the engine off`); }
{ const L = LEVELS.find((l) => l.id === 'mud'), z = L.track.zones.find((q) => q.type === 'mud'), at = z.z - 2;
  const pull = (x) => { const s = start('mud', at); run(s, 5, () => ({ throttle: 1, ...x })); const r = [s.truck.pos.z - at, s.truck.skid]; s.dispose(); return r; };
  const a = pull({})[0], b = pull({ lock: true })[0]; say(b > a * 1.08, 'diff lock pulls harder through mud', `${f(b)} m against ${f(a)} m in 5 s`); }
{ const turn = (x) => { const s = start('quarry', 20); run(s, 1.2, () => ({ throttle: 0.5, steer: 1, ...x })); const a = s.truck.steer; s.dispose(); return a; };
  const a = turn({}), b = turn({ lock: true }); say(b < a, 'diff lock widens the turn', `${f(b)} against ${f(a)} rad`); }
{ const back = (x) => { const s = start('quarry', 40); run(s, 4, () => ({ brake: 1, steer: 0, ...x })); const d = s.truck.pos.z - 40; s.dispose(); return d; };
  say(back({}) < -1 && Math.abs(back({ off: true })) < 0.3, 'reverse works, and not with the engine off', `${f(back({}))} m, ${f(back({ off: true }))} m`); }
