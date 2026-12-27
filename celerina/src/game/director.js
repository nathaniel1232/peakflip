// What a mission is written with: people, cars, places, conversations, scenes, and waiting for things to happen.
// Everything a mission creates is remembered here and cleaned up when it ends, however it ends.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { landmark, nearestPiste } from '../world/layout.js';
import { clamp, sat, wrapAngle, hash2 } from '../core/math.js';
import { PLAN, hostOf, toWorld, opening } from '../world/rooms.js';
import { CAST } from './story/cast.js';
import { Prop } from './props.js';

const V3 = THREE.Vector3, v = (a) => (a.isVector3 ? a.clone() : new V3(a[0], a[1], a[2]));
export class Stop extends Error { constructor(why, kind = 'fail') { super(why); this.why = why; this.kind = kind; } }
// A part that is called off leaves promises nobody waits for any more. That is no mistake, so it is not reported as one.
if (typeof addEventListener === 'function') addEventListener('unhandledrejection', (e) => { if (e.reason instanceof Stop) e.preventDefault(); });
const NOHUD = new Proxy({}, { get: (_, k) => (k === 'choice' ? () => Promise.resolve(0) : k === 'marker' ? () => ({ set() {}, remove() {} }) : (...a) => new Promise((r) => (k === 'subtitle' ? G.after(Math.min(a[2] || 2, 3), r) : r()))) });
export const hud = () => G.hud || NOHUD;
/** In front of a landmark: d metres out, s metres to its left. */
export const front = (id, d = 7, s = 0) => { const l = landmark[id], y = l.rot, x = l.x + Math.sin(y) * (l.d / 2 + d) + Math.cos(y) * s, z = l.z + Math.cos(y) * (l.d / 2 + d) - Math.sin(y) * s; return { x, z, yaw: y }; };
const plan = Object.fromEntries(PLAN.map((p) => [p.id, p]));
/** In front of a door of a room, out metres outside (negative = inside), side metres to the left when looking at the door from inside. yaw looks at the door. */
export const doorAt = (room, id, out = 1.6, side = 0) => { const P = plan[room], h = hostOf(P), o = P.doors.find((q) => q.id === id) || P.doors[0], q = opening(P, o), s = Math.sin(q.yaw), c = Math.cos(q.yaw), w = toWorld(h, q.u + s * (out + 0.4) + c * side, q.v + c * (out + 0.4) - s * side); return { x: w.x, z: w.z, yaw: h.rot + q.yaw + Math.PI }; };
/** A point on a piste: s metres from the top, off metres to the right of the middle. */
export const onPiste = (p, s, off = 0) => { const a = p.path.at(s, {}); return { x: a.x - a.tz * off, z: a.z + a.tx * off, yaw: Math.atan2(a.tx, a.tz) }; };

export class Director {
  constructor(m, def) { this.m = m; this.def = def; this.waits = new Set(); this.watch = []; this.people = []; this.cars = []; this.marks = []; this.offs = []; this.timers = []; this.props = []; this.dead = null; this.score = {}; this.t = 0; this.S = {}; }

  // ---- waiting ------------------------------------------------------------------------------------------------------------
  _wait(test) { if (this.dead) { const q = Promise.reject(this.dead); q.catch(() => {}); return q; } const q = new Promise((res, rej) => { this.waits.add({ test, res, rej }); }); q.catch(() => {}); return q; }
  wait(sec) { const end = this.t + sec; return this._wait(() => this.t >= end); }
  /** Until fn returns something true. Gives that value back. With timeout: resolves null when time is up. */
  until(fn, { timeout = Infinity } = {}) { const end = this.t + timeout; return this._wait(() => fn() || (this.t >= end ? { none: true } : false)).then((r) => (r?.none ? null : r)); }
  /** Lets other promises (walks, subtitles) run without outliving the mission. */
  with(p) { let done = false, val; p.then((r) => { val = r; done = true; }, () => { done = true; }); return this._wait(() => done && { val }).then((r) => r.val); }
  all(...l) { return Promise.all(l); }
  update(dt) {
    this.t += dt; for (const q of this.props) if (q.light && !q.gone) q.update(dt); if (this.dead) return; for (const w of this.watch) { const r = w.fn(dt); if (r) { this.fail(typeof r === 'string' ? r : w.why); return; } } for (const w of [...this.waits]) { let r; try { r = w.test(); } catch (e) { console.error('mission', e); r = true; } if (r) { this.waits.delete(w); w.res(r); } }
  }
  /** Mission lost when fn is true. Returns a function that takes the rule away again. */
  failIf(fn, why) { const w = { fn, why }; this.watch.push(w); return () => { const i = this.watch.indexOf(w); if (i >= 0) this.watch.splice(i, 1); }; }
  every(fn) { const w = { fn: (dt) => { fn(dt); return false; } }; this.watch.push(w); return () => { const i = this.watch.indexOf(w); if (i >= 0) this.watch.splice(i, 1); }; }
  fail(why, kind = 'fail') { if (this.dead) return; this.dead = new Stop(why, kind); for (const w of this.waits) w.rej(this.dead); this.waits.clear(); }
  on(ev, fn) { const off = G.events.on(ev, fn); this.offs.push(off || (() => G.events.off?.(ev, fn))); return off; }
  event(ev, test = () => true) { let hit = null; this.on(ev, (e) => { if (!hit && test(e)) hit = e || true; }); return this._wait(() => hit); }

  // ---- people and things ------------------------------------------------------------------------------------------------------
  /** o: role, name, look, x, z, y, yaw, skis, onSkis, hp, temper, weapon, team ... */
  spawn(o) { const n = G.ai.spawn({ persist: true, temper: 'normal', ...(CAST[o.name] ? { look: CAST[o.name] } : {}), ...o }); n.persist = true; n.mission = true; if (o.team === 'staff') n.loyal = true; this.people.push(n); return n; }
  foes(list) { return list.map((o) => { const n = this.spawn({ role: 'thug', team: 'foe', temper: 'hero', hp: 80, strength: 0.85, ...o }); n.foe = true; n.mark = this.marker({ ref: n, icon: 'foe', tone: 'red', small: true }); return n; }); }
  car(kind, x, z, yaw, o = {}) { const c = G.vehicles?.spawn?.(kind, x, z, yaw, { ...o }); if (c) { c.persist = true; this.cars.push(c); } return c || null; }
  /** A thing in the world. Goes away by itself after the mission, when nobody looks. */
  prop(kind, x, z, o = {}) { const q = new Prop(kind, x, z, o); this.props.push(q); return q; }
  keep(x) { const i = this.people.indexOf(x), j = this.cars.indexOf(x); if (i >= 0) { this.people.splice(i, 1); x.persist = false; } if (j >= 0) { this.cars.splice(j, 1); x.persist = false; } }
  remove(n) { const i = this.people.indexOf(n); if (i >= 0) this.people.splice(i, 1); n.mark?.remove(); G.ai.remove(n); }
  /** The other lead joins and follows. scripted: does nothing on their own. */
  join(q = {}, { follow = true, scripted = false } = {}) { const n = G.leads.join({ ...q, follow }); n.scripted = scripted; if (!follow) n.job = null; this._joined = true; return n; }
  /** Somebody who works in a room, or a stand-in when nobody is there yet. */
  staff(room, slot, o) { const r = this.room(room), n = r?.[slot]; if (n && !n.removed && n.able) { n.persist = true; n.loyal = true; if (o.name) { n.name = o.name; if (CAST[o.name]) n.setLook(CAST[o.name]); } return n; } const q = this.spot(room, slot); return this.spawn({ x: q.x, y: q.y, z: q.z, yaw: q.rot, team: 'staff', ...o }); }
  /** Wait until the player has pressed something at least once. */
  press(action) { return this._wait(() => G.input.pressed(action)); }
  /**
   * People who should not notice the player. Fills S.suspicion 0..1 and calls onSeen once when it is full.
   * disguised: only close looks and strange behaviour count.
   */
  sneak(watchers, { disguised = () => false, range = 13, onSeen, label = 'Suspicion' } = {}) {
    let s = 0, done = false, who = null; const off = this.every((dt) => { const p = G.player; if (done || G.unseen) return; let worst = 0; for (const n of watchers) { if (!n.able || n.removed) continue; const d = n.distTo(p), dis = disguised(); if (d > (dis ? 4.5 : range) || Math.abs(n.y - p.y) > 2) continue; const a = Math.abs(wrapAngle(Math.atan2(p.x - n.x, p.z - n.z) - n.yaw)); if (a > 1.15 && d > 1.4) continue; if (!G.ai.sees(n, p, range)) continue; let r = dis ? (d < 2 ? 0.28 : 0.1) * (p.speed > 3 ? 3.4 : p.sneak ? 2.2 : p.weapon !== 'fists' ? 6 : 1) : (1.5 - d / range) * (p.sneak ? 0.55 : 1.15) * (d < 4 ? 2 : 1); if (r > worst) { worst = r; who = n; } } s = worst ? Math.min(1, s + worst * dt) : Math.max(0, s - dt * 0.22); if (who && worst && s > 0.35 && !(who._hm > G.time)) { who._hm = G.time + 6; who.eyeing = G.time + 2; who.eyeOn = p; who.say(disguised() ? 'You. Are you new?' : 'Is somebody there?', 2); } hud().meter?.('suspicion', s > 0.02 ? { label, value: s, tone: s > 0.6 ? 'red' : 'warm' } : null); if (s >= 1) { done = true; hud().meter?.('suspicion', null); onSeen?.(who); } }); return () => { off(); hud().meter?.('suspicion', null); };
  }
  /** Small games on top of the picture: safe, drink, dance, wrestle, lockpick. Resolves with their result. */
  async mini(kind, o = {}) { const m = await import('../ui/mini.js'); G.scene2d = true; G.input.enabled = false; try { return await this.with(m.play(kind, o)); } finally { m.close?.(); G.scene2d = false; G.input.enabled = true; } }
  marker(o) { const m = hud().marker(o) || { set() {}, remove() {} }; const w = { remove: () => { m.remove(); const i = this.marks.indexOf(w); if (i >= 0) this.marks.splice(i, 1); }, set: (q) => m.set?.(q) }; this.marks.push(w); return w; }
  get p() { return G.player; }
  get other() { return G.leads?.partner; }
  room(id) { return G.town?.rooms?.[id] || null; }
  /** Anchor of a room with a sensible place outside when the room does not exist. */
  spot(room, name, i = 0) { const r = this.room(room), a = r?.anchors?.[name], q = Array.isArray(a) ? a[i % a.length] : a; if (q) return q; const P = plan[room]; let f; if (P && name === 'out') f = doorAt(room, null, 1.4); else if (P && (name === 'entry' || name === 'backdoor')) { const o = P.doors.find((e) => (name === 'entry' ? e.side === 'front' : e.side === 'back')) || P.doors[0]; f = doorAt(room, o.id, -1.4); f.yaw += name === 'entry' ? 0 : Math.PI; } else if (P) { let k = i * 7 + 1; for (const c of name) k += c.charCodeAt(0); const w = toWorld(hostOf(P), P.u + (hash2(k, 3) - 0.5) * (P.w - 3), P.v + (hash2(k, 9) - 0.5) * (P.d - 3)); f = { x: w.x, z: w.z, yaw: w.rot }; } else f = { x: G.player.x + 3, z: G.player.z + 3, yaw: 0 }; return { x: f.x, z: f.z, y: G.world.topAt(f.x, f.z), rot: f.yaw, missing: true }; }
  /** Play as somebody: switches, and keeps the player there. */
  async be(id, o = {}) { if (G.leads.current === id) return; const p = G.player; p.char?.stop?.(0.1); G.leads.lock(null); await this.with(G.leads.switchTo(id, o)); G.leads.lock(id); }
  /** Police on the player's heels until they have lost them. */
  async lose(level, { max = level, text = 'Get away from the searched area', known = null } = {}) { this.law(null); if (G.police) { if (G.police.level < level) G.police.set(level); G.police.lockdown = { max: Math.max(max, level), mission: true }; if (known) Object.assign(G.police.known, known); } this.goal(text); await this.until(() => !G.police?.level); if (G.police?.lockdown?.mission) G.police.lockdown = null; await this.wait(0.8); }
  pay(n, why) { G.economy?.add(n, why); }
  loot(name, value, id = 'loot') { G.economy?.addLoot({ id, name, value }); }

  // ---- telling the player what to do ----------------------------------------------------------------------------------------------
  goal(text, o = {}) { hud().objective(text, o); this._goal = text; }
  help(text, sec = 5, id) { hud().help(text, sec, id); }
  /** Go somewhere: marks the place, shows the way, waits until the player is there. */
  async reach(q, r = 6, { text = null, label = '', icon = 'goal', route = true, mode = null, until = null, stop = false } = {}) { if (text) this.goal(text); const y = q.y ?? G.world.topAt(q.x, q.z), m = this.marker({ x: q.x, y: y + 1.4, z: q.z, icon, label, route }), p = G.player; this.to = q; await this._wait(() => (until && until()) || (Math.hypot(p.x - q.x, p.z - q.z) < r && Math.abs(p.y - y) < Math.max(5, r) && (!mode || p.mode === mode) && (!stop || p.speed < 2))); this.to = null; m.remove(); }
  /** Until all of them are out of it: knocked out, gone or given up. */
  async down(list) { const p = G.player; await this._wait(() => list.every((n) => { const out = n.removed || n.ko || n.dead || n.act?.k === 'handsup' || (n.act?.k === 'flee' && n.distTo(p) > 35); if (out) { n.quit = true; n.foe = false; if (n.mark) { n.mark.remove(); n.mark = null; } } return out || n.quit; })); }
  async getIn(car, { text = null } = {}) { if (!car) return; if (text) this.goal(text); const m = this.marker({ ref: car, icon: 'car', route: true }); await this._wait(() => G.player.vehicle === car || car.dead); m.remove(); if (car.dead) this.fail('The vehicle is gone'); }
  /** An action offered at a place. Waits until the player has done it. */
  async use(q, label, { r = 1.7, text = null, clip = null, sec = 0, icon = 'goal', key = 'use', hold = 0, when = null } = {}) { if (text) this.goal(text); const y = q.y ?? G.world.topAt(q.x, q.z); let done = false; const m = this.marker({ x: q.x, y: y + 1.3, z: q.z, icon, route: !G.inside }); const it = G.interact.add({ x: q.x, y: y + 1, z: q.z, r, h: Math.max(1.8, r * 0.8), fast: r > 5, key, label, prio: 9, hold, when, act: () => { done = true; } }); try { await this._wait(() => done); } finally { G.interact.remove(it); m.remove(); } if (clip) { const p = G.player; if (q.rot !== undefined) p.foot.yaw = p.yaw = q.rot; p.busy = sec || 1; p.char?.play(clip, { fade: 0.15 }); } if (sec) await this.wait(sec); }
  /** An overhead line while playing. who: a person, or a name for the voice in the ear. Waits until it is said. */
  async say(who, text, sec = 0, mood = 'calm') { const s = (sec || clamp(1.1 + text.length * 0.052, 1.6, 6)) * (G.talkRate || 1), n = typeof who === 'string' ? null : who, name = n ? n.name || '' : who; if (n) { n.talkUntil = G.time + s; if (n.char) n.char.talk = 1; G.audio?.say?.(n, mood, s); if (n.isPlayer) G.after(s, () => { if (n.char) n.char.talk = 0; }); } else G.audio?.say?.({ name, phone: true, sex: 'f', id: name.length }, mood, s); hud().subtitle(name, text, s); await this.wait(s + 0.12); }
  /** A conversation: [who, text, mood?] one after the other. */
  async talk(lines) { for (const l of lines) await this.say(l[0], l[1], 0, l[2] || 'calm'); }
  /** The phone rings and somebody speaks. The game goes on meanwhile. */
  async phone(name, lines) { G.audio?.play('phone_ring', { vol: 0.5 }); G.phone?.ring?.(name); await this.wait(1.3); if (G.player.mode === 'foot') G.player.char?.play('phone_call', { upper: true, fade: 0.3, loop: true }); for (const l of lines) await (Array.isArray(l) ? this.say(l[0] === 'me' ? G.player : l[0], l[1]) : this.say(name, l)); G.player.char?.stop?.(0.3); G.phone?.hang?.(); }
  text(from, msg) { G.phone?.message?.(from, msg); }
  async choose(list, o) { const i = await this.with(hud().choice(list.map((l) => ({ label: l })), o || {})); return i ?? 0; }

  // ---- places and time ----------------------------------------------------------------------------------------------------------------
  place(q, { skis = null, who = G.player } = {}) { const y = q.y ?? G.world.topAt(q.x, q.z), p = who; if (p.mode === 'down') { p.char?.reset?.(); p.downT = 0; } if (p.vehicle) G.vehicles?.exit?.(p, { instant: true }); p.script = null; p.mode = 'foot'; p.place(q.x, y, q.z, q.yaw ?? q.rot ?? 0); if (skis) { p.hasSkis = true; p.toSkis(true); } p._gear?.(); if (p.isPlayer) { G.cam.cut(); G.ai?.crowd?.fill?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); } }
  async black(sec = 0.6) { await this.with(G.fade(1, sec)); }
  async clear(sec = 0.8) { await this.with(G.fade(0, sec)); }
  /** Only ever forwards, never back. */
  time(h) { if (G.tod < h - 0.01) G.tod = h; else if (G.tod > h + 1.5) { G.tod = h; G.day++; } G.weather?.snap?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); }
  weather(kind, sec = 600) { G.weather?.force?.(kind, sec, false); this._w = true; }
  music(name) { this._mus = !!name; G.audio?.music?.set?.(name || 'none'); }
  crime(kind, heat) { const p = G.player; G.events.emit('crime', { kind, x: p.x, z: p.z, by: p, heat }); }
  /** Police behaviour during the mission: 'off' = they stay away. */
  law(mode) { if (!G.police) return; G.police.off = mode === 'off'; if (mode === 'off' && G.police.level) G.police.clear('mission'); this._law = mode; }

  // ---- scenes ----------------------------------------------------------------------------------------------------------------------------
  async scene(fn) {
    const c = new Cut(this), p = G.player, I = G.input; this.cut = c; hud().letterbox(true); I.enabled = false; p.invuln = 1e6; p.still = true; p.sneak = false; p.focusOn = false; p.foot.vx = p.foot.vz = 0; if (G.ai) this._q = G.ai.quiet; try { await fn(c); } finally { this.cut = null; G.cam.stop(); hud().letterbox(false); I.enabled = true; p.still = false; p.invuln = 0.6; if (p.script) { p.script.done?.(false); p.script = null; } p.char?.stop?.(0.25); p.char?.lookAt?.(null); for (const n of this.people) { if (n.char) n.char.talk = 0; } G.cam.yaw = p.yaw; G.cam.offYaw = 0; G.cam.cut(); }
  }
  /** Where a retry starts from. */
  checkpoint(name = '') { this.m._checkpoint(name); }
  end() { this.dead = this.dead || new Stop('over', 'end'); this.m.litter.push(...this.props.filter((q) => !q.gone)); this.props = []; for (const w of this.waits) w.rej(this.dead); this.waits.clear(); for (const m of [...this.marks]) m.remove(); for (const o of this.offs) { try { o(); } catch { /* already gone */ } } this.watch.length = 0; for (const n of [...this.people]) { if (n.removed) continue; const p = G.player; if (n.distTo(p) > 30 && G.ai.crowd.hidden(n.x, n.y, n.z)) G.ai.remove(n); else { n.persist = false; n.mark?.remove(); n.cat = 'town'; n.leaving = true; if (n.act?.k === 'attack' && this.dead.kind !== 'end') { n.act = null; n.hostileTo = null; } } } for (const c of this.cars) { c.persist = false; if (c !== G.player.vehicle && Math.hypot(c.x - G.player.x, c.z - G.player.z) > 60) G.vehicles?.remove?.(c); } hud().objective(null); hud().clearRoute?.(); hud().timer?.(null); if (this._law) G.police.off = false; if (this._mus) G.audio?.music?.set?.('none'); if (this._w) G.weather?.release?.(); if (G.police?.lockdown?.mission) G.police.lockdown = null; hud().meter?.('suspicion', null); if (this._joined && !this.keepPartner) G.leads?.leave?.(); G.scene2d = false; }
}

/** Camera language for scenes. All of it can be skipped by holding Space. */
export class Cut {
  constructor(d) { this.d = d; this.skip = false; this.hold = 0; this.actors = new Set(); }
  update(raw) { const I = G.input; if (I.held.jump || I.held.enter || I.held.attack) { this.hold += raw; if (this.hold > 0.9 && !this.skip) { this.skip = true; G.cam.stop(); hud().subtitle?.('', '', 0); } } else this.hold = Math.max(0, this.hold - raw * 2); hud().skipHint?.(this.skip ? 0 : sat(this.hold / 0.9)); }
  async wait(s) { if (this.skip) return; const end = this.d.t + s; await this.d._wait(() => this.skip || this.d.t >= end); }
  _pt(q, h = 1.55) { if (!q) return null; if (q.isVector3) return q.clone(); if (Array.isArray(q)) return v(q); return new V3(q.x, (q.y ?? G.world.topAt(q.x, q.z)) + h, q.z); }
  /** One shot. pos, at: point, person or [x,y,z]; to, atTo: where they move. Resolves at its end. */
  shot({ pos, at, to = null, atTo = null, fov = 38, fovTo = null, time = 3, shake = 0.35, dof = 0, blend = false, track = null, roll = 0, ease }) { if (this.skip) return Promise.resolve(); const A = { pos: this._pt(pos), look: this._pt(at), fov }, B = { pos: to ? this._pt(to) : A.pos.clone(), look: atTo ? this._pt(atTo) : A.look.clone(), fov: fovTo || fov }, s = { from: A, to: B, time, shake, dof, blend, roll, ease }; if (track) s.track = () => this._pt(track, 1.5); this.last = G.cam.play([s]); this.holdAfter = s; return this._until(time); }
  async _until(sec) { const end = this.d.t + sec; await this.d._wait(() => this.skip || this.d.t >= end - 0.02); }
  /** Someone's face or body. ang: 0 = straight in front, positive = from their left. */
  on(who, { ang = 0.45, dist = 1.5, h = 1.6, look = 1.55, fov = 34, push = 0.15, drift = 0, time = 3, dof = 1.2, ...o } = {}) { const a = who.yaw + ang, y = who.y, P = (d, g) => new V3(who.x + Math.sin(g) * d, Math.max(y + h, G.world.topAt(who.x + Math.sin(g) * d, who.z + Math.cos(g) * d, y + h) + 0.35), who.z + Math.cos(g) * d); return this.shot({ pos: P(dist, a), to: P(dist - push, a + drift), at: new V3(who.x, y + look, who.z), fov, time, dof, ...o }); }
  /** Over a's shoulder at b. */
  over(a, b, { side = 1, back = 0.75, out = 0.42, h = 1.72, fov = 36, time = 3, push = 0.08, dof = 1.2, ...o } = {}) { const g = Math.atan2(b.x - a.x, b.z - a.z), sx = Math.sin(g), sz = Math.cos(g), P = (k) => new V3(a.x - sx * k - sz * side * out, a.y + h, a.z - sz * k + sx * side * out); return this.shot({ pos: P(back), to: P(back - push), at: new V3(b.x, b.y + 1.56, b.z), fov, time, dof, ...o }); }
  /** Somebody speaks. cam: options for on(), or 'over' with from. */
  async line(who, text, { mood = 'calm', clip = null, cam = null, over = null, sec = 0, look = null } = {}) {
    if (this.skip) return; const s = (sec || clamp(1.2 + text.length * 0.055, 1.7, 7)) * (G.talkRate || 1); if (typeof who === 'string') { hud().subtitle(who, text, s); G.audio?.say?.({ name: who, phone: true, sex: 'm', id: who.length }, mood, s); await this.wait(s); return; } if (clip) who.char?.play(clip, { fade: 0.25 }); if (look && who.char?.lookAt) who.char.lookAt(new V3(look.x, look.y + 1.6, look.z)); if (over) this.over(over, who, { time: s + 0.6, ...(typeof cam === 'object' && cam ? cam : {}) }); else if (cam) this.on(who, { time: s + 0.6, ...(typeof cam === 'object' ? cam : {}) }); if (who.char) who.char.talk = 1; G.audio?.say?.(who, mood, s); hud().subtitle(who.name || '', text, s); await this.wait(s); if (who.char) who.char.talk = 0;
  }
  face(a, b) { const y = Math.atan2(b.x - a.x, b.z - a.z); a.yaw = y; if (a.foot) a.foot.yaw = y; }
  /** Let someone walk without waiting for them; put() makes sure they are there when the scene is skipped. */
  walk(who, q, o = {}) { if (this.skip) { this.put(who, q); return Promise.resolve(); } const p = who.goTo(q.x, q.z, o); return Promise.race([p, this.d._wait(() => this.skip).then(() => this.put(who, q))]); }
  put(who, q) { const y = q.y ?? G.world.topAt(q.x, q.z, who.y + 0.5, 1); who.place(q.x, y, q.z, q.yaw ?? q.rot ?? who.yaw); }
  async fade(k, s = 0.5) { if (this.skip) { G.fade(k, 0.12); return; } await this.d.with(G.fade(k, s)); }
}
void wrapAngle; void nearestPiste;
