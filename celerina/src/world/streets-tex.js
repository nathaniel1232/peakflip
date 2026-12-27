// Ground and wall surfaces painted on the GPU at start-up: one texture array, every layer tiles.
// Channels: xy = normal, z = height 0..1, w = tone (brightness of the single stone, plank or grain).
import * as THREE from 'three';
import { fsMaterial, fsPass, makeRT } from '../render/fsq.js';

/** Layer numbers and how many metres one tile covers. depth = height of the relief in metres. */
export const TILE = {
  asphalt: { i: 0, size: 2.4, depth: 0.007 }, setts: { i: 1, size: 2.4, depth: 0.016 }, slabs: { i: 2, size: 3.2, depth: 0.007 }, trodden: { i: 3, size: 3, depth: 0.04 }, lumps: { i: 4, size: 2.4, depth: 0.17 },
  stone: { i: 5, size: 2.4, depth: 0.07 }, planks: { i: 6, size: 1.6, depth: 0.012 }, concrete: { i: 7, size: 3, depth: 0.012 }, ballast: { i: 8, size: 2, depth: 0.07 }, ice: { i: 9, size: 4, depth: 0.004 },
};
const N = 10, SIZE = 1024;

const PAINT = /* glsl */`
precision highp float; varying vec2 vUv; uniform int uK;
vec2 h22( vec2 i, vec2 per ) { i = mod( i, per ); vec3 q = fract( vec3( i.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
float h21( vec2 i, vec2 per ) { return h22( i + 7.3, per ).x; }
float gn( vec2 p, vec2 per ) { vec2 i = floor( p ), f = fract( p ), u = f * f * f * ( f * ( f * 6. - 15. ) + 10. );
  #define GR( o ) dot( normalize( h22( i + o, per ) * 2. - 1. + 1e-4 ), f - o )
  return 1.4 * mix( mix( GR( vec2( 0. ) ), GR( vec2( 1., 0. ) ), u.x ), mix( GR( vec2( 0., 1. ) ), GR( vec2( 1. ) ), u.x ), u.y ); }
float gn( vec2 p, float per ) { return gn( p, vec2( per ) ); }
float fb( vec2 uv, float f, int oct ) { float s = 0., a = .5; for ( int i = 0; i < oct; i ++ ) { s += a * gn( uv * f + float( i ) * 0., f ); a *= .5; f *= 2.; } return s; }
// F1, F2, cell id a and b
vec4 vo( vec2 p, vec2 per, float jit ) { vec2 n = floor( p ), f = fract( p ), id = vec2( 0. ); float a = 9., b = 9.; for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = vec2( i, j ), o = .5 + jit * ( h22( n + g, per ) - .5 ), r = g + o - f; float d = dot( r, r ); if ( d < a ) { b = a; a = d; id = h22( n + g + 3.7, per ); } else if ( d < b ) b = d; } return vec4( sqrt( a ), sqrt( b ), id ); }
float edge( float fx, float fy, vec2 s, float r ) { vec2 d = vec2( min( fx, 1. - fx ), min( fy, 1. - fy ) ) * s; vec2 q = max( vec2( r ) - d, 0. ); return r - length( q ); }   // distance to the border of a cell with round corners, up to r

vec2 asphalt( vec2 uv ) {
  vec4 a = vo( uv * 210., vec2( 210. ), .9 ), b = vo( uv * 118. + .4, vec2( 118. ), .9 ), c = vo( uv * 330., vec2( 330. ), 1. );
  float sa = 1. - smoothstep( .22, .62, a.x ), sb = ( 1. - smoothstep( .25, .6, b.x ) ) * step( .45, b.z ), sc = 1. - smoothstep( .2, .7, c.x );
  float h = max( sa * ( .45 + .5 * a.z ), sb * ( .6 + .4 * b.w ) ) * .8 + sc * .12 + gn( uv * 9., 9. ) * .12 + gn( uv * 34., 34. ) * .07;
  float t = .5 + ( sb > .4 ? ( b.w - .5 ) * .75 : ( a.w - .5 ) * .5 * sa ) + gn( uv * 5., 5. ) * .16 + gn( uv * 19., 19. ) * .1;
  // hairline cracks
  vec2 w = uv + vec2( gn( uv * 7., 7. ), gn( uv * 7. + 3.5, 7. ) ) * .035; vec4 k = vo( w * 3., vec2( 3. ), 1. ); float cr = 1. - smoothstep( .0, .006, k.y - k.x ); cr *= smoothstep( .1, .4, gn( uv * 4. + 1.3, 4. ) + .1 ); h = mix( h, -.15, cr ); t = mix( t, .08, cr );
  return vec2( h * .9 + .08, t );
}
vec2 setts( vec2 uv ) {
  vec2 p = uv * 2.4 + vec2( gn( uv * 6., 6. ), gn( uv * 6. + 2.5, 6. ) ) * .006; float col = floor( p.x / 1.2 ), x = fract( p.x / 1.2 ) * 1.2 - .6; const float R = .86; float f = R - sqrt( R * R - x * x ), y = p.y / .1 + f / .1, row = floor( y ), fy = fract( y );
  float arc = asin( x / R ) * R, w = 1.3287 / 13., a = arc / w + 6.5 + mod( row, 2. ) * .5, ci = floor( a ), fx = fract( a ); vec2 id = vec2( ci + col * 17. + 40., row ), per = vec2( 512., 24. ), r = h22( id, per ), r2 = h22( id + 91., per );
  float e = edge( clamp( ( fx - .5 ) * ( 1. + r.x * .14 ) + .5 + ( r.y - .5 ) * .06, 0., 1. ), clamp( ( fy - .5 ) * ( 1. + r2.x * .14 ) + .5 + ( r2.y - .5 ) * .06, 0., 1. ), vec2( w, .1 ), .03 );
  float d = smoothstep( .004, .019, e ), top = .72 + .2 * ( r2.y - .5 ) + ( ( fx - .5 ) * ( r.x - .5 ) + ( fy - .5 ) * ( r.y - .5 ) ) * .42 + gn( uv * 90., 90. ) * .09 + gn( uv * 210., 210. ) * .06;
  float t = mix( .24, .52 + ( r.x - .5 ) * .5 + ( vo( uv * 260., vec2( 260. ), 1. ).z - .5 ) * .26 + gn( uv * 60., 60. ) * .1, d ); return vec2( mix( .12 + gn( uv * 120., 120. ) * .05, top, d ), t );
}
float joint( float k, float row, float n ) { return k + ( h22( vec2( mod( k, n ), row ), vec2( n, 8. ) ).x - .5 ) * .56; }
vec2 slabs( vec2 uv ) {
  float y = uv.y * 8., row = floor( y ), fy = fract( y ), n = 5., u = uv.x * n + h21( vec2( row, 3. ), vec2( 8. ) ) * n, k = floor( u ), a = joint( k, row, n ), b = joint( k + 1., row, n ); if ( u < a ) { b = a; k -= 1.; a = joint( k, row, n ); } else if ( u >= b ) { a = b; k += 1.; b = joint( k + 1., row, n ); }
  float len = ( b - a ) * .64, fx = ( u - a ) / ( b - a ); vec2 r = h22( vec2( mod( k, n ), row ) + 31., vec2( 64. ) ); float e = edge( fx, fy, vec2( len, .4 ), .02 ), d = smoothstep( .003, .011, e );
  float ch = vo( uv * 240., vec2( 240. ), 1. ).x, top = .7 + ( r.x - .5 ) * .14 + ( ( fx - .5 ) * ( r.x - .5 ) + ( fy - .5 ) * ( r.y - .5 ) ) * .24 - ch * .11 + gn( uv * 24., 24. ) * .05;
  float t = mix( .2, .52 + ( r.y - .5 ) * .34 + ( vo( uv * 300., vec2( 300. ), 1. ).w - .5 ) * .3 + gn( uv * 14., 14. ) * .14, d ); return vec2( mix( .18, top, d ), t );
}
// boot print: sole and heel with cleats, returns depth 0..1
float boot( vec2 p ) { float w = .043 + .012 * smoothstep( -.02, .09, p.y ), s = length( ( p - vec2( 0., .05 ) ) / vec2( w, .092 ) ), h = length( ( p - vec2( .003, -.102 ) ) / vec2( .037, .046 ) ), k = 1. - smoothstep( .5, 1.18, min( s, h ) ); return k * ( .8 + .2 * smoothstep( -.3, .5, sin( p.y * 170. + abs( p.x ) * 80. ) ) ); }
vec2 trodden( vec2 uv ) {
  float base = .66 + fb( uv, 5., 5 ) * .34, h = base, t = .55 + gn( uv * 7., 7. ) * .2;
  // many feet: later prints cut into earlier ones, most are half worn away
  for ( int L = 0; L < 6; L ++ ) { float n = L == 0 ? 6. : L == 1 ? 7. : L == 2 ? 5. : L == 3 ? 8. : L == 4 ? 9. : 6.; vec2 q = uv * n + float( L ) * .37, c = floor( q ); for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = c + vec2( i, j ), r = h22( g + float( L ) * 19., vec2( n ) ), r2 = h22( g + float( L ) * 19. + 50., vec2( n ) ); if ( r2.x > .8 ) continue; vec2 o = ( q - g - .1 - r * .8 ) / n * 3.; float an = ( r2.y - .5 ) * 2.2 + ( r2.x > .4 ? 3.14 : 0. ) + 1.57 * step( .55, fract( r.x * 7. ) ), cs = cos( an ), sn = sin( an ); o = vec2( cs * o.x + sn * o.y, cs * o.y - sn * o.x ); o += vec2( gn( uv * 60., 60. ), gn( uv * 60. + 9., 60. ) ) * .006; float k = boot( o ), dp = .07 + .2 * fract( r.y * 9. ) * fract( r.y * 9. ) + float( L ) * .012; h = mix( h, min( h, base - dp * k ) - dp * .25 * k, .9 ); } }
  h += gn( uv * 90., 90. ) * .05;
  // grit
  vec4 g = vo( uv * 120., vec2( 120. ), 1. ); float k = step( .82, g.z ) * ( 1. - smoothstep( .16, .3, g.x ) ) * smoothstep( -.25, .3, gn( uv * 6. + 2., 6. ) ); h += k * .07; t = mix( t, .06 + .2 * g.w, k ); return vec2( h, t );
}
vec2 lumps( vec2 uv ) {
  vec2 w = uv + vec2( gn( uv * 9., 9. ), gn( uv * 9. + 4.5, 9. ) ) * .02; float h = 0., t = .5; for ( int i = 0; i < 4; i ++ ) { float n = i == 0 ? 6. : i == 1 ? 11. : i == 2 ? 21. : 43.; vec4 v = vo( w * n, vec2( n ), 1. ); float s = sqrt( max( 0., 1. - v.x * v.x * ( 1.5 + v.z ) ) ) * ( .5 + .5 * v.w ), a = i == 0 ? .46 : i == 1 ? .3 : i == 2 ? .16 : .08; h += s * a; if ( i == 1 ) t += ( v.z - .5 ) * .5 * smoothstep( .3, .7, s ); }
  h += gn( uv * 70., 70. ) * .03; return vec2( h * .92, t + gn( uv * 12., 12. ) * .15 );
}
vec2 stone( vec2 uv ) {
  vec2 w = uv + vec2( gn( uv * 5., 5. ), gn( uv * 5. + 2.5, 5. ) ) * .018, n = vec2( 7., 12. ); vec2 p = w * n; p.x += .5 * mod( floor( p.y ), 2. ); vec4 v = vo( w * n, n, .74 ); float j = v.y - v.x, d = smoothstep( .03, .16, j );
  float rock = fb( uv + v.z, 14., 5 ), face = .55 + .3 * v.z + rock * .34 + ( v.w - .5 ) * .1; return vec2( mix( .16 + gn( uv * 80., 80. ) * .06, face, d ), mix( .34, .5 + ( v.w - .5 ) * .6 + rock * .3, smoothstep( .02, .1, j ) ) );
}
vec2 planks( vec2 uv ) {
  float x = uv.x * 8., k = floor( x ), fx = fract( x ), r = h21( vec2( k, 5. ), vec2( 8. ) ), cut = fract( uv.y + r ), e = min( min( fx, 1. - fx ) * .2, min( cut, 1. - cut ) * 1.6 ), d = smoothstep( .003, .009, e );
  vec2 g = vec2( uv.x * 64. + r * 9., uv.y * 4. ); float gr = gn( g + vec2( gn( uv * vec2( 8., 3. ), vec2( 8., 3. ) ) * 1.4, 0. ), vec2( 64., 4. ) ), fi = gn( uv * vec2( 256., 12. ), vec2( 256., 12. ) ); vec4 kn = vo( uv * vec2( 8., 3. ) + vec2( 0., r ), vec2( 8., 3. ), .7 ); float knot = ( 1. - smoothstep( .05, .12, kn.x ) ) * step( .7, kn.z );
  return vec2( mix( .1, .72 + gr * .16 + fi * .08 - abs( fx - .5 ) * .08 - knot * .1, d ), mix( .08, .52 + ( r - .5 ) * .42 + gr * .22 + fi * .14 - knot * .3, d ) );
}
vec2 concrete( vec2 uv ) {
  float y = uv.y * 20., k = floor( y ), fy = fract( y ), r = h21( vec2( k, 9. ), vec2( 20. ) ), line = smoothstep( .0, .05, min( fy, 1. - fy ) ); vec4 p = vo( uv * 60., vec2( 60. ), 1. ); float pore = ( 1. - smoothstep( .06, .14, p.x ) ) * step( .8, p.z );
  float n = fb( uv, 6., 5 ), gr = gn( uv * vec2( 10., 160. ), vec2( 10., 160. ) ); return vec2( .6 + ( r - .5 ) * .2 + gr * .07 + n * .08 - ( 1. - line ) * .16 - pore * .5, .5 + n * .45 + ( r - .5 ) * .1 - pore * .25 - gn( uv * vec2( 22., 2. ), vec2( 22., 2. ) ) * .12 );
}
vec2 ballast( vec2 uv ) { float h = 0., t = .5; for ( int i = 0; i < 2; i ++ ) { float n = i == 0 ? 34. : 47.; vec4 v = vo( uv * n + float( i ) * .5, vec2( n ), 1. ); float s = clamp( ( v.y - v.x ) * 1.6, 0., 1. ) * ( .5 + .5 * v.z ); if ( s > h ) { h = s; t = .3 + .5 * v.w; } } return vec2( h + gn( uv * 120., 120. ) * .06, t ); }
vec2 ice( vec2 uv ) {
  float s = 0.; for ( int i = 0; i < 44; i ++ ) { vec2 r = h22( vec2( i, 3 ), vec2( 97. ) ), q = h22( vec2( i, 11 ), vec2( 97. ) ); float R = .25 + q.x * 1.3, a0 = q.y * 6.2832, len = .25 + .5 * fract( q.x * 7. ); for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 p = uv - r + vec2( x, y ) + vec2( cos( a0 ), sin( a0 ) ) * R; float an = abs( mod( atan( p.y, p.x ) - a0 + 3.14159, 6.28318 ) - 3.14159 ) * R; s = max( s, ( 1. - smoothstep( .0005, .0014, abs( length( p ) - R ) ) ) * ( 1. - smoothstep( len * .3, len * .5, an ) ) * ( .4 + .6 * fract( q.y * 5. ) ) ); } }
  float c = fb( uv, 4., 5 ); return vec2( .5 - s * .4, clamp( .4 + c * .7 + s * .5, 0., 1. ) );
}
void main() {
  vec2 r = uK == 0 ? asphalt( vUv ) : uK == 1 ? setts( vUv ) : uK == 2 ? slabs( vUv ) : uK == 3 ? trodden( vUv ) : uK == 4 ? lumps( vUv ) : uK == 5 ? stone( vUv ) : uK == 6 ? planks( vUv ) : uK == 7 ? concrete( vUv ) : uK == 8 ? ballast( vUv ) : ice( vUv );
  gl_FragColor = vec4( clamp( r, 0., 1. ), 0., 1. );
}`;
const RESOLVE = /* glsl */`
uniform sampler2D tR; uniform float uD;
#define T( x, y ) texelFetch( tR, ( ivec2( gl_FragCoord.xy ) + ivec2( x, y ) ) & ${SIZE - 1}, 0 )
void main() { vec4 c = T( 0, 0 ); vec2 g = vec2( ( T( 1, 0 ).r - T( -1, 0 ).r ) * 2. + T( 1, 1 ).r - T( -1, 1 ).r + T( 1, -1 ).r - T( -1, -1 ).r, ( T( 0, 1 ).r - T( 0, -1 ).r ) * 2. + T( 1, 1 ).r - T( 1, -1 ).r + T( -1, 1 ).r - T( -1, -1 ).r ) * uD; float l = length( g ); g *= min( 1., 1.7 / max( l, 1e-4 ) ); vec3 n = normalize( vec3( - g, 1. ) ); gl_FragColor = vec4( n.xy * .5 + .5, c.r, c.g ); }`;

// four fields of tiling noise, looked up instead of computed: r g b soft clouds with 32 cells per tile, a single bumps with 64
const NOISE = /* glsl */`
precision highp float; varying vec2 vUv;
float hs( vec2 p, float per ) { p = mod( p, per ); vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float vn( vec2 p, float per, float s ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hs( i, per ) , hs( i + vec2( 1., 0. ), per ), f.x ), mix( hs( i + vec2( 0., 1. ), per ), hs( i + 1., per ), f.x ), f.y ); }
float fb( vec2 p, float o ) { return vn( p + o, 32., 0. ) * .5 + vn( p * 2. + o + 17., 64., 0. ) * .25 + vn( p * 4. + o + 5., 128., 0. ) * .125 + .0625; }
void main() { vec2 p = vUv * 32.; gl_FragColor = vec4( fb( p, 0. ), fb( p, 11. ), fb( p.yx, 23. ), vn( p * 2. + 3., 64., 0. ) ); }`;
function bakeNoise(renderer) { const rt = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }), m = fsMaterial(NOISE, {}); fsPass(renderer, m, rt); m.dispose(); return rt.texture; }

/** Paints all layers. Returns one sampler2DArray with mipmaps; userData.noise is the noise texture. */
export function bakeStreetTextures(renderer) {
  const old = renderer.getRenderTarget(), raw = makeRT(SIZE, SIZE, { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), rt = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, N, { depthBuffer: false }), t = rt.texture;
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const a = fsMaterial(PAINT, { uK: { value: 0 } }), b = fsMaterial(RESOLVE, { tR: { value: raw.texture }, uD: { value: 1 } });
  for (const k in TILE) { const q = TILE[k]; a.uniforms.uK.value = q.i; fsPass(renderer, a, raw); b.uniforms.uD.value = q.depth * SIZE / (q.size * 8); t.mipmapsAutoUpdate = q.i === N - 1; fsPass(renderer, b, rt, q.i); }
  t.userData.noise = bakeNoise(renderer); renderer.setRenderTarget(old); raw.dispose(); a.dispose(); b.dispose(); return t;
}
