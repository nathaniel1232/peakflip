// Frame of the low poly look: the scene goes into one picture with smooth edges, one cheap pass puts it on the screen. Nothing else.
// Stands in for Pipeline (pipeline.js) and has the same outside.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from './globals.js';
import { fsMaterial, fsPass, makeRT } from './fsq.js';
import { Pipeline } from './pipeline.js';

export class PolyPipeline extends Pipeline {
  constructor(canvas, opts = {}) { super(canvas, { samples: 4, scale: 0.88, maxPixels: 1.7e6, ...opts }); this.minScale = 0.5; this.maxCanvas = 2.4e6; this.fxScene = new THREE.Group(); this.fxScene.name = 'fx'; this.fx.contrast = 1; }

  _materials() {
    const px = this.px = { value: new THREE.Vector2() }; this.mFinal = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tE; uniform float uTime; uniform vec4 uA; uniform vec4 uB; uniform vec4 uC; uniform vec4 uD; uniform float uAsp;
      void main() {
        vec2 uv = vUv, ctr = uv - .5; float dr = uA.x;
        if ( dr > .001 ) { uv += vec2( sin( uv.y * 7. + uTime * 1.3 ), cos( uv.x * 6. + uTime * 1.1 ) ) * .011 * dr; uv = .5 + ( uv - .5 ) * ( 1. - .035 * dr * ( 1. + sin( uTime * .9 ) ) ); }
        if ( uD.w > .001 ) uv += vec2( sin( uv.y * 31. + uTime * 1.7 ), sin( uv.x * 27. - uTime * 1.4 ) ) * .0035 * uD.w;
        vec3 c = textureLod( tC, uv, 0. ).rgb; if ( dr > .05 ) c = mix( c, textureLod( tC, uv + vec2( sin( uTime * .8 ), cos( uTime * .63 ) ) * .016 * dr, 0. ).rgb, .38 * min( dr * 1.4, 1. ) );
        c = c * texelFetch( tE, ivec2( 0 ), 0 ).r * uC.y + uB.x;
        c = mix( c, .72 + .28 * ( 1. - exp( - ( c - .72 ) / .28 ) ), step( .72, c ) );          // bright things roll off softly, the rest keeps its colour
        float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = max( vec3( 0. ), l + ( c - l ) * uC.w * 1.08 * ( 1. - uA.w ) ); c = max( vec3( 0. ), ( c - .18 ) * uC.z + .18 );
        c = mix( c, vec3( .62, .70, .80 ), uA.z * smoothstep( .3, .8, length( ctr * vec2( 1.15, 1.35 ) ) ) * .8 );
        float vg = dot( ctr, ctr ) * 1.25; c *= 1. - uB.y * .55 * smoothstep( .12, .75, vg ); c = mix( c, c * vec3( .75, .12, .10 ) + vec3( .08, 0., 0. ), uA.y * smoothstep( .05, .5, vg ) );
        c = mix( c * 12.92, 1.055 * pow( max( c, 1e-5 ), vec3( 1. / 2.4 ) ) - .055, step( .0031308, c ) );
        c *= 1. - uD.x; c *= step( uD.y, vUv.y ) * step( uD.y, 1. - vUv.y ); gl_FragColor = vec4( c, 1. );
      }`, { tC: { value: null }, tE: { value: null }, uTime: U.uTime, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector4() }, uD: { value: new THREE.Vector4() }, uAsp: { value: 1.7 } });
    // how bright the picture is: 144 dots of it, one pixel, followed slowly
    this.mExp = fsMaterial(/* glsl */`uniform sampler2D tC; uniform sampler2D tP; uniform float uDt; uniform float uReset; uniform vec4 uLim;
      void main() { float s = 0., w = 0.; for ( int y = 0; y < 9; y ++ ) for ( int x = 0; x < 16; x ++ ) { vec2 uv = ( vec2( x, y ) + .5 ) / vec2( 16., 9. ), d = uv - vec2( .5, .45 ); float k = mix( .45, 1., exp( - dot( d, d ) * 6. ) ); s += log( clamp( dot( textureLod( tC, uv, 0. ).rgb, vec3( .2126, .7152, .0722 ) ), .004, 4. ) ) * k; w += k; }
        float L = exp( s / w ), t = clamp( uLim.z / pow( L, uLim.w ), uLim.x, uLim.y ), p = texelFetch( tP, ivec2( 0 ), 0 ).r; gl_FragColor = vec4( uReset > .5 ? t : p * pow( t / max( p, 1e-4 ), 1. - exp( - uDt * ( t > p ? .9 : 2.2 ) ) ), L, 0., 1. ); }`, { tC: { value: null }, tP: { value: null }, uDt: { value: 0.016 }, uReset: { value: 1 }, uLim: { value: new THREE.Vector4(0.8, 2.6, 0.62, 0.42) } });
    this.expA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); this.expB = this.expA.clone(); this.expReset = 1;
  }

  resize(cssW, cssH, dpr = 1) {
    const W = cssW * dpr, H = cssH * dpr, k = Math.min(1, Math.sqrt(Math.min(this.maxCanvas, this.maxPixels * 1.4) / (W * H))), even = (v, lo) => Math.max(lo, Math.round(v / 2) * 2), cw = even(W * k, 64), ch = even(H * k, 64), q = Math.min(1, Math.sqrt(this.maxPixels / (cw * ch))) * this.scale, w = even(cw * q, 48), h = even(ch * q, 48); this._css = [cssW, cssH, dpr];
    if (cw !== this.cw || ch !== this.ch) { this.cw = this.ow = cw; this.ch = this.oh = ch; this.renderer.setSize(cw, ch, false); }
    if (w === this.w && h === this.h && this.samples === this._sam) return; this.w = w; this.h = h; this._sam = this.samples; this.main?.dispose();
    this.main = makeRT(w, h, { ...(this.small ?? (this.small = this._small())), samples: this.samples, depthBuffer: true });
  }
  /** Far too slow: two steps smaller at once, so that nobody waits long for a smooth picture. The rest as in the detailed look. */
  adapt(ms, target = 16.9) {
    if (this.dynamic && this._css) { this._now = (this._now ?? ms) * 0.88 + ms * 0.12; this._wait = (this._wait || 0) + Math.min(ms, 200); if (this._wait > 700 && this._now > 30 && this.scale > this.minScale + 0.02 && !(this.gpuMs && this.gpuMs < 14)) { this._wait = 0; this._avg = 0; this._ad = 0; this._try = null; this.scale = Math.max(this.minScale, this.scale > 0.8 ? 0.67 : this.minScale); this.resize(...this._css); return; } }
    super.adapt(ms, target);
  }
  /** Four bytes a pixel where the graphics card can draw into it, else eight. */
  _small() { const gl = this.renderer.getContext(); return gl.getExtension('EXT_color_buffer_float') ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : {}; }

  cut(resetExposure = true) { if (resetExposure) this.expReset = 1; this.shadows.force = true; }

  render(scene, camera, dt) {
    const r = this.renderer, f = this.fx; r.info.reset(); this._tBegin(); this.frame++; if (this.fxScene.parent !== scene) scene.add(this.fxScene); camera.updateMatrixWorld();
    if (this.reversed && camera.reversedDepth !== true) { camera._reversedDepth = true; camera.updateProjectionMatrix(); }
    U.uRes.value.set(this.w, this.h, 1 / this.w, 1 / this.h); U.uFrame.value = 0; this.shadows.arm(this.focusPos);
    r.setRenderTarget(this.main); r.clear(true, true, false); r.render(scene, camera);
    const e = this.mExp.uniforms; e.tC.value = this.main.texture; e.tP.value = this.expA.texture; e.uDt.value = Math.min(G.rawDt, 0.1); e.uReset.value = this.expReset; fsPass(r, this.mExp, this.expB); { const t = this.expA; this.expA = this.expB; this.expB = t; } this.expReset = 0;
    const n = this.mFinal.uniforms; n.tC.value = this.main.texture; n.tE.value = this.expA.texture; n.uA.value.set(f.drunk, f.hurt, f.frost, f.desat); n.uB.value.set(f.flash, f.vignette, 0, 0); n.uC.value.set(0, f.exposure, f.contrast, f.saturation); n.uD.value.set(f.fade, f.letterbox, f.speed, f.water); fsPass(r, this.mFinal, null); this._tEnd();
  }
}
