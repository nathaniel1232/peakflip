// Photo mode: the world stands still, you walk around in it with a camera. Everything goes back to how it was afterwards.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, damp, wrapAngle } from '../core/math.js';
import { el, cls, set, cap, mouse, Pick, clockOf } from './dom.js';
import { icon } from './icons.js';
import { spot } from './where.js';

const REACH = 60, D = Math.PI / 180, F = new THREE.Vector3(), FILM = [['Natural', 1, 1, 1], ['Warm', 1.12, 1.03, 1.04], ['Faded', 0.72, 0.9, 1.06], ['Black and white', 0, 1.12, 1.02]], pick = (L, v, d) => L[clamp(L.indexOf(v) + d, 0, L.length - 1)];
export class PhotoMode {
  constructor(root) { this.root = root; this.on = false; this.n = 0; }
  get can() { return !!G.camera && !G.scene2d && !G.cam?.shot && !G.titled && !G.fate?.busy; }
  start() {
    if (this.on || !this.can) return false; const C = G.camera, e = C.matrixWorld.elements, P = G.pipeline, p = G.player, I = G.input; this.on = true; G.paused = true; mouse(true); this.wasOn = I.enabled; I.enabled = false; this.x = C.position.x; this.y = C.position.y; this.z = C.position.z; this.yaw = Math.atan2(-e[8], -e[10]); this.pitch = Math.asin(clamp(-e[9], -0.99, 0.99)); this.roll = 0; this.fov = this.sf = C.fov; this.focus = 0; this.blur = 1; this.ev = 0; this.film = 0; this.v = [0, 0, 0]; this.show = true; this.card = null; this.t = 0;
    this.was = { tod: G.tod, vis: p.char?.visible, hidden: p.hidden, ex: P?.fx.exposure, sat: P?.fx.saturation, con: P?.fx.contrast, dof: P ? { ...P.dof } : null, blurOn: P?.blurOn }; if (P) P.blurOn = false; this._panel(); this.hook = G.camHook; this.my = G.camHook = (c, raw) => this._cam(c, raw); this.root.classList.add('photo'); G.audio?.play?.('ui_open', { vol: 0.4 }); I.onKey = (ev) => this._key(ev); I.onPad = (b, a) => { const k = { phone: [0, -1], talk: [0, 1], horn: [0, 1], focus: [-1, 0], radio: [1, 0] }[a]; if (k && !this.card) { this.pick.move(...k); return true; } return false; }; return true;
  }
  stop() {
    if (!this.on) return; this._drop(); const w = this.was, P = G.pipeline, p = G.player, I = G.input; this.on = false; I.onKey = I.onPad = null; if (P) { P.fx.exposure = w.ex; P.fx.saturation = w.sat; P.fx.contrast = w.con; Object.assign(P.dof, w.dof); P.blurOn = w.blurOn; } p.hidden = w.hidden; if (p.char) p.char.visible = w.vis ?? true; if (G.tod !== w.tod) { G.tod = w.tod; G.sky?.refresh?.(G.camera); } if (G.camHook === this.my) G.camHook = this.hook || null; this.e.remove(); this.root.classList.remove('photo'); mouse(false); I.enabled = this.wasOn; G.paused = false; G.cam.cut(); if (G.interact) G.interact.lock = 0.3; G.audio?.play?.('ui_close', { vol: 0.35 });
  }
  // ---- panel ---------------------------------------------------------------------------------------------------------------------------
  _panel() {
    const row = (name, say, step) => { const b = el('b'), less = el('button', 'arrow', icon('back')), more = el('button', 'arrow more', icon('back')), paint = () => set(b, say()), go = (d) => { step(d); paint(); G.audio?.play?.('ui_move', { vol: 0.3 }); }; less.onclick = () => go(-1); more.onclick = () => go(1); less.setAttribute('aria-label', `${name}: less`); more.setAttribute('aria-label', `${name}: more`); const e = el('div', 'set', el('span', '', name), el('span', 'val', less, b, more)); e.step = go; e.paint = paint; paint(); return e; }, FO = [0, 0.8, 1.5, 2.5, 4, 6, 9, 14, 22, 35, 60];
    const L = this.rows = [row('Lens', () => `${Math.round(12 / Math.tan(this.fov * D / 2))} mm`, (d) => { this.fov = clamp(this.fov * (d > 0 ? 0.86 : 1.16), 8, 95); }), row('Sharp at', () => (this.focus ? `${this.focus} m` : 'Everything'), (d) => { this.focus = pick(FO, this.focus, d); }), row('Tilt', () => `${this.roll}°`, (d) => { this.roll = clamp(this.roll + d * 3, -45, 45); }), row('Light', () => (this.ev ? `${this.ev > 0 ? '+' : '−'}${Math.abs(this.ev).toFixed(1)}` : 'As it is'), (d) => { this.ev = clamp(Math.round((this.ev + d * 0.2) * 10) / 10, -2, 2); }), row('Film', () => FILM[this.film][0], (d) => { this.film = (this.film + d + FILM.length) % FILM.length; }), row('Time', () => clockOf(G.tod), (d) => { G.tod = (G.tod + d * 0.5 + 24) % 24; G.sky?.refresh?.(G.camera); }), row('You', () => (this.show ? 'In the picture' : 'Not there'), () => { this.show = !this.show; })];
    const b = (t, f, c = '') => { const e = el('button', 'btn ' + c, t); e.onclick = f; return e; }, take = b('Take the picture', () => this._take()), out = b('Back to the game', () => this.stop()); this.pick = new Pick([...L, take, out], { at: L.length }); this.keys = el('p', 'hint'); this.flash = el('div', 'flash'); this.look = el('div', 'look'); this.e = el('div', 'pmode', this.look, el('div', 'pbox', ...L, el('div', 'does', take, out)), this.keys, this.flash); this.root.append(this.e); this._hint(); this._hands();
  }
  _hint() { const d = G.input.device; this.dev = d; this.keys.replaceChildren(...(d === 'touch' ? ['One finger turns the camera, two fingers move it'] : d === 'pad' ? ['Sticks move and look  ', cap('jump'), ' picture  ', cap('back'), ' done'] : [cap('up'), cap('left'), cap('down'), cap('right'), ' move  ', cap('jump'), cap('crouch'), ' up and down  ', 'drag to look  ', cap('enter'), ' picture  ', cap('camera'), ' hide this'])); }
  _hands() {
    const L = this.look, pts = new Map(); let wide = 0; L.addEventListener('pointerdown', (e) => { try { L.setPointerCapture(e.pointerId); } catch { /* fine */ } pts.set(e.pointerId, [e.clientX, e.clientY]); wide = 0; }); const up = (e) => { pts.delete(e.pointerId); wide = 0; }; L.addEventListener('pointerup', up); L.addEventListener('pointercancel', up); L.addEventListener('contextmenu', (e) => e.preventDefault());
    L.addEventListener('pointermove', (e) => { const q = pts.get(e.pointerId); if (!q || this.card) return; const dx = e.clientX - q[0], dy = e.clientY - q[1], k = this.fov / innerHeight * D; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { this.yaw = wrapAngle(this.yaw + dx * k); this.pitch = clamp(this.pitch + dy * k, -1.5, 1.5); } else if (pts.size === 2) { const [a, b] = [...pts.values()], w = Math.hypot(a[0] - b[0], a[1] - b[1]); this._move(-dx * 0.01, dy * 0.01, wide ? (w - wide) * 0.02 : 0); wide = w; } });
    L.addEventListener('wheel', (e) => { this.rows[0].step(e.deltaY < 0 ? 1 : -1); e.preventDefault(); }, { passive: false });
  }
  _key(e) { const a = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (a) { this.pick.move(...a); return true; } if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (this.pick.cur?.tagName === 'BUTTON') this.pick.go(); else this._take(); return true; } return false; }
  // ---- camera --------------------------------------------------------------------------------------------------------------------------
  /** right, up and forward in metres, seen from the camera. Stops at walls, the ground, the water and the end of the leash. */
  _move(r, u, f) {
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), cp = Math.cos(this.pitch), p = G.player; let nx = this.x + sy * cp * f - cy * r, ny = this.y + Math.sin(this.pitch) * f + u, nz = this.z + cy * cp * f + sy * r; const dx = nx - p.x, dy = ny - p.y - 1, dz = nz - p.z, d = Math.hypot(dx, dy, dz); if (d > REACH) { const k = REACH / d; nx = p.x + dx * k; ny = p.y + 1 + dy * k; nz = p.z + dz * k; }
    if (G.physics && !G.physics.clearLine(this.x, this.y, this.z, nx + (nx - this.x) * 0.3, ny, nz + (nz - this.z) * 0.3, p)) return; const W = G.world, g = Math.max(W.topAt(nx, nz, this.y + 0.3), W.waterAt?.(nx, nz) ?? -1e9) + 0.18; this.x = nx; this.y = Number.isFinite(g) ? Math.max(ny, g) : ny; this.z = nz;
  }
  _cam(C, raw) {
    const p = G.player, P = G.pipeline; if (p.char) p.char.visible = this.show; this.sf = damp(this.sf, this.fov, 14, raw); C.up.set(0, 1, 0); C.position.set(this.x, this.y, this.z); const c = Math.cos(this.pitch); F.set(this.x + Math.sin(this.yaw) * c, this.y + Math.sin(this.pitch), this.z + Math.cos(this.yaw) * c); C.lookAt(F); C.rotateZ(this.roll * D); C.fov = this.sf; C.updateMatrixWorld();
    if (P) { const q = FILM[this.film]; P.dof.on = this.focus ? 1 : 0; P.dof.focus = this.focus || 6; P.dof.range = Math.max(0.35, this.focus * 0.4); P.fx.exposure = this.was.ex * 2 ** this.ev * q[3]; P.fx.saturation = this.was.sat * q[1]; P.fx.contrast = this.was.con * q[2]; }
  }
  _take() {
    if (G.snap || this.card) return; G.audio?.play?.('ui_select', { vol: 0.6, rate: 1.4 }); G.snap = (cv) => { const c = document.createElement('canvas'), k = Math.min(1, 2560 / cv.width); c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); this._show(c.toDataURL('image/jpeg', 0.92)); }; this.flash.classList.remove('on'); void this.flash.offsetWidth; this.flash.classList.add('on');
  }
  _show(url) {
    const b = (t, f) => { const e = el('button', 'btn', t); e.onclick = f; return e; }, L = [b('Save it on this device', () => { const a = el('a'); a.href = url; a.download = `kristiansand-photo-${++this.n}.jpg`; document.body.append(a); a.click(); a.remove(); this._drop(); }), b('Post it on Brygga', () => { const w = spot(this.x, this.z); G.phone?.feed?.share(url, { score: 60, text: `${w[0].toUpperCase() + w.slice(1)}. I stood very still for this one.` }); this._drop(); }), b('Take another one', () => this._drop())];
    this.card = el('div', 'print', Object.assign(el('img'), { src: url, alt: 'Your picture' }), el('div', '', ...L)); this.e.append(this.card); this.old = this.pick; this.pick = new Pick(L, { cols: 3 });
  }
  _drop() { if (!this.card) return; this.card.remove(); this.card = null; this.pick = this.old; }
  update(raw) {
    if (!this.on) return; const I = G.input, H = I.held, V = this.v; this.t += raw; if (I.device !== this.dev) this._hint(); if (this.t > 0.25 && (I.raw('pause') || I.raw('back'))) { I.eat('pause'); I.eat('back'); if (this.card) this._drop(); else this.stop(); return; } if (this.card) { if (I.device === 'pad') { const d = (I.raw('right') ? 1 : 0) - (I.raw('left') ? 1 : 0); if (d) this.pick.move(d, 0); if (I.raw('jump')) this.pick.go(); } return; }
    if (I.raw('camera')) { this.bare = !this.bare; cls(this.e, 'bare', this.bare); } const ax = (i) => { const v = I.pad?.axes?.[i] || 0; return Math.abs(v) < 0.16 ? 0 : v; }, pad = I.device === 'pad', q = H.sprint ? 14 : 4.5, w = [(H.right ? 1 : 0) - (H.left ? 1 : 0) || ax(0), pad ? 0 : (H.jump ? 1 : 0) - (H.crouch ? 1 : 0), (H.up ? 1 : 0) - (H.down ? 1 : 0) || -ax(1)]; for (let i = 0; i < 3; i++) V[i] = damp(V[i], w[i] * q, 9, raw); if (Math.abs(V[0]) + Math.abs(V[1]) + Math.abs(V[2]) > 0.01) this._move(V[0] * raw, V[1] * raw, V[2] * raw);
    if (pad) { const k = this.fov / 58; this.yaw = wrapAngle(this.yaw - ax(2) * raw * 1.8 * k); this.pitch = clamp(this.pitch - ax(3) * raw * 1.3 * k, -1.5, 1.5); if (I.raw('jump') && this.t > 0.25) this._take(); }
  }
}
