// Falling people. 13 parts (particles with a rotation) held together by joints with hinge, twist and cone limits, solved by
// position based dynamics in small steps, so it stays calm at 30 and 60 fps. Spheres touch the snow, capsules touch trees and walls.
// new Ragdoll(char, { vx, vy, vz, at, force, spin, minTime }) takes over from the drawn pose; when the body lies still and is allowed
// to, it hands over to GetUp, which cross-fades into the clip that fits how the person lies.
import { G } from '../core/G.js';
import { REST, BI, NB } from './skeleton.js';
import { A, J, SGN, V, WQ, WP, PAR, FN, Pose, fk, emit, qframe, qmul, qcmul, qlerp, qnorm, rot, irot, fingers, mirror, collar } from './pose.js';
import { CLIPS } from './clips.js';
import { GRAV, clamp, sat, smooth, wrapAngle, hash2 } from '../core/math.js';

const R3 = (n) => REST[BI[n]], N = 13, PEL = 0, CH = 1, HD = 2, mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), LR = ['L', 'R'];
const SURF_MU = [0.42, 0.25, 0.1, 0.6, 0.62, 0.5, 0.5, 0.4, 0.25], SINK = [0.085, 0.012, 0, 0, 0, 0, 0, 0, 0.012];
// bone, centre of mass in the rest pose, mass, moment of inertia (one number per part is plenty)
const PART = [['hips', [0, 0.985, 0], 14, 0.17], ['chest', [0, 1.33, 0], 25, 0.4], ['head', [0, 1.68, 0.015], 5.5, 0.05]];
for (const s of LR) PART.push(['arm' + s, mix3(R3('arm' + s), R3('fore' + s), 0.5), 2.4, 0.032]); for (const s of LR) PART.push(['fore' + s, mix3(R3('fore' + s), R3('hand' + s), 0.62), 2, 0.032]);
for (const s of LR) PART.push(['thigh' + s, mix3(R3('thigh' + s), R3('shin' + s), 0.45), 8.5, 0.14]); for (const s of LR) PART.push(['shin' + s, mix3(R3('shin' + s), R3('foot' + s), 0.45), 3.8, 0.08]); for (const s of LR) PART.push(['foot' + s, [R3('foot' + s)[0], 0.05, 0.04], 2, 0.03]);
const BONE = PART.map((p) => BI[p[0]]), COM = PART.map((p) => p[1]), IM = Float64Array.from(PART, (p) => 1 / p[2]), II = Float64Array.from(PART, (p) => 1 / p[3]), MASS = PART.reduce((a, p) => a + p[2], 0);
// joints: parent part, child part, anchor, kind, data. Angles in rad; all part frames agree in the rest pose
const VEC = 0, HINGE = 1, HIP = 2, SHO = 3, JT = [[PEL, CH, [0, 1.13, -0.01], VEC, [-0.45, 0.95, 0.6, 0.45]], [CH, HD, [0, 1.53, -0.01], VEC, [-0.65, 0.7, 0.95, 0.55]]];
LR.forEach((s, i) => { const g = SGN[i]; JT.push([CH, 3 + i, R3('arm' + s), SHO, [A * g, -A, 0, g, 1.3]], [3 + i, 5 + i, R3('fore' + s), HINGE, [-A, -A * g, 0, 0.06, 2.45]], [PEL, 7 + i, R3('thigh' + s), HIP, [0, -1, 0, g, 0.6]], [7 + i, 9 + i, R3('shin' + s), HINGE, [1, 0, 0, 0.04, 2.4]], [9 + i, 11 + i, R3('foot' + s), HINGE, [1, 0, 0, -0.3, 0.55]]); });
const NJ = JT.length, JA = Int8Array.from(JT, (j) => j[0]), JB = Int8Array.from(JT, (j) => j[1]), JK = Int8Array.from(JT, (j) => j[3]), JD = JT.map((j) => Float64Array.from(j[4])), LA = new Float64Array(NJ * 3), LB = new Float64Array(NJ * 3);
JT.forEach((j, i) => { for (let k = 0; k < 3; k++) { LA[i * 3 + k] = j[2][k] - COM[j[0]][k]; LB[i * 3 + k] = j[2][k] - COM[j[1]][k]; } });
// what the muscles aim for. Every state has two extreme poses and swings between them: limp, braced for the impact, flailing in the
// air, digging in on the back and on the belly. Joints in order: spine, neck, then shoulder, elbow, hip, knee, ankle per side
const quatOf = (r) => { const a = Math.hypot(...r) || 1e-9, s = Math.sin(a / 2) / a; return [r[0] * s, r[1] * s, r[2] * s, Math.cos(a / 2)]; }, unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Upper arm along d with the elbow folding towards b (chest space, written for the left arm). */
const armQ = (g, d, b) => { d = unit([d[0] * g, d[1], d[2]]); b = [b[0] * g, b[1], b[2]]; const k = b[0] * d[0] + b[1] * d[1] + b[2] * d[2]; b = unit(b.map((v, i) => v - d[i] * k)); const t = crs(b, d), o = [0, 0, 0, 1], X_ = d.map((v, i) => A * (g * v + t[i])), Y_ = d.map((v, i) => A * (g * t[i] - v)); qframe(o, 0, ...X_, ...Y_); return o; };
/** spine, neck, [arm direction, elbow side, elbow], [hip flex, out, knee, ankle] */
const stance = (sp, nk_, [d, b, e], [hf, ab, kn, an]) => Float64Array.from([quatOf([sp, 0, 0]), quatOf([nk_, 0, 0]), ...SGN.flatMap((g) => [armQ(g, d, b), quatOf([-A * e, -A * g * e, 0]), quatOf([-hf, 0, ab * g]), quatOf([kn, 0, 0]), quatOf([an, 0, 0])])].flat());
const LIMP = 0, BRACED = 1, FLAIL = 2, BACK = 3, BELLY = 4, AIM = [
  [stance(0.18, 0.1, [[0.75, -0.62, 0.15], [0, 0, 1], 0.5], [0.3, 0.12, 0.45, 0.15]), stance(0.12, 0.05, [[0.75, -0.62, 0.1], [0, 0, 1], 0.45], [0.25, 0.14, 0.4, 0.15])],
  [stance(0.5, 0.3, [[0.42, -0.1, 0.9], [-0.4, 0.9, 0], 1.0], [0.85, 0.15, 1.05, 0]), stance(0.4, 0.2, [[0.55, 0.15, 0.85], [-0.4, 0.9, 0], 0.8], [0.7, 0.2, 0.9, 0])],
  [stance(-0.05, 0.1, [[0.8, 0.5, 0.35], [0, 0.4, 0.9], 0.45], [1.05, 0.25, 1.25, 0.1]), stance(0.15, 0.1, [[0.75, -0.35, 0.6], [0, 0.9, 0.3], 0.9], [-0.15, 0.3, 0.35, 0.3])],
  [stance(0.3, 0.45, [[0.92, -0.3, -0.25], [0, 0.6, 0.8], 0.3], [0.5, 0.25, 0.45, -0.25]), stance(0.42, 0.55, [[0.8, 0.15, 0.4], [0, 0.75, 0.65], 0.85], [1.0, 0.35, 1.15, -0.1])],
  [stance(-0.2, -0.4, [[0.5, 0.8, 0.3], [-0.6, 0.5, -0.1], 0.7], [-0.1, 0.22, 0.2, -0.2]), stance(-0.3, -0.6, [[0.85, 0.35, 0.35], [-0.1, 0.9, 0.2], 1.15], [0.2, 0.38, 0.85, 0.3])]], PHASE = [0, 1, 0.4, 0.9, 0, 0.7, 1.4, 1.9, 2.6, 3.1, 3.8, 4.4], SWING = [0.4, 5, 9, 6.5, 6];
// contact spheres: part, centre, radius, how much it catches, normal group
const SPH = [[PEL, [0.1, 0.93, -0.015], 0.112, 1, 0], [PEL, [-0.1, 0.93, -0.015], 0.112, 1, 0], [CH, [0.125, 1.39, -0.005], 0.098, 1, 1], [CH, [-0.125, 1.39, -0.005], 0.098, 1, 1], [CH, [0, 1.2, 0], 0.122, 1, 1], [HD, [0, 1.69, 0.015], 0.108, 1.2, 1]];
LR.forEach((s, i) => { const h = R3('hand' + s), f = R3('fingers' + s), t = R3('foot' + s); SPH.push([3 + i, R3('fore' + s), 0.052, 1.5, 1], [5 + i, mix3(h, f, 0.5), 0.045, 1.9, 1], [7 + i, R3('shin' + s), 0.064, 1.5, 0], [9 + i, [t[0], 0.11, t[2]], 0.056, 1.5, 2 + i], [11 + i, [t[0], 0.036, 0.15], 0.036, 2, 2 + i], [11 + i, [t[0], 0.045, -0.075], 0.04, 1.7, 2 + i]); });
const NS = SPH.length, SB = Int8Array.from(SPH, (s) => s[0]), SR = Float64Array.from(SPH, (s) => s[2]), SM = Float64Array.from(SPH, (s) => s[3]), SG = Int8Array.from(SPH, (s) => s[4]), SL = Float64Array.from(SPH.flatMap((s) => s[1].map((v, k) => v - COM[s[0]][k])));
// capsules against statics: part, from, to, radius
const CAP = [[PEL, [0, 0.95, 0], [0, 1.1, 0], 0.125], [CH, [0, 1.16, 0], [0, 1.45, -0.01], 0.13], [HD, [0, 1.62, 0.01], [0, 1.71, 0.015], 0.1]]; LR.forEach((s, i) => CAP.push([3 + i, R3('arm' + s), R3('fore' + s), 0.055], [5 + i, R3('fore' + s), R3('fingers' + s), 0.045], [7 + i, R3('thigh' + s), R3('shin' + s), 0.075], [9 + i, R3('shin' + s), R3('foot' + s), 0.058]));
const NC = CAP.length, CB = Int8Array.from(CAP, (c) => c[0]), CR = Float64Array.from(CAP, (c) => c[3]), C0 = Float64Array.from(CAP.flatMap((c) => c[1].map((v, k) => v - COM[c[0]][k]))), C1 = Float64Array.from(CAP.flatMap((c) => c[2].map((v, k) => v - COM[c[0]][k])));
// pairs of spheres that keep limbs out of the trunk and off each other: hands and elbows against chest and pelvis, knees, ankles
const PAIR = []; for (let i = 0; i < 2; i++) { const o = 6 + i * 6; for (const t of [0, 1, 4]) PAIR.push([o + 1, t], [o, t]); } PAIR.push([8, 14], [9, 15], [7, 8], [13, 14]);

const h3 = new Float64Array(N * 3), h4 = new Float64Array(N * 4), Q1 = new Float64Array(4), Q2 = new Float64Array(4), GP = new Float64Array(NS * 7), GN = [{}, {}, {}, {}], KN = 48, KB = new Int8Array(KN), KR = new Float64Array(KN * 3), KD = new Float64Array(KN * 3), KL = new Float64Array(KN), KV = new Float64Array(KN), KM = new Float64Array(KN), KE = new Float64Array(KN), near = [], P = new Pose(), IDQ = [0, 0, 0, 1];
let nk = 0, X, Q, U, W, H = 1; // the body that is being solved
/** Move and turn a part by an impulse (PR 3..5) at an offset (PR 0..2). In an array, because decimals as arguments make garbage. */
const PR = new Float64Array(6);
function push(b) { const i = b * 3, m = IM[b], w = II[b], rx = PR[0], ry = PR[1], rz = PR[2], px = PR[3], py = PR[4], pz = PR[5]; X[i] += px * m; X[i + 1] += py * m; X[i + 2] += pz * m; PR[0] = (ry * pz - rz * py) * w; PR[1] = (rz * px - rx * pz) * w; PR[2] = (rx * py - ry * px) * w; turnA(b, PR, 0, 1); }
/** turn() by k times the vector at a[o]. */
function turnA(b, a, o, k) { const i = b * 4, x = a[o] * k, y = a[o + 1] * k, z = a[o + 2] * k, qx = Q[i], qy = Q[i + 1], qz = Q[i + 2], qw = Q[i + 3]; Q[i] = qx + 0.5 * (x * qw + y * qz - z * qy); Q[i + 1] = qy + 0.5 * (y * qw + z * qx - x * qz); Q[i + 2] = qz + 0.5 * (z * qw + x * qy - y * qx); Q[i + 3] = qw - 0.5 * (x * qx + y * qy + z * qz); qnorm(Q, i); }
function turn(b, x, y, z) { const i = b * 4, qx = Q[i], qy = Q[i + 1], qz = Q[i + 2], qw = Q[i + 3]; Q[i] = qx + 0.5 * (x * qw + y * qz - z * qy); Q[i + 1] = qy + 0.5 * (y * qw + z * qx - x * qz); Q[i + 2] = qz + 0.5 * (z * qw + x * qy - y * qx); Q[i + 3] = qw - 0.5 * (x * qx + y * qy + z * qz); qnorm(Q, i); }
/** Turn two joined parts against each other by the rotation vector in V (world). */
function twist2(a, b) { const wa = II[a], wb = II[b], s = 1 / (wa + wb); turnA(b, V, 0, wb * s); turnA(a, V, 0, -wa * s); }
function limit(j, tone, tq) {
  const a = JA[j], b = JB[j], d = JD[j], k = JK[j]; qcmul(Q1, 0, Q, a * 4, Q, b * 4); if (Q1[3] < 0) { Q1[0] = -Q1[0]; Q1[1] = -Q1[1]; Q1[2] = -Q1[2]; Q1[3] = -Q1[3]; } const qx = Q1[0], qy = Q1[1], qz = Q1[2], qw = Q1[3]; let ex = 0, ey = 0, ez = 0; // correction in the parent frame
  if (tone > 0) { const o = j * 4, tx = tq[o], ty = tq[o + 1], tz = tq[o + 2], tw = tq[o + 3]; let x = tx * qw - tw * qx - ty * qz + tz * qy, y = ty * qw - tw * qy - tz * qx + tx * qz, z = tz * qw - tw * qz - tx * qy + ty * qx; const w = tw * qw + tx * qx + ty * qy + tz * qz, s = (w < 0 ? -2 : 2) * tone; ex = x * s; ey = y * s; ez = z * s; }
  if (k === VEC) { const s = 2 * (1 + (1 - qw) * 0.17), x = qx * s, y = qy * s, z = qz * s; ex += clamp(x, d[0], d[1]) - x; ey += clamp(y, -d[2], d[2]) - y; ez += clamp(z, -d[3], d[3]) - z; }
  else if (k === HINGE) {
    const ax = d[0], ay = d[1], az = d[2]; rot(Q1, 0, ax, ay, az); const cx = V[0], cy = V[1], cz = V[2]; ex += (cy * az - cz * ay) * 0.9; ey += (cz * ax - cx * az) * 0.9; ez += (cx * ay - cy * ax) * 0.9; // child axis onto the parent axis
    let t = 2 * Math.atan2(qx * ax + qy * ay + qz * az, qw); if (t > Math.PI) t -= 2 * Math.PI; if (t < -1.6 && d[4] > 2) t += 2 * Math.PI; const e = clamp(t, d[3], d[4]) - t; ex += ax * e; ey += ay * e; ez += az * e;
  } else {
    const ax = d[0], ay = d[1], az = d[2], g = d[3]; rot(Q1, 0, ax, ay, az); const x = V[0], y = V[1], z = V[2]; let tx = x, ty = y, tz = z; // direction of the limb in the parent frame
    if (k === HIP) { const fl = Math.atan2(z, -y), ab = Math.asin(clamp(g * x, -1, 1)), f2 = clamp(fl, -0.42, 2.05), a2 = clamp(ab, -0.35, 0.8); if (f2 !== fl || a2 !== ab) { tx = g * Math.sin(a2); const c = Math.cos(a2); ty = -c * Math.cos(f2); tz = c * Math.sin(f2); } }
    else { const cx = g * 0.72, cy = -0.28, cz = 0.635, c = x * cx + y * cy + z * cz; if (c < -0.2) { const s = Math.sqrt(1 - c * c) || 1e-6, m = 0.98 / s; tx = cx * -0.2 + (x - cx * c) * m; ty = cy * -0.2 + (y - cy * c) * m; tz = cz * -0.2 + (z - cz * c) * m; } }
    ex += y * tz - z * ty; ey += z * tx - x * tz; ez += x * ty - y * tx; let t = 2 * Math.atan2(qx * ax + qy * ay + qz * az, qw); const e = clamp(t, -d[4], d[4]) - t; ex += x * e; ey += y * e; ez += z * e;
  }
  const m = Math.abs(ex) + Math.abs(ey) + Math.abs(ez); if (m < 1e-7) return; if (m > 0.35) { const s = 0.35 / m; ex *= s; ey *= s; ez *= s; } rot(Q, a * 4, ex, ey, ez); twist2(a, b);
}
function joint(j) {
  const a = JA[j], b = JB[j], i = j * 3, p = a * 3, q = b * 3; rot(Q, a * 4, LA[i] * H, LA[i + 1] * H, LA[i + 2] * H); const ax = V[0], ay = V[1], az = V[2]; rot(Q, b * 4, LB[i] * H, LB[i + 1] * H, LB[i + 2] * H); const bx = V[0], by = V[1], bz = V[2]; let x = X[p] + ax - X[q] - bx, y = X[p + 1] + ay - X[q + 1] - by, z = X[p + 2] + az - X[q + 2] - bz; const c = Math.sqrt(x * x + y * y + z * z); if (c < 1e-7) return; x /= c; y /= c; z /= c;
  const ux = ay * z - az * y, uy = az * x - ax * z, uz = ax * y - ay * x, vx = by * z - bz * y, vy = bz * x - bx * z, vz = bx * y - by * x, l = c / (IM[a] + IM[b] + (ux * ux + uy * uy + uz * uz) * II[a] + (vx * vx + vy * vy + vz * vz) * II[b]); PR[0] = ax; PR[1] = ay; PR[2] = az; PR[3] = -x * l; PR[4] = -y * l; PR[5] = -z * l; push(a); PR[0] = bx; PR[1] = by; PR[2] = bz; PR[3] = x * l; PR[4] = y * l; PR[5] = z * l; push(b);
}
/** One contact: depth d along n at offset r from the centre of part b. Resting overlap is pushed out gently, never shot out. */
function touch(b, rx, ry, rz, nx, ny, nz, d, h, mu, e) {
  const i = b * 3, wx = W[i], wy = W[i + 1], wz = W[i + 2], vn = (U[i] + wy * rz - wz * ry) * nx + (U[i + 1] + wz * rx - wx * rz) * ny + (U[i + 2] + wx * ry - wy * rx) * nz, most = Math.max(0, -vn) * h + 2.4 * h; if (d > most) d = most;
  const ux = ry * nz - rz * ny, uy = rz * nx - rx * nz, uz = rx * ny - ry * nx, l = d / (IM[b] + (ux * ux + uy * uy + uz * uz) * II[b]); PR[0] = rx; PR[1] = ry; PR[2] = rz; PR[3] = nx * l; PR[4] = ny * l; PR[5] = nz * l; push(b); if (nk >= KN) return; const k = nk++, o = k * 3; KB[k] = b; KR[o] = rx; KR[o + 1] = ry; KR[o + 2] = rz; KD[o] = nx; KD[o + 1] = ny; KD[o + 2] = nz; KL[k] = l; KV[k] = vn; KM[k] = mu; KE[k] = e;
}
/** Rotation of a bone matrix with uniform scale. */
const quatFrom = (out, k, m, o, s) => qframe(out, k, m[o] / s, m[o + 1] / s, m[o + 2] / s, m[o + 4] / s, m[o + 5] / s, m[o + 6] / s);

export class Ragdoll {
  constructor(c, o = {}) {
    this.c = c; this.t = 0; this.minTime = o.minTime ?? 1.2; this.H = c.scale; this.x = new Float64Array(N * 3); this.q = new Float64Array(N * 4); this.v = new Float64Array(N * 3); this.w = new Float64Array(N * 3); this.still = 0; this.sleep = 0; this.asleep = false; this.air = 0; this.hitT = -1; this.puffT = 0; this.mark = null; this.maxPen = 0; this.sliding = 0; this.keep = c.lastP ? new Pose().copy(c.lastP) : new Pose(); this.tq = AIM[BRACED][0].slice(); this.tone = 9; this.act = BRACED; this.peak = 0; this.peakT = 0; this.px = this.py = this.pz = 0;
    const w = c.slot.world, s = this.H, x = this.x, q = this.q; for (let b = 0; b < N; b++) { const m = BONE[b] * 16, r = REST[BONE[b]], k = COM[b]; quatFrom(q, b * 4, w, m, s); rot(q, b * 4, (k[0] - r[0]) * s, (k[1] - r[1]) * s, (k[2] - r[2]) * s); for (let i = 0; i < 3; i++) x[b * 3 + i] = w[m + 12 + i] + V[i]; }
    // speed of the whole body plus a rotation that throws the upper body over the feet, or sweeps the legs away
    const vx = o.vx || 0, vy = o.vy || 0, vz = o.vz || 0, sp = Math.hypot(vx, vz), sd = c.seed + ((G.time || 0) * 60 | 0), rnd = (i) => hash2(sd, i) - 0.5, f = o.force || 0, skis = c.worn.skis || c.worn.board; let dx = sp > 0.05 ? vx / sp : -Math.sin(c.yaw), dz = sp > 0.05 ? vz / sp : -Math.cos(c.yaw);
    let k = o.at === 'legs' ? -Math.min(6.5, 1.6 + 0.5 * f) : o.at === 'head' ? Math.min(6.5, 1.5 + 0.55 * f) : Math.min(6, 0.8 + 0.45 * f); if (skis && f < 6) k += Math.min(4.2, sp * 0.24); else if (f < 1) k += Math.min(3, sp * 0.3); k *= 1 + rnd(1) * 0.5; const wy = clamp(o.spin || 0, -9, 9) + rnd(2) * 1.6, wx = dz * k + dx * rnd(3) * 3, wz = -dx * k + dz * rnd(3) * 3;
    let cx = 0, cy = 0, cz = 0; for (let b = 0; b < N; b++) { const m = 1 / IM[b] / MASS; cx += x[b * 3] * m; cy += x[b * 3 + 1] * m; cz += x[b * 3 + 2] * m; }
    for (let b = 0; b < N; b++) { const i = b * 3, rx = x[i] - cx, ry = x[i + 1] - cy, rz = x[i + 2] - cz, j = b > 2 ? 1.1 : 0.2; this.v[i] = vx + wy * rz - wz * ry + rnd(10 + i) * j; this.v[i + 1] = vy + wz * rx - wx * rz + rnd(11 + i) * j; this.v[i + 2] = vz + wx * ry - wy * rx + rnd(12 + i) * j; this.w[i] = wx; this.w[i + 1] = wy; this.w[i + 2] = wz; }
    if (o.at === 'head' && f > 0) for (const b of [HD, CH]) { this.v[b * 3] += dx * f * (b === HD ? 0.45 : 0.12); this.v[b * 3 + 2] += dz * f * (b === HD ? 0.45 : 0.12); }
    this.tumbles = clamp(Math.floor((sp - 4 + f * 0.5) / 4.5 + hash2(sd, 4)), 0, 4); this.tumT = 0.35; this.shed(sp);
  }
  /** Skis, board and poles fly off and slide on their own. */
  shed(sp) {
    const c = this.c, g = c.worn, ph = G.physics; if (!ph?.addBody || !(g.skis || g.board || g.back) || c.lod > 2 || c.loose.length) return; for (const it of c.slot.items) {
      const ski = it.name === 'ski_L' || it.name === 'ski_R', board = it.name === 'snowboard', pole = it.name === 'pole_L' || it.name === 'pole_R'; if (it.free || !(ski || board || pole)) continue; const m = new Float32Array(it.m), s = this.H, q = new Float64Array(4); quatFrom(q, 0, m, 0, s); const oz = ski ? 0.09 * s : board ? 0 : 0, oy = pole ? -0.58 * s : 0.012 * s, r = (i) => hash2(c.seed + i, (G.time * 60) | 0, it.name.length) - 0.5; rot(q, 0, 0, oy, oz); const x = m[12] + V[0], y = m[13] + V[1], z = m[14] + V[2], k = 0.75 + r(1) * 0.4, side = it.name.endsWith('L') ? 1 : -1;
      // the body only stores numbers; this proxy turns them into the matrix the renderer draws
      const mesh = { position: { x, y, z, set(a, b, d) { this.x = a; this.y = b; this.z = d; } }, quaternion: { set(a, b, d, w) { const xx = a * a, yy = b * b, zz = d * d; m[0] = (1 - 2 * (yy + zz)) * s; m[1] = 2 * (a * b + w * d) * s; m[2] = 2 * (a * d - w * b) * s; m[4] = 2 * (a * b - w * d) * s; m[5] = (1 - 2 * (xx + zz)) * s; m[6] = 2 * (b * d + w * a) * s; m[8] = 2 * (a * d + w * b) * s; m[9] = 2 * (b * d - w * a) * s; m[10] = (1 - 2 * (xx + yy)) * s; const p = mesh.position; m[12] = p.x - (m[4] * oy + m[8] * oz) / s; m[13] = p.y - (m[5] * oy + m[9] * oz) / s; m[14] = p.z - (m[6] * oy + m[10] * oz) / s; } } };
      const v = this.v, a = PEL * 3, body = ph.addBody({ mesh, x, y, z, hx: (pole ? 0.012 : board ? 0.14 : 0.045) * s, hy: (pole ? 0.6 : 0.022) * s, hz: (pole ? 0.012 : board ? 0.77 : 0.84) * s, mass: pole ? 0.5 : 3.2, vx: v[a] * k + r(2) * 2.4 + Math.cos(c.yaw) * side * (0.5 + sp * 0.05), vy: Math.max(0, v[a + 1]) + 1 + sat(sp / 15) * 2.6 * (0.6 + r(3)), vz: v[a + 2] * k + r(4) * 2.4 - Math.sin(c.yaw) * side * (0.5 + sp * 0.05), wx: r(5) * (3 + sp * 0.5), wy: r(6) * (3 + sp * 0.4), wz: r(7) * (3 + sp * 0.4), bounce: 0.22, friction: pole ? 0.4 : 0.3, life: 45, quat: [q[0], q[1], q[2], q[3]] }); c.loose.push({ name: it.name, m, body, t: 0 });
    }
  }
  /** Another blow while lying or tumbling. */
  hit(o = {}) { const v = this.v, vx = o.vx || 0, vy = o.vy || 0, vz = o.vz || 0, l = Math.hypot(vx, vz) || 1, k = Math.min(4, l * 0.5); for (let b = 0; b < N; b++) { const i = b * 3, m = b === CH ? 1.15 : 0.85; v[i] += vx * m; v[i + 1] += vy * m; v[i + 2] += vz * m; this.w[i] += vz / l * k; this.w[i + 2] -= vx / l * k; } this.asleep = false; this.still = 0; if (l > 2) this.minTime = Math.max(this.minTime, this.t + (o.minTime ?? 0.6)); }
  get speed() { const v = this.v; return Math.hypot(v[0] + v[3], v[1] + v[4], v[2] + v[5]) / 2; }

  update(dt, lod) {
    const c = this.c; if (dt <= 0) return; dt = Math.min(dt, 0.05); this.t += dt; X = this.x; Q = this.q; U = this.v; W = this.w; H = this.H;
    if (!this.asleep) { const n = clamp(Math.ceil(dt * (lod > 1 ? 260 : 480) - 0.01), 2, 26), h = dt / n; this._muscles(dt); this._ground(dt, lod); this._statics(dt, lod); const e0 = kinetic() + height(); let hitV = 0, hx = 0, hy = 0, hz = 0, slide = 0, on = 0; this.maxPen = 0;
      for (let s = 0; s < n; s++) { this._step(h); for (let k = 0; k < nk; k++) { const v = -KV[k] * (KB[k] < 3 ? 1 : 0.55); if (v > hitV) { hitV = v; const i = KB[k] * 3, o = k * 3; hx = X[i] + KR[o]; hy = X[i + 1] + KR[o + 1]; hz = X[i + 2] + KR[o + 2]; } if (KB[k] < 3) on = 1; } }
      { const k = kinetic(), over = k + height() - e0 - MASS * 0.7; if (over > 0 && k > 1) { const s = Math.sqrt(Math.max(0.2, 1 - over / k)); for (let i = 0; i < N * 3; i++) { U[i] *= s; W[i] *= s; } } } // whatever goes wrong in the solver, energy never comes from nowhere
      const sp = this.speed; this.air = on ? 0 : this.air + dt; slide = on ? sp : 0; this.sliding = slide; if (on) this._snag(sp); if (lod < 4) this._effects(dt, lod, sp, hitV, hx, hy, hz, on); if (sp < (c.tier === 'hero' ? 2.6 : 1.3) && this.air < 0.3) this.still += dt; else this.still = 0; if (this.still > 0.6 && this.t > 1 && sp < 0.5) { this.sleep += dt; if (this.sleep > 0.8 && (c.dead || lod > 2)) this.asleep = true; } else this.sleep = 0; }
    this._out(dt, lod); const sp = this.asleep ? 0 : this.speed, may = !c.dead && this.t > this.minTime && this.air < 0.12; if (may && (this.still > 0.12 || (this.t > 6 && sp < 4.5) || this.asleep)) { c.rag = null; c.up = new GetUp(c, this); }
  }

  /** People do not fall like sacks: they brace, flail while flying and dig in while sliding, unless they are out cold. */
  _muscles(dt) {
    const t = this.t, sp = this.sliding, q = this.tq; rot(Q, CH * 4, 0, 0, 1); const up = V[1]; let a = this.act; if (this.c.dead) a = LIMP; else if (t < 0.32) a = BRACED; else if (this.air > 0.22) a = FLAIL; else if (this.air < 0.05) { if (sp < 0.9) a = LIMP; else if (up > 0.2) a = BACK; else if (up < -0.2) a = BELLY; else if (a === FLAIL) a = BRACED; } this.act = a;
    this.tone += ((a === LIMP ? (this.c.dead ? 1.6 : 2.6) : a === BRACED ? 9 : a === FLAIL ? 7.5 : 5.5) - this.tone) * Math.min(1, dt * 9); const S = AIM[a], w = SWING[a] * (0.85 + 0.3 * hash2(this.c.seed, 77)), k = 1 - Math.exp(-dt * (a === LIMP ? 4 : 11)), amp = a > 2 ? 0.2 + 0.3 * sat(sp / 6) : 0.5; for (let j = 0; j < NJ; j++) { const o = j * 4, m = 0.5 + amp * Math.sin(t * w + PHASE[j] + this.c.seed), A0 = S[0], A1 = S[1]; let x = A0[o] + (A1[o] - A0[o]) * m, y = A0[o + 1] + (A1[o + 1] - A0[o + 1]) * m, z = A0[o + 2] + (A1[o + 2] - A0[o + 2]) * m, v = A0[o + 3] + (A1[o + 3] - A0[o + 3]) * m; if (x * q[o] + y * q[o + 1] + z * q[o + 2] + v * q[o + 3] < 0) { x = -x; y = -y; z = -z; v = -v; } q[o] += (x - q[o]) * k; q[o + 1] += (y - q[o + 1]) * k; q[o + 2] += (z - q[o + 2]) * k; q[o + 3] += (v - q[o + 3]) * k; qnorm(q, o); }
  }
  /** A boot or a shoulder catches in the snow: part of the speed turns into a tumble. */
  _snag(sp) {
    if (this.t < this.tumT || sp < 5.5) return; const r = (i) => hash2(this.c.seed + i, (this.t * 60) | 0, 31); if (this.tumbles <= 0) { if (this.t > 4.5 || sp < 10) return; this.tumT = this.t + 0.8; if (r(1) > 0.4) return; } else this.tumbles--; this.tumT = this.t + 0.5 + r(2) * 0.6;
    const g = GN[0], nx = g.nx, ny = g.ny, nz = g.nz; let dx = U[0], dy = U[1], dz = U[2]; const n = dx * nx + dy * ny + dz * nz; dx -= n * nx; dy -= n * ny; dz -= n * nz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const ax = ny * dz - nz * dy, ay = nz * dx - nx * dz, az = nx * dy - ny * dx, want = Math.min(9, 2.8 + sp * 0.34) * (0.75 + 0.45 * r(3)), have = W[0] * ax + W[1] * ay + W[2] * az, tw = (r(4) - 0.5) * 6;
    const om = Math.max(0, want - Math.max(0, have)), wx = ax * om + dx * tw, wy = ay * om + dy * tw, wz = az * om + dz * tw, lift = Math.min(3.6, 1 + sp * 0.12) * (0.75 + 0.5 * r(5)), k = -0.15 - 0.05 * r(6); let cx = 0, cy = 0, cz = 0; for (let b = 0; b < N; b++) { const m = 1 / IM[b] / MASS; cx += X[b * 3] * m; cy += X[b * 3 + 1] * m; cz += X[b * 3 + 2] * m; } const e0 = kinetic();
    for (let b = 0; b < N; b++) { const i = b * 3, rx = X[i] - cx, ry = X[i + 1] - cy, rz = X[i + 2] - cz; U[i] += wy * rz - wz * ry + nx * lift + dx * l * k; U[i + 1] += wz * rx - wx * rz + ny * lift + dy * l * k; U[i + 2] += wx * ry - wy * rx + nz * lift + dz * l * k; W[i] += wx; W[i + 1] += wy; W[i + 2] += wz; }
    const e1 = kinetic(), s = e1 > e0 * 0.97 ? Math.sqrt(e0 * 0.97 / e1) : 1; if (s < 1) for (let i = 0; i < N * 3; i++) { U[i] *= s; W[i] *= s; } // it never gets faster out of nothing
  }
  /** Ground under every sphere, sampled where the sphere will be in the middle of this frame. */
  _ground(dt, lod) {
    const wd = G.world, c = this.c, tn = Math.min(1.1, Math.hypot(GN[0].nx || 0, GN[0].nz || 0) / Math.max(0.4, GN[0].ny || 1)), dig = c.dead ? smooth(2.5, 6, this.t) * tn * 0.6 : c.tier === 'hero' ? smooth(1.2, 3.4, this.t) * (tn + 0.3) : smooth(1.8, 5, this.t) * (tn + 0.25), cheap = lod > 1; for (let g = 0; g < 4; g++) { if (cheap && g > 1) { const a = GN[g], b = GN[0]; a.x = b.x; a.z = b.z; a.y = b.y; a.nx = b.nx; a.ny = b.ny; a.nz = b.nz; a.surface = b.surface; continue; } const b = g === 0 ? PEL : g === 1 ? CH : 7 + g, i = b * 3, o = GN[g], x = X[i] + U[i] * dt * 0.5, z = X[i + 2] + U[i + 2] * dt * 0.5; wd.groundAt(x, z, X[i + 1] + 0.15, 0.4, o); o.x = x; o.z = z; }
    for (let s = 0; s < NS; s++) { const b = SB[s], i = b * 3, j = s * 3, g = GN[SG[s]], k = s * 7; rot(Q, b * 4, SL[j] * H, SL[j + 1] * H, SL[j + 2] * H); const x = X[i] + V[0] + U[i] * dt * 0.5, z = X[i + 2] + V[2] + U[i + 2] * dt * 0.5, sf = g.surface | 0; let y; if (cheap) y = g.y - ((x - g.x) * g.nx + (z - g.z) * g.nz) / Math.max(0.3, g.ny); else y = wd.topAt ? wd.topAt(x, z, X[i + 1] + V[1] + 0.12, 0.35) : wd.heightAt(x, z); GP[k] = x; GP[k + 1] = y - SINK[sf]; GP[k + 2] = z; GP[k + 3] = g.nx; GP[k + 4] = g.ny; GP[k + 5] = g.nz; GP[k + 6] = (SURF_MU[sf] + dig) * SM[s]; }
  }
  _statics(dt, lod) { near.length = 0; if (lod > 2 || !G.physics?.near) return; const r = 1.15 * H + Math.hypot(U[0], U[2]) * dt; G.physics.near(X[0], X[2], r, addNear); if (lod < 2) G.physics.actorsNear?.(X[0], X[2], r + 1, addCar); }

  _step(h) {
    const g = 9.81 * h * GRAV.k, x0 = h3, q0 = h4; for (let b = 0; b < N; b++) { const i = b * 3, j = b * 4; let vx = U[i], vy = U[i + 1] - g, vz = U[i + 2]; const sp = Math.sqrt(vx * vx + vy * vy + vz * vz), dr = 1 - Math.min(0.5, sp * 0.0045 * h) - (sp > 42 ? 0.02 : 0); vx *= dr; vy *= dr; vz *= dr; U[i] = vx; U[i + 1] = vy; U[i + 2] = vz; x0[i] = X[i]; x0[i + 1] = X[i + 1]; x0[i + 2] = X[i + 2]; X[i] += vx * h; X[i + 1] += vy * h; X[i + 2] += vz * h; q0[j] = Q[j]; q0[j + 1] = Q[j + 1]; q0[j + 2] = Q[j + 2]; q0[j + 3] = Q[j + 3]; turn(b, W[i] * h, W[i + 1] * h, W[i + 2] * h); }
    const tone = this.tone * this.tone * h * h, tq = this.tq; for (let j = 0; j < NJ; j++) limit(j, tone, tq); for (let j = 0; j < NJ; j++) joint(j);
    nk = 0; for (let s = 0; s < NS; s++) { // the snow
      const b = SB[s], i = b * 3, j = s * 3, k = s * 7; rot(Q, b * 4, SL[j] * H, SL[j + 1] * H, SL[j + 2] * H); const nx = GP[k + 3], ny = GP[k + 4], nz = GP[k + 5], r = SR[s] * H, d = r - ((X[i] + V[0] - GP[k]) * nx + (X[i + 1] + V[1] - GP[k + 1]) * ny + (X[i + 2] + V[2] - GP[k + 2]) * nz); if (d <= 0) continue; if (d > this.maxPen) this.maxPen = d; touch(b, V[0] - nx * r, V[1] - ny * r, V[2] - nz * r, nx, ny, nz, d, h, GP[k + 6], 0.12);
    }
    for (let m = 0; m < near.length; m++) this._solid(near[m], h); for (let m = 0; m < PAIR.length; m++) pair(PAIR[m][0], PAIR[m][1]);
    // velocities from what really happened
    const inv = 1 / h; for (let b = 0; b < N; b++) { const i = b * 3, j = b * 4; U[i] = (X[i] - x0[i]) * inv; U[i + 1] = (X[i + 1] - x0[i + 1]) * inv; U[i + 2] = (X[i + 2] - x0[i + 2]) * inv; const ax = -q0[j], ay = -q0[j + 1], az = -q0[j + 2], aw = q0[j + 3], x = Q[j], y = Q[j + 1], z = Q[j + 2], w = Q[j + 3], s = (w * aw - x * ax - y * ay - z * az < 0 ? -2 : 2) * inv; W[i] = (w * ax + x * aw + y * az - z * ay) * s; W[i + 1] = (w * ay - x * az + y * aw + z * ax) * s; W[i + 2] = (w * az + x * ay - y * ax + z * aw) * s; }
    for (let k = 0; k < nk; k++) contact(k, inv);
    const damp = 1 - Math.exp(-(this.c.dead ? 5 : 6.5) * h); for (let j = 0; j < NJ; j++) { const a = JA[j], b = JB[j], i = a * 3, m = b * 3, s = damp / (II[a] + II[b]); for (let k = 0; k < 3; k++) { const d = W[m + k] - W[i + k]; W[i + k] += d * s * II[a]; W[m + k] -= d * s * II[b]; } }
    const sl = 1 - 0.35 * h; for (let b = 0; b < N; b++) { const i = b * 3, l = Math.sqrt(W[i] * W[i] + W[i + 1] * W[i + 1] + W[i + 2] * W[i + 2]), top = b < 3 ? 16 : 26, m = l > top ? top / l : sl; W[i] *= m; W[i + 1] *= m; W[i + 2] *= m; }
  }
  /** Capsules against one static box or upright cylinder. */
  _solid(c, h) {
    const lo = c.y - c.hy, hi = c.y + c.hy; for (let m = 0; m < NC; m++) {
      const b = CB[m], i = b * 3, j = m * 3, r = CR[m] * H; rot(Q, b * 4, C0[j] * H, C0[j + 1] * H, C0[j + 2] * H); const ax = V[0], ay = V[1], az = V[2]; rot(Q, b * 4, C1[j] * H, C1[j + 1] * H, C1[j + 2] * H); const bx = V[0] - ax, by = V[1] - ay, bz = V[2] - az, px = X[i], py = X[i + 1], pz = X[i + 2]; if (Math.min(py + ay, py + ay + by) - r > hi || Math.max(py + ay, py + ay + by) + r < lo) continue;
      if (c.type === 'cyl') { const qx = px + ax - c.x, qz = pz + az - c.z, l2 = bx * bx + bz * bz, s = l2 > 1e-8 ? clamp(-(qx * bx + qz * bz) / l2, 0, 1) : 0.5, ox = ax + bx * s, oy = ay + by * s, oz = az + bz * s, dx = px + ox - c.x, dz = pz + oz - c.z, l = Math.sqrt(dx * dx + dz * dz), d = r + c.r - l, y = py + oy; if (d <= 0 || y > hi + r || y < lo - r) continue; if (y > hi - 0.02) { touch(b, ox, oy - r, oz, 0, 1, 0, hi + r - y, h, 0.5, 0.1); continue; } const nx = l > 1e-5 ? dx / l : 1, nz = l > 1e-5 ? dz / l : 0; touch(b, ox - nx * r, oy, oz - nz * r, nx, 0, nz, d, h, 0.35, 0.25); }
      else for (let s = 0; s <= 1; s += 0.5) { const ox = ax + bx * s, oy = ay + by * s, oz = az + bz * s, dx = px + ox - c.x, dy = py + oy - c.y, dz = pz + oz - c.z, u = dx * c.c - dz * c.s, v = dx * c.s + dz * c.c, qu = clamp(u, -c.hx, c.hx), qy = clamp(dy, -c.hy, c.hy), qv = clamp(v, -c.hz, c.hz); let a = u - qu, e = dy - qy, f = v - qv, l = Math.sqrt(a * a + e * e + f * f), d; if (l > 1e-6) { d = r - l; if (d <= 0) continue; a /= l; e /= l; f /= l; } else { const pu = c.hx - Math.abs(u), pv = c.hz - Math.abs(v), pw = c.hy - Math.abs(dy); a = e = f = 0; if (pw < pu && pw < pv && dy > 0) { e = 1; d = pw + r; } else if (pu < pv) { a = Math.sign(u) || 1; d = pu + r; } else { f = Math.sign(v) || 1; d = pv + r; } } const nx = a * c.c + f * c.s, nz = -a * c.s + f * c.c; touch(b, ox - nx * r, oy - e * r, oz - nz * r, nx, e, nz, d, h, 0.45, 0.2); }
    }
  }
  _effects(dt, lod, sp, hv, hx, hy, hz, on) {
    const c = this.c, sf = GN[0].surface | 0, snow = sf < 2 || sf === 8, t = this.t; if (hv > 2.2 && hv > this.peak && t - this.hitT > 0.14) { if (!this.peak) this.peakT = t; this.peak = hv; this.px = hx; this.py = hy; this.pz = hz; } // the hardest contact within a few hundredths of a second is the impact
    if (this.peak && t - this.peakT > 0.06) {
      hv = this.peak; hx = this.px; hy = this.py; hz = this.pz; this.peak = 0; this.hitT = t; const k = sat((hv - 2) / 9); if (snow && lod < 3) G.fx?.burst('snowpuff', hx, hy + 0.05, hz, { size: 0.35 + k * 1.3, n: 5 + (k * 10 | 0), vx: U[0] * 0.4, vz: U[2] * 0.4 }); if (hv > 3) G.audio?.play(snow ? 'thud' : 'bodyfall', { x: hx, y: hy, z: hz, vol: 0.25 + 0.7 * k, rate: 1.05 - k * 0.2 + hash2(c.seed, t * 60 | 0) * 0.1 });
      if (hv > 4) { const p = Math.hypot(U[0], U[2]) || 1; c.onEvent?.('impact', hv, c); const amount = hv > 6.5 ? Math.min(70, 0.6 * (hv - 6.5) ** 2) : 0; if (c.onImpact) c.onImpact(hv, amount, hx, hy, hz); else if (amount > 0) { const o = { target: c.owner || c, by: null, amount, type: 'fall', force: 0, x: hx, y: hy, z: hz, dx: U[0] / p, dz: U[2] / p, tumble: true }; if (c.owner?.hurt) c.owner.hurt(o); else G.events?.emit('hit', o); } }
    }
    if (snow && on) { const s = c.slot; s.snow = Math.max(s.snow, Math.min(sf === 0 ? 0.8 : 0.55, s.snow + dt * (0.08 + sp * 0.035))); if (lod < 3) { const m = this.mark || (this.mark = { x: X[3], z: X[5], a: X[0], b: X[2] }), dx = X[0] - m.a, dz = X[2] - m.b, l = Math.hypot(dx, dz); if (l > 0.12) { const tr = G.terrain?.trails, k = sf === 0 ? 0.6 : 0.15, e = sf === 0 ? 0.4 : 0.2; if (l < 3 && tr) { tr.stamp(m.a, m.b, X[0], X[2], 0.17, k, e); tr.stamp(m.x, m.z, X[3], X[5], 0.2, k, e); } m.a = X[0]; m.b = X[2]; m.x = X[3]; m.z = X[5]; } }
      if (sp > 2.5 && G.fx?.spray) G.fx.spray({ x: X[0], y: X[1] - 0.08, z: X[2], vx: U[0] * 0.55, vy: 0.7 + sp * 0.09, vz: U[2] * 0.55, amount: Math.min(1.8, sp * (sf === 0 ? 0.14 : 0.075)) * dt * 60 * (lod > 1 ? 0.5 : 1), spread: 0.9 }); } else this.mark = null;
  }

  /** Bone matrices from the parts. The person's own position is the ground point under the hips. */
  _out(dt, lod) {
    const c = this.c, p = c.pos, q = P.q, x = this.x, r = this.q, s = this.H, hq = J.hips * 4; H = s; rot(r, 0, (REST[0][0] - COM[0][0]) * s, (REST[0][1] - COM[0][1]) * s, (REST[0][2] - COM[0][2]) * s); const hx = x[0] + V[0], hy = x[1] + V[1], hz = x[2] + V[2]; p.x = hx; p.z = hz; p.y = Math.max(hy - 0.45, Math.min(hy - 0.1, G.world.topAt ? G.world.topAt(hx, hz, hy + 0.1, 0.4) : G.world.heightAt(hx, hz))); if (this.asleep) c.vel.set(0, 0, 0); else c.vel.set(this.v[0], this.v[1], this.v[2]); c.wx = p.x; c.wy = p.y; c.wz = p.z; if (lod >= 4 || !c.visible || (this.asleep && c.posed && this.done)) return; this.done = this.asleep;
    for (let i = 0; i < 4; i++) q[hq + i] = r[i]; qlerp(Q2, 0, r, 0, r, CH * 4, 0.5); qcmul(q, J.spine * 4, r, 0, Q2, 0); qcmul(q, J.chest * 4, Q2, 0, r, CH * 4); qlerp(Q2, 0, r, CH * 4, r, HD * 4, 0.45); qcmul(q, J.neck * 4, r, CH * 4, Q2, 0); qcmul(q, J.head * 4, Q2, 0, r, HD * 4);
    const w = sat(this.t / 0.35), K = this.keep.q, id = (b, tx, ty, tz) => { const o = b * 4; Q1[0] = tx; Q1[1] = ty; Q1[2] = tz; Q1[3] = Math.sqrt(Math.max(0, 1 - tx * tx - ty * ty - tz * tz)); qlerp(q, o, K, o, Q1, 0, w); }; id(J.jaw, 0.05, 0, 0);
    for (let k = 0; k < 2; k++) { const g = SGN[k], a = J.arm[k] * 4, f = J.fore[k] * 4, th = J.thigh[k] * 4, sh = J.shin[k] * 4, ft = J.foot[k] * 4; rot(r, (3 + k) * 4, ARM_X * g, ARM_Y, ARM_Z); irot(r, CH * 4, V[0], V[1], V[2]); collar(Q1, 0, g, V[0], V[1], V[2], 0.9); qlerp(q, J.clav[k] * 4, K, J.clav[k] * 4, Q1, 0, w); qmul(Q2, 0, r, CH * 4, q, J.clav[k] * 4); qcmul(q, a, Q2, 0, r, (3 + k) * 4); qcmul(q, f, r, (3 + k) * 4, r, (5 + k) * 4); id(J.hand[k], 0, 0, -g * 0.1); fingers(P, k, 0.45); id(J.fing[k], q[J.fing[k] * 4], q[J.fing[k] * 4 + 1], q[J.fing[k] * 4 + 2]); qcmul(q, th, r, 0, r, (7 + k) * 4); qcmul(q, sh, r, (7 + k) * 4, r, (9 + k) * 4); qcmul(q, ft, r, (9 + k) * 4, r, (11 + k) * 4); id(J.toe[k], 0, 0, 0); }
    P.h[0] = (hx - p.x) / s; P.h[1] = (hy - p.y) / s; P.h[2] = (hz - p.z) / s; fk(P); emit(c.slot.world, IDQ, p.x, p.y, p.z, s); c.slot.dirty = true; c.posed = true;
  }
  /** Numbers for the lab: kinetic + potential energy per kg, worst joint gap (m), worst limit error is covered by the audit. */
  stats() { let e = 0, gap = 0; X = this.x; Q = this.q; H = this.H; for (let b = 0; b < N; b++) { const i = b * 3, v = this.v, w = this.w; e += 0.5 / IM[b] * (v[i] ** 2 + v[i + 1] ** 2 + v[i + 2] ** 2) + 0.5 / II[b] * (w[i] ** 2 + w[i + 1] ** 2 + w[i + 2] ** 2) + 9.81 / IM[b] * this.x[i + 1]; } for (let j = 0; j < NJ; j++) { const a = JA[j], b = JB[j], i = j * 3; rot(Q, a * 4, LA[i] * H, LA[i + 1] * H, LA[i + 2] * H); const x = V[0], y = V[1], z = V[2]; rot(Q, b * 4, LB[i] * H, LB[i + 1] * H, LB[i + 2] * H); gap = Math.max(gap, Math.hypot(X[a * 3] + x - X[b * 3] - V[0], X[a * 3 + 1] + y - X[b * 3 + 1] - V[1], X[a * 3 + 2] + z - X[b * 3 + 2] - V[2])); } return { e: e / MASS, gap, pen: this.maxPen, speed: this.speed }; }
}
/** Direction of the left upper arm in the rest pose. */
const [ARM_X, ARM_Y, ARM_Z] = (() => { const a = REST[J.arm[0]], b = REST[J.fore[0]], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return d.map((v) => v / l); })();
const height = () => { let e = 0; for (let b = 0; b < N; b++) e += X[b * 3 + 1] / IM[b]; return e * 19.62; };
const kinetic = () => { let e = 0; for (let b = 0; b < N; b++) { const i = b * 3; e += (U[i] * U[i] + U[i + 1] * U[i + 1] + U[i + 2] * U[i + 2]) / IM[b] + (W[i] * W[i] + W[i + 1] * W[i + 1] + W[i + 2] * W[i + 2]) / II[b]; } return e; };
const addNear = (c) => { if (near.length < 10) near.push(c); }, CAR = [0, 1, 2].map(() => ({ type: 'box' }));
const addCar = (a) => { if (!a.box || near.length > 9) return; const o = CAR[near.length % 3]; o.x = a.x; o.y = a.y + a.h / 2; o.z = a.z; o.hy = a.h / 2; o.hx = a.hx; o.hz = a.hz; o.c = Math.cos(a.rot); o.s = Math.sin(a.rot); near.push(o); };
/** Friction and bounce of one contact, on velocities. */
function contact(k, inv) {
  const b = KB[k], i = b * 3, o = k * 3, rx = KR[o], ry = KR[o + 1], rz = KR[o + 2], nx = KD[o], ny = KD[o + 1], nz = KD[o + 2], im = IM[b], ii = II[b]; let vx = U[i] + W[i + 1] * rz - W[i + 2] * ry, vy = U[i + 1] + W[i + 2] * rx - W[i] * rz, vz = U[i + 2] + W[i] * ry - W[i + 1] * rx; const vn = vx * nx + vy * ny + vz * nz, want = KV[k] < -1.4 ? -KV[k] * KE[k] : 0; let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz); let px = 0, py = 0, pz = 0;
  { const ux = ry * nz - rz * ny, uy = rz * nx - rx * nz, uz = rx * ny - ry * nx, j = (want - vn) / (im + (ux * ux + uy * uy + uz * uz) * ii); px = nx * j; py = ny * j; pz = nz * j; }
  if (tl > 1e-5) { tx /= tl; ty /= tl; tz /= tl; const ux = ry * tz - rz * ty, uy = rz * tx - rx * tz, uz = rx * ty - ry * tx, wt = im + (ux * ux + uy * uy + uz * uz) * ii, j = Math.min(KM[k] * KL[k] * inv, tl / wt); px -= tx * j; py -= ty * j; pz -= tz * j; }
  U[i] += px * im; U[i + 1] += py * im; U[i + 2] += pz * im; W[i] += (ry * pz - rz * py) * ii; W[i + 1] += (rz * px - rx * pz) * ii; W[i + 2] += (rx * py - ry * px) * ii;
}
/** Two spheres of different parts keep apart. */
function pair(s, t) {
  const a = SB[s], b = SB[t], i = a * 3, j = b * 3; rot(Q, a * 4, SL[s * 3] * H, SL[s * 3 + 1] * H, SL[s * 3 + 2] * H); const ax = V[0], ay = V[1], az = V[2]; rot(Q, b * 4, SL[t * 3] * H, SL[t * 3 + 1] * H, SL[t * 3 + 2] * H); const bx = V[0], by = V[1], bz = V[2]; let x = X[i] + ax - X[j] - bx, y = X[i + 1] + ay - X[j + 1] - by, z = X[i + 2] + az - X[j + 2] - bz; const l2 = x * x + y * y + z * z, r = (SR[s] + SR[t]) * H * 0.96; if (l2 >= r * r || l2 < 1e-8) return; const l = Math.sqrt(l2), d = Math.min(r - l, 0.004); x /= l; y /= l; z /= l;
  const ux = ay * z - az * y, uy = az * x - ax * z, uz = ax * y - ay * x, vx = by * z - bz * y, vy = bz * x - bx * z, vz = bx * y - by * x, k = d / (IM[a] + IM[b] + (ux * ux + uy * uy + uz * uz) * II[a] + (vx * vx + vy * vy + vz * vz) * II[b]); PR[0] = ax; PR[1] = ay; PR[2] = az; PR[3] = x * k; PR[4] = y * k; PR[5] = z * k; push(a); PR[0] = bx; PR[1] = by; PR[2] = bz; PR[3] = -x * k; PR[4] = -y * k; PR[5] = -z * k; push(b);
}

/** Swing a whole limb about its root until its middle and end joint are above the ground (plane through the origin, normal n, body space). */
function raise(p, a, b, c, rb, rc, nx, ny, nz) {
  const i = a * 3; let ang = 0, ax = 0, ay = 0, az = 0; for (let k = 0; k < 2; k++) { const j = (k ? c : b) * 3, h = WP[j] * nx + WP[j + 1] * ny + WP[j + 2] * nz, need = (k ? rc : rb) - h; if (need <= 0) continue; const dx = WP[j] - WP[i], dy = WP[j + 1] - WP[i + 1], dz = WP[j + 2] - WP[i + 2]; let x = dy * nz - dz * ny, y = dz * nx - dx * nz, z = dx * ny - dy * nx; const l = Math.hypot(x, y, z); if (l < 0.03) continue; const e = Math.min(0.9, need / Math.max(l, 0.12)); if (e > ang) { ang = e; ax = x / l; ay = y / l; az = z / l; } }
  if (!ang) return false; const o = a * 4, pa = PAR[a] * 4, sn = Math.sin(ang / 2); Q1[0] = ax * sn; Q1[1] = ay * sn; Q1[2] = az * sn; Q1[3] = Math.cos(ang / 2); qmul(Q2, 0, Q1, 0, WQ, o); qcmul(p.q, o, WQ, pa, Q2, 0); return true;
}

// ---- standing up again ---------------------------------------------------------------------------------------------------------
const top = (x, z, y) => (G.world.topAt ? G.world.topAt(x, z, y, 0.4) : G.world.heightAt(x, z)), C = new Pose(), F4 = new Float32Array(4), T4 = new Float64Array(8);
/** Plays getup_back or getup_front from exactly the way the person lies. chars.js calls update() before and finish() after the legs are solved. */
export class GetUp {
  constructor(c, rag) {
    const x = rag.x, q = rag.q; rot(q, CH * 4, 0, 0, 1); const face = V[1], hx = x[HD * 3] - x[0], hz = x[HD * 3 + 2] - x[2], front = this.front = face < 0; this.clip = CLIPS[front ? 'getup_front' : 'getup_back']; this.t = 0; this.speed = c.tier === 'hero' ? 1.45 : 1.05; this.mirror = hash2(c.seed, rag.t * 100 | 0) > 0.5; this.w = 0; this.left = 0; this.face = F4;
    this.local = new Pose().copy(P); this.hq = Float64Array.from(q.subarray(0, 4)); this.hp = new Float64Array([c.pos.x + P.h[0] * c.scale, c.pos.y + P.h[1] * c.scale, c.pos.z + P.h[2] * c.scale]);
    c.yaw = Math.atan2(front ? hx : -hx, front ? hz : -hz); const s = Math.sin(c.yaw), k = Math.cos(c.yaw), off = (front ? -0.42 : -0.3) * c.scale; this.x = this.hp[0] - s * off; this.z = this.hp[2] - k * off; this.y = top(this.x, this.z, this.hp[1] + 0.3); this.vx = rag.v[0]; this.vz = rag.v[2]; if (rag.asleep) this.vx = this.vz = 0; c.walk.first = true; c.walk.w = 0; c.lpx = undefined; c.lag.fill(0);
    this.turn = 0; if (c.mode === 'ski' || c.mode === 'board') { const n = G.world.normalAt ? G.world.normalAt(this.x, this.z, {}) : { nx: 0, nz: 0 }; if (Math.hypot(n.nx, n.nz) > 0.05) { const down = Math.atan2(n.nx, n.nz), side = wrapAngle(c.yaw - down) >= 0 ? 1 : -1; this.turn = wrapAngle(down + side * 1.05 - c.yaw); } } // ends facing across the slope
  }
  update(c, p, dt) {
    const v = Math.hypot(this.vx, this.vz); if (v > 0.02) { const e = Math.max(0, 1 - (3.4 * dt) / v - 2.2 * dt), dx = this.vx * dt, dz = this.vz * dt, oy = this.y; this.x += dx; this.z += dz; this.vx *= e; this.vz *= e; this.y = top(this.x, this.z, this.y + 0.3); this.hp[0] += dx; this.hp[2] += dz; this.hp[1] += this.y - oy; if (v > 1 && c.lod < 2) G.fx?.spray?.({ x: this.hp[0], y: this.hp[1] - 0.1, z: this.hp[2], vx: this.vx * 0.5, vy: 0.5, vz: this.vz * 0.5, amount: v * 0.12 * dt * 60, spread: 0.7 }); }
    const k = this.clip, d = k.dur, t0 = this.t; this.t += dt * this.speed * (this.t < 0.02 ? 0.5 : 1); const tl = k.sample(this.t, C, F4); if (this.mirror) mirror(C); p.copy(C); this._slope(c, p, tl); this.w = smooth(0, 0.5, this.t / this.speed + 0.0001); if (this.turn) { const a = smooth(0.35, 0.95, t0 / d), b = smooth(0.35, 0.95, this.t / d); c.yaw += this.turn * (b - a); } for (const e of k.ev) if (e[0] >= t0 && e[0] < this.t) c.onEvent?.(e[1], k.name, c);
    if (this.t >= d * (c.tier === 'hero' ? 0.9 : 0.97)) this.left = 1; return tl;
  }
  /** The clip is made for a flat floor. The root follows the slope by tl; feet and hips take the rest. */
  _slope(c, p, tl) {
    const g = c.walk.gn, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), l = Math.hypot(g.nx, g.nz); if (l < 0.01) return; const th = Math.asin(Math.min(0.9, l)) * (1 - tl), hx = (g.nx * cy - g.nz * sy) / l, hz = (g.nx * sy + g.nz * cy) / l, t = Math.tan(th), at = (x, z) => -t * (hx * x + hz * z), a = th / 2, s = Math.sin(a); Q1[0] = hz * s; Q1[1] = 0; Q1[2] = -hx * s; Q1[3] = Math.cos(a);
    for (let i = 0; i < 2; i++) { const o = i * FN, f = p.f; f[o + 1] += at(f[o], f[o + 2]); qmul(f, o + 3, Q1, 0, f, o + 3); } p.h[1] += at(p.h[0], p.h[2]) * 0.9;
  }
  /** Bone rotations fade from the way the body lay to the clip, so nothing jumps. */
  finish(c, p, rq, rx, ry, rz) {
    const w = this.w; if (w < 1) { const S = this.local, s = c.scale; qcmul(T4, 0, rq, 0, this.hq, 0); for (let i = 1; i < NB; i++) qlerp(p.q, i * 4, S.q, i * 4, p.q, i * 4, w); qlerp(p.q, 0, T4, 0, p.q, 0, w); irot(rq, 0, (this.hp[0] - rx) / s, (this.hp[1] - ry) / s, (this.hp[2] - rz) / s); for (let i = 0; i < 3; i++) p.h[i] = V[i] + (p.h[i] - V[i]) * w; fk(p); }
    { const g = c.walk.gn; irot(rq, 0, g.nx, g.ny, g.nz); const nx = V[0], ny = V[1], nz = V[2]; let low = false; for (let s = 0; s < 2; s++) { low = raise(p, J.arm[s], J.fore[s], J.hand[s], 0.05, 0.035, nx, ny, nz) || low; low = raise(p, J.thigh[s], J.shin[s], J.foot[s], 0.06, 0.05, nx, ny, nz) || low; } if (low) fk(p); }
    const s = c.scale, h = p.h; rot(rq, 0, h[0], h[1], h[2]); const x = rx + V[0] * s, z = rz + V[2] * s, o = c.pos; c.vel.set(this.vx, 0, this.vz); o.x = x; o.z = z; o.y = top(x, z, ry + 0.3); // the public position stays under the hips
    if (this.left) c._upright(); // hand over to walking or skiing
  }
}
