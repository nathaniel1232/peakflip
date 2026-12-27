// Finds a way: along the streets, up with the lifts, down the pistes. The red line on the map comes from here.
import { G } from '../core/G.js';
import { ROADS, PISTES, LIFTS } from '../world/layout.js';

const STEP = 20, LINK = 62;
class Graph {
  constructor() {
    this.x = []; this.z = []; this.y = []; this.e = []; const H = (x, z) => G.world?.heightAt(x, z) ?? 0, grid = new Map(), key = (a, b) => a * 4096 + b, add = (x, z, line) => { const i = this.x.length; this.x.push(x); this.z.push(z); this.y.push(H(x, z)); this.e.push([]); const k = key(Math.floor((x + 2600) / LINK), Math.floor((z + 2600) / LINK)); (grid.get(k) || grid.set(k, []).get(k)).push(i); this.line[i] = line; return i; }; this.line = []; let n = 0;
    const link = (a, b, t, kind, up = 1) => { this.e[a].push(b, t, kind); if (up) this.e[b].push(a, t * up, kind); };
    for (const r of ROADS) { let was = -1; const L = r.path.length, m = Math.max(1, Math.round(L / STEP)), o = {}; for (let i = 0; i <= m; i++) { r.path.at(L * i / m, o); const a = add(o.x, o.z, n); if (was >= 0) link(was, a, L / m, 'road'); was = a; } n++; }
    for (const p of PISTES) { let was = -1; const L = p.path.length, m = Math.max(1, Math.round(L / STEP)), o = {}; for (let i = 0; i <= m; i++) { p.path.at(L * i / m, o); const a = add(o.x, o.z, n); if (was >= 0) link(was, a, L / m, 'piste', 8); was = a; } n++; }
    for (const l of LIFTS) { const a = add(l.a[0], l.a[1], n++), b = add(l.b[0], l.b[1], n++), L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]); link(a, b, L, 'lift', l.kind === 'funicular' || l.kind === 'cablecar' || l.kind === 'gondola' ? 1 : 0); }
    // short walks between lines that come close to each other
    for (let i = 0; i < this.x.length; i++) { const a = Math.floor((this.x[i] + 2600) / LINK), b = Math.floor((this.z[i] + 2600) / LINK); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of grid.get(key(a + u, b + v)) || []) { if (j <= i || this.line[i] === this.line[j]) continue; const d = Math.hypot(this.x[i] - this.x[j], this.z[i] - this.z[j]); if (d < LINK) link(i, j, d, 'walk'); } }
    this.n = this.x.length; this.g = new Float64Array(this.n); this.from = new Int32Array(this.n);
  }
  /** Seconds for one edge. */
  cost(a, b, len, kind, mode) {
    const up = this.y[b] - this.y[a], climb = Math.max(0, up); if (kind === 'lift') return mode === 'car' ? 1e6 : 22 + len / 9; if (mode === 'car') return kind === 'road' ? len / 14 : kind === 'walk' ? len / 3 + 20 : 1e5; if (mode === 'sled') return kind === 'road' ? len / 13 : len / 17 + climb * 0.02; if (kind === 'road') return len / (up < -0.4 ? 5.5 : 4.2) + climb * 0.25; if (kind === 'piste') return up <= 0.5 ? len / 15 : len / 2.2 + climb * 1.2; return len / (up < -1 ? 7 : 3) + climb * 1.1;
  }
  /** Points from a to b, or a straight line when there is nothing better. */
  path(ax, az, bx, bz, mode) {
    const n = this.n, g = this.g, from = this.from, ay = G.world.heightAt(ax, az), by = G.world.heightAt(bx, bz), direct = Math.hypot(bx - ax, bz - az), end = new Map(); if (direct < 40) return [[ax, az], [bx, bz]]; g.fill(Infinity); from.fill(-1); const heap = [], push = (i, f) => { let k = heap.length; heap.push([f, i]); while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let c = k * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return r; };
    const walk = (d, up) => d / (mode === 'car' ? 5 : up < -d * 0.08 && mode !== 'foot' ? 9 : 2.8) + Math.max(0, up) * 1.2, near = (x, z, m) => { const L = []; for (let i = 0; i < n; i++) { const d = Math.hypot(this.x[i] - x, this.z[i] - z); if (d < m) L.push([d, i]); } return L.sort((a, b) => a[0] - b[0]).slice(0, 26); }; let S = near(ax, az, 160); if (!S.length) S = near(ax, az, 900); let E = near(bx, bz, 120); if (!E.length) E = near(bx, bz, 900); for (const [d, i] of S) { g[i] = walk(d, this.y[i] - ay); push(i, g[i] + Math.hypot(this.x[i] - bx, this.z[i] - bz) / 17); } for (const [d, i] of E) end.set(i, walk(d, by - this.y[i]));
    let best = walk(direct, by - ay) * (direct > 160 ? 1.5 : 1), last = -1; while (heap.length) { const [f, i] = pop(); if (f >= best) break; const c = end.get(i); if (c !== undefined && g[i] + c < best) { best = g[i] + c; last = i; } const e = this.e[i]; for (let k = 0; k < e.length; k += 3) { const j = e[k], t = g[i] + this.cost(i, j, e[k + 1], e[k + 2], mode); if (t < g[j]) { g[j] = t; from[j] = i; push(j, t + Math.hypot(this.x[j] - bx, this.z[j] - bz) / 17); } } }
    const out = [[bx, bz]]; for (let i = last; i >= 0; i = from[i]) out.push([this.x[i], this.z[i]]); out.push([ax, az]); return out.reverse();
  }
}
class Nav {
  constructor() { this.list = []; this.line = null; this.t = 0; this.to = null; this.left = 0; }
  want(m) { this.list = this.list.filter((q) => q !== m); this.list.push(m); this.t = 0; } drop(m) { this.list = this.list.filter((q) => q !== m); this.t = 0; }
  /** Missions come before a place the player picked. */
  get target() { const L = this.list.filter((m) => !m.hidden && !(m.ref && (m.ref.removed || m.ref.gone))); for (let i = L.length - 1; i >= 0; i--) if (!L[i].way) return L[i]; return L[L.length - 1] || null; }
  get graph() { return this._g || (this._g = new Graph()); }
  update(raw, p) {
    this.t -= raw; if (this.t > 0) return; this.t = 0.5; const m = this.target; if (!m || !G.world) { this.line = this.to = null; return; } const o = m.ref || m, moved = !this.to || Math.hypot(this.to[0] - o.x, this.to[1] - o.z) > 25 || this.m !== m; this.m = m; const l = this.line; let off = 1e9, at = 0; if (l) for (let i = 0; i < l.length - 1; i++) { const [ax, az] = l[i], ex = l[i + 1][0] - ax, ez = l[i + 1][1] - az, q = ex * ex + ez * ez || 1, k = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.z - az) * ez) / q)), d = Math.hypot(ax + ex * k - p.x, az + ez * k - p.z); if (d < off) { off = d; at = i; } }
    if (moved || off > 34 || !l) { const v = p.vehicle, mode = p.mode === 'ride' && v ? (/snowmobile|groomer/.test(v.kind) ? 'sled' : 'car') : p.hasSkis ? 'ski' : 'foot'; this.line = this.graph.path(p.x, p.z, o.x, o.z, mode); this.to = [o.x, o.z]; at = 0; } else if (at > 0) this.line = l.slice(at); if (this.line) { this.line[0] = [p.x, p.z]; if (m.ref) this.line[this.line.length - 1] = [o.x, o.z]; let s = 0; for (let i = 1; i < this.line.length; i++) s += Math.hypot(this.line[i][0] - this.line[i - 1][0], this.line[i][1] - this.line[i - 1][1]); this.left = s; }
  }
}
export const nav = new Nav();
