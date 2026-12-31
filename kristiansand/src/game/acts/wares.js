// What can be bought where: opening hours, menus and shelves. Only tables, places.js does the selling.
import { G } from '../../core/G.js';
import { HOURS } from '../../ui/town.js';

/** Food: name, price, how much it heals, what is held in the hand. */
export const FOOD = {
  waffle: ['Waffle with brown cheese', 45, 28, null], shrimps: ['A bag of shrimps', 189, 60, null], hotdog: ['Hot dog in lompe', 55, 30, 'hotdog'], icecream: ['Soft ice with sprinkles', 42, 14, 'icecream'], snack: ['Chocolate wafer', 39, 12, null], bun: ['Cinnamon bun', 39, 22, null], bread: ['Half a loaf and a tube of caviar', 59, 34, null],
  cake: ['Slice of almond cake', 65, 26, null], sandwich: ['Shrimp sandwich, tall', 169, 48, null], soup: ['Fish soup', 199, 65, null], pizza: ['Pizza for two, for one', 249, 80, null], burger: ['Burger and fries', 169, 62, null], fishcakes: ['Fish cakes, still warm', 79, 40, null], banana: ['A banana', 9, 8, null],
};
/** Drinks: name, price, what is held in the hand. The effect is in player.drink. */
export const DRINK = {
  beer: ['Beer', 109, 'beer'], shot: ['Aquavit', 95, 'shot_glass'], cocktail: ['Pink skerry', 169, 'cocktail'], champagne: ['Glass of champagne', 189, 'champagne'], coffee: ['Coffee', 49, 'papercup'], water: ['Water', 35, 'papercup'], soda: ['Yellow soda', 45, 'papercup'], chocolate: ['Hot chocolate', 59, 'mug'],
};
/** By room id first, then by what the shop sells. */
export const MENU = {
  brottsjo: ['beer', 'shot', 'cocktail', 'champagne', 'coffee', 'water'], bar: ['beer', 'shot', 'cocktail', 'soda', 'water'], kiosk: ['hotdog', 'icecream', 'waffle', 'snack', 'soda', 'coffee'], gas: ['hotdog', 'snack', 'coffee', 'soda', 'water'], bakery: ['bun', 'cake', 'sandwich', 'coffee', 'chocolate'], cafe: ['coffee', 'waffle', 'cake', 'sandwich', 'chocolate', 'soda'],
  restaurant: ['soup', 'pizza', 'sandwich', 'beer', 'champagne', 'water'], fastfood: ['burger', 'hotdog', 'icecream', 'soda'], grocery: ['banana', 'bread', 'fishcakes', 'snack', 'soda', 'water'], hotel: ['coffee', 'sandwich', 'champagne', 'water'], cinema: ['snack', 'soda', 'icecream'], museum: ['coffee', 'waffle'],
};
/** Small things from ordinary shops: name, price, a word about it. They go into the pocket and into the statistics. */
export const GOODS = {
  glitter: [['Silver seagull', 290, 'It looks at your sandwich'], ['Gold seagull', 4900, 'The same look, more expensive'], ['Watch with a depth meter', 7900, 'Good to 300 metres. The harbour has nine'], ['The Skagerak necklace', 64000, 'Comes with its own guard']],
  jewels: [['Silver ring', 450, 'Fits somebody'], ['Pearl on a string', 1200, 'Found by an oyster']], books: [['Crime novel, 612 pages', 249, 'The skipper did it'], ['Map of the skerries', 199, 'Every rock, too late'], ['Postcard', 19, 'Sun on the front, rain on the stamp']], flowers: [['Bunch of tulips', 149, 'Say sorry with these'], ['Cactus', 89, 'Say it with this']],
  clothes: [['Sun hat', 199, 'Gone with the first wind'], ['Three pairs of socks', 129, 'Four socks of each']], sportshop: [['Football', 299, 'Round'], ['Swimming goggles', 179, 'The sea stings all the same']], toys: [['Rubber lobster', 99, 'It squeaks'], ['Kite', 249, 'For the wind you always get']], electronics: [['Charging cable', 299, 'It will be lost by Thursday'], ['Pocket radio', 599, 'Finds one station']],
  optician: [['Sunglasses', 899, 'Now nobody knows you. Except everybody']], cosmetics: [['Sun cream, factor 30', 169, 'Everybody forgets the ears'], ['Aftersun', 149, 'For those who forgot']], gallery: [['A small painting of a boat', 2400, 'The boat is for sale too']], thrift: [['Jumper with a moose on it', 60, 'It has been loved']], pets: [['Rubber bone', 79, 'You have no dog']], home: [['Candle holder', 249, 'Everybody has nine']], hobby: [['One kilo of screws', 119, 'None of them fits']],
  shop: [['Fridge magnet, lighthouse', 59, 'Proof that you were here'], ['Umbrella hat', 129, 'Both hands free']],
};
/** Fiskekroken. id is a weapon of combat.js, n its rounds. */
export const GEAR = [['rod', 'Fishing rod', 690, 'For fish. Mostly'], ['oar', 'Oar', 540, 'A pair is cheaper, says the sign. It is not'], ['wrench', 'Pipe wrench', 390, 'Loosens everything'], ['umbrella', 'Umbrella', 199, 'Southern Norway, basic kit'], ['snowball', 'Bag of old shrimps', 149, 'Throw them. Nobody asks twice', 12], ['flare', 'Flare gun', 1900, 'For emergencies. Yours or theirs', 6], ['flare', 'Six more flares', 420, 'Red ones', 6]];
export const PHARMACY = [['pill', 'Painkillers', 89, 'Health back at once'], ['head', 'Headache powder', 69, 'You will be sober in a minute'], ['plaster', 'Plasters with anchors on', 45, 'Helps a little, looks good'], ['cream', 'Sun cream', 169, 'Everybody forgets the ears']];
/** Outfit prices by the order in chars/looks.js. */
export const OUTFIT = { tarjei: [0, 490, 890, 690, 2900, 290], ida: [0, 890, 390, 1200, 690, 390] };
/** Boats by the hour at Dønning: kind, name, price, note, which berth. */
export const HIRE = [['dinghy', 'Dinghy with an outboard', 350, 'Slow, dry, honest', 0], ['snekke', 'Snekke', 550, 'Older than you and in better shape', 1], ['speedboat', 'Brenning speedboat', 1400, 'Do not tell him how fast you went', 2], ['jetski', 'Water scooter', 900, 'Everybody on land will hate you', 3]];

const H = { shop: [10, 18], grocery: [7, 23], kiosk: [7, 23], gas: [0, 26], cafe: [8, 18], bakery: [6, 16], restaurant: [12, 23], fastfood: [10, 27], bar: [15, 27], pharmacy: [9, 20], hotel: [0, 26], bank: [10, 15] };
/** Is a room open for customers now? Gives { open, from } with the hour it opens again. The hours on the door (ui/town.js) count first. */
export function hours(r, tod = G.tod) { const id = String(r.site && typeof r.site === 'string' ? r.site : r.id).startsWith('kringla') ? 'kringla' : r.id, q = HOURS.find((h) => h.id === id), [a, b] = q ? [q.a, q.b] : r.kind === 'lobby' || r.kind === 'safehouse' || r.kind === 'police' || r.kind === 'hospital' ? [0, 26] : H[r.sells] || H[r.kind] || H.shop; return { open: (tod >= a && tod < b) || tod + 24 < b, from: a, to: b % 24 }; }
