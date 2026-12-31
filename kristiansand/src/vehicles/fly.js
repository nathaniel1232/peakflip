// The helicopter. It holds height and stops by itself, so anybody can fly it: W and S tilt, A and D turn, Space up, Ctrl down.
// It lands on roofs, on the ground and, on its emergency floats, on water. At speed it climbs over what stands in the way unless you press down.
import { G } from '../core/G.js';
import { clamp, damp, lerp, moveToward, smooth, wrapAngle } from '../core/math.js';
import { drive, orient, publish, setAt } from './drive.js';

/** What the skids can stand on: ground, roofs, decks, the surface of the sea. */
export const floorAt = (world, x, z, y, step = 1) => { const a = world.topAt(x, z, y, step), w = G.water?.heightAt ? G.water.heightAt(x, z) : world.waterAt ? world.waterAt(x, z) : -Infinity; return w > a ? w : a; };
const CEILING = 900; // metres, the air above is for the airport
const ROTOR = 5.05, HUB = 2.95, TAIL = 5.6;   // main rotor radius and height, distance to the tail rotor
export function fly(v, dt, world, fine) {
  const I = v.in, live = v.engineOn && !v.dead; v.rotor = moveToward(v.rotor || 0, live && !v.broken ? 1 : 0, dt * (live ? 0.34 : v.broken ? 0.5 : 0.13)); v.rotorA = ((v.rotorA || 0) + v.rotor * 41 * dt) % (Math.PI * 2); v.rpm = v.rotor;
  if (v.broken || v.dead) { v.go = 0; drive(v, dt, world, fine); if (!v.contacts) { v.wy = damp(v.wy, v.dead ? 0.5 : 3.2, 1.5, dt); v.vx *= 1 - dt * 0.1; v.vz *= 1 - dt * 0.1; } return; }
  const gy = floorAt(world, v.x, v.z, v.y + 1.5), h = v.y - gy, pw = smooth(0.8, 1, v.rotor), fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), A = v.autopilot; v.high = h; v.fp ??= 0; v.fr ??= 0; v.fy ??= 0;
  let tp = 0, tr = 0, ty = 0, vy = 0, assist = 1; const vf = v.vx * fx + v.vz * fz, vs = v.vx * -fz + v.vz * fx; // vs: + = to the right
  if (A && !v.driver?.isPlayer && live) { // goes where it is told and looks where it is told
    const dx = A.x - v.x, dz = A.z - v.z, d = Math.hypot(dx, dz) || 1, over = clearOf(v, world), want = Math.min(34, d * 0.34) * clamp(1 - (over - v.y - 1) / 9, 0.08, 1), ax = clamp((dx / d * want - v.vx) * 0.75, -5.5, 5.5), az = clamp((dz / d * want - v.vz) * 0.75, -5.5, 5.5), ahead = Math.max(0, world.heightAt(v.x + v.vx * 2, v.z + v.vz * 2), world.heightAt(v.x + v.vx * 4, v.z + v.vz * 4)) + clamp(A.y - world.heightAt(A.x, A.z), 5, 16); tp = clamp((ax * fx + az * fz) / 9.81, -0.42, 0.42); tr = clamp((ax * -fz + az * fx) / 9.81, -0.42, 0.42); vy = clamp((Math.max(A.y, ahead, over) - v.y) * 0.9, -7, 12); ty = clamp(-wrapAngle((A.face ?? v.yaw) - v.yaw) * 1.1, -0.9, 0.9); assist = 0;
  } else if (live && v.driver) {
    const pitch = clamp(I.pitch || 0, -1, 1), turn = clamp(I.steer || 0, -1, 1), lift = clamp(I.lift || 0, -1, 1), fast = smooth(6, 28, Math.abs(vf)); tp = pitch * (I.boost ? 0.5 : 0.4); if (Math.abs(pitch) < 0.05) tp = clamp(-vf * (h < 12 ? 0.05 : 0.034), -0.26, 0.26); tr = turn * lerp(0.1, 0.52, fast) - clamp(vs * 0.05, -0.3, 0.3) * (1 - Math.abs(turn) * 0.6); ty = turn * lerp(1.35, 0.62, fast); vy = lift > 0 ? lift * 8.5 : lift * 7; if (v.y > CEILING) vy = Math.min(vy, (CEILING - v.y) * 0.5);
    if (v.driver.isPlayer && lift >= 0 && h > 1.5 && Math.hypot(v.vx, v.vz) > 9) { if ((v.lookT = (v.lookT || 0) - dt) < 0) { v.lookT = 0.15; v.over = clearOf(v, world, true); } const up = (v.over - v.y) * 0.7; if (up > vy) vy = Math.min(up, 9); } else v.over = -1e4; // over the next roof or hill by itself
  }
  // ground effect: a cushion that makes landing soft
  if (h < 5 && vy < -0.7) vy = Math.max(vy, -(0.9 + h * 1.25)); const hold = v.held || 0; v.held = h < 0.25 && vy <= 0 ? Math.min(1, hold + dt * 2) : 0; const down = v.held >= 0.99;
  const k = 1 - Math.exp(-dt * 3.1); v.fp = lerp(v.fp, down ? 0 : tp * pw, k); v.fr = lerp(v.fr, down ? 0 : tr * pw, k); v.fy = lerp(v.fy, down ? 0 : ty * pw, 1 - Math.exp(-dt * 2.6)); const buzz = (h < 5 ? (1 - h / 5) * 0.012 : 0.004) * pw * (down ? 0.2 : 1), t = G.time;
  if (pw > 0.4 && !down) {
    const ac = 9.81 * 1.35, af = Math.tan(v.fp) * ac - vf * 0.03 - vf * Math.abs(vf) * 0.0011, as = Math.tan(v.fr) * ac - vs * (0.16 + 0.35 * assist); v.vx += (fx * af - fz * as) * dt; v.vz += (fz * af + fx * as) * dt; v.vy += clamp((vy - v.vy) * 2.1, -7.5, 8) * dt * pw - 9.81 * (1 - pw) * dt; if (assist && Math.abs(I.steer || 0) > 0.05 && Math.abs(vf) > 5) { const c = -v.fy * dt * smooth(5, 20, Math.abs(vf)) * 0.75, x = v.vx, z = v.vz; v.vx = x * Math.cos(c) + z * Math.sin(c); v.vz = z * Math.cos(c) - x * Math.sin(c); } // the flight path follows the nose in a turn
  } else { v.vy -= 9.81 * dt * (1 - pw * 0.9); }
  let y = v.y + v.vy * dt, x = v.x + v.vx * dt, z = v.z + v.vz * dt, yaw = v.yaw - v.fy * dt, gp = 0, gr = 0; const g1 = floorAt(world, x, z, y + 1.5); const wet = world.waterAt ? world.waterAt(x, z) > -1e6 && world.topAt(x, z, y + 1.5, 1) < g1 - 0.02 : false; v.afloat = wet && y < g1 + 0.3;
  if (y <= g1 + 0.02) { const hit = -v.vy; y = g1; if (hit > 0.3 && !v.landed) { v.landed = true; v.onLand?.(hit, Math.hypot(v.vx, v.vz)); } v.vy = Math.max(0, v.vy); const fr = Math.exp(-dt * (down ? 9 : 2.5)); v.vx *= fr; v.vz *= fr; } else if (y > g1 + 0.4) v.landed = false;
  if (y < g1 + 1.2 && !wet) { const e = 1.1, s = 1 - (y - g1) / 1.2, a = world.topAt(x + fx * e, z + fz * e, y + 1, 0.6) - world.topAt(x - fx * e, z - fz * e, y + 1, 0.6), b = world.topAt(x + fz * e, z - fx * e, y + 1, 0.6) - world.topAt(x - fz * e, z + fx * e, y + 1, 0.6); gp = -Math.atan2(a, 2 * e) * s; gr = Math.atan2(b, 2 * e) * s; } // skids settle on the slope
  orient(v, yaw, v.fp + gp + Math.sin(t * 9.1) * buzz, v.fr + gr + Math.sin(t * 7.7) * buzz); setAt(v, x, y, z); publish(v); v.lean = v.fr; v.rough = clamp(buzz * 30, 0, 1); v.contacts = down ? 4 : 0; v.reverse = false; v.wx = v.wz = 0; v.wy = -v.fy;
}
/** Height that clears houses, masts and trees where it is now and where it will be in the next four seconds. */
let _top = 0, _gy = 0; const tall = (c) => { const t = c.y + c.hy; if (t > _top && t > _gy + 2.6 && !c.data?.vehicle) _top = t; };
function clearOf(v, world, land = false) { const P = G.physics; _top = -1e4; let g = -1e4; for (let i = land ? 1 : 0; i < 5; i++) { const x = v.x + v.vx * i * 0.8, z = v.z + v.vz * i * 0.8; _gy = world.heightAt(x, z); if (land) g = Math.max(g, world.topAt(x, z, 1e4, 0) + 1); P?.near?.(x, z, i ? 9 : 6.5, tall); } return Math.max(_top, g) + 3.5; }
/** Things a rotor should not touch. Returns true when it did. */
export function rotorCheck(v, world, physics) {
  if (v.rotor < 0.35 || v.broken || (v.high > 45 && v.autopilot)) return false; const R = v.R, hx = v.x + R[1] * HUB, hy = v.y + R[4] * HUB, hz = v.z + R[7] * HUB, tx = v.x - R[2] * TAIL + R[1] * 1.9, ty = v.y - R[5] * TAIL + R[4] * 1.9, tz = v.z - R[8] * TAIL + R[7] * 1.9; let hit = null; const at = (c, x, y, z, r) => { if (hit || c.y - c.hy > y + 0.25 || c.y + c.hy < y - 0.25 || c.data?.vehicle) return; const dx = x - c.x, dz = z - c.z; if (c.type === 'cyl') { if (Math.hypot(dx, dz) < r + c.r) hit = c; return; } const u = Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), w = Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz); if (u * u + w * w < r * r) hit = c; };
  physics.near(hx, hz, ROTOR, (c) => at(c, hx, hy, hz, ROTOR * 0.94)); if (!hit) physics.near(tx, tz, 1, (c) => at(c, tx, ty, tz, 0.9)); if (hit) return 'wall'; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, dx = Math.sin(a) * ROTOR * 0.95, dz = Math.cos(a) * ROTOR * 0.95; if (world.heightAt(hx + dx, hz + dz) > hy - (dx * R[1] + dz * R[7]) / Math.max(0.3, R[4])) return 'ground'; } if (world.heightAt(tx, tz) > ty - 0.85) return 'tail'; return false;
}
export { ROTOR, HUB, TAIL };
