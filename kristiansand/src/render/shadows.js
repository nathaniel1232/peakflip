// Four shadow cascades in one 4096 atlas, driven through three's own shadow renderer so instancing, skinning and
// customDepthMaterial keep working. Far cascades refresh less often. Meshes only need castShadow = true.
// limitShadow(mesh, n) keeps small things out of the cascades after n.
import * as THREE from 'three';
import { U } from './globals.js';
import { POLY } from './look.js';

// The low poly look has two maps, 22 and 95 m. Everybody else sees them as numbers 1 and 2 of the four, so the same lists of things fit.
const ATLAS = POLY ? 2048 : 4096, SIZE = ATLAS / 2, COUNT = POLY ? 2 : 4;
const RADII = POLY ? [22, 95] : [13, 42, 150, 520];        // cascade half sizes in metres
const EVERY = POLY ? [1, 4] : [1, 2, 4, 8];                // refresh interval in frames, phased so at most two draw per frame
const PHASE = POLY ? [0, 1] : [0, 0, 1, 3];
const PULL = POLY ? [220, 420] : [420, 520, 760, 1200];    // how far towards the sun casters are collected (low sun throws long shadows)
const NAMED = POLY ? [1, 2] : [0, 1, 2, 3], REACH = POLY ? [0, 2] : [0, 1, 2, 3]; // number of the map for others, and the least limitShadow that still draws into it

const limited = new Set();
/** Draws a mesh only into shadow cascades 0..n (13, 42, 150, 520 m). Forgotten by itself once the mesh has left the scene. */
export function limitShadow(mesh, n) { mesh.userData.maxCascade = n; mesh.castShadow = true; limited.add(mesh); return mesh; }

class CascadeShadow {
  constructor(i, map, reversed) {
    this.i = i; this.map = map; this.mapPass = null; this.reversed = reversed;
    this.mapSize = new THREE.Vector2(SIZE, SIZE); this.radius = 1; this.blurSamples = 8; this.bias = 0; this.normalBias = 0; this.intensity = 1;
    this.autoUpdate = true; this.needsUpdate = true; this.matrix = new THREE.Matrix4(); this._frustum = new THREE.Frustum();
    const R = RADII[i]; this.camera = new THREE.OrthographicCamera(-R, R, R, -R, 0.5, PULL[i] + R * 2.6);
    this.camera._reversedDepth = reversed; this.camera.updateProjectionMatrix();
    this._ext = new THREE.Vector2(2, 2); this._vp = new THREE.Vector4(i % 2, i >> 1, 1, 1); this.center = new THREE.Vector3();
  }
  getFrameExtents() { return this._ext; }
  getViewportCount() { return 1; }
  getViewport() { return this._vp; }
  getCamera() { return this.camera; }
  getFrustum() { return this._frustum; }
  updateMatrices() {
    const c = this.camera, R = RADII[this.i], texel = 2 * R / SIZE;
    // stable light basis, then snap the centre to whole texels so edges do not crawl
    _z.copy(U.uSunDir.value).normalize(); _up.set(0, 1, 0); if (Math.abs(_z.y) > 0.995) _up.set(0, 0, 1);
    _x.crossVectors(_up, _z).normalize(); _y.crossVectors(_z, _x);
    const px = Math.round(this.center.dot(_x) / texel) * texel, py = Math.round(this.center.dot(_y) / texel) * texel, pz = this.center.dot(_z);
    c.position.set(0, 0, 0).addScaledVector(_x, px).addScaledVector(_y, py).addScaledVector(_z, pz + PULL[this.i] + R * 1.3 - R * 0.0);
    c.matrix.makeBasis(_x, _y, _z).setPosition(c.position); c.matrix.decompose(c.position, c.quaternion, c.scale); c.updateMatrixWorld(true);
    _pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this._frustum.setFromProjectionMatrix(_pv, c.coordinateSystem, c.reversedDepth);
    const m = U.uShadowMat.value[this.i];
    if (this.reversed) m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1); else m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    m.multiply(_pv);
  }
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _up = new THREE.Vector3(), _pv = new THREE.Matrix4(), _f = new THREE.Vector3();

export class Shadows {
  constructor(renderer) {
    this.renderer = renderer; this.enabled = true;
    this.reversed = renderer.state.buffers.depth.getReversed();
    const rt = this.rt = new THREE.WebGLRenderTarget(ATLAS, ATLAS, { format: THREE.RedFormat, generateMipmaps: false }); rt.scissorTest = true;
    const d = rt.depthTexture = new THREE.DepthTexture(ATLAS, ATLAS, THREE.UnsignedShortType); d.format = THREE.DepthFormat;
    d.compareFunction = this.reversed ? THREE.GreaterEqualCompare : THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; d.name = 'csm';
    this.lights = RADII.map((_, i) => ({ isDirectionalLight: true, isPointLight: false, name: 'csm' + i, shadow: new CascadeShadow(i, rt, this.reversed) }));
    U.uShadowMap.value = d; U.uShadowTexel.value.fromArray([...RADII.map((r) => 2 * r / SIZE), 1, 1]);
    const b = RADII.map((r, i) => (this.reversed ? 1 : -1) * (2 * r / SIZE) * ((POLY ? [0.9, 1.1] : [0.6, 0.6, 0.8, 1.0])[i] + 0.00004 * (PULL[i] + r * 2.6) / (2 * r / SIZE)) / (PULL[i] + r * 2.6)); U.uShadowBias.value.fromArray([...b, 0, 0]);
    // three clears the whole target otherwise: shadow casters are drawn into their own quadrant only
    renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap;
    this.force = true; this.count = 0; this._lastDir = new THREE.Vector3();
    // The cascades must be drawn inside renderer.render(), so take over the renderer's own shadow hook.
    const sm = renderer.shadowMap; this._orig = sm.render; this._armed = false; this._focus = null;
    sm.render = (lights, scene, camera) => { if (this._armed) { this._armed = false; this._draw(scene, camera, this._focus); } };
  }

  /** Call right before the main scene render. focus: point that must stay inside the sharpest cascade. */
  arm(focus) { U.uShadowOn.value = this.enabled ? 1 : 0; this._armed = this.enabled; this._focus = focus || null; }

  _draw(scene, camera, focus) {
    camera.getWorldDirection(_f);
    const jumped = this._lastDir.distanceToSquared(U.uSunDir.value) > 1e-3; this._lastDir.copy(U.uSunDir.value);
    this.count++;
    for (let i = 0; i < COUNT; i++) {
      if (!(this.force || jumped) && (this.count + PHASE[i]) % EVERY[i]) continue;
      const L = this.lights[i], s = L.shadow, R = RADII[i];
      s.center.copy(camera.position).addScaledVector(_f, R * (POLY ? [0.6, 0.72] : [0.62, 0.72, 0.78, 0.8])[i]);
      if (i === 0 && focus) s.center.lerp(focus, 0.55);
      this.rt.scissor.set((i % 2) * SIZE, (i >> 1) * SIZE, SIZE, SIZE);
      this.renderer.shadowMap.needsUpdate = true;
      Shadows.cascade = NAMED[i]; for (const m of limited) { if (!m.parent) { limited.delete(m); continue; } m.castShadow = REACH[i] <= m.userData.maxCascade; }
      this._orig.call(this.renderer.shadowMap, [L], scene, camera);
    }
    Shadows.cascade = -1; this.renderer.shadowMap.needsUpdate = false; this.force = false;
  }
}
/** Index of the cascade being drawn right now, -1 outside shadow passes. Read it in onBeforeShadow. */
Shadows.cascade = -1;
