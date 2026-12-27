// The endless road's shape: the same however it is built, never too tight or steep, and its sections meet exactly.
import assert from 'node:assert/strict';
import { EndlessTrack, endlessLevel, LEG } from '../src/sim/endless.js';
import { inTurn, hairpin } from '../src/sim/shape.js';

const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
let hairpins = 0, hills = 0;
for (const seed of seeds) {
  const all = new EndlessTrack(endlessLevel(seed)); all.extend(3000);
  const bit = new EndlessTrack(endlessLevel(seed)); for (let z = LEG; z <= 3000; z += LEG) bit.extend(z);
  for (let z = -20; z < 3000; z++) assert(Math.abs(all.cx(z) - bit.cx(z)) < 1e-6, `seed ${seed}: built in one go and bit by bit differ at ${z}`);
  assert(all.solvedTo >= 3000);

  const before = [bit.cx(1500), bit.roadY(-1.2, 1500), bit.edge(1500)];
  bit.extend(4000);
  assert.deepEqual([bit.cx(1500), bit.roadY(-1.2, 1500), bit.edge(1500)], before, 'the road behind must never move');

  let tight = 1e9, steep = 0, at, low = 0, high = 0;
  for (let z = 20; z < 2950; z += 0.5) {
    const r = 1 / Math.abs(all.curvature(z)), g = Math.abs(Math.tan(all.pitch(z)));
    const turn = all.turnNear(z), on = all.pieceAt(z)?.grade ?? 0;
    if (turn && (inTurn(turn, z - 7) || inTurn(turn, z + 7))) assert(r > 7.4, `seed ${seed}: a hairpin of ${r.toFixed(1)} m at ${z}`);
    else if (r < tight) { tight = r; at = z; }
    if (on) { assert(g < Math.max(0.135, Math.abs(on) + 0.02), `seed ${seed}: ${g.toFixed(3)} on a hill of ${on.toFixed(3)} at ${z}`); }
    else steep = Math.max(steep, g);
    low = Math.min(low, all.hy(z)); high = Math.max(high, all.hy(z));
  }
  for (let z = 1; z < 20; z++) steep = Math.max(steep, Math.abs(Math.tan(all.pitch(z))));
  assert(tight > 11.9, `seed ${seed}: a bend of ${tight.toFixed(1)} m at ${at}`);
  assert(steep < 0.13, `seed ${seed}: a climb of ${steep.toFixed(3)}`);
  assert(low > -60 && high < 60, `seed ${seed}: the road wanders from ${low.toFixed(0)} to ${high.toFixed(0)} m`);
  assert.deepEqual(all.pieces.slice(0, 5).map((p) => p?.type ?? null), [null, null, 'climb', 'level', 'hairpin'], 'the first of each comes early, with nothing before 200 m');
  for (const p of new Set(all.pieces.slice(0, 29))) if (p?.type === 'hairpin') {
    hairpins++; const h = hairpin(p.r).half; let a = 9, b = -9; for (let z = p.z - h; z < p.z + h; z += 0.5) { a = Math.min(a, all.yaw(z)); b = Math.max(b, all.yaw(z)); }
    assert(b - a > 2.4, `seed ${seed}: a hairpin that only turns ${((b - a) * 57.3).toFixed(0)} degrees`);
  } else if (p) { hills++; let m = 0, n = 0; for (let z = p.z + 16; z < p.z + p.len - 16; z++) { m += Math.tan(all.pitch(z)); n++; } assert(Math.abs(-m / n) - Math.abs(p.grade) < 0.02 && Math.abs(Math.abs(m / n) - Math.abs(p.grade)) < 0.02, `seed ${seed}: ${p.type} of ${p.grade.toFixed(3)} comes out at ${(m / n).toFixed(3)}`); }
  for (let n = 0; n < 29; n++) { // each leg is solved on its own: where two meet, both must have the line in the same place
    const a = all.solve(n), b = all.solve(n + 1);
    for (let d = -3; d <= 3; d++) assert(Math.abs(a[2 * LEG + d] - b[LEG + d]) < 0.02, `seed ${seed}: legs ${n} and ${n + 1} disagree by ${Math.abs(a[2 * LEG + d] - b[LEG + d]).toFixed(3)} m`);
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
assert(hairpins > 100 && hills > 200);
{ // how high the road is somewhere does not depend on who asked first
  const a = new EndlessTrack(endlessLevel(3)), b = new EndlessTrack(endlessLevel(3)), y = a.hy(2500); b.extend(900); b.hy(1200); assert.equal(b.hy(2500), y);
  for (const [theme, want] of [['coast', false], ['monsoon', true], ['gorge', true], ['snow', true]]) { let most = 0; for (let s = 1; s < 60; s++) { const l = endlessLevel(s); if (l.theme !== theme) continue; const t = new EndlessTrack(l); for (let z = 0; z < 3000; z += 10) { const k = t.fogAt(z); assert(k >= 0 && k <= 1 && (z > 130 || !k)); most = Math.max(most, k); } } assert.equal(most > 0.9, want, `fog on the ${theme}`); }
}
console.log(`PASS endless track: ${seeds.length} roads of 3 km, ${((performance.now() - t0) / 200).toFixed(1)} ms for each new 100 m`);
