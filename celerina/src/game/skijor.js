// Skijoring on the frozen lake: skiers on a rope behind snowmobiles. Six teams, gates that give speed, and elbows.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { OVAL } from '../world/layout.js';
import { SURF } from '../world/heightfield.js';
import { clamp, damp, wrapAngle, noise2, rng } from '../core/math.js';
import { Kit } from '../core/kit.js';
import { Ropes } from './rope.js';

const P = OVAL.path, L = P.length, ROPE = 10.5, START = L - 46;
const lane = (s, off, o = {}) => { P.at(((s % L) + L) % L, o); const x = o.x - o.tz * off, z = o.z + o.tx * off; o.x = x; o.z = z; return o; };
/** Signed distance from the middle of the track, + = outside of the oval. */
const across = (x, z) => { const c = Math.cos(OVAL.a), s = Math.sin(OVAL.a), dx = x - OVAL.x, dz = z - OVAL.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.hypot(u - clamp(u, -OVAL.len, OVAL.len), v) - OVAL.r; };
export const TEAMS = [['Team Karat', 0xd9a520, 0.92], ['Baron and Son', 0x5b2a86, 0.86], ['Zapfen Racing', 0x7d1128, 1], ['Klinik Gips', 0xf2f2ee, 0.8], ['Sternberg One', 0x1c2430, 1.08]];

export class Skijor {
  /** driver = person who pulls the player. gear: spawn(o) → npc, car(kind, x, z, yaw, o) → vehicle (a mission cleans those up itself). */
  constructor({ laps = 2, driver = null, spawn = (o) => G.ai.spawn({ persist: true, ...o }), car = (...a) => G.vehicles?.spawn?.(...a), teams = TEAMS, level = 1 } = {}) {
    G.race = this; this.laps = laps; this.level = level; this.state = 'grid'; this.t = 0; this.teams = []; this.own = []; this.done = []; this.ropes = new Ropes(teams.length + 1); this.a = {}; this.b = {}; this.msg = '';
    this.patch = G.world.addPatch({ minX: OVAL.x - 260, maxX: OVAL.x + 260, minZ: OVAL.z - 230, maxZ: OVAL.z + 230, surface: SURF.PISTE, data: { track: true }, height: (x, z) => (Math.abs(across(x, z)) < OVAL.w + 1 ? 0.034 : -Infinity) }); // the groomed track is drawn 2 cm above the ice, skis lie on it
    this._gates(); const grid = [...teams.map((t, i) => ({ t, i })), null], order = [4, 0, 2, 1, 3]; let k = 0;
    for (const i of order) { const t = teams[i]; if (!t) continue; this._team({ name: t[0], color: t[1], skill: t[2] * (0.94 + 0.06 * level), slot: k++, spawn, car }); }
    this.me = this._team({ name: 'You', color: 0xb3261e, skill: 1, slot: k, spawn, car, driver, player: G.player }); void grid;
  }
  _team({ name, color, skill, slot, spawn, car, driver = null, player = null }) {
    const s = START - Math.floor(slot / 2) * 17, off = slot % 2 ? 3.4 : -3.4, a = lane(s, off, {}), yaw = Math.atan2(a.tx, a.tz), T = { name, skill, s, off, lap: 0, prog: s - L, last: s, boost: 0, out: false, falls: 0, wait: 0, player: !!player, hint: -1, place: slot + 1, gate: 0, ph: slot * 13.7 };
    T.tow = car('snowmobile', a.x, a.z, yaw, { color }) || { ghost: true, x: a.x, y: 0, z: a.z, yaw, vx: 0, vz: 0, speed: 0, in: {} }; T.driver = driver || spawn({ role: 'racer', name, x: a.x + 1, z: a.z, yaw, temper: 'calm' }); if (!T.tow.ghost && T.driver) G.vehicles.enter(T.driver, T.tow, 0, { instant: true }); if (T.driver) T.driver.scripted = true;
    const b = lane(s - ROPE, off, {}); if (player) { T.skier = player; player.place(b.x, 0, b.z, yaw); player.hasSkis = true; player.toSkis(true); player._gear?.(); G.cam.cut(); } else { T.skier = spawn({ role: 'racer', name, x: b.x, z: b.z, yaw, skis: true, onSkis: true, temper: 'hot', hp: 90, skill: 1, team: 'race' }); T.skier.job = { k: 'script', t: 0, fn: (n, dt) => this._rival(T, n, dt) }; T.skier.bark = () => {}; } this.teams.push(T); return T;
  }
  _gates() { // pairs of flags; skiing between them gives your snowmobile a push
    const r = rng(404), k = new Kit(); this.gates = []; let o = 0; for (let s = 70; s < L - 60; s += 52 + r() * 16) { o = clamp(-Math.sign(o || 1) * (2 + r() * 4.2), -5.6, 5.6); this.gates.push({ s, o }); const a = lane(s, 0, {}), nx = -a.tz, nz = a.tx, ry = Math.atan2(a.tx, a.tz); for (const e of [-1.45, 1.45]) { const x = a.x + nx * (o + e), z = a.z + nz * (o + e), c = this.gates.length % 2 ? 0xc8232a : 0x2f6fb3; k.cyl(0.02, 0.022, 1.7, { x, y: 0.85, z, color: c, mat: 'satin', n: 7 }).box(0.02, 0.4, 0.5, { x: x - a.tx * 0.26, y: 1.42, z: z - a.tz * 0.26, ry, color: c, mat: 'cloth', r: 0 }); } }
    this.group = k.build({ cast: true }); G.scene.add(this.group);
  }
  get player() { return this.me; }
  go() { this.state = 'race'; this.t = 0; }

  _rival(T, n, dt) {
    const I = n.ski.in; I.steer = I.push = I.brake = 0; if (this.state === 'grid' || T.out) { if (n.speed > 0.4) I.brake = 1; return false; } const g = this.gates[T.gate % this.gates.length], miss = (1.25 - T.skill) * 3.4 * noise2(T.gate * 3.1, T.ph, 5), a = lane(T.s + 9 + n.speed * 0.7, clamp(g.o + miss, -6.5, 6.5), this.a); n.glide(a.x, a.z, 26, dt); I.push = 0; I.brake = 0; const p = this.me.skier; T.hitT = (T.hitT ?? 14) - dt; if (T.hitT < 0 && p.mode === 'ski' && this.level > 0 && Math.hypot(n.x - p.x, n.z - p.z) < 2.1) { T.hitT = 3.4 + Math.random() * 3; n.striking = 0.35; G.combat.poleHit(n, p, 0.25); } return false;
  }
  _tow(T, dt) {
    const v = T.tow, k = T.skier, S = v.s2 ?? (v.s2 = T.s + ROPE); void S; const near = P.near(v.x, v.z, 80, v.hint ?? -1, this.b) || P.near(v.x, v.z, 400, -1, this.b); if (near) { v.hint = near.i; T.vs = near.s; } if (v.hint > P.n - 16 || v.hint < 16) v.hint = -1; const apart = Math.hypot(v.x - k.x, v.z - k.z), hold = k.mode === 'ski' && apart < (T.rope || ROPE) + 7; T.rope = Math.max(ROPE, (T.rope || ROPE) - dt * (T.rope > 18 ? 6 : 3)); if (!hold && !T.lost) { T.lost = true; T.falls++; if (T.player) { T.driver?.say?.('Up! Take the rope!', 1.8); } } if (T.lost) { T.lostT = (T.lostT || 0) + dt; if (k.mode === 'ski' && apart < (T.lostT > 4 ? 90 : 27) && Math.abs(v.speed) < 1.5 && T.lostT > 0.6) { T.lost = false; T.rope = Math.max(ROPE, apart); } } else T.lostT = 0;
   
    let want = this.state === 'grid' ? 0 : T.out ? 5 : T.lost ? 0 : 19 * T.skill + (T.boost > 0 ? 5.5 : 0); if (this.state === 'race' && !T.player && !T.out && !T.lost) { const gap = T.prog - this.me.prog; want += gap > 0 ? -Math.min(gap * 0.045, 5.5) : Math.min(-gap * 0.03, 2.4) * this.level; } if (this.state === 'done') want = 6; if (T.boost > 0) T.boost -= dt;
    const pull = T.player && k.mode === 'ski' ? clamp((across(k.x, k.z)) * 0.22, -2, 2) : 0, aim = lane((T.vs ?? T.s) + 10 + Math.abs(v.speed) * 0.75, clamp(T.off * 0.62 + noise2(this.t * 0.12, T.ph, 3) * 1.6 + pull, -4.6, 4.6), this.a), e = wrapAngle(Math.atan2(aim.x - v.x, aim.z - v.z) - v.yaw);
    if (v.ghost) { v.speed += clamp(want - v.speed, -9 * dt, 4.6 * dt); v.yaw += clamp(e * 2.2, -1.2, 1.2) * dt; v.vx = Math.sin(v.yaw) * v.speed; v.vz = Math.cos(v.yaw) * v.speed; v.x += v.vx * dt; v.z += v.vz * dt; } else { const I = v.in; I.steer = clamp(-e * 2, -1, 1); const dv = want - v.speed; I.throttle = dv > 0 ? clamp(dv * 0.4 + 0.25, 0, 1) : 0; I.brake = dv < -1.5 ? clamp(-dv * 0.25, 0, 1) : 0; I.boost = T.boost > 0; I.hand = want === 0 && Math.abs(v.speed) < 0.6 ? 1 : 0; }
  }
  /** The rope only pulls. Leaning against it is the skier's job. */
  _pull(T, dt) {
    const k = T.skier, v = T.tow, hx = v.x - Math.sin(v.yaw) * 1.5, hz = v.z - Math.cos(v.yaw) * 1.5; if (k.mode === 'ski' && !T.lost && !T.out) { const b = k.ski; if (b.sw && !b.air) { b.yaw = wrapAngle(b.yaw + Math.PI); b.sw = false; } const dx = hx - b.x, dz = hz - b.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, ex = d - (T.rope || ROPE); if (ex > 0) { const rel = (v.vx - b.vx) * ux + (v.vz - b.vz) * uz, f = Math.min(19, ex * 5.5 + Math.max(0, rel) * 4.6); b.vx += ux * f * dt; b.vz += uz * f * dt; if (Math.hypot(b.vx, b.vz) < 2.2) { const q = Math.min(2.4, Math.hypot(v.vx, v.vz)); b.vx = ux * q; b.vz = uz * q; b.yaw += wrapAngle(Math.atan2(ux, uz) - b.yaw) * Math.min(1, dt * 5); } T.taut = 1; } else T.taut = damp(T.taut || 0, 0, 5, dt);
      const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), al = dx * sy + dz * cy, over = (b.vx - v.vx) * sy + (b.vz - v.vz) * cy; if (al < 8 && !b.air) { const q = clamp((8 - al) / 3.5, 0, 1) * Math.max(0, over + 2.4) * 2.6 * dt; b.vx -= sy * q; b.vz -= cy * q; } }
    const hy = (v.y || 0) + 0.62, gx = k.x + Math.sin(k.yaw) * 0.42, gz = k.z + Math.cos(k.yaw) * 0.42; if (!T.lost && !T.out) this.ropes.add(hx, hy, hz, gx, k.y + 1.02, gz, 0.05 + (1 - (T.taut || 0)) * 0.5); else this.ropes.add(hx, hy, hz, hx - Math.sin(v.yaw) * 6, (v.y || 0) + 0.04, hz - Math.cos(v.yaw) * 6, 0.12);
  }
  _track(T) {
    const k = T.skier, n = P.near(k.x, k.z, 60, T.hint, this.b) || P.near(k.x, k.z, 400, -1, this.b); if (!n) return; T.hint = n.i > P.n - 16 || n.i < 16 ? -1 : n.i; const s = n.s, was = T.last; let ds = s - was; if (ds < -L / 2) { ds += L; T.lap++; if (T.lap > this.laps && !T.fin) { T.fin = true; this.done.push(T); } } else if (ds > L / 2) { ds -= L; T.lap--; } T.last = s; T.s = s; T.prog = T.lap * L + s - L; const g = this.gates[T.gate % this.gates.length]; let dg = g.s - s; if (dg < -L / 2) dg += L; if (dg > L / 2) dg -= L; if (dg < 0) { if (dg > -8 && Math.abs(n.side - g.o) < 1.5) { T.boost = 2.3; if (T.player) { G.audio?.play('checkpoint', { vol: 0.5, rate: 1.2 }); this.hits = (this.hits || 0) + 1; } } T.gate = (T.gate + 1) % this.gates.length; }
  }
  update(dt) {
    if (dt <= 0) return; this.t += dt; this.ropes.begin(); for (const T of this.teams) { this._tow(T, dt); this._pull(T, dt); this._track(T); if (!T.player && !T.out && (T.falls >= 3 || T.skier.ko || T.skier.dead)) { T.out = true; this.said = T.name + ' is out'; G.hud?.note?.(this.said, { icon: 'flag' }); } } this.ropes.end();
    const list = [...this.teams].sort((a, b) => (b.fin ? 1e6 - this.done.indexOf(b) : b.out ? -1e6 : b.prog) - (a.fin ? 1e6 - this.done.indexOf(a) : a.out ? -1e6 : a.prog)); list.forEach((T, i) => { T.place = i + 1; });
    if (this.state === 'race') { const m = this.me; if (m.fin || this.teams.every((T) => T.player || T.out)) this.finish(m.place); else if (this.done.length >= 1 && !m.fin && this.done.length >= this.teams.length - 1) this.finish(m.place); const x = `Lap ${clamp(m.lap, 1, this.laps)} of ${this.laps}`, y = ORD[m.place - 1]; if (x + y !== this.msg) { this.msg = x + y; G.hud?.objective?.(x, { sub: y }); } }
  }
  finish(place) { this.state = 'done'; this.place = place; this.time = this.t; }
  /** Let go of everything. keep = the player's snowmobile stays. */
  dispose({ keep = true } = {}) { if (this.state === 'gone') return; if (G.race === this) G.race = null; G.scene.remove(this.group); this.group.traverse((o) => o.geometry?.dispose?.()); this.ropes.dispose(); G.world.removePatch(this.patch); for (const T of this.teams) { if (T.player) { if (!keep && !T.tow.ghost) G.vehicles.remove(T.tow); continue; } if (T.driver) G.ai.remove(T.driver); if (T.skier) G.ai.remove(T.skier); if (!T.tow.ghost) G.vehicles.remove(T.tow); } this.state = 'gone'; }
}
export const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Last'];
void THREE;
