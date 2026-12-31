// The weather of the day on the south coast: long clear spells, sea fog, showers and the odd gale. Drives sky, haze, rain, wet streets, wind and sound.
import { G } from '../core/G.js';
import { U } from './globals.js';
import { GU } from '../world/ground.js';
import { clamp, damp, lerp, rng, sat, smooth, noise2 } from '../core/math.js';

// cover, density: clouds. over: grey lid. fog: haze per metre. low: sea mist. rain: 0..1. wind: m/s
const K = {
  clear: { cover: 0.24, density: 0.6, over: 0, fog: 0.000008, low: 0, rain: 0, wind: 2.4 },
  fair: { cover: 0.42, density: 0.75, over: 0, fog: 0.000014, low: 0, rain: 0, wind: 4 },
  cloudy: { cover: 0.62, density: 0.85, over: 0.45, fog: 0.00004, low: 0, rain: 0, wind: 5 },
  fog: { cover: 0.4, density: 0.7, over: 0.6, fog: 0.0011, low: 0.004, rain: 0, wind: 1 },
  rain: { cover: 0.78, density: 0.92, over: 0.88, fog: 0.00022, low: 0, rain: 0.55, wind: 6 },
  storm: { cover: 0.92, density: 1, over: 1, fog: 0.0006, low: 0, rain: 1, wind: 15 },
};
export const WEATHER_NAME = { clear: 'Clear', fair: 'Some clouds', cloudy: 'Cloudy', fog: 'Sea fog', rain: 'Rain', storm: 'Gale' };
const PLAN = [['clear', 'clear', 'fair'], ['fair', 'cloudy', 'rain'], ['rain', 'cloudy', 'fair'], ['clear', 'fair', 'clear'], ['fog', 'clear', 'fair'], ['cloudy', 'storm', 'fair'], ['fair', 'clear', 'clear']];

export class Weather {
  constructor() { this.kind = 'clear'; this.v = { ...K.clear }; this.forced = null; this.forcedT = 0; this.gust = 0; this.temp = 18; this.wet = 0; this.plan = null; this.planDay = -1; this.rate = 1 / 45; }
  _planFor(day) { const r = rng(day * 7919 + 31), p = day === 1 ? PLAN[0] : r.pick(PLAN); return [{ h: 0, k: p[0] }, { h: 7 + r() * 5, k: p[1] }, { h: 14 + r() * 5, k: p[2] }]; }
  /** Weather at an hour of today, for the phone. */
  forecast(h) { const p = this.plan || (this.plan = this._planFor(G.day)); let k = p[0].k; for (const q of p) if (h >= q.h) k = q.k; return k; }
  /** Missions can ask for weather. seconds = how long, now = no transition. */
  force(kind, seconds = 1e9, now = false) { this.forced = kind; this.forcedT = seconds; if (now) this.snap(kind); }
  release() { this.forced = null; }
  snap(kind = null) { this.kind = kind || this.forced || this.forecast(G.tod); Object.assign(this.v, K[this.kind]); this._apply(0, true); G.sky?.refresh?.(G.camera); }

  update(dt) {
    if (this.planDay !== G.day) { this.planDay = G.day; this.plan = this._planFor(G.day); } if (this.forced && (this.forcedT -= dt) <= 0) this.forced = null; const want = this.forced || this.forecast(G.tod); if (want !== this.kind) { const was = this.kind; this.kind = want; G.events.emit('weather', { kind: want, was }); } const T = K[this.kind], v = this.v, r = this.forced ? this.rate * 3 : this.rate; for (const k in T) v[k] = damp(v[k], T[k], r, dt); this._apply(dt);
  }
  _apply(dt) {
    const v = this.v, s = G.sky, t = G.time, y = G.camera ? G.camera.position.y : 200; if (!s) return; s.cloud.cover = v.cover; s.cloud.density = v.density; s.overcast = v.over; this.gust = sat(noise2(t * 0.11, 3, 9) * 0.6 + 0.5); const high = smooth(150, 900, y), w = v.wind * (0.65 + 0.7 * this.gust) * (0.75 + 0.7 * high), a = 0.45 + noise2(t * 0.013, 8, 4) * 0.9; this.speed = w; if (G.fx) { G.fx.rainRate = v.rain; G.fx.wind.set(Math.cos(a) * w, 0, Math.sin(a) * w); } s.cloud.wind.set(6 + w * 1.6, 4 + w * 0.9);
    // thin mist lies on the water in the early morning
    const h = G.tod, mist = (smooth(4.5, 6.5, h) - smooth(8.2, 10, h)) * (1 - v.over), at = s.atmo, f = at.fog; f.x = 0.0006 * mist + v.low; f.y = 8; f.z = 1 / 22; f.w = v.fog * lerp(0.55, 1.15, this.gust); const o = at.overCol.value, q = U.uSkyAmb.value, m = v.over; at.fogAmb.value.setRGB(lerp(q.r * 0.36, o.r * 0.9, m), lerp(q.g * 0.36, o.g * 0.92, m), lerp(q.b * 0.36, o.b * 0.95, m)); s.domeU.uFogSky.value.set(o.r * 0.95, o.g * 0.97, o.b, sat(v.fog * 150));
    const sun = clamp(Math.sin((h - 6) / 12 * Math.PI), -0.4, 1); this.temp = 14.5 - y * 0.0065 + sun * 8 - v.over * 3.5 - v.rain * 2; this.wet = dt > 0 ? damp(this.wet, v.rain > 0.1 ? 1 : 0, v.rain > 0.1 ? 0.06 * (0.5 + v.rain) : 0.008 + 0.012 * Math.max(0, sun), dt) : v.rain > 0.1 ? 1 : 0; GU.uWet.value = this.wet; const out = !G.inside; 
    if (G.audio && dt > 0) { if (!this.loop) this.loop = G.audio.loop('wind_loop', { vol: 0 }); if (!this.rainL) this.rainL = G.audio.loop('rain_loop', { vol: 0 }); (this._r || (this._r = {})).vol = v.rain * (out ? 0.5 : 0.16); this.rainL?.set?.(this._r); const sp = 0; (this._l || (this._l = {})).vol = clamp((out ? 0.05 + w * 0.028 + high * 0.08 : 0.02) + sp * 0.0135, 0, 0.95); this._l.rate = 0.75 + w * 0.022 + sp * 0.017; this.loop?.set?.(this._l); }
  }
}
