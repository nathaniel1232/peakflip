// Everything that sits. c.pos = the floor (or footrest) straight below the hips, c.yaw = where the seat faces.
// c.sit: kind 'chair' 'sofa' 'bench' 'bar' 'lift' 'car' 'snowmobile' 'coach' (reins); h = height of the seat above c.pos (has a default per kind);
// steer -1..1 (snowmobile + = to the right, car + = wheel turned to the left, the way vehicles.js sends it), lean -1..1 (+ = body to the right),
// passenger: hands off the wheel, throttle 0..1, room = clear height above the cushion (in a car it is worked out from the vehicle), q = turn of the seat.
import { G } from '../core/G.js';
import { D, J, SGN, V, WQ, WP, Pose, HIP_Y, fkUpper, arm, elbowPole, wristTo, fingers, rot, irot, qeuler, qmul } from './pose.js';
import { solveKey } from './motion-bake.js';
import { clamp, damp, noise2, hash2 } from '../core/math.js';

export const SEAT_H = { chair: 0.46, sofa: 0.42, bench: 0.45, coach: 0.5, bar: 0.78, lift: 0.5, car: 0.3, snowmobile: 0.74 };
const hip = (h) => h + 0.098 - HIP_Y;
/** Base poses for a seat height. o = variant 0..2 */
const POSE = {
  chair: (h, o) => [ // hands on the thighs, leaning back with one hand on the lap, ankles crossed and leaning forward
    { b: [0, hip(h), 0], br: [-6, 0, 0], s: [10, 0, 0], n: [3, 0, 0], lg: [0.15, h + 0.155, 0.27], rg: [-0.15, h + 0.155, 0.25], lt: [-0.8, 0.1, 0.5], lk: [-0.1, -0.35, 0.9], rt: [0.8, 0.1, 0.5], rk: [0.1, -0.35, 0.9], lc: 0.25, rc: 0.25, fl: [0.13, 0, 0.42, 9, 0], fr: [0.12, 0, 0.37, 7, 0], kl: 6, kr: 5 },
    { b: [0, hip(h), 0.03], br: [-14, 0, 0], s: [6, 3, 0], n: [0, 0, 0], lg: [0.1, h + 0.15, 0.2], rg: [-0.17, h + 0.15, 0.21], lt: [-0.8, 0.3, 0.4], lk: [-0.6, -0.2, 0.7], rt: [0.8, 0.1, 0.5], rk: [0.1, -0.35, 0.9], lc: 0.4, rc: 0.25, fl: [0.15, 0, 0.55, 14, 0], fr: [0.11, 0, 0.34, 6, 14], kl: 12, kr: 7 },
    { b: [0, hip(h), 0.02], br: [6, 0, 0], s: [20, 0, 0], n: [6, 0, 0], lg: [0.05, h + 0.19, 0.36], rg: [-0.05, h + 0.18, 0.36], lt: [-0.3, 0.8, 0.4], lk: [-0.8, 0, 0.5], rt: [0.3, 0.8, 0.4], rk: [0.8, 0, 0.5], lc: 0.5, rc: 0.5, fl: [0.1, 0, 0.3, 4, 10], fr: [0.09, 0, 0.36, 4, 0], kl: 10, kr: 9 }][o],
  bar: (h, o) => ({ b: [0, hip(h), 0.02], br: [2, 0, 0], s: [o ? 15 : 9, o === 1 ? 10 : 0, 0], n: [3, o === 1 ? 14 : 0, 0], lg: [0.17, h + 0.3, 0.36], rg: [-0.13, h + 0.3, 0.38], lt: [-0.75, 0.55, 0.2], lk: [-0.5, 0, 0.8], rt: [0.75, 0.55, 0.2], rk: [0.5, 0, 0.8], lp: 12, rp: 12, lc: 0.35, rc: 0.35, fl: [0.12, h - 0.5, 0.2, 12, 8], fr: [0.13, o === 2 ? h - 0.68 : h - 0.5, o === 2 ? 0.05 : 0.22, 12, 10], kl: 12, kr: 12 }),
  lift: (h, o) => ({ b: [0, hip(h), 0], br: [-10, 0, 0], s: [8, 0, 0], n: [2, 0, 0], lg: [0.06, h + 0.25, 0.31], rg: [-0.06, h + 0.23, 0.33], lt: [-0.05, 0.9, -0.32], lk: [-0.45, 0.1, 0.85], rt: [0.05, 0.9, -0.32], rk: [0.45, 0.1, 0.85], lp: 6, rp: 6, lc: 0.85, rc: 0.85, fl: [0.17, 0.02, 0.42, 0, o ? 6 : -3], fr: [0.17, 0.02, 0.41, 0, o ? 2 : -4], kl: 6, kr: 6 }),
  car: (h, o, l) => ({ b: [0, hip(h) - 0.065 * l, -0.02 + 0.06 * l], br: [-22 - 13 * l, 0, 0], s: [13 + 9 * l, 0, 0], n: [3 + 6 * l, 0, 0], lg: [0.18, h + 0.4, 0.36], rg: [-0.18, h + 0.4, 0.36], lt: [-0.15, 0.9, 0.1], lk: [-0.45, 0.1, 0.8], rt: [0.15, 0.9, 0.1], rk: [0.45, 0.1, 0.8], lc: 0.85, rc: 0.85, fl: [0.16, 0.06, 0.62, 8, -20], fr: [0.09, 0.05, 0.64, 6, -24], kl: 8, kr: 5, ...(o ? { lg: [0.13, h + 0.265, 0.3], rg: [-0.13, h + 0.265, 0.29], lt: [-0.8, 0.1, 0.5], lk: [-0.1, -0.35, 0.9], rt: [0.8, 0.1, 0.5], rk: [0.1, -0.35, 0.9], lc: 0.3, rc: 0.3, fl: [0.13, 0.02, 0.58, 8, -10], fr: [0.12, 0.02, 0.55, 6, -8] } : null) }),
  snowmobile: (h, o) => ({ b: [0, hip(h), -0.02], br: [14, 0, 0], s: [15, 0, 0], n: [6, 0, 0], lg: [0.33, h + 0.3, 0.5], rg: [-0.33, h + 0.3, 0.5], lt: [-0.95, 0.1, 0.1], lk: [-0.1, -0.1, 0.95], rt: [0.95, 0.1, 0.1], rk: [0.1, -0.1, 0.95], lp: 22, rp: 22, lc: 0.92, rc: 0.92, fl: [0.29, h - 0.5, 0.16, 12, 2], fr: [0.29, h - 0.5, 0.16, 12, 2], kl: 22, kr: 22, ...(o ? { br: [8, 0, 0], s: [8, 0, 0], lg: [0.2, h + 0.16, 0.24], rg: [-0.2, h + 0.16, 0.24], lt: [-0.8, 0.4, 0.4], lk: [-0.4, 0, 0.9], rt: [0.8, 0.4, 0.4], rk: [0.4, 0, 0.9] } : null) }),
};
POSE.sofa = (h, o) => { const k = { ...POSE.chair(h, o) }; if (o < 2) { k.br = [-20, 0, 0]; k.s = [14, 0, 0]; k.b = [0, k.b[1], 0.05]; } return k; }; POSE.bench = POSE.chair;
/** Coachman: reins in both hands. Chosen by itself on the front seat of a sleigh. */
POSE.coach = (h) => ({ b: [0, hip(h), 0.02], br: [0, 0, 0], s: [13, 0, 0], n: [3, 0, 0], lg: [0.1, h + 0.3, 0.35], rg: [-0.1, h + 0.28, 0.34], lt: [-0.35, 0.85, 0.3], lk: [-0.3, 0.1, 0.95], rt: [0.35, 0.85, 0.3], rk: [0.3, 0.1, 0.95], lp: 14, rp: 14, lc: 0.9, rc: 0.9, fl: [0.17, 0, 0.42, 10, -6], fr: [0.15, 0, 0.47, 8, -12], kl: 10, kr: 9 });
const cache = new Map(), Q = new Float64Array(8);
/** h is taken in steps of 2 cm, the hips make up for the rest; l = how far they slide down in a low car, 0..5 */
function base(p, kind, h, o, l) { const n = Math.round(h * 50), id = `${kind}${n},${o}${l}`; let b = cache.get(id); if (!b) { b = new Pose(); solveKey(b, (POSE[kind] || POSE.chair)(n / 50, o, l / 5)); cache.set(id, b); } p.copy(b); p.h[1] += h - n / 50; }
const CROWN = 0.894, LOWER = 0.1; // top of the head above the cushion when sitting straight, and how much of it can go
/** 0..5: how far this person has to slide down to fit under the roof. */
function squeeze(c, k) {
  const v = c.owner?.vehicle, K = v?.K, S = c.sit; let r = S.room; if (!r) { if (!K || K.type !== 'car' || !v.seats) return 0; const i = Math.max(0, v.seats.indexOf(c.owner)), s = K.seats[i]; if (!s) return 0; r = Math.min(K.hgt, G.vehicles?.kinds?.[K.like]?.hgt ?? 9) - s[1] - s[3] - (i > 1 ? 0.08 : 0.115); }
  const hat = c.look?.head && c.look.head !== 'none' ? 0.035 : 0.015; return Math.round(clamp((CROWN - (r - hat) * k) / LOWER, 0, 1) * 5);
}

export class Seat {
  constructor(c) { this.st = 0; this.ln = 0; this.t = hash2(c.seed, 61) * 40; this.variant = Math.floor(hash2(c.seed, 62) * 3) % 3; this.vyw = 0; this.bump = 0; this.bv = 0; this.lastVy = 0; }
  update(c, p, dt, lod) {
    const S = c.sit, on = c.owner?.vehicle, kind = on?.K?.type === 'sleigh' && on.seats[0] === c.owner ? 'coach' : POSE[S.kind] ? S.kind : 'chair', k = 1 / (c.scale || 1), h = (S.h ?? SEAT_H[kind]) * k, vehicle = kind === 'car' || kind === 'snowmobile', o = vehicle ? (S.passenger ? 1 : 0) : kind === 'lift' ? this.variant & 1 : this.variant; base(p, kind, h, o, kind === 'car' ? squeeze(c, k) : 0); if (lod > 2) return; this.t += dt; const t = this.t, sd = c.seed;
    this.st = damp(this.st, clamp(on?.type === 'heli' && !S.passenger ? (on.fr || 0) * 0.83 : S.steer || 0, -1, 1), 10, dt); /* a helicopter has a yoke that follows its roll */ this.ln = damp(this.ln, clamp(S.lean || 0, -1, 1), 7, dt); const st = this.st, ln = this.ln, q = p.q;
    // breathing, small shifts of weight, leaning with the vehicle
    let pit = Math.sin(t * 1.5) * 0.012 + noise2(t * 0.2, 1, sd) * 0.05, yaw = noise2(t * 0.17, 2, sd) * 0.09, rol = noise2(t * 0.15, 3, sd) * 0.05; if (kind === 'car') { pit *= 0.5; yaw = yaw * 0.3 + st * 0.05; rol = rol * 0.3 - ln * 0.12 - st * 0.04; } else if (kind === 'snowmobile') { yaw = -st * 0.22; rol = -(ln * 0.4 + st * 0.12); pit += (S.throttle || 0) * 0.08; p.h[0] -= ln * 0.1 + st * 0.03; }
    qeuler(Q, 0, pit * 0.5, yaw * 0.5, rol * 0.5); qmul(q, J.spine * 4, Q, 0, q, J.spine * 4); qmul(q, J.chest * 4, Q, 0, q, J.chest * 4); if (kind === 'snowmobile') { qeuler(Q, 0, 0, 0, rol * 0.35); qmul(q, 0, Q, 0, q, 0); qeuler(Q, 0, 0, -yaw * 0.4, -rol * 0.45); qmul(q, J.neck * 4, Q, 0, q, J.neck * 4); qmul(q, J.head * 4, Q, 0, q, J.head * 4); } // the head stays level
    if (kind === 'coach') { const a = Math.sin(t * 8.5) * 0.045 * Math.min(1, Math.abs(on?.speed || 0) / 3); for (let s = 0; s < 2; s++) { qeuler(Q, 0, a, 0, 0); qmul(q, J.arm[s] * 4, Q, 0, q, J.arm[s] * 4); } } // the reins follow the heads of the horses
    if (kind === 'lift') { const a = Math.sin(t * 1.35 + sd) * 0.05 - c.lag[0] * 0.8, b = Math.sin(t * 1.1 + 1) * 0.04 - c.lag[0] * 0.8; swing(p, 0, a); swing(p, 1, b); }
    if (S.passenger || lod > 1 || !vehicle) return; fkUpper(p); // hands on the wheel or the handlebar
    for (let s = 0; s < 2; s++) {
      const g = SGN[s]; let x, y, z, tx, ty, tz, kx, ky, kz;
      if (kind === 'car') { const R = 0.182, a = -st * 1.45, T = 0.42, ct = Math.cos(T), n = Math.sin(T), c0 = Math.cos(a), s0 = Math.sin(a), rx = g * c0, ry = g * s0; // rim angle, wheel tilted towards the chest
        x = rx * R * k; y = h + (0.415 + ry * R * ct) * k; z = (0.375 + ry * R * n) * k; tx = -s0; ty = c0 * ct; tz = c0 * n; kx = -rx * 0.35; ky = -ry * 0.35 + 0.15; kz = 0.9; x += rx * 0.035; }
      else { const a = -st * 0.5, c0 = Math.cos(a), s0 = Math.sin(a); x = g * 0.345 * c0 * k; z = (0.5 - g * 0.345 * s0) * k; y = h + (0.29 - g * ln * 0.02) * k; tx = -g * c0; ty = 0.05; tz = g * s0; kx = s0 * 0.9; ky = -0.25; kz = 0.9 * c0; x -= kx * 0.06; z -= kz * 0.06; }
      irot(WQ, J.chest * 4, x - WP[J.chest * 3], y - WP[J.chest * 3 + 1], z - WP[J.chest * 3 + 2]); const a = V[0] - 0.175 * g, b = V[1] - 0.185, d = V[2], l = Math.hypot(a, b, d) || 1; elbowPole(s, a / l, b / l, d / l, kind === 'car' ? 0.15 : 0.6); rot(WQ, J.chest * 4, V[0], V[1], V[2]); arm(p, s, x, y, z, V[0], V[1], V[2], 0); wristTo(p, s, tx, ty, tz, kx, ky, kz, 0.9); fingers(p, s, 0.88);
    } void G; void D;
  }
}
/** Swing a hanging lower leg about the knee by a. */
function swing(p, s, a) { const o = s * 10, y = 0.42 * (1 - Math.cos(a)), z = 0.42 * Math.sin(a); p.f[o + 1] += y; p.f[o + 2] += z; qeuler(Q, 0, -a, 0, 0); qmul(p.f, o + 3, Q, 0, p.f, o + 3); }
