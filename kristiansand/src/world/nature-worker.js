// Worker that plants the tiles. Messages: { t: 'tile', id, k, i } -> trees and rocks of a tile, { t: 'far', far } -> the groves of all packs, one message each.
import { loadBin, decodeHeights } from './data.js';
import { plantTile, plantFar } from './nature-plant.js';

const base = new URL('../../assets/map/', import.meta.url).href, packs = new Map(), KEEP = ['k', 'H', 'cover', 'gTile', 'gCls', 'gRing', 'gStart', 'gPts', 'bTile', 'bPos', 'bvStart', 'bv', 'pType', 'pPos', 'wStart', 'wPts'];
/** Packs by number, the last six used. Only what planting needs is kept. */
async function pack(k) { let p = packs.get(k); if (!p) { p = loadBin(`${base}p${k}.bin`).then((q) => { q.k = k; q.H = decodeHeights(q); const o = {}; for (const n of KEEP) if (q[n] !== undefined) o[n] = typeof q[n] === 'number' ? q[n] : q[n].slice(); return o; }); packs.set(k, p); } else { packs.delete(k); packs.set(k, p); } if (packs.size > 6) packs.delete(packs.keys().next().value); return p; }
onmessage = async (ev) => {
  const m = ev.data; try {
    if (m.t === 'tile') { const o = plantTile(await pack(m.k), m.i); postMessage({ t: 'tile', id: m.id, o }, [o.a.buffer, o.b.buffer, o.cell.buffer, o.order.buffer, o.f0.buffer, o.rocks.buffer]); }
    else if (m.t === 'far') {
      const pic = await createImageBitmap(await (await fetch(base + 'far.jpg')).blob()), c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true });
      for (let k = 0; k < 64; k++) { g.drawImage(pic, (k & 7) * 256, (k >> 3) * 256, 256, 256, 0, 0, 256, 256); const o = plantFar(k, g.getImageData(0, 0, 256, 256).data, m.far); if (o.n) postMessage({ t: 'far', k, o }, [o.a.buffer, o.b.buffer]); } pic.close();
    }
  } catch (e) { postMessage({ t: m.t, id: m.id, error: String(e?.stack || e) }); }
};
