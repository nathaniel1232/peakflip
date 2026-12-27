// What people leave behind when they lie down: a wallet, whatever they were holding, and a jacket that nobody is looking for.
import { G } from '../../core/G.js';
import { WEAPONS } from '../../player/combat.js';
import { hud } from '../director.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)];
const POCKET = { rich: [['Gold watch', 380], ['Cigar case', 120], ['Room key, Palace', 40], ['Hearing aid, silver', 210]], tourist: [['Phone', 90], ['Lift pass, six days', 60], ['Camera', 140]], skier: [['Phone', 90], ['Goggles', 55]], local: [['Pocket knife', 35], ['Half a sausage', 2]], barguest: [['Phone', 90], ['Bar tab, unpaid', 0]], instructor: [['Whistle', 5], ['Eleven phone numbers', 0]], banker: [['Fountain pen', 260]] };
const FITS = { police: 'Police jacket. Do not talk to the others', instructor: 'Instructor\'s jacket. Somebody will ask for a lesson', worker: 'Work jacket. Nobody looks at those', rich: 'Smells of money and old dog', bartender: 'It has nine francs in it', medic: 'Medic\'s jacket. Hope that nobody falls over' };

export class Street {
  constructor() {
    this.n = null; this.t = 0; const ok = () => !!this.n && !this.n.removed && !G.scene2d && G.player.able && G.player.speed < 3, spot = { x: 0, y: -999, z: 0, r: 1.9, h: 2.2, prio: 1 };
    this.items = [G.interact.add({ ...spot, key: 'use', label: () => (this.n.weaponId && WEAPONS[this.n.weaponId] && !G.player.inv[this.n.weaponId] ? `Take the wallet and the ${WEAPONS[this.n.weaponId].name.toLowerCase()}` : 'Take the wallet'), when: () => ok() && !this.n.robbed, act: () => this.wallet(this.n) }), G.interact.add({ ...spot, key: 'talk', label: 'Swap jackets', when: () => ok() && !this.n.stripped && !!this.n.look && !G.missions?.active, act: () => this.jacket(this.n) })];
  }
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.2; const p = G.player; let b = null, d = 2.6; for (const n of G.ai?.people || []) { if (!(n.ko || n.dead) || n.removed || (n.robbed && n.stripped)) continue; const l = n.distTo(p); if (l < d && Math.abs(n.y - p.y) < 1.6) { d = l; b = n; } } this.n = b; for (const i of this.items) { if (b) { i.x = b.x; i.y = b.y; i.z = b.z; } else i.y = -999; }
  }
  _bend(n) { const p = G.player; p.faceTo?.(n.x, n.z, 0.1, 30); p.char?.play('pickup', { fade: 0.1 }); p.busy = Math.max(p.busy, 0.9); G.ai?.crime?.({ kind: 'robbery', x: n.x, z: n.z, by: p, victim: n, heat: 0.5 }); }
  wallet(n) {
    if (!n || n.robbed) return; n.robbed = true; this._bend(n); G.after(0.55, () => {
      const p = G.player, w = n.weaponId; if (n.cash > 0) G.economy?.add(n.cash, 'Wallet'); n.cash = 0; G.audio?.play('cash', { vol: 0.6 }); if (w && WEAPONS[w] && w !== 'fists' && !p.inv[w]) { p.give(w, WEAPONS[w].gun ? 12 : 1); n.take?.(null); n.weaponId = 'fists'; }
      const L = POCKET[n.role]; if (L && R() < 0.5) { const [name, value] = pick(L); if (value > 20) G.economy?.addLoot({ id: 'pocket', name, value }); else hud().note?.(name, { icon: 'item', tone: 'info' }); }
    });
  }
  /** Your jacket for theirs. Whoever described you to the police described somebody else. */
  jacket(n) {
    if (!n || n.stripped || !G.leads) return; n.stripped = true; this._bend(n); const p = G.player, mine = p.look; G.after(0.6, () => { G.leads.wearLook(n.look, 'borrowed'); if (mine) n.setLook?.({ ...mine, sex: n.look.sex, face: n.look.face, height: n.look.height, build: n.look.build, skin: n.look.skin, age: n.look.age, hair: n.look.hair, beard: n.look.beard }); G.audio?.play('cloth', { vol: 0.6 }); hud().note?.(FITS[n.role] || 'It almost fits', { icon: 'mask', tone: 'info' }); });
  }
}
