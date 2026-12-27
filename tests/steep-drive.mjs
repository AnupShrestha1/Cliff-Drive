// What steep roads ask of a truck, one hard thing at a time. node tests/steep-drive.mjs [clear|ford|loose|restart|brakes|saved|turn rig which] ; without a name, all but the turns.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { road, start, run, RIGS } from './steep.mjs';
const f = (n) => n.toFixed(2), only = process.argv[2];
const hill = (grade, more = {}) => road('hill' + grade, { length: 380, half: 3, bends: [[1, 150]], potholes: 0, rough: 0.6, ramps: [{ z: 40, len: 280, grade }], ...more });
const T = {
  clear() { // nothing that a truck carries comes near the rock overhead, on a bend as little as on the straight
    let least = 99, most = 0;
    for (const side of [1, -1]) for (const bends of [[[1, 150]], [[14, 120]]]) {
      const sim = start(road('roof', { side, bends, zones: [{ type: 'overhang', z: 90, len: 18 }] }), 'tipper', { stones: 0, startZ: 40 }), { track } = sim;
      for (let z = 84; z < 116; z += 0.5) for (let u = -(track.edge(z) - 0.2); u < track.halfWall(z) - 0.25; u += 0.3) {
        const p = track.roadPoint(u, z, {}), hit = sim.world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 0.5, z }, { x: 0, y: 1, z: 0 }), 30, true, undefined, undefined, undefined, undefined, (c) => sim.info.get(c.handle)?.kind === 'ground');
        if (hit) { least = Math.min(least, hit.timeOfImpact + 0.5); if (z > 92 && z < 106) most = Math.max(most, -u); }
      }
      sim.dispose();
    }
    assert(least > 4.2, `only ${f(least)} m under the rock`);
    assert(most > 1, 'the rock does not reach over the road');
    return `${f(least)} m clear under rock that reaches ${f(most)} m past the middle of the road`;
  },
  ford() { // the current carries a truck that does not steer towards the drop, more slowly driven the less
    const level = (side) => road('ford', { side, bends: [[0.5, 150]], hills: [[0.3, 170]], potholes: 0, rough: 0.5, zones: [{ type: 'ford', z: 90, len: 60 }, { type: 'wide-drop', z: 86, len: 68, amount: 6 }] }), out = [];
    for (const side of [1, -1]) {
      const sim = start(level(side), 'tipper', { startZ: 94 }), u = () => sim.track.uAt(sim.truck.pos.x, sim.truck.pos.z), was = u();
      run(sim, 130, 7, (b) => ({ ...b, steer: 0, brake: 0, throttle: sim.truck.speed < 3 ? 0.6 : 0 }));
      out.push(was - u()); sim.dispose();
    }
    assert(out.every((d) => d > 0.35 && d < 3), `carried ${out.map(f)} m`);
    const sim = start(level(1), 'tipper', { startZ: 70 }); sim.truck.heat = 1; run(sim, 140, 60); const h = sim.truck.heat; sim.dispose();
    assert(h < 0.3, `the brakes are still at ${f(h)} after a ford`);
    const slow = start(level(1), 'tipper', { startZ: 94 }), { grip } = slow, at = (v) => { slow.truck.speed = v; return grip.call(slow, 120, {}); }, a = at(2), b = at(8); slow.dispose();
    assert(b < a - 0.15, 'hurrying costs grip');
    return `carried ${out.map(f).join(' and ')} m, brakes cooled to ${f(h)}`;
  },
  loose() { // the diff lock is worth having
    const go = (x) => { const s = start(hill(0.2, { zones: [{ type: 'loose', z: 80, len: 120 }] }), 'tipper', { startZ: 90 }), z = s.truck.pos.z; run(s, 190, 12, (b) => ({ ...b, throttle: 1, brake: 0, low: true, lock: false, ...x })); const d = s.truck.pos.z - z; s.dispose(); return d; };
    const a = go({}), b = go({ lock: true });
    assert(a > 3, `without the lock it does not get up at all: ${f(a)} m`); assert(b > a * 1.12, `${f(b)} m with the lock, ${f(a)} without`);
    return `${f(b)} m in 12 s with the diff lock, ${f(a)} without`;
  },
  restart(rigs = process.argv[3]?.split(',') || RIGS) { // stop halfway up the steepest there is, then pull away again
    const out = [];
    for (const rig of rigs) {
      const s = start(hill(0.22), rig, { startZ: 120 }), z = s.truck.pos.z;
      run(s, 300, 1.5, (b) => ({ ...b, throttle: 0, brake: 0 })); const back = z - s.truck.pos.z;
      run(s, 300, 9, (b) => ({ ...b, throttle: 1, brake: 0, low: true })); const up = s.truck.pos.z - z; s.dispose();
      out.push(`${rig} ${f(up)}`); assert(back < 0.6, `${rig} rolls back ${f(back)} m`); assert(up > 5, `${rig} is stuck on the hill: ${f(up)} m`);
    }
    return out.join(', ') + ' m in 9 s';
  },
  brakes() { // the foot brake alone fades on a long descent; the switches keep it cool
    const down = (x, secs = 60) => { const s = start(hill(-0.18), 'tipper', { startZ: 55 }); let hot = 0, fast = 0; run(s, 300, 1.5, (b) => ({ ...b, throttle: 0.6, brake: 0 })); run(s, 300, secs, (b) => { hot = Math.max(hot, s.heat); fast = Math.max(fast, s.truck.speed); return { ...b, throttle: 0, brake: s.truck.speed > 4.5 ? 0.35 : 0, retard: false, low: false, ...x }; }); s.dispose(); return [hot, fast]; };
    const a = down({}), b = down({ retard: true, low: true });
    assert(a[0] > 0.8, `the foot brake alone only gets to ${f(a[0])}`); assert(b[0] < 0.3, `with the switches the brakes still get to ${f(b[0])}`);
    return `foot brake alone: heat ${f(a[0])}, up to ${f(a[1] * 3.6)} km/h; exhaust brake and low range: ${f(b[0])}, ${f(b[1] * 3.6)} km/h`;
  },
  saved() { // with smoking brakes and the hill still going down, the switches stop it running away
    const go = (x) => { const s = start(hill(-0.2), 'tipper', { startZ: 60 }); run(s, 300, 5, (b) => ({ ...b, throttle: s.truck.speed < 5 ? 1 : 0, brake: 0 })); s.truck.heat = 1.1; run(s, 300, 7, (b) => ({ ...b, throttle: 0, brake: 1, retard: false, low: false, ...x })); const v = s.truck.speed; s.dispose(); return v; };
    const a = go({}), b = go({ retard: true, low: true });
    assert(b < 3.5, `still doing ${f(b * 3.6)} km/h`); assert(b < a);
    return `after 7 s of full brake with nothing left in them: ${f(a * 3.6)} km/h, with the switches ${f(b * 3.6)}`;
  },
  turn(rig = process.argv[3], i = +process.argv[4]) { // round a spur (even) or into a gully, the mountain on either side
    const side = i & 1 ? 1 : -1, dir = i & 2 ? 1 : -1, seed = [5, 8, 13, 21][i];
    const s = start(road('turn' + i, { seed, side, length: 200, turns: [{ z: 95, dir, r: 9.6 }] }), rig, { startZ: 60 }), ok = run(s, 130, 70), say = `${rig} ${dir > 0 ? 'into a gully' : 'round a spur'}, rock on the ${side > 0 ? 'left' : 'right'}: ${s.load.inBed}/${s.total} aboard`;
    assert(ok, `${say}, ${s.state} at ${f(s.truck.pos.z)}`); assert(s.truck.damage < 10, `${say}, scraped`);
    s.dispose(); return say;
  },
};
let bad = 0;
for (const k of only ? [only] : Object.keys(T).filter((k) => k !== 'turn')) try { console.log('ok  ', k + ':', T[k]()); } catch (e) { bad = 1; console.log('FAIL', k + ':', e.message); }
process.exit(bad);
