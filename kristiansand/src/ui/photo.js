// The camera in the phone. Look around, turn it on yourself, keep the picture or show it to the town.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, damp, wrapAngle } from '../core/math.js';
import { el, cls, rich, mouse, Pick, menuKeys } from './dom.js';
import { spot, height } from './where.js';
import { PAPER, PAY } from './photospots.js';

const H = new THREE.Vector3(), AT = new THREE.Vector3(), M = new THREE.Matrix4(), BLOCK = ['attack', 'aim', 'use', 'ride', 'swap', 'talk', 'reload', 'grab', 'wheel', 'map', 'phone', 'focus', 'enter', 'back', 'horn', 'camera'];
export class Photo {
  constructor(phone) { this.phone = phone; this.on = false; this.self = false; this.zoom = 1; this.z = 1; this.tilt = 0; this.n = 0; this.card = null; }
  start() {
    if (this.on || G.paused) return; const I = G.input; this.on = true; this.self = false; this.zoom = this.z = 1; this.tilt = 0; this.t = 0; for (const a of BLOCK) I.blocked.add(a); const root = this.phone.root; root.classList.add('photo'); this.hint = el('p', 'hint'); this.goal = el('p', 'goal gone'); this.flash = el('div', 'flash'); this.v = el('div', 'finder', el('i', 'a'), el('i', 'b'), el('i', 'c'), el('i', 'd'), this.hint, this.goal, this.flash); root.append(this.v); this._hint(); this.hook = G.camHook = (C, raw) => this._cam(C, raw);
  }
  stop() { if (!this.on) return; const p = G.player, I = G.input; this.on = false; this._drop(); for (const a of BLOCK) I.blocked.delete(a); this.phone.root.classList.remove('photo'); this.v.remove(); if (G.camHook === this.hook) G.camHook = null; p.hidden = false; p.char?.stop?.(0.2); p._gear?.(); G.cam.cut(); }
  _hint() { this.hint.replaceChildren(...rich(this.self ? '{attack} picture  {swap} turn it round  {phone} put it away' : '{attack} picture  {up} {down} closer or wider  {swap} turn it on yourself  {phone} put it away')); }
  _turn() { const p = G.player; this.self = !this.self; this.tilt = 0; if (this.self) { p.yaw = wrapAngle(G.cam.viewYaw + Math.PI); if (p.mode === 'foot') p.foot.reset(p.x, p.z, p.yaw, p.y); p.char?.hold?.(null, 'R'); p.char?.play?.('selfie', { upper: true, loop: true, fade: 0.2 }); } else { p.char?.stop?.(0.2); G.cam.yaw = p.yaw; } this._hint(); G.pipeline?.cut?.(); G.audio?.play?.('ui_move', { vol: 0.4 }); }
  _cam(C, raw) {
    const p = G.player, I = G.input; p.hidden = !this.self; if (p.char) p.char.visible = this.self; if (p.char?.bone) { p.char.bone('head', M); H.set(M.elements[12], M.elements[13] + 0.06, M.elements[14]); } if (!p.char || Math.abs(H.y - p.y) > 2.6 || Math.hypot(H.x - p.x, H.z - p.z) > 2) H.set(p.x, p.y + 1.62, p.z); this.z = damp(this.z, this.zoom, 10, raw); C.up.set(0, 1, 0);
    if (this.self) { if (!this.card) { this.tilt = clamp(this.tilt + I.lookY * 0.5, -0.35, 0.5); if (p.mode === 'foot' && Math.abs(I.lookX) > 1e-5) { p.yaw = wrapAngle(p.yaw - I.lookX); p.foot.reset(p.x, p.z, p.yaw, p.y); } } const a = p.yaw, r = 0.86, s = Math.sin(a), c = Math.cos(a); C.position.set(H.x + s * r - c * 0.16, H.y + 0.1 + this.tilt * 0.6, H.z + c * r + s * 0.16); AT.set(H.x + c * 0.13, H.y - 0.05, H.z - s * 0.13); C.lookAt(AT); C.fov = 60; } else { const y = G.cam.viewYaw, q = G.cam.viewPitch, k = Math.cos(q); C.position.set(H.x + Math.sin(y) * 0.14, H.y, H.z + Math.cos(y) * 0.14); AT.set(C.position.x + Math.sin(y) * k, C.position.y - Math.sin(q), C.position.z + Math.cos(y) * k); C.lookAt(AT); C.fov = 58 / this.z; } C.updateMatrixWorld();
  }
  _what() {
    const p = G.player, near = (G.ai?.people || []).filter((n) => (n.ko || n.dead) && Math.hypot(n.x - p.x, n.z - p.z) < 9).length, L = G.police?.level || 0, place = spot(p.x, p.z), cap = place[0].toUpperCase() + place.slice(1), k = G.weather?.kind; if (L) return { score: 60 + L * 45, text: 'Meeting the locals.', reply: ['The police', 'Nice light. Please stay exactly where you are.'], hot: true }; if (near) return { score: 90 + near * 20, text: 'He is fine. He is resting.', reply: ['Nina, sea kayak', 'Which filter is that?'] };
    if (p.drunk > 0.45) return { score: 70, text: `Both of me say hello from ${place}.`, reply: ['Siv, Bar Brottsjø', 'Drink some water. Then come back.'] }; if (p.y > 95) return { score: 85, text: `${height(p.y)} above the sea. That is nearly a mountain here.`, reply: ['Gudrun', 'Put on a jacket.'] }; if (k === 'storm') return { score: 80, text: `${cap}. The picture is straight. I was not.`, reply: ['Birger, Flekkerøy', 'Is that my trampoline?'] }; if (this.self) return { score: 45, text: `Me, with ${place}. Mostly me.`, reply: ['Gudrun', 'Eat something.'] }; return { score: 30 + (G.tod > 20 || G.tod < 6 ? 45 : 0), text: `${cap}. No filter, just July.`, reply: Math.random() < 0.4 ? ['Olav, parking', 'Is that your car on the left?'] : undefined };
  }
  _shoot() {
    if (G.snap || this.card) return; const what = this._what(); G.snap = (cv) => { const c = document.createElement('canvas'); c.width = 1080; c.height = 720; const k = Math.max(c.width / cv.width, c.height / cv.height), w = c.width / k, h = c.height / k; c.getContext('2d').drawImage(cv, (cv.width - w) / 2, (cv.height - h) / 2, w, h, 0, 0, c.width, c.height); const url = c.toDataURL('image/jpeg', 0.86); this.n++; this._show(url, what); if (!this.self) { const q = this.phone.spots?.take(G.camera); if (q) G.hud?.note?.(`${q.name}. ${PAPER} pays ${PAY} kr`, { icon: 'camera', tone: 'good' }); this._goal(); } G.events.emit('photo', { self: this.self }); }; this.flash.classList.remove('on'); void this.flash.offsetWidth; this.flash.classList.add('on'); G.audio?.play?.('ui_select', { vol: 0.6, rate: 1.4 });
  }
  _show(url, what) {
    const img = Object.assign(el('img'), { src: url, alt: 'Your picture' }), b = (t, f) => { const e = el('button', 'btn', t); e.onclick = f; return e; }, name = `kristiansand-${this.n}.jpg`, L = [b('Post it on Brygga', () => { this.phone.feed.share(url, what); this._drop(); G.hud?.note('Your picture is on Brygga', { icon: 'feed' }); if (what.hot && G.police?.level) { if (G.police.known) G.police.known.outfit = true; G.police.kOutfit = G.player.outfit; G.hud?.note('The police read Brygga too', { icon: 'police', tone: 'bad' }); } }), b('Save it on this device', () => { const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); this._drop(); }), b('Take another one', () => this._drop())];
    this.card = el('div', 'print', img, el('div', '', ...L)); this.v.append(this.card); this.pick = new Pick(L); this.ct = 0; mouse(true);
  }
  /** Tells when the camera looks at something the newspaper still wants. */
  _goal() { const S = this.phone.spots, q = !this.self && !this.card && S ? S.seen(G.camera) : null, on = !!q && !S.found.has(q.id); if (on && this.gq !== q) { this.gq = q; this.goal.textContent = `${PAPER} wants this: ${q.name}`; } cls(this.goal, 'gone', !on); }
  _drop() { if (!this.card) return; this.card.remove(); this.card = null; mouse(false); }
  update(raw) {
    if (!this.on) return; const I = G.input, p = G.player; this.t += raw; if (G.paused || p.ko || p.dead || p.mode === 'down' || p.mode === 'scene' || p.mode === 'ride' || G.hud?.film || G.fate?.busy) { this.stop(); return; }
    if (this.card) { this.ct += raw; const k = menuKeys(I); if (this.ct > 0.3) { if (k.y) this.pick.move(0, k.y); if (k.ok) { I.eat('use'); I.eat('enter'); this.pick.go(); } else if (k.back) { I.eat('pause'); I.eat('back'); this._drop(); } } return; }
    if ((this.gt = (this.gt || 0) - raw) <= 0) { this.gt = 0.4; this._goal(); } if (this.t < 0.3) return; if (I.wheel && !this.self) this.zoom = clamp(this.zoom * (I.wheel < 0 ? 1.22 : 0.82), 1, 7); if (!this.self && p.speed < 0.3 && p.mode === 'foot') { if (I.held.up) this.zoom = clamp(this.zoom * (1 + raw * 1.4), 1, 7); if (I.held.down) this.zoom = clamp(this.zoom * (1 - raw * 1.4), 1, 7); } if (I.raw('attack') || I.raw('use') || I.raw('enter')) { I.eat('use'); I.eat('enter'); this._shoot(); } else if (I.raw('swap') || I.raw('camera')) this._turn(); else if (I.raw('phone') || I.raw('back') || I.raw('pause')) { I.eat('phone'); I.eat('pause'); I.eat('back'); this.stop(); } cls(this.v, 'self', this.self);
  }
}
