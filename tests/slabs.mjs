// Prints how far each loose slab's top sits above or below the road around it (metres).
import * as THREE from 'three';
import { Sim } from '../src/sim/world.js';
import { LEVELS } from '../src/levels.js';
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
for (const i of (process.argv[2] ? [+process.argv[2]] : [1, 2, 4, 5, 6, 7, 8, 9])) {
  const sim = new Sim(RAPIER, { level: LEVELS[i], startZ: 0 });
  const t = sim.track;
  for (const s of sim.slabs) {
    const p = s.body.translation(), q = s.body.rotation(), Q = new THREE.Quaternion(q.x, q.y, q.z, q.w), out = [];
    for (const [a, b] of [[-0.6, -1.2], [0.6, -1.2], [-0.6, 1.2], [0.6, 1.2]]) {
      const w = new THREE.Vector3(a, 0, b).applyQuaternion(Q).add(p);
      out.push((w.y - t.roadY(t.uAt(w.x, w.z), w.z)).toFixed(2));
    }
    console.log(LEVELS[i].id.padEnd(8), 'z', p.z.toFixed(1), 'u', t.uAt(p.x, p.z).toFixed(2), 'slope', t.slope(p.z).toFixed(2), 'pitch', t.pitch(p.z).toFixed(2), 'centre-road', out.join(' '));
  }
  sim.dispose?.();
}
