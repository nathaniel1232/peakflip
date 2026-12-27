// Rails and boxes of the snow park: steel, tinted frames, slide surfaces. Built once in place, one draw call for all of them.
import { Mesher, K } from './mountain-build.js';
import { SURF } from './heightfield.js';
import { lerp } from '../core/math.js';

const STEEL = { color: 0xa9aeb2, rough: 0.3, metal: 0.95 }, FRAME = { color: 0x33383d, rough: 0.5, metal: 0.5 };
/** Height of the sliding edge at t = 0..1 along a rail. */
export const railY = (r, t) => lerp(r.a[1], r.b[1], t) + r.arc * Math.sin(Math.PI * t);

/** Adds the surface a skier can stand on. data: { rail: true, a, b, w, kind } */
export function railPatch(world, r) {
  const data = { rail: true, a: r.a, b: r.b, w: r.w, kind: r.kind, arc: r.arc }, surface = SURF.METAL; if (!r.arc) return world.addRamp({ a: r.a, b: r.b, w: r.w, surface, data });
  const ex = r.b[0] - r.a[0], ez = r.b[2] - r.a[2], l2 = ex * ex + ez * ez, l = Math.sqrt(l2), m = r.w / 2; return world.addPatch({ minX: Math.min(r.a[0], r.b[0]) - m, maxX: Math.max(r.a[0], r.b[0]) + m, minZ: Math.min(r.a[2], r.b[2]) - m, maxZ: Math.max(r.a[2], r.b[2]) + m, surface, data, height: (x, z) => { const px = x - r.a[0], pz = z - r.a[2], t = (px * ex + pz * ez) / l2; return t < 0 || t > 1 || Math.abs(px * ez - pz * ex) / l > m ? -Infinity : railY(r, t); } });
}

/** Geometry of all rails, relative to the point c. */
export function railGeometry(world, rails, c) {
  const m = new Mesher(), at = (r, t, u = 0) => { const ex = r.b[0] - r.a[0], ez = r.b[2] - r.a[2], l = Math.hypot(ex, ez), x = r.a[0] + ex * t + ez / l * u, z = r.a[2] + ez * t - ex / l * u; return [x, railY(r, t), z]; }, L = (p, dy = 0) => [p[0] - c[0], p[1] - c[1] + dy, p[2] - c[2]], G = (p) => world.heightAt(p[0], p[2]);
  for (const r of rails) { const tint = r.tint, n = r.arc ? 14 : 2, wide = r.kind === 'box' || r.w > 0.6, k = Math.max(3, Math.round(r.len / 2.1) + 1);
    if (!wide) { const pts = []; const a0 = at(r, -0.35 / r.len), b0 = at(r, 1 + 0.35 / r.len); a0[1] = r.a[1] - 0.26; b0[1] = r.b[1] - 0.26; pts.push(L(a0), L(at(r, -0.12 / r.len), -0.11)); for (let i = 0; i <= n; i++) pts.push(L(at(r, i / n), -0.055)); pts.push(L(at(r, 1 + 0.12 / r.len), -0.11), L(b0)); m.tube(pts, 0.055, 14, STEEL); m.tube(Array.from({ length: n + 1 }, (_, i) => L(at(r, lerp(0.03, 0.97, i / n)), -0.2)), 0.024, 8, { color: tint, rough: 0.4 });
      for (let i = 0; i < k; i++) { const t = lerp(0.06, 0.94, i / (k - 1)), p = at(r, t); for (const s of [-1, 1]) { const q = at(r, t, s * 0.22), g = G(q) - 0.12; m.tube([L(p, -0.09), [q[0] - c[0], g - c[1], q[2] - c[2]]], 0.022, 7, { color: tint, rough: 0.42 }); m.turn([[0.17, -0.03], [0.1, 0.05], [0.03, 0.06]], 7, { x: q[0] - c[0], y: g + 0.12 - c[1], z: q[2] - c[2], color: 0xe6ebf2, rough: 0.92, kind: K.SNOW }); } } continue; }
    const N = r.arc ? 14 : Math.ceil(r.len / 1.5), hw = r.w / 2, sheet = (f, o) => m.sheet(N, 1, f, o), top = { color: 0xd8dee2, rough: 0.34 }, U = (t, u, dy) => L(at(r, t, u), dy); sheet((t, v) => U(t, (v - 0.5) * r.w, 0), top); // upper side first
    for (const s of [-1, 1]) { sheet((t, v) => { const q = at(r, t, s * hw), g = Math.min(q[1] - 0.1, G(q) - 0.15), y = lerp(q[1] - 0.02, g, s > 0 ? v : 1 - v); return [q[0] - c[0], y - c[1], q[2] - c[2]]; }, { color: tint, rough: 0.5 }); sheet((t, v) => { const q = at(r, t, s * (hw + 0.012)), y = q[1] - 0.17 - (s > 0 ? v : 1 - v) * 0.075; return [q[0] - c[0], y - c[1], q[2] - c[2]]; }, { color: 0xf2f4f5, rough: 0.5 }); m.tube(Array.from({ length: N + 1 }, (_, i) => U(i / N, s * hw, -0.012)), 0.021, 8, STEEL); for (let i = 0; i < k; i++) { const p = at(r, lerp(0.02, 0.98, i / (k - 1)), s * (hw + 0.03)), g = G(p); m.box(0.05, Math.max(0.1, p[1] - g), 0.05, { x: p[0] - c[0], y: (p[1] + g) / 2 - c[1] - 0.04, z: p[2] - c[2], ry: r.rot, ...FRAME }); } }
    for (const t of [0, 1]) { const p = at(r, t), g = G(p); m.box(r.w, Math.max(0.12, p[1] - g + 0.1), 0.03, { x: p[0] - c[0], y: (p[1] - 0.03 + g - 0.1) / 2 - c[1], z: p[2] - c[2], ry: r.rot, color: tint, rough: 0.5 }); } }
  return m;
}
