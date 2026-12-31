// Which of the two looks the game is drawn in. Low poly: flat colours, simple light, few triangles, made to run on any computer. Detailed: everything the
// renderer can do. Chosen in the settings and read once at the start, because every material is built for one of the two.
const KEY = 'sorland-outlaw-settings';
function wanted() {
  try { const q = new URLSearchParams(globalThis.location?.search || '').get('look'); if (q === 'full' || q === 'poly') return q; } catch { /* no address: a worker */ }
  try { const s = JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}').look; if (s === 'full' || s === 'poly') return s; } catch { /* no memory: the usual look */ }
  return 'poly';
}
export const LOOK = wanted();
/** true: low poly. */
export const POLY = LOOK === 'poly';
