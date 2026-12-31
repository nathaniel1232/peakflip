// The sea, the lakes and the rivers: clear green shallows over the real sea bed, dark deep water, wind waves, reflections of
// shores, houses and lamps, wakes, rain rings, and the look from below the surface.
//   G.water.heightAt(x, z)               the moving surface that boats and swimmers float on, -Infinity on dry land
//   G.water.wake(x, z, vx, vz, size)     call every frame for anything that moves through water. size: half its beam in metres
//   G.water.splash(x, z, size)           one ring with foam
//   G.water.flowAt(x, z, out)            current of the rivers in m/s -> { x, z }
//   G.water.under                        true while the camera is below the surface
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U, patchMaterial } from '../render/globals.js';
import { fsMaterial, fsPass, makeRT } from '../render/fsq.js';
import { NP, PACK, HALF, HN, COVER, PROPS, building } from './data.js';
import { planOf } from './plan.js';
import { CITY } from './layout.js';
import { POLY } from '../render/look.js';

/** Long waves as the shader and the boats see them: [direction x, z, length m, height m, speed]. */
export const WAVES = [[0.8, -0.6, 23, 0.075, 3.4], [0.35, -0.94, 13, 0.045, 2.6], [-0.5, -0.86, 7.3, 0.024, 2.1]];
const N = 1024, HF = N / 2, SIMN = POLY ? 256 : 512, GRID = POLY ? 3.2 : 1.6, SIMW = 204.8, STAMPS = 24;
const damp = (d) => { const s = Math.min(1, Math.max(0, d / 5)); return Math.min(1, Math.max(0, d * 3)) * (0.25 + 0.75 * s * s * (3 - 2 * s)); };
// Two maps of the 4 x 4 km around the camera, 4 m per cell, rolled: a pack always lands in the quarter given by its odd or even row and column.
// uHt: height of the ground. uRt: colour (rgb) and top (a, half metres above the sea) of what stands there, for reflections.
const MAPS = /* glsl */`uniform float uWave; uniform highp sampler2D uH; uniform highp sampler2D uHt; uniform vec4 uQ;
float farH( vec2 p ) { return textureLod( uH, ( ( p + 8192. ) / 32. + .5 ) / 513., 0. ).r; }
bool wIn( vec2 p ) { vec2 c = floor( ( p + 8192. ) / 2048. ), m = mod( c, 2. ); return abs( uQ[ int( m.x + 2. * m.y ) ] - c.y * 8. - c.x ) < .5; }
float bed( vec2 p ) { return wIn( p ) ? textureLod( uHt, p / 4096. + .5 / 1024., 0. ).r : farH( p ); }
float wDamp( float d ) { return clamp( d * 3., 0., 1. ) * ( .25 + .75 * smoothstep( 0., 5., d ) ); }
vec3 wav( vec2 p, float k ) { vec3 s = vec3( 0. ); ${WAVES.map(([a, b, l, h, v]) => `{ float w = ${(6.28318 / l).toFixed(5)}, q = dot( p, vec2( ${a}, ${b} ) ) * w + uTime * ${(v * 6.28318 / l).toFixed(5)}; s.y += sin( q ) * ${h}; s.xz -= vec2( ${a}, ${b} ) * cos( q ) * w * ${h}; }`).join(' ')} return s * k; }`;
const PARS = MAPS + /* glsl */`
uniform sampler2D uRt; uniform highp sampler2D uSim; uniform vec4 uSimP; uniform float uRain; uniform float uLakeWave;
varying vec2 vFl; vec3 wN = vec3( 0., 1., 0. ); float wR = .05, wF = 0., wT = 0., wGlow = 0.; vec3 wCol = vec3( 0. );
/** Short wind waves with sharp crests. Waves smaller than a pixel turn into roughness (z). */
vec3 ripples( vec2 p, float px, float amp, int from, int to ) {
  vec2 s = vec2( 0. ); float var = 0.;
  for ( int i = from; i < to; i ++ ) { float n = float( i ), k = .48 * pow( 1.31, n ), a = 5.3 + n * 2.39996 + sin( n * 3.7 ) * .4; vec2 d = vec2( cos( a ), sin( a ) ); d = normalize( d + vec2( -.55, .75 ) * 1.1 ); float ph = dot( p, d ) * k + uTime * sqrt( 9.8 * k ) * ( 1. + .02 * n ) + n * 1.7, st = amp * .062 * ( i < 3 ? .55 : 1. );
    float keep = 1. - smoothstep( .5, 2.4, px * k ); var += st * st * .5 * ( 1. - keep ); if ( keep > .01 ) { float e = exp( sin( ph ) - 1. ); s += d * cos( ph ) * e * st * keep * 1.6; p -= d * cos( ph ) * e * .24 / k; } }
  return vec3( s, var ); }
/** What stands on the shores, seen in the water: marches the mirrored ray over the map. a = found. */
vec4 shore( vec3 o, vec3 r, float j ) {
  float t = 3.; vec2 st = r.xz; float up = max( r.y, .004 );
  for ( int i = 0; i < 13; i ++ ) { float q = t * ( 1. + .42 * j ); vec2 p = o.xz + st * q; if ( ! wIn( p ) ) break; ivec2 c = ivec2( mod( floor( p / 4. + .5 ), 1024. ) ); vec4 m = texelFetch( uRt, c, 0 ); float y = o.y + up * q; if ( m.a * 127.5 > y + .15 ) { bool lamp = m.r > .995; return vec4( lamp ? vec3( .25 ) : m.rgb * m.rgb, lamp && uNight > .02 && y > 2. ? 2. : 1. ); } t *= 1.42; }
  return vec4( 0. ); }
float cell( vec2 p, float t0 ) { vec2 i = floor( p ), f = fract( p ) - .5; float h = slHash( i + t0 ), t = fract( uTime * 1.3 + h ), r = length( f - ( vec2( h, fract( h * 17. ) ) - .5 ) * .5 ); return sin( ( r - t * .45 ) * 60. ) * smoothstep( .05, .0, abs( r - t * .45 ) ) * ( 1. - t ); }`;
const LOOK = /* glsl */`{
  vec2 p = vSLWorld.xz; vec3 I = vSLWorld - cameraPosition; float d = length( I ); I /= d; float h = bed( p );
  #ifdef SEA
    float dep = max( - h, 0. ), wk = uWave * wDamp( dep );
  #else
    float dep = wIn( p ) ? max( vSLWorld.y - h, .12 ) : 2.5, wk = uLakeWave;
  #endif
  float px = d * .0016 / max( abs( I.y ), .06 ), gust = .45 + .75 * smoothstep( .25, .8, slNoise( p * .011 + uTime * .02 ) * .65 + slNoise( p * .043 - uTime * .03 ) * .35 ); px = min( px, d * .012 + .002 );
  vec3 s = vec3( 0. );
  #ifdef SEA
    s = wav( p, wk ) * ( 1. - smoothstep( 1., 5., px ) ); vec3 r = ripples( p, px, sqrt( max( wk, .08 ) ) * gust, 0, 17 ); s.xz = - s.xz; s.xz -= r.xy; float var = r.z;
  #else
    float fl = length( vFl ), amp = .34 * gust + .55 * fl; vec3 r; float var;
    if ( fl > .04 ) { float a = fract( uTime * .11 ), b = fract( a + .5 ), k = abs( a * 2. - 1. ); vec2 v = vFl * 9.; vec3 r1 = ripples( ( p - v * a ), px, amp, 3, 14 ), r2 = ripples( ( p - v * b ) + 31., px, amp, 3, 14 ); r = mix( r1, r2, k ); s.xz = - r.xy; var = r.z; }
    else { r = ripples( p, px, amp, 2, 16 ); s.xz = - r.xy; var = r.z; }
  #endif
  // wakes and rings
  float foam = 0.; vec2 su = ( p - uSimP.xy ) / uSimP.z + .5; if ( uSimP.w > 0. && all( greaterThan( su, vec2( .01 ) ) ) && all( lessThan( su, vec2( .99 ) ) ) ) { float e = 1. / ${SIMN}., ed = smoothstep( .5, .42, max( abs( su.x - .5 ), abs( su.y - .5 ) ) ); vec4 c = texture( uSim, su ); float dx = texture( uSim, su + vec2( e, 0. ) ).r - texture( uSim, su - vec2( e, 0. ) ).r, dz = texture( uSim, su + vec2( 0., e ) ).r - texture( uSim, su - vec2( 0., e ) ).r; s.xz -= clamp( vec2( dx, dz ) * ( 1. / ( 2. * uSimP.z * e ) ), -.7, .7 ) * ed; foam = max( foam, c.b * ed * smoothstep( .25, .8, slNoise( p * 3.1 + uTime * .3 ) * .55 + slNoise( p * 9.3 - uTime * .4 ) * .3 + c.b * .55 ) ); }
  if ( uRain > .01 && d < 30. ) { float k = uRain * ( 1. - d / 30. ); vec2 q = p * 2.3; float e = .02; float a = cell( q, 0. ) + cell( q * 1.37 + 5., 3. ); s.x += ( cell( q + vec2( e, 0. ), 0. ) + cell( ( q + vec2( e, 0. ) ) * 1.37 + 5., 3. ) - a ) * k * 1.2; s.z += ( cell( q + vec2( 0., e ), 0. ) + cell( ( q + vec2( 0., e ) ) * 1.37 + 5., 3. ) - a ) * k * 1.2; } var += uRain * .004;
  // foam: a thin lace where the water meets sand and rock, white caps in a gale, streaks on the river
  #ifdef SEA
    float n1 = slNoise( p * 1.7 + uTime * .11 ), n2 = slNoise( p * 6.1 - uTime * .17 ), run = dep + ( n1 - .5 ) * .16 + sin( uTime * .75 + n1 * 5. + p.x * .13 ) * .05; float lace = smoothstep( .13, .05, abs( run - .10 ) ) * smoothstep( .3, .62, n2 * .6 + n1 * .4 ) + smoothstep( .05, .02, abs( run - .30 ) ) * smoothstep( .5, .72, n2 ) * .7;
    foam = max( foam, lace * smoothstep( 90., 25., d ) * clamp( .3 + uWave * .4, 0., .85 ) * step( .001, dep ) );
    foam = max( foam, smoothstep( 1.5, 3., wk ) * smoothstep( .70, .86, slNoise( p * .21 + uTime * .22 ) * .5 + slNoise( p * vec2( .9, .5 ) - uTime * .3 ) * .3 + n2 * .2 ) * .8 );
  #else
    foam = max( foam, smoothstep( .35, .8, length( vFl ) ) * smoothstep( .66, .84, slNoise( p * .9 - vFl * uTime * 3. ) * .6 + slNoise( p * 3.3 - vFl * uTime * 9. ) * .4 ) * smoothstep( 140., 30., d ) * .55 );
  #endif
  wN = normalize( vec3( s.x, 1., s.z ) ); vec3 rf = reflect( I, wN ); if ( rf.y < .015 && I.y < 0. ) { rf.y = .015 + .3 * abs( rf.y ); rf = normalize( rf ); wN = normalize( rf - I ); }
  float nv = clamp( dot( - I, wN ), 0., 1. ), F = .02 + .98 * pow( 1. - nv, 5. ), cr = sqrt( 1. - ( 1. - nv * nv ) * .5653 );
  // how much of the bottom is seen: gone after a few metres, faster far away where the ground is drawn coarsely
  float path = dep * ( 1. / max( cr, .3 ) + .55 ); wT = exp( - path * .34 ) * ( 1. - smoothstep( 220., 390., d ) ); 
  #ifndef SEA
    wT *= exp( - path * .35 );
  #endif
  vec3 deep = vec3( .0055, .0215, .0265 ), green = vec3( .020, .066, .052 ); 
  #ifndef SEA
    deep = vec3( .014, .020, .013 ); green = vec3( .035, .040, .020 );
  #endif
  vec3 c = mix( green, deep, smoothstep( .4, 7., dep ) ); c = mix( c, green * 1.15, clamp( s.y * wk * .9 + .02 * uWave, 0., .3 ) );
  if ( dep < 3. && d < 60. ) { vec3 rr = refract( I, wN, .752 ); vec2 q = ( p + rr.xz / max( - rr.y, .3 ) * dep ) * 1.15; float t = uTime * .55; q += vec2( slNoise( q * .9 + t ), slNoise( q * .9 - t + 7. ) ) * .8; float a = abs( slNoise( q * 1.7 + t * .6 ) - .5 ), b = abs( slNoise( q * 2.1 - t * .7 + 3. ) - .5 ); wGlow = pow( clamp( 1. - ( a + b ) * 1.9, 0., 1. ), 5. ) * smoothstep( .05, .35, dep ) * smoothstep( 3., .8, dep ) * ( 1. - d / 60. ); }
  wF = clamp( foam, 0., 1. ); wT *= 1. - wF; if ( ! gl_FrontFacing ) { wN = - wN; wT = .55; F = .1; c = green * 2.; }
  diffuseColor.rgb = mix( c * ( 1. - wT ), vec3( .72, .76, .76 ), wF ); diffuseColor.a = 1. - wT * ( 1. - F ); wCol = rf; wR = mix( clamp( sqrt( sqrt( 2. * var + .00012 ) ), .1, .42 ), .85, wF );
}`;
const MIRROR = /* glsl */`{ float d = distance( vSLWorld, cameraPosition ); if ( gl_FrontFacing && d < 2600. ) { vec4 m = shore( vSLWorld, normalize( wCol ), slIGN( gl_FragCoord.xy ) ); if ( m.a > 0. ) { float sun = .5 + .5 * clamp( dot( normalize( uSunDir.xz + 1e-4 ), - normalize( wCol.xz ) ), -1., 1. ); vec3 l = m.rgb * ( uSkyAmb * .34 + uSunCol * .3 * sun * clamp( uSunDir.y * 4., 0., 1. ) + vec3( .05, .035, .015 ) * uNight ); if ( m.a > 1.5 ) l += vec3( 1., .62, .27 ) * uNight * 2.6; radiance = mix( radiance, l, 1. - smoothstep( 1400., 2600., d ) ); } } }`;

/** Low poly look: flat facets. Turquoise over the shallows, blue further out, a white line along the shore, glints of the sun. */
const FLAT = /* glsl */`float wA = 1., wFo = 0.; vec3 wE = vec3( 0. ); {
  vec2 p = vSLWorld.xz; vec3 I = vSLWorld - cameraPosition; float d = length( I ), h = bed( p ); I /= d;
  #ifdef SEA
    float dep = max( - h, 0. ); vec3 c = mix( mix( vec3( .13, .40, .38 ), vec3( .035, .185, .24 ), smoothstep( .3, 5., dep ) ), vec3( .017, .095, .155 ), smoothstep( 4., 15., dep ) );
  #else
    float dep = wIn( p ) ? max( vSLWorld.y - h, .12 ) : 2.5; vec3 c = mix( vec3( .10, .21, .17 ), vec3( .028, .085, .105 ), smoothstep( .3, 4., dep ) );
  #endif
  vec2 q = ( p - vFl * uTime * 5. ) / 5.2 + .22 * sin( p.yx * .21 + uTime * .5 ), g = floor( q ), f = fract( q ); float k = slHash( g + step( f.x, f.y ) * 17.3 ), tw = sin( uTime * .9 + k * 6.283 ) * smoothstep( 190., 10., d ); c *= 1. + .13 * tw;
  float run = .10 + .07 * sin( uTime * .8 + p.x * .21 + p.y * .17 ); 
  #ifdef SEA
    wFo = step( dep, run ) * step( .001, dep ) * step( d, 420. );
  #else
    wFo = step( .80, length( vFl ) * ( .7 + .5 * k ) ) * .7;
  #endif
  vec2 su = ( p - uSimP.xy ) / uSimP.z + .5; if ( uSimP.w > 0. && all( greaterThan( su, vec2( .02 ) ) ) && all( lessThan( su, vec2( .98 ) ) ) ) { vec4 s = textureLod( uSim, su, 0. ); wFo = max( wFo, step( .30 + .35 * k, s.b ) ); c *= 1. + clamp( s.r * 2., -.4, .5 ); }
  if ( ! gl_FrontFacing ) { wA = .5; c = vec3( .05, .16, .16 ); wFo = 0.; } else wA = mix( mix( .5, 1., smoothstep( .1, 2.6, dep ) ), 1., smoothstep( 120., 240., d ) );
  vec3 n = normalize( normal * mat3( viewMatrix ) + vec3( .05 * tw, 0., .04 * tw * sin( k * 40. ) ) ); if ( n.y < 0. ) n = - n; float F = pow( 1. - clamp( dot( - I, n ), 0., 1. ), 4. ); vec3 r = reflect( I, n ); wE = mix( uPolyFog.rgb, uSkyAmb * .32, clamp( r.y * 1.6, 0., 1. ) ) * F * .7 + uSunCol * .5 * step( .985, dot( r, uSunDir ) ) * step( 0., uSunDir.y ); wE *= 1. - wFo;
  #ifdef SEA
    if ( h > .6 && d < 1500. ) { c = vec3( .10, .10, .105 ); F = wFo = 0.; wA = 1.; wE = vec3( 0. ); } // under the land: seen through a hole in the ground
  #endif
  diffuseColor.rgb = mix( c * ( 1. - .6 * F ), vec3( .80, .84, .85 ), wFo ); wA = max( wA, wFo );
}`;
/** One step of the water around the player: r height, g speed, b foam. */
const SIM = /* glsl */`varying vec2 vUv; uniform sampler2D tS; uniform highp sampler2D uHt; uniform vec2 uShift; uniform vec4 uAt; uniform float uDt; uniform vec4 uS[ ${STAMPS} ]; uniform vec2 uSk[ ${STAMPS} ]; uniform int uSn;
void main() { vec2 u = vUv + uShift; float e = 1. / ${SIMN}.; vec4 c = vec4( 0. ); if ( all( greaterThan( u, vec2( e ) ) ) && all( lessThan( u, vec2( 1. - e ) ) ) ) { c = texture2D( tS, u ); float n = texture2D( tS, u + vec2( e, 0. ) ).r + texture2D( tS, u - vec2( e, 0. ) ).r + texture2D( tS, u + vec2( 0., e ) ).r + texture2D( tS, u - vec2( 0., e ) ).r; c.g += ( n * .25 - c.r ) * uDt * 62.; c.g *= exp( - uDt * .55 ); c.r += c.g * uDt; c.r *= exp( - uDt * .3 ); c.b *= exp( - uDt * .22 ); c.b = mix( c.b, .25 * ( texture2D( tS, u + vec2( e, 0. ) ).b + texture2D( tS, u - vec2( e, 0. ) ).b + texture2D( tS, u + vec2( 0., e ) ).b + texture2D( tS, u - vec2( 0., e ) ).b ), uDt * 1.6 ); }
  vec2 p = uAt.xy + ( vUv - .5 ) * uAt.z; for ( int i = 0; i < ${STAMPS}; i ++ ) { if ( i >= uSn ) break; vec2 q = p - uS[ i ].xy; float r = uS[ i ].z, g = exp( - dot( q, q ) / ( r * r ) ); c.g -= g * uS[ i ].w; c.b += g * uSk[ i ].x; }
  float b = texture2D( uHt, p / 4096. + .5 / 1024. ).r; c.rg *= smoothstep( .05, -.35, b - uAt.w ); c.r = clamp( c.r, -1.2, 1.2 ); c.b = min( c.b, 1.3 ); gl_FragColor = c; }`;

export class Water {
  constructor(scene, world, stream) {
    this.world = world; this.scene = scene; this.wave = 1; this.under = false; this.lakes = new Map(); const n = 513, hT = new THREE.DataTexture(world.far, n, n, THREE.RedFormat, THREE.FloatType); hT.minFilter = hT.magFilter = THREE.LinearFilter; hT.needsUpdate = true;
    this.hd = new Float32Array(N * N).fill(-14); this.rd = new Uint8Array(N * N * 4); const tex = (d, f, t, l) => { const x = new THREE.DataTexture(d, N, N, f, t); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = x.magFilter = l; x.needsUpdate = true; return x; }; this.hT = tex(this.hd, THREE.RedFormat, THREE.FloatType, THREE.LinearFilter); this.rT = tex(this.rd, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.NearestFilter);
    this.q = [-1, -1, -1, -1]; this.job = null; this.stamps = []; this.simOn = 0; this.simX = this.simZ = 0;
    this.sim = [makeRT(SIMN, SIMN), makeRT(SIMN, SIMN)]; this.mSim = fsMaterial(SIM, { tS: { value: null }, uHt: { value: this.hT }, uShift: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector4() }, uDt: { value: 0 }, uS: { value: Array.from({ length: STAMPS }, () => new THREE.Vector4()) }, uSk: { value: Array.from({ length: STAMPS }, () => new THREE.Vector2()) }, uSn: { value: 0 } });
    this.U = { uWave: { value: 1 }, uLakeWave: { value: 0.4 }, uH: { value: hT }, uHt: { value: this.hT }, uRt: { value: this.rT }, uQ: { value: new THREE.Vector4(-1, -1, -1, -1) }, uSim: { value: this.sim[0].texture }, uSimP: { value: new THREE.Vector4(0, 0, SIMW, 0) }, uRain: { value: 0 } };
    const make = (sea) => patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), { key: 'water3-' + sea, uniforms: this.U, defines: sea ? { SEA: 1 } : {},
      vertexPars: 'uniform float uTime; ' + MAPS + ' attribute vec2 aFlow; varying vec2 vFl;', vertex: { begin_vertex: `vFl = aFlow; 
        #ifdef SEA
          { vec2 q = ( modelMatrix * vec4( position, 1. ) ).xz; float r = max( abs( position.x ), abs( position.z ) ); if ( r < 95. ) transformed.y += wav( q, uWave * wDamp( max( - bed( q ), 0. ) ) ).y * ( 1. - smoothstep( 55., 95., r ) ); }
        #endif` },
      fragmentPars: PARS, replaceFragment: { map_fragment: LOOK, roughnessmap_fragment: 'float roughnessFactor = wR;' },
      fragment: { normal_fragment_maps: 'normal = normalize( mat3( viewMatrix ) * wN );', emissivemap_fragment: 'totalEmissiveRadiance += wGlow * wT * uSunCol * max( uSunDir.y, 0. ) * vec3( .13, .16, .11 );', lights_fragment_maps: MIRROR },
      poly: { fragmentPars: MAPS + ' uniform highp sampler2D uSim; uniform vec4 uSimP; varying vec2 vFl;', fragment: { emissivemap_fragment: 'totalEmissiveRadiance += wE;' }, replaceFragment: { map_fragment: FLAT, opaque_fragment: 'gl_FragColor = vec4( outgoingLight * wA, wA );', fog_fragment: '{ vec4 slA = slAerial( gl_FragCoord.xy, distance( vSLWorld, cameraPosition ) ); if ( uAtmosOn > .5 ) gl_FragColor.rgb = gl_FragColor.rgb * slA.a + slA.rgb * gl_FragColor.a; }' } } });
    this.matSea = make(1); this.matLake = make(0);
    // sea: squares of 1.6 m around the camera that keep their place on the world, wider and wider further out
    const c = [0]; for (let s = GRID, x = 0; x < 27000;) { x += s; c.push(x); if (x > 56) s *= POLY ? 1.36 : 1.27; } const L = [...c.slice(1).reverse().map((v) => -v), ...c], m = L.length, pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3), idx = []; for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k++) { pos[k * 3] = L[i]; pos[k * 3 + 2] = L[j]; nor[k * 3 + 1] = 1; if (i < m - 1 && j < m - 1) idx.push(k, k + m, k + 1, k + 1, k + m, k + m + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aFlow', new THREE.BufferAttribute(new Int8Array(m * m * 2), 2, true)); g.setIndex(idx); this.sea = new THREE.Mesh(g, this.matSea); this.sea.frustumCulled = false; this.sea.receiveShadow = true; this.sea.renderOrder = -5; this.sea.name = 'sea'; scene.add(this.sea);
    // the water seen from inside: shells of thin colour, one behind the other, so that far things fade into green
    const fog = this.fog = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.BackSide, vertexColors: false, opacity: 0.26 })); fog.material.defines = { SL_NO_ATMOS: 1 }; { const P = [], I = []; let o = 0; for (const r of [34, 22, 14, 8, 4.5, 2.4, 1.1]) { const s = new THREE.SphereGeometry(r, 20, 12); P.push(...s.attributes.position.array); for (const i of s.index.array) I.push(i + o); o += s.attributes.position.count; } fog.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fog.geometry.setIndex(I); } fog.visible = false; fog.frustumCulled = false; fog.renderOrder = 50; fog.name = 'under water'; scene.add(fog);
    stream.on('pack', (p) => { this.q = this.q.map((k) => (k === p.k ? -1 : k)); if (!p.water) return; const q = new THREE.BufferGeometry(), n = p.water.pos.length / 3, nn = new Float32Array(n * 3); for (let i = 1; i < nn.length; i += 3) nn[i] = 1; q.setAttribute('position', new THREE.BufferAttribute(p.water.pos, 3)); q.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); q.setAttribute('aFlow', new THREE.BufferAttribute(p.water.flow, 2, true)); q.setIndex(new THREE.BufferAttribute(p.water.idx, 1)); q.computeBoundingSphere(); const m = new THREE.Mesh(q, this.matLake); m.position.set((p.k % NP) * PACK - HALF, 0, ((p.k / NP) | 0) * PACK - HALF); m.receiveShadow = true; m.renderOrder = -4; m.name = 'lakes'; scene.add(m); this.lakes.set(p.k, m); });
    stream.on('dropPack', (p) => { const m = this.lakes.get(p.k); if (m) { scene.remove(m); m.geometry.dispose(); this.lakes.delete(p.k); } });
  }
  /** Moving surface at a point, -Infinity on dry land. */
  heightAt(x, z) { const y = this.world.waterAt(x, z); if (y === -Infinity) return y; const t = U.uTime.value; let s = 0; if (y === 0) { for (const [a, b, l, h, v] of WAVES) s += Math.sin((x * a + z * b + t * v) * 6.28318 / l) * h; s *= this.wave * damp(-this.world.baseAt(x, z)); } return y + s; }
  /** Current in m/s. The Otra runs at about one metre a second. */
  flowAt(x, z, out = {}) { out.x = out.z = 0; const p = this.world.packAt(x, z); if (p?.rh && this.world.waterAt(x, z) > 0.02) { const u = (x - p.X0) / 32, v = (z - p.Z0) / 32, i = Math.max(1, Math.min(63, Math.round(u))), j = Math.max(1, Math.min(63, Math.round(v))), h = p.rh, a = h[j * 65 + i - 1] - h[j * 65 + i + 1], b = h[(j - 1) * 65 + i] - h[(j + 1) * 65 + i], l = Math.hypot(a, b); if (l > 0.004) { const s = Math.min(1.6, 0.5 + l * 2) / l; out.x = a * s; out.z = b * s; } } return out; }
  /** Something moves through the water here. size: half its beam. */
  wake(x, z, vx, vz, size = 1) {
    const v = Math.hypot(vx, vz); if (v < 0.25 || this.stamps.length >= STAMPS) return; const c = G.camera.position; if (Math.abs(x - c.x) > SIMW / 2 || Math.abs(z - c.z) > SIMW / 2) return; for (const s of this.stamps) if (Math.abs(s[0] - x) < size && Math.abs(s[1] - z) < size) return;
    const k = Math.min(1, v / 7); this.stamps.push([x, z, Math.max(0.55, size), Math.min(9, 1.3 + v * 1.1) * Math.min(1, size + 0.2), k * k * 5 * Math.min(1, size) + (v > 1 ? 0.35 : 0.05)]); this.simOn = 26;
  }
  splash(x, z, size = 1) { if (this.stamps.length < STAMPS) { this.stamps.push([x, z, Math.max(0.5, size), 60 * Math.min(1.5, size), 14]); this.simOn = 20; } }

  /** Copies packs into the rolled maps, some rows per frame. */
  _maps(cam, all) {
    const c0 = Math.floor((cam.x + HALF) / PACK - 0.5), r0 = Math.floor((cam.z + HALF) / PACK - 0.5), own = Math.floor((cam.z + HALF) / PACK) * NP + Math.floor((cam.x + HALF) / PACK); let best = null; if (!this.job) for (let r = r0; r <= r0 + 1; r++) for (let c = c0; c <= c0 + 1; c++) { if (c < 0 || r < 0 || c >= NP || r >= NP) continue; const k = r * NP + c, i = (c & 1) + (r & 1) * 2, p = this.world.packs[k]; if (this.q[i] === k || !p) continue; if (!best || k === own) best = { k, i, p, row: 0 }; } if (best) { this.job = best; this.q[best.i] = -1; } const J = this.job; if (!J) return false;
    const { p, i } = J, X = (i & 1) * HF, Z = (i >> 1) * HF, to = all || J.k === own ? HF : Math.min(HF, J.row + 48), H = p.H, hd = this.hd, rd = this.rd, cov = p.cover;
    for (let j = J.row; j < to; j++) { hd.set(H.subarray(j * HN, j * HN + HF), (Z + j) * N + X); for (let q = 0, o = ((Z + j) * N + X) * 4, e = j * HN, f = j * HF; q < HF; q++, o += 4, e++, f++) { const h = H[e], v = cov[f], fo = v >> 4, k = v & 15, top = h < 0 ? 0 : h + (fo > 3 ? 5 + fo * 0.7 : 0); rd[o + 3] = Math.max(0, Math.min(255, top * 2)); if (fo > 3) { rd[o] = 58; rd[o + 1] = 74; rd[o + 2] = 44; } else if (k === COVER.ROCK || k === COVER.SAND) { rd[o] = 148; rd[o + 1] = 142; rd[o + 2] = 134; } else if (k === COVER.CITY || k === COVER.YARD) { rd[o] = 128; rd[o + 1] = 127; rd[o + 2] = 124; } else { rd[o] = 84; rd[o + 1] = 102; rd[o + 2] = 56; } } } J.row = to;
    if (to === HF) { if (!POLY && !this._things(J, p, X, Z, all || J.k === own ? 1e9 : 90)) return true; this.q[i] = J.k; this.U.uQ.value.fromArray(this.q); this.job = null; this.hT.needsUpdate = this.rT.needsUpdate = true; } return true;
  }
  /** Houses, moored boats and lamps in the reflection map. */
  _things(J, p, X, Z, max) {
    const rd = this.rd, put = (i, j, r, g, b, top) => { if (i < 0 || j < 0 || i >= HF || j >= HF) return; const o = ((Z + j) * N + X + i) * 4; rd[o] = r; rd[o + 1] = g; rd[o + 2] = b; rd[o + 3] = Math.min(255, top * 2); };
    let b = J.b || 0; for (let n = 0; b < p.bCls.length && n < max; b++) { const h = p.bWh[b] / 10, y = p.bY[b] / 100 - 20; if (y > 24 || h < 2) continue; n++; const cx = p.bPos[b * 2] / 40, cz = p.bPos[b * 2 + 1] / 40; let c = 0xe6e4dc; try { c = planOf(building(p, b), p, CITY.plan).look.col; } catch { /* keeps white */ } const R0 = Math.min(250, c >> 16 & 255), g = c >> 8 & 255, bl = c & 255; for (let q = p.brStart[b]; q < p.brStart[b + 1]; q++) { const x = cx + p.br[q * 5] / 200, z = cz + p.br[q * 5 + 1] / 200, u = p.br[q * 5 + 2] / 200, v = p.br[q * 5 + 3] / 200, w = p.br[q * 5 + 4] / 1000, co = Math.cos(w), si = Math.sin(w), R = Math.hypot(u, v); for (let j = Math.floor(z - R); j <= z + R + 1; j++) for (let i = Math.floor(x - R); i <= x + R + 1; i++) { const dx = i - x, dz = j - z; if (Math.abs(dx * co + dz * si) <= u + 0.35 && Math.abs(dz * co - dx * si) <= v + 0.35) put(i, j, R0, g, bl, y + h + (p.bRf[b] ? 1.5 : 0.4)); } } }
    J.b = b; if (b < p.bCls.length) return false;
    for (let i = 0; i < p.pType.length; i++) { const t = PROPS[p.pType[i]]; if (t !== 'lamp' && t !== 'boat' && t !== 'sail') continue; const a = Math.round(p.pPos[i * 2] / 80), b = Math.round(p.pPos[i * 2 + 1] / 80), y = p.H[Math.min(512, b) * HN + Math.min(512, a)]; if (t === 'lamp') { if (y < 30) put(a, b, 255, 226, 160, y + 6); } else put(a, b, 214, 216, 216, 1.3); } return true;
  }
  /** Rings and wakes of the last seconds around the camera. */
  _ripple(dt, cam) {
    const A = G.physics?.actors; if (A && dt > 0) { const p = G.player; if (p) G.physics.actorsNear(p.x, p.z, 90, (a) => { const v = Math.abs(a.vx || 0) + Math.abs(a.vz || 0); if (v < 0.4 || a.y > 2) return; const w = this.world.waterAt(a.x, a.z); if (w === -Infinity || a.y > w + 0.7 || a.y + (a.h || 1.8) < w) return; this.wake(a.x, a.z, a.vx || 0, a.vz || 0, a.box ? a.hx : 0.45); }); }
    this.simOn -= dt; const P = this.U.uSimP.value; if (this.simOn <= 0 || dt <= 0) { if (this.simOn <= 0) P.w = 0; this.stamps.length = 0; return; }
    const s = SIMW / SIMN, x = Math.round(cam.x / s) * s, z = Math.round(cam.z / s) * s, u = this.mSim.uniforms, [a, b] = this.sim; u.uShift.value.set((x - this.simX) / SIMW, (z - this.simZ) / SIMW); if (!P.w) u.uShift.value.set(9, 9); this.simX = x; this.simZ = z; const lv = this.world.waterAt(cam.x, cam.z); u.uAt.value.set(x, z, SIMW, lv > 0 ? lv : 0); u.uDt.value = Math.min(dt, 0.033); u.tS.value = a.texture; u.uSn.value = this.stamps.length; this.stamps.forEach((q, i) => { u.uS.value[i].set(q[0], q[1], q[2], q[3] * Math.min(1, dt * 60)); u.uSk.value[i].set(q[4] * dt, 0); }); this.stamps.length = 0;
    const R = G.renderer, was = R.getRenderTarget(); fsPass(R, this.mSim, b); R.setRenderTarget(was); this.sim = [b, a]; this.U.uSim.value = b.texture; P.set(x, z, SIMW, 1);
  }
  update(dt, cam) {
    const w = G.weather?.speed ?? 3, c = cam.position, S = this.sea; this.wave += (Math.min(3, 0.35 + (w || 3) * 0.2) - this.wave) * Math.min(1, dt * 0.2); this.U.uWave.value = this.wave; this.U.uLakeWave.value = 0.3 + 0.2 * this.wave; this.U.uRain.value = G.fx?.rainRate || 0; S.position.set(Math.round(c.x / GRID) * GRID, 0, Math.round(c.z / GRID) * GRID);
    for (let i = 0; i < 4 && this._maps(c, this.q[0] + this.q[1] + this.q[2] + this.q[3] === -4); i++); this._ripple(dt, c);
    const y = this.world.waterAt(c.x, c.z), base = this.world.baseAt(c.x, c.z), was = this.under; this.under = y > -Infinity && c.y < this.heightAt(c.x, c.z) - 0.02 && c.y > base - 0.6; S.visible = !(c.y < base - 1 && c.y < 1); // deep in a tunnel there is no sea
    if (this.under || was) { this.fog.visible = this.under; if (G.pipeline) G.pipeline.fx.water = this.under ? 1 : 0; const a = U.uSkyAmb.value, s = Math.max(0, U.uSunDir.value.y), q = U.uSunCol.value, k = Math.exp(-Math.max(0, y - c.y) * 0.1) * 0.9 + 0.1; this.fog.material.color.setRGB((a.r * 0.05 + q.r * 0.014 * s) * k, (a.g * 0.19 + q.g * 0.06 * s) * k, (a.b * 0.17 + q.b * 0.055 * s) * k, THREE.LinearSRGBColorSpace); this.fog.position.copy(c); if (this.under !== was) G.audio?.play?.('splash', { x: c.x, y, z: c.z, vol: 0.5 }); }
  }
}
