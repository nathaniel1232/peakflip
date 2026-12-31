// Turns the state of a vehicle into its row of matrices and values for the shader.
// Boats and bikes bring K.pose(v, lod, R), which places its parts with part(), hinge(), still() and gone() from here; part 0 is already in place then.
import { G } from '../core/G.js';
import { put, state } from './fleet.js';
import { clamp, smooth } from '../core/math.js';

const A = new Float64Array(9), B = new Float64Array(9), T = new Float64Array(9), E = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), Z = new Float64Array(9);
function mul(a, b, o) { const b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3], b4 = b[4], b5 = b[5], b6 = b[6], b7 = b[7], b8 = b[8]; for (let r = 0; r < 9; r += 3) { const x = a[r], y = a[r + 1], z = a[r + 2]; o[r] = x * b0 + y * b3 + z * b6; o[r + 1] = x * b1 + y * b4 + z * b7; o[r + 2] = x * b2 + y * b5 + z * b8; } return o; }
const rx = (a, o) => { const c = Math.cos(a), s = Math.sin(a); o[0] = 1; o[1] = o[2] = o[3] = o[6] = 0; o[4] = o[8] = c; o[5] = -s; o[7] = s; return o; }, ry = (a, o) => { const c = Math.cos(a), s = Math.sin(a); o[4] = 1; o[1] = o[3] = o[5] = o[7] = 0; o[0] = o[8] = c; o[2] = s; o[6] = -s; return o; }, rz = (a, o) => { const c = Math.cos(a), s = Math.sin(a); o[8] = 1; o[2] = o[5] = o[6] = o[7] = 0; o[0] = o[4] = c; o[1] = -s; o[3] = s; return o; };
let D, R, row, X, Y, W;
/** Part with a rotation L of its own around the point x, y, z of the vehicle; geometry is stored around that point. */
const part = (i, L, x, y, z) => { mul(R, L, T); put(D, row, i, T, X + R[0] * x + R[1] * y + R[2] * z, Y + R[3] * x + R[4] * y + R[5] * z, W + R[6] * x + R[7] * y + R[8] * z); };
/** The same for geometry that is stored in the frame of the body: it turns about the point h. */
const hinge = (i, L, x, y, z) => part(i, L, x - (L[0] * x + L[1] * y + L[2] * z), y - (L[3] * x + L[4] * y + L[5] * z), z - (L[6] * x + L[7] * y + L[8] * z));
const still = (i) => put(D, row, i, R, X, Y, W);
const gone = (i) => put(D, row, i, Z, X, Y - 50, W);
/** Light cone (geometry one metre long along z) from a point of the vehicle to a target in the world, or along a direction. */
const aim = (i, x, y, z, t) => { const ox = X + R[0] * x + R[1] * y + R[2] * z, oy = Y + R[3] * x + R[4] * y + R[5] * z, oz = W + R[6] * x + R[7] * y + R[8] * z, far = t.x === undefined; let dx = far ? t.dx * 60 : t.x - ox, dy = far ? t.dy * 60 : t.y - oy, dz = far ? t.dz * 60 : t.z - oz; const l = Math.hypot(dx, dy, dz) || 1, h = Math.hypot(dx, dz) || 1e-3, sx = dz / h, sz = -dx / h; dx /= l; dy /= l; dz /= l; const ux = dy * sz, uy = dz * sx - dx * sz, uz = -dy * sx; T[0] = sx * l; T[1] = ux * l; T[2] = dx * l; T[3] = 0; T[4] = uy * l; T[5] = dy * l; T[6] = sz * l; T[7] = uz * l; T[8] = dz * l; put(D, row, i, T, ox, oy, oz); };
export { aim, A, B, rx, ry, rz, mul, part, hinge, still, gone };

/** Or they register here: SPECIAL[kind or type] = (v, lod, R) => void. */
const plain = () => { for (let i = 0; i < 20; i++) still(i); };
export const SPECIAL = { heli: plain, boat: plain, two: plain, bus: (v, lod) => { car(v, v.K, lod); if (lod) return; for (const [i, d, s] of LEAVES) { const o = v.door[d]; if (o < 0.001) still(i); else part(i, E, -0.1 * Math.min(1, o * 3), 0, s * 0.52 * o); } } };
// The doors of the bus: part, which door (1 front right, 0 middle), which way it slides
const LEAVES = [[11, 1, 1], [16, 1, -1], [10, 0, 1], [17, 0, -1]];
export function pose(v, data) {
  D = data; R = v.R; row = v.row; X = v.x; Y = v.y; W = v.z; const K = v.K, lod = v.lod; if (v.lift) { X += R[1] * v.lift; Y += R[4] * v.lift; W += R[7] * v.lift; } const own = K.pose, fn = own || SPECIAL[K.id] || SPECIAL[K.type]; if (fn) { if (own) for (let i = 0; i < 20; i++) still(i); fn(v, lod, v.R); } else car(v, K, lod); values(v);
}
function car(v, K, lod) {
  still(0); if (lod > 1) return; const s = v.steerA, t = K.track, z = K.axles; for (let i = 0; i < 4; i++) { const f = i < 2, x = (i & 1 ? -1 : 1) * t[f ? 0 : 1], y = K.R + clamp(v.sus[i], -v.travel, v.travel), q = z[f ? 0 : 1]; if (v.lost & (1 << i)) { gone(1 + i); if (!lod) part(5 + i, E, x, y, q); continue; } if (f) { ry(s, A); part(1 + i, mul(A, rx(v.spin[i], B), M1), x, y, q); if (!lod) part(5 + i, A, x, y, q); } else { part(1 + i, rx(v.spin[i], B), x, y, q); if (!lod) part(5 + i, E, x, y, q); } }
  for (let i = 14; i < 20; i++) if (v.off14 & (1 << (i - 14))) gone(i); else still(i); const c = K.seats[0]; part(9, mul(rx(0.42, A), rz(-s / K.steer * 1.45, B), M1), c[0], c[1] + c[3] + 0.415, c[2] + 0.375); if (lod) return; const hx = K.wid / 2 - 0.06; for (let i = 0; i < 2; i++) { const o = v.door[i], m = i ? -1 : 1; if (K.doors?.[0] && (o > 0.001 || v.loose[i])) hinge(10 + i, ry(-m * (o * 1.12 + v.loose[i]), A), m * hx, 0.6, K.doors[0][3] + 0.03); else still(10 + i); } if (v.hood > 0.001) hinge(12, rx(-v.hood * 1.05, A), 0, K.hoodY ?? K.hgt * 0.65, K.hoodZ ?? K.axles[0] - 0.42); else still(12); if (v.trunk > 0.001) hinge(13, rx(v.trunk * (K.id === 'pickup' ? -1.4 : 1.3), A), 0, K.id === 'pickup' ? 0.72 : K.hgt - 0.1, -K.len / 2 + (K.id === 'pickup' ? 0.05 : 0.4)); else still(13);
}
const M1 = new Float64Array(9);
const P = [0, 0];
function values(v) {
  const c = v.paint, c2 = v.paint2 || c, r = v.row, l = v.lamp, b = v.broke; state(D, r, 0, c.r, c.g, c.b, v.metal); state(D, r, 1, c2.r, c2.g, c2.b, v.seed); state(D, r, 2, v.dirt, v.wet, v.sunk ? 1 : v.flood || 0, 0); state(D, r, 3, b & 1 ? 0 : l[0], b & 2 ? 0 : l[1], b & 2 ? 0 : l[2], b & 2 ? 0 : l[3]); state(D, r, 4, l[4], l[5], l[6], l[7]); state(D, r, 5, l[8], l[9], b & 1 ? 0 : l[10], l[11]); const p = v.plateOff || P, f = v.firmOff || P; state(D, r, 6, p[0], p[1], f[0], f[1]); state(D, r, 7, 0, 0, 0, 0); const d = v.dents; for (let i = 0; i < 6; i++) state(D, r, 8 + i, d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]); state(D, r, 14, v.glass, 0, 0, 0); state(D, r, 15, v.burnt, d[3] || d[7] || d[11] || d[15] || d[19] || d[23] ? 1 : 0, 0, 0);
}
void G; void smooth;
