// City buses: from stop to stop along the streets, with people who wait, get in, look out of the window and get out again.
import { G } from '../core/G.js';
import { CITY } from '../world/layout.js';
import { arc, nearEdge, busy, plan, away, NODES } from './traffic-net.js';
import { wrapAngle } from '../core/math.js';

const R = Math.random, hyp = Math.hypot, WAIT = ['local', 'local', 'student', 'tourist', 'worker', 'old'];
let STOPS = null;
/** Every bus stop of the map with the lane it belongs to: { x, z, name, arc, t }. */
export function stops() { if (STOPS) return STOPS; STOPS = []; for (const [x, z, name] of CITY?.stops || []) { const q = nearEdge(x, z, 16, (e) => busy(e) && e.cls !== 'motorway'); if (!q || q.e.len < 24) continue; const dir = q.side >= 0 ? 1 : -1; if (q.e.one && q.e.one !== dir) continue; const a = arc(q.e, dir), u = dir > 0 ? q.s : q.e.len - q.s; STOPS.push({ x, z, name, arc: a, u }); } if (!CITY?.stops) { const s = STOPS; STOPS = null; return s; } return STOPS; }
export class Buses {
  constructor(tr) { this.tr = tr; this.t = 4; this.max = 2; this.people = []; this.near = []; this.nt = 0; }
  get list() { return this.tr.cars.filter((c) => c.bus); }
  /** Called by the mover when it needs somewhere to go: the next stop on ahead. */
  next(m, last) {
    if (m.halt) { if (m.arcs.includes(m.halt.arc) || m.route.includes(m.halt.arc)) return null; m.halt = null; } const N = NODES[last.to], h = Math.atan2(N.x - NODES[last.from].x, N.z - NODES[last.from].z); let b = null, bs = 1e9; for (const s of stops()) { if (s === m.last || s.arc === last) continue; const d = hyp(s.x - N.x, s.z - N.z); if (d < 120 || d > 1500) continue; const e = Math.abs(wrapAngle(Math.atan2(s.x - N.x, s.z - N.z) - h)), c = d * (1 + e * 0.9) + (m.seen?.has(s.name) ? 1500 : 0) + (7 - s.arc.rank) * 60; if (c < bs) { bs = c; b = s; } } if (!b) return null; const L = plan(last, { e: b.arc.e, dir: b.arc.dir }, { max: 1400, greed: 10 }); if (!L) { (m.seen ||= new Set()).add(b.name); return null; } m.route = L; (m.seen ||= new Set()).add(b.name); if (m.seen.size > 9) m.seen.clear(); m.last = m.to = b; m.halt = { arc: b.arc, t: Math.max(2, Math.min(b.arc.len - b.arc.t0 - b.arc.t1 - 1, b.u - b.arc.t0 - 0.5)), lat: Math.min(0.9, Math.max(0, b.arc.e.w / 2 - b.arc.off(0) - 1.35)), time: 7 + R() * 5, done: (q) => this.leave(q), stop: b }; return null;
  }
  update(dt, p) {
    this.nt -= dt; if (this.nt <= 0) { this.nt = 1; this.near = stops().filter((s) => hyp(s.x - p.x, s.z - p.z) < 130); this.waiting(p); } for (let i = this.people.length - 1; i >= 0; i--) { const n = this.people[i]; if (n.removed) { this.people.splice(i, 1); continue; } const d = hyp(n.x - p.x, n.z - p.z), v = n.vehicle; if ((d > 160 && G.ai.crowd.hidden(n.x, n.y, n.z, 120)) || (v && !v.rail && !v.driver)) { this.people.splice(i, 1); if (v) { if (d > 60) { v.seats[v.seats.indexOf(n)] = null; n.vehicle = null; } else G.vehicles.exit(n); } if (d > 60) G.ai.remove(n); else n.persist = false; } }
    for (const c of this.list) { const m = c.m; if (!m || !m.halt || m.dwell <= 0) continue; if (!c.open) { c.open = true; c.v.open?.(-1); c.v.open?.(1); this.board(c, m); } } }
  /** People at the stops near the player. */
  waiting(p) { if (G.ai.quiet) return; const h = G.tod, k = h < 6 || h > 23 ? 0.1 : 1; for (const s of this.near) { const at = this.people.filter((n) => n.stop === s && !n.vehicle).length; if (s.none > G.time || at || this.people.length > 7) continue; const d = hyp(s.x - p.x, s.z - p.z), y = G.world.baseAt?.(s.x, s.z) ?? 0; if (d < 24 || (!G.ai.crowd.first && !G.ai.crowd.hidden(s.x, y, s.z, 85))) continue; s.none = G.time + 60 + R() * 60; if (R() > 0.6 * k * G.ai.density) continue; const e = s.arc.e, q = nearEdge(s.x, s.z, 20) || { tx: 0, tz: 1 }, a = Math.atan2(q.tz * s.arc.dir, -q.tx * s.arc.dir), c = 1 + (R() * 2.6 | 0); void e; void away; for (let i = 0; i < c; i++) { const g = (i - (c - 1) / 2) * 1.1 + R() * 0.3, x = s.x + q.tx * g + Math.sin(a) * -0.5, z = s.z + q.tz * g + Math.cos(a) * -0.5, n = G.ai.spawn({ role: WAIT[R() * WAIT.length | 0], x, z, yaw: a }); n.persist = true; n.stop = s; n.job = { k: 'stand', t: 0, yaw: a, T: 1e9, clips: ['idle_look', 'idle_phone', 'idle_look'], gap: 7 }; this.people.push(n); } } }
  board(c, m) {
    const v = c.v, s = m.halt.stop; if (v.camD > 140) return; for (const n of this.people) { if (n.stop !== s || n.vehicle || !n.able) continue; m.halt.time = Math.max(m.halt.time, 9); G.after(1 + R() * 2.5, () => { if (n.removed || !n.able || !v.rail || n.vehicle || !m.halt) return; const i = G.vehicles.board.freeSeat(v, 1); if (i < 0) return; n.job = null; G.vehicles.enter(n, v, i); }); }
    const out = v.people.find((n) => n !== v.driver && !n.isPlayer && this.people.includes(n)); if (out && R() < 0.7) G.after(1, () => { if (out.vehicle === v && v.speed < 0.3) { G.vehicles.exit(out); out.stop = null; out.persist = false; out.leaving = true; } });
  }
  leave(m) { const c = m.c; if (c) { c.open = false; c.v.shut?.(-1); c.v.shut?.(1); } }
}
