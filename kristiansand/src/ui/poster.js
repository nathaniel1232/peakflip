// The picture on the loading screen and behind the phone: Kristiansand from the water on a July evening, in flat ink, drawn by hand in code.
const SKY = '#f2c684', PALE = '#f8dfae', SUN = '#fdf3d6', FAR = '#a9bdb2', HILL = '#6d978c', PINE = '#1f4d4a', PINE2 = '#2d625b', SEA = '#2c7590', SEA2 = '#1d5a74', LIGHT = '#7fb9c6', FOAM = '#f4f7f3';
const WHITE = '#f7f4ea', SHADE = '#d3dbd8', RED = '#d8232a', TILE = '#c9452f', TILE2 = '#9c2f22', NIGHT = '#10171d', OAK = '#cf9250', OAK2 = '#a56a33', COPPER = '#5f9f8b', STONE = '#b9b5a6', GLASS = '#2a4654', WOOD = '#b8662c', WOOD2 = '#8b4619', SKIN = '#e9bf9a', SKIN2 = '#d9a67f';
const f = (n) => +n.toFixed(1), P = (pts, fill) => `<path fill="${fill}" d="M${pts.map((p) => p.map(f).join(' ')).join('L')}Z"/>`, L = (d, w, c, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`, D = (d, c) => `<path d="${d}" fill="${c}"/>`;

/** Small windows in a row, drawn as one path. */
const panes = (x, y, w, n, a, b) => { let d = ''; const s = w / n; for (let i = 0; i < n; i++) d += `M${f(x + s * (i + 0.5) - a / 2)} ${f(y)}h${a}v${b}h${-a}z`; return d; };
/** A wooden house with its long side to us. */
function long(x, y, w, h, r, n, { wall = WHITE, roof = TILE, two = false, chimney = 0.3 } = {}) {
  let s = ''; if (chimney) s += D(`M${f(x + w * chimney)} ${f(y - h - r - 9)}h9v16h-9z`, TILE2); s += P([[x, y], [x, y - h], [x + w, y - h], [x + w, y]], wall) + P([[x - 4, y - h], [x + r * 0.34, y - h - r], [x + w - r * 0.34, y - h - r], [x + w + 4, y - h]], roof) + D(`M${f(x)} ${f(y - h)}h${f(w)}v4h${f(-w)}z`, SHADE);
  const a = w / n * 0.4, b = Math.min(15, h * (two ? 0.27 : 0.42)); return s + D(panes(x, y - h + (two ? h * 0.13 : h * 0.24), w, n, f(a), b) + (two ? panes(x, y - h * 0.44, w, n, f(a), b) : ''), GLASS);
}
/** The same house from its gable end. The right side is out of the sun. */
function gable(x, y, w, h, r, { wall = WHITE, roof = TILE, deep = 0, side = SHADE, n = 2 } = {}) {
  let s = ''; if (deep) s += P([[x + w, y], [x + w, y - h], [x + w + deep, y - h - 3], [x + w + deep, y - 2]], side) + P([[x + w / 2, y - h - r], [x + w / 2 + deep, y - h - r - 3], [x + w + deep + 5, y - h - 1], [x + w + 5, y - h + 2]], TILE2); s += P([[x, y], [x, y - h], [x + w / 2, y - h - r], [x + w, y - h], [x + w, y]], wall) + L(`M${f(x - 4)} ${f(y - h + 3)}L${f(x + w / 2)} ${f(y - h - r)}L${f(x + w + 4)} ${f(y - h + 3)}`, 5, roof);
  const a = w / n * 0.38, b = Math.min(18, h * 0.3); return s + D(panes(x, y - h * 0.86, w, n, f(a), b) + (h > 44 ? panes(x, y - h * 0.44, w, n, f(a), b) : '') + `M${f(x + w / 2 - a / 2)} ${f(y - h - r * 0.42)}h${f(a)}v${f(b * 0.72)}h${f(-a)}z`, GLASS);
}
/** Round crowns and pines on a ridge, one shape. */
function trees(x0, x1, y0, y1, n, h, c) { let d = ''; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = x0 + (x1 - x0) * t + ((i * 37) % 13) - 6, y = y0 + (y1 - y0) * t + ((i * 53) % 9) - 4, k = h * (0.7 + ((i * 29) % 10) / 20); if (i % 3) d += `M${f(x - k * 0.5)} ${f(y)}a${f(k * 0.5)} ${f(k * 0.56)} 0 1 1 ${f(k)} 0z`; else d += `M${f(x)} ${f(y - k * 1.5)}l${f(k * 0.34)} ${f(k * 1.5)}h${f(-k * 0.68)}z`; } return D(d, c); }

function town() {
  // Baneheia behind the streets, Odderøya on the right
  let s = P([[0, 366], [90, 338], [210, 352], [330, 300], [452, 286], [560, 312], [700, 296], [820, 330], [960, 322], [1100, 356], [1260, 330], [1420, 344], [1600, 312], [1600, 540], [0, 540]], FAR) + P([[0, 430], [120, 392], [260, 372], [400, 344], [520, 356], [690, 350], [840, 384], [1000, 402], [1160, 398], [1330, 372], [1470, 356], [1600, 330], [1600, 540], [0, 540]], HILL) + trees(250, 880, 372, 392, 44, 25, PINE2) + trees(1290, 1610, 392, 352, 26, 34, PINE2);
  // the back rows
  for (const [x, y, w, h, r, n] of [[402, 440, 74, 26, 19, 5], [486, 428, 62, 25, 18, 4], [690, 430, 70, 26, 18, 5], [772, 440, 82, 25, 19, 6], [866, 450, 66, 25, 17, 4], [330, 452, 62, 26, 18, 4]]) s += long(x, y, w, h, r, n);
  // the cathedral
  s += P([[664, 470], [664, 366], [694, 330], [800, 330], [812, 366], [812, 470]], '#9aa19c') + P([[660, 368], [692, 318], [802, 318], [816, 368]], '#3d4a4c') + D('M700 398q7 -14 14 0v40h-14zM732 398q7 -14 14 0v40h-14zM764 398q7 -14 14 0v40h-14z', GLASS) + P([[612, 474], [612, 262], [668, 262], [668, 474]], '#b4b9b1') + P([[650, 474], [650, 262], [668, 262], [668, 474]], '#8d9690') + D('M624 290q8 -17 16 0v34h-16zM624 352q8 -17 16 0v30h-16zM628 410q12 -24 24 0v60h-24z', GLASS) + P([[606, 264], [612, 236], [618, 264]], COPPER) + P([[662, 264], [668, 236], [674, 264]], '#417a69') + P([[616, 264], [640, 92], [664, 264]], COPPER) + P([[640, 92], [664, 264], [646, 264]], '#417a69') + L('M640 96v-26M632 80h16', 3, NIGHT);
  // Posebyen and the streets down to the harbour
  for (const [x, y, w, h, r, n, o] of [[300, 486, 96, 32, 22, 6, 0], [404, 478, 88, 31, 21, 5, 0], [500, 484, 104, 32, 22, 7, 0], [820, 482, 92, 31, 21, 6, 0], [690, 480, 70, 34, 22, 4, 0]]) s += long(x, y, w, h, r, n, o || {});
  s += gable(560, 512, 56, 40, 27, { deep: 40 }) + gable(766, 508, 52, 38, 26, { deep: 38 }) + long(662, 514, 98, 34, 24, 6) + long(440, 516, 112, 36, 24, 7, { roof: TILE2 }) + gable(860, 514, 50, 36, 25, { deep: 34 });
  // the fort on its rock
  s += P([[902, 526], [914, 510], [1012, 506], [1040, 526]], STONE) + D('M916 512v-22q50 -13 98 0v22q-49 9 -98 0z', '#cfcabb') + D('M938 490v-18q27 -8 54 0v18q-27 6 -54 0z', STONE) + P([[936, 472], [965, 456], [994, 472]], TILE2) + D('M926 498h8v5h-8zM950 502h8v5h-8zM976 502h8v5h-8zM998 498h8v5h-8z', NIGHT) + L('M965 456v-34', 3, NIGHT) + D('M966 423l30 4 -7 6 7 6 -30 1z', RED) + D('M973 423.500h6v17h-6zM966 429h31v5.500h-31z', FOAM) + D('M974.800 423.800h2.400v16.500h-2.400zM966 430.600h32v2.300h-32z', '#23406b');
  // the old grain silo and the concert hall with its oak wave
  s += P([[1052, 524], [1052, 312], [1168, 312], [1168, 524]], '#dcdcd2'); for (let i = 0; i < 5; i++) s += D(`M${1052 + i * 23.2} 524v-206q11.600 -9 23.200 0v206z`, i % 2 ? '#e8e7dd' : '#d6d6cb') + D(`M${1069 + i * 23.2} 524v-207l6.200 2v205z`, '#b7bab2'); s += D('M1062 290h96v24h-96z', GLASS);
  s += P([[1176, 526], [1176, 330], [1200, 318], [1600, 290], [1600, 526]], '#1c252a') + D('M1180 524V424C1230 424 1250 470 1310 474S1400 420 1460 416 1560 452 1600 462V524Z', '#33535f') + D('M1196 500h26v18h-26zM1236 500h26v18h-26zM1290 500h26v18h-26zM1344 498h26v20h-26zM1398 496h26v22h-26zM1452 494h26v24h-26zM1506 494h26v24h-26zM1560 496h26v22h-26z', '#f0c979');
  s += D('M1172 352L1600 318V462C1560 452 1520 410 1460 416S1370 480 1310 474 1230 392 1172 404Z', OAK); let b = ''; for (let i = 1; i < 34; i++) { const x = 1172 + i * 12.6, t = (x - 1172) / 428, y0 = 352 - 34 * t, w = x < 1310 ? 404 + 70 * Math.sin((x - 1190) / 138 * 1.5) ** 2 * (x > 1190 ? 1 : 0) : x < 1460 ? 474 - 58 * (1 - Math.cos((x - 1310) / 150 * Math.PI)) / 2 : 416 + 46 * (1 - Math.cos((x - 1460) / 140 * Math.PI)) / 2; b += `M${f(x)} ${f(y0 + 2)}L${f(x + (i % 2 ? 2 : -2))} ${f(w - 4)}`; } s += L(b, 1.6, OAK2) + D('M1310 474C1370 480 1400 422 1460 416C1412 408 1372 432 1346 452Q1330 466 1310 474Z', OAK2) + D('M1172 404C1204 398 1228 420 1252 444C1226 430 1200 420 1172 424Z', OAK2) + P([[1168, 356], [1168, 346], [1600, 311], [1600, 322]], NIGHT);
  // the quay
  return s + D('M880 520H1600V536H880Z', '#8d8b80') + D('M0 512H900V528H0Z', '#8d8b80');
}
/** Fiskebrygga: tall sheds with their feet in the water. */
function quay() {
  let s = L('M20 560v46M70 560v46M126 560v46M180 560v46M236 560v46M292 560v46M346 560v46M392 560v46', 9, '#5b4634'); s += gable(-60, 556, 112, 118, 62, { wall: '#a8372a', roof: '#6f2219', deep: 0, n: 2 }) + gable(54, 556, 98, 98, 56, { wall: WHITE, n: 2 }) + gable(154, 556, 104, 126, 60, { wall: '#d9a441', roof: '#7a5320', n: 2 }) + gable(260, 556, 86, 84, 48, { wall: '#5f8794', roof: '#33525d', n: 2 }) + gable(348, 556, 62, 62, 38, { wall: WHITE, n: 2 });
  s += D('M-10 554H424V568H-10Z', '#8a6a4a') + D('M-10 565H424V570H-10Z', '#5b4634') + D('M56 536h90l-6 13h-78z', RED) + D('M71 536h15v13h-13zM101 536h15v13h-15zM131 536h15l-6 13h-10z', FOAM) + D('M166 536h78l-6 13h-66z', '#3f8f5a') + D('M182 536h13v13h-12zM208 536h13v13h-13zM234 536h10l-6 13h-5z', FOAM);
  return s + D('M8 606h394l-26 14h-344z', SEA2);
}
/** A gull. o: wings up 1, gliding 0. */
function gull(x, y, k, r = 0, up = 1, extra = '') { return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${up ? `<path d="M6 -4C22 -46 62 -72 108 -78C84 -58 66 -28 44 2Z" fill="#dfe5e4"/><path d="M108 -78C98 -70 90 -60 84 -50L96 -56Z" fill="${NIGHT}"/>` : `<path d="M10 -2C40 -26 88 -30 128 -14C92 -12 66 0 38 8Z" fill="#dfe5e4"/><path d="M128 -14C116 -14 106 -12 98 -9L110 -4Z" fill="${NIGHT}"/>`}<path d="M-58 4C-46 -14 -18 -18 12 -12C40 -8 66 0 88 2L70 9L84 16C58 18 30 20 4 18C-28 18 -46 16 -58 4Z" fill="${WHITE}"/>${up ? `<path d="M-8 -6C-30 -44 -70 -62 -118 -56C-92 -44 -66 -20 -30 6Z" fill="${WHITE}"/><path d="M-118 -56C-104 -54 -92 -48 -84 -40L-98 -44Z" fill="${NIGHT}"/>` : `<path d="M-6 -4C-40 -34 -92 -38 -134 -18C-96 -16 -66 -2 -30 8Z" fill="${WHITE}"/><path d="M-134 -18C-122 -19 -110 -17 -102 -13L-116 -10Z" fill="${NIGHT}"/>`}<path d="M-54 -1L-78 8L-54 9Z" fill="#e6a23a"/><circle cx="-43" cy="-2" r="3.200" fill="${NIGHT}"/>${extra}</g>`; }
const note = (x, y, r, c = '#5b8f6e', k = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M-24 -10Q-8 -17 8 -11T24 -12L24 11Q8 13 -6 9T-24 13Z" fill="${c}"/><circle cx="1" cy="0" r="5.500" fill="${WHITE}" opacity=".8"/></g>`;

/** Tarjei at the wheel: looking ahead, both hands busy, tie-less since 2019. */
function tarjei() {
  let s = L('M10 -6L16 66L8 108', 34, '#22343f') + L('M34 -4L48 62L52 108', 34, '#2c4350');
  s += D('M-12 6C-22 -44 -18 -92 6 -112C30 -120 58 -112 66 -92C72 -58 66 -22 60 8Q24 18 -12 6Z', '#e8e2d2') + D('M36 -114C56 -112 66 -100 68 -80C72 -50 66 -20 60 8Q48 12 40 12C54 -30 54 -76 36 -114Z', '#c4c3b7') + L('M-14 -10Q24 2 62 -8M-18 -36Q24 -24 66 -34M-16 -62Q24 -50 69 -60M-6 -88Q30 -78 66 -86', 6, '#29495c');
  s += L('M12 -90L-22 -54L-74 -62', 27, '#d3ccba') + `<circle cx="-80" cy="-63" r="13" fill="${SKIN}"/>`;
  s += D('M8 -104L36 -106L34 -124L12 -124Z', SKIN2) + `<g transform="translate(16 -148) rotate(-5)"><path d="M-22 -18C-20 -36 -4 -44 12 -42C30 -40 38 -24 34 -4C31 16 18 30 2 30C-14 30 -22 18 -24 4L-31 1L-23 -10Z" fill="${SKIN}"/><path d="M-22 8C-20 24 -12 32 4 32C20 30 32 16 34 -4L26 -6C22 8 12 14 0 12C-8 10 -16 8 -22 8Z" fill="#a9622f"/><path d="M-26 -18C-28 -40 -8 -54 14 -50C36 -48 44 -26 36 -2L26 -8C26 -18 22 -24 14 -26C2 -22 -14 -22 -26 -18Z" fill="#a9622f"/><path d="M-32 -23C-18 -30 4 -33 30 -28L30 -37C28 -54 8 -60 -8 -54C-20 -50 -28 -38 -32 -23Z" fill="#22343f"/><path d="M-32 -23C-44 -22 -50 -18 -52 -14C-38 -18 -20 -21 -4 -23Z" fill="${NIGHT}"/><circle cx="-12" cy="-7" r="3.200" fill="${NIGHT}"/><path d="M-18 -14l12 1" stroke="#7f451c" stroke-width="3.500" stroke-linecap="round"/><path d="M-17 14l11 -1" stroke="#7a2f1c" stroke-width="3" stroke-linecap="round"/></g>`; return s;
}
/** Ida in the stern, with the bag, enjoying it more than she should. */
function ida() {
  let s = L('M-4 -8L-22 56L-18 100', 32, '#1c2a33') + L('M20 -8L42 52L41 100', 32, NIGHT);
  s += L('M36 -94L84 -122L122 -168', 24, '#c79a1e');
  s += D('M-22 6C-26 -36 -24 -78 -6 -102C14 -112 38 -106 46 -88C50 -52 44 -22 40 4Q8 16 -22 6Z', '#eebc36') + D('M18 -108C36 -106 46 -96 48 -78C50 -50 44 -20 40 4Q30 9 20 9C36 -30 36 -72 18 -108Z', '#c79a1e') + L('M4 -100L0 6', 4, '#a97f14');
  s += D('M-4 -98L20 -98L18 -118L0 -118Z', SKIN2) + `<g transform="translate(8 -140) rotate(8)"><path d="M10 -40C40 -48 70 -38 104 -50C98 -34 84 -28 72 -26C88 -24 96 -18 102 -8C82 -14 58 -4 32 0Z" fill="#3a1f16"/><path d="M-22 -14C-20 -34 -4 -42 12 -38C28 -34 34 -18 30 0C27 18 14 28 0 28C-14 28 -22 14 -24 2L-30 -1L-23 -8Z" fill="${SKIN}"/><path d="M-22 -12C-26 -36 -6 -50 16 -46C36 -42 42 -20 34 4C30 10 28 8 26 2C26 -8 22 -20 10 -26C0 -18 -12 -14 -22 -12Z" fill="#3a1f16"/><path d="M-19 6Q-8 20 6 8Q-4 10 -19 6Z" fill="${WHITE}" stroke="#8a2f2a" stroke-width="2.500" stroke-linejoin="round"/><circle cx="-11" cy="-7" r="3" fill="${NIGHT}"/><path d="M-17 -15q6 -4 12 -1" stroke="#3a1f16" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="17" cy="4" r="3" fill="#e9b44c"/></g>`;
  // the bag of Måkebanken, open and forgotten about
  s += L('M-10 -90L-46 -44L-14 -22', 24, '#eebc36') + `<circle cx="-10" cy="-20" r="12" fill="${SKIN}"/><g transform="translate(134 -196) rotate(24)"><path d="M-50 -22C-40 -34 40 -34 50 -22C58 -6 58 20 48 32C34 42 -36 42 -48 32C-58 20 -58 -6 -50 -22Z" fill="#345a45"/><path d="M-50 12C-30 22 34 22 54 10C54 20 52 28 48 32C34 42 -36 42 -48 32C-52 26 -52 18 -50 12Z" fill="#24402f"/><path d="M-8 -30L46 -27L22 -10Z" fill="${NIGHT}"/><path d="M-24 -30C-18 -58 20 -58 24 -31" fill="none" stroke="#24402f" stroke-width="7"/></g>`; return s;
}
function boat() {
  let s = '';
  // far gunwale, inside, wheel stand
  s += D('M-318 -106C-190 -66 -60 -58 20 -58S230 -66 300 -96L292 -40L-280 -40Z', '#6a3413');
  s += `<g transform="translate(168 -128) scale(1.12)">${ida()}</g>`;
  s += D('M-212 -66L-204 -128Q-150 -142 -92 -136L-70 -60Z', WHITE) + D('M-116 -137L-92 -136L-70 -60L-98 -60Z', SHADE) + D('M-212 -128Q-150 -148 -84 -138L-84 -130Q-150 -139 -214 -119Z', '#8b4619') + `<circle cx="-172" cy="-98" r="12" fill="${GLASS}" stroke="#d2a14d" stroke-width="5"/><circle cx="-128" cy="-98" r="12" fill="${GLASS}" stroke="#d2a14d" stroke-width="5"/>` + L('M-92 -138L-66 -186L-6 -186', 5, '#d9e2e2') + D('M-92 -138L-66 -186L-14 -186L-40 -138Z', 'rgba(214,232,234,.55)');
  s += `<g transform="translate(20 -118) scale(1.16)">${tarjei()}</g>` + L('M-60 -134L-74 -166', 7, '#3a2010') + L('M-80 -206Q-96 -168 -66 -130', 8, '#5d3114');
  // hull: planks of oak
  s += D('M-324 -114C-196 -66 -62 -52 20 -52S230 -60 306 -100C306 -52 288 -4 250 34L-226 34C-276 4 -306 -46 -324 -114Z', WOOD) + D('M-324 -114C-196 -66 -62 -52 20 -52S230 -60 306 -100L305 -84C230 -46 110 -36 20 -36S-190 -50 -319 -96Z', FOAM) + D('M-319 -96C-190 -50 -70 -36 20 -36S230 -46 305 -84L303 -74C230 -36 110 -26 20 -26S-186 -40 -316 -85Z', RED);
  s += L('M-306 -60C-186 -20 -70 -8 20 -8S220 -16 297 -50M-290 -30C-180 6 -70 14 20 14S210 8 284 -18', 3.5, WOOD2) + D('M306 -100C306 -52 288 -4 250 34L214 34C262 -4 282 -46 286 -92Z', WOOD2) + D('M-334 -124L-318 -128C-300 -58 -270 0 -216 34L-238 34C-290 2 -320 -58 -334 -124Z', WOOD2) + D('M268 -84L306 -103L310 -92L272 -72Z', WOOD2);
  return s + D('M-262 -76l26 8 -3 13 -26 -8z', '#e9b44c') + L('M-300 -96C-330 -80 -340 -40 -322 -6', 4, '#efe9d8');
}
/** Water thrown up by the bow, and the white road behind the stern. */
const wake = () => D('M-250 36C-300 6 -352 -8 -420 -4C-382 6 -356 20 -340 38C-380 32 -424 38 -462 56C-392 54 -336 66 -290 78L420 92C520 96 640 100 760 96L760 22C600 40 420 40 262 14C120 52 -120 56 -250 36Z', FOAM) + D('M-330 44C-296 40 -250 50 -200 60S60 78 230 64S560 72 760 58L760 78C600 92 420 92 230 84S-120 88 -250 72Q-300 62 -330 44Z', LIGHT) + D('M-300 6C-330 -34 -374 -58 -426 -62C-398 -46 -384 -28 -376 -10C-350 -14 -324 -8 -300 6Z', FOAM) + `<g fill="${FOAM}"><circle cx="-446" cy="-34" r="7"/><circle cx="-470" cy="-4" r="5"/><circle cx="-410" cy="-88" r="6"/><circle cx="-486" cy="26" r="4"/><circle cx="-372" cy="-84" r="4"/><circle cx="360" cy="-10" r="8"/><circle cx="404" cy="-30" r="5"/><circle cx="452" cy="2" r="6"/></g>`;

export function poster({ crop = false } = {}) {
  const view = crop ? '470 40 440 860' : '0 0 1600 900'; let s = `<rect width="1600" height="900" fill="${SKY}"/>` + D('M0 0H1600V120C1300 150 1100 96 820 118S300 160 0 120Z', '#efb872') + `<circle cx="432" cy="196" r="92" fill="${SUN}"/>`;
  s += D('M880 214C930 190 990 200 1020 186C1070 164 1140 172 1172 192C1220 186 1270 196 1290 214ZM60 268C100 250 150 256 176 244C214 230 262 238 284 254C316 252 340 260 352 268ZM1330 128C1366 112 1410 118 1432 108C1470 94 1514 102 1534 116C1560 114 1582 120 1590 128Z', PALE) + town();
  // the harbour: deep towards us, with the sun lying on it
  s += D('M0 524H1600V900H0Z', SEA) + D('M0 640C260 622 470 660 760 650S1300 616 1600 640V900H0Z', SEA2) + D('M372 532h122v5h-122zM352 546h160v6h-160zM384 562h104v5h-104zM340 580h190v7h-190zM396 600h90v6h-90zM360 620h150v7h-150zM404 644h74v6h-74z', SUN);
  s += L('M560 560h90M690 552h60M820 566h120M980 552h70M1180 562h110M1360 554h80M1470 570h90M600 596h70M900 606h50M1290 602h90M1500 612h70M40 666h110M230 690h150M90 734h70M520 706h90M640 742h130M330 768h100M60 806h140M480 826h110M700 850h90M1380 842h130M1240 870h80', 5, LIGHT) + L('M250 850h110M880 880h120M1480 720h80', 5, '#3d8ba3');
  s += quay() + `<g transform="translate(1062 694) scale(1.02)">${wake()}</g><g transform="translate(1062 694) rotate(4.500) scale(1.02)">${boat()}</g><g transform="translate(1062 694) scale(1.02)">${D('M-262 14C-236 28 -200 22 -170 30S-60 44 40 40 210 32 262 14C230 52 80 66 -60 62S-240 58 -262 14Z', FOAM)}</g>`;
  // what flies: money, and those who want it
  s += note(1408, 420, 24) + note(1462, 372, -28, '#b8562f') + note(1506, 448, 46) + note(1560, 396, 10, '#4c7fa0', 0.9) + note(1448, 300, -14, '#4c7fa0', 0.8) + note(1540, 320, 34, '#5b8f6e', 0.75);
  s += gull(1330, 226, 0.92, -8, 1, note(-104, 14, 12, '#5b8f6e', 1)) + gull(884, 150, 0.5, 6, 0) + gull(766, 220, 0.34, -10, 1) + gull(236, 300, 0.4, 0, 0) + gull(1080, 92, 0.3, 4, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`;
}
