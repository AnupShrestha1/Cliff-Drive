/*
 * The driving lesson: what is taught, in what order, how it can tell that the driver has done it, and the words for it.
 * Nothing here knows about the screen, so a robot can sit the whole lesson in Node (tests/lesson.mjs). src/school.js shows it.
 */
import { clamp } from './sim/noise.js';

/** How much of the load may fall out before the lesson steps back. */
export const KEEP = 0.7;
export const PRIZE = 200;

/** What each control is called: on the glass, on the keys, on a gamepad. */
const NAME = {
  touch: { go: 'GO', stop: 'BRAKE', tip: 'TIP UP', low: 'LOW' },
  keys: { go: '<kbd>W</kbd>', stop: '<kbd>S</kbd>', left: '<kbd>A</kbd>', right: '<kbd>D</kbd>', tip: '<kbd>E</kbd>', view: '<kbd>C</kbd>', low: '<kbd>G</kbd>', down: '<kbd>J</kbd>' },
  pad: { go: '<kbd>RT</kbd>', stop: '<kbd>LT</kbd>', tip: '<kbd>RB</kbd>', view: '<kbd>Y</kbd>', low: '<kbd>D-pad right</kbd>', down: '<kbd>LB</kbd>' },
  sony: { go: '<kbd>R2</kbd>', stop: '<kbd>L2</kbd>', tip: '<kbd>R1</kbd>', view: '<kbd>△</kbd>', low: '<kbd>D-pad right</kbd>', down: '<kbd>L1</kbd>' },
};

/**
 * The steps. `from`: where the lesson goes back to if this one goes wrong. `at`: where it is first shown. `until`: past here it is let go, done or not.
 * `point`: the control that lights up, or c => which. `show`: what appears on the screen from now on. `say(n, c)`: n names the controls, c says { device, manual, left }.
 * `done(t, c)`: t is the lesson, c what the driver is doing (see tick).
 */
export function steps(track) {
  const { bumps, truck, hill, end } = track.def.places, yard = track.yard0;
  return [
    { id: 'go', from: 4, point: 'go', until: 16, say: (n) => `Hold ${n.go} to drive`, done: (t) => t.z > 9 },
    { id: 'turn', from: 4, point: 'wheel', until: 60, say: (n, c) => (c.device === 'touch' ? 'Drag the wheel to steer' : c.device === 'keys' ? `Steer with ${n.left} ${n.right}` : 'Steer with the left stick'), done: (t, c) => (t.did += Math.abs(c.inp.steer) > 0.2 ? c.dt : 0) > 0.5 && t.z > 34 },
    { id: 'stop', from: 28, point: 'stop', until: bumps - 14, say: (n) => `Hold ${n.stop} until you stop`, done: (t, c) => (t.did += c.inp.brake > 0.3 ? c.dt : 0) > 0.25 && Math.abs(c.sim.truck.speed) < 0.4 },
    { id: 'look', from: 40, point: 'view', show: 'look', until: bumps - 6, say: (n, c) => (c.device === 'touch' ? 'Tap for another camera' : `${n.view} for another camera`), done: (t, c) => c.views > t.views },
    { id: 'bumps', from: bumps - 22, at: bumps - 22, point: 'load', show: 'load', until: bumps + 32, say: () => 'Bumps! Slow down, keep the load in', done: () => false },
    { id: 'pass', from: truck - 26, at: truck - 24, point: 'mirrors', show: 'mirrors', until: truck + 13, say: (n, c) => (c.mirrors ? 'Squeeze past. Check your mirrors' : 'Squeeze past, slowly'), done: () => false },
    { id: 'low', from: hill - 26, at: hill - 20, point: 'low', show: 'switches', until: hill + 34, say: (n, c) => (c.shut ? 'Steep hill! Open the switches' : c.manual ? c.device === 'touch' ? `Steep hill! 1st gear, or press ${n.low}` : `Steep hill! 1st gear (${n.down}) or low range (${n.low})` : `Steep hill! Press ${n.low} for low range`), done: (t, c) => c.sw.low || (c.manual && t.z > hill - 8 && Math.abs(c.sim.truck.gear) === 1) },
    { id: 'crawl', from: hill - 26, until: end - 6, say: (n, c) => (c.sw.low ? 'Now it cannot run away. Roll down' : 'The low gear holds it. Roll down'), done: () => false },
    { id: 'high', from: end - 6, point: 'low', until: yard + 2, say: (n, c) => (c.shut ? 'Flat again. Open the switches' : c.device === 'touch' ? 'Flat again. Switch LOW off' : `Flat again. ${n.low} for full speed`), done: (t, c) => !c.sw.low },
    { id: 'park', from: yard - 16, at: yard - 10, point: 'wheel', show: 'tip', say: (n, c) => `Turn ${c.left ? 'left' : 'right'}, nose to the rock`, done: (t) => t.square > 0.95 },
    { id: 'back', from: yard - 16, point: (c) => (c.blind ? 'view' : 'stop'), say: (n, c) => (c.blind ? `${c.device === 'touch' ? 'Tap the camera' : `Press ${n.view}`} to see behind you` : `Hold ${n.stop} to back up to the log`), done: (t, c) => c.sim.atLog },
    { id: 'tip', from: yard - 16, point: 'tip', say: (n) => `Hold ${n.tip} to tip the load`, done: () => false },
  ];
}

export class Lesson {
  constructor(sim) { this.steps = steps(sim.track); this.n = 0; this.shown = new Set(); this.taught = []; this.backs = 0; this.begin(sim); }
  get step() { return this.steps[this.n]; }
  /** Where the truck is put for the step it is on. */
  get from() { return this.step.from; }
  /** A truck on the road: the first one, or the next after a mishap. */
  begin(sim) { this.sim = sim; this.did = 0; this.views = null; this.emptied = this.pushed = 0; this.stuckAt = null; this.z = sim.truck.pos.z; this.square = 0; }

  /** Goes back a little: to the first step that starts where this one does, so nothing is left hanging. */
  back() { const { from } = this.step; this.backs++; if (from > 4) this.n = this.steps.findIndex((s) => s.from === from); return from; }

  /**
   * One look at the driver. `c`: { inp: what hands and feet do, sw: the switches, views: how often the camera was changed, manual, mirrors: can they be seen, shut: are the switches hidden in their tray, blind: no view of what is behind, device }.
   * Says 'next' when a step was finished, 'back' when too much of the load is gone, 'stuck' when they cannot get loose, or nothing.
   */
  tick(sim, dt, c) {
    const { truck, track, load } = sim;
    c.sim = sim; c.dt = dt;
    this.z = truck.pos.z; this.views ??= c.views;
    const q = truck.quat, fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    this.square = Math.atan2(fx * track.side, fz) - track.yaw(clamp(this.z, 0, track.length)) * track.side; // 0 along the road, a quarter turn with the nose to the rock
    if (sim.state !== 'drive') return null;
    // what fell on the way, or was tipped out somewhere else than over the edge
    const left = load.inBed + load.chute + (truck.tilt > 0.02 ? 0 : load.yard);
    this.emptied = left < sim.total * KEEP ? this.emptied + dt : 0;
    if (this.emptied > 1.2) return 'back';
    // nose against something: GO does nothing, so say what does, and lift out whoever goes on pushing
    if (this.stuckAt !== null && (Math.abs(this.z - this.stuckAt) > 7 || this.pushed > 10)) { const out = this.pushed > 10; this.pushed = 0; this.stuckAt = null; if (out) return 'stuck'; }
    if (Math.abs(truck.speed) > 1) { if (this.stuckAt === null) this.pushed = 0; } else if (c.inp.throttle > 0.3 && truck.tilt < 0.02) this.pushed += dt;
    if (this.pushed > 2.5) this.stuckAt ??= this.z;
    const s = this.step;
    if (this.waiting) return null;
    this.shown.add(s.show);
    if (s.id === 'back' && !sim.atLog && this.square < 0.45) { this.n--; this.did = 0; return null; } // swung round again: the turn comes first
    if (s.id === 'tip' && !sim.atLog && truck.tilt < 0.02) { this.n--; this.did = 0; return null; } // pulled away from the log
    const done = s.done(this, c);
    if (!done && !(this.z > (s.until ?? Infinity))) return null;
    if (this.n === this.steps.length - 1) return null; // the end of the trip is the end of the lesson
    if (done || ['bumps', 'pass', 'crawl'].includes(s.id)) this.taught.push(s.id); // those three are done by getting through
    this.n++; this.did = 0; this.views = c.views;
    this.shown.add(this.step.show);
    return done || s.id === 'bumps' || s.id === 'pass' ? 'next' : 'on';
  }
  /** Is there nothing to say until the next thing comes in sight? */
  get waiting() { return this.z < (this.step.at ?? -Infinity); }

  /** What to say and what to light up just now, or null. */
  now(c) {
    if (this.stuckAt !== null) return { id: 'stuck', words: `Stuck? Hold ${(NAME[c.device] || NAME.keys).stop} to back up`, point: 'stop' };
    if (this.waiting) return null;
    const s = this.step;
    return { id: s.id, words: s.say(NAME[c.device] || NAME.keys, { ...c, left: this.sim.track.side > 0, device: c.device === 'sony' ? 'pad' : c.device }), point: typeof s.point === 'function' ? s.point(c) : s.point };
  }
}
/** The one-time hints out on the roads (coach in main.js) that somebody who did these steps does not need any more. */
export const KNOWS = { go: ['go'], stop: ['stop'], look: ['view'], pass: ['mirror'], low: ['try-low'] };
