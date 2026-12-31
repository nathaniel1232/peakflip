// Justvikbanen: penalties, free kicks and a shift in the waffle kiosk. All friendly, nobody can be hurt here, no real people and no crest.
import { G } from '../../core/G.js';
import { Kit } from '../../core/kit.js';
import { hud, Stop } from '../director.js';
import { Thing } from '../story/props-b.js';
import { HL } from '../../world/heroes/justvik-kit.js';

const J = () => G.justvik, F = () => J()?.pitch?.F, spot = (u, v, yaw = 0) => { const s = F()?.spot(u, v, yaw); return s ? { x: s.x, y: s.y, z: s.z, yaw: s.rot } : null; }, MEDAL = ['', 'Bronze', 'Silver', 'Gold'], open = () => G.tod > 8 && G.tod < 22.5 && !!F() && !J().pitch.contest?.on;
function result(id, medal, title, sub, pay) { const l0 = G.activities.log[id]?.medal || 0; G.activities.note(id); G.activities.log[id].medal = Math.max(medal, l0); const k = medal > l0 ? pay : Math.round(pay * 0.3); if (medal && k) G.economy.add(k, title); hud().banner?.(medal ? `${MEDAL[medal]} medal` : 'Not today', sub, medal ? 'pass' : 'info'); return { won: medal > 0, medal }; }
const stay = (d, u, v, r) => d.failIf(() => { const q = spot(u, v); return q && Math.hypot(d.p.x - q.x, d.p.z - q.z) > r; }, 'You left the pitch');

async function penalties(d) {
  const p = d.p, q = spot(HL - 14, 0.6, Math.PI / 2), c = J().pitch.contest; if (!q || !c) throw new Stop('The pitch is closed', 'fail'); await d.black(0.4); d.place(q); G.cam.yaw = q.yaw; G.cam.cut?.(); d.goal('Five penalties. Four goals for gold'); const job = J().penalties(p, { shots: 5 }); d.offs.push(() => { if (c.on) c.stop(true); }); await d.clear(0.5); d.S.contest = c;
  const r = await d.with(job), m = r.goals >= 4 ? 3 : r.goals === 3 ? 2 : r.goals === 2 ? 1 : 0; await d.wait(1.2); return result('penalties', m, 'Penalties', `${r.goals} of ${r.shots} went in`, m * 150);
}

/** A row of painted boards in the shape of players, two metres apart from nothing. */
class Wall extends Thing {
  constructor(d, q, n) { super(d, q.x, q.y, q.z, q.yaw); const k = new Kit(); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.62; k.slab([[-0.2, 0.02], [-0.06, 0.02], [0, 0.78], [0.06, 0.02], [0.2, 0.02], [0.2, 0.85], [0.27, 0.9], [0.25, 1.4], [0.1, 1.5], [0.1, 1.76], [0.05, 1.83], [-0.05, 1.83], [-0.1, 1.76], [-0.1, 1.5], [-0.25, 1.4], [-0.27, 0.9], [-0.2, 0.85]], 0.03, { x, color: i % 2 ? 0xe8c22e : 0xf0762a, mat: 'satin' }).box(0.5, 0.05, 0.45, { x, y: 0.025, color: 0x23272b, mat: 'dull' }); } this.group.add(k.build()); this.box(0, 0.015, 0.92, n * 0.31, 0.92, 0.06, { tag: 'prop' }); }
}
async function freekicks(d) {
  const P = J().pitch, b = P.ball, p = d.p, T = [[20, 0, 3], [21, -9, 3], [23, 10, 4], [26, -4, 4], [29, 6, 4]]; if (!b) throw new Stop('The ball is gone', 'fail'); const s = P.score, was = [s.home, s.away]; d.offs.push(() => { s.home = was[0]; s.away = was[1]; P.draw(''); b.onKick = null; }); let goals = 0; d.goal('Five free kicks. Three goals for gold'); d.help('Hold the attack key by the ball, let go to shoot. Look up for a high ball, move left or right to bend it', 8, 'freekick'); stay(d, HL - 24, 0, 52);
  for (let i = 0; i < T.length; i++) {
    const [dist, v, n] = T[i], u = HL - dist, yaw = Math.atan2(HL - u, -v), a = Math.atan2(-v, dist), wall = spot(u + Math.cos(a) * 9.15, v + Math.sin(a) * 9.15, Math.PI / 2 - a), at = spot(u - Math.cos(a) * 1.5, v - Math.sin(a) * 1.5, Math.PI / 2 - a); void yaw; await d.black(0.3); b.place(u, v); const w = new Wall(d, wall, n); p.place(at.x, at.y, at.z, at.yaw); G.cam.yaw = at.yaw; G.cam.offYaw = 0; G.cam.cut?.(); await d.clear(0.35); let shot = false; b.onKick = () => { shot = true; }; d.S.ready = i + 1; P.draw(`${i + 1} av ${T.length}`);
    await d.until(() => shot || Math.hypot(b.u - u, b.v - v) > 1.2); d.S.ready = 0; const t0 = d.t; let ok = false; await d.until(() => { if (b.in) ok = true; return ok || d.t - t0 > 4.2 || d.t - t0 > 1 && b.speed < 0.4; }); if (ok) goals++; hud().note?.(ok ? `In! ${goals} of ${i + 1}` : `Out. ${goals} of ${i + 1}`, { icon: 'ball', tone: ok ? 'good' : '' }); await d.wait(1.1); w.remove(); b.onKick = null;
  }
  const m = goals >= 3 ? 3 : goals === 2 ? 2 : goals === 1 ? 1 : 0; return result('freekick', m, 'Free kicks', `${goals} of ${T.length} went in`, m * 150);
}

async function waffles(d) {
  const p = d.p, inn = spot(8, 37.1, Math.PI), out = spot(8, 33.6, 0); if (!inn) throw new Stop('The kiosk is closed', 'fail'); await d.black(0.4); p.place(inn.x, inn.y + 0.2, inn.z, inn.yaw); G.cam.yaw = inn.yaw; G.cam.offYaw = 0; G.cam.cut?.();
  const q = [0, 1, 2].map((i) => { const s = spot(8 + (i - 1) * 0.3, 34.3 - i * 1.05, 0); return d.extra({ role: ['parent', 'old', 'coach'][i], name: '', x: s.x, z: s.z, y: s.y, yaw: s.yaw, clips: ['idle_look', 'check_watch', 'idle_phone'], team: 'staff' }); }); d.goal('Sell five waffles'); await d.clear(0.5); await d.say(q[0], 'Is it true that you bake today? We heard it at the church.'); const r = await d.mini('waffle', { guests: 5 }) || { score: 0, right: 0 }, right = r.right ?? Math.round(r.score * 5), m = right >= 5 ? 3 : right >= 4 ? 2 : right >= 2 ? 1 : 0; await d.black(0.35); p.place(out.x, out.y, out.z, out.yaw + Math.PI); G.cam.cut?.(); await d.clear(0.5); await d.say(q[0], r.score > 0.7 ? 'Now I have to join the club. Is that how you do it?' : 'It was warm. I give you that.'); const pay = Math.round(60 + 340 * r.score); G.audio?.play('cash_in', { vol: 0.5 }); return result('waffles', m, 'Waffle shift', `${right} of 5 guests got what they asked for`, pay);
}

export const JUST = [
  { id: 'penalties', name: 'Penalties at Justvikbanen', icon: 'ball', kind: 'fun', verb: 'Penalty contest', text: 'Five shots against a keeper from the neighbourhood. Four goals give gold.', when: open, at: () => spot(HL - 13, 14, Math.PI), host: { name: 'The coach in green', role: 'coach', clips: ['idle_look', 'clap', 'point'] }, run: penalties },
  { id: 'freekick', name: 'Free kicks at Justvikbanen', icon: 'ball', kind: 'fun', verb: 'Free kick challenge', text: 'Five free kicks over a wall of boards. Three goals give gold.', when: open, at: () => spot(HL - 24, 17, Math.PI), host: { name: 'Free kick teacher', role: 'footballer', clips: ['stretch', 'idle_look', 'clap'] }, run: freekicks },
  { id: 'waffles', name: 'The waffle kiosk', icon: 'waffle', kind: 'fun', verb: 'Bake waffles in the kiosk', text: 'The kiosk at Justvikbanen needs somebody who can bake. The money goes half to you, half to new nets.', when: () => open() && G.tod > 10 && G.tod < 21, at: () => spot(12.2, 34.6, Math.PI), host: { name: 'Kiosk volunteer', role: 'parent', clips: ['wave', 'idle_look', 'check_watch'] }, run: waffles },
];
