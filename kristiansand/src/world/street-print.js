// Everything printed in the street. One picture atlas with fixed cells (traffic signs, posters, flag, timetable) and one atlas of words
// (street names, places, stops) that is filled while the city streams past. Words keep only their coverage, colours come from the style number.
import * as THREE from 'three';
import { SU } from './street-mat.js';

const N = 8, S = 256, F = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif', PI = Math.PI, RED = '#c4161c', BLUE = '#0a4c9c', WHITE = '#f6f6f2', INK = '#15171a', YEL = '#f3b80c';
const disc = (c, r, f, x = 128, y = 128) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill(); };
const poly = (c, p, f) => { c.fillStyle = f; c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0], q[1])); c.closePath(); c.fill(); };
const line = (c, p, w, f, cap = 'round') => { c.strokeStyle = f; c.lineWidth = w; c.lineCap = cap; c.lineJoin = 'round'; c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0], q[1])); c.stroke(); };
const box = (c, x, y, w, h, f, r = 0) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const say = (c, t, x, y, h, f = INK, w = 700, max = 240, al = 'center') => { c.fillStyle = f; c.textAlign = al; c.textBaseline = 'middle'; c.font = `${w} ${h}px ${F}`; c.fillText(t, x, y, max); };
/** Triangle with a red edge, point up or down. */
const tri = (up) => (c, pic) => { const q = (k) => up ? [[128, 22 + k * 1.9], [246 - k * 1.65, 226 - k], [10 + k * 1.65, 226 - k]] : [[128, 234 - k * 1.9], [246 - k * 1.65, 30 + k], [10 + k * 1.65, 30 + k]]; box(c, 0, 0, S, S, RED); poly(c, q(0), RED); poly(c, q(30), WHITE); pic?.(c); };
const warn = (pic) => (c) => tri(true)(c, pic);
/** Somebody walking to the left. */
const walker = (c, x, y, s, f) => { disc(c, 13 * s, f, x - 4 * s, y - 62 * s); line(c, [[x - 2 * s, y - 42 * s], [x + 3 * s, y - 2 * s]], 24 * s, f); line(c, [[x + 1 * s, y], [x - 20 * s, y + 30 * s], [x - 26 * s, y + 62 * s]], 13 * s, f); line(c, [[x + 4 * s, y], [x + 16 * s, y + 30 * s], [x + 36 * s, y + 56 * s]], 13 * s, f); line(c, [[x - 4 * s, y - 42 * s], [x - 26 * s, y - 22 * s], [x - 38 * s, y - 4 * s]], 9 * s, f); line(c, [[x, y - 42 * s], [x + 22 * s, y - 20 * s], [x + 32 * s, y - 2 * s]], 9 * s, f); };
const bike = (c, x, y, s, f) => { for (const q of [-1, 1]) { c.strokeStyle = f; c.lineWidth = 6 * s; c.beginPath(); c.arc(x + q * 30 * s, y, 20 * s, 0, PI * 2); c.stroke(); } line(c, [[x - 30 * s, y], [x - 12 * s, y - 30 * s], [x + 20 * s, y - 30 * s], [x + 2 * s, y], [x - 30 * s, y]], 6 * s, f); line(c, [[x + 2 * s, y], [x - 14 * s, y - 38 * s]], 6 * s, f); line(c, [[x + 30 * s, y], [x + 18 * s, y - 42 * s], [x + 28 * s, y - 46 * s]], 6 * s, f); line(c, [[x - 22 * s, y - 40 * s], [x - 6 * s, y - 40 * s]], 7 * s, f); };
const arrow = (c, x, y, l, a, w, f) => { c.save(); c.translate(x, y); c.rotate(a); box(c, -l / 2, -w / 2, l - w * 1.2, w, f); poly(c, [[l / 2, 0], [l / 2 - w * 1.9, -w * 1.5], [l / 2 - w * 1.9, w * 1.5]], f); c.restore(); };
const speed = (v) => (c) => { box(c, 0, 0, S, S, RED); disc(c, 124, RED); disc(c, 92, WHITE); say(c, String(v), 128, 135, v > 99 ? 92 : 118, INK, 700, 168); };
const blue = (pic) => (c) => { box(c, 0, 0, S, S, WHITE); box(c, 9, 9, 238, 238, BLUE, 10); pic?.(c); };
const blueDisc = (pic) => (c) => { box(c, 0, 0, S, S, WHITE); disc(c, 118, BLUE); pic?.(c); };
const lines = (c, x, y, w, n, dy, f, h = 4) => { for (let i = 0; i < n; i++) box(c, x, y + i * dy, w * (0.72 + 0.28 * Math.abs(Math.sin(i * 2.3 + x))), h, f); };
/** Invented posters: [name, line, colours, picture] */
const poster = (a, b, bg, ink, art) => (c) => { box(c, 0, 0, S, S, bg); art(c, ink); say(c, a, 128, 200, 34, ink, 700, 230); say(c, b, 128, 232, 17, ink, 500, 230); };
/** Cells by name, in the order of the atlas. */
const LIST = {
  v20: speed(20), v30: speed(30), v40: speed(40), v50: speed(50), v60: speed(60), v70: speed(70), v80: speed(80), v90: speed(90), v100: speed(100),
  zone: (c) => { box(c, 0, 0, S, S, INK); box(c, 5, 5, 246, 246, WHITE); disc(c, 82, RED, 128, 100); disc(c, 60, WHITE, 128, 100); say(c, '30', 128, 104, 78, INK, 700, 100); say(c, 'Sone', 128, 220, 48); },
  zoneEnd: (c) => { box(c, 0, 0, S, S, INK); box(c, 5, 5, 246, 246, WHITE); c.strokeStyle = '#8b8d90'; c.lineWidth = 16; c.beginPath(); c.arc(128, 100, 74, 0, PI * 2); c.stroke(); say(c, '30', 128, 104, 78, '#8b8d90', 700, 100); say(c, 'Sone', 128, 220, 48, '#8b8d90'); for (const k of [-14, 0, 14]) line(c, [[70 + k, 180], [190 + k, 22]], 5, INK); },
  priority: (c) => { box(c, 0, 0, S, S, WHITE); box(c, 7, 7, 242, 242, INK); box(c, 12, 12, 232, 232, WHITE); box(c, 46, 46, 164, 164, YEL); },
  yield: (c) => tri(false)(c), stop: (c) => { box(c, 0, 0, S, S, WHITE); const o = (r) => Array.from({ length: 8 }, (_, i) => [128 + Math.cos((i + 0.5) * PI / 4) * r, 128 + Math.sin((i + 0.5) * PI / 4) * r]); poly(c, o(136), WHITE); poly(c, o(124), RED); say(c, 'STOP', 128, 134, 84, WHITE, 800, 216); },
  crossing: blue((c) => { poly(c, [[128, 26], [234, 226], [22, 226]], WHITE); walker(c, 130, 160, 0.9, INK); }),
  noEntry: (c) => { box(c, 0, 0, S, S, RED); box(c, 34, 102, 188, 50, WHITE); }, oneWay: blue((c) => arrow(c, 128, 128, 190, 0, 30, WHITE)), park: blue((c) => say(c, 'P', 130, 138, 200, WHITE, 700)),
  bus: blue((c) => { box(c, 34, 34, 188, 188, WHITE, 6); box(c, 58, 66, 140, 108, INK, 16); box(c, 70, 78, 116, 46, WHITE, 6); disc(c, 9, WHITE, 80, 150); disc(c, 9, WHITE, 176, 150); box(c, 70, 170, 26, 22, INK, 4); box(c, 160, 170, 26, 22, INK, 4); }),
  shared: blueDisc((c) => { walker(c, 128, 84, 0.72, WHITE); box(c, 38, 136, 180, 6, WHITE); bike(c, 128, 196, 0.86, WHITE); }), cycle: blueDisc((c) => bike(c, 128, 150, 1.45, WHITE)),
  keep: blueDisc((c) => arrow(c, 128, 128, 170, PI / 4, 30, WHITE)), ring: blueDisc((c) => { for (let i = 0; i < 3; i++) { c.save(); c.translate(128, 128); c.rotate(-i * PI * 2 / 3); c.strokeStyle = WHITE; c.lineWidth = 20; c.beginPath(); c.arc(0, 0, 66, -1.2, 0.35, false); c.stroke(); poly(c, [[66 * Math.cos(-1.2) - 34, 66 * Math.sin(-1.2) - 8], [66 * Math.cos(-1.2) + 8, 66 * Math.sin(-1.2) - 34], [66 * Math.cos(-1.2) + 6, 66 * Math.sin(-1.2) + 26]], WHITE); c.restore(); } }),
  noPark: (c) => { box(c, 0, 0, S, S, RED); disc(c, 124, RED); disc(c, 96, BLUE); line(c, [[62, 62], [194, 194]], 24, RED, 'butt'); }, noStop: (c) => { box(c, 0, 0, S, S, RED); disc(c, 124, RED); disc(c, 96, BLUE); line(c, [[62, 62], [194, 194]], 24, RED, 'butt'); line(c, [[194, 62], [62, 194]], 24, RED, 'butt'); },
  hump: warn((c) => { c.fillStyle = INK; c.beginPath(); c.moveTo(66, 188); c.quadraticCurveTo(100, 188, 110, 166); c.quadraticCurveTo(128, 138, 146, 166); c.quadraticCurveTo(156, 188, 190, 188); c.closePath(); c.fill(); }), kids: warn((c) => { walker(c, 108, 152, 0.62, INK); walker(c, 152, 160, 0.5, INK); }),
  moose: warn((c) => { poly(c, [[78, 132], [92, 120], [104, 122], [112, 128], [160, 128], [174, 138], [176, 160], [172, 190], [165, 190], [164, 162], [150, 160], [120, 160], [116, 190], [109, 190], [108, 160], [98, 146], [82, 144]], INK); for (const [a, b] of [[74, 104], [86, 98], [102, 98], [112, 106]]) line(c, [[93, 122], [a, b]], 7, INK); }), lights: warn((c) => { box(c, 104, 92, 48, 112, INK, 10); disc(c, 14, '#d8232a', 128, 112); disc(c, 14, YEL, 128, 148); disc(c, 14, '#1c9b4a', 128, 184); }), danger: warn((c) => { box(c, 118, 92, 20, 68, INK, 8); disc(c, 12, INK, 128, 184); }),
  chevron: (c) => { box(c, 0, 0, S, S, '#f2c316'); for (let i = -1; i < 3; i++) poly(c, [[i * 100 + 10, 0], [i * 100 + 60, 0], [i * 100 + 120, 128], [i * 100 + 60, 256], [i * 100 + 10, 256], [i * 100 + 70, 128]], RED); }, motorway: blue((c) => { poly(c, [[60, 224], [104, 60], [118, 60], [112, 224]], WHITE); poly(c, [[196, 224], [152, 60], [138, 60], [144, 224]], WHITE); box(c, 40, 84, 176, 16, WHITE); box(c, 92, 72, 8, 40, WHITE); box(c, 156, 72, 8, 40, WHITE); }),
  walkStreet: blue((c) => walker(c, 128, 136, 1.35, WHITE)), charge: blue((c) => { say(c, 'P', 78, 90, 100, WHITE); box(c, 128, 96, 60, 100, WHITE, 8); box(c, 138, 108, 40, 28, BLUE); poly(c, [[162, 140], [142, 168], [156, 168], [150, 190], [174, 160], [160, 160]], BLUE); c.strokeStyle = WHITE; c.lineWidth = 8; c.beginPath(); c.moveTo(188, 120); c.quadraticCurveTo(216, 124, 208, 160); c.quadraticCurveTo(204, 186, 188, 180); c.stroke(); }),
  payment: (c) => { box(c, 0, 0, S, S, WHITE); box(c, 12, 12, 70, 70, BLUE, 6); say(c, 'P', 47, 50, 58, WHITE); say(c, 'Avgift', 96, 34, 28, INK, 700, 150, 'left'); say(c, 'Betal her', 96, 66, 22, INK, 500, 150, 'left'); lines(c, 16, 106, 220, 8, 17, '#3c4148', 6); },
  times: (c) => { box(c, 0, 0, S, S, WHITE); box(c, 0, 0, S, 38, '#2f8f46'); say(c, 'Rutetider', 14, 21, 24, WHITE, 700, 200, 'left'); for (let i = 0; i < 9; i++) { if (i % 2) box(c, 8, 46 + i * 23, 240, 23, '#e4ece4'); say(c, String(6 + i * 2).padStart(2, '0'), 28, 58 + i * 23, 15, INK, 700); for (let k = 0; k < 5; k++) say(c, String((i * 7 + k * 12) % 60).padStart(2, '0'), 72 + k * 36, 58 + i * 23, 14, INK, 500); } },
  map: (c) => { box(c, 0, 0, S, S, '#b9cfa4'); poly(c, [[0, 200], [70, 178], [130, 206], [190, 190], [256, 214], [256, 256], [0, 256]], '#8fb9d0'); poly(c, [[205, 0], [180, 70], [196, 130], [186, 200], [232, 210], [226, 120], [240, 60], [256, 0]], '#8fb9d0'); c.save(); c.translate(100, 118); c.rotate(-0.78); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) box(c, i * 19, j * 19, 15, 15, '#e9dcc3'); c.restore(); line(c, [[0, 60], [50, 80], [60, 190]], 6, '#e39a3b'); box(c, 0, 0, S, 26, BLUE); say(c, 'Kristiansand', 10, 14, 17, WHITE, 700, 200, 'left'); disc(c, 6, RED, 110, 110); },
  board: (c) => { box(c, 0, 0, S, S, '#eef0e6'); box(c, 0, 0, S, 40, '#3c5a3f'); say(c, 'Velkommen på tur', 12, 21, 23, WHITE, 700, 230, 'left'); box(c, 12, 52, 110, 78, '#9db38a'); poly(c, [[12, 130], [50, 78], [78, 108], [96, 88], [122, 130]], '#5f7d5a'); lines(c, 134, 56, 108, 6, 13, '#4a4f49', 5); lines(c, 12, 146, 230, 7, 14, '#4a4f49', 5); },
  adA: poster('Sommer ved fjorden', 'Bad, båt og blå himmel', '#f4c94a', '#17355a', (c, k) => { disc(c, 46, '#e8542f', 176, 66); for (let i = 0; i < 4; i++) line(c, Array.from({ length: 17 }, (_, j) => [j * 16, 118 + i * 17 + Math.sin(j * 0.9 + i) * 5]), 8, k); poly(c, [[70, 106], [76, 34], [112, 106]], '#fff'); }),
  adB: poster('Bakeriet Bolla', 'Varme boller hver morgen', '#7c3b2b', '#fbe9cf', (c) => { for (const [x, y] of [[84, 110], [172, 110], [128, 70]]) { disc(c, 42, '#c8803c', x, y); disc(c, 30, '#e2a35a', x - 6, y - 8); } }),
  adC: poster('Jazz på kaia', 'Fredag klokka åtte', '#1c2b49', '#f1e7d2', (c, k) => { line(c, [[96, 40], [96, 130], [150, 118], [150, 30], [96, 40]], 9, k); disc(c, 17, k, 82, 132); disc(c, 17, k, 136, 120); }),
  adD: poster('Kaffe Kalosje', 'Kaffe og kake', '#d9e3dc', '#25423a', (c, k) => { box(c, 74, 66, 96, 76, k, 18); c.strokeStyle = k; c.lineWidth = 11; c.beginPath(); c.arc(174, 100, 21, -1.4, 1.4); c.stroke(); for (const x of [98, 122, 146]) line(c, [[x, 54], [x + 6, 42], [x, 28]], 5, k); }),
  adE: poster('Dønning Båtutleie', 'Leie fra en time', '#0f5d73', '#eef6f2', (c, k) => { poly(c, [[46, 96], [214, 96], [188, 138], [76, 138]], k); box(c, 112, 62, 50, 36, k, 4); for (let i = 0; i < 2; i++) line(c, Array.from({ length: 13 }, (_, j) => [30 + j * 16, 152 + i * 14 + Math.sin(j * 1.1) * 4]), 6, k); }),
  flag: (c) => { c.save(); c.scale(256 / 22, 256 / 16); box(c, 0, 0, 22, 16, '#ba0c2f'); box(c, 6, 0, 4, 16, '#f5f5f2'); box(c, 0, 6, 22, 4, '#f5f5f2'); box(c, 7, 0, 2, 16, '#0b2350'); box(c, 0, 7, 22, 2, '#0b2350'); c.restore(); },
  pennant: (c) => { box(c, 0, 0, S, S, '#ba0c2f'); box(c, 0, 82, S, 92, '#f5f5f2'); box(c, 0, 106, S, 44, '#0b2350'); }, menu: (c) => { box(c, 0, 0, S, S, '#5b4430'); box(c, 14, 14, 228, 228, '#23282a'); say(c, 'Dagens', 128, 52, 38, '#f3efe2', 700); for (const [i, t] of ['Fiskesuppe', 'Reker og brød', 'Is og jordbær', 'Kaffe'].entries()) say(c, t, 128, 100 + i * 34, 23, i % 2 ? '#f0d98a' : '#e9e5da', 500); },
  glass: (c) => { box(c, 0, 0, S, S, '#1f7a46'); box(c, 104, 40, 22, 50, WHITE, 6); box(c, 92, 84, 46, 110, WHITE, 14); box(c, 150, 120, 40, 74, WHITE, 6); say(c, 'Glass og metall', 128, 226, 27, WHITE); }, clothes: (c) => { box(c, 0, 0, S, S, '#e8e4d8'); poly(c, [[80, 60], [108, 48], [148, 48], [176, 60], [210, 96], [186, 118], [172, 104], [172, 190], [84, 190], [84, 104], [70, 118], [46, 96]], '#355e7c'); say(c, 'Klær og sko', 128, 224, 27); },
  stop2: (c) => { box(c, 0, 0, S, S, WHITE); disc(c, 122, '#2f8f46'); say(c, 'B', 130, 138, 170, WHITE); }, tow: (c) => { box(c, 0, 0, S, S, WHITE); box(c, 6, 6, 244, 244, INK); box(c, 10, 10, 236, 236, WHITE); say(c, 'Privat', 128, 70, 46); say(c, 'parkering', 128, 122, 40); lines(c, 40, 164, 176, 4, 18, '#555', 6); },
  toll: blue((c) => { say(c, 'Bomstasjon', 128, 70, 36, WHITE, 700, 220); box(c, 30, 108, 196, 6, WHITE); say(c, 'Automatisk', 128, 150, 32, WHITE, 500, 200); say(c, 'Ikke stopp', 128, 196, 32, WHITE, 500, 200); }), bath: (c) => { box(c, 0, 0, S, S, WHITE); box(c, 8, 8, 240, 240, '#1a6f9e', 10); disc(c, 18, WHITE, 172, 92); line(c, [[60, 130], [110, 96], [150, 132]], 18, WHITE); for (let i = 0; i < 3; i++) line(c, Array.from({ length: 11 }, (_, j) => [38 + j * 18, 158 + i * 24 + Math.sin(j * 1.2) * 6]), 9, WHITE); },
};
export const CELL = {}; Object.keys(LIST).forEach((k, i) => { CELL[k] = i; });
/** Corners of a cell in the atlas: [u0, v0, u1, v1], v up. */
export const rect = (name) => { const i = CELL[name] ?? 0, a = i % N, b = (i / N) | 0, e = 3 / (N * S); return [a / N + e, 1 - (b + 1) / N + e, (a + 1) / N - e, 1 - b / N - e]; };

// ---- words ------------------------------------------------------------------------------------------------------------------------
const TW = 2048, TH = 4096, SW = 512, SH = 64, COLS = TW / SW, ROWS = TH / SH; // 256 words at a time
/** Colours of a word plate, see street-mat.js: white, yellow, blue, green, bare metal. */
export const STYLE = { white: 0, yellow: 1, blue: 2, green: 3, plain: 4 };
export class Words {
  constructor(renderer) {
    this.renderer = renderer; this.map = new Map(); this.free = Array.from({ length: COLS * ROWS }, (_, i) => COLS * ROWS - 1 - i); this.canvas = document.createElement('canvas'); this.canvas.width = SW; this.canvas.height = SH; this.c = this.canvas.getContext('2d', { willReadFrequently: true });
    const t = this.tex = new THREE.DataTexture(new Uint8Array(TW * TH), TW, TH, THREE.RedFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; SU.tText.value = t; this.piece = new THREE.DataTexture(new Uint8Array(SW * SH), SW, SH, THREE.RedFormat); this.piece.minFilter = this.piece.magFilter = THREE.LinearFilter; this.at = new THREE.Vector3(); this.dirty = false; renderer.initTexture(t); t.image = { data: null, width: TW, height: TH }; // the card has it now, 8 MB less for the page
  }
  /**
   * Number for the copy of a word plate, or -1 when there is no room. Give it back with drop(text). A leading < > ^ becomes an arrow.
   * The word fills the slot from edge to edge, so the plate must have the width that ratio(text) gives.
   */
  take(text, style = 0) { const key = text; let w = this.map.get(key); if (!w) { if (!this.free.length) return -1; w = { i: this.free.pop(), n: 0 }; this.map.set(key, w); this._draw(text, w.i); } w.n++; return w.i + style * 256; }
  drop(text) { const w = this.map.get(text); if (w && --w.n <= 0) { this.map.delete(text); this.free.push(w.i); } }
  /** Width of a plate for a word, in plate heights. */
  ratio(text) { const c = this.c; c.font = `600 44px ${F}`; const a = '<>^'.includes(text[0]), w = c.measureText(a ? text.slice(1) : text).width; return (w + (a ? 60 : 0) + 34) / SH; }
  _draw(text, i) {
    const c = this.c, r = this.ratio(text) * SH, k = SW / r, a = '<>^'.includes(text[0]) ? text[0] : ''; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, SW, SH); c.setTransform(k, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `600 44px ${F}`; c.fillText(a ? text.slice(1) : text, a === '<' || a === '^' ? 76 : 17, 35);
    if (a) arrow(c, a === '>' ? r - 38 : 40, 32, 44, a === '<' ? PI : a === '^' ? -PI / 2 : 0, 9, '#fff');
    const d = c.getImageData(0, 0, SW, SH).data, o = this.piece.image.data; for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) o[(SH - 1 - y) * SW + x] = d[(y * SW + x) * 4]; this.piece.needsUpdate = true; this.at.set((i % COLS) * SW, TH - (((i / COLS) | 0) + 1) * SH); this.tex.generateMipmaps = false; this.renderer.copyTextureToTexture(this.piece, this.tex, null, this.at); this.tex.generateMipmaps = true; this.dirty = true;
  }
  /** Small versions of the atlas, once after a batch of new words. */
  flush() { if (!this.dirty) return; this.dirty = false; this.renderer.copyTextureToTexture(this.piece, this.tex, null, this.at); }
}
/** Paints the picture atlas. */
export function paintPrints() {
  const cv = document.createElement('canvas'); cv.width = cv.height = N * S; const c = cv.getContext('2d'); c.fillStyle = '#888'; c.fillRect(0, 0, N * S, N * S); Object.values(LIST).forEach((f, i) => { c.save(); c.beginPath(); c.rect((i % N) * S, ((i / N) | 0) * S, S, S); c.clip(); c.translate((i % N) * S, ((i / N) | 0) * S); f(c); c.restore(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.name = 'street-prints'; SU.tAtlas.value = t; return t;
}
