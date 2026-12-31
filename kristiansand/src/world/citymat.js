// Look of the houses: walls, roofs, windows, doors and gates from one material. Meshes come from shell.js.
// A house that is open for visitors is taken out of the tile mesh by its number (HIDE) while inside.js shows the full version.
//
// What the numbers of a vertex mean (filled by Shell in shell.js):
//   aT  skin or style, kind (SK), extra, extra    aX  width and height in 5 cm, seed, storey    aK  colour, and a fourth byte: 255 = plain, else see below
//   wall    aX = plinth height, storey height, seed, height of the first floor line. aT.z = distance of the panel joints in 5 cm, aT.w = FACE style, aK.a = plinth: kind + brightness * 4
//   window  aT.x = PANE style, aT.w = room kind + frame colour * 4, aK.a = casing in cm + depth of the reveal in 2 cm * 16, colour = the wall around it (with aK.a = 255: colour = frame)
//   door    aT.x = DOOR style, colour = the door, the rest as for windows
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';
import { POLY } from '../render/look.js';
import { limitShadow } from '../render/shadows.js';
import { bakeSurfaces, TX, TSIZE } from './walltex.js';
import { FRAMES } from './plan.js';

/** Layer of the wall texture per skin of plan.js (WALL 0..9 and 16.., ROOF 10..15). */
const SKIN = [TX.LAP, TX.BATTEN, TX.BRICK, TX.BETON, TX.LIME, TX.TIN, TX.RUBBLE, TX.PAINT, TX.LOG, TX.PAINT, TX.PAN, TX.FLATTILE, TX.FELT, TX.SEAM, TX.SLATE, TX.SOD, TX.ASHLAR, TX.DECK, TX.ROUGH, TX.COPPER, TX.WOOD, TX.PAINT, TX.PAINT, TX.PAINT];
export const HU = { tBA: { value: null }, tBN: { value: null }, uHide: { value: Array.from({ length: 16 }, () => new THREE.Vector2(-1, -1)) }, uHideN: { value: 0 }, uLit: { value: 0.55 } };
const HIDE = /* glsl */`{ float pk = floor( ( modelMatrix[3].x + 8193. ) / 2048. ) + 8. * floor( ( modelMatrix[3].z + 8193. ) / 2048. ); for ( int i = 0; i < 16; i ++ ) { if ( i >= uHideN ) break; if ( uHide[i].x == pk && abs( uHide[i].y - aB ) < .5 ) transformed = vec3( 0., -1e5, 0. ); } }`;
const lin = (h) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return `vec3( ${f(h >> 16 & 255).toFixed(4)}, ${f(h >> 8 & 255).toFixed(4)}, ${f(h & 255).toFixed(4)} )`; };
const PARS = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tBA; uniform sampler2DArray tBN; uniform float uLit; flat varying vec4 vT; flat varying vec4 vX; varying vec4 vCo; varying vec2 vU; varying vec3 vWN;
vec3 hN = vec3( 0., 1., 0. ); float hR = .85, hM = 0., hSun = 1.; vec3 hE = vec3( 0. );
const int LAY[24] = int[24]( ${SKIN.join(', ')} ); const float SC[24] = float[24]( ${SKIN.map((s) => (1 / TSIZE[s]).toFixed(4)).join(', ')} );
const vec3 FR[16] = vec3[16]( ${FRAMES.map(lin).join(', ')} );
vec3 lin( vec3 c ) { return c * c * ( c * .305 + .682 ) + c * .0125; }
float H1( float a, float b ) { return slHash( vec2( a * 1.37 + .5, b * 3.1 ) ); }
/** Cover of a line of half width w at distance d, px = half a pixel in metres. Thin lines fade instead of flickering. */
float ln( float d, float w, float px ) { return ( 1. - smoothstep( w - px, w + px, abs( d ) ) ) * min( 1., w / px * .7 + .15 ); }
float box( vec2 p, vec2 c, vec2 h ) { vec2 d = abs( p - c ) - h; return max( d.x, d.y ); }
float cov( float d, float px ) { return 1. - smoothstep( - px, px, d ); }
/** Distance to the edge of an opening, positive inside. a: 0 straight, 1 round arch, 2 pointed arch, 3 flat arch */
float open( vec2 p, vec2 wh, int a ) {
  float e = min( min( p.x, wh.x - p.x ), min( p.y, wh.y - p.y ) ); if ( a == 0 ) return e; float r = wh.x * .5; vec2 q = vec2( abs( p.x - r ), p.y );
  if ( a == 1 ) { float y0 = wh.y - r; return q.y > y0 ? min( e, r - length( vec2( q.x, q.y - y0 ) ) ) : e; }
  if ( a == 2 ) { float y0 = wh.y - wh.x * .866; return q.y > y0 ? min( e, wh.x - length( vec2( q.x + r, q.y - y0 ) ) ) : e; }
  float s = wh.x * .13, R = ( r * r + s * s ) / ( 2. * s ); return min( e, R - length( vec2( q.x, q.y - ( wh.y - R ) ) ) ); }
/** The room behind a pane: a box w by h with a back wall, seen along v. */
vec3 room( vec2 p, vec2 wh, vec3 v, float seed, int rt ) {
  float d = rt == 0 ? 5.2 : 3.6, sl = rt == 0 ? 3. : .8; vec3 o = vec3( p, 0. ), bmin = vec3( - sl, -.9, - d ), bmax = vec3( wh.x + sl, wh.y + .4, 0. ), iv = 1. / v; vec3 t = max( ( bmin - o ) * iv, ( bmax - o ) * iv ); float tt = min( t.x, min( t.y, t.z ) ); vec3 h = o + v * tt; float s1 = H1( seed, 3. ), s2 = H1( seed, 7. );
  vec3 wall = rt == 0 ? vec3( .62, .62, .60 ) : mix( mix( vec3( .60, .57, .51 ), vec3( .36, .42, .45 ), step( .7, s1 ) ), vec3( .40, .47, .40 ), step( .88, s1 ) ), c = wall;
  if ( tt == t.y ) { if ( v.y < 0. ) c = rt == 0 ? vec3( .26, .27, .29 ) : mix( vec3( .36, .22, .12 ), vec3( .46, .40, .33 ), s2 ); else { c = vec3( .78 ); if ( rt == 0 ) c += 1.6 * step( abs( fract( h.x / 1.8 ) - .5 ), .07 ) * step( .5, fract( h.z / 2.4 ) ); } }
  else if ( tt == t.z ) { vec2 q = h.xy; if ( rt == 0 ) { c = mix( c, vec3( .20, .14, .09 ), step( abs( fract( q.x / 3.2 + s1 ) - .5 ), .13 ) * step( q.y, 1.1 ) ); } else { if ( q.x > wh.x * .1 && q.x < wh.x * .75 && q.y > .15 && q.y < .75 && s2 > .4 ) c = mix( vec3( .32, .14, .09 ), vec3( .12, .22, .32 ), s1 ); if ( abs( q.x - wh.x * ( .3 + .5 * s1 ) ) < .9 && q.y < -.12 ) c = mix( vec3( .22, .25, .28 ), vec3( .34, .24, .16 ), s2 ); } }
  return c * ( .45 + .55 * exp( h.z * .35 ) ); }
/** Things in the window itself: curtains, blinds, a plant, a lamp. rgb and cover. g: light they give off after dark. */
vec4 dress( vec2 q, vec2 wh, float seed, int rt, float px, out float g ) {
  float a = H1( seed, 5. ), b = H1( seed, 9. ), d = H1( seed, 13. ); vec4 o = vec4( 0. ); g = 0.;
  if ( rt == 0 ) { float drop = a < .45 ? 0. : wh.y * ( .15 + .8 * b * b ), s = fract( q.y / .05 ); if ( q.y > wh.y - drop ) o = vec4( vec3( .66, .66, .63 ) * ( .72 + .28 * smoothstep( .0, .8, s ) ), .93 ); return o; }
  if ( a < .58 ) { float w = wh.x * ( .10 + .12 * b ) + .03 * sin( q.y * 2.6 + seed ), e = min( q.x, wh.x - q.x ); vec3 k = d < .55 ? vec3( .74, .73, .69 ) : d < .72 ? vec3( .50, .53, .50 ) : d < .86 ? vec3( .30, .36, .42 ) : vec3( .55, .36, .22 ); o = vec4( k * ( .74 + .26 * sin( q.x * 62. + sin( q.y * 2. ) ) ), .95 * cov( e - w, px + .004 ) ); }
  else if ( a < .72 ) { float y = wh.y * .52; o = vec4( vec3( .78 ) * ( .85 + .15 * sin( q.x * 70. ) ), .72 * cov( q.y - y, px + .01 ) ); }
  else if ( a < .84 ) o = vec4( mix( vec3( .72, .70, .64 ), vec3( .35, .37, .38 ), step( .6, d ) ), .96 * step( wh.y * ( .25 + .55 * b ), q.y ) );
  if ( b > .42 && wh.x > .75 ) { vec2 c = vec2( wh.x * ( .24 + .5 * d ), 0. ), r = q - c; float pot = box( r, vec2( 0., .06 ), vec2( .065 + .12 * r.y, .07 ) ); float n = slNoise( r * 34. + seed ), lf = length( ( r - vec2( 0., .25 ) ) * vec2( 1., .85 ) ) - .06 - .13 * n; vec3 gr = mix( vec3( .06, .13, .04 ), vec3( .16, .27, .08 ), n ); if ( fract( d * 7. ) > .6 && slNoise( r * 62. + seed ) > .70 ) gr = d > .5 ? vec3( .50, .10, .12 ) : vec3( .60, .54, .50 ); o = mix( o, vec4( gr, 1. ), cov( lf, px + .006 ) ); o = mix( o, vec4( d > .5 ? vec3( .42, .19, .11 ) : vec3( .66 ), 1. ), cov( pot, px ) ); }
  else if ( b < .2 && wh.x > .75 ) { vec2 r = q - vec2( wh.x * .5, 0. ); float st = box( r, vec2( 0., .12 ), vec2( .012, .12 ) ), sh = box( r, vec2( 0., .31 ), vec2( .13 - .16 * ( r.y - .24 ), .08 ) ); o = mix( o, vec4( .15, .12, .08, 1. ), cov( st, px ) ); float k = cov( sh, px ); o = mix( o, vec4( .75, .68, .55, 1. ), k ); g = k * 2.2; }
  return o; }
/** A shop behind its window, g = kind of goods. q: metres from the lower left corner of the pane, the floor is 35 cm below. */
vec3 ware( float r, float seed ) { float a = H1( r, 1. ), b = H1( r, 2. ); vec3 h = b < .33 ? mix( vec3( .46, .12, .08 ), vec3( .10, .18, .32 ), H1( seed, 31. ) ) : b < .55 ? mix( vec3( .10, .24, .14 ), vec3( .58, .40, .12 ), H1( seed, 33. ) ) : mix( vec3( .50, .47, .41 ), vec3( .15, .15, .16 ), H1( r, 6. ) ); return h * ( .55 + .75 * a ); }
/** Goods on shelves: runs of the same thing, w wide, a board every hh metres. */
vec3 shelf( vec2 q, float w, float hh, float seed, float P ) { vec2 k = floor( q / vec2( w, hh ) ), f = fract( q / vec2( w, hh ) ); float r = H1( k.x + seed * 7., k.y ), r2 = H1( floor( ( k.x + 2. * k.y ) / 4. ) + seed, k.y + 3. ), top = .42 + .36 * r2 + .08 * r; vec3 it = ware( r2, seed ) * ( .8 + .35 * r ) * ( .7 + .4 * f.y ), c = vec3( .07 ); c = mix( c, it, step( f.y, top ) * step( .07, f.x ) * step( .12, r ) ); c = mix( c, vec3( .40, .37, .33 ), step( f.y, .07 ) ); return mix( c, vec3( .19, .165, .14 ), smoothstep( .16, .5, P / w ) * .8 ); }
vec3 goods( vec2 p, vec2 wh, vec3 v, float seed, int g, float px, out vec3 glow ) {
  float D = 6.5, s1 = H1( seed, 3. ), s2 = H1( seed, 7. ), P = px + .004; vec3 iv = 1. / v; float ty = v.y < 0. ? ( -.35 - p.y ) * iv.y : ( wh.y + .5 - p.y ) * iv.y, tz = - D * iv.z, tt = min( ty, tz ); vec3 h = vec3( p, 0. ) + v * tt, c; glow = vec3( 0. ); bool goodsHere = g != 2 && g != 6;
  if ( ty < tz ) { if ( v.y < 0. ) c = mix( vec3( .36, .345, .32 ), vec3( .32, .21, .125 ), step( .5, s1 ) ); else { c = vec3( .42 ); float l = step( abs( fract( h.x / 1.9 ) - .5 ), .05 ) * step( abs( fract( h.z / 1.7 ) - .5 ), .33 ); glow = vec3( 2., 1.85, 1.55 ) * l; } }
  else { vec2 q = h.xy + vec2( 40., .35 ); c = mix( vec3( .50, .48, .44 ), vec3( .24, .25, .26 ), step( .6, s2 ) ); if ( goodsHere && q.y < 2.05 ) c = shelf( q, .17, .41, seed, P ); }
  c *= .30 + .70 * exp( h.z * .30 );
  // half way in: racks and low shelves with walks between them
  if ( goodsHere ) { float t1 = - 2.6 * iv.z; if ( t1 < tt ) { vec2 q = p + v.xy * t1 + vec2( 40., .35 ); float W = 3.4, k = floor( q.x / W ), x = q.x - ( k + .5 ) * W, r = H1( k, seed + 4. );
    if ( g == 1 ) { float y0 = .42 + .25 * H1( floor( q.x / .075 ), seed ), m = max( abs( x ) - 1.1, max( y0 - q.y, q.y - 1.34 ) ); vec3 cl = ware( H1( floor( q.x / .30 ), seed + k ), seed ) * ( .55 + .5 * abs( fract( q.x / .075 ) - .5 ) * 2. ) * .8; c = mix( c, cl, cov( m, P ) ); c = mix( c, vec3( .20 ), max( ln( q.y - 1.36, .014, P ) * step( abs( x ), 1.16 ), ln( abs( x ) - 1.14, .013, P ) * step( q.y, 1.37 ) ) ); }
    else if ( r > .22 && abs( x ) < 1.2 && q.y < 1.42 ) { c = shelf( q, .125, .335, seed + 5. + k, P ) * .85; } } }
  float t2 = ( g == 2 ? .9 : .5 ) * - iv.z; vec2 q = p + v.xy * t2;
  if ( g == 1 ) { float w = 1.02, k = floor( q.x / w ), r = H1( seed, k ), r2 = H1( r, 4. ); vec2 z = vec2( q.x - ( k + .5 ) * w - .12 * ( r - .5 ), q.y ); if ( r > .30 ) { vec3 top = ware( r2, seed ), low = mix( vec3( .06, .07, .10 ), vec3( .40, .36, .29 ), H1( r, 8. ) ); vec2 az = vec2( abs( z.x ), z.y ); float legs = box( az, vec2( .075, .30 ), vec2( .050, .45 ) ), hip = r2 > .5 ? box( z, vec2( 0., .62 ), vec2( .17 - .12 * ( z.y - .4 ), .24 ) ) : 1.; float tor = max( length( ( z - vec2( 0., 1.0 ) ) * vec2( 1.9, 1. ) ) - .35, z.y - 1.30 ), arm = box( az, vec2( .20 + .05 * ( 1.25 - z.y ), .97 ), vec2( .036, .29 ) ), hd = length( ( z - vec2( 0., 1.47 ) ) * vec2( 1.25, 1. ) ) - .10, nk = box( z, vec2( 0., 1.34 ), vec2( .035, .06 ) ); vec3 sk = vec3( .46, .43, .39 ); float sh = .72 + .28 * smoothstep( .16, -.10, z.x ); c = mix( c, sk * sh, cov( legs, P ) ); c = mix( c, low * sh, cov( min( hip, legs - .012 ), P ) ); c = mix( c, top * sh * .9, cov( min( tor, arm ), P ) ); c = mix( c, sk * sh, cov( min( hd, nk ), P ) ); } }
  else if ( g == 2 ) { float w = 1.7, k = floor( q.x / w ), r = H1( seed, k ); vec2 z = vec2( q.x - ( k + .5 ) * w, q.y + .35 ); float tb = min( box( z, vec2( 0., .74 ), vec2( .36, .018 ) ), min( box( z, vec2( 0., .37 ), vec2( .02, .37 ) ), box( z, vec2( 0., .01 ), vec2( .2, .012 ) ) ) ); vec2 a = vec2( abs( z.x ), z.y ); float ch = min( box( a, vec2( .56, .45 ), vec2( .19, .016 ) ), min( box( a, vec2( .74, .66 ), vec2( .014, .22 ) ), min( box( a, vec2( .40, .22 ), vec2( .012, .23 ) ), box( a, vec2( .73, .22 ), vec2( .012, .23 ) ) ) ) ); c = mix( c, r > .5 ? vec3( .22, .13, .07 ) : vec3( .06 ), cov( ch, P ) ); c = mix( c, vec3( .32, .20, .11 ), cov( tb, P ) ); float lb = length( z - vec2( 0., 1.95 ) ) - .085; c = mix( c, vec3( .06 ), cov( box( z, vec2( 0., 2.6 ), vec2( .005, .55 ) ), P ) ); glow += vec3( 2.4, 1.5, .7 ) * cov( lb, P ); }
  else if ( g == 3 || g == 0 ) { // a low step in the window with a few things on it
    float w = .58, k = floor( q.x / w ), r = H1( seed, k ), r2 = H1( r, 5. ); vec2 z = vec2( q.x - ( k + .5 ) * w - .10 * ( r2 - .5 ), q.y - .10 ); vec3 co = ware( r2, seed + k ); float sh = .72 + .28 * smoothstep( .1, -.1, z.x );
    if ( r < .24 ) { float bo = min( length( ( z - vec2( 0., .15 ) ) * vec2( 1.25, 1. ) ) - .14, box( z, vec2( 0., .30 ), vec2( .032, .10 ) ) ); c = mix( c, co * sh, cov( bo, P ) ); }
    else if ( r < .46 ) { c = mix( c, co * sh, cov( box( z, vec2( 0., .11 ), vec2( .17, .11 ) ), P ) ); c = mix( c, ware( H1( r2, 3. ), seed ) * sh, cov( box( z, vec2( .03, .30 ), vec2( .11, .08 ) ), P ) ); }
    else if ( r < .80 ) { float n = g == 3 ? 3. : 1.; vec2 y = vec2( abs( fract( ( z.x + .24 ) / .16 ) - .5 ) * .16, z.y ); if ( n < 2. ) y = vec2( abs( z.x ), z.y ); vec2 hs = n < 2. ? vec2( .17, .24 ) : vec2( .062, .10 ); float d = max( box( y, vec2( 0., hs.y + .02 ), hs ), abs( z.x ) - .24 ); vec3 pc = ware( H1( floor( ( z.x + .24 ) / .16 ) + r, 2. ), seed ); c = mix( c, mix( vec3( .60, .57, .51 ), pc, cov( box( y, vec2( 0., hs.y + .05 ), hs * .72 ), P ) ), cov( d, P ) ); }
    c = mix( c, mix( vec3( .46, .44, .40 ), vec3( .22, .14, .085 ), step( .5, s2 ) ) * ( q.y > .085 ? 1. : .6 ), cov( q.y - .10, P ) ); }
  else if ( g == 4 ) { float w = 1.25, k = floor( q.x / w ), r = H1( seed, k + 2. ); vec2 z = vec2( q.x - ( k + .5 ) * w, q.y ); float po = box( z, vec2( 0., wh.y * .5 ), vec2( .36, min( .52, wh.y * .32 ) ) ); if ( r > .5 ) { vec3 bg = r > .86 ? vec3( .42, .09, .07 ) : r > .7 ? vec3( .52, .40, .09 ) : vec3( .55, .54, .51 ); vec2 y = z - vec2( 0., wh.y * .5 ); bg = mix( bg, vec3( .10, .20, .09 ), cov( length( y * vec2( 1., 1.2 ) - vec2( 0., .08 ) ) - .20, P ) * step( .35, fract( r * 9. ) ) ); bg = mix( bg, vec3( .66 ), cov( box( y, vec2( 0., -.34 ), vec2( .26, .06 ) ), P ) ); c = mix( c, bg, cov( po, P ) ); } }
  else if ( g == 5 ) { float w = .46, k = floor( q.x / w ), r = H1( seed, k ); vec2 z = vec2( q.x - ( k + .5 ) * w, q.y - .25 * floor( r * 3. ) ); float n = slNoise( z * 30. + k * 3. ), fz = slNoise( z * 55. + k * 9. ), lf = length( z - vec2( 0., .30 ) ) - .12 - .12 * n; vec3 fl = r > .66 ? vec3( .55, .12, .17 ) : r > .33 ? vec3( .66, .62, .54 ) : vec3( .62, .40, .07 ); c = mix( c, fz > .64 ? fl : mix( vec3( .035, .08, .02 ), vec3( .12, .22, .06 ), n ), cov( lf, P ) ); c = mix( c, vec3( .30, .27, .24 ), cov( box( z, vec2( 0., .02 ), vec2( .11, .15 ) ), P ) ); }
  else { float y = p.y; float fz = cov( abs( y - wh.y * .42 ) - .36, px ); c = mix( c, vec3( .60, .63, .63 ), fz * .72 ); }
  return c; }
/** Colour and relief of walls and roofs. */
vec2 skin( int k, int sk, vec2 uv, vec3 T, float dist, float seed, float px, inout vec3 c ) {
  int fs = k == 0 ? int( vT.w + .5 ) : 0; float pl = k == 0 ? vX.x / 20. : 0., sh = max( vX.y / 20., 2. ), y1 = vX.w / 20.; bool low = k == 0 && uv.y < pl;
  if ( low ) { int a = int( vCo.a * 255. + .5 ); float br = float( a >> 2 ) / 63.; if ( a == 255 ) br = .55; c = vec3( br * br ) * vec3( 1., .985, .95 ); int t = a == 255 ? 0 : a & 3; sk = t == 1 ? 16 : t == 2 ? 6 : t == 3 ? 2 : 18; fs = 0; if ( t == 3 ) c = vec3( .30, .13, .08 ); }
  vec2 q = uv; if ( sk == 13 || sk == 19 ) q = q; q *= SC[sk]; if ( k == 1 && sk != 12 && sk != 15 ) q += vec2( floor( seed * .37 ) / 9., 0. ); else if ( sk > 1 ) q += fract( seed * vec2( .137, .731 ) );
  float L = float( LAY[sk] ); vec4 a = texture( tBA, vec3( q, L ) ), b = texture( tBN, vec3( q, L ) ); vec3 al = a.rgb * a.rgb, W = vec3( .3, .6, .1 ), m = textureLod( tBA, vec3( q, L ), 9. ).rgb; m *= m; float l = dot( al, W ), md = max( dot( m, W ), .02 ), rel = clamp( l / md, .2, 1.6 );
  vec2 nt = b.xy * 2. - 1.; hR = clamp( b.z, .35, .95 ); float ao = mix( .55, 1., b.w );
  if ( sk == 2 ) { vec3 br = c * al / md; c = mix( vec3( .40, .375, .34 ) * ( .85 + .3 * l ), br, smoothstep( .22, .42, a.a ) ); }
  else if ( sk == 15 ) c = al; else if ( sk == 6 ) c *= mix( vec3( rel ), al / md, .7 ); else if ( sk == 17 || sk == 20 ) c *= al / md;
  else { float dark = 1. - smoothstep( .03, .3, dot( c, W ) ); c *= mix( 1., rel, sk < 2 ? .95 + .5 * dark : sk == 7 || sk == 9 ? .25 : .95 ); }
  c *= ao; if ( sk == 5 || sk == 13 ) hM = .15; if ( sk == 5 ) hR = max( hR, .45 );
  float n1 = slNoise( vSLWorld.xz * .55 + vSLWorld.y * .4 ), n2 = slNoise( vec2( dot( vSLWorld, T ) * 2.3, vSLWorld.y * .35 ) ), dirt = n1 * .5 + n2 * .5;
  if ( k == 1 ) { c *= .86 + .24 * dirt; if ( sk != 15 ) { float ms = smoothstep( .60, .9, dirt + .18 * slNoise( vSLWorld.xz * 7. ) ); c = mix( c, vec3( .085, .095, .05 ), ms * ( sk == 12 ? .22 : .32 ) ); } }
  else { c *= .94 + .10 * dirt; float hi = dot( c, W ); c *= mix( 1., .84, smoothstep( .35, .8, hi ) ); }
  if ( k == 0 && ! low ) {
    float up = uv.y - pl; c *= mix( vec3( .84, .85, .80 ), vec3( 1. ), smoothstep( .0, .7, up + .25 * n2 ) ); float P = max( px, .002 );
    if ( fs == 1 ) { if ( uv.y < y1 - .12 ) { float g = mod( up, .40 ) - .02, e = ln( g, .016, P ); c *= 1. - .45 * e; nt.y += ( smoothstep( -.03, 0., g ) - smoothstep( 0., .03, g ) ) * step( abs( g ), .03 ) * -.6 * step( dist, 60. ); } else { float m = mod( uv.y - y1 + .12, sh ); float bd = step( m, .24 ); c *= 1. + .10 * bd; c *= 1. - .30 * ln( m - sh + .02, .025, P ); } }
    else if ( fs == 2 || fs == 4 ) { float hh = fs == 4 ? sh * .5 : sh, ww = max( vT.z / 20., .6 ) * ( fs == 4 ? .5 : 1. ); vec2 g = vec2( uv.x, uv.y - y1 ), i = floor( g / vec2( ww, hh ) ), f = g - ( i + .5 ) * vec2( ww, hh ); float e = max( ln( abs( f.x ) - ww * .5, .008, P ), ln( abs( f.y ) - hh * .5, .009, P ) ); c *= ( 1. + ( fs == 4 ? .12 : .07 ) * ( H1( i.x + seed, i.y ) - .5 ) ) * ( 1. - .62 * e ); }
    else if ( fs == 3 ) { float m = mod( uv.y - y1 + .10, sh ); if ( uv.y > y1 - .4 && m < .20 ) { c = vec3( .60, .57, .50 ) * ( .9 + .15 * dirt ); nt *= .2; } }
    else if ( fs == 5 ) { float s = fract( uv.x / .075 ), e = smoothstep( .70, .76, s ) - smoothstep( .96, 1., s ), w = min( 1., .02 / px ); c *= mix( .80, 1. - .78 * e, w ); nt.x += ( smoothstep( .66, .74, s ) - smoothstep( .0, .08, s ) * step( s, .5 ) ) * .4 * w; c *= .88 + .24 * H1( floor( uv.x / .075 ), seed ); }
    else if ( fs == 6 ) { vec2 g = vec2( fract( uv.x / .15 ), fract( uv.y / .15 ) ) - .5; float e = max( ln( abs( g.x ) * .15 - .075, .003, P ), ln( abs( g.y ) * .15 - .075, .003, P ) ); c *= 1. - .35 * e; hR = .25; }
  }
  return nt * min( 1., .035 / px ); }
/** Windows, shop fronts and glass doors. */
void pane( int k, vec2 p, vec3 T, vec3 B, vec3 N, float dist, float seed, float px, inout vec3 c, inout vec2 nt ) {
  int ac = int( vCo.a * 255. + .5 ), st = int( vT.x + .5 ), tw = int( vT.w + .5 ), rt = k == 6 ? 2 : tw & 3; bool nw = ac != 255; vec3 wall = c, fc = c * .85; vec2 wh = vX.xy / 20.; float cw = 0., rec = 0.; if ( nw ) { cw = float( ac & 15 ) * .01; rec = float( ac >> 4 ) * .02; fc = FR[ tw >> 2 & 15 ]; }
  int ar = k == 6 ? 0 : st == 8 ? 3 : st == 12 ? 2 : st == 5 ? 1 : 0; float sd = open( p, wh, ar ); if ( sd < 0. ) discard;
  if ( sd < cw ) { // the casing boards: flat, with a soft edge outside and a shadow line at the sash
    c = fc * ( .95 + .05 * slNoise( p * vec2( 40., 40. ) ) ); hR = .5; vec2 m = p - wh * .5; vec2 ed = abs( m ) - wh * .5 + cw; bool side = ed.x > ed.y; float w = smoothstep( cw - .012, cw, sd ); c *= 1. - .35 * w; float o = 1. - smoothstep( .0, .012, sd ); nt = ( side ? vec2( sign( m.x ), 0. ) : vec2( 0., sign( m.y ) ) ) * ( o - w ) * .55; c *= 1. - .3 * ln( abs( ed.x - ed.y ), .0015, px ) * step( 0., ed.y ) * step( 0., ed.x ); return; }
  p -= cw; wh -= 2. * cw; vec3 V = normalize( vSLWorld - cameraPosition ), v = vec3( dot( V, T ), dot( V, B ), min( dot( V, N ), -.05 ) ); vec2 q = p + v.xy * ( rec / - v.z ); sd = open( q, wh, ar );
  if ( rec > 0. ) { // light from the sun on the glass, cut off by the wall
    vec3 s = vec3( dot( uSunDir, T ), dot( uSunDir, B ), dot( uSunDir, N ) ); if ( sd < 0. ) { // the reveal itself
      vec2 o = q; bool bot = o.y < 0. && ( o.x > 0. && o.x < wh.x || ( - o.y ) / max( - v.y, 1e-4 ) > ( o.x < 0. ? - o.x : o.x - wh.x ) / max( abs( v.x ), 1e-4 ) ); vec3 n3 = bot ? vec3( 0., 1., 0. ) : o.x < 0. ? vec3( 1., 0., 0. ) : o.x > wh.x ? vec3( -1., 0., 0. ) : vec3( 0., -1., 0. ); c = bot ? fc * .8 : wall * .82; hR = .8; nt = n3.xy * 6.; hSun = bot ? step( 0., open( p + v.xy * .3 * rec / - v.z + s.xy / max( s.z, .05 ) * rec * .4, wh + .001, 0 ) ) : step( 0., dot( s, n3 ) ); return; }
    hSun = s.z > 0. ? smoothstep( - .01, .02, open( q + s.xy / max( s.z, .03 ) * rec, wh, ar ) ) : 1.; }
  // sashes and bars
  vec2 n = vec2( 1. ); float mw = .042, uw = .0, fr = nw ? .052 : .06, tr = 0., bars = 0.; float X = q.x, Y = q.y; vec2 cell = vec2( 0. );
  if ( k == 6 ) { fr = .045; n.x = max( 1., floor( wh.x / 1.9 + .5 ) ); mw = .028; }
  else if ( st == 0 || st == 1 ) { n.x = max( 1., floor( wh.x / 1.7 + .45 ) ); mw = .035; if ( ! nw ) n.x = max( 1., floor( wh.x / .95 + .35 ) ); }
  else if ( st == 2 ) n.x = wh.x > .8 ? 2. : 1.;
  else if ( st == 3 || st == 8 || st == 5 ) { n.x = wh.x > .72 ? 2. : 1.; tr = wh.y * ( st == 5 ? .60 : .70 ); }
  else if ( st == 4 || st == 6 ) { n.x = wh.x > .72 ? 2. : 1.; uw = .013; bars = 3.; }
  else if ( st == 7 ) n.x = wh.x > 1.25 ? 3. : wh.x > .7 ? 2. : 1.;
  else if ( st == 10 ) { n.x = wh.x > 2.3 ? 2. : 1.; mw = .05; fr = .06; }
  else if ( st == 11 ) { n.x = max( 1., floor( wh.x / 1.35 + .5 ) ); mw = .025; fr = .03; tr = wh.y > 2. ? .85 : 0.; }
  else if ( st == 13 ) { n = max( vec2( 1. ), floor( wh / vec2( .5, .45 ) + .5 ) ); mw = .014; uw = .014; }
  else if ( st == 14 ) { n.x = max( 1., floor( wh.x / 1.2 + .5 ) ); mw = .032; }
  else if ( st == 15 ) { n.x = 2.; tr = wh.y * .62; }
  if ( bars > 0. ) n.y = max( 2., floor( wh.y / .42 + .5 ) );
  float f = 1. - smoothstep( fr - px, fr + px, sd ), gx = 1e3, gy = 1e3; cell.x = floor( X / wh.x * n.x );
  if ( st == 9 && k == 2 && wh.x > .9 ) { gx = X - wh.x * ( H1( floor( seed ), 21. ) > .5 ? .66 : .34 ); cell.x = step( 0., gx ); f = max( f, ln( gx, .045, px ) ); }
  else if ( n.x > 1.5 ) { gx = ( abs( fract( X / wh.x * n.x + .5 ) - .5 ) ) * wh.x / n.x; f = max( f, ln( gx, mw, px ) ); }
  if ( tr > 0. ) { gy = Y - tr; f = max( f, ln( gy, .04, px ) ); cell.y = step( 0., gy ); } else if ( n.y > 1.5 ) { gy = abs( fract( Y / wh.y * n.y + .5 ) - .5 ) * wh.y / n.y; f = max( f, ln( gy, uw, px ) ); }
  if ( st == 14 && k == 2 && mod( cell.x + floor( seed ), 3. ) < .5 ) f = max( f, 1. - smoothstep( .045 - px, .045 + px, min( gx, min( Y, wh.y - Y ) - fr ) ) );
  if ( st == 12 ) { vec2 d = abs( fract( vec2( X + Y * .6, X - Y * .6 ) / .16 ) - .5 ) * .16; f = max( f, max( .75 * ln( .08 - max( d.x, d.y ), .006, px ), ln( X - wh.x * .5, .035, px ) ) ); }
  // what is behind
  float night = uNight, day = 1. - night, id = seed + vX.w * 17.; vec3 in_ = vec3( .2 ), glow = vec3( 0. ), hot = vec3( 1.5, 1.05, .62 ); float lamp = 0., lit = step( H1( id, 11. ), rt == 0 ? .16 : uLit ), lay = .30; vec3 vn = normalize( v );
  if ( k == 6 ) { in_ = goods( q, wh, vn, floor( seed ), st, px, glow ); lit = H1( floor( seed ), 41. ) > .45 ? .30 : .10; hot = vec3( 1.45, 1.20, .86 ); }
  else if ( dist < 220. ) { if ( st == 12 ) { in_ = mix( vec3( .16, .20, .30 ), vec3( .42, .16, .10 ), H1( floor( ( X + Y * .6 ) / .16 ) + id, floor( ( X - Y * .6 ) / .16 ) ) ) * .6; lit = 0.; } else { in_ = room( q, wh, vn, id, rt ) * .34; vec4 dr = dress( q + v.xy * ( .07 / - v.z ), wh, id, rt, px, lamp ); in_ = mix( in_, dr.rgb, dr.a ); } if ( rt == 0 ) hot = vec3( 1.15, 1.1, .95 ); }
  vec3 sky = uSkyAmb * day; hE = ( in_ * .15 * sky + glow * ( .14 * day + .45 * night * lit ) + in_ * ( k == 6 ? .035 * day : 0. ) + in_ * lit * night * hot * ( k == 6 ? 1. : .55 ) + vec3( 1.5, .85, .38 ) * lamp * night * .22 ) * ( 1. - f );
  c = mix( vec3( .012 ), fc, f ); hR = mix( .035, .5, f ); hM = 0.; hSun = mix( 1., hSun, f );
  vec2 tilt = ( vec2( H1( id + cell.x * 3., cell.y + 1. ), H1( id + cell.x * 5., cell.y + 2. ) ) - .5 ) * .018 + ( vec2( slNoise( vSLWorld.xy * 1.3 + vSLWorld.z ), slNoise( vSLWorld.zy * 1.3 ) ) - .5 ) * .022; nt = mix( tilt, vec2( 0. ), f );
  if ( dist < 40. ) { float r = .012; vec2 e = min( q, wh - q ); nt += f * vec2( ( smoothstep( r, 0., abs( e.x - fr ) ) ) * ( q.x < wh.x * .5 ? 1. : -1. ), smoothstep( r, 0., abs( e.y - fr ) ) * ( q.y < wh.y * .5 ? 1. : -1. ) ) * .5; if ( n.x > 1.5 ) { float s = fract( X / wh.x * n.x + .5 ) - .5; nt.x += f * smoothstep( mw * .5, mw, gx ) * step( gx, mw + .004 ) * sign( s ) * .5; } } }
/** Doors, st: 0 six panels, 1 plain with a narrow pane, 2 upright boards with a pane, 3 half glazed, 4 double with a light above, 5 planks */
void door( vec2 p, vec3 T, vec3 B, vec3 N, float dist, float seed, float px, inout vec3 c, inout vec2 nt ) {
  int ac = int( vCo.a * 255. + .5 ), st = ac == 255 ? 0 : int( vT.x + .5 ); vec2 wh = vX.xy / 20.; float cw = 0., rec = 0.; vec3 fc = vec3( .75 ); if ( ac != 255 ) { cw = float( ac & 15 ) * .01; rec = float( ac >> 4 ) * .02; fc = FR[ int( vT.w + .5 ) >> 2 & 15 ]; }
  float e = min( min( p.x, wh.x - p.x ), wh.y - p.y ); if ( e < cw ) { c = fc; hR = .5; vec2 ed = vec2( cw - min( p.x, wh.x - p.x ), cw - wh.y + p.y ); bool side = ed.x > ed.y; float w = smoothstep( cw - .012, cw, e ), o = 1. - smoothstep( .0, .012, e ); c *= 1. - .35 * w; nt = ( side ? vec2( sign( p.x - wh.x * .5 ), 0. ) : vec2( 0., 1. ) ) * ( o - w ) * .55; return; }
  p.x -= cw; wh -= vec2( 2. * cw, cw ); vec3 V = normalize( vSLWorld - cameraPosition ), v = vec3( dot( V, T ), dot( V, B ), min( dot( V, N ), -.05 ) ); vec2 q = p + v.xy * ( rec / - v.z ); e = min( min( q.x, wh.x - q.x ), wh.y - q.y ); if ( e < 0. ) { c = fc * .7; nt = q.y > wh.y ? vec2( 0., -5. ) : vec2( q.x < 0. ? 5. : -5., 0. ); return; } if ( q.y < 0. ) { c = vec3( .22 ); nt = vec2( 0., 5. ); return; } p = q;
  float top = st == 4 ? min( 2.08, wh.y - .3 ) : wh.y, g = 0., pn = 0.; vec3 dc = c * ( .94 + .06 * slNoise( p * vec2( 60., 3. ) ) ); hR = .42; if ( e < .035 ) { c = fc; hR = .5; return; }
  if ( st == 4 && p.y > top ) { g = cov( - box( p, vec2( wh.x * .5, ( top + wh.y ) * .5 ), vec2( wh.x * .5 - .07, ( wh.y - top ) * .5 - .05 ) ) * -1., px ); dc = fc; }
  else if ( st == 0 || st == 3 || st == 4 ) { float cols = st == 4 && wh.x > 1.05 ? 4. : 2.; vec2 r = vec2( p.x / wh.x * cols, ( p.y - .1 ) / ( top - .16 ) * ( st == 3 ? 2. : 3. ) ), f = abs( fract( r ) - .5 ), sz = vec2( wh.x / cols, ( top - .16 ) / ( st == 3 ? 2. : 3. ) ); float d = min( ( .40 - f.x ) * sz.x, ( .43 - f.y ) * sz.y ); pn = smoothstep( 0., .018, d ) * ( 1. - smoothstep( .03, .05, d ) ); float hi = smoothstep( 0., .012, d ); bool sx = ( .40 - f.x ) * sz.x < ( .43 - f.y ) * sz.y; vec2 s = sign( fract( r ) - .5 ); if ( d > 0. && dist < 40. ) nt = ( sx ? vec2( - s.x, 0. ) : vec2( 0., - s.y ) ) * pn * .9; dc *= 1. - .22 * pn * ( .5 + .5 * s.y ); if ( st == 3 && r.y > 1. || st == 0 && r.y > 2. && fract( seed * .37 ) > .55 ) { g = hi; nt *= 1. - g; } if ( cols > 3. ) dc *= 1. - .7 * ln( p.x - wh.x * .5, .006, px ); }
  else if ( st == 1 ) { float s = fract( p.y / .155 ); if ( fract( seed * .13 ) > .5 ) { float l = ln( ( s - .5 ) * .155 - .077, .005, px ) + ln( ( s - .5 ) * .155 + .077, .005, px ); dc *= 1. - .4 * l; } g = cov( box( p, vec2( .20, wh.y * .54 ), vec2( .055, wh.y * .34 ) ), px ); }
  else { float s = abs( fract( p.x / .115 ) - .5 ) * .115; dc *= 1. - .5 * ln( s - .0575, .005, px ); if ( st == 2 ) g = cov( box( p, vec2( wh.x * .66, 1.42 ), vec2( .13, .32 ) ), px ); else { float h1 = min( abs( p.y - .35 ), abs( p.y - wh.y + .4 ) ); dc = mix( dc, vec3( .02 ), cov( h1 - .02, px ) * step( p.x, wh.x * .62 ) ); } }
  c = mix( dc, vec3( .014 ), g ); hR = mix( hR, .05, g ); if ( g > .5 ) { hE = vec3( .02, .022, .025 ) * uSkyAmb * ( 1. - uNight ) + vec3( .9, .58, .30 ) * uNight * .10; }
  vec2 kb = p - vec2( cols2( st, wh.x ), 1.02 ); if ( st == 1 ? box( p, vec2( wh.x - .11, 1.12 ), vec2( .012, .42 ) ) < 0. : ( length( kb ) < .028 || box( kb, vec2( st == 4 ? .05 : -.05, 0. ), vec2( .055, .010 ) ) < 0. ) ) { c = vec3( .5, .49, .46 ); hM = .9; hR = .3; } if ( p.y < .10 && st != 5 ) { c = mix( c, vec3( .25, .24, .22 ), .55 ); } }
`.replace('void door(', 'float cols2( int st, float w ) { return st == 4 && w > 1.05 ? w * .5 + .06 : w - .11; }\nvoid door(');
const FRAG = /* glsl */`{
  int sk = int( vT.x + .5 ), k = int( vT.y + .5 ); vec3 N = normalize( vWN ); if ( k > 7 && ! gl_FrontFacing ) N = - N; vec3 T = abs( N.y ) > .985 ? vec3( 1., 0., 0. ) : normalize( vec3( N.z, 0., - N.x ) ), B = cross( N, T ), c = lin( vCo.rgb ); vec2 uv = vU, nt = vec2( 0. ); float dist = distance( vSLWorld, cameraPosition ), seed = vX.z, px = max( dist * .0011, .0022 );
  if ( k == 0 || k == 1 || k == 7 ) nt = skin( k, k == 7 && sk == 0 ? 18 : sk, uv, T, dist, seed, px, c );
  else if ( k == 2 || k == 6 ) pane( k, uv, T, B, N, dist, seed, px, c, nt );
  else if ( k == 3 ) door( uv, T, B, N, dist, seed, px, c, nt );
  else if ( k == 5 ) { // gates. 0 garage door in sections, 1 two leaves of planks, 2 industrial with a row of panes, 3 roller shutter
    int ac = int( vCo.a * 255. + .5 ), st = ac == 255 ? 0 : sk; vec2 wh = vX.xy / 20.; float e = min( min( uv.x, wh.x - uv.x ), wh.y - uv.y ); hR = .5;
    if ( ac != 255 && e < .07 ) { c = FR[ int( vT.w + .5 ) >> 2 & 15 ]; c *= 1. - .4 * smoothstep( .06, .07, e ); }
    else if ( st == 1 ) { float s = abs( fract( uv.x / .13 ) - .5 ) * .13; c *= ( .92 + .14 * H1( floor( uv.x / .13 ), seed ) ) * ( 1. - .5 * ln( s - .065, .005, px ) ) * ( 1. - .8 * ln( uv.x - wh.x * .5, .008, px ) ); float hy = min( abs( uv.y - .4 ), abs( uv.y - wh.y + .45 ) ), hx = min( uv.x, wh.x - uv.x ); c = mix( c, vec3( .025 ), cov( hy - .028, px ) * step( hx, wh.x * .36 ) ); hR = .7; }
    else { float sec = st == 3 ? .09 : .52, r = fract( uv.y / sec ), d = min( r, 1. - r ) * sec; nt.y = ( ( 1. - smoothstep( .0, .03, r ) ) - smoothstep( .97, 1., r ) ) * -.6 * min( 1., .02 / px ); c *= 1. - .45 * ln( d, .006, px ); if ( st == 0 && fract( seed * .29 ) > .5 ) { float s = abs( fract( uv.y / sec * 4. ) - .5 ) * sec * .25; c *= 1. - .22 * ln( s - sec * .125, .004, px ); }
      if ( st == 2 || st == 0 && fract( seed * .53 ) > .72 ) { float row = st == 2 ? 2. : 3., w = wh.x / floor( wh.x / .75 + .5 ), f = ( fract( uv.x / w ) - .5 ) * w; float g = cov( box( vec2( f, uv.y ), vec2( 0., sec * ( row + .5 ) ), vec2( w * .38, .14 ) ), px ); c = mix( c, vec3( .015 ), g ); hR = mix( hR, .06, g ); hE = g * vec3( 1., .95, .8 ) * uNight * .3; } c *= mix( .8, 1., smoothstep( .0, .25, uv.y ) ); } }
  else if ( k == 8 ) { c = vec3( .25, .3, .31 ); hR = .05; bool top = vX.y > .5 && uv.y > vX.y / 20. - .045; if ( top ) { c = vec3( .32 ); hM = .8; hR = .35; } else if ( slIGN( gl_FragCoord.xy ) > .34 ) discard; }
  else if ( k == 9 ) { // railings. 0 upright bars, 1 boards with gaps, 2 closed panel, 3 thin wires
    float H = vX.y / 20.; hR = .5; if ( sk == 0 ) { float a = max( max( ln( uv.y - H + .02, .022, px ), ln( uv.y - .06, .014, px ) ), ln( ( fract( uv.x / .11 ) - .5 ) * .11, .008, px ) ); if ( a < .25 + .5 * slIGN( gl_FragCoord.xy ) ) discard; } else if ( sk == 1 ) { float s = fract( uv.y / ( H / 4. ) ); if ( s > .80 && dist < 90. ) discard; c *= .9 + .16 * H1( floor( uv.y / ( H / 4. ) ), seed ); c *= 1. - .3 * smoothstep( .7, .8, s ); } else if ( sk == 2 ) { float s = abs( fract( uv.x / 1.2 ) - .5 ) * 1.2; c *= 1. - .4 * ln( s - .6, .006, px ); c *= mix( 1., .7, step( H - .05, uv.y ) ); } else { float a = max( ln( uv.y - H + .02, .022, px ), max( ln( ( fract( uv.y / .16 ) - .5 ) * .16, .004, px ), ln( ( fract( uv.x / 1.3 ) - .5 ) * 1.3, .018, px ) ) ); if ( a < .25 + .5 * slIGN( gl_FragCoord.xy ) ) discard; } }
  else if ( k == 10 ) { hR = .3; hE = vec3( 1.6, 1.0, .50 ) * uNight * .9; c = vec3( .7, .68, .6 ); }
  else if ( k == 11 ) { vec2 g = abs( fract( uv / vec2( 1.05, 1.72 ) ) - .5 ) * vec2( 1.05, 1.72 ), h = abs( fract( uv / vec2( .175, .172 ) ) - .5 ) * vec2( .175, .172 ); float e = max( ln( g.x - .525, .016, px ), ln( g.y - .86, .016, px ) ); c = mix( vec3( .012, .015, .028 ), vec3( .10, .11, .13 ), .5 * max( ln( h.x - .0875, .0015, px ), ln( h.y - .086, .0015, px ) ) ); c = mix( c, vec3( .30 ), e ); hR = .14; }
  else if ( k == 12 ) { hR = .9; if ( sk == 1 ) c = mix( c, vec3( .74, .72, .66 ), smoothstep( .5 - px * 3., .5 + px * 3., abs( fract( uv.x / .36 ) - .5 ) * 2. ) ); hE = c * uSkyAmb * .10 * ( 1. - uNight ); }
  else { hR = .55; c *= .95; }
  hN = normalize( N + ( T * nt.x + B * nt.y ) ); diffuseColor.rgb = c;
}`;
/** Low poly look: plain colours, windows as dark panes with a frame, lamps on behind some of them at night. */
const FLAT = /* glsl */`{
  int sk = int( vT.x + .5 ), k = int( vT.y + .5 ); vec3 c = lin( vCo.rgb ); vec2 uv = vU, wh = vX.xy / 20.; int ac = int( vCo.a * 255. + .5 ), tw = int( vT.w + .5 ); float seed = vX.z;
  if ( k == 0 ) { if ( uv.y < vX.x / 20. ) { float br = ac == 255 ? .55 : float( ac >> 2 ) / 63.; c = ac != 255 && ( ac & 3 ) == 3 ? vec3( .34, .15, .09 ) : vec3( br * br ) * vec3( 1.05, 1., .94 ) + .03; } else c = c * 1.06 + .008; }
  else if ( k == 1 ) { if ( sk == 15 ) c = vec3( .20, .33, .08 ); c *= .93 + .14 * slHash( vec2( seed, 3. ) ); }
  else if ( k == 2 || k == 6 || k == 3 || k == 5 ) {
    bool nw = ac != 255; vec3 fc = nw ? FR[ tw >> 2 & 15 ] : c * .85, wall = c; float cw = nw ? float( ac & 15 ) * .01 : 0.; vec2 m = wh * .5 - abs( uv - wh * .5 ); float e = min( m.x, m.y );
    if ( k == 5 ) { float r = abs( fract( uv.y / .52 ) - .5 ) * .52; c = nw && ( m.x < .07 || wh.y - uv.y < .07 ) ? fc : r > .245 ? c * .72 : c; }
    else if ( k == 3 ) { float e3 = min( m.x, wh.y - uv.y ); bool pane = m.x > cw + .13 && uv.y > wh.y * .52 && wh.y - uv.y > cw + .16; if ( e3 < cw + .03 ) c = fc; else if ( pane ) { c = vec3( .055, .095, .14 ); hE = uSkyAmb * vec3( .035, .05, .065 ) * ( 1. - uNight ) + vec3( .9, .6, .3 ) * uNight * .16; } }
    else {
      bool ar = k == 2 && ( sk == 8 || sk == 12 || sk == 5 ); if ( ar && open( uv, wh, sk == 8 ? 3 : sk == 12 ? 2 : 1 ) < cw ) c = open( uv, wh, sk == 8 ? 3 : sk == 12 ? 2 : 1 ) < 0. ? wall : fc;
      else { float n = max( 1., floor( wh.x / ( k == 6 ? 1.9 : .85 ) + .35 ) ), g = abs( fract( uv.x / wh.x * n + .5 ) - .5 ) * wh.x / n, bar = k == 2 && wh.y > 1.1 ? abs( uv.y - wh.y * .68 ) : 1.;
        if ( e < cw + .05 || n > 1.5 && g < .032 || bar < .03 ) c = fc;
        else { float id = seed + vX.w * 17., day = 1. - uNight; c = vec3( .05, .085, .125 ); hE = uSkyAmb * mix( vec3( .035, .055, .075 ), vec3( .10, .125, .15 ), step( .55, fract( ( uv.x + uv.y * .8 ) * .42 + seed * .37 ) ) ) * day;
          if ( k == 6 ) { float w = .62, b = floor( uv.x / w ), r = H1( floor( seed ), b ), top = .35 + .75 * H1( r, 5. ); vec2 z = vec2( fract( uv.x / w ), uv.y ); if ( z.y < top && abs( z.x - .5 ) < .36 && r > .25 ) c = r < .45 ? vec3( .55, .14, .09 ) : r < .6 ? vec3( .10, .26, .42 ) : r < .75 ? vec3( .60, .43, .12 ) : r < .88 ? vec3( .14, .32, .17 ) : vec3( .55, .52, .46 ); hE = hE * .4 + c * ( .05 * day * uSkyAmb + .75 * uNight * vec3( 1.4, 1.15, .8 ) ) + vec3( .22, .17, .10 ) * uNight; }
          else { float rt = float( tw & 3 ), lit = step( H1( id, 11. ), rt < .5 ? .16 : uLit ); hE += vec3( 1.05, .68, .34 ) * lit * uNight * ( .55 + .45 * H1( id, 4. ) ); if ( H1( id, 5. ) < .45 && min( uv.x, wh.x - uv.x ) < wh.x * .2 && rt > .5 ) { c = vec3( .5, .49, .45 ); hE = hE * .6 + uSkyAmb * .03 * day; } } } } } }
  else if ( k == 8 ) { c = vec3( .34, .46, .52 ); }
  else if ( k == 10 ) { c = vec3( .75, .72, .62 ); hE = vec3( 1.6, 1.0, .50 ) * uNight * .9; }
  else if ( k == 11 ) { vec2 g = abs( fract( uv / vec2( 1.05, 1.72 ) ) - .5 ) * vec2( 1.05, 1.72 ); c = max( g.x - .525, g.y - .86 ) > -.03 ? vec3( .3 ) : vec3( .022, .035, .085 ); }
  else if ( k == 12 && sk == 1 ) c = abs( fract( uv.x / .36 ) - .5 ) > .25 ? vec3( .78, .76, .70 ) : c;
  diffuseColor.rgb = c;
}`;
const FLAT_PARS = PARS.slice(0, PARS.indexOf('The room behind a pane') - 4).replace(/precision highp sampler2DArray;|uniform sampler2DArray \w+;/g, '');
export class Houses {
  constructor(renderer) {
    if (!POLY) { const t = bakeSurfaces(renderer); HU.tBA.value = t.a; HU.tBN.value = t.b; } const V = 'attribute vec4 aT; attribute vec4 aX; attribute vec4 aK; attribute float aB; uniform vec2 uHide[16]; uniform int uHideN;';
    this.mat = patchMaterial(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'city-house', defines: { SL_VIS: '( slSunVis( vSLWorld + uSunDir * ( .03 + .0016 * distance( vSLWorld, cameraPosition ) ), slN ) * hSun )' }, uniforms: HU, vertexPars: V + ' flat varying vec4 vT; flat varying vec4 vX; varying vec4 vCo; varying vec2 vU; varying vec3 vWN;', vertex: { begin_vertex: 'vT = aT; vX = aX; vCo = aK; vU = uv; vWN = normal;' + HIDE }, fragmentPars: PARS, replaceFragment: { map_fragment: FRAG, roughnessmap_fragment: 'float roughnessFactor = hR;', metalnessmap_fragment: 'float metalnessFactor = hM;' }, fragment: { normal_fragment_maps: 'normal = normalize( mat3( viewMatrix ) * hN );', emissivemap_fragment: 'totalEmissiveRadiance += hE;' },
      poly: { defines: {}, uniforms: { uHide: HU.uHide, uHideN: HU.uHideN, uLit: HU.uLit }, vertex: { begin_vertex: 'vT = aT; vX = aX; vCo = aK; vU = uv;' + HIDE }, fragmentPars: FLAT_PARS, replaceFragment: { map_fragment: FLAT }, fragment: { emissivemap_fragment: 'totalEmissiveRadiance += hE;' } } });
    // glass and thin bars cast no shadow
    this.depth = patchMaterial(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), { key: 'city-house-depth', uniforms: { uHide: HU.uHide, uHideN: HU.uHideN }, vertexPars: 'attribute float aB; attribute vec4 aT; uniform vec2 uHide[16]; uniform int uHideN;', vertex: { begin_vertex: HIDE + 'if ( abs( aT.y - 8. ) < .5 || abs( aT.y - 9. ) < .5 && ( aT.x < .5 || aT.x > 2.5 ) ) transformed = vec3( 0., -1e5, 0. );' } });
    this.hidden = [];
  }
  /** Takes a house out of the tile meshes, or puts it back. id = pack * 4096 + number. */
  hide(id, on = true) { const i = this.hidden.indexOf(id); if (on && i < 0) this.hidden.push(id); else if (!on && i >= 0) this.hidden.splice(i, 1); else return; const L = this.hidden.slice(-16); HU.uHideN.value = L.length; L.forEach((v, k) => HU.uHide.value[k].set(v >> 12, v & 4095)); }
  /** Geometry of Shell.done() as a mesh in this material. cascade: last shadow cascade it is drawn into. */
  mesh(g, cascade = 3) {
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 4, true)); b.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2)); b.setAttribute('aT', new THREE.BufferAttribute(g.tex, 4)); b.setAttribute('aX', new THREE.BufferAttribute(g.ext, 4)); b.setAttribute('aK', new THREE.BufferAttribute(g.col, 4, true)); b.setAttribute('aB', new THREE.BufferAttribute(g.bid, 1)); b.setIndex(new THREE.BufferAttribute(g.idx, 1)); b.computeBoundingSphere();
    const m = new THREE.Mesh(b, this.mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.depth; m.name = 'houses'; if (cascade < 3) limitShadow(m, cascade); return m;
  }
}
