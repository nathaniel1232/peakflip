// What a mission is written with: people, cars, boats, streets, places, conversations, scenes, and waiting for things to happen.
// Everything a mission creates is remembered here and cleaned up when it ends, however it ends.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { front as frontOf, landmark, site } from '../world/layout.js';
import { route } from '../world/roads.js';
import { clamp, sat, wrapAngle, hash2, rng } from '../core/math.js';
import { CAST } from './story/cast.js';
import { bring } from './travel.js';
import { Prop } from './props.js';

const V3 = THREE.Vector3, v = (a) => (a.isVector3 ? a.clone() : new V3(a[0], a[1], a[2])), { sin, cos, atan2, hypot, abs, min, max } = Math;
export class Stop extends Error { constructor(why, kind = 'fail') { super(why); this.why = why; this.kind = kind; } }
const NOHUD = new Proxy({}, { get: (_, k) => (k === 'choice' ? () => Promise.resolve(0) : k === 'marker' ? () => ({ set() {}, remove() {} }) : (...a) => new Promise((r) => (k === 'subtitle' ? G.after(min(a[2] || 2, 3), r) : r()))) });
export const hud = () => G.hud || NOHUD;
// a mission that ends while somebody still waits for a door, a walk or a line is not a fault
if (typeof window !== 'undefined') window.addEventListener?.('unhandledrejection', (e) => { if (e.reason instanceof Stop) e.preventDefault(); });

// ---- places ------------------------------------------------------------------------------------------------------------------------
/** Height of the street or floor at a point: never a roof, always with a hint. */
export const ground = (x, z, hint = null) => G.world.topAt(x, z, hint ?? G.world.baseAt(x, z) + 1);
/** d metres in front of a place that has a yaw, s metres to its left. */
export const away = (q, d = 0, s = 0, turn = 0) => { const a = q.yaw ?? q.rot ?? 0; return { x: q.x + sin(a) * d + cos(a) * s, z: q.z + cos(a) * d - sin(a) * s, y: q.y, yaw: a + turn }; };
/** Outside the door of an invented business (sites.js) or in front of a landmark: d metres out, s metres to its left. { x, y, z, yaw } with yaw looking away from the house. */
export const front = frontOf;
/** In front of the door of a room, out metres outside (negative = inside), side metres to the left. yaw looks at the door. Rooms that are open have the exact place in their anchors. */
export const doorAt = (room, id = null, out = 1.6, side = 0) => { const r = G.rooms?.byId?.[room], a = r?.anchors?.[id || 'out'] || r?.anchors?.out, q = a ? { ...away(a, out - 1.2, side), yaw: a.rot || 0 } : frontOf(room, out - 1.2, side); return { ...q, yaw: q.yaw + Math.PI }; };
/** The cast by full name or by one of the names. */
const castOf = (name) => { if (!name) return null; if (CAST[name]) return CAST[name]; const k = Object.keys(CAST).find((c) => c.split(' ').includes(name) || name.split(' ').includes(c)); return k ? CAST[k] : null; };

/** Work clothes over a random person: 'grevling' (navy jacket with sand), 'waiter', 'guard', 'swimmer'. The same seed gives the same person. */
export function uniform(kind, seed = 1, o = {}) {
  const R = rng(seed * 7919 + 13), l = G.leads?.random?.(R, 'local') || {}, W = { grevling: { outfit: 'worker', colors: { a: 0x1d2b44, b: 0xd9c18a, pants: 0x2b2f36, boots: 0x2a2019, head: 0x1d2b44 }, head: 'none' }, waiter: { outfit: 'bar', colors: { a: 0xf3f1ea, b: 0x15181b, pants: 0x15181b, boots: 0x0f0f10 }, head: 'none' }, guard: { outfit: 'suit', colors: { a: 0x1d2b44, b: 0xf0efea, pants: 0x1d2b44, boots: 0x0f0f10 }, head: 'none' }, swimmer: { outfit: 'swim', colors: { a: 0x2f6fa3, b: 0xf3f1ea, pants: 0x2f6fa3, boots: 0xd9b98f }, head: 'none' } }[kind] || {}; return { ...l, eyes: 'none', extra: [], ...W, ...o, colors: { ...(l.colors || {}), ...(W.colors || {}), ...(o.colors || {}) } };
}

// ---- driving along streets ------------------------------------------------------------------------------------------------------------
const STEP = 3;
/** A line to drive along through given points [[x, z] or [x, y, z] or [x, y, z, off]], rounded at the corners, with a sensible speed for every metre. off: metres to the right of it. */
export function lane(pts, { top = 20, grip = 4.4, round = 2 } = {}) {
  const P = pts.map((p) => (p.length === 2 ? [p[0], null, p[1], 0] : [p[0], p[1], p[2], p[3] || 0])).filter((p, i, a) => !i || hypot(p[0] - a[i - 1][0], p[2] - a[i - 1][2]) > 0.05), raw = []; let carry = 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[2] - a[2], l = hypot(dx, dz), tx = dx / l, tz = dz / l; let s = carry; for (; s < l; s += STEP) { const k = s / l, o = a[3] + (b[3] - a[3]) * k; raw.push([a[0] + dx * k - tz * o, a[1] === null || b[1] === null ? NaN : a[1] + (b[1] - a[1]) * k, a[2] + dz * k + tx * o]); } carry = s - l; }
  const e = P.at(-1); raw.push([e[0], e[1] ?? NaN, e[2]]); const n = raw.length, L = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), v: new Float32Array(n).fill(top), s: new Float32Array(n), len: 0 };
  for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0, w = 0; const r = min(round, i, n - 1 - i); for (let j = i - r; j <= i + r; j++) { const k = r + 1 - abs(j - i); x += raw[j][0] * k; y += raw[j][1] * k; z += raw[j][2] * k; w += k; } L.x[i] = x / w; L.y[i] = y / w; L.z[i] = z / w; if (i) L.s[i] = L.s[i - 1] + hypot(L.x[i] - L.x[i - 1], L.z[i] - L.z[i - 1]); }
  L.len = L.s[n - 1]; for (let i = 2; i < n - 2; i++) { const a = atan2(L.x[i] - L.x[i - 2], L.z[i] - L.z[i - 2]), b = atan2(L.x[i + 2] - L.x[i], L.z[i + 2] - L.z[i]), k = abs(wrapAngle(b - a)) / (2 * STEP); if (k > 1e-3) L.v[i] = min(top, max(4.2, Math.sqrt(grip / k))); }
  L.v[n - 1] = 0; for (let i = n - 2; i >= 0; i--) L.v[i] = min(L.v[i], Math.sqrt(L.v[i + 1] ** 2 + 2 * 4.6 * (L.s[i + 1] - L.s[i]))); return L;
}
/** The streets from place to place as one lane on the right hand side. stops: [[x, z], ...]. o.head, o.tail: free points [x, z] before and after, off the road. null when there is no way. */
export function streets(stops, o = {}) {
  const all = (o.head || []).map((q) => [q[0], null, q[1], 0]); for (let i = 1; i < stops.length; i++) { const r = route(stops[i - 1][0], stops[i - 1][1], stops[i][0], stops[i][1]); if (!r) return null; let k = 0; const E = r.edges, off = (q) => (!q || q.e.one ? 0 : min(1.7, q.e.w * 0.24)), end = (q) => (q.dir > 0 ? [q.e.x.at(-1), q.e.z.at(-1)] : [q.e.x[0], q.e.z[0]]); for (const p of r.pts) { all.push([p[0], p[1], p[2], off(E[k])]); if (k < E.length - 1) { const [x, z] = end(E[k]); if (hypot(p[0] - x, p[2] - z) < 0.4) k++; } } }
  return lane([...all, ...(o.tail || []).map((q) => [q[0], null, q[1], 0])], o);
}
/** Puts a vehicle down somewhere, standing still. */
let DRV = null; import('../vehicles/drive.js').then((m) => { DRV = m; }, () => {});
export function putCar(c, x, z, yaw = 0, y = null) { const S = G.vehicles; if (S?.place) S.place(c, x, z, yaw, y); else { c.wake?.(); try { DRV?.stand?.(c, G.world, x, z, yaw, y, 0); DRV?.publish?.(c); } catch (e) { console.warn('putCar', e); } } c.vx = c.vz = c.speed = 0; if (c.vy) c.vy = 0; }
/** Drives a vehicle along a lane by filling its inputs, whoever sits in it. v: share of the sensible speed. */
export class Driver {
  constructor(car, path, { v: k = 1, stop = true } = {}) { this.car = car; this.path = path; this.i = 0; this.v = k; this.stop = stop; this.slow = 0; this.back = 0; this.tries = 0; this.done = false; this.lift = false; }
  get left() { return this.path.len - this.path.s[this.i]; }
  /** Metres of the path between the vehicle and somebody behind it, by the nearest point. */
  behind(o) { const P = this.path; let b = this.i, bd = 1e9; for (let i = this.i; i >= 0 && this.i - i < 160; i--) { const d = (P.x[i] - o.x) ** 2 + (P.z[i] - o.z) ** 2; if (d < bd) { bd = d; b = i; } } return P.s[this.i] - P.s[b] + Math.sqrt(bd) * 0.5; }
  halt() { const I = this.car.in; if (I) { I.throttle = 0; I.brake = this.car.speed > 1.5 ? 1 : 0; I.steer = 0; I.hand = 1; } }
  step(dt) {
    const c = this.car, P = this.path, I = c.in; if (this.done || c.dead || c.removed || !I) { if (I && !c.removed) this.halt(); return true; } c.wake?.(); c.engineOn = true;
    let b = this.i, bd = 1e9; for (let i = this.i, e = min(P.n, this.i + 26); i < e; i++) { const d = (P.x[i] - c.x) ** 2 + (P.z[i] - c.z) ** 2; if (d < bd) { bd = d; b = i; } } this.i = b; if (b >= P.n - 2) { this.done = true; if (this.stop) this.halt(); return true; }
    const sp = abs(c.speed || 0), j = min(P.n - 1, b + Math.ceil((5 + sp * 0.55) / STEP)), e = wrapAngle(atan2(P.x[j] - c.x, P.z[j] - c.z) - c.yaw), want = max(2.5, min(P.v[b], P.v[min(P.n - 1, b + 1)]) * this.v * (abs(e) > 0.9 ? 0.5 : 1));
    if (this.back > 0) { this.back -= dt; I.throttle = 0; I.brake = 1; I.hand = 0; I.steer = clamp(e * 2, -1, 1); if (this.back <= 0) this.slow = 0; return false; }
    I.hand = 0; I.steer = clamp(-e * 2.1, -1, 1); const dv = want - (c.speed || 0); I.throttle = clamp(dv * 0.4 + 0.25, 0, 1); I.brake = dv < -2 ? clamp(-dv * 0.2, 0, 1) : 0;
    // held up: back off once or twice, then be further on as soon as nobody is looking
    this.slow = sp < 0.9 ? this.slow + dt : max(0, this.slow - dt * 2); if (this.slow > 1.7 || bd > 26 ** 2) { this.tries++; this.slow = 0; if (bd > 26 ** 2 || this.tries > 3 || (this.tries > 1 && !seen(c))) { const k = min(P.n - 2, b + 4); putCar(c, P.x[k], P.z[k], atan2(P.x[k + 1] - P.x[k], P.z[k + 1] - P.z[k]), isNaN(P.y[k]) ? null : P.y[k] + 0.4); this.i = k; this.tries = 1; } else this.back = 1.2; } return false;
  }
}
/** Is it in the picture? */
export const seen = (o, far = 160) => { const c = G.camera, x = o.x - c.position.x, z = o.z - c.position.z, d = hypot(x, z); if (d > far) return false; const e = c.matrixWorld.elements, l = hypot(e[8], e[10]) || 1; return d < 8 || (-e[8] * x - e[10] * z) / (l * d) > 0.5; };

/** A long conversation cut into exchanges of about three lines, so that an answer never comes a street later than its question. */
const turns = (L) => { const G_ = []; for (const l of L) { const g = G_.at(-1); if (g && (g.length < 3 || /\?$/.test(g.at(-1)[1]))) g.push(l); else G_.push([l]); } if (G_.length > 1 && G_.at(-1).length < 2) G_.at(-2).push(...G_.pop()); return G_; };

export class Director {
  constructor(m, def) { this.m = m; this.def = def; this.waits = new Set(); this.watch = []; this.people = []; this.cars = []; this.marks = []; this.offs = []; this.props = []; this.dead = null; this.t = 0; this.S = {}; this.tries = 0; }

  // ---- waiting ------------------------------------------------------------------------------------------------------------
  _wait(test) { if (this.dead) { const q = Promise.reject(this.dead); q.catch(() => {}); return q; } const q = new Promise((res, rej) => { this.waits.add({ test, res, rej }); }); q.catch(() => {}); return q; }
  wait(sec) { const end = this.t + sec; return this._wait(() => this.t >= end); }
  /** Until fn returns something true. Gives that value back. With timeout: resolves null when time is up. */
  until(fn, { timeout = Infinity } = {}) { const end = this.t + timeout; return this._wait(() => fn() || (this.t >= end ? { none: true } : false)).then((r) => (r?.none ? null : r)); }
  /** Lets other promises (walks, subtitles) run without outliving the mission. */
  with(p) { let done = false, val; Promise.resolve(p).then((r) => { val = r; done = true; }, (e) => { if (!(e instanceof Stop)) console.warn('mission', e); done = true; }); return this._wait(() => done && { val }).then((r) => r.val); }
  all(...l) { return Promise.all(l); }
  /** Something that runs beside the stage and never holds it up: banter, a second scene. */
  aside(fn) { Promise.resolve().then(fn).catch((e) => { if (!(e instanceof Stop)) console.error('mission', e); }); }
  update(dt) {
    this.t += dt; for (const q of this.props) if (q.light && !q.gone) q.update(dt); if (this.dead) return; for (const w of [...this.watch]) { const r = w.fn(dt); if (r) { this.fail(typeof r === 'string' ? r : w.why); return; } } for (const w of [...this.waits]) { let r; try { r = w.test(); } catch (e) { console.error('mission', e); r = true; } if (r) { this.waits.delete(w); w.res(r); } }
  }
  /** Mission lost when fn is true. Returns a function that takes the rule away again. */
  failIf(fn, why) { const w = { fn, why }; this.watch.push(w); return () => { const i = this.watch.indexOf(w); if (i >= 0) this.watch.splice(i, 1); }; }
  every(fn) { return this.failIf((dt) => { fn(dt); return false; }); }
  fail(why, kind = 'fail') { if (this.dead) return; this.dead = new Stop(why, kind); for (const w of this.waits) w.rej(this.dead); this.waits.clear(); }
  on(ev, fn) { const off = G.events.on(ev, fn) || (() => G.events.off?.(ev, fn)); this.offs.push(off); return off; }
  event(ev, test = () => true) { let hit = null; this.on(ev, (e) => { if (!hit && test(e)) hit = e || true; }); return this._wait(() => hit); }

  // ---- people and things ------------------------------------------------------------------------------------------------------
  /** o: role, name, look, x, z, y, yaw, hp, temper, weapon, team ... Names of the story bring their own look. */
  spawn(o) { const look = o.look || castOf(o.name), n = G.ai.spawn({ persist: true, temper: 'normal', ...o, ...(look ? { look } : {}), y: o.y ?? ground(o.x, o.z) }); n.persist = true; n.mission = true; if (o.team === 'staff') n.loyal = true; this.people.push(n); return n; }
  /** Somebody who belongs to the picture: stands, or does one thing over and over. o.clip or o.clips, o.seat to sit. */
  extra(o) { const n = this.spawn({ role: 'local', ...o }); n.job = o.seat ? { k: 'sit', t: 0, seat: o.seat, clips: o.clips } : o.clip ? { k: 'loop', t: 0, clip: o.clip, yaw: o.yaw, upper: o.upper } : { k: 'stand', t: 0, yaw: o.yaw, clips: o.clips || ['idle_look', 'idle_phone', 'talk_a'], gap: o.gap ?? 4 }; return n; }
  foes(list) { return list.map((o) => { const n = this.spawn({ role: 'thug', team: 'foe', temper: 'hero', hp: 80, strength: 0.85, ...o }); n.foe = true; n.mark = this.marker({ ref: n, icon: 'foe', tone: 'red', small: true }); return n; }); }
  car(kind, x, z, yaw, o = {}) { const c = G.vehicles?.spawn?.(kind, x, z, yaw, { y: G.world.baseAt(x, z) + 1, ...o }); if (c) { c.persist = true; this.cars.push(c); } return c || null; }
  /** Room for something: takes away parked and passing cars of the town around a point. */
  clearCars(x, z, r = 6) { for (const c of [...(G.vehicles?.list || [])]) if (!c.persist && c !== this.p.vehicle && c.owner !== 'player' && hypot(c.x - x, c.z - z) < r) G.vehicles.remove(c); }
  /** A boat on the water. */
  boat(kind, x, z, yaw, o = {}) { const c = this.car(kind, x, z, yaw, { y: (G.world.waterAt?.(x, z) || 0) + 0.3, ...o }); if (c) c.lightsOn = false; return c; }
  /** Somebody already sits in it. */
  seat(n, car, i = 0) { if (car && n) G.vehicles?.enter?.(n, car, i, { instant: true }); return n; }
  /** A thing in the world. Goes away by itself after the mission, when nobody looks. */
  prop(kind, x, z, o = {}) { const q = new Prop(kind, x, z, o); this.props.push(q); return q; }
  /** The same relative to a place with a yaw: d metres in front, s to the left. */
  propAt(kind, q, d = 0, s = 0, o = {}) { const a = away(q, d, s); return this.prop(kind, a.x, a.z, { ...(q.y !== undefined && { y: ground(a.x, a.z, q.y + 1) }), ...o, yaw: a.yaw + (o.yaw || 0) }); }
  keep(x) { const i = this.people.indexOf(x), j = this.cars.indexOf(x); if (i >= 0) { this.people.splice(i, 1); x.persist = false; } if (j >= 0) { this.cars.splice(j, 1); x.persist = false; } }
  remove(n) { if (!n) return; const i = this.people.indexOf(n), j = this.cars.indexOf(n); if (j >= 0) { this.cars.splice(j, 1); G.vehicles?.remove?.(n); return; } if (i >= 0) this.people.splice(i, 1); n.mark?.remove(); G.ai.remove(n); }
  /** The other lead joins and follows, also into the car. scripted: does nothing on their own. */
  join(q = {}, { follow = true, scripted = false } = {}) { if (q.x !== undefined && q.y === undefined) q = { ...q, y: ground(q.x, q.z) }; const n = G.leads.join({ ...q, follow }); n.scripted = scripted; if (!follow) n.job = null; if (!this._joined) { this._joined = true; let t = 0; this.every((dt) => { t -= dt; if (t > 0) return; t = 0.5; const m = this.other; if (m && !m.scripted) this._ride(m); }); } return n; }
  /** Gets in and out together with the player. */
  _ride(m) { const p = this.p, c = p.vehicle; if (c && !m.vehicle && m.able && !m.act && m.distTo(p) < 14) { const i = c.seats.findIndex((s, k) => k && !s); if (i > 0 && !(m._in > G.time)) { m._in = G.time + 6; G.vehicles.enter(m, c, i, abs(c.speed) > 3 ? { instant: true } : {}); } } else if (!c && m.vehicle && !(m._in > G.time)) { m._in = G.time + 1.5; G.vehicles.exit(m, {}); m.follow?.(p); } }
  /** Somebody who works in a room, or a stand-in when nobody is there yet. */
  staff(room, slot, o) { const r = this.room(room), n = r?.[slot]; if (n && !n.removed && n.able) { n.persist = true; n.loyal = true; const look = castOf(o.name); if (o.name) n.name = o.name; if (look) n.setLook(look); return n; } const q = this.spot(room, slot); return this.spawn({ x: q.x, y: q.y, z: q.z, yaw: q.rot, team: 'staff', ...o }); }
  /** What people around here do about it: 'look', 'film', 'cheer', 'scatter'. */
  crowd(kind = 'look', { x = this.p.x, z = this.p.z, r = 24, n = 9, sec = 6 } = {}) { let k = 0; for (const q of G.ai.people) { if (k >= n) break; if (!q.able || q.unit || q.isPlayer || q.act || q.foe || q.team === 'crew' || q.leadId || hypot(q.x - x, q.z - z) > r) continue; k++; const at = { x, z, y: q.y }; G.after(0.15 + (k % 4) * 0.22, () => { if (!q.able || q.removed || q.act) return; if (kind === 'scatter') { q.flee({ x, z, isPlayer: false }, sec); return; } if (kind === 'film') { q.film(this.p, sec); return; } q.act = { k: 'gawk', t: 0, T: sec, at }; if (kind === 'cheer') q.char?.play(k % 2 ? 'clap' : 'cheer', { upper: true, fade: 0.2 }); }); } return k; }
  /** Wait until the player has pressed something at least once. */
  press(action) { return this._wait(() => G.input.pressed(action)); }
  /**
   * People who should not notice the player. Fills a meter 0..1 and calls onSeen once when it is full.
   * disguised: only close looks and strange behaviour count.
   */
  sneak(watchers, { disguised = () => false, range = 13, onSeen, label = 'Suspicion', ask = null, calm = null } = {}) { // calm(): true while nobody minds, for example while a guest is being served
    let s = 0, done = false, who = null; const off = this.every((dt) => { const p = G.player; if (done || G.unseen) return; let worst = 0; const dis = disguised(), easy = calm?.(); for (const n of easy ? [] : watchers) { if (!n.able || n.removed || n.blind) continue; const d = n.distTo(p); if (d > (dis ? 4.5 : range) || abs(n.y - p.y) > 2) continue; const a = abs(wrapAngle(atan2(p.x - n.x, p.z - n.z) - n.yaw)); if (a > 1.15 && d > 1.4) continue; if (!G.ai.sees(n, p, range)) continue; const odd = p.speed > 3 ? 3.4 : p.sneak ? 2.2 : p.weapon !== 'fists' ? 6 : 0, r = dis ? (odd ? (d < 2 ? 0.28 : 0.1) * odd : d < 2 ? 0.09 : 0.03) : (1.5 - d / range) * (p.sneak ? 0.55 : 1.15) * (d < 4 ? 2 : 1); if (r > worst) { worst = r; who = n; } } s = worst ? min(1, s + worst * dt) : max(0, s - dt * 0.22); if (who && worst && s > 0.35 && !(who._hm > G.time)) { who._hm = G.time + 6; who.eyeing = G.time + 2; who.eyeOn = p; who.say(ask || (dis ? 'You. Are you new?' : 'Is somebody there?'), 2); } hud().meter?.('suspicion', s > 0.02 ? { label, value: s, tone: s > 0.6 ? 'red' : 'warm' } : null); if (s >= 1) { done = true; hud().meter?.('suspicion', null); onSeen?.(who); } }); const stop = () => { off(); hud().meter?.('suspicion', null); }; stop.add = (k) => { s = clamp(s + k, 0, 1); }; return stop;
  }
  /** A bar at the edge of the picture while fn gives a value: fn() → { value, text, tone } or null. Returns its off switch. */
  gauge(id, label, fn) { const off = this.every(() => { const m = fn(); hud().meter?.(id, m ? { label, ...m } : null); }), end = () => { off(); hud().meter?.(id, null); }; this.offs.push(end); return end; }
  /** Small games on top of the picture: safe, drink, dance, wrestle, lockpick. Resolves with their result. */
  async mini(kind, o = {}) { const m = await import('../ui/mini.js'); G.scene2d = true; G.input.enabled = false; try { return await this.with(m.play(kind, o)); } finally { m.close?.(); G.scene2d = false; G.input.enabled = true; } }
  marker(o) { const m = hud().marker(o) || { set() {}, remove() {} }; const w = { remove: () => { m.remove(); const i = this.marks.indexOf(w); if (i >= 0) this.marks.splice(i, 1); }, set: (q) => m.set?.(q) }; this.marks.push(w); return w; }
  get p() { return G.player; }
  get other() { return G.leads?.partner; }
  room(id) { return G.rooms?.byId?.[id] || G.town?.rooms?.[id] || null; }
  /** The house of an invented business, open and furnished. Resolves with its room or null; the house stays open until the mission ends. */
  async open(id) { const b = site[id]?.b; if (b && G.interiors?.open) { await this.with(Promise.race([Promise.resolve().then(() => G.interiors.open(b, { keep: true })), new Promise((r) => setTimeout(r, 9000))])); this.offs.push(() => G.interiors.release?.(b)); } return this.room(id); }
  /** Anchor of a room. As long as the room does not exist: a place in the street before its door, a different one for each name, so that a mission works without it. */
  spot(room, name, i = 0) { const r = this.room(room), a = r?.anchors?.[name], q = Array.isArray(a) ? a[i % max(1, a.length)] : a; if (q) return { ...q, yaw: q.yaw ?? q.rot ?? 0, rot: q.rot ?? q.yaw ?? 0 }; if (name === 'out') return turned(doorAt(room, null, 1.4)); if (r) { const h = hash2(name.length * 31 + name.charCodeAt(0), i * 7 + 3), g = hash2(i * 5 + 1, name.length), u = (h - 0.5) * r.w * 0.6, w = (g - 0.5) * r.d * 0.6, c = cos(r.rot || 0), s = sin(r.rot || 0); return { x: r.x + u * c + w * s, y: r.y, z: r.z - u * s + w * c, yaw: r.rot || 0, rot: r.rot || 0, guess: true }; } if (name === 'entry') return turned(doorAt(room, null, 1.8)); const h = hash2(name.length * 13 + name.charCodeAt(0), i + 5), o = turned(doorAt(room, null, 3.2 + h * 3.4, ((i * 2.1 + h * 9) % 9) - 4.5)); return { ...o, y: ground(o.x, o.z), guess: true }; }
  /** Play as somebody: switches, and keeps the player there. */
  async be(id, o = {}) { if (G.leads.current === id) { G.leads.lock(id); return; } this.p.char?.stop?.(0.1); G.leads.lock(null); for (let i = 0; i < 40 && G.leads.current !== id; i++) { await this.with(G.leads.switchTo(id, o)); if (G.leads.current !== id) await this.wait(0.25); } G.leads.lock(id); }
  /** Police on the player's heels until they have lost them. */
  async lose(level, { max: top = level, text = 'Get out of the searched area', known = null } = {}) { this.law(null); this.hunt(level, { max: top, known }); this.goal(text); await this.until(() => !G.police?.level); if (G.police?.lockdown?.mission) G.police.lockdown = null; await this.wait(0.8); }
  /** The same without waiting: stars, a lid on them, and what the police know. */
  hunt(level, { max: top = level, known = null } = {}) { if (!G.police) return; if (G.police.level < level) G.police.set(level); G.police.lockdown = { max: max(top, level), mission: true }; if (known) Object.assign(G.police.known, known); }
  pay(n, why) { G.economy?.add(n, why); }
  loot(name, value, id = 'loot') { G.economy?.addLoot?.({ id, name, value }); }

  // ---- telling the player what to do ----------------------------------------------------------------------------------------------
  goal(text, o = {}) { hud().objective(text, o); this._goal = text; }
  help(text, sec = 5, id) { hud().help(text, sec, id); }
  /** Go somewhere: marks the place, shows the way, waits until the player is there. q may be a person or a car: then the mark moves with it. mode: 'foot' = and stand on your own feet. */
  async reach(q, r = 6, { text = null, label = '', icon = 'goal', route: way = true, mode = null, until = null, stop = false } = {}) {
    if (text) this.goal(text); const live = !!(q.seats || q.char), y0 = live ? 0 : q.y ?? ground(q.x, q.z), p = G.player, m = this.marker(live ? { ref: q, icon, label, route: way } : { x: q.x, y: y0 + 1.4, z: q.z, icon, label, route: way }); this.to = live ? { get x() { return q.x; }, get y() { return q.y; }, get z() { return q.z; } } : q;
    try { await this._wait(() => (until && until()) || q.removed || (hypot(p.x - q.x, p.z - q.z) < r && abs(p.y - (live ? q.y : y0)) < max(5, r) && (!mode || p.mode === mode) && (!stop || abs((p.vehicle || p).speed) < 2.5))); } finally { this.to = null; m.remove(); }
  }
  /** Until all of them are out of it: knocked out, gone or given up. */
  async down(list) { const p = G.player; await this._wait(() => list.every((n) => { const out = n.removed || n.ko || n.dead || n.act?.k === 'handsup' || (n.act?.k === 'flee' && n.distTo(p) > 35); if (out) { n.quit = true; n.foe = false; if (n.mark) { n.mark.remove(); n.mark = null; } } return out || n.quit; })); }
  async getIn(car, { text = null } = {}) { if (!car) return; if (text) this.goal(text); const m = this.marker({ ref: car, icon: 'car', route: true }); this.to = car; try { await this._wait(() => G.player.vehicle === car || car.dead || car.removed); } finally { m.remove(); this.to = null; } if (car.dead || car.removed) this.fail('The car is gone'); }
  /** An action offered at a place. Waits until the player has done it. */
  async use(q, label, { r = 1.7, text = null, clip = null, sec = 0, icon = 'goal', key = 'use', hold = 0, when = null, until = null } = {}) { if (text) this.goal(text); const y = q.y ?? ground(q.x, q.z); let done = false; this.to = q; const m = this.marker({ x: q.x, y: y + 1.3, z: q.z, icon, route: !G.inside }), it = G.interact.add({ x: q.x, y: y + 1, z: q.z, r, h: max(1.8, r * 0.8), fast: r > 5, key, label, prio: 9, hold, when, act: () => { done = true; } }); try { await this._wait(() => done || until?.()); } finally { G.interact.remove(it); m.remove(); this.to = null; } if (!done) return false; if (clip) { const p = G.player; if (q.rot !== undefined) p.foot.yaw = p.yaw = q.rot; p.busy = sec || 1; p.char?.play(clip, { fade: 0.15 }); } if (sec) await this.wait(sec); return true; }
  /** The first of several things the player does. list: [{ q, label, ... }]. Resolves with its index. */
  async either(list) { let k = -1; const go = list.map((o, i) => this.use(o.q, o.label, { ...o, until: () => k >= 0 || o.until?.() }).then((ok) => { if (ok && k < 0) k = i; })); go.forEach((q) => q.catch(() => {})); await this._wait(() => k >= 0); return k; }
  /** An overhead line while playing. who: a person, or a name for the voice in the ear. Waits until it is said. */
  async say(who, text, sec = 0, mood = 'calm') { const s = (sec || clamp(1.1 + text.length * 0.052, 1.6, 6)) * (G.talkRate || 1), n = typeof who === 'string' ? null : who, name = n ? n.name || '' : who; if (n) { n.talkUntil = G.time + s; if (n.char) n.char.talk = 1; G.audio?.say?.(n, mood, s); if (n.isPlayer) G.after(s, () => { if (n.char) n.char.talk = 0; }); } else G.audio?.say?.({ name, phone: true, sex: sexOf(name), id: name.length }, mood, s); hud().subtitle(name, text, s); await this.wait(s + 0.12); }
  /** A conversation: [who, text, mood?] one after the other. 'me' is the player, 'you' the partner. */
  async talk(lines) { const c = this.cut; for (const l of lines) { if (this.cut && this.cut !== c) return; /* a scene has begun: small talk stops */ const w = l[0] === 'me' ? G.player : l[0] === 'you' ? this.other || G.leads?.other || 'Ida' : l[0]; await this.say(typeof w === 'string' ? w : w, l[1], 0, l[2] || 'calm'); } }
  /** The phone rings and somebody speaks. The game goes on meanwhile. */
  async phone(name, lines) { G.audio?.play('phone_ring', { vol: 0.5 }); G.phone?.ring?.(name); await this.wait(1.3); const foot = G.player.mode === 'foot'; if (foot) G.player.char?.play('phone_call', { upper: true, fade: 0.3, loop: true }); for (const l of lines) await (Array.isArray(l) ? this.say(l[0] === 'me' ? G.player : l[0], l[1]) : this.say(name, l)); if (foot) G.player.char?.stop?.(0.3); G.phone?.hang?.(); }
  text(from, msg) { G.phone?.message?.(from, msg); }
  async choose(list, o) { const i = await this.with(hud().choice(list.map((l) => (typeof l === 'string' ? { label: l } : l)), o || {})); return i ?? 0; }

  // ---- on the road ---------------------------------------------------------------------------------------------------------------------
  /**
   * Drive somewhere. car: the one it has to be, or null for any or none. lines: [who, text] spoken on the way, evenly spread.
   * sec: time limit. stop: has to stand still there. Leaving the car says so; losing it fails when it has to be that one.
   */
  async drive(q, { text = null, car = null, r = 7, sec = 0, lines = [], stop = true, label = '', icon = 'goal', until = null, gone = 'The car is gone', late = 'Too late' } = {}) {
    const p = this.p, y = q.y ?? ground(q.x, q.z), t0 = this.t, d0 = max(60, hypot(q.x - p.x, q.z - p.z)); let there = false, m = null, on = null, near = d0; if (text) this.goal(text); this.to = q;
    if (lines.length) this.aside(async () => { const N = turns(lines); for (let i = 0; i < N.length; i++) { const at = d0 * (1 - (i + 0.35) / (N.length + 0.6)), t = this.t; await this.until(() => there || (this.t - t > 2.2 && near < at) || this.t - t > 26); if (there) return; await this.talk(N[i]); } });
    const mark = (ok) => { m?.remove(); m = ok ? this.marker({ x: q.x, y: y + 1.6, z: q.z, icon, label, route: true }) : this.marker({ ref: car, icon: 'car', route: true }); this.goal(ok ? text || this._goal : 'Get back into the car'); }, line = this._goal; try {
      await this._wait(() => {
        near = min(near, hypot(q.x - p.x, q.z - p.z)); if (car && (car.dead || car.removed)) { this.fail(gone); return false; } const ok = !car || p.vehicle === car; if (ok !== on) { on = ok; text = text || line; mark(ok); } if (sec) { const left = sec - (this.t - t0); hud().timer?.(max(0, left)); if (left <= 0) { this.fail(late); return false; } }
        const o = p.vehicle || p; return until?.() || (ok && hypot(o.x - q.x, o.z - q.z) < r && abs(o.y - y) < 9 && (!stop || abs(o.speed) < 2.4));
      });
    } finally { there = true; m?.remove(); this.to = null; if (sec) hud().timer?.(null); }
  }
  /** Lets a vehicle drive along a lane by itself. Returns the Driver; .done when it is there. */
  auto(car, path, o) { const D = new Driver(car, path, o), off = this.every((dt) => { if (D.off) return; if (D.step(dt) && !car.removed && !D.stop) D.off = true; }); D.end = () => { off(); D.off = true; if (!car.removed) D.halt(); }; this.offs.push(() => { if (!D.off && !car.removed) D.halt(); }); return D; }
  /** Lines spoken along the way of a Driver, evenly spread: [who, text]. */
  banter(D, lines, over = () => false) { if (lines.length) this.aside(async () => { const N = turns(lines); for (let i = 0; i < N.length; i++) { await this.until(() => D.done || over() || D.left < D.path.len * (1 - (i + 0.25) / (N.length + 0.3))); if (D.done || over()) return; await this.talk(N[i]); } }); }
  /**
   * A car gets away along the streets, the player goes after it. It waits a little when the player is far behind and runs when they are close.
   * path: a lane from streets(). lines: [who, text] on the way. Resolves 'end' (it got where it wanted), 'rammed' (hit hard often enough), 'wreck'.
   */
  async chase(car, path, { text = 'Do not lose them', lose = 190, ram = 4, v: k = 1, lost = 'They got away', onRam = null, until = null, icon = 'foe', label = '', lines = [] } = {}) {
    const p = this.p, D = this.auto(car, path, { v: k, stop: true }), m = this.marker({ ref: car, icon, tone: 'red', label }); let hp = car.hp, hits = 0, cool = 0, away_ = 0, res = null, tmr = 0; this.goal(text); this.to = car; this.banter(D, lines, () => !!res);
    const off = this.every((dt) => {
      const gap = hypot(car.x - p.x, car.z - p.z), me = p.vehicle || p; D.v = k * (gap < 14 ? 1.14 : gap < 34 ? 1.02 : gap < 70 ? 0.9 : gap < 110 ? 0.66 : 0.42); cool -= dt;
      if (car.hp < hp - 9 && gap < 9 && me !== p && cool <= 0) { hits++; cool = 1.4; this.crowd('look', { r: 30, sec: 4 }); onRam?.(hits); } hp = car.hp; away_ = gap > lose ? away_ + dt : max(0, away_ - dt * 2); tmr -= dt; if (tmr <= 0) { tmr = 0.2; hud().meter?.('lead', gap > lose * 0.55 ? { label: 'Their lead', value: sat(gap / lose), tone: gap > lose * 0.8 ? 'red' : 'warm' } : null); }
      if (away_ > 5) this.fail(lost);
    });
    try { await this._wait(() => (res = until?.() ? 'until' : car.dead || car.hp < 180 ? 'wreck' : hits >= ram ? 'rammed' : D.done ? 'end' : null)); } finally { off(); hud().meter?.('lead', null); m.remove(); D.end(); this.to = null; } return res;
  }
  /** A car comes after the player along the streets, and straight at them once it is close. v: share of a sensible speed. Returns { gap, end() }. */
  pursue(car, { v: k = 1.05, top = 24 } = {}) {
    const p = this.p; let D = null, t = 0; const P = { car, gap: 0, end: () => { off(); if (!car.removed && car.in) { car.in.throttle = 0; car.in.brake = 1; } } }, off = this.every((dt) => {
      const o = p.vehicle || p, dx = o.x - car.x, dz = o.z - car.z, g = P.gap = hypot(dx, dz), I = car.in; if (car.dead || car.removed || !I) return; car.wake?.(); t -= dt;
      if (g < 24) { D = null; const e = wrapAngle(atan2(dx, dz) - car.yaw), want = min(22, abs(o.speed || 0) + 3.5); if (abs(e) > 2 && g > 7) { I.throttle = 0; I.brake = 1; I.steer = clamp(e * 2, -1, 1); } else { I.hand = 0; I.steer = clamp(-e * 1.9, -1, 1); const dv = (g < 6 && abs(o.speed || 0) < 2 ? 0 : want) - (car.speed || 0); I.throttle = clamp(dv * 0.3, 0, 1); I.brake = dv < -1.5 ? clamp(-dv * 0.25, 0, 1) : 0; } return; }
      if (t <= 0 || !D || D.done) { t = 1.6; const L = streets([[car.x, car.z], [o.x, o.z]], { top }); if (L && L.n > 5) { D = new Driver(car, L, { stop: false }); } } if (D) { D.v = k * (g > 90 ? 1.15 : 1); D.step(dt); } else { I.throttle = 0; I.brake = 1; }
    }); this.offs.push(P.end); return P;
  }
  /** Until the player has got rid of all of them: far metres away for sec seconds, or their cars are wrecks. */
  async shake(list, { far = 130, sec = 4, text = 'Shake them off', timeout = 150 } = {}) { this.goal(text); this.flee = list; let t = 0; const end = this.t + timeout, all = list.map((P) => P), off = this.every((dt) => { t = all.every((P) => P.gap > far || P.car?.dead) ? t + dt : max(0, t - dt); const g = min(...all.map((P) => P.gap)); hud().meter?.('shake', { label: 'Your lead', value: sat(g / far), tone: g < 25 ? 'red' : 'warm' }); }); try { await this._wait(() => t > sec || this.t > end); } finally { off(); hud().meter?.('shake', null); this.flee = null; all.forEach((P) => P.end()); } }
  /** Goes after somebody without being noticed: not closer than near for long, not further than far. Resolves when they are there. */
  async follow(car, path, { text = 'Follow them, not too close', near = 16, far = 150, v: k = 0.62, seenWhy = 'They noticed you', lost = 'You lost them', lines = [] } = {}) {
    const p = this.p, D = this.auto(car, path, { v: k }), m = this.marker({ ref: car, icon: 'goal', tone: 'dark' }); let s = 0, out = 0; this.goal(text); this.to = car; this.banter(D, lines);
    const off = this.every((dt) => { const g = hypot(car.x - p.x, car.z - p.z); D.v = g > far * 0.6 ? k * 0.6 : k; s = clamp(s + (g < near ? (1.4 - g / near) * 0.22 : -0.1) * dt, 0, 1); out = g > far ? out + dt : 0; hud().meter?.('tail', s > 0.03 ? { label: 'Too close', value: s, tone: s > 0.6 ? 'red' : 'warm' } : null); if (s >= 1) this.fail(seenWhy); if (out > 6) this.fail(lost); });
    try { await this._wait(() => D.done || car.dead); } finally { off(); hud().meter?.('tail', null); m.remove(); D.end(); this.to = null; }
  }

  // ---- places and time ----------------------------------------------------------------------------------------------------------------
  /** Puts somebody down close by. For another part of town use bring(). */
  place(q, { who = G.player } = {}) { const y = q.y ?? ground(q.x, q.z), p = who; if (p.mode === 'down') { p.char?.reset?.(); p.downT = 0; } if (p.vehicle) G.vehicles?.exit?.(p, { instant: true }); if (p.mode === 'sit') p.stand?.(); p.script = null; p.mode = 'foot'; p.place(q.x, y, q.z, q.yaw ?? q.rot ?? 0); p._gear?.(); if (p.isPlayer) { G.cam.yaw = p.yaw; G.cam.cut(); G.ai?.crowd?.fill?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); } }
  /** The player (and the partner) somewhere else in town: black, loads the streets there, done. Fades back in unless hold. With car: comes along and they sit in it. */
  async bring(q, { hold = false, car = null, tod = null } = {}) { await this.black(0.5); if (q.x === undefined) return; await this.with(bring(q)); if (tod !== null) this.time(tod); if (car && !car.removed) { putCar(car, q.x, q.z, q.yaw || 0, q.y ?? null); G.vehicles?.enter?.(this.p, car, 0, { instant: true }); const m = this.other; if (m && !m.removed && this._joined) G.vehicles?.enter?.(m, car, 1, { instant: true }); G.cam.yaw = q.yaw || 0; G.cam.cut(); } if (!hold) await this.clear(0.7); }
  async black(sec = 0.6) { await this.with(G.fade(1, sec)); }
  async clear(sec = 0.8) { await this.with(G.fade(0, sec)); }
  /** Only ever forwards, never back. */
  time(h) { if (G.tod < h - 0.01) G.tod = h; else if (G.tod > h + 1.5) { G.tod = h; G.day++; } G.weather?.snap?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); }
  weather(kind, sec = 600) { G.weather?.force?.(kind, sec, false); this._w = true; }
  music(name, k) { this._mus = !!name; G.audio?.music?.set?.(name || 'none', k); }
  crime(kind, heat) { const p = G.player; G.events.emit('crime', { kind, x: p.x, z: p.z, by: p, heat }); }
  /** Police behaviour during the mission: 'off' = they stay away. */
  law(mode) { if (!G.police) return; G.police.off = mode === 'off'; if (mode === 'off' && G.police.level) G.police.clear('mission'); this._law = mode; }

  // ---- scenes ----------------------------------------------------------------------------------------------------------------------------
  async scene(fn) {
    const c = new Cut(this), p = G.player, I = G.input; this.cut = c; hud().letterbox(true); I.enabled = false; p.invuln = 1e6; p.still = true; p.sneak = false; p.focusOn = false; if (p.foot) p.foot.vx = p.foot.vz = 0; try { await fn(c); } finally { this.cut = null; G.cam.stop(); hud().letterbox(false); I.enabled = true; p.still = false; p.invuln = 0.6; if (p.script) { p.script.done?.(false); p.script = null; } p.char?.stop?.(0.25); p.char?.lookAt?.(null); for (const n of this.people) { if (n.char) n.char.talk = 0; } G.cam.yaw = p.yaw; G.cam.offYaw = 0; G.cam.cut(); }
  }
  /** Where a retry starts from. */
  checkpoint(name = '') { this.m._checkpoint(name); }
  end() {
    this.dead = this.dead || new Stop('over', 'end'); this.m.litter.push(...this.props.filter((q) => !q.gone)); this.props = []; for (const w of this.waits) w.rej(this.dead); this.waits.clear(); for (const m of [...this.marks]) m.remove(); for (const o of this.offs) { try { o(); } catch { /* already gone */ } } this.watch.length = 0; const p = G.player;
    for (const n of [...this.people]) { if (n.removed) continue; if (n.distTo(p) > 30 && G.ai.crowd?.hidden?.(n.x, n.y, n.z)) G.ai.remove(n); else { n.persist = false; n.mark?.remove(); n.cat = 'town'; n.leaving = true; if (n.act?.k === 'attack' && this.dead.kind !== 'end') { n.act = null; n.hostileTo = null; } } }
    for (const c of this.cars) { if (c.removed) continue; c.persist = false; if (c !== p.vehicle && hypot(c.x - p.x, c.z - p.z) > 60) G.vehicles?.remove?.(c); }
    hud().objective(null); hud().clearRoute?.(); hud().timer?.(null); hud().meter?.('suspicion', null); if (this._law) G.police.off = false; if (this._mus) G.audio?.music?.set?.('none'); if (this._w) G.weather?.release?.(); if (G.police?.lockdown?.mission) G.police.lockdown = null; if (this._joined && !this.keepPartner) G.leads?.leave?.(); G.scene2d = false;
  }
}
const turned = (q) => ({ ...q, yaw: q.yaw + Math.PI, rot: q.yaw + Math.PI });
const sexOf = (name) => (/^(Gudrun|Ida|Siv|Cecilie|Inspector|Bodil|Radio)/.test(name) ? 'f' : 'm');

/** Camera language for scenes. All of it can be skipped by holding Space. */
export class Cut {
  constructor(d) { this.d = d; this.skip = false; this.hold = 0; }
  update(raw) { const I = G.input; if (I.held.jump || I.held.enter || I.held.attack) { this.hold += raw; if (this.hold > 0.9 && !this.skip) { this.skip = true; G.cam.stop(); hud().subtitle?.('', '', 0); } } else this.hold = max(0, this.hold - raw * 2); hud().skipHint?.(this.skip ? 0 : sat(this.hold / 0.9)); }
  async wait(s) { if (this.skip) return; const end = this.d.t + s; await this.d._wait(() => this.skip || this.d.t >= end); }
  _pt(q, h = 1.55) { if (!q) return null; if (q.isVector3) return q.clone(); if (Array.isArray(q)) return v(q); return new V3(q.x, (q.y ?? ground(q.x, q.z)) + (q.h ?? h), q.z); }
  /** One shot. pos, at: point, person or [x,y,z]; { x, z, h } is h metres above the street. to, atTo: where they move. Resolves at its end. */
  shot({ pos, at, to = null, atTo = null, fov = 38, fovTo = null, time = 3, shake = 0.35, dof = 0, blend = false, track = null, roll = 0, ease }) { if (this.skip) return Promise.resolve(); const A = { pos: this._pt(pos), look: this._pt(at), fov }, B = { pos: to ? this._pt(to) : A.pos.clone(), look: atTo ? this._pt(atTo) : A.look.clone(), fov: fovTo || fov }, s = { from: A, to: B, time, shake, dof, blend, roll, ease }; if (track) s.track = () => this._pt(track, 1.5); this.last = G.cam.play([s]); return this._until(time); }
  async _until(sec) { const end = this.d.t + sec; await this.d._wait(() => this.skip || this.d.t >= end - 0.02); }
  /** Someone's face or body. ang: 0 = straight in front, positive = from their left. */
  on(who, { ang = 0.45, dist = 1.5, h = 1.6, look = 1.55, fov = 34, push = 0.15, drift = 0, time = 3, dof = 1.2, ...o } = {}) { const a = who.yaw + ang, y = who.y, P = (d, g) => { const x = who.x + sin(g) * d, z = who.z + cos(g) * d; return new V3(x, max(y + h, ground(x, z, y + 1) + 0.35), z); }; return this.shot({ pos: P(dist, a), to: P(dist - push, a + drift), at: new V3(who.x, y + look, who.z), fov, time, dof, ...o }); }
  /** Over a's shoulder at b. */
  over(a, b, { side = 1, back = 0.75, out = 0.42, h = 1.72, fov = 36, time = 3, push = 0.08, dof = 1.2, ...o } = {}) { const g = atan2(b.x - a.x, b.z - a.z), sx = sin(g), sz = cos(g), P = (k) => new V3(a.x - sx * k - sz * side * out, a.y + h, a.z - sz * k + sx * side * out); return this.shot({ pos: P(back), to: P(back - push), at: new V3(b.x, b.y + 1.56, b.z), fov, time, dof, ...o }); }
  /** Two people from the side, both in the picture. */
  two(a, b, { side = 1, dist = 3.1, h = 1.5, fov = 34, time = 3, push = 0.25, ...o } = {}) { const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, y = (a.y + b.y) / 2, g = atan2(b.x - a.x, b.z - a.z), w = hypot(b.x - a.x, b.z - a.z) * 0.8, P = (k) => new V3(mx + cos(g) * side * k + sin(g) * 0.5, y + h, mz - sin(g) * side * k + cos(g) * 0.5); return this.shot({ pos: P(dist + w), to: P(dist + w - push), at: new V3(mx, y + 1.32, mz), fov, time, ...o }); }
  /** Beside a moving vehicle for a while, looking at it. q: place of the camera, stays where it is and turns with the car. */
  pass(car, q, { fov = 40, time = 3, ...o } = {}) { return this.shot({ pos: q, at: car, track: { get x() { return car.x; }, get y() { return car.y - 0.6; }, get z() { return car.z; } }, fov, time, ...o }); }
  /** Somebody speaks. cam: options for on(), over: from whose shoulder. */
  async line(who, text, { mood = 'calm', clip = null, cam = null, over = null, sec = 0, look = null } = {}) {
    if (this.skip) return; const s = (sec || clamp(1.2 + text.length * 0.055, 1.7, 7)) * (G.talkRate || 1); if (typeof who === 'string') { hud().subtitle(who, text, s); G.audio?.say?.({ name: who, phone: true, sex: sexOf(who), id: who.length }, mood, s); await this.wait(s); return; } if (clip) who.char?.play(clip, { fade: 0.25 }); if (look && who.char?.lookAt) who.char.lookAt(new V3(look.x, look.y + 1.6, look.z)); if (over) this.over(over, who, { time: s + 0.6, ...(typeof cam === 'object' && cam ? cam : {}) }); else if (cam) this.on(who, { time: s + 0.6, ...(typeof cam === 'object' ? cam : {}) }); if (who.char) who.char.talk = 1; G.audio?.say?.(who, mood, s); hud().subtitle(who.name || '', text, s); await this.wait(s); if (who.char) who.char.talk = 0;
  }
  face(a, b) { const y = atan2(b.x - a.x, b.z - a.z); a.yaw = y; if (a.foot) a.foot.yaw = y; if (a.job?.yaw !== undefined) a.job.yaw = y; }
  /** Let someone walk without waiting for them; put() makes sure they are there when the scene is skipped. */
  walk(who, q, o = {}) { if (this.skip) { this.put(who, q); return Promise.resolve(); } const p = who.goTo(q.x, q.z, o); return Promise.race([p, this.d._wait(() => this.skip).then(() => this.put(who, q))]).catch(() => {}); }
  put(who, q) { const y = q.y ?? ground(q.x, q.z, who.y + 0.8); who.place(q.x, y, q.z, q.yaw ?? q.rot ?? who.yaw); }
  async fade(k, s = 0.5) { if (this.skip) { G.fade(k, 0.12); return; } await this.d.with(G.fade(k, s)); }
}
void landmark;
