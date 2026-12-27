// Sky dome (sun, moon, stars, Milky Way), volumetric clouds rendered a slice at a time into a hemisphere map,
// cloud shadows on the ground, reflection environment, and the day/night light rig.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from './globals.js';
import { fsMaterial, fsPass, makeRT } from './fsq.js';
import { Atmosphere, SKY_LOOKUP } from './atmosphere.js';
import { clamp, damp, lerp, sat, smooth } from '../core/math.js';

const CLOUD_RES = 1024, CLOUD_BANDS = 64, CLOUD_TILE = 24000;

const CLOUD_GLSL = /* glsl */`
precision highp sampler3D;
uniform sampler3D uNoise3; uniform vec4 uCl;    // coverage, density, base, top
uniform vec2 uWindO;
float clRemap( float x, float a, float b, float c, float d ) { return c + clamp( ( x - a ) / ( b - a ), 0., 1. ) * ( d - c ); }
float clCoverage( vec2 xz ) {
	vec2 q = ( xz + uWindO ) / ${CLOUD_TILE}.0;
	float a = texture( uNoise3, vec3( q * 2., 0.13 ) ).r, b = texture( uNoise3, vec3( q * 5., 0.61 ) ).g, c = texture( uNoise3, vec3( q, 0.37 ) ).r;
	float n = ( a * 0.46 + b * 0.24 + c * 0.42 ) / 1.12, t = mix( 0.7, 0.3, uCl.x );
	return smoothstep( t, t + 0.13, n );
}
float clDensity( vec3 p, bool fine ) {
	float h = ( p.y - uCl.z ) / ( uCl.w - uCl.z ); if ( h <= 0. || h >= 1. ) return 0.;
	float cov = clCoverage( p.xz );
	if ( cov <= 0.001 ) return 0.;
	float prof = smoothstep( 0., 0.1, h ) * ( 1. - smoothstep( 0.12 + 0.55 * cov, 0.3 + 0.7 * cov, h ) );
	vec3 q = vec3( p.x + uWindO.x, p.y * 1.5, p.z + uWindO.y );
	float s = texture( uNoise3, q / 4800. ).g * 0.65 + texture( uNoise3, q / 4800. * 2.7 ).b * 0.35;
	float d = clRemap( s, 1.02 - 0.72 * cov * prof, 1.02 - 0.4 * cov * prof, 0., 1. ) * smoothstep( 0., 0.25, cov * prof );
	if ( fine && d > 0. ) d = clRemap( d, texture( uNoise3, q / 760. ).a * 0.42, 1., 0., 1. );
	return d * uCl.y;
}
`;

export class Sky {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    this.atmo = new Atmosphere(renderer);
    this.key = new THREE.DirectionalLight(0xffffff, 1); this.key.castShadow = false;
    scene.add(this.key, this.key.target);

    // weather targets, driven by weather.js: coverage 0..1, density, overcast 0..1, haze (mie factor)
    this.cloud = { cover: 0.42, density: 0.75, base: 1750, top: 3000, wind: new THREE.Vector2(9, 5) };
    this.overcast = 0;
    this.latitude = 46.5 * Math.PI / 180;
    this.dayOfYear = 40;                          // mid February: high snow season, sun clears the ridges

    this._buildNoise(); this._buildClouds(); this._buildDome(); this._buildEnv();
    this._lastSun = new THREE.Vector3(0, -2, 0); this._skyT = 0; this._envT = 0; this._first = true;
  }

  // ---- noise -----------------------------------------------------------------------------------------------
  _buildNoise() {
    const N = 96, rt = new THREE.WebGL3DRenderTarget(N, N, N, { depthBuffer: false });
    rt.texture.format = THREE.RGBAFormat; rt.texture.type = THREE.UnsignedByteType; rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
    rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.RepeatWrapping; rt.texture.generateMipmaps = false;
    const m = fsMaterial(/* glsl */`varying vec2 vUv; uniform float uZ;
      vec3 h3( vec3 p, float per ) { p = mod( p, per ); p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
      float wor( vec3 p, float per ) { p *= per; vec3 i = floor( p ), f = fract( p ); float d = 1.; for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) for ( int z = -1; z <= 1; z ++ ) { vec3 g = vec3( x, y, z ), o = h3( i + g, per ), r = g + o - f; d = min( d, dot( r, r ) ); } return 1. - sqrt( d ); }
      float per( vec3 p, float pr ) { p *= pr; vec3 i = floor( p ), f = fract( p ), u = f * f * f * ( f * ( f * 6. - 15. ) + 10. ); float r = 0.;
        float c[8]; for ( int k = 0; k < 8; k ++ ) { vec3 o = vec3( k & 1, ( k >> 1 ) & 1, ( k >> 2 ) & 1 ); vec3 g = h3( i + o, pr ) * 2. - 1.; c[k] = dot( g, f - o ); }
        return mix( mix( mix( c[0], c[1], u.x ), mix( c[2], c[3], u.x ), u.y ), mix( mix( c[4], c[5], u.x ), mix( c[6], c[7], u.x ), u.y ), u.z ); }
      void main() { vec3 p = vec3( vUv, uZ );
        float pf = per( p, 4. ) * .55 + per( p, 8. ) * .28 + per( p, 16. ) * .14 + per( p, 32. ) * .07; pf = clamp( pf * 1.1 + .5, 0., 1. );
        float w1 = wor( p, 4. ) * .6 + wor( p, 8. ) * .27 + wor( p, 16. ) * .13, w2 = wor( p, 8. ) * .6 + wor( p, 16. ) * .27 + wor( p, 32. ) * .13;
        float pw = clamp( ( pf - ( 1. - w1 ) * .55 ) / ( 1. - ( 1. - w1 ) * .55 ) * .8 + w1 * .3, 0., 1. );
        gl_FragColor = vec4( pf, pw, w1, w2 ); }`, { uZ: { value: 0 } });
    for (let z = 0; z < N; z++) { m.uniforms.uZ.value = (z + 0.5) / N; fsPass(this.renderer, m, rt, z); }
    m.dispose(); this.noise = rt.texture;
  }

  // ---- clouds ----------------------------------------------------------------------------------------------
  _buildClouds() {
    const mk = () => makeRT(CLOUD_RES, CLOUD_RES);
    this.clA = mk(); this.clB = mk(); this.clC = mk();        // shown from, shown to, being rendered
    this.clShadow = makeRT(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, format: THREE.RedFormat });
    this.clU = {
      uNoise3: { value: this.noise }, uCl: { value: new THREE.Vector4() }, uWindO: { value: new THREE.Vector2() }, ...this.atmo.skyUniforms,
      uSunDir: U.uSunDir, uKeyCol: { value: new THREE.Color() }, uSkyAmb: U.uSkyAmb, uCamY: { value: 300 },
    };
    this.mCloud = fsMaterial(/* glsl */`${SKY_LOOKUP} ${CLOUD_GLSL} varying vec2 vUv; uniform vec3 uSunDir; uniform vec3 uKeyCol; uniform vec3 uSkyAmb; uniform float uCamY;
      float hg( float c, float g ) { return 0.0795775 * ( 1. - g * g ) / pow( 1. + g * g - 2. * g * c, 1.5 ); }
      void main() {
        vec2 q = vUv * 2. - 1.; float r2 = dot( q, q ); if ( r2 > 1.08 ) { gl_FragColor = vec4( 0., 0., 0., 1. ); return; }
        vec3 rd = normalize( vec3( 2. * q.x, 1. - r2, 2. * q.y ) ); rd.y = max( rd.y, 0.012 );
        float t0 = ( uCl.z - uCamY ) / rd.y, t1 = ( uCl.w - uCamY ) / rd.y; t1 = min( t1, t0 + 9000. );
        if ( t0 > 60000. ) { gl_FragColor = vec4( 0., 0., 0., 1. ); return; }
        const int N = 44; float dt = ( t1 - t0 ) / float( N ), jit = fract( 52.98 * fract( dot( gl_FragCoord.xy, vec2( .0671, .00583 ) ) ) );
        float c = dot( rd, uSunDir ); vec3 L = vec3( 0. ); float T = 1., dSum = 0., wSum = 0.;
        for ( int i = 0; i < N; i ++ ) {
          float t = t0 + ( float( i ) + jit ) * dt; vec3 p = vec3( 0., uCamY, 0. ) + rd * t; float d = clDensity( p, true );
          if ( d > 0.002 ) {
            float od = 0., s = 60.; vec3 lp = p; for ( int k = 0; k < 5; k ++ ) { lp += uSunDir * s; od += clDensity( lp, k < 2 ) * s; s *= 1.7; }
            float h = ( p.y - uCl.z ) / ( uCl.w - uCl.z ), ext = d * 0.02;
            // four scattering octaves stand in for the light that bounces around inside the cloud
            float ms = 0., en = 1., at = 1., g = 1.; for ( int k = 0; k < 4; k ++ ) { ms += en * exp( - od * 0.02 * at ) * ( mix( hg( c, 0.8 * g ), hg( c, -0.2 * g ), 0.4 ) ); en *= 0.62; at *= 0.32; g *= 0.55; }
            vec3 S = uKeyCol * ms * 2.4 * mix( 0.6, 1., 1. - exp( - d * 5. ) ) + uSkyAmb * ( 0.3 + 0.45 * h ) * 0.55 + uKeyCol * 0.018;
            float a = exp( - ext * dt ); L += T * S * ( 1. - a ); dSum += T * ( 1. - a ) * t; wSum += T * ( 1. - a ); T *= a; if ( T < 0.01 ) { T = 0.; break; }
          }
        }
        // distant clouds melt into the horizon haze
        if ( wSum > 0. ) { float f = exp( - ( dSum / wSum ) / 26000. ); L = mix( skyRadiance( normalize( vec3( rd.x, max( rd.y, 0.03 ), rd.z ) ) ) * ( 1. - T ), L, f ); }
        gl_FragColor = vec4( L, T );
      }`, this.clU);
    this.mCloudSh = fsMaterial(/* glsl */`${CLOUD_GLSL} varying vec2 vUv;
      void main() { vec2 xz = vUv * ${CLOUD_TILE}.0 - uWindO; float od = 0.; for ( int i = 0; i < 6; i ++ ) od += clDensity( vec3( xz.x, mix( uCl.z, uCl.w, ( float( i ) + .5 ) / 6. ), xz.y ), false ); od *= ( uCl.w - uCl.z ) / 6.;
        gl_FragColor = vec4( 0.14 + 0.86 * exp( - od * 0.012 ) ); }`, this.clU);
    this.wind = new THREE.Vector2(); this.clWind = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()]; this.band = 0; this.clMix = 1;
  }

  _cloudParams() {
    const c = this.cloud; this.clU.uCl.value.set(c.cover, c.density, c.base, c.top); this.clU.uKeyCol.value.copy(U.uSunCol.value);
  }

  renderCloudsNow() {
    this._cloudParams(); this.clU.uWindO.value.copy(this.wind);
    fsPass(this.renderer, this.mCloudSh, this.clShadow); U.uCloudShadow.value = this.clShadow.texture;
    for (const rt of [this.clA, this.clB]) { rt.scissorTest = false; fsPass(this.renderer, this.mCloud, rt); }
    this.clWind[0].copy(this.wind); this.clWind[1].copy(this.wind); this.clMix = 1; this.band = 0;
  }

  _stepClouds() {
    if (this.band === 0) { this._cloudParams(); this.clWind[2].copy(this.wind); this.clU.uWindO.value.copy(this.wind); fsPass(this.renderer, this.mCloudSh, this.clShadow); U.uCloudShadow.value = this.clShadow.texture; }
    const rt = this.clC, h = CLOUD_RES / CLOUD_BANDS;
    rt.scissorTest = true; rt.scissor.set(0, this.band * h, CLOUD_RES, h);
    this.clU.uWindO.value.copy(this.clWind[2]);
    fsPass(this.renderer, this.mCloud, rt);
    this.clMix = (this.band + 1) / CLOUD_BANDS;
    if (++this.band >= CLOUD_BANDS) { this.band = 0; const a = this.clA; this.clA = this.clB; this.clB = this.clC; this.clC = a; const w = this.clWind[0]; this.clWind[0] = this.clWind[1]; this.clWind[1] = this.clWind[2]; this.clWind[2] = w; this.clMix = 0; }
  }

  // ---- dome ------------------------------------------------------------------------------------------------
  _buildDome() {
    this.domeU = {
      ...this.atmo.skyUniforms, uClA: { value: null }, uClB: { value: null }, uClMix: { value: 1 }, uClOff: { value: new THREE.Vector4() }, uTime: U.uTime, uStarRot: { value: new THREE.Matrix3() }, uDisc: { value: 1 }, uSunT: { value: new THREE.Color() }, uMoonT: { value: new THREE.Color() }, uReflect: { value: 0 }, uFogSky: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    const m = new THREE.ShaderMaterial({
      name: 'sky', depthWrite: false, depthTest: true, blending: THREE.NoBlending, defines: { SL_NO_ATMOS: 1 }, uniforms: this.domeU,
      vertexShader: /* glsl */`varying vec3 vDir;
        void main() {
          vec4 p = vec4( position.xy, 0.5, 1. ); vec4 v = inverse( projectionMatrix ) * p; vDir = ( v.xyz / v.w ) * mat3( viewMatrix );
          #ifdef USE_REVERSED_DEPTH_BUFFER
            gl_Position = vec4( position.xy, 0.0, 1.0 );
          #else
            gl_Position = vec4( position.xy, 1.0, 1.0 );
          #endif
        }`,
      fragmentShader: /* glsl */`varying vec3 vDir; ${SKY_LOOKUP}
        uniform sampler2D uClA; uniform sampler2D uClB; uniform float uClMix; uniform vec4 uClOff; uniform float uTime; uniform mat3 uStarRot; uniform float uDisc; uniform vec3 uSunT; uniform vec3 uMoonT; uniform float uReflect; uniform vec4 uFogSky;
        vec3 h33( vec3 p ) { p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
        float n3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); float r = 0.; for ( int k = 0; k < 8; k ++ ) { vec3 o = vec3( k & 1, ( k >> 1 ) & 1, ( k >> 2 ) & 1 ); vec3 w = mix( 1. - f, f, o ); r += h33( i + o ).x * w.x * w.y * w.z; } return r; }
        vec3 stars( vec3 d ) {
          vec3 c = vec3( 0. );
          for ( int l = 0; l < 2; l ++ ) { float s = l == 0 ? 90. : 190.; vec3 p = d * s, i = floor( p ), f = fract( p ) - .5; vec3 h = h33( i ); if ( h.x > ( l == 0 ? .965 : .93 ) ) { vec3 o = ( h33( i + 7.7 ) - .5 ) * .6; float r = length( f - o ), b = pow( h.y, 5. ) * 3. + .12; float tw = .75 + .25 * sin( uTime * ( 3. + 6. * h.z ) + h.y * 40. ); c += smoothstep( .11, .0, r ) * b * tw * mix( vec3( 1., .82, .65 ), vec3( .7, .82, 1. ), h.z ); } }
          float band = exp( - pow( dot( d, normalize( vec3( .45, .25, .86 ) ) ) * 3.6, 2. ) ); if ( band > .02 ) { float n = n3( d * 7. ) * .5 + n3( d * 17. ) * .3 + n3( d * 41. ) * .2; c += band * vec3( .55, .6, .8 ) * pow( n, 2.2 ) * .16; }
          return c * .11;
        }
        vec4 clouds( vec3 rd, sampler2D t, vec2 off ) { vec3 d = normalize( vec3( rd.x + off.x * max( rd.y, .02 ), max( rd.y, .004 ), rd.z + off.y * max( rd.y, .02 ) ) ); return textureLod( t, d.xz / ( 1. + d.y ) * .5 + .5, 0. ); }
        void main() {
          vec3 rd = normalize( vDir ), up = vec3( rd.x, max( rd.y, 0.0 ), rd.z ); vec3 c = skyRadiance( up );
          float clr = 1. - uOver;
          if ( rd.y > -0.02 ) {
            float dn = dot( c, vec3( .33 ) ); if ( dn < .06 ) c += stars( uStarRot * rd ) * clr * smoothstep( .06, .004, dn ) * smoothstep( 0., .12, rd.y );
            float cs = dot( rd, uSunD ), cm = dot( rd, uMoonD );
            // sun: angular radius widened a little so it reads on a screen
            float r = acos( clamp( cs, -1., 1. ) ) / 0.0062; if ( r < 1. ) c += uSunT * ( .45 + .55 * sqrt( 1. - r * r ) ) * 900. * uDisc * clr;
            c += uSunT * clr * uDisc * ( pow( max( cs, 0. ), 900. ) * 1.4 + pow( max( cs, 0. ), 60. ) * .05 );
            float mr = acos( clamp( cm, -1., 1. ) ) / 0.011; if ( mr < 1. ) { vec3 u = normalize( cross( uMoonD, vec3( 0., 1., 0. ) ) ), v = cross( u, uMoonD ); vec2 q = vec2( dot( rd, u ), dot( rd, v ) ) / 0.011; float z = sqrt( max( 0., 1. - dot( q, q ) ) ); float mare = n3( vec3( q * 2.1, 3. ) ) * .6 + n3( vec3( q * 5.3, 9. ) ) * .4; float lit = smoothstep( -.05, .25, dot( vec3( q, z ), normalize( vec3( .55, .25, .8 ) ) ) ); c += uMoonT * ( .5 + .7 * smoothstep( .35, .7, mare ) ) * lit * 9. * smoothstep( 1., .93, mr ) * clr; }
            c += uMoonT * clr * pow( max( cm, 0. ), 1400. ) * .5;
          }
          vec4 a = clouds( up, uClA, uClOff.xy ), b = clouds( up, uClB, uClOff.zw ), k = mix( a, b, uClMix ); k.a = mix( k.a, 1., uOver * .85 ); k.rgb *= 1. - uOver * .85;
          c = c * k.a + k.rgb;
          c = mix( c, uFogSky.rgb, uFogSky.a * ( 1. - .55 * smoothstep( 0., .9, rd.y ) ) );
          if ( uReflect > .5 ) { // snow covered ground as seen by reflections, lit by the sky only
            float g = smoothstep( .02, -.06, rd.y ); vec3 horizon = skyRadiance( normalize( vec3( rd.x, .12, rd.z ) ) ); c = mix( c, horizon * .62, g );
            c = min( c, vec3( 24. ) );
          }
          gl_FragColor = vec4( c, 1. );
        }`,
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.dome = new THREE.Mesh(g, m); this.dome.frustumCulled = false; this.dome.renderOrder = 900; this.dome.name = 'skydome';
    this.scene.add(this.dome);
  }

  // ---- reflections -----------------------------------------------------------------------------------------
  _buildEnv() {
    this.cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter });
    this.cubeCam = new THREE.CubeCamera(0.1, 10, this.cubeRT); this.envScene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.renderer); this.envRT = null;
  }

  updateEnv() {
    const p = this.dome.parent; this.domeU.uReflect.value = 1; const disc = this.domeU.uDisc.value; this.domeU.uDisc.value = 0;
    this.envScene.add(this.dome); const ac = this.renderer.autoClear; this.renderer.autoClear = true;
    this.cubeCam.update(this.renderer, this.envScene);
    this.renderer.autoClear = ac;
    this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture, this.envRT);
    this.scene.environment = this.envRT.texture;
    this.domeU.uReflect.value = 0; this.domeU.uDisc.value = disc; (p || this.scene).add(this.dome);
  }

  // ---- sun and moon ----------------------------------------------------------------------------------------
  /** Direction towards the sun for an hour of the day. x east, z south. */
  sunAt(tod, out = new THREE.Vector3(), decl = null) {
    const dec = decl ?? -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI * (this.dayOfYear + 10) / 365), H = (tod - 12.45) * 15 * Math.PI / 180, la = this.latitude;
    const y = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H);
    const e = -Math.cos(dec) * Math.sin(H), n = Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(H);
    return out.set(e, y, -n).normalize();
  }

  update(dt, camera) {
    const at = this.atmo, tod = G.tod, first = this._first; this._first = false;
    this.sunAt(tod, at.sunDir); this.sunAt((tod + 12.6) % 24, at.moonDir, 0.32);
    const sy = at.sunDir.y, my = at.moonDir.y, y = camera ? camera.position.y : 100;
    const ts = at.sunTransmittance(y, sy), tm = at.sunTransmittance(y, my), over = this.overcast;
    const dayK = smooth(-0.13, 0.05, sy); U.uNight.value = 1 - smooth(-0.1, 0.045, sy);
    this.domeU.uSunT.value.setRGB(ts[0] * at.sunE.r, ts[1] * at.sunE.g, ts[2] * at.sunE.b); this.domeU.uMoonT.value.setRGB(tm[0] * at.moonE.r, tm[1] * at.moonE.g, tm[2] * at.moonE.b);
    // the brighter of the two is the key light
    const sl = ts[0] * at.sunE.r + ts[1] * at.sunE.g, ml = tm[0] * at.moonE.r + tm[1] * at.moonE.g, useSun = sl > ml * 0.8 || sy > 0;
    const dir = useSun ? at.sunDir : at.moonDir, k = 1 - over * 0.93, c = U.uSunCol.value;
    if (useSun) c.setRGB(ts[0] * at.sunE.r, ts[1] * at.sunE.g, ts[2] * at.sunE.b); else c.setRGB(tm[0] * at.moonE.r, tm[1] * at.moonE.g, tm[2] * at.moonE.b);
    c.multiplyScalar(k); U.uSunDir.value.copy(dir); this.keyIsSun = useSun;
    this.key.color.copy(c); this.key.intensity = 1; this.key.position.copy(dir).multiplyScalar(1000); this.key.target.position.set(0, 0, 0); this.key.updateMatrixWorld(); this.key.target.updateMatrixWorld();
    at.mA.uniforms.uKeyDim.value = k; at.overcast.value = over;
    const oc = 0.028 * (1 - dayK) + dayK * lerp(0.06, 0.62, sat(sy * 1.6)); at.overCol.value.setRGB(oc * 0.95, oc * 1.0, oc * 1.09);
    // stars turn with the sky
    this.domeU.uStarRot.value.setFromMatrix4(_m.makeRotationAxis(_ax.set(0, Math.sin(this.latitude), -Math.cos(this.latitude)), tod * 15 * Math.PI / 180));
    this.wind.x += this.cloud.wind.x * dt; this.wind.y += this.cloud.wind.y * dt;
    U.uCloudP.value.set(1 / CLOUD_TILE, (this.wind.x % CLOUD_TILE) / CLOUD_TILE, (this.wind.y % CLOUD_TILE) / CLOUD_TILE, (1 - over) * sat(sy * 6 + 0.1) * 0.9);

    this._skyT -= G.rawDt; this._envT -= G.rawDt;
    const moved = this._lastSun.distanceToSquared(at.sunDir) > 2e-6;
    if (first || (moved && this._skyT <= 0)) { at.updateSky(clamp(y, 0, 1100)); this._lastSun.copy(at.sunDir); this._skyT = 0.12; }
    if (first) { this.renderCloudsNow(); at.updateSky(clamp(y, 0, 1100)); } else this._stepClouds();
    this.domeU.uClA.value = this.clA.texture; this.domeU.uClB.value = this.clB.texture; this.domeU.uClMix.value = this.clMix;
    const hgt = 1 / Math.max(200, this.cloud.base - 300), w = this.wind; this.domeU.uClOff.value.set((w.x - this.clWind[0].x) * hgt, (w.y - this.clWind[0].y) * hgt, (w.x - this.clWind[1].x) * hgt, (w.y - this.clWind[1].y) * hgt);
    if (first || this._envT <= 0) { this.updateEnv(); this._envT = 2.5; }
  }

  /** After a time skip: refresh everything at once. */
  refresh(camera) { this._first = true; this.update(0, camera); }
}
const _m = new THREE.Matrix4(), _ax = new THREE.Vector3();
