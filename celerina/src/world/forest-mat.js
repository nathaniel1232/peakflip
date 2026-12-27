// Tree shading: one material for trunk, needles and snow of the near models, plain casters for the shadow maps, and
// the picture cards ("impostors") that stand for every tree further away.
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';

/** Distances where one detail level hands over to the next (dithered). */
export const FADE = { a0: 22, a1: 28, b0: 54, b1: 66 };
/** Trees closer than this to the middle of the sharpest shadow cascade cast with every twig, all others with a coarse skeleton (two sharp cascades) or an outline (two wide ones). */
export const CAST = 13;
/** Impostor atlas: azimuth x elevation pictures per tree model. */
export const IMP = { az: 12, el: [0, 0.4363, 0.9076, 1.4312], w: 64, h: 128 };

/** Uniforms shared by everything in the forest. */
export const FU = {
  tFA: { value: null }, tFB: { value: null }, tIA: { value: null }, tIB: { value: null },
  uWind: { value: new THREE.Vector4(1, 0, 0.3, 1) },   // direction x, z, strength 0..1.6, gust speed
  uEye: { value: new THREE.Vector3() }, uFade: { value: new THREE.Vector4(FADE.a0, FADE.a1, FADE.b0, FADE.b1) },
  uOut: { value: [] },                                  // per model: outline radii, 3 x vec4
  uVar: { value: [] },                                  // per model: half width, centre height, half height, density of the crown
  uFit: { value: [] }, uCov: { value: [] },             // per model, impostors only: sun, wrap, sky, density and coverage, fitted by tools/lab-forest-match.mjs
  uCas: { value: new THREE.Vector4(0, 0, 0, CAST) },     // middle of the sharpest shadow cascade, CAST
  uPix: { value: 0.001 },                               // size of a pixel at one metre
};

/**
 * How much sun reaches a point inside a crown: the way the light has to go through it, seen as a cone of twigs.
 * r: horizontal offset from the trunk, y: 0 foot .. 1 top, R: crown radius, den: how dense it is (per metre).
 */
const CROWN = /* glsl */`
float crownR( float y, float R ) { return R * pow( clamp( 1.02 - y, 0., 1. ), .66 ) + .12; }
float crownSun( vec2 r, float y, float R, float den ) {
  float sl = max( length( uSunDir.xz ), .05 ), q = crownR( y, R ); vec2 s = uSunDir.xz / sl; float a = dot( r, s ) / q, b = dot( r, vec2( s.y, - s.x ) ) / q;
  float way = q * max( 0., sqrt( max( 0., 1. - min( b * b, 1. ) ) ) - a ) / ( sl + .3 * max( uSunDir.y, 0. ) ); return exp( - way * den );
}
`;
// ---- vertex: grow, sway, shake ----------------------------------------------------------------------------------------
const TREE_V = /* glsl */`
attribute vec4 aN; attribute vec4 aD; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
uniform vec4 uWind; uniform float uTime; uniform float uSnowCover;
float fKind, fLayer, fSnow;
vec3 treePos( out vec3 n ) {
  fKind = floor( aD.x / 16. + .01 ); fLayer = aD.x - fKind * 16.; fSnow = clamp( uSnowCover * iB.w, 0., 1.25 );
  float fl = aD.y / 255., ph = aD.z / 255. * 6.2832, c = cos( iA.w ), s = sin( iA.w ); vec3 p = position;
  if ( fKind > 1.5 && fKind < 2.5 ) { p.y -= aD.w * .01 * ( 1. - min( fSnow, 1. ) ); if ( fSnow < .05 ) p = vec3( 0., -2., 0. ); }
  vec3 q = p * iB.xyx; q.xz = vec2( c * q.x + s * q.z, - s * q.x + c * q.z ); n = aN.xyz; n.xz = vec2( c * n.x + s * n.z, - s * n.x + c * n.z );
  if ( fKind > 2.5 ) { q.y = q.y * min( 1., .25 + fSnow ) + dot( iC.xy, q.xz ); n = normalize( n - vec3( iC.x, 0., iC.y ) ); if ( uSnowCover < .05 ) q = vec3( 0., -2., 0. ); }
  float h = max( q.y, 0. ), t = uTime * uWind.w, g = sin( t * .9 - dot( iA.xz, uWind.xy ) * .11 ) * .5 + .5, k = uWind.z * ( .35 + .65 * g * g );
  float w = sin( t * 1.7 + iA.x * .37 + iA.z * .23 ), b = sin( t * 4.3 + ph + iA.x ) + .5 * sin( t * 7.9 + ph * 2.3 );
  q.xz += uWind.xy * ( .55 + .3 * w ) * k * h * h * .0011; q.y += fl * b * k * .035; q.xz += fl * vec2( cos( ph ), sin( ph ) ) * b * k * .022;
  if ( iC.z > .001 ) { float z = sin( uTime * 23. + ph ) * iC.z; q.y += fl * z * .09; q.xz += vec2( .8, .6 ) * ( sin( uTime * 17. ) * iC.z * h * h * .0007 + fl * z * .05 ); }
  return iA.xyz + q;
}
`;

/** Light thrown up by the snow around: a tree stands in its own shade, so it gets less of it than a post in the open. */
const LESS = 'vec3 fExtra( vec3 p, vec3 n ) { return slAmbientExtra( p, n ) * tBounce; }\n#define slAmbientExtra fExtra';
// ---- fragment: pick the surface ----------------------------------------------------------------------------------------
const SNOW_COL = 'mix( vec3( .875, .905, .945 ), vec3( .905, .92, .94 ), .5 )';
const TREE_F = /* glsl */`
// the frame is rendered small and put together over time: sharper mips give the needles back
#define MIP - .943
#define BOOST .2
#ifdef FOREST_EQ
#define DROP q += 0.
#else
#define DROP discard
#endif
uniform sampler2DArray tFA; uniform sampler2DArray tFB; uniform vec4 uWind;
varying vec2 vT; flat varying vec3 vK; varying vec4 vS; varying vec4 vC;
varying vec2 vU;
vec3 fN = vec3( 0., 1., 0. ); float tTrans = 0., tSky = 1., tSnow = 0., tSelf = 1., tBounce = 1., tLod = 0.;
${LESS}
// the two sharp cascades have the real tree in them. Further out there is one flat outline per tree: step in front of that and use the crown model instead
float treeSun( vec3 p, vec3 n ) { vec2 e = abs( ( uShadowMat[ 1 ] * vec4( p, 1. ) ).xy - .5 ); float k = smoothstep( .33, .43, max( e.x, e.y ) ); return slSunVis( p + uSunDir * ( vU.x * k ), n ) * mix( tSelf, tSelf * vU.y, k ); }
vec3 bump( vec3 N, vec3 n, vec3 p1, vec3 p2, vec2 d1, vec2 d2 ) { vec3 a = cross( p2, N ), b = cross( N, p1 ), T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y; float k = max( dot( T, T ), dot( B, B ) ); k = k > 0. ? inversesqrt( k ) : 0.; return normalize( T * k * n.x + B * k * n.y + N * n.z ); }
`;
const TREE_MAIN = /* glsl */`
{
  vec3 wp = vSLWorld, p1 = dFdx( wp ), p2 = dFdy( wp ); vec2 uv = vT, d1 = dFdx( uv ), d2 = dFdy( uv ); int K = int( vK.y + .5 );
  float q = slIGN( gl_FragCoord.xy );
  #ifndef FOREST_EQ
  if ( q < vS.z || q >= vS.w ) discard;
  #endif

  if ( K == 2 ) { float n = slNoise( wp.xz * 8. + wp.y * 5. ) * .65 + slNoise( wp.zx * 23. - wp.y * 17. ) * .35, e = max( abs( uv.y ), pow( abs( uv.x * 2. - 1. ), 3. ) ); if ( e > .6 + .5 * n ) DROP; uv = wp.xz * .55 + wp.y * .2; d1 = p1.xz * .55 + p1.y * .2; d2 = p2.xz * .55 + p2.y * .2; }
  if ( K == 3 ) { if ( uv.x > .5 + .5 * fract( q * 3.77 + .21 ) ) DROP; uv = wp.xz * .5; d1 = p1.xz * .5; d2 = p2.xz * .5; }
  vec4 a = texture( tFA, vec3( uv, vK.x ), MIP );
  if ( K == 0 || K == 4 ) { vec2 e1 = d1 * vec2( 1024., 512. ), e2 = d2 * vec2( 1024., 512. ); tLod = .5 * log2( max( max( dot( e1, e1 ), dot( e2, e2 ) ), 1. ) ); float al = a.a * ( 1. + min( tLod, 4. ) * BOOST * smoothstep( .8, 2.6, tLod ) ); if ( al < mix( .45, fract( q * 7.31 + .37 ), clamp( tLod * .42 - .25, 0., 1. ) ) ) DROP; }
  #ifdef FOREST_PRE
  gl_FragColor = vec4( 0. ); return;
  #endif
  vec4 b = texture( tFB, vec3( uv, vK.x ), - .515 ); vec2 bn = b.rg * 2. - 1.; vec3 tn = vec3( bn, sqrt( max( 0., 1. - dot( bn, bn ) ) ) ), cn = normalize( vC.xyz ), fn = normalize( cross( p1, p2 ) ), alb = a.rgb * a.rgb; float ao = vS.x, s = 0.; bool fr = gl_FrontFacing;
  if ( K == 0 || K == 4 ) {
    float lp = smoothstep( .05, .5, fn.y ), am = min( vS.y, 1. ), th = 1.05 - vS.y * .8;
    #ifdef FOREST_LOD1
    float fir = step( vK.x, 2.5 ); s = ( K == 0 ? ( fr ? min( b.b * ( 1.5 + .4 * fir ), 1. ) * smoothstep( .06 - .2 * fir, .46 - .2 * fir, fn.y ) : 0. ) : b.b * .8 ) * am;
    #else
    s = K == 0 ? ( fr ? mix( smoothstep( th, th + .2, b.b * lp ), b.b * lp * am, clamp( tLod * .5 - .5, 0., 1. ) ) : 0. ) : smoothstep( th + .2, th + .5, b.b + .35 * max( cn.y, 0. ) );
    #endif
    fN = normalize( mix( fr ? bump( fn, tn, p1, p2, d1, d2 ) : fn, cn, mix( .48, .25, s ) ) );
    alb *= mix( vec3( .74, .86, .98 ), vec3( 1.22, 1.08, .82 ), vK.z ); ao *= mix( .45, 1., b.a ); alb *= mix( .20, 1.24, b.a ); tTrans = mix( vK.x > 4.5 ? .12 : .4, .26, s ); tBounce = mix( .3, .8, s ) * ao;
  } else if ( K == 1 ) {
    fN = bump( cn, tn, p1, p2, d1, d2 ); float n = slNoise( vec2( uv.y * 9. + vK.z * 40., wp.y * 2.7 ) ) * .6 + slNoise( vec2( uv.y * 31., wp.y * 9. ) ) * .4;
    s = smoothstep( .62, .74, n * .75 + dot( cn.xz, vec2( -.62, -.36 ) ) * .5 + fN.y * .4 + b.a * .1 - .05 ) * min( vS.y, 1. ) * smoothstep( .1, .6, ao ); ao *= mix( .6, 1., b.a ); alb *= mix( .3, 1., smoothstep( .12, .6, vS.x ) ); tBounce = ao;
  } else {
    fN = K == 3 ? cn : bump( cn, vec3( tn.xy * .5, tn.z ), p1, p2, d1, d2 ); s = 1.; ao *= mix( .8, 1., b.a );
  }
  alb = mix( alb, ${SNOW_COL}, s ); tSnow = s; if ( s > .5 && K != 1 ) tTrans = max( tTrans, .22 );
  tSky = ao; tSelf = mix( 1., smoothstep( .0, .75, ao ), K == 2 ? .35 : .7 ); diffuseColor.rgb = alb;
}
`;
/** Light that creeps sideways through snow, same as on the ground. */
const AFTER = /* glsl */`
#if NUM_DIR_LIGHTS > 0
{ float nl = dot( fN, uSunDir ), wr = clamp( ( nl + .3 ) / 1.3, 0., 1. ) - clamp( nl, 0., 1. ); reflectedLight.directDiffuse += uSunCol * slVis * wr * vec3( .42, .56, .78 ) * diffuseColor.rgb * tSnow * .2; }
#endif
`;
const NORMAL = 'normal = normalize( ( viewMatrix * vec4( fN, 0. ) ).xyz );';

export function treeMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  return patchMaterial(m, {
    key: 'forest-tree', uniforms: FU, defines: { SL_FOLIAGE: 'tTrans', SL_SKYVIS: 'tSky', SL_VIS: 'treeSun( vSLWorld, slN )' },
    vertexPars: TREE_V + 'uniform vec3 uSunDir;' + CROWN + /* glsl */`attribute vec4 iV; varying vec2 vU; uniform vec3 uEye; uniform vec4 uFade; varying vec2 vT; flat varying vec3 vK; varying vec4 vS; varying vec4 vC;`,
    replaceVertex: { beginnormal_vertex: 'vec3 fNn; vec3 fPos = treePos( fNn ); vec3 objectNormal = fNn;', begin_vertex: /* glsl */`
      vec3 transformed = fPos; float fD = distance( iA.xyz, uEye ), fA = 1. - smoothstep( uFade.x, uFade.y, fD ), fB = 1. - smoothstep( uFade.z, uFade.w, fD );
      vT = uv; vK = vec3( fLayer, fKind, iB.z );
      #ifdef FOREST_LOD1
      vS = vec4( aN.w, fSnow, fA, fB < 1. ? fB : 2. );
      #else
      vS = vec4( aN.w, fSnow, -1., fA < 1. ? fA : 2. );
      #endif
      float hr = clamp( ( fPos.y - iA.y ) / floor( iC.w ), 0., 1. ); vS.x *= mix( 1., .4 + .6 * smoothstep( .1, .95, hr ), fract( iC.w ) ); vC = vec4( fNn, hr );
      vec3 rl = fPos - iA.xyz; vU = vec2( max( 0., dot( - rl.xz, uSunDir.xz ) ) / max( dot( uSunDir.xz, uSunDir.xz ), .01 ) + .5, crownSun( rl.xz, rl.y / ( ( iV.y + iV.z ) * iB.y ), iV.x * iB.x, iV.w ) ); if ( fKind > 2.5 ) vU = vec2( 0., 1. );` },
    fragmentPars: TREE_F, fragment: { map_fragment: TREE_MAIN, normal_fragment_maps: NORMAL, lights_fragment_end: AFTER },
  });
}

// ---- impostors --------------------------------------------------------------------------------------------------------
const NV = 16;
const IMP_V = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec2 iC; uniform vec4 uVar[ ${NV} ]; uniform vec4 uWind;
flat varying vec4 vF; flat varying vec4 vE; varying vec4 vQ; flat varying vec4 vI; varying vec3 vP; varying vec4 vR; flat varying vec2 vD;
const float EL[ 4 ] = float[ 4 ]( ${IMP.el.map((e) => e.toFixed(4)).join(', ')} );
float hv( vec4 v, float e ) { return v.z * cos( e ) + v.x * sin( e ); }
// card through the middle of the tree, facing direction d. Returns world position
vec3 card( vec3 d, vec2 co ) {
  vec4 v = uVar[ int( iC.x + .5 ) ]; float el = clamp( asin( clamp( d.y, -1., 1. ) ), -.6, 1.5 ), ea = max( el, 0. ), az = atan( d.x, d.z ) - iA.w;
  vec3 r = normalize( vec3( d.z, 0., - d.x ) + vec3( 1e-5, 0., 0. ) ), u = cross( d, r ); float sy = mix( iB.y, iB.x, sin( ea ) ), H = hv( v, abs( el ) ) * sy * 1.02, W = v.x * iB.x * 1.02; vec2 o = vec2( co.x * W, co.y * H );
  int k = ea < EL[ 1 ] ? 0 : ea < EL[ 2 ] ? 1 : 2; float f = ( ea - EL[ k ] ) / ( EL[ k + 1 ] - EL[ k ] ), a = fract( az / 6.2831853 ) * ${IMP.az}.;
  vF = vec4( floor( a ), smoothstep( .15, .85, fract( a ) ), float( k ), smoothstep( .15, .85, f ) );
  float py = o.y / sy, c = max( cos( el ), .25 ); vQ = vec4( co.x * 1.02, py * clamp( cos( EL[ k ] ) / c, .6, 1.7 ) / hv( v, EL[ k ] ), py * clamp( cos( EL[ k + 1 ] ) / c, .6, 1.7 ) / hv( v, EL[ k + 1 ] ), 0. );
  vec3 p = iA.xyz + vec3( 0., v.y * iB.y, 0. ) + r * o.x + u * o.y; vP = vec3( ( p.y - iA.y ) / ( v.y * 2. * iB.y ), 0., 0. ); vE = vec4( cos( iA.w ), sin( iA.w ), v.x * iB.x, 2. * W ); vR = vec4( r * o.x + u * o.y, 0. ); vD = normalize( d.xz + vec2( 1e-5, 0. ) ); return p;
}
`;
const IMP_UV = /* glsl */`
vec3 impUV( float q, float r ) { float az = mod( vF.x + ( q < vF.y ? 1. : 0. ), ${IMP.az}. ), up = r < vF.w ? 1. : 0., y = up > .5 ? vQ.z : vQ.y; vec2 f = vec2( vQ.x, y ) * .5 + .5; if ( abs( vQ.x ) > .985 || abs( y ) > .99 ) return vec3( -1. ); return vec3( ( az + f.x ) / ${IMP.az}., ( vF.z + up + f.y ) / 4., vI.x ); }
`;
const IMP_F = /* glsl */`
uniform sampler2DArray tIA; uniform sampler2DArray tIB; uniform float uPix; uniform vec4 uFit[ ${NV} ]; uniform float uCov[ ${NV} ];
flat varying vec4 vF; flat varying vec4 vE; varying vec4 vQ; flat varying vec4 vI; varying vec3 vP; varying vec4 vR; flat varying vec2 vD;
vec3 fN = vec3( 0., 1., 0. ); float tTrans = 0., tSky = 1., tSnow = 0., tSelf = 1., tBounce = 1.;
${LESS}
${CROWN}
${IMP_UV}
`;
const IMP_MAIN = /* glsl */`
{
  float q = slIGN( gl_FragCoord.xy ); if ( q < vI.w ) discard; float q2 = fract( q * 7.31 + .37 ), q3 = fract( q * 13.7 + .11 );
  float dist = distance( vSLWorld, cameraPosition ), lod = clamp( log2( dist * uPix * ${IMP.w}. / vE.w ), 0., 3. ); vec3 uv = impUV( q2, q3 ); if ( uv.x < 0. ) discard;
  vec4 a = textureLod( tIA, uv, lod ); float thin = vI.x > 2.5 && vI.x < 5.5 || vI.x > 11.5 ? 1. : .3; if ( a.a * uCov[ int( vI.x + .5 ) ] < mix( .4, fract( q * 5.17 + .2 ), clamp( lod + thin, 0., 1. ) ) ) discard; vec4 b = textureLod( tIB, uv, lod );
  vec2 o = b.rg * 2. - 1.; vec3 n = vec3( o.x, 1. - abs( o.x ) - abs( o.y ), o.y ); float t = max( - n.y, 0. ); n.xz += vec2( n.x >= 0. ? - t : t, n.z >= 0. ? - t : t ); n = normalize( n ); fN = vec3( vE.x * n.x + vE.y * n.z, n.y, - vE.y * n.x + vE.x * n.z );
  // mixed as light, snow and needles would look whiter than the near trees do on screen, hence the square
  float s = clamp( b.b * smoothstep( 0., .85, vI.y ) * 1.05, 0., 1. ); s *= s * ( vI.x > 5.5 && vI.x < 8.5 || abs( vI.x - 11. ) < .5 ? .76 : 1. ); vec3 alb = a.rgb * a.rgb * mix( vec3( .74, .86, .98 ), vec3( 1.22, 1.08, .82 ), vI.z ); alb = mix( alb, ${SNOW_COL}, s ); tSnow = s; tTrans = mix( .4, .26, s ); tBounce = mix( .3, .8, s ) * b.a;
  float ao = b.a * mix( 1., .4 + .6 * smoothstep( .1, .95, vP.x ), vP.y ); tSky = ao; float cr = crownR( vP.x, vE.z ), sx = dot( vR.xz, vec2( vD.y, - vD.x ) ); vec2 rx = vec2( vD.y, - vD.x ) * sx + vD * sqrt( max( 0., cr * cr - sx * sx ) ) * mix( .55, 1., b.a );
  tSelf = mix( 1., smoothstep( .0, .75, b.a ), .7 ) * crownSun( rx, vP.x, vE.z, vP.z );
  // past the last shadow cascade a wood still shades its own feet
  tSelf *= mix( 1., smoothstep( - .1, .8, vP.x + uSunDir.y * .5 ), vP.y * smoothstep( 420., 760., dist ) * .85 ); diffuseColor.rgb = alb;
}
`;

/** One texel holds many twigs that face all ways, so its mean normal gives too little light against the sun: fitted per model. */
const IMP_AFTER = /* glsl */`
{ vec4 ft = uFit[ int( vI.x + .5 ) ]; reflectedLight.indirectDiffuse *= ft.z;
#if NUM_DIR_LIGHTS > 0
float nl = dot( fN, uSunDir ), wr = clamp( ( nl + .8 ) / 1.8, 0., 1. ) - clamp( nl, 0., 1. ); reflectedLight.directDiffuse = reflectedLight.directDiffuse * ft.x + uSunCol * slVis * wr * ft.y * diffuseColor.rgb * .318;
#endif
}
`;
export function impostorMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  return patchMaterial(m, {
    key: 'forest-impostor', uniforms: FU, defines: { SL_FOLIAGE: 'tTrans', SL_SKYVIS: 'tSky', SL_VIS: '( slSunVis( vSLWorld + uSunDir * vR.w, slN ) * tSelf )' },
    vertexPars: IMP_V + 'uniform vec4 uFit[ ' + NV + ' ]; uniform vec3 uEye; uniform vec4 uFade; uniform float uSnowCover; uniform vec3 uSunDir;',
    replaceVertex: { beginnormal_vertex: 'vec3 objectNormal = vec3( 0., 1., 0. );', begin_vertex: /* glsl */`
      vec3 iM = iA.xyz + vec3( 0., uVar[ int( iC.x + .5 ) ].y * iB.y, 0. ), iD = uEye - iM; float fD = distance( iA.xyz, uEye ), fB = 1. - smoothstep( uFade.z, uFade.w, fD ); vec3 transformed = fB >= 1. ? vec3( iA.x, iA.y - 9., iA.z ) : card( normalize( iD ), position.xy );
      vI = vec4( iC.x, clamp( uSnowCover * iB.w, 0., 1.25 ), iB.z, fB ); vP.y = iC.y; vR.w = max( 0., - dot( vR.xz, uSunDir.xz ) ) / max( dot( uSunDir.xz, uSunDir.xz ), .01 ) + .6; vP.z = uVar[ int( iC.x + .5 ) ].w * uFit[ int( iC.x + .5 ) ].w;` },
    fragmentPars: IMP_F, fragment: { map_fragment: IMP_MAIN, normal_fragment_maps: NORMAL, lights_fragment_end: AFTER + IMP_AFTER },
  });
}

/** Opaque shadow skeletons for the two sharp cascades: fine twigs (lod 3) close by, coarse ones (lod 2) for all others. Trees that already cast fine twigs are left out of the coarse list. */
export function bladeDepthMaterial(fine = false) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: fine ? { SL_NO_ATMOS: 1, FINE: 1 } : { SL_NO_ATMOS: 1 }, uniforms: { ...FU, uTime: U.uTime, uSnowCover: U.uSnowCover },
    vertexShader: TREE_V + /* glsl */`uniform vec4 uCas; void main() {
#ifndef FINE
if ( projectionMatrix[ 0 ][ 0 ] > .05 && distance( iA.xz, uCas.xz ) < uCas.w + 3. ) { gl_Position = vec4( 0., 0., 0., 1. ); return; }
#endif
vec3 n; gl_Position = projectionMatrix * viewMatrix * vec4( treePos( n ), 1. ); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4( 1. ); }' });
}
/** Solid outlines turned to the sun, for the two wide cascades. position: side -1 | 1, row 0..11 */
export function outlineDepthMaterial() {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { SL_NO_ATMOS: 1 }, uniforms: { ...FU, uSunDir: U.uSunDir },
    vertexShader: /* glsl */`attribute vec4 iA; attribute vec4 iB; attribute vec2 iC; uniform vec4 uVar[ ${NV} ]; uniform vec4 uOut[ ${NV * 3} ]; uniform vec3 uSunDir;
      void main() { int m = int( iC.x + .5 ), k = int( position.y + .5 ); vec4 v = uVar[ m ]; float r = uOut[ m * 3 + k / 4 ][ k & 3 ] * iB.x * position.z; vec2 s = normalize( vec2( uSunDir.z, - uSunDir.x ) ) * position.x * ( fract( iA.w * 3.7 ) > .5 ? 1. : -1. );
        gl_Position = projectionMatrix * viewMatrix * vec4( iA.xyz + vec3( s.x * r, ( v.y + v.z ) * iB.y * position.y / 11., s.y * r ), 1. ); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4( 1. ); }' });
}

/** Photographs every model from all sides into two texture arrays. A: albedo without snow + coverage. B: normal, snow, occlusion. */
export function bakeImpostors(renderer, trees) {
  const SS = 4, W = IMP.az * IMP.w, H = 4 * IMP.h, old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc);
  const big = new THREE.WebGLRenderTarget(W * SS, H * SS, { count: 2, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  const arr = () => { const rt = new THREE.WebGLArrayRenderTarget(W, H, trees.length, { depthBuffer: false }), t = rt.texture; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; return rt; };
  const outA = arr(), outB = arr(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { ...FU, uV: { value: new THREE.Vector4() } },
    vertexShader: /* glsl */`in vec4 aN; in vec4 aD; in vec2 aF; uniform vec4 uV; out vec2 vT; flat out vec2 vK; out vec4 vC; out vec3 vM; flat out vec4 vD;
      const float EL[ 4 ] = float[ 4 ]( ${IMP.el.map((e) => e.toFixed(4)).join(', ')} );
      void main() { float K = floor( aD.x / 16. + .01 ), e = EL[ int( aF.y ) ], a = aF.x / ${IMP.az}. * 6.2831853; vec3 d = vec3( sin( a ) * cos( e ), sin( e ), cos( a ) * cos( e ) ), r = vec3( cos( a ), 0., - sin( a ) ), u = cross( d, r ), p = position - vec3( 0., uV.y, 0. ); vT = uv; vK = vec2( aD.x - K * 16., K ); vC = aN; vM = position; vD = vec4( d, 0. );
        float zr = uV.x + uV.z + 1., x = dot( p, r ) / uV.x, y = dot( p, u ) / ( uV.z * cos( e ) + uV.x * sin( e ) ), z = dot( p, d ) / zr; if ( K > 2.5 && K < 3.5 ) { gl_Position = vec4( 2., 2., 2., 1. ); return; }
        gl_Position = vec4( ( aF.x + x * .5 + .5 ) / ${IMP.az}. * 2. - 1., ( aF.y + y * .5 + .5 ) / 4. * 2. - 1., 0., 1. );
        #ifdef USE_REVERSED_DEPTH_BUFFER
        gl_Position.z = z * .5 + .5;
        #else
        gl_Position.z = - z;
        #endif
      }`,
    fragmentShader: /* glsl */`precision highp float; precision highp sampler2DArray; uniform sampler2DArray tFA; uniform sampler2DArray tFB; in vec2 vT; flat in vec2 vK; in vec4 vC; in vec3 vM; flat in vec4 vD; layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB;
      vec3 bump( vec3 N, vec3 n, vec3 p1, vec3 p2, vec2 d1, vec2 d2 ) { vec3 a = cross( p2, N ), b = cross( N, p1 ), T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y; float k = max( dot( T, T ), dot( B, B ) ); k = k > 0. ? inversesqrt( k ) : 0.; return normalize( T * k * n.x + B * k * n.y + N * n.z ); }
      void main() { int K = int( vK.y + .5 ); vec3 p1 = dFdx( vM ), p2 = dFdy( vM ); vec2 d1 = dFdx( vT ), d2 = dFdy( vT ); vec4 a = texture( tFA, vec3( vT, vK.x ) ), b = texture( tFB, vec3( vT, vK.x ) ); if ( ( K == 0 || K == 4 ) && a.a < .42 ) discard; if ( K == 2 && max( abs( vT.y ), pow( abs( vT.x * 2. - 1. ), 3. ) ) > .82 ) discard;
        vec2 bn = b.rg * 2. - 1.; vec3 tn = vec3( bn, sqrt( max( 0., 1. - dot( bn, bn ) ) ) ), cn = normalize( vC.xyz ), fn = normalize( cross( p1, p2 ) ), N; float ao = vC.w, s; bool fr = gl_FrontFacing; vec3 al = a.rgb;
        if ( K == 0 || K == 4 ) { s = K == 0 ? ( fr ? smoothstep( .25, .45, b.b * smoothstep( .05, .5, fn.y ) ) : 0. ) : smoothstep( .45, .75, b.b + .35 * max( cn.y, 0. ) ); N = normalize( mix( fr ? bump( fn, tn, p1, p2, d1, d2 ) : fn, cn, mix( .48, .25, s ) ) ); ao *= mix( .45, 1., b.a ); }
        else if ( K == 1 ) { N = bump( cn, tn, p1, p2, d1, d2 ); s = smoothstep( .3, .8, dot( cn.xz, vec2( -.62, -.36 ) ) + cn.y * .5 ) * .5; ao *= mix( .6, 1., b.a ); } else { N = cn; s = 1.; al = sqrt( vec3( .05, .08, .055 ) ); }
        vec3 q = N / ( abs( N.x ) + abs( N.y ) + abs( N.z ) ); vec2 o = q.y >= 0. ? q.xz : ( 1. - abs( q.zx ) ) * vec2( q.x >= 0. ? 1. : -1., q.z >= 0. ? 1. : -1. ); oA = vec4( al, 1. ); oB = vec4( o * .5 + .5, s, ao ); }` });
  const res = (n) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { SL_NO_ATMOS: 1 }, uniforms: { t: { value: big.textures[n] }, tA: { value: big.textures[0] } }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D t; uniform sampler2D tA; void main() { float a = textureLod( tA, vUv, 2. ).a; vec2 g = vec2( ${IMP.az}., 4. ), c = ( floor( vUv * g ) + .5 ) / g; vec4 r = ${n ? 'vec4( .5, .5, .4, .7 )' : 'vec4( .3 )'};
      for ( int m = 2; m < 8; m ++ ) { vec2 h = max( vec2( .5 ) / g - exp2( float( m ) ) * .5 / vec2( ${W * SS}., ${H * SS}. ), vec2( 0. ) ), u = clamp( vUv, c - h, c + h ); float w = textureLod( tA, u, float( m ) ).a; if ( w > .02 ) { r = textureLod( t, u, float( m ) ) / w; break; } } gl_FragColor = ${n ? 'r' : 'vec4( r.rgb, a )'}; }` });
  const mA = res(0), mB = res(1), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const full = new THREE.Mesh(tri, mA), fs = new THREE.Scene(); full.frustumCulled = false; fs.add(full);
  const fr = new Float32Array(IMP.az * 8); for (let e = 0; e < 4; e++) for (let a = 0; a < IMP.az; a++) { fr[(e * IMP.az + a) * 2] = a; fr[(e * IMP.az + a) * 2 + 1] = e; } const aF = new THREE.InstancedBufferAttribute(fr, 2); renderer.setClearColor(0x000000, 0);
  trees.forEach((t, i) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = t.lods[0].index; for (const k of ['position', 'aN', 'uv', 'aD']) g.setAttribute(k, t.lods[0].getAttribute(k)); g.setAttribute('aF', aF); g.instanceCount = IMP.az * 4; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
    mat.uniforms.uV.value.copy(FU.uVar.value[i]); renderer.setRenderTarget(big); renderer.clear(true, true, false); renderer.render(scene, cam); scene.remove(mesh);
    for (const [rt, m] of [[outA, mA], [outB, mB]]) { rt.texture.mipmapsAutoUpdate = i === trees.length - 1; full.material = m; renderer.setRenderTarget(rt, i); renderer.render(fs, cam); }
  });
  renderer.setClearColor(cc, ca); renderer.setRenderTarget(old); mat.dispose(); mA.dispose(); mB.dispose(); tri.dispose(); big.dispose(); FU.tIA.value = outA.texture; FU.tIB.value = outB.texture; return { rtA: outA, rtB: outB };
}
