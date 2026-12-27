import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stonePoints, STONE_SHAPES, roadPose } from '../sim/world.js';
import { LEG } from '../sim/endless.js';
import { VEHICLES } from '../sim/track.js';
import { rng, clamp } from '../sim/noise.js';
import { A } from './assets.js';
import { Pose } from './pose.js';
import { boxUV, rubbleMaterial } from './terrain.js';
import { trafficTipper, repaint } from './truckview.js';
import { CargoView } from './cargoview.js';
import { tuck } from './dents.js';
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

/**
 * Where a warning that belongs at z can stand: there, or a little before, or else a little after. Not under an overhang, in water, on a bridge or
 * a landslip, nor right in front of a milestone or another board. `boards` and `stones` are the z of each. Null if there is no such place.
 */
export function signSpot(track, z, boards, stones) {
  const free = (q) => q >= 20 && !track.hang(q) && !track.gap(q) && !track.water(q, 2) && !track.zoneSum('slide', q, 4) && !stones.some((m) => m > q - 2 && m < q + 7) && !boards.some((b) => Math.abs(b - q) < 3.5);
  for (let d = 0; d <= 30; d++) if (free(z - d)) return z - d;
  for (let d = 1; d <= 8; d++) if (free(z + d)) return z + d;
  return null;
}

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
    this.slabs = []; this.decks = []; this.traffic = []; this.goats = []; this.milestones = []; this.streams = []; this.boards = [];
    const { endless } = sim.level;
    if (!endless) { this.buildSlabs(sim.slabs); this.buildBridges(sim.planks, sim.beams, sim.track.zones); }
    this.cargo = sim.cargo.id === 'stones' ? null : new CargoView(sim, this.root);
    if (this.cargo) this.stones = this.stoneRef = []; else this.buildStones();
    if (!endless) { this.buildTraffic(sim.vehicles); sim.goats.forEach((g, i) => this.addGoat(g, i)); this.buildRoadside(); this.buildYard(); }
    this.loose = [];
    this.root.traverse(shaded);
    if (endless) this.beginEndless();
  }

  // ---------------------------------------------------------------- an endless road: what stands along it comes and goes with each 100 m
  beginEndless() {
    this.legs = new Map();
    this.faces = new Map(); // painted boards by what they say: the same few turn up again and again
    // a lamp more or less and every material has to be made anew, which takes a second. So there is one, and whoever is coming has it
    this.beam = headlamp();
    this.root.add(this.beam, this.beam.target);
    for (const n of this.sim.legs.keys()) this.addLeg(n);
  }
  /** Brings what is drawn in line with what is there, one leg at a time. Returns a leg that has just been added. */
  follow() {
    for (const [n, q] of this.legs) if (this.sim.legs.get(n) !== q.from) this.dropLeg(n);
    for (const n of this.sim.legs.keys()) if (!this.legs.has(n)) return this.addLeg(n);
  }
  addLeg(n) {
    const { track } = this.sim, from = this.sim.legs.get(n), { leg, things } = from, to = new THREE.Group(), r = rng(track.seed * 17 + n * 613 + 400), of = (kind) => things.filter((s) => s.kind === kind);
    const q = { from, to, streams: [], own: [] };
    this.buildSlabs(of('slab'), to);
    this.buildBridges(of('plank'), things.filter((s) => s.beam), leg.zones, to);
    this.buildTraffic(of('vehicle'), to);
    of('goat').forEach((g, i) => this.addGoat(g, i, to));
    if (leg.milestone) q.own.push(this.addMilestone(leg.milestone, String(leg.milestone), to));
    if (r() < 0.75) this.addSlogan(n * LEG + 26 + r() * (LEG - 30), n * 4, to);
    const { piece } = leg, mist = this.fogFrom(n * LEG, n * LEG + LEG);
    this.buildWarnings([...leg.zones, ...(piece?.grade && piece.z >= n * LEG ? [piece] : []), ...mist], leg.hazards.filter((h) => h.type === 'rockfall'), to);
    this.buildWhites(n ? n * LEG : 14, n * LEG + LEG, r, to);
    for (const z of leg.zones) if (z.type === 'stream' || z.type === 'ford') { const m = buildStream(track, z, this.theme); to.add(m); q.streams.push({ m, z }); }
    this.streams.push(...q.streams);
    to.traverse(shaded);
    this.root.add(to);
    this.legs.set(n, q);
    return q;
  }
  dropLeg(n) {
    const { from, to, own } = this.legs.get(n), gone = new Set(from.things), left = (list, of) => list.filter((q) => !gone.has(of(q)));
    this.root.add(this.beam, this.beam.target); // it may have been with someone who is leaving
    this.slabs = left(this.slabs, (q) => q.s);
    this.decks = left(this.decks, (q) => q.planks[0]);
    this.traffic = left(this.traffic, (q) => q.o);
    this.goats = this.goats.filter((q) => !gone.has(q.g) && (q.m.parent !== this.root || this.sim.goats.includes(q.g) || !this.root.remove(q.m)));
    this.milestones = this.milestones.filter((q) => q.m.parent !== to);
    this.streams = this.streams.filter((q) => q.m.parent !== to);
    this.boards = this.boards.filter((q) => q.to !== to);
    this.root.remove(to);
    this.free(to);
    for (const t of own) t.dispose();
    this.legs.delete(n);
  }

  /** One of everything that may turn up on an endless road, for `LevelView` to draw once behind the curtain. */
  sample() {
    const lists = ['slabs', 'decks', 'traffic', 'goats', 'milestones', 'boards'], real = lists.map((k) => this[k]), { track, truck } = this.sim, to = new THREE.Group();
    for (const k of lists) this[k] = [];
    const p = truck.pos.clone(), q = new THREE.Quaternion(), z = 60, cars = Object.entries(VEHICLES).map(([model, h]) => ({ model, h, ground: p, q }));
    this.buildSlabs([{ h: [0.8, 0.12, 0.9], p, q }], to);
    this.buildBridges([{ h: [1.7, 0.06, 0.2], p, q, z }], [{ h: [0.4, 0.2, 6], p, q }], [{ type: 'bridge', z, len: 6 }], to);
    this.buildTraffic([...cars, { ...cars[0], trigger: 0 }], to);
    this.addGoat({ p, dir: 0 }, 0, to);
    this.addMilestone(z, '0', to).dispose();
    for (let i = 0; i < SLOGANS.length; i++) this.addSlogan(z, i * 4, to);
    this.buildWarnings(['slabs', 'bridge', 'slide', 'ice', 'mud', 'bank', 'climb', 'descent', 'hairpin', 'overhang', 'ford', 'loose', 'fog'].map((type) => ({ type, z })), [{ z }], to, true);
    to.add(buildStream(track, { z, len: 8 }, this.theme));
    to.add(new THREE.Mesh(stoneShapes()[0], this.boulderMat));
    to.traverse(shaded);
    to.traverse((o) => { o.visible = true; o.frustumCulled = false; });
    lists.forEach((k, i) => { this[k] = real[i]; });
    return to;
  }

  buildSlabs(list, to = this.root) {
    this.slabs.push(...list.map((s, i) => {
      // a broken-edged shelf of rock with the same top as its collider
      const g = new THREE.BoxGeometry(s.h[0] * 2, s.h[1] * 2, s.h[2] * 2, 3, 2, 5).toNonIndexed(), p = g.attributes.position, r = (x, y, z) => { const q = Math.sin(x * 12.9 + y * 37.7 + z * 78.2 + i * 3.1) * 43758.5; return q - Math.floor(q) - 0.5; };
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), y = p.getY(k), z = p.getZ(k), low = (s.h[1] - y) / (2 * s.h[1]), e = Math.max(Math.abs(x) / s.h[0], Math.abs(z) / s.h[2]);
        p.setXYZ(k, x * (1 - low * 0.16) + r(x, y, z) * 0.09 * (low + (e > 0.99 ? 0.6 : 0)), y - low * r(z, x, y) * 0.22 - (e > 0.99 && low < 0.01 ? 0.02 + Math.abs(r(x, z, 1)) * 0.04 : 0), z * (1 - low * 0.1) + r(y, z, x) * 0.07 * low);
      }
      const m = new THREE.Mesh(boxUV(g, 0.16), this.slabMat);
      m.position.copy(s.p); m.quaternion.copy(s.q);
      to.add(m);
      // the crack that opens when weight sits on it
      const c = new THREE.Mesh(new THREE.PlaneGeometry(s.h[0] * 1.9, s.h[2] * 1.9).rotateX(-Math.PI / 2).translate(0, s.h[1] + 0.006, 0), crackMaterial());
      c.visible = false; c.userData.noShadow = true;
      m.add(c);
      return { s, m, c, pose: null };
    }));
  }

  buildBridges(planks, beams, zones, to = this.root) {
    if (!planks.length) return;
    const g = new THREE.BoxGeometry(2, 2, 2), deck = new THREE.InstancedMesh(g, this.wood, planks.length), c = new THREE.Color();
    deck.frustumCulled = false;
    planks.forEach((s, i) => {
      deck.setMatrixAt(i, _m.compose(s.p, s.q, _s.set(...s.h)));
      const k = s.weak ? 0.62 : 0.92 + (i % 5) * 0.05;
      deck.setColorAt(i, c.setRGB(k * (s.weak ? 1.06 : 1), k, k * 0.95));
    });
    to.add(deck);
    this.decks.push({ deck, planks });
    for (const b of beams) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, b.h[2] * 2, 9).rotateX(Math.PI / 2), this.dark);
      for (const x of [-0.22, 0.22]) { const k = m.clone(); k.position.set(x, -0.03, 0).applyQuaternion(b.q).add(b.p); k.quaternion.copy(b.q); to.add(k); }
    }
    // posts and sagging rope along both sides
    for (const z of zones.filter((q) => q.type === 'bridge')) {
      for (const s of [-1, 1]) {
        const pts = [], n = Math.round(z.len / 3);
        for (let i = 0; i <= n; i++) {
          const near = planks.reduce((a, b) => (Math.abs(b.z - z.z - (z.len * i) / n) < Math.abs(a.z - z.z - (z.len * i) / n) ? b : a));
          const at = _p.set(s * 1.86, 0.52, 0).applyQuaternion(near.q).add(near.p).clone(), post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.25, 6), this.dark);
          post.position.copy(at); post.quaternion.copy(near.q); post.rotateZ(-s * 0.05);
          to.add(post);
          at.y += 0.5;
          if (i) pts.push(pts[pts.length - 1].clone().lerp(at, 0.5).setY((pts[pts.length - 1].y + at.y) / 2 - 0.24));
          pts.push(at);
        }
        to.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 6, 0.022, 5), new THREE.MeshStandardMaterial({ color: '#b49a68', roughness: 1 })));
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

  buildTraffic(list, to = this.root) {
    this.traffic.push(...list.map((o) => {
      // every colour is a big picture to paint and to keep, so on an endless road all of a kind share one
      const g = vehicle(o.model, this.legs ? (this.sim.track.seed + o.model.length) % 4 : o.paint, o.h);
      g.position.copy(o.ground); g.quaternion.copy(o.q);
      to.add(g);
      const r = { o, g, pose: new Pose() };
      if (o.trigger !== undefined) { // moving traffic has its lights on
        if (!this.beam) { r.beam = headlamp(); mount(r.beam, o, g); }
        r.eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), new THREE.MeshBasicMaterial({ color: '#fff3cf' })); e.position.set(s * o.h[0] * 0.72, 1.05, o.h[2] + 0.03); e.userData.noShadow = true; g.add(e); return e; });
      } else { // someone broke down: stones behind the wheels, a cone of branches in front
        const f = o.h[2] + 0.9;
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
          const st = new THREE.Mesh(stoneShapes()[(i + 3) % 8], this.boulderMat);
          st.scale.setScalar(0.13 + i * 0.03);
          _p.set((i - 1) * 0.55, 0.12, s * f).applyQuaternion(o.q).add(o.ground);
          st.position.copy(_p); st.rotation.set(i, i * 2, 0);
          to.add(st);
        }
      }
      return r;
    }));
  }

  /** One of the goats on the road, or one that has just left the truck. */
  addGoat(g, i, to = this.root) {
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
    to.add(m);
    const n = {};
    m.traverse((o) => { if (o.name) n[o.name] = o; if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    this.goats.push({ g, m, n, y: g.dir });
  }

  /** What is painted on a board, ready to be put up. */
  face(lines, how) {
    const key = lines.map((l) => l.t).join(' '), have = this.faces?.get(key);
    if (have) return have;
    const tex = boardTexture(lines, how), m = signMat(tex);
    this.own.push(tex);
    this.faces?.set(key, m);
    return m;
  }
  sign(front, w, h, z, u, turn = 0, height = 2.1, to = this.root) {
    const { track } = this.sim, { p } = roadPose(track, u, z), g = new THREE.Group();
    this.boards.push({ z, to });
    const face = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.045), [this.post, this.post, this.post, this.post, this.post, front]);
    face.position.y = height;
    g.add(face);
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, height + h / 2 + 0.8, 6), this.post); b.position.set(s * w * 0.32, (height + h / 2 - 0.8) / 2, 0.05); g.add(b); }
    g.position.copy(p);
    g.quaternion.setFromAxisAngle(UP, track.yaw(z) + turn);
    to.add(g);
    return g;
  }

  /** Milestones double as checkpoints: a rounded stone with a painted face, on the mountain side. Returns the painting. */
  addMilestone(z, text, to = this.root) {
    const { track, level } = this.sim;
    if (!this.mile) {
      const shape = new THREE.Shape();
      shape.moveTo(-0.3, 0); shape.lineTo(-0.3, 0.62); shape.absarc(0, 0.62, 0.3, Math.PI, 0, true); shape.lineTo(0.3, 0); shape.closePath();
      const geo = (this.mile = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 14 }).translate(0, -0.05, -0.1));
      const uv = geo.attributes.uv, pos = geo.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 0.325) / 0.65, (pos.getY(i) + 0.075) / 1.04);
    }
    const tex = milestoneTexture(level.hi, text), m = new THREE.Mesh(this.mile, signMat(tex));
    const { p } = roadPose(track, track.halfWall(z) - 0.12, z);
    m.position.copy(p); m.scale.setScalar(1.12);
    m.quaternion.setFromAxisAngle(UP, track.yaw(z) + Math.PI + track.side * 0.35);
    to.add(m);
    this.milestones.push({ z, m, hop: 0 });
    return tex;
  }

  /** A yellow board with advice nobody asked for. */
  addSlogan(z, i, to = this.root) {
    const { track } = this.sim, text = SLOGANS[(track.seed + i) % SLOGANS.length];
    if (track.gap(z) > 0 || track.water(z, 4) > 0 || track.zoneSum('slide', z, 4) > 0 || track.hang(z) > 0) return;
    this.sign(this.face([{ t: text[0] }, { t: text[1] }], { w: 640, h: 330, seed: i / 4 + 5 }), 1.9, 0.98, z, track.halfWall(z) + 0.05, track.side * 0.5, 2.35, to);
  }

  /** Warning triangles before the worst of it. */
  buildWarnings(zones, falls, to = this.root, anywhere = false) {
    const { track, level } = this.sim, stones = (z) => !level.endless ? level.milestones || [] : [Math.floor(z / LEG) * LEG, Math.ceil(z / LEG) * LEG], warn = { slabs: 'WEAK EDGE', bridge: 'WEAK BRIDGE', slide: 'LANDSLIP', ice: 'ICE', mud: 'DEEP MUD', bank: 'ROAD TILTS', climb: 'STEEP CLIMB', descent: 'STEEP DESCENT', hairpin: 'HAIRPIN', overhang: 'ROCK OVERHEAD', ford: 'DEEP WATER', loose: 'LOOSE ROAD', fog: 'FOG' };
    const put = (what, at, seed) => { const z = anywhere ? at : signSpot(track, at, this.boards.map((q) => q.z), stones(at)); if (z !== null) this.sign(this.face([{ t: 'खतरा', k: 1.1, c: '#c0261b' }, { t: what }], { bg: '#efe6d2', border: '#c0261b', w: 480, h: 330, seed }), 1.25, 0.86, z, track.halfWall(z) + 0.02, track.side * 0.42, 1.75, to); };
    for (const q of zones) if (warn[q.type] && q.z - 12 >= 20) put(warn[q.type], q.z - 12, q.z);
    for (const f of falls) put('FALLING ROCKS', f.z - 24, 77);
  }

  /** Where fog begins between z0 and z1. */
  fogFrom(z0, z1) {
    const { track } = this.sim, out = [];
    for (let z = z0; z < z1; z += 4) if (track.fogAt(z) < 0.25 && track.fogAt(z + 4) >= 0.25) out.push({ type: 'fog', z: z + 8 });
    return out;
  }

  /** Whitewashed stones along the drop where the road is wide enough for anyone to have bothered. */
  buildWhites(z0, z1, r, to = this.root) {
    const { track } = this.sim;
    this.chalk ||= new THREE.MeshStandardMaterial({ map: A.tex.rock, color: '#fff', roughness: 0.9 });
    const white = new THREE.InstancedMesh(stoneShapes()[2], this.chalk, Math.ceil((z1 - z0) / 7));
    let n = 0;
    for (let z = z0; z < z1; z += 7) {
      if (track.slabCut(z) > 0 || track.gap(z) > 0 || track.zoneSum('narrow', z) > 0 || r() < 0.38) continue;
      track.roadPoint(-(track.edge(z) - 0.1), z, _p);
      _q.setFromAxisAngle(UP, r() * 6);
      white.setMatrixAt(n++, _m.compose(_p, _q, _s.setScalar(0.12 + r() * 0.05)));
    }
    white.count = n; white.frustumCulled = false;
    to.add(white);
  }

  buildRoadside() {
    const { track, level, falls } = this.sim, r = rng(track.seed + 400), L = track.yard0, count = Math.max(2, Math.round(L / 130));
    for (const z of level.milestones || []) this.own.push(this.addMilestone(z, String(Math.round((L - z) / 10) * 10)));
    for (let i = 0; i < count; i++) this.addSlogan(26 + ((i + 0.25 + r() * 0.4) * (L - 50)) / count, i * 4);
    this.buildWarnings([...track.zones, ...(track.def.ramps || []).filter((q) => q.grade).map((q) => ({ ...q, type: q.grade > 0 ? 'climb' : 'descent' })), ...this.fogFrom(20, L)], falls);
    this.buildWhites(14, L - 4, r);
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
    const dig = sim.trailer ? -12.5 : -9.5; // further back behind a trailer, or the far camera sees it in front of the tail
    put('Excavator', track.halfWall(dig + 2.5) - 1.9, dig, track.side * 0.12);
    // the road beyond the yard is shut
    this.sign(this.face([{ t: 'रास्ता बंद' }, { t: 'ROAD CLOSED' }], { bg: '#c0261b', fg: '#fff3dc', border: '#fff3dc', w: 640, h: 300, seed: 3 }), 2.4, 1.1, track.length + 2.5, 0, 0, 1.3);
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
    for (const q of this.slabs) if (q.s.state === 2 && q.s.body) (q.pose ||= new Pose()).push(q.s.body.translation(), q.s.body.rotation());
    for (const q of this.traffic) if (q.o.trigger !== undefined) q.pose.push(q.o.ground, q.o.q);
    this.sim.planks.forEach((s) => { if (s.state === 2) (s.pose ||= new Pose()).push(s.body.translation(), s.body.rotation()); });
  }

  update(a, dt, time) {
    this.cargo?.update(a, dt, time, this.dented);
    for (const q of this.stoneRef) {
      if (q.s.body && q.pose.set) { q.pose.read(a, _p, _q); if (this.dented) tuck(_p, this.sim.carrier); q.m.setMatrixAt(q.j, _m.compose(_p, _q, _s.setScalar(q.s.r))); }
      else q.m.setMatrixAt(q.j, _m.makeScale(0, 0, 0));
    }
    for (const m of this.stones) m.instanceMatrix.needsUpdate = true;
    for (const q of this.loose) { if (q.s.body) q.pose.read(a, q.g.position, q.g.quaternion); else this.root.remove(q.g); }
    if (this.loose.some((q) => !q.s.body)) this.loose = this.loose.filter((q) => q.s.body);
    for (const q of this.slabs) {
      if (q.pose) q.pose.read(a, q.m.position, q.m.quaternion);
      else if (q.s.state === 1) { const k = Math.min(1, q.s.stress / (this.sim.level.slabTime ?? 1.15)); q.m.position.copy(q.s.p); q.m.position.y -= k * 0.035 + Math.sin(time * 60) * 0.004 * k; q.c.visible = true; q.c.material.opacity = 0.35 + 0.65 * k; }
    }
    for (const { deck, planks } of this.decks) planks.forEach((s, i) => { if (s.pose) { s.pose.read(a, _p, _q); deck.setMatrixAt(i, _m.compose(_p, _q, _s.set(...s.h))); deck.instanceMatrix.needsUpdate = true; } });
    for (const q of this.traffic) if (q.o.trigger !== undefined && q.pose.set) {
      q.pose.read(a, q.g.position, q.g.quaternion);
      q.g.position.y += Math.sin(time * 9) * 0.008 * Math.min(1, q.o.speed);
      if (q.beam) q.beam.intensity = q.o.live ? (this.theme.night ? 420 : 30) : this.theme.night && !q.o.live ? 420 : 0;
    }
    if (this.beam) {
      const z = this.sim.truck.pos.z, far = (q) => Math.abs(q.o.ground.z - z), q = this.traffic.filter((t) => t.o.live).sort((s, t) => far(s) - far(t))[0];
      if (q && this.beam.parent !== q.g) mount(this.beam, q.o, q.g);
      this.beam.intensity = q ? 30 : 0;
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
    if (this.legs) for (const q of this.legs.values()) q.own.forEach((t) => t.dispose());
    this.free(this.root);
    this.mile?.dispose();
  }
  free(root) {
    if (!this.keep) { this.keep = new Set(stoneGeo); for (const g of Object.values(A.gltf)) g?.scene.traverse((o) => { if (o.isMesh) this.keep.add(o.geometry); }); }
    root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.isMesh && !this.keep.has(o.geometry) && o.geometry !== this.mile) o.geometry.dispose(); });
  }
}

const shaded = (o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = true; o.receiveShadow = true; } };
/** The lights of something coming the other way. */
const headlamp = () => new THREE.SpotLight('#ffedc4', 0, 60, 0.5, 0.6, 1.4);
function mount(beam, o, g) { beam.position.set(0, 1.2, o.h[2] - 0.1); beam.target.position.set(0, 0, o.h[2] + 14); g.add(beam, beam.target); }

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

/** White water: down the rock face, over the road, and off the edge. In a ford it stands as high as the road was before it, from one side to the other. */
export function buildStream(track, zone, theme) {
  const deep = zone.type === 'ford', across = deep ? 12 : 1, z0 = zone.z + zone.len / 2, half = deep ? zone.len / 2 + 2 : Math.min(1.5, zone.len * 0.24), rows = [];
  const row = (fn, w, lift) => { const r = []; for (let k = 0; k <= across; k++) r.push(fn(z0 + half * w * ((k / across) * 2 - 1), {})); rows.push([r, lift]); };
  const narrow = deep ? 0.55 : 1; // it comes down the rock in a narrower fall than it is wide on the road
  for (let i = 15; i >= 2; i--) row((z, o) => track.wallPoint(i, z, o), (0.55 + 0.02 * i) * narrow, 0.12);
  for (let k = 0; k <= 5; k++) row((z, o) => track.roadPoint(track.halfWall(z) - ((track.halfWall(z) + track.edge(z)) * k) / 5, z, o), deep ? 1 : 0.75 + k * 0.05, deep ? 0 : 0.05);
  if (deep) for (const [r] of rows.slice(-6)) for (const q of r) q.y += track.waterDepth(q.z) + 0.02 - 0.1 * (1 - track.waterDepth(q.z) * 2);
  for (let i = 2; i <= 16; i++) row((z, o) => track.dropPoint(i, z, o), 0.8 * narrow, 0.12);
  const pos = [], uv = [], idx = [];
  let len = 0;
  rows.forEach(([r, lift], i) => {
    const [a] = r, b = i && rows[i - 1][0][0];
    if (i) len += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const out = i < 14 || i > 19 ? -track.side * lift * 2 : 0;
    r.forEach((q, k) => {
      pos.push(q.x + out, q.y + lift, q.z);
      uv.push(k / across, len);
      if (i && k) { const n = i * (across + 1) + k, m = n - across - 1; idx.push(m - 1, m, n - 1, m, n, n - 1); }
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, lit: { value: theme.night ? 0.16 : 1 }, deep: { value: deep ? 1 : 0 }, tint: { value: new THREE.Color(theme.water[1]) } }]),
    vertexShader: `varying vec2 vUv;
    #include <fog_pars_vertex>
    void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    }`,
    fragmentShader: `varying vec2 vUv; uniform float t, lit, deep; uniform vec3 tint;
    #include <fog_pars_fragment>
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23))) * 43758.5); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){ float w = mix(.22, .07, deep), e = smoothstep(0., w, vUv.x) * smoothstep(1., 1. - w, vUv.x); float v = vUv.y * .42 - t * 2.6;
      float g = 1. + deep * 2.6, s = n(vec2(vUv.x * 13. * g, v)) * .6 + n(vec2(vUv.x * 29. * g, v * 1.9)) * .4; float a = e * smoothstep(.28, .8, s + e * .22);
      a = mix(a * .82, e * (.62 + .36 * smoothstep(.45, .8, s)), deep);
      gl_FragColor = vec4(mix(mix(vec3(.62,.74,.76), tint * .8, deep), vec3(1.), mix(s, smoothstep(.42, .95, s), deep)) * lit, a);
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
