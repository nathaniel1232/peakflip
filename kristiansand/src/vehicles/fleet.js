// Draws every vehicle in the world with two draw calls (solid parts and glass) plus one per shadow cascade.
// All models of all kinds live in one buffer. A data texture has one row per vehicle: a matrix for each moving part, then
// colours, dirt, lamps and dents. A vehicle is one range of that buffer, picked by distance, drawn with multi draw.
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { M, L, Build } from './build.js';
import { POLY } from '../render/look.js';

export { M, L, Build };
export const SLOTS = 24, WIDE = SLOTS * 4, ROWS = 112, DATA = 80;   // 20 part matrices (80 texels), 16 texels of state
const PARS = /* glsl */`
vec4 vd( int k ) { return texelFetch( batchingTexture, ivec2( ${DATA} + k, int( getIndirectIndex( gl_DrawID ) + .5 ) ), 0 ); }
attribute vec4 aNrm; attribute vec4 aCol; attribute vec4 aMat; attribute vec2 aUv;
varying vec4 vCol; varying vec4 vPos; varying vec3 vGlow; varying vec3 vTex; flat varying vec4 vMat; flat varying vec4 vWeather; flat varying vec4 vKind;
vec3 toLin( vec3 c ) { return c * ( c * ( c * .305306011 + .682171111 ) + .012522878 ); }
// roughness, metalness, clear coat, how much road dirt sticks
const vec4 CLASS[ 24 ] = vec4[ 24 ]( vec4( .42, .0, 1., 1. ), vec4( .42, .0, 1., 1. ), vec4( .86, 0., 0., 1. ), vec4( .52, 0., 0., 1. ), vec4( .88, 0., 0., .8 ), vec4( .1, 1., 0., .7 ), vec4( .36, 1., 0., .8 ), vec4( .96, 0., 0., 0. ), vec4( .5, 0., 0., 0. ), vec4( .12, 0., 1., .6 ), vec4( .14, 1., 0., 0. ), vec4( .06, 0., 0., .8 ), vec4( .92, 0., 0., .5 ), vec4( .5, 0., 0., .8 ), vec4( .5, 0., .6, 1. ), vec4( .84, 0., 0., .6 ), vec4( .45, 0., .4, .7 ), vec4( .3, 0., 0., 0. ), vec4( .3, 0., 1., .8 ), vec4( .3, .85, .35, .9 ), vec4( .03, 0., 0., .7 ), vec4( .04, 0., 0., .5 ), vec4( 1., 0., 0., 0. ), vec4( .32, 1., 0., .15 ) );
`;
const BATCH = /* glsl */`
	int vPart = int( aMat.x + .5 ), vCls = int( aMat.y + .5 ), vRow = int( getIndirectIndex( gl_DrawID ) + .5 );
	mat4 batchingMatrix = getBatchingMatrix( float( vRow * ${SLOTS} + vPart ) );
`;
// dents and running tracks: move the point before its part matrix is applied
const SHAPE = /* glsl */`
	vec3 vMove = vec3( 0. );
	if ( ( vPart == 0 || vPart > 9 ) && vd( 15 ).y > .5 ) for ( int i = 0; i < 6; i ++ ) {
		vec4 d = vd( 8 + i ); float a = abs( d.w ); if ( a < .002 ) continue;
		vec3 q = position - d.xyz; float r2 = dot( q, q ) * 7.5; if ( r2 > 5. ) continue;
		float f = exp( - r2 ), n = sin( q.x * 31. + d.y * 9. ) * sin( q.y * 27. + d.z * 7. ) * sin( q.z * 29. + 1. ); vec3 dir = d.w > 0. ? vec3( 0., 0., - sign( d.z ) ) : vec3( - sign( d.x ), 0., 0. );
		vMove += dir * a * f * ( 1. + .55 * n ); objectNormal = normalize( objectNormal + dot( dir, objectNormal ) * a * f * 15. * q + n * f * min( a, .1 ) * vec3( 2.2, 1.6, 1.9 ) );
	}
	if ( vCls == ${M.track} ) { // links run along the belt: aUv = direction and distance from the middle of the bend, aMat.w = bend
		vec4 t = vd( 7 ); float ph = position.x > 0. ? t.x : t.y, a = aUv.x, r = aUv.y; vec3 T = vec3( 0., sin( a ), cos( a ) ), O = vec3( 0., cos( a ), - sin( a ) );
		if ( r < .001 ) vMove += T * ph; else { float w = aMat.w / 25. * ph, s = sin( w ), c = cos( w ); vMove += r * ( T * s + O * ( c - 1. ) ); objectNormal = vec3( objectNormal.x, objectNormal.y * c - objectNormal.z * s, objectNormal.y * s + objectNormal.z * c ); }
	}
`;
/** The simpler bodies of the low poly look lie up to two centimetres off the full one, so foil and letters stand a little further out. */
const LIFT = POLY ? ` if ( vCls == ${M.decal} ) transformed += objectNormal * .024;` : '';
const PAINT = /* glsl */`
	{
		vec4 A = vd( 0 ), B = vd( 1 ), W = vd( 2 ), X = vd( 6 ), F = vd( 15 ); vec3 c = toLin( aCol.rgb ); if ( vCls == 0 ) c *= A.rgb; else if ( vCls == 1 ) c *= B.rgb;
		int L = int( aMat.z + .5 ), flags = vCls == ${M.track} ? 0 : int( aMat.w + .5 ); float on = L > 0 ? vd( 3 + ( L - 1 ) / 4 )[ ( L - 1 ) % 4 ] : 0.;
		vec3 gc = c; if ( vCls == ${M.lamp} && ( L == 1 || L == 4 || L == 11 || L == 12 ) ) c *= mix( .2, 1., min( on, 1. ) ); // clear lamps are dark glass until they are lit
		vCol = vec4( c, aCol.a ); vPos = vec4( position, aNrm.w ); vGlow = gc * on * ( vCls == ${M.lamp} ? ( max( gc.r, gc.b ) > gc.g * 1.8 ? 4.5 : 7. ) : vCls == ${M.screen} ? 1.4 : 1.6 ); vTex = vec3( aUv, 0. );
		if ( ( flags & 1 ) == 1 ) { vTex.xy += X.zw; vTex.z = 1.; } if ( ( flags & 2 ) == 2 ) { vTex.xy += X.xy; vTex.z = 1.; } if ( ( flags & 4 ) == 4 ) vTex.z = 1.;
		if ( vCls == ${M.beam} && L > 0 && on < .01 ) transformed = vec3( 0. ); // light cone of a lamp that is off
		vMat = CLASS[ vCls ]; if ( vCls == 0 ) vMat.y = A.w; vWeather = vec4( W.xyz, B.w ); vKind = vec4( float( vCls ), float( vPart ), F.x, on );
	}
`;
const FPARS = /* glsl */`
uniform sampler2D uAtlas;
varying vec4 vCol; varying vec4 vPos; varying vec3 vGlow; varying vec3 vTex; flat varying vec4 vMat; flat varying vec4 vWeather; flat varying vec4 vKind;
float h13( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float n13( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( h13( i ), h13( i + vec3( 1, 0, 0 ) ), f.x ), mix( h13( i + vec3( 0, 1, 0 ) ), h13( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h13( i + vec3( 0, 0, 1 ) ), h13( i + vec3( 1, 0, 1 ) ), f.x ), mix( h13( i + vec3( 0, 1, 1 ) ), h13( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
// slope of a height field given by screen derivatives, in view space
vec3 slopeOf( float h, vec3 P, vec3 N ) { vec3 dx = dFdx( P ), dy = dFdy( P ), r1 = cross( dy, N ), r2 = cross( N, dx ); float det = dot( dx, r1 ); return ( dFdx( h ) * r1 + dFdy( h ) * r2 ) * sign( det ) / max( abs( det ), 1e-9 ); }
`;
// runs after the normals are known and before the lights
const LOOK = /* glsl */`
	float vAO = vCol.a, vCoat = vMat.z, vCoatR = .035;
	{
		int cls = int( vKind.x + .5 ); vec3 c = vCol.rgb, wn = normalize( normal * mat3( viewMatrix ) ); float rough = vMat.x, metal = vMat.y, far = length( vViewPosition ), seed = vWeather.w * 37.;
		vec3 vp = - vViewPosition;
		if ( cls == 0 && metal > .01 ) { // metal flakes under the lacquer
			rough = mix( .42, .33, metal ); float k = smoothstep( 6., 1.2, far ); vec3 q = floor( vPos.xyz * 700. ); vec3 fl = vec3( h13( q ), h13( q + 7. ), h13( q + 13. ) ) - .5; normal = normalize( normal + fl * .2 * k * metal ); c *= 1. + ( h13( q + 3. ) - .5 ) * .22 * k * metal;
		}
		if ( vTex.z > .5 ) { vec4 t = texture2D( uAtlas, vTex.xy ); c = mix( c, t.rgb, t.a ); metal *= 1. - t.a; if ( cls < 2 ) rough = mix( rough, .45, t.a ); }
		if ( cls == ${M.tread} ) { // blocks and sipes: x around, y across
			vec2 q = vTex.xy, b = vec2( fract( q.x + abs( q.y - 2. ) * .28 ), fract( q.y ) ); vec2 e = smoothstep( vec2( .0 ), vec2( .1 ), b ) * smoothstep( vec2( 1. ), vec2( .9 ), b ); float h = e.x * e.y, si = smoothstep( .06, .0, abs( fract( b.x * 4. + sin( b.y * 9. ) * .1 ) - .5 ) ) * .5; float k = smoothstep( 22., 6., far ); h = mix( .75, h - si, k ); c *= .35 + .65 * h; vAO *= .55 + .45 * h; normal = normalize( normal - slopeOf( h * .006 * k, vp, normal ) ); c = mix( c, vec3( .2, .17, .13 ), ( 1. - h ) * k * clamp( vWeather.x * 1.1, 0., .8 ) );
		}
		if ( cls == ${M.mesh} ) { // honeycomb grille
			vec2 q = vTex.xy; q.x *= 1.1547; q.y += .5 * mod( floor( q.x ), 2. ); vec2 g = abs( fract( q ) - .5 ); float e = abs( max( g.x * 1.5 + g.y, g.y * 2. ) - 1. ); float k = smoothstep( 14., 5., far ), w = smoothstep( .3, .1, e ); c = mix( c * .6, mix( vec3( .004 ), c * 1.8, w ), k ); normal = normalize( normal - slopeOf( w * .003 * k, vp, normal ) ); vAO *= mix( .6, .35 + .65 * w, k );
		}
		if ( cls == ${M.lamp} && vTex.z < .5 && max( c.r, c.b ) > c.g * 1.8 ) { // prisms behind the coloured plastic throw the light back
			vec3 q = floor( vPos.xyz * 88. ); float k = smoothstep( 12., 4., far ); vec3 fl = vec3( h13( q ), h13( q + 7. ), h13( q + 13. ) ) - .5; normal = normalize( normal + fl * .5 * k ); rough = .3; metal = .25; c = min( c * ( 2.3 + ( h13( q + 3. ) - .5 ) * .55 * k ), vec3( .95 ) );
		}
		// shut lines: a dark groove with soft shoulders, drawn from the distance to the cut
		float sd = vPos.w * .25; if ( sd < .02 ) {
			float px = max( length( vec2( dFdx( sd ), dFdy( sd ) ) ), 1e-5 ), w = .0026, g = ( 1. - smoothstep( w - px * .5, w + px, sd ) ) * min( 1., w * 1.6 / px + .12 ), r = clamp( 1. - ( sd - w ) / .007, 0., 1. ); vec3 sl = slopeOf( sd, vp, normal );
			normal = normalize( normal - sl * r * r * .75 * step( px, .006 ) * step( w, sd ) ); clearcoatNormal = normalize( clearcoatNormal - sl * r * r * .75 * step( px, .006 ) * step( w, sd ) ); c *= 1. - .93 * g; vCoat *= 1. - g; metal *= 1. - g; rough = mix( rough, .9, g ); vAO *= 1. - .7 * g;
		}
		// the road: grey brown dust from the wheels up, darker and shiny in the rain, with drops on the paint
		float stick = vMat.w; if ( stick > 0. ) {
			vec3 q = vPos.xyz; float wheel = vKind.y > .5 && vKind.y < 9.5 ? 1. : 0.; float n = n13( q * 5.1 + seed ) * .55 + n13( q * 17. + seed ) * .3 + n13( q * 53. ) * .15;
			float low = wheel > .5 ? .62 : smoothstep( 1.05, .12, q.y ) * ( .55 + .45 * smoothstep( .15, .6, 1. - abs( wn.y ) ) ) + smoothstep( - 1.7, - 2.4, q.z ) * .35; float d = clamp( vWeather.x * ( low * 1.35 + .1 ) - .28 * n, 0., 1. ) * stick; d = smoothstep( .02, .75, d );
			float wet = vWeather.y; vec3 dust = mix( vec3( .15, .13, .105 ), vec3( .33, .295, .235 ), n ) * ( 1. - .5 * wet ); c = mix( c, dust, d * .78 ); rough = mix( rough, mix( .92, .4, wet ), d ); metal *= 1. - d; vCoat *= 1. - d * mix( .95, .4, wet );
			if ( wet > .02 && wheel < .5 ) { float k = smoothstep( 9., 2.5, far ); rough = mix( rough, min( rough, .3 ), wet * .7 ); if ( k > .01 ) { float w = n13( q * 95. + seed ), b = smoothstep( .62, .74, w ) * wet * k * smoothstep( - .5, .1, wn.y ); vec3 sl = slopeOf( b * .0011, vp, normal ); normal = normalize( normal - sl ); clearcoatNormal = normalize( clearcoatNormal - sl ); } }
		}
		if ( vKind.z > .01 ) { float b = vKind.z * smoothstep( .1, .6, n13( vPos.xyz * 4. ) + vKind.z * .6 ); c = mix( c, vec3( .012 ), b * .94 ); rough = mix( rough, .95, b ); metal *= 1. - b; vCoat *= 1. - b; } // burnt out
		if ( cls == ${M.spoke} ) rough = max( rough, .22 );
		diffuseColor.rgb = c; roughnessFactor = rough; metalnessFactor = metal; totalEmissiveRadiance += vGlow;
		if ( cls == ${M.lamp} && vKind.w > .01 ) { float f = max( dot( normal, normalize( vViewPosition ) ), 0. ); totalEmissiveRadiance *= .35 + 1.3 * f * f; }
	}
`;
const COAT = /* glsl */`material.clearcoat = vCoat; material.clearcoatRoughness = clamp( vCoatR + geometryRoughness, .03, 1. );`;
const SHADE = /* glsl */`{ float a2 = clamp( vAO, 0., 1. ); reflectedLight.indirectDiffuse *= a2; reflectedLight.indirectSpecular *= a2; clearcoatSpecularIndirect *= a2; reflectedLight.directDiffuse *= mix( 1., a2, .35 ); }`;

// glass: what it reflects is added, what it swallows goes into alpha
const GLOOK = /* glsl */`
	float gA = 0., gK = 1.;
	{
		int cls = int( vKind.x + .5 ); vec3 V = normalize( vViewPosition ), wn = normalize( normal * mat3( viewMatrix ) ); float nv = abs( dot( normal, V ) ), F = pow( 1. - nv, 5. ); vec3 c = vCol.rgb; float n = n13( vPos.xyz * 7. + vWeather.w * 37. ) * .6 + n13( vPos.xyz * 31. ) * .4;
		if ( cls == ${M.beam} && vCol.a < .99 ) { // a turning rotor: x = radius, y = angle
			float r = vTex.x, s = pow( .5 + .5 * cos( vTex.y * 3. ), 5. ); gA = min( .85, vCol.a * smoothstep( .03, .1, r ) * smoothstep( 1., .97, r ) * ( .4 + 1.5 * s ) * ( .8 + .5 * smoothstep( .8, .88, r ) ) ); diffuseColor.rgb = c; roughnessFactor = .9; gK = .1; F = 0.; totalEmissiveRadiance = vec3( 0. );
		} else if ( cls == ${M.beam} ) { float g = vTex.x * vTex.x * nv * nv * ( .7 + .6 * n13( vSLWorld * .9 - uTime * .4 ) ); gl_FragColor = vec4( vGlow * g * .03, 0. ); return; }
		else if ( cls == ${M.decal} ) { // foil on the paint: dust lies on it as well
			vec4 t = texture2D( uAtlas, vTex.xy ); float d = smoothstep( .02, .75, ( vWeather.x * ( smoothstep( 1.05, .12, vPos.y ) * 1.35 + .1 ) - .28 * n ) ); c = mix( t.rgb, vec3( .25, .22, .175 ), d * .78 ) * ( 1. - .94 * vKind.z ); gA = smoothstep( .1, .8, t.a ); gK = gA; F = 0.; diffuseColor.rgb = c; roughnessFactor = mix( .4, .9, d ); totalEmissiveRadiance = vec3( 0. );
		}
		else if ( cls == ${M.lens} ) { gA = .1; roughnessFactor = .04; totalEmissiveRadiance = vGlow * .06; }
		else {
			gA = 1. - vCol.a; // dust stays outside the arcs of the wipers (vTex = wiper space, z = 1 on the windscreen)
			float wipe = 1.; if ( vTex.z > .5 ) { vec2 a = vTex.xy; float r1 = length( a - vec2( .28, 0. ) ), r2 = length( a - vec2( -.42, 0. ) ); wipe = min( smoothstep( .58, .61, r1 ) + smoothstep( .2, .17, r1 ), smoothstep( .58, .61, r2 ) + smoothstep( .2, .17, r2 ) ); wipe = min( 1., wipe ); }
			float low = 1. - smoothstep( 0., .12, vPos.w * .25 ), dust = clamp( vWeather.x * ( .08 + .3 * n + .25 * low ) * ( .15 + .85 * wipe ) * ( 1. - .7 * vWeather.y ), 0., .7 ); diffuseColor.rgb = mix( vec3( .012, .016, .017 ), vec3( .42, .38, .31 ), dust ); gA = max( gA, dust ); roughnessFactor = mix( .03, .7, dust ); gK = 1. - dust * .6;
			if ( vWeather.y > .02 ) { float k = smoothstep( 9., 2.5, length( vViewPosition ) ); if ( k > .01 ) { float w = n13( vPos.xyz * 80. + 5. ), b = smoothstep( .62, .75, w ) * k * vWeather.y * ( .2 + .8 * wipe ); normal = normalize( normal - slopeOf( b * .0014, - vViewPosition, normal ) ); gA = max( gA, b * .22 ); } }
			if ( vWeather.z > .02 && vPos.y < .3 + vWeather.z * 1.2 ) { gA = max( gA, .55 ); diffuseColor.rgb = vec3( .02, .05, .05 ); } // water inside
			totalEmissiveRadiance = vGlow * .3;
		}
		if ( vKind.z > .5 && cls != ${M.decal} ) { gA = max( gA, .75 ); diffuseColor.rgb = vec3( .02 ); }
		gA = clamp( gA + F * .35, 0., 1. );
	}
`;
const GOUT = /* glsl */`gl_FragColor = vec4( totalDiffuse * gA + totalSpecular * gK + totalEmissiveRadiance, gA );`;
const GFOG = /* glsl */`{ vec4 slA = slAerial( gl_FragCoord.xy * uRes.zw, distance( vSLWorld, cameraPosition ) ); if ( uAtmosOn > .5 ) gl_FragColor.rgb = gl_FragColor.rgb * slA.a + slA.rgb * gl_FragColor.a; }`;

// low poly look: flat paint, dark tinted glass, lamps that light up
const FLAT_PARS = 'uniform sampler2D uAtlas; varying vec4 vCol; varying vec4 vPos; varying vec3 vGlow; varying vec3 vTex; flat varying vec4 vMat; flat varying vec4 vWeather; flat varying vec4 vKind;';
const FLAT = { fragmentPars: FLAT_PARS, fragment: { emissivemap_fragment: 'totalEmissiveRadiance += vGlow;' }, replaceFragment: { map_fragment: /* glsl */`{ vec3 c = vCol.rgb; int cls = int( vKind.x + .5 ); if ( vTex.z > .5 ) { vec4 t = textureLod( uAtlas, vTex.xy, 0. ); c = mix( c, t.rgb, t.a ); } if ( cls == ${M.lamp} && vTex.z < .5 && max( c.r, c.b ) > c.g * 1.8 ) c = min( c * 2.2, vec3( .9 ) );
  c = mix( c, vec3( .24, .205, .16 ), clamp( vWeather.x * vMat.w * smoothstep( 1.1, .1, vPos.y ) * .6, 0., .6 ) ); c = mix( c, vec3( .014 ), vKind.z * .92 ); diffuseColor.rgb = c * mix( .55, 1., vCol.a ); }` } };
const FLAT_GLASS = { fragmentPars: FLAT_PARS + ' float gA = .62; vec3 gE = vec3( 0. );', fragment: {}, replaceFragment: { map_fragment: /* glsl */`{ int cls = int( vKind.x + .5 ); diffuseColor.rgb = vec3( .045, .075, .095 ); gE = uSkyAmb * .035 * ( 1. - uNight );
  if ( cls == ${M.beam} && vCol.a < .99 ) { gA = .3; diffuseColor.rgb = vCol.rgb; gE = vec3( 0. ); } else if ( cls == ${M.beam} ) { gA = 0.; gE = vGlow * vTex.x * vTex.x * .018; } else if ( cls == ${M.decal} ) { vec4 t = textureLod( uAtlas, vTex.xy, 0. ); if ( t.a < .4 ) discard; gA = 1.; gE = vec3( 0. ); diffuseColor.rgb = t.rgb * ( 1. - .94 * vKind.z ); } else if ( cls == ${M.lens} ) { gA = .12; gE = vGlow * .06; } else { gA = max( .55, 1. - vCol.a ); gE += vGlow * .3; if ( vWeather.z > .02 && vPos.y < .3 + vWeather.z * 1.2 ) gA = .8; if ( vKind.z > .5 ) { gA = .9; diffuseColor.rgb = vec3( .02 ); } } }`,
  opaque_fragment: 'gl_FragColor = vec4( outgoingLight * gA + gE, gA );', premultiplied_alpha_fragment: '', fog_fragment: '{ vec4 slA = slAerial( gl_FragCoord.xy, distance( vSLWorld, cameraPosition ) ); if ( uAtmosOn > .5 ) gl_FragColor.rgb = gl_FragColor.rgb * slA.a + slA.rgb * gl_FragColor.a; }' } };

class Batch extends THREE.Mesh {
  constructor(geo, mat, fleet, glass) { super(geo, mat); this.isBatchedMesh = true; this.fleet = fleet; this.glass = glass; this._matricesTexture = fleet.tex; this._colorsTexture = null; const id = this.ids = new Uint32Array(256); this._indirectTexture = new THREE.DataTexture(id, 16, 16, THREE.RedIntegerFormat, THREE.UnsignedIntType); this._indirectTexture.needsUpdate = true; this._multiDrawStarts = new Int32Array(256); this._multiDrawCounts = new Int32Array(256); this._multiDrawCount = 0; this.frustumCulled = false; this.matrixAutoUpdate = false; this.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); }
  onBeforeRender(r, s, camera) { this.fill(camera, -1); }
  onBeforeShadow(r, o, camera, shadowCamera) { this.fill(shadowCamera, Shadows.cascade); }
  fill(camera, cascade) {
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const e = _m.elements, F = this.fleet, list = F.list, P = F.planes; for (let i = 0; i < 4; i++) { const k = i >> 1, s = i & 1 ? -1 : 1, a = e[3] + s * e[k], b = e[7] + s * e[4 + k], c = e[11] + s * e[8 + k], d = e[15] + s * e[12 + k], l = 1 / Math.sqrt(a * a + b * b + c * c); P[i * 4] = a * l; P[i * 4 + 1] = b * l; P[i * 4 + 2] = c * l; P[i * 4 + 3] = d * l; }
    let n = 0; const S = this._multiDrawStarts, C = this._multiDrawCounts, N = list.length; for (let j = 0; j < N && n < 256; j++) {
      const v = list[this.glass ? N - 1 - j : j]; if (!v.model || v.hidden) continue; let lod = v.lod; if (cascade >= 0) { if (cascade === 3 && v.camD > 160) continue; lod = lod === 0 && cascade === 0 ? 1 : Math.max(cascade > 1 ? 3 : 2, lod); } const g = v.model.lod[lod], q = this.glass ? g.g : g.o; if (!q[1]) continue; const r = v.beam ? 70 : v.model.radius, x = v.x, y = v.y + v.model.mid, z = v.z; let out = false; for (let i = 0; i < 16; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) { out = true; break; } if (out) continue;
      S[n] = q[0] * 4; C[n] = q[1]; this.ids[n++] = v.row; }
    if (cascade < 2) for (const b of F.bits) { const g = b.model.lod[POLY || cascade >= 0 || b.camD > 22 ? 1 : 0], q = (this.glass ? g.pg : g.po)[b.part] || (this.glass ? null : b.model.lod[0].po[b.part]); if (!q || n > 255 || b.camD > 160) continue; let out = false; for (let i = 0; i < 16; i += 4) if (P[i] * b.x + P[i + 1] * b.y + P[i + 2] * b.z + P[i + 3] < -b.r) { out = true; break; } if (out) continue; S[n] = q[0] * 4; C[n] = q[1]; this.ids[n++] = b.row; }
    this._multiDrawCount = n; if (n) this._indirectTexture.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4();

export class Fleet {
  constructor(scene) {
    this.scene = scene; this.list = []; this.bits = []; this.planes = new Float64Array(16); this.data = new Float32Array(WIDE * ROWS * 4); this.tex = new THREE.DataTexture(this.data, WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.free = Array.from({ length: ROWS }, (_, i) => ROWS - 1 - i); this.models = {}; this.atlas = { value: null }; this.opaque = this.glass = null;
  }
  /** models: { kind: { lods: [Build, Build, Build], radius, mid } }, atlas: texture. Triangles are sorted by part, so a part that came off can be drawn alone. */
  load(models, atlas) {
    this.atlas.value = atlas; let nv = 0, ni = 0; for (const k in models) for (const b of new Set(models[k].lods)) for (const s of [b.solid, b.clear]) { nv += s.count; ni += s.t.length; }
    const P = new Float32Array(nv * 3), N = new Int16Array(nv * 4), C = new Uint8Array(nv * 4), Q = new Uint8Array(nv * 4), T = new Float32Array(nv * 2), I = new Uint32Array(ni); let v = 0, i = 0; const R = (x) => Math.max(-32767, Math.min(32767, Math.round(x * 32767)));
    for (const k in models) { const m = models[k], out = this.models[k] = { kind: k, radius: m.radius, mid: m.mid, lod: [], tris: [], box: bounds(m.lods[0].solid), extra: m.extra || null }; for (const b of m.lods) { const same = m.lods.indexOf(b); if (same < out.lod.length) { out.lod.push(out.lod[same]); out.tris.push(out.tris[same]); continue; } const e = { o: [0, 0], g: [0, 0], po: {}, pg: {} }; for (const s of [b.solid, b.clear]) { const a = i, n = s.count; P.set(s.p, v * 3); T.set(s.u, v * 2); C.set(s.c, v * 4); Q.set(s.m, v * 4); for (let j = 0; j < n; j++) { N[(v + j) * 4] = R(s.n[j * 3]); N[(v + j) * 4 + 1] = R(s.n[j * 3 + 1]); N[(v + j) * 4 + 2] = R(s.n[j * 3 + 2]); N[(v + j) * 4 + 3] = R(Math.min(1, s.s[j] * 4)); } const t = s.t, first = new Uint32Array(34), key = s === b.solid ? 'o' : 'g'; for (let j = 0; j < t.length; j += 3) first[s.m[t[j] * 4] + 1]++; for (let j = 1; j < 34; j++) first[j] += first[j - 1]; for (let j = 0; j < 33; j++) if (first[j + 1] > first[j]) e['p' + key][j] = [i + first[j] * 3, (first[j + 1] - first[j]) * 3]; for (let j = 0; j < t.length; j += 3) { const w = i + first[s.m[t[j] * 4]]++ * 3; I[w] = t[j] + v; I[w + 1] = t[j + 1] + v; I[w + 2] = t[j + 2] + v; } i += t.length; v += n; e[key] = [a, i - a]; } out.lod.push(e); out.tris.push((e.o[1] + e.g[1]) / 3); } }
    const g = new THREE.BufferGeometry(), nrm = new THREE.BufferAttribute(N, 4, true); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', nrm); g.setAttribute('aNrm', nrm); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(Q, 4, false)); g.setAttribute('aUv', new THREE.BufferAttribute(T, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); this.geo = g; this.bytes = nv * 36 + ni * 4; this.verts = nv;
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.04 }); mat.shadowSide = THREE.DoubleSide; const u = { uAtlas: this.atlas };
    patchMaterial(mat, { key: 'veh-solid', uniforms: u, vertexPars: PARS, fragmentPars: FPARS, replaceVertex: { batching_vertex: BATCH }, vertex: { beginnormal_vertex: SHAPE, begin_vertex: 'transformed += vMove;' + PAINT + LIFT }, fragment: { clearcoat_normal_fragment_maps: LOOK, lights_physical_fragment: COAT, aomap_fragment: SHADE }, poly: FLAT });
    const gl = new THREE.MeshPhysicalMaterial({ color: 0x0a0c0d, roughness: 0.03, metalness: 0, ior: 1.62, transparent: true, depthWrite: false, premultipliedAlpha: true }); patchMaterial(gl, { key: 'veh-glass', uniforms: u, vertexPars: PARS, fragmentPars: FPARS, replaceVertex: { batching_vertex: BATCH }, vertex: { beginnormal_vertex: SHAPE, begin_vertex: 'transformed += vMove;' + PAINT + LIFT }, fragment: { clearcoat_normal_fragment_maps: GLOOK }, replaceFragment: { opaque_fragment: GOUT, premultiplied_alpha_fragment: '', fog_fragment: GFOG }, poly: FLAT_GLASS });
    const dm = new THREE.MeshDepthMaterial(); patchMaterial(dm, { key: 'veh-depth', vertexPars: PARS.split('varying vec4 vCol')[0], replaceVertex: { batching_vertex: BATCH } });
    this.opaque = new Batch(g, mat, this, false); this.opaque.name = 'vehicles'; this.opaque.castShadow = true; this.opaque.customDepthMaterial = dm; this.glass = new Batch(g, gl, this, true); this.glass.name = 'vehicle glass'; this.glass.renderOrder = 2; this.scene.add(this.opaque, this.glass); return this;
  }
  take() { return this.free.pop() ?? -1; }
  give(row) { if (row >= 0) this.free.push(row); }
  /** Sends the rows that changed. */
  upload(rows) { const t = this.tex; if (!rows.length) return; if (rows.length > 40) t.clearUpdateRanges(); else for (const r of rows) t.addUpdateRange(r * WIDE * 4, WIDE * 4); t.needsUpdate = true; }
}

/** Middle and half size of every part: { part: [x, y, z, hx, hy, hz] } */
function bounds(s) { const o = {}; for (let i = 0; i < s.count; i++) { const p = s.m[i * 4], b = o[p] || (o[p] = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let k = 0; k < 3; k++) { const q = s.p[i * 3 + k]; if (q < b[k]) b[k] = q; if (q > b[k + 3]) b[k + 3] = q; } } for (const p in o) { const b = o[p]; o[p] = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, (b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2]; } return o; }
// ---- writing rows ---------------------------------------------------------------------------------------------------------------------
/** Part matrix from a rotation (9 numbers, rows) and an origin. */
export function put(D, row, part, m, x, y, z) { const i = (row * WIDE + part * 4) * 4; D[i] = m[0]; D[i + 1] = m[3]; D[i + 2] = m[6]; D[i + 3] = 0; D[i + 4] = m[1]; D[i + 5] = m[4]; D[i + 6] = m[7]; D[i + 7] = 0; D[i + 8] = m[2]; D[i + 9] = m[5]; D[i + 10] = m[8]; D[i + 11] = 0; D[i + 12] = x; D[i + 13] = y; D[i + 14] = z; D[i + 15] = 1; }
export function state(D, row, k, a, b, c, d) { const i = (row * WIDE + DATA + k) * 4; D[i] = a; D[i + 1] = b; D[i + 2] = c; D[i + 3] = d; }
void U;
