import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim, roadPose } from '../src/sim/world.js';
import { Quaternion, Vector3 } from 'three';
await RAPIER.init();
const ang = +(process.argv[2] ?? 90);
const sim = new Sim(RAPIER, { level: LEVELS[0], startZ: LEVELS[0].track.length - 20 });
const t = sim.track, still = { throttle: 0, brake: 0, steer: 0 };
// turn on the spot (test only), then reverse to the log and tip
const zc = (sim.chute.z0 + sim.chute.z1) / 2;
const shift = roadPose(t, 3, zc), turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (t.side * ang * Math.PI) / 180);
// move the stones along with the truck
const inv = sim.truck.quat.clone().invert(), p0 = sim.truck.pos.clone();
const q1 = shift.q.clone().multiply(turn); shift.p.y += 0.1;
for (const s of sim.stones) { const b = s.body.translation(); const v = new Vector3(b.x, b.y, b.z).sub(p0).applyQuaternion(inv).applyQuaternion(q1).add(shift.p); s.body.setTranslation(v, true); }
sim.truck.place(shift.p, q1);
for (let i = 0; i < 60; i++) sim.step(still);
console.log('ready u', sim.u.toFixed(2), 'log at', sim.chute.u.toFixed(2), 'edge', (-t.halfDrop(zc)).toFixed(2), 'bed', sim.load.inBed);
for (let i = 0; i < 60 * 9; i++) { sim.step({ ...still, brake: sim.truck.speed > -0.9 ? 0.35 : 0 }); if (i % 60 === 0) console.log(' rev', 'u', sim.u.toFixed(2), 'v', sim.truck.speed.toFixed(2), 'bed', sim.load.inBed); }
for (let i = 0; i < 60 * 14 && sim.state === 'drive'; i++) { sim.step({ ...still, tip: 1 }); if (i % 60 === 0) console.log(' tip', (sim.truck.tilt * 57).toFixed(0), 'bed', sim.load.inBed, 'chute', sim.load.chute, 'yard', sim.load.yard, 'u', sim.u.toFixed(2)); }
console.log(sim.state, sim.events.filter((e) => e.type === 'done')[0]);
