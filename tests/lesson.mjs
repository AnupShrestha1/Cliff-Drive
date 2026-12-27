// The driving lesson, start to finish, by a robot that does what it is told and nothing else. node tests/lesson.mjs [all|run|manual|lazy|back|stuck|words]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LESSON, LEVELS } from '../src/levels.js';
import { Lesson, KEEP } from '../src/lesson.js';
import { freshSwitches, wire } from '../src/switches.js';
await RAPIER.init();
const what = process.argv[2] ?? 'all', want = (w) => what === 'all' || what === w;
let bad = 0;
const ok = (yes, say) => { console.log(yes ? 'PASS' : 'FAIL', say); if (!yes) bad++; };
const ALL = ['go', 'turn', 'stop', 'look', 'bumps', 'pass', 'low', 'crawl', 'high', 'park', 'back'];

/** Sits the lesson. `obey`: does it press what it is told to? `spoil(sim, lesson)` may cause a mishap. */
function sit({ manual = false, obey = true, spoil, limit = 330 } = {}) {
  let sim = new Sim(RAPIER, { level: LESSON }), bot = new Bot(sim, {}), sw = freshSwitches(), views = 0, held = 0, t = 0, end = null, fell = 0;
  const lesson = new Lesson(sim), log = [], c = () => ({ sw, views, manual, mirrors: true, device: 'keys' });
  const restart = () => { const from = lesson.back(); const old = sim; sim = new Sim(RAPIER, { level: LESSON, startZ: from, track: old.track }); old.dispose(); bot = new Bot(sim, {}); sw = freshSwitches(); lesson.begin(sim); log.push(`back to ${lesson.step.id}@${from}`); };
  while (!end && t < limit) {
    const inp = bot.input(), id = lesson.waiting ? '' : lesson.step.id;
    inp.low = inp.retard = inp.lock = false; // it only knows the switches it was taught
    if (obey) {
      if (id === 'stop') { inp.throttle = 0; inp.brake = 1; }
      if (id === 'look' && (held += DT) > 0.6) { views++; held = 0; }
      if (id === 'low' && (held += DT) > 0.6) { sw.low = true; held = 0; }
      if (id === 'high' && (held += DT) > 0.6) { sw.low = false; held = 0; }
    }
    wire(inp, sw); inp.manual = manual;
    if (manual && sim.truck.advice) sim.truck.change(sim.truck.advice);
    spoil?.(sim, lesson, inp);
    sim.step(inp); t += DT;
    for (const e of sim.events) { if (e.type === 'done') end = e; if (e.type === 'fallen') { fell++; restart(); break; } }
    sim.events.length = 0;
    const was = lesson.step.id, r = lesson.tick(sim, DT, { ...c(), inp });
    if (r === 'back' || r === 'stuck') { fell++; restart(); } else if (r) log.push(`${was}@${sim.truck.pos.z.toFixed(0)}m/${t.toFixed(0)}s`);
    if (process.env.TRACE && Math.floor(t / 5) !== Math.floor((t - DT) / 5)) console.log(t.toFixed(0), lesson.step.id, 'z', sim.truck.pos.z.toFixed(0), 'v', sim.truck.speed.toFixed(1), 'g', sim.truck.gear, 'bed', sim.load.inBed, 'sq', lesson.square.toFixed(2));
  }
  const out = { t, end, taught: [...new Set(lesson.taught)], log, fell, at: lesson.step.id, z: sim.truck.pos.z, bed: sim.load.inBed, total: sim.total };
  sim.dispose();
  return out;
}
const all = (r) => ALL.every((s) => r.taught.includes(s));

if (want('run')) {
  const r = sit();
  ok(r.end && all(r) && !r.fell, `a robot that does as it is told passes every step in ${r.t.toFixed(0)} s | ${r.log.join(' ')}${r.end ? '' : ` stuck at ${r.at} z ${r.z.toFixed(0)}`}`);
  ok(r.end?.chute >= r.total * 0.8, `and tips the load over the edge: ${r.end?.chute} of ${r.total}`);
}
if (want('manual')) { const r = sit({ manual: true }); ok(r.end && all(r) && !r.fell, `the same with manual gears, ${r.t.toFixed(0)} s | ${r.log.join(' ')}`); }
if (want('lazy')) { const r = sit({ obey: false }); ok(r.end && !r.taught.includes('look') && !r.taught.includes('low'), `one that presses nothing extra is not held up, and is not said to have learned it | ${r.log.join(' ')}`); }
if (want('back')) {
  let once = false;
  const drop = sit({ spoil: (sim, l) => { if (!once && l.step.id === 'bumps' && sim.truck.pos.z > 118) { once = true; for (const s of sim.stones.slice(0, Math.ceil(sim.total * (1 - KEEP)) + 2)) { s.body.setTranslation({ x: s.body.translation().x - sim.track.side * 9, y: s.body.translation().y + 1, z: s.body.translation().z }, true); } } } });
  ok(drop.end && drop.fell === 1 && all(drop) && drop.end.total === drop.total, `losing the load goes back to the bumps with a full bed, then on to the end | ${drop.log.join(' ')}`);
  let off = false;
  const fall = sit({ spoil: (sim, l, inp) => { if (!off && l.step.id === 'pass' && !l.waiting) { inp.throttle = 1; inp.brake = 0; inp.steer = -sim.track.side; if (sim.state !== 'drive') off = true; } if (l.backs) off = true; } });
  ok(fall.end && fall.fell === 1 && all(fall), `driving off the edge puts it back before the parked truck, then on to the end | ${fall.log.join(' ')}`);
}
if (want('stuck')) {
  // into the back of the parked truck: `stubborn` never lets go of the pedal, the other does what it is told
  const crash = (stubborn) => { let told = 0, free = false; const r = sit({ spoil: (sim, l, inp) => {
    if (free || l.step.id !== 'pass' || l.waiting) return;
    if (l.backs || (told && l.stuckAt === null)) { free = true; return; }
    if (l.stuckAt !== null) told++;
    if (l.stuckAt !== null && !stubborn) { inp.throttle = 0; inp.brake = 1; inp.steer = 0; } else { inp.throttle = 0.6; inp.brake = 0; const x = sim.track.side * (sim.truck.pos.x - sim.track.cx(sim.truck.pos.z)); inp.steer = sim.track.side * (x < 1.5 ? 0.4 : 0); }
  } }); return { ...r, told }; };
  const a = crash(true), b = crash(false);
  ok(a.end && a.told && a.fell === 1 && all(a), `nose against the parked truck and still pushing: told to back up, then put back once | ${a.log.join(' ')}`);
  ok(b.end && b.told && !b.fell && all(b), `backing up when told gets it loose without being put back | ${b.log.join(' ')}`);
}
if (want('words')) {
  const sim = new Sim(RAPIER, { level: LESSON, quick: true }), l = new Lesson(sim), longest = [];
  for (const device of ['touch', 'keys', 'pad', 'sony']) for (const manual of [false, true]) for (const [n, s] of l.steps.entries()) {
    l.n = n; l.z = 1e6;
    const w = l.now({ device, manual, mirrors: true, sw: freshSwitches() }), plain = w.words.replace(/<[^>]+>/g, '');
    if (/undefined|null/.test(w.words)) ok(false, `${device} ${s.id}: ${w.words}`);
    if (device === 'touch' && /<kbd>/.test(w.words)) ok(false, `a key on a touch screen: ${w.words}`);
    longest.push([plain.length, device, plain]);
  }
  longest.sort((a, b) => b[0] - a[0]);
  ok(longest[0][0] <= 56, `the longest line has ${longest[0][0]} letters: ${longest[0][2]}`);
  ok(!LEVELS.includes(LESSON) && LEVELS.length === 10, 'the lesson is not one of the ten roads');
  sim.dispose();
}
process.exitCode = bad ? 1 : 0;
