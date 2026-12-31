// Tools for the hand-built places of the city centre: a shell that is drawn in the building's own frame, walls with real openings,
// roofs, doors that move, signs, and a Hero that keeps track of colliders, floors and rooms.
//
// Local frame of a place: u along the front, v out of the front, y up from the place's floor level. rot turns it into the world like object.rotation.y,
// so the front looks along (sin rot, cos rot). Walls run from a to b with the outside on the left hand of the walker, as in plan.js: outside = (tv, -tu).
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { U, patchMaterial } from '../../render/globals.js';
import { limitShadow } from '../../render/shadows.js';
import { earcut } from '../../../vendor/earcut.js';
import { Kit, mergeGeos, kitMat } from '../../core/kit.js';
import { Shell, SK } from '../shell.js';
import { WALL, ROOF } from '../plan.js';
import { SURF } from '../heightfield.js';
import { Hero } from './hero.js';

export { WALL, ROOF, SK, SURF, Kit, kitMat, G, THREE, U };
/** More skins and kinds of citymat.js. */
export const SKIN = { ASHLAR: 16, DECK: 17, ROUGH: 18, COPPER: 19, WOOD: 20, PLAIN: 7 }, KIND = { RAIL: 9, LAMP: 10, CLOTH: 12, FLOOR: 7 };
export const PI = Math.PI, TAU = PI * 2;
/** Skins that look right indoors: [skin, kind]. */
const len2 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// ---- openings ----------------------------------------------------------------------------------------------------------------
/** Outline of an opening { s, w, y, h, arch, rise } as points [s, y], against the clock in the plane s right, y up. Always the same number of points for the same arch. */
export function outline(o, seg = 7) {
  const a = o.s - o.w / 2, b = o.s + o.w / 2, y = o.y, t = o.y + o.h, P = [];
  if (o.arch === 'circle') { const r = o.w / 2, cy = y + o.h / 2; for (let i = 0; i < 20; i++) { const q = -PI / 2 + i / 20 * TAU; P.push([o.s + Math.cos(q) * r, cy + Math.sin(q) * o.h / 2]); } return P; }
  P.push([a, y], [b, y]); if (!o.arch) { P.push([b, t], [a, t]); return P; }
  const rise = o.rise ?? (o.arch === 'round' ? o.w / 2 : o.arch === 'flat' ? o.w * 0.13 : o.w * 0.866), sp = t - rise, h = o.w / 2;
  if (o.arch === 'point') { const R = (h * h + rise * rise) / o.w, A = Math.asin(Math.min(1, rise / R)); for (let i = 0; i <= seg; i++) { const q = A * i / seg; P.push([b - R + R * Math.cos(q), sp + R * Math.sin(q)]); } for (let i = seg - 1; i >= 0; i--) { const q = A * i / seg; P.push([a + R - R * Math.cos(q), sp + R * Math.sin(q)]); } }
  else { const R = (h * h + rise * rise) / (2 * rise), cy = t - R, A = Math.asin(Math.min(1, h / R)); for (let i = 0; i <= seg * 2; i++) { const q = (o.arch === 'round' ? PI / 2 : A) * (1 - i / seg); P.push([o.s + R * Math.sin(q), cy + R * Math.cos(q)]); } }
  return P;
}
/** The same opening, g metres larger on every side (sill: how much below). */
export const wider = (o, g, sill = g) => ({ ...o, w: o.w + 2 * g, y: o.y - sill, h: o.h + g + sill, rise: o.arch === 'point' ? (o.rise ?? o.w * 0.866) * (o.w + 2 * g) / o.w : o.rise ? o.rise * (o.w + 2 * g) / o.w : undefined });

// ---- shell in a turned frame ----------------------------------------------------------------------------------------------------
export class Arch extends Shell {
  constructor(rot = 0, n = 4000) { super(n); this.rc = Math.cos(rot); this.rs = Math.sin(rot); this.id = 65535; this.e[2] = 7; }
  v(x, y, z, nx, ny, nz, u, w) { const c = this.rc, s = this.rs; return super.v(x * c + z * s, y, -x * s + z * c, nx * c + nz * s, ny, -nx * s + nz * c, u, w); }
  /** Colour and skin shortcuts. */
  wallSkin(skin, col, seed = 7) { this.e[0] = this.e[1] = 0; return this.set(skin, SK.WALL, col, seed); } roofSkin(skin, col) { this.e[0] = this.e[1] = 0; return this.set(skin, SK.ROOF, col, 7); } trim(col) { this.e[0] = this.e[1] = 0; return this.set(0, SK.TRIM, col); } stone(col) { this.e[0] = this.e[1] = 0; return this.set(WALL.CONCRETE, SK.BASE, col); }
  /** l = [skin, colour, kind, face, joint in m, storey height, line of the first floor], see citymat.js: face 1 rusticated, 2 panels, 3 slab edges, 5 slats, 6 tiles. */
  look(l) { this.e[0] = 0; this.e[1] = Math.min(255, (l[5] || 0) * 20); this.e[3] = Math.min(255, (l[6] || 0) * 20); return this.set(l[0], l[2] ?? SK.WALL, l[1], Math.min(255, (l[4] || 0) * 20), l[3] || 0); }
  /** Quad whose front looks along n, whatever the order of its corners. */
  quadN(a, b, c, d, nx, ny, nz, u0 = 0, v0 = 0) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; if ((uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz >= 0) this.quad(a, b, c, d, u0, v0); else this.quad(b, a, d, c, u0, v0); }
  /** Level polygon [[u, v], ...] with holes, facing up or down. */
  flat(poly, y, up = true, holes = null, uv = 100) { const f = [], all = [], hi = []; for (const p of poly) { f.push(p[0], p[1]); all.push(p); } for (const h of holes || []) { hi.push(all.length); for (const p of h) { f.push(p[0], p[1]); all.push(p); } } const T = earcut(f, hi.length ? hi : undefined), i0 = this.n; for (const p of all) this.v(p[0], y, p[1], 0, up ? 1 : -1, 0, p[0] + uv, p[1] + uv); for (let i = 0; i < T.length; i += 3) { const a = all[T[i]], b = all[T[i + 1]], c = all[T[i + 2]], cw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; if (cw === up) this.tri(i0 + T[i], i0 + T[i + 2], i0 + T[i + 1]); else this.tri(i0 + T[i], i0 + T[i + 1], i0 + T[i + 2]); } return this; }
  /** Any plane polygon of 3d points with a given normal. Fan, so it must be convex. */
  face(P, nx, ny, nz) { const i0 = this.n, a = Math.abs(ny) > 0.7; for (const p of P) this.v(...p, nx, ny, nz, a ? p[0] : Math.abs(nx) > Math.abs(nz) ? p[2] : p[0], a ? p[2] : p[1]); const u = P[1], q = P[2], o = P[0], cx = (u[1] - o[1]) * (q[2] - o[2]) - (u[2] - o[2]) * (q[1] - o[1]), cy = (u[2] - o[2]) * (q[0] - o[0]) - (u[0] - o[0]) * (q[2] - o[2]), cz = (u[0] - o[0]) * (q[1] - o[1]) - (u[1] - o[1]) * (q[0] - o[0]), f = cx * nx + cy * ny + cz * nz >= 0; for (let i = 1; i < P.length - 1; i++) f ? this.tri(i0, i0 + i, i0 + i + 1) : this.tri(i0, i0 + i + 1, i0 + i); return this; }
  /** Upright walls around a polygon, with a lid. */
  prism(poly, y0, y1, { top = true, bottom = false } = {}) { let A = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; A += p[0] * q[1] - q[0] * p[1]; } const P = A > 0 ? poly : [...poly].reverse(); let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = len2(a, b); this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], s, y0); s += L; } if (top) this.flat(P, y1); if (bottom) this.flat(P, y0, false); return this; }
  /** Box by its middle, y0 = bottom, whole sizes, turned by a around y. */
  block(u, v, y0, w, h, d, a = 0) { const c = Math.cos(a), s = Math.sin(a), P = (p, q) => [u + p * w / 2 * c + q * d / 2 * s, v - p * w / 2 * s + q * d / 2 * c]; return this.prism([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], y0, y0 + h, { bottom: y0 > 0.3 }); }
  /** Turned body from [[radius, y], ...] with n sides. smooth: round, else with edges. half: only the part from angle a0 to a1. */
  lathe(u, v, pts, n = 12, smooth = true, a0 = 0, a1 = TAU, squash = 1) {
    const full = Math.abs(a1 - a0 - TAU) < 1e-6; for (let k = 0; k < pts.length - 1; k++) { const [r0, y0] = pts[k], [r1, y1] = pts[k + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, ny = -dr / l, nr = dy / l; if (r0 < 1e-4 && r1 < 1e-4) continue; const i0 = this.n; for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n, m = (p + q) / 2, A = smooth ? p : m, B = smooth ? q : m, C = (a, r, y, N) => this.v(u + Math.cos(a) * r, y, v + Math.sin(a) * r * squash, Math.cos(N) * nr, ny, Math.sin(N) * nr, a * Math.max(r0, r1), y); const a = C(p, r0, y0, A), b = C(q, r0, y0, B), c = C(q, r1, y1, B), d = C(p, r1, y1, A); this.tri(a, d, c); this.tri(a, c, b); } } void full; return this;
  }
  /** Round or many-sided column with foot and head. */
  column(u, v, y0, y1, r, n = 12, o = {}) { const b = o.base ?? r * 1.45, h = o.foot ?? r * 1.1, k = o.head ?? r * 1.3; return this.lathe(u, v, [[b, y0], [b, y0 + h * 0.55], [r * 1.12, y0 + h], [r, y0 + h * 1.15], [r, y1 - k], [r * 1.1, y1 - k * 0.92], [r * 1.1, y1 - k * 0.8], [b * 1.02, y1 - k * 0.25], [b * 1.02, y1]], n, o.smooth ?? true); }
  /** Bar with a square section along points, for ribs, rails, frames. */
  bar(P, w, h = w) { for (let i = 0; i < P.length - 1; i++) this.strut(P[i], P[i + 1], w, h); return this; }
  /** Beam between any two points, also upright ones. w across, h in height. */
  strut(a, b, w, h = w) { let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let sx = -dz, sz = dx, k = Math.hypot(sx, sz); if (k < 0.01) { sx = 1; sz = 0; k = 1; } sx /= k; sz /= k; const ux = dy * sz, uy = dz * sx - dx * sz, uz = -dy * sx, f = Math.hypot(ux, uy, uz) || 1, X = [sx * w / 2, 0, sz * w / 2], Y = [ux / f * h / 2, uy / f * h / 2, uz / f * h / 2], P = (p, s, t) => [p[0] + X[0] * s + Y[0] * t, p[1] + X[1] * s + Y[1] * t, p[2] + X[2] * s + Y[2] * t]; for (const [s0, t0, s1, t1, N] of [[-1, 1, 1, 1, Y], [-1, -1, 1, -1, Y], [1, -1, 1, 1, X], [-1, -1, -1, 1, X]]) { const g = N === Y ? t0 : s0; this.quadN(P(a, s0, t0), P(b, s0, t0), P(b, s1, t1), P(a, s1, t1), N[0] * g, N[1] * g, N[2] * g); } for (const [p, g] of [[a, -1], [b, 1]]) this.quadN(P(p, -1, -1), P(p, 1, -1), P(p, 1, 1), P(p, -1, 1), dx * g, dy * g, dz * g); return this; }

  /** Point on a wall: s metres from a, o metres out. */
  static on(w, s, y, o = 0) { return [w.a[0] + w.tu * s + w.nu * o, y, w.a[1] + w.tv * s + w.nv * o]; }
  /**
   * Wall { a, b, y0, y1, top: [[s, y], ...] from b to a (gables), t thickness, out: [skin, colour], inn: [skin, colour] | null, rev: colour of the reveals, holes: [opening], caps }
   * Holes that start at y0 are doorways. Fills in w.tu, w.nu, w.L.
   */
  wall(w) {
    const L = w.L = len2(w.a, w.b); w.tu = (w.b[0] - w.a[0]) / L; w.tv = (w.b[1] - w.a[1]) / L; w.nu = w.tv; w.nv = -w.tu; const t = w.t ?? 0.35, y0 = w.y0, y1 = w.y1, on = Arch.on, doors = [], rest = []; for (const h of w.holes || []) (h.y <= y0 + 0.02 ? doors : rest).push(h); doors.sort((p, q) => p.s - q.s);
    const P = [[0, y0]]; for (const d of doors) { const o = outline({ ...d, y: y0, h: d.h + d.y - y0 }); P.push(o[0]); for (let i = o.length - 1; i > 1; i--) P.push(o[i]); P.push(o[1]); } P.push([L, y0]); if (w.top) for (const q of w.top) P.push(q); else P.push([L, y1], [0, y1]);
    const f = [], all = [], hi = []; for (const p of P) { f.push(p[0], p[1]); all.push(p); } for (const h of rest) { hi.push(all.length); for (const p of outline(h)) { f.push(p[0], p[1]); all.push(p); } } const T = earcut(f, hi.length ? hi : undefined);
    const side = (o, sg) => { const i0 = this.n; for (const p of all) this.v(...on(w, p[0], p[1], o), w.nu * sg, 0, w.nv * sg, sg > 0 ? L - p[0] : p[0], p[1] + (w.uv ?? 0)); for (let i = 0; i < T.length; i += 3) { const a = all[T[i]], b = all[T[i + 1]], c = all[T[i + 2]], ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; if (ccw === (sg < 0)) this.tri(i0 + T[i], i0 + T[i + 1], i0 + T[i + 2]); else this.tri(i0 + T[i], i0 + T[i + 2], i0 + T[i + 1]); } };
    if (w.out) { this.look(w.out); side(0, 1); } if (w.inn) { this.look(w.inn); side(-t, -1); }
    if (w.rev !== null) { this.trim(w.rev ?? 0xe8e5dc); for (const h of w.holes || []) this.reveal(w, h, w.r0 || 0, -(h.depth ?? (w.inn ? t : 0.22)), h.y <= y0 + 0.02); } if (w.caps) { this.look(w.out || w.inn); for (const [s, g] of [[0, -1], [L, 1]]) this.quadN(on(w, s, y0, 0), on(w, s, y0, -t), on(w, s, y1, -t), on(w, s, y1, 0), w.tu * g, 0, w.tv * g); if (!w.top) this.quadN(on(w, 0, y1, 0), on(w, L, y1, 0), on(w, L, y1, -t), on(w, 0, y1, -t), 0, 1, 0); }
    return w;
  }
  /** Inner faces of an opening between two depths. */
  reveal(w, h, o0, o1, open = false, seg = 7) { const P = outline(h, seg), n = P.length, on = Arch.on; for (let i = open ? 1 : 0; i < (open ? n : n); i++) { const p = P[i], q = P[(i + 1) % n]; if (open && i === 0) continue; const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (l < 1e-4) continue; const ns = -dy / l, ny = dx / l; this.quadN(on(w, p[0], p[1], o0), on(w, q[0], q[1], o0), on(w, q[0], q[1], o1), on(w, p[0], p[1], o1), ns * w.tu, ny, ns * w.tv); } return this; }
  /** Pane that fills an opening at depth o. kind: SK.WINDOW, SK.DOOR, SK.SHOP ... */
  pane(w, h, o = -0.18, kind = SK.WINDOW, col = 0xe8e6de, a = 7, cur = 0, skin = 1, lv = 0) { this.set(skin, kind, col, a, cur); this.e[0] = Math.min(255, h.w * 20); this.e[1] = Math.min(255, h.h * 20); this.e[2] = (a * 7 + Math.round(h.s * 13) + lv * 31) & 255; this.e[3] = lv; const P = outline(h), i0 = this.n, on = Arch.on, x0 = h.s + h.w / 2; for (const p of P) this.v(...on(w, p[0], p[1], o), w.nu, 0, w.nv, x0 - p[0], p[1] - h.y); for (let i = 1; i < P.length - 1; i++) this.tri(i0, i0 + i + 1, i0 + i); this.e[0] = this.e[1] = this.e[3] = 0; this.e[2] = 7; return this; }
  /** Moulded band around an opening: g wide, d proud of the wall. open: no lower side (doors). */
  band(w, h, g, d, col = 0xe8e5dc, { open = false, o = 0, sill = g } = {}) { this.trim(col); const A = outline(h), B = outline(wider(h, g, open ? 0 : sill)), n = A.length, on = Arch.on; for (let i = open ? 1 : 0; i < n; i++) { const j = (i + 1) % n; if (Math.hypot(B[i][0] - B[j][0], B[i][1] - B[j][1]) < 1e-4) continue; this.quadN(on(w, A[i][0], A[i][1], o + d), on(w, A[j][0], A[j][1], o + d), on(w, B[j][0], B[j][1], o + d), on(w, B[i][0], B[i][1], o + d), w.nu, 0, w.nv); for (const [R, g2] of [[B, 1], [A, -1]]) { const dx = R[j][0] - R[i][0], dy = R[j][1] - R[i][1], l = Math.hypot(dx, dy); if (l < 1e-4) continue; const ns = dy / l * g2, ny = -dx / l * g2; this.quadN(on(w, R[i][0], R[i][1], o + d), on(w, R[j][0], R[j][1], o + d), on(w, R[j][0], R[j][1], o), on(w, R[i][0], R[i][1], o), ns * w.tu, ny, ns * w.tv); } } return this; }
  /** Straight moulding along a wall between s0 and s1: h high, d proud. */
  ledge(w, s0, s1, y, h, d, col, o = 0) { this.trim(col); const on = Arch.on, A = (s, q, t) => on(w, s, y + t * h, o + q * d); this.quadN(A(s0, 1, 0), A(s1, 1, 0), A(s1, 1, 1), A(s0, 1, 1), w.nu, 0, w.nv); this.quadN(A(s0, 0, 1), A(s1, 0, 1), A(s1, 1, 1), A(s0, 1, 1), 0, 1, 0); this.quadN(A(s0, 0, 0), A(s1, 0, 0), A(s1, 1, 0), A(s0, 1, 0), 0, -1, 0); for (const [s, g] of [[s0, -1], [s1, 1]]) this.quadN(A(s, 0, 0), A(s, 1, 0), A(s, 1, 1), A(s, 0, 1), w.tu * g, 0, w.tv * g); return this; }
  /** Lead or stone lights in a pointed window: n lancets, a circle on top. */
  tracery(w, h, o, col, n = 2, t = 0.09, d = 0.12) {
    this.trim(col); const on = Arch.on, rise = h.rise ?? h.w * 0.866, sp = h.y + h.h - rise, lw = h.w / n, a = h.s - h.w / 2, P = (s, y) => on(w, s, y, o); for (let i = 1; i < n; i++) this.strut(P(a + lw * i, h.y), P(a + lw * i, sp + (n === 2 ? lw * 0.5 : lw * 0.3)), t, d);
    for (let i = 0; i < n; i++) { const q = outline({ s: a + lw * (i + 0.5), w: lw, y: sp - 0.1, h: 0.1 + lw * 0.85, arch: 'point', rise: lw * 0.85 }, 4); for (let k = 2; k < q.length - 1; k++) this.strut(P(...q[k]), P(...q[k + 1]), t, d); }
    if (n > 1) { const r = h.w * (n === 2 ? 0.2 : 0.19), cy = sp + rise * 0.56, m = 12; for (let i = 0; i < m; i++) this.strut(P(h.s + Math.cos(i / m * TAU) * r, cy + Math.sin(i / m * TAU) * r), P(h.s + Math.cos((i + 1) / m * TAU) * r, cy + Math.sin((i + 1) / m * TAU) * r), t, d); } return this;
  }
  /** Pitched roof over a rectangle. along: 'u' or 'v' = direction of the ridge. Eaves stick out by over, gable ends by end. */
  gable(u0, u1, v0, v1, y0, y1, along, look, { over = 0.4, end = 0.25, th = 0.18, trim = 0xd9d6cc, under = null } = {}) {
    const V = along === 'v', half = (V ? u1 - u0 : v1 - v0) / 2, mid = V ? (u0 + u1) / 2 : (v0 + v1) / 2, a = (V ? v0 : u0) - end, b = (V ? v1 : u1) + end, k = (y1 - y0) / half, P = (s, q, y) => (V ? [mid + q, y, s] : [s, y, mid + q]), O = half + over, lo = y0 - over * k, N = 1 / Math.hypot(1, k);
    for (const g of [1, -1]) { const n = V ? [g * k * N, N, 0] : [0, N, g * k * N]; this.look(look); this.quadN(P(a, g * O, lo + th), P(b, g * O, lo + th), P(b, 0, y1 + th), P(a, 0, y1 + th), ...n); if (under) this.look(under); else this.trim(trim); this.quadN(P(a, g * O, lo), P(b, g * O, lo), P(b, 0, y1), P(a, 0, y1), -n[0], -n[1], -n[2]); this.trim(trim); this.quadN(P(a, g * O, lo), P(b, g * O, lo), P(b, g * O, lo + th), P(a, g * O, lo + th), ...(V ? [g, 0, 0] : [0, 0, g])); for (const [s, q] of [[a, -1], [b, 1]]) this.quadN(P(s, g * O, lo), P(s, 0, y1), P(s, 0, y1 + th), P(s, g * O, lo + th), ...(V ? [0, 0, q] : [q, 0, 0])); }
    this.look(look); this.strut(P(a, 0, y1 + th), P(b, 0, y1 + th), 0.24, 0.12); return this;
  }
  /** Hipped roof over a rectangle: ridge along the longer side, or a flat top when cut < 1. */
  hip(u0, u1, v0, v1, y0, y1, look, { over = 0.5, th = 0.2, trim = 0xd9d6cc, cut = 1 } = {}) {
    const w = (u1 - u0) / 2 + over, d = (v1 - v0) / 2 + over, mu = (u0 + u1) / 2, mv = (v0 + v1) / 2, m = Math.min(w, d) * cut, iu = w - m, iv = d - m, e = y0 + 0.02, C = (g, h, a, b, y) => [mu + g * a, y, mv + h * b]; this.look(look); for (const [g1, h1, g2, h2] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) { const nu = (g1 + g2) / 2, nv = (h1 + h2) / 2, k = (y1 - y0) / m, l = Math.hypot(1, k); const a = C(g1, h1, w, d, e + th), b = C(g2, h2, w, d, e + th), c = C(g2, h2, iu, iv, y1 + th), q = C(g1, h1, iu, iv, y1 + th); this.quadN(a, b, c, q, nu * k / l, 1 / l, nv * k / l); }
    if (cut < 1) this.flat([[mu - iu, mv - iv], [mu + iu, mv - iv], [mu + iu, mv + iv], [mu - iu, mv + iv]], y1 + th); this.trim(trim); this.prism([[mu - w, mv - d], [mu + w, mv - d], [mu + w, mv + d], [mu - w, mv + d]], e, e + th, { top: false, bottom: true }); return this;
  }
  /** Flat roof with a low wall round it. */
  deck(poly, y, col = 0x4a4c4e, { rise = 0.45, t = 0.25, edge = 0x55585a, out = null } = {}) { let A = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; A += p[0] * q[1] - q[0] * p[1]; } const P = A > 0 ? poly : [...poly].reverse(); this.set(ROOF.FELT, SK.ROOF, col, 7); this.flat(P, y); for (let i = 0; i < P.length; i++) { const w = { a: P[i], b: P[(i + 1) % P.length] }; if (len2(w.a, w.b) < 0.05) continue; if (out) { this.wall({ ...w, y0: y, y1: y + rise, t, out, inn: out, rev: null }); this.trim(edge); } else { this.trim(edge); } const L = len2(w.a, w.b), tu = (w.b[0] - w.a[0]) / L, tv = (w.b[1] - w.a[1]) / L, W = { a: w.a, tu, tv, nu: tv, nv: -tu }, on = Arch.on; this.quadN(on(W, 0, y + rise, 0.05), on(W, L, y + rise, 0.05), on(W, L, y + rise, -t), on(W, 0, y + rise, -t), 0, 1, 0); this.quadN(on(W, 0, y + rise - 0.14, 0.05), on(W, L, y + rise - 0.14, 0.05), on(W, L, y + rise, 0.05), on(W, 0, y + rise, 0.05), tv, 0, -tu); if (!out) { this.quadN(on(W, 0, y - 0.1, 0.03), on(W, L, y - 0.1, 0.03), on(W, L, y + rise, 0.03), on(W, 0, y + rise, 0.03), tv, 0, -tu); this.quadN(on(W, 0, y, -t), on(W, L, y, -t), on(W, L, y + rise, -t), on(W, 0, y + rise, -t), -tv, 0, tu); } } return this; }
  /** Steps going up along -v (towards the building) in front of a wall: n steps, each run deep. u middle, v0 = edge at the top. */
  steps(u, v0, w, y1, y0, run = 0.32, col = 0xa9a7a0) { const n = Math.max(1, Math.round((y1 - y0) / 0.17)), h = (y1 - y0) / n; this.stone(col); for (let i = 0; i < n; i++) { const top = y1 - i * h, d = run * (i + 1); this.block(u, v0 + d / 2 - run / 2 + 0.0, y0 - 0.3, w + i * run * 1.2, top - y0 + 0.3, d + run, 0); } return n; }
}

// ---- materials of our own ----------------------------------------------------------------------------------------------------------
let GLASS = null; const uDay = { value: 1 };
/** See-through panes of rooms you can walk into. */
export function glassMat() { return GLASS ||= Object.assign(patchMaterial(new THREE.MeshStandardMaterial({ color: 0x0a0d0e, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), { key: 'centre-glass', fragment: { lights_physical_fragment: 'material.specularColorBlended = vec3( .07 ); material.specularColor = vec3( .07 );', opaque_fragment: '{ float sp = max( max( reflectedLight.directSpecular.r + reflectedLight.indirectSpecular.r, reflectedLight.directSpecular.g + reflectedLight.indirectSpecular.g ), reflectedLight.directSpecular.b + reflectedLight.indirectSpecular.b ); gl_FragColor.a = clamp( .10 + sp * .6, .1, .9 ); gl_FragColor.rgb = outgoingLight / gl_FragColor.a * .9; }' }, poly: { fragment: { opaque_fragment: 'gl_FragColor = vec4( outgoingLight / max( diffuseColor.rgb, vec3( 1e-4 ) ) * vec3( .16, .24, .32 ), .25 );' } } }), { name: 'centre-glass' }); }
/** Lamps and screens: vertex colour is the light they give. Brighter after dark. */
/** Leaded church glass, seen from inside: it glows with the daylight behind it. Vertex colour = seed, width / 10, theme. uv = metres from the foot of the window. The motifs are our own. */
let STAIN = null; export function stainMat() { return STAIN ||= Object.assign(patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: THREE.DoubleSide }), { key: 'centre-stain', vertexPars: 'varying vec2 vQ;', vertex: { begin_vertex: 'vQ = uv;' }, fragmentPars: `varying vec2 vQ; vec3 sg = vec3( 0. ); float sH( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 4375.85 ); }
float sL( float d, float w, float px ) { return 1. - smoothstep( w - px, w + px, abs( d ) ); }`, fragment: { color_fragment: `{ vec2 p = vQ; float w = vColor.g * 10., sd = floor( vColor.r * 60. ), th = vColor.b, px = max( distance( vSLWorld, cameraPosition ) * .0009, .002 ), lead = 0.; vec3 red = vec3( .72, .05, .04 ), blue = vec3( .05, .14, .62 ), gold = vec3( .90, .56, .10 ), green = vec3( .08, .40, .17 ), pale = vec3( .86, .82, .58 ), c;
  vec2 k = vec2( p.x + p.y * .62, p.x - p.y * .62 ) / .22, i = floor( k ), f = abs( fract( k ) - .5 ); float r = sH( i + sd ); c = mix( pale, r > .86 ? gold : r > .74 ? vec3( .55, .72, .60 ) : r > .66 ? vec3( .52, .62, .80 ) : pale, .9 ) * ( .62 + .38 * sH( i * 1.7 ) ); lead = sL( .5 - max( f.x, f.y ), .035, px * 5. );
  float bx = w * .5 - abs( p.x ), b = floor( p.y / .34 ); if ( bx < .15 ) { c = mod( b, 2. ) < 1. ? red : blue; if ( mod( b, 4. ) > 2.5 ) c = green; lead = max( sL( bx - .15, .012, px ), sL( fract( p.y / .34 ) * .34, .012, px ) ); }
  float R = min( w * .33, .62 ), P = R * 2.9, y = p.y - .55 * P, n = floor( y / P + .5 ); vec2 q = vec2( p.x, y - n * P ); float d = length( q ), a = atan( q.y, q.x ), m = mod( n + sd, 3. ); if ( d < R && w > .6 ) { vec3 g = m < 1. ? blue : m < 2. ? red : green, h = m < 1. ? red : gold; float pet = R * ( .42 + .24 * cos( a * ( m < 1. ? 4. : m < 2. ? 6. : 8. ) ) ); c = d > R * .84 ? gold : d < pet ? h * ( .7 + .3 * sin( d * 40. ) ) : g; if ( d < R * .16 ) c = pale; lead = max( max( sL( d - R + .008, .014, px ), sL( d - R * .84, .010, px ) ), max( sL( d - pet, .012, px ), sL( d - R * .16, .009, px ) ) ); if ( d > R * .16 && d < R * .84 ) lead = max( lead, sL( ( abs( fract( a / 6.2832 * 8. ) - .5 ) - .5 ) * d * .78, .008, px ) ); if ( th > .5 && n == 1. ) { vec2 z = abs( q - vec2( 0., R * .08 ) ); if ( z.x < R * .09 && z.y < R * .62 || abs( q.y - R * .24 ) < R * .09 && z.x < R * .38 ) { c = gold * 1.25; lead = 0.; } } }
  sg = c * ( 1. - lead ) * ( .8 + .3 * slNoise( p * 9. ) ); diffuseColor.rgb = vec3( .018 ) + sg * .05; }`, emissivemap_fragment: 'totalEmissiveRadiance += sg * ( uSkyAmb * .85 + uSunCol * .05 ) * ( 1. - uNight ) + sg * uNight * .012;' } }), { name: 'centre-stain' }); }
export class Stains { constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  add(w, h, o, theme = 0) { const P = outline(h), on = Arch.on, V = P.map((q) => on(w, q[0], q[1], o)); for (let i = 1; i < P.length - 1; i++) for (const k of [0, i, i + 1]) { this.p.push(...V[k]); this.n.push(-w.nu, 0, -w.nv); this.u.push(P[k][0] - h.s, P[k][1] - h.y); this.c.push(((h.s * 7.3 + h.y * 3.1 + 50) % 20) / 20, h.w / 10, theme); } }
  mesh() { if (!this.p.length) return null; const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); const m = new THREE.Mesh(g, stainMat()); m.name = 'stained'; return m; } }
let GLOW = null; export function glowMat() { return GLOW ||= Object.assign(patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), { key: 'centre-glow', fragment: { emissivemap_fragment: 'totalEmissiveRadiance += vColor.rgb * mix( .85, 1.6, uNight );' } }), { name: 'glow' }); }

// ---- signs: every word of the centre in one picture --------------------------------------------------------------------------------
const SW = 2048, SH = 2048, SIGN = { map: new Map(), x: 4, y: 4, row: 0, cv: null, tex: null, mat: null };
function atlas() { if (SIGN.cv) return SIGN; SIGN.cv = document.createElement('canvas'); SIGN.cv.width = SW; SIGN.cv.height = SH; SIGN.g = SIGN.cv.getContext('2d'); SIGN.tex = new THREE.CanvasTexture(SIGN.cv); SIGN.tex.colorSpace = THREE.SRGBColorSpace; SIGN.tex.anisotropy = 8; SIGN.mat = patchMaterial(new THREE.MeshStandardMaterial({ map: SIGN.tex, roughness: 0.55, alphaTest: 0.45 }), { key: 'centre-sign', fragment: { emissivemap_fragment: 'totalEmissiveRadiance += diffuseColor.rgb * uNight * .55;' } }); SIGN.mat.name = 'centre-sign'; return SIGN; }
/** Draws a text once: { u0, v0, u1, v1, k: width / height }. o: { fg, bg, px, pad, bold } */
export function word(text, o = {}) {
  const S = atlas(), key = text + '|' + (o.fg || '') + (o.bg || '') + (o.px || '') + (o.draw ? 'd' : ''), had = S.map.get(key); if (had) return had; const g = S.g, px = o.px || 44, pad = o.pad ?? Math.round(px * (o.bg ? 0.35 : 0.12)), font = `${o.bold === false ? '' : '600 '}${px}px "Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif`; g.font = font; const L = text.split('\n'), w = Math.ceil(o.w || Math.max(...L.map((t) => g.measureText(t).width)) + pad * 2), h = Math.ceil(o.h || px * 1.16 * L.length + pad * 1.2);
  if (S.x + w + 6 > SW) { S.x = 4; S.y += S.row + 6; S.row = 0; } if (S.y + h > SH) { console.warn('centre: sign picture is full', text); return { u0: 0, v0: 0, u1: 0.001, v1: 0.001, k: w / h }; } const x = S.x, y = S.y; S.x += w + 6; S.row = Math.max(S.row, h); if (o.bg) { g.fillStyle = o.bg; g.fillRect(x - 2, y - 2, w + 4, h + 4); } else { g.fillStyle = (o.fg || '#fff'); g.globalAlpha = 0.004; g.fillRect(x, y, w, h); g.globalAlpha = 1; } g.fillStyle = o.fg || '#ffffff'; g.textBaseline = 'middle'; g.font = font; if (o.draw) o.draw(g, x, y, w, h); else { g.textAlign = o.left ? 'left' : 'center'; L.forEach((t, i) => g.fillText(t, o.left ? x + pad : x + w / 2, y + h / 2 + (i - (L.length - 1) / 2) * px * 1.16)); }
  S.tex.needsUpdate = true; const r = { u0: x / SW, v0: 1 - (y + h) / SH, u1: (x + w) / SW, v1: 1 - y / SH, k: w / h }; S.map.set(key, r); return r;
}
/** Collects sign boards of a place into one mesh. */
export class Signs {
  constructor() { this.l = []; }
  /** Middle u, y, v; height h; a = yaw it looks to; o as in word(). both: readable from behind as well. */
  add(text, u, y, v, h, a = 0, o = {}) { const r = word(text, o), w = o.width || h * r.k; for (const q of o.both ? [0, PI] : [0]) { const g = new THREE.PlaneGeometry(w, h), t = g.attributes.uv; for (let i = 0; i < 4; i++) t.setXY(i, t.getX(i) ? r.u1 : r.u0, t.getY(i) ? r.v1 : r.v0); if (o.tilt) g.rotateX(o.tilt); g.rotateY(a + q); g.translate(u + Math.sin(a + q) * 0.012, y, v + Math.cos(a + q) * 0.012); this.l.push(g); } return w; }
  build() { if (!this.l.length) return null; const m = new THREE.Mesh(mergeGeos(this.l), atlas().mat); m.receiveShadow = true; m.name = 'signs'; return m; }
}

// ---- the place ----------------------------------------------------------------------------------------------------------------------
const nap = () => new Promise((r) => setTimeout(r, 0));
/** One door or a pair, kept by Site. Opens by itself when somebody comes near, unless it is locked. */
class Door {
  constructor(site, o) { Object.assign(this, { k: 0, want: 0, w: 1.1, h: 2.2, y: 0, a: 0, two: false, slide: false, auto: true, locked: false, r: 2.1, side: 1, style: 'wood', col: 0x5a3a26 }, o); this.site = site; this.leaves = []; this.col3 = null; this.closing = 0; }
  build(group) {
    const n = this.two ? 2 : 1, lw = this.w / n, c = Math.cos(this.a), s = Math.sin(this.a); for (let i = 0; i < n; i++) { const g = i ? -1 : 1, piv = new THREE.Group(), k = leaf(lw - 0.012, this.h - 0.02, this.style, this.col, g, this.arch && { n, i, w: this.w, rise: this.rise, arch: this.arch }), m = k.build(); piv.add(m); const e = -g * this.w / 2; piv.position.set(this.u + e * c, this.y, this.v - e * s); piv.userData = { e, g }; m.traverse((q) => { if (q.isMesh) { limitShadow(q, 1); q.receiveShadow = true; } }); group.add(piv); this.leaves.push(piv); } this.pose(); this._solid();
  }
  pose() { const k = this.k * this.k * (3 - 2 * this.k), c = Math.cos(this.a), s = Math.sin(this.a); for (const p of this.leaves) { const { e, g } = p.userData; if (this.up) { p.position.set(this.u + e * c, this.y + k * (this.h - 0.18), this.v - e * s); p.rotation.y = this.a; } else if (this.slide) { const d = e - g * k * (this.w / this.leaves.length - 0.06); p.position.set(this.u + d * c + (this.off || 0) * s, this.y, this.v - d * s + (this.off || 0) * c); p.rotation.y = this.a; } else p.rotation.y = this.a + g * this.side * k * 1.5; } }
  _solid() { const shut = this.k < (this.up ? 0.62 : 0.45); if (shut && !this.col3) { const p = this.site.at(this.u, this.v, this.y + this.h / 2); this.col3 = G.physics.addBox({ x: p.x, y: p.y, z: p.z, rot: this.site.rot + this.a, hx: this.w / 2, hy: this.h / 2, hz: 0.06, tag: 'door', data: this }); } else if (!shut && this.col3) { G.physics.remove(this.col3); this.col3 = null; } }
  open(on = true) { this.hold = on; this.want = on ? 1 : 0; if (on) this.locked = false; } lock(on = true) { this.locked = on; if (on) { this.want = 0; this.hold = false; } } get isOpen() { return this.k > 0.5; }
  tick(dt, who) {
    if (this.auto && !this.locked) { let near = !!this.hold; if (!near) for (const p of who) { const dx = p[0] - this.u, dz = p[2] - this.v; if (dx * dx + dz * dz < this.r * this.r && Math.abs(p[1] - this.y) < 1.6) { near = true; break; } } if (near) { this.closing = 1.1; if (!this.want) { this.want = 1; this.sound('door_open'); } } else if (this.want && (this.closing -= dt) <= 0) this.want = 0; }
    if (this.k !== this.want) { const v = (this.up ? 0.5 : this.slide ? 1.9 : 1.7) * dt; this.k = this.k < this.want ? Math.min(this.want, this.k + v) : Math.max(this.want, this.k - v); if (this.k === 0) this.sound('door_close'); this.pose(); this._solid(); }
  }
  sound(n) { const p = this.site.at(this.u, this.v, this.y + 1); G.audio?.play?.(n, { x: p.x, y: p.y, z: p.z, vol: this.slide ? 0.35 : 0.7 }); }
  free() { if (this.col3) G.physics.remove(this.col3); this.col3 = null; this.leaves.length = 0; }
}
/** Door leaf hung at its left edge (g = 1) or right edge (g = -1), standing in the plane z = 0. */
function leaf(w, h, style, col, g, arch) {
  const k = new Kit(), X = g * w / 2, b = (bw, bh, bd, o) => k.box(bw, bh, bd, { seg: 0, ...o, x: X + (o.x || 0) * 1 });
  if (style === 'glass') { const f = 0.07; for (const e of [-1, 1]) b(f, h, 0.05, { x: e * (w - f) / 2, y: h / 2, color: col, mat: 'satin' }); b(w - f * 2, f, 0.05, { y: h - f / 2, color: col, mat: 'satin' }); b(w - f * 2, 0.16, 0.05, { y: 0.08, color: col, mat: 'satin' }); k.geo(new THREE.PlaneGeometry(w - f * 2, h - 0.2), { x: X, y: h / 2 + 0.05, color: 0xffffff, mat: glassMat() }); b(0.03, 0.9, 0.03, { x: g * (w / 2 - 0.13), y: 1.1, z: 0.055, color: 0xb9bcbe, mat: 'metal' }); b(0.03, 0.9, 0.03, { x: g * (w / 2 - 0.13), y: 1.1, z: -0.055, color: 0xb9bcbe, mat: 'metal' }); return k; }
  if (style === 'roll') { const n = Math.round(h / 0.28); b(w, h, 0.03, { y: h / 2, color: col, mat: 'satin' }); for (let i = 0; i < n; i++) b(w, 0.02, 0.05, { y: (i + 1) * h / n - 0.01, color: new THREE.Color(col).multiplyScalar(0.7).getHex(), mat: 'satin' }); return k; }
  if (style === 'bars') { for (let i = 0; i <= Math.round(w / 0.12); i++) k.cyl(0.013, 0.013, h - 0.08, { x: g * (0.03 + i * (w - 0.06) / Math.round(w / 0.12)), y: h / 2, n: 8, color: col, mat: 'dull' }); for (const y of [0.05, h * 0.36, h * 0.52, h - 0.04]) b(w, 0.06, 0.03, { y, color: col, mat: 'dull' }); b(0.16, 0.24, 0.06, { x: g * (w / 2 - 0.1), y: 1.02, color: 0x55585a, mat: 'dull' }); return k; }
  if (style === 'steel') { b(w, h, 0.06, { y: h / 2, color: col, mat: 'satin' }); b(w * 0.5, 0.14, 0.075, { y: 1.55, color: 0x20262a, mat: 'gloss' }); b(0.14, 0.03, 0.12, { x: g * (w / 2 - 0.12), y: 1.05, color: 0xb9bcbe, mat: 'metal' }); b(w * 0.4, 0.05, 0.08, { y: 0.95, color: new THREE.Color(col).multiplyScalar(0.8).getHex(), mat: 'satin' }); return k; }
  if (arch) { const o = outline({ s: 0, w: arch.w, y: 0, h, arch: arch.arch, rise: arch.rise }, 7), half = o.filter((p) => (arch.n === 1 ? true : g > 0 ? p[0] <= 1e-3 : p[0] >= -1e-3)); if (arch.n > 1) half.push([0, h], [0, 0]); const e = g > 0 ? arch.w / 2 : -arch.w / 2; const P = half.map((p) => [p[0] + e, p[1]]).sort(() => 0); const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length; P.sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx)); const Q = P.filter((p, i) => i === 0 || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 0.01); k.slab(Q, 0.05, { z: -0.025, color: col, bevel: 0, mat: 'wood' }); const n = Math.round(w / 0.16); for (let i = 1; i < n; i++) { const x = g * i * w / n, top = topAt(Q, x) - 0.03; b(0.012, top, 0.062, { x: x - X, y: top / 2, color: new THREE.Color(col).multiplyScalar(0.55).getHex(), mat: 'wood' }); } for (const y of [h * 0.14, h * 0.4, h * 0.64]) { b(w * 0.86, 0.075, 0.075, { x: -g * w * 0.06, y, color: 0x26282a, mat: 'dull' }); } k.ring(0.075, 0.012, { x: g * (w - 0.14), y: 1.12, z: 0.05, color: 0x2b2d2f, mat: 'dull', n: 14 }); k.ring(0.075, 0.012, { x: g * (w - 0.14), y: 1.12, z: -0.05, color: 0x2b2d2f, mat: 'dull', n: 14 }); return k; }
  b(w, h, 0.05, { y: h / 2, color: col, mat: 'satin', seg: 1, r: 0.006 }); const dk = new THREE.Color(col).multiplyScalar(0.86).getHex(), P = style === 'panel' ? [[0.27, 0.42], [0.72, 0.44]] : []; for (const [y, ph] of P) for (const z of [-1, 1]) b(w * 0.68, h * ph * 0.82, 0.012, { y: h * y, z: z * 0.028, color: dk, mat: 'satin' }); for (const z of [-1, 1]) { b(0.13, 0.02, 0.02, { x: g * (w / 2 - 0.13), y: 1.05, z: z * 0.06, color: 0xb9bcbe, mat: 'metal' }); b(0.045, 0.16, 0.012, { x: g * (w / 2 - 0.08), y: 1.03, z: z * 0.03, color: 0xb9bcbe, mat: 'metal' }); } return k;
}
const topAt = (P, x) => { let t = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] <= x && b[0] >= x) || (b[0] <= x && a[0] >= x)) { const k = Math.abs(b[0] - a[0]) < 1e-6 ? 0 : (x - a[0]) / (b[0] - a[0]); t = Math.max(t, a[1] + (b[1] - a[1]) * k); } } return t; };

/**
 * A hand-built place. Subclasses fill in *draw(o) and *fit(i), generators that yield between chunks of work.
 *   draw: the outside, o = { S: Arch, P: Arch of windows that stay, D: Arch of windows and doors that are replaced by real ones inside `enter`; only within `near` metres: F: Arch of fine details, K: Kit, T: Signs }
 *   fit: the inside and small outside details, i = { S, K, T, L: Arch of see-through panes, W: Kit for things that glow }
 * wall colliders and floors registered in draw hold from `touch` metres on, those from fit only while the inside stands.
 */
export class Site extends Hero {
  constructor(name, x, z, y, rot, o = {}) { super(name, x, z, { ...o }); this.gy = y; this.rot = rot; this.c = Math.cos(rot); this.s = Math.sin(rot); this.sol = []; this.live = []; this.isol = []; this.ilive = []; this.doors = []; this.roomsOf = []; this.acts = []; this.lampsOf = []; this.phase = 'out'; this.shut = null; this.doorById = {}; this._who = []; this.stat = { out: 0, in: 0 }; this.near = o.near ?? 260; }
  update(dt, x, z) { super.update(dt, x, z); if (this.fine) this.fine.visible = this.d < this.near; }
  /** World position of a local point, with a direction: { x, y, z, rot }. */
  at(u, v, y = 0, a = 0, more = null) { const p = { x: this.x + u * this.c + v * this.s, y: this.gy + y, z: this.z - u * this.s + v * this.c, rot: this.rot + a }; return more ? Object.assign(p, more) : p; }
  local(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.c - dz * this.s, dx * this.s + dz * this.c]; }
  /** Ground of the map at a local point, relative to the place's level. */
  ground(u, v) { const p = this.at(u, v); return G.world.baseAt(p.x, p.z) - this.gy; }
  *draw() {} *fit() {}
  // ---- things to bump into and to stand on, all in local coordinates
  _reg(f) { const l = this.phase === 'out' ? this.sol : this.isol; l.push(f); const live = this.phase === 'out' ? this.live : this.ilive; if (this.phase === 'out' ? this.on && this.built : this.inBuilt) live.push(f()); }
  /** Box by middle u, v, bottom y0, whole sizes, turned by a. */
  hit(u, v, y0, w, h, d, a = 0, o = {}) { const p = this.at(u, v, y0 + h / 2); this._reg(() => { const c = G.physics.addBox({ x: p.x, y: p.y, z: p.z, rot: this.rot + a, hx: w / 2, hy: h / 2, hz: d / 2, tag: 'wall', data: this, ...o }); return () => G.physics.remove(c); }); }
  post(u, v, y0, y1, r, o = {}) { const p = this.at(u, v); this._reg(() => { const c = G.physics.addCylinder({ x: p.x, z: p.z, y0: this.gy + y0, y1: this.gy + y1, r, tag: 'pole', data: this, ...o }); return () => G.physics.remove(c); }); }
  floor(poly, y, surface = SURF.FLOOR, hole = null) { const P = poly.map((q) => { const p = this.at(q[0], q[1]); return [p.x, p.z]; }); this._reg(() => { const f = G.world.addFloor(P, this.gy + y, { surface, data: this, hole: hole && ((x, z) => { const l = this.local(x, z); return hole(l[0], l[1]); }) }); return () => G.world.removePatch(f); }); }
  ramp(a, b, w, surface = SURF.FLOOR, ext = 0.02) { const A = this.at(a[0], a[2], a[1]), B = this.at(b[0], b[2], b[1]); this._reg(() => { const f = G.world.addRamp({ a: [A.x, A.y, A.z], b: [B.x, B.y, B.z], w, surface, data: this, ext }); return () => G.world.removePatch(f); }); }
  /** Colliders of a wall made with Arch.wall: solid between its doorways, a beam above them. low: openings with a sill lower than this are closed off by the glass. */
  hold(w, o = {}) {
    const t = w.t ?? 0.35, y0 = w.y0 - (o.down ?? 0.5), y1 = w.top ? Math.min(...w.top.map((q) => q[1]), w.y1 ?? 1e9) : w.y1, a = Math.atan2(-w.tv, w.tu), box = (s0, s1, b, h) => { if (s1 - s0 < 0.03 || h - b < 0.05) return; const p = Arch.on(w, (s0 + s1) / 2, 0, -t / 2); this.hit(p[0], p[2], b, s1 - s0, h - b, t, a, o); }; let s = 0; const D = (w.holes || []).filter((h) => h.y <= w.y0 + 0.02 && !h.solid).sort((p, q) => p.s - q.s); for (const d of D) { box(s, d.s - d.w / 2, y0, y1); box(d.s - d.w / 2, d.s + d.w / 2, d.y + d.h, y1); s = d.s + d.w / 2; } box(s, w.L, y0, y1);
  }
  // ---- rooms, doors, lights, things to do
  /** w, d, h between the inner faces. The light of a room fades out over its last 3.5 %, so the box is made that much larger. */
  room(id, name, kind, u, v, y, w, d, h, o = {}) { const p = this.at(u, v, y - 0.03 - h * 0.018), r = { id, name, kind, x: p.x, y: p.y, z: p.z, rot: this.rot, w: w * 1.037, d: d * 1.037, h: h * 1.037 + 0.06, anchors: {}, site: this, ...o }; if (o.turn) r.rot += o.turn; this.roomsOf.push(r); return r; }
  door(id, o) { const d = new Door(this, o); d.id = id; this.doors.push(d); this.doorById[id] = d; return d; }
  act(o) { this.acts.push(o); return o; }
  /** Real light while somebody is near. */
  lamp(u, y, v, o = {}) { const p = this.at(u, v, y); this.lampsOf.push({ x: p.x, y: p.y, z: p.z, color: 0xffe0b8, intensity: 24, range: 12, priority: 2, ...o }); }
  // ---- meshes
  shellMesh(S, cascade, name) { if (!S.n) return null; const m = G.houses.mesh(S.done(), cascade); m.position.set(this.x, this.gy, this.z); m.name = name; return m; }
  kitMesh(K, cascade = 1, cast = true) { const g = K.build({ cast }); g.position.set(this.x, this.gy, this.z); g.rotation.y = this.rot; g.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; if (cast && cascade < 3) limitShadow(m, cascade); if (m.material.transparent) m.castShadow = false; } }); return g; }
  async *_run(gen, tag) { let t0 = performance.now(), sum = 0, worst = 0; for (;;) { const r = gen.next(); const n = performance.now(); if (r.done) { sum += n - t0; break; } if (n - t0 > 3) { sum += n - t0; worst = Math.max(worst, n - t0); await nap(); t0 = performance.now(); } } this.stat[tag] = Math.round(sum * 10) / 10; }
  async _work(gen, tag) { for await (const _ of this._run(gen, tag)) void _; }
  _group() { const g = new THREE.Group(); g.name = this.name; return g; }
  async outside() {
    this.built = false; this.sol.length = 0; this.phase = 'out'; const o = { S: new Arch(this.rot, 9000), P: new Arch(this.rot, 1500), D: new Arch(this.rot, 500), F: new Arch(this.rot, 4000), K: new Kit(), T: new Signs() }; await this._work(this.draw(o), 'out'); const g = this._group(), add = (m) => m && g.add(m); add(this.shellMesh(o.S, 3, 'body')); await nap(); const p = this.shellMesh(o.P, 3, 'panes'); if (p) p.castShadow = false; add(p); const d = this.shut = this.shellMesh(o.D, 3, 'shut'); if (d) { d.castShadow = false; d.visible = !this.in; } add(d); const N = this.fine = this._group(); await nap(); const f = this.shellMesh(o.F, 2, 'fine'); if (f) N.add(f); if (o.K.parts.size) N.add(this.kitMesh(o.K, 2)); const t = o.T.build(); if (t) { t.position.set(this.x, this.gy, this.z); t.rotation.y = this.rot; N.add(t); } N.visible = this.d < this.near; g.add(N); this.built = true; if (this.on) this._hold(true); return g;
  }
  _hold(on) { if (!this.built && on) return; for (const f of this.live) f(); this.live.length = 0; if (on) for (const f of this.sol) this.live.push(f()); }
  solid(on) { this._hold(on); }
  async inside() {
    this.phase = 'in'; this.inBuilt = false; this.isol.length = 0; this.inst = []; const i = { S: new Arch(this.rot, 9000), L: new Arch(this.rot, 200), K: new Kit(), T: new Signs(), W: new Kit(), X: [], M: [] }; await this._work(this.fit(i), 'in'); const g = this._group(), add = (m) => m && g.add(m); await nap(); const s = this.shellMesh(i.S, 1, 'inside'); add(s); if (i.L.n) { const m = new THREE.Mesh(glassGeo(i.L), glassMat()); m.position.set(this.x, this.gy, this.z); m.renderOrder = 5; m.name = 'glass'; add(m); } await nap();
    for (const [m, l] of i.K.parts) { const mesh = new THREE.Mesh(mergeGeos(l), typeof m === 'string' ? kitMat(m) : m); mesh.position.set(this.x, this.gy, this.z); mesh.rotation.y = this.rot; mesh.receiveShadow = true; if (!mesh.material.transparent) limitShadow(mesh, 1); add(mesh); await nap(); } if (i.W.parts.size) { const m = new THREE.Mesh(mergeGeos([].concat(...i.W.parts.values())), glowMat()); m.position.set(this.x, this.gy, this.z); m.rotation.y = this.rot; m.name = 'glow'; add(m); } const t = i.T.build(); if (t) { t.position.set(this.x, this.gy, this.z); t.rotation.y = this.rot; add(t); }
    const ig = new THREE.Group(); ig.position.set(this.x, this.gy, this.z); ig.rotation.y = this.rot; for (const [geos, list, cascade, col] of i.X) for (const mat in geos) { const m = many(geos[mat], typeof mat === 'string' ? kitMat(mat) : mat, list, col); if (cascade >= 0) limitShadow(m, cascade); m.receiveShadow = true; ig.add(m); this.inst.push(m); } for (const m of i.M) ig.add(m); for (const d of this.doors) d.build(ig); add(ig);
    if (!this.wantin) { this.closed(); return g; } this.inBuilt = true; for (const f of this.isol) this.ilive.push(f()); for (const r of this.roomsOf) G.rooms?.add?.(r); this.actOn = this.acts.map((a) => G.interact?.add?.({ ...a })); this.lampOn = this.lampsOf.map((l) => G.lights?.request?.({ ...l })); if (this.shut) this.shut.visible = false; G.events.emit('hero-open', this); this.opened?.(); return g;
  }
  closed() { for (const f of this.ilive) f(); this.ilive.length = 0; for (const d of this.doors) d.free(); this.doors.length = 0; this.doorById = {}; if (this.inBuilt) { for (const r of this.roomsOf) G.rooms?.remove?.(r); for (const a of this.actOn || []) a && G.interact.remove(a); for (const l of this.lampOn || []) l?.free(); } this.actOn = this.lampOn = null; this.roomsOf.length = this.acts.length = this.lampsOf.length = 0; for (const m of this.inst || []) m.dispose(); this.inst = []; this.inBuilt = false; if (this.shut) this.shut.visible = true; G.events.emit('hero-close', this); }
  tick(dt, d) {
    if (!this.inBuilt || !this.doors.length) return; const W = this._who; W.length = 0; const add = (o) => { const dx = o.x - this.x, dz = o.z - this.z; W.push([dx * this.c - dz * this.s, o.y - this.gy, dx * this.s + dz * this.c]); }; if (G.player) add(G.player); if (d < 40) G.physics.actorsNear(this.x, this.z, this.r + 30, (a) => { if (a.type === 'char' && a.ref !== G.player) add(a); }); for (const q of this.doors) q.tick(dt, W); this.live2?.(dt, d);
  }
}
/** Panes of an Arch as plain geometry for the glass material. */
function glassGeo(S) { const g = S.done(), b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 4, true)); b.setIndex(new THREE.BufferAttribute(g.idx, 1)); return b; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
/** Groined vault over a rectangle: springs at y0, crown at y1, pointed. Drawn from below, with ribs. */
export function vault(S, u0, u1, v0, v1, y0, y1, look, rib = 0xd8d3c6, n = 10, t = 0.22) {
  const W = (u1 - u0) / 2, D = (v1 - v0) / 2, mu = (u0 + u1) / 2, mv = (v0 + v1) / 2, H = y1 - y0, prof = (q) => { q = Math.min(1, Math.abs(q)); return H * Math.sqrt(Math.max(0, 1 - q ** 1.75)); }, Y = (a, b) => y0 + Math.max(prof(a), prof(b)); S.look(look); const G2 = [], N = n * 2; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const a = i / n - 1, b = j / n - 1, sa = Math.sin(a * PI / 2), sb = Math.sin(b * PI / 2); G2.push([sa, sb]); }
  const at = (i, j) => { const [a, b] = G2[j * (N + 1) + i]; return [mu + a * W, Y(a, b), mv + b * D]; }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), diag = (i < n) === (j < n), T = diag ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]; for (const q of T) { const e = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], f = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]]; let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0]; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) continue; const g = ny > 0 ? -1 / l : 1 / l; S.face(q, nx * g, ny * g, nz * g); } }
  S.trim(rib); for (const g of [1, -1]) { const P = []; for (let i = 0; i <= N; i++) { const a = Math.sin((i / n - 1) * PI / 2); P.push([mu + a * W, y0 + prof(a) - t * 0.3, mv + g * a * D]); } S.bar(P, t, t); } S.lathe(mu, mv, [[0.02, y1 - 0.42], [0.3, y1 - 0.34], [0.34, y1 - 0.1]], 10);
}
/** Copies of one geometry at [[u, y, v, yaw, scale], ...]. col: optional list of colours. The geometry is shared and stays. */
export function many(geo, mat, list, col = null) { geo.userData.shared = true; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((p, i) => { _m.compose(_p.set(p[0], p[1], p[2]), _q.setFromAxisAngle(_u, p[3] || 0), _s.setScalar(p[4] || 1)); m.setMatrixAt(i, _m); if (col) m.setColorAt(i, _c.set(col[i % col.length])); }); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); return m; }
void uDay;

// ---- blocks with many windows, rooms -----------------------------------------------------------------------------------------------------
/** Direction, normal and length of a wall { a, b }. */
export function tuv(w) { w.L = len2(w.a, w.b); w.tu = (w.b[0] - w.a[0]) / w.L; w.tv = (w.b[1] - w.a[1]) / w.L; w.nu = w.tv; w.nv = -w.tu; return w; }
/** A wall along v at u, seen from side g (1: looks to +u). at(v) = place along it. */
export const long = (g, u, v0, v1) => ({ a: g > 0 ? [u, v0] : [u, v1], b: g > 0 ? [u, v1] : [u, v0], at: (v) => (g > 0 ? v - v0 : v1 - v) });
/** A wall along u at v that looks to +v (g = 1) or -v. */
export const cross = (g, v, u0, u1) => ({ a: g > 0 ? [u1, v] : [u0, v], b: g > 0 ? [u0, v] : [u1, v], at: (u) => (g > 0 ? u1 - u : u - u0) });
export const rect = (u0, u1, v0, v1) => [[u1, v1], [u0, v1], [u0, v0], [u1, v0]];
export const edges = (poly, skip = []) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]]).filter((_, i) => !skip.includes(i));
/** One flat window on a wall. The material draws its frame, depth and the room behind. st, frame: PANE and FRAME of plan.js; cas, rec in cm; room 0 office, 1 home. kind SK.SHOP: st = goods. */
export function flatPane(S, w, s, y, ww, h, { st = 1, frame = 2, cas = 0, rec = 12, room = 0, wall = 0xcccccc, kind = SK.WINDOW, lv = 0, d = 0.015 } = {}) { const x = Math.round(s * 13 + (w.a[0] * 7 + w.a[1] * 3) + lv * 31) & 255; S.set(st, kind, wall, x, room + frame * 4); S.c[3] = Math.min(15, cas) + Math.min(15, Math.round(rec / 2)) * 16; if (S.c[3] === 255) S.c[3] = 254; S.e[0] = Math.min(255, Math.round(ww * 20)); S.e[1] = Math.min(255, Math.round(h * 20)); S.e[2] = x; S.e[3] = lv; const on = Arch.on; S.quad(on(w, s + ww / 2, y, d), on(w, s - ww / 2, y, d), on(w, s - ww / 2, y + h, d), on(w, s + ww / 2, y + h, d), 0, 0, ww, h); S.c[3] = 255; S.e[0] = S.e[1] = S.e[3] = 0; S.e[2] = 7; }
/**
 * Plain walls with rows of flat windows. E: list of [a, b]. o: { y0, y1, look, levels: [{ y, h, w, gap, end, ... as flatPane }], n: storeys to repeat, sh }
 * w >= 12 makes a ribbon from end to end. levels are repeated o.n times, o.sh apart.
 */
export function facade(S, E, o) {
  const on = Arch.on; for (const [a, b] of E) { const w = tuv({ a, b }); if (w.L < 0.05) continue; S.look(o.look); S.quad(on(w, w.L, o.y0), on(w, 0, o.y0), on(w, 0, o.y1), on(w, w.L, o.y1), 0, o.y0 - (o.v0 ?? o.y0)); if (w.L < 1.6) continue;
    for (let k = 0; k < (o.n || 1); k++) for (const l of o.levels || []) { const end = l.end ?? 0.8, y = l.y + k * (o.sh || 0), P = { wall: o.look[1], lv: k + 1, ...l }; if (l.w >= 12) { const W = w.L - 2 * end, m = Math.max(1, Math.ceil(W / 12)); if (W < 1) continue; for (let i = 0; i < m; i++) flatPane(S, w, end + W / m * (i + 0.5), y, W / m, l.h, P); continue; } const gap = l.gap || l.w + 1, m = Math.floor((w.L - 2 * end + gap - l.w) / gap + 1e-6); for (let i = 0; i < m; i++) { if (l.not && l.not(i, k, m)) continue; flatPane(S, w, w.L / 2 + (i - (m - 1) / 2) * gap, y, l.w, l.h, P); } } }
}
/** Colliders along the edges of a block. */
export function holdEdges(site, E, y0, y1, t = 0.4, o = {}) { for (const [a, b] of E) { const w = tuv({ a, b, y0, y1, t }); if (w.L > 0.1) site.hold(w, { down: 0, ...o }); } }
/** Height of an outline at s. */
const roofOf = (P, s) => topAt(P.map((p) => [p[0], p[1]]), s);
/** Frame and see-through pane in an opening of a wall, arched ones too. n: panes across, bars: heights of cross bars. */
export function glaze(S, L, w, h, { n = 1, bars = [], col = 0x2b2f31, o = -0.14, f = 0.06, d = 0.08, low = 0 } = {}) {
  tuv(w); S.trim(col); const on = Arch.on, x0 = h.s - h.w / 2, x1 = h.s + h.w / 2, y0 = h.y + low, y1 = h.y + h.h, A = h.arch ? outline({ ...h, y: y0, h: h.h - low }, 5) : null, P = (s, y) => on(w, s, y, o), V = (s, a, b) => S.strut(P(s, a), P(s, b), f, d), H = (y) => S.strut(P(x0, y), P(x1, y), d, f);
  if (A) { for (let i = 0; i < A.length; i++) S.strut(P(...A[i]), P(...A[(i + 1) % A.length]), f * 1.3, d); } else { V(x0 + f / 2, y0, y1); V(x1 - f / 2, y0, y1); H(y0 + f / 2); H(y1 - f / 2); }
  for (let i = 1; i < n; i++) { const s = x0 + (x1 - x0) * i / n; V(s, y0, A ? roofOf(A, s) : y1); } for (const y of bars) H(y); L.trim(0xffffff); if (A) { const i0 = L.n; for (const q of A) L.v(...P(...q), w.nu, 0, w.nv, 0, 0); for (let i = 1; i < A.length - 1; i++) L.tri(i0, i0 + i + 1, i0 + i); } else L.quadN(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), w.nu, 0, w.nv);
}
/** Inner wall with two faces and doorways; look1 on the side of (tv, -tu), look2 on the other. */
export function part(site, S, a, b, y, h, holes = [], look1 = [WALL.PLASTER, 0xe4e1d8], look2 = look1, t = 0.14, rev = 0xd8d5cc) { const w = { a, b, y0: y, y1: y + h, t, out: look1, inn: look2, holes: holes.map((q) => ({ y, h: 2.12, w: 0.95, ...q })), rev, uv: 1 }; S.wall(w); site.hold(w, { down: 0 }); return w; }
/** Floor, ceiling and patch of a room. */
export function slab(site, S, poly, y, h, floor, ceil = [WALL.PLASTER, 0xefede7], surf = SURF.FLOOR) { S.look(floor); S.flat(poly, y); if (ceil) { S.look(ceil); S.flat(poly, y + h, false); } if (surf !== null) site.floor(poly, y, surf); }
/** Flat ceiling lamp. */
export function panel(W, u, y, v, w = 1.2, d = 0.3, col = 0xf6f1e4) { W.box(w, 0.03, d, { x: u, y: y - 0.02, z: v, color: col, seg: 0 }); }

/**
 * Outer wall of a house with rooms: look, bands, panes and colliders. holes: { s, w, y, h, arch, real: door that opens (no pane when inside stands), door: solid leaf, fake: no room behind }
 * o: { look, rev, band: width of the frame around openings or 0, col, st, frame, hold }
 */
export function outer(site, O, w, { look, rev = 0xe6e2d6, band = 0.14, col = rev, st = 1, frame = 0, hold = true, proud = 0.05, depth = 0.2, sill = band, leaf = 0x4c3324 } = {}) { const { S, D, F, P } = O; w.t ??= 0.4; S.wall({ ...w, out: look, inn: null, rev, holes: (w.holes || []).map((h) => ({ ...h, depth: h.real || h.door ? Math.max(depth, 0.3) : depth })) }); tuv(w); for (const h of w.holes || []) { const dr = h.y <= w.y0 + 0.02 || h.real || h.door; if (band) F.band(w, h, band, proud, col, { open: dr, sill }); const y = Math.max(h.y, h.foot ?? h.y), q = { ...h, y, h: h.y + h.h - y }; if (h.door || h.real) (h.fake ? P : D).pane(w, q, -Math.max(depth, 0.3) + 0.01, h.glass ? SK.SHOP : SK.DOOR, h.leaf ?? leaf, 9, 0, h.glass ? 0 : 4); else (h.fake ? P : D).pane(w, q, -depth, SK.WINDOW, w.winCol ?? 0xeeece4, 7, 0, h.st ?? st, h.lv || 0); } void frame; if (hold) site.hold(w, { down: 0 }); return w; }
/** Inner face of the same wall, with see-through windows. y1: ceiling. Leaves out openings above it. */
export function inner(site, I, w, look, { y0 = 0, y1, n = 2, col = 0xe9e6dd, bars, rev = 0xe9e6dd, holes = null } = {}) { const { S, L } = I, H = (holes || w.holes || []).filter((h) => h.y < y1 - 0.3 && !h.fake).map((h) => { const y = Math.max(h.y, h.real ? y0 : h.y); return { ...h, y, h: h.y + h.h - y, depth: w.t }; }); S.wall({ ...w, y0, y1, top: null, out: null, inn: look, rev, r0: -0.2, uv: 1, holes: H }); for (const h of H) if (!h.real && !h.door) glaze(S, L, w, h, { n: h.w > 1.0 ? n : 1, col, bars: bars ? bars(h) : h.h > 1.6 ? [h.y + h.h * 0.64] : [] }); return H; }
