// Tools to put houses together: growing vertex lists per chunk, and a Builder that thinks in the frame of one house
// (u along the front, y up from the ground, v out of the front, see rooms.js). Everything lands in world coordinates.
import * as THREE from 'three';
import { noise2, clamp, rng } from '../core/math.js';

/** Vertex list with typed columns. spec: { name: [ArrayType, size, normalized] }, position is always there. */
export class Soup {
  constructor(spec, cap = 4096) { this.spec = spec; this.keys = Object.keys(spec); this.n = 0; this.ni = 0; this.cap = cap; this.icap = cap * 2; this.P = new Float32Array(cap * 3); this.X = new Uint32Array(this.icap); for (const k of this.keys) this[k] = new spec[k][0](cap * spec[k][1]); this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; }
  need(v, i) { if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap *= 2; const g = (a, s) => { const b = new a.constructor(this.cap * s); b.set(a); return b; }; this.P = g(this.P, 3); for (const k of this.keys) this[k] = g(this[k], this.spec[k][1]); } if (this.ni + i > this.icap) { while (this.ni + i > this.icap) this.icap *= 2; const b = new Uint32Array(this.icap); b.set(this.X); this.X = b; } }
  pos(x, y, z) { const o = this.n * 3; this.P[o] = x; this.P[o + 1] = y; this.P[o + 2] = z; const l = this.lo, h = this.hi; if (x < l[0]) l[0] = x; if (y < l[1]) l[1] = y; if (z < l[2]) l[2] = z; if (x > h[0]) h[0] = x; if (y > h[1]) h[1] = y; if (z > h[2]) h[2] = z; return this.n++; }
  tri(a, b, c) { const X = this.X; X[this.ni++] = a; X[this.ni++] = b; X[this.ni++] = c; }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, this.n * 3), 3)); for (const k of this.keys) { const [, s, nrm] = this.spec[k]; g.setAttribute(k, new THREE.BufferAttribute(this[k].slice(0, this.n * s), s, !!nrm)); }
    const x = this.X.subarray(0, this.ni); g.setIndex(new THREE.BufferAttribute(this.n > 65535 ? x.slice() : new Uint16Array(x), 1)); const l = this.lo, h = this.hi; g.boundingBox = new THREE.Box3(new THREE.Vector3(...l), new THREE.Vector3(...h)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g;
  }
}
const U8 = Uint8Array, I8 = Int8Array, I16 = Int16Array, U16 = Uint16Array, F = Float32Array;
/** Walls, roofs, everything solid. aI: layer, kind, seed, parameter. aH: cm above the ground, cm below the eave. */
export const WALL = { normal: [I8, 4, true], uv: [F, 2], aC: [U8, 4, true], aD: [U8, 4, true], aI: [U8, 4], aH: [I16, 2] };
/** Window quads. aP: place in the opening and on the wall. aS: width, height, depth, splay in mm. */
export const WIN = { normal: [I8, 4, true], aP: [F, 4], aS: [U16, 4], aK: [U8, 4], aL: [U8, 4], aC: [U8, 4, true], aD: [U8, 4, true], aF: [U8, 4, true], aG: [U8, 4, true], aH: [I16, 2] };
export const GLASS = { normal: [I8, 4, true] };
export const SNOW = { normal: [I8, 4, true], aE: [U8, 4, true] };
export const CAST = {};

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** sRGB hex to the square root coding used by the vertex colours. */
export const enc = (hex) => [16, 8, 0].map((s) => Math.round(Math.sqrt(linear(((hex >> s) & 255) / 255)) * 255));
const cache = new Map();
export const encC = (hex) => { let e = cache.get(hex); if (!e) cache.set(hex, e = enc(hex)); return e; };
/**
 * Describes a surface: m(TX.LIME, 0xf0e6d0, { d: second colour, k: kind, a: openness 0..1, q: 0..1 free, p: 0..255, rot: true = pattern turned by 90 degrees })
 * kinds: 0 plain, 1 ornament (l = row or cell), 2 sign, 3 glowing, 4 roof with snow left on it (q = how much), 5 striped cloth, 6 flood-lit wall (q = strength)
 */
export const m = (l, hex = 0xffffff, o = {}) => ({ l, c: encC(hex), d: encC(o.d ?? 0), k: (o.k || 0) + (o.rot ? 16 : 0), a: Math.round((o.a ?? 1) * 255), q: Math.round((o.q ?? 0) * 255), p: o.p || 0, hex });

const f8 = (v) => Math.round(clamp(v, -1, 1) * 127);
/** Rounded edge of a layer of snow, [outwards, height], for large, middling and small pieces. */
const EDGE = [[[-0.10, 0], [0.8, 0.02], [1, 0.36], [0.62, 0.78], [-0.45, 0.965], [-1.7, 1]], [[0.3, 0], [1, 0.3], [0.5, 0.8], [-1.3, 1]], [[0.35, 0], [0.85, 0.45], [-0.8, 1]]];
export class Builder {
  constructor(sink) { this.sink = sink; this.eave = 1e3; this.seed = 0; this._g = []; }
  /** Start a house. host: { x, y, z, rot }, soups: { wall, win, snow, cast } */
  begin(host, soups, seed = 0) { this.rnd = rng(seed * 7919 + 13); this.host = host; this.x = host.x; this.y = host.y; this.z = host.z; this.rot = host.rot || 0; this.c = Math.cos(this.rot); this.s = Math.sin(this.rot); this.W = soups.wall; this.Q = soups.win; this.N = soups.snow; this.K = soups.cast; this.G = soups.glass; this.PQ = soups.plug; this.seed = seed & 255; this.eave = 1e3; this.props = []; this.lean = null; return this; }
  X(u, v) { return this.x + u * this.c + v * this.s; } Z(u, v) { return this.z - u * this.s + v * this.c; }
  /** Ground under a world point, kept for the last few places asked. */
  gy(x, z) { const w = this.sink.world; if (!w) return this.y; const k = ((Math.round(x * 4) * 73856093) ^ (Math.round(z * 4) * 19349663)) & 255, c = this._gc ||= new Float64Array(768), o = k * 3; if (c[o] !== x || c[o + 1] !== z) { c[o] = x; c[o + 1] = z; c[o + 2] = w.heightAt(x, z); } return c[o + 2]; }
  /** Ground height relative to the house at u, v. */
  ground(u, v) { return this.gy(this.X(u, v), this.Z(u, v)) - this.y; }
  /** Local point to the world: [x, y, z] */
  at(u, y, v) { if (this.lean) { const l = this.lean, a = y - l.y, c = l.c, k = (u * l.u + v * l.v) / (1 + c); y = l.y + a * c - u * l.u - v * l.v; u += a * l.u - l.u * k; v += a * l.v - l.v * k; } return [this.x + u * this.c + v * this.s, this.y + y, this.z - u * this.s + v * this.c]; }

  /** Really leaning: the whole house turned so that its axis points along (u, 1, v). y = height of the hinge. */
  tilt(u, v, y = 0) { this.lean = { y, u, v, c: Math.sqrt(1 - u * u - v * v) }; return this; }

  // ---- walls and solids ---------------------------------------------------------------------------------------------
  _wv(q, M, nu, ny, nv, s, t) { // one wall vertex, q = [u, y, v]
    const W = this.W, u = q[0], y = q[1], v = q[2], p = this.at(u, y, v), i = W.pos(p[0], p[1], p[2]), a = i * 4; W.normal[a] = f8(nu * this.c + nv * this.s); W.normal[a + 1] = f8(ny); W.normal[a + 2] = f8(-nu * this.s + nv * this.c); W.uv[i * 2] = s; W.uv[i * 2 + 1] = t;
    W.aC[a] = M.c[0]; W.aC[a + 1] = M.c[1]; W.aC[a + 2] = M.c[2]; W.aC[a + 3] = M.a; W.aD[a] = M.d[0]; W.aD[a + 1] = M.d[1]; W.aD[a + 2] = M.d[2]; W.aD[a + 3] = M.q; W.aI[a] = M.l; W.aI[a + 1] = M.k; W.aI[a + 2] = this.seed; W.aI[a + 3] = M.p; W.aH[i * 2] = clamp((p[1] - this.gy(p[0], p[2])) * 100, -3e4, 3e4); W.aH[i * 2 + 1] = clamp((this.eave - y) * 100, -3e4, 3e4); return i;
  }
  /** Flat convex polygon, corners counter-clockwise seen from outside. uv: function(corner) -> [s, t] in metres, or a list. */
  poly(pts, M, uv, n) {
    if (!n) { const [a, b, c] = pts, x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, l = Math.hypot(nx, ny, nz) || 1; n = [nx / l, ny / l, nz / l]; }
    const k = pts.length; this.W.need(k, k * 3); let f = uv; if (!f) { const h = Math.hypot(n[0], n[2]); if (h < 0.05) f = (q) => [q[0], -q[2]]; else { const tu = n[2] / h, tv = -n[0] / h; f = (q) => [q[0] * tu + q[2] * tv, h > 0.98 ? q[1] : q[1] / h]; } }
    let i0 = 0; for (let i = 0; i < k; i++) { const t = Array.isArray(f) ? f[i] : f(pts[i]), j = this._wv(pts[i], M, n[0], n[1], n[2], t[0], t[1]); if (!i) i0 = j; } for (let i = 1; i < k - 1; i++) this.W.tri(i0, i0 + i, i0 + i + 1); return this;
  }
  /** Upright wall from a to b ([u, v], left to right seen from outside). s0 = texture start. */
  wall(a, b, y0, y1, M, s0 = 0) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3 || y1 - y0 < 1e-3) return this; const n = [-(b[1] - a[1]) / L, 0, (b[0] - a[0]) / L]; return this.poly([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], M, [[s0, y0], [s0 + L, y0], [s0 + L, y1], [s0, y1]], n); }
  /** Box between two corners. o: no: string of faces to leave out (f b l r t d), top: other surface for the top, in: turned inside out */
  box(u0, u1, y0, y1, v0, v1, M, o = {}) {
    const no = o.no || '', T = o.top || M; if (!no.includes('f')) this.wall([u0, v1], [u1, v1], y0, y1, M, u0); if (!no.includes('l')) this.wall([u1, v1], [u1, v0], y0, y1, M, -v1); if (!no.includes('b')) this.wall([u1, v0], [u0, v0], y0, y1, M, -u1); if (!no.includes('r')) this.wall([u0, v0], [u0, v1], y0, y1, M, v0);
    if (!no.includes('t')) this.poly([[u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0]], T, null, [0, 1, 0]); if (!no.includes('d')) this.poly([[u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1]], M, null, [0, -1, 0]); return this;
  }
  /** Box with its own heading: centre u, v, size along its own axes, yaw relative to the house. */
  boxAt(u, v, yaw, w, d, y0, y1, M, o = {}) { const k = [this.x, this.z, this.c, this.s, this.rot], x = this.X(u, v), z = this.Z(u, v); this.x = x; this.z = z; this.rot += yaw; this.c = Math.cos(this.rot); this.s = Math.sin(this.rot); this.box(-w / 2, w / 2, y0, y1, -d / 2, d / 2, M, o); [this.x, this.z, this.c, this.s, this.rot] = k; return this; }
  /** Run fn in a frame moved to u, v and turned by yaw. */
  frame(u, y, v, yaw, fn) { const k = [this.x, this.y, this.z, this.c, this.s, this.rot, this.eave], x = this.X(u, v), z = this.Z(u, v); this.x = x; this.y += y; this.z = z; this.rot += yaw; this.c = Math.cos(this.rot); this.s = Math.sin(this.rot); this.eave -= y; try { fn(this); } finally { [this.x, this.y, this.z, this.c, this.s, this.rot, this.eave] = k; } return this; }
  /** Upright prism over a footprint [[u, v], ...] counter-clockwise seen from above in the u right, v down picture (front corner order like box). round = smooth normals */
  prism(P, y0, y1, M, { top = null, round = false, r1 = 1, cu = 0, cv = 0 } = {}) {
    const n = P.length; let s = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), A = r1 === 1 ? a : [cu + (a[0] - cu) * r1, cv + (a[1] - cv) * r1], B = r1 === 1 ? b : [cu + (b[0] - cu) * r1, cv + (b[1] - cv) * r1];
      if (!round && r1 === 1) this.wall(a, b, y0, y1, M, s); else { const sl = Math.hypot(a[0] - cu, a[1] - cv) * (1 - r1) / (y1 - y0), nn = (q) => { const l = Math.hypot(q[0] - cu, q[1] - cv) || 1, k = 1 / Math.hypot(1, sl); return [(q[0] - cu) / l * k, sl * k, (q[1] - cv) / l * k]; }, sl2 = Math.hypot(y1 - y0, Math.hypot(a[0] - cu, a[1] - cv) * (1 - r1)); this.W.need(4, 6); const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], na = round ? nn(a) : nn(mid), nb = round ? nn(b) : na, q0 = this._wv([a[0], y0, a[1]], M, ...na, s, y0), q1 = this._wv([b[0], y0, b[1]], M, ...nb, s + L, y0); if (r1 < 1e-3) { const q2 = this._wv([A[0], y1, A[1]], M, (na[0] + nb[0]) / 2, na[1], (na[2] + nb[2]) / 2, s + L / 2, y0 + sl2); this.W.tri(q0, q1, q2); } else { const q2 = this._wv([B[0], y1, B[1]], M, ...nb, s + L * (1 + r1) / 2, y0 + sl2), q3 = this._wv([A[0], y1, A[1]], M, ...na, s + L * (1 - r1) / 2, y0 + sl2); this.W.tri(q0, q1, q2); this.W.tri(q0, q2, q3); } }
      s += L; }
    if (top) this.poly(P.map((q) => [cu + (q[0] - cu) * r1, y1, cv + (q[1] - cv) * r1]), top, null, [0, 1, 0]); return this;
  }
  /** Footprint of a regular polygon, first corner at angle a0 (0 = out of the front). */
  ngon(cu, cv, r, n, a0 = Math.PI / n) { const P = []; for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; P.push([cu + Math.sin(a) * r, cv + Math.cos(a) * r]); } return P; }
  /** Turned shape: [[radius, y], ...] from bottom to top, sharp edges between the pieces. */
  lathe(cu, cv, prof, n, M) { for (let i = 0; i < prof.length - 1; i++) { const [r0, y0] = prof[i], [r1, y1] = prof[i + 1]; if (Math.abs(y1 - y0) < 1e-3) { const a = this.ngon(cu, cv, r0, n, 0), b = this.ngon(cu, cv, r1, n, 0); for (let k = 0; k < n; k++) { const l = (k + 1) % n, up = r1 < r0 ? [[a[k], a[l], b[l], b[k]], 1] : [[b[k], b[l], a[l], a[k]], -1]; this.poly(up[0].map((q) => [q[0], y0, q[1]]), M, null, [0, up[1], 0]); } } else this.prism(this.ngon(cu, cv, r0 || 1e-3, n, 0), y0, y1, M, { round: true, r1: r1 / (r0 || 1e-3), cu, cv }); } return this; }

  // ---- windows ---------------------------------------------------------------------------------------------------------
  /** Line of a wall for windows: a -> b left to right seen from outside. */
  face(a, b, s0 = 0) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), du = (b[0] - a[0]) / L, dv = (b[1] - a[1]) / L; return { a, b, L, du, dv, nu: -dv, nv: du, s0, p: (s, o = 0) => [a[0] + du * s - dv * o, a[1] + dv * s + du * o] }; }
  /**
   * A window: middle at s along the face, middle height y. W: { w, h, style, depth, splay, arch, sur (surround style), sw (its width), shut (0 none, 1 open, 2 closed), room, wall: m(), sc: surround colour, fc: frame colour, gc: shutter colour, lift: distance from the wall }
   */
  win(f, s, y, w, h, W, o = {}) {
    const Q = this.Q, sur = W.sur || 0, sw = sur ? W.sw ?? 0.16 : 0, sh = W.shut ? w / 2 + 0.03 : 0, ml = Math.max(sw, sh), mt = sw * (W.top || 1), mb = sw, lift = (W.lift ?? 0.012) + (o.lift || 0); const c = f.p(s, lift), M = W.wall, wh = o.floor ?? Math.max(0.1, y - h / 2 < 1.4 ? y : y % 3), sd = ((this._ws = ((this._ws || 0) * 1103515245 + 12345 + this.seed * 7919) & 0x7fffffff) >> 8) & 255, sd2 = (this._ws >> 17) & 255;
    Q.need(4, 6); const e = [[-w / 2 - ml, -h / 2 - mb], [w / 2 + ml, -h / 2 - mb], [w / 2 + ml, h / 2 + mt], [-w / 2 - ml, h / 2 + mt]]; let i0 = 0;
    for (let i = 0; i < 4; i++) { const [a, b] = e[i], p = this.at(c[0] + f.du * a, y + b, c[1] + f.dv * a), j = Q.pos(p[0], p[1], p[2]), k = j * 4; if (!i) i0 = j; Q.normal[k] = f8(f.nu * this.c + f.nv * this.s); Q.normal[k + 1] = 0; Q.normal[k + 2] = f8(-f.nu * this.s + f.nv * this.c); Q.aP[k] = a; Q.aP[k + 1] = b; Q.aP[k + 2] = f.s0 + s + a; Q.aP[k + 3] = y + b;
      Q.aS[k] = w * 1000; Q.aS[k + 1] = h * 1000; Q.aS[k + 2] = (W.depth ?? 0.18) * 1000; Q.aS[k + 3] = (W.splay || 0) * 1000; Q.aK[k] = W.style || 0; Q.aK[k + 1] = sur | ((W.shut || 0) << 5); Q.aK[k + 2] = W.room || 0; Q.aK[k + 3] = (W.arch || 0) | ((o.on ? 1 : 0) << 4) | ((W.orn || 0) << 5); Q.aL[k] = M.l; Q.aL[k + 1] = o.seed ?? sd; Q.aL[k + 2] = o.group ?? sd2; Q.aL[k + 3] = Math.round(clamp(wh, 0, 5.1) * 50);
      Q.aC.set(M.c, k); Q.aC[k + 3] = Math.round(clamp(sw / 0.6, 0, 1) * 255); Q.aD.set(encC(W.sc ?? 0xffffff), k); Q.aD[k + 3] = this.seed; Q.aF.set(encC(W.fc ?? 0xf2efe8), k); Q.aF[k + 3] = Math.round((W.lit ?? 1) * 200); Q.aG.set(encC(W.gc ?? 0x3d5a45), k); Q.aG[k + 3] = M.q; Q.aH[j * 2] = clamp((p[1] - this.gy(p[0], p[2])) * 100, -3e4, 3e4); Q.aH[j * 2 + 1] = clamp((this.eave - y - b) * 100, -3e4, 3e4); }
    Q.tri(i0, i0 + 1, i0 + 2); Q.tri(i0, i0 + 2, i0 + 3); return this;
  }

  /** Closed look of an opening that is a real hole when you stand close. */
  plug(f, s, y, w, h, W, o = {}) { const q = this.Q; this.Q = this.PQ; this.win(f, s, y, w, h, W, o); this.Q = q; return this; }
  /** Real pane between s0 and s1 on a face, o = distance from the face. */
  glass(f, s0, s1, y0, y1, o) { const G = this.G, i = G.n, a = f.p(s0, o), b = f.p(s1, o); G.need(4, 6); for (const [q, y] of [[a, y0], [b, y0], [b, y1], [a, y1]]) { const p = this.at(q[0], y, q[1]), j = G.pos(p[0], p[1], p[2]) * 4; G.normal[j] = f8(f.nu * this.c + f.nv * this.s); G.normal[j + 1] = 0; G.normal[j + 2] = f8(-f.nu * this.s + f.nv * this.c); } G.tri(i, i + 1, i + 2); G.tri(i, i + 2, i + 3); return this; }
  door(u, y, v, yaw, o) { const p = this.at(u, y, v); this.sink.door(p[0], p[1], p[2], this.rot + yaw, o); return this; }
  seat(u, v, yaw, kind, y = this.ground(u, v)) { const p = this.at(u, y, v); this.sink.seat(p[0], p[1], p[2], this.rot + yaw, kind); return this; }
  lamp(u, y, v, color, power, r) { const p = this.at(u, y, v); this.sink.lamp(p[0], p[1], p[2], color, power, r); return this; }

  // ---- snow ------------------------------------------------------------------------------------------------------------
  _grid(nu, nv, pos, edge) { // smooth grid from a function (i, j) -> [u, y, v]
    const N = this.N, G = this._g, S = this._soft; N.need(nu * nv, (nu - 1) * (nv - 1) * 6); const at = (i, j) => G[clamp(j, 0, nv - 1) * nu + clamp(i, 0, nu - 1)]; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) G[j * nu + i] = pos(i, j); const i0 = N.n;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = d[0] - c[0], y2 = d[1] - c[1], z2 = d[2] - c[2]; let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (S && ((S[0] && !i) || (S[1] && i === nu - 1) || (S[2] && !j) || (S[3] && j === nv - 1))) { ny += 1.1; l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; } const q = G[j * nu + i], p = this.at(q[0], q[1], q[2]), k = N.pos(p[0], p[1], p[2]) * 4; N.normal[k] = f8(nx * this.c + nz * this.s); N.normal[k + 1] = f8(ny); N.normal[k + 2] = f8(-nx * this.s + nz * this.c); const e = edge(i, j); N.aE[k] = clamp(e * 255, 0, 255); N.aE[k + 1] = this.seed; }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = i0 + j * nu + i; N.tri(a, a + 1, a + nu + 1); N.tri(a, a + nu + 1, a + nu); }
  }
  /**
   * Snow on one roof plane. e0, e1 = left and right end of the lower edge seen from outside, t1, t0 = upper edge, all [u, y, v].
   * t = thickness (upright). o: b l r t = kind of each edge: 'free' (rounded lip), 'join' (meets the next plane), 'wall' (runs up against something); over = lip beyond the edge, slip = bare strip above the lower edge, step = grid size
   */
  snowPlane(e0, e1, t1, t0, t, o = {}) {
    if (!this._main && this.walk) this.walk(e0, e1, t1, t0, t);
    const over = o.over ?? 0.16, step = o.step ?? 2.2, B = o.b || 'free', Lf = o.l || 'join', R = o.r || 'join', T = o.t || 'join', sd = this.seed * 0.37;
    const wB = Math.hypot(e1[0] - e0[0], e1[2] - e0[2]), wT = Math.hypot(t1[0] - t0[0], t1[2] - t0[2]), len = Math.hypot((t0[0] + t1[0] - e0[0] - e1[0]) / 2, (t0[2] + t1[2] - e0[2] - e1[2]) / 2), W = Math.max(wB, wT), small = Math.min(W, len), free = small > 3.2 ? EDGE[0] : small > 1.2 ? EDGE[1] : EDGE[2];
    const line = (L, a, b) => { const q = []; const n = Math.max(1, Math.round(L / step)); if (a === 'free') for (const [d, h] of free) q.push([0, d, h]); else q.push([0, 0, 1]); for (let i = 1; i < n; i++) { const x = i / n; q.push([x, 0, 1]); } if (b === 'free') for (let i = free.length - 1; i >= 0; i--) q.push([1, -free[i][0], free[i][1]]); else q.push([1, 0, 1]); return q; };
    const I = line(W, Lf, R), J = line(len, B, T), al = Math.hypot(e1[0] - e0[0], e1[2] - e0[2]) || 1, au = (e1[0] - e0[0]) / al, av = (e1[2] - e0[2]) / al, pu = (t0[0] + t1[0] - e0[0] - e1[0]) / 2 / len, pv = (t0[2] + t1[2] - e0[2] - e1[2]) / 2 / len, my = ((t0[1] + t1[1]) - (e0[1] + e1[1])) / 2 / len, slip = o.slip || 0;
    this._soft = [Lf !== 'free', R !== 'free', B !== 'free', T !== 'free']; this._grid(I.length, J.length, (i, j) => {
      const [x, ox, hx] = I[i], [y0, oy, hy] = J[j]; let y = y0; if (slip && y0 < 0.5) y += Math.max(0, slip * (1 + 0.75 * noise2(x * wB * 0.55 + sd, sd, 5) + 0.35 * noise2(x * wB * 1.7, sd, 6)) / len) * (1 - y0 * 2);
      const bu = e0[0] + (e1[0] - e0[0]) * x, bh = e0[1] + (e1[1] - e0[1]) * x, bv = e0[2] + (e1[2] - e0[2]) * x, tu = t0[0] + (t1[0] - t0[0]) * x, th = t0[1] + (t1[1] - t0[1]) * x, tv = t0[2] + (t1[2] - t0[2]) * x; let u = bu + (tu - bu) * y, h = bh + (th - bh) * y, v = bv + (tv - bv) * y;
      const n1 = noise2(x * wB * 0.8 + sd, y * 3 + sd, 3), da = -ox * over * (1 + 0.3 * n1), dn = oy * (slip ? 0.09 : over * (1 + 0.45 * n1)); u += au * da - pu * dn; v += av * da - pv * dn; h -= my * dn;
      const lump = 1 + 0.12 * noise2((u + this.x) * 0.42, (v + this.z) * 0.42, 1) + 0.05 * noise2(u * 1.4 + sd, v * 1.4, 2); return [u, h + t * hx * hy * lump * (T === 'join' && y0 === 1 ? 0.92 : 1) + 0.004, v];
    }, (i, j) => 1 - Math.min(I[i][2], J[j][2])); this._soft = null; return this;
  }
  /** Snow lying on a level surface. Edges as in snowPlane, order: front (+v), left (+u), back, right (-u). */
  snowFlat(u0, u1, v0, v1, y, t, o = {}) { return this.snowPlane([u0, y, v1], [u1, y, v1], [u1, y, v0], [u0, y, v0], t, { b: 'free', t: 'free', l: 'free', r: 'free', over: 0.05, ...o }); }
  /** Rounded cap on something narrow: rails, chimneys, posts. */
  cap(u0, u1, v0, v1, y, t) { const pf = [[0, 0], [-0.02, 0.45], [0.18, 0.92], [0.5, 1], [0.82, 0.92], [1.02, 0.45], [1, 0]]; this._grid(7, 7, (i, j) => { const a = pf[i], b = pf[6 - j]; return [u0 + (u1 - u0) * a[0], y + t * Math.min(a[1], b[1]), v0 + (v1 - v0) * b[0]]; }, (i, j) => 1 - Math.min(pf[i][1], pf[j][1])); return this; }

  // ---- shadow casters: coarse closed shapes ----------------------------------------------------------------------------
  castBox(u0, u1, y0, y1, v0, v1) { const K = this.K; K.need(8, 36); const i = K.n; for (let k = 0; k < 8; k++) { const p = this.at(k & 1 ? u1 : u0, k & 2 ? y1 : y0, k & 4 ? v1 : v0); K.pos(p[0], p[1], p[2]); } for (const [a, b, c, d] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) { K.tri(i + a, i + b, i + c); K.tri(i + a, i + c, i + d); } return this; }
  /** Closed slab: a flat polygon and the same one lifted by h. */
  castSlab(P, h) { const K = this.K, n = P.length; K.need(n * 2, n * 12); const i = K.n; for (const q of P) { const p = this.at(q[0], q[1], q[2]); K.pos(p[0], p[1], p[2]); } for (const q of P) { const p = this.at(q[0], q[1] + h, q[2]); K.pos(p[0], p[1], p[2]); } for (let k = 1; k < n - 1; k++) { K.tri(i, i + k + 1, i + k); K.tri(i + n, i + n + k, i + n + k + 1); } for (let k = 0; k < n; k++) { const l = (k + 1) % n; K.tri(i + k, i + l, i + n + l); K.tri(i + k, i + n + l, i + n + k); } return this; }
  castPrism(P, y0, y1, r1 = 1, cu = 0, cv = 0) { const K = this.K, n = P.length; K.need(n * 2, n * 12); const i = K.n; for (const q of P) { const p = this.at(q[0], y0, q[1]); K.pos(p[0], p[1], p[2]); } for (const q of P) { const p = this.at(cu + (q[0] - cu) * r1, y1, cv + (q[1] - cv) * r1); K.pos(p[0], p[1], p[2]); } for (let k = 1; k < n - 1; k++) { K.tri(i, i + k + 1, i + k); K.tri(i + n, i + n + k, i + n + k + 1); } for (let k = 0; k < n; k++) { const l = (k + 1) % n; K.tri(i + k, i + l, i + n + l); K.tri(i + k, i + n + l, i + n + k); } return this; }

  // ---- small parts, collision -------------------------------------------------------------------------------------------
  /** Puts a ready-made part (buildings-parts.js) at u, y, v. yaw relative to the house. o: { c, d: colours, s | sx sy sz, tilt, roll, sign, far, seed } */
  part(name, u, y, v, yaw = 0, o = {}) { const p = this.at(u, y, v); this.sink.part(this, name, p[0], p[1], p[2], this.rot + yaw, o); return this; }
  solid(u0, u1, y0, y1, v0, v1, o = {}) { const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, p = this.at(cu, (y0 + y1) / 2, cv); this.sink.solid(p[0], p[1], p[2], this.rot, Math.abs(u1 - u0) / 2, (y1 - y0) / 2, Math.abs(v1 - v0) / 2, o); return this; }
}
