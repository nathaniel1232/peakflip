// Walking, running and standing. A footstep planner owns the feet: a planted foot is fixed in the WORLD until it lifts, so
// nothing slides, and the cycle advances by distance travelled. The body on top follows five hand-tuned gaits
// (stroll, walk, jog, run, sprint) blended by speed, plus lean from real acceleration, slopes, deep snow, crouch and drink.
import { D, J, SGN, V, SW, WQ, WP, FN, HIP_Y, ANKLE_Z, LEG_MAX, trunk, armSwing, armChestSW, wrist, fingers, footRoll, roll, setFoot, limitLeg, qeuler, qmul, rot } from './pose.js';
import { headBody } from './motion-bake.js';
import { clamp, sat, lerp, smooth, damp, wrapAngle, noise2, hash2 } from '../core/math.js';

const TAU = Math.PI * 2;
// ---- gait table ------------------------------------------------------------------------------------------------------
// v speed, L stride (two steps), duty share of the cycle on the ground, reach how far ahead of the hips a foot lands,
// drop hips below standing, bob, bobP phase, sway to the standing leg, pY / pR pelvis turn and tilt, cY chest counter turn, lean,
// aF / aB arm swing forward / back, e0 elbow, eA extra bend in front, aO arms away from the body, aI forearm across, w half step width, toe out
const G_ = [
  { v: 0.75, L: 1.08, duty: 0.66, reach: 0.272, drop: 0.011, bob: 0.008, bobP: 0.07, sway: 0.026, pY: 3.5, pR: 3.2, cY: 3, lean: 1.5, aF: 13, aB: 11, e0: 12, eA: 7, aO: 7, aI: 6, w: 0.068, toe: 8 },
  { v: 1.5, L: 1.5, duty: 0.615, reach: 0.368, drop: 0.019, bob: 0.0145, bobP: 0.06, sway: 0.023, pY: 6.5, pR: 4.4, cY: 5.5, lean: 3, aF: 25, aB: 21, e0: 14, eA: 15, aO: 6, aI: 14, w: 0.055, toe: 6 },
  { v: 2.8, L: 2.12, duty: 0.372, reach: 0.267, drop: 0.029, bob: 0.044, bobP: 0.231, sway: 0.014, pY: 7, pR: 5, cY: 8, lean: 8, aF: 25, aB: 36, e0: 80, eA: 16, aO: 10, aI: 26, w: 0.046, toe: 4 },
  { v: 4.6, L: 3.0, duty: 0.312, reach: 0.365, drop: 0, bob: 0.033, bobP: 0.231, sway: 0.012, pY: 9, pR: 5.5, cY: 10, lean: 14, aF: 36, aB: 50, e0: 84, eA: 22, aO: 9, aI: 27, w: 0.036, toe: 3 },
  { v: 7.2, L: 4.05, duty: 0.223, reach: 0.349, drop: 0.023, bob: 0.012, bobP: 0.128, sway: 0.009, pY: 11, pR: 5, cY: 11, lean: 21, aF: 54, aB: 62, e0: 82, eA: 30, aO: 8, aI: 22, w: 0.03, toe: 2 },
];
const DEG = new Set(['pY', 'pR', 'cY', 'lean', 'aF', 'aB', 'e0', 'eA', 'aO', 'aI', 'toe']);
const NAMES = Object.keys(G_[0]), NG = NAMES.length, GI = Object.fromEntries(NAMES.map((n, i) => [n, i])), GT = G_.map((g) => Float64Array.from(NAMES.map((n) => (DEG.has(n) ? g[n] * D : g[n]))));
const g = new Float64Array(NG); // blended gait of the person being solved
// curves over the swing (from lift to landing) and the stance (from landing to lift), 9 knots each
const pre = (rows, k = 1) => rows.map((r) => { const o = new Float64Array(34); for (let i = 0; i <= 32; i++) { const x = i / 4, a = Math.min(7, Math.floor(x)), f = x - a, p0 = r[Math.max(0, a - 1)], p1 = r[a], p2 = r[a + 1], p3 = r[Math.min(8, a + 2)]; o[i] = k * 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); } o[33] = o[32]; return o; });
const PITCH = pre([[60, 60, 42, 22, 6, -5, -12, -14, -12], [76, 75, 55, 30, 8, -7, -17, -21, -18], [66, 84, 88, 70, 42, 16, 0, -8, -9], [73, 100, 112, 100, 68, 34, 10, -4, -5], [78, 112, 126, 112, 75, 38, 15, 8, 7]], D);
const CLEAR = pre([[0, 0.006, 0.02, 0.026, 0.02, 0.014, 0.016, 0.014, 0], [0, 0.01, 0.028, 0.034, 0.026, 0.019, 0.022, 0.02, 0], [0, 0.04, 0.076, 0.095, 0.096, 0.086, 0.069, 0.044, 0], [0, 0.07, 0.125, 0.157, 0.159, 0.139, 0.105, 0.064, 0], [0, 0.097, 0.184, 0.242, 0.261, 0.241, 0.191, 0.123, 0]]);
// where the swinging foot is between lift (0) and landing (1), seen from the hips: a little past the landing spot, then back to meet the ground
const HANG = [[0, 0.027, 0.159, 0.352, 0.561, 0.754, 0.917, 1.004, 1], [0, 0.011, 0.136, 0.334, 0.557, 0.771, 0.945, 1.021, 1], [0, 0.069, 0.199, 0.365, 0.55, 0.731, 0.887, 1.01, 1], [0, -0.008, 0.152, 0.344, 0.556, 0.747, 0.901, 1.011, 1], [0, -0.073, 0.074, 0.323, 0.591, 0.84, 1.007, 1.101, 1]];
const PATH = pre(HANG.map((r, i) => r.map((h, k) => G_[i].duty * h + (1 - G_[i].duty) * k / 8)));
const STAND_P = pre([[-12, -1, 0, 0, 0, 2, 12, 32, 60], [-18, -2, 0, 0, 0, 5, 20, 45, 76], [-9, 0, 0, 0, 4, 14, 30, 48, 66], [-5, 0, 0, 2, 10, 24, 40, 57, 73], [7, 3, 2, 8, 20, 36, 52, 66, 78]], D);
const curve = (T, i, f, u) => { const x = sat(u) * 32, a = x | 0, k = x - a, A = T[i], B = T[i + 1]; return (A[a] * (1 - k) + A[a + 1] * k) * (1 - f) + (B[a] * (1 - k) + B[a + 1] * k) * f; };

class Foot { constructor() { this.x = this.y = this.z = this.yaw = 0; this.nx = this.nz = 0; this.ny = 1; this.swing = false; this.u = 0; this.dur = 0.3; this.fx = this.fy = this.fz = this.fyaw = this.fp = 0; this.tx = this.ty = this.tz = this.tyaw = 0; this.tnx = this.tnz = 0; this.tny = 1; this.pitch = 0; this.pk = 0.16; this.lift = 0; this.cx = this.cy = this.cz = this.cyaw = 0; this.cnx = this.cnz = 0; this.cny = 1; this.age = 0; this.phase = false; this.down = 1; this.err = 0; this.jolt = false; this.ox = this.oy = this.oz = this.ou = this.oa = this.op = 0; this.hop = 1; this.cut = 0; this.tk = 1; this.need = 0; this.mx = this.mz = 0; this.mt = 0; this.ws = 0; this.extra = this.early = false; this.gx = this.gy = this.gz = 0; } }

/** What a foot remembers about the world: places and directions. */
const CARRY = [['x', 'y', 'z'], ['fx', 'fy', 'fz'], ['tx', 'ty', 'tz'], ['cx', 'cy', 'cz'], ['gx', 'gy', 'gz']], TURN = [['nx', 'ny', 'nz'], ['tnx', 'tny', 'tnz'], ['cnx', 'cny', 'cnz'], ['ox', 'oy', 'oz']], MV = new Float64Array(9), CUT = 14, SWIFT = 0.22, SLOWEST = 0.55, DIP = 0.09, YT = 0.05; // a swing takes no less and no more than this (s); how far the hips may sink for a boot left behind (m)

export class Walk {
  constructor(seed = 1, look = {}) {
    const h = (k) => hash2(seed, k, 7); this.seed = seed; this.ph = h(1); this.w = 0; this.moving = false; this.speed = 0; this.vx = this.vz = this.ax = this.az = this.yr = 0; this.ft = [new Foot(), new Foot()]; this.first = true; this.px = this.pz = this.pyaw = 0; this.yaw = 0; this.yv = 0; this.goal = 0; this.vyL = 0; this.kn = [-1, -1]; this.ux = this.uz = 0; this.gs = 0; this.airW = 0; this.slope = 0; this.gn = { nx: 0, ny: 1, nz: 0, y: 0, surface: 1 }; this.gt = 0; this.legYaw = 0; this.back = 0; this.late = 0; this.hurry = 0; this.slip = 0; this.py = 0; this.air = 0; this.land = 0; this.landV = 0; this.vyMax = 0; this.shift = 0; this.shiftTo = h(2) < 0.5 ? 1 : -1; this.shiftT = 1 + h(3) * 5; this.t = h(4) * 40; this.sink = 0; this.drop = 0; this.crouch = 0; this.stepSide = 0; this.i = 0; this.f = 0; this.brake = 0; this.L = 1.2; this.duty = 0.6; this.reach = 0.3; this.on = { step: null, skid: null }; this.fl = null; this.fm = null; this.raw = this.dec = this.halt = this.left = this.pho = this.yp = 0; this.stood = 9;
    // drink: a slow stagger that the feet have to catch
    this.dx = this.dz = this.dvx = this.dvz = 0; this.dT = 0; this.dGx = this.dGz = 0; this.dOx = this.dOz = 0; this.tip = 0; this.tA = 0; this.tdx = this.tdz = 0; this.lx = this.lz = this.lvx = this.lvz = 0; this.jx = [0, 0]; this.jz = [0, 0];
    this.restyle(look);
  }
  /** Personal way of moving, so a crowd does not march in step. */
  restyle(look = {}) { const h = (k) => hash2(this.seed, k, 11) * 2 - 1, f = look.sex === 'f' ? 1 : 0, age = look.age ?? 0.35, b = look.build ?? 0.5; this.st = { L: 1 + h(1) * 0.06 - age * 0.05 - f * 0.03, arm: 1 + h(2) * 0.3 - age * 0.2, sway: 1 + f * 0.55 + b * 0.3 + h(3) * 0.2, pr: 1 + f * 0.5 + h(4) * 0.2, bob: 1 + h(5) * 0.25, lean: h(6) * 2.2 * D + age * 4 * D, w: 1 + b * 0.35 - f * 0.35 + h(7) * 0.15, toe: h(8) * 5 * D - f * 3 * D, head: h(9) * 2.5 * D + age * 3 * D, out: b * 5 * D - f * 1.5 * D, turnT: h(10), lead: h(11) * 0.05, elbow: h(12) * 6 * D }; }

  /** Put both feet under the body at once (spawn, teleport). */
  plant(c, world) { if (world && !this.fl) this._under(c, world); this.sink = this._depth(c, this.gn.surface, this.gn.firm); this.yaw = this.goal = c.yaw; this.yv = 0; this.airW = 0; this.kn[0] = this.kn[1] = -1; for (let s = 0; s < 2; s++) { const f = this.ft[s]; this._home(c, s, f, 0); f.x = f.tx; f.z = f.tz; f.yaw = f.tyaw; f.swing = false; f.pitch = 0; f.lift = 0; f.down = 1; this._ground(c, world, f, true); f.y = f.ty; f.nx = f.tnx; f.ny = f.tny; f.nz = f.tnz; f.cx = f.x; f.cy = f.y; f.cz = f.z; f.cyaw = f.yaw; f.cnx = f.nx; f.cny = f.ny; f.cnz = f.nz; } this.px = c.pos.x; this.py = c.pos.y; this.pz = c.pos.z; this.pyaw = c.yaw; this.vx = this.vz = this.ax = this.az = this.yr = this.yp = 0; this.gs = 0; this.ux = this.uz = 0; this.w = 0; this.moving = false; this.first = false; this.dx = this.dz = 0; }
  /** The ground under the body, and how deep boots go into it. */
  _under(c, world) { const o = world.groundAt(c.pos.x, c.pos.z, c.pos.y, 0.5, GO), n = this.gn; n.nx = o.nx; n.ny = o.ny; n.nz = o.nz; n.y = o.y; n.surface = o.surface; n.firm = this._firm(world, o, c.pos.x, c.pos.z); if (n.firm === 2) n.surface = 3; }
  /** Paving and trodden paths carry a boot; they lie two fingers above the ground that the game reckons with. */
  _firm(world, o, x, z) { return o.patch ? 0 : o.surface === 3 ? 2 : o.surface === 0 ? world.firmAt?.(x, z) || 0 : 0; }
  _depth(c, surface, firm) { return !c.foot.grounded ? 0 : firm ? -0.02 : surface === 0 ? c.sink ?? 0.15 : 0; }
  _home(c, s, f, lead) { const k = SGN[s], yaw = this.yaw + lead, w = 0.112 * (0.6 + 0.4 * this.st.w) * (1 + this.crouch * 0.5), z = k * this.st.lead + (this.crouch > 0.3 ? k * 0.12 * this.crouch : 0), sy = Math.sin(yaw), cy = Math.cos(yaw), h = c.scale; f.tx = c.pos.x + this.dx + (cy * w * k + sy * z) * h; f.tz = c.pos.z + this.dz + (-sy * w * k + cy * z) * h; f.tyaw = yaw + k * (10 * D + this.st.toe); }
  _ground(c, world, f, exact) { // height and normal where a foot will land
    if (exact && world && !this.fl) { const o = world.groundAt(f.tx, f.tz, c.pos.y, 0.5, GO); f.ty = o.y - this._depth(c, o.surface, this._firm(world, o, f.tx, f.tz)); f.tnx = o.nx; f.tny = o.ny; f.tnz = o.nz; const n = this.gn, y = c.pos.y - (n.nx * (f.tx - c.pos.x) + n.nz * (f.tz - c.pos.z)) / Math.max(0.3, n.ny) - this.sink, e = f.ty - y; if (Math.abs(e) > 0.55) { f.ty = y; f.tnx = n.nx; f.tny = n.ny; f.tnz = n.nz; } } // a hole or a wall: step where the slope would go on
    else { const n = this.gn; f.ty = c.pos.y - (n.nx * (f.tx - c.pos.x) + n.nz * (f.tz - c.pos.z)) / Math.max(0.3, n.ny) - this.sink; f.tnx = n.nx; f.tny = n.ny; f.tnz = n.nz; }
    f.gx = f.tx; f.gy = f.ty; f.gz = f.tz;
  }
  _slide(f) { f.ty = f.gy - (f.tnx * (f.tx - f.gx) + f.tnz * (f.tz - f.gz)) / Math.max(0.35, f.tny); } // between two samples: along the plane of the last one

  /** On a floor that moves (cabin of a lift): what the feet remember goes along with it, and walking is measured against it. m = its matrix. */
  _float(c, m) {
    const o = this.fm || (this.fm = new Float64Array(16)), n = this.gn;
    if (this.fl === m) {
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) MV[r * 3 + k] = m[r] * o[k] + m[r + 4] * o[k + 4] + m[r + 8] * o[k + 8]; const dy = wrapAngle(Math.atan2(m[8], m[10]) - Math.atan2(o[8], o[10])), px = this.px - o[12], py = this.py - o[13], pz = this.pz - o[14];
      this.px = MV[0] * px + MV[1] * py + MV[2] * pz + m[12]; this.pz = MV[6] * px + MV[7] * py + MV[8] * pz + m[14]; this.pyaw += dy; this.yaw += dy; this.goal += dy;
      for (let s = 0; s < 2; s++) {
        const f = this.ft[s]; for (const K of CARRY) { const x = f[K[0]] - o[12], y = f[K[1]] - o[13], z = f[K[2]] - o[14]; f[K[0]] = MV[0] * x + MV[1] * y + MV[2] * z + m[12]; f[K[1]] = MV[3] * x + MV[4] * y + MV[5] * z + m[13]; f[K[2]] = MV[6] * x + MV[7] * y + MV[8] * z + m[14]; }
        for (const K of TURN) { const x = f[K[0]], y = f[K[1]], z = f[K[2]]; f[K[0]] = MV[0] * x + MV[1] * y + MV[2] * z; f[K[1]] = MV[3] * x + MV[4] * y + MV[5] * z; f[K[2]] = MV[6] * x + MV[7] * y + MV[8] * z; } f.yaw += dy; f.fyaw += dy; f.tyaw += dy; f.cyaw += dy;
      }
    } else { this.fl = m; this.sink = 0; }
    for (let i = 0; i < 16; i++) o[i] = m[i]; const l = Math.hypot(m[4], m[5], m[6]) || 1; n.nx = m[4] / l; n.ny = m[5] / l; n.nz = m[6] / l; n.y = c.pos.y; n.surface = 6;
  }

  /** Advance the feet. lod 0 = exact ground under every step. floor = matrix of a moving floor or null. */
  step(c, dt, world, lod, floor = null) {
    if (dt <= 0) return; if (floor) this._float(c, floor); else if (this.fl) { this.fl = null; this.gt = 0; }
    const F = c.foot, H = c.scale, cold = this.first && F.grounded && (floor ? F.speed : Math.hypot(c.vel.x, c.vel.z)) > 0.4; if (this.first) this.plant(c, world); // cold: comes into view in the middle of a walk
    let mx = c.pos.x - this.px, mz = c.pos.z - this.pz; if (mx * mx + mz * mz > 9) { this.plant(c, world); mx = mz = 0; }
    const dyaw = wrapAngle(c.yaw - this.pyaw); this.px = c.pos.x; this.py = c.pos.y; this.pz = c.pos.z; this.pyaw = c.yaw; const k = 1 - Math.exp(-dt / 0.06), cap = Math.min(1, (Math.hypot(c.vel.x, c.vel.z) + 3) / Math.max(1e-6, Math.hypot(mx, mz) / dt)), vx = mx / dt * cap, vz = mz / dt * cap, ovx = this.vx, ovz = this.vz; this.vx += (vx - this.vx) * k; this.vz += (vz - this.vz) * k; const ka = 1 - Math.exp(-dt / 0.13); const raw = Math.hypot(vx, vz) / H; this.dec += ((this.raw - raw) / dt - this.dec) * (1 - Math.exp(-dt / 0.035)); this.raw = raw; { const T = this.dec > 0.5 ? raw / this.dec : 9; this.halt = smooth(0.36, 0.2, T) * (1 - smooth(1.2, 3.2, Math.max(Math.abs(this.yr), Math.abs(dyaw) / dt))); this.left = raw * T * 0.85; } this.ax += ((this.vx - ovx) / dt - this.ax) * ka; this.az += ((this.vz - ovz) / dt - this.az) * ka; this.yr += (clamp(dyaw / dt, -10, 10) - this.yr) * (1 - Math.exp(-dt / 0.08)); this.yp += (this.yr - this.yp) * (1 - Math.exp(-dt / YT)); this.goal += dyaw; { const O = 24, to = this.goal + this.yr * 1.5 / O, x = this.yaw - to, q = (this.yv + O * x) * dt, e = Math.exp(-O * dt); this.yaw = to + (x + q) * e; this.yv = (this.yv - O * q) * e; } this.t += dt; this.pho *= Math.exp(-dt * 7); this._pivot(c, world, lod); if (cold) { this.vx = floor ? Math.sin(c.yaw) * F.speed : c.vel.x; this.vz = floor ? Math.cos(c.yaw) * F.speed : c.vel.z; this.ax = this.az = 0; }
    // the ground under the body
    this.gt -= dt; if (this.gt <= 0 && world && !floor) { this.gt = lod === 0 ? 0.05 : 0.3; this._under(c, world); }
    this.sink = damp(this.sink, this._depth(c, this.gn.surface, this.gn.firm), 5, dt); this.crouch = damp(this.crouch, sat(F.crouch || 0), 9, dt);
    const drunk = sat(F.drunk || 0); this._stagger(c, dt, drunk);
    const bvx = this.vx + this.dvx, bvz = this.vz + this.dvz, speed = this.speed = Math.hypot(bvx, bvz) / H, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), vf = (bvx * sy + bvz * cy) / H, vs = (bvx * cy - bvz * sy) / H;
    if (!F.grounded) { this._airborne(c, dt); return; } if (this.air > 0) { this.land = Math.min(1, Math.max(this.land, (Math.abs(this.vyMax) - 1.6) / 7)); this.landV = 0; this.vyMax = 0; this._replant(c, world, lod); } this.air = 0; this.land = Math.max(0, this.land - dt * 2.6);
    this.slope = damp(this.slope, speed > 0.2 ? -(this.gn.nx * bvx + this.gn.nz * bvz) / (Math.max(0.35, this.gn.ny) * speed * H) : 0, cold ? 1e3 : 6, dt); if (cold) this.gs = speed;
    const slips = F.sliding && speed > 0.9 ? 1 : 0; this.slip = damp(this.slip, slips, slips ? 9 : 5, dt); if (slips) { this._skid(c, dt, world, lod, mx, mz, Math.atan2(vs, vf)); return; }
    // which way the legs face when moving sideways or backwards
    const dir = speed > 0.08 ? Math.atan2(vs, vf) : 0, bk = Math.abs(dir) > 1.85 && speed > 0.15 ? 1 : 0; this.back = damp(this.back, bk, 8, dt); const rel = bk ? wrapAngle(dir + Math.PI) : dir; this.legYaw = damp(this.legYaw, speed > 0.2 ? clamp(rel, -1.25, 1.25) * 0.68 : 0, 7, dt);
    // gait for this speed
    const gs = this.gs += clamp(speed - this.gs, -24 * dt, 18 * dt); let i = 0; while (i < 3 && gs > GT[i + 1][GI.v]) i++; const f = clamp((gs - GT[i][GI.v]) / (GT[i + 1][GI.v] - GT[i][GI.v]), 0, 1); this.i = i; this.f = f; for (let n = 0; n < NG; n++) g[n] = GT[i][n] + (GT[i + 1][n] - GT[i][n]) * f;
    const slow = gs < GT[0][GI.v] ? 0.62 + 0.38 * gs / GT[0][GI.v] : 1, up = Math.abs(this.slope), side = Math.abs(Math.sin(rel)); let L = g[GI.L] * slow * this.st.L * (1 - 0.3 * Math.min(1, up * 1.6)) * (1 - 0.35 * smooth(0.7, 1.3, up)) * (1 - 0.28 * this.crouch) * (1 - 0.18 * (Math.max(0, this.sink) / 0.15)) * (1 - 0.25 * this.back) * (1 - 0.3 * side) * (1 - 0.12 * drunk); const duty = g[GI.duty] + 0.05 * this.crouch * (g[GI.duty] < 0.5 ? 1 : 0), brake = this.brake = damp(this.brake, clamp(-(this.ax * bvx + this.az * bvz) / Math.max(0.6, speed * H) / H - 1.2, 0, 7) / 7, 14, dt), reach = g[GI.reach] * (L / g[GI.L]) + brake * 0.2 + clamp(this.slope, -0.7, 0.7) * 0.16 + this.back * 0.07; // uphill further ahead, downhill closer
    this.L = L; this.duty = duty; this.reach = reach; if (cold) this._replant(c, world, lod, true);
    const was = this.moving; { const end = this.halt > 0.5 && this.left < 0.09; this.moving = was ? speed > 0.13 && !end : speed > 0.26 && !end; this.stood = this.moving ? 0 : this.stood + dt; } this.w = damp(this.w, this.moving ? smooth(0.1, 0.75, speed) : 0, this.moving ? 9 : 6, dt); const A = this.ft[0], B = this.ft[1]; if (this.moving !== was) for (let s = 0; s < 2; s++) { const f = this.ft[s]; if (!this.moving && f.swing && f.phase) this._settle(f); else f.jolt = f.swing; }
    if (this.moving && !was) { // first step: take over a foot already in the air, otherwise the one that is further behind
      const s = A.swing ? 0 : B.swing ? 1 : ((A.x - B.x) * bvx + (A.z - B.z) * bvz > 0.02 ? 1 : (B.x - A.x) * bvx + (B.z - A.z) * bvz > 0.02 ? 0 : vs > 0.1 ? 0 : vs < -0.1 ? 1 : this.seed & 1), ft = this.ft[s], u = ft.swing ? ft.u : 0; const p = Math.max(duty + u * (1 - duty) + 1e-4, 0.62) - (s ? 0.5 : 0); this._phase(p - Math.floor(p)); }
    { const tx = bvx / Math.max(1e-3, speed * H), tz = bvz / Math.max(1e-3, speed * H), ex = tx - this.ux, ez = tz - this.uz, e = Math.hypot(ex, ez), m = 9 * dt; if (!was || e <= m) { this.ux = tx; this.uz = tz; } else { this.ux += ex / e * m; this.uz += ez / e * m; } }
    if (this.moving) this.ph += Math.max(speed / L, A.swing || B.swing ? (1 - duty) / (0.46 - 0.16 * this.halt) : 0) * (1 + 4 * this.late + this.hurry) * dt; this.ph -= Math.floor(this.ph); // a lifted foot never hangs in the air
    let late = 0, hurry = 0;
    for (let s = 0; s < 2; s++) {
      const ft = this.ft[s], k = SGN[s]; let ph = this.ph + (s ? 0.5 : 0); ph -= Math.floor(ph); ft.age += dt;
      if (this.moving) {
        if (ft.early && ph < duty * 0.5) ft.early = false; if (!ft.swing && ph >= duty && ph < 0.985 && !ft.early) { this._lift(ft); ft.phase = true; ft.jolt = ph > duty + 0.05; this.jx[s] = drunk ? (hash2(this.seed, (this.t * 10) | 0, 3) - 0.5) * 0.34 * drunk : 0; this.jz[s] = drunk ? (hash2(this.seed, (this.t * 10) | 0, 4) - 0.5) * 0.3 * drunk : 0; }
        if (ft.swing) { let rem, on = 0; ft.phase = true; if (ft.extra) { ft.u = Math.min(1, ft.u + dt / 0.2); rem = (1 - ft.u) * 0.2 * speed / L; on = ph + rem; on -= Math.floor(on); if (on > duty) on = 0; } else { const u = ph >= duty ? (ph - duty) / (1 - duty) : ph > duty * 0.5 ? 0 : 1; if (u > ft.u) ft.u = Math.min(u, ft.u + dt / SWIFT); else { late = Math.max(late, ft.u - u); ft.u = Math.min(1, ft.u + dt / SLOWEST); } rem = (1 - ft.u) * (1 - duty); } // predicted landing
          const rest = rem * L / speed, ty = clamp(this.yp * rest, -1.1, 1.1), yl = this.yaw + ty, half = ty * 0.5, dx = this.ux, dz = this.uz, ch = Math.cos(half), sh = Math.sin(half), px = dx * ch + dz * sh, pz = -dx * sh + dz * ch, c2 = Math.cos(ty), s2 = Math.sin(ty), rx = dx * c2 + dz * s2, rz = -dx * s2 + dz * c2, go = (rem - on) * L, ly = yl + this.legYaw, w = k * (lerp(g[GI.w] * this.st.w, 0.1, side * 0.9) + this.crouch * 0.05 + drunk * 0.035 + this.sink * 0.25) + this.jx[s], cl = Math.cos(yl), sl = Math.sin(yl);
          const lx = cl * w, lz = -sl * w, less = this.halt * Math.max(0, go + reach - this.left - 0.08); ft.cut = ft.u < 0.04 ? less : ft.cut + (less - ft.cut) * (1 - Math.exp(-dt * CUT)); const to = reach + this.jz[s] - ft.cut; ft.tx = c.pos.x + this.dx + (px * go + rx * to + lx) * H; ft.tz = c.pos.z + this.dz + (pz * go + rz * to + lz) * H; /* about to stop: no further than the body will get */ ft.tyaw = ly + k * (g[GI.toe] + this.st.toe * 0.6 + drunk * 6 * D); const o = this.ft[1 - s], m = o.swing ? 0 : this._near(ft.tx - o.x, ft.tz - o.z, k, c); if (m) { ft.tx += Math.cos(this.yaw + this.legYaw) * m; ft.tz -= Math.sin(this.yaw + this.legYaw) * m; }
          if (ft.age > 0.045 || lod) { this._ground(c, world, ft, lod === 0); ft.age = 0; } else this._slide(ft);
          if (ft.u >= 1) { this._land(c, ft, s); ft.early = ph > duty * 0.5; } }
        else { this._drag(c, ft, s, dt, world, lod); const d = this._check(c, ft, duty * L - reach); hurry = Math.max(hurry, d - ((ft.early ? ph - 1 : ph) * L - reach) - 0.06); } // down before its time: the other leg hurries too
      } else { // standing: step only when a foot is badly placed
        const o = this.ft[1 - s]; if (!ft.swing) { this._home(c, s, HM, clamp(this.yr * 0.22, -0.7, 0.7)); const ex = HM.tx - ft.x, ez = HM.tz - ft.z, ey = HM.tyaw - ft.yaw, err = Math.hypot(ex, ez) / H + Math.abs(ey) * 0.22; ft.err = err; if (err > 0.135 && !o.swing && (o.err === undefined || err >= o.err - 0.02 || o.down < 0.1)) { this._lift(ft); ft.phase = false; ft.dur = clamp((this.stood < 0.4 ? 0.33 : 0.4) - Math.abs(this.yr) * 0.05 - drunk * 0.08, 0.22, 0.4); } }
        if (ft.swing) { ft.u += dt / ft.dur; this._home(c, s, ft, clamp(this.yr * 0.12, -0.5, 0.5)); if (ft.age > 0.045 || lod) { this._ground(c, world, ft, lod === 0); ft.age = 0; } else this._slide(ft); if (ft.u >= 1) this._land(c, ft, s); }
      }
      this._place(c, ft, s, i, f, dt, ph, duty);
    }
    this.late = late; this.hurry = clamp(hurry * 9, 0, 2.4); if (A.swing && !B.swing) this._apart(A, B, 1, c); else if (B.swing && !A.swing) this._apart(B, A, -1, c);
  }
  /** The boots lose their grip (steep snow, ice): both feet skate along under the body, one ahead of the other. */
  _skid(c, dt, world, lod, mx, mz, dir) {
    const H = c.scale, t = this.t, bk = Math.abs(dir) > 1.75 ? 1 : 0, a = 1 - Math.exp(-dt * 8); this.back = damp(this.back, bk, 6, dt); this.legYaw = damp(this.legYaw, clamp(bk ? wrapAngle(dir + Math.PI) : dir, -1.2, 1.2) * 0.75, 6, dt); this.w = damp(this.w, 0, 7, dt); this.moving = false; this.brake = damp(this.brake, 0, 6, dt); this.late = 0;
    const y = this.yaw + this.legYaw, sy = Math.sin(y), cy = Math.cos(y), way = 1 - 2 * this.back, n = this.gn, dy = -(n.nx * mx + n.nz * mz) / Math.max(0.3, n.ny);
    for (let s = 0; s < 2; s++) {
      const f = this.ft[s], k = SGN[s], lead = s === (this.seed & 1) ? 0.17 : -0.15; if (f.swing) { f.x = f.cx; f.y = f.cy; f.z = f.cz; f.yaw = f.cyaw; f.nx = f.cnx; f.ny = f.cny; f.nz = f.cnz; f.swing = false; f.phase = false; }
      const x = k * (0.15 + 0.05 * noise2(t * 1.3, s * 7 + this.seed, 1)), z = way * (0.14 + lead) + 0.08 * noise2(t * 1.7, s * 5 + this.seed, 2); f.x += mx + (c.pos.x + this.dx + (cy * x + sy * z) * H - f.x - mx) * a; f.z += mz + (c.pos.z + this.dz + (-sy * x + cy * z) * H - f.z - mz) * a; f.yaw += (y + k * 0.2 - f.yaw) * a;
      f.tx = f.x; f.tz = f.z; f.tyaw = f.yaw; this._ground(c, world, f, lod === 0); f.y += dy; f.y += (f.ty - f.y) * (1 - Math.exp(-dt * 18)); f.nx += (f.tnx - f.nx) * a; f.ny += (f.tny - f.ny) * a; f.nz += (f.tnz - f.nz) * a; f.pitch = damp(f.pitch, (bk ? 14 : -7) * D, 9, dt); f.u = 0; f.err = 0; f.down = 1; f.cx = f.x; f.cy = f.y; f.cz = f.z; f.cyaw = f.yaw; f.cnx = f.nx; f.cny = f.ny; f.cnz = f.nz; if (this.on.skid) this.on.skid(c, s, f, this.speed, dt);
    }
  }
  _lift(f) { f.swing = true; f.u = 0; f.hop = 1; f.jolt = f.extra = f.early = false; f.ou = 1; f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fyaw = f.yaw; f.fp = f.pitch; f.pk = clamp(Math.abs(f.pitch - 1.1) * 0.5, 0.16, 0.5); f.age = 1; f.tnx = f.nx; f.tny = f.ny; f.tnz = f.nz; f.ty = f.y; }
  /** The feet begin a new cycle; trunk and arms go on from where they are and fall in with them. */
  _phase(p) { const d = this.ph + this.pho - p; this.pho = (d - Math.round(d)) * sat(this.w * 2); this.ph = p; }
  /** The walk ends with this foot in the air: it sets down beside the other one from where it is now. */
  _settle(f) { const u = f.u; f.u = 0; f.dur = 0.17 + 0.17 * (1 - u); f.hop = 0.3; f.phase = f.extra = f.early = f.jolt = false; f.ou = 1; f.fx = f.cx; f.fy = f.cy; f.fz = f.cz; f.fyaw = f.cyaw; f.fp = f.pitch; f.nx = f.cnx; f.ny = f.cny; f.nz = f.cnz; f.pk = 0.4; f.age = 1; }
  _land(c, f, s) { f.swing = false; f.x = f.tx; f.y = f.ty; f.z = f.tz; f.yaw = f.tyaw; f.nx = f.tnx; f.ny = f.tny; f.nz = f.tnz; f.u = 0; f.err = 0; f.down = 0; if (this.on.step) this.on.step(c, s, f, this.speed); }
  /** A planted foot that the body has left behind (stopped, pushed, turned round) takes a quick step of its own. */
  _check(c, f, back) { const dx = (f.x - c.pos.x - this.dx) / c.scale, dz = (f.z - c.pos.z - this.dz) / c.scale, d = -(dx * this.ux + dz * this.uz); if (d > Math.max(back + 0.12, 0.56 + 0.03 * this.speed) || dx * dx + dz * dz > 0.8) { this._lift(f); f.phase = f.extra = true; } return d; } // how far behind it is
  /** The body has left a planted boot to the side (sharp turn at a run): before the hips have to go down too far for it, the boot skids along. */
  _drag(c, f, s, dt, world, lod) {
    const e = f.need - DIP - Math.min(0.2, Math.abs(this.slope) * 0.5); if (e <= 0) return; const k = SGN[s] * 0.095 * c.scale, hx = c.pos.x + this.dx + Math.cos(this.yaw) * k, hz = c.pos.z + this.dz - Math.sin(this.yaw) * k, x = hx - f.x, z = hz - f.z, r = Math.hypot(x, z) || 1, m = Math.min(r * 0.5, e * 1.3 * c.scale) / r * (1 - smooth(0.7, 0.97, Math.abs(x * this.ux + z * this.uz) / r)); if (m <= 0) return; // straight behind: it lifts by itself
    this._shove(c, f, f.x + x * m, f.z + z * m, world, lod); if (this.on.skid) this.on.skid(c, s, f, this.speed, dt);
  }
  /** Moves a planted boot over the ground. */
  _shove(c, f, x, z, world, lod) { f.x = f.tx = x; f.z = f.tz = z; this._ground(c, world, f, lod === 0); f.y = f.ty; f.nx = f.tnx; f.ny = f.tny; f.nz = f.tnz; }
  /** Turning faster than the feet can step: the boots turn on the spot and the feet come round with the body, never more than TWIST behind. */
  _pivot(c, world, lod) {
    const q = this.yaw + this.legYaw; if (Math.abs(this.ft[0].yaw - q) <= TWIST && Math.abs(this.ft[1].yaw - q) <= TWIST) return; for (let s = 0; s < 2; s++) { const f = this.ft[s], e = f.yaw - q, d = clamp(e, -TWIST, TWIST) - e; if (!d || f.swing) continue; f.yaw += d; const ox = c.pos.x + this.dx, oz = c.pos.z + this.dz, x = f.x - ox, z = f.z - oz, r = Math.hypot(x, z) / c.scale, m = 1 - clamp((r - 0.3) * Math.abs(d) * 2, 0, 0.25), sn = Math.sin(d) * m, cs = Math.cos(d) * m; this._shove(c, f, ox + x * cs + z * sn, oz - x * sn + z * cs, world, lod); } // and closer in, if they stand wide
  }
  /** Down after a jump: standing on both feet, or one foot catches the body and the other goes on with the stride. */
  _replant(c, world, lod, cold = false) {
    const lead = this.seed & 1, H = c.scale, v = this.speed, run = cold || v > 1.2; if (run) { this.gs = Math.min(v, 7); this.ux = (this.vx + this.dvx) / (v * H); this.uz = (this.vz + this.dvz) / (v * H); }
    for (let s = 0; s < 2; s++) {
      const f = this.ft[s], k = SGN[s]; this._home(c, s, f, 0); f.extra = f.jolt = f.early = false; f.ou = 1; if (!run) { this._ground(c, world, f, lod === 0); this._land(c, f, s); continue; }
      const on = s === lead, ph = cold ? (this.ph + (s ? 0.5 : 0)) % 1 : on ? 0.02 : 0.52, d = (this.reach - Math.min(ph, this.duty) * this.L) * H, w = k * 0.08 * H, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); f.tx = c.pos.x + this.dx + this.ux * d + cy * w; f.tz = c.pos.z + this.dz + this.uz * d - sy * w; this._ground(c, world, f, lod === 0); if (cold ? ph < this.duty : on || this.duty > 0.52) this._land(c, f, s); else { f.x = f.tx; f.y = f.ty; f.z = f.tz; f.yaw = f.tyaw; f.pitch = 1; this._lift(f); f.phase = true; f.u = (ph - this.duty) / (1 - this.duty); }
    }
    if (!cold) this._phase(run ? (lead ? 0.52 : 0.02) : 0.05); if (run) { this.moving = true; this.w = cold ? smooth(0.1, 0.75, v) : Math.max(this.w, 0.7); }
  }
  /** Current place of a foot: reference point, lift and pitch. */
  _place(c, f, s, i, fr, dt, ph, duty) {
    f.down = f.swing ? 0 : Math.min(1, f.down + dt * 8);
    if (f.swing) {
      const u = sat(f.u), k = f.phase && !f.extra ? 1 : 0, e = k ? curve(PATH, i, fr, u) : smooth(0, 1, u), H = c.scale; const wx = f.cx, wy = f.cy, wz = f.cz; f.cx = f.fx + (f.tx - f.fx) * e; f.cz = f.fz + (f.tz - f.fz) * e; const dy = f.ty - f.fy, rise = Math.max(0, dy), stair = smooth(0.05, 0.15, Math.abs(dy + ((f.nx + f.tnx) * (f.tx - f.fx) + (f.nz + f.tnz) * (f.tz - f.fz)) / Math.max(0.5, f.ny + f.tny))), base = f.fy + dy * lerp(sat(e), dy > 0 ? smooth(0, 0.6, u) : smooth(0.25, 1, u), stair); // along the slope, or up and over the edge of a step
      let cl = k ? curve(CLEAR, i, fr, u) : (0.055 + (f.extra ? 0.015 * Math.min(4, this.speed) : 0)) * f.hop * Math.sin(Math.PI * u), p = k ? curve(PITCH, i, fr, u) : 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.35)) * (1 - u);
      if (this.back > 0.01) { const bp = lerp(-6, 24, smooth(0.2, 0.9, u)) * D, bc = 0.05 * Math.sin(Math.PI * u); p += (bp - p) * this.back; cl += (bc - cl) * this.back; }
      if (p > 0) p *= 1 - 0.6 * sat(-this.slope * 1.8); const arc = Math.sin(Math.PI * Math.min(1, u * 1.08)); cl += arc * (Math.max(0, this.sink) * 1.3 + rise * stair * 0.16 + this.crouch * 0.03); if (this.sink > 0.02) p *= 1 - 0.4 * this.sink / 0.15; f.cy = base + cl * H;
      const wa = f.cyaw, wp = f.pitch; let fresh = false; { const q = this.yaw + this.legYaw; f.cyaw = q + clamp(f.fyaw + (f.tyaw - f.fyaw) * smooth(0.1, 0.9, u) - q, -TWIST, TWIST); } if (f.jolt) { f.jolt = false; f.ox = wx - f.cx; f.oy = wy - f.cy; f.oz = wz - f.cz; f.oa = wrapAngle(wa - f.cyaw); f.ou = u; fresh = true; } if (f.ou < 1) { const k = (1 - u) / (1 - f.ou), m = k * k * (3 - 2 * k); f.cx += f.ox * m; f.cy += f.oy * m; f.cz += f.oz * m; f.cyaw += f.oa * m; } // the plan changed while the foot was in the air: carry on from where it is
      const st = smooth(0, f.pk, u); f.pitch = f.fp * (1 - st) + p * st; if (fresh) f.op = wp - f.pitch; if (f.ou < 1) { const k = (1 - u) / (1 - f.ou); f.pitch += f.op * k * k * (3 - 2 * k); } f.cnx = f.nx + (f.tnx - f.nx) * u; f.cnz = f.nz + (f.tnz - f.nz) * u; f.cny = f.ny + (f.tny - f.ny) * u;
    } else {
      f.cx = f.x; f.cy = f.y; f.cz = f.z; f.cyaw = f.yaw; f.cnx = f.nx; f.cny = f.ny; f.cnz = f.nz; let p = 0; if (this.moving) { p = curve(STAND_P, i, fr, f.early ? 0 : ph / duty); if (this.back > 0.01) p += (lerp(24, -5, smooth(0, 0.35, ph / duty)) * D - p) * this.back; p *= Math.min(1, this.w * 1.25); if (p > 0) p *= 1 - 0.6 * sat(-this.slope * 1.8); } f.pitch += (p - f.pitch) * (1 - Math.exp(-dt * (this.moving ? 60 : 12)));
    }
  }
  /** Keep the moving foot from passing through the standing one. */
  _apart(a, b, k, c) { const m = this._near(a.cx - b.cx, a.cz - b.cz, k, c) * (1 - smooth(0.5, 0.95, a.u)); if (m) { const y = this.yaw + this.legYaw; a.cx += Math.cos(y) * m; a.cz -= Math.sin(y) * m; } }
  /** How far a foot must move sideways to keep clear of the other one; dx, dz = where it is, seen from the other foot. */
  _near(dx, dz, k, c) { const y = this.yaw + this.legYaw, sy = Math.sin(y), cy = Math.cos(y), x = (dx * cy - dz * sy) * k / c.scale, z = (dx * sy + dz * cy) / c.scale, need = 0.108; return x < need ? Math.min(0.2, need - x) * (1 - smooth(0.2, 0.36, Math.abs(z))) * k * c.scale : 0; }
  _airborne(c, dt) { this.air += dt; this.vyL = c.foot.vy || c.vel.y || 0; this.vyMax = Math.min(this.vyMax, c.foot.vy || c.vel.y || 0); this.w = damp(this.w, 0.6, 4, dt); for (let s = 0; s < 2; s++) this.ft[s].swing = false; }
  /** Drunk: the upper body wanders off, the feet notice late and hurry after it. */
  _stagger(c, dt, d) {
    const on = d > 0.02 ? 1 : 0; if (!on && Math.abs(this.dx) + Math.abs(this.dz) + Math.abs(this.lx) + Math.abs(this.lz) < 0.003) { this.dx = this.dz = this.dvx = this.dvz = this.lx = this.lz = this.lvx = this.lvz = this.dGx = this.dGz = this.dOx = this.dOz = 0; return; }
    if (!on) this.dGx = this.dGz = this.dOx = this.dOz = this.tip = 0; this.dT -= dt; if (this.dT <= 0 && on) {
      const n = Math.floor(this.t * 7), h1 = hash2(this.seed, n, 1), h2 = hash2(this.seed, n, 2), h3 = hash2(this.seed, n, 3), h4 = hash2(this.seed, n, 4), h5 = hash2(this.seed, n, 5), a = c.yaw + (h1 < 0.62 ? (h5 < 0.5 ? 1 : -1) * (1.15 + 0.7 * h2) : h1 < 0.86 ? h5 - 0.5 : Math.PI + h5 - 0.5), m = (0.18 + 0.3 * h3) * Math.min(1, d); let gx = this.dx * 0.35 + Math.sin(a) * m, gz = this.dz * 0.35 + Math.cos(a) * m; const r = Math.hypot(gx, gz); if (r > 0.42) { gx *= 0.42 / r; gz *= 0.42 / r; }
      const ex = gx - this.dx, ez = gz - this.dz, l = Math.hypot(ex, ez) || 1; this.dOx = this.dGx; this.dOz = this.dGz; this.dGx = gx; this.dGz = gz; this.tdx = ex / l; this.tdz = ez / l; this.tA = Math.min(0.34, 0.1 + 0.5 * l) * Math.min(1.1, d); this.tip = 0.4 + 0.35 * h4; this.dT = this.tip + 0.8 + hash2(this.seed, n, 6) * 2.4 * (1.35 - Math.min(1, d));
    }
    const tip = this.tip > 0; this.tip -= dt; const A = tip ? this.tA : 0, k = tip ? 13 : 40, q = tip ? 5 : 5.6; this.lvx += (k * (A * this.tdx - this.lx) - q * this.lvx) * dt; this.lvz += (k * (A * this.tdz - this.lz) - q * this.lvz) * dt; this.lx += this.lvx * dt; this.lz += this.lvz * dt;
    const kk = tip ? 9 : 24, cc = tip ? 5 : 6.8, tx = tip ? this.dOx : this.dGx, tz = tip ? this.dOz : this.dGz; this.dvx += (kk * (tx - this.dx) - cc * this.dvx) * dt; this.dvz += (kk * (tz - this.dz) - cc * this.dvz) * dt; this.dx = clamp(this.dx + this.dvx * dt, -0.45, 0.45); this.dz = clamp(this.dz + this.dvz * dt, -0.45, 0.45);
  }

  /** Body pose from the current state. Everything ends up in body space of the character (feet from world space). */
  pose(c, p, dt, lod) {
    const st = this.st, w = this.w, F = c.foot, H = c.scale, i = this.i, f = this.f, drunk = sat(F.drunk || 0), tired = sat(F.tired || 0); for (let n = 0; n < NG; n++) g[n] = GT[i][n] + (GT[i + 1][n] - GT[i][n]) * f; const ph = (this.ph + this.pho) * TAU, sl = this.slope, cr = this.crouch, wade = Math.max(0, this.sink) / 0.15, air = this.airW = this.air > 0 ? Math.min(1, Math.max(this.airW, 0) + dt * 7) : Math.max(0, this.airW - dt * 8), t = this.t;
    // standing: weight moves from leg to leg every few seconds
    this.shiftT -= dt; if (this.shiftT < 0) { const r = hash2(this.seed, Math.floor(t * 3), 9); this.shiftT = 3 + r * 7; this.shiftTo = r < 0.2 ? 0 : this.shiftTo > 0 ? -1 : 1; } this.shift = damp(this.shift, this.shiftTo * (1 - w), 2.4, dt); const S = this.shift * (1 - cr) * (1 - drunk * 0.5), br = Math.sin(t * TAU * (0.23 + tired * 0.42)), bA = 1 + tired * 3.2;
    // acceleration in body axes gives the lean
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), af = clamp((this.ax * sy + this.az * cy) / H, -7, 7), ac = Math.min(9, 0.6 + this.speed * 1.7), al = clamp(this.speed * this.yr, -ac, ac) * (1 - this.back) + clamp((this.ax * cy - this.az * sy) / H, -5, 5) * 0.25, leanF = clamp(af * 0.042, -0.24, 0.34), leanS = Math.atan(al / 9.81) * 0.8;
    const c1 = Math.cos(ph), s1 = Math.sin(ph), bob = -g[GI.bob] * st.bob * Math.cos(2 * (ph - g[GI.bobP] * TAU)), run = sat((this.speed - 1.9) / 1.4);
    let hx = w * g[GI.sway] * st.sway * Math.sin(ph - 0.2) + S * 0.05, hy = -(w * g[GI.drop]) + w * bob - Math.abs(S) * 0.011 - 0.001, hz = w * 0.012 + (1 - w) * 0.012;
    let hp = w * g[GI.lean] * 0.45 + 0.015, hw = -w * g[GI.pY] * Math.cos(ph + 0.15) - S * 0.05, hr = -w * g[GI.pR] * st.pr * Math.sin(ph + 0.1 - run * 0.5) - S * 0.1;
    let sp = w * g[GI.lean] * 0.55 + st.lean * 0.6 + 0.03 + w * Math.cos(2 * ph - 0.6) * (0.012 + run * 0.02) - br * 0.010 * bA, sw = -hw * 0.98 + w * g[GI.cY] * Math.cos(ph - 0.12), sr = -hr * 0.92 + w * 0.02 * s1 * st.sway + S * 0.05;
    // slopes, deep snow, crouch, tiredness, landing
    hp += clamp(sl, -0.5, 0.6) * (sl > 0 ? 0.22 : 0.12) * w; sp += clamp(sl, -0.5, 0.6) * (sl > 0 ? 0.2 : 0.16) * w; hy -= w * Math.abs(clamp(sl, -0.6, 0.6)) * (sl > 0 ? 0.05 : 0.085); hy -= this.sink * 0.9 + wade * w * 0.012; sp += wade * w * 0.09; hx += wade * w * 0.022 * s1;
    hy -= cr * 0.27; hz -= cr * 0.07; hp += cr * 0.42; sp += cr * 0.34; const sq = this.land > 0 ? smooth(0, 0.18, 1 - this.land + 0.05) * this.land : 0; hy -= sq * 0.32; hz -= sq * 0.07; hp += sq * 0.45; sp += sq * 0.35; sp += tired * 0.13 * (1 - w * 0.5);
    const K = this.slip * (1 - air), kb = this.back; if (K > 0.01) { const a = noise2(t * 1.15, this.seed * 2.3, 11), b = noise2(t * 0.9, this.seed * 4.1, 12); hy -= K * (0.11 + 0.03 * a); hz -= K * 0.1 * (1 - 2 * kb); hp += K * (0.16 + 0.12 * kb); sp += K * (0.24 + 0.3 * kb + 0.1 * b); hr += K * a * 0.13; sr -= K * a * 0.07; hx += K * a * 0.03; sw += K * b * 0.2; } // skating on boot soles: low, arms out for balance
    // lean of the whole body: tilt the trunk and carry the hips over
    hp += leanF * 0.55; sp += leanF * 0.45; hz += leanF * 0.17; hr += leanS * 0.7; sr += leanS * 0.2; hx += leanS * 0.33; const bk = this.brake * (1 - air); hy -= bk * 0.1; hz -= bk * 0.075; hp += bk * 0.14; sp += bk * 0.12;
    let tX = 0, tZ = 0; let nP = -0.02 + st.head * 0.5 + w * 0.01 * Math.cos(2 * ph), nY = 0, nR = 0; if (c.lkW > 0.01) { const y = c.lkY * c.lkW, d = Math.abs(y) - 0.35; if (d > 0) sw += Math.sign(y) * d * (0.36 - 0.2 * w) * (1 - cr); } // looking far to the side: the shoulders help, the head itself is turned in Char._headTo
    if (drunk > 0) { const a = noise2(t * 0.42, this.seed * 3.1, 5), b = noise2(t * 0.37, this.seed * 5.3, 6), e = noise2(t * 0.8, this.seed * 1.7, 8); tX = this.lx * cy - this.lz * sy; tZ = this.lx * sy + this.lz * cy; const lX = this.lvx * cy - this.lvz * sy, lZ = this.lvx * sy + this.lvz * cy; hr += drunk * a * 0.09 + tX * 0.8; sr += drunk * b * 0.12 + tX * 0.5; hp += drunk * b * 0.08 + tZ * 0.8; sp += drunk * (0.1 + e * 0.12) + tZ * 0.45; hx += drunk * a * 0.035 + tX * 0.72; hz += tZ * 0.7; hy -= drunk * (0.03 + 0.02 * e) + (tX * tX + tZ * tZ) * 0.45; nP += drunk * (0.2 + 0.3 * noise2(t * 0.5, this.seed, 3)) - tZ * 0.5 - lZ * 0.12; nR += drunk * 0.3 * noise2(t * 0.6, this.seed, 4) - tX * 0.45 - lX * 0.14; // the trunk hangs over the feet, the head comes late
      nY += drunk * 0.3 * noise2(t * 0.35, this.seed, 2); }
    if (air > 0) { const vy = this.vyL, fall = sat(-vy / 6); hp += air * (0.1 + 0.08 * fall); sp += air * 0.12; hy += air * 0.01; }
    // legs face the way we move, chest keeps facing yaw
    hw += this.legYaw * 0.8 * (w > 0.02 ? 1 : 0); sw -= this.legYaw * 0.8 * (w > 0.02 ? 1 : 0);
    if (w < 0.9 && air <= 0) { const A = this.ft[0], B = this.ft[1], mid = (A.cyaw + B.cyaw) * 0.5 - this.yaw, k = clamp(mid, -0.9, 0.9) * 0.5 * (1 - w); hw += k; sw -= k * 0.8; } // pelvis stays between feet and chest when turning on the spot
    // feet from world to body space
    const ox = c.pos.x + this.dx, oz = c.pos.z + this.dz, oy = c.pos.y; let need = 0; hy += HIP_Y;
    for (let s = 0; s < 2; s++) {
      const a = this.ft[s]; let X, Y, Z, yaw = a.cyaw - this.yaw, pit = a.pitch; const dx = (a.cx - ox) / H, dz = (a.cz - oz) / H; X = dx * cy - dz * sy; Z = dx * sy + dz * cy; Y = (a.cy - oy) / H;
      if (air > 0) { const k = SGN[s], lead = s === (this.seed & 1) ? 1 : 0, vy = this.vyL, fall = sat(-vy / 5), up = 1 - fall; const ax = k * 0.115, ay = (0.12 + 0.2 * up + lead * 0.13 * up), az = lead * (0.2 * up + 0.12) - (1 - lead) * (0.18 * up + 0.05); X = lerp(X, ax, air); Y = lerp(Y, ay - 0.04, air); Z = lerp(Z, az, air); pit = lerp(pit, (lead ? 12 : 45) * up * D + 14 * fall * D, air); yaw *= 1 - air; }
      footRoll(X, Y, Z + ANKLE_Z, pit, yaw); const fx = V[0], fy = V[1], fz = V[2], tt = a.swing ? (a.hop < 1 ? 0 : Math.max(0, 1 - a.u * 4)) : 1, tb = roll.toe * (a.tk += clamp(tt - a.tk, -dt / 0.07, dt / 0.07));
      // the sole follows the slope
      const nx = a.cnx * cy - a.cnz * sy, nz = a.cnx * sy + a.cnz * cy, ny = a.cny, m = (1 - air) * (a.swing ? 0.6 : 1), n = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz || 1); TQ[0] = nz * n * 0.5 * m; TQ[1] = 0; TQ[2] = -nx * n * 0.5 * m; TQ[3] = Math.sqrt(Math.max(0.2, 1 - TQ[0] * TQ[0] - TQ[2] * TQ[2])); qeuler(FQ, 0, pit, yaw, 0); qmul(FQ, 4, TQ, 0, FQ, 0); rot(TQ, 0, fx - X, fy - Y, fz - Z);
      const o = s * FN, q = p.f; q[o] = X + V[0]; q[o + 1] = Y + V[1]; q[o + 2] = Z + V[2]; const wt = a.swing ? smooth(0, 0.16, a.u) * (1 - smooth(0.78, 1, a.u)) : 0, ws = a.ws = a.ws + clamp(wt - a.ws, -dt / 0.06, dt / 0.06); if (air <= 0) { const far = LEG_MAX * (0.992 - 0.024 * run - 0.02 * w * sat(-sl * 2)); // runners keep a little bend in the knee
        const rx = q[o] - hx - SGN[s] * 0.095, rz = q[o + 2] - hz; if (ws > 0) { const y = q[o + 1] - hy + 0.04, d = Math.sqrt(rx * rx + y * y + rz * rz) || 1; let e = d; if (d < 0.46) e = 0.34 + 0.12 * Math.exp((d - 0.46) / 0.12); else if (d > far - 0.045) e = far - 0.01 - 0.035 * Math.exp((far - 0.045 - d) / 0.035); if (e !== d) { const k = (e / d - 1) * ws; q[o] += rx * k; q[o + 1] += y * k; q[o + 2] += rz * k; } } // never folded flat, never locked straight
        if (ws < 1) { const ok = Math.sqrt(Math.max(0.05, far * far - rx * rx - rz * rz)), d = (hy - 0.04 - q[o + 1] - ok) * (1 - ws); a.need = d; if (d > need) need = d; } else a.need = 0; } // the hips sink when a foot on the ground is far away, or about to be
      for (let j = 0; j < 4; j++) q[o + 3 + j] = FQ[4 + j]; q[o + 7] = (0.03 + cr * 0.16 + (1 - w) * 0.03) + drunk * 0.08; q[o + 8] = tb; q[o + 9] = 0;
    }
    this.drop += (Math.min(0.32, need) - this.drop) * (1 - Math.exp(-dt * (need > this.drop ? 40 : 14))); hy -= this.drop;
    trunk(p, hx, hy, hz, hp, hw, hr, sp, sw, sr); for (let s = 0; s < 2; s++) limitLeg(p, s, this.kn, dt * (this.ft[s].swing || air > 0 ? 26 : 45)); headBody(p, nP + leanF * 0.2 + cr * 0.05, nY + (sw + hw) * 0.25, nR + leanS * 0.25);
    // arms swing against the legs
    for (let s = 0; s < 2; s++) {
      const k = SGN[s], a = ph + (s ? Math.PI : 0) - 0.22, cs = -Math.cos(a), fr = (cs + 1) * 0.5, mid = (g[GI.aF] - g[GI.aB]) * 0.5, amp = (g[GI.aF] + g[GI.aB]) * 0.5 * st.arm * (1 - drunk * 0.45); let fw = w * (mid + amp * cs) + (1 - w) * (0.05 + S * k * 0.02), out = w * g[GI.aO] + (1 - w) * 0.105 + st.out, inw = w * g[GI.aI] * (0.4 + 0.6 * fr) + (1 - w) * 0.24, el = w * (g[GI.e0] + g[GI.eA] * fr + st.elbow) + (1 - w) * 0.2, tw = lerp(0.5, 0.15, run * w), cu = lerp(0.36, 0.72, run * w), sh = run * w * 0.05 + br * 0.012 * bA;
      fw += (hp + sp - w * g[GI.lean] * 2.2) * 0.62 - 0.02; fw -= leanF * 0.9; out += wade * w * 0.22 + cr * 0.12 + (drunk > 0 ? drunk * (0.13 + 0.2 * noise2(t * 0.7, s * 9 + this.seed, 1)) : 0) + Math.max(0, -k * tX) * 3 + Math.max(0, k * tX) * 1.1 + Math.abs(tZ) * 0.9; el += wade * w * 0.35 + cr * 0.85 + drunk * 0.25; fw += cr * 0.08 + (drunk > 0 ? drunk * 0.35 * noise2(t * 0.55, s * 5 + this.seed, 7) : 0); fw += (sl < 0 ? -sl * 0.2 : sl * 0.25) * w; out += (sl < 0 ? -sl * 0.5 : 0) * w; inw += cr * 0.35;
      if (K > 0.01) { const a = noise2(t * 1.6, s * 9 + this.seed, 13), b = noise2(t * 1.9, s * 4 + this.seed, 14); out += K * (0.75 + 0.35 * a); fw += K * (0.3 + 0.55 * kb + 0.45 * b); el += K * (0.3 + 0.25 * a); inw *= 1 - 0.6 * K; }
      if (air > 0) { const vy = this.vyL, wm = Math.sin(this.air * 9 + s * 2.2) * sat(this.air - 0.35); fw = lerp(fw, 0.25 + wm * 0.7, air); out = lerp(out, 0.75 + 0.35 * sat(-vy / 6) + wm * 0.3, air); el = lerp(el, 0.75, air); } if (sq > 0) { fw += sq * 0.3; out += sq * 0.35; el += sq * 0.4; }
      const lg = c.armLag; if (lg) { fw += lg[s * 2]; out += lg[s * 2 + 1] * k; }
      SW[0] = fw; SW[1] = Math.max(0.03, out); SW[2] = inw; SW[3] = Math.max(0.05, el); armSwing(s); armChestSW(p, s, sh); wrist(p, s, tw, 0.12 + 0.05 * cs * w, 0.03); fingers(p, s, cu);
    }
  }
}
const TWIST = 1.15, GO = {}, HM = new Foot(), TQ = new Float64Array(4), FQ = new Float64Array(8);
