// Moving parts of the boats: engine or rudder, wheel, propellers, sails. K.pin = where each part turns, in the frame of the boat.
import { part, still, gone, rx, ry, rz, mul, A, B } from './pose.js';

const T = new Float64Array(9), I = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
export function pose(v, lod) {
  still(0); const K = v.K, P = K.pin, s = v.steerA || 0;
  if (K.sails) { const up = v.sail || 0, set = up > 0.12, m = P[5]; ry(-(v.boom || 0) * Math.max(0.05, up), A); if (set) { const flap = (v.luff || 0) * 0.06 * Math.sin((v.t || 0) * 9); if (flap) ry(-(v.boom || 0) * up + flap, A); part(5, A, m[0], m[1], m[2]); gone(7); ry(-(v.boom || 0) * 0.3 * up, B); part(6, B, P[6][0], P[6][1], P[6][2]); } else { part(7, A, m[0], m[1], m[2]); gone(5); gone(6); } }
  if (lod > 1) return; if (P[1]) { const p = P[1]; if (K.bars) { ry(s * 0.9, A); mul(rx(-0.25, B), A, T); part(1, T, p[0], p[1], p[2]); } else { ry(-s, A); part(1, A, p[0], p[1], p[2]); } } if (P[2]) part(2, mul(rx(0.42, A), rz(-s * 2.6, B), T), P[2][0], P[2][1], P[2][2]);
  for (let i = 3; i < 5; i++) { const p = P[i]; if (!p) continue; rz((v.spin3 || 0) * (i & 1 ? 1 : -1), B); if (K.fixed || !P[1]) { part(i, B, p[0], p[1], p[2]); continue; } const c = Math.cos(-s), q = Math.sin(-s), o = P[1], dx = p[0] - o[0], dz = p[2] - o[2]; ry(-s, A); part(i, mul(A, B, T), o[0] + dx * c + dz * q, p[1], o[2] - dx * q + dz * c); } void I;
}
