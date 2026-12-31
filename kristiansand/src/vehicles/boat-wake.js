// What a boat does to the sea and what it sounds like: a wake others can jump over, spray, splashes, engine and rush of water.
//   lift(x, z, own)  height of the wakes of all boats at a point, on top of G.water.heightAt
import { G } from '../core/G.js';
import { clamp, sat } from '../core/math.js';
import { settle } from './boat-deck.js';

const hyp = Math.hypot, abs = Math.abs, R = Math.random, N = 44, STEP = 2.4, LIFE = 15;
/** One trail per boat: where the stern was, which way it went, when, how much water it moved. */
class Trail {
  constructor(v) { this.v = v; this.d = new Float32Array(N * 6); this.i = 0; this.n = 0; this.lx = this.lz = 1e9; this.a = this.b = 1e9; this.c = this.e = -1e9; }
  add(x, z, sx, sz, h) { const o = this.i * 6, d = this.d; d[o] = x; d[o + 1] = z; d[o + 2] = sx; d[o + 3] = sz; d[o + 4] = G.time; d[o + 5] = h; this.i = (this.i + 1) % N; this.n = Math.min(N, this.n + 1); this.lx = x; this.lz = z; }
  box() { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; const d = this.d, t = G.time; for (let k = 0; k < this.n; k++) { const o = k * 6; if (t - d[o + 4] > LIFE) continue; a = Math.min(a, d[o]); b = Math.min(b, d[o + 1]); c = Math.max(c, d[o]); e = Math.max(e, d[o + 1]); } this.a = a - 12; this.b = b - 12; this.c = c + 12; this.e = e + 12; return a < 1e8; }
}
const trails = [];
export function trail(v) { let t = v.trail; if (!t) { t = v.trail = new Trail(v); trails.push(t); if (trails.length > 10) { const o = trails.shift(); if (o.v !== v) o.v.trail = null; } } return t; }
/** Leaves a mark behind a boat. V: speed, share: 0..1 how deep it ploughs. */
export function lay(v, x, z, V, share) { const t = trail(v), q = hyp(x - t.lx, z - t.lz); if (q < STEP || V < 2.2) return; if (q > 30) t.n = 0; const s = 1 / (hyp(v.vx, v.vz) || 1); t.add(x, z, v.vx * s, v.vz * s, (v.K.wash ?? 0.2) * share); t.box(); }
/** Height of the wakes. The ridge of a boat runs outwards from its track and gets lower with time. */
export function lift(x, z, own = null) {
  let h = 0; for (const t of trails) {
    if (x < t.a || x > t.c || z < t.b || z > t.e || !t.n) continue; const d = t.d, now = G.time, half = t.v.K.wid * 0.5; let best = 1e9, bo = -1; for (let k = 0; k < t.n; k++) { const o = k * 6, dx = x - d[o], dz = z - d[o + 1], a = dx * d[o + 2] + dz * d[o + 3]; if (abs(a) > STEP) continue; const age = now - d[o + 4]; if (age > LIFE || (t.v === own && age < 1.1)) continue; const l = dx * d[o + 3] - dz * d[o + 2], q = abs(l) + abs(a) * 0.2; if (q < best) { best = q; bo = o; } } if (bo < 0) continue;
    const age = now - d[bo + 4], l = abs((x - d[bo]) * d[bo + 3] - (z - d[bo + 1]) * d[bo + 2]), at = half + 0.7 + age * 1.15, w = 1.5 + age * 0.12, u = (l - at) / w; h += d[bo + 5] * Math.exp(-age / 8) * (Math.exp(-u * u) - 0.45 * Math.exp(-(l * l) / (at * at * 0.4 + 0.2)));
  } return h;
}

// ---- spray, foam ----
const s0 = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, amount: 0.5, spread: 1, fine: 0.8 };
const spray = (x, y, z, vx, vy, vz, amount, spread, fine = 0.8) => { s0.x = x; s0.y = y; s0.z = z; s0.vx = vx; s0.vy = vy; s0.vz = vz; s0.amount = amount; s0.spread = spread; s0.fine = fine; G.fx?.spray?.(s0); };
/** The boat falls on the water or into a wave. k 0..1 */
export function slam(v, k) { if (v.camD > 150) return; const r = v.R, L = v.K.len * 0.22; G.water?.splash?.(v.x, v.z, 0.8 + k * 1.8); for (const s of [1, -1]) spray(v.x + r[0] * s * v.hw + r[2] * L, v.y + 0.1, v.z + r[6] * s * v.hw + r[8] * L, v.vx * 0.5 + r[0] * s * 3.5, 1.5 + k * 3, v.vz * 0.5 + r[6] * s * 3.5, 0.5 + k * 1.4, 1.2 + k, 1.3); G.fx?.burst?.('splash', v.x + r[2] * L, v.y + 0.2, v.z + r[8] * L, { n: 14 + k * 30 | 0, speed: 1.2 + k * 1.4, color: 0xe6f0f2, floor: v.y - 0.3 }); G.audio?.play?.('splash', { x: v.x, y: v.y, z: v.z, vol: 0.25 + k * 0.7, rate: 1.1 - k * 0.35 }); if (v.driver?.isPlayer || v.seats.some((p) => p?.isPlayer)) G.cam?.addShake?.(0.05 + k * 0.3); }
/** Called once a frame for a boat that is awake and near. */
export function effects(v, dt, sp) {
  const K = v.K, V = hyp(v.vx, v.vz), r = v.R, wet = v.wetness ?? 1; settle(v); if (!wet || v.dead) return; const zb = -K.len * 0.44, sx = v.x + r[2] * zb, sz = v.z + r[8] * zb, plane = v.plane || 0, k = Math.min(1, dt * 60); if (V > 0.25) { G.water?.wake?.(v.x + r[2] * K.len * 0.1, v.z + r[8] * K.len * 0.1, v.vx, v.vz, K.wid * 0.5); if (plane > 0.4) G.water?.wake?.(sx, sz, v.vx, v.vz, K.wid * 0.35); } if (v.camD > 140) return; const y = v.y + 0.05;
  const go = abs(v.go || 0); if (go > 0.15) spray(sx - r[2] * 0.5, y, sz - r[8] * 0.5, -r[2] * go * 3 + v.vx * 0.55, 0.4 + go * (0.8 + plane * (K.jet ? 5 : 1.8)), -r[8] * go * 3 + v.vz * 0.55, k * go * (0.35 + plane * 0.45), 0.5 + K.wid * 0.2, 1.1); // white water behind the propeller
  if (V > 3) { const a = sat((V - 3) / 12) * (K.plane ? 1 : 0.6), zf = K.len * (0.34 - plane * 0.3), out = 1.6 + V * 0.16; for (const s of [1, -1]) { const hard = 1 + clamp(-s * (v.turn || 0) * 1.4, -0.6, 1.3); if (a * hard < 0.05) continue; spray(v.x + r[0] * s * v.hw * 0.8 + r[2] * zf, y, v.z + r[6] * s * v.hw * 0.8 + r[8] * zf, v.vx * 0.5 + r[0] * s * out * hard, 0.5 + a * 1.4 * hard, v.vz * 0.5 + r[6] * s * out * hard, k * a * 0.55 * hard, 0.7, 1); } }
}

// ---- engine and water: names of the sound builder, and what stands in for them until they exist ----
let LOOPS = null; import('../audio/loops.js').then((m) => { LOOPS = m.LOOPS; }).catch(() => {});
const STAND_IN = { boat_outboard: ['engine_car', 1.12], boat_big: ['engine_sport', 0.8], boat_diesel: ['engine_truck', 0.62], boat_jet: ['engine_snowmobile', 1.05], bike_moped: ['engine_snowmobile', 1.3], bike_motor: ['engine_sport', 1.12], scooter_electric: ['', 1], heli_turbine: ['heli_loop', 1], water_rush: ['', 1], bike_chain: ['', 1] };
/** Loop name and pitch factor for a wish. */
export function voice(name) { if (LOOPS?.[name]) return [name, 1]; return STAND_IN[name] || [name, 1]; }
export function sound(v, on) {
  if (!v._loop) return; const K = v.K, [n, f] = voice(K.voice || 'boat_outboard'), run = on && v.engineOn && !v.dead, rpm = v.rpm || 0, V = hyp(v.vx, v.vz), dry = v.wetness === 0 ? 1.18 : 1, slow = K.voice === 'boat_diesel'; if (n) v._loop('engine', n, run, (slow ? 0.5 : 0.36) + abs(v.go || 0) * 0.42, f * dry * (slow ? 0.7 + rpm * 0.55 : 0.55 + rpm * 1.05));
  const w = voice('water_rush'); if (w[0]) v._loop('water', w[0], on && V > 1 && v.wetness > 0, sat(V / 16) * 0.7, 0.8 + sat(V / 24) * 0.5);
}
