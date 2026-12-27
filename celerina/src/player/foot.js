// Walking, running, jumping, sliding on ice and wading through deep snow. Shared by the player and everyone else on foot.
import { SURF } from '../world/heightfield.js';
import { GRAV, clamp, damp, dampAngle, smooth, wrapAngle, lerp } from '../core/math.js';

const GRIP = { [SURF.ICE]: 2.2, [SURF.METAL]: 6, [SURF.PISTE]: 7, [SURF.SNOW]: 8 };
export class FootBody {
  constructor(world, physics) { this.world = world; this.physics = physics; this.in = { x: 0, z: 0, run: 0, jump: false, crouch: false, face: null }; this.r = 0.3; this.h = 1.75; this.reset(0, 0, 0); }
  reset(x, z, yaw, y = null) { this.x = x; this.z = z; this.yaw = yaw; this.y = y === null ? this.world.topAt(x, z) : y; this.vx = this.vy = this.vz = 0; this.grounded = true; this.airT = 0; this.surface = 0; this.wade = 0; this.crouch = 0; this.slope = 0; this.sliding = false; this.speed = 0; this.nx = 0; this.ny = 1; this.nz = 0; this.steps = 0; this.bump = null; this.fallV = 0; return this; }
  /** in.x, in.z: wanted direction (length 0..1). in.run: 0 walk, 1 jog, 2 sprint. in.face: yaw to look at (strafing) or null. */
  update(dt) { const n = clamp(Math.ceil(dt / 0.0125), 1, 5); for (let i = 0; i < n; i++) this._step(dt / n); }
  _step(h) {
    const I = this.in, W = this.world, g = W.groundAt(this.x, this.z, this.y, 0.45, this._g || (this._g = {})), firm = g.surface === SURF.SNOW && !g.patch ? W.firmAt?.(this.x, this.z) || 0 : 0; if (firm === 2) g.surface = SURF.ROAD; this.surface = g.surface; this.nx = g.nx; this.ny = g.ny; this.nz = g.nz; this.patch = g.patch;
    const len = Math.min(1, Math.hypot(I.x, I.z)), dx = len > 1e-3 ? I.x / Math.hypot(I.x, I.z) : 0, dz = len > 1e-3 ? I.z / Math.hypot(I.x, I.z) : 0; this.crouch = damp(this.crouch, I.crouch ? 1 : 0, 10, h);
    const deep = g.surface === SURF.SNOW && !g.patch && !firm ? 1 : 0; this.wade = damp(this.wade, deep, 5, h); const climb = -(g.nx * dx + g.nz * dz) / Math.max(0.2, g.ny); this.slope = damp(this.slope, climb, 8, h);
    let top = (I.run >= 2 ? 6.6 : I.run >= 1 ? 3.9 : 1.55) * len * (this.boost || 1); top *= (1 - 0.42 * this.wade) * (1 - 0.45 * this.crouch) * clamp(1 - climb * 0.75, 0.25, 1.12); if (I.face !== null && I.face !== undefined && len > 0.1) { const rel = Math.abs(wrapAngle(Math.atan2(dx, dz) - I.face)); top *= lerp(1, 0.62, smooth(0.6, 2.4, rel)); }
    const tan = Math.sqrt(1 - g.ny * g.ny) / g.ny; this.sliding = this.grounded && ((tan > 0.95 && g.surface !== SURF.WOOD && g.surface !== SURF.FLOOR) || (g.surface === SURF.ICE && tan > 0.12));
    if (this.grounded) {
      const k = this.sliding ? 0.7 : (GRIP[g.surface] || 13), a = len > 0.02 ? k : k * 1.15; this.vx = damp(this.vx, dx * top, a, h); this.vz = damp(this.vz, dz * top, a, h);
      if (this.sliding) { this.vx += g.nx * 9.81 * g.ny * h * 1.1; this.vz += g.nz * 9.81 * g.ny * h * 1.1; }
      if (I.jump && !this._jumped) { this.vy = 3.9 * GRAV.j; this.grounded = false; this._jumped = true; this.airT = 0; this.onJump?.(); } if (!I.jump) this._jumped = false;
    } else { this.vx += dx * 5 * h * len; this.vz += dz * 5 * h * len; this.vy -= 9.81 * h * 1.25 * GRAV.k; this.airT += h; }
    this.x += this.vx * h; this.z += this.vz * h; const gy = W.topAt(this.x, this.z, this.y, 0.45);
    if (this.grounded) { if (gy < this.y - 0.42 - 0.3 * Math.hypot(this.vx, this.vz) * h * 8) { this.grounded = false; this.airT = 0; this.vy = Math.min(0, this.vy); } else { this.y = damp(this.y, gy, gy > this.y ? 22 : 26, h); if (Math.abs(this.y - gy) < 0.012 || gy > this.y + 0.3) this.y = gy; this.vy = 0; } }
    else { this.y += this.vy * h; if (this.y <= gy) { const v = -this.vy; this.y = gy; this.vy = 0; this.grounded = true; this.fallV = v; if (this.airT > 0.12) this.onLand?.(v); this.airT = 0; } }
    if (this.physics) { const p = this._p || (this._p = { x: 0, y: 0, z: 0 }); p.x = this.x; p.y = this.y; p.z = this.z; const c = this.physics.capsule(p, this.r, this.h - 0.5 * this.crouch, 0.4); if (c) { const vn = this.vx * c.nx + this.vz * c.nz; if (vn < 0) { this.vx -= c.nx * vn; this.vz -= c.nz * vn; } this.x = p.x; this.z = p.z; this.bump = c.c; } else this.bump = null; }
    this.speed = Math.hypot(this.vx, this.vz); const face = I.face !== null && I.face !== undefined ? I.face : len > 0.05 ? Math.atan2(dx, dz) : null; if (face !== null) this.yaw = dampAngle(this.yaw, face, I.face !== null && I.face !== undefined ? 16 : this.speed > 4 ? 8 : 11, h);
  }
}
