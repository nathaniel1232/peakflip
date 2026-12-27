// Skiing. The skier is a mass on a leg spring; the skis are edges that grip, skid or wash out.
// Speed control, carving, float over rollers and pop off jumps all come out of the same few forces.
// Used by the player, by skiing police and by every other skier (with lite = true).
import { SURF } from '../world/heightfield.js';
import { GRAV, clamp, sat, lerp, smooth, damp, wrapAngle, moveToward } from '../core/math.js';

const G0 = 9.81, DEG = Math.PI / 180;
const STAND = 0.96, LOW = 0.66, REACH = 1.08, FLOOR = 0.4;   // leg length: relaxed, crouched, fully stretched, bottomed out
const K = 150, C_IN = 9, C_OUT = 15;                          // leg spring per kg
const AIR = 0.5 * 0.95 / 85;                                  // half density over mass at 2400 m

// glide = friction along the ski, hold = how hard an edge can push sideways (in g), skid = braking when sliding across,
// rmin = tightest carve, deep = extra drag when slow in soft snow
const SNOW = {
  [SURF.PISTE]: { glide: 0.042, hold: 1.78, skid: 0.74, rmin: 6.4, deep: 0 },
  [SURF.PARK]: { glide: 0.036, hold: 1.7, skid: 0.72, rmin: 6.6, deep: 0 },
  [SURF.SNOW]: { glide: 0.058, hold: 1.35, skid: 0.86, rmin: 8.5, deep: 0.085 },
  [SURF.ICE]: { glide: 0.03, hold: 0.85, skid: 0.36, rmin: 9, deep: 0 },
  [SURF.ROAD]: { glide: 0.085, hold: 1.25, skid: 0.62, rmin: 7, deep: 0 },
  [SURF.ROCK]: { glide: 0.4, hold: 1.0, skid: 0.8, rmin: 8, deep: 0 },
  [SURF.WOOD]: { glide: 0.22, hold: 0.9, skid: 0.6, rmin: 7, deep: 0 },
  [SURF.FLOOR]: { glide: 0.3, hold: 0.9, skid: 0.6, rmin: 7, deep: 0 },
  [SURF.METAL]: { glide: 0.05, hold: 0.5, skid: 0.25, rmin: 9, deep: 0 },
};

export class SkiBody {
  constructor(world, lite = false) {
    this.world = world; this.lite = lite; this.H = lite ? 1 / 60 : 1 / 120; this.acc = 0;
    /** Fill this every frame. steer: -1 left .. 1 right. push: skate or tuck. brake 0..1. jump: held. spin/flip/grab: used in the air. */
    this.in = { steer: 0, push: 0, brake: 0, jump: false, spin: 0, flip: 0, grab: 0, boost: false };
    this.skill = 1;            // 0.4 beginner .. 1 player: scales lean, reaction and hold
    this.wax = 1;              // 1 = rental skis, less = faster ones
    this.kit = { glide: 1, hold: 1, deep: 1, pop: 1 };   // what the skis on your feet are good at
    this.onLand = null; this.onTakeoff = null; this.onCrash = null; this.onBump = null;
    this.reset(0, 0, 0);
  }
  reset(x, z, yaw, speed = 0, y = null) {
    const W = this.world; this.x = x; this.z = z; this.yaw = yaw; this.vx = Math.sin(yaw) * speed; this.vz = Math.cos(yaw) * speed; const g = y === null ? W.topAt(x, z) : y; this.y = g; this.cy = g + STAND; this.vy = 0; this.leg = STAND;
    this.nx = 0; this.ny = 1; this.nz = 0; this.gx = 0; this.gz = 0; this.surface = SURF.PISTE; this.patch = null; this.load = 1; this.contact = 1; this.air = false; this.airT = 0; this.airH = 0; this.groundT = 1; this.lean = 0; this.edge = 0; this.steer = 0; this.slip = 0; this.speed = Math.abs(speed); this.brakeT = 0; this.brakeSide = 0; this.plough = 0; this.tuck = 0; this.skate = 0; this.skatePh = 0; this.charge = 0; this.jumping = false; this.sw = false;
    this.wYaw = 0; this.flip = 0; this.wFlip = 0; this.spun = 0; this.flipped = 0; this.grab = 0; this.wobble = 0; this.takeY = 0; this.takeX = 0; this.takeZ = 0; this.pitch = 0; this.roll = 0; this.crashed = false; this.frozen = 0; this._t = 0; this._hit = 0; return this;
  }
  get kmh() { return Math.hypot(this.vx, this.vz, this.air ? this.vy : this.vx * this.gx + this.vz * this.gz) * 3.6; }

  update(dt) { this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= this.H) { this.acc -= this.H; this.step(this.H); if (this.crashed) { this.acc = 0; break; } } }

  step(h) {
    const I = this.in, W = this.world, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); this._t += h;
    // ---- ground under both skis: 1.5 m along, 0.6 m across, so small bumps are bridged like real skis do
    const hint = this.cy - this.leg + 0.1, st = 0.5, yc = W.topAt(this.x, this.z, hint, st); let ya, yb, yl, yr;
    if (this.lite) { const e = 0.9; ya = W.topAt(this.x + sy * e, this.z + cy * e, hint, st); yb = 2 * yc - ya; yl = W.topAt(this.x + cy * 0.5, this.z - sy * 0.5, hint, st); yr = 2 * yc - yl; yl = (yl - yc) * 0.6 + yc; yr = (yr - yc) * 0.6 + yc; ya = yc + (ya - yc) * 0.833; yb = yc + (yb - yc) * 0.833; }
    else { ya = W.topAt(this.x + sy * 0.75, this.z + cy * 0.75, hint, st + 0.3); yb = W.topAt(this.x - sy * 0.75, this.z - cy * 0.75, hint, st + 0.3); yl = W.topAt(this.x + cy * 0.3, this.z - sy * 0.3, hint, st); yr = W.topAt(this.x - cy * 0.3, this.z + sy * 0.3, hint, st); }
    if (!this.air && this.patch?.data?.rail) { yl = yr = yc; if (Math.abs(ya - yc) > 0.3) ya = Math.abs(yb - yc) < 0.3 ? 2 * yc - yb : yc; if (Math.abs(yb - yc) > 0.3) yb = 2 * yc - ya; } // a rail is narrower than two skis
    const ground = yc * 0.5 + (ya + yb) * 0.25, sf = clamp((ya - yb) / 1.5, -2.2, 2.2), sr = clamp((yr - yl) / 0.6, -2.2, 2.2), gx = sf * sy - sr * cy, gz = sf * cy + sr * sy, inv = 1 / Math.sqrt(1 + gx * gx + gz * gz), gdot = gx * this.vx + gz * this.vz; this.gx = gx; this.gz = gz; this.groundY = ground;
    if (((this._k = (this._k | 0) + 1) & 3) === 0 || this.groundT === 0) { const g = W.groundAt(this.x, this.z, hint, st, this._g || (this._g = {})); this.surface = g.surface; this.patch = g.patch; }
    const S = SNOW[this.surface] || SNOW[0], skill = this.skill, wob = this.wobble;

    // ---- legs: load the spring to jump, let it stretch to stay on the snow
    if (this.frozen > 0) this.frozen -= h;
    let rest = STAND - 0.17 * this.tuck - 0.1 * Math.abs(this.lean) - 0.12 * sat(this.brakeT);
    if (I.jump && !this.air) { this.charge = Math.min(1, this.charge + h / 0.5); this.jumping = true; } else if (this.jumping) { this.jumping = false; if (this.groundT > 0 || this.airT < 0.13) { this.vy = Math.max(this.vy, gdot) + (2.7 + 1.7 * smooth(0, 1, this.charge)) * this.kit.pop; this.popped = 0.22; } this.charge = 0; }
    if (this.popped > 0) { this.popped -= h; rest = Math.max(this.cy - ground, LOW); } else rest = lerp(rest, LOW, this.charge * 0.9);
    const legWas = this.leg; this.leg = this.cy - ground; let F = 0; const rel = this.vy - gdot;
    if (this.leg < REACH) {
      if (this.air) this._land(ground, gdot, inv); if (this.crashed) return;
      F = G0 * inv * inv + K * (rest - this.leg) - (rel < 0 ? C_IN : this.popped > 0 ? 0 : C_OUT) * rel; if (this.leg < FLOOR) { F += 900 * (FLOOR - this.leg) - 12 * Math.min(0, rel); if (rel < -7.5 && this._hit <= 0) { this._crash('slam', -rel); return; } } F = clamp(F, 0, 95); this.groundT = Math.min(1, this.groundT + h * 8); this.airT = 0;
    } else { this.airT += h; this.groundT = 0; if (this.air) this.leg = legWas; if (!this.air && this.airT > 0.05) { this.air = true; this.takeY = this.cy; this.takeX = this.x; this.takeZ = this.z; this.spun = 0; this.flipped = 0; this.airH = 0; this.wYaw = this._yr || 0; this.wYaw += -this.steer * 1.6 * (this.popped > 0 ? 1 : 0.4); this.takeoffSpeed = this.speed; this.fromKicker = this.patch && this.patch.data && this.patch.data.land ? this.patch.data : null; this.onTakeoff?.(this); } }
    if (this._hit > 0) this._hit -= h; const R = F / inv, grounded = !this.air; this.load = R / G0; this.contact = damp(this.contact, F > 0.5 ? 1 : 0, 18, h);

    let ax = -F * gx, az = -F * gz, ay = F - G0 * (this.air ? GRAV.k : 1); const v = Math.hypot(this.vx, this.vz), vf = this.vx * sy + this.vz * cy, vs = -this.vx * cy + this.vz * sy;
    this.steer = damp(this.steer, clamp(I.steer, -1, 1), Math.abs(I.steer) > 0.05 ? 13 : 9, h);

    if (grounded) {
      this.sw = this.sw ? vf < 0.4 : vf < -1.2; const travel = v > 0.4 ? Math.atan2(this.vx, this.vz) : this.yaw, beta = v > 0.4 ? wrapAngle(this.yaw - travel - (this.sw ? Math.PI : 0)) : 0; this.slip = beta; const aslip = Math.abs(beta);
      // tuck, skate and brake intent
      const fast = smooth(6, 9.5, v); this.tuck = damp(this.tuck, I.push * fast * (1 - I.brake) * (1 - 0.7 * Math.abs(this.steer)), 6, h); const wantPlough = I.brake > 0.1 && v < 5.2 && this.brakeT < 0.25 && Math.abs(this.steer) < 0.5; this.plough = damp(this.plough, wantPlough ? 1 : 0, 8, h); const hockey = I.brake > 0.1 && !wantPlough;
      if (hockey) { if (this.brakeT === 0) { const fall = Math.atan2(-gx, -gz), off = wrapAngle(travel - fall); this.brakeSide = Math.abs(this.steer) > 0.25 ? -Math.sign(this.steer) : Math.abs(off) > 0.12 && gx * gx + gz * gz > 0.003 ? Math.sign(off) : this.lean > 0 ? -1 : 1; } if (Math.abs(this.steer) > 0.6 && v > 6 && this.brakeT < 0.7) this.brakeSide = -Math.sign(this.steer); this.brakeT = Math.min(1, this.brakeT + h * I.brake / (v < 9 ? 0.16 : 0.34)); } else this.brakeT = Math.max(0, this.brakeT - h * 5);

      // lean follows the wanted sideways push, limited by how fast a body can roll from edge to edge
      const hold = S.hold * this.kit.hold * (0.55 + 0.45 * skill) * (1 - 0.35 * this.tuck) * (1 - 0.4 * wob), rmin = S.rmin * (1.5 - 0.5 * skill), aMax = Math.min(hold * G0, v * v / rmin), lt = Math.atan(this.steer * aMax / G0) * (hockey ? 0.45 : 1) + wob * 0.16 * Math.sin(this._t * 9.3); this.lean = moveToward(this.lean, damp(this.lean, lt, 10.5, h), 5.2 * h); this.edge = Math.abs(this.lean) / 1.06;
      let w = G0 * Math.tan(this.lean) / Math.max(v, 3.2) * clamp(this.load, 0.35, 1.25); w += this.steer * (2.5 * (1 - smooth(2.5, 10.5, v)) + 0.16) * (0.5 + 0.5 * sat(this.load)); let yr = -w;
      if (this.brakeT > 0) { let want = wrapAngle(this.brakeSide * lerp(30, 84, smooth(0.25, 1, this.brakeT)) * DEG - beta);
        const steep = gx * gx + gz * gz; if (steep > 0.0016) { const fall = Math.atan2(-gx, -gz), off = wrapAngle(this.yaw - fall), rest = wrapAngle(fall + (off < 0 ? -1 : 1) * Math.PI / 2 - this.yaw); want = lerp(rest, want, smooth(1.6, 5.5, v)); } // finish standing across the slope
        yr = lerp(yr, clamp(want * 11, -6.5, 6.5), sat(this.brakeT * 6)); }
      else if (aslip > 0.5 && v > 3 && this.steer * beta > -0.2) yr += -clamp(beta * 3.4, -4, 4) * skill;     // skis want to run straight again
      if (v < 1.2 && I.push > 0 && !I.brake) { const up = Math.atan2(gx, gz); if (gx * gx + gz * gz > 0.02 && Math.cos(this.yaw - up) > 0.96 && Math.abs(this.steer) < 0.1) yr += 0; }
      yr += wob * 0.5 * Math.sin(this._t * 13.1 + 1.7); this._yr = yr; this.yaw = wrapAngle(this.yaw + yr * h);

      // edges: full hold while the ski tracks, much less once it slides across
      const carve = 1 - smooth(9 * DEG, 30 * DEG, aslip), still = v < 0.7 && I.push < 0.1 && Math.abs(this.steer) < 0.3, cap = R * lerp(S.skid * (hockey ? 1.02 : 0.78), hold + 0.25, carve) * (still ? 2 : 1), kSide = still ? 60 : 26; let as = clamp(-vs * kSide, -cap, cap); if (Math.abs(as * h) > Math.abs(vs)) as = -vs / h;
      if (still && v < 0.3 && Math.abs(sr) * G0 < cap && Math.abs(sf) < 0.32) { this.vx = this.vz = 0; as = 0; ax = az = 0; } ax += -as * cy; az += as * sy; this.scrape = Math.abs(as) * Math.min(1, Math.abs(vs) / 2.2);
      const mu = S.glide * this.wax * this.kit.glide + S.deep * this.kit.deep * Math.exp(-v / 4.5) + (S.deep ? 0.012 : 0) * this.edge + this.plough * 0.42 + (still && Math.abs(sf) < 0.3 ? 0.3 : 0); let af = -Math.sign(vf) * mu * R; if (Math.abs(af * h) > Math.abs(vf)) af = -vf / h * 0.98; 
      // skating and poling on the flat, side-stepping up
      const canPush = I.push > 0.05 && !hockey && !wantPlough && v < 8.4 && !this.sw && F > 2; this.skate = damp(this.skate, canPush ? 1 - smooth(6, 8.4, v) * 0.9 : 0, 7, h);
      if (canPush) { this.skatePh += h * (1.35 + v * 0.05) * (I.boost ? 1.15 : 1); const pulse = 0.45 + 1.1 * Math.max(0, Math.sin(this.skatePh * Math.PI * 2)) ** 1.5; af += (I.boost ? 4.4 : 3.5) * I.push * (1 - v / 8.6) * pulse + (v < 1.4 ? Math.max(0, sf) * G0 * 0.8 * inv : 0); } else this.skatePh *= 1 - Math.min(1, h * 3);
      ax += af * sy; az += af * cy; const cda = lerp(lerp(0.78, 0.88, this.brakeT), 0.42, this.tuck), dr = AIR * cda * v; ax -= dr * this.vx; az -= dr * this.vz;
      this.wobble = Math.max(0, wob - h * (0.75 + 0.4 * skill)); this.spinAir = 0; this.pitch = damp(this.pitch, Math.atan(sf), 25, h); this.roll = damp(this.roll, Math.atan(sr), 25, h); this.flip = 0; this.wFlip = 0;
    } else {
      // ---- in the air
      this.brakeT = 0; this.plough = 0; this.skate = 0; this.tuck = damp(this.tuck, 0, 3, h); this.lean = damp(this.lean, 0, 4, h); this.edge = 0; this.scrape = 0; this.slip = 0; this.airH = Math.max(this.airH, this.cy - ground - STAND);
      let tl = this._landIn(ground, gdot); const spin = clamp(I.spin, -1, 1), fl = clamp(I.flip, -1, 1), real = this.airT > 0.12;
      if (Math.abs(spin) > 0.1 && real) this.wYaw = damp(this.wYaw, -spin * 6.4, 5.5, h); else { const travel = Math.atan2(this.vx, this.vz); let e = wrapAngle(travel - this.yaw); if (Math.abs(e) > Math.PI / 2) e = wrapAngle(e + Math.PI); const help = v > 2 && tl < 0.75 && Math.abs(this.wYaw) < 3.5 ? 1 : 0; this.wYaw = damp(this.wYaw, help ? clamp(e / Math.max(0.12, tl), -4.2, 4.2) : 0, help ? 11 : 1.3, h); }
      if (Math.abs(fl) > 0.1 && real) this.wFlip = damp(this.wFlip, fl * 5.9, 5, h); else { const e = wrapAngle(-this.flip); this.wFlip = damp(this.wFlip, Math.abs(e) < 1.5 ? clamp(e / Math.max(0.14, Math.min(tl, 0.5)), -5, 5) : Math.sign(this.wFlip) * 4.6, Math.abs(e) < 1.5 ? 9 : 2, h); }
      this.yaw = wrapAngle(this.yaw + this.wYaw * h); this.spun += this.wYaw * h; this.flip = wrapAngle(this.flip + this.wFlip * h); this.flipped += this.wFlip * h; this.grab = damp(this.grab, I.grab && this.airT > 0.15 ? 1 : 0, 9, h); this.leg = damp(this.leg, tl < 0.32 ? 0.98 : this.airT > 0.1 ? 0.74 - 0.1 * this.grab : 1, tl < 0.32 ? 10 : 7, h); this.drawLeg = this.leg;
      const dr = AIR * 0.6 * Math.hypot(v, this.vy); ax -= dr * this.vx; az -= dr * this.vz; ay -= dr * this.vy; const vyaw = v > 0.5 ? Math.atan2(this.vy, v) : 0; this.pitch = damp(this.pitch, vyaw * 0.75 + (tl < 0.5 ? (Math.atan(sf) - vyaw * 0.75) * smooth(0.5, 0.1, tl) : 0), 7, h); this.roll = damp(this.roll, 0, 4, h); this.wobble = Math.max(0, wob - h * 0.3);
    }
    if (!this.air) this.grab = damp(this.grab, 0, 12, h);
    this.vx += ax * h; this.vz += az * h; this.vy += ay * h; if (grounded && this.leg < FLOOR - 0.12) { this.cy = ground + FLOOR - 0.12; this.vy = Math.max(this.vy, gdot); }
    this.x += this.vx * h; this.z += this.vz * h; this.cy += this.vy * h; this.speed = Math.hypot(this.vx, this.vz); this.gAcc = ay; this.y = this.air ? this.cy - this.leg : ground + (gx * this.vx + gz * this.vz) * h; this.nx = -gx * inv; this.ny = inv; this.nz = -gz * inv; this.comp = clamp((STAND - (this.cy - ground)) / (STAND - FLOOR), -0.25, 1);
  }

  /** Rough time until the ground, used to straighten up before touching down. */
  _landIn(ground, gdot) { const d = Math.max(0, this.cy - STAND - ground), u = this.vy - gdot; return (u + Math.sqrt(Math.max(0, u * u + 2 * G0 * d))) / G0; }

  _land(ground, gdot, inv) {
    const vn = -(this.vy - gdot) * inv, v = Math.hypot(this.vx, this.vz), travel = v > 1 ? Math.atan2(this.vx, this.vz) : this.yaw; let e = wrapAngle(this.yaw - travel); const back = Math.abs(e) > Math.PI / 2; if (back) e = wrapAngle(e + Math.PI); const off = Math.abs(e), tilt = Math.abs(wrapAngle(this.flip)), t = this.airT + 0.001;
    this.air = false; this.groundT = 0.2; this._hit = 0.25; const info = this.landing = { vn, off, tilt, airT: t, height: this.airH, dist: Math.hypot(this.x - this.takeX, this.z - this.takeZ), spun: this.spun, flipped: this.flipped, grab: this.grab, back, speed: v, kicker: this.fromKicker, clean: true };
    if (t > 0.25 && (vn > 13.5 || (tilt > 1.15 && t > 0.4) || (off > 1.0 && v > 8))) { this._crash(tilt > 1.15 ? 'flip' : off > 1 ? 'edge' : 'impact', vn, info); return; }
    const rough = Math.max(smooth(7, 12, vn) * 0.8, smooth(0.45, 1.1, tilt), smooth(0.35, 1.0, off) * smooth(4, 10, v)); info.clean = rough < 0.25; this.wobble = Math.min(1, this.wobble + rough * 0.9); this.flip = 0; this.wFlip = 0; if (rough > 0.3) { this.vx *= 1 - 0.18 * rough; this.vz *= 1 - 0.18 * rough; } this.sw = back; this.onLand?.(info);
  }
  _crash(why, force, info = null) { if (this.crashed) return; this.crashed = true; this.crashWhy = why; this.crashForce = force; this.onCrash?.(why, force, info); }

  /** A push from outside: collision with a person, a snowball, a car door. */
  knock(dvx, dvz, wob = 0.3) { this.vx += dvx; this.vz += dvz; this.wobble = Math.min(1.2, this.wobble + wob); if (this.wobble > 1.05) this._crash('knock', Math.hypot(dvx, dvz)); }

  /** Solid things: trees, walls, posts. Returns the hit or null. */
  collide(physics, r = 0.34, height = 1.75) {
    const p = this._p || (this._p = { x: 0, y: 0, z: 0 }); p.x = this.x; p.y = this.cy - this.leg; p.z = this.z; const c = physics.capsule(p, r, height, 0.42); if (!c) return null; const vn = -(this.vx * c.nx + this.vz * c.nz); this.x = p.x; this.z = p.z; if (vn <= 0) return null; const out = this._c || (this._c = {}); out.vn = vn; out.nx = c.nx; out.nz = c.nz; out.c = c.c;
    // a safety net gives way, throws you back and turns you along its length; only a very hard hit takes you off your feet
    if (c.c?.tag === 'net') { if (vn > 15) { this._crash('hit', vn * 0.7); return out; } this.vx += c.nx * vn * 1.4; this.vz += c.nz * vn * 1.4; const l = Math.hypot(this.vx, this.vz), a = l > 1.2 ? Math.atan2(this.vx, this.vz) : Math.atan2(-c.nz, c.nx) + (Math.sin(this.yaw) * -c.nz + Math.cos(this.yaw) * c.nx < 0 ? Math.PI : 0); this.yaw += wrapAngle(a - this.yaw) * (l > 1.2 ? 0.16 : 0.05); if (vn > 3) { this.wobble = Math.min(0.9, this.wobble + vn * 0.05); this.onBump?.(out); } return out; }
    if (vn > 7.2) { this._crash('hit', vn); return out; } this.vx += c.nx * vn * 1.15; this.vz += c.nz * vn * 1.15; if (vn > 2.2) this.wobble = Math.min(1, this.wobble + vn * 0.11); this.onBump?.(out); return out;
  }
}
