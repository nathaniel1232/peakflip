// What the player's hands do: facing somebody, blocking, slipping, combinations, aiming, shooting, throwing. Mixed into Player.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { WEAPONS } from './combat.js';
import { THINGS } from './things.js';
import { clamp, lerp, wrapAngle } from '../core/math.js';

const V = new THREE.Vector3();
export const Arms = {
  _lockOn(want, I, dt) {
    if (!want) { this.lock = null; return; } if (this.lock && (this.lock.removed || this.lock.dead || this.lock.ko || this.distTo(this.lock) > 11)) this.lock = null; if (!this.lock) { const o = G.combat.pick(this, 9, 0.7, G.cam.viewYaw); if (o) { this.lock = o; o.noticed?.(this); } }
    if (this.lock) { const a = Math.atan2(this.lock.x - this.x, this.lock.z - this.z), e = wrapAngle(a - G.cam.yaw); if (Math.abs(I.lookX) > 0.05) { const o = G.combat.pick(this, 7, 1.2, G.cam.viewYaw - I.lookX * 9); if (o && o !== this.lock) this.lock = o; } G.cam.yaw += e * (1 - Math.exp(-5 * dt)); this.char?.lookAt?.(V.set(this.lock.x, this.lock.y + 1.6, this.lock.z)); }
  },
  /** Space while facing someone: tap to slip a blow, hold to cover up. */
  _guard(dt, I, mx, my) {
    if (I.pressed('jump')) this._gT = 0; if (I.down('jump')) { this._gT = (this._gT || 0) + dt; if (this._gT > 0.14 && !this.guard) { this.guard = true; this.char?.play('block', { fade: 0.07, loop: true, upper: true }); } } else if (this.guard) this._unguard();
    if (I.released('jump') && (this._gT || 0) <= 0.16 && this.stamina > 6 && this.stagger <= 0) { const yaw = this.yaw, sx = -Math.cos(yaw), sz = Math.sin(yaw), side = mx || (Math.random() < 0.5 ? -1 : 1), back = my < -0.3; this.foot.vx = back ? -Math.sin(yaw) * 5 : sx * side * 4.6; this.foot.vz = back ? -Math.cos(yaw) * 5 : sz * side * 4.6; this.invuln = 0.3; this.stamina -= 7; this.free = 0.16; this.char?.play('slip', { upper: true, mirror: side > 0, fade: 0.05 }); G.audio?.play('cloth', { ...this._at(), vol: 0.4, rate: 1.2 }); const o = this.lock; if (o && o.striking > 0) { this.counter = 0.9; G.audio?.play('whoosh', { ...this._at(), vol: 0.5, rate: 0.8 }); G.slow?.(0.35, 0.28); } }
    if (this.counter > 0) this.counter -= dt;
  },
  _unguard() { if (this.guard) { this.guard = false; this.char?.stop(0.12); } },
  _attack(dt, I, w) {
    if (this.zone) { this.atkHeld = 0; this.queued = false; if (I.pressed('attack')) this._zoneNote(); return; } if (w.gun || (w.thrown && !w.thrownToo)) return this._shoot(dt, I, w, w.gun ? this.aiming || this.raise > 0 : true); if (w.thrownToo && I.down('aim') && !this.lock) return this._shoot(dt, I, w, true); if (!this.able) { this.atkHeld = 0; this.queued = false; return; }
    if (I.down('attack')) this.atkHeld += dt; const heavy = this.atkHeld > 0.3, tap = I.released('attack') && this.atkHeld <= 0.3; if (!I.down('attack')) this.atkHeld = 0; if (tap) this.queued = true; if (!(this.queued || heavy) || this.free > 0) return; if (this.approach) return; const late = this.free > -0.28; // hitting in rhythm keeps the combination going
    if (!heavy) { const t = this.lock || G.combat.pick(this, 3.8, 0.75, Math.hypot(I.moveX, I.moveY) > 0.2 ? this.yaw : G.cam.viewYaw) || G.combat.pick(this, 2.4, 1.6); if (t && this.distTo(t) > 1.75 + (w.reach || 0) && this.distTo(t) < 4) { this.approach = { o: t, t: 0.75 }; this.queued = false; return; } }
    if (this.foot.speed > 4.6 && I.down('sprint') && tap) { const t = G.combat.pick(this, 3.4, 0.6); if (t) { this.queued = false; this.free = 0.8; G.combat.tackle(this, t); return; } }
    let mv; if (heavy) { mv = w.heavy; this.combo = 0; this.atkHeld = -9; } else { if (!late) this.combo = 0; mv = w.combo[this.combo % w.combo.length]; if (w === WEAPONS.fists && this.combo === 2 && this.lock && this.distTo(this.lock) < 0.95) mv = 'headbutt'; this.combo++; } this.queued = false; this.lastSwing = G.time; const k = this.counter > 0 ? 1.8 : 1; this.counter = 0; this.cover.leave(); this.free = G.combat.melee(this, mv, { target: this.lock, scale: (w.scale || 1) * k, breaks: w.breaks }); if (this.combo >= w.combo.length && !heavy) { this.free += 0.16; this.combo = 0; }
  },
  /** A thing in the hand does not last for ever. */
  onBlow() { const w = this.W, h = this.inv[this.weapon], T = w.thing && THINGS[w.thing]; if (!T || !h || w.breaks) return; h.uses = (h.uses ?? T.uses) - 1; if (h.uses > 0) return; const s = this.yaw, x = this.x + Math.sin(s) * 0.8, z = this.z + Math.cos(s) * 0.8; G.audio?.play('crash_wood', { x, y: this.y + 1.2, z, vol: 0.8 }); G.fx?.burst('impact', x, this.y + 1.2, z, { color: 0xa9794a, size: 1.4 }); G.hud?.help?.(`The ${T.name.toLowerCase()} is finished`, 2); this.onWeaponBroke(this.weapon); },
  /** Puts what is in the hand on the ground, if it is a thing. */
  dropWeapon(note = true) { const id = this.weapon, w = WEAPONS[id], h = this.inv[id]; if (!w?.thing || !h) return false; G.things?.add(w.thing, { x: this.x + Math.sin(this.yaw) * 0.5, y: this.y + 0.7, z: this.z + Math.cos(this.yaw) * 0.5, vx: Math.sin(this.yaw), vy: 0.6, vz: Math.cos(this.yaw), uses: h.uses, ammo: (h.ammo || 0) + (h.mag || 0) }); if (note) G.audio?.play('cloth', { vol: 0.35 }); this.onWeaponBroke(id); return true; },

  // ---- guns and things to throw ------------------------------------------------------------------------------------------
  _shoot(dt, I, w, ready) {
    const h = this.inv[this.weapon]; if (!h || this.zone) return; if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { const n = Math.min(w.mag - h.mag, h.ammo); h.mag += n; h.ammo -= n; } return; } if (!this.able) return;
    if (w.gun && ((I.pressed('reload') && !(I.device === 'pad' && G.interact?.now.use)) || (h.mag <= 0 && I.pressed('attack'))) && h.mag < w.mag) { if (h.ammo > 0) { this.reloadT = w.reload; this.char?.play('reload', { upper: true, speed: 1.4 / w.reload }); G.audio?.play('reload', this._at()); } else if (I.pressed('attack')) G.audio?.play('dryfire', this._at()); return; }
    if (!I.pressed('attack') || this.shotT > 0) return; if (w.gun && !ready) { this.raise = 1.1; this.shotT = 0.14; G.after?.(0.13, () => { if (WEAPONS[this.weapon] === w && h.mag > 0 && !this.zone) this._fire(w, h); }); return; } this._fire(w, h);
  },
  _fire(w, h) {
    const c = G.camera, d = G.cam.dir, o = this._from || (this._from = new THREE.Vector3()), id = this.weapon; o.copy(c.position); this.raise = Math.max(this.raise, 0.9);
    if (!w.gun) { // throw
      this.shotT = w.rate || 0.7; this.char?.play(w.clip || 'throw', { upper: this.speed > 1, fade: 0.06, speed: 1.35 }); const kind = w.breaks ? 'bottle' : id, tgt = this._assist(d, 24, 0.16); G.after?.(0.2, () => {
        if (!this.inv[id]) return; const m = G.combat.muzzle(this, V), sp = w.speed || (w.scale > 1.1 ? 13 : 16); let dx, dy, dz; if (tgt && !tgt.removed) { const t0 = Math.hypot(tgt.x - m.x, tgt.z - m.z) / sp; dx = tgt.x + tgt.vx * t0 - this.vx * 0.7 * t0 - m.x; dz = tgt.z + tgt.vz * t0 - this.vz * 0.7 * t0 - m.z; dy = tgt.y + 1.45 - m.y + 4.9 * t0 * t0; } else { const L = 20; dx = o.x + d.x * L - m.x; dy = o.y + d.y * L - m.y + 4.9 * (L / sp) ** 2 * 0.8; dz = o.z + d.z * L - m.z; }
        const l = Math.hypot(dx, dy, dz); G.combat.throwAt(this, kind, m.x, m.y, m.z, dx / l, dy / l, dz / l, sp, { uses: h.uses }); G.audio?.play('whoosh', { x: m.x, y: m.y, z: m.z, vol: 0.5, rate: 1.3 }); if (id !== 'snowball') this.onWeaponBroke(id); }); return; }
    if (h.mag <= 0) return; h.mag--; this.shotT = w.rate; const tgt = w.scoped && this.aiming ? null : this._assist(d, w.range * 0.7, 0.045); let dx = d.x, dy = d.y, dz = d.z; if (tgt) { const ax = tgt.x - o.x, ay = tgt.y + (tgt.mode === 'down' ? 0.4 : 1.25) - o.y, az = tgt.z - o.z, l = Math.hypot(ax, ay, az), k = 0.55; dx = lerp(dx, ax / l, k); dy = lerp(dy, ay / l, k); dz = lerp(dz, az / l, k); const m = Math.hypot(dx, dy, dz); dx /= m; dy /= m; dz /= m; }
    const back = Math.max(0, (this.x - o.x) * dx + (this.y + 1.4 - o.y) * dy + (this.z - o.z) * dz); this.char?.play('shoot_pistol', { upper: true, fade: 0.03 }); G.combat.fire(this, w, o.x + dx * back, o.y + dy * back, o.z + dz * back, dx, dy, dz, this.drunk * 0.05 + (this.speed > 3 ? 0.012 : 0) + (w.scoped && !this.aiming ? 0.02 : 0)); G.cam.recoil(w.kick, (Math.random() - 0.5) * w.kick * 0.7); G.cam.addShake(w.kick * 4); G.input.rumble(0.7, 0.4, 80); G.events.emit('crime', { kind: 'shooting', x: this.x, z: this.z, by: this, heat: 1 });
  },
  _assist(d, range, cone) { let best = null, bs = cone; const o = G.camera.position; G.physics.actorsNear(this.x, this.z, range, (a) => { const r = a.ref; if (r === this || a.type !== 'char' || r.dead || r.ko || r.friend === this) return; const dx = a.x - o.x, dy = a.y + 1.2 - o.y, dz = a.z - o.z, l = Math.hypot(dx, dy, dz), c = (dx * d.x + dy * d.y + dz * d.z) / l, an = Math.acos(clamp(c, -1, 1)) - 0.35 / l; if (an < bs) { bs = an; best = r; } }); return best; },
  onGunHit(o, head) { G.hud?.hit?.(o.dead ? 'out' : head ? 'head' : 'hit'); },
  onSnowball(o, head) { G.hud?.hit?.(head ? 'head' : 'hit'); G.events.emit('snowball', { target: o, head }); },
  _aimPose(dt, w) { const a = this.char?.aim; if (!a) return; a.on = this.aiming && !!(w.gun || w.thrown || w.thrownToo) && this.reloadT <= 0 && this.able && !this.act; a.pitch = G.cam.viewPitch; a.yaw = G.cam.viewYaw; a.weapon = w.pose || w.item || null; },
  /** Hands down: no aim, no target, no block. Everything that takes the controls away calls this, so the camera never stays zoomed in. */
  _lower() { this.lock = null; this.aiming = false; this.approach = null; this._unguard(); if (this.char?.aim) this.char.aim.on = false; },
};
