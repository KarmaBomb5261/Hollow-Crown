// Icons for every weapon and spell, drawn as small SVG pictures that match their names.
// Weapons lie on the diagonal (grip bottom left, tip top right); spells sit on a round badge in their school's colour.
const S = 64, esc = s => s.replace(/"/g, '&quot;');
const STEEL = '#d8dde4', STEEL_D = '#8a929c', WOOD = '#8a5a32', WOOD_D = '#5a3a20', GOLD = '#d8a840', BRONZE = '#c88a3a', LEATHER = '#4a3020', OBS = '#1a1a22';
let clipN = 0;
const wrap = (body, bg = null) => { const id = 'ic' + (++clipN); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="100%" height="100%"><defs><clipPath id="${id}"><circle cx="32" cy="32" r="29.5"/></clipPath></defs>${bg ?? ''}<g clip-path="url(#${id})">${body}</g></svg>`; };
// draw along the diagonal: local x runs along the weapon (0 at the butt, 1 at the tip), y across it
const DIAG = 'transform="translate(10 54) rotate(-45) scale(1 1.45)"', LEN = 62;
const g = body => `<g ${DIAG} stroke="#1a1410" stroke-width="1.1" stroke-linejoin="round">${body}</g>`;
const P = (d, f) => `<path d="${d}" fill="${f}"/>`, C = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`, R = (x, y, w, h, f, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`;
const L = t => t * LEN;
// a blade from x0 to x1 (in 0..1) with half-width w at the base, curve c (bend upwards), tip style
function blade(x0, x1, w, c = 0, tip = 'point', f = STEEL) {
  const a = L(x0), b = L(x1), m = (a + b) / 2, k = c * (b - a) * 0.16;
  const tipD = tip === 'chisel' ? `L${b} ${-w + k} L${b} ${w * 0.3 + k}` : tip === 'flare' ? `L${b - 3} ${-w * 1.5 + k} L${b} ${-w * 0.2 + k} L${b - 1} ${w * 0.8 + k}` : tip === 'leaf' ? `Q${b - (b - a) * 0.2} ${-w * 1.6 + k} ${b} ${k}` : tip === 'clip' ? `L${b - 6} ${-w + k} L${b} ${w * 0.2 + k}` : `L${b} ${k}`;
  const back = tip === 'leaf' ? `Q${b - (b - a) * 0.2} ${w * 1.6 + k} ${a} ${w}` : `Q${m} ${w + k} ${a} ${w}`;
  return P(`M${a} ${-w} Q${m} ${-w + k} ${tip === 'leaf' ? `${b - (b - a) * 0.35} ${-w * 1.2 + k * 0.8}` : `${b - 4} ${-w + k}`} ${tipD} ${back} Z`, f) + `<path d="M${a + 2} 0 Q${m} ${k * 0.9} ${b - 6} ${k}" stroke="${STEEL_D}" stroke-width="0.8" fill="none"/>`;
}
const grip = (x0, x1, w = 2.2, f = LEATHER) => R(L(x0), -w, L(x1 - x0), w * 2, f, 1) + Array.from({ length: Math.max(1, Math.round((x1 - x0) * 12)) }, (_, i) => `<line x1="${L(x0) + 2 + i * 4}" y1="${-w}" x2="${L(x0) + 4 + i * 4}" y2="${w}" stroke="#2a1a10" stroke-width="0.6"/>`).join('');
const guard = (x, w, f = GOLD, kind = 'cross') => kind === 'disc' ? `<ellipse cx="${L(x)}" cy="0" rx="1.8" ry="${w}" fill="${f}"/>` : kind === 'angled' ? P(`M${L(x) - 1} ${-w} L${L(x) + 4} ${-w - 2} L${L(x) + 2} ${-w + 1} L${L(x) + 1} ${w - 1} L${L(x) + 4} ${w + 2} L${L(x) - 1} ${w} Z`, f) : R(L(x) - 1.5, -w, 3, w * 2, f, 1);
const pommel = (x, r = 2.6, f = GOLD) => C(L(x), 0, r, f);
const haft = (x0, x1, w = 1.7, f = WOOD) => R(L(x0), -w, L(x1 - x0), w * 2, f, 1);
// ---------- weapons ----------
const SWORDS = {
  sword: () => pommel(0.04) + grip(0.06, 0.24) + guard(0.25, 7) + blade(0.26, 0.98, 3),
  leaf: () => pommel(0.08) + grip(0.1, 0.28) + guard(0.29, 5, BRONZE) + blade(0.3, 0.9, 2.8, 0, 'leaf', '#e0c890'),
  kopis: () => P(`M${L(0.06)} -2 Q${L(0.12)} -6 ${L(0.2)} -2 L${L(0.24)} 2 L${L(0.06)} 2 Z`, BRONZE) + guard(0.25, 4, BRONZE) + blade(0.26, 0.92, 3.2, -0.9, 'point', '#dcd4c0'),
  gladius: () => pommel(0.12, 3.6, '#c8b090') + grip(0.15, 0.3) + R(L(0.3) - 2, -5, 4, 10, '#c8b090', 2) + blade(0.33, 0.85, 3.6, 0, 'clip'),
  longsword: () => pommel(0.02) + grip(0.04, 0.3) + guard(0.31, 8, STEEL_D) + blade(0.32, 0.99, 2.8),
  claymore: () => pommel(0.0, 3) + grip(0.02, 0.3) + guard(0.31, 9, STEEL_D, 'angled') + C(L(0.31), -9, 1.6, STEEL_D) + C(L(0.31), 9, 1.6, STEEL_D) + blade(0.33, 1.0, 3.2),
  latene: () => pommel(0.06, 2, BRONZE) + grip(0.08, 0.26, 2, BRONZE) + P(`M${L(0.26)} -5 Q${L(0.28)} 0 ${L(0.26)} 5 L${L(0.29)} 4 L${L(0.29)} -4 Z`, BRONZE) + blade(0.29, 0.97, 2.8, 0, 'chisel'),
  shashka: () => P(`M${L(0.04)} -1 Q${L(0.02)} -5 ${L(0.08)} -4 L${L(0.24)} -2 L${L(0.24)} 2 L${L(0.06)} 2 Z`, '#3a2a20') + blade(0.25, 0.97, 2.6, 0.8),
  khopesh: () => grip(0.08, 0.3, 2, BRONZE) + R(L(0.3), -1.5, L(0.22), 3, BRONZE) + P(`M${L(0.52)} -1 Q${L(0.75)} -14 ${L(0.95)} -4 Q${L(0.82)} -9 ${L(0.6)} 2 Z`, '#d8b060'),
  sapara: () => grip(0.08, 0.3, 2, BRONZE) + R(L(0.3), -1.5, L(0.3), 3, BRONZE) + P(`M${L(0.6)} -1 Q${L(0.85)} -12 ${L(0.98)} 2 Q${L(0.85)} -4 ${L(0.65)} 2 Z`, '#d8b060'),
  shamshir: () => pommel(0.05, 2.4, STEEL_D) + grip(0.06, 0.24) + guard(0.25, 6, GOLD) + blade(0.26, 0.98, 2.4, 1.8),
  katana: () => grip(0.02, 0.3, 2.2, '#20202a') + `<path d="M${L(0.04)} -2 L${L(0.28)} 2 M${L(0.04)} 2 L${L(0.28)} -2" stroke="#e0e0d0" stroke-width="0.7"/>` + guard(0.31, 5, '#3a3020', 'disc') + blade(0.32, 0.99, 2.3, 0.45, 'point'),
  jian: () => pommel(0.06, 2.2, GOLD) + grip(0.07, 0.26, 1.8, '#5a1a1a') + guard(0.27, 4.5, GOLD) + blade(0.28, 0.99, 2.0) + P(`M${L(0.04)} 0 L${L(0.0)} 4 L${L(-0.02)} 8`, 'none').replace('fill="none"', 'fill="none" stroke="#c03030" stroke-width="1.6"'),
  dao: () => pommel(0.05, 2, GOLD) + grip(0.06, 0.26, 2, '#5a1a1a') + guard(0.27, 5, GOLD, 'disc') + blade(0.28, 0.96, 3.6, 1.0, 'clip'),
  talwar: () => C(L(0.03), 0, 4, GOLD) + grip(0.05, 0.24, 2.2, GOLD) + guard(0.25, 6, GOLD) + blade(0.26, 0.97, 2.6, 1.2),
  khanda: () => P(`M${L(0.0)} 0 L${L(0.04)} -5 L${L(0.04)} 5 Z`, GOLD) + grip(0.05, 0.24, 2.2, GOLD) + R(L(0.24), -6, 3, 12, GOLD, 1) + blade(0.26, 0.97, 3.6, 0, 'flare'),
  macuahuitl: () => grip(0.04, 0.28, 2.2, WOOD_D) + R(L(0.28), -5, L(0.68), 10, WOOD, 3) + Array.from({ length: 9 }, (_, i) => P(`M${L(0.3 + i * 0.075)} -5 L${L(0.33 + i * 0.075)} -8.5 L${L(0.36 + i * 0.075)} -5 Z M${L(0.3 + i * 0.075)} 5 L${L(0.33 + i * 0.075)} 8.5 L${L(0.36 + i * 0.075)} 5 Z`, OBS)).join(''),
};
const DAGGERS = {
  dagger: () => pommel(0.24) + grip(0.26, 0.42) + guard(0.43, 5) + blade(0.44, 0.86, 2.6),
  seax: () => grip(0.2, 0.42, 2.2, WOOD) + P(`M${L(0.42)} -3 L${L(0.72)} -3 L${L(0.9)} 1.5 L${L(0.42)} 3 Z`, STEEL),
  sgian: () => C(L(0.33), 0, 3.4, '#6aa0d0') + grip(0.35, 0.52, 2.4, '#20202a') + blade(0.53, 0.82, 2.2),
  khanjar: () => R(L(0.18), -2.6, L(0.22), 5.2, '#e8e0d0', 2) + guard(0.41, 4, GOLD) + P(`M${L(0.42)} -3 Q${L(0.7)} -4 ${L(0.82)} -12 Q${L(0.72)} -2 ${L(0.42)} 3 Z`, STEEL),
  tanto: () => grip(0.22, 0.45, 2.2, '#20202a') + guard(0.46, 3, '#3a3020', 'disc') + blade(0.47, 0.84, 2.2, 0.2, 'clip'),
  katar: () => P(`M${L(0.25)} -7 L${L(0.42)} -5 L${L(0.42)} 5 L${L(0.25)} 7 L${L(0.27)} 5 L${L(0.4)} 3.6 L${L(0.4)} -3.6 L${L(0.27)} -5 Z`, GOLD) + R(L(0.3), -4, 2.5, 8, GOLD) + R(L(0.35), -4, 2.5, 8, GOLD) + P(`M${L(0.42)} -4 L${L(0.88)} 0 L${L(0.42)} 4 Z`, STEEL),
  chakram: () => `<circle cx="${L(0.5)}" cy="0" r="15" fill="none" stroke="${STEEL}" stroke-width="5"/><circle cx="${L(0.5)}" cy="0" r="15" fill="none" stroke="#1a1410" stroke-width="0.8"/><circle cx="${L(0.5)}" cy="0" r="12" fill="none" stroke="${GOLD}" stroke-width="1.2"/>`,
  tecpatl: () => grip(0.2, 0.44, 2.4, WOOD) + P(`M${L(0.44)} -5 Q${L(0.66)} -6 ${L(0.84)} 0 Q${L(0.66)} 6 ${L(0.44)} 5 Z`, '#c8b8a0') + `<path d="M${L(0.48)} -3 L${L(0.52)} 3 M${L(0.56)} -4 L${L(0.6)} 4 M${L(0.65)} -3 L${L(0.69)} 3" stroke="#8a7a60" stroke-width="0.8"/>`,
};
const AXES = {
  axe: () => haft(0.04, 0.92) + P(`M${L(0.72)} -1.7 L${L(0.66)} -11 Q${L(0.76)} -14 ${L(0.86)} -11 L${L(0.84)} -1.7 Z`, STEEL),
  labrys: () => haft(0.04, 0.95, 1.7, BRONZE) + P(`M${L(0.78)} 0 L${L(0.66)} -13 Q${L(0.78)} -9 ${L(0.9)} -13 Z M${L(0.78)} 0 L${L(0.66)} 13 Q${L(0.78)} 9 ${L(0.9)} 13 Z`, '#e0c070'),
  bearded: () => haft(0.04, 0.9) + P(`M${L(0.8)} -1.7 L${L(0.8)} -4 Q${L(0.72)} -6 ${L(0.62)} -15 L${L(0.7)} -15 Q${L(0.82)} -12 ${L(0.88)} -4 L${L(0.88)} -1.7 Z`, STEEL),
  daneaxe: () => haft(0.0, 0.94, 1.6) + P(`M${L(0.8)} -1.6 L${L(0.66)} -14 Q${L(0.82)} -20 ${L(0.98)} -13 L${L(0.88)} -1.6 Z`, STEEL),
  bardiche: () => haft(0.0, 0.8, 1.6) + P(`M${L(0.62)} -1.6 L${L(0.62)} -8 Q${L(0.82)} -12 ${L(1.0)} -6 L${L(0.8)} -1.6 Z`, STEEL),
  epsilon: () => haft(0.04, 0.84, 1.7, WOOD) + P(`M${L(0.74)} -1.7 L${L(0.62)} -6 Q${L(0.72)} -15 ${L(0.84)} -6 L${L(0.84)} -1.7 Z`, BRONZE) + C(L(0.66), -4, 1.5, OBS) + C(L(0.8), -4, 1.5, OBS),
  tabarzin: () => haft(0.04, 0.92, 1.5, WOOD_D) + P(`M${L(0.8)} -1.5 Q${L(0.7)} -6 ${L(0.72)} -13 Q${L(0.82)} -10 ${L(0.88)} -2 Z`, STEEL) + P(`M${L(0.82)} 1.5 L${L(0.84)} 6 L${L(0.86)} 1.5 Z`, STEEL),
};
const MACES = {
  mace: () => grip(0.04, 0.3) + haft(0.3, 0.76, 1.7, STEEL_D) + C(L(0.84), 0, 7, STEEL) + Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return C(L(0.84) + Math.cos(a) * 6, Math.sin(a) * 6, 2, STEEL_D); }).join(''),
  morningstar: () => grip(0.04, 0.3) + haft(0.3, 0.76, 1.7, WOOD) + Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2, x = L(0.84), r = 6.5; return P(`M${x + Math.cos(a - 0.25) * r} ${Math.sin(a - 0.25) * r} L${x + Math.cos(a) * (r + 5)} ${Math.sin(a) * (r + 5)} L${x + Math.cos(a + 0.25) * r} ${Math.sin(a + 0.25) * r} Z`, STEEL_D); }).join('') + C(L(0.84), 0, 6.5, STEEL),
  flanged: () => grip(0.04, 0.3) + haft(0.3, 0.72, 1.7, STEEL_D) + Array.from({ length: 6 }, (_, i) => R(L(0.72), -8 + i * 3.1, L(0.2), 1.8, STEEL, 0.6)).join('') + C(L(0.94), 0, 2.4, STEEL),
  flail: () => grip(0.04, 0.36, 2.2, WOOD) + Array.from({ length: 6 }, (_, i) => `<ellipse cx="${L(0.4 + i * 0.05)}" cy="${-i * 1.6}" rx="2" ry="1.2" fill="none" stroke="${STEEL_D}" stroke-width="1"/>`).join('') + C(L(0.8), -11, 6, STEEL) + Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return C(L(0.8) + Math.cos(a) * 6, -11 + Math.sin(a) * 6, 1.4, STEEL_D); }).join(''),
  was: () => P(`M${L(0.02)} -4 L${L(0.06)} 0 L${L(0.02)} 4 L${L(0.08)} 1.5 L${L(0.08)} -1.5 Z`, GOLD) + haft(0.06, 0.88, 1.6, '#2a2a3a') + P(`M${L(0.86)} -1.6 L${L(0.92)} -6 L${L(0.99)} -5 L${L(0.94)} -2 L${L(0.92)} 1.6 Z`, GOLD),
  pearmace: () => grip(0.04, 0.3, 2, BRONZE) + haft(0.3, 0.7, 1.6, WOOD) + P(`M${L(0.7)} -3 Q${L(0.82)} -9 ${L(0.94)} -4 Q${L(0.98)} 0 ${L(0.94)} 4 Q${L(0.82)} 9 ${L(0.7)} 3 Z`, '#c8c0b0'),
  gurz: () => grip(0.04, 0.3, 2, STEEL_D) + haft(0.3, 0.74, 1.6, STEEL_D) + `<ellipse cx="${L(0.84)}" cy="0" rx="7" ry="6" fill="${STEEL}"/>` + P(`M${L(0.86)} -6 Q${L(0.8)} -12 ${L(0.74)} -13 M${L(0.86)} 6 Q${L(0.8)} 12 ${L(0.74)} 13`, 'none').replace('fill="none"', 'fill="none" stroke="#e8e0d0" stroke-width="2"'),
  kanabo: () => grip(0.04, 0.3, 2.2, '#20202a') + P(`M${L(0.3)} -2.4 L${L(0.98)} -5 L${L(0.98)} 5 L${L(0.3)} 2.4 Z`, '#3a2a20') + Array.from({ length: 12 }, (_, i) => C(L(0.38 + (i >> 1) * 0.1), (i % 2 ? 1 : -1) * (2.4 + (i >> 1) * 0.35), 1.1, STEEL)).join(''),
  gada: () => grip(0.04, 0.3, 2, GOLD) + haft(0.3, 0.72, 1.6, GOLD) + C(L(0.84), 0, 9, GOLD) + `<path d="M${L(0.84) - 9} 0 L${L(0.84) + 9} 0 M${L(0.84)} -9 L${L(0.84)} 9" stroke="#8a6020" stroke-width="0.8"/>` + P(`M${L(0.96)} -2 L${L(1.02)} 0 L${L(0.96)} 2 Z`, GOLD),
};
const SPEARS = {
  spear: () => haft(0.0, 0.8) + P(`M${L(0.8)} -3 L${L(0.98)} 0 L${L(0.8)} 3 Z`, STEEL),
  dory: () => P(`M${L(0.0)} -1.8 L${L(0.06)} -1.8 L${L(0.06)} 1.8 L${L(0.0)} 1.8 Z`, BRONZE) + haft(0.06, 0.8) + P(`M${L(0.8)} -1.5 Q${L(0.88)} -5 ${L(0.99)} 0 Q${L(0.88)} 5 ${L(0.8)} 1.5 Z`, '#e0c890'),
  pilum: () => haft(0.0, 0.6) + R(L(0.6), -2.5, 3, 5, STEEL_D, 1) + R(L(0.62), -0.8, L(0.3), 1.6, STEEL) + P(`M${L(0.92)} -2 L${L(0.99)} 0 L${L(0.92)} 2 Z`, STEEL),
  atgeir: () => haft(0.0, 0.7) + P(`M${L(0.68)} -2 L${L(0.7)} -5 L${L(0.74)} -3 L${L(0.99)} 0 L${L(0.74)} 3 L${L(0.68)} 2 Z`, STEEL),
  leafspear: () => haft(0.0, 0.78) + P(`M${L(0.76)} -1.5 Q${L(0.86)} -6 ${L(0.99)} 0 Q${L(0.86)} 6 ${L(0.76)} 1.5 Z`, STEEL),
  spearhead: () => haft(0.0, 0.8, 1.6, WOOD_D) + P(`M${L(0.78)} -2 L${L(0.84)} -4.5 L${L(0.99)} 0 L${L(0.84)} 4.5 L${L(0.78)} 2 Z`, BRONZE),
  naginata: () => haft(0.0, 0.66, 1.6, '#3a2a20') + guard(0.66, 3.5, '#3a3020', 'disc') + blade(0.67, 0.99, 2.6, 1.0),
  guandao: () => haft(0.0, 0.62, 1.7, '#5a1a1a') + P(`M${L(0.62)} -2 L${L(0.62)} 4 Q${L(0.8)} 6 ${L(0.99)} -6 Q${L(0.9)} -4 ${L(0.82)} -2 L${L(0.78)} -5 L${L(0.74)} -2 Z`, STEEL) + C(L(0.7), 1, 1.4, GOLD),
  qiang: () => haft(0.0, 0.8, 1.5) + P(`M${L(0.8)} -2.4 L${L(0.99)} 0 L${L(0.8)} 2.4 Z`, STEEL) + P(`M${L(0.78)} -1 Q${L(0.7)} -8 ${L(0.64)} -6 Q${L(0.7)} 0 ${L(0.64)} 6 Q${L(0.7)} 8 ${L(0.78)} 1 Z`, '#c02020'),
  tepoz: () => haft(0.0, 0.66, 1.7, WOOD) + P(`M${L(0.66)} -3 L${L(0.99)} -4 L${L(0.99)} 4 L${L(0.66)} 3 Z`, WOOD_D) + Array.from({ length: 6 }, (_, i) => P(`M${L(0.68 + i * 0.05)} -3.4 L${L(0.7 + i * 0.05)} -6.5 L${L(0.72 + i * 0.05)} -3.6 Z M${L(0.68 + i * 0.05)} 3.4 L${L(0.7 + i * 0.05)} 6.5 L${L(0.72 + i * 0.05)} 3.6 Z`, OBS)).join(''),
};
const gem = (x, y, c) => C(x, y, 2.6, c) + C(x - 0.8, y - 0.8, 0.9, 'rgba(255,255,255,.7)');
const STAVES = {
  staff: () => haft(0.0, 0.8, 1.6, WOOD) + `<circle cx="${L(0.88)}" cy="0" r="5" fill="none" stroke="${GOLD}" stroke-width="1.6"/>` + gem(L(0.88), 0, '#7ad0ff'),
  kerykeion: () => haft(0.0, 0.82, 1.4, WOOD) + P(`M${L(0.5)} 0 Q${L(0.58)} -5 ${L(0.66)} 0 T${L(0.82)} 0`, 'none').replace('fill="none"', `fill="none" stroke="${GOLD}" stroke-width="1.4"`) + P(`M${L(0.5)} 0 Q${L(0.58)} 5 ${L(0.66)} 0 T${L(0.82)} 0`, 'none').replace('fill="none"', `fill="none" stroke="${GOLD}" stroke-width="1.4"`) + P(`M${L(0.84)} 0 L${L(0.78)} -9 L${L(0.9)} -3 Z M${L(0.84)} 0 L${L(0.78)} 9 L${L(0.9)} 3 Z`, '#f0e0b0') + gem(L(0.92), 0, '#d0a0ff'),
  lituus: () => haft(0.0, 0.74, 1.6, WOOD_D) + `<path d="M${L(0.74)} 0 Q${L(0.98)} 0 ${L(0.96)} -9 Q${L(0.92)} -14 ${L(0.86)} -9 Q${L(0.84)} -5 ${L(0.9)} -5" fill="none" stroke="${GOLD}" stroke-width="2.6" stroke-linecap="round"/>` + gem(L(0.88), -7, '#a0ffd8'),
  seidstafr: () => haft(0.0, 0.78, 1.2, '#5a5a62') + Array.from({ length: 4 }, (_, i) => `<path d="M${L(0.76)} 0 Q${L(0.86)} ${-8 + i * 5.3} ${L(0.96)} 0" fill="none" stroke="#7a7a84" stroke-width="1"/>`).join('') + C(L(0.98), 0, 2.4, '#5a5a62') + gem(L(0.86), 0, '#b0c8ff'),
  druidrod: () => `<path d="M${L(0)} 0 Q${L(0.3)} 3 ${L(0.5)} -1 T${L(0.86)} 0" fill="none" stroke="${WOOD}" stroke-width="3.4" stroke-linecap="round"/>` + Array.from({ length: 6 }, (_, i) => C(L(0.8 + (i % 3) * 0.05), (i < 3 ? -4 : 4), 1.8, '#eef0d8')).join('') + P(`M${L(0.78)} -1 L${L(0.86)} -7 L${L(0.9)} -2 Z M${L(0.8)} 1 L${L(0.88)} 7 L${L(0.92)} 2 Z`, '#5a8a3a') + gem(L(0.92), 0, '#9aff9a'),
  posokh: () => haft(0.0, 0.78, 1.7, WOOD) + [0.55, 0.6, 0.65].map(x => R(L(x), -2.4, 1.6, 4.8, '#9a9080', 0.5)).join('') + R(L(0.78), -3.5, L(0.1), 7, WOOD_D, 2) + C(L(0.93), 0, 4, WOOD_D) + gem(L(0.97), 0, '#9ad0ff'),
  heka: () => haft(0.0, 0.76, 1.5, '#2a2a3a') + `<path d="M${L(0.76)} 0 Q${L(0.86)} -8 ${L(0.94)} -3" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/>` + `<ellipse cx="${L(0.96)}" cy="-2" rx="3.4" ry="2.2" fill="${GOLD}"/>` + C(L(0.97), -2.6, 0.7, '#1a1410') + gem(L(0.8), 2, '#ffd070'),
  gidru: () => haft(0.0, 0.86, 1.6, '#c8b070') + Array.from({ length: 6 }, (_, i) => R(L(0.08 + i * 0.13), -2, 1, 4, '#8a7040')).join('') + R(L(0.84), -4, L(0.1), 8, '#b08a60', 1) + gem(L(0.97), 0, '#ffe0a0'),
  asa: () => haft(0.0, 0.8, 1.6, WOOD) + `<ellipse cx="${L(0.86)}" cy="0" rx="6" ry="4.5" fill="${BRONZE}"/>` + P(`M${L(0.91)} -2 L${L(1.0)} 0 L${L(0.91)} 2 Z`, BRONZE) + gem(L(0.86), 0, '#ff8a40'),
  shakujo: () => haft(0.0, 0.78, 1.5, WOOD_D) + `<ellipse cx="${L(0.88)}" cy="0" rx="8" ry="6" fill="none" stroke="${BRONZE}" stroke-width="1.6"/>` + Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return `<circle cx="${L(0.88) + Math.cos(a) * 8}" cy="${Math.sin(a) * 6}" r="1.8" fill="none" stroke="${GOLD}" stroke-width="1"/>`; }).join('') + gem(L(0.88), 0, '#fff0b0'),
  ruyi: () => `<path d="M${L(0)} 0 Q${L(0.45)} 4 ${L(0.8)} 0" fill="none" stroke="#5aa878" stroke-width="3.2" stroke-linecap="round"/>` + P(`M${L(0.78)} -1 Q${L(0.86)} -9 ${L(0.96)} -4 Q${L(1.0)} 2 ${L(0.88)} 4 Q${L(0.8)} 4 ${L(0.78)} 1 Z`, '#6ac090') + gem(L(0.88), -1, '#a0ffe0'),
  danda: () => haft(0.0, 0.88, 1.6, '#d8c080') + Array.from({ length: 6 }, (_, i) => R(L(0.06 + i * 0.14), -2, 1.2, 4, '#9a8040')).join('') + P(`M${L(0.86)} -4 L${L(1.0)} 0 L${L(0.86)} 4 Z`, '#e08a20') + gem(L(0.8), 0, '#ffd090'),
  xiuhcoatl: () => haft(0.0, 0.8, 1.5, WOOD_D) + `<path d="M${L(0.45)} 0 Q${L(0.52)} -4 ${L(0.59)} 0 T${L(0.73)} 0 T${L(0.86)} 0" fill="none" stroke="#30b0a8" stroke-width="2"/>` + `<ellipse cx="${L(0.9)}" cy="0" rx="4" ry="3" fill="#30b0a8"/>` + P(`M${L(0.92)} -2 L${L(0.98)} -8 L${L(0.95)} -1 Z M${L(0.93)} 2 L${L(1.0)} 6 L${L(0.95)} 1 Z`, '#d02020') + gem(L(0.7), 0, '#ff5030'),
};
const bowBody = (curve, f = WOOD) => `<path d="${curve}" fill="none" stroke="${f}" stroke-width="3.2" stroke-linecap="round"/>`;
const BOWS = { // bows stand upright: drawn in screen space
  bow: () => bowBody('M20 6 Q44 32 20 58') + '<path d="M20 6 L20 58" stroke="#e8e0d0" stroke-width="0.9"/>' + '<path d="M14 32 L56 32 M52 29 L57 32 L52 35" stroke="#c8b090" stroke-width="1.6" fill="none"/>',
  recurve: () => bowBody('M14 6 Q22 10 26 16 Q36 32 26 48 Q22 54 14 58', '#3a2a1a') + '<path d="M14 6 L14 58" stroke="#e8e0d0" stroke-width="0.9"/>' + `<rect x="27" y="28" width="5" height="8" rx="1" fill="${GOLD}"/>`,
  angular: () => bowBody('M16 6 L34 32 L16 58', WOOD_D) + '<path d="M16 6 L16 58" stroke="#e8e0d0" stroke-width="0.9"/>' + `<rect x="31" y="29" width="5" height="6" rx="1" fill="${BRONZE}"/>`,
  yumi: () => bowBody('M18 2 Q36 18 30 40 Q28 54 20 62', '#20202a') + '<path d="M18 2 L20 62" stroke="#e8e0d0" stroke-width="0.9"/>' + '<rect x="27" y="40" width="5" height="7" rx="1" fill="#c02020"/>',
  atlatl: () => g(R(L(0.05), -2, L(0.5), 4, WOOD, 1.5) + C(L(0.08), 3, 2.2, LEATHER) + P(`M${L(0.55)} -2 L${L(0.6)} -5 L${L(0.58)} 0 Z`, WOOD_D) + `<line x1="${L(0.12)}" y1="-6" x2="${L(1.0)}" y2="-6" stroke="#c8b090" stroke-width="1.6"/>` + P(`M${L(0.94)} -8.5 L${L(1.02)} -6 L${L(0.94)} -3.5 Z`, OBS) + P(`M${L(0.12)} -6 L${L(0.07)} -9 M${L(0.12)} -6 L${L(0.07)} -3`, 'none').replace('fill="none"', 'fill="none" stroke="#3a9a5a" stroke-width="1.4"')),
};
const WBG = `<defs><radialGradient id="wbg" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#5a5048"/><stop offset="1" stop-color="#1e1a16"/></radialGradient></defs><circle cx="32" cy="32" r="30" fill="url(#wbg)" stroke="#1a1410" stroke-width="1.5"/><circle cx="32" cy="32" r="27" fill="none" stroke="rgba(255,230,180,.25)" stroke-width="1"/>`;
const FISTS = () => '<path d="M20 40 Q18 24 28 22 L44 22 Q50 22 50 30 L50 42 Q50 50 40 50 L28 50 Q20 50 20 40 Z" fill="#d8a888" stroke="#1a1410" stroke-width="1.2"/><path d="M28 22 L28 32 M35 22 L35 32 M42 22 L42 32" stroke="#8a5a40" stroke-width="1"/>';
export function weaponIconSVG(base, model) {
  const fam = { sword: SWORDS, dagger: DAGGERS, axe: AXES, mace: MACES, spear: SPEARS, bow: BOWS, staff: STAVES }[base];
  if (base === 'fists' || !fam) return wrap(FISTS(), WBG);
  const f = (model && fam[model]) || fam[base];
  const body = f(), raw = base === 'bow' || body.startsWith('<g');
  return wrap(raw ? body : g(body), WBG);
}
// ---------- spells ----------
const SCHOOL = { elem: ['#e06020', '#5a1a08'], blood: ['#c01830', '#3a0610'], rune: ['#c0a040', '#3a2a08'], resto: ['#f0d870', '#5a4a10'], ward: ['#70b0e0', '#10304a'], conj: ['#9a70d0', '#24103a'], illusion: ['#c060c0', '#3a0a3a'], myst: ['#60d0c0', '#08343a'] };
const badge = (sk, tint) => { const [a, b] = SCHOOL[sk] ?? ['#888', '#222'], id = 'g' + sk + (tint || '').replace('#', ''); return `<defs><radialGradient id="${id}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="${tint || a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><circle cx="32" cy="32" r="30" fill="url(#${id})" stroke="#1a1410" stroke-width="1.5"/><circle cx="32" cy="32" r="27" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="1"/>`; };
const st = (c, w = 2) => `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const flame = (x, y, s = 1, c1 = '#ffd040', c2 = '#ff5010') => `<path d="M${x} ${y + 12 * s} Q${x - 10 * s} ${y + 4 * s} ${x - 3 * s} ${y - 8 * s} Q${x - 1 * s} ${y - 2 * s} ${x + 2 * s} ${y - 3 * s} Q${x + 1 * s} ${y - 10 * s} ${x + 6 * s} ${y - 14 * s} Q${x + 4 * s} ${y - 4 * s} ${x + 9 * s} ${y + 2 * s} Q${x + 10 * s} ${y + 10 * s} ${x} ${y + 12 * s} Z" fill="${c2}"/><path d="M${x} ${y + 10 * s} Q${x - 5 * s} ${y + 5 * s} ${x - 1 * s} ${y - 2 * s} Q${x + 2 * s} ${y + 2 * s} ${x + 4 * s} ${y} Q${x + 6 * s} ${y + 7 * s} ${x} ${y + 10 * s} Z" fill="${c1}"/>`;
const bolt = (pts, c = '#fff8a0', w = 3) => `<path d="M${pts}" fill="none" ${st(c, w)}/><path d="M${pts}" fill="none" ${st('#ffffff', w * 0.35)}/>`;
const crystal = (x, y, s = 1, c = '#d8f4ff') => `<path d="M${x} ${y - 14 * s} L${x + 6 * s} ${y - 2 * s} L${x} ${y + 14 * s} L${x - 6 * s} ${y - 2 * s} Z" fill="${c}" stroke="#4a8ab0" stroke-width="1"/><path d="M${x} ${y - 14 * s} L${x} ${y + 14 * s} M${x - 6 * s} ${y - 2 * s} L${x + 6 * s} ${y - 2 * s}" stroke="#8ac8e8" stroke-width="0.8"/>`;
const drop = (x, y, s = 1, c = '#d01020') => `<path d="M${x} ${y - 11 * s} Q${x + 9 * s} ${y + 1 * s} ${x + 7 * s} ${y + 6 * s} Q${x} ${y + 13 * s} ${x - 7 * s} ${y + 6 * s} Q${x - 9 * s} ${y + 1 * s} ${x} ${y - 11 * s} Z" fill="${c}" stroke="#3a0408" stroke-width="1"/><ellipse cx="${x - 3 * s}" cy="${y + 2 * s}" rx="${1.6 * s}" ry="${3 * s}" fill="rgba(255,255,255,.45)"/>`;
const skull = (x, y, s = 1, c = '#ece4d0') => `<path d="M${x - 11 * s} ${y} Q${x - 12 * s} ${y - 14 * s} ${x} ${y - 14 * s} Q${x + 12 * s} ${y - 14 * s} ${x + 11 * s} ${y} Q${x + 10 * s} ${y + 4 * s} ${x + 6 * s} ${y + 5 * s} L${x + 6 * s} ${y + 10 * s} L${x - 6 * s} ${y + 10 * s} L${x - 6 * s} ${y + 5 * s} Q${x - 10 * s} ${y + 4 * s} ${x - 11 * s} ${y} Z" fill="${c}" stroke="#1a1410" stroke-width="1"/><ellipse cx="${x - 4.5 * s}" cy="${y - 2 * s}" rx="${3.2 * s}" ry="${3.6 * s}" fill="#1a1410"/><ellipse cx="${x + 4.5 * s}" cy="${y - 2 * s}" rx="${3.2 * s}" ry="${3.6 * s}" fill="#1a1410"/><path d="M${x} ${y + 1 * s} L${x - 1.5 * s} ${y + 4 * s} L${x + 1.5 * s} ${y + 4 * s} Z" fill="#1a1410"/><path d="M${x - 3 * s} ${y + 6 * s} L${x - 3 * s} ${y + 10 * s} M${x} ${y + 6 * s} L${x} ${y + 10 * s} M${x + 3 * s} ${y + 6 * s} L${x + 3 * s} ${y + 10 * s}" stroke="#1a1410" stroke-width="0.8"/>`;
const shield = (x, y, s = 1, c = '#9ad0f0', rim = '#e8f4ff') => `<path d="M${x} ${y - 15 * s} L${x + 12 * s} ${y - 10 * s} Q${x + 12 * s} ${y + 6 * s} ${x} ${y + 15 * s} Q${x - 12 * s} ${y + 6 * s} ${x - 12 * s} ${y - 10 * s} Z" fill="${c}" stroke="${rim}" stroke-width="2"/>`;
const runeRing = (c = '#f0d070') => `<circle cx="32" cy="32" r="19" fill="none" ${st(c, 1.6)}/><circle cx="32" cy="32" r="15" fill="none" ${st(c, 0.8)}/>` + Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2, x = 32 + Math.cos(a) * 17, y = 32 + Math.sin(a) * 17; return `<path d="M${x - 1.5} ${y - 1.5} L${x + 1.5} ${y + 1.5} M${x + 1.5} ${y - 1.5} L${x} ${y}" ${st(c, 0.9)}/>`; }).join('');
const eye = (c = '#a0fff0') => `<path d="M10 32 Q32 12 54 32 Q32 52 10 32 Z" fill="#0a2a2a" ${st(c, 2)}/><circle cx="32" cy="32" r="8" fill="${c}"/><circle cx="32" cy="32" r="3.5" fill="#06201f"/><circle cx="29.5" cy="29.5" r="1.6" fill="#fff"/>`;
const wisp = (x, y, c = '#c0fff0') => `<path d="M${x} ${y - 10} Q${x + 8} ${y - 6} ${x + 6} ${y + 2} Q${x + 4} ${y + 8} ${x + 9} ${y + 14} Q${x - 2} ${y + 10} ${x - 5} ${y + 3} Q${x - 8} ${y - 5} ${x} ${y - 10} Z" fill="${c}" opacity="0.9"/><circle cx="${x - 1}" cy="${y - 3}" r="1.3" fill="#06201f"/><circle cx="${x + 3}" cy="${y - 3}" r="1.3" fill="#06201f"/>`;
const plus = (x, y, s, c) => `<path d="M${x - 4 * s} ${y - 12 * s} h${8 * s} v${8 * s} h${8 * s} v${8 * s} h${-8 * s} v${8 * s} h${-8 * s} v${-8 * s} h${-8 * s} v${-8 * s} h${8 * s} Z" fill="${c}" stroke="#5a4a10" stroke-width="1"/>`;
const SPELL_ART = {
  'Fire Bolt': () => `<path d="M10 54 L30 34" ${st('#ff8030', 5)} opacity="0.7"/>` + flame(38, 24, 1.05) ,
  'Frost Shard': () => crystal(32, 32, 1.2) + crystal(20, 40, 0.55) + crystal(44, 42, 0.5),
  'Lightning': () => bolt('36 6 22 30 32 32 18 58 44 26 33 25 44 6', '#fff070', 3.2),
  'Crimson Lance': () => `<path d="M10 54 L46 18" ${st('#7a0814', 4)}/><path d="M40 16 L54 10 L48 24 Z" fill="#ff3040" stroke="#3a0408" stroke-width="1"/>` + drop(18, 50, 0.4),
  'Blood Pact': () => `<path d="M12 40 Q20 30 30 36 L40 30 Q48 28 52 34" fill="none" ${st('#f0d0b0', 4)}/>` + drop(32, 20, 0.9) + `<path d="M20 48 L44 48" ${st('#f0d070', 1.5)}/>`,
  'Sanguine Feast': () => drop(32, 30, 1.3) + `<path d="M22 46 L25 54 L28 46 M36 46 L39 54 L42 46" fill="#fff" stroke="#3a0408" stroke-width="1"/>`,
  'Fire Rune': () => runeRing('#ffb040') + flame(32, 32, 0.9),
  'Binding Rune': () => runeRing('#f0d070') + Array.from({ length: 5 }, (_, i) => `<ellipse cx="${20 + i * 6}" cy="${32 + (i % 2 ? 2 : -2)}" rx="4" ry="2.6" fill="none" ${st('#d0d8e0', 1.6)}/>`).join(''),
  'Storm Rune': () => runeRing('#a0d0ff') + bolt('35 18 27 32 34 33 28 46', '#fff070', 2.4),
  'Heal': () => `<circle cx="32" cy="32" r="18" fill="rgba(255,255,220,.35)"/>` + plus(32, 32, 0.95, '#fff4c0'),
  'Ward': () => shield(32, 32, 1.1),
  'Spirit Wolf': () => `<path d="M14 18 L22 26 Q28 22 36 22 L46 14 L44 28 Q52 36 48 44 L38 48 Q32 54 26 48 L18 44 Q12 36 20 28 Z" fill="#c8e8ff" opacity="0.92" stroke="#e8f8ff" stroke-width="1"/><circle cx="26" cy="34" r="2" fill="#40a0ff"/><circle cx="38" cy="34" r="2" fill="#40a0ff"/><path d="M30 42 L32 44 L34 42" fill="#20304a"/>`,
  'Raise the Fallen': () => `<path d="M8 50 Q32 44 56 50 L56 58 L8 58 Z" fill="#3a2a20"/><path d="M26 50 L26 30 Q26 24 30 26 L30 20 Q30 16 33 18 L33 16 Q34 12 37 15 L37 18 Q40 16 40 21 L40 34 Q42 28 45 31 L40 44 L38 50 Z" fill="#d8e8c0" stroke="#2a3a20" stroke-width="1"/>`,
  'Bone Thrall': () => skull(32, 30, 1.25) + `<path d="M12 52 L52 44 M12 44 L52 52" ${st('#ece4d0', 3)}/>`,
  'Drain Life': () => `<path d="M32 48 Q12 34 18 22 Q24 14 32 22 Q40 14 46 22 Q52 34 32 48 Z" fill="#d02040" stroke="#3a0408" stroke-width="1"/><path d="M30 30 Q20 40 12 52 M34 30 Q44 40 52 52" fill="none" ${st('#c0ff90', 1.8)}/>`,
  'Bone Armor': () => `<path d="M32 12 L32 52" ${st('#ece4d0', 3)}/>` + [18, 25, 32, 39].map(y => `<path d="M32 ${y} Q20 ${y - 2} 16 ${y + 6} M32 ${y} Q44 ${y - 2} 48 ${y + 6}" fill="none" ${st('#ece4d0', 2.6)}/>`).join(''),
  'Corpse Burst': () => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return `<path d="M${32 + Math.cos(a) * 14} ${32 + Math.sin(a) * 14} L${32 + Math.cos(a) * 26} ${32 + Math.sin(a) * 26}" ${st('#c0ff60', 2.2)}/>`; }).join('') + skull(32, 32, 0.8, '#d8e0b0'),
  'Terror': () => `<ellipse cx="32" cy="32" rx="16" ry="20" fill="#e8dcf0" stroke="#1a1410" stroke-width="1"/><ellipse cx="25" cy="26" rx="3.6" ry="5" fill="#1a0a20"/><ellipse cx="39" cy="26" rx="3.6" ry="5" fill="#1a0a20"/><ellipse cx="32" cy="42" rx="5" ry="7.5" fill="#1a0a20"/>`,
  'Soul Sight': () => eye('#a0fff0'),
  'Flame Wave': () => flame(16, 36, 0.7) + flame(32, 30, 1) + flame(48, 36, 0.7) + `<path d="M8 50 Q20 44 32 50 Q44 56 56 50" fill="none" ${st('#ff8030', 2.5)}/>`,
  'Ice Storm': () => `<path d="M14 26 Q14 16 24 18 Q28 10 38 14 Q50 12 50 24 Q54 30 46 32 L18 32 Q10 32 14 26 Z" fill="#d8e8f8" stroke="#6a8aa8" stroke-width="1"/>` + crystal(22, 44, 0.45) + crystal(32, 48, 0.5) + crystal(42, 44, 0.45),
  'Thunderhead': () => `<path d="M12 28 Q10 16 22 16 Q26 8 38 11 Q52 10 52 22 Q56 30 46 32 L18 32 Q10 32 12 28 Z" fill="#5a6070" stroke="#2a2e38" stroke-width="1"/>` + bolt('30 32 24 44 32 44 26 58', '#fff070', 2.8) + bolt('42 32 38 40 43 40 39 50', '#fff070', 2),
  'Hemorrhage': () => drop(22, 24, 0.7) + drop(40, 20, 0.8) + drop(30, 42, 0.9) + drop(46, 44, 0.55),
  'Greater Heal': () => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return `<path d="M${32 + Math.cos(a) * 18} ${32 + Math.sin(a) * 18} L${32 + Math.cos(a) * 27} ${32 + Math.sin(a) * 27}" ${st('#fff4b0', 2)}/>`; }).join('') + plus(32, 32, 1.05, '#fff8d0'),
  'Aegis': () => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return `<path d="M${32 + Math.cos(a) * 19} ${32 + Math.sin(a) * 19} L${32 + Math.cos(a) * 27} ${32 + Math.sin(a) * 27}" ${st('#e8f8ff', 1.8)}/>`; }).join('') + shield(32, 32, 1.05, '#d8c060', '#fff4c0') + `<path d="M32 22 L32 42 M24 30 L40 30" ${st('#8a6a10', 2)}/>`,
  'Soul Drain': () => wisp(20, 30) + `<path d="M30 32 Q40 24 50 32" fill="none" ${st('#c0fff0', 2)}/><path d="M46 27 L52 32 L45 35" fill="none" ${st('#c0fff0', 2)}/>`,
  'Dread': () => `<path d="M14 54 Q14 18 32 12 Q50 18 50 54 Z" fill="#20102a" stroke="#000" stroke-width="1"/>` + skull(32, 34, 0.75, '#c8b8d8'),
  'Soul Lance': () => `<path d="M8 56 L50 14" ${st('#c0fff0', 6)} opacity="0.5"/><path d="M8 56 L50 14" ${st('#ffffff', 2)}/>` + wisp(48, 18, '#e0fff8').replace(/<circle[^>]*>/g, ''),
};
const SCHOOL_ART = { elem: () => flame(32, 32, 1.1), blood: () => drop(32, 32, 1.3), rune: () => runeRing(), resto: () => plus(32, 32, 1, '#fff4c0'), ward: () => shield(32, 32), conj: () => wisp(32, 30), illusion: () => eye('#ff90ff'), myst: () => eye() };
// ---------- the newer elements: one glyph per subcategory, drawn as a bolt, a burst, a beam or a primordial seal ----------
const GLYPH = {
  holy: (x, y, k = 1) => `<circle cx="${x}" cy="${y}" r="${7 * k}" fill="#fff0a0" stroke="#c09020" stroke-width="1"/>` + Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return `<path d="M${x + Math.cos(a) * 10 * k} ${y + Math.sin(a) * 10 * k} L${x + Math.cos(a) * 15 * k} ${y + Math.sin(a) * 15 * k}" ${st('#ffe070', 2.2 * k)}/>`; }).join(''),
  moon: (x, y, k = 1) => `<path d="M${x + 4 * k} ${y - 13 * k} A${13 * k} ${13 * k} 0 1 0 ${x + 4 * k} ${y + 13 * k} A${10 * k} ${10 * k} 0 1 1 ${x + 4 * k} ${y - 13 * k} Z" fill="#dce6ff" stroke="#6a7ab0" stroke-width="1"/>`,
  dark: (x, y, k = 1) => `<path d="M${x} ${y - 14 * k} Q${x + 14 * k} ${y - 6 * k} ${x + 8 * k} ${y + 10 * k} Q${x} ${y + 16 * k} ${x - 8 * k} ${y + 10 * k} Q${x - 14 * k} ${y - 6 * k} ${x} ${y - 14 * k} Z" fill="#3a2060" stroke="#a080e0" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="${4 * k}" fill="#a080e0"/>`,
  void: (x, y, k = 1) => `<circle cx="${x}" cy="${y}" r="${12 * k}" fill="#06020c" stroke="#8a50d0" stroke-width="${2 * k}"/><circle cx="${x}" cy="${y}" r="${16 * k}" fill="none" ${st('#5a3090', 1)} stroke-dasharray="3 3"/>`,
  earth: (x, y, k = 1) => `<path d="M${x - 12 * k} ${y + 8 * k} L${x - 8 * k} ${y - 8 * k} L${x + 3 * k} ${y - 12 * k} L${x + 12 * k} ${y - 2 * k} L${x + 9 * k} ${y + 10 * k} Z" fill="#9a8060" stroke="#3a2a18" stroke-width="1.2"/><path d="M${x - 6 * k} ${y - 4 * k} L${x + 2 * k} ${y + 2 * k} L${x + 8 * k} ${y - 4 * k}" fill="none" ${st('#5a4a30', 1)}/>`,
  wood: (x, y, k = 1) => `<path d="M${x - 12 * k} ${y + 12 * k} Q${x - 2 * k} ${y} ${x + 2 * k} ${y - 14 * k}" fill="none" ${st('#5a3a1a', 3.5 * k)}/><path d="M${x - 4 * k} ${y + 2 * k} Q${x + 10 * k} ${y - 2 * k} ${x + 12 * k} ${y - 10 * k} Q${x + 2 * k} ${y - 8 * k} ${x - 4 * k} ${y + 2 * k} Z" fill="#6aaa3a" stroke="#2a4a10" stroke-width="1"/><path d="M${x - 8 * k} ${y + 6 * k} l${-3 * k} ${-4 * k} M${x} ${y - 6 * k} l${4 * k} ${-1 * k}" ${st('#3a2a10', 1.5)}/>`,
  metal: (x, y, k = 1) => [[-8, -6, 1], [4, -10, 0.8], [8, 6, 1.1], [-4, 8, 0.7]].map(([dx, dy, s]) => `<path d="M${x + dx * k} ${y + (dy - 7 * s) * k} L${x + (dx + 3 * s) * k} ${y + dy * k} L${x + dx * k} ${y + (dy + 7 * s) * k} L${x + (dx - 3 * s) * k} ${y + dy * k} Z" fill="#d0d8e0" stroke="#4a5058" stroke-width="1"/>`).join(''),
  magma: (x, y, k = 1) => `<path d="M${x - 12 * k} ${y + 4 * k} Q${x - 10 * k} ${y - 10 * k} ${x} ${y - 12 * k} Q${x + 12 * k} ${y - 10 * k} ${x + 12 * k} ${y + 4 * k} Q${x} ${y + 14 * k} ${x - 12 * k} ${y + 4 * k} Z" fill="#3a1a10" stroke="#ff6010" stroke-width="1.2"/><path d="M${x - 7 * k} ${y - 2 * k} L${x - 1 * k} ${y + 3 * k} L${x + 5 * k} ${y - 5 * k} M${x - 1 * k} ${y + 3 * k} L${x + 1 * k} ${y + 9 * k}" fill="none" ${st('#ffa020', 2 * k)}/>`,
  water: (x, y, k = 1) => `<path d="M${x - 14 * k} ${y + 2 * k} Q${x - 7 * k} ${y - 8 * k} ${x} ${y + 2 * k} T${x + 14 * k} ${y + 2 * k}" fill="none" ${st('#5ab0ff', 3.5 * k)}/><path d="M${x - 14 * k} ${y + 10 * k} Q${x - 7 * k} ${y} ${x} ${y + 10 * k} T${x + 14 * k} ${y + 10 * k}" fill="none" ${st('#2a70c0', 2.5 * k)}/><path d="M${x + 2 * k} ${y - 14 * k} Q${x + 8 * k} ${y - 6 * k} ${x + 2 * k} ${y - 3 * k} Q${x - 4 * k} ${y - 6 * k} ${x + 2 * k} ${y - 14 * k} Z" fill="#9ad4ff"/>`,
  wind: (x, y, k = 1) => [[-6, 0.9], [2, 1.1], [10, 0.7]].map(([dy, s]) => `<path d="M${x - 14 * k} ${y + dy * k} H${x + 6 * s * k} A${5 * s * k} ${5 * s * k} 0 1 0 ${x + 1 * s * k} ${y + (dy - 5 * s) * k}" fill="none" ${st('#e0f4ec', 2.2 * k)}/>`).join(''),
  frost: (x, y, k = 1) => crystal(x, y, k),
  sun: (x, y, k = 1) => `<circle cx="${x}" cy="${y}" r="${8 * k}" fill="#ffb030" stroke="#a05010" stroke-width="1"/>` + Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2, l = i % 2 ? 13 : 16; return `<path d="M${x + Math.cos(a) * 10 * k} ${y + Math.sin(a) * 10 * k} L${x + Math.cos(a) * l * k} ${y + Math.sin(a) * l * k}" ${st('#ffc040', 2 * k)}/>`; }).join(''),
  shadow: (x, y, k = 1) => `<path d="M${x} ${y - 13 * k} a${5 * k} ${5 * k} 0 1 1 0.1 0 Z M${x - 10 * k} ${y + 13 * k} Q${x - 10 * k} ${y - 4 * k} ${x} ${y - 4 * k} Q${x + 10 * k} ${y - 4 * k} ${x + 10 * k} ${y + 13 * k} Z" fill="#1a1028" stroke="#9070d0" stroke-width="1.2"/><circle cx="${x - 2 * k}" cy="${y - 8 * k}" r="${1 * k}" fill="#d0b0ff"/><circle cx="${x + 2 * k}" cy="${y - 8 * k}" r="${1 * k}" fill="#d0b0ff"/>`,
  fire: (x, y, k = 1) => flame(x, y - 2 * k, k),
  shock: (x, y, k = 1) => bolt(`${x + 4 * k} ${y - 14 * k} ${x - 6 * k} ${y + 1 * k} ${x + 2 * k} ${y + 1 * k} ${x - 4 * k} ${y + 14 * k}`, '#fff070', 2.6 * k),
};
const asBolt = t => () => `<path d="M8 56 L28 36" ${st('#ffffff', 4)} opacity="0.25"/>` + GLYPH[t](38, 26, 1.05);
const asNova = (t, c) => () => `<circle cx="32" cy="32" r="22" fill="none" ${st(c, 3)} opacity="0.7"/><circle cx="32" cy="32" r="27" fill="none" ${st(c, 1.4)} opacity="0.45"/>` + GLYPH[t](32, 32, 0.9);
const asBeam = (t, c) => () => `<path d="M8 56 L52 12" ${st(c, 6)} opacity="0.45"/><path d="M8 56 L52 12" ${st('#ffffff', 1.8)}/>` + GLYPH[t](46, 18, 0.55);
const asPrim = (t, c) => () => `<circle cx="32" cy="32" r="25" fill="none" ${st('#ffd860', 2.2)}/>` + Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return `<path d="M${32 + Math.cos(a) * 22} ${32 + Math.sin(a) * 22} L${32 + Math.cos(a) * 28} ${32 + Math.sin(a) * 28}" ${st('#ffd860', 1.4)}/>`; }).join('') + `<circle cx="32" cy="32" r="17" fill="none" ${st(c, 1.5)} opacity="0.7"/>` + GLYPH[t](32, 32, 1.05);
Object.assign(SPELL_ART, {
  'Sun Spear': asBolt('sun'), 'Dawnfall': asNova('sun', '#ffc040'), 'Shadow Bolt': asBolt('shadow'), 'Nightfall': asNova('shadow', '#8060c0'),
  'Radiance': asBolt('holy'), 'Holy Nova': asNova('holy', '#fff0b0'), 'Dark Bolt': asBolt('dark'), 'Umbral Wave': asNova('dark', '#6a40a0'),
  'Searing Flame': () => flame(30, 30, 1.2) + flame(44, 40, 0.6, '#ffe070', '#ff8020'), 'Inferno': asNova('fire', '#ff8020'),
  'Ice Lance': () => `<path d="M10 54 L46 18" ${st('#e8f8ff', 5)}/><path d="M46 18 L54 10 L50 22 Z" fill="#ffffff"/>` + crystal(46, 18, 0.5), 'Glacier': asNova('frost', '#d0f4ff'),
  'Thunderclap': () => GLYPH.shock(26, 30, 1) + GLYPH.shock(44, 36, 0.6), 'Stormcall': asBeam('shock', '#e0e8ff'),
  'Stone Fist': asBolt('earth'), 'Rockfall': () => GLYPH.earth(32, 36, 1.5) + `<path d="M22 8 L26 16 M36 6 L36 14 M46 10 L42 17" ${st('#c0a880', 2)}/>`,
  'Thornlash': asBolt('wood'), 'Strangling Roots': asNova('wood', '#6aaa3a'), 'Iron Shards': asBolt('metal'), 'Bladestorm': asNova('metal', '#d0d8e0'),
  'Magma Bolt': asBolt('magma'), 'Eruption': asNova('magma', '#ff6010'), 'Tidal Lash': asBolt('water'), 'Maelstrom': asNova('water', '#3a90e0'),
  'Gale': asBolt('wind'), 'Cyclone': asNova('wind', '#c8e8e0'), 'Moonbeam': asBeam('moon', '#c8d8ff'), 'Lunar Tide': asNova('moon', '#c8d8ff'),
  'Void Bolt': asBolt('void'), 'Unmaking': asBeam('void', '#8a50d0'),
  'Worldfire': asPrim('magma', '#ff6010'), 'The First Winter': asPrim('frost', '#bff0ff'), 'Sky-Splitter': asPrim('shock', '#fff070'),
  'First Dawn': asPrim('holy', '#ffe890'), 'The Unlit Deep': asPrim('void', '#8a50d0'), 'Worldroot': asPrim('wood', '#8a7a50'),
});
export function spellIconSVG(sp) {
  if (!sp) return wrap('');
  const art = SPELL_ART[sp.name] ?? SCHOOL_ART[sp.skill] ?? SCHOOL_ART.myst;
  return wrap(art(), badge(sp.skill));
}
// cached data URIs for <img> tags
const cache = new Map();
const uri = (k, f) => { let u = cache.get(k); if (!u) { u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(f()); cache.set(k, u); } return u; };
export const weaponIconURI = (base, model) => uri('w:' + base + ':' + (model || ''), () => weaponIconSVG(base, model));
export const spellIconURI = sp => uri('s:' + (sp?.name ?? ''), () => spellIconSVG(sp));
export const iconImg = (src, cls = 'ico', alt = '') => `<img class="${cls}" src="${src}" alt="${esc(alt)}">`;

// ---------- potions and the use button ----------
const POT_COL = { hp: ['#ff5a4a', '#8a1410'], mp: ['#5aa8ff', '#123a8a'], sp: ['#7ee05a', '#1f6a14'] };
export function potionIconSVG(k) { const [a, b] = POT_COL[k] ?? POT_COL.hp;
  return wrap(`<defs><linearGradient id="pl${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<path d="M27 12h10v4h-1v9c7 3 11 8 11 15 0 9-7 14-15 14s-15-5-15-14c0-7 4-12 11-15v-9h-1z" fill="rgba(220,235,245,.35)" stroke="#e8eef2" stroke-width="1.6"/>
<path d="M18.5 38c0-1 .3-2 .7-3h25.6c.4 1 .7 2 .7 3 0 8-6 13-13.5 13S18.5 46 18.5 38z" fill="url(#pl${k})"/>
<rect x="26" y="8" width="12" height="5" rx="1.5" fill="#8a5a30" stroke="#3a2412"/>
<ellipse cx="26" cy="40" rx="2.5" ry="5" fill="rgba(255,255,255,.45)"/>`, WBG); }
const potC = {}; export const potionIconURI = k => potC[k] ??= 'data:image/svg+xml,' + encodeURIComponent(potionIconSVG(k));
export const USE_ICON = {
  talk: `<svg viewBox="0 0 64 64" width="26" height="26"><path d="M10 14h44a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4H28l-12 10v-10h-6a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z" fill="#f2e6c8" stroke="#3a2a14" stroke-width="2.5"/><circle cx="22" cy="29" r="3" fill="#3a2a14"/><circle cx="32" cy="29" r="3" fill="#3a2a14"/><circle cx="42" cy="29" r="3" fill="#3a2a14"/></svg>`,
  grab: `<svg viewBox="0 0 64 64" width="26" height="26"><path d="M18 34V18a4 4 0 0 1 8 0v12V12a4 4 0 0 1 8 0v18V14a4 4 0 0 1 8 0v18-10a4 4 0 0 1 8 0v18c0 12-7 20-17 20-7 0-11-3-15-9l-8-12a4 4 0 0 1 6-5z" fill="#f0d2b0" stroke="#3a2412" stroke-width="2.5" stroke-linejoin="round"/></svg>`,
  use: `<svg viewBox="0 0 64 64" width="26" height="26"><g fill="#e8c878" stroke="#3a2a14" stroke-width="2.5" stroke-linejoin="round"><path d="M28 6h8l1.5 7 5 2 6-4 6 6-4 6 2 5 7 1.5v8l-7 1.5-2 5 4 6-6 6-6-4-5 2L36 58h-8l-1.5-7-5-2-6 4-6-6 4-6-2-5L6 36v-8l7-1.5 2-5-4-6 6-6 6 4 5-2z"/></g><circle cx="32" cy="32" r="8" fill="#3a2a14"/></svg>`,
};
export function useKind(t) { const w = String(t || '').trim().split(/\s+/)[0].toLowerCase();
  if (/^(talk|speak|ask|trade|greet|chat|court|hire|recruit|bribe|persuade)/.test(w)) return 'talk';
  if (/\block\b|\bdoor\b/i.test(t)) return 'use';
  if (/^(take|pick|harvest|loot|search|mine|gather|grab|collect|steal|pickpocket|fish|chop|skin|open)/.test(w)) return 'grab';
  return 'use'; }
