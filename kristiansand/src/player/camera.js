// The camera. Orbits freely on foot, swings in behind cars, boats and bicycles, comes in over the shoulder to aim, goes under water with
// you, and keeps out of walls, ceilings and the sea surface. Film shots for the story are at the end.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, sat, lerp, damp, dampAngle, smooth, wrapAngle, noise2 } from '../core/math.js';

const V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** distance, height over the feet, to the side, field of view; back: turns in behind the direction of travel at this rate. */
const KIND = {
  foot: { d: 3.4, h: 1.5, s: 0.42, f: 57 }, swim: { d: 3.7, h: 1.2, s: 0.15, f: 58 }, ride: { d: 4.4, h: 1.5, s: 0.3, f: 58 }, fly: { d: 4.6, h: 1.5, s: 0, f: 60 }, down: { d: 4, h: 0.7, s: 0, f: 57 },
  car: { d: 5.7, h: 1.35, s: 0, f: 58, back: [1.4, 3.8], tilt: 0.15 }, bike: { d: 4.1, h: 1.55, s: 0, f: 59, back: [1.7, 3.6], tilt: 0.17 }, boat: { d: 7.4, h: 2, s: 0, f: 58, back: [0.9, 2.3], tilt: 0.2 }, heli: { d: 13, h: 2.5, s: 0, f: 60, back: [1.2, 2.4], tilt: 0.16 },
};
export class CameraRig {
  constructor(camera) {
    this.cam = camera; this.mode = 'foot'; this.yaw = 0; this.pitch = 0.12; this.target = new THREE.Vector3(); this.look = new THREE.Vector3(0, 0, 1); this.dir = this.look; this.pos = new THREE.Vector3(); this.dist = 4; this.fov = 58; this.roll = 0; this.shake = 0; this.kick = 0; this.kickX = 0; this.t = 0; this.zoom = 1; this.zoomLevel = 1; this.side = 1; this.aimK = 0; this.scopeK = 0; this.idle = 9; this.offYaw = 0; this.offPitch = 0; this.clear = 1; this.shot = null; this.firstPerson = false; this.fpK = 0; this.lead = new THREE.Vector3(); this.smoothY = 0; this.fresh = true; this.viewYaw = 0; this.viewPitch = 0; this.roomK = 0; this.wetK = false;
  }
  /** Jump straight to the new place without a visible move. */
  cut() { this.fresh = true; G.pipeline?.cut?.(); }
  addShake(a) { this.shake = Math.min(1.4, this.shake + a * (this.userShake ?? 1)); }
  recoil(up, side = 0) { this.kick += up; this.kickX += side; }
  /** Turns the free camera to a view by itself. Touching the mouse ends it. */
  swing(yaw, pitch = 0.14, sec = 2.6) { this._sw = { yaw, pitch, t: sec }; }
  /** V key: near, normal, far. While aiming it changes the shoulder. */
  cycle() { if (this.aimK > 0.5) { this.side = -this.side; return; } this.zoomLevel = (this.zoomLevel + 1) % 3; }

  /** s = what to follow, filled by Player.camera: { mode, x, y, z, vx, vy, vz, yaw, lean, speed, air, aim, scoped, size, crouch, under, cover, room, eye }. */
  update(dt, s, input) {
    this.t += dt; if (this.shot) { this._shot(dt); return; } this._sharp(); const K = KIND[s.mode] || KIND.foot, C = this.cam, drunk = G.pipeline?.fx?.drunk || 0, speed = s.speed || 0, big = s.size || 1, crouch = s.crouch || 0;
    const lx = input ? input.lookX : 0, ly = input ? input.lookY : 0, moved = Math.abs(lx) + Math.abs(ly) > 1e-4; this.idle = moved ? 0 : this.idle + dt; const switched = this.mode !== s.mode; this.mode = s.mode; const follow = !this.free && !!K.back; this.zoom = damp(this.zoom, [0.74, 1, 1.45][this.zoomLevel], 6, dt); this.aimK = damp(this.aimK, s.aim ? 1 : 0, 12, dt); this.scopeK = damp(this.scopeK, s.scoped ? 1 : 0, 10, dt); const aim = this.aimK;
    if (this.fresh) { this.yaw = s.yaw; this.offYaw = this.offPitch = 0; this.smoothY = s.y; this.pitch = K.tilt || 0.12; this.roll = 0; } else if (switched) { const y = wrapAngle(this.yaw + this.offYaw); if (follow) this.offYaw = wrapAngle(y - this.yaw); else { this.yaw = y; this.offYaw = 0; this.pitch += this.offPitch; this.offPitch = 0; } }
    if (follow && aim < 0.5) { // swing in behind the direction of travel; the mouse looks around and lets go after a moment
      const flat = Math.hypot(s.vx, s.vz), travel = flat > 2.2 && !s.reverse ? Math.atan2(s.vx, s.vz) : s.yaw, mixed = s.mode === 'boat' ? s.yaw + wrapAngle(travel - s.yaw) * 0.4 : travel; this.yaw = dampAngle(this.yaw, mixed, lerp(K.back[0], K.back[1], smooth(2, 16, speed)), dt); this.offYaw = clamp(this.offYaw - lx, -Math.PI * 1.05, Math.PI * 1.05); this.offPitch = clamp(this.offPitch + ly, -0.9, 1.15); if (this.idle > 1.1 && speed > 2.5) { const k = smooth(1.1, 2.2, this.idle) * 2.6; this.offYaw = damp(this.offYaw, 0, k, dt); this.offPitch = damp(this.offPitch, 0, k, dt); }
      const slope = flat > 2 && s.mode !== 'boat' ? Math.atan2(s.vy, Math.max(3, flat)) : 0; this.pitch = damp(this.pitch, clamp(K.tilt - slope * 0.7, -0.4, 0.8), 3.2, dt);
    } else {
      if (this.offYaw || this.offPitch) { this.yaw = wrapAngle(this.yaw + this.offYaw); this.pitch += this.offPitch; this.offYaw = this.offPitch = 0; } const slow = lerp(1, 0.55, aim) * lerp(1, 0.45, this.scopeK), w = this._sw; if (w) { if (moved || aim > 0.3 || (w.t -= dt) <= 0) this._sw = null; else if (this.fresh) { this.yaw = w.yaw; this.pitch = w.pitch; } else { const k = smooth(0, 0.7, w.age = (w.age || 0) + dt) * 2.4; this.yaw = dampAngle(this.yaw, w.yaw, k, dt); this.pitch = damp(this.pitch, w.pitch, k, dt); } } this.yaw = wrapAngle(this.yaw - lx * slow); this.pitch = clamp(this.pitch + ly * slow, -1.15, 1.25);
      if (input?.analog && this.idle > 1.6 && speed > 1.5 && !s.aim && s.mode !== 'ride') { const a = Math.atan2(s.vx, s.vz), e = wrapAngle(a - this.yaw); if (Math.abs(e) < 2.2) this.yaw += e * (1 - Math.exp(-0.9 * dt)); } // pad and touch: drift in behind the walk
    }
    const back = follow && s.mode !== 'heli' && aim < 0.5 && !!input?.down?.('crouch'); if (back !== !!this.back) { this.back = back; this.clear = this.dist; G.pipeline?.cut?.(); } // hold to look behind
    const yaw = this.yaw + (back ? Math.PI : this.offYaw) + Math.sin(this.t * 0.7) * 0.05 * drunk, pitch = clamp((back ? 0.42 - this.pitch : this.pitch + this.offPitch) + Math.sin(this.t * 0.9 + 1) * 0.03 * drunk, -1.25, 1.35);
    // ---- where the eye wants to be ----
    const fast = smooth(9, 42, speed), R = s.room, small = R ? sat(1 - (Math.min(R.w || 9, R.d || 9) - 3) / 9) : 0; this.roomK = this.fresh ? small : damp(this.roomK, small, 4, dt); const rm = this.roomK; let dist = K.d * big * this.zoom * (1 + 0.12 * fast), h = (K.back ? K.h * lerp(1, big, 0.75) : K.h) - 0.5 * crouch, side = K.s * (s.cover ? 1.5 : 1), fov = K.f + 13 * (K.back ? fast : 0) + 7 * rm;
    if (!K.back) dist = lerp(dist, Math.min(dist, 2.1), rm); if (s.air && !K.back) dist *= 1.08; const near = K.back ? 2.6 * Math.max(1, big * 0.8) : 1.75; dist = lerp(dist, near, aim); side = lerp(side, 0.52, aim); h = lerp(h, (K.back ? K.h + 0.25 : 1.58) - 0.42 * crouch, aim); if (this.scopeK > 0.01) { dist = lerp(dist, 0.25, this.scopeK); side = lerp(side, 0.12, this.scopeK); }
    if (this.fresh) { this.dist = dist; this.sideOff = side * this.side; this.hOff = h; this.fov = fov; } else { this.dist = damp(this.dist, dist, s.aim ? 14 : 5, dt); this.sideOff = damp(this.sideOff, side * this.side, 9, dt); this.hOff = damp(this.hOff, h, 9, dt); this.fov = damp(this.fov, lerp(lerp(fov, 44, aim), 13, this.scopeK), s.aim ? 13 : 3.4, dt); }
    this.smoothY = this.fresh || Math.abs(this.smoothY - s.y) > 6 ? s.y : damp(this.smoothY, s.y, s.air ? 26 : s.mode === 'boat' ? 5 : follow ? 17 : 13, dt);
    const cy = Math.cos(pitch), fx = Math.sin(yaw) * cy, fy = -Math.sin(pitch), fz = Math.cos(yaw) * cy, rx = -Math.cos(yaw), rz = Math.sin(yaw); this.lead.set(s.vx || 0, 0, s.vz || 0).multiplyScalar(follow ? 0.026 * (1 - aim) : 0);
    const bx = s.x + this.lead.x, bz = s.z + this.lead.z, py = this.smoothY + this.hOff, ph = G.physics; let so = this.sideOff; // first out to the shoulder, then back from there
    if (ph && Math.abs(so) > 0.08) { const g = Math.sign(so), q = ph.raycast(s.x, py, s.z, rx * g, 0, rz * g, { max: Math.abs(so) + 0.25, terrain: false, camera: true }); if (q) so = g * Math.max(0, q.t - 0.25); } const px = bx + rx * so, pz = bz + rz * so; this.target.set(px, py, pz);
    let want = this.dist, soft = want; if (ph && !G.creative?.ghost) { // the middle ray decides, two outer ones only pull in gently so that a passing post does not make it jump
      want = this._ray(px, py, pz, -fx, -fy, -fz, want, 0.28); if (want >= this.dist - 0.01 && aim < 0.5) for (let i = -1; i <= 1; i += 2) { const a = 0.24 * i, c = Math.cos(a), n = Math.sin(a); soft = Math.min(soft, this._ray(px, py, pz, -(fx * c + rx * n), -fy, -(fz * c + rz * n), this.dist, 0.2) + 0.35); } want = Math.max(0.42, Math.min(want, this.dist)); }
    if (this.fresh) this.clear = want; else if (want < this.clear) this.clear = damp(this.clear, want, 34, dt); else this.clear = damp(this.clear, Math.min(want, Math.max(soft, this.clear)), 3.4, dt); if (soft < this.clear) this.clear = damp(this.clear, Math.max(1.2, soft), 2.2, dt); const d = Math.min(this.clear, this.dist); this.pos.set(px - fx * d, py - fy * d, pz - fz * d); this._floor(s, dt, aim); if (R) this._room(R);
    // ---- small life: hand-held sway, a rough road, hits ----
    this.shake = Math.max(0, this.shake - dt * 1.9); this.kick = damp(this.kick, 0, 9, dt); this.kickX = damp(this.kickX, 0, 9, dt); const still = this.scopeK > 0.5 ? 2.2 : 1, sh = this.shake * this.shake, buf = (s.rough || 0) * 0.006, n = (o, f) => noise2(this.t * f, o, 5), ox = n(1, 0.35) * 0.0032 * still + n(4, 15) * sh * 0.045 + n(7, 21) * buf + this.kickX, oy = n(2, 0.31) * 0.0028 * still + n(5, 16) * sh * 0.045 + n(8, 23) * buf - this.kick;
    const rollT = -(s.lean || 0) * ({ heli: 0.5, bike: 0.22, boat: 0.3 }[s.mode] || 0.35) * (1 - aim) + n(6, 13) * sh * 0.05 + Math.sin(this.t * 0.8) * 0.07 * drunk + (this.wetK ? Math.sin(this.t * 0.55) * 0.018 : 0); this.roll = this.fresh ? 0 : damp(this.roll, rollT, 5, dt);
    this.fpK = damp(this.fpK, this.firstPerson && s.eye ? 1 : 0, 12, dt); C.position.copy(this.pos); if (this.fpK > 0.01 && s.eye) C.position.lerp(s.eye, this.fpK); this.look.set(fx, fy, fz); C.up.copy(UP); W.copy(C.position).add(this.look); C.lookAt(W); C.rotateY(ox); C.rotateX(oy); C.rotateZ(this.roll);
    const f = this.fov + sh * 2 + (this.userFov || 0) * (1 - aim); if (Math.abs(C.fov - f) > 0.01) { C.fov = f; C.updateProjectionMatrix(); } C.updateMatrixWorld(); this.dir = this.look; this.viewYaw = yaw; this.viewPitch = pitch; this.fresh = false;
  }
  /** Free way from the shoulder backwards. The distance to the wall is kept square to the wall, so shallow angles do not show the inside. */
  _ray(x, y, z, dx, dy, dz, max, skin) { const h = G.physics.raycast(x, y, z, dx, dy, dz, { max: max + skin + 0.2, terrain: true, camera: true }); if (!h) return max; const c = Math.abs(dx * h.nx + dy * h.ny + dz * h.nz) || 0.5; return Math.min(max, h.t - Math.min(0.9, skin / Math.max(0.3, c))); }
  /** Over the ground, and clearly over or clearly under the surface of the sea, never through it. */
  _floor(s, dt, aim) {
    const W0 = G.world, p = this.pos; if (!W0) return; const g = W0.topAt(p.x, p.z, p.y + 0.3, 0.2) + lerp(0.38, 0.2, aim); if (p.y < g) p.y = g; this.wetK = false; const w = W0.waterAt?.(p.x, p.z) ?? -Infinity; if (w === -Infinity) return; const y = G.water?.heightAt ? G.water.heightAt(p.x, p.z) : w, gap = 0.32; if (s.under > 0.35) { if (p.y > y - gap) p.y = Math.max(g, y - gap); this.wetK = p.y < y; } else if (p.y < y + gap) p.y = y + gap;
  }
  /** Rooms have walls that rays can miss (doors, open corners): stay inside the box and under the ceiling. */
  _room(R) {
    const p = this.pos, top = R.y + (R.h || 2.6) - 0.16; if (p.y > top && this.target.y < top) p.y = top; if (R.outline || !R.w || !R.d) return; const c = Math.cos(R.rot || 0), n = Math.sin(R.rot || 0), dx = p.x - R.x, dz = p.z - R.z, tx = this.target.x - R.x, tz = this.target.z - R.z, lx = dx * c - dz * n, lz = dx * n + dz * c, ax = tx * c - tz * n, az = tx * n + tz * c, hx = R.w / 2 - 0.16, hz = R.d / 2 - 0.16; if (Math.abs(ax) > hx || Math.abs(az) > hz) return; const qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz); if (qx === lx && qz === lz) return; p.x = R.x + qx * c + qz * n; p.z = R.z - qx * n + qz * c;
  }

  /** The blurred background belongs to one film shot. It must never outlive it, also when somebody skips the film. */
  _sharp() { if (G.pipeline?.dof) G.pipeline.dof.on = 0; }
  /**
   * Scripted camera for the story: { from: { pos, look, fov }, to: { ... }, time, ease, shake, track: () => Vector3 }.
   * pos and look are Vector3 in the world. play() returns a promise that resolves at the end or when skipped.
   */
  play(shots) { if (this.shot) this.stop(); this._sharp(); if (!shots?.length) return Promise.resolve(); this.shot = { list: shots, i: 0, t: 0 }; this.fresh = true; G.pipeline?.cut?.(); return new Promise((res) => { this.shot.done = res; }); }
  stop() { if (!this.shot) return; this._sharp(); const d = this.shot.done; this.shot = null; this.fresh = true; G.pipeline?.cut?.(); d?.(); }
  _shot(dt) {
    const S = this.shot, c = S.list[S.i]; if (!S.on) { S.on = true; c.start?.(); if (this.shot !== S) return; } S.t += dt; const k = sat(S.t / c.time), e = c.ease === 'linear' ? k : k * k * (3 - 2 * k), C = this.cam, A = c.from, B = c.to || c.from; C.position.lerpVectors(A.pos, B.pos, e); if (c.track) { const t = c.track(); V.copy(t); this._tr = this._tr && S.t > dt * 1.5 ? this._tr.lerp(V, 1 - Math.exp(-7 * dt)) : V.clone(); V.copy(this._tr); } else V.lerpVectors(A.look, B.look, e); if (c.follow) { const o = c.follow(); C.position.add(o); if (!c.track) V.add(o); }
    const sh = (c.shake ?? 0.35) * 0.004; C.up.copy(UP); C.lookAt(V); C.rotateY(noise2(this.t * 0.5, 3, 1) * sh); C.rotateX(noise2(this.t * 0.45, 7, 1) * sh); C.rotateZ(c.roll || 0); C.fov = lerp(A.fov || 45, B.fov || A.fov || 45, e); C.updateProjectionMatrix(); C.updateMatrixWorld(); this.viewYaw = Math.atan2(V.x - C.position.x, V.z - C.position.z); this.look.copy(V).sub(C.position).normalize(); this.dir = this.look;
    if (c.dof && G.pipeline?.dof) { G.pipeline.dof.on = true; G.pipeline.dof.focus = C.position.distanceTo(V); G.pipeline.dof.range = c.dof; } else this._sharp();
    if (S.t >= c.time) { c.end?.(); if (this.shot !== S) return; if (G.pipeline?.dof && c.dof) G.pipeline.dof.on = false; S.i++; S.t = 0; S.on = false; if (S.i >= S.list.length) this.stop(); else if (!S.list[S.i].blend) G.pipeline?.cut?.(); }
  }
}
