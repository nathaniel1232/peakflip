// Materials of the houses. One surface function paints walls, roofs and small parts from the texture arrays; windows are flat
// quads whose shader looks into the wall: funnel or reveal, frame, glass, curtains and the room behind, all by ray and box.
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';
import { TSIZE, TMETAL } from './buildings-tex.js';

/** Uniforms shared by all building materials. uLit: share of lit windows (homes, hotels, shops, halls). */
export const BU = { tBA: { value: null }, tBN: { value: null }, tOrn: { value: null }, tSign: { value: null }, tRoom: { value: null }, uLit: { value: new THREE.Vector4(0.6, 0.6, 1, 1) }, uGlow: { value: new THREE.Vector4(1, 1, 1, 1) }, uWindB: { value: new THREE.Vector4(1, 0, 1, 0) }, uClock: { value: new THREE.Vector2() } };
const n = TSIZE.length, arr = (a) => `float[${n}]( ${a.map((v) => v.toFixed(5)).join(', ')} )`;
const LAYER = /* glsl */`const float B_SC[${n}] = ${arr(TSIZE.map((s) => 1 / s))}; const float B_ME[${n}] = ${arr(TMETAL)};\n`;

// ---- the surface function -------------------------------------------------------------------------------------------------
export const SURF = /* glsl */`
uniform sampler2DArray tBA; uniform sampler2DArray tBN; uniform sampler2D tOrn; uniform sampler2D tSign; uniform vec4 uGlow; uniform vec2 uClock;
vec3 bC = vec3( .8 ), bE = vec3( 0. ), bN = vec3( 0., 1., 0. ); float bR = .9, bM = 0., bA = 1., bSn = 0.;
vec3 bTan( vec3 N ) { return abs( N.y ) > .985 ? vec3( 1., 0., 0. ) : normalize( vec3( N.z, 0., - N.x ) ); }
// one texture layer. returns albedo, fills roughness, normal (tangent space) and occlusion
vec3 bTex( int l, vec2 uv, out vec2 nt, out float ro, out float ao, out float h ) { vec4 a = texture( tBA, vec3( uv, float( l ) ) ), b = texture( tBN, vec3( uv, float( l ) ) ); nt = b.xy * 2. - 1.; ro = b.z; ao = b.w; h = a.w; return a.rgb * a.rgb; }
// N: normal, uv: metres on the wall, c: first colour, d: second colour + q, I: layer, kind, seed, parameter, H: metres above the ground, below the eave
void bPaint( vec3 N, vec2 uv, vec4 c, vec4 d, vec4 I, vec2 H, vec2 sc ) {
  int l = int( I.x + .5 ), k = int( I.y + .5 ); bool rot = k >= 16; k = rot ? k - 16 : k; vec3 T = bTan( N ), B = cross( N, T ), t1 = c.rgb * c.rgb, t2 = d.rgb * d.rgb; vec2 nt; float h, seed = I.z; bA = c.a; bSn = mix( l == 5 ? .14 : .34, .9, smoothstep( .25, .6, N.y ) ); if ( l == 18 && N.y > .5 ) { float q = slNoise( vSLWorld.xz * .42 ) * .6 + slNoise( vSLWorld.xz * 1.7 + 9. ) * .28 + slNoise( vSLWorld.xz * 6.3 ) * .12; bSn = smoothstep( .50, .70, q ) * .85; } bM = sc.y;
  if ( k == 1 ) { // scratched ornament: white lime over grey plaster
    vec3 om = texture( tOrn, uv, -.6 ).rgb; float w = I.w < .5 ? om.r : I.w < 1.5 ? om.g : om.b; vec2 q = vec2( dot( vSLWorld, T ), vSLWorld.y ) / 3.2; bC = bTex( 1, q, nt, bR, h, h ) * mix( t2, t1, w ); nt *= .8; bA *= 1. - .12 * w; bSn = 0.;
  } else if ( k == 2 ) { // painted or lettered sign
    vec4 s = texture( tSign, uv, -.7 ); bC = mix( mix( mix( t1, t2, s.g ), t2, s.r ), vec3( .012 ), s.b ); bR = .5; nt = vec2( 0. ); bM = 0.; bE = mix( t1 * .12, t2, s.r ) * d.a * uGlow.z; bSn = .5;
  } else if ( k == 7 ) { // clock face, uv -1..1, parameter 1 = white dial
    float r = length( uv ), a = atan( uv.x, uv.y ) / 6.28318, w = fwidth( r ) + 1e-4; vec2 h12 = abs( fract( vec2( a * 12., a * 60. ) + .5 ) - .5 ) / vec2( 12., 60. ) * 6.28318 * r; float ink = smoothstep( w, - w, h12.x - .035 ) * step( .68, r ) * step( r, .88 ); ink = max( ink, smoothstep( w, - w, h12.y - .011 ) * step( .82, r ) * step( r, .88 ) ); ink = max( ink, smoothstep( w, - w, abs( r - .94 ) - .02 ) );
    vec2 m = vec2( cos( uClock.y ), - sin( uClock.y ) ), o = vec2( cos( uClock.x ), - sin( uClock.x ) ); vec2 pm = vec2( dot( uv, m ), dot( uv, vec2( - m.y, m.x ) ) ), ph = vec2( dot( uv, o ), dot( uv, vec2( - o.y, o.x ) ) ); ink = max( ink, smoothstep( w, - w, max( abs( pm.x ) - .032, abs( pm.y - .3 ) - .46 ) ) ); ink = max( ink, smoothstep( w, - w, max( abs( ph.x ) - .05, abs( ph.y - .17 ) - .34 ) ) ); if ( r > 1. ) discard;
    bC = mix( t1, t2, ink ); bR = .45; nt = vec2( 0. ); bM = 0.; bE = bC * d.a * uGlow.w * .7; bSn = 0.;
  } else if ( k == 9 ) { // snow lying on small things
    float a = slNoise( vSLWorld.xz * 9. + vSLWorld.y * 7. ); nt = ( vec2( slNoise( vSLWorld.xz * 21. + vSLWorld.y * 13. ), slNoise( vSLWorld.zx * 19. - vSLWorld.y * 17. ) ) - .5 ) * .5; bC = mix( vec3( .86, .895, .94 ), vec3( .905, .92, .94 ), a ); bR = .9; bM = 0.; bSn = 0.;
  } else if ( k == 10 ) { // ice
    float a = slNoise( vSLWorld.xy * 40. + vSLWorld.z * 40. ); nt = vec2( a - .5 ) * .5; bC = vec3( .50, .60, .66 ); bR = .1; bM = 0.; bE = uSkyAmb * vec3( .12, .16, .18 ); bSn = 0.;
  } else if ( k == 3 ) { bC = t1 * .5; bR = .4; nt = vec2( 0. ); bM = 0.; bE = t1 * d.a * mix( 1., uGlow.w, step( .5, I.w ) ) * 6.; bSn = .3;
  } else {
    vec2 q = ( rot ? uv.yx : uv ) * sc.x + fract( seed * vec2( .137, .731 ) ); bC = bTex( l, q, nt, bR, h, h ); { float ao; vec4 b = texture( tBN, vec3( q, float( l ) ) ); ao = b.w; bA *= mix( 1., ao, .8 ); bC *= mix( .75, 1., ao ); } if ( rot ) nt = nt.yx;
    float mac = slNoise( uv * .31 + seed ) * .6 + slNoise( uv * 1.13 + seed * 2.7 ) * .4;
    if ( l < 2 ) { // plaster: second look at another size against repetition, runs of water, damp foot
      vec4 a2 = texture( tBA, vec3( uv.yx * sc.x * .31 + .17, float( l ) ) ); bC *= .72 + a2.r * a2.r * .32; bC *= .88 + .24 * mac; float st = slNoise( vec2( uv.x * 5.3 + seed, uv.y * .22 ) ) * slNoise( vec2( uv.x * 1.7 + seed, 3. ) ); bC *= mix( vec3( 1. ), vec3( .74, .73, .70 ), smoothstep( .26, .66, st ) * ( .14 + .5 * smoothstep( 2.6, .2, H.y ) ) );
      float g = smoothstep( .95, .0, H.x + ( mac - .5 ) * 1.1 ); bC *= mix( vec3( 1. ), vec3( .60, .58, .55 ), g * .75 );
    } else if ( k != 4 ) bC *= .84 + .32 * mac;
    bC *= t1; if ( l == 4 || l == 5 || l == 22 ) bC = mix( vec3( dot( bC, vec3( .35, .5, .15 ) ) ), bC, .76 );
    if ( ( l == 4 || l == 5 ) && k != 4 && I.w < .5 ) { float w = slNoise( vec2( uv.x * .9, uv.y * .22 ) + seed * 1.9 ), g = clamp( smoothstep( .35, .85, w ) * .55 + smoothstep( 2.4, .0, H.x ) * .35, 0., .8 ); bC = mix( bC, vec3( dot( bC, vec3( .4, .4, .2 ) ) ) * vec3( 1.06, 1., .93 ), g ); bC *= mix( 1., .72, smoothstep( .5, .1, w ) * smoothstep( 1.8, .2, H.y ) ); }
    if ( k == 5 ) { float s = abs( fract( uv.x / .34 ) - .5 ); bC = mix( bC, bC / max( t1, 1e-3 ) * t2, smoothstep( .24, .26, s ) ); }
    if ( k == 4 ) { // roof: old snow in the seams, more on the shallow parts
      float s = slNoise( uv * vec2( .55, .35 ) + seed ) * .5 + slNoise( uv * vec2( 2.3, 1.1 ) + seed ) * .3 + ( 1. - h ) * .3; float sn = smoothstep( .62, .74, s + d.a * .75 - .3 + ( N.y - .6 ) * .25 ) * uSnowCover; bC = mix( bC, vec3( .88, .905, .94 ), sn ); bR = mix( bR, .9, sn ); bM *= 1. - sn; nt *= 1. - .7 * sn; bSn = 0.; }
    if ( k == 6 ) { float hh = max( H.x + .4, .2 ), cw = .75 + .4 * hh, dx = ( fract( uv.x / 6. + .5 ) - .5 ) * 6., sp = ( exp( - dx * dx / ( cw * cw ) ) + exp( - ( dx - 6. ) * ( dx - 6. ) / ( cw * cw ) ) + exp( - ( dx + 6. ) * ( dx + 6. ) / ( cw * cw ) ) ) / ( .55 + .17 * hh ) * exp( - hh * .018 ) * smoothstep( 0., 1.2, hh ); bE += bC * vec3( 1., .62, .28 ) * d.a * uNight * sp * ( .8 - .6 * nt.y ) * uGlow.w * .46; }
    if ( N.y < .5 && H.x < .8 && k != 4 ) { float sn = smoothstep( .30, .10, H.x + slNoise( uv * vec2( 1.3, 4. ) + seed ) * .42 - .16 ) * uSnowCover * .92; bC = mix( bC, vec3( .86, .89, .93 ), sn ); bR = mix( bR, .92, sn ); bM *= 1. - sn; }
  }
  bA *= mix( .5, 1., smoothstep( -.3, 1.5, H.y ) ); bN = normalize( T * nt.x + B * nt.y + N * sqrt( max( .05, 1. - dot( nt, nt ) ) ) );
}
`;
const OUT = { roughnessmap_fragment: 'roughnessFactor = bR;', metalnessmap_fragment: 'metalnessFactor = bM;', normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( bN, 0. ) ).xyz );', emissivemap_fragment: 'totalEmissiveRadiance += bE;' };
const tex = () => ({ tBA: BU.tBA, tBN: BU.tBN, tOrn: BU.tOrn, tSign: BU.tSign, uGlow: BU.uGlow, uClock: BU.uClock });

/** Walls, roofs and all big solid parts. */
export function wallMaterial() {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff }), {
    key: 'house-wall', defines: { SL_SNOW: 'bSn', SL_SKYVIS: 'bA' }, uniforms: tex(),
    vertexPars: LAYER + 'attribute vec4 aC; attribute vec4 aD; attribute vec4 aI; attribute vec2 aH; varying vec3 vBN; varying vec4 vBU; flat varying vec4 vBC; flat varying vec4 vBD; flat varying vec4 vBI; flat varying vec2 vBS;',
    vertex: { begin_vertex: 'vBN = normal; vBU = vec4( uv, aH * .01 ); vBC = aC; vBD = aD; vBI = aI; { int l = int( aI.x + .5 ); vBS = l < ' + n + ' ? vec2( B_SC[ l ], B_ME[ l ] ) : vec2( 1., 0. ); }' },
    fragmentPars: 'varying vec3 vBN; varying vec4 vBU; flat varying vec4 vBC; flat varying vec4 vBD; flat varying vec4 vBI; flat varying vec2 vBS;\n' + SURF,
    fragment: { map_fragment: 'bPaint( normalize( vBN ), vBU.xy, vBC, vBD, vBI, vBU.zw, vBS ); diffuseColor.rgb = bC;', ...OUT },
  });
}

// ---- windows ----------------------------------------------------------------------------------------------------------------
/** Pane layouts: columns, rows, bar width, frame width. Negative columns or rows = one every so many metres. */
const STYLE = [[2, 3, 0.03, 0.065], [2, 1, 0.05, 0.065], [2, 0.3, 0.05, 0.065], [2, 4, 0.026, 0.06], [1, 1, 0.05, 0.06], [3, 1, 0.055, 0.06], [2, 2, 0.05, 0.075], [-1.3, 0.2, 0.045, 0.055], [-1.2, -1.3, 0.055, 0.055], [-0.17, -0.22, 0.013, 0.03], [2, 0.26, 0.055, 0.075], [2, 1, 0.02, 0.1], [1, -0.55, 0.02, 0.05], [1, -0.16, 0.05, 0.08], [1, 2, 0.045, 0.06], [1, 0.25, 0.045, 0.06]];
export const WS = { CASEMENT: 0, WINGS: 1, TRANSOM: 2, SMALL: 3, PANE: 4, WIDE: 5, FRENCH: 6, SHOP: 7, CURTAIN: 8, LATTICE: 9, GRAND: 10, DOOR: 11, GARAGE: 12, LOUVRE: 13, HALF: 14, TILT: 15 };
/** Room kinds: which pictures of rooms may show, and which share of uLit counts. */
export const RK = { HOME: 0, HOTEL: 1, DINE: 2, OFFICE: 3, HALL: 4, DARK: 5, CLOTHES: 8, SKI: 9, JEWEL: 10, BAKERY: 11, WINE: 12, ART: 13, GIFTS: 14, STORE: 15 };

const WPARS = /* glsl */`
varying vec3 vBN; varying vec4 wP; varying vec2 wH; flat varying vec4 wS; flat varying vec4 wK; flat varying vec4 wL; flat varying vec4 wC; flat varying vec4 wD; flat varying vec4 wF; flat varying vec4 wG; flat varying vec4 wGr; flat varying vec2 wSc;
uniform sampler2DArray tRoom; uniform vec4 uLit; float wSun = 1., wGl = 0.; int wA = 0;
float wSd( vec2 p, vec2 h ) { vec2 d = abs( p ) - h; float e = max( d.x, d.y ); if ( wA == 0 ) return e;
  if ( wA == 1 ) { float y = p.y - h.y + h.x; return y > 0. ? length( vec2( p.x, y ) ) - h.x : e; }
  if ( wA == 2 ) { float f = h.x * .32, R = ( h.x * h.x + f * f ) / ( 2. * f ); return p.y > h.y - f ? max( length( vec2( p.x, p.y - h.y + R ) ) - R, d.x ) : e; }
  if ( wA == 3 ) { float R = h.x * 2.3, y0 = h.y - sqrt( R * R - ( R - h.x ) * ( R - h.x ) ), y = p.y - y0; return y > 0. ? length( vec2( abs( p.x ) + R - h.x, y ) ) - R : e; }
  return ( length( p / h ) - 1. ) * min( h.x, h.y ); }
float wH1( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float wCov( float d, float w, float px ) { return clamp( ( w * .5 - d ) / px + .5, 0., 1. ); }
// share of frame and bars at a point of the pane; wGr: cell size, bar width, frame width
float wBars( vec2 q, vec2 h, float px ) { float a = clamp( ( wGr.w + wSd( q, h ) ) / px + .5, 0., 1. ); vec2 c = wGr.xy, o = abs( mod( q + h + c * .5, c ) - c * .5 ); if ( c.y < .001 ) { o.y = abs( q.y - h.y + 2. * h.y * ( - c.y ) ); } if ( c.x < 2. * h.x - .01 ) a = max( a, wCov( o.x, wGr.z * ( abs( q.x ) < .04 ? 1.7 : 1. ), px ) ); if ( c.y < 2. * h.y - .01 ) a = max( a, wCov( o.y, wGr.z, px ) ); return a; }
vec3 wLampCol( float a ) { return a < .74 ? mix( vec3( 1., .47, .15 ), vec3( 1., .62, .29 ), a * 1.35 ) : a < .95 ? vec3( 1., .74, .47 ) : vec3( .80, .9, 1. ); }
`;
const WMAIN = /* glsl */`
{
  vec3 N = normalize( vBN ), T = normalize( vec3( N.z, 0., - N.x ) ), Y = vec3( 0., 1., 0. ), V = vSLWorld - cameraPosition; float dist = length( V ); V /= dist; vec3 r = vec3( dot( V, T ), V.y, max( - dot( V, N ), .03 ) ), L = vec3( dot( uSunDir, T ), uSunDir.y, dot( uSunDir, N ) ); vec2 sl = r.xy / r.z, p = wP.xy, hs = wS.xy * .5; vec2 fp = fwidth( p ); float px = max( max( fp.x, fp.y ), 1e-4 );
  wA = int( mod( wK.w, 16. ) + .5 ); int style = int( wK.x + .5 ), sur = int( mod( wK.y, 32. ) + .5 ), shut = int( floor( wK.y / 32. ) + .5 ), room = int( wK.z + .5 ), orn = int( floor( wK.w / 32. ) + .5 ); bool on1 = mod( floor( wK.w / 16. ), 2. ) > .5; float s1 = wL.y / 255., s2 = wL.z / 255., sw = wC.a * .6, D = wS.z, sp = wS.w; vec3 wall = wC.rgb * wC.rgb, cs = wD.rgb * wD.rgb, cf = wF.rgb * wF.rgb, cg = wG.rgb * wG.rgb;
  float e0 = wSd( p, hs ); bSn = 0.; wSun = 1.; bA = 1.;
#ifdef W_PLUG
  if ( slIGN( gl_FragCoord.xy ) > smoothstep( 46., 60., dist ) ) discard;
#endif
  if ( shut == 1 && abs( p.x ) > hs.x && abs( p.x ) < hs.x * 2. + .03 && p.y > - hs.y && p.y < hs.y ) { // open shutter lying on the wall
    vec2 q = vec2( abs( p.x ) - hs.x - .015, p.y ); bPaint( N, vec2( q.x + s1 * 3., p.y ), vec4( wG.rgb, 1. ), vec4( 0. ), vec4( 17., 0., wL.y, 0. ), wH, vec2( .625, 0. ) ); float bx = min( q.x, hs.x - q.x ), by = hs.y - abs( p.y ), my = abs( p.y ), fr = min( min( bx, by ), my ); if ( fr > .055 && px < .02 ) { float v = fract( p.y / .045 ); bC *= .45 + .75 * smoothstep( .0, .5, v ); bN = normalize( bN + Y * ( .55 - .9 * v ) ); } else if ( fr > .055 ) bC *= .8; bC *= smoothstep( -.004, .012, bx ) * .6 + .4;
  } else if ( e0 > 0. ) { // the frame around the window
    float e = e0 / max( sw, .01 ); vec4 W = vec4( wC.rgb, 1. ), I0 = vec4( wL.x, 0., wD.a * 255., 0. ); bPaint( N, wP.zw, W, vec4( 0., 0., 0., wG.a ), wG.a > .01 ? vec4( wL.x, 6., I0.z, 0. ) : I0, wH, wSc );
    if ( sur == 1 || sur == 5 ) { // cut stone or stucco, slightly proud of the wall
      vec3 keep = bC, kN = bN; float kR = bR, kA = bA, away = smoothstep( .985, 1., e ); bPaint( N, wP.zw + 7.3, vec4( wD.rgb, 1. ), vec4( 0., 0., 0., wG.a ), vec4( 12., wG.a > .01 ? 6. : 0., I0.z, 0. ), wH, vec2( .83, 0. ) ); vec2 g = vec2( abs( p.x ) - hs.x > abs( p.y ) - hs.y ? sign( p.x ) : 0., 0. ); g.y = g.x == 0. ? sign( p.y ) : 0.; float a = smoothstep( .0, .05, e ) , b = smoothstep( .93, .98, e ), w = smoothstep( .3, .34, e ) - smoothstep( .38, .42, e ); bN = normalize( bN + ( T * g.x + Y * g.y ) * ( b * 1.1 - w * .5 ) ); bC *= 1. - .35 * w; bC = mix( bC, keep * mix( .72, 1., smoothstep( 1., 1.14, e ) ), away ); bN = normalize( mix( bN, kN, away ) ); bR = mix( bR, kR, away ); bA = mix( bA, kA, away ); bM = 0.;
    } else if ( sur == 2 || sur == 6 ) { // sgraffito band, rosettes in the corners
      vec2 a = abs( p ) - hs; bool cor = a.x > 0. && a.y > 0.; vec2 u; if ( cor ) u = vec2( ( .5 + a.x / sw * .5 * 1.0 ) * .0 + a.x / sw, a.y / sw ); float len = a.x > a.y ? p.y + hs.y : p.x + hs.x, tot = a.x > a.y ? wS.y : wS.x, tile = sw * 2., k = max( 1., floor( tot / tile + .5 ) ); u = cor ? u : vec2( len / tot * k, a.x > a.y ? a.x / sw : a.y / sw );
      vec2 uv = cor ? vec2( .25 * float( orn % 4 ) + .25 * u.x, .5 + .125 * float( orn / 4 ) + .125 * u.y ) : vec2( u.x * .25, ( float( orn ) + u.y ) * .0625 ); float w = cor ? texture( tOrn, uv, -.6 ).g : texture( tOrn, uv, -.6 ).r; w = max( w, smoothstep( .90, .93, e ) ); if ( e < .07 ) w = 0.; bC = mix( bC / max( wall, .02 ) * .84, bC / max( wall, .02 ) * cs, w ); bA *= 1. - .1 * w;
    } else if ( sur == 3 ) { bPaint( N, a_swap( p ), vec4( wD.rgb, 1. ), vec4( 0. ), vec4( 4., abs( p.y ) > hs.y ? 16. : 0., wL.y, 0. ), wH, vec2( .4545, 0. ) ); bC *= .55 + .45 * smoothstep( .0, .08, e ) * smoothstep( 1., .92, e );
    } else if ( sur == 4 ) { float ln = smoothstep( .80, .84, e ) - smoothstep( .94, .98, e ); bC = mix( bC / max( wall, .02 ) * cs, bC, smoothstep( .74, .78, e ) ); bC = mix( bC, bC / max( wall, .02 ) * cs * .55, ln ); }
  } else {
    vec2 hi = hs - sp, q = p + sl * D; bool white = sur == 2 || sur == 6; vec3 rev = white ? vec3( .84, .82, .77 ) : sur == 1 || sur == 5 ? cs * .8 : wall * .9;
    float on; vec3 lamp; { float g = room == 1 ? uLit.y : room >= 8 ? uLit.z : room >= 2 && room < 5 ? uLit.w : room == 5 ? 0. : uLit.x; on = on1 ? step( .02, max( uNight, .15 ) ) : smoothstep( s2 - .004, s2 + .004, g ); lamp = room == 1 ? vec3( 1., .62, .30 ) : room >= 8 ? vec3( 1., .80, .56 ) : wLampCol( s1 ); on *= wF.a * 1.275; float v = fract( s1 * 13.7 + s2 * 5.3 ); lamp *= mix( room >= 8 ? .42 : .09, room >= 8 ? .95 : .34 + .95 * v * v, smoothstep( 0., .5, uNight ) ); }
    if ( wSd( q, hi ) > 0. ) { // the reveal
      float a = 0., b = 1.; for ( int i = 0; i < 6; i ++ ) { float m = .5 * ( a + b ); if ( wSd( p + sl * D * m, hs - sp * m ) > 0. ) b = m; else a = m; } float f = .5 * ( a + b ), z = f * D; vec2 c = p + sl * z, h = hs - sp * f; const float d = .004; vec2 g = vec2( wSd( c + vec2( d, 0. ), h ) - wSd( c - vec2( d, 0. ), h ), wSd( c + vec2( 0., d ), h ) - wSd( c - vec2( 0., d ), h ) ); g /= max( length( g ), 1e-4 );
      vec3 nl = normalize( vec3( - g, sp / D + .001 ) ); vec2 nt; float ro, ao, hh; vec3 t = bTex( 1, vec2( z, dot( c, vec2( - g.y, g.x ) ) ) * .31 + s1, nt, ro, ao, hh ); bC = t * rev; bR = .9; bN = normalize( T * nl.x + Y * nl.y + N * nl.z + ( T * nt.x + Y * nt.y ) * .3 ); wSun = L.z > .01 ? 1. - smoothstep( - .008 - .025 * z, .008 + .025 * z, wSd( c + L.xy / L.z * z, hs ) ) : 0.; bA = mix( .95, .42, f ) * ( sp > .05 ? 1. : .9 ); bM = 0.;
      if ( nl.y > .5 ) { float sn = smoothstep( .35, .6, slNoise( vec2( c.x * 5. + s1 * 30., z * 9. ) ) * .5 + ( 1. - f ) * .75 * ( .4 + s2 ) ) * uSnowCover; bC = mix( mix( bC, vec3( .36, .35, .33 ), .4 ), vec3( .88, .905, .94 ), sn ); }
      bE = bC * lamp * on * .16 * f * f;
    } else { // frame and glass
      vec2 cell = wGr.xy; float bar = wBars( p + sl * ( D - .045 ), hi, px ), low = max( bar, wBars( q, hi, px ) ); float ef = - wSd( q, hi ); bool solid = style == 11 || style == 12 || style == 13; if ( style == 6 && q.y < - hi.y + .55 ) solid = true; if ( style == 7 && q.y < - hi.y + .32 ) solid = true;
      wSun = L.z > .01 ? 1. - smoothstep( - .01 - .02 * D, .01 + .02 * D, wSd( p + sl * ( D - .04 ) + L.xy / L.z * ( D - .04 ), hs ) ) : 0.; bA = .55 + .3 * smoothstep( .0, .5, ef );
      if ( solid || shut == 2 ) { // door leaves, panels, louvres
        vec2 nt; float ro, ao, hh; vec3 cc = shut == 2 ? cg : cf; vec2 uv = q * .625 + s1; vec3 t = bTex( 17, style == 12 ? uv.yx : uv, nt, ro, ao, hh ); bC = t * cc; bR = ro; bM = 0.; vec2 o = abs( mod( q + hi + cell * .5, max( cell, .01 ) ) - cell * .5 ); float ln; if ( style == 12 ) ln = o.y; else if ( style == 13 || shut == 2 ) { float v = fract( q.y / .07 ); bC *= .35 + .8 * v; bN = normalize( N + Y * ( .7 - v ) ); ln = 1.; } else { vec2 pn = vec2( abs( abs( q.x ) - hi.x * .5 ), abs( mod( q.y + hi.y, .72 ) - .36 ) ); vec2 pe = vec2( hi.x * .5 - .13, .27 ) - pn; float e = min( pe.x, pe.y ); ln = min( abs( e ), abs( q.x ) + .004 ); bN = normalize( N + ( e > 0. && e < .05 ? ( pe.x < pe.y ? T * sign( abs( q.x ) - hi.x * .5 ) * sign( q.x ) : Y * sign( mod( q.y + hi.y, .72 ) - .36 ) ) * .6 : vec3( 0. ) ) ); } if ( style != 13 && shut != 2 ) { bC *= .4 + .6 * smoothstep( .0, .012 + px, ln ); if ( style == 12 ) bN = N; } bN = normalize( bN + ( T * nt.x + Y * nt.y ) * .4 );
      } else {
        // glass: bent a little, every pane its own way
        vec2 id = floor( ( q + hi ) / max( abs( cell ), .05 ) ); float hp = wH1( id + wL.yz ), hq = wH1( id.yx + wL.zy + 3. ); bN = normalize( N + T * ( hp - .5 ) * .03 + Y * ( hq - .5 ) * .03 + ( T * ( slNoise( q * 3.1 + s1 * 40. ) - .5 ) + Y * ( slNoise( q * 2.7 + s2 * 40. ) - .5 ) ) * .035 );
        vec3 day = ( uSkyAmb * .5 + uSunCol * wSun * max( L.z, 0. ) * .12 ) * mix( 1., .45, uNight ), col = vec3( .02 ), em = vec3( 0. ); float cur = 0.; float sheer = 0.;
        // curtains close behind the glass
        vec2 qc = q + sl * .14; float x = abs( qc.x ) / hi.x, tall = ( hi.y - qc.y ) / ( 2. * hi.y ), k1 = fract( s1 * 7.3 + s2 ), dk = on > .5 && uNight > .5 ? 1. : 0.; vec3 cc = k1 < .5 ? vec3( .80, .77, .70 ) : k1 < .7 ? vec3( .62, .50, .34 ) : k1 < .85 ? vec3( .42, .11, .09 ) : vec3( .32, .38, .30 );
        if ( room < 2 || room == 3 ) { float ty = fract( s1 * 3.7 + .13 ); if ( ty < .42 ) cur = smoothstep( .02, .0, ( .52 + .3 * k1 + .05 * sin( tall * 3. + s2 * 9. ) ) - x ); else if ( ty < .62 ) { cur = 1.; sheer = .62; cc = vec3( .86, .85, .82 ); } else if ( ty < .74 ) { cur = step( tall, .2 + .6 * k1 ); cc = vec3( .74, .70, .62 ); } else if ( ty < .84 ) { cur = step( .5, tall ); sheer = .35; cc = vec3( .88, .87, .84 ); } else if ( ty < .93 ) cur = 1.; }
        float fold = ( fract( s1 * 3.7 + .13 ) >= .62 && fract( s1 * 3.7 + .13 ) < .74 ) ? .9 + .1 * sin( qc.y * 90. ) : .72 + .28 * sin( qc.x * 46. + sin( qc.x * 13. + s2 * 20. ) * 2. + tall );
        if ( px < .05 && cur * ( 1. - sheer ) < .99 ) { // the room
          float wide = room >= 8 ? 4.2 : 1.7 + s1, dep = room >= 8 ? 4.6 : 3. + 2. * s2, fl = min( - wL.w / 50., - hi.y - .02 ), ce = max( fl + ( room >= 8 ? 3.1 : 2.6 ), hi.y + .16 ), ox = room >= 8 ? wP.z - p.x : ( s2 - .5 ) * ( wide - hi.x ); float mx = room >= 8 ? 0. : ox; vec3 o = vec3( q.x + mx, q.y, 0. ); float tx = ( ( r.x > 0. ? wide : - wide ) - o.x ) / ( abs( r.x ) < 1e-4 ? 1e-4 : r.x ), ty = ( ( r.y > 0. ? ce : fl ) - o.y ) / ( abs( r.y ) < 1e-4 ? 1e-4 : r.y ), tz = dep / r.z, t = min( min( tx, ty ), tz ); vec3 h = o + r * t; int lay = room == 0 ? int( mod( floor( s1 * 37. ), 5. ) ) : room == 1 ? 2 : room == 2 ? 6 : room == 3 ? 5 : room == 4 ? 7 : room;
          vec3 wt = mix( vec3( .78, .70, .58 ), vec3( .70, .62, .52 ), s2 ), c; if ( t == tz ) { vec2 uv = vec2( h.x / wide * .5 + .5, ( h.y - fl ) / ( ce - fl ) ); if ( s2 > .5 && room < 8 ) uv.x = 1. - uv.x; vec4 b = texture( tRoom, vec3( uv, float( lay ) ) ); c = b.rgb; em = b.rgb * b.a * lamp * on * 1.8; } else if ( t == ty ) c = r.y > 0. ? vec3( .74, .71, .66 ) : mix( vec3( .20, .12, .07 ), vec3( .30, .20, .13 ), s1 ); else { vec4 b = texture( tRoom, vec3( fract( h.z / dep ), ( h.y - fl ) / ( ce - fl ), float( lay ) ), 3. ); c = mix( wt, b.rgb, .5 ); }
          vec3 lp = vec3( ( s1 - .5 ) * wide * .7, ce - .45, dep * .48 ), dl = h - lp; float fall = .22 + 1.5 / ( 1. + dot( dl, dl ) * .55 ); vec3 cr = c * ( lamp * on * fall * .62 + day * exp( - h.z * .75 ) * ( room >= 8 ? .5 : .32 ) ); vec3 ol = lp - o; float al = dot( ol, r ), dd = dot( ol, ol ) - al * al; if ( al < t && room != 4 ) cr += lamp * on * ( .010 / ( dd + .006 ) + smoothstep( .03, .012, dd ) * 2.2 ) * ( room >= 8 ? .4 : 1. );
          if ( room >= 8 || room == 2 ) { vec2 qd = o.xy + sl * .75; float vy = ( qd.y - fl ) / 2.5; if ( vy > 0. && vy < 1. && abs( qd.x ) < wide ) { vec4 b = texture( tRoom, vec3( qd.x / 2.5 + s1, vy, room == 2 ? 24. : 8. + float( room ) ) ); vec3 c2 = b.rgb * ( lamp * on * ( .5 + .6 * vy ) * .8 + day * .5 ); cr = mix( cr, c2, smoothstep( .35, .65, b.a ) ); if ( b.a > .5 ) em = vec3( 0. ); } }
          em += cr;
        } else em += lamp * on * vec3( .52, .46, .38 ) * ( .55 + .5 * s1 ) + day * .03;
        vec3 cl = cc * fold * ( lamp * on * ( .34 + .25 * smoothstep( 1.2, 0., abs( tall - .35 ) ) ) + day * ( .32 + .3 * wSun ) ); em = mix( em, cl, cur * ( 1. - sheer ) );
        float m = bar; vec3 fc = cf; vec2 nt; float ro, ao, hh; vec3 t2 = bTex( 17, q * .625 + s1, nt, ro, ao, hh ); fc *= t2 * 1.1; float ed = low - bar; bC = mix( vec3( .006 ), fc, m ); bC = mix( bC, fc * .45, ed ); em *= ( 1. - low ) * .92; bR = mix( .05, .55, low ); bM = 0.; wGl = 1. - low; bE = em; if ( m > .5 ) bN = N; bA = mix( bA, .92, wGl );
      }
    }
  }
  diffuseColor.rgb = bC;
}
`.replace('a_swap( p )', 'p.yx');

export function windowMaterial(plug = false) {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff }), {
    key: 'house-window' + (plug ? '-plug' : ''), defines: { SL_SNOW: 'bSn', SL_SKYVIS: 'bA', SL_VIS: '( slSunVis( vSLWorld, normalize( vBN ) ) * wSun )', ...(plug ? { W_PLUG: 1 } : {}) }, uniforms: { ...tex(), tRoom: BU.tRoom, uLit: BU.uLit },
    vertexPars: LAYER + `const vec4 W_ST[${STYLE.length}] = vec4[${STYLE.length}]( ${STYLE.map((s) => `vec4( ${s.map((v) => v.toFixed(4)).join(', ')} )`).join(', ')} );
      attribute vec4 aP; attribute vec4 aS; attribute vec4 aK; attribute vec4 aL; attribute vec4 aC; attribute vec4 aD; attribute vec4 aF; attribute vec4 aG; attribute vec2 aH; varying vec3 vBN; varying vec4 wP; varying vec2 wH; flat varying vec4 wS; flat varying vec4 wK; flat varying vec4 wL; flat varying vec4 wC; flat varying vec4 wD; flat varying vec4 wF; flat varying vec4 wG; flat varying vec4 wGr; flat varying vec2 wSc;`,
    vertex: { begin_vertex: /* glsl */`vBN = normal; wP = aP; wH = aH * .01; wS = aS * .001; wK = aK; wL = aL; wC = aC; wD = aD; wF = aF; wG = aG; { int l = int( aL.x + .5 ); wSc = vec2( B_SC[ l ], B_ME[ l ] ); vec4 g = W_ST[ int( aK.x + .5 ) ]; vec2 z = wS.xy - 2. * wS.w; wGr = vec4( g.x < 0. ? z.x / max( 1., floor( z.x / - g.x + .5 ) ) : z.x / g.x, g.y < 0. ? z.y / max( 1., floor( z.y / - g.y + .5 ) ) : g.y < 1. ? - g.y : z.y / g.y, g.zw ); }` },
    fragmentPars: SURF + WPARS, fragment: { map_fragment: WMAIN, ...OUT, lights_physical_fragment: 'material.specularColorBlended = mix( material.specularColorBlended, vec3( mix( .2, .11, uNight ) ), wGl ); material.specularColor = material.specularColorBlended;' },
  });
}

/** Real panes of the rooms one can walk into. */
export function glassMaterial() { return patchMaterial(new THREE.MeshStandardMaterial({ color: 0x0a0d0e, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false }), { key: 'house-glass', fragment: { lights_physical_fragment: 'material.specularColorBlended = vec3( .09 ); material.specularColor = vec3( .09 );', opaque_fragment: '{ float sp = max( max( reflectedLight.directSpecular.r + reflectedLight.indirectSpecular.r, reflectedLight.directSpecular.g + reflectedLight.indirectSpecular.g ), reflectedLight.directSpecular.b + reflectedLight.indirectSpecular.b ); gl_FragColor.a = clamp( .10 + sp * .7, .1, .92 ); gl_FragColor.rgb = outgoingLight / gl_FragColor.a * .9; }' } }); }

// ---- snow -------------------------------------------------------------------------------------------------------------------
export function snowMaterial() {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }), {
    key: 'house-snow', vertexPars: 'attribute vec4 aE; varying vec4 vE; varying vec3 vBN;', vertex: { begin_vertex: 'vE = aE; vBN = normal;' }, defines: { SL_SKYVIS: 'bA' },
    fragmentPars: /* glsl */`varying vec4 vE; varying vec3 vBN; float bA = 1.; vec3 bN = vec3( 0., 1., 0. ); float bD = 0.;
      vec3 bH3( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yxz + 33.33 ); return fract( ( q.xxy + q.yzz ) * q.zyx ); }
      float bSpark( vec2 p, float dist, vec3 n, vec3 h ) { float px = max( dist, 1.5 ) * .00125, s = .006 * exp2( floor( log2( px / .006 ) + .5 ) ); vec2 c = p / s, g = floor( c ); vec3 r = bH3( g ), m = normalize( n + ( r - .5 ) * vec3( 1.5, .5, 1.5 ) ); return smoothstep( .9986, .9999, max( dot( m, h ), 0. ) ) * smoothstep( .5, .1, length( fract( c ) - .5 ) ); }`,
    fragment: { map_fragment: /* glsl */`{ vec3 N = normalize( vBN ), w = vSLWorld; bD = distance( w, cameraPosition ); float a = slNoise( w.xz * .7 + w.y * .4 ), b = slNoise( w.xz * 3.1 + w.y * 2.7 ), nr = 1. - smoothstep( 25., 70., bD ); vec3 g = vec3( slNoise( w.xz * 2.3 + w.y * 3. + 7. ) - .5, 0., slNoise( w.zx * 2.3 - w.y * 3. ) - .5 ) * .16; if ( nr > 0. ) { g += vec3( slNoise( w.xz * 11. + w.y * 13. ) - .5, slNoise( w.xz * 9. + w.y * 17. ) - .5, slNoise( w.zx * 11. - w.y * 12. ) - .5 ) * .2 * nr; g += vec3( slNoise( w.xz * 47. + w.y * 51. ) - .5, slNoise( w.zy * 43. + w.x * 31. ) - .5, slNoise( w.zx * 47. - w.y * 49. ) - .5 ) * .16 * nr; } bN = normalize( N + g ); diffuseColor.rgb = mix( vec3( .875, .905, .945 ), vec3( .905, .92, .94 ), a ) * ( .97 + .04 * b ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .80, .87, .93 ), vE.x * .35 ); bA = mix( 1., .72, smoothstep( .75, 1., vE.x ) * step( N.y, .3 ) ); }`,
      normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( bN, 0. ) ).xyz );',
      lights_fragment_end: /* glsl */`{ float nl = dot( bN, uSunDir ), wr = clamp( ( nl + .3 ) / 1.3, 0., 1. ) - clamp( nl, 0., 1. ); reflectedLight.directDiffuse += uSunCol * slVis * wr * vec3( .42, .56, .78 ) * diffuseColor.rgb * .2; reflectedLight.directDiffuse += uSunCol * slVis * vE.x * .06 * vec3( .6, .8, 1. ) * clamp( .5 - nl, 0., 1. ); if ( bD < 45. && slVis > .02 ) { vec3 hv = normalize( normalize( cameraPosition - vSLWorld ) + uSunDir ); reflectedLight.directSpecular += uSunCol * slVis * bSpark( vSLWorld.xz + vSLWorld.y * .37, bD, normalize( vBN ), hv ) * 3. * ( 1. - smoothstep( 20., 45., bD ) ); } }` },
  });
}

// ---- small parts: one instanced draw for everything, geometry read from a texture ----------------------------------------------
const PVERT = /* glsl */`
uniform highp usampler2D tPart; uniform vec4 uWindB; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
vec3 pCol( float f ) { return vec3( floor( f / 65536. ), mod( floor( f / 256. ), 256. ), mod( f, 256. ) ) / 255.; }
vec3 pP, pN; vec2 pUv; vec4 pC, pK; float pFade; // position, normal, uv, colour + tint mode, layer kind glow bend
void pFetch( int vi ) { int t = ( int( iB.w + .5 ) * 96 + vi ) * 2, w = 1024; uvec4 a = texelFetch( tPart, ivec2( t % w, t / w ), 0 ), b = texelFetch( tPart, ivec2( ( t + 1 ) % w, ( t + 1 ) / w ), 0 ); pP = uintBitsToFloat( a.xyz ); vec2 o = unpackSnorm2x16( a.w ); pN = vec3( o, 1. - abs( o.x ) - abs( o.y ) ); if ( pN.z < 0. ) pN.xy = ( 1. - abs( pN.yx ) ) * vec2( pN.x < 0. ? -1. : 1., pN.y < 0. ? -1. : 1. ); pN = normalize( pN ); pUv = unpackHalf2x16( b.x ); pC = vec4( float( b.y >> 24 ), float( ( b.y >> 16 ) & 255u ), float( ( b.y >> 8 ) & 255u ), float( b.y & 255u ) ); pK = vec4( float( b.z >> 24 ), float( ( b.z >> 16 ) & 255u ), float( ( b.z >> 8 ) & 255u ), float( b.z & 255u ) ); }
void pPlace() {
  vec3 p = pP * iB.xyz, n = pN / iB.xyz; float bend = pK.w / 255.;
  if ( bend > 0. ) { float t = uTime * ( 3.2 + uWindB.z * 1.6 ) + iD.w * 6.28, k = bend * ( .35 + uWindB.z * .5 ), a = t - pP.x * 3.1 + pP.y * .9; p.z += k * ( .16 * sin( a ) + .06 * sin( a * 2.3 + 1. ) ); n = normalize( n + vec3( 1., 0., 0. ) * k * .5 * cos( a ) * sign( n.z + 1e-5 ) ); }
  float c = cos( iD.x ), s = sin( iD.x ); p.yz = vec2( c * p.y - s * p.z, s * p.y + c * p.z ); n.yz = vec2( c * n.y - s * n.z, s * n.y + c * n.z ); c = cos( iD.y ); s = sin( iD.y ); p.xy = vec2( c * p.x - s * p.y, s * p.x + c * p.y ); n.xy = vec2( c * n.x - s * n.y, s * n.x + c * n.y ); c = cos( iA.w ); s = sin( iA.w ); p.xz = vec2( c * p.x + s * p.z, c * p.z - s * p.x ); n.xz = vec2( c * n.x + s * n.z, c * n.z - s * n.x ); pP = p + iA.xyz; pN = normalize( n );
}
`;
export function partMaterial(tPart) {
  return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff }), {
    key: 'house-part', defines: { SL_SNOW: 'bSn', SL_SKYVIS: 'bA' }, uniforms: { ...tex(), tPart: { value: tPart }, uWindB: BU.uWindB },
    vertexPars: LAYER + 'uniform float uTime;\n' + PVERT + 'varying vec3 vBN; varying vec4 vBU; flat varying vec4 vBC; flat varying vec4 vBD; flat varying vec4 vBI; flat varying vec2 vBS; varying float vPF;',
    replaceVertex: { beginnormal_vertex: 'pFetch( int( position.x + .5 ) ); { vec2 q = pUv; float k = pK.y, md = pC.a, ns = 0.; int l = int( pK.x + .5 ); if ( md >= 8. ) { md -= 8.; ns = 1.; } if ( md >= 4. ) { md -= 4.; vec3 sp = pP * iB.xyz, an = abs( pN ); q = ( an.y > max( an.x, an.z ) ? sp.xz : an.x > an.z ? sp.zy : sp.xy ) + iD.w * 3.; } if ( k == 2. || k == 18. ) { float r = floor( iD.z / 4096. ); vec2 a = vec2( mod( r, 64. ), floor( r / 64. ) ) / 64.; float z = mod( iD.z, 4096. ); vec2 e = vec2( floor( z / 64. ) + 1., mod( z, 64. ) + 1. ) / 64.; q = a + q * e; } vBU = vec4( q, 9., 9. ); vec3 c1 = pCol( iC.x ), c2 = pCol( iC.y ), c0 = pC.rgb / 255.; vBC = vec4( md < .5 ? c0 : md < 1.5 ? c0 * c1 : c0 * c2, 1. ); vBD = vec4( md > 1.5 ? c1 : c2, pK.z / 255. ); vBI = vec4( float( l ), k, floor( iD.w * 255. ), ns ); vBS = l < ' + n + ' ? vec2( B_SC[ l ], B_ME[ l ] ) : vec2( 1., 0. ); } pPlace(); vec3 objectNormal = pN;', begin_vertex: 'vec3 transformed = pP; vBN = pN; { float d = distance( iA.xyz, cameraPosition ); vPF = 1. - smoothstep( iC.w * .82, iC.w, d ); if ( iC.z > 0. ) vPF = d < iC.z ? smoothstep( iC.z * .82, iC.z, d ) - 1.001 : vPF; if ( vPF == 0. || vPF <= -1. ) transformed = vec3( 0. / 0. ); }' },
    fragmentPars: 'varying vec3 vBN; varying vec4 vBU; flat varying vec4 vBC; flat varying vec4 vBD; flat varying vec4 vBI; flat varying vec2 vBS; varying float vPF;\n' + SURF,
    fragment: { map_fragment: /* glsl */`{ float ig = slIGN( gl_FragCoord.xy ); if ( vPF < 0. ? 1. - ig > vPF + 1. : ig >= vPF ) discard; vec4 I = vBI; if ( I.y == 18. ) { if ( texture( tSign, vBU.xy, -.7 ).r < .35 + .3 * ig ) discard; bC = vBD.rgb * vBD.rgb; bPaint( normalize( vBN ), vSLWorld.xy, vec4( vBD.a > .01 ? vBD.rgb : vBC.rgb, 1. ), vec4( 0. ), vec4( 16., 0., 0., 0. ), vec2( 9. ), vec2( .8, 0. ) ); bE = vBC.rgb * vBC.rgb * vBD.a * uGlow.z * 3.; } else if ( I.y == 19. ) { vec2 q = fract( vBU.xy ); float w = max( fwidth( vBU.x ) * .5, .02 ), a = clamp( .16 / w, .0, 1. ) * step( abs( q.x - .5 ), max( .08, w ) ); if ( a < ig ) discard; bPaint( normalize( vBN ), vBU.xy, vBC, vBD, vec4( 16., 0., 0., 0. ), vec2( 9. ), vec2( .8, .6 ) ); } else { bPaint( normalize( vBN ), vBU.xy, vBC, vBD, I, vBU.zw, vBS ); if ( I.w > .5 ) bSn = 0.; } diffuseColor.rgb = bC; }`, ...OUT },
  });
}
export function partDepthMaterial(tPart) {
  return new THREE.ShaderMaterial({ defines: { SL_NO_ATMOS: 1 }, side: THREE.DoubleSide, uniforms: { tPart: { value: tPart }, uWindB: BU.uWindB, uTime: U.uTime }, vertexShader: 'uniform float uTime;\n' + PVERT + 'void main() { pFetch( int( position.x + .5 ) ); pPlace(); gl_Position = projectionMatrix * viewMatrix * vec4( pP, 1. ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 1. ); }' });
}
