// How boats move: they float on ten points, climb onto the plane, slide in turns, jump, bump into quays and run aground.
// Frame: y = 0 is the water line at rest. Body state as in drive.js (px py pz centre of mass, v, w in the world, q, R).
import { G } from '../core/G.js';
import { clamp, damp, lerp, sat, smooth } from '../core/math.js';
import { SURF } from '../world/heightfield.js';
import { rotOf, orient, setAt, publish, push } from './drive.js';
import { lift, lay, slam } from './boat-wake.js';
import { carry, decks, quiet } from './boat-deck.js';

const g = 9.81, hyp = Math.hypot, abs = Math.abs, sign = Math.sign, NF = 10;
/** Water level with waves, -Infinity on land. */
export const sea = (world, x, z) => (G.water?.heightAt ? G.water.heightAt(x, z) : world.waterAt(x, z));
/** Top of ground, quays and piers for a hull. Decks of boats do not count. */
export const bottom = (world, x, z, y) => { quiet(true); const h = world.topAt(x, z, y + 1.9, 0); quiet(false); return h; };

/** Works out the floats of a kind once. L length in the water, B beam, D draught. */
export function shapeOf(K) {
  const L = K.len * 0.9, B = K.wid, D = K.draft, zs = [-0.44, -0.23, 0, 0.23, 0.42], wd = [0.92, 1, 1, 0.8, 0.36], ws = [0.8, 1.05, 1.1, 0.85, 0.4], P = new Float64Array(NF * 4); let W = 0, cz = 0; zs.forEach((z, i) => { W += ws[i] * 2; cz += ws[i] * 2 * z * L; }); cz /= W; zs.forEach((z, i) => { for (let s = 0; s < 2; s++) { const o = (i * 2 + s) * 4; P[o] = (s ? -1 : 1) * wd[i] * B * 0.36; P[o + 1] = -D; P[o + 2] = z * L; P[o + 3] = ws[i] / W; } });
  let kp = 0, kr = 0; for (let i = 0; i < NF; i++) { const o = i * 4; kp += P[o + 3] * (P[o + 2] - cz) ** 2; kr += P[o + 3] * P[o] ** 2; } const h = K.len / 2, b = B / 2; // where it can touch: keel, bilge, sides, stem
  const T = [[0, -D * 0.5, L * 0.34], [0, -D, L * 0.12], [0, -D, -L * 0.2], [0, -D * 0.95, -h * 0.9], [0, 0.3, h * 0.97], [b * 0.55, 0.3, h * 0.66], [-b * 0.55, 0.3, h * 0.66], [b * 0.92, 0.2, h * 0.25], [-b * 0.92, 0.2, h * 0.25], [b * 0.95, 0.2, -h * 0.3], [-b * 0.95, 0.2, -h * 0.3], [b * 0.85, 0.2, -h * 0.94], [-b * 0.85, 0.2, -h * 0.94], [0, 0.2, -h * 0.96]]; return { P, cz, kp, kr, T, D };
}
function init(v) { const S = v.K.shape; v.hs = new Float64Array(NF); v.ho = new Float64Array(NF); v.gt = new Float64Array(S.T.length * 4); v.go = 0; v.plane = 0; v.wetness = 1; v.air = 0; v.turn = 0; v.sail = 0; v.boom = 0; v.good = [v.px, v.py, v.pz, v.yaw]; v.boat = true; const m = v.m, L = v.K.len * 0.8, B = v.K.wid; v.ix = m * L * L * 0.075; v.iz = m * B * B * 0.13; v.iy = m * (L * L + B * B) * 0.08; }

/** Puts the boat on the water, or on the ground when there is none. */
export function stand(v, world, x, z, yaw, y = null) {
  if (!v.hs) init(v); const h = sea(world, x, z), b = bottom(world, x, z, h > -1e6 ? h : y ?? world.heightAt(x, z)), dry = h === -Infinity || b > h - v.K.draft * 0.35; let roll = 0, up = h; if (dry) { up = b + v.K.draft * 0.92; roll = v.K.keel ? 0.3 : 0.1; } orient(v, yaw, 0, roll); setAt(v, x, y !== null && y > up + 0.6 ? y : up, z); v.vx = v.vy = v.vz = v.wx = v.wy = v.wz = 0; v.wet = true; v.wetness = dry ? 0 : 1; v.aground = dry; v.contacts = 4; v.air = 0; v.plane = 0; v.go = 0; good(v);
}
const good = (v) => { const a = v.good; a[0] = v.px; a[1] = v.py; a[2] = v.pz; a[3] = v.yaw; };
const wind = { x: -0.45, z: -0.89, v: 1 };
/** Which way the wind blows (towards) and how strong, 1 = a normal summer breeze. */
export const windNow = () => { wind.v = clamp(0.7 + (G.water?.wave ?? 1) * 0.35, 0.7, 1.7); return wind; };

/** One frame: K.drive of every boat. */
export function drive(v, dt, world) {
  const K = v.K, S = K.shape, I = v.in, R = v.R, m = v.m, P = S.P; if (!v.hs) init(v); const n = clamp(Math.ceil(dt / 0.012), 1, 6), h = dt / n, eng = v.engineOn && !v.dead, x0 = v.x, y0 = v.y, z0 = v.z, yaw0 = v.yaw, afloat = v.wetness;
  // the sea and the bottom, once a frame
  for (let i = 0; i < NF; i++) { const o = i * 4, x = v.px + R[0] * P[o] + R[2] * (P[o + 2] - S.cz), z = v.pz + R[6] * P[o] + R[8] * (P[o + 2] - S.cz), w = sea(world, x, z), q = w === -Infinity ? w : w + lift(x, z, v); v.ho[i] = v.hs[i] > -1e6 && v.hs[i] !== 0 ? v.hs[i] : q; v.hs[i] = q; }
  // the lie of the water under the hull: a boat on the plane cuts through short waves instead of following them
  let sz = 0, sx = 0; for (let i = 0; i < NF; i++) { const o = i * 4, w = v.hs[i]; if (w > -1e6) { sz += w * P[o + 3] * (P[o + 2] - S.cz); sx += w * P[o + 3] * P[o]; } } const calmer = 1 - 0.45 * v.plane; v.waveP = Math.atan(sz / S.kp) * calmer; v.waveR = Math.atan(sx / S.kr) * calmer;
  ground(v, world, dt);
  if (v.dead) { v.leak = Math.min(1, (v.leak || 0) + dt / 24); if (v.leak > 0.85 && !v.sunk) { v.sunk = true; v.sunkT = 0; G.events?.emit?.('sunk', { vehicle: v, x: v.x, z: v.z }); } if (v.sunk) { v.sunkT += dt; v.sea = v.hs[4]; v.fire = 0; } } else if (v.leak) v.leak = 0; // burnt out: it goes down slowly, stern first
  // engine: forwards, a brake that is really reverse, a push with the sprint key
  let want = eng ? I.throttle || 0 : 0; const f0 = v.vx * R[2] + v.vz * R[8]; if (eng && I.brake > 0.05) want = f0 > 1.2 ? -0.9 * I.brake : Math.min(want, -0.55 * I.brake); if (v.hold2 && !v.driver) want = 0; v.go = damp(v.go, want, abs(want) > abs(v.go) ? K.spool ?? 2.6 : 5, dt); if (abs(v.go) < 0.004) v.go = 0; v.brk = I.brake > 0.05 && f0 > 1.2 ? I.brake : 0; const turbo = I.boost && eng && v.go > 0.5 ? 1.12 : 1, top = K.top * turbo;
  const st = clamp(-(I.steer || 0), -1, 1), hand = I.hand && v.driver ? 1 : 0; v.steerA = damp(v.steerA, st * 0.6, K.steerRate ?? 5, dt); const S1 = v.steerA / 0.6, a0 = K.acc, Vp = K.plane || 0; if (K.sails) sails(v, dt, f0);
  let wetN = 0, hit = 0; for (let k = 0; k < n; k++) {
    // floats
    const u = (k + 1) / n, V = hyp(v.vx, v.vz), pl = Vp ? smooth(Vp * 0.75, Vp * 1.55, V) : 0, up = (1 + pl * (K.climb ?? 1.1)) * (1 - (v.leak || 0) * 1.25); v.plane = pl; let fy = -m * g, tx = 0, tz = 0, wet = 0, aft = 0; const om = Math.sqrt(g / S.D);
    for (let i = 0; i < NF; i++) { const o = i * 4, a = P[o], b = P[o + 1] - K.com, c = P[o + 2] - S.cz, rx = R[0] * a + R[1] * b + R[2] * c, ry = R[3] * a + R[4] * b + R[5] * c, rz = R[6] * a + R[7] * b + R[8] * c, w = lerp(v.ho[i], v.hs[i], u); if (!(w > -1e6)) continue; const d = w - v.py - ry; if (d <= 0) continue; wet += P[o + 3]; if (i < 4) aft = 1; const vy = v.vy + v.wz * rx - v.wx * rz - clamp((v.hs[i] - v.ho[i]) / dt, -1, 7) * 0.85, dd = Math.min(d, S.D * 3.2), f = Math.max(0, m * P[o + 3] * (g * dd / S.D * up - vy * om * (vy < 0 ? 1.05 : 0.6) * Math.min(1, d / S.D * 1.4))); fy += f; if (vy < -2.6 && d < S.D * 1.3) hit = Math.max(hit, -vy); }
    // ground under the keel holds it up like a hard spring and drags
    let grip = 0; const T = S.T; for (let i = 0; i < T.length; i++) { const o = i * 4, gy = v.gt[o]; if (gy < -900) continue; const t = T[i], b = t[1] - K.com, c = t[2] - S.cz, rx = R[0] * t[0] + R[1] * b + R[2] * c, ry = R[3] * t[0] + R[4] * b + R[5] * c, rz = R[6] * t[0] + R[7] * b + R[8] * c, d = gy + v.gt[o + 1] * (rx + v.px - v.gt[o + 3]) + v.gt[o + 2] * (rz + v.pz - gz(v, o)) - v.py - ry; if (d <= 0) continue; const vy = v.vy + v.wz * rx - v.wx * rz, f = Math.max(0, m * (g * Math.min(d, 0.5) * 9 - vy * 5.5) * 0.34); fy += f; tx -= rz * f; tz += rx * f; grip += f; v.vx -= v.gt[o + 1] * f / m * h; v.vz -= v.gt[o + 2] * f / m * h; }
    const B = grip > 0, r0 = R[0] * v.wx + R[3] * v.wy + R[6] * v.wz, r1 = R[1] * v.wx + R[4] * v.wy + R[7] * v.wz, r2 = R[2] * v.wx + R[5] * v.wy + R[8] * v.wz; wetN = Math.max(wetN, wet);
    // along, across, round. s = left, f = forward, both in the plane of the water
    const l1 = 1 / (hyp(R[2], R[8]) || 1), fx = R[2] * l1, fz = R[8] * l1, lx = fz, lz = -fx; let f = v.vx * fx + v.vz * fz, s = v.vx * lx + v.vz * lz, rate = r1; const on = Math.min(1, wet * 1.8), x = f / top; let push1 = 0, lift1 = 0, roll1 = 0;
    if (on > 0) { const kd = K.drag ?? 0.08, dr = Math.max(0.12, 0.7 - K.top * kd / a0) * a0 * turbo * Math.abs(x) ** 1.8 * sign(x) + f * kd * turbo + (Vp ? sign(f) * a0 * 0.2 * smooth(0.45, 0.9, abs(f) / Vp) * (1 - smooth(1.2, 1.9, abs(f) / Vp)) : 0); push1 = aft ? (v.go > 0 ? v.go * a0 * turbo * (1 - 0.3 * sat(x)) : v.go * a0 * (f > 0.5 ? 0.75 : 0.42) * (f < -K.top * 0.16 ? 0 : 1)) : 0; if (K.sails) push1 = v.sailPush ?? push1; f += (push1 - dr) * on * h; const slip = (K.slip ?? 0.4) * (hand ? 1.9 : 1) * (1 + pl * 0.3); s *= Math.exp(-h * on / slip);
      const sp = abs(f), lim = Math.min(K.turn ?? 1, (K.lat ?? 8) * (hand ? 1.3 : 1) / Math.max(1, sp)), bite = Math.min(1, sp / (K.bite ?? 3) + abs(v.go) * (K.vector ?? 0.45)), want2 = S1 * lim * bite * (f < -0.3 ? -1 : 1); rate += (want2 - rate) * (1 - Math.exp(-h * (K.quick ?? 3.2) * on)); v.turn = S1 * bite * sat(sp / 7);
      // nose up over the hump, down again on the plane; leans into the turn, a sailing boat leans away from the wind
      const q = Vp ? abs(f) / Vp : abs(f) / K.top * 0.9, trim = (K.trim ?? 0.03) * (smooth(0.35, 1.05, q) * (1 - 0.55 * smooth(1.3, 2.4, q)) + 0.35 * Math.max(0, v.go) * smooth(0.1, 0.6, q)) * (f > 0 ? 1 : 0) + (v.brk ? -0.03 * sat(f / 8) : 0), bank = clamp(-(K.bank ?? 0.6) * rate * f / g, -0.62, 0.62) + (v.heel || 0); lift1 = trim * aft + v.waveP + (v.leak || 0) * 0.5; roll1 = bank + v.waveR; }
    if (B) { const N1 = grip / m, sp = hyp(f, s), out = v.freeing ? 0.12 : 1, dv = Math.min(sp, N1 * (v.mu ?? 0.6) * out * h); if (sp > 1e-4) { f -= f / sp * dv; s -= s / sp * dv; } rate *= 1 - Math.min(1, h * 3); if (v.freeing) f += v.freeing * 1.6 * h * Math.min(1, N1 / 4); }
    v.vx = f * fx + s * lx; v.vz = f * fz + s * lz; v.vy += fy / m * h;
    // turning in the frame of the boat
    const bx = R[0] * tx + R[6] * tz, bz = R[2] * tx + R[8] * tz, still = on > 0 || B ? 2.1 : 0.25; let p0 = (r0 + bx / v.ix * h) * (1 - Math.min(1, h * still * 1.25)), p2 = (r2 + bz / v.iz * h) * (1 - Math.min(1, h * still)); if (on > 0) { const k2 = om * om * 0.6 * on * (B ? 0.4 : 1) * h, k3 = om * 1.15 * on * h; p0 += k2 * (Math.asin(clamp(R[5], -1, 1)) - lift1) - Math.min(0.9, k3) * p0; p2 += k2 * (roll1 - Math.asin(clamp(R[3], -1, 1))) - Math.min(0.9, k3) * p2; } if (R[4] < 0.55) { const k1 = 5 * h * (0.55 - R[4]); p0 -= R[7] * k1 * -4; p2 += R[1] * k1 * -4; } if (!on && !B) p0 += (0.04 + v.vy * 0.004) * h * 2; // rights itself, and noses down a little in the air
    p0 = clamp(p0, -4, 4); p2 = clamp(p2, -5, 5); v.wx = R[0] * p0 + R[1] * rate + R[2] * p2; v.wy = R[3] * p0 + R[4] * rate + R[5] * p2; v.wz = R[6] * p0 + R[7] * rate + R[8] * p2;
    v.px += v.vx * h; v.py += v.vy * h; v.pz += v.vz * h; const q = v.q, ax = v.wx * h / 2, ay = v.wy * h / 2, az = v.wz * h / 2, X = q[0], Y = q[1], Z = q[2], W = q[3]; q[0] += ax * W + ay * Z - az * Y; q[1] += ay * W + az * X - ax * Z; q[2] += az * W + ax * Y - ay * X; q[3] -= ax * X + ay * Y + az * Z; const l = 1 / hyp(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; rotOf(q, R);
  }
  publish(v); v.wetness = wetN; const inAir = wetN < 0.04 && !v.touch; if (inAir) v.air += dt; else { if (hit > 2.6 && (v.air > 0.12 || hit > 4)) { slam(v, sat((hit - 2.2) / 6)); v.jump = v.air; } v.air = 0; } v.contacts = inAir ? 0 : 4; v.wet = true; v.lean = Math.asin(clamp(R[3], -1, 1)) * 0.8; v.hard = 0; v.rough = damp(v.rough || 0, inAir ? 0 : sat(hyp(v.vx, v.vz) / 24) * 0.35 * (G.water?.wave ?? 1), 4, dt); const target = eng ? 0.16 + abs(v.go) * (0.55 + 0.35 * sat(abs(f0) / top)) + (inAir && v.go > 0.1 ? 0.25 : 0) : 0; v.rpm = damp(v.rpm || 0, target, 7, dt); v.spin3 = ((v.spin3 || 0) + (v.go * 26 + v.speed * 1.4) * dt) % (Math.PI * 2);
  if (afloat && wetN) lay(v, v.x - R[2] * K.len * 0.4, v.z - R[8] * K.len * 0.4, hyp(v.vx, v.vz), 1 - v.plane * 0.35); carry(v, x0, y0, z0, yaw0, dt); decks(v, world); if (!v.touch && !v.aground) good(v);
  const calm = !v.driver && !v.crew && !(v.dead && !(v.sunkT > 30)) && hyp(v.vx, v.vz) < 0.16 && abs(v.wy) < 0.05 && !inAir && !v.keep; v.calm = calm ? (v.calm || 0) + dt : 0; if (v.calm > 1) { v.calm = 0; v.bobY = v.y; v.bobP = -Math.asin(clamp(R[5], -1, 1)); v.bobR = Math.asin(clamp(R[3], -1, 1)); v.sleep?.(); } // waves never let it lie quite still
}
const gz = (v, o) => v.gz[o / 4];

/** Looks under the hull: soft shores slow it down, steep ones and quays push it back. */
function ground(v, world, dt) {
  const K = v.K, S = K.shape, T = S.T, R = v.R, gt = v.gt; v.gz ||= new Float64Array(T.length); let touch = 0, soft = 0, worst = 0, wx = 0, wz = 0, wy = 0, surf = 0; const deep = sea(world, v.x, v.z); if (deep > -1e6 && world.baseAt(v.x, v.z) < deep - 26 && !v.touch) { gt.fill(-1e3); v.touch = 0; v.aground = false; v.freeing = 0; return; }
  for (let i = 0; i < T.length; i++) {
    const o = i * 4, t = T[i], b = t[1] - K.com, c = t[2] - S.cz, x = v.px + R[0] * t[0] + R[1] * b + R[2] * c, y = v.py + R[3] * t[0] + R[4] * b + R[5] * c, z = v.pz + R[6] * t[0] + R[7] * b + R[8] * c, y1 = bottom(world, x, z, v.y); gt[o] = -1e3; const pen = y1 - y; if (pen < -0.6) continue; const e = 0.7, sx = (bottom(world, x + e, z, v.y) - bottom(world, x - e, z, v.y)) / (2 * e), sz = (bottom(world, x, z + e, v.y) - bottom(world, x, z - e, v.y)) / (2 * e), sl = hyp(sx, sz);
    if (sl < 0.75 && pen < 0.55 && y1 < v.y + 0.75) { gt[o] = y1; gt[o + 1] = sx; gt[o + 2] = sz; gt[o + 3] = x; v.gz[i] = z; if (pen > 0) { touch++; soft++; surf = world.surfaceAt?.(x, z) ?? 0; } continue; }
    if (pen <= 0) continue; touch++; let nx = -sx, nz = -sz; if (sl < 0.2) { nx = v.px - x; nz = v.pz - z; const a = v.good; if (hyp(a[0] - v.px, a[2] - v.pz) > 0.02) { nx = a[0] - v.px; nz = a[2] - v.pz; } } const l = hyp(nx, nz) || 1; nx /= l; nz /= l; // a wall: bounce once at this point
    const rx = x - v.px, rz = z - v.pz, ux = v.vx + v.wy * rz, uz = v.vz - v.wy * rx, vn = ux * nx + uz * nz; if (vn < 0) { const M = 1 / v.m + (rz * nx - rx * nz) ** 2 / v.iy, j = -(1 + (vn < -2 ? 0.28 : 0.05)) * vn / M, tx = -nz, tz = nx, vt = ux * tx + uz * tz, jt = -clamp(vt * v.m * 0.4, -0.18 * j, 0.18 * j); push(v, rx, 0, rz, nx * j + tx * jt, 0, nz * j + tz * jt); if (-vn > worst) { worst = -vn; wx = x; wz = z; wy = Math.max(v.y + 0.2, y); } } const step = Math.min(0.14, 0.03 + dt * 2.5); v.px += nx * step; v.pz += nz * step;
  }
  v.touch = touch; if (worst > 0.7) { v.hit(worst * 0.85, wx, wy, wz, null, 'quay'); if (worst > (K.enter === 'mount' ? 6 : 10)) fling(v, worst); } if (touch > 2 && !soft && worst < 0.3) { v.stuck = (v.stuck || 0) + dt; if (v.stuck > 0.8) { const a = v.good; v.px = lerp(v.px, a[0], 0.2); v.pz = lerp(v.pz, a[2], 0.2); } } else v.stuck = 0; // squeezed into a corner: slides back to where it was free
  if (soft) { const rock = surf === SURF.ROCK, V = hyp(v.vx, v.vz); v.mu = rock ? 0.6 : 1.15; if (!v.aground && V > 2.5) { v.hit(rock ? V * 0.45 : Math.min(2.3, V * 0.2), v.x + R[2] * 1.5, v.y, v.z + R[8] * 1.5, null, 'ground'); G.audio?.play?.('crash_small', { x: v.x, y: v.y, z: v.z, vol: sat(V / 16) * 0.6, rate: 0.6 }); if (v.driver?.isPlayer) G.cam?.addShake?.(sat(V / 30)); } if (V < 1 && v.driver?.isPlayer && !(v.told > G.time)) { v.told = G.time + 40; G.hud?.note?.('Aground. Back off into deeper water.'); } v.aground = soft > 1; const I = v.in; v.freeing = v.driver && v.engineOn && V < 2.4 ? (I.brake > 0.1 ? -1 : I.throttle > 0.1 ? 1 : 0) : 0; if (v.freeing) { const q = K.len * 0.6 * v.freeing, a = bottom(world, v.x + R[2] * q, v.z + R[8] * q, v.y), b = bottom(world, v.x, v.z, v.y); if (a > b - 0.02) v.freeing *= K.mass < 400 && a < b + 0.5 ? (v.freeing < 0 ? 0.96 : 0.6) /* backwards it has to beat the sand, or a jet ski on a flat beach stays there for ever */ : 0; } } else { v.aground = false; v.freeing = 0; }
}
/** Everybody on an open boat flies over the bow. */
export function fling(v, dv) { for (const p of v.seats) if (p && !p.dead) (v.later || []).push(() => { if (p.vehicle === v) v.sys?.board?.thrown?.(p, 1.2, dv > 8); }); }

/** Sails: wind from the side drives, close to the wind the little engine helps, the boom swings over. */
function sails(v, dt, f) {
  const K = v.K, w = windNow(), R = v.R, on = v.engineOn && !v.dead && (v.go > 0.05 || abs(f) > 0.6 && v.sail > 0.5) && v.driver; v.sail = damp(v.sail, on && v.go > -0.05 ? 1 : 0, 1.6, dt); const along = w.x * R[2] + w.z * R[8], side = w.x * R[0] + w.z * R[6], a = Math.acos(clamp(-along, -1, 1)), polar = smooth(0.55, 0.95, a) * (1 - 0.28 * smooth(1.9, 3, a)); v.boom = damp(v.boom, sign(side || 1) * lerp(0.12, 1.25, smooth(0.6, 2.7, a)), 2.2, dt); const p = v.go > 0 ? v.go * K.acc * lerp(0.4, 1.15 * w.v ** 0.5, polar * v.sail) : v.go * K.acc * 0.5; v.sailPush = p; v.heel = damp(v.heel || 0, -sign(side) * 0.3 * Math.abs(side) * v.sail * w.v * smooth(0.5, 0.9, a), 1.4, dt); v.luff = 1 - polar;
}

/** A moored boat that nobody uses: it only rides on the waves. Returns true when it moved. */
export function idle(v, dt) {
  if (!v.hs) init(v); const w = G.world, K = v.K; if (!w || v.camD > 130) return false; const h = sea(w, v.x, v.z); if (h === -Infinity || v.wetness === 0) return false; if (v.adrift) { const q = windNow(), d = K.draft; if (w.depthAt(v.x + q.x * K.len * 0.6, v.z + q.z * K.len * 0.6) > d + 0.4) { setAt(v, v.x + q.x * 0.35 * dt, v.y, v.z + q.z * 0.35 * dt); v._x = v.x; v._z = v.z; } }
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), L = K.len * 0.34, B = K.wid * 0.4, a = sea(w, v.x + s * L, v.z + c * L), b = sea(w, v.x - s * L, v.z - c * L), l = sea(w, v.x + c * B, v.z - s * B), r = sea(w, v.x - c * B, v.z + s * B), ok = (q) => (q > -1e6 ? q : h), k = 1 - Math.exp(-dt * 3.5); v.bobY = (v.bobY ?? h) + ((ok(a) + ok(b) + h * 2) / 4 - (v.bobY ?? h)) * k; v.bobP = (v.bobP || 0) + (-(ok(a) - ok(b)) / (2 * L) - (v.bobP || 0)) * k; v.bobR = (v.bobR || 0) + ((ok(l) - ok(r)) / (2 * B) * 1.1 - (v.bobR || 0)) * k; const y0 = v.y; orient(v, v.yaw, v.bobP, v.bobR); setAt(v, v.x, v.bobY, v.z); carry(v, v.x, y0, v.z, v.yaw, dt); decks(v, w); return true;
}
