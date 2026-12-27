// Everything printed on vehicles, painted once into one picture: number plates, police stripes, van companies, badges.
import * as THREE from 'three';
import { FIRMS } from './kinds.js';
import { rng } from '../core/math.js';

const S = 2048, rect = {}, jobs = []; let sx = 0, sy = 0, sh = 0;
// simple shelves, top left first
function slot(name, w, h, draw) { if (sx + w > S) { sx = 0; sy += sh; sh = 0; } const r = { x: sx, y: sy, w, h }; sx += w; sh = Math.max(sh, h); rect[name] = r; jobs.push((c) => { c.save(); c.beginPath(); c.rect(r.x, r.y, w, h); c.clip(); c.translate(r.x, r.y); draw(c, w, h); c.restore(); }); return r; }
/** Texture coordinates for a point given as 0..1 across and up inside a picture. */
export function at(name, u, v) { const r = rect[name]; return [(r.x + 1 + u * (r.w - 2)) / S, 1 - (r.y + 1 + (1 - v) * (r.h - 2)) / S]; }
const F = (px, w = 700) => `${w} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
const text = (c, t, x, y, px, col, w = 700, al = 'center') => { c.font = F(px, w); c.fillStyle = col; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(t, x, y); };

// ---- plates: 8 across, 3 down, all the same size so that a vehicle only needs an offset ------------------------------------------------------
export const PLATES = 24, PW = 256, PH = 60; const R = rng(4211);
for (let i = 0; i < PLATES; i++) { const n = i === 0 ? '7 114' : `${R.int(1, 98)} ${String(R.int(0, 999)).padStart(3, '0')}`; slot('plate' + i, PW, PH, (c, w, h) => { c.fillStyle = '#eeeeea'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1a1a1a'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(3, 3, w - 6, h - 6, 7); c.stroke(); c.fillStyle = '#c8202a'; c.beginPath(); c.moveTo(11, 13); c.lineTo(35, 13); c.lineTo(35, 34); c.quadraticCurveTo(34, 45, 23, 49); c.quadraticCurveTo(12, 45, 11, 34); c.fill(); c.fillStyle = '#f5f5f2'; c.fillRect(20, 20, 6, 20); c.fillRect(13, 27, 20, 6); c.fillStyle = '#e8e8e4'; c.strokeStyle = '#333'; c.lineWidth = 1; c.beginPath(); c.moveTo(221, 13); c.lineTo(245, 13); c.lineTo(245, 34); c.quadraticCurveTo(244, 45, 233, 49); c.quadraticCurveTo(222, 45, 221, 34); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#2c2f33'; c.fillRect(224, 16, 8, 14); c.fillStyle = '#d6a51e'; c.fillRect(234, 32, 8, 10); text(c, 'GR', 64, h / 2 + 2, 33, '#111', 500); text(c, n, 151, h / 2 + 2, 33, '#111', 500); }); }
/** Offset for plate i. */
export const plateOff = (i) => [(i % 8) * PW / S, -Math.floor(i / 8) * PH / S];

// ---- vans: 3 across, the same trick ------------------------------------------------------------------------------------------------------------
export const VW = 680, VH = 250; const ART = [
  (c, w, h) => { c.fillStyle = '#c4261d'; c.fillRect(0, h * 0.72, w, h * 0.28); text(c, 'Fondue Express', w * 0.42, h * 0.36, 74, '#1f1a17'); text(c, 'Hot cheese in thirty minutes', w * 0.385, h * 0.59, 27, '#1f1a17', 500); pot(c, w * 0.86, h * 0.44, 1); text(c, 'St. Moritz Dorf', 40, h * 0.86, 30, '#f6efe0', 500, 'left'); },
  (c, w, h) => { c.fillStyle = '#6b3d1c'; text(c, 'Bäckerei Gipfeli', w * 0.6, h * 0.42, 66, '#6b3d1c'); text(c, 'Fresh since four in the morning', w * 0.6, h * 0.66, 26, '#6b3d1c', 500); c.fillStyle = '#d99a3e'; c.beginPath(); c.arc(100, h * 0.52, 74, 3.5, 6.1); c.arc(100, h * 0.62, 44, 6.1, 3.5, true); c.fill(); c.strokeStyle = '#a86d22'; c.lineWidth = 5; for (let i = 0; i < 5; i++) { const a = 3.8 + i * 0.5; c.beginPath(); c.moveTo(100 + Math.cos(a) * 42, h * 0.6 + Math.sin(a) * 42); c.lineTo(100 + Math.cos(a) * 72, h * 0.52 + Math.sin(a) * 72); c.stroke(); } },
  (c, w, h) => { text(c, 'Weinhandlung', w * 0.55, h * 0.3, 54, '#4a1420', 500); text(c, 'Zapfen', w * 0.55, h * 0.58, 92, '#4a1420'); c.fillStyle = '#4a1420'; c.beginPath(); c.roundRect(62, 88, 48, 130, 10); c.fill(); c.fillRect(77, 24, 18, 70); c.fillStyle = '#e9ddc6'; c.fillRect(66, 126, 40, 52); },
  (c, w, h) => { text(c, 'Apotheke Vital', w * 0.6, h * 0.44, 72, '#1d6b45'); text(c, 'We also have something for your knee', w * 0.6, h * 0.68, 25, '#1d6b45', 500); c.fillStyle = '#2a9a5f'; c.fillRect(74, 56, 46, 138); c.fillRect(28, 102, 138, 46); },
  (c, w, h) => { c.fillStyle = '#1f3a5c'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.7); c.lineTo(w * 0.3, h * 0.3); c.lineTo(w * 0.44, h * 0.55); c.lineTo(w * 0.6, h * 0.2); c.lineTo(w, h * 0.8); c.lineTo(w, h); c.fill(); text(c, 'Skisport Sturz', w * 0.5, h * 0.74, 66, '#ffffff'); text(c, 'Rent. Fall. Return.', w * 0.8, h * 0.2, 27, '#1f3a5c', 500); },
  (c, w, h) => { text(c, 'Galerie Leer', w * 0.5, h * 0.5, 62, '#17191b', 400); c.strokeStyle = '#17191b'; c.lineWidth = 4; c.strokeRect(40, 52, 116, 146); },
  (c, w, h) => { text(c, 'Kaffi Klatsch', w * 0.62, h * 0.42, 74, '#3b2a20'); text(c, 'Beans, cups, rumours', w * 0.62, h * 0.67, 28, '#3b2a20', 500); c.fillStyle = '#3b2a20'; c.beginPath(); c.roundRect(48, 96, 100, 84, [6, 6, 34, 34]); c.fill(); c.lineWidth = 11; c.strokeStyle = '#3b2a20'; c.beginPath(); c.arc(150, 128, 24, -1.4, 1.5); c.stroke(); },
  (c, w, h) => { text(c, 'Juwelier Karat', w * 0.58, h * 0.46, 64, '#8a6a22', 500); text(c, 'Security transport, please do not follow', w * 0.58, h * 0.7, 24, '#4a4c50', 500); c.strokeStyle = '#8a6a22'; c.lineWidth = 5; c.beginPath(); c.moveTo(36, 100); c.lineTo(66, 62); c.lineTo(136, 62); c.lineTo(166, 100); c.lineTo(101, 190); c.closePath(); c.moveTo(36, 100); c.lineTo(166, 100); c.moveTo(66, 62); c.lineTo(101, 190); c.lineTo(136, 62); c.stroke(); }];
function pot(c, x, y, k) { c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = '#c4261d'; c.beginPath(); c.roundRect(-52, -18, 104, 60, [8, 8, 30, 30]); c.fill(); c.fillRect(46, -8, 44, 12); c.fillStyle = '#f2c14e'; c.beginPath(); c.ellipse(0, -18, 52, 13, 0, 0, 7); c.fill(); c.beginPath(); c.roundRect(-30, -20, 12, 42, 6); c.fill(); c.beginPath(); c.roundRect(12, -20, 10, 30, 5); c.fill(); c.strokeStyle = '#8a8f94'; c.lineWidth = 5; c.beginPath(); c.moveTo(-10, -16); c.lineTo(18, -78); c.stroke(); c.restore(); }
if (sx) { sx = 0; sy += sh; sh = 0; } FIRMS.forEach((n, i) => slot('firm' + i, VW, VH, (c, w, h) => ART[i](c, w, h)));
export const firmOff = (i) => [(i % 3) * VW / S, -Math.floor(i / 3) * VH / S];

// ---- police: blue band with orange blocks -------------------------------------------------------------------------------------------------------
if (sx) { sx = 0; sy += sh; sh = 0; }
slot('police', 1400, 250, (c, w, h) => { const y = h * 0.3, H = h * 0.42; c.fillStyle = '#1f4f9c'; c.fillRect(0, y, w, H); c.fillStyle = '#ee7a1c'; for (let i = 0; i < 9; i++) { const x = i * 170 - 60; c.beginPath(); c.moveTo(x, y + H); c.lineTo(x + 50, y); c.lineTo(x + 125, y); c.lineTo(x + 75, y + H); c.fill(); } c.fillStyle = '#1f4f9c'; c.fillRect(w * 0.33, y - 4, w * 0.31, H + 8); text(c, 'Polizei', w * 0.485, y + H / 2 + 3, 98, '#f6f7f5'); c.fillStyle = '#ee7a1c'; c.fillRect(0, y + H + 8, w, 7); });
slot('policeS', 600, 120, (c, w, h) => { c.fillStyle = '#1f4f9c'; c.fillRect(0, 10, w, h - 20); c.fillStyle = '#ee7a1c'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(i * 60 - 20, h - 10); c.lineTo(i * 60 + 10, 10); c.lineTo(i * 60 + 38, 10); c.lineTo(i * 60 + 8, h - 10); c.fill(); } text(c, 'Polizei', w * 0.62, h / 2 + 2, 76, '#f6f7f5'); });
if (sx) { sx = 0; sy += sh; sh = 0; }
slot('talbus', 1024, 150, (c, w, h) => { text(c, 'Talbus', 200, h * 0.52, 118, '#17181a'); c.fillStyle = '#c4261d'; c.beginPath(); c.moveTo(420, h * 0.8); c.lineTo(470, h * 0.25); c.lineTo(500, h * 0.55); c.lineTo(530, h * 0.2); c.lineTo(590, h * 0.8); c.fill(); text(c, 'Engadin line', 800, h * 0.55, 54, '#17181a', 500); });
slot('route', 512, 90, (c, w, h) => { c.fillStyle = '#0c0d0e'; c.fillRect(0, 0, w, h); text(c, '3 Salastrains', w / 2, h / 2 + 2, 54, '#ffb52e', 500); });
slot('taxi', 256, 84, (c, w, h) => { c.fillStyle = '#f2c230'; c.fillRect(0, 0, w, h); text(c, 'Taxi', w / 2, h / 2 + 3, 62, '#16181a'); });
slot('taxiDoor', 256, 150, (c, w, h) => { text(c, 'Taxi Engiadina', w / 2, h * 0.36, 34, '#16181a'); text(c, '081 555 01 00', w / 2, h * 0.66, 28, '#16181a', 500); });
if (sx) { sx = 0; sy += sh; sh = 0; }
slot('yeti', 512, 128, (c, w, h) => { c.fillStyle = 'rgba(18,20,22,1)'; c.beginPath(); c.moveTo(0, h); c.lineTo(90, h * 0.35); c.lineTo(w, h * 0.12); c.lineTo(w, h * 0.3); c.lineTo(130, h * 0.62); c.lineTo(80, h); c.fill(); text(c, 'Yeti', 330, h * 0.66, 72, '#f6f7f5'); });
slot('bulli', 512, 128, (c, w, h) => { text(c, 'Bulli 600', w / 2, h * 0.54, 84, '#f6f7f5'); });
slot('murmel', 512, 128, (c, w, h) => { text(c, 'Murmel', w / 2, h * 0.54, 84, '#f6f7f5'); });
slot('hazard', 256, 64, (c, w, h) => { c.fillStyle = '#e9b44c'; c.fillRect(0, 0, w, h); c.fillStyle = '#17181a'; for (let i = -1; i < 6; i++) { c.beginPath(); c.moveTo(i * 56, h); c.lineTo(i * 56 + 40, 0); c.lineTo(i * 56 + 68, 0); c.lineTo(i * 56 + 28, h); c.fill(); } });
const badge = (name, draw) => slot(name, 96, 96, (c) => { c.translate(48, 48); draw(c); });
badge('Vento', (c) => { c.fillStyle = '#16181a'; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill(); c.fillStyle = '#e8c34a'; c.beginPath(); c.moveTo(-26, -20); c.lineTo(-10, -20); c.lineTo(1, 12); c.lineTo(12, -20); c.lineTo(28, -20); c.lineTo(6, 30); c.lineTo(-5, 30); c.fill(); });
badge('Adler', (c) => { c.fillStyle = '#d6dadd'; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill(); c.fillStyle = '#22262a'; c.beginPath(); c.arc(0, 0, 35, 0, 7); c.fill(); c.fillStyle = '#d6dadd'; c.beginPath(); c.moveTo(0, -22); c.lineTo(9, -8); c.lineTo(32, -14); c.lineTo(20, 8); c.lineTo(7, 8); c.lineTo(0, 27); c.lineTo(-7, 8); c.lineTo(-20, 8); c.lineTo(-32, -14); c.lineTo(-9, -8); c.fill(); });
badge('Furka', (c) => { c.fillStyle = '#2a5d8c'; c.beginPath(); c.roundRect(-44, -30, 88, 60, 12); c.fill(); c.fillStyle = '#eef1f3'; c.beginPath(); c.moveTo(-36, 20); c.lineTo(-10, -18); c.lineTo(2, 0); c.lineTo(12, -13); c.lineTo(36, 20); c.fill(); });

/** Draws the picture. Only needed once, in the browser. */
export function paint(renderer) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'); c.clearRect(0, 0, S, S); for (const j of jobs) j(c); if (sy + sh > S) console.warn('decals: picture is full', sy + sh);
  // colour bleeds under the transparent edge, so text has no dark rim in smaller mip levels
  const d = c.getImageData(0, 0, S, S), p = d.data, prev = new Uint8ClampedArray(p); for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = (y * S + x) * 4; if (prev[i + 3]) continue; for (const o of [-4, 4, -S * 4, S * 4, -8, 8]) if (prev[i + o + 3]) { p[i] = prev[i + o]; p[i + 1] = prev[i + o + 1]; p[i + 2] = prev[i + o + 2]; break; } }
  const t = new THREE.DataTexture(new Uint8Array(p.buffer), S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() || 1); t.needsUpdate = true; return t;
}
