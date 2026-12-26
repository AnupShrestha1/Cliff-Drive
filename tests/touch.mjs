// What is the truck touching? node tests/touch.mjs level z0 z1
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { Sim, DT } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS } from '../src/levels.js';
await RAPIER.init();
const [i, a, b, from = a] = process.argv.slice(2).map(Number); // optional 4th: start driving further back
const sim = new Sim(RAPIER, { level: LEVELS[i], startZ: from }), bot = new Bot(sim, {});
const name = (h) => { const o = sim.info.get(h); return o ? o.kind : 'ground'; };
let t = 0;
while (t < (from < a ? 400 : 45) && sim.state === 'drive' && sim.truck.pos.z < b) {
  sim.step(bot.input()); t += DT;
  if (Math.round(t / DT) % (from < a ? 12 : 20)) continue;
  if (sim.truck.pos.z < a) { sim.events.length = 0; continue; }
  const ev = sim.events.map((e) => e.type + (e.other ? ':' + e.part + '/' + e.other : '')).join(' '); sim.events.length = 0;
  const tr = sim.truck, e = new THREE.Euler().setFromQuaternion(tr.quat, 'YXZ'), hits = {};
  for (let k = 0; k < tr.body.numColliders(); k++) {
    const c = tr.body.collider(k);
    sim.world.contactPairsWith(c, (o) => { const n = name(o.handle); if (n !== 'stone') sim.world.contactPair(c, o, (m) => { if (m.numContacts() && m.contactDist(0) < 0.01) hits[`${k}:${n}`] = 1; }); });
  }
  const u = sim.track.uAt(tr.pos.x, tr.pos.z);
  console.log(t.toFixed(1), 'z', tr.pos.z.toFixed(1), 'u', u.toFixed(2), 'v', tr.speed.toFixed(1), 'above road', (tr.pos.y - sim.track.roadY(u, tr.pos.z)).toFixed(2), 'pitch', (-e.x).toFixed(2), 'road', sim.track.pitch(tr.pos.z).toFixed(2), 'roll', e.z.toFixed(2),
    'wheels', tr.wheels.map((w) => (w.contact ? 1 : 0)).join(''), 'loose', sim.loose.filter((l) => l.body && l.body.translation && Math.abs(l.body.translation().z - tr.pos.z) < 5).length, Object.keys(hits).join(' '), '|', ev, '| want', bot.want?.toFixed(2));
}
