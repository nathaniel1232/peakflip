// The small map: tilted like a car navigation, turned the way you look.
import { G } from '../core/G.js';
import { damp, clamp } from '../core/math.js';
import { mapBase } from './mapbase.js';
import { draw } from './icons.js';
import { nav } from './nav.js';
import { cls } from './dom.js';

const TILT = 40 * Math.PI / 180, CT = Math.cos(TILT), ST = Math.sin(TILT), COL = { red: '#d8232a', blue: '#2f6fb3', good: '#3f8f5a', info: '#2f6fb3', dark: '#10171d', warm: '#b9822a' };
export class MiniMap {
  constructor(box, hud) { this.box = box; this.hud = hud; const mk = (c) => { const e = document.createElement('canvas'); e.className = c; box.append(e); return e; }; this.g = mk('ground'); this.o = mk('over'); this.gc = this.g.getContext('2d', { alpha: false }); this.oc = this.o.getContext('2d'); this.s = 0.9; this.n = 0; this.base = mapBase(); this.hid = false; }
  size(k) {
    const r = this.box.getBoundingClientRect(), W = this.W = r.width || 250 * k, H = this.H = r.height || 148 * k, D = this.D = Math.min(2, devicePixelRatio || 1); if (this._w === W && this._d === D) return; this._w = W; this._d = D; this.k = W / 250; this.ox = W / 2; this.oy = H * 0.79; this.P = 2.1 * H; const up = this.oy * this.P / (this.P * CT - this.oy * ST) + 6, half = (W / 2) * (this.P + up * ST) / this.P + 6, down = (H - this.oy) * 1.35 + 6;
    this.gw = Math.ceil(half * 2); this.gh = Math.ceil(up + down); this.gx = half; this.gy = up; this.g.width = this.gw * D; this.g.height = this.gh * D; this.g.style.cssText = `width:${this.gw}px;height:${this.gh}px;left:${this.ox - this.gx}px;top:${this.oy - this.gy}px;transform-origin:${this.gx}px ${this.gy}px;transform:perspective(${this.P}px) rotateX(${TILT}rad)`; this.o.width = W * D; this.o.height = H * D; this.o.style.cssText = `width:${W}px;height:${H}px`;
  }
  hide() { this.hid = true; }
  /** World to the glass, with the same tilt the style sheet applies. */
  at(x, z, out) { const dx = (x - this.px) * this.s, dz = (z - this.pz) * this.s, u = dx * this.c - dz * this.sn, v = dx * this.sn + dz * this.c, k = this.P / (this.P - v * ST); out.x = this.ox + u * k; out.y = this.oy + v * CT * k; out.k = k; out.ok = this.P - v * ST > 10; return out; }
  update(raw, p) {
    if (!this.base.done) this.base.step(24); if (!this.W) this.size(this.hud.k); const off = this.hud.film || this.hud.mode !== 'full' || (G.photo && true); cls(this.box.parentNode.parentNode, 'gone', !!off); if (off) return; if (this.n++ % 2) return; const v = p.mode === 'ride' && p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : p.speed, want = (G.inside ? 2.3 : clamp(1.18 - v * 0.022, 0.52, 1.18)) * this.k; this.s = damp(this.s, want, 1.6, raw * 2); const yaw = G.cam.viewYaw || 0, th = yaw + Math.PI; this.c = Math.cos(th); this.sn = Math.sin(th); this.px = p.x; this.pz = p.z;
    const c = this.gc, D = this.D; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#e4eaee'; c.fillRect(0, 0, this.g.width, this.g.height); c.setTransform(D, 0, 0, D, this.gx * D, this.gy * D); c.rotate(th); c.scale(this.s, this.s); c.translate(-p.x, -p.z); this.base.draw(c, this.s); const P = G.police;
    if (P?.level && P.search?.r > 0) { c.beginPath(); c.arc(P.search.x, P.search.z, P.search.r + 14, 0, 6.2832); c.fillStyle = 'rgba(216,35,42,.17)'; c.fill(); c.lineWidth = 2 / this.s; c.strokeStyle = 'rgba(216,35,42,.75)'; c.stroke(); } const L = nav.line; if (L && L.length > 1) { c.beginPath(); c.moveTo(p.x, p.z); for (let i = 1; i < L.length; i++) c.lineTo(L[i][0], L[i][1]); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#ffffff'; c.lineWidth = 7.5 * this.k / this.s; c.stroke(); c.strokeStyle = '#d8232a'; c.lineWidth = 4.6 * this.k / this.s; c.stroke(); }
    this._over(p, yaw);
  }
  _over(p, yaw) {
    const c = this.oc, D = this.D, k = this.k, W = this.W, H = this.H, q = this._q || (this._q = {}); c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H); const P = G.police, dot = (x, z, r, col, ring = '#ffffff') => { this.at(x, z, q); if (!q.ok || q.x < -4 || q.x > W + 4 || q.y < -4 || q.y > H + 4) return; c.beginPath(); c.arc(q.x, q.y, r * k, 0, 6.2832); c.fillStyle = col; c.fill(); c.lineWidth = 1.4 * k; c.strokeStyle = ring; c.stroke(); };
    if (P?.level) for (const u of P.units || []) { const n = u.npc || u.n || u; if (n?.x !== undefined && !n.removed && (P.seen || Math.hypot(n.x - p.x, n.z - p.z) < 70)) dot(n.x, n.z, 3.8, '#2f6fb3'); } const o = G.leads?.partner; if (o && !o.removed) dot(o.x, o.z, 4.6, '#3f8f5a');
    const list = [...this.hud.marks].sort((a, b) => (a.route ? 1 : 0) - (b.route ? 1 : 0)); for (const m of list) { const r = m.ref || m; if (r.x === undefined || m.hidden || r.removed || r.gone) continue; if (m.small && !m.map) { if (!(r.ko || r.dead)) dot(r.x, r.z, 3.7, COL[m.tone] || COL.red); continue; } const l = Math.hypot(r.x - p.x, r.z - p.z), pin = m.far || m.route || m.edge; if (!pin && l * this.s > 260 * k) continue; if (m.small && l * this.s > 150 * k) continue; this.at(r.x, r.z, q); const e = 12 * k; if (!q.ok || q.x < e || q.x > W - e || q.y < e || q.y > H - e) { if (!pin) continue; const a = Math.atan2(r.x - p.x, r.z - p.z) - yaw, dx = -Math.sin(a), dy = -Math.cos(a), t = Math.min((dx > 0 ? W - e - this.ox : this.ox - e) / Math.max(1e-3, Math.abs(dx)), (dy > 0 ? H - e - this.oy : this.oy - e) / Math.max(1e-3, Math.abs(dy))); q.x = this.ox + dx * t; q.y = this.oy + dy * t; }
      const R = (m.small ? 6.5 : m.route || m.letter ? 10.5 : 8.8) * k; c.beginPath(); c.arc(q.x, q.y, R, 0, 6.2832); c.fillStyle = m.quiet && !m.letter && m.icon !== 'mission' ? '#10171d' : COL[m.tone] || COL.red; c.fill(); c.lineWidth = 1.6 * k; c.strokeStyle = '#ffffff'; c.stroke(); if (m.letter) { c.fillStyle = '#ffffff'; c.font = `700 ${13 * k}px "Helvetica Neue",Helvetica,Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(m.letter, q.x, q.y + 0.8 * k); } else draw(c, m.icon || 'goal', q.x, q.y, R * 1.32, '#ffffff'); }
    c.save(); c.translate(this.ox, this.oy); c.rotate(-(((p.mode === 'ride' && p.vehicle ? p.vehicle.yaw : p.yaw) || 0) - yaw)); c.beginPath(); c.moveTo(0, -10.5 * k); c.lineTo(7.4 * k, 8.4 * k); c.lineTo(0, 4.4 * k); c.lineTo(-7.4 * k, 8.4 * k); c.closePath(); c.fillStyle = '#10171d'; c.lineWidth = 2.2 * k; c.strokeStyle = '#ffffff'; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore();
  }
}
