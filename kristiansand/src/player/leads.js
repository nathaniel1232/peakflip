// Tarjei and Ida. One is played, the other lives on: nearby as a partner, or somewhere in town minding their own business.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { front } from '../world/layout.js';
import { bring } from '../game/travel.js';

export const LEADS = { tarjei: { name: 'Tarjei', full: 'Tarjei Vraksund', sex: 'm', home: 'home' }, ida: { name: 'Ida', full: 'Ida Skarvøy', sex: 'f', home: 'home' } };
const at = (id, d = 1) => { try { return front(id, d); } catch { return front('home', d); } }, clock = () => (G.day || 0) * 24 + (G.tod || 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
// where somebody is when nobody has looked for some hours: place, from hour, to hour, what they are up to
const HABITS = {
  tarjei: [['home', 5, 10, 'Eating breakfast standing up'], ['boats', 9, 14, 'Looking at boats he cannot afford'], ['klut', 11, 17, 'Holding a torch for Kåre'], ['fishquay', 12, 18, 'Explaining shrimps to a tourist'], ['bystranda', 14, 20, 'Trousers rolled up, shoes in hand'], ['brottsjo', 18, 26, 'Says it is only one beer'], ['home', 22, 30, 'Taking the bins out for Gudrun']],
  ida: [['home', 6, 11, 'Stealing Gudruns newspaper'], ['kilden', 10, 17, 'Hanging lights, or taking them down again'], ['justvikbanen', 15, 20, 'Giving advice from the touchline'], ['torvet', 11, 18, 'Reading other people\'s shopping'], ['bystranda', 16, 21, 'Swimming further out than allowed'], ['brottsjo', 19, 27, 'Winning at darts'], ['home', 23, 30, 'Awake, for no reason']],
};
export class Leads {
  constructor() { this.current = 'tarjei'; this.partner = null; this.locked = null; this.open = false; this.busy = false; this.outfits = { tarjei: [null], ida: [null] }; const s = (d) => ({ outfit: 0, hp: 100, drunk: 0, inv: null, ...at('home', d) }); this.saved = { tarjei: s(1), ida: s(2) }; this.ready = this._load(); }
  async _load() { try { const m = await import('../chars/looks.js'); if (m.OUTFITS_TARJEI) this.outfits.tarjei = m.OUTFITS_TARJEI; if (m.OUTFITS_IDA) this.outfits.ida = m.OUTFITS_IDA; this.random = m.randomLook; if (G.ai) G.ai.looks = m.randomLook; if (G.player) { G.player.name = LEADS[this.current].name; G.player.setLook(this.look()); } } catch (e) { console.warn('looks', e); } }
  get other() { return this.current === 'tarjei' ? 'ida' : 'tarjei'; }
  get together() { const q = this.partner; return !!q && !q.removed && q.distTo(G.player) < 45; }
  /** 'Tarjei' or 'Ida'. */
  name(id = this.current) { return LEADS[id]?.name || ''; }
  look(id = this.current) { const l = this.outfits[id] || [null]; const o = l[Math.min(this.saved[id].outfit, l.length - 1)]; return o?.look || o || null; }
  /** New clothes: the description the police have is worth nothing now. */
  wear(i, id = this.current) { this.saved[id].outfit = i; if (id === this.current) { G.player.outfit = `${id}-${i}`; G.player.setLook(this.look(id)); G.events.emit('outfit', { id, i }); } else this.partner?.setLook(this.look(id)); }
  /** Someone else's jacket over your own look. */
  wearLook(look, tag) { const p = G.player; p.outfit = tag; p.setLook({ ...look, sex: p.look?.sex, face: p.look?.face, height: p.look?.height, build: p.look?.build, skin: p.look?.skin, age: p.look?.age, hair: p.look?.hair, beard: p.look?.beard }); G.events.emit('outfit', { id: tag }); }
  lock(id) { this.locked = id; }

  /** The other one joins as a partner. */
  join(o = {}) {
    if (this.partner && !this.partner.removed) { if (o.x !== undefined) this.partner.place(o.x, o.y ?? G.world.topAt(o.x, o.z, G.player.y + 1), o.z, o.yaw || 0); return this.partner; } const p = G.player, id = this.other, s = this.saved[id], a = p.yaw + 2.4, q = o.x !== undefined ? o : { x: p.x + Math.sin(a) * 1.9, y: p.y + 0.3, z: p.z + Math.cos(a) * 1.9, yaw: p.yaw };
    const n = this.partner = G.ai.spawn({ role: 'lead', name: LEADS[id].name, look: this.look(id), x: q.x, z: q.z, y: q.y, yaw: q.yaw || 0, skis: false, hp: 160, strength: 1, temper: 'hero', team: 'crew', persist: true, skill: 1 }); n.friend = p; p.friend = n; n.leadId = id; if (s.weapon && s.weapon !== 'fists') n.weaponId = s.weapon; if (o.follow !== false) n.follow(p); return n;
  }
  leave() { const n = this.partner; if (!n) return; this._keep(this.other, n); G.ai.remove(n); this.partner = null; G.player.friend = null; }
  _keep(id, n) { const s = this.saved[id]; s.x = n.x; s.z = n.z; s.y = n.y; s.yaw = n.yaw; s.hp = Math.max(30, n.hp); s.drunk = n.drunk || 0; s.t = clock(); }
  /** After some hours out of sight people are where people are at that time of day. Returns the line for the screen. */
  _live(id) { const s = this.saved[id], h = G.tod || 0; if (s.t !== undefined && clock() - s.t < 2.5) return null; const L = (HABITS[id] || []).filter(([, a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b)); if (!L.length) return null; const [p, , , text] = L[Math.floor(Math.random() * L.length)], q = at(p, 2); s.x = q.x; s.z = q.z; s.yaw = q.yaw; s.y = undefined; s.drunk = p === 'brottsjo' ? 0.2 : 0; s.hp = 100; s.t = clock(); return text; }

  /** Ida can be played once the two have met. */
  get canSwitch() { const p = G.player; return p.mode !== 'fly' && !this.locked && !this.busy && !G.scene2d && !G.fate?.busy && !G.police?.level && !p.act && (this.free || G.missions?.done.has('brottsjo')); }
  update() {
    if (G.input.pressed('swap') && G.input.enabled) { if (this.canSwitch) this.switchTo(); else if (G.police?.level && !this.locked) G.hud?.help?.('Not while the police are after you', 2.5); }
    const n = this.partner, p = G.player; if (!n) return; if (n.removed) { this.partner = null; p.friend = null; return; } if (n.act || !n.able || n.scripted) return; if (n.job?.k === 'follow' || !n.job) { // help in a fight
      const t = p.lock && p.lock.act?.k === 'attack' ? p.lock : this._foe(p); if (t && n.distTo(p) < 25) { n.attack(t, { giveUp: 25 }); return; } if (!n.job) n.follow(p); }
  }
  _foe(p) { for (const n of G.ai.people) if (n.act?.k === 'attack' && n.act.target === p && n.team !== 'police' && n.able) return n; return null; }

  /** Rise above the town, cross it, and come down behind the other one. Far away it goes black in between while the streets load. */
  async switchTo(id = this.other, { fast = false } = {}) {
    if (this.busy || id === this.current || (this.locked && this.locked !== id) || !LEADS[id]) return false; const p = G.player; if (!p.able || p.mode === 'lift' || p.mode === 'scene') return false; this.busy = true; try {
      const was = this.current, n = this.partner && !this.partner.removed ? this.partner : null, me = this.saved[was], to = this.saved[id]; if (p.vehicle) G.vehicles.exit(p, { instant: true }); if (p.mode === 'sit') p.stand(); this._keep(was, p); me.inv = p.inv; me.weapon = p.weapon; me.hp = p.hp; me.drunk = p.drunk; if (n) this._keep(id, n); const text = n ? null : this._live(id);
      const from = V(p.x, p.y + 1.4, p.z), ty = to.y ?? G.world.topAt(to.x, to.z, G.world.baseAt(to.x, to.z) + 1), dest = V(to.x, ty + 1.4, to.z), dist = from.distanceTo(dest), far = dist > 180; G.audio?.play('whoosh', { vol: 0.5, rate: 0.6 });
      const up = Math.min(420, 40 + dist * 0.25), hi = from.clone().add(V(0, up, 8)), hi2 = dest.clone().add(V(0, up, 8)), near = dest.clone().add(V(-Math.sin(to.yaw || 0) * 4, 1, -Math.cos(to.yaw || 0) * 4)), rise = { from: { pos: G.camera.position.clone(), look: from.clone(), fov: 58 }, to: { pos: hi, look: from.clone(), fov: 40 }, time: 0.75, shake: 0 }, down = { from: { pos: hi2, look: dest.clone(), fov: 40 }, to: { pos: near, look: dest.clone(), fov: 58 }, time: 0.8, shake: 0 };
      if (far) { if (!fast) { const a = G.cam.play([rise]); await Promise.all([a, G.fade?.(1, 0.7)]); } else await G.fade?.(1, 0.3); await bring({ x: to.x, y: to.y, z: to.z, yaw: to.yaw }); to.y = undefined; this._swap(p, id, n, was); const b = fast ? null : G.cam.play([down]); G.fade?.(0, 0.7); await b; }
      else { if (!fast) await G.cam.play([rise, ...(dist > 30 ? [{ from: rise.to, to: { pos: hi2, look: dest.clone(), fov: 40 }, time: 0.5 + dist / 400, blend: true, shake: 0, start: () => this._swap(p, id, n, was) }] : []), { ...down, blend: true, start: () => { if (this.current !== id) this._swap(p, id, n, was); } }]); if (this.current !== id) this._swap(p, id, n, was); }
      G.cam.yaw = p.yaw; G.cam.cut(); G.events.emit('switch', { id }); if (text) G.hud?.help?.(`${LEADS[id].name}. ${text}`, 4);
    } catch (e) { console.warn('switch', e); G.cam.stop?.(); G.fade?.(0, 0.3); } finally { this.busy = false; } return this.current === id;
  }
  /** Change places with the partner at once; both bodies stay where they stand. */
  trade() {
    const p = G.player, was = this.current, id = this.other, n = this.partner && !this.partner.removed ? this.partner : null, me = this.saved[was]; if (!n) return false;
    this._keep(was, p); me.inv = p.inv; me.weapon = p.weapon; me.hp = p.hp; me.drunk = p.drunk; this._keep(id, n); this._swap(p, id, n, was); G.events.emit('switch', { id }); return true;
  }
  _swap(p, id, n, was) {
    if (this.current === id) return; const W = G.world, stand = (s) => W.topAt(s.x, s.z, (s.y ?? W.baseAt(s.x, s.z)) + 0.6, 1); this.current = id; const to = this.saved[id]; p.name = LEADS[id].name; p.sex = LEADS[id].sex; p.outfit = `${id}-${to.outfit}`; p.setLook(this.look(id)); p.hp = Math.min(p.maxHp || 100, to.hp); p.drunk = to.drunk || 0; p.wet = 0; p.air = 1; p.inv = to.inv || { fists: {} }; p.weapon = 'x'; p.equip(to.weapon && p.inv[to.weapon] ? to.weapon : 'fists'); if (p.weapon === 'x') p.equip('fists'); const y = stand(to); p.mode = 'foot'; p.place(to.x, y, to.z, to.yaw || 0); p.foot.reset(to.x, to.z, to.yaw || 0, y); p._gear();
    if (n) { const s = this.saved[was], ny = stand(s); n.name = LEADS[was].name; n.sex = LEADS[was].sex; n.leadId = was; n.setLook(this.look(was)); n.hp = s.hp; n.act = null; n.weaponId = s.weapon && s.weapon !== 'fists' ? s.weapon : null; n.mode = 'foot'; n.place(s.x, ny, s.z, s.yaw); n.foot.reset(s.x, s.z, s.yaw, ny); n._gear(); n.follow(p); } else G.ai?.crowd?.fill?.();
  }
}
