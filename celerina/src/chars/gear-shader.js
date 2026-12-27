// Fragment code for held items: fixed colours, ski and board graphics, glass, drinks, screens, flames.
import { FIX } from './gear-kit.js';
const lin = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(4); }).join(', ');
const N = Object.keys(FIX).length;
/** before main: palette of fixed colours */
export const ITEM_PARS = /* glsl */`
const vec3 PE_FIX[ ${N} ] = vec3[ ${N} ]( ${Object.values(FIX).map((h) => `vec3( ${lin(h)} )`).join(', ')} );
float peBox( vec2 p, vec2 c, vec2 h ) { vec2 d = abs( p - c ) - h; return max( d.x, d.y ); }
float peAA( float d ) { return smoothstep( fwidth( d ) * 0.7 + 1e-5, - fwidth( d ) * 0.7 - 1e-5, d ); }
/** words and digits: layer 12 of the tiles. c = channel, row or cell in 0..1 */
vec4 peDecal( vec2 uv ) { return texture( tTile, vec3( uv, 12. ) ); }
/** p = position in metres on a flat area, c = centre, h = letter row height, asp = width / height of the drawn row */
float peWord( vec2 p, vec2 c, float h, float row, vec4 ch, float asp ) { vec2 q = ( p - c ) / vec2( h * asp, h ) + 0.5; if ( q.x < 0.01 || q.x > 0.99 || q.y < 0.02 || q.y > 0.98 ) return 0.; float v = dot( textureGrad( tTile, vec3( q.x, ( row + 1. - q.y ) * 0.25, 12. ), dFdx( p ) / vec2( h * asp, h * 4. ), dFdy( p ) / vec2( h * asp, h * 4. ) ), ch ); return smoothstep( 0.32, 0.68, v ); }
float peDigit( vec2 p, vec2 c, float h, float d ) { vec2 q = ( p - c ) / vec2( h * 0.6, h ) + 0.5; if ( q.x < 0.02 || q.x > 0.98 || q.y < 0.02 || q.y > 0.98 ) return 0.; vec2 cell = vec2( mod( d, 5. ), floor( d / 5. ) ); float v = textureGrad( tTile, vec3( ( cell + vec2( q.x, 1. - q.y ) ) * vec2( 0.2, 0.5 ), 12. ), dFdx( p ) / vec2( h * 3., h * 2. ), dFdy( p ) / vec2( h * 3., h * 2. ) ).r; return smoothstep( 0.32, 0.68, v ); }
`;
/** inside the chain of materials (peMat >= 18), col already holds the vertex colour */
export const ITEM_SPECIAL = /* glsl */`
	if ( vK4.z > 39.5 ) {
		int cc = int( vFx.z * 255. + 0.5 ); col = cc == 0 ? vA.rgb : cc == 1 ? vB.rgb : cc == 2 ? vT.rgb : PE_FIX[ cc - 3 ]; col *= 1. + ( peTl.b - 0.5 ) * vK2.y * 1.4; vec3 p = vRest; peRough *= 1. + 0.25 * ( slNoise( p.xz * 60. + p.y * 47. ) - 0.5 );
		if ( peMat == 21. ) { // ---- top sheets. x across, z along, metres
			float ds = fract( dot( floor( vA.rgb * 255. ), vec3( 0.131, 0.377, 0.713 ) ) + 0.5 ); float x = p.x, z = p.z; vec3 a = vA.rgb, b = vB.rgb, t = vT.rgb; col = a;
			if ( vK4.z > 41.5 ) { // board: a mountain line across the deck and a low sun
				float m = 0.16 * abs( fract( z * 1.35 + 0.2 ) - 0.5 ) * 2. + 0.05 * abs( fract( z * 3.7 ) - 0.5 ) * 2. - 0.02, d = x - m + 0.05; col = mix( a, b, peAA( d ) ); col = mix( col, mix( b, a, 0.5 ), peAA( abs( x - m + 0.085 ) - 0.006 ) ); col = mix( col, vec3( 0.78, 0.74, 0.66 ), peAA( length( vec2( x - 0.045, z - 0.47 ) ) - 0.042 ) ); col = mix( col, a * 0.55, peAA( abs( x - m + 0.012 ) - 0.0025 ) );
			} else {
				float s = z + ( ds < 0.5 ? 0.9 : -0.7 ) * x; // slanted colour fields at tip and tail
				if ( ds < 0.34 ) { col = mix( col, b, peAA( abs( s - 0.62 ) - 0.13 ) ); col = mix( col, t, peAA( abs( s - 0.465 ) - 0.012 ) ); col = mix( col, b, peAA( abs( s - 0.435 ) - 0.006 ) ); col = mix( col, b, peAA( s + 0.52 ) ); col = mix( col, t, peAA( abs( s + 0.495 ) - 0.010 ) ); }
				else if ( ds < 0.67 ) { col = mix( col, b, peAA( abs( x ) - 0.010 - 0.018 * smoothstep( 0.2, 0.8, z ) ) ); col = mix( col, t, peAA( abs( abs( x ) - 0.0215 - 0.018 * smoothstep( 0.2, 0.8, z ) ) - 0.0016 ) ); col = mix( col, b, peAA( - s - 0.60 ) ); col = mix( col, b, peAA( 0.78 - z ) ); }
				else { float w = 0.02 * sin( z * 9. ) + 0.012 * sin( z * 17. + 1. ); col = mix( col, b, peAA( x - w - 0.004 ) * step( 0., z ) ); col = mix( col, mix( a, b, 0.5 ), peAA( abs( x - w - 0.008 ) - 0.003 ) * step( 0., z ) ); col = mix( col, b, peAA( s + 0.42 ) ); col = mix( col, t, peAA( abs( s + 0.40 ) - 0.006 ) ); }
				float lum = dot( ds < 0.34 ? a : mix( a, b, 0.3 ), vec3( 0.3, 0.6, 0.1 ) ); vec3 ink = lum > 0.2 ? vec3( 0.018 ) : vec3( 0.72, 0.70, 0.66 ); col = mix( col, ink, peWord( vec2( z, x ), vec2( 0.345, 0. ), 0.044, 0., vec4( 0., 1., 0., 0. ), 4. ) ); col = mix( col, ink, peWord( vec2( z, x ), vec2( -0.50, 0. ), 0.034, 1., vec4( 0., 1., 0., 0. ), 4. ) );
				col = mix( col, ink * 0.9 + 0.02, peAA( abs( abs( x ) - 0.0305 - 0.0389 * ( z + 0.04 ) * ( z + 0.04 ) ) - 0.0009 ) * step( z, 0.6 ) * step( -0.7, z ) );
			}
			float sc = smoothstep( 0.82, 0.95, slNoise( vec2( x * 900. + z * 30., z * 18. ) ) ); col = mix( col, col * 1.25 + 0.02, sc * 0.35 ); peRough = 0.24 + 0.25 * sc; // scuffs
			{ float k = slNoise( p.xz * 55. ) * 0.55 + slNoise( p.xz * 170. ) * 0.45 + 0.30 * smoothstep( 0.02, 0.055, abs( x ) ) - 0.25; k = smoothstep( 0.70, 0.94, k + vK4.x * 0.4 ); col = mix( col, vec3( 0.84, 0.87, 0.91 ), k * 0.9 ); peRough = mix( peRough, 0.85, k ); } // blown snow on the deck
		} else if ( peMat == 18. ) { // ---- glass, screen door blend resolved by the temporal filter
			float fz = pow( 1. - abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) ), 2.2 ); col = vec3( 0.50, 0.56, 0.58 ) * ( 0.25 + 0.75 * fz ); peRough = 0.05; peSpec = 2.2;
			#ifdef PE_CUT
			if ( 0.13 + 0.75 * fz < slIGN( gl_FragCoord.xy + 3. ) ) discard;
			#endif
		} else if ( peMat == 22. ) { // ---- drink
			float fz = pow( 1. - abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) ), 1.5 ); col *= 0.75 + 0.9 * fz; float bb = smoothstep( 0.80, 0.9, slNoise( vec2( atan( p.x, p.z ) * 22., p.y * 420. - uTime * 14. ) ) ) * step( 0.3, col.r / max( col.b, 0.01 ) - 2. ); col = mix( col, vec3( 0.9, 0.72, 0.4 ), bb * 0.4 ); peRough = 0.08; peSss = 0.7; peSpec = 1.2; totalEmissiveRadiance += col * uSkyAmb * 0.12;
		} else if ( peMat == 23. ) { // ---- microphone grille
			vec2 g = fract( vec2( atan( p.x, p.z ) * 13., p.y * 620. ) ) - 0.5; float d = smoothstep( 0.30, 0.42, length( g ) ); col = mix( vec3( 0.02 ), col, d ); peMetal = d; peRough = 0.35;
		} else if ( peMat == 24. ) { col *= 0.93 + 0.14 * peN3( p * 220. ); peRough = 0.9; peSss = 0.35; peTn = 0.; } // packed snow
		else if ( peMat == 25. ) { // ---- screens
			vec2 s = vK4.z > 40.5 ? vec2( p.z, p.y - 0.04 ) * 5. + 0.5 : vec2( ( p.z - 0.006 ) / 0.067 + 0.5, ( p.y - 0.022 ) / 0.145 + 0.5 ); vec3 e = vec3( 0.80, 0.84, 0.86 ); float rd = abs( fract( s.x * 2.3 + sin( s.y * 7. ) * 0.22 ) - 0.5 ); e = mix( e, vec3( 0.96, 0.95, 0.9 ), step( 0.42, rd ) ); e = mix( e, vec3( 0.55, 0.72, 0.60 ), step( 0.62, slNoise( s * vec2( 4., 8. ) + 3. ) ) ); e = mix( e, vec3( 0.85, 0.16, 0.14 ), step( length( ( s - vec2( 0.55, 0.58 ) ) * vec2( 1., 2.16 ) ), 0.075 ) ); e = mix( e, vec3( 0.10, 0.13, 0.18 ), step( 0.90, s.y ) ); e = mix( e, vec3( 0.93 ), step( s.y, 0.2 ) ); e = mix( e, vec3( 0.16, 0.38, 0.75 ), step( abs( s.y - 0.09 ), 0.032 ) * step( abs( s.x - 0.5 ), 0.36 ) );
			if ( vK4.z > 40.5 ) e = vec3( 0.35, 0.62, 0.30 ) * ( 0.6 + 0.4 * step( 0.5, fract( s.x * 9. ) ) ); col = vec3( 0.01 ); totalEmissiveRadiance += e * e * 0.55; peRough = 0.08; peSpec = 1.; peTn = 0.;
		} else if ( peMat == 26. ) { // ---- flame
			float h = ( p.y - 0.385 ) / 0.2, an = atan( p.x, p.z ), n = slNoise( vec2( an * 1.4 + sin( uTime * 5. ) * 0.4, p.y * 20. - uTime * 5.5 ) ) * 0.65 + slNoise( vec2( an * 3.1, p.y * 44. - uTime * 9. ) ) * 0.35;
			#ifdef PE_CUT
			if ( n < h * 1.15 - 0.16 + 0.25 * slIGN( gl_FragCoord.xy ) ) discard;
			#endif
			col = vec3( 0. ); peRough = 1.; peSpec = 0.; totalEmissiveRadiance += mix( vec3( 9., 5.2, 1.7 ), vec3( 5.5, 1.5, 0.18 ), smoothstep( 0., 0.75, h + 0.25 - n * 0.4 ) );
		} else if ( peMat == 28. ) { col = vec3( 0.02 ); totalEmissiveRadiance += vec3( 3.2, 0.7, 0.12 ) * ( 0.6 + 0.4 * sin( uTime * 1.7 ) ); peSpec = 0.; }
	}
`;

/** words, numbers and signs on clothes, projected flat from the front and the back in the rest pose. Only for upper garments and the start bib. */
export const GARMENT_DECALS = /* glsl */`
	if ( peLining < 0.5 && ( vK4.z > 20.5 && vK4.z < 21.5 || vK4.z > 11.5 && vK4.z < 12.5 ) && abs( vRest.x ) < 0.17 && vRest.y > 1. ) {
		bool bk = vRest.z < -0.01; vec2 q = vec2( bk ? - vRest.x : vRest.x, vRest.y ); float id = mod( floor( peFx( PE_BODY ).y + 0.01 ), 8. );
		if ( vK4.z < 12.5 ) {
			float num = 2. + floor( slHash( vec2( vK4.y, 5.3 ) ) * 86. ), hi = floor( num / 10. ), lo = num - hi * 10., cy = 1.236; vec3 ink = vec3( 0.022, 0.024, 0.03 ), bar = vB.rgb; col = vec3( 0.72, 0.72, 0.70 ) * ( 0.97 + 0.06 * peTl.b );
			col = mix( col, vT.rgb, peAA( abs( q.y - 1.343 ) - 0.019 ) ); col = mix( col, vT.rgb, peAA( abs( q.y - 1.126 ) - 0.022 ) ); float dg = hi < 0.5 ? peDigit( q, vec2( 0., cy ), 0.165, lo ) : max( peDigit( q, vec2( -0.047, cy ), 0.165, hi ), peDigit( q, vec2( 0.047, cy ), 0.165, lo ) ); col = mix( col, ink, dg );
			vec3 li = dot( vT.rgb, vec3( 0.3, 0.6, 0.1 ) ) > 0.25 ? ink : vec3( 0.72, 0.71, 0.68 ); col = mix( col, li, peWord( q, vec2( 0., 1.343 ), 0.037, 3., vec4( 0., 0., 1., 0. ), 4.6 ) ); col = mix( col, li, peWord( q, vec2( 0., 1.125 ), 0.034, 0., vec4( 0., 1., 0., 0. ), 4.6 ) ); peMetal = 0.;
		} else if ( id > 0.5 ) {
			vec3 li = vec3( 0.60, 0.61, 0.62 ), dk = vec3( 0.03 ); float w = 0., lum = dot( col, vec3( 0.3, 0.6, 0.1 ) ); vec4 G = vec4( 0., 1., 0., 0. ), B4 = vec4( 0., 0., 1., 0. );
			if ( id < 1.5 ) w = bk ? peWord( q, vec2( 0., 1.305 ), 0.072, 2., G, 3.1 ) : 0.;                                                             // police
			else if ( id < 2.5 ) w = bk ? peWord( q, vec2( 0., 1.275 ), 0.054, 3., G, 3.9 ) : peWord( q, vec2( 0.092, 1.352 ), 0.017, 3., G, 4.2 );          // ski school
			else if ( id < 3.5 ) { vec2 c = bk ? vec2( 0., 1.270 ) : vec2( 0.092, 1.355 ); float r = bk ? 0.052 : 0.017; vec2 a = abs( q - c ); w = max( peAA( max( a.x - r, a.y - r * 0.33 ) ), peAA( max( a.y - r, a.x - r * 0.33 ) ) ); if ( bk ) w = max( w, peWord( q, vec2( 0., 1.180 ), 0.048, 0., B4, 3.6 ) ); } // patrol
			else if ( id < 4.5 ) w = bk ? peWord( q, vec2( 0., 1.275 ), 0.056, 1., B4, 3.9 ) : peWord( q, vec2( 0.092, 1.352 ), 0.016, 1., B4, 4.2 );       // security
			else if ( id < 5.5 ) { w = bk ? peWord( q, vec2( 0., fract( peFx( PE_BODY ).y ) > 0.2 ? 1.418 : 1.262 ), 0.014, 2., B4, 4. ) : peWord( q, vec2( 0.09, 1.345 ), 0.0155, 2., B4, 4. ); }  // jacket maker
			w *= 1. - eR; col = mix( col, lum > 0.24 && id > 4.5 ? dk : li, w ); peRough = mix( peRough, 0.42, w ); peTn *= 1. - 0.8 * w;
		}
	}
`;
