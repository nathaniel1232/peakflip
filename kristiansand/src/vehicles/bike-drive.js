// Two wheels: they lean, hop over kerbs, lift the front wheel, slide, and throw their rider off when it goes wrong.
// Position and heading are kept simple (one track, two wheels), the lean goes into v.R so that the rider leans along.
import { G } from '../core/G.js';
import { clamp, damp, lerp, sat, smooth } from '../core/math.js';
import { SURF } from '../world/heightfield.js';
import { GROUND, orient, setAt } from './drive.js';
import { helmsman } from './bike-pose.js';
import { voice } from './boat-wake.js';

const g = 9.81, hyp = Math.hypot, abs = Math.abs, _g = { y: 0, nx: 0, ny: 1, nz: 0, surface: 0, patch: null };
const soft = (s) => s === SURF.GRASS || s === SURF.FOREST || s === SURF.SAND || s === SURF.GRAVEL;
/** What a tyre finds on a surface: grip and drag. */
const feel = (s) => { const q = GROUND[s]; return q ? [q.mu ?? q.grip ?? q[0] ?? 1, s === SURF.SAND ? 0.75 : s === SURF.GRASS || s === SURF.FOREST ? 0.55 : s === SURF.GRAVEL ? 0.25 : 0] : [1, 0]; };
const look = (world, x, z, y) => { world.groundAt(x, z, y, 0.5, _g); return _g.y; };

/** On its wheels, leaning on the stand. */
export function stand(v, world, x, z, yaw, y = null) {
  const K = v.K, [zf, zr] = K.axles, s = Math.sin(yaw), c = Math.cos(yaw), h = y ?? 1e9, a = world.topAt(x + s * zf, z + c * zf, h, 0.8), b = world.topAt(x + s * zr, z + c * zr, h, 0.8), py = Math.atan2(a - b, zf - zr); v.pitchA = clamp(py, -0.7, 0.7); v.leanA = v.driver ? 0 : -K.rest; v.wf = a; v.wr = b; v.rideY = b + (a - b) * (0 - zr) / (zf - zr); v.fallen = false; v.air = 0; v.vyG = 0; v.wheelie = 0; v.crankA ??= 0; v.spinF ??= 0; v.spinR ??= 0; v.lvx = v.lvz = 0; orient(v, yaw, -v.pitchA, v.leanA); setAt(v, x, v.rideY, z); v.vx = v.vy = v.vz = v.wx = v.wy = v.wz = 0; v.go = 0; v.contacts = 4;
}
/** Everybody off: they fly, the bike lies down. */
export function spill(v, dv, side = 1) { if (v.fallen) return; v.fallen = true; v.fallSide = side || 1; for (const p of v.seats) if (p && !p.dead) (v.later || []).push(() => { if (p.vehicle === v) v.sys?.board?.thrown?.(p, 0.9, dv > 5); }); G.audio?.play?.('crash_small', { x: v.x, y: v.y, z: v.z, vol: sat(0.2 + dv / 14), rate: 1.2 }); if (v.driver?.isPlayer) G.cam?.addShake?.(sat(dv / 18)); }

export function drive(v, dt, world) {
  const K = v.K, I = v.in, on = v.driver && !v.dead, eng = on && (v.engineOn || K.pedals), [zf, zr] = K.axles, wb = zf - zr; if (v.rideY === undefined) stand(v, world, v.x, v.z, v.yaw, v.y + 0.5); helmsman(v);
  // what happened to it since the last frame: walls and cars have changed its speed
  const dv = hyp(v.vx - v.lvx, v.vz - v.lvz); if (dv > K.falls && v.crew) { const lx = v.R[0] * (v.vx - v.lvx) + v.R[6] * (v.vz - v.lvz); spill(v, dv, lx > 0 ? -1 : 1); } if (on && v.fallen && !(v.later?.length)) { v.fallen = false; }
  let yaw = v.yaw, x = v.x, z = v.z, s = Math.sin(yaw), c = Math.cos(yaw), f = v.vx * s + v.vz * c, l = v.vx * c - v.vz * s, rate = v.wy; const V = abs(f), grounded = v.contacts > 0, sf = v.ground || SURF.ROAD, [mu, drag] = feel(sf); // f along, l to the left
  const st = on ? clamp(-(I.steer || 0), -1, 1) : 0, thr = eng ? clamp(I.throttle || 0, 0, 1) : 0, brk = on ? clamp(I.brake || 0, 0, 1) : v.fallen ? 0 : 0.6; v.go = damp(v.go || 0, thr, 6, dt); v.brk = brk > 0.05 && f > 0.3 ? brk : 0;
  const hop = !!I.hand && on, tap = hop && !v.handWas; v.handWas = hop; let vy = v.vy;
  if (grounded && !v.fallen) {
    const top = K.top * (I.boost && on ? K.sprint ?? 1.06 : 1), pull = Math.min(K.acc * (I.boost ? 1.25 : 1) * Math.min(1, mu * 1.1), K.kw ? K.kw * 1000 / ((K.mass + 85) * Math.max(3, V)) : 99) * v.go * (1 - Math.max(0, f / top) ** 3) - (f > top ? 1.2 : 0); let a = pull - Math.sign(f) * (0.12 + 0.0011 * f * f * (K.aero ?? 1) + drag) - g * Math.sin(v.pitchA) * 0.8; if (!on && V < 0.4) a = -f / Math.max(dt, 0.016);
    if (brk > 0.05 && f > 0.25) a -= brk * K.brake * g * Math.min(1, mu); else if (on && brk > 0.05) a += f > -1.4 ? -1.6 * brk : 0; f += a * dt; if (v.brk && f < 0.25) f = Math.max(0, f); if (abs(f) < 0.04 && !thr && !brk) f = 0;
    // the turn: as tight as the bars allow when slow, as tight as the tyres allow when fast
    const slide = hop && K.slides && V > 3, lat = K.lat * Math.min(1, mu) * (slide ? 1.35 : 1) * (1 - 0.55 * sat(v.wheelie * 1.6)), want = st * Math.min(V / K.rmin, lat / Math.max(V, 1)) * (f < 0 ? -1 : 1); rate = damp(rate, want, slide ? 5 : 8, dt); const tau = slide ? 0.42 : 0.05 + (1 - Math.min(1, mu)) * 0.16; l *= Math.exp(-dt / tau); v.sliding = slide || abs(l) > 1.6; if (slide) f -= 2.2 * dt; v.steerA = damp(v.steerA, clamp(st * (V < 2 ? 0.55 : clamp(want * wb / Math.max(V, 2) * 1.6 + st * 0.05, -0.5, 0.5)), -0.6, 0.6), 12, dt);
    // front wheel up
    const lift = K.wheelies && I.boost && thr > 0.6 && f > 2 && f < K.top * 0.62 && !v.brk ? 0.62 + Math.sin(v.t * 2.3) * 0.06 : K.wheelies && thr > 0.95 && f > 1 && f < 9 && mu > 0.8 ? 0.05 : 0; v.wheelie = damp(v.wheelie, lift, lift ? 3.4 : 5.5, dt); if (v.brk > 0.8 && V > 6 && K.wheelies) v.wheelie = Math.max(-0.07, v.wheelie - dt * 0.6);
    if (tap && K.hop && !v.fallen) { vy = K.hop; v.air = 0.001; v.contacts = 0; G.audio?.play?.('jump', { x, y: v.y, z, vol: 0.3 }); }
  } else if (v.fallen) { const q = hyp(f, l), k = grounded ? Math.max(0, q - 6 * dt) / (q || 1) : 1; f *= k; l *= k; rate *= Math.exp(-dt * 2.5); v.wheelie = damp(v.wheelie, 0, 8, dt); v.go = 0; v.steerA = damp(v.steerA, 0.35 * v.fallSide, 4, dt); }
  else { rate = damp(rate, st * 0.7, 1.5, dt); if (K.wheelies || K.hop) v.pitchA += (I.pitch || 0) * dt; }
  v.vx = f * s + l * c; v.vz = f * c - l * s; yaw += rate * dt; s = Math.sin(yaw); c = Math.cos(yaw); f = v.vx * s + v.vz * c; l = v.vx * c - v.vz * s; x += v.vx * dt; z += v.vz * dt;
  // ground under both wheels; a wheel climbs a kerb instead of stopping at it
  const hint = v.rideY + 0.12 + Math.min(0.3, V * 0.02), gf = look(world, x + s * zf, z + c * zf, hint), nf = _g.surface, gr = look(world, x + s * zr, z + c * zr, hint); v.ground = nf; const steep = (gf - gr) / wb; if (steep > 1.05 && f > 0.5 && gf - v.wf > 0.3) { const hitV = f; f *= -0.15; l *= 0.3; v.vx = f * s + l * c; v.vz = f * c - l * s; x = v.x; z = v.z; if (hitV > K.falls) { v.hit(hitV * 0.7, x + s * zf, v.y + 0.4, z + c * zf, null, 'ground'); spill(v, hitV, 1); } }
  else { const step = gf - v.wf; if (abs(step) > 0.05 && abs(step) < 0.3 && V > 1.5) { v.jolt = Math.min(1, abs(step) * 5); f *= 1 - 0.25 * abs(step); } const up = (2.2 + V * 0.9) * dt; v.wf = gf > v.wf ? Math.min(gf, v.wf + up) : gf; v.wr = gr > v.wr ? Math.min(gr, v.wr + up) : gr; }
  const gy = v.wr + (v.wf - v.wr) * (0 - zr) / wb; let y = v.rideY;
  v.climb = Math.max((v.climb || 0) * Math.exp(-dt * 5), Math.max(0, f) * (v.wf - v.wr) / wb); vy = Math.min(vy, v.contacts ? v.climb + 0.35 : 99); // a kerb lifts a wheel, only a ramp throws the whole bike
  if (v.contacts && y > gy + 0.5) v.contacts = 0; // rode off an edge
  if (v.contacts) { const free = y + vy * dt - 4.9 * dt * dt; if (free > gy + 0.03 && V > 2.5) { v.contacts = 0; v.air = dt; y = free; vy -= g * dt; } else { const was = y; y = gy > y ? gy : Math.max(gy, y - Math.max(0.6, V * 0.9 + 2) * dt); vy = clamp((y - was) / Math.max(dt, 1e-3), -9, 7) * 0.92; v.air = 0; } }
  else { v.air += dt; vy -= g * dt; y += vy * dt; if (y <= gy) { const hard = -vy; y = gy; v.contacts = 4; v.vyG = 0; if (hard > 2.2) { v.jolt = sat(hard / 8); G.audio?.play?.('crash_small', { x, y, z, vol: sat(hard / 14), rate: 1.5 }); if (v.driver?.isPlayer) G.cam?.addShake?.(sat(hard / 26)); } const cross = abs(l) / (hyp(f, l) + 0.1); if (v.crew && (hard > K.breaks || (cross > 0.6 && hyp(f, l) > 5))) spill(v, hard * 0.6, l > 0 ? 1 : -1); vy = 0; v.air = 0; } }
  v.jolt = damp(v.jolt || 0, 0, 9, dt); v.rough = Math.max(v.jolt, soft(v.ground) ? sat(V / 12) * 0.5 : 0);
  // into the water: that was it for the engine and the ride
  const wl = world.waterAt ? world.waterAt(x, z) : -Infinity; if (wl > y + 0.45 && !_g.patch) { if (v.crew && !v.fallen) spill(v, 3, 1); f *= Math.exp(-dt * 4); l *= Math.exp(-dt * 4); if (!v.drowned && wl > y + 0.8) { v.drowned = true; G.water?.splash?.(x, z, 1.2); G.audio?.play?.('splash', { x, y: wl, z, vol: 0.8 }); } }
  v.vx = f * s + l * c; v.vz = f * c - l * s; v.rideY = y; v.vy = v.contacts ? vy : vy; v.lvx = v.vx; v.lvz = v.vz;
  // posture
  const slopeP = v.contacts ? clamp(Math.atan2(v.wf - v.wr, wb), -0.8, 0.8) : v.pitchA - dt * 0.25; v.pitchA = damp(v.pitchA, slopeP, v.contacts ? 14 : 3, dt); const lean = v.fallen ? v.fallSide * 1.32 : !on ? (hyp(f, l) < 1.2 ? -K.rest : 0) : V < 0.6 && grounded && K.foot ? -0.07 : clamp(-Math.atan(f * rate / g) * 1.02 - (v.sliding ? l * 0.02 : 0), -K.maxLean, K.maxLean) + Math.sin(v.t * 1.7) * 0.012 * (1 - sat(V / 4)); v.leanA = damp(v.leanA, lean, v.fallen ? 7 : 9, dt);
  v.lean = v.leanA; orient(v, yaw, -(v.pitchA + 0), v.leanA); if (v.wheelie) { const w = v.wheelie, zc = w > 0 ? zr : zf; orient(v, yaw, -(v.pitchA + w), v.leanA); const rise = -Math.sin(w) * zc; setAt(v, x + s * (zc - Math.cos(w) * zc), y + Math.max(0, rise), z + c * (zc - Math.cos(w) * zc)); } else setAt(v, x, y, z); v.vx = f * s + l * c; v.vz = f * c - l * s; v.wx = v.wz = 0; v.wy = rate; v.speed = f; v.wet = false; v.spinF = (v.spinF + f * dt / K.R) % 6.2831853; v.spinR = (v.spinR + (v.sliding && brk ? 0 : f * dt / K.R + v.go * (mu < 0.6 ? 6 : 0) * dt)) % 6.2831853;
  if (K.pedals) { const w = on && thr > 0.05 && !v.fallen ? 1 : 0; v.pedal = damp(v.pedal || 0, w, 6, dt); const cad = clamp(V / K.pedals, 0.25, 9.5) * (w ? 1 : 0); v.crankA = (v.crankA + cad * v.pedal * dt) % 6.2831853; if (!w && on && V > 0.5) { const t = Math.PI / 2, d = ((t - v.crankA + 9.42478) % 6.2831853) - Math.PI; v.crankA += d * Math.min(1, dt * 3); } }
  const gear = K.speeds ? K.speeds.findIndex((q) => V < q) : -1, lo = gear > 0 ? K.speeds[gear - 1] * 0.55 : 0, hi = gear >= 0 ? K.speeds[gear] : K.top; v.rpm = damp(v.rpm || 0, eng && !K.pedals ? 0.16 + (0.84 * sat((V - lo) / (hi - lo))) * (0.55 + 0.45 * v.go) + (v.contacts ? 0 : v.go * 0.3) : 0, 9, dt); v.hard = 0; if (!v.driver && !v.crew && hyp(f, l) < 0.05 && abs(v.leanA - lean) < 0.02) { v.vx = v.vz = v.vy = v.wy = 0; } void lerp; void smooth;
}
/** Dust, tyre smoke. */
export function effects(v, dt, sp) {
  if (v.camD > 90 || !v.contacts) return; const V = hyp(v.vx, v.vz), K = v.K, r = v.R, x = v.x + r[2] * K.axles[1], z = v.z + r[8] * K.axles[1]; if (soft(v.ground) && V > 4 && Math.random() < dt * V * 1.6) G.fx?.burst?.('smoke', x, v.y + 0.1, z, { n: 1, size: 0.35 + K.mass / 600, speed: 0.7, color: v.ground === SURF.SAND ? 0xcbb68c : v.ground === SURF.GRAVEL ? 0xa39a8a : 0x7c7460 }); if (v.sliding && !soft(v.ground) && V > 4 && K.slides && Math.random() < dt * 26) G.fx?.burst?.('smoke', x, v.y + 0.12, z, { n: 1, size: 0.6, speed: 0.6, color: 0xb9b9b6 }); void sp;
}
export function sound(v, on) {
  if (!v._loop) return; const K = v.K, run = on && v.driver && !v.dead && !v.fallen, V = abs(v.speed || 0); if (K.voice && K.voice !== 'pedals') { const [n, f] = voice(K.voice); if (n) v._loop('engine', n, run && v.engineOn, 0.3 + (v.go || 0) * 0.45, f * (0.5 + (v.rpm || 0) * 1.05)); } else { const [n] = voice('bike_chain'); if (n) v._loop('engine', n, run && V > 0.5, sat(V / 9) * 0.4, 0.5 + V / 9); } v._loop('skid', 'skid_tyre', on && !!v.sliding && V > 4 && v.contacts > 0 && !soft(v.ground), 0.5, 1.15);
}
