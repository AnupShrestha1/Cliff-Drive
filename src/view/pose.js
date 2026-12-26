import { Vector3, Quaternion } from 'three';

/** Remembers the last two physics positions of a thing so the picture can glide between them. */
export class Pose {
  constructor() { this.p0 = new Vector3(); this.p1 = new Vector3(); this.q0 = new Quaternion(); this.q1 = new Quaternion(); this.set = false; }
  push(t, r) {
    if (this.set) { this.p0.copy(this.p1); this.q0.copy(this.q1); }
    this.p1.set(t.x, t.y, t.z);
    this.q1.set(r.x, r.y, r.z, r.w);
    if (!this.set) { this.p0.copy(this.p1); this.q0.copy(this.q1); this.set = true; }
  }
  read(a, p, q) { p.lerpVectors(this.p0, this.p1, a); q.slerpQuaternions(this.q0, this.q1, a); }
}
