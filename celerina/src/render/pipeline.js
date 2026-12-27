// Frame pipeline: jittered HDR scene -> ambient occlusion -> temporal anti-aliasing and upscale -> particles -> motion blur
// / depth of field -> bloom, sun shafts, auto exposure -> filmic grade and screen effects -> sharpen to the canvas.
// The scene renders at w x h, everything after the temporal pass at ow x oh.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from './globals.js';
import { fsMaterial, fsPass, makeRT } from './fsq.js';
import { Shadows } from './shadows.js';
import { clamp, damp } from '../core/math.js';

const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uInvP; uniform float uRev;
vec3 viewAt( vec2 uv ) { float d = textureLod( tDepth, uv, 0. ).r; vec4 p = uInvP * vec4( uv * 2. - 1., uRev > .5 ? d : d * 2. - 1., 1. ); return p.xyz / p.w; }
float rawDepth( vec2 uv ) { return textureLod( tDepth, uv, 0. ).r; }
bool isSky( float d ) { return uRev > .5 ? d <= 1e-7 : d >= 0.9999999; }
`;

/** Sizes the scene can be drawn at, as a share of the finished picture. */
const STEPS = [0.5, 0.58, 0.67, 0.77, 0.88, 1];

export class Pipeline {
  constructor(canvas, opts = {}) {
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', reversedDepthBuffer: true, preserveDrawingBuffer: !!opts.preserve });
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false; renderer.sortObjects = true;
    renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 1);
    this.reversed = renderer.state.buffers.depth.getReversed();
    this.shadows = new Shadows(renderer);
    this.fxScene = new THREE.Scene(); this.fxScene.matrixWorldAutoUpdate = true;     // soft particles; materials read uDepth
    this.fxUniforms = { tDepth: { value: null }, uInvP: { value: new THREE.Matrix4() }, uRev: { value: this.reversed ? 1 : 0 } };
    this.scale = opts.scale || 0.77; this.minScale = 0.67; this.maxScale = 1; this.samples = opts.samples ?? 0; this.maxPixels = opts.maxPixels || 2.4e6; this.maxCanvas = 5.4e6; this.dynamic = opts.dynamic ?? true; this.aoOn = opts.ao ?? true; this.blurOn = false;
    this.w = this.h = this.ow = this.oh = 0; this.frame = 0; this._focusPrev = new THREE.Vector3(); this._proj = new THREE.Matrix4(); this._projI = new THREE.Matrix4();

    // tweakables, animated by gameplay
    this.fx = { drunk: 0, hurt: 0, frost: 0, desat: 0, flash: 0, vignette: 0.2, grain: 0.016, blur: 1, bloom: 0.09, rays: 1, exposure: 1, contrast: 1.0, saturation: 1.0, fade: 0, letterbox: 0, speed: 0, water: 0 };
    this.dof = { on: 0, focus: 6, range: 4, max: 9 }; this.taa = { rate: 1, react: 0.5 };
    this.focusPos = new THREE.Vector3(); this.focusR = 1.4;
    this._prevPV = new THREE.Matrix4(); this._pv = new THREE.Matrix4(); this._have = false; this._expT = 0;
    this._materials(); this._timer();
  }

  _materials() {
    const D = this.fxUniforms, px = { value: new THREE.Vector2() }; this.px = px;
    this.mAO = fsMaterial(/* glsl */`${DEPTH} varying vec2 vUv; uniform vec2 uPx; uniform float uProjY; uniform float uFr;
      // every lookup snaps to a full resolution texel centre, otherwise grazing planes pick up banding
      vec3 va( vec2 uv ) { vec2 f = uPx * .5; return viewAt( ( floor( uv / f ) + .5 ) * f ); }
      vec3 nrm( vec2 uv, vec3 p ) { vec2 e = uPx * .5; vec3 r = va( uv + vec2( e.x, 0. ) ), l = va( uv - vec2( e.x, 0. ) ), t = va( uv + vec2( 0., e.y ) ), b = va( uv - vec2( 0., e.y ) );
        vec3 dx = abs( r.z - p.z ) < abs( l.z - p.z ) ? r - p : p - l, dy = abs( t.z - p.z ) < abs( b.z - p.z ) ? t - p : p - b; return normalize( cross( dx, dy ) ); }
      void main() {
        vec2 uv0 = ( floor( gl_FragCoord.xy ) * 2. + .5 ) * uPx * .5; float dr = rawDepth( uv0 ); if ( isSky( dr ) ) { gl_FragColor = vec4( 1., 60000., 0., 1. ); return; }
        vec3 P = viewAt( uv0 ); float z = - P.z; if ( z > 420. ) { gl_FragColor = vec4( 1., z, 0., 1. ); return; }
        vec3 N = nrm( uv0, P ), V = normalize( - P ); P += N * ( 0.004 + z * 0.0012 );
        ivec2 c = ivec2( gl_FragCoord.xy ) & 3; float n1 = fract( float( ( ( c.x + c.y ) & 3 ) << 2 | ( c.x & 3 ) ) / 16. + uFr * .61803 ), n2 = fract( float( ( c.y - c.x ) & 3 ) / 4. + uFr * .3819 );
        float R = 1.1 + min( z * 0.035, 3.5 ), rs = R * uProjY / z; rs = min( rs, .22 ); float asp = uPx.x / uPx.y, vis = 0.;
        if ( rs < uPx.y * 1.5 ) { gl_FragColor = vec4( 1., z, 0., 1. ); return; }
        {
          float ph = n1 * 3.14159265; vec2 w = vec2( cos( ph ), sin( ph ) ); vec3 dV = vec3( w, 0. ), o = dV - dot( dV, V ) * V, ax = normalize( cross( dV, V ) ), pN = N - ax * dot( N, ax ); float pl = length( pN );
          float sg = sign( dot( o, pN ) ), cn = clamp( dot( pN, V ) / max( pl, 1e-4 ), 0., 1. ), n = sg * acos( cn );
          for ( int k = 0; k < 2; k ++ ) { float sd = k == 0 ? -1. : 1., lo = cos( n + sd * 1.5707963 ), hz = lo;
            for ( int i = 0; i < 6; i ++ ) { float t = ( float( i ) + n2 + .15 ) / 6.; t = t * t + .012; vec2 uv = uv0 + sd * w * vec2( asp, 1. ) * t * rs; vec3 q = va( uv ) - P; float l = length( q ), f = clamp( 1. - ( l - R * .55 ) / ( R * .45 ), 0., 1. ); hz = max( hz, mix( lo, dot( q / max( l, 1e-4 ), V ), f ) ); }
            float h = n + clamp( sd * acos( clamp( hz, -1., 1. ) ) - n, -1.5707963, 1.5707963 ); vis += pl * ( cn + 2. * h * sin( n ) - cos( 2. * h - n ) ) * .25; }
        }
        vis = clamp( vis, 0., 1. ); gl_FragColor = vec4( mix( vis, 1., smoothstep( 220., 420., z ) ), z, 0., 1. );
      }`, { ...D, uPx: { value: new THREE.Vector2() }, uProjY: { value: 1 }, uFr: { value: 0 } });
    this.mAOB = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx;
      void main() { vec2 c = textureLod( tA, vUv, 0. ).rg; float s = 0., w = 0.; for ( int y = -2; y < 2; y ++ ) for ( int x = -2; x < 2; x ++ ) { vec2 q = textureLod( tA, vUv + ( vec2( x, y ) + .5 ) * uPx, 0. ).rg; float k = max( 0., 1. - abs( q.g - c.g ) / ( .06 * c.g + .05 ) ) + 1e-4; s += q.r * k; w += k; } gl_FragColor = vec4( s / w, c.g, 0., 1. ); }`, { tA: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.mCompose = fsMaterial(/* glsl */`${DEPTH} varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tA; uniform vec2 uHPx; uniform float uAO;
      void main() {
        vec4 c = textureLod( tC, vUv, 0. ); float d = rawDepth( vUv );
        if ( ! isSky( d ) ) { float z = - viewAt( vUv ).z; vec2 g = vUv / uHPx - .5, f = fract( g ), b = ( floor( g ) + .5 ) * uHPx; float s = 0., w = 0.;
          for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( i & 1, i >> 1 ); vec2 q = textureLod( tA, b + o * uHPx, 0. ).rg; float k = mix( 1. - f.x, f.x, o.x ) * mix( 1. - f.y, f.y, o.y ) * ( max( 0., 1. - abs( q.g - z ) / ( .08 * z + .05 ) ) + 1e-3 ); s += q.r * k; w += k; }
          float ao = s / max( w, 1e-5 ); ao = mix( 1., ao, uAO ); vec3 lum = clamp( c.rgb * .8, 0., .85 ); vec3 mb = max( vec3( ao ), ( ( ao * ( 2.0404 * lum - .3324 ) + ( - 4.7951 * lum + .6417 ) ) * ao + ( 2.7552 * lum + .6903 ) ) * ao );
          c.rgb *= mix( vec3( 1. ), mb, clamp( c.a * 1.15, 0.12, 1. ) ); }
        gl_FragColor = vec4( min( max( c.rgb, 0. ), vec3( 6e4 ) ), 1. );
      }`, { ...D, tC: { value: null }, tA: { value: null }, uHPx: { value: new THREE.Vector2() }, uAO: { value: 1 } });
    this.mTAA = fsMaterial(/* glsl */`${DEPTH} varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tHist; uniform vec2 uRS; uniform vec2 uOS; uniform vec2 uJit; uniform mat4 uInvV; uniform mat4 uPrev; uniform vec4 uFocus; uniform vec3 uFocusD; uniform float uReset; uniform vec2 uKeep;
      vec3 enc( vec3 c ) { c = max( c, 0. ); c /= 1. + max( c.r, max( c.g, c.b ) ); return vec3( dot( c, vec3( .25, .5, .25 ) ), dot( c, vec3( .5, 0., -.5 ) ), dot( c, vec3( -.25, .5, -.25 ) ) ); }
      vec3 dec( vec3 y ) { vec3 c = max( vec3( y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z ), 0. ); return c / max( 1. - max( c.r, max( c.g, c.b ) ), 1e-3 ); }
      vec3 hist( vec2 uv ) { vec2 p = uv * uOS, c = floor( p - .5 ) + .5, f = p - c, w0 = f * ( -.5 + f * ( 1. - .5 * f ) ), w1 = 1. + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( .5 + f * ( 2. - 1.5 * f ) ), w3 = f * f * ( -.5 + .5 * f ), w12 = w1 + w2, o = w2 / w12, a = ( c - 1. ) / uOS, b = ( c + 2. ) / uOS, m = ( c + o ) / uOS;
        vec3 r = textureLod( tHist, vec2( m.x, a.y ), 0. ).rgb * w12.x * w0.y + textureLod( tHist, vec2( a.x, m.y ), 0. ).rgb * w0.x * w12.y + textureLod( tHist, m, 0. ).rgb * w12.x * w12.y + textureLod( tHist, vec2( b.x, m.y ), 0. ).rgb * w3.x * w12.y + textureLod( tHist, vec2( m.x, b.y ), 0. ).rgb * w12.x * w3.y;
        return max( r / ( w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y ), 0. ); }
      void main() {
        vec2 q = vUv * uRS + uJit; ivec2 c = ivec2( floor( q ) ), lim = ivec2( uRS ) - 1; vec3 sum = vec3( 0. ), sof = vec3( 0. ), m1 = vec3( 0. ), m2 = vec3( 0. ); float w = 0., ws = 0., near = uRev > .5 ? -1. : 2., far = uRev > .5 ? 2. : -1., best = 0.; ivec2 nc = c;
        for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { ivec2 s = clamp( c + ivec2( x, y ), ivec2( 0 ), lim ); vec3 e = enc( texelFetch( tC, s, 0 ).rgb ); vec2 d = vec2( c + ivec2( x, y ) ) + .5 - q; float k = exp( -2.6 * dot( d, d ) ), k2 = exp( -.95 * dot( d, d ) ); sum += e * k; w += k; sof += e * k2; ws += k2; best = max( best, k ); m1 += e; m2 += e * e; if ( ( x & 1 ) == ( y & 1 ) ) { float z = texelFetch( tDepth, s, 0 ).r; if ( uRev > .5 ? z > near : z < near ) { near = z; nc = s; } far = uRev > .5 ? min( far, z ) : max( far, z ); } }
        vec3 cur = sum / w, smo = sof / ws; float rim = uRev > .5 ? smoothstep( 1.03, 1.12, near / max( far, 1e-7 ) ) : smoothstep( 1.03, 1.12, ( 1. - near ) / max( 1. - far, 1e-7 ) ); m1 /= 9.; vec3 sd = sqrt( max( m2 / 9. - m1 * m1, 0. ) );
        vec2 nu = ( vec2( nc ) + .5 ) / uRS; vec4 vp = uInvP * vec4( nu * 2. - 1., uRev > .5 ? max( near, 1e-7 ) : near * 2. - 1., 1. ); vec3 wp = ( uInvV * vec4( vp.xyz / vp.w, 1. ) ).xyz; float fo = 1. - smoothstep( uFocus.w * .92, uFocus.w * 1.08, distance( wp, uFocus.xyz ) );
        vec4 pc = uPrev * vec4( wp - uFocusD * fo, 1. ); vec2 vel = ( nu - uJit / uRS ) - ( pc.xy / pc.w * .5 + .5 ), hu = vUv - vel; bool off = uReset > .5 || any( lessThan( hu, vec2( 0. ) ) ) || any( greaterThan( hu, vec2( 1. ) ) ) || pc.w <= 0.;
        if ( off ) { gl_FragColor = vec4( dec( mix( cur, smo, rim ) ), 1. ); return; }
        vec3 h = enc( hist( hu ) ); float px = length( vel * uOS ), g = mix( 1.35, .9, clamp( px * .04, 0., 1. ) ) ; vec3 dv = ( h - m1 ) / ( sd * g + .0015 ); float mx = max( abs( dv.x ), max( abs( dv.y ), abs( dv.z ) ) ); if ( mx > 1. ) h = m1 + ( h - m1 ) / mx; cur = mix( cur, smo, rim * max( fo, smoothstep( 1., 3., mx ) ) );
        float a = mix( .055, .13, clamp( px * .05, 0., 1. ) ) * mix( .25, 1.25, best ); a = max( a, fo * .1 ); a = 1. - pow( 1. - clamp( a, 0., .95 ), uKeep.x ); a = max( a, uKeep.y * smoothstep( 1.2, 3., mx ) * max( clamp( px * .3, 0., 1. ), fo ) ); // changed or moved: trust the new picture
        gl_FragColor = vec4( dec( mix( h, cur, clamp( a, 0., 1. ) ) ), 1. );
      }`, { ...D, tC: { value: null }, tHist: { value: null }, uRS: { value: new THREE.Vector2() }, uOS: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uInvV: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uFocus: { value: new THREE.Vector4() }, uFocusD: { value: new THREE.Vector3() }, uReset: { value: 1 }, uKeep: { value: new THREE.Vector2(1, 0) } });
    this.mCopy = fsMaterial('varying vec2 vUv; uniform sampler2D tC; void main() { gl_FragColor = vec4( textureLod( tC, vUv, 0. ).rgb, 1. ); }', { tC: { value: null } });
    this.mMB = fsMaterial(/* glsl */`${DEPTH} varying vec2 vUv; uniform sampler2D tC; uniform mat4 uInvV; uniform mat4 uPrev; uniform vec4 uFocus; uniform float uAmt; uniform vec2 uPx;
      void main() {
        vec2 mid = ( vUv - .5 ) * vec2( uPx.y / uPx.x, 1. ); float side = smoothstep( .16, .8, length( mid ) ); if ( side < .01 ) { gl_FragColor = vec4( textureLod( tC, vUv, 0. ).rgb, 1. ); return; } // where you look stays sharp
        vec3 v = viewAt( vUv ); vec3 w = ( uInvV * vec4( v, 1. ) ).xyz; vec4 p = uPrev * vec4( w, 1. ); vec2 q = p.xy / p.w * .5 + .5, vel = ( vUv - q ) * uAmt * side;
        float l = length( vel ); vel *= min( 1., .02 / max( l, 1e-5 ) ); float keep = smoothstep( uFocus.w, uFocus.w * 1.8, distance( w, uFocus.xyz ) ); vel *= keep;
        vec3 c = textureLod( tC, vUv, 0. ).rgb; if ( length( vel / uPx ) < 1. ) { gl_FragColor = vec4( c, 1. ); return; }
        float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5, k = 1.; float z0 = - v.z;
        for ( int i = 0; i < 6; i ++ ) { float t = ( float( i ) + j + .5 ) / 6. - .5; vec2 uv = vUv + vel * t; vec3 sv = viewAt( uv ); vec3 sw = ( uInvV * vec4( sv, 1. ) ).xyz; float ok = smoothstep( uFocus.w, uFocus.w * 1.6, distance( sw, uFocus.xyz ) ); c += textureLod( tC, uv, 0. ).rgb * ok; k += ok; }
        gl_FragColor = vec4( c / k, 1. );
      }`, { ...D, tC: { value: null }, uInvV: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uFocus: { value: new THREE.Vector4() }, uAmt: { value: 0.5 }, uPx: { value: new THREE.Vector2() } });
    this.mDof = fsMaterial(/* glsl */`${DEPTH} varying vec2 vUv; uniform sampler2D tC; uniform vec4 uDof; uniform vec2 uPx;
      float coc( float z ) { float c = ( z - uDof.x ) / ( z * .35 + uDof.y ); return clamp( c, -1., 1. ) * uDof.z; }
      void main() {
        float z0 = - viewAt( vUv ).z, c0 = abs( coc( z0 ) ); vec3 s = textureLod( tC, vUv, 0. ).rgb; float w = 1.;
        float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) * 6.2831;
        for ( int i = 0; i < 28; i ++ ) { float r = sqrt( ( float( i ) + .5 ) / 28. ), a = float( i ) * 2.39996 + j; vec2 o = vec2( cos( a ), sin( a ) ) * r * uDof.z * uDof.w; vec2 uv = vUv + o * uPx; float z = - viewAt( uv ).z, c = coc( z ), m = abs( c ); if ( z > z0 ) m = min( m, c0 * 1.4 ); float k = smoothstep( r * uDof.z - 1., r * uDof.z + .5, m ); vec3 q = textureLod( tC, uv, 0. ).rgb; k *= 1. + min( dot( q, vec3( .33 ) ), 6. ) * .25; s += q * k; w += k; }
        gl_FragColor = vec4( s / w, 1. );
      }`, { ...D, tC: { value: null }, uDof: { value: new THREE.Vector4(6, 2, 8, 1) }, uPx: { value: new THREE.Vector2() } });
    this.mDown = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; uniform float uFirst;
      vec3 s( float x, float y ) { return min( textureLod( tC, vUv + vec2( x, y ) * uPx, 0. ).rgb, vec3( 400. ) ); } float kw( vec3 c ) { return 1. / ( 1. + dot( c, vec3( .3, .6, .1 ) ) ); }
      void main() { vec3 r;
        if ( uFirst > .5 ) { vec3 a = s( -1., 1. ), b = s( 1., 1. ), c = s( -1., -1. ), d = s( 1., -1. ); float w0 = kw( a ), w1 = kw( b ), w2 = kw( c ), w3 = kw( d ); r = ( a * w0 + b * w1 + c * w2 + d * w3 ) / ( w0 + w1 + w2 + w3 ); }
        else { vec3 a = s( -2., 2. ), b = s( 0., 2. ), c = s( 2., 2. ), d = s( -2., 0. ), e = s( 0., 0. ), f = s( 2., 0. ), g = s( -2., -2. ), h = s( 0., -2. ), i = s( 2., -2. ), j = s( -1., 1. ), k = s( 1., 1. ), l = s( -1., -1. ), m = s( 1., -1. ); r = e * .125 + ( a + c + g + i ) * .03125 + ( b + d + f + h ) * .0625 + ( j + k + l + m ) * .125; }
        gl_FragColor = vec4( r, 1. ); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; uniform float uK;
      vec3 s( float x, float y ) { return textureLod( tC, vUv + vec2( x, y ) * uPx, 0. ).rgb; }
      void main() { vec3 r = s( 0., 0. ) * 4. + ( s( -1., 0. ) + s( 1., 0. ) + s( 0., 1. ) + s( 0., -1. ) ) * 2. + s( -1., -1. ) + s( 1., -1. ) + s( -1., 1. ) + s( 1., 1. ); gl_FragColor = vec4( r / 16. * uK, 1. ); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.mRayMask = fsMaterial(/* glsl */`${DEPTH} varying vec2 vUv; uniform sampler2D tC; uniform vec2 uSun; uniform float uAsp;
      void main() { float d = rawDepth( vUv ); vec3 c = isSky( d ) ? textureLod( tC, vUv, 0. ).rgb : vec3( 0. ); vec2 q = ( vUv - uSun ) * vec2( uAsp, 1. ); float g = exp( - dot( q, q ) * 7. ); gl_FragColor = vec4( min( c, vec3( 14. ) ) * g, 1. ); }`, { ...D, tC: { value: null }, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1.7 } });
    this.mRay = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uSun; uniform float uLen;
      void main() { vec2 d = ( uSun - vUv ) * uLen / 8.; vec2 uv = vUv; vec3 s = vec3( 0. ); float k = 1., w = 0.; for ( int i = 0; i < 8; i ++ ) { s += textureLod( tC, uv, 0. ).rgb * k; w += k; k *= .93; uv += d; } gl_FragColor = vec4( s / w, 1. ); }`, { tC: { value: null }, uSun: { value: new THREE.Vector2() }, uLen: { value: 0.5 } });
    this.mExp = fsMaterial(/* glsl */`uniform sampler2D tC; uniform sampler2D tP; uniform float uDt; uniform float uReset; uniform vec4 uLim;
      void main() { float s = 0., w = 0.; for ( int y = 0; y < 9; y ++ ) for ( int x = 0; x < 16; x ++ ) { vec2 uv = ( vec2( x, y ) + .5 ) / vec2( 16., 9. ); float k = mix( .45, 1., exp( - dot( uv - vec2( .5, .45 ), uv - vec2( .5, .45 ) ) * 6. ) ); s += log( max( dot( textureLod( tC, uv, 0. ).rgb, vec3( .2126, .7152, .0722 ) ), 1e-4 ) ) * k; w += k; }
        float L = exp( s / w ), t = clamp( uLim.z / pow( L, uLim.w ), uLim.x, uLim.y ), p = texelFetch( tP, ivec2( 0 ), 0 ).r; float sp = t > p ? .9 : 2.2; float e = uReset > .5 ? t : p * pow( t / max( p, 1e-4 ), 1. - exp( - uDt * sp ) ); gl_FragColor = vec4( e, L, 0., 1. ); }`, { tC: { value: null }, tP: { value: null }, uDt: { value: 0.016 }, uReset: { value: 1 }, uLim: { value: new THREE.Vector4(0.42, 9, 1.06, 0.5) } });

    this.mFinal = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tB; uniform sampler2D tR; uniform sampler2D tE; uniform float uTime; uniform vec2 uPx;
      uniform vec4 uA; uniform vec4 uB; uniform vec4 uC; uniform vec4 uD; uniform vec3 uTint;   // uA drunk hurt frost desat, uB flash vignette grain bloom, uC rays exposure contrast saturation, uD fade letterbox speed water
      float h12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( h12( i ), h12( i + vec2( 1., 0. ) ), f.x ), mix( h12( i + vec2( 0., 1. ) ), h12( i + vec2( 1. ) ), f.x ), f.y ); }
      vec3 agx( vec3 v ) {
        const mat3 M = mat3( .842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104 );
        v = clamp( log2( max( M * v, 1e-10 ) ), -12.47393, 4.026069 ); v = ( v + 12.47393 ) / 16.5; vec3 x2 = v * v, x4 = x2 * x2;
        return 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + .4298 * x2 + .1191 * v - .00232; }
      vec3 agxOut( vec3 v ) { const mat3 M = mat3( 1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116 ); return clamp( M * v, 0., 1. ); }
      vec3 hdr( vec2 uv ) { return textureLod( tC, uv, 0. ).rgb; }
      void main() {
        vec2 uv = vUv, ctr = uv - .5; float dr = uA.x;
        if ( dr > .001 ) { uv += vec2( sin( uv.y * 7. + uTime * 1.3 ), cos( uv.x * 6. + uTime * 1.1 ) ) * .011 * dr; uv = .5 + ( uv - .5 ) * ( 1. - .035 * dr * ( 1. + sin( uTime * .9 ) ) ); }
        if ( uD.w > .001 ) uv += ( vec2( vn( uv * 18. + uTime * .6 ), vn( uv * 18. + 9. - uTime * .5 ) ) - .5 ) * .02 * uD.w;
        float fr = 0.; if ( uA.z > .001 ) { float e = length( ctr * vec2( 1.15, 1.35 ) ); float n = vn( uv * vec2( 34., 20. ) ) * .5 + vn( uv * vec2( 90., 52. ) ) * .3 + vn( uv * vec2( 220., 130. ) ) * .2; fr = smoothstep( .98 - uA.z * .55, 1.12 - uA.z * .3, e + ( n - .5 ) * .38 ); uv += ( vec2( vn( uv * 60. ), vn( uv * 60. + 4. ) ) - .5 ) * .03 * fr; }
        float ca = .0002 + .006 * dr + .002 * uA.y + .0003 * uD.z; vec2 o = ctr * dot( ctr, ctr ) * ca * 8.;
        vec3 c = vec3( hdr( uv + o ).r, hdr( uv ).g, hdr( uv - o ).b );
        if ( dr > .05 ) { vec2 g = vec2( sin( uTime * .8 ), cos( uTime * .63 ) ) * .016 * dr; c = mix( c, hdr( uv + g ), .38 * min( dr * 1.4, 1. ) ); }
        vec3 bl = textureLod( tB, uv, 0. ).rgb * .235; c = mix( c, bl, uB.w * ( 1. + dr * 2.5 ) ) + textureLod( tR, uv, 0. ).rgb * uC.x;
        c = mix( c, vec3( .55, .62, .72 ) * ( .35 + bl ), fr * .55 );
        float ex = texelFetch( tE, ivec2( 0 ), 0 ).r * uC.y; c *= ex; c += uB.x;
        c *= uTint;
        vec3 v = agx( c ); float l = dot( v, vec3( .2126, .7152, .0722 ) );
        v = pow( max( v, 0. ), vec3( 1.06 * uC.z ) ) * 1.05; v = min( v, 1. ); v = mix( v, v * v * ( 3. - 2. * v ), .42 ); l = dot( v, vec3( .2126, .7152, .0722 ) );
        v = max( vec3( 0. ), l + ( v - l ) * ( 1.2 * uC.w ) * ( 1. - uA.w ) );
        v += ( vec3( -.006, .001, .014 ) * ( 1. - smoothstep( 0., .45, l ) ) + vec3( .004, .001, -.002 ) * smoothstep( .45, 1., l ) ) * ( 1. - uA.w );
        v = agxOut( v );
        float vg = dot( ctr * vec2( 1.05, 1.2 ), ctr * vec2( 1.05, 1.2 ) ); v *= 1. - uB.y * smoothstep( .1, .75, vg );
        v = mix( v, v * vec3( .75, .1, .08 ) + vec3( .12, 0., 0. ), uA.y * smoothstep( .05, .5, vg ) );
        v += ( h12( gl_FragCoord.xy + fract( uTime ) * 911. ) - .5 ) * uB.z * ( 1. - .6 * l );
        v *= 1. - uD.x; v *= step( uD.y, vUv.y ) * step( uD.y, 1. - vUv.y );
        gl_FragColor = vec4( v, 1. );
      }`, { tC: { value: null }, tB: { value: null }, tR: { value: null }, tE: { value: null }, uTime: U.uTime, uPx: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector4() }, uD: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(0.955, 1.0, 1.085) } });
    this.mOut = fsMaterial(/* glsl */`varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; uniform float uUp; uniform float uSharp;
      vec3 cr( vec2 uv ) { vec2 sz = 1. / uPx, p = uv * sz, c = floor( p - .5 ) + .5, f = p - c, w0 = f * ( -.5 + f * ( 1. - .5 * f ) ), w1 = 1. + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( .5 + f * ( 2. - 1.5 * f ) ), w3 = f * f * ( -.5 + .5 * f ), w12 = w1 + w2, o = w2 / w12, a = ( c - 1. ) * uPx, b = ( c + 2. ) * uPx, m = ( c + o ) * uPx;
        vec3 r = textureLod( tC, vec2( m.x, a.y ), 0. ).rgb * w12.x * w0.y + textureLod( tC, vec2( a.x, m.y ), 0. ).rgb * w0.x * w12.y + textureLod( tC, m, 0. ).rgb * w12.x * w12.y + textureLod( tC, vec2( b.x, m.y ), 0. ).rgb * w3.x * w12.y + textureLod( tC, vec2( m.x, b.y ), 0. ).rgb * w12.x * w3.y;
        return r / ( w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y ); }
      void main() {
        vec3 e = uUp > .5 ? cr( vUv ) : textureLod( tC, vUv, 0. ).rgb; vec3 b = textureLod( tC, vUv + vec2( 0., uPx.y ), 0. ).rgb, d = textureLod( tC, vUv - vec2( uPx.x, 0. ), 0. ).rgb, f = textureLod( tC, vUv + vec2( uPx.x, 0. ), 0. ).rgb, h = textureLod( tC, vUv - vec2( 0., uPx.y ), 0. ).rgb;
        vec3 mn = min( min( b, d ), min( f, h ) ), mx = max( max( b, d ), max( f, h ) ); vec3 hn = mn / ( 4. * mx + 1e-4 ), hx = ( 1. - mx ) / ( 4. * mn - 4. + 1e-4 ); vec3 lb = max( - hn, hx ); float lobe = max( -.1875, min( max( lb.r, max( lb.g, lb.b ) ), 0. ) ) * uSharp;
        gl_FragColor = vec4( clamp( ( lobe * ( b + d + f + h ) + e ) / ( 4. * lobe + 1. ), 0., 1. ), 1. );
      }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uUp: { value: 0 }, uSharp: { value: 0.75 } });
    this.expA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); this.expB = this.expA.clone(); this.expReset = 1;
    const black = this.black = makeRT(1, 1); this.renderer.setRenderTarget(black); this.renderer.clear();
  }

  // ---- gpu timing --------------------------------------------------------------------------------------------
  _timer() {
    const gl = this.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.gpuMs = 0; this._q = []; this._ext = ext;
    this._tBegin = () => { if (!ext || this._q.length > 4 || this._cur) return; this._cur = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, this._cur); };
    this._tEnd = () => { if (this._cur) { gl.endQuery(ext.TIME_ELAPSED_EXT); this._q.push(this._cur); this._cur = null; }
      while (this._q.length && gl.getQueryParameter(this._q[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this._q.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; this.gpuMs = this.gpuMs ? this.gpuMs * 0.92 + ms * 0.08 : ms; } gl.deleteQuery(q); } };
  }

  /** cw x ch: the canvas, as fine as the screen. ow x oh: the finished picture, capped by maxPixels. w x h: what the scene is drawn at. */
  resize(cssW, cssH, dpr = 1) {
    const W = cssW * dpr, H = cssH * dpr, kc = Math.min(1, Math.sqrt(this.maxCanvas / (W * H))), k = Math.min(kc, Math.sqrt(this.maxPixels / (W * H))), even = (v, lo) => Math.max(lo, Math.round(v / 2) * 2), cw = even(W * kc, 64), ch = even(H * kc, 64), ow = even(W * k, 64), oh = even(H * k, 64), w = even(ow * this.scale, 48), h = even(oh * this.scale, 48); this._css = [cssW, cssH, dpr];
    if (cw !== this.cw || ch !== this.ch) { this.cw = cw; this.ch = ch; this.renderer.setSize(cw, ch, false); }
    U.uMip.value = clamp(Math.log2(w / ow) - 0.3, -1.2, 0);
    if (ow !== this.ow || oh !== this.oh) {
      this.ow = ow; this.oh = oh; for (const t of [this.histA, this.histB, ...(this.post || []), this.ldr, this.rayA, this.rayB, ...(this.bloom || [])]) t?.dispose();
      this.histA = makeRT(ow, oh); this.histB = makeRT(ow, oh); this.post = [makeRT(ow, oh), makeRT(ow, oh)]; this.ldr = makeRT(ow, oh, { type: THREE.UnsignedByteType }); this.rayA = makeRT(ow >> 2, oh >> 2); this.rayB = makeRT(ow >> 2, oh >> 2);
      this.bloom = []; let bw = ow >> 1, bh = oh >> 1; for (let i = 0; i < 6; i++) { this.bloom.push(makeRT(Math.max(2, bw), Math.max(2, bh))); bw >>= 1; bh >>= 1; } this._have = false;
    }
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; for (const t of [this.main, this.hdr, this.ao, this.aoB]) t?.dispose();
    this.main = makeRT(w, h, { samples: this.samples, depthBuffer: true, minFilter: THREE.LinearFilter }); const d = this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); d.format = THREE.DepthFormat; d.minFilter = d.magFilter = THREE.NearestFilter;
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.hdr = makeRT(w, h, near); this.ao = makeRT(w >> 1, h >> 1, near); this.aoB = makeRT(w >> 1, h >> 1, near); this.fxUniforms.tDepth.value = d;
    const ph = clamp(Math.ceil(8 * (ow / w) ** 2), 8, 32), hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }; this._jit = Array.from({ length: ph }, (_, i) => [hal(i + 1, 2) - 0.5, hal(i + 1, 3) - 0.5]);
  }

  /** Call when the camera cuts, so motion blur and exposure do not smear across the cut. */
  cut(resetExposure = true) { this._have = false; if (resetExposure) this.expReset = 1; this.shadows.force = true; }

  render(scene, camera, dt) {
    const r = this.renderer, f = this.fx; r.info.reset(); this._tBegin(); this.frame++;
    camera.updateMatrixWorld();
    // the reversed flag is normally set lazily inside render(); the projection must be right before we use it
    if (this.reversed && camera.reversedDepth !== true) { camera._reversedDepth = true; camera.updateProjectionMatrix(); }
    U.uRes.value.set(this.w, this.h, 1 / this.w, 1 / this.h); U.uFrame.value = this.frame % 64;
    this._pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this._proj.copy(camera.projectionMatrix); this._projI.copy(camera.projectionMatrixInverse);
    const jt = this._jit[this.frame % this._jit.length], P = camera.projectionMatrix.elements; P[8] -= 2 * jt[0] / this.w; P[9] -= 2 * jt[1] / this.h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    G.sky?.atmo.updateAerial(camera, this.reversed);
    this.shadows.arm(this.focusPos);
    r.setRenderTarget(this.main); r.clear(true, true, false); r.render(scene, camera);
    const D = this.fxUniforms; D.uInvP.value.copy(camera.projectionMatrixInverse);

    const ao = this.mAO.uniforms; ao.uPx.value.set(2 / this.w, 2 / this.h); ao.uProjY.value = camera.projectionMatrix.elements[5] * 0.5; ao.uFr.value = this.frame % 64;
    if (this.aoOn) { fsPass(r, this.mAO, this.ao); this.mAOB.uniforms.tA.value = this.ao.texture; this.mAOB.uniforms.uPx.value.set(2 / this.w, 2 / this.h); fsPass(r, this.mAOB, this.aoB); }
    const co = this.mCompose.uniforms; co.tC.value = this.main.texture; co.tA.value = this.aoB.texture; co.uHPx.value.set(1 / (this.w >> 1), 1 / (this.h >> 1)); co.uAO.value = this.aoOn ? 1 : 0; fsPass(r, this.mCompose, this.hdr);

    const t = this.mTAA.uniforms, jumped = this._focusPrev.distanceToSquared(this.focusPos) > 25; t.tC.value = this.hdr.texture; t.tHist.value = this.histA.texture; t.uRS.value.set(this.w, this.h); t.uOS.value.set(this.ow, this.oh); t.uJit.value.set(jt[0], jt[1]); t.uInvV.value.copy(camera.matrixWorld); t.uPrev.value.copy(this._prevPV); t.uFocus.value.set(this.focusPos.x, this.focusPos.y, this.focusPos.z, this.focusR); t.uFocusD.value.copy(this.focusPos).sub(this._focusPrev); if (jumped) t.uFocusD.value.set(0, 0, 0); t.uReset.value = this._have ? 0 : 1; t.uKeep.value.set(this.taa.rate ? clamp((G.rawDt || 0.016) * 60, 1, 3.5) : 1, this.taa.react); this._focusPrev.copy(this.focusPos);
    fsPass(r, this.mTAA, this.histB); { const q = this.histA; this.histA = this.histB; this.histB = q; }
    camera.projectionMatrix.copy(this._proj); camera.projectionMatrixInverse.copy(this._projI);

    let src = this.histA, dst = this.post[0]; const swap = () => { src = dst; dst = src === this.post[0] ? this.post[1] : this.post[0]; };
    if (this.fxScene.children.length) { const m = this.mCopy.uniforms; m.tC.value = src.texture; fsPass(r, this.mCopy, dst); swap(); U.uRes.value.set(this.ow, this.oh, 1 / this.ow, 1 / this.oh); r.setRenderTarget(src); r.render(this.fxScene, camera); }
    const amt = clamp(0.34 * f.blur * (1 / 60) / Math.max(dt, 1 / 240), 0, 0.8), moved = this._moved(camera) * amt * this.oh; // longest streak in pixels, near the edge
    if (this._have && f.blur > 0.01 && this.blurOn !== false && dt > 0 && moved > 1.2) { const m = this.mMB.uniforms; m.tC.value = src.texture; m.uInvV.value.copy(camera.matrixWorld); m.uPrev.value.copy(this._prevPV); m.uFocus.value.set(this.focusPos.x, this.focusPos.y, this.focusPos.z, this.focusR); m.uAmt.value = amt; m.uPx.value.set(1 / this.ow, 1 / this.oh); fsPass(r, this.mMB, dst); swap(); }
    this._prevPV.copy(this._pv); this._have = true;
    if (this.dof.on > 0.01) { const m = this.mDof.uniforms; m.tC.value = src.texture; m.uDof.value.set(this.dof.focus, this.dof.range, this.dof.max * this.dof.on * this.oh / 1080, 1); m.uPx.value.set(1 / this.ow, 1 / this.oh); fsPass(r, this.mDof, dst); swap(); }

    // bloom
    const B = this.bloom, dn = this.mDown.uniforms, up = this.mUp.uniforms; let pt = src.texture, pw = this.ow, ph = this.oh;
    for (let i = 0; i < B.length; i++) { dn.tC.value = pt; dn.uPx.value.set(1 / pw, 1 / ph); dn.uFirst.value = i === 0 ? 1 : 0; fsPass(r, this.mDown, B[i]); pt = B[i].texture; pw = B[i].width; ph = B[i].height; }
    const e = this.mExp.uniforms; e.tC.value = B[4].texture; e.tP.value = this.expA.texture; e.uDt.value = Math.min(G.rawDt, 0.1); e.uReset.value = this.expReset; fsPass(r, this.mExp, this.expB); { const t = this.expA; this.expA = this.expB; this.expB = t; } this.expReset = 0;
    for (let i = B.length - 1; i > 0; i--) { up.tC.value = B[i].texture; up.uPx.value.set(1 / B[i].width, 1 / B[i].height); up.uK.value = 0.86; fsPass(r, this.mUp, B[i - 1]); }

    // sun shafts
    let rays = this.black.texture, rk = 0; _s.copy(U.uSunDir.value).multiplyScalar(1e4).add(camera.position).project(camera); const front = _d.copy(U.uSunDir.value).dot(camera.getWorldDirection(_e)) > 0.1;
    const edge = 1 - clamp((Math.max(Math.abs(_s.x), Math.abs(_s.y)) - 1) / 0.6, 0, 1);
    if (f.rays > 0.01 && front && edge > 0.01 && U.uAtmosOn.value) {
      const sx = _s.x * 0.5 + 0.5, sy = _s.y * 0.5 + 0.5, m = this.mRayMask.uniforms, q = this.mRay.uniforms; m.tC.value = src.texture; m.uSun.value.set(sx, sy); m.uAsp.value = this.w / this.h; fsPass(r, this.mRayMask, this.rayA);
      q.uSun.value.set(sx, sy); q.tC.value = this.rayA.texture; q.uLen.value = 0.75; fsPass(r, this.mRay, this.rayB); q.tC.value = this.rayB.texture; q.uLen.value = 0.12; fsPass(r, this.mRay, this.rayA); rays = this.rayA.texture; rk = 0.16 * f.rays * edge;
    }
    const n = this.mFinal.uniforms; n.tC.value = src.texture; n.tB.value = B[0].texture; n.tR.value = rays; n.tE.value = this.expA.texture; n.uPx.value.set(1 / this.ow, 1 / this.oh);
    n.uA.value.set(f.drunk, f.hurt, f.frost, f.desat); n.uB.value.set(f.flash, f.vignette, f.grain, f.bloom); n.uC.value.set(rk, f.exposure, f.contrast, f.saturation); n.uD.value.set(f.fade, f.letterbox, f.speed, f.water);
    fsPass(r, this.mFinal, this.ldr);
    const o = this.mOut.uniforms; o.tC.value = this.ldr.texture; o.uPx.value.set(1 / this.ow, 1 / this.oh); o.uUp.value = this.cw === this.ow && this.ch === this.oh ? 0 : 1; o.uSharp.value = this.scale < 0.8 ? 1 : 0.85; fsPass(r, this.mOut, null);
    this._tEnd();
  }

  /** Uncapped render benchmark: average ms per frame including GPU time. */
  bench(scene, camera, n = 40) { const gl = this.renderer.getContext(), b = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); this.renderer.setRenderTarget(null); sync(); const t = performance.now(); for (let i = 0; i < n; i++) this.render(scene, camera, 1 / 60); sync(); return (performance.now() - t) / n; }

  /** How far the edge of the picture moved since the last frame, as a share of its height. */
  _moved(camera) {
    const e = camera.matrixWorld.elements, p = this._camWas || (this._camWas = new Float64Array(16)), dp = Math.hypot(e[12] - p[12], e[13] - p[13], e[14] - p[14]), da = Math.hypot(e[8] - p[8], e[9] - p[9], e[10] - p[10]) + Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]), t = 2 * Math.tan(camera.fov * Math.PI / 360);
    p.set(e); return (da + dp / 5) / t;
  }

  /**
   * Keeps the game smooth by drawing the scene smaller, but only while that helps: never below minScale, and never because something
   * else on the computer is slow. Call once per frame with the time since the last frame in ms.
   */
  adapt(ms, target = 16.9) {
    if (!this.dynamic || !this._css) return; this._avg = this._avg ? this._avg * 0.95 + ms * 0.05 : ms; this._ad = (this._ad || 0) + 1; if (this._ad < 50) return; this._ad = 0;
    const S = STEPS.filter((v) => v >= this.minScale - 0.01 && v <= this.maxScale + 0.01); let i = 0; for (let k = 1; k < S.length; k++) if (Math.abs(S[k] - this.scale) < Math.abs(S[i] - this.scale)) i = k; let n = i; const late = this._avg > target * 1.12, gpu = this.gpuMs, up = S[i + 1] ? 0.3 + 0.7 * (S[i + 1] / S[i]) ** 2 : 9;
    if (gpu) { if (late && gpu > target * 0.8) n = i - 1; else if (gpu * up < target * 0.8) n = i + 1; } // the graphics chip says itself how busy it is
    else { // without that: try, look whether it helped, and leave it alone for a while if not
      const T = this._try; this._rest = Math.max(0, (this._rest || 0) - 1);
      if (T) { this._try = null; const good = T.d < 0 ? this._avg < T.was * 0.93 : !late; if (!good) { n = i - T.d; this._back = Math.min(40, (this._back || 4) * 2); this._rest = this._back; } else this._back = 4; }
      else if (!this._rest) { if (late && i > 0) { n = i - 1; this._try = { d: -1, was: this._avg }; } else if (!late && S[i + 1]) { n = i + 1; this._try = { d: 1, was: this._avg }; } }
    }
    n = clamp(n, 0, S.length - 1); if (S[n] !== this.scale) { this.scale = S[n]; this.resize(...this._css); }
  }
}
const _s = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
