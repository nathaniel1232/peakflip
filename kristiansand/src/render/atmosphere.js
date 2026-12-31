// Physically based atmosphere (after Hillaire 2020): transmittance, multiple scattering and sky view tables,
// plus a camera-aligned aerial perspective atlas that every material samples through globals.js.
import * as THREE from 'three';
import { U } from './globals.js';
import { fsMaterial, fsPass, makeRT } from './fsq.js';

const RAY = [5.802e-3, 13.558e-3, 33.1e-3], OZO = [0.65e-3, 1.881e-3, 0.085e-3];
const RG = 6360, RT = 6460;
export const ALT0 = 0.01;              // sea level in km
export const WORLD_SCALE = 1;          // world metres per real metre

export const ATMO_GLSL = /* glsl */`
#define ATM_RG 6360.0
#define ATM_RT 6460.0
uniform vec2 uMie;              // scattering, extinction per km at sea level
const vec3 ATM_RAY = vec3( 5.802e-3, 13.558e-3, 33.1e-3 );
const vec3 ATM_OZO = vec3( 0.65e-3, 1.881e-3, 0.085e-3 );
void atmMedium( float h, out vec3 sR, out float sM, out vec3 ext ) {
	float dR = exp( - h / 8.0 ), dM = exp( - h / 1.2 ), dO = max( 0., 1. - abs( h - 25. ) / 15. );
	sR = ATM_RAY * dR; sM = uMie.x * dM; ext = sR + uMie.y * dM + ATM_OZO * dO;
}
float atmTop( float r, float mu ) { return max( 0., - r * mu + sqrt( max( 0., r * r * ( mu * mu - 1. ) + ATM_RT * ATM_RT ) ) ); }
float atmGround( float r, float mu ) { float d = r * r * ( mu * mu - 1. ) + ATM_RG * ATM_RG; return ( d < 0. || mu > 0. ) ? - 1. : - r * mu - sqrt( d ); }
vec2 atmTUV( float r, float mu ) {
	const float H = 1132.254; // sqrt( RT^2 - RG^2 )
	float rho = sqrt( max( 0., r * r - ATM_RG * ATM_RG ) ), d = atmTop( r, mu ), dMin = ATM_RT - r, dMax = rho + H;
	return vec2( ( d - dMin ) / ( dMax - dMin ), rho / H );
}
float atmRayPhase( float c ) { return 0.0596831 * ( 1. + c * c ); }
float atmMiePhase( float c ) { const float g = 0.78; float k = 0.1193662 * ( 1. - g * g ) / ( 2. + g * g ); return k * ( 1. + c * c ) / pow( max( 1e-4, 1. + g * g - 2. * g * c ), 1.5 ); }
`;
const LUTS = /* glsl */`
uniform sampler2D uTLUT; uniform sampler2D uMLUT;
vec3 atmSunT( float r, float mu ) {
	vec3 t = texture( uTLUT, atmTUV( r, mu ) ).rgb;
	float hor = - sqrt( max( 0., 1. - ( ATM_RG / r ) * ( ATM_RG / r ) ) );
	return t * smoothstep( hor - 0.006, hor + 0.006, mu );
}
vec3 atmMS( float r, float mu ) { return texture( uMLUT, vec2( clamp( mu * 0.5 + 0.5, 0.016, 0.984 ), clamp( ( r - ATM_RG ) / 100., 0.016, 0.984 ) ) ).rgb; }
`;

export class Atmosphere {
  constructor(renderer) {
    this.renderer = renderer;
    this.mie = new THREE.Vector2(2.4e-3, 2.8e-3);
    const uMie = { value: this.mie };
    this.tRT = makeRT(256, 64); this.mRT = makeRT(32, 32);
    this.sunSky = makeRT(256, 144, { wrapS: THREE.RepeatWrapping }); this.moonSky = makeRT(96, 64, { wrapS: THREE.RepeatWrapping });
    this.apRT = makeRT(1024, 32);
    this.ambRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.sunE = new THREE.Color(4.5, 4.45, 4.35);          // sun irradiance above the atmosphere (game units)
    this.moonE = new THREE.Color(0.075, 0.1, 0.15);        // deliberately brighter than reality
    this.sunDir = new THREE.Vector3(0, 1, 0); this.moonDir = new THREE.Vector3(0, -1, 0);
    this.fog = new THREE.Vector4(0, 0, 0.01, 0);           // valley density 1/m, base height, falloff 1/m, uniform density 1/m
    this.overcast = { value: 0 };                          // 0 clear .. 1 closed cloud cover
    this.overCol = { value: new THREE.Color(0.5, 0.55, 0.62) }; // overcast sky radiance
    this.fogAmb = { value: new THREE.Color(0.1, 0.12, 0.16) };

    this.mT = fsMaterial(/* glsl */`${ATMO_GLSL} varying vec2 vUv;
      void main() {
        const float H = 1132.254; float rho = H * vUv.y, r = sqrt( rho * rho + ATM_RG * ATM_RG ), dMin = ATM_RT - r, dMax = rho + H;
        float d = dMin + vUv.x * ( dMax - dMin ), mu = d == 0. ? 1. : clamp( ( H * H - rho * rho - d * d ) / ( 2. * r * d ), -1., 1. );
        vec3 od = vec3( 0. ); const int N = 48; float dt = d / float( N );
        for ( int i = 0; i < N; i ++ ) { float t = ( float( i ) + 0.5 ) * dt, h = sqrt( r * r + t * t + 2. * r * mu * t ) - ATM_RG; vec3 sR, e; float sM; atmMedium( h, sR, sM, e ); od += e * dt; }
        gl_FragColor = vec4( exp( - od ), 1. );
      }`, { uMie });

    this.mM = fsMaterial(/* glsl */`${ATMO_GLSL} ${LUTS} varying vec2 vUv;
      void main() {
        float muS = vUv.x * 2. - 1., r = ATM_RG + max( 0.02, vUv.y * 100. ); vec3 sun = vec3( sqrt( max( 0., 1. - muS * muS ) ), muS, 0. );
        vec3 lum = vec3( 0. ), fms = vec3( 0. );
        for ( int i = 0; i < 8; i ++ ) for ( int j = 0; j < 8; j ++ ) {
          float th = 6.2831853 * ( float( i ) + 0.5 ) / 8., cp = 1. - 2. * ( float( j ) + 0.5 ) / 8., sp = sqrt( 1. - cp * cp );
          vec3 rd = vec3( cos( th ) * sp, cp, sin( th ) * sp );
          float g = atmGround( r, rd.y ), tm = g > 0. ? g : atmTop( r, rd.y ), c = dot( rd, sun ), pM = atmMiePhase( c ), pR = atmRayPhase( c );
          vec3 L = vec3( 0. ), F = vec3( 0. ), T = vec3( 1. ); float t = 0.;
          for ( int k = 0; k < 20; k ++ ) {
            float nt = ( float( k ) + 0.3 ) / 20. * tm, dt = nt - t; t = nt;
            vec3 p = vec3( 0., r, 0. ) + rd * t; float pr = length( p ); vec3 sR, e; float sM; atmMedium( pr - ATM_RG, sR, sM, e );
            vec3 sT = exp( - dt * e ), s = sR + sM; F += T * ( s - s * sT ) / e;
            vec3 ins = ( sR * pR + sM * pM ) * atmSunT( pr, dot( p, sun ) / pr ); L += T * ( ins - ins * sT ) / e; T *= sT;
          }
          if ( g > 0. ) { vec3 hp = vec3( 0., r, 0. ) + rd * g; L += T * 0.45 * 0.3183 * max( 0., dot( normalize( hp ), sun ) ) * atmSunT( ATM_RG + 0.01, dot( normalize( hp ), sun ) ); }
          fms += F / 64.; lum += L / 64.;
        }
        gl_FragColor = vec4( lum / ( 1. - min( fms, vec3( 0.95 ) ) ), 1. );
      }`, { uMie, uTLUT: { value: this.tRT.texture }, uMLUT: { value: null } });

    this.mS = fsMaterial(/* glsl */`${ATMO_GLSL} ${LUTS} varying vec2 vUv; uniform float uAlt; uniform float uMuS;
      void main() {
        float r = ATM_RG + uAlt, az = ( vUv.x - 0.5 ) * 6.2831853, a = vUv.y * 2. - 1., adj = sign( a ) * a * a;
        float hor = acos( clamp( sqrt( r * r - ATM_RG * ATM_RG ) / r, -1., 1. ) ) - 1.5707963, alt = clamp( adj * 1.5707963 + hor, -1.5707, 1.5707 );
        vec3 rd = vec3( cos( alt ) * sin( az ), sin( alt ), cos( alt ) * cos( az ) ), sun = vec3( 0., uMuS, sqrt( max( 0., 1. - uMuS * uMuS ) ) );
        float g = atmGround( r, rd.y ), tm = g > 0. ? g : atmTop( r, rd.y ), c = dot( rd, sun ), pM = atmMiePhase( c ), pR = atmRayPhase( c );
        vec3 L = vec3( 0. ), T = vec3( 1. ); float t = 0.;
        for ( int k = 0; k < 36; k ++ ) {
          float f = ( float( k ) + 0.3 ) / 36., nt = f * f * tm, dt = nt - t; t = nt;
          vec3 p = vec3( 0., r, 0. ) + rd * t; float pr = length( p ), ms = dot( p, sun ) / pr; vec3 sR, e; float sM; atmMedium( pr - ATM_RG, sR, sM, e );
          vec3 sT = exp( - dt * e ), ins = ( sR * pR + sM * pM ) * atmSunT( pr, ms ) + ( sR + sM ) * atmMS( pr, ms );
          L += T * ( ins - ins * sT ) / e; T *= sT;
        }
        gl_FragColor = vec4( L, 1. );
      }`, { uMie, uTLUT: { value: this.tRT.texture }, uMLUT: { value: this.mRT.texture }, uAlt: { value: 2 }, uMuS: { value: 0.5 } });

    // lookups shared by the sky dome, clouds and reflections
    this.skyUniforms = {
      uSkyA: { value: this.sunSky.texture }, uSkyB: { value: this.moonSky.texture }, uSunE: { value: this.sunE }, uMoonE: { value: this.moonE },
      uSunD: { value: this.sunDir }, uMoonD: { value: this.moonDir }, uAlt: { value: 2 }, uOver: this.overcast, uOverCol: this.overCol,
    };
    this.mAmb = fsMaterial(/* glsl */`${SKY_LOOKUP}
      void main() {
        vec3 s = vec3( 0. );
        for ( int i = 0; i < 64; i ++ ) { float u = ( float( i ) + 0.5 ) / 64., ph = float( i ) * 2.3999632, y = sqrt( 1. - u ), q = sqrt( u ); s += skyRadiance( vec3( cos( ph ) * q, y, sin( ph ) * q ) ); }
        gl_FragColor = vec4( s / 64. * 3.14159265, 1. );
      }`, this.skyUniforms);

    this.mA = fsMaterial(/* glsl */`#include <sl_common>
      ${ATMO_GLSL} ${LUTS}
      uniform mat4 uInvPV; uniform vec3 uCam; uniform vec3 uSunE; uniform vec3 uMoonE; uniform vec3 uSunD; uniform vec3 uMoonD; uniform vec4 uFog; uniform vec3 uFogAmb; uniform float uKeyDim; uniform float uZN;
      float hg( float c, float g ) { return 0.0795775 * ( 1. - g * g ) / pow( 1. + g * g - 2. * g * c, 1.5 ); }
      void main() {
        float s = floor( gl_FragCoord.x / 32. ); vec2 uv = vec2( mod( gl_FragCoord.x, 32. ), gl_FragCoord.y ) / 32.;
        vec4 q = uInvPV * vec4( uv * 2. - 1., uZN, 1. ); vec3 rd = normalize( q.xyz / q.w - uCam );
        float cS = dot( rd, uSunD ), cM = dot( rd, uMoonD ), cK = dot( rd, uSunDir );
        float pRs = atmRayPhase( cS ), pMs = atmMiePhase( cS ), pRm = atmRayPhase( cM ), pMm = atmMiePhase( cM );
        float pF = mix( hg( cK, 0.75 ), hg( cK, -0.1 ), 0.55 );
        vec3 L = vec3( 0. ), T = vec3( 1. ); float d0 = 0.;
        for ( int i = 0; i < 32; i ++ ) {
          if ( float( i ) > s ) break;
          float f = float( i + 1 ) / uAPP.y, d1 = f * f * uAPP.x, dtm = d1 - d0; vec3 p = uCam + rd * ( d0 + dtm * 0.5 ); d0 = d1;
          float dt = dtm * ${(0.001 / WORLD_SCALE).toFixed(6)}, r = ATM_RG + max( 0.002, ${ALT0} + p.y * ${(0.001 / WORLD_SCALE).toFixed(6)} );
          vec3 sR, e; float sM; atmMedium( r - ATM_RG, sR, sM, e );
          float vis = slTerrainSun( p ) * slCloudSun( p );
          vec3 sunL = uSunE * atmSunT( r, uSunD.y ) * uKeyDim, moonL = uMoonE * atmSunT( r, uMoonD.y ) * uKeyDim;
          vec3 ins = sunL * vis * ( sR * pRs + sM * pMs ) + moonL * vis * ( sR * pRm + sM * pMm ) + ( sR + sM ) * ( atmMS( r, uSunD.y ) * uSunE + atmMS( r, uMoonD.y ) * uMoonE );
          float fd = ( uFog.x * exp( - max( p.y - uFog.y, 0. ) * uFog.z ) * ( 0.55 + 0.9 * slNoise( p.xz * 0.0021 + uTime * 0.004 ) ) + uFog.w ) * 1000. * ${WORLD_SCALE.toFixed(1)};
          ins += fd * ( ( sunL + moonL ) * vis * pF + uFogAmb ); e += fd;
          vec3 sT = exp( - dt * e ); L += T * ( ins - ins * sT ) / max( e, vec3( 1e-7 ) ); T *= sT;
        }
        gl_FragColor = vec4( L, dot( T, vec3( 0.3, 0.4, 0.3 ) ) );
      }`, {
      uMie, uTLUT: { value: this.tRT.texture }, uMLUT: { value: this.mRT.texture }, uInvPV: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
      uSunE: { value: this.sunE }, uMoonE: { value: this.moonE }, uSunD: { value: this.sunDir }, uMoonD: { value: this.moonDir }, uFog: { value: this.fog }, uFogAmb: this.fogAmb, uKeyDim: { value: 1 }, uZN: { value: 0.5 },
    });
    this._pv = new THREE.Matrix4(); this._buf = new Float32Array(4); this._reading = false;
    this.skyIrr = new THREE.Color(0.4, 0.5, 0.7);
    this.bake();
  }

  bake() { fsPass(this.renderer, this.mT, this.tRT); fsPass(this.renderer, this.mM, this.mRT); }

  /** Re-render the sky tables. Call when the sun moved or the weather changed. altM: camera height in world metres. */
  updateSky(altM) {
    const alt = Math.max(0.02, ALT0 + altM * 0.001 / WORLD_SCALE), u = this.mS.uniforms;
    this.skyUniforms.uAlt.value = u.uAlt.value = alt;
    u.uMuS.value = this.sunDir.y; fsPass(this.renderer, this.mS, this.sunSky);
    u.uMuS.value = this.moonDir.y; fsPass(this.renderer, this.mS, this.moonSky);
    fsPass(this.renderer, this.mAmb, this.ambRT);
    if (!this._reading) {
      this._reading = true;
      this.renderer.readRenderTargetPixelsAsync(this.ambRT, 0, 0, 1, 1, this._buf).then((b) => {
        this._reading = false; this.skyIrr.setRGB(b[0], b[1], b[2]); U.uSkyAmb.value.copy(this.skyIrr);
      }).catch(() => { this._reading = false; });
    }
  }

  /** Per frame: fill the aerial perspective atlas for this camera. */
  updateAerial(camera, reversed) {
    const u = this.mA.uniforms;
    this._pv.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.uInvPV.value.copy(this._pv); u.uCam.value.setFromMatrixPosition(camera.matrixWorld); u.uZN.value = reversed ? 0.5 : 0;
    this.fogAmb.value.copy(U.uSkyAmb.value).multiplyScalar(0.36);
    fsPass(this.renderer, this.mA, this.apRT);
    U.uAP.value = this.apRT.texture;
  }

  /** CPU transmittance towards the sun from world height y, for the directional light colour. */
  sunTransmittance(yM, mu, out = [0, 0, 0]) {
    const r = RG + Math.max(0.002, ALT0 + (yM || 0) * 0.001 / WORLD_SCALE), disc = r * r * (mu * mu - 1) + RT * RT, d = -r * mu + Math.sqrt(Math.max(0, disc));
    const hor = -Math.sqrt(1 - (RG / r) ** 2); let o0 = 0, o1 = 0, o2 = 0; const N = 40;
    for (let i = 0; i < N; i++) {
      const f0 = i / N, f1 = (i + 1) / N, t = d * (f0 * f0 + f1 * f1) / 2, dt = d * (f1 * f1 - f0 * f0), h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG);
      const dR = Math.exp(-h / 8), dM = Math.exp(-h / 1.2) * this.mie.y, dO = Math.max(0, 1 - Math.abs(h - 25) / 15);
      o0 += (RAY[0] * dR + dM + OZO[0] * dO) * dt; o1 += (RAY[1] * dR + dM + OZO[1] * dO) * dt; o2 += (RAY[2] * dR + dM + OZO[2] * dO) * dt;
    }
    let k = (mu - (hor - 0.012)) / 0.024; k = k < 0 ? 0 : k > 1 ? 1 : k; k = k * k * (3 - 2 * k);
    out[0] = Math.exp(-o0) * k; out[1] = Math.exp(-o1) * k; out[2] = Math.exp(-o2) * k; return out;
  }
}

// skyRadiance(dir): sky colour without sun disc, stars or clouds. Needs Atmosphere.skyUniforms.
export const SKY_LOOKUP = /* glsl */`
uniform sampler2D uSkyA; uniform sampler2D uSkyB; uniform vec3 uSunE; uniform vec3 uMoonE; uniform vec3 uSunD; uniform vec3 uMoonD; uniform float uAlt; uniform float uOver; uniform vec3 uOverCol;
vec3 skyLut( sampler2D t, vec3 rd, vec3 sd ) {
	float r = 6360. + uAlt, hor = acos( clamp( sqrt( r * r - 6360. * 6360. ) / r, -1., 1. ) ) - 1.5707963;
	float alt = asin( clamp( rd.y, -1., 1. ) ) - hor, v = 0.5 + 0.5 * sign( alt ) * sqrt( min( abs( alt ) / 1.5707963, 1. ) );
	float az = 0.; if ( abs( rd.x ) + abs( rd.z ) > 1e-5 ) az = atan( rd.x, rd.z ) - atan( sd.x, sd.z );
	return textureLod( t, vec2( az / 6.2831853 + 0.5, clamp( v, 0.004, 0.996 ) ), 0. ).rgb;
}
vec3 skyRadiance( vec3 rd ) {
	vec3 c = skyLut( uSkyA, rd, uSunD ) * uSunE + skyLut( uSkyB, rd, uMoonD ) * uMoonE + vec3( 0.0011, 0.0019, 0.0042 ) * ( 0.6 + 0.4 * rd.y );
	vec3 o = uOverCol * ( 0.62 + 0.38 * max( rd.y, 0. ) );
	return mix( c, o, uOver );
}
`;
