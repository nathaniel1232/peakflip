// A jump made of snow, wherever one is needed. What you see is sampled from what you ride on.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { snowy, patchMaterial } from '../render/globals.js';

let mat = null;
export class SnowRamp {
  /** rot: direction of the jump. w, len: size of the run-up. h: height of the lip. land: length of the flat top behind it. */
  constructor({ x, z, rot, w = 7, len = 9, h = 2.1, land = 12 }) {
    const q = this.q = { x, z, rot, w, len, h, land }; this.x = x; this.z = z; G.world.addKicker(q); const W = G.world, rise = q.patch.rise, tail = land * 1.35 + 5, hw = w / 2 + 3.6, fx = Math.sin(rot), fz = Math.cos(rot), nu = 34, nv = 84, P = [], N = [], I = [], H = (px, pz) => { const r = rise(px, pz); return W.heightAt(px, pz) + (r > 0.004 ? r : -0.05); };
    // rows are packed closely round the lip, where the snow breaks off sharply
    const V = []; for (let j = 0; j <= nv; j++) { const t = j / nv; V.push(t < 0.36 ? -len - 0.8 + (t / 0.36) * (len + 0.8) : t < 0.42 ? ((t - 0.36) / 0.06) * 0.6 : 0.6 + ((t - 0.42) / 0.58) * (land + tail + 0.4)); }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i / nu * 2 - 1) * hw, v = V[j], px = x + fx * v - fz * u, pz = z + fz * v + fx * u, e = 0.12, y = H(px, pz), gx = (H(px + e, pz) - H(px - e, pz)) / (2 * e), gz = (H(px, pz + e) - H(px, pz - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz); P.push(px - x, y - q.y, pz - z); N.push(-gx * l, l, -gz * l); if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, c, b, d, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); mat ??= snowy(patchMaterial(new THREE.MeshStandardMaterial({ color: 0xf1f5fa, roughness: 0.86, side: THREE.DoubleSide }), { key: 'snow-ramp' }), 1); this.mesh = new THREE.Mesh(g, mat); this.mesh.position.set(x, q.y, z); this.mesh.receiveShadow = this.mesh.castShadow = true; G.scene.add(this.mesh);
  }
  remove() { if (this.gone) return; this.gone = true; G.world.removePatch(this.q.patch); G.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
}
