// Cover: crouch key near a wall, a corner or a car puts your back against it. Walk along it, aim to lean out, walk away to leave.
import { G } from '../core/G.js';
import { clamp, wrapAngle } from '../core/math.js';

const GAP = 0.37;
export class Cover {
  constructor(p) { this.p = p; this.on = false; this.nx = 0; this.nz = 1; this.low = false; this.edge = 0; this.away = 0; this.lean = 0; this.t = 0; }
  _ray(x, z, dx, dz, max, y = 0.55) { const p = this.p, h = G.physics.raycast(x, p.y + y, z, dx, 0, dz, { max, terrain: false, actors: true, ignore: p }); if (!h || !h.ref) return null; if (h.kind === 'actor') return h.ref.type === 'vehicle' && h.ref.box && Math.hypot(h.ref.vx || 0, h.ref.vz || 0) < 1 ? h : null; return h.ref.type === 'cyl' && h.ref.r < 0.3 ? null : h; }
  /** Back against the nearest thing in one of a few directions. */
  try() {
    const p = this.p, base = [p.yaw, G.cam.viewYaw, p.yaw + 0.7, p.yaw - 0.7, p.yaw + 1.57, p.yaw - 1.57, p.yaw + Math.PI]; let best = null, bd = 1e9; base.forEach((a, i) => { const h = this._ray(p.x, p.z, Math.sin(a), Math.cos(a), i < 2 ? 1.25 : 0.85); if (h && Math.abs(h.ny) < 0.5 && h.t + i * 0.12 < bd) { bd = h.t + i * 0.12; best = h; } }); if (!best) return false;
    this.on = true; this.nx = best.nx; this.nz = best.nz; this.away = 0; this.lean = 0; this.edge = 0; this.t = 0; this.low = !this._ray(p.x, p.z, -this.nx, -this.nz, 1.7, 1.42); p.sneak = false; G.audio?.play('cloth', { ...p._at(), vol: 0.5 }); G.events.emit('cover', { on: true, low: this.low }); return true;
  }
  leave() { if (!this.on) return; this.on = false; this.lean = 0; this.p.sneak = this.low && G.input.down('crouch'); G.events.emit('cover', { on: false }); }
  /** Fills foot.in. mx, mz: wanted direction in the world. Returns the loop the body should play. */
  update(dt, mx, mz, want, aim, I) {
    const p = this.p, f = p.foot, i = f.in, tx = this.nz, tz = -this.nx; this.t += dt; if (f.swim || !p.able || p.act) { this.leave(); return null; }
    const along = want > 0.15 ? mx * tx + mz * tz : 0, out = want > 0.15 ? mx * this.nx + mz * this.nz : 0; this.away = out > 0.6 ? this.away + dt : 0; if (this.away > 0.16 || (I.pressed('crouch') && this.t > 0.2)) { this.leave(); return null; }
    const here = this._ray(p.x, p.z, -this.nx, -this.nz, 1.15); if (here) { const k = 1 - Math.exp(-14 * dt); let nx = this.nx + (here.nx - this.nx) * k, nz = this.nz + (here.nz - this.nz) * k; const l = Math.hypot(nx, nz) || 1; this.nx = nx / l; this.nz = nz / l; this.d = here.t; this.lost = 0; if (!aim) this.low = !this._ray(p.x, p.z, -this.nx, -this.nz, 1.7, 1.42); } else { this.d = GAP; if (!this.lean && (this.lost = (this.lost || 0) + dt) > 0.35) { this.leave(); return null; } }
    let side = 0; if (Math.abs(along) > 0.25 && !aim) { side = Math.sign(along); if (!this._ray(p.x + tx * side * 0.42, p.z + tz * side * 0.42, -this.nx, -this.nz, 1.3)) { this.edge = side; side = 0; } else this.edge = 0; }
    // leaning: over the top when it is low, round the nearer corner when it is high
    let push = clamp((GAP - this.d) * 5, -1, 1), go = side * Math.abs(along); if (aim && !this.low) { const want = this._corner(); if (!this.lean && want) this.lean = want; if (this.lean) { const h = this._ray(p.x + tx * Math.sign(this.lean) * -0.18, p.z + tz * Math.sign(this.lean) * -0.18, -this.nx, -this.nz, 1.3); go = h ? Math.sign(this.lean) : 0; push = 0; } else push = 0.6 * (this.d < 0.8 ? 1 : 0); } else if (this.lean) { const h = this._ray(p.x, p.z, -this.nx, -this.nz, 1.3); if (h) this.lean = 0; else go = -Math.sign(this.lean); }
    i.x = tx * go + this.nx * push; i.z = tz * go + this.nz * push; const l = Math.hypot(i.x, i.z); if (l > 1) { i.x /= l; i.z /= l; } i.run = this.lean ? 0.5 : 0; i.crouch = this.low && !aim; i.jump = false; const moving = Math.abs(go) > 0.2; i.face = aim ? G.cam.viewYaw : moving ? Math.atan2(tx * go, tz * go) : Math.atan2(this.nx, this.nz);
    return aim || moving || Math.abs(wrapAngle(p.yaw - Math.atan2(this.nx, this.nz))) > 0.5 ? null : this.low ? 'cover_low' : 'cover_high';
  }
  /** Which way the nearer corner is: -1, 1 or 0 when the wall goes on. The side the camera looks past comes first. */
  _corner() { const p = this.p, tx = this.nz, tz = -this.nx, v = G.cam.viewYaw, first = Math.sin(v) * tx + Math.cos(v) * tz > 0 ? 1 : -1; for (const d of [0.3, 0.55, 0.85, 1.15]) for (const s of [first, -first]) if (!this._ray(p.x + tx * s * d, p.z + tz * s * d, -this.nx, -this.nz, 1.3)) return s; return 0; }
}
