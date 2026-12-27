// Fullscreen pass helper.
import * as THREE from 'three';

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const mesh = new THREE.Mesh(geo, null); mesh.frustumCulled = false;
const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; scene.add(mesh);

export const FS_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

export function fsMaterial(fragmentShader, uniforms = {}, extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra, defines: { SL_NO_ATMOS: 1, ...(extra.defines || {}) } });
}

/** Draws a fullscreen triangle into target (null = canvas). layer selects a 3D or array slice. */
export function fsPass(renderer, material, target = null, layer = 0) {
  mesh.material = material;
  renderer.setRenderTarget(target, layer);
  renderer.render(scene, cam);
}

export function makeRT(w, h, opts = {}) {
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...opts });
}
