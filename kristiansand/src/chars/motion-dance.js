// Dances. Each is a function of the beat, so the body lands on it: chars.js maps the music position (G.audio.beat, or 124 bpm) onto the loop.
import { clip, STAND } from './motion-bake.js';
const BPM = 124, sec = (beats) => beats * 60 / BPM, TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs;
const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, frac = (x) => x - Math.floor(x);
/** Down on the beat, quick up between: 0 at the top, 1 at the bottom. */
const drop = (b) => { const f = frac(b); return f < 0.5 ? 1 - sm(f / 0.5) : sm((f - 0.5) / 0.5); };
/** Side to side with a short hold on every beat, -1..1, period 2 beats. */
const side = (b) => { const s = cos(b * Math.PI); return Math.sign(s) * abs(s) ** 0.55; };
const dance = (name, beats, f, o = {}) => clip(name, sec(beats), { loop: true, beat: beats, fade: 0.35, face: true, ...o, fn: (t, u) => f(u * beats, STAND) });

// two-step: weight from foot to foot, the free foot taps in, elbows swing against it, shoulders loose
dance('dance_a', 4, (b) => {
  const w = side(b), d = drop(b), tap = (s) => sm((s * w - 0.1) / 0.8), L = tap(-1), R = tap(1), h = drop(b + 0.5), slow = sin(b * Math.PI / 2); // w = 1: weight left, right foot taps in
  return { b: [w * 0.085, -0.045 - d * 0.035, 0.01], br: [4, w * -7, w * -5], s: [5 + d * 5, w * 13, w * 8], n: [2 + d * 7, w * -4, w * 6 + slow * 3], l: [0.03 + 0.03 * h, -0.16 - d * 0.05, 0.25 + w * 0.09], r: [0.03 + 0.03 * h, -0.16 - d * 0.05, 0.25 - w * 0.09], lt: [-0.2, 0.95, 0.1], lk: [-0.45, 0.15, 0.85], rt: [0.2, 0.95, 0.1], rk: [0.45, 0.15, 0.85], lc: 0.65, rc: 0.65, lp: 14, rp: 14, ls: 4 + d * 5, rs: 4 + d * 5,
    fl: [mix(0.17, 0.06, L), L * (1 - L) * 0.16, 0.03 * L, 12, L * 26], fr: [mix(0.17, 0.06, R), R * (1 - R) * 0.16, 0.03 * R, 12, R * 26], kl: 6 + L * 6, kr: 6 + R * 6, m: [0.1, 0.8, 0.2, 0.1] };
});
// apres-ski: jumping on the spot, one fist pumps, head nods
dance('dance_b', 4, (b) => {
  const f = frac(b), air = Math.max(0, sin((f - 0.12) / 0.76 * Math.PI)) * 0.075, on = 1 - sm(abs(f - 0.5) / 0.4), d = drop(b), p = drop(b), half = b % 4 < 2 ? 1 : 0, sw = sm(((b + 0.15) % 2) / 0.3) * (half ? 1 : -1) + (1 - sm(((b + 0.15) % 2) / 0.3)) * (half ? -1 : 1), tw = sin(b * Math.PI) * 6;
  return { b: [sin(b * Math.PI) * 0.02, -0.07 - d * 0.05 + air * 1.25, 0], br: [3, tw, 0], s: [4 + d * 7, tw * 1.2 + sw * 8, 0], n: [-10 + d * 18, sw * -8, 0], r: [0.12, mix(0.45, 0.22, p) - (sw < 0 ? 0.06 : 0), 0.12 + p * 0.06], l: [mix(0.12, 0.14, p), mix(0.34, 0.16, p) * (0.6 + 0.4 * sw) - 0.02, 0.2], rt: [0.45, 0.25, -0.85], rk: [0.05, 0.98, 0.15], lt: [-0.45, 0.4, -0.75], lk: [-0.05, 0.95, 0.3], rc: 1, lc: 0.9, rp: 16, lp: 18, rs: 10 * (1 - p), ls: 6 * (1 - p), fl: [0.13, air * 0.9, 0.02, 10, 10 + on * 34], fr: [0.13, air * 0.9, -0.02, 10, 10 + on * 34], kl: 6, kr: 6, m: [0.5 + 0.4 * (1 - d), 1, 0.5, 0.1] };
});
// disco: hip to the side with a pointing arm that goes from the hip to the sky, then rolling forearms
dance('dance_c', 8, (b) => {
  const roll = sm((b - 3.7) / 0.5) * (1 - sm((b - 7.6) / 0.4)), w = side(b), d = drop(b), e = frac(b / 2), up = b % 2 < 1 ? sm(frac(b) / 0.42) : 1 - sm(frac(b) / 0.42), a = b * TAU * 1, rx = 0.085; void e;
  const pt = { x: mix(0.34, 0.26, up), y: mix(-0.3, 0.45, up), z: mix(0.12, 0.14, up) };
  return { b: [w * 0.09, -0.05 - d * 0.03, 0], br: [2, w * 8, w * -9], s: [2 + d * 3 + roll * 8, w * -8 * (1 - roll) - up * 14 * (1 - roll) + 6 * (1 - roll), w * 15], n: [mix(4, -20, up * (1 - roll)), -16 * up * (1 - roll), w * -4], r: [mix(pt.x, -0.06, roll), mix(pt.y, -0.16 + cos(a) * rx, roll), mix(pt.z, 0.27 + sin(a) * rx, roll) + 0.32 * roll * (1 - roll)], l: [mix(0.02, -0.06, roll), mix(-0.36, -0.16 - cos(a) * rx, roll), mix(0.0, 0.27 - sin(a) * rx, roll) + 0.32 * roll * (1 - roll)], rt: [mix(0.2, 0.1, roll), mix(0.4, 0.9, roll), mix(-0.8, 0.1, roll)], rk: [mix(-0.3, 0.98, roll), mix(mix(-0.8, 0.95, up), 0, roll), mix(0.3, 0.1, roll)], lt: [mix(0.2, -0.1, roll), mix(0.3, 0.9, roll), 0.6 * (1 - roll) + 0.1], lk: [-0.98, mix(-0.3, 0, roll), 0.1], rc: mix(0.45, 0.9, roll), lc: mix(0.3, 0.9, roll), lp: mix(30, 24, roll), rp: mix(4, 24, roll), fl: [0.17, 0, 0.03, 16, w < 0 ? 26 * abs(w) : 0], fr: [0.17, 0, -0.02, 16, w > 0 ? 26 * abs(w) : 0], kl: 6 - Math.min(0, w) * 14, kr: 6 + Math.max(0, w) * 14, m: [0.15, 0.9, 0.4, 0.1] };
});
// on the table: big stomps, arms swing across, clap over the head on 2 and 4
dance('dance_table', 4, (b) => {
  const ph = frac(b / 2), s = b % 2 < 1 ? 1 : -1, f = frac(b), lift = Math.max(0, sin(sm(f) * Math.PI)) * 0.2, w = side(b + 0.5), d = drop(b), c = b % 2 >= 1 ? 1 - sm(abs(f - 0) / 0.28) + sm((f - 0.86) / 0.14) * 0 : sm((f - 0.55) / 0.45), k = Math.min(1, Math.max(0, c)); void ph; // k = 1: hands meet over the head
  const L = s > 0 ? lift : 0, R = s < 0 ? lift : 0;
  return { b: [(s > 0 ? -1 : 1) * 0.055 * sin(f * Math.PI) + w * 0.01, -0.05 - d * 0.035 + lift * 0.12, 0], br: [0, w * 10, 0], s: [-2 + d * 7 - k * 8, w * -14, w * 5], n: [-6 - k * 10 + d * 8, w * 6, w * 6], l: [mix(0.34, -0.12, k), mix(0.1, 0.5, k), mix(0.16, 0.12, k)], r: [mix(0.34, -0.12, k), mix(0.1, 0.5, k), mix(0.16, 0.12, k)], lt: [-0.2, 0.1, -0.97], lk: [mix(0.4, -0.15, k), 0.95, 0.1], rt: [0.2, 0.1, -0.97], rk: [mix(-0.4, 0.15, k), 0.95, 0.1], lc: 0.12, rc: 0.12, lp: 10, rp: 10, ls: 8 * k, rs: 8 * k, fl: [0.14, L, L * 0.5, 14, L * 60], fr: [0.14, R, R * 0.5, 14, R * 60], kl: 6 + L * 60, kr: 6 + R * 60, m: [0.6, 1, 0.6, 0.1] };
}, { float: true });
// behind the decks (0.95 m high, 0.4 m ahead): left hand holds the headphone, right hand on the mixer, then a hand in the air
dance('dj', 8, (b) => {
  const d = drop(b), w = side(b / 2), up = sm((b - 4) / 0.5) * (1 - sm((b - 7.4) / 0.5)), scr = sin(b * TAU) * 0.045 * (1 - up);
  return { b: [w * 0.045, -0.035 - d * 0.03, 0], br: [6, 0, w * -4], s: [11 + d * 6 - up * 10, up * -8, w * 6], n: [mix(18, -6, up) + d * 12, mix(-10, 6, up), mix(-12, 0, up)], lg: [mix(0.13, 0.24, up), mix(1.56, 1.06, up), mix(0.08, 0.42, up)], rg: [mix(-0.2 + scr, -0.32, up), mix(1.03, 1.86 - d * 0.1, up), mix(0.45, 0.22, up)], lt: [mix(-0.2, -0.7, up), mix(0.3, 0.1, up), mix(-0.9, 0.5, up)], lk: [mix(-0.5, 0.1, up), mix(0.85, -0.3, up), mix(-0.1, 0.95, up)], rt: [0.7, 0.2, mix(0.5, -0.7, up)], rk: [0.1, mix(-0.3, 0.97, up), mix(0.95, 0.1, up)], lc: 0.4, rc: mix(0.35, 0.1, up), lp: mix(20, 0, up), fl: [0.15, 0, 0.05, 10, 0], fr: [0.15, 0, -0.03, 12, d < 0.5 ? (0.5 - d) * 40 : 0], kl: 4, kr: 4, m: [0.05 + up * 0.3, 0.6 + up * 0.4, 0.2, 0] };
}, { fade: 0.4 });
