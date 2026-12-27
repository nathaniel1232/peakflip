// Names and scores for jumps, in the words skiers use.
import { wrapAngle } from '../core/math.js';

const FLIP = ['', '', 'Double ', 'Triple '];
export function nameTrick(info, board = false) {
  const turns = Math.round(Math.abs(info.spun) / Math.PI), flips = Math.min(3, Math.round(Math.abs(info.flipped) / (Math.PI * 2))), front = info.flipped > 0, grab = info.grab > 0.55, big = info.airT > 1.1 || info.dist > 16; let pts = 0; const w = []; if (!turns && !flips && !grab) { if (!big) return null; w.push(info.dist > 32 ? 'Huge air' : 'Big air'); }
  if (flips && turns >= 2 && turns < 7) { w.push(FLIP[flips] + (turns >= 5 ? 'cork ' + turns * 180 : front ? 'misty ' + turns * 180 : 'rodeo ' + turns * 180)); } else { if (flips) w.push(FLIP[flips] + (front ? 'front flip' : 'backflip')); if (turns) w.push(String(turns * 180)); } if (grab) w.push(flips || turns ? (board ? 'indy' : 'mute') : board ? 'Indy grab' : 'Mute grab'); pts = turns * 90 + turns * turns * 14 + flips * 420 + flips * flips * 160 + (grab ? 130 : 0) + Math.round(info.airT * 55) + Math.round(Math.max(0, info.dist - 8) * 6); if (info.back) { w.push('to switch'); pts += 60; } let name = w.join(' ').replace(/\s+/g, ' ').trim(); name = name.charAt(0).toUpperCase() + name.slice(1);
  if (info.clean) pts = Math.round(pts * 1.25); return { name, points: Math.round(pts / 10) * 10, clean: info.clean, air: info.airT, dist: info.dist, height: info.height, flips, turns };
}
void wrapAngle;
