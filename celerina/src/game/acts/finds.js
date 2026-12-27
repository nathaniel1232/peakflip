// Things to find and beat: twelve jumps with a distance to reach, and twenty cowbells Nonna never stopped looking for.
import { G } from '../../core/G.js';
import { KICKERS, landmark } from '../../world/layout.js';
import { wrapAngle } from '../../core/math.js';
import { front, hud } from '../director.js';
import { Kit } from '../../core/kit.js';

const NAMES = ['The first one', 'The middle one', 'The big one', 'The last one', 'Lift line', 'Summit lip', 'Suvretta corner', 'Trais Fluors', 'Celerina hop', 'Signal meadow', 'Over the road', 'Grischa roll'];
/** A jump counts when you leave from its lip and stay on your feet. */
export class Jumps {
  constructor(acts) { this.acts = acts; this.best = {}; this.total = KICKERS.length; this.air = false; this.k = -1; this.marks = null; this.list = KICKERS.map((k, i) => ({ ...k, i, name: NAMES[i] || `Jump ${i + 1}`, goal: Math.round(k.land + 7) })); }
  get count() { return this.list.filter((j) => (this.best[j.i] || 0) >= j.goal).length; }
  get() { return this.best; } set(v) { this.best = v || {}; }
  update() {
    const p = G.player, b = p.ski, on = p.mode === 'ski' && b.air; if (!this.marks) this.marks = this.list.map((j) => { const x = j.x - Math.sin(j.rot) * j.len, z = j.z - Math.cos(j.rot) * j.len; return hud().marker({ x, y: G.world.heightAt(x, z) + 2, z, icon: 'flag', label: j.name, map: true, quiet: true, small: true }); });
    if (on && !this.air) { this.k = -1; const v = Math.atan2(p.vx, p.vz); for (const j of this.list) if (Math.hypot(j.x - p.x, j.z - p.z) < 6.5 && Math.abs(wrapAngle(v - j.rot)) < 0.75) { this.k = j.i; this.x = p.x; this.z = p.z; break; } }
    else if (!on && this.air && this.k >= 0) { const j = this.list[this.k], ok = p.mode === 'ski' && !b.crashed, m = Math.hypot(p.x - this.x, p.z - this.z); this.k = -1; if (ok && m > 5) this._landed(j, m); } this.air = on;
  }
  _landed(j, m) {
    const was = this.best[j.i] || 0, had = was >= j.goal, r = Math.round(m * 10) / 10; if (r > was) this.best[j.i] = r; if (!had && r >= j.goal) { const n = this.count; G.economy?.add(120, j.name); G.audio?.play('cheer', { vol: 0.6 }); hud().note?.(`${j.name}: ${r} m. ${n} of ${this.total} jumps`, { icon: 'flag', tone: 'good', sec: 5 }); G.events.emit('collected', { kind: 'jump', n }); if (n === this.total) { G.after(3, () => { G.phone?.message?.('Bieri', 'All twelve jumps. Somebody left a pair of park skis here for you. I did not ask who.'); this.acts.places.skis.add('park'); G.economy?.add(2000, 'All twelve jumps'); }); } }
    else if (r > was) hud().note?.(`${j.name}: ${r} m${had ? ', your best' : `. You need ${j.goal}`}`, { icon: 'flag', tone: 'info', sec: 4 });
  }
}

const back = (id, s = 0) => { const l = landmark[id], q = front(id, -(l.d + 3.5), s); return q; };
const WHERE = [() => front('chalet', 5, 8), () => back('hutte'), () => back('pizNair', 4), () => front('corviglia', 16, -22), () => back('church'), () => ({ x: 1400, z: 805 }), () => front('jump', 30, 6), () => back('suvrettahouse', -30), () => back('celbase', 6), () => front('sangian', 12, 10), () => back('signaltop'), () => back('glunahut', 3), () => back('trutz', -4), () => front('paradiso', 13, 9), () => back('marguns', 5), () => ({ x: -1684, z: -916 }), () => ({ x: 2392, z: 372 }), () => front('heliport', 6, 20), () => ({ x: -1322, z: 1004 }), () => back('vollgas', 9)];
/** The nearest place around a point where nothing else stands and the ground is not too steep. */
function clear(q) { const P = {}, N = {}; for (let r = 0; r < 14; r += 1.2) for (let i = 0; i < (r ? 12 : 1); i++) { const a = i / 12 * 6.283 + r, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r, y = G.world.heightAt(x, z); P.x = x; P.y = y; P.z = z; if (Math.abs(G.world.topAt(x, z) - y) < 0.3 && G.world.normalAt(x, z, N).ny > 0.8 && !G.physics.capsule(P, 0.9, 2)) return { x, z, y, yaw: q.yaw || 0 }; } return { x: q.x, z: q.z, y: G.world.heightAt(q.x, q.z), yaw: q.yaw || 0 }; }
const NONNA = { 1: 'You found a bell. That is Bruna. She walked away in 1974. There are twenty.', 5: 'Five. Bruna, Lisa, the fat one, the other Lisa and Heidi. Take something for the bus.', 10: 'Ten bells. You were never this good at school.', 15: 'Fifteen. I have put them on the wall by age.', 20: 'All my cows are home. Come and eat. And bring the thin girl.' };
export class Bells {
  constructor(acts) { this.acts = acts; this.found = new Set(); this.total = WHERE.length; this.live = new Map(); this.t = 0; this.spots = null; }
  get() { return [...this.found]; } set(v) { this.found = new Set(v || []); for (const [i, o] of this.live) if (this.found.has(i)) { G.scene.remove(o.g); this.live.delete(i); } }
  update(dt) {
    const p = G.player; for (const [i, o] of this.live) { o.ring -= dt; o.sw *= Math.exp(-dt * 1.2); o.a += dt * 7; o.bell.rotation.x = Math.sin(o.a) * o.sw; const d = Math.hypot(o.x - p.x, o.z - p.z); if (o.ring < 0 && d < 45) { o.ring = 2.6 + Math.random() * 2.4; o.sw = 0.32; o.a = 0; G.audio?.play('bells', { x: o.x, y: o.y + 1.2, z: o.z, vol: 0.35, rate: 1.1 + (i % 5) * 0.06 }); } if (d < 1.7 && Math.abs(p.y - o.y) < 2.5 && p.able) this._take(i, o); }
    this.t -= dt; if (this.t > 0) return; this.t = 0.8; if (!this.spots) this.spots = WHERE.map((f) => clear(f())); this.spots.forEach((q, i) => { if (this.found.has(i)) return; const d = Math.hypot(q.x - p.x, q.z - p.z), o = this.live.get(i); if (!o && d < 150) this._put(q, i); else if (o && d > 200) { G.scene.remove(o.g); this.live.delete(i); } });
  }
  /** A bell on a leather strap, hung on an old fence post. */
  _put(q, i) {
    if (!this.geo) { const k = new Kit(); k.cyl(0.055, 0.075, 1.5, { y: 0.62, color: 0x6b5238, mat: 'wood', n: 9 }).ball(0.13, { y: 1.4, sy: 0.55, color: 0xf0f4f9, n: 14 }).pipe([[0, 1.16, 0], [0, 1.2, 0.14], [0, 1.17, 0.27]], 0.014, { color: 0x2a2c2e, mat: 'dull', n: 7 }); this.geo = k.build(); const b = new Kit(); b.box(0.05, 0.17, 0.012, { y: -0.075, color: 0x8c2323, mat: 'cloth', r: 0.004 }).turn([[0, -0.15], [0.05, -0.155], [0.08, -0.19], [0.096, -0.29], [0.122, -0.37], [0.114, -0.37], [0.085, -0.28], [0, -0.19]], { color: 0xc49a45, mat: 'metal', n: 26 }).ball(0.024, { y: -0.365, color: 0x5b461d, mat: 'metal', n: 10 }); this.bell = b.build(); }
    const g = this.geo.clone(), bell = this.bell.clone(); bell.position.set(0, 1.165, 0.26); g.add(bell); g.position.set(q.x, G.world.topAt(q.x, q.z), q.z); g.rotation.y = q.yaw; G.scene.add(g); this.live.set(i, { g, bell, x: q.x, y: g.position.y, z: q.z, ring: 1 + Math.random() * 2, sw: 0, a: 0 });
  }
  _take(i, o) {
    this.live.delete(i); this.found.add(i); o.bell.visible = false; const n = this.found.size; G.audio?.play('bells', { vol: 0.9, rate: 0.9 }); G.fx?.burst('snowpuff', o.x, o.y + 1.1, o.z, { size: 0.5 }); hud().note?.(`Cowbell, ${n} of ${this.total}`, { icon: 'bell', tone: 'good', sec: 4 }); G.events.emit('collected', { kind: 'bell', n }); const pay = { 5: 300, 10: 900, 15: 1500, 20: 4000 }[n]; if (NONNA[n]) G.after(3, () => { G.phone?.message?.('Nonna', NONNA[n]); if (pay) G.economy?.add(pay, 'Nonna'); }); if (n === this.total) G.after(5, () => this.acts.places.skis.add('nonna'));
  }
}
