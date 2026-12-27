// Reto and Mila. One is played, the other lives on: nearby as a partner, or somewhere in the valley minding their own business.
import * as THREE from 'three';
import { G } from '../core/G.js';
import { landmark } from '../world/layout.js';
import { smooth } from '../core/math.js';

export const LEADS = { reto: { name: 'Reto', full: 'Reto Caduff', sex: 'm', home: 'garage' }, mila: { name: 'Mila', full: 'Mila Varga', sex: 'f', home: 'palace' } };
const at = (id, d = 8) => { const l = landmark[id]; return { x: l.x + Math.sin(l.rot) * (l.d / 2 + d), z: l.z + Math.cos(l.rot) * (l.d / 2 + d), yaw: l.rot }; };
export class Leads {
  constructor() { this.current = 'reto'; this.partner = null; this.locked = null; this.open = false; this.busy = false; this.outfits = { reto: [null], mila: [null] }; this.saved = { reto: { outfit: 0, hp: 100, drunk: 0, inv: null, ...at('chalet') }, mila: { outfit: 0, hp: 100, drunk: 0, inv: null, ...at('chalet', 6) } }; this.ready = this._load(); }
  async _load() { try { const m = await import('../chars/looks.js'); if (m.OUTFITS_RETO) this.outfits.reto = m.OUTFITS_RETO; if (m.OUTFITS_MILA) this.outfits.mila = m.OUTFITS_MILA; this.random = m.randomLook; if (G.ai) G.ai.looks = m.randomLook; if (G.player) { G.player.name = LEADS[this.current].name; G.player.setLook(this.look()); } } catch (e) { console.warn('looks', e); } }
  get other() { return this.current === 'reto' ? 'mila' : 'reto'; }
  get together() { const q = this.partner; return !!q && !q.removed && q.distTo(G.player) < 45; }
  look(id = this.current) { const l = this.outfits[id]; const o = l[Math.min(this.saved[id].outfit, l.length - 1)]; return o?.look || o || null; }
  /** New clothes: the description the police have is worth nothing now. */
  wear(i, id = this.current) { this.saved[id].outfit = i; if (id === this.current) { G.player.outfit = `${id}-${i}`; G.player.setLook(this.look(id)); G.events.emit('outfit', { id, i }); } else this.partner?.setLook(this.look(id)); }
  /** Someone else's jacket over your own look. */
  wearLook(look, tag) { const p = G.player; p.outfit = tag; p.setLook({ ...look, sex: p.look?.sex, face: p.look?.face, height: p.look?.height, build: p.look?.build, skin: p.look?.skin, age: p.look?.age, hair: p.look?.hair, beard: p.look?.beard }); G.events.emit('outfit', { id: tag }); }
  lock(id) { this.locked = id; }

  /** The other one joins as a partner. */
  join(o = {}) { if (this.partner && !this.partner.removed) { if (o.x !== undefined) this.partner.place(o.x, o.y ?? G.world.topAt(o.x, o.z), o.z, o.yaw || 0); return this.partner; } const p = G.player, id = this.other, s = this.saved[id], a = p.yaw + 2.4, q = o.x !== undefined ? o : { x: p.x + Math.sin(a) * 2.6, z: p.z + Math.cos(a) * 2.6, yaw: p.yaw }; const n = this.partner = G.ai.spawn({ role: 'lead', name: LEADS[id].name, look: this.look(id), x: q.x, z: q.z, y: q.y, yaw: q.yaw || 0, skis: true, onSkis: p.onSkis && o.onSkis !== false, hp: 160, strength: 1, temper: 'hero', team: 'crew', persist: true, skill: 1 }); n.friend = p; p.friend = n; n.leadId = id; n.topSki = 34; if (s.weapon) n.weaponId = s.weapon; if (o.follow !== false) n.follow(p); return n; }
  leave() { const n = this.partner; if (!n) return; this._keep(this.other, n); G.ai.remove(n); this.partner = null; G.player.friend = null; }
  _keep(id, n) { const s = this.saved[id]; s.x = n.x; s.z = n.z; s.y = n.y; s.yaw = n.yaw; s.ski = n.mode === 'ski'; s.hp = Math.max(30, n.hp); s.drunk = n.drunk || 0; }

  /** Mila can be played once the two have met. */
  get canSwitch() { return G.player.mode !== 'fly' && !this.locked && !this.busy && !G.scene2d && !G.fate?.busy && !G.police?.level && !G.missions?.active; }
  update() {
    if (G.input.pressed('swap') && G.input.enabled) { if (this.canSwitch) this.switchTo(); else if (G.police?.level && !this.locked) G.hud?.help?.('Not while the police are after you', 2.5); }
    const n = this.partner, p = G.player; if (!n) return; if (n.removed) { this.partner = null; p.friend = null; return; } if (n.act || !n.able || n.scripted) return; if (n.job?.k === 'follow' || !n.job) { // help in a fight
      const t = p.lock && p.lock.act?.k === 'attack' ? p.lock : this._foe(p); if (t && n.distTo(p) < 25) { n.attack(t, { giveUp: 25 }); return; } if (!n.job) n.follow(p); }
  }
  _foe(p) { for (const n of G.ai.people) if (n.act?.k === 'attack' && n.act.target === p && n.team !== 'police' && n.able) return n; return null; }

  /** Rise above the valley, cross it, and come down behind the other one. */
  async switchTo(id = this.other, { fast = false } = {}) {
    if (this.busy || id === this.current || (this.locked && this.locked !== id) || !LEADS[id]) return false; const p = G.player; if (!p.able || p.mode === 'lift' || p.mode === 'scene') return false; this.busy = true; const was = this.current, n = this.partner && !this.partner.removed ? this.partner : null, me = this.saved[was], to = this.saved[id]; if (p.vehicle) G.vehicles.exit(p, { instant: true });
    this._keep(was, p); me.inv = p.inv; me.weapon = p.weapon; me.hp = p.hp; me.drunk = p.drunk; if (n) this._keep(id, n); const from = new THREE.Vector3(p.x, p.y + 1.4, p.z), ty = G.world.topAt(to.x, to.z), dest = new THREE.Vector3(to.x, (to.y ?? ty) + 1.4, to.z), far = from.distanceTo(dest); G.audio?.play('whoosh', { vol: 0.5, rate: 0.6 });
    if (!fast) { const up = Math.min(520, 40 + far * 0.35), a = G.camera.position.clone(), look = (v) => v.clone(), hi = from.clone().add(new THREE.Vector3(0, up, 8)), hi2 = dest.clone().add(new THREE.Vector3(0, up, 8)); const shot = G.cam.play([{ from: { pos: a, look: look(from), fov: 58 }, to: { pos: hi, look: look(from), fov: 40 }, time: 0.75, shake: 0 }, ...(far > 30 ? [{ from: { pos: hi, look: look(from), fov: 40 }, to: { pos: hi2, look: look(dest), fov: 40 }, time: Math.min(1.3, 0.5 + far / 2600), blend: true, shake: 0, start: () => this._swap(p, id, n, was) }] : []), { from: { pos: hi2, look: look(dest), fov: 40 }, to: { pos: dest.clone().add(new THREE.Vector3(-Math.sin(to.yaw || 0) * 4, 1, -Math.cos(to.yaw || 0) * 4)), look: look(dest), fov: 58 }, time: 0.75, blend: true, shake: 0, start: () => { if (this.current !== id) this._swap(p, id, n, was); } }]); await shot; } if (this.current !== id) this._swap(p, id, n, was); G.cam.yaw = p.yaw; G.cam.cut(); this.busy = false; G.events.emit('switch', { id }); return true;
  }
  /** Change places with the partner at once; both bodies stay where they stand. */
  trade() {
    const p = G.player, was = this.current, id = this.other, n = this.partner && !this.partner.removed ? this.partner : null, me = this.saved[was]; if (!n) return false;
    this._keep(was, p); me.inv = p.inv; me.weapon = p.weapon; me.hp = p.hp; me.drunk = p.drunk; this._keep(id, n); this._swap(p, id, n, was); G.events.emit('switch', { id }); return true;
  }
  _swap(p, id, n, was) {
    this.current = id; const to = this.saved[id]; p.name = LEADS[id].name; p.sex = LEADS[id].sex; p.outfit = `${id}-${to.outfit}`; p.setLook(this.look(id)); p.hp = Math.min(p.maxHp || 100, to.hp); p.drunk = to.drunk || 0; if (to.inv) p.inv = to.inv; else p.inv = id === 'mila' ? { fists: {}, snowball: {}, bottle: {} } : { fists: {}, snowball: {}, pole: {} }; p.weapon = 'x'; p.equip(to.weapon && p.inv[to.weapon] ? to.weapon : 'fists'); p.tricks.chain.length = 0; const y = to.y !== undefined ? G.world.topAt(to.x, to.z, to.y + 0.5, 1) : G.world.topAt(to.x, to.z); p.mode = 'foot'; p.place(to.x, y, to.z, to.yaw || 0); p.foot.reset(to.x, to.z, to.yaw || 0, y); if (to.ski) p.toSkis(true); p._gear();
    if (n) { const s = this.saved[was]; n.name = LEADS[was].name; n.sex = LEADS[was].sex; n.leadId = was; n.setLook(this.look(was)); n.hp = s.hp; n.act = null; n.weaponId = s.weapon && s.weapon !== 'fists' ? s.weapon : null; n.mode = 'foot'; n.place(s.x, G.world.topAt(s.x, s.z, (s.y ?? 1e9) + 0.5, 1), s.z, s.yaw); n.foot.reset(s.x, s.z, s.yaw); if (s.ski) n.toSkis(true); n._gear(); n.follow(p); } if (!n) G.ai?.crowd?.fill?.();
  }
}
void smooth;
