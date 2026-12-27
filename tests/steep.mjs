// Short made-up roads with one hard thing on each, for the tests of steep roads.
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
export const RIGS = ['tipper', 'trike', 'hauler', 'rocket', 'euro', 'army', 'longnose', 'twelve', 'electric', 'dumper', 'hauler+t', 'euro+t', 'longnose+t'];
/** `track` is laid over a narrow, nearly level road of 260 m. */
export const road = (id, track, theme = 'gorge') => ({ id, name: id, hi: '', theme, pay: 1000, par: 100, stones: 60, ready: true, hazards: [], milestones: [], track: { seed: 5, length: 260, half: 2.4, bends: [[8, 150], [1.5, 60]], hills: [[1, 170]], potholes: 6, rough: 1.2, zones: [], ...track } });
export const start = (level, rig, opts = {}) => { const [truck, t] = rig.split('+'); return new Sim(RAPIER, { level, truck, trailer: !!t, quick: true, ...opts }); };
/** Lets `drive(robot's input, sim)` drive until z, a time limit or the end of it. */
export function run(sim, to, secs, drive = (b) => b) {
  const bot = new Bot(sim), from = sim.time;
  while (sim.state === 'drive' && sim.truck.pos.z < to && sim.time - from < secs) { sim.step(drive(bot.input(), sim)); sim.events.length = 0; }
  return sim.state === 'drive' && sim.truck.pos.z >= to;
}
