// Light in the rooms. The GPU traces every room as a set of boxes: lamps with shadows, windows with sky, snow and sun, and three
// bounces between walls, floor and furniture. The result is a small volume per room (mean light and its main direction) that lights
// everything in it, people included. A room is traced once and again only when a lamp or the day outside changes, a few layers a frame.
import * as THREE from 'three';
import { U } from '../render/globals.js';
import { fsMaterial, fsPass } from '../render/fsq.js';
import { G } from '../core/G.js';

export const NX = 64, NZ = 40, NY = 14, SLOTS = 8;
const MAXB = 72, MAXL = 32, MAXW = 10, LAYERS = NY * 2 * SLOTS, v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());

const BAKE = /* glsl */`
uniform highp sampler3D tVol; uniform vec3 uH; uniform float uLayer; uniform float uBlock; uniform vec3 uP; uniform float uBounce;
uniform ivec3 uN; uniform vec4 uBA[ ${MAXB} ]; uniform vec4 uBB[ ${MAXB} ]; uniform vec4 uBC[ ${MAXB} ];   // middle + sin, half size + cos, colour
uniform vec4 uLA[ ${MAXL} ]; uniform vec4 uLB[ ${MAXL} ]; uniform vec4 uLC[ ${MAXL} ];                     // place + radius, intensity, direction + exponent (0: all round)
uniform vec4 uWA[ ${MAXW} ]; uniform vec4 uWB[ ${MAXW} ]; uniform vec3 uSky; uniform vec3 uSnow; uniform vec3 uSunC; uniform vec3 uSunR; uniform vec3 uAlb[ 6 ];
const float PI = 3.14159265;
vec3 toBox( vec3 p, int i ) { float s = uBA[ i ].w, c = uBB[ i ].w; return vec3( p.x * c - p.z * s, p.y, p.x * s + p.z * c ); }
float hit( vec3 o, vec3 d, int i ) { vec3 p = toBox( o - uBA[ i ].xyz, i ), e = toBox( d, i ), v = 1. / ( e + vec3( equal( e, vec3( 0. ) ) ) * 1e-6 ), a = ( - uBB[ i ].xyz - p ) * v, b = ( uBB[ i ].xyz - p ) * v, n = min( a, b ), f = max( a, b ); float t = max( n.x, max( n.y, n.z ) ), u = min( f.x, min( f.y, f.z ) ); return t < u && t > .015 ? t : 1e9; }
float free( vec3 o, vec3 d, float t ) { for ( int i = 0; i < uN.x; i ++ ) if ( hit( o, d, i ) < t ) return 0.; return 1.; }
float shape( vec3 d, vec3 n ) { float r = min( length( d ), .97 ), q = .5 + .5 * dot( d, n ) / max( r, 1e-4 ), p = 1. + 2. * r, a = ( 1. - r ) / ( 1. + r ); return a + ( 1. - a ) * ( p + 1. ) * pow( max( q, 1e-4 ), p ); }
vec3 irr( vec3 p, vec3 n ) { vec3 t = clamp( ( p + n * .2 ) / uH, -1., 1. ) * .5 + .5; vec2 uv = ( t.xz * vec2( ${NX - 1}., ${NZ - 1}. ) + .5 ) / vec2( ${NX}., ${NZ}. ); float l = t.y * ${NY - 1}. + .5; vec3 c = textureLod( tVol, vec3( uv, ( uP.x + l ) * uP.z ), 0. ).rgb, d = textureLod( tVol, vec3( uv, ( uP.x + ${NY}. + l ) * uP.z ), 0. ).xyz; return c * shape( d, n ); }
float sun( vec3 p ) { for ( int i = 0; i < uN.z; i ++ ) { vec4 a = uWA[ i ], b = uWB[ i ]; bool x = b.x > .5; float den = x ? uSunR.x : uSunR.z; if ( b.w < .01 || den * b.y <= 1e-4 ) continue; float o = b.y - ( x ? p.x : p.z ); vec2 g = ( x ? uSunR.zy : uSunR.xy ) / den, h = x ? p.zy : p.xy, q = abs( h + g * o - a.xy ) - a.zw, e = abs( h + g * ( o + sign( b.y ) * b.z ) - a.xy ) - a.zw; if ( max( max( q.x, q.y ), max( e.x, e.y ) ) < 0. ) return b.w; } return 0.; }
float lum( vec3 c ) { return dot( c, vec3( .3, .59, .11 ) ); }
void main() {
  vec3 g = vec3( gl_FragCoord.x - .5, uLayer, gl_FragCoord.y - .5 ) / vec3( ${NX - 1}., ${NY - 1}., ${NZ - 1}. ) * 2. - 1., p = clamp( g * uH, - uH + .07, uH - .07 );
  for ( int k = 0; k < 2; k ++ ) for ( int i = 0; i < uN.x; i ++ ) { vec3 q = toBox( p - uBA[ i ].xyz, i ), d = abs( q ) - uBB[ i ].xyz; float m = max( d.x, max( d.y, d.z ) ); if ( m < .03 ) { vec3 a = m == d.y ? vec3( 0., 1., 0. ) : m == d.x ? vec3( 1., 0., 0. ) : vec3( 0., 0., 1. ), w = a * ( .05 - m ) * sign( dot( q, a ) + 1e-5 ); float s = uBA[ i ].w, c = uBB[ i ].w; p += vec3( w.x * c + w.z * s, w.y, - w.x * s + w.z * c ); } }
  p = clamp( p, - uH + .05, uH - .05 ); vec3 R0 = vec3( 0. ), R1 = vec3( 0. );
  for ( int i = 0; i < uN.y; i ++ ) { // lamps, two points each
    vec3 v = uLA[ i ].xyz - p; float r = uLA[ i ].w, d2 = dot( v, v ), d = sqrt( d2 ); vec3 w = v / max( d, 1e-3 ); vec4 c = uLC[ i ]; float lobe = c.w > 0. ? pow( max( - dot( w, c.xyz ), 0. ), c.w ) + .035 : 1.; vec3 e = uLB[ i ].rgb * lobe / ( 4. * PI * ( d2 + r * r ) ); if ( lum( e ) < 2e-4 ) continue;
    vec3 s = normalize( cross( w, abs( w.y ) < .9 ? vec3( 0., 1., 0. ) : vec3( 1., 0., 0. ) ) ) * r * .7, u = v + s, z = v - s; float a = length( u ), b = length( z ); e *= .5 * ( free( p, u / a, a - .06 ) + free( p, z / b, b - .06 ) ); R0 += e; R1 += lum( e ) * w; }
  for ( int i = 0; i < uN.z; i ++ ) { // windows as areas of sky and snow
    vec4 a = uWA[ i ], b = uWB[ i ]; bool x = b.x > .5; vec3 n = x ? vec3( sign( b.y ), 0., 0. ) : vec3( 0., 0., sign( b.y ) ); float dA = 4. * a.z * a.w / 6.;
    for ( int j = 0; j < 6; j ++ ) { vec2 o = vec2( float( j % 3 ) - 1., float( j / 3 ) - .5 ) * a.zw * vec2( .667, 1. ) + a.xy; vec3 v = ( x ? vec3( b.y, o.y, o.x ) : vec3( o, b.y ) ) - p; float d2 = dot( v, v ), d = sqrt( d2 ); vec3 w = v / d; float co = dot( w, n ); if ( co <= 0. ) continue; vec3 e = mix( uSnow, uSky, smoothstep( -.05, .32, w.y ) ) * co * dA / ( d2 + dA * .35 ) / ( 4. * PI ); if ( lum( e ) < 1e-4 ) continue; e *= free( p, w, d - .05 ); R0 += e; R1 += lum( e ) * w; } }
  if ( uBounce > .5 ) for ( int j = 0; j < 56; j ++ ) { // what comes back from the surfaces
    float y = 1. - ( float( j ) + .5 ) / 28., f = float( j ) * 2.399963, r = sqrt( 1. - y * y ); vec3 d = vec3( cos( f ) * r, y, sin( f ) * r ), e = ( sign( d ) * uH - p ) / d; float t = min( e.x, min( e.y, e.z ) ); vec3 n = t == e.x ? vec3( - sign( d.x ), 0., 0. ) : t == e.y ? vec3( 0., - sign( d.y ), 0. ) : vec3( 0., 0., - sign( d.z ) ), al = uAlb[ t == e.y ? ( d.y > 0. ? 1 : 0 ) : t == e.z ? ( d.z > 0. ? 2 : 3 ) : ( d.x > 0. ? 4 : 5 ) ]; int id = -1;
    for ( int i = 0; i < uN.x; i ++ ) { float h = hit( p, d, i ); if ( h < t ) { t = h; id = i; } }
    vec3 q = p + d * t; if ( id >= 0 ) { vec3 l = toBox( q - uBA[ id ].xyz, id ) / uBB[ id ].xyz, a = abs( l ); vec3 m = a.y >= a.x && a.y >= a.z ? vec3( 0., sign( l.y ), 0. ) : a.x > a.z ? vec3( sign( l.x ), 0., 0. ) : vec3( 0., 0., sign( l.z ) ); float s = uBA[ id ].w, c = uBB[ id ].w; n = vec3( m.x * c + m.z * s, m.y, - m.x * s + m.z * c ); al = uBC[ id ].rgb; }
    vec3 E = irr( q, n ) * uBounce; float sn = dot( n, uSunR ); if ( sn > 0. && uSunC.g > .001 ) { float k = sun( q ); if ( k > 0. ) E += uSunC * sn * k * free( q + n * .02, uSunR, 40. ); } vec3 L = al * E / PI / 56.; R0 += L; R1 += lum( L ) * d; }
  gl_FragColor = uBlock < .5 ? vec4( R0 * PI, 1. ) : vec4( R1 / max( lum( R0 ), 1e-6 ), 1. );
}`;
const COPY = /* glsl */`uniform highp sampler3D tVol; uniform float uZ; void main() { gl_FragColor = texelFetch( tVol, ivec3( ivec2( gl_FragCoord.xy ), int( uZ + .5 ) ), 0 ); }`;

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
/** Colours as linear light: 0xrrggbb or [r, g, b]. */
export const light3 = (c) => (Array.isArray(c) ? c : lin(c));

export class RoomLight {
  constructor() {
    const rt = (d) => { const t = new THREE.WebGL3DRenderTarget(NX, NZ, d, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }); t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.ClampToEdgeWrapping; return t; };
    this.main = rt(LAYERS); this.work = rt(NY * 2); this.slots = new Array(SLOTS).fill(null); this.jobs = []; this.cur = null; this.passes = 0;
    this.bake = fsMaterial(BAKE, { tVol: { value: null }, uH: { value: new THREE.Vector3() }, uLayer: { value: 0 }, uBlock: { value: 0 }, uP: { value: new THREE.Vector3() }, uBounce: { value: 1 }, uN: { value: new THREE.Vector3() }, uBA: { value: v4s(MAXB) }, uBB: { value: v4s(MAXB) }, uBC: { value: v4s(MAXB) }, uLA: { value: v4s(MAXL) }, uLB: { value: v4s(MAXL) }, uLC: { value: v4s(MAXL) }, uWA: { value: v4s(MAXW) }, uWB: { value: v4s(MAXW) }, uSky: { value: new THREE.Color() }, uSnow: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSunR: { value: new THREE.Vector3() }, uAlb: { value: Array.from({ length: 6 }, () => new THREE.Color()) } });
    this.copy = fsMaterial(COPY, { tVol: { value: this.work.texture }, uZ: { value: 0 } }); U.uRoomVol.value = this.main.texture;
  }

  /** Gives a room a place in the volume. Returns false when all places are taken by nearer rooms. */
  take(r) { if (r.slot >= 0) return true; let i = this.slots.indexOf(null); if (i < 0) { let far = r.dist; this.slots.forEach((q, k) => { if (q.dist > far + 4) { far = q.dist; i = k; } }); if (i < 0) return false; this.free(this.slots[i]); } this.slots[i] = r; r.slot = i; r.lit = false; this._uniforms(r); this.dirty(r); return true; }
  free(r) { if (r.slot < 0) return; this.slots[r.slot] = null; r.slot = -1; r.lit = false; r.uni.uIntP.value[0].w = 0; this.jobs = this.jobs.filter((j) => j !== r); if (this.cur?.r === r) this.cur = null; }
  /** Something in this room changed: trace it again. */
  dirty(r, passes = 4) { r.need = Math.max(r.need || 0, passes); if (r.slot >= 0 && !this.jobs.includes(r)) this.jobs.push(r); }
  _uniforms(r) { r.uni.uIntP.value[0].set(r.slot * NY * 2, NY, 1 / LAYERS, 0); }

  /** Uniform set of one room: r.L = { h: [x, y, z], boxes, lamps, wins, alb }, all in the room frame with y from the floor. */
  static uniforms(r) {
    const L = r.L, off = () => { const m = new THREE.Matrix4(); return m.makeTranslation(1e6, 1e6, 1e6); }, M = new THREE.Matrix4().makeRotationY(-r.rot).multiply(new THREE.Matrix4().makeTranslation(-r.x, -r.y - L.h[1], -r.z));
    const u = { uIntMat: { value: [M, off(), off()] }, uIntCol: { value: [new THREE.Vector4(...L.flat, 1), new THREE.Vector4(), new THREE.Vector4()] }, uIntH: { value: [new THREE.Vector4(L.h[0], L.h[1], L.h[2], 1), new THREE.Vector4(), new THREE.Vector4()] }, uIntP: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uWinA: { value: v4s(MAXW) }, uWinB: { value: v4s(MAXW) }, uWinC: { value: v4s(MAXW) }, uWinN: { value: new THREE.Vector4(Math.min(MAXW, L.wins.length), 0, 0, 1) } };
    L.wins.slice(0, MAXW).forEach((w, i) => { u.uWinA.value[i].set(w.at, w.y - L.h[1], w.w / 2, w.h / 2); u.uWinB.value[i].set(w.x ? 1 : 0, w.off, w.t, 1); u.uWinC.value[i].set(w.cols, w.rows, w.bar, 0); }); return u;
  }

  _start(r) {
    const u = this.bake.uniforms, L = r.L, H = L.h, on = r.power ?? 1; u.tVol.value = this.main.texture; u.uH.value.set(...H); u.uP.value.set(r.slot * NY * 2, NY, 1 / LAYERS); u.uBounce.value = r.lit ? 1 : r.need < 4 ? 1 : 0;
    const B = L.boxes.length > MAXB ? L.boxes.slice().sort((a, b) => b.hx * b.hy * b.hz - a.hx * a.hy * a.hz).slice(0, MAXB) : L.boxes; B.forEach((b, i) => { u.uBA.value[i].set(b.x, b.y - H[1], b.z, Math.sin(b.ry || 0)); u.uBB.value[i].set(b.hx, b.hy, b.hz, Math.cos(b.ry || 0)); u.uBC.value[i].set(...b.c, 0); });
    let n = 0; for (const l of L.lamps) { const k = l.i * (l.fixed ? 1 : on) * (l.k ?? 1); if (k < 0.004 || n >= MAXL) continue; u.uLA.value[n].set(l.x, l.y - H[1], l.z, l.r); u.uLB.value[n].set(l.c[0] * k, l.c[1] * k, l.c[2] * k, 0); const d = l.dir; if (d) u.uLC.value[n].set(d[0], d[1], d[2], l.e || 1); else u.uLC.value[n].set(0, 0, 0, 0); n++; }
    const W = r.uni, m = Math.min(MAXW, L.wins.length); for (let i = 0; i < m; i++) { u.uWA.value[i].copy(W.uWinA.value[i]); u.uWB.value[i].copy(W.uWinB.value[i]); } u.uN.value.set(B.length, n, m); L.alb.forEach((c, i) => u.uAlb.value[i].setRGB(...c));
    const s = U.uSunCol.value, k = U.uSkyAmb.value, d = U.uSunDir.value, sy = Math.max(0, d.y) * (r.sunny ?? 1), C = Math.cos(r.rot), S = Math.sin(r.rot), gl = 0.8 / Math.PI; u.uSky.value.setRGB(k.r * gl, k.g * gl, k.b * gl); u.uSnow.value.setRGB((s.r * sy + k.r) * gl * 0.75 + 0.012, (s.g * sy + k.g) * gl * 0.75 + 0.009, (s.b * sy + k.b) * gl * 0.75 + 0.006); const q = (r.sunny ?? 1) * 0.85; u.uSunC.value.setRGB(s.r * q, s.g * q, s.b * q); u.uSunR.value.set(d.x * C - d.z * S, d.y, d.x * S + d.z * C);
    this.cur = { r, i: 0 };
  }

  /** Work off at most n layers. all: finish everything now (loading screen). */
  update(n = 3, all = false) {
    const R = G.renderer; if (!R || (!this.jobs.length && !this.cur)) return 0; const old = R.getRenderTarget(), lay = R.getActiveCubeFace?.() || 0, auto = R.info.autoReset; let done = 0; if (all) n = 1e9; const u = this.bake.uniforms;
    while (done < n && (this.cur || this.jobs.length)) {
      if (!this.cur) { this.jobs.sort((a, b) => a.dist - b.dist); this._start(this.jobs[0]); } const c = this.cur, k = c.i++; u.uLayer.value = k % NY; u.uBlock.value = k < NY ? 0 : 1; fsPass(R, this.bake, this.work, k); done++; this.passes++;
      if (c.i >= NY * 2) { const r = c.r; for (let z = 0; z < NY * 2; z++) { this.copy.uniforms.uZ.value = z; fsPass(R, this.copy, this.main, r.slot * NY * 2 + z); } r.lit = true; r.uni.uIntP.value[0].w = 1; r.need--; this.cur = null; if (r.need <= 0) this.jobs = this.jobs.filter((q) => q !== r); }
    }
    R.info.autoReset = auto; R.setRenderTarget(old, lay); return done;
  }
}
