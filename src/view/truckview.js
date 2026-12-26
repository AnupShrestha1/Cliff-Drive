import * as THREE from 'three';
import { A } from './assets.js';
import { DIM } from '../sim/truck.js';
import { Pose } from './pose.js';

const AREA = { cab: [0, 1290, 484, 368], body: [492, 1290, 484, 368] }; // painted areas of the truck's texture
export const PAINTS = [
  { id: 'marigold', name: 'Marigold', cab: null, body: null, cost: 0 },
  { id: 'chilli', name: 'Red Chilli', cab: '#c8281d', body: '#e0a21a', cost: 1500 },
  { id: 'peacock', name: 'Peacock', cab: '#1467a8', body: '#1c8f6d', cost: 2500 },
  { id: 'rani', name: 'Rani Pink', cab: '#c92f7c', body: '#4b3aa0', cost: 3500 },
  { id: 'parrot', name: 'Parrot', cab: '#3f9a2c', body: '#d2452a', cost: 4500 },
];
const TRAFFIC = [null, ['#b5231c', '#8f1f1a'], ['#2a69ad', '#d8a226'], ['#d9d3c4', '#2f7f57']];

const cache = new Map();
/** Repaints the bodywork by changing hue only, so the wear, rust and shading in the texture survive. */
export function repaint(map, areas, scale = 1, key = '') {
  const id = map.uuid + key;
  if (cache.has(id)) return cache.get(id);
  const im = map.image, c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  for (const [[x, y, w, h], color] of areas) {
    if (!color) continue;
    const l = new THREE.Color(color).getHSL({}).l;
    const r = [x * scale, y * scale, w * scale, h * scale];
    g.globalCompositeOperation = 'color';
    g.fillStyle = color;
    g.fillRect(...r);
    if (l < 0.42) { g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(${[0, 0, 0].map(() => Math.round(120 + l * 320)).join()},1)`; g.fillRect(...r); }
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = map.wrapS; t.wrapT = map.wrapT;
  cache.set(id, t);
  return t;
}

export function trafficTipper(paint) {
  const g = A.gltf.truck_low.scene.clone(true), col = TRAFFIC[paint % TRAFFIC.length];
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (!col) return;
    o.material = [].concat(o.material).map((m) => {
      if (!m.name.startsWith('Paint') || !m.map) return m;
      const n = m.clone();
      n.map = repaint(m.map, [[AREA.cab, col[0]], [AREA.body, col[1]]], m.map.image.width / 2048, 't' + paint);
      return n;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
  return g;
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4();

/** The player's truck: draws whatever state the physics is in, plus dents, lamps and lost parts. */
export class TruckView {
  constructor(paint = 0, sides = 0) {
    const root = (this.root = new THREE.Group());
    const src = A.gltf.truck.scene.clone(true);
    root.add(src);
    this.n = {};
    this.mats = {};
    const mats = new Map();
    src.traverse((o) => {
      if (o.name) this.n[o.name] = o;
      if (!o.isMesh) return;
      const one = (m) => {
        if (!mats.has(m)) {
          const c = m.clone();
          if (c.map) c.map.anisotropy = 8;
          mats.set(m, c);
          this.mats[m.name] = c;
        }
        return mats.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      const glass = [].concat(o.material).some((m) => m.name === 'Glass');
      o.castShadow = !glass;
      o.receiveShadow = !glass;
    });
    this.mats.Glass.depthWrite = false;
    this.mats.Glass.roughness = 0.08;
    this.mats.Glass.opacity = 0.2;
    this.setPaint(paint);
    // brake, reverse and head lamps glow through their own material
    for (const [k, c] of [['Lamp_Head', '#ffe9bd'], ['Lamp_Brake', '#ff2413'], ['Lamp_Reverse', '#ffffff'], ['Lamp_Indicator', '#ff9414']]) this.mats[k].emissive.set(c);
    this.ram = this.n.Ram;
    const box = new THREE.Box3().setFromObject(this.ram.isMesh ? this.ram : this.ram.children[0] || this.ram);
    this.ramLen = Math.max(0.3, box.max.y - this.ram.position.y);
    this.ramTop = new THREE.Vector3(0, box.max.y - DIM.hingeY, this.ram.position.z - DIM.hingeZ);
    this.wheelBase = this.n.SteeringWheel.quaternion.clone();
    this.pose = new Pose();
    this.w = null;
    this.tilt = this.gate = this.steer = 0;
    this.lost = new Map();
    this.jolt = 0;
    // headlights
    this.head = new THREE.SpotLight('#ffe6b8', 0, 85, 0.62, 0.55, 1.35);
    this.head.position.set(0, 1.5, 4);
    this.head.target.position.set(0, -0.6, 22);
    // light thrown back by the road, and the red glow behind
    this.bounce = new THREE.PointLight('#ffdfae', 0, 30, 1.5);
    this.bounce.position.set(0, 2.2, 10);
    this.tail = new THREE.PointLight('#ff3b20', 0, 14, 1.6);
    this.tail.position.set(0, 1.6, -5.2);
    root.add(this.head, this.head.target, this.bounce, this.tail);
    if (sides) this.raiseSides(sides);
  }

  setPaint(i) {
    const p = PAINTS[i] || PAINTS[0];
    for (const k of ['Paint_Cab', 'Paint_Body']) {
      const m = this.mats[k];
      this.base ||= {};
      this.base[k] ||= m.map;
      m.map = p.cab ? repaint(this.base[k], [[AREA.cab, p.cab], [AREA.body, p.body]], this.base[k].image.width / 2048, p.id) : this.base[k];
    }
  }

  /** Extra planks on top of the bed sides, one row for each upgrade. */
  raiseSides(n) {
    const mat = new THREE.MeshStandardMaterial({ map: A.tex.wood || null, color: '#a87842', roughness: 0.85 });
    const B = DIM.bed, h = 0.18, len = B.z1 - B.z0;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 0.025, len - 0.1), mat);
      b.position.set(s * (B.x + 0.05), B.y1 + 0.06 + h * (i + 0.5) - DIM.hingeY, (B.z0 + B.z1) / 2 - DIM.hingeZ);
      b.castShadow = b.receiveShadow = true;
      this.n.TipperBody.add(b);
    }
    for (const s of [-1, 1]) for (const z of [B.z0 + 0.4, (B.z0 + B.z1) / 2, B.z1 - 0.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, h * n + 0.12, 0.09), this.mats.Steel);
      post.position.set(s * (B.x + 0.1), B.y1 + (h * n) / 2 - DIM.hingeY + 0.03, z - DIM.hingeZ);
      this.n.TipperBody.add(post);
    }
  }

  snap(truck) {
    this.pose.push(truck.pos, truck.quat);
    this.w0 = this.w;
    this.w = truck.wheels.map((q) => ({ y: q.yc, a: q.spin, on: q.on }));
    this.w0 ||= this.w;
    this.s0 = this.s1 || { tilt: truck.tilt, gate: truck.gate, steer: truck.steer };
    this.s1 = { tilt: truck.tilt, gate: truck.gate, steer: truck.steer };
  }

  update(a, truck, { braking = false, lights = false, time = 0, hazard = false } = {}) {
    this.pose.read(a, this.root.position, this.root.quaternion);
    const mix = (k) => this.s0[k] + (this.s1[k] - this.s0[k]) * a;
    const steer = mix('steer');
    truck.wheels.forEach((q, i) => {
      const node = this.n['Wheel_' + q.name];
      if (!q.on) { node.visible = false; return; }
      const y = this.w0[i].y + (this.w[i].y - this.w0[i].y) * a, r = this.w0[i].a + (this.w[i].a - this.w0[i].a) * a;
      node.position.y = y;
      node.quaternion.setFromAxisAngle(Y, q.steer * steer).multiply(_q.setFromAxisAngle(X, r));
    });
    const tilt = mix('tilt');
    this.n.TipperBody.rotation.x = -tilt;
    this.n.Tailgate.rotation.x = mix('gate');
    _p.copy(this.ramTop).applyAxisAngle(X, -tilt);
    _p.y += DIM.hingeY; _p.z += DIM.hingeZ;
    _d.copy(_p).sub(this.ram.position);
    this.ram.scale.y = _d.length() / this.ramLen;
    this.ram.quaternion.setFromUnitVectors(Y, _d.normalize());
    this.n.SteeringWheel.quaternion.copy(this.wheelBase).multiply(_q.setFromAxisAngle(Y, steer * 5.2));
    // a diesel at idle shakes its cab
    const shake = truck.dead ? 0 : 0.0016 + 0.0012 * truck.throttle;
    this.n.Cab.rotation.z = Math.sin(time * 71) * shake * 0.4;
    const M = this.mats;
    M.Lamp_Brake.emissiveIntensity = braking ? 3.4 : lights ? 0.7 : 0.12;
    M.Lamp_Reverse.emissiveIntensity = truck.gear < 0 ? 2.2 : 0.08;
    M.Lamp_Head.emissiveIntensity = lights ? 3.2 : 0.1;
    M.Lamp_Indicator.emissiveIntensity = hazard && time % 0.8 < 0.4 ? 3 : 0.15;
    this.head.intensity = lights ? 760 : 0;
    this.bounce.intensity = lights ? 46 : 0;
    this.tail.intensity = lights ? (braking ? 9 : 2.6) : 0;
  }

  /** Crumples the bodywork around a blow. `local` and `dir` are in truck space. */
  dent(local, dir, dv) {
    const R = Math.min(1.3, 0.45 + dv * 0.16), depth = Math.min(0.34, dv * 0.055);
    this.root.updateMatrixWorld(true);
    for (const name of ['Cab', 'Bumper', 'TipperBody', 'Tailgate', 'Door_L', 'Door_R', 'Mirror_L', 'Mirror_R', 'Chassis']) {
      const node = this.n[name];
      if (!node || !node.visible) continue;
      node.traverse((o) => {
        if (!o.isMesh || (o !== node && o.name in this.n && o.name !== name)) return;
        _m.copy(this.root.matrixWorld).invert().multiply(o.matrixWorld);
        const inv = _m.clone().invert(), at = _p.copy(local).applyMatrix4(inv), push = _d.copy(dir).transformDirection(inv);
        const g = o.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        if (at.distanceTo(g.boundingSphere.center) > g.boundingSphere.radius + R) return;
        if (!o.userData.own) { o.geometry = g.clone(); o.userData.own = true; }
        const pos = o.geometry.attributes.position;
        let any = false;
        for (let i = 0; i < pos.count; i++) {
          _v.fromBufferAttribute(pos, i);
          const d = _v.distanceTo(at);
          if (d > R) continue;
          const k = (1 - d / R) ** 2, j = 0.75 + 0.5 * Math.abs(Math.sin(_v.x * 23 + _v.y * 31 + _v.z * 17));
          _v.addScaledVector(push, depth * k * j);
          pos.setXYZ(i, _v.x, _v.y, _v.z);
          any = true;
        }
        if (any) pos.needsUpdate = true;
      });
    }
  }

  /** Takes a part off the truck and returns a free copy of it, centred the way its physics body is. */
  detach(name, at) {
    const node = this.n[name];
    if (!node) return null;
    const g = new THREE.Group(), c = node.clone(true);
    c.position.copy(node.position).sub(_p.set(at.x, at.y, at.z));
    if (name.startsWith('Wheel')) { c.position.set(0, 0, 0); }
    c.visible = true;
    g.add(c);
    node.visible = false;
    return g;
  }

  smashGlass() { this.n.Glass.visible = false; }

  dispose() {
    this.root.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); });
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
