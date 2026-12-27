// The street network as geometry. Pure data, runs in Node too.
// Every road end is cut back a little from its node; the hole in the middle is one patch with rounded corners. The edges of the
// carriageway become "lines": closed chains of stations that always run with the houses on their right hand side.
import { ROADS, NODES, LOTS, LANDMARKS, RAIL } from './layout.js';
import { clamp, sat, TAU, wrapAngle } from '../core/math.js';

export const STEP = 1.25;
/** Corner radius of the kerb. */
const RADIUS = { dorf: 5, bad: 6, cel: 5.5, suv: 6, shore: 6.5, open: 7 };
/** Roads in the old centre with stone setts and slab pavements. */
export const FINE = new Set(['serlas1', 'serlas2', 'maistra', 'posta']);
const O = {}, O2 = {};

/** A road end seen from its node: t runs away from the node, lateral + is on the right hand when looking away. */
class End {
  constructor(road, end) { this.road = road; this.end = end; this.w = road.w; this.L = road.path.length; const a = this.at(7, 0, []); const n = NODES[end ? road.b : road.a]; this.yaw = Math.atan2(a[0] - n[0], a[1] - n[1]); this.T = 0; }
  s(t) { return this.end ? this.L - t : t; }
  at(t, lat, out = [0, 0, 0, 0]) { const p = this.road.path.at(this.s(t), O), k = this.end ? -1 : 1, dx = p.tx * k, dz = p.tz * k; out[0] = p.x - dz * lat; out[1] = p.z + dx * lat; out[2] = dx; out[3] = dz; return out; }
}

/** Points at even distances along a polyline. */
export function even(pts, step) {
  const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const L = c[c.length - 1], n = Math.max(1, Math.round(L / step)), out = []; let j = 0;
  for (let i = 0; i <= n; i++) { const s = L * i / n; while (j < pts.length - 2 && c[j + 1] < s) j++; const t = (s - c[j]) / Math.max(1e-6, c[j + 1] - c[j]); out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]); } return out;
}
const bezier = (a, b, c, d, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k])); } return o; };

export class Line {
  constructor(kind, road, side) { this.kind = kind; this.road = road; this.side = side; this.next = this.prev = null; this.n = 0; }
  /** pts: [x, z, s, nx, nz]; the normal is worked out from the neighbours when it is missing */
  fill(pts) {
    const n = this.n = pts.length; for (const k of ['x', 'z', 's', 'nx', 'nz', 'c', 'lim']) this[k] = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = pts[i]; this.x[i] = p[0]; this.z[i] = p[1]; this.s[i] = p[2]; if (i) this.c[i] = this.c[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); if (p[3] !== undefined) { this.nx[i] = p[3]; this.nz[i] = p[4]; } else { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.nx[i] = -(b[1] - a[1]) / l; this.nz[i] = (b[0] - a[0]) / l; } }
    this.len = this.c[n - 1]; return this;
  }
  /** How far the offset lines may go out before they cross each other. */
  limits() {
    const n = this.n, k = new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), d = this.c[b] - this.c[a] || 1; k[i] = (this.nz[a] * this.nx[b] - this.nx[a] * this.nz[b]) / d; }
    for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) m = Math.max(m, -k[j]); this.lim[i] = m > 0.02 ? Math.max(0.3, 1 / m - 0.35) : 50; } this.k = k; return this;
  }
  /** Point at distance c along the line, d metres away from the road. */
  at(c, d, out = {}) { let i = clamp(Math.floor(c / this.len * (this.n - 1)), 0, this.n - 2); while (i > 0 && this.c[i] > c) i--; while (i < this.n - 2 && this.c[i + 1] < c) i++; const t = sat((c - this.c[i]) / Math.max(1e-6, this.c[i + 1] - this.c[i])), j = i + 1; let nx = this.nx[i] + (this.nx[j] - this.nx[i]) * t, nz = this.nz[i] + (this.nz[j] - this.nz[i]) * t; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const q = Math.min(d, this.lim[i] + (this.lim[j] - this.lim[i]) * t); out.x = this.x[i] + (this.x[j] - this.x[i]) * t + nx * q; out.z = this.z[i] + (this.z[j] - this.z[i]) * t + nz * q; out.nx = nx; out.nz = nz; out.tx = nz; out.tz = -nx; out.i = i; out.t = t; out.s = this.s[i] + (this.s[j] - this.s[i]) * t; return out; }
}

export function buildNet() {
  const nodes = {}, lines = [], roads = [];
  for (const id in NODES) nodes[id] = { id, x: NODES[id][0], z: NODES[id][1], inc: [], corners: [] };
  for (const r of ROADS) { const a = new End(r, 0), b = new End(r, 1); nodes[r.a].inc.push(a); nodes[r.b].inc.push(b); roads.push({ road: r, a, b, right: null, left: null }); a.info = b.info = roads[roads.length - 1]; }
  for (const id in nodes) {
    const N = nodes[id], I = N.inc.sort((p, q) => p.yaw - q.yaw), n = I.length;
    for (const e of I) e.T = 0.8; N.shape = I.map(() => null);
    if (n === 1) { const e = I[0]; e.T = id === 'chant' || id === 'sig' ? 13 : 1; N.cap = id === 'chant' || id === 'sig' ? 7 : 0; continue; }
    for (let i = 0; i < n; i++) {
      const A = I[i], B = I[(i + 1) % n], th = ((B.yaw - A.yaw) % TAU + TAU) % TAU, R = Math.min(RADIUS[A.road.zone], RADIUS[B.road.zone]), s = Math.sin(th), c = Math.cos(th); let ta, tb;
      if (th < 2.97) { const f = R / Math.tan(th / 2); ta = clamp((B.w / 2 + A.w / 2 * c) / s + f, 1, 24); tb = clamp((A.w / 2 + B.w / 2 * c) / s + f, 1, 24); } else if (th < 3.4) ta = tb = 4; else ta = tb = 1;
      N.shape[i] = [ta, tb, th]; A.T = Math.max(A.T, ta + 0.6); B.T = Math.max(B.T, tb + 0.6);
    }
  }
  // the two sides of every road
  for (const q of roads) {
    const { road, a, b } = q, L = road.path.length, s0 = Math.min(a.T, L * 0.45), s1 = L - Math.min(b.T, L * 0.45); a.T = s0; b.T = L - s1; q.s0 = s0; q.s1 = s1; const n = Math.max(2, Math.round((s1 - s0) / STEP)), rt = [], lf = [];
    for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, p = road.path.at(s, O), h = road.w / 2; rt.push([p.x - p.tz * h, p.z + p.tx * h, s, -p.tz, p.tx]); lf.push([p.x + p.tz * h, p.z - p.tx * h, s, p.tz, -p.tx]); }
    q.right = new Line('side', road, 1).fill(rt); q.left = new Line('side', road, -1).fill(lf.reverse()); lines.push(q.right, q.left);
  }
  // corners
  for (const id in nodes) {
    const N = nodes[id], I = N.inc, n = I.length;
    for (let i = 0; i < n; i++) {
      const A = I[i], B = I[(i + 1) % n], pts = []; let [ta, tb] = N.shape[i] || [A.T, A.T]; ta = Math.min(ta, A.T); tb = Math.min(tb, B.T);
      if (n === 1) {
        const e = A, d = e.at(0, 0), R = Math.max(N.cap, e.w / 2), y = Math.atan2(d[2], d[3]); if (N.cap) { const raw = [e.at(e.T, -e.w / 2), e.at(e.T - 1.5, -e.w / 2)]; for (let k = 0; k <= 16; k++) { const g = y + 0.75 + (TAU - 1.5) * k / 16; raw.push([N.x + Math.sin(g) * R, N.z + Math.cos(g) * R]); } raw.push(e.at(e.T - 1.5, e.w / 2), e.at(e.T, e.w / 2)); let q = raw.map((p) => [p[0], p[1]]); for (let r = 0; r < 3; r++) { const o = [q[0]]; for (let k = 0; k < q.length - 1; k++) o.push([q[k][0] * 0.75 + q[k + 1][0] * 0.25, q[k][1] * 0.75 + q[k + 1][1] * 0.25], [q[k][0] * 0.25 + q[k + 1][0] * 0.75, q[k][1] * 0.25 + q[k + 1][1] * 0.75]); o.push(q[q.length - 1]); q = o; } pts.push(...q); }
        else { pts.push(e.at(e.T, -e.w / 2)); for (let k = 0; k <= 8; k++) { const g = y + Math.PI / 2 + Math.PI * k / 8; pts.push([N.x + Math.sin(g) * R, N.z + Math.cos(g) * R]); } pts.push(e.at(e.T, e.w / 2)); }
      } else {
        for (let t = A.T; t > ta + 0.3; t -= 1) pts.push(A.at(t, -A.w / 2)); const p0 = A.at(ta, -A.w / 2), p3 = B.at(tb, B.w / 2), d0 = [-p0[2], -p0[3]], d1 = [p3[2], p3[3]], ph = Math.abs(wrapAngle(Math.atan2(d1[0], d1[1]) - Math.atan2(d0[0], d0[1]))), c = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]), h = ph < 0.05 ? c / 3 : 4 / 3 * Math.tan(ph / 4) * c / (2 * Math.sin(ph / 2));
        pts.push(...bezier(p0, [p0[0] + d0[0] * h, p0[1] + d0[1] * h], [p3[0] - d1[0] * h, p3[1] - d1[1] * h], p3, 24)); const tail = []; for (let t = B.T; t > tb + 0.3; t -= 1) tail.push(B.at(t, B.w / 2)); pts.push(...tail.reverse());
      }
      const ev = even(pts, 0.9), l = new Line('corner', A.road, A.end ? 1 : -1); l.roadB = B.road; l.node = N; l.i = i; l.fill(ev.map((p) => [p[0], p[1], 0]));
      const inL = A.end ? A.info.right : A.info.left, outL = B.end ? B.info.left : B.info.right; // same direction at the joints, so strips meet without a gap
      l.nx[0] = inL.nx[inL.n - 1]; l.nz[0] = inL.nz[inL.n - 1]; l.nx[l.n - 1] = outL.nx[0]; l.nz[l.n - 1] = outL.nz[0]; l.x[0] = inL.x[inL.n - 1]; l.z[0] = inL.z[inL.n - 1]; l.x[l.n - 1] = outL.x[0]; l.z[l.n - 1] = outL.z[0];
      const sa = A.s(A.T), sb = B.s(B.T); for (let k = 0; k < l.n; k++) l.s[k] = k < l.n / 2 ? sa : sb; inL.next = l; l.prev = inL; l.next = outL; outL.prev = l; N.corners[i] = l; lines.push(l);
    }
  }
  for (const l of lines) l.limits(); const net = { nodes, lines, roads, byRoad: Object.fromEntries(roads.map((q) => [q.road.id, q])) }; mark(net); return net;
}

/** What stands beside each station: free depth in front of the house on that side, and the house itself. */
function mark(net) {
  const G = 24, grid = new Map(), inTown = (l) => l.x > -700 && !['summitstation', 'hut', 'apres'].includes(l.kind) && l.id !== 'signaltop', key = (x, z) => Math.floor(x / G) * 4096 + Math.floor(z / G); const all = [...LOTS.map((l) => ({ l, m: 0 })), ...LANDMARKS.filter((l) => l.pad && l.kind !== 'helipad' && l.kind !== 'fair').map((l) => ({ l, m: 0 }))]; net.houses = all.map((q) => q.l).filter(inTown);
  for (const q of all) { const l = q.l, R = Math.hypot(l.w, l.d) / 2 + 9; q.c = Math.cos(l.rot); q.s = Math.sin(l.rot); for (let i = Math.floor((l.x - R) / G); i <= Math.floor((l.x + R) / G); i++) for (let j = Math.floor((l.z - R) / G); j <= Math.floor((l.z + R) / G); j++) { const k = i * 4096 + j; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(q); } }
  net.houseAt = (x, z, m = 0) => { const a = grid.get(key(x, z)); if (a) for (const q of a) { const dx = x - q.l.x, dz = z - q.l.z, u = dx * q.c - dz * q.s, v = dx * q.s + dz * q.c; if (Math.abs(u) < q.l.w / 2 + m && Math.abs(v) < q.l.d / 2 + m) return q.l; } return null; };
  /** Straight line test against all houses, grown by m. */
  net.clear = (x0, z0, x1, z1, m = 0.3) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.8)); for (let i = 0; i <= n; i++) if (net.houseAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, m)) return false; return true; };
  for (const L of net.lines) { L.free = new Float32Array(L.n).fill(12); L.house = new Array(L.n).fill(null); for (let i = 0; i < L.n; i++) for (let d = 0.6; d < 12; d += 0.6) { const h = net.houseAt(L.x[i] + L.nx[i] * d, L.z[i] + L.nz[i] * d); if (h) { L.free[i] = d - 0.6; L.house[i] = h; break; } } }
}

/** Where the railway crosses a road: [{ road, s, x, z, yaw, railS, w }] */
export function levelCrossings() {
  const out = [], p = RAIL.path; for (const r of ROADS) { const q = r.path; for (let i = 0; i < p.n - 1; i++) for (let j = 0; j < q.n - 1; j++) { const ax = p.x[i], az = p.z[i], bx = p.x[i + 1] - ax, bz = p.z[i + 1] - az, cx = q.x[j], cz = q.z[j], dx = q.x[j + 1] - cx, dz = q.z[j + 1] - cz, k = bx * dz - bz * dx; if (Math.abs(k) < 1e-6) continue; const t = ((cx - ax) * dz - (cz - az) * dx) / k, u = ((cx - ax) * bz - (cz - az) * bx) / k; if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push({ road: r, s: q.s[j] + (q.s[j + 1] - q.s[j]) * u, x: ax + bx * t, z: az + bz * t, yaw: Math.atan2(dx, dz), railYaw: Math.atan2(bx, bz), railS: p.s[i] + (p.s[i + 1] - p.s[i]) * t, w: r.w }); } } return out;
}
void O2;
