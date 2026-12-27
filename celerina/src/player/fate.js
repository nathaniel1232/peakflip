// What happens when it goes wrong: knocked out, arrested, or one drink too many. Never a dead end, always a new start somewhere.
import { G } from '../core/G.js';
import { landmark, SPOTS } from '../world/layout.js';

const front = (id, d = 7) => { const l = landmark[id]; return { x: l.x + Math.sin(l.rot) * (l.d / 2 + d), z: l.z + Math.cos(l.rot) * (l.d / 2 + d), yaw: l.rot }; };
// where a long evening can end
const MORNINGS = [
  () => ({ ...front('pizNair', 9), text: 'Piz Nair, 3022 metres. You have no idea how.' }), () => ({ x: 1250, z: 985, yaw: 1, text: 'The middle of the lake. Somebody gave you a blanket.' }), () => ({ ...front('church', 5), text: 'In front of the church. The priest left a coffee.' }),
  () => ({ ...front('sangian', 7), text: 'San Gian, five kilometres from the bar. One of your skis is missing. No, there it is.' }), () => ({ ...front('jump', 12), text: 'The old ski jump. You hope you did not.' }), () => ({ ...front('suvrettahouse', 12), text: 'The Suvretta Castle. A waiter asks for your room number.' }), () => ({ ...front('glunahut', 8), text: 'Glüna hut. You seem to have washed the dishes.' }),
];
export class Fate {
  constructor() { this.busy = false; const E = G.events; for (const t of ['ko', 'death']) E.on(t, (e) => { if (e.target === G.player) this.hurt(); }); E.on('arrested', () => this.arrested()); E.on('blackout', () => this.blackout()); }
  async _out(slow = true) { this.busy = true; const p = G.player; p.surrendered = false; p.focusOn = false; if (slow) G.slow(0.35, 1.6); G.audio?.music?.set?.('none'); await new Promise((r) => setTimeout(r, slow ? 1500 : 500)); await G.fade(1, 1.1); if (p.vehicle) G.vehicles?.exit?.(p, { instant: true }); if (p.mode === 'lift') G.lifts?.drop?.(p); G.police?.clear?.('respawn'); }
  async _in(q, text, sub) {
    const p = G.player, y = G.world.topAt(q.x, q.z); p.revive(); p.char?.revive?.(); if (p.char) { p.char.dead = false; } p.mode = 'foot'; p.downT = 0; p.stamina = 100; p.place(q.x, y, q.z, q.yaw || 0); p.foot.reset(q.x, q.z, q.yaw || 0, y); if (p.char?.rag) p.char.reset?.(); p._gear(); p.ko = p.dead = false; G.cam.cut(); G.ai?.crowd?.fill?.(); G.weather?.snap?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); await new Promise((r) => setTimeout(r, 900)); G.hud?.banner?.(text, sub, 'info'); await G.fade(0, 1.2); this.busy = false;
  }
  _later(h) { G.tod += h; while (G.tod >= 24) { G.tod -= 24; G.day++; G.events.emit('day', { day: G.day }); } }
  async hurt() { if (this.busy || G.missions?.lost?.('hurt')) return; await this._out(); const cost = Math.min(600, Math.round((G.economy?.cash || 0) * 0.12)); if (cost) G.economy.add(-cost, 'Klinik Gips'); this._later(3); G.events.emit('respawn', { why: 'hurt' }); await this._in(front('clinic', 6), 'Klinik Gips', cost ? `Bill: ${G.economy.fmt(cost)}` : 'Nothing broken'); }
  async arrested() { if (this.busy || G.missions?.lost?.('arrested')) return; const p = G.player; p.char?.play?.('hands_up', { fade: 0.2, hold: true }); p.busy = 3; await this._out(false); const e = G.economy, fine = Math.min(1500, 60 + Math.round((e?.cash || 0) * 0.18)); if (e) { e.add(-Math.min(fine, e.cash), 'Fine'); e.loot = []; } for (const k of Object.keys(p.inv)) if (!['fists', 'snowball', 'pole'].includes(k)) delete p.inv[k]; p.weapon = 'x'; p.equip('fists'); this._later(5); G.events.emit('respawn', { why: 'arrested' }); await this._in(front('police', 6), 'Released', 'They kept your weapons and your loot'); }
  async blackout() { if (this.busy) return; if (G.missions?.active && !G.missions.allowDrunk) { G.player.drunk = 0.75; return; } const p = G.player; p.char?.play?.('sleep_ground', { fade: 0.5, hold: true }); p.busy = 4; await this._out(false); let i = Math.floor(Math.random() * MORNINGS.length); if (i === this._m) i = (i + 1) % MORNINGS.length; this._m = i; const q = MORNINGS[i](), h = G.tod, to = 7 + Math.random() * 2.5; this._later(to > h ? to - h : to + 24 - h); const lost = Math.min(180, Math.round((G.economy?.cash || 0) * 0.1)); if (lost) G.economy.add(-lost, 'Last night'); p.drunk = 0.18; G.events.emit('respawn', { why: 'blackout' }); await this._in(q, 'The next morning', q.text); }
}
void SPOTS;
