// The weather of the day: clear mornings, cloud, snowfall and the odd storm. Drives sky, haze, flakes, wind and sound.
import { G } from '../core/G.js';
import { U } from './globals.js';
import { clamp, damp, lerp, rng, sat, smooth, noise2 } from '../core/math.js';

// cover, density: clouds. over: grey lid. fog: haze per metre. low: valley mist. snow: flakes. wind: m/s
const K = {
  clear: { cover: 0.3, density: 0.7, over: 0, fog: 0, low: 0, snow: 0, wind: 1.6 },
  fair: { cover: 0.43, density: 0.78, over: 0, fog: 0.000004, low: 0, snow: 0, wind: 3 },
  cloudy: { cover: 0.6, density: 0.85, over: 0.42, fog: 0.00005, low: 0, snow: 0, wind: 4 },
  snow: { cover: 0.72, density: 0.9, over: 0.86, fog: 0.0009, low: 0, snow: 0.55, wind: 3 },
  storm: { cover: 0.9, density: 1, over: 1, fog: 0.0068, low: 0, snow: 1, wind: 13 },
};
export const WEATHER_NAME = { clear: 'Clear', fair: 'Some clouds', cloudy: 'Cloudy', snow: 'Snowfall', storm: 'Snowstorm' };
const PLAN = [['clear', 'fair', 'clear'], ['fair', 'cloudy', 'snow'], ['snow', 'cloudy', 'fair'], ['clear', 'clear', 'cloudy'], ['cloudy', 'storm', 'fair'], ['fair', 'clear', 'snow']];

export class Weather {
  constructor() { this.kind = 'clear'; this.v = { ...K.clear }; this.forced = null; this.forcedT = 0; this.gust = 0; this.temp = -8; this.plan = null; this.planDay = -1; this.rate = 1 / 45; }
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
    const v = this.v, s = G.sky, t = G.time, y = G.camera ? G.camera.position.y : 200; if (!s) return; s.cloud.cover = v.cover; s.cloud.density = v.density; s.overcast = v.over; this.gust = sat(noise2(t * 0.11, 3, 9) * 0.6 + 0.5); const high = smooth(150, 900, y), w = v.wind * (0.65 + 0.7 * this.gust) * (0.75 + 0.7 * high), a = 0.45 + noise2(t * 0.013, 8, 4) * 0.9; this.speed = w; if (G.fx) { G.fx.snowRate = v.snow; G.fx.wind.set(Math.cos(a) * w, 0, Math.sin(a) * w); } s.cloud.wind.set(6 + w * 1.6, 4 + w * 0.9);
    // thin mist lies on the lake in the early morning
    const h = G.tod, mist = (smooth(4.5, 6.5, h) - smooth(8.2, 10, h)) * (1 - v.over), at = s.atmo, f = at.fog; f.x = 0.0011 * mist + v.low; f.y = 6; f.z = 1 / 16; f.w = v.fog * lerp(0.55, 1.15, this.gust); const o = at.overCol.value, q = U.uSkyAmb.value, m = v.over; at.fogAmb.value.setRGB(lerp(q.r * 0.36, o.r * 0.9, m), lerp(q.g * 0.36, o.g * 0.92, m), lerp(q.b * 0.36, o.b * 0.95, m)); s.domeU.uFogSky.value.set(o.r * 0.95, o.g * 0.97, o.b, sat(v.fog * 150));
    const sun = clamp(Math.sin((h - 6) / 12 * Math.PI), -0.4, 1); this.temp = -4 - (y / 0.7) * 0.0062 + sun * 5 - v.over * 2 - v.snow * 2; const out = !G.inside; const fx = G.pipeline?.fx; if (fx && !G.frostLock) fx.frost = damp(fx.frost, out ? sat((v.snow - 0.6) * 1.1) * (0.35 + 0.35 * sat((G.player?.speed || 0) / 16)) : 0, 0.35, dt || 1);
    if (G.audio && dt > 0) { if (!this.loop) this.loop = G.audio.loop('wind_loop', { vol: 0 }); const sp = G.player?.mode === 'ski' ? G.player.speed : 0; (this._l || (this._l = {})).vol = clamp((out ? 0.05 + w * 0.028 + high * 0.08 : 0.02) + sp * 0.0135, 0, 0.95); this._l.rate = 0.75 + w * 0.022 + sp * 0.017; this.loop?.set?.(this._l); }
  }
}
