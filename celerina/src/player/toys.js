// Weapons that make a mess instead of a wound, and things that move you: cheese cannon, cow launcher, fireworks, yodel, rope gun, rocket pack.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Kit } from '../core/kit.js';
import { cowKit } from '../world/cow.js';
import { clamp, damp, sat, wrapAngle, TAU } from '../core/math.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
const MAX = 16, R = Math.random, SIZE = { cheese: 0.42, cow: 0.6, rocket: 0.1 };
export class Toys {
  constructor(scene) {
    this.scene = scene; this.list = []; this.cd = 0; this.fuel = 1; this.rope = null; this.near = [];
    const ch = new Kit(); ch.cyl(0.42, 0.42, 0.24, { rz: Math.PI / 2, n: 28, color: 0xe3b23c, mat: 'satin' }); ch.cyl(0.36, 0.36, 0.25, { rz: Math.PI / 2, n: 28, color: 0xf0cd62, mat: 'satin' }); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.1 + (i % 3) * 0.09; for (const s of [-1, 1]) ch.cyl(0.04, 0.04, 0.01, { x: s * 0.126, y: Math.sin(a) * r, z: Math.cos(a) * r, rz: Math.PI / 2, n: 10, color: 0xa87a1e }); }
    const ro = new Kit(); ro.cyl(0.07, 0.07, 0.4, { rx: Math.PI / 2, n: 12, color: 0xb3261e, mat: 'satin' }); ro.cyl(0, 0.09, 0.16, { rx: Math.PI / 2, z: 0.28, n: 12, color: 0xe0a526, mat: 'satin' }); ro.cyl(0.012, 0.012, 0.8, { rx: Math.PI / 2, y: -0.08, z: -0.3, n: 6, color: 0x7a5434 });
    this.kinds = {}; for (const [k, kit] of [['cheese', ch], ['cow', cowKit()], ['rocket', ro]]) this.kinds[k] = { n: 0, L: kit.build().children.map((m) => { const i = new THREE.InstancedMesh(m.geometry, m.material, MAX); i.count = 0; i.castShadow = true; i.frustumCulled = false; scene.add(i); return i; }) };
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6), new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.8 })); this.line.visible = false; this.line.frustumCulled = false; scene.add(this.line);
  }
  /** Something leaves the barrel. */
  launch(who, kind, x, y, z, dx, dy, dz) {
    if (kind === 'rope') return this._hook(who); const v = { cheese: 24, cow: 27, rocket: 46 }[kind]; if (kind === 'cow') { x += dx * 1.2; y += dy * 1.2; z += dz * 1.2; G.audio?.play('moo', { x, y, z, rate: 0.9 + R() * 0.35 }); } else if (kind === 'cheese') G.audio?.play('thud', { x, y, z, rate: 0.8 }); this.add(kind, who, x, y, z, dx * v + who.vx * 0.7, dy * v + (kind === 'cow' ? 5 : 1.5), dz * v + who.vz * 0.7);
  }
  add(kind, by, x, y, z, vx, vy, vz) { const K = this.list.filter((q) => q.kind === kind); if (K.length >= MAX) this.list.splice(this.list.indexOf(K[0]), 1); const o = { kind, by, x, y, z, vx, vy, vz, t: 0, roll: 0, yaw: Math.atan2(vx, vz), n: 0, hit: new Set(), tip: 0, still: 0 }; this.list.push(o); return o; }

  /** Pushes everybody away from a point. Knocks people over but does not wound them. Returns how many fell. */
  blast(x, y, z, r, force, by, { arc = null, yaw = 0, up = 0.5 } = {}) {
    const L = this.near; L.length = 0; let n = 0; G.physics.actorsNear(x, z, r, (a) => L.push(a)); for (const a of L) {
      const o = a.ref; if (o === by || Math.abs(a.y - y) > r) continue; const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz) || 0.1; if (arc !== null && d > 1 && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) > arc) continue; const k = 1 - 0.7 * sat(d / r), f = force * k;
      if (a.type === 'vehicle') { o.wake?.(); if (o.vx !== undefined) { const m = f * 0.45; o.vx += dx / d * m; o.vz += dz / d * m; if (o.vy !== undefined) { o.vy += m * 0.6; if (m > 3) o.air = true; } } o.bash?.(8 * k, by); continue; } if (a.type !== 'char') continue; this._topple(o, dx / d * f, f * up, dz / d * f, by); n++;
    } G.physics.wake(x, z, r, 0, force * 0.35, 0); return n;
  }
  _topple(o, vx, vy, vz, by) { if (o.dead || o.invuln > 0 && !o.isPlayer) return; if (o.vehicle) G.vehicles?.exit?.(o, { instant: true }); G.events.emit('hit', { target: o, by, amount: 2, type: 'prank', x: o.x, y: o.y + 1, z: o.z, dx: vx, dz: vz }); o.hp = Math.max(1, o.hp - 2); o.knockdown(vx, vy, vz); }

  /** Everybody in front of the singer is swept away. High up, the mountain may answer. */
  yodel(p) {
    this.cd = 2.2; const yaw = G.cam.viewYaw; if (p.mode === 'foot') p.foot.yaw = p.yaw = yaw; p.char?.play('cheer', { upper: p.mode !== 'foot', fade: 0.08, speed: 1.4 }); G.audio?.play('yodel', { x: p.x, y: p.y + 1.6, z: p.z, rate: 0.94 + R() * 0.12 });
    G.after(0.28, () => { const s = Math.sin(yaw), c = Math.cos(yaw), n = this.blast(p.x, p.y + 1, p.z, 17, 15, p, { arc: 0.75, yaw }); for (let i = 1; i < 6; i++) for (const w of [-0.4, 0, 0.4]) G.fx?.burst('snowpuff', p.x + Math.sin(yaw + w) * i * 2.6, G.world.topAt(p.x + Math.sin(yaw + w) * i * 2.6, p.z + Math.cos(yaw + w) * i * 2.6, p.y + 2) + 0.4, p.z + Math.cos(yaw + w) * i * 2.6, { size: 0.5 + i * 0.12, n: 5 }); G.cam?.addShake(0.5); for (let d = 3; d < 17; d += 4) G.forest?.shake?.(p.x + s * d, p.z + c * d, 0.9); G.events.emit('yodel', { n }); if (n > 2) G.hud?.note?.(`${n} people loved that yodel`, { tone: 'good' }); });
  }

  // ---- rope gun ------------------------------------------------------------------------------------------------------------------------
  _hook(who) {
    if (!who.isPlayer) return; const c = G.camera.position, d = G.cam.dir, h = G.physics.raycast(c.x, c.y, c.z, d.x, d.y, d.z, { max: 130, actors: true, ignore: who }); if (!h) { G.audio?.play('dryfire'); return; } G.audio?.play('winch', { vol: 0.7, rate: 1.5 }); const r = this.rope = { t: 0, x: h.x, y: h.y + 0.6, z: h.z, on: null };
    if (h.kind === 'actor' && h.ref.type === 'char') { const o = h.ref.ref, dx = who.x - o.x, dz = who.z - o.z, l = Math.hypot(dx, dz) || 1, v = clamp(l * 1.15, 6, 26); r.on = o; r.pull = true; this._topple(o, dx / l * v, 4 + l * 0.08, dz / l * v, who); G.events.emit('hooked', { target: o }); } else if (h.kind === 'actor') r.on = h.ref.ref;
  }
  _reel(p, dt) {
    const r = this.rope; if (!r) return; r.t += dt; if (r.on) { r.x = r.on.x; r.y = r.on.y + 1; r.z = r.on.z; } const foot = p.mode === 'foot', ski = p.mode === 'ski', dx = r.x - p.x, dy = r.y - p.y - 0.6, dz = r.z - p.z, d = Math.hypot(dx, dy, dz), out = G.input.pressed('jump'); if (r.pull ? r.t > 1.1 : d < 2.4 || r.t > 6 || out || !(foot || ski)) { if (!r.pull && (foot || ski)) { const b = foot ? p.foot : p.ski; b.vy = Math.max(b.vy, 0) + (out ? 5 : 3.4); if (foot) { b.grounded = false; b.airT = 0; } } this.rope = null; return; } if (r.pull) return;
    const v = 30, b = foot ? p.foot : p.ski, k = 1 - Math.exp(-7 * dt); b.vx += (dx / d * v - b.vx) * k; b.vz += (dz / d * v - b.vz) * k; if (foot) { if (b.grounded) { b.y += 0.12; b.vy = 3; } b.grounded = false; b.airT = 0.05; b._jumped = true; } else if (!b.air) b.cy += 0.2; b.vy += (dy / d * v + 1.2 - b.vy) * k; p.invuln = Math.max(p.invuln, 0.7);
  }

  // ---- rocket pack ----------------------------------------------------------------------------------------------------------------------
  _jet(p, dt) {
    if (!p.jet) return; const foot = p.mode === 'foot', ski = p.mode === 'ski', b = foot ? p.foot : p.ski, air = foot ? !b.grounded : ski && b.air; if (!(foot || ski)) return; if (!air) { this.fuel = Math.min(1, this.fuel + dt * 0.5); this.jetT = 0; return; } this.jetT = (this.jetT || 0) + dt; p.invuln = Math.max(p.invuln, 0.4); const on = G.input.down('jump') && this.jetT > 0.22 && this.fuel > 0; if (!on) { if (foot && b.vy < -7) b.vy = damp(b.vy, -7, 3, dt); return; }
    this.fuel = G.creative || p.freeJet ? 1 : this.fuel - dt / 9; const yaw = G.cam.viewYaw, s = Math.sin(yaw), c = Math.cos(yaw), mx = G.input.moveX, my = G.input.moveY, top = 19, k = 1 - Math.exp(-1.8 * dt); b.vy = Math.min(b.vy + 27 * dt, 10.5); if (mx || my) { b.vx += ((s * my - c * mx) * top - b.vx) * k; b.vz += ((c * my + s * mx) * top - b.vz) * k; } if (R() < dt * 40) G.fx?.burst('fire', p.x - Math.sin(p.yaw) * 0.25, p.y + 0.7, p.z - Math.cos(p.yaw) * 0.25, { n: 1, size: 0.7 }); if (R() < dt * 25) G.fx?.burst('smoke', p.x, p.y + 0.3, p.z, { n: 1, size: 0.7, color: 0x9a9a9a }); if (R() < dt * 9) G.audio?.play('whoosh', { x: p.x, y: p.y, z: p.z, vol: 0.35, rate: 0.5 }); G.events.emit('jet', { h: p.y - G.world.heightAt(p.x, p.z) });
  }
  /** Before the player moves. */
  before(dt, p) { if (this.cd > 0) this.cd -= dt; if (p.W.cast && this.cd <= 0 && p.able && (p.mode === 'foot' || p.mode === 'ski') && G.input.pressed('attack')) this.yodel(p); if (p.inv.rope) p.inv.rope.ammo = 9; this._reel(p, dt); this._jet(p, dt); }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) { const o = this.list[i]; o.t += dt; const life = o.kind === 'rocket' ? 2.3 : o.kind === 'cow' ? 14 : 18; if (o.t > life || (o.kind === 'rocket' ? this._rocket(o, dt) : this._roll(o, dt))) { if (o.kind === 'rocket') this._bang(o); else G.fx?.burst('snowpuff', o.x, o.y, o.z, { size: 0.8 }); this.list.splice(i, 1); } }
    for (const k in this.kinds) { const K = this.kinds[k]; let n = 0; for (const o of this.list) { if (o.kind !== k) continue; if (k === 'cheese') { Q.setFromAxisAngle(UP, o.yaw); Q.multiply(Q2.setFromEuler(E.set(o.roll, 0, o.tip))); P.set(o.x, o.y, o.z); } else if (k === 'cow') { Q.setFromEuler(E.set(o.roll, o.yaw, 0, 'YXZ')); D.set(0, -0.95, 0).applyQuaternion(Q); P.set(o.x + D.x, o.y + D.y, o.z + D.z); } else { const h = Math.hypot(o.vx, o.vz); Q.setFromEuler(E.set(-Math.atan2(o.vy, h), Math.atan2(o.vx, o.vz), o.t * 9, 'YXZ')); P.set(o.x, o.y, o.z); } M.compose(P, Q, S); for (const m of K.L) m.setMatrixAt(n, M); n++; } if (n || K.n) for (const m of K.L) { m.count = n; m.instanceMatrix.needsUpdate = true; } K.n = n; }
    const r = this.rope, p = G.player; this.line.visible = !!r; if (r) { D.set(r.x - p.x, r.y - p.y - 1.25, r.z - p.z); const l = D.length() || 1; this.line.position.set(p.x + D.x / 2, p.y + 1.25 + D.y / 2, p.z + D.z / 2); this.line.quaternion.setFromUnitVectors(UP, D.divideScalar(l)); this.line.scale.set(1, l, 1); }
  }
  _rocket(o, dt) { const v = Math.hypot(o.vx, o.vy, o.vz), l = v * dt, h = G.physics.raycast(o.x, o.y, o.z, o.vx / v, o.vy / v, o.vz / v, { max: l + 0.2, actors: true, ignore: o.by }); o.vy -= 2 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (R() < dt * 60) G.fx?.burst('spark', o.x, o.y, o.z, { n: 2, speed: 0.4 }); if (h) { o.x = h.x; o.y = h.y; o.z = h.z; return true; } return false; }
  _bang(o) { const c = [0xff5a3a, 0xffd070, 0x6ab6ff, 0x8ee07a][Math.floor(R() * 4)]; for (let i = 0; i < 3; i++) G.fx?.burst('spark', o.x, o.y, o.z, { n: 26, speed: 1.4 + i * 0.9 }); G.fx?.burst('confetti', o.x, o.y, o.z, { n: 45, speed: 1.8 }); G.lights?.request({ x: o.x, y: o.y + 1, z: o.z, color: c, intensity: 700, range: 45, priority: 6, until: 0.4 }); G.audio?.play('explosion', { x: o.x, y: o.y, z: o.z, vol: 0.7, rate: 1.5 }); G.cam?.addShake(0.12); const n = this.blast(o.x, o.y, o.z, 6.5, 13, o.by, { up: 0.7 }); G.events.emit('firework', { n }); }
  /** Cheese and cows roll and bounce over the real ground and take everybody along. */
  _roll(o, dt) {
    const r = SIZE[o.kind], W = G.world, cow = o.kind === 'cow'; o.vy -= 9.81 * 1.3 * dt; const v = Math.hypot(o.vx, o.vz); if (v > 1) { const h = G.physics.raycast(o.x, o.y, o.z, o.vx / v, 0, o.vz / v, { max: v * dt + r, terrain: false }); if (h && Math.abs(h.ny || 0) < 0.6) { const d = o.vx * h.nx + o.vz * h.nz; if (d < 0) { o.vx -= 1.6 * d * h.nx; o.vz -= 1.6 * d * h.nz; G.audio?.play(cow ? 'bodyfall' : 'thud', { x: o.x, y: o.y, z: o.z }); h.ref?.data?.onHit?.({ by: o.by, amount: 30, type: o.kind, x: h.x, y: h.y, z: h.z }); } } }
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const g = W.topAt(o.x, o.z, o.y + 0.5), e = 0.5, sx = (W.topAt(o.x + e, o.z, o.y + 0.6) - W.topAt(o.x - e, o.z, o.y + 0.6)) / (2 * e), sz = (W.topAt(o.x, o.z + e, o.y + 0.6) - W.topAt(o.x, o.z - e, o.y + 0.6)) / (2 * e), ground = o.y - r <= g + 0.02;
    if (ground) { const hit = -(o.vy - sx * o.vx - sz * o.vz); o.y = g + r; o.vy = hit > 1.6 ? hit * (cow ? 0.42 : 0.35) + sx * o.vx + sz * o.vz : sx * o.vx + sz * o.vz; if (hit > 4 && (o.n++ < 4)) { G.fx?.burst('snowpuff', o.x, g + 0.1, o.z, { size: cow ? 1 : 0.6 }); if (cow) G.audio?.play('moo', { x: o.x, y: o.y, z: o.z, rate: 1 + R() * 0.4, vol: 0.8 }); } if (Math.abs(sx) < 1.5) o.vx -= sx * 9.81 * dt * 0.7; if (Math.abs(sz) < 1.5) o.vz -= sz * 9.81 * dt * 0.7; const f = Math.exp(-dt * (cow ? 1.1 : 0.16)); o.vx *= f; o.vz *= f; }
    const w = Math.hypot(o.vx, o.vz); if (w > 0.4) o.yaw = Math.atan2(o.vx, o.vz); if (cow) { if (ground && w < 1.6) { o.roll = damp(o.roll, Math.round(o.roll / TAU) * TAU, 5, dt); } else o.roll += dt * clamp(w, 2, 9) * 0.8; } else { o.roll += w / r * dt; o.tip = damp(o.tip, w < 1.2 ? 1.5 : 0, w < 1.2 ? 2 : 6, dt); }
    if (w > 2.2 || Math.abs(o.vy) > 4) { const L = this.near; L.length = 0; G.physics.actorsNear(o.x, o.z, r + 0.6, (a) => L.push(a)); for (const a of L) { const q = a.ref; if (o.hit.has(q) || (q === o.by && o.t < 1.2) || Math.abs(a.y + 0.8 - o.y) > 1.5) continue; o.hit.add(q); if (a.type === 'vehicle') { q.wake?.(); q.bash?.(10, o.by); if (q.vx !== undefined) { q.vx += o.vx * 0.2; q.vz += o.vz * 0.2; } o.vx *= -0.3; o.vz *= -0.3; } else { this._topple(q, o.vx * 0.75, 3.5 + w * 0.12, o.vz * 0.75, o.by); G.audio?.play('bodyfall', { x: a.x, y: a.y, z: a.z }); if (o.by?.isPlayer) { G.hud?.hit?.('hit'); G.events.emit(o.kind + 'hit', { target: q, n: o.hit.size }); if (o.hit.size === 3) G.hud?.note?.(cow ? 'Three with one cow' : 'Three with one cheese', { tone: 'good', icon: 'flag' }); } o.vx *= 0.8; o.vz *= 0.8; } } }
    return false;
  }
}
