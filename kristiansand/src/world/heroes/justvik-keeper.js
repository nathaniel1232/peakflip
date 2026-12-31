// Penalty contest: five shots against a keeper. With people in the game he is a person who dives, without them a painted board on a rail.
import * as THREE from 'three';
import { G } from '../../core/G.js';
import { ART, Cards, words } from './justvik-kit.js';
import { HL, GW, GH } from './justvik-kit.js';
import { R } from './justvik-ball.js';

const SPOT = HL - 11, LINE = HL - 0.35, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** Invented keepers of the neighbourhood: name, how far wrong he guesses in metres, speed of his feet and his dive. */
const KEEPERS = [['Torleif, retired postman', 0.95, 2.2, 2.7], ['Solveig, keeper of the old girls', 0.7, 2.6, 3.3], ['Onkel Reidar', 1.2, 1.9, 2.3]];
const LOOK = { sex: 'm', height: 1.02, build: 0.55, skin: 0.25, age: 0.6, face: 21, hair: { style: 'short', color: 0x8d8478 }, beard: 1, outfit: 'casual', colors: { a: 0xe8c22e, b: 0x1b1d1f, pants: 0x1b1d1f, boots: 0x222426, gloves: 0xf0f0ea, head: 0x222426 }, head: 'none', eyes: 'none', extra: [] };
export class Contest {
  constructor(pitch) { this.p = pitch; this.on = false; this.k = { v: 0, y: 0, lean: 0, to: 0, dive: 0 }; this.t = 0; this.phase = ''; }
  get ball() { return this.p.ball; }
  start(player = G.player, { shots = 5 } = {}) {
    if (this.on) return this.promise; this.on = true; this.player = player; this.total = shots; this.r = { goals: 0, shots: 0, saved: 0, missed: 0 }; this.promise = new Promise((r) => { this.done = r; }); this.who = KEEPERS[(Math.random() * KEEPERS.length) | 0]; const s = this.p.score; this.was = [s.home, s.away]; s.a = 'Mål'; s.b = 'Bom'; s.home = s.away = 0; this.p.draw(`0 av ${shots}`); this._keeper(); this.ball.onKick = () => { if (this.phase === 'ready') this._shot(); }; this._ready(); G.hud?.help?.(`${this.who[0]} is in goal. Hold the attack key by the ball, let go to shoot. ${shots} shots.`, 6, 'jv-pen'); G.audio?.play?.('whistle', { ...this._at(LINE, 0), vol: 0.6 }); G.events.emit('penalties', { start: true }); return this.promise;
  }
  _at(u, v) { const f = this.p.F; return { x: f.wx(u, v), y: f.y + 1, z: f.wz(u, v) }; }
  _keeper() {
    const f = this.p.F; this.npc = null; this.k.v = 0; if (G.ai?.spawn && G.chars) try { const n = this.npc = G.ai.spawn({ role: 'worker', name: this.who[0].split(',')[0], look: { ...LOOK, sex: this.who[0].startsWith('Solveig') ? 'f' : 'm', beard: this.who[0].startsWith('Solveig') ? 0 : 1 }, x: f.wx(LINE, 0), y: f.y + 0.03, z: f.wz(LINE, 0), yaw: f.rot - Math.PI / 2, persist: true, team: 'just' }); n.hold?.('scene'); } catch (e) { console.warn('keeper', e); this.npc = null; }
    if (!this.npc) this._board();
  }
  _board() { if (!ART.map.keeper) ART.put('keeper', 220, 300, (c, w, h) => { c.fillStyle = '#c9a368'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8c6b3d'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#e8c22e'; c.fillRect(66, 110, 88, 90); c.fillRect(14, 60, 40, 24); c.fillRect(166, 60, 40, 24); c.beginPath(); c.moveTo(66, 112); c.lineTo(24, 80); c.lineTo(50, 66); c.lineTo(90, 110); c.moveTo(154, 112); c.lineTo(196, 80); c.lineTo(170, 66); c.lineTo(130, 110); c.fill(); c.fillStyle = '#1b1d1f'; c.fillRect(66, 198, 88, 34); c.fillRect(72, 230, 28, 60); c.fillRect(120, 230, 28, 60); c.fillStyle = '#f0c9a4'; c.beginPath(); c.arc(110, 72, 30, 0, 6.2832); c.fill(); c.fillStyle = '#f3f3ee'; c.fillRect(12, 34, 34, 32); c.fillRect(174, 34, 34, 32); c.fillStyle = '#17191b'; c.beginPath(); c.arc(100, 68, 4, 0, 7); c.arc(120, 68, 4, 0, 7); c.fill(); c.lineWidth = 4; c.strokeStyle = '#17191b'; c.beginPath(); c.arc(110, 76, 12, 0.3, 2.8); c.stroke(); words(c, '1', 110, 155, 50, 60, '#17191b'); });
    const C = new Cards(); C.up('keeper', 0, 0.12, 0, 1.35, 1.85, -Math.PI / 2); const m = this.mesh = C.build(1); m.castShadow = true; m.position.set(LINE, 0, 0); this.p.in?.add?.(m); }
  _ready() { this.phase = 'ready'; this.t = 0; this.res = null; this.k.to = 0; this.k.dive = 0; this.ball.place(SPOT, 0); if (this.npc) { if (this.npc.char?.down) this.npc.char.getUp?.(); } }
  _shot() { this.phase = 'fly'; this.t = 0; this.r.shots++; this.guess = null; }
  /** Called by the pitch when the ball is in. */
  goal() { if (this.phase === 'fly' && !this.res) this._result('goal'); }
  _result(res) {
    this.res = res; const r = this.r, s = this.p.score, name = this.who[0].split(',')[0]; if (res === 'goal') r.goals++; else if (res === 'saved') r.saved++; else r.missed++; s.home = r.goals; s.away = r.saved + r.missed; this.p.draw(`${r.shots} av ${this.total}`); this.phase = 'after'; this.t = 0; const at = this._at(LINE, 0);
    if (res === 'goal') { this.p.cheer(); G.hud?.help?.('Goal!', 1.6, 'jv-pen'); } else { G.audio?.play?.('whistle', { ...at, vol: 0.35 }); G.hud?.help?.(res === 'saved' ? `${name} saves it` : 'Missed', 1.6, 'jv-pen'); if (res === 'saved') this.npc?.say?.(['Not today.', 'I read that in your shoulders.', 'My grandmother hits harder.'][(Math.random() * 3) | 0], 1.8); }
  }
  stop(quiet = false) { if (!this.on) return; this.on = false; this.phase = ''; this.ball.onKick = null; const s = this.p.score; s.a = s.b = null; [s.home, s.away] = this.was; if (this.npc) { G.ai?.remove?.(this.npc); this.npc = null; } if (this.mesh) { this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; } if (!quiet) { const r = this.r; this.p.draw(''); G.hud?.help?.(`${r.goals} of ${r.shots} went in. ${r.goals >= 4 ? 'Just could use you on Thursday.' : r.goals >= 2 ? 'Not bad for somebody without shorts.' : 'The keeper bought you a waffle.'}`, 6, 'jv-pen'); } G.events.emit('penalties', { ...this.r }); this.done?.({ ...this.r }); this.done = null; }

  update(dt) {
    if (!this.on || dt <= 0) return; const p = this.player, b = this.ball, k = this.k, f = this.p.F; this.t += dt; if (p) { const l = f.l(p.x, p.z); if (Math.hypot(l[0] - SPOT, l[1]) > 38 || p.dead) return this.stop(); }
    if (this.phase === 'ready') { k.to = Math.sin(G.time * 1.3) * 0.5; if (b.speed > 0.3 && !b.asleep) { const l = Math.hypot(b.u - SPOT, b.v); if (l > 1.2) this._shot(); } }
    else if (this.phase === 'fly') {
      const vu = b.vx * f.c - b.vz * f.s, vv = b.vx * f.s + b.vz * f.c, left = LINE - b.u; if (vu > 1.5 && left > 0) { const T = left / vu, y = b.y - f.y + b.vy * T - 4.9 * T * T; if (!this.guess) { const e = (Math.random() + Math.random() - 1) * this.who[1] * 1.6; this.guess = { e, wait: 0.17 + Math.random() * 0.15, wrong: Math.random() < 0.2 ? (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 1.6) : 0 }; } if (this.t > this.guess.wait) { k.to = clamp(this.guess.wrong || b.v + vv * T + this.guess.e, -GW + 0.2, GW - 0.2); k.high = clamp(y, 0.2, 2.2); } if (!k.dive && T < 0.45 && this.t > this.guess.wait) { k.dive = 1; k.from = k.v; k.t = 0; if (this.npc) { const d = clamp((k.to - k.v) * 2.2, -this.who[3], this.who[3]), up = 1.6 + k.high * 1.1; if (Math.abs(k.to - k.v) > 0.45) { this.npc.knockdown?.(d * f.s, up, d * f.c); k.fell = true; } } } }
      if (b.touched) { b.touched = false; this.touched = true; } if (this.t > 0.25 && (Math.abs(b.u) > HL + 0.5 && !b.in || Math.abs(b.v) > 12 || b.u < SPOT - 6 || this.t > 4 || (b.speed < 0.6 && this.t > 0.6))) this._result(this.touched ? 'saved' : 'missed'); else if (this.touched && this.t > 0.2 && vu < -0.5) this._result('saved');
    } else if (this.phase === 'after' && this.t > 2.1) { this.touched = false; k.dive = 0; if (this.r.shots >= this.total) return this.stop(); this._ready(); }
    // where the keeper is
    const sp = k.dive ? this.who[3] : this.who[2]; if (this.phase !== 'after' || !k.dive) k.v += clamp(k.to - k.v, -sp * dt, sp * dt); if (k.dive) k.t += dt; if (this.npc) { const n = this.npc, down = n.char?.down || n.ko; if (!down && !(k.dive && k.fell)) { n.place?.(f.wx(LINE, k.v), f.y + 0.03, f.wz(LINE, k.v), f.rot - Math.PI / 2); } if (!k.dive) k.fell = false; if (k.fell && !down && k.t > 1.2) { const l = f.l(n.x, n.z); k.v = clamp(l[1], -GW, GW); } }
    if (this.mesh) { this.mesh.position.set(LINE, k.dive ? Math.max(0, Math.sin(Math.min(1, k.t / 0.5) * Math.PI)) * clamp((k.high || 1) - 1, 0, 0.6) : 0, k.v); this.mesh.rotation.x = k.dive ? clamp((k.to - (k.from || 0)) * 0.35, -0.9, 0.9) * Math.min(1, k.t / 0.25) : 0; } this._save(b);
  }
  /** Does the ball meet the keeper? His body is a bar from hip to hands that turns over while he dives. */
  _save(b) {
    if (this.phase !== 'fly' || this.res || b.in) return; const k = this.k, U = b.u - LINE; if (Math.abs(U) > 0.55) return; let v0 = k.v, y0 = 0.5, v1 = k.v, y1 = 1.75; if (k.dive && Math.abs(k.to - (k.from || 0)) > 0.45) { const q = Math.min(1, k.t / 0.32), s = Math.sign(k.to - k.from); y0 = 0.75 + (clamp((k.high || 0.4) - 0.2, 0.25, 1.5) - 0.75) * q; v1 = k.v + s * 1.05 * q; y1 = 1.75 + (clamp(k.high || 0.4, 0.2, GH - 0.15) - 1.75) * q; }
    const y = b.y - this.p.F.y, dv = v1 - v0, dy = y1 - y0, t = clamp(((b.v - v0) * dv + (y - y0) * dy) / (dv * dv + dy * dy || 1), 0, 1), ev = b.v - v0 - dv * t, ey = y - y0 - dy * t, d = Math.hypot(ev, ey, U * 0.8); if (d > 0.24 + R) return; const f = this.p.F, vu = b.vx * f.c - b.vz * f.s, vv = b.vx * f.s + b.vz * f.c; if (vu <= 0) return; const nu = -vu * (0.18 + Math.random() * 0.2), nv = vv * 0.4 + (ev / (d || 1)) * vu * 0.35; b.vx = nu * f.c + nv * f.s; b.vz = -nu * f.s + nv * f.c; b.vy = Math.abs(b.vy) * 0.3 + (ey > 0 ? 1.6 : 0.2); b.wx = b.wy = b.wz = 0; b.touched = true; b._sound(vu); k.touch = G.time;
  }
}
void THREE;
