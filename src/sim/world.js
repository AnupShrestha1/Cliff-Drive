import { Vector3, Quaternion, Matrix4 } from 'three';
import { Track, YARD, VEHICLES } from './track.js';
import { Truck, DIM } from './truck.js';
import { rng, clamp, smooth } from './noise.js';
import { prepare } from '../levels.js';

export const DT = 1 / 60;
const v = () => new Vector3();
const _a = v(), _b = v(), _c = v(), _q = new Quaternion(), _m = new Matrix4();
const UP = new Vector3(0, 1, 0);

/** Turns a road position into a pose that sits flat on the road. */
export function roadPose(track, u, z, back = false) {
  const p = v(), ahead = v(), side = v();
  track.roadPoint(u, z, p);
  track.roadPoint(u, z + 1.5, ahead);
  const behind = track.roadPoint(u, z - 1.5, v());
  const f = ahead.sub(behind).normalize();
  if (back) f.negate();
  side.crossVectors(UP, f).normalize();
  const up = v().crossVectors(f, side);
  return { p, q: new Quaternion().setFromRotationMatrix(_m.makeBasis(side, up, f)) };
}

/** A lumpy stone as a small convex point cloud. */
export const STONE_SHAPES = 8;
export function stonePoints(r, shape) {
  const rand = rng(shape * 977 + 5), pts = [], sx = 0.82 + rand() * 0.36, sy = 0.76 + rand() * 0.3, sz = 0.82 + rand() * 0.36;
  const g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 14; i++) {
    const y = 1 - (i / 13) * 2, q = Math.sqrt(1 - y * y), a = i * g, k = r * (0.84 + rand() * 0.24);
    pts.push(Math.cos(a) * q * k * sx, y * k * sy, Math.sin(a) * q * k * sz);
  }
  return new Float32Array(pts);
}


export class Sim {
  /**
   * @param R the Rapier module, already initialised
   * @param opts { level, upgrades, startZ, stones, seed }
   */
  constructor(R, opts) {
    this.R = R;
    this.opts = opts;
    const level = (this.level = prepare(opts.level, Track));
    this.track = opts.track || new Track(level.track, level.hazards);
    this.rand = rng((level.track.seed || 1) * 101 + 7);
    const world = (this.world = new R.World({ x: 0, y: -9.81, z: 0 }));
    world.timestep = DT;
    world.numSolverIterations = 6;
    this.queue = new R.EventQueue(true);
    this.time = 0;
    this.events = [];
    this.state = 'drive'; // drive | fallen | done
    this.info = new Map(); // collider handle -> what it is
    this.buildGround();
    this.stones = [];
    this.slabs = [];
    this.planks = [];
    this.vehicles = [];
    this.goats = [];
    this.falls = [];
    this.loose = [];
    this.buildHazards();
    this.truck = new Truck(R, world, opts.upgrades);
    const start = opts.startZ ?? 4;
    this.startZ = start;
    const { p, q } = roadPose(this.track, 0, start);
    p.y += 0.12;
    this.truck.place(p, q);
    for (const c of Object.values(this.truck.parts)) this.info.set(c.handle, { kind: 'truck', part: c.tag });
    for (const b of this.truck.bed) this.info.set(b.c.handle, { kind: 'truck', part: 'bed' });
    this.total = level.stones ?? 34;
    this.addStones(opts.stones ?? this.total);
    this.progress = start;
    this.passed = [];
    this.env = {
      mu: (z, q) => this.grip(z, q),
      drag: (z) => this.track.zoneSum('mud', z, 4) * 0.16 + this.track.zoneSum('stream', z, 2) * 0.05,
      rayFilter: (c) => !this.info.get(c.handle)?.ghost,
    };
    // let the load settle before anyone is watching
    const still = { throttle: 0, brake: 1, steer: 0, hand: true };
    this.quiet = true;
    for (let i = 0; i < 100; i++) this.step(still);
    this.truck.damage = 0;
    this.truck.gear = 1;
    this.quiet = false;
    this.time = 0;
    this.events.length = 0;
    this.countStones();
  }

  dispose() {
    this.queue.free();
    this.world.free();
  }

  emit(type, data = {}) { if (!this.quiet) this.events.push({ type, ...data }); }

  grip(z, wheel) {
    if (wheel.other && this.info.get(wheel.other.handle)?.kind === 'plank') return 0.72;
    const wet = this.track.wet(z), rain = this.level.rain ? 0.14 : 0, ice = this.track.zoneSum('ice', z, 4);
    return 0.86 - rain - wet * 0.3 - ice * 0.42;
  }

  buildGround() {
    const { R, world, track } = this;
    const { road, drop, wall } = track.build();
    this.ground = world.createRigidBody(R.RigidBodyDesc.fixed());
    for (const [name, s] of Object.entries({ road, drop, wall })) {
      const d = R.ColliderDesc.trimesh(s.pos, s.idx, R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(name === 'road' ? 0.8 : 0.7).setRestitution(0.08);
      const c = world.createCollider(d, this.ground);
      this.info.set(c.handle, { kind: 'ground', part: name });
    }
    // a log across the edge of the dump yard stops the back wheels
    const zc = track.length - YARD / 2 + 4;
    this.chute = { z0: zc - 13, z1: zc + 9, u: -(track.halfDrop(zc) - 1.05) };
    this.logs = [];
    for (let z = this.chute.z0; z < this.chute.z1; z += 4.4) {
      const { p, q } = roadPose(track, this.chute.u, z + 2.2);
      p.y += 0.16;
      const c = world.createCollider(R.ColliderDesc.cuboid(0.17, 0.17, 2.1).setTranslation(p.x, p.y, p.z).setRotation(q).setFriction(0.9), this.ground);
      this.info.set(c.handle, { kind: 'log' });
      this.logs.push({ p, q });
    }
  }

  fixedBox(h, p, q, friction = 0.7) {
    const body = this.world.createRigidBody(this.R.RigidBodyDesc.fixed().setTranslation(p.x, p.y, p.z).setRotation(q));
    const c = this.world.createCollider(this.R.ColliderDesc.cuboid(h[0], h[1], h[2]).setFriction(friction), body);
    return { body, c, h, p: p.clone(), q: q.clone() };
  }

  buildHazards() {
    const { track, level, R, world } = this;
    const start = this.opts.startZ ?? 0;
    for (const z of level.track.zones || []) {
      if (z.type === 'slabs') {
        const n = Math.max(1, Math.round((z.len - 0.4) / 1.75)), step = (z.len - 0.4) / n;
        for (let i = 0; i < n; i++) {
          const zc = z.z + 0.2 + step * (i + 0.5);
          const hd = track.halfDrop(zc);
          const { p, q } = roadPose(track, -(hd - 0.72), zc);
          p.y = track.hAt(-(hd - 0.72), zc) - track.bank(zc) * (hd - 0.72) + 0.02;
          p.y -= 0.24;
          // on a diagonal stretch a metre of z is more than a metre of road, so the slab is cut to the real length
          const s = this.fixedBox([0.8, 0.24, (step / 2) * Math.hypot(1, track.slope(zc)) - 0.03], p, q, 0.8);
          Object.assign(s, { kind: 'slab', stress: 0, state: 0, z: zc });
          this.info.set(s.c.handle, s);
          this.slabs.push(s);
        }
      } else if (z.type === 'bridge') this.buildBridge(z);
    }
    for (const h of level.hazards || []) {
      if (h.type === 'parked') {
        const dim = VEHICLES[h.kind];
        const u = h.at === 'drop' ? -(track.halfDrop(h.z) - dim[0] - 0.25) : track.halfWall(h.z) - dim[0] - 0.25;
        const { p, q } = roadPose(track, u, h.z, h.back ?? true);
        if (h.turn) q.multiply(_q.setFromAxisAngle(UP, h.turn));
        const c = p.clone().addScaledVector(v().set(0, 1, 0).applyQuaternion(q), dim[1] + 0.12);
        const b = this.fixedBox(dim, c, q, 0.4);
        Object.assign(b, { kind: 'vehicle', model: h.kind, paint: h.paint || 0, ground: p, parked: true });
        this.info.set(b.c.handle, b);
        this.vehicles.push(b);
      } else if (h.type === 'oncoming') {
        const dim = VEHICLES[h.kind];
        const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0));
        const c = world.createCollider(R.ColliderDesc.cuboid(...dim).setFriction(0.4), body);
        const o = { kind: 'vehicle', model: h.kind, paint: h.paint || 1, body, c, h: dim, z: h.from, bay: h.bay, trigger: h.trigger ?? h.bay - 72, speed: 0, live: false, parked: false, wait: 0, ground: v(), q: new Quaternion() };
        if (start > h.bay - 6) o.z = h.bay;
        this.info.set(c.handle, o);
        this.vehicles.push(o);
        this.moveOncoming(o, 0);
      } else if (h.type === 'goats') {
        for (let i = 0; i < (h.count || 4); i++) {
          const z = h.z + (i - 1.5) * 1.5 + this.rand(), u = (i % 2 ? 1 : -1) * (0.3 + this.rand() * 1.1);
          const { p } = roadPose(track, u, z);
          const body = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.x, p.y + 0.45, p.z));
          const c = world.createCollider(R.ColliderDesc.ball(0.4), body);
          const g = { kind: 'goat', body, c, u, z, p, state: 'graze', t: this.rand() * 5, dir: this.rand() * 6.28, delay: this.rand() * 0.7, group: h };
          this.info.set(c.handle, g);
          this.goats.push(g);
        }
      } else if (h.type === 'rockfall') this.falls.push({ ...h, done: start > h.z - 10 });
    }
  }

  buildBridge(zone) {
    const { track, R } = this;
    const a = track.roadPoint(0, zone.z - 0.5, v()), b = track.roadPoint(0, zone.z + zone.len + 0.5, v());
    const A = v().copy(a), B = v().copy(b);
    A.y += 0.06; B.y += 0.06;
    const dir = v().subVectors(B, A), len = dir.length();
    dir.normalize();
    const side = v().crossVectors(UP, dir).normalize(), up = v().crossVectors(dir, side);
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, up, dir));
    const beams = [];
    for (const s of [-1, 1]) {
      const p = v().lerpVectors(A, B, 0.5).addScaledVector(side, s * 0.98).addScaledVector(up, -0.3);
      const bm = this.fixedBox([0.44, 0.17, len / 2 + 0.6], p, q, 0.8);
      this.info.set(bm.c.handle, { kind: 'plank', beam: true });
      beams.push(bm);
    }
    const n = Math.round(len / 0.5);
    for (let i = 0; i < n; i++) {
      const p = v().lerpVectors(A, B, (i + 0.5) / n).addScaledVector(up, -0.065 + (this.rand() - 0.5) * 0.03);
      const pq = q.clone().multiply(_q.setFromAxisAngle(UP, (this.rand() - 0.5) * 0.07));
      const pl = this.fixedBox([1.72 + this.rand() * 0.12, 0.06, (len / n) * 0.44], p, pq, 0.8);
      Object.assign(pl, { kind: 'plank', weak: this.rand() < (zone.weak ?? 0.25), stress: 0, state: 0, z: p.z });
      this.info.set(pl.c.handle, pl);
      this.planks.push(pl);
    }
    this.beams = [...(this.beams || []), ...beams];
  }

  addStones(count) {
    const { R, world, truck } = this;
    const r2 = rng(99);
    for (let i = 0; i < count; i++) {
      const r = 0.33 + r2() * 0.12;
      const layer = Math.floor(i / 12), row = Math.floor((i % 12) / 3), col = (i % 12) % 3;
      truck.toWorld((col - 1) * 0.72 + (layer % 2) * 0.08, 1.35 + r + layer * 0.74, 0.7 - row * 1.22 - (layer % 2) * 0.12, _a);
      const shape = i % STONE_SHAPES, pts = stonePoints(r, shape), m = 2300 * 0.52 * 4.19 * r * r * r;
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_a.x, _a.y, _a.z).setAngularDamping(0.5).setLinearDamping(0.02));
      const c = world.createCollider((R.ColliderDesc.convexHull(pts) || R.ColliderDesc.ball(r)).setMass(m).setFriction(0.62).setRestitution(0.05), body);
      const s = { kind: 'stone', body, c, r, shape, inBed: true, gone: false, tipped: false, landed: false, id: i };
      this.info.set(c.handle, s);
      this.stones.push(s);
    }
  }

  countStones() {
    let inBed = 0, chute = 0, yard = 0, lost = 0;
    const { track, truck } = this;
    for (const s of this.stones) {
      if (s.landed) { chute++; continue; }
      if (s.gone) { lost++; continue; }
      const t = s.body.translation();
      _b.set(t.x, t.y, t.z);
      const was = s.inBed;
      s.inBed = truck.inBed(_b);
      if (s.inBed) { inBed++; continue; }
      const u = track.uAt(t.x, t.z), inChute = t.z > this.chute.z0 - 1.5 && t.z < this.chute.z1 + 1.5;
      if (inChute && u < this.chute.u - 0.1) {
        s.landed = true;
        chute++;
        this.emit('chute', { n: chute, x: t.x, y: t.y, z: t.z });
      } else if (t.z > track.yard0 - 2) yard++;
      else {
        lost++;
        if (was) this.emit('spill', { x: t.x, y: t.y, z: t.z });
      }
      if (t.y < track.hy(t.z) - 70) this.retire(s);
    }
    this.load = { inBed, chute, yard, lost: lost + (this.total - this.stones.length) };
  }

  retire(s) {
    s.gone = true;
    this.info.delete(s.c.handle);
    this.world.removeRigidBody(s.body);
    s.body = null;
  }

  honk() { this.horn = 0.5; }

  moveOncoming(o, dt) {
    const { track, truck } = this;
    if (!o.live && truck && truck.pos.z > o.trigger) { o.live = true; this.emit('oncoming', { v: o }); }
    if (o.live && !o.parked) {
      const gap = o.z - o.h[2] - (truck.pos.z + 3.95), left = o.z - o.bay;
      let want = Math.min(8.5, Math.sqrt(Math.max(0, left) * 3) + 0.2);
      // it can slip by into its bay as long as you are out by the edge
      const mine = track.uAt(truck.pos.x, truck.pos.z), his = track.uAt(o.ground.x, o.ground.z);
      const clear = Math.min(his, track.halfWall(o.bay) - o.h[0] - 0.3) - o.h[0] - (mine + 1.25);
      if (gap < 6 && gap > -14 && !(clear > 0.2 && o.z < o.bay + 12)) want = 0;
      o.speed += clamp(want - o.speed, -7 * dt, 2.6 * dt);
      o.z -= o.speed * dt;
      if (left < 0.1) { o.parked = true; o.speed = 0; this.emit('waved', { v: o }); }
      if (want === 0 && o.speed < 0.2) { o.wait += dt; if (o.wait > 3) { o.wait = 0; this.emit('honk', { v: o }); } }
    }
    const near = 1 - smooth(o.bay + 5, o.bay + 15, o.z);
    const u = near * (track.halfWall(o.bay) - o.h[0] - 0.3);
    const { p, q } = roadPose(track, u, o.z, true);
    o.ground.copy(p);
    o.q.copy(q);
    _a.set(0, o.h[1] + 0.15, 0).applyQuaternion(q).add(p);
    o.body.setNextKinematicTranslation(_a);
    o.body.setNextKinematicRotation(q);
  }

  stepGoats(dt) {
    const { track, truck } = this;
    for (const g of this.goats) {
      g.t += dt;
      const d = Math.hypot(g.p.x - truck.pos.x, g.p.z - truck.pos.z);
      if (g.state === 'graze') {
        if ((this.horn > 0 && d < 32) || (d < 7.5 && Math.abs(truck.speed) > 2.5)) {
          g.state = 'alert';
          g.wait = g.delay;
          if (d < 7.5) this.emit('startled', { g });
        } else if (d < 11 && Math.abs(truck.speed) < 0.6) { g.bored = (g.bored || 0) + dt; if (g.bored > 5 + g.delay * 3) { g.state = 'alert'; g.wait = g.delay; } }
      } else if (g.state === 'alert') {
        g.wait -= dt;
        if (g.wait <= 0 || d < 5) { g.state = 'run'; g.c.setSensor(true); this.info.get(g.c.handle).ghost = true; this.emit('bleat', { g }); }
      } else if (g.state === 'run') { // up onto the mountain verge, then away along it
        const w = track.halfWall(g.z);
        g.u += clamp(w + 0.55 - g.u, -1, 1) * 4.6 * dt;
        g.z += (g.u > w - 0.3 ? 1.2 : 3.4) * dt;
        g.climb = clamp((g.climb || 0) + (g.u > w - 0.2 ? dt * 0.9 : 0), 0, 0.9);
        track.roadPoint(g.u, g.z, g.p);
        g.p.y += g.climb * 1.1;
        g.dir = Math.atan2(track.side * (g.climb > 0.6 ? 0.2 : 1), 0.6);
        if (g.climb >= 0.9) g.state = 'safe';
      }
    }
  }

  stepFalls() {
    const { track, truck, R, world } = this;
    for (const f of this.falls) {
      if (f.done || truck.pos.z < f.z - (f.lead ?? 20)) continue;
      f.t = (f.t || 0) + DT;
      if (!f.warned) { f.warned = true; f.left = f.count || 6; f.next = 0.9; this.emit('rockfall', { z: f.z }); }
      f.next -= DT;
      if (f.next > 0 || f.left <= 0) { if (f.left <= 0) f.done = true; continue; }
      f.left--;
      f.next = 0.16 + this.rand() * 0.5;
      const z = f.z + (this.rand() - 0.5) * (f.spread || 12);
      track.wallPoint(9, z, _a);
      const r = 0.32 + this.rand() * 0.3;
      const shape = Math.floor(this.rand() * STONE_SHAPES), pts = stonePoints(r, shape);
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_a.x - track.side * 2.2, _a.y + 2, z)
        .setLinvel(-track.side * (2.5 + this.rand() * 3), -3, this.rand() - 0.5).setAngvel({ x: this.rand() * 4, y: 0, z: track.side * 5 }).setCcdEnabled(true));
      const c = world.createCollider((R.ColliderDesc.convexHull(pts) || R.ColliderDesc.ball(r)).setMass(Math.min(420, 3600 * r * r * r)).setFriction(0.5).setRestitution(0.2), body);
      const s = { kind: 'boulder', body, c, r, shape };
      this.info.set(c.handle, s);
      this.loose.push(s);
      this.emit('boulder', { s });
    }
  }

  /** Weak ground: slabs and planks remember how long a heavy wheel has sat on them. */
  stepWeak() {
    for (const q of this.truck.wheels) {
      if (!q.contact || !q.other) continue;
      const s = this.info.get(q.other.handle);
      if (!s || s.state === undefined || s.state > 1 || (s.kind === 'plank' && !s.weak)) continue;
      s.stress += (q.load / 26000) * DT;
      const limit = s.kind === 'slab' ? this.level.slabTime ?? 1.15 : 0.12;
      if (s.state === 0 && s.stress > limit * 0.25) { s.state = 1; this.emit('crack', { s }); }
      if (s.stress > limit) s.dropAt = s.dropAt ?? this.time + (s.kind === 'plank' ? 0.25 : 0);
    }
    for (const s of [...this.slabs, ...this.planks]) {
      if (s.state < 2 && s.dropAt !== undefined && this.time >= s.dropAt) {
        s.state = 2;
        s.c.setMass(s.kind === 'slab' ? 1700 : 45);
        // it falls away from under the wheel; if it could still push back it would seesaw and fling the truck
        s.ghost = true;
        s.c.setCollisionGroups(0x0002fffe);
        s.body.setBodyType(this.R.RigidBodyType.Dynamic, true);
        s.body.setAngvel({ x: (this.rand() - 0.5) * 0.6, y: 0, z: this.track.side * 0.5 }, true);
        this.emit('break', { s });
      }
    }
  }

  /** A boulder wedged under the truck cracks up rather than leaving you beached on it. */
  stepWedged() {
    for (const s of this.loose) {
      if (s.kind !== 'boulder' || !s.body) continue;
      const t = s.body.translation();
      if (t.y < this.track.hy(t.z) - 60) { this.info.delete(s.c.handle); this.world.removeRigidBody(s.body); s.body = null; continue; }
      this.truck.toLocal(_a.set(t.x, t.y, t.z), _b);
      const under = Math.abs(_b.x) < 1.35 && Math.abs(_b.z) < 4.3 && _b.y < 1;
      s.wedged = under ? (s.wedged || 0) + DT : 0;
      if (s.wedged > 0.9) {
        this.emit('crumble', { x: t.x, y: t.y, z: t.z, r: s.r });
        this.info.delete(s.c.handle);
        this.world.removeRigidBody(s.body);
        s.body = null;
      }
    }
  }

  /** Knocks a wheel, mirror or bumper loose and lets it tumble on its own. */
  detach(name, local, half, spin = 4) {
    if (!this.torn) this.torn = new Set();
    if (this.torn.has(name)) return;
    this.torn.add(name);
    const { R, world, truck } = this;
    truck.toWorld(local.x, local.y, local.z, _a);
    const l = truck.body.velocityAtPoint(_a);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_a.x, _a.y, _a.z).setRotation(truck.quat)
      .setLinvel(l.x + (this.rand() - 0.5) * 3, l.y + this.rand() * 3, l.z + (this.rand() - 0.5) * 3).setAngvel({ x: (this.rand() - 0.5) * spin, y: (this.rand() - 0.5) * spin, z: (this.rand() - 0.5) * spin }));
    const isWheel = name.startsWith('Wheel');
    const desc = isWheel ? R.ColliderDesc.cylinder(half.x, DIM.R).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : R.ColliderDesc.cuboid(half.x, half.y, half.z);
    const c = world.createCollider(desc.setMass(isWheel ? 260 : 40).setFriction(0.6).setRestitution(0.35), body);
    const s = { kind: 'part', name, body, c, at: { x: local.x, y: local.y, z: local.z } };
    this.info.set(c.handle, { ...s, ghost: true });
    this.loose.push(s);
    this.emit('part', { s });
  }

  hits() {
    const { truck, world } = this;
    this.queue.drainContactForceEvents((e) => {
      const a = this.info.get(e.collider1()), b = this.info.get(e.collider2());
      const mine = a?.kind === 'truck' ? a : b?.kind === 'truck' ? b : null, other = mine === a ? b : a;
      if (!mine || !other || other.kind === 'stone' || other.kind === 'part' || other.kind === 'truck') return;
      const dv = (e.totalForceMagnitude() * DT) / 14000;
      if (dv < 0.35) return;
      let hitAt = null;
      world.contactPair(world.getCollider(e.collider1()), world.getCollider(e.collider2()), (m) => {
        if (!hitAt && m.numSolverContacts() > 0) { const p = m.solverContactPoint(0); if (p) hitAt = v().set(p.x, p.y, p.z); }
      });
      const d = e.maxForceDirection();
      const dir = v().set(d.x, d.y, d.z);
      if (!hitAt) hitAt = truck.toWorld(0, 1.4, 0, v());
      const local = truck.toLocal(hitAt, v());
      if (dir.dot(_c.copy(truck.toWorld(0, 1.4, 0, _b)).sub(hitAt)) < 0) dir.negate();
      truck.damage = Math.min(100, truck.damage + (dv - 0.35) * 7);
      this.emit('hit', { dv, part: mine.part, other: other.kind, p: hitAt, local, dir });
      if (this.quiet) return;
      if (dv > 1.3) {
        if (local.z > 3.2) this.detach('Bumper', { x: 0, y: 0.7, z: 3.95 }, { x: 1.2, y: 0.18, z: 0.12 });
        if (local.z > 1.5 && local.x > 0.7) this.detach('Mirror_L', { x: 1.5, y: 2.1, z: 3.7 }, { x: 0.12, y: 0.25, z: 0.06 }, 14);
        if (local.z > 1.5 && local.x < -0.7) this.detach('Mirror_R', { x: -1.5, y: 2.1, z: 3.7 }, { x: 0.12, y: 0.25, z: 0.06 }, 14);
      }
      if (dv > 2.6 && this.state === 'fallen') {
        let best = null, bd = 2.2;
        for (const q of truck.wheels) { const dd = Math.hypot(q.x - local.x, 0.52 - local.y, q.z - local.z); if (q.on && dd < bd) { bd = dd; best = q; } }
        if (best) { best.on = false; this.detach('Wheel_' + best.name, { x: best.x, y: best.yc, z: best.z }, { x: best.w + 0.03 }); }
        else if (local.x > 0) this.detach('Door_L', { x: 1.24, y: 1.8, z: 2.9 }, { x: 0.05, y: 0.6, z: 0.45 });
        else this.detach('Door_R', { x: -1.24, y: 1.8, z: 2.9 }, { x: 0.05, y: 0.6, z: 0.45 });
      }
    });
  }

  step(input) {
    const { truck, track, world } = this;
    this.time += DT;
    this.horn = Math.max(0, (this.horn || 0) - DT);
    if (input.horn) this.honk();
    truck.setTilt(this.state === 'drive' ? input.tip || 0 : 0, DT);
    const slick = truck.tilt > 0.3;
    if (slick !== this.slick) { // wet clay lining: stones let go of the bed once it is steep
      this.slick = slick;
      for (const s of this.stones) if (s.body) s.c.setFriction(slick ? 0.12 : 0.62);
    }
    const dead = this.state === 'fallen';
    truck.dead = dead;
    this.atLog = false;
    if (this.atYard && truck.speed < 0.3) {
      for (const w of [4, 5]) {
        truck.toWorld(truck.wheels[w].x, 0, truck.wheels[w].z, _a);
        const vel = truck.body.velocityAtPoint(_a);
        if (track.uAt(_a.x, _a.z) < this.chute.u + 0.74 && -track.side * vel.x > -0.05) this.atLog = true;
      }
    }
    truck.step(dead ? { throttle: 0, brake: 0, steer: 0 } : this.atLog ? { ...input, stop: true } : input, DT, this.env);
    for (const o of this.vehicles) if (o.trigger !== undefined) this.moveOncoming(o, DT);
    if (this.goats.length) this.stepGoats(DT);
    if (this.falls.length && !this.quiet) this.stepFalls();
    this.stepWeak();
    if (this.loose.length) this.stepWedged();
    world.step(this.queue);
    this.hits();
    truck.sync();
    if (Math.round(this.time / DT) % 5 === 0) this.countStones();
    if (!this.quiet) this.judge();
  }

  judge() {
    const { truck, track } = this;
    const z = clamp(truck.pos.z, 0, track.length), u = track.uAt(truck.pos.x, z);
    this.u = u;
    if (this.state === 'drive') {
      if (z > this.progress && truck.grounded > 2) this.progress = z;
      for (const m of this.level.milestones || []) if (truck.pos.z > m && truck.grounded > 3 && !this.passed.includes(m)) {
        this.passed.push(m);
        if (m > this.startZ + 1) this.emit('milestone', { z: m, stones: this.load.inBed });
      }
      _a.set(0, 1, 0).applyQuaternion(truck.quat);
      const below = track.hy(z) - truck.pos.y;
      this.over = _a.y < 0.25 ? (this.over || 0) + DT : 0;
      if (below > 5 || this.over > 1.6) {
        this.state = 'fallen';
        this.fellAt = this.time;
        truck.body.setSoftCcdPrediction(0.6);
        this.emit('fallen', { over: this.over > 1.6 && below < 5 });
      }
      const inYard = truck.pos.z > track.yard0 + 2;
      if (inYard && !this.atYard) { this.atYard = true; this.emit('yard'); }
      const { inBed, chute, yard } = this.load, nothing = inBed + chute + yard === 0; // turning up with an empty truck ends the trip too
      if (inYard && (nothing || (truck.tilt > 0.3 && inBed <= 1 && chute + yard > 0))) {
        this.empty = (this.empty || 0) + DT;
        if (this.empty > 1.6) this.finish();
      } else this.empty = 0;
    }
  }

  finish() {
    if (this.state !== 'drive') return;
    this.countStones();
    this.state = 'done';
    const { chute, yard } = this.load;
    this.emit('done', { delivered: chute + yard * 0.5, chute, yard, total: this.total, damage: this.truck.damage, time: this.time });
  }
}
