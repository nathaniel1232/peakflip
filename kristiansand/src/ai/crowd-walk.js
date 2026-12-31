// How people get about on foot. The street graph of roads.js read as pavements: footpaths have one lane with room to wander, streets with a
// pavement have one on each side that the map really paints, quiet streets are walked along the edge, big roads without a pavement not at all.
// Lanes are worked out when somebody first gets there, so nothing is prepared and nothing has to be thrown away.
//   lanes(e) → { o: [offsets from the middle], free: room to the side, q: 0..1 how nice it is }     point(e, s, o, out)
//   WALK: jobs 'walk' (towards a goal, waits at the kerb) and 'beside' (the other half of a couple)
import { G } from '../core/G.js';
import { NODES, FLAG, along, edgesNear } from '../world/roads.js';
import { GC } from '../world/data.js';
import { clamp, wrapAngle } from '../core/math.js';

const R = Math.random, hyp = Math.hypot, FREE = { pedestrian: 1, footway: 1, steps: 0.7, path: 0.8, cycleway: 0.7, track: 0.65 }, QUIET = new Set(['residential', 'living_street', 'service', 'unclassified']), NONE = { o: [], free: 0, q: 0 }, Q = {};
export function point(e, s, o, out) { along(e, s, out); out.x -= out.tz * o; out.z += out.tx * o; return out; }
export function lanes(e) {
  if (e._ln) return e._ln; const k = FREE[e.cls], L = { o: [], free: 0, q: 0 }, W = G.world;
  if (e.foot) { if (!k) return e._ln = NONE; L.o.push(0); L.free = clamp(e.w / 2 - 0.6, 0, 3); L.q = k; }
  else if (e.walk) { // the map says how many sides, the paint says which
    const o = e.w / 2 + e.walkW / 2; let seen = 0; for (const sd of [1, -1]) { let n = 0; for (const t of [0.3, 0.5, 0.7]) { point(e, e.len * t, sd * o, Q); if (!W?.packAt?.(Q.x, Q.z)) continue; seen++; const c = W.classAt(Q.x, Q.z); if (c === GC.WALK || c === GC.KERB || c === GC.PAVE) n++; } if (n > 1) L.o.push(sd * o); } if (!seen) return NONE; L.free = Math.max(0, e.walkW / 2 - 0.55); L.q = 0.95; }
  else if (QUIET.has(e.cls) && (e.speed || 30) <= 40 && !(e.flag & FLAG.TUNNEL)) { const o = Math.max(0.4, e.w / 2 - 0.45); L.o.push(o, -o); L.free = 0.2; L.q = e.cls === 'service' ? 0.3 : 0.45; }
  return e._ln = L;
}
/** How far from a crossing of streets the pavements end. */
function pad(n) { const N = NODES[n]; if (N._pad !== undefined) return N._pad; let p = 0.3; for (const e of N.e) if (e.car && e.cls !== 'service') p = Math.max(p, e.w / 2 + (e.walk ? e.walkW / 2 : 0) + 0.6); return N._pad = p; }
/** Is anybody about to drive over this spot? */
export function clear(x, z) { const L = G.vehicles?.list; if (!L) return true; for (const v of L) { const s = Math.abs(v.speed || 0); if (s < 1.5) continue; const dx = x - v.x, dz = z - v.z, d = hyp(dx, dz); if (d > 34 || d > s * 3.4 + 4) continue; const k = (dx * (v.vx ?? Math.sin(v.yaw) * v.speed) + dz * (v.vz ?? Math.cos(v.yaw) * v.speed)) / (d * s || 1); if (k > 0.8) return false; } return true; }

const A = {}, B = {}, dirAt = (e, n) => { const d = e.a === n ? 1 : -1; along(e, d > 0 ? Math.min(4, e.len) : Math.max(0, e.len - 4), A); return Math.atan2(A.tx * d, A.tz * d); };
/** The street that has to be crossed between two spots at a node, or null. */
function crossing(n, x0, z0, x1, z1) { const N = NODES[n]; for (const e of N.e) { if (!e.car || e.cls === 'service' || (e.speed || 30) < 30) continue; const a = dirAt(e, n), sx = Math.sin(a), sz = Math.cos(a), f = (x, z) => (x - N.x) * sz - (z - N.z) * sx, p = f(x0, z0), q = f(x1, z1); if (p * q >= 0) continue; const t = p / (p - q), al = (x0 + (x1 - x0) * t - N.x) * sx + (z0 + (z1 - z0) * t - N.z) * sz; if (al > 0.5) return e; } return null; }

/** Next street at node n: roughly towards the goal, not back, preferably without running about. Fills j.to and j.nx. */
function choose(j, n, p) {
  const N = NODES[n], was = j.e, ga = Math.atan2(j.gx - N.x, j.gz - N.z), ia = was ? dirAt(was, n) + Math.PI : ga; let best = null, bs = -1e9;
  for (const e of N.e) { if (e === was && e.a !== e.b && N.e.length > 1) continue; const L = lanes(e); if (!L.o.length) continue; const d = e.a === n && !(e === was && was.a === was.b) ? 1 : -1, a = dirAt(e, n), s = Math.min(pad(n), e.len * 0.5), sc = Math.cos(wrapAngle(a - ga)) * 1.3 + Math.cos(wrapAngle(a - ia)) * 0.45 + L.q * 0.9 + (e.cls === 'pedestrian' ? 0.45 : 0) + R() * 0.5 - (j.past.includes(e.i) ? 1.4 : 0) - (N.e.length > 2 && NODES[d > 0 ? e.b : e.a].e.length < 2 ? 1.2 : 0); for (const o of L.o) { point(e, d > 0 ? s : e.len - s, o, B); const v = sc - hyp(B.x - p.x, B.z - p.z) * 0.07; if (v > bs) { bs = v; best = { e, d, o, s: d > 0 ? s : e.len - s, x: B.x, z: B.z }; } } }
  if (!best) return false; j.past.push(best.e.i); if (j.past.length > 6) j.past.shift(); j.nx = best; j.tt = 0; const f = lanes(best.e).free, c = crossing(n, p.x, p.z, best.x, best.z); j.wob = f ? (R() - 0.5) * 2 * f : 0; j.hold = c || (best.e.flag & FLAG.CROSS && (best.e.a === n || best.e.b === n) && !(was?.flag & FLAG.CROSS)) ? { e: c, n, t: 0, ck: 0, x: N.x, z: N.z } : null; return true;
}
/** A new place to go: far enough to look like a plan. */
export function aim(j, x, z) { const P = G.ai?.crowd?.goals?.(x, z), q = P?.length && R() < 0.75 ? P[Math.floor(R() * P.length)] : null; if (q) { j.gx = q.x; j.gz = q.z; } else { const a = R() * 6.283, d = 150 + R() * 250; j.gx = x + Math.sin(a) * d; j.gz = z + Math.cos(a) * d; } }
export function onEdge(e, s, dir, o, x, z) { const j = { k: 'walk', t: 0, e, s, dir, o, wob: 0, past: [e.i], run: 0, stuck: 0, nx: null, hold: null }; aim(j, x, z); return j; }
/** The nearest lane, for people who stood somewhere or got lost. */
export function join(x, z, r = 45) { let b = null, bd = r; edgesNear(x, z, r, (e) => { const L = lanes(e); if (!L.o.length) return; for (let s = 1; s < e.len; s += 4) for (const o of L.o) { point(e, s, o, B); const d = hyp(B.x - x, B.z - z) + (1 - L.q) * 6; if (d < bd) { bd = d; b = { e, s, o }; } } }); return b && onEdge(b.e, b.s, R() < 0.5 ? 1 : -1, b.o, x, z); }

const P = {}, STOP = ['idle_look', 'idle_warm', 'check_watch', 'shade_eyes', 'point'];
export const WALK = {
  walk(n, j, dt) {
    const f = n.foot.in; if (!j.e) { const q = join(n.x, n.z); if (!q) return true; Object.assign(j, q, { t: j.t, run: j.run || 0 }); j.nx = { e: q.e, d: q.dir, o: q.o, s: q.s, x: point(q.e, q.s, q.o, P).x, z: P.z }; j.tt = 0; }
    if (j.pause > 0) { j.pause -= dt; if (j.face !== undefined) f.face = j.face; if (n.char && !n.char.clip && !(n._fid > G.time)) { n._fid = G.time + 3 + R() * 4; n.char.play(STOP[Math.floor(R() * STOP.length)], { fade: 0.35 }); } return false; }
    if (n.speed < 0.18 && !j.hold) { j.stuck += dt; if (j.stuck > 2.2) { j.stuck = 0; j.bad = (j.bad || 0) + 1; if (j.bad > 5) { n.leaving = true; j.bad = 0; } if (j.nx) { if (j.bad % 2) j.nx = null; else choose(j, j.at, n); } else if (j.bad % 2) j.wob = (R() - 0.5) * 2 * (lanes(j.e).free + 0.4); else j.dir = -j.dir; } } else j.stuck = Math.max(0, j.stuck - dt * 0.5);
    if (j.nx) { const q = j.nx, h = j.hold; if (h) { h.t += dt; f.face = Math.atan2(q.x - n.x, q.z - n.z); if ((h.ck -= dt) < 0) { h.ck = 0.3; const g = h.e && G.street?.signalFor?.(h.e, h.e.a === h.n ? -1 : 1), go = g ? g.state === 'red' : clear(h.x, h.z); if (go || h.t > (g ? 25 : 12)) j.hold = null; else if (h.t > 5 && !h.said && !g && R() < 0.03 && n.lod < 2) { h.said = 1; n.bark('waiting'); } } return false; }
      j.tt += dt; if (n.step(q.x, q.z, j.run, dt) < 0.8 || j.tt > 30) { j.e = q.e; j.dir = q.d; j.o = q.o; j.s = q.s; j.nx = null; } return false; }
    const e = j.e; along(e, j.s, P); j.s = clamp(j.s + (n.x - P.x) * P.tx + (n.z - P.z) * P.tz, 0, e.len); const end = j.dir > 0 ? e.b : e.a, left = j.dir > 0 ? e.len - j.s : j.s, m = Math.min(pad(end), e.len * 0.5);
    if (left <= m + 0.25) { if (hyp(j.gx - n.x, j.gz - n.z) < 45) aim(j, n.x, n.z); j.at = end; if (!choose(j, end, n)) j.dir = -j.dir; return false; }
    point(e, j.s + j.dir * Math.min(2.6, Math.max(0.6, left - m + 0.3)), j.o + (j.wob || 0), P); n.step(P.x, P.z, j.run, dt); if (e.cls === 'pedestrian' && !j.run && !n.keep && n.lod < 3 && R() < dt * 0.018) { j.pause = 3 + R() * 7; j.face = Math.atan2(-P.tz, P.tx) + (R() < 0.5 ? 0 : Math.PI); } return false;
  },
  /** Next to somebody else, at their pace, turned to them when they stop. */
  beside(n, j, dt) {
    const L = j.lead, f = n.foot.in; if (!L || L.removed || L.ko || L.dead || L.job?.k !== 'walk' && !L.act) { n.job = null; const q = join(n.x, n.z); if (q) { q.done = null; n.job = q; } return false; } const s = Math.sin(L.yaw), c = Math.cos(L.yaw), sd = j.side, tx = L.x + c * sd * 0.74 + s * 0.12, tz = L.z - s * sd * 0.74 + c * 0.12, ex = tx - n.x, ez = tz - n.z, d = hyp(ex, ez); if (d > 5) { n.step(L.x, L.z, 1, dt); return false; }
    const vx = L.vx + ex * 1.3, vz = L.vz + ez * 1.3, v = hyp(vx, vz); if (L.speed < 0.2 && d < 0.8 || v < 0.15) { f.face = Math.atan2(L.x - n.x, L.z - n.z); if (n.char && !n.char.clip && !(n._fid > G.time)) { n._fid = G.time + 4 + R() * 6; n.char.play(R() < 0.5 ? 'idle_look' : 'talk_a', { fade: 0.35, loop: false }); } } else { const k = v / 1.55; f.x = vx / v * Math.min(1, k); f.z = vz / v * Math.min(1, k); f.run = L.job?.run ? Math.max(1, L.job.run) : clamp((k - 1) * 0.66, 0, 1); if (d < 0.8 && L.speed > 0.4) f.face = L.yaw; } if (j.c) j.c.tick?.(n, dt); return false;
  },
};
