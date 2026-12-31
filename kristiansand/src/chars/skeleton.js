// The one skeleton every person uses. Rest pose: standing, arms 45 degrees out and down, facing +z, left side = +x.
// All bone frames are aligned with the world axes in the rest pose, so the inverse bind matrix is just a translation.
const A = Math.SQRT1_2, up = 0.285, fo = 0.255, ha = 0.09;
const ex = 0.175 + up * A, ey = 1.445 - up * A, wx = ex + fo * A, wy = ey - fo * A;
const side = (s, n) => [
  ['clav' + n, 'chest', [0.03 * s, 1.46, 0.0]], ['arm' + n, 'clav' + n, [0.175 * s, 1.445, -0.015]], ['fore' + n, 'arm' + n, [ex * s, ey, -0.015]], ['hand' + n, 'fore' + n, [wx * s, wy, 0.0]], ['fingers' + n, 'hand' + n, [(wx + ha * A) * s, wy - ha * A, 0.0]], ['thumb' + n, 'hand' + n, [(wx + 0.03) * s, wy - 0.02, 0.03]],
  ['thigh' + n, 'hips', [0.095 * s, 0.92, 0.0]], ['shin' + n, 'thigh' + n, [0.1 * s, 0.5, 0.005]], ['foot' + n, 'shin' + n, [0.1 * s, 0.085, -0.02]], ['toe' + n, 'foot' + n, [0.1 * s, 0.03, 0.11]],
];
const LIST = [['hips', null, [0, 0.96, 0]], ['spine', 'hips', [0, 1.08, -0.01]], ['chest', 'spine', [0, 1.26, -0.015]], ['neck', 'chest', [0, 1.5, -0.02]], ['head', 'neck', [0, 1.58, 0.0]], ['jaw', 'head', [0, 1.615, 0.02]], ...side(1, 'L'), ...side(-1, 'R')];
export const BONES = LIST.map((b) => b[0]);
export const NB = BONES.length;                                   // 26
export const BI = Object.fromEntries(BONES.map((b, i) => [b, i])); // name -> index
export const PARENT = LIST.map((b) => (b[1] ? BI[b[1]] : -1));
/** Joint positions in the rest pose, metres, for a 1.78 m person. */
export const REST = LIST.map((b) => b[2]);
/** Offset from the parent joint in the rest pose. */
export const OFFSET = LIST.map((b, i) => (PARENT[i] < 0 ? [...b[2]] : b[2].map((v, k) => v - REST[PARENT[i]][k])));
export const HEIGHT = 1.78;
export const LEN = { upperArm: up, foreArm: fo, thigh: Math.hypot(0.005, 0.42, 0.005), shin: Math.hypot(0.415, 0.025) };
