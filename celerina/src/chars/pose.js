// The body rig: poses, forward kinematics, analytic IK, blending. Pure math on typed arrays: no three.js, no allocation per frame.
//
// Body space: metres of a 1.78 m person, origin on the ground between the feet, +x left, +y up, +z forward.
// Angles in the API are radians unless a name says deg. pitch + = forward, yaw + = left, roll + = to the left.
// A Pose stores LOCAL rotations (bone frames equal the world axes in the rest pose), the hips position and two foot targets.
// WQ / WP are the shared scratch arrays with the world (= body space) rotation and position of every bone.
import { NB, BI, PARENT, OFFSET, REST } from './skeleton.js';

export const D = Math.PI / 180, A = Math.SQRT1_2;
export const PAR = Int8Array.from(PARENT);
const OFF = Float64Array.from(OFFSET.flat());
const pair = (n) => [BI[n + 'L'], BI[n + 'R']];
export const J = { hips: BI.hips, spine: BI.spine, chest: BI.chest, neck: BI.neck, head: BI.head, jaw: BI.jaw, clav: pair('clav'), arm: pair('arm'), fore: pair('fore'), hand: pair('hand'), fing: pair('fingers'), thumb: pair('thumb'), thigh: pair('thigh'), shin: pair('shin'), foot: pair('foot'), toe: pair('toe') };
export const SGN = [1, -1];
export const HIP_Y = REST[BI.hips][1], ANKLE = REST[BI.footL][1], ANKLE_X = REST[BI.footL][0], ANKLE_Z = REST[BI.footL][2], TOE_Y = REST[BI.toeL][1], TOE_Z = REST[BI.toeL][2];
const len = (i) => Math.hypot(OFFSET[i][0], OFFSET[i][1], OFFSET[i][2]);
export const L_UP = len(BI.foreL), L_FO = len(BI.handL), L_TH = len(BI.shinL), L_SH = len(BI.footL);
export const ARM_MAX = L_UP + L_FO, LEG_MAX = L_TH + L_SH;

export const WQ = new Float64Array(NB * 4), WP = new Float64Array(NB * 3);

// ---- small quaternion helpers on flat arrays ----------------------------------------------------------------------
export function qeuler(o, k, pitch, yaw, roll) { // yaw, then pitch, then roll (roll + = left)
  const cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2), cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cz = Math.cos(roll / 2), sz = -Math.sin(roll / 2);
  o[k] = cy * sx * cz + sy * cx * sz; o[k + 1] = sy * cx * cz - cy * sx * sz; o[k + 2] = cy * cx * sz - sy * sx * cz; o[k + 3] = cy * cx * cz + sy * sx * sz;
}
export function qmul(o, k, a, i, b, j) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
function qmulc(o, k, a, i, b, j) { // a * conj(b)
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = -b[j], by = -b[j + 1], bz = -b[j + 2], bw = b[j + 3];
  o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function qcmul(o, k, a, i, b, j) { // conj(a) * b
  const ax = -a[i], ay = -a[i + 1], az = -a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function qaxis(o, k, x, y, z, a) { const s = Math.sin(a / 2); o[k] = x * s; o[k + 1] = y * s; o[k + 2] = z * s; o[k + 3] = Math.cos(a / 2); }
export function qnorm(o, k) { const l = 1 / Math.sqrt(o[k] * o[k] + o[k + 1] * o[k + 1] + o[k + 2] * o[k + 2] + o[k + 3] * o[k + 3] || 1); o[k] *= l; o[k + 1] *= l; o[k + 2] *= l; o[k + 3] *= l; }
/** o = nlerp(a, b, w) */
export function qlerp(o, k, a, i, b, j, w) {
  const d = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3], v = 1 - w, u = d < 0 ? -w : w;
  o[k] = a[i] * v + b[j] * u; o[k + 1] = a[i + 1] * v + b[j + 1] * u; o[k + 2] = a[i + 2] * v + b[j + 2] * u; o[k + 3] = a[i + 3] * v + b[j + 3] * u; qnorm(o, k);
}
/** Rotate a vector by a quaternion; result in V. */
export const V = new Float64Array(3);
export function rot(q, k, x, y, z) {
  const qx = q[k], qy = q[k + 1], qz = q[k + 2], qw = q[k + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  V[0] = x + qw * tx + qy * tz - qz * ty; V[1] = y + qw * ty + qz * tx - qx * tz; V[2] = z + qw * tz + qx * ty - qy * tx; return V;
}
export function irot(q, k, x, y, z) {
  const qx = -q[k], qy = -q[k + 1], qz = -q[k + 2], qw = q[k + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  V[0] = x + qw * tx + qy * tz - qz * ty; V[1] = y + qw * ty + qz * tx - qx * tz; V[2] = z + qw * tz + qx * ty - qy * tx; return V;
}
/** Rotation of a frame with x axis h, y axis d (unit, perpendicular). */
export function qframe(o, k, hx, hy, hz, dx, dy, dz) { FR[0] = hx; FR[1] = hy; FR[2] = hz; FR[3] = dx; FR[4] = dy; FR[5] = dz; qframeA(o, k, FR, 0, FR, 3); }
const FR = new Float64Array(6);
/** The same with the axes in arrays: decimals as arguments are boxed by the engine, which is garbage. */
export function qframeA(o, k, a, i, b, j) {
  const hx = a[i], hy = a[i + 1], hz = a[i + 2], dx = b[j], dy = b[j + 1], dz = b[j + 2], zx = hy * dz - hz * dy, zy = hz * dx - hx * dz, zz = hx * dy - hy * dx, tr = hx + dy + zz; let x, y, z, w;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); w = 0.25 / s; x = (dz - zy) * s; y = (zx - hz) * s; z = (hy - dx) * s; }
  else if (hx > dy && hx > zz) { const s = 2 * Math.sqrt(1 + hx - dy - zz); w = (dz - zy) / s; x = 0.25 * s; y = (dx + hy) / s; z = (zx + hz) / s; }
  else if (dy > zz) { const s = 2 * Math.sqrt(1 + dy - hx - zz); w = (zx - hz) / s; x = (dx + hy) / s; y = 0.25 * s; z = (zy + dz) / s; }
  else { const s = 2 * Math.sqrt(1 + zz - hx - dy); w = (hy - dx) / s; x = (zx + hz) / s; y = (zy + dz) / s; z = 0.25 * s; }
  o[k] = x; o[k + 1] = y; o[k + 2] = z; o[k + 3] = w; qnorm(o, k);
}

// ---- rest frames of the limbs ----------------------------------------------------------------------------------------
// slot: 0 arm, 1 fore, 2 hand, 3 thigh, 4 shin, each for left and right
const RF = new Float64Array(5 * 2 * 4), rf = (slot, s) => (slot * 2 + s) * 4;
const DIR = new Float64Array(5 * 2 * 3), dr = (slot, s) => (slot * 2 + s) * 3;
for (let s = 0; s < 2; s++) {
  const put = (slot, child, hx, hy, hz) => { const o = OFFSET[child], l = Math.hypot(...o), d = o.map((v) => v / l), k = hx * d[0] + hy * d[1] + hz * d[2]; let h = [hx - k * d[0], hy - k * d[1], hz - k * d[2]]; const m = Math.hypot(...h); h = h.map((v) => v / m); qframe(RF, rf(slot, s), h[0], h[1], h[2], d[0], d[1], d[2]); DIR.set(d, dr(slot, s)); };
  const g = SGN[s];
  put(0, J.fore[s], -A, -A * g, 0); put(1, J.hand[s], -A, -A * g, 0); // elbow axis: + bends the hand forward
  put(3, J.shin[s], 1, 0, 0); put(4, J.foot[s], 1, 0, 0);            // knee axis: + bends the shin back
  qframe(RF, rf(2, s), 0, 0, 1, A * g, -A, 0); DIR.set([A * g, -A, 0], dr(2, s)); // hand: x = thumb side, y = knuckles
}

// ---- pose ------------------------------------------------------------------------------------------------------------
/** Foot record: ankle x, y, z, rotation x, y, z, w, knee swivel (+ out), toe bend, boot lock 0..1 */
export const FN = 10;
export class Pose {
  constructor() { this.q = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) this.q[i * 4 + 3] = 1; this.h = new Float32Array([0, HIP_Y, 0]); this.f = new Float32Array(FN * 2); this.f[6] = this.f[FN + 6] = 1; this.f[0] = ANKLE_X; this.f[FN] = -ANKLE_X; this.f[1] = this.f[FN + 1] = ANKLE; this.f[2] = this.f[FN + 2] = ANKLE_Z; this.sw = null; this.swm = 0; }
  copy(p) { this.q.set(p.q); this.h.set(p.h); this.f.set(p.f); return this; }
}
const mask = (f) => Float32Array.from({ length: NB }, (_, i) => f(i));
const under = (i, r) => { while (i >= 0) { if (i === r) return true; i = PAR[i]; } return false; };
export const MASK = {
  full: mask(() => 1),
  upper: mask((i) => (i === J.hips ? 0 : i === J.spine ? 0.55 : under(i, J.spine) ? 1 : 0)),
  arms: mask((i) => (under(i, J.clav[0]) || under(i, J.clav[1]) ? 1 : i === J.chest ? 0.35 : 0)),
  armL: mask((i) => (under(i, J.clav[0]) ? 1 : 0)), armR: mask((i) => (under(i, J.clav[1]) ? 1 : 0)),
};
/** a = blend(a, b, w * mask). legs: also blend hips position and foot targets. */
export function blend(a, b, w, m = MASK.full, legs = true) {
  const p = a.q, q = b.q;
  for (let i = 0; i < NB; i++) { const k = w * m[i]; if (k <= 0) continue; const o = i * 4; if (k >= 1) { p[o] = q[o]; p[o + 1] = q[o + 1]; p[o + 2] = q[o + 2]; p[o + 3] = q[o + 3]; } else qlerp(p, o, p, o, q, o, k); }
  if (!legs) return; const v = 1 - w; for (let i = 0; i < 3; i++) a.h[i] = a.h[i] * v + b.h[i] * w;
  for (let s = 0; s < 2; s++) { const o = s * FN, f = a.f, g = b.f; f[o] = f[o] * v + g[o] * w; f[o + 1] = f[o + 1] * v + g[o + 1] * w; f[o + 2] = f[o + 2] * v + g[o + 2] * w; qlerp(f, o + 3, f, o + 3, g, o + 3, w); f[o + 7] = f[o + 7] * v + g[o + 7] * w; f[o + 8] = f[o + 8] * v + g[o + 8] * w; f[o + 9] = f[o + 9] * v + g[o + 9] * w; }
}

// ---- forward kinematics --------------------------------------------------------------------------------------------------
function place(i) { const p = PAR[i], k = i * 3, m = p * 3; rot(WQ, p * 4, OFF[k], OFF[k + 1], OFF[k + 2]); WP[k] = WP[m] + V[0]; WP[k + 1] = WP[m + 1] + V[1]; WP[k + 2] = WP[m + 2] + V[2]; }
function turn(q, i) { qmul(WQ, i * 4, WQ, PAR[i] * 4, q, i * 4); }
/** World rotation and position of all bones from local rotations. */
export function fk(p) {
  const q = p.q; WP[0] = p.h[0]; WP[1] = p.h[1]; WP[2] = p.h[2]; WQ[0] = q[0]; WQ[1] = q[1]; WQ[2] = q[2]; WQ[3] = q[3];
  for (let i = 1; i < NB; i++) { place(i); turn(q, i); }
}
const TRUNK_UP = []; for (let i = 0; i < NB; i++) if (!under(i, J.thigh[0]) && !under(i, J.thigh[1]) && i) TRUNK_UP.push(i);
const TU = Int8Array.from(TRUNK_UP);
/** Same without the legs, which are solved afterwards by legs(). */
export function fkUpper(p) {
  const q = p.q; WP[0] = p.h[0]; WP[1] = p.h[1]; WP[2] = p.h[2]; WQ[0] = q[0]; WQ[1] = q[1]; WQ[2] = q[2]; WQ[3] = q[3];
  for (let n = 0; n < TU.length; n++) { const i = TU[n]; place(i); turn(q, i); }
}
function keep(q, i) { qcmul(q, i * 4, WQ, PAR[i] * 4, WQ, i * 4); } // local rotation from two world rotations

// ---- trunk and head --------------------------------------------------------------------------------------------------------
/** Hips at x, y, z with rotation, then the spine bends by pitch, yaw, roll in total (45 % low, 55 % high). */
export function trunk(p, x, y, z, hp, hy, hr, sp, sy, sr) {
  const q = p.q; p.h[0] = WP[0] = x; p.h[1] = WP[1] = y; p.h[2] = WP[2] = z; qeuler(q, 0, hp, hy, hr); WQ[0] = q[0]; WQ[1] = q[1]; WQ[2] = q[2]; WQ[3] = q[3];
  qeuler(q, J.spine * 4, sp * 0.45, sy * 0.45, sr * 0.45); qeuler(q, J.chest * 4, sp * 0.55, sy * 0.55, sr * 0.55); place(J.spine); turn(q, J.spine); place(J.chest); turn(q, J.chest);
}
/** Trunk from two rotations in body space, hips and chest. The bend between them is shared by spine and chest. */
export function trunkQ(p, x, y, z, a, i, b, j) {
  const q = p.q; p.h[0] = WP[0] = x; p.h[1] = WP[1] = y; p.h[2] = WP[2] = z; for (let k = 0; k < 4; k++) q[k] = WQ[k] = a[i + k]; qcmul(Q1, 0, a, i, b, j); if (Q1[3] < 0) for (let k = 0; k < 4; k++) Q1[k] = -Q1[k]; Q1[3] += 1; qnorm(Q1, 0);
  const s = J.spine * 4, c = J.chest * 4; for (let k = 0; k < 4; k++) q[s + k] = q[c + k] = Q1[k]; place(J.spine); turn(q, J.spine); place(J.chest); turn(q, J.chest);
}
/** Head relative to the chest: 40 % neck, 60 % head. */
export function headLocal(p, pitch, yaw, roll) { qeuler(p.q, J.neck * 4, pitch * 0.4, yaw * 0.4, roll * 0.4); qeuler(p.q, J.head * 4, pitch * 0.6, yaw * 0.6, roll * 0.6); }
export function jaw(p, open) { qeuler(p.q, J.jaw * 4, open * 0.3, 0, 0); }

// ---- two-bone IK ---------------------------------------------------------------------------------------------------------------
// One flat array for numbers in and out. In: 0 start, 3 target, 6 pole. Out: 9 middle joint, 12 and 15 directions of the two bones,
// 18 hinge axis, 21 end of the chain.
const K = new Float64Array(24);
function ik(a, b, dmin, soft) {
  const sx = K[0], sy = K[1], sz = K[2], px = K[6], py = K[7], pz = K[8]; let ux = K[3] - sx, uy = K[4] - sy, uz = K[5] - sz, d = Math.sqrt(ux * ux + uy * uy + uz * uz); if (d < 1e-5) { ux = 0; uy = -1; uz = 0; d = 1e-5; } else { ux /= d; uy /= d; uz /= d; }
  const top = (a + b) * 0.9995, s0 = top - soft; if (d > s0) d = s0 + soft * (1 - Math.exp(-(d - s0) / soft)); if (d < dmin) d = dmin; // eases into full stretch, so knees never pop
  let k = px * ux + py * uy + pz * uz, vx = px - k * ux, vy = py - k * uy, vz = pz - k * uz, l = Math.sqrt(vx * vx + vy * vy + vz * vz); if (l < 1e-5) { vx = uy; vy = -ux; vz = 0; l = Math.sqrt(vx * vx + vy * vy) || 1; if (l < 1e-5) { vx = 1; l = 1; } } vx /= l; vy /= l; vz /= l;
  const x = (a * a - b * b + d * d) / (2 * d), r = Math.sqrt(Math.max(0, a * a - x * x));
  const mx = K[9] = sx + ux * x + vx * r, my = K[10] = sy + uy * x + vy * r, mz = K[11] = sz + uz * x + vz * r;
  const ex = K[21] = sx + ux * d, ey = K[22] = sy + uy * d, ez = K[23] = sz + uz * d;
  K[12] = (mx - sx) / a; K[13] = (my - sy) / a; K[14] = (mz - sz) / a; K[15] = (ex - mx) / b; K[16] = (ey - my) / b; K[17] = (ez - mz) / b;
  K[18] = vy * uz - vz * uy; K[19] = vz * ux - vx * uz; K[20] = vx * uy - vy * ux; // v x u: + rotation bends the joint
}
const Q1 = new Float64Array(4), Q2 = new Float64Array(4), Q3 = new Float64Array(4);
function bone(slot, s, i, at) { qframeA(Q1, 0, K, 18, K, at); qmulc(WQ, i * 4, Q1, 0, RF, rf(slot, s)); } // at: 12 upper, 15 lower bone

// ---- arms ------------------------------------------------------------------------------------------------------------------------
/** Where a relaxed elbow points for a hand direction t (unit, chest space). swivel + lifts the elbow outwards. Result in V. */
export function elbowPole(s, tx, ty, tz, swivel) {
  const g = SGN[s], h = Math.min(1, Math.max(0, (ty - 0.15) / 0.75)), k = h * h * (3 - 2 * h); let x = g * (0.34 + 0.66 * k), y = -1 + 0.7 * k, z = -0.55 + 0.7 * k; const d = x * tx + y * ty + z * tz; x -= d * tx; y -= d * ty; z -= d * tz;
  if (swivel) { const a = g * swivel, c = Math.cos(a), n = Math.sin(a), X = ty * z - tz * y, Y = tz * x - tx * z, Z = tx * y - ty * x; x = x * c + X * n; y = y * c + Y * n; z = z * c + Z * n; } V[0] = x; V[1] = y; V[2] = z; return V;
}
/** Free swinging arm: shoulder angles (rad) to hand target and elbow pole, both in chest space, relative to the shoulder.
 * SW in: 0 forward, 1 out, 2 inward, 3 elbow. SW out: 0 target, 3 pole, ready for armChestSW(). */
export const SW = new Float64Array(6);
export function armSwing(s) {
  const fwd = SW[0], out = SW[1], inward = SW[2], elbow = SW[3], g = SGN[s], ca = Math.cos(fwd), sa = Math.sin(fwd), co = Math.cos(out), so = Math.sin(out) * g, dx = so, dy = -co * ca, dz = co * sa; let ex = 0, ey = sa, ez = ca; // e: where the forearm folds to
  const a = -g * inward, c = Math.cos(a), n = Math.sin(a), k = ex * dx + ey * dy + ez * dz; ex -= k * dx; ey -= k * dy; ez -= k * dz; { const l = 1 / Math.sqrt(ex * ex + ey * ey + ez * ez); ex *= l; ey *= l; ez *= l; }
  const X = dy * ez - dz * ey, Y = dz * ex - dx * ez, Z = dx * ey - dy * ex; ex = ex * c + X * n; ey = ey * c + Y * n; ez = ez * c + Z * n; const cb = Math.cos(elbow), sb = Math.sin(elbow);
  SW[0] = dx * L_UP + (dx * cb + ex * sb) * L_FO; SW[1] = dy * L_UP + (dy * cb + ey * sb) * L_FO; SW[2] = dz * L_UP + (dz * cb + ez * sb) * L_FO; SW[3] = -ex; SW[4] = -ey; SW[5] = -ez; return SW;
}
const DROP = 0.24; // a hanging arm lets the shoulder sink and settle back (the rest pose has the arms at 45 degrees)
/** Collar bone for an arm that points along (x, y, z) in chest space, far = 0..1 how stretched it is. Returns how much the shoulder sinks. */
export function collar(q, o, g, x, y, z, far, shrug = 0) {
  const up = Math.max(0, Math.min(1, (y + 0.25) / 1.15)), low = Math.max(0, Math.min(1, (-y - 0.55) / 0.4)), dn = low * low * (3 - 2 * low) * DROP;
  qeuler(q, o, 0, -g * (Math.max(-0.22, Math.min(0.34, z * 0.2 - x * g * 0.16)) * far - dn * 0.3), -g * (up * up * 0.52 * far + shrug - dn)); return dn;
}
/** Solve an arm to a wrist target. Everything in BODY space; needs trunk() first. shrug: extra shoulder lift (rad). */
export function arm(p, s, tx, ty, tz, px, py, pz, shrug = 0) { K[3] = tx; K[4] = ty; K[5] = tz; K[6] = px; K[7] = py; K[8] = pz; armK(p, s, shrug); }
/** The same with target (3) and pole (6) already in K. */
function armK(p, s, shrug) {
  let tx = K[3], ty = K[4], tz = K[5]; const g = SGN[s], c = J.clav[s], a = J.arm[s], f = J.fore[s], q = p.q; place(c);
  // the collar bone helps when the hand goes up or far forward
  { const m = c * 3; irot(WQ, J.chest * 4, tx - WP[m], ty - WP[m + 1], tz - WP[m + 2]); let x = V[0] - OFF[a * 3], y = V[1] - OFF[a * 3 + 1], z = V[2] - OFF[a * 3 + 2]; const l = Math.sqrt(x * x + y * y + z * z) + 1e-6, far = Math.min(1, l / 0.45); x /= l; y /= l; z /= l;
    const dn = collar(q, c * 4, g, x, y, z, far, shrug); turn(q, c);
    if (dn) { const h = dn * 0.145 * Math.max(0, Math.min(1, (l - 0.44) / 0.1)); rot(WQ, J.chest * 4, 0, -h, 0); tx += V[0]; ty += V[1]; tz += V[2]; } }
  place(a); const k = a * 3; K[0] = WP[k]; K[1] = WP[k + 1]; K[2] = WP[k + 2]; K[3] = tx; K[4] = ty; K[5] = tz; ik(L_UP, L_FO, 0.155, 0.012);
  bone(0, s, a, 12); bone(1, s, f, 15); keep(q, a); const m = f * 3; WP[m] = K[9]; WP[m + 1] = K[10]; WP[m + 2] = K[11]; keep(q, f);
}
/** Same with target and pole relative to the shoulder rest point, in chest space. */
export function armChest(p, s, x, y, z, px, py, pz, shrug = 0) { SW[0] = x; SW[1] = y; SW[2] = z; SW[3] = px; SW[4] = py; SW[5] = pz; armChestSW(p, s, shrug); }
export function armChestSW(p, s, shrug) {
  const c = J.chest * 4, m = J.chest * 3, a = J.arm[s] * 3, b = J.clav[s] * 3; rot(WQ, c, SW[0] + OFF[a] + OFF[b], SW[1] + OFF[a + 1] + OFF[b + 1], SW[2] + OFF[a + 2] + OFF[b + 2]); K[3] = V[0] + WP[m]; K[4] = V[1] + WP[m + 1]; K[5] = V[2] + WP[m + 2]; rot(WQ, c, SW[3], SW[4], SW[5]); K[6] = V[0]; K[7] = V[1]; K[8] = V[2]; armK(p, s, shrug);
}
/** Relaxed hand: twist + turns the palm down (pronation), flex + bends towards the palm, dev + tips away from the thumb. */
export function wrist(p, s, twist, flex, dev) {
  const g = SGN[s], f = J.fore[s], h = J.hand[s], q = p.q, d = dr(1, s); qaxis(Q1, 0, DIR[d], DIR[d + 1], DIR[d + 2], g * twist * 0.5); qmul(q, f * 4, q, f * 4, Q1, 0); qmul(WQ, f * 4, WQ, f * 4, Q1, 0);
  qaxis(Q2, 0, 0, 0, -g, flex); qmul(Q1, 0, Q1, 0, Q2, 0); qaxis(Q2, 0, A, A * g, 0, dev); qmul(q, h * 4, Q1, 0, Q2, 0); place(h); turn(q, h);
}
/** Hand set by directions in body space: T = thumb side, K = knuckles. T wins. Wrist limits apply. */
export function wristTo(p, s, tx, ty, tz, kx, ky, kz, maxBend = 1.15) {
  const f = J.fore[s], h = J.hand[s], q = p.q, d = dr(1, s); let l = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz); tx *= l; ty *= l; tz *= l; let k = kx * tx + ky * ty + kz * tz; kx -= k * tx; ky -= k * ty; kz -= k * tz; l = Math.sqrt(kx * kx + ky * ky + kz * kz);
  if (l < 1e-4) { rot(WQ, f * 4, DIR[d], DIR[d + 1], DIR[d + 2]); kx = V[0]; ky = V[1]; kz = V[2]; k = kx * tx + ky * ty + kz * tz; kx -= k * tx; ky -= k * ty; kz -= k * tz; l = Math.sqrt(kx * kx + ky * ky + kz * kz) || 1; } kx /= l; ky /= l; kz /= l;
  qframe(Q1, 0, tx, ty, tz, kx, ky, kz); qmulc(Q2, 0, Q1, 0, RF, rf(2, s)); qcmul(Q1, 0, WQ, f * 4, Q2, 0); if (Q1[3] < 0) { Q1[0] = -Q1[0]; Q1[1] = -Q1[1]; Q1[2] = -Q1[2]; Q1[3] = -Q1[3]; }
  // split into twist about the forearm and bend of the wrist
  const ax = DIR[d], ay = DIR[d + 1], az = DIR[d + 2], pr = Q1[0] * ax + Q1[1] * ay + Q1[2] * az; let tw = 2 * Math.atan2(pr, Q1[3]); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI;
  qaxis(Q2, 0, ax, ay, az, tw); qmulc(Q3, 0, Q1, 0, Q2, 0); // Q1 = bend * twist
  tw = Math.max(-1.75, Math.min(1.75, tw)); if (Q3[3] < 0) { Q3[0] = -Q3[0]; Q3[1] = -Q3[1]; Q3[2] = -Q3[2]; Q3[3] = -Q3[3]; } const b = 2 * Math.acos(Math.min(1, Q3[3])); if (b > maxBend) { const r = Math.sin(maxBend / 2) / Math.sin(b / 2); Q3[0] *= r; Q3[1] *= r; Q3[2] *= r; Q3[3] = Math.cos(maxBend / 2); }
  // forearm takes half of the twist, so the hand keeps its orientation: fore' = fore * t/2, hand = t/2^-1 * bend * t
  qaxis(Q1, 0, ax, ay, az, tw * 0.5); qmul(q, f * 4, q, f * 4, Q1, 0); qmul(WQ, f * 4, WQ, f * 4, Q1, 0); qaxis(Q2, 0, ax, ay, az, tw); qmul(Q3, 0, Q3, 0, Q2, 0); qcmul(q, h * 4, Q1, 0, Q3, 0); place(h); turn(q, h);
}
/** Fist around a shaft that should point along T (thumb side), as well as a forearm and a wrist can. Only the axis matters.
 * mem (5 floats at mk) with dt: remembers twist and bend, so the hand never snaps round when the shaft passes a side it cannot reach. */
export function grip(p, s, tx, ty, tz, maxBend = 0.8, rest = 0.3, mem = null, mk = 0, dt = 0) {
  const g = SGN[s], f = J.fore[s], h = J.hand[s], q = p.q, k = dr(1, s), dx = DIR[k], dy = DIR[k + 1]; let l = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz || 1); irot(WQ, f * 4, tx * l, ty * l, tz * l); const x = V[0], y = V[1], z = V[2], a = x * dx + y * dy, px = x - a * dx, py = y - a * dy, m = Math.sqrt(px * px + py * py + z * z);
  let tw = Math.atan2(dy * px - dx * py, z), w = Math.min(1, Math.max(0, (m - 0.1) / 0.4)); w = w * w * (3 - 2 * w); const b = g * rest;
  if (mem && mem[mk + 1]) { const was = mem[mk]; if (tw - was > Math.PI) tw -= 2 * Math.PI; else if (tw - was < -Math.PI) tw += 2 * Math.PI; tw = Math.max(-1.5, Math.min(1.5, tw)) * w + b * (1 - w); const st = (tw - was) * (1 - Math.exp(-dt * 26)), top = 13 * dt; tw = was + (st > top ? top : st < -top ? -top : st); }
  else tw = Math.max(-1.5, Math.min(1.5, tw)) * w + b * (1 - w); // rotation of the thumb (+z) about the forearm
  const c = Math.cos(tw), n = Math.sin(tw), ux = dy * n, uy = -dx * n, uz = c; let ax = uy * z - uz * y, ay = uz * x - ux * z, az = ux * y - uy * x; l = Math.sqrt(ax * ax + ay * ay + az * az); let be = Math.atan2(l, ux * x + uy * y + uz * z); { let k = (be - 1.9) / 0.9; k = k < 0 ? 0 : k > 1 ? 1 : k; if (be > maxBend) be = maxBend; be *= 1 - k * k * (3 - 2 * k); }
  if (l > 1e-5) { l = be / l; ax *= l; ay *= l; az *= l; } else ax = ay = az = 0;
  if (mem) { if (mem[mk + 1]) { const e = 1 - Math.exp(-dt * 26), bx = mem[mk + 2], by = mem[mk + 3], bz = mem[mk + 4]; ax = (ax - bx) * e; ay = (ay - by) * e; az = (az - bz) * e; l = Math.sqrt(ax * ax + ay * ay + az * az); const r = l > 11 * dt ? 11 * dt / l : 1; ax = bx + ax * r; ay = by + ay * r; az = bz + az * r; } mem[mk] = tw; mem[mk + 1] = 1; mem[mk + 2] = ax; mem[mk + 3] = ay; mem[mk + 4] = az; }
  be = Math.sqrt(ax * ax + ay * ay + az * az); if (be > 1e-5) qaxis(Q3, 0, ax / be, ay / be, az / be, be); else qaxis(Q3, 0, 1, 0, 0, 0);
  qaxis(Q1, 0, dx, dy, 0, tw * 0.5); qmul(q, f * 4, q, f * 4, Q1, 0); qmul(WQ, f * 4, WQ, f * 4, Q1, 0); qaxis(Q2, 0, dx, dy, 0, tw); qmul(Q3, 0, Q3, 0, Q2, 0); qcmul(q, h * 4, Q1, 0, Q3, 0); place(h); turn(q, h);
}
/** curl 0 = flat hand, 0.35 relaxed, 1 = fist. thumb likewise. */
export function fingers(p, s, curl, th = curl) {
  const g = SGN[s], q = p.q; qaxis(q, J.fing[s] * 4, 0, 0, -g, 0.05 + curl * 1.6); qaxis(Q1, 0, 0, 0, -g, th * 0.75); qaxis(Q2, 0, A * g, -A, 0, -g * th * 0.55); qmul(q, J.thumb[s] * 4, Q2, 0, Q1, 0);
}

// ---- legs ------------------------------------------------------------------------------------------------------------------------------
export function setFoot(p, s, x, y, z, pitch, yaw, roll, knee = 0, toe = 0, boot = 0) { const o = s * FN, f = p.f; f[o] = x; f[o + 1] = y; f[o + 2] = z; qeuler(f, o + 3, pitch, yaw, roll); f[o + 7] = knee; f[o + 8] = toe; f[o + 9] = boot; }
/** Ankle position for a foot whose flat print is centred under (x, z) at height y, rolled by pitch: heel up pivots on the ball and then the toe tip, toe up pivots on the heel. Result in V, toe bend in V3. */
export const roll = { toe: 0 };
const BALL_Z = TOE_Z - ANKLE_Z, BALL_Y = ANKLE - TOE_Y, HEEL_Z = 0.058, TIP = 0.07, MTP = 50 * D;
export function footRoll(x, y, z, pitch, yaw) {
  let fy, fz; if (pitch >= 0) { const c = Math.cos(pitch), n = Math.sin(pitch), e = pitch > MTP ? pitch - MTP : 0, ce = Math.cos(e), se = Math.sin(e); // ball joint after tipping over the toe tip
    const by = TOE_Y * ce + TIP * se, bz = BALL_Z + TIP - (TIP * ce - TOE_Y * se); fy = by + BALL_Y * c + BALL_Z * n; fz = bz + BALL_Y * n - BALL_Z * c; roll.toe = -Math.min(pitch, MTP); }
  else { const c = Math.cos(pitch), n = Math.sin(pitch); fy = ANKLE * c - HEEL_Z * n; fz = -HEEL_Z + ANKLE * n + HEEL_Z * c; roll.toe = 0; } // about the heel edge
  const sy = Math.sin(yaw), cy = Math.cos(yaw); V[0] = x + sy * fz; V[1] = y + fy; V[2] = z + cy * fz; return V;
}
/** A leg folds and stretches only so fast: kn = knee angles of the last frame (-1 = none yet), m = largest change now. Moves the foot target along the line from the hip joint. */
export function limitLeg(p, s, kn, m) {
  const a = J.thigh[s], k = a * 3, o = s * FN, f = p.f; place(a); const x = f[o] - WP[k], y = f[o + 1] - WP[k + 1], z = f[o + 2] - WP[k + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-4, S = L_TH * L_TH + L_SH * L_SH, T = 2 * L_TH * L_SH, K = Math.acos(Math.max(-1, Math.min(1, (d * d - S) / T))), was = kn[s];
  if (was < 0 || Math.abs(K - was) <= m) { kn[s] = K; return; } const t = kn[s] = K > was ? was + m : was - m, q = Math.sqrt(S + T * Math.cos(t)) / d; f[o] = WP[k] + x * q; f[o + 1] = WP[k + 1] + y * q; f[o + 2] = WP[k + 2] + z * q;
}
/** Solve both legs from the foot targets in p.f. Needs the hips in WQ / WP. */
export function legs(p) { leg(p, 0); leg(p, 1); }
export function leg(p, s) {
  const g = SGN[s], o = s * FN, f = p.f, q = p.q, a = J.thigh[s], b = J.shin[s], c = J.foot[s], t = J.toe[s]; place(a); const k = a * 3, hx = WP[k], hy = WP[k + 1], hz = WP[k + 2], ax = f[o], ay = f[o + 1], az = f[o + 2];
  let ux = ax - hx, uy = ay - hy, uz = az - hz; const d = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1e-5; ux /= d; uy /= d; uz /= d;
  // the knee points between where the pelvis and the foot point. Only the heading of the foot counts, not its pitch, and the direction
  // is carried along with the leg from hanging down to where it is now, so it has no blind spot when a knee comes up high.
  rot(WQ, 0, 0, 1, 0); const Ux = V[0], Uy = V[1], Uz = V[2]; rot(WQ, 0, 0, 0, 1); let px = V[0], py = V[1], pz = V[2]; rot(f, o + 3, 1, 0, 0); { const x = V[0], y = V[1], z = V[2]; px = px * 0.45 + (y * Uz - z * Uy) * 0.55; py = py * 0.45 + (z * Ux - x * Uz) * 0.55; pz = pz * 0.45 + (x * Uy - y * Ux) * 0.55; }
  { const x = Uy * pz - Uz * py, y = Uz * px - Ux * pz, z = Ux * py - Uy * px; px += g * 0.05 * x; py += g * 0.05 * y; pz += g * 0.05 * z; }
  { const k = (ux * px + uy * py + uz * pz) / Math.max(0.04, 1 - ux * Ux - uy * Uy - uz * Uz); px -= k * (ux - Ux); py -= k * (uy - Uy); pz -= k * (uz - Uz); }
  let m = px * ux + py * uy + pz * uz; px -= m * ux; py -= m * uy; pz -= m * uz; m = Math.sqrt(px * px + py * py + pz * pz); if (m < 1e-4) { rot(WQ, 0, 0, 1, 0); px = V[0]; py = V[1]; pz = V[2]; m = px * ux + py * uy + pz * uz; px -= m * ux; py -= m * uy; pz -= m * uz; m = Math.sqrt(px * px + py * py + pz * pz) || 1; } px /= m; py /= m; pz /= m;
  let ex = uy * pz - uz * py, ey = uz * px - ux * pz, ez = ux * py - uy * px, th = -g * f[o + 7]; // e = u x p; turning by + moves the left knee inwards
  const lock = f[o + 9]; if (lock > 0) { // a ski boot holds the shin in the plane of the ski: find the knee on its circle that satisfies this
    rot(f, o + 3, 1, 0, 0); const Xx = V[0], Xy = V[1], Xz = V[2], dd = Math.min(d, LEG_MAX * 0.9995), x = (L_TH * L_TH - L_SH * L_SH + dd * dd) / (2 * dd), r = Math.sqrt(Math.max(1e-6, L_TH * L_TH - x * x)), cc = (hx + ux * x - ax) * Xx + (hy + uy * x - ay) * Xy + (hz + uz * x - az) * Xz, aa = r * (px * Xx + py * Xy + pz * Xz), bb = r * (ex * Xx + ey * Xy + ez * Xz), R = Math.sqrt(aa * aa + bb * bb);
    let w; if (R < 1e-6) w = 0; else { const e = Math.acos(Math.max(-1, Math.min(1, -cc / R))), b0 = Math.atan2(bb, aa); let w1 = b0 + e, w2 = b0 - e; w1 = Math.atan2(Math.sin(w1), Math.cos(w1)); w2 = Math.atan2(Math.sin(w2), Math.cos(w2)); const a1 = w1 * w1 * w1 * w1 + 1e-9, a2 = w2 * w2 * w2 * w2 + 1e-9; w = (w1 * a2 + w2 * a1) / (a1 + a2); } // two knees fit: take the nearer one, crossing over smoothly
    const near = Math.max(0, Math.min(1, (r - 0.025) / 0.075)); w = Math.max(-1.25, Math.min(1.25, w)); th += (w - th) * lock * near * near * (3 - 2 * near); } // a straight leg has no knee to place
  { const S = p.sw; if (S) { const w = S[s], m = p.swm; if (w > -9 && Math.abs(th - w) > m) th = th > w ? w + m : w - m; S[s] = th; } } // skis: the knee swivels only so fast (state of the owner)
  if (th) { const co = Math.cos(th), si = Math.sin(th); px = px * co + ex * si; py = py * co + ey * si; pz = pz * co + ez * si; }
  K[0] = hx; K[1] = hy; K[2] = hz; K[3] = ax; K[4] = ay; K[5] = az; K[6] = px; K[7] = py; K[8] = pz; ik(L_TH, L_SH, 0.24, 0.006); bone(3, s, a, 12); bone(4, s, b, 15); keep(q, a); WP[b * 3] = K[9]; WP[b * 3 + 1] = K[10]; WP[b * 3 + 2] = K[11]; keep(q, b);
  WP[c * 3] = K[21]; WP[c * 3 + 1] = K[22]; WP[c * 3 + 2] = K[23]; WQ[c * 4] = f[o + 3]; WQ[c * 4 + 1] = f[o + 4]; WQ[c * 4 + 2] = f[o + 5]; WQ[c * 4 + 3] = f[o + 6]; keep(q, c); qeuler(q, t * 4, f[o + 8], 0, 0); place(t); turn(q, t);
}
/** Fill the foot records from the current WQ / WP (after fk), e.g. to bake a clip. */
export function readFeet(p) { for (let s = 0; s < 2; s++) { const o = s * FN, c = J.foot[s]; for (let i = 0; i < 3; i++) p.f[o + i] = WP[c * 3 + i]; for (let i = 0; i < 4; i++) p.f[o + 3 + i] = WQ[c * 4 + i]; } }

// ---- output -------------------------------------------------------------------------------------------------------------------------------
/** Bone world matrices: root rotation rq, position, uniform scale. */
export function emit(out, rq, rx, ry, rz, s) {
  const ax = rq[0], ay = rq[1], az = rq[2], aw = rq[3];
  for (let i = 0; i < NB; i++) {
    const k = i * 4, m = i * 3, o = i * 16, bx = WQ[k], by = WQ[k + 1], bz = WQ[k + 2], bw = WQ[k + 3], x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz;
    const x2 = 2 * x * s, y2 = 2 * y * s, z2 = 2 * z * s, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    out[o] = s - yy - zz; out[o + 1] = xy + wz; out[o + 2] = xz - wy; out[o + 3] = 0; out[o + 4] = xy - wz; out[o + 5] = s - xx - zz; out[o + 6] = yz + wx; out[o + 7] = 0; out[o + 8] = xz + wy; out[o + 9] = yz - wx; out[o + 10] = s - xx - yy; out[o + 11] = 0;
    const px = WP[m] * s, py = WP[m + 1] * s, pz = WP[m + 2] * s, tx = 2 * (ay * pz - az * py), ty = 2 * (az * px - ax * pz), tz = 2 * (ax * py - ay * px); out[o + 12] = rx + px + aw * tx + ay * tz - az * ty; out[o + 13] = ry + py + aw * ty + az * tx - ax * tz; out[o + 14] = rz + pz + aw * tz + ax * ty - ay * tx; out[o + 15] = 1;
  }
}

// ---- held things ---------------------------------------------------------------------------------------------------------------------------
// Palm frame in hand bone space: y = thumb side, z = knuckles, origin in the closed fist.
export const PALM = [0, 1].map((s) => { const g = SGN[s], kx = A * g, ky = -A, px = -A * g, py = -A, o = 0.078, u = 0.026, xx = 1 * ky - 0, xy = 0 - 1 * kx; void xx; void xy; // x = y cross z
  return Float64Array.from([-ky, kx, 0, 0, 0, 0, 1, 0, kx, ky, 0, 0, kx * o + px * u, ky * o + py * u, 0.004, 1]); });
/** m = a * b for column-major 4x4 (affine). */
export function mat4(m, o, a, i, b, j) {
  for (let c = 0; c < 4; c++) { const x = b[j + c * 4], y = b[j + c * 4 + 1], z = b[j + c * 4 + 2], w = c === 3 ? 1 : 0; m[o + c * 4] = a[i] * x + a[i + 4] * y + a[i + 8] * z + a[i + 12] * w; m[o + c * 4 + 1] = a[i + 1] * x + a[i + 5] * y + a[i + 9] * z + a[i + 13] * w; m[o + c * 4 + 2] = a[i + 2] * x + a[i + 6] * y + a[i + 10] * z + a[i + 14] * w; m[o + c * 4 + 3] = w; }
}

// ---- mirrored pose ---------------------------------------------------------------------------------------------------------------------------
const MIR = Int8Array.from({ length: NB }, (_, i) => { for (const k of ['clav', 'arm', 'fore', 'hand', 'fing', 'thumb', 'thigh', 'shin', 'foot', 'toe']) { const p = J[k]; if (p[0] === i) return p[1]; if (p[1] === i) return p[0]; } return i; });
const mp = new Pose();
export function mirror(p) {
  mp.copy(p); for (let i = 0; i < NB; i++) { const a = i * 4, b = MIR[i] * 4; p.q[a] = mp.q[b]; p.q[a + 1] = -mp.q[b + 1]; p.q[a + 2] = -mp.q[b + 2]; p.q[a + 3] = mp.q[b + 3]; } p.h[0] = -mp.h[0];
  for (let s = 0; s < 2; s++) { const a = s * FN, b = (1 - s) * FN; p.f[a] = -mp.f[b]; p.f[a + 1] = mp.f[b + 1]; p.f[a + 2] = mp.f[b + 2]; p.f[a + 3] = mp.f[b + 3]; p.f[a + 4] = -mp.f[b + 4]; p.f[a + 5] = -mp.f[b + 5]; p.f[a + 6] = mp.f[b + 6]; p.f[a + 7] = mp.f[b + 7]; p.f[a + 8] = mp.f[b + 8]; p.f[a + 9] = mp.f[b + 9]; }
}
