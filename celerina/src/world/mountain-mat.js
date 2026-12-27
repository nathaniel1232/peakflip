// The two materials of everything on the slopes (solid and cloth), their shadow casters, and the instance layout they share.
// iA x y z yaw | iB scale xyz, height gained per metre of local x | iC colour, fade, seed, free | iD atlas rectangle | iE bend x z, pitch, roll
import * as THREE from 'three';
import { U, patchMaterial, snowy } from '../render/globals.js';
import { FU } from './forest-mat.js';

export const S = 20;   // floats per instance
const VERT = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; attribute vec4 iE; attribute vec4 aC; attribute vec4 aM; attribute vec3 aAx;
uniform float uPix; uniform vec4 uWind; uniform vec3 uEye;
float mK = 1.; vec3 mN = vec3( 0., 1., 0. );
vec3 mPlace( vec3 p, vec3 n, float thin ) {
  vec3 o = p - aAx; float r = length( o ); if ( r > 1e-5 && r < .2 ) { vec3 q = aAx * iB.xyz; q.xz = vec2( cos( iA.w ) * q.x + sin( iA.w ) * q.z, cos( iA.w ) * q.z - sin( iA.w ) * q.x ); float w = max( thin * distance( ( modelMatrix * vec4( iA.xyz + q, 1. ) ).xyz, uEye ) * uPix, .004 ); if ( w > r ) { mK = w / r; o *= mK; } p = aAx + o; }
  p *= iB.xyz; n /= iB.xyz;
#ifdef M_CLOTH
  { float t = uTime * ( 3.6 + uWind.z * 2.6 ), h = iC.z * 6.28, k = aM.w * ( .25 + uWind.z * 1.15 ), a = t + h - p.x * 3.4 + p.y * .8; p.z += k * ( .13 * sin( a ) + .055 * sin( a * 2.3 + 1. ) ); n = normalize( n + vec3( 1., 0., 0. ) * k * .42 * cos( a ) * ( n.z < 0. ? -1. : 1. ) ); }
#endif
  float c = cos( iE.z ), s = sin( iE.z ); p.yz = vec2( c * p.y + s * p.z, c * p.z - s * p.y ); n.yz = vec2( c * n.y + s * n.z, c * n.z - s * n.y );
  c = cos( iE.w ); s = sin( iE.w ); p.xy = vec2( c * p.x - s * p.y, s * p.x + c * p.y ); n.xy = vec2( c * n.x - s * n.y, s * n.x + c * n.y );
  float rise = iB.w * p.x; c = cos( iA.w ); s = sin( iA.w ); p.xz = vec2( c * p.x + s * p.z, c * p.z - s * p.x ); n.xz = vec2( c * n.x + s * n.z, c * n.z - s * n.x );
#ifdef M_CLOTH
  p.xz += iE.xy * p.y; p.y *= sqrt( max( .05, 1. - dot( iE.xy, iE.xy ) ) );
#else
  rise += aM.w * dot( iE.xy, p.xz );
#endif
  p.y += rise; mN = normalize( n ); return iA.xyz + p;
}
vec3 mTint( float f ) { vec3 v = vec3( floor( f / 65536. ), mod( floor( f / 256. ), 256. ), mod( f, 256. ) ) / 255.; return v * v; }
`;
const VPARS = VERT + 'varying vec3 vMC; varying vec4 vMM; varying vec2 vMU; varying vec4 vMR; varying vec3 vML; varying float vMF;\n';
const VMAIN = { beginnormal_vertex: 'vec3 mP = mPlace( position, normal, .46 ); vec3 objectNormal = mN;', begin_vertex: /* glsl */`
  vec3 transformed = mP; vMC = aC.rgb * aC.rgb; vMM = vec4( aM.xy, aM.z * 16., iC.z ); vMU = uv; vMR = iD; vML = position; vMF = iC.y; { float kd = floor( vMM.z + .5 ); if ( kd == 1. || kd == 5. || kd == 6. ) vMC *= mTint( iC.x ); }
  // a pole that had to be widened to a pixel is thinned out by the dither instead
  if ( mK > 1.01 ) vMF = vMF < - .5 ? vMF : min( vMF, clamp( 2. / mK, .45, 1. ) );` };
const FPARS = /* glsl */`
uniform sampler2D tAtlas; varying vec3 vMC; varying vec4 vMM; varying vec2 vMU; varying vec4 vMR; varying vec3 vML; varying float vMF; float mRough = .6, mMetal = 0., mSnow = 0.; vec3 mBump = vec3( 0. );
#ifdef M_CLOTH
uniform sampler2D tNet;
#endif
`;
const SURF = /* glsl */`
{
  float ig = slIGN( gl_FragCoord.xy ); if ( vMF < - .5 ? ig < vMF + 2. : ig >= vMF ) discard; int kd = int( vMM.z + .5 ); vec3 col = vMC; mRough = vMM.x; mMetal = vMM.y; float sd = vMM.w;
#ifdef M_CLOTH
  if ( kd == 5 ) { float a = texture( tNet, vMU, -.6 ).a; if ( ig * .92 + .04 >= a * 1.25 ) discard; }
#endif
  if ( kd == 2 ) { vec2 tu = clamp( vMU, 0., 1. );
#ifdef M_CLOTH
    if ( ! gl_FrontFacing ) tu.x = 1. - tu.x;
#endif
    vec4 t = texture( tAtlas, vMR.xy + tu * vMR.zw, -.7 ); col = t.rgb; }
  else if ( kd == 3 ) { // wood: long grain, darker knots, greyed by the weather
    vec2 g = vec2( vMU.x * 1.5 + sd * 17., vMU.y * 34. ); float a = slNoise( g ) * .55 + slNoise( g * vec2( 3.1, 2.7 ) + 5. ) * .45, b = slNoise( vec2( vMU.x * .9 + sd * 9., vMU.y * 5. ) ); col *= mix( .55, 1.28, a ) * mix( .82, 1.12, b ); col = mix( col, vec3( .19, .18, .165 ) * ( .6 + .8 * a ), .38 * smoothstep( .35, .8, b ) ); mRough = .78 + .16 * a; mBump = vec3( 0., ( a - .5 ) * .22, 0. );
  }
  else if ( kd == 4 ) { if ( vML.y < .04 && ig > smoothstep( - .035, .035, vML.y ) + .02 ) discard; mSnow = 1.; float q = slNoise( vSLWorld.xz * 9. + vSLWorld.y * 5. ), w = slNoise( vSLWorld.zx * 27. ); col = vec3( .89, .913, .943 ); mBump = vec3( q - .5, 0., w - .5 ) * .16; }
  else if ( kd == 6 ) { float st = vMU.x * 14., f = abs( fract( st ) - .5 ); col *= .86 + .2 * smoothstep( .02, .12, f ); mBump = vec3( 0. ); col = mix( col, col * .55 + .05, .5 * smoothstep( .6, .0, vML.y ) * slNoise( vec2( st, vML.y * 9. ) ) ); }
  else if ( kd != 5 ) { float q = slNoise( vML.xy * vec2( 23., 5. ) + sd * 11. + vML.z * 7. ), w = slNoise( vSLWorld.xz * 2.1 + vSLWorld.y * 3.3 ); col *= .84 + .24 * q; mRough = clamp( mRough + ( w - .5 ) * .22 + ( q - .5 ) * .12, .16, 1. ); }
  // a little grime near the snow, frost where the wind packs it
  if ( kd < 4 ) { float fr = smoothstep( .74, 1.05, slNoise( vSLWorld.xy * 3.1 + vSLWorld.z * 2.3 ) + smoothstep( .55, .0, vML.y ) * .22 ) * uSnowCover * .5; col = mix( col, vec3( .84, .88, .93 ), fr * ( kd == 2 ? .15 : .5 ) ); mRough = mix( mRough, .9, fr ); mMetal *= 1. - fr; }
  diffuseColor.rgb = col;
}
`;
const common = (key, cloth) => ({
  key, vertexPars: ( '#define M_ID 1\nuniform float uTime;\n' ) + VPARS, replaceVertex: VMAIN, fragmentPars: FPARS,
  fragment: { map_fragment: SURF, roughnessmap_fragment: 'roughnessFactor = mRough;', metalnessmap_fragment: 'metalnessFactor = mMetal;', normal_fragment_maps: 'if ( mBump != vec3( 0. ) ) normal = normalize( normal + mat3( viewMatrix ) * mBump );',
    lights_fragment_end: '\n#if NUM_DIR_LIGHTS > 0\n{ vec3 wn = normalize( normal * mat3( viewMatrix ) ); float nl = dot( wn, uSunDir ), wr = clamp( ( nl + .3 ) / 1.3, 0., 1. ) - clamp( nl, 0., 1. ); reflectedLight.directDiffuse += uSunCol * slVis * wr * vec3( .42, .56, .78 ) * diffuseColor.rgb * mSnow * .16; }\n#endif\n' },
  uniforms: { tAtlas: { value: null }, uPix: FU.uPix, uWind: FU.uWind, uEye: FU.uEye, ...(cloth ? { tNet: { value: null } } : {}) }, defines: cloth ? { M_CLOTH: 1 } : {},
});
/** The solid material: metal, paint, wood, foam, printed panels, settled snow. */
export function solidMaterial(atlas) { const p = common('mountain-solid', false); p.uniforms.tAtlas.value = atlas.tex; return snowy(patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff }), p), 0.55); }
/** Nets, banners, flags. Light shines through. */
export function clothMaterial(atlas) { const p = common('mountain-cloth', true); p.uniforms.tAtlas.value = atlas.tex; p.uniforms.tNet.value = atlas.net; p.defines.SL_FOLIAGE = '0.45'; return patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }), p); }
export function depthMaterial(atlas, cloth) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { SL_NO_ATMOS: 1, ...(cloth ? { M_CLOTH: 1 } : {}) }, uniforms: { uPix: FU.uPix, uWind: FU.uWind, uEye: FU.uEye, uTime: U.uTime, tNet: { value: atlas.net } },
    vertexShader: 'uniform float uTime;\n' + VERT + 'varying vec2 vU; varying float vK; void main() { vU = uv; vK = floor( aM.z * 16. + .5 ); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( mPlace( position, normal, 0. ), 1. ); }',
    fragmentShader: cloth ? 'uniform sampler2D tNet; varying vec2 vU; varying float vK; void main() { if ( vK == 5. && texture2D( tNet, vU ).a < .42 ) discard; gl_FragColor = vec4( 1. ); }' : 'void main() { gl_FragColor = vec4( 1. ); }' });
}
