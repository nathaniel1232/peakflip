// Trees of the low poly look. Every tree is the same small tube of six rings. The vertex shader gives the rings the outline of a pine, a spruce, a round
// crown, a birch or a bush, so a whole tile of 256 m is one draw call. Far away the same shader gets a tube with fewer sides and no trunk.
import * as THREE from 'three';
import { patchMaterial } from '../render/globals.js';
import { NT } from './data.js';

/** What stands in the list: height, half width, shape, thickness of the trunk. Taken from nature-models.js, same order. */
export const MODELS = [
  ['pineA', 'pine', 16.17, 3.97, 0.2], ['pineB', 'pine', 18.96, 5.1, 0.26], ['pineC', 'pine', 8.66, 3.96, 0.17], ['spruceA', 'spruce', 18.41, 3.12, 0.21], ['spruceB', 'spruce', 9.41, 1.98, 0.11], ['birchA', 'birch', 13.99, 4.08, 0.14], ['birchB', 'birch', 9.12, 3.93, 0.09], ['oakA', 'oak', 13.31, 7.34, 0.32], ['oakB', 'oak', 8.77, 5.54, 0.17], ['aspen', 'aspen', 15.66, 4.03, 0.16], ['rowan', 'rowan', 6.45, 3.22, 0.075], ['linden', 'linden', 13.76, 4.87, 0.26], ['maple', 'maple', 11.73, 5.44, 0.24], ['youngP', 'young', 3.74, 1.32, 0.05], ['juniper', 'bush', 2.6, 1.49, 0], ['hazel', 'bush', 3.59, 2.9, 0.03], ['shrub', 'bush', 1.78, 1.66, 0],
].map(([id, sp, top, wide, trunk]) => ({ id, sp, top, low: -0.5, wide, trunk }));
const KIND = { pine: 0, spruce: 1, young: 1, oak: 2, linden: 2, maple: 2, rowan: 2, birch: 3, aspen: 3, bush: 4, grove: 5 }, GROVES = [['pine', 15, 13], ['oak', 14, 14]];
// height and half width of the six rings as shares of the tree
const RINGS = [
  [[0, 0], [0.5, 0], [0.42, 0.74], [0.62, 0.95], [0.84, 0.62], [1, 0]], [[0, 0], [0.12, 0], [0.1, 1], [0.5, 0.44], [0.46, 0.74], [1, 0]], [[0, 0], [0.3, 0], [0.22, 0.62], [0.46, 1], [0.8, 0.74], [1, 0]],
  [[0, 0], [0.3, 0], [0.24, 0.5], [0.5, 0.86], [0.8, 0.56], [1, 0]], [[0, 0.5], [0, 0.6], [0, 0.8], [0.42, 1], [0.8, 0.62], [1, 0]], [[0, 0.8], [0, 0.8], [0, 1], [0.5, 0.95], [0.85, 0.5], [1, 0]],
];
const f = (v) => v.toFixed(4), COMMON = /* glsl */`
attribute vec4 iP; attribute vec4 iQ; uniform vec4 uTree[ 20 ]; uniform float uSpan; uniform vec3 uShake; uniform vec4 uWind; uniform sampler2D uMask;
const vec2 RG[ 36 ] = vec2[ 36 ]( ${RINGS.flat().map(([h, r]) => `vec2( ${f(h)}, ${f(r)} )`).join(', ')} );
float tH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec3 treeAt( out float ring, out float kind, out float seed ) {
  int id = int( mod( floor( iQ.w * 255. + .5 ), 32. ) + .5 ); vec4 t = uTree[ min( id, 19 ) ]; ring = position.y; kind = t.z; vec2 g = RG[ int( t.z + .5 ) * 6 + int( ring + .5 ) ]; float sc = .4 + iQ.x * 1.2, h = t.x * sc * ( .75 + iQ.y * .5 ), wide = t.y * sc; vec3 at = vec3( iP.x * uSpan, iP.y * 655.35 - 20., iP.z * uSpan ); seed = tH( iP.xz * 977. );
  float a = position.x + iP.w * 6.2832, j = tH( vec2( position.x * 3.1 + ring * 1.7, seed * 31. ) ), r = ring < 1.5 && t.z < 3.5 ? t.w * sc * ( 1.15 - .3 * ring ) : g.y * wide * ( .84 + .30 * j ); float y = g.x * h; if ( ring > 1.5 && ring < 4.5 ) y += ( j - .5 ) * h * .045; if ( ring < .5 ) y = -.6;
  vec2 w = ( modelMatrix * vec4( at, 1. ) ).xz; float sway = sin( uTime * 1.3 + w.x * .13 + w.y * .09 ) * g.x * g.x * h * .006 * ( .3 + uWind.z ); float hit = uShake.z * exp( - dot( w - uShake.xy, w - uShake.xy ) * .6 ) * sin( uTime * 21. ) * g.x * h * .03;
  #ifdef FAR
    vec2 q = floor( ( w + 8192. ) / 256. ); if ( texelFetch( uMask, clamp( ivec2( q ), ivec2( 0 ), ivec2( ${NT - 1} ) ), 0 ).r > .5 ) return vec3( 0., -1e5, 0. );
  #endif
  return at + vec3( cos( a ) * r + sway + hit, y, sin( a ) * r );
}`;
const COLOR = /* glsl */`{
  float t = iQ.z; vec3 leaf = kd < .5 ? mix( vec3( .10, .21, .075 ), vec3( .15, .27, .085 ), t ) : kd < 1.5 ? mix( vec3( .055, .155, .075 ), vec3( .085, .205, .085 ), t ) : kd < 2.5 ? mix( vec3( .15, .32, .055 ), vec3( .235, .40, .075 ), t ) : kd < 3.5 ? mix( vec3( .25, .42, .10 ), vec3( .34, .48, .11 ), t ) : kd < 4.5 ? mix( vec3( .13, .27, .06 ), vec3( .20, .34, .08 ), t ) : mix( vec3( .11, .22, .065 ), vec3( .17, .30, .075 ), t );
  vec3 bark = kd > 2.5 && kd < 3.5 ? vec3( .66, .64, .60 ) : kd < .5 ? vec3( .33, .17, .085 ) : vec3( .17, .115, .075 ); vTC = rg < 1.5 && kd < 3.5 ? bark : leaf * ( .82 + .10 * rg * .5 + .16 * tH( vec2( position.x * 5., sd * 77. + rg ) ) );
}`;
/** The tube: sides, first ring, and which rings. x = angle, y = ring. */
function tube(sides, rings) { const p = [], ix = [], n = rings.length; rings.forEach((r) => { for (let s = 0; s < sides; s++) p.push((s + (r & 1) * 0.5) / sides * Math.PI * 2, r, 0); }); for (let j = 0; j < n - 1; j++) for (let s = 0; s < sides; s++) { const a = j * sides + s, b = j * sides + (s + 1) % sides, c = a + sides, d = b + sides; if (rings[j + 1] === 5) ix.push(a, c, b); else if (rings[j] === 1 && rings[j + 1] === 2) ix.push(a, c, d); else ix.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(0.57), 3)); g.setIndex(ix); return g; }
export const NEAR_TREE = tube(6, [0, 1, 2, 3, 4, 5]), FAR_TREE = tube(4, [2, 3, 4, 5]), GROVE = tube(4, [2, 4, 5]);
/** uShake: x, z, strength of the tree that was hit last. uClear: leaves nearer to the camera than this are not drawn, so that no crown hides the player. */
export const TU = { uTree: { value: Array.from({ length: 20 }, (_, i) => { const m = MODELS[i]; if (m) return new THREE.Vector4(m.top, m.wide, KIND[m.sp], m.trunk); const g = GROVES[i - MODELS.length] || GROVES[0]; return new THREE.Vector4(g[1], g[2], KIND.grove, 0); }) }, uShake: { value: new THREE.Vector3() }, uClear: { value: 0 } };
export function polyTrees(uWind, mask, far = false) {
  const u = { ...TU, uWind, uMask: { value: mask }, uSpan: { value: far ? 2048 : 256 } }, defines = far ? { FAR: 1 } : {}, body = 'float rg, kd, sd; vec3 transformed = treeAt( rg, kd, sd );';
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'poly-tree' + (far ? '-far' : ''), uniforms: u, defines, vertexPars: 'uniform float uTime; flat varying vec3 vTC;' + COMMON, replaceVertex: { begin_vertex: body + COLOR }, fragmentPars: 'flat varying vec3 vTC;' + (far ? '' : ' uniform float uClear;'), replaceFragment: { map_fragment: (far ? '' : '{ float d = distance( vSLWorld, cameraPosition ); if ( d < uClear && d < uClear * ( .72 + .28 * slIGN( gl_FragCoord.xy ) ) ) discard; } ') + 'diffuseColor.rgb = vTC;' } });
  const depth = patchMaterial(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), { key: 'poly-tree-depth', uniforms: u, vertexPars: 'uniform float uTime;' + COMMON, replaceVertex: { begin_vertex: body } }); return { mat, depth };
}
