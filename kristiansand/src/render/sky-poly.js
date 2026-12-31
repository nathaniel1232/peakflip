// Sky of the low poly look: a plain gradient from the horizon to the top, a round sun or moon, a few stars and big flat clouds. All colours are worked out
// here once a frame, so the graphics card has next to nothing to do. Stands in for Sky (sky.js) and has the same outside.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { U } from './globals.js';
import { Atmosphere } from './atmosphere.js';
import { Sky } from './sky.js';
import { clamp, lerp, sat, smooth } from '../core/math.js';

const C = (h) => new THREE.Color(h), mix = (o, a, b, t) => o.setRGB(lerp(a.r, b.r, t), lerp(a.g, b.g, t), lerp(a.b, b.b, t));
// height of the sun (sine) -> top of the sky, horizon, glow round the sun
const HOURS = [
  { y: -0.24, top: C(0x0d1730), low: C(0x24365c), glow: C(0x24365c) }, { y: -0.10, top: C(0x1c2f5c), low: C(0x64658c), glow: C(0xa0728a) }, { y: -0.01, top: C(0x3f629c), low: C(0xe9a98c), glow: C(0xff9a62) },
  { y: 0.10, top: C(0x4d8cca), low: C(0xf3d2b0), glow: C(0xffc98c) }, { y: 0.28, top: C(0x4f9ddc), low: C(0xcfe4ee), glow: C(0xfff0cf) }, { y: 1, top: C(0x4a9be0), low: C(0xc6e2f2), glow: C(0xfff4da) },
];
const GREY = { day: [C(0x9fb0bd), C(0xc3ced5)], night: [C(0x141c2c), C(0x242f45)] };
const GAIN = 0.92; // brightness of a sky colour in the units of the light

export class PolySky {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; const v = () => new THREE.Vector3();
    this.atmo = { mie: new THREE.Vector2(2.4e-3, 2.8e-3), sunE: new THREE.Color(4.5, 4.45, 4.35), moonE: new THREE.Color(0.075, 0.1, 0.15), sunDir: v().set(0, 1, 0), moonDir: v().set(0, -1, 0), fog: new THREE.Vector4(0, 0, 0.01, 0), overcast: { value: 0 }, overCol: { value: new THREE.Color(0.5, 0.55, 0.62) }, fogAmb: { value: new THREE.Color(0.1, 0.12, 0.16) }, sunTransmittance: Atmosphere.prototype.sunTransmittance, updateAerial() {} };
    this.key = new THREE.DirectionalLight(0xffffff, 1); this.cloud = { cover: 0.42, density: 0.75, base: 1750, top: 3000, wind: new THREE.Vector2(9, 5) }; this.overcast = 0; this.latitude = 58.14 * Math.PI / 180; this.dayOfYear = 196; this.wind = new THREE.Vector2(); this.keyIsSun = true; this.top = new THREE.Color(); this.low = new THREE.Color(); this.glow = new THREE.Color();
    this.domeU = { uFogSky: { value: new THREE.Vector4() }, uTop: { value: this.top }, uLow: { value: this.low }, uGlow: { value: this.glow }, uSunD: { value: this.atmo.sunDir }, uMoonD: { value: this.atmo.moonDir }, uDisc: { value: new THREE.Vector4(1, 1, 1, 1) }, uStars: { value: 0 }, uStarRot: { value: new THREE.Matrix3() } };
    this._dome(); this._clouds();
  }
  sunAt(...a) { return Sky.prototype.sunAt.apply(this, a); }

  _dome() {
    const m = new THREE.ShaderMaterial({ name: 'sky', depthWrite: false, depthTest: true, blending: THREE.NoBlending, defines: { SL_NO_ATMOS: 1 }, uniforms: this.domeU,
      vertexShader: /* glsl */`varying vec3 vDir;
        void main() { vec4 v = inverse( projectionMatrix ) * vec4( position.xy, .5, 1. ); vDir = ( v.xyz / v.w ) * mat3( viewMatrix );
          #ifdef USE_REVERSED_DEPTH_BUFFER
            gl_Position = vec4( position.xy, 0., 1. );
          #else
            gl_Position = vec4( position.xy, 1., 1. );
          #endif
        }`,
      fragmentShader: /* glsl */`varying vec3 vDir; uniform vec3 uTop; uniform vec3 uLow; uniform vec3 uGlow; uniform vec3 uSunD; uniform vec3 uMoonD; uniform vec4 uDisc; uniform float uStars; uniform mat3 uStarRot;
        vec3 h33( vec3 p ) { p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
        void main() {
          vec3 rd = normalize( vDir ); float h = max( rd.y, 0. ), cs = max( dot( rd, uSunD ), 0. ), cm = dot( rd, uMoonD ); vec3 c = mix( uLow, uTop, 1. - pow( 1. - h, 3.2 ) );
          c = mix( c, uGlow, uDisc.a * ( .75 * pow( cs, 24. ) + .3 * pow( cs, 4. ) * ( 1. - h ) ) );
          if ( uStars > .01 && rd.y > .03 ) { vec3 d = uStarRot * rd * 110., i = floor( d ), q = h33( i ); if ( q.x > .972 ) { float r = length( fract( d ) - .5 - ( h33( i + 7.7 ) - .5 ) * .5 ); c += smoothstep( .16, .06, r ) * ( .25 + q.y * .75 ) * uStars * smoothstep( .03, .2, rd.y ); } }
          if ( cs > .9994 ) c = mix( c, uDisc.rgb, smoothstep( .9994, .99952, cs ) * uDisc.a );
          if ( cm > .9994 ) c = mix( c, vec3( .62, .68, .78 ), smoothstep( .9994, .99952, cm ) * min( 1., uStars * 2. ) );
          gl_FragColor = vec4( c, 1. );
        }` });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.dome = new THREE.Mesh(g, m); this.dome.frustumCulled = false; this.dome.renderOrder = 900; this.dome.name = 'skydome'; this.scene.add(this.dome);
  }

  /** Flat bottomed heaps of a few blobs that drift with the wind and always lie round the player. */
  _clouds() {
    const P = [], N = 26, rnd = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }, ico = new THREE.IcosahedronGeometry(1, 1).toNonIndexed().attributes.position.array, A = []; let k = 1;
    for (let c = 0; c < N; c++) { const n = 3 + Math.floor(rnd(k++) * 4), R = 150 + rnd(k++) * 190, a = rnd(k++) * 6.28, cx = (rnd(k++) - 0.5) * 11000, cz = (rnd(k++) - 0.5) * 11000, h = 900 + rnd(k++) * 500; for (let b = 0; b < n; b++) { const t = (b / (n - 1) - 0.5) * 2, r = R * (1 - 0.55 * t * t) * (0.75 + rnd(k++) * 0.45), x = Math.cos(a) * t * R * 1.5 + (rnd(k++) - 0.5) * R * 0.5, z = Math.sin(a) * t * R * 1.5 + (rnd(k++) - 0.5) * R * 0.5; for (let i = 0; i < ico.length; i += 3) { P.push(x + ico[i] * r, Math.max(-0.12, ico[i + 1]) * r * 0.62, z + ico[i + 2] * r); A.push(cx, h, cz, c / N); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(A, 4));
    this.cloudU = { uCam: { value: new THREE.Vector3() }, uOff: { value: this.wind }, uMany: { value: 0.5 }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uLow: { value: this.low }, uSunDir: U.uSunDir };
    const m = new THREE.ShaderMaterial({ name: 'clouds', defines: { SL_NO_ATMOS: 1 }, uniforms: this.cloudU, vertexShader: /* glsl */`attribute vec4 aAt; uniform vec3 uCam; uniform vec2 uOff; uniform float uMany; varying vec3 vW;
        void main() { vec2 c = mod( aAt.xz + uOff - uCam.xz + 5500., 11000. ) - 5500.; float k = smoothstep( 0., .12, uMany - aAt.w ) * smoothstep( 5500., 4700., max( abs( c.x ), abs( c.y ) ) ); vec3 p = position * k + vec3( c.x, aAt.y, c.y ); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4( p + vec3( uCam.x, 0., uCam.z ), 1. ); }`,
      fragmentShader: /* glsl */`varying vec3 vW; uniform vec3 uCam; uniform vec3 uLit; uniform vec3 uDark; uniform vec3 uLow; uniform vec3 uSunDir;
        void main() { vec3 n = normalize( cross( dFdx( vW ), dFdy( vW ) ) ); if ( ! gl_FrontFacing ) n = - n; vec3 c = mix( uDark, uLit, clamp( .45 + .45 * dot( n, uSunDir ) + .2 * n.y, 0., 1. ) ); float d = length( vW.xz ); gl_FragColor = vec4( mix( c, uLow, smoothstep( 1500., 5600., d ) ), 1. ); }`, side: THREE.DoubleSide });
    this.heaps = new THREE.Mesh(g, m); this.heaps.frustumCulled = false; this.heaps.renderOrder = 890; this.heaps.name = 'clouds'; this.scene.add(this.heaps);
  }

  update(dt, camera) {
    const at = this.atmo, tod = G.tod, over = this.overcast; this.sunAt(tod, at.sunDir); this.sunAt((tod + 12.6) % 24, at.moonDir, 0.32); at.overcast.value = over;
    const sy = at.sunDir.y, my = at.moonDir.y, y = camera ? camera.position.y : 100, ts = at.sunTransmittance(y, sy), dayK = smooth(-0.13, 0.05, sy), night = U.uNight.value = 1 - smooth(-0.1, 0.045, sy);
    // sky colours of the hour, then the grey lid of the weather over them
    let i = 0; while (i < HOURS.length - 2 && sy > HOURS[i + 1].y) i++; const a = HOURS[i], b = HOURS[i + 1], t = sat((sy - a.y) / (b.y - a.y)); mix(this.top, a.top, b.top, t); mix(this.low, a.low, b.low, t); mix(this.glow, a.glow, b.glow, t);
    const g0 = mix(_a, GREY.night[0], GREY.day[0], dayK), k = over * 0.92; mix(this.top, this.top, g0, k); const g1 = mix(_a, GREY.night[1], GREY.day[1], dayK); mix(this.low, this.low, g1, k); mix(this.glow, this.glow, g1, k);
    for (const c of [this.top, this.low, this.glow]) c.multiplyScalar(GAIN);
    // the brighter of the two is the key light. Moonlight is much stronger than in the detailed look: a dark blue town you can see your way in
    const useSun = sy > -0.02 && ts[0] > 0.01, dir = useSun ? at.sunDir : at.moonDir, c = U.uSunCol.value, lid = 1 - over * 0.94; if (useSun) c.setRGB(ts[0] * 3.5, ts[1] * 3.55, ts[2] * 3.6).multiplyScalar(lid); else c.setRGB(0.17, 0.22, 0.34).multiplyScalar(lid * sat(my * 6)); if (useSun) c.r = Math.min(c.r, 3.4);
    U.uSunDir.value.copy(dir); this.keyIsSun = useSun; const s = U.uSkyAmb.value, e = dayK * lerp(0.55, 1, sat(sy * 2.4)), warm = sat(1 - Math.abs(sy - 0.04) * 6) * (1 - over);
    s.setRGB(lerp(0.13, 1.32, e) + warm * 0.10, lerp(0.17, 1.45, e), lerp(0.30, 1.68, e)).multiplyScalar(1 - over * 0.06); const q = Math.max(0, dir.y) * (useSun ? 0.16 : 0.05); U.uGroundAmb.value.setRGB(s.r * 0.56 + c.r * q, s.g * 0.54 + c.g * q, s.b * 0.48 + c.b * q * 0.85);
    at.overCol.value.setRGB(this.low.r, this.low.g, this.low.b); this.domeU.uDisc.value.set(1.25 * GAIN, 1.16 * GAIN, 1.0 * GAIN, smooth(-0.09, 0, sy) * (1 - over)); this.domeU.uStars.value = smooth(0.35, 0.95, night) * (1 - over); this.domeU.uStarRot.value.setFromMatrix4(_m.makeRotationAxis(_ax.set(0, Math.sin(this.latitude), -Math.cos(this.latitude)), tod * 15 * Math.PI / 180));
    // haze: the colour of the horizon, so that far houses melt into the sky
    const f = at.fog, km = clamp(1 / 3100 + f.w * 3.4 + f.x * 0.9, 1 / 3100, 1 / 110); U.uPolyFog.value.set(this.low.r, this.low.g, this.low.b, km);
    this.wind.x += this.cloud.wind.x * dt; this.wind.y += this.cloud.wind.y * dt; const u = this.cloudU; if (camera) u.uCam.value.copy(camera.position); u.uMany.value = this.cloud.cover * 1.15 * (1 - smooth(0.6, 0.95, over)); this.heaps.visible = u.uMany.value > 0.02; mix(u.uLit.value, _a.setRGB(0.10, 0.13, 0.22), _b.setRGB(1.02, 1.0, 0.98), dayK); u.uLit.value.r += warm * 0.03; u.uLit.value.b -= warm * 0.2; mix(u.uDark.value, this.top, u.uLit.value, 0.55);
  }
  refresh(camera) { this.update(0, camera); }
}
const _m = new THREE.Matrix4(), _ax = new THREE.Vector3(), _a = new THREE.Color(), _b = new THREE.Color();
