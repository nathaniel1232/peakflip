// What the police of the city say, what they are called, and what the radio tells everybody who listens.
import { G } from '../core/G.js';
import { CITY, districtAt } from '../world/layout.js';
import { nearEdge } from './traffic-net.js';

const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)];
const FIRST = ['Torleif', 'Gunnhild', 'Oddvar', 'Synnøve', 'Kåre', 'Ragnhild', 'Asbjørn', 'Turid', 'Eivind', 'Solveig', 'Jostein', 'Marit'], LAST = ['Tveitan', 'Lomholt', 'Skarpnes', 'Fidjeli', 'Ålerød', 'Stokkevann', 'Bringsli', 'Myhrdal', 'Vråvik', 'Kvasheim'];
export const officer = () => `${pick(FIRST)} ${pick(LAST)}`;
const SAY = {
  stop: ['Stop there, please.', 'Police. Stop. I mean it nicely.', 'You. Yes, you. Stay.', 'Stand still. It is good for the back.', 'Police. Hands where I can see them.'],
  chase: ['Stop running. I had lunch.', 'You know this city is small.', 'I have your description. It is not flattering.', 'Every time. Every single time.', 'We can do this all day. I get overtime.', 'There is a bridge toll that way.'],
  lost: ['Where did he go?', 'He was right here.', 'Check the bakery.', 'All units, look behind things.'], lostF: ['Where did she go?', 'She was right here.', 'Check the bakery.', 'All units, look behind things.'],
  found: ['There. Same jacket.', 'Got you.', 'I know that walk.', 'Found our friend.'], arrest: ['That is that. Mind your head.', 'You are under arrest. Coffee is free, but it is bad.', 'Come along. We have a waffle iron.'], quit: ['Forget it. I have paperwork.', 'Not today, then.', 'Tell them we lost a tourist.'],
  car: ['Out of the car, please.', 'Engine off. Keys on the roof.', 'Door open. Slowly.'], safe: ['Not here. Put that away.', 'Hands down, everybody. Not here.'], block: ['Close the road.', 'Nobody gets through. Except the bus.'], boat: ['Stop your engine. This is the harbour police.', 'Turn into the wind and stop.'], armed: ['Armed police. Down on the ground.', 'Drop it. Now.'], yes: ['Good choice.', 'Thank you. That saved my knees.'],
};
export const say = (n, key) => { if (!n || n.removed || !n.able) return; if (key === 'lost' && G.leads?.current === 'ida') key = 'lostF'; n.say?.(pick(SAY[key] || SAY.chase)); };
/** Name of the street or the part of town. */
export function where(x, z) { const q = nearEdge(x, z, 60), s = q?.e.name ? CITY?.names?.[q.e.name] : ''; return s || districtAt?.(x, z)?.name || 'the edge of town'; }
const DEED = { theft_car: 'Stolen car', robbery: 'Robbery', assault: 'Somebody was hit', brawl: 'A fight', hit_run: 'Somebody was run over', shooting: 'Shots', murder: 'Somebody is dead', explosion: 'An explosion', vandalism: 'Something broken', trespass: 'Somebody where nobody should be', reckless: 'Bad driving', evasion: 'Somebody ran' };
export const deed = (k) => DEED[k] || 'Trouble';
let last = -99;
/** Short message in the corner, not more often than every six seconds. */
export function radio(text, force = false) { if (!force && G.realTime - last < 6) return; last = G.realTime; G.hud?.note?.(text, { icon: 'police', from: 'Police radio', sec: 4.5 }); }
