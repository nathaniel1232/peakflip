// Everything inside the school (and inside Gimlehallen) is drawn with one material: surfaces by number, prints from one atlas, light from a map of every storey.
// Static parts are written with Shell (tex = [kind, roughness, a, b], uv in metres, or in the atlas for prints), furniture is instanced with the same shader.
import * as THREE from 'three';
import { U, patchMaterial } from '../../render/globals.js';
import { ORG, ROT, Y1, STOREY } from './kkg-plan.js';

/** What a surface is. */
export const KS = { PLAIN: 0, WOOL: 1, LINO: 2, CARPET: 3, CONC: 4, WOOD: 5, WALL: 6, METAL: 7, LAMP: 8, CLOTH: 9, TILE: 10, SLAT: 11, BOOKS: 12, SPORT: 13, GRAVEL: 14, LEAF: 15, PRINT: 20, SCREEN: 21 };
/** The light map: metres per texel, corner, size, layers: basement, 1st, 2nd floor, Gimlehallen. */
export const LM = { m: 0.4, u0: -150, v0: -118, w: 390, h: 306, n: 4, hall: [30, -138] }; // the sports hall lies 138 m further north: its layer is read with that shift
export const KU = { tL: { value: null }, tK: { value: null }, tP: { value: null }, uKO: { value: new THREE.Vector4(ORG[0], ORG[1], Math.cos(ROT), Math.sin(ROT)) }, uKY: { value: new THREE.Vector4(Y1, STOREY, 1, 0) }, uKL: { value: new THREE.Vector4(1, 0.93, 0.80, 0.36) }, uKS: { value: new THREE.Color(0.4, 0.4, 0.4) } };

const NOISE = 512;
/** R wood wool strands (1.2 m), G fine flecks (1 m), B soft clouds (8 m), A wood grain (runs along x, 2 x 0.5 m). Painted once with a canvas and a little arithmetic. */
function noiseTexture() {
  const n = NOISE, cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, n, n); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) { const x = r() * n, y = r() * n, a = r() * 6.283, L = 14 + r() * 34, b = (r() - 0.5) * 26, k = 70 + (i / 5200) * 90 + r() * 70 | 0; g.strokeStyle = `rgb(${k},${k},${k})`; g.lineWidth = 0.8 + r() * 1.1; for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { const X = x + dx, Y = y + dy; if (X < -60 || Y < -60 || X > n + 60 || Y > n + 60) continue; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * L / 2 - Math.sin(a) * b, Y + Math.sin(a) * L / 2 + Math.cos(a) * b, X + Math.cos(a) * L, Y + Math.sin(a) * L); g.stroke(); } }
  const W = g.getImageData(0, 0, n, n).data, o = new Uint8Array(n * n * 4), T = new Float32Array(256 * 256); for (let i = 0; i < T.length; i++) T[i] = r();
  const v = (x, y, p, q) => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const f = (h, k) => T[(((k % q + q) % q) * 37 + ((h % p + p) % p) * 5 + p) & 65535]; return (f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) + (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b; };
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const x = i / n, y = j / n; o[k] = W[k]; o[k + 1] = 255 * (0.35 * r() + 0.4 * v(x * 128, y * 128, 128, 128) + 0.25 * v(x * 64 + 9, y * 64, 64, 64)); o[k + 2] = 255 * (0.5 * v(x * 8, y * 8, 8, 8) + 0.3 * v(x * 20, y * 20 + 3, 20, 20) + 0.2 * v(x * 60, y * 60, 60, 60)); const w = v(x * 5, y * 6, 5, 6) * 0.6; o[k + 3] = 255 * (0.42 * v(x * 6, y * 70 + w * 9, 6, 256) + 0.33 * v(x * 22, y * 150, 22, 150) + 0.25 * v(x * 3, y * 22 + w * 6, 3, 256)); }
  const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const PARS = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tL; uniform sampler2D tK; uniform sampler2D tP; uniform vec4 uKO; uniform vec4 uKY; uniform vec4 uKL; uniform vec3 uKS; flat varying vec4 vT; varying vec3 vCo; varying vec2 vU; varying vec3 vWN;
float kSun = 1.; vec3 kE = vec3( 0. ), kR = vec3( 0. ), hE = vec3( 0. ); float hR = .6, hM = 0.;
#define SL_VIS ( slSunVis( vSLWorld, slN ) * kSun )
vec3 lin( vec3 c ) { return c * c * ( c * .305 + .682 ) + c * .0125; }
/** Daylight (r), lamp light (g) and where the daylight comes from (ba) at a place of the school frame. */
vec4 kLight( vec3 p ) { float lay = p.y < -.45 ? 0. : p.y < 3.45 ? 1. : 2.; if ( p.z < -150. ) { lay = 3.; p.xz += vec2( ${(-LM.hall[0]).toFixed(1)}, ${(-LM.hall[1]).toFixed(1)} ); } vec4 m = textureLod( tL, vec3( ( p.xz - vec2( ${LM.u0.toFixed(1)}, ${LM.v0.toFixed(1)} ) ) / ( ${LM.m} * vec2( ${LM.w.toFixed(1)}, ${LM.h.toFixed(1)} ) ), lay ), 0. ); m.rg *= m.rg; m.r *= 1.15; m.ba = m.ba * 2. - 1.; return m; }
float line( float x, float w, float f ) { return smoothstep( w + f, w, abs( x ) ) * min( 1., w * 2.5 / max( f, 1e-5 ) + .15 ); }`;
const FRAG = /* glsl */`{
  int k = int( vT.x + .5 ); vec3 N = normalize( vWN ) * ( gl_FrontFacing ? 1. : -1. ), c = lin( vCo ); hR = vT.y / 255.; vec2 q = vU, kF = fwidth( vU ); float dist = distance( vSLWorld, cameraPosition );
  vec3 d = vSLWorld - vec3( uKO.x, uKY.x, uKO.y ), p = vec3( d.x * uKO.z - d.z * uKO.w, d.y, d.x * uKO.w + d.z * uKO.z ), n = vec3( N.x * uKO.z - N.z * uKO.w, N.y, N.x * uKO.w + N.z * uKO.z );
  if ( k == 1 ) { float w = texture( tK, q / 1.2 ).r; c *= .66 + .62 * w; vec2 j = ( fract( q / vec2( 1.2, .6 ) + .5 ) - .5 ) * vec2( 1.2, .6 ); c *= 1. - .45 * max( line( j.x, .004, kF.x ), line( j.y, .004, kF.y ) ); }
  else if ( k == 2 ) { float f = texture( tK, q * 1.3 ).g, w = texture( tK, q / 7. ).b; c *= .86 + .22 * f + .07 * w; hR = clamp( hR + ( w - .5 ) * .22, .12, .9 ); }
  else if ( k == 3 ) { float f = texture( tK, q * 3.1 ).g; vec2 t = fract( q ); c *= .62 + .7 * f; vec2 j = ( fract( q / .5 + .5 ) - .5 ) * .5; c *= 1. - .15 * max( line( j.x, .002, kF.x ), line( j.y, .002, kF.y ) ); c *= .94 + .12 * step( .5, slHash( floor( q / .5 ) ) ); hR = .97; }
  else if ( k == 4 ) { float w = texture( tK, q / 5. ).b, f = texture( tK, q * .9 ).g; c *= .74 + .34 * w + .16 * f; hR = .85; }
  else if ( k == 5 ) { float a = texture( tK, q / vec2( 2., .5 ) ).a; c *= mix( vec3( .66, .58, .5 ), vec3( 1.18, 1.2, 1.22 ), a ); hR += .1 * ( .5 - a ); if ( vT.z > .5 ) { float b = q.y / ( vT.z / 100. ), r = floor( b ); vec2 j = vec2( ( fract( q.x / 1.6 + slHash( vec2( r, 3. ) ) ) - .5 ) * 1.6, ( fract( b + .5 ) - .5 ) * vT.z / 100. ); c *= .88 + .24 * slHash( vec2( r, floor( q.x / 1.6 + slHash( vec2( r, 3. ) ) ) ) ); c *= 1. - .5 * max( line( j.y, .0015, kF.y ), 0. ); } }
  else if ( k == 6 ) { float w = texture( tK, q / 6. ).b, f = texture( tK, q * 1.7 ).g; c *= .95 + .05 * w + .04 * f; if ( vT.z > .5 ) { vec2 b = q / vec2( .25, .075 ); b.x += .5 * mod( floor( b.y ), 2. ); vec2 j = ( fract( b + .5 ) - .5 ) * vec2( .25, .075 ); c *= 1. - .16 * max( line( j.x, .005, kF.x ), line( j.y, .005, kF.y ) ); } }
  else if ( k == 7 ) { hM = .9; }
  else if ( k == 8 ) { hE = c * vT.z * .012; c *= .5; }
  else if ( k == 9 ) { float f = texture( tK, q * 4. ).g; c *= .72 + .5 * f; hR = .95; }
  else if ( k == 10 ) { float s = vT.z / 100.; vec2 b = q / s, j = ( fract( b + .5 ) - .5 ) * s; float g = max( line( j.x, .0022, kF.x ), line( j.y, .0022, kF.y ) ); c *= .95 + .08 * slHash( floor( b ) ); c = mix( c, c * .62, g ); hR = mix( hR, .8, g ); }
  else if ( k == 11 ) { float s = vT.z / 100., x = fract( q.x / s ); float g = smoothstep( .62, .7, x ) * smoothstep( 1., .93, x ); c *= mix( 1., .12, g * smoothstep( 40., 8., dist ) + .33 * smoothstep( 8., 40., dist ) ); float a = texture( tK, q.yx / vec2( 2., .5 ) + floor( q.x / s ) * .37 ).a; if ( vT.w > .5 ) c *= .75 + .5 * a; }
  else if ( k == 12 ) { float sh = vT.z / 100., row = floor( q.y / sh ), y = fract( q.y / sh ) * sh, x = q.x / .034 + slHash( vec2( row, 1. ) ) * 9., b = floor( x ), h1 = slHash( vec2( b, row ) ), h2 = slHash( vec2( b + 7., row ) ), top = sh * ( .62 + .24 * h1 ); vec3 col = .06 + .5 * vec3( slHash( vec2( b, row + 3. ) ), slHash( vec2( b, row + 5. ) ), slHash( vec2( b, row + 8. ) ) ); col = mix( vec3( dot( col, vec3( .33 ) ) ), col, .75 ); if ( vT.w > .5 ) col = mix( vec3( .16, .085, .045 ), vec3( .42, .28, .15 ), h2 ) * ( .7 + .5 * h1 ); float gap = step( .93, h2 ), e = smoothstep( .5, .36, abs( fract( x ) - .5 ) ); col *= .45 + .55 * e; col = mix( col, col * 2.2, step( abs( y - top * .7 ), .008 ) * step( .4, h1 ) ); float in_ = step( y, top ) * ( 1. - gap ); c = mix( c * .16, col, in_ ); hR = .75; }
  else if ( k == 13 ) { float f = texture( tK, q * 1.1 ).g, w = texture( tK, q / 8. ).b; c *= .93 + .1 * f + .06 * w; hR = .34 + .2 * w; }
  else if ( k == 14 ) { float f = texture( tK, q * .8 ).g, r = texture( tK, q * 2.7 ).g; c *= .5 + .6 * f + .4 * r; hR = .95; }
  else if ( k == 15 ) { c *= .7 + .6 * texture( tK, q * 2. ).b; hR = .6; }
  else if ( k == 20 ) { vec4 t = texture( tP, vU ); c = t.rgb * vCo; }
  else if ( k == 21 ) { vec4 t = texture( tP, vU ); c = vec3( .015 ); hE = t.rgb * vT.z * .006; hR = .15; }
  // light: a little in front of the surface, so that nothing leaks through walls
  vec4 m = kLight( p + n * .32 ); vec3 sky = uKS, lamp = uKL.rgb * uKL.a; float up = n.y; vec2 to = m.ba;
  kE = sky * m.r * ( 1. + .9 * dot( n.xz, to ) ) * ( up > .5 ? 1. : up < -.5 ? .8 : .95 ) + lamp * m.g * ( up > .5 ? 1. : up < -.5 ? .52 : .78 ); kSun = .62 * smoothstep( .004, .05, m.r );
  float fy = p.y - ( p.y < -.45 ? -3.4 : p.y < 3.45 ? 0. : 3.7 ); if ( abs( up ) < .5 && p.z > -150. ) kE *= 1. - .3 * exp( - max( fy, 0. ) * 5. );
  vec3 V = normalize( vSLWorld - cameraPosition ), r = reflect( V, N ), rl = vec3( r.x * uKO.z - r.z * uKO.w, r.y, r.x * uKO.w + r.z * uKO.z ); vec4 m2 = kLight( p + n * .32 + vec3( rl.x, 0., rl.z ) * mix( 3.2, .8, hR ) ); kR = ( sky * m2.r * ( 1. + 1.6 * max( 0., dot( rl.xz, m2.ba ) ) ) + lamp * m2.g * ( .6 + .7 * max( rl.y, 0. ) ) ) * .30;
  diffuseColor.rgb = c;
}`;
const AFTER = /* glsl */`
  iblIrradiance = kE;
#if defined( RE_IndirectSpecular )
  radiance = kR;
#endif`;
const VP = 'attribute vec4 aT; attribute vec4 aK; flat varying vec4 vT; varying vec3 vCo; varying vec2 vU; varying vec3 vWN;';
const make = (inst) => patchMaterial(new THREE.MeshStandardMaterial({ side: inst ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide }), { key: inst ? 'kkg-inst' : 'kkg-static', uniforms: KU, vertexPars: VP + (inst ? ' attribute vec4 iK;' : ''), vertex: { begin_vertex: inst ? 'vT = aT; vCo = mix( aK.rgb, iK.rgb * aK.rgb, aK.a ); vU = uv; vWN = mat3( modelMatrix ) * mat3( instanceMatrix ) * normal;' : 'vT = aT; vCo = aK.rgb; vU = uv; vWN = mat3( modelMatrix ) * normal;' }, fragmentPars: PARS, replaceFragment: { map_fragment: FRAG, roughnessmap_fragment: 'float roughnessFactor = hR;', metalnessmap_fragment: 'float metalnessFactor = hM;' }, fragment: { normal_fragment_maps: 'normal = normalize( mat3( viewMatrix ) * normalize( vWN ) * ( gl_FrontFacing ? 1. : -1. ) );', emissivemap_fragment: 'totalEmissiveRadiance += hE;', lights_fragment_maps: AFTER } });

/** Window glass: clear when you look straight through, a mirror of the sky at a flat angle. uKY.z: 1 while the camera is outdoors. */
const glassMat = () => patchMaterial(new THREE.MeshStandardMaterial({ color: 0x0a0f10, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }), { key: 'kkg-glass', uniforms: KU, fragmentPars: 'uniform vec4 uKY; float kA = .1;', vertexPars: '', fragment: { normal_fragment_maps: '{ vec3 e = normalize( vViewPosition ); float f = pow( 1. - abs( dot( normal, e ) ), 4. ); kA = mix( mix( .05, .16, uKY.z ), mix( .45, .92, uKY.z ), f ); }', lights_fragment_maps: '#if defined( RE_IndirectSpecular )\n radiance *= mix( .12, 1.6, uKY.z );\n#endif' }, replaceFragment: { opaque_fragment: 'gl_FragColor = vec4( outgoingLight, kA );' } });

let M = null;
/** { solid, inst, glass, depth }, made at the first call. */
export function materials() { if (M) return M; KU.tK.value = noiseTexture(); const t = new THREE.DataArrayTexture(new Uint8Array(LM.w * LM.h * LM.n * 4), LM.w, LM.h, LM.n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; KU.tL.value = t; const p = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1); p.needsUpdate = true; KU.tP.value = p; return M = { solid: make(false), inst: make(true), glass: glassMat() }; }
/** Sky and bounce from the ground outside, every frame. */
export function lightNow(cameraIn) { const a = U.uSkyAmb.value, s = U.uSunCol.value, y = Math.max(0, U.uSunDir.value.y); KU.uKS.value.setRGB(a.r * 1.1 + s.r * y * 0.17, a.g * 1.1 + s.g * y * 0.165, a.b * 1.0 + s.b * y * 0.14); KU.uKY.value.z += ((cameraIn ? 0 : 1) - KU.uKY.value.z) * 0.2; }

/** Shell arrays as a mesh of the school. */
export function solidMesh(g, mat = M.solid) {
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 4, true)); b.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2)); b.setAttribute('aT', new THREE.BufferAttribute(g.tex, 4)); b.setAttribute('aK', new THREE.BufferAttribute(g.col, 4, true)); b.setIndex(new THREE.BufferAttribute(g.idx, 1)); b.computeBoundingSphere();
  const m = new THREE.Mesh(b, mat); m.castShadow = mat !== M.glass; m.receiveShadow = true; return m;
}
