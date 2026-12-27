// For the browser console on a development server: a robot sits the lesson on the real screen. const { at } = await import('/tests/dev/ride.js'); await at('pass')
import { Bot } from '/src/sim/bot.js';
const wait = (t) => new Promise((r) => setTimeout(r, t));
let mine = null, bot = null;
export async function ready() { window.__test = 1; for (let i = 0; i < 80 && !(window.__game && window.__game.mode !== 'boot' && !window.__game.busy); i++) await wait(300); await wait(700); return window.__game; }
/** Drives until `until(lesson)`, as fast as the computer can. `obey`: the presses it makes itself. */
export function ride(until, max = 120, obey = ['stop', 'look', 'low', 'high']) {
  const G = window.__game, orig = G.input.read;
  let hold = 0, t = 0;
  while (t < max && G.mode === 'drive' && !G.busy && !(G.lesson && until(G.lesson))) {
    if (mine !== G.sim) { mine = G.sim; bot = new Bot(mine, {}); }
    const l = G.lesson, id = !l || l.waiting || !obey.includes(l.step.id) ? '' : l.step.id, inp = bot.input();
    if (id === 'stop') { inp.throttle = 0; inp.brake = 1; }
    if ((id === 'look' || id === 'low' || id === 'high') && (hold += 1 / 60) > 0.6) { G.act(id === 'look' ? 'view' : 'sw-low'); hold = 0; }
    G.input.read = () => ({ throttle: inp.throttle, brake: inp.brake, steer: inp.steer, hand: false, tip: inp.tip, horn: false });
    G.step(1 / 60); t += 1 / 60;
  }
  G.input.read = orig;
  return { t: +t.toFixed(1), step: G.lesson?.step.id, mode: G.mode, z: Math.round(G.sim.truck.pos.z), bed: G.sim.load.inBed };
}
/** To the step called `id`, and what is on the screen then. */
export async function at(id) {
  const r = ride((l) => l.step.id === id && !l.waiting);
  await wait(1000);
  return { ...r, words: document.getElementById('teach').innerText, lit: [...document.querySelectorAll('.lit')].map((e) => e.id || e.dataset.do || e.dataset.sw || e.dataset.tip) };
}
