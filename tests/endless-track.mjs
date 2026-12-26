// The endless road's shape: the same however it is built, never too tight or steep, and its sections meet exactly.
import assert from 'node:assert/strict';
import { EndlessTrack, endlessLevel, LEG } from '../src/sim/endless.js';

const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
for (const seed of seeds) {
  const all = new EndlessTrack(endlessLevel(seed)); all.extend(3000);
  const bit = new EndlessTrack(endlessLevel(seed)); for (let z = LEG; z <= 3000; z += LEG) bit.extend(z);
  for (let z = -20; z < 3000; z++) assert(Math.abs(all.cx(z) - bit.cx(z)) < 1e-6, `seed ${seed}: built in one go and bit by bit differ at ${z}`);
  assert(all.solvedTo >= 3000);

  const before = [bit.cx(1500), bit.roadY(-1.2, 1500), bit.edge(1500)];
  bit.extend(4000);
  assert.deepEqual([bit.cx(1500), bit.roadY(-1.2, 1500), bit.edge(1500)], before, 'the road behind must never move');

  let tight = 1e9, steep = 0, at;
  for (let z = 20; z < 2950; z += 0.5) {
    const r = 1 / Math.abs(all.curvature(z)), g = Math.abs(Math.tan(all.pitch(z)));
    if (r < tight) { tight = r; at = z; }
    steep = Math.max(steep, g);
  }
  for (let z = 1; z < 20; z++) steep = Math.max(steep, Math.abs(Math.tan(all.pitch(z))));
  assert(tight > 11.9, `seed ${seed}: a bend of ${tight.toFixed(1)} m at ${at}`);
  assert(steep < 0.13, `seed ${seed}: a climb of ${steep.toFixed(3)}`);
  for (let n = 0; n < 29; n++) { // each leg is solved on its own: where two meet, both must have the line in the same place
    const a = all.solve(n), b = all.solve(n + 1);
    for (let d = -3; d <= 3; d++) assert(Math.abs(a[2 * LEG + d] - b[LEG + d]) < 0.01, `seed ${seed}: legs ${n} and ${n + 1} disagree by ${Math.abs(a[2 * LEG + d] - b[LEG + d]).toFixed(3)} m`);
  }
  for (const z of [0, 40, 700, 1500, 2900]) for (const f of ['cx', 'hy', 'edge', 'halfWall', 'halfDrop', 'bank', 'gap', 'wet']) assert(Number.isFinite(all[f](z)), `${f}(${z})`);

  if (seed > 5) continue;
  for (const name of ['road', 'drop', 'wall']) {
    const a = all.sheet(name, 500, 525, 1), b = all.sheet(name, 525, 550, 1), w = a.cols * 3;
    assert.deepEqual(a.pos.slice(-w), b.pos.slice(0, w), 'sections meet exactly');
  }
}

// gentle at first, narrower and rougher later, and it stays there
const t = new EndlessTrack(endlessLevel(4));
assert.equal(t.halfAt(0).toFixed(3), '2.700'); assert.equal(t.halfAt(1500).toFixed(3), '2.400'); assert.equal(t.halfAt(9000), t.halfAt(1500));
assert.equal(t.roughAt(0).toFixed(3), '0.800'); assert.equal(t.roughAt(1500).toFixed(3), '1.350');
t.extend(2000);
const holes = (n) => t.potholesNear(n * LEG + 50).length;
assert.equal(holes(1), 4); assert.equal(holes(16), 10);

assert.deepEqual(endlessLevel(6), endlessLevel(6));
assert.deepEqual(new Set(Array.from({ length: 40 }, (_, i) => endlessLevel(i + 1).theme)), new Set(['coast', 'monsoon', 'gorge', 'snow']));
assert.deepEqual(new Set(Array.from({ length: 40 }, (_, i) => endlessLevel(i + 1).track.side)), new Set([1, -1]));

const t0 = performance.now(), far = new EndlessTrack(endlessLevel(9));
far.extend(20000);
console.log(`PASS endless track: ${seeds.length} roads of 3 km, ${((performance.now() - t0) / 200).toFixed(1)} ms for each new 100 m`);
