// The cow of the valley, as a toy: rides on the merry-go-round and comes out of the cow launcher. Feet on y = 0, looks along +z.
import { Kit } from '../core/kit.js';

export function cowKit(o = {}) {
  const k = new Kit(), H = 0xe9e2d6, B = 0x6b4128, S = { mat: 'satin' }; k.ball(0.42, { sx: 0.82, sy: 0.86, sz: 1.5, y: 0.95, n: 14, color: H, ...S }); k.ball(0.24, { sx: 0.6, sz: 1.2, x: 0.25, y: 1.0, z: 0.15, color: B, ...S }); k.ball(0.26, { sx: 0.5, sz: 1.1, x: -0.27, y: 1.02, z: -0.3, color: B, ...S }); k.ball(0.2, { sx: 0.9, sz: 1.35, y: 1.42, z: 0.8, color: B, ...S }); k.ball(0.13, { sx: 1.1, sy: 0.85, y: 1.33, z: 1.03, color: 0xd9a79a, ...S }); k.cyl(0.13, 0.2, 0.5, { y: 1.22, z: 0.58, rx: 0.7, color: H, ...S });
  for (const s of [-1, 1]) { k.cyl(0.012, 0.035, 0.22, { x: s * 0.16, y: 1.66, z: 0.72, rz: -s * 0.5, n: 6, color: 0xe8dcc0, ...S }); k.ball(0.09, { sx: 1.5, sy: 0.6, sz: 0.5, x: s * 0.27, y: 1.5, z: 0.7, color: B }); k.ball(0.028, { x: s * 0.13, y: 1.48, z: 0.97, n: 8, color: 0x0d0d0d, mat: 'gloss' }); for (const v of [-0.4, 0.42]) k.cyl(0.075, 0.055, 0.72, { x: s * 0.19, y: 0.4, z: v, rx: v > 0 ? -0.5 : 0.45, n: 8, color: H, ...S }); }
  if (o.saddle) k.box(0.5, 0.09, 0.52, { y: 1.31, z: -0.06, color: 0xb3261e, ...S }); k.ring(0.21, 0.035, { y: 1.2, z: 0.6, rx: 0.9, n: 16, color: 0x2a2c30, ...S }); k.cyl(0.05, 0.085, 0.13, { y: 1.0, z: 0.78, n: 10, color: 0xe0a526, mat: 'metal' }); return k;
}
