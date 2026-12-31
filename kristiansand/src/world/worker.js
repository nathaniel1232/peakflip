// Map worker: fetches packs and turns their tiles into meshes. Messages: { t: 'init' | 'pack' | 'ground' | 'shell', ... } -> the same t with the result.
import { loadBin, decodeHeights, HEROES } from './data.js';
import { groundMesh } from './groundmesh.js';
import { shellMesh } from './shell.js';
import { waterMesh } from './watermesh.js';

let city = null, base = ''; const packs = new Map();
async function pack(k) { let p = packs.get(k); if (!p) { packs.set(k, p = loadBin(`${base}p${k}.bin`).then((q) => { q.k = k; q.H = decodeHeights(q); return q; })); p.used = 0; if (packs.size > 9) { let old = null; for (const [i, q] of packs) if (i !== k && (!old || q.used < old[1])) old = [i, q.used]; if (old) packs.delete(old[0]); } } p.used = performance.now(); return p; }
const moved = (o) => { const l = []; for (const k in o) if (ArrayBuffer.isView(o[k])) l.push(o[k].buffer); return l; };
/** What the page needs of a pack: everything but the ground polygons. */
const KEEP = ['cover', 'bTile', 'bPos', 'bY', 'bCls', 'bDist', 'bFl', 'bWh', 'bRf', 'bPitch', 'bFront', 'bSeed', 'bUnits', 'bName', 'bStreet', 'bNo', 'bvStart', 'bv', 'brStart', 'br', 'bpStart', 'bp', 'pType', 'pPos', 'pRot', 'pVal', 'lType', 'lVal', 'lStart', 'lPts', 'wLevel', 'wStart', 'wPts', 'rv', 'mTile', 'mType', 'mStart', 'mPts'];
onmessage = async (ev) => {
  const m = ev.data; try {
    if (m.t === 'init') { city = m.city; base = m.base; HEROES.clear(); for (const h of m.heroes) HEROES.add(h); return; }
    const p = await pack(m.k);
    if (m.t === 'pack') { const o = { t: 'pack', k: m.k, H: p.H.slice() }; for (const k of KEEP) if (p[k]) o[k] = p[k].slice(); const w = waterMesh(p); if (w) o.water = w; postMessage(o, [...moved(o), ...(w ? moved(w) : [])]); }
    else if (m.t === 'ground') { const g = groundMesh(p, m.i, m.step); postMessage({ t: 'ground', id: m.id, step: m.step, g }, moved(g)); }
    else if (m.t === 'shell') { const g = shellMesh(p, m.i, city, m.part); postMessage({ t: 'shell', id: m.id, part: m.part, g }, g ? moved(g) : []); }
  } catch (e) { postMessage({ t: m.t, id: m.id, k: m.k, step: m.step, part: m.part, error: String(e?.stack || e) }); }
};
