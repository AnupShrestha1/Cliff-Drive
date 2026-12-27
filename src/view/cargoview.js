import * as THREE from 'three';
import { roadPose } from '../sim/world.js';
import { A } from './assets.js';
import { Pose } from './pose.js';
import { fit, tuck } from './dents.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _r = new THREE.Quaternion(), _v = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const DYE = ['#d8503a', '#e2a22b', '#2f8f86', '#7d5aa6', '#c9576f', '#6f9447'], FUR = ['#ffffff', '#b9a48e', '#fff1d6', '#8d8782', '#e0b48c'];
const GOAT = [0.22, 0.38, 0.58]; // half of what you see of a goat, nose to tail: more than its box in the physics
const rnd = (k) => (Math.random() - 0.5) * k;

/** The meshes of one model, each with its place inside it. */
function parts(src) {
  src.updateMatrixWorld(true);
  const inv = src.matrixWorld.clone().invert(), out = [];
  src.traverse((o) => { if (o.isMesh) out.push({ geo: o.geometry, mat: o.material, at: inv.clone().multiply(o.matrixWorld), name: o.name }); });
  return out;
}

/** Everything about the silly loads that you can see: in the bed, on the way down, and in pieces. */
export class CargoView {
  constructor(sim, root) {
    this.sim = sim; this.root = root; this.id = sim.cargo.id;
    const n = sim.stones.length, src = (name) => A.gltf.cargo.scene.getObjectByName(name);
    this.ref = sim.stones.map((s) => ({ s, pose: new Pose(), pop: 0, look: s.id * 1.7 }));
    if (this.id === 'goats') {
      const goat = A.gltf.traffic.scene.getObjectByName('Goat');
      this.sets = [];
      goat.traverse((o) => { if (o.isMesh) this.sets.push({ m: this.many(o.geometry, o.material, n), at: o === goat ? new THREE.Vector3() : o.position.clone(), leg: /Leg_(FL|BR)/.test(o.name) ? 1 : /Leg/.test(o.name) ? -1 : 0, head: /Head/.test(o.name) }); });
      this.chutes = parts(src('Chute')).map((p) => this.many(p.geo, p.mat, n));
      this.ref.forEach((q, i) => { for (const t of this.sets) t.m.setColorAt(i, _c.set(FUR[(i * 7) % 5])); });
    } else {
      const name = { melons: 'Melon', sofas: 'Sofa', piano: 'Piano' }[this.id];
      this.sets = parts(src(name)).map((p) => ({ m: this.many(p.geo, p.mat, n), mat: p.mat.name }));
      if (this.id === 'sofas') for (const t of this.sets) if (t.mat === 'Cloth') for (let i = 0; i < n; i++) t.m.setColorAt(i, _c.set(DYE[(i * 5 + (i >> 2)) % 6]));
    }
    if (sim.deck) { // straw bales, two abreast
      const [hx, hy, hz] = sim.deck.h, rows = Math.max(2, Math.round((hz * 2) / 1.25));
      this.bales = parts(src('Bale')).map((p) => this.many(p.geo, p.mat, rows * 2));
      this.baleAt = [];
      for (let i = 0; i < rows * 2; i++) this.baleAt.push(new THREE.Matrix4().compose(new THREE.Vector3((i % 2 - 0.5) * hx, -0.01, ((Math.floor(i / 2) + 0.5) / rows - 0.5) * hz * 2), new THREE.Quaternion().setFromAxisAngle(X, i % 3 === 0 ? Math.PI : 0), new THREE.Vector3(hx * 0.985, hy * 2, (hz * 2 / rows) * 0.985)));
      this.deck = new Pose();
    }
    // flying pieces: a pool of little blocks, and for the melons halves and puddles
    this.bits = []; this.block = this.many(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5 }), 150, false);
    for (let i = 0; i < 150; i++) { this.block.setMatrixAt(i, NONE); this.block.setColorAt(i, _c.set('#fff')); }
    if (this.id === 'melons') {
      this.halves = parts(src('MelonHalf')).map((p) => this.many(p.geo, p.mat, 40));
      const g = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), at = g.attributes.position;
      for (let i = 1; i < at.count - 1; i++) { const k = 0.62 + 0.38 * Math.abs(Math.sin(i * 2.3)); at.setX(i, at.getX(i) * k); at.setZ(i, at.getZ(i) * k); }
      at.setXYZ(at.count - 1, at.getX(1), at.getY(1), at.getZ(1));
      this.juice = this.many(g, new THREE.MeshStandardMaterial({ color: '#c4202c', roughness: 0.22, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 30, false);
      this.juice.userData.noShadow = true;
      for (const m of [...this.halves, this.juice]) for (let i = 0; i < m.count; i++) m.setMatrixAt(i, NONE);
      this.wet = 0; this.halfAt = 0;
    }
    this.blockAt = 0;
  }

  many(geo, mat, n, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.frustumCulled = false; m.userData.noShadow = !shadow;
    this.root.add(m);
    return m;
  }

  snap() {
    for (const q of this.ref) if (q.s.body) q.pose.push(q.s.body.translation(), q.s.body.rotation());
    if (this.deck) this.deck.push(this.sim.deck.c.translation(), this.sim.deck.c.rotation());
  }

  update(a, dt, time, dented) {
    this.ref.forEach((q, i) => {
      const { s } = q;
      if (!s.body || !q.pose.set) { for (const t of this.sets) t.m.setMatrixAt(i, NONE); if (this.chutes) for (const c of this.chutes) c.setMatrixAt(i, NONE); return; }
      q.pose.read(a, _p, _q);
      if (this.id === 'goats') fit(_p, _q, this.sim.carrier, this.sim.cargo.size, GOAT, dented); else if (dented) tuck(_p, this.sim.carrier);
      if (this.id !== 'goats') { _m.compose(_p, _q, _s.setScalar(this.id === 'melons' ? s.r : 1)); for (const t of this.sets) t.m.setMatrixAt(i, _m); return; }
      // a goat braces itself in the bed, gallops on thin air, and dangles under a parachute
      const air = !!s.air, k = time * (s.chute ? 5 : 15) + q.look, swing = air && !s.landed || s.chute ? Math.sin(k) * (s.chute ? 0.35 : 0.95) : 0;
      _p.y -= this.sim.cargo.size[1];
      _m.compose(_p, _q, _s.setScalar(1.06));
      for (const t of this.sets) {
        const x = t.head ? (air ? -0.35 : 0.12 + Math.sin(time * 1.7 + q.look) * 0.16) : t.leg ? t.leg * (swing || 0.07) : 0;
        t.m.setMatrixAt(i, _n.compose(t.at, _r.setFromAxisAngle(X, x), _s.setScalar(1)).premultiply(_m));
      }
      q.pop = s.chute ? Math.min(1, q.pop + dt * 2.6) : 0;
      const o = q.pop * (1 + Math.sin(q.pop * Math.PI) * 0.35);
      _p.y += 0.62;
      _n.compose(_p, _r.setFromEuler(new THREE.Euler(Math.sin(time * 1.3 + q.look) * 0.13, q.look, Math.cos(time * 1.1 + q.look) * 0.13)), _s.set(o, 0.3 + o * 0.7, o));
      for (const c of this.chutes) c.setMatrixAt(i, q.pop ? _n : NONE);
    });
    for (const t of this.sets) t.m.instanceMatrix.needsUpdate = true;
    if (this.chutes) for (const c of this.chutes) c.instanceMatrix.needsUpdate = true;
    if (this.bales && this.deck.set) {
      this.deck.read(a, _p, _q); _m.compose(_p, _q, dented ? _s.set(0.93, 1, 0.97) : _s.setScalar(1));
      for (const b of this.bales) { this.baleAt.forEach((l, i) => b.setMatrixAt(i, _n.multiplyMatrices(_m, l))); b.instanceMatrix.needsUpdate = true; }
    }
    if (this.bits.length && dt > 0) this.fly(dt);
  }

  // ---- bits and pieces
  bit(e, { half = false, color, size, burst = 3, lift = 3, life = 4 }) {
    const mesh = half ? this.halves : [this.block], i = half ? this.halfAt++ % 40 : this.blockAt++ % 150;
    this.bits = this.bits.filter((b) => b.mesh[0] !== mesh[0] || b.i !== i);
    if (color) { this.block.setColorAt(i, _c.set(color)); this.block.instanceColor.needsUpdate = true; }
    this.bits.push({ mesh, i, p: new THREE.Vector3(e.x + rnd(0.3), e.y + 0.1, e.z + rnd(0.3)), v: new THREE.Vector3(rnd(burst * 2), Math.random() * lift + 1, rnd(burst * 2)), q: new THREE.Quaternion().random(), ax: new THREE.Vector3().randomDirection(), w: 4 + Math.random() * 12, s: new THREE.Vector3(...size), low: Math.min(...size) * (half ? 0.4 : 0.5), life });
  }
  fly(dt) {
    const { track } = this.sim, used = new Set();
    this.bits = this.bits.filter((b) => {
      b.life -= dt; b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt);
      const u = track.uAt(b.p.x, b.p.z);
      if (b.v.y < 0 && u > -track.edge(b.p.z) && u < track.halfWall(b.p.z)) { // still over the road, so it can land on it
        const y = track.roadPoint(u, b.p.z, _v).y + b.low;
        if (b.p.y < y && b.p.y > y - 0.6) { b.p.y = y; b.v.y *= -0.35; b.v.x *= 0.6; b.v.z *= 0.6; b.w *= 0.5; if (b.v.y < 0.4) b.v.set(0, 0, 0), (b.w = 0); }
      }
      if (b.w) b.q.premultiply(_r.setFromAxisAngle(b.ax, b.w * dt));
      const k = Math.min(1, Math.max(0, b.life) * 2);
      for (const m of b.mesh) { m.setMatrixAt(b.i, b.life > 0 ? _m.compose(b.p, b.q, _s.copy(b.s).multiplyScalar(k)) : NONE); used.add(m); }
      return b.life > 0;
    });
    for (const m of used) m.instanceMatrix.needsUpdate = true;
  }

  /** What an accident looks like. Returns true when the event was one of ours. */
  handle(e, fx) {
    const { track } = this.sim;
    if (e.type === 'splat') {
      const r = e.s.r;
      this.bit(e, { half: true, size: [r, r, r], burst: 1.6, lift: 2.4, life: 9 }); this.bit(e, { half: true, size: [r * 0.94, r * 0.94, r * 0.94], burst: 1.6, lift: 2.4, life: 9 });
      for (let i = 0; i < 7; i++) this.bit(e, { color: i % 3 ? '#e2313b' : '#2c6a34', size: [0.05 + Math.random() * 0.08, 0.05, 0.05 + Math.random() * 0.08], life: 3 + Math.random() * 2 });
      fx.puff(e, 9, 0.2, { color: '#e8404a', size: 0.22, grow: 1.5, life: 0.55, alpha: 0.75, burst: 2.4, lift: 1.5 });
      fx.puff(e, 16, 0.2, { color: '#d8202c', size: 0.05, grow: 0, life: 0.9, alpha: 1, burst: 3.6, lift: 3.4, fall: 9.8, drag: 0.2, hard: 1 });
      const u = track.uAt(e.x, e.z);
      if (u > -track.edge(e.z) + 0.3 && u < track.halfWall(e.z) - 0.2) { const { p, q } = roadPose(track, u, e.z); p.y += 0.03; this.juice.setMatrixAt(this.wet++ % 30, _m.compose(p, q, _s.set(0.5 + Math.random() * 0.4, 1, 0.5 + Math.random() * 0.4))); this.juice.instanceMatrix.needsUpdate = true; }
    } else if (e.type === 'smash') {
      for (let i = 0; i < 26; i++) this.bit(e, { color: i % 3 === 0 ? '#101014' : '#f6f1e4', size: i % 3 === 0 ? [0.03, 0.03, 0.18] : [0.045, 0.03, 0.27], burst: 4.5, lift: 5.5, life: 6 + Math.random() * 3 });
      for (let i = 0; i < 16; i++) this.bit(e, { color: i % 5 === 4 ? '#c9962f' : '#131318', size: [0.15 + Math.random() * 0.5, 0.05, 0.12 + Math.random() * 0.4], burst: 2.8, lift: 4, life: 7 + Math.random() * 3 });
      fx.puff(e, 14, 0.7, { color: '#8a8078', size: 0.6, grow: 1.8, life: 1.3, alpha: 0.5, burst: 2.6 });
    } else if (e.type === 'thud') {
      fx.puff(e, 5, 0.5, { color: '#cbbfa8', size: 0.45, grow: 1.5, life: 0.9, alpha: 0.45, burst: 1.4 });
      if (this.id === 'sofas') for (let i = 0; i < 9; i++) fx.add({ x: e.x + rnd(1), y: e.y + 0.3, z: e.z + rnd(0.6), vx: rnd(2.4), vy: 1.4 + Math.random() * 1.6, vz: rnd(2.4), color: '#fffdf6', size: 0.06, grow: 0, life: 2.4, alpha: 0.95, hard: 1, fall: 1.6, drag: 1.4 }); // feathers
    } else if (e.type === 'crumble') { // driven over
      if (this.id === 'melons') return this.handle({ ...e, type: 'splat', s: { r: 0.33 } }, fx);
      if (this.id === 'piano') return this.handle({ ...e, type: 'smash' }, fx);
      this.handle({ ...e, type: 'thud' }, fx);
      for (let i = 0; i < 12; i++) this.bit(e, { color: DYE[i % 2], size: [0.1 + Math.random() * 0.3, 0.06, 0.1 + Math.random() * 0.3] });
    } else return false;
    return true;
  }
}
