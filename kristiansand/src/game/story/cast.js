// How the people of the story look, in July clothes. Same format as chars/looks.js (outfits, prints and signs: chars/people-dress.js).
// The director finds them by the full name or by one of the names. All of them are invented.
import { LOOK_TARJEI, LOOK_IDA } from '../../chars/looks.js';
const hair = (style, color) => ({ style, color });
export const CAST = {
  'Tarjei Vraksund': LOOK_TARJEI,
  'Ida Skarvøy': LOOK_IDA,
  // 79, sells shrimps and waffles, afraid of nothing: flowered dress, apron, cardigan weather is for others
  'Gudrun Vraksund': { sex: 'f', height: 0.925, build: 0.55, skin: 0.13, age: 1, face: 1178, hair: hair('bun', 0xd8d4cb), beard: 0, outfit: 'dress', print: 4, colors: { a: 0x35566f, b: 0x35566f, trim: 0xe6e0d2, print: 0xe6dfcb, boots: 0x3a2a20, scarf: 0xe6e0d2 }, head: 'none', eyes: 'glasses', extra: ['apron'] },
  // 54, always tanned: cream linen, no tie, sunglasses also indoors
  'Henning Grevling': { sex: 'm', height: 1.03, build: 0.5, skin: 0.5, age: 0.56, face: 529, hair: hair('short', 0xc9c4ba), beard: 0, outfit: 'suit', colors: { a: 0xd8cdb6, b: 0xe8e4d8, shirt: 0xa9bfd4, trim: 0xb8ab8f, pants: 0xd8cdb6, boots: 0x6d4b2d, bootsB: 0x3a2a1c }, head: 'none', eyes: 'sunglasses', extra: [] },
  // 47, director of Måkebanken
  'Cecilie Krone': { sex: 'f', height: 1.0, build: 0.28, skin: 0.09, age: 0.47, face: 611, hair: hair('bob', 0xcdb67c), beard: 0, outfit: 'suit', colors: { a: 0x1f3342, b: 0xe9e6de, shirt: 0xe9e6de, trim: 0x16252f, pants: 0x1f3342, boots: 0x15110f }, head: 'none', eyes: 'glasses', extra: [] },
  // 58, buys anything with an engine
  'Kåre Klut': { sex: 'm', height: 0.98, build: 0.95, skin: 0.2, age: 0.66, face: 447, hair: hair('mullet', 0x8f8574), beard: 2, outfit: 'worker', top: 'tee', colors: { a: 0x8f969c, b: 0x1d2c3d, pants: 0x2f4d6b, boots: 0x2a2019, head: 0xa84f2f, headB: 0xa84f2f }, head: 'cap', eyes: 'none', extra: [] },
  // 36, runs Bar Brottsjø
  'Siv Storm': { sex: 'f', height: 1.01, build: 0.38, skin: 0.14, age: 0.34, face: 233, hair: hair('pony', 0x2b1d18), beard: 0, outfit: 'casual', top: 'tank', colors: { a: 0x23262b, b: 0x23262b, pants: 0x2f3a49, boots: 0x3b2a1e, scarf: 0x7a2f35 }, head: 'none', eyes: 'none', extra: ['apron'] },
  // 63, a fast boat and slow stories
  'Dagfinn Dønning': { sex: 'm', height: 1.0, build: 0.62, skin: 0.42, age: 0.82, face: 319, hair: hair('curly', 0xd8d4cb), beard: 3, outfit: 'casual', top: 'knit', shoes: 'boots', colors: { a: 0x24344a, b: 0x24344a, trim: 0x24344a, pants: 0x4a4438, boots: 0x2a2019, head: 0x1f2738, headB: 0x17120f }, head: 'cap', eyes: 'none', extra: [] },
  // 41, head of security: big and tidy
  'Roar Bjelke': { sex: 'm', height: 1.08, build: 1, skin: 0.16, age: 0.4, face: 839, hair: hair('buzz', 0x4a3422), beard: 1, outfit: 'suit', colors: { a: 0x20262b, b: 0xe6e3da, shirt: 0x9fb29a, trim: 0x17191d, pants: 0x20262b, boots: 0x0f0f10 }, head: 'none', eyes: 'none', extra: [] },
  // 56, tired, with a coffee (director: give her c.hold('papercup'))
  'Inspector Bodil Rype': { sex: 'f', height: 0.98, build: 0.48, skin: 0.12, age: 0.74, face: 555, hair: hair('short', 0x9c9891), beard: 0, outfit: 'jacket', colors: { a: 0x6a6450, b: 0x6a6450, trim: 0x4a4436, shirt: 0xd8d2c0, pants: 0x2a2c30, boots: 0x231c17 }, head: 'none', eyes: 'none', extra: [] },
  // smaller parts
  'Grevling security': { sex: 'm', height: 1.04, build: 0.9, skin: 0.18, age: 0.36, face: 77, hair: hair('short', 0x38281a), beard: 0, outfit: 'guard', sign: 6, colors: { a: 0x20403a, b: 0x20403a, trim: 0xc4a45a, pants: 0x1f2226, boots: 0x17181b }, head: 'none', eyes: 'sunglasses', extra: [] },
  'Unni Kvås': { sex: 'f', height: 0.97, build: 0.45, skin: 0.1, age: 0.6, face: 1204, hair: hair('curly', 0x9a5a34), beard: 0, outfit: 'shirt', colors: { a: 0xd9a13b, pants: 0x3f4a3f, boots: 0x5a3a22 }, head: 'none', eyes: 'glasses', extra: [] },
  'Jarle Jett': { sex: 'm', height: 1.02, build: 0.55, skin: 0.45, age: 0.44, face: 81, hair: hair('mullet', 0xc7b083), beard: 1, outfit: 'summer', top: 'tee', shoes: 'sandals', print: 3, colors: { a: 0xe9e6de, pants: 0xc4573f, boots: 0x3a2a1c, print: 0xc4573f }, head: 'none', eyes: 'sunglasses', extra: [] },
  Torbjørn: { sex: 'm', height: 1.0, build: 0.7, skin: 0.12, age: 0.5, face: 402, hair: hair('bald', 0x5d432a), beard: 2, outfit: 'summer', colors: { a: 0x5f7a6a, pants: 0xb9a582, boots: 0xe6e3da }, head: 'none', eyes: 'glasses', extra: [] },
  Preben: { sex: 'm', height: 1.04, build: 0.3, skin: 0.2, age: 0.22, face: 966, hair: hair('short', 0xb59c70), beard: 0, outfit: 'shirt', colors: { a: 0xa9bfd4, pants: 0xb0523f, boots: 0x4a2c1a }, head: 'none', eyes: 'sunglasses', extra: [] },
};
