// What the endless road pays: at every milestone, for what is still aboard, whatever the load and whoever pulls it.
import assert from 'node:assert/strict';
import { milestonePay, due } from '../src/save.js';
import { ENDLESS } from '../src/levels.js';
import { CARGO, fullLoad } from '../src/sim/cargo.js';
import { TRUCKS } from '../src/sim/trucks.js';
assert.equal(milestonePay(1, 60), 120); assert.equal(milestonePay(12, 60), 780); assert.equal(milestonePay(40, 60), 780);
assert.equal(milestonePay(12, 30), 390); assert.equal(milestonePay(5, 0), 0);
let sum = 0; for (let n = 1; n <= 15; n++) sum += milestonePay(n, 60);
assert(sum > 7000 && sum < 8500, `1,500 m with a full load pays ${sum}`);

const boulders = (n) => due(ENDLESS, n, 60, 60, 'stones');
for (const n of [1, 5, 12, 80]) assert.equal(boulders(n), milestonePay(n, 60), 'sixty boulders are what the pay is measured by');
for (const c of CARGO) for (const load of [1, ...TRUCKS.map((t) => t.load ?? 1), ...TRUCKS.filter((t) => t.trailer).map((t) => t.trailer.load)]) {
  const total = fullLoad(ENDLESS, c.id, load);
  assert(total >= 1);
  assert.equal(due(ENDLESS, 7, 0, total, c.id), 0, 'nothing for an empty bed');
  let last = 0;
  for (let n = 1; n <= total; n++) { const pay = due(ENDLESS, 7, n, total, c.id); assert(Number.isInteger(pay) && pay >= last, `${c.id}: ${n} of ${total} pays ${pay}`); last = pay; }
  assert(last > boulders(7) * 0.5 && last < boulders(7) * 6, `a full load of ${total} ${c.id} pays ${last} where boulders pay ${boulders(7)}`);
  if (process.argv.includes('-v')) console.log(c.id, 'load', load, total, 'pays', due(ENDLESS, 1, total, total, c.id), last, due(ENDLESS, 30, total, total, c.id));
}
console.log(`PASS endless pay: ${sum} for 1,500 m with every boulder aboard`);
