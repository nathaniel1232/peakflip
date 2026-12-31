// Shadows of the land itself. The ground meshes carry pavements and kerbs in far more triangles than a hill needs, so they throw no shadow.
// Two plain height grids do it: 4 m cells around the player for the sharp cascades, 16 m cells for the far ones. Only their back sides are drawn, so flat town ground costs nothing.
import * as THREE from 'three';
import { Shadows } from '../render/shadows.js';

const N = 129, SINK = 0.3, STEP = 24; // corners per side, metres below the real ground, rows per frame while a grid moves
const index = () => { const I = new Uint16Array((N - 1) * (N - 1) * 6); let q = 0; for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; I[q++] = a; I[q++] = a + N; I[q++] = a + N + 1; I[q++] = a; I[q++] = a + N + 1; I[q++] = a + 1; } return new THREE.BufferAttribute(I, 1); };
export class Shade {
  constructor(scene, world) {
    this.world = world; const ix = index(), mat = new THREE.MeshBasicMaterial();
    this.g = [[4, 48, (c) => c === 0 || c === 1], [16, 192, (c) => c > 1]].map(([cell, slack, test]) => {
      const g = new THREE.BufferGeometry(), p = new THREE.BufferAttribute(new Float32Array(N * N * 3), 3); g.setAttribute('position', p); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      const m = new THREE.Mesh(g, mat); m.name = 'land shadow'; m.castShadow = true; m.receiveShadow = false; m.matrixAutoUpdate = false; m.intersectsFrustum = () => test(Shadows.cascade); scene.add(m); return { cell, slack, p, x: 1e9, z: 1e9, row: N, n: -1 };
    });
  }
  /** A grid that has fallen behind is measured again, some rows per frame, and handed over when it is complete. New packs count as falling behind. */
  update(x, z, all = false) {
    const packs = this.world.packs.reduce((n, p) => n + (p ? 1 : 0), 0);
    for (const q of this.g) {
      if (q.row >= N) { if (!all && q.n === packs && Math.abs(x - q.x) < q.slack && Math.abs(z - q.z) < q.slack) continue; q.x = Math.round(x / q.cell / 2) * q.cell * 2; q.z = Math.round(z / q.cell / 2) * q.cell * 2; q.row = 0; q.n = packs; }
      const a = q.p.array, h = (N - 1) / 2, end = all ? N : Math.min(N, q.row + STEP); for (; q.row < end; q.row++) for (let i = 0, o = q.row * N * 3, Z = q.z + (q.row - h) * q.cell; i < N; i++, o += 3) { const X = q.x + (i - h) * q.cell; a[o] = X; a[o + 1] = this.world.baseAt(X, Z) - SINK; a[o + 2] = Z; }
      if (q.row >= N) q.p.needsUpdate = true; if (!all) return;
    }
  }
}
