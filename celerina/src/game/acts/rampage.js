// Rampages: one silly weapon, one minute, as many people as you can. The police look away, the crowd keeps coming.
import { G } from '../../core/G.js';
import { hud } from '../director.js';

const R = Math.random, ROLES = ['tourist', 'local', 'rich', 'tourist', 'instructor', 'local'];
const LIST = [
  { id: 'ram-cow', name: 'Cow rampage', gun: 'cow', x: 1003, z: 640, sec: 60, goal: 14, text: 'Hit people with cows' },
  { id: 'ram-cheese', name: 'Cheese rampage', gun: 'cheese', x: 918, z: 598, sec: 60, goal: 16, text: 'Roll cheese over people' },
  { id: 'ram-rocket', name: 'Firework rampage', gun: 'rocket', x: 960, z: 545, sec: 60, goal: 18, text: 'Topple people with fireworks' },
  { id: 'ram-yodel', name: 'Yodel rampage', gun: 'yodel', x: 1070, z: 700, sec: 75, goal: 20, text: 'Yodel people off their feet' },
  { id: 'ram-snow', name: 'Snowball rampage', gun: 'snowball', x: 870, z: 640, sec: 60, goal: 15, text: 'Hit people with snowballs' },
];
const GOLD = 1.6;
async function run(d, S, q) {
  const p = d.p, had = p.weapon, own = p.inv[q.gun] ? { ...p.inv[q.gun] } : null, crowd = []; let score = 0, chain = 0, last = -9, left = q.sec, next = 0; d.law('off'); if (p.onSkis) p.toFoot(true); p.give(q.gun, 200); p.equip(q.gun); d.offs.push(() => { hud().meter?.('ram', null); if (own) p.inv[q.gun] = own; else delete p.inv[q.gun]; p.equip(p.inv[had] ? had : 'fists'); for (const n of crowd) if (!n.removed) { n.persist = false; } G.police && (G.police.off = !!G.antics?.on.nocops); });
  d.goal(q.text, { sub: `${q.goal} in ${q.sec} seconds` }); hud().banner?.(q.name, q.text, 'info'); await d.wait(1.6); d.music('chase');
  const put = () => { const live = crowd.filter((n) => !n.removed && n.able && n.distTo(p) < 40).length; if (live > 11) return; for (let i = crowd.length - 1; i >= 0; i--) { const n = crowd[i]; if (n.removed || n.distTo(p) > 55) { if (!n.removed) G.ai.remove(n); crowd.splice(i, 1); } } if (crowd.length > 20) return; for (let t = 0; t < 8; t++) { const a = G.cam.viewYaw + (R() - 0.5) * 2.6, r = 9 + R() * 15, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = G.world.topAt(x, z, p.y + 2); if (Math.abs(y - p.y) > 3 || G.physics.raycast(p.x, p.y + 1.2, p.z, (x - p.x) / r, (y - p.y) / r, (z - p.z) / r, { max: r + 0.8, terrain: false })) continue; const n = G.ai.spawn({ role: ROLES[Math.floor(R() * ROLES.length)], temper: 'calm', x, z, y, yaw: R() * 6.28, persist: true }); n.job = { k: 'stand', t: 0, yaw: n.yaw, clips: ['idle_look', 'idle_phone', 'wave', 'clap'], gap: 3 }; crowd.push(n); return; } };
  d.on('hit', (e) => { if (e.by !== p || e.target === p || !e.target?.knockdown || (e.type !== 'prank' && e.type !== 'snowball')) return; const n = e.target; if (n._ram > G.time) return; n._ram = G.time + 2.5; chain = G.time - last < 2 ? chain + 1 : 1; last = G.time; score++; if (chain > 1 && chain % 3 === 0) { left += 2; hud().note?.(`${chain} in a row, 2 seconds more`, { tone: 'good', icon: 'star' }); } G.audio?.play('ui_select', { vol: 0.4, rate: 0.9 + Math.min(chain, 10) * 0.07 }); });
  d.every((dt) => { left -= dt; next -= dt; if (next <= 0) { next = 0.35; put(); } const s = Math.max(0, Math.ceil(left)); hud().meter?.('ram', { label: `${score} of ${q.goal}`, text: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, value: Math.min(1, score / q.goal), tone: s < 10 ? 'red' : 'good' }); });
  await d.until(() => left <= 0); d.goal(null); d.music(null); const won = score >= q.goal, pay = score * 15 + (won ? 250 : 0) + (score >= q.goal * GOLD ? 400 : 0); G.economy?.add?.(pay, q.name); hud().banner?.(won ? 'That was not necessary' : 'Time is up', `${score} people, ${pay} francs`, won ? 'pass' : 'fail'); S.won = won; G.events.emit('rampage', { won, score, id: q.id }); if (won && !own) d.offs.push(() => p.give(q.gun, 12)); await d.wait(1.5); return { won, score };
}
export const RAMPAGES = LIST.map((q) => ({ ...q, kind: 'job', icon: q.gun, verb: `Start the ${q.name.toLowerCase()}`, at: () => ({ x: q.x, z: q.z, yaw: 0 }), run: (d, S) => run(d, S, q) }));
