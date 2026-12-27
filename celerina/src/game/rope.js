// A few hanging ropes in one draw call: tow ropes, barriers, the line under a cable car.
import * as THREE from 'three';
import { G } from '../core/G.js';

const SEG = 7, A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
export class Ropes {
  constructor(max = 8, color = 0x2a2420, r = 0.013) { const g = new THREE.CylinderGeometry(r, r, 1, 6, 1, true); this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }), max * SEG); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.count = 0; this.n = 0; G.scene.add(this.mesh); }
  begin() { this.n = 0; }
  /** One rope between two points; slack = how far it hangs in the middle. */
  add(ax, ay, az, bx, by, bz, slack = 0.1) { let px = ax, py = ay, pz = az; for (let i = 1; i <= SEG; i++) { const t = i / SEG, x = ax + (bx - ax) * t, y = ay + (by - ay) * t - slack * 4 * t * (1 - t), z = az + (bz - az) * t; A.set(px, py, pz); B.set(x, y, z); D.subVectors(B, A); const l = D.length() || 1e-4; Q.setFromUnitVectors(UP, D.divideScalar(l)); M.compose(A.add(B).multiplyScalar(0.5), Q, S.set(1, l, 1)); this.mesh.setMatrixAt(this.n++, M); px = x; py = y; pz = z; } }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { G.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
