// Keyboard, mouse and gamepad turned into named actions. Pointer lock when the browser allows it, drag to look when not.
import { clamp, damp, sat } from './math.js';

const BIND = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC', 'ControlLeft'], use: ['KeyE'], ride: ['KeyF'], attack: ['Mouse0'], aim: ['Mouse2', 'AltLeft'], reload: ['KeyR'], grab: ['KeyG'],
  focus: ['KeyQ'], wheel: ['Tab'], map: ['KeyM'], phone: ['KeyP'], camera: ['KeyV'], talk: ['KeyT'], swap: ['KeyX'], horn: ['KeyH'], lights: ['KeyL'], radio: ['Period'], back: ['Backspace'], pause: ['Escape'], enter: ['Enter'],
  slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'], slot4: ['Digit4'], slot5: ['Digit5'], slot6: ['Digit6'], slot7: ['Digit7'], slot8: ['Digit8'], hud: ['KeyZ'], debug: ['Backquote'], toys: ['KeyB'], fly: ['KeyN'], there: ['KeyJ'],
};
// the triggers are also gas and brake (gas, stop: 0..1). Two names on one button never mean something in the same situation.
const PAD = { jump: 0, ride: 3, use: 2, reload: 2, back: 1, grab: 1, wheel: 4, attack: 5, aim: 6, sprint: 7, phone: 12, map: 8, pause: 9, camera: 11, crouch: 10, radio: 15, horn: 13, focus: 14, talk: 13 }, HELD = 0.55;
export const KEY_LABEL = { up: 'W', down: 'S', left: 'A', right: 'D', jump: 'Space', sprint: 'Shift', crouch: 'C', use: 'E', ride: 'F', attack: 'Left mouse', aim: 'Right mouse', reload: 'R', grab: 'G', focus: 'Q', wheel: 'Tab', map: 'M', phone: 'P', camera: 'V', talk: 'T', swap: 'X', horn: 'H', lights: 'L', radio: '.', back: 'Backspace', pause: 'Esc', enter: 'Enter', hud: 'Z', toys: 'B', fly: 'N', there: 'J' };

export class Input {
  constructor(el) {
    this.el = el; this.held = {}; this.hit = {}; this.rel = {}; this.time = {}; this.mx = 0; this.my = 0; this.wheel = 0; this.steer = 0; this.moveX = 0; this.moveY = 0; this.lookX = 0; this.lookY = 0; this.sens = 1; this.invertY = false; this.locked = false; this.wantLock = false; this.dragging = false; this.device = 'keys'; this.enabled = true; this.blocked = new Set(); this.padPrev = []; this.typed = []; this.cursor = { x: 0, y: 0 }; this.lastMove = 0; this.steerHold = 0; this.gas = 0; this.stop = 0; this.keyChar = {};
    this.code = {}; for (const [a, l] of Object.entries(BIND)) for (const c of l) (this.code[c] ||= []).push(a);
    const down = (c) => { const l = this.code[c]; if (!l) return false; for (const a of l) if (!this.held[a]) { this.held[a] = true; this.hit[a] = true; this.time[a] = 0; } this.device = 'keys'; return true; }, up = (c) => { const l = this.code[c]; if (l) for (const a of l) { if (this.held[a] && !l._keep) this.rel[a] = true; this.held[a] = false; } };
    addEventListener('keydown', (e) => { if (e.metaKey || (e.ctrlKey && e.code !== 'ControlLeft' && !this.held.crouch)) return; if (e.key.length === 1) { this.typed.push(e.key.toLowerCase()); if (!e.shiftKey && !e.altKey && /^\S$/.test(e.key)) this.keyChar[e.code] = e.key.toUpperCase(); } if (!e.repeat && this.onKey?.(e)) { e.preventDefault(); return; } if (down(e.code) && e.code !== 'Escape') e.preventDefault(); }); addEventListener('keyup', (e) => { if (e.code.startsWith('Meta')) this.releaseAll(); else up(e.code); }); addEventListener('blur', () => this.releaseAll()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    el.addEventListener('mousedown', (e) => { if (this.ui) { this.onOutside?.(); e.preventDefault(); return; } this.dragging = true; if (this.wantLock && !this.locked) this.lock(); this.cursor.x = e.clientX; this.cursor.y = e.clientY; down('Mouse' + e.button); e.preventDefault(); }); addEventListener('mouseup', (e) => { this.dragging = false; up('Mouse' + e.button); }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { this.cursor.x = e.clientX; this.cursor.y = e.clientY; if (!this.ui && (this.locked || (this.wantLock && (this.dragging || this.free)))) { const lim = 160; this.mx += clamp(e.movementX || 0, -lim, lim); this.my += clamp(e.movementY || 0, -lim, lim); this.lastMove = performance.now(); } });
    el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false }); document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (this.locked) this.free = false; if (was && !this.locked) this.onUnlock?.(); }); document.addEventListener('pointerlockerror', () => { this.free = true; });
    try { navigator.keyboard?.getLayoutMap?.().then((m) => { for (const [c, k] of m) this.keyChar[c] = k.toUpperCase(); }, () => {}); } catch { /* only some browsers know the layout */ }
    this._touch(el);
  }
  /** What is printed on the key for an action, on this keyboard. */
  label(a) { const c = BIND[a]?.[0]; return (c && !/^(Mouse|Shift|Space|Tab|Esc|Enter|Back|Arrow|Control|Alt)/.test(c) && this.keyChar[c]) || KEY_LABEL[a]; }
  /** Ask for the mouse. Falls back to moving the camera with the free mouse when the page is not allowed to lock it. */
  lock() { try { const p = this.el.requestPointerLock?.({ unadjustedMovement: false }); if (p && p.catch) p.catch(() => { this.free = true; }); if (!this.el.requestPointerLock) this.free = true; } catch { this.free = true; } }
  unlock() { this.wantLock = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* not allowed here */ } }
  releaseAll() { for (const a in this.held) this.held[a] = false; this.dragging = false; this.touch && (this.touch.l = this.touch.r = null, this.touch.x = this.touch.y = 0); }
  _touch(el) { // two thumbs: left half steers, right half looks
    this.touch = { on: false, l: null, r: null, x: 0, y: 0 }; const T = this.touch; el.addEventListener('touchstart', (e) => { T.on = true; this.device = 'touch'; for (const t of e.changedTouches) { if (t.clientX < innerWidth * 0.42 && !T.l) T.l = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (!T.r) T.r = { id: t.identifier, x: t.clientX, y: t.clientY }; } e.preventDefault(); }, { passive: false });
    el.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { if (T.l && t.identifier === T.l.id) { T.x = clamp((t.clientX - T.l.x) / 56, -1, 1); T.y = clamp((t.clientY - T.l.y) / 56, -1, 1); } if (T.r && t.identifier === T.r.id) { this.mx += (t.clientX - T.r.x) * 1.7; this.my += (t.clientY - T.r.y) * 1.7; T.r.x = t.clientX; T.r.y = t.clientY; this.lastMove = performance.now(); } } e.preventDefault(); }, { passive: false }); const end = (e) => { for (const t of e.changedTouches) { if (T.l && t.identifier === T.l.id) { T.l = null; T.x = T.y = 0; } if (T.r && t.identifier === T.r.id) T.r = null; } }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  }
  /** On-screen buttons call these. */
  press(a) { if (!this.held[a]) { this.held[a] = true; this.hit[a] = true; this.time[a] = 0; } } release(a) { if (this.held[a]) { this.held[a] = false; this.rel[a] = true; } }

  begin(dt) {
    for (const a in this.held) if (this.held[a]) this.time[a] = (this.time[a] || 0) + dt; let sx = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0), sy = (this.held.up ? 1 : 0) - (this.held.down ? 1 : 0); this.analog = false;
    if (this.touch.on) { if (Math.abs(this.touch.x) > 0.12) { sx = this.touch.x; this.analog = true; } if (Math.abs(this.touch.y) > 0.25) sy = -this.touch.y; }
    const k = 0.0022 * this.sens; this.lookX = this.mx * k; this.lookY = this.my * k * (this.invertY ? -1 : 1); this.mx = this.my = 0;
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === 'standard') : null; if (gp) { const dz = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86), ax = dz(gp.axes[0]), ay = dz(gp.axes[1]), rx = dz(gp.axes[2]), ry = dz(gp.axes[3]); if (ax || ay) { sx = ax; sy = -ay; this.analog = true; this.device = 'pad'; } if (rx || ry) { this.lookX += rx * Math.abs(rx) * 3.4 * dt; this.lookY += ry * Math.abs(ry) * 2.4 * dt * (this.invertY ? -1 : 1); this.lastMove = performance.now(); } for (const a in PAD) { const on = gp.buttons[PAD[a]]?.pressed; if (on && !this.padPrev[PAD[a] + a]) { this.device = 'pad'; if (!this.onPad?.(PAD[a], a)) this.press(a); } else if (!on && this.padPrev[PAD[a] + a]) this.release(a); this.padPrev[PAD[a] + a] = on; } this.gas = gp.buttons[7]?.value || 0; this.stop = gp.buttons[6]?.value || 0; if (gp.buttons[13]?.pressed) { this.downT = (this.downT || 0) + dt; if (this.downT > HELD && !this._sw) { this._sw = true; this.press('swap'); this.release('swap'); } } else { this.downT = 0; this._sw = false; } this.pad = gp; } else { this.pad = null; this.gas = this.stop = 0; } // hold Down: change to the other one
    // keys are on or off, so steering eases in: a tap nudges, holding commits
    if (this.analog) { this.steer = sx * Math.abs(sx) ** 0.35; this.steerHold = 0; } else { if (sx === 0) this.steerHold = 0; else { if (Math.sign(sx) !== Math.sign(this.steerWas || sx)) this.steerHold = 0.1; this.steerHold = Math.min(1, this.steerHold + dt / 0.55); } this.steer = sx * (0.5 + 0.5 * this.steerHold); this.steerWas = sx || this.steerWas; } this.moveX = clamp(sx, -1, 1); this.moveY = clamp(sy, -1, 1);
    if (!this.enabled) { this.steer = this.moveX = this.moveY = this.lookX = this.lookY = 0; }
  }
  end() { this.hit = {}; this.rel = {}; this.wheel = 0; this.typed.length = 0; }
  down(a) { return this.enabled && !!this.held[a] && !this.blocked.has(a); }
  pressed(a) { return this.enabled && !!this.hit[a] && !this.blocked.has(a); }
  released(a) { return this.enabled && !!this.rel[a]; }
  /** Menus read keys even while the game itself is not listening. */
  raw(a) { return !!this.hit[a]; }
  /** Same, and nobody else gets to see this press. */
  eat(a) { const h = !!this.hit[a]; if (h) this.hit[a] = false; return h; }
  heldFor(a) { return this.held[a] ? this.time[a] || 0 : 0; }
  rumble(strong, weak, ms) { try { this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: sat(strong), weakMagnitude: sat(weak) }); } catch { /* no rumble */ } }
  idleLook() { return (performance.now() - this.lastMove) / 1000; }
}
void damp;
