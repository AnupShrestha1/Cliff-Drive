import { plateau, lerp, clamp } from './noise.js';

/*
 * The big shapes of a road: long climbs and descents, and hairpins. Both are plain functions of z like everything else about a road.
 * A road without any of them never comes here.
 */
export const RAMP_FADE = 14; // metres over which a hill begins and ends
const CUT = 19.5; // metres either side of a hairpin over which the usual bends die away
const YAW = (73 * Math.PI) / 180, ENTRY = 13, ARM = 15, EASE = 7; // how far round it goes each way, the radius of the bend into it, the straight on either side of the point, and how much road it takes to wind the wheel on

/**
 * Height along a road with ramps, kept once a metre. Where there is no ramp the ground follows `wave(z)`; on a ramp it climbs `grade` metres for
 * every metre of road, so where the road runs diagonally (`slope(z)`: metres sideways for each of z) it rises faster in z.
 */
export class Heights {
  constructor(z0, wave, slope) { Object.assign(this, { z0, wave, slope, h: [wave(z0)] }); }
  get end() { return this.z0 + this.h.length - 1; }
  /** Goes on up to z. `ramps`: every { z, len, grade } that can be felt on the way. */
  extend(z, ramps) {
    for (let a = this.end; a < z; a++) {
      let dy = this.wave(a + 1) - this.wave(a);
      for (const q of ramps) {
        const w = plateau(q.z + RAMP_FADE, q.z + q.len - RAMP_FADE, RAMP_FADE, a + 0.5);
        if (w > 0) dy = lerp(dy, q.grade * Math.hypot(1, this.slope(a + 0.5)), w);
      }
      this.h.push(this.h[this.h.length - 1] + dy);
    }
  }
  at(z) {
    const { h } = this, f = clamp(z - this.z0, 1, h.length - 3), i = Math.floor(f), t = f - i, a = h[i - 1], b = h[i], c = h[i + 1], d = h[i + 2];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
}

const made = new Map();
/** The line round a hairpin of radius r: { half: metres of z on either side of its point, x: how far out it is every quarter of a metre }. */
export function hairpin(r) {
  if (made.has(r)) return made.get(r);
  const pts = [], ds = 0.02, first = ENTRY * YAW, straight = first + ARM, end = straight + r * YAW;
  // the way it points after s metres; sum(s) adds that up, and the mean over EASE metres is a bend that comes on and goes off gently
  const raw = (s) => (s < 0 ? 0 : s < first ? s / ENTRY : s < straight ? YAW : s < end ? YAW - (s - straight) / r : -raw(end * 2 - s));
  let x = 0, z = 0, mean = 0;
  for (let q = -EASE * 1.5; q < -EASE / 2; q += ds) mean += raw(q) * (ds / EASE);
  for (let s = -EASE / 2; s <= end; s += ds) {
    mean += (raw(s + EASE / 2) - raw(s - EASE / 2)) * (ds / EASE);
    const a = mean;
    pts.push([z, x]);
    z += Math.cos(a) * ds; x += Math.sin(a) * ds;
  }
  const half = z, out = [];
  for (let q = 0, i = 0; q <= half + 0.25; q += 0.25) { while (i < pts.length - 2 && pts[i + 1][0] < q) i++; const [a, b] = [pts[i], pts[i + 1]]; out.push(Math.min(x, lerp(a[1], b[1], (q - a[0]) / (b[0] - a[0])))); }
  const shape = { half, x: out };
  made.set(r, shape);
  return shape;
}
/** How much of the road, in z, belongs to a hairpin whose point is at t.z. */
export const reach = (t) => hairpin(t.r).half + CUT;
/** Is z on the hairpin itself, rather than on the way to it? */
export const inTurn = (t, z) => Math.abs(z - t.z) < hairpin(t.r).half + 1;
/** Where the line runs near a hairpin { z, r, dir: +1 into the mountain, -1 out round a spur }. `line(z)` is where it would run without. */
export function roundTurn(t, side, z, line) {
  const { half, x } = hairpin(t.r), d = Math.abs(z - t.z);
  if (d >= half + CUT) return line(z);
  const calm = (line(t.z - half) + line(t.z + half)) / 2, f = clamp((half - d) * 4, 0, x.length - 1.001), i = Math.floor(f);
  return lerp(line(z), calm, plateau(t.z - half, t.z + half, CUT, z)) + side * t.dir * (d < half ? lerp(x[i], x[i + 1], f - i) : 0);
}
/** The inside of a hairpin is wider, for back wheels that cut the corner, and the outside a little. */
export const turnZones = (t) => {
  const { half } = hairpin(t.r), z = t.z - half + 6, len = half * 2 - 12, inner = t.dir > 0 ? 'wide-drop' : 'wide-wall', outer = t.dir > 0 ? 'wide-wall' : 'wide-drop';
  const way = { z: t.z - half - 14, len: half * 2 + 28, amount: 0.7 }; // the bends that lead into it and out again are nearly as tight, so there is some room there as well
  return [{ type: 'hairpin', z: t.z - half, len: half * 2, dir: t.dir }, { type: inner, z, len, amount: 1.2 }, { type: outer, z, len, amount: 0.5 }, { type: inner, ...way }, { type: outer, ...way }];
};
