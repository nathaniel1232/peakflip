// Small math helpers shared by the browser game and the Node bake tools. No imports.

export const TAU = Math.PI * 2;
/** Cheats bend these two: k = gravity while in the air, j = strength of a jump on foot. */
export const GRAV = { k: 1, j: 1 };
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => sat((x - a) / (b - a));
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const remap = (x, a, b, c, d) => c + (d - c) * sat((x - a) / (b - a));
/** Frame-rate independent exponential approach. rate = 1/seconds to close 63% of the gap. */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const angleDiff = (from, to) => wrapAngle(to - from);
export const dampAngle = (a, b, rate, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));
export const moveToward = (a, b, d) => (Math.abs(b - a) <= d ? b : a + Math.sign(b - a) * d);
export const hypot2 = (x, z) => Math.sqrt(x * x + z * z);
export const mod = (a, n) => ((a % n) + n) % n;

/** Seeded random generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.gauss = () => { let u = 0, v = 0; while (!u) u = f(); while (!v) v = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
  return f;
}

/** Integer lattice hash to 0..1 */
export function hash2(x, y, seed = 0) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (seed | 0) * 1274126177;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Gradient noise in -1..1 with quintic fade. */
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g = (ix, iy, dx, dy) => { const a = hash2(ix, iy, seed) * TAU; return Math.cos(a) * dx + Math.sin(a) * dy; };
  const a = g(xi, yi, xf, yf), b = g(xi + 1, yi, xf - 1, yf), c = g(xi, yi + 1, xf, yf - 1), d = g(xi + 1, yi + 1, xf - 1, yf - 1);
  return 1.42 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}

export function fbm2(x, y, oct = 5, seed = 0, lac = 2.03, gain = 0.5) {
  let s = 0, a = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, y, seed + i * 17); n += a; a *= gain; x = x * lac + 31.7; y = y * lac + 11.3; }
  return s / n;
}

/** Ridged multifractal, 0..1, sharp crests. */
export function ridged2(x, y, oct = 6, seed = 0, lac = 2.07, gain = 0.5, sharp = 1) {
  let s = 0, a = 1, n = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let v = 1 - Math.abs(noise2(x, y, seed + i * 23)); v = Math.pow(v, 1 + sharp);
    s += v * a * w; n += a; w = sat(v * 1.6); a *= gain; x = x * lac + 17.1; y = y * lac + 47.9;
  }
  return s / n;
}

/** Catmull-Rom point on a polyline [[x,z,...],...] with centripetal-ish smoothing. t in 0..n-1 */
export function catmull(pts, t, out = []) {
  const n = pts.length, i = clamp(Math.floor(t), 0, n - 2), f = t - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
  for (let k = 0; k < p1.length; k++) {
    const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
    out[k] = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  }
  return out;
}

/** Resample a control polyline into evenly spaced points. Returns array of [x,z,...]. */
export function resample(pts, step) {
  const dense = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const k = Math.max(4, Math.ceil(len / (step * 0.25)));
    for (let j = 0; j < k; j++) dense.push(catmull(pts, i + j / k, []));
  }
  dense.push([...pts[n - 1]]);
  const out = [dense[0]]; let acc = 0;
  for (let i = 1; i < dense.length; i++) {
    let a = dense[i - 1]; const b = dense[i];
    let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (acc + seg >= step) {
      const t = (step - acc) / seg; const p = a.map((v, k) => v + (b[k] - v) * t);
      out.push(p); a = p; seg = Math.hypot(b[0] - a[0], b[1] - a[1]); acc = 0;
    }
    acc += seg;
  }
  const last = dense[dense.length - 1], lo = out[out.length - 1];
  if (Math.hypot(last[0] - lo[0], last[1] - lo[1]) > step * 0.3) out.push(last);
  return out;
}

/** Spring-damper scalar. */
export class Spring {
  constructor(x = 0, k = 120, c = 16) { this.x = x; this.v = 0; this.k = k; this.c = c; }
  step(target, dt) { const n = Math.max(1, Math.ceil(dt / 0.008)); const h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.k * (target - this.x) - this.c * this.v) * h; this.x += this.v * h; } return this.x; }
}
