// Everything on the glass that has to do with getting around: speed with the sign of the road, the next turn, names of streets and parts of town, air under water.
import { G } from '../core/G.js';
import { damp, sat } from '../core/math.js';
import { el, set, cls, css } from './dom.js';
import { icon } from './icons.js';
import { area, street, road } from './where.js';
import { nav } from './nav.js';

const show = (e, on) => cls(e, 'gone', !on), KNOT = 1.94384;
export class Drive {
  constructor(hud) {
    this.hud = hud; this.num = el('b'); this.unit = el('span', '', 'km/h'); this.sign = el('i', 'limit gone'); this.speed = el('div', 'speed gone', this.num, this.unit); this.box = el('div', 'speeds', this.sign, this.speed); this.big = el('b'); this.small = el('span'); this.place = el('div', 'place gone', this.big, this.small); this.tIcon = el('i'); this.tDist = el('b'); this.tText = el('span'); this.turn = el('div', 'turn gone', this.tIcon, this.tDist, this.tText); this.airI = el('i'); this.air = el('div', 'air gone', icon('bubbles'), el('div', '', this.airI));
    this.t = 0; this.left = 0; this.lim = 0; this.limT = 0; this.new = { name: null, t: 0, x: 0, z: 0 };
  }
  /** Shows a name for some seconds. */
  tell(big, small = '', sec = 3.2) { set(this.big, big); set(this.small, small); show(this.small, !!small); this.hud._again(this.place); show(this.place, true); this.left = sec; }
  update(raw, p) { const v = p.mode === 'ride' ? p.vehicle : null; this._names(raw, p, v); this._speed(raw, p, v); this._turn(p, v); this._air(p); }
  /** The part of town when you come into it, the street when you have been on it for a moment, and what you have just started to drive. Never two things at once. */
  _names(raw, p, v) {
    if (this.left > 0 && (this.left -= raw) <= 0) show(this.place, false); const H = this.hud; if (H.film || H.pick || H.shopUp || G.titled || G.fate?.busy) return; if (v !== this.v) { this.v = v; if (v?.K?.name) { this.tell(v.K.name, v.K.maker && !v.K.name.startsWith(v.K.maker) ? v.K.maker : '', 2.8); return; } } if ((this.t -= raw) > 0) return; this.t = 0.6;
    const inside = G.inside?.name, a = inside || area(p.x, p.z), first = this.a === undefined; if (first && G.time < 3) return; if (inside) { if (a !== this.a) { this.a = a; if (this.left <= 0) this.tell(a); } return; }
    const s = p.mode === 'foot' || p.mode === 'ride' ? (v && !v.K?.boat && !v.K?.air ? road(p.x, p.z, p.y).name : v ? null : street(p.x, p.z, 11, p.y)) : null, N = this.new; if (s !== N.name) { N.name = s; N.t = 0; N.x = p.x; N.z = p.z; } else N.t += 0.6;
    if (a && a !== this.a) { if (this.left > 1) return; this.a = a; this.st = s; this.tell(a, s || ''); } else if (s && s !== this.st && N.t > 1.1 && Math.hypot(p.x - N.x, p.z - N.z) > (v ? 25 : 9) && this.left <= 0) { this.st = s; this.tell(s, '', 2.4); }
  }
  _speed(raw, p, v) {
    const m = v ? Math.abs(v.speed ?? Math.hypot(v.vx, v.vz)) : 0, boat = !!v?.K?.boat, air = !!v?.K?.air; this.on = v ? m > (v.K?.two ? 2 : 1.2) || (this.on && this.idle < 4) : false; this.idle = m > 1.2 ? 0 : (this.idle || 0) + raw; show(this.speed, this.on); if (!this.on) { show(this.sign, false); return; }
    this.sm = damp(this.sm ?? m, m, 14, raw); set(this.num, String(Math.round(this.sm * (boat ? KNOT : 3.6)))); set(this.unit, boat ? 'knots' : 'km/h'); let L = 0; if (!boat && !air) { const r = road(p.x, p.z, p.y); if (r.limit) { this.lim = r.limit; this.limT = 2; } else if (this.limT > 0) this.limT -= raw; L = this.limT > 0 ? this.lim : 0; } show(this.sign, !!L); if (L) set(this.sign, String(L)); cls(this.speed, 'over', !!L && m * 3.6 > L + 8);
  }
  /** Inside the small map: what to do next, or how far it still is. */
  _turn(p, v) {
    const n = nav.next, on = !!v && !!nav.line && nav.left > 25 && !v.K?.air; show(this.turn, on); if (!on) return; const soon = n && n.dist < 1200, ic = soon ? n.icon : 'straight'; if (this.ic !== ic) { this.ic = ic; this.tIcon.replaceChildren(icon(ic)); } const d = soon ? n.dist : nav.left; set(this.tDist, d < 1000 ? `${Math.max(10, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(1)} km`); set(this.tText, soon ? n.to || (n.round ? n.text.replace('Roundabout, ', '') : '') : ''); cls(this.turn, 'now', !!n && n.dist < 60);
  }
  _air(p) { const a = p.air ?? p.breath, k = a === undefined ? 1 : a > 1.001 ? a / 100 : a, on = (p.foot?.under || p.under || p.diving || k < 0.985) && a !== undefined && a !== true && a !== false; show(this.air, !!on); if (on) { css(this.airI, 'transform', `scaleX(${sat(k).toFixed(3)})`); cls(this.air, 'low', k < 0.3); } }
}
