// A small modelling kit for street furniture: a Mold builds one object out of boxes, turned shapes, tubes and outlines.
// Every vertex carries its colour, kind of surface, roughness and detail class, so that all things in the street share one material (street-mat.js).
import * as THREE from 'three';
import { TAU, clamp, hash2 } from '../core/math.js';

/** Kinds of surface, numbers used by the shader in street-mat.js. */
export const K = { paint: 0, wood: 1, stone: 2, metal: 3, print: 4, glow: 5, cloth: 6, leaf: 7, concrete: 8, glass: 9, rust: 10, cell: 11, text: 12, signal: 13, water: 14, flag: 15, net: 16, wall: 17, plank: 18 };
const LOOK = { paint: [0.5, 0], wood: [0.8, 0], stone: [0.8, 0], metal: [0.42, 1], print: [0.5, 0], glow: [0.4, 0], cloth: [0.95, 0], leaf: [0.85, 0], concrete: [0.85, 0], glass: [0.06, 0], rust: [0.8, 0.4], cell: [0.45, 0], text: [0.45, 0], signal: [0.3, 0], water: [0.05, 0], flag: [0.9, 0], net: [0.6, 0], wall: [0.9, 0], plank: [0.75, 0] };
const UVR = 16;
const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export class Mold {
  constructor() { this.P = []; this.N = []; this.C = []; this.Q = []; this.U = []; this.I = [[], [], []]; this.st = { c: [200, 200, 200], k: 0, r: 150, m: 0, e: 0, l: 0, t: 0 }; this.mt = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; this.stack = []; this.solid = []; }
  /** Current look. c: colour, k: kind, r: roughness, m: metalness, e: extra 0..1, t: takes the colour of the copy, l: 0 big parts, 1 medium, 2 small parts */
  s(c, k = 'paint', o = {}) { const st = this.st, D = LOOK[k] || LOOK.paint; if (c !== null && c !== undefined) st.c = hex(c); st.k = K[k] ?? 0; st.r = Math.round((o.r ?? D[0]) * 255); st.m = Math.round((o.m ?? D[1]) * 255); st.e = Math.round((o.e ?? 0) * 255); st.t = o.t ? 1 : 0; if (o.l !== undefined) st.l = o.l; return this; }
  lod(l) { this.st.l = l; return this; }
  /** Push a transform; everything until up() is relative to it. */
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sc = 1) {
    this.stack.push(this.mt); const c1 = Math.cos(ry), s1 = Math.sin(ry), c2 = Math.cos(rx), s2 = Math.sin(rx), c3 = Math.cos(rz), s3 = Math.sin(rz); // Y * X * Z
    const r = [c1 * c3 + s1 * s2 * s3, -c1 * s3 + s1 * s2 * c3, s1 * c2, c2 * s3, c2 * c3, -s2, -s1 * c3 + c1 * s2 * s3, s1 * s3 + c1 * s2 * c3, c1 * c2].map((v) => v * sc), m = this.mt, o = new Array(12); for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) o[i * 3 + j] = m[i * 3] * r[j] + m[i * 3 + 1] * r[3 + j] + m[i * 3 + 2] * r[6 + j]; o[9 + i] = m[i * 3] * x + m[i * 3 + 1] * y + m[i * 3 + 2] * z + m[9 + i]; } this.mt = o; return this;
  }
  up() { this.mt = this.stack.pop(); return this; }
  v(x, y, z, nx, ny, nz, u = 0, v = 0) {
    const m = this.mt, st = this.st; let a = m[0] * nx + m[1] * ny + m[2] * nz, b = m[3] * nx + m[4] * ny + m[5] * nz, c = m[6] * nx + m[7] * ny + m[8] * nz; const l = Math.hypot(a, b, c) || 1; this.P.push(m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]); this.N.push(a / l, b / l, c / l); this.C.push(st.c[0], st.c[1], st.c[2], st.k); this.Q.push(st.r, st.m, st.e, st.t); this.U.push(u, v); return this.P.length / 3 - 1;
  }
  t(a, b, c) { this.I[this.st.l].push(a, b, c); }
  /** Flat face from corner points in order (counter-clockwise seen from outside). uv in metres unless given. */
  face(pts, uv = null, o = 0) { const n = unit(cross(sub(pts[1], pts[0]), sub(pts[pts.length - 1], pts[0]))), ax = unit(sub(pts[1], pts[0])), ay = cross(n, ax), i = pts.map((p, k) => { const d = sub(p, pts[0]); return uv ? this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[k][0], uv[k][1]) : this.v(p[0], p[1], p[2], n[0], n[1], n[2], d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2] + o, d[0] * ay[0] + d[1] * ay[1] + d[2] * ay[2] + o * 0.37); }); for (let k = 1; k < i.length - 1; k++) this.t(i[0], i[k], i[k + 1]); return this; }

  /** Box around a centre. o: b bevel, ry rx rz, tx/tz scale of the top, skip 'b' bottom / 't' top, long: grain axis is always the longest side */
  box(w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const turn = o.ry || o.rx || o.rz; if (turn) { this.at(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); x = y = z = 0; } const X = w / 2, Y = h / 2, Z = d / 2, b = Math.min(o.b ?? 0, X * 0.9, Y * 0.9, Z * 0.9), kx = o.tx ?? 1, kz = o.tz ?? 1, skip = o.skip || '', big = Math.max(w, h, d), sh = (Math.abs(x * 3.1 + y * 5.7 + z * 7.3) % 5) - 2.5;
    // corners: 8 x 3 points, one per adjacent face
    const pt = (sx, sy, sz, f) => { const tk = sy > 0 ? kx : 1, tz = sy > 0 ? kz : 1; return [x + (sx * (X - (f === 0 ? 0 : b))) * tk, y + sy * (Y - (f === 1 ? 0 : b)), z + (sz * (Z - (f === 2 ? 0 : b))) * tz]; }, uv = (p, f) => { const a = p[0] - x, c = p[1] - y, e = p[2] - z; const q = f === 0 ? [e, c, d, h] : f === 1 ? [a, e, w, d] : [a, c, w, h]; return q[2] >= q[3] && big > 0 ? [q[1] + sh, q[0] + sh * 1.7] : [q[0] + sh, q[1] + sh * 1.7]; };
    const V = {}, get = (sx, sy, sz, f) => { const k = `${sx}${sy}${sz}${f}`; if (V[k] === undefined) { const p = pt(sx, sy, sz, f), n = [f === 0 ? sx : 0, f === 1 ? sy : 0, f === 2 ? sz : 0], q = uv(p, f); if (kx !== 1 && f === 0) n[1] = (1 - kx) * w / 2 / h; if (kz !== 1 && f === 2) n[1] = (1 - kz) * d / 2 / h; V[k] = this.v(p[0], p[1], p[2], n[0], n[1], n[2], q[0], q[1]); } return V[k]; }, quad = (a, c, e, g) => { this.t(a, c, e); this.t(a, e, g); };
    for (const s of [-1, 1]) { const A = [-s, s];
      { const [m, n] = A; quad(get(s, -1, n, 0), get(s, -1, m, 0), get(s, 1, m, 0), get(s, 1, n, 0)); }
      { const [m, n] = A; quad(get(m, -1, s, 2), get(n, -1, s, 2), get(n, 1, s, 2), get(m, 1, s, 2)); }
      if (!(s < 0 ? skip.includes('b') : skip.includes('t'))) { quad(get(-1, s, s, 1), get(1, s, s, 1), get(1, s, -s, 1), get(-1, s, -s, 1)); } }
    if (b > 0) { // bevel strips and corners share the face vertices, which gives soft edges for nothing
      const e = (a, c, p, q) => { this.t(a, c, p); this.t(a, p, q); }; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const f = sx * sz > 0; const a = get(sx, -1, sz, 0), c = get(sx, -1, sz, 2), p = get(sx, 1, sz, 2), q = get(sx, 1, sz, 0); if (f) e(c, a, q, p); else e(a, c, p, q); }
      for (const sy of [-1, 1]) { if (sy < 0 && skip.includes('b')) continue; for (const s of [-1, 1]) { { const a = get(s, sy, -1, 0), c = get(s, sy, 1, 0), p = get(s, sy, 1, 1), q = get(s, sy, -1, 1); if (s * sy > 0) e(c, a, q, p); else e(a, c, p, q); } { const a = get(-1, sy, s, 2), c = get(1, sy, s, 2), p = get(1, sy, s, 1), q = get(-1, sy, s, 1); if (s * sy > 0) e(a, c, p, q); else e(c, a, q, p); } } for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = get(sx, sy, sz, 0), c = get(sx, sy, sz, 1), p = get(sx, sy, sz, 2); if (sx * sy * sz > 0) this.t(a, c, p); else this.t(a, p, c); } }
    }
    if (turn) this.up(); return this;
  }
  /** Turned shape: pts [[radius, y], ...] from bottom to top. Creases where the outline bends sharply. */
  lathe(pts, x = 0, y = 0, z = 0, o = {}) {
    const n = o.n ?? 12, arc = o.arc ?? TAU, a0 = o.a0 ?? 0, full = arc > TAU - 1e-3; let prev = null, len = 0; for (let k = 0; k < pts.length - 1; k++) {
      const [r0, y0] = pts[k], [r1, y1] = pts[k + 1], dl = Math.hypot(r1 - r0, y1 - y0) || 1e-6, nr = (y1 - y0) / dl, ny = -(r1 - r0) / dl; const nx = k + 2 < pts.length ? (() => { const [r2, y2] = pts[k + 2], d2 = Math.hypot(r2 - r1, y2 - y1) || 1e-6; return [(y2 - y1) / d2, -(r2 - r1) / d2]; })() : null; const smoothNext = nx && nr * nx[0] + ny * nx[1] > (o.crease ?? 0.72), N1 = smoothNext ? unit([nr + nx[0], ny + nx[1], 0]) : [nr, ny], row = (r, yy, q, vv) => { const out = []; for (let i = 0; i <= n; i++) { const a = a0 + arc * i / n, s = Math.sin(a), c = Math.cos(a); out.push(this.v(x + s * r, y + yy, z + c * r, s * q[0], q[1], c * q[0], (i / n) * arc * Math.max(r, 0.02), vv)); } return out; };
      const A = prev || row(r0, y0, [nr, ny], len); len += dl; const B = row(r1, y1, N1, len); for (let i = 0; i < n; i++) { if (r0 > 1e-5) { this.t(A[i], A[i + 1], B[i + 1]); } if (r1 > 1e-5) this.t(A[i], B[i + 1], B[i]); } prev = smoothNext ? B : null;
    } void full; return this;
  }
  /** Upright cylinder or cone from y to y + h. o: n sides, caps 'tb' */
  cyl(r0, r1, h, x = 0, y = 0, z = 0, o = {}) { const turn = o.rx || o.rz || o.ry; if (turn) { this.at(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); x = y = z = 0; } const c = o.caps ?? 't', p = []; if (c.includes('b')) p.push([0, 0]); p.push([r0, 0], [r1, h]); if (c.includes('t') && r1 > 1e-4) p.push([0, h]); this.lathe(p, x, y, z, { n: o.n ?? 8, crease: 0.9 }); if (turn) this.up(); return this; }
  ball(r, x = 0, y = 0, z = 0, o = {}) {
    if (o.lump) { const n = o.n ?? 12, m = o.m ?? 8, id = [], sd = (o.seed || 0) * 7.7, R = (a, b) => 1 + o.lump * 2 * (hashN(Math.sin(a) * Math.cos(b) * 2.6 + sd, Math.cos(a) * Math.cos(b) * 2.6 + Math.sin(b) * 3.1 + sd) - 0.5) + o.lump * (hashN(Math.sin(a) * Math.cos(b) * 7 + sd, Math.cos(a) * Math.cos(b) * 7 + Math.sin(b) * 8) - 0.5), P = (a, b) => { const q = r * R(a, b), c = Math.cos(b); return [Math.sin(a) * c * q, Math.sin(b) * q * (o.sy ?? 1), Math.cos(a) * c * q]; }; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * TAU, b = clamp((j / m - 0.5) * Math.PI, -1.55, 1.55), p = P(a, b), u = sub(P(a + 0.08, b), P(a - 0.08, b)), v = sub(P(a, Math.min(1.56, b + 0.08)), P(a, Math.max(-1.56, b - 0.08))), q = unit(cross(u, v)); id.push(this.v(x + p[0], y + p[1], z + p[2], q[0], q[1], q[2], a, b)); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; this.t(id[a], id[a + 1], id[a + n + 2]); this.t(id[a], id[a + n + 2], id[a + n + 1]); } return this; }
    const m = o.m ?? 6, p = [], t0 = o.half ? 0 : -Math.PI / 2; for (let i = 0; i <= m; i++) { const a = t0 + (Math.PI / 2 - t0) * i / m; p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * (o.sy ?? 1)]); } return this.lathe(p, x, y, z, { n: o.n ?? 10, crease: -1 }); }
  /** Round bar through points. o: n sides, r1 radius at the end, closed */
  tube(pts, r, o = {}) {
    const n = o.n ?? 6, m = pts.length, closed = !!o.closed, r1 = o.r1 ?? r; let up = [0, 1, 0], prev = null, first = null, len = 0; for (let k = 0; k < m + (closed ? 1 : 0); k++) { const i = k % m, a = pts[closed ? (i + m - 1) % m : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % m : Math.min(m - 1, i + 1)], d = unit(sub(b, a)); if (Math.abs(d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) > 0.95) up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const s = unit(cross(d, up)), q = cross(s, d); up = q; const R = r + (r1 - r) * k / Math.max(1, m - 1), row = [], p = pts[i]; if (k) len += Math.hypot(...sub(p, pts[(i + m - 1) % m])); for (let j = 0; j <= n; j++) { const t = TAU * j / n, c = Math.cos(t), e = Math.sin(t), nx = s[0] * c + q[0] * e, ny = s[1] * c + q[1] * e, nz = s[2] * c + q[2] * e; row.push(this.v(p[0] + nx * R, p[1] + ny * R, p[2] + nz * R, nx, ny, nz, t * R, len)); } if (prev) for (let j = 0; j < n; j++) { this.t(prev[j], prev[j + 1], row[j + 1]); this.t(prev[j], row[j + 1], row[j]); } else first = row; prev = row; }
    if (!closed && o.caps !== false && n > 3) { for (const [row, p, w] of [[first, pts[0], -1], [prev, pts[m - 1], 1]]) { const d = unit(w < 0 ? sub(pts[0], pts[1]) : sub(pts[m - 1], pts[m - 2])), c = this.v(p[0], p[1], p[2], d[0], d[1], d[2]), q = row.map((i) => { const o2 = i * 3; void o2; return i; }); for (let j = 0; j < n; j++) if (w > 0) this.t(c, q[j], q[j + 1]); else this.t(c, q[j + 1], q[j]); } } return this;
  }
  /** Straight bar between two points. */
  bar(a, b, r, o = {}) { return this.tube([a, b], r, { n: 6, caps: false, ...o }); }
  /** Flat outline [[x, y], ...] (counter-clockwise) pushed out along z from -d/2 to d/2. holes are not supported. */
  prism(out, d, x = 0, y = 0, z = 0, o = {}) {
    const tris = o.fan ? null : THREE.ShapeUtils.triangulateShape(out.map((p) => new THREE.Vector2(p[0], p[1])), []), Z = d / 2, F = out.map((p) => this.v(x + p[0], y + p[1], z + Z, 0, 0, 1, p[0], p[1])), B = out.map((p) => this.v(x + p[0], y + p[1], z - Z, 0, 0, -1, p[0], p[1])); if (tris) for (const t of tris) { this.t(F[t[0]], F[t[1]], F[t[2]]); this.t(B[t[0]], B[t[2]], B[t[1]]); } else for (let i = 1; i < out.length - 1; i++) { this.t(F[0], F[i], F[i + 1]); this.t(B[0], B[i + 1], B[i]); }
    let len = 0; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, p = this.v(x + a[0], y + a[1], z + Z, nx, ny, 0, len, d), q = this.v(x + a[0], y + a[1], z - Z, nx, ny, 0, len, 0), r = this.v(x + b[0], y + b[1], z - Z, nx, ny, 0, len + l, 0), s = this.v(x + b[0], y + b[1], z + Z, nx, ny, 0, len + l, d); this.t(p, q, r); this.t(p, r, s); len += l; } return this;
  }
  /** Printed panel facing +z, centre x y z. rect = [u0, v0, u1, v1] in the atlas (v up). back: also printed on the back */
  panel(w, h, rect, x = 0, y = 0, z = 0, o = {}) { const old = { ...this.st, c: this.st.c }; this.s(0xffffff, 'print', { r: o.r ?? 0.5, e: o.e ?? 0, l: o.l }); this.at(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); const [a, b, c, d] = rect, X = w / 2, Y = h / 2; this.face([[-X, -Y, 0], [X, -Y, 0], [X, Y, 0], [-X, Y, 0]], [[a, b], [c, b], [c, d], [a, d]]); if (o.back) { const r2 = o.back === true ? rect : o.back, [e, f, g, i] = r2, q = -(o.gap ?? 0.012); this.face([[X, -Y, q], [-X, -Y, q], [-X, Y, q], [X, Y, q]], [[e, f], [g, f], [g, i], [e, i]]); } this.up(); this.st = old; return this; }
  /** Copy of another mold at a place. */
  add(m, x = 0, y = 0, z = 0, ry = 0, sc = 1) { this.at(x, y, z, ry, 0, 0, sc); const old = this.st, map = []; for (let i = 0; i < m.P.length / 3; i++) { this.st = { c: [m.C[i * 4], m.C[i * 4 + 1], m.C[i * 4 + 2]], k: m.C[i * 4 + 3], r: m.Q[i * 4], m: m.Q[i * 4 + 1], e: m.Q[i * 4 + 2], l: 0, t: m.Q[i * 4 + 3] }; map.push(this.v(m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2], m.N[i * 3], m.N[i * 3 + 1], m.N[i * 3 + 2], m.U[i * 2], m.U[i * 2 + 1])); } for (let l = 0; l < 3; l++) for (const i of m.I[l]) this.I[l].push(map[i]); this.st = old; this.up(); return this; }
  /** Collision shape in the object's own frame. box: hx hy hz (y = bottom), or cylinder: r h */
  hit(o) { this.solid.push(o); return this; }

  /**
   * Packs the parts up to detail class lv (0 only the big ones, 2 everything) for instancing.
   * range: metres where the object has faded out, panel: the object may be stretched along x only (fences, plates)
   */
  pack(lv = 2, range = 200, panel = false) {
    const n0 = this.P.length / 3, use = new Int32Array(n0).fill(-1), ix = []; let n = 0; for (let l = 0; l <= lv; l++) for (const i of this.I[l]) { if (use[i] < 0) use[i] = n++; ix.push(use[i]); }
    const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), Q = new Uint8Array(n * 4), U = new Uint16Array(n * 2); for (let i = 0; i < n0; i++) { const o = use[i]; if (o < 0) continue; for (let k = 0; k < 3; k++) { P[o * 3 + k] = this.P[i * 3 + k]; N[o * 4 + k] = this.N[i * 3 + k] * 127; Q[o * 4 + k] = this.Q[i * 4 + k]; } N[o * 4 + 3] = (panel ? 1 : 0) + (this.Q[i * 4 + 3] ? 2 : 0); for (let k = 0; k < 4; k++) C[o * 4 + k] = this.C[i * 4 + k]; Q[o * 4 + 3] = Math.min(255, Math.round(range / 8)); const kd = this.C[i * 4 + 3], pr = kd === K.print || kd === K.cell || kd === K.text || kd === K.flag; for (let k = 0; k < 2; k++) U[o * 2 + k] = pr ? clamp(this.U[i * 2 + k], 0, 1) * 65535 : ((((this.U[i * 2 + k] / UVR + 0.5) % 1) + 1) % 1) * 65535; }
    return { n, P, N, C, Q, U, I: Uint16Array.from(ix), tris: ix.length / 3 };
  }
  /** Extent of the whole object: { a: [x, y, z], b: [x, y, z] } */
  bounds() { if (this.bb) return this.bb; const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < this.P.length; i++) { const k = i % 3; a[k] = Math.min(a[k], this.P[i]); b[k] = Math.max(b[k], this.P[i]); } return (this.bb = { a, b }); }
}
const hashN = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = (t) => t * t * (3 - 2 * t), a = hash2(i, j, 3), b = hash2(i + 1, j, 3), c = hash2(i, j + 1, 3), d = hash2(i + 1, j + 1, 3); return (a + (b - a) * s(u)) + ((c + (d - c) * s(u)) - (a + (b - a) * s(u))) * s(v); };
/** Geometry of a packed mold with room for the per-copy numbers iA (place, turn) and iB (size, slope, number). */
export function packGeo(k) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(k.P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(k.N, 4)); g.setAttribute('aC', new THREE.BufferAttribute(k.C, 4)); g.setAttribute('aQ', new THREE.BufferAttribute(k.Q, 4)); g.setAttribute('aU', new THREE.BufferAttribute(k.U, 2, true)); g.setIndex(new THREE.BufferAttribute(k.I, 1)); return g; }
