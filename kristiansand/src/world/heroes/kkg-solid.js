// What you walk on and bump into in the school: floors, stairs, the seating stair, walls, rails. Furniture near the player is added by kkg.js.
import { G } from '../../core/G.js';
import { SURF } from '../heightfield.js';
import * as P from './kkg-plan.js';
import { flightFrame } from './kkg-build.js';

const { toWorld, toLocal, Y1, ROT, STOREY, floorY, LINES } = P, WALK = new Set(['door', 'open', 'gate', 'void']);
/** Box in the school frame as a collider. */
export const box = (u0, u1, y0, y1, v0, v1, o = {}) => { const [x, z] = toWorld((u0 + u1) / 2, (v0 + v1) / 2); return G.physics.addBox({ x, z, y: Y1 + (y0 + y1) / 2, rot: ROT, hx: Math.abs(u1 - u0) / 2, hy: (y1 - y0) / 2, hz: Math.abs(v1 - v0) / 2, tag: 'wall', ...o }); };
/** Walkable patch in the school frame: rectangle and h(u, v) -> height over the 1st floor or -Infinity. */
export function patch(u0, v0, u1, v1, h, o = {}) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { const [x, z] = toWorld(u, v); a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } const c0 = Math.cos(ROT), s0 = Math.sin(ROT), [ox, oz] = P.ORG; return G.world.addPatch({ minX: a, maxX: c, minZ: b, maxZ: d, surface: SURF.FLOOR, flat: true, ...o, height: (x, z) => { const p = x - ox, q = z - oz, u = p * c0 - q * s0, v = p * s0 + q * c0; return u < u0 || u > u1 || v < v0 || v > v1 ? -Infinity : Y1 + h(u, v); } }); }

export function addSolids() {
  const cols = [], pats = [], B = (...a) => cols.push(box(...a)), rects = {}, flights = P.stairs.map((s) => [s, flightFrame(s)]);
  for (const r of P.rooms) for (const s of 'wens') { const long = s === 'n' || s === 's', H = P.holesOf(r, s).filter((q) => WALK.has(q.cut.k)), t = r.out[s] ? 0.33 : 0.1, p = { w: r.u0, e: r.u1, n: r.v0, s: r.v1 }[s], d = s === 'w' || s === 'n' ? -t : t; if (r.thin === s) continue; P.solidParts(long ? r.u0 : r.v0, long ? r.u1 : r.v1, r.pit ? -1.8 : r.y - 0.05, r.y + r.h + (r.L > 0 ? 0.4 : 0), H, (a, b, y0, y1) => { if (y0 > r.y + 2.05 && b - a < 6 && y1 - y0 < 1.2) return; if (long) B(a, b, y0, y1, Math.min(p, p + d), Math.max(p, p + d)); else B(Math.min(p, p + d), Math.max(p, p + d), y0, y1, a, b); }); }
  for (const q of P.rails) B(Math.min(q.a[0], q.b[0]) - 0.04, Math.max(q.a[0], q.b[0]) + 0.04, q.y, q.y + 1.05, Math.min(q.a[1], q.b[1]) - 0.04, Math.max(q.a[1], q.b[1]) + 0.04, { thin: true });
  for (const [u, v0] of [[-38, 0], [-32, 0]]) void u; // columns are added with the furniture
  // floors: one patch per storey with everything that is open cut out
  const hole = (L) => { const h = flights.filter(([s]) => s.levels.includes(L) && L > s.levels[0]).map(([, f]) => f.rect); if (L === 0) h.push([P.PIT.r.u0, P.PIT.r.v0, P.PIT.back, P.PIT.r.v1]); if (L === 1) h.push([P.TRIB.u0 - 0.2, P.TRIB.v0, -15.05, 0], [-11.9, -14.1, -3.8, -11.5]); return h; };
  for (const L of [0, 1]) { const H = hole(L), y = L * STOREY; pats.push(patch(LINES.W0, LINES.NN, 0, 0, (u, v) => { if (!P.inside(u, v)) return -Infinity; for (const [a, b, c, d] of H) if (u > a && u < c && v > b && v < d) return -Infinity; return y; })); }
  pats.push(patch(LINES.W0, -22.4, LINES.WX, 0, (u, v) => (v > -11.6 || u < -139 || (u > -88.7 && u < -81.4) ? P.YB : -Infinity)), patch(LINES.NU, LINES.NN, 0, LINES.NX, () => P.YB));
  pats.push(patch(LINES.W0, LINES.NN, 0, 0, (u, v) => (P.inside(u, v) && !(u > -11.9 && u < -3.8 && v > -14.1 && v < -11.5) ? P.ROOF + 0.1 : -Infinity), { surface: SURF.PAVE, roof: true }));
  // stairs
  for (const [s, f] of flights) {
    const { F, W } = f, e = s.eye / 2, m = e + s.w / 2, W3 = (a, b, y) => { const [u, v] = F(a, b), [x, z] = toWorld(u, v); return [x, Y1 + y, z]; }, bb = (a0, b0, a1, b1, y0, y1, o) => { const p = F(a0, b0), q = F(a1, b1); B(Math.min(p[0], q[0]), Math.max(p[0], q[0]), y0, y1, Math.min(p[1], q[1]), Math.max(p[1], q[1]), o); }, lo = floorY(s.levels[0]), hi = floorY(s.levels[s.levels.length - 1]), T = s.run + s.land;
    for (let i = 0; i < s.levels.length - 1; i++) { const y0 = floorY(s.levels[i]), y2 = floorY(s.levels[i + 1]), ym = (y0 + y2) / 2, w = s.w + 0.04; pats.push(G.world.addRamp({ a: W3(0, -m, y0), b: W3(s.run, -m, ym), w, surface: SURF.FLOOR, ext: 0.04 }), G.world.addRamp({ a: W3(s.run, m, ym), b: W3(0, m, y2), w, surface: SURF.FLOOR, ext: 0.04 })); const [x, z] = toWorld(...F(s.run + s.land / 2, 0)), n = s.dir === 'n' || s.dir === 's'; pats.push(G.world.addPlatform({ x, z, rot: ROT, w: n ? 2 * W : s.land, d: n ? s.land : 2 * W, y: Y1 + ym, surface: SURF.FLOOR })); }
    bb(0, -e, s.run + 0.05, e, lo, hi + 1, { thin: true }); const y1 = floorY(s.levels[0]), H = (floorY(s.levels[1]) - y1) / 2; bb(s.run * 0.4, e, T, W, y1, y1 + H - 0.45); bb(s.run * 0.45, -W, T, -e, y1, y1 + H * 0.42); bb(s.run + 0.1, -W, T, -e, y1, y1 + H - 0.45); bb(-0.05, -W, 0.05, -e, hi, hi + 1, { thin: true });
    for (const g of guards(s, f)) bb(...g, lo, hi + 1, { thin: true });
  }
  // seating stair: tiers to climb, lanes to walk
  const T = P.TRIB, d = (T.v1 - T.v0) / T.n, h = STOREY / T.n; pats.push(patch(T.u0, T.v0 - 0.05, T.u1, T.v1, (u, v) => Math.min(T.n, Math.floor((T.v1 - v) / d) + 1) * h)); for (const [a, b] of T.lanes) { const A = toWorld((a + b) / 2, T.v1 + 0.2), Z = toWorld((a + b) / 2, T.v0); void A; pats.push(G.world.addRamp({ a: [A[0], Y1, A[1]], b: [Z[0], Y1 + STOREY, Z[1]], w: b - a, surface: SURF.WOOD, ext: 0.02 })); } for (let i = 0; i < T.n; i++) B(T.u0, T.u1, 0, (i + 1) * h - 0.06, T.v0, T.v1 - i * d);
  const p = P.PIT; pats.push(patch(p.r.u0, p.r.v0, p.back + 0.02, p.r.v1, (u) => (u < p.front ? -p.drop : -p.drop * (p.back - u) / (p.back - p.front)), { flat: false }));
  pats.push(patch(-11.9, -14.1, -3.8, -11.5, () => -0.05, { surface: SURF.GRAVEL })); return { cols, pats };
}
/** Free sides of a stairwell that need a rail: [a0, b0, a1, b1] in the frame of the flight. */
export function guards(s, f) { const r = P.roomAt(s.u, s.v, floorY(s.levels[0]) + 1), T = s.run + s.land, o = [], gap = (p) => Math.min(Math.abs(p[0] - r.u0), Math.abs(p[0] - r.u1), 1e9), side = (b) => { const p = f.F(1, b), n = s.dir === 'n' || s.dir === 's'; return n ? Math.min(Math.abs(p[0] - r.u0), Math.abs(p[0] - r.u1)) : Math.min(Math.abs(p[1] - r.v0), Math.abs(p[1] - r.v1)); }; void gap; for (const q of [1, -1]) if (side(q * f.W) > 0.35) o.push([0, q * f.W - 0.03, T, q * f.W + 0.03]); o.push([T - 0.03, -f.W, T + 0.03, f.W]); return o; }
export function dropSolids(s) { for (const c of s.cols) G.physics.remove(c); for (const p of s.pats) G.world.removePatch(p); }
export { toLocal };
