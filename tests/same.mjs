// The ten roads must come out exactly as they did when tests/same.json was written: the ground, what stands on it, how it is drawn, and how it drives.
// node tests/same.mjs [--write] ; --write records them anew (after a change to the roads that was meant, or on another machine)
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import { Track } from '../src/sim/track.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { LEVELS, prepare } from '../src/levels.js';
import { buildTerrain } from '../src/view/terrain.js';
import { themeOf } from '../src/view/levelview.js';
import { A } from '../src/view/assets.js';
import { Texture } from 'three';
for (const n of ['rock', 'rock_n', 'dirt', 'dirt_n', 'grass', 'foliage']) A.tex[n] = new Texture(); // the pictures themselves are not needed
await RAPIER.init();
const file = new URL('./same.json', import.meta.url), write = process.argv.includes('--write'), was = write ? {} : JSON.parse(fs.readFileSync(file, 'utf8')), now = {};
const hash = (put) => { const h = createHash('sha1'); put((a) => h.update(ArrayBuffer.isView(a) ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : typeof a === 'string' ? a : new Uint8Array(new Float64Array([].concat(a)).buffer))); return h.digest('hex').slice(0, 16); };
const xyz = (p) => [p.x, p.y, p.z, p.w ?? 0];

for (const level of LEVELS) {
  prepare(level, Track);
  const track = new Track(level.track, level.hazards), out = (now[level.id] = {});
  out.shape = hash((add) => {
    for (const s of Object.values(track.build())) { add(s.pos); add(s.idx); add(s.u); }
    for (let z = 0; z <= track.length; z++) add([track.cx(z), track.hy(z), track.halfDrop(z)]);
  });
  out.drawn = hash((add) => buildTerrain(track, themeOf(level)).root.traverse((o) => {
    if (!o.isMesh) return;
    for (const k of Object.keys(o.geometry.attributes)) { add(k); add(o.geometry.attributes[k].array); }
    if (o.geometry.index) add(o.geometry.index.array);
    if (o.isInstancedMesh) { add(o.instanceMatrix.array); if (o.instanceColor) add(o.instanceColor.array); }
    add([...xyz(o.position), +o.castShadow, +o.receiveShadow]);
  }));
  const sim = new Sim(RAPIER, { level, track, quick: true }), bot = new Bot(sim);
  out.things = hash((add) => {
    for (const s of [...sim.slabs, ...sim.planks, ...(sim.beams || [])]) add([...xyz(s.p), ...xyz(s.q), ...s.h, +!!s.weak]);
    for (const o of sim.vehicles) add([...xyz(o.ground), ...xyz(o.q), o.paint, o.z ?? 0]);
    for (const g of sim.goats) add([...xyz(g.p), g.u, g.z, g.t, g.dir, g.delay]);
    for (const f of sim.falls) add([f.z, f.count]);
    add([sim.total, sim.info.size, sim.world.bodies.len(), sim.world.colliders.len()]);
  });
  for (let i = 0; i < 600; i++) sim.step(bot.input());
  out.driven = hash((add) => add([...xyz(sim.truck.pos), ...xyz(sim.truck.quat), sim.load.inBed]));
  sim.dispose();
}
if (write) { fs.writeFileSync(file, JSON.stringify(now, null, 1) + '\n'); console.log(`${LEVELS.length} roads recorded`); process.exit(0); }
const bad = Object.keys(now).flatMap((id) => Object.keys(now[id]).filter((k) => now[id][k] !== was[id]?.[k]).map((k) => `${id}: ${k}`));
console.log(bad.length ? 'CHANGED ' + bad.join(', ') : `${LEVELS.length} roads unchanged`);
process.exit(bad.length ? 1 : 0);
