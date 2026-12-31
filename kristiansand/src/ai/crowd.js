// Keeps the city around the player alive: walkers on the pavements, groups, people on seats and beaches, everybody indoors, and football in Justvik.
// This file counts, decides how many are wanted for this hour and place, adds them out of sight and takes them away again. What they do is elsewhere:
//   crowd-walk.js  the streets as pavements   crowd-place.js  how busy, who, scenes outdoors   crowd-room.js  indoors and KKG   crowd-match.js  Justvikbanen
import { G } from '../core/G.js';
import { edgesNear } from '../world/roads.js';
import { clamp, wrapAngle } from '../core/math.js';
import { lanes, point, onEdge, join } from './crowd-walk.js';
import * as P from './crowd-place.js';
import { RoomCrowd } from './crowd-room.js';
import { Match } from './crowd-match.js';

const R = Math.random, hyp = Math.hypot, Q = {};
export const BUSY = P.BUSY;

export class Crowd {
  constructor(ai) { this.ai = ai; this.t = 0; this.first = true; this.paused = false; this.max = { all: 46, walk: 26, hang: 15, seat: 14 }; this._n = { walk: 0, hang: 0, seat: 0 }; this.rooms = new RoomCrowd(this); this.match = new Match(this); this.px = this.pz = 1e9; this.E = []; this.sum = 0; this.want = { walk: 0, hang: 0, seat: 0 }; }
  /** Out of sight for the camera: behind it, very far, or hidden by something. */
  hidden(x, y, z, far = 190) { const c = G.camera, dx = x - c.position.x, dy = y + 1 - c.position.y, dz = z - c.position.z, d = Math.hypot(dx, dy, dz); if (d > far) return true; if (d < 12) return false; const yaw = Math.atan2(dx, dz), v = G.cam?.viewYaw ?? 0; if (Math.abs(wrapAngle(yaw - v)) > 0.5 * c.fov * Math.PI / 180 * c.aspect * 0.95 + 0.18) return true; return !G.physics.clearLine(c.position.x, c.position.y, c.position.z, x, y + 1.2, z) && d > 22; }
  /** One more person of the crowd. cat: walk, hang, seat, room or match. */
  make(o, cat) { const n = this.ai.spawn(o); n.cat = cat; return n; }
  /** Fill the place at once, for example after waking up somewhere else. */
  fill() { this.first = true; this.t = 0; }
  room(id) { return this.rooms.people(id); }
  goals(x, z) { if (!this._g || hyp(x - this._gx, z - this._gz) > 60) { this._g = P.goals(x, z); this._gx = x; this._gz = z; } return this._g; }
  chat(who, x, z, topic = 'any') { const c = Object.assign(P.gossip(who, topic), { x, z }), r = who.length > 2 ? 0.85 : 0.62; who.forEach((n, i) => { const b = i / who.length * 6.283; n.job = { k: 'chat', t: 0, c, x: x + Math.cos(b) * r, z: z + Math.sin(b) * r }; }); return c; }

  update(dt) {
    const p = G.player; if (!p || this.paused) return; this.match.update(dt, p, G.tod); if ((this.t -= dt) > 0) return; this.t = 0.3; const A = this.ai, N = this._n, h = G.tod, k = A.density; if (hyp(p.x - this.px, p.z - this.pz) > 70) { this.first = true; this.E.length = 0; } this.px = p.x; this.pz = p.z; N.walk = N.hang = N.seat = 0; let all = 0;
    for (let i = A.people.length - 1; i >= 0; i--) { const n = A.people[i]; if (n.persist || n.unit) continue; const d = hyp(n.x - p.x, n.z - p.z); if (n.cat) { all++; if (N[n.cat] !== undefined) N[n.cat]++; } if (!n.job && !n.act && n.able && n.mode === 'foot' && (n.cat === 'hang' || n.cat === 'seat' || n.cat === 'walk')) this.stroll(n); if (n.cat === 'room' || n.cat === 'match' && !n.leaving) { if (n.cat === 'room' && d > 150) A.remove(n); continue; } if (d > 140 || (d > 92 || d > 25 && all > this.max.all + 6 && G.rooms.current || d > 30 && (n.leaving || n.dead || n.ko && d > 60)) && this.hidden(n.x, n.y, n.z)) A.remove(n); }
    if (A.quiet || !G.world?.packAt?.(p.x, p.z)) { this.first = this.first && !A.quiet; return; } this.rooms.update(p, h); const first = this.first; this._count(p, h, k, all); const W = this.want, n0 = first ? 40 : p.speed > 9 ? 3 : 2;
    for (let i = 0, f = 0; i < n0 && N.walk < W.walk && f < 8; i++) { const m = this._walker(p, h); if (m) N.walk += m; else f++; } if (N.hang < W.hang) for (let i = 0, f = 0; i < (first ? 24 : 1) && N.hang < W.hang && f < 6; i++) { const m = this._scene(p, h); if (m) N.hang += m; else f++; } if (N.seat < W.seat) for (let i = 0; i < (first ? 8 : 1) && N.seat < W.seat; i++) N.seat += P.seats(this, p, h, W.seat - N.seat); this.first = false;
  }
  /** How many people belong here now: the streets around the player times how busy they are. */
  _count(p, h, k, all) {
    const E = this.E; if (!E.length || (this._ct = (this._ct || 0) - 1) < 0) { this._ct = 8; E.length = 0; let sum = 0; edgesNear(p.x, p.z, 104, (e) => { const L = lanes(e); if (!L.o.length || e.len < 3) return; let in0 = -1, in1 = 0; for (let s = 0; s <= e.len; s += Math.min(8, e.len)) { point(e, s, 0, Q); if (hyp(Q.x - p.x, Q.z - p.z) < 100) { if (in0 < 0) in0 = s; in1 = s; } if (e.len < 0.1) break; } if (in0 < 0 || in1 - in0 < 2) return; point(e, (in0 + in1) / 2, 0, Q); const w = P.rate(e, Q.x, Q.z, h) * (in1 - in0) * clamp(1.9 - hyp(Q.x - p.x, Q.z - p.z) / 50, 0.25, 1.7); if (w > 0) { sum += w; E.push({ e, a: in0, b: in1, w }); } }); this.sum = sum; let m = 0; for (const o of E) if (o.e.cls === 'pedestrian') m = Math.max(m, o.w / (o.b - o.a)); this.mall = Math.min(0.17, m); }
    const M = this.max, W = this.want, zn = P.zoneAt(p.x, p.z), inside = G.rooms?.room, room = Math.max(0, M.all - this.rooms.count() - this.match.people()), out = inside ? (inside.plan ? 0.15 : 0.5) : 1, near = P.zoneList().reduce((s, q) => { const d = hyp(q.x - p.x, q.z - p.z) - Math.min(q.r, 60); return d < 70 ? Math.max(s, q.hang * P.BUSY[q.kind === 'sport' ? 'home' : q.kind](h) * (1 - Math.max(0, d) / 90)) : s; }, 0), rain = clamp(1 - (G.weather?.v?.rain || 0) * 0.8, 0.2, 1);
    const f = this.sum; W.walk = Math.round(Math.max(f > 0.5 && h > 8 && h < 21.5 ? 3 : 0, Math.min(M.walk, f * (f > 14 ? 0.8 : 1) + (R() < f % 1 ? 0.5 : 0))) * k * out); W.hang = Math.round(Math.min(M.hang, near + this.mall * 60) * k * out * rain); W.seat = Math.round(Math.min(M.seat, 14 * P.BUSY.shop(h) + (zn?.kind === 'quay' ? 5 : 0)) * k * out); const t = W.walk + W.hang + W.seat; if (t > room) { const q = room / t; W.walk = Math.floor(W.walk * q); W.hang = Math.floor(W.hang * q); W.seat = Math.floor(W.seat * q); } void all;
  }
  _walker(p, h) {
    let r = R() * this.sum, q = null; for (const o of this.E) if ((r -= o.w) <= 0) { q = o; break; } if (!q) return 0; const e = q.e, L = lanes(e), o = P.pick(L.o); let s = 0, bd = 1e9; for (let i = this.first ? 3 : 1; i > 0; i--) { const t = q.a + R() * (q.b - q.a); point(e, t, o, Q); const d = hyp(Q.x - p.x, Q.z - p.z); if (d < bd && d > 5) { bd = d; s = t; } } point(e, s, o, Q); const dir = (Q.tx * (p.x - Q.x) + Q.tz * (p.z - Q.z) > 0) === (R() < (bd > 60 ? 0.75 : 0.5)) ? 1 : -1; const x = Q.x, z = Q.z, W = G.world, d = hyp(x - p.x, z - p.z), y = W.topAt(x, z, Q.y + 1.2, 0.8); if (d < (this.first ? 5 : 20) || Math.abs(y - Q.y) > 2.5 || !this.first && !this.hidden(x, y, z, 82) || P.blocked(x, z, y, 0.35)) return 0;
    const role = P.roleFor(e, x, z, h), zn = P.zoneAt(x, z), kind = zn?.kind || (e.cls === 'pedestrian' ? 'shop' : 'town'), yaw = Math.atan2(Q.tx * dir, Q.tz * dir), n = this.make({ role, x, z, y, yaw }, 'walk'); P.equip(n, kind, h); n.job = onEdge(e, s, dir, o, x, z); n.job.wob = (R() - 0.5) * 2 * L.free; if (role === 'jogger') { n.job.run = 0.85; n.spd = 1; } else n.spd = (kind === 'shop' || kind === 'quay' ? 0.62 : 0.78) + R() * 0.24 - (role === 'old' ? 0.14 : 0);
    if (role !== 'jogger' && role !== 'parcel' && L.free > 0.15 && R() < 0.42 || role === 'jogger' && R() < 0.2) { const m = this.make({ role: role === 'dogwalker' ? 'local' : role === 'nurse' ? 'doctor' : role, x: x + Q.tz * 0.75, z: z - Q.tx * 0.75, y, yaw }, 'walk'); if (role !== 'parent' && role !== 'dogwalker') P.equip(m, kind, h); if (m.job) m.job = null; const c = P.gossip([n, m], zn?.topic || 'any'); n.group = m.group = 'g' + n.id; m.job = { k: 'beside', t: 0, lead: n, side: R() < 0.5 ? 1 : -1, c }; n.pal = m; n.job.c = c; return 2; } return 1;
  }
  /** Sends somebody who stood or sat on their way. */
  stroll(n) { if (n.removed || !n.able) return; const j = join(n.x, n.z); if (j) { n.cat = 'walk'; n.job = j; } }
  _scene(p, h) {
    const zn = P.zoneAt(p.x, p.z) || P.zoneList().find((q) => hyp(q.x - p.x, q.z - p.z) < q.r + 60), kind = zn?.kind, r = R(); if (zn?.id === 'ferry' && r < 0.4) { const m = P.ferryLine(this, p, h); if (m) return m; } if ((kind === 'quay' || zn?.id === 'ferry' || zn?.id === 'fort' || zn?.id === 'kilden') && r < 0.45) { const m = P.edge(this, p, h); if (m) return m; } if (kind === 'beach' && r < 0.75) return P.beach(this, p); if (r < 0.25) { const m = P.queue(this, p, h); if (m) return m; }
    const ok = P.standOk(kind), s = P.spot(p, this.first ? 5 : 14, this.first ? 48 : 66, (x, z, c) => { const q = P.zoneAt(x, z); return ok(x, z, c) && (q && q.hang > 0 && (q.kind !== 'park' || hyp(x - q.x, z - q.z) < 90) || P.mall(x, z)); }); if (!s || !this.first && !this.hidden(s.x, s.y, s.z, 62)) return 0; const q = P.zoneAt(s.x, s.z), kd = q?.kind || 'shop'; if (R() < 0.55) return P.ring(this, s.x, s.z, 2 + (R() < 0.35 ? 1 : 0) + (kd === 'campus' && R() < 0.4 ? 1 : 0), kd, q?.topic || 'any', h).length; P.alone(this, s.x, s.z, R() * 6.283, kd, h); return 1;
  }
}
