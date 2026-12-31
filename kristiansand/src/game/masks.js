// Papier-mâché heads for people who would rather not be recognised: a gull with opinions and a cod without any.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Kit } from '../core/kit.js';
import { addKinds } from './props.js';

const MAKE = {
  gull(k, tint = 0) {
    const w = tint ? 0xe9e6dc : 0xf4f3ee, grey = tint ? 0x5b626b : 0x8d98a3, beak = 0xe6b12e;
    k.ball(0.168, { y: 0.112, sx: 1.0, sy: 1.08, sz: 1.08, color: w, mat: 'satin', n: 30 }).ball(0.12, { y: 0.2, z: -0.045, sx: 1.12, sy: 0.72, sz: 1.05, color: grey, mat: 'satin', n: 24 }).ball(0.1, { y: 0.055, z: 0.1, sx: 1.15, sy: 0.9, color: w, mat: 'satin', n: 22 });
    // the beak: a long upper half that hooks down over a short lower one, with the red spot
    k.pipe([[0, 0.1, 0.15], [0, 0.108, 0.24], [0, 0.098, 0.33], [0, 0.062, 0.375]], 0.036, { color: beak, mat: 'gloss', n: 14, seg: 18, sx: 0.85 }).ball(0.036, { y: 0.06, z: 0.375, sy: 1.1, color: beak, mat: 'gloss', n: 14 }).pipe([[0, 0.062, 0.14], [0, 0.052, 0.24], [0, 0.05, 0.315]], 0.024, { color: 0xd9a024, mat: 'gloss', n: 12, seg: 12 }).ball(0.017, { y: 0.036, z: 0.3, color: 0xb3261e, mat: 'gloss', n: 12 });
    for (const s of [-1, 1]) k.ball(0.036, { x: s * 0.115, y: 0.158, z: 0.112, color: 0xf1d873, mat: 'gloss', n: 18 }).ball(0.019, { x: s * 0.132, y: 0.158, z: 0.133, color: 0x14110d, mat: 'gloss', n: 14 }).ball(0.006, { x: s * 0.138, y: 0.168, z: 0.147, color: 0xffffff, mat: 'gloss', n: 8 }).ring(0.037, 0.006, { x: s * 0.117, y: 0.158, z: 0.114, ry: s * 0.75, color: 0xb3261e, mat: 'satin', n: 20 }).box(0.075, 0.014, 0.05, { x: s * 0.118, y: 0.194, z: 0.118, rz: -s * 0.42, ry: s * 0.7, color: w, mat: 'satin', r: 0.006 });
    for (let i = 0; i < 3; i++) k.pipe([[(i - 1) * 0.02, 0.29, -0.03], [(i - 1) * 0.035, 0.33, -0.05 - i * 0.012], [(i - 1) * 0.05, 0.345, -0.09]], 0.007, { color: w, mat: 'satin', n: 6, seg: 8 }); k.ring(0.12, 0.007, { y: -0.055, rx: Math.PI / 2, color: 0x8a6a42, mat: 'cloth' }); return k;
  },
  cod(k, tint = 0) {
    const back = tint ? 0x5f6b52 : 0x7a7350, side = tint ? 0x8d9677 : 0xa89c72, pale = 0xe6dfc6;
    k.ball(0.172, { y: 0.115, z: 0.02, sx: 0.92, sy: 1.12, sz: 1.22, color: side, mat: 'gloss', n: 30 }).ball(0.14, { y: 0.2, z: 0.0, sx: 0.88, sy: 0.78, sz: 1.32, color: back, mat: 'gloss', n: 24 }).ball(0.13, { y: 0.03, z: 0.08, sx: 0.95, sy: 0.72, sz: 1.2, color: pale, mat: 'gloss', n: 24 });
    k.ring(0.066, 0.02, { y: 0.075, z: 0.225, rx: 0.25, sx: 1.15, sy: 0.75, color: 0xd9b9a0, mat: 'gloss', n: 24 }).ball(0.058, { y: 0.075, z: 0.215, sx: 1.05, sy: 0.7, sz: 0.4, color: 0x2a1512, mat: 'matte', n: 16 }).pipe([[0, -0.01, 0.2], [0, -0.045, 0.215], [0.004, -0.085, 0.2]], 0.006, { color: pale, mat: 'satin', n: 6, seg: 8 });
    for (const s of [-1, 1]) k.ball(0.044, { x: s * 0.118, y: 0.175, z: 0.128, color: 0xe9e4cf, mat: 'gloss', n: 20 }).ball(0.026, { x: s * 0.142, y: 0.176, z: 0.146, color: 0x101010, mat: 'gloss', n: 14 }).ball(0.008, { x: s * 0.153, y: 0.19, z: 0.16, color: 0xffffff, mat: 'gloss', n: 8 }).pipe([[s * 0.13, 0.21, -0.05], [s * 0.165, 0.11, -0.03], [s * 0.13, 0.01, -0.04]], 0.009, { color: back, mat: 'satin', n: 6, seg: 12 }).slab([[0, -0.05], [0.11, -0.085], [0.13, -0.02], [0.11, 0.05], [0, 0.03]], 0.008, { x: s * 0.13, y: 0.06, z: -0.07, ry: s > 0 ? 0.9 : Math.PI - 0.9, color: back, mat: 'satin', bevel: 0.002 });
    k.slab([[-0.12, 0], [-0.08, 0.07], [0, 0.095], [0.09, 0.05], [0.12, 0]], 0.008, { x: 0.004, y: 0.29, z: -0.02, ry: Math.PI / 2, color: back, mat: 'satin', bevel: 0.002 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.06 + (i % 4) * 0.022; k.ball(0.012, { x: Math.sin(a) * r * 1.35, y: 0.275 - Math.abs(Math.sin(a)) * 0.075, z: Math.cos(a) * r + 0.0, sy: 0.35, color: 0x4a452f, mat: 'gloss', n: 8 }); } k.ring(0.12, 0.007, { y: -0.055, rx: Math.PI / 2, color: 0x8a6a42, mat: 'cloth' }); return k;
  },
};
export const MASKS = Object.keys(MAKE);
addKinds({ gullhead(k) { MAKE.gull(k); return { hx: 0.17, hy: 0.17, hz: 0.2 }; }, codhead(k) { MAKE.cod(k); return { hx: 0.17, hy: 0.17, hz: 0.2 }; } });
/** A head as an object for a table or a car boot. */
export const maskMesh = (kind = 'gull', tint = 0) => (MAKE[kind] || MAKE.gull)(new Kit(), tint).build();

const T = new THREE.Matrix4();
export class Mask {
  constructor(who, kind = 'gull', tint = 0) { this.who = who; this.group = maskMesh(kind, tint); this.group.matrixAutoUpdate = false; this.group.traverse((o) => { o.frustumCulled = false; }); G.scene.add(this.group); who.masked = true; this.late = () => this._follow(); G.late.add(this.late); this._follow(); }
  _follow() { const c = this.who.char; if (!c?.bone || this.who.removed) { this.group.visible = false; return; } c.bone('head', T); this.group.visible = T.elements[15] === 1 && Math.abs(T.elements[0]) + Math.abs(T.elements[1]) + Math.abs(T.elements[2]) > 0.1 && c.visible !== false; this.group.matrix.copy(T); this.group.matrixWorldNeedsUpdate = true; }
  /** The two leads swap places: the mask stays with the body that wears it. */
  give(who) { this.who.masked = false; this.who = who; who.masked = true; }
  remove() { if (this.gone) return; this.gone = true; G.late.delete(this.late); this.who.masked = false; G.scene.remove(this.group); this.group.traverse((o) => o.geometry?.dispose?.()); }
}
