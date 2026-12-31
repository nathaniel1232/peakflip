// Boulders and rounded slabs of coastal rock. One round mesh, cut and dented in the vertex shader, so that every stone has its own shape in one draw call.
import * as THREE from 'three';
import { Shadows } from '../render/shadows.js';
import { patchMaterial } from '../render/globals.js';
import { POLY } from '../render/look.js';
import { FU } from './nature-mat.js';
import { ROCK_GLSL, GU } from './ground.js';

const NEAR = POLY ? 30 : 42, CAP = 160, ALL = POLY ? 260 : 380;
/** Shape of a stone: a ball with flat cuts and soft dents. d: direction, s: seed, k: 0 boulder 1 slab. */
const SHAPE = /* glsl */`
attribute vec4 iA; attribute vec4 iB; uniform vec3 uEye; uniform vec2 uLim; varying vec3 vRL; varying vec3 vRN; flat varying float vSeed;
float rH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float rNoise( vec2 p ) { vec2 i = floor( p ), f = p - i; f = f * f * ( 3. - 2. * f ); return mix( mix( rH( i ), rH( i + vec2( 1., 0. ) ), f.x ), mix( rH( i + vec2( 0., 1. ) ), rH( i + 1. ), f.x ), f.y ); }
float rockR( vec3 d, float s, float k ) {
  float r = 1. + ( rNoise( d.xy * 1.6 + d.z * 1.3 + s * 19. ) - .5 ) * .5; for ( int i = 0; i < 7; i ++ ) { float a = s * 40. + float( i ) * 2.4, y = fract( s * 7.3 + float( i ) * .618 ) * 1.7 - .7; vec3 n = normalize( vec3( sin( a ), y * ( 1. - .5 * k ), cos( a ) ) ); float h = mix( .62, .82, fract( s * 13.1 + float( i ) * .37 ) ) + k * .1, c = dot( d, n ); if ( c > .2 ) { float q = h / c, e = clamp( .5 + ( q - r ) / .22, 0., 1. ); r = mix( q, r, e ) - e * ( 1. - e ) * .11; } }
  return r + ( rNoise( d.zx * 4.7 + d.y * 3.1 + s * 31. ) - .5 ) * .1;
}
vec3 rockPos( vec3 p, out vec3 n ) {
  float s = fract( iB.w ), k = step( 2.5, floor( iB.w ) ); vec3 d = normalize( p ), t = normalize( cross( d, abs( d.y ) < .9 ? vec3( 0., 1., 0. ) : vec3( 1., 0., 0. ) ) ), b = cross( d, t ); float e = .07; vec3 d1 = normalize( d + t * e ), d2 = normalize( d + b * e ); vec3 q0 = d * rockR( d, s, k ) * iB.xyz, q1 = d1 * rockR( d1, s, k ) * iB.xyz, q2 = d2 * rockR( d2, s, k ) * iB.xyz; n = normalize( cross( q1 - q0, q2 - q0 ) ); if ( dot( n, d ) < 0. ) n = - n;
  float c = cos( iA.w ), w = sin( iA.w ); n.xz = vec2( c * n.x + w * n.z, - w * n.x + c * n.z ); vRL = q0; vSeed = s; q0.xz = vec2( c * q0.x + w * q0.z, - w * q0.x + c * q0.z ); float D = distance( iA.xyz, uEye ); if ( D < uLim.x || D >= uLim.y ) q0 = vec3( 0., - 60., 0. ); return iA.xyz + q0;
}
`;
/** Low poly look: the same stones with one lookup a corner instead of three, plain grey. */
const PLAIN = POLY ? SHAPE.replace(/vec3 d = normalize\( p \), t = [\s\S]*?float c = cos\( iA\.w \), w = sin\( iA\.w \); n\.xz = [^;]*;/, 'vec3 d = normalize( p ), q0 = d * rockR( d, s, k ) * iB.xyz; n = vec3( 0., 1., 0. ); float c = cos( iA.w ), w = sin( iA.w );') : SHAPE;
export class Rocks {
  constructor(group) {
    this.group = group; this.near = new THREE.IcosahedronGeometry(1, POLY ? 1 : 3); this.far = new THREE.IcosahedronGeometry(1, POLY ? 0 : 1); this.mats = [0, 1].map((f) => { const u = { ...FU, ...GU, uLim: { value: f ? new THREE.Vector2(NEAR, 1e5) : new THREE.Vector2(-1, NEAR) } }; const m = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { key: 'nature-rock', uniforms: u, vertexPars: PLAIN, poly: { fragmentPars: 'varying vec3 vRL; varying vec3 vRN; flat varying float vSeed;', replaceFragment: { map_fragment: 'diffuseColor.rgb = mix( vec3( .31, .30, .295 ), vec3( .43, .405, .38 ), fract( vSeed * 7.3 ) ) * ( vSLWorld.y < .5 ? .62 : 1. );' }, fragment: {} }, replaceVertex: { beginnormal_vertex: 'vec3 rn; vec3 rp = rockPos( position, rn ); vec3 objectNormal = rn; vRN = rn;', begin_vertex: 'vec3 transformed = rp;' }, fragmentPars: ROCK_GLSL + 'varying vec3 vRL; varying vec3 vRN; flat varying float vSeed; vec3 rN; float rR;', replaceFragment: { map_fragment: '{ vec3 N0 = normalize( vRN ); float d = distance( vSLWorld, cameraPosition ); diffuseColor.rgb = rockLook( vSLWorld + vSeed * 40., N0, 1. - smoothstep( 25., 90., d ), rN, rR ); diffuseColor.rgb *= .72 + .28 * smoothstep( - .3, .5, N0.y ); float wetY = 1. - smoothstep( .15, .8, vSLWorld.y ); diffuseColor.rgb *= 1. - wetY * .55; rR = mix( rR, .35, max( wetY, uWet * .7 ) ); }', roughnessmap_fragment: 'float roughnessFactor = rR;' }, fragment: { normal_fragment_maps: 'normal = normalize( mat3( viewMatrix ) * rN );' } }); m.userData.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { SL_NO_ATMOS: 1 }, uniforms: { ...u }, vertexShader: PLAIN + 'void main() { vec3 n; gl_Position = projectionMatrix * viewMatrix * vec4( rockPos( position, n ), 1. ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 1. ); }' }); return m; });
    const g = this._geo(this.near, new Float32Array(CAP * 8)); this.list = { g, a: g.userData.ib.array, n: 0 }; g.userData.ib.setUsage(THREE.DynamicDrawUsage); const m = this.mesh = new THREE.Mesh(g, this.mats[0]); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.mats[0].userData.depth; m.intersectsFrustum = () => Shadows.cascade < 2; m.name = 'rocks near'; m.visible = false; group.add(m);
  }
  _geo(base, arr) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); if (base.index) g.index = base.index; const ib = g.userData.ib = new THREE.InstancedInterleavedBuffer(arr, 8, 1); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = arr.length / 8; return g; }
  /** Stones of a tile. T.rocks: x, y, z in the tile, yaw, half sizes, kind. */
  tile(T) {
    const r = T.rocks, n = r.length / 8; if (!n) return; const a = new Float32Array(r.length); let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const o = i * 8; for (let q = 0; q < 8; q++) a[o + q] = r[o + q]; a[o] += T.x; a[o + 2] += T.z; a[o + 7] = r[o + 7] + ((i * 0.61803) % 1) * 0.98; lo = Math.min(lo, a[o + 1] - 3); hi = Math.max(hi, a[o + 1] + 4); } T.rocks = a;
    const box = T.rbox = new THREE.Box3(new THREE.Vector3(T.x - 4, lo, T.z - 4), new THREE.Vector3(T.x + 260, hi, T.z + 260)), m = T.rmesh = new THREE.Mesh(this._geo(this.far, a), this.mats[1]); m.matrixAutoUpdate = false; m.receiveShadow = m.castShadow = true; m.customDepthMaterial = this.mats[1].userData.depth; m.name = 'rocks'; m.visible = false; m.intersectsFrustum = (fr) => (Shadows.cascade < 0 || Shadows.cascade === 2) && fr.intersectsBox(box); this.group.add(m);
  }
  drop(T) { if (T.rmesh) { this.group.remove(T.rmesh); T.rmesh.geometry.dispose(); T.rmesh = null; } }
  update(e, tiles) {
    const L = this.list, a = L.a; let n = 0; for (const T of tiles) { if (!T.rmesh) continue; T.rmesh.visible = T.d < ALL; if (T.d > NEAR + 6) continue; const r = T.rocks; for (let o = 0; o < r.length; o += 8) { const dx = r[o] - e.x, dz = r[o + 2] - e.z; if (dx * dx + dz * dz > NEAR * NEAR || n >= CAP) continue; for (let q = 0; q < 8; q++) a[n * 8 + q] = r[o + q]; n++; } }
    L.n = n; L.g.instanceCount = n; this.mesh.visible = n > 0; if (n) { const ib = L.g.userData.ib; ib.clearUpdateRanges(); ib.addUpdateRange(0, n * 8); ib.needsUpdate = true; }
  }
}
