const KEY = 'khatra-ghat-1';
const fresh = () => ({ money: 0, stars: {}, best: {}, open: 1, up: { engine: 0, brakes: 0, tyres: 0, springs: 0, sides: 0 }, paint: 0, paints: [0], sound: true, music: true, mirror: true, view: 'chase', seen: {}, falls: 0, trips: 0 });
export const save = fresh();
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s) Object.assign(save, s, { up: { ...save.up, ...s.up } });
} catch { /* private browsing: play on without saving */ }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* same */ } }
export function wipe() { Object.assign(save, fresh()); store(); }
export const rupees = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

export const UPGRADES = [
  { id: 'engine', name: 'Engine', note: 'Pulls harder uphill', cost: [700, 1800, 3800] },
  { id: 'brakes', name: 'Brakes', note: 'Stops a full load sooner', cost: [500, 1400, 3000] },
  { id: 'tyres', name: 'Tyres', note: 'Grips mud, ice and wet rock', cost: [600, 1600, 3400] },
  { id: 'springs', name: 'Springs', note: 'Leans and bounces less', cost: [600, 1500, 3200] },
  { id: 'sides', name: 'Side planks', note: 'Keeps boulders in the bed', cost: [400, 1100, 2400] },
];

/** The weighbridge slip: what a finished trip pays. */
export function payout(level, { delivered, total, damage, time, falls }) {
  const share = delivered / total;
  const load = Math.round((level.pay * share) / 10) * 10;
  const care = damage < 3 && falls === 0 ? Math.round((level.pay * 0.2 * share) / 10) * 10 : 0;
  const quick = time < level.par ? Math.round((level.pay * 0.25 * share * Math.min(1, (level.par - time) / (level.par * 0.35) + 0.3)) / 10) * 10 : 0;
  const repair = Math.min(Math.round(load * 0.4), Math.round((damage * level.pay * 0.004) / 10) * 10);
  const crane = Math.min(Math.round(load * 0.3), falls * 60);
  const stars = share >= 0.95 && falls === 0 && damage < 25 ? 3 : share >= 0.8 ? 2 : share >= 0.4 ? 1 : 0;
  return { load, care, quick, repair, crane, sum: load + care + quick - repair - crane, stars };
}
