// A car in the sea. It floats for a few seconds, nose down, fills, and goes to the bottom, where the crabs have been waiting for it.
import { clamp, lerp, smooth } from '../core/math.js';

const abs = Math.abs, g = 9.81;
/** The surface of the water, waves included. G.water sets this, a test may leave it alone. */
export const sea = { wave: null };
/** Once per frame: is there water at the wheels, and how full is the car? Returns true while anything of it is wet. */
export function afloat(v, dt, world) {
  const K = v.K; let w = world.waterAt ? world.waterAt(v.x, v.z) : -Infinity; if (w > -1e6 && sea.wave && v.camD < 200) { const q = sea.wave(v.x, v.z); if (abs(q - w) < 2.5) w = q; } const d = w - v.y; v.sea = w; if (!(d > 0.05) || v.y > w + 0.3) { v.under = 0; if (v.flood > 0 && !v.dead) v.flood = Math.max(0, v.flood - dt * 0.12); return false; }
  v.under = clamp(d / K.hgt, 0, 1.4); if (v.under > 0.2) v.flood = Math.min(1, v.flood + dt * (v.under > 0.9 ? 0.3 : 0.115) * smooth(0.2, 0.4, v.under) * (v.R[4] < 0.3 ? 2 : 1)); return true;
}
const P = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
/** Lift at the four corners and the drag of the water, added to the forces f. */
export function buoy(v, h, f) {
  const K = v.K, R = v.R, m = v.m, H = Math.min(K.hgt, 2.2) * 0.85, lo = K.R * 0.55 - K.com, B = lerp(2.5, 0.42, smooth(0.1, 1, v.flood)); let wet = 0; for (const [a, b] of P) {
    const A = a * K.wid * 0.4, C = b * K.len * 0.38 + (K.off || 0) - v.cz, rx = R[0] * A + R[1] * lo + R[2] * C, ry = R[3] * A + R[4] * lo + R[5] * C, rz = R[6] * A + R[7] * lo + R[8] * C, d = clamp((v.sea - v.py - ry) / H, 0, 1); if (d <= 0) continue; wet += d / 4; const vy = v.vy + v.wz * rx - v.wx * rz, F = d * m / 4 * (g * B * (b > 0 ? 1 - 0.22 * v.flood : 1) - vy * 2.4 - vy * abs(vy) * 2.2); f.y += F; f.a += -rz * F; f.c += rx * F; }
  if (wet <= 0) return; const s = Math.hypot(v.vx, v.vz), k = m * wet * (0.5 + 0.42 * s); f.x -= v.vx * Math.min(k, m / h * 0.5); f.z -= v.vz * Math.min(k, m / h * 0.5); f.a -= v.wx * v.ix * wet * 1.6; f.b -= v.wy * v.iy * wet * 1.8; f.c -= v.wz * v.iz * wet * 1.6;
}
