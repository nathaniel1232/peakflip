// Materials of everything between the houses. Four programs in all: ground, solid things, wires, glow.
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';

/** Ground surface types, one per ribbon. */
export const TY = { ASPHALT: 0, SETTS: 1, SLABS: 2, TRODDEN: 3, KERB: 4, BANK: 5, PATH: 6, PAINT: 7, BALLAST: 8, RINK: 9, TRACK: 10, FRESH: 11 };
/** Shared street uniforms: wet = melt water on dark surfaces, far = where the road meshes hand over to the painted terrain. */
export const SU = { tS: { value: null }, tN: { value: null }, tAtlas: { value: null }, uWet: { value: 0.6 }, uFresh: { value: 0 }, uFar: { value: new THREE.Vector2(420, 520) }, uLampK: { value: 0 }, uFlick: { value: 0 }, uPixel: { value: 0.0016 }, uWind: { value: new THREE.Vector2(1, 0.3) } };

/** Noise from a texture: tF soft clouds (three fields), tV single bumps. Same look as slFbm and slNoise. */
const LOOKUP = 'uniform sampler2D tN; vec3 tF( vec2 p ) { return texture( tN, p / 32. ).rgb; } float tV( vec2 p ) { return texture( tN, p / 64. ).a; }\n';
const SPARK = LOOKUP + /* glsl */`
vec3 sHash3( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yxz + 33.33 ); return fract( ( q.xxy + q.yzz ) * q.zyx ); }
float sSparkle( vec2 p, float dist, vec3 n, vec3 h ) { float px = max( dist, 1.5 ) * .00125, l = log2( px / .006 ), lv = floor( l ), k = 0.; for ( int i = 0; i < 2; i ++ ) { float s = .006 * exp2( lv + float( i ) ); vec2 c = p / s, g = floor( c ); vec3 r = sHash3( g ); vec3 m = normalize( n + ( r - .5 ) * vec3( 1.5, .5, 1.5 ) ); float d = max( dot( m, h ), 0. ), w = i == 0 ? 1. - fract( l ) : fract( l ); k += w * smoothstep( .9986, .9999, d ) * smoothstep( .5, .1, length( fract( c ) - .5 ) ); } return k; }
`;
/** Light carried sideways through snow and glitter: same recipe as the terrain, so drifts and banks belong to it. */
const SNOWLIGHT = /* glsl */`
{ if ( gSnow > .02 ) { float nl = dot( gN, uSunDir ), wr = clamp( ( nl + .3 ) / 1.3, 0., 1. ) - clamp( nl, 0., 1. ); reflectedLight.directDiffuse += uSunCol * slVis * wr * vec3( .42, .56, .78 ) * diffuseColor.rgb * gSnow * .16;
  float dS = distance( vSLWorld, cameraPosition ); if ( dS < 60. && gSnow > .4 && slVis > .02 ) reflectedLight.directSpecular += uSunCol * slVis * sSparkle( vSLWorld.xz + vSLWorld.y * .37, dS, gN, normalize( normalize( cameraPosition - vSLWorld ) + uSunDir ) ) * 3. * gSnow * ( 1. - smoothstep( 25., 60., dS ) ); }
  // street lamps mirrored in water and ice: look up the light pool the mirrored ray would meet at lamp height
  if ( gGlaze > .02 && uLampOn > .01 ) { vec3 V = normalize( vSLWorld - cameraPosition ), R = reflect( V, normalize( mix( vec3( 0., 1., 0. ), gN, .55 ) ) ); float fr = .03 + .97 * pow( 1. - max( - V.y, 0. ), 5. ); vec3 s = vec3( 0. ); for ( int i = 0; i < 3; i ++ ) { float h = 2.6 + float( i ) * 1.1; vec2 q = vSLWorld.xz + R.xz / max( R.y, .05 ) * h, uv = ( q - uLampRect.xy ) * uLampRect.zw; if ( uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1. ) { vec3 l = textureLod( uLampMap, uv, 0. ).rgb; s += l * smoothstep( .5, 3.2, l.r + l.g ); } } reflectedLight.directSpecular += s * fr * gGlaze * uLampOn * 1.1; }
}`;

const GROUND_V = /* glsl */`
attribute vec2 aG; attribute vec4 aS; attribute vec4 aN; varying vec3 vN; varying vec2 vG; varying vec4 vS; flat varying float vTy;`;
const GROUND_P = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tS; uniform float uWet; uniform float uFresh; uniform vec2 uFar; varying vec3 vN; varying vec2 vG; varying vec4 vS; flat varying float vTy;
vec3 gN = vec3( 0., 1., 0. ); float gRough = .9, gSnow = 0., gGlaze = 0., gSky = 1.;
${SPARK}
vec4 sT( float layer, vec2 m, float size ) { return texture( tS, vec3( m / size, layer ) ); }
float gBox( float x, float a, float b, float w ) { return smoothstep( a - w, a + w, x ) - smoothstep( b - w, b + w, x ); }
/** Snow and water on a carriageway. x: snow (above .5 it covers), y: wheel track, z: water, w: near the edge */
vec4 gRoad( float L, float lat, float al, float jn, float hw, float nL, float nM, float cv ) {
  float lane = hw * .48, on = 1. - jn, nH = tF( vec2( al * .024 + hw * 7.3, lat * .14 + 3. ) ).b, nW = mix( tF( vec2( al * .058 + hw * 3.7, lat * .62 ) ).r, nL, jn ), wt = min( abs( L - lane + .74 ), abs( L - lane - .74 ) ) + ( nM - .5 ) * .42 + ( nH - .5 ) * .5;
  float track = ( 1. - smoothstep( .26, .66, wt ) ) * on, edge = smoothstep( hw - 1.05, hw + .05, L + ( nM - .5 ) * 1.1 + ( nH - .5 ) * .7 ), mid = ( 1. - smoothstep( .12, .62, L + ( nM - .5 ) * .5 ) ) * on, crown = ( 1. - smoothstep( .08, .5, abs( L - lane ) + ( nM - .5 ) * .5 ) ) * on;
  float s = edge * .95 + crown * .27 + mid * .24 + ( mix( nH, nL, jn ) - .5 ) * 1.0 + ( nL - .5 ) * .62 + ( nM - .5 ) * .35 - track * ( .55 - uFresh * .3 ) + .16 + jn * .14 + cv + uFresh * .75, wet = clamp( ( track * .5 + smoothstep( .57, .36, nW ) * .75 + jn * .15 ) * uWet * 1.5, 0., 1. ); return vec4( s, track, wet, edge );
}
`;
const GROUND_F = /* glsl */`
{
  vec3 wp = vSLWorld; vec2 xz = wp.xz; float dist = distance( wp, cameraPosition ), ig = slIGN( gl_FragCoord.xy ), lat = vG.x, al = vG.y, jn = vS.x, hw = vS.y, ex = vS.z, L = abs( lat ); int ty = int( vTy + .5 );
  if ( ty != 11 && dist > uFar.x && ig < smoothstep( uFar.x, uFar.y, dist ) ) discard;
  // footpaths have no border: they run out into the snow beside them
  if ( ( ty == 3 || ty == 6 || ty == 9 || ty == 10 ) && ex > .5 ) { float w = hw > 20. ? 3.6 : .4, m = ( hw > 20. ? lat : min( lat, hw - lat ) ) + ( tV( xz * 3.7 ) - .5 ) * w * .8 + ( tV( xz * 11. ) - .5 ) * w * .4; if ( smoothstep( .0, w, m ) * ( 1. - jn ) < ig ) discard; }
  vec3 N0 = normalize( vN ); float nL = tF( xz * .31 ).r, nM = tF( xz * 1.43 + 9. ).g, nS = tV( xz * 8.3 ), nr = 1. - smoothstep( 25., 90., dist );
  vec2 nx = vec2( 0. ); vec3 n3 = vec3( 0. ), col = vec3( .5 ); float cov = 0.; const vec3 SNOW = vec3( .875, .9, .94 );
  if ( ty == 0 || ty == 1 ) {
    vec4 rd = gRoad( L, lat, al, jn, hw, nL, nM, vS.w ); float s = rd.x, track = rd.y, wet = rd.z, edge = rd.w; cov = s;
    if ( ty == 0 ) {
      vec4 a = sT( 0., xz, 2.4 ); float tone = mix( .5, a.w, nr ); vec3 dry = mix( vec3( .072, .073, .077 ), vec3( .165, .165, .168 ), tone * .75 + nL * .3 );
      // mended places: rectangles of newer asphalt with sealed edges
      if ( jn < .5 ) { vec2 c = vec2( floor( al / 7.3 ), floor( lat / hw * 1.5 + 1.5 ) ); float h = slHash( c + floor( hw * 71. ) ); if ( h < .13 ) { vec2 f = vec2( fract( al / 7.3 ) * 7.3, ( fract( lat / hw * 1.5 + 1.5 ) ) * hw / 1.5 ), w = vec2( 7.3, hw / 1.5 ), i = .35 + vec2( slHash( c + 3. ), slHash( c + 9. ) ) * vec2( 1.8, .35 ); vec2 d = min( f - i, w - i - f ); float m = min( d.x, d.y ), k = smoothstep( -.01, .015, m ); dry = mix( dry, vec3( .05, .051, .054 ) * ( .7 + .6 * tone ), k * .8 ); dry *= 1. - .7 * ( 1. - smoothstep( .01, .035, abs( m ) ) ); s -= k * .05; } }
      // salt bloom where it dried
      float salt = smoothstep( .5, .78, tF( xz * vec2( .55, .47 ) + 31. ).b + ( a.w - .5 ) * .25 ) * ( 1. - wet ); dry = mix( dry, vec3( .30, .305, .315 ), salt * .62 );
      // lane paint
      float ln = 0.; if ( hw > 3.3 && jn < .4 ) { float w = max( .06, dist * .0011 ), k = ( 1. - smoothstep( w, w * 1.6, L ) ) * step( fract( al / 7.5 ), .4 ); if ( ex > .5 ) k = max( k, 1. - smoothstep( w, w * 1.6, abs( L - hw + .32 ) ) ); ln = k * smoothstep( .25, .5, nS * .4 + nM * .6 + ( a.z - .4 ) * .3 ) * .86 * ( 1. - jn * 2.5 ); } dry = mix( dry, vec3( .62 ), ln );
      col = mix( dry, dry * .36, wet ); gRough = mix( .86, mix( .36, .15, smoothstep( .55, 1., wet ) ), wet ); gRough += ( a.z - .5 ) * .16; nx = ( a.xy * 2. - 1. ) * mix( .9, .3, wet ) * nr; gGlaze = wet * .85;
      float k = smoothstep( .42, .60, s + ( .55 - a.z ) * .34 * nr + ( nS - .5 ) * .22 ), ring = k * ( 1. - k ) * 4.;
      vec4 t = sT( 3., xz * vec2( 1., 1. ), 3. ); vec3 sc = mix( vec3( .60, .615, .64 ), vec3( .82, .845, .885 ), clamp( edge * .8 + ( s - .55 ) * .9, 0., 1. ) ); sc *= .86 + .26 * t.z; sc = mix( sc, vec3( .33, .31, .29 ), .5 * smoothstep( .62, .3, s ) * ( .5 + nM ) ); sc = mix( sc, sc * vec3( .74, .71, .68 ), track * .55 );
      col = mix( col, col * .6 + vec3( .02, .028, .034 ), ring * .7 ); gRough = mix( mix( gRough, .14, ring * .8 ), mix( .78, .58, track ), k ); col = mix( col, sc, k ); nx = mix( nx, ( t.xy * 2. - 1. ) * .8 * nr, k ); gGlaze = max( gGlaze * ( 1. - k ), ring * .9 * uWet ); gSnow = k * .75;
    } else {
      vec4 a = sT( 1., xz, 2.4 ); float g = mix( .5, a.w, nr ), jo = 1. - smoothstep( .3, .55, a.z ); vec3 st = mix( vec3( .135, .13, .13 ), vec3( .40, .385, .375 ), g ); st = mix( st, st * vec3( 1.08, .97, .92 ), smoothstep( .45, .7, slNoise( xz * .9 + a.w * 3. ) ) );
      float w2 = clamp( wet * .8 + smoothstep( .6, .4, nM ) * .3 * uWet, 0., 1. ); col = mix( st, st * .5, w2 ); gRough = mix( .72, .26, w2 ) + ( .7 - a.z ) * .3; nx = ( a.xy * 2. - 1. ) * mix( .35, 1.15, nr ); gGlaze = w2 * .7 * ( 1. - jo );
      s = s * .9 - .05; float k = smoothstep( .40, .62, s + ( .62 - a.z ) * mix( .4, 1.15, nr ) * .62 + ( nS - .5 ) * .16 ); vec4 t = sT( 3., xz, 3. ); vec3 sc = mix( vec3( .56, .565, .575 ), vec3( .82, .84, .87 ), clamp( edge + ( s - .5 ) * 1.3, 0., 1. ) ) * ( .84 + .28 * t.z ); sc = mix( sc, vec3( .36, .33, .30 ), jo * .35 * ( 1. - edge ) ); float dp = smoothstep( .85, 1.35, s ); sc = mix( sc, SNOW * ( .95 + .07 * nL ), dp );
      col = mix( col, sc, k ); gRough = mix( gRough, .74, k ); nx = mix( nx, ( ( t.xy * 2. - 1. ) * .8 * nr + nx * .35 ) * ( 1. - dp ), k ); gGlaze *= 1. - k; gSnow = k * ( .7 + .3 * dp );
    }
  } else if ( ty == 2 ) {
    vec4 a = sT( 2., xz, 3.2 ); float g = mix( .5, a.w, nr ), jo = 1. - smoothstep( .35, .6, a.z ), ed = 1. - smoothstep( .1, .75, min( lat, hw - lat ) + ( nM - .5 ) * .8 ); vec3 st = mix( vec3( .20, .195, .19 ), vec3( .47, .455, .44 ), g ); float w2 = smoothstep( .58, .38, nL ) * uWet; col = mix( st, st * .56, w2 ); gRough = mix( .7, .3, w2 ); nx = ( a.xy * 2. - 1. ) * .8 * nr; gGlaze = w2 * .6;
    float s = ed * .62 + ( nL - .5 ) * 1.1 + ( nM - .5 ) * .5 + .24 + vS.w + uFresh * .7, k = smoothstep( .42, .62, s + jo * .5 * nr + ( nS - .5 ) * .2 ); vec4 t = sT( 3., xz, 3. ); vec3 sc = mix( vec3( .60, .605, .615 ), SNOW * .95, clamp( ed + ( s - .5 ) * 1.2, 0., 1. ) ) * ( .84 + .28 * t.z ); sc = mix( sc, sc * vec3( .62, .58, .54 ), ( 1. - smoothstep( .1, .3, t.w ) ) * nr ); col = mix( col, sc, k ); gRough = mix( gRough, .78, k ); nx = mix( nx, ( t.xy * 2. - 1. ) * nr, k ); gGlaze *= 1. - k; gSnow = k * .8;
  } else if ( ty == 3 || ty == 6 ) {
    // trodden snow with grit; the pavement shows through where many feet pass
    vec4 t = sT( 3., xz, 3. ), t2 = sT( 3., xz.yx * .71 + 4., 3. ); float h = mix( .6, min( t.z, t2.z + .12 ), nr ), gr = ( 1. - smoothstep( .1, .3, t.w ) ) * nr, ed = 1. - smoothstep( .1, .8, min( lat, hw - lat ) + ( nM - .5 ) * .7 ); float path = ty == 6 ? 1. : 0.;
    vec3 sc = mix( mix( vec3( .62, .625, .635 ), vec3( .60, .62, .655 ), path ), SNOW, clamp( ed * ( .9 - .1 * path ) + ( nL - .5 ) * ( .8 - .35 * path ) + uFresh * .6, 0., 1. ) ) * ( .66 - .12 * path + ( .5 + .16 * path ) * h ); sc = mix( sc, vec3( .17, .15, .13 ), gr * mix( .85, .4, path ) ); sc = mix( sc, sc * vec3( .82, .78, .72 ), smoothstep( .5, .8, nM ) * .5 * ( 1. - path ) );
    nx = ( mix( t.xy, t2.yx, .4 ) * 2. - 1. ) * .85 * nr; gRough = .8; gSnow = .85; float ic = smoothstep( .62, .74, tF( xz * .8 + 21. ).b ) * ( 1. - ed ) * ( 1. - path * .6 ); sc = mix( sc, sc * vec3( .66, .73, .80 ), ic * .75 ); gRough = mix( gRough, .2, ic ); nx *= 1. - ic * .6; gGlaze = ic * .6; col = sc;
    if ( ty == 3 ) { vec4 a = sT( 0., xz, 2.4 ); float k = smoothstep( .57, .70, nL * .55 + nM * .4 + ( .5 - h ) * .35 - ed * .4 + .06 - uFresh * .4 ); vec3 as = mix( vec3( .075 ), vec3( .16 ), a.w ) * mix( 1., .5, uWet ); col = mix( col, as, k ); gRough = mix( gRough, mix( .8, .3, uWet ), k ); gSnow *= 1. - k; nx = mix( nx, ( a.xy * 2. - 1. ) * nr, k ); gGlaze = mix( gGlaze, uWet * .6, k ); }
  } else if ( ty == 4 ) {
    vec4 a = sT( 7., vec2( al, lat * 3. ), 3. ); float jo = 1. - smoothstep( .006, .016, abs( fract( al + .5 ) - .5 ) * ( 1. ) ); float id = slHash( vec2( floor( al ), 5. ) ); col = mix( vec3( .27, .262, .255 ), vec3( .44, .43, .42 ), a.w * .7 + id * .4 ); col *= 1. - jo * .7 * nr; gRough = .7; nx = ( a.xy * 2. - 1. ) * .5 * nr; float k = smoothstep( .5, .68, nM * .8 + nS * .25 + .02 + vS.w ) * smoothstep( .3, .8, N0.y ); col = mix( col, vec3( .72, .735, .76 ), k ); gSnow = k * .7;
  } else if ( ty == 5 ) {
    // ploughed snow: lumps, a dirty crust on the road side, clean inside
    // the pattern is laid on from three sides, chosen per pixel by the slope (settles over the frames)
    vec3 dx = dFdx( wp ), dy = dFdy( wp ), wa = pow( abs( N0 ), vec3( 3. ) ); wa /= wa.x + wa.y + wa.z; float pk = fract( ig * 1.618 + .37 ), ds = ex; // ds: 1 at the road side, 0 at the back
    vec2 m, gx, gy; int ax = pk < wa.y ? 1 : pk < wa.y + wa.x ? 0 : 2; if ( ax == 1 ) { m = wp.xz; gx = dx.xz; gy = dy.xz; } else if ( ax == 0 ) { m = wp.zy; gx = dx.zy; gy = dy.zy; } else { m = wp.xy; gx = dx.xy; gy = dy.xy; }
    vec4 t = textureGrad( tS, vec3( m / 1.7, 4. ), gx / 1.7, gy / 1.7 ), t2 = textureGrad( tS, vec3( m.yx / 4.6 + .4, 4. ), gx.yx / 4.6, gy.yx / 4.6 ); vec2 tn = ( t.xy * 2. - 1. ) * .95 * nr + ( t2.yx * 2. - 1. ) * .8; n3 = ax == 1 ? vec3( tn.x, 0., tn.y ) : ax == 0 ? vec3( 0., tn.y, tn.x ) : vec3( tn, 0. );
    float d = smoothstep( .50, .92, ds * .62 + nM * .5 + ( .5 - t.z ) * .3 ), sp = smoothstep( .80, .9, tV( m * 34. ) ) * smoothstep( .2, .7, ds + nM * .4 ); col = SNOW * ( .80 + .15 * t.z + .1 * t2.z ); col = mix( col, vec3( .46, .42, .375 ), d * .72 ); col = mix( col, vec3( .13, .115, .10 ), sp * .5 * nr ); gRough = .86; gSnow = 1. - d * .6; gSky = .72 + .28 * t.z;
  } else if ( ty == 7 ) {
    // hw > 1.9: a whole crossing, stripes half a metre wide; worn by tyres, covered where the snow lies on the road
    vec4 a = sT( 0., xz, 2.4 ); float wear = nS * .34 + nM * .5 + tV( xz * 41. ) * .2 + ( a.z - .5 ) * .34, lim = .31, wt = uWet * .4; if ( hw > 1.9 ) { float w = max( .012, dist * .0012 ), q = smoothstep( .25 + w, .25 - w, abs( fract( lat + .5 ) - .5 ) ); if ( q < .1 + ig * .8 ) discard; vec4 rd = gRoad( L, lat, al, ex, hw, nL, nM, vS.w ); if ( rd.x + ( .55 - a.z ) * .34 * nr + ( nS - .5 ) * .22 > .47 + ig * .06 ) discard; lim += rd.y * .16; wt = rd.z; }
    if ( wear < lim + ( ig - .5 ) * .16 ) discard; col = hw > 1.9 || ex < .3 ? vec3( .68, .345, .035 ) : ex > .75 ? vec3( .52 ) : vec3( .07, .17, .44 ); col = mix( col, vec3( .13, .125, .12 ), .22 + .34 * smoothstep( .62, .38, wear ) ); col *= ( .8 + .3 * nL ) * mix( 1., .62, wt ); gRough = mix( .66, .3, wt ); nx = ( a.xy * 2. - 1. ) * .6 * nr; gGlaze = wt * .5;
  } else if ( ty == 8 ) {
    // sleepers every 66 cm look out of the snow, the flanges keep a groove free beside each rail
    vec4 a = sT( 8., xz, 2. ); col = mix( vec3( .11, .10, .095 ), vec3( .34, .325, .31 ), a.w ); col = mix( col, vec3( .23, .13, .075 ), ( 1. - smoothstep( .5, 1.3, L ) ) * .45 ); float fd = 1. - smoothstep( 35., 120., dist ), sl = ( 1. - smoothstep( .095, .13, abs( fract( al / .66 ) - .5 ) * .66 ) ) * ( 1. - smoothstep( .86, .92, L ) ) * fd, gv = ( 1. - smoothstep( .03, .1, abs( L - .455 ) ) ) * fd; col = mix( col, mix( vec3( .07, .055, .045 ), vec3( .19, .165, .145 ), slNoise( vec2( lat * 4., al * 40. ) ) ), sl ); nx = ( a.xy * 2. - 1. ) * 1.2 * nr; gRough = .85; float k = smoothstep( .38, .62, vS.w - sl * .24 - gv * .42 + ( nL - .5 ) * .9 + ( .6 - a.z ) * .5 * nr * ( 1. - sl ) + ( nM - .5 ) * .5 ); col = mix( col, SNOW * .96, k ); nx = mix( nx, ( sT( 3., xz, 3. ).xy * 2. - 1. ) * .4 * nr, k ); gSnow = k; gRough = mix( gRough, .86, k );
  } else if ( ty == 9 ) {
    vec4 a = sT( 9., xz, 4. ); float sc = clamp( ( .5 - a.z ) * 5., 0., 1. ); col = mix( vec3( .23, .33, .37 ), vec3( .52, .62, .66 ), smoothstep( .3, .75, a.w * .5 + nL * .6 ) ); col = mix( col, vec3( .84, .88, .91 ), sc * .7 * nr ); float sn = smoothstep( .52, .75, nM * .55 + nL * .5 + ( 1. - smoothstep( .0, 1.6, hw - lat ) ) * .3 ); col = mix( col, vec3( .80, .84, .875 ), sn * .55 ); gRough = mix( .1, .5, max( sn, sc * .5 ) ); nx = ( a.xy * 2. - 1. ) * .25 * nr; gGlaze = 1. - sn; gSnow = sn * .4;
  } else if ( ty == 10 ) {
    // race track: groomed ribs at the sides, long runner marks and hoof prints where they ride
    vec4 t = sT( 4., xz, 2.4 ), t2 = sT( 3., xz * 1.3, 3. ); vec2 px = dFdx( xz ), py = dFdy( xz ), dl = vec2( dFdx( lat ), dFdy( lat ) ); float dt = px.x * py.y - px.y * py.x; vec2 gl = abs( dt ) > 1e-10 ? vec2( dl.x * py.y - dl.y * px.y, dl.y * px.x - dl.x * py.x ) / dt : vec2( 0. ); gl /= max( length( gl ), .2 );
    float fw = fwidth( lat ), mid = 1. - smoothstep( hw * .42, hw * .86, L + ( nM - .5 ) * 2.6 ), rib = ( 1. - smoothstep( .025, .08, fw ) ) * ( 1. - mid ), ph = lat * 6.2832 / .13, g0 = slNoise( vec2( lat * 6.5, al * .11 ) ), g1 = slNoise( vec2( lat * 6.5 + .35, al * .11 ) ), gr = mid * ( 1. - smoothstep( .05, .3, fw ) );
    nx = ( ( t2.xy * 2. - 1. ) * .34 * mid + ( t.xy * 2. - 1. ) * .12 ) * nr + gl * ( cos( ph ) * .34 * rib + ( g1 - g0 ) * 1.5 * gr ); col = mix( SNOW, vec3( .74, .745, .76 ), mid * ( .25 + .5 * nM ) ) * ( 1. - .1 * rib * ( .5 + .5 * sin( ph ) ) ) * ( .93 + .1 * mix( 1., t2.z, mid ) - .08 * gr * smoothstep( .5, .2, g0 ) ); gRough = .82; gSnow = .9;
  } else {
    // snow nobody has touched, on built ground: wind ripples, now and then the track of one pair of skis
    vec2 e = vec2( .18, 0. ); vec2 q = vec2( xz.x * .9 + xz.y * .25, xz.y * 1.7 - xz.x * .3 ); float a = slNoise( q ), g = slNoise( q * 3.1 + 5. ); nx = vec2( slNoise( q + e.xy ) - a, slNoise( q + e.yx ) - a ) * .32 + vec2( slNoise( q * 3.1 + 5. + e.xy ) - g, slNoise( q * 3.1 + 5. + e.yx ) - g ) * .12 * nr; col = SNOW * ( .95 + .07 * nL ); gRough = .88; gSnow = 1.;
    if ( ex > .3 ) { vec2 px = dFdx( xz ), py = dFdy( xz ), dl = vec2( dFdx( lat ), dFdy( lat ) ); float dt = px.x * py.y - px.y * py.x; vec2 gl = abs( dt ) > 1e-10 ? vec2( dl.x * py.y - dl.y * px.y, dl.y * px.x - dl.x * py.x ) / dt : vec2( 0. ); gl /= max( length( gl ), .2 ); float w = lat + ( sin( al * .043 ) * .9 + sin( al * .017 + 1. ) * 1.6 ) * vS.w, d = abs( w ) - .15, fw = max( fwidth( lat ), .012 ), k = ( 1. - smoothstep( .045, .045 + fw * 1.5, abs( d ) ) ) * min( 1., .05 / fw ) * smoothstep( .3, .6, ex ); col *= 1. - .3 * k; nx += gl * sign( w ) * clamp( d / .05, - 1., 1. ) * .9 * k; }
  }
  n3 += vec3( nx.x, 0., nx.y ); gN = normalize( N0 + n3 - N0 * dot( N0, n3 ) ); diffuseColor.rgb = col;
}`;
export function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }); m.name = 'street-ground';
  return patchMaterial(m, { key: 'street-ground', uniforms: SU, defines: { SL_SKYVIS: 'gSky' }, vertexPars: GROUND_V, vertex: { begin_vertex: 'vG = aG; vN = aN.xyz; vS = vec4( aS.y, aS.z * 25.5, aS.w, aN.w ); vTy = floor( aS.x * 255. / 16. + .5 );', project_vertex: PULL(1.0015) }, replaceVertex: { beginnormal_vertex: 'vec3 objectNormal = aN.xyz;' },
    fragmentPars: GROUND_P, fragment: { map_fragment: GROUND_F, roughnessmap_fragment: 'roughnessFactor = clamp( gRough, .05, 1. );', normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( gN, 0. ) ).xyz );', lights_fragment_end: SNOWLIGHT } });
}
/** Draws a surface a hair closer than it is, so it wins against the terrain below it at every distance. */
export const PULL = (k) => `gl_Position.z *= ${k.toFixed(5)};`;

// ---- solid things: one program for wood, stone, metal, snow, prints, lamps ----------------------------------------------------
const SOLID_V = /* glsl */`
attribute vec4 aN; attribute vec4 aC; attribute vec4 aQ; attribute vec2 aU; uniform vec2 uWind; uniform float uTime;
varying vec3 vC; varying vec4 vQ; varying vec2 vU; varying vec3 vN; varying vec3 vL; flat varying float vK; flat varying float vF;
#ifdef ST_OPAQUE
attribute vec2 aO;
#endif`;
/** Small parts leave with distance, whole objects at a time: a point outside the picture for every corner. */
const SOLID_CUT = /* glsl */`
#ifdef ST_OPAQUE
{ float big = step( 2.5, aN.w ), cl = aN.w - big * 3., r = cl < .5 ? mix( 340., 2600., big ) : cl < 1.5 ? mix( 95., 700., big ) : mix( 34., 180., big ); if ( distance( aO, cameraPosition.xz ) > r ) gl_Position = vec4( 2., 2., 2., 1. ); }
#endif`;
const SOLID_VM = /* glsl */`
vK = aC.w; vC = pow( aC.rgb / 255., vec3( 2.2 ) ); vQ = aQ / 255.; vU = vK > 4.5 && vK < 5.5 ? aU : ( aU - .5 ) * 16.; vN = mat3( modelMatrix ) * normalize( aN.xyz ); vF = aN.w; vL = position;
float wv = vK > 6.5 && vK < 7.5 ? vQ.z : vK > 4.5 && vK < 5.5 ? vQ.y : 0.; if ( wv > .01 ) { float a = uTime * 3.1 + position.x * 1.7 + position.z * 1.3 - position.y * 2.2 + vQ.w * 6.; transformed += normalize( aN.xyz ) * ( sin( a ) + .5 * sin( a * 2.17 + 1. ) ) * wv * .16 * uWind.x; }`;
const SOLID_P = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tS; uniform sampler2D tAtlas; uniform float uWet; uniform float uLampK;
varying vec3 vC; varying vec4 vQ; varying vec2 vU; varying vec3 vN; varying vec3 vL; flat varying float vK; flat varying float vF;
vec3 gN = vec3( 0., 1., 0. ), gE = vec3( 0. ); float gRough = .9, gMetal = 0., gSnow = 0., gGlaze = 0., gSn = .7;
${SPARK}
/** 0..1: is this lamp on? They come on one after the other and flicker while they warm up. */
float sLamp( float seed ) { float k = ( uLampK - seed * .82 ) / .16; if ( k <= 0. ) return 0.; if ( k >= 1. ) return 1.; return step( .45, fract( sin( floor( uTime * 16. ) * 1.7 + seed * 91. ) * 437.5 ) ) * ( .3 + .7 * k ); }
vec3 sBump( vec3 n, vec2 g, float k ) { vec3 t = abs( n.y ) > .7 ? vec3( 1., 0., 0. ) : normalize( vec3( n.z, 0., - n.x ) ), b = cross( n, t ); return normalize( n + ( t * g.x + b * g.y ) * k ); }
`;
const SOLID_F = /* glsl */`
{
  vec3 wp = vSLWorld; float dist = distance( wp, cameraPosition ), ig = slIGN( gl_FragCoord.xy );
  #ifndef ST_OPAQUE
  float big = step( 2.5, vF ), cl = vF - big * 3., r = cl < .5 ? mix( 430., 2600., big ) : cl < 1.5 ? mix( 135., 700., big ) : mix( 46., 180., big ); if ( dist > r * .85 && ig < smoothstep( r * .85, r * .985, dist ) ) discard;
  #endif
  int k = int( vK + .5 ); vec3 col = vC, N = normalize( vN ); if ( ! gl_FrontFacing ) N = - N; float e = vQ.z, sd = vQ.w, nr = 1. - smoothstep( 14., 55., dist ); gRough = vQ.x; gMetal = vQ.y; float n1 = tV( wp.xz * 2.3 + wp.y * 3.1 ), n2 = tV( vec2( wp.x + wp.z, wp.y ) * 11. );
  if ( k == 0 ) { col *= .56 + .2 * n1; gRough = clamp( gRough + ( n2 - .5 ) * .22, .08, 1. ); col = mix( col, col * .72 + .012, smoothstep( .55, .9, n2 * .6 + n1 * .5 ) * .5 ); }
  else if ( k == 1 ) { vec2 u = vU + sd * 7.; float a = tV( vec2( u.x * 74., u.y * 3.3 ) ) * .6 + tV( vec2( u.x * 190., u.y * 7. ) ) * .4, b = tV( vec2( u.x * 9., u.y * 1.1 ) ); col *= mix( .36, .82, mix( .5, a, nr ) ) * mix( .8, 1.14, b ); col = mix( vec3( dot( col, vec3( .3, .5, .2 ) ) ), col, .82 ); col = mix( col, vec3( .16, .15, .14 ) * ( .6 + .8 * a ), e * .75 ); gRough = .74 + .2 * a; N = sBump( N, vec2( a - .5, 0. ), .22 * nr ); }
  else if ( k == 2 ) { float g = tV( vU * 130. ), h = tV( vU * 47. + 7. ); col *= mix( 1., .62 + .5 * g + .28 * h, nr ) * ( .86 + .26 * n1 ); gRough = .66 + .2 * g; N = sBump( N, vec2( g, h ) - .5, .2 * nr ); }
  else if ( k == 3 ) { float a = tV( wp.xz * 9. + wp.y * 5. ), b = tV( wp.zx * 27. + wp.y * 9. ), c = tV( wp.xz * 61. ); col = vec3( .885, .91, .945 ) * ( e > .5 ? .8 : 1. ); N = normalize( N + ( vec3( a, 0., b ) - .5 ) * .2 * nr + ( vec3( c, 0., a ) - .5 ) * .07 * nr ); gSnow = 1.; gRough = .88; }
  else if ( k == 4 ) { col *= .82 + .3 * n1; gRough = clamp( gRough + ( n2 - .5 ) * .25, .08, 1. ); }
  else if ( k == 5 ) { gSn = .12; col = texture( tAtlas, vU, -.6 ).rgb; gRough = vQ.x; gMetal = 0.; col *= .56 + .1 * n1; gE = col * e * sLamp( sd ) * 2.2; }
  else if ( k == 6 ) { gSn = 0.; float on = sLamp( sd ); gE = col * ( .3 + e * 9. ) * on; col = mix( vec3( .55, .53, .48 ), col, .35 ); gRough = .3; }
  else if ( k == 7 ) { gSn = .45; float w = tV( vU * vec2( 5., 1.4 ) + sd * 9. ), t = tV( vU * 160. ), se = abs( fract( vU.x / 1.25 + .5 ) - .5 ) * 1.25; col *= ( .62 + .26 * w - .1 * t * nr ) * ( e < .01 ? 1. - .22 * ( 1. - smoothstep( .012, .03, se ) ) : 1. ); N = sBump( N, vec2( w - .5, 0. ), .55 ); gRough = .95; }
  else if ( k == 8 ) { float a = tV( vL.xy * 23. + vL.z * 19. ), b = tV( vL.zy * 57. ), c = tV( vL.xz * 5.3 + vL.y * 4.1 ); col *= mix( .52, .35 + 1.3 * a * b * 1.5, nr ); vec3 N0 = N; N = normalize( N + ( vec3( a, b, tV( vL.xz * 37. ) ) - .5 ) * 1.4 * nr ); gRough = .9; float s = smoothstep( .74, 1.02, N0.y * .62 + c * .62 + ( a - .5 ) * .3 * nr - e * .3 ); col = mix( col, vec3( .8, .83, .88 ), s * .82 * uSnowCover ); gSnow = s * .6; gSn = .62 * ( 1. - e * .85 ) * smoothstep( .3, .62, c ); }
  else if ( k == 9 ) { gSn = .2; float a = tF( wp.xy * 3. + wp.z * 2. ).r; col = mix( col * .6, vec3( .86, .92, .95 ), smoothstep( .4, .75, a ) ); gRough = mix( .06, .35, a ); gGlaze = .5; N = sBump( N, vec2( n1, n2 ) - .5, .5 ); }
  else if ( k == 10 ) { vec4 a = texture( tS, vec3( vU / 3., 7. ) ); col *= .55 + .9 * a.w; float str = tV( vec2( vU.x * 5., vU.y * .4 ) ); col *= .78 + .3 * str; N = sBump( N, a.xy * 2. - 1., .7 * nr ); gRough = .82; }
  else if ( k == 11 ) { vec4 a = texture( tS, vec3( vU / 2.4, 5. ) ); col *= mix( .7, .38 + 1.25 * a.w, .6 + .4 * nr ); N = sBump( N, a.xy * 2. - 1., 1.1 ); gRough = .88; float jo = 1. - smoothstep( .28, .5, a.z ); col = mix( col, col * .5, jo * .6 ); float s = smoothstep( .62, .95, tV( vU * 3.1 ) * .45 + ( a.xy.y * 2. - 1. ) * .7 + .25 ); col = mix( col, vec3( .85, .88, .92 ), s * .85 * uSnowCover ); gSnow = s * .7; }
  else if ( k == 12 ) { gSn = 0.; float on = sLamp( sd * .3 ); gE = col * ( 1.5 + e * 9. ) * on * ( .82 + .18 * sin( uTime * 1.3 + sd * 40. + vL.x * 3. ) ); col = mix( vec3( .6 ), col, .5 ); gRough = .25; }
  else if ( k == 13 ) { float a = abs( fract( vU.y * 26. + vU.x * 9. ) - .5 ) * 2.; col *= .55 + .6 * a; gRough = .95; N = sBump( N, vec2( a - .5, a - .5 ), .5 * nr ); }
  else if ( k == 14 ) {
    gSn = .05; gRough = .35; if ( e > .25 ) { gE = vC * e * 1.7 * sLamp( sd ) * ( .75 + .5 * tV( vL.xy * 7. ) ); col = mix( vec3( .5, .48, .43 ), vC, .3 ); }
    #ifndef ST_OPAQUE
    else { float fr = pow( 1. - abs( dot( N, normalize( cameraPosition - wp ) ) ), 3. ); if ( ig > .22 + .5 * fr ) discard; col = vC * .3; gRough = .05; }
    #endif
  }
  else { float a = tF( vU * 3. + sd * 5. ).r, b = tV( vU * 31. ); col = mix( mix( vec3( .11, .045, .02 ), vec3( .32, .15, .07 ), a ), col, smoothstep( .45, .65, a * .8 + b * .3 ) * ( 1. - e ) ); gRough = .72 + .2 * b; gMetal = .25; }
  gN = N; diffuseColor.rgb = col;
}`;
/** The great fir: needles need no mirror light, which makes it much cheaper. */
export function needleMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.name = 'street-tree'; m.shadowSide = THREE.DoubleSide;
  return patchMaterial(m, { key: 'street-tree', uniforms: SU, defines: { SL_SNOW: 'gSn', ST_OPAQUE: 1 }, vertexPars: SOLID_V, vertex: { begin_vertex: SOLID_VM, project_vertex: SOLID_CUT }, replaceVertex: { beginnormal_vertex: 'vec3 objectNormal = normalize( aN.xyz );' }, fragmentPars: SOLID_P,
    fragment: { map_fragment: 'float roughnessFactor = .9, metalnessFactor = 0.;' + SOLID_F, normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( gN, 0. ) ).xyz );', emissivemap_fragment: 'totalEmissiveRadiance += gE;' } });
}
/** opaque: for the chunks, without see-through glass. A shader that never discards lets the GPU skip everything that is hidden behind something else. */
export function solidMaterial(opaque = false) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.name = 'street-solid'; m.shadowSide = THREE.DoubleSide;
  return patchMaterial(m, { key: opaque ? 'street-solid-o' : 'street-solid', uniforms: SU, defines: { SL_SNOW: 'gSn', ...(opaque ? { ST_OPAQUE: 1 } : {}) }, vertexPars: SOLID_V, vertex: { begin_vertex: SOLID_VM, project_vertex: SOLID_CUT }, replaceVertex: { beginnormal_vertex: 'vec3 objectNormal = normalize( aN.xyz );' }, fragmentPars: SOLID_P,
    fragment: { map_fragment: SOLID_F, roughnessmap_fragment: 'roughnessFactor = clamp( gRough, .05, 1. );', metalnessmap_fragment: 'metalnessFactor = gMetal;', normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( gN, 0. ) ).xyz );', emissivemap_fragment: 'totalEmissiveRadiance += gE;', lights_fragment_end: SNOWLIGHT } });
}

// ---- wires, ropes, guy lines: bars that never get thinner than a pixel ----------------------------------------------------------
export function wireMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }); m.name = 'street-wire';
  return patchMaterial(m, { key: 'street-wire', uniforms: SU, vertexPars: 'attribute vec3 aA; attribute vec3 aB; attribute vec4 aW; attribute vec3 aCol; uniform float uPixel; varying float vW; varying vec3 vC;',
    replaceVertex: { beginnormal_vertex: 'vec3 wP = mix( aA, aB, position.y ), wV = normalize( cameraPosition - wP ), wD = normalize( aB - aA + vec3( 0., 1e-5, 0. ) ), wS = normalize( cross( wD, wV ) ); vec3 objectNormal = wV;', begin_vertex: 'float wR = distance( cameraPosition, wP ) * uPixel * .62, wT = max( aW.x, wR ); vW = aW.x / wT; vC = aCol; vec3 transformed = wP + wS * position.x * wT - vec3( 0., 1., 0. ) * 4. * aW.y * position.y * ( 1. - position.y );' },
    fragmentPars: 'varying float vW; varying vec3 vC;', fragment: { map_fragment: 'if ( vW < .98 && slIGN( gl_FragCoord.xy ) > vW * 1.15 ) discard; diffuseColor.rgb = vC;' } });
}

// ---- halo of lamps and fairy lights ----------------------------------------------------------------------------------------------
export function glowMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, defines: { SL_ADDITIVE: 1 }, uniforms: { ...U, uLampK: SU.uLampK, uPixel: SU.uPixel, uHaze: { value: 0.3 } },
    vertexShader: /* glsl */`#include <fog_pars_vertex>
      attribute vec4 iP; attribute vec4 iC; varying vec2 vQ; varying vec3 vC; varying float vS; varying float vH; uniform float uLampK; uniform float uPixel; uniform float uTime; uniform float uHaze;
      void main() { vQ = position.xy; float sd = iC.w, k = clamp( ( uLampK - sd * .82 ) / .16, 0., 1. ); if ( k < 1. && k > 0. ) k *= step( .45, fract( sin( floor( uTime * 16. ) * 1.7 + sd * 91. ) * 437.5 ) ); vec3 c = iP.xyz; vec4 mvPosition = viewMatrix * vec4( c, 1. ); float d = - mvPosition.z; mvPosition.xyz *= ( d - .45 ) / d; float px = d * uPixel, r = max( iP.w * ( 1. + uHaze ), px * 1.6 ); vS = clamp( iP.w * .12 / ( px * 1.2 ), .0, 1. ); vH = smoothstep( .2, .9, iP.w ) * .8 + .2; vC = iC.rgb * k * mix( .55, 1., vS ); mvPosition.xy += position.xy * r; if ( k <= 0. ) mvPosition.z = 1e3; #include <fog_vertex>
        gl_Position = projectionMatrix * mvPosition; }`.replace('#include <fog_vertex>', '\n#include <fog_vertex>\n'),
    fragmentShader: /* glsl */`#include <common>
      #include <fog_pars_fragment>
      varying vec2 vQ; varying vec3 vC; varying float vS; varying float vH; uniform float uHaze;
      void main() { float d = length( vQ ); if ( d > 1. ) discard; float a = 1. - d, core = exp( - d * d * 60. ) * 1.5, halo = a * a * ( .012 / ( d * d + .03 ) ) * ( .5 + 1.5 * uHaze ) * vH; float k = mix( exp( - d * d * 7. ) * .8, core + halo, vS ); gl_FragColor = vec4( vC * k, 1. );
        #include <fog_fragment>
      }` });
}
