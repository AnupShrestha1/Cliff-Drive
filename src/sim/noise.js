// Small seeded noise toolkit shared by the simulation and the view.
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x, y, z, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

/** Value noise in -1..1. */
export function noise3(x, y, z, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  const c = (a, b, d) => hash(xi + a, yi + b, zi + d, seed);
  const r = lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
  return r * 2 - 1;
}
export const noise2 = (x, y, seed = 0) => noise3(x, y, 0.5, seed);
export const noise1 = (x, seed = 0) => noise3(x, 7.3, 0.5, seed);

export function fbm2(x, y, seed = 0, oct = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y, seed + i * 17);
    n += a;
    a *= 0.5;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.1;
  }
  return s / n;
}

/** Ridged noise 0..1, good for broken rock. */
export function ridged3(x, y, z, seed = 0, oct = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(noise3(x, y, z, seed + i * 31));
    s += a * r * r;
    n += a;
    a *= 0.5;
    x = x * 2.1 + 3.1;
    y = y * 2.1 + 9.2;
    z = z * 2.1 + 4.7;
  }
  return s / n;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 1 inside [a,b], falling to 0 over `f` metres outside it. */
export const plateau = (a, b, f, x) => smooth(a - f, a, x) * (1 - smooth(b, b + f, x));
export { lerp };
