// Shader code for people and their gear. One vertex program (skinning from a data texture, face morphs, draw table lookup)
// shared by the colour and the shadow passes, one fragment program with all materials.
// Data texture layout: see the constants below and people.js.

/** texel offsets inside a person's row, after the bones (3 texels each) */
export const BONES = 46, P0 = BONES * 3, PAL = { a: 0, b: 1, trim: 2, pants: 3, pantsB: 4, boots: 5, bootsB: 6, gloves: 7, head: 8, headB: 9, hair: 10, skin: 11, lens: 12, strap: 13, scarf: 14, shirt: 15, lips: 16, iris: 17, dark: 18, metal: 19 };
export const PX = { body: P0 + 20, face: P0 + 21, look: P0 + 22, beard: P0 + 23, morph: P0 + 24 }, MORPHS = 32, ROW = 256;

/** material classes: [roughness, tile layer, tile size in metres, tile normal strength], [fuzz, colour variation, metalness, specular scale] */
export const MAT = [
  ['skin', 0.48, 9, 0.03, 0.35, 0, 0.12, 0, 1], ['shell', 0.68, 1, 0.026, 0.3, 0.3, 0.12, 0, 0.75], ['nylon', 0.58, 2, 0.13, 0.42, 0.3, 0.08, 0, 0.7], ['wool', 0.95, 3, 0.055, 0.8, 0.9, 0.5, 0, 0.6], ['knit', 0.95, 4, 0.052, 1.1, 0.8, 0.45, 0, 0.6], ['fur', 0.85, 5, 0.11, 1.0, 1.2, 1.1, 0, 0.7],
  ['leather', 0.42, 6, 0.05, 0.6, 0.05, 0.2, 0, 1], ['denim', 0.9, 7, 0.03, 0.6, 0.35, 1, 0, 0.7], ['suiting', 0.86, 8, 0.02, 0.4, 0.45, 0.3, 0, 0.7], ['gloss', 0.2, 0, 1, 0, 0, 0, 0, 1], ['rubber', 0.75, 6, 0.06, 0.35, 0.05, 0.1, 0, 0.8], ['metal', 0.3, 0, 1, 0, 0, 0, 1, 1],
  ['lens', 0.05, 0, 1, 0, 0, 0, 1, 1], ['hair', 0.5, 10, 0.06, 0.6, 0, 0.6, 0, 1], ['eye', 0.08, 0, 1, 0, 0, 0, 0, 1], ['mouth', 0.25, 0, 1, 0, 0, 0, 0, 1], ['lycra', 0.6, 11, 0.012, 0.35, 0.35, 0.1, 0, 0.55], ['plastic', 0.42, 0, 1, 0, 0, 0, 0, 1], ['glass', 0.06, 0, 1, 0, 0, 0, 0, 2], ['matte', 0.9, 0, 1, 0, 0.1, 0, 0, 0.6], ['wood', 0.55, 3, 0.2, 0.2, 0, 0.6, 0, 1], ['topsheet', 0.24, 0, 1, 0, 0, 0, 0, 1],
  ['drink', 0.08, 0, 1, 0, 0, 0, 0, 1], ['mesh', 0.35, 0, 1, 0, 0, 0, 1, 1], ['snowy', 0.9, 3, 0.05, 0.4, 0, 0, 0, 0.6], ['screen', 0.08, 0, 1, 0, 0, 0, 0, 1], ['flame', 1, 0, 1, 0, 0, 0, 0, 0], ['foilwrap', 0.34, 2, 0.05, 0.55, 0, 0.1, 0.85, 1], ['glow', 1, 0, 1, 0, 0, 0, 0, 0],
];
export const M = Object.fromEntries(MAT.map((m, i) => [m[0], i]));

export const SKIN_PARS = /* glsl */`
uniform highp sampler2D tPeople;
uniform int uBase;
uniform vec4 uMatA[ ${MAT.length} ];
uniform vec4 uMatB[ ${MAT.length} ];
uniform vec4 uHeads;
#ifndef GL_ANGLE_multi_draw
uniform int uDrawId;
#define gl_DrawID uDrawId
#endif
attribute vec4 aTan;
attribute vec4 aBone;
attribute vec4 aWgt;
attribute vec4 aMisc;
vec4 pePx( int i ) { return texelFetch( tPeople, ivec2( i & 255, i >> 8 ), 0 ); }
`;
export const MORPH_PARS = /* glsl */`
uniform highp sampler2D tMorph;
uniform float uTime;
`;
/** fills peP, peN, peT (relative to the mesh origin) and declares row, draw entries */
export const SKIN = /* glsl */`
#define PE_HEADW ${PX.morph + 3}
#define PE_TUCK ${PX.beard}
	vec4 peD0 = pePx( uBase + gl_DrawID * 2 ), peD1 = pePx( uBase + gl_DrawID * 2 + 1 );
	vec4 peI = pePx( int( peD0.x ) + gl_InstanceID );
	int peRow = int( peI.x );
	vec3 peP = position * 2.048, peN = normal, peT = aTan.xyz;
	bool peItem = peI.w > 0.5;
	#ifdef PE_MORPH
	if ( ! peItem ) {
		int hv = gl_VertexID - int( uHeads.x );
		if ( hv >= 0 && hv < int( uHeads.y ) && peD1.x < 1.5 ) {
			vec3 md = vec3( 0. ), mn = vec3( 0. );
			for ( int k = 0; k < ${MORPHS / 4}; k ++ ) {
				vec4 w = pePx( peRow + ${PX.morph} + k );
				for ( int c = 0; c < 4; c ++ ) if ( abs( w[ c ] ) > 0.004 ) { int q = ( k * 4 + c ) * int( uHeads.y ) + hv; vec4 m4 = texelFetch( tMorph, ivec2( q & 2047, q >> 11 ), 0 ); md += w[ c ] * m4.xyz; mn += w[ c ] * ( vec3( mod( m4.w, 256. ), mod( floor( m4.w / 256. ), 256. ), floor( m4.w / 65536. ) ) - 127. ) * ( 1.25 / 127. ); }
			}
			peP += md; peN = normalize( peN + mn );
		}
	}
	#endif
	if ( ! peItem && peD0.w > 1.5 && peD0.w < 9.5 ) { vec3 hm = ( peP - vec3( 0., 1.664, 0.004 ) ) * 1000.; vec4 w3 = pePx( peRow + PE_HEADW ), w4 = pePx( peRow + PE_HEADW + 1 ); float hf = smoothstep( -130., -96., hm.y ); vec3 fe = ( hm - vec3( 0., 58., 86. ) ) / vec3( 52., 26., 44. ); peP.x += 0.0000583 * w3.z * hm.x * hf; peP.z += 0.005 * w4.x * exp( - dot( fe, fe ) ); }
	if ( ! peItem && peD0.w > 0.9 && peD0.w < 1.5 && pePx( peRow + ${PX.body} ).y > 7.5 ) { vec2 c = peP.xz - vec2( 0., -0.021 ); float r = length( c ), q = mix( r, min( r, 0.061 + 0.15 * max( 0., r - 0.061 ) ), smoothstep( 1.548, 1.518, peP.y ) ) * ( 1. - 0.24 * smoothstep( 1.505, 1.45, peP.y ) ); peP.xz = vec2( 0., -0.021 ) + c * ( q / max( r, 1e-4 ) ); }
	if ( ! peItem && peD0.w > 19.5 && peD0.w < 24.5 ) { vec4 tk = pePx( peRow + PE_TUCK ); if ( peD0.w > 23.5 ) { float sA = ( abs( peP.x ) - 0.175 - peP.y + 1.445 ) * 0.70711; if ( tk.z < 0. ) { vec3 A = vec3( sign( peP.x ) * ( 0.175 + 0.7071 * sA ), 1.445 - 0.7071 * sA, -0.007 ); peP = mix( peP, A, 0.32 * smoothstep( 0.562, 0.535, sA ) ); } } else if ( peD0.w < 20.5 ) { { vec2 ax = vec2( sign( peP.x ) * 0.095 * smoothstep( 0.86, 0.80, peP.y ), -0.006 ); peP.xz = mix( peP.xz, ax, 0.19 * smoothstep( tk.y - 0.055, tk.y + 0.012, peP.y ) + 0.15 * smoothstep( tk.y + 0.004, tk.y + 0.04, peP.y ) ); } if ( tk.w < 0. ) peP.xz = mix( peP.xz, vec2( sign( peP.x ) * 0.1, -0.017 + peP.y * 0.05 ), 0.45 * smoothstep( 0.385, 0.34, peP.y ) ); } else if ( peD0.w < 21.5 ) { float sA = ( abs( peP.x ) - 0.175 - peP.y + 1.445 ) * 0.70711; if ( tk.z > 0. && sA > 0.4 && abs( peP.x ) > 0.3 ) { vec3 A = vec3( sign( peP.x ) * ( 0.175 + 0.7071 * sA ), 1.445 - 0.7071 * sA, -0.007 ), d = peP - A; float r = length( d ), rb = mix( 0.0385, 0.027, smoothstep( 0.47, 0.53, sA ) ), q = min( r, rb + 0.08 * ( r - rb ) ); peP = A + d * mix( 1., q / max( r, 1e-4 ), smoothstep( 0.425, 0.462, sA ) ); } } else peP.xz = mix( peP.xz, vec2( sign( peP.x ) * 0.1, -0.022 + peP.y * 0.08 ), max( tk.w, 0. ) * 15. * smoothstep( 0.085, 0.17, peP.y ) ); }
	vec4 peBody = peItem ? vec4( 0. ) : pePx( peRow + ${PX.body} );
	if ( ! peItem && peD0.w > 22.5 && peD0.w < 23.5 ) { vec3 dv = vec3( peP.x, max( 0., peP.y - 1.38 ) * 2.2, peP.z + 0.01 ); float pf = fract( peBody.y ); peP += normalize( dv ) * ( pf > 0.36 ? 0.046 : pf > 0.32 ? 0.014 : pf < 0.05 ? -0.012 : 0. ); }
	if ( ! peItem && peD0.w > 1.5 && peD0.w < 3.5 && peP.y < 1.61 ) { vec2 c = peP.xz - vec2( 0., -0.012 ); float r = max( length( c ), 1e-4 ), pf = fract( peBody.y ); peP.xz += c / r * smoothstep( 1.605, 1.535, peP.y ) * ( pf > 0.25 ? 0.036 : pf > 0.05 ? 0.030 : peBody.y > 7.5 ? 0.016 : 0. ); } // hair falls over the collar
	if ( ! peItem && peD0.w > 24.5 && peD0.w < 25.5 ) { // scarf: outside a high collar, inside the lapels of a coat, tails on the cloth
		float pf = fract( peBody.y ), up = smoothstep( 1.445, 1.495, peP.y ); vec2 c = peP.xz - vec2( 0., -0.012 ); float fr = c.y / max( length( c ), 1e-4 );
		if ( pf > 0.36 ) { c *= 1. + 0.15 * up; peP.y += 0.036 * up; c.y += 0.047 * ( 1. - up ); }
		else if ( pf > 0.25 ) { c *= mix( 1., mix( 0.78, 1., smoothstep( 0.78, 0.97, fr ) ), up ); peP.y += 0.012 * up; c.y += ( pf > 0.32 ? 0.034 : 0.010 ) * ( 1. - up ); }
		else if ( pf > 0.05 ) { c *= 1. + 0.06 * up; peP.y += 0.018 * up; c.y += 0.012 * ( 1. - up ); }
		else peP.y += 0.008 * up;
		peP.xz = c + vec2( 0., -0.012 );
	}
	if ( ! peItem && peD0.w > 0.7 && peD0.w < 0.8 ) peP.z += 0.0022; // lashes stay in front of the lids
	vec4 r0, r1, r2;
	if ( peItem ) { r0 = pePx( peRow ); r1 = pePx( peRow + 1 ); r2 = pePx( peRow + 2 ); }
	else {
		ivec4 b = ivec4( aBone + 0.5 ) * 3 + peRow; vec4 w = aWgt;
		r0 = pePx( b.x ) * w.x; r1 = pePx( b.x + 1 ) * w.x; r2 = pePx( b.x + 2 ) * w.x;
		if ( w.y > 0. ) { r0 += pePx( b.y ) * w.y; r1 += pePx( b.y + 1 ) * w.y; r2 += pePx( b.y + 2 ) * w.y; }
		if ( w.z > 0. ) { r0 += pePx( b.z ) * w.z; r1 += pePx( b.z + 1 ) * w.z; r2 += pePx( b.z + 2 ) * w.z; }
		if ( w.w > 0. ) { r0 += pePx( b.w ) * w.w; r1 += pePx( b.w + 1 ) * w.w; r2 += pePx( b.w + 2 ) * w.w; }
	}
	vec3 peRest = peP;
	peP = vec3( dot( r0, vec4( peP, 1. ) ), dot( r1, vec4( peP, 1. ) ), dot( r2, vec4( peP, 1. ) ) );
	peN = vec3( dot( r0.xyz, peN ), dot( r1.xyz, peN ), dot( r2.xyz, peN ) );
	peT = vec3( dot( r0.xyz, peT ), dot( r1.xyz, peT ), dot( r2.xyz, peT ) );
`;
export const VARY = (io) => /* glsl */`
flat ${io} vec4 vA;
flat ${io} vec4 vB;
flat ${io} vec4 vT;
flat ${io} vec4 vK;
flat ${io} vec4 vK2;
flat ${io} vec4 vK3;
flat ${io} vec4 vK4;
flat ${io} vec4 vFace;
${io} vec2 vPuv;
${io} vec3 vPt;
${io} vec3 vRest;
${io} vec4 vFx;
`;
/** after skinning, colour pass only */
export const VERT_OUT = /* glsl */`
	{
		int mt = int( aMisc.x + 0.5 ); int pb = peItem ? peRow + 3 : peRow + ${P0};
		vA = pePx( pb + int( peD1.y ) ); vB = pePx( pb + int( peD1.z ) ); vT = pePx( pb + int( peD1.w ) );
		vK = uMatA[ mt ]; vK2 = uMatB[ mt ]; vK3 = vec4( float( mt ), peD0.y, peD0.z, peI.y );
		vK4 = vec4( peItem ? peI.z : peBody.x, peI.z, peD0.w, float( peRow ) );
		vFace = peItem ? vec4( 0. ) : pePx( peRow + ${PX.look} );
		vPuv = uv; vPt = normalize( ( modelViewMatrix * vec4( peT, 0. ) ).xyz ); vRest = peRest;
		{ int fl = int( aMisc.z + 0.5 ); vA.a = aMisc.z; vFx = vec4( aMisc.y / 255., ( fl & 16 ) != 0 ? 1. : 0., aMisc.w / 255., ( fl & 32 ) != 0 ? 1. : 0. ); }
	}
`;

export const FRAG_PARS = /* glsl */`
uniform mediump sampler2DArray tGar;
uniform mediump sampler2DArray tMask;
uniform mediump sampler2DArray tTile;
uniform highp sampler2D tPeople;
${VARY('in')}
vec4 peFx( int i ) { i += int( vK4.w + 0.5 ); return texelFetch( tPeople, ivec2( i & 255, i >> 8 ), 0 ); }
float peEdge( float v ) { float w = max( fwidth( v ), 0.002 ) * 0.75; return smoothstep( 0.5 - w, 0.5 + w, v ); }
float peN3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); vec2 o = vec2( 0., 1. ); float a = i.z * 37.1;
	return mix( mix( mix( slHash( i.xy + a ), slHash( i.xy + o.yx + a ), f.x ), mix( slHash( i.xy + o.xy + a ), slHash( i.xy + o.yy + a ), f.x ), f.y ), mix( mix( slHash( i.xy + a + 37.1 ), slHash( i.xy + o.yx + a + 37.1 ), f.x ), mix( slHash( i.xy + o.xy + a + 37.1 ), slHash( i.xy + o.yy + a + 37.1 ), f.x ), f.y ), f.z ); }
`;
/** instead of map_fragment: base colour and all material inputs */
export const FRAG_COLOR = /* glsl */`
	float peMat = vK3.x, peLining = float( int( vA.a + 0.5 ) & 1 );
	#ifdef PE_CUT
	{ float fd = vK3.w; if ( fd != 0. ) { float ig = slIGN( gl_FragCoord.xy ); if ( fd > 0. ? ig > fd : ig < - fd ) discard; } }
	#endif
	vec4 peG = vec4( 0.5, 0.5, 1., 0.5 ), peK = vec4( 0. );
	if ( vK3.y >= 0. ) { peG = texture( tGar, vec3( vPuv, vK3.y ) ); peK = texture( tMask, vec3( vPuv, vK3.y ) ); }
	vec2 peTuv = vPuv * vec2( 1024., 512. ) * vK3.z / vK.z;
	vec4 peTl = texture( tTile, vec3( peTuv, vK.y ) );
	float eB = peEdge( peK.r ), eT = peEdge( peK.g ), eR = peEdge( peK.b );
	if ( ( int( vA.a + 0.5 ) & 8 ) != 0 ) { eT = smoothstep( 0.55, 0.62, vFx.z ); eB = smoothstep( 0.18, 0.25, vFx.z ) * ( 1. - eT ); } // far levels keep their colours per vertex
	vec3 col = mix( vA.rgb, vB.rgb, eB ); col = mix( col, vT.rgb, eT );
	float peRough = vK.x + ( peTl.a - 0.5 ) * 0.3, peMetal = vK2.z, peTn = vK.w, peSpec = vK2.w; peFuzz = vK2.x;
	peAO = 0.2 + 0.8 * peG.b * vFx.x;
	float tone = peG.a * 2. - 1.;
	col *= 1. + ( peTl.b - 0.5 ) * vK2.y * 1.4;
	if ( peMat > 0.5 && ( peMat < 13. || peMat > 15. ) ) {
		col = mix( col, col * 1.12 + 0.004, clamp( tone, 0., 1. ) * step( peMat, 8.5 ) ); col *= 1. + 0.22 * min( tone, 0. );
		peRough = mix( peRough, 0.62, eT * step( peMat, 8.5 ) ); peTn *= 1. - 0.6 * eT;
		float horn = step( 2.5, peMat ) * step( peMat, 3.5 ) + step( 7.5, peMat ) * step( peMat, 8.5 ); vec3 ground = mix( vA.rgb, vB.rgb, eB ), shine = mix( vec3( 0.62, 0.63, 0.65 ), mix( vec3( 0.030, 0.024, 0.020 ) + 0.10 * ground, ground * 0.72 + 0.02, smoothstep( 0.22, 0.42, dot( ground, vec3( 0.3, 0.6, 0.1 ) ) ) ), horn ); // buttons on wool are horn, tape and buckles shine
		col = mix( col, shine, eR ); peRough = mix( peRough, 0.34, eR ); peMetal = mix( peMetal, 0.75 * ( 1. - horn ), eR ); peTn *= 1. - eR; peFuzz *= 1. - max( eR, eT * 0.7 );
	}
	if ( peLining > 0.5 ) { col = mix( vT.rgb * 0.8, col, 0.25 ); peRough = 0.8; peTn = 0.; }
	PE_SPECIAL
	#ifndef PE_CUT
	if ( ! gl_FrontFacing ) { col *= 0.5; peAO *= 0.7; peRough = 0.85; peTn = 0.; peSss = 0.; } // the inside of a garment
	#endif
	diffuseColor.rgb = col; peAlb = col;
`;
/** after normal_fragment_begin */
export const FRAG_NORMAL = /* glsl */`
	{
		if ( ( int( vA.a + 0.5 ) & 64 ) != 0 ) normal *= faceDirection;
		vec3 T = normalize( vPt - normal * dot( vPt, normal ) ), B = cross( normal, T ) * ( ( int( vA.a + 0.5 ) & 2 ) != 0 ? -1. : 1. ); peTanV = T;
		vec2 tn = ( peG.xy * 2. - 1. ) * ( peLining > 0.5 ? 0. : 1. ); vec2 dn = ( peTl.xy * 2. - 1. ) * peTn;
		float nz = sqrt( max( 0.03, 1. - dot( tn, tn ) ) ); vec3 q = normalize( vec3( tn + dn * nz, nz ) );
		{ vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition ); float hx = - 0.001 * dFdx( peWrH ), hy = - 0.001 * dFdy( peWrH ); if ( hx != 0. || hy != 0. ) { vec3 r1 = cross( py, normal ), r2 = cross( normal, px ); float dt = dot( px, r1 ); vec3 g = sign( dt ) * ( hx * r1 + hy * r2 ) / max( abs( dt ), 1e-12 ); normal = normalize( normal - g / max( 1., length( g ) / 0.9 ) ); } } // creases, derivatives outside of any branch
		PE_NORMAL
		normal = normalize( T * q.x + B * q.y + normal * q.z );
		if ( vK4.x > 0.01 && peMat != 14. ) { // powder: lies on upward faces, packs into folds, sprays the lower legs; single grains elsewhere
			vec3 nw = normalize( normal * mat3( viewMatrix ) ), gp = vRest + 0.010 * ( vec3( peN3( vRest * 63. + 7. ), peN3( vRest.zxy * 67. ), peN3( vRest.yzx * 59. + 3. ) ) - 0.5 ) * 2.; float a = peN3( gp * 38. + vK4.y ) * 0.32 + peN3( gp.yzx * 97. + vK4.y ) * 0.30 + peN3( gp.zxy * 230. ) * 0.24 + peN3( vRest * 560. ) * 0.14, on = peMat < 0.5 ? 0.26 : peMat == 12. ? 0.16 : 0.;
			float t = on + mix( 1.02, 0.42, vK4.x ) - 0.30 * nw.y + 0.26 * min( tone, 0. ) + 0.10 * max( tone, 0. ) - 0.20 * vK4.x * ( 1. - smoothstep( 0.12, 0.85, vRest.y ) ), k = smoothstep( t - 0.03, t + 0.13, a ); float g = peN3( vRest.yzx * 610. + 5. ) + 0.25 * peN3( vRest * 90. ); k = max( k, 0.8 * smoothstep( 1.02 - 0.22 * vK4.x, 1.10 - 0.22 * vK4.x, g - 0.4 * on ) );
			diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.84, 0.87, 0.91 ), k ); roughnessFactor = mix( roughnessFactor, 0.85, k ); metalnessFactor *= 1. - k; peSss *= 1. - k; peHair *= 1. - k; peFuzz *= 1. - k;
		}


	}
`;
export const FRAG_LIGHT = /* glsl */`
float peAO = 1.0; float peSss = 0.0; float peHair = 0.0; float peFuzz = 0.0; float peThin = 0.0; vec3 peTanV = vec3( 1., 0., 0. ); vec3 peAlb = vec3( 0. ); float peMelt = 0.0; float peHairS = 1.0; float peHairN = 0.0; float peSpS = 1.0; float peWrH = 0.0;
vec3 peStrand( vec3 T, vec3 V, vec3 L, float e ) { vec3 H = normalize( L + V ); float d = dot( T, H ); return vec3( pow( max( 0., 1. - d * d ), e * 0.5 ) * smoothstep( - 1., 0., d ) ); }
void RE_Direct_People( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 L = directLight.direction; float nl = dot( geometryNormal, L ), nv = saturate( dot( geometryNormal, geometryViewDir ) );
	if ( peHair > 0.5 ) {
		vec3 T1 = normalize( peTanV + geometryNormal * ( 0.10 + 0.30 * peHairN ) ), T2 = normalize( peTanV - geometryNormal * ( 0.16 - 0.34 * peHairN ) ); float w = saturate( nl * 0.65 + 0.35 );
		reflectedLight.directDiffuse += directLight.color * peAlb * RECIPROCAL_PI * w * w * peAO;
		float bk = pow( saturate( dot( - L, geometryViewDir ) ), 6. ) * 0.8; reflectedLight.directDiffuse += directLight.color * peAlb * bk * 0.35;
		reflectedLight.directSpecular += directLight.color * saturate( nl * 1.4 + 0.3 ) * peAO * peHairS * ( vec3( 0.0150, 0.0126, 0.0104 ) * peStrand( T1, geometryViewDir, L, 130. ) + ( peAlb * 0.85 + 0.004 ) * peStrand( T2, geometryViewDir, L, 26. ) * 0.55 );
		return;
	}
	if ( peSss > 0.01 ) {
		vec3 w = vec3( 0.34, 0.12, 0.07 ) * peSss; vec3 d = saturate( ( vec3( nl ) + w ) / ( 1. + w ) ); d = mix( vec3( saturate( nl ) ), d * d * ( 1.0 + 0.25 * w ) / max( d, vec3( 1e-3 ) ), 0.9 );
		reflectedLight.directDiffuse += directLight.color * d * material.diffuseContribution * RECIPROCAL_PI;
		float tr = pow( saturate( dot( - L, geometryViewDir ) * 0.6 + 0.4 ), 3. ) * peThin; reflectedLight.directDiffuse += directLight.color * vec3( 0.75, 0.13, 0.05 ) * tr * 0.16 * saturate( 0.4 - nl );
		vec3 sp = BRDF_GGX( L, geometryViewDir, geometryNormal, material ); { vec3 H = normalize( L + geometryViewDir ); float nh = saturate( dot( geometryNormal, H ) ), a2 = 0.0105, dd = nh * nh * ( a2 - 1. ) + 1.; sp = sp * 0.8 + 0.2 * 0.028 * a2 * RECIPROCAL_PI / ( dd * dd ) * 0.25 / max( 0.25, dot( L, H ) * dot( L, H ) ) * peSpS; } reflectedLight.directSpecular += saturate( nl ) * directLight.color * sp * mix( 1., peAO, 0.5 );
		return;
	}
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	if ( peFuzz > 0. ) { float f = pow( 1. - nv, 3. ) * peFuzz; reflectedLight.directDiffuse += directLight.color * ( peAlb * 0.8 + 0.02 ) * f * saturate( nl * 0.7 + 0.3 ) * 0.28 * peAO; }
}
#undef RE_Direct
#define RE_Direct RE_Direct_People
float peVis( vec3 n ) { float mic = 1.;
	#ifndef PE_FAR
	mic = mix( 1., smoothstep( 0.05, 0.75, peAO ), 0.55 );
	#endif
	return slSunVis( vSLWorld + n * ( 0.004 + peSss * 0.008 + peHair * 0.034 ), n ) * mic; }
`;
/** goggle and helmet reflections get a mountain ridge, because the sky probe has none */
export const FRAG_ENV = /* glsl */`
	if ( peMat == 12. || peMat == 14. || peMat == 18. ) {
		vec3 rv = normalize( reflect( - geometryViewDir, geometryNormal ) * mat3( viewMatrix ) ); float az = atan( rv.x, rv.z ), el = rv.y; float af = smoothstep( 0.16, 0.02, length( vec2( dFdx( rv.x ), dFdy( rv.x ) ) ) + length( vec2( dFdx( rv.z ), dFdy( rv.z ) ) ) );
		float rg = 0.16 + 0.13 * sin( az * 2.0 + 0.7 ) + 0.09 * sin( az * 5.3 + 2.1 ) + af * ( 0.05 * abs( sin( az * 11.7 ) ) + 0.025 * abs( sin( az * 27.1 + 1. ) ) ), lt = saturate( dot( normalize( vec3( rv.x, 0.35, rv.z ) + 0.35 * af * vec3( sin( az * 17. ), 0., cos( az * 23. ) ) ), uSunDir ) * 0.7 + 0.3 );
		float mk = smoothstep( rg + 0.012, rg - 0.012, el ) * smoothstep( - 0.06, 0.02, el ); vec3 mc = ( uSunCol * lt * 0.26 + uSkyAmb * 0.32 ) * mix( vec3( 0.32, 0.36, 0.42 ), vec3( 0.86, 0.9, 0.96 ), smoothstep( rg * 0.35, rg * 0.7, el ) * mix( 0.62, step( 0.35, slNoise( vec2( az * 30., el * 40. ) ) ), af ) );
		vec3 iw = vec3( 0. ); radiance = mix( radiance, mc, mk * ( 1. - slInterior( vSLWorld, iw ) ) );
	}
`;
