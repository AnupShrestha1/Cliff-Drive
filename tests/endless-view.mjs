// The picture of an endless road: no seams, nothing missing, never more of it as the truck goes on, and built in slices too small to feel.
import assert from 'node:assert/strict';
import { Texture } from 'three';
import { A } from '../src/view/assets.js';
import { sheetGeometry } from '../src/view/terrain.js';
import { EndlessTerrain } from '../src/view/endlessterrain.js';
import { themeOf } from '../src/view/levelview.js';
import { EndlessTrack, endlessLevel } from '../src/sim/endless.js';
for (const n of ['rock', 'rock_n', 'dirt', 'dirt_n', 'grass', 'foliage']) A.tex[n] = new Texture();

{ // where two pieces meet, both have the same points and are lit the same way
  const track = new EndlessTrack(endlessLevel(3)), theme = themeOf(endlessLevel(3));
  track.extend(1200);
  let most = 0;
  for (let s = 2; s < 40; s++) for (const name of ['road', 'drop', 'wall']) {
    const [a, b] = [s, s + 1].map((k) => { const q = track.section(name, k), pad = Math.round(1 / q.dz); return { q, pad, g: sheetGeometry(track, q, name, theme, pad) }; });
    const w = a.q.cols * 3, i = (a.q.rows - 1 - a.pad) * w, j = b.pad * w;
    for (const k of ['position', 'normal']) { const p = a.g.attributes[k].array, q = b.g.attributes[k].array; for (let c = 0; c < w; c++) most = Math.max(most, Math.abs(p[i + c] - q[j + c])); }
    assert.equal(a.g.index.count, (a.q.rows - 1 - a.pad * 2) * (a.q.cols - 1) * 6, 'the spare metre is not drawn');
  }
  assert(most < 0.001, `pieces differ by ${most} where they meet`);
  console.log('ok   no seams');
}

/** Everything drawn: how many meshes and points, and which stretch of road they cover without a hole. */
function look(t) {
  let meshes = 0, points = 0; const at = [];
  t.root.traverse((o) => { if (o.isMesh && o.visible) { meshes++; points += o.geometry.attributes.position.count * (o.isInstancedMesh ? o.count : 1); if (o.userData.span) at.push(o.userData.span); } });
  at.sort((a, b) => a[0] - b[0]);
  let to = at[0]?.[1];
  for (const [a, b] of at) { if (a > to + 1e-6) return { meshes, points, from: at[0][0], to, hole: a }; to = Math.max(to, b); }
  return { meshes, points, from: at[0]?.[0], to };
}
for (const [seed, low] of [[2, false], [5, true], [7, false]]) { // drive four kilometres, a picture every sixtieth of a second
  const level = endlessLevel(seed), track = new EndlessTrack(level); track.extend(1000);
  const t0 = performance.now(), t = new EndlessTerrain(track, themeOf(level), { low, z: 4 }), first = performance.now() - t0, seen = [];
  let longest = 0, total = 0, frames = 0, over = 0;
  for (let z = 4; z < 4000; z += 12 / 60) {
    if (track.solvedTo < z + 900) track.extend(z + 900);
    const s = performance.now(); t.update(z); const ms = performance.now() - s;
    longest = Math.max(longest, ms); total += ms; frames++; if (ms > 8) over++;
    if (frames % 97 === 0) {
      const v = look(t); seen.push([z, v]);
      assert(!v.hole, `seed ${seed}: a hole in the ground at ${v.hole}, truck at ${z.toFixed(0)}`);
      assert(v.from <= z - 350 && v.to >= z + 550, `seed ${seed}: only ${v.from} to ${v.to} is there with the truck at ${z.toFixed(0)}`);
      assert(t.sharp(z - 50, z + 170), `seed ${seed}: rough ground close to the truck at ${z.toFixed(0)}`);
    }
    track.forget(z - 125, z + 325);
  }
  const most = (a, b, k) => Math.max(...seen.filter(([z]) => z >= a && z < b).map(([, v]) => v[k]));
  for (const k of ['meshes', 'points']) assert(most(3000, 4000, k) <= most(1000, 2000, k) * 1.2, `${k} pile up: ${most(1000, 2000, k)} then ${most(3000, 4000, k)}`);
  // and back again
  for (let z = 4000; z > 3500; z -= 0.2) { t.update(z); if (Math.round(z * 5) % 97 === 0) { const v = look(t); assert(!v.hole && v.from <= z - 350, `a hole on the way back at ${z.toFixed(0)}`); } }
  assert(over < frames * 0.002, `${over} of ${frames} pictures took over 8 ms`);
  console.log(`ok   seed ${seed}${low ? ' low' : ''}: ${most(3000, 4000, 'meshes')} meshes, ${(most(3000, 4000, 'points') / 1000).toFixed(0)}k points, ${first.toFixed(0)} ms to begin, then ${(total / frames).toFixed(2)} ms a picture, longest ${longest.toFixed(1)}`);
  t.dispose();
}
console.log('PASS endless view');
