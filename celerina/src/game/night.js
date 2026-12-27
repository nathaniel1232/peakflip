// Skiing after dark: torches along the run and a lamp on the forehead.
import { G } from '../core/G.js';
import { clamp } from '../core/math.js';
import { onPiste } from './director.js';

/** Torches down both sides of a piste. tight = [from, to] is a stretch where they stand closer. */
export function torches(d, piste, from, to, { gap = 62, tight = null } = {}) {
  let k = 0; for (let s = from; s < to; s += tight && s > tight[0] && s < tight[1] ? gap * 0.42 : gap) { k++; const q = onPiste(piste, s, (k % 2 ? 1 : -1) * (piste.w * 0.5 + 3.5)); d.prop('torch', q.x, q.z, { dark: k % 2 === 0 }); }
}
/** The beam looks where the skis go, a little late, like a head does. */
export function headlamp(d, p = G.player) {
  const spot = { dx: 0, dy: -0.2, dz: 1, angle: 0.44, penumbra: 0.7 }, L = G.lights.request({ x: p.x, y: p.y + 1.7, z: p.z, color: 0xffeccb, intensity: 1100, range: 75, priority: 9, spot }); let sy = p.yaw;
  const f = () => { const y = Math.hypot(p.vx, p.vz) > 3 ? Math.atan2(p.vx, p.vz) : p.yaw; sy += Math.atan2(Math.sin(y - sy), Math.cos(y - sy)) * 0.14; const s = Math.sin(sy), c = Math.cos(sy), h = p.y + 1.72; spot.dx = s * 16; spot.dz = c * 16; spot.dy = clamp(G.world.heightAt(p.x + s * 16, p.z + c * 16) - h, -22, 6); L.set({ x: p.x + s * 0.2, y: h, z: p.z + c * 0.2, spot }); };
  G.late.add(f); d.offs.push(() => { G.late.delete(f); L.free(); });
}
