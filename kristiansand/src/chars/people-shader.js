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
  ['straw', 0.9, 3, 0.03, 1.2, 0.2, 0.5, 0, 0.5], ['towel', 0.97, 4, 0.03, 1.4, 1.1, 0.3, 0, 0.4],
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
	if ( ! peItem && peD0.w > 25.5 && peD0.w < 26.5 ) { float hm = pePx( peRow + PE_TUCK ).y; peP.xz = mix( peP.xz, vec2( 0., -0.008 ), 0.10 * smoothstep( hm - 0.06, hm + 0.012, peP.y ) + 0.08 * smoothstep( hm + 0.004, hm + 0.05, peP.y ) ); }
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
	PE_PRINT
	PE_SPECIAL
	#ifndef PE_CUT
	if ( ! gl_FrontFacing ) { col *= 0.5; peAO *= 0.7; peRough = 0.85; peTn = 0.; peSss = 0.; } // the inside of a garment
	#endif
	diffuseColor.rgb = col; peAlb = col;
`;
/** low poly look: plain cloth in two or three colours, prints and words on clothes, simple faces, hair as solid locks */
export const FRAG_POLY = /* glsl */`
	float peMat = vK3.x, peLining = float( int( vA.a + 0.5 ) & 1 ), peRough = .8, peMetal = 0., peTn = 0., tone = 0.; int peFl = int( vA.a + 0.5 ); vec4 peTl = vec4( .5 ), peK = vec4( 0. );
	if ( vK3.y >= 0. && peMat != 13. ) peK = textureLod( tMask, vec3( vPuv, vK3.y ), 0. );
	float eB = step( .5, peK.r ), eT = step( .5, peK.g ), eR = step( .5, peK.b ); if ( ( peFl & 8 ) != 0 ) { eT = step( .58, vFx.z ); eB = step( .21, vFx.z ) * ( 1. - eT ); }
	vec3 col = mix( mix( vA.rgb, vB.rgb, eB ), vT.rgb, eT );
	if ( peMat > 0.5 && ( peMat < 13. || peMat > 15. ) && vK4.z < 39.5 ) col = mix( col, vec3( .42, .42, .43 ) * ( .3 + .7 * step( .1, dot( col, vec3( .33 ) ) ) ), eR );
	if ( peLining > 0.5 ) col = mix( vT.rgb * 0.8, col, 0.25 );
	PE_PRINT
	PE_DECAL
	if ( vK4.z > 39.5 ) { int cc = int( vFx.z * 255. + 0.5 ); col = cc == 0 ? vA.rgb : cc == 1 ? vB.rgb : cc == 2 ? vT.rgb : PE_FIX[ cc - 3 ]; if ( peMat == 21. ) col = vA.rgb; else if ( peMat == 18. ) col = vec3( .45, .53, .56 ); else if ( peMat == 25. ) { col = vec3( .02 ); totalEmissiveRadiance += vec3( .42, .5, .55 ) * .55; } else if ( peMat == 26. ) { col = vec3( 0. ); totalEmissiveRadiance += vec3( 5., 2., .4 ); } else if ( peMat == 28. ) { col = vec3( .02 ); totalEmissiveRadiance += vec3( 3.2, .7, .12 ); } }
	else if ( peMat < 0.5 ) { col = vA.rgb; if ( vK4.z > 0.5 ) { vec4 bd = peFx( PE_BEARD ); vec3 mm = ( vRest - vec3( 0., 1.664, 0.004 ) ) * 1000.; float bald = step( 7.5, bd.x ), sex = peFx( PE_BODY ).z, hz = max( step( 9., mm.y ), step( mm.z, -17. ) ); bd.x -= 8. * bald; if ( peK.b > .45 && sex < .5 && hz < .5 && bd.x > .4 ) col = mix( col, vT.rgb * .75, bd.x > 1.5 ? .95 : .4 ); if ( peK.b > .5 && hz > .5 && bald < .5 ) col = vT.rgb * .8; if ( peK.g > .5 ) col = vT.rgb * .45 + .003; if ( peK.r > .5 ) col = vB.rgb * .92; } }
	else if ( peMat == 14. ) { vec2 q = vPuv * 2. - 1.; q -= vec2( vFace.x * 0.42 - ( vFx.z > 0.5 ? .018 : -.018 ), vFace.y * 0.32 ); float r = length( q ) / .475; col = r < .42 ? vec3( .012 ) : r < 1. ? vA.rgb * .8 : vec3( .62 ); }
	else if ( peMat == 15. ) col = vFx.z > .5 ? vec3( .42, .13, .12 ) : vec3( .62, .58, .5 );
	else if ( peMat == 13. || peMat == 5. && ( peFl & 64 ) != 0 ) { float hl = dot( vA.rgb, vec3( .3, .6, .1 ) ); col = vA.rgb * 1.55 / ( 1. + 1.75 * hl ) + vec3( .006, .004, .003 );
		#ifdef PE_CUT
		if ( ( peFl & 4 ) != 0 ) discard; if ( ( peFl & 64 ) != 0 ) { float u = abs( vPuv.x - .5 ) * 2., v = vPuv.y; if ( u > 1.02 - v * v * v ) discard; } else if ( ( peFl & 128 ) != 0 && vFx.z < .34 ) discard;
		#endif
		col *= .82 + .3 * vFx.z * float( ( peFl & 64 ) != 0 ); }
	#ifdef PE_CUT
	{ float fd = vK3.w; if ( fd != 0. && ( fd > 0. ? fd < .5 : fd < -.5 ) ) discard; }
	#endif
	diffuseColor.rgb = col * mix( .6, 1., vFx.x );
`;
/** patterns on cloth: 1 sailor stripes, 2 fine stripes, 3 checks, 4 small flowers, 5 big leaves, 6 dots, 7 broad bands, 8 upright stripes. Bands run level around the body, the rest follows the cut */
export const FRAG_PRINT = /* glsl */`
	if ( vK4.x > 0.5 && vK4.z > 29.5 && vK4.z < 32.5 && peLining < 0.5 ) {
		float id = floor( vK4.x + 0.5 ), sl = smoothstep( 0.17, 0.20, abs( vRest.x ) ) * step( 0.9, vRest.y ), ax = abs( vRest.x ); vec2 m = vPuv * vec2( 1024., 512. ) * vK3.z; float lv = mix( vRest.y, ( ax - 0.175 - vRest.y + 1.445 ) * 0.70711 + 0.012, sl ), k = 0.; vec3 ink = peFx( PE_P0 + 14 ).rgb, ink2 = ink;
		#define PE_BAND( v, w ) smoothstep( ( w ) + fwidth( v ), ( w ) - fwidth( v ), abs( fract( v ) - 0.5 ) )
		if ( id < 1.5 ) { float v = lv / 0.034; k = PE_BAND( v, 0.17 ) * mix( smoothstep( 1.385, 1.38, vRest.y ), 1., sl ); }
		else if ( id < 2.5 ) { float v = m.x / 0.0125; k = PE_BAND( v, 0.13 ) * 0.85; }
		else if ( id < 3.5 ) { float u = m.x / 0.026, v = m.y / 0.026; k = 0.42 * PE_BAND( u, 0.25 ) + 0.42 * PE_BAND( v, 0.25 ); float t = PE_BAND( m.x / 0.078 + 0.31, 0.03 ) + PE_BAND( m.y / 0.078 + 0.31, 0.03 ); k = mix( k, 0.9, min( 1., t ) * 0.5 ); }
		else if ( id < 4.5 || id > 4.5 && id < 5.5 ) {
			float big = step( 4.5, id ), g = mix( 0.03, 0.095, big ), aa = fwidth( m.x ) / g + 0.001; vec2 q = m / g; ink2 = mix( ink, vA.rgb, 0.45 );
			for ( int i = 0; i < 4; i ++ ) { vec2 c = floor( q - 0.5 ) + vec2( i & 1, i >> 1 ), h = vec2( slHash( c + 3.1 ), slHash( c.yx + 7.7 ) ), d = q - c - 0.5 - ( h - 0.5 ) * 0.55; float an = atan( d.y, d.x ) + h.x * 6.28, r = length( d );
				float f = big > 0.5 ? 0.50 * pow( abs( cos( an * 1.5 ) ), 0.7 ) + 0.05 : 0.26 + 0.09 * cos( an * 5. ), s = smoothstep( f + aa, f - aa, r );
				if ( big > 0.5 ) { float vein = smoothstep( 0.03 + aa, 0.03 - aa, abs( sin( an * 1.5 ) ) * r ); k = max( k, s * ( h.y > 0.4 ? 1. : 0.55 ) * ( 1. - 0.6 * vein ) ); } else { float eye = smoothstep( 0.09 + aa, 0.09 - aa, r ); k = max( k, s * step( 0.22, h.y ) ); col = mix( col, col, eye ); k *= 1. - 0.75 * eye * step( 0.22, h.y ); } } }
		else if ( id < 6.5 ) { vec2 q = m / 0.024; q.x += 0.5 * mod( floor( q.y ), 2. ); float r = length( fract( q ) - 0.5 ), aa = fwidth( m.x ) / 0.024 + 0.001; k = smoothstep( 0.2 + aa, 0.2 - aa, r ); }
		else if ( id < 7.5 ) { float v = lv / 0.12; k = PE_BAND( v, 0.25 ); }
		else { float v = mix( vRest.x, m.x, sl ) / 0.088 + 0.5; k = PE_BAND( v, 0.25 ); }
		col = mix( col, mix( ink2, ink, step( 0.6, k ) ) * ( 1. + ( peTl.b - 0.5 ) * vK2.y ), clamp( k, 0., 1. ) * ( 1. - eB * step( 1.5, id ) ) * ( 1. - eR ) );
	}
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
/** sunglasses and eyes mirror a dark shoreline under a bright sky, because the sky probe has none */
export const FRAG_ENV = /* glsl */`
	if ( peMat == 12. || peMat == 14. || peMat == 18. ) {
		vec3 rv = normalize( reflect( - geometryViewDir, geometryNormal ) * mat3( viewMatrix ) ); float az = atan( rv.x, rv.z ), el = rv.y; float af = smoothstep( 0.16, 0.02, length( vec2( dFdx( rv.x ), dFdy( rv.x ) ) ) + length( vec2( dFdx( rv.z ), dFdy( rv.z ) ) ) );
		float rg = 0.045 + 0.03 * sin( az * 2.0 + 0.7 ) + 0.02 * sin( az * 5.3 + 2.1 ) + af * ( 0.03 * step( 0.55, slNoise( vec2( az * 7., 3. ) ) ) + 0.012 * abs( sin( az * 27.1 + 1. ) ) );
		float mk = smoothstep( rg + 0.02, rg - 0.02, el ) * smoothstep( - 0.10, 0.0, el ); vec3 mc = ( uSunCol * 0.11 + uSkyAmb * 0.22 ) * mix( vec3( 0.20, 0.25, 0.20 ), vec3( 0.85, 0.83, 0.78 ), af * step( 0.72, slNoise( vec2( az * 9., 1. ) ) ) );
		vec3 iw = vec3( 0. ); radiance = mix( radiance, mc, mk * ( 1. - slInterior( vSLWorld, iw ) ) );
	}
`;
