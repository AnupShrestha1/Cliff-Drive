// The rule that picks a phone's picture level, tried on make-believe phones. node tests/pace.mjs
import assert from 'node:assert';
import { MOST, PICTURES, Pace, dots, remember, remembered } from '../src/view/quality.js';
/** Plays `secs` of driving or menu. `cost(level)`: what a picture takes; it is shown at the next beat of the screen. */
function play(p, cost, secs, { hz = 60, work = 5, calm = false } = {}) {
  const beat = 1000 / hz, seen = [p.level]; let due = 0;
  for (let t = 0; t < secs * 1000;) { due += Math.max(0, cost(p.level) - beat); const miss = due >= beat ? Math.floor(due / beat) : 0; due -= miss * beat; const ms = beat * (1 + miss); t += ms; if (p.frame(ms, work, calm)) seen.push(p.level); }
  return seen.join('');
}
const load = (p) => p.up(), phone = (o) => new Pace({ level: 2, top: 3, ...o }), by = (...ms) => (q) => ms[q];
{ const p = phone(), fast = by(3, 4, 6, 9); assert.equal(play(p, fast, 30, { calm: true }), '2'); assert.equal(play(p, fast, 60), '2'); assert(load(p)); assert.equal(play(p, fast, 60), '3'); console.log('ok   a good phone goes up behind the shutter, after a smooth drive and never during one'); }
{ const p = phone(), mid = by(6, 9, 14, 22); play(p, mid, 20); assert(load(p)); assert.equal(play(p, mid, 20), '32'); assert(load(p)); assert.equal(play(p, mid, 20), '32'); assert(!load(p)); assert.equal(p.ceiling, 2); console.log('ok   what was too much twice is not tried again'); }
{ const p = phone(), weak = by(12, 25, 30, 45); assert.equal(play(p, weak, 30), '210'); play(p, weak, 30); load(p); play(p, weak, 20); load(p); assert.equal(p.level, 0); console.log('ok   a weak phone settles on the lightest'); }
{ const p = phone(), poor = by(30, 40, 60, 90); play(p, poor, 60); assert.equal(p.level, 0); assert(!load(p)); console.log('ok   a very weak one stays there'); }
{ const p = phone(), fast = by(3, 4, 6, 9); assert.equal(play(p, fast, 60, { hz: 30 }), '210'); assert(load(p)); assert.equal(p.level, 2); assert(!load(p)); assert.equal(play(p, fast, 30, { hz: 30 }), '2'); play(p, fast, 30); assert(load(p)); console.log('ok   saving its battery (30 a second) it keeps its level, and may go up once that is over'); }
{ const p = phone(); play(p, () => 40, 60, { work: 34 }); assert.equal(p.level, 0); console.log('ok   if the sums are what is slow, the picture stays light'); }
{ const p = phone(), fast = by(3, 4, 6, 9); play(p, fast, 10); for (let i = 0; i < 4; i++) p.frame(400, 5); assert.equal(play(p, fast, 20), '2'); console.log('ok   a hiccup changes nothing'); }
{ // as the game sets it: from level 1, and by itself never above 2
  const set = (o) => phone({ level: 1, top: MOST, ...o }), fast = by(3, 4, 6, 9), p = set();
  assert.equal(play(p, fast, 60), '1'); assert(load(p)); assert.equal(play(p, fast, 60), '2'); assert(!load(p));
  const q = set(), hot = by(6, 12, 24, 40);
  for (let i = 0; i < 2; i++) { assert.equal(play(q, hot, 20), '1'); assert(load(q)); assert.equal(play(q, hot, 20), '21'); }
  play(q, hot, 20); assert(!load(q)); assert.equal(q.level, 1);
  assert.equal(play(set({ level: 3, ceiling: 3 }), fast, 60), '2');
  console.log('ok   it starts at 1, tries 2 after a smooth drive, and goes back to 1 for good if that is too much');
}
{ // battery saving comes on in the middle of a drive: lighter is no help, but the way back waits for the menu or the shutter
  const set = () => phone({ level: 1, top: MOST }), fast = by(3, 4, 6, 9), half = { hz: 30 };
  const p = set(); play(p, fast, 20); assert.equal(play(p, fast, 60, half), '10'); assert(load(p)); assert.equal(p.level, 1); assert.equal(play(p, fast, 30, half), '1');
  const q = set(); play(q, fast, 20); play(q, fast, 60, half); assert.equal(play(q, fast, 10, { ...half, calm: true }), '01');
  const box = {}; globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  const r = set(); play(r, fast, 20); play(r, fast, 60, half); remember(r); assert.equal(remembered().level, 1); delete globalThis.localStorage;
  const w = set(); play(w, fast, 20); play(w, fast, 20, half); assert.equal(play(w, () => 70, 30, { work: 60 }), '0'); assert(!load(w)); assert.equal(w.level, 0);
  console.log('ok   it never goes up during a drive, not even back to where it was');
}
// this runs as a computer, whose levels have no such limit: put a phone's in their place for a moment
{ const own = PICTURES.splice(0), phone = [{ pixel: 1 }, { pixel: 1.3 }, { pixel: 1.75, most: 1.4e6 }, { pixel: 2.2, most: 1.9e6 }]; PICTURES.push(...phone);
  for (const [w, h, ratio] of [[750, 330, 3], [800, 360, 3], [1067, 480, 2.25], [1180, 820, 2]]) { const r = [0, 1, 2, 3].map((q) => dots(q, w, h, ratio)); assert(r.every((v, q) => !q || v >= r[q - 1]) && r.every((v) => v <= ratio)); console.log(`ok   ${w} x ${h} at ${ratio}: ` + r.map((v) => `${Math.floor(w * v)} x ${Math.floor(h * v)} (${Math.round((100 * v * v) / ratio / ratio)}% of the screen's dots)`).join(', ')); }
  PICTURES.splice(0, 9, ...own); }
console.log('PASS pace');
