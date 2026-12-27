// Exact PNG decoder for baked data (no canvas, so no colour management or premultiply can touch the values).
/** Returns { w, h, channels, data: Uint8Array | Uint16Array } */
export async function loadPNG(url) {
  const res = await fetch(url); if (!res.ok) throw new Error('Could not load ' + url);
  return decodePNG(new Uint8Array(await res.arrayBuffer()));
}
export async function decodePNG(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = 8, w = 0, h = 0, depth = 8, type = 0; const parts = [];
  while (p < b.length) {
    const len = dv.getUint32(p), t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]), d = p + 8;
    if (t === 'IHDR') { w = dv.getUint32(d); h = dv.getUint32(d + 4); depth = b[d + 8]; type = b[d + 9]; } else if (t === 'IDAT') parts.push(b.subarray(d, d + len)); else if (t === 'IEND') break;
    p = d + len + 4;
  }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const channels = type === 0 ? 1 : type === 2 ? 3 : type === 4 ? 2 : 4, bpp = channels * depth / 8, stride = w * bpp, out = new Uint8Array(stride * h);
  for (let y = 0, s = 0; y < h; y++) {
    const f = raw[s++], o = y * stride, u = o - stride;
    if (f === 0) out.set(raw.subarray(s, s + stride), o);
    else if (f === 1) for (let i = 0; i < stride; i++) out[o + i] = raw[s + i] + (i >= bpp ? out[o + i - bpp] : 0);
    else if (f === 2) for (let i = 0; i < stride; i++) out[o + i] = raw[s + i] + (y ? out[u + i] : 0);
    else if (f === 3) for (let i = 0; i < stride; i++) out[o + i] = raw[s + i] + (((i >= bpp ? out[o + i - bpp] : 0) + (y ? out[u + i] : 0)) >> 1);
    else for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[o + i - bpp] : 0, q = y ? out[u + i] : 0, e = i >= bpp && y ? out[u + i - bpp] : 0, t = a + q - e, pa = Math.abs(t - a), pb = Math.abs(t - q), pc = Math.abs(t - e);
      out[o + i] = raw[s + i] + (pa <= pb && pa <= pc ? a : pb <= pc ? q : e);
    }
    s += stride;
  }
  if (depth !== 16) return { w, h, channels, data: out };
  const deep = new Uint16Array(w * h * channels); for (let i = 0; i < deep.length; i++) deep[i] = (out[i * 2] << 8) | out[i * 2 + 1];
  return { w, h, channels, data: deep };
}
