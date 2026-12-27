// Particles, falling snow, decals and one-shot effects. Particles are fire and forget: the CPU writes the start values
// once and the GPU does the rest, lit by the same sun, shadows and street lamps as everything else.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from './globals.js';
import { rng, noise2, clamp, TAU } from '../core/math.js';

const MAX = 6144;
// look: 0 lit puff, 1 lit grain, 2 glowing streak, 3 flame, 4 tumbling flake (glass, paper, feathers), 5 flash, 6 droplet
const T = { puff: 0, grain: 1, streak: 2, flame: 3, flake: 4, flash: 5, drop: 6 };

function atlas() { // four soft tiles: rg = facing, b = thin detail, a = density
  const n = 256, S = n * 2, d = new Uint8Array(S * S * 4), h = new Float32Array(n * n); for (let q = 0; q < 4; q++) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v); let f = 0, a = 1, k = 1.5 + q * 0.4; for (let o = 0; o < 4; o++) { f += Math.min(1, Math.abs(noise2(u * k + q * 9, v * k + o * 3, 41 + q * 7 + o)) * 1.9) * a; k *= 1.9; a *= 0.48; } f = f / 1.85; const edge = clamp(1.16 - r * 1.05 - (1 - f) * 0.55, 0, 1); h[y * n + x] = Math.min(1, Math.pow(edge * 1.35, 1.1)) * (0.55 + 0.6 * f); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = h[y * n + x], l = h[y * n + Math.max(0, x - 2)], r = h[y * n + Math.min(n - 1, x + 2)], b = h[Math.max(0, y - 2) * n + x], t = h[Math.min(n - 1, y + 2) * n + x], u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1; const i = ((y + (q >> 1) * n) * S + x + (q & 1) * n) * 4; d[i] = clamp((u * 0.55 + (l - r) * 1.5) * 0.5 + 0.5, 0, 1) * 255; d[i + 1] = clamp((v * 0.55 + (b - t) * 1.5) * 0.5 + 0.5, 0, 1) * 255; d[i + 2] = clamp(c * 1.2, 0, 1) * 255; d[i + 3] = clamp(c, 0, 1) * 255; }
  }
  const t = new THREE.DataTexture(d, S, S); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class FX {
  constructor(pipeline, scene) {
    this.pipe = pipeline; this.rand = rng(77); this.head = 0; this.wrapped = false; this.wind = new THREE.Vector3(1.5, 0, 0.6); this.live = 0; this.until = 0;
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = MAX; this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * 20), 20).setUsage(THREE.DynamicDrawUsage); ['aP', 'aV', 'aS', 'aC', 'aK'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); /* one buffer: a shot is one small upload, not five */ for (let i = 3; i < MAX * 20; i += 20) this.buf.array[i] = -1e6; this.fresh = 0;
    const F = pipeline.fxUniforms; this.uni = { ...U, tDepth: F.tDepth, uInvP: F.uInvP, uRev: F.uRev, uT: { value: 0 }, uWind: { value: this.wind }, tAtlas: { value: atlas() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() } };
    this.mat = new THREE.ShaderMaterial({ defines: { SL_VERTEX_LIGHT: 1, SL_ADDITIVE: 1 }, uniforms: this.uni, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */`
        #include <sl_common>
        attribute vec4 aP; attribute vec4 aV; attribute vec4 aS; attribute vec4 aC; attribute vec4 aK; uniform float uT; uniform vec3 uWind; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd;
        varying vec2 vQ; varying vec4 vC; varying vec4 vI; varying vec3 vSun; varying vec3 vAmb; varying vec3 vSLWorld; varying vec4 vClip; varying float vZ;
        void main() {
          float t = uT - aP.w, u = t / aV.w; if ( t < 0. || u >= 1. ) { gl_Position = vec4( 2., 2., 2., 1. ); return; }
          float k = max( aK.x, .02 ), e = ( 1. - exp( - k * t ) ) / k, ty = aS.z; vec3 w = uWind * clamp( k * .35, 0., 1. ), g = vec3( 0., - 9.81 * aK.y / k, 0. ); vec3 p = aP.xyz + ( w + g ) * t + ( aV.xyz - w - g ) * e, v = ( w + g ) + ( aV.xyz - w - g ) * exp( - k * t ); if ( p.y < aK.w ) { p.y = aK.w; v *= .1; }
          float grow = ty < .5 || ty == 3. ? 1. - pow( 1. - u, 2.4 ) : u, s = mix( aS.x, aS.y, grow ); if ( ty < .5 ) p += ( vec3( slNoise( vec2( aS.w * 91., t * .9 ) ), slNoise( vec2( aS.w * 37., t * .8 + 7. ) ), slNoise( vec2( aS.w * 53., t * .9 + 3. ) ) ) - .5 ) * s * .9 * u;
          float a = aS.w * 6.2832 + aK.z * t * ( ty == 2. ? 0. : 1. ); vec2 q = position.xy; vec3 off; vI = vec4( u, ty, aS.w, s );
          if ( ty == 2. || ty == 6. ) { vec3 sv = v - uFwd * dot( v, uFwd ); float l = length( sv ); vec3 dir = l > 1e-3 ? sv / l : uUp, sd = cross( dir, uFwd ); off = dir * q.y * ( s + l * .016 * ( 1. + aK.z ) ) + sd * q.x * s; }
          else if ( ty == 4. ) { float b = aS.w * 40. + t * ( 5. + 6. * aS.w ), c = aS.w * 17. + t * 4.; vec3 x = vec3( cos( a ), sin( c ) * .6, sin( a ) ), y = normalize( cross( x, vec3( sin( b ), cos( b ), .3 ) ) ); off = ( normalize( x ) * q.x + y * q.y * .7 ) * s; vI.w = abs( normalize( cross( x, y ) ).y ); }
          else { vec2 r = vec2( cos( a ), sin( a ) ); q = vec2( q.x * r.x - q.y * r.y, q.x * r.y + q.y * r.x ); off = ( uRight * q.x + uUp * q.y ) * s; }
          vec3 wp = p + off; vec4 mv = viewMatrix * vec4( wp, 1. ); vZ = - mv.z; gl_Position = projectionMatrix * mv; vClip = gl_Position; vQ = position.xy; vC = aC; vSLWorld = wp;
          vec3 V = normalize( p - cameraPosition ); float vis = ty == 3. || ty == 2. || ty == 5. ? 0. : slSunVis( p, vec3( 0., 1., 0. ) ), ph = pow( clamp( dot( V, uSunDir ), 0., 1. ), 7. ); vSun = uSunCol * vis * ( .3183 + ph * ( ty < .5 ? 1.5 : .8 ) ); vAmb = uSkyAmb * .52 + slAmbientExtra( p, vec3( 0. ) ) * .3; vec3 ic; float inn = slInterior( p, ic ); vAmb = mix( vAmb, ic * .4, inn );
        }`,
      fragmentShader: /* glsl */`
        #include <sl_common>
        uniform sampler2D tDepth; uniform mat4 uInvP; uniform float uRev; uniform sampler2D tAtlas; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd;
        varying vec2 vQ; varying vec4 vC; varying vec4 vI; varying vec3 vSun; varying vec3 vAmb; varying vec3 vSLWorld; varying vec4 vClip; varying float vZ;
        void main() {
          vec2 uv = vClip.xy / vClip.w * .5 + .5; float z = texture( tDepth, uv ).r; vec4 c = uInvP * vec4( uv * 2. - 1., uRev > .5 ? z : z * 2. - 1., 1. ); float scene = - c.z / c.w, gap = scene - vZ, u = vI.x, ty = vI.y; if ( gap < 0. ) discard;
          float fade = smoothstep( 0., ty < .5 ? .35 * vI.w + .04 : .02, gap ) * smoothstep( .12, ty < .5 ? 1.1 : .4, vZ ); vec3 col; float a, add = 0.;
          if ( ty < .5 ) { float s = floor( vI.z * 3.999 ); vec2 tile = vec2( mod( s, 2. ), floor( s * .5 ) ); vec4 m = texture( tAtlas, ( vQ * .488 + .5 + tile ) * .5 ); a = m.a * smoothstep( 0., .06, u ); a = smoothstep( u * .42, u * .42 + .7, a ) * ( 1. - u ) * ( 1. - u * .4 ) * 1.3; vec2 nn = ( m.rg * 2. - 1. ); vec3 n = normalize( uRight * nn.x + uUp * nn.y - uFwd * .8 ); float d = clamp( dot( n, uSunDir ) * .55 + .45, 0., 1. ); col = vC.rgb * ( vSun * ( d * 1.35 + ( 1. - m.b ) * .5 ) * 2.1 + vAmb * ( .75 + .35 * n.y ) ); }
          else if ( ty < 1.5 ) { float r = dot( vQ, vQ ); a = 1. - smoothstep( .3, 1., r ); a *= 1. - u * u; col = vC.rgb * ( vSun * 2.4 + vAmb ); }
          else if ( ty < 2.5 ) { float r = abs( vQ.x ), l = abs( vQ.y ); a = ( 1. - smoothstep( .1, 1., r ) ) * ( 1. - smoothstep( .55, 1., l ) ) * ( 1. - u ); col = vC.rgb; add = 1.; }
          else if ( ty < 3.5 ) { float s = floor( vI.z * 3.999 ); vec2 tile = vec2( mod( s, 2. ), floor( s * .5 ) ); float m = texture( tAtlas, ( vQ * .488 + .5 + tile ) * .5 ).a; float h = smoothstep( u * .8, u * .8 + .5, m ) * ( 1. - u * u ); a = h * .9; col = mix( vec3( 1.1, .16, .02 ), vec3( 3.4, 1.7, .55 ), h * ( 1. - u ) ) * vC.rgb * 5.; add = .75; }
          else if ( ty < 4.5 ) { if ( max( abs( vQ.x ), abs( vQ.y ) ) > .97 ) discard; a = 1. - smoothstep( .82, 1., u ); col = vC.rgb * ( vSun * ( .8 + 2.2 * vI.w ) + vAmb ) + vC.a * vSun * step( .93, vI.w ) * 9.; a *= mix( 1., .5, vC.a ); }
          else if ( ty < 5.5 ) { float r = length( vQ ), an = atan( vQ.y, vQ.x ); a = ( 1. - smoothstep( 0., 1., r ) ); a *= a * ( .55 + .75 * pow( abs( cos( an * 2.5 + vI.z * 9. ) ), 5. ) ) * ( 1. - u ); col = vC.rgb; add = 1.; }
          else { float r = dot( vQ, vQ ); a = ( 1. - smoothstep( .4, 1., r ) ) * ( 1. - u * u ); col = vC.rgb * ( vSun * 1.8 + vAmb ) + vSun * smoothstep( .3, .0, distance( vQ, vec2( .3, .3 ) ) ); }
          a *= fade * ( ty > 3.5 && ty < 4.5 ? 1. : vC.a ); if ( a < .003 ) discard; vec4 ap = slAerial( gl_FragCoord.xy * uRes.zw, vZ ); col = col * ap.a + ap.rgb * ( 1. - add ); gl_FragColor = vec4( col * a, a * ( 1. - add ) );
        }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; pipeline.fxScene.add(this.mesh); this._snowfall(pipeline); this._decals(scene);
  }

  /** One particle. Positions in metres, sizes are half widths. */
  add(type, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a = 1, drag = 1, grav = 0, spin = 0, floor = -1e4) {
    const i = this.head, k = i * 20, A = this.buf.array; A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = G.time; A[k + 4] = vx; A[k + 5] = vy; A[k + 6] = vz; A[k + 7] = life; A[k + 8] = s0; A[k + 9] = s1; A[k + 10] = type; A[k + 11] = this.rand(); A[k + 12] = r; A[k + 13] = g; A[k + 14] = b; A[k + 15] = a; A[k + 16] = drag; A[k + 17] = grav; A[k + 18] = spin; A[k + 19] = floor;
    this.head = (i + 1) % MAX; this.fresh++; if (G.time + life > this.until) this.until = G.time + life;
  }

  /** Snow thrown up by a ski, sledge or tyre. amount about 0..1 per call at 60 calls a second. */
  spray({ x, y, z, vx = 0, vy = 0, vz = 0, amount = 0.5, spread = 1, fine = 0.5 }) {
    const R = this.rand, f = y - 0.02; let n = amount * 7.5; n = Math.floor(n) + (R() < n % 1 ? 1 : 0); for (let i = 0; i < n; i++) { const j = spread * (0.6 + R()), a = R() * TAU, up = 0.35 + R() * 1.3; this.add(T.puff, x + (R() - 0.5) * 0.3, y + 0.05, z + (R() - 0.5) * 0.3, vx * (0.4 + R() * 0.6) + Math.cos(a) * j, vy * (0.5 + R() * 0.6) + up, vz * (0.4 + R() * 0.6) + Math.sin(a) * j, 0.6 + R() * 1.1, 0.1 + R() * 0.12, 0.42 + R() * 0.85 * (0.45 + amount), 0.93, 0.96, 1, 0.34 + 0.36 * Math.min(1, amount), 2.6, 0.17, (R() - 0.5) * 2, f); }
    n = amount * 13 * fine; n = Math.floor(n) + (R() < n % 1 ? 1 : 0); for (let i = 0; i < n; i++) { const a = R() * TAU, j = spread * R() * 1.6; this.add(T.grain, x + (R() - 0.5) * 0.24, y + 0.04, z + (R() - 0.5) * 0.24, vx * (0.5 + R() * 0.8) + Math.cos(a) * j, vy * (0.5 + R()) + 0.4 + R() * 2.4, vz * (0.5 + R() * 0.8) + Math.sin(a) * j, 0.3 + R() * 0.55, 0.004 + R() * 0.008, 0.004, 1, 1, 1, 0.85, 0.9, 0.9, 0, f); }
  }

  burst(kind, x, y, z, o = {}) {
    const R = this.rand, k = o.size ?? 1, D = o.dir, sp = o.speed ?? 1, c = o.color; const sph = (v, up = 0) => { const a = R() * TAU, h = R() * 2 - 1, q = Math.sqrt(1 - h * h); return [Math.cos(a) * q * v + (D ? D.x * v * 1.2 : 0), h * v + up + (D ? D.y * v * 1.2 : 0), Math.sin(a) * q * v + (D ? D.z * v * 1.2 : 0)]; }; const col = c !== undefined ? _c.set(c) : null;
    switch (kind) {
      case 'snowpuff': { const n = Math.round((o.n ?? 14) * k); for (let i = 0; i < n; i++) { const v = sph(1.6 * sp * Math.sqrt(k), 0.7); this.add(T.puff, x + v[0] * 0.08, y + 0.1 + v[1] * 0.05, z + v[2] * 0.08, v[0] * (0.5 + R()), Math.abs(v[1]) * (0.5 + R()), v[2] * (0.5 + R()), 0.7 + R() * 1.1, 0.12 * k, (0.5 + R() * 0.7) * k, 0.92, 0.95, 1, 0.5, 2.2, 0.14, (R() - 0.5) * 1.5, y - 0.05); } for (let i = 0; i < n * 1.6; i++) { const v = sph(3.2 * sp, 1.4); this.add(T.grain, x, y + 0.1, z, v[0], Math.abs(v[1]), v[2], 0.5 + R() * 0.6, 0.012 + R() * 0.016, 0.008, 1, 1, 1, 1, 0.7, 1, 0, y - 0.05); } break; }
      case 'impact': for (let i = 0; i < 7; i++) { const v = sph(1.6, 0.3); this.add(T.puff, x, y, z, v[0], v[1], v[2], 0.35 + R() * 0.3, 0.05 * k, 0.32 * k, col ? col.r : 0.85, col ? col.g : 0.85, col ? col.b : 0.85, 0.4, 4, 0.1, 0); } for (let i = 0; i < 6; i++) { const v = sph(4 * sp, 0.6); this.add(T.streak, x, y, z, v[0], v[1], v[2], 0.12 + R() * 0.1, 0.008 * k, 0.003, 2.4, 2.2, 1.9, 0.8, 5, 0.3, 1.4); } break;
      case 'spark': for (let i = 0; i < (o.n ?? 16); i++) { const v = sph(5.5 * sp, 1.4); this.add(T.streak, x, y, z, v[0], v[1], v[2], 0.25 + R() * 0.5, 0.009, 0.004, 14, 6.5, 1.8, 1, 1.1, 1, 1.2, y - 1.5); } break;
      case 'smoke': for (let i = 0; i < (o.n ?? 5); i++) { const v = sph(0.5 * sp, 0.9 * sp); this.add(T.puff, x + v[0] * 0.3, y, z + v[2] * 0.3, v[0], v[1], v[2], 1.6 + R() * 1.8, 0.16 * k, (0.8 + R() * 0.7) * k, col ? col.r : 0.16, col ? col.g : 0.16, col ? col.b : 0.17, 0.55, 0.9, -0.05, (R() - 0.5)); } break;
      case 'fire': for (let i = 0; i < (o.n ?? 6); i++) { const v = sph(0.5, 1.6 * sp); this.add(T.flame, x + v[0] * 0.4 * k, y, z + v[2] * 0.4 * k, v[0], v[1], v[2], 0.45 + R() * 0.5, 0.16 * k, 0.4 * k, 1, 1, 1, 0.9, 1.2, -0.12, (R() - 0.5) * 3); } break;
      case 'glass': for (let i = 0; i < (o.n ?? 26); i++) { const v = sph(2.6 * sp, 1.2); this.add(T.flake, x, y, z, v[0], v[1], v[2], 1.2 + R(), 0.008 + R() * 0.022, 0.012, col ? col.r : 0.5, col ? col.g : 0.62, col ? col.b : 0.6, 1, 0.4, 1, 6, o.floor ?? y - 1.2); } break;
      case 'splash': for (let i = 0; i < (o.n ?? 18); i++) { const v = sph(1.7 * sp, 1.2); this.add(T.drop, x, y, z, v[0], v[1], v[2], 0.4 + R() * 0.4, 0.008 + R() * 0.012, 0.006, col ? col.r : 0.85, col ? col.g : 0.6, col ? col.b : 0.2, 0.9, 0.5, 1, 0.6, o.floor ?? y - 1.2); } break;
      case 'confetti': case 'money': case 'feathers': for (let i = 0; i < (o.n ?? 40); i++) { const v = sph(kind === 'confetti' ? 4.2 * sp : 2.2 * sp, kind === 'confetti' ? 3 : 1.6), m = kind === 'money', f = kind === 'feathers', q = m ? [0.28, 0.42, 0.3] : f ? [0.92, 0.9, 0.86] : [[0.75, 0.1, 0.1], [0.9, 0.88, 0.82], [0.75, 0.55, 0.18], [0.1, 0.25, 0.5]][i & 3]; this.add(T.flake, x, y, z, v[0], v[1], v[2], 2.4 + R() * 2.4, m ? 0.06 : 0.018, m ? 0.06 : 0.018, q[0], q[1], q[2], 0, f ? 3.4 : 2.2, f ? 0.4 : 0.55, 3, o.floor ?? y - 2.2); } break;
      case 'breath': for (let i = 0; i < 2; i++) this.add(T.puff, x, y, z, (D ? D.x * 0.7 : 0) + (R() - 0.5) * 0.2, 0.12 + R() * 0.1, (D ? D.z * 0.7 : 0) + (R() - 0.5) * 0.2, 0.9 + R() * 0.6, 0.03, 0.2 + R() * 0.1, 0.9, 0.93, 1, 0.13, 2.6, -0.02, 0.5); break;
      case 'exhaust': this.add(T.puff, x, y, z, (D ? D.x : 0) + (R() - 0.5) * 0.4, 0.3 + R() * 0.3, (D ? D.z : 0) + (R() - 0.5) * 0.4, 1 + R(), 0.06 * k, 0.5 * k, 0.72, 0.74, 0.78, 0.2, 1.8, -0.03, 0.6); break;
      case 'muzzle': { this.add(T.flash, x, y, z, 0, 0, 0, 0.055, 0.2 * k, 0.26 * k, 26, 16, 7, 1, 1, 0); for (let i = 0; i < 4; i++) { const v = sph(0.8, 0.3); this.add(T.puff, x, y, z, v[0], v[1], v[2], 0.5 + R() * 0.4, 0.04 * k, 0.24 * k, 0.6, 0.6, 0.62, 0.24, 3, -0.05, 1); } G.lights?.request({ x, y: y + 0.1, z, color: 0xffb45a, intensity: 60 * k, range: 9, priority: 4, until: 0.05 }); break; }
      case 'champagne': for (let i = 0; i < (o.n ?? 10); i++) { const v = sph(0.7, 0); this.add(T.drop, x, y, z, (D ? D.x : 0) * (5 + R() * 3) + v[0], (D ? D.y : 1) * (5 + R() * 3) + v[1], (D ? D.z : 0) * (5 + R() * 3) + v[2], 0.6 + R() * 0.5, 0.012 + R() * 0.012, 0.01, 0.95, 0.88, 0.62, 0.85, 0.8, 1, 0.8, o.floor ?? -1e4); } this.add(T.puff, x, y, z, (D ? D.x : 0) * 3, (D ? D.y : 1) * 3, (D ? D.z : 0) * 3, 0.6, 0.06, 0.35, 1, 0.97, 0.88, 0.3, 2.5, 0.4, 1); break;
      default: break;
    }
  }

  explosion(x, y, z, size = 1) {
    const R = this.rand, k = size; this.add(T.flash, x, y + 0.6 * k, z, 0, 0, 0, 0.12, 2.6 * k, 4.5 * k, 60, 34, 13, 1, 1, 0); for (let i = 0; i < 26; i++) { const a = R() * TAU, u = R(), v = 6 * k * (0.4 + R()); this.add(T.flame, x + Math.cos(a) * 0.4 * k, y + 0.5 * k * u, z + Math.sin(a) * 0.4 * k, Math.cos(a) * v * (1 - u * 0.5), v * (0.3 + u), Math.sin(a) * v * (1 - u * 0.5), 0.5 + R() * 0.8, 0.5 * k, (1.3 + R()) * k, 1, 1, 1, 1, 2.8, -0.2, (R() - 0.5) * 3); }
    for (let i = 0; i < 22; i++) { const a = R() * TAU, v = 4 * k * R(); this.add(T.puff, x + Math.cos(a) * 0.6 * k, y + 0.6 * k, z + Math.sin(a) * 0.6 * k, Math.cos(a) * v, 2.5 + 3.5 * R() * k, Math.sin(a) * v, 2.4 + R() * 2.6, 0.6 * k, (2 + R() * 2) * k, 0.07, 0.065, 0.065, 0.8, 1.3, -0.1, (R() - 0.5)); } this.burst('spark', x, y + 0.5, z, { n: 40, speed: 2.2 }); this.burst('snowpuff', x, y, z, { size: 2.6 * k, n: 16, speed: 2 });
    G.lights?.request({ x, y: y + 1.5, z, color: 0xff9a45, intensity: 900 * k, range: 45 * k, priority: 6, until: 0.35 }); G.audio?.play('explosion', { x, y, z, vol: 1 }); G.cam?.addShake(clamp(26 * k / (6 + (G.camera ? G.camera.position.distanceTo(_v.set(x, y, z)) : 30)), 0, 1.2)); this.decal('scorch', x, y + 0.05, z, 0, 1, 0, 2.4 * k); G.terrain?.trails.stamp(x - 0.1, z, x + 0.1, z, 1.5 * k, 0.8, 1, 1);
  }

  // ---- falling snow around the camera ------------------------------------------------------------------------------
  _snowfall(pipe) {
    const n = 5200, g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4), r = this.rand; for (let i = 0; i < s.length; i++) s[i] = r(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aR', new THREE.InstancedBufferAttribute(s, 4)); this.flakeMax = n; this.snowRate = 0; this.flakeOff = new THREE.Vector3();
    this.flakes = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { SL_VERTEX_LIGHT: 1 }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...this.uni, uOff: { value: this.flakeOff }, uCamV: { value: new THREE.Vector3() }, uBox: { value: 26 } },
      vertexShader: /* glsl */`
        #include <sl_common>
        attribute vec4 aR; uniform vec3 uOff; uniform vec3 uCamV; uniform float uBox; uniform float uT; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd; varying vec2 vQ; varying vec3 vL; varying float vA; varying vec4 vClip; varying float vZ;
        void main() { float near = step( aR.w, .45 ), box = mix( uBox * 2.6, uBox, near ); vec3 p = aR.xyz * box + uOff * ( .75 + .5 * aR.w ); p += vec3( sin( uT * .9 + aR.x * 40. ), 0., cos( uT * .7 + aR.y * 40. ) ) * .35; p = mod( p - cameraPosition, box ) - box * .5; float d = length( p ); vec3 wp = cameraPosition + p, rel = uCamV * .014; vec3 sv = rel - uFwd * dot( rel, uFwd ); float l = length( sv ), s = ( .009 + .012 * aR.w * aR.w ) * ( 1. + d * .035 ); vec3 dir = l > 1e-4 ? sv / l : uUp; vec3 off = dir * position.y * ( s + l * .5 ) + cross( dir, uFwd ) * position.x * s;
          vec4 mv = viewMatrix * vec4( wp + off, 1. ); vZ = - mv.z; gl_Position = projectionMatrix * mv; vClip = gl_Position; vQ = position.xy; vA = ( 1. - smoothstep( .32, .5, max( abs( p.x ), max( abs( p.y ), abs( p.z ) ) ) / box ) ) * smoothstep( .25, 1.2, vZ ) * s / ( s + l * .28 ); vec3 ic; float inn = slInterior( wp, ic ); vA *= 1. - inn; vL = uSunCol * slTerrainSun( wp ) * slCloudSun( wp ) * .5 + uSkyAmb * .42 + slLamps( wp, vec3( 0., 1., 0. ) ) * .6; }`,
      fragmentShader: /* glsl */`
        #include <sl_common>
        uniform sampler2D tDepth; uniform mat4 uInvP; uniform float uRev; varying vec2 vQ; varying vec3 vL; varying float vA; varying vec4 vClip; varying float vZ;
        void main() { vec2 uv = vClip.xy / vClip.w * .5 + .5; float z = texture( tDepth, uv ).r; vec4 c = uInvP * vec4( uv * 2. - 1., uRev > .5 ? z : z * 2. - 1., 1. ); if ( - c.z / c.w < vZ ) discard; float a = ( 1. - smoothstep( .15, 1., dot( vQ, vQ ) ) ) * vA * .85; if ( a < .004 ) discard; vec4 ap = slAerial( gl_FragCoord.xy * uRes.zw, vZ ); gl_FragColor = vec4( ( vL * ap.a + ap.rgb ) * a, a ); }` }));
    this.flakes.frustumCulled = false; this.flakes.visible = false; pipe.fxScene.add(this.flakes); this._cam = new THREE.Vector3(1e9, 0, 0);
  }

  // ---- decals: scorch marks, bullet holes, spilled drinks ------------------------------------------------------------
  _decals(scene) {
    const n = 96, g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const im = this.dec = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, roughness: 0.9 }), n); im.count = 0; im.frustumCulled = false; im.renderOrder = 2; this.decHead = 0; const S = 64, d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u), e = 0.75 + 0.22 * noise2(Math.cos(a) * 3, Math.sin(a) * 3, 3) + 0.1 * noise2(u * 9, v * 9, 5), k = (y * S + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = clamp((e - r) * 3.2, 0, 1) * 235; } const t = new THREE.DataTexture(d, S, S); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; im.material.map = t; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); scene.add(im);
  }
  decal(kind, x, y, z, nx = 0, ny = 1, nz = 0, size = 0.1) { const i = this.decHead, im = this.dec; this.decHead = (i + 1) % im.instanceMatrix.count; im.count = Math.max(im.count, i + 1); _q.setFromUnitVectors(_up, _v.set(nx, ny, nz).normalize()); _q2.setFromAxisAngle(_up, this.rand() * TAU); _q.multiply(_q2); _m.compose(_v2.set(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012), _q, _v3.setScalar(size)); im.setMatrixAt(i, _m); for (const [a, w] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, im.count * w); } im.setColorAt(i, _c.set({ scorch: 0x15120f, hole: 0x0b0b0c, spill: 0x5a3a1a, stain: 0x2b1a14, dent: 0x8a97a8 }[kind] ?? 0x222222)); im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }

  update(dt, camera) {
    this.uni.uT.value = G.time; const e = camera.matrixWorld.elements; this.uni.uRight.value.set(e[0], e[1], e[2]); this.uni.uUp.value.set(e[4], e[5], e[6]); this.uni.uFwd.value.set(-e[8], -e[9], -e[10]);
    // three.js empties the list of ranges when it has sent them, so nothing gets lost when a step is not drawn
    const B = this.buf; if (this.fresh) { const n = Math.min(this.fresh, MAX), a = this.head - n; if (a >= 0) B.addUpdateRange(a * 20, n * 20); else { if (this.head) B.addUpdateRange(0, this.head * 20); B.addUpdateRange((a + MAX) * 20, -a * 20); } B.needsUpdate = true; this.fresh = 0; } this.mesh.visible = G.time < this.until;
    const f = this.flakes, u = f.material.uniforms; f.visible = this.snowRate > 0.01; f.geometry.instanceCount = Math.floor(this.flakeMax * Math.min(1, this.snowRate)); if (f.visible) { this.flakeOff.x += this.wind.x * dt * 1.25; this.flakeOff.y -= (1.1 + this.wind.length() * 0.05) * dt; this.flakeOff.z += this.wind.z * dt * 1.25; if (this._cam.x < 1e8 && dt > 0) { _v.copy(camera.position).sub(this._cam).divideScalar(dt); if (_v.lengthSq() > 9000) _v.set(0, 0, 0); _v.sub(this.wind); _v.y += 1.2; u.uCamV.value.lerp(_v, 0.25); } this._cam.copy(camera.position); }
  }
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
