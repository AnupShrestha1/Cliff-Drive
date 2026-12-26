import { Vector3, Quaternion } from 'three';
import { clamp } from './noise.js';

/*
 * The tipper: one rigid body on six sprung wheels.
 * Local axes: +Z forward, +Y up, +X the truck's left. Origin on the ground, as in the Blender model.
 */
export const DIM = {
  R: 0.52,
  hingeZ: -3.35, hingeY: 1.15,
  bed: { z0: -3.7, z1: 1.3, x: 1.13, y0: 1.35, y1: 2.45 },
  front: 3.95, back: -3.8, halfW: 1.25,
};
export const WHEELS = [
  { name: 'FL', x: 1.02, z: 2.6, steer: 1, drive: 0, k: 2.3e5, c: 1.9e4, w: 0.11 },
  { name: 'FR', x: -1.02, z: 2.6, steer: 1, drive: 0, k: 2.3e5, c: 1.9e4, w: 0.11 },
  { name: 'R1L', x: 0.92, z: -1.28, steer: 0, drive: 1, k: 3.9e5, c: 2.3e4, w: 0.27 },
  { name: 'R1R', x: -0.92, z: -1.28, steer: 0, drive: 1, k: 3.9e5, c: 2.3e4, w: 0.27 },
  { name: 'R2L', x: 0.92, z: -2.65, steer: 0, drive: 1, k: 3.9e5, c: 2.3e4, w: 0.27 },
  { name: 'R2R', x: -0.92, z: -2.65, steer: 0, drive: 1, k: 3.9e5, c: 2.3e4, w: 0.27 },
];
const MASS = 9000, COM = new Vector3(0, 1.02, 0.5);
const GEARS = [39, 24.5, 15.5, 10.2, 7.2], REVERSE = 34;
const RAY_TOP = 1.3, BUMP = 0.17, DROOP = 0.14;
const FORE = [0, 0.3, -0.3].map((dz) => ({ dz, up: Math.sqrt(DIM.R * DIM.R - dz * dz) }));

const v = () => new Vector3();
const _p2 = new Vector3();
const _p = v(), _o = v(), _up = v(), _n = v(), _h = v(), _f = v(), _s = v(), _vel = v(), _imp = v(), _r = v(), _down = v();
const _q = new Quaternion(), _q2 = new Quaternion();
const X = new Vector3(1, 0, 0);

const staticLoad = (i) => (i < 2 ? 2430 : 1035) * 9.81;

export class Truck {
  constructor(R, world, up = {}) {
    this.R = R;
    this.world = world;
    this.up = { engine: 0, brakes: 0, tyres: 0, springs: 0, sides: 0, ...up };
    const desc = R.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(MASS, COM, { x: 46000, y: 47000, z: 11500 }, { x: 0, y: 0, z: 0, w: 1 })
      .setAngularDamping(0.12).setLinearDamping(0.01).setCanSleep(false);
    this.body = world.createRigidBody(desc);
    this.pos = v();
    this.quat = new Quaternion();
    this.vel = v();
    this.realVel = v();
    this.realAng = v();
    this.wheels = WHEELS.map((w, i) => ({ ...w, i, yc: DIM.R, omega: 0, spin: 0, dx: 0, dy: 0, load: 0, contact: false, slip: 0, on: true, F0: staticLoad(i), point: v(), other: null }));
    this.steer = 0;
    this.gear = 1;
    this.shift = 0;
    this.rpm = 650;
    this.tilt = 0; // bed angle, radians
    this.speed = 0;
    this.damage = 0;
    this.gate = 0; // tailgate swing, radians
    this.makeColliders();
  }

  makeColliders() {
    const { R, world, body } = this, B = DIM.bed;
    const add = (hx, hy, hz, x, y, z, tag, fr = 0.45) => {
      const c = world.createCollider(
        R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setDensity(0).setFriction(fr).setCollisionGroups(0x0001ffff).setRestitution(0.05)
          .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(45000), body);
      c.tag = tag;
      return c;
    };
    this.parts = {
      frame: add(0.5, 0.2, 3.6, 0, 0.92, 0, 'frame', 0.35),
      cab: add(1.2, 0.95, 1.05, 0, 1.95, 2.85, 'cab'),
      nose: add(1.2, 0.28, 0.35, 0, 0.75, 3.55, 'nose'),
    };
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
      return { tag, c, at: new Vector3(x, y - DIM.hingeY, z - DIM.hingeZ), hy };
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
    out.y -= DIM.hingeY;
    out.z -= DIM.hingeZ;
    return out.applyQuaternion(_q2.setFromAxisAngle(X, this.tilt));
  }
  inBed(p) {
    const b = this.toBed(p, _r), B = DIM.bed;
    return Math.abs(b.x) < B.x + 0.1 && b.z + DIM.hingeZ > B.z0 - 0.05 && b.z + DIM.hingeZ < B.z1 + 0.35 && b.y + DIM.hingeY > B.y0 - 0.2 && b.y + DIM.hingeY < this.sideTop + 1.1;
  }

  setTilt(dir, dt) {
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
      b.c.setTranslationWrtParent({ x: _p.x, y: _p.y + DIM.hingeY, z: _p.z + DIM.hingeZ });
      b.c.setRotationWrtParent(_q);
    }
  }

  engineTorque(rpm) {
    const peak = 860 * (1 + 0.16 * this.up.engine);
    return peak * clamp(1.05 - ((rpm - 1500) / 1700) ** 2, 0.3, 1) * (rpm > 2550 ? 0 : 1);
  }

  /** input: { throttle 0..1, brake 0..1, steer -1..1 (+ = left), hand, } ; env.mu(z) gives grip. */
  step(input, dt, env) {
    this.sync();
    const { body, world, R } = this;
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
    const v0 = this.speed, av = Math.abs(v0);
    // steering rack slows down and narrows with speed
    const lim = 0.66 / (1 + av * 0.055);
    const want = clamp(input.steer, -1, 1) * lim;
    const rate = (Math.abs(want) < Math.abs(this.steer) ? 1.5 : 0.95) * dt;
    this.steer += clamp(want - this.steer, -rate, rate);

    // pedals: the brake pedal becomes reverse once the truck has stopped
    let throttle = input.throttle, brake = input.brake;
    if (throttle > 0.05 && this.gear < 0) { if (v0 < -0.4) { brake = throttle; throttle = 0; } else this.gear = 1; }
    else if (brake > 0.05 && this.gear > 0 && v0 < 0.35 && throttle < 0.05) {
      this.stopT = (this.stopT || 0) + dt;
      if (this.stopT > 0.22) this.gear = -1;
    } else if (brake < 0.05) this.stopT = 0;
    if (this.gear < 0 && brake > 0.05 && throttle < 0.05) { throttle = brake; brake = 0; }
    const idle = throttle < 0.05 && brake < 0.05;
    const hold = idle && (av < 0.6 || this.tilt > 0.03 || input.tip > 0);
    if (hold) brake = this.tilt > 0.03 ? 1 : 0.6; // holds itself on a hill and while tipping
    if (input.stop && !(this.gear > 0 && throttle > 0)) { brake = 1; throttle = 0; } // back wheels at the edge of the dump
    this.braking = brake > 0.1 && !(idle && av < 0.6);
    this.throttle = throttle;

    // gearbox
    let w = 0, n = 0;
    for (const q of this.wheels) if (q.drive && q.on) { w += q.omega; n++; }
    w = n ? w / n : 0;
    if (this.gear > 0) {
      const r = (Math.abs(w) * GEARS[this.gear - 1] * 60) / (2 * Math.PI);
      this.shift = Math.max(0, this.shift - dt);
      if (this.shift === 0) {
        if (r > 2150 && this.gear < GEARS.length && throttle > 0.05) { this.gear++; this.shift = 0.42; this.shifted = 1; }
        else if (r < 1050 && this.gear > 1) { this.gear--; this.shift = 0.3; this.shifted = 1; }
      }
    }
    const ratio = this.gear > 0 ? GEARS[this.gear - 1] : -REVERSE;
    const free = Math.abs((w * ratio * 60) / (2 * Math.PI));
    const target = Math.max(free, 650 + throttle * (av < 1.2 ? 750 : 0));
    this.rpm += (target - this.rpm) * Math.min(1, dt * 7);
    let T = throttle * this.engineTorque(this.rpm) * ratio * 0.88;
    if (this.shift > 0.12) T *= 0.15;
    if (this.gear < 0 && v0 < -3.2) T = 0;
    if (throttle < 0.05 && av > 0.8) T = -Math.sign(w) * 150 * Math.abs(ratio) * clamp(this.rpm / 1500, 0.4, 1.6); // engine braking
    if (this.dead) T = 0;
    const perWheel = n ? T / n : 0;
    const brakeT = brake * 11500 * (1 + 0.15 * this.up.brakes);

    _up.set(0, 1, 0).applyQuaternion(this.quat);
    _down.copy(_up).negate();
    let grounded = 0, slipMax = 0;
    const kUp = 1 + 0.09 * this.up.springs, cUp = 1 + 0.28 * this.up.springs;
    for (const q of this.wheels) {
      if (!q.on) { q.contact = false; q.load = 0; continue; }
      // feel for the ground with a few rays across the tyre
      let best = -1e9, hit = null;
      for (const side of [-1, 1]) for (const fo of FORE) {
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
      if (hit && best > DIM.R - DROOP) {
        // a tyre rolls up onto a sharp edge over a third of a metre; it does not teleport there
        this.toWorld(q.x, 0, q.z, _p2);
        const sink = -_vel.copy(_p2).sub(this.pos).cross(this.realAng).negate().add(this.realVel).dot(_up);
        const climb = (0.45 + 0.5 * Math.abs(this.speed) + Math.max(0, sink)) * dt;
        q.yc = Math.min(best, prev + climb, DIM.R + BUMP + 0.06);
        _n.set(hit.normal.x, hit.normal.y, hit.normal.z);
        if (_n.dot(_up) < 0.35) _n.copy(_up);
        const v1 = (q.yc - prev) / dt;
        const x = q.yc - DIM.R;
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
        const mu = env.mu(_p.z, q) * (1 + 0.06 * this.up.tyres);
        const k = 20 * Fz + 1, cd = 1.15 * Fz + 1, cap = mu * Fz, L = 0.36;
        let Fx = 0, Fy = 0;
        const h4 = dt / 4, I = 95;
        for (let i = 0; i < 4; i++) {
          const slip = q.omega * DIM.R - vx;
          const relax = Math.min(1 / h4, Math.max(Math.abs(vx), Math.abs(q.omega * DIM.R) * 0.5) / L + 1.2); // the constant lets a parked truck relax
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
          q.omega += ((perWheel * q.drive - fx * DIM.R) / I) * h4;
          // brakes and rolling drag can stop a wheel but never spin it backwards
          const drag = ((brakeT * (q.steer ? 0.8 : 1) + (input.hand && q.drive ? 9000 : 0) + Fz * (0.008 + env.drag(_p.z)) * DIM.R) / I) * h4;
          q.omega = Math.abs(q.omega) <= drag ? 0 : q.omega - Math.sign(q.omega) * drag;
        }
        // limited-slip: driven wheels pull each other along
        if (q.drive && n) q.omega += (w - q.omega) * 0.12;
        q.slip = Math.hypot(q.omega * DIM.R - vx, vy);
        slipMax = Math.max(slipMax, q.sliding ? q.slip : 0);
        _imp.copy(_n).multiplyScalar(Fz).addScaledVector(_f, Fx).addScaledVector(_s, Fy).multiplyScalar(dt);
        _p.addScaledVector(_up, 0.12); // tyres and springs give a little, which softens the lean
        body.applyImpulseAtPoint(_imp, _p, true);
      } else {
        q.yc += (DIM.R - DROOP - q.yc) * Math.min(1, dt * 9);
        q.contact = false;
        q.load = 0;
        q.other = null;
        q.dx = q.dy = 0;
        q.sliding = 0;
        q.slip = 0;
        q.omega += ((perWheel * q.drive) / 95) * dt;
        q.omega *= brake > 0.05 ? 0.8 : 0.995;
        q.omega = clamp(q.omega, -28, 28);
      }
      q.spin += q.omega * dt;
    }
    this.grounded = grounded;
    this.skid = slipMax;
  }
}
