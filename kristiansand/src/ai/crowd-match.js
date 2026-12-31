// Football at Justvikbanen. Weekdays from five to eight: training, attack against defence on the goal in the north east. Saturday at two: a match.
// The ball is the real one of the pitch (G.justvik.ball), so the player can take it, join in or stand at the rail with a waffle.
// u runs along the pitch (Just attacks +u), v across, both in metres from the middle. Nobody here can be hurt: see person.js.
import { G } from '../core/G.js';
import { clamp } from '../core/math.js';
import { weekday, gossip, equip, pick } from './crowd-place.js';

const R = Math.random, hyp = Math.hypot, HL = 50.1, HW = 28.7, GW = 3.66, BIB = 0xe0702a;
const TRAIN = [[14, -12, 0], [14, 12, 0], [22, 0, 0], [30, -16, 0], [30, 16, 0], [35, 2, 0], [33, -8, 1], [33, 8, 1], [24, -2, 1], [40, 1, 1]], EIGHT = [[-30, -11], [-32, 0], [-30, 11], [-12, -14], [-14, 1], [-11, 14], [4, 0]];
/** 'training', 'match' or '' */
export function onNow(h = G.tod) { const w = weekday(); return w < 5 && h >= 17 && h < 20 ? 'training' : w === 5 && h >= 14 && h < 15.75 ? 'match' : ''; }

export class Match {
  constructor(C) { this.C = C; this.L = []; this.kind = ''; this.t = 0; this.ball = null; this.rest = 0; this.last = 0; }
  _w(u, v) { const f = this.F; return [f.wx(u, v), f.wz(u, v)]; }
  _yaw(du, dv) { const f = this.F; return Math.atan2(du * f.c + dv * f.s, -du * f.s + dv * f.c); }
  _add(role, u, v, o = {}) { const [x, z] = this._w(u, v), n = this.C.make({ role, x, z, y: G.world.topAt(x, z, this.F.y + 1.2, 0.6), yaw: this._yaw(-Math.sign(u) || 1, 0), look: o.look }, 'match'); n.u0 = u; n.v0 = v; n.side = o.side ?? -1; n.part = o.part || 'play'; n.cd = R(); n.temper = 'calm'; n.job = { k: 'script', t: 0, fn: (q, dt) => this._play(q, dt) }; this.L.push(n); return n; }
  start(kind) {
    this.kind = kind; const look = (role, c) => { const l = G.ai.look(role); if (l && c) { l.colors.a = c; l.print = 0; } return l; };
    if (kind === 'training') { for (const [u, v, s] of TRAIN) this._add('footballer', u, v, { side: s, look: look('footballer', s ? BIB : 0) }); this._add('keeper', HL - 1.4, 0, { side: 1, part: 'keeper' }); this._add('coach', 12, -4, { part: 'coach' }); this._fans(3); this.ball.place(12, 2); }
    else { for (const s of [0, 1]) { const k = s ? -1 : 1; for (const [u, v] of EIGHT) this._add(s ? 'visitor' : 'footballer', u * k, v * k, { side: s }); this._add('keeper', -k * (HL - 1.4), 0, { side: s, part: 'keeper', look: s ? look('keeper', 0x2f6f9a) : null }); } this._add('referee', 3, 6, { part: 'ref' }); this._add('coach', -6, -HW - 1.6, { part: 'fan' }); this._fans(10); this.ball.place(0, 0); const s = this.pitch.score; s.home = s.away = 0; this.pitch.draw?.(''); }
  }
  _fans(k) { const who = []; for (let i = 0; i < k; i++) { const u = -14 + i * 2.1 + R() * 0.8 + (i > 5 ? 10 : 0), n = this._add(pick(['local', 'parent', 'old', 'local', 'young']), u, HW + 1.75, { part: 'fan' }); n.minor = false; n.yaw0 = this._yaw(0, -1); n.foot.yaw = n.yaw = n.yaw0; if (R() < 0.5) n.char?.hold(R() < 0.6 ? 'papercup' : 'hotdog', 'R'); who.push(n); } for (let i = 0; i + 1 < who.length; i += 3) { const g = who.slice(i, i + 3), c = gossip(g, 'football'); for (const n of g) n.job.c = c; } }
  stop() { this.kind = ''; for (const n of this.L) if (!n.removed) { n.leaving = true; if (n.able) n.job = { k: 'goto', t: 0, x: this._w(-8, 44)[0], z: this._w(-8, 44)[1], r: 5, run: 0, done: () => {} }; } this.L = []; }
  people() { return this.L.length; }

  update(dt, p, h) {
    const J = G.justvik; if (!J?.pitch) return; const f = this.F = J.F, d = hyp(p.x - f.x, p.z - f.z); this.pitch = J.pitch; this.ball = J.ball; const want = d < 170 && this.ball && !this.C.ai.quiet ? onNow(h) : ''; if (d > 230 && this.L.length) { for (const n of this.L) if (!n.removed) this.C.ai.remove(n); this.L = []; this.kind = ''; return; }
    if (this.kind && want !== this.kind && d < 170) { this.stop(); return; } if (want && !this.kind && (this.C.first || d > 75 || !this.seen)) { this.start(want); } this.seen = d < 170; if (this.kind) this._think(dt);
  }
  /** Four times a second: who goes for the ball, where the others stand. */
  _think(dt) {
    const b = this.ball, con = this.pitch.contest?.on; if (b.in && !con) { if (!this.rest) { this.rest = 0.01; const s = b.u > 0 ? 0 : 1; for (const n of this.L) if (n.able) { if (n.part === 'fan' ? s === 0 || R() < 0.2 : n.side === s && n.part === 'play') { n.char?.play(pick(['cheer', 'clap', 'cheer']), { fade: 0.2, loop: false }); if (R() < 0.25) n.bark('goal'); } } } this.rest += dt; if (this.rest > 5) { b.place(this.kind === 'match' ? 0 : 12, 0); this.rest = 0; } } else this.rest = 0;
    if ((this.t -= dt) > 0) return; this.t = 0.25; if (this.kind === 'training' && b.u < -3 && !con && !b.in) { this.away = (this.away || 0) + 0.25; if (this.away > 2.5) { this.away = 0; const c = this.L.find((n) => n.part === 'coach'); b.place(12, -3); if (c) { c.char?.play('kick_ball', { fade: 0.1 }); c.bark('coach'); } } } else this.away = 0; if (b.asleep && Math.abs(b.v) > HW + 1 && R() < 0.2) b.place(clamp(b.u, -HL + 2, HL - 2), Math.sign(b.v) * (HW - 0.4));
    const lx = b.vx * this.F.c - b.vz * this.F.s, lz = b.vx * this.F.s + b.vz * this.F.c; this.pu = b.u + lx * 0.5; this.pv = b.v + lz * 0.5; const best = [null, null], bd = [1e9, 1e9]; for (const n of this.L) { const l = this.F.l(n.x, n.z); n.u = l[0]; n.v = l[1]; if (n.part !== 'play' || n.act || !n.able) continue; const d = hyp(l[0] - this.pu, l[1] - this.pv) - (n === this.C._ch?.[n.side] ? 0.8 : 0); if (d < bd[n.side]) { bd[n.side] = d; best[n.side] = n; } } this.C._ch = best; this.near = best;
    const P = G.player, pl = this.F.l(P.x, P.z); this.pd = hyp(pl[0] - b.u, pl[1] - b.v) < 1.6 && P.mode === 'foot';
  }
  _go(n, u, v, run, dt, face = null) { const [x, z] = this._w(u, v); return n.step(x, z, run, dt, face); }
  _play(n, dt) {
    const b = this.ball, F = this.F; if (!b || !this.kind) return true; if (n.part === 'fan') { n.foot.in.face = n.yaw0 ?? this._yaw(0, 1); n.job.c?.tick(n, dt); if (n.char && !n.char.clip && !(n._fid > G.time)) { n._fid = G.time + 4 + R() * 9; n.char.play(pick(['clap', 'cheer', 'idle_look', 'shade_eyes', 'laugh']), { fade: 0.3, loop: false }); } return false; }
    const yb = this._yaw(b.u - n.u, b.v - n.v), con = this.pitch.contest?.on; if (con) { const i = this.L.indexOf(n), d = this._go(n, 22 + (i % 7) * 2.2, -HW + 5 + (i > 6 ? 2 : 0), 0, dt, null); if (d < 1) { n.foot.in.x = n.foot.in.z = 0; n.foot.in.face = yb; } return false; }
    if (n.part === 'ref' || n.part === 'coach') { const tu = n.part === 'ref' ? b.u - 7 : 14, tv = n.part === 'ref' ? b.v + (b.v > 0 ? -8 : 8) : -6, d = hyp(tu - n.u, tv - n.v); if (d > 3) this._go(n, tu, tv, d > 9 ? 1 : 0, dt); else n.foot.in.face = yb; if (R() < dt * 0.05) n.bark(n.part === 'ref' ? 'ref_whistle' : 'coach'); return false; }
    if (n.part === 'keeper') return this._keeper(n, dt, yb); n.cd -= dt; const at = n.side ? -1 : 1;
    if (this.near?.[n.side] === n && !b.in) { // for the ball, from behind it
      const [bx, bz] = [b.x, b.z], d = hyp(bx - n.x, bz - n.z); if (this.pd && (n.side === 0 || d < 1.6)) { if (d < 3) { n.foot.in.face = yb; return false; } } if (n.kickT > 0) { n.kickT -= dt; if (n.kickT <= 0 && d < 1.5 && b.y - F.y < 1) this._kick(n, at); n.foot.in.face = yb; return false; }
      const back = clamp(d * 0.4, 0, 0.45), sp = b.speed || 0, lead = clamp(d / 6, 0, 0.8), tx = bx + b.vx * lead, tz = bz + b.vz * lead, [gx, gz] = this._w(at * HL, 0), l = hyp(gx - bx, gz - bz) || 1; n.step(tx - (gx - bx) / l * back, tz - (gz - bz) / l * back, d > 6 ? 2 : d > 1.2 ? 1 : 0.4, dt, d < 1.6 ? yb : null); if (d < 0.95 && n.cd <= 0 && b.y - F.y < 0.7) { n.kickT = 0.13; n.cd = 0.75; n.char?.play('kick_ball', { fade: 0.05, speed: 1.55, upper: false }); } void sp; return false;
    }
    // everybody else keeps their shape and moves with the ball
    const tr = this.kind === 'training', k = tr ? 0.35 : 0.62, tu = clamp(n.u0 * (tr ? 1 : 0.8) + (b.u - (tr ? 25 : 0)) * k + Math.sin(G.time * 0.23 + n.seedN) * 3, tr ? 3 : -HL + 6, HL - 5), tv = clamp(n.v0 + b.v * 0.3 + Math.cos(G.time * 0.19 + n.seedN * 2) * 3, -HW + 1.5, HW - 1.5), d = hyp(tu - n.u, tv - n.v); if (d > (n.moving ? 1.2 : 3)) { n.moving = true; this._go(n, tu, tv, d > 10 ? 1 : d > 5 ? 0.75 : 0.25, dt); } else { n.moving = false; n.foot.in.face = yb; if (n.char && !n.char.clip && R() < dt * 0.08) n.char.play(pick(['jog_wait', 'point', 'stretch', 'clap']), { fade: 0.25, loop: false }); } return false;
  }
  _kick(n, at) {
    const b = this.ball, F = this.F, go = (u, v, sp, up, spin = 0) => { const du = u - b.u, dv = v - b.v, l = hyp(du, dv) || 1; b.kick((du / l * F.c + dv / l * F.s) * sp, up, (-du / l * F.s + dv / l * F.c) * sp, spin); G.audio?.play?.('thud', { x: b.x, y: b.y, z: b.z, vol: Math.min(0.7, sp / 28), rate: 1.5 }); }; const foe = (u, v) => { let m = 99; for (const q of this.L) if (q.side >= 0 && q.side !== n.side) m = Math.min(m, hyp(q.u - u, q.v - v)); return m; };
    const left = HL - at * b.u, gd = hyp(left, b.v); if (gd < 23 && Math.abs(b.v) < left + 9 && R() < 0.75) { n.char?.play('kick_hard', { fade: 0.05, speed: 1.5 }); go(at * HL, (R() - 0.5) * GW * 2.5, 15 + R() * 7, 1 + R() * 4, (R() - 0.5) * 12); return; } if (this.kind === 'training' && n.side === 1) { go(-4, b.v + (R() - 0.5) * 20, 15, 3.5); return; }
    let T = null, bs = 0.6; for (const q of this.L) { if (q === n || q.side !== n.side || q.part !== 'play' || !q.able) continue; const d = hyp(q.u - b.u, q.v - b.v); if (d < 5 || d > 32) continue; const s = at * (q.u - b.u) * 0.045 + Math.min(foe(q.u, q.v), 7) * 0.16 - Math.abs(d - 14) * 0.025 + R() * 0.7; if (s > bs) { bs = s; T = { q, d }; } } const press = foe(b.u, b.v);
    if (T && (press < 3.2 || R() < 0.45)) { const q = T.q, t = 0.5; go(q.u + (q.vx * F.c - q.vz * F.s) * t + at * 1.5, q.v + (q.vx * F.s + q.vz * F.c) * t, 4.6 + T.d * 0.6, T.d > 20 ? 4.2 : 0.25); } else go(b.u + at * 6, clamp(b.v + (R() - 0.5) * 7 - Math.sign(b.v) * 1, -HW + 2, HW - 2), 4.6 + R() * 1.4, 0.15);
  }
  _keeper(n, dt, yb) {
    const b = this.ball, sd = n.side === 1 && this.kind === 'match' ? 1 : n.side === 1 ? 1 : -1, g = sd * (HL - 1.2), d = hyp(b.x - n.x, b.z - n.z), f = this.F, vu = (b.vx * f.c - b.vz * f.s) * sd, vv = b.vx * f.s + b.vz * f.c, left = HL - sd * b.u; n.cd -= dt; if (b.in || this.pd && d < 2) { n.foot.in.face = yb; return false; }
    if (d < 1.15 && n.cd < 0 && b.y - f.y < 2.2) { const fast = b.speed > 6; n.cd = 1.2; if (fast) { b.kick(b.vx * -0.25, 1.5, b.vz * -0.25 + (R() - 0.5) * 5, 0); if (R() < 0.4) n.say(pick(['Mine.', 'Not today.', 'Up, up, up.']), 1.3); } else { n.char?.play('kick_hard', { fade: 0.08, speed: 1.4 }); const du = -sd, dv = (R() - 0.5) * 1.1, l = hyp(du, dv); b.kick((du / l * f.c + dv / l * f.s) * 17, 7, (-du / l * f.s + dv / l * f.c) * 17, 0); } return false; }
    if (vu > 5 && left < 22) { const T = clamp(left / vu, 0, 1.5), v = clamp(b.v + vv * T, -GW, GW); if (Math.abs(v - n.v) > 1.1 && T < 0.5 && !(n.dive > G.time)) { n.dive = G.time + 2; n.char?.play('keeper_dive', { fade: 0.05, mirror: (v - n.v) * sd < 0 }); } this._go(n, g, v, 2, dt, yb); return false; }
    const out = left < 7 && Math.abs(b.v) < 8 && b.speed < 4, tu = out ? b.u : g - sd * clamp(left * 0.05, 0, 3), tv = out ? b.v : clamp(b.v * 0.16, -2.6, 2.6); if (hyp(tu - n.u, tv - n.v) > 0.5) this._go(n, tu, tv, out ? 1 : 0, dt, yb); else { n.foot.in.face = yb; if (left < 25 && n.char && !n.char.clip) n.char.play('keeper_ready', { loop: true, fade: 0.25 }); else if (left > 30 && n.char?.clip === 'keeper_ready') n.char.stop(0.3); } return false;
  }
}
void equip;
