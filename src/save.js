import { cargoById, fullLoad } from './sim/cargo.js';
import { TRUCKS } from './sim/trucks.js';
/** Developer mode: open the game with ?dev after its address. Everything is unlocked, on a save of its own, so real progress is never touched. Not in builds for a game portal. */
export const DEV = typeof location !== 'undefined' && !import.meta.env?.VITE_PLATFORM && new URLSearchParams(location.search).has('dev');
const KEY = DEV ? 'khatra-ghat-dev' : 'khatra-ghat-1';
const fresh = () => ({ money: 0, stars: {}, best: {}, open: 1, up: { engine: 0, brakes: 0, tyres: 0, springs: 0, sides: 0 }, paint: 0, paints: [0], truck: 'tipper', trucks: ['tipper'], coats: {}, sound: true, music: true, mirror: true, view: 'chase', manual: false, seen: {}, falls: 0, trips: 0, far: 0, laid: 1, school: '' }); // school: the driving lesson: '' not offered yet, 'on' begun, 'skipped' or 'done'; far: the best run on the endless road, in metres; laid: which laying of the roads the best times are from
export const save = fresh();
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s) Object.assign(save, s, { up: { ...save.up, ...s.up } });
  if (s && !s.laid) save.best = { ...save.best, nala: undefined, snow: undefined, khatra: undefined }; // these three grew hills and hairpins: the old times were over shorter roads
  // trailers used to be bought, and loads picked: now both come with the road, so whoever paid for a trailer gets the money back
  for (const id of save.trailers || []) save.money += TRUCKS.find((t) => t.id === id)?.trailer?.cost || 0;
  for (const k of ['trailers', 'hitch', 'cargo']) delete save[k];
} catch { /* private browsing: play on without saving */ }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* same */ } }
/** Opens every road, and hands over every truck, paint and part, with money to spare. */
export function unlock({ roads, trucks, paints }) {
  save.open = roads; save.money = Math.max(save.money, 999999); save.trips = Math.max(save.trips, 1);
  save.trucks = trucks.map((t) => t.id); save.paints = paints.map((_, i) => i);
  for (const u of UPGRADES) save.up[u.id] = u.cost.length;
  store();
}
/** Somebody who has never driven here before, or was called away in the middle of the lesson. Nobody with a save from before the lesson existed. */
export const isNew = (s = save) => !s.trips && !s.falls && (s.school === 'on' || (!s.school && !Object.keys(s.seen).length));
export function wipe() { Object.assign(save, fresh()); store(); }
/** Each truck keeps its own colour; tins of paint, once bought, work on all of them. */
export const coatOf = (id) => save.coats[id] ?? (id === 'tipper' ? save.paint : 0);
export const cash = (n) => '$' + Math.round(n).toLocaleString('en-US');

export const UPGRADES = [
  { id: 'engine', short: 'More pull', name: 'Engine', note: 'Pulls harder uphill', cost: [700, 1800, 3800] },
  { id: 'brakes', short: 'Stop sooner', name: 'Brakes', note: 'Stops a full load sooner', cost: [500, 1400, 3000] },
  { id: 'tyres', short: 'More grip', name: 'Tyres', note: 'Grips mud, ice and wet rock', cost: [600, 1600, 3400] },
  { id: 'springs', short: 'Less lean', name: 'Springs', note: 'Leans and bounces less', cost: [600, 1500, 3200] },
  { id: 'sides', short: 'Hold more', name: 'Side planks', note: 'Keeps the load in the bed', cost: [400, 1100, 2400] },
];

/** Every boulder, or goat, has its price. The ones on top, the heap above the side boards, are the hard ones to keep and pay double. */
export function price(level, total = level.stones, cargo = 'stones') { const c = cargoById(cargo), full = fullLoad(level, cargo); return { each: Math.round((level.pay * 1.07 * c.pay * (total > full ? c.pair ?? 1 : 1)) / full), flat: total > 2 ? Math.round(total * 0.6) : total }; }
export function worth(level, n, total, cargo) { const { each, flat } = price(level, total, cargo); return Math.round(each * (n + Math.max(0, n - flat))); }

/** What milestone number `n` on the endless road pays: more and more for the first twelve, by the share of the load that is still aboard. */
export const milestonePay = (n, aboard, full = 60, value = 1) => Math.round((Math.min(780, 120 + 60 * (n - 1)) * value * aboard) / full / 10) * 10;
/** The same for any load: `value` is what all of it is worth against sixty boulders. */
export const due = (level, n, aboard, total, cargo) => milestonePay(n, aboard, total, worth(level, total, total, cargo) / worth(level, level.stones, level.stones));

/** The delivery report: what a finished trip pays. */
export function payout(level, { delivered, total, damage, time, falls, cargo }) {
  const share = delivered / total;
  const load = worth(level, delivered, total, cargo), heap = Math.max(0, delivered - price(level, total, cargo).flat);
  const care = damage < 3 && falls === 0 ? Math.round((load * 0.2) / 10) * 10 : 0;
  const quick = time < level.par ? Math.round((load * 0.25 * Math.min(1, (level.par - time) / (level.par * 0.35) + 0.3)) / 10) * 10 : 0;
  const repair = Math.min(Math.round(load * 0.4), Math.round((damage * level.pay * 0.004) / 10) * 10);
  const crane = Math.min(Math.round(load * 0.3), falls * 60);
  const stars = share >= 0.85 && falls === 0 && damage < 25 ? 3 : share >= 0.65 ? 2 : share >= 0.35 ? 1 : 0;
  return { load, heap, care, quick, repair, crane, sum: load + care + quick - repair - crane, stars };
}
