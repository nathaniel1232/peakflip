// Global lighting hooks. Importing this module patches three.js shader chunks ONCE, before any material
// compiles, so that every built-in material (Standard, Physical, Lambert, Basic, Points, Sprite) gets:
//   - one key light (sun or moon) with 4 shadow cascades, long range mountain shadows and cloud shadows
//   - snow bounce light, street lamp light and interior ambient
//   - aerial perspective and fog
//   - optional snow cover (defines.SL_SNOW) and foliage translucency (defines.SL_FOLIAGE)
//
// Rules for other modules:
//   - use MeshStandardMaterial / MeshPhysicalMaterial normally; everything above is automatic
//   - to customise a material use patchMaterial(), never assign onBeforeCompile yourself
//   - custom ShaderMaterials: `#include <fog_pars_vertex>` + `#include <fog_vertex>` (needs mvPosition) and
//     `#include <fog_pars_fragment>` + `#include <fog_fragment>`; then slSunVis(), slAmbientAt() etc. are available
//   - materials that must ignore atmosphere (sky, post): defines: { SL_NO_ATMOS: 1 }

import * as THREE from 'three';
import { POLY } from './look.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** 1x1 float texture used until the real maps exist, so no sampler is ever unbound. */
function px(r, g, b, a) {
  const t = new THREE.DataTexture(new Float32Array([r, g, b, a]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true; return t;
}
function emptyShadow() {
  const t = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter; return t;
}

/** Shared uniforms. Change .value (never replace the object). */
export const U = {
  uTime: { value: 0 },
  uRes: { value: new THREE.Vector4(1, 1, 1, 1) },          // render target w, h, 1/w, 1/h
  uSunDir: { value: v3(0.3, 0.6, 0.5).normalize() },       // direction towards the key light (sun or moon)
  uSunCol: { value: new THREE.Color(3.6, 3.4, 3.1) },      // key light irradiance at ground
  uSkyAmb: { value: new THREE.Color(0.35, 0.45, 0.65) },   // average sky irradiance from above
  uAtmosOn: { value: 1 },
  uMip: { value: 0 },                                      // how much sharper textures are read, because the scene is drawn smaller than the picture
  uAP: { value: px(0, 0, 0, 1) },                          // aerial perspective atlas, 32 slices of 32x32
  uAPP: { value: new THREE.Vector4(40000, 32, 0, 0) },     // max distance, slices
  uShadowOn: { value: 0 },
  uShadowMap: { value: emptyShadow() },
  uShadowMat: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] },
  uShadowTexel: { value: new THREE.Vector4(0.02, 0.06, 0.2, 0.6) }, // metres per texel per cascade
  uShadowBias: { value: new THREE.Vector4(0, 0, 0, 0) },
  uTerrShadow: { value: px(-1e4, 1, -1e4, 1) },            // rg: previous shadow height + penumbra, ba: next
  uTSMix: { value: 1 },
  uWorldRect: { value: new THREE.Vector4(-8192, -8192, 1 / 16384, 1 / 16384) },
  uCloudShadow: { value: px(1, 1, 1, 1) },                 // transmittance to the sun, tiled
  uCloudP: { value: new THREE.Vector4(1 / 9000, 0, 0, 0) },// 1/tile size, offset x, offset z, strength
  uLampMap: { value: px(0, 0, 0, 0) },                     // rgb: street light irradiance, a: ground height
  uLampRect: { value: new THREE.Vector4(0, 0, 1, 1) },     // x0, z0, 1/w, 1/h
  uLampOn: { value: 0 },
  uIntMat: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, // world -> unit box
  uIntCol: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, // rgb ambient, a: on
  uSnowCover: { value: 0 },                                // global snow cover amount for SL_SNOW materials
  uFrame: { value: 0 },                                    // frame counter 0..63, moves dither patterns so the temporal pass averages them
  uNight: { value: 0 },                                    // 0 day .. 1 night, for windows and lamps
  // low poly look only
  uPolyFog: { value: new THREE.Vector4(0.7, 0.8, 0.9, 1 / 2600) },  // colour of the horizon, 1 / distance
  uGroundAmb: { value: new THREE.Color(0.4, 0.4, 0.36) },  // light that comes back from the ground
  uPLn: { value: 0 },                                      // lamps in use, and for each: place + 1 / range^2, colour, direction + cosine of the half angle (-2: all round)
  uPLp: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -500, 0, 1)) }, uPLc: { value: Array.from({ length: 6 }, () => v3()) }, uPLd: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1, 0, -2)) },
};
for (const m of U.uIntMat.value) m.makeTranslation(1e6, 1e6, 1e6);

// ---------------------------------------------------------------------------------------------------------------
const PARS_COMMON = /* glsl */`
uniform float uTime;
uniform vec4 uRes;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;
uniform float uAtmosOn;
uniform highp sampler2D uAP;
uniform vec4 uAPP;
uniform float uShadowOn;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMat[ 4 ];
uniform vec4 uShadowTexel;
uniform vec4 uShadowBias;
uniform highp sampler2D uTerrShadow;
uniform float uTSMix;
uniform vec4 uWorldRect;
uniform sampler2D uCloudShadow;
uniform vec4 uCloudP;
uniform highp sampler2D uLampMap;
uniform vec4 uLampRect;
uniform float uLampOn;
uniform mat4 uIntMat[ 3 ];
uniform vec4 uIntCol[ 3 ];
uniform float uSnowCover;
uniform float uNight;
uniform float uFrame;

float slHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float slNoise( vec2 p ) {
	vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( slHash( i ), slHash( i + vec2( 1., 0. ) ), f.x ), mix( slHash( i + vec2( 0., 1. ) ), slHash( i + vec2( 1., 1. ) ), f.x ), f.y );
}
float slFbm( vec2 p ) { return slNoise( p ) * 0.5 + slNoise( p * 2.03 + 17.1 ) * 0.25 + slNoise( p * 4.1 + 5.3 ) * 0.125 + 0.0625; }
float slIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p + 5.588238 * uFrame, vec2( 0.06711056, 0.00583715 ) ) ) ); }

// 1 when the point sees the key light past the mountains, 0 in mountain shadow
float slTerrainSun( vec3 wp ) {
	vec2 uv = ( wp.xz - uWorldRect.xy ) * uWorldRect.zw;
	vec4 s = texture( uTerrShadow, clamp( uv, 0.001, 0.999 ) );
	float a = smoothstep( - s.g, s.g, wp.y - s.r + s.g * 0.35 );
	float b = smoothstep( - s.a, s.a, wp.y - s.b + s.a * 0.35 );
	vec2 e = abs( uv - 0.5 );
	return mix( mix( a, b, uTSMix ), 1.0, smoothstep( 0.485, 0.499, max( e.x, e.y ) ) );
}
float slCloudSun( vec3 wp ) {
	if ( uCloudP.w <= 0.0 ) return 1.0;
	vec2 uv = ( wp.xz + uSunDir.xz / max( uSunDir.y, 0.12 ) * 1800.0 ) * uCloudP.x + uCloudP.yz;
	return mix( 1.0, texture( uCloudShadow, uv ).r, uCloudP.w );
}
float slPCF3( vec2 uvA, float z ) {
	const float SZ = 4096.0;
	vec2 uv = uvA * SZ; vec2 base = floor( uv + 0.5 ); float s = uv.x + 0.5 - base.x, t = uv.y + 0.5 - base.y; base = ( base - 0.5 ) / SZ;
	float uw0 = 3. - 2. * s, uw1 = 1. + 2. * s, vw0 = 3. - 2. * t, vw1 = 1. + 2. * t;
	float u0 = ( ( 2. - s ) / uw0 - 1. ) / SZ, u1 = ( s / uw1 + 1. ) / SZ, v0 = ( ( 2. - t ) / vw0 - 1. ) / SZ, v1 = ( t / vw1 + 1. ) / SZ;
	return ( uw0 * vw0 * texture( uShadowMap, vec3( base + vec2( u0, v0 ), z ) ) + uw1 * vw0 * texture( uShadowMap, vec3( base + vec2( u1, v0 ), z ) )
		+ uw0 * vw1 * texture( uShadowMap, vec3( base + vec2( u0, v1 ), z ) ) + uw1 * vw1 * texture( uShadowMap, vec3( base + vec2( u1, v1 ), z ) ) ) / 16.;
}
// Cascaded shadow lookup with a blended seam. wn is the world normal used for normal offset bias.
float slCas( int i, vec3 wp, vec3 wn, out float m ) {
	float tx = uShadowTexel[ i ]; vec3 sc = ( uShadowMat[ i ] * vec4( wp + wn * tx * ( i < 2 ? 3.2 : 2.3 ), 1. ) ).xyz; vec2 e = abs( sc.xy - 0.5 ); m = max( e.x, e.y );
	if ( m >= 0.492 ) return 1.0;
	vec2 uv = sc.xy * 0.5 + vec2( float( i & 1 ), float( i >> 1 ) ) * 0.5; float z = sc.z + uShadowBias[ i ];
	#ifdef SL_VERTEX_LIGHT
	return slPCF3( uv, z );
	#else
	float a = slIGN( gl_FragCoord.xy ) * 6.2832; return slPCF3( uv + vec2( cos( a ), sin( a ) ) * ( i < 2 ? 1.15 : .7 ) / 4096.0, z );
	#endif
}
float slCSM( vec3 wp, vec3 wn ) {
	if ( uShadowOn < 0.5 ) return 1.0;
	float m, w = 1.0, r = 0.0;
	for ( int i = 0; i < 4; i ++ ) {
		float s = slCas( i, wp, wn, m );
		if ( m < 0.49 ) { float k = 1.0 - smoothstep( 0.43, 0.49, m ); r += w * k * s; w *= 1.0 - k; if ( w < 0.01 ) return r / ( 1.0 - w ); }
	}
	return r + w;
}
float slSunVis( vec3 wp, vec3 wn ) {
	float s = slTerrainSun( wp + wn * 0.4 ) * slCloudSun( wp );
	if ( s > 0.002 ) s *= slCSM( wp, wn );
	return s;
}
// 0 outside, 1 inside one of the active interior volumes; col receives its ambient irradiance
float slInterior( vec3 wp, out vec3 col ) {
	col = vec3( 0. ); float k = 0.;
	for ( int i = 0; i < 3; i ++ ) {
		if ( uIntCol[ i ].a > 0.0 ) {
			vec3 q = abs( ( uIntMat[ i ] * vec4( wp, 1. ) ).xyz );
			float m = 1. - smoothstep( 0.965, 1.0, max( q.x, max( q.y, q.z ) ) );
			if ( m > k ) { k = m; col = uIntCol[ i ].rgb; }
		}
	}
	return k;
}
vec3 slLamps( vec3 wp, vec3 wn ) {
	if ( uLampOn <= 0.001 ) return vec3( 0. );
	vec2 uv = ( wp.xz - uLampRect.xy ) * uLampRect.zw;
	if ( uv.x <= 0. || uv.y <= 0. || uv.x >= 1. || uv.y >= 1. ) return vec3( 0. );
	vec4 l = texture( uLampMap, uv );
	float h = wp.y - l.a;
	return l.rgb * uLampOn * ( 0.55 + 0.45 * wn.y ) * exp( - max( h - 3.0, 0. ) * 0.16 );
}
// Extra irradiance from sunlit snow around the point (light comes from below) plus street lamps
vec3 slAmbientExtra( vec3 wp, vec3 wn ) {
	float g = slTerrainSun( wp + vec3( 0., 1., 0. ) ) * slCloudSun( wp );
	vec3 bounce = uSunCol * vec3( .17, .165, .14 ) * max( uSunDir.y, 0. ) * g * ( 0.5 - 0.5 * wn.y );
	return bounce + slLamps( wp, wn );
}
vec4 slAerial( vec2 suv, float dist ) {
	float N = uAPP.y, w = sqrt( clamp( dist / uAPP.x, 0., 1. ) ) * N - 1.0;
	float u = clamp( suv.x, 0.5 / 32., 1. - 0.5 / 32. ), v = clamp( suv.y, 0.5 / 32., 1. - 0.5 / 32. );
	if ( w <= 0. ) { vec4 a = texture( uAP, vec2( u / N, v ) ); float t = clamp( ( w + 1. ) , 0., 1. ); t *= t; return mix( vec4( 0., 0., 0., 1. ), a, t ); }
	float i = min( floor( w ), N - 2. );
	return mix( texture( uAP, vec2( ( i + u ) / N, v ) ), texture( uAP, vec2( ( i + 1. + u ) / N, v ) ), w - i );
}
`;

const VERT_PARS = /* glsl */`
#ifndef SL_NO_ATMOS
	varying vec3 vSLWorld;
#endif
`;
const VERT = /* glsl */`
#ifndef SL_NO_ATMOS
	vSLWorld = ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );
#endif
`;
const FRAG_PARS = /* glsl */`
#ifndef SL_NO_ATMOS
	varying vec3 vSLWorld;
	${PARS_COMMON}
#endif
`;
const FRAG_FOG = /* glsl */`
#ifndef SL_NO_ATMOS
	if ( uAtmosOn > 0.5 ) {
		vec4 slA = slAerial( gl_FragCoord.xy * uRes.zw, distance( vSLWorld, cameraPosition ) );
		#ifdef SL_ADDITIVE
			gl_FragColor.rgb *= slA.a;
		#else
			gl_FragColor.rgb = gl_FragColor.rgb * slA.a + slA.rgb;
		#endif
	}
#endif
`;

const DIR_LIGHT = /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight = directionalLights[ 0 ];
	getDirectionalLightInfo( directionalLight, directLight );
	#ifndef SL_NO_ATMOS
		vec3 slN = normalize( geometryNormal * mat3( viewMatrix ) );
		#ifndef SL_VIS
			#define SL_VIS slSunVis( vSLWorld, slN )
		#endif
		float slVis = SL_VIS;
		directLight.color *= slVis;
		#ifdef SL_FOLIAGE
			reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( diffuseColor.rgb ) * saturate( dot( - geometryNormal, directLight.direction ) * 0.6 + 0.25 ) * float( SL_FOLIAGE );
		#endif
	#endif
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;

const AMBIENT = /* glsl */`
#if ! defined( SL_NO_ATMOS ) && defined( RE_IndirectDiffuse )
	{
		vec3 slNw = normalize( geometryNormal * mat3( viewMatrix ) );
		vec3 slIC; float slIn = slInterior( vSLWorld, slIC );
		vec3 slEx = slAmbientExtra( vSLWorld, slNw );
		#ifdef SL_SKYVIS
			iblIrradiance *= SL_SKYVIS;
		#endif
		iblIrradiance = mix( iblIrradiance + slEx, slIC * ( 0.75 + 0.25 * slNw.y ), slIn );
		#if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )
			float slS = mix( 1.0, 0.0, slIn );
			#ifdef SL_SKYVIS
				slS *= SL_SKYVIS;
			#endif
			radiance = radiance * slS + slIC * slIn * 0.25;
			#ifdef USE_CLEARCOAT
				clearcoatRadiance = clearcoatRadiance * slS + slIC * slIn * 0.25;
			#endif
		#endif
	}
#endif
`;

const SNOW = /* glsl */`
#if defined( SL_SNOW ) && ! defined( SL_NO_ATMOS )
	{
		vec3 slSn = normalize( normal * mat3( viewMatrix ) );
		float slNz = slNoise( vSLWorld.xz * 1.9 ) * 0.5 + slNoise( vSLWorld.xz * 7.7 + vSLWorld.y * 3.0 ) * 0.35 + slNoise( vSLWorld.xz * 31.0 ) * 0.15;
		float slK = smoothstep( 0.42, 0.62, slSn.y + ( slNz - 0.5 ) * 0.55 ) * clamp( float( SL_SNOW ) * uSnowCover, 0., 1. );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.88, 0.905, 0.94 ), slK );
		roughnessFactor = mix( roughnessFactor, 0.9, slK );
		metalnessFactor *= 1. - slK;
	}
#endif
`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = VERT_PARS;
C.fog_vertex = VERT;
C.fog_pars_fragment = FRAG_PARS;
C.fog_fragment = FRAG_FOG;
C.sl_common = PARS_COMMON;
{
  const re = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
  if (!re.test(C.lights_fragment_begin)) throw new Error('globals: directional light block not found');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(re, DIR_LIGHT);
  C.lights_fragment_maps = C.lights_fragment_maps + AMBIENT;
  C.emissivemap_fragment = SNOW + C.emissivemap_fragment;
  // Opaque lit materials store the share of indirect light in alpha, so ambient occlusion never dirties sunlit areas.
  C.opaque_fragment = C.opaque_fragment + /* glsl */`
#if defined( OPAQUE ) && defined( RE_IndirectDiffuse ) && ! defined( SL_NO_ATMOS )
	{ const vec3 slW = vec3( 0.3, 0.6, 0.1 ); gl_FragColor.a = clamp( dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, slW ) / ( dot( outgoingLight, slW ) + 1e-5 ), 0., 1. ); }
#endif
`;
}


// ---- the low poly look -----------------------------------------------------------------------------------------
// One flat normal per triangle, one sun, one shadow lookup, one colour of haze. The noise and texture functions stay so that every material still
// compiles, but give a constant, which the compiler folds away.
const POLY_COMMON = /* glsl */`
uniform float uTime;
uniform vec4 uRes;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform vec4 uPolyFog;
uniform float uAtmosOn;
uniform float uShadowOn;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMat[ 4 ];
uniform vec4 uShadowTexel;
uniform vec4 uShadowBias;
uniform highp sampler2D uLampMap;
uniform vec4 uLampRect;
uniform float uLampOn;
uniform mat4 uIntMat[ 3 ];
uniform vec4 uIntCol[ 3 ];
uniform float uNight;
uniform int uPLn;
uniform vec4 uPLp[ 6 ];
uniform vec3 uPLc[ 6 ];
uniform vec4 uPLd[ 6 ];

float slHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float slNoise( vec2 p ) { return .5; }
float slFbm( vec2 p ) { return .5; }
float slIGN( vec2 p ) { return .5; }
float slTerrainSun( vec3 wp ) { return 1.; }
float slCloudSun( vec3 wp ) { return 1.; }
float slCSM( vec3 wp, vec3 wn ) {
	if ( uShadowOn < .5 ) return 1.;
	vec3 s = ( uShadowMat[ 0 ] * vec4( wp + wn * uShadowTexel.x * 2.4, 1. ) ).xyz; vec2 e = abs( s.xy - .5 );
	if ( max( e.x, e.y ) < .49 ) return texture( uShadowMap, vec3( s.xy * .5, s.z + uShadowBias.x ) );
	s = ( uShadowMat[ 1 ] * vec4( wp + wn * uShadowTexel.y * 1.8, 1. ) ).xyz; e = abs( s.xy - .5 ); float m = max( e.x, e.y );
	if ( m >= .49 ) return 1.;
	return mix( texture( uShadowMap, vec3( s.xy * .5 + vec2( .5, 0. ), s.z + uShadowBias.y ) ), 1., smoothstep( .4, .49, m ) );
}
float slSunVis( vec3 wp, vec3 wn ) { return slCSM( wp, wn ); }
float slInterior( vec3 wp, out vec3 col ) {
	col = vec3( 0. ); float k = 0.;
	for ( int i = 0; i < 3; i ++ ) if ( uIntCol[ i ].a > 0. ) { vec3 q = abs( ( uIntMat[ i ] * vec4( wp, 1. ) ).xyz ); float m = 1. - smoothstep( .965, 1., max( q.x, max( q.y, q.z ) ) ); if ( m > k ) { k = m; col = uIntCol[ i ].rgb; } }
	return k;
}
vec3 slLamps( vec3 wp, vec3 wn ) {
	if ( uLampOn <= .001 ) return vec3( 0. );
	vec2 uv = ( wp.xz - uLampRect.xy ) * uLampRect.zw; if ( uv.x <= 0. || uv.y <= 0. || uv.x >= 1. || uv.y >= 1. ) return vec3( 0. );
	vec4 l = textureLod( uLampMap, uv, 0. ); return l.rgb * uLampOn * ( .55 + .45 * wn.y ) * exp( - max( wp.y - l.a - 3., 0. ) * .16 );
}
vec3 slPoints( vec3 wp, vec3 n ) {
	vec3 r = vec3( 0. );
	for ( int i = 0; i < 6; i ++ ) { if ( i >= uPLn ) break; vec3 d = uPLp[ i ].xyz - wp; float q = dot( d, d ), f = q * uPLp[ i ].w; if ( f >= 1. ) continue; f = 1. - f * f; d *= inversesqrt( max( q, 1e-4 ) );
		float c = uPLd[ i ].w; if ( c > -1.5 ) f *= smoothstep( c, c + ( 1. - c ) * .55, - dot( d, uPLd[ i ].xyz ) ); r += uPLc[ i ] * ( f * f / max( q, .2 ) * ( max( dot( n, d ), 0. ) * .85 + .15 ) ); }
	return r;
}
vec3 slSkyLight( vec3 n ) { return mix( uGroundAmb, uSkyAmb, n.y * .5 + .5 ) * ( 1. + dot( n.xz, vec2( .10, -.06 ) ) ); }
vec3 slAmbientExtra( vec3 wp, vec3 wn ) { return slLamps( wp, wn ) + slPoints( wp, wn ); }
vec4 slAerial( vec2 suv, float dist ) { float q = dist * uPolyFog.w, t = exp( - q * q ); return vec4( uPolyFog.rgb * ( 1. - t ), t ); }
// all light on a flat face, as irradiance. shade: 0 in shadow, 1 in the sun
vec3 slFlatLight( vec3 wp, vec3 n, float shade ) { return uSunCol * ( max( dot( n, uSunDir ), 0. ) * shade ) + slSkyLight( n ) + slAmbientExtra( wp, n ); }
`;
/** What takes the place of three's own chunks in the short program. */
const POLY_CHUNK = {
  roughnessmap_fragment: 'float roughnessFactor = .8;', metalnessmap_fragment: 'float metalnessFactor = 0.;',
  emissivemap_fragment: '#include <emissivemap_fragment>', lights_fragment_maps: '',
  opaque_fragment: '#ifdef OPAQUE\n\tdiffuseColor.a = 1.;\n#endif\n\tgl_FragColor = vec4( outgoingLight, diffuseColor.a );',
};
const POLY_FRAG = /* glsl */`#define STANDARD
#define RE_IndirectDiffuse
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
varying vec3 vViewPosition;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <emissivemap_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	vec3 totalEmissiveRadiance = emissive;
	#include <clipping_planes_fragment>
	float faceDirection = gl_FrontFacing ? 1. : - 1.;
	vec3 normal = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), nonPerturbedNormal = normal;
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	vec3 outgoingLight = totalEmissiveRadiance;
	#ifndef SL_NO_ATMOS
	{
		vec3 slN = normalize( normal * mat3( viewMatrix ) ), geometryNormal = normal; vec3 slIC; float slIn = slInterior( vSLWorld, slIC );
		#ifndef SL_VIS
			#define SL_VIS slSunVis( vSLWorld, slN )
		#endif
		float slD = dot( slN, uSunDir ), slV = slD > 0. ? SL_VIS : 0.;
		vec3 iblIrradiance = slSkyLight( slN ), radiance = vec3( 0. ), clearcoatRadiance = vec3( 0. );
		#ifdef SL_SKYVIS
			iblIrradiance *= SL_SKYVIS;
		#endif
		iblIrradiance = mix( iblIrradiance, slIC * ( .75 + .25 * slN.y ), slIn ) + slAmbientExtra( vSLWorld, slN );
		#include <lights_fragment_maps>
		outgoingLight += diffuseColor.rgb * RECIPROCAL_PI * ( uSunCol * max( slD, 0. ) * slV + iblIrradiance );
	}
	#else
		outgoingLight += diffuseColor.rgb;
	#endif
	#include <opaque_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`;
/** Chunks a patch may use in the low poly look. Everything else is about gloss, coats and bounces and is left out. */
const POLY_KEEP = new Set(['map_fragment', 'color_fragment', 'alphamap_fragment', 'alphatest_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_maps', 'emissivemap_fragment', 'lights_fragment_maps', 'opaque_fragment', 'fog_fragment', 'premultiplied_alpha_fragment']);
/** Samplers that hold words, pictures or numbers. All others only give their average colour. */
const POLY_READ = 'tP|tL|tAtlas|tText|tInfo|tCut|uAtlas|uFarMap|uSim|uHt|uRt|uH|tMap|tQ|tMask';
const polyTex = (t) => t.replace(new RegExp(`(?<![A-Za-z_])texture\\((?!\\s*(?:${POLY_READ})\\s*,)`, 'g'), 'slTex(');
const POLY_SHARP = 'vec4 slTex( sampler2D s, vec2 u ) { return textureLod( s, vec2( .5 ), 14. ); } vec4 slTex( sampler2D s, vec2 u, float b ) { return textureLod( s, vec2( .5 ), 14. ); } vec4 slTex( sampler2DArray s, vec3 u ) { return textureLod( s, vec3( .5, .5, u.z ), 14. ); } vec4 slTex( sampler2DArray s, vec3 u, float b ) { return textureLod( s, vec3( .5, .5, u.z ), 14. ); }\n';
function polyFragment(p = {}) {
  let src = POLY_FRAG; const after = p.fragment || {}, instead = p.replaceFragment || {}, names = new Set([...Object.keys(after), ...Object.keys(instead), ...Object.keys(POLY_CHUNK), 'normal_fragment_maps']);
  for (const c of names) { if (!POLY_KEEP.has(c)) continue; const inc = `#include <${c}>`, own = instead[c] ?? (c === 'normal_fragment_maps' ? '' : POLY_CHUNK[c] ?? inc); src = src.replace(inc, () => own + (after[c] ? '\n' + after[c] : '')); }
  const pars = p.fragmentPars || ''; src = polyTex(src).replace('void main() {', () => polyTex(pars) + '\nvoid main() {'); if (src.includes('slTex(')) src = src.replace('#include <clipping_planes_pars_fragment>', () => '#include <clipping_planes_pars_fragment>\n' + POLY_SHARP);
  return src;
}
if (POLY) { C.sl_common = POLY_COMMON; C.fog_pars_fragment = FRAG_PARS.replace(PARS_COMMON, () => POLY_COMMON); }
const isLit = (sh) => /#define (STANDARD|LAMBERT|PHONG|TOON)/.test(sh.fragmentShader);

/** Adds the shared uniforms to a compiling shader. */
export function injectGlobals(shader) { for (const k in U) shader.uniforms[k] = U[k]; }
THREE.Material.prototype.onBeforeCompile = function (shader) { for (const k in U) shader.uniforms[k] = U[k]; if (POLY && isLit(shader)) shader.fragmentShader = polyFragment(); };

let patchId = 0;
const SHARP = 'uniform float uMip; vec4 slTex( sampler2D s, vec2 u ) { return texture( s, u, uMip ); } vec4 slTex( sampler2D s, vec2 u, float b ) { return texture( s, u, b + uMip ); } vec4 slTex( sampler2DArray s, vec3 u ) { return texture( s, u, uMip ); } vec4 slTex( sampler2DArray s, vec3 u, float b ) { return texture( s, u, b + uMip ); }\n';
const sharper = (t) => t.split(SHARP).map((q) => q.replace(/(?<![A-Za-z_])texture\(/g, 'slTex(')).join(SHARP), each = (o) => o && Object.fromEntries(Object.entries(o).map(([k, t]) => [k, sharper(t)]));
/** Fragment code of our own materials: every texture( ) becomes slTex( ), see uMip. Leaves keep the plain lookup, their edges come from the texture. */
const crisp = (p) => { const pars = sharper(p.fragmentPars || ''), after = each(p.fragment), instead = each(p.replaceFragment), used = [pars, ...Object.values(after || {}), ...Object.values(instead || {})].some((t) => t.includes('slTex(')); return [used && !pars.includes(SHARP) ? SHARP + pars : pars, after, instead]; };
/**
 * Customise a built-in material safely.
 *   patchMaterial(mat, {
 *     key: 'car-paint',                    // same key + same code = shared program
 *     defines: { SL_SNOW: '0.8' },
 *     uniforms: { uFoo: { value: 1 } },
 *     vertexPars, fragmentPars: 'glsl put before main()',
 *     vertex:   { begin_vertex: 'code put AFTER that include' },
 *     fragment: { map_fragment: 'code put AFTER that include' },
 *     replaceVertex / replaceFragment: { begin_vertex: 'code put INSTEAD of that include' },
 *     poly: { ... }                        // the same fields again for the low poly look, where they differ
 *   })
 */
export function patchMaterial(mat, p = {}) {
  const key = p.key || 'patch' + (++patchId); if (POLY && p.poly) p = { ...p, ...p.poly };
  if (p.defines) mat.defines = { ...(mat.defines || {}), ...p.defines };
  mat.userData.uniforms = p.uniforms || {};
  mat.onBeforeCompile = (sh) => {
    injectGlobals(sh);
    for (const k in mat.userData.uniforms) sh.uniforms[k] = mat.userData.uniforms[k];
    const apply = (src, pars, after, instead) => {
      if (instead) for (const c in instead) { const inc = `#include <${c}>`; if (!src.includes(inc)) console.warn('patchMaterial: no chunk', c, key); src = src.replace(inc, () => instead[c]); }
      if (after) for (const c in after) { const inc = `#include <${c}>`; if (!src.includes(inc)) console.warn('patchMaterial: no chunk', c, key); src = src.replace(inc, () => inc + '\n' + after[c]); }
      if (pars) src = src.replace('void main() {', () => pars + '\nvoid main() {');
      return src;
    };
    sh.vertexShader = apply(sh.vertexShader, p.vertexPars, p.vertex, p.replaceVertex);
    if (POLY && isLit(sh)) { sh.fragmentShader = polyFragment(p); return; }
    sh.fragmentShader = apply(sh.fragmentShader, ...(mat.defines?.SL_FOLIAGE ? [p.fragmentPars, p.fragment, p.replaceFragment] : crisp(p)));
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Marks a material as collecting snow on upward faces. amount 0..1 */
export function snowy(mat, amount = 1) { mat.defines = { ...(mat.defines || {}), SL_SNOW: amount.toFixed(3) }; return mat; }
