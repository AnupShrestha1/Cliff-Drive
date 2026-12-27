import { Vector3, Quaternion, Matrix4 } from 'three';
import { Track, YARD, VEHICLES } from './track.js';
import { Truck, Trailer } from './truck.js';
import { truckById } from './trucks.js';
import { EndlessTrack, LEG, PIECE } from './endless.js';
import { rng, clamp, smooth } from './noise.js';
import { prepare } from '../levels.js';
import { cargoById, fullLoad, stack } from './cargo.js';

export const DT = 1 / 60;
const RESTS = new Map(); // how each load came to rest in its bed, so that a retry need not settle it all over again
const BALLAST = 155; // kg for each boulder a full load would have had; a boulder is about 190
const HEAP_GRIP = 0.4, HOP = 1.9;
const PUSH = 3, WADE = 0.05; // a ford: how hard the current shoves towards the drop, and how hard the water holds back (more with speed), for each kilo of truck
// an endless road, metres: ground to stand on behind and ahead of the truck, hazards either way, how far on the line is laid, and what must be there whatever it costs
const BEHIND = 75, AHEAD = 100, HAZARDS = 200, LAID = 800, MUST = 50;
const v = () => new Vector3();
const SHEETS = ['road', 'drop', 'wall'];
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
   * @param opts { level, cargo, truck, trailer, upgrades, startZ, stones, total, seed }   stones: how many pieces of cargo are on board now; total: how many the trip began with
   */
  constructor(R, opts) {
    this.R = R;
    this.opts = opts;
    const level = (this.level = prepare(opts.level, Track));
    this.track = opts.track || (level.endless ? new EndlessTrack(level) : new Track(level.track, level.hazards));
    this.rand = rng((level.track.seed || 1) * 101 + 7);
    const world = (this.world = new R.World({ x: 0, y: -9.81, z: 0 }));
    world.timestep = DT;
    world.numSolverIterations = 6;
    this.queue = new R.EventQueue(true);
    this.time = 0;
    this.events = [];
    this.state = 'drive'; // drive | fallen | done
    this.info = new Map(); // collider handle -> what it is
    this.progress = opts.startZ ?? 4;
    this.buildGround();
    this.cargo = cargoById(opts.cargo);
    this.stones = []; // the cargo, whatever it is
    this.spilt = []; // pieces of silly cargo on their way down
    this.slabs = [];
    this.planks = [];
    this.beams = [];
    this.vehicles = [];
    this.goats = [];
    this.falls = [];
    this.loose = [];
    this.buildHazards();
    const spec = truckById(opts.truck), tow = opts.trailer && spec.trailer;
    this.truck = new Truck(R, world, opts.upgrades, tow ? spec.tractor : spec);
    const start = opts.startZ ?? 4;
    this.startZ = start;
    const { p, q } = roadPose(this.track, 0, start);
    p.y += 0.12;
    this.truck.place(p, q);
    for (const c of Object.values(this.truck.parts)) this.info.set(c.handle, { kind: 'truck', part: c.tag });
    for (const b of this.truck.bed) this.info.set(b.c.handle, { kind: 'truck', part: 'bed' });
    this.trailer = null;
    if (tow) {
      const t = (this.trailer = new Trailer(R, world, opts.upgrades, tow, this.truck, -this.track.side));
      t.hitch(this.track, roadPose);
      for (const c of [...Object.values(t.parts), ...t.bed.map((b) => b.c)]) this.info.set(c.handle, { kind: 'truck', part: c.tag, trailer: true });
    }
    this.carrier = this.trailer || this.truck; // whichever one has the boulders
    this.wheels = this.trailer ? [...this.truck.wheels, ...this.trailer.wheels] : this.truck.wheels;
    this.room = (tow || spec).load ?? 1;
    this.total = fullLoad(level, this.cargo.id, this.room);
    const aboard = opts.stones ?? this.total, key = [level.id, (tow || spec).model, this.cargo.id, opts.upgrades?.sides ?? 0].join(), rest = aboard <= this.total && RESTS.get(key), n = rest ? this.total : aboard;
    if (this.cargo.id === 'stones') this.addStones(n); else this.addCargo(n);
    if (rest) this.restore(rest, aboard);
    this.progress = start;
    this.passed = [];
    this.env = {
      mu: (z, q) => this.grip(z, q),
      drag: (z) => this.track.zoneSum('mud', z, 4) * 0.16 + this.track.water(z, 2) * 0.05 + this.track.zoneSum('loose', z, 4) * 0.05,
      rayFilter: (c) => {
        const i = this.info.get(c.handle);
        if (i?.kind === 'stone' && (this.cargo.id !== 'stones' || (this.atYard && !i.inBed))) { i.pressed = true; return false; } // a sofa under the tyres is flattened; climbing it, or a boulder dropped in the yard, would flip the truck
        return !i?.ghost && i?.kind !== 'truck';
      },
    };
    // let the load settle before anyone is watching
    const still = { throttle: 0, brake: 0, steer: 0, hand: true, stop: true }; // not the brake pedal: held down at rest, it means reverse
    this.quiet = true;
    const brief = opts.quick || rest;
    for (let i = 0; i < (rest ? 40 : 75); i++) { this.step(still); if (i === 24 || i === 49) this.reload(); } // any that rolled off the heap go back on top
    for (let k = 0; k < (brief ? 0 : 7); k++) { this.reload(); for (let i = 0; i < 40; i++) this.step(still); if (!this.stones.some((s) => this.perched(s))) break; }
    // then once more with the grip the load will have on the move, so that nothing slides off just because the truck pulled away
    this.sift = true;
    for (let k = 0; k < (rest ? 1 : opts.quick ? 0 : 6); k++) { for (let i = 0; i < 40; i++) this.step(still); if (!this.reload()) break; }
    this.sift = false;
    let late = 0;
    for (const s of this.stones) { const t = s.body.translation(); s.inBed = this.carrier.inBed(_b.set(t.x, t.y, t.z)); if (!s.inBed) { this.putBack(s, late++); s.inBed = true; } } // a full load, every time
    if (!brief && aboard === this.total) this.remember(key);
    this.total = opts.total ?? this.stones.length;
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
    const ford = this.track.zoneSum('ford', z, 2), loose = this.track.zoneSum('loose', z, 4); // hurry through deep water and the tyres float
    return Math.max(0.12, 0.86 - rain - wet * 0.3 - ice * 0.42 - (ford && ford * (0.03 + 0.035 * Math.abs(this.truck?.speed || 0))) - loose * 0.22);
  }

  buildGround() {
    const { R, world, track } = this;
    this.ground = world.createRigidBody(R.RigidBodyDesc.fixed());
    this.logs = [];
    if (this.level.endless) { this.pieces = new Map(); this.legs = new Map(); this.chute = { z0: Infinity, z1: Infinity, u: -Infinity }; return; } // laid by roll(); there is no yard
    for (const [name, s] of Object.entries(track.build())) this.addGround(name, s);
    // a log across the edge of the dump yard stops the back wheels
    const zc = track.length - YARD / 2 + 4;
    this.chute = { z0: zc - 13, z1: zc + 9, u: -(track.halfDrop(zc) - 1.05) };
    for (let z = this.chute.z0; z < this.chute.z1; z += 4.4) {
      const { p, q } = roadPose(track, this.chute.u, z + 2.2);
      p.y += 0.16;
      const c = world.createCollider(R.ColliderDesc.cuboid(0.17, 0.17, 2.1).setTranslation(p.x, p.y, p.z).setRotation(q).setFriction(0.9), this.ground);
      this.info.set(c.handle, { kind: 'log' });
      this.logs.push({ p, q });
    }
  }

  addGround(name, s) {
    const { R, world } = this, d = R.ColliderDesc.trimesh(s.pos, s.idx, R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(name === 'road' ? 0.8 : 0.7).setRestitution(0.08);
    const c = world.createCollider(d, this.ground);
    this.info.set(c.handle, { kind: 'ground', part: name });
    return c;
  }

  // ---------------------------------------------------------------- an endless road: only what is near the truck exists
  /** Is there ground to stand on all the way from z0 to z1? */
  groundReady(z0, z1) {
    for (let s = Math.floor(z0 / PIECE); s <= Math.floor(z1 / PIECE); s++) { const p = this.pieces.get(s); if (!p?.road || !p.drop || !p.wall) return false; }
    return true;
  }
  /**
   * Does up to `jobs` small pieces of work on the ground and hazards ahead, and clears away what has been left behind. The window goes where the
   * truck goes, so the road is there on the way back too. If the truck ever gets close to the end of what is built, the rest is built on the spot.
   */
  roll(jobs = 1, z = this.truck.pos.z) {
    const at = Math.floor(z / PIECE);
    if (at !== this.rolled) { this.rolled = at; this.todo = this.chores(at); }
    for (; jobs > 0 && this.todo.length; jobs--) this.todo.shift()();
    if (!this.groundReady(z - MUST, z + MUST)) for (let s = Math.floor((z - MUST) / PIECE); s <= Math.floor((z + MUST) / PIECE); s++) for (const name of SHEETS) this.addPiece(name, s);
    for (let n = Math.max(0, Math.floor((z - MUST) / LEG)); n <= Math.floor((z + MUST) / LEG); n++) this.addLeg(n);
  }
  chores(at) {
    const { track } = this, z0 = at * PIECE, z1 = z0 + PIECE, todo = [], near = (a) => Math.abs(a - z0);
    for (let z = track.solvedTo; z < z1 + LAID; z += LEG) todo.push(() => track.extend(track.solvedTo + 1));
    const legs = [], want = [];
    for (let n = Math.max(0, Math.floor((z0 - HAZARDS) / LEG)); n <= Math.floor((z1 + HAZARDS) / LEG); n++) if (!this.legs.has(n)) legs.push(n);
    for (const n of legs.sort((a, b) => near(a * LEG) - near(b * LEG))) todo.push(() => this.addLeg(n));
    for (let s = Math.floor((z0 - BEHIND) / PIECE); s * PIECE < z1 + AHEAD; s++) want.push(s);
    for (const s of want.sort((a, b) => near(a * PIECE) - near(b * PIECE))) for (const name of SHEETS) if (!this.pieces.get(s)?.[name]) {
      if (!track.has(name, s)) todo.push(() => { track.extend((s + 1) * PIECE + 5); track.section(name, s); });
      todo.push(() => this.addPiece(name, s));
    }
    // a little slack before anything goes, or rocking to and fro would build and clear the same piece again and again
    for (const s of this.pieces.keys()) if ((s + 2) * PIECE < z0 - BEHIND || (s - 1) * PIECE > z1 + AHEAD) todo.push(() => this.dropPiece(s));
    for (const n of this.legs.keys()) if ((n + 1) * LEG < z0 - HAZARDS - PIECE || n * LEG > z1 + HAZARDS + PIECE) todo.push(() => this.dropLeg(n));
    todo.push(() => { track.forget(z0 - BEHIND - PIECE * 2, z1 + 300); this.sweep(z0 - BEHIND); });
    return todo;
  }
  addPiece(name, s) {
    if (!this.pieces.has(s)) this.pieces.set(s, {});
    const p = this.pieces.get(s);
    if (p[name]) return;
    this.track.extend((s + 1) * PIECE + 5);
    p[name] = this.addGround(name, this.track.section(name, s).inner);
  }
  dropPiece(s) {
    for (const c of Object.values(this.pieces.get(s) || {})) { this.info.delete(c.handle); this.world.removeCollider(c, false); }
    this.pieces.delete(s);
  }
  addLeg(n) {
    if (this.legs.has(n)) return;
    this.track.extend((n + 1) * LEG);
    const leg = this.track.legs.get(n), things = [];
    for (const z of leg.zones) things.push(...this.addZone(z));
    for (const h of leg.hazards) if (h.type === 'parked' || (h.z ?? h.bay) > this.progress) things.push(...this.addHazard(h, 0)); // goats, falling rocks and traffic happen once
    this.legs.set(n, { leg, things });
  }
  dropLeg(n) {
    if (!this.legs.has(n)) return;
    this.removeThings(this.legs.get(n).things);
    this.legs.delete(n);
  }
  removeThings(list) {
    const gone = new Set(list);
    for (const s of list) { if (s.c) this.info.delete(s.c.handle); if (s.body) this.world.removeRigidBody(s.body); s.body = null; }
    for (const k of ['slabs', 'planks', 'beams', 'vehicles', 'goats', 'falls']) if (this[k].some((s) => gone.has(s))) this[k] = this[k].filter((s) => !gone.has(s));
  }
  /** Boulders, bumpers and runaway goats that far back are nobody's business any more. */
  sweep(z) {
    for (const s of [...this.loose, ...this.stones]) if (s.body && !s.inBed && s.body.translation().z < z) this.retire(s);
    this.loose = this.loose.filter((s) => s.body);
    this.goats = this.goats.filter((g) => !g.quit || g.p.z > z);
  }

  fixedBox(h, p, q, friction = 0.7) {
    const body = this.world.createRigidBody(this.R.RigidBodyDesc.fixed().setTranslation(p.x, p.y, p.z).setRotation(q));
    const c = this.world.createCollider(this.R.ColliderDesc.cuboid(h[0], h[1], h[2]).setFriction(friction), body);
    return { body, c, h, p: p.clone(), q: q.clone() };
  }

  buildHazards() {
    const { level } = this, start = this.opts.startZ ?? 0;
    if (level.endless) { const jobs = Infinity; this.track.extend(this.progress + LAID); return this.roll(jobs, this.progress); }
    for (const z of level.track.zones || []) this.addZone(z);
    for (const h of level.hazards || []) this.addHazard(h, start);
  }

  /** What has to be made for a zone, if anything. Returns the things. */
  addZone(z) {
    const { track } = this, made = [];
    if (z.type === 'bridge') return this.buildBridge(z);
    if (z.type !== 'slabs') return made;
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
      made.push(s);
    }
    return made;
  }

  /** Someone, or something, on the road. `start` is where the truck sets off: what lies behind it has already happened. Returns the things. */
  addHazard(h, start) {
    const { track, R, world } = this, made = [];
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
      made.push(b);
    } else if (h.type === 'oncoming') {
      const dim = VEHICLES[h.kind];
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0));
      const c = world.createCollider(R.ColliderDesc.cuboid(...dim).setFriction(0.4), body);
      const o = { kind: 'vehicle', model: h.kind, paint: h.paint || 1, body, c, h: dim, z: h.from, bay: h.bay, trigger: h.trigger ?? h.bay - 72, speed: 0, live: false, parked: false, wait: 0, ground: v(), q: new Quaternion() };
      if (start > h.bay - 6) o.z = h.bay;
      this.info.set(c.handle, o);
      this.vehicles.push(o);
      made.push(o);
      this.moveOncoming(o, 0);
    } else if (h.type === 'goats') {
      for (let i = 0; i < (h.count || 4); i++) {
        const z = h.z + (i - 1.5) * 1.5 + this.rand(), off = (i % 2 ? 1 : -1) * (0.3 + this.rand() * 1.1), u = start > h.z ? track.halfWall(z) - 0.4 : off; // already passed: they wait by the rock, or the crane would set the trailer down on them
        const { p } = roadPose(track, u, z);
        const body = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.x, p.y + 0.45, p.z));
        const c = world.createCollider(R.ColliderDesc.ball(0.4), body);
        const g = { kind: 'goat', body, c, u, z, p, state: 'graze', t: this.rand() * 5, dir: this.rand() * 6.28, delay: this.rand() * 0.7, group: h };
        this.info.set(c.handle, g);
        this.goats.push(g);
        made.push(g);
      }
    } else if (h.type === 'rockfall') { const f = { ...h, done: start > h.z - 10 }; this.falls.push(f); made.push(f); }
    return made;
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
    const beams = [], made = [];
    for (const s of [-1, 1]) {
      const p = v().lerpVectors(A, B, 0.5).addScaledVector(side, s * 0.98).addScaledVector(up, -0.3);
      const bm = this.fixedBox([0.44, 0.17, len / 2 + 0.6], p, q, 0.8);
      this.info.set(bm.c.handle, { kind: 'plank', beam: true });
      bm.beam = true;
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
      made.push(pl);
    }
    this.beams.push(...beams);
    return [...beams, ...made];
  }

  addStones(count) {
    const { R, world, carrier: truck } = this;
    const r2 = rng(99), B = truck.spec.bed, rows = Math.max(4, Math.floor((B.z1 - B.z0 - 1.34) / 1.2) + 1), per = rows * 3; // from headboard to tailgate
    const first = +(B.z1 - 0.6).toFixed(3), gap = +((B.z1 - B.z0 - 1.34) / (rows - 1)).toFixed(3);
    for (let i = 0; i < count; i++) {
      const heap = i >= count * 0.6, grip = heap ? HEAP_GRIP : 0.62; // the ones on top are smooth, and slide off if you throw the truck about
      const r = 0.33 + r2() * 0.12;
      const layer = Math.floor(i / per), row = Math.floor((i % per) / 3), col = (i % per) % 3, in_ = layer > 2 ? 0.62 : 1; // the heap narrows towards the top
      truck.toWorld(((col - 1) * 0.72 + (layer % 2) * 0.08) * in_, B.y0 + r + layer * 0.74, first - row * gap - (layer % 2) * 0.12, _a);
      const shape = i % STONE_SHAPES, pts = stonePoints(r, shape), m = 1450 * 0.52 * 4.19 * r * r * r; // light rubble: a full heap weighs what the springs were set up for
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_a.x, _a.y, _a.z).setAngularDamping(0.5).setLinearDamping(0.02));
      const c = world.createCollider((R.ColliderDesc.convexHull(pts) || R.ColliderDesc.ball(r)).setMass(m).setFriction(grip).setRestitution(0.05), body);
      const s = { kind: 'stone', body, c, r, shape, grip, heap, inBed: true, gone: false, tipped: false, landed: false, id: i };
      this.info.set(c.handle, s);
      this.stones.push(s);
    }
  }

  /** Any load that is not boulders: packed in rows, or rolled in for the round ones. */
  addCargo(count) {
    const { R, world, carrier, cargo } = this, B = carrier.spec.bed, r2 = rng(41), flat = Math.round(this.total * 0.6);
    let floor = 0;
    if (cargo.deck) { // straw bales over the whole floor, so that the piano looks out over the sides
      floor = B.y1 - B.y0 - cargo.deck;
      const mid = (B.z0 + B.z1) / 2, half = (B.z1 - B.z0) / 2 - 0.02, h = this.trailer ? { x: carrier.drop * carrier.spec.hinge[0], y: carrier.spec.hinge[1], z: 0 } : { x: 0, y: carrier.spec.hinge[0], z: carrier.spec.hinge[1] };
      const c = world.createCollider(R.ColliderDesc.cuboid(B.x - 0.02, floor / 2, half).setTranslation(0, B.y0 + floor / 2, mid).setDensity(0).setFriction(0.5).setCollisionGroups(0x0001ffff), carrier.body);
      carrier.bed.push({ tag: 'deck', c, at: v().set(-h.x, B.y0 + floor / 2 - h.y, mid - h.z), hy: floor / 2 });
      this.info.set(c.handle, { kind: 'truck', part: 'bed' });
      this.deck = { c, h: [B.x - 0.02, floor / 2, half] };
    }
    // Sofas weigh a quarter of what boulders do, and on springs meant for boulders a light truck tips into every hole.
    // So there is ballast in the bed, touching nothing, that makes up most of the difference.
    const short = BALLAST * fullLoad(this.level, 'stones', this.room) - cargo.mass * count;
    if (short > 0) world.createCollider(R.ColliderDesc.cuboid(B.x, 0.4, (B.z1 - B.z0) / 2).setTranslation(0, B.y0 + 0.4, (B.z0 + B.z1) / 2).setMass(short).setCollisionGroups(0), carrier.body);
    const spots = cargo.ball ? null : stack(cargo, count, B, floor), yaw = new Quaternion();
    for (let i = 0; i < count; i++) {
      const heap = i >= flat, r = cargo.ball ? cargo.size[0] + r2() * (cargo.size[1] - cargo.size[0]) : Math.max(...cargo.size), grip = cargo.grip[heap ? 1 : 0];
      let turn = 0;
      if (cargo.ball) {
        const rows = Math.floor((B.z1 - B.z0 - 0.1) / 0.75), per = rows * 3, layer = Math.floor(i / per), row = Math.floor((i % per) / 3), col = (i % per) % 3;
        carrier.toWorld((col - 1) * 0.7 * (layer > 2 ? 0.55 : 1) + (layer % 2) * 0.06, B.y0 + 0.37 + layer * 0.64, B.z1 - 0.4 - row * 0.75 - (layer % 2) * 0.1, _a);
      } else {
        const s = spots[i];
        carrier.toWorld(s.x, B.y0 + s.y, s.z, _a);
        turn = cargo.id === 'goats' ? (r2() < 0.5 ? Math.PI : 0) + (r2() - 0.5) * 0.3 : cargo.id === 'sofas' ? Math.PI * (i % 2) + (r2() - 0.5) * 0.05 : 0;
      }
      const d = R.RigidBodyDesc.dynamic().setTranslation(_a.x, _a.y, _a.z).setAngularDamping(0.5).setLinearDamping(0.02);
      _q.setFromAxisAngle(UP, turn);
      if (cargo.upright) { _b.set(0, 0, 1).applyQuaternion(carrier.quat); yaw.setFromAxisAngle(UP, Math.atan2(_b.x, _b.z) + turn); d.enabledRotations(false, true, false); } else yaw.copy(carrier.quat).multiply(_q);
      if (cargo.ball) yaw.setFromAxisAngle(_b.set(r2() - 0.5, r2() - 0.5, r2() - 0.5).normalize(), r2() * 6);
      const body = world.createRigidBody(d.setRotation(yaw));
      const [hx, hy, hz] = cargo.size, e = 0.05, shape = cargo.ball ? R.ColliderDesc.ball(r) : R.ColliderDesc.roundCuboid(hx - e, hy - e, hz - e, e);
      const c = world.createCollider(shape.setMass(cargo.mass * (cargo.ball ? (r / 0.33) ** 3 : 1)).setFriction(grip).setRestitution(0.05), body);
      const s = { kind: 'stone', body, c, r, shape: 0, grip, heap: heap || count === 1, inBed: true, gone: false, tipped: false, landed: false, id: i, turn };
      this.info.set(c.handle, s);
      this.stones.push(s);
    }
  }

  /** Every bump makes the heap hop. */
  jiggle() {
    const y = this.carrier.vel.y, kick = y - (this.wasY ?? y);
    this.wasY = y;
    this.hopT = (this.hopT || 0) - DT;
    if (kick < 0.05 || this.hopT > 0 || this.carrier.tilt > 0.02 || Math.abs(this.truck.speed) < 1) return; // standing still, the hops would only feed each other
    this.hopT = 0.35;
    const side = this.rand() - 0.5;
    for (const s of this.stones) {
      if (!s.heap || !s.inBed || !s.body || this.rand() < 0.35) continue;
      const l = s.body.linvel();
      s.body.setLinvel({ x: l.x + side * HOP * 0.8 + (this.rand() - 0.5) * 0.6, y: l.y + Math.min(1, 0.25 + kick * 5) * HOP * this.cargo.hop * (0.6 + this.rand() * 0.6), z: l.z + (this.rand() - 0.5) * 0.5 }, true);
    }
    this.emit('hop', { kick });
  }

  /** Over the side it goes: a hop, a tumble, and from now on it bounces like a rubber ball. */
  toss(s, t) {
    if (this.cargo.id !== 'stones') return this.drop(s, t);
    const l = s.body.linvel();
    s.c.setRestitution(0.62); s.c.setRestitutionCombineRule(this.R.CoefficientCombineRule.Max);
    s.body.setLinvel({ x: l.x, y: Math.max(l.y, 0) + 1.7 + this.rand() * 1.2, z: l.z }, true);
    s.body.setAngvel({ x: (this.rand() - 0.5) * 16, y: (this.rand() - 0.5) * 8, z: (this.rand() - 0.5) * 16 }, true);
    s.bounces = 6;
    this.emit('spill', { x: t.x, y: t.y, z: t.z });
  }
  /** Says so each time a spilled stone hits the ground and comes back up. */
  bounce(s, t) {
    const y = s.body.linvel().y;
    if (s.vy < -1.6 && y > 0.4) { s.bounces--; this.emit('bonk', { x: t.x, y: t.y, z: t.z, v: -s.vy }); }
    s.vy = y;
  }

  // ---------------------------------------------------------------- silly cargo, falling
  /** Watermelons burst, goats land on their feet or open a parachute, sofas go sledging and the piano plays its last chord. */
  drop(s, t, tipped = false) {
    const { id } = this.cargo, { R } = this, l = s.body.linvel(), r = () => this.rand() - 0.5;
    if (s.air || this.quiet) return; // whatever rolls off while loading is put back
    s.air = this.time || 0.001; s.vy = l.y;
    this.spilt.push(s);
    if (id === 'goats') { s.c.setCollisionGroups(0x0002fffe); s.ghost = true; } // no goat ever ends up under a wheel
    if (id === 'sofas') { s.c.setFriction(0.03); s.c.setFrictionCombineRule(R.CoefficientCombineRule.Min); s.c.setRestitution(0.35); s.c.setRestitutionCombineRule(R.CoefficientCombineRule.Max); }
    if (tipped) return;
    const up = { melons: 1.4, goats: 2.6, sofas: 1.5, piano: 1.2 }[id], spin = { melons: 9, goats: 0, sofas: 2, piano: 2.5 }[id];
    s.body.setLinvel({ x: l.x, y: Math.max(l.y, 0) + up + this.rand(), z: l.z * (id === 'sofas' ? 1.25 : 1) }, true);
    s.body.setAngvel({ x: r() * spin, y: r() * (id === 'sofas' ? 9 : spin), z: r() * spin }, true);
    this.emit('spill', { x: t.x, y: t.y, z: t.z, s });
  }
  stepSpilt() {
    const { track } = this, { id } = this.cargo;
    this.spilt = this.spilt.filter((s) => {
      if (!s.body) return false;
      const t = s.body.translation(), l = s.body.linvel(), hit = s.vy < -1.4 && l.y - s.vy > 1.1, v = -s.vy, at = { x: t.x, y: t.y, z: t.z, v, s };
      s.vy = l.y;
      if (this.time - s.air > 30 && !s.landed && id !== 'sofas') { this.retire(s); return false; }
      if (id === 'melons') { if (hit) { this.emit('splat', at); this.retire(s); return false; } }
      else if (id === 'goats') {
        const u = track.uAt(t.x, t.z), off = u < -track.edge(t.z) - 0.2 || t.y < track.hy(t.z) - 2;
        if (off && !s.chute && l.y < -2) { s.chute = true; s.body.setGravityScale(0.16, true); s.body.setLinearDamping(0.9); s.body.setLinvel({ x: l.x * 0.5 - track.side * (1.2 + this.rand() * 1.6), y: l.y * 0.4, z: l.z * 0.5 + this.rand() - 0.5 }, true); this.emit('chute-open', at); }
        if (!off && !s.landed && (hit || (Math.abs(l.y) < 0.25 && this.time - s.air > 0.7))) { this.trot(s, t, u); return false; }
      } else if (id === 'sofas') { if (hit) this.emit('thud', at); }
      else if (hit) { if (v > 3.2) { this.emit('smash', at); this.retire(s); return false; } this.emit('thud', at); }
      if (t.y < track.hy(clamp(t.z, 0, track.length)) - 90) { this.retire(s); return false; }
      return true;
    });
  }
  /** Feet on the road: it shakes itself, and trots up the mountain like the ones that live here. */
  trot(s, t, u) {
    const g = { kind: 'goat', body: null, c: null, u, z: t.z, p: v().set(t.x, t.y, t.z), state: 'run', t: this.rand() * 5, dir: this.track.side > 0 ? 1.2 : -1.2, delay: 0, quit: true, id: s.id };
    this.retire(s);
    this.goats.push(g);
    this.emit('trot', { g });
  }
  /** Goats get restless, and more so the faster you go. Now and then one sees something nice over the side. */
  fidget() {
    if (this.cargo.id !== 'goats' || this.carrier.tilt > 0.02) return;
    const v = Math.abs(this.truck.speed);
    this.itch = (this.itch ?? 6) - DT * Math.min(1.6, (v / 6) ** 2);
    if (this.itch > 0) return;
    this.itch = 1.3 + this.rand() * 2.6;
    const up = this.stones.filter((s) => s.heap && s.inBed && s.body);
    if (!up.length) return;
    const s = up[Math.floor(this.rand() * up.length)], l = s.body.linvel(), side = this.rand() < 0.5 ? -1 : 1;
    _a.set(side * (0.8 + this.rand() * 1.3), 0, 0).applyQuaternion(this.carrier.quat);
    s.body.setLinvel({ x: l.x + _a.x, y: l.y + 2.3 + this.rand() * 0.9, z: l.z + _a.z }, true);
    this.emit('jump', { n: 1 });
  }
  /** Nobody told the goats about the horn. */
  startle() {
    if (this.cargo.id !== 'goats' || this.time < (this.calm || 0) || this.quiet) return;
    this.calm = this.time + 1.1;
    let n = 0;
    for (const s of this.stones) if (s.inBed && s.body && this.rand() < 0.75) { const l = s.body.linvel(); s.body.setLinvel({ x: l.x + (this.rand() - 0.5) * 0.7, y: l.y + 1.5 + this.rand() * 1.1, z: l.z + (this.rand() - 0.5) * 0.5 }, true); n++; }
    if (n) this.emit('jump', { n });
  }

  /** Out of the bed, or balanced on a side board where it would roll off before the truck even moves. */
  perched(s) {
    const { carrier } = this, B = carrier.spec.bed, t = s.body.translation();
    if (!carrier.inBed(_b.set(t.x, t.y, t.z))) return true;
    carrier.toLocal(_b, _c);
    return _c.y > carrier.sideTop - 0.05 && (Math.abs(_c.x) > B.x - 0.28 || _c.z < B.z0 + 0.25);
  }

  /** Notes where every piece of a full, settled load lies in the bed. */
  remember(key) {
    const { carrier } = this, back = carrier.quat.clone().invert();
    if (RESTS.size > 11) RESTS.delete(RESTS.keys().next().value);
    RESTS.set(key, this.stones.map((s) => { const t = s.body.translation(), r = s.body.rotation(); return { p: carrier.toLocal(_b.set(t.x, t.y, t.z), v()), q: back.clone().multiply(_q.set(r.x, r.y, r.z, r.w)) }; }));
  }

  /** Puts a load back the way it once lay. If some of it has been lost since, the top of the heap is what is missing. */
  restore(rest, aboard) {
    const { carrier } = this, low = rest.map((_, i) => i).sort((a, b) => rest[a].p.y - rest[b].p.y), keep = new Set(low.slice(0, aboard));
    for (const [i, s] of this.stones.entries()) {
      if (!keep.has(i)) { this.retire(s); continue; }
      const { p, q } = rest[i];
      s.body.setTranslation(carrier.toWorld(p.x, p.y, p.z, _a), true);
      if (!this.cargo.upright) s.body.setRotation(_q.copy(carrier.quat).multiply(q), true);
    }
    this.stones = this.stones.filter((s) => s.body);
  }

  reload() {
    let n = 0;
    for (const s of this.stones) if (this.perched(s)) this.putBack(s, n++);
    return n;
  }
  putBack(s, n) {
    const { carrier } = this, B = carrier.spec.bed;
    carrier.toWorld((n % 2 - 0.5) * 0.5, carrier.sideTop + 0.9 + Math.floor(n / 6) * 0.8, B.z0 + (B.z1 - B.z0) * (0.3 + 0.2 * (Math.floor(n / 2) % 3)), _a);
    if (this.cargo.size && !this.cargo.ball) { // boxes go back level and facing the right way, on top of the pile
      const [hx, hy, hz] = this.cargo.size, room = Math.max(0, (B.z1 - B.z0) / 2 - hz - 0.1), high = this.stones.reduce((h, q) => { if (q === s || !q.inBed || !q.body) return h; const t = q.body.translation(); return Math.max(h, carrier.toLocal(_b.set(t.x, t.y, t.z), _c).y); }, B.y0 + (this.deck ? this.deck.h[1] * 2 : 0) - hy);
      carrier.toWorld(0, high + hy * 2 + 0.05, (B.z0 + B.z1) / 2 + room * [0, 0.5, -0.5][n % 3], _a);
      if (!this.cargo.upright) s.body.setRotation(_q.setFromAxisAngle(UP, s.turn).premultiply(carrier.quat), true);
    }
    s.body.setTranslation(_a, true); s.body.setLinvel({ x: 0, y: -1, z: 0 }, true); s.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  countStones() {
    let inBed = 0, chute = 0, yard = 0, lost = 0, back = 0;
    const { track, carrier } = this;
    if (this.quiet) this.z0 = this.truck.pos.z; else if (Math.abs(this.truck.pos.z - this.z0) > 1.5) this.away = true;
    for (const s of this.stones) {
      if (s.landed) { chute++; continue; }
      if (s.gone) { lost++; continue; }
      const t = s.body.translation();
      _b.set(t.x, t.y, t.z);
      const was = s.inBed;
      s.inBed = carrier.inBed(_b);
      if (!s.inBed && was && !this.away && !this.quiet && carrier.tilt < 0.02) { this.putBack(s, back++); s.inBed = true; } // nothing is lost before the truck has pulled away
      if (s.inBed) { inBed++; continue; }
      if (was && this.trailer && this.atLog) this.sling(s, t);
      const u = track.uAt(t.x, t.z), inChute = t.z > this.chute.z0 - 1.5 && t.z < this.chute.z1 + 1.5;
      if (inChute && u < this.chute.u - 0.1) {
        s.landed = true;
        chute++;
        this.emit('chute', { n: chute, x: t.x, y: t.y, z: t.z });
        if (this.cargo.id !== 'stones') this.drop(s, t, true);
      } else if (t.z > track.yard0 - 2) { yard++; if (inChute && !this.trailer) this.shove(s, t, u); }
      else {
        lost++;
        if (was) this.toss(s, t);
        else if (s.bounces > 0) this.bounce(s, t);
      }
      if (!this.quiet && t.y < track.hy(t.z) - 70) this.retire(s);
    }
    this.load = { inBed, chute, yard, lost: lost + (this.total - this.stones.length) };
  }

  /** Off the side of a tipping trailer: fast enough to clear the log from where it is parked, or the first few stop short and dam the rest. */
  sling(s, t) {
    const l = s.body.linvel(), out = -this.track.side, v = (this.track.uAt(t.x, t.z) - this.chute.u + 0.6) / 0.33;
    if (l.x * out < v) s.body.setLinvel({ x: v * out, y: l.y, z: l.z }, true);
  }

  /** Something tall that fell off while backing up, a sofa say, can be pinned against the log and hold the truck short of it. If the driver keeps pushing, over it goes. */
  shove(s, t, u) {
    const { truck, chute } = this, { back } = truck.spec, l = s.body.linvel();
    if (!s.over) {
      truck.toLocal(_a.set(t.x, t.y, t.z), _b);
      const stuck = truck.gear < 0 && truck.throttle > 0.05 && Math.abs(truck.speed) < 0.25 && u < chute.u + 1.5 && Math.abs(_b.x) < 1.5 && _b.z < back + 0.3 && _b.z > back - 1.3;
      s.pinned = stuck ? (s.pinned || 0) + DT * 5 : 0; // called from countStones, every fifth step
      if (s.pinned < 0.5) return;
      s.over = s.ghost = true; s.c.setCollisionGroups(0x0002fffe); // the tail bears down on it, and would hold it there
    } else if (Math.hypot(l.x, l.y, l.z) > 0.6) return; // on its way; if it lands short, once more
    s.body.setLinvel({ x: (-this.track.side * (u - chute.u + 0.9)) / 0.57, y: 3.4, z: l.z }, true);
  }

  retire(s) {
    s.gone = true;
    this.info.delete(s.c.handle);
    this.world.removeRigidBody(s.body);
    s.body = null;
  }

  honk() { this.horn = 0.5; this.startle(); }

  moveOncoming(o, dt) {
    const { track, truck } = this;
    if (!o.live && truck && truck.pos.z > o.trigger) { o.live = true; this.emit('oncoming', { v: o }); }
    if (o.live && !o.parked) {
      const gap = o.z - o.h[2] - (truck.pos.z + truck.spec.front), left = o.z - o.bay;
      let want = Math.min(8.5, Math.sqrt(Math.max(0, left) * 3) + 0.2);
      // it can slip by into its bay as long as you are out by the edge
      let mine = track.uAt(truck.pos.x, truck.pos.z);
      if (this.trailer) for (const w of [0, 1]) { const p = this.trailer.toWorld(0, 0, w * this.trailer.spec.back, _b); mine = Math.max(mine, track.uAt(p.x, p.z)); }
      const his = track.uAt(o.ground.x, o.ground.z);
      const clear = Math.min(his, track.halfWall(o.bay) - o.h[0] - 0.3) - o.h[0] - (mine + 1.25);
      if (gap < 6 && gap > -14 - (this.trailer ? 6 : 0) && !(clear > 0.2 && o.z < o.bay + 12)) want = 0;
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
    const share = this.trailer ? 0.6 : 1; // the same slab has to put up with twice the wheels
    for (const q of this.wheels) {
      if (!q.contact || !q.other) continue;
      const s = this.info.get(q.other.handle);
      if (!s || s.state === undefined || s.state > 1 || (s.kind === 'plank' && !s.weak)) continue;
      s.stress += (q.load / 26000) * DT * share;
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

  /** A boulder wedged under the truck cracks up rather than leaving you beached on it. So does one that fell out of the bed. */
  stepWedged() {
    for (const s of [...this.loose, ...this.stones]) {
      if (s.pressed && this.atYard && s.kind === 'stone' && this.cargo.id === 'stones' && s.body && !s.ghost) { s.ghost = true; s.c.setCollisionGroups(0x0002fffe); } // in the yard it still counts, so the truck passes over it instead
      if (!s.body || (s.kind !== 'boulder' && (s.kind !== 'stone' || s.inBed || s.landed || this.atYard))) continue;
      const t = s.body.translation();
      if (t.y < this.track.hy(t.z) - 60) { this.retire(s); continue; }
      this.truck.toLocal(_a.set(t.x, t.y, t.z), _b);
      let under = Math.abs(_b.x) < 1.35 && _b.z < this.truck.spec.front + 0.35 && _b.z > -4.3 && _b.y < 1;
      if (this.trailer && !under) { this.trailer.toLocal(_a, _b); under = Math.abs(_b.x) < 1.35 && _b.z < 0 && _b.z > this.trailer.spec.back - 0.3 && _b.y < 1; }
      const ridden = this.wheels.some((w) => w.on && w.other?.handle === s.c.handle); // a wheel up on a rock tips a tall load over, so the rock gives way first, a big one soonest
      s.wedged = under || ridden || s.pressed ? (s.wedged || 0) + (s.pressed ? DT * 6 : ridden ? DT * 5 * Math.max(1, (s.r / 0.35) ** 3) : DT) : 0;
      s.pressed = false;
      if (s.wedged > 0.9 && !s.ghost) {
        this.emit('crumble', { x: t.x, y: t.y, z: t.z, r: s.r });
        this.retire(s);
      }
    }
  }

  /** Knocks a wheel, mirror or bumper loose and lets it tumble on its own. */
  detach(name, local, half, spin = 4, truck = this.truck) {
    if (!this.torn) this.torn = new Set();
    if (this.torn.has(name)) return;
    this.torn.add(name);
    const { R, world } = this;
    truck.toWorld(local.x, local.y, local.z, _a);
    const l = truck.body.velocityAtPoint(_a);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_a.x, _a.y, _a.z).setRotation(truck.quat)
      .setLinvel(l.x + (this.rand() - 0.5) * 3, l.y + this.rand() * 3, l.z + (this.rand() - 0.5) * 3).setAngvel({ x: (this.rand() - 0.5) * spin, y: (this.rand() - 0.5) * spin, z: (this.rand() - 0.5) * spin }));
    const isWheel = name.startsWith('Wheel');
    const desc = isWheel ? R.ColliderDesc.cylinder(half.x, truck.spec.R).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : R.ColliderDesc.cuboid(half.x, half.y, half.z);
    const c = world.createCollider(desc.setMass(isWheel ? 260 : 40).setFriction(0.6).setRestitution(0.35), body);
    const s = { kind: 'part', name, body, c, at: { x: local.x, y: local.y, z: local.z } };
    this.info.set(c.handle, { ...s, ghost: true });
    this.loose.push(s);
    this.emit('part', { s });
  }

  hits() {
    const { world } = this;
    this.queue.drainContactForceEvents((e) => {
      const a = this.info.get(e.collider1()), b = this.info.get(e.collider2());
      const mine = a?.kind === 'truck' ? a : b?.kind === 'truck' ? b : null, other = mine === a ? b : a;
      if (!mine || !other || other.kind === 'stone' || other.kind === 'part' || other.kind === 'truck') return;
      const truck = mine.trailer ? this.trailer : this.truck, dv = (e.totalForceMagnitude() * DT) / 14000;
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
      this.truck.damage = Math.min(100, this.truck.damage + (dv - 0.35) * 7);
      this.emit('hit', { dv, part: mine.part, trailer: !!mine.trailer, other: other.kind, p: hitAt, local, dir });
      if (this.quiet) return;
      if (dv > 1.3 && !mine.trailer) {
        const { front, mirror: [mx, my, mz], door: [, , dz] } = truck.spec, cab = local.z > dz - 1.4;
        if (local.z > front - 0.75) this.detach('Bumper', { x: 0, y: 0.7, z: front }, { x: 1.2, y: 0.18, z: 0.12 });
        if (cab && local.x > 0.7) this.detach('Mirror_L', { x: mx, y: my, z: mz }, { x: 0.12, y: 0.25, z: 0.06 }, 14);
        if (cab && local.x < -0.7) this.detach('Mirror_R', { x: -mx, y: my, z: mz }, { x: 0.12, y: 0.25, z: 0.06 }, 14);
      }
      if (dv > 2.6 && this.state === 'fallen') {
        let best = null, bd = 2.2;
        const [dx, dy, dz] = this.truck.spec.door;
        for (const q of truck.wheels) { const dd = Math.hypot(q.x - local.x, 0.52 - local.y, q.z - local.z); if (q.on && dd < bd) { bd = dd; best = q; } }
        if (best) { best.on = false; this.detach('Wheel_' + best.name, { x: best.x, y: best.yc, z: best.z }, { x: best.w + 0.03 }, 4, truck); }
        else if (mine.trailer) return;
        else if (local.x > 0) this.detach('Door_L', { x: dx, y: dy, z: dz }, { x: 0.05, y: 0.6, z: 0.45 });
        else this.detach('Door_R', { x: -dx, y: dy, z: dz }, { x: 0.05, y: 0.6, z: 0.45 });
      }
    });
  }

  step(input) {
    const { truck, track, world } = this;
    this.time += DT;
    if (this.level.endless) this.roll();
    this.horn = Math.max(0, (this.horn || 0) - DT);
    if (input.horn) this.honk();
    const { trailer } = this;
    this.carrier.setTilt(this.state === 'drive' ? input.tip || 0 : 0, DT);
    if (trailer) truck.tilt = trailer.tilt; // so the tractor holds its brakes while the trailer tips
    // smooth heap stones slide only while the truck is on the move: standing still never costs you any
    const slick = truck.tilt > 0.3 ? 2 : this.quiet || Math.abs(truck.speed) < 0.4 ? (this.sift ? 1 : 0) : 1;
    if (slick !== this.slick) { // wet clay lining: stones let go of the bed once it is steep
      this.slick = slick;
      for (const s of this.stones) if (s.body) { s.c.setFriction([1, s.grip, 0.12][slick]); s.body.setAngularDamping(slick === 1 ? this.cargo.roll ?? 0.5 : slick ? 0.5 : 12); }
    }
    const dead = this.state === 'fallen';
    truck.dead = dead;
    this.atLog = false;
    if (trailer) this.atLog = !!this.atYard && this.alongside();
    else if (this.atYard && truck.speed < 0.3) {
      for (const w of [truck.wheels.length - 2, truck.wheels.length - 1]) { // the last axle
        truck.toWorld(truck.wheels[w].x, 0, truck.wheels[w].z, _a);
        const vel = truck.body.velocityAtPoint(_a);
        if (track.uAt(_a.x, _a.z) < this.chute.u + 0.74 && -track.side * vel.x > -0.05) this.atLog = true;
      }
    }
    truck.step(dead ? { throttle: 0, brake: 0, steer: 0 } : this.atLog && !trailer ? { ...input, stop: true } : input, DT, this.env);
    if (trailer) { trailer.dead = dead; trailer.step(DT, this.env); }
    for (const rig of trailer ? [truck, trailer] : [truck]) this.wade(rig);
    for (const o of this.vehicles) if (o.trigger !== undefined) this.moveOncoming(o, DT);
    if (this.goats.length) this.stepGoats(DT);
    if (this.falls.length && !this.quiet) this.stepFalls();
    this.stepWeak();
    if (!this.quiet && (this.loose.length || this.load?.lost || this.load?.yard)) this.stepWedged(); // not while loading: anything that rolls off is put back
    world.step(this.queue);
    this.hits();
    truck.sync();
    if (trailer) trailer.sync();
    if (!this.quiet) { this.jiggle(); this.fidget(); }
    if (this.spilt.length) this.stepSpilt();
    if (Math.round(this.time / DT) % 5 === 0) this.countStones();
    if (!this.quiet) this.judge();
  }

  /** Deep water shoves sideways, holds the truck back, and cools the brakes. */
  wade(rig) {
    const z = rig.pos.z, k = (rig.wading = this.track.zoneSum('ford', z, 2));
    if (!k || !rig.grounded) return;
    const yaw = this.track.yaw(z), m = rig.spec.mass * k * DT, s = -this.track.side * PUSH, v = rig.vel, d = WADE * Math.hypot(v.x, v.z);
    rig.body.applyImpulse({ x: (Math.cos(yaw) * s - v.x * d) * m, y: 0, z: (-Math.sin(yaw) * s - v.z * d) * m }, true);
  }
  /** How hot the hottest brakes are: 0 cold, over 0.55 they begin to fade, 1 smoking. */
  get heat() { return Math.max(this.truck.heat, this.trailer?.heat || 0); }

  /** Parked with the whole trailer beside the log, close enough for the load to clear the edge. */
  alongside() {
    const { trailer: t, track, chute } = this, B = t.spec.bed;
    if (Math.abs(this.truck.speed) > 0.5) return false;
    return [B.z0, B.z1].every((z) => { const p = t.toWorld(t.drop * 1.2, 0, z, _a), u = track.uAt(p.x, p.z); return p.z > chute.z0 - 1 && p.z < chute.z1 + 1 && u < chute.u + 1.3; });
  }

  /** The milestones that count: all of them on one of the ten roads, the next one on a road that has no last. */
  marks() { return this.level.endless ? [(this.passed.at(-1) ?? Math.floor(Math.max(0, this.startZ) / LEG) * LEG) + LEG] : this.level.milestones || []; }
  /** How far this run has come, in whole metres. */
  get distance() { return this.progress > this.startZ ? Math.floor(this.progress) : 0; }

  judge() {
    const { truck, track } = this;
    const z = clamp(truck.pos.z, 0, track.length), u = track.uAt(truck.pos.x, z);
    this.u = u;
    if (this.state === 'drive') {
      if (z > this.progress && truck.grounded > truck.wheels.length / 3) this.progress = z;
      for (const m of this.marks()) if (truck.pos.z > m && truck.grounded > truck.wheels.length / 2 && !this.passed.includes(m)) {
        this.passed.push(m);
        if (m > this.startZ + 1) this.emit('milestone', { z: m, stones: this.load.inBed });
      }
      _a.set(0, 1, 0).applyQuaternion(truck.quat);
      let below = track.hy(z) - truck.pos.y, up = _a.y;
      if (this.trailer) { // the trailer can go over first and take the rest with it
        const t = this.trailer, p = t.toWorld(0, 0, t.spec.rear, _b);
        up = Math.min(up, _a.set(0, 1, 0).applyQuaternion(t.quat).y);
        below = Math.max(below, track.hy(clamp(p.z, 0, track.length)) - p.y);
      }
      this.over = up < 0.25 ? (this.over || 0) + DT : 0;
      if (below > 5 || this.over > 1.6) {
        this.state = 'fallen';
        this.fellAt = this.time;
        truck.body.setSoftCcdPrediction(0.6);
        this.trailer?.body.setSoftCcdPrediction(0.6);
        this.emit('fallen', { over: this.over > 1.6 && below < 5 });
      }
      if (this.level.endless) { // an empty bed ends the run, unless the truck is on its way over the edge: that comes first
        const safe = (up > 0.5 && truck.grounded > truck.wheels.length / 3) || truck.vel.length() < 0.2;
        this.empty = !this.load.inBed && safe ? (this.empty || 0) + DT : 0;
        if (this.state === 'drive' && this.empty > 1.6) { this.state = 'done'; this.emit('spent'); }
        return;
      }
      const inYard = truck.pos.z > track.yard0 + 2;
      if (inYard && !this.atYard) { this.atYard = true; this.emit('yard'); }
      const { inBed, chute, yard } = this.load, nothing = inBed + chute + yard === 0; // turning up with an empty truck ends the trip too
      if (inYard && (nothing || (truck.tilt > 0.3 && inBed <= 1 && chute + yard > 0))) {
        this.empty = (this.empty || 0) + DT;
        if (this.empty > (inBed && this.cargo.id !== 'stones' ? 7 : 1.6)) this.finish(); // a last boulder hardly matters; wait for a last sofa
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
