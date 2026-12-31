// Faces: skin, eyes, mouth and hair colouring (GLSL), and the shapes that make faces differ and move.
import { PX, PAL, P0, MORPHS } from './people-shader.js';

/** base colour per special material. Runs after the generic colour code of people-shader.js */
import { ITEM_SPECIAL, GARMENT_DECALS } from './gear-shader.js';
export const SPECIAL = /* glsl */`
	int peFl = int( vA.a + 0.5 );
${ITEM_SPECIAL}
${GARMENT_DECALS.replaceAll('PE_BODY', PX.body)}
	if ( peMat < 0.5 ) { // ---- skin
		col = vA.rgb; peSss = 1.; peSpec = 0.72; peSpS = smoothstep( 0.25, 0.75, peTl.a ) * 0.9; float red = tone * 0.5 + 0.5, luma = dot( col, vec3( 0.3, 0.6, 0.1 ) ), pale = smoothstep( 0.12, 0.5, luma ); vec3 mm3 = ( vRest - vec3( 0., 1.664, 0.004 ) ) * 1000.; float amx = abs( mm3.x );
		float n1 = peN3( vRest * 34. + vK4.y ), n2 = peN3( vRest * 130. + vK4.y ), n3 = peN3( vRest * 460. );
		col *= vec3( 1. ) + ( n1 - 0.5 ) * vec3( 0.10, 0.16, 0.18 ) + ( n2 - 0.5 ) * vec3( 0.05, 0.11, 0.10 ) + ( n3 - 0.5 ) * 0.07; vec3 flushC = col * vec3( 1.12, 0.6, 0.55 );
		if ( vFx.y > 0.98 ) { float dk = max( smoothstep( 0.72, 0.38, vFx.x ), smoothstep( -50., -57., mm3.y ) ); col = mix( col, vec3( 0.085, 0.022, 0.02 ), dk ); peAO = vFx.x * mix( 1., 0.35, dk ); peTn *= 1. - dk; peSss *= 1. - dk; }
		else if ( vK4.z > 0.5 ) { // face
			vec4 bd = peFx( ${PX.beard} ); float bald = step( 7.5, bd.x ), hz = max( step( 9., mm3.y ), step( mm3.z, -17. ) ); bd.x -= 8. * bald; float cold = vFace.z, age = vFace.w, sex = peFx( ${PX.body} ).z;
			float tz = exp( - mm3.x * mm3.x / 500. ) * smoothstep( -120., -20., mm3.y ); peRough = mix( 0.60, 0.51, tz ) + ( peTl.a - 0.5 ) * 0.36; peSpS *= 0.35 + 0.65 * tz; peTn *= 1.7;
			col = mix( col, flushC, clamp( red * ( 0.26 + 0.62 * cold ) + vFx.w * ( 0.3 + 0.4 * cold ), 0., 0.9 ) * ( 0.75 + 0.5 * n1 ) );
{ float zf = smoothstep( 22., 52., mm3.y ) * smoothstep( 40., 70., mm3.z ), zj = smoothstep( -56., -84., mm3.y ) * smoothstep( -130., -112., mm3.y ); col *= mix( vec3( 1. ), vec3( 1.04, 1.01, 0.93 ), zf * pale ); col *= mix( vec3( 1. ), mix( vec3( 0.955, 0.975, 0.985 ), vec3( 1.01, 0.995, 0.985 ), sex ), zj ); }
			float eyeD = length( vec2( ( amx - 31. ) / 21., ( mm3.y + 1. ) / 14. ) ); col *= mix( vec3( 1. ), vec3( 0.84, 0.76, 0.78 ), smoothstep( 1.15, 0.5, eyeD ) * ( 0.6 + 0.6 * age ) );
			col *= mix( vec3( 1. ), vec3( 0.92, 0.66, 0.60 ), smoothstep( 0.85, 0.30, vFx.x * peG.b ) * 0.75 ); // creases look warm, not grey
			float fr = smoothstep( 0.72, 0.86, peN3( vRest * 300. + vK4.y * 3. ) ) * smoothstep( 0.5, 0.9, slHash( vec2( vK4.y, 3.1 ) ) ) * red * pale; col *= 1. - 0.28 * fr * vec3( 0.7, 1., 1.2 );
			// beard shadow and stubble
			float ba = smoothstep( 0.12, 0.88, peK.b + ( n2 - 0.5 ) * 0.34 + ( n3 - 0.5 ) * 0.22 ) * ( 1. - sex ) * ( 1. - hz ), lv = max( bd.x, 0.16 ); ba *= mix( 1., smoothstep( -22., -58., mm3.y ), smoothstep( 46., 24., mm3.z ) * step( bd.x, 1.5 ) ); float st = mix( smoothstep( 0.42, 0.75, peN3( vRest * vec3( 1700., 1000., 1700. ) ) ), 0.42, smoothstep( 0.25, 0.9, length( fwidth( vRest ) ) * 1000. ) ); float sk = ba * clamp( lv < 0.99 ? lv : 0.48 + 0.18 * lv, 0., 0.95 );
			col = mix( col, mix( col * vec3( 0.62, 0.66, 0.7 ), vT.rgb * 0.55 + 0.004, 0.3 + 0.7 * st * step( 0.5, lv ) ), sk * ( 0.45 + 0.55 * st ) ); if ( lv > 1.5 ) { float bb = smoothstep( 0.3, 0.6, peK.b ) * ( 1. - sex ) * ( 1. - hz ); col = mix( col, vT.rgb * ( 0.55 + 0.4 * st ) + 0.004, bb * 0.93 ); peSpec *= 1. - bb * 0.8; peSss *= 1. - bb * 0.7; } peRough = mix( peRough, 0.7, sk * 0.7 ); peSpec *= 1. - 0.4 * sk;
			{ float sc = hz * ( 1. - bald ) * smoothstep( 0.30, 0.86, peK.b + ( n3 - 0.5 ) * 0.35 + ( n2 - 0.5 ) * 0.25 ); col = mix( col, vT.rgb * 0.62 + 0.003, sc * 0.9 ); peSss *= 1. - sc * 0.8; peSpec *= 1. - sc * 0.8; peRough = mix( peRough, 0.75, sc ); }
			// brows: hairs rise at the inner end and lie down along the arch towards the tail
			float bq = peK.g * 2. - 1.; if ( bq > -0.4 ) { float ax0 = amx - mix( 34., 32., sex ), yc = mix( 18.6, 25.4, sex ) - ax0 * ax0 * ( ax0 < 0. ? mix( 0.0066, 0.0104, sex ) : mix( 0.0235, 0.0205, sex ) ), hh = mm3.y - yc, inn = smoothstep( 20., 8., amx );
				float an = mix( 0.42, 1.25, inn ) - 0.75 * smoothstep( 34., 50., amx ) - 0.10 * clamp( hh, -4., 4. ), cq = cos( an ), sq = sin( an ), qa = amx * sq - hh * cq, qb = amx * cq + hh * sq; float fw = length( vec2( dFdx( mm3.y ), dFdy( mm3.y ) ) ), nk = smoothstep( 0.85, 0.30, fw );
				float sn = mix( 0.5, slNoise( vec2( qa * 1.7 + vK4.y, qb * 0.16 ) ) * 0.6 + slNoise( vec2( qa * 3.6, qb * 0.24 + 9. ) ) * 0.4, nk ), pt = slNoise( vec2( amx * 0.22 + vK4.y, hh * 0.3 ) ) - 0.5;
				float bm = smoothstep( -0.13, 0.17, bq + ( sn - 0.5 ) * 0.42 + pt * 0.12 - 0.05 * inn ) * mix( 0.62, 1.05, sn * sn * 1.6 ) * ( 1. - 0.45 * inn ) * smoothstep( 5., 11., amx ); bm = clamp( bm, 0., 1. ) * mix( 0.96, 0.90, sex );
				col = mix( col, vT.rgb * 0.36 + 0.003, bm ); peRough = mix( peRough, 0.6, bm ); peSpec *= 1. - 0.6 * bm; peSss *= 1. - bm * 0.7; }
			// lips
			{ float mw = mix( 26., 23., sex ), X = amx * 26. / mw, my = mix( - 69., - 64., sex ) - exp( - X * X / 26. ) + 0.6 * exp( - ( X - 9. ) * ( X - 9. ) / 40. ) + 1.1 * pow( X / 26., 3. ), dy = mm3.y - my, in0 = 1. - vFx.w, fr0 = step( 60., mm3.z );
				float lc = 1. - 0.8 * smoothstep( mw - 7., mw - 0.5, amx ), lp = smoothstep( 0.462, 0.530, peK.r + ( n3 - 0.5 ) * 0.02 ) * in0 * lc, ln = slNoise( vec2( mm3.x * 1.5 + n2, mm3.y * 0.10 ) );
				vec3 lcCol = vB.rgb * ( 0.88 + 0.22 * ln ) * mix( 0.84, 1.08, smoothstep( 0.8, -3., dy ) ) * mix( 0.80, 1., smoothstep( 0.4, 2.6, abs( dy ) ) ); col = mix( col, lcCol, lp * mix( 0.80, 0.90, sex ) );
				col *= 1. + 0.05 * smoothstep( 0.40, 0.45, peK.r ) * ( 1. - lp ) * in0 * lc * step( 0., dy ); col *= 1. - 0.13 * exp( - ( dy + 13.5 ) * ( dy + 13.5 ) / 9. ) * smoothstep( 17., 8., amx ) * fr0; // border light, shade below
				peRough = mix( peRough, mix( 0.50, 0.36, sex ) + 0.10 * ln, lp ); peSpec = mix( peSpec, 1., lp ); col *= 1. - 0.66 * smoothstep( 1.25, 0.15, abs( dy ) ) * smoothstep( mw + 0.2, mw - 4.5, amx ) * fr0; }
			// age: creases, spots, thinner and yellower skin
			{ float ag = smoothstep( 0.22, 1., age ), fw = length( fwidth( mm3 ) ), sm = peFx( ${PX.face} ).z; { float g = peCrease( mm3, amx, ag, sm, sex, vK4.y, smoothstep( 2.6, 0.9, fw ) ) * smoothstep( 6., 24., mm3.z ); peWrH = g; float gs = clamp( g, 0., 1.5 ); col *= 1. - gs * vec3( 0.17, 0.27, 0.29 ); peAO *= 1. - 0.24 * gs; peSpS *= 1. - 0.5 * ag; }
				float sp = smoothstep( 0.70, 0.80, peN3( vRest * 105. + vK4.y * 3. ) ) * smoothstep( 0.5, 0.95, age ) * smoothstep( - 95., - 40., mm3.y ); col = mix( col, col * vec3( 0.74, 0.62, 0.52 ), sp * 0.5 ); col = mix( col, vec3( dot( col, vec3( 0.42, 0.5, 0.08 ) ) ) * vec3( 1.10, 0.98, 0.86 ), 0.22 * ag ); }
			peThin = max( vFx.w, smoothstep( 88., 104., mm3.z ) * 0.25 ); if ( vFx.y > 0.02 ) { float dk = smoothstep( 0.35, 1., vFx.y ) * smoothstep( 0.8, 0.45, vFx.x ); col = mix( col, vec3( 0.085, 0.022, 0.02 ), dk ); peAO *= 1. - dk * 0.6; }
		} else { // hands and arms: nails, knuckles
			float nail = smoothstep( 0.44, 0.56, peK.r ); col = mix( col, flushC, clamp( ( peK.g - 0.3 ) * 1.1, 0., 0.7 ) ); vec3 nc = mix( col, vec3( 0.75, 0.5, 0.44 ), 0.45 ); col = mix( col, nc, nail ); peRough = mix( peRough + 0.03, 0.28, nail ); peTn *= 1. - nail; peThin = 0.25;
		}
	} else if ( peMat == 14. ) { // ---- eyes. uv is the direction on the ball
		vec2 d = vPuv * 2. - 1.; float sd = vFx.z > 0.5 ? 1. : -1.; vec2 c = vec2( vFace.x * 0.42 - sd * 0.018, vFace.y * 0.32 ), q = d - c; float r = length( q ) / 0.475, an = atan( q.y, q.x ), pr = 0.33 + 0.05 * slHash( vec2( vK4.y, 9. ) );
		float fb = slNoise( vec2( an * 9. + sin( r * 9. ) * 0.35, r * 2.6 + vK4.y ) ) * 0.6 + slNoise( vec2( an * 23., r * 1.7 ) ) * 0.4; vec3 ib = mix( vec3( dot( vA.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), vA.rgb, 0.72 ), ir = ib * ( 0.34 + 0.95 * fb ); ir = mix( ir, ib * vec3( 1.3, 1.05, 0.7 ) + 0.006, smoothstep( 0.62, 0.38, r + fb * 0.12 ) * 0.45 ); ir *= mix( 1., 0.14, smoothstep( 0.68, 0.98, r ) ); ir = mix( vec3( 0.006 ), ir, smoothstep( pr - 0.035, pr + 0.045, r ) );
		float vn = slNoise( d * 9. + vK4.y ); vec3 sc = mix( vec3( 0.46, 0.425, 0.405 ), vec3( 0.42, 0.24, 0.21 ), smoothstep( 0.52, 0.95, abs( d.x ) ) * 0.55 + smoothstep( 0.55, 0.75, slNoise( vec2( d.x * 7., d.y * 26. + vn * 5. ) ) ) * 0.08 );
		col = mix( ir, sc, smoothstep( 0.93, 1.07, r ) ); vec4 fc = peFx( ${PX.face} ); float open = 0.36 - fc.x * 0.6; peAO = mix( 0.10, 1., smoothstep( 0.10, -0.40, d.y - open ) * smoothstep( -0.56, -0.24, d.y ) ) * smoothstep( 1.02, 0.6, abs( d.x ) ); col *= mix( 0.42, 1., peAO ); peRough = 0.06; peSpec = 1.; peTn = 0.; peMetal = 0.;
	} else if ( peMat == 15. ) { // ---- teeth, gums, tongue
		vec4 fc = peFx( ${PX.face} ); float gum = step( 0.2, vFx.z ); vec3 tc = mix( vec3( 0.70, 0.655, 0.55 ), vec3( 0.42, 0.13, 0.12 ), smoothstep( 0.05, 0.3, vFx.z ) ); col = gum > 0.5 && vFx.z > 0.9 ? vec3( 0.45, 0.13, 0.12 ) : tc; peAO = vFx.x * mix( 0.1, 0.62, smoothstep( 0.0, 0.55, fc.y + fc.z * 0.4 ) ); col *= 0.35 + 0.65 * peAO; peRough = 0.24; peTn = 0.; peSss = 0.4;
	} else if ( peMat == 13. ) { // ---- hair
		peHair = 1.; float rn = vFx.z; peTn = 0.; peAO = vFx.x; peSpec = 0.1; peRough = 0.7; float hl = dot( vA.rgb, vec3( 0.3, 0.6, 0.1 ) ); vec3 hc = mix( vA.rgb, vec3( hl ), 0.22 * smoothstep( 0.18, 0.5, hl ) ) * 1.55 / ( 1. + 1.75 * hl ) + vec3( 0.006, 0.004, 0.003 );
		if ( ( peFl & 4 ) != 0 ) { // lashes
			col = vA.rgb * 0.3 + 0.002; peHair = 0.; peRough = 0.7; peSpec = 0.15;
			#ifdef PE_CUT
			{ float t = vPuv.x, e = vPuv.y, up = step( 0.5, vFx.z * 255. ), sex = peFx( ${PX.body} ).z, k = t * mix( 11., 17., up ) + sin( t * 31. + vK4.y ) * 0.16 + ( t - 0.45 ) * e * 3.2, tr = 1. - 2. * abs( fract( k ) - 0.5 ), hs = 0.55 + 0.45 * slHash( vec2( floor( k ), 3. ) ); tr = mix( pow( tr, 1.6 ), 0.38, smoothstep( 0.5, 1.2, fwidth( k ) ) );
				float eg = mix( 0.07 + 0.30 * tr * hs, mix( 0.17, 0.27, sex ) + mix( 0.34, 0.56, sex ) * tr * hs, up ); if ( e > eg + ( slIGN( gl_FragCoord.xy ) - 0.5 ) * 0.10 ) discard; }
			#endif
		} else if ( ( peFl & 64 ) != 0 ) { // strips of strands: u across, v from root 0 to tip 1
			float u = vPuv.x, v = vPuv.y; vec4 s1 = texture( tTile, vec3( u * 0.23 + rn * 7.31, v * 0.16 + rn * 3.17, 10. ) ), s2 = texture( tTile, vec3( u * 0.07 + rn * 5.7, v * 0.05 + rn, 10. ) ); float ed = abs( u - 0.5 ) * 2., al = ( s1.b * 0.7 + s2.b * 0.6 ) * 1.25 - 0.08 - v * v * v * 1.45 - ed * ed * 0.72 - smoothstep( 0.11, 0., v ) * 0.95;
			#ifdef PE_CUT
			if ( al < 0.20 + 0.34 * slIGN( gl_FragCoord.xy ) ) discard;
			#endif
			float sh = s1.b * 0.65 + s2.b * 0.35; peHairN = ( s1.b - 0.5 ) * 0.75 + ( rn - 0.5 ) * 0.14; peHairS = ( 0.45 + 0.9 * sh ) * mix( 0.45, 1., smoothstep( 1.55, 1.68, vRest.y ) ); if ( vK4.z > 2.2 && vK4.z < 2.5 ) peHairS *= 0.25; else if ( vK4.z > 2.5 ) peHairS *= mix( 0.30, 0.62, smoothstep( 1.62, 1.72, vRest.y ) ); col = hc * ( 0.55 + 0.75 * sh ) * ( 0.88 + 0.24 * rn ); col = mix( col, col * vec3( 1.22, 1.1, 0.98 ), v * 0.5 ); peAO *= mix( 0.70, 1., smoothstep( 0., 0.4, v ) ) * ( 0.65 + 0.45 * sh );
		} else if ( ( peFl & 128 ) != 0 ) { // cap over the scalp, vFx.z = distance to the hairline
			vec4 s1 = texture( tTile, vec3( vPuv * vec2( 3., 1. ), 10. ) ); float e = vFx.z, al = e * 2.6 - 0.62 + ( s1.b - 0.5 ) * 1.2 + ( peN3( vRest * 900. ) - 0.5 ) * 0.5;
			#ifdef PE_CUT
			if ( al < 0.16 + 0.4 * slIGN( gl_FragCoord.xy ) ) discard;
			#endif
			col = hc * ( 0.50 + 0.62 * s1.b ); peAO = 0.84; peHairS = 0.16; if ( vK4.z > 2.5 ) { float nb = peN3( vRest * 1300. ); col = mix( vB.rgb * 0.75, vA.rgb * ( 0.6 + 0.6 * nb ), 0.62 + 0.3 * smoothstep( 0.35, 0.65, nb ) ); peHair = 0.; peSpec = 0.4; peRough = 0.85; peAO = 1.; }
		} else { vec4 s1 = texture( tTile, vec3( vPuv * vec2( 6., 1.6 ), 10. ) ); col = hc * ( 0.45 + 0.75 * s1.b ); }
	} else if ( peMat == 5. && ( peFl & 64 ) != 0 ) { // ---- pile on fur
		float u = vPuv.x, v = vPuv.y, rn = vFx.z; vec4 s1 = texture( tTile, vec3( u * 0.2 + rn * 7.31, v * 0.12 + rn * 3.17, 10. ) ), s2 = texture( tTile, vec3( u * 0.06 + rn * 5.7, v * 0.05 + rn, 10. ) ); float ed = abs( u - 0.5 ) * 2., al = ( s1.b * 0.7 + s2.b * 0.6 ) * 1.25 - 0.06 - v * v * v * 1.7 - ed * ed * ed * 0.6 - smoothstep( 0.2, 0., v ) * 0.45;
		#ifdef PE_CUT
		if ( al < 0.18 + 0.34 * slIGN( gl_FragCoord.xy ) ) discard;
		#endif
		peHair = 1.; peHairS = 0.14; peSpec = 0.08; peRough = 0.75; peTn = 0.; float sh = s1.b * 0.65 + s2.b * 0.35; col = vA.rgb * ( 0.55 + 0.75 * sh ) * mix( 0.8, 1.25, v ) * ( 0.9 + 0.2 * rn ); peAO = vFx.x * mix( 0.72, 1., v );
	} else if ( peMat == 12. ) { // ---- goggle and glasses lens
		peRough = 0.045; peMetal = 1.; col = vA.rgb; peTn = 0.; float fz = pow( 1. - abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) ), 2. ); col = mix( col, col.gbr * 0.9 + 0.08, fz * 0.55 );
	}
`;
/** creases of the face as depth in millimetres. p: sculpt position, ax: |x|, a: how old, sm: smile, sx: 1 female, sd: seed, nr: 1 close, 0 far */
export const CREASE = /* glsl */`
float peCr( float d, float w ) { return exp( - d * d / ( w * w ) ); }
float peCrease( vec3 p, float ax, float a, float sm, float sx, float sd, float nr ) {
	float n = slNoise( p.xy * 0.055 + sd ) * 2. - 1., n2 = slNoise( p.xy * 0.16 + sd * 1.7 ) * 2. - 1., g = 0., f = 0.;
	{ float y = p.y + n * 2.8 + 1.6 * cos( p.x * 0.09 ), k = y / 6.9 + 0.16 * n2, d = ( fract( k ) - 0.5 ) * 6.9; f += peCr( d, 1.15 ) * 0.50 * a * ( 0.35 + 0.8 * slHash( vec2( floor( k ), sd ) ) ) * smoothstep( 29., 35., p.y ) * smoothstep( 65., 56., p.y ) * smoothstep( 54., 32., ax + n2 * 9. ); } // forehead
	f += peCr( ax - 4.4 - 0.10 * ( p.y - 18. ) - n2 * 0.7, 1.2 ) * 0.42 * a * smoothstep( 6., 13., p.y ) * smoothstep( 33., 23., p.y ); // between the brows
	{ vec2 v = vec2( ax - 43.5, p.y + 1.5 ); float r = length( v ), th = atan( v.y, v.x ), k = th / 0.30 + 0.25 * n2, d = ( fract( k ) - 0.5 ) * 0.30 * r; f += peCr( d, 0.5 + 0.03 * r ) * ( 0.40 * a + 0.16 * sm ) * smoothstep( 3., 7., r ) * smoothstep( 25., 12., r ) * smoothstep( 1.15, 0.7, abs( th + 0.12 ) ); } // corners of the eyes
	{ float e = length( vec2( ( ax - 30.5 ) / 20., ( p.y + 1. ) / 14. ) ), lo = smoothstep( - 3., - 8., p.y ) * smoothstep( 9., 17., ax ) * smoothstep( 56., 46., ax ); g += peCr( ( e - 1.14 + 0.05 * n ) * 15., 1.7 ) * 0.62 * a * lo; f += peCr( ( e - 0.82 + 0.04 * n2 ) * 15., 0.8 ) * 0.24 * a * lo; } // bags
	{ float t = clamp( ( - 34. - p.y ) / 44., 0., 1.2 ), d = ax - 15.5 - 19. * pow( t, 0.75 ) - n * 1.2; g += ( peCr( d, 1.9 ) * 1.2 - 0.45 * peCr( d - 6., 5. ) ) * ( 0.14 + 0.95 * a + 0.5 * sm ) * smoothstep( - 31., - 38., p.y ) * smoothstep( - 85., - 68., p.y ); } // nose to mouth
	{ float d = ax - 27. - 0.16 * ( - 72. - p.y ) - n; g += peCr( d, 1.8 ) * 0.85 * a * smoothstep( - 73., - 80., p.y ) * smoothstep( - 104., - 89., p.y ); } // mouth to chin
	{ float up = p.y - mix( - 69., - 64., sx ), d = ( fract( ax / 3.1 + 0.3 * n2 ) - 0.5 ) * 3.1; f += peCr( d, 0.6 ) * 0.26 * a * a * smoothstep( 4., 7., up ) * smoothstep( 17., 11., up ) * smoothstep( 23., 15., ax ); g += peCr( up + 16.5 + n, 1.9 ) * 0.42 * a * smoothstep( 20., 9., ax ); } // over the lip, over the chin
	{ float ck = smoothstep( 18., 32., ax ) * smoothstep( 4., - 14., p.y ) * smoothstep( - 106., - 90., p.y ), q1 = abs( slNoise( vec2( ax * 0.30 + p.y * 0.26, p.y * 0.16 - ax * 0.12 ) + sd ) - 0.5 ), q2 = abs( slNoise( vec2( ax * 0.34 - p.y * 0.30, p.y * 0.12 + ax * 0.16 ) + sd * 2. ) - 0.5 ); f += a * a * 0.15 * ck * ( smoothstep( 0.10, 0., q1 ) + 0.8 * smoothstep( 0.10, 0., q2 ) ); } // loose skin
	{ float y = p.y + 0.14 * p.z + n * 3.; g += ( peCr( y + 121., 1.9 ) + 0.8 * peCr( y + 139., 1.7 ) + 0.7 * peCr( y + 156., 1.7 ) ) * 0.55 * a * smoothstep( - 8., 14., p.z ); } // neck
	return g * mix( 0.55, 1., nr ) + f * nr;
}
`;
/** may change q, the tangent space normal */
export const NORMAL_SPECIAL = /* glsl */`
		if ( peMat < 0.5 && vK4.z > 0.5 ) { vec3 mm3 = ( vRest - vec3( 0., 1.664, 0.004 ) ) * 1000.; float amx = abs( mm3.x ), age = vFace.w; q.xy *= 1. + 0.5 * age * age; float lp = smoothstep( 0.46, 0.6, peK.r ); q.x += lp * 0.16 * ( slNoise( vec2( mm3.x * 1.7, mm3.y * 0.1 ) ) - 0.5 ) * 2.; q = normalize( q ); }
		if ( peMat == 14. || peMat == 12. ) q = vec3( 0., 0., 1. );
`;

// ---- shapes ------------------------------------------------------------------------------------------------------
const EO = [0, 1.664, 0.004], sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const E3 = (x, y, z, cx, cy, cz, rx, ry, rz) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2));
const lids = (q, x) => { const ex = q.eye[0], a = ex - 14.2, b = ex + 14.0, t = (x - a) / (b - a), u = sat(t), base = mix(-2.1, 0.2 + q.canthusTilt, u), h = 4 * u * (1 - u); return { t, up: base + q.lidU * Math.pow(h, 0.62) * (1 + 0.16 * (0.45 - u)), lo: base - q.lidL * Math.pow(h, 0.72) * (1 + 0.3 * (u - 0.5)) }; };
const mouthY = (q, x) => { const s = 26 / q.mouthW, X = x * s, oy = q.muzzle[1] + 66; return oy - 68 - 1.0 * Math.exp(-X * X / 26) + 0.6 * Math.exp(-((X - 9) ** 2) / 40) + 1.1 * (X / 26) ** 3; };
/** order of the shapes; the first ones are drawn from the face seed, the rest are expressions */
export const SHAPES = ['jawW', 'chinL', 'chinZ', 'noseL', 'noseW', 'noseB', 'noseT', 'cheek', 'full', 'brow', 'eyeX', 'eyeTilt', 'lips', 'mouthW', 'headW', 'faceL', 'forehead', 'fat', 'ears', 'neck', 'under', 'eyeS', 'jowl', 'sag', 'hood', 'blink', 'open', 'smile', 'browUp', 'frown', 'pucker'];
const SI = Object.fromEntries(SHAPES.map((k, i) => [k, i]));
/** displacement in millimetres for a point X (>= 0 side), Y, Z of the sculpt; s = lip side -1..1; out = [dx outwards, dy, dz] */
const FIELD = {
  jawW: (q, x, y, z, o) => { const k = ss(-18, -58, y) * ss(-125, -96, y) * ss(6, 34, x) * ss(-60, -10, z); o[0] = 6 * k; }, chinL: (q, x, y, z, o) => { const k = ss(-72, -104, y) * ss(-10, 40, z); o[1] = -7 * k * ss(-150, -112, y); }, chinZ: (q, x, y, z, o) => { o[2] = 6.5 * E3(x, y, z, 0, q.chin[1] + 4, 84, 26, 17, 40); },
  noseL: (q, x, y, z, o) => { const k = E3(x, y, z, 0, q.noseTip[1], 102, 17, 19, 22); o[2] = 6 * k; o[1] = -2 * k; }, noseW: (q, x, y, z, o) => { o[0] = 3.2 * E3(x, y, z, 13, q.noseTip[1] - 5, 94, 9, 12, 17) * ss(0, 6, x); }, noseB: (q, x, y, z, o) => { o[2] = 3.6 * E3(x, y, z, 0, -10, 98, 8, 13, 16); }, noseT: (q, x, y, z, o) => { const k = E3(x, y, z, 0, q.noseTip[1] - 4, 104, 13, 12, 15); o[1] = 4.5 * k; },
  cheek: (q, x, y, z, o) => { const k = E3(x, y, z, 52, -18, 52, 20, 15, 36); o[0] = 4 * k; o[2] = 2.4 * k; }, full: (q, x, y, z, o) => { const k = E3(x, y, z, 46, -50, 46, 22, 23, 36), l = Math.hypot(x, z) || 1; o[0] = 6.5 * k * x / l; o[2] = 5 * k * z / l; }, brow: (q, x, y, z, o) => { o[2] = 3.6 * E3(x, y, z, 24, 19, 84, 32, 9, 26); },
  eyeX: (q, x, y, z, o) => { o[0] = 2.4 * E3(x, y, z, q.eye[0], 2, 80, 34, 30, 60) * ss(4, 16, x); }, eyeTilt: (q, x, y, z, o) => { o[1] = 2.2 * E3(x, y, z, q.eye[0], 2, 80, 26, 19, 40) * Math.max(-1, Math.min(1, (x - q.eye[0]) / 14)); },
  lips: (q, x, y, z, o, s) => { const my = mouthY(q, x), up = y - my, k = E3(x, 0, 0, 0, 0, 0, q.mouthW * 0.72, 1, 1) * ss(66, 82, z), a = s > 0 ? Math.exp(-(((up - 6) / 5) ** 2)) : 0, b = s <= 0 ? Math.exp(-(((up + 6.5) / 5) ** 2)) : 0; o[1] = (1.5 * a - 1.7 * b) * k; o[2] = 2.0 * k * Math.exp(-((up / 9) ** 2)); }, mouthW: (q, x, y, z, o) => { const my = mouthY(q, 20); o[0] = 4 * E3(x, y, z, q.mouthW, my, 84, 15, 13, 26) * ss(2, 16, x); },
  headW: (q, x, y, z, o) => { o[0] = 4.2 * (x / 72) * ss(-130, -96, y); }, faceL: (q, x, y, z, o) => { const t = ss(-14, -100, y); o[1] = -6.5 * t * ss(-160, -118, y); }, forehead: (q, x, y, z, o) => { o[2] = 5 * E3(x, y, z, 0, 58, 86, 52, 26, 44); }, fat: (q, x, y, z, o) => { const l = Math.hypot(x, z - 10) || 1, k = ss(4, -40, y) * ss(-170, -112, y) * ss(-70, 0, z) * (0.55 + 0.45 * ss(10, 40, x)), u = E3(x, y, z, 0, -112, 44, 40, 20, 40); o[0] = 7 * k * x / l; o[2] = 3.5 * k * (z - 10) / l; o[1] = -7 * u; },
  ears: (q, x, y, z, o) => { const k = ss(66, 82, x) * ss(-60, -8, -Math.abs(z + 12) - 0) * ss(-48, -34, y); o[0] = 5 * k; }, neck: (q, x, y, z, o) => { const l = Math.hypot(x, z + 20) || 1, k = ss(-96, -140, y) * ss(-236, -200, y); o[0] = 6 * k * x / l; o[2] = 5 * k * (z + 20) / l; }, under: (q, x, y, z, o) => { o[2] = 1.8 * E3(x, y, z, 31, -15, 82, 13, 5, 14); },
  eyeS: (q, x, y, z, o) => { const [ex, ey, ez] = q.eye, r = Math.hypot(x - ex, y - ey, (z - ez) * 0.8), k = 0.1 * ss(36, 15, r); o[0] = (x - ex) * k; o[1] = (y - ey) * k; o[2] = (z - ez) * k; },
  jowl: (q, x, y, z, o) => { const k = E3(x, y, z, 37, -90, 54, 15, 13, 26), m = E3(x, y, z, 24, -92, 74, 5, 13, 16); o[0] = 4.2 * k; o[1] = -5.5 * k; o[2] = 1.2 * k - 2.0 * m; },
  sag: (q, x, y, z, o) => { const k = E3(x, y, z, 35, -50, 74, 12, 14, 20), h = E3(x, y, z, 47, -34, 58, 15, 15, 24); o[1] = -4.5 * k; o[0] = 1.2 * k - 2.2 * h; o[2] = 2.4 * k - 2.6 * h; },
  hood: (q, x, y, z, o) => { const k = E3(x, y, z, q.eye[0] + 6, 11.5, 82, 14, 4.6, 16); o[1] = -3.6 * k; o[2] = 1.3 * k; },
  smile: (q, x, y, z, o) => { const my = mouthY(q, q.mouthW), a = E3(x, y, z, q.mouthW + 2, my, 82, 15, 13, 24), b = E3(x, y, z, 44, -34, 66, 17, 16, 24), c = E3(x, y, z, q.eye[0], -9, 84, 18, 6, 14); o[0] = 6.5 * a * ss(3, 18, x) + 1.5 * b; o[1] = 5.2 * a + 3 * b + 1.1 * c; o[2] = -4.2 * a + 2.2 * b; }, browUp: (q, x, y, z, o) => { o[1] = 5.5 * E3(x, y, z, 28, 24, 80, 38, 17, 40) + 0.9 * E3(x, y, z, q.eye[0], 8, 82, 18, 5, 14); }, frown: (q, x, y, z, o) => { const k = E3(x, y, z, 13, 18, 90, 18, 13, 26); o[1] = -5 * k; o[0] = -2.6 * k * ss(2, 12, x); o[2] = 1.6 * k; },
  pucker: (q, x, y, z, o) => { const my = mouthY(q, 0), k = E3(x, y, z, 0, my, 92, 30, 13, 26); o[0] = -7.5 * k * (x / 26); o[2] = 5.5 * E3(x, y, z, 0, my, 94, 17, 12, 22); },
  blink: (q, x, y, z, o, s, lash) => {
    const [ex, ey, ez] = q.eye, L = lids(q, x), xx = ss(-0.2, 0.02, L.t) * ss(1.2, 0.98, L.t); if (!xx) return; const Z = z - ez, r3 = Math.hypot(x - ex, y - ey, Z); if (r3 > 27 || Z < 0) return; const near = ss(27, 17.5, r3), R = Math.sqrt(Math.max(9, 196 - (x - ex) ** 2)), ang = (v) => Math.asin(Math.max(-0.98, Math.min(0.98, v / R))), aU = ang(L.up), aL = ang(L.lo), aC = mix(aL, aU, 0.14), a = Math.atan2(y, Z), rho = Math.hypot(y, Z); let d = 0; if (lash) d = lash > 0 ? aC - aU : aC - aL; else if (a >= (aU + aL) / 2) { const top = aU + 0.66; d = (aC - aU) * (a <= aU ? 1 : ss(top, aU, a)); } else { const bot = aL - 0.5; d = (aC - aL) * (a >= aL ? 1 : ss(bot, aL, a)); }
    d *= xx * near; const push = lash ? 0 : 0.7 * Math.abs(d) * near; o[1] = (rho + push) * Math.sin(a + d) - y; o[2] = (rho + push) * Math.cos(a + d) - Z;
  },
  open: (q, x, y, z, o, s, kind) => { let w; if (kind === 2) w = 1; else { const my = mouthY(q, Math.min(x, q.mouthW)), v = Math.abs(s) < 0.99 ? s * 3 : Math.abs(y - my) < 3 ? Math.sign(s) * 3 : y - my, t = x / q.mouthW, soft = 0.35 + 13 * Math.min(1, t) ** 4 + 16 * ss(1, 2.2, t); w = ss(soft, -soft * 1.15, v); w *= ss(-26, 6, z) * ss(-150, -112, y - 0.25 * (z - 40)); if (z < 60 && kind !== 2) w *= ss(4, -36, y); w *= ss(q.muzzle[1] + 40, q.muzzle[1] + 25, y); } if (w <= 0) return; const a = w * 0.2, hy = -6, hz = 4, Y = y - hy, Z = z - hz, c = Math.cos(a), n = Math.sin(a); o[1] = Y * c - Z * n - Y; o[2] = Z * c + Y * n - Z; if (kind !== 2) o[0] = -2.2 * w * ss(q.mouthW * 1.4, q.mouthW * 0.8, x) * (x / q.mouthW); },
};
/**
 * Fills the shape texture for all vertices of heads, eyes, lashes and teeth.
 * geo: unpacked arrays, meta: people.json. Returns { data, width, height }: xyz = displacement in metres, w = packed normal change.
 */
export function buildShapes(geo, meta) {
  const [base, count] = meta.heads, W = 2048, H = Math.ceil(count * MORPHS / W), D = new Float32Array(W * H * 4), o = [0, 0, 0], a = [0, 0, 0], names = Object.keys(meta.parts).filter((k) => meta.parts[k].face); for (let i = 3; i < D.length; i += 4) D[i] = 127 * 65793;
  for (const name of names) {
    const p = meta.parts[name], q = meta.face[p.sex ? 'F' : 'M'], [b0, n] = p.verts, kind = name.slice(0, 4), my = q.muzzle[1] + 66 - 68; for (let i = b0; i < b0 + n; i++) {
      let X = geo.pos[i * 3] / 32767 * 2048, Y = geo.pos[i * 3 + 1] / 32767 * 2048 - EO[1] * 1000, Z = geo.pos[i * 3 + 2] / 32767 * 2048 - EO[2] * 1000; const sg = X < 0 ? -1 : 1, par = geo.mi[i * 4 + 3], fl = geo.mi[i * 4 + 2], nx = geo.nt[i * 6] / 127 * sg, ny = geo.nt[i * 6 + 1] / 127, nz = geo.nt[i * 6 + 2] / 127, side = kind === 'head' ? (par - 128) / 120 : 0; X = Math.abs(X);
      for (let k = 0; k < SHAPES.length; k++) {
        const nm = SHAPES[k], f = FIELD[nm]; o[0] = o[1] = o[2] = 0; let N = [0, 0, 0]; if (kind === 'eyes') { if (nm === 'blink' || nm === 'open') continue; if (nm === 'eyeS') f(q, X, Y, Z, o, 0); else f(q, q.eye[0], q.eye[1], q.eye[2] + 10, o, 0); if (nm === 'smile' || nm === 'browUp' || nm === 'frown' || nm === 'lips' || nm === 'eyeTilt') continue; } else if (kind === 'teet') { if (nm === 'open') { if (fl & 8) continue; f(q, X, Y, Z, o, 0, 2); } else if (nm === 'faceL' || nm === 'chinL') f(q, 0, my, 88, o, 0); else continue; } else if (kind === 'lash') f(q, X, Y, Z, o, 0, nm === 'blink' ? (par ? 1 : -1) : 0); else {
          if (kind === 'bear' && nm === 'blink') continue; f(q, X, Y, Z, o, side); if (o[0] * o[0] + o[1] * o[1] + o[2] * o[2] > 1e-6) { const e = nm === 'blink' || nm === 'open' ? 0.4 : 0.8, G = []; for (let c = 0; c < 3; c++) { a[0] = a[1] = a[2] = 0; f(q, X + (c === 0 ? e : 0), Y + (c === 1 ? e : 0), Z + (c === 2 ? e : 0), a, side); G.push([(a[0] - o[0]) / e, (a[1] - o[1]) / e, (a[2] - o[2]) / e]); } for (let c = 0; c < 3; c++) N[c] = -(G[c][0] * nx + G[c][1] * ny + G[c][2] * nz); const d = N[0] * nx + N[1] * ny + N[2] * nz; N[0] -= d * nx; N[1] -= d * ny; N[2] -= d * nz; const l = Math.hypot(...N); if (l > 1.2) N = N.map((v) => v * 1.2 / l); }
        }
        const t = (k * count + (i - base)) * 4, e8 = (v) => Math.max(0, Math.min(254, Math.round(v / 1.25 * 127 + 127))); D[t] = o[0] * sg / 1000; D[t + 1] = o[1] / 1000; D[t + 2] = o[2] / 1000; D[t + 3] = e8(N[0] * sg) + e8(N[1]) * 256 + e8(N[2]) * 65536;
      }
    }
  } return { data: D, width: W, height: H, base, count };
}
const h01 = (s, k) => { const x = Math.sin((s + 1.37) * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
/** weights of the identity shapes for a face seed; look.shape may override single ones, e.g. { jawW: 0.6 } */
export function identity(look, out) {
  const s = look.face ?? 0, fem = look.sex === 'f', age = look.age ?? 0.3, bd = look.build ?? 0.4, old = ss(0.42, 1, age), g = (k, a = 1) => (h01(s, k) + h01(s, k + 40) - 1) * (fem ? 1.2 : 1.5) * a; const v = { jawW: g(1), chinL: g(2, 0.8), chinZ: g(3), noseL: g(4) + age * 0.25 + old * 0.4, noseW: g(5) + age * 0.2 + old * 0.35, noseB: g(6), noseT: g(7) - age * 0.3 - old * 0.35, cheek: g(8), full: g(9) + (bd - 0.4) * 0.9 - age * 0.25 - old * 0.45, brow: g(10, 0.8), eyeX: g(11), eyeTilt: g(12) - old * 0.28, lips: g(13) - age * 0.35 - old * 0.6, mouthW: g(14), headW: g(15), faceL: g(16, 0.9), forehead: g(17), fat: Math.max(-0.3, (bd - 0.45) * 1.5) + age * 0.12, ears: g(18) + (fem ? 0 : 0.15) + age * 0.2 + old * 0.4, neck: (bd - 0.4) * 1.2, under: age * 0.9 - 0.2, eyeS: (fem ? 0.55 : 0) * (1 - 0.7 * old) + g(19, 0.6), jowl: old * (0.85 + bd * 0.5), sag: old, hood: old * (0.7 + 0.5 * h01(s, 61)), ...(look.shape || {}) }; if (['long', 'bob'].includes(look.hair?.style) && !['beanie', 'helmet', 'furhat'].includes(look.head)) v.ears = -2.4; else if (look.head === 'headband') v.ears = Math.min(v.ears, -1.3); // hidden under hair or band
  out.fill(0); for (const k in v) if (SI[k] !== undefined && SI[k] < SI.blink) out[SI[k]] = v[k]; return out;
}
/** resting lid opening per person */
export const lidRest = (look) => (look.shape?.lid ?? (h01(look.face ?? 0, 21) * 0.22 + 0.02 + (look.age ?? 0.3) * 0.12 + ss(0.5, 1, look.age ?? 0.3) * 0.08));
/** expression weights every time a face changes. D: data texture, o: float offset of the weights */
export function expression(face, rest, D, o) { const b = Math.max(face.blink, 0), m = face.mouth, sm = face.smile; D[o + SI.blink] = Math.min(1, rest * (1 - b) + b + sm * 0.10 * (1 - b) - face.lookY * 0.16 * (1 - b)); D[o + SI.open] = m; D[o + SI.smile] = 0.1 + sm * 0.9; D[o + SI.browUp] = Math.max(0, face.brow) + b * -0.05; D[o + SI.frown] = Math.max(0, -face.brow); D[o + SI.pucker] = face.pucker ?? 0; }
void PAL; void P0;
