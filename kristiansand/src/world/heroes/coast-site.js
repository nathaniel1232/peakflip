// Base of the landmarks at the water: Site of centre-parts.js with furniture from furniture.js in one mesh, and a few shapes that several places need.
import { Site, THREE, G, SURF, WALL, ROOF, SK, SKIN, KIND, Arch, Kit, rect, slab, part, glaze, tuv, long, cross, many, PI, TAU, facade, flatPane, holdEdges } from './centre-parts.js';
import { FKit } from '../interior-kit.js';
import { roomMesh } from '../interior-mat.js';
import { F, SIZE, SOFT } from '../furniture.js';
import { Way } from '../decks.js';
import { GC } from '../data.js';
import { seaMat, pack } from './coast-models.js';
import { limitShadow } from '../../render/shadows.js';

export { THREE, G, SURF, WALL, ROOF, SK, SKIN, KIND, Arch, Kit, F, rect, slab, part, glaze, tuv, long, cross, many, PI, TAU, facade, flatPane, holdEdges, GC };
let SEA = null; const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
export class Place extends Site {
  /** Outside with ground of the city's own kinds (this.lay) and copies of small models (this.many). */
  async outside() { this.way = new Way(); this.copies = []; const g = await super.outside(); if (this.way.n) { const m = G.ground.mesh(this.way.done()); m.position.set(this.x, 0, this.z); m.name = 'ground'; g.add(m); } this.way = null; this.own = []; for (const [geo, list, cascade] of this.copies) { const m = this._copies(geo, list, cascade); this.own.push(m); (cascade < 3 ? this.fine : g).add(m); } this.copies.length = 0; return g; }
  /** Surface of the streets (class GC) between four local points [u, y, v]. */
  lay(a, b, c, d, cls) { const q = (p) => { const w = this.at(p[0], p[2], p[1]); return [w.x - this.x, w.y, w.z - this.z]; }; this.way.quad(q(a), q(b), q(c), q(d), cls); }
  layRect(u0, u1, v0, v1, y, cls, n = 1, m = 1) { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n, c = v0 + (v1 - v0) * j / m, d = v0 + (v1 - v0) * (j + 1) / m, Y = typeof y === 'function' ? y : () => y; this.lay([a, Y(a, c), c], [b, Y(b, c), c], [b, Y(b, d), d], [a, Y(a, d), d], cls); } }
  /** Copies of a Kit at [[u, y, v, yaw, scale, tint], ...], in one draw call. */
  copy(kit, list, cascade = 1) { if (list.length) this.copies.push([kit.isBufferGeometry ? kit : pack(kit), list, cascade]); }
  _copies(geo, list, cascade) { const c = new Float32Array(list.length * 4); geo.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 4)); const m = new THREE.InstancedMesh(geo, SEA ||= seaMat(), list.length); list.forEach((q, i) => { const p = this.at(q[0], q[2], q[1]); _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(_u, this.rot + (q[3] || 0)), _s.setScalar(q[4] || 1)); m.setMatrixAt(i, _m); _c.set(q[5] ?? 0xffffff); c.set([_c.r, _c.g, _c.b, q[6] || 0], i * 4); }); m.computeBoundingSphere(); m.receiveShadow = true; if (cascade < 3) limitShadow(m, cascade); else m.castShadow = true; return m; }
  /** Furniture and floors in one draw call: f(k) draws with F.thing(k, u, y, v, yaw, o). Things you can bump into get a box. */
  furn(i, f, cascade = 0) { const k = new FKit(12000); f(k); for (const t of k.things) { if (SOFT.has(t.n)) continue; const s = SIZE[t.n] || [0.5, 0.5, 0.8], o = t.o || {}; this.hit(t.x, t.z, t.y, o.w || s[0], Math.min(o.h || s[2], 2), o.d || s[1], t.yaw, { thin: true, tag: 'thing' }); } i.M.push(roomMesh(k.done(), cascade)); return k; }
  /** Flight of steps between two points in the middle of its width: drawn in S, held by a ramp. */
  flight(S, a, b, w, col = 0xa9a7a0, look = null, under = true) { const dy = b[1] - a[1], n = Math.max(1, Math.round(Math.abs(dy) / 0.17)), dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), ang = Math.atan2(dx, dz); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = a[1] + dy * (dy > 0 ? (i + 1) / n : i / n); look ? S.look(look) : S.stone(col); const base = under ? Math.min(a[1], b[1]) - 0.1 : y - 0.3; S.block(a[0] + dx * t, a[2] + dz * t, base, w, y - base, L / n + 0.01, ang); } this.ramp(a, b, w, SURF.FLOOR, 0.15); }
  /** Railing with posts and two bars along points [[u, y, v], ...]. */
  rail(S, P, { h = 1.05, col = 0x8f9497, solid = true, bars = 2, step = 1.6, t = 0.04 } = {}) { S.trim(col); for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / step)); for (let j = 0; j <= n; j++) { const q = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * j / n); S.block(q[0], q[2], q[1], t, h, t); } for (let k = 0; k < bars; k++) { const y = h - k * h / (bars + 0.2) * 0.9; S.strut([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], k ? t * 0.6 : t * 1.4, k ? t * 0.6 : t); } if (solid) this.hit((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, Math.min(a[1], b[1]), 0.08, h + Math.abs(b[1] - a[1]), L, Math.atan2(b[0] - a[0], b[2] - a[2]), { tag: 'rail', thin: true }); } }
}
