// G.chars: every person in the game. Owns the pose of each body and hands finished bone matrices to the renderer
// (people.js, or the built-in mannequin while that is missing). See docs/ARCHITECTURE.md for the public fields.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, sat, damp, smooth, hash2, noise2, wrapAngle } from '../core/math.js';
import { NB, BI } from './skeleton.js';
import { J, SGN, FN, V, WQ, WP, Pose, MASK, blend, fkUpper, legs, emit, rot, irot, qeuler, qmul, qcmul, qaxis, qnorm, qlerp, mirror, PALM, mat4 } from './pose.js';
import { CLIPS } from './clips.js';
import { headBody, FACE } from './motion-bake.js';
import { Walk } from './motion-gait.js';
import { SkiPose } from './ski-pose.js';
import { Seat } from './motion-seat.js';
import { Ragdoll } from './ragdoll.js';
import { carry, aimPose } from './motion-hold.js';

const P = new Pose(), C = new Pose(), Q = new Float64Array(12), RQ = new Float64Array(8), RP = new Float64Array(3), GO = {}, FACE_T = new Float32Array(FACE), M4 = new Float64Array(16), IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere(), v3 = new THREE.Vector3();
const BEAT = () => { const b = G.audio?.beat; if (typeof b === 'number') return b; if (b && typeof b === 'object') return b.pos ?? b.beat ?? G.time * (b.bpm || 124) / 60; return G.time * 124 / 60; };
let ids = 1;

class Layer { constructor(clip, o) { this.clip = clip; this.t = 0; this.w = 0; this.out = 0; this.done = false; this.ev = 0; this.o = o; this.fade = o.fade ?? clip.fade; this.speed = o.speed ?? 1; this.loop = o.loop ?? clip.loop; this.upper = o.upper ?? clip.upper; this.hold = o.hold ?? clip.hold; this.mirror = !!o.mirror; } }

export class Char {
  constructor(sys, o) {
    this.sys = sys; this.id = 'char' + ids; this.n = ids++; this.look = o.look || {}; this.tier = o.tier || 'npc'; this.scale = this.look.height || 1;
    this.pos = new THREE.Vector3(o.x || 0, o.y ?? (G.world ? G.world.groundAt(o.x || 0, o.z || 0, 1e9, 0, GO).y : 0), o.z || 0); this.vel = new THREE.Vector3(); this.yaw = o.yaw || 0; this.visible = true;
    this.mode = 'foot';
    this.foot = { speed: 0, strafe: 0, crouch: 0, grounded: true, vy: 0, slope: 0, tired: 0, drunk: 0 };
    this.ski = { speed: 0, lean: 0, edge: 0, compress: 0, tuck: 0, brake: 0, plough: 0, skate: 0, air: 0, spin: 0, flip: 0, grab: null, slip: 0, poleL: 0, poleR: 0, wobble: 0, style: 0.8, auto: false, autoPole: true };
    this.sit = { kind: 'chair', steer: 0, lean: 0 }; this.aim = { on: false, pitch: 0, yaw: 0, weapon: 'pistol' }; this.gear = { skis: false, poles: false, board: false };
    this.item = null; this.itemL = null; this.itemR = null; this.talk = 0; this.mood = 0; this.onEvent = null; this.dead = false; this.data = null; this.tracks = true;
    this.slot = sys.people.add(this.look, this.tier); const s = (this.look.face ?? 0) * 7919 + this.n * 131; this.seed = s | 0;
    this.walk = new Walk(this.seed, this.look); this.walk.on.step = onStep; this.walk.on.skid = onSkid; this.skier = null; this.seat = null; this.rag = null; this.up = null;
    this.layers = []; this.frame = this.n % 6; this.lod = 0; this.acc = 0; this.wx = this.pos.x; this.wy = this.pos.y; this.wz = this.pos.z; this.posed = false; this.modeW = 1; this.prev = null; this.root = new Float64Array(7); this.idle = 9; this.cut = false; this.floor = null; this.wyaw = 0; this.vyaw = this.yaw; this.cabin = false; this.modeWas = 'foot';
    this.look3 = null; this._look = new THREE.Vector3(); this.lkY = 0; this.lkP = 0; this.lkW = 0; this.lkVY = 0; this.lkVP = 0; this.glT = 1 + hash2(s, 1) * 4; this.glY = 0; this.glP = 0; this.blT = hash2(s, 2) * 4; this.bl = 0; this.tlT = 0; this.tilt = 0; this.aimW = 0; this.recoil = 0; this.aimItem = null; this.gun = new Float64Array(7); this.gunP = new Float64Array(4); this.holdW = [0, 0]; this.heldAs = [null, null]; this.shoulder = false; this.shW = 0;
    this.armLag = new Float64Array(4); this.armLagV = new Float64Array(4); this.lvx = this.lvy = this.lvz = 0; this.lag = new Float64Array(6); this.breathT = hash2(s, 3) * 4;
    this.rec = { id: this.id, ref: this, type: 'char', x: this.pos.x, y: this.pos.y, z: this.pos.z, r: 0.27, h: 1.75 * this.scale, vx: 0, vz: 0 }; this.gone = false; this.loose = []; this.worn = { skis: false, poles: false, board: false, back: false }; this.clipTalk = 0; this.nIt = 0;
  }

  // ---- public --------------------------------------------------------------------------------------------------------------
  setLook(l) { this.look = l; this.scale = l.height || 1; this.slot.setLook?.(l); this.walk.restyle(l); this.rec.h = 1.75 * this.scale; }
  get clip() { for (let i = this.layers.length - 1; i >= 0; i--) if (!this.layers[i].out) return this.layers[i].clip.name; return null; }
  get down() { return !!this.rag || !!this.up; }
  /** Start a clip. Returns its length in seconds (0 when unknown). */
  play(name, o = {}) {
    if (name === 'swing_club' && this.gear.poles && !this.itemR) { const k = this.ski, left = k.poleL === 1 && k.poleR !== 1; name = 'pole_swing'; if (left) o = { ...o, mirror: true }; k.poleL = k.poleR = 0; } // the pole is the weapon on skis
    else if (name === 'shoot_pistol' && this.aim.on && this.aimW > 0.4) { this.recoil = 1; o.onEvent?.('shoot', name, this); this.onEvent?.('shoot', name, this); return 0.3; }
    const c = CLIPS[name]; if (!c) { if (!this.sys.missing.has(name)) { this.sys.missing.add(name); console.warn('no clip', name); } return 0; }
    const l = new Layer(c, o); for (const k of this.layers) if (k.upper === l.upper && !k.out) { if (k.clip === c && l.loop && k.loop) return c.dur; k.under = true; if (!k.done) { k.done = true; k.o.onEnd?.(false); } } this.layers.push(l); if (this.layers.length > 5) this.layers.splice(0, this.layers.length - 5); return c.dur / l.speed;
  }
  stop(fade = 0.2) { for (const l of this.layers) if (!l.out) { l.out = 1; l.fade = Math.max(0.001, fade); } }
  lookAt(p) { if (p) { this.look3 = this._look; this._look.copy(p); } else this.look3 = null; }
  /** Show an item in a hand, or null to empty it. */
  hold(item, hand = 'R') { if (hand === 'L') this.itemL = item || null; else this.itemR = item || null; this.item = this.itemR || this.itemL; }
  bone(name, out) { return out.fromArray(this.slot.world, BI[name] * 16); }
  /** Position of a bone without building a matrix. */
  bonePos(name, out) { const o = BI[name] * 16 + 12, w = this.slot.world; return out.set(w[o], w[o + 1], w[o + 2]); }
  /** Small physical jolt on the upper body, world direction. */
  impulse(x, y, z) { const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); this.lag[3] += x * sy + z * cy; this.lag[4] += x * cy - z * sy; this.lag[5] += y; }
  /** Fall over: { vx, vy, vz (the whole body, m/s), at: 'head'|'chest'|'legs', force (extra push at that point), spin, minTime, add: push a body that is already down } */
  ragdoll(o = {}) {
    if (this.rag) { this.rag.hit(o); return; } const w = this.worn, g = this.gear; w.skis = g.skis; w.poles = g.poles; w.board = g.board; w.back = g.back && !g.skis && !g.board; this.layers.length = 0; if (!this.posed || this.lod > 3) this._pose(1 / 60, 1); this.up = null; this.rag = new Ragdoll(this, o);
  }
  revive() { this.dead = false; if (this.rag) this.rag.minTime = Math.min(this.rag.minTime, this.rag.t + 0.5); }
  /** Stop lying about at once. */
  reset() { this.rag = this.up = null; this.modeW = 1; this.idle = 9; this.walk.first = true; this.posed = false; if (this.skier) this.skier.reset(this); }
  remove() { if (this.gone) return; this.gone = true; this.sys.people.remove(this.slot); G.physics?.dropActor(this.rec); const i = this.sys.list.indexOf(this); if (i >= 0) this.sys.list.splice(i, 1); for (const b of this.loose) G.physics?.removeBody?.(b.body); this.loose.length = 0; }

  // ---- per frame -------------------------------------------------------------------------------------------------------------
  update(dt, lod) {
    const s = this.slot; s.visible = this.visible && lod < 4; this.lod = lod; const p = this.pos;
    if (this.rag) { this.rag.update(dt, lod); this._record(true); if (this.rag && lod < 4) this._items(dt); s.x = p.x; s.y = p.y; s.z = p.z; return; }
    if (this.mode !== this.modeWas) this._modeChange();
    this._record(!!this.up); this._layerTime(dt); this.acc += dt; this.idle += dt; this.frame++;
    if (lod >= 4 || !this.visible) { if (this.up && (this.up.t += dt) > this.up.clip.dur) { this.up = null; this.posed = false; } if (this.acc > 0.5) { this.acc = 0; if (this.mode === 'foot') this.walk.first = true; } s.x = p.x; s.y = p.y; s.z = p.z; return; }
    const every = lod < 2 || (this.up && lod < 3) ? 1 : lod === 2 ? 2 : 5; if (this.posed && this.frame % every) { this._shift(); return; }
    const d = Math.min(this.acc, 0.1); this.acc = 0; this._pose(d, lod);
  }
  /** Between two poses a distant body is only carried along. */
  _shift() { const p = this.pos, dx = p.x - this.wx, dy = p.y - this.wy, dz = p.z - this.wz; if (dx * dx + dy * dy + dz * dz < 1e-8) return; const w = this.slot.world; for (let i = 12; i < NB * 16; i += 16) { w[i] += dx; w[i + 1] += dy; w[i + 2] += dz; } for (const it of this.slot.items) if (!it.free) { it.m[12] += dx; it.m[13] += dy; it.m[14] += dz; } this.wx = p.x; this.wy = p.y; this.wz = p.z; const s = this.slot; s.x = p.x; s.y = p.y; s.z = p.z; s.dirty = true; }
  _record(lying) { if (this.owner) return; const r = this.rec, p = this.pos; r.x = p.x; r.y = p.y; r.z = p.z; r.vx = this.vel.x; r.vz = this.vel.z; r.h = lying ? 0.5 : (this.foot.crouch > 0.5 || this.mode === 'sit' ? 1.25 : 1.75) * this.scale; r.r = lying ? 0.4 : 0.27; r.down = lying; G.physics?.setActor(r); }
  /** Cross-fade from the last pose, wherever the root goes now. */
  _fadeFrom() { if (!this.lastP || this.idle > 0.5) return; if (!this.prev) this.prev = new Pose(); this.prev.copy(this.lastP); this.modeW = 0; this.cut = true; }
  /** The old pose as seen from the new root, so that nothing pops when a seat, a door or a script takes over. False when the body is somewhere else altogether. */
  _reroot(a, rx, ry, rz, H) {
    const o = this.root, f = a.f; qcmul(Q, 4, RQ, 0, o, 0); irot(RQ, 0, (o[4] - rx) / H, (o[5] - ry) / H, (o[6] - rz) / H); const dx = V[0], dy = V[1], dz = V[2]; rot(Q, 4, a.h[0], a.h[1], a.h[2]); const hx = V[0] + dx, hy = V[1] + dy, hz = V[2] + dz; if (Math.hypot(hx - P.h[0], hy - P.h[1], hz - P.h[2]) > 1.15) return false; a.h[0] = hx; a.h[1] = hy; a.h[2] = hz;
    qmul(Q, 8, Q, 4, a.q, 0); for (let i = 0; i < 4; i++) a.q[i] = Q[8 + i]; for (let s = 0; s < 2; s++) { const k = s * FN; rot(Q, 4, f[k], f[k + 1], f[k + 2]); f[k] = V[0] + dx; f[k + 1] = V[1] + dy; f[k + 2] = V[2] + dz; qmul(Q, 8, Q, 4, f, k + 3); for (let i = 0; i < 4; i++) f[k + 3 + i] = Q[8 + i]; } return true;
  }
  _modeChange() {
    this._fadeFrom(); this.modeWas = this.mode; if (this.mode === 'foot') this.walk.first = true; if (this.skier) this.skier.reset(this);
  }
  _layerTime(dt) {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const l = this.layers[i], c = l.clip; if (l.out) { l.w -= dt / l.fade; if (l.w <= 0) { this.layers.splice(i, 1); if (!l.done) { l.done = true; l.o.onEnd?.(true); } continue; } } else l.w = Math.min(1, l.w + dt / Math.max(1e-3, l.fade));
      if (l.w >= 1 && !l.out) for (let k = i - 1; k >= 0; k--) if (this.layers[k].upper === l.upper || !l.upper) { this.layers.splice(k, 1); i--; }
      const t0 = l.t; if (c.beat) { const b = BEAT() / c.beat; l.t = (b - Math.floor(b)) * c.dur; } else l.t += dt * l.speed;
      if (c.ev.length) { for (const e of c.ev) if ((e[0] >= t0 && e[0] < l.t) || (l.loop && l.t >= c.dur && e[0] < l.t - c.dur)) { l.o.onEvent?.(e[1], c.name, this); this.onEvent?.(e[1], c.name, this); } }
      if (l.t >= c.dur) { if (l.loop) l.t %= c.dur; else { l.t = c.dur; if (!l.out && !l.done) { if (l.hold) { l.done = true; l.o.onEnd?.(true); } else { l.out = 1; l.fade = Math.max(0.12, l.o.fadeOut ?? 0.22); l.done = true; l.o.onEnd?.(true); } } } }
    }
  }

  /** Seated people take over the tilt of what carries them: c.sit.q (turn of the seat in the world, +z forward), or the frame of the vehicle they are in. */
  _carried() {
    const S = this.sit, v = S.q ? null : this.owner?.vehicle, R = v?.R; if (S.q) { const q = S.q; if (q.x === undefined) for (let i = 0; i < 4; i++) Q[i] = q[i]; else { Q[0] = q.x; Q[1] = q.y; Q[2] = q.z; Q[3] = q.w; } }
    else if (R && R.length >= 9) { // rows of R are the world axes, columns left, up, forward
      const t = R[0] + R[4] + R[8]; if (t > 0) { const k = Math.sqrt(t + 1) * 2; Q[3] = k / 4; Q[0] = (R[7] - R[5]) / k; Q[1] = (R[2] - R[6]) / k; Q[2] = (R[3] - R[1]) / k; } else if (R[0] > R[4] && R[0] > R[8]) { const k = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; Q[3] = (R[7] - R[5]) / k; Q[0] = k / 4; Q[1] = (R[1] + R[3]) / k; Q[2] = (R[2] + R[6]) / k; } else if (R[4] > R[8]) { const k = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; Q[3] = (R[2] - R[6]) / k; Q[0] = (R[1] + R[3]) / k; Q[1] = k / 4; Q[2] = (R[5] + R[7]) / k; } else { const k = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; Q[3] = (R[3] - R[1]) / k; Q[0] = (R[2] + R[6]) / k; Q[1] = (R[5] + R[7]) / k; Q[2] = k / 4; }
      if (v.type === 'sled' && v.tilt) { qaxis(Q, 4, 0, 0, 1, v.tilt); qmul(Q, 8, Q, 0, Q, 4); for (let i = 0; i < 4; i++) Q[i] = Q[8 + i]; } const off = wrapAngle(this.yaw - Math.atan2(R[2], R[8])); if (Math.abs(off) > 1e-3) { qaxis(Q, 4, 0, 1, 0, off); qmul(Q, 8, Q, 0, Q, 4); for (let i = 0; i < 4; i++) Q[i] = Q[8 + i]; }
    } else return;
    for (let i = 0; i < 4; i++) RQ[i] = Q[i];
  }
  /** The cabin somebody stands in: matrix of its floor, or null on the platform. */
  _deck() {
    const r = G.lifts?.rides?.get(this.owner); if (!r) return null; if (r.cab) return r.st === 'in' && r.t < r.kd * r.dur ? null : r.cab.fm; const m = r.car?.m, p = this.pos;
    return m && r.st !== 'walk' && r.st !== 'wait' && G.world && Math.abs(p.y - G.world.groundAt(p.x, p.z, p.y, 0.5, GO).y) > 0.04 ? m : null;
  }
  _pose(dt, lod) {
    const p = this.pos, H = this.scale, near = lod === 0, world = G.world; let tilt = 0, boots = false; P.sw = null; RQ[0] = 0; RQ[1] = Math.sin(this.yaw / 2); RQ[2] = 0; RQ[3] = Math.cos(this.yaw / 2); let rx = p.x, ry = p.y, rz = p.z; const md = this.up ? 'up' : this.mode; let vyaw = this.yaw;
    if (this.idle > 0.3) { const v = this.vel; this.lpx = p.x; this.lpy = p.y; this.lpz = p.z; this.lvx = v.x; this.lvy = v.y; this.lvz = v.z; this.lag.fill(0); this.armLag.fill(0); this.armLagV.fill(0); this.walk.first = true; if (this.skier) this.skier.first = true; } // was out of sight: no springs from an old place, straight into the stride
    // somebody put the body elsewhere since the last frame: go on from the old pose, drop clips that belonged to the old place
    { const v = this.vel, far = Math.hypot(p.x - this.wx, p.y - this.wy, p.z - this.wz) > 0.16 + 1.6 * Math.max(Math.hypot(v.x, v.y, v.z), Math.hypot(this.lvx, this.lvy, this.lvz)) * this.idle, turned = Math.abs(wrapAngle(this.yaw - this.wyaw)) > Math.max(1.05, 0.35 + 16 * dt); if (!this.up && (far || turned || !this.posed)) { if (this.modeW < 1) this.cut = true; else this._fadeFrom(); this.lpx = p.x; this.lpy = p.y; this.lpz = p.z; if (far || turned) { this.walk.first = true; const y = wrapAngle(this.lkY - wrapAngle(this.yaw - this.wyaw)); this.lkY = clamp(y, -1.5, 1.5); this.lkVY = 0; if (Math.abs(y) > 1.5) this.lkW = 0; /* the head goes on looking where it looked */ if (this.idle < 0.5) for (let i = this.layers.length - 1; i >= 0; i--) { const l = this.layers[i]; if (!l.upper && !l.loop && l.t > 0.12) { this.layers.splice(i, 1); if (!l.done) { l.done = true; l.o.onEnd?.(true); } } } } } }
    this._lags(dt, near);
    // 1. what the body does by itself
    if (md === 'up') { const u = this.up; world.groundAt(u.x, u.z, u.y + 0.3, 0.5, this.walk.gn); tilt = u.update(this, P, dt); rx = u.x; ry = u.y; rz = u.z; this.walk.w = 0; RQ[1] = Math.sin(this.yaw / 2); RQ[3] = Math.cos(this.yaw / 2); }
    else if (md === 'ski' || md === 'board') { const k = this.skier || (this.skier = new SkiPose(this)); k.update(this, P, dt, lod); boots = true; if (k.rooted) { RQ.set(k.rq); rx = k.rx; ry = k.ry; rz = k.rz; } }
    else if (md === 'sit' || md === 'ride') { const k = this.seat || (this.seat = new Seat(this)); k.update(this, P, dt, lod); boots = true; this._carried(); }
    else { const k = this.walk; k.step(this, dt, world, lod, this.floor || (this.owner?.mode === 'lift' ? this._deck() : null)); k.pose(this, P, dt, lod); rx += k.dx; rz += k.dz; vyaw = k.yaw; RQ[1] = Math.sin(vyaw / 2); RQ[3] = Math.cos(vyaw / 2); } this.vyaw = vyaw; // the body turns with some weight
    // 2. things in the hands, aiming
    { let busy = this.aim.on || !this.gear.back || this.tier === 'hero' || this.mode !== 'foot' || this.itemL || this.itemR || this.gear.board || this.foot.speed > 3.2 || this.up || !this.foot.grounded || this.foot.drunk > 0.5; for (const l of this.layers) if (!l.out && !(l.clip.stand || l.upper) || l.clip.busy) busy = true; this.shoulder = !busy; const k = dt / 0.45; this.shW = dt > 0.09 && !this.posed ? (busy ? 0 : 1) : clamp(this.shW + (busy ? -k : k), 0, 1); }
    if (!this.up) carry(this, P, dt, RQ); this.gun[6] = 0; if (this.aim.on || this.aimW > 0.01) aimPose(this, P, dt, RQ);
    // 3. clips on top
    this.cabin = false; let mouth = 0, smile = this.mood, brow = 0, lid = 0, headFree = 1 - this.aimW, talk = 0; const armsBusy = this.shW > 0.01 && this.layers.length > 0; if (armsBusy) for (let i = 0; i < ARM_B.length; i++) for (let k = 0; k < 4; k++) KEEP[i * 4 + k] = P.q[ARM_B[i] * 4 + k];
    for (const l of this.layers) {
      const c = l.clip, w = smooth(0, 1, l.w); if (w <= 0) continue; const tl = c.sample(l.t, C, FACE_T); if (l.mirror) mirror(C); const m = c.mask ? MASK[c.mask] : null, legsW = l.upper || boots ? 0 : w * (1 - 0.92 * (this.mode === 'foot' ? this.walk.w : 0));
      if (legsW > 0) {
        if (near && world && !c.stand) this._groundFeet(C, c, 1 - tl); blend(P, C, w, m || MASK.full, false); const v = 1 - legsW, a = P.f, b = C.f; let ox = 0, oy = 0, oz = 0; if (c.stand) { ox = (a[0] + a[FN] - b[0] - b[FN]) / 2; oy = (a[1] + a[FN + 1] - b[1] - b[FN + 1]) / 2; oz = (a[2] + a[FN + 2] - b[2] - b[FN + 2]) / 2; } // the feet stay where they are, the hips move over them
        P.h[0] = P.h[0] * v + (C.h[0] + ox) * legsW; P.h[1] = P.h[1] * v + (C.h[1] + oy) * legsW; P.h[2] = P.h[2] * v + (C.h[2] + oz) * legsW; if (!c.stand) blendFeet(P, C, legsW); tilt = tilt * (1 - w) + tl * w;
      } else blend(P, C, w, m || MASK.upper, false);
      mouth = Math.max(mouth, FACE_T[0] * w); smile = smile * (1 - w) + FACE_T[1] * w; brow = brow * (1 - w) + FACE_T[2] * w; lid = Math.max(lid, FACE_T[3] * w); headFree *= 1 - (c.look === true ? 0 : 0.75) * w; if (c.talk) talk = Math.max(talk, c.talk * w); if (c.cabin !== undefined && l.t >= c.cabin) this.cabin = true;
    }
    this.clipTalk = talk; if (armsBusy) for (let i = 0; i < ARM_B.length; i++) qlerp(P.q, ARM_B[i] * 4, P.q, ARM_B[i] * 4, KEEP, i * 4, this.shW); // both hands are full
    if (this.modeW < 1 && !this.up) { if (this.cut) { this.cut = false; if (!this._reroot(this.prev, rx, ry, rz, H)) this.modeW = 1; } if (this.modeW < 1) { this.modeW = Math.min(1, this.modeW + dt / 0.35); const w = smooth(0, 1, this.modeW); C.copy(P); P.copy(this.prev); blend(P, C, w); } }
    if (this.up) { const F = this.up.face; smile = F[1]; brow = F[2]; lid = F[3]; mouth = Math.max(mouth, F[0]); }
    // 4. springs, look-at, legs
    this._additive(P); (this.lastP || (this.lastP = new Pose())).copy(P); fkUpper(P); RP[0] = rx; RP[1] = ry; RP[2] = rz; this._headTo(P, dt, headFree * (this.down ? 0 : 1), near); legs(P);
    if (tilt > 0.01 && !boots) { const n = this.walk.gn, l = Math.hypot(n.nx, n.nz); if (l > 1e-3) { qaxis(Q, 0, n.nz / l, 0, -n.nx / l, Math.asin(Math.min(1, l)) * tilt); qmul(RQ, 4, Q, 0, RQ, 0); RQ[0] = RQ[4]; RQ[1] = RQ[5]; RQ[2] = RQ[6]; RQ[3] = RQ[7]; } }
    if (this.up) this.up.finish(this, P, RQ, rx, ry, rz);
    const s = this.slot; emit(s.world, RQ, rx, ry, rz, H); this.wx = p.x; this.wy = p.y; this.wz = p.z; this.wyaw = this.yaw; this.posed = true; this.idle = 0; { const r = this.root; for (let i = 0; i < 4; i++) r[i] = RQ[i]; r[4] = rx; r[5] = ry; r[6] = rz; } s.x = p.x; s.y = p.y; s.z = p.z; s.dirty = true;
    this._face(dt, mouth, smile, brow, lid); if (s.snow > 0) this._shake(dt); this._items(dt); if (near && this.sys.breath) this._breath(dt);
  }
  /** Clip feet are authored on a flat floor: put them on the real ground. */
  _groundFeet(q, clip, k) { if (clip.float || k < 0.02) return; const sy = Math.sin(this.vyaw), cy = Math.cos(this.vyaw), H = this.scale, n = this.walk.gn; let low = 0; for (let s = 0; s < 2; s++) { const o = s * FN, x = q.f[o], z = q.f[o + 2], wx = (x * cy + z * sy) * H, wz = (-x * sy + z * cy) * H, y = k * clamp(-(n.nx * wx + n.nz * wz) / Math.max(0.35, n.ny) / H, -0.35, 0.35); q.f[o + 1] += y; low = Math.min(low, y); } q.h[1] += low * 0.8; }

  /** Loose parts of the body lag behind when it is thrown about. */
  _lags(dt, near) {
    if (dt <= 0) return; const p = this.pos, k = 1 - Math.exp(-dt / 0.07), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const still = this.idle > 0.3, T = Math.max(dt, this.idle), vx = still ? this.vel.x : (p.x - (this.lpx ?? p.x)) / T, vy = still ? this.vel.y : (p.y - (this.lpy ?? p.y)) / T, vz = still ? this.vel.z : (p.z - (this.lpz ?? p.z)) / T; this.lpx = p.x; this.lpy = p.y; this.lpz = p.z; const ox = this.lvx, oy = this.lvy, oz = this.lvz; this.lvx += (vx - ox) * k; this.lvy += (vy - oy) * k; this.lvz += (vz - oz) * k; if (!near) { this.lag.fill(0); this.armLag.fill(0); return; }
    const ax = clamp((this.lvx - ox) / dt, -25, 25), ay = clamp((this.lvy - oy) / dt, -30, 30), az = clamp((this.lvz - oz) / dt, -25, 25), af = ax * sy + az * cy, al = ax * cy - az * sy, L = this.lag, h = Math.min(dt, 0.033);
    // trunk pitch, roll and bounce: position 0..2, velocity 3..5
    const tgt0 = -af * 0.006, tgt1 = -al * 0.007, tgt2 = -ay * 0.0016; for (let n = 0; n < 2; n++) { const e = h / 2; L[3] += ((tgt0 - L[0]) * 190 - L[3] * 17) * e; L[4] += ((tgt1 - L[1]) * 190 - L[4] * 17) * e; L[5] += ((tgt2 - L[2]) * 260 - L[5] * 19) * e; L[0] = clamp(L[0] + L[3] * e, -0.4, 0.4); L[1] = clamp(L[1] + L[4] * e, -0.4, 0.4); L[2] = clamp(L[2] + L[5] * e, -0.12, 0.12); }
    const A = this.armLag, B = this.armLagV; for (let s = 0; s < 2; s++) { const i = s * 2; B[i] += ((-af * 0.02 - A[i]) * 70 - B[i] * 9.5) * h; B[i + 1] += ((-al * 0.018 - ay * 0.008 * SGN[s] - A[i + 1]) * 70 - B[i + 1] * 9.5) * h; A[i] = clamp(A[i] + B[i] * h, -0.6, 0.6); A[i + 1] = clamp(A[i + 1] + B[i + 1] * h, -0.5, 0.5); }
  }
  _additive(p) { const L = this.lag; if (Math.abs(L[0]) + Math.abs(L[1]) + Math.abs(L[2]) < 0.002) return; const q = p.q; qeuler(Q, 0, L[0] * 0.5, 0, L[1] * 0.5); qmul(q, J.spine * 4, q, J.spine * 4, Q, 0); qmul(q, J.chest * 4, q, J.chest * 4, Q, 0); qeuler(Q, 0, L[0] * 0.55 + L[2] * 1.2, 0, L[1] * 0.6); qmul(q, J.neck * 4, q, J.neck * 4, Q, 0); p.h[1] += clamp(L[2], -0.05, 0.03) * 0.6; }

  /** Turn head and eyes towards the look target or a passing glance. */
  _headTo(p, dt, free, near) {
    const f = this.slot.face; let ty = 0, tp = 0, tw = 0;
    if (this.look3) { const h = J.head * 3; irot(RQ, 0, (this.look3.x - RP[0]) / this.scale, (this.look3.y - RP[1]) / this.scale, (this.look3.z - RP[2]) / this.scale); const x = V[0] - WP[h], dy = V[1] - WP[h + 1] - 0.08, z = V[2] - WP[h + 2]; ty = Math.atan2(x, z); tp = -Math.atan2(dy, Math.hypot(x, z)); tw = Math.abs(ty) > 2.5 ? 0 : 1; ty = clamp(ty, -1.45, 1.45); tp = clamp(tp, -0.8, 0.8); }
    else if (near && this.mode === 'foot' && !this.down) { this.glT -= dt; if (this.glT < 0) { const r = hash2(this.seed, (G.time * 5) | 0, 5), r2 = hash2(this.seed, (G.time * 5) | 0, 6); this.glT = 1.2 + r * 4; const idle = 1 - this.walk.w * 0.6; this.glY = r2 < 0.35 ? 0 : (r2 - 0.67) * 3 * idle; this.glP = (r - 0.45) * 0.35; } ty = this.glY; tp = this.glP; tw = 0.75; }
    tw *= free; this.lkW = damp(this.lkW, tw, 7, dt); const k = 95, c = 17, h = Math.min(dt, 0.033); this.lkVY += ((ty - this.lkY) * k - this.lkVY * c) * h; this.lkVP += ((tp - this.lkP) * k - this.lkVP * c) * h; this.lkY = clamp(this.lkY + this.lkVY * h, -1.5, 1.5); this.lkP = clamp(this.lkP + this.lkVP * h, -0.9, 0.9);
    if (this.lkW > 0.01) { const n = J.neck * 4, q = p.q; for (let i = 0; i < 8; i++) Q[i] = q[n + i]; headBody(p, this.lkP * 0.9, this.lkY * 0.86, 0); for (let b = 0; b < 2; b++) { const o = n + b * 4; let d = 0; for (let i = 0; i < 4; i++) d += q[o + i] * Q[b * 4 + i]; const w = this.lkW, v = d < 0 ? -(1 - w) : 1 - w; for (let i = 0; i < 4; i++) q[o + i] = q[o + i] * w + Q[b * 4 + i] * v; qnorm(q, o); } fkHead(p); }
    f.lookX = clamp((ty - this.lkY) * 1.6 + this.lkY * 0.15, -1, 1) * tw; f.lookY = clamp(-(tp - this.lkP) * 1.6, -1, 1) * tw;
  }
  _face(dt, mouth, smile, brow, lid) {
    const f = this.slot.face; this.blT -= dt; if (this.blT < 0) { this.bl = 1; this.blT = 1.6 + hash2(this.seed, (G.time * 9) | 0, 12) * 4.5; } this.bl = Math.max(0, this.bl - dt / 0.17); const b = this.bl > 0 ? Math.sin(this.bl * Math.PI) : 0, drunk = sat(this.foot.drunk), tk = Math.max(this.talk, this.clipTalk); if (tk > 0) { this.tlT += dt; const t = this.tlT, a = Math.abs(Math.sin(t * 13.1 + Math.sin(t * 3.7) * 2)) * (0.45 + 0.55 * sat(noise2(t * 2.3, this.seed, 4) * 2 + 0.6)); mouth = Math.max(mouth, a * a * (1.7 - 0.7 * a) * tk * 0.68); }
    f.blink = this.dead ? 1 : Math.max(b, lid, drunk * 0.38); f.mouth = damp(f.mouth, mouth, 28, dt); f.smile = damp(f.smile, smile, 8, dt); f.brow = damp(f.brow, brow, 10, dt);
  }
  /** Snow from a fall drops off: most of it with the first steps, the rest melts slowly. */
  _shake(dt) { const s = this.slot; s.snow = Math.max(0, s.snow - dt * (this.up ? 0.1 : 0.012 + 0.03 * this.walk.w + (this.mode === 'foot' ? 0 : 0.02))); }
  _breath(dt) { this.breathT -= dt * (1 + this.foot.tired * 1.6 + this.walk.w * 0.8); if (this.breathT < 0) { this.breathT = 3.6; const o = J.head * 16, w = this.slot.world; G.fx?.burst('breath', w[o + 12] + w[o + 8] * 0.13, w[o + 13] + 0.06, w[o + 14] + w[o + 10] * 0.13, { dx: w[o + 8], dz: w[o + 10], vx: this.vel.x, vz: this.vel.z }); } }

  /** World matrices of everything worn on the feet, carried or held. */
  _items(dt) {
    const L = this.slot.items, down = !!(this.rag || this.up), g = down ? this.worn : this.gear, col = this.look.gear || EMPTY, lost = this.loose.length > 0 && (down || !(g.skis || g.board)); this.nIt = 0;
    if (g.skis && !lost) for (let i = 0; i < 2; i++) this._onFoot(this._add(i ? 'ski_R' : 'ski_L'), i, col); if (g.board && !lost) this._onBoard(this._add('snowboard'), col);
    if (g.poles && !lost) for (let i = 0; i < 2; i++) if (!(i ? this.itemR : this.itemL)) this._pole(this._add(i ? 'pole_R' : 'pole_L'), i, col);
    if (g.back && !lost && !this.cabin) this._stowed(col); if (this.itemL) this._inHand(this._add(this.itemL), 0, EMPTY); if (this.itemR) this._inHand(this._add(this.itemR), 1, EMPTY); if (this.look.back && this.sys.grips[this.look.back]) this._onChest(this._add(this.look.back), this.sys.offsets[this.look.back] || PACK, col);
    if (this.loose.length) this._loose(col, dt, down); L.length = this.nIt;
  }
  _add(name) { const L = this.slot.items, n = this.nIt++; let it = L[n]; if (!it) L.push(it = { name, m: new Float32Array(16), c1: null, c2: null, free: false }); else if (it.free) it.m = new Float32Array(16); it.name = name; it.free = false; return it; }
  /** Skis that came off lie in the snow until the owner stands on skis again. */
  _loose(col, dt, down) {
    const back = !down && (this.gear.skis || this.gear.board); for (let i = this.loose.length - 1; i >= 0; i--) { const b = this.loose[i], pole = b.name[0] === 'p'; b.t += dt; if (b.body.life <= 0 || b.t > 40 || back) { G.physics?.removeBody?.(b.body); this.loose.splice(i, 1); continue; } const it = this._add(b.name); it.m = b.m; it.free = true; it.c1 = pole ? col.p1 ?? col.c1 : col.c1; it.c2 = pole ? col.p2 ?? col.c2 : col.c2; }
  }
  /** Frame of the fist, turned to the aim if there is one, then the item's own offset in it. */
  _inHand(it, side, col) { it.c1 = col.c1; it.c2 = col.c2; mat4(it.m, 0, this.slot.world, J.hand[side] * 16, PALM[side], 0); if (side && this.gun[6] > 0.01 && !this.rag && it.name === this.aimItem) this._aimed(it); const off = this.sys.offsets[it.name]; if (off) { for (let i = 0; i < 16; i++) M4[i] = it.m[i]; mat4(it.m, 0, M4, 0, off, 0); } }
  /** While aiming the barrel points exactly along the aim, whatever the wrist manages. */
  _aimed(it) {
    const g = this.gun, m = it.m, H = this.scale; let w = g[6]; for (const l of this.layers) w *= 1 - smooth(0, 1, l.w); if (w < 0.01) return; rot(RQ, 0, g[0], g[1], g[2]); let zx = m[8] * (1 - w) + V[0] * w * H, zy = m[9] * (1 - w) + V[1] * w * H, zz = m[10] * (1 - w) + V[2] * w * H; rot(RQ, 0, g[3], g[4], g[5]); let yx = m[4] * (1 - w) + V[0] * w * H, yy = m[5] * (1 - w) + V[1] * w * H, yz = m[6] * (1 - w) + V[2] * w * H, l = 1 / (Math.hypot(zx, zy, zz) || 1); zx *= l; zy *= l; zz *= l; const d = yx * zx + yy * zy + yz * zz; yx -= d * zx; yy -= d * zy; yz -= d * zz; l = 1 / (Math.hypot(yx, yy, yz) || 1); yx *= l; yy *= l; yz *= l;
    m[0] = (yy * zz - yz * zy) * H; m[1] = (yz * zx - yx * zz) * H; m[2] = (yx * zy - yy * zx) * H; m[4] = yx * H; m[5] = yy * H; m[6] = yz * H; m[8] = zx * H; m[9] = zy * H; m[10] = zz * H; const p = this.gunP; if (p[3]) { rot(RQ, 0, p[0] * H, p[1] * H, p[2] * H); m[12] += (RP[0] + V[0] - m[12]) * w; m[13] += (RP[1] + V[1] - m[13]) * w; m[14] += (RP[2] + V[2] - m[14]) * w; }
  }
  /** A ski pole pivots a little in the fist, so its tip goes exactly where the stance wants it. */
  _pole(it, side, col) {
    this._inHand(it, side, EMPTY); it.c1 = col.p1 ?? col.c1; it.c2 = col.p2 ?? col.c2; const k = this.skier; if (!k || (this.mode !== 'ski' && this.mode !== 'board') || this.rag || this.up) return; let w = 1; for (const l of this.layers) w *= 1 - smooth(0, 1, l.w); if (w < 0.02) return; const m = it.m, d = k.pd, i = side * 3, H = this.scale; rot(k.rq, 0, -d[i], -d[i + 1], -d[i + 2]);
    let yx = m[4] / H * (1 - w) + V[0] * w, yy = m[5] / H * (1 - w) + V[1] * w, yz = m[6] / H * (1 - w) + V[2] * w, l = 1 / Math.sqrt(yx * yx + yy * yy + yz * yz || 1); yx *= l; yy *= l; yz *= l; let zx = m[8], zy = m[9], zz = m[10]; const a = zx * yx + zy * yy + zz * yz; zx -= a * yx; zy -= a * yy; zz -= a * yz; l = 1 / Math.sqrt(zx * zx + zy * zy + zz * zz || 1); zx *= l; zy *= l; zz *= l; const xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx;
    m[0] = xx * H; m[1] = xy * H; m[2] = xz * H; m[4] = yx * H; m[5] = yy * H; m[6] = yz * H; m[8] = zx * H; m[9] = zy * H; m[10] = zz * H;
  }
  /** The board hangs on the front binding, so the back foot is free to push. */
  _onBoard(it, col) { it.c1 = col.c1; it.c2 = col.c2; mat4(it.m, 0, this.slot.world, J.foot[0] * 16, STRAP, 0); }
  _onFoot(it, side, col) { it.c1 = col.c1; it.c2 = col.c2; mat4(it.m, 0, this.slot.world, J.foot[side] * 16, SOLE, 0); }
  /** An item fixed to the chest. off = matrix in chest space. */
  _onChest(it, off, col) { it.c1 = col.c1; it.c2 = col.c2; mat4(it.m, 0, this.slot.world, J.chest * 16, off, 0); }
  /** Skis that are not worn: crossed on the back, or on the shoulder of people who stroll about with free hands. */
  _stowed(col) {
    const b = this.owner ? this.owner.board : this.look.board || this.worn.board, sh = this.shW, w = this.slot.world; if (b) { this._onChest(this._add('snowboard'), ONBACK[2], col); return; }
    for (let i = 0; i < 2; i++) { const it = this._add(i ? 'ski_R' : 'ski_L'); this._onChest(it, ONBACK[i], col); if (sh > 0) mixMat(it.m, w, J.chest * 16, SHOULDER[i], sh); }
    for (let i = 0; i < 2; i++) { const it = this._add(i ? 'pole_R' : 'pole_L'); this._onChest(it, ONBACK[3 + i], col); it.c1 = col.p1 ?? col.c1; it.c2 = col.p2 ?? col.c2; if (sh > 0) mixMat(it.m, w, J.hand[0] * 16, INFIST[i], sh); }
  }
  /** The get-up clip is over: fade into whatever the person does next. */
  _upright() { this.up = null; if (!this.prev) this.prev = new Pose(); this.prev.copy(this.lastP); this.modeW = 0; this.cut = true; this.modeWas = this.mode; this.walk.first = true; if (this.skier) this.skier.reset(this); }
}
const EMPTY = {}, SOLE = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -0.085, 0.065, 1]);
const STRAP = (() => { const a = 73 * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), z = 0.265; return Float64Array.from([c, 0, -n, 0, 0, 1, 0, 0, n, 0, c, 0, -n * z, -0.085, 0.065 - c * z, 1]); })(); // board seen from the front foot: 17 degrees stance, 26.5 cm from the middle
/** Matrix from a z axis (tip), a y axis (up) and an origin. */
const frameOf = (z, y, o) => { const zz = new THREE.Vector3(...z).normalize(), x = new THREE.Vector3().crossVectors(new THREE.Vector3(...y), zz).normalize(), yy = new THREE.Vector3().crossVectors(zz, x); return Float64Array.from([x.x, x.y, x.z, 0, yy.x, yy.y, yy.z, 0, zz.x, zz.y, zz.z, 0, ...o, 1]); };
const PACK = frameOf([0, 0, 1], [0, 1, 0], [0, -0.02, -0.12]);
/** Chest space: ski L, ski R, board, pole L, pole R on the back. */
const ONBACK = [frameOf([0.4, 0.92, 0.02], [0, 0, -1], [0.0, -0.1, -0.185]), frameOf([0.4, 0.92, 0.02], [0, 0, 1], [0.0, -0.1, -0.165]), frameOf([0.34, 0.94, 0], [0, 0, -1], [0, -0.08, -0.18]), frameOf([0, 0, 1], [-0.44, 0.9, 0], [-0.24, 0.36, -0.215]), frameOf([0, 0, 1], [-0.38, 0.92, 0], [-0.21, 0.38, -0.225])];
/** Chest space: both skis base to base on the right shoulder, tips forward and down a little. */
const SHOULDER = [frameOf([0.05, -0.2, 0.98], [1, 0, 0], [-0.13, 0.325, -0.16]), frameOf([0.05, -0.2, 0.98], [-1, 0, 0], [-0.165, 0.325, -0.16])];
/** Hand space of the left fist: two poles held at the middle of their shafts, tips forward. */
const INFIST = [0, 1].map((i) => { const m = new Float64Array(16), k = i * 0.018 - 0.009, o = Float64Array.from([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, k, -0.52, k * 0.6, 1]); mat4(m, 0, PALM[0], 0, o, 0); return m; });
const ARM_B = [0, 1].flatMap((s) => [J.clav[s], J.arm[s], J.fore[s], J.hand[s], J.fing[s], J.thumb[s]]), KEEP = new Float32Array(ARM_B.length * 4), MX = new Float64Array(16);
/** m = blend of m and parent * off, for the moment something changes its place. */
function mixMat(m, w, o, off, k) {
  mat4(MX, 0, w, o, off, 0); if (k >= 1) { for (let i = 0; i < 16; i++) m[i] = MX[i]; return; } k = k * k * (3 - 2 * k); for (let i = 0; i < 16; i++) m[i] += (MX[i] - m[i]) * k; const s = Math.hypot(w[o], w[o + 1], w[o + 2]); let zx = m[8], zy = m[9], zz = m[10], l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l; let yx = m[4], yy = m[5], yz = m[6]; const d = yx * zx + yy * zy + yz * zz; yx -= d * zx; yy -= d * zy; yz -= d * zz; l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l;
  m[0] = (yy * zz - yz * zy) * s; m[1] = (yz * zx - yx * zz) * s; m[2] = (yx * zy - yy * zx) * s; m[4] = yx * s; m[5] = yy * s; m[6] = yz * s; m[8] = zx * s; m[9] = zy * s; m[10] = zz * s;
}
function fkHead(p) { // redo neck, head and jaw after the look-at
  const q = p.q; for (const i of [J.neck, J.head, J.jaw]) qmul(WQ, i * 4, WQ, (i === J.neck ? J.chest : i === J.head ? J.neck : J.head) * 4, q, i * 4); let k = J.neck * 3; rot(WQ, J.neck * 4, 0, 0.08, 0.02); WP[J.head * 3] = WP[k] + V[0]; WP[J.head * 3 + 1] = WP[k + 1] + V[1]; WP[J.head * 3 + 2] = WP[k + 2] + V[2]; k = J.head * 3; rot(WQ, J.head * 4, 0, 0.035, 0.02); WP[J.jaw * 3] = WP[k] + V[0]; WP[J.jaw * 3 + 1] = WP[k + 1] + V[1]; WP[J.jaw * 3 + 2] = WP[k + 2] + V[2];
}
function blendFeet(a, b, w) { const v = 1 - w, f = a.f, g = b.f; for (let s = 0; s < 2; s++) { const o = s * FN; f[o] = f[o] * v + g[o] * w; f[o + 1] = f[o + 1] * v + g[o + 1] * w; f[o + 2] = f[o + 2] * v + g[o + 2] * w; let d = 0; for (let i = 3; i < 7; i++) d += f[o + i] * g[o + i]; const u = d < 0 ? -w : w; for (let i = 3; i < 7; i++) f[o + i] = f[o + i] * v + g[o + i] * u; qnorm(f, o + 3); f[o + 7] = f[o + 7] * v + g[o + 7] * w; f[o + 8] = f[o + 8] * v + g[o + 8] * w; } }

/** Footprints and step sounds. */
/** Boots skating over snow leave two grooves and throw some of it up. */
function onSkid(c, side, f, speed, dt) {
  if (c.lod > 1 || !c.tracks) return; const now = c.walk.t, s = c.walk.gn.surface; if (now - f.mt > 0.3) { f.mx = f.x; f.mz = f.z; } f.mt = now; if (s > 1) return;
  const dx = f.x - f.mx, dz = f.z - f.mz, d = dx * dx + dz * dz; if (d < 0.02) return; if (d < 4) G.terrain?.trails?.stamp(f.mx, f.mz, f.x, f.z, 0.07, s === 0 ? 0.55 : 0.14, 0.3); f.mx = f.x; f.mz = f.z;
  c.skidT = (c.skidT || 0) - dt; if (c.lod === 0 && speed > 2 && c.skidT < 0) { c.skidT = 0.05; G.fx?.burst('snowpuff', f.x, f.y + 0.04, f.z, { size: Math.min(0.55, 0.14 + speed * 0.05) }); }
}
function onStep(c, side, f, speed) {
  if (c.lod > 1 || !c.tracks) return; const s = c.walk.gn.surface, run = sat((speed - 2) / 4); c.onEvent?.('step', side, c); if (s === 0 || s === 1) { G.terrain?.trails?.foot(f.x + Math.sin(f.yaw) * 0.03, f.z + Math.cos(f.yaw) * 0.03, f.yaw, 0.055, 0.19, s === 0 ? 0.62 : 0.3); if (run > 0.3 && c.lod === 0) G.fx?.burst('snowpuff', f.x, f.y + 0.03, f.z, { size: 0.25 * run }); }
  if (c.lod === 0) G.audio?.play(s === 5 || s === 6 ? 'step_wood' : s === 7 ? 'step_metal' : s === 3 || s === 4 ? 'step_stone' : 'step_snow', { x: f.x, y: f.y, z: f.z, vol: 0.25 + 0.45 * run, rate: 0.92 + hash2(c.seed, (G.time * 20) | 0) * 0.16 });
}

export class Chars {
  constructor(renderer = G.renderer, scene = G.scene) { this.renderer = renderer; this.scene = scene; this.list = []; this.people = null; this.missing = new Set(); this.offsets = {}; this.grips = {}; this._info = {}; this.breath = true; this.ms = 0; this.drawMs = 0; this.debug = false; this.stats = { near: 0, mid: 0, far: 0, off: 0 }; }
  /** Loads the real bodies when they exist, the mannequin otherwise. */
  async load(base = 'assets/', { debug = false } = {}) {
    if (!debug) try { const m = await import('./people.js'), r = new m.PeopleRenderer(this.renderer, this.scene); await r.load(base); this.people = r; const g = await import('./gear.js').catch(() => null); if (g?.ITEMS) for (const k in g.ITEMS) { const o = g.ITEMS[k].offset; if (o) this.offsets[k] = toMat(o); this.grips[k] = g.ITEMS[k].grip; } } catch (e) { console.info('people.js not available, using the mannequin:', e.message); }
    if (!this.people) { const { DebugPeople } = await import('./motion-debug.js'); this.people = new DebugPeople(this.renderer, this.scene); this.debug = true; }
    else { const { DebugGear } = await import('./motion-debug.js'), ids = this.people.partId || {}, g = new DebugGear(this.scene, (k) => ids['item:' + k] !== undefined); if (g.list.length) this.spare = g; } return this; // plain skis and props until gear.js has them
  }
  /** { name, dur, loop, upper, contact, release, travel, events:[[t, name]] } or null. Times in seconds at speed 1. */
  clipInfo(name) { let i = this._info[name]; if (i !== undefined) return i; const c = CLIPS[name], at = (n) => c.ev.find((e) => e[1] === n)?.[0]; return this._info[name] = c ? { name, dur: c.dur, loop: c.loop, upper: c.upper, contact: at('contact'), release: at('release'), travel: c.travel || 0, events: c.ev } : null; }
  get clips() { return Object.keys(CLIPS); }
  create(o = {}) { const c = new Char(this, o); this.list.push(c); return c; }
  /** dt = scaled game time. Poses everybody, then lets the renderer cull and upload. */
  update(dt) {
    const t0 = performance.now(), cam = G.camera, L = this.list, st = this.stats; st.near = st.mid = st.far = st.off = 0; if (cam) { pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pv, cam.coordinateSystem, cam.reversedDepth); } const e = cam ? cam.position : v3;
    if (dt > 0) for (let i = L.length - 1; i >= 0; i--) {
      const c = L[i]; if (!c) continue; const p = c.pos, dx = p.x - e.x, dy = p.y + 1 - e.y, dz = p.z - e.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); let lod; if (c.tier === 'hero') lod = d < 120 ? 0 : 2; else { sphere.center.set(p.x, p.y + 0.9, p.z); sphere.radius = 1.6; const seen = !cam || frustum.intersectsSphere(sphere); lod = d < 30 ? (seen ? 0 : d < 10 ? 1 : 3) : d < 70 ? (seen ? 1 : d < 60 ? 3 : 4) : seen ? (d < 130 ? 2 : 3) : 4; }
      if (lod === 0) st.near++; else if (lod === 1) st.mid++; else if (lod < 4) st.far++; else st.off++; c.update(dt, lod);
    }
    const t1 = performance.now(); this.people.update(cam, dt); if (this.spare) this.spare.update(this.people.slots); this.ms = t1 - t0; this.drawMs = performance.now() - t1;
  }
}
function toMat(o) { if (o.length === 16) return Float64Array.from(o); const m = Float64Array.from(IDENT); if (o.length === 3) { m[12] = o[0]; m[13] = o[1]; m[14] = o[2]; } else if (o.elements) return Float64Array.from(o.elements); return m; }
