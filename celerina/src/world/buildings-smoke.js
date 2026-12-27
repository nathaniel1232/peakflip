// Smoke over the chimneys: every puff follows a fixed path from its place in the list and the time, so nothing has to be updated. One draw.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from '../render/globals.js';

const PUFFS = 9, FAR = 900;
export class Smoke {
  /** list: [{ x, y, z, w }] mouths of the chimneys, w = width in metres. */
  constructor(list, wind) {
    const g = new THREE.InstancedBufferGeometry(), n = list.length * PUFFS, A = new Float32Array(n * 4), B = new Float32Array(n * 4); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    let k = 0; for (const [i, s] of list.entries()) for (let j = 0; j < PUFFS; j++, k++) { const r = Math.sin(i * 91.7 + j * 47.3) * 4375.5, q = r - Math.floor(r); A.set([s.x, s.y, s.z, s.w || 0.8], k * 4); B.set([(j + q * 0.7) / PUFFS, q, 9 + ((i * 7) % 5), 0.75 + 0.5 * ((i * 13) % 7) / 7], k * 4); } g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
    const F = G.pipeline.fxUniforms, u = this.uni = { ...U, tDepth: F.tDepth, uInvP: F.uInvP, uRev: F.uRev, tAtlas: G.fx.uni.tAtlas, uWindS: { value: wind }, uRight: G.fx.uni.uRight, uUp: G.fx.uni.uUp, uFwd: G.fx.uni.uFwd };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { SL_VERTEX_LIGHT: 1 }, uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */`
        #include <sl_common>
        attribute vec4 aA; attribute vec4 aB; uniform vec3 uWindS; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd;
        varying vec2 vQ; varying vec4 vI; varying vec3 vSun; varying vec3 vAmb; varying vec4 vClip; varying float vZ;
        vec3 way( float u, float life, vec2 h ) { float t = u * life; vec3 p = aA.xyz + vec3( 0., 1.25 * ( 1. - exp( - t * .55 ) ) / .55 + t * .32, 0. ) + uWindS * ( .55 + .45 * u ) * t * ( .35 + .65 * u ); float q = uTime * .22 + aA.x; return p + ( vec3( slNoise( vec2( q - t * .5, h.x ) ), slNoise( vec2( q - t * .45 + 9., h.x ) ), slNoise( vec2( q - t * .5 + 31., h.x ) ) ) - .5 ) * ( .25 + 3.4 * u ); }
        void main() {
          float d = distance( aA.xyz, cameraPosition ); if ( d > ${FAR}. ) { gl_Position = vec4( 2., 2., 2., 1. ); return; }
          float life = aB.z, u = fract( uTime / life + aB.x ), t = u * life, cyc = floor( uTime / life + aB.x ); vec2 h = fract( vec2( aB.y * 17.3 + cyc * .618, aB.y * 5.1 + cyc * .414 ) );
          vec2 h0 = vec2( aA.z * .37, 0. ); vec3 p = way( u, life, h0 ), ax = way( min( u + ${(0.75 / PUFFS).toFixed(4)}, 1.1 ), life, h0 ) - way( max( u - ${(0.75 / PUFFS).toFixed(4)}, 0. ), life, h0 ), V = normalize( p - cameraPosition );
          float s = aA.w * ( .34 + 2.8 * pow( u, .6 ) ); vec3 sd = cross( ax, V ); float sl = length( sd ); sd = sl > .02 ? sd / sl : uRight; vec3 al = normalize( cross( V, sd ) ); float ln = abs( dot( ax, al ) ) * .5 + s; vec3 wp = p + al * position.x * ln * ( h.x > .5 ? 1. : -1. ) + sd * position.y * s * ( h.y > .5 ? 1. : -1. );
          vec4 mv = viewMatrix * vec4( wp, 1. ); vZ = - mv.z; gl_Position = projectionMatrix * mv; vClip = gl_Position; vQ = position.xy; vI = vec4( u, h.y, s, aB.w * smoothstep( ${FAR}., 500., d ) );
          float ph = pow( clamp( dot( V, uSunDir ), 0., 1. ), 6. ); vSun = uSunCol * slSunVis( p, vec3( 0., 1., 0. ) ) * ( .3183 + ph * .9 ); vAmb = uSkyAmb * .55 + slAmbientExtra( p, vec3( 0. ) ) * .3;
        }`,
      fragmentShader: /* glsl */`
        #include <sl_common>
        uniform sampler2D tDepth; uniform mat4 uInvP; uniform float uRev; uniform sampler2D tAtlas; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd;
        varying vec2 vQ; varying vec4 vI; varying vec3 vSun; varying vec3 vAmb; varying vec4 vClip; varying float vZ;
        void main() {
          vec2 uv = vClip.xy / vClip.w * .5 + .5; float z = texture( tDepth, uv ).r; vec4 c = uInvP * vec4( uv * 2. - 1., uRev > .5 ? z : z * 2. - 1., 1. ); float gap = - c.z / c.w - vZ; if ( gap < 0. ) discard;
          float s = floor( vI.y * 3.999 ), u = vI.x; vec4 m = texture( tAtlas, ( vQ * .488 + .5 + vec2( mod( s, 2. ), floor( s * .5 ) ) ) * .5 ); float a = smoothstep( u * .35, u * .35 + .85, m.a ) * smoothstep( 0., .04, u ) * pow( 1. - u, 1.3 ) * .66 * vI.w * smoothstep( 0., vI.z * .5, gap ); if ( a < .004 ) discard;
          vec2 nn = m.rg * 2. - 1.; vec3 n = normalize( uRight * nn.x + uUp * nn.y - uFwd * .8 ), col = vec3( .66, .68, .71 ) * ( vSun * ( clamp( dot( n, uSunDir ) * .5 + .5, 0., 1. ) * 1.7 + .3 ) * 1.6 + vAmb * ( .8 + .3 * n.y ) ); vec4 ap = slAerial( gl_FragCoord.xy * uRes.zw, vZ ); col = col * ap.a + ap.rgb; gl_FragColor = vec4( col * a, a );
        }` })); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; G.pipeline.fxScene.add(this.mesh);
  }
}
