// Rubber on the road: one mesh with a ring of short dark quads, written once and faded in the shader. One draw call for the whole city.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { patchMaterial } from '../render/globals.js';

const MAX = 900, LIFE = 70; let mesh = null, head = 0, P, A, last = 0; const uT = { value: 0 };
function make(scene) {
  const g = new THREE.BufferGeometry(); P = new Float32Array(MAX * 12); A = new Float32Array(MAX * 8); const I = new Uint16Array(MAX * 6); for (let i = 0; i < MAX; i++) { const k = i * 4; I.set([k, k + 1, k + 3, k, k + 3, k + 2], i * 6); } const N = new Float32Array(MAX * 12); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aSkid', new THREE.BufferAttribute(A, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.75, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }); patchMaterial(m, { key: 'skid', uniforms: { uSkidT: uT }, vertexPars: 'attribute vec2 aSkid; varying float vSkid; uniform float uSkidT;', fragmentPars: 'varying float vSkid;', vertex: { begin_vertex: `vSkid = aSkid.x * clamp( ( ${LIFE}. - uSkidT + aSkid.y ) * .1, 0., 1. );` }, fragment: { color_fragment: 'diffuseColor.a *= vSkid;' } });
  mesh = new THREE.Mesh(g, m); mesh.name = 'skid marks'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false; scene.add(mesh);
}
/** A wheel at x, y, z leaves a mark of strength a (0 = lifts the brush). */
export function skid(v, i, a, x, y, z) {
  const S = v.skids || (v.skids = new Float64Array(24).fill(1e9)), k = i * 6; if (a < 0.05) { S[k] = 1e9; return; } if (v.camD > 120) return; if (!mesh) { const s = G.vehicles?.scene; if (!s) return; make(s); }
  const px = S[k], pz = S[k + 2], dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz; if (d2 > 9) { S[k] = x; S[k + 1] = y; S[k + 2] = z; S[k + 3] = 0; return; } if (d2 < 0.16) return; const l = Math.sqrt(d2), w = v.K.tyre[i < 2 ? 0 : 1] * 0.45, nx = -dz / l * w, nz = dx / l * w, o = head * 12, q = head * 8, up = 0.018, t = G.time, b = S[k + 3] || a * 0.5, ox = S[k + 4] || nx, oz = S[k + 5] || nz, fresh = !S[k + 3];
  P[o] = px + (fresh ? nx : ox); P[o + 1] = S[k + 1] + up; P[o + 2] = pz + (fresh ? nz : oz); P[o + 3] = px - (fresh ? nx : ox); P[o + 4] = S[k + 1] + up; P[o + 5] = pz - (fresh ? nz : oz); P[o + 6] = x + nx; P[o + 7] = y + up; P[o + 8] = z + nz; P[o + 9] = x - nx; P[o + 10] = y + up; P[o + 11] = z - nz; A[q] = A[q + 2] = b * 0.62; A[q + 4] = A[q + 6] = a * 0.62; A[q + 1] = A[q + 3] = A[q + 5] = A[q + 7] = t;
  const g = mesh.geometry; g.attributes.position.addUpdateRange(o, 12); g.attributes.aSkid.addUpdateRange(q, 8); g.attributes.position.needsUpdate = g.attributes.aSkid.needsUpdate = true; head = (head + 1) % MAX; last = t; S[k] = x; S[k + 1] = y; S[k + 2] = z; S[k + 3] = a; S[k + 4] = nx; S[k + 5] = nz;
}
export function skidTime() { if (!mesh) return; uT.value = G.time; mesh.visible = G.time - last < LIFE; }
