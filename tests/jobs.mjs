// Every road's job makes sense for every truck, and nobody loses the money a trailer cost them. node tests/jobs.mjs
import { TRUCKS, truckById } from '../src/sim/trucks.js';
import { LEVELS, ENDLESS, jobOn } from '../src/levels.js';
import { CARGO } from '../src/sim/cargo.js';
const say = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) process.exitCode = 1; };

for (const l of [...LEVELS, ENDLESS]) {
  const jobs = TRUCKS.map((t) => [t, jobOn(l, t.id)]), able = jobs.filter(([, j]) => !j.lent);
  say(CARGO.some((c) => c.id === l.cargo) && jobs.every(([t, j]) => j.cargo === l.cargo && j.tow === !!l.tow && (!j.tow || truckById(j.truck).trailer) && (j.lent ? !t.trailer : j.truck === t.id)),
    `${l.id}: ${l.cargo}${l.tow ? `, trailer behind ${able.map(([t]) => t.id).join(', ')}, or a ${l.tow} on loan` : ', truck bed'}`);
}
say(CARGO.every((c) => LEVELS.some((l) => l.cargo === c.id)), 'every load has a road');

const old = { money: 500, open: 4, truck: 'euro', trucks: ['tipper', 'euro', 'hauler'], trailers: ['euro', 'hauler'], hitch: { euro: true }, cargo: 'piano', stars: { quarry: 3 } }, box = { 'khatra-ghat-1': JSON.stringify(old) };
globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => (box[k] = v) };
const { save, store } = await import('../src/save.js');
say(save.money === 9500 && save.open === 4 && save.stars.quarry === 3 && !('trailers' in save || 'cargo' in save || 'hitch' in save), 'an old save gets its trailers paid back');
store();
const again = await import('../src/save.js?again');
say(again.save.money === 9500, 'and only once');
