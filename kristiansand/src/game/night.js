// The torch: a light in the hand that follows the way you look.
import { G } from '../core/G.js';
import { clamp } from '../core/math.js';

/** d.offs gets the function that puts it out again. */
export function headlamp(d, p = G.player) {
  const spot = { dx: 0, dy: -0.2, dz: 1, angle: 0.44, penumbra: 0.7 }, L = G.lights.request({ x: p.x, y: p.y + 1.5, z: p.z, color: 0xffeccb, intensity: 700, range: 45, priority: 9, spot }); let sy = p.yaw;
  const f = () => { const y = Math.hypot(p.vx, p.vz) > 3 ? Math.atan2(p.vx, p.vz) : p.yaw; sy += Math.atan2(Math.sin(y - sy), Math.cos(y - sy)) * 0.14; const s = Math.sin(sy), c = Math.cos(sy), h = p.y + 1.5; spot.dx = s * 14; spot.dz = c * 14; spot.dy = clamp(G.world.topAt(p.x + s * 14, p.z + c * 14, p.y + 1) - h, -14, 3); L.set({ x: p.x + s * 0.3, y: h, z: p.z + c * 0.3, spot }); };
  G.late.add(f); d.offs.push(() => { G.late.delete(f); L.free(); });
}
