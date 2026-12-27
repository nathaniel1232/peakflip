// Creative mode: no story and no bills. Any place, any weapon, any vehicle, any weather. The saved game is neither read nor written here.
import { G } from '../core/G.js';
import { landmark, pisteById, WORLD } from '../world/layout.js';
import { SUMMITS } from './travel.js';
import { WEAPONS } from '../player/combat.js';
import { Toybox } from '../ui/toybox.js';
import { el, cap } from '../ui/dom.js';

const door = (id, d = 8) => () => { const l = landmark[id]; return { x: l.x + Math.sin(l.rot) * (l.d / 2 + d), z: l.z + Math.cos(l.rot) * (l.d / 2 + d), yaw: l.rot }; };
const run = (id, s = 30) => () => { const a = pisteById[id].path.at(s, {}); return { x: a.x, z: a.z, yaw: Math.atan2(a.tx, a.tz), ski: true }; };
/** { id, name, icon, at() }: the valley first, then the mountain with skis on. */
export const PLACES = [
  ['square', 'Village square', 'flag', () => ({ x: 905, z: 612, yaw: 1.5 })], ['fair', 'Funfair', 'star', door('fair', -3)], ['quarter', 'Lake quarter', 'flag', () => ({ x: 1010, z: 640, yaw: 1.5 })], ['vollgas', 'Bar Vollgas', 'bar', door('vollgas')], ['palace', 'Sternberg Palace', 'bag', door('palace')], ['bank', 'Bank Edelweiss', 'bank', door('bank')], ['whiteturf', 'The frozen lake', 'race', door('whiteturf', 12)], ['heliport', 'Heliport', 'heli', door('heliport', 6)],
  ['station', 'Train station', 'lift', door('station')], ['funibase', 'Funicular', 'lift', door('funibase')], ['garage', 'Garage Bieri', 'garage', door('garage')], ['police', 'Police station', 'police', door('police')], ['jump', 'Old ski jump', 'piste', door('jump', 14)], ['suvrettahouse', 'Suvretta Castle', 'bag', door('suvrettahouse')],
  ['signalbase', 'Signal cable car', 'lift', door('signalbase')], ['celbase', 'Celerina gondola', 'lift', door('celbase')], ...SUMMITS.map((s) => [s.id, s.id === 'top-nair' ? 'Piz Nair summit' : s.name, 'piste', s.at]), ['park', 'Snow park', 'piste', run('park', 12)], ['corviglia', 'Corviglia', 'piste', run('chantarella', 20)],
  ['marguns', 'Marguns', 'lift', door('marguns')], ['hutte', 'Alp Giop hut', 'nonna', door('hutte', 5)], ['paradiso', 'Il Paradis', 'nonna', door('paradiso', 5)], ['glunahut', 'Glüna hut', 'nonna', door('glunahut', 5)],
].map(([id, name, icon, at]) => ({ id, name, icon, at }));
const EDGE = WORLD.half - 24, idle = (ms) => new Promise((r) => setTimeout(r, ms));

export class Creative {
  constructor() { this.safe = true; this.boom = false; this.slow = 1; this.weather = 'clear'; this.cars = []; this.going = false; this.box = new Toybox(this, document.getElementById('ui') || document.body); }

  /** The nearest spot to stand on: not in a wall, not in a tree, not under a roof. */
  free(x, z) {
    const P = G.physics, W = G.world; for (let i = 0; i < 110; i++) { const a = i * 2.4, r = Math.sqrt(i) * 1.7, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (Math.abs(px) > EDGE || Math.abs(pz) > EDGE) continue; const y = W.topAt(px, pz); if (P.raycast(px, y + 45, pz, 0, -1, 0, { max: 44.6, terrain: false })) continue; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => P.clearLine(px, y + 1, pz, px + dx * 0.8, y + 1, pz + dz * 0.8))) return { x: px, y, z: pz }; }
    x = Math.max(-EDGE, Math.min(EDGE, x)); z = Math.max(-EDGE, Math.min(EDGE, z)); return { x, y: W.topAt(x, z), z };
  }
  /** Any point on the map. Up on the mountain you arrive on your skis, looking down the piste if there is one. */
  spot(x, z) { const q = this.free(x, z), p = G.player, run = G.pisteNear(q.x, q.z, 45), n = run?.path.near(q.x, q.z, 60), a = n && run.path.at(n.s, {}); return { ...q, yaw: a ? Math.atan2(a.tx, a.tz) : p.yaw, ski: !!a || p.mode === 'ski' || q.y > 130 }; }
  visit(place) { const q = place.at(); return this.go({ ...q, ...this.free(q.x, q.z), id: place.id }); }
  async go(q) {
    if (this.going || !q || G.fate?.busy) return false; this.going = true; const p = G.player; G.audio?.play?.('whoosh', { vol: 0.5, rate: 0.7 }); await G.fade(1, 0.14);
    try {
      if (G.activities?.active) G.activities.stop?.('You left'); this._loose(); const yaw = q.yaw ?? p.yaw; p.mode = 'foot'; p.place(q.x, q.y, q.z, yaw); if (q.ski) p.toSkis(true); p._gear(); const n = G.leads?.partner; if (n && !n.removed) { const f = this.free(q.x + Math.cos(yaw) * 2, q.z - Math.sin(yaw) * 2); n.place(f.x, f.y, f.z, yaw); }
      G.cam.yaw = yaw; G.cam.cut(); G.ai?.crowd?.fill?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); G.events.emit('travel', { to: q.id || 'spot', how: 'creative' }); await idle(180);
    } finally { await G.fade(0, 0.3); this.going = false; } return true;
  }
  /** Out of whatever holds the player: a car, a lift, a chair, the ground. */
  _loose() { const p = G.player; if (p.vehicle) G.vehicles?.exit?.(p, { instant: true }); if (p.mode === 'lift') G.lifts?.drop?.(p); if (p.mode === 'sit') p.stand?.(); p.script = null; p.lock = null; if (p.dead || p.ko || p.mode === 'down') { p.revive(); p.char?.reset?.(); p.downT = 0; p.mode = 'foot'; } }
  /** To the spot in the middle of the screen. */
  there() { const c = G.camera.position, d = G.cam.dir, p = G.player, h = G.physics.raycast(c.x + d.x * 5, c.y + d.y * 5, c.z + d.z * 5, d.x, d.y, d.z, { max: 4500, ignore: p }); if (!h) { G.hud?.help?.('Look at the ground or a mountain first', 2.5); return; } this.go({ ...this.free(h.x, h.z), yaw: G.cam.viewYaw, ski: p.mode === 'ski' }); }

  fly(on = G.player.mode !== 'fly', skis = false) {
    const p = G.player; if (this.going || on === (p.mode === 'fly')) return; if (on) { const v = [p.vx, p.vy, p.vz]; this._loose(); p.hold('fly', 'foot'); [p.vx, p.vy, p.vz] = v; p.vy = Math.max(p.vy, 5); p.sneak = p.guard = false; G.audio?.play?.('whoosh', { vol: 0.4, rate: 0.8 }); G.hud?.help?.('{jump} up  {crouch} down  {sprint} faster  {fly} let go', 5, 'fly'); return; }
    const v = [p.vx, p.vy, p.vz]; p.mode = 'foot'; p.foot.reset(p.x, p.z, p.yaw, p.y); p.foot.vx = v[0]; p.foot.vz = v[2]; if (skis && p.toSkis(true)) { p.ski.vx = v[0]; p.ski.vz = v[2]; } p._gear();
  }

  /** A new vehicle next to the player, who sits in it right away. */
  car(kind) {
    const V = G.vehicles, p = G.player, K = V?.kinds[kind]; if (!K || this.going || G.fate?.busy) return null; this._loose(); if (p.mode !== 'foot') p.toFoot(true); const far = K.len / 2 + 2.4, y = p.y + 1; let best = null;
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, 3.14]) { const a = G.cam.viewYaw + turn, x = p.x + Math.sin(a) * far, z = p.z + Math.cos(a) * far, h = G.world.topAt(x, z, p.y + 3); if (Math.abs(h - p.y) < 3 && G.physics.clearLine(p.x, y, p.z, x + Math.sin(a) * K.len / 2, h + 1, z + Math.cos(a) * K.len / 2, p)) { best = { x, z }; break; } }
    const q = best || { x: p.x, z: p.z }, v = V.spawn(kind, q.x, q.z, G.cam.viewYaw, { y: p.y + 2 }); if (!v) return null; v.persist = true; v.mine = true; this.cars.push(v); while (this.cars.length > 6) { const o = this.cars.shift(); if (!o.removed && o !== p.vehicle && !o.people?.length) V.remove(o); } V.enter(p, v, 0, { instant: true }); G.cam.cut(); return v;
  }
  hand(id) { const p = G.player; if (p.vehicle) return; if (!p.inv[id]) p.give(id); p.equip(id); }
  hour(h) { G.tod = h; G.weather?.snap?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); }
  sky(kind) { this.weather = kind; if (kind === 'any') { G.weather.release(); G.weather.snap(); } else G.weather.force(kind, 1e9, true); G.mshadow?.refresh?.(); }
  get stars() { return G.police?.off ? -1 : G.police?.level || 0; }
  set stars(n) { const P = G.police; if (!P) return; if (n < 0) { P.set(0); P.off = true; } else { P.off = false; P.set(n); } }

  update(raw) {
    const p = G.player, I = G.input; this.box.update(raw); if (G.paused || G.titled) return; if (this.hint && ((this.hintT -= raw) <= 0 || this.box.isOpen)) { this.hint.remove(); this.hint = null; }
    if (this.safe) { p.invuln = Math.max(p.invuln, 0.5); if (p.hp < p.maxHp) p.hp = p.maxHp; if ((p.dead || p.ko) && !G.fate?.busy) p.revive(); } p.stamina = p.focus = 100; if (p.drunk > 1) p.drunk = 1;
    for (const id in WEAPONS) { const w = WEAPONS[id], h = p.inv[id] || p.give(id); if (w.gun) { h.mag = w.mag; h.ammo = w.mag; } }
    if (I.ui || G.fate?.busy || G.shopping || G.scene2d) return; if (I.pressed('toys')) this.box.open(); else if (I.pressed('fly')) this.fly(); else if (I.pressed('there')) this.there(); else if (p.mode === 'fly' && I.pressed('ride')) this.fly(false, true);
  }
  /** Three steps on the right side, gone as soon as the box has been opened. */
  intro() { const step = (n, t, ...k) => el('div', '', el('b', '', String(n)), el('p', '', el('strong', '', t), el('span', '', ...k))); this.hint = el('div', 'how', step(1, 'Take what you want', cap('toys'), ' places, weapons, vehicles, clothes, weather'), step(2, 'Go anywhere', cap('there'), ' the spot you look at ', cap('map'), ' click on the map'), step(3, 'Fly', cap('fly'), ' start and stop ', cap('jump'), ' up ', cap('crouch'), ' down ', cap('sprint'), ' faster')); (document.getElementById('ui') || document.body).append(this.hint); this.hintT = 22; }
}

export async function start() {
  const p = G.player, q = PLACES[0].at(); G.fade(1, 0.01); if (G.save) G.save.off = true; const c = G.creative = new Creative(); if (G.leads) { G.leads.free = true; G.leads.locked = null; } if (G.economy) G.economy.cash = 1e6; c.stars = -1; G.tod = 11; c.sky('clear'); p.toFoot(true); p.place(q.x, G.world.topAt(q.x, q.z), q.z, q.yaw); p._gear(); c.update(0); p.equip('fists');
  G.cam.yaw = q.yaw; G.cam.cut(); G.ai?.crowd?.fill?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); await idle(600); c.intro(); await G.fade(0, 1); return c;
}
