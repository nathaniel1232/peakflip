// A living person in the world: body physics, health, falling over, what they hold, steps and sound.
// The player and every other character extend this. The visible body itself is G.chars (src/chars/chars.js).
import * as THREE from 'three';
import { G } from '../core/G.js';
import { SURF } from '../world/heightfield.js';
import { FootBody } from '../player/foot.js';
import { clamp, sat, damp, dampAngle, wrapAngle } from '../core/math.js';

let NEXT = 1;
const STEP = { [SURF.GRASS]: 'step_grass', [SURF.WOOD]: 'step_wood', [SURF.FLOOR]: 'step_floor', [SURF.ROAD]: 'step_asphalt', [SURF.ROCK]: 'step_rock', [SURF.PAVE]: 'step_pave', [SURF.METAL]: 'step_metal', [SURF.GRAVEL]: 'step_gravel', [SURF.SAND]: 'step_sand', [SURF.FOREST]: 'step_forest', [SURF.WATER]: 'step_water', [SURF.TURF]: 'step_turf', [SURF.TRACK]: 'step_turf' };
/** Nobody of these can be hurt, robbed, carried off or knocked over, wherever they are. */
export const MINORS = new Set(['pupil', 'russ', 'junior', 'footballer', 'child', 'kid']);
/** True for people under 18 and pupils, and for everybody on safe ground (schools, kindergartens, Justvikbanen, churches). */
export const untouchable = (p) => !!p && !p.isPlayer && (p.minor || !!G.safe?.(p.x, p.z));
// no skis here: fields that shared code may still look at
const NOSKI = { in: {}, kit: {}, speed: 0, air: false, airT: 0, wax: 1, skill: 1, wobble: 0, surface: 0, patch: null, reset() {}, knock() {}, update() {}, collide() {} };

export class Person {
  /** o = { look, role, name, tier:'hero'|'npc', x, z, y, yaw, hp } */
  constructor(o = {}) {
    this.id = NEXT++; this.role = o.role || 'local'; this.name = o.name || ''; this.tier = o.tier || 'npc'; this.isPlayer = false; this.look = o.look || null; this.sex = o.look?.sex || 'm'; this.minor = !!(o.minor || o.look?.minor || MINORS.has(this.role)); this.spared = this.minor; this.x = o.x || 0; this.z = o.z || 0; this.y = o.y ?? G.world.topAt(this.x, this.z, (G.world.baseAt?.(this.x, this.z) ?? 0) + 1); this.yaw = o.yaw || 0; this.vx = this.vy = this.vz = 0; this.speed = 0;
    this.maxHp = o.hp || 100; this.hp = this.maxHp; this.armor = 0; this.dead = false; this.ko = false; this.stagger = 0; this.guard = false; this.guardT = 0; this.invuln = 0; this.drunk = 0; this.held = null; this.busy = 0; this.lastHitBy = null; this.lastHitT = -99; this.mass = 85; this.ski = NOSKI; this.hasSkis = this.board = false;
    this.foot = new FootBody(G.world, G.physics); this.foot.onLand = (v) => this._footLand(v); this.foot.onSplash = (v) => this._splash?.(v);
    this.mode = 'foot'; this.char = G.chars ? G.chars.create({ look: this.look, tier: this.tier, x: this.x, z: this.z, y: this.y, yaw: this.yaw }) : null; if (this.char) { this.char.owner = this; this.char._record = () => {}; if (this.char.rec) G.physics?.dropActor(this.char.rec); } this.pos = new THREE.Vector3(this.x, this.y, this.z);
    this.actor = { id: 'p' + this.id, ref: this, type: 'char', x: this.x, y: this.y, z: this.z, r: 0.34, h: 1.75, vx: 0, vz: 0 }; G.physics?.setActor(this.actor); this._stepD = 0; this.far = false; this.downT = 0; this.foot.reset(this.x, this.z, this.yaw, this.y);
  }
  get onSkis() { return false; }
  get down() { return this.mode === 'down'; }
  get able() { return !this.dead && !this.ko && this.mode !== 'down' && this.stagger <= 0; }

  // ---- changing how we move ------------------------------------------------------------------------------------------
  toSkis() { return false; }
  toFoot() { this.foot.reset(this.x, this.z, this.yaw, this.y); this.mode = 'foot'; return true; }
  /** Handed over to a vehicle, bar stool or scene. That code then moves the person with place(). */
  hold(mode, charMode = null) { this.mode = mode; this.vx = this.vy = this.vz = this.speed = 0; if (this.char && charMode) this.char.mode = charMode; }
  place(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; if (this.mode === 'foot') this.foot.reset(x, z, yaw, y); this._sync(0); }
  setLook(look) { if (!look) return; this.look = look; this.sex = look.sex || this.sex; this.char?.setLook(look); }
  take(item) { this.held = item; this.char?.hold(item, 'R'); }
  _gear() {} // kept for callers from before

  // ---- getting hurt ----------------------------------------------------------------------------------------------------
  /**
   * h = { amount, type, by, x, y, z, dx, dz, force, knock }. dx, dz: direction of the blow. force: m/s given to the body.
   * Returns the damage actually done. Pupils and people on safe ground only step back.
   */
  hurt(h) {
    if (this.dead || this.invuln > 0) return 0; const by = h.by || null, d = Math.hypot(h.dx || 0, h.dz || 0) || 1, dx = (h.dx || 0) / d, dz = (h.dz || 0) / d; if (untouchable(this)) { this.onSpared?.(by, h); if (this.mode === 'foot' && d > 0.01) this.shove(dx * 0.9, dz * 0.9); return 0; }
    let amt = h.amount || 0; const front = -(Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) > 0.25, melee = h.type === 'punch' || h.type === 'kick' || h.type === 'club';
    if (melee && this.guard && front && this.able) { amt *= 0.18; this.guardT = 0.35; G.audio?.play('thud', { ...this._at(), vol: 0.5, rate: 1.3 }); if (h.type !== 'club' || Math.random() < 0.5) { this.shove(dx * 1.2, dz * 1.2); this._emitHit(h, amt, dx, dz); this.hp -= amt; return amt; } }
    if (this.armor > 0 && h.type === 'bullet') { const a = Math.min(this.armor, amt * 0.75); this.armor -= a; amt -= a; } this.hp -= amt; this.lastHitBy = by; this.lastHitT = G.time; this.lastHitType = h.type; const force = h.force ?? 1.5, y = h.y ?? this.y + 1.2; this._emitHit(h, amt, dx, dz);
    if (this.hp <= 0) this._out(h, dx, dz, force); else if (h.knock || force > 4.2) this.knockdown(dx * force, Math.min(3.2, force * 0.35), dz * force, h); else { this.shove(dx * force, dz * force); if (this.mode === 'foot' && !this.foot.swim) { const back = Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz > 0; this.char?.play(y > this.y + 1.45 ? 'hit_head' : back ? 'hit_back' : 'hit_front', { fade: 0.05, upper: amt < 14 }); this.stagger = Math.max(this.stagger, amt < 14 ? 0.22 : 0.42); } } return amt;
  }
  _emitHit(h, amount, dx, dz) { G.events.emit('hit', { target: this, by: h.by || null, amount, type: h.type || 'punch', x: h.x ?? this.x, y: h.y ?? this.y + 1.2, z: h.z ?? this.z, dx, dz }); }
  _out(h, dx, dz, force) { const lethal = h.type === 'bullet' || h.type === 'explosion' || h.type === 'vehicle' || h.type === 'fall'; this.hp = 0; if (lethal) this.dead = true; else this.ko = true; this.knockdown(dx * Math.max(2.4, force), 1.4, dz * Math.max(2.4, force), h); if (this.char) this.char.dead = true; G.events.emit(lethal ? 'death' : 'ko', { target: this, by: h.by || null, type: h.type }); }
  shove(vx, vz) { if (this.mode === 'foot') { this.foot.vx += vx; this.foot.vz += vz; } }
  /** Off the feet and tumbling. */
  knockdown(vx, vy, vz, h = null) {
    if (this.mode === 'ride' || this.mode === 'scene' || untouchable(this)) return; const px = this.vx, py = this.vy, pz = this.vz; if (this.mode === 'down') { this.char?.ragdoll({ vx, vy, vz, force: 1, add: true }); return; } this.mode = 'down'; this.downT = 0; this.char?.ragdoll({ vx: px + vx, vy: Math.max(py, 0) + vy, vz: pz + vz, at: h && h.y > this.y + 1.4 ? 'head' : h && h.y < this.y + 0.7 ? 'legs' : 'chest', force: Math.hypot(vx, vz), spin: (Math.random() - 0.5) * 2, minTime: this.isPlayer ? 0.8 : 1.6 }); const v = Math.hypot(px + vx, pz + vz); this.onDown?.(v); G.fx?.burst('impact', this.x, this.y + 0.15, this.z, { size: clamp(0.4 + v * 0.05, 0.4, 1.6), color: 0x9a948a });
    if (this.isPlayer || Math.random() < 0.5) G.audio?.play(this.sex === 'f' ? 'grunt_f' : 'grunt_m', { ...this._at(), rate: 0.95 + Math.random() * 0.12 });
  }
  heal(n) { if (!this.dead) this.hp = Math.min(this.maxHp, this.hp + n); }
  revive(hp = this.maxHp) { this.dead = false; this.ko = false; this.hp = hp; if (this.char) { this.char.dead = false; this.char.revive?.(); } }

  _footLand(v) { G.audio?.play(STEP[this.foot.surface] || 'step_pave', { ...this._at(), vol: sat(v / 7), rate: 0.8 }); if (v > 9.5) { const d = (v - 9.5) * 9; this.hurt({ amount: d, type: 'fall', force: 0, knock: true }); } else if (v > 6.5) this.stagger = 0.35; }
  _splash(v) { const k = sat(v / 12); G.audio?.play(v > 6 ? 'splash_big' : 'splash', { ...this._at(), vol: 0.35 + 0.4 * k }); G.fx?.burst('splash', this.x, this.y + 1.35, this.z, { color: 0xd8eef2, n: 14 + 30 * k, speed: 1.2 + 1.3 * k }); G.water?.splash?.(this.x, this.z, 0.7 + k); }
  _at() { return { x: this.x, y: this.y + 0.8, z: this.z }; }

  // ---- every frame ---------------------------------------------------------------------------------------------------
  /** Fill foot.in before this. */
  move(dt) {
    if (this.stagger > 0) this.stagger -= dt; if (this.guardT > 0) this.guardT -= dt; if (this.invuln > 0) this.invuln -= dt; if (this.busy > 0) this.busy -= dt; const c = this.char;
    if (this.mode === 'foot') { const f = this.foot, I = f.in; if (this.stagger > 0 || this.busy > 0) { I.x = I.z = 0; I.jump = false; } f.update(dt); this.x = f.x; this.y = f.y; this.z = f.z; this.yaw = f.yaw; this.vx = f.vx; this.vy = f.vy; this.vz = f.vz; this.speed = f.speed; if (!this.far) this._footprints(); }
    else if (this.mode === 'down' && c) { this.downT += dt; const p = c.pos; this.vx = damp(this.vx, dt > 0 ? (p.x - this.x) / dt : 0, 12, dt); this.vz = damp(this.vz, dt > 0 ? (p.z - this.z) / dt : 0, 12, dt); this.speed = Math.hypot(this.vx, this.vz); this.vy = 0; this.x = p.x; this.y = p.y; this.z = p.z; if ((!c.down || this.downT > 12) && !this.dead && !this.ko && this.downT > 0.4) { if (c.down) c.reset?.(); this.yaw = c.yaw; this.mode = 'foot'; this.foot.reset(this.x, this.z, this.yaw, this.y); this.onUp?.(); } else if (this.downT > 0.7 && this._afloat()) { c.reset?.(); if (this.ko) this.revive(30); if (!this.dead) { this.mode = 'foot'; this.foot.reset(this.x, this.z, this.yaw, this.y); this.onUp?.(); } } } // cold water wakes everybody up
    else if (this.mode === 'down') { this.downT += dt; if (this.downT > 1.6 && !this.dead && !this.ko) { this.mode = 'foot'; this.foot.reset(this.x, this.z, this.yaw, this.y); this.onUp?.(); } } // no body loaded
    this._sync(dt);
  }
  _afloat() { const w = G.world?.waterAt?.(this.x, this.z) ?? -Infinity; return w !== -Infinity && this.y < w - 0.1 && w - G.world.heightAt(this.x, this.z) > 1.5; }
  _sync(dt) {
    this.pos.set(this.x, this.y, this.z); const a = this.actor; a.x = this.x; a.y = this.y; a.z = this.z; a.vx = this.vx; a.vz = this.vz; a.h = this.mode === 'down' ? 0.6 : 1.75; G.physics.setActor(a); const c = this.char; if (!c) return;
    if (this.mode === 'down') return; c.pos.copy(this.pos); c.yaw = this.yaw; c.vel.set(this.vx, this.vy, this.vz);
    if (this.mode === 'foot') { const f = this.foot, q = c.foot, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); c.mode = 'foot'; q.speed = f.vx * sy + f.vz * cy; q.strafe = f.vx * cy - f.vz * sy; q.crouch = f.crouch; q.grounded = f.grounded; q.vy = f.vy; q.slope = f.slope; q.drunk = this.drunk; q.wade = f.wade; q.sliding = f.sliding; if (f.swim) { c.mode = 'act'; q.speed = q.strafe = q.wade = 0; q.grounded = false; q.vy = 0; } }
  }

  _footprints() { const f = this.foot; if (!f.grounded || f.swim || this.char?.tracks) return; // the body makes its own steps where the feet really land
    const len = this.speed > 5 ? 1.25 : this.speed > 2.6 ? 0.95 : 0.68; this._stepD += this.speed * G.dt; if (this._stepD < len) return; this._stepD %= len; const near = this.isPlayer || G.camera && (G.camera.position.x - this.x) ** 2 + (G.camera.position.z - this.z) ** 2 < 260; if (near) G.audio?.play(STEP[f.surface] || 'step_grass', { x: this.x, y: this.y, z: this.z, vol: clamp(0.18 + this.speed * 0.07, 0.15, 0.6) * (f.crouch > 0.5 ? 0.35 : 1), rate: 0.94 + Math.random() * 0.12 }); if (this.isPlayer) this.onStep?.(f.surface); }

  _stopGlide() {}
  remove() { this.removed = true; G.physics?.dropActor(this.actor); this.char?.remove(); }

  distTo(o) { return Math.hypot(o.x - this.x, o.z - this.z); }
  faceTo(x, z, dt, rate = 8) { this.foot.yaw = this.yaw = dampAngle(this.yaw, Math.atan2(x - this.x, z - this.z), rate, dt); }
  angleTo(o) { return Math.abs(wrapAngle(Math.atan2(o.x - this.x, o.z - this.z) - this.yaw)); }
}
