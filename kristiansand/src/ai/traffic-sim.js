// The rules of the road as arithmetic: everybody who drives on a lane, how fast, who waits, who goes. No engine in here: tools and tests run it in node.
// A mover sits on the lane of arcs[0], or on the curve from arcs[0] into arcs[1]. t is its front axle, in metres along that piece.
import { arc, lane, curve, at, junction, lamp, light, plan, somewhere, busy, away, LOAD, NODES } from './traffic-net.js';
import { clamp, wrapAngle } from '../core/math.js';

const abs = Math.abs, sqrt = Math.sqrt, min = Math.min, max = Math.max;
/** Sizes and tempers. front: axle to bumper, back: axle to tail. */
export const TYPE = {
  car: { front: 0.95, back: 3.6, W: 1.85, A: 1.7, B: 2.2, T: 1.25, lat: 2.6, eager: 1 }, van: { front: 1, back: 4.6, W: 2.05, A: 1.4, B: 2, T: 1.4, lat: 2.2, eager: 0.96 }, bus: { front: 2.6, back: 9.4, W: 2.55, A: 1.05, B: 1.6, T: 1.6, lat: 1.5, eager: 0.92 },
  truck: { front: 1.4, back: 6.8, W: 2.5, A: 0.9, B: 1.6, T: 1.8, lat: 1.5, eager: 0.9 }, bike: { front: 0.35, back: 1.45, W: 0.6, A: 0.9, B: 2, T: 0.9, lat: 2, eager: 1, top: 5.8, edge: true }, moped: { front: 0.35, back: 1.6, W: 0.7, A: 1.4, B: 2.4, T: 1, lat: 2.4, eager: 1, top: 12.5, edge: true },
};
let ids = 1;
export class Mover {
  constructor(type, a, k, t, v = 0) { const T = TYPE[type] || TYPE.car; this.id = ids++; this.type = type; this.T = T; this.front = T.front; this.back = T.back; this.W = T.W; this.arcs = [a]; this.ks = [min(k, a.n - 1)]; this.on = 0; this.t = t; this.v = v; this.acc = 0; this.pass = 0; this.wait = 0; this.stuck = 0; this.past = []; this.route = []; this.goal = null; this.wander = 0; this.lat = 0; this.goalLat = 0; this.over = null; this.eager = T.eager * (0.93 + Math.random() * 0.14); this.halt = null; this.dwell = 0; this.blink = 0; this.why = ''; this.overThing = false; this.overEnd = 0; this.dodge = 0; this.dodgeLat = 0; this.block = 0; this.km = 0; this.gone = false; this.hold = 0; this.seenAhead = 1e9; this.look = 0; this.cap = 99; }
  get seg() { return this.on ? curve(this.arcs[0], this.ks[0], this.arcs[1], this.ks[1]) : lane(this.arcs[0], this.ks[0]); }
  _seg(i, on) { return on ? curve(this.arcs[i], this.ks[i], this.arcs[i + 1], this.ks[i + 1]) : lane(this.arcs[i], this.ks[i]); }
  /** Metres left on this piece. */
  get left() { return this.seg.L - this.t; }
}
/** One way through a junction that somebody is on or will take soon. */
class Way { constructor() { this.m = null; this.a = null; this.b = null; this.ka = 0; this.kb = 0; this.d = 0; this.res = false; this.i = 0; } }

export class Sim {
  constructor() { this.movers = []; this.time = 0; this.clock = null; this.live = []; this.pool = []; this.used = 0; this.touched = []; this.arcsUsed = []; this.forced = 0; this.things = null; this.zebra = null; this.pickGoal = null; this.rand = Math.random; this.passes = 0; this.plans = 2; }
  add(m) { this.extend(m); this.movers.push(m); return m; }
  remove(m) { m.gone = true; const i = this.movers.indexOf(m); if (i >= 0) this.movers.splice(i, 1); }
  /** Is there room for somebody of this size on the lane? */
  free(a, k, t, len = 12) { for (const o of this.movers) { const d = o.arcs[0] === a ? (o.on ? 0 : abs(o.t - t)) : 99; if (d < len && (a.n < 2 || o.ks[0] === k)) return false; } return true; }

  // ---- where to ----------------------------------------------------------------------------------------------------------------------------------------
  /** Straight on, mostly along the bigger street, never back and rarely into a dead end. */
  flow(m, a) {
    const N = NODES[a.to], h = away(a.e, a.dir > 0 ? 1 : 0), ok = m.T.edge ? soft : busy; let sum = 0, pick = null, rest = null; for (const e of N.e) { if (e === a.e || !e.car) continue; const c = arc(e, e.a === N.i ? 1 : -1); if (c.bad) continue; if (!rest || c.rank > rest.rank) rest = c; if (!ok(e)) continue; const r = abs(wrapAngle(away(e, c.dir > 0 ? 0 : 1) - h - Math.PI)); let w = (LOAD[e.cls] || 0.1) * (r > 2.5 ? 0.05 : r > 0.7 ? 0.45 : 1.5); if (NODES[c.to].e.filter((q) => q.car && ok(q)).length < 2) w *= 0.02; sum += w; if (this.rand() * sum < w) pick = c; }
    return pick || (a.e.one || (rest && busy(rest.e)) ? rest : a.back);
  }
  /** Keeps enough of the way ahead known. */
  extend(m) {
    let L = -m.t, n = m.arcs.length; for (let i = 0; i < n; i++) L += m.arcs[i].len; const want = max(90, m.v * 9); let guard = 0; while ((L < want || m.arcs.length < 4) && guard++ < 24) {
      const last = m.arcs[m.arcs.length - 1]; let b = m.route.shift(); if (!b) { if (m.goal && last.e === m.goal.e) { m.reached = m.goal; m.goal = null; } if (m.goal) { if (this.plans > 0) { this.plans--; m.route = plan(last, m.goal, { ok: m.ok || (m.T.edge ? soft : busy), max: m.goal.max || 700, greed: m.goal.max ? 14 : 8 }) || []; if (!m.route.length) { m.goal = null; m.wander = 3; m.lost?.(m); } } } else if (m.wander <= 0) { const g = m.next ? m.next(m, last) : (this.pickGoal || defaultGoal)(m, last, this.rand); if (g) m.goal = g; else m.wander = 4; } else m.wander--; b = m.route.shift() || this.flow(m, last); } if (!b) break; m.arcs.push(b); m.ks.push(0); L += b.len; }
    this.lanes(m, 1);
  }
  /** Which lane to take on every piece from index s on: left for turning left, otherwise stay, otherwise right. */
  lanes(m, s) { for (let i = max(1, s); i < m.arcs.length; i++) { const a = m.arcs[i]; if (a.n < 2) { m.ks[i] = 0; continue; } let want = -1, d = 0; for (let j = i; j < m.arcs.length - 1 && d < 160; j++) { d += m.arcs[j].len; const J = junction(m.arcs[j].to); if (J.n < 3) continue; const q = J.side(m.arcs[j], m.arcs[j + 1]); if (abs(q) > 0.5) { want = q > 0 ? 1 : 0; break; } } if (m.T.edge) want = 0; m.ks[i] = want >= 0 && (d < 90 || m.arcs[i - 1].n < 2) ? want : m.arcs[i - 1].n === 2 ? m.ks[i - 1] : 0; } }

  // ---- one step ----------------------------------------------------------------------------------------------------------------------------------------
  step(dt) {
    this.time += dt; const T = this.clock ?? this.time; for (const j of this.touched) j.list.length = 0; this.touched.length = 0; this.plans = 1; for (const a of this.arcsUsed) { a.q[0].length = a.q[1].length = a.cq.length = 0; } this.arcsUsed.length = 0; this.used = 0; for (const m of this.movers) this.enlist(m); for (let i = 0; i < this.movers.length; i++) this.think(this.movers[i], dt, T); for (let i = this.movers.length - 1; i >= 0; i--) this.move(this.movers[i], dt);
  }
  way(J, m, i, a, ka, b, kb, d, res) { const w = this.pool[this.used] || (this.pool[this.used] = new Way()); this.used++; w.m = m; w.i = i; w.a = a; w.ka = ka; w.b = b; w.kb = kb; w.d = d; w.res = res; if (!J.list.length) this.touched.push(J); J.list.push(w); }
  /** Writes itself into the lists of the lane and of the junctions it is on or will reach soon. */
  enlist(m) {
    const a = m.arcs[0]; if (!a.q[0].length && !a.q[1].length && !a.cq.length) this.arcsUsed.push(a); (m.on ? a.cq : a.q[m.ks[0]]).push(m); for (const p of m.past) this.way(junction(p.a.to), m, -1, p.a, p.ka, p.b, p.kb, p.d, true);
    let d = m.on ? -1 : m.left; const far = max(30, m.v * 6.5); for (let i = 0; i < m.arcs.length - 1 && d < far; i++) { const J = junction(m.arcs[i].to); if (J.n > 2 || m.arcs[i].n > 1) this.way(J, m, i, m.arcs[i], m.ks[i], m.arcs[i + 1], m.ks[i + 1], d, i < m.pass || (i === 0 && !!m.on)); d = max(d, 0) + m.arcs[i + 1].len + 3; if (i === 0 && m.on) d = m.left + m.arcs[1].len; }
  }
  /** Who drives in front of me? Returns the distance between front axles, sets this.ld. */
  leader(m, far) {
    this.ld = null; let D = 0, best = 1e9; if (!m.on) { for (const o of m.arcs[0].q[m.ks[0]]) if (o !== m && (o.t > m.t || (o.t === m.t && o.id < m.id)) && o.t - m.t < best && (beside(m, o) || (!m.over && m.left < 12))) { best = o.t - m.t; this.ld = o; } if (this.ld) return best; D = m.left; }
    for (let i = 0; i < m.arcs.length - 1 && D < far; i++) { const a = m.arcs[i], b = m.arcs[i + 1]; for (const o of a.cq) { if (o === m || o.ks[0] !== m.ks[i]) continue; const d = i === 0 && m.on ? o.t - m.t : D + o.t; if (d <= 0 && !(d === 0 && o.id < m.id)) continue; if (o.arcs[1] !== b && o.t > o.back + 2) continue; if (d < best) { best = d; this.ld = o; } } if (this.ld) return best; const cl = i === 0 && m.on ? m.left : curve(a, m.ks[i], b, m.ks[i + 1]).L; for (const w of junction(a.to).list) if (w.i < 0 && w.a === a && w.b !== b && w.ka === m.ks[i] && w.m !== m && D + cl + w.d < best && !w.m.T.edge) { best = D + cl + w.d; this.ld = w.m; } if (this.ld) return best; const c = i === 0 && m.on ? m.left : curve(a, m.ks[i], b, m.ks[i + 1]).L; D = i === 0 && m.on ? c : D + c; for (const o of b.q[m.ks[i + 1]]) if (o !== m && D + o.t < best && beside(m, o)) { best = D + o.t; this.ld = o; } if (this.ld) return best; D += lane(b, m.ks[i + 1]).L; }
    return 1e9;
  }
  /** May I go through the junctions ahead, up to the next place where I can stand without being in the way? Sets m.pass when yes. */
  ask(m, d0, T) {
    let d = d0, i = 0, hard = 0; const L = m.front + m.back, w = m.wait, need = L + 1.6; for (; i < m.arcs.length - 1 && i < 9; i++) {
      const a = m.arcs[i], ka = m.ks[i], b = m.arcs[i + 1], kb = m.ks[i + 1], J = junction(a.to), crv = curve(a, ka, b, kb).L; if (J.n > 2 || J.sig) {
        hard++; const l = lamp(a); if (l) { const s = light(l, T); if (s !== 'green' && !(s === 'amber' && d0 < m.v * m.v / 6.5)) { m.why = 'light'; return false; } }
      } if (J.n > 2 || a.n > 1) for (const o of J.list) {
        if (o.m === m) continue; if (o.a === a) { if (o.ka === ka) continue; if ((o.b === b && o.kb === kb) || (o.b !== b && (o.ka > ka) !== (J.side(a, o.b) > J.side(a, b)))) { if (o.res || (o.d < d - 1 && o.d < 14)) { m.why = 'lane'; return false; } } continue; }
        if (!J.cross(a, b, o.a, o.b)) continue; if (o.b === b && o.kb !== kb && o.a.n > 1 && !(abs(J.side(a, b)) > 1.2 && abs(J.side(o.a, b)) > 1.2)) continue; if (o.res) { if (w > (o.i < 0 ? 30 : 50) && o.m.v < 0.2) { this.forced++; continue; } m.why = 'taken'; m.who = o.m.id; return false; }
        if (!J.yields(a, b, o.a, o.b)) continue; const ol = lamp(o.a); if (ol) { const s = light(ol, T); if (s === 'red' || s === 'ready') continue; } const eta = o.d / max(o.m.v, 1.5); if (w > 18 && eta > 1.6) continue; if (o.m.v < 0.6 && w > 2.4 && (w > o.m.wait || (w === o.m.wait && m.id < o.m.id) || o.m.wait > 5)) continue; const mine = m.v > 4 ? (d + crv + L) / m.v : sqrt(2 * (max(d, 0) + crv + L) / m.T.A) - m.v * 0.3; if (eta < mine * 0.9 + max(0.2, 1.6 - w * 0.09)) { m.why = 'yield'; m.who = o.m.id; return false; }
      }
      // room behind this junction
      d += crv; let room = 0, j = i + 1, full = false; if (hard) { for (; ; j++) { const c = m.arcs[j]; if (!c) { room = 99; break; } let q = 1e9, who = null; for (const o of c.q[m.ks[j]]) if (o !== m && o.t < q) { q = o.t; who = o; } if (who) { room += q - who.back; if (who.v > 2.5) room += who.v * 1.5; full = room < need; break; } room += lane(c, m.ks[j]).L; if (room > need) break; const K = junction(c.to); if (K.n > 2 || !m.arcs[j + 1]) break; const cr = curve(c, m.ks[j], m.arcs[j + 1], m.ks[j + 1]); if (c.cq.some((o) => o !== m && o.v < 2)) { full = true; break; } room += cr.L; } if (full) { if (w > 40) { this.forced++; } else { m.why = 'full'; return false; } } }
      if (!hard || room >= need || full || i >= 7) { if (!hard && i < 4 && i < m.arcs.length - 2 && (b.nose || lane(b, kb).L < m.v * m.v / 5 + 3)) { d += lane(b, kb).L; continue; } m.pass = i + 1; if (hard) for (let q = 0; q <= i; q++) { const J2 = junction(m.arcs[q].to); if (J2.n > 2 || m.arcs[q].n > 1) this.way(J2, m, q, m.arcs[q], m.ks[q], m.arcs[q + 1], m.ks[q + 1], 0, true); } this.passes++; m.why = ''; return true; } d += lane(b, kb).L;
    }
    m.pass = i; return true;
  }
  think(m, dt, T) {
    const K = m.T, v = m.v, a0 = m.arcs[0]; let v0 = min((m.on ? m.seg.v : a0.v) * m.eager, K.top ?? 99, m.cap), acc = 9; const far = 14 + v * 5 + v * v / 5; m.blinkGoal = 0;
    // speed for what comes: bends, curves, slower streets
    const B = K.B * 0.85, tight = min(1, sqrt(K.lat / 2.6)); { let D = -m.t; const n = m.arcs.length; for (let i = 0; i < n && D < far; i++) { const onC = i === 0 && m.on; if (!onC) { const s = lane(m.arcs[i], m.ks[i]); for (const q of s.slow) { const d = D + q[0]; if (d < -3) continue; v0 = min(v0, sqrt((q[1] * tight) ** 2 + 2 * B * max(0, d - 2))); } if (i > 0) v0 = min(v0, sqrt((m.arcs[i].v * m.eager) ** 2 + 2 * B * max(0, D))); D += s.L; } if (i < n - 1) { const c = curve(m.arcs[i], m.ks[i], m.arcs[i + 1], m.ks[i + 1]); v0 = min(v0, sqrt((c.v * tight) ** 2 + 2 * B * max(0, D))); if (!m.blinkGoal && D < 32 + v && abs(c.turn) > 0.5 && junction(m.arcs[i].to).n > 2 && !m.arcs[i].ring) m.blinkGoal = c.turn > 0 ? 1 : -1; if (!m.blinkGoal && m.arcs[i].ring && !m.arcs[i + 1].ring && D < 16) m.blinkGoal = -1; D += c.L; } } }
    if (m.passing || abs(m.goalLat - m.lat) > 0.4) v0 = min(v0, max(6, v0 * 0.8));
    // the one in front
    const gapD = this.leader(m, far), ld = this.ld; m.lead = ld; m.gap = 1e9; if (ld) { const s = max(0.05, gapD - ld.back - m.front); m.gap = s; acc = min(acc, follow(m, v0, s, v - ld.v)); this.overtake(m, ld, s, v0, dt); } 
    if (m.overThing && m.km > m.overEnd) { m.over = null; m.overThing = false; } if (m.over && !m.overThing) { const o = m.over; if (o.gone || (o.arcs[0] === a0 && !m.on && m.t > o.t + o.front + m.back + 1) || (m.on && o.arcs[0] !== a0)) m.over = null; }
    // stop line
    const d = m.on ? 1e9 : m.left; if (!m.on && m.pass < 1 && m.arcs.length > 1) { const stop = v * v / (2 * K.B) + v * 0.9 + 5; if (d < stop) { const first = !ld || ld.arcs[0] !== a0 || ld.on || gapD > d; if (first && (m.hold -= dt) <= 0) { if (!this.ask(m, d, T)) m.hold = 0; } if (m.pass < 1) { const J = junction(a0.to), l = lamp(a0), g = l?.line ? min(m.left, max(0.7, l.line - a0.t1 + 0.5)) : J.n > 2 || J.sig ? 0.7 : 0.2; const q = d - g - m.front; acc = min(acc, stopAt(m, v0, q < -0.5 && m.why !== 'light' ? d - 0.7 - m.front : q)); if (v < 0.5 && d < 9) m.wait += dt; } } } else if (!m.on && m.pass > 0 && v < 0.25 && d > 0.1 && m.stuck > 3 && m.seg.L > m.front + m.back + 2) { m.pass = 0; m.wait = max(m.wait, 1); }
    // a stop of its own: bus stop, kerb, the end of the trip
    if (m.halt) { const h = this.toHalt(m); if (h < far) { acc = min(acc, stopAt(m, v0, h)); if (h < 26) m.blinkGoal = -1; if (h < 1.6 && v < 0.35) { m.dwell += dt; acc = min(acc, -3); if (m.dwell > (m.halt.time ?? 8)) { const f = m.halt.done; m.halt = null; m.dwell = 0; f?.(m); } } } else if (h === 1e10) m.halt = null; }
    // people, players, wrecks, zebra crossings
    if (this.zebra && !m.T.blind) { const z = this.zebraAhead(m, far); if (z < 1e8 && (z > v * v / 9 - 0.5)) acc = min(acc, stopAt(m, v0, z - m.front - 1.2)); }
    m.seenAhead = 1e9; if (this.things) { const q = this.things(m, far, dt); if (q) { m.seenAhead = q.gap; acc = min(acc, follow(m, v0, max(0.05, q.gap), v - q.v)); if (v < 0.4 && q.gap < 9) m.block += dt; } else if (v > 1) m.block = 0; }
    if (acc > 8) acc = K.A * (1 - (v / max(v0, 0.1)) ** 4); m.acc = clamp(acc, -7.5, K.A); if (v < 0.25) m.stuck += dt; else if (v > 1.5) { m.stuck = 0; m.wait = 0; }
    // place across the lane
    let g = m.halt && this.toHalt(m) < 22 ? m.halt.lat ?? 0 : 0; if (K.edge) g = max(0, a0.e.w / 2 - 0.7 - a0.off(m.ks[0])); else if (m.over) g = m.overLat; else if (a0.park || a0.back.park) g = this.squeeze(m, a0); m.goalLat = g; if (m.dodge > 0) { m.dodge -= dt; m.goalLat = g = m.dodgeLat; } const s = clamp(v * 0.22, 0, m.dodge > 0 ? 3 : 1.3) * dt; m.lat += clamp(g - m.lat, -s, s); if (m.on && !K.edge && !m.over) m.lat += clamp(-m.lat, -s, s);
    if (m.shift) { const q = clamp(v * 0.2, 0, 1.3) * dt; m.shift = abs(m.shift) < q ? 0 : m.shift - Math.sign(m.shift) * q; if (!m.blinkGoal) m.blinkGoal = m.shift > 0 ? 1 : -1; } if (m.over && !m.blinkGoal && abs(m.lat - m.goalLat) > 0.2) m.blinkGoal = 1; m.blink = m.blinkGoal;
  }
  /** Parked cars on my side: more to the middle. On the other side: a little more to the edge. */
  squeeze(m, a) { const hit = (P, t) => { for (const p of P) if (t > p[0] - 9 && t < p[1] + 5) return true; return false; }; if (a.park && hit(a.park, m.t)) return -max(0, a.off(m.ks[0]) - (a.e.w / 2 - 1.95 - m.W / 2)); if (a.back.park && hit(a.back.park, a.len - a.t0 - a.t1 - m.t)) return 0.3; return 0; }
  /** Pull out for a bicycle or a standing bus when nobody comes; change lanes for a slow car where there are two. */
  overtake(m, o, s, v0, dt) {
    if (m.on || o.on || o.arcs[0] !== m.arcs[0] || m.T.edge) return; const a = m.arcs[0], room = m.left; if (s > 26 || (o.v > v0 * 0.78 && !o.dwell)) return; const dv = max(1.5, min(v0, a.v) - o.v), D = (s + o.front + o.back + m.front + m.back + 4) / dv * max(m.v, 4) * 1.15; if (a.n === 2) { if (m.shift || room < D * 0.7 + 14 || (m.look -= dt) > 0) return; m.look = 0.6; const k = 1 - m.ks[0]; for (const q of a.q[k]) if (q.t - q.back < m.t + m.front + max(6, (m.v - q.v) * 3) + 3 && q.t + q.front > m.t - m.back - max(5, (q.v - m.v) * 4) - 3) return; const J = junction(a.to); if (J.n > 2 && room < 70) return; m.shift = (a.off(m.ks[0]) - a.off(k)) * -1; m.ks[0] = k; this.lanes(m, 1); m.pass = 0; return; }
    if (!(o.T.edge || (o.dwell && o.type === 'bus')) || m.over || room < D + 8 || a.e.w < 5) return; if (!this.clearLeft(m, D)) return; m.over = o; m.overThing = false; m.overLat = o.lat - o.W / 2 - m.W / 2 - 0.75; if (m.overLat > -0.1) m.overLat = min(0, m.overLat);
  }
  /** Nobody comes towards me on the other half of the street for the next D metres. */
  clearLeft(m, D) { const a = m.arcs[0]; if (a.e.one) return true; const c = a.back, L = lane(a, 0).L; for (const k of [0, 1]) for (const q of c.q[k]) { const x = L - q.t; if (x > m.t - 4 && x - m.t < D + D / max(m.v, 4) * max(q.v, 3) + 10) return false; } return !(c.cq.length || junction(a.to).list.some((w) => w.b === c && w.d < 45)); }
  /** Drives round something that stands in the lane: lat = where the middle of the car has to be, D = until how far ahead. */
  around(m, lat, D) { if (m.on || m.left < D + 6 || !this.clearLeft(m, D + 12)) return false; m.over = ROCK; m.overThing = true; m.overLat = lat; m.overEnd = m.km + D; m.block = 0; return true; }
  toHalt(m) { const h = m.halt; let D = -m.t; if (m.on && m.arcs[0] === h.arc) return 1e10; if (!m.on && m.arcs[0] === h.arc && h.t < m.t - 2.5) return 1e10; for (let i = 0; i < m.arcs.length; i++) { if (m.arcs[i] === h.arc && !(i === 0 && m.on)) return max(0, D + h.t); if (!(i === 0 && m.on)) D += lane(m.arcs[i], m.ks[i]).L; if (i < m.arcs.length - 1) D += curve(m.arcs[i], m.ks[i], m.arcs[i + 1], m.ks[i + 1]).L; } return 1e9; }
  zebraAhead(m, far) { let D = -m.t; for (let i = 0; i < m.arcs.length && D < far; i++) { const a = m.arcs[i]; if (!(i === 0 && m.on)) { if (a.zeb) for (const z of a.zeb) { const d = D + z.t; if (d > 0.4 && d < far && this.zebra(z, m, d)) return d; } D += lane(a, m.ks[i]).L; } if (i < m.arcs.length - 1) D += curve(a, m.ks[i], m.arcs[i + 1], m.ks[i + 1]).L; } return 1e9; }
  move(m, dt) {
    const v1 = max(0, m.v + m.acc * dt); let s = (m.v + v1) * 0.5 * dt; m.v = v1; m.km += s; for (const p of m.past) p.d += s; while (m.past.length && m.past[0].d > m.back + 0.6) m.past.shift(); m.t += s; let g = 0; while (g++ < 12) {
      const L = m.seg.L; if (m.t <= L) break; if (!m.on) { if (m.arcs.length < 2) { m.t = L; m.v = 0; break; } if (m.pass < 1) { m.t = L; m.v = min(m.v, 0.2); break; } m.t -= L; m.on = 1; m.wait = 0; } else { m.t -= L; m.on = 0; m.past.push({ a: m.arcs[0], ka: m.ks[0], b: m.arcs[1], kb: m.ks[1], d: m.t }); m.arcs.shift(); m.ks.shift(); m.pass = max(0, m.pass - 1); if (m.over && !m.overThing) m.over = null; this.extend(m); }
    }
  }
  /** The line d metres behind the front axle. Only its height is needed, so the last curve behind counts as flat. */
  behind(m, d, out) { const s = m.seg; if (m.t >= d) return at(s, m.t - d, out); if (m.on) { const l = lane(m.arcs[0], m.ks[0]); return at(l, max(0, l.L - (d - m.t)), out); } const p = m.past[m.past.length - 1]; if (p) { const c = curve(p.a, p.ka, p.b, p.kb), r = d - m.t; if (r <= c.L) return at(c, c.L - r, out); const l = lane(p.a, p.ka); return at(l, max(0, l.L - (r - c.L)), out); } return at(s, 0, out); }
  /** Where the front axle is: out = { x, y, z, tx, tz }, with the place across the lane worked in. */
  place(m, out) { at(m.seg, m.t, out); const o = m.lat + (m.shift || 0); if (o) { out.x -= out.tz * o; out.z += out.tx * o; } return out; }
}
const ROCK = { gone: false, arcs: [null], T: {}, front: 0, back: 0 };
const soft = (e) => busy(e) && e.cls !== 'motorway' && e.cls !== 'trunk' && e.speed <= 60;
const beside = (m, o) => abs((m.over ? m.goalLat : m.lat) - o.lat) < (m.W + o.W) / 2 + 0.25;
/** Intelligent driver: keeps a time gap and never drives into the one in front. */
function follow(m, v0, s, dv) { const K = m.T, v = m.v, q = 1.7 + v * K.T + max(0, v * dv / (2 * sqrt(K.A * K.B))); if (s < 0.4) return -7; return K.A * (1 - (v / max(v0, 0.1)) ** 4 - (q / s) ** 2); }
/** Comes to rest d metres from here. */
function stopAt(m, v0, d) { const v = m.v; if (d < 0.12) return v > 0.05 ? -6 : -1; const need = v * v / (2 * d); if (need > m.T.B * 0.75 || d < 1.5) return -min(need * 1.05, 7.5) + (v < 0.4 && d > 0.3 ? 0.7 : 0); return m.T.A * (1 - (v / max(min(v0, sqrt(2 * m.T.B * 0.75 * d) + 0.3), 0.1)) ** 4); }
function defaultGoal(m, a, R) { const N = NODES[a.to], q = somewhere(N.x, N.z, 500, 1900, R); return q && { e: q.e, s: q.s }; }
