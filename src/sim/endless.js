import { Track, easeLine } from './track.js';
import { planLeg, hardness, LEG } from './planner.js';
import { Heights } from './shape.js';
import { rng, noise1, lerp, clamp, smooth } from './noise.js';
import { ENDLESS } from '../levels.js';

/*
 * One road without an end. It is laid in legs of 100 m, each with its own hazards, and stays laid: a leg never changes once it is there,
 * whichever way it was reached. Like the ten roads it is a plain function of z, so any piece of it can be drawn or driven on by itself.
 */
export { LEG };
export const PIECE = 25; // metres of ground that are worked out, and stood on, at a time
const FOGGY = { monsoon: 0.12, snow: 0.16, gorge: 0.3 }; // the lower, the more of it
const SPARE = 100; // metres either side that a leg's line is solved with, so that neighbours agree where they meet
const FAR = 1e9; // as good as endless, and still a number that can be counted with
const HIGH = 42; // how far the road may climb above, or sink below, where it began
const LANDS = [{ theme: 'coast' }, { theme: 'monsoon', rain: 0.5, steep: 1.5 }, { theme: 'gorge' }, { theme: 'snow' }];

/** The road that belongs to a number. The same number always gives the same road. */
export function endlessLevel(seed) {
  const r = rng(seed * 6007 + 3), { theme, rain, steep } = LANDS[Math.floor(r() * LANDS.length)];
  return { ...ENDLESS, endless: true, ready: true, theme, rain, milestones: [], hazards: [], track: { seed, side: r() < 0.5 ? 1 : -1, ...(steep && { steep }) } };
}

export class EndlessTrack extends Track {
  constructor(level) {
    super({ ...level.track, theme: level.theme, length: FAR, bends: [[19, 135], [2.9, 61]], hills: [[2.6, 190], [0.3, 55]] });
  }

  /** Nothing yet: legs are laid as they are needed. Only the first climb is eased, where the hills begin. */
  lay() {
    this.legs = new Map();
    this.last = -1; // the furthest leg whose line is solved
    this.line = new Float64Array(1024);
    this.fits = [];
    this.sections = new Map();
    const steep = () => { let g = 0; for (let z = 0; z < 130; z++) g = Math.max(g, Math.abs(this.waveY(z + 0.5) - this.waveY(z - 0.5))); return g; };
    while (steep() > 0.125) for (const w of this.hills) w.a *= 0.955;
    this.pieces = []; // for each leg the climb, descent or hairpin it belongs to, or null
    this.rest = 0;
    this.datum = 0;
    this.heights = new Heights(-200, (z) => this.waveY(z), (z) => this.rawX(z + 0.5) * this.env(z + 0.5) - this.rawX(z - 0.5) * this.env(z - 0.5));
    this.shape(3);
    this.extend(0);
  }

  /**
   * Decides on the climbs, descents and hairpins of every leg up to number n, always in order, since each depends on how high the road has got.
   * The first climb comes at 200 m, the first level stretch (for deep water, mud or ice) at 300 m and the first hairpin at 400 m. After that they
   * are drawn, with a leg between them more often than not, and two in five of those are level.
   */
  shape(n) {
    for (let k; (k = this.pieces.length) <= n; ) {
      const z0 = k * LEG, r = rng(this.seed * 5113 + k * 7907 + 17), h = hardness(z0), add = (p, legs = 1) => { for (let i = 0; i < legs; i++) this.pieces.push(p); };
      if (k) this.heights.extend(z0, this.ramps(k - 1));
      const up = this.heights.h[this.heights.h.length - 1];
      const turn = () => { add({ type: 'hairpin', z: z0 + 50, dir: r() < 0.5 ? 1 : -1, r: k === 4 ? 10.5 : lerp(10, 9.6, h) }); this.rest = r() < 0.75 ? 1 : 0; this.due = false; };
      const ramp = (down, legs, grade) => { add({ type: down ? 'descent' : 'climb', z: z0 + 6, len: legs * LEG - 14, grade: down ? -grade : grade }, legs); this.rest = r() < lerp(0.95, 0.55, h) ? 1 : 0; };
      const level = () => add({ type: 'level', z: z0 + 4, len: 92, grade: 0 });
      if (k < 2) add(null);
      else if (k === 3) level();
      else if (k === 2) ramp(false, 1, 0.155);
      else if (k === 4 || this.due) turn();
      else if (this.rest > 0) { this.rest--; if (r() < 0.4) level(); else add(null); }
      else if (r() < 0.3) turn();
      else {
        const down = r() < clamp(0.5 + up / 40, 0, 1), room = HIGH - (down ? -up : up), legs = room > 58 && r() < 0.35 + 0.35 * h ? 2 : 1;
        ramp(down, legs, down ? lerp(0.14, 0.2, r() * (0.4 + 0.6 * h)) : lerp(0.15, 0.22, r() * (0.4 + 0.6 * h)));
        if (down && r() < 0.2 + 0.4 * h) { this.due = true; this.rest = 0; } // round the corner at the bottom of the hill
      }
    }
    this.heights.extend((this.pieces.length - 1) * LEG, this.ramps(this.pieces.length - 1));
  }
  /** The climbs and descents felt on a leg or the one before. */
  ramps(k) { return [...new Set([this.pieces[k - 1], this.pieces[k]])].filter((p) => p?.grade !== undefined); }
  pieceAt(z) { const k = Math.floor(z / LEG); if (k >= this.pieces.length) this.shape(k); return this.pieces[k] || null; }
  turnNear(z) { const p = z > 0 ? this.pieceAt(z) : null; return p?.type === 'hairpin' ? p : null; }
  hy(z) { if (z + 3 > this.heights.end && z < FAR / 2) this.shape(Math.ceil((z + 3) / LEG) + 1); return this.heights.at(z); }

  /** Lays the road until everything up to toZ can be asked for. */
  extend(toZ) {
    while (this.solvedTo < toZ) {
      const n = this.last + 1;
      this.plan(n); this.plan(n + 1);
      const x = this.solve(n), from = n ? n * LEG : -30;
      if (n * LEG + LEG + 30 > this.line.length) { const more = new Float64Array(this.line.length * 2); more.set(this.line); this.line = more; }
      for (let z = from; z < n * LEG + LEG; z++) this.line[z + 30] = x[z - n * LEG + SPARE];
      this.last = n;
      const leg = this.legs.get(n);
      leg.fits = leg.hazards.filter((h) => h.type === 'parked').map((h) => this.fitFor(h));
    }
  }
  get solvedTo() { return (this.last + 1) * LEG - 5; }

  /** Decides what is on a leg. */
  plan(n) {
    if (this.legs.has(n)) return;
    const r = rng(this.seed * 7919 + n * 104729 + 1), z0 = n * LEG, most = (f) => (a, b) => { let m = 0; for (let z = Math.floor(a); z < b + 1; z++) m = Math.max(m, Math.abs(f(z))); return m; }, rise = (z) => this.hy(z + 0.5) - this.hy(z - 0.5);
    let plain = null; // the line as it runs without a bridge on this leg
    const leg = planLeg(n, r, {
      theme: this.def.theme, last: this.legs.get(n - 1)?.last ?? null, piece: this.pieceAt(z0 + 1),
      gradeOver: most(rise),
      climbOver: (a, b) => { let m = 1; for (let z = Math.floor(a); z < b + 1; z++) m = Math.min(m, rise(z)); return m; },
      bendOver: most((z) => (plain ||= this.probe(this.solve(n))).curvature(z - n * LEG + SPARE - 30)),
      bridgeFits: (zone) => this.bridgeFits(n, zone),
    });
    leg.fits = [];
    const from = n ? 2 : 26, holes = Math.round(lerp(4, 10, hardness(z0 + LEG / 2)) * (LEG - from) / (LEG - 2));
    leg.potholes = this.dig(r, holes, z0 + from, LEG - 2 - from);
    this.legs.set(n, leg);
  }

  /** The centre line of a leg and the spare metres on both sides of it. Always the same number of tries, or legs would not agree. */
  solve(n, zones = [n - 1, n, n + 1].flatMap((i) => this.legs.get(i)?.zones || [])) {
    const a = n * LEG - SPARE, len = LEG + SPARE * 2 + 1, base = new Float64Array(len), bend = new Float64Array(len), least = new Float64Array(len);
    for (let i = 0; i < len; i++) { base[i] = this.baseX(a + i); [least[i], bend[i]] = this.limits(a + i, 12.5); }
    for (const q of zones) if (q.type === 'bridge') bend.fill(3e5, Math.max(0, Math.floor(q.z - 30 - a)), Math.max(0, Math.floor(q.z + q.len + 10 - a) + 1));
    return easeLine(base, bend, least, 0);
  }

  /** Something that measures the bends of a line that is not part of the road, or not yet. */
  probe(line) { return Object.assign(Object.create(Track.prototype), { line }); }

  /** Can a bridge go there? It needs a straight run-up for a long truck, and must not squeeze the bends around it. */
  bridgeFits(n, zone) {
    const probe = this.probe(this.solve(n, [...(this.legs.get(n - 1)?.zones || []), zone]));
    for (let z = n * LEG - 30; z <= n * LEG + LEG + 2; z += 0.5) {
      if (Math.abs(probe.curvature(z - n * LEG + SPARE - 30)) > 1 / (z >= zone.z - 22 && z <= zone.z + zone.len + 5 ? 40 : 12)) return false;
    }
    return true;
  }

  /**
   * 25 m of one sheet of ground, worked out once for both the physics and the picture. The picture wants a metre more at each end (or the light
   * would show where two pieces meet); `inner` is the part without it, looking into the same numbers.
   * Asked for a `few` rows it does only that many now, and returns nothing until all of them are there.
   */
  section(name, s, few) {
    const key = name + s, have = this.sections.get(key);
    if (have) return this.fill(have, few) ? have : null;
    const z0 = s * PIECE, q = this.begin(name, z0 - 1, z0 + PIECE + 1), pad = Math.round(1 / q.dz), rows = q.rows - pad * 2, w = q.cols;
    q.inner = { pos: q.pos.subarray(pad * w * 3, (pad + rows) * w * 3), u: q.u.subarray(pad * w, (pad + rows) * w), idx: q.idx.subarray(0, (rows - 1) * (w - 1) * 6), cols: w, rows, dz: q.dz, z0 };
    this.sections.set(key, q);
    return this.fill(q, few) ? q : null;
  }
  has(name, s) { const q = this.sections.get(name + s); return !!q && q.filled === q.rows; }
  /** Lets go of the pieces that lie outside z0 to z1. */
  forget(z0, z1) { for (const [k, q] of this.sections) if (q.inner.z0 + PIECE < z0 || q.inner.z0 > z1) this.sections.delete(k); }

  // bends grow, and the big ones drift out of step so that no stretch repeats another
  rawX(z) {
    const [big, small] = this.waves;
    return (0.65 + 0.35 * hardness(z)) * (big.a * Math.sin(big.k * z + big.p + 1.2 * noise1(z * 0.004, this.seed + 1)) + small.a * Math.sin(small.k * z + small.p));
  }

  /** Banks of fog drift over some of the lands, though never over the start. */
  fogAt(z) { const t = FOGGY[this.def.theme]; return t ? smooth(t, t + 0.22, noise1(z * 0.0065, this.seed + 71)) * smooth(130, 200, z) : 0; }
  halfAt(z) { return lerp(2.7, 2.4, hardness(z)); }
  roughAt(z) { return lerp(0.8, 1.35, hardness(z)); }
  potholesNear(z) { return this.legs.get(Math.floor(z / LEG))?.potholes || NONE; }
  fitsNear(z) { return this.legs.get(Math.floor(z / LEG))?.fits || NONE; }
  /** Everything whose edges can be felt at z: what is on this leg, and what the neighbours have close to it. */
  zonesNear(z) {
    const n = Math.floor(z / LEG), leg = this.legs.get(n);
    if (!leg) return NONE;
    if (leg.near) return leg.near;
    const a = this.legs.get(n - 1), b = this.legs.get(n + 1), near = [...(a?.zones || []).filter((q) => q.z + q.len > n * LEG - 12), ...leg.zones, ...(b?.zones || []).filter((q) => q.z < n * LEG + LEG + 12)];
    if (b) leg.near = near;
    return near;
  }
}
const NONE = [];
