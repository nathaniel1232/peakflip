// Getting over and onto things: vaults, climbs up to 2.2 m, out of the water, bonnets, ladders, and the roll that saves your knees.
// probe() looks at what is in front, start() moves the body along a path that fits the clip in moves.js. The feet body is driven meanwhile (foot.drive).
import { G } from '../core/G.js';
import { SURF } from '../world/heightfield.js';
import { DRAFT } from './foot.js';
import { HIGH, MID, RUNG, path } from './moves.js';
import { clamp, smooth, wrapAngle } from '../core/math.js';

const UP = 2.25, AT = [0, 0], RAY = { max: 2, terrain: false, ignore: null };
/** Where a horizontal line enters and leaves an upright box: [t0, t1] or null. */
export function through(ox, oz, dx, dz, c, hx = c.hx, hz = c.hz, co = c.c ?? Math.cos(c.rot), si = c.s ?? Math.sin(c.rot)) {
  const px = ox - c.x, pz = oz - c.z, u = px * co - pz * si, w = px * si + pz * co, du = dx * co - dz * si, dw = dx * si + dz * co; let t0 = -1e9, t1 = 1e9; for (const [p, d, h] of [[u, du, hx], [w, dw, hz]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) return null; continue; } const a = (-h - p) / d, b = (h - p) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } return t0 < t1 ? [t0, t1] : null;
}
export class Moves {
  constructor(p) { this.p = p; this.on = null; this.plats = []; }

  /** What can be done about the thing ahead: { k: 'vault' | 'over' | 'low' | 'high', top, d, thick, stand, slide } or null. */
  probe(yaw, reach = 1.1) {
    const p = this.p, f = p.foot, W = G.world, ph = G.physics, s = Math.sin(yaw), c = Math.cos(yaw), wet = f.swim || f.depth > 0.6, D = f.swim ? DRAFT : f.depth, y0 = f.y, max = y0 + (wet ? Math.max(UP, D + 1.75) : UP); /* in water it is the surface that counts, not the feet */ RAY.max = reach + 0.35; RAY.ignore = p;
    let d = 1e9, top = -1e9, ref = null; for (const h of wet ? [D - 0.3, D + 0.15, D + 0.7, D + 1.3, D + 1.8] : [0.32, 0.6, 1, 1.5, 2, 2.3]) { const q = ph.raycast(f.x, y0 + h, f.z, s, 0, c, RAY); if (!q || !q.ref || q.t > reach + 0.3) continue; const t = q.ref.y + q.ref.hy; if (q.t < d - 0.3) { d = q.t; top = t; ref = q.ref; } else if (q.t < d + 0.45) { if (t > top) { top = t; ref = q.ref; } d = Math.min(d, q.t); } }
    if (ref && (top > max || ref.tag === 'tree')) return null;
    // a step in the ground, a floor or a roof edge
    let led = 1e9, ly = 0, was = y0; for (let e = 0.2; e <= reach + 0.35; e += 0.1) { const g = W.topAt(f.x + s * e, f.z + c * e, max, 0); if (wet ? g > y0 + D + 0.12 : g > y0 + 0.45 && g - was > 0.3) { led = e; ly = g; break; } was = g; }
    let stand = false, thick = 3; if (ref && d <= led + 0.35) { const g = W.topAt(f.x + s * (d + 0.32), f.z + c * (d + 0.32), top + 0.05, 0.1); if (ref.type === 'cyl') thick = ref.r * 2; else { const q = through(f.x, f.z, s, c, ref); thick = q ? q[1] - q[0] : 0.2; } if (g > top - 0.16) { stand = true; top = g; thick = Math.max(thick, 1); } } else if (led < 1e9) { d = led; top = ly; stand = true; ref = null; } else return this._car(s, c, reach);
    const rise = top - y0; if (rise < 0.34 || top > max) return null; if (!wet && rise < 0.5 && stand) return null; const o = { s, c, d, top, thick, stand, ref, wet, rise };
    if (!wet && rise <= 1.36 && thick < 0.95 && !(stand && !ref) && this._clear(o, d + thick + 0.75, 0.62)) { o.k = 'vault'; return o; } if (!this._clear(o, d + 0.75, 0.9)) return null;
    const need = o.wet ? rise - D + 0.4 : rise; if (!stand && thick < 0.5) { o.k = 'over'; if (!this._clear(o, d + thick + 0.6, 0.9)) return null; } else o.k = need > 1.45 ? 'high' : 'low'; return o;
  }
  /** Is there room above the edge, all the way across? */
  _clear(o, far, h) { const f = this.p.foot, y = o.top + h, q = G.physics.raycast(f.x, y, f.z, o.s, 0, o.c, { max: far, terrain: false, ignore: this.p }); if (q) return false; return !G.physics.raycast(f.x, f.y + 0.9, f.z, 0, 1, 0, { max: Math.max(0.1, y - f.y - 0.9), terrain: false, ignore: this.p }); }
  /** Across the bonnet of a parked car, or over a bicycle. */
  _car(s, c, reach) {
    const f = this.p.foot; if (f.swim) return null; let best = null; G.physics.actorsNear(f.x + s, f.z + c, 1.6, (a) => { if (a.type !== 'vehicle' || !a.box || Math.hypot(a.vx || 0, a.vz || 0) > 2 || a.h > 1.75) return; const q = through(f.x, f.z, s, c, a, a.hx, a.hz, Math.cos(a.rot), Math.sin(a.rot)); if (!q || q[0] > reach + 0.4 || q[1] < 0 || q[1] - q[0] > 2.3) return; if (!best || q[0] < best.d) best = { s, c, d: Math.max(0.05, q[0]), thick: q[1] - q[0], top: a.y + Math.min(a.h, 0.92), rise: Math.min(a.h, 0.92), k: 'vault', slide: a.h > 1.2, ref: a, wet: false }; });
    return best && this._clear(best, best.d + best.thick + 0.7, 0.9) ? best : null;
  }

  /** Jump key: true when something was found to climb. */
  go(yaw) { const f = this.p.foot; if (this.on || !(f.grounded || f.vy < 2)) return false; const q = this.probe(yaw, f.speed > 3.6 ? 1.5 : 1.0); if (!q) return false; this.start(q); return true; }
  start(q) { const f = this.p.foot; f.yaw = Math.atan2(q.s, q.c); this.p.sneak = false; if (q.k === 'vault') this._vault(q); else this._climb(q); }
  _begin(name) { const p = this.p; this.on = name; p.act = name; p._lower(); p.foot.glide = 0; p.foot.grounded = true; p.foot.swim = false; p.foot.under = 0; }
  end() { const f = this.p.foot; this.on = null; this.p.act = null; f.drive = null; }

  _vault(q) {
    const p = this.p, f = p.foot, x0 = f.x, y0 = f.y, z0 = f.z, L = q.d + q.thick + 0.62, v = clamp(f.speed, 3.4, 6.4), T = clamp(L / v, 0.42, 0.95) + (q.slide ? 0.12 : 0), cross = q.top - (q.slide ? 0.2 : 0.36), ye = G.world.topAt(x0 + q.s * L, z0 + q.c * L, q.top, 0.1), a = (q.d + q.thick * 0.2) / L * 0.9, b = Math.max(a + 0.05, (q.d + q.thick * 0.8) / L); let t = 0;
    this._begin('vault'); p.char?.play('vault', { fade: 0.06, speed: 0.62 / T }); G.audio?.play(q.slide ? 'car_thump' : 'cloth', { ...p._at(), vol: 0.5 }); if (q.slide) q.ref.ref?.bash?.(0, p);
    f.drive = (dt) => { t += dt; const u = Math.min(1, t / T), y = u < a ? y0 + (Math.max(cross, y0) - y0) * Math.sin(u / a * Math.PI / 2) : u < b ? Math.max(cross, y0) : null; f.x = x0 + q.s * L * u; f.z = z0 + q.c * L * u; f.vx = q.s * L / T; f.vz = q.c * L / T;
      if (y !== null) { f.vy = 0; f.y = y; } else { const k = (u - b) / (1 - b), top = Math.max(cross, y0); if (top - ye > 1.5) { this._drop(q, 1); return; } f.y = top + (ye - top) * k * k; f.vy = -2 * (top - ye) * k; } if (u >= 1) { f.y = ye; this.end(); f.vx = q.s * v; f.vz = q.c * v; f.vy = 0; p._stepSound(0.5); } };
  }
  _drop(q, v) { const f = this.p.foot; this.end(); f.grounded = false; f.airT = 0.12; f.vx = q.s * Math.max(2.2, v); f.vz = q.c * Math.max(2.2, v); f.vy = -0.5; this.p.char?.stop(0.2); }

  _climb(q) {
    const p = this.p, f = p.foot, H = q.k === 'low' ? MID : HIGH, x0 = f.x, y0 = f.y, z0 = f.z, ex = x0 + q.s * q.d, ez = z0 + q.c * q.d, T = H.T * (q.wet ? 1.2 : 1), over = q.k === 'over', add = over ? q.thick : 0; let t = 0, s1 = false; if (!q.stand && !over && q.ref?.type === 'box') this._platform(q);
    this._begin('climb'); p.char?.play(q.k === 'low' ? 'climb_low' : 'climb_high', { fade: 0.1, speed: H.T / T }); G.audio?.play('cloth', { ...p._at(), vol: 0.6 }); if (q.wet) { G.audio?.play('splash', { ...p._at(), vol: 0.35, rate: 1.2 }); G.water?.splash?.(x0, z0, 0.6); }
    f.drive = (dt) => {
      t += dt; const u = Math.min(1, t / T), k = smooth(0, 0.2, u), a = path(H.P, u, AT); let y = q.top - a[0], z = a[1]; const px = ex + q.s * (z + (z > 0 ? add : 0)), pz = ez + q.c * (z + (z > 0 ? add : 0)), ox = f.x, oz = f.z, oy = f.y; f.x = x0 + (px - x0) * k; f.y = y0 + (y - y0) * k; f.z = z0 + (pz - z0) * k; if (dt > 0) { f.vx = (f.x - ox) / dt; f.vz = (f.z - oz) / dt; f.vy = (f.y - oy) / dt; }
      if (!s1 && u > 0.5) { s1 = true; G.audio?.play(p.sex === 'f' ? 'effort_f' : 'effort_m', { ...p._at(), vol: 0.35 }); } if (u >= 1) { if (over) { this._drop(q, 2.4); return; } f.y = q.top; this.end(); f.vx = q.s * 1.2; f.vz = q.c * 1.2; f.vy = 0; f.grounded = true; p._stepSound(0.4); } };
  }
  /** The top of a crate or a container is no floor yet: make one, and take it away when nobody is near. */
  _platform(q) { const c = q.ref; if (this.plats.some((o) => o.c === c)) return; this.plats.push({ c, x: c.x, z: c.z, r: Math.hypot(c.hx, c.hz) + 5, f: G.world.addPlatform({ x: c.x, z: c.z, rot: c.rot, w: c.hx * 2 + 0.1, d: c.hz * 2 + 0.1, y: c.y + c.hy, surface: c.data?.surface ?? SURF.WOOD }) }); }
  tidy() { const p = this.p; for (let i = this.plats.length - 1; i >= 0; i--) { const o = this.plats[i]; if (Math.hypot(p.x - o.x, p.z - o.z) > o.r || !o.c._cells.length) { G.world.removePatch(o.f); this.plats.splice(i, 1); } } }

  // ---- on the ground -------------------------------------------------------------------------------------------------
  roll(yaw = this.p.yaw, v = 4.9) {
    const p = this.p, f = p.foot; if (this.on || f.swim || !f.grounded) return false; const s = Math.sin(yaw), c = Math.cos(yaw), T = 0.74; let t = 0; this._begin('roll'); f.yaw = yaw; p.invuln = Math.max(p.invuln, 0.36); p.stamina = Math.max(0, p.stamina - 8); p.char?.play('roll', { fade: 0.05 }); G.audio?.play('bodyfall', { ...p._at(), vol: 0.22, rate: 1.4 });
    f.drive = (dt) => { t += dt; const u = t / T, w = v * (u < 0.7 ? 1 : 1 - (u - 0.7) * 1.4); f.vx = s * w; f.vz = c * w; f.x += f.vx * dt; f.z += f.vz * dt; f.h = 1; f._bumpInto(dt); f.h = 1.75; const g = G.world.topAt(f.x, f.z, f.y, 0.45); if (g < f.y - 0.6) { this.end(); f.grounded = false; f.vy = 0; p.char?.stop(0.2); return; } f.y += (g - f.y) * (1 - Math.exp(-24 * dt)); f.vy = 0; if (u >= 1) this.end(); }; return true;
  }

  // ---- ladders ----------------------------------------------------------------------------------------------------------
  /** l = { x, z, y0, y1, yaw }: foot of the ladder, its lower and upper end, and the way a climber looks. */
  ladder(l) {
    const p = this.p, f = p.foot, s = Math.sin(l.yaw), c = Math.cos(l.yaw), x = l.x - s * 0.36, z = l.z - c * 0.36; let y = clamp(f.y > l.y1 - 0.6 ? l.y1 - 1.15 : f.y, l.y0 - DRAFT, l.y1 - 1.1), k = 0; this._begin('ladder'); f.yaw = l.yaw; p.char?.play('ladder', { loop: true, fade: 0.15 }); const x0 = f.x, z0 = f.z, yw = f.y; let q = 0;
    f.drive = (dt) => {
      const I = G.input, my = p.script ? 1 : I.moveY, v = my * (I.down('sprint') ? 2.1 : 1.25); k = Math.min(1, k + dt / 0.25); y += v * dt; f.x = x0 + (x - x0) * k; f.z = z0 + (z - z0) * k; f.y = yw + (y - yw) * k; f.vx = f.vz = 0; f.vy = v; f.yaw += wrapAngle(l.yaw - f.yaw) * (1 - Math.exp(-14 * dt)); const L = p.char?.layers?.find((o) => o.clip.name === 'ladder'); if (L) L.speed = v / RUNG; q += Math.abs(v) * dt; if (q > 0.3) { q = 0; G.audio?.play('step_metal', { ...p._at(), vol: 0.18, rate: 1.2 }); }
      if (y > l.y1 - 1.1) { this.end(); p.char?.stop(0.1); const top = G.world.topAt(x + s * 0.8, z + c * 0.8, l.y1 + 0.3, 0.2); this._climb({ s, c, d: 0.36, top: Math.abs(top - l.y1) < 0.6 ? top : l.y1, thick: 2, stand: true, k: 'low', wet: false }); return; }
      const low = Math.max(l.y0, G.world.topAt(x, z, y + 0.3, 0.3)); if (y < l.y0 - DRAFT || (y <= low && my < 0) || I.pressed('jump') || I.pressed('crouch')) { this.end(); p.char?.stop(0.2); f.grounded = false; f.vx = -s * 1.2; f.vz = -c * 1.2; f.vy = 0; } };
  }
}
/** Registers a ladder that the player can use. Returns the two offers, for G.interact.remove. */
export function addLadder(l) { const act = (p) => p.moves.ladder(l), when = (p) => p.mode === 'foot' && !p.act; return [{ x: l.x, y: l.y0, z: l.z, h: 2.4, label: 'Climb the ladder' }, { x: l.x + Math.sin(l.yaw) * 0.5, y: l.y1, z: l.z + Math.cos(l.yaw) * 0.5, h: 1, label: 'Climb down' }].map((o) => G.interact.add({ ...o, r: 1.3, key: 'use', prio: 0.2, act, when })); }
