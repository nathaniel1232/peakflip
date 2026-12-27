// An avalanche that comes down a piste: a rolling wall of snow with arms that run ahead on both sides, so the skier
// in front of it sees it left and right. It keeps up the pressure but always leaves a way out for whoever keeps skiing.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, damp, noise2, smooth } from '../core/math.js';
import { patchMaterial } from '../render/globals.js';

const NU = 84, NV = 15, _p = {};
export class Avalanche {
  /** path: Path of the piste. s: where it starts, end: where it runs out, width: half width in metres. */
  constructor({ path, s = 300, end = path.length - 260, width = 32, target = G.player, gap = 34 }) {
    this.path = path; this.s = s; this.end = end; this.w = width; this.target = target; this.want = gap; this.v = 3; this.t = 0; this.grow = 0; this.state = 'run'; this.hint = -1; this.gap = 60; this.lead = 40; this.mode = 'chase';
    const g = this.geo = new THREE.BufferGeometry(), n = NU * NV; this.pos = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.col = new Float32Array(n * 3); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); const ix = []; for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV - 1; j++) { const a = i * NV + j, b = a + NV; ix.push(a, a + 1, b, b, a + 1, b + 1); } g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, side: THREE.DoubleSide }), { key: 'avalanche' })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true; G.scene.add(this.mesh); this.loop = G.audio?.loop?.('avalanche') || null; this._shape();
  }
  /** How far in front of the wall somebody is; negative = inside. */
  ahead(p) { const n = this.path.near(p.x, p.z, 260); if (!n) return 200; const u = clamp(n.side / this.w, -1.4, 1.4); return n.s - this.s - this._arm(u); }
  _arm(u) { return this.lead * Math.abs(u) ** 2.7 * this.grow; }
  _shape() {
    const P = this.path, H = G.world, t = this.t, A = this.pos, C = this.col, N = this.geo.attributes.normal.array, g = this.grow; let k = 0; for (let i = 0; i < NU; i++) {
      const u = i / (NU - 1) * 2 - 1, edge = 1 - smooth(0.9, 1, Math.abs(u)), lob = noise2(u * 7 + t * 0.3, t * 0.7, 3) * 0.5 + 0.5, s = this.s + this._arm(u) + (lob - 0.5) * 7 * g, a = P.at(clamp(s, 0, P.length), _p), off = u * this.w * (1 + 0.12 * noise2(t * 0.5, u * 3, 8)), x = a.x - a.tz * off, z = a.z + a.tx * off, y = H.heightAt(x, z), h = (8 + 8 * lob + 2.6 * noise2(u * 9, t * 1.3, 9)) * g * edge * (1 - 0.35 * Math.abs(u) ** 3) + 0.05;
      for (let j = 0; j < NV; j++) { const v = j / (NV - 1), sv = Math.sin(v * Math.PI), n1 = noise2(u * 19 + v * 2.2, v * 3.4 - t * 1.7, 21), n2 = noise2(u * 33 + v * 3, v * 8 - t * 3.4, 33), roll = sv * h * 0.6 + (n1 * 0.34 + n2 * 0.17) * h * Math.sin(Math.min(1, v * 1.25) * Math.PI), d = roll - v * v * h * 1.7, up = h * (1 - (1 - v) ** 1.7) + n1 * h * 0.1 * v; A[k] = x + a.tx * d; A[k + 1] = y + up - 0.4; A[k + 2] = z + a.tz * d; const fy = 0.2 + v * 0.95, fl = n1 * 0.8 + n2 * 0.9, l = Math.hypot(1 - v * 0.6, fy, fl), sh = clamp(0.5 + v * 0.42 + n1 * 0.22 + n2 * 0.2, 0.34, 1); N[k] = (a.tx * (1 - v * 0.6) - a.tz * fl) / l; N[k + 1] = fy / l; N[k + 2] = (a.tz * (1 - v * 0.6) + a.tx * fl) / l; C[k] = sh * 0.93; C[k + 1] = sh * 0.965; C[k + 2] = Math.min(1, sh * 1.02 + 0.03); k += 3; }
    } this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }
  _puff(x, y, z, vx, vy, vz, life, s0, s1, a, drag = 1) { const c = G.camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z); if (d < s1 * 1.6 + 3) return; const k = 0.6 + Math.random() * 0.26; G.fx.add(0, x, y, z, vx, vy, vz, life, s0, s1, k * 0.93, k * 0.965, k * 1.02, a, drag, 0.03, (Math.random() - 0.5) * 0.7, y - s1); }
  _powder(dt) { // the cloud: rolling lumps at the foot, big billows on the wall, a plume that hangs in the air behind it
    const P = this.path, R = Math.random, g = this.grow, run = this.state === 'run' ? 1 : 0.3, at = (u, ds) => { const a = P.at(clamp(this.s + this._arm(u) + ds, 0, P.length), _p), o = u * this.w; return { x: a.x - a.tz * o, z: a.z + a.tx * o, tx: a.tx, tz: a.tz }; }, many = (n) => { const q = n * dt * g * run; return Math.floor(q) + (R() < q % 1 ? 1 : 0); }; const near = clamp(1.5 - this.gap / 90, 0, 1), U = () => { const u = R() * 2 - 1; return R() < near * 0.7 ? Math.sign(u) * (0.5 + 0.5 * R()) : u; };
    for (let i = many(180); i > 0; i--) { const u = U(), q = at(u, 2 + R() * 5), v = this.v * (0.85 + R() * 0.35), b = 2.2 + R() * 2.6; this._puff(q.x, G.world.heightAt(q.x, q.z) + 1 + R() * 2.5, q.z, q.tx * v + (R() - 0.5) * 5, 2 + R() * 4, q.tz * v + (R() - 0.5) * 5, 0.9 + R() * 0.8, b * 0.6, b * 1.7, 0.85, 0.8); }
    for (let i = many(150); i > 0; i--) { const u = U(), q = at(u, -2 - R() * 6), v = this.v * (0.8 + R() * 0.25), b = 5 + R() * 5; this._puff(q.x, G.world.heightAt(q.x, q.z) + 5 + R() * 11 * g, q.z, q.tx * v + (R() - 0.5) * 4, 2.5 + R() * 3.5, q.tz * v + (R() - 0.5) * 4, 1.7 + R() * 1.4, b * 0.65, b * 1.45, 0.75, 0.55); }
    for (let i = many(46); i > 0; i--) { const u = R() * 1.7 - 0.85, q = at(u, -8 - R() * 26), v = this.v * (0.3 + R() * 0.3), b = 9 + R() * 8; this._puff(q.x, G.world.heightAt(q.x, q.z) + 8 + R() * 14 * g, q.z, q.tx * v, 1.5 + R() * 2.5, q.tz * v, 3.4 + R() * 2, b * 0.7, b * 1.6, 0.42, 0.5); }
    for (let i = this.state === 'run' ? many(130) : 0; i > 0; i--) { const u = U(), q = at(u, 4), y = G.world.heightAt(q.x, q.z), v = this.v * (1.05 + R() * 0.5); G.fx.add(1, q.x, y + 1 + R() * 6, q.z, q.tx * v, 2 + R() * 7, q.tz * v, 0.8 + R() * 0.8, 0.06 + R() * 0.2, 0.06, 0.95, 0.97, 1, 1, 0.3, 1, 0, y); }
    const p = this.target, push = this.state === 'run' ? clamp(1.25 - this.gap / 62, 0, 1) : 0; if (push > 0) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), sp = Math.max(12, this.v) * 1.35; for (let i = many(150 * push); i > 0; i--) { const o = (R() - 0.5) * 16, b = 7 + R() * 12, x = p.x - s * b + c * o, z = p.z - c * b - s * o, y = G.world.heightAt(x, z); G.fx.add(R() < 0.3 ? 2 : 1, x, y + 0.2 + R() * 3.2, z, s * sp * (0.9 + R() * 0.35) + (p.vx || 0) * 0.2, 0.4 + R() * 1.2, c * sp * (0.9 + R() * 0.35) + (p.vz || 0) * 0.2, 0.9, 0.025 + R() * 0.05, 0.03, 0.95, 0.97, 1, 0.8, 0.15, 0.12, 0, y); } for (let i = many(26 * push); i > 0; i--) { const o = (R() < 0.5 ? -1 : 1) * (4 + R() * 11), b = 4 + R() * 16, x = p.x - s * b + c * o, z = p.z - c * b - s * o, y = G.world.heightAt(x, z); this._puff(x, y + 0.5 + R(), z, s * sp * 0.95, 0.8, c * sp * 0.95, 1.5, 0.8, 2.6 + R() * 1.5, 0.34 * push, 0.3); } }
  }
  update(dt) {
    if (dt <= 0 || this.state === 'gone') return; this.t += dt; const p = this.target; if (this.state === 'run') { this.grow = Math.min(1, this.grow + dt / 2.6); this.gap = this.ahead(p); this.lead = damp(this.lead, clamp(this.gap + 34, 38, 90), 0.8, dt); const pv = p.mode === 'ski' ? p.speed : 2; let want = this.mode === 'chase' ? clamp(pv + (this.gap - this.want) * 0.16, Math.min(17, 9 + this.t), 34) : 24; if (p.mode === 'down') want = 9; if (this.gap < 9 && p.mode === 'ski' && pv > 7) want = Math.min(want, pv - 0.5); this.v = damp(this.v, want * smooth(0, 2.4, this.t), 1.5, dt); this.s += this.v * dt; if (this.s > this.end) { this.state = 'settle'; this.t2 = 0; G.audio?.play?.('avalanche_end', { vol: 0.9 }); } }
    else { this.t2 += dt; this.v = damp(this.v, 0, 1.1, dt); this.s += this.v * dt; this.grow = Math.max(0.22, this.grow - dt * 0.2); this.gap = this.ahead(p); if (this.t2 > 9) { this.state = 'rest'; } }
    if (this.state !== 'rest') { this._shape(); this._powder(dt); } const near = clamp(1 - this.gap / 130, 0, 1); G.cam?.addShake?.(near * near * 0.9 * dt * (this.state === 'run' ? 1 : 0.3)); if (this.loop) { const a = this.path.at(clamp(this.s, 0, this.path.length), _p); this.loop.set?.({ vol: this.state === 'rest' ? 0 : 0.35 + near * 0.65, rate: 0.85 + this.v * 0.008, x: a.x, y: a.y, z: a.z }); }
  }
  get x() { return this.path.at(clamp(this.s, 0, this.path.length), _p).x; }
  get z() { return this.path.at(clamp(this.s, 0, this.path.length), _p).z; }
  get gone() { return this.state === 'gone'; }
  remove() { this.dispose(); }
  /** Did it get somebody? */
  caught(p) { return this.state === 'run' && this.t > 2.5 && this.ahead(p) < 0.5 && Math.abs(this.path.near(p.x, p.z, 260)?.side ?? 999) < this.w + 4; }
  dispose() { if (this.state === 'gone') return; this.state = 'gone'; G.scene.remove(this.mesh); this.geo.dispose(); this.mesh.material.dispose(); this.loop?.stop?.(); }
}
