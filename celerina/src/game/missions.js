// The story: which missions are open, starting them, trying again from the last checkpoint, and paying out.
import { G } from '../core/G.js';
import { Director, Stop, hud, front } from './director.js';
import { STORY } from './story/index.js';
import { LEADS } from '../player/leads.js';

export class Missions {
  constructor() {
    this.list = STORY; this.by = Object.fromEntries(STORY.map((m) => [m.id, m])); this.done = new Set(); this.active = null; this.d = null; this.stage = 0; this.busy = false; this.marks = new Map(); this.t = 0; this.told = new Set(); this.flags = {}; this.litter = []; this.allowDrunk = false; this.stats = {};
    G.save?.part?.('story', this.io());
  }
  io() { return { get: () => ({ done: [...this.done], told: [...this.told], flags: this.flags, stats: this.stats }), set: (v) => { this.done = new Set(v.done); this.told = new Set(v.told); this.flags = v.flags || {}; this.stats = v.stats || {}; } }; }
  /** Called after the title screen. */
  async begin({ fresh = !G.save?.has() } = {}) { if (fresh) { G.fade(1, 0.01); await this.start(this.list[0].id); } else { G.fade(1, 0.01); G.save.load(); G.weather?.snap?.(); G.ai?.crowd?.fill?.(); G.cam.cut(); await new Promise((r) => setTimeout(r, 500)); G.fade(0, 1.2); } }
  open(m) { return !this.done.has(m.id) && (m.after || []).every((a) => this.done.has(a)); }
  available() { return G.creative ? [] : this.list.filter((m) => this.open(m)); }
  /** Where to go to start it. */
  place(m) { return m.at ? m.at() : null; }

  update(dt) {
    if (G.titled) return; const d = this.d; if (d) { d.update(dt); d.cut?.update(G.rawDt); if (this.active) return; } for (const q of this.litter) if (q.light && !q.gone) q.update(dt); this.t -= dt; if (this.t > 0) return; this.t = 0.7; this._sweep(55); const busy = this.active || this.busy || G.activities?.active || G.fate?.busy;
    const want = new Set(); if (!busy) for (const m of this.available()) { want.add(m.id); if (!this.told.has(m.id) && m.message && !G.police?.level) { this.told.add(m.id); G.after(4, () => G.phone?.message?.(m.message[0], m.message[1], { mission: m.id })); } if (!this.marks.has(m.id)) this._offer(m); }
    for (const [id, o] of [...this.marks]) if (!want.has(id)) { o.mark?.remove?.(); G.interact.remove(o.item); this.marks.delete(id); }
  }
  _offer(m) {
    const q = this.place(m); if (!q) return; const y = q.y ?? G.world.topAt(q.x, q.z), mark = hud().marker({ x: q.x, y: y + 1.6, z: q.z, icon: 'mission', letter: m.letter, tone: m.lead === 'mila' ? 'blue' : 'red', label: m.name, map: true, far: true, quiet: true });
    const who = m.lead && LEADS[m.lead].name, item = G.interact.add({ x: q.x, y: y + 1, z: q.z, r: 2.4, key: 'use', prio: 5, label: () => (m.lead && G.leads.current !== m.lead ? `Switch to ${who} for this` : m.verb || 'Start'), when: () => !this.active && !this.busy && !G.police?.level, act: async () => { if (m.lead && G.leads.current !== m.lead) { G.leads.saved[m.lead] = { ...G.leads.saved[m.lead], x: q.x, y, z: q.z, yaw: q.yaw || 0, ski: false }; await G.leads.switchTo(m.lead); } this.start(m.id); } });
    this.marks.set(m.id, { mark, item });
  }
  _snap() { const p = G.player; return { inv: JSON.parse(JSON.stringify(p.inv)), weapon: p.weapon, cash: G.economy?.cash, hp: Math.max(60, p.hp), lead: G.leads?.current, tod: G.tod, outfit: G.leads?.saved[G.leads.current]?.outfit, x: p.x, z: p.z, yaw: p.yaw, ski: p.onSkis }; }
  /** Things left over from missions disappear once the player is far away. */
  _sweep(far) { const p = G.player; this.litter = this.litter.filter((q) => { if (q.gone) return false; if (Math.hypot(q.x - p.x, q.z - p.z) < far) return true; q.remove(); return false; }); }
  _checkpoint() { this.snap = this._snap(); }

  /** Runs a mission from start to end, including failing and trying again. Resolves true when it was finished. */
  async start(id, from = 0) {
    const def = this.by[id]; if (!def || this.active || this.busy) return false; this.active = def; this.busy = true; this.allowDrunk = !!def.allowDrunk; for (const [, o] of this.marks) { o.mark?.remove?.(); G.interact.remove(o.item); } this.marks.clear(); G.events.emit('mission', { id, state: 'start' }); let stage = from, S = {}, tries = 0; const t0 = G.time; if (G.leads && def.lead && !def.both && G.leads.current !== def.lead) G.leads._swap(G.player, def.lead, null, G.leads.current); this.snap = this._snap();
    if (G.leads && def.lead) G.leads.lock(def.both ? null : def.lead);
    for (;;) {
      const d = this.d = new Director(this, def); d.S = S; d.tries = tries; try {
        if (tries || from) { const st = def.stages[stage]; this._restore(st, d); await st.again?.(d, S); await d.clear(0.7); }
        for (; stage < def.stages.length; stage++) { this.stage = stage; if (def.stages[stage].save !== false) this.snap = this._snap(); await def.stages[stage].run(d, S); }
        d.end(); break;
      } catch (e) {
        let x = e; if (!(e instanceof Stop)) { console.error('mission', id, stage, e); x = new Stop('Something went wrong', 'error'); } d.end(); if (x.kind === 'abort') { this._leave(def); return false; } if (x.kind === 'skip') { await G.fade(1, 0.5); tries++; S = { again: true }; stage++; if (stage < def.stages.length) continue; this._recover(); G.fade(0, 0.8); break; }
        while (stage > 0 && def.stages[stage].save === false) stage--; G.events.emit('mission', { id, state: 'fail', why: x.why }); G.slow(0.4, 1.4); G.audio?.play('mission_fail'); hud().banner(def.name, x.why, 'fail'); await new Promise((r) => setTimeout(r, 1700)); G.fade(0.72, 0.8); const i = await hud().choice([{ label: 'Try again' }, { label: 'Leave it' }, { label: 'Skip this part' }], { block: true }); await G.fade(1, 0.5); if (i === 1) { this._recover(); G.player.place(this.snap.x, G.world.topAt(this.snap.x, this.snap.z), this.snap.z, this.snap.yaw); this._leave(def); G.cam.cut(); G.ai?.crowd?.fill?.(); G.fade(0, 0.8); return false; } S = { again: true }; tries++; if (i === 2) { stage++; if (stage >= def.stages.length) { this._recover(); G.fade(0, 0.8); break; } }
      }
    }
    this.done.add(id); this.stats[id] = { time: Math.round(G.time - t0), tries }; this._leave(def); G.audio?.play('mission_pass'); hud().banner(def.name, def.pay ? `Done. ${G.economy?.fmt?.(def.pay)}` : 'Done', 'pass'); if (def.pay) G.economy?.add(def.pay, def.name); G.events.emit('mission', { id, state: 'pass' }); G.events.emit('missiondone', { id }); def.finish?.(G); G.after(3, () => G.save?.write?.()); return true;
  }
  _leave(def) { this.active = null; this.d = null; this.allowDrunk = false; if (G.leads) G.leads.lock(def.lockAfter || null); G.after(1.5, () => { this.busy = false; }); G.input.enabled = true; hud().letterbox(false); this.t = 3; }
  _recover() { const p = G.player; p.revive(Math.max(70, this.snap.hp)); p.script = null; p.drunk = Math.min(p.drunk, 0.3); p.char?.reset?.(); p.mode = 'foot'; p.downT = 0; p.stamina = 100; p.invuln = 1; G.police?.clear?.('mission'); }
  _restore(st, d) { const p = G.player, s = this.snap; this._sweep(-1); this._recover(); if (G.leads && s.lead !== G.leads.current) G.leads._swap(p, s.lead, null, G.leads.current); p.inv = JSON.parse(JSON.stringify(s.inv)); p.weapon = 'x'; p.equip(s.weapon && p.inv[s.weapon] ? s.weapon : 'fists'); if (G.economy && s.cash !== undefined) G.economy.cash = s.cash; const at = typeof st.at === 'function' ? st.at(d) : st.at; d.place(at || { x: s.x, z: s.z, yaw: s.yaw }, { skis: at?.skis ?? (at ? false : s.ski) }); if (st.tod !== undefined) { G.tod = st.tod; } else G.tod = s.tod; G.weather?.snap?.(); G.mshadow?.refresh?.(); G.cam.cut(); }

  /** The player went down or was arrested. True when the mission deals with it. */
  lost(why) { if (!this.active || !this.d) return false; if (this.d.dead) return true; this.d.fail(why === 'hurt' ? 'You were knocked out' : 'You were arrested'); return true; }
  abort(why = 'You left') { if (!this.active) return; this.d?.fail(why, 'abort'); }
  /** On to the next part of the story, without a grade and without a grudge. */
  skip() { if (this.active) this.d?.fail('Skipped', 'skip'); }
  /** For the phone: play a finished one again. */
  async replay(id) { if (this.active || this.busy || !this.done.has(id)) return false; const m = this.by[id], q = this.place(m); await G.fade(1, 0.6); if (m.lead && G.leads.current !== m.lead) await G.leads.switchTo(m.lead, { fast: true }); if (q) { G.player.place(q.x, G.world.topAt(q.x, q.z), q.z, q.yaw || 0); G.cam.cut(); G.ai?.crowd?.fill?.(); } G.fade(0, 0.8); return this.start(id); }
}
void front;
