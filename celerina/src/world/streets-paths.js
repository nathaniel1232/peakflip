// Drives, footpaths and stairs to everything that stands away from a street. The lines were found with tools/lab-streets-route.mjs.
// Pure data, runs in Node too. from / to: [road, side (1 right, -1 left), distance along the road]: there the path opens the snow bank.
import { arc } from './streets-dress.js';
import { even } from './streets-net.js';

export const PATHS = {
  // drives, wide enough for a car
  palace: { kind: 'drive', w: 4.2, from: ['serlas1', -1, 93.7], pts: [[1130.8, 589.8], [1134.8, 606.5], [1117.5, 624.5], [1109.8, 640.5], [1106.6, 648.4], [1097.8, 652.3]] },
  kulm: { kind: 'drive', w: 4.2, from: ['tinus1', -1, 75.3], pts: [[1189, 483.1], [1173.4, 497.9], [1163.5, 499.8], [1159.4, 509], [1156.6, 519], [1149, 523.4]] },
  police: { kind: 'drive', w: 4.4, from: ['veglia', 1, 200.7], pts: [[734.5, 674.2], [715.2, 684.2], [691.2, 715.7], [680.9, 724.6]] },
  clinic: { kind: 'drive', w: 4.2, from: ['somplaz2', -1, 350.6], pts: [[591.9, 1199], [607.5, 1195.6], [633, 1197.1], [645, 1196], [651.7, 1195.2]] },
  baths: { kind: 'drive', w: 4.6, from: ['bagns', 1, 80.5], pts: [[675, 1346.7], [650.4, 1371], [626.4, 1396.5], [620, 1403]] },
  suvrettahouse: { kind: 'drive', w: 4.8, first: 34, from: ['suvretta2', 1, 5.4], pts: [[-337.9, 1791.3], [-360.1, 1771.4], [-373.6, 1760.9], [-379, 1748], [-384.5, 1742.1]] },
  chantarella: { kind: 'drive', w: 4.4, from: ['chantarella', 1, 686.2], pts: [[415.5, 294.4], [389.3, 285], [372.8, 283.5]] },
  heliport: { kind: 'drive', w: 3.8, from: ['grevas1', 1, 213.5], pts: [[795.2, 1193.8], [809.3, 1216.6], [822.8, 1225.6], [846.8, 1270.6], [870.8, 1312.6], [886, 1348], [892, 1366], [902, 1377]] },
  // footpaths
  tower: { w: 1.6, pts: [[1144.5, 524.7], [1121.5, 529.2], [1096, 534.4], [1087.5, 536], [1078, 529.5], [1071.5, 520], [1059, 518.5], [1030.5, 502], [1014, 506]], lamps: 22 },
  bank: { w: 2.4, from: ['maistra', -1, 51.3], pts: [[855.3, 625.9], [854.3, 637], [853, 642]] },
  church: { w: 2.3, pts: [[911.2, 631.4], [913.2, 636], [915.4, 641.6], [918.5, 643.4], [923.4, 644.6], [923.8, 650], [921, 660], [922.8, 666.6], [928, 668.2]], steps: 0.24, lamps: 13 },
  churchlake: { w: 1.8, first: 20, from: ['lej3', -1, 26], pts: [[1009.5, 768], [1007, 752], [1003, 738], [985.2, 716.2], [961.2, 692.2], [936, 674.6], [929.6, 668.6]], lamps: 26, seats: [60, 128] },
  lejlake: { w: 1.8, from: ['lej3', 1, 72], to: ['grevas2c', -1, 100], pts: [], steps: 0.2 },
  fair: { w: 2.6, from: ['serlas2', 1, 105.5], pts: [[969.6, 583], [970, 566], [972, 550]], steps: 0.3, lamps: 12 },
  fair2: { w: 2, pts: [[910.5, 541.5], [926, 540], [948, 538]], lamps: 14 },
  veglia: { w: 2.0, from: ['maistra', 1, 151], to: ['veglia', -1, 192], pts: [], steps: 0.2 },
  garden: { w: 1.8, from: ['serlas2', 1, 160], to: ['tinus2', -1, 256.5], pts: [[915.6, 592], [914.1, 567], [909.6, 541.5], [906.6, 514.5], [902.1, 490.5], [906.6, 481.5], [911.8, 475.8], [909.7, 466]], steps: 0.26, logs: 0.16, lamps: 15, seats: [52] },
  celbase: { w: 2.6, from: ['celer1', -1, 288.3], pts: [[1717.9, -467.3], [1699.2, -477.8], [1682.7, -494.3], [1660.2, -540.8], [1652.5, -553.5], [1655.5, -563], [1668.5, -570], [1677.5, -588]], steps: 0.32, lamps: 18, seats: [86] },
  sangian: { w: 1.7, from: ['celer4', 1, 30.5], pts: [[1931.7, -427.6], [1952.7, -383.7], [1960.2, -364.2], [1966, -352], [2002.2, -331.2], [2045.7, -307.2], [2089.2, -283.2], [2111.7, -269.7], [2126, -254], [2125, -245.6]], lamps: 40, seats: [170] },
  vollgas: { w: 2.6, from: ['chantarella', 1, 676], pts: [[401.2, 291.3], [396.5, 294.5], [388.6, 304.2], [379, 304.4], [366, 299.5], [344.2, 295.8], [320.2, 300.3], [296.2, 300.3], [270.7, 301.8], [246.7, 301.8], [222.7, 302.8], [211.5, 307.5], [202, 317.5], [184, 326.5]], lamps: 24 },
  chalet: { w: 1.8, from: ['chantarella', -1, 686.7], pts: [[419.9, 304.3], [413.6, 313], [402, 333], [394.6, 341], [379.6, 351.1], [366.1, 367.6], [318.1, 391.6], [306, 398.4]] },
  jumpin: { w: 2, from: ['suvretta1', -1, 145.5], pts: [[281, 1488.1], [293.5, 1511.2], [295, 1532.2], [313, 1574.2], [314.5, 1593.7], [329.5, 1628.2], [330, 1640]] },
  rink: { w: 2, from: ['grevas1', 1, 275], pts: [[838.7, 1150.3], [858, 1160]] },
};
/** Trodden yards in front of big houses, in the frame of the house: [u0, u1, v0, v1] with v from the front wall. */
export const COURTS = {
  palace: [-48, 37, 0.3, 14.4], kulm: [-31, 34, 0.3, 8.6], police: [-12, 13, 0.3, 9.6], clinic: [-20, 17, 0.3, 10.5], baths: [-30, 30, 0.3, 17], suvrettahouse: [-36, 38, 0.3, 19], celbase: [-15, 15, 0.3, 14], chantarella: [-13, 13, 0.3, 12], funibase: [-9, 1, 0.3, 7], garage: [-20.5, 20, 0.3, 7.5], bank: [-7, 7, 0.3, 4], signalbase: [-17, 19, 0.3, 33],
};
/** Side line of a road. */
export const side = (net, [id, s]) => (s > 0 ? net.byRoad[id].right : net.byRoad[id].left);
/** Rounded polyline at even steps, from the edge of the pavement on. */
export function track(net, p, step = 2) {
  const joint = (f) => { const L = side(net, f), c = arc(L, f[2]), i = L.at(c, 0, {}).i, e = L.pw[i] > 0.6 ? L.inset[i] + L.pw[i] - 0.4 : -0.35, a = L.at(c, e, {}), b = L.at(c, e + 2.2, {}); return [[a.x, a.z], [b.x, b.z]]; };
  return rounded([...(p.from ? joint(p.from) : []), ...p.pts, ...(p.to ? joint(p.to).reverse() : [])], step);
}
export function rounded(q, step = 2) {
  for (let r = 0; r < 3; r++) { const o = [q[0]]; for (let k = 0; k < q.length - 1; k++) { const [ax, az] = q[k], [bx, bz] = q[k + 1]; if (k > 0) o.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25]); if (k < q.length - 2) o.push([ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]); } o.push(q[q.length - 1]); q = o; } return even(q, step);
}
