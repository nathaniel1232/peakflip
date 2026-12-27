// The people of the valley: spawning them, what they witness, and what they decide to do about it.
import { randomLook } from '../chars/looks.js';
import { G } from '../core/G.js';
import { Npc, randomTemper } from './npc.js';
import { Crowd } from './crowd.js';
import { Traffic } from './traffic.js';
import { line } from './lines.js';
import { clamp, sat, wrapAngle } from '../core/math.js';

const R = Math.random;
// how bad it is, how far it is noticed, how frightening it is, stars it is worth once reported
const CRIME = {
  snowball: { bad: 0.05, r: 30, fear: 0, heat: 0 }, bump: { bad: 0.05, r: 8, fear: 0, heat: 0 }, drunk: { bad: 0.05, r: 20, fear: 0, heat: 0 }, reckless: { bad: 0.3, r: 55, fear: 0.12, heat: 0.35 }, brawl: { bad: 0.28, r: 35, fear: 0.2, heat: 0.5 }, assault: { bad: 0.55, r: 50, fear: 0.38, heat: 1 }, vandalism: { bad: 0.3, r: 45, fear: 0.1, heat: 0.5 }, trespass: { bad: 0.2, r: 20, fear: 0, heat: 0.4 },
  theft_ski: { bad: 0.4, r: 32, fear: 0, heat: 0.7 }, theft_car: { bad: 0.6, r: 55, fear: 0.3, heat: 1.1 }, robbery: { bad: 0.85, r: 45, fear: 0.7, heat: 2 }, hit_run: { bad: 0.8, r: 70, fear: 0.6, heat: 1.6 }, shooting: { bad: 0.9, r: 120, fear: 0.9, heat: 2 }, murder: { bad: 1, r: 90, fear: 1, heat: 3 }, evasion: { bad: 0.4, r: 1, fear: 0, heat: 0.5 }, explosion: { bad: 1, r: 220, fear: 1, heat: 3 },
};
export { CRIME };

export class AI {
  constructor() {
    this.people = []; this.density = 1; this.tokens = new Map(); this.crowd = new Crowd(this); this.traffic = new Traffic(this); this.recent = []; this.quiet = false; const E = G.events;
    E.on('hit', (e) => this._hit(e)); E.on('ko', (e) => this._down(e, false)); E.on('death', (e) => this._down(e, true)); E.on('noise', (e) => this._noise(e)); E.on('bump', (e) => this._bump(e)); E.on('snowball', (e) => this._snowball(e)); E.on('crime', (e) => this.crime(e)); E.on('trick', (e) => { if (e.points > 350) this._cheer('ski_nice', 0.35, 32); }); E.on('closecall', (e) => { if (e.kind === 'person') this._cheer('ski_pass', 0.5, 9); }); E.on('calling', (e) => { this.onCalling?.(e.npc); });
  }
  spawn(o = {}) { const n = new Npc({ ...o, look: o.look || G.ai.look(o.role || 'local') }); this.people.push(n); if (o.job) { n.job = { t: 0, ...o.job }; } return n; }
  look(role) { return randomLook(Math.random, role); }
  remove(n) { const i = this.people.indexOf(n); if (i >= 0) this.people.splice(i, 1); this.release(n); if (n.vehicle && n.vehicle.crowd) { G.vehicles?.remove?.(n.vehicle); n.vehicle = null; } n.remove(); }
  clear(x, z, r) { for (let i = this.people.length - 1; i >= 0; i--) { const n = this.people[i]; if (!n.persist && Math.hypot(n.x - x, n.z - z) < r) this.remove(n); } }

  update(dt) {
    this.crowd.update(dt); this.traffic.update(dt); for (let i = this.people.length - 1; i >= 0; i--) { const n = this.people[i]; if (n.removed) { this.people.splice(i, 1); continue; } if (n.unit) continue; n.update(dt); } this._separate(); for (let i = this.recent.length - 1; i >= 0; i--) if (G.time - this.recent[i].t > 40) this.recent.splice(i, 1);
  }
  /** Bodies do not walk through each other. */
  _separate() { for (const n of this.people) { if (n.lod > 1 || n.mode !== 'foot' || n.speed < 0.05) continue; G.physics.actorsNear(n.x, n.z, 0.45, (a) => { if (a.ref === n || a.type !== 'char' || a.ref.isPlayer || a.ref.mode !== 'foot') return; const dx = n.x - a.x, dz = n.z - a.z, d = Math.hypot(dx, dz) || 0.01; if (d < 0.6) { const k = (0.6 - d) * 0.25; n.foot.x += (dx / d) * k; n.foot.z += (dz / d) * k; } }); } }

  // ---- who may hit now: at most two attackers per victim, the others wait their turn ----------------------------------------------
  token(n, T) { let s = this.tokens.get(T); if (!s) this.tokens.set(T, s = new Set()); for (const m of s) if (m.removed || m.act?.k !== 'attack' || m.act.target !== T || m.ko || m.dead || m.mode === 'down' && m.downT > 1 || m.distTo(T) > 7) s.delete(m); if (s.has(n)) { if (R() < 0.0016) s.delete(n); return true; } if (s.size < (T.isPlayer ? 2 : 1)) { s.add(n); return true; } return false; }
  release(n) { for (const s of this.tokens.values()) s.delete(n); if (n.guard) n.guard = false; }
  sees(a, b, range = 70) { const d = Math.hypot(b.x - a.x, b.z - a.z); if (d > range) return false; return G.physics.clearLine(a.x, a.y + 1.6, a.z, b.x, b.y + (b.mode === 'down' ? 0.5 : 1.4), b.z, a); }

  // ---- things that happen ------------------------------------------------------------------------------------------------------------
  _hit(e) {
    const t = e.target, by = e.by; if (!by || by === t) return; if (t.isPlayer) { t.lastBy = by; return; } if (!(t instanceof Npc)) return; if (by.isPlayer && (t.loyal || t === by.friend)) { t.hp += e.amount * 0.8; if (!(t._fh > G.time)) { t._fh = G.time + 2.5; t.bark('friend_hit'); } return; } t.offender = by; t.fear = Math.min(1, t.fear + 0.25 + e.amount * 0.012); t.anger = Math.min(1, t.anger + 0.35); const own = t.hostileTo === by && t.act?.k === 'attack', first = !own; if (e.type === 'snowball') return; if (e.type === 'prank') { if (by.isPlayer) this.crime({ kind: 'reckless', x: t.x, z: t.z, by, victim: t, heat: 0.12 }); return; } if (first) { t.hates = by; const kind = e.type === 'ski' ? 'reckless' : e.type === 'vehicle' ? 'hit_run' : e.type === 'bullet' ? 'shooting' : 'assault'; if (by.isPlayer || by.role === 'thug') this.crime({ kind, x: t.x, z: t.z, by, victim: t, heat: CRIME[kind].heat }); } else if (by.isPlayer && !t.team) this.crime({ kind: 'brawl', x: t.x, z: t.z, by, victim: t, heat: CRIME.brawl.heat * 0.5 }); if (first && !t.dead && !t.ko) this._respond(t, by, e); this._friends(t, by);
  }
  /** The person who was hit decides: hit back, shout, give up or run. */
  _respond(t, by, e) {
    if (t.unit || t.team === 'police') { return; } if (t.act?.k === 'call') { t._drop(); } if (t.persist && t.job?.k === 'attack') return; const strong = e.type === 'bullet' || e.type === 'explosion' || by.W?.gun, r = R(), T = t.temper; G.after(0.35 + R() * 0.35, () => {
      if (t.removed || t.dead || t.ko || t.act?.k === 'attack') return; if (t.quit) { t.bark('scared'); t.flee(by, 14); return; } if (e.type === 'ski' && T !== 'hot') { t.bark('ski_hit'); if (T === 'coward' || r < 0.35) t.call(this._crimeOf('reckless', by, t)); return; } if (strong) { t.bark('gun'); if (r < 0.4) t.cower(5 + R() * 6); else t.flee(by, 14); t.crimeSeen = this._crimeOf('shooting', by, t); return; }
      if (T === 'hero' || T === 'hot' || (T === 'normal' && r < 0.42)) { t.bark('fight'); t.attack(by); } else if (T === 'coward' || r < 0.7) { t.bark('scared'); t.flee(by, 9); t.act.then = () => t.call(this._crimeOf('assault', by, t)); } else { t.bark('hurt'); t.call(this._crimeOf('assault', by, t)); }
    });
  }
  _friends(t, by) { if (!t.group && !t.team) return; for (const n of this.people) if (n !== t && n.able && !n.act && ((t.group && n.group === t.group) || (t.team && n.team === t.team)) && n.distTo(t) < 16) { const team = !!t.team; if (team || n.temper === 'hot' || n.temper === 'hero' || R() < 0.3) G.after(0.4 + R() * 0.8, () => { if (n.able && !n.act) { if (R() < 0.4) n.bark('fight'); n.attack(by); } }); } }
  _crimeOf(kind, by, victim) { return { kind, x: victim ? victim.x : by.x, z: victim ? victim.z : by.z, by, victim, heat: CRIME[kind].heat }; }
  _down(e, dead) { const t = e.target, by = e.by; if (t.isPlayer) return; this.release(t); if (t instanceof Npc) { t._drop(); t.act = null; t.hostileTo = null; t._finish(false); } if (by && by.isPlayer) { by.stats.ko++; this.crime({ kind: dead ? 'murder' : t.hostileTo === by ? 'brawl' : 'assault', x: t.x, z: t.z, by, victim: t, heat: dead ? 3 : 1 }); } }
  _noise(e) { for (const n of this.people) { if (!n.able || n.unit || n.team || n.act?.k === 'attack') continue; const d = Math.hypot(n.x - e.x, n.z - e.z); if (d > e.r) continue; if (e.kind === 'bottle') { if (!n.act) { n.act = { k: 'gawk', t: 0, T: 3, at: { x: e.x, z: e.z } }; } continue; } const f = 0.95 - (d / e.r) * 0.75; n.fear = Math.min(1, n.fear + f); if (n.fear < 0.45 || n.act?.k === 'flee' || n.act?.k === 'cower' || n.act?.k === 'call') continue; G.after(0.15 + R() * 0.5, () => { if (!n.able || n.removed) return; const by = e.by || { x: e.x, z: e.z, isPlayer: false }; if (n.mode === 'sit') this._leaveSeat(n); if (d < 26 && R() < 0.35) n.cower(4 + R() * 5); else { if (R() < 0.35) n.bark('gun'); n.flee(by, 12 + R() * 6); if (e.by && e.by.team !== 'police' && e.by.role !== 'soldier' && R() < 0.4 && this.callers() < 2) n.act.then = () => { if (this.callers() < 2) n.call(this._crimeOf('shooting', e.by, null)); else n.act.then = null; }; } }); } }
  _leaveSeat(n) { if (n.mode !== 'sit') return; n.mode = 'foot'; const s = n.seatRef; n.seatRef = null; if (s) s.taken = null; const a = n.yaw; n.place(n.x + Math.sin(a) * 0.7, n.y, n.z + Math.cos(a) * 0.7, a); n.foot.reset(n.x, n.z, a, G.world.topAt(n.x, n.z, n.y + 0.2, 0.5)); if (n.job?.k === 'sit') n.job = null; }
  _bump(e) { const n = e.target; if (!(n instanceof Npc) || n.unit || !n.able || n.act?.k === 'attack' || n.friend === e.by) return; n.bumps++; n.anger += 0.12; n.eyeing = G.time + 2; n.eyeOn = e.by; if (n.bumps >= 4 && (n.temper === 'hot' || n.temper === 'hero') && !n.act) { n.bark('taunt_hot'); G.after(0.9, () => n.able && n.attack(e.by)); } else n.bark(n.bumps >= 3 ? 'bump_again' : 'bump'); }
  _snowball(e) { const n = e.target; if (!(n instanceof Npc) || n.unit || !n.able) return; n.bumps++; n.eyeing = G.time + 4; n.eyeOn = G.player; if (n.team) return; if (!n.act) { if (n.bumps > 2 && (n.temper === 'hot' || n.temper === 'hero')) { n.bark('taunt_hot'); n.attack(G.player); } else { n.bark('snowball'); if (n.bumps < 5 && R() < 0.6 && !n.onSkis && n.mode === 'foot') this._throwBack(n, G.player); } } }
  _throwBack(n, p) { G.after(1.1 + R(), () => { if (!n.able || n.distTo(p) > 24 || n.mode !== 'foot') return; n.act = { k: 'gawk', t: 0, T: 1.6, at: p }; n.char?.play('throw_snow', { fade: 0.1 }); G.after(0.32, () => { const dx = p.x + p.vx * 0.35 - n.x, dz = p.z + p.vz * 0.35 - n.z, d = Math.hypot(dx, dz), t = d / 18, dy = p.y + 1.3 - n.y - 1.6 + 4.9 * t * t, l = Math.hypot(dx, dy, dz); G.combat.throwAt(n, 'snowball', n.x, n.y + 1.65, n.z, dx / l + (R() - 0.5) * 0.06, dy / l, dz / l + (R() - 0.5) * 0.06, 18); }); }); }
  _cheer(key, p, r) { const P = G.player; for (const n of this.people) if (n.able && !n.act && n.distTo(P) < r && R() < p) { G.after(0.3 + R() * 0.6, () => { n.bark(key); if (key === 'ski_nice' && !n.onSkis) n.char?.play('clap', { upper: true, fade: 0.2 }); }); return; } }

  // ---- crimes and witnesses ----------------------------------------------------------------------------------------------------------
  /** c = { kind, x, z, by, victim, heat }. Whoever saw it makes up their mind; nobody else ever finds out. */
  crime(c) {
    const C = CRIME[c.kind]; if (!C || !c.by) return; c.heat ??= C.heat; const by = c.by, k = this.recent.find((q) => q.kind === c.kind && q.by === by && G.time - q.t < 3 && Math.hypot(q.x - c.x, q.z - c.z) < 25); if (k) { k.t = G.time; return; } const rec = { ...c, t: G.time, y: by.y }; this.recent.push(rec); if (!by.isPlayer) return; if (C.bad < 0.1) return; let rays = 14;
    for (const n of this.people) {
      if (!n.able || n.friend === by || n === by || n.team === 'crew') continue; const dx = c.x - n.x, dz = c.z - n.z, d = Math.hypot(dx, dz); if (d > C.r || Math.abs(n.y - by.y) > 40) continue; const an = Math.abs(wrapAngle(Math.atan2(dx, dz) - n.yaw)), hear = d < 9; if (!hear && (an > 1.6 || rays-- <= 0 || !this.sees(n, { x: c.x, y: by.y, z: c.z, mode: by.mode }, C.r))) continue; if (n.team === 'police') { G.police?.see?.(rec, n); continue; } if (n === c.victim || n.unit) continue; this._witness(n, rec, C, d);
    }
  }
  _witness(n, c, C, d) {
    n.fear = Math.min(1, n.fear + C.fear * (1 - (d / C.r) * 0.6)); n.crimeSeen = c; const a = n.act?.k; if (a && a !== 'film' && a !== 'gawk') return; if (n.team) { if (n.team === 'staff' && C.bad > 0.4 && (n.temper === 'hero' || R() < 0.25)) n.attack(c.by); return; } const by = c.by, r = R(), T = n.temper, bad = C.bad; G.after(0.35 + R() * 0.9, () => {
      if (!n.able || n.removed) return; const cur = n.act?.k; if (cur && cur !== 'film' && cur !== 'gawk') return; if (n.mode === 'sit' && (n.fear > 0.5 || bad > 0.5)) this._leaveSeat(n); if (n.onSkis && n.speed > 4) { if (r < 0.3) n.bark('scared'); if (bad > 0.5 && r < 0.4) { n.act = { k: 'flee', from: by, t: 0, T: 5, then: () => n.call(c) }; } return; }
      if (n.fear > 0.62) { if (T === 'coward' || r < 0.3) { n.bark('scared'); n.cower(4 + R() * 6); if (r < 0.6) G.after(5, () => { if (n.able && n.act?.k === 'cower') n.call(c); }); } else { if (r < 0.65) n.bark('scared'); n.flee(by, 10); n.act.then = () => { if (this.callers() < 2) n.call(c); else n.act.then = null; }; } return; }
      const callP = bad * { calm: 0.8, normal: 0.62, hot: 0.25, coward: 0.75, hero: 0.35 }[T] * (this.callers() > 1 ? 0.25 : 1); if (T === 'hero' && bad > 0.35 && r < 0.4 && c.victim) { n.bark('taunt_hot'); n.attack(by); } else if (r < callP) n.call(c); else if (r < callP + 0.3) { n.film(by, 6 + R() * 7); if (R() < 0.6) n.bark('film'); } else { n.act = { k: 'gawk', t: 0, T: 4 + R() * 4, at: by }; if (R() < 0.3) n.char?.play(['point', 'shrug', 'cheer'][Math.floor(R() * 3)], { upper: true, fade: 0.2 }); }
      if (c.victim && R() < 0.35 && (T === 'calm' || T === 'normal')) G.after(9, () => { if (n.able && !n.act && c.victim.ko && !c.victim.removed) n.help(c.victim); });
    });
  }
  callers() { let k = 0; for (const n of this.people) if (n.act?.k === 'call') k++; return k; }

  // ---- talking to people ---------------------------------------------------------------------------------------------------------------
  /** What you can do with the person you are facing. */
  options(p, n) {
    const o = this._opt || (this._opt = []); o.length = 0; if (!n || !n.able || n.unit) return o; const armed = p.weapon !== 'fists' && p.weapon !== 'snowball'; if (n.act?.k === 'attack') { return o; } if (n.act?.k === 'call' || n.act?.k === 'film') { o.push(['use', 'Calm them down', 'calm'], ['talk', `Pay 100 fr.`, 'bribe'], ['reload', 'Take the phone', 'phone']); return o; } if (n.act?.k === 'handsup') { o.push(['use', 'Take their money', 'rob']); return o; } if (n.act) return o; if (armed) { o.push(['use', 'Rob', 'rob'], ['talk', 'Taunt', 'taunt']); return o; } o.push(['use', 'Greet', 'greet'], ['talk', 'Taunt', 'taunt']); if (n.hasSkis && !n.onSkis) o.push(['reload', 'Take their skis', 'skis']); return o;
  }
  social(p, n, act) {
    if (!n || !n.able) return; const T = n.temper; p.faceTo?.(n.x, n.z, 0.1, 30); n.eyeing = G.time + 4; n.eyeOn = p; if (act === 'greet') { p.char?.play('wave', { upper: true, fade: 0.15 }); G.after(0.7, () => { n.bark(p.drunk > 0.45 ? 'drunk' : n._met ? 'hello_back' : n.role === 'rich' ? 'hello_rich' : 'hello'); if (R() < 0.5) n.char?.play('wave', { upper: true, fade: 0.2 }); n._met = true; n.anger = 0; n.bumps = 0; }); }
    else if (act === 'taunt') { p.char?.play(R() < 0.5 ? 'point' : 'shrug', { upper: true, fade: 0.15 }); n.anger += 0.4; G.after(0.8, () => { if (!n.able) return; if (T === 'hot' || (T === 'hero' && n.anger > 0.7) || n.anger > 1.1) { n.bark('taunt_hot'); G.after(0.9, () => { if (n.able) { n.attack(p); n.started = true; } }); } else if (T === 'coward') { n.bark('taunt_coward'); n.flee(p, 5); } else { n.bark('taunt_normal'); n.char?.play('talk_angry', { fade: 0.2 }); } }); }
    else if (act === 'calm') { p.char?.play('talk_a', { upper: true, fade: 0.2 }); G.after(0.9, () => { if (!n.able) return; if (R() < { calm: 0.85, normal: 0.6, hot: 0.25, coward: 0.4, hero: 0.3 }[T] - n.fear * 0.3) { n.bark('calmed'); n._calm(); n.fear = n.anger = 0; n.crimeSeen = null; } else n.bark('not_calmed'); }); } else if (act === 'bribe') { if (!G.economy?.spend?.(100, 'Silence')) return; G.audio?.play('cash', n._at()); n.bark('bribed'); n._calm(); n.fear = n.anger = 0; n.crimeSeen = null; }
    else if (act === 'phone') { p.char?.play('steal_grab', { upper: true, fade: 0.08 }); G.audio?.play('slap', n._at()); G.after(0.25, () => { if (!n.able) return; n.calling = 0; n.char?.hold(null, 'R'); n.char?.stop(0.1); const c = n.crimeSeen; n.crimeSeen = null; n.phoneless = true; if (T === 'hot' || T === 'hero') { n.bark('fight'); n.attack(p); } else { n.bark('scared'); n.flee(p, 10); } G.economy?.addLoot?.({ id: 'phone', name: 'Phone', value: 90 }); void c; }); this.crime({ kind: 'brawl', x: n.x, z: n.z, by: p, victim: n }); }
    else if (act === 'skis') { n.hasSkis = false; n._gear(); p.char?.play('steal_grab', { upper: true }); G.economy?.addLoot?.({ id: 'skis', name: n.role === 'rich' ? 'Designer skis' : 'Pair of skis', value: n.role === 'rich' ? 420 : 130 }); G.events.emit('stole', { what: 'skis', from: n }); this.crime({ kind: 'theft_ski', x: n.x, z: n.z, by: p, victim: n }); G.after(0.6, () => { if (!n.able) return; if (T === 'hot' || T === 'hero' || R() < 0.3) { n.say('Those are my skis.'); n.attack(p); } else { n.say('Hey. Thief.'); n.call(this._crimeOf('theft_ski', p, n)); } }); }
    else if (act === 'rob') { if (n.robbed) { n.say('You already have it all.'); return; } if (T === 'hero' && !p.W.gun && R() < 0.6) { n.bark('rob_no'); n.attack(p); return; } if (n.act?.k !== 'handsup') { n.bark('rob'); n.surrender(8); n.crimeSeen = this._crimeOf('robbery', p, n); this.crime({ kind: 'robbery', x: n.x, z: n.z, by: p, victim: n, heat: 1.5 }); return; } n.robbed = true; p.char?.play('steal_grab', { fade: 0.1 }); G.economy?.add?.(n.cash, 'Wallet'); G.audio?.play('cash_in', n._at()); n.cash = 0; n.act.T = n.act.t + 0.8; }
  }
}
void clamp; void sat; void randomTemper; void line;
