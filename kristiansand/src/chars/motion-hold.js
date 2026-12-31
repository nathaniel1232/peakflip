// Things in the hands while the body walks or sits, and aiming. Runs after the body pose and before clips.
//   CARRY[item] = { p: [out, up, forward] of the wrist from the shoulder in chest space, t: thumb side ('up' = away from the ground,
//   or [out, up, forward]), k: knuckles [out, up, forward], c: finger curl, w: how much of the arm swing it takes away }
//   Items without an entry just hang in a closed fist and swing along.
import { J, SGN, V, WQ, WP, PALM, fkUpper, arm, elbowPole, wristTo, fingers, rot, irot, qeuler, qmul, qlerp } from './pose.js';
import { headBody } from './motion-bake.js';
import { clamp, damp, wrapAngle, noise2 } from '../core/math.js';

const cup = { p: [0.05, -0.27, 0.27], t: 'up', k: [-0.45, -0.05, 0.9], c: 0.72, w: 0.86 }, tall = { p: [0.07, -0.26, 0.25], t: 'up', k: [-0.4, 0, 0.9], c: 0.8, w: 0.85 };
export const CARRY = {
  beer: cup, mug: cup, champagne: { ...cup, p: [0.07, -0.36, 0.2], w: 0.7 }, cocktail: { ...cup, c: 0.55 }, shot_glass: { ...cup, c: 0.6 }, tray: { p: [0.1, -0.1, 0.2], t: [0.9, 0.05, -0.35], k: [0.35, 0.12, 0.93], c: 0.1, w: 0.97 },
  phone: { p: [0.04, -0.31, 0.24], t: [-0.55, 0.75, -0.1], k: [-0.3, 0.1, 0.95], c: 0.45, w: 0.6 }, walkie: { p: [0.05, -0.28, 0.24], t: 'up', k: [-0.4, 0, 0.9], c: 0.8, w: 0.7 }, microphone: { p: [-0.03, -0.12, 0.24], t: [-0.25, 0.85, -0.45], k: [-0.6, 0.2, 0.7], c: 0.8, w: 0.92 },
  snowball: { p: [0.09, -0.36, 0.2], t: [-0.6, 0.5, 0.3], k: [0, -0.3, 0.95], c: 0.5, w: 0.6 }, torch: { p: [0.1, -0.2, 0.31], t: 'up', k: [-0.1, 0.05, 1], c: 0.85, w: 0.9 }, flag: { p: [0.04, -0.27, 0.26], t: 'up', k: [-0.35, 0, 0.95], c: 0.9, w: 0.93 },
  pistol: { p: [0.07, -0.42, 0.2], t: [-0.25, 0.5, 0.8], k: [-0.15, -0.85, 0.5], c: 0.8, w: 0.6 }, flare_gun: { p: [0.07, -0.42, 0.2], t: [-0.25, 0.5, 0.8], k: [-0.15, -0.85, 0.5], c: 0.8, w: 0.6 },
  shotgun: { p: [0.03, -0.37, 0.12], t: [-0.1, 0.85, 0.35], k: [-0.62, -0.42, 0.68], c: 0.8, w: 0.95, two: 0.36 }, fire_extinguisher: { p: [0.06, -0.33, 0.22], t: 'up', k: [-0.25, 0, 0.95], c: 0.9, w: 0.9 },
  club_ski: { p: [0.0, -0.18, 0.2], t: [0.12, 0.72, -0.68], k: [-0.3, 0.6, 0.6], c: 0.95, w: 0.94 }, binoculars: { p: [-0.05, -0.3, 0.2], t: [-1, 0.1, 0.1], k: [-0.2, 0.2, 0.9], c: 0.7, w: 0.85 },
  bag: { p: [0.09, -0.52, 0.02], t: [0, 0.05, 1], k: [0.05, -1, 0], c: 0.95, w: 0.75 }, charge: { p: [0.14, -0.51, 0.02], t: [0, 0.05, 1], k: [0.05, -1, 0], c: 0.95, w: 0.75 }, suitcase: { p: [0.1, -0.52, 0.02], t: [0, 0.05, 1], k: [0.05, -1, 0], c: 0.95, w: 0.8 }, cash: { ...cup, p: [0.03, -0.27, 0.25], t: [-0.6, 0.6, 0.2], c: 0.6, w: 0.7 },
  // summer
  icecream: { p: [0.04, -0.24, 0.27], t: 'up', k: [-0.45, -0.05, 0.9], c: 0.8, w: 0.9 }, hotdog: { p: [0.03, -0.24, 0.26], t: [-0.75, 0.35, 0.3], k: [-0.35, 0.1, 0.9], c: 0.62, w: 0.88 }, papercup: { ...cup, c: 0.7 }, camera: { p: [0.0, -0.3, 0.24], t: [-0.8, 0.5, 0.1], k: [-0.45, 0.1, 0.85], c: 0.6, w: 0.85 },
  brolly: { p: [0.04, -0.21, 0.24], t: 'up', k: [-0.35, 0, 0.95], c: 0.92, w: 0.96 }, book: { p: [0.06, -0.42, 0.16], t: [-0.1, 0.5, 0.85], k: [-0.15, -0.8, 0.45], c: 0.6, w: 0.65 }, folder: { p: [-0.02, -0.26, 0.24], t: [-0.6, 0.7, 0.1], k: [-0.7, 0.05, 0.6], c: 0.5, w: 0.9 },
  fishrod: { p: [0.05, -0.34, 0.24], t: [0.02, 0.72, 0.68], k: [-0.2, -0.45, 0.85], c: 0.92, w: 0.9 }, shopping: { p: [0.1, -0.52, 0.02], t: [0, 0.05, 1], k: [0.05, -1, 0], c: 0.95, w: 0.72 }, leash: { p: [0.07, -0.42, 0.16], t: [-0.1, 0.5, 0.85], k: [-0.1, -0.75, 0.6], c: 0.9, w: 0.8 },
};
const ARMS = [0, 1].map((s) => [J.clav[s], J.arm[s], J.fore[s], J.hand[s], J.fing[s], J.thumb[s]]), OLD = [new Float32Array(24), new Float32Array(24)], Q = new Float64Array(8), HEAD = new Float32Array(8), U = new Float64Array(3), D = new Float64Array(3);
const save = (p, s) => { const L = ARMS[s], o = OLD[s]; for (let i = 0; i < 6; i++) { const b = L[i] * 4; for (let k = 0; k < 4; k++) o[i * 4 + k] = p.q[b + k]; } };
const mix = (p, s, w) => { if (w >= 1) return; const L = ARMS[s], o = OLD[s]; for (let i = 0; i < 6; i++) qlerp(p.q, L[i] * 4, o, i * 4, p.q, L[i] * 4, w); };
/** Wrist to a body space point with a natural elbow. */
function reach(p, s, x, y, z, swivel = 0, shrug = 0) {
  const g = SGN[s], c = J.chest; irot(WQ, c * 4, x - WP[c * 3], y - WP[c * 3 + 1], z - WP[c * 3 + 2]); const a = V[0] - 0.175 * g, b = V[1] - 0.185, d = V[2], l = Math.sqrt(a * a + b * b + d * d) || 1; elbowPole(s, a / l, b / l, d / l, swivel); rot(WQ, c * 4, V[0], V[1], V[2]); arm(p, s, x, y, z, V[0], V[1], V[2], shrug);
}
/** The wrist that brings the palm to a point, for hand directions T and K. Result in V. */
const wristFor = (s, x, y, z, tx, ty, tz, kx, ky, kz) => { const m = PALM[s]; void m; const nx = ty * kz - tz * ky, ny = tz * kx - tx * kz, nz = tx * ky - ty * kx, side = s ? 1 : -1; V[0] = x - kx * 0.078 - nx * 0.026 * side; V[1] = y - ky * 0.078 - ny * 0.026 * side; V[2] = z - kz * 0.078 - nz * 0.026 * side; return V; };
/** Palm centre of a solved hand. Result in V. */
const palmAt = (s) => { const m = PALM[s], h = J.hand[s]; rot(WQ, h * 4, m[12], m[13], m[14]); V[0] += WP[h * 3]; V[1] += WP[h * 3 + 1]; V[2] += WP[h * 3 + 2]; return V; };

const FIST = { c: 0.92 };
/** upq: rotation of the whole body, to know where up is. */
export function carry(c, p, dt, upq) {
  const W = c.holdW; let any = false; for (let s = 0; s < 2; s++) { const it = s ? c.itemR : c.itemL, n = it || null; if (n) c.heldAs[s] = n; W[s] = dt > 0.09 ? (n ? 1 : 0) : damp(W[s], n ? 1 : 0, 11, dt); if (W[s] < 0.01) { W[s] = 0; c.heldAs[s] = null; } else any = true; } if (!any) return;
  fkUpper(p); irot(upq, 0, 0, 1, 0); U[0] = V[0]; U[1] = V[1]; U[2] = V[2];
  for (let s = 0; s < 2; s++) { // right hand last: a long gun in it takes the left hand along
    const n = c.heldAs[s]; if (!n) continue; const r = CARRY[n], w = W[s], g = SGN[s]; if (!r) { save(p, s); fingers(p, s, FIST.c); mix(p, s, w); continue; }
    save(p, s); const h = J.hand[s] * 3, m = J.chest, cx = WP[h], cy = WP[h + 1], cz = WP[h + 2]; rot(WQ, m * 4, g * (0.175 + r.p[0]), 0.185 + r.p[1], r.p[2]); const k = r.w, x = cx + (V[0] + WP[m * 3] - cx) * k, y = cy + (V[1] + WP[m * 3 + 1] - cy) * k + noise2(c.breathT * 0.8 + s * 9, 2, c.seed) * 0.008, z = cz + (V[2] + WP[m * 3 + 2] - cz) * k;
    reach(p, s, x, y, z, 0.05); if (r.t === 'up') wristTo(p, s, U[0], U[1], U[2], r.k[0] * g, r.k[1], r.k[2], 1.0); else { rot(WQ, m * 4, r.t[0] * g, r.t[1], r.t[2]); const a = V[0], b = V[1], d = V[2]; rot(WQ, m * 4, r.k[0] * g, r.k[1], r.k[2]); wristTo(p, s, a, b, d, V[0], V[1], V[2], 1.1); } fingers(p, s, r.c); mix(p, s, w);
    if (r.two && s === 1 && !c.itemL) { fkUpper(p); handAxes(); support(p, r.two, w); }
  }
}
/** Left hand under the fore-end of a long gun: G9 = its axis and its up direction in body space (from the right hand unless aimed). */
const G9 = new Float64Array(6);
function handAxes() { const h = J.hand[1] * 4, m = PALM[1]; rot(WQ, h, m[8], m[9], m[10]); G9[0] = V[0]; G9[1] = V[1]; G9[2] = V[2]; rot(WQ, h, m[4], m[5], m[6]); G9[3] = V[0]; G9[4] = V[1]; G9[5] = V[2]; }
function support(p, far, w) {
  save(p, 0); palmAt(1); const px = V[0], py = V[1], pz = V[2], kx = G9[0], ky = G9[1], kz = G9[2], ux = G9[3], uy = G9[4], uz = G9[5], rx = ky * uz - kz * uy, ry = kz * ux - kx * uz, rz = kx * uy - ky * ux; // k x u points to the right hand side of the gun
  const x = px + kx * far - ux * 0.03, y = py + ky * far - uy * 0.03, z = pz + kz * far - uz * 0.03, K0 = rx * 0.9 - ux * 0.35, K1 = ry * 0.9 - uy * 0.35, K2 = rz * 0.9 - uz * 0.35; wristFor(0, x, y, z, kx, ky, kz, K0, K1, K2); reach(p, 0, V[0], V[1], V[2], 0.1); wristTo(p, 0, kx, ky, kz, K0, K1, K2, 1.2); fingers(p, 0, 0.62); mix(p, 0, w);
}

/** How each item is pointed. Others: only the head and trunk follow the aim. */
const SHAPE = { camera: 'bino', pistol: 'hand', flare_gun: 'hand', shotgun: 'long', snowball: 'thrown', champagne: 'thrown', beer: 'thrown', mug: 'thrown', binoculars: 'bino', fire_extinguisher: 'low' };
/** Remember where the thing in the hand points, in body space: c.gun = axis, up, weight; c.gunP = place (binoculars). */
function axes(c, kx, ky, kz, tx, ty, tz, w) { const g = c.gun; g[0] = kx; g[1] = ky; g[2] = kz; g[3] = tx; g[4] = ty; g[5] = tz; g[6] = w; c.gunP[3] = 0; }
/** c.aim = { on, pitch (+ down), yaw (world), weapon }. Turns the trunk and brings the weapon to the eye. */
export function aimPose(c, p, dt, rq) {
  const A = c.aim, w0 = c.aimW = damp(c.aimW, A.on ? 1 : 0, A.on ? 15 : 9, dt); c.recoil *= Math.exp(-dt * 13); if (A.on) c.aimItem = A.weapon || null; if (w0 < 0.01) return; const w = w0 * w0 * (3 - 2 * w0), item = c.aimItem, none = !item || !SHAPE[item], long = SHAPE[item] === 'long', thrown = SHAPE[item] === 'thrown', bino = SHAPE[item] === 'bino', low = SHAPE[item] === 'low', one = none || !long && !thrown && !bino && !low && (item === 'flare_gun' || c.mode === 'ride' || c.mode === 'sit' || !!c.itemL || c.gear.poles === true), R = c.recoil;
  const cp = Math.cos(A.pitch); irot(rq, 0, Math.sin(A.yaw) * cp, -Math.sin(A.pitch), Math.cos(A.yaw) * cp); const yaw = clamp(Math.atan2(V[0], V[2]), -2.3, 2.3), pit = clamp(Math.asin(clamp(-V[1], -1, 1)), -1.1, 1.0); void wrapAngle;
  const stance = none ? 0 : long ? -0.62 : thrown ? -0.75 : low ? -0.35 : one ? 0.42 : -0.12, ty = clamp(yaw * 0.62, -1.15, 1.15) + stance * (1 - Math.min(1, Math.abs(yaw) / 2.2) * 0.5), tp = pit * 0.36 + (long ? 0.1 : 0.03) - R * (long ? 0.16 : 0.05);
  qeuler(Q, 0, tp * w * 0.45, ty * w * 0.45, 0); qmul(p.q, J.spine * 4, Q, 0, p.q, J.spine * 4); qeuler(Q, 0, tp * w * 0.55, ty * w * 0.55, 0); qmul(p.q, J.chest * 4, Q, 0, p.q, J.chest * 4); const n = J.neck * 4; for (let i = 0; i < 8; i++) HEAD[i] = p.q[n + i]; fkUpper(p); headBody(p, pit + (long ? 0.12 : 0.04), yaw, long ? -0.2 : -0.04); qlerp(p.q, n, HEAD, 0, p.q, n, w); qlerp(p.q, n + 4, HEAD, 4, p.q, n + 4, w); fkUpper(p);
  // sight frame: d forward, u up, r right
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ci = Math.cos(pit), si = Math.sin(pit), dx = sy * ci, dy = -si, dz = cy * ci, ux = sy * si, uy = ci, uz = cy * si, rx = -cy, rz = sy; D[0] = dx; D[1] = dy; D[2] = dz; const h = J.head * 3, sR = J.arm[1] * 3; if (none) return; rot(WQ, J.head * 4, 0, 0.085, 0.075); const ex = WP[h] + V[0], ey = WP[h + 1] + V[1], ez = WP[h + 2] + V[2]; save(p, 0); save(p, 1);
  if (thrown) { // cocked arm, the other one points at the target
    rot(WQ, J.chest * 4, -0.175 - 0.2, 0.185 + 0.1, -0.2); reach(p, 1, V[0] + WP[J.chest * 3], V[1] + WP[J.chest * 3 + 1], V[2] + WP[J.chest * 3 + 2], 0.5); wristTo(p, 1, -dx * 0.3 - rx * 0.5, 0.75, -dz * 0.3 - rz * 0.5, -dx, 0.55, -dz, 0.9); fingers(p, 1, 0.5); const q = J.arm[0] * 3; reach(p, 0, WP[q] + dx * 0.47, WP[q + 1] + dy * 0.47 + 0.02, WP[q + 2] + dz * 0.47, 0.1); wristTo(p, 0, -rx * 0.4, 0.9, -rz * 0.4, dx, dy + 0.1, dz, 0.8); fingers(p, 0, 0.2); }
  else if (low) { // the bottle hangs at the hip, the other hand points the hose
    const q = J.arm[0] * 3, fx = Math.sin(yaw * 0.6 - 0.2), fz = Math.cos(yaw * 0.6 - 0.2); wristFor(1, WP[sR] + fx * 0.2 + fz * -0.05, WP[sR + 1] - 0.42, WP[sR + 2] + fz * 0.2 + fx * 0.05, 0, 1, 0, fx, 0, fz); reach(p, 1, V[0], V[1], V[2], 0.35); wristTo(p, 1, 0, 1, 0, fx, 0, fz, 1.0); fingers(p, 1, 0.8);
    wristFor(0, WP[q] + dx * 0.47 + rx * 0.09 - ux * 0.12, WP[q + 1] + dy * 0.47 - uy * 0.12, WP[q + 2] + dz * 0.47 + rz * 0.09 - uz * 0.12, ux, uy, uz, dx, dy, dz); reach(p, 0, V[0], V[1], V[2], 0.25); wristTo(p, 0, ux, uy, uz, dx, dy, dz, 1.0); fingers(p, 0, 0.75); }
  else if (bino) { for (let s = 0; s < 2; s++) { const g = SGN[s], x = ex - rx * g * 0.05 + dx * 0.09, y = ey + dy * 0.09, z = ez - rz * g * 0.05 + dz * 0.09, kx = dx * 0.35 + rx * g * 0.9, ky = 0.35, kz = dz * 0.35 + rz * g * 0.9; wristFor(s, x, y, z, ux, uy, uz, kx, ky, kz); reach(p, s, V[0], V[1], V[2], -0.35); wristTo(p, s, ux * 0.6 - dx * 0.5, uy * 0.6, uz * 0.6 - dz * 0.5, kx, ky, kz, 1.1); fingers(p, s, 0.65); } axes(c, dx, dy, dz, ux, uy, uz, w); c.gunP[0] = ex + dx * 0.075 - ux * 0.012; c.gunP[1] = ey + dy * 0.075 - uy * 0.012; c.gunP[2] = ez + dz * 0.075 - uz * 0.012; c.gunP[3] = 1; }
  else {
    const up = R * (long ? 0.16 : 0.42), ca = Math.cos(up), sa = Math.sin(up), kx = dx * ca + ux * sa, ky = dy * ca + uy * sa, kz = dz * ca + uz * sa, tx = ux * ca - dx * sa, tyy = uy * ca - dy * sa, tz = uz * ca - dz * sa; let gx, gy, gz;
    if (long) { gx = WP[sR] + dx * (0.3 - R * 0.07) + ux * 0.05 - rx * 0.055; gy = WP[sR + 1] + dy * (0.3 - R * 0.07) + uy * 0.05; gz = WP[sR + 2] + dz * (0.3 - R * 0.07) + uz * 0.05 - rz * 0.055; } else if (one) { const f = 0.545 - R * 0.09; gx = WP[sR] * 0.55 + ex * 0.45 + dx * f; gy = WP[sR + 1] * 0.45 + ey * 0.55 + dy * f - 0.02 + R * 0.05; gz = WP[sR + 2] * 0.55 + ez * 0.45 + dz * f; } else { const f = 0.43 - R * 0.07; gx = ex + dx * f - ux * 0.07 + rx * 0.02; gy = ey + dy * f - uy * 0.07 + R * 0.05; gz = ez + dz * f - uz * 0.07 + rz * 0.02; }
    axes(c, kx, ky, kz, tx, tyy, tz, w); let hx = kx, hy = ky, hz = kz, ax = tx, ay = tyy, az = tz; if (long) { hx = kx * 0.74 - tx * 0.67; hy = ky * 0.74 - tyy * 0.67; hz = kz * 0.74 - tz * 0.67; ax = tx * 0.74 + kx * 0.67; ay = tyy * 0.74 + ky * 0.67; az = tz * 0.74 + kz * 0.67; } // the hand sits steeper on a stock
    wristFor(1, gx, gy, gz, ax, ay, az, hx, hy, hz); reach(p, 1, V[0], V[1], V[2], long ? 0.55 : 0.12); wristTo(p, 1, ax, ay, az, hx, hy, hz, 1.0); fingers(p, 1, 0.8);
    if (long) { G9[0] = kx; G9[1] = ky; G9[2] = kz; G9[3] = tx; G9[4] = tyy; G9[5] = tz; support(p, 0.36, 1); } else if (!one) { const x = gx - rx * 0.032 - tx * 0.022 - kx * 0.012, y = gy - tyy * 0.022 - ky * 0.012, z = gz - rz * 0.032 - tz * 0.022 - kz * 0.012, k0 = kx * 0.8 + rx * 0.62, k1 = ky * 0.8 - 0.1, k2 = kz * 0.8 + rz * 0.62; wristFor(0, x, y, z, tx, tyy, tz, k0, k1, k2); reach(p, 0, V[0], V[1], V[2], 0.1); wristTo(p, 0, tx * 0.9 + kx * 0.3, tyy * 0.9 + ky * 0.3, tz * 0.9 + kz * 0.3, k0, k1, k2, 1.0); fingers(p, 0, 0.7); }
  }
  mix(p, 1, w); if (!one) mix(p, 0, w); else { const L = ARMS[0], o = OLD[0]; for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) p.q[L[i] * 4 + k] = o[i * 4 + k]; }
}
