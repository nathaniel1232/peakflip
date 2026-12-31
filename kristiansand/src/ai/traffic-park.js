// Cars that stand: on parking places the city knows (G.street.parking), else along quiet streets and in the car parks of the map. The same car stands in the same place all day, unless you took it.
import { G } from '../core/G.js';
import { arc, busy } from './traffic-net.js';
import { edgesNear, nearestRoad, along } from '../world/roads.js';
import { GC } from '../world/data.js';
import { rng, smooth } from '../core/math.js';

const KIND = ['lyn', 'lyn', 'lyn', 'furka', 'furka', 'furka', 'kombi', 'kombi', 'adler', 'adler', 'pickup', 'van', 'camper', 'vento'], NIGHT = (h) => 1 - 0.35 * smooth(7.5, 9.5, h) * (1 - smooth(15.5, 18, h)), DAY = (h) => 0.18 + 0.72 * smooth(7, 10, h) * (1 - smooth(17, 21, h)); // homes are full at night, car parks by day
/** Metres from a point to a collider, seen from above. */
const gap = (c, x, z) => { const X = x - c.x, Z = z - c.z; if (c.hx === undefined) return hyp(X, Z) - (c.r || 0); const k = Math.cos(c.rot || 0), s = Math.sin(c.rot || 0); return hyp(Math.max(0, Math.abs(X * k - Z * s) - c.hx), Math.max(0, Math.abs(X * s + Z * k) - c.hz)); };
/** The lane beside a painted place at the kerb: the drivers have to know that a car stands in it. */
const lane = (q) => { if (q._ln !== undefined) return q._ln; const n = nearestRoad(q.x, q.z, 8, (e) => e.car && busy(e), q.y ?? null); if (!n) return q._ln = null; const e = n.edge, dir = Math.sin(q.rot || 0) * n.tx + Math.cos(q.rot || 0) * n.tz > 0 ? 1 : -1, a = arc(e, dir); return q._ln = { arc: a, t: (dir > 0 ? n.s : e.len - n.s) - a.t0 }; };
const key = (x, z) => Math.round(x) * 40009 + Math.round(z), hyp = Math.hypot;
export class Parked {
  constructor(tr) { this.tr = tr; this.cars = new Map(); this.used = new Set(); this.t = 0; this.places = []; this.at = null; this.day = 0; this.max = 34; this.edges = new Map(); }
  update(dt, p) {
    if ((this.t -= dt) > 0) return; this.t = 0.5; if (G.day !== this.day) { this.day = G.day; this.used.clear(); } if (!this.at || hyp(p.x - this.at.x, p.z - this.at.z) > 45 || this.n !== (G.street?.parking?.length || 0)) { this.at = { x: p.x, z: p.z }; this.n = G.street?.parking?.length || 0; this.places = this.find(p.x, p.z); } const first = G.ai.crowd.first || G.time < 4 || this.fresh > 0; this.fresh--;
    for (const [k, v] of this.cars) { if (v.removed || v.driver || v.stolen || v.rail || !v.parked) { this.cars.delete(k); this.used.add(k); if (!v.removed) this._mark(v, false); continue; } if (hyp(v.x - p.x, v.z - p.z) > 190) { this._mark(v, false); this.cars.delete(k); G.vehicles.remove(v); } }
    if (G.ai.quiet) return; let n = 0; for (const q of this.places) { if (this.cars.size >= this.max) break; if (this.cars.has(q.k) || this.used.has(q.k)) continue; const d = hyp(q.x - p.x, q.z - p.z); if (d > 150) continue; const r = rng(q.k + G.day * 13); if (r() > (q.fill ?? (q.lot ? DAY(G.tod) : 0.62 * NIGHT(G.tod)))) { this.used.add(q.k); continue; } const y = q.y ?? G.world.baseAt?.(q.x, q.z) ?? 0; if (!first && (d < 30 || !G.ai.crowd.hidden(q.x, y, q.z, 75))) continue; if (!this._free(q, y)) { this.used.add(q.k); continue; } const v = G.vehicles.spawn(KIND[Math.floor(r() * KIND.length)], q.x, q.z, q.rot + (r() < (q.lot ? 0.3 : 0) ? Math.PI : 0), { parked: true, locked: r() < 0.6, y: y + 0.6, snow: 0, frost: 0, plate: 1 + Math.floor(r() * 23) }); if (!v) break; v.spot = q.k; v.place = q; this.cars.set(q.k, v); if (q.arc) this._mark(v, true); if (++n >= (first ? 40 : 2)) break; }
  }
  /** Tells the drivers that something stands at the kerb. */
  _mark(v, on) { const q = v.place; if (!q?.arc) return; const a = q.arc; if (on) (a.park ||= []).push(v._pk = [q.t - v.hl, q.t + v.hl]); else if (a.park) { const i = a.park.indexOf(v._pk); if (i >= 0) a.park.splice(i, 1); if (!a.park.length) a.park = null; } }
  _free(q, y) { let ok = true; G.physics.actorsNear(q.x, q.z, 2.6, () => { ok = false; }); if (ok) G.physics.near(q.x, q.z, 3.2, (c) => { if (ok && c.y + c.hy > y + 0.35 && c.y - c.hy < y + 1.4) for (const o of [-1.7, 0, 1.7]) if (gap(c, q.x + Math.sin(q.rot) * o, q.z + Math.cos(q.rot) * o) < 0.85) ok = false; }); return ok; } // near gives all of the grid cell: without the distance every house wall round the corner would forbid the place
  /** Places within reach, nearest first. */
  find(x, z) {
    const L = [], S = G.street?.parking; if (S) for (const q of S) { if (hyp(q.x - x, q.z - z) < 210) L.push({ x: q.x, y: q.y, z: q.z, rot: q.rot ?? 0, k: key(q.x, q.z), fill: q.fill, lot: q.kind === 'bay', ...(q.kind === 'kerb' ? lane(q) : null) }); } edgesNear(x, z, 190, (e) => { for (const q of this.kerb(e)) if (hyp(q.x - x, q.z - z) < 200) L.push(q); }); if (!S?.length) this.lots(x, z, L); return L.sort((a, b) => hyp(a.x - x, a.z - z) - hyp(b.x - x, b.z - z));
  }
  /** Kerbs: one side of quiet streets, clear of junctions, drives and crossings. */
  kerb(e) {
    let L = this.edges.get(e.i); if (L) return L; this.edges.set(e.i, L = []); if (!busy(e) || !['residential', 'unclassified', 'living_street'].includes(e.cls) || e.w < 5 || e.len < 42 || e.speed > 40 || e.flag & 12) return L; const r = rng(e.i * 7919 + 3); if (r() > 0.5) return L; const dir = e.one || (r() < 0.5 ? 1 : -1), a = arc(e, dir), o = e.w / 2 - (e.walk ? 0.85 : 0.45), P = {}; for (let t = 15; t < e.len - 15; t += 6.6 + r() * 5) { if (r() < 0.45) continue; const s = dir > 0 ? t : e.len - t; along(e, s, P); if (a.zeb?.some((q) => Math.abs(q.t + a.t0 - t) < 7)) continue; const tx = P.tx * dir, tz = P.tz * dir, x = P.x - tz * o, z = P.z + tx * o; L.push({ x, y: P.y, z, rot: Math.atan2(tx, tz), k: key(x, z), fill: 0.7, arc: a, t: t - a.t0 }); } return L;
  }
  /** Car parks of the map without painted places: rows on the grey ground. */
  lots(x, z, L) { const W = G.world; if (!W.classAt || GC.PARK === undefined) return; const s = 2.75, x0 = Math.round((x - 120) / s) * s, z0 = Math.round((z - 120) / 11) * 11; for (let j = 0; j < 22; j++) for (const [dz, rot] of [[-2.7, 0], [2.7, Math.PI]]) for (let i = 0; i < 87; i++) { const X = x0 + i * s, Z = z0 + j * 11 + dz; if (i % 12 === 0 || W.classAt(X, Z) !== GC.PARK) continue; let ok = true; for (const [a, b] of [[1.2, 2.4], [-1.2, 2.4], [1.2, -2.4], [-1.2, -2.4], [0, rot ? 5 : -5]]) if (W.classAt(X + a, Z + b) !== GC.PARK) { ok = false; break; } if (ok) L.push({ x: X, z: Z, rot, k: key(X, Z), lot: true }); } }
  clear() { for (const v of this.cars.values()) { this._mark(v, false); if (!v.removed) G.vehicles.remove(v); } this.cars.clear(); this.at = null; }
}
