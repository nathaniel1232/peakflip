// The picture on the loading screen and behind the phone: a ski poster in flat ink, drawn by hand in code.
const SKY = '#ecbf5f', SUN = '#f9e8bb', SNOW = '#f6f7f5', ICE = '#c3d5e0', SHADE = '#6f97b7', DEEP = '#3c678c', WOOD = '#1d3a43', NIGHT = '#10171d', RED = '#d8232a', WINE = '#a2161d';
const P = (pts, fill) => `<path fill="${fill}" d="M${pts.map((p) => p.join(' ')).join('L')}Z"/>`, L = (d, w, c, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;

function range() {
  let s = P([[0, 392], [96, 330], [150, 352], [236, 268], [292, 312], [352, 286], [430, 372], [520, 330], [610, 402], [700, 356], [820, 420], [820, 640], [0, 640]], '#a9c2d2') + P([[236, 268], [292, 312], [276, 356], [318, 420], [240, 400], [250, 330]], '#7fa0b8') + P([[96, 330], [150, 352], [140, 402], [100, 392]], '#7fa0b8') + P([[520, 330], [610, 402], [560, 430], [524, 380]], '#7fa0b8');
  // the big one
  s += P([[380, 560], [520, 452], [596, 430], [690, 318], [742, 292], [812, 176], [862, 132], [900, 158], [948, 118], [1002, 196], [1068, 232], [1142, 332], [1226, 362], [1330, 470], [1440, 500], [1600, 590], [1600, 700], [380, 700]], SNOW);
  s += P([[862, 132], [900, 158], [948, 118], [1002, 196], [1068, 232], [1142, 332], [1226, 362], [1330, 470], [1440, 500], [1600, 590], [1600, 640], [1420, 588], [1300, 560], [1248, 476], [1150, 446], [1092, 372], [1030, 356], [1002, 288], [936, 262], [930, 208], [884, 214]], SHADE);
  s += P([[948, 118], [1002, 196], [1068, 232], [1142, 332], [1226, 362], [1330, 470], [1300, 484], [1206, 402], [1126, 380], [1058, 282], [990, 246], [958, 176]], DEEP);
  s += P([[812, 176], [838, 214], [820, 262], [856, 318], [826, 392], [868, 470], [806, 440], [780, 372], [800, 306], [772, 262]], SHADE) + P([[690, 318], [712, 356], [694, 398], [730, 452], [672, 432], [654, 384]], SHADE) + P([[900, 330], [930, 392], [912, 440], [968, 520], [900, 500], [878, 432]], ICE) + P([[596, 430], [622, 462], [604, 512], [560, 486]], ICE);
  return s;
}
/** A band of spruces, dark and simple. */
function trees(x0, x1, y0, y1, n, h) { let d = ''; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = x0 + (x1 - x0) * t + ((i * 37) % 11) - 5, y = y0 + (y1 - y0) * t + ((i * 53) % 13) - 6, k = h * (0.72 + ((i * 29) % 10) / 22), w = k * 0.24; d += `M${x} ${(y - k).toFixed(1)}l${w.toFixed(1)} ${(k * 0.62).toFixed(1)}h${(-w * 0.42).toFixed(1)}l${(w * 0.72).toFixed(1)} ${(k * 0.38).toFixed(1)}h${(-w * 2.6).toFixed(1)}l${(w * 0.72).toFixed(1)} ${(-k * 0.38).toFixed(1)}h${(-w * 0.42).toFixed(1)}z`; } return `<path fill="${WOOD}" d="${d}"/>`; }
function note(x, y, r, c, k = 1) { return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M-24 -10Q-8 -17 8 -11T24 -12L24 11Q8 13 -6 9T-24 13Z" fill="${c}"/><circle cx="1" cy="0" r="5.500" fill="${SNOW}" opacity=".75"/></g>`; }
function skier() {
  const T = NIGHT, T2 = '#283640', far = '#0a0f13'; let s = '';
  // far side: ski, leg, arm with the pole
  s += L('M212 74 L-196 196 Q-232 207 -246 190', 12, far) + L('M20 112 L-58 34 L40 -22', 50, far) + `<path d="M-4 104l52 -14 12 34 -58 18z" fill="${far}"/>`; s += L('M-66 -138 L-150 -112 L-206 -168', 34, WINE) + L('M-212 -196 L-128 70', 6, T) + `<circle cx="-209" cy="-172" r="20" fill="${T}"/><path d="M-146 52l30 -10" stroke="${T}" stroke-width="6" stroke-linecap="round"/>`;
  // scarf
  s += `<path d="M-84 -186C-20 -214 26 -196 74 -226S150 -262 196 -244L186 -216C146 -228 118 -210 82 -192S-10 -176 -72 -156Z" fill="${SNOW}"/><path d="M30 -211l14 26M104 -243l12 28" stroke="${RED}" stroke-width="11"/>`;
  // near leg and boot
  s += L('M4 150 L-96 62 L30 0', 58, T) + L('M-84 62 L26 6', 17, T2) + `<path d="M-30 138l58 -18 18 44 -72 24z" fill="${WINE}"/><path d="M-26 150l64 -20" stroke="${SNOW}" stroke-width="6"/>`;
  // jacket
  s += `<path d="M-22 26C22 44 70 26 72 -12C74 -66 22 -126 -26 -168C-52 -188 -104 -176 -112 -146C-118 -110 -84 -30 -22 26Z" fill="${RED}"/><path d="M-112 -146C-118 -110 -84 -30 -22 26C-8 32 6 34 18 33C-30 -20 -66 -92 -70 -178C-92 -176 -108 -164 -112 -146Z" fill="${WINE}"/>`;
  // head in a mask, looking out of the picture
  s += `<g transform="rotate(-9 -112 -216)"><path d="M-112 -270C-78 -270 -60 -246 -60 -214S-76 -160 -112 -160S-160 -182 -164 -214S-146 -270 -112 -270Z" fill="${T}"/><path d="M-156 -232C-138 -242 -92 -242 -76 -230C-72 -216 -80 -204 -92 -204C-104 -204 -108 -211 -117 -211S-130 -203 -142 -204C-154 -206 -160 -220 -156 -232Z" fill="#e9c3a0"/><circle cx="-139" cy="-221" r="6" fill="${T}"/><circle cx="-96" cy="-221" r="6" fill="${T}"/><path d="M-156 -234l30 5M-80 -232l-28 4" stroke="${T}" stroke-width="7" stroke-linecap="round"/></g>`;
  // the bag, open
  s += note(238, -250, 24, '#4a86b8', 1.1) + note(300, -196, -28, '#4c9468') + note(330, -282, 48, '#c9543f', 0.9) + note(392, -232, 12, '#4a86b8', 0.85) + note(268, -330, -12, '#4c9468', 0.95) + note(430, -322, -40, '#c9543f', 0.7) + note(372, -372, 30, '#4a86b8', 0.7) + note(486, -262, 20, '#4c9468', 0.66);
  s += `<g transform="translate(168 -128) rotate(-24)"><path d="M-86 -34C-70 -52 62 -54 84 -36C98 -14 98 26 84 44C60 58 -66 58 -86 42C-98 20 -98 -12 -86 -34Z" fill="#7a4a24"/><path d="M-86 10C-60 24 60 24 92 8C94 22 92 34 84 44C60 58 -66 58 -86 42C-92 32 -92 20 -86 10Z" fill="#5a3418"/><path d="M18 -48L74 -44L40 -24Z" fill="${NIGHT}"/><path d="M-40 -46C-34 -88 26 -88 32 -48" fill="none" stroke="#5a3418" stroke-width="10"/></g>`; s += note(214, -196, 64, '#4c9468', 0.95);
  // near arm holding it
  s += L('M-34 -124 L46 -92 L130 -166', 40, RED) + L('M-22 -108 L48 -78 L118 -136', 12, WINE) + `<circle cx="136" cy="-172" r="22" fill="${T}"/>`;
  // near ski over everything
  s += L('M196 122 L-222 226 Q-262 236 -278 214', 15, T) + L('M120 141 L-190 218', 4, RED); return s;
}
export function poster({ crop = false } = {}) {
  const view = crop ? '452 40 420 834' : '0 0 1600 900'; let s = `<rect width="1600" height="900" fill="${SKY}"/><circle cx="560" cy="246" r="118" fill="${SUN}"/>` + range();
  // cable car on its way up
  s += L('M330 604 L852 150', 2.500, NIGHT) + `<path d="M600 370v18" stroke="${NIGHT}" stroke-width="4"/><path d="M582 388h38v34h-38z" fill="${RED}"/><path d="M586 393h13v13h-13zM603 393h13v13h-13z" fill="${SNOW}"/>`;
  // valley: forest, lake, village
  s += P([[0, 520], [120, 498], [300, 528], [470, 560], [640, 604], [820, 640], [820, 760], [0, 760]], ICE) + trees(-10, 640, 556, 618, 46, 58) + P([[0, 604], [180, 592], [420, 604], [560, 634], [420, 662], [160, 668], [0, 660]], '#dbe7ee') + trees(470, 1060, 640, 676, 30, 64);
  s += `<g transform="translate(424 -62)"><path d="M92 606v-48l9 -26 9 26v48z" fill="#dfe8ed"/><path d="M92 606v-48l4 -12v60z" fill="${ICE}"/><path d="M97 545l4 -15 4 15z" fill="${NIGHT}"/><path d="M116 606v-26l20 -14 20 14v26zM166 606v-34h74v34zM250 606v-22l17 -12 17 12v22zM296 606v-34h52v34z" fill="#dfe8ed"/><path d="M116 606v-26l8 -5v31zM166 606v-34h12v34zM250 606v-22l7 -5v27zM296 606v-34h11v34z" fill="${ICE}"/><path d="M112 582l24 -18 24 18zM162 574l10 -12h62l10 12zM246 586l21 -16 21 16zM292 574l9 -11h42l9 11z" fill="${WINE}"/><path d="M184 580h7v8h-7zM198 580h7v8h-7zM212 580h7v8h-7zM226 580h7v8h-7zM312 580h7v8h-7zM324 580h7v8h-7zM336 580h7v8h-7zM184 593h7v8h-7zM198 593h7v8h-7zM212 593h7v8h-7zM226 593h7v8h-7z" fill="${NIGHT}"/></g>`;
  // the slope in front, where the title stands
  s += P([[0, 690], [240, 676], [520, 684], [820, 646], [1100, 560], [1360, 452], [1600, 330], [1600, 900], [0, 900]], SNOW) + `<path d="M1600 330L1360 452L1100 560L980 603C1130 590 1330 520 1600 440Z" fill="${ICE}"/>` + L('M1600 520C1420 610 1270 660 1120 700S830 762 700 772', 5, ICE) + L('M1600 548C1430 634 1290 684 1140 724S860 786 740 796', 5, ICE) + `<path d="M968 762C1100 744 1226 700 1318 640C1262 712 1120 764 968 762Z" fill="${ICE}"/>`;
  s += `<g transform="translate(1140 408) rotate(-7) scale(1.06)">${skier()}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`;
}
