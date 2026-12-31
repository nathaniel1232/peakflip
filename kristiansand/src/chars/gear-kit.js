// Small modelling kit for hand props, skis and poles: revolved, swept, lofted and extruded shapes with clean normals.
// Everything is in metres in the item's own frame. Used by gear.js at load time.
import { M } from './people-shader.js';

/** colour codes a vertex can carry: 0..2 = the item's c1, c2, c3, the rest are fixed (same order as PE_FIX in people-shader.js) */
export const FIX = { black: 0x1a1b1d, dark: 0x2c2e31, grey: 0x6b6f74, light: 0xb4b7ba, white: 0xe6e4de, steel: 0xb9bcc0, brass: 0xb08a4a, gold: 0xc79a3c, wood: 0x7a5230, walnut: 0x4a2c1a, bottle: 0x1c2e1a, amber: 0xc27a14, foam: 0xf0e8d6, orange: 0xd9601c, red: 0xa81e1e, foil: 0x9c7b3a, paper: 0xe9e2d0, cream: 0xd8ccb0, cash: 0x6f8f7c, ice: 0xcfdde4, green: 0x3f6b34, navy: 0x1d2b45, snow: 0xe4eaf2, pale: 0xd9c98a, wafer: 0xc98f4e };
export const COL = { a: 0, b: 1, c: 2, ...Object.fromEntries(Object.keys(FIX).map((k, i) => [k, i + 3])) };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nor = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V = { sub, cross, dot, nor };

export class Kit {
  /** q = detail level 0 (close) .. 2 (far) */
  constructor(q) { this.q = q; this.P = []; this.N = []; this.T = []; this.U = []; this.M = []; this.I = []; this.st = [M.plastic, 0, 1]; this.m = null; this.r = null; this.crease = 0.72; }
  n(full, min = 4) { return Math.max(min, Math.round(full * [1, 0.55, 0.3][this.q])); }
  /** current paint: material name, colour name, ambient light 0..1 */
  use(mat, col = 'a', ao = 1) { this.st = [M[mat], COL[col] ?? 0, ao]; return this; }
  /** current placement: translation, then rotation in degrees (x, y, z order YXZ), scale (number or [x, y, z]) */
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const D = Math.PI / 180, a = Math.cos(rx * D), b = Math.sin(rx * D), c = Math.cos(ry * D), d = Math.sin(ry * D), e = Math.cos(rz * D), f = Math.sin(rz * D), S = Array.isArray(s) ? s : [s, s, s]; // Ry * Rx * Rz
    this.m = [(c * e + d * b * f) * S[0], a * f * S[0], (-d * e + c * b * f) * S[0], (d * b * e - c * f) * S[1], a * e * S[1], (d * f + c * b * e) * S[1], d * a * S[2], -b * S[2], c * a * S[2], x, y, z]; return this;
  }
  home() { this.m = null; return this; }
  /** second placement on top of at(): shift by (-, py, pz), turn, move. No arguments = off */
  root(x, y, z, rx = 0, ry = 0, rz = 0, py = 0, pz = 0) { if (x === undefined) { this.r = null; return this; } const m = this.m; this.at(x, y, z, rx, ry, rz); this.r = this.m; this.r.push(py, pz); this.m = m; return this; }
  _p(p) { p = this._q(p); const m = this.r; if (!m) return p; const y = p[1] - m[12], z = p[2] - m[13]; return [m[0] * p[0] + m[3] * y + m[6] * z + m[9], m[1] * p[0] + m[4] * y + m[7] * z + m[10], m[2] * p[0] + m[5] * y + m[8] * z + m[11]]; }
  _q(p) { const m = this.m; return m ? [m[0] * p[0] + m[3] * p[1] + m[6] * p[2] + m[9], m[1] * p[0] + m[4] * p[1] + m[7] * p[2] + m[10], m[2] * p[0] + m[5] * p[1] + m[8] * p[2] + m[11]] : p; }
  /** points + faces (triangles or quads, counter clockwise from outside). Normals are smoothed below the crease angle. */
  mesh(pts, faces, { crease = this.crease, flip = false } = {}) {
    const m = this.m, det = m ? m[0] * (m[4] * m[8] - m[5] * m[7]) - m[3] * (m[1] * m[8] - m[2] * m[7]) + m[6] * (m[1] * m[5] - m[2] * m[4]) : 1; if (det < 0) flip = !flip; const P = pts.map((p) => this._p(p)), F = [], by = P.map(() => []);
    for (let f of faces) { if (flip) f = [...f].reverse(); const g = f.filter((v, i) => { const w = f[(i + 1) % f.length], a = P[v], b = P[w]; return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 1e-7; }); if (g.length < 3) continue; let n = [0, 0, 0]; for (let i = 1; i < g.length - 1; i++) { const c = cross(sub(P[g[i]], P[g[0]]), sub(P[g[i + 1]], P[g[0]])); n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]]; } const l = Math.hypot(...n); if (l < 1e-12) continue; const e = { v: g, n: [n[0] / l, n[1] / l, n[2] / l], a: l }; F.push(e); for (const v of g) by[v].push(e); }
    // weld points that share a place, so closed seams and poles are smooth
    const key = new Map(), same = P.map((p) => { const k = p.map((x) => Math.round(x * 2e5)).join(); let g = key.get(k); if (!g) key.set(k, g = []); return g; }); P.forEach((p, i) => same[i].push(...by[i]));
    const cache = new Map(), vert = (v, f) => { let x = 0, y = 0, z = 0; for (const g of same[v]) if (dot(g.n, f.n) > crease) { x += g.n[0] * g.a; y += g.n[1] * g.a; z += g.n[2] * g.a; } const n = nor([x, y, z]), p = P[v], ax = Math.abs(f.n[0]) > 0.62 ? 0 : Math.abs(f.n[1]) > 0.62 ? 1 : 2, k = v + ',' + ax + ',' + Math.round(n[0] * 60) + ',' + Math.round(n[1] * 60) + ',' + Math.round(n[2] * 60); let id = cache.get(k); if (id !== undefined) return id; id = this.P.length / 3; cache.set(k, id); this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); const t = ax === 0 ? [0, 0, 1] : [1, 0, 0]; this.T.push(...t); const uv = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]; this.U.push(((uv[0] + 4) / 1.024) % 1, ((uv[1] + 4) / 0.512) % 1); this.M.push(this.st[0], this.st[2], 0, this.st[1]); return id; };
    for (const f of F) { const id = f.v.map((v) => vert(v, f)); for (let i = 1; i < id.length - 1; i++) this.I.push(id[0], id[i], id[i + 1]); } return this;
  }
  /** rings of equal length, outside to the right when walking along the rings with the points going counter clockwise */
  loft(rings, { cap0 = true, cap1 = true, closed = true, crease } = {}) {
    const n = rings[0].length, P = rings.flat(), F = []; for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const k = (j + 1) % n, a = i * n; F.push([a + j, a + k, a + n + k, a + n + j]); }
    if (cap0) F.push(Array.from({ length: n }, (_, j) => n - 1 - j)); if (cap1) F.push(Array.from({ length: n }, (_, j) => (rings.length - 1) * n + j)); return this.mesh(P, F, { crease: crease ?? this.crease });
  }
  /** revolved profile [[radius, y], ...] from bottom to top */
  lathe(prof, seg = 20, { crease, sx = 1, sz = 1, min = 5, wob = null } = {}) { const n = this.n(seg, min); return this.loft(prof.map(([r, y], i) => Array.from({ length: n }, (_, j) => { const a = -j / n * Math.PI * 2, w = wob ? wob(a, i) : 1; return [Math.cos(a) * r * sx * w, y, Math.sin(a) * r * sz * w]; })), { cap0: prof[0][0] > 1e-5, cap1: prof[prof.length - 1][0] > 1e-5, crease }); }
  cyl(r0, r1, y0, y1, seg = 16, b = 0) { return b > 0 && this.q < 2 ? this.lathe([[Math.max(r0 - b, 1e-4), y0], [r0, y0 + b], [r1, y1 - b], [Math.max(r1 - b, 1e-4), y1]], seg) : this.lathe([[r0, y0], [r1, y1]], seg); }
  ball(rx, ry = rx, rz = rx, seg = 16) { const m = Math.max(4, Math.round(this.n(seg, 6) / 2)), p = []; for (let i = 0; i <= m; i++) { const a = -Math.PI / 2 + i / m * Math.PI; p.push([Math.cos(a) * rx, Math.sin(a) * ry]); } p[0][0] = p[m][0] = 0; return this.lathe(p, seg, { sz: rz / rx, min: 6 }); }
  /** box with chamfered edges, centred */
  box(w, h, d, b = 0.002) {
    if (this.q === 2 || b <= 0) { const x = w / 2, y = h / 2, z = d / 2; return this.mesh([[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [1, 2, 6, 5], [0, 4, 7, 3]]); }
    b = Math.min(b, w * 0.45, h * 0.45, d * 0.45); const E = [w / 2, h / 2, d / 2], P = [], id = {}; for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]; id[c + '_' + a] = P.length; P.push([0, 1, 2].map((i) => s[i] * (E[i] - (i === a ? 0 : b)))); }
    const F = [], q = (l) => { const c = [0, 0, 0]; for (const v of l) for (let i = 0; i < 3; i++) c[i] += P[v][i]; const n = cross(sub(P[l[1]], P[l[0]]), sub(P[l[2]], P[l[0]])); F.push(dot(n, c) < 0 ? l.reverse() : l); };
    for (let a = 0; a < 3; a++) for (const s of [0, 1]) { const u = 1 << ((a + 1) % 3), v = 1 << ((a + 2) % 3), c = s << a; q([c, c | u, c | u | v, c | v].map((k) => id[k + '_' + a])); } for (let a = 0; a < 3; a++) for (const c of [0, 1, 2, 3]) { const u = (a + 1) % 3, v = (a + 2) % 3, k = (c & 1 ? 1 << u : 0) | (c & 2 ? 1 << v : 0); q([id[k + '_' + u], id[k + '_' + v], id[(k | 1 << a) + '_' + v], id[(k | 1 << a) + '_' + u]]); } for (let c = 0; c < 8; c++) q([id[c + '_0'], id[c + '_1'], id[c + '_2']]); return this.mesh(P, F, { crease: 0.3 });
  }
  /** round or flat tube along points. r = number or (t) => [across, thick]; up = fixed side direction for flat straps */
  tube(path, r, seg = 8, { closed = false, steps = 6, up = null, cap = true, flat = false } = {}) {
    const n = path.length, m = Math.max(1, this.n(steps, 1)), C = []; const g = (i) => path[closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))]; for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < m; k++) { const t = k / m, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); C.push([0, 1, 2].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t))); } if (!closed) C.push(path[n - 1]); const s = flat ? 4 : this.n(seg, 4), N = C.length; let U = up; const R = [];
    for (let i = 0; i < N; i++) { const a = C[closed ? (i + N - 1) % N : Math.max(0, i - 1)], b = C[closed ? (i + 1) % N : Math.min(N - 1, i + 1)], t = nor(sub(b, a)); let u = U || (Math.abs(t[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]); const d = dot(u, t); u = nor([u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]); if (!up) U = u; const v = cross(t, u), z = typeof r === 'function' ? r(i / (closed ? N : N - 1)) : [r, r], ring = []; for (let j = 0; j < s; j++) { const e = -(j + (flat ? 0.5 : 0)) / s * Math.PI * 2, k = flat ? Math.SQRT2 : 1, c = Math.cos(e) * z[0] * k, w = Math.sin(e) * z[1] * k; ring.push([C[i][0] + u[0] * c + v[0] * w, C[i][1] + u[1] * c + v[1] * w, C[i][2] + u[2] * c + v[2] * w]); } R.push(ring); } if (closed) R.push(R[0]); return this.loft(R, { cap0: cap && !closed, cap1: cap && !closed });
  }
  /** outline [[z, y], ...] (side view, any winding) extruded to a thickness in x, edges bevelled by b */
  slab(poly, w, b = 0, x = 0) {
    let A = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; A += p[0] * q[1] - q[0] * p[1]; } const L = A > 0 ? poly : [...poly].reverse(), n = L.length, tri = ears(L); if (this.q === 2) b = 0; const inset = b > 0 ? L.map((p, i) => { const a = L[(i + n - 1) % n], c = L[(i + 1) % n], e = nor([p[0] - a[0], p[1] - a[1], 0]), f = nor([c[0] - p[0], c[1] - p[1], 0]), m = [-(e[1] + f[1]), e[0] + f[0]], l = Math.hypot(...m) || 1, k = Math.min(1.8, 1 / Math.max(0.45, (-m[0] * f[1] + m[1] * f[0]) / l)); return [p[0] + m[0] / l * b * k, p[1] + m[1] / l * b * k]; }) : L;
    const h = w / 2, P = [], F = [], add = (Q, X) => { const o = P.length; for (const p of Q) P.push([x + X, p[1], p[0]]); return o; }, s0 = add(inset, -h), s3 = add(inset, h), side = (a, c) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push([a + i, a + j, c + j, c + i].reverse()); } }; for (const [i, j, k] of tri) { F.push([s0 + i, s0 + j, s0 + k]); F.push([s3 + i, s3 + k, s3 + j]); } if (b > 0) { const s1 = add(L, -h + b), s2 = add(L, h - b); side(s0, s1); side(s1, s2); side(s2, s3); } else side(s0, s3); return this.mesh(P, F.map((f) => f.reverse()), { crease: 0.62, flip: true });
  }
}
/** ear clipping of a counter clockwise outline */
function ears(L) {
  const idx = L.map((_, i) => i), out = [], A = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 0; while (idx.length > 3 && guard++ < 900) { let done = false; for (let i = 0; i < idx.length; i++) { const p = idx[(i + idx.length - 1) % idx.length], q = idx[i], r = idx[(i + 1) % idx.length]; if (A(L[p], L[q], L[r]) <= 1e-12) continue; let ok = true; for (const k of idx) if (k !== p && k !== q && k !== r && A(L[p], L[q], L[k]) >= 0 && A(L[q], L[r], L[k]) >= 0 && A(L[r], L[p], L[k]) >= 0) { ok = false; break; } if (!ok) continue; out.push([p, q, r]); idx.splice(i, 1); done = true; break; } if (!done) break; } if (idx.length === 3) out.push([...idx]); return out;
}
/** smoothed closed outline through points, for organic side views */
export function smoothPoly(pts, k = 4) { const n = pts.length, out = []; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const t = j / k, a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n]; out.push([0, 1].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t))); } return out; }
