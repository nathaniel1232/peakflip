// Walking, running, jumping, sliding, wading, swimming and diving. Shared by the player and everyone else on foot.
import { SURF } from '../world/heightfield.js';
import { clamp, damp, dampAngle, smooth, wrapAngle, lerp } from '../core/math.js';

const GRIP = { [SURF.METAL]: 8, [SURF.SAND]: 7, [SURF.GRAVEL]: 9, [SURF.FOREST]: 10, [SURF.GRASS]: 11 };
export const DRAFT = 1.32; // how deep a swimmer's feet hang under the surface
export const GRAV = 12.26; // a little more than the real one: jumps feel short and firm
const PACE = [1.55, 3.9, 6.6];
export class FootBody {
  constructor(world, physics) {
    this.world = world; this.physics = physics; this.in = { x: 0, z: 0, run: 0, jump: false, crouch: false, face: null, sink: undefined }; this.r = 0.3; this.h = 1.75;
    this.fine = false;  // the player: three ground samples instead of one, so stairs feel like a ramp
    this.waves = null;  // (x, z) => moving surface of the water, else the flat one
    this.drive = null;  // (dt) => moves the body itself: climbing, rolling, ladders
    this.reset(0, 0, 0);
  }
  reset(x, z, yaw, y = null) {
    this.x = x; this.z = z; this.yaw = yaw; this.y = Number.isFinite(y) ? y : this.world.topAt(x, z); this.vx = this.vy = this.vz = 0; this.grounded = true; this.airT = 0; this.surface = 0; this.wade = 0; this.crouch = 0; this.slope = 0; this.sliding = false; this.speed = 0; this.nx = 0; this.ny = 1; this.nz = 0; this.patch = null;
    this.steps = 0; this.shore = 0; this.bump = null; this.fallV = 0; this.swim = false; this.depth = 0; this.under = 0; this.glide = 0; this.drive = null; return this;
  }
  /** in.x, in.z: wanted direction (length 0..1). in.run: 0 walk, 1 jog, 2 sprint. in.face: yaw to look at (strafing) or null. in.sink: -1 down .. 1 up under water. */
  update(dt) { if (this.drive) { this.drive(dt); this.speed = Math.hypot(this.vx, this.vz); return; } const n = clamp(Math.ceil(dt / 0.0125), 1, 5); for (let i = 0; i < n; i++) this._step(dt / n); }
  /** Down on the seat of your trousers: sprint speed that wears off. */
  slide(v = 7.4) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.glide = 1; this.vx = s * v; this.vz = c * v; }

  /** Ground under the feet. Fine: the mean of here, a little ahead and a little behind, which turns stairs into a slope. */
  _floor(v) {
    const W = this.world, a = W.topAt(this.x, this.z, this.y, 0.45); if (!this.fine || v < 0.3) return a; const k = 0.17 / v, dx = this.vx * k, dz = this.vz * k; let b = W.topAt(this.x + dx, this.z + dz, this.y, 0.45), c = W.topAt(this.x - dx, this.z - dz, this.y, 0.45); if (Math.abs(b - a) > 0.4) b = a; if (Math.abs(c - a) > 0.4) c = a; return (a + b + c) / 3;
  }
  /** In deep water: feet DRAFT below the surface. With in.sink the player also goes down, looks about and comes up again. */
  _swim(h, wy, dx, dz, len, floor) {
    const I = this.in, y0 = wy - DRAFT; if (!this.swim) { this.swim = true; this.glide = 0; if (this.vy < -3) { this.onSplash?.(-this.vy); this.vy *= 0.55; } }
    this.grounded = true; this.airT = 0; this.sliding = false; this.surface = SURF.WATER; this.nx = this.nz = 0; this.ny = 1; this.crouch = 0; const s = I.sink || 0, deep = this.under > 0.25, top = (I.run >= 2 ? 2.3 : 1.25) * len * (deep ? 1.1 : 1) * Math.sqrt(Math.max(0.1, 1 - s * s * 0.6)); this.vx = damp(this.vx, dx * top, 2.4, h); this.vz = damp(this.vz, dz * top, 2.4, h);
    if (I.sink !== undefined && (s < 0 || deep)) { this.vy = damp(this.vy, s ? s * (I.run >= 2 ? 2.1 : 1.5) : 0.12, 3.2, h); this.y += this.vy * h; const low = floor - 0.75 * smooth(1.45, 2.6, wy - floor); if (this.y < low) { this.y = low; this.vy = Math.max(0, this.vy); } if (this.y >= y0) { this.y = y0; if (deep) this.onSurface?.(); } } else { this.vy = damp(this.vy, clamp((y0 - this.y) * 5, -3, 2.4), 6, h); this.y += this.vy * h; }
    this.under = Math.max(0, y0 - this.y); this.x += this.vx * h; this.z += this.vz * h; this._bumpInto(h); this.speed = Math.hypot(this.vx, this.vz); const face = I.face ?? (len > 0.05 ? Math.atan2(dx, dz) : null); if (face !== null) this.yaw = dampAngle(this.yaw, face, 3.5, h);
  }
  _bumpInto() { if (!this.physics) return; const p = this._p || (this._p = { x: 0, y: 0, z: 0 }); p.x = this.x; p.y = this.y; p.z = this.z; const c = this.physics.capsule(p, this.r, this.h - 0.5 * this.crouch, 0.4); if (c) { const vn = this.vx * c.nx + this.vz * c.nz; if (vn < 0) { this.vx -= c.nx * vn; this.vz -= c.nz * vn; } this.x = p.x; this.z = p.z; this.bump = c.c; } else this.bump = null; }
  _step(h) {
    const I = this.in, W = this.world, g = W.groundAt(this.x, this.z, this.y, 0.45, this._g || (this._g = {})); this.surface = g.surface; this.nx = g.nx; this.ny = g.ny; this.nz = g.nz; this.patch = g.patch;
    const l = Math.hypot(I.x, I.z), len = Math.min(1, l), dx = len > 1e-3 ? I.x / l : 0, dz = len > 1e-3 ? I.z / l : 0; this.crouch = damp(this.crouch, I.crouch || this.glide > 0 ? 1 : 0, 10, h);
    let wy = g.patch && g.y > 0.5 ? -Infinity : W.waterAt(this.x, this.z); if (wy !== -Infinity && this.waves && wy - g.y > 0.3) { const q = this.waves(this.x, this.z); if (q !== undefined && Math.abs(q - wy) < 2) wy = q; }
    const wet = wy === -Infinity ? 0 : Math.max(0, wy - g.y); this.depth = wy === -Infinity ? 0 : Math.max(0, wy - this.y); this.wade = damp(this.wade, clamp(this.depth / 1.1, 0, 1), 5, h);
    if (wet > DRAFT + 0.05 && this.y < wy - DRAFT + (this.swim ? 0.25 : 0.05)) { this.shore = 3; return this._swim(h, wy, dx, dz, len, g.y); } if (this.swim) { this.swim = false; if (this.under > 0) { this.under = 0; this.onSurface?.(); } } const climb = -(g.nx * dx + g.nz * dz) / Math.max(0.2, g.ny); this.slope = damp(this.slope, climb, 8, h);
    let top = (I.run >= 2 ? PACE[2] : I.run >= 1 ? PACE[1] : I.run > 0 ? lerp(PACE[0], PACE[1], I.run) : PACE[0]) * len; top *= (1 - 0.62 * this.wade) * (1 - 0.45 * this.crouch) * clamp(1 - climb * 0.75, this.shore > 0 ? 0.42 : 0.25, 1.12); if (I.face !== null && I.face !== undefined && len > 0.1) { const rel = Math.abs(wrapAngle(Math.atan2(dx, dz) - I.face)); top *= lerp(1, 0.62, smooth(0.6, 2.4, rel)); }
    const tan = Math.sqrt(1 - g.ny * g.ny) / g.ny; if (this.swim || this.depth > 0.12) this.shore = 3; else if (this.shore > 0) this.shore -= h; /* out of the water on hands and feet: steep banks hold for three seconds */ this.sliding = this.grounded && tan > (this.shore > 0 && len > 0.1 ? 4 : 1.05) && g.surface !== SURF.WOOD && g.surface !== SURF.FLOOR && g.surface !== SURF.PAVE; const now = Math.hypot(this.vx, this.vz);
    if (this.grounded) {
      if (this.glide > 0) { // on the seat: friction, a little steering, faster downhill
        const v = Math.max(0, now - (5.2 + climb * 6) * h), k = now > 0.01 ? v / now : 0; this.vx = this.vx * k + dx * 1.6 * h; this.vz = this.vz * k + dz * 1.6 * h; this.glide -= h; if (v < 2.6 || this.depth > 0.35 || this.glide < 0) this.glide = 0;
      } else {
        const k = this.sliding ? 0.7 : (GRIP[g.surface] || 13), a = len > 0.02 ? (top > now + 1.2 ? k * 0.55 : k) : k * 1.15; this.vx = damp(this.vx, dx * top, a, h); this.vz = damp(this.vz, dz * top, a, h);
        if (this.sliding) { this.vx += g.nx * 9.81 * g.ny * h * 1.1; this.vz += g.nz * 9.81 * g.ny * h * 1.1; }
      }
    } else { this.vx += dx * 5 * h * len; this.vz += dz * 5 * h * len; const air = Math.hypot(this.vx, this.vz); if (air > 7.6) { this.vx *= 7.6 / air; this.vz *= 7.6 / air; } this.vy -= GRAV * h; if (this.depth > 0) this.vy *= Math.exp(-h * 7 * Math.min(1, this.depth)); this.airT += h; }
    if (I.jump && !this._jumped && (this.grounded || (this.airT < 0.1 && this.vy <= 0))) { this.vy = 3.9 * (1 - 0.5 * this.wade); this.grounded = false; this._jumped = true; this.glide = 0; this.airT = 0.1; this.onJump?.(); } if (!I.jump) this._jumped = false;
    this.x += this.vx * h; this.z += this.vz * h; const v = Math.hypot(this.vx, this.vz), gy = this.grounded ? this._floor(v) : W.topAt(this.x, this.z, this.y, 0.3);
    if (this.grounded) { if (gy < this.y - 0.42 - 2.4 * v * h) { this.grounded = false; this.airT = 0; this.vy = Math.min(0, this.vy); this.glide = 0; } else { this.y = damp(this.y, gy, gy > this.y ? 22 : 26, h); if (Math.abs(this.y - gy) < 0.004 || gy > this.y + 0.46) this.y = gy; this.vy = 0; } }
    else { this.y += this.vy * h; if (this.y <= gy && this.vy <= 0) { const w = -this.vy; this.y = gy; this.vy = 0; this.grounded = true; this.fallV = w; if (this.airT > 0.12) this.onLand?.(w); this.airT = 0; } }
    this._bumpInto(h); this.speed = Math.hypot(this.vx, this.vz); if (this.glide > 0) return; const face = I.face !== null && I.face !== undefined ? I.face : len > 0.05 ? Math.atan2(dx, dz) : null; if (face !== null) this.yaw = dampAngle(this.yaw, face, I.face !== null && I.face !== undefined ? 16 : this.speed > 4 ? 8 : 11, h);
  }
}
