// A living person in the world: body physics (feet or skis), health, falling over, what they hold, tracks, snow and sound.
// The player and every other character extend this. The visible body itself is G.chars (src/chars/chars.js).
import * as THREE from 'three';
import { G } from '../core/G.js';
import { SURF } from '../world/heightfield.js';
import { FootBody } from '../player/foot.js';
import { SkiBody } from '../player/ski.js';
import { clamp, sat, damp, dampAngle, wrapAngle, smooth } from '../core/math.js';

let NEXT = 1;
const STEP = { [SURF.WOOD]: 'step_wood', [SURF.FLOOR]: 'step_wood', [SURF.ROAD]: 'step_stone', [SURF.ROCK]: 'step_stone', [SURF.METAL]: 'step_metal' };

export class Person {
  /** o = { look, role, name, tier:'hero'|'npc', x, z, y, yaw, skis, hp, skill } */
  constructor(o = {}) {
    this.id = NEXT++; this.role = o.role || 'local'; this.name = o.name || ''; this.tier = o.tier || 'npc'; this.isPlayer = false; this.look = o.look || null; this.sex = o.look?.sex || 'm'; this.x = o.x || 0; this.z = o.z || 0; this.y = o.y ?? G.world.topAt(this.x, this.z); this.yaw = o.yaw || 0; this.vx = this.vy = this.vz = 0; this.speed = 0;
    this.maxHp = o.hp || 100; this.hp = this.maxHp; this.armor = 0; this.dead = false; this.ko = false; this.stagger = 0; this.guard = false; this.guardT = 0; this.invuln = 0; this.drunk = 0; this.held = null; this.busy = 0; this.lastHitBy = null; this.lastHitT = -99; this.hasSkis = !!o.skis; this.board = !!o.board; this.mass = 85;
    const lite = this.tier !== 'hero'; this.foot = new FootBody(G.world, G.physics); this.ski = new SkiBody(G.world, lite); this.ski.skill = o.skill ?? 1; this.ski.onCrash = (why, f, info) => this._skiCrash(why, f, info); this.ski.onLand = (i) => this._skiLand(i); this.ski.onBump = (c) => this._skiBump(c); this.foot.onLand = (v) => this._footLand(v);
    this.mode = 'foot'; this.char = G.chars ? G.chars.create({ look: this.look, tier: this.tier, x: this.x, z: this.z, y: this.y, yaw: this.yaw }) : null; if (this.char) { this.char.owner = this; this.char._record = () => {}; if (this.char.rec) G.physics?.dropActor(this.char.rec); } this.pos = new THREE.Vector3(this.x, this.y, this.z);
    this.actor = { id: 'p' + this.id, ref: this, type: 'char', x: this.x, y: this.y, z: this.z, r: 0.34, h: 1.75, vx: 0, vz: 0 }; G.physics?.setActor(this.actor); this._pl = null; this._ft = 0; this._stepD = 0; this._glide = null; this._scr = 0; this.far = false; this.downT = 0; this.foot.reset(this.x, this.z, this.yaw, this.y); if (o.skis && o.onSkis) this.toSkis(true); else this._gear();
  }
  get onSkis() { return this.mode === 'ski'; }
  get down() { return this.mode === 'down'; }
  get able() { return !this.dead && !this.ko && this.mode !== 'down' && this.stagger <= 0; }

  // ---- changing how we move ------------------------------------------------------------------------------------------
  toSkis(now = false) { if (this.mode === 'ski' || !this.hasSkis) return false; const s = this.mode === 'foot' ? Math.min(6, this.foot.speed) : 0; this.ski.reset(this.x, this.z, this.yaw, s, this.y); this.mode = 'ski'; if (!now && this.char) { G.audio?.play('ski_clack', this._at()); G.audio?.play('ski_clack', { ...this._at(), delay: 0.16, rate: 1.07 }); } this._gear(); return true; }
  toFoot(now = false) { const s = this.ski, was = this.mode; this.foot.reset(this.x, this.z, this.yaw, this.y); if (was === 'ski') { this.foot.vx = clamp(s.vx, -4, 4); this.foot.vz = clamp(s.vz, -4, 4); if (!now) G.audio?.play('ski_clack', this._at()); } this.mode = 'foot'; this._gear(); return true; }
  /** Handed over to a vehicle, lift, bar stool or scene. That code then moves the person with place(). */
  hold(mode, charMode = null) { this.mode = mode; this.vx = this.vy = this.vz = this.speed = 0; if (this.char && charMode) this.char.mode = charMode; this._gear(); }
  place(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; if (this.mode === 'foot') this.foot.reset(x, z, yaw, y); else if (this.mode === 'ski') this.ski.reset(x, z, yaw, 0, y); this._sync(0); }
  _gear() { const c = this.char; if (!c || !c.gear) return; const ski = this.mode === 'ski' || (this.mode === 'lift' && this.hasSkis && !this.inside); c.gear.skis = ski && !this.board; c.gear.board = ski && this.board; c.gear.poles = ski && !this.board && !this.held; c.gear.back = this.hasSkis && !ski && this.mode !== 'ride' && this.inside !== 2; }
  setLook(look) { if (!look) return; this.look = look; this.sex = look.sex || this.sex; this.char?.setLook(look); }
  take(item) { this.held = item; this.char?.hold(item, 'R'); this._gear(); }

  // ---- getting hurt ----------------------------------------------------------------------------------------------------
  /**
   * h = { amount, type, by, x, y, z, dx, dz, force, knock }. dx, dz: direction of the blow. force: m/s given to the body.
   * Returns the damage actually done.
   */
  hurt(h) {
    if (this.dead || this.invuln > 0) return 0; const by = h.by || null, d = Math.hypot(h.dx || 0, h.dz || 0) || 1, dx = (h.dx || 0) / d, dz = (h.dz || 0) / d; let amt = h.amount || 0; const front = -(Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) > 0.25, melee = h.type === 'punch' || h.type === 'kick' || h.type === 'club';
    if (melee && this.guard && front && this.able) { amt *= 0.18; this.guardT = 0.35; G.audio?.play('thud', { ...this._at(), vol: 0.5, rate: 1.3 }); if (h.type !== 'club' || Math.random() < 0.5) { this.shove(dx * 1.2, dz * 1.2); this._emitHit(h, amt, dx, dz); this.hp -= amt; return amt; } }
    if (this.armor > 0 && h.type === 'bullet') { const a = Math.min(this.armor, amt * 0.75); this.armor -= a; amt -= a; } this.hp -= amt; this.lastHitBy = by; this.lastHitT = G.time; this.lastHitType = h.type; const force = h.force ?? 1.5, y = h.y ?? this.y + 1.2; this._emitHit(h, amt, dx, dz);
    if (this.hp <= 0) this._out(h, dx, dz, force); else if (h.knock || force > 4.2) this.knockdown(dx * force, Math.min(3.2, force * 0.35), dz * force, h); else { this.shove(dx * force, dz * force); if (this.mode === 'foot' || this.mode === 'ski') { const back = Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz > 0; if (this.mode === 'foot') { this.char?.play(y > this.y + 1.45 ? 'hit_head' : back ? 'hit_back' : 'hit_front', { fade: 0.05, upper: amt < 14 }); this.stagger = Math.max(this.stagger, amt < 14 ? 0.22 : 0.42); } else this.ski.wobble = Math.min(1, this.ski.wobble + 0.35); } } return amt;
  }
  _emitHit(h, amount, dx, dz) { G.events.emit('hit', { target: this, by: h.by || null, amount, type: h.type || 'punch', x: h.x ?? this.x, y: h.y ?? this.y + 1.2, z: h.z ?? this.z, dx, dz }); }
  _out(h, dx, dz, force) { const lethal = h.type === 'bullet' || h.type === 'explosion' || h.type === 'vehicle' || h.type === 'fall'; this.hp = 0; if (lethal) this.dead = true; else this.ko = true; this.knockdown(dx * Math.max(2.4, force), 1.4, dz * Math.max(2.4, force), h); if (this.char) this.char.dead = true; G.events.emit(lethal ? 'death' : 'ko', { target: this, by: h.by || null, type: h.type }); }
  shove(vx, vz) { if (this.mode === 'foot') { this.foot.vx += vx; this.foot.vz += vz; } else if (this.mode === 'ski') this.ski.knock(vx * 0.6, vz * 0.6, 0.2); }
  /** Off the feet and tumbling. */
  knockdown(vx, vy, vz, h = null) {
    if (this.mode === 'ride' || this.mode === 'scene') return; const px = this.vx, py = this.vy, pz = this.vz, was = this.mode; if (was === 'down') { this.char?.ragdoll({ vx, vy, vz, force: 1, add: true }); return; } this.downFrom = was === 'ski' ? 'ski' : 'foot'; this.mode = 'down'; this.downT = 0; this._stopGlide(); const spin = was === 'ski' ? this.ski.wYaw + (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 2; this.char?.ragdoll({ vx: px + vx, vy: Math.max(py, 0) + vy, vz: pz + vz, at: h && h.y > this.y + 1.4 ? 'head' : h && h.y < this.y + 0.7 ? 'legs' : 'chest', force: Math.hypot(vx, vz), spin, minTime: this.isPlayer ? 0.8 : 1.6 }); const v = Math.hypot(px + vx, pz + vz); this.onDown?.(v); G.fx?.burst('snowpuff', this.x, this.y + 0.2, this.z, { size: clamp(0.5 + v * 0.06, 0.5, 2.2) });
    if (this.isPlayer || Math.random() < 0.5) G.audio?.play(this.sex === 'f' ? 'grunt_f' : 'grunt_m', { ...this._at(), rate: 0.95 + Math.random() * 0.12 });
  }
  heal(n) { if (!this.dead) this.hp = Math.min(this.maxHp, this.hp + n); }
  revive(hp = this.maxHp) { this.dead = false; this.ko = false; this.hp = hp; if (this.char) { this.char.dead = false; this.char.revive?.(); } }

  _skiCrash(why, f, info) { const s = this.ski, v = s.speed, hard = why === 'hit' ? f : why === 'impact' || why === 'slam' ? f * 0.8 : v * 0.45; this._copySki(); const dmg = clamp((hard - 5) * (why === 'hit' ? 4.2 : 2.6), 0, 70); s.crashed = false; this.onCrash?.(why, f, info); if (dmg > 0 && this.invuln <= 0) { this.hp -= dmg * (this.isPlayer ? 1 : 0.6); this._emitHit({ type: 'fall', amount: dmg }, dmg, 0, 0); } if (this.hp <= 0) { this.hp = 1; this._out({ type: 'fall' }, 0, 0, 0); } else { if (why === 'hit') { this.vx *= 0.25; this.vz *= 0.25; } this.knockdown(0, why === 'flip' ? 1 : 1.8, 0); } G.audio?.play('bodyfall', { ...this._at(), vol: sat(0.4 + v / 25) }); }
  _skiLand(i) { this.onSkiLand?.(i); if (i.airT < 0.22 || this.far) return; const p = this._at(); G.audio?.play('ski_land', { ...p, vol: sat(0.25 + i.vn / 12), rate: 1.08 - i.vn * 0.015 }); G.fx?.burst('snowpuff', this.ski.x, this.ski.y, this.ski.z, { size: clamp(0.35 + i.vn * 0.1, 0.4, 1.7), n: 8 }); }
  _skiBump(c) { this.onBump?.(c); if (c.c?.tag === 'tree') G.forest?.shake?.(this.x, this.z, sat(c.vn / 8)); G.audio?.play('thud', { ...this._at(), vol: sat(c.vn / 9) }); }
  _footLand(v) { G.audio?.play('step_snow', { ...this._at(), vol: sat(v / 7), rate: 0.8 }); if (v > 9.5) { const d = (v - 9.5) * 9; this.hurt({ amount: d, type: 'fall', force: 0, knock: true }); } else if (v > 6.5) this.stagger = 0.35; }
  _at() { return { x: this.x, y: this.y + 0.8, z: this.z }; }

  // ---- every frame ---------------------------------------------------------------------------------------------------
  _copySki() { const s = this.ski; this.x = s.x; this.y = s.y; this.z = s.z; this.yaw = s.yaw; this.vx = s.vx; this.vz = s.vz; this.vy = s.air ? s.vy : s.gx * s.vx + s.gz * s.vz; this.speed = s.speed; }
  /** Fill foot.in or ski.in before this. */
  move(dt) {
    if (this.stagger > 0) this.stagger -= dt; if (this.guardT > 0) this.guardT -= dt; if (this.invuln > 0) this.invuln -= dt; if (this.busy > 0) this.busy -= dt; const c = this.char;
    if (this.mode === 'foot') { const f = this.foot, I = f.in; if (this.stagger > 0 || this.busy > 0) { I.x = I.z = 0; I.jump = false; } f.update(dt); this.x = f.x; this.y = f.y; this.z = f.z; this.yaw = f.yaw; this.vx = f.vx; this.vy = f.vy; this.vz = f.vz; this.speed = f.speed; if (!this.far) this._footprints(); }
    else if (this.mode === 'ski') { const s = this.ski; s.update(dt); if (this.mode !== 'ski') return this._sync(dt); s.collide(G.physics); if (s.crashed) { s.crashed = false; if (this.mode !== 'ski') return this._sync(dt); } this._copySki(); if (!this.far) this._skiMarks(dt); }
    else if (this.mode === 'down' && c) { this.downT += dt; const p = c.pos; this.vx = damp(this.vx, dt > 0 ? (p.x - this.x) / dt : 0, 12, dt); this.vz = damp(this.vz, dt > 0 ? (p.z - this.z) / dt : 0, 12, dt); this.speed = Math.hypot(this.vx, this.vz); this.vy = 0; this.x = p.x; this.y = p.y; this.z = p.z; if ((!c.down || this.downT > 12) && !this.dead && !this.ko && this.downT > 0.4) { if (c.down) c.reset?.(); this.yaw = c.yaw; const back = this.downFrom; this.mode = 'foot'; this.foot.reset(this.x, this.z, this.yaw, this.y); if (back === 'ski' && this.hasSkis) this.toSkis(true); this.onUp?.(); this._gear(); } }
    else if (this.mode === 'down') { this.downT += dt; if (this.downT > 1.6 && !this.dead && !this.ko) { this.mode = 'foot'; this.foot.reset(this.x, this.z, this.yaw, this.y); if (this.downFrom === 'ski' && this.hasSkis) this.toSkis(true); this.onUp?.(); } } // no body loaded
    this._sync(dt);
  }
  _sync(dt) {
    this.pos.set(this.x, this.y, this.z); const a = this.actor; a.x = this.x; a.y = this.y; a.z = this.z; a.vx = this.vx; a.vz = this.vz; a.h = this.mode === 'down' ? 0.6 : 1.75; G.physics.setActor(a); const c = this.char; if (!c) return;
    if (this.mode === 'down') return; c.pos.copy(this.pos); c.yaw = this.yaw; c.vel.set(this.vx, this.vy, this.vz);
    if (this.mode === 'foot') { const f = this.foot, q = c.foot, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); c.mode = 'foot'; q.speed = f.vx * sy + f.vz * cy; q.strafe = f.vx * cy - f.vz * sy; q.crouch = f.crouch; q.grounded = f.grounded; q.vy = f.vy; q.slope = f.slope; q.drunk = this.drunk; q.wade = f.wade; q.sliding = f.sliding; }
    else if (this.mode === 'ski') { const s = this.ski, q = c.ski; c.mode = this.board ? 'board' : 'ski'; q.speed = s.speed; q.lean = s.lean; q.edge = s.edge; q.compress = s.comp || 0; q.tuck = s.tuck; q.brake = s.brakeT; q.plough = s.plough; q.skate = s.skate; q.skatePh = s.skatePh; q.air = s.air ? Math.max(0.01, s.airT) : 0; q.spin = s.wYaw; q.flip = s.flip; q.wflip = s.wFlip; q.grab = s.grab; q.slip = s.slip; q.wobble = Math.max(s.wobble, this.drunk * 0.4); q.nx = s.nx; q.ny = s.ny; q.nz = s.nz; q.pitch = s.pitch; q.roll = s.roll; q.charge = s.charge; q.load = s.load; q.switch = s.sw; q.landIn = s.air ? s._landIn(s.groundY, 0) : 0; }
  }

  _footprints() { const f = this.foot; if (!f.grounded || this.char?.tracks) return; // the body leaves its own prints where the feet really land
    const deep = f.surface === SURF.SNOW || f.surface === SURF.PISTE || f.surface === SURF.PARK || f.surface === SURF.ICE; const len = this.speed > 5 ? 1.25 : this.speed > 2.6 ? 0.95 : 0.68; this._stepD += this.speed * G.dt; if (this._stepD < len) return; this._stepD %= len; this._ft ^= 1; const s = this._ft ? 0.1 : -0.1, fx = this.x + Math.cos(this.yaw) * s, fz = this.z - Math.sin(this.yaw) * s; if (deep && !f.patch) G.terrain?.trails.foot(fx, fz, this.yaw, 0.055, 0.17, f.surface === SURF.SNOW ? 0.85 : 0.32); const near = this.isPlayer || G.camera && (G.camera.position.x - this.x) ** 2 + (G.camera.position.z - this.z) ** 2 < 260; if (near) { G.audio?.play(f.patch || !deep ? STEP[f.surface] || 'step_snow' : 'step_snow', { x: fx, y: this.y, z: fz, vol: clamp(0.18 + this.speed * 0.07, 0.15, 0.6) * (f.crouch > 0.5 ? 0.35 : 1), rate: 0.94 + Math.random() * 0.12 }); if (f.surface === SURF.SNOW && this.speed > 2.5) G.fx?.spray({ x: fx, y: this.y, z: fz, vx: this.vx * 0.3, vy: 0.5, vz: this.vz * 0.3, amount: 0.8, spread: 0.6 }); } if (this.isPlayer) this.onStep?.(f.surface); }

  _skiMarks(dt) {
    const b = this.ski, tr = G.terrain?.trails, cam = G.camera; let vol = 0; if (!b.air) {
      const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), rx = -cy, rz = sy, slip = Math.abs(Math.sin(b.slip)), snow = !b.patch || b.surface === SURF.PARK; const wide = b.plough > 0.3 ? 0.2 : 0.125; if (tr && snow && b.surface !== SURF.ROCK) { const p = this._pl || (this._pl = [0, 0, 0, 0, false]); for (let i = 0; i < 2; i++) { const q = i ? wide : -wide, x = b.x + rx * q, z = b.z + rz * q; if (p[4] && b.speed > 0.15) tr.stamp(p[i * 2], p[i * 2 + 1], x, z, 0.045 + slip * 0.6, (b.surface === SURF.SNOW ? 0.42 : 0.16) + 0.26 * Math.min(1, b.edge) + slip * 0.16, 0.22 + slip * 0.5); p[i * 2] = x; p[i * 2 + 1] = z; } p[4] = true; }
      const deep = b.surface === SURF.SNOW ? 1 : 0, amt = Math.min(1.7, b.scrape / 13 + b.edge * b.speed * 0.013 + deep * Math.min(0.5, b.speed * 0.028) + b.plough * b.speed * 0.05) * (b.load > 0.15 ? 1 : 0); if (amt > 0.06 && snow && G.fx) { const out = Math.abs(b.slip) > 0.12 ? Math.sign(b.slip) : -Math.sign(b.lean || 1), k = out * (0.8 + b.speed * 0.11), back = slip > 0.5 ? 0 : 0.45; G.fx.spray({ x: b.x - sy * back + rx * out * 0.2, y: b.y, z: b.z - cy * back + rz * out * 0.2, vx: b.vx * 0.6 + rx * k, vy: 0.5 + b.speed * 0.055, vz: b.vz * 0.6 + rz * k, amount: amt * (this.isPlayer ? 1 : 0.55) * dt * 60, spread: 0.5 + slip }); } vol = 1;
    } else if (this._pl) this._pl[4] = false;
    if (!G.audio) return; const near = this.isPlayer || (cam && (cam.position.x - b.x) ** 2 + (cam.position.z - b.z) ** 2 < 900); if (near && !this._glide) this._glide = { g: G.audio.loop('ski_glide', { ...this._at(), vol: 0 }), c: G.audio.loop('ski_carve', { ...this._at(), vol: 0 }), s: G.audio.loop('ski_skid', { ...this._at(), vol: 0 }) }; else if (!near && this._glide) this._stopGlide(); if (this._glide) { const o = this._o || (this._o = { x: 0, y: 0, z: 0, vol: 0, rate: 1 }), v = b.speed, soft = b.surface === SURF.SNOW ? 0.45 : 1, L = this._glide, sl = Math.abs(Math.sin(b.slip)); o.x = b.x; o.y = b.y; o.z = b.z; o.p1 = b.surface; o.vol = vol * smooth(0.3, 18, v) * 0.55 * soft; o.rate = 0.7 + v * 0.028; L.g?.set(o); o.vol = vol * smooth(0.25, 0.9, b.edge) * smooth(3, 14, v) * 0.7 * soft * sat(b.load); o.rate = 0.8 + v * 0.018; L.c?.set(o); o.vol = vol * sat(b.scrape / 11) * (0.4 + 0.6 * sl) * smooth(0.5, 6, v); o.rate = 0.75 + v * 0.02; L.s?.set(o); }
  }
  _stopGlide() { if (!this._glide) return; for (const k in this._glide) this._glide[k]?.stop?.(0.12); this._glide = null; }
  remove() { this.removed = true; this._stopGlide(); G.physics?.dropActor(this.actor); this.char?.remove(); }

  distTo(o) { return Math.hypot(o.x - this.x, o.z - this.z); }
  faceTo(x, z, dt, rate = 8) { this.foot.yaw = this.yaw = dampAngle(this.yaw, Math.atan2(x - this.x, z - this.z), rate, dt); }
  angleTo(o) { return Math.abs(wrapAngle(Math.atan2(o.x - this.x, o.z - this.z) - this.yaw)); }
}
