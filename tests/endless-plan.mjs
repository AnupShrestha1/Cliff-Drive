// What stands on the endless road must always be fair: clear road between things, nothing impossible, gentle first and hard later.
import assert from 'node:assert/strict';
import { EndlessTrack, endlessLevel, LEG } from '../src/sim/endless.js';
import { planLeg, hardness } from '../src/sim/planner.js';
import { VEHICLES } from '../src/sim/track.js';
import { rng } from '../src/sim/noise.js';

/** What a leg asks of the driver, in order: [kind, from, to]. Wider ledges and bays belong to the thing they are there for. */
function features(leg) {
  const out = leg.zones.filter((q) => !q.type.startsWith('wide-')).map((q) => [q.type, q.z, q.z + q.len, q]);
  for (const h of leg.hazards) {
    if (h.type === 'parked') { const l = VEHICLES[h.kind][2]; out.push(['parked', h.z - l, h.z + l, h]); }
    if (h.type === 'goats') out.push(['goats', h.z - 2.3, h.z + 5.5, h]);
    if (h.type === 'rockfall') out.push(['rockfall', h.z - 6, h.z + 6, h]);
    if (h.type === 'oncoming') out.push(['oncoming', h.bay - VEHICLES[h.kind][2], h.from + VEHICLES[h.kind][2], h]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}

const within = (v, a, b, what) => assert(v >= a - 1e-9 && v <= b + 1e-9, `${what}: ${v} is not between ${a} and ${b}`);
const kinds = new Set(), themes = new Set();
let early = 0, late = 0, count = {};
for (let seed = 1; seed <= 40; seed++) {
  const level = endlessLevel(seed), track = new EndlessTrack(level), side = [];
  track.extend(3000);
  themes.add(level.theme);
  let last = null;
  for (let n = 0; n < 30; n++) {
    const leg = track.legs.get(n), z0 = n * LEG, fs = features(leg), at = `seed ${seed} leg ${n}`;
    assert.equal(leg.n, n);
    assert.equal(leg.milestone, n ? z0 : null, at);
    if (n === 0) { assert.equal(fs.length, 0, 'the first leg is clear road'); continue; }
    assert(fs.length >= 1 && fs.length <= 2, `${at}: ${fs.length} things`);
    if (leg.piece?.type === 'hairpin') { if (n <= 5) early++; if (n >= 16) late++; assert.deepEqual([fs.length, fs[0][0], leg.hazards.length], [1, 'hairpin', 0], `${at}: a hairpin is quite enough`); within(fs[0][1], z0 + 8, z0 + 92, at); within(fs[0][2], z0 + 8, z0 + 92, at); kinds.add('hairpin'); last = 'hairpin'; continue; }
    if (n >= 1 && n <= 5) early += fs.length; if (n >= 16) late += fs.length;
    fs.forEach(([kind, a, b, q], i) => {
      const what = `${at} ${kind}`;
      kinds.add(kind); count[kind] = (count[kind] || 0) + 1;
      assert(a >= z0 + 8 && b <= z0 + LEG - 8, `${what}: ${a.toFixed(1)} to ${b.toFixed(1)} is too near a milestone`);
      if (i) assert(a - fs[i - 1][2] >= 14, `${what}: only ${(a - fs[i - 1][2]).toFixed(1)} m after the ${fs[i - 1][0]}`);
      assert.notEqual(kind, last, `${what}: twice in a row`);
      last = kind;
      if (kind === 'mud') assert.equal(level.theme, 'monsoon'); if (kind === 'ice') assert.equal(level.theme, 'snow');
      if (kind === 'mud' || kind === 'ice') { within(q.len, 16, 28, what); for (let z = a; z <= b; z++) assert(Math.abs(track.hy(z + 0.5) - track.hy(z - 0.5)) < 0.05, `${what} on a hill`); }
      if (kind === 'loose') { within(q.len, 18, 28, what); for (let z = a; z <= b; z++) assert(track.hy(z + 0.5) - track.hy(z - 0.5) > 0.11, `${what} where it is not steep`); }
      if (kind === 'overhang') within(q.len, 13, 20, what);
      if (kind === 'ford') { within(q.len, 13, 17, what); const w = leg.zones.some((o) => o.type === 'wide-drop' && o.z === q.z && o.amount === 1); assert(w, `${what} has no room beside it`); for (let z = a; z <= b; z++) assert(Math.abs(track.hy(z + 0.5) - track.hy(z - 0.5)) < 0.052, `${what} on a hill`); }
      if (kind === 'slabs') within(q.len, 7, n < 3 ? 9.5 : 16, what);
      if (kind === 'stream') assert.equal(q.len, 8);
      if (kind === 'bank') { within(q.len, 16, 28, what); within(q.amount, 0.5, 1, what); }
      if (kind === 'slide') { within(q.len, 11, 14, what); const w = leg.zones.find((o) => o.type === 'wide-drop' && o.len === 20); assert(w && w.amount === 0.8 && Math.abs(w.z + 10 - q.z - q.len / 2) < 0.01, `${what} has no room beside it`); }
      if (kind === 'rockfall') within(q.count, 5, 10, what);
      if (kind === 'goats') within(q.count, 3, 5, what);
      if (kind === 'parked') { assert(VEHICLES[q.kind]); assert(track.fitsNear(q.z).some((f) => f.z === q.z), 'the ledge is wide enough to pass it'); assert(track.halfDrop(q.z) + track.halfWall(q.z) >= VEHICLES[q.kind][0] * 2 + 3.2, `${what}: no room to pass`); }
      if (kind === 'oncoming' || kind === 'bridge') assert.equal(fs.length, 1, `${what} needs the leg to itself`);
      if (kind === 'oncoming') { const w = leg.zones.find((o) => o.type === 'wide-wall'); assert(w && w.len === 20 && w.amount === 2.7 && Math.abs(w.z + 10 - q.bay) < 0.01, `${what} has no bay`); assert.equal(q.from - q.bay, 38); }
      if (kind === 'bridge') {
        within(q.len, 12, 17, what); within(q.z, z0 + 40, z0 + 74, what);
        for (let z = q.z - 22; z <= q.z + q.len + 5; z++) assert(1 / Math.abs(track.curvature(z)) >= 39.5, `${what}: a bend of ${(1 / Math.abs(track.curvature(z))).toFixed(0)} m at ${(z - q.z).toFixed(0)}`);
      }
      side.push(kind);
    });
  }
  const twin = new EndlessTrack(endlessLevel(seed)); for (let z = 40; z <= 3000; z += 70) twin.extend(z);
  if (seed < 9) for (let n = 0; n < 30; n++) assert.deepEqual(twin.legs.get(n).zones.concat(twin.legs.get(n).hazards), track.legs.get(n).zones.concat(track.legs.get(n).hazards), 'the same number gives the same road');
}
assert.deepEqual(themes, new Set(['coast', 'monsoon', 'gorge', 'snow']));
assert.deepEqual(kinds, new Set(['slabs', 'bank', 'slide', 'stream', 'mud', 'ice', 'goats', 'parked', 'rockfall', 'oncoming', 'bridge', 'overhang', 'ford', 'loose', 'hairpin']));
early /= 40 * 5; late /= 40 * 14;
assert(late >= early * 1.4, `the end is not harder than the start: ${early.toFixed(2)} and ${late.toFixed(2)} things in a leg`);
assert.equal(hardness(0), 0); assert.equal(hardness(1500), 1); assert(hardness(500) > hardness(200));

// where nothing with a condition fits, something else is drawn
const all = { gradeOver: () => 1, climbOver: () => -1, bridgeFits: () => false, bendOver: () => 0 };
for (let i = 0; i < 300; i++) for (const theme of ['monsoon', 'snow']) for (const [kind] of features(planLeg(20, rng(i + 1), { theme, last: null, ...all }))) assert(!['mud', 'ice', 'bridge', 'ford', 'loose'].includes(kind), `${kind} where it does not fit`);
console.log(`PASS endless plan: 40 roads of 30 legs, ${early.toFixed(2)} then ${late.toFixed(2)} things in a leg | ${Object.entries(count).map((e) => e.join(' ')).join(', ')}`);
