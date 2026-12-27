// Everything you walk or drive on: carriageways, junctions, kerbs, pavements, squares, footpaths, ploughed snow, road paint.
// All of it is ribbons that follow the terrain a finger's width above it, collected in 128 m cells with one material.
import * as THREE from 'three';
import { Shadows } from '../render/shadows.js';
import { TY, groundMaterial } from './streets-mat.js';
import { FINE } from './streets-net.js';
import { clamp, sat, smooth, noise2, lerp } from '../core/math.js';

const CELL = 128;
export const LIFT = { road: 0.012, pave: 0.03, kerb: 0.056, path: 0.026, paint: 0.017 };
/** How much snow lies on a road: + more, - less. */
export const COVER = { cresta: -0.12, samedan: -0.12, suvretta2: -0.04, grevas1: -0.06, grevas2: -0.1, grevas2b: -0.1, grevas2c: -0.1, grevas2d: -0.1, grevas2e: -0.1, grevas3: -0.1, somplaz1: -0.05, somplaz2: -0.07, arona: -0.06, celer1: -0.04, celer2: -0.02, celer3: 0.1, celer4: 0.12, tinus1: -0.02, tinus2: 0.05, veglia: 0.06, chantarella: 0.17, salet: 0.12, paracelsus: 0.14, signalweg: 0.18, suvretta1: 0.1, bagns: 0.02, mezdi: -0.02, posta: 0.04, serlas1: -0.04, serlas2: -0.06, maistra: -0.04 };

/** What carries a boot: 1 trodden snow, 2 stone (see World.firmAt). */
const FIRM = { [TY.ASPHALT]: 2, [TY.SETTS]: 2, [TY.SLABS]: 2, [TY.KERB]: 2, [TY.TRODDEN]: 1, [TY.PATH]: 1 };

class Buf { // growing vertex arrays of one cell
  constructor() { this.n = 0; this.m = 0; this.k = 0; this.iy = new Uint32Array(4096); this.p = new Float32Array(6144); this.g = new Float32Array(4096); this.s = new Uint8Array(8192); this.q = new Int8Array(8192); this.ix = new Uint32Array(12288); }
  room(v, i) { if ((this.n + v) * 3 > this.p.length) { const k = Math.max(2, Math.ceil((this.n + v) * 3 / this.p.length) + 1), up = (a) => { const b = new a.constructor(a.length * k); b.set(a); return b; }; this.p = up(this.p); this.g = up(this.g); this.s = up(this.s); this.q = up(this.q); } if (this.m + i > this.ix.length) { const b = new Uint32Array(Math.max(this.ix.length * 2, this.m + i)); b.set(this.ix); this.ix = b; } if (this.k + i > this.iy.length) { const b = new Uint32Array(Math.max(this.iy.length * 2, this.k + i)); b.set(this.iy); this.iy = b; } }
}

export class Ground {
  constructor(world, net) { this.world = world; this.net = net; this.cells = new Map(); this.meshes = []; this.tris = 0; }
  _cell(x, z) { const k = Math.floor((x + 4096) / CELL) * 1000 + Math.floor((z + 4096) / CELL); let c = this.cells.get(k); if (!c) this.cells.set(k, c = new Buf()); return c; }

  /** Surface of R rows and C columns. Rows run along, columns to the right. P: xyz, A: lat, along, junction, half width, extra, cover. */
  grid(type, R, C, P, A, skip = null) {
    const nrm = this._nrm && this._nrm.length >= R * C * 3 ? this._nrm : (this._nrm = new Float32Array(R * C * 3));
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const a = (Math.max(0, r - 1) * C + c) * 3, b = (Math.min(R - 1, r + 1) * C + c) * 3, d = (r * C + Math.max(0, c - 1)) * 3, e = (r * C + Math.min(C - 1, c + 1)) * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], ex = P[e] - P[d], ey = P[e + 1] - P[d + 1], ez = P[e + 2] - P[d + 2];
      let nx = ey * dz - ez * dy, ny = ez * dx - ex * dz, nz = ex * dy - ey * dx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) { nx = 0; ny = 1; nz = 0; } else { nx /= l; ny /= l; nz /= l; } const o = (r * C + c) * 3; nrm[o] = nx; nrm[o + 1] = ny; nrm[o + 2] = nz;
    }
    const mid = C >> 1; let r0 = 0; while (r0 < R - 1) { const key = (r) => { const o = (r * C + mid) * 3; return this._cell(P[o], P[o + 2]); }; const cell = key(r0); let r1 = r0 + 1; while (r1 < R - 1 && key(r1) === cell) r1++; this._put(cell, type, r0, r1, C, P, A, nrm, skip); r0 = r1; }
  }
  _put(b, type, r0, r1, C, P, A, N, skip) {
    const rows = r1 - r0 + 1; b.room(rows * C, (rows - 1) * (C - 1) * 6); const base = b.n; for (let r = r0; r <= r1; r++) for (let c = 0; c < C; c++) { const i = r * C + c, o = b.n++; b.p[o * 3] = P[i * 3]; b.p[o * 3 + 1] = P[i * 3 + 1]; b.p[o * 3 + 2] = P[i * 3 + 2]; b.g[o * 2] = A[i * 6]; b.g[o * 2 + 1] = A[i * 6 + 1]; b.s[o * 4] = type * 16; b.s[o * 4 + 1] = sat(A[i * 6 + 2]) * 255; b.s[o * 4 + 2] = clamp(A[i * 6 + 3] * 10, 0, 255); b.s[o * 4 + 3] = sat(A[i * 6 + 4]) * 255; b.q[o * 4] = N[i * 3] * 127; b.q[o * 4 + 1] = N[i * 3 + 1] * 127; b.q[o * 4 + 2] = N[i * 3 + 2] * 127; b.q[o * 4 + 3] = clamp(A[i * 6 + 5], -1, 1) * 127; }
    let m = b.m; for (let r = 0; r < rows - 1; r++) for (let c = 0; c < C - 1; c++) { if (skip && skip(r0 + r, c)) continue; const a = base + r * C + c, d = a + 1, e = a + C, f = e + 1; b.ix[m++] = a; b.ix[m++] = d; b.ix[m++] = e; b.ix[m++] = e; b.ix[m++] = d; b.ix[m++] = f; } b.m = m;
    const firm = this.world.firm ? FIRM[type] || 0 : 0; if (firm) for (let r = r0; r < r1; r++) for (let c = 0; c < C - 1; c++) { if (skip && skip(r, c)) continue; const a = (r * C + c) * 3, d = a + 3, e = a + C * 3, f = e + 3; this.world.firm(P[a], P[a + 2], P[d], P[d + 2], P[e], P[e + 2], firm); this.world.firm(P[e], P[e + 2], P[d], P[d + 2], P[f], P[f + 2], firm); }
    // from far away every second row and column will do, and nobody sees a kerb
    if (type === TY.KERB) return; const half = (n) => { const q = []; for (let i = 0; i < n - 1; i += 2) q.push(i); q.push(n - 1); return q; }, R2 = half(rows), C2 = C > 3 ? half(C) : Array.from({ length: C }, (_, i) => i); let k = b.k;
    for (let i = 0; i < R2.length - 1; i++) for (let j = 0; j < C2.length - 1; j++) { const r = R2[i], q = R2[i + 1], c = C2[j], v = C2[j + 1]; if (skip) { let all = true; for (let y = r; y < q && all; y++) for (let x = c; x < v; x++) if (!skip(r0 + y, x)) { all = false; break; } if (all) continue; } const a = base + r * C + c, d = base + r * C + v, e = base + q * C + c, f = base + q * C + v; b.iy[k++] = a; b.iy[k++] = d; b.iy[k++] = e; b.iy[k++] = e; b.iy[k++] = d; b.iy[k++] = f; } b.k = k;
  }

  /** fn(r, c, o) fills o.x o.z o.y (height above the terrain) o.lat o.al o.j o.hw o.ex o.cv; o.abs = y is absolute */
  sheet(type, R, C, fn, skip = null) {
    const P = new Float32Array(R * C * 3), A = new Float32Array(R * C * 6), o = { x: 0, y: 0, z: 0, lat: 0, al: 0, j: 0, hw: 0, ex: 0, cv: 0, abs: false }, w = this.world; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c; fn(r, c, o); P[i * 3] = o.x; P[i * 3 + 1] = o.abs ? o.y : w.heightAt(o.x, o.z) + o.y; P[i * 3 + 2] = o.z; A[i * 6] = o.lat; A[i * 6 + 1] = o.al; A[i * 6 + 2] = o.j; A[i * 6 + 3] = o.hw; A[i * 6 + 4] = o.ex; A[i * 6 + 5] = o.cv; }
    this.grid(type, R, C, P, A, skip); return P;
  }

  // ---- carriageways ------------------------------------------------------------------------------------------------------
  road(q) {
    const { road } = q, hw = road.w / 2, n = q.right.n, st = []; for (let i = 0; i < n; i += 2) st.push(q.right.s[i]); if (st[st.length - 1] !== q.right.s[n - 1]) st.push(q.right.s[n - 1]); const C = 9, P = {}, L = road.path.length, cv = COVER[road.id] || 0, lines = road.zone === 'open' || road.zone === 'shore' ? 1 : 0;
    this.sheet(FINE.has(road.id) ? TY.SETTS : TY.ASPHALT, st.length, C, (r, c, o) => { const s = st[r], p = road.path.at(s, P), u = (c / (C - 1) * 2 - 1) * (hw + 0.05); o.x = p.x - p.tz * u; o.z = p.z + p.tx * u; o.y = LIFT.road; o.lat = u; o.al = s; o.j = 1 - Math.min(smooth(0, 9, s - q.s0), smooth(0, 9, q.s1 - s)); o.hw = hw; o.ex = lines; o.cv = cv; }); void L;
  }
  junction(N) {
    const I = N.inc, n = I.length, loop = []; for (let i = 0; i < n; i++) { const c = N.corners[i], B = I[(i + 1) % n]; for (let k = 0; k < c.n; k++) loop.push([c.x[k], c.z[k]]); const hw = B.w / 2 + 0.05; for (let k = 1; k < 8; k++) loop.push(B.at(B.T, (1 - k / 4) * hw).slice(0, 2)); } loop.push(loop[0]);
    let R = 0; for (const p of loop) R = Math.max(R, Math.hypot(p[0] - N.x, p[1] - N.z)); const C = Math.max(5, Math.ceil(R / 1.5) + 1), fine = I.filter((e) => FINE.has(e.road.id)).length, cv = I.reduce((a, e) => a + (COVER[e.road.id] || 0), 0) / n; N.fine = fine * 2 > n;
    this.sheet(N.fine ? TY.SETTS : TY.ASPHALT, loop.length, C, (r, c, o) => { const t = c / (C - 1), p = loop[r]; o.x = N.x + (p[0] - N.x) * t; o.z = N.z + (p[1] - N.z) * t; o.y = LIFT.road; o.lat = 0; o.al = 0; o.j = 1; o.hw = 3.5; o.ex = 0; o.cv = cv - 0.02; });
    for (const e of I) if (FINE.has(e.road.id) !== N.fine) this.sheet(TY.KERB, 2, 9, (r, c, o) => { const u = (1 - c / 4) * (e.w / 2 + 0.04), p = e.at(e.T + (e.end ? 1 : 1) * (r ? 0.24 : 0), u); o.x = p[0]; o.z = p[1]; o.y = LIFT.road + 0.006; o.lat = 0.1; o.al = u + 20; o.cv = -0.2; });
  }

  // ---- the strips beside a road -------------------------------------------------------------------------------------------
  kerb(L) {
    const D = [-0.03, -0.004, 0.006, 0.03, 0.145, 0.16], Y = [-0.05, -0.004, 0.036, 0.052, 0.054, -0.01]; this.sheet(TY.KERB, L.n, 6, (r, c, o) => { const d = Math.min(D[c] + L.inset[r], L.lim[r]), k = L.kerbH[r]; o.x = L.x[r] + L.nx[r] * d; o.z = L.z[r] + L.nz[r] * d; o.y = c === 0 || c === 5 ? Y[c] : LIFT.road + (Y[c] - 0.006) * k; o.lat = D[c]; o.al = L.c[r]; o.hw = 0.15; o.cv = 0; }, (r) => L.pw[r] <= 0 && L.pw[r + 1] <= 0);
  }
  pavement(L) {
    const C = 6; this.sheet(L.fine ? TY.SLABS : TY.TRODDEN, L.n, C, (r, c, o) => { const w = Math.max(0.02, L.pw[r]), d = Math.min(L.inset[r] + 0.15 + (w - 0.15) * c / (C - 1), L.lim[r]); o.x = L.x[r] + L.nx[r] * d; o.z = L.z[r] + L.nz[r] * d; o.y = LIFT.pave; o.lat = (w - 0.15) * c / (C - 1); o.al = L.c[r]; o.hw = w - 0.15; o.cv = L.cover || 0; }, (r) => L.pw[r] <= 0 && L.pw[r + 1] <= 0);
  }
  /** Parking bay or bus stop: asphalt between the road edge and the shifted kerb. */
  bay(L) { let i = 0; while (i < L.n) { if (L.inset[i] < 0.02) { i++; continue; } let j = i; while (j < L.n - 1 && L.inset[j + 1] >= 0.02) j++; const a = Math.max(0, i - 1), n = Math.min(L.n - 1, j + 1) - a + 1; this.sheet(L.fine ? TY.SETTS : TY.ASPHALT, n, 4, (r, c, o) => { const k = a + r, d = Math.min(-0.04 + (L.inset[k] + 0.06) * c / 3, L.lim[k]); o.x = L.x[k] + L.nx[k] * d; o.z = L.z[k] + L.nz[k] * d; o.y = LIFT.road + 0.003; o.lat = 0; o.al = 0; o.j = 1; o.hw = 3.5; o.cv = 0.14; }); i = j + 1; } }

  /**
   * Ploughed snow along a line: a steep face cut by the blade, a lumpy crest, a soft back that runs out into the snow cover.
   * h: heights per station, d0(r): where it starts, width(h, r): how wide, dirty 0..1: how dirty the road side is
   */
  bank(L, h, d0, width, dirty = 1) {
    const T = [0, 0.045, 0.1, 0.18, 0.28, 0.4, 0.55, 0.76, 1], S = [-0.07, 0.46, 0.84, 1, 0.97, 0.8, 0.5, 0.18, -0.05], C = T.length, n = L.n;
    this.sheet(TY.BANK, n, C, (r, c, o) => { const H = h[r], t = T[c], w = width(H, r), e = d0(r); let d = e + t * w; const X = L.x[r] + L.nx[r] * d, Z = L.z[r] + L.nz[r] * d, big = noise2(X * 0.7, Z * 0.7), small = noise2(X * 2.3 + 7, Z * 2.3), lump = 1 + 0.42 * big + 0.3 * small; if (c > 0 && c < C - 1) d += (0.16 * noise2(X * 0.9 + 31, Z * 0.9) + 0.07 * small) * Math.min(1, w * 0.8); d = Math.min(d, Math.max(0.05, L.lim[r])); o.x = L.x[r] + L.nx[r] * d; o.z = L.z[r] + L.nz[r] * d; o.y = H < 0.03 ? -0.12 : S[c] < 0 ? S[c] : S[c] * H * lump; o.lat = d; o.al = L.c[r]; o.hw = w; o.ex = dirty * (1 - smooth(0.08, 0.6, t)); }, (r) => h[r] < 0.03 && h[r + 1] < 0.03);
  }

  // ---- free shapes ---------------------------------------------------------------------------------------------------------
  /** Area between two edges with the same number of points, e.g. a square beside a road. */
  loft(type, a, b, C, o2 = {}) { const n = a.length, hw = o2.hw ?? 3.5; return this.sheet(type, n, C, (r, c, o) => { const t = c / (C - 1); o.x = lerp(a[r][0], b[r][0], t); o.z = lerp(a[r][1], b[r][1], t); o.y = o2.y ?? LIFT.road; o.lat = (o2.lat ? t * Math.hypot(b[r][0] - a[r][0], b[r][1] - a[r][1]) : 0); o.al = o2.al ? r : 0; o.j = o2.j ?? 1; o.hw = o2.lat ? Math.hypot(b[r][0] - a[r][0], b[r][1] - a[r][1]) : hw; o.ex = o2.ex ?? 0; o.cv = o2.cv ?? 0; }); }
  /** Path of a given width through points [[x, z], ...]; type PATH unless told otherwise. banks: height of the shovelled edges */
  way(pts, w, { type = TY.PATH, banks = 0, cv = 0, y = LIFT.path, C = 5, seed = 3, ends = 0.8, h = null, soft = true, step = 0.8 } = {}) {
    // rows close enough to follow the small relief of the open snow
    if (!h && step) { const q = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 1; j <= k; j++) q.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); } pts = q; }
    const n = pts.length, N = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), c0 = [0]; for (let i = 1; i < n; i++) c0.push(c0[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const L = c0[n - 1];
    this.sheet(type, n, C, (r, c, o) => { const u = (c / (C - 1) - 0.5) * w; o.x = pts[r][0] + N[r][0] * u; o.z = pts[r][1] + N[r][1] * u; if (h) { o.abs = true; o.y = h(r, u); } else o.y = y; const tr = type === TY.TRACK; o.lat = tr ? u : u + w / 2; o.al = c0[r]; o.hw = tr ? w / 2 : w; o.cv = cv; o.ex = soft && !tr ? 1 : 0; o.j = soft && !tr && (r === 0 || r === n - 1) ? 1 : 0; });
    if (banks > 0) for (const s of [-1, 1]) { const line = { n, x: Float32Array.from(pts, (p, i) => p[0] + N[i][0] * s * w / 2), z: Float32Array.from(pts, (p, i) => p[1] + N[i][1] * s * w / 2), nx: Float32Array.from(N, (q) => q[0] * s), nz: Float32Array.from(N, (q) => q[1] * s), c: Float32Array.from(c0), lim: new Float32Array(n).fill(9) }, H = Float32Array.from(c0, (q) => banks * smooth(0, ends, q) * smooth(0, ends, L - q) * (0.7 + 0.5 * noise2(q * 0.5, seed * 7 + s))); if (s > 0) this.bank(line, H, () => -0.08, (k) => 0.5 + k * 2, 0); else { const R = (a) => Float32Array.from(a).reverse(), m = R(c0); this.bank({ n, x: R(line.x), z: R(line.z), nx: R(line.nx), nz: R(line.nz), c: m.map((q) => L - q), lim: line.lim }, R(H), () => -0.08, (k) => 0.5 + k * 2, 0); } }
  }
  /** Pile of ploughed snow */
  heap(x, z, r, h, seed = 1, dirt = 0.7) { const R = 25, C = 7; this.sheet(TY.BANK, R, C, (i, c, o) => { const a = i / (R - 1) * Math.PI * 2, t = c / (C - 1), q = r * (0.86 + 0.24 * noise2(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3)) * t; o.x = x + Math.sin(a) * q; o.z = z + Math.cos(a) * q; o.y = t > 0.99 ? -0.1 : h * Math.pow(1 - Math.pow(t, 2.3), 1.2) * (0.86 + 0.4 * noise2(o.x * 0.9 + seed, o.z * 0.9) + 0.2 * noise2(o.x * 2.7, o.z * 2.7 + seed)); o.lat = q; o.al = a * r; o.hw = r; o.ex = dirt * smooth(0.45, 0.95, t); o.cv = 0; }); }
  /** Painted rectangle: centre, direction yaw (long side), length, width. kind 0 yellow, 0.6 blue, 1 white */
  zebra(road, s, w, cv, jn) { const hw = road.w / 2, C = 9, R = 5, P = {}; this.sheet(TY.PAINT, R, C, (r, c, o) => { const S = s + (r / (R - 1) - 0.5) * w, p = road.path.at(S, P), u = (c / (C - 1) * 2 - 1) * (hw - 0.22); o.x = p.x - p.tz * u; o.z = p.z + p.tx * u; o.y = LIFT.paint; o.lat = u; o.al = S; o.j = 0; o.hw = hw; o.ex = jn; o.cv = cv; }); }
  paint(x, z, yaw, len, w, kind = 0, y = LIFT.paint) { const s = Math.sin(yaw), c = Math.cos(yaw), R = Math.max(2, Math.ceil(len / 1.2) + 1), C = Math.max(2, Math.ceil(w / 1) + 1); this.sheet(TY.PAINT, R, C, (r, q, o) => { const v = (r / (R - 1) - 0.5) * len, u = -(q / (C - 1) - 0.5) * w; o.x = x + s * v + c * u; o.z = z + c * v - s * u; o.y = y; o.lat = u; o.al = v; o.hw = w / 2; o.ex = kind; }); }

  // ---- finish --------------------------------------------------------------------------------------------------------------
  /** Turns the collected cells into meshes. May be called again for things added later. near: throws shadows, gone after 190 m; far: throws shadows and stays */
  flush(parent, near = false, far = 0) {
    const mat = this.mat || (this.mat = groundMaterial()); for (const b of this.cells.values()) { if (!b.m) continue; const g = new THREE.BufferGeometry(), n = b.n; g.setAttribute('position', new THREE.BufferAttribute(b.p.slice(0, n * 3), 3)); g.setAttribute('aG', new THREE.BufferAttribute(b.g.slice(0, n * 2), 2)); g.setAttribute('aS', new THREE.BufferAttribute(b.s.slice(0, n * 4), 4, true)); g.setAttribute('aN', new THREE.BufferAttribute(b.q.slice(0, n * 4), 4, true)); { const ix = new (n > 65535 ? Uint32Array : Uint16Array)(b.m + b.k); ix.set(b.ix.subarray(0, b.m)); ix.set(b.iy.subarray(0, b.k), b.m); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, b.m); } g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat), s = g.boundingSphere; m.name = 'street-ground'; m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = near ? -1 : -1; m.castShadow = near; const top = far ? 4 : near ? 2 : 0; m.intersectsFrustum = (f) => Shadows.cascade < top && m.userData.on !== false && f.intersectsSphere(s); parent.add(m); this.meshes.push({ m, s, near, far, n: b.m, k: b.k }); this.tris += b.m / 3; } this.cells.clear();
  }
  update(eye, far) { for (const q of this.meshes) { const d = q.s.center.distanceTo(eye) - q.s.radius; q.m.userData.on = d < (q.far ? 3000 : q.near ? 190 : far); if (q.far) continue; const c = d > 95 && q.k > 0, g = q.m.geometry; g.drawRange.start = c ? q.n : 0; g.drawRange.count = c ? q.k : q.n; } }
}
