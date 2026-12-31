// Undergrowth around the player: blades of grass close by, and herbs, heather, bilberry, ferns, flowers and reeds as crossed cards.
// Nothing is stored per plant. A patch of 8 x 8 m is drawn many times, and the vertex shader asks the maps of the tile (groundmesh.js: grow, info; heights)
// what stands at each spot and how high the ground is there.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U, patchMaterial } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { TILE, CELL, HN } from './data.js';
import { rng } from '../core/math.js';
import { PLANTS } from './nature-tex.js';
import { FU } from './nature-mat.js';
import { GU } from './ground.js';

const FAR = 46, MID = 22, BLADES = 13, PATCH = 8, BP = 4; // metres: cards end, cards thin out, blades end, sides of the patches
const names = ['grass', 'daisy', 'clover', 'fireweed', 'blueberry', 'heather', 'fern', 'reed', 'rose', 'litter'], tab = names.map((n) => `vec4( ${PLANTS[n][0]}., ${(PLANTS[n][1] / 2).toFixed(1)}, ${PLANTS[n][2].toFixed(3)}, ${({ blueberry: 1.7, heather: 1.35, clover: 1.5, rose: 1.2, litter: 1.6, reed: 0.8, fireweed: 0.8 }[n] || 1).toFixed(2)} )`).join(', ');
/** Everything both materials need: position of a plant on the ground, or none. */
const COMMON = /* glsl */`
uniform sampler2D tGrow; uniform sampler2D tInfoV; uniform highp sampler2D tHigh; uniform sampler2D tNz; uniform vec4 uWind; uniform float uTime; uniform vec3 uEye; uniform vec4 uFeet; uniform vec2 uRange; attribute vec2 iP;
float hs( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
// open ground of the 0.5 m class map: natural, lawn, sand, sea bed. The map of growth is coarser and would let grass stand on paths.
bool soft( vec2 q ) { int c = int( texelFetch( tInfoV, ivec2( q * 2. ), 0 ).a * 255. + .5 ); return c == 0 || c == 7 || c == 11 || c == 12; }
float hAt( ivec2 c ) { return texelFetch( tHigh, clamp( c, ivec2( 0 ), ivec2( 64 ) ), 0 ).r; }
// the same triangles as the ground mesh
vec4 groundH( vec2 p ) { p /= 4.; vec2 i = floor( p ), f = p - i; ivec2 c = ivec2( i ); float A = hAt( c ), D = hAt( c + ivec2( 1 ) ); if ( f.x >= f.y ) { float B = hAt( c + ivec2( 1, 0 ) ); return vec4( - ( B - A ) / 4., 1., - ( D - B ) / 4., A + ( B - A ) * f.x + ( D - B ) * f.y ); } float C = hAt( c + ivec2( 0, 1 ) ); return vec4( - ( D - C ) / 4., 1., - ( C - A ) / 4., A + ( D - C ) * f.x + ( C - A ) * f.y ); }
vec2 sway( vec3 w, float h, float ph ) { float t = uTime * uWind.w, g = sin( t * 1.1 - dot( w.xz, uWind.xy ) * .5 ) * .5 + .5; vec2 b = uWind.xy * uWind.z * ( .25 + .75 * g * g ) * ( 1. + .4 * sin( t * 5.1 + ph * 6.28 ) ) * h * .55; vec2 d = w.xz - uFeet.xz; float l = length( d ), k = ( 1. - smoothstep( .15, .75, l ) ) * step( abs( w.y - uFeet.y ), 1. ); return b + d / max( l, .05 ) * k * h * .8; }
`;
const HERB = COMMON + /* glsl */`
attribute vec4 aC; varying vec2 vT; flat varying vec3 vK; varying float vAO;
const vec4 PT[ ${names.length} ] = vec4[ ${names.length} ]( ${tab} );
bool herb( out vec3 pos, out vec3 nor ) {
  vec2 q = iP + aC.xy * ${PATCH}., w = q + modelMatrix[3].xz; if ( q.x < 0. || q.y < 0. || q.x >= 256. || q.y >= 256. ) return false; float r = hs( w * 7.1 ), r2 = hs( w * 3.7 + 9. ), r3 = hs( w * 5.3 + 21. ), D = distance( w, uEye.xz ); vec2 jq = clamp( q + ( vec2( r2, r3 ) - .5 ) * 1.6, vec2( 0. ), vec2( 255.9 ) );
  float g = floor( texelFetch( tGrow, ivec2( jq ), 0 ).r * 255. + .5 ), kind = floor( g / 32. ), den = ( g - kind * 32. ) / 31.; if ( kind < .5 || texelFetch( tGrow, ivec2( q ), 0 ).r == 0. ) return false; float n1 = texture( tNz, w * .0131 ).r, n2 = texture( tNz, w * .037 + .3 ).g, n3 = texture( tNz, w * .009 + .7 ).b; int k = 0; float s = .8 + .5 * r3, keep = den;
  if ( kind < 1.5 ) { k = r < .7 ? 2 : 1; keep = .09 * smoothstep( .48, .62, n2 ); s *= .34; }
  else if ( kind < 2.5 ) { k = r < .62 ? 0 : r < .76 ? 1 : r < .86 ? 2 : 0; if ( n1 > .6 && r < .16 ) k = 3; s *= .75 + .5 * n2; }
  else if ( kind < 3.5 ) { k = n2 > .53 ? 4 : n3 > .66 ? 6 : r < .5 ? 5 : r < .8 ? 4 : 0; if ( r2 < .13 ) k = 0; if ( r2 > .97 ) k = 6; keep *= .45 + .75 * smoothstep( .3, .55, n1 ); s *= k == 6 ? .75 : .95; }
  else if ( kind < 4.5 ) { k = r < .5 ? 5 : 0; keep *= smoothstep( .5, .62, n2 ) * .8; s *= .75; }
  else if ( kind < 5.5 ) { k = r < .8 ? 7 : 0; keep *= .5 + smoothstep( .4, .55, n1 ); s *= .8; }
  else if ( kind < 6.5 ) { k = r < .32 ? 8 : r < .5 ? 1 : r < .62 ? 6 : r < .8 ? 5 : 2; keep *= smoothstep( .47, .56, n1 ); s *= .72; }
  else { k = 0; s *= .8; }
  float ed = texelFetch( tInfoV, ivec2( q * 2. ), 0 ).r * 4.; if ( ed < ( k == 3 || k == 7 || k == 8 ? .55 : .16 ) && kind != 5. ) return false; if ( ! soft( q ) ) return false; if ( ed < .8 ) s *= .75;
  float fade = 1. - smoothstep( ${(FAR - 12).toFixed(1)}, ${FAR.toFixed(1)}, D + r2 * 6. ); if ( aC.z > keep * mix( .55, 1., 1. - smoothstep( ${(MID - 6).toFixed(1)}, ${MID.toFixed(1)}, D ) ) || fade < .02 || D < uRange.x || D >= uRange.y ) return false; s *= fade;
  vec4 P = PT[ k ]; vec4 gh = groundH( q ); nor = normalize( gh.xyz ); float a = aC.w * 6.2832 + position.z * 1.5708, H = P.z * s; vec2 sd = vec2( cos( a ), sin( a ) ) * position.x * H * P.w * .5; float up = position.y * H; vec3 b = vec3( w.x, gh.w, w.y ); sd += sway( b, H, r ) * position.y * position.y * ( k == 4 || k == 5 ? .35 : 1. ); if ( nor.y < .5 ) return false;
  pos = b + vec3( sd.x, up * ( .94 - .12 * position.y * r2 ) - .03 * s + dot( sd, - nor.xz / max( nor.y, .3 ) ), sd.y ); vT = vec2( P.y + position.y * .485 + .004, position.x * .485 + .5 ); vK = vec3( P.x, r3, n1 ); vAO = mix( .42, 1., position.y ); nor = normalize( nor + vec3( cos( a ), 0., sin( a ) ) * position.x * .35 ); return true;
}
`;
const HERB_F = /* glsl */`
uniform sampler2DArray tFA; uniform sampler2DArray tFB; varying vec2 vT; flat varying vec3 vK; varying float vAO; varying vec3 vNr; vec3 fN; float tTrans = 0., tSky = 1.;
`;
const HERB_M = /* glsl */`{ float q = slIGN( gl_FragCoord.xy ); vec4 a = texture( tFA, vec3( vT, vK.x ), - .7 ), b = texture( tFB, vec3( vT, vK.x ), - .5 ); vec2 e1 = dFdx( vT ) * vec2( 1024., 512. ), e2 = dFdy( vT ) * vec2( 1024., 512. ); float l = .5 * log2( max( max( dot( e1, e1 ), dot( e2, e2 ) ), 1. ) ); if ( a.a * ( 1. + ( vK.x > 15.5 ? .04 : .2 ) * min( l, 4. ) ) < mix( .42, fract( q * 7.31 ), clamp( l * .4 - .2, 0., 1. ) ) ) discard;
  vec2 o = b.rg * 2. - 1.; fN = normalize( vNr + vec3( o.x, 0., o.y ) * .35 ); tSky = vAO * mix( .6, 1., b.a ); tTrans = b.b * .22; diffuseColor.rgb = a.rgb * a.rgb * mix( vec3( .45, .48, .5 ), vec3( .57, .5, .42 ), vK.y * .6 + vK.z * .4 ) * mix( .55, 1.12, b.a ); }`;
const BLADE = COMMON + /* glsl */`
attribute vec4 aC; varying vec3 vCol; varying float vAO;
bool blade( out vec3 pos, out vec3 nor ) {
  vec2 q = iP + aC.xy * ${BP}., w = q + modelMatrix[3].xz; if ( q.x < 0. || q.y < 0. || q.x >= 256. || q.y >= 256. ) return false; float r = hs( w * 17.1 ), r2 = hs( w * 13.7 + 9. ), D = distance( w, uEye.xz ), g = floor( texelFetch( tGrow, ivec2( clamp( q + ( vec2( r, r2 ) - .5 ) * .8, vec2( 0. ), vec2( 255.9 ) ) ), 0 ).r * 255. + .5 ), kind = floor( g / 32. ); if ( kind < .5 ) return false;
  float fade = 1. - smoothstep( ${(BLADES - 5).toFixed(1)}, ${BLADES.toFixed(1)}, D + r * 2. ), H = .055, keep = 1., n1 = texture( tNz, w * .0231 ).r, dry = 0.; if ( kind < 1.5 ) { H = .045 + .03 * r; } else if ( kind < 2.5 ) { H = .16 + .24 * r * n1; dry = .5; } else if ( kind < 3.5 ) { H = .1 + .12 * r; keep = .22 * smoothstep( .42, .6, n1 ); dry = .35; } else if ( kind < 4.5 ) { keep = .12; H = .12; dry = .7; } else if ( kind < 5.5 ) { H = .3 + .3 * r; dry = .3; } else if ( kind < 6.5 ) { H = .06; keep = .5; } else { H = .25 + .3 * r; keep = .3 * smoothstep( .5, .6, n1 ); dry = 1.; }
  if ( fade < .02 || aC.z > keep ) return false; float ed = texelFetch( tInfoV, ivec2( q * 2. ), 0 ).r * 4.; if ( ed < .05 || ! soft( q ) ) return false; H *= fade; vec4 gh = groundH( q ); nor = normalize( gh.xyz ); float a = aC.w * 6.2832 + position.z, wi = ( .0035 + .004 * smoothstep( .1, .3, H ) + D * .0009 ) * ( 1. - position.y ); vec2 dir = vec2( cos( a ), sin( a ) ), sd = vec2( - dir.y, dir.x ) * position.x * wi + dir * ( .02 + .35 * H * ( .3 + r2 ) * position.y * position.y );
  vec3 b = vec3( w.x, gh.w, w.y ); sd += dir * fract( position.z * 3.7 ) * .05 + sway( b, H, r ) * position.y * position.y * .8; pos = b + vec3( sd.x, position.y * H * ( .75 + .5 * fract( position.z * 7.3 ) ) - dot( sd, nor.xz ) / max( nor.y, .3 ), sd.y ); vCol = mix( mix( vec3( .058, .088, .022 ), vec3( .155, .205, .058 ), position.y * ( .55 + .6 * r2 ) ), mix( vec3( .06, .055, .02 ), vec3( .27, .24, .10 ), position.y ), dry * r ) * mix( vec3( .9, 1., .9 ), vec3( 1.25, 1.05, .8 ), texture( tNz, w * .0066 ).g ); vAO = mix( .55, 1., position.y ); nor = normalize( nor + vec3( dir.x, 0., dir.y ) * .35 ); return true;
}
`;
export class Undergrowth {
  constructor(group, world, stream) {
    this.group = group; this.world = world; this.stream = stream; this.tiles = new Map(); this.quality = 1; this.stats = { cards: 0, blades: 0 };
    this.uni = { ...FU, tNz: GU.tN, uTime: U.uTime, uFeet: { value: new THREE.Vector4(0, -99, 0, 0) } };
    // geometry: crossed cards, three times: near set, and the far set that is a part of it
    const r = rng(3), cards = (n) => { const P = [], C = [], I = []; for (let i = 0; i < n; i++) { const c = [(i * 0.7548777) % 1, (i * 0.5698403) % 1, (i + 0.5) / n, r()]; for (const z of [0, 1]) { const o = P.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x, y, z); C.push(...c); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } } return this._base(P, C, I); }, blades = (n, k) => { const P = [], C = [], I = []; for (let i = 0; i < n; i++) { const c = [r(), r(), r(), r()]; for (let j = 0; j < k; j++) { const o = P.length / 3, z = j * 6.283 / k + r() * 0.8; P.push(-1, 0, z, 1, 0, z, 0, 1, z); C.push(...c, ...c, ...c); I.push(o, o + 1, o + 2); } } return this._base(P, C, I); };
    this.near = cards(330); this.far = cards(150); this.blade = blades(760, 5);
  }
  _base(P, C, I) { return { p: new THREE.Float32BufferAttribute(P, 3), c: new THREE.Float32BufferAttribute(C, 4), i: new THREE.BufferAttribute(new Uint32Array(I), 1), tris: I.length / 3 }; }
  _mesh(base, cap, mat, name) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.p); g.setAttribute('aC', base.c); g.index = base.i; const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', at); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -1; m.intersectsFrustum = () => Shadows.cascade < 0; m.visible = false; m.userData.at = at; m.userData.cap = cap; return m; }
  _material(u, blade, range) {
    const uni = { ...this.uni, ...u, uRange: { value: range } }, pars = blade ? BLADE : HERB, f = blade ? 'blade' : 'herb';
    return patchMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), { key: 'nature-' + f, uniforms: uni, defines: { SL_FOLIAGE: 'tTrans', SL_SKYVIS: 'tSky' }, vertexPars: pars + 'varying vec3 vNr;', replaceVertex: { beginnormal_vertex: `vec3 hp, hn; bool hk = ${f}( hp, hn ); if ( ! hk ) { hp = modelMatrix[3].xyz - vec3( 0., 900., 0. ); hn = vec3( 0., 1., 0. ); } vec3 objectNormal = hn; vNr = hn;`, begin_vertex: 'vec3 transformed = hp - modelMatrix[3].xyz;' },
      fragmentPars: blade ? 'varying vec3 vCol; varying float vAO; varying vec3 vNr; vec3 fN; float tTrans = .5, tSky = 1.;' : HERB_F, fragment: { map_fragment: blade ? '{ fN = normalize( vNr ); tSky = vAO; diffuseColor.rgb = vCol; }' : HERB_M, normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( fN, 0. ) ).xyz );' } });
  }
  /** Maps and meshes for a near tile. */
  _open(t) {
    const gd = t.ground.geometry.userData, P = this.world.packs[t.k]; if (!gd.grow || !P?.H) return null; const grow = gd.grow, h = new Float32Array(65 * 65), i0 = (t.x - P.X0) / CELL, j0 = (t.z - P.Z0) / CELL; for (let j = 0; j < 65; j++) for (let i = 0; i < 65; i++) h[j * 65 + i] = P.H[(j0 + j) * HN + i0 + i];
    const T = { t, geo: t.ground.geometry }, tg = T.tg = new THREE.DataTexture(grow, 256, 256, THREE.RedFormat), th = T.th = new THREE.DataTexture(h, 65, 65, THREE.RedFormat, THREE.FloatType); this._holes(T); tg.needsUpdate = th.needsUpdate = true; const u = { tGrow: { value: tg }, tHigh: { value: th }, tInfoV: { value: gd.info } };
    T.m = [this._mesh(this.near, 60, this._material(u, false, new THREE.Vector2(-1, 1e4)), 'herbs'), this._mesh(this.far, 130, this._material(u, false, new THREE.Vector2(-1, 1e4)), 'herbs far'), this._mesh(this.blade, 70, this._material(u, true, new THREE.Vector2(-1, 1e4)), 'grass')]; for (const m of T.m) { m.position.set(t.x, 0, t.z); m.updateMatrix(); m.updateMatrixWorld(true); this.group.add(m); } this.tiles.set(t.id, T); return T;
  }
  _close(T) { this.tiles.delete(T.t.id); for (const m of T.m) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); } T.tg.dispose(); T.th.dispose(); }
  /** Bare ground where somebody has cleared the place. */
  _holes(T) { const N = G.nature, g = T.tg.image.data, x = T.t.x, z = T.t.z; if (!N?.holes.length) return; for (const h of N.holes) { if (h.x1 < x || h.z1 < z || h.x0 > x + TILE || h.z0 > z + TILE) continue; for (let j = Math.max(0, Math.floor(h.z0 - z)); j < Math.min(TILE, Math.ceil(h.z1 - z)); j++) for (let i = Math.max(0, Math.floor(h.x0 - x)); i < Math.min(TILE, Math.ceil(h.x1 - x)); i++) if (g[j * TILE + i] && N.isClear(x + i + 0.5, z + j + 0.5)) g[j * TILE + i] = 0; } T.tg.needsUpdate = true; }
  clear() { for (const T of this.tiles.values()) this._holes(T); }
  ready() { for (const T of [...this.tiles.values()]) if (T.t.gone || T.t.ground?.geometry !== T.geo) this._close(T); }
  update(dt, cam) {
    const e = cam.position, N = G.nature, P = N.P, p = G.player, S = this.stats; if (p) this.uni.uFeet.value.set(p.x, p.y, p.z, 0); S.cards = S.blades = 0; let low = this.world.baseAt(e.x, e.z), up = e.y - low; const see = up < 60;
    for (const T of [...this.tiles.values()]) { const t = T.t, d = Math.hypot(Math.max(t.x - e.x, 0, e.x - t.x - TILE), Math.max(t.z - e.z, 0, e.z - t.z - TILE)); if (t.gone || t.ground?.geometry !== T.geo || d > FAR + 30) this._close(T); }
    let opened = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const t = this.stream.tileAt(e.x + i * FAR, e.z + j * FAR); if (!t || t.step !== 4 || !t.ground || this.tiles.has(t.id) || opened) continue; if (this._open(t)) opened++; }
    const np = N.np || 0; for (const T of this.tiles.values()) {
      const t = T.t, L = T.m; for (const m of L) m.userData.n = 0;
      const fill = (size, R, f) => { const i0 = Math.max(0, Math.floor((e.x - R - t.x) / size)), i1 = Math.min(TILE / size - 1, Math.floor((e.x + R - t.x) / size)), j0 = Math.max(0, Math.floor((e.z - R - t.z) / size)), j1 = Math.min(TILE / size - 1, Math.floor((e.z + R - t.z) / size)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = t.x + i * size, z = t.z + j * size, dx = Math.max(x - e.x, 0, e.x - x - size), dz = Math.max(z - e.z, 0, e.z - z - size), d = Math.sqrt(dx * dx + dz * dz); if (d > R) continue; const cx = x + size / 2, cz = z + size / 2, r = size * 0.72 + 2.5; let out = false; const y = T.th.image.data[Math.min(64, Math.round((cz - t.z) / 4)) * 65 + Math.min(64, Math.round((cx - t.x) / 4))]; for (let q = 0; q < np; q += 4) if (P[q] * cx + P[q + 1] * y + P[q + 2] * cz + P[q + 3] < -r) { out = true; break; } if (!out) f(i * size, j * size, d); } };
      const put = (m, x, z) => { const u = m.userData; if (u.n >= u.cap) return; u.at.array[u.n * 2] = x; u.at.array[u.n * 2 + 1] = z; u.n++; };
      if (see) { fill(PATCH, FAR * this.quality, (x, z, d) => put(L[d < MID ? 0 : 1], x, z)); if (up < 14) fill(BP, BLADES * this.quality, (x, z) => put(L[2], x, z)); }
      for (const m of L) { const u = m.userData; m.visible = u.n > 0; m.geometry.instanceCount = u.n; if (u.n) { u.at.clearUpdateRanges(); u.at.addUpdateRange(0, u.n * 2); u.at.needsUpdate = true; } } S.cards += L[0].userData.n + L[1].userData.n; S.blades += L[2].userData.n;
    }
  }
}
