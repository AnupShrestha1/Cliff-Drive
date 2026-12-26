import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stonePoints, STONE_SHAPES, roadPose } from '../sim/world.js';
import { rng, clamp } from '../sim/noise.js';
import { A } from './assets.js';
import { Pose } from './pose.js';
import { boxUV, rubbleMaterial } from './terrain.js';
import { trafficTipper, repaint } from './truckview.js';
import { CargoView } from './cargoview.js';
import { woodTexture, boardTexture, milestoneTexture, SLOGANS } from './paint.js';

let stoneGeo;
export function stoneShapes() {
  return (stoneGeo ||= Array.from({ length: STONE_SHAPES }, (_, i) => {
    const p = stonePoints(1, i), pts = [];
    for (let k = 0; k < p.length; k += 3) pts.push(new THREE.Vector3(p[k], p[k + 1], p[k + 2]));
    return boxUV(new ConvexGeometry(pts), 0.22);
  }));
}

const PAINT = { Bus: ['#2f6fb0', '#b8322a', '#2c8a5b', '#d98a1f'], Tanker: ['#c94f24', '#2f7a86', '#7a3f8f', '#3c6bb0'], Jeep: ['#5d6b3c', '#a63a28', '#d7d0bd', '#33566e'], Auto: [null, null, null, null] };
import { TRAFFIC_PAINT } from './trafficlayout.js';
const trafficAreas = Object.values(TRAFFIC_PAINT);

/** A vehicle of the given kind, from the modelled set, or a plain stand-in while that file is missing. */
function vehicle(kind, paint, h) {
  if (kind === 'tipper') return trafficTipper(paint);
  const name = kind[0].toUpperCase() + kind.slice(1), src = A.gltf.traffic?.scene.getObjectByName(name);
  if (!src) return new THREE.Mesh(new THREE.BoxGeometry(h[0] * 2, h[1] * 2, h[2] * 2).translate(0, h[1] + 0.15, 0), new THREE.MeshStandardMaterial({ color: PAINT[name][paint % 4] || '#e0b020', roughness: 0.6 }));
  const g = src.clone(true), col = PAINT[name]?.[paint % 4];
  g.position.set(0, 0, 0);
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (col && o.material.name === 'Paint' && o.material.map && trafficAreas) {
      o.material = o.material.clone();
      o.material.map = repaint(o.material.map, trafficAreas.map((a) => [a, col]), 1, name + paint);
    }
  });
  const w = new THREE.Group();
  w.add(g);
  return w;
}

const signMat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.1 });
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _o = {};
const UP = new THREE.Vector3(0, 1, 0);

export class Props {
  constructor(sim, theme, { low = false } = {}) {
    this.sim = sim;
    this.root = new THREE.Group();
    this.theme = theme;
    this.own = []; // textures to free
    const wood = woodTexture();
    this.wood = new THREE.MeshStandardMaterial({ map: wood, color: '#b89a78', roughness: 0.9 });
    this.dark = new THREE.MeshStandardMaterial({ map: wood, color: '#6d5238', roughness: 0.95 });
    this.post = new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.6, metalness: 0.4 });
    this.slabMat = new THREE.MeshStandardMaterial({ map: A.tex.rock, normalMap: A.tex.rock_n, color: new THREE.Color(theme.rock).lerp(new THREE.Color('#d8c9a8'), 0.4).multiplyScalar(1.12), roughness: 0.92 });
    this.stoneMat = rubbleMaterial({ rock: '#cfc6ba' });
    this.boulderMat = rubbleMaterial(theme);
    this.buildSlabs();
    this.buildBridges();
    this.cargo = sim.cargo.id === 'stones' ? null : new CargoView(sim, this.root);
    if (this.cargo) this.stones = this.stoneRef = []; else this.buildStones();
    this.buildTraffic();
    this.buildGoats();
    this.milestones = [];
    if (!sim.level.endless) { this.buildRoadside(); this.buildYard(); }
    this.loose = [];
    this.root.traverse((o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = true; o.receiveShadow = true; } });
  }

  buildSlabs() {
    this.slabs = this.sim.slabs.map((s, i) => {
      // a broken-edged shelf of rock with the same top as its collider
      const g = new THREE.BoxGeometry(s.h[0] * 2, s.h[1] * 2, s.h[2] * 2, 3, 2, 5).toNonIndexed(), p = g.attributes.position, r = (x, y, z) => { const q = Math.sin(x * 12.9 + y * 37.7 + z * 78.2 + i * 3.1) * 43758.5; return q - Math.floor(q) - 0.5; };
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), y = p.getY(k), z = p.getZ(k), low = (s.h[1] - y) / (2 * s.h[1]), e = Math.max(Math.abs(x) / s.h[0], Math.abs(z) / s.h[2]);
        p.setXYZ(k, x * (1 - low * 0.16) + r(x, y, z) * 0.09 * (low + (e > 0.99 ? 0.6 : 0)), y - low * r(z, x, y) * 0.22 - (e > 0.99 && low < 0.01 ? 0.02 + Math.abs(r(x, z, 1)) * 0.04 : 0), z * (1 - low * 0.1) + r(y, z, x) * 0.07 * low);
      }
      const m = new THREE.Mesh(boxUV(g, 0.16), this.slabMat);
      m.position.copy(s.p); m.quaternion.copy(s.q);
      this.root.add(m);
      // the crack that opens when weight sits on it
      const c = new THREE.Mesh(new THREE.PlaneGeometry(s.h[0] * 1.9, s.h[2] * 1.9).rotateX(-Math.PI / 2).translate(0, s.h[1] + 0.006, 0), crackMaterial());
      c.visible = false; c.userData.noShadow = true;
      m.add(c);
      return { s, m, c, pose: null };
    });
  }

  buildBridges() {
    const { sim } = this;
    if (!sim.planks.length) return;
    const g = new THREE.BoxGeometry(2, 2, 2);
    this.planks = new THREE.InstancedMesh(g, this.wood, sim.planks.length);
    this.planks.frustumCulled = false;
    const c = new THREE.Color();
    sim.planks.forEach((s, i) => {
      this.planks.setMatrixAt(i, _m.compose(s.p, s.q, _s.set(...s.h)));
      const k = s.weak ? 0.62 : 0.92 + (i % 5) * 0.05;
      this.planks.setColorAt(i, c.setRGB(k * (s.weak ? 1.06 : 1), k, k * 0.95));
    });
    this.root.add(this.planks);
    for (const b of sim.beams || []) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, b.h[2] * 2, 9).rotateX(Math.PI / 2), this.dark);
      for (const x of [-0.22, 0.22]) { const k = m.clone(); k.position.set(x, -0.03, 0).applyQuaternion(b.q).add(b.p); k.quaternion.copy(b.q); this.root.add(k); }
    }
    // posts and sagging rope along both sides
    for (const z of sim.track.zones.filter((q) => q.type === 'bridge')) {
      for (const s of [-1, 1]) {
        const pts = [], n = Math.round(z.len / 3);
        for (let i = 0; i <= n; i++) {
          const near = sim.planks.reduce((a, b) => (Math.abs(b.z - z.z - (z.len * i) / n) < Math.abs(a.z - z.z - (z.len * i) / n) ? b : a));
          const at = _p.set(s * 1.86, 0.52, 0).applyQuaternion(near.q).add(near.p).clone(), post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.25, 6), this.dark);
          post.position.copy(at); post.quaternion.copy(near.q); post.rotateZ(-s * 0.05);
          this.root.add(post);
          at.y += 0.5;
          if (i) pts.push(pts[pts.length - 1].clone().lerp(at, 0.5).setY((pts[pts.length - 1].y + at.y) / 2 - 0.24));
          pts.push(at);
        }
        this.root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 6, 0.022, 5), new THREE.MeshStandardMaterial({ color: '#b49a68', roughness: 1 })));
      }
    }
  }

  buildStones() {
    const { stones } = this.sim, shapes = stoneShapes();
    this.stones = shapes.map((g, k) => {
      const m = new THREE.InstancedMesh(g, this.stoneMat, Math.max(1, stones.filter((s) => s.shape === k).length));
      m.count = 0; m.frustumCulled = false;
      this.root.add(m);
      return m;
    });
    const c = new THREE.Color(), slot = shapes.map(() => 0);
    this.stoneRef = stones.map((s, i) => {
      const j = slot[s.shape]++, m = this.stones[s.shape], k = 0.78 + ((i * 37) % 11) * 0.035;
      m.count = slot[s.shape];
      m.setColorAt(j, c.setRGB(k, k * 0.98, k * 0.94));
      return { s, m, j, pose: new Pose() };
    });
  }

  buildTraffic() {
    this.traffic = this.sim.vehicles.map((o) => {
      const g = vehicle(o.model, o.paint, o.h);
      g.position.copy(o.ground); g.quaternion.copy(o.q);
      this.root.add(g);
      const r = { o, g, pose: new Pose() };
      if (o.trigger !== undefined) { // moving traffic has its lights on
        r.beam = new THREE.SpotLight('#ffedc4', 0, 60, 0.5, 0.6, 1.4);
        r.beam.position.set(0, 1.2, o.h[2] - 0.1); r.beam.target.position.set(0, 0, o.h[2] + 14);
        g.add(r.beam, r.beam.target);
        r.eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), new THREE.MeshBasicMaterial({ color: '#fff3cf' })); e.position.set(s * o.h[0] * 0.72, 1.05, o.h[2] + 0.03); e.userData.noShadow = true; g.add(e); return e; });
      } else { // someone broke down: stones behind the wheels, a cone of branches in front
        const f = o.h[2] + 0.9;
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
          const st = new THREE.Mesh(stoneShapes()[(i + 3) % 8], this.boulderMat);
          st.scale.setScalar(0.13 + i * 0.03);
          _p.set((i - 1) * 0.55, 0.12, s * f).applyQuaternion(o.q).add(o.ground);
          st.position.copy(_p); st.rotation.set(i, i * 2, 0);
          this.root.add(st);
        }
      }
      return r;
    });
  }

  buildGoats() {
    this.goats = [];
    this.sim.goats.forEach((g, i) => this.addGoat(g, i));
  }
  /** One of the goats on the road, or one that has just left the truck. */
  addGoat(g, i) {
    const src = A.gltf.traffic?.scene.getObjectByName('Goat');
    const m = new THREE.Group();
    if (src) {
      const c = src.clone(true);
      c.position.set(0, 0, 0);
      m.add(c);
    } else {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 8).rotateX(Math.PI / 2).translate(0, 0.55, 0), new THREE.MeshStandardMaterial({ color: ['#7a5236', '#d9d0c0', '#40342c'][i % 3] }));
      m.add(b);
    }
    m.scale.setScalar(0.9 + (i % 3) * 0.12);
    this.root.add(m);
    const n = {};
    m.traverse((o) => { if (o.name) n[o.name] = o; if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    this.goats.push({ g, m, n, y: g.dir });
  }

  sign(tex, w, h, z, u, turn = 0, height = 2.1) {
    const { track } = this.sim, { p, q } = roadPose(track, u, z), g = new THREE.Group();
    const face = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.045), [this.post, this.post, this.post, this.post, this.post, signMat(tex)]);
    face.position.y = height;
    g.add(face);
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, height + h / 2 + 0.8, 6), this.post); b.position.set(s * w * 0.32, (height + h / 2 - 0.8) / 2, 0.05); g.add(b); }
    g.position.copy(p);
    g.quaternion.setFromAxisAngle(UP, track.yaw(z) + turn);
    this.root.add(g);
    this.own.push(tex);
    return g;
  }

  buildRoadside() {
    const { track, level } = this.sim, r = rng(track.seed + 400);
    // milestones double as checkpoints: a rounded stone with a painted face, on the mountain side
    const shape = new THREE.Shape();
    shape.moveTo(-0.3, 0); shape.lineTo(-0.3, 0.62); shape.absarc(0, 0.62, 0.3, Math.PI, 0, true); shape.lineTo(0.3, 0); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 14 }).translate(0, -0.05, -0.1);
    const uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 0.325) / 0.65, (pos.getY(i) + 0.075) / 1.04);
    this.milestones = (level.milestones || []).map((z) => {
      const tex = milestoneTexture(level.hi, String(Math.round((track.yard0 - z) / 10) * 10)), m = new THREE.Mesh(geo, signMat(tex));
      const { p } = roadPose(track, track.halfWall(z) - 0.12, z);
      m.position.copy(p); m.scale.setScalar(1.12);
      m.quaternion.setFromAxisAngle(UP, track.yaw(z) + Math.PI + track.side * 0.35);
      this.root.add(m);
      this.own.push(tex);
      return { z, m, hop: 0 };
    });
    // yellow boards with advice nobody asked for
    const L = track.yard0, count = Math.max(2, Math.round(L / 130));
    for (let i = 0; i < count; i++) {
      const z = 26 + ((i + 0.25 + r() * 0.4) * (L - 50)) / count, text = SLOGANS[(level.track.seed + i * 4) % SLOGANS.length];
      if (track.gap(z) > 0 || track.zoneSum('stream', z, 4) > 0 || track.zoneSum('slide', z, 4) > 0) continue;
      const tex = boardTexture([{ t: text[0] }, { t: text[1] }], { w: 640, h: 330, seed: i + 5 });
      this.sign(tex, 1.9, 0.98, z, track.halfWall(z) + 0.05, track.side * 0.5, 2.35);
    }
    // warning triangles before the worst of it
    const warn = { slabs: 'WEAK EDGE', bridge: 'WEAK BRIDGE', slide: 'LANDSLIP', ice: 'ICE', mud: 'DEEP MUD', bank: 'ROAD TILTS' };
    for (const q of track.zones) {
      if (!warn[q.type]) continue;
      const z = q.z - 12;
      if (z < 20) continue;
      const tex = boardTexture([{ t: 'खतरा', k: 1.1, c: '#c0261b' }, { t: warn[q.type] }], { bg: '#efe6d2', border: '#c0261b', w: 480, h: 330, seed: q.z });
      this.sign(tex, 1.25, 0.86, z, track.halfWall(z) + 0.02, track.side * 0.42, 1.75);
    }
    for (const f of this.sim.falls) {
      const z = f.z - 24, tex = boardTexture([{ t: 'खतरा', k: 1.1, c: '#c0261b' }, { t: 'FALLING ROCKS' }], { bg: '#efe6d2', border: '#c0261b', w: 480, h: 330, seed: 77 });
      this.sign(tex, 1.25, 0.86, z, track.halfWall(z) + 0.02, track.side * 0.42, 1.75);
    }
    // whitewashed stones along the drop where the road is wide enough for anyone to have bothered
    const white = new THREE.InstancedMesh(stoneShapes()[2], new THREE.MeshStandardMaterial({ map: A.tex.rock, color: '#fff', roughness: 0.9 }), Math.floor(L / 7));
    let n = 0;
    for (let z = 14; z < L - 4; z += 7) {
      if (track.slabCut(z) > 0 || track.gap(z) > 0 || track.zoneSum('narrow', z) > 0 || r() < 0.38) continue;
      track.roadPoint(-(track.edge(z) - 0.1), z, _p);
      _q.setFromAxisAngle(UP, r() * 6);
      white.setMatrixAt(n++, _m.compose(_p, _q, _s.setScalar(0.12 + r() * 0.05)));
    }
    white.count = n; white.frustumCulled = false;
    this.root.add(white);
  }

  buildYard() {
    const { sim } = this, { track, chute } = sim;
    for (const l of sim.logs) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 4.3, 10).rotateX(Math.PI / 2), this.dark);
      m.position.copy(l.p); m.quaternion.copy(l.q);
      this.root.add(m);
    }
    const mid = (chute.z0 + chute.z1) / 2, put = (name, u, z, turn = 0) => {
      const s = A.gltf.traffic?.scene.getObjectByName(name);
      if (!s) return null;
      const { p } = roadPose(track, u, z), g = new THREE.Group(), c = s.clone(true);
      c.position.set(0, 0, 0); g.add(c);
      g.position.copy(p); g.quaternion.setFromAxisAngle(UP, track.yaw(z) + turn);
      this.root.add(g);
      return g;
    };
    // a painted arch over the way in, and a board at the edge that says what to do
    const arch = boardTexture([{ t: 'माल यहाँ गिराओ', k: 1.05 }, { t: sim.trailer ? 'PULL UP BY THE LOG AND TIP' : 'REVERSE TO THE LOG AND TIP' }], { bg: '#1c6f62', fg: '#ffe7a8', border: '#ffc53a', w: 1024, h: 256, seed: 9 });
    this.own.push(arch);
    for (const [z, flip] of [[chute.z0 - 1.4, Math.PI], [chute.z1 + 1.4, 0]]) {
      const { p } = roadPose(track, chute.u + 0.2, z);
      for (const y of [1.1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 7), this.dark); b.position.copy(p); b.position.y += y; this.root.add(b); }
    }
    const zg = track.yard0 - 1.5, w = track.halfWall(zg) + track.halfDrop(zg);
    const L = roadPose(track, -track.halfDrop(zg) + 0.1, zg).p, R = roadPose(track, track.halfWall(zg) - 0.2, zg).p;
    for (const p of [L, R]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 7, 8), this.dark); b.position.copy(p); b.position.y += 2.7; this.root.add(b); }
    const span = L.distanceTo(R), face = new THREE.Mesh(new THREE.BoxGeometry(span + 0.5, Math.min(1.25, (span + 0.5) / 4), 0.07), [this.post, this.post, this.post, this.post, signMat(arch), signMat(arch)]);
    face.position.copy(L).lerp(R, 0.5); face.position.y = Math.max(L.y, R.y) + 5.55;
    face.quaternion.setFromAxisAngle(UP, Math.atan2(-(R.z - L.z), R.x - L.x) + (track.side < 0 ? 0 : Math.PI));
    this.root.add(face);
    this.garland(L.clone().setY(L.y + 4.7), R.clone().setY(R.y + 4.7), 26);
    const f1 = roadPose(track, chute.u + 0.2, chute.z0 - 1.4).p, f2 = roadPose(track, chute.u + 0.2, chute.z1 + 1.4).p;
    if (!sim.trailer) this.garland(f1.setY(f1.y + 2.7), f2.setY(f2.y + 2.7), 60, 1.1); // a trailer tips across this line
    put('Hut', 11, mid + 8, -track.side * Math.PI / 2);
    for (const [u, z] of [[8.6, mid - 14], [9.2, mid - 13.2], [8.5, mid - 12.6], [6, track.length - 3], [5.2, track.length - 2.7]]) put('Barrel', u, z, u);
    put('Excavator', track.halfWall(-7) - 1.9, -9.5, track.side * 0.12);
    // the road beyond the yard is shut
    const shut = boardTexture([{ t: 'रास्ता बंद' }, { t: 'ROAD CLOSED' }], { bg: '#c0261b', fg: '#fff3dc', border: '#fff3dc', w: 640, h: 300, seed: 3 });
    this.sign(shut, 2.4, 1.1, track.length + 2.5, 0, 0, 1.3);
  }

  garland(a, b, n, sag = 0.8) {
    const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n * 2), c = new THREE.Color();
    for (let i = 0; i < n * 2; i++) {
      const t = i / (n * 2 - 1);
      _p.lerpVectors(a, b, t); _p.y -= Math.sin(((t * 3) % 1) * Math.PI) * sag * 0.45;
      m.setMatrixAt(i, _m.compose(_p, _q.setFromAxisAngle(UP, i), _s.setScalar(1 + (i % 3) * 0.12)));
      m.setColorAt(i, c.set(i % 4 === 0 ? '#d62b1f' : i % 2 ? '#ff8a0c' : '#ffb81c'));
    }
    m.frustumCulled = false;
    this.root.add(m);
  }

  addLoose(s, partView) {
    let g;
    if (s.kind === 'part') g = partView;
    else { g = new THREE.Mesh(stoneShapes()[s.shape], this.boulderMat); g.scale.setScalar(s.r); g.castShadow = g.receiveShadow = true; }
    if (!g) return;
    this.root.add(g);
    const q = { s, g, pose: new Pose() };
    q.pose.push(s.body.translation(), s.body.rotation());
    this.loose.push(q);
  }

  /** Called after every physics step. */
  snap() {
    this.cargo?.snap();
    for (const q of this.stoneRef) if (q.s.body) q.pose.push(q.s.body.translation(), q.s.body.rotation());
    for (const q of this.loose) if (q.s.body) q.pose.push(q.s.body.translation(), q.s.body.rotation());
    for (const q of this.slabs) if (q.s.state === 2) (q.pose ||= new Pose()).push(q.s.body.translation(), q.s.body.rotation());
    for (const q of this.traffic) if (q.o.trigger !== undefined) q.pose.push(q.o.ground, q.o.q);
    this.sim.planks.forEach((s) => { if (s.state === 2) (s.pose ||= new Pose()).push(s.body.translation(), s.body.rotation()); });
  }

  update(a, dt, time) {
    this.cargo?.update(a, dt, time);
    for (const q of this.stoneRef) {
      if (q.s.body && q.pose.set) { q.pose.read(a, _p, _q); q.m.setMatrixAt(q.j, _m.compose(_p, _q, _s.setScalar(q.s.r))); }
      else q.m.setMatrixAt(q.j, _m.makeScale(0, 0, 0));
    }
    for (const m of this.stones) m.instanceMatrix.needsUpdate = true;
    for (const q of this.loose) { q.g.visible = !!q.s.body; if (q.s.body) q.pose.read(a, q.g.position, q.g.quaternion); }
    for (const q of this.slabs) {
      if (q.pose) q.pose.read(a, q.m.position, q.m.quaternion);
      else if (q.s.state === 1) { const k = Math.min(1, q.s.stress / (this.sim.level.slabTime ?? 1.15)); q.m.position.copy(q.s.p); q.m.position.y -= k * 0.035 + Math.sin(time * 60) * 0.004 * k; q.c.visible = true; q.c.material.opacity = 0.35 + 0.65 * k; }
    }
    if (this.planks) {
      this.sim.planks.forEach((s, i) => { if (s.pose) { s.pose.read(a, _p, _q); this.planks.setMatrixAt(i, _m.compose(_p, _q, _s.set(...s.h))); } });
      this.planks.instanceMatrix.needsUpdate = true;
    }
    for (const q of this.traffic) if (q.o.trigger !== undefined && q.pose.set) {
      q.pose.read(a, q.g.position, q.g.quaternion);
      q.g.position.y += Math.sin(time * 9) * 0.008 * Math.min(1, q.o.speed);
      q.beam.intensity = q.o.live ? (this.theme.night ? 420 : 30) : this.theme.night && !q.o.live ? 420 : 0;
    }
    for (const q of this.goats) {
      const { g, m, n } = q, run = g.state === 'run' ? 1 : 0;
      m.position.set(g.p.x, g.p.y + Math.abs(Math.sin(g.t * 11)) * 0.09 * run, g.p.z);
      let d = g.dir - q.y; d = Math.atan2(Math.sin(d), Math.cos(d)); q.y += d * Math.min(1, dt * 9);
      m.rotation.y = q.y;
      m.visible = g.state !== 'gone';
      const sw = Math.sin(g.t * 11) * 0.75 * run;
      for (const [k, s] of [['FL', 1], ['BR', 1], ['FR', -1], ['BL', -1]]) if (n['Goat_Leg_' + k]) n['Goat_Leg_' + k].rotation.x = sw * s;
      if (n.Goat_Head) n.Goat_Head.rotation.x = g.state === 'graze' ? 0.75 + Math.sin(g.t * 2.2) * 0.16 : g.state === 'alert' ? -0.15 : 0.1 + sw * 0.1;
    }
    for (const q of this.milestones) if (q.hop > 0) { q.hop = Math.max(0, q.hop - dt * 1.7); q.m.scale.setScalar(1.12 * (1 + Math.sin(q.hop * Math.PI) * 0.3)); }
  }

  passed(z) { const m = this.milestones.find((q) => q.z === z); if (m) m.hop = 1; }

  /** Frees the posts, slabs, ropes and signs built for this trip, or every restart would leave them behind. The modelled things are shared, and stay. */
  dispose() {
    this.own.forEach((t) => t.dispose());
    const keep = new Set(stoneGeo);
    for (const g of Object.values(A.gltf)) g?.scene.traverse((o) => { if (o.isMesh) keep.add(o.geometry); });
    this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.isMesh && !keep.has(o.geometry)) o.geometry.dispose(); });
  }
}

let crackTex;
function crackMaterial() {
  if (!crackTex) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), r = rng(8);
    const run = (x, y, a, n, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < n; i++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 15; y += Math.sin(a) * 15; g.lineTo(x, y); if (r() < 0.25 && w > 1.4) { g.stroke(); run(x, y, a + (r() - 0.5) * 2.4, n - i, w * 0.6); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); } } g.stroke(); };
    g.strokeStyle = '#1d1712'; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) run(128 + (r() - 0.5) * 60, 128 + (r() - 0.5) * 60, r() * 6.28, 12, 4.5);
    crackTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

/** White water: down the rock face, over the road, and off the edge. */
export function buildStream(track, zone, theme) {
  const z0 = zone.z + zone.len / 2, half = Math.min(1.5, zone.len * 0.24), rows = [], p = {};
  const row = (fn, w, lift) => { const a = fn(z0 - half * w, {}), b = fn(z0 + half * w, {}); rows.push([a, b, lift]); };
  for (let i = 15; i >= 2; i--) row((z, o) => track.wallPoint(i, z, o), 0.55 + 0.02 * i, 0.12);
  for (let k = 0; k <= 5; k++) row((z, o) => track.roadPoint(track.halfWall(z) - ((track.halfWall(z) + track.edge(z)) * k) / 5, z, o), 0.75 + k * 0.05, 0.05);
  for (let i = 2; i <= 16; i++) row((z, o) => track.dropPoint(i, z, o), 0.8, 0.12);
  const pos = [], uv = [], idx = [];
  let len = 0;
  rows.forEach(([a, b, lift], i) => {
    if (i) len += Math.hypot(a.x - rows[i - 1][0].x, a.y - rows[i - 1][0].y, a.z - rows[i - 1][0].z);
    const out = i < 14 || i > 19 ? -track.side * lift * 2 : 0;
    pos.push(a.x + out, a.y + lift, a.z, b.x + out, b.y + lift, b.z);
    uv.push(0, len, 1, len);
    if (i) { const n = i * 2; idx.push(n - 2, n - 1, n, n - 1, n + 1, n); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, lit: { value: theme.night ? 0.16 : 1 } }]),
    vertexShader: `varying vec2 vUv;
    #include <fog_pars_vertex>
    void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    }`,
    fragmentShader: `varying vec2 vUv; uniform float t, lit;
    #include <fog_pars_fragment>
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23))) * 43758.5); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){ float e = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x); float v = vUv.y * .42 - t * 2.6;
      float s = n(vec2(vUv.x * 13., v)) * .6 + n(vec2(vUv.x * 29., v * 1.9)) * .4; float a = e * smoothstep(.28, .8, s + e * .22);
      gl_FragColor = vec4(mix(vec3(.62,.74,.76), vec3(1.), s) * lit, a * .82);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.noShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}
