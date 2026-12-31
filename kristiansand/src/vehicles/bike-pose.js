// How people sit on two wheels and hold a tiller: a pose that takes the place of the common seat while they are aboard.
//   K.ride = { key: 'cycle' | 'moto' | 'stand' | 'tiller', bar: [y, z, half width, sweep back], peg: [x, y, z], back: [x, y, z] pegs of the passenger, crank: [y, z, radius, x] }
//   everything in the frame of the vehicle; the grips turn with v.steerA about the bar, the feet follow v.crankA
import { D, J, SGN, V, WQ, WP, Pose, HIP_Y, ANKLE_Z, fkUpper, arm, elbowPole, wristTo, fingers, rot, irot, qeuler, qmul, setFoot, footRoll, roll } from '../chars/pose.js';
import { solveKey } from '../chars/motion-bake.js';
import { Seat } from '../chars/motion-seat.js';
import { clamp, damp, noise2 } from '../core/math.js';

const hip = (h) => h + 0.098 - HIP_Y, H = { lt: [-0.95, 0.1, 0.1], lk: [-0.1, -0.2, 0.95], rt: [0.95, 0.1, 0.1], rk: [0.1, -0.2, 0.95], lc: 0.9, rc: 0.9, lp: 14, rp: 14 };
const KEY = {
  cycle: (h) => ({ ...H, b: [0, hip(h), -0.05], br: [20, 0, 0], s: [15, 0, 0], n: [5, 0, 0], lg: [0.28, h + 0.14, 0.5], rg: [-0.28, h + 0.14, 0.5], fl: [0.11, 0.2, 0.12, 4, 4], fr: [0.11, 0.2, 0.12, 4, 4], kl: 2, kr: 2 }),
  moto: (h) => ({ ...H, b: [0, hip(h), -0.02], br: [14, 0, 0], s: [14, 0, 0], n: [4, 0, 0], lg: [0.34, h + 0.26, 0.5], rg: [-0.34, h + 0.26, 0.5], fl: [0.24, h - 0.5, 0.14, 8, 4], fr: [0.24, h - 0.5, 0.14, 8, 4], kl: 14, kr: 14 }),
  pillion: (h) => ({ ...H, b: [0, hip(h), 0], br: [8, 0, 0], s: [10, 0, 0], n: [2, 0, 0], lg: [0.17, h + 0.2, 0.42], rg: [-0.17, h + 0.2, 0.42], lt: [-0.5, 0.5, 0.6], lk: [-0.8, 0, 0.6], rt: [0.5, 0.5, 0.6], rk: [0.8, 0, 0.6], lc: 0.5, rc: 0.5, fl: [0.25, h - 0.42, 0.1, 10, 4], fr: [0.25, h - 0.42, 0.1, 10, 4], kl: 18, kr: 18 }),
  stand: () => ({ ...H, b: [0, -0.03, -0.02], br: [3, 0, 0], s: [4, 0, 0], n: [2, 0, 0], lg: [0.24, 1.02, 0.36], rg: [-0.24, 1.02, 0.36], fl: [0.045, 0, 0.14, 12, 0], fr: [0.05, 0, -0.18, 28, 0], kl: 6, kr: 10 }),
  tiller: (h) => ({ ...H, b: [0, hip(h), 0], br: [-4, 0, 0], s: [9, 4, 0], n: [2, 0, 0], lg: [0.15, h + 0.155, 0.27], rg: [-0.15, h + 0.155, 0.27], lt: [-0.8, 0.1, 0.5], lk: [-0.1, -0.35, 0.9], rt: [0.8, 0.1, 0.5], rk: [0.1, -0.35, 0.9], lc: 0.3, rc: 0.3, fl: [0.14, 0, 0.4, 10, 0], fr: [0.13, 0, 0.34, 8, 0], kl: 8, kr: 7 }),
};
const cache = new Map(), Q = new Float64Array(4), T = [0, 0, 0];
const base = (p, key, h) => { const n = Math.round(h * 50), id = key + n; let b = cache.get(id); if (!b) { b = new Pose(); solveKey(b, KEY[key](n / 50)); cache.set(id, b); } p.copy(b); if (key !== 'stand') p.h[1] += h - n / 50; };

export class Rider {
  constructor(c, v, i) { this.v = v; this.i = i; this.t = (c.seed % 1) * 40; this.st = 0; this.up = 0; }
  update(c, p, dt, lod) {
    const v = this.v, K = v.K, S = K.seats[this.i], r = K.ride || {}; if (c.owner?.vehicle !== v || !S) { const f = c.seat = new Seat(c); return f.update(c, p, dt, lod); }
    const k = 1 / (c.scale || 1), first = this.i === 0, key = first ? r.key || (K.tiller ? 'tiller' : 'moto') : r.key === 'moto' || r.key === 'cycle' ? 'pillion' : 'tiller', h = S[3] * k; base(p, key, h); if (lod > 2) return; this.t += dt; const t = this.t, sp = Math.abs(v.speed || 0); this.st = damp(this.st, v.steerA || 0, 14, dt); const st = this.st;
    // breathing and small movements; standing up on the pedals when the hill or the hurry asks for it
    let pit = Math.sin(t * 1.5) * 0.012 + noise2(t * 0.25, 1, c.seed) * 0.04, yaw = -st * 0.25, rol = noise2(t * 0.2, 3, c.seed) * 0.03; if (key === 'cycle') { const a = v.crankA || 0, w = clamp((v.pedal || 0), 0, 1); this.up = damp(this.up, v.in?.boost && w > 0.3 ? 1 : 0, 5, dt); p.h[0] += Math.sin(a) * (0.012 + this.up * 0.045) * w; p.h[1] += this.up * 0.09 + Math.cos(a * 2) * 0.012 * this.up; p.h[2] += this.up * 0.14; rol += Math.sin(a) * 0.05 * w * (1 + this.up); pit += this.up * 0.12; } if (key === 'moto' || key === 'pillion') { pit += clamp((v.go || 0) * 0.06 + sp * 0.004, 0, 0.24) - (v.brk || 0) * 0.08; rol += (v.lean || 0) * -0.12; } if (key === 'stand') { p.h[1] -= 0.02 + (v.rough || 0) * 0.08; pit += (v.go || 0) * 0.08 - (v.brk || 0) * 0.1; }
    qeuler(Q, 0, pit * 0.5, yaw * 0.5, rol * 0.5); qmul(p.q, J.spine * 4, Q, 0, p.q, J.spine * 4); qmul(p.q, J.chest * 4, Q, 0, p.q, J.chest * 4); if (lod > 1) return;
    // feet
    if (first && r.crank) for (let s = 0; s < 2; s++) { const g = SGN[s], a = (v.crankA || 0) + (s ? Math.PI : 0), y = (r.crank[0] + Math.cos(a) * r.crank[2] - S[1] + 0.022) * k, z = (r.crank[1] + Math.sin(a) * r.crank[2] - S[2] - 0.055) * k, up = 8 + Math.sin(a) * 6 + Math.max(0, -Math.cos(a)) * 8; foot(p, s, g * r.crank[3] * k, y, z, up, g * 4, 2); }
    else { const f = first ? r.peg : r.back; if (f && key !== 'stand') for (let s = 0; s < 2; s++) { const g = SGN[s], down = first && r.key === 'moto' && !s && sp < 0.5 && !v.air; if (down && v.R[4] > 0.6) foot(p, 0, 0.3 * k, (0.01 - S[1]) * k, (0.02) * k, 0, 10, 10); else foot(p, s, g * f[0] * k, (f[1] - S[1]) * k, (f[2] - S[2]) * k, 4, g * 8, 12); } }
    fkUpper(p); if (key === 'pillion') { const a = v.seats[0]; if (!a) return; for (let s = 0; s < 2; s++) hand(p, s, SGN[s] * 0.15 * k, h + 0.2 * k, (K.seats[0][2] - S[2] + 0.14) * k, -SGN[s] * 0.6, 0.2, 0.7, -SGN[s] * 0.7, -0.1, 0.6, 0.6); return; }
    if (key === 'tiller') { if (!first || !K.tiller) return; const P = K.pin[1], o = K.tiller, c0 = Math.cos(-st), s0 = Math.sin(-st), dx = o[0] - P[0], dz = o[2] - P[2], X = P[0] + dx * c0 + dz * s0, Z = P[2] - dx * s0 + dz * c0, q = S[4] || 0, cx = X - S[0], cz = Z - S[2], x = cx * Math.cos(q) - cz * Math.sin(q), z = cx * Math.sin(q) + cz * Math.cos(q), s = x < 0 ? 1 : 0; hand(p, s, x * k, (o[1] - S[1]) * k, z * k, s ? 0.75 : -0.75, 0, 0.55, s ? 0.35 : -0.35, -0.85, 0.2, 0.9); return; }
    const b = r.bar; if (b) for (let s = 0; s < 2; s++) { const g = SGN[s], a = st * (r.turn ?? 1), c0 = Math.cos(a), s0 = Math.sin(a), lx = g * b[2], lz = -(b[3] || 0), x = (lx * c0 + lz * s0) * k, qz = -lx * s0 + lz * c0 - lz, z = (b[1] - S[2] + lz + qz) * k, y = (b[0] - S[1] - qz * Math.sin(r.rake || 0)) * k; hand(p, s, x, y, z, -g * c0, 0.05, g * s0, s0 * 0.9, -0.3, 0.9 * c0, 0.92, true); } void T;
  }
}
function foot(p, s, x, y, z, pitch, yaw, knee) { footRoll(x, y, z + ANKLE_Z, pitch * D, yaw * D); setFoot(p, s, V[0], V[1], V[2], pitch * D, yaw * D, 0, knee * D, roll.toe); }
/** Hand s to a grip: place, direction of the thumb side, direction of the knuckles. */
function hand(p, s, x, y, z, tx, ty, tz, kx, ky, kz, curl, palm = false) { const g = SGN[s]; if (palm) { x -= kx * 0.06; y -= ky * 0.05; z -= kz * 0.06; } irot(WQ, J.chest * 4, x - WP[J.chest * 3], y - WP[J.chest * 3 + 1], z - WP[J.chest * 3 + 2]); const a = V[0] - 0.175 * g, b = V[1] - 0.185, d = V[2], l = Math.hypot(a, b, d) || 1; elbowPole(s, a / l, b / l, d / l, 0.45); rot(WQ, J.chest * 4, V[0], V[1], V[2]); arm(p, s, x, y, z, V[0], V[1], V[2], 0); wristTo(p, s, tx, ty, tz, kx, ky, kz, 0.9); fingers(p, s, curl); }

/** Called by the drive function of boats and two wheels: gives everybody aboard the right pose. */
export function helmsman(v) {
  const K = v.K; if (!K.ride && !K.tiller) return; for (let i = 0; i < v.seats.length; i++) { const c = v.seats[i]?.char; if (!c || v.seats[i].mode !== 'ride') continue; if (K.type === 'boat' && i) continue; if (!(c.seat instanceof Rider) || c.seat.v !== v || c.seat.i !== i) c.seat = new Rider(c, v, i); }
}
