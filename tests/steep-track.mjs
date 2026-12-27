// The hand-made roads with hills, hairpins, fords, overhangs and fog: is each thing where a truck can deal with it? node tests/steep-track.mjs
import assert from 'node:assert/strict';
import { LEVELS, prepare } from '../src/levels.js';
import { Track } from '../src/sim/track.js';
import { inTurn, hairpin } from '../src/sim/shape.js';
const foggy = [], out = [];
for (const level of LEVELS) {
  prepare(level, Track);
  const t = new Track(level.track, level.hazards), at = (s) => `${level.id}: ${s}`, rise = (z) => t.hy(z + 0.5) - t.hy(z - 0.5), ramps = (t.def.ramps || []).filter((q) => q.grade);
  let steep = 0, thick = 0;
  for (let z = 5; z < t.yard0; z++) {
    const r = 1 / Math.abs(t.curvature(z)), near = t.turns.some((q) => inTurn(q, z - 7) || inTurn(q, z + 7));
    assert(r > (near ? 7.4 : 11.5), at(`a bend of ${r.toFixed(1)} m at ${z}`));
    steep = Math.max(steep, Math.abs(Math.tan(t.pitch(z)))); thick = Math.max(thick, t.fogAt(z));
  }
  assert(steep < 0.23, at(`${steep.toFixed(3)} at its steepest`));
  for (const q of t.turns) { let a = 9, b = -9; for (let z = q.z - 50; z < q.z + 50; z++) { a = Math.min(a, t.yaw(z)); b = Math.max(b, t.yaw(z)); } assert(b - a > 2.4, at('a hairpin that is not one')); }
  for (const q of t.zones) if (q.type === 'ford') for (let z = q.z - 6; z < q.z + q.len + 6; z++) assert(Math.abs(rise(z)) < 0.06, at(`the ford at ${q.z} is on a slope of ${rise(z).toFixed(3)}`));
  for (const q of t.zones) if (q.type === 'loose') assert(rise(q.z + q.len / 2) > 0.11, at('loose stones where it is not steep'));
  const spots = [...level.hazards.filter((h) => h.type !== 'oncoming').map((h) => [h.type, h.z]), ...level.hazards.filter((h) => h.bay).map((h) => ['bay', h.bay]), ...t.zones.filter((q) => ['bridge', 'slabs', 'ford', 'overhang', 'ice', 'slide', 'bank', 'mud', 'stream'].includes(q.type)).map((q) => [q.type, q.z + q.len / 2])];
  for (const [what, z] of spots) {
    for (const q of t.turns) assert(Math.abs(z - q.z) > hairpin(q.r).half, at(`${what} at ${z} on a hairpin`));
    for (const q of ramps) assert(z < q.z || z > q.z + q.len, at(`${what} at ${z} on a hill`));
  }
  for (const h of level.hazards) if (h.type === 'rockfall') for (const q of t.turns) assert(h.z > q.z || q.z - hairpin(q.r).half - h.z > 30, at(`boulders from ${h.z} roll into the hairpin at ${q.z}`));
  for (const h of level.hazards) if (h.type === 'parked') for (const q of t.zones) if (['bank', 'slabs', 'slide', 'ice'].includes(q.type)) assert(h.z + 7 < q.z || h.z - 7 > q.z + q.len, at(`squeezing past at ${h.z} on ${q.type}`));
  for (const m of level.milestones) for (const q of [...t.turns.map((q) => ({ z: q.z - hairpin(q.r).half, len: hairpin(q.r).half * 2 })), ...ramps]) assert(m < q.z || m > q.z + q.len, at(`milestone ${m} on a hill or a hairpin`));
  for (const m of level.milestones) for (const h of level.hazards) if (h.type === 'goats' || h.type === 'parked') assert(m > h.z || h.z - m > 10, at(`a truck put down at ${m} touches the ${h.type} at ${h.z}`));
  if (thick > 0.5) foggy.push(level.id);
  if (ramps.length) out.push(`${level.id} ${(steep * 100).toFixed(0)}%`);
}
assert.deepEqual(foggy, ['bridge', 'snow', 'khatra']);
console.log('PASS steep roads:', out.join(', '), '| fog on', foggy.join(', '));
// the water of a ford can be drawn, and lies above the road it covers and below the wheels' tops
import { buildStream } from '../src/view/props.js';
import { themeOf } from '../src/view/levelview.js';
for (const level of LEVELS) for (const q of level.track.zones) if (q.type === 'ford') {
  const t = new Track(level.track, level.hazards), m = buildStream(t, q, themeOf(level)), p = m.geometry.attributes.position, mid = q.z + q.len / 2; let n = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = t.uAt(x, z);
    assert(Number.isFinite(x + y + z), 'the water has a hole in it');
    if (Math.abs(z - mid) < q.len / 2 - 5 && Math.abs(u) < 1.6) { n++; const d = y - t.roadPoint(u, z, {}).y; assert(d > 0.25 && d < 0.8, `${level.id}: the water stands ${d.toFixed(2)} m deep at ${z.toFixed(0)}`); }
  }
  assert(n > 5);
}
console.log('ok   fords can be drawn');
