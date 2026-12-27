// Shadows cast by whole mountains. For every map texel it stores the height below which the key light is hidden,
// found by repeated doubling along the light direction. Work is spread over many frames.
import * as THREE from 'three';
import { U } from './globals.js';
import { fsMaterial, fsPass, makeRT } from './fsq.js';

const N = 1024;
export class MountainShadow {
  constructor(renderer, terrain) {
    this.r = renderer; const o = { type: THREE.FloatType, format: THREE.RGFormat }, rt = () => makeRT(N, N, o); this.far = [rt(), rt()]; this.loc = [rt(), rt()]; this.out = [0, 1].map(() => makeRT(N, N, { type: THREE.FloatType }));
    const D = { value: new THREE.Vector2() }, T = { value: 1 }; this.D = D; this.T = T;
    this.mFar0 = fsMaterial(`varying vec2 vUv; uniform highp sampler2D t; void main() { vec2 p = vUv * 32000. - 16000.; float k = max( abs( p.x ), abs( p.y ) ); gl_FragColor = vec4( k < 2560. ? -1e5 : texture( t, vUv ).r, 31., 0., 1. ); }`, { t: { value: terrain.tFar } });
    this.mLoc0 = fsMaterial(`varying vec2 vUv; uniform highp sampler2D t; uniform vec2 D; uniform float T; void main() { gl_FragColor = vec4( max( texture( t, vUv + D * 12. / 5120. ).r - 12. * T, texture( t, vUv + D * 9. / 5120. ).r - 9. * T ), 12., 0., 1. ); }`, { t: { value: terrain.tH }, D, T });
    this.mStep = fsMaterial(`varying vec2 vUv; uniform highp sampler2D t; uniform vec2 D; uniform float T; uniform float s; uniform float size; void main() { vec2 a = texture( t, vUv ).rg, q = vUv + D * s / size; if ( q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1. ) { vec2 b = texture( t, q ).rg; b = vec2( b.r - s * T, b.g + s ); if ( b.r > a.r ) a = b; } gl_FragColor = vec4( a, 0., 1. ); }`, { t: { value: null }, D, T, s: { value: 1 }, size: { value: 1 } });
    this.mPack = fsMaterial(`varying vec2 vUv; uniform highp sampler2D tL; uniform highp sampler2D tF; uniform highp sampler2D tP; uniform float T; void main() { vec2 l = texture( tL, vUv ).rg, f = texture( tF, ( vUv * 5120. + 13440. ) / 32000. ).rg; if ( f.r > l.r ) l = f; gl_FragColor = vec4( texture( tP, vUv ).ba, l.r, clamp( l.g * .0078 * ( 1. + T * T ), .7, 40. ) ); }`, { tL: { value: null }, tF: { value: null }, tP: { value: null }, T });
    this.step = 0; this.cur = 0; this.mix = 1; this.dir = new THREE.Vector3(); this.interval = 2.5; this.wait = 0;
  }
  _begin() { this.dir.copy(U.uSunDir.value); const l = Math.max(1e-4, Math.hypot(this.dir.x, this.dir.z)); this.D.value.set(this.dir.x / l, this.dir.z / l); this.T.value = Math.max(0.012, this.dir.y / l); this.step = 1; }
  _pass() {
    const r = this.r, i = this.step++, st = this.mStep.uniforms;
    if (i === 1) return fsPass(r, this.mFar0, this.far[0]); if (i <= 11) { const k = i - 2; st.t.value = this.far[k & 1].texture; st.s.value = 31.25 * 2 ** k * (k > 8 ? 0 : 1); st.size.value = 32000; return fsPass(r, this.mStep, this.far[(k + 1) & 1]); }
    if (i === 12) return fsPass(r, this.mLoc0, this.loc[0]); if (i <= 22) { const k = i - 13; st.t.value = this.loc[k & 1].texture; st.s.value = 6 * 2 ** k; st.size.value = 5120; return fsPass(r, this.mStep, this.loc[(k + 1) & 1]); }
    const n = 1 - this.cur, u = this.mPack.uniforms; u.tL.value = this.loc[0].texture; u.tF.value = this.far[0].texture; u.tP.value = this.out[this.cur].texture; fsPass(r, this.mPack, this.out[n]); this.cur = n; U.uTerrShadow.value = this.out[n].texture; this.mix = 0; U.uTSMix.value = 0; this.step = 0; this.wait = this.interval;
  }
  update(dt) {
    const old = this.r.getRenderTarget(); if (this.mix < 1) { this.mix = Math.min(1, this.mix + dt / (this.interval * 0.95)); U.uTSMix.value = this.mix; }
    if (this.step) { this._pass(); if (this.step) this._pass(); } else if ((this.wait -= dt) <= 0 && this.mix >= 1 && this.dir.distanceToSquared(U.uSunDir.value) > 2e-6) this._begin(); this.r.setRenderTarget(old);
  }
  /** Recompute at once, for time skips and loading. */
  refresh() { const old = this.r.getRenderTarget(); this._begin(); while (this.step) this._pass(); this._begin(); while (this.step) this._pass(); this.mix = 1; U.uTSMix.value = 1; this.wait = this.interval; this.r.setRenderTarget(old); }
}
