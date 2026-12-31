// What you bump into and stand on around the player: house walls and roofs, fences and walls. Built when a tile comes near, removed when it is far away.
import { edgesNear } from './roads.js';
import { G } from '../core/G.js';
import { TILE, LINES, building, HEROES } from './data.js';
import { planOf, canEnter } from './plan.js';
import { CITY } from './layout.js';
import { SURF } from './heightfield.js';
import { RANGE } from './stream.js';

/** Walls and fences of the map that stand on a carriageway (a portal of the road below, a gate): they would stop all traffic. street-lines.js asks the same. */
export function acrossStreet(ax, az, bx, bz, y) {
  let hit = false; const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.6)); edgesNear((ax + bx) / 2, (az + bz) / 2, L / 2 + 6, (e) => {
    if (hit || !e.car) return; const r = Math.max(0.8, e.w / 2 - 0.45); for (let i = 0; i < e.x.length - 1 && !hit; i++) { const ex = e.x[i + 1] - e.x[i], ez = e.z[i + 1] - e.z[i], l2 = ex * ex + ez * ez || 1; for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, t = ((x - e.x[i]) * ex + (z - e.z[i]) * ez) / l2; if (t < 0 || t > 1 || Math.hypot(x - e.x[i] - ex * t, z - e.z[i] - ez * t) > r) continue; const h = e.y[i] + (e.y[i + 1] - e.y[i]) * t; if (y > h - 3 && y < h + 6) { hit = true; break; } } }
  }); return hit;
}
export class Solid {
  constructor(stream, world, physics) { this.stream = stream; this.world = world; this.physics = physics; this.tiles = new Map(); this.houses = new Map(); stream.on('dropPack', (p) => { for (const t of [...this.tiles.values()]) if (t.k === p.k) this._remove(t); }); this._n = 0; }
  /** Record of a house in the near tiles: { id, b, plan, walls: [colliders], roof: patch }. */
  house(id) { return this.houses.get(id) || null; }
  update(x, z) { let made = 0; for (const t of this.stream.tiles.values()) { const has = this.tiles.has(t.id); if (!has && t.d < RANGE.solid && this.world.packs[t.k] && made < 1) { this._add(t); made++; } else if (has && t.d > RANGE.solid + 120) this._remove(t); } for (const [id, t] of this.tiles) if (t.gone) this._remove(t); }
  addAll() { for (const t of this.stream.tiles.values()) if (!this.tiles.has(t.id) && t.d < RANGE.solid && this.world.packs[t.k]) this._add(t); }
  _add(t) {
    const p = this.world.packs[t.k], rec = { houses: [], cols: [] }; t.rec = rec; this.tiles.set(t.id, t);
    for (let i = p.bTile[t.n]; i < p.bTile[t.n + 1]; i++) { const id = t.k * 4096 + i; if (HEROES.has(id)) continue; const b = building(p, i), plan = planOf(b, p, CITY.plan), h = { id, b, plan, walls: [], roof: null, tile: t }; this.houses.set(id, h); rec.houses.push(h); this.close(h); }
    for (let q = 0; q < p.lType.length; q++) { const ty = LINES[p.lType[q]]; if (ty === 'powerline' || ty === 'pierpoly' || ty === 'cliff' || ty === 'pier' || ty === 'quay') continue; const a = p.lStart[q], b = p.lStart[q + 1], x0 = p.lPts[a * 2] / 5 + p.X0, z0 = p.lPts[a * 2 + 1] / 5 + p.Z0; if (x0 < t.x || x0 >= t.x + TILE || z0 < t.z || z0 >= t.z + TILE) continue; const h = ty === 'guard' ? 0.75 : ty === 'hedge' ? 1.4 : Math.max(0.6, p.lVal[q] / 10 || 1.1); for (let i = a; i < b - 1; i++) { const ax = p.lPts[i * 2] / 5 + p.X0, az = p.lPts[i * 2 + 1] / 5 + p.Z0, bx = p.lPts[i * 2 + 2] / 5 + p.X0, bz = p.lPts[i * 2 + 3] / 5 + p.Z0, L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue; const ya = this.world.baseAt(ax, az), yb = this.world.baseAt(bx, bz); if (acrossStreet(ax, az, bx, bz, (ya + yb) / 2)) continue; rec.cols.push(this.physics.addBox({ x: (ax + bx) / 2, z: (az + bz) / 2, y: (ya + yb) / 2 + h / 2 - 0.2, rot: Math.atan2(bx - ax, bz - az), hx: ty === 'hedge' ? 0.35 : ty === 'wall' || ty === 'retaining' ? 0.2 : 0.06, hy: h / 2 + 0.2 + Math.abs(ya - yb) / 2, hz: L / 2, tag: ty, thin: true })); } }
  }
  _remove(t) { this.tiles.delete(t.id); const r = t.rec; t.rec = null; if (!r) return; for (const h of r.houses) { G.rooms?.leave?.(h); this.open(h); this.houses.delete(h.id); } for (const c of r.cols) this.physics.remove(c); }
  /** Full walls and a roof to stand on. */
  close(h) {
    const { b, plan } = h; if (h.walls.length || plan.cls === 'canopy') { if (plan.cls === 'canopy' && !h.roof) h.roof = this._roof(h); return; } for (const e of plan.edges) if (e.L > 0.25 && !acrossStreet(b.x + e.ax, b.z + e.az, b.x + e.bx, b.z + e.bz, b.y + 0.5)) { const c = this.physics.addBox({ x: b.x + (e.ax + e.bx) / 2 - e.nx * 0.12, z: b.z + (e.az + e.bz) / 2 - e.nz * 0.12, y: b.y + plan.wh / 2 - 1, rot: Math.atan2(e.tx, e.tz), hx: 0.12, hy: plan.wh / 2 + 1, hz: e.L / 2, tag: 'wall', data: h }); h.walls.push(c); } h.roof = this._roof(h);
  }
  /** Takes the plain walls away because rooms.js puts up walls with doors. The roof stays until roof = true. */
  open(h, roof = true) { for (const c of h.walls) this.physics.remove(c); h.walls.length = 0; if (roof && h.roof) { this.world.removePatch(h.roof); h.roof = null; } }
  _roof(h) {
    const { b, plan } = h, v = b.v, tan = Math.tan(b.pitch * Math.PI / 180), R = b.roof ? b.rects.map(([cx, cz, hl, hw, yaw]) => [cx, cz, hl, hw, Math.cos(yaw), Math.sin(yaw)]) : []; let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (const p of v) { a = Math.min(a, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[0]); e = Math.max(e, p[1]); }
    return this.world.addPatch({ minX: b.x + a, maxX: b.x + d, minZ: b.z + c, maxZ: b.z + e, surface: b.roof ? SURF.ROCK : SURF.PAVE, flat: !b.roof, data: h, roof: true, height: (X, Z) => { const x = X - b.x, z = Z - b.z; let k = false; for (let i = 0, j = v.length - 1; i < v.length; j = i++) { const p = v[i], q = v[j]; if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) k = !k; } if (!k) return -Infinity; let y = 0.05; for (const r of R) { const dx = x - r[0], dz = z - r[1], u = Math.abs(dx * r[4] + dz * r[5]), w = Math.abs(dz * r[4] - dx * r[5]); if (u < r[2] && w < r[3]) y = Math.max(y, b.roof === 2 && r[2] >= r[3] ? Math.min(r[3] - w, r[2] - u) * tan : b.roof === 3 ? r[3] * tan * 0.5 : (r[3] - w) * tan); } return b.y + plan.wh + y; } });
  }
  /** Houses with their middle within r metres. */
  near(x, z, r, cb) { for (const h of this.houses.values()) { const dx = h.b.x - x, dz = h.b.z - z; if (dx * dx + dz * dz < r * r) cb(h); } }
}
export { canEnter };
