// What goes on in Kristiansand: opening hours, things to go to, and a football league that nobody outside of it has heard of. The same day always looks the same.
import { G } from '../core/G.js';
import { landmark, front } from '../world/layout.js';

export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The game begins on a Friday in July. */
export const weekday = (day = G.day) => WEEK[(day + 3) % 7];
export const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** [place, opens, closes, note]. These are the hours on the door. */
export const HOURS = [['brottsjo', 15, 26, 'Happy hour from four to six. Regret from seven'], ['fishquay', 9, 17, 'Gudrun opens when the first person is hungry'], ['maake', 10, 15, 'Closed for lunch, coffee and thinking'], ['kringla', 7, 23, 'Sausages at any hour that has a number'], ['kalosje', 8, 18, 'Coffee, and people who are writing a book'], ['bolla', 6, 15, 'The cinnamon buns are gone by ten'], ['skippertak', 10, 18, 'Striped jumpers in every colour of blue'], ['fiskekroken', 9, 17, 'Rods, flares, opinions'], ['glitter', 10, 17, 'Ring the bell. Smile at the camera'], ['albuen', 9, 20, 'Plasters, and a lecture'], ['klut', 8, 16, 'Or when Kåre feels like it'], ['boats', 8, 21, 'Bring it back with the same number of holes'], ['parcels', 7, 19, 'Your parcel is here. Somewhere']].map(([id, a, b, note]) => ({ id: id === 'maake' ? 'bank' : id, a, b, note })).filter((q) => landmark[q.id]);
export const openNow = (q, tod = G.tod) => (tod >= q.a && tod < q.b) || tod + 24 < q.b;

/** Things that are on: [place, hour, name, note, days of the week it can be on (0 = Monday) or null for any]. */
const EVENTS = [
  ['torvet', 9, 'Vegetable market', 'Potatoes with a family history', null], ['kilden', 19, 'Concert for two tubas', 'One of them is on time', [3, 4, 5]], ['fort', 18, 'Brass band rehearsal', 'Outdoors, because of the neighbours', [0, 1, 2]], ['bystranda', 12, 'Sand castle competition', 'Planning permission not needed', [5, 6]], ['fishquay', 11, 'Shrimp peeling, open class', 'The record is one kilo in four minutes. It is Gudrun\'s', [2, 4, 6]],
  ['ravnedalen', 18, 'Songs in the park', 'Bring a blanket and low expectations', [3, 4, 5, 6]], ['aquarama', 17, 'Aqua aerobics', 'The deep end is full', [0, 2, 4]], ['justvikbanen', 18, 'Open training', 'The team in green needs somebody to pass to', [1, 3]], ['stadium', 19, 'Veterans against veterans', 'An ambulance has been asked to stay near', [6]], ['baneheia', 10, 'Guided walk', 'The guide has been lost only once', [5, 6]],
  ['cannon', 13, 'Tour of the very large cannon', 'It is still not loaded', [2, 5, 6]], ['brottsjo', 21, 'Quiz night', 'Every question is about the owner', [1, 3]], ['brottsjo', 22, 'Karaoke', 'You have been warned in time', [4, 5]], ['uia', 14, 'Lecture: why it always rains on holidays', 'Outdoors if the weather is good', [0, 1, 2, 3]], ['hamresanden', 11, 'Swimming for beginners', 'The water is wet. That is lesson one', [5, 6]], ['domkirke', 12, 'Organ at noon', 'Twenty minutes. The benches are hard', [2, 3, 4]],
  ['torvet', 15, 'Free waffles from an insurance company', 'Read what you sign', [4]], ['flekkeroy', 12, 'Wooden boat day', 'Everybody polishes. Nobody sails', [6]],
];
/** What is on that day, in order: { id, at, name, note }. */
export function events(day = G.day) { const w = (day + 3) % 7, r = mulberry(day * 7919 + 5), L = EVENTS.filter((e) => !e[4] || e[4].includes(w)).map((e) => [r() + (e[4] ? 0 : 0.2), e]).sort((a, b) => a[0] - b[0]).slice(0, 5).map(([, e]) => ({ id: e[0], at: e[1], name: e[2], note: e[3] })); return L.sort((a, b) => a.at - b.at); }
export const placeOf = (id) => ({ ...front(id, 1), name: landmark[id].name });

/** Eight teams, two rounds against everybody, one round a day. Then it begins again and nobody has learned anything. */
export const TEAMS = [['Just', 1.75], ['Odderøya Fort', 1.55], ['Vågsbygd Verft', 1.5], ['Posebyen Hagelag', 1.05], ['Randesund Naust', 1.4], ['Tveit Traktor', 1.3], ['Flekkerøy Tunnel', 1.45], ['Fiskebrygga Reker', 1.15]];
export const LEAGUE = 'Skjærgårdsserien', ROUNDS = 14, PLAYED = 6;
const goals = (r, m) => { let n = 0, p = Math.exp(-m), s = p; const u = r(); while (u > s && n < 7) { n++; p *= m / n; s += p; } return n; };
/** The games of a round (0..13) in a season: [home, away, goals, goals]. */
export function round(season, n) { const T = [0, 1, 2, 3, 4, 5, 6, 7], k = n % 7, rot = [0, ...T.slice(1).map((_, i, a) => a[(i + k) % 7])], r = mulberry(season * 9176 + n * 131 + 77), out = []; for (let i = 0; i < 4; i++) { let a = rot[i], b = rot[7 - i]; if ((k + i) % 2) [a, b] = [b, a]; if (n >= 7) [a, b] = [b, a]; out.push([a, b, goals(r, TEAMS[a][1] * 1.12), goals(r, TEAMS[b][1] * 0.9)]); } return out; }
/** Where the league stands: { season, n: rounds played, table, last: games, next: games }. Results are in at nine in the evening. */
export function league(day = G.day, tod = G.tod) {
  const all = PLAYED + day - (tod < 21 ? 1 : 0), season = Math.floor((all - 1) / ROUNDS), n = ((all - 1) % ROUNDS) + 1, S = TEAMS.map(([name], i) => ({ i, name, n: 0, w: 0, d: 0, l: 0, f: 0, a: 0, p: 0 })); for (let k = 0; k < n; k++) for (const [a, b, x, y] of round(season, k)) { const A = S[a], B = S[b]; A.n++; B.n++; A.f += x; A.a += y; B.f += y; B.a += x; if (x > y) { A.w++; B.l++; A.p += 3; } else if (x < y) { B.w++; A.l++; B.p += 3; } else { A.d++; B.d++; A.p++; B.p++; } } S.sort((x, y) => y.p - x.p || y.f - y.a - x.f + x.a || y.f - x.f || x.i - y.i); return { season, n, table: S, last: round(season, n - 1), next: n < ROUNDS ? round(season, n) : round(season + 1, 0) };
}
