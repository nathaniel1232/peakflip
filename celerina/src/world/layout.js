// The map of the world, shared by the Node terrain baker and the game. Data and pure functions only.
//
// World frame: metres, x east, z south, y up. y = 0 is the ice of the lake (1768 m). Everything is St. Moritz at 0.7 scale.
// Yaw convention everywhere: rot 0 faces +z (south); forward = (sin rot, cos rot).
import { resample, rng, hypot2 } from '../core/math.js';

export const WORLD = { size: 5120, half: 2560, n: 2048, cell: 2.5, far: 16000 };
export const geo = (lat, lon) => [(lon - 9.8387) * 53620 + 900, -(lat - 46.4983) * 77840 + 600];
export const elev = (m) => (m - 1768) * 0.7;
export const metres = (y) => Math.round(y / 0.7 + 1768);

// ---- lake ------------------------------------------------------------------------------------------------------
export const LAKE = [[852, 1292], [826, 1212], [872, 1122], [962, 1012], [1082, 902], [1222, 812], [1372, 742], [1522, 682], [1662, 622], [1772, 586], [1846, 604], [1856, 684], [1786, 782], [1666, 882], [1532, 972], [1392, 1062], [1262, 1152], [1112, 1242], [972, 1304]];
export function inPoly(poly, x, z) {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c;
}
/** Signed distance to a polygon, negative inside. */
export function polyDist(poly, x, z) {
  let d = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); d = Math.min(d, hypot2(x - a[0] - ex * t, z - a[1] - ez * t)); } return inPoly(poly, x, z) ? -d : d;
}

// ---- roads (graph) ---------------------------------------------------------------------------------------------
export const NODES = {
  bad: [610, 1300], badW: [400, 1404], badS: [560, 1520], badE: [742, 1392], sig: [292, 1292], suv: [-330, 1790], champ: [-640, 2556], somp: [640, 860],
  dorfW: [745, 690], plaza: [900, 600], palace: [1075, 588], kulm: [1215, 545], station: [1404, 634], upE: [1160, 452], upW: [800, 488], chant: [404, 306],
  outlet: [1660, 505], cres: [1700, -180], cel: [1760, -560], celE: [2010, -604], celS: [1902, -418], exitE: [2556, -1500], lakeW: [838, 1140],
  // lake quarter
  lejA: [808, 768], lejB: [990, 805], lejC: [1086, 752], lejD: [1155, 700], lejE: [812, 866],
};
// zone decides what gets built along the road; w is the carriageway width
const R = (id, name, a, b, mid, w, zone, o = {}) => ({ id, name, a, b, w, zone, walk: zone === 'dorf' || zone === 'bad' || zone === 'cel', lamps: zone !== 'open', ctrl: [NODES[a], ...mid, NODES[b]], ...o });
export const ROADS = [
  R('grevas1', 'Via Grevas', 'bad', 'lakeW', [[730, 1240]], 7.5, 'bad'),
  R('grevas2', 'Via Grevas', 'lakeW', 'station', [[868, 1040], [990, 900], [1130, 790], [1275, 700]], 7.5, 'shore'),
  R('grevas3', 'Via Grevas', 'station', 'outlet', [[1530, 574]], 7.5, 'shore'),
  R('cresta', 'Via Cresta', 'outlet', 'cres', [[1742, 390], [1772, 200], [1736, 0]], 7.5, 'open'),
  R('celer1', 'Via Maistra Celerina', 'cres', 'cel', [[1702, -380]], 7, 'cel'),
  R('celer2', 'Via Maistra Celerina', 'cel', 'celE', [[1884, -622]], 7, 'cel'),
  R('celer3', 'Via San Gian', 'cel', 'celS', [[1822, -470]], 6, 'cel'),
  R('celer4', 'Via San Gian', 'celS', 'celE', [[1990, -484]], 6, 'cel'),
  R('samedan', 'Samedan road', 'celE', 'exitE', [[2180, -800], [2350, -1150]], 7.5, 'open'),
  R('arona', 'Via Arona', 'station', 'kulm', [[1322, 594]], 7, 'dorf'),
  R('serlas1', 'Via Serlas', 'kulm', 'palace', [[1146, 578]], 7, 'dorf'),
  R('serlas2', 'Via Serlas', 'palace', 'plaza', [[990, 598]], 7, 'dorf'),
  R('maistra', 'Via Maistra', 'plaza', 'dorfW', [[820, 634]], 7, 'dorf'),
  R('somplaz1', 'Via Somplaz', 'dorfW', 'somp', [[692, 772]], 7.5, 'dorf'),
  R('somplaz2', 'Via Somplaz', 'somp', 'bad', [[604, 960], [576, 1080], [584, 1200]], 7.5, 'bad'),
  R('tinus1', 'Via Tinus', 'kulm', 'upE', [[1210, 494]], 6.5, 'dorf'),
  R('tinus2', 'Via Tinus', 'upE', 'upW', [[1050, 436], [920, 450]], 6.5, 'dorf'),
  R('veglia', 'Via Veglia', 'upW', 'dorfW', [[752, 566], [738, 630]], 6.5, 'dorf'),
  R('posta', 'Via da la Posta', 'upW', 'plaza', [[846, 536]], 6, 'dorf'),
  R('chantarella', 'Via Chantarella', 'upW', 'chant', [[706, 440], [604, 466], [522, 440], [536, 372], [606, 330], [560, 268], [474, 276]], 6, 'open'),
  R('mezdi', 'Via Mezdi', 'bad', 'badW', [[504, 1352]], 7, 'bad'),
  R('bagns', 'Via dals Bagns', 'bad', 'badE', [[676, 1338]], 7, 'bad'),
  R('salet', 'Via Salet', 'badE', 'badS', [[672, 1470]], 6.5, 'bad'),
  R('paracelsus', 'Via Paracelsus', 'badS', 'badW', [[470, 1484]], 6.5, 'bad'),
  R('signalweg', 'Via Signal', 'badW', 'sig', [[334, 1346]], 6, 'bad'),
  R('suvretta1', 'Via Suvretta', 'badW', 'suv', [[250, 1500], [60, 1604], [-140, 1704]], 7, 'suv'),
  R('suvretta2', 'Champfèr road', 'suv', 'champ', [[-450, 1980], [-560, 2260]], 7, 'open'),
];

/**
 * The lake quarter below the old centre. The road along the lake is cut into five pieces at the new junctions; it keeps its exact line.
 * Houses are numbered in two passes, so every older lot keeps its number.
 */
const CUTS = [['shoreA', 958, 926], ['shoreD', 1003, 880], ['shoreB', 1163, 768], ['shoreC', 1234, 724]];
const NEW = [
  R('lej1', 'Via dal Lej', 'dorfW', 'lejA', [[776, 722]], 6.5, 'dorf'),
  R('lej2', 'Via dal Lej', 'lejA', 'lejB', [[848, 796], [922, 810]], 6.5, 'dorf'),
  R('lej3', 'Via dal Lej', 'lejB', 'lejC', [[1040, 784]], 6.5, 'dorf'),
  R('lej4', 'Via dal Lej', 'lejC', 'lejD', [[1120, 722]], 6.5, 'dorf'),
  R('sela1', 'Via Sela', 'lejD', 'shoreC', [[1196, 704]], 6.5, 'dorf'),
  R('sela2', 'Via Sela', 'lejD', 'shoreB', [[1164, 736]], 6.5, 'dorf'),
  R('punt1', 'Via Punt', 'lejB', 'shoreD', [[996, 844]], 6.5, 'dorf'),
  R('flur1', 'Via Flurina', 'lejA', 'lejE', [[814, 818]], 6.5, 'dorf'),
  R('flur2', 'Via Flurina', 'lejE', 'shoreA', [[850, 886], [908, 906]], 6.5, 'dorf'),
  R('flur3', 'Via Flurina', 'somp', 'lejE', [[694, 868], [752, 872]], 6.5, 'dorf'),
];

// Railway from the station past Celerina, single track, red mountain train
export const RAIL = { id: 'rail', w: 5, ctrl: [[1290, 746], [1404, 668], [1540, 596], [1690, 530], [1800, 400], [1846, 200], [1830, 0], [1800, -200], [1850, -340], [2010, -380], [2160, -560], [2330, -900], [2556, -1380]] };

// ---- pistes ----------------------------------------------------------------------------------------------------
// w = half width in metres. Points run downhill.
export const PISTES = [
  { id: 'nair', no: 1, name: 'Piz Nair', grade: 'red', w: 20, top: 867, pts: [[-1780, -14], [-1690, 96], [-1560, 180], [-1380, 196], [-1200, 128], [-1030, 24], [-850, -90], [-660, -176], [-470, -262], [-330, -304]] },
  { id: 'suvretta', no: 2, name: 'Val Suvretta', grade: 'black', w: 17, top: 867, pts: [[-1780, -14], [-1698, 88], [-1600, 172], [-1512, 272], [-1430, 372], [-1350, 470], [-1284, 560], [-1220, 646], [-1196, 742], [-1232, 836], [-1300, 920], [-1318, 1010], [-1246, 1096], [-1080, 1200], [-880, 1370], [-690, 1530], [-520, 1660]] },
  { id: 'chantarella', no: 3, name: 'Chantarella', grade: 'red', w: 19, pts: [[-236, -282], [-196, -160], [-110, -40], [-16, 52], [84, 110], [190, 150], [290, 206], [330, 256]] },
  { id: 'salastrains', no: 4, name: 'Salastrains', grade: 'blue', w: 24, pts: [[-290, -270], [-372, -120], [-384, 50], [-318, 196], [-204, 300], [-70, 356], [70, 368], [200, 336], [310, 300]] },
  { id: 'dorf', no: 5, name: 'Dorf run', grade: 'blue', w: 14, pts: [[380, 280], [440, 330], [470, 390], [540, 500], [620, 548], [700, 548]] },
  { id: 'signal', no: 6, name: 'Signal', grade: 'red', w: 18, pts: [[-392, 40], [-470, 220], [-510, 420], [-478, 610], [-400, 780], [-318, 930], [-190, 1030], [-60, 1080], [80, 1130], [190, 1196], [256, 1232]] },
  { id: 'glina', no: 7, name: 'Glüna', grade: 'blue', w: 22, pts: [[-270, -390], [-320, -520], [-262, -660], [-130, -760], [30, -840], [200, -896], [340, -926]] },
  { id: 'celerina', no: 8, name: 'Celerina', grade: 'red', w: 18, pts: [[430, -936], [580, -950], [740, -912], [880, -836], [1030, -796], [1180, -772], [1330, -716], [1480, -660], [1620, -632]] },
  { id: 'trais', no: 9, name: 'Trais Fluors', grade: 'red', w: 20, pts: [[-760, -1310], [-620, -1376], [-440, -1366], [-260, -1296], [-90, -1216], [80, -1120], [220, -1020], [350, -950]] },
  { id: 'grischa', no: 10, name: 'Fuorcla Grischa', grade: 'black', w: 17, pts: [[-1690, -930], [-1560, -850], [-1380, -816], [-1200, -850], [-1020, -920], [-820, -960], [-600, -976], [-380, -980], [-150, -970], [100, -960], [320, -940]] },
  { id: 'staz', no: 11, name: 'Lej da Staz trail', grade: 'blue', w: 7, pts: [[1700, 960], [1840, 900], [1990, 850], [2150, 780], [2290, 690], [2400, 560], [2380, 380], [2250, 200], [2100, 20], [1980, -160], [1920, -330]] },
  { id: 'park', no: 12, name: 'Corviglia Park', grade: 'black', w: 16, pts: [[-420, -300], [-520, -160], [-590, 0], [-600, 170], [-560, 330], [-520, 420]] },
];

// ---- lifts -----------------------------------------------------------------------------------------------------
export const LIFTS = [
  { id: 'funi1', name: 'Dorf - Chantarella', kind: 'funicular', a: [742, 528], b: [366, 284], speed: 7 },
  { id: 'funi2', name: 'Chantarella - Corviglia', kind: 'funicular', a: [346, 262], b: [-250, -344], speed: 8 },
  { id: 'nair', name: 'Corviglia - Piz Nair', kind: 'cablecar', a: [-318, -368], b: [-1796, -52], speed: 11 },
  { id: 'signal', name: 'Bad - Signal', kind: 'cablecar', a: [262, 1262], b: [-322, 966], speed: 9 },
  { id: 'marguns', name: 'Celerina - Marguns', kind: 'gondola', a: [1652, -592], b: [420, -908], speed: 6, gap: 90 },
  { id: 'trais', name: 'Marguns - Trais Fluors', kind: 'chair', a: [330, -990], b: [-744, -1336], speed: 5, gap: 34 },
  { id: 'glina', name: 'Marguns - Corviglia', kind: 'chair', a: [330, -880], b: [-214, -372], speed: 5, gap: 34 },
  { id: 'munt', name: 'Salastrains - Corviglia', kind: 'chair', a: [40, 330], b: [-300, -236], speed: 5, gap: 34 },
  { id: 'suvretta', name: 'Suvretta - Munt da San Murezzan', kind: 'chair', a: [-540, 1620], b: [-640, 420], speed: 5.5, gap: 40 },
  { id: 'grischa', name: 'Val Schlattain - Fuorcla Grischa', kind: 'chair', a: [-560, -1010], b: [-1668, -952], speed: 5.5, gap: 40 },
];

// ---- landmarks -------------------------------------------------------------------------------------------------
// w along the front, d deep, rot = direction the front faces. pad: metres of level ground around the footprint.
const S = Math.PI, E = Math.PI / 2, N = Math.PI, W = -Math.PI / 2; void S;
export const LANDMARKS = [
  { id: 'palace', name: 'Sternberg Palace Hotel', kind: 'grandhotel', x: 1066, z: 640, rot: 0.42, w: 74, d: 24, floors: 6, pad: 14 },
  { id: 'kulm', name: 'Hotel Kuhlhorn', kind: 'grandhotel', x: 1118, z: 512, rot: 0.2, w: 66, d: 20, floors: 5, pad: 8 },
  { id: 'tower', name: 'Leaning Tower', kind: 'leaningtower', x: 1012, z: 498, rot: 0, w: 7, d: 7, floors: 6, pad: 6 },
  { id: 'church', name: 'Dorf church', kind: 'church', x: 934, z: 652, rot: -0.3, w: 13, d: 26, floors: 2, pad: 6 },
  { id: 'fair', name: 'Funfair', kind: 'fair', x: 982, z: 526, rot: 0, w: 62, d: 42, floors: 0, pad: 3 },
  { id: 'station', name: 'St. Moritz station', kind: 'station', x: 1352, z: 672, rot: -2.6, w: 56, d: 13, floors: 2, pad: 8 },
  { id: 'funibase', name: 'Funicular', kind: 'liftstation', x: 748, z: 534, rot: 2.15, w: 18, d: 14, floors: 2, pad: 5 },
  { id: 'police', name: 'Police station', kind: 'police', x: 668, z: 716, rot: 0.98, w: 26, d: 15, floors: 3, pad: 8 },
  { id: 'bank', name: 'Bank Edelweiss', kind: 'bank', x: 858, z: 652, rot: -2.65, w: 24, d: 16, floors: 4, pad: 4 },
  { id: 'clinic', name: 'Klinik Gips', kind: 'clinic', x: 668, z: 1190, rot: -1.35, w: 40, d: 18, floors: 4, pad: 9 },
  { id: 'baths', name: 'Hotel des Bains', kind: 'grandhotel', x: 612, z: 1424, rot: 2.8, w: 92, d: 24, floors: 5, pad: 12 },
  { id: 'signalbase', name: 'Signal cable car', kind: 'liftstation', x: 268, z: 1258, rot: 0.75, w: 24, d: 20, floors: 2, pad: 8 },
  { id: 'suvrettahouse', name: 'Suvretta Castle Hotel', kind: 'grandhotel', x: -404, z: 1722, rot: 0.75, w: 104, d: 24, floors: 6, pad: 16 },
  { id: 'celbase', name: 'Celerina gondola', kind: 'liftstation', x: 1662, z: -596, rot: 1.25, w: 30, d: 20, floors: 2, pad: 14 },
  { id: 'sangian', name: 'San Gian', kind: 'sangian', x: 2110, z: -250, rot: 1.2, w: 11, d: 24, floors: 2, pad: 9 },
  { id: 'chantarella', name: 'Chantarella', kind: 'liftstation', x: 356, z: 272, rot: 0.9, w: 26, d: 18, floors: 2, pad: 14 },
  { id: 'corviglia', name: 'Corviglia', kind: 'summitstation', x: -266, z: -350, rot: 0.15, w: 52, d: 22, floors: 2, pad: 24 },
  { id: 'pizNair', name: 'Piz Nair', kind: 'summitstation', x: -1806, z: -46, rot: 0.9, w: 28, d: 17, floors: 2, pad: 14 },
  { id: 'marguns', name: 'Marguns', kind: 'summitstation', x: 404, z: -906, rot: 2.7, w: 40, d: 20, floors: 2, pad: 26 },
  { id: 'signaltop', name: 'Signal', kind: 'liftstation', x: -330, z: 972, rot: 1.6, w: 22, d: 18, floors: 2, pad: 16 },
  { id: 'vollgas', name: 'Bar Vollgas', kind: 'apres', x: 176, z: 316, rot: 0.2, w: 24, d: 15, floors: 2, pad: 15 },
  { id: 'hutte', name: 'Alp Giop hut', kind: 'hut', x: -92, z: 404, rot: 0.1, w: 18, d: 12, floors: 2, pad: 9 },
  { id: 'paradiso', name: 'Il Paradis', kind: 'hut', x: -560, z: 640, rot: 0.5, w: 22, d: 13, floors: 2, pad: 12 },
  { id: 'trutz', name: 'Trotzhütte', kind: 'hut', x: -720, z: 1396, rot: 0.6, w: 18, d: 12, floors: 2, pad: 9 },
  { id: 'glunahut', name: 'Glüna hut', kind: 'hut', x: -330, z: -760, rot: 1.0, w: 16, d: 11, floors: 1, pad: 8 },
  { id: 'chalet', name: 'Safe house', kind: 'chalet', x: 300, z: 392, rot: 0.5, w: 13, d: 11, floors: 2, pad: 9 },
  { id: 'garage', name: 'Garage Bieri', kind: 'garage', x: 556, z: 1168, rot: 1.5, w: 26, d: 15, floors: 1, pad: 8 },
  { id: 'whiteturf', name: 'Ice Derby', kind: 'tents', x: 1240, z: 1000, rot: 2.6, w: 60, d: 14, floors: 1, pad: 0 },
  { id: 'heliport', name: 'Heliport', kind: 'helipad', x: 930, z: 1392, rot: 0, w: 34, d: 34, floors: 0, pad: 8 },
  { id: 'jump', name: 'Old ski jump', kind: 'skijump', x: 120, z: 1720, rot: 0.6, w: 8, d: 60, floors: 0, pad: 0 },
];

// Snow park obstacles, half pipe and natural kickers. Shapes are built as height patches on top of the terrain.
// Position is the lip; rot = direction of travel; len = run-in length, h = lip height, land = table length.
export const KICKERS = [
  { x: -470, z: -226, rot: -0.7, len: 11, w: 9, h: 2.4, land: 13 }, { x: -548, z: -98, rot: -0.44, len: 13, w: 10, h: 3.2, land: 17 }, { x: -598, z: 62, rot: -0.12, len: 15, w: 11, h: 4.2, land: 22 },
  { x: -590, z: 212, rot: 0.16, len: 12, w: 10, h: 3, land: 16 }, { x: -1110, z: 74, rot: 2.12, len: 10, w: 8, h: 2.2, land: 12 }, { x: -1500, z: 196, rot: 1.5, len: 10, w: 8, h: 2.2, land: 12 },
  { x: -1392, z: 418, rot: 0.68, len: 11, w: 8, h: 2.6, land: 14 }, { x: -350, z: -1336, rot: 1.24, len: 11, w: 9, h: 2.4, land: 14 }, { x: 960, z: -812, rot: 1.36, len: 10, w: 8, h: 2.0, land: 12 },
  { x: -494, z: 520, rot: 0.1, len: 10, w: 8, h: 2.2, land: 12 }, { x: 34, z: 86, rot: 1.05, len: 9, w: 8, h: 1.9, land: 11 }, { x: -1280, z: -832, rot: 1.36 + 0.4, len: 11, w: 8, h: 2.6, land: 14 },
];

// ---- terrain skeleton (real peaks, ridges and valley floors) ------------------------------------------------------
const L = (...a) => a.map(([lat, lon, m]) => [...geo(lat, lon), elev(m)]);
export const VALLEYS = [
  L([46.400, 9.695, 1815], [46.430, 9.763, 1797], [46.458, 9.795, 1791], [46.470, 9.808, 1791], [46.4800, 9.8190, 1788], [46.4872, 9.8290, 1774]),
  [[1846, 620, -1], [1812, 420, -8], [1818, 200, -16], [1800, 0, -22], [1790, -200, -27], [1860, -420, -30], [2060, -700, -31], [2300, -1100, -35], [2620, -1700, -41]],
  L([46.5330, 9.8730, 1705], [46.551, 9.888, 1700], [46.578, 9.920, 1687], [46.602, 9.960, 1670], [46.64, 10.01, 1640]),
  L([46.5330, 9.8780, 1708], [46.515, 9.887, 1732], [46.490, 9.905, 1800], [46.434, 9.937, 1896], [46.42, 9.97, 2050], [46.41, 10.02, 2328]),
  L([46.488, 9.902, 1810], [46.46, 9.878, 1910], [46.437, 9.866, 2000], [46.40, 9.850, 2160], [46.385, 9.86, 2800]),
  L([46.434, 9.937, 1896], [46.41, 9.932, 2200], [46.39, 9.925, 2900]),
  L([46.460, 9.790, 1815], [46.468, 9.76, 2050], [46.4725, 9.73, 2284], [46.47, 9.65, 1769]),
  L([46.4790, 9.8130, 1812], [46.4850, 9.8060, 1905], [46.4905, 9.7990, 2030], [46.4965, 9.7915, 2170], [46.5040, 9.7825, 2330], [46.5110, 9.7750, 2480], [46.5165, 9.7690, 2615]),
  L([46.552, 9.888, 1708], [46.552, 9.84, 1800], [46.540, 9.79, 2000], [46.53, 9.755, 2220], [46.53, 9.73, 2500]),
  L([46.5120, 9.8530, 1745], [46.5170, 9.8440, 1965], [46.5180, 9.8360, 2130], [46.5176, 9.8290, 2262], [46.5212, 9.8180, 2420], [46.5262, 9.8060, 2650], [46.5290, 9.7990, 2850]),
  L([46.5176, 9.8290, 2262], [46.5160, 9.8180, 2380], [46.5158, 9.8080, 2520], [46.5155, 9.7980, 2700]),
  L([46.428, 9.763, 1800], [46.40, 9.77, 1950], [46.36, 9.78, 2200]),
  L([46.512, 9.888, 1740], [46.510, 9.915, 2280], [46.507, 9.945, 2700]),
  L([46.4985, 9.8655, 1812], [46.5040, 9.8720, 1790], [46.5120, 9.8780, 1735]),
];
export const RIDGES = [
  L([46.5064, 9.7875, 3056], [46.5058, 9.7935, 2905], [46.5062, 9.8000, 2760], [46.5078, 9.8085, 2610], [46.5103, 9.8170, 2487], [46.5104, 9.8255, 2380], [46.5092, 9.8345, 2200], [46.5075, 9.8430, 2010], [46.5055, 9.8520, 1850]),
  L([46.5064, 9.7875, 3056], [46.5108, 9.7842, 2992], [46.5150, 9.7826, 3000], [46.5180, 9.7860, 2952], [46.5220, 9.7850, 3098], [46.5268, 9.7905, 3050], [46.5325, 9.8000, 3161], [46.5472, 9.8140, 3246]),
  L([46.5325, 9.8000, 3161], [46.5285, 9.8085, 2990], [46.5253, 9.8135, 2955], [46.5238, 9.8225, 2740], [46.5236, 9.8320, 2520], [46.5225, 9.8420, 2260], [46.5195, 9.8530, 1960]),
  L([46.5472, 9.8140, 3246], [46.5420, 9.8310, 2790], [46.5385, 9.8470, 2857], [46.5372, 9.8590, 2350], [46.5350, 9.8680, 1840]),
  L([46.5064, 9.7875, 3056], [46.5022, 9.7900, 2790], [46.4978, 9.7985, 2520], [46.4955, 9.8070, 2330], [46.4937, 9.8160, 2132], [46.4925, 9.8215, 1960]),
  L([46.4892, 9.7572, 3380], [46.4850, 9.7690, 3100], [46.4798, 9.7850, 2700], [46.4752, 9.7980, 2150]),
  L([46.4892, 9.7572, 3380], [46.5000, 9.7545, 2950], [46.5085, 9.7575, 2850], [46.5165, 9.7690, 2640], [46.5230, 9.7650, 3144], [46.5268, 9.7600, 2900]),
  L([46.4675, 9.8550, 3123], [46.4722, 9.8500, 2860], [46.4775, 9.8440, 2480], [46.4820, 9.8390, 2050]),
  L([46.4675, 9.8550, 3123], [46.4720, 9.8660, 2900], [46.4760, 9.8760, 2847], [46.4830, 9.8840, 2300], [46.4880, 9.8900, 1950]),
  L([46.4675, 9.8550, 3123], [46.456, 9.857, 3091], [46.445, 9.845, 3188], [46.426, 9.839, 2755], [46.410, 9.823, 3433], [46.418, 9.816, 3451], [46.400, 9.815, 3420], [46.380, 9.820, 3440], [46.360, 9.840, 3300]),
  L([46.418, 9.816, 3451], [46.435, 9.805, 2700], [46.445, 9.790, 1950]),
  L([46.380, 9.884, 3937], [46.377, 9.899, 3971], [46.3825, 9.908, 4049], [46.372, 9.935, 3922], [46.378, 9.958, 3900], [46.390, 9.985, 3606], [46.40, 10.01, 2950]),
  L([46.3825, 9.908, 4049], [46.4025, 9.902, 3751], [46.411, 9.886, 3546], [46.440, 9.888, 3000], [46.470, 9.895, 2300]),
  L([46.378, 9.958, 3900], [46.400, 9.950, 3100], [46.42, 9.945, 2300]),
  L([46.360, 9.840, 3300], [46.365, 9.865, 3400], [46.380, 9.884, 3937]),
  L([46.521, 9.902, 2456], [46.512, 9.930, 2900], [46.506, 9.948, 3157], [46.489, 9.9575, 3262], [46.470, 9.975, 3166], [46.45, 9.97, 2900], [46.43, 9.955, 3207]),
  L([46.506, 9.948, 3157], [46.515, 9.965, 3199], [46.545, 9.970, 3100], [46.57, 9.99, 3000]),
  L([46.5472, 9.8140, 3246], [46.565, 9.830, 2950], [46.585, 9.870, 3000], [46.62, 9.88, 3418]),
  L([46.555, 9.760, 3000], [46.575, 9.800, 3100], [46.585, 9.870, 3000]),
  L([46.447, 9.724, 3165], [46.440, 9.700, 2900], [46.42, 9.68, 2800], [46.40, 9.65, 2900]),
  L([46.3914, 9.7275, 3159], [46.375, 9.745, 3000], [46.35, 9.75, 3100]),
  L([46.500, 9.700, 3000], [46.52, 9.72, 3050], [46.555, 9.760, 3000]),
];
// Level or gently sloping places: x, z, radius, height
export const SPOTS = [
  [-262, -331, 62, elev(2486)], [356, 272, 34, elev(2005)], [60, 372, 60, elev(2046)], [176, 316, 40, elev(2030)], [-322, 966, 36, elev(2130)], [404, -912, 70, elev(2279)], [-746, -1326, 30, elev(2752)], [-1800, -40, 22, elev(3024)],
  [-1690, -940, 24, elev(2935)], [900, 600, 40, 40], [1075, 588, 30, 38], [1215, 545, 30, 36], [1404, 640, 40, 6], [745, 690, 30, 34], [800, 488, 20, 56], [1160, 452, 20, 54], [640, 860, 30, 22], [610, 1300, 60, 3], [400, 1404, 50, 7],
  [560, 1500, 60, 5], [742, 1392, 40, 2.5], [268, 1258, 30, 10], [-330, 1790, 50, 58], [-404, 1722, 46, 66], [1660, 505, 24, 4], [1700, -180, 26, -20], [1760, -560, 60, -27], [2010, -604, 70, -30], [1900, -420, 50, -28], [838, 1140, 14, 4], [2110, -250, 14, -8],
  [-600, 400, 40, elev(2360)], [-540, 1620, 30, 74], [2290, 690, 60, elev(1809)], [930, 1392, 30, 3],
];

// ---- derived paths ---------------------------------------------------------------------------------------------
/** Evenly spaced path with arc length, direction and a fast nearest-point query. */
export class Path {
  constructor(ctrl, step = 4) {
    const p = resample(ctrl, step); this.n = p.length; this.step = step; this.x = new Float32Array(this.n); this.z = new Float32Array(this.n); this.y = new Float32Array(this.n); this.s = new Float32Array(this.n); this.tx = new Float32Array(this.n); this.tz = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) { this.x[i] = p[i][0]; this.z[i] = p[i][1]; if (i) this.s[i] = this.s[i - 1] + hypot2(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]); }
    for (let i = 0; i < this.n; i++) { const a = Math.max(0, i - 1), b = Math.min(this.n - 1, i + 1); const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = hypot2(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
    this.length = this.s[this.n - 1]; this.minX = Math.min(...this.x); this.maxX = Math.max(...this.x); this.minZ = Math.min(...this.z); this.maxZ = Math.max(...this.z);
  }
  /** Position at arc length s. out = {x, z, y, tx, tz} */
  at(s, out = {}) {
    s = Math.max(0, Math.min(this.length, s)); let i = Math.min(this.n - 2, Math.floor(s / this.step)); while (i > 0 && this.s[i] > s) i--; while (i < this.n - 2 && this.s[i + 1] < s) i++;
    const t = (s - this.s[i]) / Math.max(1e-6, this.s[i + 1] - this.s[i]); out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * t; out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * t; out.y = this.y[i] + (this.y[i + 1] - this.y[i]) * t;
    out.tx = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * t; out.tz = this.tz[i] + (this.tz[i + 1] - this.tz[i]) * t; const l = hypot2(out.tx, out.tz) || 1; out.tx /= l; out.tz /= l; return out;
  }
  /** Nearest point: { d: distance, s: arc length, side: + right of travel, i } or null when farther than max. */
  near(x, z, max = 60, hint = -1, out = {}) {
    if (x < this.minX - max || x > this.maxX + max || z < this.minZ - max || z > this.maxZ + max) return null;
    let bi = -1, bd = Infinity; const a = hint >= 0 ? Math.max(0, hint - 12) : 0, b = hint >= 0 ? Math.min(this.n - 1, hint + 12) : this.n - 1, st = hint >= 0 ? 1 : 3;
    for (let i = a; i <= b; i += st) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    let best = Infinity, bs = 0, ii = bi, side = 0;
    for (let i = Math.max(0, bi - st); i < Math.min(this.n - 1, bi + st); i++) {
      const ex = this.x[i + 1] - this.x[i], ez = this.z[i + 1] - this.z[i], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - this.x[i]) * ex + (z - this.z[i]) * ez) / l2)), dx = x - this.x[i] - ex * t, dz = z - this.z[i] - ez * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; bs = this.s[i] + (this.s[i + 1] - this.s[i]) * t; ii = i; side = ex * dz - ez * dx; }
    }
    best = Math.sqrt(best); if (best > max) return null; out.d = best; out.s = bs; out.i = ii; out.side = side >= 0 ? best : -best; return out;
  }
}
for (const r of ROADS) r.path = new Path(r.ctrl, 4);
const OLD = ROADS.slice();
{ // cut the lake road, then add the new streets
  const i = ROADS.findIndex((r) => r.id === 'grevas2'), g = ROADS[i], P = g.path, S = [0, ...CUTS.map(([, x, z]) => P.near(x, z, 60).s), P.length], N = [g.a, ...CUTS.map((c) => c[0]), g.b], parts = [];
  for (let k = 0; k < S.length - 1; k++) { const n = Math.max(3, Math.round((S[k + 1] - S[k]) / 24)), c = Array.from({ length: n + 1 }, (_, j) => { const q = P.at(S[k] + (S[k + 1] - S[k]) * j / n, {}); return [q.x, q.z]; }); parts.push({ ...g, id: k ? 'grevas2' + 'abcde'[k] : g.id, a: N[k], b: N[k + 1], ctrl: c, path: new Path(c, 4) }); if (k) NODES[N[k]] = c[0]; }
  ROADS.splice(i, 1, ...parts); for (const r of NEW) { r.ctrl[0] = NODES[r.a]; r.ctrl[r.ctrl.length - 1] = NODES[r.b]; r.path = new Path(r.ctrl, 4); ROADS.push(r); }
}
for (const p of PISTES) p.path = new Path(p.pts, 4);
RAIL.path = new Path(RAIL.ctrl, 4);
/** The race track on the frozen lake, one clockwise lap (ends where it starts). w = half width. a = direction of the straights, u along it, v to the right (away from town). */
export const OVAL = { x: 1220, z: 1000, a: 0.6, len: 185, r: 64, w: 8.5, at(u, v) { const c = Math.cos(this.a), s = Math.sin(this.a); return [this.x + u * c + v * s, this.z - u * s + v * c]; } };
{ const O = OVAL, p = []; for (let i = 0; i < 12; i++) p.push(O.at(-O.len * 0.35 + i / 12 * O.len * 1.35, -O.r)); for (let i = 0; i < 12; i++) { const t = -Math.PI / 2 + i / 12 * Math.PI; p.push(O.at(O.len + Math.cos(t) * O.r, Math.sin(t) * O.r)); } for (let i = 0; i < 16; i++) p.push(O.at(O.len - i / 16 * O.len * 2, O.r)); for (let i = 0; i < 12; i++) { const t = Math.PI / 2 + i / 12 * Math.PI; p.push(O.at(-O.len + Math.cos(t) * O.r, Math.sin(t) * O.r)); } for (let i = 0; i <= 5; i++) p.push(O.at(-O.len + i / 5 * O.len * 0.65, -O.r)); O.path = new Path(p, 4); }
export const roadById = Object.fromEntries(ROADS.map((r) => [r.id, r]));
export const pisteById = Object.fromEntries(PISTES.map((r) => [r.id, r]));
export const landmark = Object.fromEntries(LANDMARKS.map((r) => [r.id, r]));

// ---- building lots along the streets --------------------------------------------------------------------------------
const corners = (l, g = 0) => { const c = Math.cos(l.rot), s = Math.sin(l.rot), a = l.w / 2 + g, b = l.d / 2 + g; return [[a, b], [-a, b], [-a, -b], [a, -b]].map(([u, v]) => [l.x + u * c + v * s, l.z - u * s + v * c]); };
export { corners as lotCorners };
function overlap(A, B) { // separating axes for two convex quads
  for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], nx = a[1] - b[1], nz = b[0] - a[0]; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const p of A) { const d = p[0] * nx + p[1] * nz; if (d < a0) a0 = d; if (d > a1) a1 = d; } for (const p of B) { const d = p[0] * nx + p[1] * nz; if (d < b0) b0 = d; if (d > b1) b1 = d; } if (a1 < b0 || b1 < a0) return false; } return true;
}
const ZONE = {
  dorf: { gap: [2.5, 7], set: 3.6, w: [15, 27], d: [13, 18], mix: ['shop', 'shop', 'hotel', 'flats', 'engadin', 'shop'], floors: [3, 5] },
  bad: { gap: [7, 16], set: 5.5, w: [18, 32], d: [14, 18], mix: ['flats', 'flats', 'hotel', 'shop', 'engadin'], floors: [3, 6] },
  cel: { gap: [6, 13], set: 4, w: [13, 20], d: [13, 18], mix: ['engadin', 'engadin', 'engadin', 'chalet', 'shop'], floors: [2, 3] },
  suv: { gap: [18, 34], set: 9, w: [16, 24], d: [13, 17], mix: ['villa', 'chalet', 'villa'], floors: [2, 3] },
  shore: { gap: [22, 60], set: 7, w: [16, 26], d: [12, 15], mix: ['hotel', 'flats', 'engadin'], floors: [3, 4], only: -1 },
};
/** Ground of the lake quarter that stays open: the garden of the Palace, the church, the way from the yard of the bank to the ice, the steps from the church. */
const OPEN = [[1078, 674, 1090, 690, 30], [934, 652, 934, 652, 24], [866, 668, 880, 716, 13], [880, 716, 904, 748, 14], [904, 748, 958, 812, 17], [958, 812, 1010, 876, 13], [1010, 876, 1010, 932, 11], [929, 668, 961, 692, 5], [961, 692, 1033, 766, 5], [1033, 766, 1081, 817, 5], [1006, 760, 1006, 760, 5]];
function buildLots() {
  const r = rng(1864), lots = [], quads = LANDMARKS.map((l) => corners(l, Math.max(4, Math.min(9, l.pad)))), out = {};
  const clear = (q, x, z, w, ROADS = OLD) => {
    for (const p of quads) if (overlap(p, q)) return false;
    for (const c of [...q, [x, z], [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], [(q[2][0] + q[3][0]) / 2, (q[2][1] + q[3][1]) / 2]]) {
      if (polyDist(LAKE, c[0], c[1]) < 12) return false;
      for (const rd of ROADS) if (rd.path.near(c[0], c[1], rd.w / 2 + 2.6, -1, out)) return false;
      if (RAIL.path.near(c[0], c[1], 7, -1, out)) return false;
      for (const p of PISTES) if (p.path.near(c[0], c[1], p.w + 6, -1, out)) return false;
    }
    for (const l of LIFTS) if (l.kind === 'funicular' || l.kind === 'chair') { const ex = l.b[0] - l.a[0], ez = l.b[1] - l.a[1], t = Math.max(0, Math.min(1, ((x - l.a[0]) * ex + (z - l.a[1]) * ez) / (ex * ex + ez * ez))); if (hypot2(x - l.a[0] - ex * t, z - l.a[1] - ez * t) < w * 0.6 + 6) return false; }
    return true;
  };
  for (const rd of OLD) {
    const Z = ZONE[rd.zone]; if (!Z) continue;
    for (const side of [1, -1]) {
      if (Z.only && side !== Z.only) continue;
      let s = r.range(8, 14); const p = {};
      while (s < rd.path.length - 6) {
        const w = Math.round(r.range(...Z.w)), d = Math.round(r.range(...Z.d)); rd.path.at(s + w / 2, p);
        const nx = -p.tz * side, nz = p.tx * side, off = rd.w / 2 + Z.set + d / 2, x = p.x + nx * off, z = p.z + nz * off, lot = { x, z, rot: Math.atan2(-nx, -nz), w, d }, q = corners(lot, 0.8);
        if (clear(q, x, z, w)) {
          const type = r.pick(Z.mix); quads.push(corners(lot, 1.4));
          lots.push({ id: 'lot' + lots.length, ...lot, type, floors: r.int(...Z.floors) - (type === 'chalet' || type === 'villa' ? 0 : 0), zone: rd.zone, road: rd.id, s: s + w / 2, side, seed: r.int(1, 1e6) }); s += w + r.range(...Z.gap);
        } else s += 4;
      }
    }
  }
  // houses on the old lake road belong to the piece they stand on now
  for (const l of lots) if (l.road === 'grevas2') { let b = 1e9; for (const p of ROADS) if (p.id.startsWith('grevas2')) { const n = p.path.near(l.x, l.z, 60); if (n && n.d < b) { b = n.d; l.road = p.id; l.s = n.s; } } }
  const r2 = rng(2077), Z = { ...ZONE.dorf, w: [14, 24], d: [12, 16], mix: ['shop', 'flats', 'engadin', 'hotel', 'shop', 'flats', 'engadin'] }, open = (q, x, z) => OPEN.some(([ax, az, bx, bz, m]) => [...q, [x, z]].some(([px, pz]) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1))); return hypot2(px - ax - ex * t, pz - az - ez * t) < m; }));
  for (const rd of NEW) for (const side of [1, -1]) {
    let s = r2.range(9, 12); const p = {}; while (s < rd.path.length - 8) {
      const w = Math.round(r2.range(...Z.w)), d = Math.round(r2.range(...Z.d)); rd.path.at(s + w / 2, p); const nx = -p.tz * side, nz = p.tx * side, off = rd.w / 2 + Z.set + d / 2, x = p.x + nx * off, z = p.z + nz * off, lot = { x, z, rot: Math.atan2(-nx, -nz), w, d }, q = corners(lot, 0.8);
      if (s + w < rd.path.length - 5 && !open(q, x, z) && clear(q, x, z, w, ROADS)) { quads.push(corners(lot, 1.4)); lots.push({ id: 'lot' + lots.length, ...lot, type: r2.pick(Z.mix), floors: r2.int(3, 5), zone: 'dorf', road: rd.id, s: s + w / 2, side, seed: r2.int(1, 1e6), neu: true }); s += w + r2.range(2.5, 7); } else s += 3;
    }
  }
  return lots;
}
export const LOTS = buildLots();

// ---- small helpers used by several systems ----------------------------------------------------------------------------
/** Shortest route between two graph nodes: list of {road, dir} */
export function route(from, to) {
  const dist = { [from]: 0 }, prev = {}, open = new Set([from]);
  while (open.size) {
    let u = null; for (const k of open) if (u === null || dist[k] < dist[u]) u = k; open.delete(u); if (u === to) break;
    for (const r of ROADS) for (const [a, b, dir] of [[r.a, r.b, 1], [r.b, r.a, -1]]) if (a === u) { const d = dist[u] + r.path.length; if (!(b in dist) || d < dist[b]) { dist[b] = d; prev[b] = { road: r, dir, from: u }; open.add(b); } }
  }
  const out = []; let k = to; while (k !== from) { const p = prev[k]; if (!p) return []; out.unshift(p); k = p.from; } return out;
}
export function nearestRoad(x, z, max = 80) { let best = null; for (const r of ROADS) { const n = r.path.near(x, z, best ? best.d : max); if (n) best = { ...n, road: r }; } return best; }
export function nearestPiste(x, z, max = 80) { let best = null; for (const r of PISTES) { const n = r.path.near(x, z, best ? best.d : max); if (n) best = { ...n, piste: r }; } return best; }
