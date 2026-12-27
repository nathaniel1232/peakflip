// Boulders, outcrops and cairns: where they lie, their models, how they are drawn and what a skier hits.
// Placement is plain data and runs in Node too. The Forest owns one instance: forest.rocks
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U, patchMaterial } from '../render/globals.js';
import { Shadows } from '../render/shadows.js';
import { WORLD } from './layout.js';
import { blockedBy, lineAt, cellKey, CELL, CHUNK, CN, KN } from './forest-plant.js';
import { rng, hash2, noise2, smooth, clamp, lerp, TAU } from '../core/math.js';

const H = WORLD.half, S = 12, STEP = 13, MODELS = 5, CAP = [48, 700], NEAR = 42;   // models: 3 boulders, outcrop, cairn
/** A few cairns on ridges and lookouts: x, z */
const CAIRNS = [[-1846, -118], [-1812, 34], [-1652, -902], [-812, -1296], [-352, 1012], [-300, 905], [-668, 700], [-168, -470], [-1420, 560], [2110, 640], [820, -930], [-1010, -700]];

/** Decides where the rocks lie. Returns { n, d (12 floats: x y z yaw | size, squash, tint, snow | slope x, slope z, view distance, model), rad, start } */
export function placeRocks(world, trees) {
  const M = Math.floor(WORLD.size / STEP), L = []; const push = (x, z, size, squash, model, seed) => {
    const y = world.heightAt(x, z), sx = clamp((world.heightAt(x + 2, z) - world.heightAt(x - 2, z)) / 4, -1.4, 1.4), sz = clamp((world.heightAt(x, z + 2) - world.heightAt(x, z - 2)) / 4, -1.4, 1.4); L.push({ x, z, k: cellKey(clamp((x + H) / CELL | 0, 0, CN - 1), clamp((z + H) / CELL | 0, 0, CN - 1)), v: [x, y - Math.hypot(sx, sz) * size * (model === 4 ? 0.1 : 0.2) - size * (model === 4 ? 0 : 0.06), z, hash2(seed, 3, 7) * TAU, size, squash, hash2(seed, 5, 9), lerp(0.75, 1.1, hash2(seed, 6, 9)), sx, sz, clamp(140 * size, 60, 620), model], r: size * (model === 4 ? 0.42 : 0.8) }); };
  for (let j = 2; j < M - 2; j++) for (let i = 2; i < M - 2; i++) {
    const a = hash2(i, j, 501), x = (i + 0.15 + 0.7 * hash2(i, j, 502)) * STEP - H, z = (j + 0.15 + 0.7 * hash2(i, j, 503)) * STEP - H; if (a > 0.5) continue; const y = world.heightAt(x, z); if (y < 6) continue;
    const R = world.rockAt(x, z), sx = (world.heightAt(x + 4, z) - world.heightAt(x - 4, z)) / 8, sz = (world.heightAt(x, z + 4) - world.heightAt(x, z - 4)) / 8, st = Math.hypot(sx, sz); if (st > 1.15) continue;
    // on and below the crags, loose blocks along the tree line, a few in the woods; always in groups
    const up = st > 0.12 ? Math.max(world.rockAt(x + sx / st * 28, z + sz / st * 28), 0.8 * world.rockAt(x + sx / st * 60, z + sz / st * 60)) : 0, clump = smooth(-0.1, 0.45, noise2(x / 62, z / 62, 511) + 0.4 * noise2(x / 23, z / 23, 512)), line = lineAt(x, z), band = smooth(line - 130, line - 10, y) * (1 - smooth(line + 70, line + 230, y));
    const p = clump * (0.44 * smooth(0.03, 0.3, R) * (1 - 0.55 * smooth(0.6, 0.95, R)) + 0.34 * smooth(0.25, 0.7, up) * (1 - smooth(0.05, 0.3, R)) + 0.13 * band) + 0.008 * smooth(20, 60, y); if (a > p) continue;
    const u = hash2(i, j, 504), big = hash2(i, j, 505) < 0.09 && R > 0.12, size = big ? lerp(2.6, 5.2, u) : lerp(0.42, 3.1, Math.pow(u, 2.8)); if (blockedBy(world, x, z, 255, 1.4 + size) || world.pisteAt(x, z) > 0.02 || world.plowAt(x, z) > 0.05) continue;
    if (trees) { const ci = (x + H) / CELL | 0, cj = (z + H) / CELL | 0, key = cellKey(ci, cj); let hit = false; for (let t = trees.start[key]; t < trees.start[key + 1] && !hit; t++) hit = Math.hypot(trees.d[t * 12] - x, trees.d[t * 12 + 2] - z) < size + 0.5; if (hit) continue; }
    push(x, z, size, lerp(0.72, 1.18, hash2(i, j, 506)), big ? 3 : Math.floor(hash2(i, j, 507) * 2.999), i * 977 + j);
    // what broke off lies around it
    const kids = Math.floor((big ? 6 : size > 1.2 ? 4 : 2.4) * hash2(i, j, 508) + clump); for (let k = 0; k < kids; k++) { const an = hash2(i, j, 520 + k) * TAU, q = size * 0.9 + 0.5 + Math.pow(hash2(i, j, 540 + k), 1.6) * 7, kx = x + Math.cos(an) * q, kz = z + Math.sin(an) * q, ks = lerp(0.22, 0.62, Math.pow(hash2(i, j, 560 + k), 1.7)) * Math.min(1.7, 0.6 + size * 0.5); if (blockedBy(world, kx, kz, 255, 1.4 + ks) || world.pisteAt(kx, kz) > 0.02 || world.plowAt(kx, kz) > 0.05) continue; push(kx, kz, ks, lerp(0.7, 1.15, hash2(i, j, 580 + k)), Math.floor(hash2(i, j, 600 + k) * 2.999), i * 977 + j + 31 * (k + 1)); }
  }
  CAIRNS.forEach(([x, z], i) => { if (!blockedBy(world, x, z, 255, 1)) push(x, z, 1, 1, 4, 9000 + i); });
  L.sort((a, b) => a.k - b.k); const n = L.length, d = new Float32Array(n * S), rad = new Float32Array(n), start = new Uint32Array(KN * KN * 256 + 1); let maxR = 0; L.forEach((q, i) => { d.set(q.v, i * S); rad[i] = q.r; maxR = Math.max(maxR, q.r); start[q.k + 1]++; }); for (let i = 0; i < start.length - 1; i++) start[i + 1] += start[i]; return { n, d, rad, start, maxR };
}

// ---- models -----------------------------------------------------------------------------------------------------------
/** Even triangle ball: 20 f^2 triangles. */
function ball(f) {
  const g = (1 + Math.sqrt(5)) / 2, V = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]], F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1], map = new Map(), P = [], ix = [];
  const at = (p) => { const l = Math.hypot(...p), k = p.map((q) => Math.round(q / l * 1e4)).join(); let i = map.get(k); if (i === undefined) { map.set(k, i = P.length); P.push(p.map((q) => q / l)); } return i; };
  for (let t = 0; t < 60; t += 3) { const [A, B, C] = [V[F[t]], V[F[t + 1]], V[F[t + 2]]], id = (i, j) => at([0, 1, 2].map((k) => (A[k] * (f - i - j) + B[k] * i + C[k] * j) / f)); for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) { ix.push(id(i, j), id(i + 1, j), id(i, j + 1)); if (i + j < f - 1) ix.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)); } } return { P, ix };
}
/** A block split off a crag: a ball cut by random planes with worn edges. Returns a function direction -> point */
function block(r, s, o = {}) {
  const pl = Array.from({ length: o.planes || 15 }, () => { const y = r.range(-1, 1), a = r() * TAU, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q, r.range(0.56, 0.98)]; }); if (o.flat) pl.push([0.06, 1, 0.03, 0.62]); const ph = r() * 99, tilt = r.range(-0.3, 0.3) * (o.tilt ?? 1), ct = Math.cos(tilt), st = Math.sin(tilt);
  return (d) => { let q = 0; for (const p of pl) { const c = d[0] * p[0] + d[1] * p[1] + d[2] * p[2]; if (c > 0) q += Math.pow(c / p[3], 16); } let R = Math.pow(q, -1 / 16); R = Math.min(R, 1.25); const n = noise2(d[0] * 2.1 + ph, d[1] * 2.1 + d[2] * 1.7, 5) * 0.07 + noise2(d[0] * 5.3 + d[2] * 4.1, d[1] * 5.3 + ph, 6) * 0.035; R *= 1 + n; let x = d[0] * R * s[0], y = d[1] * R * s[1], z = d[2] * R * s[2]; y += Math.sin(y * 17 + ph) * 0.014 * s[1]; const x2 = x * ct - y * st; y = x * st + y * ct; return [x2, y, z]; };
}
/** parts: [{ fn, at: [x, y, z], f }]. Rock plus a cushion of snow on everything that faces up. */
function model(parts, cap) {
  const pos = [], nor = [], kind = [], ix = []; for (const o of parts) {
    const { P, ix: F } = ball(o.f), Q = P.map((p) => o.fn(p).map((v, k) => v + o.at[k])), N = Q.map(() => [0, 0, 0]); for (let i = 0; i < F.length; i += 3) { const [a, b, c] = [Q[F[i]], Q[F[i + 1]], Q[F[i + 2]]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const k of [F[i], F[i + 1], F[i + 2]]) for (let q = 0; q < 3; q++) N[k][q] += n[q]; }
    N.forEach((n) => { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }); const v0 = pos.length / 3; Q.forEach((p, i) => { pos.push(...p); nor.push(...N[i]); kind.push(0, 0); }); for (const k of F) ix.push(k + v0);
    // snow: thick in the middle of the ledges, thin and slightly inside the rock at their edge
    const T = Q.map((p, i) => cap * o.cap * smooth(0.28, 0.72, N[i][1])), keep = (k) => N[k][1] > 0.2, id = new Map(), nb = Q.map(() => []); for (let i = 0; i < F.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { nb[F[i + a]].push(F[i + b]); } let A = T; for (let q = 0; q < 3; q++) A = A.map((t, i) => (N[i][1] < 0.28 ? 0 : t * 0.4 + 0.6 * nb[i].reduce((s, k) => s + A[k], 0) / nb[i].length)); const C = Q.map((p, i) => [p[0] + N[i][0] * (A[i] * 0.35 - 0.012), p[1] + A[i] - 0.012, p[2] + N[i][2] * (A[i] * 0.35 - 0.012)]);
    const cn = Q.map(() => [0, 0, 0]), CF = []; for (let i = 0; i < F.length; i += 3) { const t = [F[i], F[i + 1], F[i + 2]]; if (!t.every(keep)) continue; const [a, b, c] = t.map((k) => C[k]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const k of t) { for (let q = 0; q < 3; q++) cn[k][q] += n[q]; CF.push(k); } }
    for (const k of CF) { let j = id.get(k); if (j === undefined) { id.set(k, j = pos.length / 3); const l = Math.hypot(...cn[k]) || 1; pos.push(...C[k]); nor.push(cn[k][0] / l, cn[k][1] / l, cn[k][2] / l); kind.push(1, A[k] / (cap * o.cap + 1e-6)); } ix.push(j); }
  } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(kind, 2)); g.setIndex(ix); return g;
}
/** All models, radius about 1 m, standing on y = 0. [near, far] each */
function buildRocks() {
  const boulder = (seed, s, y) => [9, 3].map((f) => { const r = rng(seed); return model([{ fn: block(r, s, {}), at: [0, y, 0], f, cap: 1 }], 0.16); });
  const crag = [7, 3].map((f) => { const r = rng(77), P = []; for (const [x, y, z, s] of [[-0.35, 0.28, 0.1, [0.62, 0.74, 0.5]], [0.4, 0.14, -0.12, [0.6, 0.5, 0.46]], [0.05, 0.02, 0.5, [0.55, 0.34, 0.36]], [0.8, 0.02, 0.25, [0.32, 0.26, 0.3]]]) P.push({ fn: block(r, s, { planes: 12, tilt: 0.7 }), at: [x, y, z], f, cap: 0.8 }); return model(P, 0.11); });
  const cairn = [5, 2].map((f) => { const r = rng(91), P = []; let y = -0.06; for (let i = 0; i < 11; i++) { const t = i / 10, w = lerp(0.58, 0.17, Math.pow(t, 0.8)) * r.range(0.92, 1.1), h = lerp(0.13, 0.085, t) * r.range(0.9, 1.15), a = r() * TAU, off = i ? w * 0.16 : 0; P.push({ fn: block(r, [w, h, w * r.range(0.78, 1)], { planes: 13, flat: 1, tilt: 0.18 }), at: [Math.cos(a) * off, y + h * 0.7, Math.sin(a) * off], f, cap: i === 10 ? 1 : 0.22 }); if (i < 3) for (let k = 0; k < 4 - i; k++) { const b = k * TAU / (4 - i) + i * 0.8, q = w * 0.95; P.push({ fn: block(r, [0.24, 0.15, 0.2], { planes: 11, tilt: 0.5 }), at: [Math.cos(b) * q, y + 0.09, Math.sin(b) * q], f: Math.max(2, f - 2), cap: 0.5 }); } y += h * 1.12; } return model(P, 0.075); });
  return [boulder(11, [1, 0.72, 0.84], 0.3), boulder(23, [0.95, 0.9, 0.8], 0.36), boulder(37, [1.08, 0.5, 0.8], 0.2), crag, cairn];
}

// ---- drawing ----------------------------------------------------------------------------------------------------------
const VERT = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; uniform float uSnowCover;
vec3 rockPos( float cov, float cap ) { float c = cos( iA.w ), s = sin( iA.w ); vec3 p = position; if ( cap > .5 ) p.y -= .13 * ( 1. - cov ); p *= iB.x * vec3( 1., iB.y, 1. ); vec3 q = vec3( c * p.x + s * p.z, p.y, - s * p.x + c * p.z ); q.y += dot( iC.xy, q.xz ) * ( iC.w > 3.5 ? .15 : .62 ); return iA.xyz + q; }
`;
function rockMaterial() {
  return patchMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff }), {
    key: 'forest-rock', uniforms: { tRock: G.terrain?.uniforms.tRock || { value: null }, uHasR: { value: G.terrain ? 1 : 0 } }, defines: { SL_SKYVIS: 'tSky' },
    vertexPars: VERT + 'attribute vec2 aK; varying vec3 vN; varying vec4 vK;',
    replaceVertex: { beginnormal_vertex: 'float rc = cos( iA.w ), rs = sin( iA.w ); vec3 rn = normalize( normal * vec3( 1., 1. / iB.y, 1. ) ); vec3 objectNormal = normalize( vec3( rc * rn.x + rs * rn.z, rn.y, - rs * rn.x + rc * rn.z ) - vec3( iC.x, 0., iC.y ) * rn.y * ( iC.w > 3.5 ? .15 : .62 ) );', begin_vertex: /* glsl */`
      float cov = clamp( uSnowCover * iB.w, 0., 1. ); vec3 transformed = rockPos( cov, aK.x ); vec3 rl = transformed - iA.xyz; vN = objectNormal; vK = vec4( aK.x, cov, rl.y - dot( iC.xy, rl.xz ) - length( iC.xy ) * iB.x * .2, 1. - smoothstep( iC.z * .86, iC.z, distance( iA.xyz, cameraPosition ) ) ); if ( aK.x > .5 && cov < .04 ) transformed = iA.xyz - vec3( 0., 9., 0. );` },
    fragmentPars: 'uniform sampler2D tRock; uniform float uHasR; varying vec3 vN; varying vec4 vK; vec3 fN = vec3( 0., 1., 0. ); float tSky = 1., tSnow = 0.;',
    fragment: {
      map_fragment: /* glsl */`{ if ( slIGN( gl_FragCoord.xy ) >= vK.w ) discard; vec3 wp = vSLWorld, n = normalize( vN ); float gr = vK.z; fN = n; tSky = mix( .45, 1., smoothstep( - .1, .7, gr ) ) * ( .7 + .3 * n.y );
        float ns = slNoise( wp.xz * 5.3 + wp.y * 2. ) * .6 + slNoise( wp.zx * 17. + wp.y * 9. ) * .4;
        if ( vK.x < .5 ) { vec3 an = pow( abs( n ), vec3( 4. ) ); an /= an.x + an.y + an.z; vec4 rx = texture( tRock, wp.zy / 4.1 ), rz = texture( tRock, wp.xy / 4.1 ), ry = texture( tRock, wp.xz / 4.1 ), r = rx * an.x + rz * an.z + ry * an.y; if ( uHasR < .5 ) r = vec4( ns, 0., 0., 0. );
          fN = normalize( n - ( vec3( 0., rx.b, rx.g ) * an.x + vec3( rz.g, rz.b, 0. ) * an.z + vec3( ry.g, 0., ry.b ) * an.y ) * .6 * uHasR ); vec3 rc = mix( vec3( .078, .075, .074 ), vec3( .225, .21, .196 ), clamp( r.r * 1.15 - .05 + r.a * .35, 0., 1. ) ); rc = mix( rc, vec3( .19, .135, .095 ), smoothstep( .5, .85, slNoise( wp.xz * .7 + wp.y ) ) * .4 ); rc = mix( rc, vec3( .20, .205, .10 ), smoothstep( .62, .8, slNoise( wp.zy * 3.1 + wp.x * 2. ) ) * .45 ); rc *= .45 + .75 * smoothstep( .12, .55, r.r );
          float s = max( smoothstep( .5, .8, fN.y + ( ns - .5 ) * .5 ) * vK.y, smoothstep( .3, .0, gr + ( ns - .5 ) * .35 ) * min( 1., vK.y * 1.6 ) ); tSnow = s; diffuseColor.rgb = mix( rc, vec3( .89, .913, .943 ), s ); fN = normalize( mix( fN, n, s * .7 ) ); }
        else { tSnow = 1.; diffuseColor.rgb = vec3( .89, .913, .943 ); fN = normalize( n + ( vec3( ns, 0., slNoise( wp.zx * 5.3 + 7. ) ) - vec3( .5, 0., .5 ) ) * .12 ); if ( vK.y < .999 && ns > vK.y * 1.3 ) discard; } }`,
      normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( fN, 0. ) ).xyz );',
      lights_fragment_end: '\n#if NUM_DIR_LIGHTS > 0\n{ float nl = dot( fN, uSunDir ), wr = clamp( ( nl + .3 ) / 1.3, 0., 1. ) - clamp( nl, 0., 1. ); reflectedLight.directDiffuse += uSunCol * slVis * wr * vec3( .42, .56, .78 ) * diffuseColor.rgb * tSnow * .16; }\n#endif\n',
    },
  });
}
const rockDepth = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { SL_NO_ATMOS: 1 }, uniforms: { uSnowCover: U.uSnowCover }, vertexShader: VERT + 'attribute vec2 aK; void main() { gl_Position = projectionMatrix * viewMatrix * vec4( rockPos( clamp( uSnowCover * iB.w, 0., 1. ), aK.x ), 1. ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 1. ); }' });

export class Rocks {
  constructor(world, group, trees) {
    Object.assign(this, placeRocks(world, trees)); this.lists = [[], []]; const mat = this.mat = rockMaterial(), depth = rockDepth(), models = buildRocks(); this.tris = models.map((m) => m.map((g) => g.index.count / 3)); this.stats = { near: 0, far: 0 }; this.visible = true;
    models.forEach((m, i) => m.forEach((geo, l) => {
      const cap = CAP[l], g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * S), S, 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, mat); mesh.name = 'rocks' + i + l; mesh.matrixAutoUpdate = false; mesh.renderOrder = -1; mesh.castShadow = true; mesh.receiveShadow = false; mesh.customDepthMaterial = depth; mesh.intersectsFrustum = () => Shadows.cascade < 3; group.add(mesh); this.lists[l][i] = { mesh, g, ib, a: ib.array, cap, n: 0 };
    }));
    this.ring = Array.from({ length: 24 }, () => ({ type: 'cyl', x: 0, z: 0, y: 0, hy: 0, r: 0.2, tag: 'rock', index: 0 })); this.at = 0;
  }
  /** P, np: frustum planes as in forest.js */
  update(e, P, np) {
    const d = this.d, L = this.lists; for (let l = 0; l < 2; l++) for (let i = 0; i < MODELS; i++) L[l][i].n = 0; let nn = 0, nf = 0;
    const W = CELL * CHUNK, CC = CHUNK * CHUNK; for (let c = 0; c < KN * KN; c++) { const cx = (c % KN + 0.5) * W - H - e.x, cz = (Math.floor(c / KN) + 0.5) * W - H - e.z, far = 630 + W * 0.71; if (cx * cx + cz * cz > far * far) continue; for (let i = this.start[c * CC], end = this.start[(c + 1) * CC]; i < end; i++) {
      const o = i * S, x = d[o], z = d[o + 2], dx = x - e.x, dz = z - e.z, cut = d[o + 10], d2 = dx * dx + dz * dz; if (d2 > cut * cut) continue; const y = d[o + 1], r = d[o + 4] * 1.5; let out = false; if (d2 > 900) for (let p = 0; p < np; p += 4) if (P[p] * x + P[p + 1] * y + P[p + 2] * z + P[p + 3] < -r) { out = true; break; } if (out) continue;
      const near = d2 < NEAR * NEAR * Math.max(1, d[o + 4] * 0.7), li = L[near ? 0 : 1][d[o + 11]]; if (li.n >= li.cap) continue; const a = li.a, w = li.n++ * S; for (let v = 0; v < S; v++) a[w + v] = d[o + v]; if (near) nn++; else nf++;
    } }
    for (let l = 0; l < 2; l++) for (let i = 0; i < MODELS; i++) { const li = L[l][i]; li.g.instanceCount = li.n; li.mesh.visible = li.n > 0 && this.visible; if (li.n) { li.ib.clearUpdateRanges(); li.ib.addUpdateRange(0, li.n * S); li.ib.needsUpdate = true; } } this.stats.near = nn; this.stats.far = nf;
  }
  near(x, z, r, cb) {
    const R = r + this.maxR, i0 = Math.max(0, Math.floor((x - R + H) / CELL)), i1 = Math.min(CN - 1, Math.floor((x + R + H) / CELL)), j0 = Math.max(0, Math.floor((z - R + H) / CELL)), j1 = Math.min(CN - 1, Math.floor((z + R + H) / CELL)), d = this.d;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = cellKey(i, j); for (let t = this.start[key], e = this.start[key + 1]; t < e; t++) { const o = t * S, dx = d[o] - x, dz = d[o + 2] - z, k = r + this.rad[t]; if (dx * dx + dz * dz > k * k) continue; const c = this.ring[this.at = (this.at + 1) % 24], m = d[o + 11], top = d[o + 4] * d[o + 5] * (m === 4 ? 1.25 : m === 3 ? 0.85 : m === 2 ? 0.62 : m === 1 ? 1.1 : 0.92); c.x = d[o]; c.z = d[o + 2]; c.r = this.rad[t]; c.hy = top * 0.5 + 0.5; c.y = d[o + 1] + top - c.hy; c.index = t; cb(c); } }
  }
}
