// Pause: everything stands still, and you can look things up or change them.
import { G } from '../core/G.js';
import { el, cls, set, mouse, Pick, menuKeys, cap, clockOf, keyName } from './dom.js';
import { rows, reset, apply } from './settings.js';
import { STORY_TEXT } from './phone.js';
import { blocked } from '../game/travel.js';

/** What the keys do, by what you are doing. */
const KEYS = [
  ['On skis', [['up', 'Push, then tuck'], ['down', 'Brake'], ['left+right', 'Turn'], ['jump', 'Jump'], ['sprint', 'Push harder, uses stamina'], ['grab', 'Grab your skis in the air'], ['attack', 'Hit with the pole'], ['ride', 'Skis on and off']]],
  ['On foot', [['up+left+down+right', 'Walk'], ['sprint', 'Run'], ['jump', 'Jump, climb'], ['crouch', 'Duck'], ['use', 'Open, take, sit, order'], ['attack', 'Hit, hold for a heavy one'], ['aim', `Aim, block, talk to somebody. ${/Mac/.test(navigator.platform || '') ? 'Option' : 'Alt'} works too`], ['wheel', 'Choose what is in your hand'], ['reload', 'Load']]],
  ['Fooling about', [['emote', 'Dance, wave, take a nap'], ['tumble', 'Fall over on purpose'], ['grab', 'Pick somebody up, then throw them'], ['phone', 'Toy shop, pranks and cheats']]],
  ['With an engine', [['up', 'Go'], ['down', 'Brake and reverse'], ['left+right', 'Steer'], ['jump', 'Handbrake'], ['horn', 'Horn'], ['lights', 'Lights'], ['radio', 'Next station'], ['ride', 'Get out']]],
  ['Always', [['phone', 'Phone'], ['map', 'Map'], ['focus', 'Slow down time for a moment'], ['swap', 'Be the other one'], ['camera', 'Camera closer or further'], ['hud', 'Less on the screen']]],
];
const MAKE = ['Creative mode', [['toys', 'Places, weapons, vehicles, clothes, weather'], ['there', 'Go to the spot you look at'], ['fly', 'Fly, and let go again'], ['jump', 'Up while flying'], ['crouch', 'Down while flying']]];
export function controls() { return el('div', 'ctl', ...(G.creative ? [MAKE, ...KEYS] : KEYS).map(([t, L]) => el('section', '', el('h3', '', t), ...L.map(([k, w]) => el('p', '', el('span', 'k', ...[...new Set(k.split('+').map(keyName))].map((n) => el('kbd', '', n))), el('span', '', w)))))); }

export class Menu {
  constructor(root) {
    this.root = root; this.isOpen = false; this.pane = null; this.title = el('h2'); this.sub = el('p', 'at'); this.nav = el('nav'); this.body = el('div', 'pane'); this.e = el('div', 'menu gone', el('div', 'left', this.title, this.sub, this.nav), this.body); root.append(this.e); apply(); const I = G.input;
    I.onUnlock = () => { if (I.ui || !I.wantLock) return; if (G.phone?.photo?.on) { G.phone.photo.stop(); return; } this.open(); };
  }
  get can() { return !this.isOpen && !G.creative?.box.isOpen && !G.creative?.going && !G.bigmap?.isOpen && !G.phone?.isOpen && !G.phone?.photo?.on && !G.shopping && !G.titled && !(G.hud?.pick && G.input.ui) && !G.fate?.busy; }
  open(pane = null) {
    if (!this.can) return; this.isOpen = true; G.paused = true; mouse(true); this.was = G.input.enabled; G.input.enabled = false; const M = G.missions, m = M?.active; set(this.title, 'Paused'); set(this.sub, m ? m.name : `Day ${G.day}, ${clockOf(G.tod)}`); const L = [['Go on', () => this.close()], ['Map', () => { this.close(); G.bigmap?.open(); }], ['Settings', () => this._pane('settings')], ['Controls', () => this._pane('controls')], ['Story', () => this._pane('story')]]; if (G.creative) { L.pop(); L.splice(1, 0, ['Take something', () => { this.close(); G.creative.box.open(); }]); set(this.sub, `Creative mode, ${clockOf(G.tod)}`); }
    if (m) L.push(['Start this part again', () => { this.close(); G.missions.d?.fail('One more time', 'fail'); }], ['Skip this part', () => { this.close(); G.missions.skip(); }], ['Leave the mission', () => { this.close(); G.missions.abort(); }]); else if (G.creative && !G.activities?.active) L.push(['Back to the title', () => { G.input.wantLock = false; location.reload(); }]); else if (G.activities?.active) L.push(['Give up', () => { this.close(); G.activities.stop('You gave up'); }]); else L.push(['Save', () => { const ok = G.save?.write(); set(this.sub, ok ? 'Saved' : G.save?.busy ? 'Not at the moment' : 'Kept until you close this page'); }]);
    this.items = L.map(([t, f]) => { const b = el('button', '', t); b.onclick = f; return b; }); this.nav.replaceChildren(...this.items); this.main = new Pick(this.items); this.body.replaceChildren(); this.pick = this.main; this.pane = null; cls(this.e, 'gone', false); cls(this.root, 'paused', true); G.audio?.pause?.(true); this.t = 0; if (pane) this._pane(pane);
  }
  close() { if (!this.isOpen) return; this.isOpen = false; G.paused = false; G.input.enabled = this.was; mouse(false); cls(this.e, 'gone', true); cls(this.root, 'paused', false); G.audio?.pause?.(false); G.interact.lock = 0.3; const I = G.input; if (I.wantLock && I.device === 'keys') setTimeout(() => { if (!I.locked && !I.ui && I.wantLock) I.lock(); }, 1350); /* a browser refuses the mouse for a second after Escape */ }
  _pane(id) {
    this.pane = id; let items = [], out = []; if (id === 'settings') { const L = rows(), b = el('button', 'btn small', 'Back to how it was'); b.onclick = () => { reset(); for (const r of L) r.paint(); }; items = [...L, b]; out = [el('h3', '', 'Settings'), ...items]; } else if (id === 'controls') out = [controls()]; else if (id === 'story') { const M = G.missions; items = (M?.list || []).filter((m) => M.done.has(m.id)).map((m) => { const b = el('button', 'tale', el('b', '', m.name), el('small', '', STORY_TEXT[m.id]?.[1] || ''), el('em', '', 'Play again')); b.onclick = () => { if (blocked()) { set(this.sub, blocked()); return; } this.close(); M.replay(m.id); }; return b; }); const next = (M?.available() || []).map((m) => el('div', 'tale next', el('b', '', m.name), el('small', '', STORY_TEXT[m.id]?.[0] || ''))); out = [el('h3', '', `${M?.done.size || 0} of ${M?.list.length || 10} chapters`), ...next, ...items]; }
    this.body.replaceChildren(...out); this.body.scrollTop = 0; this.pick = items.length ? new Pick(items) : this.main; G.audio?.play?.('ui_select', { vol: 0.35 });
  }
  update(raw) {
    const I = G.input; if (!this.isOpen) { if (I.raw('pause') && this.can) { I.eat('pause'); this.open(); } return; } this.t += raw; if (this.t < 0.15) return; const k = menuKeys(I); if (k.y) { if (this.pick === this.main && !this.pick.els.length) return; this.pick.move(0, k.y); if (this.pane === 'controls') this.body.scrollTop += k.y * 80; } if (k.x) { if (!this.pick.move(k.x, 0)) { if (k.x < 0 && this.pick !== this.main) this._out(); else if (k.x > 0 && this.pick === this.main && this.body.children.length && this.pane !== 'controls') this._pane(this.pane); } } if (k.ok) { for (const a of ['use', 'enter', 'jump']) I.eat(a); this.pick.go(); } else if (k.back) { I.eat('pause'); I.eat('back'); if (this.pick !== this.main) this._out(); else this.close(); }
  }
  _out() { this.pick.cur?.classList.remove('sel'); this.pick = this.main; G.audio?.play?.('ui_back', { vol: 0.3 }); }
}
void cap;
