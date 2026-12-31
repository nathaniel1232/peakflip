// One person with a mind: where they are going, what they noticed, how they feel about it and what they do next.
import { G } from '../core/G.js';
import { Person, untouchable } from '../chars/person.js';
import { WEAPONS, MOVES } from '../player/combat.js';
import { clamp, sat, damp, dampAngle, wrapAngle, hash2 } from '../core/math.js';
import { line } from './lines.js';
import { WALK, join } from './crowd-walk.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)];
export function randomTemper(role) { const r = R(); if (role === 'pupil' || role === 'footballer') return r < 0.6 ? 'calm' : 'normal'; if (role === 'bouncer' || role === 'guard' || role === 'police') return 'hero'; if (role === 'rich') return r < 0.35 ? 'coward' : r < 0.55 ? 'hot' : 'normal'; return r < 0.24 ? 'calm' : r < 0.62 ? 'normal' : r < 0.78 ? 'coward' : r < 0.92 ? 'hot' : 'hero'; }

export class Npc extends Person {
  constructor(o = {}) {
    super({ hp: o.role === 'bouncer' ? 130 : o.role === 'guard' ? 110 : 62, ...o }); this.temper = o.temper || randomTemper(this.role); this.strength = o.strength ?? (this.role === 'bouncer' ? 1.25 : this.role === 'guard' || this.role === 'police' ? 1 : this.temper === 'hot' ? 0.8 : 0.6); this.persist = !!o.persist; this.fear = 0; this.anger = 0; this.cash = o.cash ?? Math.round(({ rich: 260, guard: 60, local: 45 }[this.role] || 90) * (0.4 + R() * 1.2)); this.seedN = this.id * 7.31; this.calling = 0; this.striking = 0; this.weaponId = o.weapon || null; this.team = o.team || null;
    this.job = null; this.act = null; this.k = 0; this.lod = 1; this.acc = 0; this._av = 0; this._avT = 0; this._say = 0; this.bumps = 0; this.koT = 0; this.home = { x: this.x, z: this.z, yaw: this.yaw }; this.born = G.time; this.stamina = 100; this.spd = 0.9 + hash2(this.id, 3) * 0.25; this.hates = null; this.offender = null; this.foot.onJump = null; if (this.weaponId) this.take(WEAPONS[this.weaponId]?.item);
  }

  // ---- orders. Each returns a promise that resolves true when done, false when it was interrupted ---------------------------
  _order(job) { this._finish(false); this.job = job; this.act = null; job.t = 0; return new Promise((r) => { job.done = r; }); }
  _finish(ok = true) { const j = this.job; this.job = null; if (j && j.done) { const d = j.done; j.done = null; d(ok); } }
  goTo(x, z, { run = 0, r = 0.7, yaw = null } = {}) { return this._order({ k: 'goto', x, z, run, r, yaw }); }
  follow(target, { dist = 2.4 } = {}) { this._order({ k: 'follow', target, dist }); return this; }
  attack(target, { weapon = null, giveUp = 60 } = {}) { if (this.quit) return this; if (this.minor || G.safe?.(this.x, this.z)) { this.bark('step_back'); return this; } if (this.mode === 'sit') G.ai?._leaveSeat(this); this.hostileTo = target; if (weapon) { this.weaponId = weapon; this.take(WEAPONS[weapon].item); } this.act = { k: 'attack', target, t: 0, cd: 0.4 + R() * 0.7, giveUp, side: R() < 0.5 ? -1 : 1 }; return this; }
  flee(from, t = 11) { this._drop(); this.act = { k: 'flee', from, t: 0, T: t }; return this; }
  cower(t = 7) { this._drop(); this.act = { k: 'cower', t: 0, T: t }; this.char?.play('cower', { loop: true, fade: 0.2 }); return this; }
  surrender(t = 9) { this._drop(); this.hostileTo = null; this.act = { k: 'handsup', t: 0, T: t }; this.char?.play('hands_up', { loop: true, fade: 0.15 }); return this; }
  call(crime) { this._drop(); if (this.phoneless) { this.act = { k: 'flee', from: crime.by, t: 0, T: 9 }; return this; } this.act = { k: 'call', t: 0, crime, far: 0 }; return this; }
  film(at, t = 8) { this.act = { k: 'film', t: 0, T: t, at }; this.char?.hold('phone', 'R'); this.char?.play('idle_phone', { loop: true, upper: true, fade: 0.25 }); return this; }
  help(target) { this.act = { k: 'help', t: 0, target }; return this; }
  anim(clip, o = {}) { this.char?.play(clip, o); return this; }
  wait() { this._finish(false); this.act = null; return this; }
  drive(vehicle, target = null, style = 'calm') { this._order({ k: 'drive', vehicle, target, style }); return this; }
  say(text, sec = 2.6) {  if (!text || this._say > G.time) return; this._say = G.time + sec + 0.4; this.talkUntil = G.time + sec; if (this.char) this.char.talk = 1; G.audio?.say?.(this, this.anger > 0.5 ? 'angry' : this.fear > 0.5 ? 'scared' : 'calm'); const p = G.player; if (p && this.distTo(p) < 13 && Math.abs(this.y - p.y) < 5) G.hud?.bark?.(this, text, sec); }
  bark(key) { this.say(line(key)); }
  _drop() { this.calling = 0; if (this.char) { if (this.char.ground === 'towel') { this.char.ground = null; if (this.job?.lie) this.job = null; } if (this.char.item === 'phone') this.char.hold(this.weaponId ? WEAPONS[this.weaponId].item : null, 'R'); this.char.stop(0.2); } }
  _calm() { this.act = null; this.hostileTo = null; this.calling = 0; this.guard = false; this._drop(); if (this.job) this.job.t = 0; if (this.seatRef && this.job?.k === 'sit') this.job.on = false; }

  /** Somebody tried something with a pupil, or on safe ground: they step back and say so. */
  onSpared(by) { if (this._sp > G.time) return; this._sp = G.time + 2.5; this.eyeing = G.time + 4; this.eyeOn = by; this.bark(this.minor && Math.random() < 0.3 ? 'tell_teacher' : 'step_back'); }

  // ---- what happens to them --------------------------------------------------------------------------------------------------
  noticed(p) { if (!this.act && !(this._sn > G.time) && this.able) { this._sn = G.time + 14; if (R() < 0.55) G.after(0.5, () => { if (this.able && !this.act) this.bark('stare'); }); } this.eyeing = G.time + 2.5; this.eyeOn = p; }
  onUp() { if (this.dead) return; if (this.act?.k === 'attack' && this.hp > 18) return; if (this.hates && this.temper === 'hot' && this.hp > 25) this.attack(this.hates); }

  // ---- thinking ----------------------------------------------------------------------------------------------------------------
  update(dt) {
    if (this.removed) return; const cam = G.camera.position, d2 = (cam.x - this.x) ** 2 + (cam.z - this.z) ** 2; this.camD = Math.sqrt(d2); this.lod = this.camD < 70 ? 1 : this.camD < 170 ? 2 : 4; this.far = this.camD > 55; this.acc += dt; this.k++; if ((this.k + this.id) % this.lod) return; dt = Math.min(this.acc, 0.12); this.acc = 0;
    this.fear = Math.max(0, this.fear - dt * 0.05); this.anger = Math.max(0, this.anger - dt * 0.03); if (this.striking > 0) this.striking -= dt; this.dog?.update(dt); if (this.char && this.talkUntil && this.talkUntil < G.time) { this.char.talk = 0; this.talkUntil = 0; } this.stamina = Math.min(100, this.stamina + dt * 14);
    if (this.dead) { this.move(dt); return; } if (this.ko) { this.koT += dt; if (this.koT > 26 + (this.id % 7) * 3 && !this.persist) { this.koT = 0; this.revive(34); this.anger = 0.4; G.after(1.6, () => { if (this.removed || this.dead) return; this.bark('ko_up'); if (this.offender && !this.reported && R() < 0.6) this.call({ kind: 'assault', x: this.x, z: this.z, by: this.offender, heat: 1, victim: this }); }); } this.move(dt); return; }
    if (this.mode === 'down' || this.mode === 'scene') { this.move(dt); return; } if (this.mode === 'ride' && this.job?.k !== 'drive' && this.act?.k !== 'drive') { this._sync(dt); return; }
    const f = this.foot.in; f.x = f.z = 0; f.run = 0; f.face = null; f.jump = false; if (this.guard && this.guardT <= 0) { this.guard = false; this.char?.stop(0.15); }
    if (this.stagger <= 0 && this.busy <= 0) { const a = this.act; if (a) { a.t += dt; const r = ACTS[a.k](this, a, dt); if (r && this.act === a) this._calm(); } else if (this.job) { this.job.t += dt; const j = this.job, r = JOBS[j.k](this, j, dt); if (r && this.job === j) this._finish(true); } else IDLE(this, dt); }
    if (this.keep && !this.act && this.lod < 3 && this.char && !this.char.clip && this.mode !== 'down') this.char.play(this.keep, { loop: true, upper: true, fade: 0.4 }); if (this.foot.swim) this._float(); else if (this._fl) { this._fl = false; this.char?.stop(0.3); } if (this.mode === 'ride') { this._sync(dt); return; } if (this.mode === 'sit') { this._look(dt); this._sync(dt); return; } this._look(dt); this.move(dt);
  }
  /** Whoever is in deep water swims, whatever else they had in mind. */
  _float() { this._fl = true; const c = this.char; if (!c) return; const w = this.speed > 0.25 ? 'swim' : 'tread'; if (c.clip !== w) c.play(w, { loop: true, fade: 0.3 }); }
  _look() { const c = this.char; if (!c?.lookAt || this.lod > 1) return; const p = G.player; if (this.act?.target || (this.eyeing > G.time && this.eyeOn)) { const o = this.act?.target || this.eyeOn; c.lookAt(LK.set(o.x, o.y + 1.6, o.z)); } else if (p && this.distTo(p) < 3.2 && Math.sin(G.time * 0.35 + this.seedN) > 0.1) c.lookAt(LK.set(p.x, p.y + 1.62, p.z)); else c.lookAt(null); }

  // ---- getting about -----------------------------------------------------------------------------------------------------------
  /** Walk towards a point, round small obstacles. Returns the distance left. */
  step(x, z, run, dt, face = null) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); if (d < 0.05) return d; let a = Math.atan2(dx, dz); this._avT -= dt; if (this._avT <= 0 && !this.far) { this._avT = 0.25 + R() * 0.12; const y = this.y + 0.7, L = Math.min(d, run ? 3 : 1.9); let turn = 0; if (d > 0.9 && G.physics.raycast(this.x, y, this.z, Math.sin(a), 0, Math.cos(a), { max: L, terrain: false, ignore: this })) { for (const t of [0.6, -0.6, 1.15, -1.15, 1.75, -1.75]) if (!G.physics.raycast(this.x, y, this.z, Math.sin(a + t), 0, Math.cos(a + t), { max: L, terrain: false, ignore: this })) { turn = t; break; } if (turn) this._avT = 0.5; }
      if (!turn && this.speed > 0.4) G.physics.actorsNear(this.x + Math.sin(a) * 1.1, this.z + Math.cos(a) * 1.1, 0.5, (q) => { if (q.ref !== this && q.ref !== this.act?.target && q.type === 'char') turn = wrapAngle(Math.atan2(q.x - this.x, q.z - this.z) - a) > 0 ? -0.55 : 0.55; }); if (!turn && L > 1.2) { const wx = this.x + Math.sin(a) * 1.8, wz = this.z + Math.cos(a) * 1.8, W = G.world; if (!this.foot.swim && W.waterAt(wx, wz) !== -Infinity && W.topAt(wx, wz, this.y + 0.5, 0.6) < this.y - 1.1) turn = this.id & 1 ? 1.9 : -1.9; if (turn) this._avT = 0.6; } this._av = turn; }
    a += this._av; const k = run ? 1 : this.spd * clamp(d / 0.8, 0.3, 1); const f = this.foot.in; f.x = Math.sin(a) * k; f.z = Math.cos(a) * k; f.run = run; f.face = face; return d;
  }
  /** People far away slide along the ground instead of asking the physics about every step; people who only stand need none of it either. */
  move(dt) {
    const f = this.foot, I = f.in; if (this.mode !== 'foot' || f.swim || !f.grounded || f.drive || this.stagger > 0 || this.busy > 0 || I.jump) return super.move(dt); const l = Math.hypot(I.x, I.z), still = l < 0.02 && Math.abs(f.vx) + Math.abs(f.vz) < 0.06; if (!this.far && (!still || (this.k + this.id) % 24 === 0) || this.act?.k === 'attack') return super.move(dt);
    if (this.guardT > 0) this.guardT -= dt; if (this.invuln > 0) this.invuln -= dt; if (still) f.vx = f.vz = 0; else { const v = (I.run >= 1 ? 3.9 + (I.run - 1) * 2.7 : 1.55 + I.run * 2.35) * Math.min(1, l), k = l > 0.02 ? v / l : 0; f.vx = damp(f.vx, I.x * k, 8, dt); f.vz = damp(f.vz, I.z * k, 8, dt); f.x += f.vx * dt; f.z += f.vz * dt; if ((this._gy = (this._gy || 0) - 1) < 0) { this._gy = 2; this._g0 = G.world.topAt(f.x, f.z, f.y, 0.7); } if (Math.abs(this._g0 - f.y) > 2) return super.move(dt); f.y = damp(f.y, this._g0, 9, dt); }
    f.speed = Math.hypot(f.vx, f.vz); const face = I.face ?? (l > 0.05 ? Math.atan2(I.x, I.z) : null); if (face !== null) f.yaw = dampAngle(f.yaw, face, 9, dt); this.x = f.x; this.y = f.y; this.z = f.z; this.yaw = f.yaw; this.vx = f.vx; this.vz = f.vz; this.vy = 0; this.speed = f.speed; this._sync(dt);
  }
  remove() { if (this.seatRef?.of) this.seatRef.of.taken = null; this.dog = null; super.remove(); }
}
const LK = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };

// ---- routines ----------------------------------------------------------------------------------------------------------------------
const FID = { cold: ['idle_look', 'idle_warm', 'check_watch'], bar: ['drink_beer', 'laugh', 'talk_a', 'lean_bar', 'toast', 'cheer'] };
function IDLE(n) { if (!n.char || n.lod > 2) return; if (!(n._fid > G.time)) { n._fid = G.time + 5 + R() * 9; if (!n.char.clip) n.char.play(pick(n.fidget || FID.cold), { fade: 0.35 }); } }
export const JOBS = {
  goto(n, j, dt) { const d = n.step(j.x, j.z, j.run, dt); if (d < j.r) { if (j.yaw !== null && j.yaw !== undefined) { n.foot.in.face = j.yaw; n.foot.in.x = n.foot.in.z = 0; if (Math.abs(wrapAngle(j.yaw - n.yaw)) > 0.15 && j.t < (j.lim = j.lim || j.t + 1.5)) return false; } return true; } return j.t > 240; },
  follow(n, j, dt) { const t = j.target; if (!t || t.removed) return true; const d = n.distTo(t); if (d > j.dist) n.step(t.x, t.z, d > 9 ? 2 : d > 4.5 ? 1 : t.speed > 2.5 ? 1 : 0, dt); else if (d < 0.9) { const a = Math.atan2(n.x - t.x, n.z - t.z); n.step(n.x + Math.sin(a), n.z + Math.cos(a), 0, dt); } else IDLE(n); return false; },
  ...WALK,
  stand(n, j, dt) { if (j.yaw !== undefined) n.foot.in.face = j.yaw; j.c?.tick(n, dt); if (n.char && !n.char.clip && n.lod < 4 && !(n._fid > G.time)) { n._fid = G.time + (j.gap ?? 1) * (0.3 + R()); const c = pick(j.clips || FID.cold); if (c) n.char.play(c, { fade: 0.3, loop: false }); } return j.T !== undefined && j.t > j.T; },
  loop(n, j, dt) { if (j.yaw !== undefined) n.foot.in.face = j.yaw; j.c?.tick(n, dt); if (j.line && n.lod < 2 && R() < dt * 0.07) n.bark(j.line); if (n.char && n.char.clip !== j.clip && n.lod < 4) n.char.play(j.clip, { loop: true, fade: 0.4, speed: j.speed || 1, upper: !!j.upper }); if (j.swap && j.t > j.swap) { j.t = 0; j.swap = 7 + R() * 12; j.clip = pick(j.list); } return false; },
  sit(n, j, dt) {
    if (!j.on) { const s = j.seat; j.on = true; n.seatRef = s; n.hold('sit', 'sit'); if (n.char) { n.char.sit.kind = s.kind === 'bar' || s.kind === 'sofa' || s.kind === 'bench' ? s.kind : 'chair'; n.char.sit.h = s.h; } n.place(s.x, s.floor ?? s.y, s.z, s.rot || 0); } j.c?.tick(n, dt); if (j.lesson && n.lod < 2 && R() < dt * 0.006) n.bark('answer');
    if (n.char && !n.char.clip && !(n._fid > G.time)) { n._fid = G.time + 4 + R() * 9; const c = pick(j.clips || ['sit_talk', 'laugh']); n.char.play(c, { upper: true, fade: 0.3, loop: c === 'write_desk' }); } else if (j.lesson && n.char?.clip === 'write_desk' && R() < dt * 0.03) n.char.stop(0.4); return false; },
  // two or more people talking in a ring
  chat(n, j, dt) { const c = j.c; if (c.off) return true; if (j.t > (j.T || (j.T = 60 + R() * 120)) && n.cat === 'hang') { if (c.lead === n) c.off = true; } if (n.distTo({ x: j.x, z: j.z }) > 0.45) { n.step(j.x, j.z, 0, dt, null); return j.t > 90; } n.foot.in.face = Math.atan2(c.x - n.x, c.z - n.z); c.tick(n, dt); if (n.char && !n.char.clip && R() < dt * 0.12) n.char.play(pick(['idle_look', 'laugh', 'idle_warm']), { fade: 0.3 }); return false; },
  // round and round in the water, never far from where they went in; the shallow ones splash about
  swim(n, j, dt) { if (!j.deep) { if (n.char && !n.char.clip && !(n._fid > G.time)) { n._fid = G.time + 2 + R() * 6; n.char.play(pick(['splash_water', 'idle_warm', 'shade_eyes']), { fade: 0.3, loop: false }); } if (n.foot.swim) j.deep = true; return false; } if ((j.next -= dt) < 0) { j.next = 6 + R() * 10; for (let i = 0; i < 5; i++) { const a = R() * 6.283, d = 3 + R() * 13, x = j.x0 + Math.sin(a) * d, z = j.z0 + Math.cos(a) * d; if (G.world.depthAt(x, z) > 1.35) { j.x = x; j.z = z; break; } } if (R() < 0.12) n.bark('swim'); } if (Math.hypot(j.x - n.x, j.z - n.z) > 1) n.step(j.x, j.z, 0, dt); return false; },
  fish(n, j, dt) { n.foot.in.face = j.yaw; if ((j.next -= dt) < 0) { j.next = 14 + R() * 22; n.char?.play('cast_rod', { fade: 0.3, onEnd: () => n.char?.play('reel_rod', { loop: true, upper: true, fade: 0.4 }) }); } return false; },
  // from shelf to shelf, from door to door, down the corridor
  browse(n, j, dt) { if (j.wait > 0) { j.wait -= dt; if (j.to && j.to.rot !== undefined) n.foot.in.face = j.to.rot; IDLE(n); if (j.wait <= 0) { j.to = pick(j.at); j.t = 0; } return false; } const q = j.to || (j.to = pick(j.at)); if (n.step(q.x + Math.sin(n.seedN) * 0.35, q.z + Math.cos(n.seedN) * 0.35, 0, dt) < 0.6 || j.t > 25) j.wait = 3 + R() * 9; return false; },
  drive(n, j, dt) { return G.ai.traffic.drive(n, j, dt); },
  // a mission or an activity moves this person itself
  script(n, j, dt) { return j.fn(n, dt, j); },
};

// ---- reactions ---------------------------------------------------------------------------------------------------------------------
export const ACTS = {
  attack(n, a, dt) {
    const T = a.target; if (!T || T.removed || T.dead || T.ko || a.t > a.giveUp) { if (T && (T.dead || T.ko)) { n.bark('fight_win'); n.char?.play(pick(['cheer', 'point', 'clap']), { fade: 0.2 }); } G.ai.release(n); return true; } const d = n.distTo(T), w = WEAPONS[n.weaponId]; if (d > (n.persist ? 260 : 60)) { G.ai.release(n); return true; } if (T.mode === 'ride' && !w?.gun) { if (d < 3 && T.speed < 2) { a.cd -= dt; if (a.cd < 0) { a.cd = 1.2; T.vehicle?.bash?.(8, n); n.char?.play('kick', { fade: 0.08 }); } } else n.step(T.x, T.z, 2, dt); if (d > 30) { n.call({ kind: 'assault', x: T.x, z: T.z, by: T, heat: 1 }); } return false; }
    if (n.hp < n.maxHp * 0.3 && n.temper !== 'hero' && !n.team && !a.brave) { if (R() < 0.5) a.brave = true; else { G.ai.release(n); n.bark('yield'); if (R() < 0.5) n.surrender(5); else n.flee(T); return false; } }
    if (G.safe?.(n.x, n.z)) { G.ai.release(n); n.hostileTo = null; n.bark('step_back'); return true; } if (w?.gun && d > 3.2) { const near = d < 26 && G.ai.sees(n, T, 60); if (!near) n.step(T.x, T.z, d > 18 ? 2 : 1, dt); else { n.foot.in.face = Math.atan2(T.x - n.x, T.z - n.z); if (d < 9) n.step(n.x + (n.x - T.x), n.z + (n.z - T.z), 0, dt, n.foot.in.face); } shootAt(n, a, T, d, w, dt); return false; } if (n.char?.aim) n.char.aim.on = false;
    const mine = G.ai.token(n, T), reach = mine ? 1.15 : 2.7; if (d > 5 || (d > reach + 0.5 && mine)) { n.step(T.x, T.z, d > 5 ? 2 : 1, dt, d < 4 ? Math.atan2(T.x - n.x, T.z - n.z) : null); return false; } const face = n.foot.in.face = Math.atan2(T.x - n.x, T.z - n.z); if (T.mode === 'down') { a.cd = Math.max(a.cd, 0.5); if (d < 1.8) n.step(n.x - (T.x - n.x), n.z - (T.z - n.z), 0, dt, face); return false; }
    if (!mine) { a.side = Math.sin(G.time * 0.4 + n.seedN) > 0 ? 1 : -1; const k = d < 2.2 ? -0.6 : d > 3 ? 0.6 : 0, sx = Math.sin(face), cx = Math.cos(face); n.foot.in.x = -cx * a.side * 0.55 + sx * k; n.foot.in.z = sx * a.side * 0.55 + cx * k; return false; }
    if (d < 0.75) { n.foot.in.x = -Math.sin(face) * 0.6; n.foot.in.z = -Math.cos(face) * 0.6; } if (T.isPlayer && T.lock === n && T.free > 0.1 && n.guardT <= 0 && R() < dt * (n.temper === 'hero' ? 3.4 : 1.5)) { n.guard = true; n.guardT = 0.55; n.char?.play('block', { upper: true, fade: 0.06 }); return false; }
    a.cd -= dt * (0.8 + n.strength * 0.4); if (a.cd <= 0 && !n.guard) { const club = w?.melee, mv = a.next || (club ? pick(['swing_club', 'swing_club', 'swing_two']) : pick(['punch_l', 'punch_r', 'punch_r', 'kick', 'shove', n.strength > 0.9 ? 'punch_heavy' : 'punch_l'])); a.next = null; const free = G.combat.melee(n, mv, { target: T, scale: club ? (w.scale || 1) * 0.8 : 1 }); n.striking = (MOVES[mv].t || 0.2) + 0.1; n.busy = free; a.n = (a.n || 0) + 1; if (R() < 0.45 && a.n % 3) { a.cd = free * 0.6; } else a.cd = 0.75 + R() * 1.1; if (R() < 0.1) n.bark('fight'); } return false;
  },
  flee(n, a, dt) {
    const f = a.from, d = f ? n.distTo(f) : 99; if (n.mode === 'sit') G.ai._leaveSeat(n); if (!a.dir || (n.k & 15) === 0) { const base = f ? Math.atan2(n.x - f.x, n.z - f.z) : n.yaw; let best = base, bs = -1e9; for (let i = 0; i < 5; i++) { const q = base + (i - 2) * 0.55, h = G.physics.raycast(n.x, n.y + 0.8, n.z, Math.sin(q), 0, Math.cos(q), { max: 9, terrain: false, ignore: n }), up = G.world.heightAt(n.x + Math.sin(q) * 6, n.z + Math.cos(q) * 6) - n.y, s = (h ? h.t : 9) - Math.abs(i - 2) * 1.2 - Math.max(0, up) * 2 - (G.world.depthAt(n.x + Math.sin(q) * 5, n.z + Math.cos(q) * 5) > 0.6 && up < -0.8 ? 12 : 0); if (s > bs) { bs = s; best = q; } } a.dir = best || 0.001; } n.step(n.x + Math.sin(a.dir) * 6, n.z + Math.cos(a.dir) * 6, 2, dt); if (a.t > a.T || d > 55) { if (a.then) { a.then(); return false; } return true; } return false;
  },
  cower(n, a) { if (a.t > a.T) { if (n.fear > 0.4) { n.flee(n.offender || G.player, 9); return false; } return true; } return false; },
  handsup(n, a) { const p = G.player; if (p) n.foot.in.face = Math.atan2(p.x - n.x, p.z - n.z); const held = p && p.weapon !== 'fists' && n.distTo(p) < 14 && (p.aiming || p.lock === n); if (held) a.T = Math.max(a.T, a.t + 2.5); if (a.t > a.T) { n.flee(p, 12); if (n.crimeSeen) { const c = n.crimeSeen; n.act.then = () => n.call(c); } return false; } return false; },
  // away from the trouble first, then the phone
  call(n, a, dt) {
    const c = a.crime, by = c.by || G.player, d = n.distTo(by); if (!a.ring) { if (n.mode === 'sit' && d < 9) G.ai._leaveSeat(n); if (d < 9 && a.t < 5 && by.speed !== undefined) { const x = n.x - by.x, z = n.z - by.z, l = Math.hypot(x, z) || 1; n.step(n.x + (x / l) * 5, n.z + (z / l) * 5, 2, dt); return false; } a.ring = true; a.t = 0; n.char?.hold('phone', 'R'); n.char?.play('phone_call', { loop: true, upper: n.mode === 'sit', fade: 0.25 }); n.bark('call'); G.events.emit('calling', { npc: n, crime: c }); }
    n.foot.in.face = Math.atan2(by.x - n.x, by.z - n.z) + 0.5; n.calling = sat(a.t / 6); if (a.t >= 6) { n.calling = 0; n.reported = true; G.police?.report?.(c, n); if (R() < 0.5) n.bark('called'); n._drop(); n.fear *= 0.5; if (d < 25) { n.flee(by, 7); return false; } return true; } return false;
  },
  film(n, a) { const o = a.at; n.foot.in.face = Math.atan2(o.x - n.x, o.z - n.z); if (n.distTo(o) < 3.2) { n.foot.in.x = -Math.sin(n.foot.in.face) * 0.7; n.foot.in.z = -Math.cos(n.foot.in.face) * 0.7; } if (a.t > a.T) { n.filmed = true; return true; } return false; },
  help(n, a, dt) { const T = a.target; if (!T || T.removed || (!T.ko && T.mode !== 'down') || a.t > 30) return true; if (n.step(T.x, T.z, 1, dt) < 1.1) { n.foot.in.x = n.foot.in.z = 0; n.foot.in.face = Math.atan2(T.x - n.x, T.z - n.z); if (!a.on) { a.on = true; n.char?.play('kneel_fix', { loop: true, fade: 0.25 }); n.bark('help'); a.t = 0; } if (a.t > 7) { if (T.koT !== undefined) T.koT = 99; return true; } } return false; },
  gawk(n, a) { const o = a.at; n.foot.in.face = Math.atan2(o.x - n.x, o.z - n.z); return a.t > a.T; },
};
function shootAt(n, a, T, d, w, dt) { const c = n.char, ok = d < w.range * 0.6 && G.ai.sees(n, T, 90); if (c?.aim) { c.aim.on = ok; c.aim.yaw = Math.atan2(T.x - n.x, T.z - n.z); c.aim.pitch = -Math.atan2(T.y + 1.1 - n.y - 1.45, Math.max(1, d)); c.aim.weapon = w.item; } a.cd -= dt; if (!ok || a.cd > 0) return; a.burst = (a.burst ?? 2) - 1; a.cd = a.burst > 0 ? w.rate + 0.12 : 1.1 + R() * 1.4; if (a.burst <= 0) a.burst = w.pellets ? 1 : 2 + Math.floor(R() * 2); const ox = n.x + Math.sin(n.yaw) * 0.4, oy = n.y + 1.45, oz = n.z + Math.cos(n.yaw) * 0.4, tx = T.x + T.vx * 0.05 - ox, ty = T.y + (T.mode === 'down' ? 0.35 : 1.1) - oy, tz = T.z + T.vz * 0.05 - oz, l = Math.hypot(tx, ty, tz) || 1, err = 0.03 + T.speed * 0.0028 + d * 0.0007 + (n.speed > 3 ? 0.03 : 0); G.combat.fire(n, w, ox, oy, oz, tx / l, ty / l, tz / l, err); n.shots = (n.shots || 0) + 1; }
export { untouchable, join };
