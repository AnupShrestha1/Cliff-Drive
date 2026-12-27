// The ground and hazards of an endless road roll along with the truck: always there, never piling up, and there again on the way back.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, roadPose } from '../src/sim/world.js';
import { endlessLevel, LEG } from '../src/sim/endless.js';
import { Track } from '../src/sim/track.js';
import { LEVELS } from '../src/levels.js';
import { waterNear } from '../src/audio.js';
await RAPIER.init();
const still = { throttle: 0, brake: 0, steer: 0, hand: true };
const make = (seed, opts = {}) => new Sim(RAPIER, { level: endlessLevel(seed), stones: 0, ...opts });
/** Carries the truck along the road without driving it, `v` metres a second, and lets the builder keep up as it would in the game. */
function carry(sim, to, v, each = () => {}) {
  const { pos } = sim.truck, way = Math.sign(to - pos.z) * v / 60;
  while ((to - pos.z) * way > 0) { pos.z += way; sim.progress = Math.max(sim.progress, pos.z); sim.roll(); each(pos.z); }
}
const size = (sim) => ({ bodies: sim.world.bodies.len(), colliders: sim.world.colliders.len(), info: sim.info.size, things: sim.slabs.length + sim.planks.length + sim.vehicles.length + sim.goats.length + sim.falls.length + sim.beams.length });

{ // four kilometres on there is no more of anything than there was after one
  const sim = make(3), most = [{}, {}, {}, {}];
  carry(sim, 4000, 12, (z) => { const m = most[Math.min(3, Math.floor(z / 1000))], s = size(sim); for (const k in s) m[k] = Math.max(m[k] || 0, s[k]); });
  for (const k of ['bodies', 'colliders', 'info', 'things']) assert(most[3][k] <= most[1][k] * 1.3 + 20, `${k} pile up: ${most.map((m) => m[k]).join(', ')}`);
  assert(sim.track.solvedTo >= 4800, 'the road is laid well ahead');
  assert(sim.track.sections.size < 80, `${sim.track.sections.size} sections of ground are kept`);
  console.log('ok   level:', most.map((m) => `${m.bodies} bodies ${m.colliders} colliders`).join(' | '));
  sim.dispose();
}

{ // a slow machine: the builder never gets a turn, yet the truck never comes to the end of the road
  const sim = make(5);
  sim.roll = () => Sim.prototype.roll.call(sim, 0);
  carry(sim, 404, 14, (z) => { assert(sim.groundReady(z - 20, z + 50), `no ground ahead of ${z.toFixed(0)}`); for (const [n, leg] of sim.track.legs) if (leg.zones.length + leg.hazards.length && n * LEG < z + 50 && n * LEG + LEG > z - 50) assert(sim.legs.has(n), `leg ${n} is empty at ${z.toFixed(0)}`); });
  sim.dispose();
  const lucky = make(5), lag = [];
  carry(lucky, 1000, 14, (z) => { if (!lucky.groundReady(z - 50, z + 95)) lag.push(z); });
  assert(lag.length < 40, `the builder is behind for ${lag.length} steps in a kilometre`);
  lucky.dispose();
  console.log('ok   never short of road');
}

{ // three hundred metres past a bridge, then back over it, wheels on the ground all the way
  let sim, bridge;
  for (let seed = 1; !bridge; seed++) { sim?.dispose(); sim = make(seed); sim.track.extend(900); bridge = [...sim.track.legs.values()].flatMap((l) => l.zones).find((q) => q.type === 'bridge' && q.z < 700); }
  sim.judge = () => {};
  const n = Math.floor(bridge.z / LEG);
  carry(sim, bridge.z + 320, 14);
  assert(!sim.legs.has(n), 'the bridge has gone from the world');
  assert.equal(sim.planks.filter((p) => Math.abs(p.z - bridge.z) < 30).length, 0);
  const seen = new Set();
  for (let z = bridge.z + 320; z > bridge.z - 30; z--) {
    const { p, q } = roadPose(sim.track, 0, z); p.y += 0.12;
    sim.truck.place(p, q); sim.step(still); sim.events.length = 0;
    const at = sim.track.roadPoint(0.98, z, {}), y = sim.track.hy(z) + 6, hit = sim.world.castRay(new RAPIER.Ray({ x: at.x, y, z }, { x: 0, y: -1, z: 0 }), 12, true, undefined, undefined, undefined, undefined, (c) => sim.info.get(c.handle)?.kind !== 'truck');
    assert(hit, `nothing under the wheels at ${(z - bridge.z).toFixed(0)} m from the bridge`);
    const kind = sim.info.get(hit.collider.handle)?.kind;
    seen.add(kind);
    if (z > bridge.z + 2 && z < bridge.z + bridge.len - 2) assert.equal(kind, 'plank', `${kind} in the middle of the bridge`);
  }
  assert(seen.has('plank') && seen.has('ground'));
  assert(sim.legs.has(n), 'the bridge came back');
  sim.dispose();
  console.log('ok   there again on the way back');
}

{ // goats, rockfalls and oncoming traffic happen once; slabs and parked trucks are still there
  const once = ['goats', 'rockfall', 'oncoming'], stays = ['parked'];
  let checked = { once: 0, stays: 0 };
  for (let seed = 1; seed < 16; seed++) {
    const sim = make(seed), had = (leg) => sim.legs.get(leg.n)?.things.map((s) => s.kind || 'fall') || [];
    const first = new Map();
    carry(sim, 1200, 20, () => { for (const [n, l] of sim.legs) if (!first.has(n)) first.set(n, had(l.leg)); });
    carry(sim, 300, 20);
    for (let n = 2; n <= 5; n++) {
      const leg = sim.track.legs.get(n), now = had(leg);
      for (const h of leg.hazards) {
        const kind = { goats: 'goat', rockfall: 'fall', oncoming: 'vehicle', parked: 'vehicle' }[h.type];
        assert(first.get(n).includes(kind), `${h.type} was there the first time`);
        if (once.includes(h.type)) { checked.once++; assert(!now.includes(kind), `${h.type} came back`); }
        if (stays.includes(h.type)) { checked.stays++; assert(now.includes(kind), `the ${h.kind} has gone`); }
      }
      if (leg.zones.some((q) => q.type === 'slabs')) { checked.stays++; assert(now.includes('slab')); }
    }
    sim.dispose();
  }
  assert(checked.once > 3 && checked.stays > 3);
  console.log('ok   what happens once and what stays');
}

{ // the end of a run
  const count = (sim, secs, inp) => { const n = {}; for (let i = 0; i < secs * 60; i++) { sim.step(inp(i)); for (const e of sim.events) n[e.type] = (n[e.type] || 0) + 1; sim.events.length = 0; } return n; };
  const a = make(2, { stones: undefined });
  assert.equal(a.load.inBed, 60); assert.equal(a.distance, 0);
  for (const s of a.stones) a.retire(s);
  const spent = count(a, 5, () => still);
  assert.equal(spent.spent, 1); assert(!spent.fallen && !spent.done); assert.equal(a.state, 'done');
  a.dispose();
  for (const [what, lean, up] of [['leaning on the rock', 1.15, 0.6], ['hanging on the edge', 0, 1.2]]) { // nobody can drive on from here, so an empty bed ends it all the same
    const c = make(2, { stones: undefined }), { body, pos } = c.truck;
    count(c, 1, () => still);
    body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    body.setTranslation({ x: pos.x, y: pos.y + up, z: pos.z }, true);
    body.setRotation({ x: 0, y: 0, z: Math.sin(lean / 2), w: Math.cos(lean / 2) }, true);
    for (const s of c.stones) c.retire(s);
    const n = count(c, 5, () => still);
    assert.equal(c.state, 'done', `${what} with an empty bed, and the run goes on for ever`); assert(!n.fallen);
    c.dispose();
  }
  for (const seed of [2, 4, 6]) {
    const b = make(seed, { stones: undefined, startZ: 60 });
    assert.equal(b.load.inBed, 60, 'a full load, whatever road the last run was on');
    const fell = count(b, 16, (i) => ({ throttle: 1, brake: 0, steer: i > 30 ? -b.track.side * 0.6 : 0 }));
    assert.equal(fell.fallen, 1); assert(!fell.spent && !fell.yard); assert.equal(b.state, 'fallen');
    assert(b.distance >= 60 && b.distance < 160);
    b.dispose();
  }
  console.log('ok   ends once, one way or the other');
}
{ // a stream is heard from 45 m off, also from the next hundred metres
  const by = (zones, z) => Math.max(0, ...zones.filter((q) => q.type === 'stream' || q.type === 'ford').map((q) => 1 - Math.abs(q.z + 3 - z) / 45));
  const sim = make(5); let heard = 0;
  carry(sim, 3000, 30, (z) => { const want = by([...sim.track.legs.values()].flatMap((l) => l.zones), z); assert(Math.abs(waterNear(sim.track, z) - want) < 1e-9, `at ${z.toFixed(0)} the stream is ${waterNear(sim.track, z)} loud, not ${want}`); if (want > 0.9) heard++; });
  assert(heard > 5, 'no stream on this road to hear'); sim.dispose();
  for (const level of LEVELS) { const track = new Track(level); for (let z = 0; z < track.length; z += 5) assert.equal(waterNear(track, z), by(track.zones, z)); }
  console.log('ok   streams are heard');
}
console.log('PASS endless roll');
