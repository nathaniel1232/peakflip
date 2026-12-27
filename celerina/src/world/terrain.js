// Snow terrain renderer: one instanced quadtree (CDLOD) for the playable 5 km and the 32 km around it.
import * as THREE from 'three';
import { U, patchMaterial } from '../render/globals.js';
import { fsMaterial, fsPass, makeRT } from '../render/fsq.js';
import { WORLD, PISTES } from './layout.js';
import { DETAIL } from './heightfield.js';
import { Trails } from './trails.js';
import { clamp } from '../core/math.js';

const Q = 32, LEAF = 20, LEVELS = 12, RANGE = 50, MAX = 1400, H = WORLD.half, F = WORLD.far, MM = 1024, ROOT = LEAF * 2 ** (LEVELS - 1);

export const NOISE_GLSL = /* glsl */`
vec2 pGrad( vec2 i, float per ) { i = mod( i, per ); vec3 q = fract( vec3( i.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); vec2 r = fract( ( q.xx + q.yz ) * q.zy ) * 2. - 1.; return normalize( r + 1e-4 ); }
float pNoise( vec2 p, float per ) { vec2 i = floor( p ), f = fract( p ), u = f * f * f * ( f * ( f * 6. - 15. ) + 10. ); return 1.4 * mix( mix( dot( pGrad( i, per ), f ), dot( pGrad( i + vec2( 1, 0 ), per ), f - vec2( 1, 0 ) ), u.x ), mix( dot( pGrad( i + vec2( 0, 1 ), per ), f - vec2( 0, 1 ) ), dot( pGrad( i + 1., per ), f - 1. ), u.x ), u.y ); }
vec2 pHash2( vec2 i, float per ) { i = mod( i, per ); vec3 q = fract( vec3( i.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
vec3 pVoro( vec2 p, float per ) { vec2 n = floor( p ), f = fract( p ); float a = 9., b = 9., id = 0.; for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = vec2( i, j ), o = pHash2( n + g, per ); float d = length( g + o - f ); if ( d < a ) { b = a; a = d; id = o.x; } else if ( d < b ) b = d; } return vec3( a, b, id ); }
`;

export class Terrain {
  constructor(renderer, world, scene) {
    this.renderer = renderer; this.world = world; this.trails = new Trails(renderer); this.count = 0; this.range = RANGE;
    this._textures(); this._pyramid(); this._mesh(scene);
  }

  _textures() {
    const r = this.renderer, w = this.world, N = WORLD.n, fl = !!r.extensions.get('OES_texture_float_linear');
    const ft = (data, n, f = THREE.RedFormat) => { const t = new THREE.DataTexture(data, n, n, f, THREE.FloatType); t.minFilter = t.magFilter = fl ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.tH = ft(w.h, N); this.tFar = ft(w.far, w.farN);
    const m = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { m[i * 4] = w.mask[i * 3]; m[i * 4 + 1] = w.mask[i * 3 + 1]; m[i * 4 + 2] = w.mask[i * 3 + 2]; m[i * 4 + 3] = 255; }
    this.tM = new THREE.DataTexture(m, N, N, THREE.RGBAFormat); this.tM.minFilter = THREE.LinearMipmapLinearFilter; this.tM.magFilter = THREE.LinearFilter; this.tM.generateMipmaps = true; this.tM.needsUpdate = true;
    // slopes from the same cubic spline the physics uses
    const slope = (tex, n, cell, fmt) => { const rt = makeRT(n, n, { format: fmt, type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); rt.texture.anisotropy = 8; const mat = fsMaterial(/* glsl */`uniform highp sampler2D t; uniform float c; uniform int n;
      float f( ivec2 p ) { return texelFetch( t, clamp( p, ivec2( 0 ), ivec2( n - 1 ) ), 0 ).r; }
      void main() { ivec2 p = ivec2( gl_FragCoord.xy ); float a = 0., b = 0.; for ( int i = -1; i <= 1; i ++ ) { float w = i == 0 ? 4. / 6. : 1. / 6.; a += w * ( f( p + ivec2( 1, i ) ) - f( p + ivec2( -1, i ) ) ); b += w * ( f( p + ivec2( i, 1 ) ) - f( p + ivec2( i, -1 ) ) ); } gl_FragColor = vec4( a / ( 2. * c ), b / ( 2. * c ), f( p ), 1. ); }`, { t: { value: tex }, c: { value: cell }, n: { value: n } }); fsPass(r, mat, rt); mat.dispose(); return rt; };
    this.rN = slope(this.tH, N, WORLD.cell, THREE.RGFormat); this.rF = slope(this.tFar, w.farN, 2 * F / w.farN, THREE.RGBAFormat); // far: slopes + height in one, saves a sampler
    // lateral position on the piste (for corduroy), its validity, rock share, sky visibility
    const A = 1024, half = new Uint16Array(A * A * 4), lat = new Float32Array(A * A).fill(1e9), D = new Float32Array(A * A).fill(1e9), c = WORLD.size / A, h16 = THREE.DataUtils.toHalfFloat;
    for (const p of PISTES) { const pa = p.path, R = p.w + 8; for (let i = 0; i < pa.n - 1; i++) { const ax = pa.x[i], az = pa.z[i], ex = pa.x[i + 1] - ax, ez = pa.z[i + 1] - az, l2 = ex * ex + ez * ez || 1; for (let y = Math.max(0, Math.floor((Math.min(az, az + ez) - R + H) / c)); y <= Math.min(A - 1, (Math.max(az, az + ez) + R + H) / c); y++) for (let x = Math.max(0, Math.floor((Math.min(ax, ax + ex) - R + H) / c)); x <= Math.min(A - 1, (Math.max(ax, ax + ex) + R + H) / c); x++) { const px = (x + 0.5) * c - H - ax, pz = (y + 0.5) * c - H - az, t = clamp((px * ex + pz * ez) / l2, 0, 1), dx = px - ex * t, dz = pz - ez * t, d = Math.sqrt(dx * dx + dz * dz), k = y * A + x; if (d < R && d < D[k]) { D[k] = d; lat[k] = ex * dz - ez * dx >= 0 ? d : -d; } } } }
    for (let y = 0; y < A; y++) for (let x = 0; x < A; x++) { const k = y * A + x, v = lat[k]; let ok = v < 1e8 ? 1 : 0; if (ok) for (const j of [k - 1, k + 1, k - A, k + A]) if (lat[j] < 1e8 && Math.abs(lat[j] - v) > c * 1.25) ok = 0; half[k * 4] = h16(v < 1e8 ? v : 0); half[k * 4 + 1] = h16(ok); half[k * 4 + 2] = h16(w.aux[k * 3 + 1] / 248); half[k * 4 + 3] = h16(w.aux[k * 3] / 252); }
    const L = this.tLat = new THREE.DataTexture(half, A, A, THREE.RGBAFormat, THREE.HalfFloatType); L.minFilter = THREE.LinearMipmapLinearFilter; L.magFilter = THREE.LinearFilter; L.generateMipmaps = true; L.needsUpdate = true;
    // small relief: height, slopes, free noise
    const n = DETAIL.n, tD = ft(w.detail, n), rep = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, type: THREE.HalfFloatType };
    this.rD = makeRT(n, n, rep); this.rD.texture.anisotropy = 8; let mat = fsMaterial(/* glsl */`uniform highp sampler2D t; ${NOISE_GLSL} float f( ivec2 p ) { return texelFetch( t, ( p + ${n} ) % ${n}, 0 ).r; } void main() { ivec2 p = ivec2( gl_FragCoord.xy ); vec2 u = gl_FragCoord.xy / ${n}.; float k = ${(n / DETAIL.size / 2).toFixed(2)}; gl_FragColor = vec4( f( p ), ( f( p + ivec2( 1, 0 ) ) - f( p - ivec2( 1, 0 ) ) ) * k, ( f( p + ivec2( 0, 1 ) ) - f( p - ivec2( 0, 1 ) ) ) * k, pNoise( u * 48., 48. ) * .5 + pNoise( u * 96., 96. ) * .3 + pNoise( u * 171., 171. ) * .2 ); }`, { t: { value: tD } }); fsPass(r, mat, this.rD); mat.dispose();
    // rock: height, slopes, tint
    const R = 1024; const a = makeRT(R, R, { ...rep, generateMipmaps: false, minFilter: THREE.LinearFilter }); this.rR = makeRT(R, R, rep); this.rR.texture.anisotropy = 4;
    mat = fsMaterial(/* glsl */`varying vec2 vUv; ${NOISE_GLSL}
      float rockH( vec2 u ) { vec2 w = vec2( pNoise( u * 5., 5. ), pNoise( u * 5. + 19., 5. ) ) * .045; vec3 a = pVoro( ( u + w ) * vec2( 6., 9. ), 0. + 18. ), b = pVoro( ( u + w * 1.6 ) * 18. , 18. ); float cr = smoothstep( .0, .16, a.y - a.x ), cs = smoothstep( .0, .2, b.y - b.x );
        float st = abs( fract( u.y * 7. + pNoise( u * 4., 4. ) * .55 + a.z * .6 ) * 2. - 1. ); float f = 0., am = .5, fr = 14.; for ( int i = 0; i < 5; i ++ ) { f += am * pNoise( u * fr, fr ); am *= .52; fr *= 2.; }
        return .42 * a.z + .2 * cr + .1 * cs * ( .4 + .6 * b.z ) + .15 * st + .2 * f; }
      void main() { float h = rockH( vUv ), g = pNoise( vUv * 9., 9. ) * .5 + pNoise( vUv * 37., 37. ) * .3 + pNoise( vUv * 128., 128. ) * .2; gl_FragColor = vec4( h, g, 0., 1. ); }`); fsPass(r, mat, a); mat.dispose();
    mat = fsMaterial(/* glsl */`uniform sampler2D t; void main() { ivec2 p = ivec2( gl_FragCoord.xy ), m = ivec2( ${R - 1} ); #define T( x, y ) texelFetch( t, ( p + ivec2( x, y ) ) & m, 0 ).r
      vec4 c = texelFetch( t, p, 0 ); float dx = ( T( 1, 0 ) - T( -1, 0 ) ) * 2. + T( 1, 1 ) - T( -1, 1 ) + T( 1, -1 ) - T( -1, -1 ), dy = ( T( 0, 1 ) - T( 0, -1 ) ) * 2. + T( 1, 1 ) - T( 1, -1 ) + T( -1, 1 ) - T( -1, -1 ); gl_FragColor = vec4( c.r, dx * ${(R / 8 / 9).toFixed(2)}, dy * ${(R / 8 / 9).toFixed(2)}, c.g ); }`.replace('#define', '\n#define'), { t: { value: a.texture } }); fsPass(r, mat, this.rR); mat.dispose(); a.dispose(); tD.dispose();
  }

  _pyramid() { // min and max height per 40 m cell over the whole 40 km root, then halved upwards
    const w = this.world, cell = ROOT / MM, mn = [new Float32Array(MM * MM).fill(1e9)], mx = [new Float32Array(MM * MM).fill(-1e9)], put = (x, z, h) => { const i = Math.floor((x + ROOT / 2) / cell), j = Math.floor((z + ROOT / 2) / cell); if (i < 0 || j < 0 || i >= MM || j >= MM) return; const k = j * MM + i; if (h < mn[0][k]) mn[0][k] = h; if (h > mx[0][k]) mx[0][k] = h; };
    const n = WORLD.n, fn = w.farN, fc = 2 * F / fn; for (let j = 0; j < fn; j++) for (let i = 0; i < fn; i++) put((i + 0.5) * fc - F, (j + 0.5) * fc - F, w.far[j * fn + i]); for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) put((i + 0.5) * 2.5 - H, (j + 0.5) * 2.5 - H, w.h[j * n + i]);
    for (let m = MM; m > 1; m >>= 1) { const a = mn[mn.length - 1], b = mx[mx.length - 1], k = m >> 1, c = new Float32Array(k * k), d = new Float32Array(k * k); for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = j * 2 * m + i * 2; c[j * k + i] = Math.min(a[o], a[o + 1], a[o + m], a[o + m + 1]); d[j * k + i] = Math.max(b[o], b[o + 1], b[o + m], b[o + m + 1]); } mn.push(c); mx.push(d); }
    this.mn = mn; this.mx = mx;
  }

  _mesh(scene) {
    const g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) pos.push(i, 0, j); for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPatch', this.inst); g.instanceCount = 0;
    const T = this.trails, u = this.uniforms = { tH: { value: this.tH }, tN: { value: this.rN.texture }, tFarN: { value: this.rF.texture }, tM: { value: this.tM }, tLat: { value: this.tLat }, tDet: { value: this.rD.texture }, tRock: { value: this.rR.texture }, tTrN: T.near.uTex, tTrF: T.far.uTex, uTrN: T.near.uRect, uTrF: T.far.uRect, uWear: { value: 0.35 }, uFresh: { value: 0 }, uEye: { value: new THREE.Vector3() }, uHoleA: { value: new THREE.Vector4(0, 0, 1, 0) }, uHoleB: { value: new THREE.Vector4(0, -1, 0, 0) } };
    const mat = this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    patchMaterial(mat, { key: 'terrain', uniforms: u, defines: { SL_VIS: '( slSunVis( vSLWorld, tWn ) * tSunK )', SL_SKYVIS: 'tSky' },
      vertexPars: /* glsl */`
        attribute vec4 aPatch; uniform highp sampler2D tH; uniform highp sampler2D tFarN; uniform sampler2D tM; uniform sampler2D tDet; uniform vec3 uEye; uniform vec4 uHoleA; uniform vec4 uHoleB;
        float cubicH( vec2 xz ) { vec2 t = clamp( ( xz + 2560. ) / 2.5 - .5, vec2( 1. ), vec2( 2045. ) ), i = floor( t ), a = t - i, b = 1. - a; vec2 w0 = b * b * b / 6., w1 = ( 4. - 6. * a * a + 3. * a * a * a ) / 6., w3 = a * a * a / 6., w2 = 1. - w0 - w1 - w3; ivec2 p = ivec2( i ) - 1; float r = 0.; vec4 wx = vec4( w0.x, w1.x, w2.x, w3.x ), wy = vec4( w0.y, w1.y, w2.y, w3.y );
          for ( int j = 0; j < 4; j ++ ) r += wy[ j ] * dot( wx, vec4( texelFetch( tH, p + ivec2( 0, j ), 0 ).r, texelFetch( tH, p + ivec2( 1, j ), 0 ).r, texelFetch( tH, p + ivec2( 2, j ), 0 ).r, texelFetch( tH, p + ivec2( 3, j ), 0 ).r ) ); return r; }
        float ground( vec2 xz, float sp ) {
          float e = 2560. - max( abs( xz.x ), abs( xz.y ) ), f = 0., n = 0.; if ( e < 60. ) f = textureLod( tFarN, ( xz + 16000. ) / 32000., 0. ).b; if ( e <= 0. ) return f;
          vec2 uv = ( xz + 2560. ) / 5120.; n = sp < 3. ? cubicH( xz ) : textureLod( tH, uv, 0. ).r;
          if ( sp < 2.6 ) { vec4 m = textureLod( tM, uv, 0. ); float lake = step( abs( xz.x - 1340. ), 580. ) * step( abs( xz.y - 945. ), 425. ), a = ${DETAIL.amp} * ( 1. - m.r ) * ( 1. - clamp( m.b * 1.6, 0., 1. ) ) * ( lake > .5 && n < 2. ? 0. : 1. ); n += a * textureLod( tDet, xz / ${DETAIL.size}. + .5 / ${DETAIL.n}., 0. ).r * ( 1. - smoothstep( 1.2, 2.6, sp ) ); }
          return mix( f, n, smoothstep( 0., 60., e ) ); }`,
      replaceVertex: { beginnormal_vertex: 'vec3 objectNormal = vec3( 0., 1., 0. );', begin_vertex: /* glsl */`
        float sp = aPatch.z / ${Q}.; vec2 gp = position.xz, w0 = aPatch.xy + gp * sp; float hh = ground( w0, sp ), dd = distance( vec3( w0.x, hh, w0.y ), uEye ), rr = aPatch.w, mk = clamp( ( dd - rr * .7 ) / ( rr * .27 ), 0., 1. );
        vec2 odd = fract( gp * .5 ) * 2.; float spm = sp * ( 1. + mk ); if ( mk > 0. ) { vec2 w1 = aPatch.xy + ( gp - odd * mk ) * sp; w0 = w1; hh = ground( w0, spm ); }
        vec3 transformed = vec3( w0.x, hh, w0.y ); vec2 hq = w0 - uHoleA.xy; float hs = dot( hq, uHoleA.zw ); if ( hs > uHoleB.x && hs < uHoleB.y && abs( hq.y * uHoleA.z - hq.x * uHoleA.w ) < uHoleB.z ) transformed.y -= uHoleB.w; // the tunnel of the funicular` },
      fragmentPars: FRAG_PARS, fragment: { map_fragment: FRAG_SURFACE, roughnessmap_fragment: 'roughnessFactor = tRough;', normal_fragment_maps: 'normal = normalize( ( viewMatrix * vec4( tNd, 0. ) ).xyz );', lights_fragment_end: FRAG_AFTER } });
    const mesh = this.mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = false; mesh.castShadow = false; mesh.name = 'terrain'; mesh.matrixAutoUpdate = false; scene.add(mesh);
    this._frustum = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._box = new THREE.Box3();
  }

  _select(L, i, j) { // level L node; i, j in units of its size
    const s = LEAF * 2 ** L, x = -ROOT / 2 + i * s, z = -ROOT / 2 + j * s, e = this._eye; if (x > F || z > F || x + s < -F || z + s < -F) return true;
    const lv = Math.max(0, L - 1), sh = L === 0 ? 1 : 0, n = MM >> lv, k = (j >> sh) * n + (i >> sh), y0 = this.mn[lv][k] - 1, y1 = this.mx[lv][k] + 1;
    const dx = Math.max(x - e.x, 0, e.x - x - s), dz = Math.max(z - e.z, 0, e.z - z - s), dy = Math.max(y0 - e.y, 0, e.y - y1), d2 = dx * dx + dy * dy + dz * dz, r = this.range * 2 ** L; if (d2 > r * r && L < LEVELS - 1) return false;
    const b = this._box; b.min.set(x, y0, z); b.max.set(x + s, y1, z + s); if (!this._frustum.intersectsBox(b)) return true;
    if (L === 0 || d2 > (r / 2) * (r / 2)) { this._add(x, z, s, r); return true; }
    const near = [(e.x > x + s / 2 ? 1 : 0), (e.z > z + s / 2 ? 1 : 0)]; // nearest child first keeps overdraw low
    for (let q = 0; q < 4; q++) { const a = (q & 1) ^ near[0], c = (q >> 1) ^ near[1]; if (!this._select(L - 1, i * 2 + a, j * 2 + c)) { const h = s / 2, X = x + a * h, Z = z + c * h; if (X < F && Z < F && X + h > -F && Z + h > -F) { b.min.set(X, y0, Z); b.max.set(X + h, y1, Z + h); if (this._frustum.intersectsBox(b)) this._add(X, Z, h, r / 2); } } } return true;
  }
  _add(x, z, s, r) { if (this.count >= MAX) return; const a = this.inst.array, o = this.count++ * 4; a[o] = x; a[o + 1] = z; a[o + 2] = s; a[o + 3] = r; }

  update(camera, focus) {
    this._eye = camera.position; this.uniforms.uEye.value.copy(camera.position); camera.updateMatrixWorld(); this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this._frustum.setFromProjectionMatrix(this._m, camera.coordinateSystem, camera.reversedDepth);
    this.count = 0; this._select(LEVELS - 1, 0, 0); this.mesh.geometry.instanceCount = this.count; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, this.count * 4); this.inst.needsUpdate = true; this.trails.update(focus || camera.position);
  }
}

const FRAG_PARS = /* glsl */`
uniform sampler2D tN; uniform highp sampler2D tFarN; uniform sampler2D tM; uniform sampler2D tLat; uniform sampler2D tDet; uniform sampler2D tRock; uniform sampler2D tTrN; uniform sampler2D tTrF; uniform vec4 uTrN; uniform vec4 uTrF; uniform float uWear; uniform float uFresh;
vec3 tWn = vec3( 0., 1., 0. ), tNd = vec3( 0., 1., 0. ); float tRough = .9, tSky = 1., tSnow = 1., tSunK = 1., tDist = 0.;
vec3 tHash3( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yxz + 33.33 ); return fract( ( q.xxy + q.yzz ) * q.zyx ); }
float tSparkle( vec2 p, float dist, vec3 n, vec3 h ) { float px = max( dist, 1.5 ) * .00125, lv = floor( log2( px / .006 ) ), k = 0.; for ( int i = 0; i < 2; i ++ ) { float s = .006 * exp2( lv + float( i ) ); vec2 c = p / s, g = floor( c ); vec3 r = tHash3( g ); vec3 m = normalize( n + ( r - .5 ) * vec3( 1.5, .5, 1.5 ) ); float d = max( dot( m, h ), 0. ), w = i == 0 ? 1. - fract( log2( px / .006 ) ) : fract( log2( px / .006 ) ); k += w * smoothstep( .9986, .9999, d ) * smoothstep( .5, .1, length( fract( c ) - .5 ) ); } return k; }
`;

const FRAG_SURFACE = /* glsl */`
{
  vec3 wp = vSLWorld; tDist = distance( wp, cameraPosition ); vec2 xz = wp.xz, uv = ( xz + 2560. ) / 5120.; float edge = 2560. - max( abs( xz.x ), abs( xz.y ) ), ins = smoothstep( 0., 60., edge );
  vec2 sN = texture( tN, uv ).rg, sF = texture( tFarN, ( xz + 16000. ) / 32000. ).rg; vec4 m = texture( tM, uv ) * ins, la = texture( tLat, uv ); vec2 sl = mix( sF, sN, ins );
  float nA = texture( tDet, xz / 37. ).a, nB = texture( tDet, xz / 311. + .21 ).a, nC = texture( tDet, xz / 1730. ).a, st = length( sl );
  float lake = ins * step( abs( xz.x - 1340. ), 580. ) * step( abs( xz.y - 945. ), 425. ) * ( 1. - smoothstep( .05, .14, wp.y ) );
  float rockF = smoothstep( .74, 1.2, st + nB * .5 + nC * .25 ), rk = mix( rockF, la.b, ins ), pst = m.r * ( 1. - lake ), road = m.b;
  // far valleys keep their forests as colour, near ones have real trees
  float fo = m.g, line = 270. + nC * 170., foF = ( 1. - ins ) * ( 1. - smoothstep( line - 110., line + 30., wp.y ) ) * smoothstep( -.35, .15, nB + nC * .8 + .12 ) * smoothstep( -20., 25., wp.y ) * ( 1. - rockF * .6 );
  tWn = normalize( vec3( - sl.x, 1., - sl.y ) ); tSky = mix( 1., mix( 1., la.a, .92 ), ins );
  vec4 d1 = texture( tDet, xz / ${DETAIL.size}. + .5 / ${DETAIL.n}. ); float ro = ${DETAIL.amp} * ( 1. - m.r ) * ( 1. - clamp( road * 1.6, 0., 1. ) ) * ( 1. - lake ); vec2 det = d1.gb * ro;
  float nr = 1. - smoothstep( 60., 160., tDist ); vec3 alb = mix( vec3( .875, .905, .945 ), vec3( .905, .92, .94 ), smoothstep( -.3, .4, nA ) ); tRough = .88;
  if ( nr > 0. ) { vec2 g = xz / 9.7 + .31; vec4 d2 = textureLod( tDet, g, log2( max( tDist * .0011 / ( 9.7 / ${DETAIL.n}. ), 1. ) ) ); det += d2.gb * .021 * ( .35 + ro * 1.9 ) * nr; }
  // groomed snow: ridges from the machine, its passes, and the day's ski tracks
  if ( pst > .01 && tDist < 900. ) {
    float lat = la.r, va = la.g, e = 5. / 5120.; vec2 gl = vec2( textureLod( tLat, uv + vec2( e, 0. ), 0. ).r - textureLod( tLat, uv - vec2( e, 0. ), 0. ).r, textureLod( tLat, uv + vec2( 0., e ), 0. ).r - textureLod( tLat, uv - vec2( 0., e ), 0. ).r ) * .1; float gg = length( gl ); va *= smoothstep( .55, .9, gg ) * ( 1. - smoothstep( 1.15, 1.4, gg ) ); gl /= max( gg, .3 );
    float fp = tDist * .0016 / max( abs( dot( normalize( cameraPosition - wp ), tWn ) ), .12 ), al = dot( xz, vec2( gl.y, - gl.x ) ), worn = smoothstep( .75 - uWear * .8, 1.15 - uWear * .7, slNoise( vec2( lat * .9, al * .012 ) ) * .6 + slNoise( vec2( lat * .23 + 7., al * .021 ) ) * .55 ) * pst;
    float cord = ( 1. - smoothstep( .025, .07, fp ) ) * va * ( 1. - worn * .85 ), ps = lat * 6.2832 / .125; det += gl * cos( ps ) * .42 * cord * pst; alb *= 1. - .035 * ( 1. - sin( ps ) ) * cord * pst;
    float pass = abs( fract( lat / 5.2 + .5 ) - .5 ) * 5.2; det += gl * sign( fract( lat / 5.2 + .5 ) - .5 ) * .16 * ( 1. - smoothstep( .05, .2, pass ) ) * va * nr; alb *= 1. + .022 * ( step( .5, fract( lat / 10.4 ) ) - .5 ) * va * pst;
    float sk = slNoise( vec2( lat * 5.1, al * .05 ) ) - slNoise( vec2( lat * 5.1 + .35, al * .05 ) ); det += gl * sk * .34 * worn * nr; alb *= 1. - .03 * worn; tRough = mix( tRough, .74, pst );
  }
  // roads and yards: packed, driven, dirty
  if ( road > .02 ) { float n = nA * .5 + .5, tr = smoothstep( .35, .85, road + ( n - .5 ) * .5 ); alb = mix( alb, mix( vec3( .66, .66, .67 ), vec3( .46, .44, .42 ), smoothstep( .3, .75, slFbm( xz * .9 ) * tr + nA * .2 ) ), tr * .85 ); tRough = mix( tRough, .6, tr ); }
  // lake ice: blown clear in places
  if ( lake > .5 ) { float c = smoothstep( .1, .34, nB * .8 + nA * .35 + .05 ); vec4 r = texture( tRock, xz / 23. ); float cr = 1. - smoothstep( .02, .07, abs( r.r - .52 ) ); alb = mix( alb, mix( vec3( .10, .17, .20 ), vec3( .55, .66, .70 ), cr * .7 ), c * .85 ); tRough = mix( tRough, .16, c ); det *= 1. - c; tSnow = 1. - c; }
  // rock: three sided projection, two scales, snow settles on its ledges
  float rkk = rk + nB * .12;
  if ( rkk > .12 ) {
    vec3 an = abs( tWn ); an = pow( an, vec3( 4. ) ); an /= an.x + an.y + an.z; float lo = log2( max( tDist * .0016 / ( 7.5 / 1024. ), 1. ) ), l2 = log2( max( tDist * .0016 / ( 61. / 1024. ), 1. ) );
    vec4 rx = textureLod( tRock, wp.zy / 7.5, lo ), rz = textureLod( tRock, wp.xy / 7.5, lo ), ry = textureLod( tRock, wp.xz / 7.5, lo ), bx = textureLod( tRock, wp.zy / 61., l2 ), bz = textureLod( tRock, wp.xy / 61., l2 );
    vec4 r = rx * an.x + rz * an.z + ry * an.y, b = ( bx * an.x + bz * ( an.z + an.y ) ); float hh = r.r * .5 + b.r * .7;
    float k = smoothstep( .30, .52, rkk + ( hh - .5 ) * .75 - ( tWn.y - .72 ) * .5 ); vec3 q = tWn; q += vec3( 0., rx.b, rx.g ) * an.x * - .55 + vec3( rz.g, rz.b, 0. ) * an.z * - .55 + vec3( ry.g, 0., ry.b ) * an.y * - .55 + ( vec3( 0., bx.b, bx.g ) * an.x + vec3( bz.g, bz.b, 0. ) * an.z ) * - .8; q = normalize( q );
    float ledge = smoothstep( .62, .86, q.y ) * smoothstep( 2., .7, st ); k *= 1. - ledge * .9; vec3 rc = mix( vec3( .072, .070, .070 ), vec3( .215, .200, .188 ), clamp( hh * 1.25 - .1 + r.a * .35, 0., 1. ) ); rc = mix( rc, vec3( .19, .135, .095 ), smoothstep( .1, .5, nC + b.a * .4 ) * .4 ); rc *= .45 + .75 * smoothstep( .12, .55, r.r );
    alb = mix( alb, rc, k ); tRough = mix( tRough, .86, k ); tNd = normalize( mix( normalize( tWn - vec3( det.x, 0., det.y ) ), q, k ) ); tSnow *= 1. - k;
  } else tNd = normalize( tWn - vec3( det.x, 0., det.y ) );
  // tracks in the snow
  { vec2 e = abs( xz - uTrN.yz ) * uTrN.x * 2.; float w = 1. - smoothstep( .88, .96, max( e.x, e.y ) ), px = 1. / 2048.;
    if ( w > 0. ) { vec2 q = xz * uTrN.x; vec2 t = texture( tTrN, q ).rg; vec2 a = textureLod( tTrN, q + vec2( px, 0. ), 0. ).rg - textureLod( tTrN, q - vec2( px, 0. ), 0. ).rg, b = textureLod( tTrN, q + vec2( 0., px ), 0. ).rg - textureLod( tTrN, q - vec2( 0., px ), 0. ).rg; vec2 g = vec2( - a.x * .34 + a.y * .13, - b.x * .34 + b.y * .13 ) / ( 2. * px / uTrN.x ); float f = w * ( 1. - smoothstep( 40., 90., tDist ) ); tNd = normalize( tNd - vec3( g.x, 0., g.y ) * f * .9 * tSnow ); alb *= mix( vec3( 1. ), vec3( .8, .87, .95 ), t.r * w * tSnow ); tSky *= 1. - t.r * .45 * w * tSnow; tRough = mix( tRough, .95, t.g * w ); }
    vec2 e2 = abs( xz - uTrF.yz ) * uTrF.x * 2.; float w2 = ( 1. - smoothstep( .88, .96, max( e2.x, e2.y ) ) ) * smoothstep( 25., 70., tDist ); if ( w2 > 0. ) { vec2 t = texture( tTrF, xz * uTrF.x ).rg; alb *= mix( vec3( 1. ), vec3( .80, .87, .95 ), t.r * w2 * tSnow ); } }
  // forest floor and forest seen from far away
  float tw = smoothstep( 260., 620., tDist ); tSunK = 1. - .55 * fo * tw; tSky *= 1. - .4 * fo; alb = mix( alb, alb * vec3( .90, .90, .88 ), fo * smoothstep( .1, .5, nA ) );
  if ( foF > 0. ) { vec3 fc = mix( vec3( .030, .045, .032 ), vec3( .10, .085, .06 ), smoothstep( .1, .45, nA ) ); alb = mix( alb, fc, foF * .86 ); tSnow *= 1. - foF * .8; tSunK *= 1. - .3 * foF; }
  diffuseColor.rgb = alb;
}
`;

const FRAG_AFTER = /* glsl */`
#if NUM_DIR_LIGHTS > 0
{
  float nl = dot( tNd, uSunDir ), wr = clamp( ( nl + .3 ) / 1.3, 0., 1. ) - clamp( nl, 0., 1. ); // light carried sideways through the snow
  reflectedLight.directDiffuse += uSunCol * slVis * wr * vec3( .42, .56, .78 ) * diffuseColor.rgb * tSnow * .16;
  if ( tDist < 75. && tSnow > .3 && slVis > .02 ) { vec3 V = normalize( cameraPosition - vSLWorld ), hv = normalize( V + uSunDir ); reflectedLight.directSpecular += uSunCol * slVis * tSparkle( vSLWorld.xz + vSLWorld.y * .37, tDist, tWn, hv ) * 3.4 * tSnow * ( 1. - smoothstep( 30., 75., tDist ) ); }
}
#endif
`;
