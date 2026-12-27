// How everything on the ground moves: one rigid body on four sprung contacts. Cars get tyres, snowmobiles skis and a track,
// the groomer two tracks, the sleigh runners behind two horses. Reads only v.in, whoever sits at the wheel.
import { SURF } from '../world/heightfield.js';
import { clamp, lerp, smooth } from '../core/math.js';
import { feel } from './paving.js';

const g = 9.81, abs = Math.abs, sqrt = Math.sqrt, hyp = Math.hypot;
// mu: grip, slide: what is left of it when sliding, peak: slip angle with the most grip, roll: resistance, sled: grip of a rubber track with studs
const S = (mu, slide, peak, roll, sled) => ({ mu, slide, peak, roll, sled });
export const GROUND = []; GROUND[SURF.SNOW] = S(0.5, 0.94, 0.26, 0.02, 1); GROUND[SURF.PISTE] = S(0.56, 0.92, 0.23, 0.018, 1); GROUND[SURF.ICE] = S(0.27, 0.86, 0.3, 0.006, 0.74); GROUND[SURF.ROAD] = S(1.02, 0.86, 0.15, 0.011, 0.66); GROUND[SURF.ROCK] = S(0.85, 0.85, 0.18, 0.04, 0.55); GROUND[SURF.WOOD] = S(0.72, 0.88, 0.16, 0.014, 0.6); GROUND[SURF.FLOOR] = S(0.8, 0.88, 0.16, 0.012, 0.6); GROUND[SURF.METAL] = S(0.45, 0.9, 0.2, 0.012, 0.5); GROUND[SURF.PARK] = S(0.5, 0.92, 0.24, 0.02, 1);
const _g = { y: 0, nx: 0, ny: 1, nz: 0, surface: 0, patch: null };

/** Adds the state of a rigid body to a vehicle. */
export function makeBody(v) {
  const K = v.K, L = K.len * 0.86, W = K.wid * 0.9, H = K.hgt * 0.8, m = v.m = K.mass, cz = v.cz = K.cz ?? (K.drive === 'rear' ? -0.06 : K.type === 'car' ? 0.14 : 0); v.ix = m / 12 * (L * L + H * H); v.iy = m / 12 * (L * L + W * W); v.iz = m / 12 * (W * W + H * H) * 1.3;
  v.px = v.py = v.pz = 0; v.vx = v.vy = v.vz = 0; v.wx = v.wy = v.wz = 0; v.q = new Float64Array([0, 0, 0, 1]); v.R = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]); const [zf, zr] = K.axles, [tf, tr] = K.track, sf = clamp((cz - zr) / (zf - zr), 0.3, 0.7);
  v.wl = new Float64Array([tf, K.R - K.com, zf - cz, -tf, K.R - K.com, zf - cz, tr, K.R - K.com, zr - cz, -tr, K.R - K.com, zr - cz]); v.load = new Float64Array([m * g * sf / 2, m * g * sf / 2, m * g * (1 - sf) / 2, m * g * (1 - sf) / 2]);
  v.sus = new Float64Array(4); v.sus1 = new Float64Array(4); v.N = new Float64Array(4); v.gp = new Float64Array(32); v.spin = new Float64Array(4); v.om = new Float64Array(4); v.slip = new Float64Array(4); v.lat = new Float64Array(4);
  v.travel = K.travel ?? 0.1; v.kSus = 95 * (K.stiff ?? 1); v.steerA = 0; v.back = false; v.backT = 0; v.rpm = 0; v.gear = 1; v.cut = 0; v.air = 0; v.contacts = 0; v.pack = 0; v.pull = 0; v.phaseL = v.phaseR = 0; v.deep = 0; v.ground = 0; v.flip = 0; v.squat = 0;
}
export function rotOf(q, R) { const x = q[0], y = q[1], z = q[2], w = q[3]; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y); R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x); R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y); }
/** Stands the vehicle on the ground at x, z with the slope it finds there. y: height hint or null. */
export function stand(v, world, x, z, yaw, y = null, air = 0) {
  const K = v.K, s = Math.sin(yaw), c = Math.cos(yaw), G = [0, 0, 0, 0]; let nx = 0, ny = 1, nz = 0, gy = 0; const [zf, zr] = K.axles; let hint = y ?? 1e9; for (let i = 0; i < 4; i++) { const lx = (i & 1 ? -1 : 1) * K.track[i < 2 ? 0 : 1], lz = i < 2 ? zf : zr, wx = x + lx * c + lz * s, wz = z - lx * s + lz * c; G[i] = world.topAt(wx, wz, hint, 1.2) - sink0(v, world, wx, wz, G[i]); } const f = (G[0] + G[1]) / 2, r = (G[2] + G[3]) / 2, l = (G[0] + G[2]) / 2, q = (G[1] + G[3]) / 2, tw = K.track[0] + K.track[1], py = Math.atan2(f - r, zf - zr), rl = Math.atan2(l - q, tw); gy = r + (f - r) * (0 - zr) / (zf - zr);
  if (air) { orient(v, yaw, 0, 0); setAt(v, x, (y ?? gy) + (y === null ? air : 0), z); } else { orient(v, yaw, -py, rl); setAt(v, x, gy, z); } v.vx = v.vy = v.vz = v.wx = v.wy = v.wz = 0; v.sus.fill(0); v.sus1.fill(0); void nx; void ny; void nz; void hint; return v;
}
const sink0 = (v, world, x, z) => { const q = feel(world, x, z); return (q.surface === SURF.SNOW ? sinkOf(v, q.deep, 0) : 0) - q.lift; };
/** Turns the body to yaw, pitch (nose down +) and roll (right side down +). */
export function orient(v, yaw, pitch = 0, roll = 0) { const a = yaw / 2, b = pitch / 2, c = roll / 2, sy = Math.sin(a), cy = Math.cos(a), sx = Math.sin(b), cx = Math.cos(b), sz = Math.sin(c), cz = Math.cos(c), q = v.q; // q = Ry * Rx * Rz
  q[0] = cy * sx * cz + sy * cx * sz; q[1] = sy * cx * cz - cy * sx * sz; q[2] = cy * cx * sz - sy * sx * cz; q[3] = cy * cx * cz + sy * sx * sz; rotOf(q, v.R); v._yaw = v.yaw = yaw; }
export function setAt(v, x, y, z) { const R = v.R, h = v.K.com, c = v.cz; v.px = x + R[1] * h + R[2] * c; v.py = y + R[4] * h + R[5] * c; v.pz = z + R[7] * h + R[8] * c; v._x = v.x = x; v._y = v.y = y; v._z = v.z = z; }
/** Writes x, y, z, yaw, speed from the body. */
export function publish(v) { const R = v.R, h = v.K.com, c = v.cz; v._x = v.x = v.px - R[1] * h - R[2] * c; v._y = v.y = v.py - R[4] * h - R[5] * c; v._z = v.z = v.pz - R[7] * h - R[8] * c; if (abs(R[2]) + abs(R[8]) > 0.05) v._yaw = v.yaw = Math.atan2(R[2], R[8]); v.speed = v.vx * R[2] + v.vy * R[5] + v.vz * R[8]; }
/** Somebody moved the vehicle from outside (missions, leads, races). */
export function moved(v, world) { if (v.x === v._x && v.y === v._y && v.z === v._z && v.yaw === v._yaw) return false; const dy = v.y - v._y, vx = v.vx, vy = v.vy, vz = v.vz; stand(v, world, v.x, v.z, v.yaw, dy ? v.y + 0.5 : null, dy > 1.5 ? 0.001 : 0); if (dy > 1.5) setAt(v, v.x, v.y, v.z); v.vx = vx; v.vy = vy; v.vz = vz; return true; }

/** How far the contact goes down into loose snow. */
export function sinkOf(v, deep, sp) { const t = v.K.type; return deep * (t === 'sled' ? lerp(0.24, 0.035, smooth(1.5, 11, sp)) : t === 'crawler' ? 0.05 : t === 'sleigh' ? 0.06 : lerp(0.15, 0.085, smooth(2, 14, sp))); }
function sense(v, world) { // ground under each contact, once per frame; between frames it is a plane
  const R = v.R, wl = v.wl, gp = v.gp, sp = abs(v.speed), Rw = v.K.R; let deep = 0; for (let i = 0; i < 4; i++) { const a = wl[i * 3], b = wl[i * 3 + 1] + v.sus[i], c = wl[i * 3 + 2], x = v.px + R[0] * a + R[1] * b + R[2] * c, y = v.py + R[3] * a + R[4] * b + R[5] * c, z = v.pz + R[6] * a + R[7] * b + R[8] * c, o = i * 8; world.groundAt(x, z, y - Rw * R[4], Math.max(0.3, Rw * 0.9), _g); const q = feel(world, x, z, _g.surface, _g.patch), d = q.deep; gp[o] = x; gp[o + 1] = _g.y + q.lift - sinkOf(v, d, sp); gp[o + 2] = z; gp[o + 3] = _g.nx; gp[o + 4] = _g.ny; gp[o + 5] = _g.nz; gp[o + 6] = q.surface; gp[o + 7] = d; deep += d * 0.25; if (i === 0) v.ground = q.surface; } v.deep = deep;
}

// ---- one frame ------------------------------------------------------------------------------------------------------------------------------
export function drive(v, dt, world, fine = true) {
  const K = v.K, R = v.R; v.nerve = v.driver && !v.driver.isPlayer ? Math.min(K.nerve || 0, 0.15) : K.nerve || 0; controls(v, dt); sense(v, world); const n = clamp(Math.ceil(dt / (fine ? 0.0085 : 0.0168)), 1, 6), h = dt / n, m = v.m, wl = v.wl, gp = v.gp, Rw = K.R, tr = v.travel, type = K.type; let rough = 0, hard = 0; v.slip.fill(0); v.scrape = 0;
  for (let it = 0; it < n; it++) {
    rotOf(v.q, R); let Fx = 0, Fy = -m * g, Fz = 0, Tx = 0, Ty = 0, Tz = 0, con = 0, ax = 0, ay = 0, az = 0; const ux = R[1], uy = R[4], uz = R[7];
    // springs
    for (let i = 0; i < 4; i++) {
      const o = i * 8, a = wl[i * 3], b = wl[i * 3 + 1], c = wl[i * 3 + 2], rx = R[0] * a + R[1] * b + R[2] * c, ry = R[3] * a + R[4] * b + R[5] * c, rz = R[6] * a + R[7] * b + R[8] * c, nx = gp[o + 3], ny = gp[o + 4], nz = gp[o + 5], un = ux * nx + uy * ny + uz * nz; if (un < 0.2) { v.N[i] = 0; v.sus1[i] = v.sus[i]; v.sus[i] = lerp(v.sus[i], -tr, 0.1); continue; }
      const d = (v.px + rx - gp[o]) * nx + (v.py + ry - gp[o + 1]) * ny + (v.pz + rz - gp[o + 2]) * nz; let s = (Rw - d) / un; if (s < -tr * 1.1) { v.N[i] = 0; v.sus1[i] = v.sus[i]; v.sus[i] = Math.max(-tr * 1.1, v.sus[i] - h * 2.2); continue; }
      const F0 = v.load[i], mi = F0 / g, k = mi * v.kSus, px = v.vx + v.wy * rz - v.wz * ry, py = v.vy + v.wz * rx - v.wx * rz, pz = v.vz + v.wx * ry - v.wy * rx, vn = -(px * nx + py * ny + pz * nz); let F = F0 + k * s + (vn > 0 ? 0.62 : 0.95) * sqrt(k * mi) * vn; const j = i ^ 1; F += (s - v.sus[j]) * k * 0.45; if (s > tr) { F += k * 9 * (s - tr) + sqrt(k * mi) * 1.5 * Math.max(0, vn); if (vn > 3) hard = Math.max(hard, vn); if (s > tr + 0.08) { const e = (s - tr - 0.08) * 0.4; v.px += nx * e; v.py += ny * e; v.pz += nz * e; } } F = clamp(F, 0, F0 * 9);
      v.sus1[i] = v.sus[i]; v.sus[i] = Math.min(s, tr * 1.15); rough += abs(vn) * h; v.N[i] = F; if (F <= 0) continue; con++; ax += nx * F; ay += ny * F; az += nz * F; const cx = rx - nx * Rw, cy = ry - ny * Rw, cz = rz - nz * Rw, fx = nx * F, fy = ny * F, fz = nz * F; Fx += fx; Fy += fy; Fz += fz; Tx += cy * fz - cz * fy; Ty += cz * fx - cx * fz; Tz += cx * fy - cy * fx;
    }
    v.contacts = con; v.air = con ? 0 : v.air + h; f.x = Fx; f.y = Fy; f.z = Fz; f.a = Tx; f.b = Ty; f.c = Tz; if (con) { const l = 1 / (hyp(ax, ay, az) || 1); v.nx = ax * l; v.ny = ay * l; v.nz = az * l; }
    if (type === 'car') tyres(v, h); else if (type === 'crawler') crawl(v, h); else if (type === 'heli') rub(v, h); else glide(v, h);
    // air
    const sp = hyp(v.vx, v.vy, v.vz), dg = v.drag * sp; f.x -= dg * v.vx; f.y -= dg * v.vy * 0.5; f.z -= dg * v.vz; if (!con) airborne(v, h);
    v.vx += f.x / m * h; v.vy += f.y / m * h; v.vz += f.z / m * h; { const ta = (R[0] * f.a + R[3] * f.b + R[6] * f.c) / v.ix, tb = (R[1] * f.a + R[4] * f.b + R[7] * f.c) / v.iy, tc = (R[2] * f.a + R[5] * f.b + R[8] * f.c) / v.iz; v.wx += (R[0] * ta + R[1] * tb + R[2] * tc) * h; v.wy += (R[3] * ta + R[4] * tb + R[5] * tc) * h; v.wz += (R[6] * ta + R[7] * tb + R[8] * tc) * h; const da = 1 - h * (con ? 0.8 : 0.25); v.wx *= da; v.wz *= da; v.wy *= 1 - h * 0.15; }
    if (uy < 0.72 || (con < 3 && K.type !== 'sleigh')) corners(v, h); // on its side, on the roof, or nose in the slope
    v.px += v.vx * h; v.py += v.vy * h; v.pz += v.vz * h; spinQ(v, h);
  }
  rotOf(v.q, R); publish(v); wheels(v, dt); v.rough = lerp(v.rough || 0, clamp(rough / dt * 0.12, 0, 1), 1 - Math.exp(-dt * 7)); v.hard = hard; right(v, dt, world); return v;
}
const f = { x: 0, y: 0, z: 0, a: 0, b: 0, c: 0 };
function force(rx, ry, rz, x, y, z) { f.x += x; f.y += y; f.z += z; f.a += ry * z - rz * y; f.b += rz * x - rx * z; f.c += rx * y - ry * x; }
function spinQ(v, h) { const q = v.q, a = v.wx * h * 0.5, b = v.wy * h * 0.5, c = v.wz * h * 0.5, x = q[0], y = q[1], z = q[2], w = q[3]; q[0] = x + a * w + b * z - c * y; q[1] = y + b * w + c * x - a * z; q[2] = z + c * w + a * y - b * x; q[3] = w - a * x - b * y - c * z; const l = 1 / hyp(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; }

// ---- pedals, gears, steering -------------------------------------------------------------------------------------------------------------------
function controls(v, dt) {
  const K = v.K, I = v.in, sp = v.speed, dead = v.dead || !v.engineOn; let th = clamp(I.throttle || 0, 0, 1), br = clamp(I.brake || 0, 0, 1); if (!v.back) { if (br > 0.1 && th < 0.1 && sp < 0.6) { v.backT += dt; if (v.backT > 0.14) v.back = true; } else v.backT = 0; } else if (th > 0.1 && sp > -0.6) { v.back = false; v.backT = 0; } else if (br < 0.05 && th < 0.05 && abs(sp) < 0.4) v.back = false;
  // drivers who are not the player lift their foot in time: before a tight bend (they turn the wheel far) and before the one they follow
  if (K.type === 'car' && sp > 7 && !v.back && v.driver && !v.driver.isPlayer && v.contacts) {
    const mu = (GROUND[v.gp[6]] || GROUND[0]).mu * K.grip * g, e = Math.min(0.5, abs(I.steer || 0) * 0.5), J = v.driver.job, T = J && J.target; let lim = sqrt(0.7 * mu * (9 + sp * 0.8) / (2 * Math.sin(Math.max(e, 0.02)))); if (T && T.x !== undefined) { const dx = T.x - v.x, dz = T.z - v.z, d = hyp(dx, dz) || 1; lim = Math.min(lim, Math.max(0, ((T.vx || 0) * dx + (T.vz || 0) * dz) / d) + 4 + sqrt(1.1 * mu * Math.max(0, d - 9))); } if (sp > lim) { th = 0; br = Math.max(br, clamp((sp - lim) * 0.3, 0, 0.9)); }
  }
  const go = v.back ? -br : th; v.go = dead ? 0 : go * (v.hp < 260 ? 0.55 : 1) * (v.cut > 0 ? 0.15 : 1); v.brk = v.dead ? 1 : v.back ? th : br; v.hand = I.hand || v.dead ? 1 : 0; v.reverse = v.back; v.cut -= dt; v.drag = v.drag || K.power * (K.type === 'car' ? 690 : K.type === 'sled' ? 820 : 0) / K.top ** 3; const kick = I.boost ? 1.12 : 1; v.kick = kick;
  // gears only matter for the sound and a short pause between them
  const G = K.gears || 1, a = abs(sp), top = K.top * 1.04; if (G > 1 && !v.back) { const lim = (i) => top * ((i / G) ** 1.35 * 0.93 + 0.07); if (v.gear < G && a > lim(v.gear) * 0.97 && v.cut < -0.35 && v.contacts) { v.gear++; if (v.go > 0.2) v.cut = K.power > 300 ? 0.07 : 0.16; } else if (v.gear > 1 && a < lim(v.gear - 1) * 0.74) v.gear--; const r = a / lim(v.gear); v.rpm = lerp(v.rpm, clamp(Math.max(0.14, r + (v.spinUp || 0) * 0.35), 0, 1.05), 1 - Math.exp(-dt * 12)); } else v.rpm = lerp(v.rpm, clamp(0.14 + abs(v.go) * 0.42 + a / top * 0.5 + (v.contacts ? 0 : abs(v.go) * 0.3), 0, 1.1), 1 - Math.exp(-dt * (v.go > 0.1 ? 6 : 3.5))); if (dead) v.rpm = Math.max(0, v.rpm - dt * 1.5);
}

// ---- tyres -------------------------------------------------------------------------------------------------------------------------------------
function tyres(v, h) {
  const K = v.K, R = v.R, wl = v.wl, gp = v.gp, N = v.N, sp = v.vx * R[2] + v.vy * R[5] + v.vz * R[8], a = abs(sp), lx = R[0], lz = R[6], zf = wl[2], base = zf - wl[8], yawR = v.wx * R[1] + v.wy * R[4] + v.wz * R[7];
  // steering: the key asks for a slip angle, the wheels follow where the car really goes. That is all the counter steering anybody needs.
  const G0 = GROUND[gp[6]] || GROUND[0], mu0 = G0.mu * K.grip, vs = v.vx * lx + v.vy * R[3] + v.vz * lz + yawR * zf, drift = a > 2.5 && sp > 0 ? Math.atan2(vs, a) : 0, want = clamp(v.in.steer || 0, -1, 1), lock = K.steer, ease = smooth(4, 13, a), keep = lerp(0.94, 0.74, v.nerve), slow = want * lock * (1 - 0.35 * smooth(2, 9, a)), fast = want * (G0.peak * 1.18 + base * 0.55 * mu0 * g / Math.max(60, a * a)); const tgt = clamp(-lerp(slow, fast, ease) + drift * keep * smooth(2.5, 8, a), -lock * 1.05, lock * 1.05); v.steerA += clamp(tgt - v.steerA, -h * 6.5, h * 6.5);
  const P = K.power * 740 * v.kick, go = v.go, drv = K.drive; let F = go * Math.min(P / Math.max(a, 3.2), v.m * g * 1.25) * (1 - 0.6 * smooth(0.45, 0.9, abs(v.beta || 0)) * (drv === 'rear' ? 1 : 0.3)); if (go < 0) F = a > 11 && sp < 0 ? 0 : F * 0.6; if (go > 0 && a > K.top * 1.02) F = 0; const fs = drv === 'front' ? 1 : drv === 'rear' ? 0 : 0.46; v.pull = F; let spin = 0;
  const idle = (abs(go) < 0.05 ? 0.045 : 0) * v.m * g * smooth(0.3, 5, a), brk = v.brk * K.brake * v.m * g * 1.06, Nt = N[0] + N[1] + N[2] + N[3]; if (Nt <= 0) return;
  for (let i = 0; i < 4; i++) {
    const n = N[i]; if (n <= 0) { v.lat[i] = 0; continue; } const o = i * 8, front = i < 2, nx = gp[o + 3], ny = gp[o + 4], nz = gp[o + 5], G = GROUND[gp[o + 6]] || GROUND[0], deep = gp[o + 7], d = front ? v.steerA : 0, sd = Math.sin(d), cd = Math.cos(d); let fx = R[0] * sd + R[2] * cd, fy = R[3] * sd + R[5] * cd, fz = R[6] * sd + R[8] * cd; const fn = fx * nx + fy * ny + fz * nz; fx -= nx * fn; fy -= ny * fn; fz -= nz * fn; const l = 1 / (hyp(fx, fy, fz) || 1); fx *= l; fy *= l; fz *= l; const sx = ny * fz - nz * fy, sy = nz * fx - nx * fz, sz = nx * fy - ny * fx;
    const A = wl[i * 3], B = wl[i * 3 + 1], C = wl[i * 3 + 2], rx = R[0] * A + R[1] * B + R[2] * C - nx * K.R, ry = R[3] * A + R[4] * B + R[5] * C - ny * K.R, rz = R[6] * A + R[7] * B + R[8] * C - nz * K.R, ux = v.vx + v.wy * rz - v.wz * ry, uy = v.vy + v.wz * rx - v.wx * rz, uz = v.vz + v.wx * ry - v.wy * rx, vl = ux * fx + uy * fy + uz * fz, vt = ux * sx + uy * sy + uz * sz, mw = n / g;
    const mu = G.mu * K.grip * (deep > 0.3 ? 0.94 : 1), lim = mu * n; let D = F * (front ? fs / 2 : (1 - fs) / 2), bf = brk * (front ? 0.31 : 0.19) * (n / v.load[i]) ** 0.5 + idle * 0.25; if (v.hand && !front) bf += lim * 1.6;
    // traction control in sensible cars, a lot less of it in the corsa
    const al = Math.atan2(vt, abs(vl) + 0.4), x = abs(al) / G.peak, wild = v.nerve > 0.5, cap = lim * (v.hand ? 1.1 : lerp(wild ? 1.14 : 0.94, wild ? 0.66 : 0.5, smooth(0.2, 0.85, x) * smooth(2, 7, a))); let over = 0; if (abs(D) > cap) { over = (abs(D) - cap) / lim * (wild ? 1 : 0.5); D = Math.sign(D) * cap; } const deepR = deep * K_DEEP(K) * (0.14 + 0.21 * (1 - smooth(0.8, 9, a))) * (1 - 0.65 * v.pack), roll = (G.roll + deepR) * n; let X = D; const lock1 = v.hand && !front ? 1 : bf > lim * 1.02 ? 0.4 : 0; bf = Math.min(bf, lim * (lock1 ? G.slide : 0.96)); const res = bf + roll, stop = abs(vl) * mw / h * 0.9; if (abs(X) > res || abs(vl) > 0.25) X -= Math.sign(vl || X) * Math.min(res, abs(D) > 1 ? res : stop); else X = -Math.sign(vl) * Math.min(res, stop); X = clamp(X, -lim * 1.14, lim * 1.14);
    const cv = x < 1 ? x * (2 - x) : G.slide + (1 - G.slide) * Math.exp(-(x - 1) * 0.6), room = Math.max(lock1 === 1 ? 0.34 : front ? 0.42 : v.nerve > 0.5 ? 0.42 : 0.55, sqrt(Math.max(0, 1 - (X / lim) ** 2))); let Y = -Math.sign(vt) * Math.min(lim * cv * room, abs(vt) * mw / h * 0.75);
    v.lat[i] = vt; const slide = clamp((abs(vt) - 1.2) * 0.16 * smooth(0.9, 1.8, x) + (lock1 === 1 ? smooth(0.6, 5, abs(vl)) * 0.75 : lock1 ? smooth(3, 9, abs(vl)) * 0.35 : 0) + (over > 0 && a < 22 ? clamp(over * 0.7, 0, 0.8) * abs(go) : 0), 0, 1); if (slide > v.slip[i]) v.slip[i] = slide; if (over > 0.05) spin = Math.max(spin, over);
    const up = K.com * 0.42, hx = rx + R[1] * up, hy = ry + R[4] * up, hz = rz + R[7] * up, q = K.com * 0.12; force(hx, hy, hz, sx * Y, sy * Y, sz * Y); force(rx + R[1] * q, ry + R[4] * q, rz + R[7] * q, fx * X, fy * X, fz * X); v.om[i] = lock1 === 1 ? 0 : over > 0.05 && abs(go) > 0.1 ? vl / K.R + Math.sign(go) * Math.min(26, over * 14) : vl / K.R;
  }
  { // a slide stops growing at some angle, so a drift can be held with one key
    const vt = v.vx * lx + v.vy * R[3] + v.vz * lz, b = Math.atan2(vt, Math.max(sp, 0.5)), lim = v.hand ? 1.05 : lerp(0.34, 0.5, v.nerve); v.beta = b; if (sp > 1 && a + abs(vt) > 5 && b * yawR < 0) f.b -= Math.sign(yawR) * smooth(lim, lim + 0.45, abs(b)) * v.iy * (abs(yawR) * 6.5 + 0.8); }
  v.spinUp = spin; // stability: holds the tail in cars that are built for families
  if (!v.hand && a > 5 && sp > 0) { const ref = clamp(-want * lerp(0.6, 1, ease) * a / base * 0.5, -mu0 * g * 1.25 / a, mu0 * g * 1.25 / a), ex = yawR - clamp(yawR, Math.min(ref, 0) - 0.12, Math.max(ref, 0) + 0.12); f.b -= ex * v.iy * (1 - v.nerve) * 3.2; }
  if (v.deep > 0.4 && a < 1.6 && abs(go) > 0.3) v.pack = Math.min(1, v.pack + h * 0.3); else v.pack = Math.max(0, v.pack - h * a * 0.05);
}
const K_DEEP = (K) => K.deep ?? 1;

// ---- snowmobile and sleigh: skis carve, the track pushes. The bars ask for a turn rate, so it never weaves --------------------------------------------
function glide(v, h) {
  const K = v.K, R = v.R, I = v.in, con = v.contacts; if (!con) return; const nx = v.nx, ny = v.ny, nz = v.nz, m = v.m, c = con / 4, sleigh = K.type === 'sleigh'; let fx = R[2], fy = R[5], fz = R[8]; const fn = fx * nx + fy * ny + fz * nz; fx -= nx * fn; fy -= ny * fn; fz -= nz * fn; const l = 1 / (hyp(fx, fy, fz) || 1); fx *= l; fy *= l; fz *= l; const sx = ny * fz - nz * fy, sy = nz * fx - nx * fz, sz = nx * fy - ny * fx, vl = v.vx * fx + v.vy * fy + v.vz * fz, vt = v.vx * sx + v.vy * sy + v.vz * sz, a = abs(vl), G = GROUND[v.gp[22]] || GROUND[0], grip = G.sled, deep = v.deep;
  const want = clamp(I.steer || 0, -1, 1), rear = (v.N[2] > 0 ? 0.5 : 0) + (v.N[3] > 0 ? 0.5 : 0), skis = (v.N[0] > 0 ? 0.5 : 0) + (v.N[1] > 0 ? 0.5 : 0); v.steerA += clamp(-want * 0.42 - v.steerA, -h * 4, h * 4);
  // push
  let F = v.go * Math.min(K.power * 1000 * v.kick / Math.max(a, 2.5), m * g * (sleigh ? 0.34 : 0.98) * grip) * (sleigh ? 1 : rear); if (v.go < 0) F = vl < -5 ? 0 : F * 0.45; if (a > K.top * (I.boost ? 1.12 : 1) && F * vl > 0) F = 0; const free = abs(v.go) < 0.05 ? (sleigh ? 0.05 : 0.055) : 0, res = (v.brk * K.brake * grip + (v.hand ? 0.22 : 0) + free + G.roll + deep * (sleigh ? 0.06 : 0.035 + 0.13 * (1 - smooth(1, 9, a)))) * m * g; v.pull = F;
  let X = F * c; const stop = a * m / h * 0.9; if (abs(F) > res || a > 0.3) X -= Math.sign(vl) * Math.min(res, abs(F) > 1 ? res : stop); else X = -Math.sign(vl) * Math.min(res, stop);
  // hold sideways: less with the brake locked or full power in a tight turn, that is the drift
  const loose = v.hand ? 0.3 : 1 - 0.42 * abs(want) * Math.max(0, v.go) * smooth(6, 14, a), hold = (sleigh ? 8 : 13.5) * grip * loose * (v.hp > 200 ? 1 : 0.8), Y = -clamp(vt * 0.32 / h, -hold, hold) * m * c; const slide = clamp((abs(vt) - 1) * 0.16, 0, 1); for (let i = 2; i < 4; i++) v.slip[i] = Math.max(v.slip[i], slide, F > 0 && a < 7 ? 0.45 * v.go * (1 - a / 7) : 0); v.slip[0] = v.slip[1] = Math.max(v.slip[0], slide * 0.7, abs(want) * smooth(5, 16, a) * 0.5);
  const rx = nx * -K.com * 0.3, ry = ny * -K.com * 0.3, rz = nz * -K.com * 0.3; force(rx, ry, rz, fx * X, fy * X, fz * X); f.x += sx * Y; f.y += sy * Y; f.z += sz * Y;
  const alat = (sleigh ? 4 : 11.5) * lerp(0.6, 1, grip) * (v.hand ? 1.6 : 1) * (1 + 0.25 * abs(want) * Math.max(0, v.go)), max = Math.min(sleigh ? 0.75 : v.hand ? 3 : 2.35, alat / Math.max(a, 3)), beta = Math.atan2(vt, Math.max(a, 1)) * Math.sign(-want || 1), wide = v.hand ? 0.85 : 0.2, rate = -want * max * clamp(a / 2.2, 0, 1) * (vl < -0.4 ? -1 : 1) * (1 - smooth(wide, wide + 0.4, -beta)), yawR = v.wx * R[1] + v.wy * R[4] + v.wz * R[7], k = (rate - yawR) * Math.min(1 / h, (sleigh ? 4 : 10.5) * Math.max(skis, 0.25)); f.a += nx * k * v.iy; f.b += ny * k * v.iy; f.c += nz * k * v.iy; v.turn = yawR;
  // stays on its feet: the rider's weight keeps it square to the slope
  const tx = R[4] * nz - R[7] * ny, ty = R[7] * nx - R[1] * nz, tz = R[1] * ny - R[4] * nx, st = v.iz * (sleigh ? 60 : 34), wn = v.wx * nx + v.wy * ny + v.wz * nz; f.a += tx * st - (v.wx - wn * nx) * v.iz * 5; f.b += ty * st - (v.wy - wn * ny) * v.iz * 5; f.c += tz * st - (v.wz - wn * nz) * v.iz * 5; for (let i = 0; i < 4; i++) { v.lat[i] = vt; v.om[i] = vl; } v.over = abs(v.go) > 0.4 && a < 6 ? (1 - a / 6) * v.go * 7 : 0;
}
// ---- groomer: two tracks, goes up anything ---------------------------------------------------------------------------------------------------------
function crawl(v, h) {
  const K = v.K, R = v.R, I = v.in, con = v.contacts; if (!con) return; const nx = v.nx, ny = v.ny, nz = v.nz, m = v.m, c = con / 4; let fx = R[2], fy = R[5], fz = R[8]; const fn = fx * nx + fy * ny + fz * nz; fx -= nx * fn; fy -= ny * fn; fz -= nz * fn; const l = 1 / (hyp(fx, fy, fz) || 1); fx *= l; fy *= l; fz *= l; const sx = ny * fz - nz * fy, sy = nz * fx - nx * fz, sz = nx * fy - ny * fx, vl = v.vx * fx + v.vy * fy + v.vz * fz, vt = v.vx * sx + v.vy * sy + v.vz * sz, G = GROUND[v.gp[22]] || GROUND[0], want = clamp(I.steer || 0, -1, 1);
  const tgt = (v.hand && !v.driver) || v.brk > 0.1 ? 0 : v.go * K.top * (v.go < 0 ? 0.55 : I.boost ? 1.15 : 1), lim = m * g * 1.45 * lerp(0.8, 1, G.sled) * c, X = clamp((tgt - vl) * m * 3.2 + m * g * fy, -lim, lim), Y = clamp(-vt * m * 9 + m * g * sy, -lim, lim); force(-R[1] * 0.3, -R[4] * 0.3, -R[7] * 0.3, fx * X, fy * X, fz * X); f.x += sx * Y; f.y += sy * Y; f.z += sz * Y; const yawR = v.wx * R[1] + v.wy * R[4] + v.wz * R[7], rate = -want * (v.engineOn && !v.dead ? 0.62 : 0) * (vl < -0.4 ? -1 : 1), k = (rate - yawR) * 5 * v.iy; f.a += nx * k; f.b += ny * k; f.c += nz * k; v.pull = X; v.turn = yawR; v.steerA = -want; for (let i = 0; i < 4; i++) { v.lat[i] = vt; v.om[i] = vl; } void h;
}

// ---- in the air, on the side, on the roof -----------------------------------------------------------------------------------------------------------
function rub(v, h) { // a wreck on its belly slides until it stops
  const n = v.N[0] + v.N[1] + v.N[2] + v.N[3], sp = hyp(v.vx, v.vz); if (!n || sp < 1e-3) return; const F = Math.min(0.45 * n, sp * v.m / h * 0.9) / sp; f.x -= v.vx * F; f.z -= v.vz * F; f.b -= v.wy * v.iy * 1.6;
}
function airborne(v, h) {
  const R = v.R, I = v.in, sled = v.K.type === 'sled'; if (!v.driver && !sled) return; // gas lifts the nose, brake drops it, the rest levels out along the flight
  const sp = hyp(v.vx, v.vy, v.vz), wantP = sled ? clamp(-v.vy / Math.max(6, sp) * 0.75, -0.6, 0.75) : clamp(-v.vy / Math.max(8, sp) * 0.4, -0.3, 0.4), pitch = -Math.asin(clamp(R[5], -1, 1)), roll = Math.asin(clamp(-R[3], -1, 1)), ip = sled ? ((I.brake || 0) - (I.throttle || 0) * 0.55) * 1.5 : 0, lp = v.wx * R[0] + v.wy * R[3] + v.wz * R[6], lr = v.wx * R[2] + v.wy * R[5] + v.wz * R[8], kp = sled ? 7 : 2.2, kr = sled ? 11 : 3, tp = ((wantP + ip * 0.3 - pitch) * kp - lp * (sled ? 3.4 : 1.1)) * v.ix, tr = (roll * kr - lr * (sled ? 3.6 : 1)) * v.iz; f.a += R[0] * tp + R[2] * tr; f.b += R[3] * tp + R[5] * tr; f.c += R[6] * tp + R[8] * tr; if (sled) f.b += (-(I.steer || 0) * 0.9 - v.wy) * v.iy * 1.6; void h;
}
const C8 = [[1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0.78, 1, 0.25], [-0.78, 1, 0.25], [0.78, 1, -0.7], [-0.78, 1, -0.7]];
function corners(v, h) {
  const K = v.K, R = v.R, gp = v.gp, hx = K.wid * 0.46, hz = K.len * 0.47, lo = (K.belly ?? K.R * 0.75) - K.com, hi = K.hgt * 0.97 - K.com; for (const [a, b, c] of C8) {
    const A = a * hx, B = b ? hi : lo, C = (K.type === 'heli' ? (c > 0 ? 2.1 : -5.5) : c * hz) - v.cz, rx = R[0] * A + R[1] * B + R[2] * C, ry = R[3] * A + R[4] * B + R[5] * C, rz = R[6] * A + R[7] * B + R[8] * C, i = (c > 0 ? 0 : 2) + (a > 0 ? 0 : 1), o = i * 8, nx = gp[o + 3], ny = gp[o + 4], nz = gp[o + 5], d = (gp[o] - v.px - rx) * nx + (gp[o + 1] - v.py - ry) * ny + (gp[o + 2] - v.pz - rz) * nz; if (d <= 0 || d > 3) continue;
    const ux = v.vx + v.wy * rz - v.wz * ry, uy = v.vy + v.wz * rx - v.wx * rz, uz = v.vz + v.wx * ry - v.wy * rx, vn = ux * nx + uy * ny + uz * nz; const e = Math.min(d, 0.3) * 0.12; v.px += nx * e; v.py += ny * e; v.pz += nz * e; if (vn >= 0) continue; const j = -vn * (vn < -2 ? 1.12 : 1) / mass(v, rx, ry, rz, nx, ny, nz); let tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz; const tl = hyp(tx, ty, tz); let jt = 0; if (tl > 1e-4) { tx /= tl; ty /= tl; tz /= tl; const mu = gp[o + 6] === SURF.ICE ? 0.12 : gp[o + 6] === SURF.ROAD ? 0.5 : 0.3; jt = -Math.min(tl / mass(v, rx, ry, rz, tx, ty, tz), mu * j); }
    push(v, rx, ry, rz, nx * j + tx * jt, ny * j + ty * jt, nz * j + tz * jt); if (-vn > 2.2) v.bodyHit?.(-vn, A, B + K.com, C + v.cz, b > 0); v.scrape = Math.max(v.scrape || 0, clamp(tl * 0.08, 0, 1)); } void h;
}
/** 1 / effective mass at an offset along a direction. */
export function mass(v, rx, ry, rz, nx, ny, nz) { const R = v.R, ax = ry * nz - rz * ny, ay = rz * nx - rx * nz, az = rx * ny - ry * nx, a = (R[0] * ax + R[3] * ay + R[6] * az), b = (R[1] * ax + R[4] * ay + R[7] * az), c = (R[2] * ax + R[5] * ay + R[8] * az); return 1 / v.m + a * a / v.ix + b * b / v.iy + c * c / v.iz; }
export function push(v, rx, ry, rz, x, y, z) { const R = v.R, tx = ry * z - rz * y, ty = rz * x - rx * z, tz = rx * y - ry * x, a = (R[0] * tx + R[3] * ty + R[6] * tz) / v.ix, b = (R[1] * tx + R[4] * ty + R[7] * tz) / v.iy, c = (R[2] * tx + R[5] * ty + R[8] * tz) / v.iz; v.vx += x / v.m; v.vy += y / v.m; v.vz += z / v.m; v.wx += R[0] * a + R[1] * b + R[2] * c; v.wy += R[3] * a + R[4] * b + R[5] * c; v.wz += R[6] * a + R[7] * b + R[8] * c; }
// puts it back on its wheels after a moment
function right(v, dt, world) {
  const up = v.R[4], sp = hyp(v.vx, v.vy, v.vz); if (v.flip > 0) { v.flip -= dt; const k = Math.min(1, dt * 5), y = v.yaw; const q = v.q, a = y / 2, s = Math.sin(a), c = Math.cos(a), d = q[1] * s + q[3] * c < 0 ? -1 : 1; q[0] += (0 - q[0]) * k; q[2] += (0 - q[2]) * k; q[1] += (s * d - q[1]) * k; q[3] += (c * d - q[3]) * k; const l = 1 / hyp(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) q[i] *= l; rotOf(q, v.R); v.wx = v.wy = v.wz = 0; const gy = world.topAt(v.x, v.z, v.y + 1, 0.6) + v.K.com + 0.15 + Math.max(0, 1 - v.R[4]) * v.K.wid * 0.4; v.py = lerp(v.py, gy, k); v.vx *= 1 - k; v.vz *= 1 - k; v.vy = 0; publish(v); if (v.R[4] > 0.98) v.flip = 0; return; }
  if (up < (v.contacts > 1 ? 0.45 : 0.62) && sp < 1.6) { v.flipT = (v.flipT || 0) + dt; if (v.flipT > (v.driver ? 1.1 : 4) && !v.dead) { v.flip = 1.4; v.flipT = 0; } } else v.flipT = 0;
}
function wheels(v, dt) { // for the eyes: rolling, spinning, locked
  const K = v.K; if (K.type === 'car') for (let i = 0; i < 4; i++) { if (v.N[i] <= 0) v.om[i] += (abs(v.go) > 0.05 && (K.drive === 'all' || (K.drive === 'front') === (i < 2)) ? v.go * 60 : 0) * dt - v.om[i] * dt * (v.brk > 0.1 || (v.hand && i > 1) ? 8 : 0.4); v.spin[i] = (v.spin[i] + v.om[i] * dt) % (Math.PI * 2); } else { const w = v.contacts ? v.speed : v.go * 14, o = K.type === 'sled' ? (v.over || 0) + (v.contacts ? 0 : v.go * 6) : 0, t = K.type === 'crawler' ? (v.turn || 0) * K.track[0] : 0; v.phaseL += (w + o - t) * dt; v.phaseR += (w + o + t) * dt; }
}
