// The world of Aurenth: the old Vale of Harrow at the centre, nine regions streamed in chunks around the player,
// towns built as you approach them, places to explore, and plants to gather.
import * as E from './engine.js';
import * as AS from './assets.js';
import * as M from './models.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GODS } from './skills.js';
import { TOWNS, NPCS, PLACES, SHOPS, npcGender } from './towns.js';
import { POIS, DUNGEONS, GOD_SITES } from './content.js';
import './quests2.js';
import { INGREDIENTS, PLANTS } from './alchemy.js';
import * as RG from './regions.js';
const THREE = E.THREE, { clamp, lerp, smooth, fbm, hash, rng } = E;
const { rawH, flatten, roadD: RD, WATER, HALF, HALF_W, DUNGEON_X, regionWeights, REGIONS, groundColor, SITES } = RG;

export const SIZE = RG.WORLD, SEG = 0;
export { WATER, HALF, HALF_W, DUNGEON_X };
export const VIL = { x: 0, z: 40, h: 3 }, BAR = { x: 40, z: -150 }, RING = { x: 0, z: 118 };
BAR.h = rawH(BAR.x, BAR.z); RING.h = Math.max(rawH(RING.x, RING.z), WATER + 3);
const TW = [TOWNS.ravensholm, TOWNS.karumsahr]; for (const t of TW) t.h = Math.max(rawH(t.x, t.z), WATER + 3); TOWNS.harrowmere.h = VIL.h;
RG.addSite(VIL.x, VIL.z, 30, 75, VIL.h); RG.addSite(BAR.x, BAR.z, 14, 32, BAR.h); RG.addSite(RING.x, RING.z, 34, 50, RING.h);
for (const t of TW) RG.addSite(t.x, t.z, 32, 70, t.h);
export const roadD = RD;
// Dungeons sit on a flat floor far outside the map.
export const inDungeonSpace = x => x > DUNGEON_X - 1500;
export function H(x, z) { if (x > DUNGEON_X - 1500) return 0; return flatten(x, z, rawH(x, z)); }
export const regionAt = RG.regionAt, regionKeyAt = RG.regionKeyAt;

// ---------- colliders ----------
const grid = new Map(), boxes = [], dboxes = [];
const cellKey = (x, z) => ((Math.floor(x / 8) + 1500) * 3000) + Math.floor(z / 8) + 1500;
export function addCircle(x, z, r, list = null) { const k = cellKey(x, z); if (!grid.has(k)) grid.set(k, []); const c = { x, z, r }; grid.get(k).push(c); if (list) list.push([k, c]); return c; }
function removeCircles(list) { for (const [k, c] of list) { const a = grid.get(k); if (!a) continue; const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } list.length = 0; }
export function addBox(b, dungeon = false) { (dungeon ? dboxes : boxes).push(b); }
export function clearDungeonBoxes() { dboxes.length = 0; }
function boxPush(p, r, b) {
  const dx = p.x - b.x, dz = p.z - b.z; if (Math.abs(dx) > b.hw + b.hd + r + 1 || Math.abs(dz) > b.hw + b.hd + r + 1) return;
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  let lx = dx * c - dz * s, lz = dx * s + dz * c; const hx = b.hw + r, hz = b.hd + r;
  if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
    if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = Math.sign(lx) * hx; else lz = Math.sign(lz) * hz;
    p.x = b.x + lx * c + lz * s; p.z = b.z - lx * s + lz * c;
  }
}
export function collide(p, r) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const arr = grid.get(cellKey(p.x + i * 8, p.z + j * 8)); if (!arr) continue;
    for (const c of arr) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; } }
  }
  for (const b of (p.x > DUNGEON_X - 1500 ? dboxes : boxes)) boxPush(p, r, b);
}
export function spotNear(cx, cz, r, rnd = Math.random) {
  for (let i = 0; i < 80; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (inDungeonSpace(x)) return [x, z]; const y = H(x, z); if (y > WATER + 0.8 && Math.abs(x) < HALF - 60 && Math.abs(z) < HALF - 60 && E.normalAt(H, x, z).y > 0.7) return [x, z]; }
  return [cx, cz];
}
export function waterSpot(cx, cz, r, rnd = Math.random) {
  for (let i = 0; i < 80; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; const y = H(x, z); if (y > WATER - 0.5 && y < WATER + 2.5) return [x, z]; }
  return spotNear(cx, cz, r, rnd);
}
// Anything built within pad metres of a flattened site (town, camp, shrine) keeps trees off it.
function nearSite(x, z, pad) { for (const s of RG.sitesAt(x, z)) if (Math.abs(s.x - x) < s.r0 + pad && Math.abs(s.z - z) < s.r0 + pad && Math.hypot(s.x - x, s.z - z) < s.r0 + pad) return true; return false; }

// The old Vale's camps: every creature of the first roster lives somewhere near Harrowmere.
export const CAMPS = [
  { name: 'Greywood edge', x: -60, z: 60, r: 28, types: ['fenwolf', 'fenwolf', 'fenwolf', 'fenwolf'] },
  { name: 'Deep Greywood', x: -135, z: 10, r: 32, types: ['leshen', 'jorogumo', 'nue', 'fenwolf', 'fenwolf'] },
  { name: 'South-west meadows', x: -140, z: 135, r: 30, types: ['cusith', 'goldenlion', 'fenwolf'] },
  { name: 'Boar thickets', x: 60, z: 62, r: 28, types: ['boar', 'boar', 'boar', 'boar', 'satyr'] },
  { name: 'Mirrorlake', x: 110, z: 120, r: 42, types: ['kelpie', 'rusalka', 'kappa', 'kappa'], water: true },
  { name: 'Satyr camp', x: -50, z: 160, r: 26, types: ['satyr', 'satyr', 'satyr', 'chimera'] },
  { name: 'Eagle rocks', x: 150, z: 25, r: 30, types: ['griffin', 'harpy', 'harpy', 'harpy'] },
  { name: 'Western hills', x: -125, z: -70, r: 30, types: ['troll', 'cyclops'] },
  { name: 'Eastern ruins', x: 125, z: -60, r: 30, types: ['gorgon', 'lamia', 'basilisk'] },
  { name: 'Ashen hollow', x: -35, z: -95, r: 28, types: ['hellhound', 'barghest', 'wisp', 'wisp'] },
  { name: 'Barrow of Aurek', x: BAR.x, z: BAR.z, r: 14, types: ['wight', 'wight', 'wight', 'wightarcher', 'wightarcher', 'revenant', 'jiangshi', 'strigoi'] },
  { name: 'Barrow fields', x: 0, z: -150, r: 26, types: ['banshee', 'banshee', 'jiangshi', 'strigoi'] },
  { name: 'Oni pass', x: -100, z: -195, r: 32, types: ['oni', 'tengu', 'tengu'] },
  { name: 'North-east peaks', x: 125, z: -205, r: 34, types: ['lindworm', 'gashadokuro', 'golem'] },
  { name: 'Labyrinth gate', x: 175, z: -120, r: 22, types: ['bull', 'golem'] },
  { name: 'Brass shrine', x: 10, z: -235, r: 24, types: ['ifrit'] },
  { name: 'Feathered hill', x: 185, z: 85, r: 18, types: ['coatl'] },
  { name: 'Western passes', x: -195, z: -130, r: 34, types: ['wildhunt', 'wildhunt'] },
  { name: 'Wisp marsh', x: 175, z: 165, r: 30, types: ['wisp', 'wisp', 'banshee'] },
];
// They join the wider list of places, so their creatures spawn and despawn like everyone else's.
CAMPS.forEach((c, i) => POIS.push({ id: 'c' + i, name: c.name, kind: 'camp', x: c.x, z: c.z, r: c.r, region: 'vale', types: c.types.filter(t => t !== 'coatl'), danger: 0, core: 1, water: c.water, found: 1 }));

// ---------- terrain streaming ----------
const CH = 256;
const terrainMat = E.terrainMaterial();
const col3 = [0, 0, 0];
export function groundAt(x, z, out) { const y = H(x, z), n = E.normalAt(H, x, z); groundColor(x, y, z, n.y, dirtAt(x, z), out); return out; }
function dirtAt(x, z) {
  let d = smooth(3.5, 1.5, RD(x, z)) * 0.85;
  for (const s of RG.sitesAt(x, z)) { d = Math.max(d, smooth(s.r0 * 0.75, s.r0 * 0.35, Math.hypot(x - s.x, z - s.z)) * 0.65); }
  return d;
}
function chunkGeo(cx, cz, N) {
  const st = CH / N, x0 = cx * CH, z0 = cz * CH, Mx = N + 3, hs = new Float32Array(Mx * Mx);
  for (let j = 0; j < Mx; j++) for (let i = 0; i < Mx; i++) hs[j * Mx + i] = H(x0 + (i - 1) * st, z0 + (j - 1) * st);
  const nv = (N + 1) * (N + 1), sk = 4 * (N + 1), pos = new Float32Array((nv + sk) * 3), nor = new Float32Array((nv + sk) * 3), col = new Float32Array((nv + sk) * 3), uv = new Float32Array((nv + sk) * 2);
  const nearDetail = N >= 60;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const v = j * (N + 1) + i, x = x0 + i * st, z = z0 + j * st, y = hs[(j + 1) * Mx + i + 1];
    let nx = hs[(j + 1) * Mx + i] - hs[(j + 1) * Mx + i + 2], ny = 2 * st, nz = hs[j * Mx + i + 1] - hs[(j + 2) * Mx + i + 1]; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    groundColor(x, y, z, ny, nearDetail || N >= 30 ? dirtAt(x, z) : smooth(3.5, 1.5, RD(x, z)) * 0.5, col3); col[v * 3] = col3[0]; col[v * 3 + 1] = col3[1]; col[v * 3 + 2] = col3[2];
    uv[v * 2] = x / 4; uv[v * 2 + 1] = z / 4;
  }
  // skirts hide cracks between chunks of different detail
  const edge = []; for (let i = 0; i <= N; i++) edge.push(i); for (let j = 0; j <= N; j++) edge.push(j * (N + 1) + N); for (let i = N; i >= 0; i--) edge.push(N * (N + 1) + i); for (let j = N; j >= 0; j--) edge.push(j * (N + 1));
  const idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const sides = [[0, N + 1], [N + 1, 2 * (N + 1)], [2 * (N + 1), 3 * (N + 1)], [3 * (N + 1), 4 * (N + 1)]];
  let sv = nv; const skirtOf = new Map();
  for (const [s0, s1] of sides) for (let k = s0; k < s1; k++) { const v = edge[k], o = sv++; pos[o * 3] = pos[v * 3]; pos[o * 3 + 1] = pos[v * 3 + 1] - st * 1.5 - 2; pos[o * 3 + 2] = pos[v * 3 + 2]; for (let q = 0; q < 3; q++) { nor[o * 3 + q] = nor[v * 3 + q]; col[o * 3 + q] = col[v * 3 + q]; } uv[o * 2] = uv[v * 2]; uv[o * 2 + 1] = uv[v * 2 + 1]; skirtOf.set(k, o); }
  for (const [s0, s1] of sides) for (let k = s0; k < s1 - 1; k++) { const a = edge[k], b = edge[k + 1], a2 = skirtOf.get(k), b2 = skirtOf.get(k + 1); idx.push(a, b, a2, b, b2, a2, a, a2, b, b, a2, b2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
const MINC = -HALF_W / CH, MAXC = HALF_W / CH - 1;
function lodFor(d, touch) { return d <= 1 ? (touch ? 56 : 80) : d <= 2 ? 40 : d <= 4 ? 20 : 10; }

// ---------- foliage ----------
function farAtlas() {
  const W = 512, Hh = 512, c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d'), r = rng(77);
  // oak (left half)
  x.fillStyle = '#6a5a4a'; x.fillRect(W * 0.25 - 7, Hh * 0.5, 14, Hh * 0.5);
  for (let i = 0; i < 1400; i++) { const a = r() * 6.283, d = Math.sqrt(r()), px = W * 0.25 + Math.cos(a) * d * W * 0.22, py = Hh * 0.36 + Math.sin(a) * d * Hh * 0.3, sh = 0.55 + 0.45 * (1 - (py - Hh * 0.06) / (Hh * 0.6)) + (r() - 0.5) * 0.25, v = Math.max(0, Math.min(255, 235 * sh)) | 0;
    x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(px, py, 5 + r() * 4, 3 + r() * 3, r() * 3, 0, 6.283); x.fill(); }
  // fir (right half)
  x.fillStyle = '#5a4a3a'; x.fillRect(W * 0.75 - 5, Hh * 0.7, 10, Hh * 0.3);
  for (let i = 0; i < 2200; i++) { const t = r(), y = Hh * (0.04 + t * 0.86), half = W * 0.21 * t + 4, px = W * 0.75 + (r() * 2 - 1) * half, sh = 0.5 + 0.5 * (1 - t) * 0.6 + (r() - 0.5) * 0.3 + (px > W * 0.75 ? 0.1 : -0.05), v = Math.max(0, Math.min(255, 220 * sh)) | 0;
    x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = 2; x.beginPath(); x.moveTo(px, y); x.lineTo(px + (px > W * 0.75 ? 6 : -6), y + 4); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function treeKit2() {
  const k = E.treeKit(), r = rng(19);
  // distant trees are crossed billboards painted from the near trees' silhouettes (the classic mid-2000s approach)
  const imp = (u0, wdt, hgt) => { const gs = []; for (let i = 0; i < 3; i++) { const p = new THREE.PlaneGeometry(wdt, hgt); p.translate(0, hgt / 2, 0); const uv = p.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, u0 + uv.getX(k) * 0.5);
    const n = p.attributes.normal, ps = p.attributes.position; for (let k = 0; k < n.count; k++) { const v = new THREE.Vector3(ps.getX(k) * 0.6, (ps.getY(k) - hgt * 0.5) / hgt + 0.7, 0.5).normalize(); n.setXYZ(k, v.x, v.y, v.z); } p.rotateY(i * Math.PI / 3); gs.push(p); } return mergeGeometries(gs); };
  const farOak = imp(0, 7.2, 9), farPine = imp(0.5, 5.2, 10);
  const farM = new THREE.MeshStandardMaterial({ map: farAtlas(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, color: 0xffffff });
  const deadM = E.mat('bark', 0x5a5450, { rep: 1 });
  return { ...k, farOak, farPine, farM, deadM, r };
}
// Each tree type: near geometry/material pairs, far geometry, leaf tint [h, s, l].
const TREE_LOOK = {
  oak: { tint: [0.25, 0.45, 0.62], far: 'farOak', farTint: [0.25, 0.4, 0.32] },
  maple: { tint: [0.04, 0.75, 0.55], far: 'farOak', farTint: [0.05, 0.6, 0.38] },
  fey: { tint: [0.38, 0.5, 0.58], far: 'farOak', farTint: [0.38, 0.45, 0.32] },
  jungle: { tint: [0.3, 0.6, 0.42], far: 'farOak', farTint: [0.3, 0.55, 0.24] },
  dead: { tint: null, far: 'farPine', farTint: [0.08, 0.1, 0.3] },
  pine: { tint: [0.33, 0.35, 0.5], far: 'farPine', farTint: [0.33, 0.35, 0.22] },
  palm: { tint: [0.22, 0.4, 0.6], far: null },
};
function genFoliage(cx, cz) {
  const r = rng(cx * 7919 + cz * 104729 + 17), out = [], x0 = cx * CH, z0 = cz * CH;
  const core = Math.max(Math.abs(x0 + CH / 2), Math.abs(z0 + CH / 2)) < 420;
  const w = regionWeights(x0 + CH / 2, z0 + CH / 2), reg = REGIONS[w.indexOf(Math.max(...w))];
  const dens = core ? 0.55 : reg.treeD;
  const tries = Math.round(700 * dens);
  for (let i = 0; i < tries; i++) {
    const x = x0 + r() * CH, z = z0 + r() * CH, y = H(x, z);
    if (y < WATER + 1.2 || y > (reg.key === 'jotunfell' ? 120 : 75)) continue;
    const forest = fbm(x * 0.012 + 40, z * 0.012 - 9, 3);
    if (forest < 0.47 && r() > 0.06) continue;
    if (RD(x, z) < 4.5 || nearSite(x, z, 6)) continue;
    const n = E.normalAt(H, x, z); if (n.y < 0.78) continue;
    let type; if (core) type = y > 18 || r() < 0.55 ? 'pine' : 'oak';
    else { const ww = regionWeights(x, z); let pick = r(), ri = 0; for (let q = 0; q < 9; q++) { if (pick < ww[q]) { ri = q; break; } pick -= ww[q]; } const T = REGIONS[ri].trees; let p2 = r(); type = Object.keys(T)[0]; for (const [k, v] of Object.entries(T)) { if (p2 < v) { type = k; break; } p2 -= v; } if (y > 45 && type !== 'palm') type = 'pine'; if (type === 'palm' && y > WATER + 14 && REGIONS[ri].key === 'sahrun') continue; }
    const s = (0.8 + r() * 0.7) * (type === 'jungle' || type === 'fey' ? 1.35 : 1); out.push({ x, y, z, s, r: r() * 6.28, type });
  }
  const rocks = Math.round(60 * (core ? 0.8 : reg.rocks));
  for (let i = 0; i < rocks; i++) { const x = x0 + r() * CH, z = z0 + r() * CH, y = H(x, z); if (y < WATER || RD(x, z) < 4 || nearSite(x, z, 4)) continue; const s = 0.4 + r() * 1.6 * (E.normalAt(H, x, z).y < 0.85 ? 1.7 : 1); out.push({ x, y, z, s, r: r() * 6, type: 'rock' }); }
  return out;
}
function makeFoliagePool(scene) {
  const K = treeKit2(), d = new THREE.Object3D(), col = new THREE.Color();
  const mk = (geo, m, cap, shadow) => { const im = new THREE.InstancedMesh(geo, m, cap); im.count = 0; im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im; };
  const P = {
    trunk: mk(K.oakTrunk, K.bark, 2500, true), dead: mk(K.oakTrunk, K.deadM, 800, true), leaf: mk(K.oakLeaf, K.leafM, 2500, true),
    pineT: mk(K.pineTrunk, K.bark, 2500, true), pineL: mk(K.pineLeaf, K.needle, 2500, true),
    palmT: mk(K.palmTrunk, K.bark, 1200, true), palmL: mk(K.palmLeaf, K.palmM, 1200, true),
    rock: mk(K.rockG, K.rockM, 3000, true),
    farOak: mk(K.farOak, K.farM, 9000, false), farPine: mk(K.farPine, K.farM, 9000, false), farRock: mk(K.rockG, K.rockM, 6000, false),
  };
  const put = (im, t, tint) => { if (im.count >= im.instanceMatrix.count) return; d.position.set(t.x, t.y - 0.2, t.z); d.rotation.set(0, t.r, 0); d.scale.setScalar(t.s); if (t.type === 'rock') d.scale.set(t.s, t.s * 0.8, t.s * 1.1); d.updateMatrix(); im.setMatrixAt(im.count, d.matrix);
    if (tint) { const i = im.count; col.setHSL(tint[0] + (hash(i, 1) - 0.5) * 0.06, tint[1], tint[2] + (hash(i, 2) - 0.5) * 0.12); im.setColorAt(i, col); } im.count++; };
  return {
    P,
    fill(lists, px, pz, nearR, farR) {
      for (const im of Object.values(P)) im.count = 0;
      const n2 = nearR * nearR, f2 = farR * farR;
      for (const list of lists) for (const t of list) {
        const dd = (t.x - px) ** 2 + (t.z - pz) ** 2; if (dd > f2) continue; const L = TREE_LOOK[t.type];
        if (dd < n2) {
          if (t.type === 'rock') put(P.rock, t, [0.1, 0.05, 0.62]);
          else if (t.type === 'pine') { put(P.pineT, t); put(P.pineL, t, L.tint); }
          else if (t.type === 'palm') { put(P.palmT, t); put(P.palmL, t, L.tint); }
          else if (t.type === 'dead') put(P.dead, t);
          else { put(P.trunk, t); put(P.leaf, t, L.tint); }
        } else {
          if (t.type === 'rock') { if (t.s > 0.9) put(P.farRock, t, [0.1, 0.05, 0.5]); }
          else if (t.type === 'palm') { if (dd < (nearR * 1.6) ** 2) { put(P.palmT, t); put(P.palmL, t, L.tint); } }
          else put(L.far === 'farPine' ? P.farPine : P.farOak, t, L.farTint);
        }
      }
      for (const im of Object.values(P)) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    },
  };
}

// ---------- harvestable plants ----------
export function biomeAt(x, z) {
  const y = H(x, z), near = (p, r) => Math.hypot(x - p.x, z - p.z) < r;
  if (y < WATER + 0.3 && y > WATER - 1.2) return 'water';
  if (y < WATER + 0.3) return null;
  if (near(BAR, 40) || near({ x: 0, z: -150 }, 30) || near({ x: -35, z: -95 }, 26)) return 'grave';
  if (Math.hypot(x - RING.x, z - RING.z) < 36 && Math.hypot(x - RING.x, z - RING.z) > 22) return 'sacred';
  const rk = RG.regionKeyAt(x, z), damp = fbm(x * 0.008 - 17, z * 0.008 + 5, 3);
  // wet lowland: mushrooms and bog plants in dank fen ground and around still water
  if ((rk === 'greyfen' && y < 10 && damp > 0.42) || (y < WATER + 4 && damp > 0.56 && rk !== 'sahrun')) return fbm(x * 0.01, z * 0.01, 2) > 0.62 && rk === 'greyfen' ? 'grave' : 'swamp';
  if (y < WATER + 1.6 && (rk === 'nagaloka' || rk === 'sahrun' || rk === 'tirsidhe' || rk === 'hrimmark')) return 'shore';
  if (rk === 'greyfen' && fbm(x * 0.01, z * 0.01, 2) > 0.5) return 'grave';
  if ((rk === 'sahrun' || rk === 'quetzal' || rk === 'nagaloka') && fbm(x * 0.02 + 9, z * 0.02, 2) > 0.66) return 'sacred';
  if (y > 22 && y < 110) return (rk === 'jotunfell' || y > 70) && fbm(x * 0.015 + 3, z * 0.015, 2) > 0.45 ? 'snow' : 'high';
  if (y > 110) return rk === 'jotunfell' || rk === 'kumohara' ? 'snow' : null;
  if (rk === 'sahrun') return fbm(x * 0.02, z * 0.02, 2) > 0.58 ? 'meadow' : 'desert';
  const wood = fbm(x * 0.012 + 40, z * 0.012 - 9, 3) >= 0.47;
  if (rk === 'quetzal' || rk === 'nagaloka') return wood || damp > 0.5 ? 'jungle' : 'meadow';
  return wood ? (damp > 0.6 ? 'swamp' : 'forest') : 'meadow';
}
const byBiome = {}; for (const k of PLANTS) (byBiome[INGREDIENTS[k].biome] ??= []).push(k);
function genPlants(cx, cz) {
  const r = rng(cx * 31337 + cz * 7331 + 5), out = [], x0 = cx * CH, z0 = cz * CH;
  for (let i = 0; i < 90 && out.length < 34; i++) {
    const x = x0 + r() * CH, z = z0 + r() * CH, b = biomeAt(x, z);
    if (!b || RD(x, z) < 3 || nearSite(x, z, 2)) continue;
    if (b !== 'water' && b !== 'sacred' && E.normalAt(H, x, z).y < 0.75) continue;
    const list = byBiome[b]; let k = list[Math.floor(r() * list.length)];
    if (k === 'fernflower' && r() < 0.6) k = list[0]; if (k === 'peach' && r() < 0.7) k = 'moly';
    const y = b === 'water' ? WATER + 0.02 : H(x, z);
    out.push({ id: `${cx},${cz},${i}`, k, x, z, y, rot: r() * 6.28, s: 0.85 + r() * 0.4, pos: new THREE.Vector3(x, y, z), shown: true });
  }
  return out;
}
function makePlantPool(scene) {
  const types = {}, d = new THREE.Object3D();
  for (const k of PLANTS) {
    const proto = M.plant(INGREDIENTS[k].look); proto.updateMatrixWorld(true);
    const byMat = new Map(); proto.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); if (!g.attributes.uv) return; (byMat.get(o.material) ?? byMat.set(o.material, []).get(o.material)).push(g.index ? g.toNonIndexed() : g); });
    const meshes = []; for (const [m, gs] of byMat) { const im = new THREE.InstancedMesh(mergeGeometries(gs), m, 260); im.count = 0; im.castShadow = k === 'peach'; im.receiveShadow = true; im.frustumCulled = false; meshes.push(im); scene.add(im); }
    types[k] = meshes;
  }
  const setM = (s, on) => { d.position.set(s.x, on ? s.y : s.y - 60, s.z); d.rotation.set(0, s.rot, 0); d.scale.setScalar(on ? s.s : 0.01); d.updateMatrix(); for (const im of types[s.k]) im.setMatrixAt(s.slot, d.matrix); };
  return {
    types, spots: [],
    fill(lists, picked) {
      const cnt = {}; this.spots = [];
      for (const list of lists) for (const s of list) { const n = cnt[s.k] || 0; if (n >= 260) continue; cnt[s.k] = n + 1; s.slot = n; s.shown = !picked[s.id]; setM(s, s.shown); this.spots.push(s); }
      for (const [k, ms] of Object.entries(types)) for (const im of ms) { im.count = cnt[k] || 0; im.instanceMatrix.needsUpdate = true; }
    },
    setShown(s, on) { s.shown = on; if (s.slot == null || !this.spots.includes(s)) return; setM(s, on); for (const im of types[s.k]) im.instanceMatrix.needsUpdate = true; },
  };
}

// ---------- ore veins ----------
// Finer ores lie further from the Pantheon Ring and higher in the hills. Keys match items.js ORES.
const VEIN_ORE = ['ore_iron', 'ore_iron', 'ore_silver', 'ore_orichalcum', 'ore_adamant', 'ore_meteoric', 'ore_starmetal', 'ore_skyglass', 'ore_godforged', 'ore_primordial'];
export const VEIN_COL = { ore_iron: 0x9a6a50, coal: 0x1a1a1a, ore_silver: 0xe8eef8, ore_orichalcum: 0xe0a050, ore_adamant: 0x60d8c0, ore_meteoric: 0x7a5a4a, ore_starmetal: 0xb0c8ff, ore_skyglass: 0x80f0ff, ore_godforged: 0xffd060, ore_primordial: 0xd0a0ff, gemvein: 0xff70e8 };
function genVeins(cx, cz) {
  const r = rng(cx * 15485863 + cz * 32452843 + 5), out = [], x0 = cx * CH, z0 = cz * CH;
  const w = regionWeights(x0 + CH / 2, z0 + CH / 2), reg = REGIONS[w.indexOf(Math.max(...w))], n = Math.floor(r() * 2.2 * Math.max(0.6, reg.rocks ?? 1) + 0.6);
  for (let i = 0, tries = 0; i < n && tries < 30; tries++) {
    const x = x0 + 8 + r() * (CH - 16), z = z0 + 8 + r() * (CH - 16), y = H(x, z);
    if (y < WATER + 1 || (RG.onLand && !RG.onLand(x, z)) || RD(x, z) < 6 || nearSite(x, z, 10)) continue;
    const d = Math.hypot(x - RG.LAND_X, z - RG.LAND_Z) / 2800, tf = Math.max(0, Math.min(9, Math.floor(d * 7.5 + (y > 40 ? 1.5 : 0) + r() * 2.2 - 0.6)));
    const k = tf <= 1 && r() < 0.45 ? 'coal' : VEIN_ORE[tf];
    out.push({ id: `v${cx},${cz},${i}`, k, x, z, y, rot: r() * 6.28, s: 0.9 + r() * 0.4, pos: new THREE.Vector3(x, y, z) }); i++;
  }
  // Gem veins (Dec 26): rare glowing seams, most often high in the mountains. A separate random stream, so ore veins stay put.
  const g2 = rng(cx * 7919 + cz * 104729 + 77);
  for (let t = 0; t < 6; t++) { const x = x0 + 8 + g2() * (CH - 16), z = z0 + 8 + g2() * (CH - 16), y = H(x, z), roll = g2();
    if (y < WATER + 1 || (RG.onLand && !RG.onLand(x, z)) || RD(x, z) < 6 || nearSite(x, z, 10)) continue;
    if (roll < (y > 60 ? 0.22 : y > 35 ? 0.12 : 0.03)) out.push({ id: `g${cx},${cz}`, k: 'gemvein', gem: 1, reg: reg.key, x, z, y, rot: g2() * 6.28, s: 1.1, pos: new THREE.Vector3(x, y, z) });
    break; }
  return out;
}
function makeVeinPool(scene) {
  const N = 160, d = new THREE.Object3D(), col = new THREE.Color();
  const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0).scale(1.2, 0.75, 1), E.mat('stone', 0x6e6860, { rep: 1, bump: 4, flat: true }), N);
  const cry = new THREE.InstancedMesh(mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.OctahedronGeometry(0.22 + (i % 3) * 0.06, 0).scale(1, 1.8, 1).rotateZ((i - 2) * 0.35).translate((i - 2) * 0.32, 0.75 + (i % 2) * 0.12, (i % 2 ? 0.4 : 0.55)))), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.4 }), N);
  for (const im of [rock, cry]) { im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; scene.add(im); }
  const setM = (v, on) => { d.position.set(v.x, on ? v.y - 0.25 : v.y - 60, v.z); d.rotation.set(0, v.rot, 0); d.scale.setScalar(on ? v.s : 0.01); d.updateMatrix(); rock.setMatrixAt(v.slot, d.matrix); cry.setMatrixAt(v.slot, d.matrix); cry.setColorAt(v.slot, col.set(VEIN_COL[v.k])); };
  return { rock, cry, spots: [],
    fill(lists, isMined) { this.spots = []; let n = 0; for (const list of lists) for (const v of list) { if (n >= N) break; v.slot = n++; v.shown = !isMined(v.id); setM(v, v.shown); this.spots.push(v); }
      rock.count = cry.count = n; rock.instanceMatrix.needsUpdate = cry.instanceMatrix.needsUpdate = true; if (cry.instanceColor) cry.instanceColor.needsUpdate = true; },
    setShown(v, on) { v.shown = on; if (v.slot == null || !this.spots.includes(v)) return; setM(v, on); rock.instanceMatrix.needsUpdate = cry.instanceMatrix.needsUpdate = true; } };
}

// ---------- the streamer ----------
export function makeStreamer(scene, { touch = false } = {}) {
  const VIEW = touch ? 3 : 4, chunks = new Map(), geoCache = new Map(), folCache = new Map(), plantCache = new Map(), colliders = new Map();
  const fol = makeFoliagePool(scene), plants = makePlantPool(scene), veins = makeVeinPool(scene), veinCache = new Map(); let isMined = () => false;
  const veinFor = (cx, cz) => { const k = cx + ',' + cz; let f = veinCache.get(k); if (!f) { f = genVeins(cx, cz); veinCache.set(k, f); if (veinCache.size > 200) veinCache.delete(veinCache.keys().next().value); } return f; };
  const group = new THREE.Group(); scene.add(group);
  let pcx = 1e9, pcz = 1e9, lastFol = new THREE.Vector2(1e9, 1e9), plantKey = '', queue = [], picked = {};
  const key = (a, b) => a + ',' + b;
  const geoFor = (cx, cz, N) => { const k = key(cx, cz) + ':' + N; let g = geoCache.get(k); if (!g) { g = chunkGeo(cx, cz, N); geoCache.set(k, g); if (geoCache.size > 260) { const old = geoCache.keys().next().value; if (![...chunks.values()].some(c => c.mesh.geometry === geoCache.get(old))) { geoCache.get(old).dispose(); geoCache.delete(old); } } } return g; };
  const folFor = (cx, cz) => { const k = key(cx, cz); let f = folCache.get(k); if (!f) { f = genFoliage(cx, cz); folCache.set(k, f); if (folCache.size > 120) folCache.delete(folCache.keys().next().value); } return f; };
  const plantFor = (cx, cz) => { const k = key(cx, cz); let f = plantCache.get(k); if (!f) { f = genPlants(cx, cz); plantCache.set(k, f); if (plantCache.size > 200) plantCache.delete(plantCache.keys().next().value); } return f; };
  function want(px, pz) {
    const out = []; for (let j = -VIEW; j <= VIEW; j++) for (let i = -VIEW; i <= VIEW; i++) { const cx = pcx + i, cz = pcz + j; if (cx < MINC || cx > MAXC || cz < MINC || cz > MAXC) continue; out.push([cx, cz, lodFor(Math.max(Math.abs(i), Math.abs(j)), touch)]); }
    out.sort((a, b) => Math.hypot(a[0] - pcx, a[1] - pcz) - Math.hypot(b[0] - pcx, b[1] - pcz)); return out;
  }
  function setChunk(cx, cz, N) {
    const k = key(cx, cz); let c = chunks.get(k);
    if (!c) { c = { cx, cz, N: 0, mesh: new THREE.Mesh(undefined, terrainMat) }; c.mesh.receiveShadow = true; c.mesh.matrixAutoUpdate = false; group.add(c.mesh); chunks.set(k, c); }
    if (c.N !== N) { c.mesh.geometry = geoFor(cx, cz, N); c.N = N; }
  }
  function treeColliders(cx, cz, on) {
    const k = key(cx, cz);
    if (on && !colliders.has(k)) { const list = []; for (const t of folFor(cx, cz)) { if (t.type === 'rock') { if (t.s > 0.8) addCircle(t.x, t.z, t.s * 0.85, list); } else addCircle(t.x, t.z, (t.type === 'jungle' || t.type === 'fey' ? 0.5 : 0.4) * t.s, list); } colliders.set(k, list); }
    if (!on && colliders.has(k)) { removeCircles(colliders.get(k)); colliders.delete(k); }
  }
  const api = {
    group, fol, plants, veins, chunks,
    setPicked(p) { picked = p; plantKey = ''; },
    setMined(f) { isMined = f; plantKey = ''; },
    // the nearest standing tree within r of a point, for chopping wood
    treeNear(x, z, r) { const cx = Math.floor(x / CH), cz = Math.floor(z / CH); let best = null, bd = r;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) folFor(cx + i, cz + j).forEach((t, n) => { if (t.type === 'rock') return; const d = Math.hypot(t.x - x, t.z - z) - 0.4 * t.s; if (d < bd) { bd = d; best = { id: `t${cx + i},${cz + j},${n}`, x: t.x, z: t.z, type: t.type }; } });
      return best; },
    // Plain rocks big enough to break with a pick (Mining).
    rockNear(x, z, r) { const cx = Math.floor(x / CH), cz = Math.floor(z / CH); let best = null, bd = r;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) folFor(cx + i, cz + j).forEach((t, n) => { if (t.type !== 'rock' || t.s < 0.6) return; const d = Math.hypot(t.x - x, t.z - z) - 0.55 * t.s; if (d < bd) { bd = d; best = { id: `r${cx + i},${cz + j},${n}`, x: t.x, z: t.z, s: t.s }; } });
      return best; },
    // Call every frame. Builds what is missing, nearest first, within a time budget.
    update(px, pz, budgetMs = 6, force = false) {
      if (inDungeonSpace(px)) { group.visible = false; for (const im of Object.values(fol.P)) im.visible = false; return; }
      group.visible = true; for (const im of Object.values(fol.P)) im.visible = true;
      const ncx = Math.floor(px / CH), ncz = Math.floor(pz / CH);
      if (ncx !== pcx || ncz !== pcz) {
        pcx = ncx; pcz = ncz; queue = want(px, pz);
        const keep = new Set(queue.map(([a, b]) => key(a, b)));
        for (const [k, c] of chunks) if (!keep.has(k)) { group.remove(c.mesh); chunks.delete(k); }
        for (const k of [...colliders.keys()]) { const [a, b] = k.split(',').map(Number); if (Math.max(Math.abs(a - pcx), Math.abs(b - pcz)) > 1) treeColliders(a, b, false); }
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) treeColliders(pcx + i, pcz + j, true);
        lastFol.set(1e9, 1e9);
      }
      const t0 = performance.now();
      while (queue.length && (force || performance.now() - t0 < budgetMs)) { const [cx, cz, N] = queue.shift(); setChunk(cx, cz, N); }
      if (Math.hypot(px - lastFol.x, pz - lastFol.y) > 30) {
        lastFol.set(px, pz); const lists = [];
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) lists.push(folFor(pcx + i, pcz + j));
        fol.fill(lists, px, pz, touch ? 150 : 210, touch ? 360 : 470);
        const pk = key(pcx, pcz); if (pk !== plantKey) { plantKey = pk; const pl = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) pl.push(plantFor(pcx + i, pcz + j)); plants.fill(pl, picked); const vl = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) vl.push(veinFor(pcx + i, pcz + j)); veins.fill(vl, isMined); }
      }
    },
    // Nearest unpicked plant of a kind within ~1 km (generates data for chunks not yet seen).
    nearestPlant(k, px, pz) { const cx = Math.floor(px / CH), cz = Math.floor(pz / CH); let best = null, bd = 1e18;
      for (let r = 0; r <= 4 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; for (const s of plantFor(cx + i, cz + j)) if (s.k === k && !picked[s.id]) { const d = (s.x - px) ** 2 + (s.z - pz) ** 2; if (d < bd) { bd = d; best = s; } } }
      return best; },
    plantById(id) { const [a, b] = id.split(','); return plantFor(+a, +b).find(s => s.id === id); },
  };
  return api;
}

// ---------- building kit for towns and places ----------
const KM = {};
const km = (k, f) => (KM[k] ??= f());
function minka(w, d) {
  const g = new THREE.Group(), plaster = km('plasterW', () => E.mat('plaster', 0xf0e8d8, { rep: 1, bump: 1 })), wood = km('woodD', () => E.mat('plank', 0x4a3020, { rep: 1 })), roof = km('roofK', () => E.mat('shingle', 0x5a524c, { rep: 1, bump: 2 }));
  const add = (geo, m, p, r = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6), wood, [0, 0.3, 0]);
  add(new THREE.BoxGeometry(w, 2.6, d), plaster, [0, 1.9, 0]);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) add(new THREE.BoxGeometry(0.25, 2.7, 0.25), wood, [x * w / 2, 1.9, z * d / 2]);
  const rf = new THREE.ConeGeometry(Math.hypot(w, d) * 0.62, 2.6, 4, 1); rf.rotateY(Math.PI / 4); rf.scale(1, 1, d / w);
  add(rf, roof, [0, 4.5, 0]);
  add(new THREE.BoxGeometry(1.3, 2, 0.1), wood, [0, 1.6, d / 2 + 0.03]);
  return g;
}
function torii() {
  const g = new THREE.Group(), red = km('red', () => new THREE.MeshStandardMaterial({ color: 0xb02a1a, roughness: 0.6 })), blk = km('blk', () => new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }));
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 5, 10), red); p.position.set(s * 2.2, 2.5, 0); g.add(p); }
  const a = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.35, 0.5), blk); a.position.y = 5.1; g.add(a);
  const b = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.25, 0.35), red); b.position.y = 4.3; g.add(b);
  g.traverse(o => { o.castShadow = true; }); return g;
}
function roundhouse(r) {
  const g = new THREE.Group(), wall = km('wattle', () => E.mat('stone', 0x8a7a64, { rep: 2, bump: 3 })), thatch = km('thatch', () => E.mat('thatch', 0x9a8050, { rep: 1, bump: 3 })), wood = km('woodD', () => E.mat('plank', 0x4a3020, { rep: 1 }));
  const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.03, 2.6, 18), wall); w.position.y = 1.3; g.add(w);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.25, r * 1.3, 18), thatch); roof.position.y = 2.6 + r * 0.6; g.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.3), wood); door.position.set(0, 1, r); g.add(door);
  g.traverse(o => { o.castShadow = o.receiveShadow = true; }); return g;
}
function stilthouse(w, d) {
  const g = new THREE.Group(), wood = km('woodL', () => E.mat('plank', 0x7a5a3a, { rep: 1 })), thatch = km('thatch2', () => E.mat('thatch', 0xa88a50, { rep: 1, bump: 3 }));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 2.2, 6), wood); p.position.set(x * w / 2.2, 1.1, z * d / 2.2); g.add(p); }
  const f = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 0.25, d + 1), wood); f.position.y = 2.2; g.add(f);
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), wood); b.position.y = 3.4; g.add(b);
  const rf = new THREE.ConeGeometry(Math.hypot(w, d) * 0.66, 2.8, 4); rf.rotateY(Math.PI / 4); rf.scale(1, 1, d / w); const roof = new THREE.Mesh(rf, thatch); roof.position.y = 5.8; g.add(roof);
  g.traverse(o => { o.castShadow = o.receiveShadow = true; }); return g;
}
function hut(r) {
  const g = roundhouse(r); g.children[0].material = km('mudw', () => E.mat('stone', 0xb8946a, { rep: 1, bump: 2 })); return g;
}
function tent(color) {
  const g = new THREE.Group(), c = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide });
  const t = new THREE.Mesh(new THREE.ConeGeometry(2, 2.6, 4, 1, true), c); t.rotation.y = Math.PI / 4; t.position.y = 1.3; t.scale.set(1, 1, 1.4); t.castShadow = true; g.add(t);
  return g;
}
function campfire() {
  const g = new THREE.Group(), wood = km('woodD', () => E.mat('plank', 0x4a3020, { rep: 1 }));
  const pit = AS.prop('stone_fire_pit', 1.7); if (pit) { pit.position.y = -0.08; g.add(pit); }
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 5), wood); l.position.y = 0.15; l.rotation.set(Math.PI / 2, i * 1.25, 0); l.rotateX(0.25); g.add(l); }
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1, 7), FIRE_MAT); f.position.y = 0.6; g.add(f); g.userData.flame = f;
  return g;
}
// ---------- lanterns, lamps and braziers ----------
// One shared glass material: the game raises its glow at dusk and lowers it at dawn. Each light also joins GLOWS,
// which the game turns into warm pools on the ground and a few real lights near you.
export const LAMP_GLASS = new THREE.MeshStandardMaterial({ color: 0xffd8a0, emissive: 0xffa850, emissiveIntensity: 0.3, roughness: 0.4 });
export const FIRE_MAT = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a20, emissiveIntensity: 5, transparent: true, opacity: 0.85 });
export const GLOWS = [];   // { x, y, z, c: [r, g, b], r, k, fire }
export const FLAMES = [];  // flame meshes to flicker
const LAMP_COL = [1, 0.62, 0.3], FIRE_COL = [1, 0.48, 0.16];
export function addGlow(x, y, z, o = {}) { const g = { x, y, z, c: o.c ?? (o.fire ? FIRE_COL : LAMP_COL), r: o.r ?? (o.fire ? 13 : 9), k: o.k ?? (o.fire ? 1.6 : 1), fire: !!o.fire, list: o.list ?? null }; (o.list ?? GLOWS).push(g); return g; }
function lampPost(style) {
  const g = new THREE.Group(), wood = km('lampWood', () => E.mat('bark', 0x3a2a1c, { rep: 1 })), iron = km('lampIron', () => E.mat('metal', 0x2a2a2c, { m: 0.8, r: 0.5 }));
  if (style === 'eastern') { // a stone lantern: foot, pillar, firebox and a wide cap
    const st = km('lampStone', () => E.mat('stone', 0x9a968c, { rep: 1, bump: 3 }));
    const parts = [[new THREE.CylinderGeometry(0.34, 0.4, 0.22, 8), st, 0.11], [new THREE.CylinderGeometry(0.12, 0.14, 0.9, 8), st, 0.66], [new THREE.BoxGeometry(0.5, 0.12, 0.5), st, 1.17], [new THREE.BoxGeometry(0.3, 0.32, 0.3), LAMP_GLASS, 1.39], [new THREE.ConeGeometry(0.5, 0.32, 4), st, 1.72], [new THREE.SphereGeometry(0.07, 8, 6), st, 1.92]];
    for (const [geo, m, y] of parts) { const o = new THREE.Mesh(geo, m); o.position.y = y; if (geo.type === 'ConeGeometry') o.rotation.y = Math.PI / 4; g.add(o); }
    g.userData.head = 1.39; return g; }
  const tall = style === 'road' ? 3.2 : 2.7;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, tall, 6), style === 'desert' ? iron : wood); post.position.y = tall / 2; g.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.62), style === 'desert' ? iron : wood); arm.position.set(0, tall - 0.12, 0.28); g.add(arm);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 4), iron); cap.position.set(0, tall - 0.24, 0.55); cap.rotation.y = Math.PI / 4; g.add(cap);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), LAMP_GLASS); box.position.set(0, tall - 0.46, 0.55); g.add(box);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.24), iron); foot.position.set(0, tall - 0.61, 0.55); g.add(foot);
  g.userData.head = tall - 0.46; g.userData.out = 0.55; return g;
}
function brazierModel() { // an iron bowl on three legs with a fire in it
  const g = new THREE.Group(), iron = km('lampIron', () => E.mat('metal', 0x2a2a2c, { m: 0.8, r: 0.5 }));
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.1, 5), iron); const a = i * 2.09; l.position.set(Math.cos(a) * 0.22, 0.52, Math.sin(a) * 0.22); l.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); g.add(l); }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.22, 0.24, 10, 1, true), iron); bowl.material.side = THREE.DoubleSide; bowl.position.y = 1.1; g.add(bowl);
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 7), FIRE_MAT); f.position.y = 1.45; g.add(f); g.userData.flame = f; FLAMES.push(f);
  return g;
}
function logSeat() { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.6, 7), km('woodD', () => E.mat('plank', 0x4a3020, { rep: 1 }))); m.rotation.z = Math.PI / 2; m.position.y = 0.2; return m; }
function stone(w, h, d, c = 0x8a8a84) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), km('stone' + c, () => E.mat('stone', c, { rep: 1, bump: 3 }))); m.castShadow = m.receiveShadow = true; return m; }
function tower() {
  const g = new THREE.Group(), s = km('stoneT', () => E.mat('stone', 0x7a7670, { rep: 2, bump: 3 }));
  const c = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 14, 14), s); c.position.y = 7; c.rotation.z = 0.04; g.add(c);
  for (let i = 0; i < 8; i++) { const b = stone(1.2, 1.2, 0.8, 0x7a7670); const a = (i / 8) * Math.PI * 2; b.position.set(Math.cos(a) * 3.2, 14.4, Math.sin(a) * 3.2); b.rotation.y = -a; g.add(b); }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.3), km('dark', () => new THREE.MeshStandardMaterial({ color: 0x0a0806 }))); door.position.set(0, 1.2, 3.6); g.add(door);
  g.traverse(o => { o.castShadow = o.receiveShadow = true; }); return g;
}
const THEME_COL = { barrow: 0x6e6a62, cave: 0x5a544c, tomb: 0xc8a878, temple: 0x8a9478, ice: 0xb8c8d8, hill: 0x4e6a3a };
// A doorway into the earth: barrow mound, cave mouth, tomb gate or temple steps.
function dungeonDoor(theme) {
  const g = new THREE.Group(), c = THEME_COL[theme] ?? 0x6e6a62;
  if (theme === 'barrow' || theme === 'hill') { const m = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), km('mound' + theme, () => E.mat('grass', theme === 'hill' ? 0x4e7a3a : 0x5a6a36, { rep: 3 }))); m.scale.set(1.3, 0.7, 1); m.position.z = -5; g.add(m); }
  else if (theme === 'cave' || theme === 'ice') { for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(3 + (i % 3), 0), km('rockD' + theme, () => E.mat('stone', c, { rep: 1, bump: 4, flat: true }))); r.position.set((i - 2.5) * 2.6, 2 + (i % 2) * 2, -4 - (i % 3)); g.add(r); } }
  else if (theme === 'temple') { const p = M.pyramid(16); p.position.z = -10; g.add(p); }
  else { for (const s of [-1, 1]) { const o = stone(1.6, 5.5, 1.6, c); o.position.set(s * 2.4, 2.75, 0); g.add(o); } const l = stone(6.6, 1.2, 2, c); l.position.y = 6; g.add(l); const back = stone(8, 7, 6, c); back.position.set(0, 3, -3.6); g.add(back); }
  for (const s of [-1, 1]) { const o = stone(0.9, 3.6, 0.9, c); o.position.set(s * 1.7, 1.8, 0.4); g.add(o); }
  const lin = stone(4.4, 0.8, 1.1, c); lin.position.set(0, 3.9, 0.4); g.add(lin);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), km('dark', () => new THREE.MeshStandardMaterial({ color: 0x050403 }))); dark.position.set(0, 1.7, 0.5); g.add(dark);
  g.traverse(o => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
  return g;
}

// ---------- towns ----------
const STATION_LABEL = { anvil: 'Use the anvil (Smithing)', bench: 'Use the workbench (Crafting)', cauldron: 'Use the cauldron (Alchemy)', enchant: 'Use the soul shrine (Enchanting)', smelter: 'Use the smelter (ore into ingots)' };
function benchModel() {
  const bench = new THREE.Group(), wood = km('benchW', () => E.mat('bark', 0x6a4a2a, { rep: 1 })); const top = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.9), wood); top.position.y = 0.9; bench.add(top);
  for (const [x, z] of [[-0.9, -0.35], [0.9, -0.35], [-0.9, 0.35], [0.9, 0.35]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), wood); l.position.set(x, 0.45, z); bench.add(l); }
  return bench;
}
function smelterModel() { // a squat stone furnace with a glowing mouth and a chimney
  const g = new THREE.Group(), st = E.mat('stone', 0x6a625a, { rep: 1, bump: 4 }), glowM = new THREE.MeshStandardMaterial({ color: 0xff7a20, emissive: 0xff5a10, emissiveIntensity: 3 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 1.3, 10), st); base.position.y = 0.65; g.add(base);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), st); dome.position.y = 1.3; g.add(dome);
  const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.4, 8), st); ch.position.y = 2.5; g.add(ch);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.38, 12, 0, Math.PI), glowM); mouth.position.set(0, 0.35, 1.06); g.add(mouth);
  const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), E.mat('stone', 0x8a5a3a, { rep: 1 })); ore.position.set(0.9, 0.15, 0.7); g.add(ore);
  return g; }
const stationModel = k => k === 'smelter' ? smelterModel() : k === 'anvil' ? M.anvil() : k === 'bench' ? benchModel() : k === 'cauldron' ? M.cauldron() : (() => { const s = M.shrine(0x60c0ff); s.scale.setScalar(0.6); return s; })();
// Lay out a town: buildings in a ring around the square, a central feature, stations by the people who use them.
// Who lives and trades where: shopkeepers get the building nearest them as their shop, other townsfolk a home; the rest are homes of ordinary folk.
function assignHomes(key, T, list, out) {
  const free = [...list], take = (x, z) => { let bi = -1, bd = 1e9; free.forEach((b, i) => { const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; bi = i; } }); return bi >= 0 ? free.splice(bi, 1)[0] : null; };
  const tnpcs = NPCS.filter(n => n.town === key), first = nm => nm.split(',')[0];
  for (const n of [...tnpcs.filter(n => n.shop), ...tnpcs.filter(n => !n.shop)]) { const b = take(T.x + n.at[0], T.z + n.at[1]); if (!b) break; b.owner = n.id; b.shop = n.shop || null; b.label = n.shop ? (SHOPS[n.shop]?.title ?? `${first(n.name)}'s shop`) : `${first(n.name)}'s home`; }
  for (const b of free) { b.owner = null; b.shop = null; b.label = 'A townsfolk home'; b.beds = 2; }
  list.forEach((b, i) => { b.id = `${key}:${b.i ?? i}`; b.style = T.style ?? 'vale'; b.seed = Math.round(b.x * 31 + b.z * 17); b.town = key; out.buildings.push(b); });
}
// For buildings placed by hand: the door is on whichever side faces the town centre.
function doorFacing(b, T, y) {
  let best = null; for (const [lx, lz, h] of [[0, 1, b.hd], [0, -1, b.hd], [1, 0, b.hw], [-1, 0, b.hw]]) { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = lx * c + lz * s, dz = -lx * s + lz * c, px = b.x + dx * (h + 0.8), pz = b.z + dz * (h + 0.8), d = Math.hypot(px - T.x, pz - T.z); if (!best || d < best.d) best = { d, dx, dz, h }; }
  const b2 = { ...b, door: new THREE.Vector3(b.x + best.dx * (best.h + 0.8), y, b.z + best.dz * (best.h + 0.8)), out: new THREE.Vector3(b.x + best.dx * (best.h + 2.2), y, b.z + best.dz * (best.h + 2.2)), outYaw: Math.atan2(best.dx, best.dz) }; return b2; }
function planTown(key, T, out) {
  const P = { key, T, built: false, group: new THREE.Group(), npcs: [], stations: [], boxes: [] };
  const NB = T.size === 'village' ? 5 : 9, r = rng(key.length * 977 + Math.round(T.x));
  for (let i = 0; i < NB; i++) {
    const a = (i / NB) * Math.PI * 2 + 0.3 + (r() - 0.5) * 0.25, R = (T.size === 'village' ? 20 : 27) + r() * 6, x = T.x + Math.cos(a) * R, z = T.z + Math.sin(a) * R;
    if (RD(x, z) < 6) continue;
    const rot = Math.atan2(T.x - x, T.z - z), w = 6 + Math.floor(r() * 4), d = 5 + Math.floor(r() * 2);
    P.boxes.push({ x, z, rot, w, d, i });
  }
  for (const b of P.boxes) { const s = T.style; const hw = s === 'celtic' || s === 'jungle' ? 3.4 : (s === 'norse' || s === 'frost') ? (b.w + 5) / 2 + 0.3 : b.w / 2 + 0.3, hd = s === 'celtic' || s === 'jungle' ? 3.4 : (s === 'norse' || s === 'frost') ? 3.3 : b.d / 2 + 0.3; addBox({ x: b.x, z: b.z, rot: b.rot, hw, hd });
    // the door faces the square
    const dx = Math.sin(b.rot), dz = Math.cos(b.rot); b.door = new THREE.Vector3(b.x + dx * (hd + 0.8), T.h, b.z + dz * (hd + 0.8)); b.out = new THREE.Vector3(b.x + dx * (hd + 2.2), T.h, b.z + dz * (hd + 2.2)); b.outYaw = b.rot; }
  for (const n of NPCS.filter(n => n.town === key)) {
    const x = T.x + n.at[0], z = T.z + n.at[1], g = new THREE.Group(); g.position.set(x, T.h, z); g.rotation.y = Math.atan2(T.x - x, T.z - z);
    const e = { id: n.id, name: n.name, mesh: g, def: n, town: key }; out.npcs.push(e); P.npcs.push(e); addCircle(x, z, 0.5);
    if (n.station) { const ang = g.rotation.y + Math.PI / 2, sx = x + Math.sin(ang) * 2.6, sz = z + Math.cos(ang) * 2.6; const st = { kind: n.station, label: STATION_LABEL[n.station], pos: new THREE.Vector3(sx, T.h, sz), town: T.name, rot: ang }; out.stations.push(st); P.stations.push(st); addCircle(sx, sz, 0.8);
      if (n.station === 'anvil') { const bx = x - Math.sin(ang) * 2.6, bz = z - Math.cos(ang) * 2.6, b = { kind: 'bench', label: STATION_LABEL.bench, pos: new THREE.Vector3(bx, T.h, bz), town: T.name, rot: ang }; out.stations.push(b); P.stations.push(b); addCircle(bx, bz, 0.8);
        const fx = sx + Math.cos(ang) * 3.2, fz = sz - Math.sin(ang) * 3.2, f = { kind: 'smelter', label: STATION_LABEL.smelter, pos: new THREE.Vector3(fx, T.h, fz), town: T.name, rot: ang }; out.stations.push(f); P.stations.push(f); addCircle(fx, fz, 1.2); } }
  }
  if (['sahrun', 'kitsugawa', 'liathmore', 'bhogavati'].includes(key)) { const st = { kind: 'enchant', label: STATION_LABEL.enchant, pos: new THREE.Vector3(T.x + 5, T.h, T.z + 5), town: T.name }; out.stations.push(st); P.stations.push(st); addCircle(T.x + 5, T.z + 5, 1); }
  addCircle(T.x, T.z, 1.6);
  assignHomes(key, T, P.boxes, out);
  fortPlan(T); // walls are laid out now so guards and archers know where the gates and towers are
  return P;
}
// ---------- town defenses ----------
// Capitals get a full wall (stone, timber or plaster by the land's style) with gatehouses where the roads come in and towers
// between; villages get a palisade or low wall with a watchtower at each gate. Walls block people and creatures alike
// (collision circles along the ring); gates are open. Archers stand on the towers (see game.js).
const FORT_STYLE = { vale: 'stone', desert: 'mud', jungle: 'stone', coast: 'stone', eastern: 'plaster', norse: 'timber', frost: 'timber', fen: 'timber', celtic: 'timber' };
export function fortPlan(T, cx = T.x, cz = T.z) {
  if (T.fort) return T.fort; if (T.outlaw) return (T.fort = null);
  const cap = !!T.capital, R = T.fortR ?? (cap ? (T.size === 'village' ? 40 : 47) : T.size === 'village' ? 36 : 35), gates = [];
  for (const road of RG.ROADS) for (let i = 1; i < road.length; i++) { const a = road[i - 1], b = road[i], da = Math.hypot(a[0] - cx, a[1] - cz), db = Math.hypot(b[0] - cx, b[1] - cz);
    if ((da - R) * (db - R) <= 0 && da !== db) { const t = (R - da) / (db - da), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, ang = Math.atan2(z - cz, x - cx); if (!gates.some(g => Math.abs(Math.atan2(Math.sin(g - ang), Math.cos(g - ang))) * R < 14)) gates.push(ang); } }
  if (!gates.length) gates.push(Math.atan2(-cz, -cx)); // at least one way in, facing the middle of the world
  const half = (cap ? 4.2 : 3.4) / R, towers = [];
  for (const g of gates) for (const sd of [-1, 1]) { const a = g + sd * (half + 1.6 / R); towers.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R, top: cap ? 8.2 : 5.4, gate: true }); }
  if (cap) for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2; if (gates.some(g => Math.abs(Math.atan2(Math.sin(g - a), Math.cos(g - a))) * R < 16)) continue; towers.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R, top: 8.2 }); }
  for (const t of towers) t.y = H(t.x, t.z);
  return (T.fort = { R, gates, half, towers, cap, cx, cz, kind: FORT_STYLE[T.style] ?? 'timber' });
}
// Large primitive parts (walls, towers, beams, doors) get texture coordinates measured in metres, so the stone, plaster
// and timber keep their real size instead of one picture stretched across a whole wall.
const PRIM = new Set(['BoxGeometry', 'CylinderGeometry', 'ConeGeometry']), tiled = new WeakMap();
export function tileUV(root, perM = 0.3, only = null) {
  root.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || !PRIM.has(o.geometry?.type) || (only && !only.has(o))) return; const g0 = o.geometry, p = g0.parameters, big = Math.max(p.width ?? 0, p.height ?? 0, p.depth ?? 0, (p.radiusBottom ?? p.radius ?? 0) * 2); if (big < 1.2) return;
    let g = tiled.get(g0); if (!g) { g = g0.clone(); const P = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv, cyl = g0.type !== 'BoxGeometry';
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), nz = Math.abs(N.getZ(i));
        if (cyl && ny < 0.7) { const r = p.radiusBottom ?? p.radius ?? 1; uv.setXY(i, (uv.getX(i)) * Math.PI * 2 * r * perM, y * perM); }
        else if (ny >= nx && ny >= nz) uv.setXY(i, x * perM, z * perM); else if (nx >= nz) uv.setXY(i, z * perM, y * perM); else uv.setXY(i, x * perM, y * perM); }
      uv.needsUpdate = true; tiled.set(g0, g); }
    o.geometry = g; });
}
const fortMats = {};
function fortMat(kind) { return fortMats[kind] ??= kind === 'stone' ? E.mat('stone', 0x8e8a80, { rep: 1, bump: 4 }) : kind === 'mud' ? E.mat('mudbrick', 0xd0b080, { rep: 1, bump: 1.6 }) : kind === 'plaster' ? E.mat('plaster', 0xeae6dc, { rep: 1, bump: 3.5 }) : kind === 'roof' ? E.mat('shingle', 0x3a3a40, { rep: 2 }) : E.mat('bark', 0x5a4232, { rep: 1, bump: 3 }); }
export function buildFort(T, group, circles = null) {
  const before = new Set(group.children); buildFort0(T, group, circles); tileUV(group, 0.3, new Set(group.children.filter(c => !before.has(c))));
}
// Mudbrick walls (Sahrun): thick at the foot and leaning in as they rise, the top edges worn round
const mudG = {};
function slab(w, h, d0, d1, round = 0.12, nx = 8, ny = 10) { // a box w x h whose depth runs from d0 at the foot to d1 at the top, edges softened
  const g = new THREE.BoxGeometry(w, h, 1, nx, ny, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = y / h + 0.5, d = d0 + (d1 - d0) * t, z = p.getZ(i) * d; let x = p.getX(i), yy = y;
    if (t > 0.85) { const k = (t - 0.85) / 0.15; x *= 1 - round * k * k * 0.3 * (Math.abs(p.getZ(i)) > 0.4 ? 1 : 0); } // the crown slumps a little at the faces
    yy -= Math.sin(x * 1.7 + z * 2.3) * 0.04 * (t > 0.9 ? 1 : 0); p.setXYZ(i, x * (1 + Math.sin(y * 2.1 + x) * 0.006), yy, z + Math.sin(y * 3.3 + x * 1.9) * 0.025 * Math.sign(z)); }
  g.computeVertexNormals(); return g; }
const mudSegG = (cap, h) => mudG['s' + cap + h] ??= slab(cap ? 3.75 : 3.1, h + 2, cap ? 2.1 : 1.0, cap ? 1.4 : 0.55);
const mudButG = (cap, h) => mudG['b' + cap + h] ??= (() => { const g = slab(cap ? 1.3 : 0.8, h + 1.6, cap ? 1.9 : 0.9, cap ? 0.5 : 0.25); g.translate(0, -0.2, cap ? 1.05 : 0.5); return g; })();
const mudMerG = cap => mudG['m' + cap] ??= (() => { const s = cap ? 1 : 0.75, a = slab(0.9 * s, 0.55 * s, 0.5 * s, 0.45 * s, 0.1, 4, 3), b = slab(0.5 * s, 0.45 * s, 0.42 * s, 0.36 * s, 0.2, 3, 3); b.translate(0, 0.5 * s, 0); const g = mergeGeometries([a.toNonIndexed(), b.toNonIndexed()]); g.computeVertexNormals(); return g; })(); // stepped merlon
function buildFort0(T, group, circles) {
  const F = fortPlan(T); if (!F) return; const { R, gates, half, cap, cx, cz, kind } = F, h = cap ? 5.2 : kind === 'mud' ? 2.6 : 3.4, m = fortMat(kind === 'timber' ? 'wood' : kind);
  const inGate = a => gates.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < half);
  const step = (cap ? 3.6 : 3) / R, segG = new THREE.BoxGeometry(cap ? 3.75 : 3.1, h + 2, cap ? 1.4 : 0.5), crenG = new THREE.BoxGeometry(0.9, 0.8, cap ? 1.5 : 0.6), tipG = new THREE.ConeGeometry(0.28, 0.7, 6), capG = new THREE.BoxGeometry(cap ? 3.9 : 3.2, 0.35, cap ? 2 : 0.9);
  for (let a = 0; a < Math.PI * 2 - step * 0.5; a += step) { const am = a + step / 2; if (inGate(am)) continue; const x = cx + Math.cos(am) * R, z = cz + Math.sin(am) * R, y = Math.min(H(x, z), H(cx + Math.cos(a) * R, cz + Math.sin(a) * R), H(cx + Math.cos(a + step) * R, cz + Math.sin(a + step) * R)); if (y < WATER + 0.2) continue;
    const seg = new THREE.Mesh(kind === 'mud' ? mudSegG(cap, h) : segG, m); seg.position.set(x, y + h / 2 - 1, z); seg.rotation.y = -am + Math.PI / 2; group.add(seg);
    if (kind === 'mud') { // a buttress on the outer face of every other length of wall, and stepped battlements along the top
      if (Math.round(a / step) % 2 === 0) { const bt = new THREE.Mesh(mudButG(cap, h), m); bt.position.copy(seg.position); bt.rotation.y = seg.rotation.y; bt.translateX(-(cap ? 1.87 : 1.55)); group.add(bt); }
      for (const k of [-1, 0, 1]) { const c2 = new THREE.Mesh(mudMerG(cap), m); c2.position.set(x + Math.sin(am) * k * (cap ? 1.25 : 1.03), y + h + (cap ? 0.2 : 0.15), z - Math.cos(am) * k * (cap ? 1.25 : 1.03)); c2.rotation.y = seg.rotation.y; c2.translateZ(cap ? 0.42 : 0.1); group.add(c2); }
      continue; }
    if (kind === 'timber') for (let k = -1; k <= 1; k++) { const tp = new THREE.Mesh(tipG, m); tp.position.set(x + Math.sin(am) * k * 1.0, y + h + 1.35 - 1, z - Math.cos(am) * k * 1.0); group.add(tp); }
    else if (kind === 'plaster') { const c2 = new THREE.Mesh(capG, fortMat('roof')); c2.position.set(x, y + h + 1.15 - 1, z); c2.rotation.y = seg.rotation.y; group.add(c2); }
    else for (const k of [-1, 1]) { const c2 = new THREE.Mesh(crenG, m); c2.position.set(x + Math.sin(am) * k * 0.95, y + h + 1.4 - 1, z - Math.cos(am) * k * 0.95); c2.rotation.y = seg.rotation.y; group.add(c2); } }
  // collision along the wall, leaving the gates open
  for (let a = 0; a < Math.PI * 2; a += 1.5 / R) { if (inGate(a)) continue; const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R; if (H(x, z) < WATER + 0.2) continue; addCircle(x, z, cap ? 0.95 : 0.6, circles); }
  // towers: gatehouses with a beam over the road (capitals), watchtowers on posts (villages)
  for (const t of F.towers) {
    if (cap) { const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, t.top + 1, kind === 'timber' ? 8 : 12), m); tw.position.set(t.x, t.y + t.top / 2 - 0.5, t.z); group.add(tw);
      const rf = kind === 'stone' || kind === 'mud' ? new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.8, 12), m) : new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.4, 8), fortMat(kind === 'plaster' ? 'roof' : 'wood'));
      rf.position.set(t.x, t.y + t.top + (rf.geometry.type === 'ConeGeometry' ? 1.2 : 0.4), t.z); group.add(rf); addCircle(t.x, t.z, 2.3, circles);
      if (kind === 'mud') { rf.scale.set(1, 0.45, 1); rf.position.y -= 0.2; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, mr = new THREE.Mesh(mudMerG(true), m); mr.position.set(t.x + Math.cos(a) * 2.05, t.y + t.top + 0.45, t.z + Math.sin(a) * 2.05); mr.rotation.y = -a + Math.PI / 2; mr.scale.setScalar(0.85); group.add(mr); } } }
    else { for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, t.top, 6), fortMat('wood')); p.position.set(t.x + dx, t.y + t.top / 2, t.z + dz); group.add(p); }
      const fl = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 2.4), fortMat('wood')); fl.position.set(t.x, t.y + t.top, t.z); group.add(fl);
      const rf = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.3, 4), fortMat(kind === 'plaster' ? 'roof' : 'wood')); rf.position.set(t.x, t.y + t.top + 2.4, t.z); rf.rotation.y = Math.PI / 4; group.add(rf); addCircle(t.x, t.z, 1.4, circles); } }
  if (cap) for (const g of gates) { const a1 = g - half - 1.6 / R, a2 = g + half + 1.6 / R, x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R, x2 = cx + Math.cos(a2) * R, z2 = cz + Math.sin(a2) * R, y = Math.max(H(x1, z1), H(x2, z2));
    const L = Math.hypot(x2 - x1, z2 - z1), beam = new THREE.Mesh(new THREE.BoxGeometry(L, 1.6, 2.2), m); beam.position.set((x1 + x2) / 2, y + 7.2, (z1 + z2) / 2); beam.rotation.y = -Math.atan2(z2 - z1, x2 - x1); group.add(beam);
    // open gate doors swung back against the wall
    for (const [x, z, sd] of [[x1, z1, 1], [x2, z2, -1]]) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.6, 3.2), fortMat('wood')); const inA = Math.atan2(cz - z, cx - x); d.position.set(x + Math.cos(inA) * 2.4, H(x, z) + 2.8, z + Math.sin(inA) * 2.4); d.rotation.y = -g + Math.PI / 2 * 0; group.add(d); } }
}
function buildTown(P, scene) {
  const { T, group } = P, s = T.style;
  for (const b of P.boxes) {
    let m;
    if (s === 'norse' || s === 'frost') m = M.longhouse(b.w + 5, 6);
    else if (s === 'desert') m = M.mudhouse(b.w, b.d, 3 + (b.w % 2) * 0.8);
    else if (s === 'eastern') m = minka(b.w, b.d);
    else if (s === 'coast') m = stilthouse(b.w - 1, b.d);
    else if (s === 'celtic') m = roundhouse(3.4);
    else if (s === 'jungle') m = hut(3.2);
    else m = M.house(b.w, b.d);
    m.position.set(b.x, T.h, b.z); m.rotation.y = b.rot + ((s === 'norse' || s === 'frost') ? Math.PI / 2 : 0); group.add(m);
    // barrels, crates and buckets against the side walls (scanned props)
    const r = rng(Math.round(b.x * 31 + b.z * 17)), kinds = ['wine_barrel_01', 'wooden_crate_01', 'wooden_bucket_01', 'wine_barrel_01'];
    for (const side of [-1, 1]) { if (r() < 0.35) continue; const n = kinds[Math.floor(r() * kinds.length)], o = AS.prop(n); if (!o) continue;
      const hw = (s === 'celtic' || s === 'jungle' ? 3.6 : (s === 'norse' || s === 'frost' ? 3.3 : b.w / 2)) + 0.55, lz = (r() - 0.5) * (s === 'norse' || s === 'frost' ? b.w : b.d) * 0.5, c = Math.cos(b.rot), sn = Math.sin(b.rot);
      const lx = side * hw, x = b.x + lx * c + lz * sn, z = b.z - lx * sn + lz * c; o.position.set(x, H(x, z), z); o.rotation.y = r() * 6.28; group.add(o); addCircle(x, z, 0.4); } }
  // central feature
  if (s === 'eastern') { const t = torii(); t.position.set(T.x, T.h, T.z + 14); group.add(t); }
  else if (s === 'jungle') { const p = M.pyramid(22); p.position.set(T.x, T.h - 0.5, T.z - 34); group.add(p); }
  else if (s === 'desert' && T.size !== 'village') { [[0xb03a2a, -6, 3], [0x2a5aa0, 6, 3], [0xd0a020, -6, -3]].forEach(([c, dx, dz]) => { const st = M.stall(c); st.position.set(T.x + dx, T.h, T.z + dz); st.rotation.y = dx < 0 ? Math.PI / 2 : -Math.PI / 2; group.add(st); }); }
  else if (s === 'celtic') { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, o = stone(0.9, 3 + (i % 2), 0.6); o.position.set(T.x + Math.cos(a) * 7, T.h + 1.5, T.z + Math.sin(a) * 7); o.rotation.y = -a; group.add(o); } }
  buildFort(T, group);
  if ((s === 'norse' || s === 'frost') && T.size !== 'village' && !T.capital) for (let i = 0; i < 56; i++) { const a = (i / 56) * Math.PI * 2; if (Math.abs(Math.sin(a)) < 0.09 || Math.abs(Math.cos(a)) < 0.09) continue; const x = T.x + Math.cos(a) * 40, z = T.z + Math.sin(a) * 40; if (RD(x, z) < 5) continue; const lg = M.palisadeLog(3.6 + (i % 3) * 0.3); lg.position.set(x, H(x, z) - 0.3, z); group.add(lg); }
  const cf = campfire(); cf.position.set(T.x, T.h, T.z); group.add(cf); P.flame = cf.userData.flame;
  addGlow(T.x, T.h + 0.8, T.z, { fire: true });
  // lanterns: by the doors of houses and around the square (fewer in villages)
  { const ls = s === 'eastern' ? 'eastern' : s === 'desert' ? 'desert' : 'wood', every = T.size === 'village' ? 3 : 2, lr = rng(Math.round(T.x * 7 + T.z * 13));
    const put = (x, z, rot) => { if (Math.abs(H(x, z) - T.h) > 1.5) return; const L = lampPost(ls); L.position.set(x, H(x, z), z); L.rotation.y = rot; group.add(L);
      const out = L.userData.out || 0; addGlow(x + Math.sin(rot) * out, H(x, z) + L.userData.head, z + Math.cos(rot) * out); addCircle(x, z, 0.25); };
    P.boxes.forEach((b, i) => { if (i % every) return; const dx = T.x - b.x, dz = T.z - b.z, dl = Math.hypot(dx, dz) || 1, off = Math.max(b.w || 6, b.d || 5) / 2 + 2.2, side = lr() < 0.5 ? -1.6 : 1.6;
      const x = b.x + dx / dl * off - dz / dl * side, z = b.z + dz / dl * off + dx / dl * side; put(x, z, Math.atan2(dx, dz)); });
    const nSq = T.size === 'village' ? 2 : 4; for (let i = 0; i < nSq; i++) { const a = i / nSq * Math.PI * 2 + 0.4, x = T.x + Math.cos(a) * 9, z = T.z + Math.sin(a) * 9; put(x, z, Math.atan2(T.x - x, T.z - z)); } }
  for (const st of P.stations) { const o = stationModel(st.kind); o.position.copy(st.pos); o.rotation.y = st.rot ?? 0; group.add(o); }
  for (const n of P.npcs) { const m = M.buildRace(n.def.race, M.personLook(n.def.id, n.def.race, npcGender(n.def))); n.mesh.add(m); }
  tileUV(group, 0.3);
  group.traverse(o => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
  scene.add(group); for (const n of P.npcs) scene.add(n.mesh); P.built = true;
}

// ---------- places to explore ----------
function poiDecor(p) {
  const g = new THREE.Group(), r = rng(p.seed || 7), y = H(p.x, p.z), at = (o, dx, dz, rot = 0) => { const x = p.x + dx, z = p.z + dz; o.position.set(x, H(x, z), z); o.rotation.y = rot; g.add(o); return o; };
  const theme = DUNGEONS[p.dungeon]?.theme;
  if (p.kind === 'camp') { const c = [0x7a5a3a, 0x5a3a2a, 0x8a7a5a][Math.floor(r() * 3)]; for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); at(tent(c), Math.cos(a) * 7, Math.sin(a) * 7, -a); } const f = at(campfire(), 0, 0); g.userData.flame = f.userData.flame; }
  else if (p.kind === 'ruin') { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; at(M.pillar(i % 2 ? 2 : 4.5, i % 2 === 1), Math.cos(a) * 10, Math.sin(a) * 10, a); } }
  else if (p.kind === 'lair') { for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = 4 + r() * 5, sz = 1 + r() * 1.5, o = AS.prop('namaqualand_boulder_02', sz * 2.4, 0xb8b0a8) ?? new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 0), km('rockL', () => E.mat('stone', 0x6a645c, { rep: 1, bump: 4, flat: true }))); if (!o.geometry.boundingBox) o.scale.y = 0.7; o.rotation.y = r() * 6; o.castShadow = true; at(o, Math.cos(a) * d, Math.sin(a) * d); } }
  else if (p.kind === 'shrine') { const s = M.shrine(0xffe080); at(s, 0, 0); g.userData.orb = s.userData.orb; }
  else if (p.kind === 'stones') { for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, o = stone(1.1, 3.5 + r() * 1.5, 0.7, 0x8a8a84); at(o, Math.cos(a) * 8, Math.sin(a) * 8, -a).position.y += 1.6; } }
  else if (p.kind === 'tower') at(tower(), 0, 0, r() * 6);
  else if (p.kind === 'peak') { for (let i = 0; i < 5; i++) { const o = stone(1.4 - i * 0.2, 0.8, 1.4 - i * 0.2, 0xa8a8a4); at(o, 0, 0).position.y += 0.4 + i * 0.75; } }
  else if (p.kind === 'dungeon') { const d = dungeonDoor(theme); const rot = Math.atan2(-p.x, -p.z); at(d, 0, 0, rot); g.userData.door = new THREE.Vector3(p.x + Math.sin(rot) * 1.2, y, p.z + Math.cos(rot) * 1.2); }
  const gl = g.userData.glows = [];
  if (p.kind === 'camp') addGlow(p.x, y + 0.8, p.z, { fire: true, list: gl });
  else if (p.kind === 'ruin') { const a = r() * 6.28, f = at(campfire(), Math.cos(a) * 4, Math.sin(a) * 4); g.userData.flame = f.userData.flame; for (const k of [-1, 1]) at(logSeat(), Math.cos(a) * 4 + Math.cos(a + 1.57) * 1.6 * k, Math.sin(a) * 4 + Math.sin(a + 1.57) * 1.6 * k, a); addGlow(f.position.x, f.position.y + 0.8, f.position.z, { fire: true, list: gl }); }
  else if (p.kind === 'dungeon' && g.userData.door) { const rot = Math.atan2(-p.x, -p.z); for (const k of [-1, 1]) { const dx = Math.sin(rot) * 3 + Math.cos(rot) * 2.6 * k, dz = Math.cos(rot) * 3 - Math.sin(rot) * 2.6 * k, b = at(brazierModel(), dx, dz); addGlow(b.position.x, b.position.y + 1.5, b.position.z, { fire: true, r: 10, k: 1.2, list: gl }); } }
  if (['camp', 'ruin', 'lair', 'tower'].includes(p.kind)) { const ch = M.chest(); const a = r() * 6.28; at(ch, Math.cos(a) * 3.5, Math.sin(a) * 3.5, r() * 6); g.userData.chest = ch; }
  return g;
}
export function makePlaces(scene) {
  const live = new Map();
  for (const p of POIS) if (!p.core) { p.decorR = 520; }
  return {
    live,
    // Build decorations for places within reach; drop those far behind.
    update(px, pz) {
      for (const p of POIS) { if (p.core) continue; const d = Math.hypot(p.x - px, p.z - pz), has = live.get(p.id);
        if (d < 500 && !has) { const g = poiDecor(p); scene.add(g); const o = { p, g, chest: g.userData.chest, door: g.userData.door, flame: g.userData.flame, orb: g.userData.orb, glows: g.userData.glows || [], circles: [] };
          if (o.chest) addCircle(o.chest.position.x, o.chest.position.z, 0.7, o.circles); if (p.kind === 'tower') addCircle(p.x, p.z, 3.8, o.circles); if (p.kind === 'shrine') addCircle(p.x, p.z, 1.7, o.circles);
          live.set(p.id, o); }
        else if (d > 620 && has) { scene.remove(has.g); has.g.traverse(o => { const fi = FLAMES.indexOf(o); if (fi >= 0) FLAMES.splice(fi, 1); }); has.g.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); }); removeCircles(has.circles); live.delete(p.id); } }
    },
  };
}

// ---------- lampposts along the roads, and campfires at rest stops ----------
// A post every ~110 m on alternating sides (none inside towns, in water or on steep ground), as two instanced meshes,
// and now and then a rest stop off the road with a campfire and logs to sit on.
function nearBox(x, z, pad) { for (const b of boxes) if (Math.abs(x - b.x) < (b.hw || 3) + pad + 3 && Math.abs(z - b.z) < (b.hd || 3) + pad + 3) return true; return false; }
function roadLamps(scene) {
  const spots = [], rests = [], r = rng(911), townNear = (x, z) => Object.values(TOWNS).some(T => Math.hypot(T.x - x, T.z - z) < (T.size === 'village' ? 70 : 110)) || Math.hypot(VIL.x - x, VIL.z - z) < 90;
  let n = 0;
  for (const road of RG.ROADS) { let acc = 55 + r() * 50;
    for (let i = 1; i < road.length; i++) { const [ax, az] = road[i - 1], [bx, bz] = road[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.1) continue; const ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let t = acc; t < L; t += 110) { const side = (n++ % 2) ? 1 : -1, cx = ax + ux * t, cz = az + uz * t, x = cx - uz * 3.6 * side, z = cz + ux * 3.6 * side, y = H(x, z);
        if (y < WATER + 0.6 || townNear(x, z) || E.normalAt(H, x, z).y < 0.88 || nearSite(x, z, 2) || RD(x, z) < 2.4) continue;
        spots.push({ x, y, z, rot: Math.atan2(cx - x, cz - z) });
        if (r() < 0.12) { const fx = cx - uz * 11 * side, fz = cz + ux * 11 * side, fy = H(fx, fz); if (fy > WATER + 0.8 && E.normalAt(H, fx, fz).y > 0.93 && RD(fx, fz) > 6 && !nearSite(fx, fz, 6)) rests.push({ x: fx, y: fy, z: fz, rot: Math.atan2(cx - fx, cz - fz) }); } }
      acc = ((acc - L) % 110 + 110) % 110; } }
  // instanced posts and lanterns
  const proto = lampPost('road'), parts = []; proto.updateMatrixWorld(true); proto.traverse(o => { if (o.isMesh) parts.push(o); });
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const pt of parts) { const im = new THREE.InstancedMesh(pt.geometry, pt.material, spots.length); im.castShadow = pt.material !== LAMP_GLASS; im.receiveShadow = true;
    spots.forEach((s2, i) => { mtx.compose(new THREE.Vector3(s2.x, s2.y, s2.z), q.setFromAxisAngle(up, s2.rot), one).multiply(pt.matrixWorld); im.setMatrixAt(i, mtx); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); scene.add(im); }
  for (const s2 of spots) { addCircle(s2.x, s2.z, 0.22); addGlow(s2.x + Math.sin(s2.rot) * 0.55, s2.y + proto.userData.head, s2.z + Math.cos(s2.rot) * 0.55, { r: 8, k: 0.9 }); }
  for (const rs of rests) addGlow(rs.x, rs.y + 0.8, rs.z, { fire: true });
  return { spots, list: rests, live: new Map(),
    // the rest-stop fires are built only near you
    update(px, pz) { for (const rs of rests) { const d = Math.hypot(rs.x - px, rs.z - pz), has = this.live.get(rs);
      if (d < 380 && !has) { const g = new THREE.Group(), cf = campfire(); g.add(cf); FLAMES.push(cf.userData.flame);
        for (let k = 0; k < 3; k++) { const a = rs.rot + Math.PI / 2 + (k - 1) * 1.3, sx = Math.cos(a) * 2.1, sz = Math.sin(a) * 2.1, s3 = logSeat(); s3.position.set(sx, H(rs.x + sx, rs.z + sz) - rs.y + 0.02, sz); s3.rotation.y = -a; g.add(s3); }
        g.position.set(rs.x, rs.y, rs.z); g.traverse(o => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } }); scene.add(g); const circles = []; addCircle(rs.x, rs.z, 0.9, circles); this.live.set(rs, { g, circles, flame: cf.userData.flame }); }
      else if (d > 460 && has) { scene.remove(has.g); const fi = FLAMES.indexOf(has.flame); if (fi >= 0) FLAMES.splice(fi, 1); removeCircles(has.circles); this.live.delete(rs); } } } };
}

// ---------- the old Vale and the towns ----------
export function buildWorld(scene, { touch = false } = {}) {
  const out = { npcs: [], stations: [], shrines: [], ringMarks: [], chests: [], towns: TOWNS, townPlans: [], buildings: [] };
  out.stream = makeStreamer(scene, { touch }); out.plants = out.stream.plants;
  out.places = makePlaces(scene);
  // village
  const vilB = [];
  [0.35, 1.25, 2.3, 3.5, 4.4, 5.35].forEach((a, i) => {
    const R = 20 + (i % 2) * 3, x = VIL.x + Math.cos(a) * R, z = VIL.z + Math.sin(a) * R, rot = Math.atan2(VIL.x - x, VIL.z - z), w = 6 + (i % 3), d = 5 + (i % 2);
    const h = M.house(w, d); h.position.set(x, VIL.h, z); h.rotation.y = rot; scene.add(h); boxes.push({ x, z, rot, hw: w / 2 + 0.2, hd: d / 2 + 0.2 }); vilB.push(doorFacing({ x, z, rot, hw: w / 2 + 0.2, hd: d / 2 + 0.2, i }, VIL, VIL.h));
  });
  const stoneM = E.mat('stone', 0x8a867e, { rep: 1, bump: 3 });
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 1, 20, 1, true), stoneM); well.material.side = THREE.DoubleSide; well.position.set(VIL.x, VIL.h + 0.5, VIL.z); well.castShadow = true; scene.add(well);
  const wroof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.2, 4), E.mat('bark', 0x5a3a24, { rep: 1 })); wroof.position.set(VIL.x, VIL.h + 3.2, VIL.z); wroof.rotation.y = Math.PI / 4; scene.add(wroof);
  addCircle(VIL.x, VIL.z, 1.5);
  const fx = VIL.x + 7, fz = VIL.z - 6;
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.4, 6), E.mat('bark', 0x3a2a1a)); l.position.set(fx, VIL.h + 0.15, fz); l.rotation.set(Math.PI / 2, i * 1.25, 0); l.rotateX(0.25); scene.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a20, emissiveIntensity: 4, transparent: true, opacity: 0.85 }));
  flame.position.set(fx, VIL.h + 0.7, fz); scene.add(flame);
  const fire = new THREE.PointLight(0xff8a3a, 20, 22, 1.6); fire.position.set(fx, VIL.h + 1.5, fz); addGlow(fx, VIL.h + 0.8, fz, { fire: true }); // not in the scene: the shared glow lights it
  out.fire = { light: fire, flame }; addCircle(fx, fz, 0.9);
  const station = (kind, label, obj, x, z, rot = 0) => { obj.position.set(x, VIL.h, z); obj.rotation.y = rot; scene.add(obj); addCircle(x, z, 0.8); out.stations.push({ kind, label, pos: obj.position, town: 'Harrowmere' }); };
  station('anvil', STATION_LABEL.anvil, M.anvil(), VIL.x - 12, VIL.z - 4, 0.6);
  station('bench', STATION_LABEL.bench, benchModel(), VIL.x - 13, VIL.z + 4, 0.9);
  station('cauldron', STATION_LABEL.cauldron, M.cauldron(), VIL.x + 12, VIL.z + 6);
  const ens = M.shrine(0x60c0ff); ens.scale.setScalar(0.6); station('enchant', STATION_LABEL.enchant, ens, VIL.x + 13, VIL.z - 3);
  const maren = M.elder(); maren.position.set(VIL.x + 4, VIL.h, VIL.z + 5); scene.add(maren); out.npcs.push({ id: 'maren', name: 'Elder Maren', mesh: maren, town: 'harrowmere' });
  const guard = M.RACES.midfolk.build(); guard.position.set(VIL.x - 4, VIL.h, VIL.z - 24); guard.rotation.y = Math.PI; scene.add(guard); out.npcs.push({ id: 'guard', name: 'Tobin, village guard', mesh: guard, town: 'harrowmere' });
  for (const n of NPCS) { if (!['harrowmere', 'ravensholm', 'karumsahr'].includes(n.town)) continue; const T = TOWNS[n.town], m = M.buildRace(n.race, M.personLook(n.id, n.race, npcGender(n))), x = T.x + n.at[0], z = T.z + n.at[1]; m.position.set(x, T.h ?? H(x, z), z); m.rotation.y = Math.atan2(T.x - x, T.z - z); scene.add(m); out.npcs.push({ id: n.id, name: n.name, mesh: m, def: n, town: n.town }); addCircle(x, z, 0.5); }
  addCircle(maren.position.x, maren.position.z, 0.5); addCircle(guard.position.x, guard.position.z, 0.5);
  station('smelter', STATION_LABEL.smelter, smelterModel(), VIL.x - 15, VIL.z, 1.2);
  buildCoreTowns(scene, out, station, vilB);
  // barrow ruins
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, x = BAR.x + Math.cos(a) * 11, z = BAR.z + Math.sin(a) * 11, broken = i % 3 === 1;
    const p = M.pillar(broken ? 1.5 + hash(i, 4) * 1.5 : 4.5, broken); p.position.set(x, H(x, z) - 0.2, z); p.rotation.y = a; scene.add(p); addCircle(x, z, 0.75);
  }
  const mound = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), E.mat('grass', 0x5a6a36, { rep: 3 }));
  mound.position.set(BAR.x, BAR.h - 1.5, BAR.z - 18); mound.scale.set(1.4, 0.8, 1); scene.add(mound); addCircle(BAR.x, BAR.z - 18, 7);
  addGlow(BAR.x, BAR.h + 2.5, BAR.z - 8, { c: [0.38, 0.8, 1], r: 14, k: 1.4 }); // the barrow's cold brazier
  for (const c of [CAMPS[8], CAMPS[14], CAMPS[15]]) for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, x = c.x + Math.cos(a) * 9, z = c.z + Math.sin(a) * 9; const p = M.pillar(i % 2 ? 2 : 5, i % 2 === 1); p.position.set(x, H(x, z) - 0.2, z); scene.add(p); addCircle(x, z, 0.75); }
  // The first fifteen stand in the inner ring; the wider pantheon forms an outer ring around them.
  GODS.forEach((g, i) => {
    const inner = i < 15, n = inner ? 15 : GODS.length - 15, j = inner ? i : i - 15, r = inner ? 17 : 29, a = (j / n) * Math.PI * 2 + (inner ? 0 : Math.PI / n), x = RING.x + Math.cos(a) * r, z = RING.z + Math.sin(a) * r;
    const s = M.shrine(g.color); s.position.set(x, inner ? RING.h : Math.max(H(x, z), WATER + 0.5), z); s.rotation.y = Math.atan2(RING.x - x, RING.z - z); scene.add(s); addCircle(x, z, 1.6);
    s.userData.orb.material = s.userData.orb.material.clone(); const gc = new THREE.Color(g.color), glow = { intensity: 0, g: addGlow(x, s.position.y + 2.6, z, { c: [gc.r, gc.g, gc.b], r: 7, k: 0 }) };
    const om = s.userData.orb.material; out.ringMarks.push({ god: g, orb: s.userData.orb, glow, base: om.emissiveIntensity ?? 1, col: om.color.clone(), em: om.emissive?.clone(), dim: new THREE.Color(0x2a2a30) });
    // the god's own shrine, out in the land of its mythology
    const site = GOD_SITES[g.key], fs = M.shrine(g.color), fy = Math.max(H(site.x, site.z), WATER + 0.5); fs.position.set(site.x, fy, site.z); fs.rotation.y = hash(i, 9) * 6.28; scene.add(fs); addCircle(site.x, site.z, 1.6);
    for (let k = 0; k < 6; k++) { const a2 = k / 6 * Math.PI * 2, px = site.x + Math.cos(a2) * 6.5, pz = site.z + Math.sin(a2) * 6.5; const pl = M.pillar(k % 2 ? 1.6 : 3.2, k % 2 === 1); pl.position.set(px, Math.min(H(px, pz), H(px + 0.6, pz), H(px - 0.6, pz), H(px, pz + 0.6), H(px, pz - 0.6)) - 0.45, pz); scene.add(pl); addCircle(px, pz, 0.75); }
    out.shrines.push({ god: g, pos: fs.position, orb: fs.userData.orb, site });
  });
  const altar = M.pillar(1.2); altar.position.set(RING.x, RING.h, RING.z); scene.add(altar);
  const cr = rng(33);
  for (const c of CAMPS) { if (c.types[0] === 'coatl') continue; const [x, z] = spotNear(c.x, c.z, 6, cr); const ch = M.chest(); ch.position.set(x, H(x, z), z); ch.rotation.y = cr() * 6; scene.add(ch); out.chests.push({ mesh: ch, pos: ch.position, lvl: 1, open: false, camp: c.name }); }
  const [fx2, fz2] = spotNear(PLACES.ruins.x + 6, PLACES.ruins.z + 4, 4, cr); const tab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.12), E.mat('stone', 0xb89a70, { rep: 1, bump: 4 })); tab.position.set(fx2, H(fx2, fz2) + 0.32, fz2); tab.rotation.set(-0.2, 0.6, 0.1); scene.add(tab);
  const tabGlow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); tabGlow.position.copy(tab.position); scene.add(tabGlow);
  out.fetch = { tablet: { mesh: tab, glow: tabGlow, pos: tab.position } };
  // Core towns' lanterns around their squares
  for (const [cx, cz, cy, ls] of [[VIL.x, VIL.z, VIL.h, 'wood'], [TOWNS.ravensholm.x, TOWNS.ravensholm.z, TOWNS.ravensholm.h, 'wood'], [TOWNS.karumsahr.x, TOWNS.karumsahr.z, TOWNS.karumsahr.h, 'desert']])
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.25, rr = i % 2 ? 11 : 15, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; if (nearBox(x, z, 1.2)) continue; const L = lampPost(ls), rot = Math.atan2(cx - x, cz - z), y = H(x, z);
      L.position.set(x, y, z); L.rotation.y = rot; L.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(L); addCircle(x, z, 0.25); addGlow(x + Math.sin(rot) * 0.55, y + L.userData.head, z + Math.cos(rot) * 0.55); }
  out.glows = GLOWS; out.flames = FLAMES; out.rests = roadLamps(scene);
  // Regional towns: laid out now (people and stations have places), built when you come near.
  for (const [k, T] of Object.entries(TOWNS)) { if (['harrowmere', 'ravensholm', 'karumsahr'].includes(k)) continue; out.townPlans.push(planTown(k, T, out)); }
  out.updateTowns = (px, pz) => { for (const P of out.townPlans) { const d = Math.hypot(P.T.x - px, P.T.z - pz); if (!P.built && d < 900) buildTown(P, scene); if (P.built) { const v = d < 1300; if (P.group.visible !== v) { P.group.visible = v; for (const n of P.npcs) n.mesh.visible = v; } } } };
  return out;
}

function buildCoreTowns(scene, out, _st, vilB = []) {
  const R = TOWNS.ravensholm, K = TOWNS.karumsahr;
  const core = { harrowmere: [...vilB], ravensholm: [], karumsahr: [] }, cT = { harrowmere: { ...TOWNS.harrowmere, x: VIL.x, z: VIL.z, style: 'vale' }, ravensholm: { ...R, style: 'norse' }, karumsahr: { ...K, style: 'desert' } };
  const put = (obj, x, z, rot, hw, hd, h) => { obj.position.set(x, h, z); obj.rotation.y = rot; scene.add(obj); boxes.push({ x, z, rot, hw, hd }); let tk = 'harrowmere', bd = 1e9; for (const [k, T] of Object.entries(cT)) { const d = Math.hypot(T.x - x, T.z - z); if (d < bd) { bd = d; tk = k; } } core[tk].push(doorFacing({ x, z, rot, hw, hd, i: 100 + core[tk].length }, cT[tk], h)); };
  const st = (T, kind, obj, dx, dz, rot = 0) => { const x = T.x + dx, z = T.z + dz; obj.position.set(x, T.h, z); obj.rotation.y = rot; scene.add(obj); addCircle(x, z, 0.8); out.stations.push({ kind, label: STATION_LABEL[kind], pos: obj.position, town: T.name }); };
  const inn = M.house(9, 6); put(inn, VIL.x - 17, VIL.z + 22, Math.atan2(17, -22), 4.7, 3.2, VIL.h);
  const farm = M.house(6, 5); put(farm, VIL.x + 30, VIL.z - 14, -1.2, 3.2, 2.7, VIL.h + 0.2);
  const hall = M.longhouse(18, 8); put(hall, R.x, R.z - 18, 0, 9.4, 4.4, R.h);
  [[-16, 4, 1.57], [16, 2, -1.57], [-6, 18, 3.14], [10, 19, 3.14]].forEach(([dx, dz, rot]) => put(M.longhouse(11, 6), R.x + dx, R.z + dz, rot, 5.8, 3.3, R.h));
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; if (Math.abs(Math.sin(a - 0.0)) < 0.08 && Math.cos(a) > 0) continue; if (Math.abs(Math.sin(a)) < 0.08 && Math.cos(a) < 0) continue; const x = R.x + Math.cos(a) * 31, z = R.z + Math.sin(a) * 31; const lg = M.palisadeLog(3.6 + (i % 3) * 0.3); lg.position.set(x, H(x, z) - 0.3, z); scene.add(lg); addCircle(x, z, 0.5); }
  st(R, 'anvil', M.anvil(), -12, -10, 0.4);
  st(R, 'bench', benchModel(), 14, -11, -0.4);
  st(R, 'smelter', smelterModel(), -16, -7, 0.4);
  const fireR = new THREE.PointLight(0xff8a3a, 16, 20, 1.6); fireR.position.set(R.x, R.h + 1.5, R.z); addGlow(R.x, R.h + 0.8, R.z, { fire: true }); addCircle(R.x, R.z, 0.9);
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a20, emissiveIntensity: 4, transparent: true, opacity: 0.85 })); fl.position.set(R.x, R.h + 0.7, R.z); scene.add(fl);
  out.fires = [{ light: fireR, flame: fl }];
  [[-16, -12, 0.3, 7, 6], [16, -14, -0.3, 6, 6], [-18, 10, 2.8, 6, 7], [18, 12, -2.8, 7, 6], [0, -22, 0, 9, 6], [-2, 22, 3.14, 7, 6]].forEach(([dx, dz, rot, w, d]) => put(M.mudhouse(w, d, 3 + (w % 2) * 0.8), K.x + dx, K.z + dz, rot, w / 2 + 0.2, d / 2 + 0.2, K.h));
  [[0xb03a2a, -6, 3], [0x2a5aa0, 6, 3], [0xd0a020, -6, -3], [0x3a8a4a, 6, -3]].forEach(([c, dx, dz]) => { const s = M.stall(c); s.position.set(K.x + dx, K.h, K.z + dz); s.rotation.y = dx < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(s); boxes.push({ x: K.x + dx, z: K.z + dz, rot: s.rotation.y, hw: 1.4, hd: 0.7 }); });
  const kw = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.9, 16), E.mat('stone', 0xc8a878, { rep: 1, bump: 2 })); kw.position.set(K.x, K.h + 0.45, K.z); scene.add(kw); addCircle(K.x, K.z, 1.4);
  st(K, 'cauldron', M.cauldron(), -10, 4);
  const ens = M.shrine(0x60c0ff); ens.scale.setScalar(0.6); st(K, 'enchant', ens, 12, -9);
  for (const [k, list] of Object.entries(core)) assignHomes(k, cT[k], list, out);
  { const fg = new THREE.Group(); TOWNS.harrowmere.fortR = 43; fortPlan(TOWNS.harrowmere, VIL.x, VIL.z); buildFort(TOWNS.harrowmere, fg); TOWNS.karumsahr.fortR = 33; buildFort(TOWNS.karumsahr, fg); scene.add(fg); }
}
export { POIS, DUNGEONS };
