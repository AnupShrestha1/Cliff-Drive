import * as THREE from 'three';
import { A } from './assets.js';
import { COUPLING } from '../sim/trucks.js';
import { TruckView } from './truckview.js';
import { Pose } from './pose.js';
import { PHONE } from '../device.js';
import { join } from './onepiece.js';
import { layers, markParts, pieces } from './dents.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _d = new THREE.Vector3();

/**
 * The side-tipping trailer. Its fifth-wheel plate rides on the tractor, everything else on the trailer.
 * The model has no pictures of its own: it wears its truck's materials, so paint, wear and lamps always match.
 */
export class TrailerView {
  constructor(tractor, sides, spec) {
    this.spec = spec;
    markParts(A.gltf[spec.model]);
    if (PHONE) join(A.gltf[spec.model], tractor.mats);
    const root = (this.root = new THREE.Group()), src = A.gltf[spec.model].scene.clone(true), mats = tractor.mats;
    root.add(src);
    this.n = {}; this.mats = mats;
    this.soft = ['TrailerBody', 'Side_L', 'Side_R', 'TrailerFrame'];
    src.traverse((o) => {
      if (o.name) this.n[o.name] = o;
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => mats[m.name]) : mats[o.material.name];
      o.castShadow = o.receiveShadow = true;
    });
    this.plate = this.n.FifthWheel;
    this.plate.position.set(0, COUPLING, tractor.spec.trailer.king);
    tractor.root.add(this.plate);
    const top = spec.bed.y0 - 0.08; // the rams push on the underside of the floor
    this.rams = [this.n.Ram_A, this.n.Ram_B].map((ram) => { const box = new THREE.Box3().setFromObject(ram); return { ram, len: Math.max(0.2, box.max.y - ram.position.y), top }; });
    for (const name of this.soft) if (this.n[name]) layers(pieces(this.n[name]));
    this.pose = new Pose();
    if (sides) this.raiseSides(sides);
  }

  /** Extra planks, one row for each upgrade. They swing out with the side they stand on. */
  raiseSides(n) {
    const mat = new THREE.MeshStandardMaterial({ map: A.tex.wood || null, color: '#a87842', roughness: 0.85 });
    const B = this.spec.bed, h = 0.18, len = B.z1 - B.z0, mid = (B.z0 + B.z1) / 2;
    for (const s of [-1, 1]) {
      const g = new THREE.Group(), side = s > 0 ? this.n.Side_L : this.n.Side_R;
      for (let i = 0; i < n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 0.025, len - 0.1), mat); b.position.set(s * (B.x + 0.05), B.y1 + 0.06 + h * (i + 0.5), mid); g.add(b); }
      for (const z of [B.z0 + 0.4, B.z0 + len * 0.35, B.z0 + len * 0.65, B.z1 - 0.4]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, h * n + 0.12, 0.09), this.mats.Steel); post.position.set(s * (B.x + 0.1), B.y1 + (h * n) / 2 + 0.03, z); g.add(post); }
      g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      g.position.copy(side.position).add(this.n.TrailerBody.position).negate();
      side.add(g);
    }
  }

  snap(t) {
    this.pose.push(t.pos, t.quat);
    this.w0 = this.w;
    this.w = t.wheels.map((q) => ({ y: q.yc, a: q.spin }));
    this.w0 ||= this.w;
    this.s0 = this.s1 || { tilt: t.tilt, gate: t.gate };
    this.s1 = { tilt: t.tilt, gate: t.gate };
  }

  update(a, t) {
    this.pose.read(a, this.root.position, this.root.quaternion);
    t.wheels.forEach((q, i) => {
      const node = this.n['Wheel_' + q.name];
      if (!q.on) { node.visible = false; return; }
      node.position.y = this.w0[i].y + (this.w[i].y - this.w0[i].y) * a;
      node.quaternion.setFromAxisAngle(X, this.w0[i].a + (this.w[i].a - this.w0[i].a) * a);
    });
    const mix = (k) => this.s0[k] + (this.s1[k] - this.s0[k]) * a, tilt = mix('tilt'), [hx, hy] = this.spec.hinge, s = t.drop, body = this.n.TrailerBody;
    _q.setFromAxisAngle(Z, -s * tilt);
    body.quaternion.copy(_q);
    body.position.set(-s * hx, 0, 0).applyQuaternion(_q); // turned about the lower edge, not about its own middle
    body.position.x += s * hx; body.position.y += hy;
    this.n.Side_L.rotation.z = s > 0 ? mix('gate') : 0;
    this.n.Side_R.rotation.z = s < 0 ? -mix('gate') : 0;
    for (const { ram, len, top } of this.rams) {
      _p.set(-s * hx, top - hy, 0).applyQuaternion(_q);
      _d.set(_p.x + s * hx, _p.y + hy - ram.position.y, 0);
      ram.scale.y = _d.length() / len;
      ram.quaternion.setFromUnitVectors(Y, _d.normalize());
    }
  }

  dent(...a) { TruckView.prototype.dent.apply(this, a); }
  detach(...a) { return TruckView.prototype.detach.apply(this, a); }
  dispose() {
    this.plate.removeFromParent();
    this.root.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); });
  }
}
