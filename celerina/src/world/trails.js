// Tracks pressed into the snow. Two scrolling maps follow the player: a fine one for close range and a wide one so
// your line stays visible from far away. R = how deep, G = loose snow pushed to the sides.
import * as THREE from 'three';
import { fsMaterial, fsPass } from '../render/fsq.js';

const MAX = 1024, BLOCKS = 32;
class Layer {
  constructor(n, size) {
    this.n = n; this.size = size; this.block = size / BLOCKS; this.cx = 1e9; this.cz = 1e9; this.uRect = { value: new THREE.Vector4(1 / size, 0, 0, size) };
    this.rt = new THREE.WebGLRenderTarget(n, n, { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); this.rt.texture.minFilter = THREE.LinearFilter; this.uTex = { value: this.rt.texture }; this.minHalf = size / n * 0.9;
  }
  scroll(r, x, z) {
    const b = this.block, cx = Math.round(x / b) * b, cz = Math.round(z / b) * b, k = this.n / BLOCKS, rt = this.rt; if (cx === this.cx && cz === this.cz) return;
    const clear = (i, j, w, h) => { rt.scissor.set(i, j, w, h); rt.scissorTest = true; r.setRenderTarget(rt); r.clear(true, false, false); };
    if (Math.abs(cx - this.cx) >= this.size || Math.abs(cz - this.cz) >= this.size) clear(0, 0, this.n, this.n);
    else { // only the strips that just came into range
      const s = this.size / 2, wrap = (v) => ((Math.round(v / b) % BLOCKS) + BLOCKS) % BLOCKS; for (let p = this.cx; p < cx - 1e-3; p += b) clear(wrap(p + s) * k, 0, k, this.n); for (let p = this.cx; p > cx + 1e-3; p -= b) clear(wrap(p - s - b) * k, 0, k, this.n); for (let p = this.cz; p < cz - 1e-3; p += b) clear(0, wrap(p + s) * k, this.n, k); for (let p = this.cz; p > cz + 1e-3; p -= b) clear(0, wrap(p - s - b) * k, this.n, k);
    }
    rt.scissorTest = false; rt.scissor.set(0, 0, this.n, this.n); this.cx = cx; this.cz = cz; this.uRect.value.set(1 / this.size, cx, cz, this.size);
  }
}

export class Trails {
  constructor(renderer) {
    this.r = renderer; this.near = new Layer(2048, 102.4); this.far = new Layer(1024, 409.6); this.q = []; this._fade = 0;
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSeg', this.a); g.setAttribute('aShape', this.b); g.setAttribute('aTile', this.c);
    this.mat = new THREE.ShaderMaterial({ defines: { SL_NO_ATMOS: 1 }, uniforms: { uInv: { value: 1 }, uMin: { value: 0 } }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */`attribute vec4 aSeg; attribute vec4 aShape; attribute vec2 aTile; uniform float uInv; uniform float uMin; varying vec2 vP; varying vec4 vS; varying float vL;
        void main() { vec2 d = aSeg.zw - aSeg.xy; float l = length( d ); d = l > 1e-4 ? d / l : vec2( 0., 1. ); float hw = max( aShape.x, uMin ), R = hw * 1.9; vec2 n = vec2( - d.y, d.x ), p = aSeg.xy + d * ( position.y * ( l + 2. * R ) - R ) + n * position.x * R; vP = vec2( position.x * 1.9, ( position.y * ( l + 2. * R ) - R ) / hw ); vL = l / hw; vS = aShape; vS.y *= aShape.x / hw; gl_Position = vec4( ( p * uInv - aTile ) * 2. - 1., 0., 1. ); }`,
      fragmentShader: /* glsl */`varying vec2 vP; varying vec4 vS; varying float vL; void main() { float e = vP.y < 0. ? vP.y : max( vP.y - vL, 0. ), d = vS.z > .5 ? length( vec2( vP.x, e ) ) : abs( vP.x ), k = 1. - smoothstep( .62, 1.05, d ), m = smoothstep( .8, 1.15, d ) * ( 1. - smoothstep( 1.2, 1.85, d ) ); if ( vS.z < .5 ) { float q = 1. - smoothstep( .1, .7, abs( e ) ); k *= q; m *= q; } // no ridges where one piece meets the next
        gl_FragColor = vec4( vS.y * k, vS.w * m, 0., 1. ); }` });
    this.scene = new THREE.Scene(); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fadeMat = fsMaterial('uniform float k; void main() { gl_FragColor = vec4( k, k, 0., 0. ); }', { k: { value: 1 / 255 } }, { blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  }
  /** Press a line into the snow. half: half width in m, depth 0..1 (1 = 34 cm), berm 0..1, round: rounded ends. */
  stamp(x0, z0, x1, z1, half = 0.06, depth = 0.4, berm = 0.3, round = 0) { if (this.q.length < MAX * 8) this.q.push(x0, z0, x1, z1, half, depth, round, berm); }
  /** Footprint or any small oval dent. */
  foot(x, z, rot, half = 0.055, len = 0.17, depth = 0.45) { const a = Math.sin(rot) * len / 2, b = Math.cos(rot) * len / 2; this.stamp(x - a, z - b, x + a, z + b, half, depth, 0.25, 1); }
  /** Falling snow slowly fills the tracks. rate: 0..1 per minute */
  snowfall(rate, dt) { this._fade += rate * dt / 60 * 255; }

  update(focus) {
    const r = this.r, old = r.getRenderTarget(); this.near.scroll(r, focus.x, focus.z); this.far.scroll(r, focus.x, focus.z);
    if (this._fade >= 1) { this.fadeMat.uniforms.k.value = Math.floor(this._fade) / 255; this._fade -= Math.floor(this._fade); fsPass(r, this.fadeMat, this.near.rt); fsPass(r, this.fadeMat, this.far.rt); }
    if (this.q.length) for (const L of [this.near, this.far]) {
      let n = 0; const q = this.q, inv = 1 / L.size, lim = L.size * 0.5; for (let i = 0; i < q.length && n < MAX; i += 8) {
        const R = Math.max(q[i + 4], L.minHalf) * 2, x0 = Math.min(q[i], q[i + 2]) - R, x1 = Math.max(q[i], q[i + 2]) + R, z0 = Math.min(q[i + 1], q[i + 3]) - R, z1 = Math.max(q[i + 1], q[i + 3]) + R; if (Math.abs(q[i] - L.cx) > lim || Math.abs(q[i + 1] - L.cz) > lim) continue;
        for (let u = Math.floor(x0 * inv); u <= Math.floor(x1 * inv); u++) for (let v = Math.floor(z0 * inv); v <= Math.floor(z1 * inv) && n < MAX; v++) { for (let k = 0; k < 4; k++) { this.a.array[n * 4 + k] = q[i + k]; this.b.array[n * 4 + k] = q[i + 4 + k]; } this.c.array[n * 2] = u; this.c.array[n * 2 + 1] = v; n++; }
      }
      if (!n) continue; this.geo.instanceCount = n; for (const [a, k] of [[this.a, 4], [this.b, 4], [this.c, 2]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } this.mat.uniforms.uInv.value = inv; this.mat.uniforms.uMin.value = L.minHalf; r.setRenderTarget(L.rt); r.render(this.scene, this.cam);
    }
    this.q.length = 0; r.setRenderTarget(old);
  }
}
