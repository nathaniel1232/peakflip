// The panel of creative mode: places, weapons, vehicles, clothes and the world itself. The game goes on behind it, so every change shows at once.
import { G } from '../core/G.js';
import { el, cls, set, cap, mouse, Pick, menuKeys, clockOf } from './dom.js';
import { icon, has, weaponIcon } from './icons.js';
import { WEAPONS } from '../player/combat.js';
import { WEATHER_NAME } from '../render/weather.js';
import { PLACES } from '../game/creative.js';

const TABS = [['places', 'Places'], ['weapons', 'Weapons'], ['vehicles', 'Vehicles'], ['boats', 'Boats and air'], ['clothes', 'Clothes'], ['world', 'World']];
const CARS = [['lyn', 'Small electric car', 'car'], ['kombi', 'Old small car', 'car'], ['furka', 'Estate car', 'car'], ['adler', 'Big off-roader', 'car'], ['vento', 'Sports car', 'car'], ['taxi', 'Taxi', 'taxi'], ['pickup', 'Pickup', 'truck'], ['van', 'Delivery van', 'truck'], ['camper', 'Motorhome', 'home'], ['truck', 'Lorry', 'truck'], ['bus', 'City bus', 'bus'], ['loader', 'Wheel loader', 'truck'], ['ambulance', 'Ambulance', 'heal'], ['police', 'Patrol car', 'police'], ['police_van', 'Police van', 'police'], ['motorbike', 'Motorbike', 'bike'], ['moped', 'Moped', 'bike'], ['bike', 'Bicycle', 'bike'], ['escooter', 'Electric scooter', 'bike']];
const BOATS = [['speedboat', 'Speedboat', 'speed'], ['jetski', 'Water scooter', 'speed'], ['snekke', 'Wooden snekke', 'boat'], ['daycruiser', 'Day cruiser', 'boat'], ['sailboat', 'Sailing boat', 'boat'], ['dinghy', 'Small open boat', 'boat'], ['police_boat', 'Police boat', 'police'], ['heli', 'Helicopter', 'heli'], ['heli_police', 'Police helicopter', 'police']];
const HOURS = Array.from({ length: 24 }, (_, i) => i), SKIES = ['clear', 'fair', 'cloudy', 'fog', 'rain', 'storm', 'any'], pic = (...names) => names.find((n) => n && has(n)) || null;

export class Toybox {
  constructor(c, root) {
    this.c = c; this.isOpen = false; this.tab = 'places'; this.tabs = TABS.map(([id, name]) => { const b = el('button', '', name); b.onclick = () => this._tab(id); return b; }); this.list = el('div', 'list'); this.tip = el('p', 'tip'); this.e = el('div', 'toys gone', el('nav', '', ...this.tabs), this.list, this.tip); root.append(this.e);
  }
  open(tab = this.tab) {
    if (this.isOpen || G.paused || G.phone?.isOpen || G.phone?.photo?.on || G.shopping || G.scene2d || this.c.going) return; this.isOpen = true; mouse(true); const I = G.input; this.was = I.enabled; I.enabled = false; I.onOutside = () => this.close(); G.player.still = true; this.tip.replaceChildren(cap('wheel'), ' next page  ', cap('use'), ' take it  ', cap('toys'), ' close'); cls(this.e, 'gone', false); this.t = 0; this._tab(tab, true); G.audio?.play?.('ui_open', { vol: 0.4 });
  }
  close() { if (!this.isOpen) return; this.isOpen = false; G.player.still = false; G.input.enabled = this.was; mouse(false); cls(this.e, 'gone', true); G.interact.lock = 0.3; G.audio?.play?.('ui_close', { vol: 0.35 }); }
  _tab(id, quiet) {
    this.tab = id; TABS.forEach(([k], i) => cls(this.tabs[i], 'on', k === id)); const C = this.c, p = G.player, item = (name, ic, f, stay) => { const b = el('button', 'item', ...(ic ? [icon(ic)] : []), el('span', '', name)); b.onclick = () => { G.audio?.play?.('ui_select', { vol: 0.45 }); if (!stay) this.close(); f(); }; return b; }; let L = [], cols = 2;
    if (id === 'places') L = [...PLACES.map((q) => item(q.name, pic(q.icon, 'flag'), () => C.visit(q))), item('Anywhere on the map', pic('map'), () => G.bigmap?.open())];
    else if (id === 'weapons') L = Object.keys(WEAPONS).map((k) => item(WEAPONS[k].name, weaponIcon(k), () => C.hand(k)));
    else if (id === 'vehicles') L = CARS.filter(([k]) => G.vehicles?.kinds?.[k]).map(([k, name, ic]) => item(name, pic(ic, 'car'), () => C.car(k)));
    else if (id === 'boats') L = BOATS.filter(([k]) => G.vehicles?.kinds?.[k]).map(([k, name, ic]) => item(name, pic(ic, 'boat'), () => C.car(k)));
    else if (id === 'clothes') { const W = G.leads, me = W?.current, O = W?.outfits[me] || []; L = [...O.map((o, i) => { const b = item(o?.name || 'Your own', pic('clothes'), () => { W.wear(i); this._tab('clothes', true); this.pick?.to(i, true); }, true); cls(b, 'on', W.saved[me].outfit === i); return b; }), item(me === 'ida' ? 'Be Tarjei' : 'Be Ida', pic('swap', 'face'), () => W.switchTo?.())]; }
    else {
      cols = 1; const S = G.police, row = (name, all, get, say, put) => { const v = el('b'), less = el('button', 'arrow', icon('back')), more = el('button', 'arrow more', icon('back')), e = el('div', 'set', el('span', '', name), el('span', 'val', less, v, more)); e.paint = () => set(v, say(get())); e.step = (d) => { const n = all.length, i = all.indexOf(get()); put(all[(Math.max(0, i) + d + n) % n]); G.audio?.play?.('ui_move', { vol: 0.4 }); e.paint(); }; less.onclick = () => e.step(-1); more.onclick = () => e.step(1); less.setAttribute('aria-label', `${name}: back`); more.setAttribute('aria-label', `${name}: next`); e.paint(); return e; }, onOff = [false, true];
      L = [row('Time of day', HOURS, () => Math.floor(G.tod), () => clockOf(G.tod), (h) => C.hour(h)), row('Clock', onOff, () => G.todRate === 0, (v) => (v ? 'Stands still' : 'Runs'), (v) => { G.todRate = v ? 0 : 1; }), row('Weather', SKIES, () => C.weather, (k) => WEATHER_NAME[k] || 'As it comes', (k) => C.sky(k)), row('Speed', [1, 0.5, 0.2], () => C.slow, (v) => (v === 1 ? 'Normal' : v === 0.5 ? 'Half' : 'Slow motion'), (v) => { C.slow = v; }), row('Police', [-1, 0, 1, 2, 3, 4, 5], () => C.stars, (n) => (n < 0 ? 'Off duty' : n === 0 ? 'On patrol' : n === 1 ? '1 star' : `${n} stars`), (n) => { C.stars = n; }), row('Shots', onOff, () => C.boom, (v) => (v ? 'Explode' : 'Normal'), (v) => { C.boom = v; }), row('You', onOff, () => C.safe, (v) => (v ? 'Cannot be hurt' : 'Can be hurt'), (v) => { C.safe = v; if (!v) p.invuln = 0; })]; void S;
    }
    if (!L.length) this.list.replaceChildren(el('p', 'tip', 'Nothing here at the moment.')); this.items = L; if (L.length) this.list.replaceChildren(el('div', cols === 2 ? 'two' : 'one', ...L)); this.list.scrollTop = 0; this.pick = new Pick(L, { cols }); if (!quiet) G.audio?.play?.('ui_move', { vol: 0.35 });
  }
  _next(d) { const i = TABS.findIndex((t) => t[0] === this.tab); this._tab(TABS[(i + d + TABS.length) % TABS.length][0]); }
  update(raw) {
    if (!this.isOpen) return; if (G.paused || G.fate?.busy) { this.close(); return; } const I = G.input; this.t += raw; if (this.tab === 'world' && Math.floor(this.t * 3) !== this.tw) { this.tw = Math.floor(this.t * 3); this.items[0].paint(); this.items[4].paint(); } if (this.t < 0.15) return;
    if (I.raw('toys') || I.raw('back') || I.raw('pause')) { for (const a of ['toys', 'back', 'pause']) I.eat(a); this.close(); return; } if (I.raw('wheel')) { I.eat('wheel'); this._next(1); return; } const k = menuKeys(I); if (k.y) this.pick.move(0, k.y); if (k.x && !this.pick.move(k.x, 0)) this._next(k.x); if (k.ok) { for (const a of ['use', 'enter', 'jump']) I.eat(a); this.pick.go(); }
  }
}
