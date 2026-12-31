// Taking somebody by the collar: walk them about, knee them, or throw them. Into the harbour, if it happens to be there.
import { G } from '../core/G.js';
import { spared } from './combat.js';

export class Grab {
  constructor(p) { this.p = p; this.o = null; this.t = 0; this.cd = 0; }
  try() {
    const p = this.p, o = p.lock && p.distTo(p.lock) < 1.7 ? p.lock : G.combat.pick(p, 1.55, 1.1, p.yaw) || G.combat.pick(p, 1.55, 0.9, G.cam.viewYaw); if (!o || o.mode !== 'foot' || !o.able || o.vehicle || spared(o, p)) return false;
    if (o.guard || o.act?.k === 'attack' && Math.random() < 0.25) { G.combat.melee(p, 'shove', { target: o }); p.free = 0.5; return true; } // they saw it coming
    this.o = o; this.t = 0; this.cd = 0.25; this.max = 5.5 - Math.min(3, (o.strength ?? 0.7) * 2.4); p._lower(); p.lock = null; o.hurt({ amount: 1, type: 'punch', by: p, dx: 0, dz: 0, force: 0 }); o.char?.stop(0.05); o.char?.play('grabbed', { loop: true, fade: 0.12 }); G.audio?.play('steal', { ...p._at(), vol: 0.6 }); return true;
  }
  /** Fills foot.in while holding somebody. Returns true while it lasts. */
  update(dt, I) {
    const p = this.p, o = this.o; if (!o) return false; this.t += dt; this.cd -= dt; if (o.removed || o.dead || o.ko || o.mode !== 'foot' || !p.able || p.foot.swim) { this.drop(); return false; } const f = p.foot.in; f.run = 0; f.jump = false; f.crouch = false;
    if (this.throwing > 0) { f.x = f.z = 0; this.throwing -= dt; if (this.throwing <= 0) { this._throw(); return false; } }
    else if (I.pressed('grab') || I.pressed('ride') || I.pressed('jump')) { this.throwing = 0.3; p.busy = 0; p.char?.play('grab_throw', { fade: 0.07 }); G.audio?.play(p.sex === 'f' ? 'effort_f' : 'effort_m', { ...p._at(), vol: 0.5 }); }
    else if (I.pressed('attack') && this.cd <= 0) { this.cd = 0.62; p.char?.play('headbutt', { fade: 0.07, upper: true }); G.after(0.2, () => { if (this.o !== o) return; o.hurt({ amount: 9, type: 'punch', by: p, x: o.x, y: o.y + 1.1, z: o.z, dx: 0, dz: 0, force: 0 }); G.audio?.play('kick', { x: o.x, y: o.y + 1, z: o.z, vol: 0.7 }); G.cam?.addShake(0.16); if (this.o === o && !o.ko) o.char?.play('grabbed', { loop: true, fade: 0.12 }); }); }
    else if (this.t > this.max) { this.drop(); G.combat.melee(o, 'shove', { target: p }); return false; }
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), q = o.foot; o.stagger = Math.max(o.stagger, 0.22); q.x = p.x + s * 0.62; q.z = p.z + c * 0.62; q.y = G.world.topAt(q.x, q.z, p.y + 0.3, 0.45); if (q.y < p.y - 1) q.y = p.y; q.yaw = p.yaw + Math.PI; q.vx = p.vx; q.vz = p.vz; if (o.char && o.char.clip !== 'grabbed' && this.cd < 0.2) o.char.play('grabbed', { loop: true, fade: 0.12 }); if (p.char && p.char.clip !== 'grab_hold' && !(this.throwing > 0) && this.cd < 0.1) p.char.play('grab_hold', { loop: true, upper: true, fade: 0.12 }); return true;
  }
  _throw() { const p = this.p, o = this.o, s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = 1.25 - Math.min(0.5, (o.mass || 85) / 340); this.drop(); o.stagger = 0; o.hurt({ amount: 8, type: 'throw', by: p, x: o.x, y: o.y + 1, z: o.z, dx: s, dz: c, force: 6.8 * k, knock: true }); G.cam?.addShake(0.25); G.input?.rumble(0.6, 0.4, 120); G.events.emit('thrown', { target: o, by: p }); }
  drop() { const o = this.o; this.o = null; this.throwing = 0; if (o?.char && o.char.clip === 'grabbed') o.char.stop(0.15); if (this.p.char?.clip === 'grab_hold') this.p.char.stop(0.15); }
}
