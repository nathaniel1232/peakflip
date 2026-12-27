// The glass in front of the game. Nearly empty until something matters: things appear when they change and leave again.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, sat, damp, wrapAngle } from '../core/math.js';
import { WEAPONS } from '../player/combat.js';
import { el, set, cls, css, rich, cap, num, time, far, keyName, mouse } from './dom.js';
import { icon } from './icons.js';
import { MiniMap } from './minimap.js';
import { Touch } from './touch.js';
import { area } from './where.js';
import { nav } from './nav.js';

const V = new THREE.Vector3(), KNOWN = ['face', 'outfit', 'vehicle', 'weapon', 'partner'], TONE = { red: '', blue: 'blue', good: 'good', info: 'blue', warm: '' };
const show = (e, on) => cls(e, 'gone', !on);
export class HUD {
  constructor(root) {
    this.root = root; this.marks = new Set(); this.barks = []; this.help_ = { q: [], cur: null, seen: {} }; this.noteList = []; this.meterMap = new Map(); this.objT = 0; this.moneyT = 0; this.gunT = 0; this.trickT = 0; this.mode = 'full'; this.film = false; this.lostKnown = {}; this.k = 0; this.t = 0;
    const box = (c, ...k) => el('div', c, ...k); this.world = box('world'); const H = this.hud = box('hud');
    this.help_.el = box('help'); this.timerB = el('b'); this.timerL = el('span'); this.timer_ = box('timer gone', this.timerB, this.timerL);
    this.stars = box('stars gone', ...Array.from({ length: 6 }, () => icon('star'))); this.known = box('known gone', el('span', '', 'They know')); this.kIcons = {}; for (const k of KNOWN) { const i = this.kIcons[k] = icon(k); i.classList.add('gone'); this.known.append(i); }
    this.cash = el('b'); this.delta = el('i'); this.money = box('money gone', this.delta, this.cash); this.gunI = box(''); this.gunB = el('b'); this.gunS = el('span'); this.gun = box('gun gone', this.gunI, this.gunB, this.gunS); this.notes = box('notes');
    this.mapEl = box('mini-map'); this.bar = {}; const bars = box('bars', ...[['hp'], ['st'], ['fo']].map(([c]) => { const i = el('i'), b = box(c, i); this.bar[c] = { b, i }; return b; })); this.speedB = el('b'); this.speed = box('speed gone', this.speedB, el('span', '', 'km/h')); this.bl = box('bl', box('', this.mapEl, bars), this.speed);
    this.prompts = box('prompts'); this.pEls = [0, 1, 2].map(() => { const t = el('span'), k = el('span'), i = el('i'), e = box('prompt gone', t, k, i); e.t = t; e.k = k; e.i = i; this.prompts.append(e); return e; }); this.meters = box('meters'); this.place = box('place gone'); this.br = box('br', this.place, this.prompts, this.meters);
    this.trickE = box('trick gone'); this.choiceE = box('choice gone'); this.sub = box('sub gone'); this.obj = box('obj gone'); this.bc = box('bc', this.trickE, this.choiceE, this.sub, this.obj);
    this.aim = box('aim gone'); this.ring = box('ring gone'); this.tick = box('tick'); this.tick.innerHTML = '<svg viewBox="0 0 26 26" width="26" height="26"><path d="M4 4l5.500 5.500M22 4l-5.500 5.500M4 22l5.500-5.500M22 22l-5.500-5.500" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" fill="none"/></svg>'; this.hurt = box('hurt'); this.hurts = []; this.countE = null; this.ctr = box('ctr', this.ring, this.aim, this.tick, this.hurt);
    this.ban = box('banner gone'); this.low = box('lowhp'); H.append(box('tl', this.help_.el), box('tc', this.timer_), box('tr', this.stars, this.known, this.money, this.gun, this.notes), this.bl, this.br, this.bc, this.ctr, this.ban);
    this.skipC = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.skipC.setAttribute('viewBox', '0 0 36 36'); this.skipC.innerHTML = '<circle cx="18" cy="18" r="14" fill="none" stroke="rgba(246,247,245,.25)" stroke-width="5"/><circle cx="18" cy="18" r="14" fill="none" stroke="#d8232a" stroke-width="5" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>'; this.skipE = box('skip gone', this.skipC, el('span', '', 'Hold to skip'));
    root.append(this.low, this.world, box('film t'), box('film b'), H, this.skipE); this.map = new MiniMap(this.mapEl, this); this.touch = new Touch(root); for (const e of this.pEls) { const dn = (ev) => { if (!e.act) return; ev.preventDefault(); ev.stopPropagation(); G.input.press(e.act); }, up = () => { if (e.act) G.input.release(e.act); }; e.addEventListener('touchstart', dn, { passive: false }); e.addEventListener('touchend', up); e.addEventListener('touchcancel', up); } this.size(); addEventListener('resize', () => this.size()); this._events();
  }
  size() { const w = innerWidth, h = innerHeight; this.k = clamp(Math.min(w / 1600, h / 900), 0.88, 1.8); this.root.style.setProperty('--k', this.k); this.w = w; this.h = h; this.map?.size(this.k); }
  _events() {
    const E = G.events; E.on('money', (e) => { this.moneyT = 4.5; this.dSum = this.moneyOn ? (this.dSum || 0) + e.delta : e.delta; set(this.delta, `${this.dSum >= 0 ? '+' : '−'}${num(Math.abs(this.dSum))}`); this.delta.className = this.dSum >= 0 ? 'plus' : 'minus'; set(this.cash, G.economy.fmt(e.total)); });
    E.on('weapon', () => { this.gunT = 3; }); E.on('trick', (e) => { this.trickT = 2.3; this.trickE.className = 'trick'; this.trickE.replaceChildren(el('span', '', e.name), el('i', '', `${num(e.points)}${e.chain > 1 ? ` ×${e.chain}` : ''}`)); this._again(this.trickE); }); E.on('tricks', (e) => { if (e.n < 2) return; this.trickT = 2; this.trickE.className = 'trick'; this.trickE.replaceChildren(el('span', '', `${e.n} in a row`), el('i', '', num(e.points))); }); E.on('tricklost', () => { if (this.trickT > 0) { this.trickE.classList.add('lost'); this.trickT = Math.min(this.trickT, 0.9); } });
    E.on('hit', (e) => { const p = G.player; if (e.target !== p) { if (e.by === p && e.type !== 'fall') this.hit(e.target.dead || e.target.ko ? 'kill' : 'hit'); return; } const o = e.by; if (!o || o === p) return; this._hurt(o); }); E.on('forgot', (e) => { if (this.kIcons[e.what]) this.lostKnown[e.what] = 1.6; });
  }
  _again(e) { e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }

  // ---- calls from the game ---------------------------------------------------------------------------------------------------------
  help(text, sec = 4, id) { const H = this.help_; if (!text) { H.q.length = 0; if (H.cur) H.cur.t = 0; return; } if (id) { const n = H.seen[id] || 0; if (n >= 3) return; H.seen[id] = n + 1; } if (H.cur?.text === text) { H.cur.t = sec; return; } if (H.q.some((q) => q.text === text)) return; H.q.push({ text, t: sec + 0.6 }); if (H.q.length > 3) H.q.shift(); }
  note(text, { icon: ic = 'flag', tone = 'info', sec = 4.2, from = null } = {}) {
    if (!text) return; const same = this.noteList.find((n) => n.text === text && n.t > 0); if (same) { same.t = sec; return; } const e = el('div', `note ${tone === 'red' ? 'bad' : tone}`, icon(ic), el('span', '', ...(from ? [el('b', '', from)] : []), text)); this.notes.append(e); this.noteList.push({ e, t: sec, text }); while (this.noteList.length > 4) this.noteList.shift().e.remove(); G.audio?.play?.('ui_note', { vol: 0.35 });
  }
  /** Resolves when the line has been read. */
  subtitle(name, text, sec = 3) { if (!text) { this.subT = 0; show(this.sub, false); return Promise.resolve(); } this.sub.replaceChildren(...(name ? [el('b', '', name)] : []), document.createTextNode(text)); show(this.sub, true); this.subT = sec; return new Promise((r) => { this.subDone?.(); this.subDone = r; }); }
  objective(text, { sub = null } = {}) { this.objText = text || null; if (!text) { show(this.obj, false); this.objT = 0; return; } this.obj.replaceChildren(el('span', '', text), ...(sub ? [el('small', '', sub)] : [])); show(this.obj, true); this._again(this.obj); this.objT = 8; this.objIdle = 0; G.audio?.play?.('ui_note', { vol: 0.25, rate: 0.8 }); }
  banner(title, sub = '', kind = 'info') { clearTimeout(this.banT); this.ban.className = 'banner ' + kind; this.ban.replaceChildren(el('h2', '', title), ...(sub ? [el('p', '', sub)] : [])); this.banLeft = kind === 'info' ? 5 : 4.2; if (kind === 'pass') G.audio?.play?.('mission_pass', { vol: 0.8 }); else if (kind === 'fail') G.audio?.play?.('mission_fail', { vol: 0.8 }); else if (kind === 'start') G.audio?.play?.('mission_start', { vol: 0.6 }); }
  letterbox(on) { this.film = !!on; this.root.classList.toggle('scene', this.film); if (!on) this.skipHint(0); if (on) this.map.hide(); }
  skipHint(k) { show(this.skipE, k > 0.04); if (k > 0.04) this.skipC.lastChild.setAttribute('stroke-dashoffset', String(1 - sat(k))); }
  /** { x, y, z } or { ref }, icon or letter, tone, label, route, edge, small, map, far, quiet */
  marker(o) { const m = { tone: 'red', ...o, live: true }; this.marks.add(m); if (m.route) nav.want(m); return { set: (q) => { const r = m.route; Object.assign(m, q); if (m.route && (!r || q.x !== undefined)) nav.want(m); if (m.el && (q.icon || q.letter || q.label !== undefined || q.tone)) { m.el.remove(); m.el = null; } }, remove: () => { m.live = false; this.marks.delete(m); m.el?.remove(); m.el = null; nav.drop(m); } }; }
  route(x, z) { nav.want(this._way = { x, z, route: true }); } clearRoute() { if (this._way) nav.drop(this._way); this._way = null; }
  /** A place the player picked on the map. */
  waypoint(x, z) { this.wayM?.remove(); this.wayM = null; this.way = null; if (x === undefined || x === null) return; this.way = { x, z }; this.wayM = this.marker({ x, y: G.world.topAt(x, z) + 1.6, z, icon: 'waypoint', tone: 'dark', route: true, way: true }); }
  hit(kind = 'hit') { const t = this.tick; t.className = 'tick' + (kind === 'kill' ? ' kill' : ''); void t.offsetWidth; t.classList.add('on'); }
  _hurt(o) { const s = this.hurts.find((h) => h.t <= 0) || (this.hurts.length < 4 ? (() => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('viewBox', '-100 -100 200 200'); e.innerHTML = '<path d="M-26 -84 A88 88 0 0 1 26 -84 L22 -73 A76 76 0 0 0 -22 -73 Z" fill="currentColor"/>'; this.hurt.append(e); const h = { e, t: 0 }; this.hurts.push(h); return h; })() : this.hurts[0]); s.o = o; s.t = 0.9; }
  meter(id, o) {
    let m = this.meterMap.get(id); if (!o) { if (m) { m.e.remove(); this.meterMap.delete(id); } return; } if (!m) { const a = el('span'), b = el('b'), i = el('i'), d = el('div', '', i), e = el('div', 'meter', el('p', '', a, b), d); m = { e, a, b, i, d }; this.meterMap.set(id, m); this.meters.append(e); }
    set(m.a, o.label || ''); set(m.b, o.text || ''); show(m.d, o.value !== undefined); if (o.value !== undefined) css(m.i, 'transform', `scaleX(${sat(o.value).toFixed(3)})`); const c = 'meter ' + (o.tone || ''); if (m.c !== c) { m.c = c; m.e.className = c; }
  }
  timer(t, { label = '' } = {}) { if (t === null || t === undefined) { show(this.timer_, false); return; } show(this.timer_, true); set(this.timerB, time(Math.max(0, t))); set(this.timerL, label); }
  countdown(n) { this.countE?.remove(); this.countE = null; const e = this.countE = el('div', 'count', n > 0 ? String(n) : 'Go'); this.ctr.append(e); G.wait?.(0.8).then(() => { if (this.countE === e) { e.remove(); this.countE = null; } }); return G.wait?.(0.8) || Promise.resolve(); }
  /** Words above a head. */
  bark(person, text, sec = 2.4) { if (!person || !text) return; const was = this.barks.find((b) => b.p === person); if (was) { set(was.e, text); was.t = sec; return; } if (this.barks.length > 6) this.barks.shift().e.remove(); const e = el('div', 'bark gone', text); this.world.append(e); this.barks.push({ p: person, e, t: sec }); }

  /** Questions. Resolves with the index. */
  choice(list, { sec = 0, block = false } = {}) {
    this.pick?.done(0); const I = G.input, was = I.enabled; if (block) { I.enabled = false; mouse(true); } return new Promise((res) => {
      const E = this.choiceE, L = list.map((q, i) => { const b = el('button', '', el('kbd', '', String(i + 1)), el('span', '', typeof q === 'string' ? q : q.label)); b.onclick = () => done(i); b.onmouseenter = () => sel(i); return b; }), bar = sec ? el('i') : null; E.replaceChildren(...L, ...(bar ? [el('div', 'left', bar)] : [])); show(E, true); let cur = -1; const sel = (i) => { if (i === cur) return; L[cur]?.classList.remove('sel'); cur = (i + L.length) % L.length; L[cur].classList.add('sel'); if (cur !== i || i) G.audio?.play?.('ui_move', { vol: 0.3 }); };
      sel(0); const done = (i) => { if (this.pick?.done !== done) return; this.pick = null; show(E, false); if (block) { I.enabled = was; mouse(false); } G.audio?.play?.('ui_select', { vol: 0.5 }); G.interact.lock = 0.25; res(i); }; this.pick = { done, sel, n: L.length, get cur() { return cur; }, t: 0, sec, bar };
    });
  }
  _choice(raw) { const P = this.pick, I = G.input; if (!P) return; P.t += raw; for (let i = 0; i < P.n; i++) if (I.raw('slot' + (i + 1))) return P.done(i); if (I.raw('up')) P.sel((P.cur - 1 + P.n) % P.n); if (I.raw('down')) P.sel((P.cur + 1) % P.n); if (P.t > 0.25 && (I.raw('use') || I.raw('enter'))) return P.done(P.cur); if (P.sec) { css(P.bar, 'transform', `scaleX(${sat(1 - P.t / P.sec).toFixed(3)})`); if (P.t > P.sec) P.done(P.cur); } }

  /** A list of things for money at the side of the picture. The promise ends when it is closed. */
  shop(def) {
    this.shopOff?.(); const I = G.input, was = I.enabled, p = G.player; I.enabled = false; mouse(true); G.shopping = true; if (def.hover && p.mode === 'foot') { G.cam.yaw = p.yaw + Math.PI + 0.42; G.cam.pitch = 0.06; G.cam.cut(); }
    return new Promise((res) => {
      const get = () => (typeof def.items === 'function' ? def.items() : def.items) || [], cash = el('span'), list = el('div', 'list'), foot = el('footer', '', el('button', '', cap('use'), def.wear ? 'Wear' : 'Buy'), el('button', '', cap('back'), 'Leave')), E = el('div', 'shop', el('header', '', el('h2', '', def.title || ''), cash), list, foot); let L = [], rows = [], cur = 0, why = null, whyI = -1, t = 0;
      const paint = () => { L = get(); set(cash, G.economy.fmt(G.economy.cash)); rows = L.map((q, i) => { const free = q.owned || q.price === 0, r = el('button', 'row' + (q.disabled || (!free && q.price > G.economy.cash) ? ' dim' : ''), el('b', '', q.name), el('em', '', q.tag || (q.price ? num(q.price) + ' fr.' : q.owned ? 'Yours' : 'Free')), ...(q.note ? [el('small', '', q.note)] : []), ...(whyI === i && why ? [el('span', 'no', why)] : [])); r.onmouseenter = () => sel(i, true); r.onclick = () => { sel(i); buy(); }; return r; }); list.replaceChildren(...rows); cur = Math.min(cur, rows.length - 1); rows[cur]?.classList.add('sel'); };
      const sel = (i, quiet) => { if (!rows.length) return; i = (i + rows.length) % rows.length; if (i === cur) return; rows[cur]?.classList.remove('sel'); cur = i; rows[cur].classList.add('sel'); if (!quiet) rows[cur].scrollIntoView({ block: 'nearest' }); why = null; G.audio?.play?.('ui_move', { vol: 0.3 }); def.hover?.(L[cur]); };
      const buy = () => { const q = L[cur]; if (!q || q.disabled) { G.audio?.play?.('ui_error', { vol: 0.5 }); return; } const r = def.buy(q); if (r === true || r === undefined) { G.audio?.play?.('cash_in', { vol: 0.5 }); why = null; if (def.once) return close(); } else { why = r || 'Not possible'; whyI = cur; G.audio?.play?.('ui_error', { vol: 0.5 }); } paint(); };
      const close = () => { if (this.shopUp?.close !== close) return; this.shopUp = null; this.shopOff = null; E.remove(); I.enabled = was; mouse(false); G.shopping = false; G.interact.lock = 0.35; def.close?.(); res(); }; foot.children[0].onclick = buy; foot.children[1].onclick = close; paint(); this.root.append(E); def.hover?.(L[0]); this.shopOff = close;
      this.shopUp = { close, step: (raw) => { t += raw; if (t < 0.2) return; if (I.raw('up')) sel(cur - 1); if (I.raw('down')) sel(cur + 1); if (I.wheel) sel(cur + I.wheel); if (I.raw('use') || I.raw('enter')) buy(); else if (I.raw('back') || I.raw('pause') || I.raw('ride')) close(); if (!G.player.able) close(); } };
    });
  }

  // ---- every frame ----------------------------------------------------------------------------------------------------------------------
  update(raw) {
    const p = G.player, I = G.input; if (!p) return; this.t += raw; const dt = G.paused ? 0 : raw; if (I.raw('hud') && !G.paused) { this.mode = { full: 'min', min: 'off', off: 'full' }[this.mode]; } cls(this.root, 'hud-min', this.mode === 'min'); cls(this.root, 'hud-off', this.mode === 'off'); if (this.shopUp) this.shopUp.step(raw); this._choice(raw); if (G.paused) return;
    // help
    const H = this.help_; if (H.cur) { H.cur.t -= raw; if (H.cur.t <= 0) { H.cur = null; cls(H.el, 'on', false); H.wait = 0.25; } } else if (H.q.length && (H.wait = (H.wait || 0) - raw) <= 0 && !this.film) { H.cur = H.q.shift(); H.el.replaceChildren(...rich(H.cur.text)); cls(H.el, 'on', true); }
    for (let i = this.noteList.length - 1; i >= 0; i--) { const n = this.noteList[i]; n.t -= raw; if (n.t < 0 && !n.out) { n.out = true; n.e.classList.add('out'); } if (n.t < -0.25) { n.e.remove(); this.noteList.splice(i, 1); } }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) { show(this.sub, false); this.subDone?.(); this.subDone = null; } } if (this.objT > 0) { this.objT -= raw; if (this.objT <= 0) show(this.obj, false); } else if (this.objText && !this.film) { this.objIdle = (this.objIdle || 0) + raw; if (this.objIdle > 24) { this.objIdle = 0; this.objT = 5; show(this.obj, true); } } if (this.banLeft > 0) { this.banLeft -= raw; if (this.banLeft < 0.25) cls(this.ban, 'out', true); if (this.banLeft <= 0) { this.ban.className = 'banner gone'; this.ban._c_out = false; } }
    // money and what is in the hand
    this.moneyOn = this.moneyT > 0; if (this.moneyT > 0) this.moneyT -= raw; show(this.money, this.moneyT > 0 && !G.shopping); const w = p.W, inv = p.inv?.[p.weapon]; if (this.gunT > 0) this.gunT -= raw; const armed = w && (w.gun ? true : this.gunT > 0) && p.weapon !== 'fists'; show(this.gun, armed && (p.aiming || this.gunT > 0 || (w.gun && p.mode !== 'ride'))); if (armed) { if (this.gunId !== p.weapon) { this.gunId = p.weapon; this.gunI.replaceChildren(icon(p.weapon)); } const n = w.gun && !G.creative; set(this.gunB, n ? String(inv?.mag ?? 0) : ''); set(this.gunS, n ? String(inv?.ammo ?? 0) : w.name); }
    this._where(raw, p); this.touch.update(p);
    this._police(raw); this._bars(raw, p); this._prompts(p); if (this.trickT > 0) { this.trickT -= raw; if (this.trickT <= 0) this.trickE.className = 'trick gone'; }
    const aim = p.aiming && !G.scene2d; show(this.aim, aim); show(this.ring, aim && !!w?.gun); if (aim && w?.gun) { this.spread = damp(this.spread || 20, 13 + Math.min(p.speed, 20) * 1.6 + (G.cam.kick || 0) * 900, 14, raw); const s = this.spread.toFixed(1) + 'px'; css(this.ring, 'width', s); css(this.ring, 'height', s); }
    this._wheel(p); css(this.low, 'opacity', (p.able || p.mode === 'down' ? sat(1 - p.hp / (p.maxHp * 0.36)) * (0.75 + 0.25 * Math.sin(this.t * 5)) : 0.8 * (p.ko || p.dead ? 1 : 0)).toFixed(2)); this.map.update(raw, p); nav.update(raw, p);
  }
  _police(raw) {
    const P = G.police; if (!P) return; const l = P.level || 0; show(this.stars, l > 0); if (l > 0) { for (let i = 0; i < 6; i++) { cls(this.stars.children[i], 'on', i < l); cls(this.stars.children[i], 'gone', i >= Math.max(5, l)); } cls(this.stars, 'search', P.state === 'search'); cls(this.stars, 'chase', P.state === 'chase'); }
    let any = false; for (const k of KNOWN) { const i = this.kIcons[k], on = l > 0 && !!P.known?.[k], lost = this.lostKnown[k] > 0; if (lost) this.lostKnown[k] -= raw; cls(i, 'gone', !on && !lost); cls(i, 'lost', lost && !on); any ||= on || lost; } show(this.known, any);
  }
  /** The name of a part of the valley, once, when you come into it. The same line names what you just started to drive. */
  _where(raw, p) {
    this.whT = (this.whT || 0) - raw; if (this.whOn > 0) { this.whOn -= raw; if (this.whOn <= 0) show(this.place, false); } if (this.film || this.pick || this.shopUp || G.titled) return; const v = p.mode === 'ride' ? p.vehicle : null; if (v !== this.whV) { this.whV = v; if (v?.K?.name) { set(this.place, v.K.name); show(this.place, true); this.whOn = 3; } } if (this.whT > 0) return; this.whT = 0.7; const a = G.inside?.name || area(p.x, p.z); if (a && a !== this.whA) { if (this.whA !== undefined || G.time > 4) { if (this.whOn > 1) return; set(this.place, a); this._again(this.place); show(this.place, true); this.whOn = 3.2; } this.whA = a; } else if (!a) this.whA = null;
  }
  _bars(raw, p) {
    const B = this.bar, f = (b, v) => css(b.i, 'transform', `scaleX(${sat(v).toFixed(3)})`); this.hpS = damp(this.hpS ?? 1, p.hp / p.maxHp, 9, raw); f(B.hp, this.hpS); cls(B.hp.b, 'low', p.hp < p.maxHp * 0.3); f(B.st, p.stamina / 100); f(B.fo, p.focus / 100);
    const v = p.mode === 'ride' && p.vehicle ? Math.abs(p.vehicle.speed ?? Math.hypot(p.vehicle.vx, p.vehicle.vz)) : p.mode === 'ski' ? p.speed : 0; this.spd = v > 4.2 || (this.spd && v > 1.2); show(this.speed, this.spd); if (this.spd) set(this.speedB, String(Math.round(v * 3.6)));
  }
  _prompts(p) {
    const L = G.interact?.prompts || [], off = this.pick || this.shopUp || G.scene2d || this.film || G.phone?.isOpen; for (let i = 0; i < 3; i++) { const e = this.pEls[i], q = off ? null : L[i]; show(e, !!q); if (!q) continue; set(e.t, q.label); const k = keyName(q.key); if (e.key !== k) { e.key = k; e.k.replaceChildren(cap(q.key)); e.act = q.key; } if (e.hold !== !!q.hold) { e.hold = !!q.hold; } css(e.i, 'transform', `scaleX(${q.hold ? sat(q.t).toFixed(2) : 0})`); }
  }
  /** Things that sit on the picture: called after the camera has moved. */
  late(raw) {
    const c = G.camera, p = G.player, W = this.w, H = this.h, e0 = c.projectionMatrix.elements, off = this.film || G.paused || this.mode === 'off'; const at = (x, y, z) => { V.set(x, y, z).applyMatrix4(c.matrixWorldInverse); const d = -V.z, k = 1 / Math.max(0.05, Math.abs(d)); return { sx: (V.x * e0[0] * k * 0.5 + 0.5) * W, sy: (-V.y * e0[5] * k * 0.5 + 0.5) * H, d }; };
    for (let i = this.barks.length - 1; i >= 0; i--) { const b = this.barks[i], n = b.p; b.t -= G.paused ? 0 : raw; if (b.t <= 0 || n.removed) { b.e.remove(); this.barks.splice(i, 1); continue; } const h = n.mode === 'down' ? 0.7 : n.mode === 'sit' ? 1.45 : 1.98, q = at(n.x, n.y + h, n.z), l = Math.hypot(n.x - p.x, n.z - p.z), on = !off && q.d > 0.4 && l < 26 && q.sx > 0 && q.sx < W && q.sy > 0 && q.sy < H; show(b.e, on); if (on) { b.e.style.transform = `translate(${q.sx.toFixed(1)}px,${q.sy.toFixed(1)}px) translate(-50%,-100%)`; css(b.e, 'opacity', sat((26 - l) / 8).toFixed(2)); } }
    for (const m of this.marks) {
      const o = m.ref || m, x = o.x, z = o.z; if (x === undefined || (m.ref && (m.ref.removed || m.ref.gone))) { m.el?.classList.add('gone'); if (m.el) m.el._c_gone = true; continue; } const l = Math.hypot(x - p.x, z - p.z); let on = !off && !m.hidden; if (m.small) on &&= l < 70 && !(o.ko || o.dead) && !m.map; else if (m.quiet) on &&= l < 34 && l > 3; else on &&= l > 1.6; if (m.map && !m.quiet && !m.route) on = false;
      if (!on) { if (m.el) show(m.el, false); continue; } if (!m.el) this._pin(m); const y = m.ref ? o.y + (o.seats ? 2.3 : o.mode === 'down' ? 1 : 2.12) : m.y ?? G.world.topAt(x, z) + 1.6, q = at(x, y, z); let a = null; if (!m.small) { const mx = 64 * this.k + 20, my = 96 * this.k + 20; if (q.d < 0.3 || q.sx < mx || q.sx > W - mx || q.sy < my || q.sy > H - my) { if (!(m.route || m.edge || m.tone === 'red' && !m.quiet)) { show(m.el, false); continue; } let dx = q.sx - W / 2, dy = q.sy - H / 2; if (q.d < 0.3) { dy = Math.max(Math.abs(dy), H * 0.4); } const k = Math.min((W / 2 - mx) / Math.max(1, Math.abs(dx)), (H / 2 - my) / Math.max(1, Math.abs(dy))); a = Math.atan2(dy, dx); q.sx = W / 2 + dx * k; q.sy = H / 2 + dy * k; } } else if (q.d < 0.3) { show(m.el, false); continue; }
      show(m.el, true); cls(m.el, 'edge', a !== null); if (a !== null) css(m.el, '--a', a.toFixed(2) + 'rad'); const s = m.small ? clamp(16 / Math.max(6, l), 0.55, 1.15) : 1; m.el.style.transform = `translate(${q.sx.toFixed(1)}px,${q.sy.toFixed(1)}px) translate(-50%,-${m.small ? 100 : 50}%) scale(${s.toFixed(2)})`; if (m.txt) set(m.txt, m.quiet ? m.label || '' : l > 12 ? far(l) : ''); if (m.txt) show(m.txt, !!m.txt._t); css(m.el, 'opacity', (m.small ? sat((70 - l) / 14) : l < 7 && a === null ? 0.55 : 1).toFixed(2));
    }
    const v = G.cam?.viewYaw || 0; for (const h of this.hurts) { h.t -= raw; css(h.e, 'opacity', sat(h.t / 0.5).toFixed(2)); if (h.t > 0) { const a = wrapAngle(Math.atan2(h.o.x - p.x, h.o.z - p.z) - v); h.e.style.transform = `rotate(${(-a).toFixed(3)}rad)`; } }
  }
  _pin(m) { const d = el('div', 'dot', m.letter ? m.letter : icon(m.icon || 'goal')), t = m.small ? null : el('span'); m.txt = t; m.el = el('div', `pin ${m.small ? 'tri ' : ''}${m.tone === 'dark' ? 'dark' : TONE[m.tone] || ''}`, d, t); if (m.small) d.replaceChildren(icon('foe')); this.world.append(m.el); }

  // ---- choosing a weapon ---------------------------------------------------------------------------------------------------------------
  _wheel(p) {
    const w = p.wheel; if (!w) { if (this.wh) { this.wh.remove(); this.wh = null; } return; } const L = w.list, n = L.length; if (!this.wh) {
      const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '-150 -150 300 300'); s.setAttribute('class', 'disc'); this.segs = L.map((id, i) => { const g = document.createElementNS(NS, 'g'), P = document.createElementNS(NS, 'path'), a0 = (i - 0.5) / n * 6.2832 - 1.5708 + 0.018, a1 = (i + 0.5) / n * 6.2832 - 1.5708 - 0.018, q = (r, a) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`; P.setAttribute('d', `M${q(78, a0)}A78 78 0 0 1 ${q(78, a1)}L${q(146, a1)}A146 146 0 0 0 ${q(146, a0)}Z`); P.setAttribute('class', 'seg'); const am = i / n * 6.2832 - 1.5708, ic = icon(id, 40); ic.setAttribute('x', Math.cos(am) * 112 - 20); ic.setAttribute('y', Math.sin(am) * 112 - 20); g.append(P, ic); s.append(g); return { g, P, id }; });
      this.whB = el('b'); this.whS = el('span'); this.wh = el('div', 'wheel', el('div', 'bg'), s, el('div', 'mid', this.whB, this.whS)); this.hud.append(this.wh); this.whSel = null; }
    if (this.whSel === w.sel) return; this.whSel = w.sel; for (const q of this.segs) { const own = !!p.inv[q.id]; q.P.setAttribute('class', 'seg' + (q.id === w.sel ? ' sel' : own ? '' : ' none')); q.g.setAttribute('class', own ? '' : 'no'); } const W = WEAPONS[w.sel], v = p.inv[w.sel]; set(this.whB, W.name); set(this.whS, W.gun ? `${v?.mag ?? 0} loaded, ${v?.ammo ?? 0} more` : W.thrown ? 'Throw' : W.breaks ? 'Hits once' : ''); G.audio?.play?.('ui_move', { vol: 0.3 });
  }
}
