// What the way finder has to know about the street graph before it starts: which streets hang together, which are roundabouts, and where the sea is open.
import { G } from '../core/G.js';
import { NODES, EDGES, nearestRoad } from '../world/roads.js';
import { WORLD } from '../world/layout.js';

let N = null;
/** { main: cars get from every one of these edges to every other, walk: the same on foot, round: edges of roundabouts, nodes }. Made once, about 60 ms. */
export function net() {
  if (N) return N; if (!EDGES.length) return { main: new Set(), walk: new Set(), round: new Set(), nodes: NODES }; const n = NODES.length, low = new Int32Array(n), num = new Int32Array(n).fill(-1), comp = new Int32Array(n).fill(-1), size = [], it = new Int32Array(n), S = [], W = []; let c = 0;
  const step = (v, i) => { const e = NODES[v].e[i]; if (!e.car) return -1; if (e.a === v && e.one >= 0) return e.b; if (e.b === v && e.one <= 0) return e.a; return -1; };
  for (let s = 0; s < n; s++) { // Tarjan's strong components without recursion: a street you can enter but never leave is no goal for a car
    if (num[s] >= 0) continue; W.push(s); num[s] = low[s] = c++; S.push(s); comp[s] = -2; while (W.length) { const v = W[W.length - 1]; if (it[v] < NODES[v].e.length) { const w = step(v, it[v]++); if (w < 0) continue; if (num[w] < 0) { num[w] = low[w] = c++; S.push(w); comp[w] = -2; W.push(w); } else if (comp[w] === -2) low[v] = Math.min(low[v], num[w]); } else { W.pop(); if (W.length) { const u = W[W.length - 1]; low[u] = Math.min(low[u], low[v]); } if (low[v] === num[v]) { const id = size.length; let k = 0, w; do { w = S.pop(); comp[w] = id; k++; } while (w !== v); size.push(k); } } }
  }
  const big = size.indexOf(Math.max(...size)), main = new Set(EDGES.filter((e) => e.car && comp[e.a] === big && comp[e.b] === big));
  const up = new Int32Array(n).map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, on = (e) => e.cls !== 'motorway'; for (const e of EDGES) if (on(e)) up[root(e.a)] = root(e.b); const cnt = new Map(); for (const e of EDGES) if (on(e)) { const r = root(e.a); cnt.set(r, (cnt.get(r) || 0) + 1); } let wr = -1, wn = 0; for (const [r, k] of cnt) if (k > wn) { wn = k; wr = r; } const walk = new Set(EDGES.filter((e) => on(e) && root(e.a) === wr));
  // a roundabout: always take the leftmost one way street and you are back where you started
  const round = new Set(), dirOf = (e, end) => { const f = e.one > 0, i = f ? 0 : e.x.length - 1, j = f ? e.x.length - 1 : 0, s = f ? 1 : -1; return end ? Math.atan2(e.x[j] - e.x[j - s], e.z[j] - e.z[j - s]) : Math.atan2(e.x[i + s] - e.x[i], e.z[i + s] - e.z[i]); };
  for (const e0 of EDGES) { if (!e0.car || !e0.one || e0.len > 130 || round.has(e0)) continue; const L = [e0]; let e = e0, len = e0.len, ok = false; for (let i = 0; i < 14 && len < 330; i++) { const at = e.one > 0 ? e.b : e.a, h = dirOf(e, true); let b = null, bt = -0.75; for (const f of NODES[at].e) { if (!f.car || !f.one || f === e || (f.one > 0 ? f.a : f.b) !== at) continue; const d = dirOf(f, false) - h, t = Math.atan2(Math.sin(d), Math.cos(d)); if (t > bt) { bt = t; b = f; } } if (!b) break; if (b === e0) { ok = true; break; } if (L.includes(b)) break; L.push(b); e = b; len += b.len; } if (ok && len > 24) { let a = 0; for (const f of L) { a += Math.atan2(Math.sin(dirOf(f, true) - dirOf(f, false)), Math.cos(dirOf(f, true) - dirOf(f, false))); } if (L.length > 1 || a > 3) for (const f of L) round.add(f); } }
  return N = { main, walk, round, nodes: NODES };
}
/** The nearest point of the network from which everything can be reached: { x, z, edge } or null. */
export function snap(x, z, foot = false, max = 700) { const M = foot ? net().walk : net().main; for (const r of [60, 220, max]) { const q = nearestRoad(x, z, r, (e) => M.has(e)); if (q) return q; } return null; }

// ---- by boat: the coarse height map is a chart, 32 m to a square ----------------------------------------------------------------------------
const W = 513, C = 32, DEEP = -0.9; let g = null, from = null, stamp = null, tick = 0;
const cell = (x) => Math.max(0, Math.min(W - 1, Math.round((x + WORLD.half) / C))), sea = (F, i) => F[i] < DEEP;
/** Open water between two squares. */
function clear(F, a, b) { const ax = a % W, ay = (a / W) | 0, bx = b % W, by = (b / W) | 0, n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2 || 1; for (let i = 0; i <= n; i++) if (!sea(F, Math.round(ay + (by - ay) * i / n) * W + Math.round(ax + (bx - ax) * i / n))) return false; return true; }
/** [[x, z], ...] round the islands, or null when there is no way by water. */
export function boatWay(ax, az, bx, bz) {
  const F = G.world?.far; if (!F) return null; const near = (x, z) => { const i = cell(x), j = cell(z); for (let r = 0; r < 11; r++) { let b = -1, bd = 1e9; for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const p = i + u, q = j + v; if (p < 0 || q < 0 || p >= W || q >= W) continue; const k = q * W + p, d = u * u + v * v; if (sea(F, k) && d < bd) { bd = d; b = k; } } if (b >= 0) return b; } return -1; }, s = near(ax, az), e = near(bx, bz); if (s < 0 || e < 0) return null;
  g ||= new Float32Array(W * W); from ||= new Int32Array(W * W); stamp ||= new Uint32Array(W * W); tick++; const ex = e % W, ey = (e / W) | 0, H = (i) => Math.hypot((i % W) - ex, ((i / W) | 0) - ey), Q = [[H(s), s]]; g[s] = 0; from[s] = -1; stamp[s] = tick; let steps = 0, ok = s === e;
  const push = (f, i) => { let k = Q.length; Q.push([f, i]); while (k) { const p = (k - 1) >> 1; if (Q[p][0] <= Q[k][0]) break; [Q[p], Q[k]] = [Q[k], Q[p]]; k = p; } }, pop = () => { const r = Q[0], l = Q.pop(); if (Q.length) { Q[0] = l; let k = 0; for (;;) { let m = k * 2 + 1; if (m >= Q.length) break; if (m + 1 < Q.length && Q[m + 1][0] < Q[m][0]) m++; if (Q[k][0] <= Q[m][0]) break; [Q[m], Q[k]] = [Q[k], Q[m]]; k = m; } } return r; };
  while (Q.length && !ok && steps++ < 160000) { const [f, i] = pop(); if (f > g[i] + H(i) + 1e-3) continue; const x = i % W, y = (i / W) | 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { if (!u && !v) continue; const p = x + u, q = y + v; if (p < 0 || q < 0 || p >= W || q >= W) continue; const k = q * W + p; if (!sea(F, k)) continue; const shore = F[k] > -4 ? 1.6 : 1, d = g[i] + Math.hypot(u, v) * shore; if (stamp[k] === tick && d >= g[k] - 1e-4) continue; stamp[k] = tick; g[k] = d; from[k] = i; if (k === e) ok = true; push(d + H(k), k); } }
  if (!ok) return null; const L = []; for (let i = e; i >= 0; i = from[i]) L.push(i); L.reverse(); const out = [[ax, az]]; let a = 0; while (a < L.length - 1) { let b = Math.min(L.length - 1, a + 90); while (b > a + 1 && !clear(F, L[a], L[b])) b--; a = b; if (a < L.length - 1) out.push([(L[a] % W) * C - WORLD.half, ((L[a] / W) | 0) * C - WORLD.half]); } out.push([bx, bz]); return out;
}
