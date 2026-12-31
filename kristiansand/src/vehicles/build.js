// Collects the triangles of a model, with what each of them is made of. No three.js here: the worker that builds the shapes uses it too.
/** What a surface is made of. The numbers index CLASS in the shader. */
export const M = { paint: 0, paint2: 1, matte: 2, plastic: 3, rubber: 4, chrome: 5, metal: 6, cloth: 7, leather: 8, lamp: 9, mirror: 10, dark: 11, tread: 12, mesh: 13, decal: 14, track: 15, plate: 16, screen: 17, gloss: 18, spoke: 19, glass: 20, lens: 21, beam: 22, disc: 23 };
/** Lamp channels, stored in four per texel from texel 3 on. */
export const L = { head: 1, tail: 2, brake: 3, reverse: 4, indL: 5, indR: 6, blueA: 7, blueB: 8, cabin: 9, sign: 10, day: 11, work: 12 };

const FLAG = { livery: 1, plate: 2, uv: 4 };
/** Collects the surfaces of one model at one distance level. */
export class Build {
  constructor() { this.solid = this._new(); this.clear = this._new(); }
  _new() { return { p: [], n: [], s: [], u: [], c: [], m: [], t: [], get count() { return this.s.length; } }; }
  /** o = { mat: 'paint', color: 0xrrggbb, part, lamp: 'head', ao: 0..1, tag: 'livery'|'plate'|'uv' } */
  add(S, { mat = 'matte', color = 0xffffff, part = 0, lamp = null, ao = 1, tag = null, bend = 0 } = {}) { const cls = M[mat], D = cls >= M.glass && cls <= M.beam || cls === M.decal ? this.clear : this.solid, b = D.s.length, lp = lamp ? L[lamp] : 0, fl = bend ? Math.round(bend * 25) : tag ? FLAG[tag] : 0, r = color >> 16 & 255, g = color >> 8 & 255, bl = color & 255, fn = typeof ao === 'function'; if (cls === undefined) throw new Error('material ' + mat); for (const v of S.p) D.p.push(v); for (const v of S.n) D.n.push(v); for (const v of S.s) D.s.push(v); for (const v of S.u) D.u.push(v); for (let i = 0; i < S.count; i++) { const a = fn ? ao(S.p[i * 3], S.p[i * 3 + 1], S.p[i * 3 + 2], S.n[i * 3], S.n[i * 3 + 1], S.n[i * 3 + 2]) : ao; D.c.push(r, g, bl, Math.round(Math.max(0, Math.min(1, a)) * 255)); D.m.push(part, cls, lp, fl); } for (const t of S.t) D.t.push(t + b); return this; }
  /** The same on both sides. parts: [left, right] when they move on their own. */
  pair(S, o = {}) { const p = Array.isArray(o.part) ? o.part : [o.part || 0, o.part || 0]; this.add(S, { ...o, part: p[0] }); return this.add(S.mirror(), { ...o, part: p[1], lamp: o.lamp === 'indL' ? 'indR' : o.lamp }); }
  get tris() { return (this.solid.t.length + this.clear.t.length) / 3; }
}
