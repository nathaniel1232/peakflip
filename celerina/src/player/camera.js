// The camera. Follows the direction of travel on skis and wheels, orbits freely on foot, comes in over the shoulder to aim.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, sat, lerp, damp, dampAngle, smooth, wrapAngle, noise2 } from '../core/math.js';

const V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export class CameraRig {
  constructor(camera) {
    this.cam = camera; this.mode = 'foot'; this.yaw = 0; this.pitch = 0.12; this.target = new THREE.Vector3(); this.look = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.dist = 4; this.fov = 58; this.roll = 0; this.shake = 0; this.kick = 0; this.kickX = 0; this.t = 0; this.zoom = 1; this.zoomLevel = 1; this.side = 1; this.aimK = 0; this.idle = 9; this.offYaw = 0; this.offPitch = 0; this.clear = 1; this.shot = null; this.firstPerson = false; this.fpK = 0; this.lead = new THREE.Vector3(); this.baseFov = 58; this.smoothY = 0; this.fresh = true; this.near = 0.15;
  }
  /** Jump straight to the new place without a visible move. */
  cut() { this.fresh = true; G.pipeline?.cut?.(); }
  addShake(a) { this.shake = Math.min(1.4, this.shake + a * (this.userShake ?? 1)); }
  recoil(up, side = 0) { this.kick += up; this.kickX += side; }
  /** Turns the free camera to a view by itself. Touching the mouse ends it. */
  swing(yaw, pitch = 0.14, sec = 2.6) { this._sw = { yaw, pitch, t: sec }; }
  /** V key: near, normal, far. */
  cycle() { this.zoomLevel = (this.zoomLevel + 1) % 3; }

  /**
   * s = what to follow: { mode: 'foot'|'ski'|'car'|'ride'|'heli'|'down', x, y, z, vx, vy, vz, yaw, lean, speed, air, height, aim, size, crouch }
   */
  update(dt, s, input) {
    this.t += dt; if (this.shot) { this._shot(dt); return; } this._sharp();
    const lx = input ? input.lookX : 0, ly = input ? input.lookY : 0, moved = Math.abs(lx) + Math.abs(ly) > 1e-4; this.idle = moved ? 0 : this.idle + dt; const switched = this.mode !== s.mode; this.mode = s.mode; const follow = !this.free && (s.mode === 'ski' || s.mode === 'car' || s.mode === 'heli'), speed = s.speed || 0; this.zoom = damp(this.zoom, [0.76, 1, 1.42][this.zoomLevel], 6, dt); this.aimK = damp(this.aimK, s.aim ? 1 : 0, 12, dt); const aim = this.aimK;
    if (this.fresh) { this.yaw = s.yaw; this.offYaw = 0; this.offPitch = 0; this.smoothY = s.y; this.pitch = 0.12; this.roll = 0; } else if (switched) { const y = wrapAngle(this.yaw + this.offYaw); if (follow) { this.offYaw = wrapAngle(y - this.yaw); } else { this.yaw = y; this.offYaw = 0; this.pitch += this.offPitch; this.offPitch = 0; } }
    const drunk = G.pipeline?.fx?.drunk || 0;
    if (follow && aim < 0.5) { // swing in behind the direction of travel, the mouse looks around and lets go after a moment
      const travel = speed > 2.2 && !s.reverse ? Math.atan2(s.vx, s.vz) : s.yaw, rate = s.mode === 'ski' ? lerp(1.6, 3.4, smooth(2, 14, speed)) * (s.air ? 0.35 : 1) : lerp(1.4, 3.8, smooth(2, 16, speed)); this.yaw = dampAngle(this.yaw, travel, rate, dt); this.offYaw = clamp(this.offYaw - lx, -Math.PI * 1.05, Math.PI * 1.05); this.offPitch = clamp(this.offPitch + ly, -0.9, 1.15); if (this.idle > 1.1 && speed > 2.5) { const k = smooth(1.1, 2.2, this.idle) * 2.6; this.offYaw = damp(this.offYaw, 0, k, dt); this.offPitch = damp(this.offPitch, 0, k, dt); }
      const slope = speed > 2 ? Math.atan2(s.vy, Math.max(2, Math.hypot(s.vx, s.vz))) : 0; this.pitch = damp(this.pitch, clamp((s.mode === 'ski' ? 0.2 : 0.15) - slope * (s.air ? 0.4 : 0.72), -0.5, 0.95), s.air ? 2.2 : 3.6, dt);
    } else { if (this.offYaw || this.offPitch) { this.yaw = wrapAngle(this.yaw + this.offYaw); this.pitch += this.offPitch; this.offYaw = this.offPitch = 0; } const slow = lerp(1, 0.55, aim), w = this._sw; if (w) { if (moved || aim > 0.3 || (w.t -= dt) <= 0) this._sw = null; else if (this.fresh) { this.yaw = w.yaw; this.pitch = w.pitch; } else { const k = smooth(0, 0.7, w.age = (w.age || 0) + dt) * 2.4; this.yaw = dampAngle(this.yaw, w.yaw, k, dt); this.pitch = damp(this.pitch, w.pitch, k, dt); } } this.yaw = wrapAngle(this.yaw - lx * slow); this.pitch = clamp(this.pitch + ly * slow, -1.15, 1.25); }
    const back = (s.mode === 'ski' || s.mode === 'car') && aim < 0.5 && !!input?.down?.('crouch'); if (back !== !!this.back) { this.back = back; this.clear = this.dist; G.pipeline?.cut?.(); } // hold to look behind
    const yaw = this.yaw + (back ? Math.PI : this.offYaw) + Math.sin(this.t * 0.7) * 0.05 * drunk, pitch = clamp((back ? 0.42 - this.pitch : this.pitch + this.offPitch) + Math.sin(this.t * 0.9 + 1) * 0.03 * drunk, -1.25, 1.35);
    // where the eye wants to be
    const fast = smooth(7, 33, speed), K = { foot: [3.5, 1.5, 0.42, 57], ski: [4.5, 1.32, 0, 61], car: [5.9 * (s.size || 1), 1.35 * (s.size || 1), 0, 58], ride: [4.4 * (s.size || 1), 1.5 + ((s.size || 1) - 1) * 0.35, (s.size || 1) > 1.4 ? 0 : 0.3, 58], heli: [13, 2.5, 0, 60], down: [4.2, 0.7, 0, 57] }[s.mode] || [3.6, 1.5, 0.4, 57];
    let dist = K[0] * this.zoom * (1 + (s.mode === 'ski' ? 0.16 : 0.12) * fast), h = K[1] - 0.45 * (s.crouch || 0), side = K[2]; const fov = K[3] + (s.mode === 'ski' ? 17 : 13) * fast; dist = lerp(dist, s.mode === 'ski' ? 2.7 : 1.75, aim); side = lerp(side, 0.52, aim); h = lerp(h, 1.58 - 0.4 * (s.crouch || 0), aim); if (s.air) dist *= 1.06;
    const big = G.player?.size || 1; if (big !== 1) { dist *= Math.max(0.5, big); h *= big; }
    this.dist = this.fresh ? dist : damp(this.dist, dist, s.aim ? 14 : 5, dt); this.sideOff = this.fresh ? side : damp(this.sideOff ?? side, side * this.side, 9, dt); this.hOff = this.fresh ? h : damp(this.hOff ?? h, h, 9, dt); this.fov = this.fresh ? K[3] : damp(this.fov, lerp(fov, s.scoped ? 26 : 44, aim), s.aim ? 13 : 3.4, dt);
    this.smoothY = this.fresh || Math.abs(this.smoothY - s.y) > 6 ? s.y : damp(this.smoothY, s.y, s.air ? 26 : follow ? 17 : 12, dt);
    const cy = Math.cos(pitch), fx = Math.sin(yaw) * cy, fy = -Math.sin(pitch), fz = Math.cos(yaw) * cy, rx = -Math.cos(yaw), rz = Math.sin(yaw); // forward and right of the view
    this.lead.set(s.vx || 0, 0, s.vz || 0).multiplyScalar(follow ? 0.028 * (1 - aim) : 0); const px = s.x + rx * this.sideOff + this.lead.x, py = this.smoothY + this.hOff, pz = s.z + rz * this.sideOff + this.lead.z; this.target.set(px, py, pz);
    // stay out of walls and snow
    let want = this.dist; const ph = G.physics; if (ph) { const hit = ph.raycast(s.x, py, s.z, (px - fx * want - s.x) / want, (py - fy * want - py) / want, (pz - fz * want - s.z) / want, { max: want + 0.35, terrain: true, camera: true }); if (hit) want = Math.max(0.55, hit.t - 0.32); } this.clear = this.fresh ? want : want < this.clear ? damp(this.clear, want, 30, dt) : damp(this.clear, want, 3.2, dt); const d = Math.min(this.clear, this.dist);
    this.pos.set(px - fx * d, py - fy * d, pz - fz * d); if (G.world) { const g = G.world.topAt(this.pos.x, this.pos.z, this.pos.y + 0.3, 0.2) + 0.38; if (this.pos.y < g) this.pos.y = this.fresh ? g : Math.max(g - 0.12, damp(this.pos.y, g, 40, dt)); }
    // small life: hand-held sway, speed buffet, hits
    this.shake = Math.max(0, this.shake - dt * 1.9); this.kick = damp(this.kick, 0, 9, dt); this.kickX = damp(this.kickX, 0, 9, dt); const sh = this.shake * this.shake, buf = s.mode === 'ski' && !s.air ? fast * (0.0035 + 0.006 * (s.rough || 0)) : (s.rough || 0) * 0.006, n = (o, f) => noise2(this.t * f, o, 5); const ox = n(1, 0.35) * 0.0032 + n(4, 15) * sh * 0.045 + n(7, 21) * buf + this.kickX, oy = n(2, 0.31) * 0.0028 + n(5, 16) * sh * 0.045 + n(8, 23) * buf - this.kick;
    const rollT = (s.mode === 'ski' ? -(s.lean || 0) * 0.13 : s.mode === 'heli' ? -(s.lean || 0) * 0.5 : -(s.lean || 0) * 0.35) * (1 - aim) + n(6, 13) * sh * 0.05 + Math.sin(this.t * 0.8) * 0.07 * drunk; this.roll = this.fresh ? 0 : damp(this.roll, rollT, 5, dt);
    this.fpK = damp(this.fpK, this.firstPerson && s.eye ? 1 : 0, 12, dt); const C = this.cam; C.position.copy(this.pos); if (this.fpK > 0.01 && s.eye) C.position.lerp(s.eye, this.fpK); this.look.set(fx, fy, fz); C.up.copy(UP); W.copy(C.position).add(this.look); C.lookAt(W); C.rotateY(ox); C.rotateX(oy); C.rotateZ(this.roll);
    const f = this.fov + sh * 2 + (this.userFov || 0) * (1 - aim); if (Math.abs(C.fov - f) > 0.01) { C.fov = f; C.updateProjectionMatrix(); } C.updateMatrixWorld(); this.dir = this.look; this.viewYaw = yaw; this.viewPitch = pitch; this.fresh = false;
  }

  /**
   * Scripted camera for cutscenes: { from: {pos, look, fov}, to: {...}, time, ease, shake, track: () => Vector3 }
   * pos and look are Vector3 in the world. play() returns a promise that resolves at the end or when skipped.
   */
  /** The blurred background belongs to one film shot. It must never outlive it, also when somebody skips the film. */
  _sharp() { if (G.pipeline) G.pipeline.dof.on = 0; }
  play(shots) { this._sharp(); this.shot = { list: shots, i: 0, t: 0 }; this.fresh = true; G.pipeline?.cut?.(); return new Promise((res) => { this.shot.done = res; }); }
  stop() { if (!this.shot) return; this._sharp(); const d = this.shot.done; this.shot = null; this.fresh = true; G.pipeline?.cut?.(); d?.(); }
  _shot(dt) {
    const S = this.shot, c = S.list[S.i]; if (!S.on) { S.on = true; c.start?.(); } S.t += dt; const k = sat(S.t / c.time), e = c.ease === 'linear' ? k : k * k * (3 - 2 * k), C = this.cam, A = c.from, B = c.to || c.from; C.position.lerpVectors(A.pos, B.pos, e); if (c.track) { const t = c.track(); V.copy(t); this._tr = this._tr && S.t > dt * 1.5 ? this._tr.lerp(V, 1 - Math.exp(-7 * dt)) : V.clone(); V.copy(this._tr); } else V.lerpVectors(A.look, B.look, e); if (c.follow) { const o = c.follow(); C.position.add(o); if (!c.track) V.add(o); }
    const sh = (c.shake ?? 0.35) * 0.004; C.up.copy(UP); C.lookAt(V); C.rotateY(noise2(this.t * 0.5, 3, 1) * sh); C.rotateX(noise2(this.t * 0.45, 7, 1) * sh); C.rotateZ((c.roll || 0)); C.fov = lerp(A.fov || 45, B.fov || A.fov || 45, e); C.updateProjectionMatrix(); C.updateMatrixWorld(); this.viewYaw = Math.atan2(V.x - C.position.x, V.z - C.position.z); this.look.copy(V).sub(C.position).normalize(); this.dir = this.look;
    if (c.dof && G.pipeline) { G.pipeline.dof.on = true; G.pipeline.dof.focus = C.position.distanceTo(V); G.pipeline.dof.range = c.dof; } else this._sharp();
    if (S.t >= c.time) { c.end?.(); if (G.pipeline && c.dof) G.pipeline.dof.on = false; S.i++; S.t = 0; S.on = false; if (S.i >= S.list.length) this.stop(); else if (!S.list[S.i].blend) G.pipeline?.cut?.(); }
  }
}
