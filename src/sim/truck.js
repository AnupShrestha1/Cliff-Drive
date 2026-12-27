import { Vector3, Quaternion, Matrix4 } from 'three';
import { clamp, smooth } from './noise.js';
import { TRUCKS, COUPLING } from './trucks.js';

/*
 * A tipper: one rigid body on sprung wheels. Its size, weight and axles come from trucks.js.
 * Local axes: +Z forward, +Y up, +X the truck's left. Origin on the ground, as in the Blender models.
 */
const GEARS = [39, 24.5, 15.5, 10.2, 7.2], REVERSE = 34;
const HEAT = 2.4e6, COOL = 60; // what brakes the size of the first truck's can soak up before they smoke, in joules, and the seconds they take to lose two thirds of it
const RAY_TOP = 1.3, BUMP = 0.17, DROOP = 0.14;

const v = () => new Vector3();
const _p2 = new Vector3();
const _p = v(), _o = v(), _up = v(), _n = v(), _h = v(), _f = v(), _s = v(), _vel = v(), _imp = v(), _r = v(), _down = v();
const _q = new Quaternion(), _q2 = new Quaternion();
const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

/** What each wheel carries when the truck stands empty on the flat. */
function staticLoad(spec, w) {
  const share = (spec.com[2] - spec.rear) / (spec.span ?? spec.base), mates = spec.wheels.filter((q) => !q.steer === !w.steer).length;
  return Math.round((spec.mass * (w.steer ? share : 1 - share)) / mates / 5) * 5 * 9.81; // to the nearest 5 kg
}

export class Truck {
  constructor(R, world, up = {}, spec = TRUCKS[0]) {
    this.R = R;
    this.spec = spec;
    const RW = (this.R0 = spec.R);
    this.fore = [0, 0.3, -0.3].map((q) => (q * RW) / 0.52).map((dz) => ({ dz, up: Math.sqrt(RW * RW - dz * dz) })); // where the rays feel across a tyre
    this.world = world;
    this.up = { engine: 0, brakes: 0, tyres: 0, springs: 0, sides: 0, ...up };
    const desc = R.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(spec.mass, new Vector3(...spec.com), new Vector3(...spec.inertia), { x: 0, y: 0, z: 0, w: 1 })
      .setAngularDamping(0.12).setLinearDamping(0.01).setCanSleep(false);
    this.body = world.createRigidBody(desc);
    this.pos = v();
    this.quat = new Quaternion();
    this.vel = v();
    this.realVel = v();
    this.realAng = v();
    this.wheels = spec.wheels.map((w, i) => ({ ...w, i, yc: RW, omega: 0, spin: 0, dx: 0, dy: 0, load: 0, contact: false, slip: 0, on: true, F0: staticLoad(spec, w), point: v(), other: null }));
    this.steer = 0;
    this.gear = 1;
    this.shift = 0;
    this.rpm = 650;
    this.tilt = 0; // bed angle, radians
    this.speed = 0;
    this.damage = 0;
    this.gate = 0; // tailgate swing, radians
    this.heat = 0; // of the brakes: 1 is smoking
    this.wading = 0; // in deep water, 0 to 1
    this.makeColliders();
  }

  makeColliders() {
    const { R, world, body, spec } = this, B = spec.bed;
    const add = (hx, hy, hz, x, y, z, tag, fr = 0.45) => {
      const c = world.createCollider(
        R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setDensity(0).setFriction(fr).setCollisionGroups(0x0001ffff).setRestitution(0.05)
          .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(45000), body);
      c.tag = tag;
      return c;
    };
    this.parts = {};
    for (const [tag, [hx, hy, hz, y, z]] of Object.entries(spec.parts)) this.parts[tag] = add(hx, hy, hz, 0, y, z, tag, tag === 'frame' ? 0.35 : 0.45);
    this.bed = [];
    if (!B) return; // a tractor
    // the bed is built from thick slabs so stones cannot squeeze through; they turn about the hinge when tipping
    const sideH = (B.y1 - B.y0) / 2 + this.up.sides * 0.09, mid = (B.z0 + B.z1) / 2, half = (B.z1 - B.z0) / 2;
    const bed = [
      ['floor', 1.22, 0.14, half + 0.06, 0, B.y0 - 0.14, mid, 0.42],
      ['left', 0.06, sideH, half + 0.06, B.x + 0.06, B.y0 + sideH, mid, 0.35],
      ['right', 0.06, sideH, half + 0.06, -B.x - 0.06, B.y0 + sideH, mid, 0.35],
      ['head', 1.2, sideH + 0.22, 0.06, 0, B.y0 + sideH + 0.22, B.z1 + 0.06, 0.35],
      ['gate', 1.2, sideH, 0.05, 0, B.y0 + sideH, B.z0 - 0.05, 0.35],
    ];
    this.bed = bed.map(([tag, hx, hy, hz, x, y, z, fr]) => {
      const c = add(hx, hy, hz, x, y, z, 'bed', fr);
      c.setContactForceEventThreshold(90000);
      return { tag, c, at: new Vector3(x, y - spec.hinge[0], z - spec.hinge[1]), hy };
    });
    this.sideTop = B.y0 + sideH * 2;
  }

  place(p, q) {
    this.body.setTranslation(p, true);
    this.body.setRotation(q, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.lastPos = null;
    this.realVel.set(0, 0, 0);
    this.realAng.set(0, 0, 0);
    this.sync();
  }

  sync() {
    const t = this.body.translation(), r = this.body.rotation(), l = this.body.linvel();
    this.pos.set(t.x, t.y, t.z);
    this.quat.set(r.x, r.y, r.z, r.w);
    this.vel.set(l.x, l.y, l.z);
    _f.set(0, 0, 1).applyQuaternion(this.quat);
    this.speed = this.vel.dot(_f);
  }

  toWorld(x, y, z, out) { return out.set(x, y, z).applyQuaternion(this.quat).add(this.pos); }
  toLocal(p, out) { return out.copy(p).sub(this.pos).applyQuaternion(_q.copy(this.quat).invert()); }
  /** A world point in the frame of the tipping bed (origin at the hinge, unrotated when the bed is down). */
  toBed(p, out) {
    this.toLocal(p, out);
    out.y -= this.spec.hinge[0];
    out.z -= this.spec.hinge[1];
    return out.applyQuaternion(_q2.setFromAxisAngle(X, this.tilt));
  }
  inBed(p) {
    if (!this.spec.bed) return false;
    const b = this.toBed(p, _r), B = this.spec.bed, y = b.y + this.spec.hinge[0], z = b.z + this.spec.hinge[1];
    return Math.abs(b.x) < B.x + 0.1 && z > B.z0 - 0.05 && z < B.z1 + 0.35 && y > B.y0 - 0.2 && y < this.sideTop + 1.8;
  }

  setTilt(dir, dt) {
    if (!this.spec.bed) return; // the trailer does the tipping
    const max = 0.9, was = this.tilt;
    this.tilt = clamp(this.tilt + dir * (dir > 0 ? 0.17 : 0.28) * dt, 0, max);
    const gate = clamp((this.tilt - 0.04) * 5, 0, 1.9);
    if (this.tilt === was && gate === this.gate) return;
    this.gate = gate;
    _q2.setFromAxisAngle(X, -this.tilt); // front rises
    for (const b of this.bed) {
      _p.copy(b.at);
      if (b.tag === 'gate') { // hangs from its top edge and swings open as the bed rises
        const open = gate;
        _p.y += b.hy - Math.cos(open) * b.hy;
        _p.z -= Math.sin(open) * b.hy;
        _q.setFromAxisAngle(X, open).premultiply(_q2);
      } else _q.copy(_q2);
      _p.applyQuaternion(_q2);
      if (b.tag === 'gate') b.c.setSensor(gate > 0.3);
      b.c.setTranslationWrtParent({ x: _p.x, y: _p.y + this.spec.hinge[0], z: _p.z + this.spec.hinge[1] });
      b.c.setRotationWrtParent(_q);
    }
  }

  engineTorque(rpm) {
    const peak = 860 * this.spec.power * (1 + 0.16 * this.up.engine);
    if (this.spec.electric) return peak * clamp(1.06 - Math.max(0, rpm - 1700) / 2600, 0.5, 1.06) * (rpm > 2550 ? 0 : 1); // all of it from standstill
    return peak * clamp(1.05 - ((rpm - 1500) / 1700) ** 2, 0.3, 1) * (rpm > 2550 ? 0 : 1);
  }

  /** The driver's own gear change, one up (1) or one down (-1). Says what stopped it, or nothing if it went in. */
  change(d) {
    if (this.gear < 0) return 'reverse';
    const to = this.gear + d;
    if (to < 1 || to > GEARS.length) return 'end';
    if (d > 0 && this.low && to > 2) return 'low';
    if (d < 0 && this.revs(to) > 2600) return 'fast'; // the engine would be spun to pieces
    this.gear = to; this.shift = this.spec.electric ? 0.1 : d > 0 ? 0.42 : 0.3; this.shifted = this.spec.electric ? 0 : 1;
    return '';
  }
  /** How fast the engine would turn in this gear, going by the road. */
  revs(gear) { return (Math.abs(this.speed) / this.R0) * GEARS[gear - 1] * (this.low ? 1.8 : 1) * (this.spec.final ?? 1) * 60 / (2 * Math.PI); }

  /** input: { throttle 0..1, brake 0..1, steer -1..1 (+ = left), hand, off, retard, low, lock, manual } ; env.mu(z) gives grip. */
  step(input, dt, env) {
    this.sync();
    this.measure(dt);
    const v0 = this.speed, av = Math.abs(v0);
    // steering rack slows down and narrows with speed
    const lim = ((this.spec.lock ?? 0.66) / (1 + av * 0.055)) * (input.lock ? 0.8 : 1); // a locked axle does not like to turn
    const want = clamp(input.steer, -1, 1) * lim;
    const rate = (Math.abs(want) < Math.abs(this.steer) ? 1.5 : 0.95) * dt;
    this.steer += clamp(want - this.steer, -rate, rate);

    // pedals: the brake pedal becomes reverse once the truck has stopped
    let throttle = input.throttle, brake = input.brake;
    if (input.off && this.gear > 0) throttle = 0;
    if (throttle > 0.05 && this.gear < 0) { if (v0 < -0.4) { brake = throttle; throttle = 0; } else this.gear = 1; }
    else if (brake > 0.05 && this.gear > 0 && v0 < 0.35 && throttle < 0.05) {
      this.stopT = (this.stopT || 0) + dt;
      if (this.stopT > 0.22) this.gear = -1;
    } else if (brake < 0.05) this.stopT = 0;
    if (this.gear < 0 && brake > 0.05 && input.throttle < 0.05) { throttle = brake; brake = 0; }
    if (input.off) throttle = 0;
    const idle = throttle < 0.05 && brake < 0.05;
    const hold = this.held = idle && (av < (this.held ? 2 : 0.6) || this.tilt > 0.03 || input.tip > 0); // a bump from a falling boulder must not set it rolling again
    if (hold) brake = this.tilt > 0.03 ? 1 : 0.6; // holds itself on a hill and while tipping
    else if (idle && this.gear < 0 && v0 < 0) brake = Math.min(1, (this.spec.king ? 0.6 : 0.35) * Math.max(1, this.spec.power * (this.spec.load ?? 1), 0.95 / this.spec.brake) + Math.max(0, this.rise - 0.05) * 6); // let go in reverse and it stops, even with the slope pulling it back: the steeper, the harder
    if (input.stop && !(this.gear > 0 && throttle > 0)) { brake = 1; throttle = 0; } // back wheels at the edge of the dump
    this.braking = brake > 0.1 && !(idle && av < 0.6);
    this.throttle = throttle;

    // gearbox
    const range = (input.low ? 1.8 : 1) * (this.spec.final ?? 1), RW = this.R0, watts = this.spec.electric;
    this.off = !!input.off; this.lock = !!input.lock; this.low = !!input.low;
    let w = 0, n = 0;
    for (const q of this.wheels) if (q.drive && q.on) { w += q.omega; n++; }
    w = n ? w / n : 0;
    if (this.gear > 0) {
      // go by the road: a wheel spinning in mud must not make the box shift up and lose its pull
      const r = (Math.min(Math.abs(w), av / RW + 1.5) * GEARS[this.gear - 1] * range * 60) / (2 * Math.PI);
      this.shift = Math.max(0, this.shift - dt);
      if (input.manual) { // the driver changes gear; all it does by itself is find first again when it comes to a stop
        if (av > 1) this.rolled = true;
        else if (av < 0.3 && this.rolled && throttle < 0.05) { this.rolled = false; this.gear = 1; }
      } else if (this.shift === 0) {
        if (r > 2150 && this.gear < (input.low ? 2 : GEARS.length) && throttle > 0.05) { this.gear++; this.shift = watts ? 0.1 : 0.42; this.shifted = watts ? 0 : 1; }
        else if (r < (input.retard && throttle < 0.05 ? 1420 : 1050) && this.gear > 1) { this.gear--; this.shift = watts ? 0.1 : 0.3; this.shifted = watts ? 0 : 1; }
      }
    }
    if (input.low && this.gear > 2) this.gear = 2;
    const ratio = (this.gear > 0 ? GEARS[this.gear - 1] : -REVERSE) * range;
    const free = Math.abs((w * ratio * 60) / (2 * Math.PI));
    const target = input.off ? 0 : Math.max(free, 650 + throttle * (av < 1.2 ? 750 : 0));
    this.rpm += (target - this.rpm) * Math.min(1, dt * 7);
    let T = throttle * this.engineTorque(this.rpm) * ratio * 0.88;
    this.advice = 0; // which way a driver changing gear by hand ought to go
    if (input.manual && this.gear > 0 && throttle > 0.3) {
      const r = this.revs(this.gear);
      if (r > 2150 && this.gear < (input.low ? 2 : GEARS.length)) this.advice = 1;
      else if (r < 900 && this.gear > 1) this.advice = -1;
      if (this.gear > 1 && !watts) T *= clamp(r / 650, 0.5, 1); // too high a gear: it labours
    }
    if (this.shift > 0.12) T *= 0.15;
    if (this.gear < 0 && v0 < -3.2) T = 0;
    if (throttle < 0.05 && av > 0.8) T = -Math.sign(w) * (input.off ? 40 : (input.retard ? 520 : 150) * (watts ? 1.7 : 1)) * Math.abs(ratio) * clamp(this.rpm / 1500, 0.4, 1.6); // engine braking
    if (this.dead) T = 0;
    this.pedal = brake;
    this.hand = !!input.hand;
    const perWheel = n ? T / n : 0, handT = input.hand ? 36000 / this.wheels.filter((q) => q.drive).length : 0;
    const brakeT = brake * 11500 * (6 / this.wheels.length) * this.spec.brake * (1 + 0.15 * this.up.brakes);

    this.roll(dt, env, { perWheel, brakeT, handT, brake, w, n });
  }

  /** How steeply its nose points up: 0.2 on a hill of 20%. */
  get rise() { const q = this.quat; return 2 * (q.y * q.z - q.w * q.x); }
  /** What is left of the brakes: all of it until they are hot, then less and less. */
  get fade() { return 1 - 0.7 * smooth(0.55, 1, this.heat); }

  measure(dt) {
    // The solver spreads forces over sub-steps, so the speed it reports for a truck at rest is not zero.
    // Tyres need the truth: how far the truck actually moved since the last step.
    if (this.lastPos) {
      this.realVel.copy(this.pos).sub(this.lastPos).divideScalar(dt);
      _q.copy(this.lastQuat).invert().premultiply(this.quat);
      const sg = _q.w < 0 ? -2 / dt : 2 / dt;
      this.realAng.set(_q.x * sg, _q.y * sg, _q.z * sg);
    }
    (this.lastPos ||= v()).copy(this.pos);
    (this.lastQuat ||= new Quaternion()).copy(this.quat);
  }

  /** Springs and tyres: what the ground does to every wheel, and what the wheels do to the body. */
  roll(dt, env, { perWheel, brakeT, handT, brake, w, n }) {
    const { body, world, R, R0: RW } = this, I = 95 * (RW / 0.52) ** 2;
    if (Math.abs(this.speed) > 0.5) brakeT *= this.fade; // even hot brakes hold a truck that has stopped
    _up.set(0, 1, 0).applyQuaternion(this.quat);
    _down.copy(_up).negate();
    let grounded = 0, slipMax = 0, work = 0;
    const kUp = 1 + 0.09 * this.up.springs, cUp = 1 + 0.28 * this.up.springs;
    for (const q of this.wheels) {
      if (!q.on) { q.contact = false; q.load = 0; continue; }
      // feel for the ground with a few rays across the tyre
      let best = -1e9, hit = null;
      for (const side of [-1, 1]) for (const fo of this.fore) {
        this.toWorld(q.x + side * q.w, RAY_TOP, q.z + fo.dz, _o);
        const h = world.castRayAndGetNormal(new R.Ray(_o, _down), RAY_TOP + DROOP + 0.02, true, undefined, undefined, undefined, body, env.rayFilter);
        if (!h) continue;
        const yc = RAY_TOP - h.timeOfImpact + fo.up;
        if (yc > best + (hit ? 0.004 : 0)) {
          best = yc;
          hit = h;
          _p.copy(_o).addScaledVector(_down, h.timeOfImpact);
        }
      }
      const prev = q.yc;
      if (hit && best > RW - DROOP) {
        // a tyre rolls up onto a sharp edge over a third of a metre; it does not teleport there
        this.toWorld(q.x, 0, q.z, _p2);
        const sink = -_vel.copy(_p2).sub(this.pos).cross(this.realAng).negate().add(this.realVel).dot(_up);
        const climb = (0.45 + 0.5 * Math.abs(this.speed) + Math.max(0, sink)) * dt;
        q.yc = Math.min(best, prev + climb, RW + BUMP + 0.06);
        _n.set(hit.normal.x, hit.normal.y, hit.normal.z);
        if (_n.dot(_up) < 0.35) _n.copy(_up);
        const v1 = (q.yc - prev) / dt;
        const x = q.yc - RW;
        let Fz = q.F0 + q.k * kUp * x + q.c * cUp * clamp(v1, -2.5, 2.5);
        if (x > BUMP - 0.05) Fz += (x - BUMP + 0.05) * 1.6e6;
        Fz = clamp(Fz, 0, 190000);
        q.load = Fz;
        q.contact = Fz > 0;
        q.point.copy(_p);
        q.other = hit.collider;
        grounded++;
        _vel.copy(_p).sub(this.pos).cross(this.realAng).negate().add(this.realVel);
        const a = q.steer * this.steer;
        _h.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(this.quat);
        _f.copy(_h).addScaledVector(_n, -_h.dot(_n)).normalize();
        _s.crossVectors(_n, _f);
        const vx = _vel.dot(_f), vy = _vel.dot(_s);
        const mu = env.mu(_p.z, q) * (1 + 0.06 * this.up.tyres) * (this.spec.grip ?? 1) * (this.lock && q.drive ? 1.12 : 1);
        const k = 20 * Fz + 1, cd = 1.15 * Fz + 1, cap = mu * Fz, L = 0.36;
        let Fx = 0, Fy = 0;
        const h4 = dt / 4;
        for (let i = 0; i < 4; i++) {
          const slip = q.omega * RW - vx;
          const relax = Math.min(1 / h4, Math.max(Math.abs(vx), Math.abs(q.omega * RW) * 0.5) / L + 1.2); // the constant lets a parked truck relax
          q.dx += (slip - relax * q.dx) * h4;
          q.dy += (-vy - relax * q.dy) * h4;
          let fx = k * q.dx + cd * 0.35 * slip, fy = k * q.dy - cd * vy;
          const m = Math.hypot(fx, fy);
          if (m > cap) {
            const s = cap / m;
            fx *= s; fy *= s;
            q.dx = clamp(q.dx, -cap / k, cap / k);
            q.dy = clamp(q.dy, -cap / k, cap / k);
            q.sliding = 1;
          } else q.sliding = 0;
          Fx += fx / 4;
          Fy += fy / 4;
          q.omega += ((perWheel * q.drive - fx * RW) / I) * h4;
          // brakes and rolling drag can stop a wheel but never spin it backwards
          const drag = ((brakeT * (q.steer ? 0.8 : 1) + (q.drive ? handT : 0) + Fz * (0.008 + env.drag(_p.z) * (this.rut ?? 1) * (this.lock ? 0.45 : 1)) * RW) / I) * h4;
          q.omega = Math.abs(q.omega) <= drag ? 0 : q.omega - Math.sign(q.omega) * drag;
        }
        // limited-slip: driven wheels pull each other along
        if (q.drive && n) q.omega += (w - q.omega) * 0.12;
        q.slip = Math.hypot(q.omega * RW - vx, vy);
        slipMax = Math.max(slipMax, q.sliding ? q.slip : 0);
        _imp.copy(_n).multiplyScalar(Fz).addScaledVector(_f, Fx).addScaledVector(_s, Fy).multiplyScalar(dt);
        _p.addScaledVector(_up, 0.12); // tyres and springs give a little, which softens the lean
        body.applyImpulseAtPoint(_imp, _p, true);
      } else {
        q.yc += (RW - DROOP - q.yc) * Math.min(1, dt * 9);
        q.contact = false;
        q.load = 0;
        q.other = null;
        q.dx = q.dy = 0;
        q.sliding = 0;
        q.slip = 0;
        q.omega += ((perWheel * q.drive) / I) * dt;
        q.omega *= brake > 0.05 ? 0.8 : 0.995;
        q.omega = clamp(q.omega, -28, 28);
      }
      q.spin += q.omega * dt;
      if (q.contact) work += brakeT * (q.steer ? 0.8 : 1) * Math.abs(q.omega) * dt;
    }
    this.heat = Math.min(1.2, this.heat + work / (HEAT * (this.spec.mass / 9000) * this.spec.brake * (1 + 0.15 * this.up.brakes))) * Math.exp((-dt / COOL) * (1 + 9 * this.wading));
    if (this.lock && n) { // one solid axle: every driven wheel turns at the same speed, so none can spin away on its own
      let all = 0;
      for (const q of this.wheels) if (q.drive && q.on) all += q.omega / n;
      for (const q of this.wheels) if (q.drive && q.on) q.omega = all;
    }
    this.grounded = grounded;
    this.skid = slipMax;
  }
}

const _a = v(), _b = v(), _t = v(), _u = v();

/**
 * A side-tipping trailer: its own body on its own wheels, hung from the tractor's fifth wheel.
 * `drop` is +1 to tip to the left, -1 to the right.
 */
export class Trailer extends Truck {
  constructor(R, world, up, spec, tractor, drop) {
    super(R, world, up, spec);
    this.tractor = tractor;
    this.drop = drop;
    this.rut = 0.2; // it runs in the ruts the tractor has already pressed down
    for (const b of this.bed) b.at.set(b.x - drop * spec.hinge[0], b.y - spec.hinge[1], b.z);
    this.pose();
  }

  makeColliders() {
    const { R, world, body, spec } = this, B = spec.bed;
    const add = (hx, hy, hz, x, y, z, tag, fr) => {
      const c = world.createCollider(
        R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setDensity(0).setFriction(fr).setCollisionGroups(0x0001ffff).setRestitution(0.05)
          .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(tag === 'bed' ? 90000 : 45000), body);
      c.tag = tag;
      return c;
    };
    this.parts = {};
    for (const [tag, [hx, hy, hz, y, z]] of Object.entries(spec.parts)) this.parts[tag] = add(hx, hy, hz, 0, y, z, tag, 0.35);
    const sideH = (B.y1 - B.y0) / 2 + this.up.sides * 0.09, mid = (B.z0 + B.z1) / 2, half = (B.z1 - B.z0) / 2;
    this.bed = [
      ['floor', 1.22, 0.13, half + 0.06, 0, B.y0 - 0.13, mid, 0.42],
      ['left', 0.06, sideH, half, B.x + 0.06, B.y0 + sideH, mid, 0.35],
      ['right', 0.06, sideH, half, -B.x - 0.06, B.y0 + sideH, mid, 0.35],
      ['head', 1.2, sideH + 0.12, 0.06, 0, B.y0 + sideH + 0.12, B.z1 + 0.06, 0.35],
      ['tail', 1.2, sideH, 0.06, 0, B.y0 + sideH, B.z0 - 0.06, 0.35],
    ].map(([tag, hx, hy, hz, x, y, z, fr]) => ({ tag, c: add(hx, hy, hz, x, y, z, 'bed', fr), at: v(), x, y, z, hy }));
    this.sideTop = B.y0 + sideH * 2;
  }

  /** Stands the trailer on the road behind its tractor and drops the kingpin in. */
  hitch(track, roadPose) {
    const { tractor, spec, world, R } = this, king = tractor.toWorld(0, 0, tractor.spec.king, v());
    let z = king.z - spec.base;
    for (let i = 0; i < 6; i++) { track.roadPoint(0, z, _a); z += (_a.distanceTo(king) - spec.base) * 0.8; }
    const { q: flat } = roadPose(track, 0, z);
    const f = v().copy(king).sub(track.roadPoint(0, z, _a)).normalize(), side = v().crossVectors(_u.set(0, 1, 0).applyQuaternion(flat), f).normalize();
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, v().crossVectors(f, side), f));
    const at = tractor.toWorld(0, COUPLING, tractor.spec.king, v()).sub(_b.set(0, COUPLING, 0).applyQuaternion(q));
    this.place(at, q);
    const j = R.JointData.spherical({ x: 0, y: COUPLING, z: tractor.spec.king }, { x: 0, y: COUPLING, z: 0 });
    this.joint = world.createImpulseJoint(j, tractor.body, this.body, true);
    this.joint.setContactsEnabled(false);
  }

  /** The bend between tractor and trailer, + when the trailer's tail points to the left. */
  get fold() {
    _f.set(0, 0, 1).applyQuaternion(this.quat).applyQuaternion(_q.copy(this.tractor.quat).invert());
    return Math.atan2(-_f.x, _f.z);
  }

  /**
   * The fifth wheel lets the trailer turn and nod but not lean on its own, and the headboard stops it folding flat
   * against the cab. Both are stiff springs acting equally on tractor and trailer.
   */
  couple(dt) {
    const a = this.tractor.body, b = this.body;
    _a.set(1, 0, 0).applyQuaternion(this.tractor.quat); // tractor's left
    _b.set(0, 1, 0).applyQuaternion(this.quat); // trailer's up
    _t.crossVectors(_b, _a);
    const len = _t.length();
    if (len > 0.2) {
      _t.divideScalar(len);
      const wa = a.angvel(), wb = b.angvel(), rate = (wb.x - wa.x) * _t.x + (wb.y - wa.y) * _t.y + (wb.z - wa.z) * _t.z;
      const m = clamp(-Math.asin(clamp(_b.dot(_a), -1, 1)) * 9e5 - rate * 6e4, -1.6e5, 1.6e5);
      this.twist(_t, m * dt);
    }
    const fold = this.fold, over = Math.abs(fold) - 1.25;
    if (over > 0) {
      _t.set(0, 1, 0).applyQuaternion(this.tractor.quat);
      const wa = a.angvel(), wb = b.angvel(), rate = (wb.x - wa.x) * _t.x + (wb.y - wa.y) * _t.y + (wb.z - wa.z) * _t.z;
      this.twist(_t, clamp(-Math.sign(-fold) * over * 1.2e6 - rate * 5e4, -2.5e5, 2.5e5) * dt);
    }
  }
  twist(axis, k) {
    this.body.applyTorqueImpulse({ x: axis.x * k, y: axis.y * k, z: axis.z * k }, true);
    this.tractor.body.applyTorqueImpulse({ x: -axis.x * k, y: -axis.y * k, z: -axis.z * k }, true);
  }

  toBed(p, out) {
    this.toLocal(p, out);
    out.x -= this.drop * this.spec.hinge[0];
    out.y -= this.spec.hinge[1];
    return out.applyQuaternion(_q2.setFromAxisAngle(Z, this.drop * this.tilt));
  }
  inBed(p) {
    const b = this.toBed(p, _r), B = this.spec.bed, x = b.x + this.drop * this.spec.hinge[0], y = b.y + this.spec.hinge[1];
    return Math.abs(x) < B.x + 0.12 && b.z > B.z0 - 0.1 && b.z < B.z1 + 0.2 && y > B.y0 - 0.2 && y < this.sideTop + 1.8;
  }

  setTilt(dir, dt) {
    const was = this.tilt;
    this.tilt = clamp(this.tilt + dir * (dir > 0 ? 0.17 : 0.28) * dt, 0, 0.9);
    const gate = clamp((this.tilt - 0.04) * 5, 0, 1.9);
    if (this.tilt === was && gate === this.gate) return;
    this.gate = gate;
    this.pose();
  }
  pose() {
    const { drop, gate, spec } = this, open = drop > 0 ? 'left' : 'right';
    _q2.setFromAxisAngle(Z, -drop * this.tilt); // the far side rises
    for (const b of this.bed) {
      _p.copy(b.at);
      _q.copy(_q2);
      if (b.tag === open) { // the side hangs from its top edge and swings out
        _p.y += b.hy - Math.cos(gate) * b.hy;
        _p.x += drop * Math.sin(gate) * b.hy;
        _q.setFromAxisAngle(Z, drop * gate).premultiply(_q2);
        b.c.setSensor(gate > 0.3);
      }
      _p.applyQuaternion(_q2);
      b.c.setTranslationWrtParent({ x: _p.x + drop * spec.hinge[0], y: _p.y + spec.hinge[1], z: _p.z });
      b.c.setRotationWrtParent(_q);
    }
  }

  /** The trailer has no engine. It rolls, and it brakes when the tractor does. */
  step(dt, env) {
    this.sync();
    this.measure(dt);
    const brake = this.dead ? 0 : this.tractor.hand ? 1 : this.tractor.pedal || 0;
    this.roll(dt, env, { perWheel: 0, brakeT: brake * 11500 * this.spec.brake * (1 + 0.15 * this.up.brakes), handT: 0, brake, w: 0, n: 0 });
    this.couple(dt);
  }
}
