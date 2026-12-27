// What every road pays, and how many trips buy each truck. node tests/pay.mjs [folder with other sources, to compare]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const at = pathToFileURL(resolve(process.argv[2] || 'src')).href;
const { LEVELS, jobOn } = await import(at + '/levels.js'), { TRUCKS, truckById } = await import(at + '/sim/trucks.js'), { fullLoad } = await import(at + '/sim/cargo.js'), { payout } = await import(at + '/save.js');
const say = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) process.exitCode = 1; };
/** A trip in this truck: everything delivered, with every bonus there is, or as a decent driver does it: a tenth lost (never a piano), no scratches, inside the time but not by much. */
const trip = (l, truck, best) => {
  const j = jobOn(l, truck), t = truckById(j.truck), total = fullLoad(l, j.cargo, (j.tow ? t.trailer.load : t.load) ?? 1);
  return payout(l, { delivered: best || total < 3 ? total : Math.round(total * 0.9), total, damage: 0, time: best ? 1 : l.par * 0.9, falls: 0, cargo: j.cargo });
};
const full = LEVELS.map((l) => trip(l, 'tipper', true).load), good = LEVELS.map((l) => trip(l, 'tipper').sum), top = LEVELS.map((l) => Math.max(...TRUCKS.map((t) => trip(l, t.id, true).sum)));
console.log('road       shown   good trip   best possible in any truck');
LEVELS.forEach((l, i) => console.log(l.id.padEnd(9), String(full[i]).padStart(6), String(good[i]).padStart(11), String(top[i]).padStart(11)));
console.log('\ngood trips in the first truck to buy: ' + LEVELS.map((l) => l.id).join(' '));
for (const t of TRUCKS.slice(1)) console.log(t.id.padEnd(9), String(t.cost).padStart(6), ' ', good.map((g) => String(Math.ceil(t.cost / g)).padStart(3)).join(' '));
// one trip on each road, buying trucks in order as the money comes in
let sum = 0, next = 1; const got = [];
good.forEach((g, i) => { sum += g; while (next < TRUCKS.length && sum >= TRUCKS[next].cost) { sum -= TRUCKS[next].cost; got.push(`${TRUCKS[next++].id} after road ${i + 1}`); } });
console.log('\nevery road once, buying trucks in order: ' + got.join(', ') + `, ${sum} left\n`);
const dear = Math.max(...TRUCKS.map((t) => t.cost));
say(full.every((p, i) => !i || (p > full[i - 1] * 1.05 && p < full[i - 1] * 1.8 && good[i] > good[i - 1])), 'every road pays more than the one before, and never leaps');
for (const t of TRUCKS) { const p = LEVELS.map((l) => trip(l, t.id, true).load), dips = LEVELS.filter((l, i) => i && p[i] <= p[i - 1]).map((l) => l.id); say(p.at(-1) === Math.max(...p), `the last road pays best in the ${t.id}: ${p.join(' ')}${dips.length ? ' (this truck\'s bed makes these pay less than the road before: ' + dips.join(' ') + ')' : ''}`); }
say(Math.max(...top) < dear, `no single trip buys the dearest truck (${Math.max(...top)} of ${dear})`);
say(Math.ceil(dear / good.at(-1)) >= 3 && Math.ceil(dear / good.at(-1)) <= 5, 'a few good trips over the last road do');
say(TRUCKS[1].cost <= good[0] * 1.5 && TRUCKS[2].cost <= good[1] * 1.5, 'the first trucks come quickly');
