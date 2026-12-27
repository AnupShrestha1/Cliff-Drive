import * as THREE from 'three';
import { PHONE } from '../device.js';

/*
 * Bent metal. A blow pushes the points of a part in, most at its middle and less further out. Big flat panels have points only at their corners,
 * so they are first cut finer round the blow; and the light has to follow the new shape, or a dent can hardly be seen.
 */

const FINE = PHONE ? 0.2 : 0.17; // metres between points where metal bends
const MOST = 0.45;
const _at = new THREE.Vector3(), _push = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _g = new THREE.Vector3();
const _inv = new THREE.Matrix4(), _back = new THREE.Matrix3(), _to = new THREE.Matrix3();
const _bed = new THREE.Quaternion(), _turn = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);
const rest = new WeakMap(); // the points of a bent geometry as they were made
const over = new WeakMap(), lifted = new WeakMap(); // which of its points lie on other metal, and how far they have been lifted off it

/** How far in a blow of `dv` metres per second goes, and how far round. Bumps and scrapes leave no mark. */
export function blow(dv) { return dv < 0.6 ? null : { R: Math.min(1.25, 0.5 + dv * 0.2), depth: Math.min(0.38, 0.05 + (dv - 0.6) * 0.11) }; }

/** How far a part may ever end up from where it was, however often it is hit: the bed has its load right behind it (see `tuck`), sides and roof have a lining, the nose has room. */
export function room(name, dir) { return /^(Tipper|Tail|Trailer|Side)/.test(name) ? 0.1 : 0.2 + (MOST - 0.2) * dir.z * dir.z; }

/**
 * Bends one mesh. `toTruck` takes its points to the truck's space, where `local`, `dir` and `holds` (0 to 1: how much a point gives way) count.
 * The mesh gets a shape of its own the first time; the model it came from stays whole.
 */
export function bend(mesh, toTruck, local, dir, { R, depth }, most, holds) {
  const old = mesh.geometry;
  if (!old.boundingSphere) old.computeBoundingSphere();
  _inv.copy(toTruck).invert();
  _at.copy(local).applyMatrix4(_inv);
  if (_at.distanceTo(old.boundingSphere.center) > old.boundingSphere.radius + R) return false;
  _push.copy(dir).transformDirection(_inv);
  const P0 = flat(old.attributes.position).array, near = around(P0, old.index?.array, _at, R);
  if (!near.length) return false;
  const g = finer(old, P0, near, _at, R, !rest.has(old), holds && ((x, y, z) => holds(_t.set(x, y, z).applyMatrix4(toTruck)) > 0));
  if (g !== old) { if (mesh.userData.own) old.dispose(); mesh.geometry = g; mesh.userData.own = true; }
  const pos = g.attributes.position, nor = g.attributes.normal, was = rest.get(g), P = pos.array, up = over.get(g), high = lifted.get(g);
  const lift = (1.2 * FINE * FINE * Math.min(depth, most)) / (R * R); // as far as two layers can part
  _to.setFromMatrix4(toTruck); _back.copy(_to).transpose(); // parts are turned, never stretched
  let far = 0;
  const { x: ax, y: ay, z: az } = _at, RR = R * R;
  for (let i = 0; i < pos.count; i++) {
    const x = P[i * 3] - ax, y = P[i * 3 + 1] - ay, z = P[i * 3 + 2] - az, dd = x * x + y * y + z * z;
    if (dd >= RR) continue;
    _v.fromArray(P, i * 3);
    _t.copy(_v).applyMatrix4(toTruck); // creases are laid out in the truck's space, so that neighbouring parts stay together
    const give = holds ? holds(_t) : 1;
    if (give <= 0) continue;
    const a = 1 - dd / RR, k = a * a, u = _t.x * 5 + _t.y * 3, w = _t.z * 5 + _t.y * 2 + 1, su = Math.sin(u), sw = Math.sin(w), crease = 0.94 + 0.1 * su * sw, D = Math.min(depth, most) * give;
    if (nor) { // the slope of the dent, and what it does to the way the surface faces
      _g.set(5 * Math.cos(u) * sw, 3 * Math.cos(u) * sw + 2 * su * Math.cos(w), 5 * su * Math.cos(w)).multiplyScalar(0.1 * k).applyMatrix3(_back);
      _g.addScaledVector(_n.copy(_v).sub(_at), (-4 * a * crease) / RR).multiplyScalar(D);
      _n.fromBufferAttribute(nor, i);
      _n.addScaledVector(_g, -_push.dot(_n) / Math.max(0.4, 1 + _push.dot(_g))).normalize();
      nor.setXYZ(i, _n.x, _n.y, _n.z);
    }
    _t.fromArray(was, i * 3);
    const limit = Math.max(most, _v.distanceTo(_t)); // a blow from the side does not pull the nose out again
    _v.addScaledVector(_push, D * k * crease);
    const off = _v.distanceTo(_t);
    if (off > limit) _v.sub(_t).multiplyScalar(limit / off).add(_t);
    if (up && nor && up[i] > 0) {
      const one = up[i] * lift * give * Math.min(1, a * 6), h = Math.max(one, Math.min(high[i] + one, (up[i] + 1) * lift)); // where dents meet, the metal has sharper creases
      if (h > high[i]) { _v.addScaledVector(_n.fromBufferAttribute(nor, i), h - high[i]); high[i] = h; }
    }
    _v.toArray(P, i * 3);
    far = Math.max(far, off);
  }
  if (!far) return false;
  pos.needsUpdate = true;
  if (nor) nor.needsUpdate = true;
  g.boundingSphere.radius = Math.max(g.boundingSphere.radius, g.userData.wide);
  return true;
}

/** The triangles whose box touches the blow's: a few hundred out of tens of thousands, and all that follows looks at those alone. */
function around(P, I, at, R) {
  const out = [], n = I ? I.length : P.length / 3, x0 = at.x - R, x1 = at.x + R, y0 = at.y - R, y1 = at.y + R, z0 = at.z - R, z1 = at.z + R;
  for (let i = 0; i < n; i += 3) {
    const a = (I ? I[i] : i) * 3, b = (I ? I[i + 1] : i + 1) * 3, c = (I ? I[i + 2] : i + 2) * 3;
    if (P[a] < x0 && P[b] < x0 && P[c] < x0) continue;
    if (P[a] > x1 && P[b] > x1 && P[c] > x1) continue;
    if (P[a + 1] < y0 && P[b + 1] < y0 && P[c + 1] < y0) continue;
    if (P[a + 1] > y1 && P[b + 1] > y1 && P[c + 1] > y1) continue;
    if (P[a + 2] < z0 && P[b + 2] < z0 && P[c + 2] < z0) continue;
    if (P[a + 2] > z1 && P[b + 2] > z1 && P[c + 2] > z1) continue;
    out.push(i);
  }
  return out;
}

/** Is there an edge near the blow that needs cutting? It goes by the edge's two ends alone, so both sides of a seam are cut alike. */
function cuts(P, a, b, at, R, gives) {
  a *= 3; b *= 3;
  if (P[a] > P[b] || (P[a] === P[b] && (P[a + 1] > P[b + 1] || (P[a + 1] === P[b + 1] && P[a + 2] > P[b + 2])))) { const c = a; a = b; b = c; }
  const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = x * x + y * y + z * z;
  if (l < FINE * FINE) return false;
  const p = at.x - P[a], q = at.y - P[a + 1], r = at.z - P[a + 2], t = Math.min(1, Math.max(0, (p * x + q * y + r * z) / l));
  return (p - x * t) ** 2 + (q - y * t) ** 2 + (r - z * t) ** 2 < R * R * 0.8 && (!gives || gives(P[a] + x / 2, P[a + 1] + y / 2, P[a + 2] + z / 2));
}
/** A plain copy of an attribute, whatever it was packed with. */
function flat(a) {
  if (!a.isInterleavedBufferAttribute) return a;
  const n = a.itemSize, from = a.data.array, out = new from.constructor(a.count * n);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = from[i * a.data.stride + a.offset + c];
  return new THREE.BufferAttribute(out, n, a.normalized);
}

/** The same shape with its long edges halved, and halved again, round the blow. Returns `g` itself if it is fine enough already and `copy` is off. */
function finer(g, P0, near, at, R, copy, gives) {
  const count = P0.length / 3, pairs = [], I0 = g.index?.array; // each new point lies halfway between two others
  let P = P0, todo = [];
  const done = [], cut = [];
  if (I0) for (const i of near) {
    const a = I0[i], b = I0[i + 1], c = I0[i + 2];
    if (cuts(P, a, b, at, R, gives) || cuts(P, b, c, at, R, gives) || cuts(P, c, a, at, R, gives)) { cut.push(i); todo.push(a, b, c); }
  }
  for (let round = 0; round < 4 && todo.length; round++) {
    const base = P.length / 3, made = new Map(), next = [], start = pairs.length;
    const mid = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let m = made.get(k); if (m === undefined) { m = base + made.size; made.set(k, m); pairs.push(a, b); } return m; };
    for (let i = 0; i < todo.length; i += 3) {
      let a = todo[i], b = todo[i + 1], c = todo[i + 2], x = cuts(P, a, b, at, R, gives), y = cuts(P, b, c, at, R, gives), z = cuts(P, c, a, at, R, gives);
      const n = x + y + z;
      if (!n) { done.push(a, b, c); continue; }
      while (n === 1 ? !x : n === 2 ? z : false) { [a, b, c] = [b, c, a]; [x, y, z] = [y, z, x]; } // turned so that the uncut edges come last
      if (n === 1) { const m = mid(a, b); next.push(a, m, c, m, b, c); }
      else if (n === 2) { const m = mid(a, b), o = mid(b, c); next.push(m, b, o, a, m, o, a, o, c); }
      else { const m = mid(a, b), o = mid(b, c), q = mid(c, a); next.push(a, m, q, m, b, o, q, o, c, m, o, q); }
    }
    const wider = new Float32Array(P.length + made.size * 3);
    wider.set(P);
    halves(wider, 3, base, pairs, start);
    P = wider;
    todo = next;
  }
  if (!pairs.length && !copy) return g;
  const to = new THREE.BufferGeometry(), all = count + pairs.length / 2;
  const grow = (from, n) => { const a = new from.constructor(all * n); a.set(from); halves(a, n, count, pairs, 0); return a; };
  for (const k in g.attributes) { const a = flat(g.attributes[k]); to.setAttribute(k, new THREE.BufferAttribute(grow(a.array, a.itemSize), a.itemSize, a.normalized)); }
  const nor = to.attributes.normal;
  if (nor) for (let i = count; i < all; i++) { _n.fromBufferAttribute(nor, i); if (_n.lengthSq() < 0.01) _n.fromBufferAttribute(nor, pairs[(i - count) * 2]); _n.normalize(); nor.setXYZ(i, _n.x, _n.y, _n.z); }
  if (I0) {
    const I = new (all > 65535 ? Uint32Array : Uint16Array)(I0.length - cut.length * 3 + done.length + todo.length);
    let n = 0;
    let from = 0;
    for (const i of [...cut, I0.length]) { if (i > from) { I.set(I0.subarray(from, i), n); n += i - from; } from = i + 3; }
    I.set(done, n); I.set(todo, n + done.length);
    to.setIndex(new THREE.BufferAttribute(I, 1));
  }
  rest.set(to, grow(rest.get(g) || P0, 3));
  const up = over.get(g);
  over.set(to, up ? grow(up, 1) : null);
  if (up) lifted.set(to, grow(lifted.get(g) || new Float32Array(count), 1));
  to.boundingSphere = g.boundingSphere.clone();
  to.userData.wide = g.userData.wide || g.boundingSphere.radius + MOST;
  return to;
}
function halves(a, n, at, pairs, start) {
  const whole = !(a instanceof Float32Array);
  for (let i = start, k = at * n; i < pairs.length; i += 2) for (let c = 0; c < n; c++, k++) { const m = (a[pairs[i] * n + c] + a[pairs[i + 1] * n + c]) / 2; a[k] = whole ? Math.round(m) : m; }
}

const GAP = 0.075;
/**
 * The load lies against the sides of the bed, where a dent goes in. So once the bed has one, whatever is in it is drawn a little further from its sides
 * than the physics has it, less and less above the rim and past the ends, so that nothing jumps on its way out. Moves the point `p`; `c` is the truck or trailer of the simulation.
 */
export function tuck(p, c) {
  const { x, z, half, k } = within(p, c), clamp = THREE.MathUtils.clamp;
  if (k > 0) p.add(_n.set(-GAP * k * clamp(x / 0.5, -1, 1), 0, -GAP * k * Math.sign(z) * clamp((Math.abs(z) - half + 1.3) / 0.6, 0, 1)).applyQuaternion(_bed));
  return p;
}

/**
 * For a load that is drawn bigger than its box in the physics: `seen` against `box`, both half sizes, and `q` how it is turned. Draws it so much further
 * from the walls of the bed that nothing of it comes through them. In the middle of the bed it stays where it is.
 */
export function fit(p, q, c, box, seen, dented) {
  const { x, z, half, k } = within(p, c);
  if (k <= 0) return p;
  const e = _inv.makeRotationFromQuaternion(_turn.copy(_bed).invert().multiply(q)).elements;
  const move = (at, wall, r) => {
    let lies = wall, shows = wall - (dented ? 0.12 : 0.03); // how far from the middle it can get, and how far it may be drawn
    for (let i = 0; i < 3; i++) { const n = Math.abs(e[i * 4 + r]); lies -= box[i] * n; shows -= seen[i] * n; }
    return lies > shows ? -THREE.MathUtils.clamp(at / Math.max(0.05, lies), -1, 1) * (lies - shows) * k : 0;
  };
  return p.add(_n.set(move(x, c.spec.bed.x, 0), 0, move(z, half, 2)).applyQuaternion(_bed));
}

const spot = { x: 0, z: 0, half: 0, k: 0 };
/** Where a point is in the bed, counted from its middle, and how much it belongs there: 1 inside, 0 once it is well out. Leaves the turn of the bed in `_bed`. */
function within(p, c) {
  const { bed: B, hinge: H } = c.spec, b = c.toBed(p, _t), side = c.drop !== undefined, clamp = THREE.MathUtils.clamp; // a trailer tips over its side
  _bed.setFromAxisAngle(side ? AZ : AX, side ? -c.drop * c.tilt : -c.tilt).premultiply(c.quat);
  const x = b.x + (side ? c.drop * H[0] : 0), y = b.y + H[side ? 1 : 0], z = b.z + (side ? 0 : H[1]) - (B.z0 + B.z1) / 2, half = (B.z1 - B.z0) / 2;
  spot.x = x; spot.z = z; spot.half = half;
  spot.k = clamp((B.y1 + 0.6 - y) / 0.5, 0, 1) * clamp((B.x + 0.4 - Math.abs(x)) / 0.3, 0, 1) * clamp((half + 0.4 - Math.abs(z)) / 0.4, 0, 1);
  return spot;
}

/**
 * Lettering, tape and trim lie half a millimetre to a few on the metal below. Bent, the two are cut into other triangles, and the metal would come through in patches.
 * So this finds the points of every flat layer in a part (`list`: its pieces) that has another at least as big just under it, and `bend` lifts those a little.
 */
export function layers(list) {
  list = list.filter((o) => !over.has(o.geometry) && (o.userData.part || !o.position.lengthSq())); // planks are added later and have nothing on them
  if (!list.length) return;
  const planes = new Map(), found = list.map((o) => {
    const P = flat(o.geometry.attributes.position).array, I = o.geometry.index?.array, n = I ? I.length : P.length / 3, on = new Float64Array(n / 3);
    for (let i = 0; i < n; i += 3) {
      const a = (I ? I[i] : i) * 3, b = (I ? I[i + 1] : i + 1) * 3, c = (I ? I[i + 2] : i + 2) * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
      if (l < 1e-6) continue;
      const way = ((Math.round((x / l) * 40) + 40) * 81 + Math.round((y / l) * 40) + 40) * 81 + Math.round((z / l) * 40) + 41;
      on[i / 3] = way * 1048576 + Math.round(((x * P[a] + y * P[a + 1] + z * P[a + 2]) / l) * 10000) + 524288; // which way it faces, and how far out it is in tenths of a millimetre
      planes.set(on[i / 3], (planes.get(on[i / 3]) || 0) + l);
    }
    return { g: o.geometry, count: P.length / 3, I, on };
  });
  // Points are rounded a little in the packed models, so what is less than a quarter of a millimetre apart is one and the same surface.
  const level = new Map(), far = [], size = [], high = [], same = []; let last = -9;
  for (const k of Float64Array.from(planes.keys()).sort()) {
    if (k - last > 2) { same.push(far.length); far.push(k); size.push(0); }
    size[size.length - 1] += planes.get(k); level.set(k, size.length - 1); last = k;
  }
  // The two halves of a slanted face may differ by more, but they share points, and a layer never shares any with what is below it.
  const root = (i) => { while (same[i] !== i) i = same[i] = same[same[i]]; return i; };
  for (const { count, I, on } of found) {
    const at = new Int32Array(count).fill(-1);
    for (let i = 0; i < on.length; i++) for (let c = 0; on[i] && c < 3; c++) {
      const p = I ? I[i * 3 + c] : i * 3 + c, l = level.get(on[i]);
      if (at[p] >= 0 && Math.abs(far[at[p]] - far[l]) <= 50) { const a = root(at[p]), b = root(l); if (a !== b) { same[Math.max(a, b)] = Math.min(a, b); size[Math.min(a, b)] += size[Math.max(a, b)]; } }
      at[p] = l;
    }
  }
  // how many surfaces lie under each, within half a centimetre; beyond four it is only the small facets of something round
  for (let i = 0; i < far.length; i++) {
    let h = 0;
    if (root(i) !== i) { high.push(high[root(i)]); continue; }
    for (let j = i - 1; j >= 0 && far[i] - far[j] <= 50; j--) if (root(j) === j && size[j] > size[i] * 0.8) h = Math.max(h, 1 + high[j]);
    high.push(Math.min(h, 4));
  }
  for (const { g, count, I, on } of found) {
    let up = null;
    for (let i = 0; i < on.length; i++) {
      const h = on[i] ? high[level.get(on[i])] : 0;
      if (h) for (let c = 0; c < 3; c++) (up ||= new Float32Array(count))[I ? I[i * 3 + c] : i * 3 + c] = h;
    }
    over.set(g, up);
  }
}

/** Marks which things in a loaded model are parts of the vehicle; the rest are only the pieces a part is made of, one for each material. */
export function markParts(gltf) {
  if (gltf.marked) return;
  gltf.marked = true;
  gltf.scene.traverse((o) => { if (gltf.parser.associations.get(o)?.nodes !== undefined) o.userData.part = true; });
}

/** Every mesh of this part, but not those of other parts that hang on it. */
export function pieces(part) {
  const out = [], look = (o) => { if (o.isMesh && !o.userData.still) out.push(o); for (const c of o.children) if (!c.userData.part) look(c); };
  look(part);
  return out;
}

let ready = false;
/** The first blow of a visit would take several times as long as the rest, in the worst of moments. So a copy of `piece` takes it, while the road is loading. */
export function practise(piece) {
  if (ready) return;
  ready = true;
  const { center: c, radius: r } = piece.geometry.boundingSphere || (piece.geometry.computeBoundingSphere(), piece.geometry.boundingSphere), one = new THREE.Matrix4(), dir = new THREE.Vector3(0, 0, -1), at = new THREE.Vector3();
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(piece.geometry);
    for (const z of [0.5, 0.3]) bend(m, one, at.set(c.x + (i / 5 - 0.5) * r, c.y, c.z + z * r), dir, blow(1.5), 0.2, () => 1);
    if (m.userData.own) m.geometry.dispose();
  }
}
