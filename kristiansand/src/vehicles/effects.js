// What vehicles throw up and how they sound: tyre smoke, dust, spray, sparks, exhaust, the wash of a rotor, engine, tyres, horn, siren.
import { G } from '../core/G.js';
import { SURF } from '../world/heightfield.js';
import { clamp, sat, smooth } from '../core/math.js';
import { feel } from './paving.js';
import { skid } from './skids.js';

const R1 = Math.random, abs = Math.abs, soft = (s) => s === SURF.GRASS || s === SURF.GRAVEL || s === SURF.SAND || s === SURF.FOREST || s === SURF.TURF;
const DUST = []; DUST[SURF.GRAVEL] = [0.62, 0.59, 0.53, 1]; DUST[SURF.SAND] = [0.78, 0.7, 0.55, 0.9]; DUST[SURF.GRASS] = [0.42, 0.38, 0.27, 0.35]; DUST[SURF.FOREST] = [0.36, 0.29, 0.21, 0.5]; DUST[SURF.TURF] = [0.4, 0.42, 0.3, 0.25];

/** Once per frame for one that is awake and near. */
export function effects(v, dt, sp, near) {
  const fx = G.fx, T = v.type, K = v.K, R = v.R; if (T === 'heli') { if (v.rotor > 0.6 && v.high < 9 && !v.broken && v.camD < 120) downwash(v, dt); return; }
  const rain = G.weather?.wet || 0, gp = v.gp; for (let i = 0; i < 4; i++) {
    const o = i * 8, s = gp[o + 6], sl = v.slip[i], on = v.N[i] > 0, x = gp[o], y = gp[o + 1], z = gp[o + 2]; skid(v, i, on && !soft(s) && sl > 0.3 && s !== SURF.WATER ? sat((sl - 0.3) * 1.5) * (1 - rain * 0.7) : 0, x + v.vx * dt, y, z + v.vz * dt); if (!on || !near || !fx) continue;
    if (soft(s)) { const D = DUST[s], a = (sat((sp - 3) / 16) * 0.35 + sl * 0.9) * D[3] * (1 - rain * 0.75) * (K.big ? 1.6 : 1); if (i > 1 && R1() < a * dt * 34) { const w = 0.8 + R1() * 0.35; fx.add(0, x, y + 0.12, z, v.vx * 0.25 + (R1() - 0.5) * 1.4, 0.5 + R1() * 0.9, v.vz * 0.25 + (R1() - 0.5) * 1.4, 1 + R1() * 1.3, 0.14, 0.7 + R1() * 0.9, D[0] * w, D[1] * w, D[2] * w, 0.3, 1.5, -0.01, R1() - 0.5, y); } if (sl > 0.25 && R1() < sl * dt * 60) { const q = (v.om[i] * K.R - v.speed) * -0.25; fx.add(1, x, y + 0.05, z, v.vx * 0.2 + R[2] * q + (R1() - 0.5) * 2, 1 + R1() * 2.6, v.vz * 0.2 + R[8] * q + (R1() - 0.5) * 2, 0.5 + R1() * 0.4, 0.012 + R1() * 0.02, 0.012, D[0] * 0.6, D[1] * 0.6, D[2] * 0.6, 1, 0.6, 1, 0, y); } }
    else if (sl > 0.4 && rain < 0.5 && R1() < (sl - 0.3) * dt * 42) fx.add(0, x, y + 0.1, z, v.vx * 0.12 + (R1() - 0.5) * 0.8, 0.5 + R1() * 0.4, v.vz * 0.12 + (R1() - 0.5) * 0.8, 1.3 + R1() * 0.8, 0.14, 1 + R1() * 0.6, 0.78, 0.78, 0.8, 0.24, 1.5, -0.03, R1() - 0.5, y);
    if (rain > 0.3 && !soft(s) && sp > 9 && i > 1 && R1() < dt * sp * rain * 1.1) fx.add(0, x - R[2] * 0.4, y + 0.15, z - R[8] * 0.4, v.vx * 0.55 + (R1() - 0.5), 0.8 + R1() * 1.4, v.vz * 0.55 + (R1() - 0.5), 0.5 + R1() * 0.4, 0.12, 0.6 + sp * 0.012, 0.75, 0.79, 0.82, 0.13, 1.6, 0.05, R1() - 0.5, y);
  }
  if (!near || !fx) return; if ((v.scrape > 0.15 || v.rub > 0.25) && sp > 3 && R1() < dt * 30) { const s = R1() < 0.5 ? 1 : -1, w = v.world(s * v.hw, v.R[4] < 0.3 ? K.hgt * 0.9 : 0.55, (R1() - 0.5) * v.hl); fx.burst('spark', w.x, w.y, w.z, { n: 4, speed: 0.4 + sp * 0.02 }); } if (v.lost && sp > 4 && R1() < dt * 24) for (let i = 0; i < 4; i++) if (v.lost & (1 << i)) fx.burst('spark', gp[i * 8], gp[i * 8 + 1] + 0.05, gp[i * 8 + 2], { n: 3, speed: 0.5 });
  if (v.under > 0.02 && v.under < 0.5 && sp > 1.5 && R1() < dt * sp * 5) { const s = R1() < 0.5 ? 1 : -1, w = v.world(s * v.hw, 0, v.hl * 0.7); fx.burst('splash', w.x, v.sea + 0.05, w.z, { n: 5, speed: 0.6 + sp * 0.08, size: 2, color: 0xd8e6ea }); }
  if (v.engineOn && !K.electric && v.camD < 34 && sp < 8 && R1() < dt * (K.old ? 7 : K.heavy || K.big ? 5 : 1.6)) { const p = K.pipe, w = v.world(p?.[0] ?? v.hw * 0.55, p?.[1] ?? 0.3, p?.[2] ?? -v.hl + v.off - 0.05), a = K.old || K.heavy ? 0.2 : 0.07, c = K.old || K.heavy ? 0.4 : 0.7; fx.add(0, w.x, w.y, w.z, v.vx * 0.4 - R[2] * 0.7, p ? 0.9 : 0.2, v.vz * 0.4 - R[8] * 0.7, 1.1, 0.05, 0.34, c, c, c * 1.03, a + a * Math.max(0, v.go || 0), 1.7, -0.03, 0.5); }
}
/** Under the rotor: a flat sheet races outwards, curls up at its rim and hangs in the air for a moment. Dust on land, spray on water. */
export function downwash(v, dt) {
  const fx = G.fx, h = v.high, gy = v.y - h, s = feel(G.world, v.x, v.z).surface, D = DUST[s], c = D || [0.85, 0.9, 0.92, s === SURF.WATER ? 1 : 0.08], k = sat(1 - h / 10) * smooth(0.6, 1, v.rotor) * (v.contacts ? 0.35 : 1) * c[3]; if (!fx || k < 0.02) return; v.dust = Math.min(12, (v.dust || 0) + dt * 260 * k); while (v.dust > 1) {
    v.dust--; const a = R1() * 6.283, x = Math.cos(a), z = Math.sin(a), t = R1(), w = 0.85 + R1() * 0.25, r0 = c[0] * w, r1 = c[1] * w, r2 = c[2] * w; if (t < 0.4) { const r = 1.3 + R1() * 3.6, q = 7 + 8 * k * R1(); fx.add(0, v.x + x * r, gy + 0.12, v.z + z * r, x * q - z * 1.6, 0.3 + R1() * 0.6, z * q + x * 1.6, 0.5 + R1() * 0.45, 0.2 + R1() * 0.16, 0.85 + R1() * 0.75, r0, r1, r2, 0.22 + 0.16 * k, 1.8, -0.02, (R1() - 0.5) * 2, gy); }
    else if (t < 0.62) { const r = 4.6 + R1() * 3.2, q = 2.4 + 2.4 * R1(); fx.add(0, v.x + x * r, gy + 0.2 + R1() * 0.5, v.z + z * r, x * q, 1.3 + R1() * 2.3 * k, z * q, 0.6 + R1() * 0.5, 0.45 + R1() * 0.3, 1.2 + R1() * 0.8, r0, r1, r2, 0.12 + 0.1 * k, 1.1, -0.01, (R1() - 0.5) * 1.6, gy); } else fx.add(1, v.x + x * 3, gy + 0.1, v.z + z * 3, x * 11, 0.8 + R1() * 2.8, z * 11, 0.7 + R1() * 0.9, 0.013, 0.008, r0 * 0.7, r1 * 0.7, r2 * 0.7, 0.9, 0.7, 0.8, 0, gy); }
}
/** Engine, tyres, horn, siren. Only for the few nearest. */
export function sounds(v, on) {
  const K = v.K, T = v.type, go = Math.max(0, v.go || 0), sl = Math.max(v.slip[2], v.slip[3], v.slip[0] * 0.6), sp = abs(v.speed), live = on && !v.dead, me = v.driver?.isPlayer;
  if (K.sound) { if (T === 'heli') v._loop('eng', K.sound, on && v.rotor > 0.05, v.rotor * 0.9, 0.4 + 0.62 * v.rotor + (v.vy || 0) * 0.008); else if (K.electric) v._loop('eng', K.sound, live && v.engineOn && sp > 0.4, sat(sp / 12) * (0.1 + 0.16 * go), 0.7 + sp * 0.035); else v._loop('eng', K.sound, live && v.engineOn, ((me ? 0.42 : 0.34) + 0.4 * go + v.rpm * 0.15) * (K.vol ?? 1), 0.55 + v.rpm * 1.15); }
  if (K.lifts) v._loop('arm', 'lift_loop', live && abs(v.armV || 0) > 0.01, 0.4, 1.5); v._loop('skid', 'skid_tyre', on && T === 'car' && !soft(v.ground) && sl > 0.12 && v.contacts > 0, sat(sl * 0.9) * (1 - 0.5 * (G.weather?.wet || 0)), 0.85 + v.speed * 0.006); v._loop('horn', 'horn', live && v.in.horn, 0.8, K.horn ?? (K.size > 1.4 ? 0.7 : 1)); v._loop('siren', 'siren_police', live && v.siren && T !== 'heli', 0.8, K.police ? 1 : 0.86); v._loop('alarm', 'alarm', live && v.alarm > 0, 0.7, 1); v._loop('fire', 'fire_loop', on && (v.fire > 0 || v.burnT > 0), 0.6, 1);
}
void clamp;
