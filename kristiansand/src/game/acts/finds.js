// Things to find and beat: twenty buoys that got lost on land, and ten stunt jumps. Both only exist near the player.
import { G } from '../../core/G.js';
import { Kit } from '../../core/kit.js';
import { SURF } from '../../world/heightfield.js';
import { Thing } from '../story/props-b.js';
import { BUOYS, JUMPS } from './spots.js';

const hyp = Math.hypot, sin = Math.sin, cos = Math.cos, top = (x, z) => G.world.topAt(x, z, G.world.baseAt(x, z) + 1.5), PAY = 150, ALL = 5000, JUMP = 400;

/** A buoy lying on its side, with a bit of rope. */
class Lost extends Thing {
  constructor(x, z, i) { super(null, x, top(x, z), z, i * 1.7); const k = new Kit(); k.turn([[0, -0.36], [0.2, -0.34], [0.33, -0.16], [0.35, 0.04], [0.28, 0.24], [0.12, 0.38], [0.06, 0.46], [0, 0.47]], { n: 22, x: 0, y: 0.32, rx: 1.35, rz: 0.2, color: i % 3 ? 0xe2571c : 0xd8232a, mat: 'satin' }).ring(0.352, 0.02, { y: 0.32, rx: 1.35 + Math.PI / 2, rz: 0.2, color: 0xf3f1ea, mat: 'satin', n: 26 }).ring(0.05, 0.016, { x: 0.03, y: 0.42, z: 0.5, color: 0x23272b, mat: 'dull', n: 12 }).pipe([[0.03, 0.4, 0.52], [0.1, 0.03, 0.75], [0.35, 0.02, 0.95], [0.2, 0.02, 1.2], [-0.2, 0.02, 1.15]], 0.014, { color: 0x3f7fb0, mat: 'dull', seg: 26 }); this.group.add(k.build()); }
}
export class Bells {
  constructor(acts) { this.acts = acts; this.spots = BUOYS.map(([name, x, z]) => ({ name, x, z })); this.total = BUOYS.length; this.found = new Set(); this.live = new Map(); this.t = 0; }
  get() { return [...this.found]; }
  set(v) { this.found = new Set(v || []); for (const i of [...this.live.keys()]) this._off(i); }
  _off(i) { const o = this.live.get(i); if (!o) return; o.thing.remove(); G.interact.remove(o.item); this.live.delete(i); }
  pick(i) {
    if (this.found.has(i)) return; this.found.add(i); this._off(i); const n = this.found.size; G.audio?.play('buoy', { vol: 0.6 }); G.economy.add(PAY, 'Lost buoy'); if (n === this.total) G.economy.add(ALL, 'All the buoys'); G.hud?.note?.(n === this.total ? 'That was the last lost buoy' : `Lost buoy ${n} of ${this.total}`, { icon: 'buoy' }); G.events.emit('collected', { kind: 'buoy', n, total: this.total });
  }
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.6; const p = G.player;
    this.spots.forEach((s, i) => { const d = hyp(s.x - p.x, s.z - p.z), o = this.live.get(i); if (o && (d > 230 || this.found.has(i))) this._off(i); else if (!o && d < 170 && !this.found.has(i)) { const y = top(s.x, s.z); this.live.set(i, { thing: new Lost(s.x, s.z, i), item: G.interact.add({ x: s.x, y: y + 0.5, z: s.z, r: 2, h: 2, key: 'use', prio: 3, label: 'Pick up the buoy', act: (q) => { q?.char?.play?.('pickup', { fade: 0.1 }); this.pick(i); } }) }); } });
  }
}

const LEN = 11, UP = 1.9, WIDE = 5.4;
/** A ramp of planks on beams. x, z is the lip, it rises towards the way of the jump. */
class Ramp extends Thing {
  constructor([, x, z, yaw]) {
    const s = sin(yaw), c = cos(yaw), y0 = top(x - s * LEN, z - c * LEN), y1 = Math.max(top(x, z), y0) + UP; super(null, x, y0, z, yaw); const h = y1 - y0, a = Math.atan2(h, LEN), L = hyp(h, LEN), k = new Kit(), n = 24;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.box(WIDE, 0.05, L / n - 0.02, { y: h * t - 0.025, z: -LEN * (1 - t), rx: -a, color: [0xa98a5e, 0x9c7d53, 0xb39468][(i * 7) % 3], mat: 'wood' }); } for (const e of [-1, 0, 1]) k.box(0.12, 0.16, L, { x: e * (WIDE / 2 - 0.2), y: h / 2 - 0.13, z: -LEN / 2, rx: -a, color: 0x7d6240, mat: 'wood' });
    for (const t of [0.35, 0.68, 0.985]) for (const e of [-1, 1]) k.box(0.12, h * t, 0.12, { x: e * (WIDE / 2 - 0.2), y: h * t / 2 - 0.08, z: -LEN * (1 - t), color: 0x7d6240, mat: 'wood' }); k.box(WIDE, 0.07, 0.12, { y: h * 0.5, z: -0.12, rz: Math.atan2(h * 0.7, WIDE), color: 0x7d6240, mat: 'wood' });
    for (let i = 0; i < 6; i++) k.box(WIDE / 6 - 0.01, 0.34, 0.03, { x: (i - 2.5) * WIDE / 6, y: h - 0.22, z: 0.03, color: i % 2 ? 0xf3f1ea : 0xd8232a, mat: 'satin' }); this.group.add(k.build());
    this.ramp([0, -LEN, 0], [0, 0, h], WIDE, { surface: SURF.WOOD }); this.box(0, -0.35, h * 0.42, WIDE / 2, h * 0.4, 0.12, { tag: 'wall' });
  }
}
export class Jumps {
  constructor(acts) { this.acts = acts; this.spots = JUMPS.map(([name, x, z, yaw, goal]) => ({ name, x, z, yaw, goal })); this.total = JUMPS.length; this.best = {}; this.live = new Map(); this.t = 0; this.fly = null; }
  get count() { return this.spots.filter((s, i) => (this.best[i] || 0) >= s.goal).length; }
  get() { return this.best; } set(v) { this.best = v || {}; }
  _land(m) {
    const { i } = this.fly, s = this.spots[i]; this.fly = null; if (m < 6) return; const had = (this.best[i] || 0) >= s.goal, better = m > (this.best[i] || 0); if (better) this.best[i] = Math.round(m * 10) / 10; const ok = m >= s.goal; G.hud?.note?.(`${s.name}: ${m.toFixed(1)} m${ok ? '' : `, ${s.goal} m needed`}`, { icon: 'flag', tone: ok ? 'good' : '' }); if (ok && !had) { G.economy.add(JUMP, `Jump, ${s.name}`); G.audio?.play('cheer', { vol: 0.5 }); G.events.emit('collected', { kind: 'jump', n: this.count, total: this.total }); }
  }
  update(dt) {
    const p = G.player, v = p.vehicle, f = this.fly; if (f) { f.t += dt; const m = hyp(f.v.x - f.x, f.v.z - f.z); if (p.vehicle !== f.v || f.v.dead || f.t > 6) this.fly = null; else if (m > 4.5 && f.v.contacts >= 2) this._land(m); } // before that the back wheels are still on the planks
    if (v && !this.fly && !v.K.boat && !v.K.air && v.speed > 7) for (const [i, o] of this.live) { const s = this.spots[i], dx = v.x - s.x, dz = v.z - s.z, a = dx * sin(s.yaw) + dz * cos(s.yaw), e = Math.abs(dx * cos(s.yaw) - dz * sin(s.yaw)); if (o.a !== undefined && o.a < 0 && a >= 0 && a < 6 && e < WIDE / 2 + 0.6 && v.y > o.thing.y + UP * 0.5) this.fly = { i, v, x: s.x, z: s.z, t: 0 }; o.a = a; }
    this.t -= dt; if (this.t > 0) return; this.t = 0.7; this.spots.forEach((s, i) => { const d = hyp(s.x - p.x, s.z - p.z), o = this.live.get(i); if (o && d > 380) { o.thing.remove(); this.live.delete(i); } else if (!o && d < 300) { G.nature?.clear?.({ x: s.x, z: s.z, r: 9 }); this.live.set(i, { thing: new Ramp(JUMPS[i]) }); } });
  }
}
