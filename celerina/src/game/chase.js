// Driving after somebody: simple steering that any ground vehicle understands.
import { G } from '../core/G.js';
import { clamp, wrapAngle } from '../core/math.js';

/** Head for a point at a wanted speed. */
export function steerTo(c, x, z, want) { const e = wrapAngle(Math.atan2(x - c.x, z - c.z) - c.yaw), k = c.in, dv = want - c.speed; k.steer = clamp(-e * 2.1, -1, 1); k.throttle = clamp(dv * 0.4 + 0.25, 0, 1); k.brake = dv < -2 ? clamp(-dv * 0.2, 0, 1) : 0; k.hand = 0; }
/**
 * One frame of a pursuit. n: the driver. T: what they are after ({ x, z, vx, vz, yaw, speed }). side: -1 or 1, the flank they try.
 * onRam(n, c) is called when they touch it, at most every rest seconds.
 */
export function pursue(n, T, dt, { side = 1, wide = 1.7, wait = 3, rest = 2.4, top = 27, reach = 2.6, onRam = null } = {}) {
  const c = n.vehicle; if (!c || c.dead) return true; const v = Math.hypot(T.vx, T.vz), yaw = v > 2 ? Math.atan2(T.vx, T.vz) : T.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw), out = n.near ? wide : wide + 2, back = n.near ? -0.3 : 4.5, x = T.x - sy * back - cy * side * out + T.vx * 0.55, z = T.z - cy * back + sy * side * out + T.vz * 0.55, dist = Math.hypot(c.x - T.x, c.z - T.z), al = (T.x - c.x) * sy + (T.z - c.z) * cy;
  steerTo(c, x, z, clamp(v + (al - back) * 0.7, 6, top)); n.huntT = (n.huntT || 0) + dt; if (dist < 6.5 && n.huntT > wait) n.near = true; if (dist < reach && !(n.ramT > G.time)) { n.ramT = G.time + rest; onRam?.(n, c, side); } return false;
}
