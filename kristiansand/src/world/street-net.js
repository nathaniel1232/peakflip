// The road rules: which road gives way to which, where signals stand and when they change, and which sign belongs where. Works on the road graph, tile by tile.
import { NODES, FLAG, along, edgesNear } from './roads.js';
import { CITY, districtAt } from './layout.js';
import { TILE, GC, COVER, KERB_H, PROPS } from './data.js';
import { builtAt } from './plan.js';
import { hash2 } from '../core/math.js';
import { CELL, STYLE } from './street-print.js';
import { CYCLE, signalState } from './street-mat.js';

const RANK = { motorway: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 1, living_street: 1, service: 0 }, OLDTOWN = new Set(['centre', 'pose', 'fort']);
export const rank = (e) => (e.car ? RANK[e.cls] ?? 0 : -1);
const nameOf = (e) => (e.name ? CITY.names[e.name] : '');

// ---- one tile and what is known about it ----------------------------------------------------------------------------------------------
/** Helper for everything that places things in a tile: what lies where, and which spots are taken. */
export class Site {
  constructor(world, t, bag) { this.w = world; this.t = t; this.bag = bag; this.x0 = t.x; this.z0 = t.z; this.x1 = t.x + TILE; this.z1 = t.z + TILE; this.p = world.packs[t.k]; this.occ = new Map(); this.style = districtAt(t.x + 128, t.z + 128)?.s || 'mid'; }
  in(x, z) { return x >= this.x0 && x < this.x1 && z >= this.z0 && z < this.z1; }
  cls(x, z) { return this.w.classAt(x, z); }
  y(x, z) { return this.w.heightAt(x, z); }
  built(x, z, not) { const p = this.w.packAt(x, z); return p ? builtAt(p, x, z, p === this.p ? not : -1) : -1; }
  free(x, z, r) { for (let j = Math.floor((z - r - 3) / 6); j <= Math.floor((z + r + 3) / 6); j++) for (let i = Math.floor((x - r - 3) / 6); i <= Math.floor((x + r + 3) / 6); i++) { const l = this.occ.get(j * 8192 + i); if (l) for (let q = 0; q < l.length; q += 3) if ((l[q] - x) ** 2 + (l[q + 1] - z) ** 2 < (l[q + 2] + r) ** 2) return false; } return true; }
  take(x, z, r) { const k = Math.floor(z / 6) * 8192 + Math.floor(x / 6); let l = this.occ.get(k); if (!l) this.occ.set(k, l = []); l.push(x, z, r); }
  /** Dry open ground nothing stands on. */
  open(x, z, r = 0.3, not = -1) { return this.built(x, z, not) < 0 && this.free(x, z, r) && this.w.waterAt(x, z) === -Infinity; }
  soft(x, z) { const c = this.cls(x, z); return c === GC.GRASS || c === GC.REST && this.w.coverAt(x, z) !== COVER.CITY; }
  /** Paved ground for feet: pavements, squares, quays and what lies between the houses in town. */
  paved(x, z) { const c = this.cls(x, z); return c === GC.WALK || c === GC.PAVE || c === GC.QUAY || c === GC.REST && this.w.coverAt(x, z) === COVER.CITY; }
  /** Puts a sign up: one post and its plates from top to bottom. plates: [shape, picture] or { word, style, h }. rot: where it faces. */
  sign(x, z, rot, plates, { h = 0, r = 0.25, both = false } = {}) {
    const y = this.y(x, z), B = this.bag, w = []; let top = 0; for (const q of plates) top += Array.isArray(q) ? 0.92 * (q[2] || 0.68) : (q.h || 0.24) + 0.03; const H = Math.max(h, 2.25 + top), s = Math.sin(rot), c = Math.cos(rot); let at = H; const W = this.words;
    for (const q of plates) { if (Array.isArray(q)) { const k = q[2] || 0.68, m = at - 0.46 * k; w.push(B.put(q[0], x + s * 0.0, y + m, z + c * 0.0, rot, { sx: k, sy: k, p: CELL[q[1]] })); if (both) w.push(B.put(q[0], x, y + m, z, rot + Math.PI, { sx: k, sy: k, p: CELL[q[1]] })); at -= 0.92 * k; } else { const hh = q.h || 0.24, n = W.take(q.word, q.style ?? STYLE.white); if (n < 0) continue; B.words.push(q.word); const len = W.ratio(q.word) * hh, m = at - hh / 2, o = q.side ? len / 2 : 0, ry = rot + (q.turn || 0), cx = Math.cos(ry), sx = Math.sin(ry); for (const f of [0, Math.PI]) w.push(B.put('word', x + cx * o, y + m, z - sx * o, ry + f, { sx: len, sy: hh, p: n })); at -= hh + 0.03; } }
    const post = B.put('post', x, y - 0.1, z, rot, { sy: H + 0.1, w }); this.take(x, z, r); return post;
  }
}

/** First good place beside a road at s metres along it, on the right (side 1) or left (-1). -> { x, z, tx, tz, off } or null */
export function verge(S, e, s, side, { from = 0.45, to = 4.2, r = 0.2, step = 0.3 } = {}) {
  const q = along(e, s, {}), nx = -q.tz * side, nz = q.tx * side; for (let o = e.w / 2 + from; o < e.w / 2 + to; o += step) { const x = q.x + nx * o, z = q.z + nz * o, c = S.cls(x, z); if (c === GC.ROAD || c === GC.CYCLE || c === GC.PARK || c === GC.RAIL || c === GC.HOLE) continue; if (S.cls(x - nx * 0.3, z - nz * 0.3) === GC.ROAD && c === GC.WALK && step < 0.4) { o += 0.15; } const X = q.x + nx * o, Z = q.z + nz * o; if (S.built(X, Z) >= 0) return null; if (!S.free(X, Z, r)) continue; if (S.w.waterAt(X, Z) > -Infinity) return null; return { x: X, z: Z, tx: q.tx, tz: q.tz, off: o, y: q.y }; } return null;
}
const face = (tx, tz) => Math.atan2(-tx, -tz);

// ---- what does not depend on tiles ------------------------------------------------------------------------------------------------------
/** Arms of a node: [{ e, out: 1 when the edge starts here, tx, tz (away from the node), rank, name }] */
export function arms(n) { const l = []; for (const e of n.e) { if (e.a === n.i) { const k = Math.min(e.x.length - 1, e.len > 9 ? 2 : 1), dx = e.x[k] - n.x, dz = e.z[k] - n.z, d = Math.hypot(dx, dz) || 1; l.push({ e, out: 1, tx: dx / d, tz: dz / d, rank: rank(e) }); } if (e.b === n.i) { const m = e.x.length - 1, k = Math.max(0, m - (e.len > 9 ? 2 : 1)), dx = e.x[k] - n.x, dz = e.z[k] - n.z, d = Math.hypot(dx, dz) || 1; l.push({ e, out: 0, tx: dx / d, tz: dz / d, rank: rank(e) }); } } return l; }
/** May cars arrive at the node / leave it along this arm? */
export const comes = (a) => (a.out ? a.e.one <= 0 : a.e.one >= 0), leaves = (a) => (a.out ? a.e.one >= 0 : a.e.one <= 0);
const ringMemo = new Map();
/** Is this edge part of a roundabout? Follows one way pieces of road and looks whether they come back within 200 m. */
export function isRing(e) {
  if (!e.one || !e.car || e.len > 90) return false; const m = ringMemo.get(e.i); if (m !== undefined) return m; let c = e, dir = e.one, len = 0, turn = 0, ok = false; const seen = [e]; const h = (q, d, end) => { const n = q.x.length, i = end ? (d > 0 ? n - 1 : 0) : d > 0 ? 0 : n - 1, j = end ? (d > 0 ? n - 2 : 1) : d > 0 ? 1 : n - 2; return end ? Math.atan2(q.x[i] - q.x[j], q.z[i] - q.z[j]) : Math.atan2(q.x[j] - q.x[i], q.z[j] - q.z[i]); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (let i = 0; i < 24 && len < 220; i++) { len += c.len; let a = h(c, dir, false); for (let q = 1; q < c.x.length - 1; q++) { const k = dir > 0 ? q : c.x.length - 1 - q, b = Math.atan2(c.x[k + dir] - c.x[k], c.z[k + dir] - c.z[k]); turn += wrap(b - a); a = b; } const n = NODES[dir > 0 ? c.b : c.a], a0 = h(c, dir, true); let best = null, bd = 9; for (const o of n.e) { if (o === c || !o.one || !o.car) continue; const d2 = o.a === n.i && o.one > 0 ? 1 : o.b === n.i && o.one < 0 ? -1 : 0; if (!d2) continue; const w = wrap(h(o, d2, false) - a0), k = Math.abs(w - 0.35); if (Math.abs(w) < 1.4 && k < bd) { bd = k; best = [o, d2, w]; } } if (!best) break; turn += best[2]; [c, dir] = best; if (c === e) { ok = Math.abs(turn) > 5.5 && Math.abs(turn) < 7.2; break; } seen.push(c); }
  for (const s of ok ? seen : [e]) ringMemo.set(s.i, ok); return ok;
}
/** Follows the main road from an arm for about max metres and tells which part of town it leads to. */
function leads(a, max = 1700) { let e = a.e, dir = a.out ? 1 : -1, len = 0; const seen = new Set(); for (let i = 0; i < 90 && len < max; i++) { seen.add(e.i); len += e.len; const n = NODES[dir > 0 ? e.b : e.a], L = arms(n), me = L.find((q) => q.e === e) || L[0]; let b = null, bk = -9; for (const q of L) { if (q.e === e || seen.has(q.e.i) || q.rank < 2 || !leaves(q)) continue; const k = -(q.tx * me.tx + q.tz * me.tz) + q.rank * 0.45 + (q.e.name && q.e.name === e.name ? 0.7 : 0); if (k > bk) { bk = k; b = q; } } if (!b) break; e = b.e; dir = b.out ? 1 : -1; } const q = along(e, dir > 0 ? e.len : 0, {}), d = districtAt(q.x, q.z); return { name: d?.n || '', x: q.x, z: q.z, len }; }
const AWAY = [['Arendal', 1, 0.35], ['Stavanger', -1, 0.1], ['Evje', -0.35, 1]];

// ---- signals ------------------------------------------------------------------------------------------------------------------------------
export class Signals {
  constructor() { this.list = []; this.byPack = new Map(); this.byEdge = new Map(); }
  /** Finds the junctions the signal points of a pack belong to. */
  addPack(p) {
    const out = [], pts = []; for (let i = 0; i < p.pType.length; i++) if (PROPS[p.pType[i]] === 'signal') pts.push([p.pPos[i * 2] / 20 + p.X0, p.pPos[i * 2 + 1] / 20 + p.Z0]);
    for (const [x, z] of pts) { let best = null, bk = 1e9; const seen = new Set(); edgesNear(x, z, 40, (e) => { if (!e.car || e.flag & FLAG.MINOR || rank(e) < 1) return; for (const i of [e.a, e.b]) { if (seen.has(i)) continue; seen.add(i); const n = NODES[i], d = Math.hypot(n.x - x, n.z - z); if (d > 32) continue; const L = arms(n).filter((a) => a.rank >= 1); if (L.length < 3) continue; const k = d - L.length * 4; if (k < bk) { bk = k; best = n; } } }); if (!best) { out.push(this._make(null, x, z)); continue; } if (this.list.some((j) => j.node && Math.hypot(j.x - best.x, j.z - best.z) < 26)) continue; out.push(this._make(best, best.x, best.z)); }
    this.byPack.set(p.k, out.filter(Boolean)); return out;
  }
  _make(n, x, z) {
    const off = Math.round(hash2(Math.round(x), Math.round(z), 7) * 99) / 100, j = { x, z, node: n, offset: off, approaches: [] }; if (n) {
      // junctions of roads with two carriageways have several nodes: collect all arms that come in from outside
      const near = new Set([n.i]); for (let k = 0; k < 2; k++) for (const i of [...near]) for (const e of NODES[i].e) if (e.car && e.len < 17) for (const o of [e.a, e.b]) if (Math.hypot(NODES[o].x - n.x, NODES[o].z - n.z) < 26) near.add(o); const A = []; for (const i of near) for (const a of arms(NODES[i])) if (a.rank >= 1 && !(near.has(a.e.a) && near.has(a.e.b))) A.push(a); if (A.length < 3) return null; let m = A[0]; for (const a of A) if (a.rank > m.rank) m = a; j.y = n.y; j.arms = A; j.nodes = near;
      for (const a of A) { const g = Math.abs(a.tx * m.tx + a.tz * m.tz) > 0.68 ? 0 : 1; a.group = g; if (!comes(a)) continue; const s = Math.min(a.e.len * 0.6, this._line(a, A)), ap = { x: 0, y: 0, z: 0, edge: a.e, dir: a.out ? -1 : 1, s: a.out ? s : a.e.len - s, group: g, state: 'red', arm: a }, q = along(a.e, ap.s, {}); ap.x = q.x; ap.y = q.y; ap.z = q.z; ap.yaw = Math.atan2(-a.tx, -a.tz); j.approaches.push(ap); this.byEdge.set(a.e.i * 2 + (ap.dir > 0 ? 1 : 0), ap); }
    } else return null; this.list.push(j); return j;
  }
  /** Distance from the node to the stop line: clear of the widest crossing road and its zebra. */
  _line(a, A) { let w = 4; for (const b of A) { const k = Math.abs(a.tx * b.tz - a.tz * b.tx); if (k > 0.4) w = Math.max(w, (b.e.w / 2 + (b.e.walk ? b.e.walkW : 0)) / k); } return w + 5.2; }
  dropPack(k) { const l = this.byPack.get(k); this.byPack.delete(k); if (l) for (const j of l) { const i = this.list.indexOf(j); if (i >= 0) this.list.splice(i, 1); for (const a of j.approaches) this.byEdge.delete(a.edge.i * 2 + (a.dir > 0 ? 1 : 0)); } }
  update(t) { for (const j of this.list) for (const a of j.approaches) a.state = signalState(a.group, j.offset, t); }
  /** Signal for somebody who drives along an edge in direction dir (1 or -1): { x, y, z, s, state } or null. */
  at(e, dir) { return this.byEdge.get(e.i * 2 + (dir > 0 ? 1 : 0)) || null; }
  /** Is a node part of a junction with signals? */
  node(i) { for (const j of this.list) if (j.nodes?.has(i)) return j; return null; }
}

// ---- signs, teeth and lines at one tile ----------------------------------------------------------------------------------------------------
/** Everything that follows from the road graph in one tile. Generator. paint: Paint, sig: Signals. */
export function* roads(S, paint, sig, data) {
  const cx = S.x0 + 128, cz = S.z0 + 128, E = [], N = new Set(); edgesNear(cx, cz, 128, (e) => { if (e.car && !(e.flag & (FLAG.TUNNEL | FLAG.BRIDGE))) E.push(e); }); for (const e of E) { N.add(e.a); N.add(e.b); } yield; let k = 0;
  for (const i of N) { const n = NODES[i]; if (n.x < S.x0 - 40 || n.x > S.x1 + 40 || n.z < S.z0 - 40 || n.z > S.z1 + 40) continue; node(S, paint, sig, n, data); if (++k % 6 === 0) yield; }
  for (const e of E) { edge(S, paint, e, data); if (++k % 10 === 0) yield; }
}
// beside arm a, d metres from its node, side 1 = right hand of those who drive to the node, or away from it with leaving
const put = (S, a, d, side, plates, o = {}) => {
  const e = a.e; if (e.len < d + 2) d = e.len * 0.5; const s = a.out ? d : e.len - d, sd = side * (a.out ? -1 : 1) * (o.leaving ? -1 : 1), v = verge(S, e, s, sd, { from: o.from ?? 0.5, r: 0.28 }); if (!v || !S.in(v.x, v.z)) return null; const k = (a.out ? 1 : -1) * (o.leaving ? -1 : 1); return S.sign(v.x, v.z, Math.atan2(v.tx * k, v.tz * k), plates, o);
};
function node(S, paint, sig, n, data) {
  const A = arms(n).filter((a) => a.rank >= 0); if (A.length < 2) return; let top = 0; for (const a of A) top = Math.max(top, a.rank); const J = sig.node(n.i), ringN = A.filter((a) => isRing(a.e)); if (J && J.node === n) junction(S, paint, J, data);
  if (A.length === 2) { speedChange(S, A); return; } const signalled = !!J; const main = A.filter((a) => a.rank === top);
  if (ringN.length >= 2) { for (const a of A) { if (isRing(a.e) || a.rank < 1) continue; const d = ringN[0].e.w / 2 + 1.6; if (comes(a)) { put(S, a, d + 1.2, 1, [['triDown', 'yield', 0.78], ['disc', 'ring', 0.62]]); teeth(S, paint, a, d); } } }
  else if (!signalled) for (const a of A) {
    const fast = top >= 3 || (top === 2 && main[0].e.speed >= 50), through = main.length >= 2, minor = a.rank < top && a.rank >= 1 || a.rank === top && main.length === 3 && top >= 3 && a === stem(main); if (!fast || !through && !minor || !comes(a) || a.e.flag & FLAG.MINOR) continue; if (minor) { const m = main.find((q) => q !== a) || main[0], sn = Math.max(0.5, Math.abs(a.tx * m.tz - a.tz * m.tx)), d = Math.min(14, (m.e.w / 2 + 0.6 + (m.e.walk ? m.e.walkW : 0) * 0) / sn + 0.4); put(S, a, d + (m.e.walk ? m.e.walkW : 0) + 0.8, 1, [['triDown', 'yield', 0.72]]); teeth(S, paint, a, d); }
    else if (a.e.len > 45 && a.rank >= 3 && leaves(a) && hash2(n.i, 3) < 0.5) put(S, a, 14, 1, [['diamond', 'priority', 0.6]], { leaving: true });
  }
  if (top <= 1 && !signalled) for (const a of A) if (a.e.one && comes(a) === false && leaves(a) && a.rank === 1 && a.e.len > 30 && OLDTOWN.has(S.style)) put(S, a, 6, 1, [['square', 'oneWay', 0.6]], { leaving: true });
  for (const a of A) if (a.e.one && !leaves(a) && comes(a) && a.rank >= 1 && a.rank <= 4 && a.e.len > 24 && !isRing(a.e)) { put(S, a, 5.5, 1, [['disc', 'noEntry', 0.62]], { leaving: true }); }
  zones(S, n, A, top); names(S, n, A, top); if (top >= 4) directions(S, n, A, top, ringN.length >= 2);
  if (top <= 2 && hash2(n.i, 11) < 0.16) corner(S, n, A, 'cabinet', 3.5); else if (hash2(n.i, 12) < 0.05) corner(S, n, A, 'grit', 4);
}
const stem = (m) => { let b = m[0], k = 9; for (const a of m) { let s = 0; for (const c of m) if (c !== a) s = Math.max(s, -(a.tx * c.tx + a.tz * c.tz)); if (s < k) { k = s; b = a; } } return b; };
/** Dotted teeth across the lane that has to wait, d metres before the node. */
function teeth(S, paint, a, d) { const e = a.e; if (e.len < d + 3 || e.w < 4) return; const q = along(e, a.out ? d : e.len - d, {}); if (!S.in(q.x, q.z) || S.cls(q.x, q.z) !== GC.ROAD) return; const k = a.out ? -1 : 1, tx = q.tx * k, tz = q.tz * k, h = e.one ? e.w / 2 - 0.35 : e.w / 4 - 0.25, o = e.one ? 0 : e.w / 4; paint.teeth(q.x - tz * o, q.z + tx * o, tx, tz, h); }
function speedChange(S, A) { const [a, b] = A; if (a.e.speed === b.e.speed || Math.max(a.rank, b.rank) < 1) return; for (const [i, o] of [[a, b], [b, a]]) if (leaves(o) && o.rank >= 1 && o.e.speed) limit(S, o, i.e.speed); }
function limit(S, o, was) { const v = o.e.speed; if (!CELL['v' + v]) return; if (v === 30) put(S, o, 5, 1, [['square', 'zone', 0.78]], { leaving: true }); else if (was === 30 && o.rank <= 2) put(S, o, 5, 1, [['square', 'zoneEnd', 0.78]], { leaving: true }); else { put(S, o, 5, 1, [['disc', 'v' + v, 0.66]], { leaving: true }); } }
/** Speed signs where a slower street leaves a faster one. */
function zones(S, n, A, top) { let f = 0, slow = 99; for (const a of A) { if (a.rank === top) f = Math.max(f, a.e.speed); } for (const a of A) if (leaves(a) && a.rank >= 1 && !isRing(a.e) && a.e.speed && a.e.speed !== f) limit(S, { ...a }, f); void slow; }
/** Plates with the names of the streets on a corner. */
function names(S, n, A, top) {
  const L = [], seen = new Set(); for (const a of A) if (a.e.name && !seen.has(a.e.name) && !(a.e.flag & FLAG.LINK)) { seen.add(a.e.name); L.push(a); } if (L.length < 2 || top > 5) return; const a = L[L.length - 1], b = A.find((q) => q.e.name !== a.e.name && q.rank >= 0) || A[0]; let o = null; for (const sd of [1, -1]) { const v = verge(S, a.e, a.out ? Math.min(a.e.len / 2, b.e.w / 2 + 2.6) : a.e.len - Math.min(a.e.len / 2, b.e.w / 2 + 2.6), sd, { from: 0.55, r: 0.25 }); if (v && S.in(v.x, v.z)) { o = v; break; } } if (!o) return;
  const rot = Math.atan2(o.tx, o.tz); S.sign(o.x, o.z, rot, L.slice(0, 2).map((q) => ({ word: nameOf(q.e), h: 0.2, side: true, turn: Math.atan2(-q.tz, q.tx) - rot })), { h: 2.75 });
}
/** Yellow or blue signs before big junctions. */
function directions(S, n, A, top, ring) {
  const big = A.filter((a) => a.rank >= 3 && !isRing(a.e)); if (big.length < (ring ? 1 : 3) && !(ring && A.length >= 3)) return; for (const a of big) {
    if (!comes(a) || a.e.len < 55 || a.rank < 4) continue; const rows = []; for (const b of ring ? exits(n, a) : big) { if (b.e === a.e || !leaves(b)) continue; const g = leads(b); let name = g.name; const dx = g.x - n.x, dz = g.z - n.z, l = Math.hypot(dx, dz) || 1; const here = districtAt(n.x, n.z)?.n; if (b.rank >= 6) for (const [w, x, y] of AWAY) { const q = Math.hypot(x, y); if ((dx * x - dz * y) / l / q > 0.8) name = w; } if (!name || name === here || rows.some((r) => r.name === name)) continue; const cr = -a.tx * b.tz + a.tz * b.tx, dt = -(a.tx * b.tx + a.tz * b.tz); rows.push({ name, arrow: dt > 0.75 ? '^' : cr > 0 ? '>' : '<', o: dt > 0.75 ? 0 : cr > 0 ? 2 : 1 }); } if (!rows.length) continue; rows.sort((p, q) => p.o - q.o); rows.length = Math.min(rows.length, 3); const d = Math.min(a.e.len - 8, a.rank >= 6 ? 90 : 48), s = a.out ? d : a.e.len - d, v = verge(S, a.e, s, a.out ? -1 : 1, { from: 0.9, to: 5, r: 0.6 }); if (!v || !S.in(v.x, v.z)) continue; board(S, v.x, v.z, Math.atan2(v.tx * (a.out ? 1 : -1), v.tz * (a.out ? 1 : -1)), rows, a.rank >= 7);
  }
}
/** Ways out of the roundabout that node n is part of. */
function exits(n, from) { const out = [], seen = new Set([n.i]), todo = [n]; while (todo.length && seen.size < 14) { const m = todo.pop(); for (const a of arms(m)) { if (isRing(a.e)) { const o = a.e.a === m.i ? a.e.b : a.e.a; if (!seen.has(o)) { seen.add(o); todo.push(NODES[o]); } } else if (a.rank >= 3 && a.e !== from.e) out.push(a); } } return out; }
function board(S, x, z, rot, rows, blue) {
  const W = S.words, B = S.bag, h = 0.42, L = Math.max(...rows.map((r) => W.ratio(r.arrow + r.name) * h)) + 0.16, H = rows.length * (h + 0.05) + 0.14, y = S.y(x, z), y0 = 2.35, s = Math.sin(rot), c = Math.cos(rot), ox = c * (L / 2 + 0.1), oz = -s * (L / 2 + 0.1), X = x + ox, Z = z + oz, w = [B.put(blue ? 'sheetB' : 'sheetY', X, y + y0 + H / 2, Z, rot, { sx: L, sy: H })]; // the near post stands at x, z, the board reaches away from the road
  rows.forEach((r, i) => { const t = r.arrow + r.name, n = W.take(t, blue ? STYLE.blue : STYLE.yellow); if (n < 0) return; B.words.push(t); const len = W.ratio(t) * h; w.push(B.put('word', X + c * (len - L + 0.16) / 2, y + y0 + H - 0.07 - (i + 0.5) * (h + 0.05), Z - s * (len - L + 0.16) / 2, rot, { sx: len, sy: h, p: n })); }); for (const k of [-0.32, 0.32]) { const px = X + c * L * k, pz = Z - s * L * k, py = S.y(px, pz); B.put('post', px - s * 0.03, py - 0.2, pz - c * 0.03, rot, { sx: 1.5, sy: y + y0 + H - py + 0.2, w: k < 0 ? w : null }); S.take(px, pz, 0.3); }
}
function corner(S, n, A, what, d) { for (const a of A) for (const sd of [1, -1]) { const v = verge(S, a.e, a.out ? Math.min(d + 4, a.e.len / 2) : a.e.len - Math.min(d + 4, a.e.len / 2), sd, { from: (a.e.walk ? a.e.walkW : 0) + 0.8, to: 7, r: 0.7 }); if (!v || !S.in(v.x, v.z) || !S.soft(v.x, v.z)) continue; S.bag.put(what, v.x, S.y(v.x, v.z), v.z, Math.atan2(v.tz * sd, -v.tx * sd)); S.take(v.x, v.z, 0.7); return; } }

/** Poles, lamps for walkers, stop lines and arrows of a junction with signals. */
function junction(S, paint, J, data) {
  for (const a of J.arms) {
    const ap = J.approaches.find((q) => q.arm === a), num = a.group + 2 * Math.round(J.offset * 100), e = a.e; if (ap) {
      const q = along(e, ap.s, {}), k = ap.dir, tx = q.tx * k, tz = q.tz * k, lane = e.one ? e.w / 2 : e.w / 4, half = e.one ? e.w / 2 - 0.2 : e.w / 4 - 0.15; if (S.in(q.x, q.z)) { paint.bar(q.x - tz * (e.one ? 0 : lane), q.z + tx * (e.one ? 0 : lane), -tz, tx, half, 0.22); const left = J.arms.some((b) => leaves(b) && b.e !== e && tx * b.tz - tz * b.tx < -0.5), right = J.arms.some((b) => leaves(b) && b.e !== e && tx * b.tz - tz * b.tx > 0.5), on = J.arms.some((b) => leaves(b) && b.e !== e && tx * b.tx + tz * b.tz > 0.7); const p2 = along(e, ap.s - k * 9, {}); if (e.len > 26) { if (e.one && e.w > 6) { const m = e.w / 4; paint.arrow(p2.x + tz * m, p2.z - tx * m, tx, tz, left ? 'l' : 's'); paint.arrow(p2.x - tz * m, p2.z + tx * m, tx, tz, right ? on ? 'b' : 'r' : 's'); } else paint.arrow(p2.x - tz * (e.one ? 0 : lane), p2.z + tx * (e.one ? 0 : lane), tx, tz, on ? right ? 'b' : 's' : left ? 'l' : 'r'); } }
      const v = verge(S, e, ap.s - k * 0.2, k, { from: 0.4, to: 5, r: 0.2 }); if (v && S.in(v.x, v.z)) { const wide = e.w > 9 || e.one && e.w > 6.8; S.bag.put(wide ? 'signalArm' : 'signal', v.x, S.y(v.x, v.z), v.z, face(tx, tz), { p: num }).nosolid = false; S.take(v.x, v.z, 0.3); if (wide) void 0; }
    }
    // for people on foot: across this arm, they may go while the other road has green
    const d = Math.min(e.len * 0.5, sigLine(J, a) - 2.6), q = along(e, a.out ? d : e.len - d, {}), nx = -q.tz, nz = q.tx, wn = (1 - a.group) + 2 * Math.round(J.offset * 100); for (const sd of [1, -1]) { const v = verge(S, e, a.out ? d : e.len - d, sd, { from: 0.35, to: 5, r: 0.12 }); if (v && S.in(v.x, v.z) && S.cls(v.x, v.z) !== GC.REST) { S.bag.put('signalWalk', v.x, S.y(v.x, v.z), v.z, Math.atan2(-nx * sd, -nz * sd), { p: wn }); S.take(v.x, v.z, 0.2); } }
    if (S.in(q.x, q.z) && a.e.walk && !data.zebra(q.x, q.z)) stripes(paint, q.x, q.z, nx, nz, e.w);
  }
}
const sigLine = (J, a) => { let w = 4; for (const b of J.arms) { const k = Math.abs(a.tx * b.tz - a.tz * b.tx); if (k > 0.4) w = Math.max(w, (b.e.w / 2 + (b.e.walk ? b.e.walkW : 0)) / k); } return w + 5.2; };
/** Zebra: stripes of half a metre, 2.6 m long, across a road w wide. (nx, nz) is the way people walk. */
export function stripes(paint, x, z, nx, nz, w, L = 2.7) { const n = Math.max(3, Math.floor((w - 0.3) / 1)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 1; paint.bar(x + nx * o, z + nz * o, -nz, nx, L / 2, 0.25); } }

function edge(S, paint, e, data) {
  const r = rank(e), n = Math.floor(e.len / 1), big = r >= 3; if (e.len < 6) return;
  // district signs where the name changes along bigger roads
  if (big && r < 7 && e.len > 30) { let was = null; for (let s = 5; s < e.len; s += 30) { const q = along(e, s, {}), d = districtAt(q.x, q.z); if (was && d !== was.d && S.in(q.x, q.z)) { let a = was.s, b = s; for (let i = 0; i < 5; i++) { const m = (a + b) / 2, c = along(e, m, {}); if (districtAt(c.x, c.z) === was.d) a = m; else b = m; } for (const [dir, D] of [[1, d], [-1, was.d]]) { if (e.one && e.one !== dir) continue; const v = verge(S, e, b, dir, { from: 0.9, to: 4.5, r: 0.5 }); if (v && S.in(v.x, v.z)) town(S, v.x, v.z, face(v.tx * dir, v.tz * dir), D.n); } } was = { d, s }; } }
  // small iron things in the asphalt
  if (r >= 0 && r < 6 && !(e.flag & FLAG.MINOR) && e.len > 14) { const n0 = Math.floor(e.len / 34); for (let i = 0; i <= n0; i++) { const s = 5 + (i + hash2(e.i, i, 5)) * 34; if (s > e.len - 5) break; const q = along(e, s, {}); if (!S.in(q.x, q.z)) continue; const o = (hash2(e.i, i, 6) - 0.5) * e.w * 0.5, x = q.x - q.tz * o, z = q.z + q.tx * o; if (S.cls(x, z) === GC.ROAD) flat(S, 'manhole', x, z, hash2(e.i, i) * 6); if (e.walk) for (const sd of e.walk > 1 ? [1, -1] : [1]) { const u = e.w / 2 - 0.33, X = q.x - q.tz * sd * u, Z = q.z + q.tx * sd * u; if (S.cls(X, Z) === GC.ROAD && S.cls(X - q.tz * sd * 0.7, Z + q.tx * sd * 0.7) === GC.WALK) flat(S, 'drain', X, Z, Math.atan2(-q.tz, q.tx)); } } }
  // guard rails: fast roads, and wherever it goes down steeply beside the road
  if (r >= 3 && e.speed >= 50) for (const sd of [1, -1]) { if (e.one && r >= 6 && sd * e.one < 0 && e.w > 9) { /* the inner side of a divided road gets one too */ } let run = 0; for (let s = 2; s < e.len - 2; s += 4) { const q = along(e, s, {}), nx = -q.tz * sd, nz = q.tx * sd, o = e.w / 2 + (e.walk ? e.walkW : 0) + 0.75, x = q.x + nx * o, z = q.z + nz * o; if (!S.in(x, z)) { run = 0; continue; } const c = S.cls(x, z), y = S.w.baseAt(x, z), fall = y - S.w.baseAt(x + nx * 4, z + nz * 4); if (c !== GC.REST && c !== GC.GRASS || S.built(x, z) >= 0 || S.cls(x + nx * 1.2, z + nz * 1.2) === GC.ROAD || !(e.speed >= 80 && r >= 5 || fall > (e.speed >= 70 ? 1.3 : 2.2))) { run = 0; continue; } const ya = S.w.baseAt(x - q.tx * 2, z - q.tz * 2), yb = S.w.baseAt(x + q.tx * 2, z + q.tz * 2), yaw = Math.atan2(-nx, -nz), dir = Math.cos(yaw) * q.tx - Math.sin(yaw) * q.tz; if (!S.free(x, z, 1)) continue; S.bag.put('guard', x, (ya + yb) / 2, z, yaw, { sx: 2.01, sl: (yb - ya) / 4 * Math.sign(dir) }); run++; } }
  void n; void data; void KERB_H; void COVER; void CYCLE;
}
function flat(S, what, x, z, yaw) { const y = S.w.baseAt(x, z), g = S.w.normalAt(x, z, {}, 1); if (g.ny > 0.995) S.bag.put(what, x, y + 0.004, z, yaw); }
/** Name of a part of town on two posts. */
function town(S, x, z, rot, name) { const W = S.words, n = W.take(name, STYLE.white); if (n < 0) return; S.bag.words.push(name); const h = 0.36, L = W.ratio(name) * h, c = Math.cos(rot), s = Math.sin(rot), X = x + c * (L / 2 + 0.1), Z = z - s * (L / 2 + 0.1), y = S.y(x, z), w = [S.bag.put('back', X, y + 1.75, Z, rot, { sx: L + 0.05, sy: h + 0.05 }), S.bag.put('word', X, y + 1.75, Z, rot, { sx: L, sy: h, p: n })]; for (const k of [-0.35, 0.35]) S.bag.put('post', X + c * L * k - s * 0.03, S.y(X + c * L * k, Z - s * L * k) - 0.1, Z - s * L * k - c * 0.03, rot, { sy: 2.1, w: k < 0 ? w : null }); S.take(X, Z, 0.6); }
