import * as THREE from 'three';
import { rng, smooth } from '../sim/noise.js';
import { PIECE } from '../sim/endless.js';
import { groundMaterial, sheetWork, valleyWork, waterMesh, Flora } from './terrain.js';
import { hideFar } from './chunks.js';
import { PHONE } from '../device.js';
import { PICTURES, START } from './quality.js';

/*
 * The cliffs of a road without an end. Near the truck the ground is as fine as on the ten roads; further off, where the haze has begun, it is
 * drawn with a fifth of the points. All of it is made ahead of time in slices of a few milliseconds, and let go of once it is far behind.
 */
const FINE = [-75, 250], FINE_MUST = [-50, 170]; // metres from the truck: what is wanted, and what has to be there before anything else is seen to
const ROUGH = [-400, 600], ROUGH_MUST = [-350, 550], HALF = PIECE, BLOCK = PIECE * 2, STEP = 2.5;
const VALLEY = [-600, 800], TILE = 200;
const SHEETS = ['road', 'drop', 'wall'];
const SPROUT = [165, 235], RISE = [480, 600]; // whatever is new begins as nothing and grows as the truck comes nearer, or trees and hills would jump into sight
const FEW = { road: 8, drop: 4, wall: 4 }; // rows of ground worked out in one go

export class EndlessTerrain {
  constructor(track, theme, { look = PICTURES[START], z = 0 } = {}) {
    Object.assign(this, { track, theme, root: new THREE.Group(), mat: groundMaterial(theme, look), waterY: theme.waterY });
    this.flora = new Flora(theme, look, SPROUT);
    this.water = waterMesh(track, theme, this.waterY);
    this.root.add(this.water);
    /** What stands there now, by number along the road: fine ground (25 m), rough ground (50 m), plants (50 m) and the far side (200 m). */
    this.fine = new Map(); this.rough = new Map(); this.plants = new Map(); this.valley = new Map();
    this.update(z, Infinity);
  }

  /** Works for at most about `ms` milliseconds, or one small slice if that is more, on whatever is needed soonest around z. */
  update(z, ms = 3) {
    const end = performance.now() + ms;
    if (this.at !== Math.floor(z / PIECE)) { this.at = Math.floor(z / PIECE); this.clear(z); this.water.position.z = this.at * PIECE; }
    do {
      if (!(this.job ||= this.next(z))) break;
      if (this.job.next().done) this.job = null;
    } while (performance.now() < end);
    for (const [have, size] of [[this.rough, BLOCK], [this.valley, TILE]]) for (const [k, m] of have) {
      const h = Math.max(0.001, smooth(RISE[1], RISE[0], k * size - z));
      if (m.scale.y !== h) { m.scale.y = h; m.position.y = this.waterY * (1 - h); }
    }
  }

  /** The most urgent thing that is missing: the one with the fewest metres to go until it has to be there. */
  next(z) {
    let best = null, least = Infinity;
    const look = (have, size, [from, to], [must0, must1], make) => {
      for (let k = Math.floor((z + from) / size); k * size < z + to; k++) if (!have.has(k)) {
        const spare = k * size > z ? k * size - z - must1 : z + must0 - (k + 1) * size;
        if (spare < least) { least = spare; best = () => make.call(this, k); }
      }
    };
    look(this.rough, BLOCK, ROUGH, ROUGH_MUST, this.makeRough);
    look(this.fine, PIECE, FINE, FINE_MUST, this.makeFine);
    look(this.valley, TILE, VALLEY, ROUGH, this.makeValley);
    look(this.plants, BLOCK, FINE, FINE_MUST, this.makePlants);
    return best?.();
  }

  *makeFine(s) {
    const { track, theme } = this, group = new THREE.Group();
    track.extend((s + 1) * PIECE + 5);
    for (const name of SHEETS) {
      let q;
      while (!(q = track.section(name, s, FEW[name]))) yield;
      yield;
      const g = yield* sheetWork(track, q, name, theme, Math.round(1 / q.dz)), m = new THREE.Mesh(g, this.mat);
      g.computeBoundingSphere();
      m.receiveShadow = true;
      m.castShadow = name !== 'drop';
      m.userData.span = [s * PIECE, (s + 1) * PIECE];
      group.add(m);
      yield;
    }
    this.fine.set(s, group);
    this.root.add(group);
    this.cover(Math.floor(s / 2));
  }

  /** The three sheets of 50 m in one mesh, whose first and second half can be drawn by themselves. */
  *makeRough(n) {
    const { track, theme } = this, z0 = n * BLOCK, parts = [];
    track.extend(z0 + BLOCK + STEP + 5);
    for (const name of SHEETS) {
      const pad = name === 'road' ? 2 : 1, q = track.begin(name, z0 - STEP, z0 + BLOCK + STEP, STEP);
      while (!track.fill(q, FEW[name])) yield;
      yield;
      parts.push(yield* sheetWork(track, q, name, theme, pad));
      yield;
    }
    const g = new THREE.BufferGeometry(), count = parts.reduce((a, p) => a + p.index.count, 0), idx = new Uint32Array(count);
    for (const [k, size] of [['position', 3], ['normal', 3], ['mixw', 4]]) {
      const all = new Float32Array(parts.reduce((a, p) => a + p.attributes[k].array.length, 0));
      let at = 0;
      for (const p of parts) { all.set(p.attributes[k].array, at); at += p.attributes[k].array.length; }
      g.setAttribute(k, new THREE.BufferAttribute(all, size));
    }
    let to = 0;
    for (const half of [0, 1]) {
      let first = 0;
      for (const p of parts) {
        const ix = p.index.array, h = ix.length / 2;
        for (let i = half * h; i < half * h + h; i++) idx[to++] = ix[i] + first;
        first += p.attributes.position.count;
      }
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat);
    m.receiveShadow = true;
    this.rough.set(n, m);
    this.root.add(m);
    this.cover(n);
  }

  /** Rough ground gives way to fine ground the moment that is there, and not before. */
  cover(n) {
    const m = this.rough.get(n);
    if (!m) return;
    const a = !this.fine.has(n * 2), b = !this.fine.has(n * 2 + 1), half = m.geometry.index.count / 2, z0 = n * BLOCK;
    m.visible = a || b;
    m.geometry.setDrawRange(a ? 0 : half, a && b ? half * 2 : half);
    m.userData.span = [a ? z0 : z0 + HALF, b ? z0 + BLOCK : z0 + HALF];
  }

  *makeValley(k) {
    const { track } = this, g = yield* valleyWork(track, this.theme, { nx: 44, nz: 9, zA: k * TILE, zB: (k + 1) * TILE, waterY: this.waterY, bend: (z) => track.rawX(z), pad: 1 });
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat);
    this.valley.set(k, m);
    this.root.add(m);
  }

  *makePlants(k) {
    const { track } = this, sheets = [], group = new THREE.Group();
    track.extend((k + 1) * BLOCK + 5);
    for (const s of [k * 2, k * 2 + 1]) {
      const pair = {};
      for (const name of ['drop', 'wall']) { let q; while (!(q = track.section(name, s, FEW[name]))) yield; pair[name] = q.inner; yield; }
      sheets.push(pair);
    }
    const z0 = k * BLOCK, r = rng(track.seed * 31 + k * 7907 + 5);
    group.add(...yield* this.flora.grow(track, sheets, { z0, span: BLOCK, len: BLOCK }, r, this.waterY, BLOCK));
    this.plants.set(k, group);
    this.root.add(group);
  }

  /** Lets go of what is out of reach, with some metres to spare or rocking to and fro would make the same thing over and over. */
  clear(z) {
    const out = (have, size, [from, to], drop) => { for (const [k, o] of have) if ((k + 1) * size < z + from - PIECE || k * size > z + to + PIECE) drop(k, o); };
    const free = (have) => (k, o) => { have.delete(k); this.free(o); };
    out(this.fine, PIECE, FINE, (s, o) => { if (this.rough.has(Math.floor(s / 2))) { free(this.fine)(s, o); this.cover(Math.floor(s / 2)); } });
    out(this.rough, BLOCK, ROUGH, free(this.rough));
    out(this.plants, BLOCK, FINE, free(this.plants));
    out(this.valley, TILE, VALLEY, free(this.valley));
  }
  free(o) {
    this.root.remove(o);
    o.traverse((m) => {
      if (m.isInstancedMesh) m.dispose(); // the leaves and stones themselves are used again
      else if (m.isMesh) m.geometry.dispose();
    });
    if (PHONE) this.flora.small = this.flora.small.filter((m) => m.parent !== o);
  }

  /** Is all of the ground between the two as fine as it gets? */
  sharp(z0, z1) { for (let s = Math.floor(z0 / PIECE); s <= Math.floor(z1 / PIECE); s++) if (!this.fine.has(s)) return false; return true; }

  tick(t, eye) {
    this.flora.uTime.value = t;
    this.water.material.uniforms.uTime.value = t;
    if (eye) hideFar(this.flora.small, eye);
  }

  dispose() {
    for (const have of [this.fine, this.rough, this.plants, this.valley]) for (const o of have.values()) this.free(o);
    this.water.geometry.dispose();
    this.flora.dispose();
  }
}
