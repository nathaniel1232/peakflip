// Games in Bar Brottsjø: arm wrestling, a drinking contest and dancing. Each one is an activity of its own, the game on top of the picture is in ui/mini.js.
import { G } from '../../core/G.js';
import { hud } from '../director.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)], cheer = (vol = 0.6) => G.audio?.play('cheer', { vol });
const ARMS = [['Torleif, retired postman', 100, 0.55, 'I carried the whole of Lund on this shoulder.'], ['Wenche, crane driver', 200, 0.7, 'I lift containers with one finger. This is the finger.'], ['The butcher from Vennesla', 400, 0.85, 'I said good morning to a cow today. She fell over.'], ['Wenche\'s little sister', 800, 1, 'She is the soft one.'], ['Siv', 1500, 1.15, 'I carry six glasses. In each hand.']];
const CUPS = [['A dentist from Oslo', 150, 0.6, 'I will be drilling at eight tomorrow. Pray for them.'], ['Two-Beer Tom', 300, 0.8, 'It was the third one. It is always the third one.'], ['The brass band', 700, 1, 'The tuba is asleep. You win.']];

/** Somebody to play against, on the other side of a table. */
function rival(d, r, name, role) { const q = r.anchors.tables?.[0] || r.anchors.stools?.[0] || d.p, a = d.p.yaw; const n = name === 'Siv' && r.bartender?.able ? r.bartender : d.spawn({ role, name: name.split(',')[0], x: d.p.x + Math.sin(a) * 1.5, z: d.p.z + Math.cos(a) * 1.5, y: q.floor ?? d.p.y, yaw: a + Math.PI, temper: 'calm', team: 'staff' }); if (n !== r.bartender) n.job = { k: 'stand', t: 0, yaw: a + Math.PI, clips: ['idle_look', 'laugh'], gap: 5 }; return n; }

export const arms = {
  id: 'arms', name: 'Arm wrestling', next: (P) => ARMS[Math.min(P.arm, ARMS.length - 1)],
  async run(d, S, r) {
    const P = G.activities.places, [name, stake, level, line] = arms.next(P); if (!G.economy.spend(stake, 'Arm wrestling')) return null; const n = rival(d, r, name, 'barguest'); await d.say(n, line); const q = await d.mini('wrestle', { level, rival: name.split(',')[0] }), win = !!q?.win;
    if (win) { G.economy.add(stake * 2, 'Arm wrestling'); P.arm = Math.min(P.arm + 1, ARMS.length); cheer(); d.p.char?.play('cheer', { fade: 0.2 }); await d.say(n, pick(['Again. No, not again.', 'The table moved.', 'Is that the arm with the watch? That does not count.'])); } else await d.say(n, pick(['You may have it back when it stops shaking.', 'Tell your other hand I am ready.'])); return { won: win };
  },
};
export const cups = {
  id: 'cups', name: 'Drinking contest', next: (P) => CUPS[Math.min(P.cup, CUPS.length - 1)],
  async run(d, S, r) {
    const P = G.activities.places, i = Math.min(P.cup, CUPS.length - 1), [name, stake, speed, line] = CUPS[i]; if (!G.economy.spend(stake, 'Drinking contest')) return null; const q = await d.mini('drink', { rounds: i > 1 ? 4 : 3, rival: name, speed }), win = !!q?.win; for (let k = 0; k < 3; k++) d.p.drink('beer');
    if (win) { G.economy.add(stake * 2, 'Drinking contest'); P.cup = Math.min(P.cup + 1, 3); cheer(0.7); await d.say(name, line); } else await d.say(name, 'Sit down before you fall down.'); void r; return { won: win };
  },
};
export const dance = {
  id: 'dance', name: 'Dancing',
  async run(d, S, r) {
    const p = d.p; p.char?.play('dance_b', { loop: true, fade: 0.3 }); p.still = true; d.offs.push(() => { p.still = false; p.char?.stop?.(0.3); }); const q = await d.mini('dance', { sec: 26 }), k = q?.score ?? 0, L = (G.ai.crowd?.room?.(r.id) || []).filter((n) => n.able && !n.team);
    if (k > 0.75) { for (const n of L) if (R() < 0.7) n.char?.play(pick(['cheer', 'clap']), { upper: true, fade: 0.2 }); cheer(0.8); hud().note?.('Somebody buys you a round', { icon: 'bar', tone: 'good' }); G.after(1.2, () => G.activities.places.serve('beer', r, true)); } else if (k < 0.35) L.find((m) => m.distTo(p) < 6)?.say(pick(['Is he all right?', 'Give them space. More space.', 'My grandfather dances like that. He is a tree.']), 2.6);
    G.activities.note('dance', Math.round(k * 100), (a, b) => a > b); await d.wait(0.5); return { won: k > 0.75, score: k };
  },
};
