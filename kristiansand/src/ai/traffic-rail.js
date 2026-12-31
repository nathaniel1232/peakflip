// Puts a vehicle on its lane: the front axle follows the line, the rear one is pulled along behind it, the body dips and leans.
// No springs and tyres to compute, so two dozen cars cost next to nothing. The moment somebody bumps it, takes the wheel or it burns, real physics take over.
import { G } from '../core/G.js';
import { clamp, wrapAngle } from '../core/math.js';
import { SURF } from '../world/heightfield.js';
import { orient, setAt } from '../vehicles/drive.js';
import { folk } from '../vehicles/crash.js';

const P = {}, hyp = Math.hypot, abs = Math.abs;
/** Gives the vehicle to the mover. rear: where the rear axle is now, or null when it starts from nothing. */
export function mount(v, m, sim, fresh = true) {
  const [zf, zr] = v.K.axles, off = v.off || 0; m.veh = v; m.sim = sim; m.front = off + v.hl - zf; m.back = zf - off + v.hl; m.W = v.K.wid; m.wb = zf - zr; m.bump0 = v.bumped || 0; m.pi = m.piV = m.ro = m.roV = 0; const s = Math.sin(v.yaw), c = Math.cos(v.yaw); if (fresh) { sim.place(m, P); m.rx = P.x - P.tx * m.wb; m.rz = P.z - P.tz * m.wb; m.yf = m.yr = P.y; v.yaw = Math.atan2(P.tx, P.tz); m.first = true; } else { m.rx = v.x + s * zr; m.rz = v.z + c * zr; m.yf = m.yr = v.y; m.first = false; }
  v.rail = m; v.persist = true; v.parked = false; v.wake(); v.engineOn = !v.K.pedal; v.tick = tick; v.hit = hit; return m;
}
export function unmount(v) { const m = v.rail; if (!m) return; v.rail = null; delete v.tick; delete v.hit; m.sim.remove(m); m.veh = null; }

/** Did something real run into it? Two cars on rails that brush in a tight junction are not an accident. */
function struck(v) { for (const u of G.vehicles.list) if (u !== v && !u.rail && !u.removed && hyp(u.x - v.x, u.z - v.z) < u.reach + v.reach + 0.6 && (u.awake || hyp(v.vx, v.vz) > 1)) return true; return false; }
function hit(dv, x, y, z, by, tag) { if (tag === 'car' && !struck(this)) return; Object.getPrototypeOf(this).hit.call(this, dv, x, y, z, by, tag); }
function tick(dt, world) {
  const v = this, m = v.rail, K = v.K; if (m && (v.bumped || 0) > m.bump0 && !struck(v)) m.bump0 = v.bumped; if (!m || m.gone || v.dead || (v.bumped || 0) > m.bump0 || v.burnT > 0 || (v.driver && v.driver !== m.npc) || v.flat) { const why = !m ? 'gone' : v.dead || v.burnT > 0 ? 'fire' : (v.bumped || 0) > m.bump0 ? 'bump' : v.flat ? 'flat' : v.driver && v.driver !== m.npc ? 'taken' : 'gone'; unmount(v); m?.fell?.(why); return v.tick(dt, world); }
  if (dt <= 0) return; v.t += dt; m.sim.place(m, P); const [zf] = K.axles, wb = m.wb; let dx = P.x - m.rx, dz = P.z - m.rz, l = hyp(dx, dz) || 1; if (l > wb * 2.5) { dx = P.tx; dz = P.tz; l = 1; } dx /= l; dz /= l; m.rx = P.x - dx * wb; m.rz = P.z - dz * wb; const yaw = Math.atan2(dx, dz), w = m.first ? 0 : clamp(wrapAngle(yaw - v.yaw) / dt, -2.5, 2.5), near = v.camD < 130, two = K.two; let yf = P.y, yr = m.first ? P.y : m.yr, roll = 0;
  if (near && v.camD < 90) { yf = world.topAt(P.x, P.z, m.yf + 0.6, 0.6); yr = world.topAt(m.rx, m.rz, m.yr + 0.6, 0.6); if (abs(yf - P.y) > 2.5) yf = P.y; if (abs(yr - yf) > wb * 0.4) yr = yf; if (!two && v.camD < 45) { const x = (P.x + m.rx) / 2, z = (P.z + m.rz) / 2, t = K.track[0] * 2, y = (yf + yr) / 2, a = world.topAt(x + dz * t / 2, z - dx * t / 2, y + 0.4, 0.5), b = world.topAt(x - dz * t / 2, z + dx * t / 2, y + 0.4, 0.5); if (abs(a - b) < 0.5) roll = Math.atan2(a - b, t); } } else { m.sim.behind(m, wb, Q); yr = Q.y; }
  const k = m.first || abs(yf - m.yf) > 1.2 ? 1 : 1 - Math.exp(-dt * 14); m.yf += (yf - m.yf) * k; m.yr += (yr - m.yr) * (m.first || abs(yr - m.yr) > 1.2 ? 1 : k); m.rl = (m.rl || 0) + (roll - (m.rl || 0)) * (m.first ? 1 : 1 - Math.exp(-dt * 9)); m.first = false;
  // the body on its springs: it dips when braking and leans outwards; a bicycle leans inwards
  let tp = 0, tr = 0; const lat = clamp(m.v * w, -5, 5); if (two) tr = -Math.atan(lat / 9.81); else { tp = -m.acc * 0.0062; tr = lat * 0.0085; } const h = Math.min(dt, 0.033), o = two ? 7 : 9; m.piV += ((tp - m.pi) * o * o - m.piV * o * 0.75) * h; m.pi += m.piV * h; m.roV += ((tr - m.ro) * o * o - m.roV * o * (two ? 1.6 : 0.8)) * h; m.ro += m.roV * h;
  const g = Math.atan2(m.yf - m.yr, wb), y = m.yf - (m.yf - m.yr) * (zf / wb); orient(v, yaw, -g + m.pi, m.rl + m.ro); setAt(v, P.x - dx * zf, y, P.z - dz * zf);
  if (!two) { const T = K.track, A = K.axles, tv = v.travel || 0.1; for (let i = 0; i < 4; i++) v.sus[i] = clamp(A[i < 2 ? 0 : 1] * m.pi - (i & 1 ? -1 : 1) * T[i < 2 ? 0 : 1] * m.ro, -tv, tv); } const steer = clamp(wrapAngle(Math.atan2(P.tx, P.tz) - yaw), -0.7, 0.7); v.steerA += (steer - v.steerA) * Math.min(1, dt * 14); const R = K.R || 0.33; for (let i = 0; i < 4; i++) { v.spin[i] = (v.spin[i] + m.v * dt / R) % 6283.185; v.om[i] = m.v / R; v.slip[i] = 0; }
  v.vx = dx * m.v; v.vz = dz * m.v; v.vy = 0; v.wx = v.wz = 0; v.wy = w; v.speed = m.v; v.contacts = 4; v.air = 0; v.ground = SURF.ROAD; v.still = 0; v.hand = false; v.back = false; v.lean = two ? m.ro : clamp(lat * 0.02, -0.4, 0.4); v.rub = 0; v.brk = m.acc < -0.7 || (m.v < 0.3 && m.acc <= 0.05) ? 0.4 : 0; v.go = clamp(m.acc * 0.5 + m.v * 0.012, 0, 1); const G1 = K.gears > 1 ? 7.5 : 45; v.rpm = m.v < 0.5 ? 0.12 : 0.24 + (m.v % G1) / G1 * 0.42 + v.go * 0.12; v.in.throttle = v.go * 0.5; v.in.brake = v.brk; v.in.steer = -v.steerA;
  if (m.blink) { v.turnT = 0.4; v.turnS = m.blink; } if (near && m.v > 1.2 && G.physics && hyp(v.x - G.player.x, v.z - G.player.z) < 60) folk(v, G.physics); v.report(); v.dirty = true;
}
const Q = {};
