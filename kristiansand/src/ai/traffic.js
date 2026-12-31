// The traffic of the city. Who drives where, how many, what happens after a bump, a shot or a carjack.
//   traffic-net.js the street graph as lanes and rules   traffic-sim.js everybody on a lane   traffic-rail.js a vehicle on its lane
//   traffic-drive.js a person at a real wheel (chases, panic, missions)   traffic-park.js parked cars   traffic-bus.js buses and stops
import { G } from '../core/G.js';
import { edgesNear } from '../world/roads.js';
import { clamp, smooth, wrapAngle } from '../core/math.js';
import { arc, lane, at, busy, nearEdge, nearLane, setLights, roundabouts, LOAD } from './traffic-net.js';
import { Sim, Mover } from './traffic-sim.js';
import { mount, unmount } from './traffic-rail.js';
import { drive } from './traffic-drive.js';
import { Parked } from './traffic-park.js';
import { Buses } from './traffic-bus.js';

const R = Math.random, hyp = Math.hypot, abs = Math.abs, pick = (a) => a[Math.floor(R() * a.length)];
/** How many cars are out by hour, 0 to 1. Rush hour at eight and at four. */
export const RUSH = (h) => 0.1 + 0.62 * smooth(5.6, 7.4, h) * (1 - smooth(20, 23.6, h)) + 0.28 * smooth(6.8, 7.8, h) * (1 - smooth(8.8, 10, h)) + 0.28 * smooth(14.6, 15.6, h) * (1 - smooth(16.8, 18, h));
// kind, how common, size class of the simulation, what road it likes: 0 everywhere, 1 big roads, 2 the centre
const MIX = [['lyn', 5, 'car', 0], ['furka', 4, 'car', 0], ['kombi', 2, 'car', 0], ['adler', 2, 'car', 0], ['pickup', 0.8, 'car', 0], ['vento', 0.35, 'car', 0], ['camper', 0.5, 'van', 1], ['van', 1.7, 'van', 0], ['taxi', 1, 'car', 2], ['truck', 0.35, 'truck', 1], ['moped', 0.7, 'moped', 2], ['bike', 1.5, 'bike', 2]];
const SAY = {
  mad: ['Are you blind?', 'That was a red light. Or it should have been.', 'Look at my bumper. Look at it.', 'I have had this car for nine days.', 'You drive like the ferry is leaving.', 'My insurance man is going to cry.', 'Who gave you a licence? The bakery?'],
  mild: ['It is only a scratch. A long one.', 'Do you have a form? I have a form.', 'These things happen. To me, mostly.', 'I was told this street was quiet.'],
  back: ['I am late anyway.', 'I will write you a very polite letter.', 'Next time, use the other lane.'], jump: ['Whoa!', 'Mind the paint!', 'Careful!'], park: ['Finally a space.'],
};
let ids = 1;
class Car { constructor(v, m) { this.id = ids++; this.v = v; this.m = m; this.npc = null; this.st = 'rail'; this.t = 0; this.honk = 0; this.bus = false; this.wantDriver = 0; } }

export class Traffic {
  constructor(ai) {
    this.ai = ai; this.cars = []; this.max = 24; this.sim = new Sim(); this.t = 0; this.near = []; this.nearT = 0; this.ring = []; this.ringT = 0; this.zebras = new Map(); this.park = new Parked(this); this.buses = new Buses(this); this.ms = 0; this.lightN = -1; this.ok = false; this.stats = { km: 0, crashes: 0, out: 0 };
    this.sim.things = (m, far, dt) => this._things(m, far, dt); this.sim.zebra = (z, m, d) => z.on > 0 && d > 0; G.events.on('noise', (e) => this._noise(e)); G.events.on('carjack', (e) => { const c = e.vehicle?.tc; if (c) this._lose(c); }); G.events.on('street:lists', () => { this.park.at = null; });
  }
  get parked() { return this.park.cars; }
  /** For missions: only the moving cars disappear. */
  clear(x = null, z = 0, r = 1e9) { for (const c of [...this.cars]) if (x === null || hyp(c.v.x - x, c.v.z - z) < r) this._drop(c); }

  update(dt) {
    if (!G.vehicles || !G.player || dt <= 0) return; const t0 = performance.now(), p = G.player; if (!this.ok) { this.ok = true; roundabouts(); } if (!G.wanted && G.safety?.update) G.safety.update(p); this._lights(); this.nearT -= dt; if (this.nearT <= 0) { this.nearT = 0.15; this._look(p); } this.sim.clock = G.time; this.sim.step(Math.min(dt, 0.1)); for (let i = this.cars.length - 1; i >= 0; i--) this._car(this.cars[i], dt, p); this.t -= dt; if (this.t <= 0) { this.t = 0.4; this._keep(p); } this.park.update(dt, p); this.buses.update(dt, p); this.tow?.update?.(dt, p); this.ms = this.ms * 0.95 + (performance.now() - t0) * 0.05;
  }
  _lights() { const L = G.street?.signals; if (!L || L.length === this.lightN) return; this.lightN = L.length; setLights(L); }

  // ---- how many and where ----------------------------------------------------------------------------------------------------------------
  _keep(p) {
    const A = this.ai, C = A.crowd, first = C.first || G.time < 3 || this.burst > 0; if (this.burst > 0) this.burst--; if (!this.at || hyp(p.x - this.at.x, p.z - this.at.z) > 300) { if (this.at && hyp(p.x - this.at.x, p.z - this.at.z) > 700) { this.burst = 4; this.park.fresh = 4; } this.at = { x: p.x, z: p.z }; this.ringT = 0; } if ((this.ringT -= 0.4) <= 0) { this.ringT = 1.4; this._ring(p); }
    for (const c of [...this.cars]) { const v = c.v; if (c.st !== 'rail') continue; const d = hyp(v.x - p.x, v.z - p.z), lim = c.m && c.m.arcs[0].v > 18 ? 420 : 320; if (d > lim || (d > 200 && (v.vx * (v.x - p.x) + v.vz * (v.z - p.z)) > 0 && C.hidden(v.x, v.y, v.z, 260)) || (c.m && c.m.stuck > 45 && d > 40 && C.hidden(v.x, v.y, v.z, 160))) this._drop(c); }
    if (A.quiet) return; const want = Math.min(this.max, Math.round(this.weight / 520 * RUSH(G.tod) * A.density + 0.35)); let n = this.cars.length, two = 0; for (const c of this.cars) if (c.v.K.two) two++; for (let i = 0; i < (first ? 24 : 2) && n < want; i++) if (this._spawn(p, first, two)) n++; if (n > want + 6) { const c = this.cars.find((q) => q.st === 'rail' && C.hidden(q.v.x, q.v.y, q.v.z, 150)); if (c) this._drop(c); }
    if (this.buses.list.length < this.buses.max * (G.tod > 5.5 && G.tod < 23.7 ? 1 : 0) && R() < 0.3 && n < this.max) this._spawn(p, first, two, true);
  }
  /** Streets around the player, weighted by how much traffic they carry. */
  _ring(p) { const L = this.ring; L.length = 0; let w = 0; const vx = clamp(p.vx || 0, -30, 30), vz = clamp(p.vz || 0, -30, 30), x = p.x + vx * 4, z = p.z + vz * 4; edgesNear(x, z, 290, (e) => { if (!busy(e) || e.len < 12) return; w += e.len * (LOAD[e.cls] || 0); L.push(w, e); }); this.weight = w; }
  _spawn(p, first, two, bus = false) {
    if (!this.weight) return false; const C = this.ai.crowd, L = this.ring; for (let k = 0; k < 9; k++) {
      const r = R() * this.weight; let lo = 0, hi = L.length / 2 - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m * 2] < r) lo = m + 1; else hi = m; } const e = L[lo * 2 + 1]; if (!e || (bus && (e.cls === 'residential' || e.cls === 'motorway'))) continue; let a = arc(e, e.one || (R() < 0.5 ? 1 : -1)); const l = lane(a, 0); if (l.L < 11) continue; const t = 4 + R() * (l.L - 7), q = at(l, t, _p), d = hyp(q.x - p.x, q.z - p.z), fast = a.v > 18; if (d < (first ? 24 : 85) || d > (fast ? 400 : 300)) continue; if (!first && !C.hidden(q.x, q.y, q.z, fast ? 230 : 165)) continue;
      if (!e.one && d > 60 && ((p.x - q.x) * q.tx + (p.z - q.z) * q.tz) < 0 && R() < 0.65) { a = a.back; const s = lane(a, 0); if (s.L < 11) continue; } // most of them come towards the player, those who leave are never seen
      const s = lane(a, 0), tt = Math.min(s.L - 3, Math.max(4, a === arc(e, e.one || 1) || e.one ? t : s.L - t)), kl = a.n > 1 && R() < 0.35 ? 1 : 0, kind = bus ? ['bus', 1, 'bus'] : this._kind(e, two); if (!kind || !this.sim.free(a, kl, tt, 14 + a.v)) continue; at(lane(a, kl), tt, _p); let hit = false; G.physics.actorsNear(_p.x, _p.z, bus ? 9 : 5, () => { hit = true; }); if (hit) continue; return !!this.launch(kind[0], kind[2], a, kl, tt, bus);
    } return false;
  }
  _kind(e, two) { const big = e.cls === 'motorway' || e.cls === 'trunk' || e.cls === 'primary', mid = hyp(G.player.x + 2650, G.player.z + 780) < 1100, day = G.tod > 6 && G.tod < 22.5, wet = (G.weather?.v?.rain || 0) > 0.4; let sum = 0, b = null; for (const k of MIX) { const small = k[2] === 'bike' || k[2] === 'moped'; if (small && (two >= 5 || !day || wet || !G.vehicles.kinds?.[k[0]]?.two || e.cls === 'motorway' || e.cls === 'trunk' || e.speed > 60)) continue; const w = k[1] * (k[3] === 1 ? (big ? 2.4 : 0.25) : k[3] === 2 ? (mid ? 1.7 : 0.45) : 1); sum += w; if (R() * sum < w) b = k; } return b; }
  /** Puts a vehicle on a lane: for the crowd of cars and for missions. Returns the car record { v, m, npc, st }. */
  launch(kind, type, a, k = 0, t = 4, bus = false) {
    const m = new Mover(type, a, k, t, a.v * 0.7); m.T = { ...m.T }; if (bus) m.next = (q, last) => this.buses.next(q, last); at(lane(a, m.ks[0]), t, _p); const v = G.vehicles.spawn(kind, _p.x, _p.z, Math.atan2(_p.tx, _p.tz), { parked: false, y: _p.y + 0.6, snow: 0, frost: 0 }); if (!v) return null; this.sim.add(m); const c = new Car(v, m); c.bus = bus; m.c = c; v.tc = c; v.crowd = false; mount(v, m, this.sim); m.fell = (why) => this._fell(c, why); v.autoLights?.(); this.cars.push(c); return c;
  }
  /** Out of the world. */
  _drop(c) { const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); const v = c.v; if (c.m) this.stats.km += c.m.km / 1000; if (v.rail) { v.rail.fell = null; unmount(v); } if (c.npc) this._driverOff(c); v.tc = null; if (!v.removed) { for (const n of v.people) if (!n.isPlayer) { v.seats[v.seats.indexOf(n)] = null; n.vehicle = null; this.ai.remove(n); } G.vehicles.remove(v); } }
  /** Out of the traffic, but the vehicle stays where it is. */
  _lose(c) { const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); const v = c.v; if (v.rail) { v.rail.fell = null; unmount(v); } v.tc = null; v.persist = false; v.abandon = G.time; if (c.npc && c.npc.job?.k === 'drive') c.npc.job = null; if (c.npc) { c.npc.persist = false; c.npc = null; } }

  // ---- drivers: only cars that can be looked into have one ------------------------------------------------------------------------------------------
  _driver(c) { if (c.npc || c.v.driver || c.v.removed) return c.npc; const v = c.v, n = this.ai.spawn({ role: v.kind === 'bus' ? 'worker' : v.kind === 'adler' || v.kind === 'vento' ? 'rich' : v.K.two ? 'student' : 'local', x: v.x, y: v.y, z: v.z }); if (!n) return null; n.persist = true; if (!G.vehicles.enter(n, v, 0, { instant: true })) { this.ai.remove(n); return null; } n.job = null; c.npc = n; if (c.m) c.m.npc = n; v.lastDriver = null; return n; }
  _driverOff(c) { const n = c.npc, v = c.v; c.npc = null; if (c.m) c.m.npc = null; if (!n || n.removed) return; if (n.vehicle === v) { const i = v.seats.indexOf(n); if (i >= 0) v.seats[i] = null; if (v.driver === n) v.driver = null; n.vehicle = null; } this.ai.remove(n); }

  // ---- one car, every frame -----------------------------------------------------------------------------------------------------------------
  _car(c, dt, p) {
    const v = c.v, m = c.m; c.t += dt; if (v.removed) { const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); if (c.npc) this._driverOff(c); return; } if (v.driver?.isPlayer) { this._lose(c); return; }
    if (c.st === 'rail') {
      const near = v.K.two ? 105 : 60; if (!c.npc && v.camD < near && (c.wantDriver -= dt) <= 0) { c.wantDriver = 0.4; this._driver(c); } else if (c.npc && v.camD > near * 1.6) this._driverOff(c); if (c.npc && (c.npc.removed || c.npc.dead || c.npc.ko || c.npc.vehicle !== v)) { this._lose(c); return; }
      m.cap = 99; if (G.vehicles.board?.seq?.size) for (const q of G.vehicles.board.seq.values()) if (q.v === v && q.k === 'enter' && !c.bus) m.cap = 0.01; if (G.safe && v.camD < 200 && ((c.sf = (c.sf || 0) - dt) <= 0)) { c.sf = 0.7; c.slow = m.arcs[0].v < 12 && !!G.safe(v.x, v.z); } if (c.slow) m.cap = Math.min(m.cap, 4.2); if (c.scared > 0) { c.scared -= dt; m.eager = 1.5; if (c.scared <= 0) m.eager = 1; }
      if (m.block > 2.4 && G.time > c.honk) { c.honk = G.time + 3.5 + R() * 5; if (v.camD < 90) { G.audio?.play('horn', { x: v.x, y: v.y + 1, z: v.z, rate: v.K.horn || 1, vol: 0.8 }); if (m.blocker?.isPlayer && c.npc && R() < 0.7) c.npc.bark('car'); } } if (m.block > 4.5 && m.blockAt) { const o = m.blockAt; if (o.still) { if (!this.sim.around(m, o.lat, o.D)) m.block = 3; } } if (m.block > 30 && v.camD > 40 && this.ai.crowd.hidden(v.x, v.y, v.z, 90)) this._drop(c); return;
    }
    const n = c.npc, I = v.in; if (v.dead || (n && (n.removed || n.dead || n.ko))) { if (n && !n.removed && n.vehicle === v && v.dead) G.vehicles.exit(n); this._lose(c); return; }
    if (c.st === 'crash') {
      I.throttle = 0; I.brake = v.speed > 0.4 ? 0.9 : 0; I.steer = 0; I.hand = v.speed < 0.6 ? 1 : 0; if (!n) { if (v.camD > 150 && c.t > 2) this._drop(c); else if (!this._driver(c)) this._lose(c); return; } if ((abs(v.speed) < 0.4 && c.t > 1.1) || c.t > 5) this._decide(c, p); return;
    }
    if (c.st === 'out') return this._argue(c, dt, p); if (!n || n.vehicle !== v) { this._lose(c); return; }
    if (c.st === 'free' || c.st === 'panic') { if (n.act && n.act.k !== 'drive') n.act = null; if (!n.job || n.job.k !== 'drive') n.job = { k: 'drive', vehicle: v, target: null, style: c.st === 'panic' ? 'panic' : 'calm', t: 0 }; else n.job.style = c.st === 'panic' ? 'panic' : 'calm'; if (c.st === 'panic' && c.t > c.T) { c.st = 'free'; c.t = 0; } if (c.st === 'free' && (c.look = (c.look || 0) - dt) <= 0) { c.look = 0.35; if (this.rejoin(c)) return; } const lost = n.job.pilot?.lost || 0; if ((c.t > 40 || lost > 9) && v.camD > 30 && this.ai.crowd.hidden(v.x, v.y, v.z, 110)) this._drop(c); else if (lost > 14) { G.vehicles.exit(n); n.persist = false; n.leaving = true; c.npc = null; this._lose(c); } }
  }
  /** Back onto a lane when the car stands or rolls along one. */
  rejoin(c) { const v = c.v, sp = v.speed; if (sp < -0.5 || v.contacts < 3 || hyp(v.vx, v.vz) > 16) return false; const q = nearEdge(v.x, v.z, 9, busy, v.y); if (!q) return false; for (const d of [1, -1]) { const a = arc(q.e, d); if (a.bad) continue; for (let k = 0; k < a.n; k++) { const l = lane(a, k), o = nearLane(l, v.x + Math.sin(v.yaw) * v.K.axles[0], v.z + Math.cos(v.yaw) * v.K.axles[0], _n); if (o.d > 2.2 || o.t < 0.5 || o.t > l.L - 6) continue; at(l, o.t, _p); if (abs(wrapAngle(Math.atan2(_p.tx, _p.tz) - v.yaw)) > 0.4 || abs(_p.y - v.y) > 2) continue; if (!this.sim.free(a, k, o.t, 7)) return false; const m = new Mover(c.m?.type || 'car', a, k, o.t, Math.max(0, sp)); m.T = { ...m.T }; m.lat = o.side; m.npc = c.npc; if (c.bus) m.next = (x, last) => this.buses.next(x, last); if (c.npc) { c.npc.job = null; c.npc.act = null; } this.sim.add(m); m.c = c; c.m = m; mount(v, m, this.sim, false); m.fell = (why) => this._fell(c, why); c.st = 'rail'; c.t = 0; c.slow = false; return true; } } return false; }

  // ---- when something goes wrong -----------------------------------------------------------------------------------------------------------------
  _fell(c, why) { const v = c.v; if (why === 'taken' || v.driver?.isPlayer) { this._lose(c); return; } if (v.removed) return; this.stats.crashes++; c.st = 'crash'; c.t = 0; c.why = why; c.by = v.bumpedBy; c.hard = v.hitV || 0; c.fast = hyp(v.vx, v.vz); v.persist = true; if (!c.npc && v.camD < 160) this._driver(c); if (c.npc) { c.npc.job = null; if (c.hard > 2 && v.camD < 60) c.npc.say?.(pick(SAY.jump)); } }
  _decide(c, p) {
    const v = c.v, n = c.npc, by = c.by && !c.by.removed ? c.by : null, who = by || (hyp(p.x - v.x, p.z - v.z) < 16 ? p : null), temper = n.temper; if (c.why === 'fire') { G.vehicles.exit(n); n.flee?.({ x: v.x, z: v.z }, 10); c.npc = null; n.persist = false; this._lose(c); return; }
    const chase = (G.wanted?.level || 0) > 1 && who?.isPlayer, angry = c.hard > 2.6 || temper === 'hot'; if (who && !chase && angry && temper !== 'coward' && hyp(who.x - v.x, who.z - v.z) < 26 && v.K.enter !== 'walk' && R() < 0.8) { c.st = 'out'; c.t = 0; c.who = who; c.step = 0; c.lines = 1 + (R() * 3 | 0); this.stats.out++; G.vehicles.exit(n); return; }
    if (c.why === 'flat' || v.hp < 300) { G.vehicles.exit(n); n.persist = false; n.leaving = true; c.npc = null; v.abandon = G.time; this._lose(c); return; } if (who?.isPlayer && v.camD < 50) { G.audio?.play('horn', { x: v.x, y: v.y + 1, z: v.z }); n.bark?.(R() < 0.5 ? 'car' : 'hurt'); } if (chase || (temper === 'coward' && c.hard > 2)) { c.st = 'panic'; c.T = 5; } else c.st = 'free'; c.t = 0; v.in.hand = 0;
  }
  /** The driver stands in the road and has opinions. Then the car goes on. */
  _argue(c, dt, p) {
    const v = c.v, n = c.npc, w = c.who; v.in.throttle = v.in.brake = v.in.steer = 0; v.in.hand = 1; if (!n || n.removed) { this._lose(c); return; } if (n.act && ['flee', 'attack', 'cower', 'handsup', 'call'].includes(n.act.k)) { c.busy = (c.busy || 0) + dt; if (c.busy > 25 || n.act.k === 'flee') { n.persist = false; c.npc = null; this._lose(c); } return; } if (n.mode === 'scene' || n.mode === 'ride' && c.step < 2) return; if (!n.able) return; void p;
    if (c.step === 0) { c.step = 1; c.say = G.time + 0.9; } if (c.step === 1) { const d = hyp(w.x - n.x, w.z - n.z); c.talk = (c.talk || 0) + dt; if (d > 2.3 && d < 22) { if (!c.walk || c.walk < G.time) { c.walk = G.time + 0.6; const k = 1.7 / Math.max(d, 0.1); n.goTo(w.x + (n.x - w.x) * k, w.z + (n.z - w.z) * k, { run: d > 6 ? 1 : 0, r: 0.5 }); } } if (d < 6 && G.time > c.say) { c.say = G.time + 3.4 + R(); if (c.lines-- > 0) { n.say(pick(c.hard > 4 || n.temper === 'hot' ? SAY.mad : SAY.mild), 3); n.char?.play?.(pick(['point', 'wave', 'point']), { fade: 0.2, upper: true }); } else c.talk = 99; } if (c.talk > 22 || d > 24) { c.step = 2; if (d < 12) n.say(pick(SAY.back)); n.wait?.(); n.job = null; G.vehicles.enter(n, v, 0); c.t = 0; } return; }
    if (n.vehicle === v) { c.st = 'free'; c.t = 0; v.in.hand = 0; } else if (c.t > 14) { if (this.ai.crowd.hidden(v.x, v.y, v.z, 60)) G.vehicles.enter(n, v, 0, { instant: true }); else if (c.t > 25) { n.persist = false; c.npc = null; this._lose(c); } }
  }
  /** Shots and explosions: those in front leave the car, the others step on it. */
  _noise(e) { if (e.kind !== 'gun' && e.kind !== 'explosion' && e.kind !== 'shot') return; for (const c of [...this.cars]) { const v = c.v, d = hyp(v.x - e.x, v.z - e.z); if (d > 75 || c.st === 'panic' || c.scared > 0) continue; const s = Math.sin(v.yaw), k = Math.cos(v.yaw), ahead = (e.x - v.x) * s + (e.z - v.z) * k > 0; if (c.st === 'rail' && ahead && d < 38 && !c.bus) { G.after?.(0.25 + R() * 0.7, () => { if (c.st !== 'rail' || v.removed || !this._driver(c)) return; const n = c.npc; if (R() < 0.45 && v.speed < 9) { if (v.rail) { v.rail.fell = null; unmount(v); } c.st = 'crash'; v.in.brake = 1; G.after(0.8, () => { if (n.removed || n.vehicle !== v) return; G.vehicles.exit(n); G.after(1.3, () => { if (!n.removed && n.able) n.flee?.(e.by || e, 14); n.persist = false; }); c.npc = null; this._lose(c); }); } else { if (v.rail) { v.rail.fell = null; unmount(v); } c.st = 'panic'; c.t = 0; c.T = 9 + R() * 8; } }); } else if (c.st === 'rail') c.scared = 10 + R() * 8; } }

  // ---- what drivers see ------------------------------------------------------------------------------------------------------------------------------
  /** Everything near the player that is not on rails, and the crossings where somebody wants to walk. */
  _look(p) {
    const L = this.near; L.length = 0; G.physics.actorsNear(p.x, p.z, 95, (a) => { const o = a.ref; if (!o || o.rail || o.removed) return; if (a.type === 'char' && (o.vehicle || o.mode === 'ride' || o.mode === 'scene')) return; if (a.type !== 'char' && a.type !== 'vehicle') return; if (o.K && (o.K.boat || (o.K.air && o.high > 4))) return; L.push(a); });
    for (const [k, q] of Object.entries(G.world?.packs || {})) if (q && !this.zebras.has(k)) this._crossings(k, q); for (const Z of this.zebras.values()) for (const z of Z) { if (abs(z.x - p.x) > 95 || abs(z.z - p.z) > 95) { z.on = 0; continue; } let on = false; for (const a of L) { if (a.type !== 'char') continue; const dx = a.x - z.x, dz = a.z - z.z, al = dx * z.tx + dz * z.tz, la = -dx * z.tz + dz * z.tx; if (abs(al) > 2.8 || abs(la) > z.w / 2 + 2.6) continue; const to = -(a.vx * -z.tz + a.vz * z.tx) * Math.sign(la), inside = abs(la) < z.w / 2 + 0.2; if (inside || to > 0.25) { on = true; break; } if (abs(la) < z.w / 2 + 1.5 && a.ref.isPlayer) { z.wait = (z.wait || 0) + 0.15; if (z.wait > 0.5 && z.wait < 9) { on = true; break; } } } if (!on) { if (z.on <= 0) z.wait = Math.max(0, (z.wait || 0) - 0.05); z.on -= 0.15; } else z.on = 0.7; }
  }
  /** Zebra crossings of a pack, tied to their lanes. They stay known after the pack is gone, like the streets. */
  _crossings(k, p) { const out = []; this.zebras.set(k, out); if (!p.mType) return; const X0 = p.X0 ?? (k % 8) * 2048 - 8192, Z0 = p.Z0 ?? ((k / 8) | 0) * 2048 - 8192; for (let t = 0; t < 64; t++) for (let i = p.mTile[t]; i < p.mTile[t + 1]; i++) { if (p.mType[i] !== 5) continue; const a = p.mStart[i], b = p.mStart[i + 1] - 1, x0 = X0 + (t & 7) * 256, z0 = Z0 + (t >> 3) * 256, x = x0 + (p.mPts[a * 2] + p.mPts[b * 2]) / 200, z = z0 + (p.mPts[a * 2 + 1] + p.mPts[b * 2 + 1]) / 200, q = nearEdge(x, z, 7, busy); if (!q) continue; const e = q.e, o = { x, z, tx: q.tx, tz: q.tz, w: e.w, on: 0, t: 0 }; out.push(o); for (const d of [1, -1]) { const c = arc(e, d); if (c.bad) continue; const u = (d > 0 ? q.s : e.len - q.s) - c.t0; if (u < 0.5) continue; (c.zeb ||= []).push(Object.assign(Object.create(o), { t: u })); } } }
  /** The nearest thing on the way of a mover that is not on rails itself: { gap, v }. */
  _things(m, far) {
    const v = m.veh; if (!v || v.camD > 150 || !this.near.length) return null; const reach = Math.min(far, 9 + m.v * 2.6 + m.v * m.v / 9), C = _c; let n = 0; for (const a of this.near) { if (a.ref === v || a.ref.rail || abs(a.y - v.y) > 3) continue; const dx = a.x - v.x, dz = a.z - v.z, r = reach + v.hl + a.r; if (dx * dx + dz * dz < r * r) C[n++] = a; } if (!n) { if (m.v > 1) m.blocker = null; return null; }
    let D = 0, i = 0, on = m.on, s = m.seg, t = m.t, best = 1e9, bv = 0, who = null, bl = 0, ex = 0, hs = 0; const lat = m.over ? m.overLat : m.lat, hw = m.W / 2 + 0.28; for (let g = 0; g < 40 && D < reach && D < best; g++) {
      at(s, t, _p); const step = Math.min(3, Math.max(0.3, s.L - t)); for (let k = 0; k < n; k++) { const a = C[k], ch = a.type === 'char', dx = a.x - _p.x, dz = a.z - _p.z; let al = dx * _p.tx + dz * _p.tz, side = -dx * _p.tz + dz * _p.tx, rs = 0.38, rl = 0.38; if (!ch) { const c = Math.cos(a.rot), q = Math.sin(a.rot), f = abs(q * _p.tx + c * _p.tz), h = abs(q * -_p.tz + c * _p.tx); rl = a.hz * f + a.hx * h; rs = a.hz * h + a.hx * f; } al -= rl; if (al < -0.6 || al >= step) { if (!(al < 0 && g === 0 && al + 2 * rl > m.front * 0.5)) continue; al = 0; } const vs = (-a.vx * _p.tz + a.vz * _p.tx), soon = Math.min(1.6, (D + al) / Math.max(3, m.v)), s2 = side + vs * soon * 0.8; let inWay = abs(side - lat) < hw + rs; if (!inWay && abs(vs) > 0.3) inWay = abs(s2 - lat) < hw + rs || (side - lat) * (s2 - lat) < 0; if (!inWay) continue; const d = D + al; if (d < best) { best = d; bv = a.vx * _p.tx + a.vz * _p.tz; who = a.ref; bl = side - rs; ex = rl * 2; hs = side; } }
      D += step; t += step; if (t >= s.L - 0.01) { t = 0; if (on) { i++; on = 0; } else { if (i >= m.arcs.length - 1) break; on = 1; } s = m._seg(i, on); }
    } if (!who) return null; const o = _o; o.gap = best - m.front - 0.4; o.v = bv; m.blocker = who; const still = hyp(who.vx || 0, who.vz || 0) < 0.4, B = m.blockAt || (m.blockAt = {}); B.still = still; B.lat = bl - m.W / 2 - 0.55; B.D = best + ex + m.back + m.front + 3;
    if (m.v > 3 && o.gap < m.v * m.v / 13 && !(m.dodge > 0)) { m.dodge = 0.9; m.dodgeLat = clamp(m.lat + (hs > lat ? -1.5 : 1.5), -3, 2.2); if (G.time > (m.c?.honk || 0) && v.camD < 90) { if (m.c) m.c.honk = G.time + 2; G.audio?.play('horn', { x: v.x, y: v.y + 1, z: v.z, vol: 0.9 }); } } return o;
  }

  /** One driver at a real wheel. j = { vehicle, target, style: 'calm' | 'chase' | 'panic', stop, role }. Called by npc.js and by the police. */
  drive(n, j, dt) { const v = j.vehicle, c = v?.tc; if (v?.rail) { if (c && c.npc === n && !j.target) return false; if (c) this._lose(c); } return drive(n, j, dt); }
}
const _p = {}, _n = {}, _o = { gap: 0, v: 0 }, _c = [];
