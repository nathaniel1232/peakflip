// Papier-mâché heads for people who would rather not be recognised.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { Kit } from '../core/kit.js';

const MAKE = {
  marmot(k, tint = 0) {
    const fur = tint ? 0x7f6a55 : 0xa27c50, pale = 0xdcc8a6, dark = 0x33241a;
    k.ball(0.168, { y: 0.115, z: 0.0, sx: 1.03, sy: 1.1, sz: 1.04, color: fur, mat: 'satin', n: 30 }).ball(0.11, { y: 0.05, z: 0.118, sx: 1.1, sy: 0.84, sz: 0.9, color: pale, mat: 'satin', n: 26 }).ball(0.034, { y: 0.1, z: 0.212, sx: 1.3, sy: 0.86, color: dark, mat: 'gloss', n: 18 });
    for (const s of [-1, 1]) { k.ball(0.072, { x: s * 0.062, y: 0.022, z: 0.138, sy: 0.92, color: pale, mat: 'satin', n: 20 }).ball(0.024, { x: s * 0.083, y: 0.165, z: 0.141, color: 0x120d0a, mat: 'gloss', n: 16 }).ball(0.007, { x: s * 0.077, y: 0.174, z: 0.163, color: 0xffffff, mat: 'gloss', n: 8 }).ball(0.034, { x: s * 0.142, y: 0.232, z: -0.018, sz: 0.55, color: fur, mat: 'satin', n: 16 }).ball(0.02, { x: s * 0.144, y: 0.234, z: 0.0, sz: 0.5, color: 0xc49a86, mat: 'matte', n: 12 }).ball(0.03, { x: s * 0.084, y: 0.2, z: 0.122, sx: 1.25, sy: 0.4, color: dark, mat: 'matte', n: 12 }); for (let i = 0; i < 3; i++) k.pipe([[s * 0.07, 0.045 - i * 0.012, 0.205], [s * 0.15, 0.055 - i * 0.02, 0.215], [s * 0.215, 0.052 - i * 0.032, 0.19]], 0.0016, { color: 0x4a3a2a, n: 4, seg: 6 }); }
    k.box(0.021, 0.046, 0.008, { x: -0.012, y: -0.018, z: 0.204, color: 0xf3ead2, mat: 'gloss', r: 0.003 }).box(0.021, 0.046, 0.008, { x: 0.012, y: -0.018, z: 0.204, color: 0xf3ead2, mat: 'gloss', r: 0.003 }).ring(0.118, 0.007, { y: -0.055, rx: Math.PI / 2, color: 0x8a6a42, mat: 'cloth' }); return k;
  },
};
const T = new THREE.Matrix4();
export class Mask {
  constructor(who, kind = 'marmot', tint = 0) { this.who = who; this.group = MAKE[kind](new Kit(), tint).build(); this.group.matrixAutoUpdate = false; this.group.traverse((o) => { o.frustumCulled = false; }); G.scene.add(this.group); who.masked = true; this.late = () => this._follow(); G.late.add(this.late); this._follow(); }
  _follow() { const c = this.who.char; if (!c?.bone || this.who.removed) { this.group.visible = false; return; } c.bone('head', T); this.group.visible = T.elements[15] === 1 && Math.abs(T.elements[0]) + Math.abs(T.elements[1]) + Math.abs(T.elements[2]) > 0.1 && c.visible !== false; this.group.matrix.copy(T); this.group.matrixWorldNeedsUpdate = true; }
  /** The two leads swap places: the mask stays with the body that wears it. */
  give(who) { this.who.masked = false; this.who = who; who.masked = true; }
  remove() { if (this.gone) return; this.gone = true; G.late.delete(this.late); this.who.masked = false; G.scene.remove(this.group); this.group.traverse((o) => o.geometry?.dispose?.()); }
}
