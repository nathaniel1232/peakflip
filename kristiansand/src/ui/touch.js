// Buttons for thumbs. They only exist once a finger has touched the screen.
import { G } from '../core/G.js';
import { el, cls } from './dom.js';
import { icon } from './icons.js';

const SETS = { foot: [['attack', 'Hit'], ['jump', 'Jump'], ['sprint', 'Run'], ['aim', 'Aim']], swim: [['jump', 'Up'], ['crouch', 'Dive'], ['sprint', 'Faster']], ride: [['jump', 'Brake'], ['horn', 'Horn'], ['radio', 'Radio'], ['attack', 'Throw']], bike: [['jump', 'Brake'], ['sprint', 'Faster'], ['horn', 'Bell']], boat: [['jump', 'Slow'], ['horn', 'Horn'], ['radio', 'Radio']], air: [['jump', 'Up'], ['crouch', 'Down'], ['lights', 'Light']], fly: [['jump', 'Up'], ['crouch', 'Down'], ['sprint', 'Faster']], none: [] };
const modeOf = (p) => { const K = p.vehicle?.K; return p.mode === 'ride' ? (K?.air ? 'air' : K?.boat ? 'boat' : K?.two ? 'bike' : 'ride') : p.mode === 'foot' ? (p.foot?.swim ? 'swim' : 'foot') : p.mode === 'fly' ? 'fly' : 'none'; };
export class Touch {
  constructor(root) {
    this.root = root; this.mode = ''; this.on = false; this.ring = el('div', 'stick gone', el('i')); this.pad = el('div', 'pads'); this.top = el('div', 'tops', ...[['pause', 'settings'], ['map', 'map'], ['phone', 'phone'], ['wheel', 'fists']].map(([a, ic]) => this._b(a, icon(ic)))); this.e = el('div', 'touch gone', this.ring, this.pad, this.top); root.append(this.e);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && G.input) { G.input.device = 'touch'; G.input.touch.on = true; } }, true);
  }
  _b(a, kid) { const b = el('button', '', kid), I = () => G.input, dn = (e) => { e.preventDefault(); e.stopPropagation(); if (a === 'wheel') this._cycle(); else I().press(a); b.classList.add('on'); }, up = (e) => { e.preventDefault(); I().release(a); b.classList.remove('on'); }; b.addEventListener('touchstart', dn, { passive: false }); b.addEventListener('touchend', up); b.addEventListener('touchcancel', up); b.setAttribute('aria-label', a); return b; }
  /** No room for a wheel under a thumb: every tap takes the next thing in hand. */
  _cycle() { const p = G.player, L = Object.keys(G.weaponsTable || {}).filter((k) => p.inv[k]); if (L.length) p.equip(L[(L.indexOf(p.weapon) + 1) % L.length]); }
  update(p) {
    const I = G.input, on = I.device === 'touch' && !G.paused && !G.hud?.film && !G.scene2d; cls(this.e, 'gone', !on); cls(this.root, 'thumbs', I.device === 'touch'); if (!on) return; if (G.creative && !this.box) { this.box = this._b('toys', icon('plus')); this.top.append(this.box, this._b('fly', icon('plane'))); } const m = modeOf(p); if (m !== this.mode) { this.mode = m; this.pad.replaceChildren(...SETS[m].map(([a, t], i) => { const b = this._b(a, t); b.className = 'p' + i; return b; })); }
    const l = I.touch.l; cls(this.ring, 'gone', !l); if (l) { this.ring.style.transform = `translate(${l.x}px,${l.y}px)`; this.ring.firstChild.style.transform = `translate(${(I.touch.x * 38).toFixed(0)}px,${(I.touch.y * 38).toFixed(0)}px)`; } if (m === 'foot') { const run = Math.hypot(I.touch.x, I.touch.y) > 0.97; if (run !== this.run) { this.run = run; if (run) I.press('sprint'); else I.release('sprint'); } }
  }
}
