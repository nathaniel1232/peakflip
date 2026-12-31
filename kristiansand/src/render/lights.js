// A handful of real lights shared by the whole town. Everyone asks, the nearest and most important get one.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { damp } from '../core/math.js';
import { POLY } from './look.js';
import { U } from './globals.js';

const POINTS = 6, SPOTS = 3;
class Req { constructor(p, o) { this.pool = p; Object.assign(this, { x: 0, y: 0, z: 0, color: 0xffffff, intensity: 30, range: 12, priority: 1, spot: null, until: Infinity, on: true }, o); this.col = new THREE.Color(this.color); this.slot = null; } set(o) { Object.assign(this, o); if (o.color !== undefined) this.col.set(o.color); return this; } free() { this.dead = true; } }
export class Lights {
  constructor(scene) {
    this.list = []; this.slots = []; for (let i = 0; i < POINTS; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.position.set(0, -500, 0); if (!POLY) scene.add(l); this.slots.push({ l, spot: false, req: null, k: 0 }); }
    for (let i = 0; i < SPOTS; i++) { const l = new THREE.SpotLight(0xffffff, 0, 40, 0.5, 0.5, 2); l.position.set(0, -500, 0); if (!POLY) scene.add(l, l.target); this.slots.push({ l, spot: true, req: null, k: 0 }); }
  }
  /** See docs/ARCHITECTURE.md. intensity in candela like three.js: 30 lights a room, 300 is a headlight. */
  request(o) { const r = new Req(this, o); if (o.until !== undefined) r.until = G.time + o.until; this.list.push(r); return r; }
  update(dt, cam) {
    const L = this.list, c = cam.position; for (let i = L.length - 1; i >= 0; i--) { const r = L[i]; if (r.dead || G.time > r.until) { if (r.slot) r.slot.req = null; r.slot = null; L.splice(i, 1); continue; } const d = Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z); r.score = r.on && r.intensity > 0 ? r.priority * r.range / (r.range * 0.4 + d) * (d > r.range + 120 ? 0 : 1) * (r.slot ? 1.25 : 1) : 0; }
    for (const spot of [false, true]) { const n = spot ? SPOTS : POINTS, top = this._top || (this._top = []); top.length = 0; for (const r of L) if (!!r.spot === spot && r.score > 0.02) { let i = top.length; while (i > 0 && top[i - 1].score < r.score) i--; if (i < n) { top.splice(i, 0, r); if (top.length > n) top.length = n; } }
      for (const s of this.slots) if (s.spot === spot && s.req && !top.includes(s.req)) { s.k = damp(s.k, 0, 14, dt); if (s.k < 0.04) { s.req.slot = null; s.req = null; s.k = 0; } } for (const r of top) if (!r.slot) { const s = this.slots.find((q) => q.spot === spot && !q.req); if (s) { s.req = r; r.slot = s; s.k = r.until < Infinity ? 1 : 0; } } }
    for (const s of this.slots) { const r = s.req; if (!r) { if (s.l.intensity) { s.l.intensity = 0; s.l.position.y = -500; } continue; } if (r.score > 0.02) s.k = damp(s.k, 1, 9, dt); s.l.position.set(r.x, r.y, r.z); s.l.color.copy(r.col); s.l.intensity = r.intensity * s.k; s.l.distance = r.range; if (s.spot) { s.l.angle = r.spot.angle ?? 0.5; s.l.penumbra = r.spot.penumbra ?? 0.5; s.l.target.position.set(r.x + r.spot.dx, r.y + r.spot.dy, r.z + r.spot.dz); s.l.target.updateMatrixWorld(); } }
    if (POLY) this._flat(c);
  }
  /** Low poly look: the six that matter most, as plain numbers for the short shader. */
  _flat(c) {
    const T = this._few || (this._few = []); T.length = 0; for (const s of this.slots) { const l = s.l; if (l.intensity < 0.05) continue; s.w = l.intensity / (20 + l.position.distanceToSquared(c)); T.push(s); } if (T.length > 6) T.sort((a, b) => b.w - a.w); const n = U.uPLn.value = Math.min(6, T.length);
    for (let i = 0; i < n; i++) { const s = T[i], l = s.l, p = l.position, d = U.uPLd.value[i]; U.uPLp.value[i].set(p.x, p.y, p.z, 1 / (l.distance * l.distance)); U.uPLc.value[i].set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity); if (s.spot) { _d.copy(l.target.position).sub(p).normalize(); d.set(_d.x, _d.y, _d.z, Math.cos(l.angle)); } else d.set(0, -1, 0, -2); }
  }
}
const _d = new THREE.Vector3();
