// Small helpers for the interface: elements, key caps that match the device in your hands, numbers.
import { G } from '../core/G.js';
import { KEY_LABEL } from '../core/input.js';

export const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids.flat()) if (k !== null && k !== undefined) e.append(k); return e; };
const PAD_LABEL = { jump: 'A', back: 'B', use: 'X', ride: 'Y', wheel: 'LB', attack: 'RB', aim: 'LT', sprint: 'RT', map: 'View', pause: 'Menu', crouch: 'LS', camera: 'RS', phone: 'Up', talk: 'Down', focus: 'Left', radio: 'Right', horn: 'LS', enter: 'A', up: 'Stick', down: 'Stick', left: 'Stick', right: 'Stick', swap: 'Down', reload: 'X', grab: 'LB' };
const TOUCH_LABEL = { attack: 'Hit', aim: 'Aim', use: 'Use', ride: 'In', toys: 'Box', fly: 'Fly', there: 'Go', lights: 'Lights', horn: 'Horn', radio: 'Radio', enter: 'Go', jump: 'Jump', sprint: 'Run', talk: 'Talk', wheel: 'Gear', focus: 'Focus', map: 'Map', phone: 'Phone', crouch: 'Duck', grab: 'Grab', reload: 'Load', swap: 'Swap', camera: 'View', back: 'Back' };
/** The words on the key for an action, for whatever is being used right now. */
export const keyName = (a) => { const d = G.input?.device; return (d === 'pad' ? PAD_LABEL[a] : d === 'touch' ? (a === 'ride' && G.player?.mode === 'ride' ? 'Out' : TOUCH_LABEL[a]) : G.input?.label?.(a) || KEY_LABEL[a]) || a; };
export const cap = (a) => el('kbd', a === 'attack' || a === 'aim' ? 'wide' : '', keyName(a));
/** Text with {use} and friends turned into key caps. */
export const rich = (t) => String(t).split(/(\{[a-z0-9]+\})/i).filter(Boolean).map((s) => (s[0] === '{' && s.endsWith('}') ? cap(s.slice(1, -1)) : document.createTextNode(s)));
export const set = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };
export const cls = (e, c, on) => { const k = '_c_' + c; if (e[k] !== !!on) { e[k] = !!on; e.classList.toggle(c, !!on); } };
export const css = (e, k, v) => { const n = '_s_' + k; if (e[n] !== v) { e[n] = v; e.style.setProperty(k, v); } };
export const num = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** Money, the way it is written here: 1,250 kr. */
export const kr = (n) => G.economy?.fmt?.(n) || `${num(n)} kr`;
export const time = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
export const clockOf = (h) => { const m = Math.floor(((h % 24) + 24) % 24 * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const far = (m) => (m >= 995 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(0, Math.round(m / 5) * 5)} m`);
/** Free the mouse for a panel and give it back afterwards. */
let open = 0; export function mouse(on) {
  const I = G.input; if (!I) return; if (on) { if (open++ === 0) { I.ui = true; I.releaseAll(); try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* fine */ } document.documentElement.classList.add('cursor'); } } else if (open > 0 && --open === 0) { I.ui = false; I.onOutside = null; document.documentElement.classList.remove('cursor'); if (I.wantLock && I.device === 'keys') I.lock?.(); }
}
/** A highlight that moves through buttons with keys, pad and mouse. Rows with a step() take left and right themselves. */
export class Pick {
  constructor(els, { cols = 1, at = 0, scroll = true } = {}) { this.els = els; this.cols = cols; this.scroll = scroll; this.i = -1; els.forEach((e, i) => { e.addEventListener('mousemove', () => { if (this.i !== i) this.to(i, true); }); }); if (els.length) this.to(Math.min(at, els.length - 1), true); }
  get cur() { return this.els[this.i]; }
  to(i, quiet) { if (i === this.i || !this.els[i]) return; this.cur?.classList.remove('sel'); this.i = i; this.cur.classList.add('sel'); if (!quiet) { if (this.scroll) this.cur.scrollIntoView({ block: 'nearest' }); G.audio?.play?.('ui_move', { vol: 0.3 }); } }
  /** False when there is nothing further in that direction. */
  move(dx, dy) { const n = this.els.length, c = this.cols; if (!n) return false; if (dx) { if (this.cur?.step) { this.cur.step(dx); return true; } if (c === 1) return false; const x = this.i % c + dx; if (x < 0 || x >= c || this.i + dx >= n) return false; this.to(this.i + dx); return true; } let i = this.i + dy * c; if (c === 1) i = (i + n) % n; if (i < 0 || i >= n) return false; this.to(i); return true; }
  go() { const e = this.cur; if (!e) return; if (e.step) e.step(1); else e.click(); }
}
/** What was pressed this frame, for menus. */
export function menuKeys(I) { const pad = I.device === 'pad'; return { x: (I.raw('right') || (pad && I.raw('radio')) ? 1 : 0) - (I.raw('left') || (pad && I.raw('focus')) ? 1 : 0), y: (I.raw('down') || (pad && I.raw('talk')) ? 1 : 0) - (I.raw('up') || (pad && I.raw('phone')) ? 1 : 0), ok: I.raw('enter') || I.raw('use') || (pad && I.raw('jump')), back: I.raw('back') || I.raw('pause') }; }
