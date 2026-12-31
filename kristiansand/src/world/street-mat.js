// Materials of the things between the houses: one for all solid objects (instanced), one for paint on the road, wires and the halo of lamps.
import { POLY } from '../render/look.js';
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';
import { GU } from './ground.js';

/** Shared numbers. uWind: strength, direction of flags. uLampK: 0..1 how many lamps are on. */
export const SU = { tS: GU.tS, tN: GU.tN, tAtlas: { value: null }, tText: { value: null }, uWind: { value: new THREE.Vector2(0.5, 0.8) }, uLampK: { value: 0 }, uPixel: { value: 0.0016 }, uWet: GU.uWet };
/** Length of a traffic light cycle in seconds and the times inside it. signalState() below and the shader must agree. */
export const CYCLE = 56, GO = 22, AMBER = 3, CLEAR = 3;

// ---- where a copy stands: shared by the picture and its shadow ----------------------------------------------------------------
const PLACE_V = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 aN; attribute vec4 aC; attribute vec4 aQ; attribute vec2 aU; uniform vec2 uWind; uniform float uTime;
vec3 stPlace( vec3 p, out vec4 turn ) {
  float pan = mod( aN.w, 2. ), yaw = iA.w; p *= vec3( iB.x, iB.y, mix( iB.x, 1., pan ) ); p.y += p.x * iB.z;
  if ( aC.w == 15. ) { yaw = uWind.y + sin( uTime * .31 + iA.x * .7 ) * .22; float u = aU.x, w = uTime * ( 3.2 + uWind.x * 2.5 ) - u * 7. + iA.z; p.z += ( sin( w ) + .45 * sin( w * 1.83 + aU.y * 2.4 ) ) * u * ( .10 + .16 * uWind.x ) * iB.x; p.y -= u * u * max( 0., .62 - uWind.x ) * 1.5 * iB.y; p.x *= 1. - .1 * u * ( 1.3 - uWind.x ); }
  float c = cos( yaw ), s = sin( yaw ); turn = vec4( c, s, iB.z, iB.x / max( iB.y, .001 ) ); return vec3( c * p.x + s * p.z, p.y, c * p.z - s * p.x ) + iA.xyz;
}`;
const SOLID_V = PLACE_V + /* glsl */`
varying vec3 vC; varying vec3 vQ; varying vec2 vU; varying vec3 vN; varying vec3 vL; flat varying vec4 vK;
float stBits( float v, float s ) { return mod( floor( v / s ), 256. ) / 255.; }`;
const SOLID_VM = /* glsl */`
vec4 tn; vec3 transformed = stPlace( position, tn ); { vec3 n = aN.xyz / 127.; n = normalize( vec3( n.x - tn.z * n.y, n.y, n.z ) ); vN = vec3( tn.x * n.x + tn.y * n.z, n.y, tn.x * n.z - tn.y * n.x ); }
{ float k = aC.w, tint = mod( floor( aN.w * .5 ), 2. ), num = iB.w; vC = pow( aC.rgb / 255., vec3( 2.2 ) ); if ( tint > .5 ) vC *= pow( vec3( stBits( num, 65536. ), stBits( num, 256. ), stBits( num, 1. ) ), vec3( 2.2 ) );
  vQ = aQ.xyz / 255.; vec2 qs = floor( ( iA.xz + modelMatrix[3].xz ) * 2. + .5 ); float sd = fract( sin( qs.x * .731 + qs.y * .419 ) * 437.585 ); vL = position; vU = ( aU - .5 ) * 16.; float ex = 0.;
  if ( k == 4. ) vU = aU; if ( k == 11. || k == 15. ) { float c = k == 15. ? aQ.z : floor( num + .5 ); vU = vec2( ( mod( c, 8. ) + .012 + aU.x * .976 ) / 8., 1. - ( floor( c / 8. ) + 1. - .012 - aU.y * .976 ) / 8. ); }
  if ( k == 12. ) { float c = mod( floor( num + .5 ), 256. ); ex = floor( ( num + .5 ) / 256. ); vU = vec2( ( mod( c, 4. ) + aU.x ) / 4., 1. - ( floor( c / 4. ) + 1. - aU.y ) / 64. ); } if ( k == 13. ) ex = num;
  vK = vec4( k, sd, aQ.w * 8., ex ); }`;
/** 0..1 how brightly the lens l (0 red, 1 amber, 2 green, 3 red man, 4 green man) of a signal shines. num = group + 2 * offset. */
const SIGNAL = /* glsl */`
float stSignal( float l, float num ) { float g = mod( num, 2. ), t = mod( uTime + floor( num * .5 ) * .01 * ${CYCLE}. - g * ${CYCLE / 2}., ${CYCLE}. ), go = step( t, ${GO}. ), am = step( ${GO}., t ) * step( t, ${GO + AMBER}. ), pre = step( ${CYCLE - 2}., t );
  if ( l < .5 ) return 1. - go - am; if ( l < 1.5 ) return max( am, pre ); if ( l < 2.5 ) return go; float walk = step( t, ${GO - 5}. ), blink = step( ${GO - 5}., t ) * step( t, ${GO}. ) * step( .5, fract( uTime * 1.5 ) ); return l < 3.5 ? 1. - max( walk, step( t, ${GO}. ) ) : max( walk, blink ); }`;
const SOLID_P = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tS; uniform sampler2D tN; uniform sampler2D tAtlas; uniform sampler2D tText; uniform float uLampK; uniform float uWet;
varying vec3 vC; varying vec3 vQ; varying vec2 vU; varying vec3 vN; varying vec3 vL; flat varying vec4 vK; vec3 gN = vec3( 0., 1., 0. ), gE = vec3( 0. ); float gRough = .9, gMetal = 0.;
vec3 tF( vec2 p ) { return texture( tN, p / 32. ).rgb; } float tV( vec2 p ) { return texture( tN, p / 64. ).a; }
/** Is this lamp on? They come on one after the other and flicker while they warm up. */
float sLamp( float seed ) { float k = ( uLampK - seed * .82 ) / .16; if ( k <= 0. ) return 0.; if ( k >= 1. ) return 1.; return step( .45, fract( sin( floor( uTime * 16. ) * 1.7 + seed * 91. ) * 437.5 ) ) * ( .3 + .7 * k ); }
vec3 sBump( vec3 n, vec2 g, float k ) { vec3 t = abs( n.y ) > .7 ? vec3( 1., 0., 0. ) : normalize( vec3( n.z, 0., - n.x ) ), b = cross( n, t ); return normalize( n + ( t * g.x + b * g.y ) * k ); }
${SIGNAL}`;
const SOLID_F = /* glsl */`
{
  vec3 wp = vSLWorld; float dist = distance( wp, cameraPosition ), ig = slIGN( gl_FragCoord.xy ), r = vK.z; if ( dist > r * .86 && ig < smoothstep( r * .86, r * .985, dist ) ) discard;
  int k = int( vK.x + .5 ); vec3 col = vC, N = normalize( vN ); if ( ! gl_FrontFacing ) N = - N; float e = vQ.z, sd = vK.y, nr = 1. - smoothstep( 14., 55., dist ); gRough = vQ.x; gMetal = vQ.y; float n1 = tV( wp.xz * 2.3 + wp.y * 3.1 ), n2 = tV( vec2( wp.x + wp.z, wp.y ) * 11. );
  if ( k == 0 ) { col *= .86 + .2 * n1; gRough = clamp( gRough + ( n2 - .5 ) * .2, .08, 1. ); col = mix( col, col * .75 + .01, smoothstep( .6, .95, n2 * .6 + n1 * .5 ) * .4 ); }
  else if ( k == 1 ) { vec2 u = vU + sd * 7.; float a = tV( vec2( u.x * 74., u.y * 3.3 ) ) * .6 + tV( vec2( u.x * 190., u.y * 7. ) ) * .4, b = tV( vec2( u.x * 9., u.y * 1.1 ) ); col *= mix( .55, 1.05, mix( .5, a, nr ) ) * mix( .85, 1.14, b ); col = mix( col, vec3( .26, .25, .23 ) * ( .6 + .8 * a ), e ); gRough = .7 + .22 * a; N = sBump( N, vec2( a - .5, 0. ), .22 * nr ); }
  else if ( k == 18 ) { vec2 u = vU + sd * 3.; float a = tV( vec2( u.x * 60., u.y * 2.6 ) ); col *= .88 + .16 * mix( .5, a, nr ) - .10 * smoothstep( .16, .0, vL.y ); gRough = .62 + .2 * a; N = sBump( N, vec2( a - .5, 0. ), .1 * nr ); }
  else if ( k == 2 ) { float g = tV( vU * 130. ), h = tV( vU * 47. + 7. ); col *= mix( 1., .66 + .45 * g + .26 * h, nr ) * ( .88 + .24 * n1 ); gRough = .66 + .2 * g; N = sBump( N, vec2( g, h ) - .5, .2 * nr ); }
  else if ( k == 3 ) { col *= .86 + .26 * n1; gRough = clamp( gRough + ( n2 - .5 ) * .25, .1, 1. ); }
  else if ( k == 4 || k == 11 || k == 15 ) { col = texture( tAtlas, vU ).rgb * ( k == 15 ? .86 : .82 ); gMetal = 0.; if ( k != 15 && ! gl_FrontFacing ) { col = vec3( .42, .43, .44 ); gRough = .5; } if ( k == 15 ) { col *= .9 + .1 * n2; } else gE = texture( tAtlas, vU ).rgb * e * sLamp( sd ) * 1.6; }
  else if ( k == 12 ) { float a = texture( tText, vU ).r; int st = int( vK.w + .5 ); vec3 bg = st == 1 ? vec3( .87, .53, .02 ) : st == 2 ? vec3( .01, .09, .33 ) : st == 3 ? vec3( .01, .2, .09 ) : vec3( .82, .82, .79 ), ink = st == 2 || st == 3 ? vec3( .85 ) : vec3( .012 ); a = smoothstep( .28, .72, a ); col = mix( bg, ink, a ); gRough = .45; gMetal = 0.; if ( ! gl_FrontFacing ) col = vec3( .42, .43, .44 ); }
  else if ( k == 5 ) { float on = sLamp( sd ); gE = vC * ( .3 + e * 9. ) * on; col = mix( vec3( .62, .61, .57 ), vC, .3 ); gRough = .3; }
  else if ( k == 6 ) { float w = tV( vU * vec2( 5., 1.4 ) + sd * 9. ), t = tV( vU * 160. ); col *= .84 + .2 * w - .08 * t * nr; N = sBump( N, vec2( w - .5, 0. ), .35 ); gRough = .95; if ( ! gl_FrontFacing ) col *= .82; }
  else if ( k == 7 ) { if ( e > .5 ) { vec2 q = fract( vU ) * 2. - 1.; if ( length( q * vec2( 1., 1.0 + .5 * q.y ) ) > .82 + .16 * ig ) discard; } float a = tV( vL.xy * 23. + vL.z * 19. + sd * 40. ), b = tV( vL.zy * 57. ), c = tV( vL.xz * 5.3 + vL.y * 4.1 ); col *= mix( .8, .42 + 1.25 * a * b * 1.5 + .25 * c, nr ) * ( .62 + .5 * smoothstep( .0, 1.1, vL.y ) ); N = normalize( N + ( vec3( a, b, tV( vL.xz * 37. ) ) - .5 ) * 1.5 * nr ); gRough = .85; }
  else if ( k == 8 ) { vec4 a = texture( tS, vec3( vU / 3., 7. ) ); col *= .6 + .85 * a.w; float str = tV( vec2( vU.x * 5., vU.y * .4 ) ); col *= .82 + .26 * str; N = sBump( N, a.xy * 2. - 1., .7 * nr ); gRough = .82; }
  else if ( k == 17 ) { vec4 a = texture( tS, vec3( vU / 2.4, 5. ) ); col *= mix( .8, .45 + 1.2 * a.w, .6 + .4 * nr ); N = sBump( N, a.xy * 2. - 1., 1.1 ); gRough = .88; float jo = 1. - smoothstep( .28, .5, a.z ); col = mix( col, col * .42, jo * .7 ); col = mix( col, vec3( .10, .13, .05 ), smoothstep( .62, .9, n1 ) * .35 ); }
  else if ( k == 9 ) { float fr = pow( 1. - abs( dot( N, normalize( cameraPosition - wp ) ) ), 3. ); if ( ig > .10 + .6 * fr ) discard; col = vC * .25; gRough = .05; }
  else if ( k == 16 ) { float m = max( e, .05 ) * ${POLY ? '.7' : '.25'}; vec2 q = abs( fract( vec2( vU.x + vU.y, vU.x - vU.y ) / m ) - .5 ); float px = dist * .0011 / m, w = .05, l = max( q.x, q.y ), near = smoothstep( .5 - w - px, .5 - w + px * .3, l ); float cover = mix( near, .13, smoothstep( .12, .4, px ) ); if ( cover < .06 + .9 * ig ) discard; }
  else if ( k == 13 ) { float on = stSignal( e * 8., vK.w ); gE = vC * on * 5.; col = vC * .12; gRough = .3; }
  else if ( k == 14 ) { col = vC; vec2 q = wp.xz * 3.; N = normalize( vec3( tV( q + uTime * vec2( 3., 2. ) ) - .5, 3.2, tV( q.yx * 1.3 - uTime * 2.5 ) - .5 ) ); gRough = .06; }
  else { float a = tF( vU * 3. + sd * 5. ).r, b = tV( vU * 31. ); col = mix( mix( vec3( .16, .06, .025 ), vec3( .36, .17, .08 ), a ), col, smoothstep( .45, .65, a * .8 + b * .3 ) * ( 1. - e ) ); gRough = .72 + .2 * b; gMetal = .25; }
  float wet = uWet * smoothstep( .1, .8, N.y ); col *= 1. - .3 * wet; gRough = mix( gRough, .25, wet * .6 ); gN = N; diffuseColor.rgb = col;
}`;
/** The one material of all instanced things. */
export function solidMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.name = 'street-solid'; m.shadowSide = THREE.DoubleSide;
  return patchMaterial(m, { key: 'street-solid', uniforms: SU, vertexPars: SOLID_V, replaceVertex: { beginnormal_vertex: 'vec3 objectNormal = aN.xyz / 127.;', begin_vertex: SOLID_VM }, fragmentPars: SOLID_P,
    fragment: { map_fragment: SOLID_F, roughnessmap_fragment: 'roughnessFactor = clamp( gRough, .05, 1. );', metalnessmap_fragment: 'metalnessFactor = gMetal;', normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( gN, 0. ) ).xyz );', emissivemap_fragment: 'totalEmissiveRadiance += gE;' } });
}
export function solidDepth() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); return patchMaterial(m, { key: 'street-depth', uniforms: { ...SU, uTime: U.uTime }, vertexPars: PLACE_V, replaceVertex: { begin_vertex: 'vec4 tn; vec3 transformed = stPlace( position, tn ); if ( aC.w == 9. || aC.w == 16. ) transformed.y = -1e4;' } }); }

/** Colour of the light for a group at time t: 'green', 'amber', 'red' or 'ready' (red and amber together). */
export function signalState(group, offset, t) { t = (((t + Math.round(offset * 100) / 100 * CYCLE - group * CYCLE / 2) % CYCLE) + CYCLE) % CYCLE; return t < GO ? 'green' : t < GO + AMBER ? 'amber' : t >= CYCLE - 2 ? 'ready' : 'red'; }

// ---- paint on the road ------------------------------------------------------------------------------------------------------------
/** aP: 0 white, 1 yellow, 2 red brown, plus 4 when it is old and worn. */
export function paintMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.name = 'street-paint';
  return patchMaterial(m, { key: 'street-paint', uniforms: SU, vertexPars: 'attribute float aP; varying float vP;', vertex: { begin_vertex: 'vP = aP;' }, fragmentPars: 'varying float vP; uniform sampler2D tN; uniform float uWet; float tV( vec2 p ) { return texture( tN, p / 64. ).a; }',
    fragment: { map_fragment: /* glsl */`{ vec2 q = vSLWorld.xz; float d = distance( vSLWorld, cameraPosition ), nr = 1. - smoothstep( 20., 90., d ), a = tV( q * 19. ), b = tV( q * 3.1 + 7. ), c = tV( q * .37 ), old = step( 3.5, vP ); float w = a * .5 + b * .35 + c * .3; if ( w > mix( mix( .92, .93, nr ), mix( .8, .76, nr ), old ) + .06 * slIGN( gl_FragCoord.xy ) || d > 330. + 30. * slIGN( gl_FragCoord.xy ) ) discard; vec3 k = mod( vP, 4. ) < .5 ? vec3( .74, .74, .71 ) : mod( vP, 4. ) < 1.5 ? vec3( .78, .47, .045 ) : vec3( .30, .09, .06 ); diffuseColor.rgb = k * ( .74 + .22 * b + .10 * a ) * ( 1. - .25 * uWet ); }`, roughnessmap_fragment: 'roughnessFactor = mix( .62, .2, uWet );' } });
}

// ---- wires, ropes: bars that never get thinner than a pixel ------------------------------------------------------------------------
export function wireMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }); m.name = 'street-wire';
  return patchMaterial(m, { key: 'street-wire', uniforms: SU, vertexPars: 'attribute vec3 aA; attribute vec3 aB; attribute vec4 aW; uniform float uPixel; varying float vW; varying float vC;',
    replaceVertex: { beginnormal_vertex: 'vec3 wP = ( modelMatrix * vec4( mix( aA, aB, position.y ), 1. ) ).xyz, wV = normalize( cameraPosition - wP ), wD = normalize( aB - aA + vec3( 0., 1e-5, 0. ) ), wS = normalize( cross( wD, wV ) ); vec3 objectNormal = wV;', begin_vertex: 'float wR = distance( cameraPosition, wP ) * uPixel * .62, wT = max( aW.x, wR ); vW = aW.x / wT; vC = aW.z; vec3 transformed = mix( aA, aB, position.y ) + wS * position.x * wT - vec3( 0., 1., 0. ) * 4. * aW.y * position.y * ( 1. - position.y );' },
    fragmentPars: 'varying float vW; varying float vC;', fragment: { map_fragment: 'if ( vW < .98 && slIGN( gl_FragCoord.xy ) > max( .12, vW * 1.15 ) ) discard; diffuseColor.rgb = vec3( vC );' } });
}

// ---- halo of lamps --------------------------------------------------------------------------------------------------------------------
/** iP: x y z radius, iC: colour and moment of switching on. uFar: x = halos nearer than this are drawn, y = and up to here. */
export function glowMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, defines: { SL_ADDITIVE: 1 }, uniforms: { ...U, uLampK: SU.uLampK, uPixel: SU.uPixel, uHaze: { value: 0.3 } },
    vertexShader: /* glsl */`#include <fog_pars_vertex>
      attribute vec4 iP; attribute vec4 iC; varying vec2 vQ; varying vec3 vC; varying float vS; uniform float uLampK; uniform float uPixel; uniform float uTime; uniform float uHaze;
      void main() { vQ = position.xy; float sd = iC.w, k = clamp( ( uLampK - sd * .82 ) / .16, 0., 1. ); if ( k < 1. && k > 0. ) k *= step( .45, fract( sin( floor( uTime * 16. ) * 1.7 + sd * 91. ) * 437.5 ) ); vec4 mvPosition = viewMatrix * vec4( iP.xyz, 1. ); float d = - mvPosition.z; mvPosition.xyz *= ( d - .6 ) / d; float px = d * uPixel, r = max( iP.w * ( 1. + uHaze ), px * 1.7 ); vS = clamp( iP.w * .12 / ( px * 1.2 ), 0., 1. ); vC = iC.rgb * k * mix( .5, 1., vS ); mvPosition.xy += position.xy * r; if ( k <= 0. ) mvPosition.z = 1e3;
        #include <fog_vertex>
        gl_Position = projectionMatrix * mvPosition; }`,
    fragmentShader: /* glsl */`#include <common>
      #include <fog_pars_fragment>
      varying vec2 vQ; varying vec3 vC; varying float vS; uniform float uHaze;
      void main() { float d = length( vQ ); if ( d > 1. ) discard; float a = 1. - d, core = exp( - d * d * 60. ) * 1.5, halo = a * a * ( .012 / ( d * d + .03 ) ) * ( .5 + 1.5 * uHaze ); float k = mix( exp( - d * d * 7. ) * .8, core + halo, vS ); gl_FragColor = vec4( vC * k, 1. );
        #include <fog_fragment>
      }` });
}
