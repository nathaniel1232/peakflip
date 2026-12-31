// The ground around and under the school: the pit for the basement, the lower ground along the south side, paved places.
// The map has one level pad under the house. Here its heights are corrected, the ground mesh is cut out under the house and our own paving is laid in.
import { G } from '../../core/G.js';
import { HALF, PACK, NP, TILE, HN, GC, triHeight } from '../data.js';
import { groundMesh } from '../groundmesh.js';
import { smooth, clamp } from '../../core/math.js';
import * as P from './kkg-plan.js';

export const PK = 19, X0 = (PK % NP) * PACK - HALF, Z0 = ((PK / NP) | 0) * PACK - HALF; const { toLocal, toWorld, LINES } = P;
/** Lets the ground fall to the real lower level along the south side of the long wing. Runs once for every copy of the pack. */
export function shapePack(p) {
  if (p.k !== PK || p._kkg) return; p._kkg = p.H.slice(); const old = p._kkg, at = (u, v) => { const [x, z] = toWorld(u, v); return triHeight(old, HN, (x - X0) / 4, (z - Z0) / 4); };
  const [cx, cz] = toWorld(-73, -17), i0 = Math.floor((cx - 100 - X0) / 4), i1 = Math.ceil((cx + 100 - X0) / 4), j0 = Math.floor((cz - 80 - Z0) / 4), j1 = Math.ceil((cz + 80 - Z0) / 4);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const [u, v] = toLocal(X0 + i * 4, Z0 + j * 4); if (u < LINES.W0 - 1 || u > -54 || v < -12 || v > 7) continue; const low = at(u, 10) + 0.05, k = smooth(-12, -5, v) * smooth(-55, -66, u), o = j * HN + i; p.H[o] = old[o] + (Math.min(old[o], low) - old[o]) * k; }
}
/** Outline of what is dug out, a hand's breadth inside the walls, and paved places: polygons in world metres with their ground class. */
const rect = (u0, v0, u1, v1) => [[u0, v0], [u0, v1], [u1, v1], [u1, v0]].map(([u, v]) => toWorld(u, v)); // turns like the outlines of the map
const HOLES = [rect(LINES.W0 + 0.1, LINES.NV + 0.1, LINES.WX, -0.1), rect(LINES.WX - 0.05, LINES.KV + 0.1, -0.1, -0.1), rect(LINES.NU + 0.1, LINES.NN + 0.1, -0.1, LINES.KV + 0.15)];
export const PAVED = [];
/** Adds a paved rectangle (school frame) before the first tile arrives. */
export const pave = (cls, u0, v0, u1, v1) => PAVED.push({ cls, poly: rect(u0, v0, u1, v1) });

/** Takes convex polygons out of a ground mesh (Uint32 index, attributes in any typed array). */
function cutOut(geo, tx, tz, polys) {
  const pos = geo.attributes.position, idx = geo.index.array, box = polys.map((q) => { const xs = q.map((p) => p[0] - tx), zs = q.map((p) => p[1] - tz); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), p: q.map((p) => [p[0] - tx, p[1] - tz]) }; });
  for (const b of box) { let A = 0; b.p.forEach((p, i) => { const q = b.p[(i + 1) % b.p.length]; A += p[0] * q[1] - q[0] * p[1]; }); if (A < 0) b.p.reverse(); }
  const V = [], base = pos.count, out = [], X = (i) => (i < base ? pos.array[i * 3] : V[i - base].x), Z = (i) => (i < base ? pos.array[i * 3 + 2] : V[i - base].z);
  const mid = (a, b, t) => { V.push({ x: X(a) + (X(b) - X(a)) * t, z: Z(a) + (Z(b) - Z(a)) * t, a, b, t }); return base + V.length - 1; };
  const split = (poly, e0, e1) => { const nx = -(e1[1] - e0[1]), nz = e1[0] - e0[0], l = Math.hypot(nx, nz), D = poly.map((i) => ((X(i) - e0[0]) * nx + (Z(i) - e0[1]) * nz) / l), a = [], b = []; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; if (D[i] >= -1e-6) a.push(poly[i]); if (D[i] <= 1e-6) b.push(poly[i]); if ((D[i] > 1e-6 && D[j] < -1e-6) || (D[i] < -1e-6 && D[j] > 1e-6)) { const m = mid(poly[i], poly[j], D[i] / (D[i] - D[j])); a.push(m); b.push(m); } } return [a, b]; };
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; let L = [[a, b, c]], hit = false; const x0 = Math.min(X(a), X(b), X(c)), x1 = Math.max(X(a), X(b), X(c)), z0 = Math.min(Z(a), Z(b), Z(c)), z1 = Math.max(Z(a), Z(b), Z(c)); for (const q of box) { if (x1 < q.x0 || x0 > q.x1 || z1 < q.z0 || z0 > q.z1) continue; hit = true; const keep = []; for (let poly of L) { for (let i = 0; i < q.p.length && poly.length > 2; i++) { const [ins, outs] = split(poly, q.p[i], q.p[(i + 1) % q.p.length]); if (outs.length > 2) keep.push(outs); poly = ins; } } L = keep; } if (!hit) { out.push(a, b, c); continue; } for (const p of L) for (let i = 2; i < p.length; i++) out.push(p[0], p[i - 1], p[i]); }
  const n = base + V.length, src = (i) => { const w = [[i, 1]]; for (let q = 0; q < w.length;) { const [k, f] = w[q]; if (k < base) { q++; continue; } const m = V[k - base]; w.splice(q, 1, [m.a, f * (1 - m.t)], [m.b, f * m.t]); } return w; }, add = V.map((_, i) => src(base + i));
  const done = new Map(); for (const k of Object.keys(geo.attributes)) { const at = geo.attributes[k], arr = at.data ? at.data.array : at.array, st = at.data ? at.data.stride : at.itemSize; let na = done.get(arr); if (!na) { na = new arr.constructor(n * st); na.set(arr.subarray(0, base * st)); add.forEach((w, i) => { for (let q = 0; q < st; q++) { let s = 0; for (const [j, f] of w) s += arr[j * st + q] * f; if (k === 'aM') s = arr[w[0][0] * st + q]; na[(base + i) * st + q] = na instanceof Float32Array ? s : Math.round(s); } }); done.set(arr, na); } if (at.data) { if (at.data.array !== na) { at.data.array = na; at.data.count = n; at.data.needsUpdate = true; } } else { at.array = na; at.count = n; at.needsUpdate = true; } }
  geo.index.array = new Uint32Array(out); geo.index.count = out.length; geo.index.needsUpdate = true;
}
/** Adapts the ground of a tile that has just arrived: t.ground, G.world.maps. Returns the extra paving as a mesh or null. */
export function fitTile(t, extra = []) {
  const [cx, cz] = toWorld(-60, -90); if (t.k !== PK || Math.hypot(t.x + 128 - cx, t.z + 128 - cz) > 420) return null; const p = G.world.packs[PK], geo = t.ground?.geometry; if (!p || !geo) return null; shapePack(p);
  const pos = geo.attributes.position, a = pos.array, old = p._kkg; let moved = false; for (let i = 0; i < pos.count; i++) { const x = a[i * 3] + t.x, z = a[i * 3 + 2] + t.z, u = (x - X0) / 4, v = (z - Z0) / 4, d = triHeight(p.H, HN, u, v) - triHeight(old, HN, u, v); if (d < -1e-4) { a[i * 3 + 1] += d; moved = true; } }
  if (moved) { const nor = geo.attributes.normal, o = {}; for (let i = 0; i < pos.count; i++) { const [u, v] = toLocal(a[i * 3] + t.x, a[i * 3 + 2] + t.z); if (u < LINES.W0 - 8 || u > -40 || v < -20 || v > 12) continue; G.world.normalAt(a[i * 3] + t.x, a[i * 3 + 2] + t.z, o, 1.5); nor.array[i * 4] = o.nx * 32767; nor.array[i * 4 + 1] = o.ny * 32767; nor.array[i * 4 + 2] = o.nz * 32767; } nor.needsUpdate = true; pos.needsUpdate = true; }
  const near = (q) => q.some(([x, z]) => x > t.x - 80 && x < t.x + TILE + 80 && z > t.z - 80 && z < t.z + TILE + 80), pav = PAVED.filter((q) => near(q.poly)), hol = [...HOLES, ...extra].filter(near); cutOut(geo, t.x, t.z, [...hol, ...pav.map((q) => q.poly)]); geo.computeBoundingSphere();
  const map = G.world.maps[t.id]; if (map) for (const h of hol) { const E = h.map((q, i) => { const n = h[(i + 1) % h.length], l = Math.hypot(n[0] - q[0], n[1] - q[1]); return [q[0], q[1], (n[0] - q[0]) / l, (n[1] - q[1]) / l]; }), sg = Math.sign(h.reduce((s, q, i) => { const n = h[(i + 1) % h.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0)), xs = h.map((q) => q[0]), zs = h.map((q) => q[1]); for (let j = clamp(Math.floor((Math.min(...zs) - t.z) * 2), 0, 511); j <= clamp(Math.ceil((Math.max(...zs) - t.z) * 2), 0, 511); j++) for (let i = clamp(Math.floor((Math.min(...xs) - t.x) * 2), 0, 511); i <= clamp(Math.ceil((Math.max(...xs) - t.x) * 2), 0, 511); i++) { const x = t.x + (i + 0.5) / 2, z = t.z + (j + 0.5) / 2; let ok = true; for (const [ax, az, dx, dz] of E) if ((dx * (z - az) - dz * (x - ax)) * sg < 0.1) { ok = false; break; } if (ok) map[j * 512 + i] = GC.HOLE; } }
  if (!pav.length) return null; const n = pav.length, gTile = new Uint32Array(65).fill(n); gTile.fill(0, 0, t.n + 1); const pts = [], ring = [], start = [0], cls = []; for (const q of pav) { ring.push(cls.length); cls.push(q.cls); let A = 0; q.poly.forEach((s, i) => { const e = q.poly[(i + 1) % q.poly.length]; A += s[0] * e[1] - e[0] * s[1]; }); for (const [x, z] of A > 0 ? q.poly : [...q.poly].reverse()) pts.push((x - t.x) * 100, (z - t.z) * 100); start.push(pts.length / 2); } ring.push(cls.length);
  const g = groundMesh({ k: PK, H: p.H, cover: p.cover, gTile, gCls: cls, gRing: ring, gStart: start, gPts: pts }, t.n, 4); if (map) for (let i = 0; i < map.length; i++) if (g.map[i] && map[i] !== GC.HOLE) map[i] = g.map[i];
  // the curtain that groundMesh hangs around every tile is not wanted here: its vertices are the last ones
  let m = g.idx.length; const last = g.pos.length / 3 - 4 * 65 * 2; while (m >= 3 && g.idx[m - 1] >= last) m -= 3; g.idx = g.idx.slice(0, m); const mesh = G.ground.mesh(g); mesh.position.set(t.x, 0, t.z); mesh.name = 'kkg paving'; return mesh;
}
