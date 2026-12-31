// What can be done inside: buying, eating, drinking, games in the bar, sleeping, changing clothes, hiring a boat, selling what fell off a lorry.
// Rooms come and go with the player (events room-open and room-close). Their names and anchors: docs/SYSTEMS.md. Kåre's yard is in garage.js, the tables are in wares.js.
import { G } from '../../core/G.js';
import { WEAPONS } from '../../player/combat.js';
import { site } from '../../world/layout.js';
import { hud } from '../director.js';
import { later } from '../travel.js';
import { robbery } from './robbery.js';
import { Yard } from './garage.js';
import { arms, cups, dance } from './bar.js';
import { FOOD, DRINK, MENU, GOODS, GEAR, PHARMACY, OUTFIT, HIRE, hours } from './wares.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)], say = (who, text, sec = 2.8) => hud().subtitle?.(who, text, sec), kr = (n) => G.economy.fmt(n), out = (q, d) => ({ ...q, x: q.x + Math.sin(q.rot || 0) * d, z: q.z + Math.cos(q.rot || 0) * d });
/** The invented business a room belongs to, or null. Rooms of landmarks carry something else in .site. */
export const siteOf = (r) => (typeof r?.site === 'string' && site[r.site]) || null;

export class Places {
  constructor(acts) {
    this.acts = acts; this.rooms = new Map(); this.closed = {}; this.owned = { tarjei: [0], ida: [0] }; this.arm = 0; this.cup = 0; this.kept = []; this.last = {}; this.hired = null; this.t = 0; this.yard = new Yard(acts);
    G.events.on('room-close', (r) => this._shut(r)); G.events.on('arrested', () => { this.kept = Object.keys(G.player?.inv || {}).filter((k) => k !== 'fists'); });
  }
  get() { return { owned: this.owned, arm: this.arm, cup: this.cup, closed: this.closed, kept: this.kept, yard: this.yard.get() }; }
  set(v) { if (!v) return; this.owned = v.owned || this.owned; this.arm = v.arm || 0; this.cup = v.cup || 0; this.closed = v.closed || {}; this.kept = v.kept || []; this.yard.set(v.yard); }
  /** Vehicles the player owns or has hired, for the map. */
  mine() { const L = this.yard.mine(); if (this.hired && !this.hired.v.removed) L.push(this.hired.v); return L; }

  update(dt) {
    this.yard.update(dt); this._hire(dt); this.t -= dt; if (this.t > 0) return; this.t = 0.4; const p = G.player, all = G.rooms?.list; if (!all) return;
    for (const r of all) { if (r.house === undefined && r.kind === 'school') continue; const near = Math.hypot(r.x - p.x, r.z - p.z) < r.R + 14, on = this.rooms.get(r); if (near && (!on || on.n !== this._count(r))) { if (on) this._shut(r); this.rooms.set(r, { n: this._count(r), list: this._open(r) }); } else if (!near && on) this._shut(r); }
    // somebody has their hands up behind the counter: only an invented business can be robbed
    const r = G.rooms.room, c = r && (r.clerk || r.bartender); if (c && c.act?.k === 'handsup' && siteOf(r) && !G.safe?.(p.x, p.z) && this.acts.free && !this.shut(r) && robbery.can(r)) this.acts.start(robbery, r);
  }
  /** Anchors grow while a house is being furnished. */
  _count(r) { let n = 0; for (const k in r.anchors) n += Array.isArray(r.anchors[k]) ? r.anchors[k].length : 1; return n; }
  _shut(r) { const on = this.rooms.get(r); if (!on) return; for (const i of on.list) G.interact.remove(i); this.rooms.delete(r); }
  /** Closed for the day, because somebody robbed it. */
  shut(r) { return this.closed[r.id] >= G.day; }
  staff(r) { const c = r.clerk || r.bartender; return c && !c.removed ? c : null; }

  _open(r) {
    const L = [], a = r.anchors || {}, S = siteOf(r), sells = S?.sells || r.sells, able = () => { const c = this.staff(r); return this.acts.free && !this.shut(r) && !(c && (!c.able || (c.act && c.act.k !== 'gawk'))); };
    const add = (q, label, act, o = {}) => { if (!q) return; const i = G.interact.add({ x: q.x, y: (q.floor ?? q.y) + 1, z: q.z, r: 1.7, key: 'use', prio: 2, label, when: able, act, ...o }); L.push(i); return i; };
    /** Something that is sold: outside of the opening hours the same place says when to come back. */
    const sell = (q, label, act, o = {}) => add(q, () => { const h = hours(r); return h.open ? (typeof label === 'function' ? label() : label) : `Closed until ${String(h.from).padStart(2, '0')}:00`; }, () => { if (hours(r).open) act(); else G.audio?.play('ui_error', { vol: 0.4 }); }, o);
    const till = a.till || (a.clerk && out(a.clerk, 1.4)) || a.customers?.[0] || (r.kind === 'lobby' && a.entry ? out(a.entry, 2.5) : null);
    for (const s of [...(a.stools || []), ...(a.seats || [])]) add(s, 'Sit down', () => { const p = G.player; if (p.mode === 'foot') p.sit({ ...s, y: s.floor ?? s.y }); }, { r: 1.05, prio: 0, when: () => this.acts.free && !(s.taken && !s.taken.removed && s.taken.seatRef === s) && G.player.mode === 'foot' });
    if (r.kind === 'safehouse') { const free = () => this.acts.free && !G.police?.level, bed = a.bed || (a.entry && out(a.entry, 1.5)); add(bed, 'Sleep', () => this.sleep(), { when: free, r: 2 }); add(a.wardrobe || (bed && out(bed, 1.8)), 'Change clothes', () => this.wardrobe(), { when: free, r: 1.8 }); add(a.safe || a.cook, 'Save', () => { G.save?.write(true); hud().note?.('Saved', { icon: 'home', tone: 'good' }); }, { when: free }); return L; }
    if (r.kind === 'garage' && S) { add(till, () => this.yard.label(), () => this.yard.desk(), { r: 2.2 }); return L; }
    if (r.kind === 'bank' && S) { sell(till, 'Ask about an account', () => say('Bank clerk', G.missions?.done.has('heist') ? 'We no longer serve people with rucksacks.' : 'The minimum deposit is one yacht.', 3), { r: 2.2 }); return L; }
    if (r.kind === 'lobby') { add(till, S ? `Take a room, ${kr(1900)}` : 'Ask for a room', () => { if (!S) return say('Receptionist', 'We are full. There is a very good hotel by the harbour.', 3); if (G.economy.spend(1900, S.name)) this.sleep(); }, { r: 2.3 }); if (S) add(till, 'Order something', () => this.order(r, MENU.hotel), { r: 2.3, key: 'talk' }); return L; }
    if (r.kind === 'office' || r.kind === 'depot') return L; // the parcel round is on the list of jobs
    if (S?.sells === 'boats') { sell(till, () => (this.hired ? 'Give the boat back' : 'Hire a boat'), () => this.boats(r), { r: 2.3 }); return L; }
    const menu = MENU[r.id] || MENU[sells] || (r.kind === 'bar' ? MENU.bar : null), bar = r.kind === 'bar' ? (a.bartender ? out(a.bartender, 1.35) : till) : till;
    if (menu) { sell(bar, () => { const l = this.last[r.id]; return l && !G.player.busy ? `Another ${this.name(l).toLowerCase()}, ${kr((FOOD[l] || DRINK[l])[1])}` : 'Order something'; }, () => (this.last[r.id] ? this.serve(this.last[r.id], r) : this.order(r, menu)), { r: 2.3 }); add(bar, 'See the menu', () => this.order(r, menu), { r: 2.3, key: 'talk', when: () => able() && !!this.last[r.id] && hours(r).open }); }
    else { const f = { gear: ['See what he has', () => this.gear(r)], pharmacy: ['Buy medicine', () => this.pharmacy(r)] }[sells] || (S?.sells === 'clothes' ? ['Look at the clothes', () => this.clothes(r)] : GOODS[r.id] || GOODS[sells] ? ['Have a look round', () => this.goods(r, GOODS[r.id] || GOODS[sells])] : null); if (f) sell(till, f[0], f[1], { r: 2.2 }); }
    if (r.kind === 'bar' && S) {
      const t = a.tables || [], w = t[0] || a.stools?.[0], c = t[1] || t[2], open = () => able() && hours(r).open; add(w, () => `Arm wrestle, ${kr(arms.next(this)[1])}`, () => this.acts.start(arms, r), { r: 1.9, prio: 3, when: open }); add(c, () => `Drinking contest, ${kr(cups.next(this)[1])}`, () => this.acts.start(cups, r), { r: 1.9, prio: 3, when: open }); const f = a.dance?.[0] || a.stand?.[0]; add(f, 'Dance', () => this.acts.start(dance, r), { r: 2.4, prio: 1, when: open });
    }
    if (r.id === 'hospital') add(till, `Get patched up, ${kr(450)}`, () => { const p = G.player; if (p.hp > 96 && p.drunk < 0.1) return say('Nurse', 'You are fine. It is only your face.', 2.6); if (!G.economy.spend(450, 'Hospital')) return; p.heal(100); p.drunk = 0; say('Nurse', pick(['Do not sneeze until Thursday.', 'No diving, no fighting, no football. See you tomorrow.'])); }, { r: 2.3 });
    if (r.id === 'police') add(till, () => (this.kept.length ? `Collect your things, ${kr(900)}` : 'Say hello'), () => { if (!this.kept.length) return say('Officer', pick(['We were just talking about you.', 'If it is about the seagulls, take a number.'])); if (!G.economy.spend(900, 'Storage fee')) return; for (const k of this.kept) G.player.give(k); this.kept = []; say('Officer', 'Sign here. And here. And please do not use it here.', 3); }, { r: 2.3 });
    return L;
  }

  // ---- eating and drinking --------------------------------------------------------------------------------------------------------------
  name(id) { return (FOOD[id] || DRINK[id])?.[0] || id; }
  order(r, menu) { return hud().shop?.({ title: r.name, items: menu.map((id) => { const f = FOOD[id], q = f || DRINK[id]; return { id, name: q[0], price: q[1], note: f ? (f[2] > 45 ? 'Filling' : '') : id === 'coffee' || id === 'water' ? 'Clears the head' : '' }; }), buy: (i) => this.serve(i.id, r) || 'One thing at a time' }); }
  /** One of something. free: somebody else pays. */
  serve(id, r, free = false) {
    const p = G.player, f = FOOD[id], q = f || DRINK[id]; if (!q || p.busy > 0) return false; if (!free && !G.economy.spend(q[1], q[0])) return false; if (r && !free) this.last[r.id] = id; const b = r && this.staff(r); b?.char?.play?.('serve_bar', { fade: 0.2, upper: true }); G.audio?.play(f ? 'cash_in' : 'pour', { vol: 0.5 }); const item = q[f ? 3 : 2], sit = p.mode === 'sit'; if (item) p.take(item);
    if (f) { if (id === 'icecream' || id === 'hotdog') p.char?.play(`eat_${id}`, { upper: true, fade: 0.2 }); p.busy = Math.max(p.busy, 0.5); G.after(1, () => { p.eat(f[2]); G.audio?.play('gulp', { vol: 0.4 }); }); } else { p.char?.play(id === 'shot' ? 'drink_shot' : 'drink_beer', { upper: true, fade: 0.2 }); if (!sit) p.busy = Math.max(p.busy, 0.4); G.after(1, () => { G.audio?.play('gulp', { vol: 0.6 }); p.drink(id); if (p.drunk > 0.75 && b?.able && R() < 0.5) b.say(pick(['Last one for you, champion.', 'The floor is over there. You will find it.']), 2.4); }); }
    if (item) G.after(2.8, () => { if (p.held === item) p.take(p.weapon === 'fists' || WEAPONS[p.weapon]?.gun ? null : WEAPONS[p.weapon]?.item || null); }); return true;
  }

  // ---- shops -------------------------------------------------------------------------------------------------------------------------------
  goods(r, T) { hud().shop?.({ title: r.name, items: T.map(([name, price, note]) => ({ id: name, name, price, note })), buy: (i) => { if (!G.economy.spend(i.price, i.name)) return 'Too expensive'; const p = G.player; p.items[i.id] = (p.items[i.id] || 0) + 1; p.stats.vanity = (p.stats.vanity || 0) + i.price; G.audio?.play('cash_in', { vol: 0.5 }); G.events.emit('bought', { id: i.id }); if (R() < 0.4) this.staff(r)?.say?.(pick(['A good choice. They all are.', 'Do you want the receipt? Nobody wants the receipt.', 'It suits you. It would suit anybody.']), 2.4); return true; } }); }
  gear(r) { hud().shop?.({ title: r.name, items: () => GEAR.map(([id, name, price, note, n], i) => { const has = !!G.player.inv[id], more = i === GEAR.length - 1; return { id: i, name, price: has && !n ? 0 : price, note, owned: has && !n, disabled: more && !has }; }), buy: (i) => { const [id, name, price, , n] = GEAR[i.id]; if (i.owned) return 'You have one'; if (i.disabled) return 'First you need the gun'; if (!G.economy.spend(price, name)) return 'Too expensive'; G.player.give(id, n); G.audio?.play('cash_in', { vol: 0.5 }); G.events.emit('bought', { id }); return true; } }); }
  pharmacy(r) { hud().shop?.({ title: r.name, items: PHARMACY.map(([id, name, price, note]) => ({ id, name, price, note })), buy: (i) => { if (!G.economy.spend(i.price, i.name)) return 'Too expensive'; const p = G.player; if (i.id === 'pill') p.heal(60); else if (i.id === 'plaster') p.heal(20); else if (i.id === 'head') p.drunk = Math.min(p.drunk, 0.1); G.audio?.play('cash_in', { vol: 0.5 }); return true; } }); }
  /** Skippertak sells the outfits, the wardrobe at home has what is already paid for. */
  clothes(r) { this._wear(r.name, false); }
  wardrobe() { this._wear('Wardrobe', true); }
  _wear(title, mine) { const V = G.leads, id = V.current, all = V.outfits[id] || [], own = this.owned[id]; hud().shop?.({ title, wear: mine, items: () => all.map((o, i) => ({ id: i, name: o?.name || 'Outfit', price: own.includes(i) ? 0 : OUTFIT[id][i] ?? 490, owned: own.includes(i), tag: V.saved[id].outfit === i ? 'Wearing it' : own.includes(i) ? 'Yours' : '' })).filter((q) => !mine || q.owned), hover: (i) => { if (i && all[i.id]?.look) G.player.setLook(all[i.id].look); }, close: () => G.player.setLook(V.look()), buy: (i) => { if (!own.includes(i.id)) { if (!G.economy.spend(i.price, i.name)) return 'Too expensive'; own.push(i.id); G.events.emit('bought', { id: 'outfit' }); } V.wear(i.id); return true; } }); }

  // ---- boats by the hour --------------------------------------------------------------------------------------------------------------------
  boats(r) {
    if (this.hired) return this._back(true); hud().shop?.({ title: r.name, note: 'Two hours. Bring it back in one piece', once: true, items: HIRE.map(([id, name, price, note, i]) => ({ id: i, name, price, note })), buy: (i) => { const [kind, name, price] = HIRE[i.id], v = G.moor?.spawn('Dønning', kind, i.id, { locked: false }); if (!v) return 'That one is out'; if (!G.economy.spend(price, name)) return 'Too expensive'; v.owner = 'player'; v.persist = true; this.hired = { v, kind, until: G.day * 24 + G.tod + 2, mark: hud().marker?.({ ref: v, icon: 'boat', label: name, route: true }) }; say(this.staff(r)?.name || 'Dønning', 'She is at the jetty. The pointed end goes first.', 3); return true; } });
  }
  _back(ok) { const h = this.hired; if (!h) return; this.hired = null; h.mark?.remove?.(); const v = h.v, whole = !v.removed && v.hp > 700, near = !v.removed && site.boats && Math.hypot(v.x - site.boats.x, v.z - site.boats.z) < 260; v.owner = null; v.persist = false; if (ok && whole && near) { say('Dønning', 'The same number of holes. Thank you.', 2.6); return; } const fee = Math.min(G.economy.cash, whole ? 400 : 1500); if (fee) G.economy.add(-fee, 'Dønning Båtutleie'); say('Dønning', near ? 'She had fewer holes this morning.' : 'I will go and fetch her myself, then.', 3); }
  _hire() { const h = this.hired; if (!h) return; if (h.mark && G.player.vehicle === h.v) { h.mark.remove?.(); h.mark = null; hud().help?.('Bring the boat back to Dønning within two hours', 5, 'hire'); } if (h.v.removed || h.v.sunk || h.v.dead || (G.day * 24 + G.tod > h.until && G.player.vehicle !== h.v)) this._back(false); }

  // ---- a bed ---------------------------------------------------------------------------------------------------------------------------------
  async sleep() {
    if (this.napping) return; this.napping = true; try {
      const L = [['Until the morning', 7.5], ['Until noon', 12], ['Until the bars fill up', 17], ['Until dark', 22.5]].filter(([, h]) => Math.abs(h - G.tod) > 0.7), i = await hud().choice([...L.map(([label]) => ({ label })), { label: 'Stay awake' }], { block: true }); if (i === undefined || i === null || i >= L.length) return;
      const p = G.player; G.scene2d = true; p.busy = 3; await G.fade(1, 0.9); later((L[i][1] - G.tod + 24) % 24); p.heal(100); p.stamina = p.focus = 100; p.drunk = 0; p.busy = 0; G.weather?.snap?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); G.ai?.crowd?.fill?.(); G.scene2d = false; G.save?.write(true); G.events.emit('slept', { to: L[i][1] }); await new Promise((r) => setTimeout(r, 400)); await G.fade(0, 1);
    } finally { this.napping = false; G.scene2d = false; }
  }
}
void FOOD;
