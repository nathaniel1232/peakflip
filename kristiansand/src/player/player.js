// The person you play: turns input into walking, climbing, swimming, taking cover, driving, eating and drinking. Fighting is in arms.js.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Person } from '../chars/person.js';
import { WEAPONS, spared } from './combat.js';
import { Things, THINGS } from './things.js';
import { Moves } from './climb.js';
import { Cover } from './cover.js';
import { Grab } from './grab.js';
import { Arms } from './arms.js';
import { stepName } from '../audio/steps.js';
import { SURF } from '../world/heightfield.js';
import { clamp, sat, damp, wrapAngle, smooth } from '../core/math.js';

const V = new THREE.Vector3(), M = new THREE.Matrix4(), EYE = new THREE.Vector3(), AIR = 32;
export class Player extends Person {
  constructor(o) {
    super({ ...o, tier: 'hero', skis: false }); this.isPlayer = true; this.role = 'player'; this.stamina = 100; this.focus = 100; this.focusOn = false; this.weapon = 'fists'; this.inv = { fists: {} }; this.items = { snack: 1, painkiller: 1 }; this.lock = null; this.aiming = false; this.combo = 0; this.free = 0; this.atkHeld = 0; this.queued = false; this.wheel = null; this.vehicle = null; this.lift = null; this.seat = null; this.canInteract = true;
    this.tricks = { chain: [], t: 0, points: 0 }; this.near = null; this.shotT = 0; this.reloadT = 0; this.raise = 0; this.outfit = 0; this.stats = { ski: 0, air: 0, top: 0, longest: 0, ko: 0, crashes: 0, drinks: 0, walked: 0, jumps: 0, swum: 0, driven: 0 }; this.st = { mode: 'foot', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 }; this.god = false;
    this.act = null; this.sneak = false; this.air = 1; this.wet = 0; this.disarmed = false; this.zone = null; this._zt = 0; this._jb = 0; this._lp = null; this.moves = new Moves(this); this.cover = new Cover(this); this.grab = new Grab(this); if (!G.things && G.scene) G.things = new Things(G.scene);
    const f = this.foot; f.fine = true; f.waves = (x, z) => G.water?.heightAt?.(x, z); f.onJump = () => { this.stamina = Math.max(0, this.stamina - 4); this.stats.jumps++; this._stepSound(0.35, 1.15); }; f.onSplash = (v) => this._splash(v); f.onSurface = () => { if (this.air < 0.8) G.audio?.play(this.sex === 'f' ? 'gasp_f' : 'gasp_m', { ...this._at(), vol: 0.4 + 0.5 * (1 - this.air) }); G.audio?.play('surface', { ...this._at(), vol: 0.5 }); G.water?.splash?.(this.x, this.z, 0.7); };
  }
  get W() { return WEAPONS[this.weapon] || WEAPONS.fists; }
  give(id, ammo = 0) { const w = WEAPONS[id]; if (!w) return {}; const h = this.inv[id] || (this.inv[id] = w.gun ? { ammo: 0, mag: 0 } : {}); if (w.gun) { h.ammo += ammo; if (!h.mag) { h.mag = Math.min(w.mag, h.ammo); h.ammo -= h.mag; } } return h; }
  equip(id) { if (!this.inv[id] || !WEAPONS[id] || this.weapon === id) return; if (id !== 'fists' && (this.disarmed || this.zone)) { this._zoneNote(); return; } this.weapon = id; this.reloadT = 0; this.raise = 0; const w = WEAPONS[id]; this.take(id === 'fists' ? null : w.item); if (w.gun) G.audio?.play('ui_select', { vol: 0.25 }); G.events.emit('weapon', { id }); }
  onWeaponBroke(id = this.weapon) { delete this.inv[id]; if (this.weapon === id) { this.weapon = 'x'; this.equip('fists'); } }
  /** Schools, churches and the football ground: hands empty, nothing can be drawn there. The same when somebody sets p.disarmed. */
  _zone(dt) {
    this._zt -= dt; if (this._zt > 0) return; this._zt = 0.25; const s = typeof G.safe === 'function' ? G.safe(this.x, this.z) : null, was = this.zone; this.zone = s; if ((s || this.disarmed) && this.weapon !== 'fists') { this._put = this.weapon; this._lower(); this.weapon = 'x'; this.weapon = 'fists'; this.take(null); G.events.emit('weapon', { id: 'fists' }); if (s) this._zoneNote(); } else if (!s && !this.disarmed && this._put) { const id = this._put; this._put = null; if (was && this.inv[id] && WEAPONS[id].melee) this.equip(id); } if (s && this.grab.o) this.grab.drop();
  }
  _zoneNote() { G.hud?.help?.(this.zone ? `No fighting at ${this.zone.name || 'this place'}` : 'Not now', 2.5, 'safe'); }

  // ---- frame ----------------------------------------------------------------------------------------------------------
  update(dt) {
    const I = G.input; if (dt <= 0) { this._sync(0); return; } this._zone(dt); this.moves.tidy();
    this.canInteract = this.able && ((this.mode === 'foot' && !this.act && !this.grab.o) || this.mode === 'sit') && !G.scene2d; this._slots(I); this.free -= dt; this.shotT -= dt; if (this.raise > 0) this.raise -= dt; if (I.pressed('camera') && this.mode !== 'scene') G.cam?.cycle?.(); if (this.mode !== 'foot') { this.cover.on = false; if (this.grab.o) this.grab.drop(); if (this.act && this.moves.on) this.moves.end(); this._lp = null; }
    const m = this.mode; if (m === 'foot') this._foot(dt, I); else if (m === 'ride') this._ride(dt, I); else if (m === 'sit') this._sit(dt, I); else if (m === 'down') this._down(dt, I); else if (m === 'lift') this._lift(dt, I); else if (m === 'fly') this._fly(dt, I);
    this._needs(dt, I); this.move(dt); if (this.mode === 'foot' && !this.act) this._contacts(dt); this._record(dt);
  }

  /** Missions walk the player to a point. Input is ignored until it is reached. Resolves true on arrival. */
  goTo(x, z, { run = 0, r = 0.35, yaw = null, t = 20 } = {}) { this.script?.done?.(false); this.cover?.leave(); return new Promise((done) => { this.script = { x, z, run, r, yaw, t, done }; }); }
  _scripted(dt) {
    const s = this.script, f = this.foot.in; f.x = f.z = 0; f.jump = false; f.crouch = false; f.run = s.run; f.face = null; f.sink = undefined; s.t -= dt; const dx = s.x - this.x, dz = s.z - this.z, d = Math.hypot(dx, dz); if (d > s.r && s.t > 0) { let a = Math.atan2(dx, dz); if (d > 0.9 && G.physics.raycast(this.x, this.y + 0.7, this.z, Math.sin(a), 0, Math.cos(a), { max: Math.min(d, 1.6), terrain: false, ignore: this })) for (const t of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) if (!G.physics.raycast(this.x, this.y + 0.7, this.z, Math.sin(a + t), 0, Math.cos(a + t), { max: 1.6, terrain: false, ignore: this })) { a += t; break; } const k = s.run ? 1 : clamp(d / 0.7, 0.4, 1); f.x = Math.sin(a) * k; f.z = Math.cos(a) * k; return; }
    if (s.yaw !== null && s.t > -1.2) { f.face = s.yaw; if (s.t > 0) s.t = 0; if (Math.abs(wrapAngle(s.yaw - this.yaw)) > 0.12) return; } this.script = null; s.done(d <= s.r + 0.4);
  }

  /** Creative mode: through the air to wherever you look, Space up, C down, Shift fast. */
  _fly(dt, I) {
    const d = G.cam.dir, yaw = G.cam.viewYaw, sy = Math.sin(yaw), cy = Math.cos(yaw), mx = I.moveX, my = I.moveY, top = I.down('sprint') ? 70 : 14; let x = d.x * my - cy * mx, y = d.y * my + (I.down('jump') ? 1 : 0) - (I.down('crouch') ? 1 : 0), z = d.z * my + sy * mx; const l = Math.hypot(x, y, z); if (l > 1) { x /= l; y /= l; z /= l; }
    const k = 1 - Math.exp(-4.5 * dt), E = 8100; this.vx += (x * top - this.vx) * k; this.vy += (y * top - this.vy) * k; this.vz += (z * top - this.vz) * k; this.x = clamp(this.x + this.vx * dt, -E, E); this.z = clamp(this.z + this.vz * dt, -E, E); this.y = Math.min(2600, Math.max(G.world.heightAt(this.x, this.z) + 0.35, this.y + this.vy * dt)); this.speed = Math.hypot(this.vx, this.vy, this.vz); this.yaw += wrapAngle(yaw - this.yaw) * (1 - Math.exp(-9 * dt));
    const w = this.W, far = w.gun || w.thrown; this.aiming = (far && I.down('aim')) || this.raise > 0; if (far) this._shoot(dt, I, w, true); this._aimPose(dt, w); const q = this.char?.foot; if (q) { this.char.mode = 'foot'; q.speed = 0; q.strafe = 0; q.crouch = 0; q.grounded = false; q.vy = -1.2; q.slope = 0; q.drunk = 0; q.wade = 0; q.sliding = false; }
  }

  // ---- on foot -----------------------------------------------------------------------------------------------------------
  _foot(dt, I) {
    const f = this.foot.in, b = this.foot; if (this.script) { this._lower(); this._loop(b.swim ? 'swim' : null); return this._scripted(dt); } f.jump = false; f.sink = 0; if (this.act) { f.x = f.z = 0; f.crouch = false; return; }
    const yaw = G.cam.viewYaw, sy = Math.sin(yaw), cy = Math.cos(yaw), mx = I.moveX, my = I.moveY, w = this.W, want = Math.min(1, Math.hypot(mx, my)); let wx = sy * my - cy * mx, wz = cy * my + sy * mx; { const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; } } const dir = want > 0.2 ? Math.atan2(wx, wz) : this.yaw; f.x = wx; f.z = wz;
    if (this.grab.o) { this.sneak = false; this._loop(null); f.face = want > 0.2 ? dir : null; if (this.grab.update(dt, I)) return; }
    if (b.swim) return this._swim(dt, I, want, dir); this._deepNote = false;
    const indoors = G.inside || b.surface === SURF.FLOOR, free = this.able && this.busy <= 0, sprint = I.down('sprint') && this.stamina > 2 && want > 0.3 && !this.aiming && !this.lock; if (sprint) this.sneak = false;
    if (I.pressed('crouch') && free && !this.cover.on) { if (sprint && this.speed > 4.8 && b.grounded && b.glide <= 0) { b.slide(Math.max(6.9, this.speed + 0.7)); G.audio?.play('slide', { ...this._at(), vol: 0.5 }); this.stamina = Math.max(0, this.stamina - 6); this.stats.jumps++; } else if (b.grounded && !this.cover.try()) this.sneak = !this.sneak; }
    f.crouch = !!this.sneak; f.run = sprint ? (indoors ? 1.4 : 2) : indoors ? (I.analog ? want * 0.8 : 0.25) : this.aiming || this.lock ? 0.5 : I.analog ? clamp((want - 0.3) * 1.7, 0, 1) : 1; if (f.run < 2 && f.run > 1) f.run = 1; if (I.analog && want > 0.25) { const k = f.run > 0 ? 1 : 1 / Math.max(0.5, want); f.x *= k; f.z *= k; } if (this.drunk > 0.55 && f.run > 1) f.run = 1;
    if (this.drunk > 0.15) { const k = this.drunk * 0.7, t = G.time, a = Math.sin(t * 1.3) * k + Math.sin(t * 2.9) * k * 0.4, x = f.x, z = f.z; f.x = x * Math.cos(a) + z * Math.sin(a); f.z = z * Math.cos(a) - x * Math.sin(a); if (want > 0.2 && Math.random() < dt * k * 0.12) { this.stagger = 0.5; this.char?.play('stumble', { fade: 0.1 }); } }
    const ranged = w.gun || w.thrown, aim = I.down('aim') && free; this.aiming = (aim && ranged) || this.raise > 0 || (aim && w.thrownToo && !this.lock && !G.combat.pick(this, 5, 0.7, yaw)); this._lockOn(aim && !ranged && !this.aiming, I, dt);
    if (this.cover.on) { if (I.pressed('jump') && free) { const back = Math.atan2(-this.cover.nx, -this.cover.nz); this.cover.leave(); if (!this.moves.go(back)) { this._jb = 0.1; } } else { const lp = this.cover.update(dt, wx, wz, want, this.aiming || !!this.lock, I); if (this.cover.on) { this._loop(lp); this._unguard(); this._hands(dt, I, w); return; } } }
    if (this.lock) { f.face = Math.atan2(this.lock.x - this.x, this.lock.z - this.z); this._guard(dt, I, mx, my); }
    else { f.face = this.aiming ? yaw : null; this._unguard(); if (I.pressed('jump') && free) { if (this.aiming && want > 0.3) this.moves.roll(dir, 4.6); else if (!this.moves.go(dir)) this._jb = 0.12; if (this.act) return; } else if (free && (b.depth > 0.3 || (!b.grounded && b.airT > 0.1)) && want > 0.3 && !this.aiming && I.down('jump') && this.moves.go(dir)) return; /* jumped a moment too early: catch the edge */ if (this._jb > 0) { this._jb -= dt; if (b.grounded || b.airT < 0.1) { f.jump = true; if (!b._jumped) { this.sneak = false; this._jb = 0; } } } }
    if (this.approach) { const a = this.approach, o = a.o, d = this.distTo(o); a.t -= dt; if (o.removed || o.dead || o.ko || o.mode === 'down' || a.t <= 0 || !this.able) this.approach = null; else if (d < 1.5 + (w.reach || 0) * 0.7) { this.approach = null; this.queued = true; } else { f.x = (o.x - this.x) / d; f.z = (o.z - this.z) / d; f.run = 2; f.face = Math.atan2(f.x, f.z); } } // closing in before the blow lands
    this._loop(b.glide > 0 ? 'slide' : null); if (b.glide > 0 && Math.random() < dt * 26) G.fx?.burst('impact', this.x, this.y + 0.05, this.z, { size: 0.7, color: 0x9a948a }); this._hands(dt, I, w);
  }
  /** Fists, guns, grabbing and everything that can be used here. */
  _hands(dt, I, w) {
    this._attack(dt, I, w); this._aimPose(dt, w); if (this.act) return; const X = G.interact; if (X) { if (this.lock) { for (const q of X.social || []) if (I.pressed(q[0])) { G.ai.social(this, this.lock, q[2]); return; } } else if (this.canInteract && (X.take('ride', this) || X.take('use', this) || X.take('talk', this))) return; }
    if (I.pressed('grab') && this.able && this.busy <= 0 && this.free <= 0) { if (this.zone) this._zoneNote(); else if (!this.grab.try()) this.dropWeapon(); }
  }
  /** Crouch goes down, jump comes up, forward follows the view once you are under. Jump at a quay or a boat climbs out. */
  _swim(dt, I, want, dir) {
    const f = this.foot.in, b = this.foot, deep = b.under > 0.3; this._lower(); this.sneak = false; this.cover.leave(); f.face = null; f.run = I.down('sprint') && this.stamina > 2 && want > 0.3 ? 2 : 1; const look = deep && want > 0.2 && I.moveY > 0.2 ? clamp(-G.cam.viewPitch * 1.25, -1, 1) : 0; f.sink = clamp((I.down('jump') ? 1 : 0) - (I.down('crouch') ? 1 : 0) + (Math.abs(look) > 0.15 ? look : 0), -1, 1); if (this.air <= 0.02) f.sink = 1;
    if (I.down('jump') && !deep && (I.pressed('jump') || want > 0.2) && this.moves.go(dir)) return; /* holding the key is enough to get onto a quay */ if (I.pressed('crouch') && !deep) { G.audio?.play('dive', { ...this._at(), vol: 0.5 }); G.water?.splash?.(this.x, this.z, 0.8); b.vy = -1.2; } this._loop(this.speed < 0.32 && Math.abs(b.vy) < 0.4 ? (deep ? 'dive_up' : 'tread') : deep ? (b.vy < -0.55 ? 'dive_down' : b.vy > 0.75 ? 'dive_up' : 'dive') : f.run === 2 ? 'crawl' : 'swim');
    this._stroke = (this._stroke || 0) + dt * (0.35 + this.speed * 0.5); if (this._stroke > 1 && this.speed > 0.3) { this._stroke = 0; G.audio?.play(deep ? 'swim_under' : 'swim', { ...this._at(), vol: f.run === 2 ? 0.5 : 0.3 }); } if (!deep && this.speed > 0.4) G.water?.wake?.(this.x, this.z, this.vx, this.vz, 0.28); const X = G.interact; if (X && this.canInteract) { X.take('ride', this) || X.take('use', this); }
  }
  /** One loop for the whole body: swimming, cover, sliding. null lets the legs walk again. */
  _loop(name) { const c = this.char; if (!c) return; if (name) { if (this._lp !== name || !c.clip) { c.play(name, { loop: true, fade: this._lp ? 0.3 : 0.18 }); this._lp = name; } } else if (this._lp) { if (c.clip === this._lp) c.stop(0.2); this._lp = null; } }
  _splash(v) { const k = sat(v / 14); G.audio?.play(v > 7 ? 'splash_big' : 'splash', { ...this._at(), vol: 0.45 + 0.5 * k }); G.fx?.burst('splash', this.x, this.y + 1.35, this.z, { color: 0xd8eef2, n: 20 + 50 * k, speed: 1.4 + 1.6 * k }); G.water?.splash?.(this.x, this.z, 1 + k); G.cam?.addShake(0.15 + 0.3 * k); if (v > 17) this.hurt({ amount: (v - 17) * 5, type: 'fall', force: 0 }); this._put2(); }
  /** A gun under water is a wet gun: put it away. */
  _put2() { if (this.weapon !== 'fists' && !this.W.thrownToo) this.equip('fists'); }
  _stepSound(vol = 0.4, rate = 1) { G.audio?.play(stepName(this.x, this.y, this.z), { x: this.x, y: this.y, z: this.z, vol, rate: rate * (0.94 + Math.random() * 0.12) }); }
  /** Coming down: a run or a held key turns it into a roll, which halves what the ground does to you. */
  _footLand(v) {
    const I = G.input, f = this.foot, go = Math.hypot(I.moveX, I.moveY) > 0.3; if (this.moves?.on) return; this._stepSound(sat(v / 8), 0.85); if (v > 4) G.audio?.play('land', { ...this._at(), vol: sat((v - 3) / 9) }); if (v > 5) G.cam?.addShake(clamp((v - 4) * 0.045, 0, 0.5)); if (v > 7) G.input?.rumble(v * 0.06, 0.2, 120);
    const roll = this.able && this.mode === 'foot' && go && v > 6.2 && v < 15.5 && (I.down('jump') || I.down('crouch') || I.down('sprint')), d = Math.max(0, v - 9.5) * 9 * (roll ? 0.4 : 1); if (roll) this.moves.roll(Math.atan2(f.vx, f.vz), 5); if (d > 0) this.hurt({ amount: d, type: 'fall', force: 0, knock: !roll }); else if (!roll && v > 6.8) this.stagger = 0.3;
  }

  /** What the visible body is told. Climbing, rolling and swimming use whole-body clips, so the walking legs stay out of it. */
  _sync(dt) {
    super._sync(dt); const c = this.char, f = this.foot, whole = this.mode === 'foot' && (this.act || f.swim || f.glide > 0); if (this.mode === 'foot') this.actor.h = this.act === 'roll' ? 0.9 : f.swim ? 1.55 : f.crouch > 0.5 ? 1.2 : 1.75; if (!c) return; if (whole) { const q = c.foot; c.mode = 'act'; q.speed = q.strafe = 0; q.grounded = false; q.vy = 0; q.wade = 0; q.sliding = false; q.crouch = 0; c.vel.set(this.vx, this.vy, this.vz); } c.wet = this.wet; c.foot.tired = sat((55 - this.stamina) / 55);
  }
  // nothing to do with skis any more: kept for callers that still ask
  clip() {} _score() {} _bank() {}
  onCrash() {}
  onDown(v) { this._lower(); this.cover?.leave(); this.grab?.drop(); this.moves?.on && this.moves.end(); this._lp = null; if (v > 9) G.cam?.addShake(0.5); }
  onUp() { this.invuln = 0.8; }
  _down(dt, I) { if (this.dead || this.ko) return; if (this.downT > 0.7 && this.speed < 2.2 && (I.pressed('jump') || I.moveX || I.moveY)) this.char?.getUp?.(); }
  knockdown(...a) { if (this.moves?.on) this.moves.end(); const f = this.foot; if (f.swim && this.mode === 'foot') { f.vx += (a[0] || 0) * 0.4; f.vz += (a[2] || 0) * 0.4; if (this.ko || this.dead) super.knockdown(...a); return; } super.knockdown(...a); }

  // ---- seats, lifts, vehicles ---------------------------------------------------------------------------------------------
  hold(mode, charMode = null) { this._lower(); this.cover?.leave(); this.grab?.drop(); if (this.moves?.on) this.moves.end(); this.sneak = false; if (this._lp) { this.char?.stop(0.15); this._lp = null; } super.hold(mode, charMode); }
  place(x, y, z, yaw) { if (this.moves?.on) this.moves.end(); this.cover?.leave(); super.place(x, y, z, yaw); }
  sit(seat) { this.seat = seat; this.hold('sit', 'sit'); if (this.char) { this.char.sit.kind = seat.kind || 'chair'; } this.place(seat.x, seat.y, seat.z, seat.rot || 0); G.events.emit('sit', { seat }); }
  stand() { const s = this.seat; this.seat = null; this.mode = 'foot'; const a = s ? s.rot || 0 : this.yaw, x = s?.outX ?? this.x + Math.sin(a) * (s?.kind === 'bar' ? -0.75 : 0.7), z = s?.outZ ?? this.z + Math.cos(a) * (s?.kind === 'bar' ? -0.75 : 0.7); this.foot.reset(x, z, a, G.world.topAt(x, z, this.y + 0.2, 0.5)); this._gear(); G.events.emit('stand', {}); }
  _sit(dt, I) { if (I.pressed('jump') || I.pressed('ride') || (I.moveY < 0 && I.pressed('down'))) this.stand(); else { G.interact?.take('use', this); G.interact?.take('talk', this); } }
  _lift(dt, I) { G.lifts?.control?.(this, dt, I); if (this.mode === 'lift') this._lower(); }
  _ride(dt, I) {
    const v = this.vehicle; if (!v) { this.toFoot(true); return; } const c = v.in, K = v.K || {}, heli = !!(K.air || v.kind === 'heli'), pad = I.device === 'pad', dr = this.drunk > 0.15 ? Math.sin(G.time * 0.9) * this.drunk * 0.4 : 0;
    if (v.driver === this) { const go = pad ? I.gas : Math.max(0, I.moveY), stop = pad ? I.stop : Math.max(0, -I.moveY); c.steer = clamp(I.steer + dr, -1, 1); c.throttle = go; c.brake = stop; c.hand = heli ? 0 : I.down('jump') ? 1 : 0; c.lift = heli ? (pad ? I.gas - I.stop : (I.down('jump') ? 1 : 0) - (I.down('crouch') ? 1 : 0)) : 0; c.pitch = heli ? I.moveY : 0; c.boost = pad ? go > 0.97 : I.down('sprint'); c.horn = I.down('horn'); if (I.pressed('lights')) v.toggleLights?.(); }
    if (I.pressed('radio') && v.radio !== false) G.audio?.radio?.next?.(); if (I.pressed('ride') && this.busy <= 0) { this.busy = 0.4; G.vehicles.exit(this); return; } if (G.interact && v.speed !== undefined && Math.abs(v.speed) < 1.5) G.interact.take('use', this);
    const w = this.W; if (w.gun && !w.two && !this.zone) { this.aiming = !pad && I.down('aim'); this._shoot(dt, I, w, this.aiming || this.raise > 0); this._aimPose(dt, w); } else { this.aiming = false; if (this.char?.aim) this.char.aim.on = false; } this.speed = Math.abs(v.speed || 0);
  }

  /** Running into people: a nudge at walking speed, a proper bump at a sprint. */
  _contacts() {
    const L = this._cl || (this._cl = []); L.length = 0; G.physics.actorsNear(this.x, this.z, 1.1, (a) => { if (a.ref !== this && a.type === 'char' && a.ref !== this.grab.o) L.push(a); }); for (const a of L) {
      const o = a.ref; if (o.mode === 'ride' || o.mode === 'lift' || o.mode === 'down' || Math.abs(a.y - this.y) > 1.5) continue; const dx = a.x - this.x, dz = a.z - this.z, d = Math.hypot(dx, dz) || 0.01, R = 0.62; if (d > R) continue; const nx = dx / d, nz = dz / d, vn = (this.vx - a.vx) * nx + (this.vz - a.vz) * nz;
      if (vn > 5.2 && o.able !== false && !spared(o, this) && o.friend !== this) { if (o._over > G.time) continue; o._over = G.time + 0.9; o.hurt({ amount: 3, type: 'tackle', by: this, x: a.x, y: this.y + 1, z: a.z, dx: this.vx, dz: this.vz, force: 2.6, knock: vn > 6.2 && Math.random() < 0.5 }); G.audio?.play('bodyfall', { x: a.x, y: a.y + 0.8, z: a.z, vol: 0.45 }); G.cam?.addShake(0.25); G.input?.rumble(0.6, 0.4, 110); this.foot.vx *= 0.45; this.foot.vz *= 0.45; continue; }
      const push = (R - d) * 0.5; this.foot.x -= nx * push; this.foot.z -= nz * push; if (o.foot && o.mode === 'foot') { o.foot.x += nx * push; o.foot.z += nz * push; } if (!(o._bumped > G.time)) { o._bumped = G.time + 2.5; G.events.emit('bump', { target: o, by: this, v: Math.max(0, vn) }); }
    }
  }

  // ---- health, breath, focus, drink ----------------------------------------------------------------------------------------
  _needs(dt, I) {
    const f = this.foot, on = this.mode === 'foot', fast = on && f.in.run >= 2 && this.speed > (f.swim ? 1.4 : 4), deep = on && f.swim && f.under > 0.25; this.stamina = clamp(this.stamina + (fast ? (f.swim ? -6 : -7) : this.guard ? 3 : 15) * dt, 0, 100); if (G.time - this.lastHitT > 6 && this.hp < this.maxHp * 0.5 && !this.dead && !deep) this.hp = Math.min(this.maxHp * 0.5, this.hp + dt * 5);
    this.air = deep ? Math.max(0, this.air - dt / AIR * (fast ? 1.6 : 1)) : Math.min(1, this.air + dt * 0.45); if (deep) { if (Math.random() < dt * 2.2) G.audio?.play('bubbles', { ...this._at(), vol: 0.25 }); if (this.air <= 0 && !this.dead && !this.ko) { this.hp -= 9 * dt; this.lastHitT = G.time; if (this.hp <= 0 && !this.god) { this.hp = 1; this._out({ type: 'water' }, 0, 0, 0); } } }
    const w0 = this.wet; if (on && f.depth > 0.9) this.wet = 1; else if (this.wet > 0) { this.wet = Math.max(0, this.wet - dt / (G.inside ? 40 : 75)); if (this.wet > 0.35 && !f.swim && Math.random() < dt * 9 * this.wet) G.fx?.burst('splash', this.x + (Math.random() - 0.5) * 0.4, this.y + 0.5 + Math.random() * 0.7, this.z + (Math.random() - 0.5) * 0.4, { color: 0xcfe4e8, n: 2, speed: 0.25, floor: this.y }); } if (w0 < 1 && this.wet === 1) G.events.emit('wet', { who: this }); if (this.god) this.hp = this.maxHp;
    if (I.pressed('focus') && this.focus > 6 && this.mode !== 'scene' && this.able) this.focusOn = !this.focusOn; if (this.focusOn) { this.focus -= G.rawDt * (this.aiming ? 13 : 7); if (this.focus <= 0 || !this.able) { this.focus = Math.max(0, this.focus); this.focusOn = false; } } else this.focus = Math.min(100, this.focus + dt * 0.8);
    if (this.drunk > 0) { this.drunk = Math.max(0, this.drunk - dt * 0.0042 - (f.swim ? dt * 0.01 : 0)); if (this.drunk > 1.08 && this.mode !== 'scene') { G.events.emit('blackout', { who: this }); this.drunk = 0.7; } else if (this.drunk > 0.85 && on && !f.swim && !this.act && this.busy <= 0 && Math.random() < dt * 0.012) { this.busy = 3; this.char?.play('vomit', { fade: 0.2 }); G.audio?.play('burp', this._at()); this.drunk -= 0.12; } }
    const fx = G.pipeline?.fx; if (fx) { fx.drunk = damp(fx.drunk, sat((this.drunk - 0.12) * 0.95), 1.5, G.rawDt); const low = Math.max(sat(1 - this.hp / (this.maxHp * 0.42)), deep ? sat((0.25 - this.air) * 4) : 0); fx.hurt = damp(fx.hurt, Math.max(low * 0.75, sat(1 - (G.time - this.lastHitT) * 1.6) * 0.7), 6, G.rawDt); fx.desat = damp(fx.desat, this.dead ? 0.9 : this.focusOn ? 0.62 : low * 0.35, 5, G.rawDt); fx.speed = damp(fx.speed, this.mode === 'ride' ? smooth(24, 60, this.speed) * 0.7 : 0, 3, G.rawDt); }
  }
  drink(kind = 'beer') { const k = { beer: 0.17, shot: 0.21, champagne: 0.2, wine: 0.18, cocktail: 0.2, gluhwein: 0.15, coffee: -0.18, water: -0.1, soda: -0.04, chocolate: 0 }[kind] ?? 0.15; this.drunk = clamp(this.drunk + k, 0, 1.3); this.stats.drinks += k > 0 ? 1 : 0; if (k <= 0) this.focus = Math.min(100, this.focus + 40); this.heal(6); G.events.emit('drink', { kind, level: this.drunk }); }
  eat(hp) { this.heal(hp); this.stamina = 100; }

  _slots(I) {
    if (!this.able) { if (this.wheel) this.wheel = null; return; } for (let i = 1; i <= 8; i++) if (I.pressed('slot' + i)) { const l = Object.keys(this.inv).filter((k) => WEAPONS[k]?.slot === i); if (l.length) this.equip(l[(l.indexOf(this.weapon) + 1) % l.length]); } const own = this._own || (this._own = []); own.length = 0; for (const k in WEAPONS) if (this.inv[k]) own.push(k); const roll = I.wheel && !(G.realTime - this._rollT < 0.15); if (I.wheel) this._rollT = G.realTime; if (roll && !this.wheel && this.mode !== 'ride' && !I.down('aim') && this.raise <= 0 && own.length > 1) { const i = own.indexOf(this.weapon); this.equip(own[(i + Math.sign(I.wheel) + own.length) % own.length]); }
    if (I.down('wheel')) { if (!this.wheel) this.wheel = { x: 0, y: 0, sel: this.weapon, list: Object.keys(WEAPONS) }; const w = this.wheel; w.x += I.lookX * 14; w.y += I.lookY * 14; const l = Math.hypot(w.x, w.y); if (l > 1) { w.x /= l; w.y /= l; } if (l > 0.35) { const n = w.list.length, a = (Math.atan2(w.x, -w.y) / (Math.PI * 2) + 1) % 1, i = Math.round(a * n) % n; if (w.list[i] !== w.sel && this.inv[w.list[i]]) { w.sel = w.list[i]; G.audio?.play('ui_move', { vol: 0.4 }); } w.hover = w.list[i]; } I.lookX = I.lookY = 0; } else if (this.wheel) { const s = this.wheel.sel; this.wheel = null; if (this.inv[s]) this.equip(s); }
  }
  /** Slow the world while choosing or concentrating. */
  get slowmo() { return this.wheel ? 0.22 : this.focusOn ? 0.42 : 1; }
  _record(dt) { const S = this.stats, v = this.speed * dt; if (this.mode === 'foot') { if (this.foot.swim) S.swum = (S.swum || 0) + v; else S.walked += v; } else if (this.mode === 'ride') { S.driven = (S.driven || 0) + v; S.top = Math.max(S.top, this.speed * 3.6); } }

  // ---- what the camera looks at ---------------------------------------------------------------------------------------
  camera(dt) {
    const s = this.st, v = this.vehicle, f = this.foot, C = G.cam; s.x = this.x; s.y = this.y; s.z = this.z; s.vx = this.vx; s.vy = this.vy; s.vz = this.vz; s.yaw = this.yaw; s.speed = this.speed; s.lean = 0; s.air = false; s.aim = this.aiming || !!this.lock; s.size = 1; s.crouch = 0; s.rough = 0; s.reverse = false; s.eye = null; s.scoped = !!this.W.scoped && this.aiming; s.under = 0; s.cover = false; s.room = G.rooms?.room || null; s.body = null;
    if (this.mode === 'ride' && v) { const K = v.K || {}; s.mode = K.air || v.kind === 'heli' ? 'heli' : K.boat ? 'boat' : K.two ? 'bike' : 'car'; s.x = v.x; s.y = v.y; s.z = v.z; s.vx = v.vx; s.vy = v.vy || 0; s.vz = v.vz; s.yaw = v.yaw; s.speed = Math.abs(v.speed); s.lean = v.lean || 0; s.size = clamp((K.len || 4.5) / 4.5, 0.55, 2.6); s.high = K.hgt || 1.5; s.rough = v.rough || 0; s.reverse = v.reverse || false; s.body = v; }
    else if (this.mode === 'down') s.mode = 'down'; else if (this.mode === 'lift') { s.mode = 'ride'; s.size = G.lifts?.view?.(this) || 1; const near = !!G.lifts?.inside?.(this); C.firstPerson = near; if (near) s.eye = this.head(EYE); } else if (this.mode === 'fly') s.mode = 'fly';
    else { s.mode = this.mode === 'foot' && f.swim ? 'swim' : 'foot'; s.under = s.mode === 'swim' ? f.under : 0; s.crouch = Math.max(f.crouch, this.act === 'roll' ? 0.8 : 0); s.air = this.mode === 'foot' && !f.grounded; s.cover = this.cover.on; if (this.act === 'climb' || this.act === 'vault' || this.act === 'ladder') s.air = true; }
    if (this.mode !== 'lift' && C.firstPerson && this._fp) C.firstPerson = false; this._fp = this.mode === 'lift' && C.firstPerson; if (this.mode === 'sit') s.y += 0.1; C.update(dt, s, this.mode === 'scene' ? null : G.input);
    if (this.char) { const close = (C.clear < 0.62 || C.fpK > 0.6 || (s.scoped && C.aimK > 0.7)) && !C.shot; this.char.visible = !close && !this.hidden; if (this.speed < 3 && !this.lock && this.mode !== 'down' && !this.act) { if (C.idle < 4 && Math.abs(wrapAngle(C.viewYaw - this.yaw)) < 1.2) this.char.lookAt?.(V.copy(G.camera.position).addScaledVector(C.dir, 30)); else this.char.lookAt?.(null); } else if (this.speed >= 3 || this.act) this.char.lookAt?.(null); }
  }
  /** World position of the head, for speech and listening. */
  head(out = V) { if (this.char?.bone) { this.char.bone('head', M); const e = M.elements; return out.set(e[12], e[13], e[14]); } return out.set(this.x, this.y + 1.65, this.z); }
}
Object.assign(Player.prototype, Arms);
void THINGS;
