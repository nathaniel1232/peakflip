// The street graph as drivers see it: lanes, stop lines, curves through junctions, who gives way, lights, and the quickest way from here to there.
// No engine in here, so tools and tests can run it in node.
import { EDGES, NODES, FLAG, along, edgesNear } from '../world/roads.js';
import { clamp, wrapAngle } from '../core/math.js';

/** Who has the right of way: the higher number. Equal numbers: the one from the right. */
const RANK = { motorway: 7, trunk: 6, primary: 5, secondary: 5, tertiary: 4, unclassified: 2, residential: 2, living_street: 1, service: 0 };
/** How much longer a metre feels, so that through traffic stays on the big streets. */
const FEEL = { motorway: 0.9, trunk: 0.92, primary: 1, secondary: 1, tertiary: 1.05, unclassified: 1.35, residential: 1.7, living_street: 3, service: 3, pedestrian: 2.2 };
/** How many cars a class carries, per metre. Buses, vans and everybody else use the same list. */
export const LOAD = { motorway: 5, trunk: 5, primary: 5, secondary: 4, tertiary: 2.6, unclassified: 1.1, residential: 0.55, living_street: 0.12, service: 0 };
const KMH = 1 / 3.6, hyp = Math.hypot, abs = Math.abs;
/** Streets with ordinary traffic. Car parks, drives and back yards only see somebody who wants to go there. */
export const busy = (e) => e.car && e.cls !== 'service' && e.w >= 4;
/** Where a patrol car in a hurry goes: everything that is wide enough, pedestrian streets too. */
export const wide = (e) => (e.car && e.w >= 3) || (e.cls === 'pedestrian' && e.w >= 5);

let ARCS = [], JUNC = new Map(), RING = null, CURVES = new Map();
/** One direction of a street. id = edge * 2, plus 1 for the way against the drawing. */
class Arc {
  constructor(e, dir) { this.e = e; this.dir = dir; this.id = e.i * 2 + (dir > 0 ? 0 : 1); this.from = dir > 0 ? e.a : e.b; this.to = dir > 0 ? e.b : e.a; this.len = e.len; this.bad = e.one * dir < 0; this.v = clamp(e.speed || 30, 15, 110) * KMH; this.rank = RANK[e.cls] ?? 0; if (e.flag & FLAG.LINK) this.rank = Math.min(this.rank, 4.5); this.ring = rings().has(e.i); if (this.ring) this.v = Math.min(this.v, 8.4); this.segs = [null, null]; this.q = [[], []]; this.cq = []; this.zeb = null; this.park = null; this._f = false; }
  /** Finding the way touches thousands of these, driving only a few: the exact shape is worked out when somebody asks for it. */
  _fit() { const e = this.e, d = this.dir; this._f = true; this._gap = e.one && !this.bad && !this.ring ? other(e, d) : 99; this._n = e.one && !this.bad && e.w >= 7 && !this.ring && this._gap >= 6.6 ? 2 : 1; this._t0 = trim(e, d > 0 ? 0 : 1); this._t1 = trim(e, d > 0 ? 1 : 0); this._nose = _nose; return this; }
  /** Lanes in this direction. */
  get n() { return (this._f ? this : this._fit())._n; }
  get gap() { return (this._f ? this : this._fit())._gap; }
  /** Metres left free at the start and at the end. nose: the free end is shorter than it should be. */
  get t0() { return (this._f ? this : this._fit())._t0; }
  get t1() { return (this._f ? this : this._fit())._t1; }
  get nose() { return (this._f ? this : this._fit())._nose; }
  /** Sideways place of a lane, + is right of the middle. 0 = right lane, 1 = left lane. */
  off(lane = 0) { const w = this.e.w; if (this.e.one && !this.bad) return this.n === 2 ? (lane ? -Math.min(1.8, w / 4, this.gap / 2 - 1.15) : Math.min(1.8, w / 4)) : this.ring ? 0.7 : Math.max(0, 1.4 - this.gap / 2); return w < 4 ? 0.35 : Math.min(2.1, w / 4); }
  get back() { return arc(this.e, -this.dir); }
}
export function arc(e, dir) { const i = e.i * 2 + (dir > 0 ? 0 : 1); return ARCS[i] || (ARCS[i] = new Arc(e, dir)); }
export const arcById = (i) => arc(EDGES[i >> 1], i & 1 ? -1 : 1);
/** Forgets everything that was worked out. Tests only. */
export function resetNet() { ARCS = []; JUNC = new Map(); RING = null; CURVES = new Map(); SIG.length = 0; }

/** Direction of an edge at one of its ends, pointing away from the node. end 0 = its start. */
const AWAY = [];
function away(e, end) { const k = e.i * 2 + end; return AWAY[k] ?? (AWAY[k] = away0(e, end)); }
function away0(e, end) { const n = e.x.length, d = Math.min(7, e.len * 0.6), q = along(e, end ? e.len - d : d, _p), x = end ? e.x[n - 1] : e.x[0], z = end ? e.z[n - 1] : e.z[0]; return Math.atan2(q.x - x, q.z - z); }
const _p = {}, _q = {}, _r = {}; let _nose = false;

/** Metres to the carriageway of the other direction on the left of a one way street. Many are drawn closer together than they are wide. */
function other(e, dir) { let d = 99; for (let s = Math.min(8, e.len / 2); s < e.len; s += 16) { along(e, s, _q); const tx = _q.tx * dir, tz = _q.tz * dir, x = _q.x, z = _q.z, y = _q.y; edgesNear(x, z, 9, (f) => { if (f === e || !f.one || !busy(f)) return; for (let i = 0; i < f.x.length - 1; i++) { const ex = f.x[i + 1] - f.x[i], ez = f.z[i + 1] - f.z[i], l2 = ex * ex + ez * ez || 1e-6, t = ((x - f.x[i]) * ex + (z - f.z[i]) * ez) / l2; if (t < 0 || t > 1 || (ex * tx + ez * tz) * f.one > -0.8 * Math.sqrt(l2) || abs(f.y[i] - y) > 3) continue; const dx = f.x[i] + ex * t - x, dz = f.z[i] + ez * t - z; if (dx * -tz + dz * tx > 0) continue; d = Math.min(d, hyp(dx, dz)); } }); } return d; }

/** How far before a node the lane ends: far enough that a waiting car does not stand in the crossing street. */
function trim(e, end) {
  const node = NODES[end ? e.b : e.a], me = away(e, end); let n = 0, t = 0, f = 0; _nose = false; for (const o of node.e) { if (o === e || !o.car || o.flag & FLAG.MINOR) continue; n++; const oe = o.a === node.i ? 0 : 1, r = abs(wrapAngle(away(o, oe) - me)), s = Math.sin(r); if (s > 0.5) t = Math.max(t, (o.w / 2 + 0.5) / s); else if (r < 0.6) f = Math.max(f, Math.min(26, (2.6 + (o.one && o.w >= 7 ? 1.5 : 0) + (e.one && e.w >= 7 ? 1.5 : 0)) / Math.max(s, 0.1))); }
  if (n < 2) { let b = 0; for (const o of node.e) if (o !== e && o.car) b = Math.max(b, Math.PI - abs(wrapAngle(away(o, o.a === node.i ? 0 : 1) - me))); return Math.min(e.len * 0.3, 0.6 + clamp(b, 0, 1.6) * 3.4); } _nose = f > e.len * 0.44 + 1.5; return Math.min(e.len * 0.44, Math.max(1.4, Math.min(t, 8), f)); // f: two streets that part or join at a small angle need a longer nose. _nose: it does not fit on this piece, so one waits a piece earlier
}

// ---- roundabouts: small loops of one way pieces that really are round ----------------------------------------------------------
function rings() {
  if (RING) return RING; const set = RING = new Set(); set.list = []; const beg = (e) => (e.one > 0 ? e.a : e.b), end = (e) => (e.one > 0 ? e.b : e.a), dirAt = (e, last) => { const n = e.x.length, d = e.one, i = (d > 0) === last ? n - 2 : 0; return Math.atan2((e.x[i + 1] - e.x[i]) * d, (e.z[i + 1] - e.z[i]) * d); };
  for (const e of EDGES) {
    if (!e.car || !e.one || e.len > 110 || set.has(e.i)) continue; let c = e, L = 0, turn = 0, path = [], ok = false; for (let i = 0; i < 14; i++) {
      path.push(c); L += c.len; if (L > 260) break; const d = c.one, n = c.x.length; for (let q = 1; q < n - 1; q++) turn += d * wrapAngle(Math.atan2((c.x[q + 1] - c.x[q]) * d, (c.z[q + 1] - c.z[q]) * d) - Math.atan2((c.x[q] - c.x[q - 1]) * d, (c.z[q] - c.z[q - 1]) * d)) * d; const a = dirAt(c, true); let b = null, bt = -9; for (const o of NODES[end(c)].e) { if (!o.car || !o.one || beg(o) !== end(c)) continue; const t = wrapAngle(dirAt(o, false) - a); if (abs(t) < 2.4 && t > bt) { bt = t; b = o; } } if (!b) break; turn += bt; if (b === e) { ok = true; break; } c = b; }
    if (!ok || abs(turn - 2 * Math.PI) > 0.5) continue; let x = 0, z = 0, n = 0, lo = 1e9, hi = 0; for (const q of path) for (let s = 0; s < q.len; s += 2) { along(q, s, _p); x += _p.x; z += _p.z; n++; } x /= n; z /= n; for (const q of path) for (let s = 0; s < q.len; s += 2) { along(q, s, _p); const d = hyp(_p.x - x, _p.z - z); lo = Math.min(lo, d); hi = Math.max(hi, d); } if (lo / hi < 0.62 || L < 18) continue; for (const q of path) set.add(q.i); set.list.push({ x, z, r: (lo + hi) / 2, n: path.length });
  } return set;
}
export const roundabouts = () => rings().list;

// ---- where a lane runs: evenly spaced points, so that finding a place on it costs nothing -------------------------------------------
/** { L length, n pieces, p [x, y, z, ...], slow [[t, speed], ...] places that need a lower speed } */
export function lane(a, k = 0) {
  if (a.segs[k]) return a.segs[k]; const e = a.e, len = e.len, u0 = a.t0, u1 = Math.max(u0 + 0.05, len - a.t1), n = Math.max(1, Math.ceil((u1 - u0) / 3)), p = new Float32Array(n * 3 + 3), o = a.off(k); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, s = a.dir > 0 ? u : len - u, h = Math.min(3, s, len - s); along(e, s, _p); let x = _p.x, y = _p.y, z = _p.z, tx = _p.tx, tz = _p.tz; if (h > 0.2) { along(e, s - h, _q); along(e, s + h, _r); tx = _r.x - _q.x; tz = _r.z - _q.z; const l = hyp(tx, tz) || 1; tx /= l; tz /= l; along(e, s - h * 0.5, _q); along(e, s + h * 0.5, _r); x = (x * 2 + _q.x + _r.x) / 4; z = (z * 2 + _q.z + _r.z) / 4; } p[i * 3] = x - tz * a.dir * o; p[i * 3 + 1] = y; p[i * 3 + 2] = z + tx * a.dir * o; }
  return a.segs[k] = finish(p, n, a.v);
}
function finish(p, n, limit, rmin = 0) {
  let L = 0; for (let i = 0; i < n; i++) L += hyp(p[i * 3 + 3] - p[i * 3], p[i * 3 + 5] - p[i * 3 + 2]); const slow = [], step = L / n; for (let i = 1; i < n; i++) { const ax = p[i * 3] - p[i * 3 - 3], az = p[i * 3 + 2] - p[i * 3 - 1], bx = p[i * 3 + 3] - p[i * 3], bz = p[i * 3 + 5] - p[i * 3 + 2], t = abs(wrapAngle(Math.atan2(bx, bz) - Math.atan2(ax, az))); if (t < 0.02) continue; const v = Math.max(3, Math.sqrt(2.5 * step / t)); if (v < limit * 1.15) { const q = slow[slow.length - 1]; if (q && step * i - q[0] < 6) { if (v < q[1]) { q[0] = step * i; q[1] = v; } } else slow.push([step * i, v]); } } void rmin; return { L: Math.max(L, 0.05), n, p, slow, v: limit };
}
/** The curve from one lane into the next. */
export function curve(a, ka, b, kb) {
  const key = (a.id * 2 + ka) * 131072 + b.id * 2 + kb, had = CURVES.get(key); if (had) return had; if (CURVES.size > 6000) CURVES.clear(); const A = lane(a, ka), B = lane(b, kb), i = A.n * 3, x0 = A.p[i], y0 = A.p[i + 1], z0 = A.p[i + 2], x3 = B.p[0], y3 = B.p[1], z3 = B.p[2]; let tx = x0 - A.p[i - 3], tz = z0 - A.p[i - 1], ux = B.p[3] - x3, uz = B.p[5] - z3, l = hyp(tx, tz) || 1; tx /= l; tz /= l; l = hyp(ux, uz) || 1; ux /= l; uz /= l;
  const d = hyp(x3 - x0, z3 - z0), h = d * 0.39, n = clamp(Math.ceil(d / 1.5), 1, 16), p = new Float32Array(n * 3 + 3); for (let q = 0; q <= n; q++) { const t = q / n, m = 1 - t, c0 = m * m * m, c1 = 3 * m * m * t, c2 = 3 * m * t * t, c3 = t * t * t; p[q * 3] = c0 * x0 + c1 * (x0 + tx * h) + c2 * (x3 - ux * h) + c3 * x3; p[q * 3 + 1] = y0 + (y3 - y0) * t; p[q * 3 + 2] = c0 * z0 + c1 * (z0 + tz * h) + c2 * (z3 - uz * h) + c3 * z3; }
  const turn = wrapAngle(Math.atan2(ux, uz) - Math.atan2(tx, tz)), c = finish(p, n, Math.min(a.v, b.v) * 1.05); c.turn = turn; c.v = Math.min(a.v, b.v); if (abs(turn) > 0.12) { const R = c.L / abs(turn); c.v = Math.min(c.v, clamp(Math.sqrt(2.6 * R), 2.6, 30)); c.slow.length = 0; } CURVES.set(key, c); return c;
}
/** A place t metres along a piece: out = { x, y, z, tx, tz } */
export function at(s, t, out) { const f = clamp(t / s.L, 0, 1) * s.n, i = Math.min(s.n - 1, f | 0), k = f - i, p = s.p, j = i * 3, dx = p[j + 3] - p[j], dz = p[j + 5] - p[j + 2], l = hyp(dx, dz) || 1; out.x = p[j] + dx * k; out.y = p[j + 1] + (p[j + 4] - p[j + 1]) * k; out.z = p[j + 2] + dz * k; out.tx = dx / l; out.tz = dz / l; return out; }
/** Nearest place on a lane: { t, d, side } */
export function nearLane(s, x, z, out = {}) { let bd = 1e18, bt = 0, side = 0; const p = s.p; for (let i = 0; i < s.n; i++) { const j = i * 3, ax = p[j], az = p[j + 2], ex = p[j + 3] - ax, ez = p[j + 5] - az, l2 = ex * ex + ez * ez || 1e-6, k = clamp(((x - ax) * ex + (z - az) * ez) / l2, 0, 1), dx = x - ax - ex * k, dz = z - az - ez * k, d = dx * dx + dz * dz; if (d < bd) { bd = d; bt = (i + k) / s.n * s.L; side = ex * dz - ez * dx; } } out.d = Math.sqrt(bd); out.t = bt; out.side = side >= 0 ? out.d : -out.d; return out; }

// ---- junctions --------------------------------------------------------------------------------------------------------------------------
/** Everything that meets in one node: arms in the order of their direction, and list = who is on the way through or about to be. */
class Junction {
  constructor(n) { this.node = n; const N = NODES[n]; this.x = N.x; this.y = N.y; this.z = N.z; this.list = []; this.sig = null; this.arms = N.e.filter((e) => busy(e) || (e.car && !(e.flag & FLAG.MINOR) && e.cls !== 'service')).map((e) => { const end = e.a === n ? 0 : 1; return { e, ang: away(e, end) }; }).sort((a, b) => a.ang - b.ang); this.index = new Map(this.arms.map((a, i) => [a.e.i, i])); this.n = this.arms.length; this.ring = this.arms.some((a) => rings().has(a.e.i)); this.rank = this.arms.reduce((m, a) => Math.max(m, RANK[a.e.cls] ?? 0), 0); }
  arm(e) { return this.index.get(e.i) ?? -1; }
  /** Do two ways through here cross or end in the same street? Coming in and going out are two places on the rim of the junction. */
  cross(a, b, c, d) { if (b === d) return true; const i = this.arm(a.e) * 2 + 1, o = this.arm(b.e) * 2, p = this.arm(c.e) * 2 + 1, q = this.arm(d.e) * 2; if (i < 0 || o < 0 || p < 0 || q < 0) return true; const lo = Math.min(i, o), hi = Math.max(i, o); return (p > lo && p < hi) !== (q > lo && q < hi); }
  /** Must somebody going a -> b wait for somebody going c -> d? Only asked when the two ways cross. */
  yields(a, b, c, d) {
    if (a.ring !== c.ring) return c.ring; if (!this.sig && a.rank !== c.rank) return a.rank < c.rank; const i = this.arms[this.arm(a.e)], p = this.arms[this.arm(c.e)]; if (!i || !p) return false; const r = wrapAngle(p.ang - i.ang - Math.PI); // 0 = comes towards me, minus = from my right
    if (abs(r) < 0.7) return this.side(a, b) > this.side(c, d) + 0.35; if (this.sig) return r < 0; return r < 0 && r > -2.7;
  }
  /** How far a way through here turns, + is left. */
  side(a, b) { const i = this.arms[this.arm(a.e)], o = this.arms[this.arm(b.e)]; return i && o ? wrapAngle(o.ang - i.ang - Math.PI) : 0; }
}
export function junction(n) { let j = JUNC.get(n); if (!j) { JUNC.set(n, j = new Junction(n)); for (const s of SIG) tie(s, j); } return j; }

// ---- traffic lights. The cycle is the one of the lamps in src/world/street-mat.js -----------------------------------------------------------
export const CYCLE = 56, GO = 22, AMBER = 3; const SIG = [];
/** points: [{ x, z, rot, group, offset }]. Posts that stand together control one junction. Without groups the big street and the others take turns. */
export function setSignals(points) {
  SIG.length = 0; for (const p of points) { let s = SIG.find((q) => q.p.some((o) => hyp(o.x - p.x, o.z - p.z) < 26)); if (!s) SIG.push(s = { p: [], axis: null, offset: 0, groups: false }); s.p.push(p); }
  for (const s of SIG) { s.x = s.p.reduce((a, q) => a + q.x, 0) / s.p.length; s.z = s.p.reduce((a, q) => a + q.z, 0) / s.p.length; s.groups = s.p.every((q) => q.group !== undefined && q.rot !== undefined); s.offset = s.p[0].offset ?? ((Math.round(s.x) * 7 + Math.round(s.z) * 13) % 50 + 50) % 50 / 100; s.nodes = new Set(); let br = -1; for (const n of nodesNear(s.x, s.z, 34)) { if (!s.p.some((q) => hyp(q.x - n.x, q.z - n.z) < 16)) continue; s.nodes.add(n.i); for (const e of n.e) if (busy(e)) { const r = (RANK[e.cls] ?? 0) + e.len * 1e-4; if (r > br) { br = r; s.axis = away(e, e.a === n.i ? 0 : 1); } } } } for (const j of JUNC.values()) { j.sig = null; for (const s of SIG) tie(s, j); } for (const a of ARCS) if (a) a.lamp = undefined; return SIG;
}
/** The same from the city itself (G.street.signals): [{ x, z, nodes: Set, offset, approaches: [{ edge, dir, group, s }] }]. Then the lamps, the stop lines and the drivers agree. */
export function setLights(list) { SIG.length = 0; for (const j of list) { if (!j.nodes || !j.approaches) continue; const by = new Map(); for (const a of j.approaches) by.set(a.edge.i * 2 + (a.dir > 0 ? 0 : 1), { group: a.group, offset: j.offset, line: a.dir > 0 ? a.edge.len - a.s : a.s }); SIG.push({ x: j.x, z: j.z, p: [], nodes: j.nodes, offset: j.offset, by }); } for (const j of JUNC.values()) { j.sig = null; for (const s of SIG) tie(s, j); } for (const a of ARCS) if (a) a.lamp = undefined; }
const tie = (s, j) => { if (s.nodes.has(j.node)) j.sig = s; };
function nodesNear(x, z, r) { const S = new Set(); edgesNear(x, z, r, (e) => { for (const n of [e.a, e.b]) if (hyp(NODES[n].x - x, NODES[n].z - z) < r) S.add(NODES[n]); }); return S; }
/** The light at the end of a street, or null: { group, offset }. Pieces inside the junction have none, so nobody waits in the middle. */
export function lamp(a) {
  if (a.lamp !== undefined) return a.lamp; const j = junction(a.to), s = j.sig; if (!s || s.nodes.has(a.from) || j.n < 2) return a.lamp = null; if (s.by) return a.lamp = s.by.get(a.id) || null; const h = away(a.e, a.dir > 0 ? 1 : 0); if (s.groups) { let b = null, bs = 1e9; for (const p of s.p) { const d = hyp(p.x - j.x, p.z - j.z) + abs(wrapAngle(p.rot - h)) * 9; if (d < bs) { bs = d; b = p; } } return a.lamp = { group: b.group, offset: b.offset ?? s.offset }; } return a.lamp = { group: abs(Math.cos(h - s.axis)) > 0.707 ? 0 : 1, offset: s.offset };
}
/** 'green' 'amber' 'red' 'ready' at time t. */
export function light(l, t) { t = (((t + Math.round(l.offset * 100) / 100 * CYCLE - l.group * CYCLE / 2) % CYCLE) + CYCLE) % CYCLE; return t < GO ? 'green' : t < GO + AMBER ? 'amber' : t >= CYCLE - 2 ? 'ready' : 'red'; }
export const signals = SIG;

// ---- finding the way --------------------------------------------------------------------------------------------------------------------------------
/** Nearest street for driving: { e, s, d, y, side } or null */
export function nearEdge(x, z, max = 60, ok = busy, y = null) { let b = null, bd = max * max; edgesNear(x, z, max, (e) => { if (!ok(e)) return; const n = e.x.length; for (let i = 0; i < n - 1; i++) { const ax = e.x[i], az = e.z[i], ex = e.x[i + 1] - ax, ez = e.z[i + 1] - az, l2 = ex * ex + ez * ez || 1e-6, t = clamp(((x - ax) * ex + (z - az) * ez) / l2, 0, 1), dx = x - ax - ex * t, dz = z - az - ez * t; let d = dx * dx + dz * dz; if (d >= bd) continue; const h = e.y[i] + (e.y[i + 1] - e.y[i]) * t; if (y !== null) { d += (h - y) ** 2 * 4; if (d >= bd) continue; } bd = d; b = b || {}; b.e = e; const l = Math.sqrt(l2); b.s = e.s[i] + l * t; b.d = hyp(dx, dz); b.y = h; b.side = (ex * dz - ez * dx) / l; b.tx = ex / l; b.tz = ez / l; } }); return b; }
/**
 * Quickest way that starts on arc a (at its end) and ends on the street g.e: list of arcs behind a, or null. Never turns round on the spot.
 * greed: speed that is assumed for the rest of the way: lower finds a way sooner, but not always the best.
 * against: seconds of fear per wrong way street (police), Infinity = never. both: may also turn round first.
 */
export function plan(a, g, { ok = busy, against = Infinity, max = 6000, turn = Infinity, greed = 15 } = {}) {
  if (a.e === g.e && !a.bad && g.free) return []; const dist = new Map(), from = new Map(), heap = [], gx = NODES[g.e.a].x, gz = NODES[g.e.a].z, h = (b) => hyp(NODES[b.to].x - gx, NODES[b.to].z - gz) / greed; let steps = 0;
  const push = (b, d, p) => { if (d >= (dist.get(b) ?? Infinity)) return; dist.set(b, d); from.set(b, p); heap.push([d + h(b), b, d]); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; const t = heap[q]; heap[q] = heap[i]; heap[i] = t; i = q; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; const t = heap[c]; heap[c] = heap[i]; heap[i] = t; i = c; } } return r; };
  push(a, 0, null); if (turn < Infinity) push(a.back, turn, null); while (heap.length && steps++ < max) {
    const [, b, d] = pop(); if (d > dist.get(b) + 1e-6) continue; if (b.e === g.e && b !== a && (!g.dir || g.dir === b.dir) && !(b.bad && against === Infinity)) { const L = []; for (let c = b; c; c = from.get(c)) if (c !== a) L.push(c); return L.reverse(); }
    const N = NODES[b.to], ha = away(b.e, b.dir > 0 ? 1 : 0); for (const e of N.e) { if (!ok(e) && e !== g.e) continue; if (e === b.e) continue; const dir = e.a === N.i ? 1 : -1, c = arc(e, dir); if (c.bad && against === Infinity) continue; const r = abs(wrapAngle(away(e, dir > 0 ? 0 : 1) - ha - Math.PI)), w = e.len / c.v * (against < Infinity ? 1 : FEEL[e.cls] ?? 2) + (c.bad ? against + e.len * 0.06 : 0) + (N.e.length > 2 ? (r > 2.5 ? 14 : r > 0.6 ? 2.2 : 0.3) : 0); push(c, d + w, b); }
  } return null;
}
/** A place that somebody might want to drive to, between lo and hi metres away. */
export function somewhere(x, z, lo, hi, R = Math.random) { for (let i = 0; i < 14; i++) { const a = R() * 6.2832, d = lo + R() * (hi - lo), q = nearEdge(x + Math.sin(a) * d, z + Math.cos(a) * d, 130); if (q && R() < 0.25 + (LOAD[q.e.cls] || 0) * 0.15) return q; } return null; }
/** Straight on, whatever the street is called: where somebody who just keeps driving will be. Calls cb(arc, metres to its start) until it returns true or max is reached. */
export function ahead(a, u, max, cb, ok = wide) { let d = a.len - u, c = a; const seen = new Set([a.e.i]); while (d < max) { const N = NODES[c.to], h = away(c.e, c.dir > 0 ? 1 : 0); let b = null, bs = 1e9; for (const e of N.e) { if (e === c.e || !ok(e) || seen.has(e.i)) continue; const o = arc(e, e.a === N.i ? 1 : -1), r = abs(wrapAngle(away(e, o.dir > 0 ? 0 : 1) - h - Math.PI)), s = r - (o.rank - c.rank) * 0.16 + (o.bad ? 2 : 0); if (r < 2.2 && s < bs) { bs = s; b = o; } } if (!b) return null; if (cb(b, d)) return b; seen.add(b.e.i); d += b.len; c = b; } return null; }
export { EDGES, NODES, FLAG, away };
