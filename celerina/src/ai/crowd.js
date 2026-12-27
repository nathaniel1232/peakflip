// Keeps the world around the player lively: skiers on the pistes, strollers in the village, staff and guests in the rooms.
import { G } from '../core/G.js';
import { PISTES, LIFTS, LANDMARKS } from '../world/layout.js';
import { clamp, smooth, wrapAngle, hash2 } from '../core/math.js';
import { talk } from './lines.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)];
/** How busy it is by hour: people on the slopes, people in the streets, people in the bars. */
export const BUSY = { slope: (h) => smooth(8, 9.6, h) * (1 - smooth(15.7, 17, h)) + 0.03 * (1 - smooth(20, 23, h)), town: (h) => 0.12 + 0.6 * smooth(7, 10, h) * (1 - smooth(22, 24, h)) + 0.35 * smooth(15.5, 17.5, h) * (1 - smooth(19.5, 21.5, h)), bar: (h) => (h < 3 ? 0.8 - h * 0.25 : 0) + 0.2 * smooth(10, 12, h) + 0.8 * smooth(13.5, 16, h) * (1 - smooth(23.5, 24, h) * 0.2) };
const SKI_ROLE = ['skier', 'skier', 'skier', 'tourist', 'tourist', 'rich', 'local', 'instructor'], TOWN_ROLE = ['tourist', 'tourist', 'rich', 'rich', 'local', 'local', 'worker'];

export class Crowd {
  constructor(ai) { this.ai = ai; this.t = 0; this.rooms = new Map(); this.max = { ski: 26, town: 34, hang: 14 }; this.first = true; this._n = { ski: 0, town: 0, hang: 0 }; this.paused = false; }
  /** Out of sight for the camera: behind it, very far, or hidden by something. */
  hidden(x, y, z, far = 190) { const c = G.camera, dx = x - c.position.x, dy = y + 1 - c.position.y, dz = z - c.position.z, d = Math.hypot(dx, dy, dz); if (d > far) return true; if (d < 14) return false; const yaw = Math.atan2(dx, dz), v = G.cam?.viewYaw ?? 0; if (Math.abs(wrapAngle(yaw - v)) > 0.5 * c.fov * Math.PI / 180 * c.aspect * 0.95 + 0.18) return true; return !G.physics.clearLine(c.position.x, c.position.y, c.position.z, x, y + 1.2, z) && d > 25; }

  update(dt) {
    this.t -= dt; if (this.t > 0 || this.paused) return; this.t = this.first ? 0 : 0.3; const A = this.ai, p = G.player, N = this._n, h = G.tod, k = A.density; N.ski = N.town = N.hang = 0; for (let i = A.people.length - 1; i >= 0; i--) { const n = A.people[i]; if (n.persist || n.unit) continue; const d = Math.hypot(n.x - p.x, n.z - p.z); if (n.cat) N[n.cat]++; const lim = n.cat === 'ski' ? 330 : n.cat === 'room' ? 1e9 : 150; if (d > lim || ((n.dead || n.ko) && d > 60 && this.hidden(n.x, n.y, n.z)) || (n.leaving && d > 30 && this.hidden(n.x, n.y, n.z))) A.remove(n); }
    if (A.quiet) return; const storm = G.weather?.v?.snow > 0.8 ? 0.35 : 1, burst = this.first ? 40 : 2; const ws = Math.round(this.max.ski * k * BUSY.slope(h) * storm), wt = Math.round(this.max.town * k * BUSY.town(h) * storm); for (let i = 0; i < burst && N.ski < ws; i++) this._skier(p) && N.ski++; for (let i = 0; i < burst && N.town < wt; i++) this._stroller(p) && N.town++; for (let i = 0; i < burst && N.hang < this.max.hang * k * BUSY.slope(h) * storm; i++) this._hanger(p) && N.hang++; this._rooms(p, h, k); if (this.first) this.first = false;
  }
  /** Fill the place at once, for example after waking up somewhere else. */
  fill() { this.first = true; this.t = 0; }

  _skier(p) {
    const near = this._pn || (this._pn = []); if (!(this._pt > G.time) || this.first) { this._pt = G.time + 1.5; near.length = 0; for (const q of PISTES) { const n = q.path.near(p.x, p.z, 250); if (n) near.push({ q, s: n.s, d: n.d }); } } if (!near.length) return false; const c = pick(near), P = c.q.path, up = p.mode === 'ski' && p.speed > 6, lo = up ? -210 : -190, hi = up ? 260 : 170, s = c.s + lo + R() * (hi - lo); if (s < 6 || s > P.length - 60) return false; const a = P.at(s, this._a || (this._a = {})), off = (R() - 0.5) * c.q.w * 1.1, x = a.x - a.tz * off, z = a.z + a.tx * off, d = Math.hypot(x - p.x, z - p.z); if (d < 24 || (!this.first && !this.hidden(x, a.y, z, 150))) return false;
    const role = c.q.grade === 'blue' ? pick(SKI_ROLE) : pick(['skier', 'skier', 'local', 'rich', 'racer']), skill = role === 'racer' || role === 'instructor' ? 0.95 : role === 'local' ? 0.85 : c.q.grade === 'blue' ? 0.4 + R() * 0.4 : 0.6 + R() * 0.35, n = this.ai.spawn({ role, x, z, yaw: Math.atan2(a.tx, a.tz), skis: true, onSkis: true, board: role === 'skier' && R() < 0.22, skill }); n.cat = 'ski'; const v = 4 + skill * 11 * (0.75 + R() * 0.5); n.ski.reset(x, z, n.yaw, v * 0.8); n.job = { k: 'ski', t: 0, p: c.q, s, v, wide: role === 'racer' ? 0.25 : 0.45 + R() * 0.5, ph: R() * 6.28, lam: 34 + skill * 40 + R() * 18, stop: true, off: 0, done: () => this._bottom(n) };
    if (R() < 0.16 && d > 50) this._rest(n); return true;
  }
  /** Some stand at the edge and look at the view. */
  _rest(n) { n.ski.vx = n.ski.vz = 0; n.job = { k: 'stand', t: 0, yaw: n.yaw + (R() < 0.5 ? 1.4 : -1.4), T: 20 + R() * 60, clips: ['idle_look', 'idle_cold', 'point', 'idle_phone', 'selfie'], gap: 6, done: () => { n.job = null; if (n.able) n.skiRun(PISTES.find((q) => q.path.near(n.x, n.z, 40)) || PISTES[0]).then(() => this._bottom(n)); } }; }
  _bottom(n) { if (!n.able) return; const L = G.lifts?.nearest?.(n.x, n.z); if (L && L.d < 70 && L.end === 'a' && R() < 0.7) { n.skiTo(L.x ?? L.lift.a[0], L.z ?? L.lift.a[1], { v: 5, r: 5 }).then((ok) => { if (!ok) return; n.job = { k: 'liftride', id: L.lift.id, t: 0, done: () => { n.leaving = true; const q = PISTES.find((c) => c.path.near(n.x, n.z, 60)); if (q) n.skiRun(q).then(() => this._bottom(n)); } }; }); } else { n.leaving = true; this._rest(n); n.job.T = 60; } }

  _stroller(p) {
    const W = G.town?.walk; if (!W?.nodes?.length) return false; const i = Math.floor(R() * W.nodes.length); let best = -1; for (let k = 0; k < 24; k++) { const q = W.nodes[(i + k * 37) % W.nodes.length], d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 26 && d < 115 && (this.first || this.hidden(q.x, p.y, q.z, 95))) { best = (i + k * 37) % W.nodes.length; break; } } if (best < 0) return false; const q = W.nodes[best], role = pick(TOWN_ROLE), n = this.ai.spawn({ role, x: q.x + R() - 0.5, z: q.z + R() - 0.5, yaw: R() * 6.28, skis: role !== 'worker' && R() < 0.24 }); n.cat = 'town'; const to = q.to.length ? pick(q.to) : best;
    if (R() < 0.3) { const m = this.ai.spawn({ role: pick(TOWN_ROLE), x: q.x + 1.1, z: q.z, yaw: 0 }); m.cat = 'town'; const g = 'g' + n.id; n.group = m.group = g; this.chat([n, m], q.x + 0.55, q.z); } else n.job = { k: 'walk', t: 0, from: best, to }; return true;
  }
  /** Standing groups at lift stations, huts and terraces. */
  _hanger(p) {
    const list = this._h || (this._h = [...LANDMARKS.filter((l) => ['summitstation', 'liftstation', 'hut', 'apres'].includes(l.kind)).map((l) => ({ x: l.x + Math.sin(l.rot) * (l.d / 2 + 9), z: l.z + Math.cos(l.rot) * (l.d / 2 + 9), r: 9 })), ...LIFTS.filter((l) => l.kind === 'chair').map((l) => ({ x: l.a[0], z: l.a[1], r: 9 }))]), c = list.filter((q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); return d < 135; }); if (!c.length) return false; const q = pick(c), a = R() * 6.28, r = 3 + R() * q.r, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, y = G.world.topAt(x, z); if (Math.hypot(x - p.x, z - p.z) < 7 || (!this.first && !this.hidden(x, y, z, 120)) || G.physics.near && this._blocked(x, z, y)) return false; const k = R() < 0.55 ? 2 + (R() < 0.35 ? 1 : 0) : 1, l = []; for (let i = 0; i < k; i++) { const b = i / k * 6.28 + a, n = this.ai.spawn({ role: pick(SKI_ROLE), x: x + Math.cos(b) * 0.75, z: z + Math.sin(b) * 0.75, yaw: b, skis: true }); n.cat = 'hang'; n.group = 'h' + Math.round(x * 7); l.push(n); } if (k > 1) this.chat(l, x, z); else l[0].job = { k: 'stand', t: 0, yaw: a, gap: 6, clips: ['idle_look', 'idle_phone', 'phone_call', 'smoke', 'selfie', 'idle_cold'] }; return true;
  }
  _blocked(x, z, y) { let hit = false; G.physics.near(x, z, 1.2, (c) => { if ((c.y ?? y) + (c.hy ?? 1) > y + 0.4) hit = true; }); return hit; }
  chat(who, x, z) { const c = { x, z, who, lead: who[0], t: 1 + R() * 5, lines: null, i: 0, next: talk, off: false }, r = who.length > 2 ? 0.85 : 0.62; who.forEach((n, i) => { const b = i / who.length * 6.283; n.job = { k: 'chat', t: 0, c, x: x + Math.cos(b) * r, z: z + Math.sin(b) * r }; }); return c; }

  // ---- rooms: staff and guests appear while the player is anywhere near ------------------------------------------------------------------
  _rooms(p, h, k) {
    const rooms = G.town?.rooms; if (!rooms) return; for (const id in rooms) { const r = rooms[id], d = Math.hypot(r.x - p.x, r.z - p.z), on = this.rooms.get(id); if (!on && d < 60) this.rooms.set(id, this._fillRoom(r, h, k)); else if (on && d > 95) { for (const n of on) if (!n.removed && !n.persist) this.ai.remove(n); this.rooms.delete(id); } }
  }
  _put(o, a, job, team = null) { const n = this.ai.spawn({ x: a.x, y: a.y, z: a.z, yaw: a.rot || 0, ...o }); n.cat = 'room'; n.team = team; n.home = a; if (job) n.job = { t: 0, ...job }; return n; }
  _fillRoom(r, h, k) {
    const a = r.anchors || {}, out = [], open = r.kind === 'bar' ? h > 10 || h < 3 : r.kind === 'lobby' ? true : h > 8 && h < 19; const put = (o, q, job, team) => { if (!q) return null; const n = this._put(o, q, job, team); n.room = r.id; out.push(n); return n; }; if (r.kind === 'safehouse' || !open) return out;
    if (r.kind === 'bar') {
      const busy = BUSY.bar(h) * k; const bt = put({ role: 'bartender', temper: 'calm', name: r.id === 'vollgas' ? 'Onna' : '' }, a.bartender || a.clerk, { k: 'loop', clip: 'serve_bar', yaw: (a.bartender || a.clerk)?.rot }, 'staff'); if (bt) r.bartender = bt; put({ role: 'dj' }, a.dj, { k: 'loop', clip: 'dj', yaw: a.dj?.rot }, 'staff'); const bo = put({ role: 'bouncer' }, a.bouncer, { k: 'stand', yaw: a.bouncer?.rot, gap: 9, clips: ['idle_look'] }, 'staff'); if (bo) r.bouncer = bo;
      for (const s of a.stools || []) if (R() < busy * 0.7) { put({ role: 'barguest' }, s, { k: 'sit', seat: s, clips: ['drink_beer', 'sit_talk', 'laugh', 'toast'] }).char?.hold?.('beer', 'R'); s.taken = out[out.length - 1]; } for (const s of a.seats || []) if (R() < busy * 0.62) { put({ role: 'barguest' }, s, { k: 'sit', seat: s, clips: ['sit_talk', 'laugh', 'drink_beer', 'talk_a', 'toast'] }); s.taken = out[out.length - 1]; } for (const s of a.dance || []) if (R() < busy * 0.85) put({ role: 'barguest' }, { ...s, rot: R() * 6.28 }, { k: 'loop', clip: pick(['dance_a', 'dance_b', 'dance_c']), list: ['dance_a', 'dance_b', 'dance_c', 'cheer'], swap: 6 + R() * 12, speed: 0.95 + R() * 0.1 }); for (const s of a.stand || []) if (R() < busy * 0.7) put({ role: 'barguest' }, s, { k: 'stand', yaw: s.rot, gap: 4, clips: ['drink_beer', 'laugh', 'talk_a', 'talk_b', 'cheer', 'toast'] }).char?.hold?.('beer', 'R');
    } else { const cl = put({ role: r.kind === 'hut' ? 'bartender' : r.kind === 'garage' ? 'worker' : 'worker', name: r.clerkName || '' }, a.clerk, { k: 'stand', yaw: a.clerk?.rot, gap: 7, clips: ['idle_look', 'idle_phone', 'serve_bar'] }, 'staff'); if (cl) { r.clerk = cl; cl.clerk = true; } if (a.guard) put({ role: 'guard' }, a.guard, { k: 'stand', yaw: a.guard.rot, gap: 9, clips: ['idle_look'] }, 'staff'); for (const s of a.customers || []) if (R() < 0.5 * k) put({ role: r.kind === 'bank' || r.kind === 'lobby' ? 'rich' : pick(TOWN_ROLE) }, s, { k: 'stand', yaw: s.rot, gap: 6, clips: ['idle_look', 'idle_phone', 'talk_a', 'shrug'] }); for (const s of a.seats || []) if (R() < 0.45 * k) { put({ role: r.kind === 'lobby' ? 'rich' : 'tourist' }, s, { k: 'sit', seat: s }); s.taken = out[out.length - 1]; } }
    return out;
  }
  room(id) { return this.rooms.get(id) || []; }
}
void clamp; void hash2;
