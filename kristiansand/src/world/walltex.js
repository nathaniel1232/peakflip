// Building surfaces, painted by the GPU once at start-up: cladding, roof tiles, brick, plaster, stone, sheet and so on.
//   A: sqrt(albedo) rgb, height     B: normal xy, roughness, occlusion
import * as THREE from 'three';
import { fsPass, FS_VERT } from '../render/fsq.js';

// ROUGH roughcast render, LIME smooth painted plaster, BATTEN upright board and batten, LAP horizontal cladding, PAN pantiles, FLATTILE flat concrete tiles, TIN trapezoid sheet, FELT roofing felt, SOD grass on a roof
export const TX = { ROUGH: 0, LIME: 1, RUBBLE: 2, ASHLAR: 3, BATTEN: 4, LOG: 5, PAN: 6, FLATTILE: 7, SLATE: 8, COPPER: 9, SEAM: 10, BETON: 11, GRANITE: 12, BRICK: 13, TIN: 14, CLOTH: 15, METAL: 16, PAINT: 17, DECK: 18, FELT: 19, LAP: 20, SOD: 21, WOOD: 22 };
/** Metres covered by one repeat of each layer. */
export const TSIZE = [2.4, 3.2, 3.2, 2.7, 2.2, 1.6, 2.1, 2.1, 2.4, 2.4, 2.4, 3.0, 1.2, 1.5, 1.52, 0.5, 1.2, 1.6, 2.2, 4.0, 2.2, 2.4, 0.6];
/** Height range in metres, used for the normals. */
const AMP = [0.0055, 0.0045, 0.06, 0.022, 0.024, 0.045, 0.07, 0.028, 0.014, 0.028, 0.028, 0.006, 0.0012, 0.011, 0.035, 0.0009, 0.0006, 0.0011, 0.012, 0.006, 0.02, 0.09, 0.005];
/** Metalness per layer. */
export const TMETAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.15, 0.75, 0, 0, 0, 0.7, 0, 0.9, 0, 0, 0, 0, 0, 0];
const N = TSIZE.length, SIZE = 512, RAW = 1024;

const LIB = /* glsl */`
float h1( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec2 h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
vec2 wr( vec2 p, vec2 n ) { return mod( p, n ); }
// tiling gradient noise, about -1..1
float gn( vec2 p, vec2 n ) { vec2 i = floor( p ), f = p - i, u = f * f * f * ( f * ( f * 6. - 15. ) + 10. );
  vec2 a = h2( wr( i, n ) ) * 2. - 1., b = h2( wr( i + vec2( 1., 0. ), n ) ) * 2. - 1., c = h2( wr( i + vec2( 0., 1. ), n ) ) * 2. - 1., d = h2( wr( i + 1., n ) ) * 2. - 1.;
  return 1.5 * mix( mix( dot( a, f ), dot( b, f - vec2( 1., 0. ) ), u.x ), mix( dot( c, f - vec2( 0., 1. ) ), dot( d, f - 1. ), u.x ), u.y ); }
float fb( vec2 u, vec2 n, int o ) { float s = 0., a = .5, t = 0.; for ( int i = 0; i < 6; i ++ ) { if ( i >= o ) break; s += a * gn( u * n, n ); t += a; a *= .52; n *= 2.; } return s / t; }
// tiling cells: x distance to the border, y id, z distance to the centre
vec3 vc( vec2 u, vec2 n, float jit ) { vec2 p = u * n, b = floor( p ), f = p - b; vec2 mg = vec2( 0. ), mr = vec2( 0. ); float md = 9.;
  for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = vec2( float( i ), float( j ) ), r = g + .5 + jit * ( h2( wr( b + g, n ) ) - .5 ) - f; float d = dot( r, r ); if ( d < md ) { md = d; mr = r; mg = g; } }
  float e = 9.; for ( int j = -2; j <= 2; j ++ ) for ( int i = -2; i <= 2; i ++ ) { vec2 g = mg + vec2( float( i ), float( j ) ), r = g + .5 + jit * ( h2( wr( b + g, n ) ) - .5 ) - f; if ( dot( mr - r, mr - r ) > 1e-5 ) e = min( e, dot( .5 * ( mr + r ), normalize( r - mr ) ) ); }
  return vec3( e, h1( wr( b + mg, n ) + 7.7 ), sqrt( md ) ); }
float ss( float a, float b, float x ) { return smoothstep( a, b, x ); }
// wood grain along v: x fibre 0..1, y broad figure 0..1
vec2 grain( vec2 u, float id ) { vec2 q = u + vec2( id * 3.17, id * 1.31 ); float w = gn( q * vec2( 3., 1. ), vec2( 64. ) ) * .25; float a = gn( vec2( ( q.x + w * .06 ) * 90., q.y * 3. ), vec2( 512. ) ), b = gn( vec2( ( q.x + w * .1 ) * 34., q.y * 1.4 ), vec2( 512. ) ), c = gn( vec2( q.x * 210., q.y * 9. ), vec2( 1024. ) ); return vec2( .5 + .28 * a + .2 * c + .16 * b, .5 + .6 * b ); }
`;

const PAINT = /* glsl */`
varying vec2 vUv; uniform int uK; layout( location = 1 ) out vec4 oB;
${LIB}
void main() {
  vec2 u = vUv; vec3 c = vec3( .8 ); float h = .5, r = .9, x = 0.;
  if ( uK == 0 ) { // roughcast: thrown grains, brushed over many times
    vec3 a = vc( u + fb( u, vec2( 9. ), 3 ) * .004, vec2( 118. ), .95 ), b = vc( u + .37, vec2( 61. ), 1. ); float n = fb( u, vec2( 7. ), 5 ), f = fb( u, vec2( 70. ), 4 );
    h = .34 + .34 * ss( .62, .1, a.z ) * ( .4 + .6 * a.y ) + .2 * ss( .55, .1, b.z ) * step( .45, b.y ) + .16 * f + .16 * n; c = vec3( .90 + .05 * n + .05 * f ) * mix( vec3( 1. ), vec3( .97, .965, .945 ), ss( .0, .5, n ) ); c *= .86 + .16 * ss( .25, .75, h ); r = .93;
  } else if ( uK == 1 ) { // painted plaster: nearly smooth, float marks, a few fine cracks
    vec2 w = u + vec2( fb( u, vec2( 3. ), 3 ), fb( u + .5, vec2( 3. ), 3 ) ) * .04; float a = fb( w, vec2( 7., 9. ), 4 ), f = fb( u, vec2( 110. ), 3 ), g = fb( u, vec2( 38. ), 4 ), n = fb( u, vec2( 4. ), 4 ), cr = ss( .008, .0, vc( u + fb( u, vec2( 16. ), 3 ) * .05, vec2( 3. ), 1. ).x ) * ss( .12, .45, n );
    h = .5 + .12 * a + .16 * f + .14 * g - .2 * cr; c = vec3( .90 + .035 * n + .03 * f + .025 * g ) * ( 1. - .12 * cr ); r = .88 + .05 * a;
  } else if ( uK == 2 ) { // rubble masonry: granite and gneiss, wide lime joints
    vec2 w = u + vec2( fb( u, vec2( 6. ), 3 ), fb( u + .3, vec2( 6. ), 3 ) ) * .022; vec3 a = vc( w, vec2( 7., 12. ), .86 ); float n = fb( u + a.y, vec2( 22. ), 5 ), f = fb( u, vec2( 90. ), 3 ), e = a.x + n * .035; float st = ss( .035, .15, e ), id = a.y, id2 = fract( id * 7.31 ), id3 = fract( id * 23.7 );
    vec3 s = mix( vec3( .17, .16, .15 ), vec3( .47, .44, .40 ), id * id * .8 + .2 * id ); s = mix( s, vec3( .37, .28, .19 ), ss( .55, .95, id2 ) * .8 ); s = mix( s, vec3( .23, .265, .24 ), ss( .65, .95, id3 ) * .75 ); s *= .72 + .55 * n + .3 * f + .1; s = mix( s, vec3( .42, .42, .36 ), ss( .22, .42, fb( u + .7, vec2( 14. ), 4 ) ) * .35 );
    float lm = fb( u, vec2( 40. ), 4 ); h = mix( .1 + .08 * lm, .45 + .28 * sqrt( clamp( e * 2.4, 0., 1. ) ) + .24 * n + .16 * ( id3 - .5 ), st ); c = mix( vec3( .36, .345, .315 ) * ( .82 + .4 * lm ), s, st ); c *= mix( .78, 1., ss( .0, .16, abs( e - .09 ) + .02 ) ); r = .92;
  } else if ( uK == 3 ) { // cut stone in courses with rough faces
    float rows = 6., y = u.y * rows, ry = floor( y ), k = 3. + step( .5, h1( vec2( ry, 3. ) ) ), xo = h1( vec2( ry, 9. ) ), xx = u.x * k + xo, cx = floor( xx ); vec2 f = vec2( fract( xx ), fract( y ) ); vec2 sz = vec2( 2.7 / k, 2.7 / rows ); vec2 d = min( f, 1. - f ) * sz; float e = min( d.x, d.y ), id = h1( vec2( mod( cx, k ), ry ) + 2.3 );
    float n = fb( u + id * .37, vec2( 13. ), 5 ), g = fb( u, vec2( 150. ), 2 ); float face = ss( .006, .035, e + n * .006 ); h = .12 + face * ( .5 + .26 * n + .1 * g ) + .12 * face * ss( .02, .12, e ); c = mix( vec3( .44, .425, .39 ), mix( vec3( .47, .455, .42 ), vec3( .60, .575, .525 ), id ), face ) * ( .92 + .13 * n + .14 * g ); r = .88;
  } else if ( uK == 4 ) { // upright board and batten, 22 cm from board to board: outer boards 12 cm lie over the gaps of the inner ones. Painted, so hardly any grain
    float k = 10., xx = u.x * k, id = h1( vec2( floor( xx ), 5. ) ), f = fract( xx ), w = .55, d = min( f, w - f ) * .22, sd = min( f - w, 1. - f ) * .22, top = ss( .0, .0022, d ); vec2 g = grain( vec2( f / k + id * 5., u.y ), id * 31. ); float jy = min( fract( u.y + id * 1.7 ), 1. - fract( u.y + id * 1.7 ) ) * 2.2, jn = top * ss( .0016, .0, jy ) * step( .4, id );
    h = mix( .12 + .04 * g.x, .84 + .05 * g.x - .10 * ss( .006, .0, d ), top ) - .3 * jn; c = vec3( .90 + .05 * ( g.x - .5 ) ) * ( .965 + .05 * id ); c *= mix( mix( .42, .86, ss( .0, .022, sd ) ), 1., top ) * ( 1. - .35 * jn ); r = .72 + .08 * ( 1. - g.x );
  } else if ( uK == 20 ) { // horizontal cladding, 13.75 cm a board, each lower edge stands out over the board below
    float k = 16., y = u.y * k, id = h1( vec2( floor( y ), 5. ) ), f = fract( y ), gr = ss( .895, .945, f ); vec2 g = grain( vec2( f / k + id * 5., u.x ), id * 31. ); float jx = fract( u.x + id * 3.7 ), jn = ss( .0016, .0, min( jx, 1. - jx ) * 2.2 );
    h = mix( .92 - .34 * f - .22 * ss( .05, .0, f ), .06, gr ) + .03 * g.x - .25 * jn; c = vec3( .90 + .045 * ( g.x - .5 ) ) * ( .97 + .045 * id ); c *= mix( 1., .40, gr ) * mix( .9, 1., ss( .0, .05, f ) ) * ( 1. - .4 * jn ); r = .7 + .08 * ( 1. - g.x );
  } else if ( uK == 18 ) { // deck planks
    float k = 16., xx = u.x * k, id = h1( vec2( floor( xx ), 5. ) ), f = fract( xx ), e = min( f, 1. - f ) * 2.2 / k; vec2 g = grain( vec2( f / k + id * 5., u.y ), id * 31. ); float jy = fract( u.y + id * 1.7 ), jn = min( jy, 1. - jy ) * 2.2;
    float gap = ss( .0015, .006, min( e, jn ) ); h = gap * ( .55 + .3 * g.x + .12 * ( id - .5 ) ) + .1 * gap * ss( .0, .02, e ); c = mix( vec3( .27, .245, .215 ), vec3( .47, .44, .395 ), g.x ) * ( .75 + .35 * id ); c *= mix( .9, 1.08, g.y ); c *= mix( .12, 1., gap ); r = .74 + .14 * ( 1. - g.x );
    float nl = length( vec2( e - .03, jn - .035 ) ); c = mix( c, vec3( .10, .085, .08 ), ss( .007, .004, nl ) );
  } else if ( uK == 5 ) { // squared logs laid on each other, checked by a hundred winters
    float k = 8., y = u.y * k, id = h1( vec2( floor( y ), 11. ) ), f = fract( y ) - .5; float bend = gn( vec2( u.x * 3., id * 9. ), vec2( 3., 64. ) ) * .035; f += bend; float a = clamp( abs( f ) * 2., 0., 1. ), prof = sqrt( max( 0., 1. - pow( a, 4.5 ) ) ); vec2 g = grain( vec2( f / k * .9 + id * 3., u.x ), id * 17. );
    float ck = 1. - abs( gn( vec2( u.x * 2. + id * 5., f * 7. + gn( vec2( u.x * 14., id * 7. ), vec2( 14., 64. ) ) * .35 ), vec2( 2., 64. ) ) ), crack = ss( .93, .995, ck ) * ss( .9, .6, a ); h = prof * ( .72 + .16 * g.x ) - crack * .3; float moss = ss( .84, .97, a );
    c = mix( vec3( .55, .42, .33 ), vec3( 1., .88, .77 ), g.x ) * ( .74 + .36 * id ) * mix( .9, 1.1, g.y ); c = mix( c, vec3( .30, .27, .19 ), moss * .75 ); c *= mix( 1., .2, crack ); c *= .45 + .55 * prof; r = .8;
  } else if ( uK == 6 ) { // pantiles, 23 cm wide with 35 cm to be seen: a narrow roll and a wide trough, in straight rows from the eaves to the ridge
    float cols = 9., rows = 6., x = u.x * cols, y = u.y * rows, id = h1( vec2( mod( floor( x ), cols ), floor( y ) ) + 3.1 ), fx = fract( x ), fy = fract( y ); float roll = .5 + .5 * cos( clamp( ( fx - .18 ) / .24, -1., 1. ) * 3.14159 ), tr = sin( clamp( ( fx - .40 ) / .6, 0., 1. ) * 3.14159 ), prof = .32 + .55 * roll - .16 * tr, n = fb( u + id * .3, vec2( 30. ), 4 ), w = fb( u, vec2( 5. ), 4 );
    float nose = ss( .0, .045, fy ), under = ss( .90, .985, fy ); h = prof * .60 + .34 * ( 1. - fy ) * nose + .02 * n; c = vec3( .62 ) * ( .80 + .34 * id ) * ( .93 + .16 * n + .10 * w ); c *= mix( .60, 1.05, ss( .1, .75, prof ) ) * ( 1. - .62 * under ) * mix( .80, 1., nose ); c *= mix( .72, 1., ss( .0, .035, fx ) ); r = .68 + .12 * n;
  } else if ( uK == 7 ) { // flat concrete tiles, 30 by 35 cm, half a tile further in every row
    float cols = 7., rows = 6., y = u.y * rows, ry = floor( y ), x = u.x * cols + .5 * mod( ry, 2. ), id = h1( vec2( mod( floor( x ), cols ), ry ) + 5.1 ), fx = fract( x ), fy = fract( y ), ex = min( fx, 1. - fx ) * .30, n = fb( u + id * .3, vec2( 40. ), 4 ), gap = ss( .0012, .004, ex ), under = ss( .93, .99, fy );
    h = gap * ( .35 + .55 * ( 1. - fy ) ) + .05 * n; c = vec3( .6 ) * ( .86 + .22 * id ) * ( .94 + .14 * n ); c *= mix( .45, 1., gap ) * ( 1. - .6 * under ) * mix( .82, 1., ss( .0, .04, fy ) ); r = .8;
  } else if ( uK == 8 ) { // slate: overlapping rows
    float rows = 12., cols = 8.; float best = -1.; vec3 bc = vec3( 0. );
    for ( int j = 1; j >= 0; j -- ) { // row above first, the lower edge of a row lies on the next one
      float ry = floor( u.y * rows ) + float( j ), px = u.x * cols + .5 * mod( ry, 2. ), cx = floor( px ), id = h1( vec2( mod( cx, cols ), mod( ry, rows ) ) + 8.8 ), lo = ry - .16, y = u.y * rows; if ( y < lo ) continue; float ex = min( px - cx, cx + 1. - px ) / cols, ey = ( y - lo ) / rows, S = 2.4, e = min( ex, ey ) * S, ed = ss( .0, .008, e );
      float t = y - lo, hh = .92 - .42 * t + .1 * ( id - .5 ); if ( ex * S < .004 ) hh -= .3; if ( hh * ed + .1 > best ) { best = hh * ( .75 + .25 * ed ); float n = fb( u + id * .4, vec2( 20., 40. ), 4 ); best += .03 * n; bc = mix( vec3( .105, .112, .122 ), vec3( .19, .195, .205 ), id ) * ( .9 + .3 * n ) * mix( .4, 1., ed ); } }
    h = clamp( best, 0., 1. ); c = bc; r = .62;
  } else if ( uK == 9 || uK == 10 ) { // copper gone green, folded steel: standing seams upwards
    float k = 4., xx = u.x * k, id = h1( vec2( floor( xx ), 2. ) ), f = abs( fract( xx ) - .5 ) * 2.4 / k * 2.; float seam = ss( .585, .5975, f ); float yj = fract( u.y * 2. + id * .7 ), lap = ss( .012, .0, yj ); float pan = gn( vec2( xx * 1.7, u.y * 3. ), vec2( 256., 3. ) ), n = fb( u, vec2( 9., 5. ), 5 ), st = fb( u * vec2( 1., .12 ) + vec2( 0., .3 ), vec2( 60., 8. ), 3 );
    h = .2 + .07 * pan + .75 * seam + .06 * lap; if ( uK == 9 ) { c = mix( vec3( .165, .32, .265 ), vec3( .33, .50, .41 ), ss( -.5, .5, n + st * .7 ) ); c = mix( c, vec3( .175, .125, .085 ), ss( .22, .7, st - n * .5 ) * .7 ); c = mix( c, vec3( .42, .58, .49 ), seam * .35 ); r = .72; } else { c = vec3( .60 + .1 * n + .08 * st ); c *= 1. - .25 * lap; r = .46 + .12 * n; }
  } else if ( uK == 11 ) { // board-marked concrete
    float k = 20., y = u.y * k, id = h1( vec2( floor( y ), 7. ) ), e = min( fract( y ), 1. - fract( y ) ) * 3. / k; vec2 g = grain( vec2( fract( y ) / k + id * 2., u.x ), id * 9. ); float n = fb( u, vec2( 5. ), 5 ), pores = ss( .2, .05, vc( u, vec2( 83. ), 1. ).z ) * ss( .9, .99, vc( u, vec2( 83. ), 1. ).y ), st = fb( u * vec2( 1., .15 ), vec2( 34., 5. ), 4 );
    h = .5 + .16 * g.x + .16 * ( id - .5 ) - .2 * ss( .008, .0, e ) - .25 * pores; c = vec3( .445, .44, .428 ) * ( .94 + .14 * n + .05 * ( g.x - .5 ) + .05 * ( id - .5 ) ); c *= 1. - .16 * ss( .1, .7, st ) - .18 * pores - .08 * ss( .006, .0, e ); r = .87;
  } else if ( uK == 12 ) { // granite
    vec3 a = vc( u, vec2( 170. ), 1. ), b = vc( u + .3, vec2( 150. ), 1. ); float n = fb( u, vec2( 8. ), 4 ); c = mix( vec3( .52, .51, .495 ), vec3( .62, .61, .59 ), a.y ); c = mix( c, vec3( .30, .295, .29 ), step( .82, b.y ) * ss( .5, .25, b.z ) * .75 ); c *= .95 + .1 * n; h = .5 + .3 * n + .2 * a.y; r = .8;
  } else if ( uK == 13 ) { // brick, 23.8 by 6.3 cm with 12 mm joints. The height tells the shader what is brick and what is mortar
    float rows = 20., y = u.y * rows, ry = floor( y ), xx = u.x * 6. + .5 * mod( ry, 2. ), cx = floor( xx ); vec2 f = vec2( fract( xx ), fract( y ) ), d = min( f, 1. - f ) * vec2( 1.5 / 6., 1.5 / rows ); float id = h1( vec2( mod( cx, 6. ), ry ) + 1.9 ), id2 = fract( id * 9.3 ), n = fb( u + id, vec2( 24. ), 4 ), e = min( d.x, d.y ) + n * .0022, b = ss( .0042, .0075, e );
    c = vec3( .62 ) * ( .78 + .40 * id ) * ( .92 + .24 * n ) * mix( vec3( 1. ), vec3( .74, .72, .78 ), step( .86, id2 ) ) * mix( vec3( 1. ), vec3( 1.06, .97, .90 ), step( id2, .22 ) ); c = mix( vec3( .62, .60, .57 ) * ( .9 + .15 * n ), c, b ); h = .12 + b * ( .62 + .18 * n + .08 * ( id - .5 ) ); r = .9;
  } else if ( uK == 14 ) { // painted trapezoid sheet, a rib every 19 cm
    float f = abs( fract( u.x * 8. ) - .5 ) * 2., rib = ss( .34, .50, f ), small = ss( .06, .0, abs( f - .0 ) ) * .12; float n = fb( u, vec2( 6. ), 5 ), lap = ss( .004, .0, fract( u.y ) ); h = .08 + .8 * rib + small; c = vec3( .84 + .03 * n ) * mix( .90, 1., rib ) * ( 1. - .25 * lap ) * ( 1. - .28 * ss( .10, .0, abs( f - .40 ) ) * ( 1. - rib ) ); r = .46 + .08 * n;
  } else if ( uK == 15 ) { // canvas
    vec2 q = u * 96.; float a = sin( q.x * 6.28318 ), b = sin( q.y * 6.28318 ), k = step( .5, fract( ( floor( q.x ) + floor( q.y ) ) * .5 ) ); h = .5 + .25 * mix( a, b, k ); c = vec3( .9 + .06 * fb( u, vec2( 5. ), 4 ) + .06 * ( h - .5 ) ); r = .96;
  } else if ( uK == 16 ) { // painted or bare metal
    float n = fb( u, vec2( 5. ), 5 ), s = fb( u * vec2( .2, 1. ), vec2( 3., 160. ), 2 ); h = .5 + .2 * n; c = vec3( .86 + .05 * n + .05 * s ); r = .42 + .14 * n + .1 * s;
  } else if ( uK == 17 ) { // painted joinery
    vec2 g = grain( vec2( u.x * .8, u.y ), 3. ); float n = fb( u, vec2( 7. ), 5 ), ch = ss( .47, .56, fb( u + .7, vec2( 17., 9. ), 5 ) + .1 * g.x ); h = .6 + .2 * g.x - .4 * ch; c = vec3( .86 + .06 * n + .08 * ( g.x - .5 ) ); c = mix( c, vec3( .50, .42, .34 ), ch * .8 ); r = .55 + .3 * ch;
  } else if ( uK == 19 ) { // roofing felt in strips of one metre, coated with stone chips
    float y = u.y * 4., id = h1( vec2( floor( y ), 3. ) ), f = fract( y ), n = fb( u, vec2( 5. ), 5 ), g = fb( u, vec2( 220. ), 2 ), jx = fract( u.x + id * 2.3 ), lap = min( f, 1. - f ), l = ss( .010, .003, lap ), jl = ss( .0025, .0008, min( jx, 1. - jx ) ); float pd = ss( .1, .5, fb( u + .4, vec2( 3. ), 4 ) );
    h = .5 + .12 * g + .25 * ss( .06, .0, f ) - .2 * l; c = vec3( .5 ) * ( .92 + .10 * id ) * ( .96 + .16 * n + .10 * g ); c *= 1. - .30 * l - .26 * jl; c = mix( c, vec3( .60, .59, .56 ), pd * .28 ); r = .9;
  } else if ( uK == 21 ) { // turf on a roof in July: grass, dry straw, moss and a few flowers
    vec2 w = u + vec2( fb( u, vec2( 9. ), 3 ), fb( u + .3, vec2( 9. ), 3 ) ) * .03; float a = fb( w, vec2( 60., 26. ), 4 ), b = fb( w + .4, vec2( 150., 50. ), 3 ), n = fb( u, vec2( 6. ), 4 ), t = .5 + .4 * a + .25 * b; h = t; c = mix( vec3( .05, .075, .022 ), vec3( .19, .235, .075 ), clamp( t + .25 * n, 0., 1. ) ); c = mix( c, vec3( .36, .31, .15 ), ss( .05, .45, n + .5 * b ) * .55 );
    vec3 v = vc( u, vec2( 26. ), 1. ); c = mix( c, mix( vec3( .85, .82, .74 ), vec3( .80, .64, .12 ), step( .5, fract( v.y * 7. ) ) ), ss( .12, .05, v.z ) * step( .86, v.y ) ); r = 1.;
  } else if ( uK == 22 ) { // one piece of old timber: grain, a few knots and drying cracks
    vec2 g = grain( vec2( u.x * .62, u.y ), 7. ); float ck = 1. - abs( gn( vec2( u.x * 19. + gn( u * vec2( 2., 3. ), vec2( 2., 3. ) ) * .3, u.y ), vec2( 19., 1. ) ) ), crack = ss( .985, .999, ck ) * ss( .0, .35, fb( u + .3, vec2( 6., 2. ), 2 ) ); vec3 a = vc( u, vec2( 2., 3. ), .9 ); float kn = ss( .07, .03, a.z ) * step( .5, a.y );
    h = .55 + .32 * ( g.x - .5 ) - .35 * crack - .12 * kn; c = mix( vec3( .58, .47, .38 ), vec3( 1., .90, .80 ), g.x ) * mix( .86, 1.1, g.y ); c *= 1. - .75 * crack; c = mix( c, c * vec3( .45, .35, .28 ), kn ); r = .8;
  }
  gl_FragColor = vec4( max( c, 0. ), h ); oB = vec4( r, x, 0., 1. );
}`;

const RESOLVE_A = /* glsl */`varying vec2 vUv; uniform sampler2D tC; void main() { vec4 a = textureLod( tC, vUv, 0. ); gl_FragColor = vec4( sqrt( clamp( a.rgb, 0., 1. ) ), clamp( a.a, 0., 1. ) ); }`;
const RESOLVE_B = /* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tR; uniform vec2 uH;
float H( vec2 o ) { return textureLod( tC, vUv + o, 0. ).a; }
void main() { float e = 1. / ${SIZE}.; vec2 g = vec2( H( vec2( e, 0. ) ) - H( vec2( -e, 0. ) ), H( vec2( 0., e ) ) - H( vec2( 0., -e ) ) ) * uH.x / ( 2. * e * uH.y ); float l = length( g ); g *= min( 1., 1.6 / max( l, 1e-4 ) );
  float h = H( vec2( 0. ) ), o = 0.; for ( int i = 0; i < 24; i ++ ) { float r = sqrt( ( float( i ) + .5 ) / 24. ) * 11. * e, a = float( i ) * 2.39996; o += max( 0., H( vec2( cos( a ), sin( a ) ) * r ) - h ); } o = clamp( 1. - o / 24. * 2.6 * smoothstep( .0, .012, uH.x ), .25, 1. );
  vec3 n = normalize( vec3( - g, 1. ) ); gl_FragColor = vec4( n.xy * .5 + .5, textureLod( tR, vUv, 0. ).r, o ); }`;

const pass = (fragmentShader, uniforms, glsl3) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { SL_NO_ATMOS: 1 }, ...(glsl3 || {}) });

/** Paints all layers. Returns { a, b }: two texture arrays with mipmaps. */
export function bakeSurfaces(renderer) {
  const old = renderer.getRenderTarget(), arr = () => { const rt = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, N, { depthBuffer: false }), t = rt.texture; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return rt; };
  const raw = new THREE.WebGLRenderTarget(RAW, RAW, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false }), A = arr(), B = arr();
  for (const t of raw.textures) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const p = pass(PAINT, { uK: { value: 0 } }), ra = pass(RESOLVE_A, { tC: { value: raw.textures[0] } }), rb = pass(RESOLVE_B, { tC: { value: raw.textures[0] }, tR: { value: raw.textures[1] }, uH: { value: new THREE.Vector2() } });
  for (let k = 0; k < N; k++) { p.uniforms.uK.value = k; fsPass(renderer, p, raw); rb.uniforms.uH.value.set(AMP[k], TSIZE[k]); for (const [rt, m] of [[A, ra], [B, rb]]) { rt.texture.mipmapsAutoUpdate = k === N - 1; fsPass(renderer, m, rt, k); } }
  renderer.setRenderTarget(old); raw.dispose(); p.dispose(); ra.dispose(); rb.dispose(); return { a: A.texture, b: B.texture };
}
