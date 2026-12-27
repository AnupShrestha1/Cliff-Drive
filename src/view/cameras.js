import * as THREE from 'three';
import { clamp, smooth } from '../sim/noise.js';

export const VIEWS = ['chase', 'far', 'cabin', 'wheel', 'cliff'];
const v = () => new THREE.Vector3();
const _f = v(), _r = v(), _u = v(), _t = v(), _w = v();
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/** All the ways of watching the truck. */
export class CameraRig {
  constructor(cam, mirrors) {
    this.cam = cam; this.mirrors = mirrors;
    this.view = 'chase';
    this.at = v(); this.look = v(); this.yaw = 0; this.fresh = true;
    this.orbit = { x: 0, y: 0, hold: 0 };
    this.shake = 0; this.t = 0; this.fov = 52;
    this.head = new THREE.Quaternion();
    this.fall = null;
    this.show = null;
  }
  cut() { this.fresh = true; this.fall = null; }
  next() { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; this.fresh = true; this.orbit.x = this.orbit.y = 0; return this.view; }
  drag(dx, dy) { this.orbit.x = clamp(this.orbit.x - dx * 0.005, -2.6, 2.6); this.orbit.y = clamp(this.orbit.y + dy * 0.004, -0.5, 0.9); this.orbit.hold = 2.2; }

  update(dt, tv, sim) {
    const { cam } = this, root = tv.root, track = sim.track, truck = sim.truck, portrait = cam.aspect < 1;
    this.t += dt;
    this.shake *= Math.exp(-5 * dt);
    if ((this.orbit.hold -= dt) < 0) { const k = ease(2.2, dt); this.orbit.x -= this.orbit.x * k; this.orbit.y -= this.orbit.y * k; }
    _f.set(0, 0, 1).applyQuaternion(root.quaternion);
    _u.set(0, 1, 0).applyQuaternion(root.quaternion);
    const p = root.position, wide = portrait ? 1.32 : 1, tr = tv.trailer; // with a trailer everything steps back to fit it in
    let fov = 52, k = this.fresh ? 1 : 0;
    if (this.show) { // standing by the road, admiring the truck
      const S = this.show, yaw = track.yaw(clamp(p.z, 0, track.length)), a = yaw + track.side * -(S.angle ?? 0.62) + this.orbit.x + Math.sin(this.t * 0.14) * 0.06;
      const far = (S.far ?? 10.5) * (tr ? 1.42 : 1) * (portrait ? clamp(1 / cam.aspect, 1.35, 2.2) : clamp(1.62 / cam.aspect, 1, 1.35));
      _t.set(p.x + Math.sin(a) * far, p.y + (S.high ?? 2.1) + this.orbit.y * 5, p.z + Math.cos(a) * far);
      _r.set(Math.cos(a), 0, -Math.sin(a));
      _w.copy(p).addScaledVector(_r, portrait ? 0 : (S.shift ?? 0) * (tr ? 1.3 : 1));
      if (tr) { const back = _u.set(0, 0, tr.spec.rear * 0.45).applyQuaternion(tr.root.quaternion); _w.add(back); _t.add(back); } _w.y += portrait ? S.lowTall ?? 1.0 : S.low ?? 1.35;
      const e = k || ease(3, dt);
      this.at.lerp(_t, e); this.look.lerp(_w, e);
      cam.up.set(0, 1, 0);
      this.fov += (44 - this.fov) * (k || ease(4, dt));
      this.fresh = false;
      return this.finish(dt);
    }
    if (sim.state === 'fallen') { this.watchFall(dt, p, sim); return this.finish(dt); }
    if (this.view === 'cabin') {
      // In the driver's seat, inside the truck's own cab. Only the truck turns the view, never the steering; dragging looks round for a moment.
      const eye = tv.eye;
      this.at.copy(eye.at).applyQuaternion(root.quaternion).add(p);
      if (k) this.head.copy(root.quaternion); else this.head.slerp(root.quaternion, ease(16, dt)); // the neck takes the rattle out
      fov = portrait ? 80 : Math.min(eye.fov, (2 * Math.atan(1.3 / cam.aspect) * 180) / Math.PI); // a very wide screen would bend the cab out of shape
      const tip = Math.min(eye.tip, (fov * Math.PI) / 360 - eye.low) - this.orbit.y * 0.8, turn = this.orbit.x * 0.55, flat = Math.cos(tip);
      this.look.copy(this.at).add(_t.set(Math.sin(turn) * flat, Math.sin(tip), Math.cos(turn) * flat).applyQuaternion(this.head));
      cam.up.set(0, 1, 0).applyQuaternion(this.head);
    } else if (this.view === 'wheel') {
      const s = -track.side;
      if (tr) { // rides behind the trailer's outer wheels, the ones that cut the corner
        _t.set(s * 2.25, 1.15, tr.spec.back - 1.6).applyQuaternion(tr.root.quaternion).add(tr.root.position);
        _w.set(s * 1.25, 0.45, -1).applyQuaternion(tr.root.quaternion).add(tr.root.position);
      } else {
        _t.set(s * 2.15, 0.95, -4.7).applyQuaternion(root.quaternion).add(p);
        _w.set(s * 1.2, 0.35, 2.2).applyQuaternion(root.quaternion).add(p);
      }
      const e = k || ease(12, dt);
      this.at.lerp(_t, e); this.look.lerp(_w, e);
      cam.up.set(0, 1, 0);
      fov = portrait ? 72 : 56;
    } else if (this.view === 'cliff') {
      const z = p.z + 5, yaw = track.yaw(clamp(z, 0, track.length));
      _r.set(-track.side * Math.cos(yaw), 0, track.side * Math.sin(yaw));
      _t.copy(p).addScaledVector(_r, (tr ? 19 : 15) * wide + this.orbit.y * 10);
      _t.x += Math.sin(yaw) * (7 + this.orbit.x * 8); _t.z += Math.cos(yaw) * (7 + this.orbit.x * 8);
      _t.y += 2.6 + this.orbit.y * 8;
      _w.copy(p).addScaledVector(_f, tr ? -2 : 2); _w.y += 0.6;
      const e = k || ease(2.4, dt);
      this.at.lerp(_t, e); this.look.lerp(_w, k || ease(5, dt));
      cam.up.set(0, 1, 0);
      fov = 48;
    } else {
      // chase: hangs back, looks a little over the edge, rises when there is a load to tip. far: the same from almost twice as far back
      if (tr) _f.add(_t.set(0, 0, 1).applyQuaternion(tr.root.quaternion)).normalize();
      const want = Math.atan2(_f.x, _f.z);
      let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw = this.fresh ? want : this.yaw + d * ease(2.6, dt);
      const yard = smooth(track.yard0 - 6, track.yard0 + 6, p.z), a = this.yaw + this.orbit.x + Math.PI;
      const far = this.view === 'far', near = (10.4 + yard * 2 + truck.spec.front - 3.95 + (tr ? 4.6 : 0)) * wide;
      let dist = near, high = 4.5 + (tr ? 1.3 : 0) + yard * 2.6 + this.orbit.y * 7 + (portrait ? 1.6 : 0);
      if (far) {
        const more = 0.8 * this.sight(track, p, a, near, near * 1.8); // comes in closer where a bend would put the mountain in between
        dist += near * more; high += 3.6 * more;
      }
      _t.set(p.x + Math.sin(a) * dist, p.y + high, p.z + Math.cos(a) * dist);
      const clampZ = clamp(_t.z, -20, track.length + 20), room = track.halfWall(clampZ) - 0.35, u = track.uAt(_t.x, clampZ);
      if (u > room && yard < 0.5) _t.x = track.roadPoint(room, clampZ, _w).x; // the mountain is in the way
      const floor = Math.abs(track.uAt(_t.x, clampZ)) < 14 && u > -track.halfDrop(clampZ) ? track.hy(clampZ) + 1.4 : -1e9;
      _t.y = Math.max(_t.y, floor);
      const roof = Math.max(track.zoneSum('overhang', clampZ, 9), track.zoneSum('overhang', p.z, 6)); // rock overhead: duck under it
      if (roof > 0) _t.y += (Math.min(_t.y, track.hy(clampZ) + 3.6) - _t.y) * Math.min(1, roof);
      _w.copy(p); _w.x += Math.sin(this.yaw) * 4.6; _w.z += Math.cos(this.yaw) * 4.6; _w.y += _f.y * 4 + 1.15;
      const e = k || ease(6.5, dt);
      this.at.lerp(_t, e); this.look.lerp(_w, k || ease(9, dt));
      cam.up.set(0, 1, 0);
      fov = (portrait ? 66 : 53) + Math.min(6, Math.abs(truck.speed) * 0.5);
    }
    this.fov += (fov - this.fov) * (k || ease(5, dt));
    this.fresh = false;
    this.finish(dt);
  }

  /** How much of the way from `near` to `most` metres back, 0 to 1, the truck can still be seen past the mountain. */
  sight(track, p, a, near, most) {
    for (let d = near * 0.5; d <= most; d += 0.8) {
      const z = clamp(p.z + Math.cos(a) * d, -20, track.length + 20);
      if (track.inYard(z) < 0.5 && track.uAt(p.x + Math.sin(a) * d, z) > track.halfWall(z) + 0.2) return clamp((d - 0.8 - near) / (most - near), 0, 1);
    }
    return 1;
  }

  /** A fall is watched from the cliff: first from where it left the road, then from further down. */
  watchFall(dt, p, sim) {
    const { track } = sim;
    if (!this.fall) this.fall = { t: 0, shot: -1 };
    const F = this.fall;
    F.t += dt;
    const z = clamp(p.z, 4, track.length - 4), drop = track.hy(z) - p.y, shot = F.t > 5.2 && drop > 22 ? 2 : F.t > 1.1 && drop > 5 ? 1 : 0;
    if (shot !== F.shot) {
      F.shot = shot;
      const yaw = track.yaw(z), out = -track.side;
      if (shot === 1) this.at.set(p.x + out * 17 * Math.cos(yaw) + Math.sin(yaw) * 13, p.y - 7, p.z - out * 17 * Math.sin(yaw) + Math.cos(yaw) * 13);
      if (shot === 2) this.at.set(p.x + out * 21, p.y - 2, p.z - 15);
      if (shot > 0) this.look.copy(p);
    }
    if (shot === 0) { // swing out over the drop so the truck stays in sight as it goes
      const yaw = track.yaw(z), out = -track.side;
      _t.set(p.x + out * 8 * Math.cos(yaw) - Math.sin(yaw) * 9, p.y + 5.5, p.z - out * 8 * Math.sin(yaw) - Math.cos(yaw) * 9);
      this.at.lerp(_t, ease(2.6, dt));
    }
    const d = this.at.distanceTo(p);
    if (shot > 0) { // drift along with it, never closer than a truck's length
      this.at.y += (p.y + 3.5 - this.at.y) * ease(0.75, dt);
      if (d > 30) this.at.lerp(p, ease(0.5, dt));
      else if (d < 11) this.at.addScaledVector(_t.copy(this.at).sub(p).normalize(), (11 - d) * ease(4, dt));
    }
    this.look.lerp(p, ease(8, dt));
    this.cam.up.set(0, 1, 0);
    this.fov += (clamp(66 - d * 0.7, 40, 62) - this.fov) * ease(2, dt);
  }

  finish() {
    const { cam } = this, s = this.shake, t = this.t;
    cam.position.copy(this.at);
    if (s > 0.002) cam.position.add(_t.set(Math.sin(t * 61) * s, Math.sin(t * 73 + 1) * s, Math.sin(t * 57 + 2) * s * 0.6));
    cam.lookAt(this.look);
    if (Math.abs(cam.fov - this.fov) > 0.02) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  /** The wing mirrors, drop side first: down along each flank to the back wheels and the ground beside them. */
  aimMirrors(tv, side) { this.aimMirror(this.mirrors[0], tv, -side); this.aimMirror(this.mirrors[1], tv, side); }
  aimMirror(m, tv, s) {
    const q = tv.root.quaternion, p = tv.root.position;
    m.position.set(s * 2.05, 2.3, tv.spec.mirror[2] - 0.2).applyQuaternion(q).add(p);
    m.up.set(0, 1, 0).applyQuaternion(q);
    const tr = tv.trailer;
    if (tr) _t.set(s * 1.3, 0.35, tr.spec.rear).applyQuaternion(tr.root.quaternion).add(tr.root.position); // follows the trailer's wheels round the bend
    else _t.set(s * 1.45, 0.1, -2.6).applyQuaternion(q).add(p);
    m.lookAt(_t);
    m.fov = tr ? 36 : 44;
    m.updateProjectionMatrix();
  }
}
