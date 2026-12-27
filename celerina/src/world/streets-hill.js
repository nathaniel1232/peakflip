// Shape of the old Olympic ski jump, pure numbers without graphics: the inrun, the table, the built-up landing hill.
// s = metres along the flight direction from the edge of the table (negative: on the inrun), u = metres to the right of the flight.
import { landmark } from './layout.js';
import { lerp, smooth, clamp, noise2 } from '../core/math.js';

const D = Math.PI / 180, STEP = 0.5;
export const HILL = { v0: 256, lift: 14, top: 124, slope: 35 * D, table: 0, tableLen: 6, radius: 60, w: 4.4, drop: 2.6, knoll: 9 * D, steep: 28 * D, sK: 58, sL: 92, run: 152, deck: 6 };

export class Hill {
  constructor(world, o = {}) {
    const q = this.q = { ...HILL, ...o }, l = landmark.jump; this.W = world; this.l = l; this.yaw = l.rot + Math.PI; const f = this.f = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; this.r = { x: -f.z, z: f.x }; this.x0 = l.x + Math.sin(l.rot) * q.v0; this.z0 = l.z + Math.cos(l.rot) * q.v0;
    this.y0 = world.heightAt(this.x0, this.z0) + q.lift;
    // inrun, from the edge of the table backwards: slope falls from -table (up) to the straight
    const n = Math.ceil(q.top / STEP) + 1, I = this.inrun = new Float32Array(n); let a = -q.table, y = this.y0; I[0] = y; for (let i = 1; i < n; i++) { const s = i * STEP; if (s > q.tableLen) a = Math.min(q.slope, a + STEP / Math.cos(a) / q.radius); y += Math.tan(a) * STEP; I[i] = y; } this.yTop = y;
    // landing hill: angle over the distance
    const m = Math.ceil(q.run / STEP) + 1, H = this.land = new Float32Array(m); y = this.y0 - q.drop; for (let i = 0; i < m; i++) { const s = i * STEP; H[i] = y; const k = s < q.sK ? lerp(q.knoll, q.steep, smooth(0, q.sK, s)) : s < q.sL ? q.steep : lerp(q.steep, 11 * D, smooth(q.sL, q.run, s)); y -= Math.tan(k) * STEP; }
  }
  /** World position of a point on the axis system */
  at(s, u = 0, o = {}) { o.x = this.x0 + this.f.x * s + this.r.x * u; o.z = this.z0 + this.f.z * s + this.r.z * u; return o; }
  /** s and u of a world position */
  local(x, z, o = {}) { const dx = x - this.x0, dz = z - this.z0; o.s = dx * this.f.x + dz * this.f.z; o.u = dx * this.r.x + dz * this.r.z; return o; }
  /** Height of the track of the inrun, s from -top to 0 */
  yIn(s) { const t = clamp(-s / STEP, 0, this.inrun.length - 1.001), i = t | 0; return lerp(this.inrun[i], this.inrun[i + 1], t - i); }
  slopeIn(s) { return Math.atan((this.yIn(s - 0.5) - this.yIn(s + 0.5)) / 1); }
  /** Crown of the landing hill */
  yLand(s) { const t = clamp(s / STEP, 0, this.land.length - 1.001), i = t | 0; return lerp(this.land[i], this.land[i + 1], t - i); }
  /** Half width of the groomed crown */
  half(s) { return s < 0 ? 7 : lerp(7, 14.5, smooth(0, 52, s)); }
  /** The built-up snow hill, also where the terrain is higher: rounded shoulders, then slopes of 37 degrees */
  crown(s, u, x, z) { let y = s >= 0 ? this.yLand(s) : this.land[0] + 0.02 * s; const k = Math.abs(u) - this.half(s) + 5; if (k > 0) { y -= k < 10 ? k * k * 0.038 : 3.8 + (k - 10) * 0.76; y += (0.5 * noise2(x * 0.11, z * 0.11) + 0.2 * noise2(x * 0.37, z * 0.37)) * smooth(2, 9, k); } if (s < -30) y -= (s + 30) * (s + 30) * 0.02; return y; }
  /** Height of the snow, melted into the terrain with a soft foot. d: how far the hill rises above the terrain g */
  blend(y, g) { const k = 1.5, d = (y - g) / k; return d > 12 ? y : g + k * Math.log(1 + Math.exp(d)); }
  /** Snow hill above the terrain; -Infinity where there is none */
  height(x, z, o = this._o || (this._o = {})) { this.local(x, z, o); const { s, u } = o; if (s < -52 || s > this.q.run - 1 || Math.abs(u) > 50) return -Infinity; const g = this.W.heightAt(x, z), d = this.crown(s, u, x, z) - g; if (d < -5) return -Infinity; const y = this.blend(d + g, g), f = Math.min(1, (this.q.run - s) / 14, (50 - Math.abs(u)) / 8, (s + 52) / 8), r = (y - g) * f; return r > 0.03 ? g + r : -Infinity; }
  /** Groomed track down the hill and into the outrun */
  get start() { const s = -this.q.top - 1.6, p = this.at(s); return { x: p.x, y: this.yTop, z: p.z, yaw: this.yaw }; }
  get takeoff() { return { x: this.x0, y: this.y0, z: this.z0, yaw: this.yaw }; }
}
