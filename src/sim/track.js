import { rng, noise1, noise2, noise3, fbm2, ridged3, clamp, smooth, plateau, lerp } from './noise.js';
import { Heights, roundTurn, turnZones, reach, inTurn } from './shape.js';

/*
 * The road is a ledge on a mountainside. Everything is a function of z (distance along the job) and
 * u (metres sideways from the road centre: + towards the mountain, - towards the drop).
 * The road always advances in z, so the sheet of ground never folds over itself, however tight the corners look.
 */
export const YARD = 40; // length of the dump yard at the end of every road
export const START_PAD = 16;

const DROP = [ // out, down beyond the drop-side edge, for a sheer cliff
  [0, 0], [0.3, 0.16], [0.62, 0.8], [0.85, 2.0], [1.2, 3.8], [1.9, 6.4], [2.9, 10], [4.2, 14.5], [6, 20], [8, 27],
  [10.5, 35], [13.5, 43], [18, 52], [24, 60], [33, 68], [46, 76], [64, 83], [90, 89], [130, 94], [190, 97],
];
const WALL = [ // out, up beyond the mountain-side edge
  [0, 0], [0.3, -0.06], [0.55, 0.25], [0.8, 1.0], [1.1, 2.1], [1.6, 3.6], [2.2, 5.6], [3.1, 8.2], [4.4, 11.6], [6.2, 16],
  [8.8, 22], [12.5, 29], [17.5, 37], [25, 47], [36, 60], [52, 76], [76, 95], [110, 112], [150, 122],
];
const HANG = { // an overhang: [out from the road's edge, up] for the rows of the wall that change; the second list is measured from the middle of the road
  wall: { 3: [0.5, 1.5], 4: [0.75, 3.2], 5: [0.95, 5] }, lip: { 6: [-1.5, 6.2], 7: [-1.9, 8], 8: [-0.6, 11.4] },
};
export const ROAD_COLS = 17;
export const VEHICLES = { // half sizes: width, height, length
  tipper: [1.25, 1.35, 3.9], bus: [1.25, 1.5, 4.6], tanker: [1.22, 1.4, 4.1], auto: [0.68, 0.85, 1.35], jeep: [0.86, 0.9, 2.0],
};

/** Solves (I + D'BD) x = base, where D is the second difference. Five diagonals, one sweep each way. */
function solveBend(base, b) {
  const n = base.length, d = new Float64Array(n).fill(1), e = new Float64Array(n), f = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const w = b[i];
    d[i - 1] += w; d[i] += 4 * w; d[i + 1] += w;
    e[i - 1] -= 2 * w; e[i] -= 2 * w; // (i-1,i) and (i,i+1)
    f[i - 1] += w; // (i-1,i+1)
  }
  const x = Float64Array.from(base), l1 = new Float64Array(n), l2 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (i > 0) { d[i] -= l1[i - 1] * l1[i - 1] * d[i - 1]; x[i] -= l1[i - 1] * x[i - 1]; }
    if (i > 1) { d[i] -= l2[i - 2] * l2[i - 2] * d[i - 2]; x[i] -= l2[i - 2] * x[i - 2]; }
    if (i < n - 1) l1[i] = (e[i] - (i > 0 ? l2[i - 1] * d[i - 1] * l1[i - 1] : 0)) / d[i];
    if (i < n - 2) l2[i] = f[i] / d[i];
  }
  for (let i = 0; i < n; i++) x[i] /= d[i];
  for (let i = n - 2; i >= 0; i--) { x[i] -= l1[i] * x[i + 1]; if (i < n - 2) x[i] -= l2[i] * x[i + 2]; }
  return x;
}

/** Follows `base`, but stiffens (`bend`) wherever the line turns tighter than minR (a number, or one for each metre), until nothing is more than `enough` times too tight. 40 tries at most. */
export function easeLine(base, bend, minR, enough) {
  const least = typeof minR === 'number' ? () => minR : (i) => minR[i];
  let x = base;
  for (let pass = 0; pass < 40; pass++) {
    x = solveBend(base, bend);
    let worst = 0;
    for (let i = 1; i < base.length - 1; i++) {
      const m = (x[i + 1] - x[i - 1]) / 2, k = Math.abs(x[i + 1] - 2 * x[i] + x[i - 1]) / Math.pow(1 + m * m, 1.5) * least(i);
      if (k > 1) { bend[i] *= 1 + (k - 1) * 3; worst = Math.max(worst, k); }
    }
    if (worst < enough) break;
  }
  return x;
}

export class Track {
  constructor(def, hazards = []) {
    this.def = def;
    this.seed = def.seed || 1;
    this.length = def.length;
    this.side = def.side || 1; // +1: mountain on +x (the driver's left), -1: on the right
    this.steep = def.steep ?? 1; // 1 sheer cliff, 2+ grassy hillside
    this.depth = def.depth ?? 1;
    this.rough = def.rough ?? 1;
    this.halfBase = def.half ?? 2.4;
    const r = rng(this.seed * 7919);
    const L = this.length;
    this.waves = (def.bends || [[16, 120], [5, 47]]).map(([a, l]) => ({ a, k: (Math.PI * 2) / l, p: r() * Math.PI * 2 }));
    this.hills = (def.hills || [[3, 150], [1, 60]]).map(([a, l]) => ({ a, k: (Math.PI * 2) / l, p: r() * Math.PI * 2 }));
    this.grade = def.grade || 0;
    this.turns = def.turns || []; // hairpins, see shape.js
    this.zones = [...(def.zones || []), ...this.turns.flatMap(turnZones)];
    this.yard0 = L - YARD;
    this.lay(hazards, r);
  }

  /** Works out the whole road at once, from one end to the other. (An endless road does this a leg at a time.) */
  lay(hazards, r) {
    const { def, length: L } = this;
    this.layLine(def.minRadius ?? 12.5);
    this.tame(def.maxGrade ?? 0.13);
    if (def.ramps) { // long hills go on top of the gentle ones, once those are settled
      const h = new Heights(-200, (z) => this.waveY(z), (z) => this.slope(clamp(z, -20, L + 20)));
      h.extend(L + 200, def.ramps);
      this.heights = h; this.datum = h.at(L / 2);
    }
    this.fits = hazards.filter((h) => h.type === 'parked').map((h) => this.fitFor(h));
    this.potholes = def.holes || this.dig(r, Math.round(((L - 60) / 100) * (def.potholes ?? 6)), 26, L - 80);
  }

  /** The ledge is always just wide enough to pass whatever is parked on it, with more room on a bend. */
  fitFor(h) {
    const d = VEHICLES[h.kind];
    let k = 0;
    for (let z = h.z - 9; z <= h.z + 9; z += 1) k = Math.max(k, Math.abs(this.curvature(z)));
    return { z: h.z, len: d[2] + 3.5, need: d[0] * 2 + 0.25 + (h.gap ?? 3.2) + Math.min(1.1, k * 11) };
  }

  /** `n` potholes somewhere in the `len` metres from z0, nearest first. */
  dig(r, n, z0, len) {
    const out = [];
    for (let i = 0; i < n; i++) { const z = z0 + r() * len; out.push({ z, u: (r() * 2 - 1) * (this.halfAt(z) - 0.9), r: 0.5 + r() * 0.55, d: (0.07 + r() * 0.1) * Math.min(1.4, this.roughAt(z)) }); }
    return out.sort((a, b) => a.z - b.z);
  }

  // What an endless road answers differently at different places. These are the same all along one of the ten roads.
  halfAt() { return this.halfBase; }
  roughAt() { return this.rough; }
  zonesNear() { return this.zones; }
  fitsNear() { return this.fits; }
  potholesNear() { return this.potholes; }

  /** Eases the hills until a loaded tipper can climb them. */
  tame(maxG) {
    for (let i = 0; i < 90; i++) {
      let g = 0;
      for (let z = 6; z < this.length; z += 2) g = Math.max(g, Math.abs(Math.tan(this.pitch(z))));
      if (g <= maxG) break;
      for (const w of this.hills) w.a *= 0.955;
    }
  }

  env(z) { // corners fade out at the start pad and in the yard
    return smooth(START_PAD - 6, START_PAD + 34, z) * (1 - smooth(this.yard0 - 34, this.yard0 + 2, z));
  }

  rawX(z) {
    let x = 0;
    for (const w of this.waves) x += w.a * Math.sin(w.k * z + w.p);
    return x;
  }

  baseX(z) {
    const t = this.turnNear(z), line = (q) => this.rawX(q) * this.env(q);
    return t ? roundTurn(t, this.side, z, line) : line(z);
  }
  /** The hairpin that z belongs to, if any. */
  turnNear(z) { for (const t of this.turns) if (Math.abs(z - t.z) < reach(t)) return t; return null; }
  /** How tight the line may turn at z, and how hard it may be pulled off the drawn one: a hairpin is meant to be what it is. */
  limits(z, minR) { const t = this.turnNear(z); return t && inTurn(t, z) ? [t.r * 0.94, 0.15] : [minR, 3]; }
  /**
   * The centre line, solved once per metre. It follows the designed curve, but bridges come out dead straight and
   * only the bends too tight for a tipper get eased. (Least squares on position and bending, a banded solve.)
   */
  layLine(minR) {
    const n = this.length + 61, o = 30, base = new Float64Array(n), bend = new Float64Array(n).fill(3);
    for (let i = 0; i < n; i++) base[i] = this.baseX(i - o);
    if (this.turns.length) { const at = minR; minR = new Float64Array(n); for (let i = 0; i < n; i++) [minR[i], bend[i]] = this.limits(i - o, at); }
    for (const q of this.zones) if (q.type === 'bridge') for (let i = Math.floor(q.z - 10 + o); i <= q.z + q.len + 6 + o; i++) bend[i] = 3e5;
    this.line = easeLine(base, bend, minR, 1.03);
  }
  cx(z) {
    const x = this.line, f = clamp(z + 30, 1, x.length - 3), i = Math.floor(f), t = f - i;
    const a = x[i - 1], b = x[i], c = x[i + 1], d = x[i + 2];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  slope(z) { return (this.cx(z + 0.25) - this.cx(z - 0.25)) * 2; }
  yaw(z) { return Math.atan(this.slope(z)); }
  /** Signed curvature of the centre line. */
  curvature(z) {
    const a = this.slope(z - 1), b = this.slope(z + 1), m = (a + b) / 2;
    return (b - a) / 2 / Math.pow(1 + m * m, 1.5);
  }

  hy(z) { return this.heights ? this.heights.at(z) : this.waveY(z); }
  /** The gentle hills that every road has. */
  waveY(z) {
    let y = this.grade * z;
    const e = smooth(START_PAD - 4, START_PAD + 70, z) * (1 - smooth(this.yard0 - 75, this.yard0 - 4, z));
    for (const w of this.hills) y += w.a * (Math.sin(w.k * z + w.p) - Math.sin(w.p)) * e;
    return y;
  }
  pitch(z) { return Math.atan2(this.hy(z + 0.5) - this.hy(z - 0.5), Math.hypot(1, this.cx(z + 0.5) - this.cx(z - 0.5))); }

  zoneSum(type, z, fade = 7) {
    let s = 0;
    for (const q of this.zonesNear(z)) if (q.type === type && z > q.z - fade && z < q.z + q.len + fade) s += (q.amount ?? 1) * plateau(q.z, q.z + q.len, fade, z);
    return s;
  }

  inYard(z) { return smooth(this.yard0 - 7, this.yard0 + 3, z) * (1 - smooth(this.length + 1, this.length + 9, z)); }

  /** Distance from the centre to the drop-side edge, before jagged detail. */
  halfDrop(z) {
    const w = this.halfAt(z) + 0.22 * noise1(z * 0.07, this.seed + 3) + this.zoneSum('wide-drop', z) - this.zoneSum('narrow', z);
    return lerp(this.fit(w, z), 6.2, this.inYard(z));
  }
  fit(w, z) {
    for (const f of this.fitsNear(z)) if (Math.abs(z - f.z) < f.len + 9) w = lerp(w, Math.max(w, f.need - this.halfWall(z)), plateau(f.z - f.len, f.z + f.len, 9, z));
    return w;
  }
  halfWall(z) {
    const w = this.halfAt(z) + 0.2 * noise1(z * 0.09, this.seed + 5) + this.zoneSum('wide-wall', z);
    return lerp(w, 13.5, this.inYard(z)) + 1.2 * (1 - smooth(4, 18, z));
  }
  /** Broken outline of the drop-side edge. */
  edge(z) {
    const calm = 1 - this.inYard(z);
    return this.halfDrop(z) + calm * (0.2 * noise1(z * 0.75, this.seed + 9) + 0.1 * noise1(z * 1.9, this.seed + 10)) - this.slabCut(z);
  }
  /** Where a loose slab lies the solid ground stops short, so the slab spans air. */
  slabCut(z) {
    for (const q of this.zonesNear(z)) if (q.type === 'slabs' && z > q.z && z < q.z + q.len) return 1.25 * plateau(q.z + 0.4, q.z + q.len - 0.4, 0.4, z);
    return 0;
  }
  gap(z) { // depth of a gully that a bridge crosses
    let g = 0;
    for (const q of this.zonesNear(z)) if (q.type === 'bridge') g = Math.max(g, plateau(q.z + 0.8, q.z + q.len - 0.8, 0.9, z));
    return g;
  }
  bank(z) { // + means the road tips outwards, towards the drop
    return (0.018 + this.zoneSum('bank', z, 9) * 0.1) * (1 - this.inYard(z));
  }
  wet(z) { return clamp(this.water(z, 2) + this.zoneSum('mud', z, 4), 0, 1); }
  /** Running water over the road: a stream, or a ford, which is wide and deep. */
  water(z, fade) { return this.zoneSum('stream', z, fade) + this.zoneSum('ford', z, fade); }
  /** How deep the water stands on the road, in metres. */
  waterDepth(z) { return 0.5 * this.zoneSum('ford', z, 4); }
  /** How far the rock reaches out over the road, 0 to 1. */
  hang(z) { return this.zoneSum('overhang', z, 5); }
  /** How thick the fog is, 0 to 1. */
  fogAt(z) { let k = 0; for (const q of this.def.fog || []) k = Math.max(k, plateau(q.z, q.z + q.len, 35, z)); return k; }

  /**
   * Road height for a point u metres to the side. Where the road runs diagonally, "sideways" at a fixed z is also a step
   * along the road, so the height is read at the nearest point of the centre line. Otherwise climbs would tilt the road.
   */
  hAt(u, z) {
    const s = this.slope(z);
    return this.hy(z + (this.side * clamp(u, -9, 16) * s) / Math.sqrt(1 + s * s));
  }

  /** Height of the drivable surface. */
  roadY(u, z) {
    const yard = this.inYard(z);
    const calm = 1 - 0.8 * yard;
    const bridge = this.zoneSum('bridge', z, 5);
    const rough = this.roughAt(z) * calm * (1 - 0.8 * Math.min(1, bridge)) * smooth(3, 18, z);
    let y = this.hAt(u, z) + this.bank(z) * u;
    const rut = Math.exp(-(((Math.abs(u) - 0.98) / 0.3) ** 2));
    y += rough * (-0.055 * rut + 0.05 * noise2(u * 0.5, z * 0.32, this.seed + 21) + 0.032 * noise2(u * 1.3, z * 0.95, this.seed + 22));
    const mud = this.zoneSum('mud', z, 4);
    if (mud > 0) y += mud * (-0.09 * rut + 0.07 * noise2(u * 0.9, z * 0.6, this.seed + 23) - 0.04);
    const stream = this.zoneSum('stream', z, 3);
    if (stream > 0) y -= stream * (0.2 + 0.07 * noise2(u * 1.1, z * 1.1, this.seed + 24));
    const ford = this.zoneSum('ford', z, 4);
    if (ford > 0) y -= ford * (0.62 + 0.05 * noise2(u * 0.9, z * 0.9, this.seed + 28));
    // old landslides spill over the mountain side of the road and tip you outwards
    const slide = this.zoneSum('slide', z, 5);
    if (slide > 0) {
      const t = smooth(-1.7, this.halfWall(z) + 0.4, u);
      y += slide * t * (1.15 + 0.3 * noise2(u * 0.8, z * 0.45, this.seed + 25)) + slide * 0.07 * noise2(u * 1.7, z * 1.4, this.seed + 26);
    }
    if (bridge < 0.05 && yard < 0.05) {
      for (const p of this.potholesNear(z)) {
        if (p.z > z + 1.6) break;
        const dz = z - p.z;
        if (dz > 1.6) continue;
        const d = ((u - p.u) ** 2 + dz * dz) / (p.r * p.r);
        if (d < 4) y -= p.d * rough * Math.exp(-d * 1.4);
      }
    }
    return y - this.gap(z) * 26 * (1 + 0.12 * noise2(u * 0.4, z * 0.8, this.seed + 27));
  }

  /** World point for a sideways distance on the road surface. */
  roadPoint(u, z, out = {}) {
    const s = this.slope(z);
    out.x = this.cx(z) + this.side * u * Math.sqrt(1 + s * s);
    out.y = this.roadY(u, z);
    out.z = z;
    return out;
  }
  /** Sideways distance of a world point from the centre. */
  uAt(x, z) {
    const s = this.slope(z);
    return (this.side * (x - this.cx(z))) / Math.sqrt(1 + s * s);
  }

  /** Point on the cliff below (i in DROP) or the wall above (i in WALL). */
  dropPoint(i, z, out = {}) {
    const [o0, d0] = DROP[i];
    const st = lerp(this.steep, 0.6 + this.steep * 0.4, smooth(20, 80, o0));
    const e = this.edge(z);
    const base = this.roadY(-e, z);
    const near = smooth(0.4, 3, d0), far = smooth(8, 70, d0);
    let o = o0 * (i < 3 ? 1 : st);
    let y = base - d0 * (i < 3 ? 1 : this.depth);
    const rock = ridged3(z * 0.085, y * 0.07, 1.5, this.seed + 40, 4) - 0.55;
    const cracks = ridged3(z * 0.33, y * 0.24, 4.5, this.seed + 44, 3) - 0.55;
    o += near * (rock * (3.2 + 14 * far) + cracks * 1.5);
    y += near * noise3(z * 0.2, i * 0.9, 2.2, this.seed + 46) * (0.5 + 4 * far);
    o += this.gap(z) * near * -4;
    if (this.heights) y -= smooth(25, 97, d0) * Math.max(0, this.hy(z) - this.datum); // from high up it is further down to the water
    if (i === 0) { o = -0.3; y -= 0.05; } // tuck under the road sheet so no crack shows
    const s = this.slope(z), k = lerp(Math.sqrt(1 + s * s), 1, smooth(6, 50, o));
    out.x = this.cx(z) - this.side * (e + (i ? Math.max(o, 0.12) : o)) * k;
    out.y = y;
    out.z = z;
    return out;
  }
  wallPoint(i, z, out = {}) {
    const [o0, d0] = WALL[i];
    const w = this.halfWall(z);
    const base = this.roadY(w, z);
    const st = lerp(this.steep, 0.6 + this.steep * 0.4, smooth(20, 80, o0));
    const near = smooth(0.15, 3, d0), far = smooth(8, 70, d0);
    let o = o0 * (i < 3 ? 1 : st);
    let y = base + d0;
    const rock = ridged3(z * 0.08, y * 0.075, 8.5, this.seed + 60, 4) - 0.5;
    const cracks = ridged3(z * 0.36, y * 0.27, 3.5, this.seed + 64, 3) - 0.5;
    o -= near * (rock * (2.4 + 13 * far) + cracks * 1.2);
    y += near * noise3(z * 0.21, i * 0.9, 6.2, this.seed + 66) * (0.35 + 4 * far);
    if (i < 6) o = Math.max(o, 0.25 * i); // never lean over the wheels
    o += this.gap(z) * (4 + 5 * smooth(0, 14, d0)) + this.water(z, 3) * 1.6 * smooth(0.4, 6, d0);
    const hang = i > 2 && i < 9 ? this.hang(z) : 0;
    if (hang > 0) { const [a, b] = HANG.wall[i] || HANG.lip[i], out = HANG.wall[i] ? a : a - w; o = lerp(o, out - cracks * 0.7, hang); y = lerp(y, base + b + rock * 0.4, hang); }
    if (i === 0) { o = -0.3; y -= 0.05; }
    const s = this.slope(z), k = lerp(Math.sqrt(1 + s * s), 1, smooth(6, 50, o));
    out.x = this.cx(z) + this.side * (w + o) * k;
    out.y = y + (i ? this.gap(z) * 24 * (1 - smooth(0, 26, d0)) : 0); // the first row stays joined to the gully floor
    out.z = z;
    return out;
  }

  /**
   * One sheet of ground from z0 to z1, `rows` of `cols` points, dz apart: { pos: Float32Array, idx: Uint32Array, cols, rows, u: Float32Array, dz, z0 }.
   * `road` carries the fine detail, two rows to a step; the cliffs, `drop` and `wall`, are coarser.
   * Columns run from drop to mountain; the winding depends on which side the mountain is.
   */
  sheet(name, z0, z1, step = 1) { const q = this.begin(name, z0, z1, step); this.fill(q); return q; }
  /** The same with nothing in it yet, for whoever would rather have it a few rows at a time. */
  begin(name, z0, z1, step = 1) {
    const cols = name === 'road' ? ROAD_COLS : name === 'drop' ? DROP.length : WALL.length, dz = name === 'road' ? 0.5 * step : step, rows = Math.round((z1 - z0) / dz) + 1;
    return { pos: new Float32Array(cols * rows * 3), idx: new Uint32Array((cols - 1) * (rows - 1) * 6), cols, rows, u: new Float32Array(cols * rows), dz, z0, name, filled: 0 };
  }
  /** Works out the next `count` rows of a sheet, and says whether that was the last of them. */
  fill(sheet, count = Infinity) {
    const { name, pos, idx, u, cols, rows, dz, z0 } = sheet, flip = this.side > 0, p = {}, nD = DROP.length, road = name === 'road';
    const point = road ? (c, z) => {
      const a = -this.edge(z), b = this.halfWall(z), u = lerp(a, b, c / (ROAD_COLS - 1));
      this.roadPoint(u, z, p);
      return u;
    } : name === 'drop' ? (c, z) => { const i = nD - 1 - c; this.dropPoint(i, z, p); return -DROP[i][1]; } : (c, z) => { this.wallPoint(c, z, p); return WALL[c][1]; };
    const end = Math.min(rows, sheet.filled + count);
    let q = sheet.filled * (cols - 1) * 6;
    for (let r = sheet.filled; r < end; r++) {
      const z = z0 + r * dz;
      for (let c = 0; c < cols; c++) {
        const n = r * cols + c;
        u[n] = point(c, z);
        pos[n * 3] = p.x;
        pos[n * 3 + 1] = p.y;
        pos[n * 3 + 2] = p.z;
        if (r < rows - 1 && c < cols - 1) {
          const a = n, b = n + 1, d = n + cols, e = n + cols + 1;
          if (flip) { idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e; }
          else { idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = b; idx[q++] = e; idx[q++] = d; }
        }
      }
    }
    sheet.filled = end;
    return end === rows;
  }

  /** The whole ground, or a range of it, as separate sheets. */
  build(range, step = 1) {
    if (!range && this.sheets) return this.sheets;
    const [z0, z1] = range || [-14, this.length + 14], out = {};
    for (const name of ['road', 'drop', 'wall']) out[name] = this.sheet(name, z0, z1, step);
    if (!range) this.sheets = out;
    return out;
  }
}
