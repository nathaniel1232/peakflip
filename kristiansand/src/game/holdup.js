// Everybody on the floor. They stay there for as long as somebody looks at them, and they have opinions.
import { G } from '../core/G.js';
import { clamp, wrapAngle } from '../core/math.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)];
const DOWN = ['Stay down, please.', 'Eyes on the carpet.', 'Nobody has to be brave today.', 'You are all doing very well.', 'Down. Thank you.', 'We close early today. All of us.'];
const PHONE = ['Put the phone away.', 'No calls. Thank you.', 'You can post it later.', 'Your mother can wait.', 'Is that a landline? Put it back.'];
const RUN = ['Not that button.', 'Away from the desk, please.', 'That one is only for fires.'];
const WHISPER = ['He is not looking.', 'My knees.', 'I have a table at one.', 'Is that a gull?', 'Somebody should do something.', 'I left the kayak in the water.', 'Now would be a good time.'];
/** Small talk between hostages, [who, text] with who = number in the list. Told in order while nobody gets up. */
export const CHAT = [
  [[0, 'I was next.'], [1, 'You were not next. I have the ticket.']],
  [[2, 'Is it always like this in July?'], [0, 'No. Usually it is the boat show.']],
  [[1, 'My parking runs out at half past.'], [3, 'They will not fine you today.'], [1, 'You do not know the wardens here.']],
  [[3, 'They are very polite.'], [0, 'They are from here. You can hear it.']],
  [[0, 'In 1987 they had stockings on their heads.'], [2, 'And now birds.'], [0, 'Everything gets more expensive.']],
  [[1, 'Do you think they validate parking?'], [3, 'Ask them.'], [1, 'You ask them.']],
  [[2, 'My wife will never believe this.'], [3, 'Your wife is lying behind you.']],
  [[0, 'They did not even want my savings.'], [1, 'How much is it?'], [0, 'I would rather not say in front of robbers.']],
];
export class Holdup {
  /**
   * people: who is in the room. time: seconds until the police come in. alarm: { x, z } of the button, if there is one.
   * marker(o): makes a hint above a head. onEvent(kind, n): 'call', 'alarm', 'up', 'caught'. chat: what they tell each other.
   */
  constructor({ people, time = 150, alarm = null, marker = () => null, onEvent = () => {}, polite = true, chat = CHAT }) {
    this.time = this.max = time; this.alarm = alarm; this.marker = marker; this.onEvent = onEvent; this.polite = polite; this.calm = 1; this.kind = 1; this.calls = 0; this.said = 0; this.over = false; this.chat = chat; this.chatI = 0; this.chatT = 14; this.talking = null; this.up = 0;
    this.list = people.map((n, i) => ({ n, nerve: 0.1 + R() * 0.3, rate: 0.026 + R() * 0.026, kind: alarm && i % 3 === 1 ? 'run' : 'phone', s: 'down', t: 0, mark: null }));
    for (const h of this.list) { const n = h.n; n.hostage = true; n._was = n.team; n.team = 'hostage'; n._finish?.(false); n.act = null; n.job = { k: 'script', t: 0, fn: (m, dt) => this._one(h, dt) }; this._lie(h, R() * 0.5); }
  }
  _lie(h, after = 0) { h.s = 'down'; h.t = 0; const n = h.n; G.after(after, () => { if (!n.removed && n.able && h.s === 'down' && !this.over) { n.char?.hold(null, 'R'); n.char?.play('cower', { loop: true, fade: 0.3 }); } }); }
  /** How closely somebody is being watched: 0 not at all, 1 straight in the eyes. */
  _watched(n) { const p = G.player, dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz); if (d > 11 || Math.abs(n.y - p.y) > 2.5 || !G.input.enabled) return 0; const c = G.cam.dir, a = Math.abs(wrapAngle(Math.atan2(dx, dz) - Math.atan2(c.x, c.z))); return d < 1.9 ? 1 : a < 0.62 ? clamp(1.25 - d / 12, 0, 1) * (p.aiming ? 1.5 : 1) : 0; }
  _one(h, dt) {
    const n = h.n, f = n.foot.in; f.x = f.z = 0; if (this.over || !n.able) return false; const w = this.here ? this._watched(n) : 0; h.t += dt;
    if (h.s === 'down') {
      h.nerve = clamp(h.nerve + (w > 0.15 ? -0.6 * w : h.rate * this.calm * this.kind) * dt, 0, 1);
      if (h.nerve > 0.6 && !h.mark) { h.mark = this.marker({ ref: n, icon: 'foe', tone: 'blue', small: true }); if (R() < 0.7 && !(this._w > G.time)) { this._w = G.time + 5; n.say?.(pick(WHISPER), 2); } } if (h.nerve < 0.35 && h.mark) { h.mark.remove(); h.mark = null; }
      if (h.nerve >= 1) { h.s = h.kind; h.t = 0; h.mark?.remove(); h.mark = this.marker({ ref: n, icon: 'foe', tone: 'red', small: true }); this.onEvent('up', n); if (h.kind === 'phone') { n.char?.hold('phone', 'R'); n.char?.play('phone_call', { loop: true, fade: 0.25 }); } else n.char?.stop?.(0.2); } return false;
    }
    if (w > 0.55 && h.t > 0.35 && (h.s === 'phone' || Math.hypot(n.x - G.player.x, n.z - G.player.z) < 3.2)) { this._caught(h); return false; }
    if (h.s === 'phone') { if (h.t > 6.5) { this.calls++; this.time -= 25; this.onEvent('call', n); this._caught(h, true); } return false; }
    const dx = this.alarm.x - n.x, dz = this.alarm.z - n.z, d = Math.hypot(dx, dz); if (d < 1.1) { this.calls++; this.time -= 40; this.onEvent('alarm', n); this._caught(h, true); h.kind = 'phone'; return false; } n.step?.(this.alarm.x, this.alarm.z, 1, dt); return false;
  }
  _caught(h, done = false) {
    const how = h.s; h.nerve = 0; h.mark?.remove(); h.mark = null; const p = G.player; if (!done) this.onEvent('caught', h.n);
    if (!done && this.polite && this.here && this.said < G.time) { this.said = G.time + 2.5; if (!(p.talkUntil > G.time)) { p.talkUntil = G.time + 1.8; G.audio?.say?.(p, 'calm'); G.hud?.subtitle?.(p.name, pick(how === 'phone' ? PHONE : how === 'run' ? RUN : DOWN), 1.8); } } this._lie(h);
  }
  /** Somebody down there says something out loud. i: number in the list, or -1 for anybody. */
  remark(text, i = -1, sec = 0) { const L = this.list.filter((h) => h.n.able && !h.n.removed); const h = i >= 0 ? this.list[i] : pick(L); if (!h || !h.n.able || h.n.removed) return; const s = sec || clamp(1.4 + text.length * 0.05, 2, 4.5); if (G.hud?.bark) G.hud.bark(h.n, text, s); else h.n.say?.(text, s); G.audio?.say?.(h.n, 'calm', s * 0.7); }
  /** The next bit of small talk, one line after the other, as long as nobody is on their feet. */
  _chat(dt) {
    const T = this.talking; if (T) { T.t -= dt; if (T.t > 0) return; const l = T.l[T.i++]; if (!l) { this.talking = null; this.chatT = 11 + R() * 8; return; } this.remark(l[1], l[0]); T.t = clamp(1.8 + l[1].length * 0.05, 2.2, 4.4); return; }
    if (this.up || !this.chat || this.chatI >= this.chat.length) return; this.chatT -= dt; if (this.chatT <= 0) this.talking = { l: this.chat[this.chatI++], i: 0, t: 0 };
  }
  /** here: the player is in the room. partner: somebody else keeps an eye on them. */
  update(dt, { here = true, partner = false } = {}) {
    if (this.over) return; this.here = here; this.calm = partner ? 0.4 : 1; this.time -= dt; let up = 0;
    for (const h of this.list) { const n = h.n; if ((n.ko || n.dead) && h.mark) { h.mark.remove(); h.mark = null; h.s = 'out'; } if (h.s === 'down' || h.s === 'out' || !n.able) continue; up++; if (partner && !here && h.t > 3.4 && R() < dt * 0.7) { h.nerve = 0; this._lie(h); h.mark?.remove(); h.mark = null; } }
    this.up = up; if (here) this._chat(dt); if (this.time <= 0) { this.time = 0; this.over = true; }
  }
  end() { this.over = true; for (const h of this.list) { const n = h.n; h.mark?.remove(); h.mark = null; n.hostage = false; n.team = n._was || null; if (n.removed) continue; n.job = null; if (n.able) { n.char?.hold(null, 'R'); n.cower?.(9 + R() * 8); } } }
}
