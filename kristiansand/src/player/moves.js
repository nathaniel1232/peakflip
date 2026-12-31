// Body clips for moving about in a city: climbing, rolling, sliding, swimming, diving, ladders, cover, grabbing.
// Written in the key language of chars/motion-bake.js. A clip of the same name in chars/clips.js wins over the one here.
import { clip, CLIPS, STAND } from '../chars/motion-bake.js';

const add = (name, dur, o, ...keys) => { if (!CLIPS[name]) clip(name, dur, o, ...keys); };
const TAU = Math.PI * 2, sm = (u) => u * u * (3 - 2 * u), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
/** Key objects in a table [[u, key], ...], every field given in the first row; each field runs smoothly from one row that names it to the next. */
function table(rows) {
  const F = {}; for (const [u, k] of rows) for (const n in k) (F[n] ||= []).push([u, k[n]]);
  return (u) => { const o = {}; for (const n in F) { const L = F[n]; let i = 0; while (i < L.length - 1 && L[i + 1][0] <= u) i++; const a = L[i], b = L[i + 1]; if (!b) { o[n] = a[1]; continue; } const t = sm(clamp((u - a[0]) / (b[0] - a[0]), 0, 1)); o[n] = Array.isArray(a[1]) ? a[1].map((x, j) => x + (b[1][j] - x) * t) : a[1] + (b[1] - a[1]) * t; } return o; };
}
/** Piecewise path: [[u, a, b], ...] */
export function path(P, u, out = [0, 0]) { let i = 0; while (i < P.length - 2 && P[i + 1][0] <= u) i++; const a = P[i], b = P[i + 1], t = sm(clamp((u - a[0]) / (b[0] - a[0]), 0, 1)); out[0] = a[1] + (b[1] - a[1]) * t; out[1] = a[2] + (b[2] - a[2]) * t; return out; }

// ---- climbing: how far the feet are below the edge, and how far in front of it. The body follows the same path in climb.js, so the hands stay on the edge ------
export const HIGH = { T: 1.12, P: [[0, 1.9, -0.4], [0.2, 1.9, -0.4], [0.58, 0.78, -0.34], [0.82, 0.2, -0.08], [1, 0, 0.36]] };
export const MID = { T: 0.74, P: [[0, 1.08, -0.42], [0.2, 1.08, -0.4], [0.55, 0.5, -0.26], [0.82, 0.12, 0.04], [1, 0, 0.36]] };
const HANDS = { lt: [-0.75, 0.05, -0.2], lk: [0.05, 0.15, 1], rt: [0.75, 0.05, -0.2], rk: [-0.05, 0.15, 1], lc: 0.25, rc: 0.25 };
const onEdge = (Q, body, off) => { const at = [0, 0], tb = table(body); return (t, u) => { const k = tb(u); path(Q.P, u, at); if (u < off) { const y = at[0] + 0.03, z = -at[1] + 0.03; k.lg = [0.19, y, z]; k.rg = [-0.19, y, z]; Object.assign(k, HANDS); } else { const w = sm(clamp((u - off) / 0.2, 0, 1)); k.l = [0.12, -0.36 - 0.1 * w, 0.26 - 0.16 * w]; k.r = [0.16, -0.34 - 0.12 * w, 0.22 - 0.16 * w]; } return k; }; };
add('climb_high', HIGH.T, { float: true, fade: 0.1, busy: HIGH.T, fn: onEdge(HIGH, [
  [0, { b: [0, -0.02, 0.0], br: [2, 0, 0], s: [-4, 0, 0], n: [-26, 0, 0], fl: [0.12, 0.12, 0.1, 4, 30], fr: [0.13, 0.3, 0.2, 4, 10], kl: 6, kr: 10, lp: 0, rp: 0, m: [0.2, -0.4, -0.7, 0] }],
  [0.22, { b: [0, -0.02, -0.02], br: [6, 0, 0], fl: [0.12, 0.34, 0.27, 2, -28], fr: [0.14, 0.62, 0.27, 2, -34] }],
  [0.42, { b: [0, 0, 0.04], br: [16, 0, 0], s: [10, 0, 0], n: [-20, 0, 0], fl: [0.12, 0.55, 0.26, 2, -28], fr: [0.14, 0.4, 0.26, 2, -30], lp: 30, rp: 30 }],
  [0.6, { b: [0, 0.02, 0.2], br: [44, 0, 0], s: [20, 0, 0], n: [4, 0, 0], fl: [0.12, 0.12, 0.05, 2, 40], fr: [0.24, 0.62, 0.3, 12, 20], kr: 26, lp: 40, rp: 40 }],
  [0.8, { b: [0.02, -0.28, 0.12], br: [46, 0, 0], s: [22, 0, 0], n: [10, 0, 0], fl: [0.12, 0.16, -0.28, 2, 60], fr: [0.16, 0.2, 0.3, 10, 0], kr: 14 }],
  [1, { b: [0, -0.1, 0], br: [16, 0, 0], s: [12, 0, 0], n: [4, 0, 0], fl: [0.13, 0.05, 0.12, 6, 10], fr: [0.13, 0, 0.02, 10, 6], kl: 4, kr: 4, m: [0.2, -0.1, -0.2, 0] }]], 0.76) });
add('climb_low', MID.T, { float: true, fade: 0.08, busy: MID.T, fn: onEdge(MID, [
  [0, { b: [0, -0.06, 0], br: [14, 0, 0], s: [12, 0, 0], n: [4, 0, 0], fl: [0.12, 0.05, 0.02, 4, 30], fr: [0.13, 0.1, 0.1, 4, 10], kl: 4, kr: 8, lp: 10, rp: 10, m: [0.1, -0.3, -0.5, 0] }],
  [0.3, { b: [0, 0.02, 0.06], br: [30, 0, 0], s: [16, 0, 0], fl: [0.12, 0.3, 0.05, 2, 50], fr: [0.2, 0.72, 0.3, 10, 6], kr: 22 }],
  [0.55, { b: [0, -0.12, 0.14], br: [40, 0, 0], s: [20, 0, 0], n: [8, 0, 0], fl: [0.12, 0.42, -0.22, 2, 60], fr: [0.18, 0.5, 0.3, 10, 0] }],
  [0.8, { b: [0, -0.24, 0.1], br: [34, 0, 0], fl: [0.14, 0.34, 0.12, 6, 20], fr: [0.16, 0.12, 0.1, 10, 0], kr: 10 }],
  [1, { b: [0, -0.08, 0], br: [14, 0, 0], s: [10, 0, 0], n: [3, 0, 0], fl: [0.13, 0.02, 0.16, 6, 0], fr: [0.13, 0, -0.04, 10, 8], kr: 4 }]], 0.66) });

// ---- roll and slide -------------------------------------------------------------------------------------------------------------------------------------
const HIP = table([[0, { y: 0.9 }], [0.12, { y: 0.66 }], [0.28, { y: 0.62 }], [0.45, { y: 0.55 }], [0.58, { y: 0.34 }], [0.7, { y: 0.24 }], [0.84, { y: 0.46 }], [1, { y: 0.84 }]]);
const tuck = (deg, y, z, hip) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [hip + y * c - z * s, y * s + z * c]; };
add('roll', 0.74, { float: true, fade: 0.06, busy: 0.62, fn: (t, u) => {
  const a = 360 * (u < 0.5 ? 0.5 * (2 * u) ** 1.35 : 1 - 0.5 * (2 - 2 * u) ** 1.35), hip = HIP(u).y, in_ = sm(clamp(u / 0.2, 0, 1)) * sm(clamp((1 - u) / 0.22, 0, 1)), y = -0.86 + 0.46 * in_, z = 0.02 + 0.2 * in_, L = tuck(a, y, z + 0.05, hip), R = tuck(a, y, z - 0.05, hip), k = { b: [0, hip - 0.94, 0], br: [a, 0, 6 * in_], s: [58 * in_, 0, 0], n: [a + 50 * in_, 0, 0], fl: [0.12, Math.max(0, L[0] - 0.08), L[1], 4, a], fr: [0.13, Math.max(0, R[0] - 0.08), R[1], 6, a], kl: 8 * in_, kr: 10 * in_, lc: 0.4, rc: 0.4, m: [0, -0.4, -0.8, 0.6 * in_] };
  k.l = [0.1, -0.4 + 0.12 * in_, 0.12 + 0.24 * in_]; k.r = [0.12, -0.4 + 0.12 * in_, 0.12 + 0.24 * in_]; return k; } });
add('slide', 0.6, { float: true, loop: true, fade: 0.1, fn: (t) => { const w = Math.sin(t / 0.6 * TAU); return { b: [0, -0.69 + 0.008 * w, -0.12], br: [-34, 8, -6], s: [18, -6, 4], n: [2, 0, 0], fl: [0.1, 0.07 + 0.01 * w, 0.68, 4, -50], fr: [0.3, 0.03, 0.12, 50, 30], kl: 0, kr: 46, l: [0.3, -0.1 + 0.02 * w, 0.32], rg: [-0.44, 0.1, -0.42], rt: [-0.6, 0.1, -0.5], rk: [0, -0.4, -0.9], lc: 0.1, rc: 0.1, m: [0.4, 0.1, 0.4, 0] }; } });

// ---- water: the feet point is 1.32 m below the surface -------------------------------------------------------------------------------------------------------
const FROG = table([ // arms and legs of the breast stroke over one stroke
  [0, { arm: [0.03, 0.5, 0.08], leg: [0.09, -0.86, 0.02], up: 80, kn: 2, out: 0, hd: 0 }], [0.22, { arm: [0.08, 0.5, 0.06], leg: [0.09, -0.86, 0.02], up: 80, out: 0, hd: 0 }], [0.42, { arm: [0.42, 0.22, 0.14], leg: [0.1, -0.84, 0.02], up: 76, kn: 4, hd: -8 }],
  [0.6, { arm: [0.02, 0.0, 0.33], leg: [0.26, -0.5, 0.24], up: 52, kn: 44, out: 30, hd: -10 }], [0.76, { arm: [-0.02, 0.32, 0.25], leg: [0.42, -0.66, 0.12], up: 34, kn: 34, out: 46, hd: -4 }], [0.9, { arm: [0.02, 0.5, 0.08], leg: [0.16, -0.84, 0.03], up: 74, kn: 8, out: 8, hd: 0 }], [1, { arm: [0.03, 0.5, 0.08], leg: [0.09, -0.86, 0.02], up: 80, kn: 2, out: 0, hd: 0 }]]);
/** Breast stroke with the body tilted: 90 is flat, 130 head down, 40 towards the light. */
const frog = (tilt, hip, low = false) => (t, u) => { const q = FROG(u), a = tilt * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), f = [hip + q.leg[1] * c - q.leg[2] * s, q.leg[1] * s + q.leg[2] * c], bob = low ? 0 : 0.03 * Math.sin((u - 0.35) * TAU); return { b: [0, hip - 0.94 + bob, -0.2 * s], br: [tilt, 0, 0], s: [-8 + q.hd, 0, 0], n: [tilt - 74 + q.hd, 0, 0], l: q.arm, r: q.arm, lc: 0.1, rc: 0.1, fl: [q.leg[0], f[0] - 0.05 + bob, f[1] - 0.2 * s, q.out, q.up + tilt - 80], fr: [q.leg[0], f[0] - 0.05 + bob, f[1] - 0.2 * s, q.out, q.up + tilt - 80], kl: q.kn, kr: q.kn, m: [low ? 0 : 0.25, -0.1, 0.1, 0] }; };
add('swim', 1.5, { float: true, loop: true, fade: 0.3, fn: frog(76, 1.16) }); add('dive', 1.7, { float: true, loop: true, fade: 0.35, fn: frog(90, 1.14, true) }); add('dive_down', 1.5, { float: true, loop: true, fade: 0.35, fn: frog(138, 1.2, true) }); add('dive_up', 1.5, { float: true, loop: true, fade: 0.35, fn: frog(34, 1.05, true) });
add('crawl', 1.15, { float: true, loop: true, fade: 0.25, fn: (t, u) => {
  const a = u * TAU, arm = (p) => { const s = Math.sin(p), c = Math.cos(p); return [s < 0 ? 0.08 + 0.2 * -s : 0.06, 0.47 * c + (s < 0 ? 0.08 * -s : 0), s > 0 ? 0.44 * s : 0.26 * s]; }, leg = (p) => [0.09, 0.99 + 0.11 * Math.sin(p), -1.05, 0, 78 + 10 * Math.cos(p)], tw = Math.sin(a) * 26;
  return { b: [0, 0.2, -0.2], br: [83, 0, 0], s: [-6, tw, 0], n: [6, -tw * 0.7 - (tw > 14 ? (tw - 14) * 3 : 0), 0], l: arm(a), r: arm(a + Math.PI), lc: 0.1, rc: 0.1, fl: leg(a * 3), fr: leg(a * 3 + Math.PI), kl: 2, kr: 2, m: [0.3, -0.2, -0.2, 0] }; } });
add('tread', 1.7, { float: true, loop: true, fade: 0.35, fn: (t, u) => { const a = u * TAU, s = Math.sin(a), c = Math.cos(a); return { b: [0, -0.02 + 0.015 * s, -0.02], br: [13, 0, 0], s: [4, 0, 0], n: [-4, 0, 0], l: [0.3 + 0.13 * c, -0.2 + 0.03 * s, 0.3 - 0.05 * c], r: [0.3 + 0.13 * c, -0.2 + 0.03 * s, 0.3 - 0.05 * c], lo: [60, 10 * c, 0], ro: [60, 10 * c, 0], lc: 0.1, rc: 0.1, fl: [0.2 + 0.07 * c, 0.24 + 0.08 * s, -0.02 + 0.2 * c, 12, 34], fr: [0.2 - 0.07 * c, 0.24 - 0.08 * s, -0.02 - 0.2 * c, 12, 34], kl: 18, kr: 18, m: [0.2, 0, 0.1, 0] }; } });

// ---- ladder: one loop is 0.6 m up --------------------------------------------------------------------------------------------------------------------------
export const RUNG = 0.6;
add('ladder', 1, { float: true, loop: true, fade: 0.15, fn: (t, u) => {
  const g = (p) => { p -= Math.floor(p); return p < 0.5 ? [0.15 - 0.6 * p, 0] : [-0.15 + 0.3 * sm((p - 0.5) * 2), Math.sin((p - 0.5) * TAU) * 0.07]; }, L = g(u), R = g(u + 0.5), A = g(u + 0.25), B = g(u + 0.75); return { b: [0, -0.06, -0.06], br: [6, 0, (L[0] - R[0]) * 14], s: [4, 0, 0], n: [-16, 0, 0], lg: [0.2, 1.56 + L[0], 0.3 - L[1]], rg: [-0.2, 1.56 + R[0], 0.3 - R[1]], lt: [-0.9, 0.2, 0], lk: [0, 0.5, 0.85], rt: [0.9, 0.2, 0], rk: [0, 0.5, 0.85], lc: 0.9, rc: 0.9, fl: [0.12, 0.2 + A[0], 0.2 - A[1], 4, 0], fr: [0.12, 0.2 + B[0], 0.2 - B[1], 4, 0], kl: 14, kr: 14 }; } });

// ---- cover, grabbing ---------------------------------------------------------------------------------------------------------------------------------------
const breathe = (t, T) => Math.sin(t / T * TAU);
add('cover_high', 3.2, { loop: true, fade: 0.22, fn: (t) => { const q = breathe(t, 3.2); return { b: [0, -0.03, -0.02], br: [-3, 0, 0], s: [-2 + q, 0, 0], n: [2, 0, 0], l: [0.17, -0.45, -0.08], r: [0.17, -0.45, -0.08], lt: [0.7, -0.7, 0], lk: [0.2, -0.6, -0.7], rt: [-0.7, -0.7, 0], rk: [-0.2, -0.6, -0.7], lc: 0.05, rc: 0.05, fl: [0.15, 0, 0.12, 12, 0], fr: [0.14, 0, 0.02, 14, 0] }; } });
add('cover_low', 3.2, { loop: true, fade: 0.2, fn: (t) => { const q = breathe(t, 3.2); return { b: [0, -0.52, -0.02], br: [4, 0, 0], s: [10 + q, 0, 0], n: [-2, 0, 0], l: [0.08, -0.3, 0.33], r: [0.14, -0.36, 0.24], lc: 0.5, rc: 0.6, fl: [0.17, 0, 0.3, 14, 0], fr: [0.2, 0, -0.06, 24, 40], kl: 16, kr: 26 }; } });
const GRIP = { lg: [0.13, 1.36, 0.46], rg: [-0.13, 1.33, 0.46], lt: [-0.5, 0.8, 0.2], lk: [-0.2, 0, 1], rt: [0.5, 0.8, 0.2], rk: [0.2, 0, 1], lc: 1, rc: 1 };
add('grab_hold', 1.4, { loop: true, upper: true, fade: 0.12, fn: (t) => { const q = breathe(t, 1.4); return { ...GRIP, b: [0, -0.06, 0], br: [6, 0, 0], s: [8 + q, 2 * q, 0], n: [4, 0, 0], m: [0.1, -0.4, -0.8, 0] }; } });
add('grab_throw', 0.85, { fade: 0.08, busy: 0.6, ev: [[0.36, 'release']] }, [0, { ...GRIP, b: [0, -0.06, 0], br: [6, 0, 0], s: [8, 0, 0] }], [0.18, { b: [0, -0.12, -0.08], br: [2, -34, 0], s: [4, -26, 0], lg: [0.0, 1.3, 0.4], rg: [-0.3, 1.24, 0.3], fr: [0.16, 0, -0.26, 26, 10], fl: [0.14, 0, 0.16, 6, 0], e: 'in' }], [0.36, { b: [0, -0.08, 0.14], br: [16, 22, 0], s: [14, 26, 0], lg: [0.22, 1.34, 0.74], rg: [-0.02, 1.36, 0.78], fr: [0.15, 0, -0.3, 20, 40], fl: [0.14, 0, 0.34, 6, 0], lc: 0.2, rc: 0.2, m: [0.7, -0.4, -1, 0] }], [0.52, { b: [0, -0.07, 0.12], br: [10, 14, 0], s: [10, 14, 0], l: [0.12, -0.24, 0.36], r: [0.12, -0.22, 0.36] }], [0.85, { ...STAND }]);
add('grabbed', 0.9, { loop: true, fade: 0.12, fn: (t) => { const q = breathe(t, 0.9); return { b: [0.01 * q, -0.02, -0.03], br: [-7, 3 * q, 0], s: [-4, -3 * q, 2 * q], n: [-6, 8 * q, 0], lg: [0.12, 1.32 + 0.01 * q, 0.24], rg: [-0.12, 1.3 - 0.01 * q, 0.24], lt: [-0.7, 0.5, 0.2], lk: [-0.3, 0.6, 0.6], rt: [0.7, 0.5, 0.2], rk: [0.3, 0.6, 0.6], lc: 0.8, rc: 0.8, fl: [0.15, 0, 0.1, 10, 0], fr: [0.15, 0, -0.14, 14, 20], m: [0.35, -0.6, 0.9, 0] }; } });
add('slip', 0.42, { upper: true, fade: 0.05, busy: 0.2 }, [0, { b: [0, -0.06, 0], br: [6, 0, 0], s: [8, 0, 0], l: [-0.02, -0.06, 0.24], r: [-0.04, -0.08, 0.2], lc: 1, rc: 1 }], [0.14, { br: [12, 0, 16], s: [22, 0, 18], n: [6, 0, -14] }], [0.42, { ...STAND, l: [0.04, -0.3, 0.24], r: [0.04, -0.3, 0.22] }]);
