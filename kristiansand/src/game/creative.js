// Creative mode: no story and no bills. Any place, any weapon, any vehicle, any weather. The saved game is neither read nor written here.
import { G } from '../core/G.js';
import { WORLD, CITY, front } from '../world/layout.js';
import { EDGES, along } from '../world/roads.js';
import { bring, waterNear } from './travel.js';
import { WEAPONS } from '../player/combat.js';
import { Toybox } from '../ui/toybox.js';
import { el, cap } from '../ui/dom.js';

/** The middle of a named street, for bridges and tunnels: stands on the road, looks along it. */
const on = (name) => { const n = CITY.names.indexOf(name); let b = null; for (const e of EDGES) if (e.name === n && n > 0 && (!b || e.len > b.len)) b = e; if (!b) return front('torvet', 1); const q = along(b, b.len / 2, {}); return { x: q.x, y: q.y + 0.1, z: q.z, yaw: Math.atan2(q.tx ?? 0, q.tz ?? 1) }; };
/** In front of a place, looking at it: front() looks away from the door. */
const face = (id) => { const q = front(id, 2.5); return { ...q, yaw: q.yaw + Math.PI }; }, door = (s, loose) => s && { x: s.x, y: loose ? undefined : s.y, z: s.z, yaw: s.rot ?? s.yaw };
/** { id, name, icon, at() }: the centre first, then outwards. */
export const PLACES = [
  ['torvet', 'Torvet', 'town'], ['brottsjo', 'Bar Brottsjø', 'bar'], ['fishquay', 'Fiskebrygga', 'fish'], ['kilden', 'Kilden', 'stage'], ['fort', 'Christiansholm festning', 'fort'], ['bystranda', 'Bystranda', 'swim'], ['aquarama', 'Aquarama', 'swim'], ['home', 'Posebyen, Gudruns hus', 'home'], ['station', 'Railway station', 'train'], ['ferry', 'Ferry terminal', 'ferry'], ['police', 'Police station', 'police'],
  ['hospital', 'Hospital', 'heal'], ['kkg', 'KKG', 'school', () => door(G.kkg?.spots?.main) || face('kkg')], ['gimlehallen', 'Gimlehallen', 'ball'], ['uia', 'University', 'school'], ['stadium', 'Stadion', 'ball'], ['ravnedalen', 'Ravnedalen', 'tree'], ['baneheia', 'Baneheia', 'tree'], ['justvikbanen', 'Justvikbanen', 'ball', () => door(G.justvik?.pitch?.F?.spot(0, 26, Math.PI), true) || face('justvikbanen')], ['justvikkirke', 'Justvik kirke', 'church'], ['klut', 'Klut Bil og Båt', 'garage'], ['boats', 'Dønning Båtutleie', 'boat'], ['cannon', 'Møvik fort', 'fort'], ['flekkeroy', 'Flekkerøy', 'church'],
  ['varodd', 'Varoddbrua', 'car', () => on('Varoddbrua')], ['mall', 'Sørlandssenteret', 'shop'], ['zoo', 'Dyreparken', 'paw'], ['hamresanden', 'Hamresanden', 'swim'], ['airport', 'Kjevik', 'plane'],
].map(([id, name, icon, at]) => ({ id, name, icon, at: at || (() => face(id)) }));
const EDGE = WORLD.half - 24, idle = (ms) => new Promise((r) => setTimeout(r, ms));

export class Creative {
  constructor() { this.safe = true; this.boom = false; this.slow = 1; this.weather = 'clear'; this.cars = []; this.going = false; this.box = new Toybox(this, document.getElementById('ui') || document.body); }

  /** The nearest spot to stand on: not in a wall, not in a tree, not under a roof. */
  free(x, z) {
    const P = G.physics, W = G.world; for (let i = 0; i < 110; i++) { const a = i * 2.4, r = Math.sqrt(i) * 1.7, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (Math.abs(px) > EDGE || Math.abs(pz) > EDGE) continue; const y = W.topAt(px, pz, W.baseAt(px, pz) + 1.5); if (P.raycast(px, y + 45, pz, 0, -1, 0, { max: 44.6, terrain: false })) continue; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => P.clearLine(px, y + 1, pz, px + dx * 0.8, y + 1, pz + dz * 0.8))) return { x: px, y, z: pz }; }
    x = Math.max(-EDGE, Math.min(EDGE, x)); z = Math.max(-EDGE, Math.min(EDGE, z)); return { x, y: W.topAt(x, z, W.baseAt(x, z) + 1), z };
  }
  spot(x, z) { return { x, z, yaw: G.player.yaw }; }
  visit(place) { return this.go({ ...place.at(), id: place.id }); }
  async go(q) {
    if (this.going || !q || G.fate?.busy) return false; this.going = true; const p = G.player; G.audio?.play?.('whoosh', { vol: 0.5, rate: 0.7 }); await G.fade(1, 0.14);
    try {
      if (G.activities?.active) G.activities.stop?.('You left'); this._loose(); const yaw = q.yaw ?? p.yaw; await bring({ x: q.x, z: q.z, y: q.y, yaw }); const f = q.y !== undefined ? q : this.free(q.x, q.z); if (Math.hypot(f.x - q.x, f.z - q.z) > 0.3 || Math.abs(f.y - p.y) > 0.5) { p.place(f.x, f.y, f.z, yaw); p.foot.reset(f.x, f.z, yaw, f.y); G.cam.cut(); } p._gear(); G.events.emit('travel', { to: q.id || 'spot', how: 'creative' }); await idle(120);
    } finally { await G.fade(0, 0.3); this.going = false; } return true;
  }
  /** Out of whatever holds the player: a car, a chair, the ground. */
  _loose() { const p = G.player; if (p.vehicle) G.vehicles?.exit?.(p, { instant: true }); if (p.mode === 'sit') p.stand?.(); p.script = null; p.lock = null; if (p.dead || p.ko || p.mode === 'down') { p.revive(); p.char?.reset?.(); p.downT = 0; p.mode = 'foot'; } }
  /** To the spot in the middle of the screen. */
  there() { const c = G.camera.position, d = G.cam.dir, p = G.player, h = G.physics.raycast(c.x + d.x * 5, c.y + d.y * 5, c.z + d.z * 5, d.x, d.y, d.z, { max: 4500, ignore: p }); if (!h) { G.hud?.help?.('Look at the ground or a house first', 2.5); return; } this.go({ x: h.x, z: h.z, yaw: G.cam.viewYaw }); }

  fly(on = G.player.mode !== 'fly') {
    const p = G.player; if (this.going || on === (p.mode === 'fly')) return; if (on) { const v = [p.vx, p.vy, p.vz]; this._loose(); p.hold('fly', 'foot'); [p.vx, p.vy, p.vz] = v; p.vy = Math.max(p.vy, 5); p.sneak = p.guard = false; G.audio?.play?.('whoosh', { vol: 0.4, rate: 0.8 }); G.hud?.help?.('{jump} up  {crouch} down  {sprint} faster  {fly} let go', 5, 'fly'); return; }
    const v = [p.vx, p.vy, p.vz]; p.mode = 'foot'; p.foot.reset(p.x, p.z, p.yaw, p.y); p.foot.vx = v[0]; p.foot.vz = v[2]; p._gear();
  }

  /** A new vehicle next to the player, who sits in it right away. Boats lie in the nearest water. */
  car(kind) {
    const V = G.vehicles, p = G.player, K = V?.kinds?.[kind]; if (!K || this.going || G.fate?.busy) return null; let best = null, y = p.y + 2, yaw = G.cam.viewYaw;
    if (K.boat) { best = waterNear(p.x, p.z, kind === 'sailboat' ? 2 : 1.2); if (!best) { G.hud?.help?.('No deep water near here. Try Fiskebrygga or Bystranda', 3.5); return null; } y = best.y; yaw = best.yaw; this._loose(); }
    else { this._loose(); if (p.mode !== 'foot') p.toFoot?.(true); const far = K.len / 2 + 2.4, h0 = p.y + 1; for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, 3.14]) { const a = yaw + turn, x = p.x + Math.sin(a) * far, z = p.z + Math.cos(a) * far, h = G.world.topAt(x, z, p.y + 3); if (Math.abs(h - p.y) < 3 && (G.world.depthAt?.(x, z) || 0) < 0.4 && G.physics.clearLine(p.x, h0, p.z, x + Math.sin(a) * K.len / 2, h + 1, z + Math.cos(a) * K.len / 2, p)) { best = { x, z }; break; } } }
    const q = best || { x: p.x, z: p.z }, v = V.spawn(kind, q.x, q.z, yaw, { y }); if (!v) return null; v.persist = true; v.mine = true; this.cars.push(v); while (this.cars.length > 6) { const o = this.cars.shift(); if (!o.removed && o !== p.vehicle && !o.people?.length) V.remove(o); } V.enter(p, v, 0, { instant: true }); G.cam.cut(); return v;
  }
  hand(id) { const p = G.player, s = G.safe?.(p.x, p.z); if (s) { G.hud?.help?.(`Not here. ${s.name} is a peaceful place`, 3); return; } if (p.vehicle && !p.vehicle.K?.two && !p.vehicle.K?.boat) return; if (!p.inv[id]) p.give(id); p.equip(id); }
  hour(h) { G.tod = h; G.weather?.snap?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); }
  sky(kind) { this.weather = kind; if (kind === 'any') { G.weather.release(); G.weather.snap(); } else G.weather.force(kind, 1e9, true); G.mshadow?.refresh?.(); }
  get stars() { return G.police?.off ? -1 : G.police?.level || 0; }
  set stars(n) { const P = G.police; if (!P) return; if (n < 0) { P.set(0); P.off = true; } else { P.off = false; P.set(n); } }

  update(raw) {
    const p = G.player, I = G.input; this.box.update(raw); if (G.paused || G.titled) return; if (this.hint && ((this.hintT -= raw) <= 0 || this.box.isOpen)) { this.hint.remove(); this.hint = null; }
    if (this.safe) { p.invuln = Math.max(p.invuln, 0.5); if (p.hp < p.maxHp) p.hp = p.maxHp; if ((p.dead || p.ko) && !G.fate?.busy) p.revive(); } p.stamina = p.focus = 100; if (p.drunk > 1) p.drunk = 1;
    for (const id in WEAPONS) { const w = WEAPONS[id], h = p.inv[id] || p.give(id); if (w.gun) { h.mag = w.mag; h.ammo = w.mag; } }
    if (I.ui || G.fate?.busy || G.shopping || G.scene2d) return; if (I.pressed('toys')) this.box.open(); else if (I.pressed('fly')) this.fly(); else if (I.pressed('there')) this.there();
  }
  /** Three steps on the right side, gone as soon as the box has been opened. */
  intro() { const step = (n, t, ...k) => el('div', '', el('b', '', String(n)), el('p', '', el('strong', '', t), el('span', '', ...k))); this.hint = el('div', 'how', step(1, 'Take what you want', cap('toys'), ' places, weapons, vehicles, clothes, weather'), step(2, 'Go anywhere', cap('there'), ' the spot you look at ', cap('map'), ' any place on the map'), step(3, 'Fly', cap('fly'), ' start and stop ', cap('jump'), ' up ', cap('crouch'), ' down ', cap('sprint'), ' faster')); (document.getElementById('ui') || document.body).append(this.hint); this.hintT = 22; }
}

export async function start() {
  const p = G.player, q = PLACES[0].at(); G.fade(1, 0.01); if (G.save) G.save.off = true; const c = G.creative = new Creative(); if (G.leads) { G.leads.free = true; G.leads.locked = null; } if (G.economy) G.economy.cash = 1e6; c.stars = -1; G.tod = 11; c.sky('clear'); await bring(q); p._gear(); c.update(0); p.equip('fists');
  G.cam.yaw = q.yaw; G.cam.cut(); G.ai?.crowd?.fill?.(); G.sky?.refresh?.(G.camera); G.mshadow?.refresh?.(); await idle(600); c.intro(); await G.fade(0, 1); return c;
}
