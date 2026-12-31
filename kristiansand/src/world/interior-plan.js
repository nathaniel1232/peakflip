// Rooms of an ordinary house: cuts the outline of every storey into rooms, places the stairs and the doors. Pure (node, worker). Nothing is drawn here.
//   const I = layout(plan)
// Local frame: u along the front wall, v into the house, both in metres; I.out(u, v) -> [x, z] relative to the building. A yaw a in here is a - I.th in the world.
// Room: { id, lv, use, unit, P: [{ u, v, t }], core, shut, flat, doors: [door] }. t: number of the outer edge that starts here, or -1 - (number of the inner wall).
// Door: { id, lv, a, b (room ids, b = -1: outside), wall, ax, c, q (middle along the wall), w, h, kind, locked }
import { rnd } from './data.js';

/** Thickness of the outer walls by what they are made of. */
export const thick = (plan) => (plan.cls === 'shed' || plan.cls === 'garage' || plan.cls === 'greenhouse' ? 0.12 : plan.cls === 'church' || (plan.look.rec ?? 0) > 9 ? 0.3 : 0.2);

export const area = (P) => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.u * b.v - b.u * a.v; } return Math.abs(s) / 2; };
export const bbox = (P) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of P) { if (p.u < a) a = p.u; if (p.v < b) b = p.v; if (p.u > c) c = p.u; if (p.v > d) d = p.v; } return [a, b, c, d]; };
export const inside = (P, u, v) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const p = P[i], q = P[j]; if ((p.v > v) !== (q.v > v) && u < (q.u - p.u) * (v - p.v) / (q.v - p.v) + p.u) c = !c; } return c; };
const middle = (P) => { let a = 0, x = 0, y = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n], w = p.u * q.v - q.u * p.v; a += w; x += (p.u + q.u) * w; y += (p.v + q.v) * w; } return Math.abs(a) < 1e-6 ? [P[0].u, P[0].v] : [x / 3 / a, y / 3 / a]; };

/** Cuts a polygon along u = c (ax 0) or v = c (ax 1). Returns [pieces below, pieces above] or null when the shape does not allow it. New edges get the tag. */
export function cut(P, ax, c, tag) {
  const k = ax ? 'v' : 'u', q = ax ? 'u' : 'v', R = [], n = P.length, sg = (d) => (Math.abs(d) < 2e-3 ? 0 : d < 0 ? -1 : 1);
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], da = a[k] - c, db = b[k] - c, sa = sg(da), sb = sg(db); R.push({ u: a.u, v: a.v, t: a.t, s: sa }); if (sa * sb < 0) { const f = da / (da - db); R.push({ [k]: c, [q]: a[q] + (b[q] - a[q]) * f, t: a.t, s: 0 }); } }
  const m = R.length, out = [[], []];
  for (const side of [-1, 1]) {
    const O = out[side < 0 ? 0 : 1]; if (!R.some((p) => p.s === side)) continue; if (!R.some((p) => p.s === -side)) { O.push(P); continue; }
    const C = []; for (let i = 0; i < m; i++) if (R[i].s !== side && R[(i + 1) % m].s === side) { const c0 = { a: R[i], pts: [], e: null, used: false }; let j = (i + 1) % m; while (R[j].s === side) { c0.pts.push(R[j]); j = (j + 1) % m; } c0.e = R[j]; C.push(c0); }
    const E = []; for (const h of C) { E.push({ q: h.a[q], h, end: false }, { q: h.e[q], h, end: true }); } E.sort((a, b) => a.q - b.q); const next = new Map(); for (let i = 0; i < E.length; i += 2) { const a = E[i], b = E[i + 1]; if (!b || a.end === b.end) return null; if (a.end) next.set(a.h, b.h); else next.set(b.h, a.h); }
    for (const h0 of C) { if (h0.used) continue; const L = []; let h = h0, g = 0; do { h.used = true; L.push({ u: h.a.u, v: h.a.v, t: h.a.t }); for (const p of h.pts) L.push({ u: p.u, v: p.v, t: p.t }); const nx = next.get(h); if (Math.abs(h.e[q] - nx.a[q]) > 2e-3) L.push({ u: h.e.u, v: h.e.v, t: tag }); h = nx; if (g++ > 50) return null; } while (h !== h0); if (L.length > 2 && area(L) > 0.02) O.push(L); }
  }
  return out;
}
/** Area of the part with k < c. */
function below(P, ax, c) { const k = ax ? 'v' : 'u', q = ax ? 'u' : 'v'; let s = 0; const n = P.length, L = []; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], A = a[k] <= c, B = b[k] <= c; if (A) L.push(a); if (A !== B) { const f = (c - a[k]) / (b[k] - a[k]); L.push({ [k]: c, [q]: a[q] + (b[q] - a[q]) * f }); } } for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; s += a.u * b.v - b.u * a.v; } return Math.abs(s) / 2; }

const HOMEISH = new Set(['house', 'terrace', 'semi', 'cabin']), HALLISH = new Set(['garage', 'shed', 'boathouse', 'barn', 'warehouse', 'industrial', 'service', 'bunker', 'greenhouse', 'parking', 'church', 'sport', 'kiosk']);
/** Smallest comfortable width of a room by use. */
const MIN = { bath: 1.6, wc: 0.95, hall: 1.2, bed: 2.3, kid: 2.1, living: 3, kitchen: 2.2, storage: 1.1, study: 2, corridor: 1.4, class: 5, meeting: 3, office: 2.4, open: 5, shop: 3, back: 1.6, cabin: 1.8, laundry: 1.4 };
/** How far a way through a room of this use is a bad idea. */
const VIA = { hall: 0, lobby: 0, corridor: 0.2, stair: 0, shop: 0.5, living: 2.4, open: 2, salon: 2, kitchen: 3, back: 2.6, study: 6, storage: 7, laundry: 7, bed: 11, kid: 11, office: 6, meeting: 7, class: 7, bath: 40, wc: 40, room: 12, staff: 5, dining: 2, gym: 1, nave: 0.5, work: 1, garage: 2 };

class Cutter {
  constructor(plan, I, variant = 0) { this.plan = plan; this.I = I; this.W = []; this.vary = variant; this.r = rnd(plan.b.seed + 911 + variant * 77); this.E = plan.edges.map((e) => { const a = I.in(e.ax, e.az), b = I.in(e.bx, e.bz); return { u: a[0], v: a[1], tu: (b[0] - a[0]) / e.L, tv: (b[1] - a[1]) / e.L, L: e.L, e }; }); }
  wall(ax, c) { this.W.push({ ax, c }); return -this.W.length; }
  /** Metres along outer edge t of a point. */
  along(t, p) { const e = this.E[t]; return (p.u - e.u) * e.tu + (p.v - e.v) * e.tv; }
  /** How bad a cut is here: windows and doors in the way, walls close by. lv < 0: on all storeys. */
  cost(P, ax, c, lv) {
    const k = ax ? 'v' : 'u'; let w = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n], da = a[k] - c, db = b[k] - c, L = Math.hypot(b.u - a.u, b.v - a.v); if (L > 0.3 && Math.abs(da - db) < 0.25 * L) { if (Math.abs((da + db) / 2) < 0.9) w += 7; continue; } if (da * db >= 0) { continue; } const f = da / (da - db), p = { u: a.u + (b.u - a.u) * f, v: a.v + (b.v - a.v) * f }; if (Math.min(f, 1 - f) * L < 0.3) w += 2; if (a.t < 0) continue; const s = this.along(a.t, p); for (const o of this.E[a.t].e.opens) if ((lv < 0 || o.lv === lv) && Math.abs(s - o.s) < o.w / 2 + 0.13) w += o.k === 'door' || o.k === 'gate' ? 40 : 3.2 + (o.w < 1.6 ? 1.5 : 0); }
    return w;
  }
  /** Best place for a cut near want. */
  place(P, ax, want, lo, hi, lv, soft = 1) { let best = want, m = 1e9; const n = Math.min(40, Math.ceil((hi - lo) / 0.1)); for (let i = -1; i <= n; i++) { const c = i < 0 ? want : lo + (hi - lo) * i / Math.max(1, n); if (c < lo - 1e-6 || c > hi + 1e-6) continue; const s = Math.abs(c - want) * soft + this.cost(P, ax, c, lv); if (s < m) { m = s; best = c; } } return { c: best, s: m }; }
  /** Cuts with a new inner wall. */
  split(P, ax, c) { const id = this.wall(ax, c), r = cut(P, ax, c, id); return r && r.map((L) => L.map((Q) => this.rim(Q, ax, c, id))); }
  /** A cut that runs along an outer wall leaves that part of the edge to the outer wall, with its doors and windows. */
  rim(Q, ax, c, id) {
    const O = this.O; if (!O || !O.some((p) => Math.abs((ax ? p.v : p.u) - c) < 0.012)) return Q; const k = ax ? 'v' : 'u', q = ax ? 'u' : 'v', out = [];
    for (let i = 0; i < Q.length; i++) {
      const a = Q[i], b = Q[(i + 1) % Q.length]; if (a.t !== id) { out.push(a); continue; } const s = Math.sign(b[q] - a[q]) || 1, T = [a[q], b[q]]; for (const p of O) if (Math.abs(p[k] - c) < 0.012 && (p[q] - a[q]) * s > 0.02 && (b[q] - p[q]) * s > 0.02) T.push(p[q]); T.sort((x, y) => (x - y) * s);
      for (let j = 0; j + 1 < T.length; j++) { const m = (T[j] + T[j + 1]) / 2; let t = id; for (let n = 0; n < O.length; n++) { const e = O[n], f = O[(n + 1) % O.length]; if (Math.abs(e[k] - c) < 0.012 && Math.abs(f[k] - c) < 0.012 && (m - e[q]) * (m - f[q]) < 0) t = e.t; } if (j && out.at(-1).t === t) continue; out.push(j ? { [k]: c, [q]: T[j], t } : { ...a, t }); }
    } return out;
  }
  /** Shares a polygon among items [{ use, a }]. Pushes { P, use } to out. */
  divide(P, items, out, lv) {
    const A = area(P); if (items.length < 2 || A < 5) { out.push({ P, use: items[0].use }); return; }
    const T = items.reduce((s, i) => s + i.a, 0); let k = 1, sa = 0, dif = 1e9; for (let i = 1, s = 0; i < items.length; i++) { s += items[i - 1].a; if (Math.abs(s - T / 2) < dif) { dif = Math.abs(s - T / 2); k = i; sa = s; } }
    const G = [items.slice(0, k), items.slice(k)], bb = bbox(P); let best = null;
    for (const ax of [0, 1]) for (const flip of [0, 1]) { const lo = bb[ax], hi = bb[ax + 2], len = hi - lo, oth = bb[3 - ax] - bb[1 - ax], f = (flip ? T - sa : sa) / T, L = G[flip], H = G[1 - flip]; const mL = Math.max(...L.map((i) => MIN[i.use] || 1.8)), mH = Math.max(...H.map((i) => MIN[i.use] || 1.8)); if (len < mL + mH) continue; let a = lo, b = hi; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (below(P, ax, m) < f * A) a = m; else b = m; } const q = this.place(P, ax, Math.max(lo + mL, Math.min(hi - mH, a)), Math.max(lo + mL, a - len * 0.17), Math.min(hi - mH, a + len * 0.17), lv); const s = q.s * 0.6 + (len < oth ? 2.5 * (oth / len - 1) + 0.4 : 0) + (this.r() * 0.4); if (!best || s < best.s) best = { s, ax, c: q.c, L, H }; }
    if (!best) { items.sort((a, b) => b.a - a.a); out.push({ P, use: items[0].use }); return; }
    const r = this.split(P, best.ax, best.c); if (!r || !r[0].length || !r[1].length) { out.push({ P, use: items[0].use }); return; }
    for (const [Q, g] of [[r[0], best.L], [r[1], best.H]]) { Q.sort((a, b) => area(b) - area(a)); this.divide(Q[0], g, out, lv); for (let i = 1; i < Q.length; i++) out.push({ P: Q[i], use: 'storage' }); }
  }
  /** A line of equal rooms along ax, about w wide each. */
  row(P, ax, w, uses, out, lv) { const bb = bbox(P), L = bb[ax + 2] - bb[ax], n = Math.max(1, Math.round(L / w)); let rest = [P]; for (let i = 1; i < n; i++) { const want = bb[ax] + L * i / n, big = rest.sort((a, b) => bbox(b)[ax + 2] - bbox(a)[ax + 2])[0], q = this.place(big, ax, want, want - w * 0.22, want + w * 0.22, lv, 0.8), r = this.split(big, ax, q.c); if (!r || !r[0].length || !r[1].length) continue; rest = rest.filter((p) => p !== big).concat(r[1]); for (const p of r[0]) out.push({ P: p, use: uses(out.length) }); } for (const p of rest) out.push({ P: p, use: uses(out.length) }); }
  /** Cuts a rectangle [u0, v0, u1, v1] out. Sides closer than slack to the outline move out to it. Returns { P, rest } or null. first: axis that is cut from wall to wall. */
  carve(P, R, first = 0, slack = 0.9) {
    const bb = bbox(P), at = [...R]; let mid = P; const rest = []; for (const ax of first ? [1, 0] : [0, 1]) for (const hi of [0, 1]) { const c = R[ax + hi * 2]; if (Math.abs(bb[ax + hi * 2] - c) < slack) { at[ax + hi * 2] = bb[ax + hi * 2]; continue; } const r = this.split(mid, ax, c); if (!r) return null; const I = r[hi ? 0 : 1], O = r[hi ? 1 : 0]; if (!I.length) return null; if (O.reduce((s, p) => s + area(p), 0) < 0.6) continue; const m = [(R[0] + R[2]) / 2, (R[1] + R[3]) / 2]; let q = I.find((p) => inside(p, m[0], m[1])) || I.sort((a, b) => area(b) - area(a))[0]; mid = q; for (const p of I) if (p !== q) rest.push(p); rest.push(...O); }
    return { P: mid, rest };
  }
}

/**
 * Room for the stairs (or for a hall, run 0) near a door. lane: width of the stairs, pass: of the way beside it, run: length on the floor.
 * Returns { R: [u0, v0, u1, v1] of the hall, lane: [u0, v0, u1, v1], a: [u, v] foot, b: [u, v] top, dir: [du, dv], w, side: [du, dv] from the stairs to the way beside them, ax }
 */
function hall(C, P, door, { lane, pass, run, pre = 0.95, post = 1.0, far = 9, touch = null }) {
  const bb = bbox(P), w = lane + pass, len = pre + run + post; let best = null; const F = door ? [door.u + door.iu * 0.6, door.v + door.iv * 0.6] : [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2], corners = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]];
  const inP = (R) => corners.every(([a, b]) => { const u = R[0] + (R[2] - R[0]) * a, v = R[1] + (R[3] - R[1]) * b; return inside(P, u + (a < 0.5 ? 0.06 : a > 0.5 ? -0.06 : 0), v + (b < 0.5 ? 0.06 : b > 0.5 ? -0.06 : 0)); });
  for (const ax of [1, 0]) { // the stairs run along this axis
    const cx = 1 - ax, C0 = [], L0 = []; for (const p of P) { const c = ax ? p.u : p.v, l = ax ? p.v : p.u; C0.push(c, c - w); L0.push(l, l - len); } const f = F[cx], g = F[ax]; C0.push(f - pass / 2, f - w + pass / 2, f - pass * 0.62, f - w + pass * 0.62); L0.push(g - 0.6, g - len + 0.6); for (let c = f - far; c < f + far; c += 0.5) C0.push(c); for (let l = g - far; l < g + far; l += 0.5) L0.push(l);
    const cl = C0.filter((c, i) => c > bb[cx] - 0.02 && c + w < bb[cx + 2] + 0.02 && C0.indexOf(c) === i), ll = L0.filter((l, i) => l > bb[ax] - 0.02 && l + len < bb[ax + 2] + 0.02 && L0.indexOf(l) === i);
    for (const c of cl) for (const l of ll) {
      const R = ax ? [c, l, c + w, l + len] : [l, c, l + len, c + w], d0 = Math.hypot(Math.max(R[0] - F[0], 0, F[0] - R[2]), Math.max(R[1] - F[1], 0, F[1] - R[3])); if (d0 > far || best && d0 * 1.5 - 8 > best.s || !inP(R)) continue; let s0 = d0 * 1.5; for (let i = 0; i < 4; i++) { const gap = i < 2 ? R[i] - bb[i] : bb[i] - R[i]; if (gap < 0.12) s0 -= 0.5; else if (gap < 0.9) s0 += 0.8; else if (gap < 2.1) s0 += 1.6; }
      if (door) { const n = Math.abs(door.iv) > 0.5 ? 1 : 0, sg = n ? door.iv : door.iu, e = (sg > 0 ? R[n] - (n ? door.v : door.u) : (n ? door.v : door.u) - R[n + 2]); if (e > 0.015 && e < 0.9 && door.u > R[0] - 0.7 && door.u < R[2] + 0.7 && door.v > R[1] - 1 && door.v < R[3] + 1) s0 += 14; const m = 1 - n, dm = m ? door.v : door.u, dn = n ? door.v : door.u; if (dn > R[n] - 0.6 && dn < R[n + 2] + 0.6) for (const q of [R[m], R[m + 2]]) if (Math.abs(q - dm) < (door.o?.w || 1) / 2 + 0.14) s0 += 10; } // no wall right behind the door or across a part of it
      if (touch !== null) { const [ta, tc] = touch, e = Math.min(Math.abs(R[ta] - tc), Math.abs(R[ta + 2] - tc)); s0 += e < 0.9 ? -2 : 4; }
      for (const sd of [0, 1]) for (const dir of run ? [1, -1] : [1]) { // lane at the low or the high side, climbing up or down the axis
        const lc = sd ? c + w - lane : c, la = dir > 0 ? l + pre : l + len - pre - run, Q = ax ? [lc, la, lc + lane, la + run] : [la, lc, la + run, lc + lane]; let s = s0; if (door) { const du = Math.max(Q[0] - F[0], 0, F[0] - Q[2]), dv = Math.max(Q[1] - F[1], 0, F[1] - Q[3]), h = lane ? Math.hypot(du, dv) : 9; if (h < 0.55) s += 30; const inR = F[0] > R[0] && F[0] < R[2] && F[1] > R[1] && F[1] < R[3]; if (inR) s -= 7; if (run) { const foot = ax ? [lc + lane / 2, dir > 0 ? la - 0.4 : la + run + 0.4] : [dir > 0 ? la - 0.4 : la + run + 0.4, lc + lane / 2]; s += Math.hypot(foot[0] - F[0], foot[1] - F[1]) * 0.25; } }
        if (run) { const i = sd ? cx + 2 : cx, j = sd ? cx : cx + 2; if (Math.abs(R[i] - bb[i]) > 0.15) s += 1.5 + (Math.abs(R[j] - bb[j]) < 0.9 ? 6 : 0); } s += C.r() * (0.05 + C.vary * 3);
        // an outer wall takes its thickness from the room: is there still space for shoulders on the stairs and beside them?
        let tight = false; if (run && C.O) { const rim = (hi) => [0.04, 0.27, 0.5, 0.73, 0.96].some((q) => { const a = hi ? c + w + 0.06 : c - 0.06, b = l + len * q; return !inside(C.O, ax ? a : b, ax ? b : a); }), lo = rim(false), up = rim(true); tight = (sd ? up : lo) && lane - C.t < 0.72 || (sd ? lo : up) && pass - C.t < 0.72; if (tight) s += 9; }
        if (!best || s < best.s) { const m = lc + lane / 2, a = dir > 0 ? la : la + run, b = dir > 0 ? la + run : la; best = { s, tight, R, lane: Q, a: ax ? [m, a] : [a, m], b: ax ? [m, b] : [b, m], dir: ax ? [0, dir] : [dir, 0], side: ax ? [sd ? -1 : 1, 0] : [0, sd ? -1 : 1], ax, w: lane, run }; }
      }
    }
  }
  return best;
}

/** Adds a door between two rooms if they share enough wall. o: { w, kind, near: [u, v] }. Returns the door or null. */
function join(C, I, A, B, o = {}) {
  const w = o.w ?? 0.9; let best = null; for (const a of A.S) for (const b of B.S) { if (a.id !== b.id || a.hiSide === b.hiSide) continue; const lo = Math.max(a.lo, b.lo), hi = Math.min(a.hi, b.hi); if (hi - lo < w + 0.24) continue; const W = C.W[a.id], n = Math.max(1, Math.min(40, Math.round((hi - lo - w - 0.24) / 0.12))); for (let i = 0; i <= n; i++) { const q = lo + w / 2 + 0.12 + (hi - lo - w - 0.24) * i / n, u = W.ax ? q : W.c, v = W.ax ? W.c : q; let s = Math.min(q - lo - w / 2, hi - q - w / 2) * 0.35; if (o.mid) s = Math.abs(q - (lo + hi) / 2); if (o.near) s += Math.hypot(u - o.near[0], v - o.near[1]) * 0.12; for (const R of [A, B]) for (const z of R.keep || []) { const du = Math.max(z[0] - u, 0, u - z[2]), dv = Math.max(z[1] - v, 0, v - z[3]), e = W.ax ? Math.max(du - w / 2, dv - 0.35) : Math.max(dv - w / 2, du - 0.35); if (e < 0) s += 1000; } if (!best || s < best.s) best = { s, q, id: a.id }; } }
  if (!best || best.s > 900) return null; const W = C.W[best.id], d = { id: I.doors.length, lv: A.lv, a: A.id, b: B.id, wall: best.id, ax: W.ax, c: W.c, q: best.q, w, h: o.h ?? 2.04, kind: o.kind || 'panel', locked: false, u: W.ax ? best.q : W.c, v: W.ax ? W.c : best.q }; I.doors.push(d); A.doors.push(d); B.doors.push(d); return d;
}
/** Inner wall pieces of a room, for finding neighbours. */
function sides(C, R) { R.S = []; const P = R.P, m = middle(P); for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (a.t >= 0) continue; const id = -a.t - 1, ax = C.W[id].ax, p = ax ? a.u : a.v, q = ax ? b.u : b.v; R.S.push({ id, lo: Math.min(p, q), hi: Math.max(p, q), hiSide: ax ? q > p : q < p }); } R.m = m; }
/** Connects rooms to the ones that can be reached already, by the shortest sensible ways. */
function link(C, I, rooms, roots, kind) {
  const done = new Set(roots), cost = new Map(roots.map((r) => [r, r.far || 0])); let left = rooms.filter((r) => !done.has(r)); const dead = new Set();
  while (left.length) {
    let best = null; for (const a of done) { const via = VIA[a.use] ?? 5; for (const b of left) { if (dead.has(a.id * 8192 + b.id)) continue; const s = cost.get(a) + 1 + via + (a.use === 'living' && b.use === 'kitchen' ? -1.6 : 0) + (a.use === 'bed' && b.use === 'bath' ? -2 : 0); if (best && s >= best.s) continue; if (!a.S.some((p) => b.S.some((q) => p.id === q.id && p.hiSide !== q.hiSide && Math.min(p.hi, q.hi) - Math.max(p.lo, q.lo) > 1.05))) continue; best = { s, a, b }; } }
    if (!best) break; const { a, b } = best, d = join(C, I, a, b, kind(a, b)); if (!d) { dead.add(a.id * 8192 + b.id); continue; } done.add(b); cost.set(b, best.s); b.via = a.id; left = left.filter((r) => r !== b);
  }
  return left; // cannot be reached
}
const HD = (a, b) => { const s = new Set([a.use, b.use]); if (s.has('living') && s.has('kitchen')) return { w: 1.5, kind: 'open', h: 2.1, mid: true }; if (s.has('storage') && s.has('kitchen') || s.has('wc') || s.has('bath') || s.has('laundry')) return { w: 0.8 }; if (s.has('hall') && s.has('living')) return { w: 0.9, kind: 'glass' }; return { w: 0.85 }; };
const BD = (a, b) => { const s = new Set([a.use, b.use]); if (s.has('corridor') && (s.has('lobby') || a.use === b.use)) return { w: 1.7, kind: 'open', h: 2.25, mid: true }; if (s.has('shop') && s.has('back')) return { w: 0.95, kind: 'flush' }; if (s.has('corridor') && (s.has('meeting') || s.has('open'))) return { w: 1, kind: 'glass' }; if (s.has('wc') || s.has('bath')) return { w: 0.85, kind: 'flush' }; return { w: 0.95, kind: 'flush' }; };

const HOMES0 = [['living', 2.3], ['kitchen', 1.35], ['bath', 0.55], ['bed', 1.15], ['storage', 0.45], ['study', 0.9], ['bed', 1.0], ['laundry', 0.5]], HOMES1 = [['bed', 1.35], ['bath', 0.62], ['kid', 1], ['bed', 1.05], ['study', 0.85], ['kid', 0.95], ['storage', 0.45], ['living', 1.5]], ONE = [['living', 2.3], ['kitchen', 1.3], ['bath', 0.55], ['bed', 1.15], ['kid', 0.95], ['storage', 0.42], ['bed', 0.95], ['study', 0.85], ['laundry', 0.5]], FLAT = [['living', 2.2], ['kitchen', 1.15], ['bath', 0.5], ['bed', 1.1], ['kid', 0.9], ['storage', 0.35], ['study', 0.8]];
/** Shares the rooms of a list among loose pieces, the first ones into the largest. */
function share(C, pieces, list, lv, per, out) {
  const A = pieces.reduce((s, p) => s + area(p), 0), n = Math.max(1, Math.min(list.length, Math.round(A / per))), L = list.slice(0, n), T = L.reduce((s, i) => s + i[1], 0); const Q = pieces.map((P) => ({ P, a: area(P), it: [] })).sort((a, b) => b.a - a.a); for (const [use, w] of L) { const a = w / T * A; let b = null; for (const q of Q) { const s = q.a - q.it.reduce((z, i) => z + i.a, 0) - (q.it.length ? 0 : -a * 0.5); if (!b || s > b.s) b = { s, q }; } b.q.it.push({ use, a }); }
  for (const q of Q) if (q.it.length) C.divide(q.P, q.it, out, lv); else out.push({ P: q.P, use: q.a > 7 ? (lv ? 'bed' : 'study') : q.a < 2.2 ? 'closet' : 'storage' });
}
const STEEP = [[1.14, 0.92, 1.15], [1.0, 0.85, 0.95], [0.92, 0.8, 0.9]];

/** How many doors open into a strip too thin to stand in, or have an inner wall right behind them: 0 is fine. */
function jammed(I) {
  let s = 0; for (const d of I.doors) { if (d.locked) continue; const A = I.rooms[d.a], B = d.b >= 0 ? I.rooms[d.b] : null; if (B && A.shut && B.shut) continue; const nu = B ? (d.ax ? 0 : 1) : d.iu, nv = B ? (d.ax ? 1 : 0) : d.iv, on = (k) => inside(A.P, d.u + nu * k, d.v + nv * k) || (B && inside(B.P, d.u + nu * k, d.v + nv * k));
    if (!B) { if (![0.04, 0.09, 0.16, 0.3, 0.55].every((k) => [-1, 0, 1].map((q) => q * Math.max(0.27, Math.min(0.7, d.w / 2 - 0.02))).every((e) => inside(A.P, d.u + nu * k - nv * e, d.v + nv * k + nu * e)))) s += d.main ? 1 : 0.3; } else if (![0.05, 0.12, 0.3, 0.6, -0.05, -0.12, -0.3, -0.6].every(on)) s += d.lv ? 0.05 : 0.15; }
  return s;
}
/** Rooms of a whole building. When too much of it cannot be reached, other places for the stairs are tried. */
export function layout(plan) { let best = null; for (let v = 0; v < 9; v++) { const I = attempt(plan, v); let all = 0, lost = 0; for (const R of I.rooms) { const a = area(R.P); all += a; if (R.off) lost += a; } const s = lost / Math.max(1, all) + jammed(I) + (I.tight ? 0.12 : 0); if (!best || s < best.s - 0.02) best = { s, I }; if (s < 0.09 || I.rooms.length < 3) break; } return best.I; }
function attempt(plan, variant) {
  const { b, edges, levels, cls } = plan; let D = plan.doors.find((d) => d.o.main) || plan.doors[0]; const F = edges[D.e], tx = F.tx, tz = F.tz;
  const I = { th: Math.atan2(tz, tx), out: (u, v) => [F.ax + tx * u - tz * v, F.az + tz * u + tx * v], in: (x, z) => [(x - F.ax) * tx + (z - F.az) * tz, -(x - F.ax) * tz + (z - F.az) * tx], rooms: [], doors: [], stairs: [], units: [], kind: plan.kind, plan }; const C = new Cutter(plan, I, variant); I.C = C; I.W = C.W; C.t = thick(plan); C.O = null;
  const P0 = C.O = C.E.map((e, i) => ({ u: e.u, v: e.v, t: i })); // short edges that were skipped leave tiny gaps, nothing more
  const doors = plan.doors.map((d) => { const e = C.E[d.e], u = e.u + e.tu * d.o.s, v = e.v + e.tv * d.o.s; return { e: d.e, o: d.o, u, v, iu: -e.tv, iv: e.tu }; }); I.out3 = doors; const top = levels.length;
  const room = (lv, use, P, unit, o = {}) => { const R = { id: I.rooms.length, lv, use, P, unit, doors: [], core: false, shut: false, ...o }; sides(C, R); I.rooms.push(R); return R; };
  const stairsOK = (i) => levels[i].h > 2.3 && levels[i].h < 6;
  const find = (P, d, o = {}) => { if (top < 2 || !stairsOK(0)) return null; const h = Math.max(...levels.slice(0, -1).map((l) => l.h)); let any = null; for (const [k, lane, pass] of o.list || STEEP) for (const x of [0, C.t + 0.05]) { const q = hall(C, P, d, { lane: lane + x, pass: pass + x, run: h * k, ...o }); if (q && !q.tight) return q; any ||= q; if (!q) break; } return any; };
  const addStairs = (S, unit) => { I.tight ||= S.tight; const st = { ...S, unit, id: I.stairs.length }; I.stairs.push(st); return st; };
  const keep = (S) => { const [a, b, c, d] = S.lane; return [[a - 0.02, b - 0.02, c + 0.02, d + 0.02]]; };

  // ---- one or more homes side by side -------------------------------------------------------------------------------------------
  const homes = (units) => { for (const U of units) {
    const A = area(U.P), d = U.door; if (A < 21) { const R = room(0, cls === 'cabin' || A > 11 ? 'cabin' : 'storage', U.P, U.i); link(C, I, [R], [R], HD); U.root = R; continue; }
    const S = find(U.P, d, { pre: 0.85, post: 0.95 }); let frame = null; if (S) frame = C.carve(U.P, S.R, S.ax ? 0 : 1);
    if (frame) { const st = addStairs(S, U.i); for (let lv = 0; lv < top; lv++) { const H = room(lv, 'hall', frame.P, U.i, { core: true, keep: keep(S), stair: st.id }), out = []; share(C, frame.rest, lv ? HOMES1 : HOMES0, lv, lv ? 13 : 14, out); const L = out.map((q) => room(lv, q.use, q.P, U.i)); fix(L, lv); if (!lv) U.root = H; link(C, I, L, [H], HD); } }
    else { // one storey, or no room for stairs
      const q = hall(C, U.P, d, { lane: 0, pass: A > 60 ? 1.7 : 1.4, run: 0, pre: A > 60 ? 2.2 : 1.3, post: A > 60 ? 1.8 : 1 }), f = q && C.carve(U.P, q.R, 0), out = []; let H = null; if (f) { H = room(0, 'hall', f.P, U.i); share(C, f.rest, ONE, 0, 13, out); } else share(C, [U.P], ONE, 0, 14, out); const L = out.map((q) => room(0, q.use, q.P, U.i)); fix(L, 0); U.root = H || L.find((R) => inside(R.P, d.u + d.iu * 0.4, d.v + d.iv * 0.4)) || L[0]; link(C, I, L.filter((r) => r !== U.root), [U.root], HD);
    }
  } };
  /** A bathroom needs a sensible shape, a tiny room is no bedroom. */
  const fix = (L, lv) => { for (const R of L) { const a = area(R.P), q = bbox(R.P), m = Math.min(q[2] - q[0], q[3] - q[1]); if (R.use === 'closet') R.use = 'storage'; if ((R.use === 'bed' || R.use === 'kid' || R.use === 'study' || R.use === 'living' || R.use === 'kitchen') && (a < 5 || m < 1.7)) R.use = a > 2.4 && m > 1.3 && !L.some((r) => r.use === 'bath') ? 'bath' : 'storage'; if (R.use === 'bath' && a < 2.2) R.use = 'wc'; if (R.use === 'bath' && a > 12) R.use = lv ? 'bed' : 'study'; } };
  /** A flat behind a landing: hall and bath in a strip beside the stairs, the rest in the pieces. */
  const flat = (lv, pieces, land, unit, no) => {
    pieces = pieces.filter((p) => area(p) > 1.2); if (!pieces.length) return []; const A = pieces.reduce((s, p) => s + area(p), 0), out = []; let main = pieces.sort((a, b) => area(b) - area(a))[0], H = null; const rest = pieces.slice(1), q = bbox(main), lb = bbox(land.P); if (A < 16) { const L = pieces.map((p) => room(lv, 'storage', p, unit, { flat: no })); link(C, I, L, [land], HD); return L; }
    const ax = Math.min(Math.abs(q[2] - lb[0]), Math.abs(q[0] - lb[2])) < 0.3 ? 0 : 1, low = ax ? Math.abs(q[1] - lb[3]) < 0.3 : Math.abs(q[0] - lb[2]) < 0.3, len = q[ax + 2] - q[ax]; if (len > 5.2 && A > 34) { const c = low ? q[ax] + 1.55 : q[ax + 2] - 1.55, p = C.place(main, ax, c, c - 0.25, c + 0.25, lv), r = C.split(main, ax, p.c); if (r && r[0].length && r[1].length) { const S = r[low ? 0 : 1].sort((a, b) => area(b) - area(a)), M = r[low ? 1 : 0].sort((a, b) => area(b) - area(a)), sb = bbox(S[0]), sx = 1 - ax, L = sb[sx + 2] - sb[sx]; rest.push(...S.slice(1), ...M.slice(1)); main = M[0]; H = S[0]; if (L > 5.4) { const near = (lb[sx] + lb[sx + 2]) / 2 > (sb[sx] + sb[sx + 2]) / 2, c2 = near ? sb[sx] + 2.4 : sb[sx + 2] - 2.4, p2 = C.place(H, sx, c2, c2 - 0.4, c2 + 0.4, lv), s = C.split(H, sx, p2.c); if (s && s[0].length === 1 && s[1].length === 1) { const [a, b] = near ? [s[1][0], s[0][0]] : [s[0][0], s[1][0]]; H = a; out.push({ P: b, use: 'bath' }); } } } }
    const list = out.length ? FLAT.filter((i) => i[0] !== 'bath') : FLAT; share(C, [main, ...rest], list, lv, 14, out); const L = out.map((q) => room(lv, q.use, q.P, unit, { flat: no })); fix(L, lv); if (H) { H = room(lv, 'hall', H, unit, { flat: no }); L.push(H); }
    const ord = H ? [H] : [...L].sort((a, b) => (VIA[a.use] ?? 5) - (VIA[b.use] ?? 5)); let d = null; for (const R of ord) { d = join(C, I, land, R, { w: 0.92, kind: 'entry' }); if (d) { R.entry = true; link(C, I, L.filter((r) => r !== R), [R], HD); break; } } return L;
  };
  // ---- blocks of flats ------------------------------------------------------------------------------------------------------------
  const flats = (from, units) => { for (const U of units) {
    const S = find(U.P, U.door, { list: [[1.2, 1.1, 1.35], [1.05, 1.0, 1.2], [0.95, 0.9, 1.05]], pre: 1.2, post: 1.3, far: 10 }), f = S && C.carve(U.P, S.R, S.ax ? 0 : 1); if (!f) { const L = []; share(C, [U.P], ONE, 0, 15, L); const R = L.map((q) => room(0, q.use, q.P, U.i)); U.root = R.find((r) => U.door && inside(r.P, U.door.u + U.door.iu * 0.4, U.door.v + U.door.iv * 0.4)) || R[0]; link(C, I, R.filter((r) => r !== U.root), [U.root], HD); continue; }
    const st = addStairs(S, U.i), ax = S.ax ? 0 : 1, m = (S.R[ax] + S.R[ax + 2]) / 2, low = [], high = []; for (const p of f.rest) { const c = middle(p)[ax]; if (Math.abs(c - m) < (S.R[ax + 2] - S.R[ax]) * 0.4) (low.reduce((s, q) => s + area(q), 0) < high.reduce((s, q) => s + area(q), 0) ? low : high).push(p); else (c < m ? low : high).push(p); }
    for (let lv = 0; lv < top; lv++) { const H = room(lv, 'stair', f.P, U.i, { core: true, keep: keep(S), stair: st.id }); if (!lv) U.root = H; if (lv < from) { const L = f.rest.map((p) => room(lv, area(p) > 12 ? 'laundry' : 'storage', p, U.i, { shut: lv > 0 || !U.door || !inside(p, U.door.u + U.door.iu * 0.45, U.door.v + U.door.iv * 0.45) })); link(C, I, L, [H], BD); continue; } let n = lv * 2; for (const g of [low, high]) { const no = n++; if (g.length) flat(lv, g, H, U.i, no); } }
  } };
  // ---- offices, schools, hotels, hospitals ------------------------------------------------------------------------------------------
  const STYLE = { office: { w: 3.7, d: 5.6, cor: 1.9, uses: ['office', 'office', 'meeting', 'office', 'copy', 'office', 'office', 'wc', 'office', 'kitchenette'] }, civic: { w: 4.2, d: 6, cor: 2.2, uses: ['office', 'meeting', 'office', 'wc', 'office', 'storage', 'office'] }, school: { w: 8.4, d: 7.2, cor: 2.6, uses: ['class', 'class', 'class', 'wc', 'class', 'staff', 'class'] }, university: { w: 7.6, d: 7.4, cor: 2.6, uses: ['class', 'office', 'class', 'wc', 'study', 'class', 'meeting'] }, kindergarten: { w: 5.6, d: 6, cor: 1.9, uses: ['play', 'play', 'wc', 'staff', 'play', 'kitchenette', 'storage'] }, hotel: { w: 3.9, d: 6, cor: 1.7, uses: ['room', 'room', 'room', 'room', 'room', 'storage', 'room'] }, hospital: { w: 4.6, d: 6.2, cor: 2.4, uses: ['ward', 'ward', 'exam', 'ward', 'wc', 'office', 'ward', 'storage'] }, station: { w: 5, d: 6, cor: 2.2, uses: ['office', 'storage', 'office', 'wc'] } };
  const offices = (P, door, kind, from = 0, back = null) => {
    const K = STYLE[kind] || STYLE.office, bb = bbox(P), W = bb[2] - bb[0], Dp = bb[3] - bb[1], ax = W >= Dp ? 0 : 1, sx = 1 - ax, deep = sx ? Dp : W, off = Math.floor(C.r() * K.uses.length), uses = (i) => K.uses[(i + off) % K.uses.length], blocks = []; let cors = [], entry = [P];
    if (area(P) > 90 && deep > 7.4) { // one corridor through the long middle
      const two = deep > K.d + K.cor + 3.4, fr = two ? Math.min(Math.max(deep * 0.5 - K.cor / 2, 3.6), K.d + 1.2) : deep - K.cor - 3.4 > 3.4 ? deep - K.cor : Math.max(3.4, deep - K.cor), front = door ? (sx ? door.iv > 0.5 : door.iu > 0.5) || !(sx ? door.iv < -0.5 : door.iu < -0.5) : true, a = front ? bb[sx] + fr : bb[sx + 2] - fr - K.cor, p = C.place(P, sx, a, a - 0.7, a + 0.7, -1), r = C.split(P, sx, p.c); if (r && r[0].length && r[1].length) { const n = [r[0]]; const mid = []; const rest = []; for (const h of r[1]) { const q = bbox(h); if (q[sx + 2] - p.c - K.cor < 2.2) { mid.push(h); continue; } const s = C.split(h, sx, p.c + K.cor); if (!s || !s[0].length) { rest.push(h); continue; } mid.push(...s[0]); rest.push(...s[1]); } cors = mid; blocks.push(...n[0], ...rest); entry = front ? n[0] : rest.length ? rest : n[0]; }
    }
    if (!blocks.length) blocks.push(P);
    // the entrance hall with the stairs, in the block with the door, touching the corridor
    let F = door && blocks.find((q) => inside(q, door.u + door.iu * 0.5, door.v + door.iv * 0.5)); let S = null, L = null; const cor = cors[0] && bbox(cors[0]), big = area(P) > 220, touch = cor ? [sx, F && middle(F)[sx] < middle(cors[0])[sx] ? cor[sx] : cor[sx + 2]] : null, opt = { list: [[1.45, 1.4, big ? 2.6 : 1.7], [1.25, 1.2, 1.5], [1.1, 1.05, 1.3], [0.95, 0.95, 1.05]], pre: 1.4, post: 1.25, far: 12, touch }; F ||= blocks[0];
    if (top > 1) S = find(F, door, opt); if (S) L = C.carve(F, S.R, S.ax ? 0 : 1, 1.3); if (!L) { S = null; const q = hall(C, F, door, { lane: 0, pass: big ? 5 : 3, run: 0, pre: big ? 2.4 : 1.8, post: big ? 2.4 : 1.8, touch }) || hall(C, F, door, { lane: 0, pass: 2, run: 0, pre: 1.2, post: 1.2, touch }); if (q) L = C.carve(F, q.R, 0, 1.3); }
    const st = S && addStairs(S, 0), pieces = blocks.filter((q) => q !== F || !L).concat(L ? L.rest : []);
    for (let lv = from; lv < (st ? top : 1); lv++) {
      const roots = [], L0 = []; if (L) { const H = room(lv, 'lobby', L.P, 0, { core: true, keep: st ? keep(S) : null, stair: st ? st.id : undefined }); roots.push(H); if (lv === from) I.units[0].root = H; } const cr = cors.map((p) => room(lv, 'corridor', p, 0, { core: true })); L0.push(...cr); const out = [];
      for (const p of pieces) { const q = bbox(p), a = area(p); if (a < 9) { out.push({ P: p, use: a < 3.2 ? 'storage' : a < 6 ? 'wc' : 'storage' }); continue; } const lx = q[2] - q[0] > q[3] - q[1] ? 0 : 1, wide = q[3 - lx] - q[1 - lx]; if (wide > 11 && a > 260) { const n = []; C.divide(p, Array.from({ length: Math.max(2, Math.round(a / (kind === 'school' ? 62 : 90))) }, () => ({ use: kind === 'school' ? 'class' : kind === 'office' ? 'open' : uses(out.length), a: 1 })), n, lv); out.push(...n); } else C.row(p, lx, K.w * (0.9 + C.r() * 0.3), uses, out, lv); }
      if (kind === 'hotel' && lv === 0) { const g = out.filter((q) => area(q.P) > 12); if (g[0]) g[0].use = 'dining'; if (g[1]) g[1].use = b.site === 'hotel' ? 'salon' : 'office'; }
      const R = out.map((q) => { let u = q.use; const a = area(q.P); if (u === 'wc' && a > 26) u = kind === 'school' ? 'staff' : 'storage'; if (u === 'office' && a > 45) u = 'open'; if (u === 'class' && a < 24) u = 'office'; if ((u === 'copy' || u === 'kitchenette') && a > 30) u = 'open'; return room(lv, u, q.P, 0); }); L0.push(...R); if (!roots.length) { roots.push(L0[0]); I.units[0].root ||= L0[0]; L0.shift(); } const lost = link(C, I, L0, roots, BD); for (const q of lost) q.shut = true;
      // not every door is open: the ones near the stairs, and rooms that lead further
      const lead = new Set(L0.map((q) => q.via)), m = roots[0].m, S2 = R.filter((q) => !lead.has(q.id)).sort((a, b) => Math.hypot(a.m[0] - m[0], a.m[1] - m[1]) - Math.hypot(b.m[0] - m[0], b.m[1] - m[1])); let sum = 0; S2.forEach((q) => { const a = area(q.P); if (sum > (kind === 'school' ? 420 : 230) || kind === 'hotel' && q.use === 'room' && C.r() < 0.6) { q.shut = true; for (const d of q.doors) d.locked = true; } else sum += a; });
    }
  };
  // ---- halls: shops, churches, workshops, sheds -------------------------------------------------------------------------------------
  const HALL = { garage: 'garage', shed: 'shed', boathouse: 'boats', barn: 'barn', warehouse: 'store', industrial: 'work', service: 'plant', bunker: 'shed', greenhouse: 'green', parking: 'garage', church: 'nave', sport: 'gym', kiosk: 'shop' };
  const halls = () => { const use = HALL[cls] || 'store', A = area(P0), bb = bbox(P0), Dp = bb[3] - bb[1]; const U = I.units[0];
    if (use === 'garage' && A > 60 && plan.doors.filter((d) => d.o.k === 'gate').length > 2 && cls === 'garage') { const g = doors.filter((d) => d.o.k === 'gate').sort((a, b) => a.u - b.u); let rest = P0; I.units.length = 0; for (let i = 0; i < g.length; i++) { let P = rest; if (i < g.length - 1) { const r = C.split(rest, 0, (g[i].u + g[i + 1].u) / 2); if (r && r[0].length && r[1].length) { P = r[0].sort((a, b) => area(b) - area(a))[0]; rest = r[1].sort((a, b) => area(b) - area(a))[0]; } } const R = room(0, 'garage', P, i); I.units.push({ i, P, door: g[i], root: R }); } return; }
    let main = P0; const out = []; if (A > 170 && Dp > 14 && (use === 'nave' || use === 'gym' || use === 'work' || use === 'store') && doors[0]) { // a small strip with office, toilets and storage beside the hall
      const near = use === 'nave' ? bb[3] - 4.2 : bb[1] + 4.4, r = C.split(P0, 1, C.place(P0, 1, near, near - 0.6, near + 0.6, 0).c); if (r && r[0].length && r[1].length) { const [S, M] = use === 'nave' ? [r[1], r[0]] : [r[0], r[1]]; const m = M.sort((a, b) => area(b) - area(a)); main = m[0]; for (const p of m.slice(1)) out.push({ P: p, use: 'storage' }); if (use === 'nave') for (const p of S) C.row(p, 0, 5, (i) => ['staff', 'storage', 'wc'][i % 3], out, 0); else { const D0 = doors[0]; for (const p of S) { const G = doors.filter((d) => inside(p, d.u + d.iu * 0.5, d.v + d.iv * 0.5)); if (G.some((d) => d.o.k === 'gate')) out.push({ P: p, use }); else C.row(p, 0, use === 'gym' ? 6 : 4.6, (i) => [use === 'gym' ? 'lobby' : 'office', 'wc', use === 'gym' ? 'changing' : 'staff', 'storage', use === 'gym' ? 'changing' : 'office'][i % 5], out, 0); } } } }
    const M = room(0, use, main, 0), L = out.map((q) => room(0, q.use, q.P, 0)); U.root = M; for (const q of link(C, I, L, [M], BD)) q.shut = true; };
  // ---- shops ------------------------------------------------------------------------------------------------------------------------
  const shops = () => { const bb = bbox(P0), Dp = bb[3] - bb[1], A = area(P0), S0 = plan.shops, ud = doors.filter((d) => d.o.unit !== undefined && d.o.glass), sd = doors.find((d) => d.o.unit === undefined && d.o.k === 'door'); let front = [P0], back = [];
    if (Dp > 7.2 && A > 55) { const w = Dp * (A > 900 ? 0.24 : 0.32), a = bb[3] - Math.max(2.8 + C.vary * 0.25, Math.min(A > 900 ? 9 : 6.5, w * (1 + C.vary * 0.12))), r = C.split(P0, 1, C.place(P0, 1, a, a - 0.6, a + 0.6, 0).c); if (r && r[0].length && r[1].length) { front = r[0]; back = r[1]; } }
    front.sort((a, b) => area(b) - area(a)); let S = null, st = null, H0 = null, upper = null; const B0 = back.sort((a, b) => area(b) - area(a))[0];
    if (top > 1) { const opt = { list: [[1.25, 1.05, 1.3], [1.1, 0.95, 1.1], [0.95, 0.85, 0.95]], pre: 1.0, post: 1.0, far: 14 }, src = B0 && sd && inside(B0, sd.u + sd.iu * 0.5, sd.v + sd.iv * 0.5) ? B0 : null; S = src && find(src, sd, opt); let f = S && C.carve(src, S.R, S.ax ? 0 : 1); if (!f && B0) { S = find(B0, sd || null, opt); f = S && C.carve(B0, S.R, S.ax ? 0 : 1); } if (f) { st = addStairs(S, 90); H0 = f.P; back = back.filter((p) => p !== B0).concat(f.rest); } }
    const R0 = [], units = []; let rest = front[0]; const n = Math.max(1, S0.length); I.units.length = 0; for (let i = 0; i < n; i++) { let P = rest; if (i < n - 1) { const c = C.E[plan.shops[i].e ?? plan.front], s = S0[i].s1, r = C.split(rest, 0, C.place(rest, 0, c.u + c.tu * s, c.u + c.tu * s - 0.4, c.u + c.tu * s + 0.4, 0).c); if (r && r[0].length && r[1].length) { P = r[0].sort((a, b) => area(b) - area(a))[0]; rest = r[1].sort((a, b) => area(b) - area(a))[0]; } } const R = room(0, 'shop', P, i, { shop: i }); I.units.push({ i, P, door: ud[i] || ud[0] || doors[0], root: R, shop: i }); R0.push(R); }
    for (const p of front.slice(1)) R0.push(room(0, area(p) > 20 ? 'shop' : 'storage', p, 0, { shop: 0 }));
    const H = H0 && room(0, 'stair', H0, 0, { core: true, keep: keep(S), stair: st.id }), out = []; for (const p of back) { const a = area(p), q = bbox(p), lx = q[2] - q[0] > q[3] - q[1] ? 0 : 1; if (a > 14) C.row(p, lx, Math.max(3.4, Math.min(8, (q[lx + 2] - q[lx]) / 3)), (i) => ['back', 'staff', 'wc', 'back', 'office'][i % 5], out, 0); else out.push({ P: p, use: a > 5 ? 'back' : a > 1.8 ? 'wc' : 'storage' }); }
    const L = out.map((q) => { let u = q.use; const a = area(q.P); if (u === 'wc' && a > 18) u = 'back'; return room(0, u, q.P, 0); }); const lost = link(C, I, [...L, ...(H ? [H] : [])], R0, BD); for (const q of lost) if (q !== H) q.shut = true;
    if (H) { const other = H && P0; void other; const f = [P0], pieces = []; let mid = null; const r = C.carve(P0, S.R, S.ax ? 0 : 1); if (r) { mid = r.P; pieces.push(...r.rest); const home = (plan.look.type || plan.type) !== 'glass' && C.r() < 0.55 && A < 700 && b.site !== 'bank'; for (let lv = 1; lv < top; lv++) { const T = room(lv, 'stair', mid, 0, { core: true, keep: keep(S), stair: st.id }); if (home) { const ax = S.ax ? 0 : 1, m = (S.R[ax] + S.R[ax + 2]) / 2, lo = [], hi = []; for (const p of pieces) (middle(p)[ax] < m ? lo : hi).push(p); let no = lv * 2; for (const g of [lo, hi]) { if (g.length) flat(lv, g, T, 0, no); no++; } } else { const o = []; for (const p of pieces) { const a = area(p), q = bbox(p), lx = q[2] - q[0] > q[3] - q[1] ? 0 : 1; if (a < 7) o.push({ P: p, use: 'storage' }); else if (a > 150) C.divide(p, Array.from({ length: Math.min(9, Math.round(a / 55)) }, (_, i) => ({ use: i % 4 === 1 ? 'meeting' : 'open', a: 1 })), o, lv); else C.row(p, lx, 4, (i) => ['office', 'meeting', 'office', 'wc', 'office', 'kitchenette'][(i + lv) % 6], o, lv); } const Q = o.map((q) => { let u = q.use; if (u === 'wc' && area(q.P) > 15) u = 'office'; return room(lv, u, q.P, 0); }); for (const q of link(C, I, Q, [T], BD)) q.shut = true; } } } }
  };

  I.units.push({ i: 0, P: P0, door: doors.find((d) => d.o.main) || doors[0], root: null });
  if (HOMEISH.has(cls)) { const ds = doors.filter((d) => d.o.unit !== undefined && !d.o.glass).sort((a, b) => a.u - b.u); if (ds.length > 1) { I.units.length = 0; let rest = P0; ds.forEach((d, i) => { let P = rest; if (i < ds.length - 1) { const w = ds[i + 1].u, c = cls === 'semi' ? (d.u + w) / 2 : w - (w - d.u) * 0.28, r = C.split(rest, 0, C.place(rest, 0, c, c - 0.5, c + 0.5, -1).c); if (r && r[0].length && r[1].length) { P = r[0].sort((a, b) => area(b) - area(a))[0]; rest = r[1].sort((a, b) => area(b) - area(a))[0]; } } I.units.push({ i, P, door: d, root: null }); }); } homes(I.units); }
  else if (plan.kind === 'flats' || cls === 'flats' && !plan.shops.length) { const ds = doors.filter((d) => d.o.unit !== undefined).sort((a, b) => a.u - b.u); if (ds.length > 1) { I.units.length = 0; let rest = P0; ds.forEach((d, i) => { let P = rest; if (i < ds.length - 1) { const c = (d.u + ds[i + 1].u) / 2, r = C.split(rest, 0, C.place(rest, 0, c, c - 1.2, c + 1.2, -1).c); if (r && r[0].length && r[1].length) { P = r[0].sort((a, b) => area(b) - area(a))[0]; rest = r[1].sort((a, b) => area(b) - area(a))[0]; } } I.units.push({ i, P, door: d, root: null }); }); } flats(C.r() < 0.3 && top > 2 ? 1 : 0, I.units); }
  else if (plan.kind === 'shop') shops();
  else if (HALLISH.has(cls)) halls();
  else offices(P0, I.units[0].door, cls);

  // ---- doors to the outside ----------------------------------------------------------------------------------------------------------
  for (const d of doors) { const u = d.u + d.iu * 0.45, v = d.v + d.iv * 0.45, R = I.rooms.find((r) => r.lv === d.o.lv && inside(r.P, u, v)); const q = { id: I.doors.length, lv: d.o.lv, a: R ? R.id : -1, b: -1, wall: -1, e: d.e, s: d.o.s, u: d.u, v: d.v, iu: d.iu, iv: d.iv, w: d.o.w, h: d.o.h, y: d.o.y, kind: d.o.k === 'gate' ? 'gate' : d.o.glass ? 'shopdoor' : 'front', o: d.o, locked: false, main: !!d.o.main, unit: R ? R.unit : 0 }; if (!R) continue; I.doors.push(q); R.doors.push(q); d.door = q; }
  // which rooms can be reached from outside
  const seen = new Set(), go = [...new Set(I.doors.filter((d) => d.b < 0 && d.a >= 0).map((d) => d.a))]; for (const i of go) seen.add(i); while (go.length) { const R = I.rooms[go.pop()]; const nx = []; for (const d of R.doors) if (!d.locked && d.b >= 0) nx.push(d.a === R.id ? d.b : d.a); if (R.stair !== undefined) for (const q of I.rooms) if (q.stair === R.stair && Math.abs(q.lv - R.lv) === 1) nx.push(q.id); for (const i of nx) if (!seen.has(i)) { seen.add(i); go.push(i); } } for (const R of I.rooms) if (!seen.has(R.id)) { if (!R.shut) R.off = true; else if (!R.doors.length) R.off = true; R.shut = true; }
  // some flats have nobody at home
  const F2 = new Map(); for (const R of I.rooms) if (R.flat !== undefined) { const k = R.unit * 1000 + R.flat; if (!F2.has(k)) F2.set(k, []); F2.get(k).push(R); } const q = rnd(b.seed + 5); for (const [, L] of F2) { L.lock = q() < 0.34; if (L.lock) for (const R of L) { R.shut = true; for (const d of R.doors) if (d.kind === 'entry') d.locked = true; } }
  return I;
}
