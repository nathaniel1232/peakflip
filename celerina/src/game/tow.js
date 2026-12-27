// A rope only pulls. Whatever is at the other end decides how fast.
import { clamp, wrapAngle } from '../core/math.js';

/** b: a SkiBody. h: { x, y, z, vx, vz } the hook. len: length of the rope. Returns how tight it is (0..1). */
export function pull(b, h, len, dt, { max = 19, stiff = 5.5 } = {}) {
  if (b.sw && !b.air) { b.yaw = wrapAngle(b.yaw + Math.PI); b.sw = false; } const dx = h.x - b.x, dz = h.z - b.z, up = Math.max(0, (h.y ?? b.y) - b.y - 1), d = Math.hypot(dx, dz) || 1, flat = Math.sqrt(Math.max(4, len * len - up * up)), ux = dx / d, uz = dz / d, ex = d - flat; if (ex <= 0) return 0;
  const rel = (h.vx - b.vx) * ux + (h.vz - b.vz) * uz, f = Math.min(max, ex * stiff + Math.max(0, rel) * 4.6); b.vx += ux * f * dt; b.vz += uz * f * dt; if (Math.hypot(b.vx, b.vz) < 2.2) { const q = Math.min(2.4, Math.hypot(h.vx, h.vz)); b.vx = ux * q; b.vz = uz * q; b.yaw += wrapAngle(Math.atan2(ux, uz) - b.yaw) * Math.min(1, dt * 5); } return clamp(f / 6, 0, 1);
}
