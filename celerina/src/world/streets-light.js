// Light of the streets: halos of lamps and fairy lights, wires and ropes, and the lamp map (light on the ground, baked once).
import * as THREE from 'three';
import { U } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { SU, glowMaterial, wireMaterial } from './streets-mat.js';
import { TAU, clamp, smooth } from '../core/math.js';

const C = new THREE.Color();
export class StreetLight {
  constructor(world, group) { this.world = world; this.group = group; this.P = []; this.C = []; this.A = []; this.B = []; this.W = []; this.K = []; }
  /** Halo at a point. r: radius in metres, k: brightness, seed 0..1: when it comes on */
  glow(x, y, z, r, hex = 0xffc27a, k = 1, seed = 0) { C.setHex(hex); this.P.push(x, y, z, r); this.C.push(C.r * k, C.g * k, C.b * k, seed); }
  wire(a, b, r = 0.01, sag = 0, hex = 0x14171a) { C.setHex(hex); this.A.push(...a); this.B.push(...b); this.W.push(r, sag, 0, 0); this.K.push(C.r, C.g, C.b); }
  /** Fairy lights along a hanging wire. Gives back the points of the bulbs. */
  strand(a, b, { sag = 0.6, step = 0.42, hex = 0xffb765, r = 0.2, k = 1, seed = 0, wire = 0x1c1f22 } = {}) { this.wire(a, b, 0.007, sag, wire); const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(L / step)), out = []; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t) - 0.03, a[2] + (b[2] - a[2]) * t]; this.glow(p[0], p[1], p[2], r, hex, k, seed); out.push(p); } return out; }
  flush() {
    const add = (g, mat, n, name) => { g.instanceCount = n; const m = new THREE.Mesh(g, mat); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; this.group.add(m); return m; };
    if (this.W.length) { const g = new THREE.InstancedBufferGeometry(), p = [], ix = [], N = 8; for (let i = 0; i <= N; i++) p.push(-1, i / N, 0, 1, i / N, 0); for (let i = 0; i < N; i++) { const a = i * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.setAttribute('aA', new THREE.InstancedBufferAttribute(Float32Array.from(this.A), 3)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(Float32Array.from(this.B), 3)); g.setAttribute('aW', new THREE.InstancedBufferAttribute(Float32Array.from(this.W), 4)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(Float32Array.from(this.K), 3)); add(g, wireMaterial(), this.W.length / 4, 'street-wires').receiveShadow = true; }
    if (this.P.length) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(Float32Array.from(this.P), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(Float32Array.from(this.C), 4)); this.glowMat = glowMaterial(); const m = this.glows = add(g, this.glowMat, this.P.length / 4, 'street-glow'); m.renderOrder = 6; }
    this.count = { wires: this.W.length / 4, glows: this.P.length / 4 };
  }
  /** Runs with the day. Lamps come on one after the other around sunset. */
  update(cam, h) { const n = U.uNight.value, on = smooth(0.1, 0.62, n); U.uLampOn.value = smooth(0.14, 0.7, n); SU.uLampK.value = on; SU.uPixel.value = 2 * Math.tan((cam?.fov || 55) * Math.PI / 360) / Math.max(200, h || 720); if (this.glows) this.glows.visible = on > 0.001; if (this.glowMat) this.glowMat.uniforms.uHaze.value = clamp(0.22 + (U.uHaze?.value || 0) * 400, 0.15, 1); }
}

/** Bakes the light of all lamps into a map of the valley: rgb = light on the ground, a = height of the ground. */
export const RECT_M = { x0: -650, z0: -920, x1: 2150, z1: 1880 };
export function bakeLampMap(renderer, world, lamps, net, size = 2048) {
  const t0 = performance.now(), R = RECT_M, w = R.x1 - R.x0, h = R.z1 - R.z0, L = lamps.filter((l) => l && l.x > R.x0 && l.x < R.x1 && l.z > R.z0 && l.z < R.z1 && (l.power ?? 1) > 0), n = L.length; if (!n) return null; const A = 64;
  // how far the light gets in every direction before a house stands in the way
  const reach = new Float32Array(A * n); for (let i = 0; i < n; i++) { const l = L[i], r = l.r || 8, inside = net.houseAt(l.x, l.z, -0.2); for (let a = 0; a < A; a++) { const g = a / A * TAU, sx = Math.sin(g), sz = Math.cos(g); let d = 0.5, hit = 99; if (!inside) for (; d < r; d += 0.75) if (net.houseAt(l.x + sx * d, l.z + sz * d, -0.1)) { hit = d; break; } reach[i * A + a] = hit; } }
  const tex = new THREE.DataTexture(reach, A, n, THREE.RedFormat, THREE.FloatType); tex.needsUpdate = true; const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); rt.texture.name = 'lamp-map';
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const bg = new THREE.Mesh(quad, new THREE.ShaderMaterial({ defines: { SL_NO_ATMOS: 1 }, depthTest: false, depthWrite: false, uniforms: { tH: { value: G_H.tex }, r: { value: new THREE.Vector4(R.x0, R.z0, w, h) } }, vertexShader: 'varying vec2 v; void main() { v = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: 'uniform highp sampler2D tH; uniform vec4 r; varying vec2 v; void main() { gl_FragColor = vec4( 0., 0., 0., texture2D( tH, ( r.xy + v * r.zw + 2560. ) / 5120. ).r ); }' })); bg.frustumCulled = false; bg.renderOrder = 0; scene.add(bg);
  const g = new THREE.InstancedBufferGeometry(), P = new Float32Array(n * 4), K = new Float32Array(n * 4); L.forEach((l, i) => { const gy = world.heightAt(l.x, l.z); P.set([l.x, l.z, l.r || 8, clamp(l.y - gy, 0.9, 9)], i * 4); if (Array.isArray(l.color)) C.setRGB(...l.color); else C.setHex(l.color ?? 0xffc080); const p = (l.power ?? 1); K.set([C.r * p, C.g * p, C.b * p, i], i * 4); }); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(K, 4)); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({ defines: { SL_NO_ATMOS: 1 }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { tR: { value: tex }, r: { value: new THREE.Vector4(R.x0, R.z0, 1 / w, 1 / h) } },
    vertexShader: 'attribute vec4 iP; attribute vec4 iC; uniform vec4 r; varying vec2 vD; varying vec4 vP; varying vec4 vC; void main() { vD = position.xy * ( iP.z + 1.5 ); vP = iP; vC = iC; vec2 u = ( iP.xy + vD - r.xy ) * r.zw; gl_Position = vec4( u * 2. - 1., 0., 1. ); }',
    fragmentShader: `uniform highp sampler2D tR; varying vec2 vD; varying vec4 vP; varying vec4 vC; void main() { float d = length( vD ), q = clamp( 1. - d * d / ( vP.z * vP.z ), 0., 1. ); if ( q <= 0. ) discard; float a = atan( vD.x, vD.y ) / 6.2831853; a = fract( a ) * ${A}.; int i = int( vC.w + .5 ), k = int( a ); float f = fract( a ), s0 = texelFetch( tR, ivec2( k % ${A}, i ), 0 ).r, s1 = texelFetch( tR, ivec2( ( k + 1 ) % ${A}, i ), 0 ).r, sh = mix( smoothstep( s0 + 1.6, s0 + .5, d ), smoothstep( s1 + 1.6, s1 + .5, d ), f ); float h = vP.w, e = pow( h * h / ( h * h + d * d ), 1.25 ) * q * q + .05 * q * q; gl_FragColor = vec4( vC.rgb * e * sh, 0. ); }` }), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  const old = renderer.getRenderTarget(), auto = renderer.autoClear, sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.autoClear = true; renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sm; tex.dispose(); mat.dispose(); bg.material.dispose(); g.dispose(); quad.dispose();
  U.uLampMap.value = rt.texture; U.uLampRect.value.set(R.x0, R.z0, 1 / w, 1 / h); return { rt, n, ms: performance.now() - t0 };
}
/** The height texture of the terrain is handed in by the caller. */
export const G_H = { tex: null };
void Shadows;
