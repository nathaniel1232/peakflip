// Invented businesses of the story, each in a real building at a real address. Read by the page, the map worker and the tests alike.
// Everything that breaks the law in the game happens here, never in a place that carries a real name.
/** Number of places in assets/map/city.json: the invented ones come after them. */
export const PLACE0 = 1399, NAME0 = 1474;
/**
 * { id, b: building id, name, kind: kind of room (docs/SYSTEMS.md), sells, cls: overrides the building class, trade: kind of place in city.json, icon, note }
 * x, y, z, yaw: just outside its main door, looking away from the house. Printed by tools/sites.mjs, not typed by hand.
 */
export const SITES = [
  { id: 'home', b: 108712, name: 'Gudruns hus', kind: 'safehouse', cls: 'house', icon: 'home', note: 'Sleep, change, put things away' },
  { id: 'brottsjo', b: 109096, name: 'Bar Brottsjø', kind: 'bar', cls: 'shop', trade: 'bar', icon: 'bar', note: 'Drinks, dancing and arm wrestling' },
  { id: 'bank', b: 108381, name: 'Måkebanken', kind: 'bank', cls: 'shop', trade: 'bank', icon: 'bank', note: 'Money lives here' },
  { id: 'hotel', b: 109473, name: 'Hotel Skagerak Utsikt', kind: 'lobby', cls: 'hotel', icon: 'bag', note: 'A hotel with very soft carpets' },
  { id: 'grevling', b: 109497, name: 'Grevling Eiendom', kind: 'office', cls: 'office', icon: 'bag', note: 'They sell views' },
  { id: 'klut', b: 139676, name: 'Klut Bil og Båt', kind: 'garage', cls: 'warehouse', trade: 'garage', icon: 'garage', note: 'Kåre buys what you find' },
  { id: 'boats', b: 139674, name: 'Dønning Båtutleie', kind: 'shop', sells: 'boats', cls: 'warehouse', trade: 'shop', icon: 'boat', note: 'Boats by the hour' },
  { id: 'parcels', b: 102853, name: 'Pakke & Sånn', kind: 'depot', cls: 'warehouse', trade: 'shop', icon: 'shop', note: 'Parcel rounds' },
  { id: 'skippertak', b: 108437, name: 'Skippertak', kind: 'shop', sells: 'clothes', cls: 'shop', trade: 'clothes', icon: 'clothes', note: 'New clothes, new person' },
  { id: 'fiskekroken', b: 108399, name: 'Fiskekroken', kind: 'shop', sells: 'gear', cls: 'shop', trade: 'sportshop', icon: 'gun', note: 'Rods, flares, knives and strong opinions' },
  { id: 'glitter', b: 108487, name: 'Gull og Glitter', kind: 'shop', sells: 'jewels', cls: 'shop', trade: 'shop', icon: 'gem', note: 'Small, bright, expensive' },
  { id: 'bolla', b: 107761, name: 'Bakeriet Bolla', kind: 'shop', sells: 'bakery', cls: 'shop', trade: 'cafe', icon: 'shop', note: 'Fresh every morning' },
  { id: 'kalosje', b: 108376, name: 'Kaffe Kalosje', kind: 'shop', sells: 'cafe', cls: 'shop', trade: 'cafe', icon: 'shop', note: 'Coffee and cake' },
  { id: 'albuen', b: 107953, name: 'Apotek Albuen', kind: 'shop', sells: 'pharmacy', cls: 'shop', trade: 'pharmacy', icon: 'heal', note: 'Painkillers and plasters' },
  { id: 'kringla', b: 108369, name: 'Kiosk Kringla', kind: 'shop', sells: 'kiosk', cls: 'shop', trade: 'kiosk', icon: 'shop', note: 'Hot dogs and small things' },
  { id: 'kringla-grim', b: 102435, name: 'Kiosk Kringla', kind: 'shop', sells: 'kiosk', cls: 'shop', trade: 'kiosk', icon: 'shop', note: 'Hot dogs and small things' },
  { id: 'kringla-vagsbygd', b: 168581, name: 'Kiosk Kringla', kind: 'shop', sells: 'kiosk', cls: 'shop', trade: 'kiosk', icon: 'shop', note: 'Hot dogs and small things' },
  { id: 'kringla-som', b: 115560, name: 'Kiosk Kringla', kind: 'shop', sells: 'kiosk', cls: 'shop', trade: 'kiosk', icon: 'shop', note: 'Hot dogs and small things' },
  { id: 'kringla-flekkeroy', b: 237948, name: 'Kiosk Kringla', kind: 'shop', sells: 'kiosk', cls: 'shop', trade: 'kiosk', icon: 'shop', note: 'Hot dogs and small things' },
  { id: 'kringla-randesund', b: 152847, name: 'Kiosk Kringla', kind: 'shop', sells: 'kiosk', cls: 'shop', trade: 'kiosk', icon: 'shop', note: 'Hot dogs and small things' },
  { id: 'kringla-strai', b: 33059, name: 'Kiosk Kringla', kind: 'shop', sells: 'kiosk', cls: 'shop', trade: 'kiosk', icon: 'shop', note: 'Hot dogs and small things' },
];
/* doors */
const DOORS = {
  home: [-2435.38, 6.55, -989.94, -2.334],
  brottsjo: [-2709.01, 6.82, -720.75, 0.829],
  bank: [-2663.62, 7.15, -766.68, 0.799],
  hotel: [-2740.67, 2.58, -346.37, 0.820],
  grevling: [-2738.24, 3.19, -414.52, -0.770],
  klut: [-3945.27, 1.14, 1729.16, 1.649],
  boats: [-3944.03, 1.05, 1773.10, -1.068],
  parcels: [-4325.36, 23.08, -1329.13, 0.088],
  skippertak: [-2722.89, 7.55, -907.75, -2.340],
  fiskekroken: [-2697.61, 7.73, -838.47, 0.808],
  glitter: [-2707.99, 7.56, -996.60, -0.804],
  bolla: [-2624.31, 8.87, -1258.38, 0.787],
  kalosje: [-2798.14, 6.83, -765.99, 0.795],
  albuen: [-2513.36, 6.53, -1028.29, 0.802],
  kringla: [-2745.44, 7.91, -822.73, -0.767],
  'kringla-grim': [-5030.68, 22.52, -1732.22, -1.205],
  'kringla-vagsbygd': [-4753.86, 1.78, 2178.58, 1.723],
  'kringla-som': [1015.40, 55.35, -1113.47, -1.201],
  'kringla-flekkeroy': [-2229.48, 1.10, 6602.85, -2.401],
  'kringla-randesund': [2767.02, 4.08, 1425.78, -1.574],
  'kringla-strai': [-6753.21, 29.58, -5222.93, -2.667],
};
/* end */
SITES.forEach((s, i) => { s.i = i; const d = DOORS[s.id]; if (d) [s.x, s.y, s.z, s.yaw] = d; });
export const site = Object.fromEntries(SITES.map((s) => [s.id, s])), siteOf = new Map(SITES.map((s) => [s.b, s]));
/** Puts the invented places into city.json as it was loaded: shops and signs then treat them like all others. */
export function addSites(c) { if (c.places.length !== PLACE0 || c.names.length !== NAME0) { if (!c.sites) console.warn('sites.js does not fit this map', c.places.length, c.names.length); return c; } c.sites = true; for (const s of SITES) { c.places.push([s.name, Math.max(0, c.kinds.indexOf(s.trade || '')), s.x || 0, s.z || 0, 0, 0]); c.names.push(s.name); } return c; }
/** Changes a building that belongs to the story. */
export function dress(b) { const s = siteOf.get(b.id); if (!s) return b; b.site = s.id; if (s.cls) b.cls = s.cls; b.name = NAME0 + s.i; b.places = s.trade ? [PLACE0 + s.i] : []; b.units = 1; return b; }
