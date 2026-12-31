// Look of the ground: streets, pavements, squares, pitches, lawns, forest floor and bare rock, all in one material. Meshes come from groundmesh.js.
// Attributes: aM = class, spare..; aC0 = lawn, field, forest floor, rock; aC1 = paved, wet, sand, trees.
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';
import { POLY } from '../render/look.js';
import { bakeStreetTextures, TILE as TX } from './groundtex.js';

const RN = 512; // side of the edge map, see groundmesh.js

export const GU = { tS: { value: null }, tN: { value: null }, uWet: { value: 0 } };
/** Two lookups with different offsets, blended by slow noise, so that no tile repeats visibly. p in tiles. */
const TILED = /* glsl */`
uniform sampler2D tN; uniform float uWet; uniform sampler2DArray tS;
vec4 sT( float layer, vec2 p ) { vec2 dx = dFdx( p ), dy = dFdy( p ); return textureGrad( tS, vec3( p, layer ), dx * .8, dy * .8 ); }
vec4 sR( float layer, vec2 p, float k ) { vec2 dx = dFdx( p ) * .8, dy = dFdy( p ) * .8; k *= 6.; float i = floor( k ), f = k - i; vec2 oa = sin( vec2( 3., 7. ) * i ) * 3.1, ob = sin( vec2( 3., 7. ) * ( i + 1. ) ) * 3.1; vec4 a = textureGrad( tS, vec3( p + oa, layer ), dx, dy ), b = textureGrad( tS, vec3( p + ob, layer ), dx, dy ); return mix( a, b, smoothstep( .25, .75, f - .25 * ( a.z - b.z ) ) ); }
`;
/** Granite of the south coast: grey to pink, cracks, quartz veins, lichen and dark water stains. Also used by nature-rocks.js. P world, N normal. */
export const ROCK_GLSL = TILED + /* glsl */`
vec3 rockLook( vec3 P, vec3 N, float nr, out vec3 n, out float rough ) {
  vec3 w = pow( abs( N ), vec3( 4. ) ); w /= w.x + w.y + w.z; vec4 L = texture( tN, P.xz * .013 + P.y * .009 + .1 ), M = texture( tN, P.xz * .061 + P.y * .05 + .4 ); vec4 G = vec4( 0. ), H = vec4( 0. ); vec3 g = vec3( 0. ), h = vec3( 0. );
  // big and small relief from two scales of the granite layer, projected along the main axes
  if ( w.y > .12 ) { vec4 a = sR( ${TX.granite.i}., P.xz / 9.7, L.r ), b = sT( ${TX.granite.i}., P.xz / 2.3 ); G += a * w.y; H += b * w.y; g += vec3( a.x - .5, 0., a.y - .5 ) * w.y; h += vec3( b.x - .5, 0., b.y - .5 ) * w.y; }
  if ( w.x > .12 ) { vec4 a = sR( ${TX.granite.i}., P.zy / 9.7, L.r ), b = sT( ${TX.granite.i}., P.zy / 2.3 ); G += a * w.x; H += b * w.x; g += vec3( 0., a.y - .5, a.x - .5 ) * w.x; h += vec3( 0., b.y - .5, b.x - .5 ) * w.x; }
  if ( w.z > .12 ) { vec4 a = sR( ${TX.granite.i}., P.xy / 9.7, L.r ), b = sT( ${TX.granite.i}., P.xy / 2.3 ); G += a * w.z; H += b * w.z; g += vec3( a.x - .5, a.y - .5, 0. ) * w.z; h += vec3( b.x - .5, b.y - .5, 0. ) * w.z; }
  float s = max( w.y * step( .12, w.y ) + w.x * step( .12, w.x ) + w.z * step( .12, w.z ), .01 ); G /= s; H /= s;
  vec3 r = mix( vec3( .20, .19, .178 ), vec3( .40, .372, .345 ), clamp( M.r * .7 + G.w * .75 - .25, 0., 1. ) ); r = mix( r, vec3( .40, .315, .275 ), smoothstep( .5, .68, L.g ) * .55 ); r *= mix( 1., .55 + .9 * H.w, .35 + .5 * nr ) * ( .78 + .4 * smoothstep( .2, .7, G.z ) );
  float vn = 1. - smoothstep( .003, .012, abs( texture( tN, P.xz * vec2( .021, .034 ) + P.y * .013 ).b - .47 ) ); r = mix( r, vec3( .60, .575, .54 ), vn * .45 * smoothstep( .4, .55, M.g ) );
  // lichen in small round spots, moss in the hollows, water stains down the steep sides
  float sp = texture( tN, ( P.xz + P.yy * .7 ) * .33 ).a, li = smoothstep( .62, .74, sp + ( M.b - .5 ) * .8 ); r = mix( r, mix( vec3( .10, .105, .09 ), vec3( .40, .41, .34 ), step( .5, M.g ) ), li * .5 ); r = mix( r, vec3( .055, .065, .022 ) * ( .6 + H.w ), smoothstep( .56, .66, L.b + ( .5 - G.z ) * .35 ) * smoothstep( .35, .85, N.y ) * .75 );
  float st = smoothstep( .5, .7, texture( tN, vec2( ( P.x * w.z + P.z * w.x ) * .21, P.y * .017 ) ).g ) * ( 1. - smoothstep( .3, .8, N.y ) ); r *= 1. - .5 * st;
  n = normalize( N + ( g * 1.5 + h * 1.2 * nr ) * ( 1. - uWet * .3 ) ); rough = mix( .9, .72, st ); return r;
}`;
const PARS = /* glsl */`
precision highp sampler2DArray; ${ROCK_GLSL} uniform sampler2D tInfo; uniform float uHas; flat varying float vCls; varying vec4 vC0; varying vec4 vC1; varying vec3 vGN; varying vec2 vTile;
float tV( vec2 p ) { return texture( tN, p / 64. ).a; }
vec3 gN = vec3( 0., 1., 0. ); float gRough = .9; float gFlat = 0.; vec4 gL, gM; // slow and middle noise
/** Ways the ground can look. xz metres, nr: 1 near, ed: metres to the edge, steep: normal. fills n (tilt) and gRough. */
vec3 gLook( int k, vec3 P, vec3 N, float nr, float ed, out vec2 n ) {
  vec2 xz = P.xz; bool town = distance( xz, vec2( -2560., -650. ) ) < 720.; n = vec2( 0. ); gRough = .92; gFlat = 0.; float a1 = gL.r; vec3 c;
  if ( k == 0 ) { // asphalt: patches, sealed cracks, wheel tracks
    vec4 a = sR( ${TX.asphalt.i}., xz / 2.4, a1 ); n = ( a.xy * 2. - 1. ) * .9 * nr; gRough = .9; gFlat = 1.; float t = mix( .5, a.w, nr ); c = mix( vec3( .078, .077, .076 ), vec3( .168, .165, .158 ), t * .62 + gL.g * .28 + gM.r * .14 );
    vec2 q = vec2( xz.x * .82 + xz.y * .57, - xz.x * .57 + xz.y * .82 ) / vec2( 13., 8. ), id = floor( q ), f = ( fract( q ) - .5 ) * vec2( 13., 8. ); float h = slHash( id ); if ( h > .86 ) { vec2 sz = vec2( 1.2 + 3. * slHash( id + 7. ), .7 + 1.3 * slHash( id + 13. ) ), e = abs( f ) - sz; float d = max( e.x, e.y ) + ( gM.g - .5 ) * .12, in1 = 1. - smoothstep( -.01, .02, d ), rim = ( 1. - smoothstep( .02, .05, abs( d ) ) ); c = mix( c, c * ( h > .93 ? .7 : 1.18 ), in1 * .8 ); c *= 1. - .45 * rim * nr; }
    float ck = abs( texture( tN, xz * .021 + .3 ).b - .5 ), mk = smoothstep( .52, .62, gL.b ); c = mix( c, vec3( .03 ), ( 1. - smoothstep( .003, .006, ck ) ) * mk * .75 * nr ); if ( ed < 3.8 ) { float tr = exp( - pow( ( ed - .95 ) / .3, 2. ) ) + exp( - pow( ( ed - 2.45 ) / .32, 2. ) ); c *= 1. - tr * .10; gRough -= tr * .1; } return c; }
  if ( k == 1 || k == 13 ) { vec4 a = sT( ${TX.slabs.i}., xz / 3.2 ); n = ( a.xy * 2. - 1. ) * nr; gRough = .82; gFlat = .8; c = mix( vec3( .16, .155, .147 ), vec3( .37, .36, .342 ), a.w * .8 + gM.r * .2 ); return k == 1 ? c : c * 1.12; }
  if ( k == 2 ) { vec4 a = sT( ${TX.setts.i}., xz / 2.4 ); n = ( a.xy * 2. - 1. ) * nr; gRough = .8; gFlat = .5; return mix( vec3( .085, .082, .078 ), vec3( .33, .32, .305 ), a.w ); }
  if ( k == 3 ) { vec4 a = sR( ${TX.ballast.i}., xz / .85, a1 ); n = ( a.xy * 2. - 1. ) * .7 * nr; c = mix( vec3( .19, .172, .148 ), vec3( .43, .40, .35 ), mix( .5, a.w, nr ) * .6 + gM.r * .4 ); return c * ( .86 + .28 * gL.g ); }
  if ( k == 4 ) { vec4 a = sR( ${TX.lawn.i}., xz / 1.5, a1 ); n = ( a.xy * 2. - 1. ) * .5 * nr; gRough = .95; c = mix( vec3( .044, .066, .012 ), vec3( .132, .178, .04 ), mix( .45, a.w * ( .4 + .6 * a.z ), nr ) * .7 + gM.r * .3 ); c *= mix( vec3( 1. ), town ? vec3( 1.04, 1.02, .9 ) : vec3( 1.26, 1.06, .75 ), smoothstep( .5, .72, gL.g ) ); return mix( c, vec3( .075, .10, .025 ), smoothstep( .62, .7, gM.b ) * .5 ); }
  if ( k == 5 ) { vec4 a = sR( ${TX.lawn.i}., xz / 2.1, a1 ); n = ( a.xy * 2. - 1. ) * .8 * nr; c = mix( vec3( .06, .072, .02 ), vec3( .235, .215, .085 ), mix( .45, a.w * ( .4 + .6 * a.z ), nr ) * .6 + gM.g * .4 ); return mix( c, c * vec3( .72, .95, .62 ), smoothstep( .4, .6, gL.b ) ); }
  if ( k == 6 ) { vec4 a = sR( ${TX.litter.i}., xz / 2., a1 ); n = ( a.xy * 2. - 1. ) * .8 * nr; float t = mix( .5, a.w, nr ), mo = smoothstep( .47, .6, gM.g + ( a.z - .5 ) * .3 ); c = mix( mix( vec3( .042, .028, .016 ), vec3( .165, .105, .058 ), t ), mix( vec3( .022, .030, .008 ), vec3( .085, .105, .028 ), t ), mo ); float far = 1. - nr; return mix( c, mix( vec3( .042, .05, .017 ), vec3( .06, .066, .024 ), gM.r ), far * .75 ); }
  if ( k == 7 ) { vec3 r3; c = rockLook( P, N, nr, r3, gRough ); n = ( r3 - N ).xz * 1.25; return c; }
  if ( k == 8 ) { vec4 a = sR( ${TX.sand.i}., xz / 2., a1 ); n = ( a.xy * 2. - 1. ) * .6 * nr; c = mix( vec3( .36, .29, .19 ), vec3( .66, .57, .42 ), mix( .5, a.w, nr ) * .6 + gM.r * .4 ); float w = 1. - smoothstep( .25, .75, P.y + ( gM.g - .5 ) * .5 ); gRough = mix( .92, .5, w ); return c * ( 1. - .52 * w ); }
  if ( k == 9 ) { vec4 a = sR( ${TX.lawn.i}., xz / .62, a1 ); n = ( a.xy * 2. - 1. ) * .35 * nr; gRough = .96; c = mix( vec3( .018, .072, .016 ), vec3( .058, .165, .042 ), mix( .45, a.w, nr ) * .75 + gM.r * .25 ); float g = tV( xz * 61. ) * nr; return mix( c, vec3( .42, .30, .15 ), smoothstep( .8, .9, g + ( gL.g - .5 ) * .35 ) * .55 ); }
  if ( k == 10 ) { vec4 a = sR( ${TX.asphalt.i}., xz / 1.1, a1 ); n = ( a.xy * 2. - 1. ) * .4 * nr; return mix( vec3( .27, .065, .04 ), vec3( .39, .115, .075 ), mix( .5, a.w, nr ) ) * ( .9 + .2 * gM.r ); }
  if ( k == 11 ) { vec4 a = sT( ${TX.concrete.i}., xz / 3. ); n = ( a.xy * 2. - 1. ) * nr; gRough = .84; gFlat = .8; c = mix( vec3( .20, .195, .185 ), vec3( .40, .39, .37 ), a.w * .65 + gL.g * .35 ); return c * ( 1. - .25 * smoothstep( .55, .7, gM.b ) ); }
  if ( k == 14 ) { vec4 a = sR( ${TX.asphalt.i}., xz / 2.1, a1 ); n = ( a.xy * 2. - 1. ) * .7 * nr; gRough = .9; gFlat = 1.; return mix( vec3( .10, .099, .097 ), vec3( .205, .2, .192 ), mix( .5, a.w, nr ) * .6 + gM.r * .4 ); }
  return vec3( .3 );
}`;
// class -> look: 0 asphalt 1 slabs 2 setts 3 gravel 4 lawn 5 meadow 6 forest floor 7 rock 8 sand 9 turf 10 track 11 concrete 12 plain 13 light slabs 14 path asphalt
const LOOKS = [5, 0, 14, 14, 13, 3, 9, 4, 3, 10, 0, 8, 6, 0, 0, 3, 6, 11, 12];
const FRAG = /* glsl */`{
  vec3 wp = vSLWorld; vec2 xz = wp.xz; float dist = distance( wp, cameraPosition ), nr = 1. - smoothstep( 26., 85., dist ); gL = texture( tN, xz * .0066 ); gM = texture( tN, xz * .035 + 9. ); float nS = texture( tN, xz * .26 ).r; vec3 N0 = normalize( vGN ); vec2 nx; vec3 col; int cls = int( vCls + .5 );
  const int LK[19] = int[19]( ${LOOKS.join(', ')} );
  // what lies next to this: distance to the edge, class over there, distance to the wall of a house
  float ed = 9., wd = 9.; int nb = cls; if ( uHas > .5 && dist < 130. ) { vec4 q = texture( tInfo, vTile ); ed = q.r > .99 ? 9. : q.r * 4.; wd = q.b > .99 ? 9. : q.b * 4.; nb = int( texelFetch( tInfo, clamp( ivec2( vTile * 512. ), ivec2( 0 ), ivec2( 511 ) ), 0 ).g * 255. + .5 ); }
  bool town = distance( xz, vec2( -2560., -650. ) ) < 720.; bool soft = cls == 0 || cls == 7 || cls == 16 || cls == 5 || cls == 8 || cls == 11 || cls == 12, nsoft = nb == 0 || nb == 7 || nb == 16 || nb == 5 || nb == 8 || nb == 11 || nb == 12; if ( town ) { if ( cls == 0 ) soft = false; if ( nb == 0 ) nsoft = false; }
  if ( cls == 0 || cls == 7 || cls == 16 || cls == 12 ) {
    vec4 a = vC0, b = vC1; float jit = ( gM.b - .5 ) * .8 + ( nS - .5 ) * .5; float steep = smoothstep( .80, .66, N0.y + jit * .12 ); if ( cls == 0 ) { a.w += steep * 1.8 * ( a.z + a.w + .25 * a.x + .3 * a.y ); }
    float w[7] = float[7]( a.x, a.y, a.z, a.w, b.x, b.y, b.z ); int L[7] = int[7]( 4, 5, 6, 7, town ? 1 : 14, 5, 8 ); int i0 = 0, i1 = 1; float m0 = -1., m1 = -1.; for ( int i = 0; i < 7; i ++ ) { float v = w[i]; if ( v > m0 ) { m1 = m0; i1 = i0; m0 = v; i0 = i; } else if ( v > m1 ) { m1 = v; i1 = i; } }
    int l0 = L[i0], l1 = L[i1]; if ( cls == 7 ) { l0 = 4; m1 = 0.; } if ( cls == 16 ) { l0 = 3; l1 = 6; m0 = .5; m1 = .5 + ( gM.r - .5 ) * .8; } if ( cls == 12 ) { l0 = 8; l1 = 7; m0 = .5; m1 = .4 + ( gL.b - .5 ) * 1.6; }
    col = gLook( l0, wp, N0, nr, ed, nx ); float k = m1 <= 0. || l0 == l1 ? 0. : smoothstep( -.14, .14, m1 - m0 + jit * .8 ); if ( k > .01 ) { vec2 n2; float r = gRough; vec3 c2 = gLook( l1, wp, N0, nr, ed, n2 ); col = mix( col, c2, k ); nx = mix( nx, n2, k ); gRough = mix( r, gRough, k ); } gFlat = 0.;
    if ( cls == 16 ) col *= .62 + .2 * gM.g; col *= 1. - .3 * b.w * a.z * ( 1. - nr * .5 );
    if ( cls == 7 ) { float s = ( xz.x * .6052 + xz.y * .7961 ) / 5.; col = mix( col, col * vec3( .92, 1.03, .92 ), .7 ); col *= 1. + .16 * ( smoothstep( .45, .55, abs( fract( s * .5 ) * 2. - 1. ) ) - .5 ) * smoothstep( .8, 2.4, ed ); }
  } else if ( cls == 18 ) { vec4 a = sT( ${TX.concrete.i}., vec2( xz.x + xz.y, wp.y * 2. ) / 1.7 ); col = mix( vec3( .20, .195, .188 ), vec3( .36, .352, .338 ), a.w ); nx = vec2( 0. ); gRough = .82; }
  else {
    int lk = LK[cls]; if ( cls == 3 && town ) lk = 1; if ( cls == 4 && town && ed > .55 && ed < 1.0 ) lk = 2; col = gLook( lk, wp, N0, nr, ed, nx ); if ( cls == 10 ) col = mix( col, vec3( .045, .11, .13 ), .6 ); if ( cls == 13 ) col *= .94; if ( cls == 15 ) col *= vec3( .72, .62, .54 );
    if ( cls == 6 ) { float s = ( xz.x * .6052 + xz.y * .7961 ) / 5.; col *= 1. + .05 * ( step( .5, fract( s ) ) - .5 ); }
    // dirt in the gutter, sand along the walls
    if ( cls == 1 || cls == 13 || cls == 2 ) { float g = 1. - smoothstep( .04, .30 + .35 * gM.r, ed + ( nS - .5 ) * .25 ); col = mix( col, vec3( .105, .09, .066 ) * ( .7 + .6 * nS ), g * .62 ); }
  }
  // soft edges: gravel, soil and grass run into each other, grass creeps over asphalt
  if ( ed < 1. && nb != cls ) {
    float j = ed + ( nS - .5 ) * .7 + ( gM.g - .5 ) * .5; vec2 n2; float r = gRough;
    if ( soft && nsoft && cls != 0 && nb != 0 ) { float k = .5 * ( 1. - smoothstep( .0, .5, j ) ); if ( k > .01 ) { vec3 c2 = gLook( LK[nb], wp, N0, nr, 9., n2 ); if ( nb == 16 ) c2 *= .7; col = mix( col, c2, k ); nx = mix( nx, n2, k ); gRough = r; } }
    else if ( soft && nsoft ) { float k = cls == 0 ? .75 * ( 1. - smoothstep( .1, .6, j ) ) : .85 * ( 1. - smoothstep( -.05, .32, j ) ); if ( k > .01 ) { vec3 c2 = gLook( cls == 0 ? ( nb == 16 ? 6 : LK[nb] ) : 5, wp, N0, nr, 9., n2 ); if ( nb == 16 ) c2 *= .8; col = mix( col, c2, k ); nx = mix( nx, n2, k ); gRough = r; } }
    else if ( nsoft && cls != 3 && cls != 4 && cls != 17 && cls != 18 ) { float k = 1. - smoothstep( .02, .16, j + .05 ); if ( k > .01 ) { vec3 c2 = gLook( gM.b > .5 ? 5 : 3, wp, N0, nr, 9., n2 ) * .85; col = mix( col, c2, k ); nx = mix( nx, n2, k ); gFlat *= 1. - k; gRough = r; } }
    else if ( soft && cls != 8 && nb != 3 && nb != 14 ) { float k = .8 * ( 1. - smoothstep( .05, .5, j ) ); if ( k > .01 ) { vec3 c2 = gLook( 3, wp, N0, nr, 9., n2 ) * .8; col = mix( col, c2, k ); nx = mix( nx, n2, k ); gRough = r; } }
  }
  if ( wd < 1.2 ) { float k = 1. - smoothstep( .0, .45 + .5 * gM.r, wd + ( nS - .5 ) * .3 ); col *= 1. - .34 * k; if ( cls == 0 && wd < .5 && ! town ) { float g = 1. - smoothstep( .3, .5, wd + ( nS - .5 ) * .2 ); vec2 n2; vec3 c2 = gLook( 3, wp, N0, nr, 9., n2 ); col = mix( col, c2 * .75, g * .8 ); } }
  // rain: dark, and water standing where the ground is flat and low
  float hol = texture( tN, xz * .017 + .37 ).g * .75 + gM.r * .25 - ( ed < 3.8 && cls == 1 ? .07 * ( exp( - pow( ( ed - .95 ) / .3, 2. ) ) + exp( - pow( ( ed - .15 ) / .2, 2. ) ) ) : 0. ), pd = uWet * gFlat * smoothstep( .47, .41, hol ) * smoothstep( .985, .998, N0.y ) * step( .02, uWet ); col *= 1. - uWet * ( .30 + .22 * gFlat ); gRough = mix( gRough, .34, uWet * ( .3 + .4 * gFlat ) ); gRough = mix( gRough, .045, pd ); col *= 1. - .45 * pd; nx *= 1. - pd;
  gN = normalize( N0 + vec3( nx.x, 0., nx.y ) * .8 ); diffuseColor.rgb = col;
}`;
/** Low poly look: every corner has one colour, every triangle takes that of its last corner. Same classes and covers as above. */
const FLAT_V = /* glsl */`{
  int cls = int( aM.x + .5 ); vec3 w = ( modelMatrix * vec4( position, 1. ) ).xyz; vec2 xz = w.xz; bool town = distance( xz, vec2( -2560., -650. ) ) < 720.; float h = slHash( floor( xz * .37 ) ), h2 = slHash( floor( xz * .043 ) + 5. ); vec3 c;
  const vec3 GRASS = vec3( .185, .345, .075 ), MEADOW = vec3( .33, .40, .11 ), FLOOR = vec3( .095, .165, .05 ), ROCK = vec3( .37, .355, .34 ), SAND = vec3( .74, .61, .40 ), GRAVEL = vec3( .44, .385, .30 ), SLABS = vec3( .40, .385, .36 ), PATH = vec3( .235, .235, .245 ), ROAD = vec3( .125, .13, .145 );
  if ( cls == 0 || cls == 7 || cls == 16 || cls == 12 ) {
    vec4 a = aC0, b = aC1; if ( cls == 0 ) a.w += smoothstep( .82, .66, normal.y ) * 1.8 * ( a.z + a.w + .25 * a.x + .3 * a.y ); a = a * a * a; vec3 q = b.xyz * b.xyz * b.xyz; float n = a.x + a.y + a.z + a.w + q.x + q.y + q.z + 1e-4;
    c = ( a.x * GRASS + a.y * MEADOW + a.z * FLOOR + a.w * ROCK + q.x * ( town ? SLABS : PATH ) + q.y * MEADOW * .8 + q.z * SAND ) / n; if ( n < .01 ) c = GRASS; if ( cls == 7 ) c = vec3( .16, .36, .075 ); if ( cls == 16 ) c = vec3( .27, .21, .135 ); if ( cls == 12 ) c = mix( SAND, SAND * .62, smoothstep( .8, .1, w.y ) ); c *= .90 + .14 * h + .08 * h2;
  } else {
    c = cls == 1 ? ROAD : cls == 2 ? PATH : cls == 3 ? ( town ? SLABS * .9 : PATH ) : cls == 4 ? SLABS * 1.12 : cls == 5 || cls == 8 ? GRAVEL : cls == 6 ? vec3( .06, .32, .085 ) : cls == 9 ? vec3( .52, .13, .075 ) : cls == 10 ? vec3( .07, .19, .23 ) : cls == 11 ? SAND : cls == 13 || cls == 14 ? ROAD * 1.18 : cls == 15 ? GRAVEL * .62 : cls == 17 ? vec3( .38, .375, .365 ) : vec3( .36, .355, .345 );
    if ( cls != 1 ) c *= .97 + .06 * h;
  }
  vGC = c;
}`;
/** Stands in where a mesh brings no map of its edges. */
const blank = new THREE.DataTexture(new Uint8Array([255, 0, 255, 0]), 1, 1); blank.needsUpdate = true;
function groundMaterial(own = {}) {
  return patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { key: 'city-ground', uniforms: { ...GU, tInfo: { value: blank }, uHas: { value: 0 }, ...own },
    vertexPars: 'attribute vec4 aM; attribute vec4 aC0; attribute vec4 aC1; flat varying float vCls; varying vec4 vC0; varying vec4 vC1; varying vec3 vGN; varying vec2 vTile;', vertex: { begin_vertex: 'vCls = aM.x; vC0 = aC0; vC1 = aC1; vGN = normal; vTile = position.xz / 256.;' },
    fragmentPars: PARS, replaceFragment: { map_fragment: FRAG, roughnessmap_fragment: 'float roughnessFactor = gRough;' }, fragment: { normal_fragment_maps: 'normal = normalize( mat3( viewMatrix ) * gN );' },
    poly: { uniforms: { uWet: GU.uWet }, vertexPars: 'attribute vec4 aM; attribute vec4 aC0; attribute vec4 aC1; flat varying vec3 vGC; float slHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }', vertex: { begin_vertex: FLAT_V }, fragmentPars: 'flat varying vec3 vGC; uniform float uWet;', replaceFragment: { map_fragment: 'diffuseColor.rgb = vGC * ( 1. - .28 * uWet );' }, fragment: {} } });
}
export class Ground {
  constructor(renderer) {
    if (POLY) { const d = new Uint8Array([128, 128, 128, 128]), a = GU.tS.value = new THREE.DataArrayTexture(d, 1, 1, 1), n = GU.tN.value = new THREE.DataTexture(d, 1, 1); a.needsUpdate = n.needsUpdate = true; } else { const t = GU.tS.value = bakeStreetTextures(renderer); GU.tN.value = t.userData.noise; }
    this.mat = groundMaterial();
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  }
  mesh(g) {
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 4, true)); b.setAttribute('aM', new THREE.BufferAttribute(g.mat, 4)); const c = new THREE.InterleavedBuffer(g.cov, 8); b.setAttribute('aC0', new THREE.InterleavedBufferAttribute(c, 4, 0, true)); b.setAttribute('aC1', new THREE.InterleavedBufferAttribute(c, 4, 4, true)); b.setIndex(new THREE.BufferAttribute(g.idx, 1)); b.computeBoundingSphere();
    let mat = this.mat; if (g.info && POLY) b.userData.grow = g.grow; else if (g.info) { const t = new THREE.DataTexture(g.info, RN, RN); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; mat = groundMaterial({ tInfo: { value: t }, uHas: { value: 1 } }); b.addEventListener('dispose', () => { t.dispose(); mat.dispose(); }); b.userData.info = t; b.userData.grow = g.grow; }
    const m = new THREE.Mesh(b, mat); m.castShadow = m.receiveShadow = true; m.name = 'ground'; return m;
  }
}
