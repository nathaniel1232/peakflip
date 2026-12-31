// How trees are drawn: one material for the trunk, leaves and needles of the near models, plain casters for the shadow maps, and the
// picture cards ("impostors") that stand for every tree further away.
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';
import { TEX } from './nature-tex.js';

/** Distances where one detail level hands over to the next (dithered): near models to a1, middle b1, then pictures until f1. g0, g1: where the groves of the far view take over. */
export const FADE = { a0: 22, a1: 28, b0: 60, b1: 74, f0: 1330, f1: 1470, g0: 1270, g1: 1400 };
/** Impostor atlas: azimuth x elevation pictures per model. */
export const IMP = { az: 8, el: [0, 0.4363, 0.9076, 1.4312], w: 96, h: 160 };
export const NV = 20; // most models
/** Uniforms shared by everything that grows. */
export const FU = {
  tFA: { value: null }, tFB: { value: null }, tIA: { value: null }, tIB: { value: null },
  uWind: { value: new THREE.Vector4(1, 0, 0.3, 1) },   // direction x, z, strength 0..1.6, gust speed
  uEye: { value: new THREE.Vector3() }, uFade: { value: new THREE.Vector4(FADE.a0, FADE.a1, FADE.b0, FADE.b1) }, uFar: { value: new THREE.Vector4(FADE.f0, FADE.f1, FADE.g0, FADE.g1) },
  uVar: { value: [] },                                  // per model: half width, centre height, half height, how fast the crown swallows light per metre
  uCrown: { value: [] },                                // per model: middle and half of the crown as share of the height, 0 half: a cone
  uFit: { value: [] },                                  // per model, impostors only: sun, wrapped light, sky, coverage
  uPix: { value: 0.001 },                               // size of a pixel at one metre
};
/** How much sun reaches a point inside a crown. r: offset from the trunk, y: 0 foot .. 1 top, R: crown radius, den per metre. */
const CROWN = /* glsl */`
float crownR( float y, float R, vec2 c ) { if ( c.y < .01 ) return R * pow( clamp( 1.02 - y, 0., 1. ), .66 ) + .12; float q = ( y - c.x ) / c.y; return R * sqrt( max( 0., 1. - q * q ) ) + .12; }
float crownSun( vec2 r, float y, float R, float den, vec2 c ) {
  float sl = max( length( uSunDir.xz ), .05 ), q = crownR( y, R, c ); vec2 s = uSunDir.xz / sl; float a = dot( r, s ) / q, b = dot( r, vec2( s.y, - s.x ) ) / q;
  float way = q * max( 0., sqrt( max( 0., 1. - min( b * b, 1. ) ) ) - a ) / ( sl + .45 * max( uSunDir.y, 0. ) ); return exp( - way * den );
}
`;
// ---- vertex: grow, sway, shake ----------------------------------------------------------------------------------------
const TREE_V = /* glsl */`
attribute vec4 aN; attribute vec4 aD; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
uniform vec4 uWind; uniform float uTime; float fKind, fLayer;
vec3 treePos( out vec3 n ) {
  fKind = floor( aD.x / 32. + .01 ); fLayer = aD.x - fKind * 32.; float fl = aD.y / 255., ph = aD.z / 255. * 6.2832, c = cos( iA.w ), s = sin( iA.w ); vec3 q = position * iB.xyx; q.xz = vec2( c * q.x + s * q.z, - s * q.x + c * q.z ); n = aN.xyz; n.xz = vec2( c * n.x + s * n.z, - s * n.x + c * n.z );
  float h = max( q.y, 0. ), t = uTime * uWind.w, g = sin( t * .9 - dot( iA.xz, uWind.xy ) * .11 ) * .5 + .5, k = uWind.z * ( .35 + .65 * g * g );
  float w = sin( t * 1.7 + iA.x * .37 + iA.z * .23 ), b = sin( t * 4.3 + ph + iA.x ) + .5 * sin( t * 7.9 + ph * 2.3 );
  q.xz += uWind.xy * ( .55 + .3 * w ) * k * h * h * .0014; q.y += fl * b * k * .045; q.xz += fl * vec2( cos( ph ), sin( ph ) ) * b * k * .03;
  if ( iC.x > .001 ) { float z = sin( uTime * 23. + ph ) * iC.x; q.y += fl * z * .09; q.xz += vec2( .8, .6 ) * ( sin( uTime * 17. ) * iC.x * h * h * .0007 + fl * z * .05 ); }
  return iA.xyz + q;
}
`;
/** Little light comes up from the ground into a crown. */
const LESS = 'vec3 fExtra( vec3 p, vec3 n ) { return slAmbientExtra( p, n ) * tBounce; }\n#define slAmbientExtra fExtra';
const TINT = 'mix( vec3( .78, .88, .94 ), vec3( 1.06, .96, .80 ), ';
const TREE_F = /* glsl */`
uniform sampler2DArray tFA; uniform sampler2DArray tFB;
varying vec2 vT; flat varying vec3 vK; varying vec4 vS; varying vec4 vC; varying vec2 vU;
vec3 fN = vec3( 0., 1., 0. ); float tTrans = 0., tSky = 1., tSelf = 1., tBounce = 1., tLod = 0.;
${LESS}
// the two sharp cascades have the real tree in them. Further out there is one flat outline per tree: step in front of that and use the crown model instead
float treeSun( vec3 p, vec3 n ) { vec2 e = abs( ( uShadowMat[ 1 ] * vec4( p, 1. ) ).xy - .5 ); float k = smoothstep( .33, .43, max( e.x, e.y ) ); return slSunVis( p + uSunDir * ( vU.x * k ), n ) * mix( tSelf, tSelf * vU.y, k ); }
vec3 bump( vec3 N, vec3 n, vec3 p1, vec3 p2, vec2 d1, vec2 d2 ) { vec3 a = cross( p2, N ), b = cross( N, p1 ), T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y; float k = max( dot( T, T ), dot( B, B ) ); k = k > 0. ? inversesqrt( k ) : 0.; return normalize( T * k * n.x + B * k * n.y + N * n.z ); }
`;
const TREE_MAIN = /* glsl */`
{
  vec3 wp = vSLWorld, p1 = dFdx( wp ), p2 = dFdy( wp ); vec2 uv = vT, d1 = dFdx( uv ), d2 = dFdy( uv ); int K = int( vK.y + .5 ); float q = slIGN( gl_FragCoord.xy ); if ( q < vS.z || q >= vS.w ) discard;
  // the frame is rendered small and put together over time: sharper mips give the leaves back
  vec4 a = texture( tFA, vec3( uv, vK.x ), - .8 );
  if ( K == 0 ) { vec2 e1 = d1 * vec2( 1024., 512. ), e2 = d2 * vec2( 1024., 512. ); tLod = .5 * log2( max( max( dot( e1, e1 ), dot( e2, e2 ) ), 1. ) ); float al = a.a * ( 1. + min( tLod, 4. ) * .2 * smoothstep( .8, 2.6, tLod ) ); if ( al < mix( .45, fract( q * 7.31 + .37 ), clamp( tLod * .42 - .25, 0., 1. ) ) ) discard; }
  vec4 b = texture( tFB, vec3( uv, vK.x ), - .5 ); vec2 bn = b.rg * 2. - 1.; vec3 tn = vec3( bn, sqrt( max( 0., 1. - dot( bn, bn ) ) ) ), cn = normalize( vC.xyz ), fn = normalize( cross( p1, p2 ) ), alb = a.rgb * a.rgb; float ao = vS.x; bool fr = gl_FrontFacing; if ( ! fr ) fn = - fn;
  if ( K == 0 ) {
    vec3 fb2 = fr ? bump( fn, tn, p1, p2, d1, d2 ) : bump( fn, vec3( - tn.xy, tn.z ), p1, p2, d1, d2 ); fN = normalize( mix( fb2, cn, .62 ) ); alb *= ${TINT}vK.z ); ao *= mix( .5, 1., b.a ); alb *= mix( .5, 1.18, b.a ); tTrans = b.b * .75 * smoothstep( .05, .8, ao ); tBounce = ao * .8;
  } else {
    fN = bump( cn, tn, p1, p2, d1, d2 ); ao *= mix( .6, 1., b.a ); float n = slNoise( vec2( uv.y * 9. + vK.z * 40., wp.y * 2.7 ) ) * .6 + slNoise( vec2( uv.y * 31., wp.y * 9. ) ) * .4;
    if ( abs( vK.x - ${TEX.BARK_PINE}. ) < .5 ) alb = mix( alb, vec3( .47, .215, .095 ) * ( .35 + 3.2 * alb.g ), smoothstep( .22, .5, vC.w + ( n - .5 ) * .22 ) );
    else if ( abs( vK.x - ${TEX.BARK_BIRCH}. ) < .5 ) alb *= mix( vec3( .32, .28, .25 ), vec3( 1. ), smoothstep( .0, .12, vC.w + ( n - .5 ) * .12 ) );
    alb = mix( alb, vec3( .06, .085, .025 ), ( 1. - smoothstep( .0, .1, vC.w + n * .07 ) ) * smoothstep( .35, .7, n + cn.z * -.25 ) * .75 ); alb *= .75 + .5 * vK.z; tBounce = ao;
  }
  tSky = ao; tSelf = mix( 1., smoothstep( .0, .7, ao ), .55 ); diffuseColor.rgb = alb;
}
`;
const NORMAL = 'normal = normalize( ( viewMatrix * vec4( fN, 0. ) ).xyz );';
export function treeMaterial(lod1 = false) {
  return patchMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), {
    key: 'nature-tree' + (lod1 ? 1 : 0), uniforms: FU, defines: { SL_FOLIAGE: 'tTrans', SL_SKYVIS: 'tSky', SL_VIS: 'treeSun( vSLWorld, slN )' },
    vertexPars: TREE_V + 'uniform vec3 uSunDir;' + CROWN + 'uniform vec4 uVar[ ' + NV + ' ]; uniform vec2 uCrown[ ' + NV + ' ]; varying vec2 vU; uniform vec3 uEye; uniform vec4 uFade; varying vec2 vT; flat varying vec3 vK; varying vec4 vS; varying vec4 vC;',
    replaceVertex: { beginnormal_vertex: 'vec3 fNn; vec3 fPos = treePos( fNn ); vec3 objectNormal = fNn;', begin_vertex: /* glsl */`
      vec3 transformed = fPos; float fD = distance( iA.xyz, uEye ), fA = 1. - smoothstep( uFade.x, uFade.y, fD ), fB = 1. - smoothstep( uFade.z, uFade.w, fD );
      vT = uv; vK = vec3( fLayer, fKind, iB.z ); vS = ${lod1 ? 'vec4( aN.w, 0., fA, fB < 1. ? fB : 2. )' : 'vec4( aN.w, 0., -1., fA < 1. ? fA : 2. )'};
      float hr = clamp( ( fPos.y - iA.y ) / iC.y, 0., 1. ); vS.x *= mix( 1., .45 + .55 * smoothstep( .1, .9, hr ), iC.z ); vC = vec4( fNn, hr );
      vec3 rl = fPos - iA.xyz; vec4 iV = uVar[ int( iB.w + .5 ) ]; vec2 iW = uCrown[ int( iB.w + .5 ) ]; vU = vec2( max( 0., dot( - rl.xz, uSunDir.xz ) ) / max( dot( uSunDir.xz, uSunDir.xz ), .01 ) + .5, crownSun( rl.xz, hr, iV.x * .8 * iB.x, iV.w, iW ) );` },
    fragmentPars: TREE_F, fragment: { map_fragment: TREE_MAIN, normal_fragment_maps: NORMAL },
  });
}

// ---- impostors --------------------------------------------------------------------------------------------------------
/** Packed instance: iP = x, height, z in the tile, yaw; iQ = scale, tallness, tint, model + 32 * how dense the wood is. */
export const PACK_V = /* glsl */`
attribute vec4 iP; attribute vec4 iQ; uniform float uSpan; uniform vec3 uEye; vec4 iA, iB; float iM, iD;
void unpackTree() { iA = vec4( modelMatrix[3].xyz + vec3( iP.x * uSpan, iP.y * 655.35 - 20., iP.z * uSpan ), iP.w * 6.2831853 ); float s = ( .4 + 1.2 * iQ.x ) * ( 1. + .22 * smoothstep( 450., 1250., distance( modelMatrix[3].xz + iP.xz * uSpan, uEye.xz ) ) ); iB = vec4( s, s * ( .75 + .5 * iQ.y ), iQ.z, 0. ); float m = floor( iQ.w * 255. + .5 ); iD = floor( m / 32. ) / 7.; iM = m - floor( m / 32. ) * 32.; }
`;
const IMP_V = PACK_V + /* glsl */`
uniform vec4 uVar[ ${NV} ]; flat varying vec4 vF; flat varying vec4 vE; varying vec4 vQ; flat varying vec4 vI; varying vec3 vP; varying vec4 vR; flat varying vec2 vD;
const float EL[ 4 ] = float[ 4 ]( ${IMP.el.map((e) => e.toFixed(4)).join(', ')} );
float hv( vec4 v, float e ) { return v.z * cos( e ) + v.x * sin( e ); }
// card through the middle of the tree, facing direction d. Returns the offset from the world
vec3 card( vec3 d, vec2 co ) {
  vec4 v = uVar[ int( iM + .5 ) ]; float el = clamp( asin( clamp( d.y, -1., 1. ) ), -.6, 1.5 ), ea = max( el, 0. ), az = atan( d.x, d.z ) - iA.w;
  vec3 r = normalize( vec3( d.z, 0., - d.x ) + vec3( 1e-5, 0., 0. ) ), u = cross( d, r ); float sy = mix( iB.y, iB.x, sin( ea ) ), H = hv( v, abs( el ) ) * sy * 1.02, W = v.x * iB.x * 1.02; vec2 o = vec2( co.x * W, co.y * H );
  int k = ea < EL[ 1 ] ? 0 : ea < EL[ 2 ] ? 1 : 2; float f = ( ea - EL[ k ] ) / ( EL[ k + 1 ] - EL[ k ] ), a = fract( az / 6.2831853 ) * ${IMP.az}.;
  vF = vec4( floor( a ), smoothstep( .15, .85, fract( a ) ), float( k ), smoothstep( .15, .85, f ) );
  float py = o.y / sy, c = max( cos( el ), .25 ); vQ = vec4( co.x * 1.02, py * clamp( cos( EL[ k ] ) / c, .6, 1.7 ) / hv( v, EL[ k ] ), py * clamp( cos( EL[ k + 1 ] ) / c, .6, 1.7 ) / hv( v, EL[ k + 1 ] ), 0. );
  vec3 p = iA.xyz + vec3( 0., v.y * iB.y, 0. ) + r * o.x + u * o.y; vP = vec3( ( p.y - iA.y ) / ( ( v.y + v.z ) * iB.y ), 0., 0. ); vE = vec4( cos( iA.w ), sin( iA.w ), v.x * .8 * iB.x, 2. * W ); vR = vec4( r * o.x + u * o.y, 0. ); vD = normalize( d.xz + vec2( 1e-5, 0. ) ); return p;
}
`;
const IMP_UV = /* glsl */`
vec3 impUV( float q, float r ) { float az = mod( vF.x + ( q < vF.y ? 1. : 0. ), ${IMP.az}. ), up = r < vF.w ? 1. : 0., y = up > .5 ? vQ.z : vQ.y; vec2 f = vec2( vQ.x, y ) * .5 + .5; if ( abs( vQ.x ) > .985 || abs( y ) > .99 ) return vec3( -1. ); return vec3( ( az + f.x ) / ${IMP.az}., ( vF.z + up + f.y ) / 4., vI.x ); }
`;
const IMP_F = /* glsl */`
uniform sampler2DArray tIA; uniform sampler2DArray tIB; uniform float uPix; uniform vec4 uFit[ ${NV} ]; uniform vec2 uCrown[ ${NV} ];
flat varying vec4 vF; flat varying vec4 vE; varying vec4 vQ; flat varying vec4 vI; varying vec3 vP; varying vec4 vR; flat varying vec2 vD; flat varying float vFade;
vec3 fN = vec3( 0., 1., 0. ); float tTrans = 0., tSky = 1., tSelf = 1., tBounce = 1.;
${LESS}
${CROWN}
${IMP_UV}
`;
const IMP_MAIN = /* glsl */`
{
  float q = slIGN( gl_FragCoord.xy ); if ( q < vI.w || q >= vFade ) discard; float q2 = fract( q * 7.31 + .37 ), q3 = fract( q * 13.7 + .11 ); int m = int( vI.x + .5 );
  float dist = distance( vSLWorld, cameraPosition ), lod = clamp( log2( dist * uPix * ${IMP.w}. / vE.w ), 0., 4. ); vec3 uv = impUV( q2, q3 ); if ( uv.x < 0. ) discard;
  vec4 a = textureLod( tIA, uv, lod ); if ( a.a * uFit[ m ].w < mix( .42, fract( q * 5.17 + .2 ), clamp( lod * .8 + .1, 0., 1. ) ) ) discard; vec4 b = textureLod( tIB, uv, max( lod - 1., 0. ) );
  vec2 o = b.rg * 2. - 1.; vec3 n = vec3( o.x, 1. - abs( o.x ) - abs( o.y ), o.y ); float t = max( - n.y, 0. ); n.xz += vec2( n.x >= 0. ? - t : t, n.z >= 0. ? - t : t ); n = normalize( n ); fN = vec3( vE.x * n.x + vE.y * n.z, n.y, - vE.y * n.x + vE.x * n.z );
  vec3 alb = a.rgb * a.rgb * mix( vec3( 1. ), ${TINT}vI.z ), b.b ); tTrans = b.b * .7; tBounce = b.a * .8;
  float ao = b.a * mix( 1., .45 + .55 * smoothstep( .1, .9, vP.x ), vP.y ); tSky = ao; vec2 c2 = uCrown[ m ]; float cr = crownR( vP.x, vE.z, c2 ), sx = dot( vR.xz, vec2( vD.y, - vD.x ) ); vec2 rx = vec2( vD.y, - vD.x ) * sx + vD * sqrt( max( 0., cr * cr - sx * sx ) ) * mix( .5, 1., b.a );
  tSelf = mix( 1., smoothstep( .0, .7, b.a ), .55 ) * crownSun( rx, vP.x, vE.z, vP.z, c2 );
  // past the last shadow cascade a wood still shades its own feet
  tSelf *= mix( 1., smoothstep( - .1, .8, vP.x + uSunDir.y * .5 ), vP.y * smoothstep( 380., 560., dist ) * .85 ); diffuseColor.rgb = alb;
}
`;
/** One texel holds many leaves that face all ways, so its mean normal gives too little light against the sun. */
const IMP_AFTER = /* glsl */`
{ vec4 ft = uFit[ int( vI.x + .5 ) ]; reflectedLight.indirectDiffuse *= ft.z;
#if NUM_DIR_LIGHTS > 0
float nl = dot( fN, uSunDir ), wr = clamp( ( nl + .8 ) / 1.8, 0., 1. ) - clamp( nl, 0., 1. ); reflectedLight.directDiffuse = reflectedLight.directDiffuse * ft.x + uSunCol * slVis * wr * ft.y * diffuseColor.rgb * .318;
#endif
}
`;
/** far: the groves of the far view, which hide where near tiles are loaded (uMask) and the eye is close. */
export function impostorMaterial(far = null) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  return patchMaterial(m, {
    key: 'nature-impostor' + (far ? '-far' : ''), uniforms: { ...FU, uSpan: { value: far ? 2048 : 256 }, ...(far || {}) }, defines: { SL_FOLIAGE: 'tTrans', SL_SKYVIS: 'tSky', SL_VIS: '( slSunVis( vSLWorld + uSunDir * vR.w, slN ) * tSelf )' },
    vertexPars: IMP_V + 'uniform vec4 uFade; uniform vec4 uFar; uniform vec3 uSunDir; flat varying float vFade;' + (far ? 'uniform sampler2D uMask;' : ''),
    replaceVertex: { beginnormal_vertex: 'vec3 objectNormal = vec3( 0., 1., 0. );', begin_vertex: /* glsl */`
      unpackTree(); vec4 iVv = uVar[ int( iM + .5 ) ]; vec3 iMid = iA.xyz + vec3( 0., iVv.y * iB.y, 0. ); float fD = distance( iA.xyz, uEye );
      ${far ? 'float off = texelFetch( uMask, clamp( ivec2( floor( ( iA.xz + 8192. ) / 256. ) ), ivec2( 0 ), ivec2( 63 ) ), 0 ).r, fB = off > .5 ? 1. - smoothstep( uFar.z, uFar.w, fD ) : 0.; vFade = 2.;' : 'float fB = 1. - smoothstep( uFade.z, uFade.w, fD ); vFade = fD > uFar.x ? 1. - smoothstep( uFar.x, uFar.y, fD ) : 2.;'}
      vec3 transformed = fB >= 1. || vFade <= 0. ? iA.xyz - vec3( 0., 90., 0. ) : card( normalize( uEye - iMid ), position.xy );
      vI = vec4( iM, 0., iB.z, fB ); vP.y = iD; vR.w = max( 0., - dot( vR.xz, uSunDir.xz ) ) / max( dot( uSunDir.xz, uSunDir.xz ), .01 ) + .6; vP.z = iVv.w; transformed -= modelMatrix[3].xyz;` },
    fragmentPars: IMP_F, fragment: { map_fragment: IMP_MAIN, normal_fragment_maps: NORMAL, lights_fragment_end: IMP_AFTER },
  });
}
/** Solid cloud of leaves for the two sharp shadow cascades. */
export function casterMaterial() { return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { SL_NO_ATMOS: 1 }, uniforms: { ...FU, uTime: U.uTime }, vertexShader: TREE_V + 'void main() { vec3 n; gl_Position = projectionMatrix * viewMatrix * vec4( treePos( n ), 1. ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 1. ); }' }); }
/** The picture of the tree as seen from the sun, for the two wide cascades. */
export function impostorDepthMaterial() {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { SL_NO_ATMOS: 1 }, uniforms: { ...FU, uSunDir: U.uSunDir, uSpan: { value: 256 } },
    vertexShader: IMP_V + 'uniform vec3 uSunDir; void main() { unpackTree(); vec3 p = card( normalize( uSunDir ), position.xy ); vI = vec4( iM, 0., 0., 0. ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }',
    fragmentShader: 'precision highp sampler2DArray; uniform sampler2DArray tIA; flat varying vec4 vF; flat varying vec4 vE; varying vec4 vQ; flat varying vec4 vI; varying vec3 vP; varying vec4 vR; flat varying vec2 vD;' + IMP_UV + 'void main() { vec3 uv = impUV( .5, .5 ); if ( uv.x < 0. || textureLod( tIA, uv, 1. ).a < .4 ) discard; gl_FragColor = vec4( 1. ); }' });
}

/** Photographs every model from all sides into two texture arrays. A: albedo + coverage. B (half size): normal, leaf share, occlusion. */
export function bakeImpostors(renderer, trees, SS = 4) {
  const W = IMP.az * IMP.w, H = 4 * IMP.h, L0 = Math.floor(Math.log2(SS)), old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc);
  const big = new THREE.WebGLRenderTarget(W * SS, H * SS, { count: 2, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  const arr = (w, h) => { const rt = new THREE.WebGLArrayRenderTarget(w, h, trees.length, { depthBuffer: false }), t = rt.texture; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; return rt; };
  const outA = arr(W, H), outB = arr(W / 2, H / 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { ...FU, uV: { value: new THREE.Vector4() } },
    vertexShader: /* glsl */`in vec4 aN; in vec4 aD; in vec2 aF; uniform vec4 uV; out vec2 vT; flat out vec2 vK; out vec4 vC; out vec3 vM;
      const float EL[ 4 ] = float[ 4 ]( ${IMP.el.map((e) => e.toFixed(4)).join(', ')} );
      void main() { float K = floor( aD.x / 32. + .01 ), e = EL[ int( aF.y ) ], a = aF.x / ${IMP.az}. * 6.2831853; vec3 d = vec3( sin( a ) * cos( e ), sin( e ), cos( a ) * cos( e ) ), r = vec3( cos( a ), 0., - sin( a ) ), u = cross( d, r ), p = position - vec3( 0., uV.y, 0. ); vT = uv; vK = vec2( aD.x - K * 32., K ); vC = aN; vM = position;
        float zr = uV.x + uV.z + 1., x = dot( p, r ) / uV.x, y = dot( p, u ) / ( uV.z * cos( e ) + uV.x * sin( e ) ), z = dot( p, d ) / zr;
        gl_Position = vec4( ( aF.x + x * .5 + .5 ) / ${IMP.az}. * 2. - 1., ( aF.y + y * .5 + .5 ) / 4. * 2. - 1., 0., 1. );
        #ifdef USE_REVERSED_DEPTH_BUFFER
        gl_Position.z = z * .5 + .5;
        #else
        gl_Position.z = - z;
        #endif
      }`,
    fragmentShader: /* glsl */`precision highp float; precision highp sampler2DArray; uniform sampler2DArray tFA; uniform sampler2DArray tFB; uniform vec4 uV; in vec2 vT; flat in vec2 vK; in vec4 vC; in vec3 vM; layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB;
      vec3 bump( vec3 N, vec3 n, vec3 p1, vec3 p2, vec2 d1, vec2 d2 ) { vec3 a = cross( p2, N ), b = cross( N, p1 ), T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y; float k = max( dot( T, T ), dot( B, B ) ); k = k > 0. ? inversesqrt( k ) : 0.; return normalize( T * k * n.x + B * k * n.y + N * n.z ); }
      void main() { int K = int( vK.y + .5 ); vec3 p1 = dFdx( vM ), p2 = dFdy( vM ); vec2 d1 = dFdx( vT ), d2 = dFdy( vT ); vec4 a = texture( tFA, vec3( vT, vK.x ) ), b = texture( tFB, vec3( vT, vK.x ) ); if ( K == 0 && a.a < .42 ) discard;
        vec2 bn = b.rg * 2. - 1.; vec3 tn = vec3( bn, sqrt( max( 0., 1. - dot( bn, bn ) ) ) ), cn = normalize( vC.xyz ), fn = normalize( cross( p1, p2 ) ), N; float ao = vC.w, hr = vM.y / ( uV.y + uV.z ); bool fr = gl_FrontFacing; if ( ! fr ) fn = - fn; vec3 al = a.rgb * a.rgb;
        if ( K == 0 ) { N = normalize( mix( fr ? bump( fn, tn, p1, p2, d1, d2 ) : bump( fn, vec3( - tn.xy, tn.z ), p1, p2, d1, d2 ), cn, .62 ) ); al *= mix( .5, 1.18, b.a ); ao *= mix( .5, 1., b.a ); }
        else { N = bump( cn, tn, p1, p2, d1, d2 ); ao *= mix( .6, 1., b.a ); if ( abs( vK.x - ${TEX.BARK_PINE}. ) < .5 ) al = mix( al, vec3( .47, .215, .095 ) * ( .35 + 3.2 * al.g ), smoothstep( .22, .5, hr ) ); else if ( abs( vK.x - ${TEX.BARK_BIRCH}. ) < .5 ) al *= mix( vec3( .32, .28, .25 ), vec3( 1. ), smoothstep( .0, .12, hr ) ); }
        vec3 q = N / ( abs( N.x ) + abs( N.y ) + abs( N.z ) ); vec2 o = q.y >= 0. ? q.xz : ( 1. - abs( q.zx ) ) * vec2( q.x >= 0. ? 1. : -1., q.z >= 0. ? 1. : -1. ); oA = vec4( sqrt( min( al, vec3( 1. ) ) ), 1. ); oB = vec4( o * .5 + .5, K == 0 ? b.b : 0., ao ); }` });
  const res = (n) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { SL_NO_ATMOS: 1 }, uniforms: { t: { value: big.textures[n] }, tA: { value: big.textures[0] } }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D t; uniform sampler2D tA; void main() { float a = textureLod( tA, vUv, ${L0.toFixed(1)} ).a; vec2 g = vec2( ${IMP.az}., 4. ), c = ( floor( vUv * g ) + .5 ) / g; vec4 r = ${n ? 'vec4( .5, .5, .4, .7 )' : 'vec4( .3 )'};
      for ( int m = ${L0 + n}; m < 8; m ++ ) { vec2 h = max( vec2( .5 ) / g - exp2( float( m ) ) * .5 / vec2( ${W * SS}., ${H * SS}. ), vec2( 0. ) ), u = clamp( vUv, c - h, c + h ); float w = textureLod( tA, u, float( m ) ).a; if ( w > .02 ) { r = textureLod( t, u, float( m ) ) / w; break; } } gl_FragColor = ${n ? 'r' : 'vec4( r.rgb, a )'}; }` });
  const mA = res(0), mB = res(1), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const full = new THREE.Mesh(tri, mA), fs = new THREE.Scene(); full.frustumCulled = false; fs.add(full);
  const fr = new Float32Array(IMP.az * 8); for (let e = 0; e < 4; e++) for (let a = 0; a < IMP.az; a++) { fr[(e * IMP.az + a) * 2] = a; fr[(e * IMP.az + a) * 2 + 1] = e; } const aF = new THREE.InstancedBufferAttribute(fr, 2); renderer.setClearColor(0x000000, 0);
  trees.forEach((t, i) => {
    const G0 = t.shot || t.lods[0], g = new THREE.InstancedBufferGeometry(); g.index = G0.index; for (const k of ['position', 'aN', 'uv', 'aD']) g.setAttribute(k, G0.getAttribute(k)); g.setAttribute('aF', aF); g.instanceCount = IMP.az * 4; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
    mat.uniforms.uV.value.copy(FU.uVar.value[i]); renderer.setRenderTarget(big); renderer.clear(true, true, false); renderer.render(scene, cam); scene.remove(mesh);
    for (const [rt, m] of [[outA, mA], [outB, mB]]) { rt.texture.mipmapsAutoUpdate = i === trees.length - 1; full.material = m; renderer.setRenderTarget(rt, i); renderer.render(fs, cam); }
  });
  renderer.setClearColor(cc, ca); renderer.setRenderTarget(old); mat.dispose(); mA.dispose(); mB.dispose(); tri.dispose(); big.dispose(); FU.tIA.value = outA.texture; FU.tIB.value = outB.texture; return { rtA: outA, rtB: outB };
}
