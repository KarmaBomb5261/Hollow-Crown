// The Hollow Crown: playable slice of the Vale of Harrow.
import * as E from './engine.js';
import * as M from './models.js';
import * as W from './world.js';
import * as SK from './skills.js';
import * as IT from './items.js';
import { ENEMIES, bake } from './bestiary.js';
import * as AL from './alchemy.js';
import * as TW from './towns.js';
import * as CT from './content.js';
import { buildDungeon, buildInterior, buildArena } from './dungeon.js';
import * as RG from './regions.js';
import { regionTrads as rtr } from './roster.js';
import { COMPANIONS, STYLE } from './companions.js';
import * as SND from './sounds.js';
import * as IC from './icons.js';
import * as AS from './assets.js';
const THREE = E.THREE, { clamp, lerp, rng } = E, { H, VIL, BAR, RING, WATER, SIZE, HALF } = W;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TOUCH = matchMedia('(pointer:coarse)').matches;
if (TOUCH) document.body.classList.add('touch');

// ---------- renderer and world ----------
const canvas = $('c');
const renderer = E.makeRenderer(canvas, innerWidth, innerHeight, { pixelRatio: Math.min(devicePixelRatio, TOUCH ? 1 : 1.5) });
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x8fb2d8, 0.0014);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.08, 6000); scene.add(camera);
const rig = E.makeSkyRig(scene, renderer);
const post = E.makePost(renderer, scene, camera, innerWidth, innerHeight);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight); });
rig.setHour(9);
let envTex = rig.updateEnv(); scene.environment = envTex;
const water = E.buildWater(scene, 11000, WATER, envTex);
// a deep seabed under the open sea beyond the streamed land, so the far water reads as one even sea
const seabed = new THREE.Mesh(new THREE.PlaneGeometry(11000, 11000), new THREE.MeshBasicMaterial({ color: 0x0c2630, fog: true })); seabed.rotation.x = -Math.PI / 2; seabed.position.y = WATER - 38; scene.add(seabed);
const WD = W.buildWorld(scene, { touch: TOUCH });
WD.stream.update(VIL.x, VIL.z, 0, true); WD.places.update(VIL.x, VIL.z); WD.updateTowns(VIL.x, VIL.z);
const grass = E.makeGrass(scene, TOUCH ? 9000 : 16000);
// ground colour for grass tufts, sampled on a 2 m grid and remembered (the grid shifts with you)
const gTint = new Map(), grassTint = (x, z, out) => { const k = Math.round(x / 2) * 100003 + Math.round(z / 2); let c = gTint.get(k); if (!c) { if (gTint.size > 60000) gTint.clear(); c = W.groundAt(Math.round(x / 2) * 2, Math.round(z / 2) * 2, [0, 0, 0]); gTint.set(k, c); } out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; };
const grassOk = (x, z) => { if (W.inDungeonSpace(x)) return false; const y = H(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > 450) { const w = RG.regionWeights(x, z); if (w[0] + w[3] + w[5] > 0.45) return false; } return y > WATER + 0.6 && y < (Math.max(Math.abs(x), Math.abs(z)) < 450 ? 40 : 60) && W.roadD(x, z) > 2.5 && Math.hypot(x - VIL.x, z - VIL.z) > 12 && Object.values(TW.TOWNS).every(t => Math.hypot(x - t.x, z - t.z) > (t.style === 'desert' ? 34 : t.size === 'town' ? 30 : 18)) && Math.hypot(x - RING.x, z - RING.z) > 22 && E.normalAt(H, x, z).y > 0.8; };

// ---------- persistent state ----------
const S = { char: null, mats: {}, gear: [], pots: { hp: 2, mp: 1, sp: 0 }, eq: Object.fromEntries(IT.EQUIP.map(k => [k, null])), ench: {}, gold: 25, brews: [], known: {}, coat: null,
  Q: { stage: 0, kills: 0, boss: false, crown: false }, gq: {}, tq: {}, picked: {}, days: 0, sold: {}, tracked: 'main', found: {}, cleared: {}, guilds: {}, gcon: {}, dun: {}, opened2: {}, bounty: null, ending: null, hour: 9, opened: [], herbs: [], pos: null, yaw: Math.PI * 0.95, hp: null, mp: null, sp: null, spell: 0, third: false };
const P = { pos: new THREE.Vector3(VIL.x + 2, VIL.h, VIL.z + 12), vy: 0, pitch: 0, ground: true, hp: 100, mp: 80, sp: 100, dead: false, atkT: 0, castT: 0, swingHit: false, blocking: false, crouch: false, dodgeT: 0, dodgeDir: new THREE.Vector3(), ward: 0, wardT: 0, slow: 0, poison: 0, poisonT: 0, sightT: 0, runDist: 0, combatT: 0, buffs: [] };
const C = () => S.char;
const buff = k => { let v = 0; for (const b of P.buffs) if (b.k === k) v += b.mag; return v; };
const A = k => SK.attrVal(S.char, k) + (gearStats().bon.attr[k] || 0) + (k === 'lck' ? buff('luck') : 0);
const SV = k => (k = SK.sk(k), SK.skillVal(S.char, k) + SK.viaAlias(gearStats().bon.skill, k)) + (k === 'smithing' ? buff('smith') : 0) + (k === 'sneak' ? buff('shadow') + (gearStats().fx.sneak || 0) + (S.char ? pk('sneak') : 0) : 0);
const gearById = id => S.gear.find(g => g.id === id);
const W_ = () => gearById(S.eq.weapon) ?? { id: 'fists', base: 'fists', tier: 0, plus: 0, name: 'Fists' };
// Everything worn adds up here: armor, bonuses, rare effects, suit and legendary set bonuses.
let GS = null; const gearDirty = () => { GS = null; };
const EMPTY_GS = { fx: {}, bon: { attr: {}, skill: {} }, armor: 0, heavyK: 0, speed: 0, noise: 1, suit: null, sets: [] };
function gearStats() {
  if (GS) return GS; if (!S.char) return EMPTY_GS;
  const fx = {}, bon = { attr: {}, skill: {} }, sets = {}; let armor = 0, hw = 0, lw = 0, speed = 0, noise = 0;
  const addFx = src => { for (const [k, v] of Object.entries(src || {})) { if (typeof v === 'object') { fx[k] = fx[k] || {}; for (const [a, m] of Object.entries(v)) fx[k][a] = (fx[k][a] ?? 1) * m; } else fx[k] = (fx[k] || 0) + v; } };
  const addBon = b => { if (b.t === 'fx') fx[b.k] = (fx[b.k] || 0) + b.v; else bon[b.t][b.k] = (bon[b.t][b.k] || 0) + b.v; };
  for (const sl of IT.EQUIP) { const g = gearById(S.eq[sl]); if (!g) continue; addFx(IT.rareOf(g)?.fx); for (const b of g.bon || []) addBon(b);
    if (g.gem) for (const k of g.gem.kinds) { const ef = IT.gemEffect(k, g.gem.r, (g.gem.pw ?? 1) * IT.magicMult(g)); if (ef.skill) bon.skill[ef.skill] = (bon.skill[ef.skill] || 0) + ef.amt; } if (g.set) sets[g.set] = (sets[g.set] || 0) + 1;
    if (IT.isArmor(g) && g.base) { armor += IT.armorRating(g); const w = IT.PIECES[g.slot].share; if (g.base === 'heavy') hw += w; else lw += w; speed += IT.ARMORS[g.base].speed * w * (g.base === 'heavy' && IT.ARMORS[g.base].speed < 0 ? 1 - (C()?.skills.heavy ?? 0) / 200 : 1); noise += (IT.ARMORS[g.base].noise - 1) * w; } }
  const body = ['helmet', 'chest', 'greaves', 'boots'].map(k => gearById(S.eq[k])); let suit = null;
  if (body.every(g => g && g.base && g.base === body[0].base && g.tier === body[0].tier)) { suit = IT.SUIT_BONUS[body[0].base](body[0].tier); addFx(suit.fx); }
  if (body.every(g => g && g.style && g.style === body[0].style)) { const ST = IT.STYLES[body[0].style], st = { name: `${ST[body[0].base].name} style`, text: ST.suit.text, fx: ST.suit.fx }; addFx(st.fx); suit = suit ? { name: suit.name + ' + ' + st.name, text: suit.text + '; ' + st.text } : st; }
  const setInfo = [];
  for (const [k, n] of Object.entries(sets)) { const ST = IT.SETS[k]; if (!ST) continue; const act = [], next = [];
    for (const [th, b] of Object.entries(ST.tiers)) { if (n >= +th) { addFx(b.fx); (b.bon || []).forEach(addBon); act.push(`${th}: ${b.text}`); } else next.push(`${th}: ${b.text}`); }
    setInfo.push({ k, name: ST.name, n, act, next }); }
  armor *= 1 + (fx.armorMult || 0);
  GS = { fx, bon, armor, heavyK: hw + lw ? hw / (hw + lw) : 0, speed, noise: 1 + noise, suit, sets: setInfo };
  return GS;
}
const BLESS_FX = ['health', 'stamina', 'frostRes', 'shockRes', 'poisonRes', 'dmgAll'];
function FX() { const f = { ...gearStats().fx }; if (S.char) { for (const k of BLESS_FX) { const b = bless(k); if (b) f[k] = (f[k] || 0) + b; } for (const k of PERK_FX) { const b = pk(k); if (b) f[k] = (f[k] || 0) + b; } } return f; }
const bless = k => SK.blessFx(S.char, k);
const pk = k => SK.perkFx(S.char, k); // skill milestone perks
const PERK_FX = ['health', 'magicka', 'stamina', 'crit', 'regen', 'mregenMult', 'speed', 'dmgAll'];
function derived() {
  const fx = FX(), lvl = C().lvl, st = SK.STARS[C().star] || {};
  return {
    fx, mhp: Math.round(50 + A('end') * 1.5 + A('str') * 0.3 + (lvl - 1) * A('end') * 0.12 + (fx.health || 0) + (st.health || 0)), mmp: Math.round(30 + A('int') * 1.5 + A('wil') * 0.3 + (lvl - 1) * A('int') * 0.05 + bless('magicka') + (fx.magicka || 0) + (st.magicka || 0)), msp: Math.round(50 + A('agi') * 0.5 + A('end') * 0.5 + A('str') * 0.2 + (lvl - 1) * A('end') * 0.05 + (fx.stamina || 0) + (st.stamina || 0)),
    sregen: (8 + A('end') * 0.05 + A('agi') * 0.04) * (1 + pk('sregen')), luck: A('lck') + DF().luck + pk('lootLuck'),
    speed: (3.4 + A('spd') * 0.03) * (1 + bless('speed') + (fx.speed || 0) + (st.speed || 0) + gearStats().speed + buff('swift') / 100),
    run: 1.65 + SV('athletics') * 0.006 + pk('run'), jump: 6.2 + SV('athletics') * 0.035 + pk('jump') + (gearById(S.eq?.boots)?.icarus ? 6 : 0), mregen: (1 + A('wil') * 0.05 + A('int') * 0.01) * (bless('sunRegen') && rig.dayF > 0.5 ? 2 : 1) * (1 + (fx.mregenMult || 0) + (st.mregen || 0)),
    crit: A('lck') / 400 + bless('crit') + (fx.crit || 0) + (st.crit || 0), price: 1.35 - SV('merc') * 0.004 - A('prs') * 0.002 - bless('prices') - pk('prices'),
  };
}
let D = null;

// ---------- player models ----------
let body = null;
function buildBody() { if (body) drop(body); body = M.buildRace(C().race, C().look); M.dress(body, wornArmor()); body.visible = false; scene.add(body); setHandWeapon(); }
// what the player wears, for the third-person body: each armor piece in its metal's colour (light armor in leather tones)
function wornArmor() { const out = []; for (const sl of ['helmet', 'chest', 'greaves', 'boots', 'shield', 'cape']) { const g = S.eq?.[sl] && gearById(S.eq[sl]); if (!g) continue;
  const heavy = g.base === 'heavy' || (sl === 'shield' && g.base !== 'light'); out.push({ slot: sl, heavy, color: sl === 'cape' ? (S.dark ? 0x161010 : S.crown ? 0x4a1a6a : 0x7a2a2a) : heavy ? (IT.TIERS[g.tier ?? 0]?.color ?? 0x8a8d90) : [0x6a4a2a, 0x5a3a22, 0x4a3a2a, 0x3a2a1a][(g.tier ?? 0) % 4] }); } if ((S.dark || S.crown) && !out.some(o => o.slot === 'cape')) out.push({ slot: 'cape', heavy: false, color: S.dark ? 0x161010 : 0x4a1a6a }); return out; }
function compArmor(cd) { const t = IT.TIERS[Math.min(IT.TOP_TIER, IT.tierForLevel(C()?.lvl || 1))].color, heavy = cd.style === 'heavy' || cd.style === 'axe' || cd.style === 'mace';
  return heavy ? [{ slot: 'helmet', heavy: true, color: t }, { slot: 'chest', heavy: true, color: t }, { slot: 'greaves', heavy: true, color: t }, { slot: 'boots', heavy: true, color: t }, ...(cd.style === 'heavy' ? [{ slot: 'shield', heavy: true, color: t }] : [])]
    : [{ slot: 'chest', heavy: false, color: 0x5a3a22 }, { slot: 'boots', heavy: false, color: 0x3a2a1a }, ...(cd.style === 'magic' ? [{ slot: 'cape', color: 0x3a2a6a }] : cd.style === 'bow' ? [{ slot: 'cape', color: 0x3a5a3a }] : [{ slot: 'greaves', heavy: false, color: 0x4a3a2a }])]; }
const fpGroup = new THREE.Group(); camera.add(fpGroup);
function weaponModel(g) {
  const m = (g.kind && M.regionalWeapon(IT.ARMS[g.kind]?.model)) || { sword: () => M.sword(0.8), mace: M.mace, axe: () => M.axe(0.9), spear: M.spear, bow: M.bow, dagger: M.dagger, fists: M.fist, staff: () => M.regionalWeapon('staff') }[g.base]();
  const col = new THREE.Color(IT.TIERS[g.tier].color);
  m.traverse(o => { if (o.isMesh && o.material.metalness > 0.5 && o.material.color.r > 0.5 && o.material.color.g > 0.5) { o.material = o.material.clone(); o.material.color.copy(col); } });
  if (g.rare || S.ench[g.id]) m.traverse(o => { if (o.isMesh && o.material.metalness > 0.5) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(g.rare ? 0x60a0ff : 0xff6020); o.material.emissiveIntensity = 0.35; } });
  return m;
}
// first-person bow: held upright in the left hand with a small cant, an arrow on the string and the right hand at the nock
function fpBow(m) {
  m.updateMatrixWorld(true); const strings = [], box = new THREE.Box3();
  m.traverse(o => { if (!o.isMesh) return; const gp = o.geometry.parameters; if (o.geometry.type === 'CylinderGeometry' && gp.radiusTop <= 0.006) strings.push(o); else box.expandByObject(o); });
  if (!strings.length) return null;
  const st = strings[0], sx = st.position.x, sh = st.geometry.parameters.height * st.scale.y, yc = st.position.y; strings.forEach(o => (o.visible = false));
  const gx = Math.abs(box.max.x - sx) > Math.abs(box.min.x - sx) ? box.max.x : box.min.x, dir = Math.sign(gx - sx) || 1, depth = Math.abs(gx - sx);
  const H_ = new THREE.Group(), sc = 0.74 / Math.max(0.9, sh); m.scale.setScalar(sc); m.rotation.set(0, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
  // put the grip (gx, yc) at the holder origin
  const gp = new THREE.Vector3(gx, yc, 0).applyEuler(m.rotation).multiplyScalar(sc); m.position.copy(gp).negate(); H_.add(m);
  const toH = (x, y) => new THREE.Vector3(x, y, 0).applyEuler(m.rotation).multiplyScalar(sc).add(m.position);
  const top = toH(sx, yc + sh / 2), bot = toH(sx, yc - sh / 2), rest = toH(sx, yc), back = new THREE.Vector3(0, 0, 1);
  const smat = new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.6 }), seg = () => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 4), smat); H_.add(c); return c; };
  const s1 = seg(), s2 = seg();
  const arrow = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 0.8 }), steel = new THREE.MeshStandardMaterial({ color: 0x8a8a90, metalness: 0.8, roughness: 0.35 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.72, 6), wood); shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.36; arrow.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), steel); head.rotation.x = -Math.PI / 2; head.position.z = -0.745; arrow.add(head);
  const fm = new THREE.MeshStandardMaterial({ color: 0xc8c0b0, side: THREE.DoubleSide, roughness: 0.9 });
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.014, 0.08), fm); f.rotation.set(Math.PI / 2, 0, i * Math.PI * 2 / 3); f.position.z = -0.06; f.translateX(0.008); arrow.add(f); }
  H_.add(arrow);
  const sleeve = h => { const c = h.children[1]; if (c) { const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.7, 10), c.material); sl.position.y = -0.62; h.add(sl); } return h; };
  const handL = sleeve(M.fist()); handL.scale.setScalar(0.72); handL.rotation.set(-1.45, 0, -0.55); H_.add(handL);
  const handR = sleeve(M.fist()); handR.scale.setScalar(0.72); H_.add(handR);
  const tmpQ = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const setSeg = (c, a, b) => { const d = b.clone().sub(a), L = d.length(); c.position.copy(a).addScaledVector(d, 0.5); c.scale.set(1, L, 1); c.quaternion.copy(tmpQ.setFromUnitVectors(up, d.normalize())); };
  const pose = (draw, showArrow) => { const nock = rest.clone().addScaledVector(back, draw * 0.4); setSeg(s1, top, nock); setSeg(s2, nock, bot);
    arrow.visible = showArrow; arrow.position.copy(nock); handR.position.copy(nock).add(new THREE.Vector3(0.01, -0.015, 0.01)); handR.rotation.set(-1.5, 0, 0.4 + draw * 0.15); };
  pose(0.25, true); H_.userData.pose = pose; H_.userData.depth = depth * sc;
  return H_;
}
function setHandWeapon() {
  fpGroup.clear(); const g = W_(), m = weaponModel(g);
  let fm = m; if (g.base === 'bow') { const rig = fpBow(m); if (rig) { fm = rig; rig.position.set(-0.1, -0.13, -0.9); rig.rotation.set(0.02, 0.1, 0.3); } else { m.position.set(0.28, -0.32, -0.7); m.rotation.set(0, 0.2, 0.1); } }
  else if (g.base === 'fists') { m.position.set(0.3, -0.38, -0.55); const m2 = M.fist(); m2.position.set(-0.3, -0.38, -0.55); fpGroup.add(m2); }
  else if (g.base === 'spear') { m.position.set(0.3, -0.75, -0.5); m.rotation.set(-1.25, 0, 0); m.scale.setScalar(0.8); }
  else if (g.base === 'staff') { m.position.set(0.4, -0.8, -0.9); m.rotation.set(-0.22, 0, 0.2); m.scale.setScalar(0.62); }
  else { m.scale.setScalar(0.75); m.position.set(0.27, -0.3, -0.48); m.rotation.set(-0.3, 0.2, 0.42); }
  // your own forearm and hand on the grip (sleeve from the chest piece's colour)
  if (!['bow', 'fists'].includes(g.base)) { const lk = C().look ?? {}, sk = typeof lk.skin === 'number' ? lk.skin : (M.LOOKS.skin[C().race]?.[1] ?? 0xd8a888), ch = gearById(S.eq.chest);
    const arm = M.fpArm(sk, ch ? (ch.rare ? 0x5a4a3a : IT.TIERS[ch.tier]?.color ?? 0x4a3a2a) : 0x5a4632); // point the forearm from the hand back toward your right shoulder (down, right, toward you), whatever the weapon's tilt
    const want = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.45, -0.55, 0.7).normalize()); want.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -1.2));
    arm.quaternion.copy(m.quaternion.clone().invert().multiply(want)); arm.scale.setScalar(1 / m.scale.x); m.add(arm); }
  if (body) M.holdWeapon(body, g.base === 'fists' ? null : weaponModel(g), { upright: g.base === 'bow' || g.base === 'spear' || g.base === 'staff' });
  fpGroup.add(fm); fpGroup.userData.w = fm; fpGroup.userData.base = fm.position.clone(); fpGroup.userData.rot = fm.rotation.clone(); fpGroup.userData.sh = null;
  const og = offHand(); fpGroup.userData.off = null;
  if (og) { const om = weaponModel(og); om.scale.setScalar(0.75); om.position.set(-0.27, -0.3, -0.48); om.rotation.set(-0.3, -0.2, -0.42);
    { const lk = C().look ?? {}, sk = typeof lk.skin === 'number' ? lk.skin : (M.LOOKS.skin[C().race]?.[1] ?? 0xd8a888), ch = gearById(S.eq.chest);
      const arm = M.fpArm(sk, ch ? (ch.rare ? 0x5a4a3a : IT.TIERS[ch.tier]?.color ?? 0x4a3a2a) : 0x5a4632); // the left forearm, mirrored
      const want = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.45, -0.55, 0.7).normalize()); want.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.2));
      arm.quaternion.copy(om.quaternion.clone().invert().multiply(want)); arm.scale.setScalar(1 / om.scale.x); om.add(arm); }
    fpGroup.add(om); fpGroup.userData.off = om; fpGroup.userData.obase = om.position.clone(); fpGroup.userData.orot = om.rotation.clone(); }
  if (body) { const p = body.userData.parts; if (p.offW) { p.offW.parent?.remove(p.offW); p.offW = null; } if (og && p.armL) { const hm = weaponModel(og); hm.position.set(0, -0.62, 0.04); hm.rotation.x = Math.PI / 2; p.armL.add(hm); p.offW = hm; } }
  const shg = og ? null : gearById(S.eq.shield);
  if (shg && !['bow', 'spear', 'fists', 'staff'].includes(g.base) && !IT.isTwoHanded(g)) { const heavy = shg.base === 'heavy', col = shg.rare ? 0x6a8a5a : IT.TIERS[shg.tier].color;
    // painted planks under a metal rim and boss (heavy: kite-like steel face)
    const face = heavy ? E.mat('metal', col, { m: 0.85, r: 0.45, bump: 1.5 }) : E.mat('plank', 0x7a5a3a, { rep: 1 }), rimM = E.mat('metal', heavy ? col : 0x7a7d82, { m: 0.9, r: 0.4 });
    const sh = M.shieldModel(heavy, face, rimM);
    sh.rotation.set(0.15, 0.5, 0.05); sh.scale.setScalar(0.9); sh.position.set(-0.56, -0.5, -0.64); fpGroup.add(sh); fpGroup.userData.sh = sh; }
  if (body) { const p = body.userData.parts; if (p.sword) p.armR.remove(p.sword); const hm = weaponModel(g); hm.position.set(0, -0.62, 0.04); hm.rotation.x = Math.PI / 2; p.armR.add(hm); p.sword = hm; }
}

// ---------- enemies ----------
const enemies = [], allies = [];
// Difficulty: enemy health and damage, and a fair reward for the risk (skill learning and loot luck; loot caps still hold).
const DIFF = {
  easy: { name: 'Easy', hp: 0.75, dmg: 0.55, learn: 1, luck: 0, aggro: 0.85, note: 'Enemies have 25% less health and deal 45% less damage.' },
  normal: { name: 'Normal', hp: 1, dmg: 1, learn: 1, luck: 0, aggro: 1, note: 'The intended balance.' },
  hard: { name: 'Hard', hp: 1.3, dmg: 1.5, learn: 1.1, luck: 10, aggro: 1.1, note: 'Enemies have 30% more health and deal 50% more damage. Skills rise 10% faster, +10 luck for loot.' },
  divine: { name: 'Divine', hp: 1.7, dmg: 2.2, learn: 1.2, luck: 25, aggro: 1.25, note: 'Enemies have 70% more health, deal 120% more damage, notice you sooner and strike faster. Skills rise 20% faster, +25 luck for loot.' },
};
const DF = () => DIFF[S.diff] ?? DIFF.normal;
// Past level 20 the player's gear, armor and health grow fast, so enemy damage grows with the player's level too (tuned so a fight at level 40, 60, 80 or 100 takes about as many blows each way as at level 20).
const lvlD = () => Math.max(0, (C()?.lvl ?? 1) - 20), lvlDmgK = () => { const d = lvlD(); return 1 + 0.05 * d + 0.0004 * d * d; }, lvlHpK = () => { const d = lvlD(); return 1 + 0.012 * d + 0.00005 * d * d; };
function enemyLevel(key) { return IT.ENEMY_LVL[key] + Math.floor((C() ? C().lvl - 1 : 0) * 0.4); }
// Where shots land on a foe. Skinned people are measured by their bones: their raw geometry is in another scale, and measuring that put the target ten metres up.
function shotSize(mesh, size) {
  let top = -Infinity; const v = new THREE.Vector3(); mesh.updateMatrixWorld(true);
  mesh.traverse(o => { if (o.isSkinnedMesh) for (const b of o.skeleton.bones) top = Math.max(top, v.setFromMatrixPosition(b.matrixWorld).y); });
  const h = top - mesh.position.y + 0.16; return top > -Infinity ? { h, w: h * 0.95 } : { h: size.y, w: Math.max(size.x, size.z) };
}
// The body's real extent. Box3.setFromObject reads a skinned mesh's raw geometry, which for the scanned
// bodies is far off (30-50 m wide, 4-7 m tall), so projectile hitboxes used to float over many foes.
const _bv = new THREE.Vector3(), _bb = new THREE.Box3();
function bodyBox(root) {
  root.updateMatrixWorld(true); const box = new THREE.Box3();
  root.traverseVisible(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    if (o.isSkinnedMesh && o.skeleton) { o.skeleton.update?.(); const n = o.geometry.attributes.position.count, st = Math.max(1, Math.ceil(n / 600));
      for (let i = 0; i < n; i += st) { o.getVertexPosition(i, _bv); box.expandByPoint(_bv.applyMatrix4(o.matrixWorld)); } return; }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); box.union(_bb);
  });
  if (box.isEmpty()) box.setFromObject(root);
  return box;
}
// Swept test of a shot moving from a to b against an enemy's upright capsule (feet to head), so fast or
// low shots no longer slip past small, tall or low-slung foes between frames.
function shotHits(e, a, b, pad = 0.35) {
  const k = (e.mesh.scale.x || 1) / (e.hs0 || 1), p = e.mesh.position, lo = p.y + (e.hy || 0) * k, hi = lo + (e.hh || e.cy * 1.8) * k, r = (e.hr || e.rad) * k + pad;
  const len = a.distanceTo(b), n = Math.max(1, Math.ceil(len / 0.2));
  if (Math.hypot((a.x + b.x) / 2 - p.x, (a.z + b.z) / 2 - p.z) > r + len / 2 + 0.1) return false;
  for (let i = 1; i <= n; i++) { const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
    const dh = Math.hypot(x - p.x, z - p.z), dy = y < lo ? lo - y : y > hi ? y - hi : 0; if (dh * dh + dy * dy < r * r) return true; }
  return false;
}
// Glowing creatures (wisps, fire spirits, burning wheels...) light the ground around them like a lamp.
// Measured once from how much of the body glows; small glowing eyes do not count.
const glowCache = new Map();
function creatureGlow(mesh, lit) {
  const key = mesh.userData.kindKey; let a = 0, col = null, best = 0; mesh.updateMatrixWorld(true); const sc = new THREE.Vector3();
  mesh.traverse(o => { if (!o.isMesh) return; for (const mt of (Array.isArray(o.material) ? o.material : [o.material])) { const e = mt.emissive, I = (mt.emissiveIntensity ?? 1) * (e ? Math.max(e.r, e.g, e.b) : 0), bc = mt.isMeshBasicMaterial && mt.blending === THREE.AdditiveBlending ? Math.max(mt.color.r, mt.color.g, mt.color.b) : 0, L = Math.max(I, bc); if (L < 0.6) continue;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.getWorldScale(sc); const r = o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z); if (r < 0.08) continue; a += r * r * Math.min(L, 3); if (r * r * L > best) { best = r * r * L; col = (e && I >= bc ? e : mt.color).clone(); } } });
  if (lit) { a = Math.max(a, 0.6); col = col || lit; }
  if (a < 0.25 || !col) return null; const m = Math.max(col.r, col.g, col.b) || 1;
  return { c: [col.r / m, col.g / m, col.b / m], k: Math.min(1.6, 0.5 + a * 0.35), r: Math.min(12, 5 + a * 1.2) };
}
function spawn(key, x, z, camp = null) {
  const def = ENEMIES[key], mesh = bake(def.build());
  const lights = []; mesh.traverse(o => { if (o.isLight) lights.push(o); }); const lit0 = lights[0]?.color?.clone(); lights.forEach(l => l.parent.remove(l)); // creatures glow through the shared glow, not real lights
  scene.add(mesh); mesh.position.set(x, H(x, z), z);
  const box = new THREE.Box3().setFromObject(mesh), size = box.getSize(new THREE.Vector3()), aim = shotSize(mesh, size), hb = bodyBox(mesh), hbS = hb.getSize(new THREE.Vector3());
  const e = { key, def, mesh, camp, L: 1, hp: 1, mhp: 1, dmgK: 1, home: new THREE.Vector2(x, z), state: 'idle', wt: 0, cd: 1, rcd: 2, wind: 0, dead: false, deathT: 0, walk: Math.random() * 5, tx: x, tz: z, hitT: 0,
    cy: aim.h * 0.55, rad: Math.max(0.5, Math.min(2.5, Math.max(size.x, size.z) * 0.35)), shotR: Math.max(0.5, Math.min(2.5, aim.w * 0.35)), hh: Math.max(0.3, hbS.y), hr: Math.max(0.25, Math.min(3, Math.max(hbS.x, hbS.z) * 0.38)), hy: hb.min.y - mesh.position.y, hs0: mesh.scale.x || 1, alt: 0, slow: 0, fear: 0, stun: 0, poison: 0, poisonT: 0, burnT: 0, charge: 0, hostile: !def.peaceful && !def.wild, respawnT: 0 }; e.glow = creatureGlow(mesh, lit0);
  reset(e); enemies.push(e); return e;
}
// Nothing you meet is ever far above you: a creature is held to a few levels over yours (bosses and named foes a little more),
// and one held below its natural level is weakened to match, so a level 3 hero meets a young hydra, not the old one.
const LVL_OVER = e => (e.def.boss ? 5 : e.qid || e.quarry ? 4 : 3);
function reset(e) { e.seenThrough = false; e.sab = null; e.dchk = null; const base = IT.ENEMY_LVL[e.key] || 1, pl = C() ? C().lvl : 1; e.L = e.elder ? (e.rematch ? 120 : Math.min(100, pl + 20)) : Math.max(1, Math.min(130, enemyLevel(e.key) + (e.bonusL || 0), pl + LVL_OVER(e)));
  const gap = e.L - base, k = gap >= 0 ? 1 + 0.12 * gap : Math.max(0.12, (e.L + 2) / (base + 2)), kd = gap >= 0 ? 1 + 0.07 * gap : Math.max(0.2, Math.sqrt((e.L + 2) / (base + 2)));
  e.mhp = Math.max(1, Math.round(e.def.hp * k * lvlHpK() * DF().hp)); e.dmgK = kd * lvlDmgK() * DF().dmg;
  if (e.elder) { e.mhp = Math.round(Math.max(e.mhp, (C() && S.eq ? weaponDamage(W_()) : 20) * 260) * DF().hp); e.dmgK = Math.min(e.dmgK, 3.5); }
  e.hp = e.mhp; }
function rescaleEnemies() { for (const e of enemies) if (!e.dead) { const f = e.hp / e.mhp; reset(e); e.hp = Math.max(1, Math.round(e.mhp * f)); } }
const warden = spawn('warden', BAR.x, BAR.z - 6, W.CAMPS[10]);
{ const c = W.CAMPS[16]; spawn('coatl', c.x, c.z, c); }
// Named foes: a stronger copy of a creature, with its own name.
function nameFoe(e, name, mult = 2.4) { e.def = { ...e.def, name, hp: Math.round(e.def.hp * mult), xp: e.def.xp * 3, behav: { ...(e.def.behav || {}) } }; e.bonusL = (e.bonusL || 0) + 3; reset(e); return e; }
// Places come alive as you approach: their creatures spawn within ~230 m and are put away beyond ~400 m.
const live = new Map();
// Take a model out of the world and give its memory back. (Shapes other models still use are simply sent to the graphics
// card again; the shared scanned bodies stay.) From The Hollow Crown II: long sessions no longer slow down.
function drop(...ms) { for (const m of ms) { if (!m) continue; scene.remove(m); m.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.dispose(); if (o.skeleton.bones.length > 2) return; } else if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); }); } }
function removeEnemy(e) { const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1); drop(e.mesh); const ci = corpses.findIndex(c => c.e === e); if (ci >= 0) { if (corpses[ci].glow) scene.remove(corpses[ci].glow); corpses.splice(ci, 1); } if (targetE === e) targetE = null; }
function poiCleared(p) { if (p.elder) { if (!S.elders?.[p.id]) return false; if (C()?.lvl >= SK.MAX_LEVEL) { const t = S.elderRe?.[p.id]; return t != null && nowT() - t < 7; } return true; } /* beaten elders return for a level 120 rematch once you reach 100, every 7 days */ const t = S.cleared[p.id]; if (t == null) return false; /* a camp you emptied comes back after 6 hours, not 3 days, while a kill quest still needs its creatures */ const lim = p.core ? 1 : (killNeed.size && p.types?.some(k => killNeed.has(p.region + ':' + k) || killNeed.has('*:' + k)) ? 0.25 : 3); return S.days + S.hour / 24 - t < lim; }
let killNeed = new Set();
function killNeedUpdate() { killNeed = new Set(); for (const q of TW.QUESTS) if (q.kind === 'kill' && S.tq?.[q.id]?.state === 'active') killNeed.add((q.region || '*') + ':' + q.target); }
function activatePOI(p) {
  const ents = []; live.set(p.id, ents); if (poiCleared(p)) return;
  const r = rng(Math.round(p.x * 7 + p.z) + (S.days || 0));
  p.types.forEach((k, i) => { const [x, z] = p.water ? W.waterSpot(p.x, p.z, p.r ?? 30, r) : W.spotNear(p.x, p.z, p.r ?? 20, r); const e = spawn(k, x, z, p); e.poi = p; e.bonusL = p.danger || 0; e.respawnT = 1e9; if (p.tame?.includes(k) && ENEMIES[k].beast) e.tame = true; if (p.elder) makeElder(e, p); reset(e); ents.push(e);
    const wk = e.wkey = p.id + ':' + i, w = S.wounds?.[wk]; if (w && nowT() - w.t < 3) { if (w.f <= 0) { e.dead = true; e.deathT = 999; e.state = 'dead'; e.mesh.visible = false; } else e.hp = Math.max(1, Math.round(e.mhp * w.f)); } });
}
// ---------- companions and tamed beasts ----------
const TOWN_KEYS = () => Object.keys(TW.TOWNS).filter(k => (TW.TOWNS[k].style || TW.TOWNS[k].region) && !TW.TOWNS[k].outlaw); // the outlaws' hollow has no watch and no reputation
const compStand = new Map(); // companions waiting in their towns: id -> mesh
const STYLE_W = { blade: 'sword', axe: 'axe', spear: 'spear', mace: 'mace', bow: 'bow', heavy: 'spear', magic: null };
function compMesh(cd) { const m = M.buildRace(cd.race, M.personLook(cd.id, cd.race, cd.gender || 'm')); M.dress(m, compArmor(cd)); const b = STYLE_W[cd.style]; if (b) { const w = weaponModel({ base: b, tier: Math.min(9, Math.floor(C().lvl / 10)), plus: 0 }); M.holdWeapon(m, w, b === 'bow' ? { bow: true } : {}); } return m; }
function compDef(id) { return COMPANIONS.find(c => c.id === id); }
function compStats(st) { const L = C().lvl, S0 = STYLE[st]; return { mhp: Math.round((70 + L * 14) * S0.hp), dmg: (9 + L * 2.4) * S0.dmg }; }
function updateCompanionsWorld(dt) { // the ones not yet with you stand in their towns
  if (!C()) return;
  for (const cd of COMPANIONS) { const T = TW.TOWNS[cd.town]; if (!T) continue; const mine = S.comp?.id === cd.id, d = Math.hypot(T.x + cd.at[0] - P.pos.x, T.z + cd.at[1] - P.pos.z), m = compStand.get(cd.id);
    if (!dun && !mine && d < 150 && !m && !awayId(cd.id)) { const g = compMesh(cd), x = T.x + cd.at[0], z = T.z + cd.at[1]; g.position.set(x, H(x, z), z); g.rotation.y = Math.atan2(-cd.at[0], -cd.at[1]); scene.add(g); compStand.set(cd.id, g); }
    else if (m && (mine || d > 190 || dun || awayId(cd.id))) { drop(m); compStand.delete(cd.id); }
    else if (m) { M.animate(m, dt, { speed: 0 }); } }
  // make sure a recruited companion and a tamed pet walk with you
  if (S.comp && !allies.some(a => a.kind === 'companion')) spawnCompanion();
  if (S.pet && !allies.some(a => a.kind === 'pet')) spawnPet();
}
function spawnCompanion() { const cd = compDef(S.comp.id); if (!cd) { S.comp = null; return; } const st = compStats(cd.style), m = compMesh(cd), p = P.pos.clone().addScaledVector(fwdV(), -2); m.position.set(p.x, H(p.x, p.z), p.z); scene.add(m);
  allies.push({ kind: 'companion', cdef: cd, mesh: m, t: Infinity, hp: st.mhp * (S.comp.hpf ?? 1), mhp: st.mhp, dmg: st.dmg, cd: 0, walk: 0, speed: 6.4, reach: STYLE[cd.style].reach, name: cd.name.split(' ')[0], down: 0 }); }
function spawnPet() { const def = ENEMIES[S.pet.key]; if (!def) { S.pet = null; return; } const m = def.build(), p = P.pos.clone().addScaledVector(fwdV(), -1.5); m.traverse(o => { if (o.isLight) o.visible = false; }); m.position.set(p.x, H(p.x, p.z), p.z); scene.add(m);
  const L = C().lvl, mhp = Math.round(def.hp * (0.8 + L * 0.06) + 40 + L * 8); allies.push({ kind: 'pet', mesh: m, t: Infinity, hp: mhp * (S.pet.hpf ?? 1), mhp, dmg: (def.dmg * 0.7 + 4 + L * 1.6), cd: 0, walk: 0, speed: Math.min(8, def.speed + 1), reach: def.reach + 0.2, name: S.pet.name, down: 0 }); }
// clone a mesh's material(s) (bodies carry an array) and change each copy
function tintMats(o, fn) { const one = !Array.isArray(o.material), l = (one ? [o.material] : o.material).map(m => { const c = m.clone(); fn(c); return c; }); o.material = one ? l[0] : l; }
function hurtAlly(a, n) { if (a.down > 0) return; n *= allyHurtK(); a.hp -= n; a.mesh.traverse(o => { if (o.isMesh && o.visible && !o.userData.fur) { if (!o.userData.hurtM) tintMats(o, () => {}), o.userData.hurtM = 1; const l = Array.isArray(o.material) ? o.material : [o.material]; for (const m of l) m.emissive?.set(0x400000); setTimeout(() => { for (const m of l) m.emissive?.set(0); }, 120); } });
  if (a.hp <= 0) { a.hp = 0; a.down = 20; a.mesh.rotation.z = 1.4; msg(`${a.name} is down! They will rise when they catch their breath.`); } }
function tryTame(e) { // a beaten beast, no stronger than you, can be won over by a skilled hunter
  const ch = clamp(15 + SV('hunt') * 0.6 + A('prs') * 0.2 + (C().lvl - e.L) * 3 - (e.def.wild ? 0 : 15), 5, 90);
  if (Math.random() * 100 >= ch) { e.hostile = true; e.state = 'chase'; train('hunt', 1); return msg(`The ${e.def.name} snaps at your hand. (${Math.round(ch)}% chance)`); }
  if (S.pet) { const old = allies.find(a => a.kind === 'pet'); if (old) { drop(old.mesh); allies.splice(allies.indexOf(old), 1); } msg(`You let ${S.pet.name} go back to the wild.`); }
  S.pet = { key: e.key, name: `your ${e.def.name.toLowerCase()}` }; removeEnemy(e); spawnPet(); train('hunt', 6); msg(`The ${e.def.name} lowers its head. It is yours now and will fight at your side.`, 'gold'); sfx('level');
}
const tameable = e => !e.dead && e.def.beast && !e.def.boss && !e.elder && !e.quarry && !e.qid && !e.tame && e.hp < e.mhp * 0.3 && e.L <= C().lvl + 2 && SV('hunt') >= 20;
function compTalk(a) { SND.voice('greet', { id: a.cdef?.id, gender: a.cdef?.gender ?? 'm', race: a.cdef?.race }, a.mesh?.position);
  const isPet = a.kind === 'pet';
  if (isPet) return dialog(a.name, `Hurt ${Math.round(a.hp)}/${a.mhp}. It watches you, waiting.`, [[a.wait ? 'Come.' : 'Stay here.', () => { a.wait = !a.wait; }], ['Go free.', () => { drop(a.mesh); allies.splice(allies.indexOf(a), 1); msg(`You let ${S.pet.name} go.`); S.pet = null; }], ['Never mind.', null]]);
  const c2 = a.cdef; dialog(c2.name, `${a.wait ? 'Waiting where you left me.' : 'Lead on.'} (${STYLE[c2.style].label}; ${c2.weapon}; health ${Math.round(a.hp)}/${a.mhp})`, [...famOpts({ id: 'comp:' + c2.id, name: c2.name, race: c2.race, gender: c2.gender || 'm', town: c2.town, comp: true }, () => compTalk(a)), [a.wait ? 'Follow me.' : 'Wait here.', () => { a.wait = !a.wait; msg(a.wait ? `${a.name} will wait here.` : `${a.name} follows you.`); }], ['We part ways for now.', () => { drop(a.mesh); allies.splice(allies.indexOf(a), 1); S.comp = null; msg(`${a.name} heads home to ${TW.TOWNS[c2.town].name}. You can ask again there.`); }], ['Never mind.', null]]);
}
function compRecruitTalk(cd) { SND.voice('greet', { id: cd.id, gender: cd.gender ?? 'm', race: cd.race }, compStand.get(cd.id)?.position);
  if (cd.align && (playerPath() !== cd.align || (cd.align === 'light' && mark('dark', 3)))) return dialog(cd.name, cd.refuse, [['Farewell.', null]]);
  const q = (S.compQ ??= {})[cd.id], E = ENEMIES[cd.quest.key];
  if (!q) return dialog(cd.name, `${cd.hook}\n\n${cd.quest.text}`, [['I will do it.', () => { S.compQ[cd.id] = { n: 0, state: 'active' }; S.tracked = 'comp:' + cd.id; msg(`Quest started: prove yourself to ${cd.name.split(' ')[0]} (kill ${cd.quest.n} ${E.name}).`, 'gold'); }], ['Not now.', null]]);
  if (q.state === 'active') return dialog(cd.name, `${q.n} of ${cd.quest.n} ${E.name} so far.`, [['Track this.', () => { S.tracked = 'comp:' + cd.id; }], ['Farewell.', null]]);
  dialog(cd.name, S.comp ? `You already have someone at your side. Part ways with them and I will come.` : `You kept your word. Shall I come with you?`, S.comp ? [['Farewell.', null]] : [['Come with me.', () => { q.state = 'joined'; S.comp = { id: cd.id }; const m = compStand.get(cd.id); if (m) { scene.remove(m); compStand.delete(cd.id); } spawnCompanion(); msg(`${cd.name} joins you.`, 'gold'); sfx('level'); }], ['Not yet.', null]]);
}
function compKill(e) { for (const cd of COMPANIONS) { const q = S.compQ?.[cd.id]; if (q?.state === 'active' && e.key === cd.quest.key && ++q.n >= cd.quest.n) { q.state = 'ready'; msg(`${cd.name.split(' ')[0]} will want to hear of this. Return to ${TW.TOWNS[cd.town].name}.`, 'gold'); } } }

// ---------- crime and reputation ----------
// Each town keeps its own bounty on you (S.crime) and its own opinion of you (S.rep, -100..100).
function townAt(x, z, r = 170) { let best = null, bd = r; for (const k of TOWN_KEYS()) { const T = TW.TOWNS[k], d = Math.hypot(T.x - x, T.z - z); if (d < bd) { bd = d; best = k; } } return best; }
const repOf = t => S.rep?.[t] ?? 0;
function addRep(t, n) { if (!t) return; S.rep ??= {}; const was = repOf(t); S.rep[t] = clamp(was + n, -100, 100); const title = v => v >= 100 ? 'Hero' : v >= 50 ? 'Friend' : null; if (title(S.rep[t]) && title(S.rep[t]) !== title(was)) msg(`${TW.TOWNS[t].name} now calls you ${title(S.rep[t]) === 'Hero' ? 'its Hero' : 'a Friend of the town'}. Its traders give you better prices.`, 'gold'); }
function addCrime(t, gold, what) { if (!t || S.held?.[t]) return; if (S.crown) gold = Math.ceil(gold / 2); if (pk('bountyCut')) gold = Math.ceil(gold * (1 - pk('bountyCut'))); S.crime ??= {}; S.crime[t] = (S.crime[t] || 0) + gold; addRep(t, -Math.ceil(gold / 15) * (mark('light', 1) ? 2 : 1)); msg(`Crime: ${what}. ${TW.TOWNS[t].name} sets a bounty of ${S.crime[t]} gold on you.`, 'gold'); }
const repPrice = t => (1 - clamp(repOf(t), -60, 100) / 600) * (mark('light', 0) ? 0.95 : 1) * (mark('dark', 0) && !S.held?.[t] ? 1.05 : 1) * (S.crown ? (S.crown.rank === 'emperor' ? 0.85 : 0.9) : S.dark && S.held?.[t] ? (S.dark.rank === 'dread' ? 0.85 : 0.9) : 1); // -10% at Hero, +10% when hated
let watchT = 0, watchCool = 0;
function updateWatch(dt) {
  if (!S.crime) return; if ((watchT -= dt) > 0 || dun || uiOpen || P.dead || !C()) return; watchT = 1; if (watchCool > 0) { watchCool -= 1; return; }
  const t = townAt(P.pos.x, P.pos.z, 110), b = t && !S.held?.[t] && S.crime?.[t]; if (!b) return;
  if (enemies.some(e => e.watch && !e.dead && e.state === 'chase')) return;
  if (!P.crouch && P.atkT <= 0) { const wl = 6 + Math.round(C().lvl * 0.8) + Math.min(20, Math.floor(b / 50)); if (Math.random() >= seeThrough(wl, 8)) { watchCool = pk('bountyCut') ? 60 : 40; train('short', 2); if (!S.disgMsg || nowDay() - S.disgMsg > 0.05) { S.disgMsg = nowDay(); msg('The watch looks right past you. (Disguise)'); } return; } }
  watchAsk(t);
}
function watchAsk(t) { const b = S.crime[t];
  watchCool = 45; const T = TW.TOWNS[t], days = Math.min(5, 1 + Math.floor(b / 150)), pc2 = clamp(25 + SV('speech') * 0.6 + A('prs') * 0.3 - b / 10, 5, 90);
  dialog(`${T.name} Watch`, `Halt! You have a bounty of ${b} gold for crimes in ${T.name}. Pay it, or serve your time.`, [
    ...(S.gold >= b ? [[`Pay ${b} gold.`, () => { S.gold -= b; S.crime[t] = 0; frisk(); msg('Bounty paid. The watch lets you go.'); }]] : []),
    [`Go to jail (${days} day${days > 1 ? 's' : ''}).`, () => jail(t, days)],
    [`[Persuade ${Math.round(pc2)}%] It was a misunderstanding.`, () => { train('speech', 2); if (Math.random() * 100 < pc2) { S.crime[t] = Math.round(b / 2); msg(`The watch grumbles and halves your bounty to ${S.crime[t]} gold.`); } else { msg('The watch is not amused.'); watchCool = 2; } }],
    ['Resist arrest!', () => { addCrime(t, 50, 'resisting arrest'); const turned = guardsTurn(t); for (let i = turned; i < 2 + Math.min(3, Math.floor(b / 200)); i++) { const [x, z] = W.spotNear(P.pos.x, P.pos.z, 12); const e = spawn('watchman', x, z, null); e.watch = t; e.hostile = true; e.state = 'chase'; e.respawnT = 1e9; } msg('The watch draws steel!'); }]]);
}
// ---------- guards: town posts and road patrols ----------
// Every town keeps guards at the roads into it and one walking a beat to the square; pairs of guards patrol each long road
// between settlements, back and forth, whether you are watching or not (their place on the road follows the clock).
// They fight hostile creatures near them, stop you if you carry a bounty, and turn on you if you resist arrest.
const GUARDS = []; let guardClock = 0, guardBuilt = false;
const GUARD_LINES = ['Keep to the roads after dark. Things come out of the hills.', 'Move along, traveller.', 'Seen any trouble on the road? Tell the watch.', 'I used to wander like you. Then I took an arrow in the shin. Now I stand here.', 'Bandits have been bold this season. Keep your purse close.', 'Pay your debts and you have nothing to fear from me.', 'The night shift gets the wolves. I get the drunks.'];
function guardPath(pts) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, len: cum[cum.length - 1] }; }
function pathAt(pa, s) { s = clamp(s, 0, pa.len); let i = 1; while (i < pa.cum.length - 1 && pa.cum[i] < s) i++; const a = pa.pts[i - 1], b = pa.pts[i], seg = pa.cum[i] - pa.cum[i - 1] || 1, t = (s - pa.cum[i - 1]) / seg; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]; }
function buildGuards() { guardBuilt = true; const R = rng(424242); buildCaravans();
  for (const k of TOWN_KEYS()) { const T = TW.TOWNS[k], F = T.fort, big = T.size !== 'village', rr = F ? F.R + 2.5 : big ? 52 : 36, gates = [];
    // archers on every tower and gatehouse of a walled town
    if (F) for (const t of F.towers) GUARDS.push({ kind: 'archer', town: k, path: guardPath([[t.x, t.z], [t.x, t.z]]), yaw: Math.atan2(t.x - F.cx, t.z - F.cz), speed: 0, lift: t.top + 0.15 });
    if (F) { const cx = F.cx, cz = F.cz; for (const g of F.gates) gates.push([cx + Math.cos(g) * rr, cz + Math.sin(g) * rr]); }
    else
    for (const road of RG.ROADS) for (let i = 1; i < road.length; i++) { const a = road[i - 1], b = road[i], da = Math.hypot(a[0] - T.x, a[1] - T.z), db = Math.hypot(b[0] - T.x, b[1] - T.z);
      if ((da - rr) * (db - rr) <= 0 && da !== db) { const t = (rr - da) / (db - da), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (!gates.some(g => Math.hypot(g[0] - x, g[1] - z) < 25)) gates.push([x, z]); } }
    if (!gates.length) for (let i = 0; i < 2; i++) { const an = i * Math.PI + 0.6; gates.push([T.x + Math.sin(an) * rr * 0.7, T.z + Math.cos(an) * rr * 0.7]); }
    gates.slice(0, big ? 4 : 2).forEach((g, i) => { const out = Math.atan2(g[0] - T.x, g[1] - T.z), side = (i % 2 ? 1 : -1) * 3.2;
      const gx = g[0] + Math.cos(out) * side, gz = g[1] - Math.sin(out) * side; GUARDS.push({ kind: 'post', town: k, path: guardPath([[gx, gz], [gx, gz]]), yaw: out, speed: 0 }); });
    const g0 = gates[0], into = guardPath([[g0[0], g0[1]], [T.x + (g0[0] - T.x) * 0.25, T.z + (g0[1] - T.z) * 0.25]]);
    GUARDS.push({ kind: 'beat', town: k, path: into, speed: 1.3, off: R() * 100 }); if (big) GUARDS.push({ kind: 'beat', town: k, path: guardPath([[gates[gates.length - 1][0], gates[gates.length - 1][1]], [T.x + (gates[gates.length - 1][0] - T.x) * 0.25, T.z + (gates[gates.length - 1][1] - T.z) * 0.25]]), speed: 1.3, off: R() * 100 }); }
  for (const road of RG.ROADS) { const pa = guardPath(road); if (pa.len < 300) continue; const n = pa.len > 1800 ? 2 : 1;
    for (let i = 0; i < n; i++) { const off = R() * pa.len * 2; for (let j = 0; j < 2; j++) GUARDS.push({ kind: 'patrol', path: pa, speed: 1.6, off: off - j * 2.2, mate: j }); } }
  for (const g of GUARDS) { g.mesh = null; g.fight = null; g.cd = 0; g.pos = new THREE.Vector3(); g.gone = 0; }
}
// ---------- trader caravans ----------
// A caravan from each land walks the road out of its home town and back: a trader, a laden ox and two hired guards.
// They stop while you are close. Their stock is their homeland's: its arms and armor styles, its herbs, its goods.
const CARAVAN_DEFS = [
  { region: 'jotunfell', town: 'kaldheim', name: 'Hallgerd Ice-Road', race: 'hrimborn', gender: 'f', sells: ['goods', 'ingots', 'heavy', 'ingredients'], bio: ['snow', 'high'], blurb: 'Giant-bone charms, glacier steel and furs from Jotunfell.' },
  { region: 'greyfen', town: 'brannoc', name: 'Old Branwen of the Causeway', race: 'sidhe', gender: 'f', sells: ['ingredients', 'pots', 'goods'], bio: ['swamp', 'grave'], blurb: 'Bog herbs, grave flowers and tinctures from the Greyfen.' },
  { region: 'kumohara', town: 'kitsugawa', name: 'Tomoe the Lantern-Seller', race: 'kitsunari', gender: 'f', sells: ['weapons', 'light', 'jewels', 'ingredients'], bio: ['high', 'sacred'], blurb: 'Folded blades, silk armor and mountain roots from Kumohara.' },
  { region: 'hrimmark', town: 'jarnvik', name: 'Grimkel Saltbeard', race: 'hrimborn', sells: ['weapons', 'heavy', 'goods'], bio: ['forest', 'snow'], blurb: 'Bog-iron axes, mail and pelts from the Hrimmark holds.' },
  { region: 'vale', town: 'harrowmere', name: 'Wenna Cartwright', race: 'midfolk', gender: 'f', sells: ['goods', 'pots', 'ingots', 'ingredients'], bio: ['meadow', 'forest'], blurb: 'Bread, ale, tools and meadow herbs from the Vale.' },
  { region: 'sahrun', town: 'sahrun', name: 'Ibrahim of the Thousand Bales', race: 'djinnari', sells: ['jewels', 'light', 'weapons', 'ingredients'], bio: ['desert', 'sacred'], blurb: 'Scimitars, silks, gems and desert resins from Sahrun Reach.' },
  { region: 'tirsidhe', town: 'liathmore', name: 'Fionn the Harper-Trader', race: 'sidhe', sells: ['weapons', 'light', 'ingredients', 'jewels'], bio: ['forest', 'sacred', 'meadow'], blurb: 'Bronze leaf-blades, torcs and sacred herbs from Tir Sidhe.' },
  { region: 'quetzal', town: 'tollan', name: 'Yaretzi Feather-Pack', race: 'itzari', gender: 'f', sells: ['weapons', 'light', 'ingredients'], bio: ['jungle', 'high'], blurb: 'Obsidian clubs, quilted cotton armor and cloud-forest plants from Quetzal Heights.' },
  { region: 'nagaloka', town: 'bhogavati', name: 'Padmini Pearl-Hand', race: 'nagari', gender: 'f', sells: ['jewels', 'weapons', 'ingredients', 'goods'], bio: ['shore', 'water', 'jungle'], blurb: 'Pearls, serpent-steel and lagoon lilies from the Nagaloka Coast.' },
];
const CARAVANS = [];
function buildCaravans() {
  for (const [i, cd] of CARAVAN_DEFS.entries()) { const T = TW.TOWNS[cd.town]; if (!T || !M.RACES[cd.race]) continue;
    // the longest road that starts or ends at the home town; the caravan walks it out and back
    let best = null, bl = 0; for (const road of RG.ROADS) { const a = road[0], b = road[road.length - 1], near = Math.min(Math.hypot(a[0] - T.x, a[1] - T.z), Math.hypot(b[0] - T.x, b[1] - T.z)); if (near > 90) continue; const pa = guardPath(Math.hypot(a[0] - T.x, a[1] - T.z) <= Math.hypot(b[0] - T.x, b[1] - T.z) ? road : [...road].reverse()); if (pa.len > bl) { bl = pa.len; best = pa; } }
    if (!best || best.len < 200) continue; const key = 'caravan_' + cd.region;
    TW.SHOPS[key] = { title: `${cd.name}\u2019s caravan`, blurb: cd.blurb, sells: cd.sells, plants: AL.PLANTS.filter(k => cd.bio.includes(AL.INGREDIENTS[k].biome)), region: cd.region };
    const c = { ...cd, key, path: best, t: (i * 977) % (best.len * 2), mesh: null, ox: null, pos: new THREE.Vector3(), yaw: 0, halt: 0 }; CARAVANS.push(c);
    for (const lag of [-4.5, 4]) GUARDS.push({ kind: 'escort', car: c, lag, path: best, speed: 1, off: 0, mesh: null, fight: null, cd: 0, pos: new THREE.Vector3(), gone: 0 }); }
}
function caravanAt(c, lag = 0) { const L = c.path.len, d = ((c.t + lag) % (2 * L) + 2 * L) % (2 * L), back = d >= L, s = back ? 2 * L - d : d, at = pathAt(c.path, s); if (back) at[2] += Math.PI; return at; }
function packOx() { const g = bake(ENEMIES.aurochs.build()); g.traverse(o => { if (o.isLight) o.visible = false; }); const wood = new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.9 }), cloth = new THREE.MeshStandardMaterial({ color: 0xa08458, roughness: 1 });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.8), wood), b2 = b1.clone(), roll = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.3, 10), cloth);
  b1.position.set(0.55, 1.55, 0); b2.position.set(-0.55, 1.55, 0); roll.rotation.x = Math.PI / 2; roll.rotation.z = Math.PI / 2; roll.position.set(0, 1.95, 0); g.add(b1, b2, roll); return g; }
function updateCaravans(dt) {
  for (const c of CARAVANS) {
    const [hx0, hz0] = caravanAt(c), dP = Math.hypot(hx0 - P.pos.x, hz0 - P.pos.z), fighting = GUARDS.some(g => g.car === c && g.fight);
    c.halt = dP < 9 || fighting || (uiOpen && shopKey === c.key) ? 1 : 0; if (!c.halt) c.t += dt * 1.3;
    const [hx, hz, hy] = caravanAt(c), show = !dun && (dP < 200 || (c.mesh && dP < 240));
    if (!show) { if (c.mesh) { scene.remove(c.mesh, c.ox); c.mesh = c.ox = null; } c.pos.set(hx, 0, hz); continue; }
    if (!c.mesh) { c.mesh = M.buildRace(c.race, M.personLook(c.key, c.race, c.gender || 'm')); c.ox = packOx(); scene.add(c.mesh, c.ox); }
    c.pos.set(hx, H(hx, hz), hz); c.mesh.position.copy(c.pos); c.mesh.rotation.y = c.halt && dP < 9 ? Math.atan2(P.pos.x - hx, P.pos.z - hz) : hy;
    const [ox, oz, oy] = caravanAt(c, -2.2); c.ox.position.set(ox, H(ox, oz), oz); c.ox.rotation.y = oy;
    M.animate(c.mesh, dt, { speed: c.halt ? 0 : 0.6 }); M.animate(c.ox, dt, { speed: c.halt ? 0 : 0.5 });
  }
}
function caravanTalk(c) { SND.voice('greet', { id: c.key, gender: c.gender ?? 'm', race: c.race }, c.mesh?.position ?? c.pos); const R = RG.REGIONS.find(r => r.key === c.region);
  dialog(`${c.name}, caravan trader`, `A caravan out of ${TW.TOWNS[c.town].name}, carrying the goods of ${R?.name || 'far lands'}. ${c.blurb} We move on soon, so buy while the ox is resting.`, [['Show me your wares.', () => openTrade(c.key)], ['Farewell.', null]]); }
// ---------- name tags ----------
// Every person shows their name above their head when you are near (townsfolk, companions, traders, guards, family).
const tagTex = new Map();
const SYM = { m: '\u2642', f: '\u2640' }, symOf = g => SYM[g] ?? '';
function nameTag(text) { let t = tagTex.get(text); if (!t) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 72; x.font = 'bold 44px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,0.85)'; const sy = /[\u2640\u2642]$/.test(text) ? text.slice(-1) : '', nm = sy ? text.slice(0, -2) : text;
    const w = x.measureText(nm).width, ws = sy ? x.measureText(' ' + sy).width : 0, x0 = 256 - (w + ws) / 2; x.textAlign = 'left';
    x.strokeText(nm, x0, 38); x.fillStyle = '#f4e4b8'; x.fillText(nm, x0, 38);
    if (sy) { x.font = 'bold 44px "Segoe UI Symbol", "Apple Symbols", "DejaVu Sans", sans-serif'; x.strokeText(' ' + sy, x0 + w, 38); x.fillStyle = sy === '\u2640' ? '#ff9ec8' : '#8cc8ff'; x.fillText(' ' + sy, x0 + w, 38); } t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; tagTex.set(text, t); }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); sp.scale.set(3.4, 0.48, 1); sp.userData.tag = text; sp.renderOrder = 5; return sp; }
let tagT = 0;
function tagOn(obj, text, h = 2.2) { if (!obj) return; let sp = obj.userData.nameTag; if (!sp || sp.userData.tag !== text) { if (sp) obj.remove(sp); sp = nameTag(text); obj.add(sp); obj.userData.nameTag = sp; } sp.position.set(0, h / (obj.scale.y || 1), 0); const d = obj.getWorldPosition(tmpTag).distanceTo(P.pos); sp.visible = d < 15; }
const tmpTag = new THREE.Vector3();
function updateNameTags(dt) { if ((tagT -= dt) > 0 || !C()) return; tagT = 0.25;
  for (const n of WD.npcs) if (n.mesh?.visible && n.mesh.position.distanceTo(P.pos) < 40) tagOn(n.mesh, (n.name || n.def?.name || '').split(',')[0] + ' ' + symOf(TW.npcGender(n.def ?? n)));
  for (const a of allies) if (a.kind === 'companion' || a.kind === 'pet') tagOn(a.mesh, a.kind === 'pet' ? S.pet?.name || a.name : (a.cdef?.name || a.name) + ' ' + symOf(a.cdef?.gender ?? 'm'), a.kind === 'pet' ? 1.6 : 2.2);
  for (const [id, m] of compStand) tagOn(m, (compDef(id)?.name || id) + ' ' + symOf(compDef(id)?.gender ?? 'm'));
  for (const c of CARAVANS) if (c.mesh) tagOn(c.mesh, c.name + ' ' + symOf(c.gender ?? c.def?.gender ?? 'm'));
  for (const g of GUARDS) if (g.mesh) tagOn(g.mesh, g.car ? 'Caravan Guard' : g.kind === 'patrol' ? 'Road Warden' : S.held?.[g.town] ? 'Wolfshead Guard' : g.kind === 'archer' ? `${TW.TOWNS[g.town]?.name || ''} Archer` : `${TW.TOWNS[g.town]?.name || ''} Guard`, 2.5);
  for (const f of famMeshes()) tagOn(f.mesh, f.name, f.h);
  for (const a of allies) if (a.kind === 'follower') { const r = retList().find(x => x.id === a.ret); if (r) tagOn(a.mesh, `${r.name} ${symOf(r.gender)}`); } }
// ---------- Wolfshead sieges ----------
// From Raider rank the Band will back you in taking villages, and from Reaver rank the walled capitals (once you hold a
// village in that land). March to the town: the watch and its archers defend the walls, Band raiders fight beside you.
// Kill every defender and the town is yours: no watch, no bounties there, and tribute for the hall each day.
// Take every town in Aurenth and you rule it. Townsfolk are never harmed, and every quest still works in a held town.
const siegeOk = t => { const T = TW.TOWNS[t]; if (!T || T.outlaw || S.held?.[t] || lordOf(t)) return false; const r = S.guilds?.wolfshead ?? -1; if (T.capital) return r >= 4 && TOWN_KEYS().some(k => S.held?.[k] && TW.TOWNS[k].region === T.region && !TW.TOWNS[k].capital); return r >= 3; };
function siegeOpts() { const out = [], r = S.guilds?.wolfshead ?? -1; if (r < 3) return out;
  if (S.siege) out.push([`The siege of ${TW.TOWNS[S.siege.town].name}: call it off.`, () => siegeEnd(false, 'You call off the siege.')]);
  else out.push(['[Siege] Which town shall we take?', () => { const list = TOWN_KEYS().filter(siegeOk).sort((a, b) => Math.hypot(TW.TOWNS[a].x - P.pos.x, TW.TOWNS[a].z - P.pos.z) - Math.hypot(TW.TOWNS[b].x - P.pos.x, TW.TOWNS[b].z - P.pos.z)).slice(0, 8);
    dialog('Kesta Wolfshead', list.length ? 'Name it, and the crews will meet you at its gates.' : 'Nothing you are ready for. Villages need a Raider; walls need a Reaver who already holds a village in that land.', [...list.map(t => [`${TW.TOWNS[t].name}${TW.TOWNS[t].capital ? ' (capital)' : ''}`, () => { S.siege = { town: t, state: 'march' }; if (S.crown) { msg(`A ${royalTitle()} who makes war on their own realm is no longer its ruler. Your crown is lost.`); S.crown = null; } { const rg = TW.TOWNS[t].region; if (S.lord?.[rg]) { msg(`Taking up arms against ${RG.REGIONS.find(r => r.key === rg).name} forfeits your title to ${TW.TOWNS[S.lord[rg].seat].name}.`); delete S.lord[rg]; } } S.tracked = 'siege'; msg(`Siege: march on ${TW.TOWNS[t].name}. The crews will meet you there.`, 'gold'); }]), ['Not now.', null]]); }]);
  const trib = Math.round(Object.keys(S.held || {}).reduce((a, k) => a + (TW.TOWNS[k]?.capital ? 120 : 40), 0) * darkK()), days = famToday() - (S.tribDay ?? famToday());
  if (trib && days > 0) out.push([`Collect tribute (${trib * Math.min(days, 7)} gold)`, () => { S.gold += trib * Math.min(days, 7); S.tribDay = famToday(); sfx('pick'); }]); else if (trib && S.tribDay == null) S.tribDay = famToday();
  return out; }
function siegeEnd(won, why) { const sg = S.siege; if (!sg) return; S.held ??= {}; for (const e of enemies.filter(e => e.siegeDef)) removeEnemy(e); for (const a of allies.filter(a => a.kind === 'raider' && a.name === 'Wolfshead raider')) a.t = 0; S.siege = null; if (S.tracked === 'siege') S.tracked = 'main';
  if (won) { S.held[sg.town] = famToday(); if (S.crime) S.crime[sg.town] = 0; for (const k of TOWN_KEYS()) if (k !== sg.town && !S.held[k]) addRep(k, -5); sfx('level');
    msg(`${TW.TOWNS[sg.town].name} falls to the Wolfshead Band! Its watch answers to the hall now, and it pays tribute.`, 'gold');
    if (TOWN_KEYS().every(k => S.held[k])) { msg('Every town in Aurenth flies the wolf\'s head. Return to Kesta: the throne of all Aurenth is waiting.', 'gold'); S.ruler = 1; } }
  else msg(why || 'The siege is broken.', 'bad'); }
function updateSiege(dt) { const sg = S.siege; if (!sg || dun || !C()) return; const T = TW.TOWNS[sg.town], F = T.fort, cx = F?.cx ?? T.x, cz = F?.cz ?? T.z, d = Math.hypot(cx - P.pos.x, cz - P.pos.z), R = F?.R ?? 40;
  if (sg.state === 'march' && d < R + 45) { sg.state = 'fight'; const L = C().lvl, n = T.capital ? 8 : 4;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = R * (0.45 + Math.random() * 0.4), [x, z] = W.spotNear(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, 4); const e = spawn('watchman', x, z, null); e.watch = null; e.siegeDef = sg.town; e.hostile = true; e.state = 'chase'; e.respawnT = 1e9; if (i === 0 && T.capital) nameFoe(e, `Captain of ${T.name}`, 2); }
    for (let i = 0; i < (T.capital ? 5 : 3); i++) { const m = bake(ENEMIES[i % 3 ? 'bandit' : 'marauder'].build()); m.traverse(o => { if (o.isLight) o.visible = false; }); const p = P.pos.clone().add(new THREE.Vector3(Math.cos(i) * 3, 0, Math.sin(i) * 3)); m.position.set(p.x, H(p.x, p.z), p.z); scene.add(m);
      allies.push({ kind: 'raider', mesh: m, t: 900, hp: 200, mhp: 200, dmg: 8 + L * 2, cd: 0, walk: 0, speed: 6, reach: 2.4, name: 'Wolfshead raider' }); }
    msg(`The siege of ${T.name} begins! Kill the defenders.`, 'gold'); }
  if (sg.state === 'fight') { if (d > R + 260) return siegeEnd(false, `You left the field. The siege of ${T.name} is broken.`); if (!enemies.some(e => e.siegeDef === sg.town && !e.dead)) siegeEnd(true); }
}
// ---------- Wolfshead captives ----------
// A dark and optional road for Band members. With binding on (Kesta), beaten fighters (watchmen, bandits, marauders) yield
// and are marched to the Hollow to labour; from Raider rank you can also seize grown townsfolk. Every captive works for the
// Band (gold collected at the pens), but word spreads: bounties, lost standing, escapes and, if the pens grow crowded, revolt.
// Captive quest givers still tell what they know, but their quests pay only experience. Free anyone at any time.
// Captives can never be courted or wed, and spouses, sweethearts, companions and children can never be taken.
const CAP_KEYS = new Set(['watchman', 'bandit', 'banditarcher', 'marauder']);
const capList = () => (S.caps ??= []);
const isCaptive = id => !!id && capList().some(c => c.id === id);
const awayId = id => isCaptive(id) || S.kid?.who.id === id || retList().some(r => r.id === id) || S.rivalBeaten === id; // a captive, or a loved one held for ransom, is not at home
const bandRank = () => S.guilds?.wolfshead ?? -1;
const isCourted = id => (fam().court[id]?.n ?? 0) > 0;
function capOk(d) { return d && !d.child && d.town !== 'wolfshead' && d.guild !== 'wolfshead' && !isSpouse(d.id) && !isCourted(d.id) && !isCaptive(d.id) && !compDef(d.id) && S.kid?.who.id !== d.id; }
function capFighter(e) { // called from kill(): a beaten fighter yields instead of dying
  if (mark('light', 3) || !S.bind || bandRank() < 2 || !CAP_KEYS.has(e.key) || e.qid || e.gmark || e.arena || e.ally) return false;
  const nm = e.def.name.replace(/^(the|a) /i, ''); S.capTotal = (S.capTotal || 0) + 1; capList().push({ id: 'f' + Date.now().toString(36) + Math.floor(Math.random() * 999), name: nm, kind: 'fighter', day: famToday() });
  const t = townAt(e.mesh.position.x, e.mesh.position.z, 600); if (t) addRep(t, -1);
  msg(`The ${nm} yields and is bound for the Hollow's pens.`); return true; }
function capSeize(n) { const d = n.def, t = n.town || d.town, T = TW.TOWNS[t];
  dialog(d.name, 'What is this? Get your hands off me!', [['[Seize] Take them to the Hollow.', () => {
    S.capTotal = (S.capTotal || 0) + 1; capList().push({ id: d.id, name: d.name.split(',')[0], kind: 'named', town: t, day: famToday() });
    if (!S.held?.[t]) { addCrime(t, 400, `abducting ${d.name.split(',')[0]}`); addRep(t, -20); }
    for (const k of TOWN_KEYS()) if (k !== t && TW.TOWNS[k].region === T?.region) addRep(k, -3);
    n.atHome = null; n.house = undefined; S.tracked === 'main'; msg(`${d.name.split(',')[0]} is bound and marched to Wolfshead Hollow.`, 'gold'); }], ['Let them be.', () => npcTalk(n)]]); }
function capFree(c, quiet) { const L = capList(); L.splice(L.indexOf(c), 1);
  if (c.kind === 'named') { (S.excap ??= {})[c.id] = 1; if (c.town) addRep(c.town, 3); if (!quiet) msg(`${c.name} is set free and heads home. Their quests pay in full again.`, 'gold'); }
  else if (!quiet) msg(`The ${c.name} is set free.`); }
function captiveTalk(c) { const d = TW.NPCS.find(x => x.id === c.id); if (!d) return capFree(c, true);
  const back = () => captiveTalk(c), opts = questOpts(d.id, d.name, back);
  for (const q of TW.QUESTS) if (q.kind === 'steal' && q.from === d.id && S.tq[q.id]?.state === 'active') opts.push([`Take ${q.item} from them (${q.title}).`, () => { S.tq[q.id].state = 'ready'; msg(`You take ${q.item}. Return to ${TW.npcName(q.giver)}.`, 'gold'); back(); }]);
  dialog(`${c.name} (captive)`, ['You can take my freedom. You will not take anything else.', 'Ask what you want and let me be.', 'The others say the Band sells people like grain. Is that what I am now?'][Math.floor(Math.random() * 3)] + (opts.length ? '\n\nUnder the guards\u2019 eyes, they tell you what you ask. Work for a captive pays only in experience.' : ''),
    [...opts.slice(0, 8), ['Set them free.', () => capFree(c)], ['Back.', pensTalk]]); }
function pensTalk() { const L = capList(), f = L.filter(c => c.kind === 'fighter'), nm = L.filter(c => c.kind === 'named');
  const owed = Math.floor(S.capGold || 0);
  dialog('The pens', L.length ? `${L.length} captive${L.length > 1 ? 's' : ''} labour in the Band's quarries and fields: ${f.length} beaten fighter${f.length === 1 ? '' : 's'}${nm.length ? ` and ${nm.map(c => c.name).join(', ')}` : ''}. ${L.length >= 6 ? 'The guards mutter that the pens are too full. Crowded pens revolt.' : ''}` : 'The pens stand empty.',
    [...(owed ? [[`Collect the labour money (${owed} gold)`, () => { S.gold += owed; S.capGold = 0; sfx('pick'); pensTalk(); }]] : []),
      ...nm.slice(0, 8).map(c => [`Speak with ${c.name}.`, () => captiveTalk(c)]),
      ...(f.length ? [[`Free the ${f.length} fighter${f.length > 1 ? 's' : ''}.`, () => { for (const c of f) capFree(c, true); msg('The fighters are let go.'); pensTalk(); }]] : []),
      ...(L.length ? [['Free everyone.', () => { for (const c of [...L]) capFree(c, true); msg('The pens are opened. Every captive walks free.', 'gold'); }]] : []), ['Leave.', null]]); }
function capOpts() { const out = [], r = bandRank(); if (r < 2) return out;
  out.push([S.bind ? '[Captives] Stop binding beaten fighters.' : '[Captives] Bind beaten fighters for the pens.', () => { S.bind = !S.bind; msg(S.bind ? 'Beaten watchmen, bandits and marauders will now yield and be bound for the Hollow.' : 'You will no longer take captives in battle.'); }]);
  if (capList().length || S.capGold) out.push(['[Captives] Visit the pens.', pensTalk]);
  return out; }
function capDay() { const L = capList(); if (!L.length) return;
  S.capGold = (S.capGold || 0) + L.reduce((a, c) => a + (c.kind === 'named' ? 25 : 12), 0);
  for (const c of [...L]) if (Math.random() < (c.kind === 'named' ? 0.03 : 0.05)) { capFree(c, true); if (c.kind === 'named' && c.town) addCrime(c.town, 150, `${c.name} escaped and named you to the watch`); msg(`${c.kind === 'named' ? c.name : 'A captive ' + c.name} escaped from the pens.`); }
  if (L.length >= 6 && Math.random() < 0.08 + (L.length - 6) * 0.02) { S.revolt = Math.min(6, Math.ceil(L.length / 2)); msg('Word from the Hollow: the captives have risen and broken the pens!', 'gold'); } }
function updateCaptives() { const n = S.revolt; if (!n || dun) return; const T = TW.TOWNS.wolfshead; if (!T || Math.hypot(T.x - P.pos.x, T.z - P.pos.z) > 110) return;
  S.revolt = 0; for (const c of [...capList()]) capFree(c, true);
  for (let i = 0; i < n; i++) { const a = i / n * 6.28, [x, z] = W.spotNear(T.x + Math.cos(a) * 14, T.z + Math.sin(a) * 14, 3); const e = spawn(i % 2 ? 'bandit' : 'watchman', x, z, null); e.watch = null; e.angry = true; e.hostile = true; e.state = 'chase'; e.respawnT = 1e9; nameFoe(e, 'Rebel captive', 1); }
  msg('The freed captives turn on you!', 'gold'); }

// ---------- kidnappings ----------
// Fame draws knives. The better known you are across the lands, the likelier (still rare) that a gang takes someone you
// love: a spouse, a child, a sweetheart or a companion waiting in town. They are held, never harmed, at a bandit camp.
// Pay the ransom through any townsperson, or break the camp yourself, alone, with hired swords, or with the town watch.
// Children are only held: they never fight and are never in the fight.
function famous() { let n = 0; for (const R of RG.REGIONS) { const best = Math.max(-100, ...TOWN_KEYS().filter(k => TW.TOWNS[k].region === R.key).map(repOf)); if (best >= 25) n++; if (best >= 50) n++; } return n; }
function lovedOnes() { const F = fam(), out = [];
  for (const sp of F.spouses) out.push({ id: sp.id, name: sp.name, kind: 'spouse' });
  for (const k of F.kids) out.push({ id: k.id, name: k.name, kind: 'child' });
  for (const [id, c] of Object.entries(F.court)) if (c.n > 0 && !isSpouse(id)) { const d = TW.NPCS.find(x => x.id === id) || compDef(id); if (d) out.push({ id, name: d.name.split(',')[0], kind: 'sweetheart' }); }
  for (const cd of COMPANIONS) if (S.compQ?.[cd.id]?.state === 'joined' && S.comp?.id !== cd.id && !out.some(o => o.id === cd.id)) out.push({ id: cd.id, name: cd.name, kind: 'companion' });
  return out.filter(o => !isCaptive(o.id)); }
function kidDay() { if (S.kid || famToday() < (S.kidNext ?? 0)) return; const L = lovedOnes(); if (!L.length) return;
  const ch = Math.min(0.05, 0.002 + famous() * 0.0028 + (C().lvl >= 30 ? 0.005 : 0)) * (mark('light', 2) || mark('dark', 2) ? 1.5 : 1); if (Math.random() >= ch) return;
  const who = L[Math.floor(Math.random() * L.length)], home = TW.TOWNS[fam().home] || TW.TOWNS[townAt(P.pos.x, P.pos.z, 3000) || 'harrowmere'];
  const camps = W.POIS.filter(p => p.types?.some(t => CAP_KEYS.has(t) && t !== 'watchman') && !p.core).sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z));
  const p = camps[0]; if (!p) return; const gang = bandRank() >= 0 ? 'The Red Hand, a gang that hates the Wolfshead,' : 'A bandit gang';
  S.kid = { who, poi: p.id, ransom: 150 + C().lvl * 40, t: S.days + S.hour / 24, gang: bandRank() >= 0 ? 'the Red Hand' : 'the bandits' }; famRebuild = true;
  const k = S.kid; if (S.tracked === 'main') S.tracked = 'kidnap';
  dialog('A note, pinned with a knife', `${gang} has taken ${who.name}. ${who.kind === 'child' ? 'The child is fed and kept warm, and will stay so while you behave.' : `${who.name} is unharmed, and stays so if you are sensible.`} Send ${k.ransom} gold through any townsperson, or come and try your luck at ${p.name}.`, kidChoices());
  sfx('hurt'); }
function kidChoices() { const k = S.kid; if (!k) return [['Close.', null]]; const p = W.POIS.find(x => x.id === k.poi), cost = Math.ceil(k.ransom / 3 * Math.max(0.5, 1 - pk('hireCost') - SV('leadership') / 500)), home = fam().home, homeT = TW.TOWNS[home];
  return [...(S.gold >= k.ransom ? [[`Pay the ransom (${k.ransom} gold).`, () => { S.gold -= k.ransom; kidHome('The ransom is paid. ' + k.who.name + ' comes home, shaken but unhurt.'); }]] : []),
    ...(!k.help && S.gold >= cost ? [[`Hire three sellswords to ride with you (${cost} gold).`, () => { S.gold -= cost; k.help = 'merc'; msg(`Three sellswords will meet you at ${p.name}.`, 'gold'); }]] : []),
    ...(!k.help && homeT && repOf(home) >= 50 ? [[`Ask the ${homeT.name} watch for help.`, () => { k.help = 'watch'; msg(`Two of the ${homeT.name} watch will meet you at ${p.name}.`, 'gold'); }]] : []),
    [`I will get ${k.who.name} back myself.`, () => { S.tracked = 'kidnap'; msg(`Rescue ${k.who.name} from ${p.name}.`, 'gold'); }]]; }
function kidHome(text) { const k = S.kid; if (!k) return; S.kid = null; S.kidNext = famToday() + 14; famRebuild = true; if (S.tracked === 'kidnap') S.tracked = 'main';
  for (const a of allies) if (a.kidHelp) a.t = 0; msg(text, 'gold'); sfx('level'); }
function kidOpts() { const k = S.kid; return k ? [[`[Ransom] Send word about ${k.who.name}.`, () => dialog('Ransom', `${k.gang[0].toUpperCase() + k.gang.slice(1)} hold ${k.who.name} at ${W.POIS.find(x => x.id === k.poi)?.name}. They want ${k.ransom} gold.`, kidChoices())]] : []; }
function updateKidnap() { const k = S.kid; if (!k || dun) return; const p = W.POIS.find(x => x.id === k.poi); if (!p) { S.kid = null; return; }
  if ((S.cleared?.[p.id] ?? -1) > k.t) return kidHome(`You break ${p.name}. ${k.who.name} is free, and you see them safely home.`);
  const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z);
  if (k.help && !k.helped && d < 160) { k.helped = 1; const L = C().lvl, merc = k.help === 'merc';
    for (let i = 0; i < (merc ? 3 : 2); i++) { const m = bake(ENEMIES[merc ? (i ? 'bandit' : 'marauder') : 'watchman'].build()); m.traverse(o => { if (o.isLight) o.visible = false; }); const q = P.pos.clone().add(new THREE.Vector3(Math.cos(i * 2) * 3, 0, Math.sin(i * 2) * 3)); m.position.set(q.x, H(q.x, q.z), q.z); scene.add(m);
      allies.push({ kind: 'raider', kidHelp: 1, mesh: m, t: 900, hp: 220, mhp: 220, dmg: 9 + L * 2, cd: 0, walk: 0, speed: 6, reach: 2.4, name: merc ? 'Sellsword' : `${TW.TOWNS[fam().home]?.name || 'Town'} watch` }); }
    msg(merc ? 'Your sellswords fall in beside you.' : 'The watch falls in beside you.'); } }

// ---------- outlaw sweethearts ----------
// A Band member can ask a sweetheart or spouse to ride with the Wolfshead. Some will, won over by trust and time; some
// never will, whoever asks. Those who turn scout marks, fence goods and fight beside you in sieges.
const lawful = id => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 100 < 30; };
function outlawOpts(who, back) { const out = [], r = bandRank(); if (r < 0 || isCaptive(who.id)) return out; S.turned ??= {}; const F = fam(), c = F.court[who.id], sp = isSpouse(who.id);
  if (S.turned[who.id]) { const day = famToday(); if ((S.turnDay?.[who.id] ?? -1) < day) {
      out.push([`[Outlaw] Find me a mark, ${who.name}.`, () => { (S.turnDay ??= {})[who.id] = day; const p = W.POIS.filter(p => !S.found[p.id] && !p.core).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0];
        if (!p) return dialog(who.name, 'I have looked. There is nothing left out there you do not already know.', [['Back.', back]]); revealFog(p.x, p.z, 120); dialog(who.name, `${p.name}. I have watched it for days. It is on your map now.`, [['Good work.', back]]); }]); }
    out.push([`[Outlaw] Fence some goods for me.`, () => openTrade('pell')]); return out; }
  if (!who.comp && !sp && (c?.n ?? 0) < 2) return out;
  if ((S.turnAsk?.[who.id] ?? -1) > famToday()) return out;
  out.push([`[Wolfshead] Ask ${who.name} to ride with the Band.`, () => { (S.turnAsk ??= {})[who.id] = famToday() + 7;
    if (lawful(who.id)) return dialog(who.name, 'I love you. I will not live as a thief, and I will not ask again why you do.', [['I understand.', back]]);
    const ch = clamp(20 + SV('speech') * 0.5 + A('prs') * 0.2 + (sp ? 25 : (c?.n ?? 0) * 6) + r * 5, 10, 90);
    if (Math.random() * 100 < ch) { S.turned[who.id] = 1; train('speech', 3); dialog(who.name, 'All right. If the law never gave us anything, we owe it nothing. I am with you.', [['Welcome to the Band.', back]]); msg(`${who.name} now rides with the Wolfshead.`, 'gold'); }
    else dialog(who.name, 'Not yet. Ask me again when I know you better.', [['In time, then.', back]]); }]);
  return out; }

// ---------- lordship ----------
// The lawful road to land. A capital's steward grants a holding to a friend of the land, for gold, or free to its hero.
// Your seat is a village or town of that land: collect its taxes, set the rate, build walls, guards and a market, and answer
// its people's requests. A town taken by siege is held by force and can never be granted, and besieging a town in a land
// where you hold a title forfeits it.
const lordOf = k => Object.values(S.lord || {}).find(l => l.seat === k);
const lordK = k => { const l = lordOf(k); return l ? 1 + 0.3 * (l.up.guards || 0) : 1; };
const LORD_UP = { walls: ['Strengthen the walls and towers', 'Tower archers hit harder'], guards: ['Train and arm the guard', 'Gate guards hit harder'], market: ['Build up the market', 'More taxes each day'] };
const lordTitle = () => C()?.look?.gender === 'f' ? 'Lady' : 'Lord';
function stewardOf(k) { return TW.NPCS.find(n => n.town === k && !n.shop) || TW.NPCS.find(n => n.town === k); }
function lordPetition(n) { const t = n.town || n.def.town, T = TW.TOWNS[t], R0 = RG.REGIONS.find(r => r.key === T.region); S.lord ??= {};
  if (S.lord[T.region]) return dialog(n.def.name, `You already hold ${TW.TOWNS[S.lord[T.region].seat].name} in ${R0.name}, ${lordTitle()}.`, [['Back.', () => npcTalk(n)]]);
  if (S.held?.[t]) return dialog(n.def.name, 'This city is held by the Wolfshead. There is no law here left to grant you anything.', [['Back.', () => npcTalk(n)]]);
  if ((S.crime?.[t] || 0) > 0) return dialog(n.def.name, 'Settle your bounty first. The crown does not grant land to wanted outlaws.', [['Back.', () => npcTalk(n)]]);
  const rep = repOf(t); if (rep < 50) return dialog(n.def.name, `Land is granted to friends of ${T.name}. Do more for this city first. (You need to be a Friend here: ${rep}/50.)`, [['Back.', () => npcTalk(n)]]);
  const seats = TOWN_KEYS().filter(k => TW.TOWNS[k].region === T.region && !TW.TOWNS[k].capital && !S.held?.[k] && !TW.TOWNS[k].outlaw), price = rep >= 100 ? 0 : 1500 + C().lvl * 50;
  if (!seats.length) return dialog(n.def.name, 'There is no free holding left in this land.', [['Back.', () => npcTalk(n)]]);
  dialog(n.def.name, price ? `The crown will grant you a holding in ${R0.name} for ${price} gold, as is the custom. Which seat would you have?` : `${T.name} owes you more than land. Choose a seat in ${R0.name}, freely granted.`,
    [...seats.slice(0, 8).map(k => [`${TW.TOWNS[k].name}${price ? ` (${price} gold)` : ''}`, () => { if (S.gold < price) return msg('You cannot pay the fee.');
      S.gold -= price; S.lord[T.region] = { seat: k, tax: 1, up: { walls: 0, guards: 0, market: 0 }, day: famToday(), req: null, reqDay: famToday() + 1 }; addRep(k, 10);
      msg(`You are now ${lordTitle()} of ${TW.TOWNS[k].name}. Speak with its steward to run your holding.`, 'gold'); sfx('level'); }]), ['Not now.', () => npcTalk(n)]]); }
function lordReqNew(l) { const T = TW.TOWNS[l.seat], camp = W.POIS.filter(p => !p.core && !p.landmark && p.types?.length >= 2 && !poiCleared(p)).sort((a, b) => Math.hypot(a.x - T.x, a.z - T.z) - Math.hypot(b.x - T.x, b.z - T.z))[0];
  const pick = [{ kind: 'gold', n: 150, text: 'The granary roof fell in. The village asks 150 gold to mend it.' }, { kind: 'wood', n: 6, text: 'Winter is coming. The people ask for 6 heartwood for the hearths.' }, { kind: 'pots', n: 3, text: 'A fever is going round. The healer asks for 3 healing tinctures.' }, camp && { kind: 'camp', poi: camp.id, text: `${camp.name} preys on the roads. The people beg you to break it.` }].filter(Boolean);
  l.req = { ...pick[Math.floor(Math.random() * pick.length)], t: S.days + S.hour / 24, until: famToday() + 6 }; }
function lordReport(n, region) { const l = S.lord[region], T = TW.TOWNS[l.seat], back = () => lordReport(n, region), base = T.newVillage || !T.capital ? 60 : 100;
  const daily = Math.round(base * [0.6, 1, 1.5][l.tax] * (1 + 0.5 * l.up.market)), days = Math.min(7, famToday() - l.day), owed = daily * Math.max(0, days), r = l.req;
  const reqDone = r && ((r.kind === 'gold' && S.gold >= r.n) || (r.kind === 'wood' && (S.mats.wood || 0) >= r.n) || (r.kind === 'pots' && S.pots.hp >= r.n) || (r.kind === 'camp' && (S.cleared?.[r.poi] ?? -1) > r.t));
  dialog(`${n.def.name}, steward`, `${lordTitle()} of ${T.name}. Taxes are ${['low', 'fair', 'high'][l.tax]}: ${daily} gold a day${l.tax === 2 ? ', and the people grumble' : l.tax === 0 ? ', and the people bless your name' : ''}. Walls ${l.up.walls}/3, guard ${l.up.guards}/3, market ${l.up.market}/3.${r ? `\n\nA request: ${r.text}` : ''}`,
    [...(owed ? [[`Collect the taxes (${owed} gold).`, () => { S.gold += owed; l.day = famToday(); sfx('pick'); back(); }]] : []),
      ...(r ? [[reqDone ? `Answer the request.` : `About the request${r.kind === 'camp' ? ' (track it)' : ''}.`, () => { if (!reqDone) { if (r.kind === 'camp') { S.pin = null; const p = W.POIS.find(x => x.id === r.poi); revealFog(p.x, p.z, 80); msg(`Break ${p.name}; it is on your map.`); } return back(); }
        if (r.kind === 'gold') S.gold -= r.n; if (r.kind === 'wood') addMat('wood', -r.n); if (r.kind === 'pots') S.pots.hp -= r.n; l.req = null; l.reqDay = famToday() + 3; addRep(l.seat, 8); S.gold += r.kind === 'camp' ? 200 : 0; if (C().lvl < SK.MAX_LEVEL) { C().lvlPts += SK.lvlNeed(C().lvl) / 12; levelReady(); } msg(`The people of ${T.name} cheer their ${lordTitle().toLowerCase()}.`, 'gold'); sfx('level'); back(); }]] : []),
      ['Set the tax rate.', () => dialog(n.def.name, 'Low taxes win hearts; high taxes fill coffers and cost goodwill.', [['Low', 0], ['Fair', 1], ['High', 2]].map(([t, v]) => [t, () => { l.tax = v; back(); }]))],
      ...Object.entries(LORD_UP).filter(([k]) => l.up[k] < 3).map(([k, [lab, eff]]) => { const cost = [600, 1200, 2000][l.up[k]]; return [`${lab} (${cost} gold): ${eff.toLowerCase()}.`, () => { if (S.gold < cost) return msg('Not enough gold.'); S.gold -= cost; l.up[k]++; msg(`${T.name}: ${lab.toLowerCase()}, level ${l.up[k]}.`, 'gold'); back(); }]; }),
      ['Farewell.', null]]); }
function lordDay() { for (const l of Object.values(S.lord || {})) { if (l.tax === 0) addRep(l.seat, 1); if (l.tax === 2) addRep(l.seat, -2);
  if (l.req && famToday() > l.req.until) { l.req = null; l.reqDay = famToday() + 2; addRep(l.seat, -3); msg(`The people of ${TW.TOWNS[l.seat].name} feel ignored by their ${lordTitle().toLowerCase()}.`); }
  if (!l.req && famToday() >= (l.reqDay ?? 0)) lordReqNew(l); } }
function lordOpts(n) { const t = n.town || n.def.town, T = TW.TOWNS[t], out = []; if (!T || !C()) return out; const st = stewardOf(t);
  if (st?.id !== n.def.id) return out;
  if (T.capital) out.push([`[Lordship] Ask about a holding in this land.`, () => lordPetition(n)]);
  const reg = Object.keys(S.lord || {}).find(r => S.lord[r].seat === t); if (reg) out.unshift([`[Lordship] Steward, your report.`, () => lordReport(n, reg)]);
  return out; }
// ---------- the crown ----------
// The top of the lawful road. Hold a lordship in every land of Aurenth and win great renown, and the lords will crown you
// King or Queen at any capital. Win the love of every land and finish the tale of the Hollow Crown, and you are raised to
// Emperor or Empress. Never while the Wolfshead holds towns in your name: the lords will not crown a conqueror.
// The crown pays a royal treasury, can call the royal guard, lowers prices and halves bounties, and people greet you by title.
const crownRenown = () => RG.REGIONS.reduce((a, R) => { const v = TOWN_KEYS().filter(k => TW.TOWNS[k].region === R.key).map(repOf); return a + clamp(v.length ? Math.max(...v) : 0, 0, 100); }, 0);
const CROWN_NEED = { king: 450, emperor: 800 };
const storyDone = () => TW.QUESTS.filter(q => q.main).every(q => S.tq[q.id]?.state === 'complete');
const royalTitle = (rank = S.crown?.rank) => { const f = C()?.look?.gender === 'f'; return rank === 'emperor' ? (f ? 'Empress' : 'Emperor') : rank === 'king' ? (f ? 'Queen' : 'King') : ''; };
const royalAddress = () => S.crown ? (S.crown.rank === 'emperor' ? 'Your Imperial Majesty' : 'Your Majesty') : '';
function crownCheck() { const lords = RG.REGIONS.filter(R => S.lord?.[R.key]).length, ren = crownRenown(), held = Object.keys(S.held || {}).length;
  return { lords, all: lords === RG.REGIONS.length, ren, held, king: lords === RG.REGIONS.length && ren >= CROWN_NEED.king && !held && !S.ruler && !S.dark, emperor: S.crown?.rank === 'king' && ren >= CROWN_NEED.emperor && storyDone() && !held && !S.ruler && !!S.rivalBeaten }; }
function coronation(rank, who) { S.crown = { rank, day: famToday(), paid: famToday(), guardDay: -1 };
  const t = royalTitle(rank), nm = C().name || 'Wanderer';
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; burst(P.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3, 2 + Math.random() * 2, Math.sin(a) * 3)), [0xffd040, 0xffffff, 0xd04040][i % 3], 1.4); }
  for (const n of WD.npcs) if (n.mesh?.visible && n.def && n.mesh.position.distanceTo(P.pos) < 30) SND.voice('cry', { id: n.def.id, gender: TW.npcGender(n.def), race: n.def.race }, n.mesh.position, 0.5);
  sfx('level'); if (body) M.dress(body, wornArmor()); msg(`Long live ${t} ${nm}!`, 'gold');
  dialog(who, rank === 'emperor' ? `The banners of every land are lowered before you. The Hollow Crown is quiet at last, and the lords of Aurenth, all of them, bend the knee.\n\nRise, ${nm}, ${t} of Aurenth.` : `The lords of every land have spoken, and none spoke against you. The circlet is set upon your brow before the gathered city.\n\nRise, ${nm}, ${t} of Aurenth.`, [[`Long live the realm.`, null]]); }
function crownOpts(n) { const t = n.town || n.def.town, T = TW.TOWNS[t], out = []; if (!T?.capital || !C() || stewardOf(t)?.id !== n.def.id) return out; const ck = crownCheck();
  if (S.crown) { const daily = S.crown.rank === 'emperor' ? 400 : 200, days = Math.min(7, famToday() - S.crown.paid);
    if (days > 0) out.push([`[Crown] The royal treasury (${daily * days} gold).`, () => { S.gold += daily * days; S.crown.paid = famToday(); sfx('pick'); msg(`The treasury pays ${daily * days} gold.`, 'gold'); }]);
    if (S.crown.guardDay < famToday()) out.push(['[Crown] Summon the royal guard.', () => { S.crown.guardDay = famToday(); royalGuard(); }]);
    if (S.crown.rank === 'king' && ck.emperor) out.push(['[Crown] Accept the imperial crown.', () => coronation('emperor', n.def.name)]); }
  else if (ck.all) out.push([`[Crown] Ask to be crowned.`, () => { if (ck.king) return coronation('king', n.def.name);
    dialog(n.def.name, ck.held || S.ruler ? 'The lords will not crown a warlord. While the Wolfshead holds towns in your name, there is no throne for you.' : `You hold land in every corner of Aurenth, but the realm must love you first. (Renown ${ck.ren} of ${CROWN_NEED.king}: be a Friend or Hero to a town in every land.)`, [['Back.', () => npcTalk(n)]]); }]);
  return out; }
function royalGuard() { const L = C().lvl; for (let i = 0; i < 3; i++) { const m = bake(ENEMIES.watchman.build()); m.traverse(o => { if (o.isLight) o.visible = false; }); const q = P.pos.clone().add(new THREE.Vector3(Math.cos(i * 2.1) * 3, 0, Math.sin(i * 2.1) * 3)); m.position.set(q.x, H(q.x, q.z), q.z); m.scale.multiplyScalar(1.05); scene.add(m);
    allies.push({ kind: 'raider', mesh: m, t: 600, hp: 320 + L * 12, mhp: 320 + L * 12, dmg: 12 + L * 2.5, cd: 0, walk: 0, speed: 6.5, reach: 2.4, name: 'Royal Guard' }); }
  msg('Three of the royal guard fall in at your side for the next while.', 'gold'); }
// ---------- the dark crown ----------
// The Wolfshead mirror of the royal road. Hold every capital and Kesta's crews raise you to the Wolf Throne as Wolf King or
// Wolf Queen; hold every town in Aurenth and you are hailed Dread Emperor or Dread Empress. It can never be worn with the
// royal crown. Tribute grows, a raider guard answers your call, and frightened townsfolk give way on price.
const darkTitle = (rank = S.dark?.rank) => { const f = C()?.look?.gender === 'f'; return rank === 'dread' ? (f ? 'Dread Empress' : 'Dread Emperor') : rank === 'wolf' ? (f ? 'Wolf Queen' : 'Wolf King') : ''; };
const darkCheck = () => { const ks = TOWN_KEYS(), caps = ks.filter(k => TW.TOWNS[k].capital); const allCaps = caps.every(k => S.held?.[k]), allTowns = ks.every(k => S.held?.[k]);
  return { caps: caps.filter(k => S.held?.[k]).length, capN: caps.length, towns: ks.filter(k => S.held?.[k]).length, townN: ks.length, wolf: allCaps && !S.crown, dread: allTowns && !S.crown && !!S.rivalBeaten }; };
const darkK = () => (S.dark ? (S.dark.rank === 'dread' ? 1.2 : 1.1) : 1) * (mark('dark', 3) ? 1.1 : 1);
function darkCoronation(rank) { S.dark = { rank, day: famToday(), guardDay: S.dark?.guardDay ?? -1 }; const t = darkTitle(rank), nm = C().name || 'Wanderer'; for (const k of Object.keys(S.lord || {})) delete S.lord[k];
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; burst(P.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3, 1.5 + Math.random() * 2.5, Math.sin(a) * 3)), [0xb01010, 0x200808, 0xff4020][i % 3], 1.5); }
  for (let i = 0; i < 5; i++) SND.voice('cry', { id: 'raider' + i, gender: i % 3 ? 'm' : 'f', race: 'midfolk' }, P.pos.clone().add(new THREE.Vector3(Math.cos(i) * 6, 0, Math.sin(i) * 6)), 0.6);
  SND.creature('howl', P.pos.clone().add(new THREE.Vector3(10, 0, 0)), 1); if (body) M.dress(body, wornArmor()); msg(`All hail the ${t}!`, 'gold');
  dialog('Kesta Wolfshead', rank === 'dread' ? `Every gate in Aurenth is ours. Every bell rings for you, whether its ringer likes it or not. The crews raise their blades and howl your name.\n\nKneel to no one, ${nm}. You are the ${t}.` : `Every capital flies the wolf's head. The crews drag a throne of black iron into the hall and set you upon it.\n\nThe lands will learn your name, ${nm}, ${t}.`, [['Let them fear.', null]]); }
function darkOpts() { const out = []; if (bandRank() < 0) return out; const ck = darkCheck();
  if (!S.dark && (ck.wolf || (S.ruler && TOWN_KEYS().every(k => S.held?.[k])))) out.push(['[Throne] Take the Wolf Throne.', () => darkCoronation(ck.dread ? 'dread' : 'wolf')]);
  else if (S.dark?.rank === 'wolf' && ck.dread) out.push(['[Throne] Be hailed as Dread sovereign of all Aurenth.', () => darkCoronation('dread')]);
  if (S.dark && S.dark.guardDay < famToday()) out.push(['[Throne] Call your raider guard.', () => { S.dark.guardDay = famToday(); raiderGuard(); }]);
  if (!S.dark && ck.caps && !ck.wolf) out.push([`[Throne] How close is the throne? (${ck.caps}/${ck.capN} capitals)`, () => dialog('Kesta Wolfshead', `Hold every capital and the Wolf Throne is yours. Hold every town, all ${ck.townN}, and the whole land kneels. (${ck.towns}/${ck.townN} towns held.)${S.crown ? ' And no wolf wears a royal crown.' : ''}`, [['Back.', null]])]);
  return out; }
function raiderGuard() { const L = C().lvl; for (let i = 0; i < 3; i++) { const m = bake(ENEMIES[i ? 'marauder' : 'bandit'].build()); m.traverse(o => { if (o.isLight) o.visible = false; }); const q = P.pos.clone().add(new THREE.Vector3(Math.cos(i * 2.1) * 3, 0, Math.sin(i * 2.1) * 3)); m.position.set(q.x, H(q.x, q.z), q.z); m.scale.multiplyScalar(1.05); scene.add(m);
    allies.push({ kind: 'raider', mesh: m, t: 600, hp: 320 + L * 12, mhp: 320 + L * 12, dmg: 12 + L * 2.5, cd: 0, walk: 0, speed: 6.5, reach: 2.4, name: 'Wolfshead Reaver' }); }
  msg('Three reavers of your guard fall in at your side for the next while.', 'gold'); }
// ---------- dark and light renown ----------
// Fear (dark renown) grows with the Band: its rank, towns held by force, captives taken, the Wolf Throne. Admiration (light
// renown) is the love of the lands (crownRenown) and the royal crown. With 300 or more, grown townsfolk will follow you:
// out of fear (they hit harder, but may desert, or betray you and take a purse) or admiration (loyal, and they lift you
// when you are hurt). Up to two at once. Fear-followers cannot be courted while they follow; marriage is always willing.
const darkRen = () => Math.min(900, Object.keys(S.held || {}).reduce((a, k) => a + (TW.TOWNS[k]?.capital ? 60 : 20), 0) + Math.max(0, bandRank()) * 40 + (S.capTotal || 0) * 4 + (S.dark ? 200 : 0) + (S.dark?.rank === 'dread' ? 100 : 0));
const lightRen = () => Math.min(900, crownRenown() + (S.crown ? 100 : 0) + (S.crown?.rank === 'emperor' ? 100 : 0));
const playerPath = () => S.dark ? 'dark' : S.crown ? 'light' : Math.max(darkRen(), lightRen()) < 150 ? 'none' : darkRen() > lightRen() ? 'dark' : 'light';
const FOLLOW_MAX = 2, FOLLOW_NEED = 300;
const retList = () => (S.retinue ??= []);
const isFollower = id => retList().some(r => r.id === id);
const questBound = id => TW.QUESTS.some(q => q.giver === id || q.to === id || q.from === id);
function followOpts(n) { const d = n.def, out = []; if (!C() || isFollower(d.id) || !capOk(d) || questBound(d.id) || d.shop || d.guild || retList().length >= FOLLOW_MAX) return out; const t = n.town || d.town;
  if (bandRank() >= 0 && darkRen() >= FOLLOW_NEED && !mark('light', 3)) out.push([`[Fear] ${d.name.split(',')[0]}, you ride with me now.`, () => { if (Math.random() * 900 < darkRen() + 150) { retList().push({ id: d.id, name: d.name.split(',')[0], race: d.race, gender: TW.npcGender(d), town: t, mode: 'fear', day: famToday() }); addRep(t, -4); dialog(d.name, '...As you say. Just do not hurt anyone here.', [['Walk.', null]]); } else dialog(d.name, 'You will have to kill me first. And everyone here will see it.', [['Another day, then.', null]]); }]);
  if (lightRen() >= FOLLOW_NEED && repOf(t) >= 50 && !mark('dark', 3)) out.push([`[Admire] Will you stand with me, ${d.name.split(',')[0]}?`, () => { if (Math.random() * 900 < lightRen() + 150) { retList().push({ id: d.id, name: d.name.split(',')[0], race: d.race, gender: TW.npcGender(d), town: t, mode: 'admire', day: famToday() }); dialog(d.name, 'I have heard what you have done for the lands. It would be an honour.', [['Then come.', null]]); } else dialog(d.name, 'I am needed here. But thank you for asking.', [['I understand.', null]]); }]);
  return out; }
function retFree(r, why) { const L = retList(); L.splice(L.indexOf(r), 1); const a = allies.find(x => x.ret === r.id); if (a) { drop(a.mesh); allies.splice(allies.indexOf(a), 1); } if (why) msg(why); }
function followerTalk(a) { const r = retList().find(x => x.id === a.ret); if (!r) return; SND.voice('greet', { id: r.id, gender: r.gender, race: r.race }, a.mesh.position);
  dialog(r.name, r.mode === 'fear' ? ['I am still here. Where else would I go?', 'Say the word.', 'I do what I am told.'][famToday() % 3] : ['Wherever you lead.', 'It is good to be useful.', 'Lead on. I am with you.'][famToday() % 3],
    [[a.wait ? 'Follow me.' : 'Wait here.', () => { a.wait = !a.wait; }], ['Go home. You are free of me.', () => retFree(r, `${r.name} heads home to ${TW.TOWNS[r.town]?.name || 'their town'}.`)], ['Never mind.', null]]); }
function retDay() { for (const r of [...retList()]) if (r.mode === 'fear') { const x = Math.random();
  if (x < 0.03) { const g = Math.floor(S.gold * 0.1); S.gold -= g; retFree(r, `${r.name} betrayed you in the night, slipping away with ${g} gold.`); }
  else if (x < 0.09) retFree(r, `${r.name} deserted you in the night and fled home.`); } }
function updateRetinue(dt) { if (!C()) return; const L = C().lvl;
  for (const r of retList()) { let a = allies.find(x => x.ret === r.id); if (!a && !P.dead) { const m = M.buildRace(r.race || 'midfolk', M.personLook(r.id, r.race || 'midfolk', r.gender)); M.dress(m, r.mode === 'fear' ? [{ slot: 'chest', heavy: false, color: 0x2a1a14 }, { slot: 'cape', heavy: false, color: 0x161010 }] : [{ slot: 'chest', heavy: true, color: 0xb8b8c0 }, { slot: 'cape', heavy: false, color: 0xe8e0c8 }]);
      const p = P.pos.clone().addScaledVector(fwdV(), -2.5); m.position.set(p.x, H(p.x, p.z), p.z); scene.add(m);
      a = { kind: 'follower', ret: r.id, mesh: m, t: Infinity, hp: 180 + L * 9, mhp: 180 + L * 9, dmg: (8 + L * 1.8) * (r.mode === 'fear' ? 1.25 : 1), cd: 0, walk: 0, speed: 6.2, reach: 2.2, name: r.name, down: 0 }; allies.push(a); }
    if (r.mode === 'admire' && a && a.down <= 0 && a.mesh.position.distanceTo(P.pos) < 10 && P.hp < D.mhp * 0.5) P.hp = Math.min(D.mhp, P.hp + 1.5 * dt); } }

// ---------- turning: the dark path and the light ----------
// Spouses, sweethearts and companions choose for themselves. The dark path (a Band member asks) brings scouting, fencing
// and, for companions, harder blows. The light path (asked by one the lands admire) brings a daily blessing and, for
// companions, a steady healing hand. Some never turn either way: they are who they are.
const wild = id => { let h = 7; for (const ch of id) h = (h * 37 + ch.charCodeAt(0)) >>> 0; return h % 100 < 25; };
function lightOpts(who, back) { const out = []; S.lit ??= {}; if (isCaptive(who.id) || playerPath() !== 'light' || mark('dark', 3)) return out; const sp = isSpouse(who.id), c = fam().court[who.id];
  if (S.lit[who.id]) { if ((S.litDay?.[who.id] ?? -1) < famToday()) out.push([`[Light] Bless me before I go, ${who.name}.`, () => { (S.litDay ??= {})[who.id] = famToday(); P.hp = D.mhp; P.mp = D.mmp; P.buffs.push({ k: 'regen', mag: 2, t: 300, label: `${who.name}'s blessing` }); msg(`${who.name}'s blessing: health and magicka restored, and you mend faster for a while.`, 'gold'); }]); return out; }
  if (!who.comp && !sp && (c?.n ?? 0) < 2) return out; if ((S.litAsk?.[who.id] ?? -1) > famToday()) return out;
  out.push([`[Light] Walk the light path with me, ${who.name}.`, () => { (S.litAsk ??= {})[who.id] = famToday() + 7;
    if (wild(who.id)) return dialog(who.name, 'I have seen what the lawful do in the dark. I will not wear a halo for anyone.', [['As you wish.', back]]);
    const ch = clamp(20 + SV('speech') * 0.5 + A('prs') * 0.2 + (sp ? 25 : who.comp ? 15 : (c?.n ?? 0) * 6) + lightRen() / 30, 10, 90);
    if (Math.random() * 100 < ch) { S.lit[who.id] = 1; if (S.turned) delete S.turned[who.id]; train('speech', 3); dialog(who.name, 'You make it sound possible. All right. I will try to be better, with you.', [['Thank you.', back]]); msg(`${who.name} now walks the light path.`, 'gold'); }
    else dialog(who.name, 'Not yet. Let me think on it.', [['In time.', back]]); }]);
  return out; }
const compAlign = id => S.lit?.['comp:' + id] ? 'light' : S.turned?.['comp:' + id] ? 'dark' : COMPANIONS.find(c => c.id === id)?.align ?? null;

// ---------- the counterparts ----------
// Two companions who belong wholly to one side: Seraphine Dawnward walks the light, Vorn Hollowmark the dark. Each joins
// only one of their own kind. The one opposed to you watches you rise, writes to you when you take your first crown, and
// waits at the end of the road: beat them and the last title (Emperor or Empress, or the Dread throne) is yours.
// Beaten, they yield and leave Aurenth; they never die.
const RIVAL = { light: { id: 'seraphine', at: 'harrowmere', off: [0, -60], letter: 'Little wolf. You took the capitals with fire and called it a crown. I have watched you since the first town fell. Before you sit the Dread throne, you will have to go through me. I will be waiting on the road outside Harrowmere.\n\n- Seraphine Dawnward' },
  dark: { id: 'vorn', at: 'wolfshead', off: [0, -50], letter: 'So they crowned you. The good folk of Aurenth always need someone to kneel to. Before they make you an emperor, come and see what the other half of you looks like. I am outside Wolfshead Hollow.\n\n- Vorn Hollowmark' } };
const rivalOf = () => { const p = S.dark ? 'dark' : S.crown ? 'light' : null; return p && RIVAL[p === 'dark' ? 'light' : 'dark']; };
function rivalUpdate() { const R = rivalOf(); if (!R || S.rivalBeaten) return; const cd = compDef(R.id), T = TW.TOWNS[R.at]; if (!cd || !T) return;
  if (S.comp?.id === R.id) { const a = allies.find(x => x.kind === 'companion'); if (a) { drop(a.mesh); allies.splice(allies.indexOf(a), 1); } S.comp = null; msg(`${cd.name} leaves your side. You have chosen a road they will not walk.`); }
  if (!S.rivalNote) { S.rivalNote = 1; dialog('A letter, sealed in ' + (R.id === 'vorn' ? 'black wax' : 'white wax'), R.letter, [['Then we will meet.', () => { S.tracked = 'rival'; }]]); }
  if (dun) return; const x = T.x + R.off[0], z = T.z + R.off[1], d = Math.hypot(x - P.pos.x, z - P.pos.z);
  if (d < 90 && !enemies.some(e => e.rival && !e.dead)) { const e = spawn(R.id === 'vorn' ? 'marauder' : 'watchman', x, z, null); e.watch = null; e.rival = R.id; e.hostile = true; e.state = 'chase'; e.respawnT = 1e9; e.angry = true; nameFoe(e, cd.name, 7); e.def = { ...e.def, boss: true };
    const m = compMesh(cd); m.position.copy(e.mesh.position); scene.remove(e.mesh); scene.add(m); e.mesh = m;
    SND.voice('cry', { id: cd.id, gender: cd.gender ?? 'm', race: cd.race }, e.mesh.position); msg(`${cd.name}: "${R.id === 'vorn' ? 'Show me what the light is worth.' : 'This ends here, wolf.'}"`, 'gold'); } }
function rivalBeaten(e) { if (!e.rival || S.rivalBeaten) return false; S.rivalBeaten = e.rival; const cd = compDef(e.rival);
  dialog(cd.name, e.rival === 'vorn' ? 'Enough. ...Enough. The dark has nothing for me if it cannot beat you. Take your emperor\u2019s crown. You will not see me again.' : 'I yield. Whatever you are, you are stronger than what I believed in. Go and take your throne. I will not stand in your way again.', [['Go, then.', null]]);
  if (S.tracked === 'rival') S.tracked = 'main'; msg(`${cd.name} yields and leaves Aurenth. Nothing now stands between you and the last title.`, 'gold'); sfx('level'); return true; }
// ---------- renown benchmarks ----------
// Each side has four benchmarks. Reaching one brings a benefit and a drawback; the Renown tab shows them all.
const RMARKS = { light: [
    [150, 'Well Regarded', 'Shops charge 5% less.', 'Folk watch you closely: pickpocketing is 10% harder.'],
    [300, 'Beloved', 'Admirers will follow you (up to two).', 'Every crime costs twice the reputation.'],
    [500, 'Champion of the Realm', 'Kills teach you 10% more.', 'Gangs see a prize: kidnappings are half again as likely.'],
    [750, 'Paragon', 'Quests pay 10% more gold.', 'Dark deeds are beyond you: no seizing, binding or fear-followers.'] ],
  dark: [
    [150, 'Notorious', 'Pickpocketing is 10% easier.', 'Shops outside your held towns charge 5% more.'],
    [300, 'Feared', 'Townsfolk will follow you out of fear (up to two).', 'Persuasion is 15% harder.'],
    [500, 'Dreaded', 'Weaker foes may flee at the sight of you.', 'Rivals see a prize: kidnappings are half again as likely.'],
    [750, 'Terror of Aurenth', 'Tribute pays 10% more.', 'The light shuns you: no admirers, and none will walk the light path for you.'] ] };
const mark = (side, n) => (side === 'light' ? lightRen() : darkRen()) >= RMARKS[side][n][0];
function renownHTML() { const lr = lightRen(), dr = darkRen(), path = playerPath();
  const bar = (v, side) => { const next = RMARKS[side].find(m => v < m[0]), prev = [...RMARKS[side]].reverse().find(m => v >= m[0]), lo = prev?.[0] ?? 0, hi = next?.[0] ?? 900;
    return `<div class="bar" style="height:14px;margin:4px 0 2px"><i style="width:${Math.round(Math.min(1, (v - lo) / Math.max(1, hi - lo)) * 100)}%;background:${side === 'light' ? 'linear-gradient(90deg,#c8a040,#fff0b0)' : 'linear-gradient(90deg,#3a0808,#c02020)'}"></i></div><small>${v} / 900${next ? ` \u00b7 ${hi - v} more to ${next[1]}` : ' \u00b7 every benchmark reached'}</small>`; };
  const marks = side => RMARKS[side].map((m, i) => { const got = mark(side, i); return `<div class="sk" style="display:block;${got ? '' : 'opacity:.62'}"><b>${got ? '\u2713' : '\u25CB'} ${m[0]}: ${m[1]}</b><small style="display:block">+ ${m[2]}</small><small style="display:block">\u2212 ${m[3]}</small></div>`; }).join('');
  const regs = RG.REGIONS.map(R => { const ks = TOWN_KEYS().filter(k => TW.TOWNS[k].region === R.key), v = ks.length ? Math.max(...ks.map(repOf)) : 0, held = ks.filter(k => S.held?.[k]).length, lord = S.lord?.[R.key];
    return `<div class="sk"><span>${esc(R.name)}${lord ? ` <em>\u00b7 your seat: ${esc(TW.TOWNS[lord.seat].name)}</em>` : ''}${held ? ` <em style="color:#a01818">\u00b7 ${held}/${ks.length} held</em>` : ''}</span><b>${v >= 100 ? 'Hero' : v >= 50 ? 'Friend' : v <= -40 ? 'Hated' : v < 0 ? 'Distrusted' : v >= 25 ? 'Known' : 'Stranger'} (${v})</b></div>`; }).join('');
  const ck = crownCheck(), dk = darkCheck(), R = rivalOf(), rv = R && compDef(R.id);
  const royal = S.crown ? `<b>${royalTitle()} of Aurenth.</b>${S.crown.rank === 'king' ? ` Emperor: renown ${ck.ren}/${CROWN_NEED.emperor}, main story ${storyDone() ? 'done' : 'unfinished'}, ${S.rivalBeaten ? 'rival beaten' : `beat ${rv?.name || 'your rival'}`}.` : ''}` : `Lordships ${ck.lords}/${RG.REGIONS.length} \u00b7 land renown ${ck.ren}/${CROWN_NEED.king}${ck.held ? ' \u00b7 <em>blocked while the Band holds towns for you</em>' : ''}${S.dark ? ' \u00b7 <em>closed to a Wolfshead sovereign</em>' : ''}`;
  const dark = S.dark ? `<b>${darkTitle()}.</b>${S.dark.rank === 'wolf' ? ` Dread throne: towns ${dk.towns}/${dk.townN}, ${S.rivalBeaten ? 'rival beaten' : `beat ${rv?.name || 'your rival'}`}.` : ''}` : bandRank() < 0 ? 'Join the Wolfshead Band to walk this road.' : `Capitals held ${dk.caps}/${dk.capN} \u00b7 towns held ${dk.towns}/${dk.townN}${S.crown ? ' \u00b7 <em>closed to a royal</em>' : ''}`;
  const ret = retList().length ? `<div class="sk"><span>Following you</span><b>${retList().map(r => `${esc(r.name)} (${r.mode === 'fear' ? 'fear' : 'admiration'})`).join(', ')}</b></div>` : '';
  return `<h4>Renown and alignment</h4><p class="note">You walk ${path === 'none' ? 'no path yet: neither loved nor feared' : path === 'light' ? '<b>the light path</b>: the lands admire you' : '<b style="color:#a01818">the dark path</b>: the lands fear you'}. Admiration grows with quests and good standing in every land and the royal crown. Fear grows with the Wolfshead Band, towns taken, captives and the Wolf Throne.</p>
    <div class="sk" style="display:block"><b>Light renown (admiration)</b>${bar(lr, 'light')}</div><div class="sk" style="display:block"><b style="color:#a01818">Dark renown (fear)</b>${bar(dr, 'dark')}</div>${ret}
    <h4>The crowns</h4><div class="sk" style="display:block"><b>Royal crown</b><small style="display:block">${royal}</small></div><div class="sk" style="display:block"><b style="color:#a01818">Wolf Throne</b><small style="display:block">${dark}</small></div>${R && !S.rivalBeaten ? `<p class="note">Your rival: <b>${esc(rv.name)}</b> waits outside ${esc(TW.TOWNS[R.at].name)}.</p>` : ''}
    <h4>Light benchmarks</h4>${marks('light')}<h4>Dark benchmarks</h4>${marks('dark')}<h4>Standing in each land</h4>${regs}`; }
// one tick per game day for captives, kidnappings and holdings
let outDt = 0.016, outLast = performance.now();
function compAlignFx(dt) { const a = allies.find(x => x.kind === 'companion'); if (!a) return; const al = compAlign(a.cdef.id); a.baseDmg ??= a.dmg; a.dmg = a.baseDmg * (al === 'dark' ? 1.2 : 1);
  if (al === 'light' && a.down <= 0 && a.mesh.position.distanceTo(P.pos) < 10 && P.hp < D.mhp * 0.6) P.hp = Math.min(D.mhp, P.hp + 1.2 * dt); }
function outlawUpdate() { const tn = performance.now(); outDt = Math.min(0.1, (tn - outLast) / 1000); outLast = tn; if (!C()) return; const day = famToday(); if (S.outDay == null) S.outDay = day;
  while (S.outDay < day) { S.outDay++; capDay(); kidDay(); lordDay(); retDay(); }
  if (S.ruler && !S.dark && !S.darkHint && bandRank() >= 0) { S.darkHint = 1; msg('Every town flies the wolf\'s head. Kesta waits to raise you to the throne of all Aurenth.', 'gold'); }
  updateCaptives(); updateKidnap(); updateRetinue(outDt); rivalUpdate(); compAlignFx(outDt); }

// ---------- marriage and family ----------
// Court any grown townsperson or companion, of any gender: talk with them on different days, bring gifts, win them over,
// then propose. You may marry more than one; every spouse who agrees joins one household, in the town you choose.
// A married household can adopt a child or welcome one of its own. Children live at home and never fight or come to harm.
const FAM_NAMES = { m: ['Arin', 'Bram', 'Cael', 'Dag', 'Emun', 'Faro', 'Gio', 'Hal', 'Ivo', 'Jory', 'Kai', 'Leif', 'Milo', 'Nils', 'Oren', 'Per', 'Rafe', 'Sven', 'Tam', 'Ulf'], f: ['Ada', 'Bree', 'Cora', 'Dagny', 'Elin', 'Freya', 'Greta', 'Hild', 'Ines', 'Juno', 'Kari', 'Liv', 'Maia', 'Nora', 'Orla', 'Pia', 'Runa', 'Saga', 'Tova', 'Una'] };
const fam = () => (S.fam ??= { court: {}, spouses: [], kids: [], home: null, given: {} });
const isSpouse = id => fam().spouses.some(sp => sp.id === id);
const famToday = () => Math.floor(S.days || 0);
function famOpts(who, back) {
  if (!C()) return []; const F = fam(), out = [];
  if (isSpouse(who.id)) {
    if ((F.given[who.id] ?? -1) < famToday()) out.push([`[Spouse] How was your day, love?`, () => { F.given[who.id] = famToday(); const roll = Math.random(); let what;
      if (roll < 0.4) { const g = 20 + C().lvl * 4; S.gold += g; what = `I put a little aside from my work. Take it: ${g} gold.`; } else if (roll < 0.75) { P.hp = D.mhp; P.sp = D.msp; what = 'Sit. Eat. You look half starved. (Health and stamina restored.)'; } else { S.pots.hp++; what = 'I made you a tincture for the road. Come home in one piece.'; }
      dialog(who.name, what, [['Thank you.', back]]); }]);
    if (F.kids.length < 4) out.push(['[Spouse] Let us grow our family.', () => dialog(who.name, F.spouses.length > 1 ? 'The whole household has talked about it. Adopt a child who needs a home, or wait and see if one comes to us?' : 'Shall we adopt a child who needs a home, or wait and see if one comes to us?', [
      ['Adopt a child from the temple.', () => famAddKid('adopted')], ['Let us wait and see.', () => { F.hope = famToday() + 3; msg('In a few days, your family may grow.'); }], ['Not yet.', back]])]);
    out.push(['[Spouse] Let us make our home here.', () => { F.home = who.town || F.home; msg(`Your household now lives in ${TW.TOWNS[F.home]?.name || 'this town'}.`, 'gold'); }]);
    out.push(['[Spouse] We should part ways.', () => dialog(who.name, 'If that is what you truly want.', [['It is. Farewell.', () => { F.spouses = F.spouses.filter(x => x.id !== who.id); delete F.court[who.id]; msg(`You and ${who.name} part ways.`); }], ['No, I spoke too soon.', back]])]);
    return out; }
  if (who.comp ? S.comp?.id !== who.id.slice(5) && !S.compQ?.[who.id.slice(5)] : (who.town && repOf(who.town) < 10 && !TW.TOWNS[who.town]?.outlaw)) return out; // they need to know you first
  out.push(...outlawOpts(who, back), ...lightOpts(who, back)); if (S.excap?.[who.id] || isCaptive(who.id) || retList().some(r => r.id === who.id && r.mode === 'fear')) return out;
  const c = (F.court[who.id] ??= { n: 0, day: -1 }), sy = symOf(TW.npcGender(who));
  if (c.n >= 3) out.push([`[Propose ${sy}] Will you marry me, ${who.name}?`, () => { const others = F.spouses.length;
    dialog(who.name, others ? `You already have ${others === 1 ? 'a spouse' : `${others} spouses`}. If they will have me in the household, and you will have me... yes. Yes, I will.` : 'Yes. Yes, I will.', [['Then we are wed.', () => famWed(who)]]); }]);
  else if (c.day < famToday()) out.push([`[Court ${sy}] Spend time with ${who.name}.`, () => dialog(who.name, ['You came back. Good.', 'Walk with me a while.', 'Tell me about the road. Where have you been?'][c.n] || 'Hello again.', [
    ...(S.gold >= 50 ? [['Give a gift (50 gold).', () => { S.gold -= 50; c.n++; c.day = famToday(); msg(`${who.name} is touched by your gift. (${c.n}/3)`, 'gold'); }]] : []),
    [`[Speech ${Math.round(clamp(30 + SV('speech') * 0.6 + A('prs') * 0.3, 10, 95))}%] Talk and laugh together.`, () => { c.day = famToday(); train('speech', 2); if (Math.random() * 100 < clamp(30 + SV('speech') * 0.6 + A('prs') * 0.3, 10, 95)) { c.n++; msg(`${who.name} enjoyed your company. (${c.n}/3)`, 'gold'); } else msg(`${who.name} seems distracted today. Try another day.`); }],
    ['Another time.', back]])]);
  return out;
}
function famWed(who) { const F = fam(); F.spouses.push({ id: who.id, name: who.name, race: who.race, gender: who.gender, town: who.town, day: famToday() }); F.home ??= who.town || 'harrowmere'; delete F.court[who.id];
  const ring = IT.makeAccessory('ring', IT.tierForLevel(C().lvl)); ring.name = `Wedding band of ${who.name}`; S.gear.push(ring); sfx('level');
  msg(`You and ${who.name} are married${F.spouses.length > 1 ? `, and ${who.name} joins your household` : ''}. The household lives in ${TW.TOWNS[F.home]?.name || 'town'}.`, 'gold'); }
function famAddKid(how) { const F = fam(); if (F.kids.length >= 4) return; const sp = F.spouses[Math.floor(Math.random() * F.spouses.length)], g = Math.random() < 0.5 ? 'm' : 'f', list = FAM_NAMES[g], name = list[Math.floor(Math.random() * list.length)];
  const race = how === 'adopted' ? (Math.random() < 0.5 ? C().race : Object.keys(M.RACES)[Math.floor(Math.random() * 12)]) : (Math.random() < 0.5 ? C().race : sp?.race || C().race);
  F.kids.push({ name, race, gender: g, id: 'kid' + Date.now().toString(36), how }); msg(how === 'adopted' ? `You adopt ${name}, who comes home with you.` : `Your family has grown: welcome, little ${name}!`, 'gold'); sfx('level'); famRebuild = true; }
let famRebuild = true, famM = [];
function updateFamily(dt) { const F = S.fam; if (!F || !C()) return;
  if (F.hope != null && famToday() >= F.hope) { F.hope = null; if (F.spouses.length) famAddKid('born'); }
  const T = F.home && TW.TOWNS[F.home]; const want = T && F.kids.length && !dun && Math.hypot(T.x - P.pos.x, T.z - P.pos.z) < 160;
  if (!want || famRebuild) { for (const k of famM) drop(k.mesh); famM = []; if (!want) return; }
  if (!famM.length) { famRebuild = false; F.kids.forEach((k, i) => { if (awayId(k.id)) return; const m = M.buildRace(k.race, { ...M.personLook(k.id, k.race, k.gender), child: true, beard: 0 }); m.scale.multiplyScalar(0.62); const a = i * 1.4 + 0.5, x = T.x + Math.cos(a) * 9, z = T.z + Math.sin(a) * 9; m.position.set(x, H(x, z), z); scene.add(m); famM.push({ mesh: m, kid: k, a, t: Math.random() * 6 }); }); }
  for (const f of famM) { f.t += dt; const a = f.a + Math.sin(f.t * 0.2) * 0.6, x = T.x + Math.cos(a) * 9, z = T.z + Math.sin(a) * 9; f.mesh.position.set(x, H(x, z), z); f.mesh.rotation.y = a + Math.PI / 2 * Math.sign(Math.cos(f.t * 0.2)); M.animate(f.mesh, dt, { speed: 0.35 }); }
}
function kidTalk(f) { const k = f.kid; SND.voice('laugh', { id: k.id, gender: k.gender, race: k.race, child: true }, f.mesh.position); dialog(k.name, ['Did you bring me something?', 'Tell me a story about a monster! A big one!', 'I helped at home today. Mostly.', 'When I grow up I am going to be just like you.'][Math.floor(Math.random() * 4)],
  [['Here, a little something (10 gold).', () => { if (S.gold >= 10) { S.gold -= 10; msg(`${k.name} beams at you.`); } }], ['Be good while I am away.', null]]); }
let famMeshes = () => famM.map(f => ({ mesh: f.mesh, name: f.kid.name, h: 1.5 }));
function guardHome(g) { if (g.car) return caravanAt(g.car, g.lag); if (g.speed === 0) return pathAt(g.path, 0); const L = g.path.len, d = (guardClock * g.speed + g.off) % (2 * L), s = d < L ? d : 2 * L - d, at = pathAt(g.path, s); if (d >= L) at[2] += Math.PI; return at; }
function guardTown(g) { return g.town || townAt(g.pos.x, g.pos.z, 1e9); }
function updateGuards(dt) {
  if (!C()) return; if (!guardBuilt) buildGuards(); guardClock += dt; updateCaravans(dt);
  for (const g of GUARDS) {
    if (g.gone && S.days > g.gone) g.gone = 0;
    let [hx, hz, hy] = guardHome(g); const dP = Math.hypot(hx - P.pos.x, hz - P.pos.z), show = !dun && !g.gone && !(S.siege?.state === 'fight' && S.siege.town === g.town && g.kind !== 'archer') && (dP < 200 || (g.mesh && dP < 240));
    if (!show) { if (g.mesh) { scene.remove(g.mesh); g.mesh = null; } g.fight = null; g.pos.set(hx, 0, hz); continue; }
    if (!g.mesh) { g.mesh = bake(ENEMIES.watchman.build()); g.mesh.traverse(o => { if (o.isLight) o.visible = false; }); scene.add(g.mesh); g.pos.set(hx, H(hx, hz), hz); g.mesh.position.copy(g.pos); }
    if (g.kind === 'archer') { // a bowman on a tower: stays up there and shoots at anything hostile in range
      g.pos.set(hx, H(hx, hz) + g.lift, hz); g.mesh.position.copy(g.pos); g.cd -= dt; let tgt = null, bd = 38;
      if ((g.scan = (g.scan || 0) - dt) <= 0) { g.scan = 0.6; for (const e of enemies) { if (e.dead || !e.hostile || e.ally || e.watch || e.siegeDef || e.qid || e.rival || (e.camp && e.state !== 'chase') || e.elder || e.def.boss || e.arena || !e.mesh.visible) continue; const d = e.mesh.position.distanceTo(g.pos); if (d < bd) { bd = d; tgt = e; } } g.fight = tgt; }
      if (S.siege?.state === 'fight' && S.siege.town === g.town) { g.fight = null; if (g.cd <= 0 && P.pos.distanceTo(g.pos) < 45 && !P.dead) { g.cd = 2.6; const from = g.pos.clone().setY(g.pos.y + 1.5), aim = P.pos.clone().setY(P.pos.y + 1).sub(from); aim.y += aim.length() * 0.04; shoot(from, aim.normalize(), { arrow: true, speed: 50, enemy: { def: { name: 'archer' } }, dmg: 6 + C().lvl * 1.5, dtype: 'pierce', gravity: 1 }); } }
      const t = g.fight && !g.fight.dead ? g.fight : null; const want = t ? Math.atan2(t.mesh.position.x - g.pos.x, t.mesh.position.z - g.pos.z) : (dP < 10 ? Math.atan2(P.pos.x - g.pos.x, P.pos.z - g.pos.z) : g.yaw);
      g.mesh.rotation.y += (((want - g.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5);
      if (t && g.cd <= 0) { g.cd = 2.2; const from = g.pos.clone().setY(g.pos.y + 1.5), aim = t.mesh.position.clone().setY(t.mesh.position.y + (t.cy || 1)).sub(from); aim.y += aim.length() * 0.04; shoot(from, aim.normalize(), { arrow: true, speed: 50, player: true, dmg: (10 + C().lvl * 2.5) * (1 + 0.3 * (lordOf(g.town)?.up.walls || 0)), dtype: 'pierce', gravity: 1, guard: true }); }
      M.animate(g.mesh, dt, { speed: 0, atk: g.cd > 1.9 ? (2.2 - g.cd) / 0.3 : -1 }); continue; }
    // fight anything hostile that comes close (not the Band's calm crews, not elders or great bosses)
    if (g.fight && (g.fight.dead || !g.fight.hostile || g.fight.mesh.position.distanceTo(g.pos) > 40)) g.fight = null;
    if (!g.fight && (g.scan = (g.scan || 0) - dt) <= 0) { g.scan = 0.5; let best = null, bd = 22; for (const e of enemies) { if (e.dead || !e.hostile || e.ally || e.watch || e.siegeDef || e.qid || e.rival || (e.camp && e.state !== 'chase') || e.elder || e.def.boss || e.arena || !e.mesh.visible) continue; const d = e.mesh.position.distanceTo(g.pos); if (d < bd) { bd = d; best = e; } } g.fight = best; }
    let tx = hx, tz = hz, sp = g.car ? 1.3 : g.speed, mv = g.car ? (g.car.halt ? 0 : 0.6) : g.speed ? 0.5 : 0, atk = -1;
    if (g.fight) { const ep = g.fight.mesh.position, d = Math.hypot(ep.x - g.pos.x, ep.z - g.pos.z); tx = ep.x; tz = ep.z; sp = 5; mv = 1.4;
      g.cd -= dt; if (d < 2.8) { tx = g.pos.x; tz = g.pos.z; mv = 0; if (g.cd <= 0) { g.cd = 1.1; hitEnemy(g.fight, (14 + C().lvl * 3) * lordK(g.town), 'slash', 'guard'); } atk = g.cd > 0.75 ? (1.1 - g.cd) / 0.35 : -1; } hy = Math.atan2(ep.x - g.pos.x, ep.z - g.pos.z); }
    else if (!g.speed && dP < 7) hy = Math.atan2(P.pos.x - g.pos.x, P.pos.z - g.pos.z);
    const dx = tx - g.pos.x, dz = tz - g.pos.z, dl = Math.hypot(dx, dz);
    if (dl > 0.05) { const st = Math.min(dl, Math.max(sp, dl > 4 ? 5 : sp) * dt); g.pos.x += dx / dl * st; g.pos.z += dz / dl * st; if (dl > 4 && !g.fight) mv = 1.2; } else if (!g.fight && (!g.speed || g.car?.halt)) mv = 0;
    g.pos.y = H(g.pos.x, g.pos.z); g.mesh.position.copy(g.pos); g.mesh.rotation.y += (((hy - g.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 6);
    M.animate(g.mesh, dt, { speed: mv, atk });
  }
  // a guard who sees you with a bounty on the road stops you, like the town watch does
  if (S.crime && !uiOpen && !dun && !P.dead && watchCool <= 0 && (watchT2 -= dt) <= 0) { watchT2 = 1; for (const g of GUARDS) if (g.mesh && g.kind === 'patrol' && g.pos.distanceTo(P.pos) < 14) { const t = guardTown(g); if (S.crime[t]) { watchAsk(t); break; } } }
}
let watchT2 = 0;
function guardTalk(g) { if (g.car) return dialog('Caravan guard', `I guard ${g.car.name}. Want to trade? Talk to the boss, not me.`, [['Farewell.', null]]); dialog(g.kind === 'patrol' ? 'Road Warden' : `${TW.TOWNS[g.town].name} Guard`, GUARD_LINES[Math.floor(Math.random() * GUARD_LINES.length)], [['Farewell.', null]]); }
function guardsTurn(t) { // resisting arrest: the guards nearby draw on you
  let n = 0; for (const g of GUARDS) if (g.mesh && g.pos.distanceTo(P.pos) < 60) { const e = spawn('watchman', g.pos.x, g.pos.z, null); e.watch = t; e.hostile = true; e.state = 'chase'; e.respawnT = 1e9; drop(g.mesh); g.mesh = null; g.gone = S.days + 1; n++; }
  return n; }
function frisk() { const hot = S.gear.filter(g => isHot(g) && !isWorn(g.id)); if (!hot.length) return; const p = Math.max(0.05, 1 - SV('lock') / 110), took = hot.filter(() => Math.random() < p); for (const g of took) S.gear.splice(S.gear.indexOf(g), 1); train('lock', hot.length - took.length);
  msg(took.length ? `The watch searches you and takes ${took.length} stolen thing${took.length > 1 ? 's' : ''}${took.length < hot.length ? `, but misses ${hot.length - took.length}` : ''}.` : `The watch searches you and finds nothing. Your stolen goods stay hidden. (Thievery)`, took.length ? '' : 'gold'); }
function jail(t, days) { frisk(); const T = TW.TOWNS[t]; S.crime[t] = 0; S.days = (S.days || 0) + days; for (let i = 0; i < days; i++) regrow();
  const pool = Object.keys(C().skills).filter(k => !C().primaries.includes(k)); const lost = []; for (let i = 0; i < Math.min(3, days); i++) { const k = pool[Math.floor(Math.random() * pool.length)]; C().sxp[k] = 0; lost.push(SK.SKILL[k].name); }
  for (const e of enemies) if (e.watch === t) removeEnemy(e); const [x, z] = W.spotNear(T.x, T.z + 8, 5); P.pos.set(x, H(x, z) + 0.3, z); P.hp = D.mhp;
  msg(`You serve ${days} day${days > 1 ? 's' : ''} in the ${T.name} cells. Progress lost in ${lost.join(', ')}. Your bounty is cleared.`, 'gold'); }

// ---------- the arena ----------
const ARENA_TOWN = 'karumsahr', ARENA_AT = [-14, -12];
const ARENA_RANKS = ['Pit Dog', 'Brawler', 'Bloodied', 'Myrmidon', 'Gladiator', 'Hoplite', 'Champion', 'Hero of the Sands', 'Grand Champion', 'Undying'];
const ARENA_FOES = [['fenwolf', 'bandit'], ['bandit', 'banditarcher', 'boar'], ['marauder', 'satyr', 'kappa'], ['harpy', 'troll', 'marauder'], ['centaur', 'jackalwarden', 'berserker'], ['minotaur', 'cyclops', 'golem'],
  ['rakshasa', 'jaguarwarrior', 'ulfhednar'], ['goldenlion', 'manticore', 'chimera'], ['oni', 'jotun', 'basilisk'], ['hydra', 'griffin', 'fomorian']];
let arenaMaster = null;
function updateArenaWorld() { if (!C()) return; const T = TW.TOWNS[ARENA_TOWN], x = T.x + ARENA_AT[0], z = T.z + ARENA_AT[1], d = Math.hypot(x - P.pos.x, z - P.pos.z);
  if (!dun && d < 150 && !arenaMaster) { arenaMaster = M.RACES.anubari.build(); arenaMaster.position.set(x, H(x, z), z); arenaMaster.rotation.y = Math.atan2(-ARENA_AT[0], -ARENA_AT[1]); scene.add(arenaMaster); arenaMaster.userData.pos = arenaMaster.position; }
  else if (arenaMaster && (d > 190 || dun)) { drop(arenaMaster); arenaMaster = null; } }
function arenaTalk() { const A0 = (S.arena ??= { rank: 0, wins: 0 }), r = Math.min(A0.rank, ARENA_RANKS.length - 1), top = A0.rank >= ARENA_RANKS.length;
  dialog('Seti, Master of the Bloodsand', `${A0.wins ? `You fight as ${top ? 'the Undying' : 'a ' + ARENA_RANKS[Math.max(0, A0.rank - 1)]}. ${A0.wins} wins.` : 'The crowd wants blood. Yours or theirs, it pays the same.'} ${top ? 'You have beaten every rank. The crowd will still pay to watch you fight.' : `Next bout: for the rank of ${ARENA_RANKS[r]}.`}`,
    [[top ? 'Give me a fight.' : `Fight for ${ARENA_RANKS[r]}.`, () => enterArena()], ['Not today.', null]]); }
function enterArena() {
  if (inCombat()) return msg('Finish the fight you are in first.');
  for (const [k, ents] of live) { for (const e of ents) removeEnemy(e); } live.clear();
  S.arena ??= { rank: 0, wins: 0 }; const T = TW.TOWNS[ARENA_TOWN], A0 = S.arena, rank = Math.min(A0.rank, ARENA_RANKS.length - 1), B = buildArena(scene), back = new THREE.Vector3(T.x + ARENA_AT[0], 0, T.z + ARENA_AT[1] + 3);
  dun = { id: 'arena', d: { name: 'the Bloodsand Arena', interior: true, danger: 0 }, B, p: { x: back.x, z: back.z }, ents: [], exit: B.exit, back, bld: { out: back, outYaw: 0, label: 'the Bloodsand Arena' }, arena: { rank, won: false } };
  const pool = ARENA_FOES[rank].filter(k => ENEMIES[k]), n = 1 + Math.floor(rank / 3) + (A0.rank >= ARENA_RANKS.length ? 1 : 0);
  for (let i = 0; i < n; i++) { const k = pool[Math.floor(Math.random() * pool.length)], a = i / n * 6.28 + 1, e = spawn(k, B.start.x + 18 + Math.cos(a) * 3, B.start.z + Math.sin(a) * 3, null); e.bonusL = rank; e.arenaFoe = true; e.respawnT = 1e9; reset(e); e.state = 'chase'; dun.ents.push(e); }
  P.pos.copy(B.start); P.vy = 0; S.yaw = -Math.PI / 2; torchLights.forEach((l, i) => { l.position.copy(B.torches[i * 2] || B.torches[0]); l.color.set(0xffb060); });
  msg(`The gates open. The crowd roars. ${dun.ents.length} foe${dun.ents.length > 1 ? 's' : ''}: ${dun.ents.map(e => e.def.name).join(', ')}.`, 'gold'); sfx('level');
}
function updateArena() { const ar = dun?.arena; if (!ar || ar.won || !dun.ents.length || !dun.ents.every(e => e.dead)) return; ar.won = true;
  const A0 = S.arena, L = C().lvl, gold = 120 + ar.rank * 110 + L * 12; S.gold += gold; A0.wins++; train('athletics', 2);
  if (A0.rank < ARENA_RANKS.length) { A0.rank++; addRep(ARENA_TOWN, 4); if (C().lvl < SK.MAX_LEVEL) { C().lvlPts += SK.lvlNeed(L) / 10; levelReady(); } }
  msg(`Victory! +${gold} gold.${A0.rank <= ARENA_RANKS.length ? ` You are now ${A0.rank === ARENA_RANKS.length ? 'the Undying, champion of champions' : 'a ' + ARENA_RANKS[A0.rank - 1]}.` : ''} Leave by the gate.`, 'gold'); sfx('level'); }
// ---------- weather that matters ----------
// Each land rolls its own weather every few game hours. Rain dampens fire and feeds frost a little; storms charge lightning
// and throw down bolts; fog hides you (and wakes things that walk in fog); snow strengthens frost and slows stamina.
const WEATHER = {
  clear: { name: 'Clear', fog: 1, sun: 1, fx: {} },
  cloud: { name: 'Overcast', fog: 1.4, sun: 0.6, fx: {} },
  rain: { name: 'Rain', fog: 2.2, sun: 0.35, fx: { fire: 0.7, frost: 1.1, shock: 1.15 }, drops: 1, sneak: 0.85 },
  storm: { name: 'Thunderstorm', fog: 2.8, sun: 0.2, fx: { fire: 0.6, shock: 1.4 }, drops: 1.6, bolts: 1, sneak: 0.8 },
  fog: { name: 'Fog', fog: 6, sun: 0.45, fx: {}, sneak: 0.6, wakes: 1 },
  snow: { name: 'Snow', fog: 3, sun: 0.5, fx: { frost: 1.3, fire: 0.85 }, flakes: 1, stam: 0.8 },
  sand: { name: 'Sandstorm', fog: 5, sun: 0.5, fx: { shock: 1.1 }, sand: 1, sneak: 0.7 },
};
const WX_ODDS = { vale: { clear: 5, cloud: 3, rain: 3, storm: 1, fog: 2 }, greyfen: { cloud: 3, rain: 4, fog: 4, storm: 1, clear: 2 }, sahrun: { clear: 8, sand: 2, storm: 1 }, jotunfell: { snow: 5, cloud: 2, clear: 2, fog: 1 },
  hrimmark: { snow: 3, cloud: 3, rain: 2, clear: 2, fog: 2 }, tirsidhe: { fog: 4, rain: 3, cloud: 2, clear: 2 }, quetzal: { rain: 4, storm: 3, clear: 3, fog: 2 }, nagaloka: { rain: 4, storm: 3, clear: 3 }, kumohara: { clear: 3, rain: 3, fog: 3, snow: 1, cloud: 2 } };
const wxNow = () => WEATHER[dun ? 'clear' : (S.wx?.kind || 'clear')];
const wxMul = dtype => (dun ? 1 : wxNow().fx[dtype] ?? 1);
let wxGloom = 0, wxRain = null, wxFlash = 0, wxBoltT = 5, wxShown = '';
function rollWeather(rk) { const o = WX_ODDS[rk] || WX_ODDS.vale, tot = Object.values(o).reduce((a, b) => a + b, 0); let r = Math.random() * tot; for (const [k, w] of Object.entries(o)) { r -= w; if (r <= 0) return k; } return 'clear'; }
function updateWeather(dt) {
  if (!C()) return; const rk = dun ? S.wx?.rk : RG.regionKeyAt(P.pos.x, P.pos.z); // indoors the weather outside just waits
  // Weather comes and goes at irregular times: short showers and storms (1 to 6 hours, most of them short), clear or
  // cloudy spells between them, and after rough weather it usually clears for a while. Crossing into a land only
  // changes the weather if that land never has it.
  if (!dun && S.wx && S.wx.rk !== rk) { const ok = (WX_ODDS[rk] || WX_ODDS.vale)[S.wx.kind]; if (ok) S.wx.rk = rk; }
  if (!dun && (!S.wx || S.wx.rk !== rk || nowT() > S.wx.until)) { const was = S.wx?.kind, calm = k => k === 'clear' || k === 'cloud', o = WX_ODDS[rk] || WX_ODDS.vale;
    let kind = rollWeather(rk); if (was && !calm(was) && Math.random() < 0.7) kind = o.clear ? 'clear' : o.cloud ? 'cloud' : kind; if (was === kind && !calm(kind) && Math.random() < 0.6) kind = o.clear ? 'clear' : kind;
    S.wx = { kind, rk, until: nowT() + (calm(kind) ? 0.06 + Math.random() * 0.4 : 0.04 + Math.random() * Math.random() * 0.21) }; if (S.wx.kind !== was && playing) msg(`The weather turns: ${WEATHER[S.wx.kind].name.toLowerCase()}.${S.wx.kind === 'storm' ? ' Lightning spells crackle stronger; fire sputters.' : S.wx.kind === 'rain' ? ' Fire burns weaker in the wet.' : S.wx.kind === 'fog' ? ' Easier to go unseen, and things that walk in fog are abroad.' : S.wx.kind === 'snow' ? ' Frost bites deeper; stamina comes back slower.' : S.wx.kind === 'sand' ? ' Hard to see, harder to be seen.' : ''}`); }
  const w = wxNow(); scene.fog.density *= w.fog; rig.sun.intensity *= w.sun;
  // grey skies: the gloom eases in and out so a change of weather rolls over rather than snapping
  wxGloom += ((dun ? 0 : 1 - w.sun) - wxGloom) * Math.min(1, dt * 0.5); const su = rig.sky.material.uniforms;
  su.turbidity.value = 2.2 + wxGloom * 14; su.rayleigh.value = 3 - wxGloom * 2.6; rig.hemi.intensity *= 1 - wxGloom * 0.45; renderer.toneMappingExposure = 0.5 * (1 - wxGloom * 0.38) * (1 + 0.4 * (1 - (rig.dayF ?? 1)));
  if (w.fog > 1) scene.fog.color.lerp(new THREE.Color(w.sand ? 0xc8a878 : w.flakes ? 0xe0e4ea : 0x9aa0a8), Math.min(0.7, (w.fog - 1) / 5));
  // falling rain or snow around the camera
  const want = (w.drops || w.flakes || w.sand) && !dun;
  if (want && !wxRain) { const n = TOUCH ? 900 : 2200, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = (Math.random() - 0.5) * 60; g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    wxRain = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc8d4e0, size: 0.09, transparent: true, opacity: 0.6, depthWrite: false, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })() })); wxRain.frustumCulled = false; scene.add(wxRain); }
  if (wxRain) { wxRain.visible = !!want; if (want) { wxRain.material.color.set(w.sand ? 0xd0a868 : w.flakes ? 0xffffff : 0xb0c0d0); wxRain.material.size = (w.flakes ? 0.42 : w.sand ? 0.2 : 0.16) * (TOUCH ? 1.4 : 1); const a = wxRain.geometry.attributes.position, fall = (w.flakes ? 3 : w.sand ? 1.5 : 22) * dt, side = w.sand ? 14 * dt : w.flakes ? Math.sin(elapsed) * dt : 0;
    for (let i = 0; i < a.count; i++) { let y = a.getY(i) - fall * (w.drops || 1); if (y < -12) y += 30; let x = a.getX(i) + side; if (x > 30) x -= 60; a.setY(i, y); a.setX(i, x); } a.needsUpdate = true; wxRain.position.set(P.pos.x, P.pos.y + 10, P.pos.z); } }
  // storms: lightning flashes, and now and then a bolt strikes near you, hurting what stands there
  if (wxFlash > 0) { wxFlash -= dt; rig.hemi.intensity += 3 * Math.max(0, wxFlash) * 4; }
  if (w.bolts && !dun && (wxBoltT -= dt) <= 0) { wxBoltT = 6 + Math.random() * 14; wxFlash = 0.25; setTimeout(() => SND.fx('thunder', null, 0.9), 200 + Math.random() * 900);
    const a = Math.random() * 6.28, r = 12 + Math.random() * 40, at = new THREE.Vector3(P.pos.x + Math.sin(a) * r, 0, P.pos.z + Math.cos(a) * r); at.y = H(at.x, at.z);
    beam(at.clone().setY(at.y + 40), at, 0xd0e0ff); for (const e of enemies) if (!e.dead && e.mesh.visible && e.mesh.position.distanceTo(at) < 5) hitEnemy(e, 30 + C().lvl * 3, 'shock', 'wx');
    if (P.pos.distanceTo(at) < 4) hurtPlayer(Math.min(D.mhp * 0.25, 20 + C().lvl * 2), 'shock', null, 'dot'); }
  const el = $('wxlbl'); if (el && wxShown !== (dun ? '' : w.name)) { wxShown = dun ? '' : w.name; el.textContent = wxShown; el.hidden = !wxShown; }
}
// ---------- territory marks and hunts ----------
// Beasts mark the land they hold: clawed bark, rubbed and stripped trees, scraped earth, slime trails, shed feathers.
// Hunting makes the marks glow from further off; reading one starts a hunt for the creature that left it.
const TERRITORY = { goldenlion: 'claw', lioness: 'claw', manticore: 'claw', nian: 'claw', ammit: 'claw', chimera: 'claw', simargl: 'claw', pricolici: 'claw', teumessian: 'claw', warg: 'claw', fenwolf: 'claw', barghest: 'claw', garm: 'claw',
  hydra: 'slime', orochi: 'slime', tarasque: 'slime', boar: 'rub', eikthyrnir: 'rub', griffin: 'feather', gugalanna: 'scrape', karkadann: 'scrape', questing: 'scrape', apisbull: 'scrape',
  deer: 'rub', elk: 'rub', ibex: 'scrape', aurochs: 'scrape', gazelle: 'scrape', hare: 'scrape', wildboar: 'rub' };
const TMARKS = [];
function buildMarks() { const r = rng(777001);
  for (const p of W.POIS) { if (p.elder || p.core) continue; const k = p.types.find(t => TERRITORY[t] && ENEMIES[t]); if (!k) continue;
    for (let t = 0; t < 6; t++) { const a = r() * 6.283, d = 40 + r() * 30, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (!RG.onLand(x, z) || H(x, z) < W.WATER + 1) continue; TMARKS.push({ id: 'm' + TMARKS.length, key: k, x, z, poi: p.id }); break; } }
  for (let gx = -12; gx <= 12; gx++) for (let gz = -12; gz <= 12; gz++) { const x = (gx + r() * 0.8) * 250, z = (gz + r() * 0.8) * 250; if (!RG.onLand(x, z) || H(x, z) < W.WATER + 1 || Math.hypot(x - VIL.x, z - VIL.z) < 120) continue;
    const list = WILD_BY[W.biomeAt(x, z)]; if (!list || r() < 0.35) continue; let k = list[Math.floor(r() * list.length)]; const rk = RG.regionKeyAt(x, z); if (k === 'elk' && !NORTH.has(rk)) k = 'deer'; if (k === 'aurochs' && rk === 'sahrun') k = 'gazelle'; TMARKS.push({ id: 'm' + TMARKS.length, key: k, x, z }); } }
const markNeed = mk => ENEMIES[mk.key].wild ? 0 : Math.min(60, Math.max(5, ((IT.ENEMY_LVL[mk.key] || 1) - 2) * 3));
const markRead = mk => S.marks?.[mk.id] != null && nowT() - S.marks[mk.id] < 4;
const liveMarks = new Map(); let markT = 0;
const MK = { bark: E.mat('wood', 0x4a3a2a, { bump: 3 }), pale: new THREE.MeshStandardMaterial({ color: 0xd8c8a0, roughness: 0.9 }), earth: new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 1 }),
  slime: new THREE.MeshStandardMaterial({ color: 0x5a7a2a, roughness: 0.2, emissive: 0x1a2a08 }), feather: new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.8, side: THREE.DoubleSide }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }) };
function markMesh(kind) {
  const g = new THREE.Group(), box = (w, h, d, m, x, y, z, ry = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(0, ry, rz); g.add(o); return o; };
  if (kind === 'claw' || kind === 'rub') { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 10), MK.bark); t.position.y = 1.1; g.add(t);
    if (kind === 'claw') for (let i = 0; i < 4; i++) box(0.035, 0.7, 0.03, MK.pale, -0.09 + i * 0.06, 1.3 - i * 0.03, 0.22, 0, 0.18); else box(0.36, 0.6, 0.05, MK.pale, 0, 0.75, 0.2); }
  else if (kind === 'slime') { const s = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.05, 16), MK.slime); s.position.y = 0.03; s.scale.z = 2.2; g.add(s); }
  else if (kind === 'feather') for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.6), MK.feather); f.position.set(Math.sin(i * 2) * 0.5, 0.05, Math.cos(i * 1.7) * 0.5); f.rotation.set(-Math.PI / 2, 0, i); g.add(f); }
  else { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.04, 14), MK.earth); s.position.y = 0.02; s.scale.z = 1.6; g.add(s); }
  for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), MK.earth); p.scale.set(1, 0.15, 1.4); p.position.set((i % 2 ? 0.18 : -0.18), 0.02, 1.2 + i * 0.6); g.add(p); } // tracks leading off
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.4, 14, 10), MK.glow); glow.position.y = 0.9; glow.visible = false; g.add(glow); g.userData.glow = glow;
  return g;
}
function updateMarks(dt) {
  if (!C()) return;
  if ((markT -= dt) > 0) { for (const [mk, m] of liveMarks) m.userData.glow.material.opacity = 0.25 + Math.sin(elapsed * 3) * 0.1; return; } markT = 0.5;
  const tr = trackRange();
  if (!TMARKS.length) buildMarks();
  for (const mk of TMARKS) { const d = Math.hypot(mk.x - P.pos.x, mk.z - P.pos.z), m = liveMarks.get(mk);
    if (!dun && d < 110 && !m) { const g = markMesh(TERRITORY[mk.key]); g.position.set(mk.x, H(mk.x, mk.z), mk.z); g.rotation.y = (mk.x * 7 + mk.z) % 6.28; scene.add(g); mk.pos = g.position; liveMarks.set(mk, g); }
    else if (m && (d > 140 || dun)) { scene.remove(m); m.traverse(o => o.geometry?.dispose()); liveMarks.delete(mk); }
    if (m) m.userData.glow.visible = d < tr && !markRead(mk); }
  const h = S.hunt; if (h && !dun && !enemies.some(e => e.quarry && !e.dead) && !h.spawned && Math.hypot(h.x - P.pos.x, h.z - P.pos.z) < 150) {
    const [x, z] = W.spotNear(h.x, h.z, 6), e = spawn(h.key, x, z, null); e.quarry = true; e.respawnT = 1e9; nameFoe(e, h.name, ENEMIES[h.key].wild ? 2 : 1.8); h.spawned = true; msg(`Fresh signs: the ${h.name} is close.`, 'gold'); }
}
function readMark(mk) {
  const need = markNeed(mk), def = ENEMIES[mk.key]; if (SV('hunt') < need) return msg(`The marks are too old and faint for you to read. (Hunting ${need})`);
  (S.marks ??= {})[mk.id] = nowT(); train('hunt', 2 + need / 10);
  let x = mk.x, z = mk.z; for (let t = 0; t < 12; t++) { const a = Math.random() * 6.283, d = 70 + Math.random() * 70, px = mk.x + Math.sin(a) * d, pz = mk.z + Math.cos(a) * d; if (RG.onLand(px, pz) && H(px, pz) > W.WATER + 1) { x = px; z = pz; break; } }
  const big = def.wild ? ['Old', 'Great', 'Grey-muzzled', 'Scarred'][Math.floor(Math.random() * 4)] : 'Dread', L = C().lvl, gold = Math.round((def.wild ? 40 : 120) + L * (def.wild ? 8 : 20) + SV('hunt') * 2);
  for (const e of enemies) if (e.quarry && !e.dead) removeEnemy(e);
  S.hunt = { key: mk.key, x, z, name: `${big} ${def.name}`, gold, spawned: false }; S.tracked = 'hunt';
  msg(`${TERRITORY[mk.key] === 'claw' ? 'Deep claw marks' : TERRITORY[mk.key] === 'rub' ? 'Bark rubbed raw' : TERRITORY[mk.key] === 'slime' ? 'A trail of reeking slime' : TERRITORY[mk.key] === 'feather' ? 'Shed feathers, big as swords' : 'Torn and scraped earth'}: a ${big.toLowerCase()} ${def.name.toLowerCase()} holds this ground. Hunt started.`, 'gold'); sfx('level');
}
function huntDone(e) { const h = S.hunt; if (!h) return; S.gold += h.gold; train('hunt', 8); S.hunt = null; if (S.tracked === 'hunt') S.tracked = 'main'; if (C().lvl < SK.MAX_LEVEL) { C().lvlPts += SK.lvlNeed(C().lvl) / 12; levelReady(); } msg(`Hunt complete: the ${h.name} is down. +${h.gold} gold. Skin it for prime trophies.`, 'gold'); }
// ---------- elder beasts (content.js ELDERS) ----------
function makeElder(e, p) { e.elder = true; e.rematch = !!S.elders?.[p.id] && C().lvl >= SK.MAX_LEVEL; e.def = { ...e.def, name: p.elder.name + (e.rematch ? ', Risen Again' : ''), boss: true, behav: { ...(e.def.behav || {}), regen: 0, summon: 0, fleeLow: 0 } }; e.mesh.scale.multiplyScalar(1.6); e.cy *= 1.6; e.rad = Math.min(3.5, e.rad * 1.6); e.shotR = Math.min(3.5, e.shotR * 1.6); }
function elderSpoils(e, loot) { // the rewards are worth the long fight
  const L = C().lvl, tr = e.def.tradition, more = [];
  const re = !!e.rematch; loot.gold = (loot.gold || 0) + Math.round((1500 + L * 60) * (re ? 1.6 : 1));
  for (let i = 0; i < (re ? 5 : 3); i++) { const gk = IT.gemKey(IT.randomGemKey(L).split('_')[1], re ? 10 : Math.min(10, 6 + Math.floor(Math.random() * 5))); IT.registerGem(gk); loot.mats[gk] = (loot.mats[gk] || 0) + 1; }
  loot.mats.soul = (loot.mats.soul || 0) + 10;
  for (let i = 0; i < 6; i++) { const r = IT.rollLoot(e.key, Math.min(e.L, L + 10), Math.random, D.luck + 400, L); for (const g of r.gear) more.push(g); for (const [k, n] of Object.entries(r.mats)) loot.mats[k] = (loot.mats[k] || 0) + n; }
  more.push(IT.randomGear(L + 6, Math.random, 1, tr), IT.randomGear(L + 6, Math.random, 1, tr)); more.sort((a, b) => IT.rankOfGear(b) - IT.rankOfGear(a)); loot.gear.push(...more.slice(0, 4)); loot.rank = 4;
  (S.elders ??= {})[e.poi.id] = true; if (re) (S.elderRe ??= {})[e.poi.id] = nowT(); if (L < SK.MAX_LEVEL) { C().lvlPts += SK.lvlNeed(L) * 1.5; levelReady(); }
  msg(`${e.def.name} is slain! The land will speak of this. (+1.5 levels of renown, a hoard of gold, gems and gear)`, 'gold'); sfx('level');
}
// Wounds you deal to camp and lair foes are part of the save: loading it puts every foe back exactly as hurt as it was then (camps recover after three days).
const nowT = () => (S.days || 0) + (S.hour || 0) / 24;
let woundT = 0, woundDirty = false;
function noteWound(e) { if (!e.wkey) return; S.wounds ??= {}; if (e.dead || e.hp <= 0) delete S.wounds[e.wkey]; else S.wounds[e.wkey] = { f: e.hp / e.mhp, t: nowT() }; woundDirty = true; } // the fallen are not kept: a camp you leave refills its dead as before
function flushWounds() {} // wounds now live in the save itself (S.wounds)
// ---------- dungeons ----------
let dun = null;
const torchLights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffa050, 0, 26, 1.6); scene.add(l); return l; });
const handLight = new THREE.PointLight(0xffc080, 0, 28, 1.3); scene.add(handLight);
function enterDungeon(p) {
  const d = CT.DUNGEONS[p.dungeon]; if (!d) return;
  for (const [k, ents] of live) { for (const e of ents) removeEnemy(e); } live.clear();
  d.seed ??= p.seed ?? Math.floor(Math.abs(p.x * 13 + p.z * 7));
  const B = buildDungeon(scene, d, 0), st = S.dun[p.dungeon] || {};
  dun = { id: p.dungeon, d, B, p, ents: [], exit: B.exit, back: new THREE.Vector3(p.x, 0, p.z) };
  const fresh = !st.cleared || (d.generic && S.days - (st.day ?? 0) > 5) || TW.QUESTS.some(q => q.kind === 'clear' && q.dungeon === p.dungeon && S.tq[q.id]?.state === 'active');
  if (fresh) for (const sp of B.spawns) { const e = spawn(sp.key, sp.x, sp.z, null); e.bonusL = d.danger || 0; e.respawnT = 1e9; if (sp.boss) { e.boss = true; e.dunBoss = true; if (sp.name) nameFoe(e, sp.name, 3); else nameFoe(e, `${e.def.name} Chieftain`, 2); } reset(e); e.dun = true; dun.ents.push(e); }
  for (const c of B.chests) c.open = !!(st.ch?.[c.i] ?? (c.big ? st.bigChest : false));
  for (const c of B.chests) if (c.open) c.mesh.children[1].rotation.x = -1;
  P.pos.copy(B.start); P.vy = 0; S.yaw = -Math.PI / 2;
  B.torches.slice(0, 4).forEach((t, i) => { torchLights[i].position.copy(t); torchLights[i].color.set(B.look.torch); torchLights[i].intensity = 60; });
  msg(`${d.name}.${fresh ? '' : ' It is quiet now.'}`, 'gold'); lastGrass.set(1e9, 1e9);
}
// ---------- going indoors ----------
const isNight = () => S.hour >= 22 || S.hour < 6, shopOpen = () => S.hour >= 8 && S.hour < 20;
const homeOf = id => WD.buildings.find(b => b.owner === id && !b.shop);
function enterBuilding(b) {
  for (const [k, ents] of live) { for (const e of ents) removeEnemy(e); } live.clear();
  const B = buildInterior(scene, b), day = Math.floor(S.days);
  dun = { id: 'in:' + b.id, d: { name: b.label, interior: true, danger: 0 }, B, p: { x: b.door.x, z: b.door.z }, ents: [], exit: B.exit, back: b.door.clone(), bld: b, watch: null };
  const st = S.inside?.[b.id]; for (const c of B.chests) { c.open = !!st && st.day === day; if (c.open) c.mesh.children[1].rotation.x = -1; }
  // who is in: a shopkeeper minds the shop while it is open; townsfolk sleep at home at night
  const n = b.owner && WD.npcs.find(x => x.id === b.owner), nd = n && TW.NPCS.find(x => x.id === b.owner);
  if (n && nd && ((b.shop && shopOpen()) || (!b.shop && isNight()))) { const m = M.buildRace(nd.race, M.personLook(nd.id, nd.race, TW.npcGender(nd))), asleep = !b.shop; if (asleep) { m.position.copy(B.sleepAt); m.rotation.set(-Math.PI / 2, 0, 0); m.position.y = 0.62; m.position.x -= 0.9; } else { m.position.copy(B.standAt); m.rotation.y = -Math.PI / 2; } B.group.add(m); dun.resident = { n, mesh: m, asleep }; dun.watch = asleep ? 'asleep' : 'awake'; }
  P.pos.copy(B.start); P.vy = 0; S.yaw = -Math.PI / 2;
  torchLights[0].position.copy(B.torches[0]); torchLights[0].color.set(0xffa050); torchLights[0].intensity = 16; torchLights[1].position.set(B.start.x + 4, 2.8, B.start.z); torchLights[1].color.set(0xffe0b0); torchLights[1].intensity = 14;
  msg(`${b.label}${dun.resident ? (dun.resident.asleep ? `. ${dun.resident.n.name.split(',')[0]} is asleep.` : `. ${dun.resident.n.name.split(',')[0]} is minding the shop.`) : b.owner && b.shop && !shopOpen() ? '. The shop is shut for the night.' : ''}`); lastGrass.set(1e9, 1e9);
}
// Taking from someone else's chest is theft. Whoever is in may notice: less if they sleep, if you sneak, and as your Sneak and Pickpocket grow.
function openHouseChest(c) {
  const b = dun.bld, L = C().lvl, owned = !!b.owner || b.label !== 'A townsfolk home';
  if (c.lock && !tryLock(c.lock)) return;
  if (dun.watch) { const base = dun.watch === 'awake' ? 70 : 25, ch = clamp(base * (P.crouch ? 0.55 - SV('sneak') / 300 : 1) * (1 - SV('pick') / 300) * DF().aggro, 3, 95);
    if (Math.random() * 100 < ch) { const fine = Math.round((40 + L * 10) * (1 - SV('speech') / 200)); msg(`${dun.resident.n.name.split(',')[0]} catches you at the chest! You put everything back and run.`, 'gold'); addCrime(b.town || townAt(b.door.x, b.door.z, 400), fine, 'theft'); if (dun.resident.asleep) { dun.resident.mesh.rotation.set(0, -Math.PI / 2, 0); dun.resident.mesh.position.y = 0; dun.resident.asleep = false; dun.watch = 'awake'; } train('sneak', 0.5); return; } }
  const got = [];
  if (c.kind === 'stock' && b.shop) { const day = Math.floor(elapsedDays()), stock = shopStock(b.shop).filter(o => !o.gone), gold = 20 + L * 8; S.gold += gold; got.push(`${gold} gold`);
    for (let q = 0; q < 3 && stock.length; q++) { const o = stock.splice(Math.floor(Math.random() * stock.length), 1)[0];
      if (o.t === 'gear') { S.sold ??= {}; (S.sold[b.shop + day] ??= []).push(o.i); S.gear.push({ ...o.g, id: 'g' + Date.now().toString(36) + o.i, hot: Math.floor(S.days || 0) }); got.push(rankSpan(IT.rankOfGear(o.g), o.name)); }
      else if (o.t === 'mat') { addMat(o.k, o.n || 1); got.push(`${o.name}${o.n ? ` \u00d7${o.n}` : ''}`); } else { S.pots[o.k]++; got.push(o.name); } } }
  else { const gold = 8 + Math.floor(Math.random() * (10 + L * 4)); S.gold += gold; got.push(`${gold} gold`); const k = ['wood', 'pelt', 'linen', 'bone', 'coal', 'ore_iron'][Math.floor(Math.random() * 6)]; addMat(k, 1 + Math.floor(Math.random() * 2)); got.push(IT.MATS[k].name);
    if (Math.random() < 0.3) { S.pots.hp++; got.push('healing tincture'); } if (Math.random() < 0.08 + (c.lock || 0) * 0.03) { const gk = IT.randomGemKey(L); addMat(gk, 1); got.push(IT.gemName(gk)); } }
  c.open = true; (S.inside ??= {})[b.id] = { day: Math.floor(S.days) }; c.mesh.children[1].rotation.x = -1; if (owned) { S.stats ??= {}; S.stats.stolen = (S.stats.stolen || 0) + 1; train('pick', 1.5); }
  msg(`${owned ? 'Stolen' : 'Found'}: ${got.join(', ')}.`, 'gold'); sfx('pick');
}
function exitDungeon() {
  if (!dun) return; const { p } = dun;
  for (const e of dun.ents) removeEnemy(e); for (const a of allies) if (a.e?.dun) a.t = 0;
  const bld = dun.bld; dun.B.dispose(); dun = null; for (const l of torchLights) l.intensity = 0; handLight.intensity = 0;
  if (bld) { P.pos.set(bld.out.x, H(bld.out.x, bld.out.z) + 0.3, bld.out.z); P.vy = 0; S.yaw = bld.outYaw + Math.PI; }
  else { const rot = Math.atan2(-p.x, -p.z), x = p.x + Math.sin(rot) * 5, z = p.z + Math.cos(rot) * 5; P.pos.set(x, H(x, z) + 0.5, z); P.vy = 0; S.yaw = rot + Math.PI; }
  WD.stream.update(P.pos.x, P.pos.z, 0, true); lastGrass.set(1e9, 1e9); envClock = 0;
  if (!P.dead) setTimeout(() => autoSave('left dungeon'), 50);
}
function dungeonCleared() {
  const st = (S.dun[dun.id] ??= {}); st.cleared = 1; st.day = S.days;
  msg(`${dun.d.name}: its master is dead.`, 'gold');
  for (const q of TW.QUESTS) if (q.kind === 'clear' && q.dungeon === dun.id && S.tq[q.id]?.state === 'active') { S.tq[q.id].state = 'ready'; msg(`You take ${q.item}. ${q.title}: return to ${TW.npcName(q.giver)}.`, 'gold'); }
}
// Locks run from none to Master. Harder locks are harder to pick, teach Lockpicking faster and guard better loot.
const worldLock = seed => { const h = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1; return 1 + Math.floor(Math.pow(h, 1.3) * 5); };
const LOCKS = [{ name: 'Unlocked', d: 0 }, { name: 'Novice', d: 10 }, { name: 'Apprentice', d: 25 }, { name: 'Adept', d: 45 }, { name: 'Expert', d: 65 }, { name: 'Master', d: 85 }];
const lockChance = lv => Math.max(5, Math.min(98, Math.round(42 + SV('lock') * 0.9 + A('lck') * 0.15 + pk('lock') - LOCKS[lv].d * 1.15)));
function tryLock(lv) { if (!lv) return true; const ok = Math.random() * 100 < lockChance(lv); train('lock', ok ? 1 + lv * 1.5 : 0.4 + lv * 0.3); if (!ok) { msg(`The lockpick snaps. (${LOCKS[lv].name} lock, ${lockChance(lv)}% a try)`); sfx('block'); } return ok; }
function chestLoot(L, big, lv, got) {
  const q = 1 + lv * 0.18, gold = Math.round(((big ? 60 : 20) + L * (big ? 14 : 6)) * q); S.gold += gold; got.push(`${gold} gold`);
  const n = (big ? 2 : 1) + (lv >= 4 ? 1 : 0); for (let i = 0; i < n; i++) if (big || Math.random() < 0.55 + lv * 0.08) { const gg = IT.randomGear(L + Math.floor(lv / 2), Math.random, Math.min(0.98, (big ? 0.9 : 0.5) + lv * 0.06)); S.gear.push(gg); got.push(rankSpan(IT.rankOfGear(gg), IT.gearName(gg))); }
  const ing = IT.TIERS[IT.tierForLevel(L)].key; addMat(ing, 1 + Math.floor(Math.random() * 3)); got.push(IT.MATS[ing].name);
  if (Math.random() < 0.5) { const o = IT.ORES[Math.min(IT.ORES.length - 1, Math.max(0, IT.tierForLevel(L) + 1))]; addMat(o.key, 2); got.push(`2 ${o.name}`); }
  addMat('soul', big ? 2 : 1); got.push('soul shards');
  if (Math.random() < (big ? 0.35 : 0.06) + lv * 0.08) { const gk = IT.randomGemKey(L + lv * 3); addMat(gk, 1); got.push(rankSpan(IT.rankOfMat(gk), IT.gemName(gk))); }
  if (big && Math.random() < 0.35) { const jw = IT.makeAccessory(['ring', 'amulet', 'cape'][Math.floor(Math.random() * 3)], Math.min(IT.TOP_TIER, IT.tierForLevel(L) + 1)); S.gear.push(jw); got.push(IT.gearName(jw)); }
}
function openDungeonChest(c) {
  if (c.lock && !tryLock(c.lock)) return;
  const L = Math.max(1, C().lvl + (dun.d.danger || 0) + (c.big ? 2 : 0)), got = []; chestLoot(L, c.big, c.lock || 0, got);
  c.open = true; const st = (S.dun[dun.id] ??= {}); (st.ch ??= {})[c.i] = 1; if (c.big) st.bigChest = 1; c.mesh.children[1].rotation.x = -1; msg(`${c.lock ? 'The lock clicks open. ' : ''}Found: ${got.join(', ')}.`); sfx('pick'); if (!c.lock) train('lock', 0.5);
}
function openPlaceChest(o) {
  const p = o.p, L = Math.max(1, C().lvl + (p.danger || 0)), lv = worldLock(String(p.id).length * 31 + Math.round(p.x));
  if (!tryLock(lv)) return;
  S.opened2[p.id] = S.days; for (const [g, st] of Object.entries(S.gcon)) if (st.c?.kind === 'chest' && st.c.poi === p.id) gconDone(g, 'the strongbox is empty now.'); const got = [], gold = 10 + L * 5; S.gold += gold; got.push(`${gold} gold`);
  if (Math.random() < 0.6 * Math.min(1.3, IT.rarityBoost(C().lvl, D.luck))) { const gg = IT.randomGear(L, Math.random, 0.4 + Math.min(0.5, C().lvl * 0.025)); S.gear.push(gg); got.push(rankSpan(IT.rankOfGear(gg), IT.gearName(gg))); }
  const ing = IT.TIERS[IT.tierForLevel(L)].key; addMat(ing, 1 + Math.floor(Math.random() * 2)); got.push(IT.MATS[ing].name);
  if (Math.random() < 0.5) { S.pots.hp++; got.push('healing tincture'); }
  o.chest.children[1].rotation.x = -1; msg(`The lock clicks open. Found: ${got.join(', ')}.`); sfx('pick');
}
const EXTRA_PLACES = Object.entries(TW.PLACES).filter(([k]) => k !== 'ring' && !W.POIS.some(p => p.id === k));
function updatePOIs() {
  if (dun) return;
  killNeedUpdate();
  for (const [k, pl] of EXTRA_PLACES) if (!S.found['pl:' + k] && Math.hypot(pl.x - P.pos.x, pl.z - P.pos.z) < 45) { S.found['pl:' + k] = 1; msg(`Discovered: ${pl.name[0].toUpperCase() + pl.name.slice(1)}`, 'gold'); if (pl.godShrine) { const n = SK.GODS.filter(g => S.found['pl:god_' + g.key]).length; msg(`A light kindles at the Pantheon Ring: ${n} of ${SK.GODS.length} gods found.`, 'gold'); sfx('level'); } }
  gconCheck();
  for (const p of W.POIS) {
    const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z), ents = live.get(p.id);
    if (d < 70 && !S.found[p.id]) { S.found[p.id] = 1; if (!p.core) msg(`Discovered: ${p.name}`, 'gold'); }
    if (!ents && d < 230) activatePOI(p);
    else if (ents && d > 400 && !ents.some(e => !e.dead && e.state === 'chase')) { for (const e of ents) removeEnemy(e); live.delete(p.id); }
    else if (ents && ents.length && !poiCleared(p) && ents.every(e => e.dead)) { S.cleared[p.id] = S.days + S.hour / 24; if (S.wounds) for (const k of Object.keys(S.wounds)) if (k.startsWith(p.id + ':')) delete S.wounds[k]; woundDirty = true; if (!p.core) msg(`${p.name} is cleared.`, 'gold'); if (S.wq?.[p.id]?.state === 'active') { S.wq[p.id].state = 'ready'; msg(`${p.name} is broken: return to ${TW.npcName(S.wq[p.id].giver)} for the reward.`, 'gold'); }
      if (S.bounty?.poi === p.id && S.bounty.state === 'active') { S.bounty.state = 'ready'; msg(`Bounty done: return to ${TW.npcName(S.bounty.giver)}.`, 'gold'); } }
  }
  // named targets of slay quests (see below)
  for (const q of TW.QUESTS) { if (q.kind !== 'slay') continue; const st = S.tq[q.id], pl = TW.PLACES[q.place]; const k = 'slay:' + q.id, ents = live.get(k);
    if (st?.state !== 'active') { if (ents) { for (const e of ents) removeEnemy(e); live.delete(k); } continue; }
    const d = Math.hypot(pl.x - P.pos.x, pl.z - P.pos.z);
    if (!ents && d < 230) { const [x, z] = W.spotNear(pl.x, pl.z, 8); const e = spawn(q.foe[0], x, z, pl); const R = RG.REGIONS.find(r => r.key === RG.regionKeyAt(pl.x, pl.z)); e.bonusL = R?.danger || 0; nameFoe(e, q.foe[1]); e.qid = q.id; e.respawnT = 1e9; live.set(k, [e]); }
    else if (ents && d > 420 && !ents.some(e => !e.dead && e.state === 'chase')) { for (const e of ents) removeEnemy(e); live.delete(k); } }
}

// ---------- projectiles, fx, corpses ----------
const shots = [], fx = [], corpses = [];
const geoBall = new THREE.SphereGeometry(0.2, 12, 10), geoArrow = new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5).rotateX(Math.PI / 2), geoRock = new THREE.DodecahedronGeometry(0.4);
const matCache = {};
const emissive = c => (matCache[c] ??= new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 4 }));
const arrowMat = new THREE.MeshStandardMaterial({ color: 0xd8c8a0 }), rockMat = E.mat('stone', 0x7a7468);
function shoot(from, dir, o) {
  const m = new THREE.Mesh(o.arrow ? geoArrow : o.rock ? geoRock : geoBall, o.arrow ? arrowMat : o.rock ? rockMat : emissive(o.color));
  m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
  shots.push({ m, v: dir.clone().normalize().multiplyScalar(o.speed), life: o.life ?? 2.5, ...o });
}
function burst(p, color = 0xff8a30, size = 1.6) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(p); scene.add(m); fx.push({ m, t: 0, size });
}
function beam(a, b, color) {
  const pts = Array.from({ length: 12 }, (_, i) => { const t = i / 11; return a.clone().lerp(b, t).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(i && i < 11 ? 0.4 : 0)); });
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true })); scene.add(l); fx.push({ m: l, t: 0, size: 0, line: true });
}

// ---------- audio ----------
let actx = null;
function sfx(kind) {
  if (!actx) return;
  if (kind === 'swing') return SND.fx('swing'); if (kind === 'hit') return SND.fx('flesh', null, 0.8); if (kind === 'block') return SND.fx('block'); if (kind === 'hurt') return SND.voice('hurt', youVoice());
  if (SND.ready()) { const b = { cast: ['sine', 330, 660, 0.25, 0.05], level: ['triangle', 440, 880, 0.6, 0.1], pick: ['sine', 700, 1200, 0.12, 0.08], skill: ['sine', 520, 780, 0.2, 0.06] }[kind]; if (b) return SND.beep(...b); if (kind === 'pick') return SND.fx('coin'); return; }
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  const set = { swing: ['triangle', 320, 120, 0.12, 0.08], hit: ['square', 160, 60, 0.15, 0.1], cast: ['sawtooth', 220, 660, 0.25, 0.05], hurt: ['sawtooth', 120, 70, 0.2, 0.12], level: ['triangle', 440, 880, 0.6, 0.1], pick: ['sine', 700, 1200, 0.12, 0.08], block: ['square', 600, 300, 0.08, 0.06], skill: ['sine', 520, 780, 0.2, 0.06] }[kind];
  o.type = set[0]; o.frequency.setValueAtTime(set[1], t); o.frequency.exponentialRampToValueAtTime(set[2], t + set[3]);
  g.gain.setValueAtTime(set[4], t); g.gain.exponentialRampToValueAtTime(0.001, t + set[3]);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + set[3] + 0.02);
}

// ---------- messages, training, materials ----------
// who you are, for your own voice
const youVoice = () => ({ id: 'you', gender: C()?.look?.gender ?? 'm', race: C()?.race });
const enVoice = e => { const k = e.key, h = (e.sid ??= Math.floor(Math.random() * 1e6)); return { id: 'e' + h, gender: e.def.gender ?? (/(witch|hag|queen|maiden|mother|lady|nymph|siren|harpy|lamia|banshee)/i.test(e.def.name) ? 'f' : h % 4 === 0 && CAP_KEYS.has(k) ? 'f' : 'm'), race: e.def.race }; };
function enemySound(e, mood) { if (!e?.mesh || e.def.peaceful && mood !== 'hurt' && mood !== 'die') return; const t = performance.now(); if (mood !== 'die' && (e.sndT ?? 0) > t) return; e.sndT = t + (mood === 'alert' ? 6000 : 450);
  const kind = SND.creatureKind(e.def, mood), sz = e.def.boss ? 2.2 : e.elder ? 3 : (e.def.hp ?? 60) > 140 ? 1.5 : (e.def.hp ?? 60) < 30 ? 0.6 : 1;
  if (!kind) return SND.voice(mood === 'alert' ? 'cry' : mood, enVoice(e), e.mesh.position, mood === 'alert' ? 0.9 : 1);
  if (mood === 'grunt') return; SND.creature(mood === 'hurt' && kind === 'howl' ? 'growl' : kind, e.mesh.position, sz, mood === 'hurt' ? 0.6 : mood === 'die' ? 1 : 0.9); }
// footsteps: quiet, softer when sneaking, and softer still the better you sneak
let stepDist = 0, wasAir = false, ambT = 0;
function surfaceAt(x, z) { if (dun) return dun.d?.interior ? 'wood' : 'stone'; if (H(x, z) < WATER - 0.3) return 'water'; if (townAt(x, z, 55)) return 'dirt';
  const b = W.biomeAt?.(x, z), rk = RG.regionKeyAt(x, z); if (b === 'snow' || rk === 'jotunfell') return 'snow'; if (b === 'desert' || rk === 'sahrun' || b === 'shore') return 'sand'; if (b === 'swamp' || rk === 'greyfen') return 'mud'; if (E.normalAt(H, x, z).y < 0.8) return 'stone'; return 'grass'; }
function updateSound(dt, moving, inWater, speed) { if (!actx) return; const f = fwdV(); SND.setEar(P.pos.x, P.pos.z, f.x, f.z);
  if (P.ground && moving && P.dodgeT <= 0) { stepDist += speed * dt; const stride = P.sprinting ? 2.5 : P.crouch ? 1.4 : 1.9;
    if (stepDist > stride) { stepDist = 0; const sneak = P.crouch ? 0.35 * (1 - Math.min(100, SV('sneak')) / 115) : 1; SND.step(surfaceAt(P.pos.x, P.pos.z), (P.sprinting ? 0.5 : 0.32) * sneak * (OPT.stepVol ?? 1)); } }
  if (wasAir && P.ground) { SND.fx(inWater ? 'splash' : 'land', null, P.crouch ? 0.25 : 0.6); stepDist = 0; } wasAir = !P.ground;
  if ((ambT -= dt) <= 0) { ambT = 0.25; SND.ambience({ day: rig.dayF ?? 0.5, wx: dun ? 'clear' : (S.wx?.kind || 'clear'), biome: W.biomeAt?.(P.pos.x, P.pos.z), region: RG.regionKeyAt(P.pos.x, P.pos.z), indoors: !!dun, dungeon: !!dun && !dun.d?.interior, town: !!townAt(P.pos.x, P.pos.z, 80), water: Math.max(0, Math.min(1, (WATER + 6 - H(P.pos.x + f.x * 20, P.pos.z + f.z * 20)) / 6)), height: P.pos.y, dt: 0.25 }); } }
const logEl = $('log');
function msg(t, cls = '') { const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls; logEl.append(d); setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 1000); }, 5000); while (logEl.children.length > 6) logEl.firstChild.remove(); }
let levelNotified = false;
const CRAFT_K = new Set(['smithing', 'alchemy', 'enchant', 'transmute']);
function train(k, uses) {
  if (!C() || !k) return; k = SK.sk(k); if (CRAFT_K.has(k) && uses >= 0.6) train('crafting', uses * 0.4);
  SK.train(C(), k, uses, (key, v, prim) => { msg(`${SK.SKILL[key].name} increased to ${v}${prim ? '  \u2605' : ''}`, 'skill'); sfx('skill'); const pi = SK.PERK_AT.indexOf(v), pp = SK.PERKS[key]?.[pi]; if (pp) { msg(`New perk, ${pp[0]}: ${pp[1]}`, 'gold'); gearDirty(); } for (const sp of SPELLS) if (sp.req && sp.req[0] === key && sp.req[1] === v) msg(`New spell learned: ${sp.name}. Find it in the Spells tab.`, 'gold'); levelReady(); }, (1 + bless('learn')) * DF().learn - 1);
}
const addMat = (k, n = 1) => { S.mats[k] = (S.mats[k] || 0) + n; if (S.mats[k] <= 0) delete S.mats[k]; };
const has = need => Object.entries(need).every(([k, n]) => (S.mats[k] || 0) >= n);
const pay = need => { for (const [k, n] of Object.entries(need)) addMat(k, -n); };
// ---------- Survival, Leadership, Crafting, Transmutation, Thievery (smuggling) ----------
const lastStandP = () => Math.min(0.6, SV('survival') * 0.003 + pk('lastStand'));
const allyDmgK = () => 1 + SV('leadership') * 0.004 + pk('allyDmg');
const allyHurtK = () => Math.max(0.4, 1 - SV('leadership') * 0.002 - pk('allyHp'));
const craftB = () => SV('crafting') / 400 + pk('craftPow');
const keepP = () => Math.min(0.4, SV('crafting') / 500 + pk('saveMat'));
const fineMark = g => { if (g) g.fine = Math.max(g.fine || 0, +craftB().toFixed(3)); };
function craftPay(need, quiet) { pay(need); const kept = []; const p = keepP(); if (p <= 0) return; for (const [k, n] of Object.entries(need)) { let r = 0; for (let i = 0; i < n; i++) if (Math.random() < p) r++; if (r) { addMat(k, r); kept.push(`${r} ${IT.MATS[k]?.name ?? ingName(k)}`); } } if (kept.length && !quiet) msg(`Careful work: you keep ${kept.join(', ')}.`, 'skill'); return kept.length; }
const smuggleB = () => SV('lock') / 400 + pk('smuggle');
const isHot = g => g?.hot != null && (S.days || 0) - g.hot < 10;
const needText = need => Object.entries(need).map(([k, n]) => `${n} ${IT.MATS[k].name}${(S.mats[k] || 0) < n ? ` (have ${S.mats[k] || 0})` : ''}`).join(', ');

// ---------- quests ----------
function godProgress(type, action) {
  for (const g of SK.GODS) { const q = S.gq[g.key]; if (!q || q.state !== 'active') continue;
    if ((g.quest.kind === 'kill' && type && g.quest.types.includes(type)) || (g.quest.kind === 'use' && action && g.quest.action === action)) {
      q.n++; if (q.n >= g.quest.n) { q.state = 'done'; msg(`${g.god}\u2019s task is complete. Return to ${g.god}\u2019s shrine.`, 'gold'); } else msg(`${g.quest.title}: ${q.n}/${g.quest.n}`);
    } }
}
function questText(key = S.tracked) {
  if (key.startsWith('comp:')) { const cd = compDef(key.slice(5)), q = S.compQ?.[cd?.id]; if (!cd || !q) return ''; return q.state === 'ready' ? `Return to ${cd.name.split(' ')[0]} in ${TW.TOWNS[cd.town].name}.` : `${q.n}/${cd.quest.n} \u00b7 kill ${cd.quest.n} ${ENEMIES[cd.quest.key].name} for ${cd.name.split(' ')[0]}.`; }
  if (key.startsWith('wq:')) { const w = S.wq?.[key.slice(3)], p = W.POIS.find(x => x.id === key.slice(3)); if (!w || !p) return ''; return w.state === 'ready' ? `Return to ${TW.npcName(w.giver)} for ${w.gold} gold.` : `Break ${p.name}: every one of them, tamed beasts too.`; }
  if (key === 'hunt') { const h = S.hunt; return h ? `Track the ${h.name} from its marks to its den and bring it down.` : ''; }
  if (key.startsWith('gcon:')) return gconText(key.slice(5));
  if (key.startsWith('tq:')) { const q = TW.QUESTS.find(x => x.id === key.slice(3)), st = S.tq[q.id], giver = TW.npcName(q.giver);
    if (!st) return ''; if (st.state === 'ready') return `${q.title}: return to ${giver}.`;
    if (q.kind === 'kill') return `${q.title}: ${st.n}/${q.n}${q.region ? ` (in ${RG.REGIONS.find(r => r.key === q.region).name})` : ''}. ${q.text}`;
    if (q.kind === 'bring') return `${q.title}: ${Object.entries(q.need).map(([k, n]) => `${Math.min(n, S.mats[k] || 0)}/${n} ${ingName(k)}`).join(', ')}. Bring them to ${giver}.`;
    if (q.kind === 'deliver') return `${q.title}: take the letter to ${TW.npcName(q.to)}.`;
    if (q.kind === 'visit') return `${q.title}: visit ${q.places.filter(p => !st.v.includes(p)).map(p => TW.PLACES[p].name).join(', ')}.`;
    if (q.kind === 'fetch') return `${q.title}: find ${q.item.startsWith('the ') || q.item.startsWith('a ') ? q.item : 'the ' + q.item} at ${TW.PLACES[q.place].name}.`;
    if (q.kind === 'slay') return `${q.title}: kill ${q.foe[1]} at ${TW.PLACES[q.place].name}. ${q.text}`;
    if (q.kind === 'clear') return `${q.title}: defeat the master of ${CT.DUNGEONS[q.dungeon].name} and take ${q.item}.`;
    if (q.kind === 'steal') return `${q.title}: crouch and pickpocket ${TW.npcName(q.from)} for ${q.item}.`; }
  if (key === 'siege') { const sg = S.siege; return sg ? `Siege of ${TW.TOWNS[sg.town].name}: ${sg.state === 'march' ? 'march to its gates' : 'kill the defenders'}.` : ''; }
  if (key === 'bounty') { const b = S.bounty; if (!b) return ''; const p = W.POIS.find(x => x.id === b.poi); return b.state === 'ready' ? `Bounty: return to ${TW.npcName(b.giver)} for ${b.gold} gold.` : `Bounty: clear ${p.name} (${RG.REGIONS.find(r => r.key === p.region).name}).`; }
  if (key !== 'main') { const g = SK.GODS.find(x => x.key === key), q = S.gq[g.key]; return q.state === 'done' ? `${g.quest.title}: return to ${g.god}\u2019s shrine.` : `${g.quest.title} (${g.god}): ${q.n}/${g.quest.n}. ${g.quest.text}`; }
  const Q = S.Q;
  switch (Q.stage) {
    case 0: return 'Speak with Elder Maren in Harrowmere.';
    case 1: return Q.kills >= 4 ? 'Return to Elder Maren.' : `The Greywood Pack: slay fenwolves (${Q.kills}/4).`;
    case 3: return Q.crown ? 'Bring the Hollow Crown to Elder Maren.' : Q.boss ? 'Take the Hollow Crown from the Warden\u2019s remains.' : 'Put the Hollow Warden to rest in the barrow north of Harrowmere.';
    default: { const m = TW.QUESTS.find(q => q.main && S.tq[q.id]?.state !== 'complete'); if (!m) return S.ending ? 'The Age is decided.' : 'Choose how the Age ends.'; const st = S.tq[m.id]; if (st) return questText('tq:' + m.id); return C().lvl < (m.needLvl || 0) ? `Grow stronger (level ${m.needLvl}), then speak with ${TW.npcName(m.giver)}.` : `Speak with ${TW.npcName(m.giver)} (${m.title}).`; }
  }
}
// Nearest place on the map holding a foe that matches (for quests whose foes are not spawned yet).
/* every camp of that creature emptied lately: point at the nearest one anyway, where they will be back within hours */
// Local quest packs (Dec 26): a kill quest from a townsperson, a god or a would-be companion never sends you across the map.
// A pack of the creatures it wants gathers a short walk from the giver (or the god's shrine) and comes back while the quest needs more.
const giverAt = id => { const n = TW.NPCS.find(x => x.id === id), T = n && TW.TOWNS[n.town]; return T ? { x: T.x + (n.at?.[0] || 0), z: T.z + (n.at?.[1] || 0), region: RG.regionKeyAt(T.x, T.z) } : null; };
function packList() { const L = [];
  for (const q of TW.QUESTS) { if (q.kind !== 'kill' || q.guild || q.main) continue; const st = S.tq?.[q.id]; if (st?.state !== 'active' || st.n >= q.n) continue; const at = giverAt(q.giver); if (at) L.push({ id: 'tq:' + q.id, keys: [q.target], left: q.n - st.n, at, region: q.region }); }
  for (const g of SK.GODS) { const q = S.gq?.[g.key]; if (g.quest.kind !== 'kill' || q?.state !== 'active') continue; const s = WD.shrines.find(x => x.god === g); if (s) L.push({ id: 'gq:' + g.key, keys: g.quest.types.filter(k => ENEMIES[k]), left: g.quest.n - q.n, at: { x: s.pos.x, z: s.pos.z } }); }
  for (const [id, q] of Object.entries(S.compQ || {})) { const cd = compDef(id); if (!cd || q.state !== 'active' || q.n >= cd.quest.n) continue; const T = TW.TOWNS[cd.town]; if (T) L.push({ id: 'cq:' + id, keys: [cd.quest.key], left: cd.quest.n - q.n, at: { x: T.x, z: T.z } }); }
  return L.filter(p => p.keys.length); }
function packSpot(p) { S.qpk ??= {}; if (S.qpk[p.id]?.x != null) return S.qpk[p.id];
  let h = 0; for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const a0 = (h % 628) / 100, water = p.keys.every(k => ENEMIES[k].behav?.water); let spot = null;
  if (water) { const w = W.waterSpot(p.at.x, p.at.z, 220); if (w) spot = { x: w[0], z: w[1] }; }
  for (let t = 0; !spot && t < 16; t++) { const a = a0 + t * 0.9, r = [170, 140, 115, 90][t % 4], [x, z] = W.spotNear(p.at.x + Math.cos(a) * r, p.at.z + Math.sin(a) * r, 6);
    if (H(x, z) < WATER + 0.6 || W.inDungeonSpace(x) || (p.region && RG.regionKeyAt(x, z) !== p.region)) continue; if (Object.values(TW.TOWNS).some(T => Math.hypot(T.x - x, T.z - z) < 70)) continue; spot = { x, z }; }
  spot ??= { x: p.at.x + Math.cos(a0) * 90, z: p.at.z + Math.sin(a0) * 90 }; return (S.qpk[p.id] = spot); }
let packT = 0;
function questPacks(dt) { if ((packT -= dt) > 0 || !C() || dun) return; packT = 1;
  const L = packList(), ids = new Set(L.map(p => p.id));
  for (const e of [...enemies]) if (e.qpack && (!ids.has(e.qpack) || e.mesh.position.distanceTo(P.pos) > 420) && !e.dead && e.state !== 'chase') removeEnemy(e);
  for (const p of L) { const s = packSpot(p), d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z), alive = enemies.filter(e => e.qpack === p.id && !e.dead); S.qpk[p.id].seen ??= 0;
    if (alive.length) { S.qpk[p.id].deadAt = elapsed; continue; } if (d > 150 || (elapsed - (S.qpk[p.id].deadAt ?? -1e9) < 12 && d < 30 && S.qpk[p.id].seen)) continue;
    const n = Math.min(p.left, 6); for (let i = 0; i < n; i++) { const k = p.keys[i % p.keys.length], a = i * 2.1, e = spawn(k, s.x + Math.cos(a) * 3, s.z + Math.sin(a) * 3, null); e.qpack = p.id; e.respawnT = 1e9; if (!ENEMIES[k].peaceful) e.hostile = true; }
    S.qpk[p.id].seen = 1; S.qpk[p.id].deadAt = elapsed; } }
function packTarget(id) { const p = packList().find(x => x.id === id); if (!p) return null; const al = nearestOf(e => e.qpack === id); if (al) return al; const s = packSpot(p); return new THREE.Vector3(s.x, H(s.x, s.z), s.z); }
function nearestHaunt(key, region) { let best = null, bd = 1e12; for (const p of W.POIS) { if (!p.types.includes(key) || (region && p.region !== region)) continue; const d = (p.x - P.pos.x) ** 2 + (p.z - P.pos.z) ** 2; if (d < bd) { bd = d; best = p; } } return best && new THREE.Vector3(best.x, H(best.x, best.z), best.z); }
function nearestPOI(pred, region) { let best = null, bd = 1e12; for (const p of W.POIS) { if (!p.types.some(pred) || (region && p.region !== region) || poiCleared(p)) continue; const le = live.get(p.id); if (le && le.length && !le.some(e => !e.dead && pred(e.key))) continue; const d = (p.x - P.pos.x) ** 2 + (p.z - P.pos.z) ** 2; if (d < bd) { bd = d; best = p; } } return best && new THREE.Vector3(best.x, H(best.x, best.z), best.z); }
const dropsMat = k => t => { const T = IT.LOOT[t]; return !!T && (T.common.some(c => c[0] === k) || T.rare?.[0] === k); };
function nearestOf(pred) { let best = null, bd = 1e9; for (const e of enemies) if (!e.dead && pred(e)) { const d = e.mesh.position.distanceTo(P.pos); if (d < bd) { bd = d; best = e.mesh.position; } } return best; }
const npcPos = id => { if (isCaptive(id)) { const T = TW.TOWNS.wolfshead; return new THREE.Vector3(T.x, H(T.x, T.z), T.z); } return WD.npcs.find(n => n.id === id)?.mesh.position; };
const placePos = k => { const p = TW.PLACES[k]; return p ? new THREE.Vector3(p.x, H(p.x, p.z), p.z) : null; };
function questTarget() {
  if (S.tracked.startsWith('comp:')) { const cd = compDef(S.tracked.slice(5)), q = S.compQ?.[cd?.id]; if (!cd || !q || q.state === 'joined') { S.tracked = 'main'; return null; } if (q.state === 'ready') { const T = TW.TOWNS[cd.town]; return new THREE.Vector3(T.x + cd.at[0], 0, T.z + cd.at[1]); } return packTarget('cq:' + cd.id) || nearestOf(e => e.key === cd.quest.key) || nearestPOI(t => t === cd.quest.key); }
  if (S.tracked.startsWith('wq:')) { const id = S.tracked.slice(3), w = S.wq?.[id]; if (!w) { S.tracked = 'main'; return null; } if (w.state === 'ready') return npcPos(w.giver); const p = W.POIS.find(x => x.id === id); return new THREE.Vector3(p.x, 0, p.z); }
  if (S.tracked === 'hunt') { const h = S.hunt; if (!h) { S.tracked = 'main'; return null; } const q = enemies.find(e => e.quarry && !e.dead); return q ? q.mesh.position : new THREE.Vector3(h.x, 0, h.z); }
  if (S.tracked.startsWith('gcon:')) { const t = gconTarget(S.tracked.slice(5)); if (!t && !S.gcon[S.tracked.slice(5)]?.c) S.tracked = 'main'; return t; }
  if (S.tracked.startsWith('tq:')) { const q = TW.QUESTS.find(x => x.id === S.tracked.slice(3)), st = S.tq[q.id]; if (!st) { S.tracked = 'main'; return null; }
    if (st.state === 'ready' || (q.kind === 'bring' && has(q.need))) return npcPos(q.giver);
    if (q.kind === 'kill') { if (!q.guild && !q.main) { const pt = packTarget('tq:' + q.id); if (pt) return pt; } if (q.region) { if (RG.regionKeyAt(P.pos.x, P.pos.z) === q.region) { const t = nearestOf(e => e.key === q.target); if (t) return t; } return nearestPOI(t => t === q.target, q.region) || nearestHaunt(q.target, q.region); } return nearestOf(e => e.key === q.target) || nearestPOI(t => t === q.target) || nearestHaunt(q.target); } if (q.kind === 'deliver') return npcPos(q.to);
    if (q.kind === 'visit') { const p = TW.PLACES[q.places.find(p => !st.v.includes(p))]; return p && new THREE.Vector3(p.x, 0, p.z); }
    if (q.kind === 'fetch') return q.id === 'tablet' ? WD.fetch.tablet.pos : placePos(q.place);
    if (q.kind === 'slay') { const e = live.get('slay:' + q.id)?.[0]; return e && !e.dead ? e.mesh.position : placePos(q.place); }
    if (q.kind === 'clear') { if (dun?.id === q.dungeon) { const b = dun.ents.find(e => e.boss && !e.dead); return b ? b.mesh.position : dun.exit; } return dun ? dun.exit : placePos(CT.DUNGEONS[q.dungeon].place); }
    if (q.kind === 'steal') return npcPos(q.from);
    if (q.kind === 'bring') { const k = Object.keys(q.need).find(k => (S.mats[k] || 0) < q.need[k]); if (!AL.INGREDIENTS[k]?.biome) return nearestOf(e => dropsMat(k)(e.key)) || nearestPOI(dropsMat(k)); const sp = WD.stream.nearestPlant(k, P.pos.x, P.pos.z); return sp ? sp.pos : null; }
    return npcPos(q.giver); }
  if (S.tracked === 'siege') { const sg = S.siege; if (!sg) { S.tracked = 'main'; return null; } const e = enemies.find(e => e.siegeDef === sg.town && !e.dead); if (e) return e.mesh.position; const T = TW.TOWNS[sg.town]; return new THREE.Vector3(T.x, H(T.x, T.z), T.z); }
  if (S.tracked === 'rival') { const R = rivalOf(); if (!R || S.rivalBeaten) { S.tracked = 'main'; return null; } const T = TW.TOWNS[R.at]; return new THREE.Vector3(T.x + R.off[0], 0, T.z + R.off[1]); }
  if (S.tracked === 'kidnap') { const k = S.kid, p = k && W.POIS.find(x => x.id === k.poi); if (!p) { S.tracked = 'main'; return null; } return new THREE.Vector3(p.x, H(p.x, p.z), p.z); }
  if (S.tracked === 'bounty') { const b = S.bounty; if (!b) { S.tracked = 'main'; return null; } if (b.state === 'ready') return npcPos(b.giver); const p = W.POIS.find(x => x.id === b.poi); return new THREE.Vector3(p.x, H(p.x, p.z), p.z); }
  if (S.tracked !== 'main') { const g = SK.GODS.find(x => x.key === S.tracked), q = S.gq[g.key]; if (!g || !q) { S.tracked = 'main'; return null; }
    if (q.state === 'done') return WD.shrines.find(s => s.god === g).pos;
    if (g.quest.action === 'offer') return enemies.find(e => e.key === 'coatl').mesh.position;
    if (g.quest.action === 'smith') return WD.stations[0].pos; if (g.quest.action === 'brew') return WD.stations[2].pos;
    if (g.quest.action === 'harvest' || g.quest.action === 'rune') return null;
    if (g.quest.action) return WD.npcs[0].mesh.position;
    return packTarget('gq:' + g.key) || nearestOf(e => g.quest.types.includes(e.key)) || nearestPOI(t => g.quest.types.includes(t)); }
  const Q = S.Q, maren = WD.npcs[0].mesh.position;
  if (Q.stage === 0 || (Q.stage === 1 && Q.kills >= 4) || (Q.stage === 3 && Q.crown)) return maren;
  if (Q.stage === 1) return nearestOf(e => e.key === 'fenwolf');
  if (Q.stage === 3) return Q.boss ? (corpses.find(c => c.crown)?.pos ?? warden.mesh.position) : warden.mesh.position;
  if (Q.stage >= 4) { const m = TW.QUESTS.find(q => q.main && S.tq[q.id]?.state !== 'complete'); if (m) { if (S.tq[m.id]) { S.tracked = 'tq:' + m.id; return questTarget(); } return npcPos(m.giver); } }
  return new THREE.Vector3(RING.x, RING.h, RING.z);
}

// ---------- dialogue ----------
let uiOpen = null;
function dialog(name, text, opts) {
  openUI('dlg'); $('dname').textContent = name; $('dtext').textContent = text; const box = $('dopts'); box.textContent = '';
  opts.forEach(([label, fn], i) => { const b = document.createElement('button'); b.textContent = `${i + 1}. ${label}`; b.onclick = () => { closeUI(); fn?.(); }; box.append(b); });
  box.firstChild?.focus();
}
function persuade(diff = 40) { const ch = 25 + SV('speech') * 0.6 + A('prs') * 0.3 + pk('speech') - diff - (mark('dark', 1) ? 15 : 0); const ok = Math.random() * 100 < ch; train('speech', ok ? 3 : 1); if (ok) godProgress(null, 'persuade'); return ok; }

// ---------- guild contracts: repeatable work between rank quests ----------
const GCON_NEED = 2; // contracts needed before the next rank quest is offered
const MARKS = ['Hask the Grinner', 'Old Veyra', 'Brannoch Two-Knives', 'Sefu the Smiling', 'Ilse Coldhand', 'Tamsin Ashborn', 'Okoro the Fence', 'Gorm the Tithe-Thief', 'Yarra Blackreed', 'Ketil Oathless', 'Nima of the Salt Road', 'Corvin Hale'];
const gcon = g => (S.gcon[g] ??= { n: 0, c: null });
function gconNew(g) {
  const G = CT.GUILDS[g], T = TW.TOWNS[G.town], near = (pred, far = 1600) => W.POIS.filter(p => !p.core && !p.landmark && pred(p) && !poiCleared(p) && Math.hypot(p.x - T.x, p.z - T.z) < far).sort(() => Math.random() - 0.5)[0];
  const L = C().lvl, gold = 45 + L * 12, k = G.kind;
  if (k === 'warriors') { const p = near(p => (p.kind === 'camp' || p.kind === 'lair') && p.types.length >= 2); return p && { kind: 'clear', poi: p.id, gold, title: `Contract: ${p.name}`, text: `Farmers near ${p.name} have paid the Oath to clear it. Kill everything there and come back.` }; }
  if (k === 'mages') { const p = near(p => ['shrine', 'stones', 'tower', 'ruin'].includes(p.kind)); return p && { kind: 'visit', poi: p.id, gold, title: `Reading: ${p.name}`, text: `The Lyceum needs a reading of the old power at ${p.name}. Go there and stand within its stones; the reed will do the rest.` }; }
  if (k === 'thieves') { if (Math.random() < 0.5) { const cands = WD.npcs.filter(n => n.def && !n.def.guild && n.town !== G.town && n.def.id !== 'maren'); const n = cands[Math.floor(Math.random() * cands.length)]; if (n) return { kind: 'steal', npc: n.id, gold, title: `Lift: ${n.name}`, text: `${n.name} in ${TW.TOWNS[n.town].name} owes a debt and pretends not to. Crouch close and lift the purse.` }; }
    const p = near(p => (p.kind === 'camp' || p.kind === 'ruin' || p.kind === 'tower') && !S.opened2[p.id]); return p && { kind: 'chest', poi: p.id, gold, title: `Score: ${p.name}`, text: `There is a strongbox at ${p.name} that nobody is watching closely enough. Open it and bring back the take.` }; }
  if (k === 'raiders') { const r = Math.random(); // tolls, scores and the odd bounty-hunter who has to go
    if (r < 0.34) { const cands = WD.npcs.filter(n => n.def && !n.def.guild && n.def.shop && !TW.TOWNS[n.town]?.outlaw && n.def.id !== 'maren'); const n = cands[Math.floor(Math.random() * cands.length)]; if (n) return { kind: 'steal', npc: n.id, gold, title: `Toll: ${n.name}`, text: `${n.name} in ${TW.TOWNS[n.town].name} has not paid the road toll. Crouch close and take it from the purse. Get seen and the watch will want you.` }; }
    if (r < 0.67) { const p = near(p => (p.kind === 'ruin' || p.kind === 'tower' || p.kind === 'lair') && !S.opened2[p.id]); if (p) return { kind: 'chest', poi: p.id, gold, title: `Score: ${p.name}`, text: `Word is there is a strongbox at ${p.name}, and whatever lives there is sitting on it. Open it and bring the hall its share.` }; }
    const p = near(p => p.kind === 'camp' && !String(p.id).startsWith('wb') && p.types.some(t => BAND_KEYS.has(t))); const mark = ['Sergeant Harl', 'Brother Fennick', 'Thief-Taker Uda', 'Iron Maud', 'Captain Ruadh', 'Gilles the Hound'][Math.floor(Math.random() * 6)];
    return p && { kind: 'mark', poi: p.id, mark, gold: gold + 30, title: `Hunter: ${mark}`, text: `${mark} hunts outlaws for bounty silver, and has bought the crew at ${p.name} to hunt for this hollow. That crew is no friend of ours now. Kill ${mark}.` }; }
  const p = near(p => p.types.length >= 1 && p.kind !== 'dungeon'); const mark = MARKS[Math.floor(Math.random() * MARKS.length)];
  return p && { kind: 'mark', poi: p.id, mark, gold: gold + 30, title: `Writ: ${mark}`, text: `${mark} has been weighed and found wanting. They hide at ${p.name}. Only ${mark} needs to die.` };
}
function gconOpts(n) {
  const d = n.def, g = d.guild, G = CT.GUILDS[g], st = gcon(g), c = st.c, opts = [];
  if (g === 'wolfshead') opts.push(...darkOpts(), ...siegeOpts(), ...capOpts());
  if (g === 'wolfshead') { const tot = Object.values(S.crime || {}).reduce((a, b) => a + b, 0); // the Band knows which clerks take silver
    if (tot > 0) opts.push([`Can the Band clear my name? (${S.guilds[g] >= 2 ? Math.ceil(tot / 2) : tot} gold)`, () => { const cost = S.guilds[g] >= 2 ? Math.ceil(tot / 2) : tot;
      if (S.gold < cost) return dialog(d.name, `Every bounty you carry comes to ${tot} gold. The clerks want ${cost}. Come back with it.${S.guilds[g] < 2 ? ' Reach Roadman and the Band pays half.' : ''}`, [['Farewell.', null]]);
      S.gold -= cost; S.crime = {}; sfx('level'); dialog(d.name, `${cost} gold, and a few ledgers in a few towns get a little wet. Your bounties are gone. Try not to need this again so soon.`, [['Farewell.', null]]); }]); }
  if (c && c.state === 'ready') opts.push([`${c.title}: it is done.`, () => { S.gold += c.gold; train({ warriors: 'block', mages: 'myst', thieves: 'sneak', assassins: 'short', raiders: 'axe' }[G.kind], 2); st.n++; st.total = (st.total || 0) + 1; st.c = null; if (S.tracked === 'gcon:' + g) S.tracked = 'main'; sfx('level');
    const next = TW.QUESTS.find(q => q.guild === g && !S.tq[q.id] && q.after && S.tq[q.after]?.state === 'complete');
    dialog(d.name, `Good work. ${c.gold} gold, as agreed.${next ? st.n >= GCON_NEED ? ` You have done enough small work. I have something that matters: ask me about ${next.title}.` : ` ${GCON_NEED - st.n} more contract${GCON_NEED - st.n > 1 ? 's' : ''} and I will trust you with real work.` : ''}`, [['Farewell.', null]]); }]);
  else if (c) opts.push([`${c.title}: how goes it?`, () => dialog(d.name, c.text, [['Track it.', () => (S.tracked = 'gcon:' + g)], ['I give it up.', () => { st.c = null; if (S.tracked === 'gcon:' + g) S.tracked = 'main'; msg('Contract abandoned.'); }], ['Back.', () => npcTalk(n)]])]);
  else opts.push(['Any contracts for me?', () => { const nc = gconNew(g); if (!nc) return dialog(d.name, 'Nothing today. Come back tomorrow.', [['Farewell.', null]]);
    dialog(d.name, `${nc.text}\n\nPay: ${nc.gold} gold.`, [['I will do it.', () => { st.c = { ...nc, giver: d.id, state: 'active' }; S.tracked = 'gcon:' + g; msg(`Contract taken: ${nc.title}`, 'gold'); }], ['Not now.', () => npcTalk(n)]]); }]);
  return opts;
}
function gconDone(g, why) { const c = S.gcon[g]?.c; if (!c || c.state !== 'active') return; c.state = 'ready'; msg(`${c.title}: ${why} Return to ${TW.npcName(c.giver)}.`, 'gold'); }
function gconCheck() {
  for (const [g, st] of Object.entries(S.gcon)) { const c = st.c; if (!c || c.state !== 'active' || !c.poi) continue; const p = W.POIS.find(x => x.id === c.poi); if (!p) continue;
    if (c.kind === 'visit' && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 25) gconDone(g, 'the reed hums and the reading is taken.');
    if (c.kind === 'clear' && poiCleared(p)) gconDone(g, 'it is cleared.');
    if (c.kind === 'mark') { const ents = live.get(p.id); if (ents && !ents.some(e => e.gmark)) { const e = ents.find(e => !e.dead); if (e) { nameFoe(e, c.mark); e.gmark = g; } } } }
}
function gconText(g) { const c = S.gcon[g]?.c; if (!c) return ''; if (c.state === 'ready') return `${c.title}: return to ${TW.npcName(c.giver)}.`;
  const p = c.poi && W.POIS.find(x => x.id === c.poi); const G = CT.GUILDS[g].name; return { clear: `${G} contract: clear ${p?.name}.`, visit: `${G} contract: take a reading at ${p?.name}.`, chest: `${G} contract: open the strongbox at ${p?.name}.`, mark: `${G} contract: kill ${c.mark} at ${p?.name}.`, steal: `${G} contract: crouch and pickpocket ${TW.npcName(c.npc)}.` }[c.kind]; }
function gconTarget(g) { const c = S.gcon[g]?.c; if (!c) return null; if (c.state === 'ready') return npcPos(c.giver); if (c.kind === 'steal') return npcPos(c.npc);
  if (c.kind === 'mark') { const e = live.get(c.poi)?.find(e => e.gmark && !e.dead); if (e) return e.mesh.position; } const p = W.POIS.find(x => x.id === c.poi); return p && new THREE.Vector3(p.x, H(p.x, p.z), p.z); }
// ---------- town quests ----------
function tqStart(q) { S.tq[q.id] = { state: 'active', n: 0, v: [] }; S.tracked = 'tq:' + q.id; msg(`Quest started: ${q.title}`, 'gold');
  if (q.kind === 'bring' && has(q.need)) msg(`You already carry what ${TW.npcName(q.giver)} needs.`); }
function TQkill(key, e = null) {
  if (e?.qid) { const st = S.tq[e.qid]; if (st?.state === 'active') { st.state = 'ready'; const q = TW.QUESTS.find(x => x.id === e.qid); msg(`${e.def.name} is dead. ${q.title}: return to ${TW.npcName(q.giver)}.`, 'gold'); } }
  if (e?.boss && dun && e.dunBoss) dungeonCleared();
  if (e?.gmark) gconDone(e.gmark, `${e.def.name} is dead.`);
  for (const q of TW.QUESTS) { const st = S.tq[q.id]; if (q.kind !== 'kill' || q.target !== key || st?.state !== 'active') continue; if (q.region && RG.regionKeyAt((e?.mesh.position ?? P.pos).x, (e?.mesh.position ?? P.pos).z) !== q.region) continue; st.n++; if (st.n >= q.n) { st.state = 'ready'; msg(`${q.title}: done. Return to ${TW.npcName(q.giver)}.`, 'gold'); } else msg(`${q.title}: ${st.n}/${q.n}`); } }
// Can this quest be offered now?
function canOffer(q) {
  if (S.tq[q.id]) return false;
  if (q.guild && S.guilds[q.guild] == null) return false;
  if (q.guild && q.after && (S.gcon[q.guild]?.n || 0) < GCON_NEED) return false;
  if (q.after && S.tq[q.after]?.state !== 'complete') return false;
  if (q.needMain && S.Q.stage < q.needMain) return false;
  if (q.main && q.after && !S.tq[q.after]) return false;
  if (q.id === 'troll' && S.tq.letter?.state !== 'complete') return false;
  return true;
}
function giveUnique(k) { const U = CT.UNIQUES[k]; const g = U.base === null ? IT.makeAccessory(U.slot, Math.max(4, IT.tierForLevel(C().lvl))) : IT.makeGear(U.slot, U.base, Math.max(4, IT.tierForLevel(C().lvl)), 2, null, null); g.name = U.name; g.bon = [...(g.bon || []), ...U.bon]; g.unique = k; S.gear.push(g); return g; }
function tqReward(q) {
  if (isCaptive(q.giver)) { S.tq[q.id].state = 'complete'; if (S.tracked === 'tq:' + q.id) S.tracked = 'main'; if (q.reward?.rank && q.guild) { const G = CT.GUILDS[q.guild]; S.guilds[q.guild] = Math.min(G.ranks.length - 1, (S.guilds[q.guild] || 0) + q.reward.rank); gcon(q.guild).n = 0; } if (C().lvl < SK.MAX_LEVEL) { C().lvlPts += (q.main || q.guild ? 2 : 1) * SK.lvlNeed(C().lvl) / 10; levelReady(); } return msg(`Quest complete: ${q.title}. A captive has nothing to give but what they know: experience only.`, 'gold'); }
  const R = q.reward, got = [], L = C().lvl; { const gn = TW.NPCS.find(n => n.id === q.giver); if (gn?.town) addRep(gn.town, q.main ? 12 : 6); }
  if (R.rank && q.guild) { const G = CT.GUILDS[q.guild]; S.guilds[q.guild] = Math.min(G.ranks.length - 1, (S.guilds[q.guild] || 0) + R.rank); gcon(q.guild).n = 0; got.push(`the rank of ${G.ranks[S.guilds[q.guild]]} in ${G.name}`); }
  if (R.unique) got.push(giveUnique(R.unique).name);
  if (R.gold) { const gd = Math.round(R.gold * (1 + 0.02 * (L - 1)) * (mark('light', 3) ? 1.1 : 1)); S.gold += gd; got.push(`${gd} gold`); }
  if (C().lvl < SK.MAX_LEVEL) { C().lvlPts += (q.main || q.guild ? 2 : 1) * SK.lvlNeed(C().lvl) / 10; got.push('renown toward your next level'); levelReady(); }
  for (const [k, n] of Object.entries(R.pots || {})) { S.pots[k] += n; got.push(`${n} tinctures`); }
  for (const [k, n] of Object.entries(R.mats || {})) { addMat(k, n); got.push(`${n} ${ingName(k)}`); }
  if (R.train) { train(R.train[0], R.train[1]); got.push(`${SK.SKILL[R.train[0]].name} training`); }
  if (R.learn) { for (const k of R.learn) known(k).push(...AL.INGREDIENTS[k].fx.filter(e => !known(k).includes(e))); got.push(`the secrets of ${R.learn.map(ingName).join(', ')}`); }
  const give = g => { S.gear.push(g); got.push(IT.gearName(g)); };
  if (R.gear) give(IT.randomGear(L + 1, Math.random, 1));
  if (R.jewel) give(IT.makeAccessory(['ring', 'amulet', 'cape'][Math.floor(Math.random() * 3)], Math.min(IT.TOP_TIER, IT.tierForLevel(L) + 1)));
  if (R.gearOf) { const [slot, base] = R.gearOf, t = Math.min(IT.TOP_TIER, IT.tierForLevel(L) + 1); give(base === null || ['ring', 'amulet', 'cape'].includes(slot) ? IT.makeAccessory(slot, t) : IT.makeGear(slot, base, t, 1, null, IT.rollAffix(t))); }
  S.tq[q.id].state = 'complete'; if (S.tracked === 'tq:' + q.id) S.tracked = 'main';
  msg(`Quest complete: ${q.title}. Received ${got.join(', ')}.`, 'gold'); sfx('level'); setTimeout(() => autoSave('quest'), 50);
  if (q.main) { S.tracked = 'main'; const next = TW.QUESTS.find(x => x.main && x.after === q.id); if (next) msg(`Next: ${next.title}. Speak with ${TW.npcName(next.giver)}${next.needLvl > C().lvl ? ` (level ${next.needLvl})` : ''}.`, 'gold'); }
  if (q.final) setTimeout(ending, 400);
}
function ending() {
  dialog('The Sun-Disk', 'The disk is warm in your hands, and the crown is cold on your brow. Below you the Underriver runs out into the dark, and above you a pale sun waits to be rowed home.\n\nHow does this Age end?', [
    ['Rekindle the sun. Row it home.', () => { S.ending = 'sun'; msg('You row the Sun Barque up out of the dark. Dawn comes gold over Aurenth, and stays. (You keep the Sun-Disk.)', 'gold'); giveUnique('sundisk'); gearDirty(); D = derived(); }],
    ['Wear the crown. Rule the dead.', () => { S.ending = 'crown'; msg('You set the Hollow Crown on your brow. The dead of every land bow. (The Hollow Crown is yours to wear.)', 'gold'); giveUnique('hollowcrown'); gearDirty(); D = derived(); }],
    ['Let the Age end.', () => { S.ending = 'end'; msg('You let the disk sink into the dark water. The sun sets on this Age, and something new stirs in the deep. (The world goes on; you may keep exploring.)', 'gold'); }],
  ]);
}
// Quest lines everyone shares: offers, hand-ins and progress, for any person (Maren included).
function questOpts(id, name, back) {
  const opts = [];
  for (const q of TW.QUESTS) { const st = S.tq[q.id];
    if (q.kind === 'deliver' && q.to === id && st?.state === 'active') opts.push([`Hand over ${q.item || 'the letter'} (${q.title}).`, () => dialog(name, q.done, [['Thank you.', () => tqReward(q)]])]);
    if (q.giver !== id) continue;
    if (!st) { if (!canOffer(q)) continue; if (q.needLvl && C().lvl < q.needLvl) { if (q.main || q.guild) opts.push([`${q.title} (needs level ${q.needLvl})`, () => dialog(name, 'Come back when you are stronger. This is not work for a beginner.', [['Back.', back]])]); continue; }
      opts.unshift([`${q.guild ? 'Guild work' : q.main ? 'Story' : 'Work'}: ${q.title}`, () => dialog(name, q.text, [['I will do it.', () => tqStart(q)], ['Not now.', back]])]); }
    else if (st.state === 'ready' || (st.state === 'active' && q.kind === 'bring' && has(q.need))) opts.unshift([`${q.title}: it is done.`, () => { if (q.kind === 'bring') pay(q.need); dialog(name, q.done, [['Farewell.', () => tqReward(q)]]); }]);
    else if (st.state === 'active') opts.push([`${q.title}: how goes it?`, () => dialog(name, questText('tq:' + q.id), [['Track this quest.', () => (S.tracked = 'tq:' + q.id)], ['Back.', back]])]); }
  return opts;
}
// Camps of thinking monsters (content.js WARBANDS): innkeepers pay to have them broken. Up to three at once.
function warbandOpts(n) {
  const d = n.def, opts = []; S.wq ??= {};
  for (const [id, w] of Object.entries(S.wq)) if (w.giver === d.id && w.state === 'ready') { const p = W.POIS.find(x => x.id === id); opts.push([`${p.name} is broken.`, () => { S.gold += w.gold; delete S.wq[id]; train('merc', 2); addRep(d.town, 6); if (C().lvl < SK.MAX_LEVEL) { C().lvlPts += SK.lvlNeed(C().lvl) / 10; levelReady(); } if (S.tracked === 'wq:' + id) S.tracked = 'main'; msg(`Paid ${w.gold} gold for breaking ${p.name}.`, 'gold'); sfx('level'); }]); }
  if (Object.values(S.wq).filter(w => w.state === 'active').length < 3) opts.push(['Any monster camps troubling folk?', () => {
    const T = TW.TOWNS[d.town], c = W.POIS.filter(p => p.warband && !S.wq[p.id] && !poiCleared(p)).sort((a, b) => Math.hypot(a.x - T.x, a.z - T.z) - Math.hypot(b.x - T.x, b.z - T.z));
    if (!c.length) return dialog(d.name, 'No word of any. Someone must have been busy.', [['Farewell.', null]]);
    const p = c[0], R0 = RG.REGIONS.find(r => r.key === p.region), gold = 90 + C().lvl * 20 + p.types.length * 18 + (p.danger || 0) * 14, pets = (p.tame || []).map(k => ENEMIES[k].name);
    dialog(d.name, `There is a ${p.name} out in ${R0.name}: ${p.types.length - pets.length} of them${pets.length ? `, with ${pets.join(' and ')} they have tamed` : ''}. They raid the roads and fight as one. Break the camp and the town pays ${gold} gold.`, [['I will break it.', () => { S.wq[p.id] = { giver: d.id, gold, state: 'active' }; S.tracked = 'wq:' + p.id; msg(`Camp quest: break ${p.name}.`, 'gold'); }], ['Not now.', () => npcTalk(n)]]); }]);
  return opts;
}
function bountyOpts(n) {
  const d = n.def, b = S.bounty, opts = [];
  if (b && b.giver === d.id && b.state === 'ready') opts.push(['The bounty is done.', () => { S.gold += b.gold; train('merc', 2); addRep(d.town, 4); msg(`Bounty paid: ${b.gold} gold.`, 'gold'); S.bounty = null; if (S.tracked === 'bounty') S.tracked = 'main'; sfx('level'); }]);
  else if (!b || b.state === 'complete') opts.push(['Any bounties posted?', () => {
    const T = TW.TOWNS[d.town], cands = W.POIS.filter(p => !p.core && !p.landmark && p.types.length >= 2 && !poiCleared(p) && Math.hypot(p.x - T.x, p.z - T.z) < 1400).sort((a, c) => Math.hypot(a.x - T.x, a.z - T.z) - Math.hypot(c.x - T.x, c.z - T.z));
    if (!cands.length) return dialog(d.name, 'Nothing posted. The roads are quiet for once.', [['Farewell.', null]]);
    const p = cands[Math.floor(Math.random() * Math.min(5, cands.length))], gold = 60 + C().lvl * 18 + p.types.length * 15 + (p.danger || 0) * 12;
    dialog(d.name, `Posted on the board: ${p.name}, out in ${RG.REGIONS.find(r => r.key === p.region).name}. ${p.types.length} of them. The reeves pay ${gold} gold to whoever clears it.`, [['I will take it.', () => { S.bounty = { poi: p.id, giver: d.id, gold, state: 'active' }; S.tracked = 'bounty'; msg(`Bounty taken: clear ${p.name}.`, 'gold'); }], ['Not now.', () => npcTalk(n)]]); }]);
  return opts;
}
function npcTalk(n) {
  if (['diogenes', 'narcissus', 'fisherking'].includes(n.def?.id)) curioFound(n.def.id);
  if (n.mesh) SND.voice('greet', { id: n.def.id, gender: TW.npcGender(n.def), race: n.def.race }, n.mesh.position);
  const d = n.def, pp = P.crouch ? [['[Pickpocket] Lift a purse.', () => pickpocket(n)]] : [], opts = questOpts(d.id, d.name, () => npcTalk(n));
  const G = d.guild && CT.GUILDS[d.guild];
  if (G && S.guilds[d.guild] == null) opts.unshift([`Ask to join ${G.name}.`, () => dialog(d.name, `${G.blurb}\n\n${G.join}`, [['I join.', () => { S.guilds[d.guild] = 0; msg(`You have joined ${G.name} as ${G.ranks[0]}.`, 'gold'); sfx('level'); npcTalk(n); }], ['Not now.', () => npcTalk(n)]])]);
  else if (G) { opts.unshift(...gconOpts(n)); opts.push([`Ask about ${G.name}.`, () => dialog(d.name, `${G.blurb} You are ${G.ranks[S.guilds[d.guild]]}.${TW.QUESTS.some(q => q.guild === d.guild && !S.tq[q.id] && q.after && S.tq[q.after]?.state === 'complete') && (S.gcon[d.guild]?.n || 0) < GCON_NEED ? ` Finish ${GCON_NEED - (S.gcon[d.guild]?.n || 0)} more contract${GCON_NEED - (S.gcon[d.guild]?.n || 0) > 1 ? 's' : ''} and I will give you the work that earns your next rank.` : ''}`, [['Back.', () => npcTalk(n)]])]); }
  if (d.inn) opts.push(...bountyOpts(n), ...warbandOpts(n));
  if (d.shop && d.black && SV('lock') < 25) opts.push(['[Thievery 25] Show me what you really sell.', () => dialog(d.name, 'Never seen you before. Come back when you have quicker hands and a quieter mouth.', [['Farewell.', null]])]);
  else if (d.shop) opts.push([d.black ? 'Show me what you really sell.' : 'Show me your wares.', () => openTrade(d.shop)]);
  opts.push(...crownOpts(n), ...lordOpts(n), ...kidOpts());
  opts.push(...followOpts(n));
  if (!d.guildless && bandRank() >= 3 && capOk(d) && !mark('light', 3)) opts.push([`[Wolfshead] Seize ${d.name.split(',')[0]} for the pens.`, () => capSeize(n)]);
  if (!d.guildless) opts.push(...famOpts({ id: d.id, name: d.name.split(',')[0], race: d.race, gender: TW.npcGender(d), town: n.town || d.town }, () => npcTalk(n)));
  if (d.station) opts.push([{ anvil: 'Let me use your anvil.', cauldron: 'Let me use your cauldron.', enchant: 'Let me use the soul shrine.' }[d.station], () => openCraft(d.station)]);
  if (d.id === 'smith') opts.push(['Let me use the workbench.', () => openCraft('bench')]);
  for (const [topic, text] of d.lore || []) opts.push([`Ask about ${topic.toLowerCase()}.`, () => dialog(d.name, text, [['Tell me more.', () => npcTalk(n)], ['Farewell.', null]])]);
  opts.push(['[Persuade] Surely you can spare a little.', () => { if (persuade(40)) { const g = 10 + Math.floor(Math.random() * 20); S.gold += g; msg(`${d.name.split(',')[0]} gives you ${g} gold.`); } else msg(`${d.name.split(',')[0]} is not moved.`); }]);
  dialog(d.name, S.crown ? `${royalAddress()}. ${d.greet}` : S.dark ? `(${d.name.split(',')[0]} will not meet your eyes.) ${S.dark.rank === 'dread' ? 'Dread Majesty' : 'My liege'}. ${['Whatever you need. Please.', 'We have paid the tribute. All of it.', 'The town is yours, as you see.'][(d.id.length + famToday()) % 3]}` : d.greet, [...opts.slice(0, 12), ['Farewell.', null], ...pp]);
}
function talk(n) {
  if (n.def) return npcTalk(n);
  const Q = S.Q, pp = P.crouch ? [['[Pickpocket] Lift a purse.', () => pickpocket(n)]] : [];
  if (n.id === 'maren') {
    const N = 'Elder Maren';
    if (Q.stage === 0) dialog(N, 'You have the look of someone who can swing a blade. The sun rises later and paler every morning, and the Greywood pack grows bold in the long nights. Thin their numbers, four should do it, and Harrowmere will see you paid.', [['I will hunt them.', () => { Q.stage = 1; S.tracked = 'main'; msg('Quest started: The Greywood Pack', 'gold'); }], ['Another time.', null], ...pp]);
    else if (Q.stage === 1 && Q.kills < 4) dialog(N, `The pack still prowls the treeline. ${Q.kills} of four so far.`, [['I will keep at it.', null], ['[Persuade] Tell me what you know about the barrow.', () => { if (persuade(20)) msg('Maren: "The Warden fears silver. Remember that."'); else msg('Maren: "Wolves first."'); }]]);
    else if (Q.stage === 1) { const reward = r => { S.gold += r; S.pots.hp += 2; Q.stage = 3; S.tracked = 'main'; msg(`+${r} gold, 2 healing tinctures. Quest started: The Hollow Crown`, 'gold'); };
      dialog(N, 'Four of them. Take 60 gold and two of my tinctures.\n\nBut wolves are not what keeps me awake. Lights burn in the old barrow north along the cart track. They say the Hollow Warden walks again, still wearing the crown it was buried with. Put it to rest, and bring me that crown.', [['I will go to the barrow.', () => reward(60)], ['[Persuade] Sixty gold for four wolves? The pack nearly had me.', () => { if (persuade(30)) { msg('Persuaded. Maren pays more.'); reward(90); } else { msg('Maren is not moved.'); reward(60); } }]]); }
    else if (Q.stage === 3 && !Q.crown) dialog(N, 'Follow the cart track north out of the village, past the Greywood. The barrow sits where the land begins to climb.', [['On my way.', null]]);
    else if (Q.stage === 3) dialog(N, 'The Hollow Crown. Cold as river ice, and it hums. It spoke to you, didn\u2019t it.\n\nTake 250 gold. And go to the Pantheon Ring south of the village, at the heart of Aurenth. Every god of every land has a flame there, but their shrines stand far away in their own lands. Find a shrine and its flame wakes at the Ring; pray at it and the god may ask something of you.', [['Farewell, Elder.', () => { S.gold += 250; Q.stage = 4; S.tracked = 'main'; msg('Quest complete: The Hollow Crown', 'gold'); }]]);
    else dialog(N, 'The barrow is quiet again, though the sky is not. The gods at the Ring have work for you.', [...questOpts('maren', N, () => talk(n)), ['Farewell.', null], ['[Persuade] The Vale owes me more than thanks.', () => { if (persuade(45)) { S.gold += 40; msg('Maren sighs and hands you 40 gold.'); } else msg('Maren: "Do not push your luck."'); }], ...pp]);
  } else if (n.id === 'guard') dialog(n.name, ['The nights grow longer and the beasts bolder. Stay on the road.', 'Brynja at the anvil will tell you: bring metal and leather and you can forge anything.', 'A one-eyed giant in the western hills, they say, and a lion that shrugs off arrows in the south-west.'][Math.floor(Math.random() * 3)], [['Farewell.', null], ['[Persuade] Surely the guard has a spare tincture.', () => { if (persuade(35)) { S.pots.hp++; msg('Tobin hands you a tincture.'); } else msg('Tobin: "Buy your own."'); }], ...pp]);
}
function pickpocket(n) {
  const ch = 20 + (mark('dark', 0) ? 10 : 0) - (mark('light', 0) ? 10 : 0) + SV('pick') * 0.6 + A('agi') * 0.2 + SV('sneak') * 0.15 + pk('pick') + (viewAngle(n.mesh) > 100 ? 20 : viewAngle(n.mesh) > 65 ? 5 : -10); // people see about 65 degrees each side
  if (Math.random() * 100 < ch) { const g = 8 + Math.floor(Math.random() * 20); S.gold += g; msg(`You lift ${g} gold from ${n.name.split(',')[0]}.`); if (SV('lock') >= 25 && Math.random() < 0.1 + SV('lock') / 400) { const tr = IT.makeAccessory(Math.random() < 0.5 ? 'ring' : 'amulet', IT.tierForLevel(C().lvl)); tr.hot = Math.floor(S.days || 0); S.gear.push(tr); msg(`...and a ${tr.name}. Sell it to a fence.`, 'gold'); } train('pick', 3); godProgress(null, 'pick');
    for (const [g, st] of Object.entries(S.gcon)) if (st.c?.kind === 'steal' && st.c.npc === n.id) gconDone(g, 'the purse is yours.');
    for (const q of TW.QUESTS) if (q.kind === 'steal' && q.from === n.id && S.tq[q.id]?.state === 'active') { S.tq[q.id].state = 'ready'; msg(`You also lift ${q.item}. Return to ${TW.npcName(q.giver)}.`, 'gold'); } }
  else { msg('Caught with your hand in a purse!'); addCrime(townAt(n.mesh.position.x, n.mesh.position.z, 400), 25 + C().lvl * 3, 'pickpocketing'); addRep(townAt(n.mesh.position.x, n.mesh.position.z, 400), -2); train('pick', 1); }
}
function talkGod(sh) {
  const g = sh.god, q = S.gq[g.key];
  if (!q) dialog(`${g.god}, ${g.land} god of ${g.domain}`, `${g.quest.text}\n\nBlessing: ${g.blessing}`, [['I accept.', () => { S.gq[g.key] = { state: 'active', n: 0 }; S.tracked = g.key; msg(`Quest started: ${g.quest.title}`, 'gold'); }], ['Not yet.', null]]);
  else if (q.state === 'active') dialog(g.god, `${g.quest.title}: ${q.n} of ${g.quest.n}. ${g.quest.text}`, [['Track this quest.', () => (S.tracked = g.key)], ['Farewell.', null]]);
  else if (q.state === 'done') dialog(g.god, `It is done. Receive the blessing of ${g.god}.\n\n${g.blessing}`, [['Accept the blessing.', () => { q.state = 'blessed'; C().blessings.push(g.key); if (S.tracked === g.key) S.tracked = 'main'; msg(`Blessing of ${g.god}: ${g.blessing}`, 'gold'); sfx('level'); D = derived(); }]]);
  else dialog(g.god, `You carry my blessing. ${g.blessing}`, [['Farewell.', null]]);
}

// ---------- gear, crafting, trade ----------
function equip(g) {
  if (g.lvl > C().lvl) { msg(`You must be level ${g.lvl} to use ${g.name}.`); return; }
  let sl = g.slot; if (sl === 'ring') sl = !S.eq.ring1 ? 'ring1' : !S.eq.ring2 ? 'ring2' : 'ring1';
  for (const k of IT.EQUIP) if (S.eq[k] === g.id) S.eq[k] = null;
  if (sl === 'shield') S.eq.off = null; if (sl === 'weapon' && (!IT.canDual(g) || S.eq.off === g.id)) S.eq.off = null;
  S.eq[sl] = g.id; gearDirty(); if (sl === 'weapon' || sl === 'shield') setHandWeapon(); if (['helmet', 'chest', 'greaves', 'boots', 'shield', 'cape'].includes(sl) && body) M.dress(body, wornArmor()); D = derived(); msg(`Equipped ${IT.gearName(g)}.`);
}
function unequip(id) { for (const k of IT.EQUIP) if (S.eq[k] === id) S.eq[k] = null; if (S.eq.off === id || !gearById(S.eq.weapon)) S.eq.off = null; gearDirty(); setHandWeapon(); if (body) M.dress(body, wornArmor()); D = derived(); }
const isWorn = id => IT.EQUIP.some(k => S.eq[k] === id) || S.eq.off === id;
// Dual wielding: a one-handed weapon in the off hand (takes the shield's place) while the main hand holds one too.
function offHand() { const o = gearById(S.eq.off), m = gearById(S.eq.weapon); return o && m && o.id !== m.id && IT.canDual(o) && IT.canDual(m) ? o : null; }
// The off hand hits for 25% at Dual Wielding 0, 50% at 25, 75% at 50, 100% at 75; at 100 both hands hit for 125%.
const dualStep = () => Math.min(4, Math.floor(SV('blunt') / 25));
const offMult = () => (dualStep() >= 4 ? 1.25 : Math.min(1, [0.25, 0.5, 0.75, 1][dualStep()] * (1 + pk('offDmg')))), mainDualMult = () => (offHand() && dualStep() >= 4 ? 1.25 : 1);
function equipOff(g) { if (!g || !IT.canDual(g)) return msg('Only a one-handed sword, axe, mace or dagger can go in the off hand.');
  if (g.lvl > C().lvl) return msg(`You must be level ${g.lvl} to use ${g.name}.`);
  if (S.eq.weapon === g.id) { const other = S.gear.find(x => x.id !== g.id && IT.canDual(x) && x.lvl <= C().lvl); if (!other) return msg('Hold a second one-handed weapon in your main hand first.'); S.eq.weapon = other.id; }
  const m = gearById(S.eq.weapon); if (!m || !IT.canDual(m)) return msg('Your main hand needs a one-handed weapon to dual wield.');
  S.eq.off = g.id; S.eq.shield = null; gearDirty(); setHandWeapon(); if (body) M.dress(body, wornArmor()); D = derived(); msg(`Off hand: ${IT.gearName(g)}. You are dual wielding.`); }
function bestOf(base) { let b = null; for (const g of S.gear) if (g.slot === 'weapon' && g.base === base && g.lvl <= C().lvl && (!b || IT.weaponDmg(g) > IT.weaponDmg(b))) b = g; return b; }
const SLOTKEYS = ['sword', 'mace', 'axe', 'spear', 'bow', 'dagger', 'fists', 'staff'];
function quick(i) { const base = SLOTKEYS[i]; if (base === 'fists') { S.eq.weapon = null; gearDirty(); setHandWeapon(); msg('Fists.'); return; } const g = bestOf(base); if (g) equip(g); else msg(`You have no ${IT.WEAPONS[base].name.toLowerCase()} you can use. Make one at the anvil or workbench.`); }
const smithCap = () => 1 + Math.floor(SV('smithing') / 25) + (bless('tierCap') ? 2 : 0);
const smithReq = t => Math.max(0, IT.TIERS[t].smith - (bless('tierCap') ? 15 : 0));
let forgeTrad = null;
function forge(slot, base, tier, opt = {}) {
  const cost = IT.costFor(slot, base, tier, opt.kind, opt.style), T = IT.TIERS[tier];
  if (C().lvl < T.lvl) return msg(`${T.name} gear needs level ${T.lvl}.`);
  if (SV('smithing') < smithReq(tier)) return msg(`${T.name} needs Smithing ${smithReq(tier)}.`);
  if (!has(cost)) return msg('Not enough materials.');
  const needR = tier - 4, gemUse = needR > 0 ? gemList().filter(k => IT.gemOf(k).r >= needR).sort((a, b) => IT.MATS[a].value - IT.MATS[b].value)[0] : null;
  if (needR > 0 && !gemUse) return msg(`${T.name} needs a gem of rank ${needR} or better worked into it.`);
  if (gemUse) { addMat(gemUse, -1); msg(`The ${IT.gemName(gemUse)} melts into the metal.`); }
  S.stats ??= {}; S.stats.crafted = (S.stats.crafted || 0) + 1;
  craftPay(cost); const g = IT.ACCESSORIES[slot] ? IT.makeAccessory(slot, tier) : IT.makeGear(slot, base, tier, 0, null, null, opt); fineMark(g); S.gear.push(g); msg(`You make ${g.name}.`);
  if ((slot === 'ring' || slot === 'amulet') && jewelGem && S.mats[jewelGem] > 0) { const gi = IT.gemOf(jewelGem), cp = gemCap(g); if (gi.kinds.length <= cp.fx && gi.r <= cp.rank && !gemHasDmg(gi)) { setGem(g.id, jewelGem, gemPower() * 1.2, true); train('enchant', 1); } else msg('That gem is too strong for this metal, so you keep it.'); jewelGem = null; } train('smithing', 3 + tier * 2); godProgress(null, 'smith'); sfx('block');
}
function temper(g) {
  if (g.plus >= smithCap()) return msg(`Your Smithing allows tempering to +${smithCap()}.`);
  const c = IT.temperCost(g); if (!has(c) || S.gold < 10) return msg(`Tempering needs ${needText(c)} and 10 gold.`);
  craftPay(c); S.gold -= 10; g.plus++; fineMark(g); gearDirty(); msg(`${IT.gearName(g)} tempered.`); train('smithing', 2 + g.tier); godProgress(null, 'smith'); sfx('block'); if (g.id === S.eq.weapon) setHandWeapon();
}
function craftRare(r) {
  if (C().lvl < r.lvl) return msg(`${r.name} needs level ${r.lvl}.`);
  if (!has(r.need)) return msg('Missing materials.');
  craftPay(r.need); const g = IT.makeGear(r.slot, r.base ?? null, Math.max(r.tier ?? 2, IT.tierForLevel(C().lvl)), 0, r); fineMark(g);
  S.gear.push(g); msg(`You craft ${r.name}!`, 'gold'); train('smithing', 8); sfx('level');
}
// ---------- gems ----------
const gemList = () => Object.keys(S.mats).filter(k => S.mats[k] > 0 && IT.gemOf(k)).sort((a, b) => IT.MATS[b].value - IT.MATS[a].value);
const gemPower = () => +((0.75 + SV('enchant') / 200 + pk('ench') / 20) * (1 + craftB() * 0.5)).toFixed(3);
function gemText(gm, pw = gm.pw ?? 1) { return gm.kinds.map(k => { const e = IT.gemEffect(k, gm.r, pw); return e.skill ? `+${e.amt} ${SK.SKILL[e.skill].name}` : `+${e.amt} ${IT.GEMS[k].text}`; }).join(', '); }
const gemHasDmg = gi => gi.kinds.some(k => IT.GEMS[k].dmg);
// How much enchantment gear can hold rises with its metal: iron holds one weak effect, Primordial holds any gem at all.
const GEM_CAP = [[1, 2], [1, 3], [2, 4], [2, 5], [3, 6], [3, 7], [4, 8], [4, 9], [6, 10], [Infinity, 10]];
const gemCap = g => { const [fx, rank] = GEM_CAP[Math.max(0, Math.min(9, g.tier ?? 0))]; return { fx: fx - (S.ench[g.id] && fx !== Infinity ? 1 : 0), rank }; };
const capText = g => { const c = gemCap(g); return c.fx === Infinity ? 'holds any gem' : `holds up to ${Math.max(0, c.fx)} effect${c.fx === 1 ? '' : 's'}, rank ${c.rank} at most`; };
function setGem(gid, key, power = gemPower(), free = false) {
  const g = gearById(gid), gi = IT.gemOf(key); if (!g || !gi || !(S.mats[key] > 0)) return msg('You have no such gem.');
  if (gemHasDmg(gi) && g.slot !== 'weapon') return msg('Gems that add damage can only be set in a weapon.');
  { const cp = gemCap(g); if (gi.kinds.length > cp.fx) return msg(`${IT.gearName(g)} is ${IT.TIERS[g.tier ?? 0].name} and can hold only ${Math.max(0, cp.fx)} effect${cp.fx === 1 ? '' : 's'}${S.ench[g.id] ? ' (its soul enchantment takes one)' : ''}. Better metal holds more.`); if (gi.r > cp.rank) return msg(`${IT.TIERS[g.tier ?? 0].name} gear can hold gems up to rank ${cp.rank}. Better metal holds stronger gems.`); }
  if (!free) { if ((S.mats.soul || 0) < 1) return msg('Setting a gem needs 1 soul shard.'); addMat('soul', -1); }
  addMat(key, -1); if (g.gem) { addMat(g.gem.key, 1); msg(`You prise out the ${IT.gemName(g.gem.key)} and keep it.`); }
  g.gem = { key, kinds: gi.kinds, r: gi.r, pw: power }; gearDirty(); if (g.id === S.eq.weapon) setHandWeapon();
  msg(`${IT.gearName(g)} now holds ${IT.gemName(key)}: ${gemText(g.gem)}.`, 'gold'); if (!free) train('enchant', 2 + gi.r * 0.5); sfx('level');
}
function combineGems(key) { // Enchanting 50: three gems of one kind and rank become one of the next rank
  const gi = IT.gemOf(key); if (!gi || SV('enchant') < 50) return msg('Combining gems needs Enchanting 50.');
  if (gi.r >= 10) return msg('That gem is already rank 10.'); if ((S.mats[key] || 0) < 3) return msg('Combining needs three of the same gem and rank.');
  const out = gi.fused ? IT.fusedKey(gi.kinds, gi.r + 1) : IT.gemKey(gi.kinds[0], gi.r + 1); IT.registerGem(out);
  addMat(key, -3); addMat(out, 1); train('enchant', 3 + gi.r); msg(`Three become one: ${IT.gemName(out)}.`, 'gold'); sfx('level');
}
let fuseSel = null;
// ---------- Transmutation: change ore, supplies and gems with magicka ----------
const TM_ORES = IT.ORES.filter(o => o.ingot).sort((a, b) => a.t - b.t), TM_SUP = ['pelt', 'wood', 'silk', 'bone', 'feather', 'fang', 'scale', 'linen', 'clay', 'ember', 'ecto', 'horn', 'venom', 'coal'];
const tmOreCap = () => Math.min(9, 1 + Math.floor(SV('transmute') / 11)), tmGemCap = () => Math.min(4, Math.floor(SV('transmute') / 25));
const tmK = () => Math.max(0.3, 1 - SV('transmute') / 250 - pk('tmCost')), tmRatio = () => (pk('tmRatio') ? 2 : 3);
let tmSup = null, tmGemSel = null;
const tmOreCost = (t, steps) => Math.round((10 + 5 * t) * steps * tmK()), tmGemCost = r => Math.round((15 + 4 * r) * tmK() * (1 - pk('tmGem')));
function tmDone(out, n, tr) { const extra = Math.random() < craftB() ? 1 : 0; addMat(out, n + extra); train('transmute', tr); sfx('level'); burst(P.pos.clone().setY(P.pos.y + 1.2), 0xc0a0ff, 0.8); msg(`Transmuted: ${n + extra} ${IT.MATS[out]?.name ?? out}${extra ? ' (one extra, fine work)' : ''}.`, 'gold'); }
function tmOre(arg) { const [k, st] = arg.split(':'), steps = +st || 1, i = TM_ORES.findIndex(o => o.key === k), to = TM_ORES[i + steps]; if (i < 0 || !to) return; if (steps > 1 && !pk('tmTwo')) return;
  if (to.t > tmOreCap()) return msg(`Your Transmutation can only reach ${TM_ORES.filter(o => o.t <= tmOreCap()).pop().name}.`); const need = tmRatio() ** steps, mc = tmOreCost(to.t, steps);
  if ((S.mats[k] || 0) < need) return msg(`That needs ${need} ${IT.MATS[k].name}.`); if (P.mp < mc) return msg('Not enough magicka.'); P.mp -= mc; craftPay({ [k]: need }, true); tmDone(to.key, 1, 1 + to.t * 0.3 * steps); }
function tmSupply(arg) { const [f, t] = arg.split(':'), need = tmRatio(), mc = Math.round(8 * tmK()); if (!TM_SUP.includes(f) || !TM_SUP.includes(t) || f === t) return;
  if ((S.mats[f] || 0) < need) return msg(`That needs ${need} ${IT.MATS[f].name}.`); if (P.mp < mc) return msg('Not enough magicka.'); P.mp -= mc; craftPay({ [f]: need }, true); tmDone(t, 1, 0.8); }
function tmGem(arg) { const [k, kind] = arg.split('|'), gi = IT.gemOf(k); if (!gi || gi.fused || !IT.GEMS[kind] || kind === gi.kinds[0]) return; if (IT.GEMS[kind].rar > tmGemCap()) return msg(`Your Transmutation cannot make ${IT.GEM_RAR[IT.GEMS[kind].rar]} gems yet.`);
  const mc = tmGemCost(gi.r); if (!(S.mats[k] > 0)) return; if (P.mp < mc) return msg('Not enough magicka.'); P.mp -= mc; addMat(k, -1); const out = IT.gemKey(kind, gi.r); IT.registerGem(out); tmGemSel = null; tmDone(out, 1, 2 + gi.r * 0.3); }
function transmuteHTML() {
  const v = SV('transmute'), r = tmRatio(), oc = tmOreCap(), btn = (act, arg, ok, label) => `<button data-act="${act}" data-arg="${arg}" ${ok ? '' : 'disabled'}>${label}</button>`;
  let h = `<p class="note">Transmutation ${Math.round(v)}: ${r} of an ore become 1 of the next ore up (as far as ${esc(TM_ORES.filter(o => o.t <= oc).pop().name)}), ${r} of one supply become 1 of another, and a gem can become another of the same rank (up to ${IT.GEM_RAR[tmGemCap()]}). Each costs magicka (you have ${Math.floor(P.mp)}). Crafting can save your materials or make one extra.</p><h4>Ore</h4>`;
  const ores = TM_ORES.slice(0, -1).filter(o => (S.mats[o.key] || 0) > 0);
  h += ores.length ? ores.map(o => { const i = TM_ORES.indexOf(o), to = TM_ORES[i + 1], to2 = TM_ORES[i + 2];
    return `<div class="row"><div><b>${esc(o.name)} ×${S.mats[o.key]}</b><small>${r} → 1 ${esc(to.name)} · ${tmOreCost(to.t, 1)} magicka</small></div><div class="acts">${btn('tmore', o.key + ':1', to.t <= oc && S.mats[o.key] >= r && P.mp >= tmOreCost(to.t, 1), to.t <= oc ? `To ${esc(to.name)}` : 'Beyond your skill')}${pk('tmTwo') && to2 ? btn('tmore', o.key + ':2', to2.t <= oc && S.mats[o.key] >= r * r && P.mp >= tmOreCost(to2.t, 2), `${r * r} to ${esc(to2.name)}`) : ''}</div></div>`; }).join('') : '<p class="note">You carry no ore that can be raised.</p>';
  h += '<h4>Supplies</h4>'; const sup = TM_SUP.filter(k => (S.mats[k] || 0) > 0);
  h += sup.length ? `<div class="center">${sup.map(k => `<button data-act="tmsupsel" data-arg="${k}" class="${tmSup === k ? 'gold' : ''}">${esc(IT.MATS[k].name)} ×${S.mats[k]}</button>`).join('')}</div>` + (tmSup && S.mats[tmSup] > 0 ? `<p class="note">Change ${r} ${esc(IT.MATS[tmSup].name)} into (${Math.round(8 * tmK())} magicka):</p><div class="center">${TM_SUP.filter(k => k !== tmSup).map(k => btn('tmsup', `${tmSup}:${k}`, S.mats[tmSup] >= r && P.mp >= Math.round(8 * tmK()), esc(IT.MATS[k].name))).join('')}</div>` : '') : '<p class="note">You carry no supplies to change.</p>';
  h += '<h4>Gems</h4>'; const gems = gemList().filter(k => !IT.gemOf(k).fused);
  h += gems.length ? `<div class="center">${gems.map(k => `<button data-act="tmgemsel" data-arg="${k}" class="${tmGemSel === k ? 'gold' : ''}">${esc(IT.gemName(k))} ×${S.mats[k]}</button>`).join('')}</div>` + (tmGemSel && S.mats[tmGemSel] > 0 ? (() => { const gi = IT.gemOf(tmGemSel), mc = tmGemCost(gi.r);
    return `<p class="note">Change it into another rank ${gi.r} gem (${mc} magicka):</p><div class="center">${Object.entries(IT.GEMS).filter(([q]) => q !== gi.kinds[0]).sort((a, b) => a[1].rar - b[1].rar).map(([q, G]) => btn('tmgem', `${tmGemSel}|${q}`, G.rar <= tmGemCap() && P.mp >= mc, `${esc(G.name)}${G.rar > tmGemCap() ? ' (locked)' : ''}`)).join('')}</div>`; })() : '') : '<p class="note">You carry no gems.</p>';
  return h; }
function fuseGems(a, b) { // Enchanting 75: two different gems become one holding both effects; at 100 any number of effects stack
  const A = IT.gemOf(a), B = IT.gemOf(b), sv = SV('enchant'); if (!A || !B || a === b) return msg('Pick two different gems.');
  if (sv < 75) return msg('Fusing gems needs Enchanting 75.');
  const kinds = [...new Set([...A.kinds, ...B.kinds])]; if (kinds.length === A.kinds.length && kinds.length === B.kinds.length) return msg('Those gems hold the same effects already.');
  if (sv < 100 && kinds.length > 2) return msg('Until Enchanting 100 a fused gem can hold only two effects.');
  const r = Math.min(A.r, B.r), out = IT.fusedKey(kinds, r); IT.registerGem(out);
  addMat(a, -1); addMat(b, -1); addMat(out, 1); train('enchant', 5 + r); msg(`The stones run together: ${IT.gemName(out)} (${gemText({ kinds, r }, gemPower())}).`, 'gold'); sfx('level');
}
function enchantWeapon(type) {
  const g = gearById(S.eq.weapon); if (!g) return msg('Equip a weapon first.');
  if ((S.mats.soul || 0) < 3) return msg('Enchanting needs 3 soul shards.');
  if (g.gem && !S.ench[g.id] && g.gem.kinds.length >= GEM_CAP[Math.min(9, g.tier ?? 0)][0]) return msg(`${IT.gearName(g)} already holds as much enchantment as its metal allows.`);
  craftPay({ soul: 3 }); S.ench[g.id] = { type, amt: Math.round((5 + SV('enchant') * 0.2 + pk('ench')) * (1 + craftB() * 0.5)) }; msg(`${g.name} now deals +${S.ench[g.id].amt} ${type} damage.`, 'gold'); train('enchant', 4); setHandWeapon();
}

// ---------- alchemy ----------
const ingName = k => AL.INGREDIENTS[k]?.name ?? IT.MATS[k]?.name ?? k;
const known = k => (S.known[k] = S.known[k] || []);
const ownedIngredients = () => Object.keys(AL.INGREDIENTS).filter(k => (S.mats[k] || 0) > 0);
let brewSel = [];
function taste(k) {
  if (!(S.mats[k] > 0)) return;
  const kn = known(k), fxs = AL.INGREDIENTS[k].fx, cap = AL.tasteCap(SV('alchemy'));
  addMat(k, -1); train('alchemy', 0.6);
  const next = fxs.findIndex((e, i) => i < cap && !kn.includes(e));
  if (next < 0) return msg(kn.length >= cap ? `You learn nothing new. Alchemy ${25 * cap} would teach you more about ${ingName(k)}.` : 'Nothing new.');
  kn.push(fxs[next]); msg(`${ingName(k)}: ${AL.EFFECTS[fxs[next]].name}.`, 'skill');
}
function brewNow() {
  if (brewSel.length < 2) return msg('Choose two or three ingredients.');
  if (!brewSel.every(k => S.mats[k] > 0)) { brewSel = []; return; }
  const out = AL.brewResult(brewSel, SV('alchemy'), bless('heal') * 0.5 + craftB() * 0.5);
  { const kp = keepP(), kept = []; for (const k of brewSel) { addMat(k, -1); if (out && Math.random() < kp) { addMat(k, 1); kept.push(ingName(k)); } } if (kept.length) msg(`Careful work: you keep your ${kept.join(', ')}.`, 'skill'); }
  if (!out) { msg('The mixture curdles into sludge. Those ingredients share no effect.'); train('alchemy', 0.5); brewSel = brewSel.filter(k => S.mats[k] > 0); return; }
  const shared = AL.sharedEffects(brewSel);
  for (const k of brewSel) for (const e of AL.INGREDIENTS[k].fx) if (shared.includes(e) && !known(k).includes(e)) known(k).push(e);
  for (const it of out) { const ex = S.brews.find(b => b.sig === it.sig); if (ex) ex.n++; else S.brews.push({ ...it, id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: 1 }); msg(`You brew ${it.name}: ${AL.describe(it.fx)}.`, 'gold'); }
  train('alchemy', 2 + shared.length); godProgress(null, 'brew'); sfx('pick');
  brewSel = brewSel.filter(k => S.mats[k] > 0);
}
function useBrew(id) {
  const b = S.brews.find(x => x.id === id); if (!b) return;
  if (b.kind === 'poison') { S.coat = { name: b.name, fx: b.fx, hits: 3 }; msg(`You coat your weapon with ${b.name}. Three strikes.`); }
  else { for (const f of b.fx) applyEffect(f, b.name); msg(`You drink ${b.name}.`); }
  if (--b.n <= 0) S.brews.splice(S.brews.indexOf(b), 1); sfx('pick');
}
function applyEffect(f, label) {
  if (f.e === 'heal') P.hp = Math.min(D.mhp, P.hp + f.mag); else if (f.e === 'mana') P.mp = Math.min(D.mmp, P.mp + f.mag); else if (f.e === 'stam') P.sp = Math.min(D.msp, P.sp + f.mag);
  else if (f.e === 'cure') { P.poisonT = 0; P.slow = 0; } else if (f.e === 'sight') P.sightT = Math.max(P.sightT, f.dur);
  else { P.buffs = P.buffs.filter(b => b.k !== f.e); P.buffs.push({ k: f.e, mag: f.mag, t: f.dur, label: AL.EFFECTS[f.e]?.name ?? label }); }
  gearDirty();
}
// Prices. Goods from another land cost 25% more to buy and sell for 20% more, but a shop never pays more than 90% of
// what it would charge for the same thing, so nothing can be bought and sold straight back for a profit.
// (Mercantile, Personality, blessings and a town's goodwill all lower prices, but never below 0.6 of the base.)
const buyK = (foreign = false) => Math.max(0.6, D.price * repPrice(townAt(P.pos.x, P.pos.z, 250))) * (foreign ? 1.25 : 1);
const priceBuy = (v, foreign = false) => Math.max(1, Math.round(v * buyK(foreign)));
const gearSell = g => { const p = priceSell(IT.gearValue(g), foreignGear(g)); return isHot(g) ? Math.round(p * (1.1 + smuggleB())) : p; };
const priceSell = (v, foreign = false) => Math.max(1, Math.min(Math.round(v * clamp(1.1 - D.price, 0.25, 0.8) * (foreign ? 1.2 : 1)), Math.floor(v * buyK(foreign) * 0.9)));
// where things come from: regional arms and armor styles belong to their tradition's lands, herbs to their habitats
const REGION_BIO = { jotunfell: ['snow', 'high'], greyfen: ['swamp', 'grave', 'water'], kumohara: ['high', 'forest', 'sacred'], hrimmark: ['forest', 'snow'], vale: ['meadow', 'forest', 'water'], sahrun: ['desert', 'sacred'], tirsidhe: ['forest', 'sacred', 'meadow'], quetzal: ['jungle', 'high'], nagaloka: ['shore', 'water', 'jungle'] };
const hereRegion = () => RG.regionKeyAt(P.pos.x, P.pos.z);
const TRAD_LANDS = {}; for (const r of RG.REGIONS) for (const t of rtr(r.key)) (TRAD_LANDS[t] ??= []).push(r.key);
function foreignGear(g, here = hereRegion()) { const t = g.kind ? IT.ARMS[g.kind]?.trad : g.style; return !!t && !!TRAD_LANDS[t] && !TRAD_LANDS[t].includes(here); }
function foreignMat(k, here = hereRegion()) { const b = AL.INGREDIENTS[k]?.biome; return !!b && !!REGION_BIO[here] && !REGION_BIO[here].includes(b); }
const landName = k => RG.REGIONS.find(r => r.key === k)?.name || k;
function drink(k) {
  if (k === 'hp' && !S.pots.hp) { const b = S.brews.filter(x => x.kind === 'potion' && x.fx.some(f => f.e === 'heal')).sort((a, b2) => b2.fx[0].mag - a.fx[0].mag)[0]; if (b) return useBrew(b.id); }
  if (!S.pots[k]) return msg('You have none.');
  S.pots[k]--; const a = (30 + SV('alchemy') * 0.7) * (1 + pk('potion'));
  if (k === 'hp') P.hp = Math.min(D.mhp, P.hp + a); else if (k === 'mp') P.mp = Math.min(D.mmp, P.mp + a); else P.sp = Math.min(D.msp, P.sp + a);
  msg({ hp: 'You drink a healing tincture.', mp: 'You drink a magicka draught.', sp: 'You drink a stamina tonic.' }[k]); sfx('pick');
}

// ---------- shops ----------
let shopKey = null;
function shopStock(key) {
  const sh = TW.SHOPS[key], day = Math.floor((elapsedDays()) + 0.0001), r = rng(day * 131 + key.length * 17 + key.charCodeAt(0)), L = C().lvl, top = IT.tierForLevel(L), out = [];
  const tierPick = () => Math.max(0, Math.min(top, top - (r() < 0.5 ? 1 : 0)));
  const trs = rtr(sh.region || RG.regionKeyAt(P.pos.x, P.pos.z)), trd = trs[Math.floor(r() * trs.length)] ?? 'gr';
  for (const kind of sh.sells) {
    if (kind === 'pots') out.push({ t: 'pot', k: 'hp', name: 'Healing tincture', v: 25 }, { t: 'pot', k: 'mp', name: 'Magicka draught', v: 30 }, { t: 'pot', k: 'sp', name: 'Stamina tonic', v: 20 });
    else if (kind === 'ingots') for (let t = 0; t <= Math.min(IT.TOP_TIER, top + 1); t++) out.push({ t: 'mat', k: IT.TIERS[t].key, name: IT.MATS[IT.TIERS[t].key].name, v: IT.MATS[IT.TIERS[t].key].value * 2 });
    else if (kind === 'goods') for (const k of ['pelt', 'wood', 'silk', 'soul']) out.push({ t: 'mat', k, name: IT.MATS[k].name, v: IT.MATS[k].value * 2 });
    if (kind === 'ingots') for (const o of [IT.ORES[0], IT.ORES[1], IT.ORES[Math.min(IT.ORES.length - 1, top + 1)]]) out.push({ t: 'mat', k: o.key, name: o.name, v: IT.MATS[o.key].value * 2, n: 2 });
    if (kind === 'goods') { const gk = IT.randomGemKey(Math.max(1, L - 8), r); out.push({ t: 'mat', k: gk, name: IT.gemName(gk), v: IT.MATS[gk].value * 2 }); }
    if (kind === 'jewels') { for (const a of ['ring', 'ring', 'amulet', 'cape']) out.push({ t: 'gear', g: IT.makeAccessory(a, tierPick(), r) }); const r3 = rng(Math.floor(elapsedDays() / 3) * 977 + key.length * 31 + key.charCodeAt(0)); for (let q = 0; q < 5; q++) { const gk = IT.regionGemKey(sh.region || hereRegion(), Math.max(1, L - 4 + q * 2), r3); out.push({ t: 'mat', k: gk, name: IT.gemName(gk) + ' (the jeweler)', v: Math.round(IT.MATS[gk].value * 1.8) }); } out.push({ t: 'mat', k: 'geode', name: 'Uncut geode', v: 70 }, { t: 'mat', k: 'gemdust', name: 'Gem dust', v: 5, n: 10 }); }
    else if (kind === 'ingredients') for (const k of sh.plants || AL.PLANTS.filter(k => !foreignMat(k, sh.region || hereRegion()))) { if (r() < 0.75) out.push({ t: 'mat', k, name: ingName(k), v: AL.INGREDIENTS[k].value * 2, n: 2 + Math.floor(r() * 4) }); }
    else if (kind === 'weapons') { for (const b of sh.bases || ['sword', 'mace', 'axe', 'spear', 'dagger', 'staff', 'bow']) out.push({ t: 'gear', g: IT.makeGear('weapon', b, tierPick(), 0, null, r() < 0.3 ? IT.rollAffix(top, r, IT.AFFIXES.filter(a => a[0] === 'skill')) : null) });
      if (kind === 'weapons') for (const t of trs) for (const ak of IT.armsOf(t)) if (!sh.bases || sh.bases.includes(ak.fam)) out.push({ t: 'gear', g: IT.makeGear('weapon', ak.fam, tierPick(), 0, null, null, { kind: ak.key }) }); }
    else if (kind === 'heavy' || kind === 'light') for (const pc of IT.ARMOR_PIECES) { out.push({ t: 'gear', g: IT.makeGear(pc, kind, tierPick(), 0, null, r() < 0.35 ? IT.rollAffix(top, r) : null) }); out.push({ t: 'gear', g: IT.makeGear(pc, kind, tierPick(), 0, null, null, { style: trd }) }); }
  }
  // now and then a shop has a few things brought in from another land (a caravan always carries its own land's goods)
  const here = hereRegion();
  if (!sh.region && !sh.fence && r() < 0.45) { const others = RG.REGIONS.map(x => x.key).filter(k => k !== here), fr = others[Math.floor(r() * others.length)], ft = rtr(fr).filter(t => !rtr(here).includes(t));
    const n = 1 + Math.floor(r() * 3); for (let q = 0; q < n; q++) { const roll = r();
      if (roll < 0.4 && ft.length && (sh.sells.includes('weapons') || sh.sells.includes('goods'))) { const t = ft[Math.floor(r() * ft.length)], arms = IT.armsOf(t); if (arms.length) { const ak = arms[Math.floor(r() * arms.length)]; out.push({ t: 'gear', g: IT.makeGear('weapon', ak.fam, tierPick(), 0, null, null, { kind: ak.key }), from: fr }); continue; } }
      if (roll < 0.7 && ft.length && (sh.sells.includes('heavy') || sh.sells.includes('light') || sh.sells.includes('goods'))) { const kind = sh.sells.includes('heavy') ? 'heavy' : 'light', pc = IT.ARMOR_PIECES[Math.floor(r() * IT.ARMOR_PIECES.length)]; out.push({ t: 'gear', g: IT.makeGear(pc, kind, tierPick(), 0, null, null, { style: ft[Math.floor(r() * ft.length)] }), from: fr }); continue; }
      if (!sh.sells.some(x => x === 'ingredients' || x === 'goods' || x === 'pots')) continue; const herbs = AL.PLANTS.filter(k => (REGION_BIO[fr] || []).includes(AL.INGREDIENTS[k].biome) && foreignMat(k, here)); if (herbs.length) { const k = herbs[Math.floor(r() * herbs.length)]; out.push({ t: 'mat', k, name: ingName(k), v: AL.INGREDIENTS[k].value * 2, n: 2 + Math.floor(r() * 3), from: fr }); } } }
  for (const o of out) { if (o.t === 'gear') { o.name = IT.gearName(o.g); o.v = IT.gearValue(o.g); } o.foreign = o.t === 'gear' ? foreignGear(o.g, here) : o.t === 'mat' ? foreignMat(o.k, here) : false; if (o.foreign && !o.from) o.from = sh.region || null; }
  const sold = S.sold?.[key + day] || [];
  return out.map((o, i) => ({ ...o, i, gone: sold.includes(i) }));
}
const elapsedDays = () => (S.days || 0);
function buy(i) {
  const st = shopStock(shopKey), o = st[i]; if (!o || o.gone) return; const p = priceBuy(o.v, o.foreign); if (S.gold < p) return;
  S.gold -= p; train('merc', 1.5);
  if (o.t === 'pot') S.pots[o.k]++; else if (o.t === 'mat') addMat(o.k, o.n || 1); else { const day = Math.floor(elapsedDays()); S.sold = S.sold || {}; (S.sold[shopKey + day] = S.sold[shopKey + day] || []).push(i); S.gear.push({ ...o.g, id: 'g' + Date.now().toString(36) + i }); }
  msg(`Bought ${o.name}${o.n ? ` \u00d7${o.n}` : ''}.`);
}

// ---------- menus ----------
let uiTab = null, craftKind = null, alloc = {}, saveNote = null, spTab = 'list';
function openUI(kind) { uiOpen = kind; document.exitPointerLock?.(); if (kind === 'dlg') $('dlg').hidden = false; else { $('menu').hidden = false; renderUI(); } }
function closeUI() { $('dlg').hidden = true; $('menu').hidden = true; uiOpen = null; if (!playing && $('create').hidden) { $('title').hidden = false; return; } lock(); } // options opened from the title screen go back to it
const CRAFT_TABS = { anvil: ['Weapons', 'Heavy armor', 'Regional', 'Temper', 'Rare'], bench: ['Light armor', 'Accessories', 'Bows', 'Regional', 'Temper', 'Rare'], cauldron: ['Brew', 'Taste'], enchant: ['Gems', 'Enchant'], smelter: ['Smelt'] };
function openCraft(kind) { craftKind = kind; uiTab = CRAFT_TABS[kind][0]; brewSel = []; openUI('craft'); }
function openTrade(key = 'sehkat') { { const t = townAt(P.pos.x, P.pos.z, 250); if (t && !TW.SHOPS[key]?.black && ((S.crime?.[t] || 0) >= 100 || repOf(t) <= -40)) return dialog('Shopkeeper', (S.crime?.[t] || 0) >= 100 ? `Not while the watch wants you. Pay your ${S.crime[t]} gold bounty first.` : 'I don\'t trade with the likes of you. Earn back this town\'s trust first.', [['Farewell.', null]]); } shopKey = key; uiTab = 'Buy'; openUI('trade'); }
function openSheet(tab = 'Skills') { uiTab = tab; openUI('sheet'); }
function openLevel() { if (!SK.canLevel(C())) return msg(`Not yet: ${(Math.floor(C().lvlPts * 4) / 4).toFixed(2)} of ${SK.lvlNeed(C().lvl)} toward the next level. Train skills and defeat foes.`); alloc = {}; uiTab = 'Level up'; openUI('level'); }
const isIngredient = k => !!AL.INGREDIENTS[k] && !!AL.INGREDIENTS[k].biome;
const matList = (filter = k => !isIngredient(k)) => Object.entries(S.mats).filter(([k, n]) => n > 0 && (IT.MATS[k] || AL.INGREDIENTS[k]) && filter(k)).map(([k, n]) => `<li class="${IT.MATS[k]?.rare ? 'rare' : ''}"><span>${esc(IT.MATS[k]?.name ?? ingName(k))}</span><b>${n}</b></li>`).join('') || '<li>Nothing yet.</li>';
const attrName = k => SK.ATTRS.find(a => a[0] === k)?.[1] ?? k, skillName = k => SK.SKILL[k]?.name ?? k;
// Inventory tabs: a category, then the kind within it (weapon type; armor weight and piece; accessory kind).
const INV_W = { sword: 'Swords', axe: 'Axes', mace: 'Maces', dagger: 'Daggers', spear: 'Polearms', staff: 'Staves', bow: 'Bows' };
const INV_A = { helmet: 'Helmets', chest: 'Chest', greaves: 'Legs', boots: 'Boots', shield: 'Shields' }, INV_X = { ring: 'Rings', amulet: 'Amulets', cape: 'Capes' };
let inv = { c: 'w', s: '', p: '' };
const invSec = k => inv.c === 'all' || inv.c === k;
function invShow(g) {
  if (g.slot === 'weapon') return invSec('w') && (inv.c !== 'w' || !inv.s || g.base === inv.s);
  if (IT.isArmor(g)) return invSec('a') && (inv.c !== 'a' || ((!inv.s || g.base === inv.s) && (!inv.p || g.slot === inv.p)));
  return invSec('x') && (inv.c !== 'x' || !inv.s || g.slot === inv.s);
}
function invTabs() {
  const b = (arg, label, on, n) => `<button data-act="invcat" data-arg="${arg}" class="${on ? 'gold' : ''}">${label}${n != null ? ` (${n})` : ''}</button>`, G = S.gear || [];
  let h = `<div class="center subtabs">${[['all', 'All'], ['w', 'Weapons'], ['a', 'Armor'], ['x', 'Accessories'], ['pot', 'Potions'], ['mat', 'Materials']].map(([k, l]) => b(k, l, inv.c === k)).join('')}</div>`;
  if (inv.c === 'w') h += `<div class="center subtabs">${b('w', 'All', !inv.s)}${Object.entries(INV_W).map(([k, l]) => [k, l, G.filter(g => g.slot === 'weapon' && g.base === k).length]).filter(x => x[2]).map(([k, l, n]) => b('w|' + k, l, inv.s === k, n)).join('')}</div>`;
  if (inv.c === 'a') { const A_ = G.filter(g => IT.isArmor(g));
    h += `<div class="center subtabs">${b('a||' + inv.p, 'Any weight', !inv.s)}${['light', 'heavy'].filter(w => A_.some(g => g.base === w)).map(w => b(`a|${w}|${inv.p}`, w === 'light' ? 'Light armor' : 'Heavy armor', inv.s === w)).join('')}</div>`;
    h += `<div class="center subtabs">${b(`a|${inv.s}|`, 'All pieces', !inv.p)}${Object.entries(INV_A).map(([k, l]) => [k, l, A_.filter(g => g.slot === k && (!inv.s || g.base === inv.s)).length]).filter(x => x[2]).map(([k, l, n]) => b(`a|${inv.s}|${k}`, l, inv.p === k, n)).join('')}</div>`; }
  if (inv.c === 'x') h += `<div class="center subtabs">${b('x', 'All', !inv.s)}${Object.entries(INV_X).map(([k, l]) => [k, l, G.filter(g => g.slot === k).length]).filter(x => x[2]).map(([k, l, n]) => b('x|' + k, l, inv.s === k, n)).join('')}</div>`;
  return h;
}
// Spells tabs: the list (filtered by school) and Mastery.
let spSchool = '';
const spTabs = () => `<div class="center subtabs"><button data-act="sptab" data-arg="list" class="${spTab !== 'mastery' ? 'gold' : ''}">Spells</button><button data-act="sptab" data-arg="mastery" class="${spTab === 'mastery' ? 'gold' : ''}">Mastery</button></div>` + (spTab === 'mastery' ? '' : `<div class="center subtabs"><button data-act="sptab" data-arg="list|" class="${!spSchool ? 'gold' : ''}">All schools</button>${[...new Set(SPELLS.map(sp => sp.skill))].map(k => `<button data-act="sptab" data-arg="list|${k}" class="${spSchool === k ? 'gold' : ''}">${esc(SK.SKILL[k]?.name ?? k)} (${SPELLS.filter(sp => sp.skill === k && spellOK(sp)).length})</button>`).join('')}</div>`);
function masteryHTML() {
  const bar = p => `<span style="display:inline-block;width:90px;height:7px;background:#3a3020;border-radius:4px;vertical-align:middle;margin-left:6px"><span style="display:block;height:7px;width:${Math.round(p * 100)}%;background:${p >= 1 ? '#ffd860' : '#c8a050'};border-radius:4px"></span></span>`;
  const el = EKEY.map(f => { const p = emPct(f), b = S.bossEl?.[f], ps = SPELLS.find(x => x.prim === f), subs = 'base, ' + FAM_DT[f].filter(t => ESUB[t]).map(t => ESUB[t]).join(' and ');
    const bon = Math.round(100 * (bless(f + 'Dmg') + (D.fx[f + 'Dmg'] || 0) + 0.1 * p));
    return `<div class="row ${primOK(f) ? 'rare' : ''}"><div><b>${EFAMN[f]}</b> <em>${subs}</em>${bar(p)} <span>${pc(p)}</span><small>${EFAMN[f]} damage +${bon}% (mastery gives up to +10%, blessings and gear the rest). Great foe: ${b ? `${esc(b)} defeated` : `not yet (${(Object.entries(BOSS_EL).filter(([, v]) => v.includes(f)).map(([k]) => ENEMIES[k]?.name).filter(Boolean).slice(0, 2).join(' or ') || 'any great foe of this element')}, or a dungeon lord of it)`}. Primordial spell: ${esc(ps?.name ?? '')}${primOK(f) ? ' (learned)' : ''}.</small></div></div>`; }).join('');
  const used = SPELLS.filter(sp => smUses(sp) > 0).sort((a, b) => smUses(b) - smUses(a));
  const sl = used.map(sp => { const r = smRank(sp), nx = SM_AT[r]; return `<div class="row ${r >= 4 ? 'rare' : ''}"><div>${IC.iconImg(sIcon(sp))}<b>${esc(sp.name)}</b> <em>${SM_RANK[r]}</em>${bar(Math.min(1, smUses(sp) / SM_AT[3]))}<small>${smUses(sp)} casts${nx ? `, next rank at ${nx}` : ''} \u00b7 ${r * 5}% stronger, costs ${pc(RANK_COST[r])}</small></div></div>`; }).join('') || '<p class="note">Cast a spell to start mastering it.</p>';
  const wl = Object.keys(WM_NAME).map(b => { const g = { base: b }, r = wmRank(g), u = wmUses(b), nx = WM_AT[r]; return `<div class="row ${r >= 4 ? 'rare' : ''}"><div>${IC.iconImg(IC.weaponIconURI(b))}<b>${WM_NAME[b][0].toUpperCase() + WM_NAME[b].slice(1)}</b> <em>${WM_RANK[r]}</em>${bar(Math.min(1, u / WM_AT[3]))}<small>${u} ${b === 'staff' ? 'casts through a staff' : 'hits'}${nx ? `, next rank at ${nx}` : ''} \u00b7 +${r * 4}% ${b === 'staff' ? 'spell power' : 'damage'}, stamina ${pc(RANK_COST[r])}</small></div></div>`; }).join('');
  return `<p class="note">Mastery grows with use. Spells: ranks at ${SM_AT.join(', ')} casts, each 5% stronger and cheaper, nearly free once mastered. Elements: every spell hit of an element counts; master one and defeat a great foe of it to learn its primordial spell. Weapons: ranks at ${WM_AT.join(', ')} hits.</p><h3>Elements</h3>${el}<h3>Spells</h3>${sl}<h3>Weapons</h3>${wl}`;
}
function gearStatText(g) {
  const parts = [];
  if (g.slot === 'weapon' && g.base === 'staff') { const n = staffCasts(g); parts.push(`no melee: attacking casts your readied spell${n > 1 ? ` and ${n - 1} more from your quick slots` : ''}, with no cooldown`); }
  else if (g.slot === 'weapon') parts.push(C() ? `${Math.round(weaponDamage(g))} damage for you (${dmgWhy(g)})` : `${Math.round(IT.weaponDmg(g))} damage`); else if (IT.isArmor(g) && g.base) parts.push(`${Math.round(IT.armorRating(g) * 10) / 10} armor`);
  for (const b of g.bon || []) parts.push(IT.bonusText(b, attrName, skillName));
  const r = IT.rareOf(g); if (r) parts.push(r.desc); if (g.set) parts.push(`Set: ${IT.SETS[g.set].name}`);
  const en = S.ench[g.id]; if (en) parts.push(`+${Math.round(en.amt * IT.magicMult(g))} ${en.type}${g.base === 'staff' ? ' (staff \u00d71.5)' : ''}`);
  if (g.gem) parts.push(`${IT.gemName(g.gem.key)}: ${gemText(g.gem, (g.gem.pw ?? 1) * IT.magicMult(g))}`);
  if (g.slot === 'weapon' && g.base === 'staff') { const A_ = IT.ARMS[g.kind]; parts.push(`spells +${Math.round(IT.staffPower(g, null) * 100)}%${A_?.school ? `, ${SK.SKILL[A_.school]?.name ?? A_.school} +${Math.round(IT.staffPower(g, A_.school) * 100)}%` : ''}`); }
  if (g.slot === 'weapon') { const mt = mastText(g); if (mt) parts.push(mt); }
  return parts.join(' \u00b7 ');
}
const WTYPE = { sword: 'Sword, one hand', mace: 'Mace, one hand', axe: 'Axe, one hand', spear: 'Polearm, two hands', bow: 'Bow, two hands', dagger: 'Dagger, one hand', staff: 'Staff, two hands, casts spells', fists: 'Fists' };
function weaponType(g) { const a = g.kind && IT.ARMS[g.kind]; return `<b class="wtype">${a?.two && g.base !== 'staff' ? `Great ${(WTYPE[g.base] ?? 'weapon').split(',')[0].toLowerCase()}, two hands` : WTYPE[g.base] ?? 'Weapon'}</b>${S.eq.off === g.id ? ' <em>off hand</em>' : ''}${a ? ` (${esc(IT.TRAD_SHORT?.[a.trad] ?? a.trad)})` : ''}`; }
const wIcon = g => IC.weaponIconURI(g?.base ?? 'fists', IT.ARMS[g?.kind]?.model), sIcon = sp => IC.spellIconURI(sp);
function gearRow(g, actions) {
  const eq = isWorn(g.id);
  return `<div class="row ${g.rare ? 'rare' : ''} ${g.lvl > C().lvl ? 'locked' : ''}"><div>${g.slot === 'weapon' ? IC.iconImg(wIcon(g), 'ico', '') : ''}<b>${esc(IT.gearName(g))}</b>${eq ? ' <em>worn</em>' : ''}<small>${g.slot === 'weapon' ? weaponType(g) : IT.SLOT_NAME[g.slot] ?? (g.slot === 'ring' ? 'Ring' : g.slot)} \u00b7 level ${g.lvl} \u00b7 ${esc(gearStatText(g))}</small></div><div class="acts">${actions}</div></div>`;
}
function forgeRows(list) {
  const c = C();
  return list.map(([slot, base, label, opt = {}, note = '']) => {
    const unlocked = IT.TIERS.map((T, t) => c.lvl >= T.lvl && SV('smithing') >= smithReq(t)), best = Math.max(0, unlocked.lastIndexOf(true));
    const g0 = IT.ACCESSORIES[slot] ? null : IT.makeGear(slot, base, best, 0, null, null, opt);
    const stat = (note ? note + ' \u00b7 ' : '') + (g0 ? gearStatText(g0) : 'One random bonus, stronger with better metal');
    const cf = t => IT.costFor(slot, base, t, opt.kind, opt.style);
    const costs = IT.TIERS.map((T, t) => unlocked[t] ? `${T.name}: ${needText(cf(t))}` : '').filter(Boolean).join(' | ');
    const btns = IT.TIERS.map((T, t) => t > best + 1 ? '' : `<button data-act="forge" data-arg="${slot}|${base ?? ''}|${t}|${opt.kind ?? ''}|${opt.style ?? ''}" ${unlocked[t] && has(cf(t)) ? '' : 'disabled'} title="${esc(T.name)}: level ${T.lvl}, Smithing ${smithReq(t)}">${T.name}</button>`).join('');
    return `<div class="row"><div><b>${esc(label)}</b><small>${esc(stat)}</small><small>${esc(costs)}</small></div><div class="acts">${btns}</div></div>`;
  }).join('');
}
function setsHtml() {
  const gs = gearStats(); let h = '';
  h += gs.suit ? `<div class="row rare"><div><b>${esc(gs.suit.name)}</b><small>Complete suit: ${esc(gs.suit.text)}</small></div></div>` : `<p class="note">Wear a helmet, chest, greaves and boots of the same metal and weight for a suit bonus.</p>`;
  for (const st of gs.sets) h += `<div class="row rare"><div><b>${esc(st.name)} (${st.n} worn)</b><small>${esc([...st.act.map(a => 'Active ' + a), ...st.next.map(a => 'At ' + a)].join(' \u00b7 '))}</small></div></div>`;
  return h;
}
function renderUI() {
  if (!uiOpen || uiOpen === 'dlg') return;
  const tabs = { sheet: playing ? ['Inventory', 'Equipment', 'Quests', 'Spells', 'Skills', 'Stats', 'Local map', 'World map', 'Renown', 'Bestiary', 'Alchemy', 'Transmute', 'Blessings', 'Options', 'Help'] : ['Options', 'Help'], craft: CRAFT_TABS[craftKind], trade: ['Buy', 'Sell'], level: ['Level up'] }[uiOpen];
  if (!tabs.includes(uiTab)) uiTab = tabs[0];
  const c = C() || { name: '', lvl: 0, skills: {}, attrs: {} }; // the options can open from the title screen before there is a character
  $('mtitle').textContent = { sheet: !playing || !c ? 'Options' : `${c.name}, level ${c.lvl}`, craft: { anvil: 'Anvil (Smithing)', bench: 'Workbench (Crafting)', cauldron: 'Cauldron (Alchemy)', enchant: 'Soul shrine (Enchanting)' }[craftKind], trade: TW.SHOPS[shopKey]?.title ?? 'Trade', level: `Level ${c.lvl + 1}` }[uiOpen];
  $('mtabs').innerHTML = tabs.map(t => `<button data-tab="${t}" class="${t === uiTab ? 'on' : ''}">${t}</button>`).join('') + (uiOpen === 'sheet' && playing && c && SK.canLevel(c) ? '<button data-act="levelup" class="gold">Level up</button>' : '');
  let h = '';
  if (uiTab === 'Skills') {
    h = `<p class="note">Progress toward level ${c.lvl + 1}: <b>${(Math.floor(c.lvlPts * 4) / 4).toFixed(2)} of ${SK.lvlNeed(c.lvl)}</b> (each level needs a little more). A primary skill increase gives 1, any other skill a quarter, and slain foes give more the tougher they are. \u2605 marks your 10 primary skills: they rise 25% faster. At 25, 50, 75 and 100 a skill grants a perk (shown under it), and magic skills teach new spells. Gear bonuses are included.</p><div class="cols">` +
      ['Combat', 'Magic', 'Stealth'].map(sc => `<div><h4>${sc}</h4>${SK.SKILLS.filter(s => s[2] === sc).map(([k, n]) => { const v = c.skills[k], p = c.sxp[k] / SK.skillNeed(v); const ni = SK.PERK_AT.findIndex(t => v < t), np = ni >= 0 ? SK.PERKS[k]?.[ni] : null, got = SK.PERK_AT.filter(t => v >= t).length; return `<div class="sk ${c.primaries.includes(k) ? 'prim' : ''}" title="${esc(SK.SKILL[k].desc)}"><span>${c.primaries.includes(k) ? '\u2605 ' : ''}${n}${got ? ` <em>${got} perk${got > 1 ? 's' : ''}</em>` : ''}<small>${esc(SK.SKILL[k].desc)} \u00b7 <span class="sknow">${esc(skillNow(k))}</span>${np ? ` \u00b7 at ${SK.PERK_AT[ni]}: ${esc(np[0])}, ${esc(np[1])}` : ' \u00b7 all perks earned'}</small></span><b>${Math.round(SV(k))}</b><i style="width:${Math.min(100, p * 100)}%"></i></div>`; }).join('')}</div>`).join('') + '</div>';
  } else if (uiTab === 'Stats') {
    h = statsHTML() + `${SK.ATTRS.map(([k, n, d]) => { const gb = gearStats().bon.attr[k] || 0; return `<div class="sk"><span>${n}<small>${d}${gb ? ` \u00b7 +${gb} from gear` : ''}</small></span><b>${Math.round(A(k))}</b></div>`; }).join('')}</div>` + statsTail();
  } else if (uiTab === 'Renown') { h = renownHTML();
  } else if (uiTab === 'Local map') {
    h = `<p class="note">The land around you, about 400 paces across. It stays dark until you have walked near it. North is up; the red arrow is you, gold is your quest, squares are towns.</p><div class="center"><canvas id="lmap" width="640" height="640" style="width:min(520px,100%);aspect-ratio:1;border:1px solid #6a5030;background:#3a2c1c"></canvas></div>`;
  } else if (uiTab === 'World map') {
    h = `<p class="note">All of Aurenth: towns, and every place you have found. Unexplored land is shaded. Tap the map to open it full size and fast travel.</p><div class="center"><canvas id="wmap" width="768" height="768" style="width:min(520px,100%);aspect-ratio:1;border:1px solid #6a5030;cursor:pointer"></canvas></div>`;
  } else if (uiTab === 'Equipment') {
    h = `<p class="note">Armor ${Math.round(gearStats().armor)}. Armor pieces add protection and a bonus; rings, amulets and capes add bonuses. Shields make blocking stronger.</p>` + IT.EQUIP.map(sl => { const g = gearById(S.eq[sl]);
      return `<div class="row"><div><b>${IT.SLOT_NAME[sl]}: ${g ? esc(IT.gearName(g)) : '<em>empty</em>'}</b>${g ? `<small>${esc(gearStatText(g))}</small>` : ''}</div><div class="acts">${g && sl !== 'weapon' ? `<button data-act="unequip" data-arg="${g.id}">Remove</button>` : ''}</div></div>`; }).join('') + '<h4>Set bonuses</h4>' + setsHtml();
  } else if (uiTab === 'Inventory') {
    const groups = [['Weapons', g => g.slot === 'weapon'], ['Armor', g => IT.isArmor(g)], ['Accessories', g => !!IT.ACCESSORIES[g.slot]]];
    h = invTabs() + `<p class="note">${S.gold} gold \u00b7 ${S.pots.hp} healing, ${S.pots.mp} magicka, ${S.pots.sp} stamina tinctures <button data-act="drink" data-arg="mp">Drink magicka</button> <button data-act="drink" data-arg="sp">Drink stamina</button></p>` + (!invSec('pot') ? '' : `<div class="row"><div><b>Potions in your favourites</b><small>Put a potion in one of the four weapon favourites to drink it from there.</small></div><div class="acts">${['hp', 'mp', 'sp'].map(k => `${IC.iconImg(IC.potionIconURI(k), 'ico', POTN[k])}${[0, 1, 2, 3].map(j => `<button data-act="qweap" data-arg="${j}:pot:${k}" class="${qslots().qw[j] === 'pot:' + k ? 'gold' : ''}">${j + 1}</button>`).join('')}`).join(' ')}</div></div>`) +
      groups.map(([n, f]) => { const WO = ['sword', 'axe', 'mace', 'dagger', 'spear', 'staff', 'bow'], list = S.gear.filter(g => f(g) && invShow(g)).sort((a, b) => (a.slot === b.slot ? (a.slot === 'weapon' && a.base !== b.base ? WO.indexOf(a.base) - WO.indexOf(b.base) : b.lvl - a.lvl) : a.slot < b.slot ? -1 : 1)); return list.length ? `<h4>${n}</h4>` + list.map(g => gearRow(g, (g.slot === 'weapon' ? QKW.map((k, j) => `<button class="qk ${qslots().qw[j] === g.id ? 'gold' : ''}" data-act="qweap" data-arg="${j}:${g.id}" title="Weapon slot ${j + 1}">${TOUCH ? j + 1 : k}</button>`).join('') : '') + (isWorn(g.id) ? `<button data-act="unequip" data-arg="${g.id}">Remove</button>` : `<button data-act="equip" data-arg="${g.id}" ${g.lvl > c.lvl ? 'disabled' : ''}>Equip</button>` + (IT.canDual(g) ? `<button data-act="equipoff" data-arg="${g.id}" ${g.lvl > c.lvl ? 'disabled' : ''} title="Dual wield: hold this in your left hand">Off hand</button>` : '')))).join('') : ''; }).join('') +
      (S.brews.length && invSec('pot') ? '<h4>Potions and poisons</h4>' + S.brews.map(b => `<div class="row ${b.kind === 'poison' ? 'locked' : ''}" style="opacity:1"><div><b>${esc(b.name)} \u00d7${b.n}</b><small>${esc(AL.describe(b.fx))}</small></div><div class="acts"><button data-act="usebrew" data-arg="${b.id}">${b.kind === 'poison' ? 'Coat weapon' : 'Drink'}</button></div></div>`).join('') : '') +
      (invSec('mat') && S.mats.geode > 0 ? `<div class="row"><div><b>Geodes \u00d7${S.mats.geode}</b><small>Crack one open for a gem of this land (two at Mining 75); higher Mining finds better stones.</small></div><div class="acts"><button data-act="crackgeode">Crack open</button></div></div>` : '') +
      (invSec('mat') ? `<h4>Materials</h4><ul class="mats">${matList()}</ul><h4>Ingredients</h4><ul class="mats">${matList(isIngredient)}</ul>` : '');
  } else if (uiTab === 'Transmute') { h = transmuteHTML();
  } else if (uiTab === 'Alchemy' || uiTab === 'Taste') {
    const own = ownedIngredients(), cap = AL.tasteCap(SV('alchemy'));
    h = `<p class="note">Alchemy ${Math.round(SV('alchemy'))}. Every ingredient has four hidden effects. Taste one to learn its next effect (you can learn ${cap} of 4 by taste at this skill), or brew two or three ingredients that share an effect at a cauldron. Brewing teaches you the shared effects.</p>` +
      (own.length ? own.map(k => { const I = AL.INGREDIENTS[k], kn = known(k); return `<div class="row"><div><b>${esc(I.name)} \u00d7${S.mats[k]}</b><small>${I.fx.map(e => kn.includes(e) ? esc(AL.EFFECTS[e].name) : '?').join(' \u00b7 ')}${I.lore ? ' \u00b7 ' + esc(I.lore) : ''}</small></div><div class="acts"><button data-act="taste" data-arg="${k}">Taste</button></div></div>`; }).join('') : '<p class="note">You carry no ingredients. Plants grow all over the Vale: look for flowers, mushrooms and berries, and harvest creatures for parts.</p>');
  } else if (uiTab === 'Brew') {
    const own = ownedIngredients(); brewSel = brewSel.filter(k => own.includes(k));
    const shared = brewSel.length >= 2 ? AL.sharedEffects(brewSel).filter(e => brewSel.filter(k => known(k).includes(e)).length >= 2) : [];
    h = `<p class="note">Pick two or three ingredients. Effects they share go into the brew; harmful ones become a poison for your blade. Alchemy ${Math.round(SV('alchemy'))} makes them ${Math.round((1 + SV('alchemy') / 60) * 100)}% as strong as raw.</p>` +
      `<div class="row"><div><b>Chosen: ${brewSel.length ? brewSel.map(k => esc(ingName(k))).join(' + ') : 'nothing'}</b><small>${brewSel.length >= 2 ? (shared.length ? 'Known shared effects: ' + shared.map(e => AL.EFFECTS[e].name).join(', ') : 'No shared effect you know of. Try it and see.') : 'Choose ingredients below.'}</small></div><div class="acts"><button data-act="brewnow" ${brewSel.length >= 2 ? '' : 'disabled'}>Brew</button><button data-act="brewclear" ${brewSel.length ? '' : 'disabled'}>Clear</button></div></div>` +
      own.map(k => { const I = AL.INGREDIENTS[k], kn = known(k), on = brewSel.includes(k); return `<div class="row"><div><b>${on ? '\u2714 ' : ''}${esc(I.name)} \u00d7${S.mats[k]}</b><small>${I.fx.map(e => kn.includes(e) ? esc(AL.EFFECTS[e].name) : '?').join(' \u00b7 ')}</small></div><div class="acts"><button data-act="brewpick" data-arg="${k}" ${!on && brewSel.length >= 3 ? 'disabled' : ''}>${on ? 'Remove' : 'Add'}</button></div></div>`; }).join('');
  } else if (uiTab === 'Spells' && spTab === 'mastery') { h = spTabs() + masteryHTML();
  } else if (uiTab === 'Spells') {
    h = spTabs() + `<p class="note">Press R (or the Spell button) to cycle, or pick one here. Quick slots: ${TOUCH ? 'the four purple buttons cast the spell you put in slot 1 to 4 at once' : `on a controller, hold ${PAD_NAMES[OPT.padC.hs] ?? 'the spell button'} and press ${QK.join(', ')} to cast the spell in that slot`}. Necromancy belongs to Conjuration. In combat each spell needs time to gather again after you cast it: a few seconds for small spells, up to a minute for the mightiest.</p>` + SPELLS.map((sp, i) => spSchool && sp.skill !== spSchool ? '' : !spellOK(sp) ? `<div class="row" style="opacity:.55"><div>${IC.iconImg(sIcon(sp))}<b>\u{1F512} ${esc(sp.name)}</b> <em>${esc(SK.SKILL[sp.skill].name)}${EFAM[sp.dtype] ? ', ' + esc(elemName(sp.dtype)) : ''}</em><small>${esc(sp.desc)} \u00b7 ${sp.prim ? `needs mastery of ${EFAMN[sp.prim]} (${pc(emPct(sp.prim))}) and a great foe of ${EFAMN[sp.prim]} defeated (${S.bossEl?.[sp.prim] ? 'done' : 'not yet'}): see Mastery` : `learned at ${esc(SK.SKILL[sp.req[0]].name)} ${sp.req[1]} (you have ${C().skills[sp.req[0]]})`}</small></div></div>` : `<div class="row ${i === S.spell ? 'rare' : ''}"><div>${IC.iconImg(sIcon(sp))}<b>${esc(sp.name)}</b> <em>${esc(SK.SKILL[sp.skill].name)}${sp.necro ? ', necromancy' : ''}${EFAM[sp.dtype] ? ', ' + esc(elemName(sp.dtype)) : ''}${sp.prim ? ', primordial' : ''}</em><small>${esc(sp.desc)} \u00b7 ${SM_RANK[smRank(sp)]} (${smUses(sp)} casts) \u00b7 spell level ${spellLvl(sp)} \u00b7 ${sp.hpCost ? `${Math.max(1, Math.round(sp.hpCost * (1.2 - SV('blood') / 250) * (1 - outgrow(sp))))} health` : sp.trick ? `${trickCost(sp)} stamina` : `${spellCost(sp)} magicka`}${outgrow(sp) > 0 ? ` (${Math.round(outgrow(sp) * 100)}% off: you have outgrown it)` : ''} \u00b7 ${spellCD(sp)} s cooldown in combat${cdLeft(i) > 0 ? ` (${Math.ceil(cdLeft(i))} s left)` : ''}</small></div><div class="acts">${QK.map((k, j) => `<button class="qk ${qslots().qs[j] === i ? 'gold' : ''}" data-act="qspell" data-arg="${j}:${i}" title="Quick slot ${j + 1}">${TOUCH ? j + 1 : k}</button>`).join('')}${i === S.spell ? '<span>Ready</span>' : `<button data-act="spell" data-arg="${i}">Ready</button>`}</div></div>`).join('');
  } else if (uiTab === 'Blessings') {
    h = SK.GODS.map(g => { const q = S.gq[g.key], st = !q ? 'Not yet asked' : q.state === 'blessed' ? 'Blessed' : q.state === 'done' ? 'Return to shrine' : `${q.n}/${g.quest.n}`; return `<div class="row ${q?.state === 'blessed' ? 'rare' : ''}"><div><b>${esc(g.god)}</b> <em>${esc(g.land)}, ${esc(g.domain)}</em><small>${esc(g.quest.title)} \u00b7 ${esc(g.blessing)}</small></div><div class="acts"><span>${st}</span></div></div>`; }).join('') + '<p class="note">Speak to the gods at the Pantheon Ring, south of Harrowmere.</p>';
  } else if (uiTab === 'Quests') {
    const qs = [['main', 'The Hollow Crown', S.Q.stage < 4 ? questText('main') : 'Complete']];
    for (const g of SK.GODS) { const q = S.gq[g.key]; if (q && q.state !== 'blessed') qs.push([g.key, `${g.quest.title} (${g.god})`, q.state === 'done' ? 'Return to the shrine.' : `${q.n}/${g.quest.n} \u00b7 ${g.quest.text}`]); }
    for (const q of TW.QUESTS) { const st = S.tq[q.id]; if (st && st.state !== 'complete') qs.push(['tq:' + q.id, `${q.title} (${TW.npcName(q.giver)})`, questText('tq:' + q.id)]); }
    if (S.bounty && S.bounty.state !== 'complete') qs.push(['bounty', 'Bounty', questText('bounty')]);
    for (const id of Object.keys(S.wq || {})) { const p = W.POIS.find(x => x.id === id); if (p) qs.push(['wq:' + id, `Camp: ${p.name}`, questText('wq:' + id)]); }
    if (S.hunt) qs.push(['hunt', `Hunt: ${S.hunt.name}`, questText('hunt')]);
    for (const [id, q] of Object.entries(S.compQ || {})) if (q.state !== 'joined') qs.push(['comp:' + id, `Companion: ${compDef(id).name}`, questText('comp:' + id)]);
    for (const [g, st] of Object.entries(S.gcon)) if (st.c) qs.push(['gcon:' + g, CT.GUILDS[g].name, gconText(g)]);
    const done = TW.QUESTS.filter(q => S.tq[q.id]?.state === 'complete').map(q => q.title);
    const guilds = Object.entries(CT.GUILDS).map(([k, G]) => S.guilds[k] != null ? `${G.name}: ${G.ranks[S.guilds[k]]} (${S.gcon[k]?.total || 0} contracts done)` : `${G.name} (${G.kind}, ${TW.TOWNS[G.town].name}): not joined`);
    const found = W.POIS.filter(p => !p.core && S.found[p.id]).length, total = W.POIS.filter(p => !p.core).length;
    h = qs.map(([k, t, d]) => `<div class="row"><div><b>${esc(t)}</b><small>${esc(d)}</small></div><div class="acts">${S.tracked === k ? '<span>Tracked</span>' : `<button data-act="track" data-arg="${k}">Track</button>`}</div></div>`).join('') + (done.length ? `<p class="note">Completed: ${esc(done.join(', '))}.</p>` : '') + `<p class="note">Guilds: ${esc(guilds.join(' \u00b7 '))}.</p><p class="note">Places discovered: ${found} of ${total}. Dungeons cleared: ${Object.values(S.dun).filter(d => d.cleared).length} of ${Object.keys(CT.DUNGEONS).length}.</p>`;
  } else if (['Weapons', 'Heavy armor', 'Light armor', 'Accessories', 'Bows'].includes(uiTab)) {
    const L = { Weapons: [['weapon', 'sword', 'Sword'], ['weapon', 'mace', 'Mace'], ['weapon', 'axe', 'War Axe'], ['weapon', 'spear', 'Spear'], ['weapon', 'dagger', 'Dagger'], ['weapon', 'staff', 'Staff']],
      'Heavy armor': IT.ARMOR_PIECES.map(p => [p, 'heavy', `Plate ${IT.PIECES[p].name.heavy.toLowerCase()}`]), 'Light armor': IT.ARMOR_PIECES.map(p => [p, 'light', `Leather ${IT.PIECES[p].name.light.toLowerCase()}`]),
      Accessories: [['ring', null, 'Ring'], ['amulet', null, 'Amulet'], ['cape', null, 'Cape']], Bows: [['weapon', 'bow', 'Bow']] }[uiTab];
    const jg = uiTab === 'Accessories' ? gemList().filter(k => !gemHasDmg(IT.gemOf(k))) : [];
    h = `<p class="note">Smithing ${Math.round(SV('smithing'))} \u00b7 level ${c.lvl}. Each metal needs your level and Smithing. Pick the metal to make it in. Meteoric and finer metals need a gem worked in (rank 1 for Meteoric up to rank 5 for Primordial); the cheapest one that fits is used.</p>` + (uiTab === 'Accessories' ? `<p class="note">Jeweller's setting: pick a skill gem and the next ring or amulet you make holds it, 20% stronger than a gem set later and with no soul shard.</p><div class="center">${jg.length ? jg.map(k => `<button data-act="jewelgem" data-arg="${k}" class="${jewelGem === k ? 'gold' : ''}">${esc(IT.gemName(k))}</button>`).join('') : '<span>No skill gems yet.</span>'}</div>` : '') + forgeRows(L) + `<h4>Materials</h4><ul class="mats">${matList()}</ul>`;
  } else if (uiTab === 'Regional') {
    const bench = craftKind === 'bench', here = RG.regionKeyAt(P.pos.x, P.pos.z), trads = Object.keys(IT.STYLES);
    if (!forgeTrad) forgeTrad = (rtr(here)[0]) ?? 'gr';
    const tr = forgeTrad, ST = IT.STYLES[tr], wt = bench ? 'light' : 'heavy';
    const ws = IT.armsOf(tr).filter(a => (a.fam === 'bow') === bench).map(a => ['weapon', a.fam, `${a.name} (${IT.WEAPONS[a.fam].name.toLowerCase()})`, { kind: a.key }, a.perk]);
    const ps = IT.ARMOR_PIECES.map(p => [p, wt, `${ST[wt].pieces[p]}`, { style: tr }, `${ST[wt].name} ${wt} armor`]);
    h = `<p class="note">Arms and armor of each mythology. Pick a tradition; those at home in this region are marked \u2605. A full ${wt} suit of one style (helmet, chest, greaves, boots) adds: <b>${esc(ST.suit.text)}</b>.</p><div class="center">` +
      trads.map(t => `<button data-act="ftrad" data-arg="${t}" class="${t === tr ? 'on' : ''}">${rtr(here).includes(t) ? '\u2605 ' : ''}${esc(IT.TRAD_SHORT[t])}</button>`).join('') + '</div>' +
      (ws.length ? `<h4>${bench ? 'Bows' : 'Weapons'}</h4>` + forgeRows(ws) : '') + `<h4>${esc(ST[wt].name)} armor</h4>` + forgeRows(ps) + `<h4>Materials</h4><ul class="mats">${matList()}</ul>`;
  } else if (uiTab === 'Temper') {
    h = `<p class="note">Tempering adds 8% per step. Your Smithing allows up to +${smithCap()}.</p>` + S.gear.filter(g => g.slot === 'weapon' || (IT.isArmor(g) && g.base)).map(g => gearRow(g, g.plus < smithCap() ? `<button data-act="temper" data-arg="${g.id}" ${has(IT.temperCost(g)) && S.gold >= 10 ? '' : 'disabled'}>Temper: ${esc(needText(IT.temperCost(g)))}, 10 gold</button>` : '<span>Max</span>')).join('');
  } else if (uiTab === 'Rare') {
    const bench = craftKind === 'bench';
    h = `<p class="note">Rare gear needs an exclusive drop from a powerful creature (level 6 and up). Pieces of a legendary set grow stronger together.</p>` + IT.RARE.filter(r => bench === IT.atBench(r)).map(r => { const ok = has(r.need) && c.lvl >= r.lvl;
      return `<div class="row rare ${ok ? '' : 'locked'}"><div><b>${esc(r.name)}</b><small>${IT.SLOT_NAME[r.slot] ?? 'Ring'} \u00b7 level ${r.lvl}${r.set ? ` \u00b7 ${esc(IT.SETS[r.set].name)} set` : ''} \u00b7 ${esc(r.desc)} \u00b7 needs ${esc(needText(r.need))}</small></div><div class="acts"><button data-act="rare" data-arg="${r.key}" ${ok ? '' : 'disabled'}>Craft</button></div></div>`; }).join('');
  } else if (uiTab === 'Smelt') {
    h = `<p class="note">Two ore make one ingot. Steel takes two iron ore and one coal. Mine ore and coal from veins in the hills; finer ores lie further from the Pantheon Ring and higher up.</p>` + IT.SMELT.map(r => { const n = Math.min(...Object.entries(r.need).map(([k, q]) => Math.floor((S.mats[k] || 0) / q)));
      return `<div class="row"><div><b>${esc(IT.MATS[r.out].name)}</b><small>needs ${esc(needText(r.need))}</small></div><div class="acts"><button data-act="smelt" data-arg="${r.out}:1" ${n >= 1 ? '' : 'disabled'}>Smelt 1</button><button data-act="smelt" data-arg="${r.out}:${n}" ${n > 1 ? '' : 'disabled'}>Smelt all (${n})</button></div></div>`; }).join('') + `<h4>Materials</h4><ul class="mats">${matList(k => !isIngredient(k) && !IT.gemOf(k))}</ul>`;
  } else if (uiTab === 'Gems') {
    const sv = SV('enchant'), pw = gemPower(), eqd = IT.EQUIP.map(k => gearById(S.eq[k])).filter(Boolean); if (!eqd.some(g => g.id === gemTarget)) gemTarget = eqd[0]?.id ?? null; const tg = gearById(gemTarget), gl = gemList();
    h = `<p class="note">Set a gem into equipped gear for 1 soul shard (you have ${S.mats.soul || 0}). Skill gems raise a skill in any gear; damage gems go in weapons. Strength grows with the gem's rarity and rank (1 to 10) and with your Enchanting (${Math.round(sv)}: power \u00d7${pw.toFixed(2)}). Enchanting 50: combine three alike into the next rank. 75: fuse two different gems into one with both effects. 100: fuse without limit.</p>` +
      `<div class="center">${eqd.map(g => `<button data-act="gemtarget" data-arg="${g.id}" class="${g.id === gemTarget ? 'gold' : ''}">${esc(IT.SLOT_NAME?.[g.slot] ?? g.slot)}: ${esc(IT.gearName(g))}${g.gem ? ' \u25C6' : ''}</button>`).join('')}</div>` +
      (tg ? `<p class="note">${esc(IT.gearName(tg))} is ${esc(IT.TIERS[tg.tier ?? 0].name)}: it ${capText(tg)}.</p>` : '') + (tg?.gem ? `<p class="note">${esc(IT.gearName(tg))} holds ${esc(IT.gemName(tg.gem.key))}: ${esc(gemText(tg.gem))}. A new gem replaces it, and you keep the old one.</p>` : '') +
      (fuseSel ? `<p class="note"><b>Fusing ${esc(IT.gemName(fuseSel))}</b>: pick the second gem. <button data-act="fusecancel">Cancel</button></p>` : '') +
      (gl.length ? gl.map(k => { const gi = IT.gemOf(k), rar = Math.max(...gi.kinds.map(q => IT.GEMS[q].rar)), dmgOnly = gemHasDmg(gi) && tg?.slot !== 'weapon', cp = tg ? gemCap(tg) : null, fits = cp && gi.kinds.length <= cp.fx && gi.r <= cp.rank;
        return `<div class="row"><div><b>${esc(IT.gemName(k))} \u00d7${S.mats[k]}</b> <em>${IT.GEM_RAR[rar]}</em><small>${esc(gemText(gi, pw))}</small></div><div class="acts">` +
          (fuseSel ? (fuseSel !== k ? `<button data-act="fuse2" data-arg="${k}">Fuse with this</button>` : '<span>First gem</span>') :
          `<button data-act="setgem" data-arg="${k}" ${tg && !dmgOnly && fits && (S.mats.soul || 0) >= 1 ? '' : 'disabled'}>${dmgOnly ? 'Weapons only' : fits ? 'Set' : 'Too strong for this gear'}</button>` +
          (sv >= 50 ? `<button data-act="gemcombine" data-arg="${k}" ${S.mats[k] >= 3 && gi.r < 10 ? '' : 'disabled'}>Combine 3</button>` : '') +
          (sv >= 75 ? `<button data-act="fuse1" data-arg="${k}">Fuse</button>` : '') + `<button data-act="grindgem" data-arg="${k}" title="Grind into gem dust">Grind (${IT.gemDustOf(k)} dust)</button>`) + '</div></div>'; }).join('') : '<p class="note">You have no gems yet. Mine ore veins and gem veins, crack geodes, open chests and slay strong foes to find them.</p>') + dustHTML();
  } else if (uiTab === 'Enchant') {
    const g = gearById(S.eq.weapon);
    h = `<p class="note">Bind 3 soul shards (you have ${S.mats.soul || 0}) to your equipped weapon${g ? `, ${esc(g.name)}` : ''}. With Enchanting ${Math.round(SV('enchant'))} it gains +${Math.round(5 + SV('enchant') * 0.2)} damage.</p><div class="center">` + ['fire', 'frost', 'shock'].map(t => `<button data-act="enchant" data-arg="${t}" ${g && (S.mats.soul || 0) >= 3 ? '' : 'disabled'}>Bind ${t}</button>`).join(' ') + '</div>';
  } else if (uiTab === 'Buy') {
    const sh = TW.SHOPS[shopKey];
    h = `<p class="note">${esc(sh.blurb)} ${S.gold} gold. Speech ${Math.round(SV('speech'))} and Personality ${Math.round(A('prs'))} set your prices. Stock changes each day.</p>` + shopStock(shopKey).filter(o => !o.gone).map(o => o.t === 'gear' ? gearRow(o.g, `${o.foreign ? `<small class="far">from ${esc(landName(o.from || ''))}</small> ` : ''}<button data-act="buy" data-arg="${o.i}" ${S.gold >= priceBuy(o.v, o.foreign) ? '' : 'disabled'}>${priceBuy(o.v, o.foreign)} gold</button>`)
      : `<div class="row"><div><b>${esc(o.name)}${o.n ? ` \u00d7${o.n}` : ''}</b>${AL.INGREDIENTS[o.k]?.lore ? `<small>${esc(AL.INGREDIENTS[o.k].lore)}</small>` : ''}${o.foreign ? `<small class="far">Brought from ${esc(o.from ? landName(o.from) : 'another land')}: costs more here</small>` : ''}</div><div class="acts"><button data-act="buy" data-arg="${o.i}" ${S.gold >= priceBuy(o.v, o.foreign) ? '' : 'disabled'}>${priceBuy(o.v, o.foreign)} gold</button></div></div>`).join('');
    if (sh.sells.includes('jewels')) h += cutHTML();
  } else if (uiTab === 'Sell') { const sh = TW.SHOPS[shopKey] || {};
    h = `<p class="note">${S.gold} gold.${sh.fence ? ` A fence: stolen goods sell here for ${Math.round((1.1 + smuggleB()) * 100)}% (Thievery).` : ''}</p>` + Object.entries(S.mats).filter(([k, n]) => n > 0 && (IT.MATS[k] || AL.INGREDIENTS[k])).map(([k, n]) => { const v = IT.MATS[k]?.value ?? AL.INGREDIENTS[k].value; return `<div class="row ${IT.MATS[k]?.rare ? 'rare' : ''}"><div><b>${esc(IT.MATS[k]?.name ?? ingName(k))} \u00d7${n}</b>${IT.MATS[k]?.desc ? `<small>${esc(IT.MATS[k].desc)}</small>` : ''}</div>${foreignMat(k) ? '<small class="far">Foreign here: sells for more</small>' : ''}<div class="acts"><button data-act="sellmat" data-arg="${k}">Sell 1: ${priceSell(v, foreignMat(k))} gold</button></div></div>`; }).join('') +
      S.brews.map(b => `<div class="row"><div><b>${esc(b.name)} \u00d7${b.n}</b></div><div class="acts"><button data-act="sellbrew" data-arg="${b.id}">Sell 1: ${priceSell(b.value)} gold</button></div></div>`).join('') +
      S.gear.filter(g => !isWorn(g.id)).map(g => gearRow(g, `${foreignGear(g) ? '<small class="far">foreign here</small> ' : ''}${isHot(g) ? '<small class="far">stolen</small> ' : ''}${isHot(g) && !sh.fence ? '<button disabled>Stolen: only a fence will buy it</button>' : `<button data-act="sellgear" data-arg="${g.id}">Sell: ${gearSell(g)} gold</button>`}`)).join('');
  } else if (uiTab === 'Level up') {
    const used = Object.values(alloc).reduce((a, b) => a + b, 0);
    h = `<p class="note">Spend 5 points on your attributes (${5 - used} left).</p><div class="attrs">${SK.ATTRS.map(([k, n, d]) => `<div class="sk"><span>${n}<small>${d}</small></span><b>${c.attrs[k]}${alloc[k] ? ` +${alloc[k]}` : ''}</b><span class="pm"><button data-act="dec" data-arg="${k}" ${alloc[k] ? '' : 'disabled'} aria-label="Lower ${n}">\u2212</button><button data-act="inc" data-arg="${k}" ${used < 5 && c.attrs[k] + (alloc[k] || 0) < 100 ? '' : 'disabled'} aria-label="Raise ${n}">+</button></span></div>`).join('')}</div><div class="center"><button data-act="confirmlevel" ${used === 5 ? '' : 'disabled'}>Become level ${c.lvl + 1}</button></div>`;
  }
  if (uiTab === 'Options') h = optionsHTML();
  if (uiTab === 'Help') h = helpHTML();
  if (uiTab === 'Bestiary') h = bestiaryHTML();
  $('mbody').innerHTML = h;
  if (uiTab === 'Local map') drawLocalMap(); else if (uiTab === 'World map') drawWorldMapTab();
}
$('menu').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || t.disabled) return;
  if (t.dataset.tab) { uiTab = t.dataset.tab; renderUI(); return; }
  if (t.id === 'mclose') { closeUI(); return; }
  const a = t.dataset.act, arg = t.dataset.arg;
  // touch and controller options go to optionAct; the rest (saving, sound, difficulty...) are handled below. (Routing every
  // opt* action to optionAct had silently broken Save now, auto save, sound and difficulty buttons.)
  if (['optedit', 'optinvert', 'optpad', 'optpadreset', 'optradial', 'optreset', 'optswap', 'optview'].includes(a)) { optionAct(a, arg); return; }
  if (a === 'equip') equip(gearById(arg));
  else if (a === 'equipoff') equipOff(gearById(arg));
  else if (a === 'unequip') unequip(arg);
  else if (a === 'levelup') { openLevel(); return; }
  else if (a === 'track') S.tracked = arg;
  else if (a === 'drink') drink(arg);
  else if (a === 'usebrew') useBrew(arg);
  else if (a === 'taste') taste(arg);
  else if (a === 'brewpick') { brewSel = brewSel.includes(arg) ? brewSel.filter(k => k !== arg) : [...brewSel, arg].slice(0, 3); }
  else if (a === 'brewclear') brewSel = [];
  else if (a === 'brewnow') brewNow();
  else if (a === 'bfilter') { bestFilter = arg; renderUI(); }
  else if (a === 'qspell') { const [j, i] = arg.split(':').map(Number); qslots().qs[j] = i; quickLabels(); msg(`Quick slot ${j + 1}${TOUCH ? '' : ` (${PAD_SHORT[OPT.padC.hs] ?? 'hold'} + ${QK[j]})`}: ${SPELLS[i].name}`); renderUI(); }
  else if (a === 'qweap') { const j = arg.split(':')[0], id = arg.slice(j.length + 1); const L = qslots().qw; for (let k = 0; k < 4; k++) if (L[k] === id) L[k] = null; L[+j] = id; msg(`Favourite ${+j + 1}${TOUCH ? '' : ` (${PAD_SHORT[OPT.padC.hw] ?? 'hold'} + ${QKW[+j]})`}: ${slotName(id)}`); quickLabels(); renderUI(); }
  else if (a === 'sptab') { const [t, k] = arg.split('|'); spTab = t; if (k != null) spSchool = k; renderUI(); }
  else if (a === 'invcat') { const [c, s_ = '', p_ = ''] = arg.split('|'); inv = { c, s: s_, p: p_ }; renderUI(); }
  else if (a === 'spell') { if (!spellOK(SPELLS[+arg])) return; S.spell = +arg; msg(`Spell: ${SPELLS[S.spell].name}`); }
  else if (a === 'smelt') { const [o, n] = arg.split(':'), r = IT.SMELT.find(x => x.out === o); let made = 0; for (let i = 0; i < +n; i++) { if (!has(r.need)) break; craftPay(r.need, true); addMat(o, 1); made++; } if (made) { msg(`Smelted ${made} ${IT.MATS[o].name}${made > 1 ? 's' : ''}.`); train('smithing', made * 0.6); sfx('block'); } }
  else if (a === 'gemtarget') gemTarget = arg;
  else if (a === 'jewelgem') jewelGem = jewelGem === arg ? null : arg;
  else if (a === 'setgem') setGem(gemTarget, arg);
  else if (a === 'gemcombine') combineGems(arg);
  else if (a === 'grindgem') grindGem(arg);
  else if (a === 'tmore') tmOre(arg); else if (a === 'tmsupsel') tmSup = tmSup === arg ? null : arg; else if (a === 'tmsup') tmSupply(arg); else if (a === 'tmgemsel') tmGemSel = tmGemSel === arg ? null : arg; else if (a === 'tmgem') tmGem(arg);
  else if (a === 'cutgem') cutGem(arg);
  else if (a === 'crackgeode') crackGeode();
  else if (a === 'dustrank') { dustRank = Math.max(1, Math.min(dustRankCap(), dustRank + +arg)); renderUI(); }
  else if (a === 'dustgem') { const [k, r] = arg.split(':'); dustGem(k, +r); }
  else if (a === 'fuse1') fuseSel = arg; else if (a === 'fusecancel') fuseSel = null;
  else if (a === 'fuse2') { const f = fuseSel; fuseSel = null; fuseGems(f, arg); }
  else if (a === 'forge') { const [s, b, ti, kd, st] = arg.split('|'); forge(s, b || null, +ti, { ...(kd ? { kind: kd } : {}), ...(st ? { style: st } : {}) }); }
  else if (a === 'delsave') { if (delArm !== arg) { delArm = arg; renderUI(); setTimeout(() => { if (delArm === arg) { delArm = null; if (uiOpen) renderUI(); } }, 4000); return; }
    delArm = null; const mine = arg === S.char?.sid; if (mine) noSave = true; deleteSave(arg); msg('Save file deleted.', 'gold');
    if (mine) { try { sessionStorage.setItem('hc_new', '1'); } catch (e) { /* no storage */ } location.reload(); return; } renderUI(); }
  else if (a === 'optautoskin') { OPT.autoSkin = OPT.autoSkin === false; saveOpt(); renderUI(); }
  else if (a === 'optsound') { OPT.sound = OPT.sound === false; saveOpt(); SND.setOptions(OPT); renderUI(); }
  else if (a === 'optvoices') { OPT.voices = OPT.voices === false; saveOpt(); SND.setOptions(OPT); renderUI(); }
  else if (a === 'optautoloot') { OPT.autoLoot = OPT.autoLoot === false; saveOpt(); renderUI(); }
  else if (a === 'optsave') { OPT.autoSave = OPT.autoSave === false; saveOpt(); renderUI(); }
  else if (a === 'optevery') { OPT.saveEvery = +arg; saveOpt(); renderUI(); }
  else if (a === 'optsavenow') { const ok = autoSave('', true); saveNote = { t: Date.now(), ok: !!ok, text: ok ? `Saved just now (${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}).` : !playing || !S.char ? 'Start or load a game first, then save.' : P.dead ? 'You cannot save while fallen.' : 'Could not save: this browser is refusing storage (private browsing can do this).' }; if (ok) msg('Game saved.', 'gold'); renderUI(); }
  else if (a === 'optdiff') { S.diff = arg; rescaleEnemies(); msg(`Difficulty: ${DF().name}.`); renderUI(); }
  else if (a === 'ftrad') { forgeTrad = arg; renderUI(); }
  else if (a === 'temper') temper(gearById(arg));
  else if (a === 'rare') craftRare(IT.RARE.find(r => r.key === arg));
  else if (a === 'enchant') enchantWeapon(arg);
  else if (a === 'buy') buy(+arg);
  else if (a === 'sellmat') { S.gold += priceSell(IT.MATS[arg]?.value ?? AL.INGREDIENTS[arg].value, foreignMat(arg)); addMat(arg, -1); train('merc', 1); }
  else if (a === 'sellbrew') { const b = S.brews.find(x => x.id === arg); S.gold += priceSell(b.value); if (--b.n <= 0) S.brews.splice(S.brews.indexOf(b), 1); train('merc', 1); }
  else if (a === 'sellgear') { const g = gearById(arg); if (isHot(g) && !TW.SHOPS[shopKey]?.fence) return msg('Stolen goods: only a fence or a black market will buy that.'); S.gold += gearSell(g); if (isHot(g)) train('lock', 1.5); S.gear.splice(S.gear.indexOf(g), 1); train('merc', 2); }
  else if (a === 'inc') alloc[arg] = (alloc[arg] || 0) + 1;
  else if (a === 'dec') alloc[arg]--;
  else if (a === 'confirmlevel') { setTimeout(() => autoSave('level up'), 50); SK.levelUp(C(), alloc); levelNotified = false; gearDirty(); D = derived(); P.hp = D.mhp; P.mp = D.mmp; P.sp = D.msp; msg(`You are now level ${C().lvl}${C().lvl % 10 === 0 ? `, and men call you ${lvlTitle(C().lvl)}` : ''}. Health, magicka and stamina restored. Enemies and loot grow stronger with you.`, 'gold'); sfx('level'); closeUI(); return; }
  renderUI();
});

// ---------- character creation ----------
// A small turntable preview of the character being made.
let cprev = null;
function previewRig() {
  if (cprev) return cprev;
  const cv = $('cpcan'), r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(300, 420, false);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x4a4030, 1.3)); const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.position.set(2, 4, 3); sc.add(key); const rim = new THREE.DirectionalLight(0x9ab8ff, 1.4); rim.position.set(-3, 2, -3); sc.add(rim);
  sc.environment = envTex; const cam = new THREE.PerspectiveCamera(26, 300 / 420, 0.05, 50);
  cprev = { r, sc, cam, model: null, rot: 0.4, drag: null, zoom: 0 };
  // drag to turn; wheel, pinch, double-tap or the + / \u2212 buttons to zoom from the whole body in to the face
  const pts = new Map(); let pinch = null; const zc = v => (cprev.zoom = Math.max(0, Math.min(1, v)));
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); if (pts.size === 1) cprev.drag = e.clientX; else { cprev.drag = null; const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cprev.zoom }; } });
  cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()]; zc(pinch.z + (Math.hypot(a[0] - b[0], a[1] - b[1]) - pinch.d) / 160); }
    else if (cprev.drag != null) { cprev.rot += (e.clientX - cprev.drag) * 0.012; cprev.drag = e.clientX; } });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) cprev.drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); zc(cprev.zoom - e.deltaY * 0.0012); }, { passive: false });
  cv.addEventListener('dblclick', () => zc(cprev.zoom > 0.5 ? 0 : 1));
  $('czin').onclick = () => zc(cprev.zoom + 0.2); $('czout').onclick = () => zc(cprev.zoom - 0.2); $('czfull').onclick = () => zc(0); $('czface').onclick = () => zc(1);
  return cprev;
}
function previewSet(race, look) {
  const c = previewRig(); if (c.model) c.sc.remove(c.model);
  c.model = M.buildRace(race, look); c.sc.add(c.model);
  const b = new THREE.Box3().setFromObject(c.model), h = b.max.y; c.h = h; c.y0 = Math.min(0, b.min.y); c.w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
}
function previewLoop() {
  const c = cprev; if (!c || $('create').hidden) return; requestAnimationFrame(previewLoop);
  if (c.drag == null) c.rot += 0.004; if (c.model) c.model.rotation.y = c.rot;
  const h = c.h || 1.8, y0 = c.y0 ?? 0, span = Math.max(h - y0, (c.w || 1) * 420 / 300) * 1.12, full = span / (2 * Math.tan(13 * Math.PI / 180)) + 0.3;
  c.zs = (c.zs ?? c.zoom) + (c.zoom - (c.zs ?? c.zoom)) * 0.18; const t = c.zs * c.zs * (3 - 2 * c.zs), z = full + (0.85 - full) * t, ty = (y0 + h) / 2 + (h * 0.92 - (y0 + h) / 2) * t;
  c.cam.position.set(0, ty + 0.04 * t, z); c.cam.lookAt(0, ty, 0); c.r.render(c.sc, c.cam);
}
function defaultLook(race) { return { skin: M.LOOKS.skin[race][0], hairColor: null, hairStyle: null, beard: null, eye: M.LOOKS.eyes[0], face: { jaw: 1, nose: 1, brow: 1, wide: 1 }, bulk: 1, height: 1, gender: 'm' }; }
function creation(done) {
  const races = Object.keys(SK.RACE_BONUS); let race = 'midfolk', prim = new Set(SK.PRESETS.Warrior), armor = 'heavy', bg = 'soldier', star = 'bear', look = defaultLook(race), name = '', diff = 'normal';
  const el = $('create'); el.hidden = false;
  const sw = (key, list, cur) => list.map(c => `<button class="sw ${c === cur ? 'on' : ''}" data-look="${key}" data-v="${c}" style="background:#${c.toString(16).padStart(6, '0')}" title="#${c.toString(16).padStart(6, '0')}"></button>`).join('');
  const opt = (key, list, cur) => list.map(([v, label]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-look="${key}" data-v="${v}">${label}</button>`).join('');
  const range = (key, v, min, max, label) => `<div class="arow"><b>${label}</b><input type="range" data-look="${key}" min="${min}" max="${max}" step="0.01" value="${v}"></div>`;
  const drawApp = () => {
    const human = M.LOOKS.humanFace.includes(race), skinWord = { kitsunari: 'Fur', anubari: 'Fur', nagari: 'Scales' }[race] ?? 'Skin';
    const pick = (key, cur) => `<input type="color" class="cpick" data-look="${key}" value="#${(cur ?? 0x888888).toString(16).padStart(6, '0')}" title="Any colour">`;
    $('capp').innerHTML = `<div class="arow"><b>Gender</b>${opt('gender', [['m', 'Man'], ['f', 'Woman']], look.gender ?? 'm')}</div><div class="arow"><b>${skinWord}</b>${sw('skin', M.LOOKS.skin[race], look.skin)}${pick('skin', look.skin)}</div>`
      + (human ? `<div class="arow"><b>Hair colour</b>${sw('hairColor', M.LOOKS.hair, look.hairColor)}${pick('hairColor', look.hairColor ?? 0x3a2a1a)}</div>
        <div class="arow"><b>Hair style</b>${opt('hairStyle', [['', 'Default'], ...M.LOOKS.hairStyles.map(h => [h, h[0].toUpperCase() + h.slice(1)])], look.hairStyle ?? '')}</div>
        <div class="arow"><b>Beard</b>${opt('beard', [['', 'Default'], ...M.LOOKS.beards.map(([n, v]) => [v, n[0].toUpperCase() + n.slice(1)])], look.beard ?? '')}</div>
        <div class="arow"><b>Eyes</b>${sw('eye', M.LOOKS.eyes, look.eye)}${pick('eye', look.eye)}</div>
        <div class="arow"><b>Lips</b>${sw('lip', [0xa86a5a, 0xc07a70, 0x8a4a44, 0x6a3a3a, 0xb05060, 0x5a3048], look.lip ?? 0xa86a5a)}${pick('lip', look.lip ?? 0xa86a5a)}</div>
        <h5>Face</h5>${range('face.jaw', look.face.jaw, 0.6, 1.5, 'Jaw')}${range('face.chin', look.face.chin ?? 1, 0.3, 2, 'Chin')}${range('face.cheek', look.face.cheek ?? 1, 0.2, 2.2, 'Cheekbones')}${range('face.nose', look.face.nose, 0.5, 1.6, 'Nose')}${range('face.brow', look.face.brow, 0.4, 1.8, 'Brow ridge')}${range('face.wide', look.face.wide, 0.88, 1.12, 'Face width')}${range('face.long', look.face.long ?? 1, 0.92, 1.1, 'Face length')}
        ${range('eyeK', look.eyeK ?? 1, 0.8, 1.25, 'Eye size')}${range('lipK', look.lipK ?? 1, 0.7, 1.5, 'Lip fullness')}${range('browK', look.browK ?? 1, 0.5, 1.8, 'Eyebrow thickness')}${race === 'sidhe' ? range('earK', look.earK ?? 1, 0.6, 1.4, 'Ear length') : ''}
        <h5>Markings</h5><div class="arow"><b>Face paint</b>${opt('paint', [['', 'None'], ...M.LOOKS.paints.map(p => [p, p[0].toUpperCase() + p.slice(1)])], look.paint ?? '')}</div>
        <div class="arow"><b>Paint colour</b>${sw('paintColor', [0x2a3a8a, 0x8a1a1a, 0x1a1a1a, 0xe8e0d0, 0xc89020, 0x2a6a3a], look.paintColor ?? 0x2a3a8a)}${pick('paintColor', look.paintColor ?? 0x2a3a8a)}</div>
        <div class="arow"><b>Scar</b>${opt('scar', [['', 'None'], ['left', 'Left eye'], ['right', 'Right eye']], look.scar ?? '')}</div>
        <div class="arow"><b>Earrings</b>${opt('earring', [['', 'None'], ['gold', 'Gold'], ['silver', 'Silver']], look.earring ?? '')}</div>` : '')
      + `<h5>Body</h5>` + range('bulk', look.bulk, 0.85, 1.2, 'Build') + range('height', look.height, 0.92, 1.08, 'Height') + range('shK', look.shK ?? 1, 0.88, 1.14, 'Shoulders') + range('hipK', look.hipK ?? 1, 0.88, 1.14, 'Hips')
      + `<h5>Clothing</h5><div class="arow"><b>Main colour</b>${sw('cloth', [0x5a6e8a, 0x7a2a2a, 0x3a5a3a, 0x5a4632, 0x2a2a2a, 0xa08a5a], look.cloth ?? -1)}${pick('cloth', look.cloth ?? 0x5a6e8a)}</div>
        <div class="arow"><b>Second colour</b>${sw('cloth2', [0x5a4632, 0x3a3a3a, 0x6a5a3a, 0x2a3a5a, 0x7a6a5a, 0x4a2a1a], look.cloth2 ?? -1)}${pick('cloth2', look.cloth2 ?? 0x5a4632)}</div>`;
  };
  const draw = () => {
    const rb = SK.RACE_BONUS[race];
    $('crace').innerHTML = races.map(r => `<button class="${r === race ? 'on' : ''}" data-race="${r}"><b>${M.RACES[r].name}</b><small>${esc(SK.RACE_BONUS[r].note)}</small></button>`).join('');
    $('cracenote').textContent = `${M.RACES[race].name} (${SK.RACE_MYTH[race]}): ` + Object.entries(rb.skills).map(([k, v]) => `${SK.SKILL[k].name} +${v}`).join(', ') + '; ' + Object.entries(rb.attrs).map(([k, v]) => `${SK.ATTRS.find(a => a[0] === k)[1]} ${v > 0 ? '+' : ''}${v}`).join(', ');
    drawApp();
    const an = k => SK.ATTRS.find(a => a[0] === k)[1];
    $('cbg').innerHTML = Object.entries(SK.BACKGROUNDS).map(([k, B]) => `<button class="${k === bg ? 'on' : ''}" data-bg="${k}"><b>${B.name}</b><small>${esc(B.note)} ${Object.entries(B.attrs).map(([a, v]) => `${an(a)} +${v}`).join(', ')}${B.kit.gold ? `, ${B.kit.gold} gold` : ''}</small></button>`).join('');
    $('cstar').innerHTML = Object.entries(SK.STARS).map(([k, T]) => `<button class="${k === star ? 'on' : ''}" data-star="${k}"><b>${T.name}</b><small>${esc(T.note)}</small></button>`).join('');
    $('cpre').innerHTML = Object.keys(SK.PRESETS).map(p => `<button data-pre="${p}">${p}</button>`).join('');
    $('cskills').innerHTML = ['Combat', 'Magic', 'Stealth'].map(sc => `<div><h4>${sc}</h4>${SK.SKILLS.filter(s => s[2] === sc).map(([k, n]) => `<button class="${prim.has(k) ? 'on' : ''}" data-sk="${k}" title="${esc(SK.SKILL[k].desc)}">${n}</button>`).join('')}</div>`).join('');
    $('ccount').textContent = `${prim.size} of 10 primary skills chosen`;
    $('cdiff').innerHTML = Object.entries(DIFF).map(([k, d]) => `<button class="${k === diff ? 'on' : ''}" data-diff="${k}" title="${esc(d.note)}">${d.name}</button>`).join('') + `<small> ${esc(DIFF[diff].note)} You can change it any time in Options.</small>`;
    $('carmor').innerHTML = ['heavy', 'light'].map(a => `<button class="${a === armor ? 'on' : ''}" data-armor="${a}">${a === 'heavy' ? 'Iron plate (heavy)' : 'Leathers (light)'}</button>`).join('');
    $('cgo').disabled = prim.size !== 10;
  };
  const setLook = (key, v) => { if (key.startsWith('face.')) look.face[key.slice(5)] = +v; else if (key === 'hairStyle') look.hairStyle = v || null; else if (key === 'beard') look.beard = v === '' ? null : +v; else if (['bulk', 'height'].includes(key)) look[key] = +v; else if (typeof v === 'string' && v[0] === '#') look[key] = parseInt(v.slice(1), 16); else if (['paint', 'scar', 'earring'].includes(key)) look[key] = v || null; else if (key === 'gender') { look.gender = v; if (v === 'f' && look.beard) look.beard = 0; drawApp(); } else look[key] = +v; };
  let pending = 0; const refresh = () => { clearTimeout(pending); pending = setTimeout(() => previewSet(race, look), 30); };
  $('cname').value = ''; $('cname').oninput = e => (name = e.target.value.trim());
  $('capp').oninput = e => { const t = e.target; if (t.dataset.look) { setLook(t.dataset.look, t.value); refresh(); } };
  $('crand').onclick = e => { e.stopPropagation(); const pick = a => a[Math.floor(Math.random() * a.length)], rr = (a, b) => +(a + Math.random() * (b - a)).toFixed(2);
    look = { skin: pick(M.LOOKS.skin[race]), hairColor: pick(M.LOOKS.hair), hairStyle: pick(M.LOOKS.hairStyles), beard: pick(M.LOOKS.beards)[1], eye: pick(M.LOOKS.eyes), face: { jaw: rr(0.75, 1.3), nose: rr(0.7, 1.4), brow: rr(0.6, 1.5), wide: rr(0.93, 1.07) }, bulk: rr(0.9, 1.12), height: rr(0.95, 1.05), gender: look.gender ?? 'm' }; if (look.gender === 'f') look.beard = 0; draw(); refresh(); };
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.id === 'crand') return;
    if (b.dataset.race) { race = b.dataset.race; look = { ...defaultLook(race), face: look.face, bulk: look.bulk, height: look.height, hairColor: look.hairColor, hairStyle: look.hairStyle, beard: look.beard, eye: look.eye, gender: look.gender ?? 'm' }; refresh(); }
    if (b.dataset.look) { setLook(b.dataset.look, b.dataset.v); refresh(); }
    if (b.dataset.bg) bg = b.dataset.bg;
    if (b.dataset.star) star = b.dataset.star;
    if (b.dataset.pre) prim = new Set(SK.PRESETS[b.dataset.pre]);
    if (b.dataset.sk) { const k = b.dataset.sk; if (prim.has(k)) prim.delete(k); else if (prim.size < 10) prim.add(k); }
    if (b.dataset.armor) armor = b.dataset.armor;
    if (b.dataset.diff) diff = b.dataset.diff;
    if (b.id === 'cgo' && prim.size === 10) { el.hidden = true; done(race, [...prim], armor, { name: name || M.RACES[race].name, diff, bg, star, look: JSON.parse(JSON.stringify(look)) }); return; }
    draw();
  };
  draw(); previewSet(race, look); previewLoop();
}
// Each people starts in its own homeland: the town where its own folk live
const HOME = { midfolk: 'harrowmere', hrimborn: 'jarnvik', nagari: 'bhogavati', sidhe: 'liathmore', kitsunari: 'kitsugawa', anubari: 'sahrun', theronai: 'millbrook', itzari: 'tollan', volkari: 'brannoc', longwei: 'kitsugawa', lamassi: 'sahrun', djinnari: 'wadianqa' };
function homeTown(race) { const k = HOME[race]; return TW.TOWNS[k] ? k : 'harrowmere'; }
function placeAtHome(race) { const k = homeTown(race), T = TW.TOWNS[k]; if (k === 'harrowmere') return k; const [x, z] = W.spotNear(T.x, T.z + 8, 6); P.pos.set(x, H(x, z) + 0.4, z); P.vy = 0; S.yaw = 0; S.home0 = k; WD.stream.update(x, z, 0, true); WD.places.update(x, z); WD.updateTowns(x, z); rig.follow(P.pos); return k; }
function startCharacter(race, prim, armor, extra = {}) {
  fogUnpack(null); S.stats = {};
  S.diff = extra.diff || 'normal'; S.char = SK.newCharacter(race, prim, armor, extra); S.char.name = extra.name || M.RACES[race].name;
  const sw = IT.makeGear('weapon', 'sword', 0), dg = IT.makeGear('weapon', 'dagger', 0), bw = IT.makeGear('weapon', 'bow', 0), pcs = ['chest', 'greaves', 'boots', 'shield'].map(p => IT.makeGear(p, armor, 0));
  S.gear.push(sw, dg, bw, ...pcs); S.eq.weapon = sw.id; for (const g of pcs) S.eq[g.slot] = g.id; S.mats = { iron: 3, pelt: 2, wood: 1, silk: 2, soul: 1, yarrow: 2, mugwort: 1 };
  const kit = SK.BACKGROUNDS[extra.bg]?.kit; if (kit) { for (const [k, n] of Object.entries(kit.mats)) S.mats[k] = (S.mats[k] || 0) + n; S.gold += kit.gold || 0; S.pots.hp += kit.pots || 0; }
  gearDirty(); setHandWeapon();
  D = derived(); P.hp = D.mhp; P.mp = D.mmp; P.sp = D.msp;
  for (const e of enemies) reset(e);
}

// ---------- input ----------
const keys = {};
let locked = false, everLocked = false, playing = false, paused = false, dragging = false, mapOpen = false;
function lock() { if (!playing || TOUCH) return; try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch (e) { /* drag-look fallback */ } }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (locked) everLocked = true; if (!locked && everLocked && playing && !uiOpen && !mapOpen && !P.dead) setPause(true); });
function setPause(v) { paused = v; $('pause').hidden = !v; if (v) $('psaveinfo').textContent = OPT.autoSave === false ? 'Auto save is off. Save here, or turn it on in Options.' : 'Auto save is on. ' + (readSave() ? 'Last save: ' + saveInfo(readSave()) : ''); }
function toggleMap() { mapOpen = !mapOpen; $('map').hidden = !mapOpen; if (mapOpen) { document.exitPointerLock?.(); mapSel = null; mapCur = null; mapListKey = ''; mapIdle(); drawMap(); const zl = $('mapzl'); if (zl) zl.textContent = mapZoom + '\u00d7'; } else lock(); }
const QK = ['Y', 'B', 'X', 'A'], QPAD = [3, 1, 2, 0], QKW = ['Y', 'B', 'X', 'A'], QPADW = [3, 1, 2, 0]; // spell slots, weapon slots
function qslots() { S.qs ??= [0, 1, 2, 3].map(i => Math.min(i, SPELLS.length - 1)); S.qw ??= [null, null, null, null]; if (!S.qwInit && S.gear?.length) { S.qwInit = 1; const ws = S.gear.filter(g => g.slot === 'weapon'); ws.slice(0, 4).forEach((g, i) => { if (!S.qw[i]) S.qw[i] = g.id; }); } if (!S.qwPot) { S.qwPot = 1; const e = S.qw.lastIndexOf(null); if (e >= 0 && !S.qw.some(isPotSlot)) S.qw[e] = 'pot:hp'; } return S; }
function castSlot(i) { qslots(); const k = S.qs[i]; if (k == null || !SPELLS[k]) return msg('That spell slot is empty. Set it in the Spells tab.'); const was = S.spell; S.spell = k; cast(); S.spell = was; }
const POTN = { hp: 'Healing tincture', mp: 'Magicka draught', sp: 'Stamina tonic' }, isPotSlot = id => typeof id === 'string' && id.startsWith('pot:'), slotName = id => isPotSlot(id) ? POTN[id.slice(4)] : (gearById(id) ? IT.gearName(gearById(id)) : null), slotIcon = id => isPotSlot(id) ? IC.potionIconURI(id.slice(4)) : (gearById(id) ? wIcon(gearById(id)) : null);
function weaponSlot(i) { qslots(); if (isPotSlot(S.qw[i])) { const k = S.qw[i].slice(4); if (k === 'hp' && P.hp >= D.mhp) return msg('You are already at full health.'); return drink(k); } const g = gearById(S.qw[i]); if (!g) return msg('That weapon slot is empty. Set it in the Inventory tab.'); if (S.eq.weapon !== g.id) equip(g); }
const RDIR = [[0, -1], [1, 0], [-1, 0], [0, 1]]; // slot 1 up, 2 right, 3 left, 4 down (same as the controller face buttons)
function applyRadial() { document.body.classList.toggle('radial', OPT.tRadial !== false); }
function radialPick(kind, i) { qslots();
  if (kind === 'rw') return weaponSlot(i);
  const k = S.qs[i]; if (k == null || !SPELLS[k]) return msg('That spell slot is empty. Set it in the Spells tab.');
  if (!spellOK(SPELLS[k])) return; S.spell = k; msg(`Spell: ${SPELLS[k].name}`); }
function radialTap(kind) { qslots();
  if (kind === 'rs') return cast();
  const cur = S.qw.indexOf(S.eq.weapon); for (let n = 1; n <= 4; n++) { const i = ((cur < 0 ? -1 : cur) + n) % 4; if (gearById(S.qw[i])) return weaponSlot(i); }
  if (S.qw.some(isPotSlot)) return msg('Hold and swipe to drink a potion from your favourites.');
  msg('Your weapon slots are empty. Set them in the Inventory tab.'); }
function radialMenu(b, kind) { const m = $('rmenu'), r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = 66; qslots();
  m.innerHTML = RDIR.map(([dx, dy], i) => { let ic = '', nm = 'Empty';
    if (kind === 'rw') { const id = S.qw[i], gg = gearById(id); if (gg) { ic = IC.iconImg(wIcon(gg), 'qico'); nm = IT.ARMS[gg.kind]?.name ?? IT.gearName(gg); } else if (isPotSlot(id)) { ic = IC.iconImg(slotIcon(id), 'qico'); nm = `${POTN[id.slice(4)]} (${S.pots[id.slice(4)] ?? 0})`; } }
    else { const sp = SPELLS[S.qs[i]]; if (sp) { ic = IC.iconImg(sIcon(sp), 'qico'); nm = sp.name; } }
    return `<div class="rslot" data-i="${i}" style="left:${cx + dx * R}px;top:${cy + dy * R}px">${ic}<span>${esc(nm)}</span></div>`; }).join('');
  m.hidden = false; }
function setupBlockDodge() { const b = document.querySelector('#touch [data-t="block"]'); if (!b) return; let st = null;
  const ok = () => playing && C() && !paused && !P.dead && !uiOpen && !mapOpen;
  b.addEventListener('touchstart', e => { if (touchEdit) return; const t = e.changedTouches[0]; st = { id: t.identifier, x: t.clientX, y: t.clientY, t0: performance.now(), done: false }; if (ok()) P.blocking = true; });
  b.addEventListener('touchmove', e => { if (!st || st.done) return; for (const t of e.changedTouches) if (t.identifier === st.id) { const dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (Math.hypot(dx, dy) > 26) { st.done = true; P.blocking = false; if (ok()) dodge(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), z: 0 } : { x: 0, z: -Math.sign(dy) }); } } });
  const end = e => { if (!st) return; for (const t of e.changedTouches) if (t.identifier === st.id) { P.blocking = false; const was = st; st = null; if (!was.done && performance.now() - was.t0 < 200 && ok()) dodge(); } };
  b.addEventListener('touchend', end); b.addEventListener('touchcancel', () => { st = null; P.blocking = false; }); }
function setupRadial() { setupBlockDodge();
  for (const b of document.querySelectorAll('#tradial [data-t]')) { const kind = b.dataset.t; let st = null;
    const dirOf = (x, y) => { const dx = x - st.x, dy = y - st.y; if (Math.hypot(dx, dy) < 24) return -1; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 2) : (dy > 0 ? 3 : 0); };
    const ok = () => playing && C() && !paused && !P.dead && !uiOpen && !mapOpen;
    const open = () => { if (st && !st.open && ok()) { st.open = true; radialMenu(b, kind); } };
    b.addEventListener('touchstart', e => { if (touchEdit) return; const t = e.changedTouches[0]; st = { id: t.identifier, x: t.clientX, y: t.clientY, open: false, d: -1 }; st.timer = setTimeout(open, 220); });
    b.addEventListener('touchmove', e => { if (!st) return; for (const t of e.changedTouches) if (t.identifier === st.id) { const d = dirOf(t.clientX, t.clientY); if (d >= 0) open(); st.d = d; $('rmenu').querySelectorAll('.rslot').forEach(s => s.classList.toggle('on', +s.dataset.i === d)); } });
    const end = (e, cancel) => { if (!st) return; for (const t of e.changedTouches) if (t.identifier === st.id) { clearTimeout(st.timer); const was = st; st = null; $('rmenu').hidden = true;
      if (cancel || !ok()) return; if (was.open) { st = was; const d = dirOf(t.clientX, t.clientY); st = null; if (d >= 0) radialPick(kind, d); } else radialTap(kind); quickLabels(); } };
    b.addEventListener('touchend', e => end(e, false)); b.addEventListener('touchcancel', e => end(e, true)); }
  applyRadial(); }
function quickLabels() { if (!TOUCH) return; qslots();
  { const rw = document.querySelector('#tradial [data-t="rw"]'), rs = document.querySelector('#tradial [data-t="rs"]'), w = W_(), sp = SPELLS[S.spell], cl = cdLeft(S.spell);
    const kw = w ? w.id + w.name : '-'; if (rw && rw.dataset.k !== kw) { rw.dataset.k = kw; rw.innerHTML = `${IC.iconImg(wIcon(w), 'qico')}<span>${esc(w ? (IT.ARMS[w.kind]?.name ?? (WTYPE[w.base] ?? 'Weapon').split(',')[0]) : 'Fists')}</span>`; }
    const ks = sp.name + (cl > 0 ? Math.ceil(cl) : ''); if (rs && rs.dataset.k !== ks) { rs.dataset.k = ks; rs.innerHTML = `${IC.iconImg(sIcon(sp), 'qico')}<span>${cl > 0 ? `${Math.ceil(cl)} s` : esc(sp.name)}</span>`; } if (rs) rs.style.opacity = cl > 0 ? 0.55 : 1; } document.querySelectorAll('#tweap [data-t]').forEach((b, i) => { const id = S.qw[i]; if (isPotSlot(id)) { const k = id.slice(4), key = 'p' + k + S.pots[k]; if (b.dataset.k !== key) { b.dataset.k = key; b.innerHTML = `${IC.iconImg(slotIcon(id), 'qico')}<span>${S.pots[k] ?? 0} left</span>`; } b.style.opacity = S.pots[k] ? 1 : 0.55; return; } b.dataset.k = ''; const g = gearById(id); const lab = g ? (WTYPE[g.base] ?? 'Weapon').split(',')[0] : 'Empty'; b.innerHTML = g ? `${IC.iconImg(wIcon(g), 'qico')}<span>${esc(IT.ARMS[g.kind]?.name ?? lab)}</span>` : lab; b.style.opacity = g ? 1 : 0.55; }); document.querySelectorAll('#tquick [data-t]').forEach((b, i) => { const sp = SPELLS[S.qs[i]], cl = sp ? cdLeft(S.qs[i]) : 0; const key = sp ? sp.name + (cl > 0 ? Math.ceil(cl) : '') : '-'; if (b.dataset.k !== key) { b.dataset.k = key; b.innerHTML = sp ? `${IC.iconImg(sIcon(sp), 'qico')}<span>${cl > 0 ? `${Math.ceil(cl)} s` : esc(sp.name)}</span>` : '\u2014'; } b.style.opacity = cl > 0 ? 0.5 : 1; }); }
function nextSpell() { for (let i = 0; i < SPELLS.length; i++) { S.spell = (S.spell + 1) % SPELLS.length; if (spellOK(SPELLS[S.spell])) break; } msg(`Spell: ${SPELLS[S.spell].name}`); }
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!playing || !C()) return;
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (uiOpen === 'dlg') { const n = parseInt(e.key); if (n) $('dopts').children[n - 1]?.click(); return; }
  if (uiOpen) { if (['Escape', 'Tab', 'KeyK', 'KeyI', 'KeyJ', 'KeyN'].includes(e.code)) closeUI(); return; }
  if (mapOpen) { if (['KeyM', 'Escape'].includes(e.code)) toggleMap(); return; }
  if (e.code === 'Escape' && !everLocked) setPause(!paused);
  if (paused || P.dead) return;
  const k = e.code;
  if (k === 'KeyV') S.third = !S.third;
  else if (k === 'KeyT') toggleLock();
  else if (k === 'KeyE') interact();
  else if (k === 'KeyQ') { if (P.hp < D.mhp) drink('hp'); }
  else if (k === 'KeyF') cast();
  else if (k === 'KeyR') nextSpell();
  else if (k === 'KeyC' || k === 'ControlLeft') P.crouch = !P.crouch;
  else if (k === 'KeyX') dodge();
  else if (k === 'Tab' || k === 'KeyK') openSheet('Skills');
  else if (k === 'KeyI') openSheet('Inventory');
  else if (k === 'KeyJ') openSheet('Quests');
  else if (k === 'KeyL') openLevel();
  else if (k === 'KeyM') toggleMap();
  else if (k === 'KeyN') openSheet('Local map');
  else if (k === 'Space') jump();
  else if (/^Digit[1-7]$/.test(k)) quick(+k.slice(5) - 1);
});
addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (!playing || paused || uiOpen || P.dead || TOUCH || !C()) return;
  if (!locked) { lock(); dragging = true; }
  if (e.button === 0) attack(); else if (e.button === 2) P.blocking = true; else if (e.button === 1) { e.preventDefault(); toggleLock(); }
});
canvas.addEventListener('wheel', e => { if (lockT && playing && !uiOpen) { e.preventDefault(); switchLock(Math.sign(e.deltaY)); } }, { passive: false });
addEventListener('mouseup', e => { dragging = false; if (e.button === 2) P.blocking = false; });
addEventListener('mousemove', e => { if (!playing || paused || uiOpen || TOUCH) return; if (locked || dragging) look(e.movementX, e.movementY); });
function look(dx, dy) { if (lockT) { lockFlick += dx; if (Math.abs(lockFlick) > 140) { switchLock(Math.sign(lockFlick)); lockFlick = 0; } return; } S.yaw -= dx * 0.0022; P.pitch = clamp(P.pitch - dy * 0.0022, -1.35, 1.35); }
// ---------- lock-on: keeps the view and your blows on one enemy ----------
let lockT = null, lockFlick = 0, lockCool = 0;
const tmp2 = new THREE.Vector3(), lockAim = e => tmp2.set(e.mesh.position.x, e.mesh.position.y + e.cy * 0.9, e.mesh.position.z);
function lockCands(maxD = 32) { const f = fwdV(), out = [];
  for (const e of enemies) { if (e.dead || !(e.hostile || (e.def.wild && SV('hunt') >= 25)) || !e.mesh.visible || !e.mesh.parent) continue; const v = new THREE.Vector3(e.mesh.position.x - P.pos.x, 0, e.mesh.position.z - P.pos.z), d = v.length(); if (d > maxD) continue;
    out.push({ e, d, ang: Math.acos(clamp(v.normalize().dot(f), -1, 1)) }); }
  return out; }
function toggleLock() {
  if (lockT) { lockT = null; $('lockmark').hidden = true; return; }
  const c = lockCands().filter(o => o.ang < 0.9 || o.d < 5).sort((a, b) => a.ang * 12 + a.d - (b.ang * 12 + b.d));
  if (!c.length) return msg('No enemy in sight to lock on to.');
  lockT = c[0].e; lockFlick = 0; sfx('block');
}
function switchLock(dir) { if (!lockT || lockCool > 0) return; lockCool = 0.25;
  const r = rightV(), base = new THREE.Vector3().subVectors(lockT.mesh.position, P.pos).dot(r);
  const c = lockCands().filter(o => o.e !== lockT).map(o => ({ ...o, x: new THREE.Vector3().subVectors(o.e.mesh.position, P.pos).dot(r) - base })).filter(o => o.x * dir > 0).sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
  if (c.length) lockT = c[0].e; }
function updateLock(dt) {
  lockCool = Math.max(0, lockCool - dt); if (!lockT) return;
  const d = Math.hypot(lockT.mesh.position.x - P.pos.x, lockT.mesh.position.z - P.pos.z);
  if (lockT.dead || !lockT.mesh.visible || !lockT.mesh.parent || d > 40) { const c = lockCands(14).sort((a, b) => a.d - b.d); lockT = c.length ? c[0].e : null; if (!lockT) { $('lockmark').hidden = true; return; } }
  const a = lockAim(lockT), eyeY = P.pos.y + (P.crouch ? 1.15 : 1.65), dx = a.x - P.pos.x, dz = a.z - P.pos.z;
  const yaw = Math.atan2(-dx, -dz), pitch = clamp(Math.atan2(a.y - eyeY, Math.hypot(dx, dz)), -1.2, 1.2) - (S.third ? 0.12 : 0);
  let dy = yaw - S.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const k = Math.min(1, dt * 9);
  S.yaw += dy * k; P.pitch += (pitch - P.pitch) * k;
}
function drawLock() { const el = $('lockmark'); if (!lockT || !playing) { el.hidden = true; return; } const v = lockAim(lockT).clone().project(camera);
  if (v.z > 1) { el.hidden = true; return; } el.hidden = false; el.style.left = (v.x * 0.5 + 0.5) * 100 + '%'; el.style.top = (-v.y * 0.5 + 0.5) * 100 + '%';
  const hp = Math.max(0, lockT.hp / lockT.mhp); el.querySelector('i').style.width = hp * 100 + '%'; el.querySelector('b').textContent = lockT.def.name; }
function jump() { if (P.ground && P.sp >= 10) { P.vy = D.jump; P.ground = false; P.sp -= 10; train('acro', 0.5); } }
const fwdV = () => new THREE.Vector3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)), rightV = () => new THREE.Vector3(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
const touchMove = { x: 0, y: 0 }, touchLook = { x: 0, y: 0 };
function dodge(ov) {
  const cost = Math.max(5, (20 - SV('evasion') * 0.1) * (1 - pk('dodgeCost'))); if (P.dodgeT > 0 || P.sp < cost) return;
  P.sp -= cost; P.dodgeT = 0.38; const mz = ov ? ov.z : (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + touchMove.y, mx = ov ? ov.x : (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + touchMove.x;
  P.dodgeDir.set(0, 0, 0).addScaledVector(fwdV(), Math.abs(mz) > 0.1 ? Math.sign(mz) : (Math.abs(mx) > 0.1 ? 0 : -1)).addScaledVector(rightV(), Math.abs(mx) > 0.1 ? Math.sign(mx) : 0).normalize(); train('evasion', 0.6);
}

// ---------- actions shared by touch buttons and the controller ----------
const ACT = { sprint: () => { sprintOn = !sprintOn; document.querySelector('#touch [data-t="sprint"]')?.classList.toggle('on', sprintOn); }, lock: toggleLock, atk: attack, cast, jump, use: interact, sneak: () => (P.crouch = !P.crouch), dodge, spell: nextSpell, pot: () => { if (P.hp < D.mhp) drink('hp'); }, menu: () => openSheet('Inventory'), q0: () => castSlot(0), q1: () => castSlot(1), q2: () => castSlot(2), q3: () => castSlot(3), w0: () => weaponSlot(0), w1: () => weaponSlot(1), w2: () => weaponSlot(2), w3: () => weaponSlot(3), view: () => (S.third = !S.third), map: toggleMap,
  journal: () => openSheet('Quests'), inv: () => openSheet('Inventory'),
  weap: () => { const owned = SLOTKEYS.map((b, i) => [b, i]).filter(([b]) => b === 'fists' || bestOf(b)); const cur = owned.findIndex(([b]) => b === W_().base); quick(owned[(cur + 1) % owned.length][1]); } };

// ---------- options: touch layout and opacity, controller buttons ----------
const PAD_ACTIONS = [['lock', 'Lock on / switch with right stick'], ['atk', 'Attack'], ['block', 'Block (hold)'], ['cast', 'Cast spell'], ['spell', 'Next spell'], ['use', 'Use / talk / loot'], ['jump', 'Jump'], ['dodge', 'Dodge'], ['sneak', 'Sneak'],
  ['run', 'Sprint (toggle)'], ['pot', 'Drink potion'], ['weap', 'Next weapon'], ['view', 'Change view'], ['map', 'Map'], ['menu', 'Character menu'], ['journal', 'Journal'], ['inv', 'Inventory']];
const PAD_DEFAULT = { use: 0, dodge: 1, sneak: 2, jump: 3, spell: 4, cast: 5, block: 6, atk: 7, map: 8, menu: 9, run: 10, view: 16, pot: 12, journal: 13, weap: 15, inv: 14, lock: 11 };
const PAD_NAMES = ['A / Cross', 'B / Circle', 'X / Square', 'Y / Triangle', 'Left bumper', 'Right bumper', 'Left trigger', 'Right trigger', 'Back / Select', 'Start / Options', 'Left stick press', 'Right stick press', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
const OPT = Object.assign({ tOpacity: 0.85, tScale: 1, tLayout: {}, pad: { ...PAD_DEFAULT }, padSens: 1, padInvert: false }, (() => { try { return JSON.parse(localStorage.getItem('hc_opts')) || {}; } catch (e) { return {}; } })());
if (OPT.pad.lock == null) { OPT.pad.lock = 11; if (OPT.pad.view === 11) OPT.pad.view = 16; }
// keep every customized button: an action added by an update takes its default button only if that button is still free
if (!OPT.tLayout || typeof OPT.tLayout !== 'object') OPT.tLayout = {};
// combinations and menu/map buttons have their own lists: they share buttons with actions on purpose (a bumper held with a face button)
const PAD_COMBO = [['hs', 'Spell slots: button to hold'], ['s1', 'Spell slot 1'], ['s2', 'Spell slot 2'], ['s3', 'Spell slot 3'], ['s4', 'Spell slot 4'], ['hw', 'Weapon slots: button to hold'], ['w1', 'Weapon slot 1'], ['w2', 'Weapon slot 2'], ['w3', 'Weapon slot 3'], ['w4', 'Weapon slot 4']];
const PAD_COMBO_DEF = { hs: 4, s1: 3, s2: 1, s3: 2, s4: 0, hw: 5, w1: 3, w2: 1, w3: 2, w4: 0 };
const PAD_NAV = [['ok', 'Menus: choose'], ['back', 'Menus: back / close'], ['prev', 'Menus: previous'], ['next', 'Menus: next'], ['prev2', 'Menus: previous (second button)'], ['next2', 'Menus: next (second button)'], ['mark', 'Map: mark a place'], ['zin', 'Map: zoom in'], ['zout', 'Map: zoom out']];
const PAD_NAV_DEF = { ok: 0, back: 1, prev: 12, next: 13, prev2: 14, next2: 15, mark: 2, zin: 5, zout: 4 };
const PAD_SHORT = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right', 'Home'];
OPT.padC = { ...PAD_COMBO_DEF, ...(OPT.padC || {}) }; OPT.padN = { ...PAD_NAV_DEF, ...(OPT.padN || {}) };
const padMap = w => w.startsWith('c:') ? OPT.padC : w.startsWith('n:') ? OPT.padN : OPT.pad, padKey = w => w.replace(/^[cn]:/, '');
function syncQK() { const nm = b => b < 0 ? '?' : PAD_SHORT[b] ?? 'B' + b; for (let j = 0; j < 4; j++) { const s = OPT.padC['s' + (j + 1)], w = OPT.padC['w' + (j + 1)]; QK[j] = nm(s); QPAD[j] = s; QKW[j] = nm(w); QPADW[j] = w; } }
syncQK();
for (const [k] of PAD_ACTIONS) if (!(k in OPT.pad)) { const b = PAD_DEFAULT[k]; OPT.pad[k] = Object.values(OPT.pad).includes(b) ? -1 : b; }
const saveOpt = () => { const js = JSON.stringify(OPT);
  // settings are small, but saves can fill storage: make room by dropping the oldest earlier save rather than lose the layout
  for (let n = 0; n < 12; n++) { try { localStorage.setItem('hc_opts', js); return; } catch (e) { if (!optRoom()) return; } } };
function optRoom() { try { let best = null; for (const m of saveList()) for (const b of bakList(m.id)) if (!best || b.savedAt < best[1].savedAt) best = [m.id, b]; if (!best) return false; const L = bakList(best[0]); bakDrop(best[0], L, L.find(x => x.savedAt === best[1].savedAt)); return true; } catch (e) { return false; } }
let sprintOn = false, touchEdit = false, padWait = null, padRun = false, delArm = null, noSave = false, autoLootT = 0, cdUiT = 0, gemTarget = null, jewelGem = null;
const touchEls = () => [$('tpad'), $('tlook'), ...document.querySelectorAll('#touch [data-t]')], touchVis = () => touchEls().filter(el => el.getClientRects().length);
const touchKey = el => el.id === 'tpad' ? 'pad' : el.id === 'tlook' ? 'look' : el.dataset.t;
function applyTouch() {
  const T = $('touch'); T.style.setProperty('--topa', OPT.tOpacity);
  for (const el of touchEls()) { const L = OPT.tLayout[touchKey(el)];
    el.style.transform = `scale(${OPT.tScale})`;
    if (L) { el.style.position = 'fixed'; el.style.left = L[0] * 100 + 'vw'; el.style.top = L[1] * 100 + 'vh'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.width = el.id === 'tpad' || el.id === 'tlook' || el.closest('#tweap,#tquick,#tradial') ? '' : '58px'; el.classList.add('placed'); }
    else { el.style.position = el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.width = ''; el.classList.remove('placed'); } }
}
function startTouchEdit() {
  closeUI(); touchEdit = true; $('touch').hidden = false; $('touch').classList.remove('gone'); $('touch').classList.add('edit'); $('tedit').hidden = false;
  // pin every control where it is now, so each one can be dragged on its own
  for (const el of touchVis()) { const k = touchKey(el); if (!OPT.tLayout[k]) { const r = el.getBoundingClientRect(); OPT.tLayout[k] = [r.left / innerWidth, r.top / innerHeight]; } }
  applyTouch();
}
// One button that hides every other touch control, for playing on a touch device with a controller.
function applyTHide() { const b = $('thide'); if (!b) return; b.hidden = !TOUCH || !playing; $('touch').classList.toggle('gone', !!OPT.tHidden && !touchEdit); b.textContent = OPT.tHidden ? 'Show buttons' : 'Hide buttons'; b.classList.toggle('on', !!OPT.tHidden); }
function toggleTHide() { OPT.tHidden = !OPT.tHidden; saveOpt(); applyTHide(); msg(OPT.tHidden ? 'Touch buttons hidden. Tap Show buttons to bring them back.' : 'Touch buttons shown.'); }
$('thide').addEventListener('click', e => { e.preventDefault(); toggleTHide(); });
window.addEventListener('gamepadconnected', () => { if (TOUCH && playing && !OPT.tHidden) msg('Controller connected. Tap Hide buttons at the top to clear the touch controls.', 'gold'); });
function endTouchEdit() { touchEdit = false; $('touch').classList.remove('edit'); $('tedit').hidden = true; if (!TOUCH || !playing) $('touch').hidden = !TOUCH || !playing; saveOpt(); applyTHide(); }
{ let drag = null, off = [0, 0];
  document.addEventListener('pointerdown', e => { if (!touchEdit) return; const el = e.target.closest('#tpad,#tlook,#touch [data-t]'); if (!el) return; e.preventDefault(); e.stopPropagation(); drag = el; const r = el.getBoundingClientRect(); off = [e.clientX - r.left, e.clientY - r.top]; }, true);
  document.addEventListener('pointermove', e => { if (!drag) return; const k = touchKey(drag), x = clamp((e.clientX - off[0]) / innerWidth, 0, 0.95), y = clamp((e.clientY - off[1]) / innerHeight, 0, 0.92); OPT.tLayout[k] = [x, y]; applyTouch(); });
  document.addEventListener('pointerup', () => { drag = null; }); }
$('teditdone').addEventListener('click', e => { e.stopPropagation(); endTouchEdit(); });
$('teditreset').addEventListener('click', e => { e.stopPropagation(); OPT.tLayout = {}; applyTouch(); startTouchEdit(); });
applyTouch();
const padName = () => { const g = [...(navigator.getGamepads?.() || [])].find(Boolean); return g ? g.id.replace(/\(.*?\)/g, '').trim() || 'Controller' : null; };
const DTN = { slash: 'Slashing', blunt: 'Blunt', pierce: 'Piercing', hand: 'Fists', fire: 'Fire', frost: 'Frost', shock: 'Shock' };
let bestFilter = 'all';
const BG = { Irish: 'Celtic', Welsh: 'Celtic', Scottish: 'Celtic', Breton: 'Celtic', Gaulish: 'Celtic', Arabian: 'Persian', Persian: 'Persian', Egyptian: 'Egyptian', Sumerian: 'Mesopotamian', Babylonian: 'Mesopotamian', Akkadian: 'Mesopotamian', Assyrian: 'Mesopotamian', Aztec: 'Mesoamerican', Maya: 'Mesoamerican', Germanic: 'Norse', Roman: 'Roman', Indian: 'Indian', Hindu: 'Indian', Vedic: 'Indian', Filipino: 'Indian', Malay: 'Indian', Balinese: 'Indian' };
function bGroup(d) { if (d.tradition && IT.TRAD_SHORT[d.tradition]) return IT.TRAD_SHORT[d.tradition]; const w = (d.myth || '').split(':')[0].split(/ and |,| /)[0]; return BG[w] ?? (['Greek', 'Norse', 'Celtic', 'Slavic', 'Japanese', 'Chinese', 'Egyptian', 'Mesopotamian', 'Mesoamerican', 'Indian'].includes(w) ? w : 'Folklore and the Hollow Crown'); }
function bestiaryHTML() {
  const seen = S.bseen ?? {}, all = Object.entries(ENEMIES).filter(([, d]) => !d.peaceful), got = all.filter(([k]) => seen[k]);
  const groups = {}; for (const [k, d] of all) (groups[bGroup(d)] ??= []).push([k, d]);
  const names = Object.keys(groups).sort((a, b) => (a === 'Other') - (b === 'Other') || a.localeCompare(b));
  let h = `<p class="note">${got.length} of ${all.length} creatures met. Creatures are added when they first come for you; their weak points are learned in the same moment. Hit them with what they fear for extra damage.</p><div class="bfil">` +
    ['all', ...names].map(n => `<button data-act="bfilter" data-arg="${n}" class="${bestFilter === n ? 'gold' : ''}">${n === 'all' ? 'All' : n} ${n === 'all' ? '' : `(${groups[n].filter(([k]) => seen[k]).length}/${groups[n].length})`}</button>`).join('') + '</div>';
  for (const n of names) { if (bestFilter !== 'all' && bestFilter !== n) continue; const list = groups[n].filter(([k]) => seen[k]); if (!list.length) continue;
    h += `<h4>${esc(n)}</h4>` + list.sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, d]) => { const r = d.resist || {}, s = seen[k];
      const weak = Object.entries(r).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).map(([t, v]) => `${DTN[t]} +${Math.round((v - 1) * 100)}%`);
      const strong = Object.entries(r).filter(([, v]) => v < 1).sort((a, b) => a[1] - b[1]).map(([t, v]) => v === 0 ? `${DTN[t]} immune` : `${DTN[t]} \u2212${Math.round((1 - v) * 100)}%`);
      const traits = [d.undead && 'undead', d.spirit && 'spirit', d.beast && 'beast', d.boss && 'boss', d.behav?.regen && 'heals itself', d.behav?.poison && 'poisons', d.behav?.fly && 'flies', d.behav?.ranged && 'attacks from range', d.behav?.nocturnal && 'hunts at night'].filter(Boolean);
      return `<div class="row best"><div><b>${esc(d.name)}</b> <em>${esc(d.myth || '')}</em><small><span class="bhp">Health ${s.hp}</span> \u00b7 <span class="bweak">Weak to: ${weak.join(', ') || 'nothing in particular'}</span> \u00b7 <span class="bstr">Resists: ${strong.join(', ') || 'nothing'}</span>${traits.length ? ' \u00b7 ' + traits.join(', ') : ''}</small></div><div class="acts"><span>${s.k} slain</span></div></div>`; }).join(''); }
  if (!got.length) h += '<p class="note">Nothing yet. Go and meet something.</p>';
  return h;
}
function helpHTML() {
  const row = (k, t) => `<li><b>${k}</b><span>${t}</span></li>`;
  const touch = [['Left pad', 'Move. Push it all the way to run.'], ['Right stick', 'Hold and push to look around; tap it to attack with the weapon in your hand (bows shoot). You can also drag anywhere on the screen to look.'], ['Block', 'Hold to block.'], ['Hide buttons (top)', 'Hide all touch controls to play with a controller.'], ['Use', 'Talk, open, loot, pick plants, read.'], ['Lock', 'Lock on to the nearest enemy; tap again to let go.'], ['Weapon / Spell', 'Swap weapon or spell.'], ['Menu', 'This menu.'], ['Map', 'The world map. Tap a place you have found to travel there.']];
  const keys = [['W A S D, hold Shift', 'Walk, sprint'], ['Mouse', 'Look'], ['Left / right click', 'Attack / block'], ['F, R', 'Cast, next spell'], ['E', 'Talk, use, loot'], ['C, X, Space', 'Sneak, dodge, jump'], ['1 to 7', 'Weapons'], ['Q', 'Healing potion'], ['V', 'First or third person'], ['T or middle mouse', 'Lock on (wheel switches)'], ['Tab, I, J', 'Menu, inventory, quests'], ['M, N', 'World map, local map'], ['L', 'Level up when ready'], ['Esc', 'Pause, save, switch character']];
  if (TOUCH) touch.push(['1 2 3 4 (purple)', 'Cast the spell in that quick slot. Set slots in the Spells tab.']); if (TOUCH) touch.push(['Blue weapon buttons', 'Switch to the weapon in slot 1 to 4. Set slots in the Inventory tab with the small 1 to 4 buttons.']);
  const pad = [[`${PAD_NAMES[OPT.padC.hs] ?? 'Not set'} + ${QK.join(' / ')}`, 'Cast the spell in quick slot 1 to 4 (set in the Spells tab)'], [`${PAD_NAMES[OPT.padC.hw] ?? 'Not set'} + ${QKW.join(' / ')}`, 'Switch to the weapon in that slot (set in the Inventory tab)'], ['Left / right bumper alone', 'Their usual actions (next spell, cast)']];
  return `<h3>Controls</h3><ul class="help">${(TOUCH ? touch : keys).map(r => row(...r)).join('')}</ul><h3>Controller shortcuts</h3><ul class="help">${pad.map(r => row(...r)).join('')}</ul>
  <h3>Getting started</h3><ul class="help">${[['Your goal', 'Follow the gold marker on the compass. The Quests tab lists everything you have taken on; tap a quest to track it.'], ['Getting stronger', 'Skills rise as you use them. Ten rises in your primary skills earn a level, and you raise attributes in the Level up tab.'], ['Gear', 'Buy, loot or forge gear at an anvil. Better gear unlocks with your level.'], ['Gods', 'Each god has a shrine in the land of its own mythology. Pray there for a quest, and finish it for a blessing. The Pantheon Ring at the heart of the world lights a flame for every shrine you find.'], ['Saving', 'The game saves by itself every few minutes and after quests, level ups, travel and dungeons. Each character has its own save; pick one on the title screen.']].map(r => row(...r)).join('')}</ul>`;
}
const padRow = (w, n, b) => `<li><span>${n}</span><button data-act="optpad" data-arg="${w}" class="${padWait === w ? 'gold' : ''}">${padWait === w ? 'Press a button\u2026' : b < 0 ? 'Not set' : PAD_NAMES[b] ?? 'Button ' + b}</button></li>`;
function optionsHTML() {
  const pn = padName();
  const ae = OPT.autoSave !== false, ev = OPT.saveEvery ?? 3;
  return `<h3>Saving</h3><p class="note">The game saves on this device every few minutes, and whenever you finish a quest, level up, fast travel, leave a dungeon or close the page. It also keeps up to 6 earlier saves for each character, a few minutes apart: load one with Load save in the pause menu, Earlier saves on the title screen, or Load an earlier save after you fall. ${esc(saveInfo(readSave()) ? 'Last save: ' + saveInfo(readSave()) + '.' : 'Nothing saved yet.')}</p><div class="center"><button data-act="optsave" class="${ae ? 'gold' : ''}">Auto save: ${ae ? 'on' : 'off'}</button>${[2, 3, 5, 10].map(m => `<button data-act="optevery" data-arg="${m}" class="${ev === m ? 'gold' : ''}">Every ${m} min</button>`).join('')}<button data-act="optsavenow">Save now</button></div>${saveNote && Date.now() - saveNote.t < 20000 ? `<p class="note" style="text-align:center;color:${saveNote.ok ? '#9fe08a' : '#ff8a7a'};font-weight:bold">${esc(saveNote.text)}</p>` : ''}
  <h3>Sound</h3><p class="note">Voices, creatures, combat, footsteps and the sounds of the world. On an iPhone, sound starts after your first tap. Footsteps grow quieter when you sneak, and quieter still as your Sneak skill rises.</p><div class="center"><button data-act="optsound" class="${OPT.sound === false ? '' : 'gold'}">Sound: ${OPT.sound === false ? 'off' : 'on'}</button><button data-act="optvoices" class="${OPT.voices === false ? '' : 'gold'}">Voices: ${OPT.voices === false ? 'off' : 'on'}</button></div>
  <div class="optrow"><span>Volume</span><input type="range" id="o_vol" min="0" max="1" step="0.05" value="${OPT.vol ?? 0.7}"><b id="o_volv">${Math.round((OPT.vol ?? 0.7) * 100)}%</b></div>
  <div class="optrow"><span>Footsteps</span><input type="range" id="o_stp" min="0" max="1.5" step="0.05" value="${OPT.stepVol ?? 1}"><b id="o_stpv">${Math.round((OPT.stepVol ?? 1) * 100)}%</b></div>
  <h3>Auto-loot</h3><p class="note">When on, everything a foe you slay within ${AUTO_REACH} paces was carrying (gold, materials and gear) comes straight to you. With auto-skin on, slain beasts are also skinned for trophies (pelts, fangs, horns, feathers and more) using your Hunting skill, which still rises as it would by hand. Turn either off to do it yourself.</p><div class="center"><button data-act="optautoloot" class="${OPT.autoLoot === false ? '' : 'gold'}">Auto-loot: ${OPT.autoLoot === false ? 'off' : 'on'}</button><button data-act="optautoskin" class="${OPT.autoSkin === false ? '' : 'gold'}" ${OPT.autoLoot === false ? 'disabled' : ''}>Auto-skin beasts (Hunting): ${OPT.autoSkin === false ? 'off' : 'on'}</button></div>
  <h3>Save files</h3><p class="note">Every character has its own save on this device. Delete one you no longer want; tap Delete twice to confirm. Deleting the character you are playing ends this game and returns you to the title screen. You can also delete saves from the title screen.</p>${saveList().map(m => `<div class="row"><div><b>${m.id === S.char?.sid ? '\u25B6 ' : ''}${esc(saveInfo(m))}</b>${m.id === S.char?.sid ? '<small>Playing now</small>' : ''}</div><div class="acts"><button data-act="delsave" data-arg="${m.id}" class="${delArm === m.id ? 'gold' : ''}">${delArm === m.id ? 'Tap again to delete' : 'Delete'}</button></div></div>`).join('') || '<p class="note">No save files yet.</p>'}
  <h3>Difficulty</h3><p class="note">${esc(DF().note)} Change it at any time; enemies around you adjust at once.</p><div class="center">${Object.entries(DIFF).map(([k, d]) => `<button data-act="optdiff" data-arg="${k}" class="${(S.diff ?? 'normal') === k ? 'gold' : ''}">${d.name}</button>`).join('')}</div>
  <h3>View</h3><p class="note">See through your own eyes, or from behind your shoulders.${TOUCH ? '' : ' V also switches, and so does the controller\'s view button.'}</p><div class="center"><button data-act="optview" data-arg="1" class="${!S.third ? 'gold' : ''}">First person</button><button data-act="optview" data-arg="3" class="${S.third ? 'gold' : ''}">Third person</button></div>
  <h3>Touch controls</h3><p class="note">Change how the on-screen controls look and where they sit. ${TOUCH ? '' : 'They show on touch screens; you can still arrange them here.'}</p>
  <div class="optrow"><span>Opacity</span><input type="range" id="o_opa" min="0.15" max="1" step="0.05" value="${OPT.tOpacity}"><b id="o_opav">${Math.round(OPT.tOpacity * 100)}%</b></div>
  <div class="optrow"><span>Button size</span><input type="range" id="o_scl" min="0.7" max="1.5" step="0.05" value="${OPT.tScale}"><b id="o_sclv">${Math.round(OPT.tScale * 100)}%</b></div>
  <div class="optrow"><span>Weapon and spell buttons</span><button data-act="optradial" data-arg="2" class="${OPT.tRadial !== false ? 'gold' : ''}">2 buttons (hold and swipe)</button><button data-act="optradial" data-arg="8" class="${OPT.tRadial === false ? 'gold' : ''}">8 buttons</button></div>
  <div class="optrow"><button data-act="optedit">Move the controls</button><button data-act="optswap">Swap stick and buttons</button><button data-act="optreset">Reset layout</button></div>
  <h3>Controller</h3><p class="note">${pn ? `Connected: <b>${esc(pn)}</b>.` : 'No controller found. Connect one and press any button.'} Left stick moves, right stick looks. In menus the D-pad moves, A chooses and B goes back. Choose an action, then press the button you want for it.</p>
  <div class="optrow"><span>Look speed</span><input type="range" id="o_sens" min="0.4" max="2.5" step="0.1" value="${OPT.padSens}"><b id="o_sensv">${OPT.padSens.toFixed(1)}</b><button data-act="optinvert">${OPT.padInvert ? 'Inverted look: on' : 'Inverted look: off'}</button></div>
  <ul class="padmap">${PAD_ACTIONS.map(([k, n]) => `<li><span>${n}</span><button data-act="optpad" data-arg="${k}" class="${padWait === k ? 'gold' : ''}">${padWait === k ? 'Press a button\u2026' : OPT.pad[k] < 0 ? 'Not set' : PAD_NAMES[OPT.pad[k]] ?? 'Button ' + OPT.pad[k]}</button></li>`).join('')}</ul>
  <h4>Combinations</h4><p class="note">Hold one button and press another to cast the spell or ready the weapon in a quick slot. A held button tapped on its own still does its own action.</p>
  <ul class="padmap">${PAD_COMBO.map(([k, n]) => padRow('c:' + k, n, OPT.padC[k])).join('')}</ul>
  <h4>Menus and map</h4><ul class="padmap">${PAD_NAV.map(([k, n]) => padRow('n:' + k, n, OPT.padN[k])).join('')}</ul>
  <div class="optrow"><button data-act="optpadreset">Reset controller buttons</button></div>`;
}
function optionAct(a, arg) {
  if (a === 'optedit') return startTouchEdit();
  if (a === 'optreset') { OPT.tLayout = {}; applyTouch(); }
  if (a === 'optswap') { // mirror every control left to right
    for (const el of touchVis()) { const k = touchKey(el); if (!OPT.tLayout[k]) { const r = el.getBoundingClientRect(); OPT.tLayout[k] = [r.left / innerWidth, r.top / innerHeight]; } const w = el.getBoundingClientRect().width / innerWidth; OPT.tLayout[k] = [clamp(1 - OPT.tLayout[k][0] - w, 0, 0.95), OPT.tLayout[k][1]]; }
    applyTouch(); }
  if (a === 'optinvert') OPT.padInvert = !OPT.padInvert;
  if (a === 'optpad') padWait = padWait === arg ? null : arg;
  if (a === 'optview') S.third = arg === '3';
  if (a === 'optradial') { OPT.tRadial = arg !== '8'; saveOpt(); applyRadial(); quickLabels(); renderUI(); }
  if (a === 'optpadreset') { OPT.pad = { ...PAD_DEFAULT }; OPT.padC = { ...PAD_COMBO_DEF }; OPT.padN = { ...PAD_NAV_DEF }; padWait = null; syncQK(); }
  saveOpt(); renderUI();
}
$('menu').addEventListener('input', e => { const t = e.target; if (!t.id?.startsWith('o_')) return; const v = +t.value;
  if (t.id === 'o_opa') { OPT.tOpacity = v; $('o_opav').textContent = Math.round(v * 100) + '%'; } if (t.id === 'o_scl') { OPT.tScale = v; $('o_sclv').textContent = Math.round(v * 100) + '%'; } if (t.id === 'o_sens') { OPT.padSens = v; $('o_sensv').textContent = v.toFixed(1); } if (t.id === 'o_vol') { OPT.vol = v; $('o_volv').textContent = Math.round(v * 100) + '%'; SND.setOptions(OPT); } if (t.id === 'o_stp') { OPT.stepVol = v; $('o_stpv').textContent = Math.round(v * 100) + '%'; }
  applyTouch(); saveOpt(); });
$('popts').addEventListener('click', () => { setPause(false); openSheet('Options'); });
// Controller: polled every frame.
const padMove = { x: 0, y: 0 }; let padPrev = [], padFocus = 0;
function padUI(pressed) { // move through the buttons of whatever panel is open
  const root = !$('dlg').hidden ? $('dopts') : !$('menu').hidden ? $('menu') : mapOpen ? $('map') : !$('pause').hidden ? $('pause') : !$('create').hidden ? $('create') : !$('title').hidden ? $('title') : null;
  if (!root) return false; const bs = [...root.querySelectorAll('button:not([disabled])')].filter(b => b.offsetParent); if (!bs.length) return true;
  padFocus = clamp(padFocus, 0, bs.length - 1);
  if (pressed(OPT.padN.next) || pressed(OPT.padN.next2)) padFocus = (padFocus + 1) % bs.length; if (pressed(OPT.padN.prev) || pressed(OPT.padN.prev2)) padFocus = (padFocus - 1 + bs.length) % bs.length;
  document.querySelectorAll('.gpfocus').forEach(b => b.classList.remove('gpfocus')); const b = bs[padFocus]; b.classList.add('gpfocus'); b.scrollIntoView?.({ block: 'nearest' });
  if (pressed(OPT.padN.ok)) { b.click(); padFocus = 0; }
  if (pressed(OPT.padN.back)) { if (uiOpen) closeUI(); else if (mapOpen) toggleMap(); else if (!$('pause').hidden) setPause(false); }
  return true;
}
function pollPad(dt) {
  const g = [...(navigator.getGamepads?.() || [])].find(Boolean); if (!g) { padMove.x = padMove.y = 0; return; }
  const now = g.buttons.map(b => b.pressed || b.value > 0.5), prev = padPrev, pressed = i => i >= 0 && now[i] && !prev[i]; padPrev = now; // compare with the last frame (padPrev is replaced below)
  if (padWait) { const i = now.findIndex((v, i) => v && !prev[i]); if (i >= 0) { const Mp = padMap(padWait), pk = padKey(padWait), old = Object.keys(Mp).find(k => Mp[k] === i && (Mp !== OPT.padC || k[0] === pk[0])); if (old && old !== pk) Mp[old] = Mp[pk]; Mp[pk] = i; padWait = null; syncQK(); saveOpt(); renderUI(); } return; }
  const dz = v => Math.abs(v) < 0.18 ? 0 : v;
  if (mapOpen && !uiOpen) { const ax = dz(g.axes[0] || 0), ay = dz(g.axes[1] || 0); if (ax || ay) { mapCur ??= { mx: MAPN / 2, my: MAPN / 2 }; mapCur.mx = clamp(mapCur.mx + ax * 320 * dt, 0, MAPN); mapCur.my = clamp(mapCur.my + ay * 320 * dt, 0, MAPN); drawMap(); } if (pressed(OPT.padN.mark)) { mapCur ??= { mx: MAPN / 2, my: MAPN / 2 }; mapAt(mapCur.mx, mapCur.my, 30); }
    const rx = dz(g.axes[2] || 0), ry = dz(g.axes[3] || 0); if (rx || ry) panMap(-rx * 500 * dt, -ry * 500 * dt); if (pressed(OPT.padN.zin)) setMapZoom('+', mapCur?.mx ?? MAPN / 2, mapCur?.my ?? MAPN / 2); if (pressed(OPT.padN.zout)) setMapZoom('-'); }
  if (!playing || !C() || paused || uiOpen || mapOpen || P.dead) { padMove.x = padMove.y = 0; P.blocking = false; if (pressed(OPT.pad.map) && mapOpen) toggleMap(); else if (pressed(OPT.pad.menu) && playing && !uiOpen && !mapOpen && !P.dead) setPause(!paused); else padUI(pressed); return; }
  document.querySelectorAll('.gpfocus').forEach(b => b.classList.remove('gpfocus'));
  padMove.x = dz(g.axes[0] || 0); padMove.y = -dz(g.axes[1] || 0);
  const lx = dz(g.axes[2] || 0), ly = dz(g.axes[3] || 0); if (lockT) { if (Math.abs(lx) > 0.75) switchLock(Math.sign(lx)); } else if (lx || ly) look(lx * 900 * OPT.padSens * dt, ly * 600 * OPT.padSens * dt * (OPT.padInvert ? -1 : 1));
  if (pressed(OPT.pad.run)) padRun = !padRun; if (Math.hypot(padMove.x, padMove.y) < 0.2) padRun = false;
  keys.PadRun = padRun;
  P.blocking = !!now[OPT.pad.block];
  // chords: hold left bumper + Y/B/X/A for spell slots, right bumper + Y/B/X/A for weapon slots; a bumper tapped alone keeps its own action
  const chord = new Set();
  const SM = OPT.padC.hs, WM = OPT.padC.hw;
  for (const [bm, fn, QP] of [[SM, castSlot, QPAD], [WM, weaponSlot, QPADW]]) { if (bm < 0) continue; if (now[bm]) { QP.forEach((fb, i) => { if (fb >= 0 && pressed(fb)) { fn(i); padChord[bm] = true; chord.add(fb); } }); if (QP.some(fb => now[fb])) QP.forEach(fb => now[fb] && chord.add(fb)); } }
  for (const [k] of PAD_ACTIONS) { if (k === 'block' || k === 'run') continue; const b = OPT.pad[k];
    if (b === SM || b === WM) { if (prev[b] && !now[b]) { if (!padChord[b]) ACT[k]?.(); padChord[b] = false; } continue; }
    if (chord.has(b) || (now[SM] && QPAD.includes(b)) || (now[WM] && QPADW.includes(b))) continue;
    if (pressed(b)) ACT[k]?.(); }
}
const padChord = {};

// ---------- touch controls ----------
if (TOUCH) {
  const pad = $('tpad'), knob = $('tknob'); let padId = null, lookId = null, lx = 0, ly = 0, pc = [0, 0];
  pad.addEventListener('touchstart', e => { if (touchEdit) return; const t = e.changedTouches[0]; padId = t.identifier; const r = pad.getBoundingClientRect(); pc = [r.left + r.width / 2, r.top + r.height / 2]; e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchstart', e => { for (const t of e.changedTouches) if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; } e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', e => { for (const t of e.changedTouches) {
    if (t.identifier === padId) { const dx = clamp((t.clientX - pc[0]) / 50, -1, 1), dy = clamp((t.clientY - pc[1]) / 50, -1, 1); touchMove.x = dx; touchMove.y = -dy; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; }
    if (t.identifier === lookId && !uiOpen) { look((t.clientX - lx) * 1.6, (t.clientY - ly) * 1.6); lx = t.clientX; ly = t.clientY; } } }, { passive: true });
  addEventListener('touchend', e => { for (const t of e.changedTouches) { if (t.identifier === padId) { padId = null; touchMove.x = touchMove.y = 0; knob.style.transform = ''; } if (t.identifier === lookId) lookId = null; } });
  const ls = $('tlook'), lknob = $('tlknob'); let lsId = null, lsC = [0, 0], lsT0 = 0, lsMax = 0;
  ls.addEventListener('touchstart', e => { if (touchEdit) return; e.preventDefault(); e.stopPropagation(); const t = e.changedTouches[0]; if (lsId !== null) return; lsId = t.identifier; const r = ls.getBoundingClientRect(); lsC = [r.left + r.width / 2, r.top + r.height / 2]; lsT0 = performance.now(); lsMax = 0; }, { passive: false });
  addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === lsId) { const dx = clamp((t.clientX - lsC[0]) / 50, -1, 1), dy = clamp((t.clientY - lsC[1]) / 50, -1, 1); lsMax = Math.max(lsMax, Math.hypot(dx, dy)); const dz = v => Math.abs(v) < 0.18 ? 0 : v; touchLook.x = dz(dx); touchLook.y = dz(dy); lknob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; } }, { passive: true });
  addEventListener('touchend', e => { for (const t of e.changedTouches) if (t.identifier === lsId) { lsId = null; touchLook.x = touchLook.y = 0; lknob.style.transform = '';
    if (performance.now() - lsT0 < 280 && lsMax < 0.3 && playing && C() && !paused && !P.dead && !uiOpen && !mapOpen) { ACT.atk(); ls.classList.add('hit'); setTimeout(() => ls.classList.remove('hit'), 120); } } });
  const act = ACT; setupRadial();
  document.querySelectorAll('#touch [data-t]').forEach(b => {
    b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); if (touchEdit) return; if (b.dataset.t === 'block') return; else if (b.dataset.t === 'jump') { clearTimeout(b._hold); b._held = false; b._hold = setTimeout(() => { b._hold = 0; b._held = true; if (playing && C() && !paused && !P.dead && !uiOpen && !mapOpen) { P.crouch = !P.crouch; b.classList.toggle('on', P.crouch); msg(P.crouch ? 'Sneaking' : 'Standing'); } }, 380); } else if (playing && C() && !paused && !P.dead && !uiOpen && (!mapOpen || b.dataset.t === 'map')) act[b.dataset.t]?.(); }, { passive: false });
    const jsEnd = () => { if (b.dataset.t !== 'jump' || !b._hold) return; clearTimeout(b._hold); b._hold = 0; if (playing && C() && !paused && !P.dead && !uiOpen && !mapOpen) jump(); };
    b.addEventListener('touchend', () => { jsEnd(); }); b.addEventListener('touchcancel', () => { if (b.dataset.t === 'jump' && b._hold) { clearTimeout(b._hold); b._hold = 0; } });
  });
}
{ const c = $('mapc'), pts = new Map(); let moved = 0, pinch0 = 0, z0 = 1;
  const toMap = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * MAPN, (e.clientY - r.top) / r.height * MAPN, MAPN / r.width]; };
  c.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); z0 = mapZoom; } c.setPointerCapture?.(e.pointerId); });
  c.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), want = z0 * d / Math.max(20, pinch0); const best = MAP_ZOOMS.reduce((q, z) => Math.abs(Math.log(z / want)) < Math.abs(Math.log(q / want)) ? z : q, 1); if (best !== mapZoom) { const [mx, my] = toMap({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }); setMapZoom(best, mx, my); } }
    else if (moved > 6 && mapZoom > 1) { const [, , k] = toMap(e); panMap(dx * k, dy * k); } });
  const up = e => { pts.delete(e.pointerId); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); const [mx, my] = toMap(e); setMapZoom(e.deltaY < 0 ? '+' : '-', mx, my); }, { passive: false });
  c.addEventListener('click', e => { e.stopPropagation(); if (moved > 10) return; mapClick(e); });
  $('mapzin').onclick = e => { e.stopPropagation(); setMapZoom('+', mapCur?.mx ?? MAPN / 2, mapCur?.my ?? MAPN / 2); }; $('mapzout').onclick = e => { e.stopPropagation(); setMapZoom('-'); }; }
bindMapButtons();

// ---------- combat: player ----------
const SPELLS = [
  { name: 'Fire Bolt', skill: 'elem', cost: 18, dmg: 30, dtype: 'fire', color: 0xff7a20, desc: 'A bolt of flame that sets the target burning.' },
  { name: 'Frost Shard', skill: 'elem', cost: 16, dmg: 22, dtype: 'frost', color: 0x9fe8ff, slow: 3, desc: 'An icicle that slows what it hits.' },
  { name: 'Lightning', skill: 'elem', cost: 22, dmg: 26, dtype: 'shock', beam: 1, desc: 'An instant bolt along your line of sight.' },
  { name: 'Crimson Lance', skill: 'blood', cost: 0, hpCost: 14, dmg: 44, dtype: 'blood', color: 0xc0101a, desc: 'Paid in health, not magicka: a spear of your own blood that hits very hard.' },
  { name: 'Blood Pact', skill: 'blood', cost: 0, hpCost: 25, pact: 1, desc: 'Trade health for magicka. Stronger Blood Magic gives more back.' },
  { name: 'Sanguine Feast', skill: 'blood', cost: 0, hpCost: 8, feast: 1, desc: 'Wounds nearby enemies, and every wound feeds you back more than it cost.' },
  { name: 'Fire Rune', skill: 'rune', cost: 26, rune: 'fire', desc: 'Carve a rune on the ground ahead. It bursts into flame when an enemy steps near.' },
  { name: 'Binding Rune', skill: 'rune', cost: 24, rune: 'bind', desc: 'A rune that roots every enemy near it in place for a few seconds.' },
  { name: 'Storm Rune', skill: 'rune', cost: 32, rune: 'storm', desc: 'A rune that lashes every enemy near it with lightning, three times.' },
  { name: 'Heal', skill: 'resto', cost: 20, heal: 35, desc: 'Restore your health.' },
  { name: 'Ward', skill: 'resto', cost: 20, ward: 40, desc: 'A shield that soaks up damage for 20 s.' },
  { name: 'Spirit Wolf', skill: 'conj', cost: 40, summon: 1, desc: 'Call a spectral wolf to fight beside you for 30 s.' },
  { name: 'Raise the Fallen', skill: 'conj', cost: 45, raise: 1, necro: 1, desc: 'Raise a nearby corpse as your thrall for 60 s. Stronger Conjuration raises stronger dead.' },
  { name: 'Bone Thrall', skill: 'conj', cost: 50, bones: 1, necro: 1, desc: 'Knit a skeleton warrior from grave dust for 45 s.' },
  { name: 'Drain Life', skill: 'conj', cost: 22, dmg: 20, dtype: 'drain', color: 0x7aff9a, drain: 1, necro: 1, desc: 'A bolt that steals health: half the damage heals you.' },
  { name: 'Bone Armor', skill: 'conj', cost: 30, bonearmor: 1, necro: 1, desc: 'A cage of bone adds armor for 45 s.' },
  { name: 'Corpse Burst', skill: 'conj', cost: 35, burst: 1, necro: 1, desc: 'Detonate the corpse you look at, hurting everything near it.' },
  { name: 'Terror', skill: 'illusion', cost: 25, fear: 7, desc: 'Weak-willed enemies nearby flee.' },
  { name: 'Soul Sight', skill: 'myst', cost: 15, sight: 30, desc: 'See creatures on your compass; kills yield extra soul shards.' },
  // learned by skill: req [skill, level]
  { name: 'Flame Wave', skill: 'elem', req: ['elem', 25], cost: 34, nova: 9, dmg: 30, dtype: 'fire', color: 0xff7a20, desc: 'A ring of fire bursts out from you, burning every foe within 9 paces.' },
  { name: 'Ice Storm', skill: 'elem', req: ['elem', 50], cost: 38, dmg: 55, dtype: 'frost', color: 0xbff0ff, slow: 6, desc: 'A heavy lance of hail that slows its target for 6 s.' },
  { name: 'Thunderhead', skill: 'elem', req: ['elem', 75], cost: 60, nova: 13, dmg: 62, dtype: 'shock', color: 0xbfe0ff, desc: 'The sky answers: lightning strikes every foe within 13 paces.' },
  { name: 'Hemorrhage', skill: 'blood', req: ['blood', 50], cost: 0, hpCost: 22, dmg: 85, dtype: 'blood', color: 0x900010, desc: 'Paid in health: a torrent of blood that strikes like a ram.' },
  { name: 'Greater Heal', skill: 'resto', req: ['resto', 50], cost: 42, heal: 95, desc: 'Restore a great deal of health.' },
  { name: 'Aegis', skill: 'resto', req: ['resto', 50], cost: 44, ward: 110, desc: 'A god-forged shield that soaks up heavy damage for 20 s.' },
  { name: 'Soul Drain', skill: 'conj', req: ['conj', 50], cost: 36, dmg: 45, dtype: 'drain', color: 0x5aff8a, drain: 1, necro: 1, desc: 'A greater drain: half the damage heals you.' },
  { name: 'Dread', skill: 'illusion', req: ['illusion', 50], cost: 40, fear: 14, desc: 'A vision of Hel itself: most enemies nearby flee for long.' },
  { name: 'Soul Lance', skill: 'myst', req: ['myst', 50], cost: 30, beam: 1, dmg: 48, dtype: 'drain', desc: 'An instant spear of soul-light along your line of sight.' },
  // Light, Dark and Earth (with its two branches, Wood and Metal). Added Dec 26; kept at the end so saved spell slots keep their places.
  { name: 'Sun Spear', skill: 'resto', cost: 18, dmg: 22, dtype: 'sun', color: 0xffe070, mend: 0.1, desc: 'Light\u2019s sun: a spear of sunlight that burns, and gives you a tenth of its damage as health. The dead and the night\u2019s creatures take it worst.' },
  { name: 'Dawnfall', skill: 'resto', req: ['resto', 50], cost: 44, nova: 10, dmg: 44, dtype: 'sun', color: 0xfff2b0, mend: 0.05, desc: 'Daybreak bursts from you, searing every foe within 10 paces. Ruinous to the dead.' },
  { name: 'Shadow Bolt', skill: 'illusion', cost: 18, dmg: 20, dtype: 'shadow', color: 0x5a3a8a, unravel: 0.15, desc: 'Dark\u2019s shadow: a bolt of living shadow. Its target takes 15% more damage for 6 s. Bright, holy creatures fear it most.' },
  { name: 'Nightfall', skill: 'illusion', req: ['illusion', 50], cost: 42, nova: 9, dmg: 34, dtype: 'shadow', color: 0x3a2060, unravel: 0.25, desc: 'Night falls around you: every foe within 9 paces is hurt and takes 25% more damage for 6 s.' },
  { name: 'Stone Fist', skill: 'elem', cost: 18, dmg: 24, dtype: 'earth', color: 0x9a8060, stun: 0.4, desc: 'Earth: a hurled fist of rock that staggers. Brings fliers down; bone and ice shatter.' },
  { name: 'Rockfall', skill: 'elem', req: ['elem', 50], cost: 40, dmg: 58, dtype: 'earth', color: 0x8a7050, stun: 1.2, desc: 'A boulder torn from the ground: heavy earth damage that stuns for a moment.' },
  { name: 'Thornlash', skill: 'elem', cost: 18, dmg: 18, dtype: 'wood', color: 0x6a9a3a, root: 1.5, desc: 'Earth\u2019s wood: a whip of thorns that roots its target for 1.5 s. Splits stone and drinks the water-things.' },
  { name: 'Strangling Roots', skill: 'elem', req: ['elem', 50], cost: 40, nova: 9, dmg: 28, dtype: 'wood', color: 0x4a7a2a, root: 3, desc: 'Roots burst up around you: every foe within 9 paces is hurt and held for 3 s.' },
  { name: 'Iron Shards', skill: 'elem', cost: 18, dmg: 24, dtype: 'metal', color: 0xb8c0c8, desc: 'Earth\u2019s metal: a spray of iron that cuts. Fells things of wood and opens hide.' },
  { name: 'Bladestorm', skill: 'elem', req: ['elem', 50], cost: 42, nova: 8, dmg: 40, dtype: 'metal', color: 0xd8e0e8, desc: 'A whirl of iron blades cuts every foe within 8 paces.' },
  // base Light and Dark, and the Flame, Ice and Thunder subcategories
  { name: 'Radiance', skill: 'resto', cost: 18, dmg: 24, dtype: 'holy', color: 0xfff6d0, desc: 'Light: a bolt of pure light. The dead and the shades take double.' },
  { name: 'Holy Nova', skill: 'resto', req: ['resto', 50], cost: 44, nova: 10, dmg: 46, dtype: 'holy', color: 0xfff8e0, desc: 'Light bursts out from you, searing every foe within 10 paces.' },
  { name: 'Dark Bolt', skill: 'illusion', cost: 18, dmg: 24, dtype: 'dark', color: 0x4a2a6a, fright: 0.25, desc: 'Dark: a bolt of darkness. Weaker foes it hits may flee in fear for a moment.' },
  { name: 'Umbral Wave', skill: 'illusion', req: ['illusion', 50], cost: 42, nova: 9, dmg: 40, dtype: 'dark', color: 0x2a1a40, fright: 0.35, desc: 'A wave of darkness hurts every foe within 9 paces; weaker ones may flee.' },
  { name: 'Searing Flame', skill: 'elem', cost: 18, dmg: 12, dtype: 'flame', color: 0xffa030, burn: 6, desc: 'Fire\u2019s flame: a clinging fire that burns its target for 6 damage a second for 6 s.' },
  { name: 'Inferno', skill: 'elem', req: ['elem', 50], cost: 42, nova: 9, dmg: 24, dtype: 'flame', color: 0xff8a20, burn: 10, desc: 'Flames roar out from you: every foe within 9 paces burns for 10 damage a second for 6 s.' },
  { name: 'Ice Lance', skill: 'elem', cost: 18, dmg: 22, dtype: 'ice', color: 0xd0f4ff, stun: 0.6, slow: 4, desc: 'Frost\u2019s ice: a lance that freezes its target for a moment, then slows it.' },
  { name: 'Glacier', skill: 'elem', req: ['elem', 50], cost: 42, nova: 9, dmg: 36, dtype: 'ice', color: 0xe0f8ff, stun: 1.2, slow: 5, desc: 'Ice bursts up around you, freezing every foe within 9 paces.' },
  { name: 'Thunderclap', skill: 'elem', cost: 20, dmg: 22, dtype: 'thunder', color: 0xe0e8ff, chain: 0.5, desc: 'Lightning\u2019s thunder: a bolt that leaps to one more foe nearby for half damage.' },
  { name: 'Stormcall', skill: 'elem', req: ['elem', 50], cost: 44, beam: 1, dmg: 56, dtype: 'thunder', chain: 0.6, stun: 0.5, desc: 'A crack of thunder along your line of sight that stuns, then leaps to the next foe.' },
  { name: 'Magma Bolt', skill: 'elem', cost: 20, dmg: 24, dtype: 'magma', color: 0xff5010, stun: 0.3, desc: 'Fire\u2019s magma: molten rock that burns and staggers. Creatures of fire take it better than flame, but not well.' },
  { name: 'Eruption', skill: 'elem', req: ['elem', 50], cost: 44, nova: 9, dmg: 42, dtype: 'magma', color: 0xff4000, stun: 0.6, desc: 'The ground splits and spews magma at every foe within 9 paces.' },
  { name: 'Tidal Lash', skill: 'elem', cost: 16, dmg: 18, dtype: 'water', color: 0x3a90e0, push: 1.6, desc: 'Frost\u2019s water: a lash of sea that shoves its target back. Douses creatures of fire.' },
  { name: 'Maelstrom', skill: 'elem', req: ['elem', 50], cost: 40, nova: 10, dmg: 32, dtype: 'water', color: 0x2a70c0, push: 2.4, slow: 4, desc: 'A whirlpool bursts out from you, battering and slowing every foe within 10 paces.' },
  { name: 'Gale', skill: 'elem', cost: 16, dmg: 14, dtype: 'wind', color: 0xd8f0e8, push: 2.6, desc: 'Lightning\u2019s wind: a blast of air that throws its target back. Fliers and smoke-born spirits are torn by it.' },
  { name: 'Cyclone', skill: 'elem', req: ['elem', 50], cost: 40, nova: 11, dmg: 30, dtype: 'wind', color: 0xc8e8e0, push: 3.2, desc: 'A whirlwind flings back every foe within 11 paces.' },
  { name: 'Moonbeam', skill: 'myst', cost: 18, beam: 1, dmg: 20, dtype: 'moon', mana: 0.3, desc: 'Light\u2019s moon: a cold beam that gives back a third of its damage as magicka. Shapeshifters cannot bear it.' },
  { name: 'Lunar Tide', skill: 'myst', req: ['myst', 50], cost: 40, nova: 10, dmg: 34, dtype: 'moon', color: 0xc8d8ff, mana: 0.15, desc: 'Moonlight floods out from you, hurting every foe within 10 paces and feeding your magicka.' },
  { name: 'Void Bolt', skill: 'illusion', cost: 22, dmg: 24, dtype: 'void', color: 0x2a1040, desc: 'Dark\u2019s void: a shard of nothing. No resistance stops it, and spirits and elementals come apart in it.' },
  { name: 'Unmaking', skill: 'illusion', req: ['illusion', 75], cost: 58, beam: 1, dmg: 90, dtype: 'void', unravel: 0.3, desc: 'An instant line of the void. Nothing resists it, and its target takes 30% more damage for 6 s.' },
  // Primordial spells: master the element (Spells > Mastery) and defeat a great foe of that element.
  { name: 'Worldfire', skill: 'elem', prim: 'fire', cost: 90, nova: 16, dmg: 150, dtype: 'magma', color: 0xff4a10, stun: 0.8, desc: 'Primordial Fire: the first fire that lit the world bursts from you, burning everything within 16 paces.' },
  { name: 'The First Winter', skill: 'elem', prim: 'frost', cost: 90, nova: 16, dmg: 125, dtype: 'frost', color: 0xd8f4ff, stun: 1.5, slow: 8, desc: 'Primordial Frost: the winter before the world. Every foe within 16 paces freezes in place, then slows.' },
  { name: 'Sky-Splitter', skill: 'elem', prim: 'storm', cost: 90, nova: 18, dmg: 150, dtype: 'shock', color: 0xd0e8ff, push: 2.5, desc: 'Primordial Lightning: the bolt that split earth from sky strikes every foe within 18 paces.' },
  { name: 'First Dawn', skill: 'resto', prim: 'light', cost: 90, nova: 16, dmg: 135, dtype: 'holy', color: 0xfff4c0, heal: 80, desc: 'Primordial Light: the first sunrise. It sears every foe within 16 paces and heals you.' },
  { name: 'The Unlit Deep', skill: 'illusion', prim: 'dark', cost: 90, nova: 15, dmg: 135, dtype: 'void', color: 0x1a0830, unravel: 0.4, desc: 'Primordial Dark: the deep before light. Nothing resists it; foes within 15 paces take 40% more damage for 6 s.' },
  { name: 'Worldroot', skill: 'elem', prim: 'earth', cost: 90, nova: 15, dmg: 140, dtype: 'earth', color: 0x8a7a50, root: 3.5, desc: 'Primordial Earth: the roots of the world break the ground, crushing and holding every foe within 15 paces.' },
  // Trickery (Assassination): paid in stamina, not magicka. Appended last, as every spell must be.
  { name: 'Thrown Stone', skill: 'assassin', trick: 'stone', stam: 8, cost: 0, cd: 1.5, desc: 'Toss a stone where you look. Foes near where it lands wander over to see what made the noise.' },
  { name: 'Smoke Bomb', skill: 'assassin', trick: 'smoke', req: ['assassin', 25], stam: 30, cost: 0, cd: 20, desc: 'A burst of choking smoke: foes close by lose you and cough for a moment, and you are hidden for 6 s.' },
  { name: 'Play Dead', skill: 'assassin', trick: 'feign', req: ['assassin', 40], stam: 25, cost: 0, cd: 30, desc: 'Drop and lie still. Foes chasing you give up and wander home; you stay unseen for 5 s.' },
  { name: 'Shadow Double', skill: 'assassin', trick: 'double', req: ['assassin', 60], stam: 40, cost: 0, cd: 40, desc: 'Leave a double of yourself behind. Foes chase it, you vanish for 4 s, and for 6 s every blow is a sneak attack.' }
];
const power = k => (0.5 + SV(k) / 100) * (0.75 + A('spi') / 200) * (1 + pk('pow_' + k)) * (1 + IT.staffPower(W_(), k) + mast(W_(), 'spell') + (W_()?.base === 'staff' ? wmPow(W_()) - 1 : 0));
// Each spell has a level. Once you outgrow it, your skill in its school wears its cost down further (up to 60% off, over 20 levels), never to nothing.
// Spell mastery: every spell grows with use. Ranks at 10, 50, 150 and 300 casts: 5% stronger each rank, and cheaper
// (90%, 75%, 50%, then next to nothing once mastered).
const SM_AT = [10, 50, 150, 300], SM_RANK = ['Unpractised', 'Practised', 'Adept', 'Expert', 'Mastered'], RANK_COST = [1, 0.9, 0.75, 0.5, 0.05];
const smUses = sp => (S.smx ??= {})[sp.name] || 0;
const smRank = sp => { const u = smUses(sp); let r = 0; while (r < 4 && u >= SM_AT[r]) r++; return r; };
const smPow = sp => 1 + 0.05 * smRank(sp), smCost = sp => RANK_COST[smRank(sp)];
function useSpell(sp) { const r0 = smRank(sp); S.smx[sp.name] = smUses(sp) + 1; const r = smRank(sp); if (r > r0) msg(`${sp.name}: ${SM_RANK[r].toLowerCase()} (${r * 5}% stronger, costs ${pc(RANK_COST[r])}).`, r === 4 ? 'gold' : ''); }
// Weapon familiarity: each weapon type grows with the hits you land with it (staves: the spells cast through them).
// Ranks at 20, 100, 300 and 600: +4% damage each rank (staves: +4% spell power) and stamina use 90%, 75%, 50%, then next to nothing.
const WM_AT = [20, 100, 300, 600], WM_RANK = ['Unfamiliar', 'Familiar', 'Seasoned', 'Veteran', 'Mastered'];
const wmUses = b => (S.wmx ??= {})[b] || 0;
const wmRank = g => { const b = g?.base; if (!b || b === 'fists' && false) return 0; const u = wmUses(b); let r = 0; while (r < 4 && u >= WM_AT[r]) r++; return r; };
const wmPow = g => 1 + 0.04 * wmRank(g), wmCost = g => RANK_COST[wmRank(g)];
const WM_NAME = { sword: 'swords', axe: 'axes', mace: 'maces', dagger: 'daggers', spear: 'polearms', staff: 'staves', bow: 'bows', fists: 'fists' };
function useWeapon(g) { const b = g?.base; if (!WM_NAME[b]) return; const r0 = wmRank(g); S.wmx[b] = wmUses(b) + 1; const r = wmRank(g); if (r > r0) msg(`You are ${WM_RANK[r].toLowerCase()} with ${WM_NAME[b]}: +${r * 4}% ${b === 'staff' ? 'spell power' : 'damage'}, stamina ${pc(RANK_COST[r])}.`, r === 4 ? 'gold' : ''); }
const spellLvl = sp => sp.prim ? 60 : sp.req ? Math.round(sp.req[1] / 2) : Math.max(1, Math.round((sp.cost + (sp.hpCost || 0)) / 4));
const outgrow = sp => { const gap = C().lvl - spellLvl(sp); return gap > 0 ? Math.min(0.6, SV(sp.skill) / 100 * 0.6 * Math.min(1, gap / 20)) : 0; };
const spellCost = sp => sp.hpCost ? 0 : Math.max(1, Math.round(sp.cost * (1.25 - SV(sp.skill) / 200) * (1 - (gearStats().fx.spellCost || 0)) * Math.max(0.4, 1 - pk('cost_' + sp.skill) - pk('cost_all')) * (1 - outgrow(sp)) * smCost(sp)));
function lookCorpse(maxD = 18) {
  const eye = camera.getWorldPosition(new THREE.Vector3()), dir = camera.getWorldDirection(new THREE.Vector3()); let best = null, bs = 0.93;
  for (const c of corpses) { if (c.done || c.raised || !c.e.mesh.visible) continue; const v = c.pos.clone().setY(c.pos.y + 0.5).sub(eye), d = v.length(); if (d > maxD) continue; const sc = v.normalize().dot(dir); if (sc > bs) { bs = sc; best = c; } }
  if (!best) for (const c of corpses) if (!c.done && !c.raised && c.e.mesh.visible && c.pos.distanceTo(P.pos) < 6) return c;
  return best;
}
// Spell cooldowns, in combat only: the stronger the spell (its magicka, or health for blood spells), the longer, from 2 s up to 60 s.
const spellCD = sp => sp.cd ?? Math.round(Math.min(60, Math.max(2, 2 + Math.pow(Math.max(0, (sp.cost + (sp.hpCost || 0) * 1.3) - 15) / 45, 1.6) * 58)));
const cdLeft = i => Math.max(0, (P.scd?.[i] || 0));
const spellOK = sp => sp.prim ? primOK(sp.prim) : !sp.req || (C()?.skills[SK.sk(sp.req[0])] ?? 0) >= sp.req[1];
function cast() {
  const i = S.spell, sp = SPELLS[i], left = cdLeft(i);
  if (left > 0) return msg(`${sp.name} is gathering again: ${Math.ceil(left)} s.`);
  const mp0 = P.mp, hp0 = P.hp, t0 = P.castT; castNow();
  if (P.castT > 0 && t0 <= 0 && (P.mp < mp0 || P.hp < hp0)) { useSpell(sp); if (inCombat()) { P.scd ??= {}; P.scd[i] = spellCD(sp); } }
}
function castNow() {
  const sp = SPELLS[S.spell], cost = spellCost(sp);
  if (sp.trick) return trickNow(sp);
  if (!spellOK(sp)) return msg(sp.prim ? `${sp.name} needs mastery of ${EFAMN[sp.prim]} and a great foe of ${EFAMN[sp.prim]} defeated.` : `${sp.name} needs ${SK.SKILL[sp.req[0]].name} ${sp.req[1]}.`);
  if (P.castT > 0) return; if (P.mp < cost) { msg('Not enough magicka.'); return; }
  const hpc = sp.hpCost ? Math.max(1, Math.round(sp.hpCost * (1.2 - SV('blood') / 250) * (1 - outgrow(sp)) * smCost(sp))) : 0; if (hpc && P.hp <= hpc + 1) { msg('You have too little blood left to give.'); return; }
  P.mp -= cost; P.hp -= hpc; P.castT = 0.7; SND.fx(sp.heal ? 'heal' : sp.dtype === 'fire' ? 'fire' : sp.dtype === 'frost' ? 'frost' : sp.dtype === 'shock' ? 'shock' : 'magic', null, 0.8);
  const eye = camera.getWorldPosition(new THREE.Vector3()), dir = camera.getWorldDirection(new THREE.Vector3()), pw = power(sp.skill) * smPow(sp);
  if (sp.raise || sp.burst) { const c = lookCorpse(); if (!c) { P.mp += cost; P.castT = 0; return msg('There is no corpse in sight.'); }
    if (sp.raise) { if (c.e.def.boss || c.e.def.peaceful) { P.mp += cost; return msg('That one will not answer you.'); } if (c.e.L > 4 + SV('conj') / 5) { P.mp += cost; return msg(`Your Conjuration is too weak to raise a level ${c.e.L} ${c.e.def.name}.`); } raiseCorpse(c, pw); train('conj', 3); }
    else { const at = c.pos.clone().setY(c.pos.y + 0.8); burst(at, 0x9aff7a, 4); for (const e of enemies) if (!e.dead && e.mesh.position.distanceTo(at) < 6) hitEnemy(e, 40 * pw, 'blunt', 'spell'); if (P.pos.distanceTo(at) < 4) hurtPlayer(10, 'blunt', null, 'dot'); if (c.glow) { lootCorpse(c); } c.e.mesh.visible = false; c.done = true; train('conj', 2); }
    return; }
  if (sp.bones) { summonAlly('bones', pw); train('conj', 2); return; }
  if (sp.pact) { const g = Math.round(30 + 40 * pw); P.mp = Math.min(D.mmp, P.mp + g); burst(P.pos.clone().setY(P.pos.y + 1), 0xa00010, 1.2); train('blood', 1); return msg(`Blood Pact: +${g} magicka.`); }
  if (sp.feast) { let n = 0; for (const e of enemies) if (!e.dead && e.hostile && e.mesh.position.distanceTo(P.pos) < 9) { hitEnemy(e, 16 * pw, 'blood', 'spell'); n++; } P.hp = Math.min(D.mhp, P.hp + n * 9 * pw); burst(P.pos.clone().setY(P.pos.y + 1), 0xc0101a, 3); train('blood', n ? 2 : 0.3); return msg(n ? `You feed on ${n} ${n === 1 ? 'wound' : 'wounds'}.` : 'No blood nearby to feed on.'); }
  if (sp.rune) { layRune(sp.rune, pw); train('rune', 1); return; }
  if (sp.bonearmor) { applyEffect({ e: 'bone', mag: Math.round(30 * pw), dur: 45 }, 'Bone Armor'); burst(P.pos.clone().setY(P.pos.y + 1), 0xe8e0c8, 1.6); train('conj', 1); return; }
  if (sp.nova) { let n = 0; for (const e of enemies) if (!e.dead && e.hostile && e.mesh.position.distanceTo(P.pos) < sp.nova) { hitEnemy(e, sp.dmg * pw, sp.dtype, 'spell', { stun: sp.stun, root: sp.root, unravel: sp.unravel, push: sp.push, mana: sp.mana, slow: sp.slow, burn: sp.burn && sp.burn * pw, fright: sp.fright, mend: sp.mend }); n++; } burst(P.pos.clone().setY(P.pos.y + 0.6), sp.color, sp.nova / 3); if (sp.heal) P.hp = Math.min(D.mhp, P.hp + sp.heal * pw * (1 + bless('heal'))); train(sp.skill, n ? 1.5 : 0.3); return; }
  if (sp.dtype && !sp.beam) shoot(eye.clone().addScaledVector(dir, 1.2), dir, { color: sp.color, speed: 36, player: 1, dmg: sp.dmg * pw, dtype: sp.dtype, slow: sp.slow, skill: sp.skill, drain: sp.drain, stun: sp.stun, root: sp.root, unravel: sp.unravel, push: sp.push, mana: sp.mana, burn: sp.burn && sp.burn * pw, fright: sp.fright, mend: sp.mend, chain: sp.chain });
  else if (sp.beam) {
    let best = null, bt = 32;
    for (const e of enemies) { if (e.dead || !e.mesh.visible) continue; const c = e.mesh.position.clone().setY(e.mesh.position.y + e.cy), v = c.clone().sub(eye), t = v.dot(dir); if (t < 0 || t > bt) continue; if (v.addScaledVector(dir, -t).length() < e.shotR + 0.6) { best = e; bt = t; } }
    beam(eye.clone().addScaledVector(dir, 0.8).add(new THREE.Vector3(0, -0.2, 0)), eye.clone().addScaledVector(dir, bt), sp.dtype === 'moon' ? 0xd8e4ff : sp.dtype === 'void' ? 0x6a30a0 : sp.dtype === 'drain' ? 0xc0fff0 : 0xbfe0ff);
    if (best) { hitEnemy(best, sp.dmg * pw, sp.dtype || 'shock', 'spell', { stun: sp.stun, root: sp.root, unravel: sp.unravel, push: sp.push, mana: sp.mana, burn: sp.burn && sp.burn * pw, fright: sp.fright, mend: sp.mend, chain: sp.chain }); train(sp.skill, 1); }
  }
  else if (sp.heal) { P.hp = Math.min(D.mhp, P.hp + sp.heal * pw * (1 + bless('heal'))); burst(P.pos.clone().setY(P.pos.y + 1), 0xffe080, 1); train('resto', P.combatT > 0 || P.hp < D.mhp ? 1 : 0.2); }
  else if (sp.ward) { P.ward = sp.ward * pw * (1 + bless('ward')); P.wardT = 20; burst(P.pos.clone().setY(P.pos.y + 1), 0x80c0ff, 1.4); train('ward', 0.5); }
  else if (sp.summon) { summonAlly('wolf', pw); train('conj', 2); }
  else if (sp.fear) { let n = 0; for (const e of enemies) if (!e.dead && e.hostile && e.mesh.position.distanceTo(P.pos) < 14 && e.L <= 6 + SV('illusion') / 5) { e.fear = sp.fear * pw * (1 + bless('fear')); e.state = 'chase'; n++; } msg(n ? `${n} ${n === 1 ? 'enemy flees' : 'enemies flee'} in terror.` : 'Nothing nearby is weak-willed enough.'); if (n) train('illusion', 1 + n * 0.5); }
  else if (sp.sight) { P.sightT = sp.sight * pw; train('myst', 1); msg('Soul Sight: creatures glow on your compass, and kills yield extra soul shards.'); }
}
// Runecraft: runes lie on the ground until an enemy comes close, then fire.
const runes = [], runeCol = { fire: 0xff6a20, bind: 0x60ffb0, storm: 0x9fc8ff };
function layRune(kind, pw) {
  godProgress(null, 'rune');
  const at = P.pos.clone().addScaledVector(fwdV(), 3); at.y = H(at.x, at.z) + 0.05;
  if (runes.length >= 3) { const o = runes.shift(); drop(o.mesh); }
  const m = new THREE.Group(), mt = new THREE.MeshBasicMaterial({ color: runeCol[kind], transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40), mt); ring.rotation.x = -Math.PI / 2; m.add(ring);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 1.5), mt); b.rotation.set(-Math.PI / 2, 0, i * Math.PI / 3); m.add(b); }
  m.position.copy(at); scene.add(m); runes.push({ kind, pw, mesh: m, pos: at, t: 90, zaps: kind === 'storm' ? 3 : 1, cd: 0 });
  msg(`You carve a ${kind === 'bind' ? 'binding' : kind} rune.`);
}
function updateRunes(dt) {
  for (let i = runes.length - 1; i >= 0; i--) { const r = runes[i]; r.t -= dt; r.cd -= dt; r.mesh.rotation.y += dt * 0.6;
    const near = r.cd <= 0 ? enemies.filter(e => !e.dead && e.hostile && e.mesh.visible && e.mesh.position.distanceTo(r.pos) < (r.kind === 'bind' ? 4 : 3.2)) : [];
    if (near.length) { const at = r.pos.clone().setY(r.pos.y + 0.8);
      if (r.kind === 'fire') { burst(at, 0xff6a20, 4); for (const e of enemies) if (!e.dead && e.mesh.position.distanceTo(r.pos) < 5) hitEnemy(e, 50 * r.pw, 'fire', 'spell'); }
      else if (r.kind === 'bind') { burst(at, 0x60ffb0, 3); for (const e of near) { e.stun = Math.max(e.stun || 0, 2.5 + 2.5 * r.pw); e.slow = 8; } }
      else { for (const e of near) { beam(at, e.mesh.position.clone().setY(e.mesh.position.y + e.cy), 0xbfe0ff); hitEnemy(e, 24 * r.pw, 'shock', 'spell'); } }
      train('rune', 1.5); r.zaps--; r.cd = 1.2; }
    if (r.zaps <= 0 || r.t <= 0) { drop(r.mesh); runes.splice(i, 1); } }
}
const allyMat = { wolf: new THREE.MeshStandardMaterial({ color: 0x80c0ff, emissive: 0x3060ff, emissiveIntensity: 0.8, transparent: true, opacity: 0.75 }), raised: new THREE.MeshStandardMaterial({ color: 0x6a8a6a, emissive: 0x30ff60, emissiveIntensity: 0.35 }) };
function summonAlly(kind, pw) {
  const mine = allies.filter(a => a.kind === kind); for (const a of mine) { scene.remove(a.mesh); allies.splice(allies.indexOf(a), 1); }
  const m = kind === 'wolf' ? M.CREATURES.fenwolf.build() : ENEMIES.wight.build();
  m.traverse(o => { if (o.isMesh) { if (kind === 'wolf') o.material = Array.isArray(o.material) ? o.material.map(() => allyMat.wolf) : allyMat.wolf; else tintMats(o, c => { if (kind === 'bones' && c.emissive) { c.emissive = new THREE.Color(0x40ff70); c.emissiveIntensity = 0.25; } }); } if (o.isLight) o.visible = false; });
  const p = P.pos.clone().addScaledVector(fwdV(), 2); m.position.set(p.x, H(p.x, p.z), p.z); scene.add(m);
  const sum = (1 + bless('summon')) * (1 + SV('leadership') / 400 + pk('summonT'));
  allies.push({ kind, mesh: m, t: (kind === 'wolf' ? 30 : 45) * sum, dmg: (kind === 'wolf' ? 8 : 12) * pw * (1 + bless('summon') * 0.5), cd: 0, walk: 0, speed: kind === 'wolf' ? 7 : 4.5, reach: kind === 'wolf' ? 2.2 : 2.6, name: kind === 'wolf' ? 'spirit wolf' : 'bone thrall' });
  msg(kind === 'wolf' ? 'A spirit wolf answers your call.' : 'Grave dust knits into a bone thrall.');
}
function raiseCorpse(c, pw) {
  const e = c.e, m = e.mesh; c.raised = true; c.done = true; if (hasLoot(c)) lootCorpse(c);
  m.rotation.set(0, m.rotation.y, 0); m.traverse(o => { if (o.isMesh) tintMats(o, c => { if (c.emissive) { c.emissive = new THREE.Color(0x30ff60); c.emissiveIntensity = 0.3; } }); });
  burst(m.position.clone().setY(m.position.y + 1), 0x60ff90, 2);
  allies.push({ kind: 'raised', e, mesh: m, t: 60 * (1 + bless('summon')), dmg: e.def.dmg * (0.6 + pw * 0.4), cd: 0, walk: 0, speed: Math.min(7, e.def.speed), reach: e.def.reach + 0.2, name: `risen ${e.def.name}` });
  msg(`The ${e.def.name} rises to serve you.`);
}
// Staves do not strike: the attack casts your readied spell through the staff, with no cooldown. Orichalcum to Meteoric
// staves (tier 3 to 5) also cast one more of your quick-slot attack spells at once; Starmetal and finer (6+) two more.
const staffCasts = g => g?.base !== 'staff' ? 0 : (g.tier ?? 0) >= 6 ? 3 : (g.tier ?? 0) >= 3 ? 2 : 1;
const trickCost = sp => Math.max(2, Math.round(sp.stam * (1 - pk('trickCost')) * (1 - SV('assassin') / 300)));
function trickNow(sp) {
  if (!spellOK(sp)) return msg(`${sp.name} needs Assassination ${sp.req[1]}.`); if (P.castT > 0) return;
  const c = trickCost(sp); if (P.sp < c) return msg('Not enough stamina.'); P.sp -= c; P.castT = 0.5; train('assassin', 1); P.scd ??= {}; P.scd[SPELLS.indexOf(sp)] = sp.cd;
  const foes = r => enemies.filter(e => !e.dead && e.mesh.visible && e.hostile && e.mesh.position.distanceTo(P.pos) < r), big = e => e.def.boss || e.elder || e.rival;
  if (sp.trick === 'stone') { const d = fwdV(), pt = P.pos.clone().addScaledVector(d, 18); W.collide?.(pt, 0.2); pt.y = H(pt.x, pt.z) + 0.3; burst(pt, 0xa09070, 0.5); SND.fx('magic', null, 0.25); let n = 0;
    for (const e of enemies) if (!e.dead && e.state === 'idle' && e.mesh.position.distanceTo(pt) < 12) { e.tx = pt.x; e.tz = pt.z; e.wt = 7; e.face = 1; n++; } return msg(n ? `Clack. ${n > 1 ? `${n} heads turn` : 'A head turns'} toward the sound.` : 'Clack. Nobody near it to hear.'); }
  if (sp.trick === 'smoke') { burst(P.pos.clone().setY(P.pos.y + 1), 0x8a8a8a, 5); P.hideT = 6; for (const e of foes(12)) { e.stun = Math.max(e.stun || 0, 1.5); if (!big(e)) e.state = 'return'; } return msg('Smoke billows around you. Slip away!', 'skill'); }
  if (sp.trick === 'feign') { P.hideT = 5; P.crouch = true; for (const e of foes(30)) if (!big(e) && e.state === 'chase') e.state = 'return'; return msg('You drop and lie still. They lose interest...', 'skill'); }
  if (sp.trick === 'double') { burst(P.pos.clone().setY(P.pos.y + 1), 0x302040, 2.5); P.hideT = 4; P.ambushT = 6; for (const e of foes(20)) if (!big(e) && e.state === 'chase') e.state = 'return'; return msg('Your double stands where you stood. You are gone. Strike!', 'skill'); }
}
const attackSpell = sp => !!(sp && (sp.dmg || sp.feast) && !sp.raise && !sp.burst && !sp.rune);
function staffCast(g) {
  const n = staffCasts(g), list = [S.spell];
  if (n > 1) for (const k of qslots().qs || []) { if (list.length >= n) break; const sp = SPELLS[k]; if (k == null || list.includes(k) || !attackSpell(sp) || !spellOK(sp)) continue; list.push(k); }
  const was = S.spell, t0 = P.castT; let cast_ = 0;
  for (const k of list) { const sp = SPELLS[k]; if (!spellOK(sp) || sp.trick) continue; const mp0 = P.mp, hp0 = P.hp; S.spell = k; P.castT = 0; castNow(); if (P.mp < mp0 || P.hp < hp0) { cast_++; useSpell(sp); } }
  S.spell = was; P.castT = Math.max(0, t0); P.atkT = atkTime(g); P.atkDur = P.atkT; P.swingHit = true;
  if (cast_) { train('axe', 0.15 * cast_); useWeapon(g); } // staff mastery still grows with Two-Handed
}
function attack() {
  const g = W_(), B = IT.wstat(g);
  if (g.base === 'staff') { if (P.atkT > 0 || P.blocking) return; return staffCast(g); }
  if (P.atkT > 0 || P.sp < B.stam || P.blocking) return;
  P.atkT = atkTime(g); P.atkDur = P.atkT; P.sp -= B.stam * (offHand() ? 1.5 : 1) * wmCost(g); P.swingHit = false; sfx('swing');
  if (B.ranged) {
    const eye = camera.getWorldPosition(new THREE.Vector3()), dir = camera.getWorldDirection(new THREE.Vector3()); dir.y += 0.02;
    SND.fx('bow'); shoot(eye.clone().addScaledVector(dir, 1).add(new THREE.Vector3(0, -0.1, 0)), dir, { arrow: 1, speed: 45 * (1 + bless('arrowSpeed') + (D.fx.arrowSpeed || 0) + mast(g, 'arrow')), player: 1, dmg: weaponDamage(g), dtype: 'pierce', skill: 'archery', gravity: 4 });
  }
}
// What each skill is doing for you right now, worked from the same numbers the game uses.
const pc = x => `${Math.round(x * 100)}%`;
function skillNow(k) {
  const v = SV(k), W = { blade: 'one-handed weapons', axe: 'two-handed weapons and polearms', archery: 'bows', brawl: 'fists' };
  if (k === 'blunt') { const st = Math.min(4, Math.floor(v / 25)); return `off-hand hits for ${pc(st >= 4 ? 1.25 : Math.min(1, [0.25, 0.5, 0.75, 1][st] * (1 + pk('offDmg'))))}${st >= 4 ? ', main hand 125% too' : ''}, swings cost 50% more stamina, a dual swing takes ${pc(1.75 * (1 - pk('dualSpeed')))} as long as a single one${st < 4 ? `; next step at ${(st + 1) * 25}` : ''}`; }
  if (k === 'short') return `perception checks: a level ${Math.max(1, C().lvl)} foe sees through you about ${pc(seeThrough(C().lvl, 6))} of the time; sabotage weakens a camp ${pc(0.2 + pk('sabotage'))}${pk('bountyCut') ? `, bounties ${pc(1 - pk('bountyCut'))}` : ''}`;
  if (W[k]) return `${W[k]} hit for ${pc((0.5 + v / 100) * (1 + pk('dmg_' + k)))}${k === 'brawl' ? `, +${Math.round(v * 0.15)} flat, ${Math.round(v / 4)}% stagger` : ''}, quieter when sneaking with them; mastery every 25 points`;
  const sp = SPELLS.find(x => x.skill === k);
  if (sp) return `${k === 'blood' ? 'blood' : 'school'} spells at ${pc(power(k))} power, ${k === 'blood' ? 'health' : 'magicka'} cost ${pc(k === 'blood' ? 1.2 - v / 250 : 1.25 - v / 200)}${k === 'conj' ? `, can raise dead up to level ${Math.round(4 + v / 5)}` : k === 'illusion' ? `, frightens foes up to level ${Math.round(6 + v / 5)}` : ''}`;
  switch (k) {
    case 'block': return `blocking stops ${pc(Math.min(0.92, 0.35 + v * 0.005 + pk('block')))} with a shield, ${pc(Math.min(0.92, 0.22 + v * 0.005 + pk('block')))} with a weapon`;
    case 'heavy': case 'light': return `${k} armour gives ${pc(0.5 + v / 100)} of its rating${k === 'heavy' ? `, weighs you down ${pc(1 - v / 200)}` : ''}`;
    case 'athletics': return `run speed ${(1.65 + v * 0.006 + pk('run')).toFixed(2)}\u00d7, running drains ${pc(1 - v / 250)} stamina, jump ${(6.2 + v * 0.035 + pk('jump')).toFixed(1)}, falls hurt ${v >= 100 ? 'not at all' : pc(1 - v / 100)}, dodge costs ${Math.round(Math.max(5, (20 - v * 0.1) * (1 - pk('dodgeCost'))))} stamina`;
    case 'survival': return `${pc(lastStandP())} chance to live through a killing blow (once every 90 s), poison wears off ${pc(1 + pk('poisonFast') + v / 200)} as fast, foul weather hurts you ${pc(1 - Math.min(0.8, v / 125))} as much as it would`;
    case 'leadership': return `followers, pets and summons hit for ${pc(allyDmgK())} and take ${pc(allyHurtK())} damage; summons last ${pc(1 + v / 400 + pk('summonT'))}`;
    case 'crafting': return `${pc(keepP())} chance to keep each material when you forge, temper, smelt, brew, enchant or transmute; what you make is ${pc(1 + craftB())} as strong`;
    case 'transmute': return `ore up to ${IT.ORES.find(o => o.t === tmOreCap())?.name ?? 'Iron ore'}, gems up to ${IT.GEM_RAR[tmGemCap()]}, magicka cost ${pc(tmK())}`;
    case 'smithing': return `can forge ${smithCap()} metal tiers`;
    case 'polearm': return `veins give ${1 + Math.floor(v / 34)} to ${2 + Math.floor(v / 34)} ore${pk('oreX') ? ` (+1 ${pc(pk('oreX'))} of the time)` : ''}, gems ${pc(mineGemP() )} of the time, a richer seam ${pc(v / 250)}; plain rocks hide something ${pc(rockP())} of the time`;
    case 'alchemy': return `potions ${pc((30 + v * 0.7) * (1 + pk('potion')) / 30)} strength, tastes up to ${AL.tasteCap(v)} effects`;
    case 'enchant': return `gems set at ${pc(gemPower())} power, soul enchant +${Math.round(5 + v * 0.2 + pk('ench'))}${v >= 100 ? ', unlimited fusing' : v >= 75 ? ', can fuse 2 effects' : v >= 50 ? ', can combine gems' : ''}`;
    case 'sneak': return `crouched, seen at ${pc(clamp(0.95 - v / 130 - A('agi') / 500, 0.12, 1))} range, sneak attacks \u00d7${(1 + v / 100).toFixed(2)}`;
    case 'lock': return `Novice lock ${lockChance(1)}%, Master lock ${lockChance(5)}%, fences and black markets pay ${pc(1 + smuggleB())} for goods${v >= 25 ? '' : ', black markets open to you at 25'}, the watch finds stolen goods ${pc(Math.max(0.05, 1 - v / 110))} of the time; pickpocket about ${Math.round(clamp(20 + v * 0.6 + A('agi') * 0.2 + SV('sneak') * 0.15 + pk('pick'), 5, 95))}%, chest thefts noticed ${pc(1 - v / 300)}`;
    case 'speech': return `persuasion about ${Math.round(clamp(25 + v * 0.6 + A('prs') * 0.3 + pk('speech') - 40, 5, 95))}%, fines when caught ${pc(1 - v / 200)}, prices ${pc(D.price)} of list when buying`;
    case 'hunt': return `${pc((1 + v / 60))} trophies from beasts, tracks game from ${Math.round(trackRange())} m${v >= 25 ? ', can lock on to animals' : ', lock on to animals at 25'}`;
  }
  return SK.SKILL[k].desc;
}
// Weapon damage is fixed: no random roll. It is the weapon's base, raised by its metal (quality), smithing (+), any rare
// power, then your weapon skill, Strength (melee), perks, blessings and enchantments. Sneak attacks, criticals, power,
// weather and the foe's resistances still apply on top when they happen.
function dmgWhy(g) { const B = IT.wstat(g), W0 = IT.WEAPONS[g.base], base = W0.dmg * (IT.ARMS?.[g.kind]?.dmg ?? 1), pc = v => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`, out = [`base ${Math.round(base)}`];
  if (g.base !== 'fists') out.push(`${IT.TIERS[g.tier].name} ${pc(IT.TIERS[g.tier].mult - 1)}`); if (g.plus) out.push(`smithing ${pc(0.08 * g.plus)}`); const rf = IT.rareOf(g)?.fx.dmg; if (rf) out.push(`rare ${pc(rf)}`);
  out.push(`${SK.SKILL[B.skill]?.name || 'skill'} ${pc(0.5 + SV(B.skill) / 100 - 1)}`); if (!B.ranged) out.push(`Strength ${pc((0.75 + A('str') / 200) - 1)}`);
  const extra = (1 + pk('dmg_' + B.skill)) * (1 + (D.fx.dmgAll || 0) + buff('str') / 100) * (B.ranged ? 1 + bless('archeryDmg') : (1 + bless('melee')) * (g.base === 'mace' ? 1 + bless('blunt') : 1)) - 1; if (Math.abs(extra) > 0.005) out.push(`perks, blessings, enchantments ${pc(extra)}`);
  return out.join(', '); }
// Weapon mastery: every 25 points in the weapon's skill (25, 50, 75, 100) adds a bonus that suits the weapon in hand.
const MASTERY = {
  sword: { crit: 0.02, text: n => `+${2 * n}% critical chance` },
  axe: { dmg: 0.04, text: n => `+${4 * n}% damage` },
  mace: { stagger: 0.06, text: n => `${6 * n}% chance to stagger` },
  dagger: { sneak: 0.1, speed: 0.03, text: n => `sneak attacks +${10 * n}%, ${3 * n}% faster` },
  spear: { reach: 0.1, crit: 0.01, text: n => `+${(0.1 * n).toFixed(1)} m reach, +${n}% critical chance` },
  staff: { spell: 0.04, text: n => `spells +${4 * n}% stronger` },
  bow: { arrow: 0.05, speed: 0.03, text: n => `arrows ${5 * n}% faster, draw ${3 * n}% quicker` },
};
const mastN = g => g && MASTERY[g.base] ? Math.min(4, Math.floor(SV(IT.wstat(g).skill) / 25)) : 0;
const mast = (g, k) => (MASTERY[g?.base]?.[k] ?? 0) * mastN(g);
const mastText = g => { const M_ = MASTERY[g?.base]; if (!M_) return ''; const n = mastN(g), gr = IT.isTwoHanded(g) && !['staff', 'spear', 'bow'].includes(g.base) ? `, great weapon +${8 * n}% damage` : ''; return n ? `Mastery ${n}/4: ${M_.text(n)}${gr}` : `Mastery at ${SK.SKILL[IT.wstat(g).skill]?.name ?? 'skill'} 25: ${M_.text(1)}`; };
// Attack time: dagger and bow mastery, and Dual Wielding perks when you hold two weapons.
// A dual-wielded swing strikes with both weapons, so it takes 75% longer than a single swing; Dual Wielding perks shorten it.
const atkTime = g => IT.wstat(g).time * (1 - mast(g, 'speed')) * (offHand() && g.id === S.eq.weapon ? 1.75 * (1 - pk('dualSpeed')) : 1);
function weaponDamage(g) {
  const B = IT.wstat(g);
  let d = IT.weaponDmg(g) * (0.5 + SV(B.skill) / 100);
  if (!B.ranged) d *= (0.75 + A('str') / 200) * (1 + bless('melee'));
  if (g.base === 'bow') d *= 1 + bless('archeryDmg');
  if (g.base === 'mace') d *= 1 + bless('blunt');
  d *= 1 + pk('dmg_' + B.skill);
  d *= wmPow(g) * (1 + mast(g, 'dmg') + (IT.isTwoHanded(g) && g.base !== 'staff' && g.base !== 'spear' && g.base !== 'bow' ? 0.08 * mastN(g) : 0));
  if (g.base === 'fists') d += SV('brawl') * 0.15;
  return d * (1 + (D.fx.dmgAll || 0) + buff('str') / 100);
}
// Experience from battle: tougher foes give more, foes far below you give little. Points needed per level rise with level (SK.lvlNeed).
function killXp(e) { const c = C(); if (!c || c.lvl >= SK.MAX_LEVEL) return 0;
  let g = (e.def.xp || 20) / 100 * Math.max(0.25, Math.min(1.5, e.L / c.lvl)) * 0.5 * (e.def.boss ? 2 : 1) * (1 + pk('xpKill')) * (mark('light', 2) ? 1.1 : 1);
  g = Math.round(g * 100) / 100; if (g <= 0) return 0; c.lvlPts += g; S.stats ??= {}; S.stats.bxp = (S.stats.bxp || 0) + g; levelReady(); return g; }
function levelReady() { if (SK.canLevel(C()) && !levelNotified) { levelNotified = true; msg(TOUCH ? 'You can level up. Open the menu.' : 'You have learned enough to level up. Press L.', 'gold'); } }
const LEVEL_TITLES = ['Wanderer', 'Blooded', 'Sellsword', 'Veteran', 'Champion', 'Hero', 'Paragon', 'Legend', 'Mythborn', 'Demigod', 'Crown-Bearer'];
const lvlTitle = l => LEVEL_TITLES[Math.min(10, Math.floor(l / 10))];
function seeEnemy(e) { if (e.ally || e.def.peaceful) return; S.bseen ??= {}; const r = (S.bseen[e.key] ??= { k: 0, hp: 0 }); if (!r.hp) { msg(`New in your bestiary: ${e.def.name}`, 'skill'); } r.hp = Math.max(r.hp, e.mhp); }
// Blessings and gear that favour an element strengthen every source of that element: any spell, enchantment, gem or weapon power.
const elemB = t => elemBonus(t) + 0 * (t === 'fire' ? bless('fireDmg') + (D.fx.fireDmg || 0) : t === 'frost' ? bless('frostDmg') + (D.fx.frostDmg || 0) : t === 'shock' ? bless('stormDmg') + (D.fx.stormDmg || 0) : 0);
const ELEM_COL = { fire: 0xff7a20, flame: 0xffa030, ice: 0xd0f4ff, thunder: 0xe0e8ff, sun: 0xffd860, shadow: 0x4a2a70, magma: 0xff5010, water: 0x3a90e0, wind: 0xd8f0e8, moon: 0xd0dcff, void: 0x2a1040, frost: 0x9fe8ff, shock: 0xc0e0ff, holy: 0xffe890, dark: 0x6a40a0, earth: 0xa08860, wood: 0x7aaa40, metal: 0xd0d8e0 };
// ---------- elements ----------
// Six elements, each with its subcategories (a damage type each). God blessings and gear can raise a whole element or one subcategory.
// The base damage type of each element (fire, frost, shock, holy, dark, earth) is the element itself; the others are its subcategories.
const EFAM = { fire: 'fire', flame: 'fire', magma: 'fire', frost: 'frost', ice: 'frost', water: 'frost', shock: 'storm', thunder: 'storm', wind: 'storm', holy: 'light', sun: 'light', moon: 'light', dark: 'dark', shadow: 'dark', void: 'dark', earth: 'earth', wood: 'earth', metal: 'earth' };
const ESUB = { flame: 'Flame', magma: 'Magma', ice: 'Ice', water: 'Water', thunder: 'Thunder', wind: 'Wind', sun: 'Sun', moon: 'Moon', shadow: 'Shadow', void: 'Void', wood: 'Wood', metal: 'Metal' };
// Flame, Ice, Thunder, Sun, Shadow and Magma meet the same resistances as their base element unless a creature has its own; the rest stand alone.
const EBASE = { flame: 'fire', magma: 'fire', ice: 'frost', thunder: 'shock', sun: 'holy', shadow: 'dark' }, WXB = { ...EBASE, water: 'frost', wind: 'shock' };
const EFAMN = { fire: 'Fire', frost: 'Frost', storm: 'Lightning', light: 'Light', dark: 'Dark', earth: 'Earth' };
const EKEY = Object.keys(EFAMN), MASTER_PTS = 600;
const elemName = t => EFAM[t] ? (ESUB[t] ? `${EFAMN[EFAM[t]]} \u00b7 ${ESUB[t]}` : EFAMN[EFAM[t]]) : '';
const emPct = f => Math.min(1, ((S.emx ??= {})[f] || 0) / MASTER_PTS);
function elemBonus(t) { const f = EFAM[t]; if (!f) return 0; const sk = ESUB[t] ? ESUB[t].toLowerCase() + 'Dmg' : null, fk = f + 'Dmg';
  return bless(fk) + (D.fx[fk] || 0) + (sk ? bless(sk) + (D.fx[sk] || 0) : 0) + 0.1 * emPct(f); }
// Bosses of each element: elder beasts and the story's great foes by name, any other boss by what it resists.
const BOSS_EL = { zmey: ['fire'], vritra: ['fire', 'storm'], jotun: ['frost'], hydra: ['frost'], orochi: ['storm', 'frost'], sphinx: ['light'], apeth: ['light', 'dark'], garm: ['dark'], fomorian: ['dark'], warden: ['dark'], cipactli: ['earth'] };
const FAM_DT = { fire: ['fire', 'flame', 'magma'], frost: ['frost', 'ice', 'water'], storm: ['shock', 'thunder', 'wind'], light: ['holy', 'sun', 'moon'], dark: ['dark', 'shadow', 'void'], earth: ['earth', 'wood', 'metal'] };
function bossFams(e) { const out = new Set(BOSS_EL[e.key] || []); const r = ENEMIES[e.key]?.resist || {}; for (const f of EKEY) if (FAM_DT[f].some(t => (r[t] ?? 1) < 1)) out.add(f); return [...out]; }
function noteBoss(e) { if (!(e.def.boss || e.elder || e.dunBoss || e.boss)) return; S.bossEl ??= {}; for (const f of bossFams(e)) if (!S.bossEl[f]) { S.bossEl[f] = e.def.name; if (emPct(f) >= 1) msg(`You have bested a great foe of ${EFAMN[f]}. Its primordial spell is yours.`, 'gold'); } }
function primOK(f) { return emPct(f) >= 1 && !!S.bossEl?.[f]; }
function gainMastery(dtype, n) { const f = EFAM[dtype]; if (!f) return; S.emx ??= {}; const was = emPct(f); S.emx[f] = Math.min(MASTER_PTS, (S.emx[f] || 0) + n);
  if (was < 1 && emPct(f) >= 1) msg(`You have mastered ${EFAMN[f]}. ${S.bossEl?.[f] ? 'Its primordial spell is yours.' : `Defeat a great foe of ${EFAMN[f]} to earn its primordial spell.`}`, 'gold'); }
function hitEnemy(e, dmg, dtype, kind, opts = {}) {
  if (e.hen) henHit(e);
  if (henify(e, kind)) return;
  seeEnemy(e); if (e.def.human && !(P.disgBlown > 0)) blowDisguise(e.mesh.position);
  if (e.dead) return;
  const def = e.def, g = opts.g ?? W_(), rr = IT.rareOf(g), ak = IT.ARMS[g.kind], r = ak?.fx ? { fx: { ...ak.fx, ...(rr?.fx || {}) } } : rr, fx_ = D.fx;
  let mult = (dtype === 'void' ? Math.max(1, def.resist?.void ?? 1) : def.resist?.[dtype] ?? def.resist?.[EBASE[dtype]] ?? 1) * (1 + elemB(dtype));
  if (def.undead) mult *= 1 + bless('undead') + (kind === 'melee' || kind === 'arrow' ? (r?.fx.undead ?? 0) + (IT.TIERS[g.tier].undead ?? 0) : 0);
  if (def.beast) mult *= 1 + bless('beastDmg') + (SV('hunt') >= 25 && kind !== 'ally' ? SV('hunt') / 400 : 0); // Hunting: you know where to strike if (def.spirit) mult *= 1 + bless('spiritDmg');
  if (e.frailT > 0) mult *= 1 + e.frail;
  if (kind === 'ally') { mult *= allyDmgK(); train('leadership', 0.12); }
  mult *= wxMul(WXB[dtype] ?? dtype);
  if (e.elder) mult = Math.max(mult, 0.5); // nothing is immune to you, it only takes longer
  if (kind !== 'melee' && kind !== 'arrow') mult *= 1 + 0.028 * Math.max(0, C().lvl - 18);
  let total = dmg * mult, note = '';
  if ((kind === 'melee' || kind === 'arrow') && Math.random() < D.crit + mast(g, 'crit')) { total *= 1.6; note = 'Critical! '; }
  const above = kind === 'melee' && !P.ground && P.pos.y > e.mesh.position.y + 1.2 && e.state !== 'chase'; // Assassination: death from above
  if ((kind === 'melee' || kind === 'arrow') && ((P.crouch && e.state === 'idle') || above || (P.ambushT > 0 && e.state !== 'chase'))) { const sm = +((g.base === 'dagger' ? 3 : g.base === 'bow' ? 2.5 : 2) * (1 + SV('sneak') / 100) * (1 + SV(IT.wstat(g).skill) / 100) * (1 + pk('sneakDmg')) * (1 + mast(g, 'sneak')) * (1 + SV('assassin') / 200 + pk('assDmg')) * (above ? 1.5 : 1)).toFixed(1); total *= sm; note += `${above ? 'Death from above' : 'Sneak attack'} \u00d7${sm}! `; train('sneak', 2); train('assassin', 1.5);
    if (kind === 'melee' && !def.boss && !e.elder && !e.rival && !e.arena && !e.arenaFoe && e.L <= C().lvl + 2 + SV('assassin') / 20 && Math.random() < Math.min(0.75, SV('assassin') / 150 + pk('takedown') + (above ? 0.1 : 0))) { total = Math.max(total, e.hp + 1); e.silentKO = 1; note += 'Silent takedown! '; train('assassin', 3); } }
  if (kind === 'melee' || kind === 'arrow') {
    useWeapon(g);
    const en = S.ench[g.id]; if (en) total += en.amt * IT.magicMult(g) * (def.resist?.[en.type] ?? 1) * (1 + elemB(en.type));
    if (mast(g, 'stagger') && Math.random() < mast(g, 'stagger')) e.stun = Math.max(e.stun || 0, 0.5);
    if (g.gem) for (const k of g.gem.kinds) { const ef = IT.gemEffect(k, g.gem.r, (g.gem.pw ?? 1) * IT.magicMult(g)); if (!ef.dmg) continue; let a = ef.amt * (def.resist?.[ef.dmg] ?? 1) * (1 + elemB(ef.dmg));
      if (ef.dmg === 'frost') e.slow = Math.max(e.slow || 0, 2); if (ef.dmg === 'poison') { e.poison = Math.max(e.poison || 0, ef.amt * 0.15); e.poisonT = 4; }
      if (ef.dmg === 'drain') P.hp = Math.min(D.mhp, P.hp + a * 0.25); total += a; }
    for (const el of ['fire', 'frost', 'shock']) if (r?.fx[el]) total += r.fx[el] * (def.resist?.[el] ?? 1) * (1 + elemB(el));
    if (r?.fx.poison) { e.poison = r.fx.poison; e.poisonT = 4; }
    if (en?.type === 'frost' || r?.fx.frost) e.slow = 2;
    if (r?.fx.drain) P.hp = Math.min(D.mhp, P.hp + total * r.fx.drain);
    if (r?.fx.stagger) e.stun = 0.6;
    if (g.base === 'fists' && Math.random() < SV('brawl') / 400) { e.stun = Math.max(e.stun || 0, 0.8); }
    if ((fx_.fearHit || 0) > Math.random()) e.fear = 4;
    if (S.coat) { applyPoison(e, S.coat.fx); if (--S.coat.hits <= 0) { msg(`The ${S.coat.name.toLowerCase()} on your weapon is spent.`); S.coat = null; } }
  }
  if (dtype === 'fire' || dtype === 'magma' || dtype === 'flame' || dtype === 'sun') e.burnT = 5;
  if (opts.burn && (def.resist?.fire ?? 1) > 0) { e.burnD = Math.max(e.burnT > 0 ? e.burnD || 0 : 0, opts.burn * (def.resist?.flame ?? def.resist?.fire ?? 1)); e.burnT = 6; }
  if (opts.fright && !def.boss && !e.elder && Math.random() < opts.fright && e.L <= C().lvl + 4) e.fear = Math.max(e.fear || 0, 3);
  if (opts.mend) P.hp = Math.min(D.mhp, P.hp + total * opts.mend);
  if (opts.chain) { let nb = null, nd = 7; for (const o of enemies) { if (o === e || o.dead || !o.hostile || !o.mesh.visible) continue; const d_ = o.mesh.position.distanceTo(e.mesh.position); if (d_ < nd) { nd = d_; nb = o; } } if (nb) { beam(e.mesh.position.clone().setY(e.mesh.position.y + e.cy), nb.mesh.position.clone().setY(nb.mesh.position.y + nb.cy), 0xd8e8ff); hitEnemy(nb, dmg * opts.chain, dtype, kind); } }
  if (opts.slow) e.slow = opts.slow;
  if (opts.stun) e.stun = Math.max(e.stun || 0, opts.stun * (def.boss ? 0.4 : 1));
  if (opts.root) { e.stun = Math.max(e.stun || 0, opts.root * (def.boss ? 0.4 : 1)); e.slow = Math.max(e.slow || 0, opts.root + 2); }
  if (opts.push && !def.boss && !e.elder) { const v = e.mesh.position.clone().sub(P.pos).setY(0); if (v.lengthSq() > 0.01) e.mesh.position.addScaledVector(v.normalize(), opts.push / (e.rad > 1.2 ? 2.5 : 1)); }
  if (opts.mana) P.mp = Math.min(D.mmp, P.mp + total * opts.mana);
  if (kind === 'spell' && EFAM[dtype]) gainMastery(dtype, e.hp - total <= 0 ? 4 : 1);
  if (opts.unravel) { e.frail = Math.max(e.frailT > 0 ? e.frail || 0 : 0, opts.unravel); e.frailT = 6; }
  if (note) msg(note.trim());
  if (e.bandCalm && kind !== 'ally' && kind !== 'wx' && kind !== 'guard') bandAnger(e); e.hp -= total; e.hitT = 0.15; e.hostile = true; if (e.state !== 'chase' && (kind !== 'guard' || e.mesh.position.distanceTo(P.pos) < 30)) e.state = 'chase'; // a guard's blow doesn't send a far-off beast after you
  if (!(e.silentKO && e.hp <= 0)) rally(e); noteWound(e);
  if (e.def.prey && !e.def.fights && e.hp > 0) { e.hostile = false; e.state = 'idle'; e.fear = 7; } targetE = e; targetT = 6; SND.fx(kind === 'spell' ? 'flesh' : !e.def.beast && !SND.creatureKind(e.def) && Math.random() < 0.6 ? 'metal' : 'flesh', e.mesh.position, kind === 'arrow' ? 0.6 : 0.85); if (e.hp > 0) enemySound(e, 'hurt'); P.combatT = 8;
  burst(e.mesh.position.clone().setY(e.mesh.position.y + e.cy), ELEM_COL[dtype] ?? 0xff3020, 0.8);
  if (kind === 'melee') { const v = e.mesh.position.clone().sub(P.pos).setY(0).normalize().multiplyScalar(def.boss || e.rad > 1.2 ? 0.15 : 0.6); e.mesh.position.add(v); }
  if (e.hp <= 0) kill(e);
}
function applyPoison(e, list) {
  for (const f of list) { if (f.e === 'venom') { e.poison = f.mag; e.poisonT = f.dur; } else if (f.e === 'paralyze') e.stun = Math.max(e.stun || 0, f.mag); else if (f.e === 'slow') e.slow = f.dur; else if (f.e === 'frailty') { e.frail = f.mag / 100; e.frailT = f.dur; } }
  train('alchemy', 0.3);
}
function kill(e) {
  e.dead = true; e.deathT = 0; e.state = 'dead'; if (!e.ally) noteBoss(e); if (!e.ally) { seeEnemy(e); if (S.bseen?.[e.key]) S.bseen[e.key].k++; S.stats ??= {}; S.stats.kills = (S.stats.kills || 0) + 1; if (e.def.boss || e.bonusL) S.stats.named = (S.stats.named || 0) + 1; }
  { const kx = !e.ally && !e.def.peaceful ? killXp(e) : 0; msg(`${e.def.name} (level ${e.L}) slain.${kx ? `  +${(kx / SK.lvlNeed(C().lvl) * 100).toFixed(1)}% toward level ${C().lvl + 1}` : ''}`); }
  const loot = IT.rollLoot(e.key, e.L, Math.random, D.luck, C().lvl); if (loot.gold) loot.gold = Math.round(loot.gold * (1 + pk('gold')));
  if (!e.ally && !e.def.peaceful && Math.random() < (e.def.boss || e.bonusL ? 0.5 : e.L >= 4 ? 0.035 : 0.01) * (1 + D.luck / 200)) { const gk = IT.randomGemKey(e.L + (e.def.boss ? 8 : 0)); loot.mats[gk] = (loot.mats[gk] || 0) + 1; loot.rank = Math.max(loot.rank, IT.rankOfMat(gk)); }
  if (e.key !== 'coatl' && (bless('shards') || P.sightT > 0)) { loot.mats.soul = (loot.mats.soul || 0) + (bless('shards') ? 1 : 0) + (P.sightT > 0 ? 1 : 0); loot.rank = Math.max(loot.rank, 1); }
  if (rivalBeaten(e)) { const m = e.mesh; setTimeout(() => { m.visible = false; }, 2500); } else if (!capFighter(e)) enemySound(e, 'die'); noteWound(e); compKill(e); if (e.watch) addCrime(e.watch, 200, 'killing a watchman'); if (e.elder) elderSpoils(e, loot);
  if (e.quarry) huntDone(e);
  const c = { e, pos: e.mesh.position, loot, crown: e.key === 'warden' && !S.Q.boss, beast: !!e.def.beast, harvested: false }; if (c.crown) loot.rank = 4;
  corpses.push(c); setGlow(c);
  if (loot.rank >= 3) msg(`The ${e.def.name} glows ${loot.rank === 4 ? 'gold' : 'red'}: ${IT.RANKS[loot.rank].name.toLowerCase()} loot!`, 'gold');
  TQkill(e.key, e);
  if (e.key === 'fenwolf' && S.Q.stage === 1 && S.Q.kills < 4) { S.Q.kills++; if (S.Q.kills === 4) msg('Enough of the pack has fallen. Return to Elder Maren.', 'gold'); }
  if (e.key === 'warden') { S.Q.boss = true; msg('The Hollow Warden crumbles. Its crown lies in the dust.', 'gold'); }
  godProgress(e.key, null);
  e.respawnT = e.def.boss ? 1e9 : 150;
}
// Corpses glow in the colour of their best loot: grey, green, blue, red or gold.
const glowGeo = { beam: new THREE.CylinderGeometry(0.12, 0.35, 7, 10, 1, true), ring: new THREE.RingGeometry(0.6, 1.4, 32) };
glowGeo.beam.translate(0, 3.5, 0); glowGeo.ring.rotateX(-Math.PI / 2);
const glowMats = IT.RANKS.map(r => [new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })]);
const hasLoot = c => c.crown || c.loot.gold > 0 || c.loot.gear.length > 0 || Object.keys(c.loot.mats).length > 0;
function setGlow(c) {
  if (c.glow) { scene.remove(c.glow); c.glow = null; }
  if (!hasLoot(c) || c.loot.rank < 0) return;
  const r = c.loot.rank, g = new THREE.Group(), beam = new THREE.Mesh(glowGeo.beam, glowMats[r][0]), ring = new THREE.Mesh(glowGeo.ring, glowMats[r][1]);
  beam.scale.setScalar(0.6 + r * 0.2); ring.position.y = 0.08; g.add(beam, ring); g.position.set(c.pos.x, H(c.pos.x, c.pos.z), c.pos.z); g.renderOrder = 5; scene.add(g); c.glow = g;
}
const rankSpan = (r, t) => (r >= 2 ? `${t} [${IT.RANKS[r].name}]` : t);
// Auto-loot (Options, on by default): loot from foes you slay nearby comes straight to you; with auto-skin on, beasts are skinned too.
// Tracking (Hunting 10+): footprints on the ground toward your bounty quarry, a wounded beast (a blood trail), a rare beast,
// or (Hunting 40+) a camp or lair you have not found yet.
let printT = 0, prints = null, trackTgt = null;
function trackPrints(dt) {
  if ((printT -= dt) > 0) return; printT = 0.5;
  if (!prints) { const g = new THREE.PlaneGeometry(0.2, 0.36); g.rotateX(-Math.PI / 2); prints = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x2a2016, transparent: true, opacity: 0.6, depthWrite: false })); m.visible = false; m.renderOrder = 2; scene.add(m); prints.push(m); } }
  const hv = SV('hunt'), R = trackRange() * 1.5; let best = null, bd = R, blood = false;
  if (C() && !dun && !P.dead && hv >= 10 && OPT.tracks !== false) {
    for (const e of enemies) { if (e.dead || !e.mesh.visible || e.ally || e.state === 'chase') continue; const wild = e.def.wild || e.def.beast; if (!(e.quarry || (wild && e.hp < e.mhp * 0.9) || (wild && (e.def.boss || e.bonusL)))) continue;
      const d = e.mesh.position.distanceTo(P.pos); if (d > 6 && d < bd * (e.quarry ? 2 : 1)) { bd = d; best = e.mesh.position; blood = !e.quarry && e.hp < e.mhp * 0.9; } }
    if (!best && S.hunt && !S.hunt.spawned) { const d = Math.hypot(S.hunt.x - P.pos.x, S.hunt.z - P.pos.z); if (d < R * 3) best = new THREE.Vector3(S.hunt.x, 0, S.hunt.z); }
    if (!best && hv >= 40) for (const p of W.POIS) { if ((p.kind !== 'camp' && p.kind !== 'lair') || S.found?.[p.id]) continue; const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d > 30 && d < bd) { bd = d; best = new THREE.Vector3(p.x, 0, p.z); } } }
  trackTgt = best; const col = blood ? 0x6a0a08 : 0x2a2016;
  if (!best) { for (const m of prints) m.visible = false; return; }
  const dx = best.x - P.pos.x, dz = best.z - P.pos.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, yaw = Math.atan2(ux, uz);
  for (let i = 0; i < prints.length; i++) { const m = prints[i], s = 3 + i * 2.2, side = i % 2 ? 0.2 : -0.2; if (s > d - 2) { m.visible = false; continue; }
    const x = P.pos.x + ux * s - uz * side, z = P.pos.z + uz * s + ux * side; m.position.set(x, H(x, z) + 0.04, z); m.rotation.y = yaw; m.material.color.setHex(col); m.material.opacity = 0.6 * (1 - i / prints.length * 0.6); m.visible = true; } }
function autoLoot(dt) {
  if (OPT.autoLoot === false || !C() || P.dead || uiOpen) return; autoLootT -= dt; if (autoLootT > 0) return; autoLootT = 0.5;
  for (const c of corpses) { if (c.done || c.raised || c.crown || !c.e?.dead || (c.deathAge = (c.deathAge || 0) + 0.5) < 1.2) continue;
    if (c.pos.distanceTo(P.pos) > AUTO_REACH) continue; if (hasLoot(c)) lootCorpse(c, true);
    if (OPT.autoSkin !== false && c.beast && !c.harvested && !c.done) harvest(c, true); } } // auto-skinning: Hunting skill, blessings and perks apply, and it trains Hunting
const AUTO_REACH = 12;
function lootCorpse(c, auto = false) {
  const got = [], L = c.loot;
  if (L.gold) { S.gold += L.gold; got.push(`${L.gold} gold`); }
  for (const [k, n] of Object.entries(L.mats)) { addMat(k, n); got.push(rankSpan(IT.rankOfMat(k), `${n} ${IT.MATS[k]?.name ?? ingName(k)}`)); }
  for (const g of L.gear) { S.gear.push(g); got.push(rankSpan(IT.rankOfGear(g), IT.gearName(g))); }
  if (c.crown) { S.Q.crown = true; got.push('the Hollow Crown [Mythical]'); msg('A voice like grinding stone whispers your name.', 'gold'); }
  const best = L.rank; c.loot = { mats: {}, gear: [], gold: 0, rank: -1 }; c.crown = false; setGlow(c);
  msg(got.length ? `${auto ? 'Scavenged' : 'Found'}: ${got.join(', ')}.` : 'Nothing of value.', best >= 2 ? 'gold' : ''); sfx(best >= 3 ? 'level' : 'pick');
  if (!c.beast || c.harvested) c.done = true;
}
// Hunting lets you read the land: game shows on the compass this far off (and signs of territory glow).
const trackRange = () => 25 + SV('hunt') * 1.6 + pk('trophies') * 40;
function harvest(c, auto = false) {
  const mult = (1 + SV('hunt') / 60) * (bless('trophies') || 1) * (1 + pk('trophies')), got = [];
  for (const [m, a, b] of (IT.LOOT[c.e.key]?.common || [])) if (['pelt', 'fang', 'horn', 'feather', 'scale', 'silk', 'venom', 'meat'].includes(m)) { const n = Math.max(1, Math.round(((a + b) / 2) * mult * 0.6)); addMat(m, n); got.push(`${n} ${IT.MATS[m].name}`); }
  if (c.e.def.wild && Math.random() < 0.05 + SV('hunt') / 180 + (c.e.quarry ? 0.5 : 0)) { addMat('prime', 1); got.push('a prime pelt'); }
  c.harvested = true; train('hunt', 3); msg(`${auto ? 'Skinned' : 'Harvested'} ${got.join(', ') || 'little'}.`); if (!hasLoot(c)) c.done = true;
}

// ---------- combat: enemies hurt the player ----------
function hurtPlayer(n, dtype, src, kind = 'melee') {
  if (P.dead || !playing) return; if (src?.sab) n *= src.sab;
  if (src?.elder) n = Math.min(n, D.mhp * 0.3);
  if (kind !== 'fall') { const wm = wxMul(dtype); n *= wm > 1 ? 1 + (wm - 1) * (1 - Math.min(0.8, SV('survival') / 125)) : wm; } // an elder hits hard but never kills from full in one blow
  if (P.dodgeT > 0 && kind !== 'dot') { train('evasion', 1.5); return; }
  const fx_ = D.fx;
  if (P.blocking && kind === 'melee' && src) { const toSrc = src.mesh.position.clone().sub(P.pos).setY(0).normalize(); if (toSrc.dot(fwdV()) > 0.3) {
    const shield = !!S.eq.shield && W_().base !== 'bow', red = Math.min(0.92, (shield ? 0.35 : 0.22) + SV('block') * 0.005 + bless('block') + pk('block') + (shield ? (fx_.block || 0) : 0)); n *= 1 - red; P.sp = Math.max(0, P.sp - 6); train('block', 1.2); sfx('block'); if (fx_.stoneBlock && shield) src.stun = fx_.stoneBlock; } }
  if (['slash', 'blunt', 'pierce', 'hand'].includes(dtype) && kind !== 'dot') { const gs = gearStats(), rating0 = gs.armor * (0.5 + (SV('heavy') * gs.heavyK + SV('light') * (1 - gs.heavyK)) / 100) + buff('bone'), rating = rating0 * (1 + pk('armorPct')); if (rating > 0) { n *= 1 - rating / (rating + 60); if (gs.armor > 0) train(gs.heavyK >= 0.5 ? 'heavy' : 'light', 0.6); } n *= fx_.resist?.[dtype] ?? 1;
    if (src && fx_.petrifyHit && Math.random() < fx_.petrifyHit) { src.stun = 2; msg(`The ${src.def.name} turns to stone for a moment.`); } }
  const res = k => clamp((fx_[k] || 0) + buff(k === 'fireRes' ? 'rfire' : k === 'frostRes' ? 'rfrost' : 'rshock') / 100, 0, 0.85);
  if (dtype === 'fire') n *= (1 - bless('fireRes')) * (1 - res('fireRes')); if (dtype === 'frost') n *= 1 - res('frostRes'); if (dtype === 'shock') n *= 1 - res('shockRes');
  if (P.ward > 0 && kind !== 'dot') { const a = Math.min(P.ward, n); P.ward -= a; n -= a; train('ward', 0.5); }
  P.hp -= n; P.combatT = 8;
  if (kind !== 'dot') { shake = 0.25; sfx('hurt'); const d = $('dmg'); d.style.opacity = 0.8; setTimeout(() => (d.style.opacity = 0), 120); }
  if (P.hp <= 0 && dun?.arena) { P.hp = Math.max(1, D.mhp * 0.2); msg('You fall to one knee and raise a hand. The crowd jeers; the bout is lost. No reward.', 'gold'); exitDungeon(); return; }
  if (P.hp > 0 && P.hp < D.mhp * 0.3 && kind !== 'dot') train('survival', 0.4);
  if (P.hp <= 0 && !(elapsed - (P.lastStandAt ?? -1e9) < 90) && Math.random() < lastStandP()) { P.lastStandAt = elapsed; P.hp = Math.max(1, D.mhp * pk('lastHeal')); train('survival', 6); msg('You should be dead. You are not. (Survival)', 'gold'); burst(P.pos.clone().setY(P.pos.y + 1), 0xffe0a0, 1.2); return; }
  if (P.hp <= 0) { P.hp = 0; P.dead = true; SND.voice('die', youVoice()); document.exitPointerLock?.(); $('death').hidden = false; }
}

// ---------- update ----------
const tmp = new THREE.Vector3();
let lastGrass = new THREE.Vector2(1e9, 1e9), envClock = 0, elapsed = 0, shake = 0, targetE = null, targetT = 0;
function updatePlayer(dt) {
  if (P.scd) for (const k in P.scd) { P.scd[k] -= dt; if (P.scd[k] <= 0) delete P.scd[k]; }
  if (TOUCH) { cdUiT -= dt; if (cdUiT <= 0) { cdUiT = 0.25; quickLabels(); } }
  D = derived(); const f = fwdV(), r = rightV();
  if (keys.ArrowLeft) S.yaw += 2 * dt; if (keys.ArrowRight) S.yaw -= 2 * dt;
  autoLoot(dt); trackPrints(dt); questPacks(dt);
  if ((touchLook.x || touchLook.y) && !uiOpen) look(touchLook.x * Math.abs(touchLook.x) * 900 * dt, touchLook.y * Math.abs(touchLook.y) * 600 * dt); // right touch stick
  const mz = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + touchMove.y + padMove.y, -1, 1), mx = clamp((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + touchMove.x + padMove.x, -1, 1);
  const moving = Math.abs(mz) + Math.abs(mx) > 0.1, run = (keys.ShiftLeft || keys.PadRun || sprintOn) && moving && P.sp > 1 && !P.crouch && !P.blocking;
  P.sprIdle = moving ? 0 : (P.sprIdle || 0) + dt; if (sprintOn && (P.sprIdle > 2 || P.sp <= 1 || P.crouch)) ACT.sprint(); P.sprinting = run;
  const inWater = H(P.pos.x, P.pos.z) < WATER - 1.1;
  const speed = D.speed * (run ? D.run : 1) * (mz < 0 ? 0.7 : 1) * (inWater ? 0.55 : 1) * (P.crouch ? 0.55 : 1) * (P.blocking ? 0.6 : 1) * (P.slow > 0 ? 0.35 : 1);
  if (run) { P.sp = Math.max(0, P.sp - 14 * (1 - SV('athletics') / 250) * dt); P.runDist += speed * dt; if (P.runDist > 30) { P.runDist = 0; train('athletics', 1); } } else if (P.atkT <= 0) P.sp = Math.min(D.msp, P.sp + D.sregen * (wxNow().stam ?? 1) * dt);
  P.mp = Math.min(D.mmp, P.mp + D.mregen * dt);
  P.hp = Math.min(D.mhp, P.hp + (0.4 + bless('regen') * (P.combatT > 0 ? 1 : 0.3) + (D.fx.regen || 0) + buff('regen')) * dt);
  for (let i = P.buffs.length - 1; i >= 0; i--) { const b = P.buffs[i]; b.t -= dt; if (b.t <= 0) { P.buffs.splice(i, 1); if (b.label) msg(`${b.label} fades.`); } }
  if (P.poisonT > 0) { P.poisonT -= dt * (1 + pk('poisonFast') + SV('survival') / 200); if (Math.random() < dt * 0.3) train('survival', 0.3); hurtPlayer(P.poison * dt, 'hand', null, 'dot'); }
  if (P.slow > 0) P.slow -= dt; if (P.hideT > 0) P.hideT -= dt; if (P.ambushT > 0) P.ambushT -= dt; if (P.sightT > 0) P.sightT -= dt; if (P.combatT > 0) P.combatT -= dt;
  if (P.wardT > 0) { P.wardT -= dt; if (P.wardT <= 0) P.ward = 0; }
  if (P.dodgeT > 0) { P.dodgeT -= dt; P.pos.addScaledVector(P.dodgeDir, 11 * dt); }
  if (P.knockT > 0) { P.knockT -= dt; P.pos.addScaledVector(P.knockV, dt); }
  else if (moving) {
    tmp.set(0, 0, 0).addScaledVector(f, mz).addScaledVector(r, mx); if (tmp.length() > 1) tmp.normalize(); tmp.multiplyScalar(speed * dt);
    const nx = P.pos.x + tmp.x, nz = P.pos.z + tmp.z, n = E.normalAt(H, nx, nz);
    if (n.y > 0.62 || H(nx, nz) < H(P.pos.x, P.pos.z)) { P.pos.x = nx; P.pos.z = nz; }
    else if (n.y > 0.42 && P.sp > 2 && !dun) { P.pos.x = P.pos.x + tmp.x * 0.45; P.pos.z = P.pos.z + tmp.z * 0.45; P.sp -= 12 * dt; P.scrambleT = 0.3; } // scramble up a steep bank (stamina)
  }
  W.collide(P.pos, 0.4);
  if (!dun) { P.pos.x = clamp(P.pos.x, -W.HALF_W + 60, W.HALF_W - 60); P.pos.z = clamp(P.pos.z, -W.HALF_W + 60, W.HALF_W - 60); }
  const gh = Math.max(H(P.pos.x, P.pos.z), inWater ? WATER - 1.3 : -1e9);
  P.vy -= 22 * dt; P.pos.y += P.vy * dt;
  if (P.pos.y <= gh && !P.ground && P.vy < -4) wasAir = true;
  if (P.pos.y <= gh) { if (P.vy < -14) { const fd = (-P.vy - 14) * 4 * (gearById(S.eq?.boots)?.icarus ? 1.6 : 1) * Math.max(0, 1 - SV('athletics') / 100) * (1 - pk('fallRes')) * (1 - SV('survival') / 400); if (fd > 0.5) hurtPlayer(fd, 'blunt', null, 'fall'); } P.pos.y = gh; P.vy = 0; P.ground = true; }
  updateSound(dt, moving, inWater, speed);
  const g = W_(), B = IT.wstat(g);
  if (P.atkT > 0) {
    P.atkT -= dt;
    const dur = P.atkDur || B.time;
    if (!B.ranged && g.base !== 'staff' && !P.swingHit && P.atkT < dur * 0.6) {
      P.swingHit = true; let hit = false;
      for (const e of enemies) { if (e.dead || !e.mesh.visible) continue; tmp.copy(e.mesh.position).sub(P.pos); tmp.y = 0; const d = tmp.length();
        if (d < B.reach + mast(g, 'reach') + e.rad * 0.6 && tmp.normalize().dot(f) > 0.35) { hitEnemy(e, weaponDamage(g) * mainDualMult(), B.dtype, 'melee'); hit = true;
          const og = offHand(); if (og && !e.dead) { hitEnemy(e, weaponDamage(og) * offMult(), IT.wstat(og).dtype, 'melee', { g: og }); } } }
      if (hit) { train(B.skill, 1); if (offHand()) train('blunt', 0.8); }
    }
  }
  if (P.castT > 0) P.castT -= dt;
  // Sneak rises while you stay crouched and unnoticed near foes: faster the closer you are and the more of them there are.
  if (P.disgBlown > 0) P.disgBlown -= dt;
  if (P.crouch) { let w = 0; for (const e of enemies) if (!e.dead && e.state === 'idle' && e.hostile && e.mesh.visible) { const d = e.mesh.position.distanceTo(P.pos), R = e.def.aggro * 1.4; if (d < R) w += 0.3 + 0.7 * (1 - d / R); } if (w > 0) train('sneak', dt * 0.3 * Math.min(4, w)); }
  const wm = fpGroup.userData.w; if (wm) { const U = fpGroup.userData, bp = U.base, br = U.rot;
    // a swing that winds up, cuts through and settles back; everything else eases
    const q = P.atkT > 0 ? 1 - P.atkT / (P.atkDur || B.time) : 0, wind = q < 0.3 ? q / 0.3 : 1, cut = q < 0.3 ? 0 : Math.min(1, (q - 0.3) / 0.35), back = q > 0.65 ? (q - 0.65) / 0.35 : 0, sm = x => x * x * (3 - 2 * x);
    const s = P.atkT > 0 ? sm(wind) * (1 - sm(back)) : 0, sw = P.atkT > 0 ? sm(cut) * (1 - sm(back)) : 0;
    U.bl = (U.bl ?? 0) + ((P.blocking ? 1 : 0) - (U.bl ?? 0)) * Math.min(1, dt * 12); U.mv = (U.mv ?? 0) + ((P.ground ? Math.min(1, Math.hypot(P.vel?.x || 0, P.vel?.z || 0) / 3 + (keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD || Math.abs(touchMove.x) + Math.abs(touchMove.y) + Math.abs(padMove.x) + Math.abs(padMove.y) > 0.2 ? 1 : 0)) : 0) - (U.mv ?? 0)) * Math.min(1, dt * 6);
    const bobX = Math.sin(elapsed * 4.5) * 0.012 * U.mv + Math.sin(elapsed * 1.3) * 0.003, bobY = -Math.abs(Math.cos(elapsed * 4.5)) * 0.014 * U.mv + Math.sin(elapsed * 1.9) * 0.003, b = U.bl;
    if (g.base === 'bow') { wm.position.set(bp.x + bobX, bp.y + bobY, bp.z); if (wm.userData.pose) { const q2 = P.atkT > 0 ? 1 - P.atkT / B.time : 1, rel = q2 < 0.12, back2 = q2 < 0.45 ? 0 : sm(Math.min(1, (q2 - 0.45) / 0.55));
      wm.userData.pose(rel ? 0.95 * (1 - q2 / 0.12) : back2 * 0.25, !(q2 < 0.45)); wm.rotation.set(br.x + (rel ? 0.05 * (1 - q2 / 0.12) : 0), br.y, br.z); } }
    else if (g.base === 'spear') wm.position.set(bp.x + bobX, bp.y + bobY, bp.z + s * 0.15 - sw * 0.75);
    else if (g.base === 'staff') { wm.rotation.set(br.x + s * 0.5 - sw * 1.3 + b * 0.2, br.y + sw * 0.6 + b * 0.6, br.z - sw * 0.4 + b * 0.9); wm.position.set(bp.x + bobX - sw * 0.2 - b * 0.1, bp.y + bobY + s * 0.08 + b * 0.12, bp.z - sw * 0.2); }
    else { wm.rotation.set(br.x + s * 0.9 - sw * 2.4 + b * 0.3, br.y + sw * 0.9 + b * 0.75, br.z - s * 0.2 - sw * 0.5 + b * 1.1); wm.position.set(bp.x + bobX + s * 0.06 - sw * 0.3 - b * 0.12, bp.y + bobY + s * 0.12 - sw * 0.08 + b * 0.15, bp.z + s * 0.05); }
    const om = U.off; if (om) { const ob = U.obase, orr = U.orot, q2 = P.atkT > 0 ? Math.max(0, 1 - P.atkT / (P.atkDur || B.time) - 0.18) / 0.82 : 0, w2 = q2 < 0.3 ? q2 / 0.3 : 1, c2 = q2 < 0.3 ? 0 : Math.min(1, (q2 - 0.3) / 0.35), k2 = q2 > 0.65 ? (q2 - 0.65) / 0.35 : 0;
      const s2 = P.atkT > 0 ? sm(w2) * (1 - sm(k2)) : 0, sw2 = P.atkT > 0 ? sm(c2) * (1 - sm(k2)) : 0;
      om.rotation.set(orr.x + s2 * 0.9 - sw2 * 2.4 + b * 0.3, orr.y - sw2 * 0.9 - b * 0.75, orr.z + s2 * 0.2 + sw2 * 0.5 - b * 1.1); om.position.set(ob.x + bobX - s2 * 0.06 + sw2 * 0.3 + b * 0.12, ob.y + bobY + s2 * 0.12 - sw2 * 0.08 + b * 0.15, ob.z + s2 * 0.05); }
    const shm = U.sh; if (shm) { const sb = U.sh ? b : 0; shm.position.set(-0.5 + sb * 0.28 + bobX, -0.5 + sb * 0.2 + bobY, -0.8 + sb * 0.2); } }
  fpGroup.visible = !S.third;
  return moving ? (run ? 1.6 : 1) : 0;
}
// Where a creature's eyes sit decides how wide it sees (def.fov, half-angle): straight ahead counts in full, the edge of sight at half, behind it only hearing.
function viewAngle(m) { const dx = P.pos.x - m.position.x, dz = P.pos.z - m.position.z, a = Math.atan2(dx, dz) - m.rotation.y; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; }
function sightK(e) { const fov = e.def.fov ?? 65; if (fov >= 180) return 1; const a = viewAngle(e.mesh); return a <= fov ? 1 : a <= fov + 40 ? 0.55 : 0.3; }
// ---------- Disguise: a perception check ----------
// Walk openly (not sneaking, not fighting) and people take you for one of their own until one of them passes a
// perception check: about every 1.5 s, each person close enough to notice you rolls. The chance rises with their level
// and with how close you stand, and falls with your Disguise (perks count too). Beasts, the dead and spirits go by scent
// and sense, so only people can be fooled.
const disguiseVal = () => SV('short') + pk('disguise');
function seeThrough(obsL, dist) { const near = dist < 4 ? 1.5 : dist < 10 ? 1 : 0.6;
  return clamp((0.25 + (obsL * 1.4 - disguiseVal()) / 120) * near, 0.03, 0.9); }
const disguiseOn = () => !P.crouch && P.atkT <= 0 && P.castT <= 0 && !(P.disgBlown > 0);
const fooled = e => e.def.human && !e.angry && !e.rival && !e.def.boss && !e.elder && !e.siegeDef;
function disguiseCheck(e, dist, dt) { // true while e is still fooled
  if (!fooled(e) || e.seenThrough) return false; if (!disguiseOn()) return false;
  e.dchk = (e.dchk ?? Math.random() * 1.5) - dt; if (e.dchk > 0) return true; e.dchk = 1.5;
  if (Math.random() < seeThrough(e.L, dist)) { e.seenThrough = true; msg(`The ${e.def.name} looks twice, and sees through your disguise!`); return false; }
  train('short', 0.35); return true; }
function blowDisguise(at) { P.disgBlown = 20; for (const o of enemies) if (!o.dead && o.def.human && o.mesh.position.distanceTo(at) < 30) o.seenThrough = true; }
// Sabotage: while every person in a camp still takes you for one of their own, foul their water, cut bowstrings and
// loosen straps. One of them gets a closer look (a harder check); pass it and the whole camp fights weaker.
function sabotageCamp() { const camp = sabotageTarget(); if (!camp) return; const L = camp.list;
  const obs = L.reduce((b, e) => (!b || e.mesh.position.distanceTo(P.pos) < b.mesh.position.distanceTo(P.pos) ? e : b), null);
  if (Math.random() < Math.min(0.95, seeThrough(obs.L, 2) * 1.4)) { blowDisguise(P.pos); for (const e of L) { e.state = 'chase'; } msg(`The ${obs.def.name} catches you at it! The camp is on you.`, 'gold'); train('short', 1); return; }
  const k = 0.2 + pk('sabotage'); for (const e of L) { e.sab = 1 - k; e.hp = Math.min(e.hp, e.mhp * (1 - k)); }
  msg(`You foul their water and cut their straps unseen. This camp fights ${Math.round(k * 100)}% weaker.`, 'gold'); train('short', 5); sfx('pick'); }
function sabotageTarget() { if (!disguiseOn() || dun) return null; const near = enemies.filter(e => !e.dead && e.mesh.visible && e.hostile && e.def.human && e.mesh.position.distanceTo(P.pos) < 14);
  if (near.length < 2 || near.some(e => !fooled(e) || e.seenThrough || e.state !== 'idle' || e.sab)) return null; return { list: near }; }
function detectRange(e) {
  if (P.hideT > 0 && !e.def.boss && !e.elder) return 0; // smoke, playing dead, a shadow double
  let k = sightK(e) * (wxNow().sneak ?? 1); if (P.crouch) { const ws = SV(IT.wstat(W_()).skill); k *= clamp((0.95 - SV('sneak') / 130 - A('agi') / 500) * (1 - ws / 400), 0.12, 1); } k *= gearStats().noise; if (rig.dayF < 0.3) k *= 0.8; return e.def.aggro * k * DF().aggro;
}
// ---------- wild game roams the land around you ----------
const WILD_BY = { forest: ['deer', 'deer', 'wildboar', 'hare'], meadow: ['deer', 'hare', 'aurochs', 'wildboar'], swamp: ['wildboar', 'elk'], jungle: ['wildboar', 'deer'], high: ['ibex', 'ibex', 'hare', 'elk'], snow: ['ibex', 'hare', 'elk'], desert: ['gazelle', 'gazelle', 'hare'], shore: ['hare'] };
const NORTH = new Set(['jotunfell', 'hrimmark']);
let wildT = 0;
function wildHerds(dt) {
  if ((wildT -= dt) > 0 || dun || !C()) return; wildT = 2.5;
  const mine = enemies.filter(e => e.def.wild && !e.dead && !e.quarry);
  for (const e of mine) if (e.mesh.position.distanceTo(P.pos) > 230 && !e.quarry) removeEnemy(e);
  if (mine.filter(e => e.mesh.parent).length >= 10) return;
  for (let tries = 0; tries < 4; tries++) {
    const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 60, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
    if (!RG.onLand(x, z) || H(x, z) < W.WATER + 1) continue; const b = W.biomeAt(x, z), list = WILD_BY[b]; if (!list) continue;
    let key = list[Math.floor(Math.random() * list.length)]; const rk = RG.regionKeyAt(x, z); if (key === 'elk' && !NORTH.has(rk) && b !== 'swamp') key = 'deer'; if (key === 'aurochs' && rk === 'sahrun') key = 'gazelle';
    const n = key === 'hare' ? 1 : key === 'aurochs' || key === 'elk' ? 1 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) spawn(key, x + (Math.random() - 0.5) * 8, z + (Math.random() - 0.5) * 8);
    return;
  }
}
const gone = [];
// ---------- monsters that fight together ----------
// Camp-mates, folk of one mythology, and natural packs answer each other's call, spread out to flank you, and take heart in numbers.
const KIN = [['fenwolf', 'warg', 'ulfhednar', 'berserker'], ['hellhound', 'orthrus', 'cerberus'], ['bandit', 'banditarcher', 'marauder'], ['wight', 'wightarcher', 'revenant', 'necromancer'], ['satyr', 'centaur', 'faun']];
function allied(a, b) {
  if (a === b || b.dead || b.ally || b.def.wild || !b.hostile || a.elder || b.elder) return false; if (a.camp && a.camp === b.camp) return true;
  const ta = a.def.tradition, tb = b.def.tradition; if (ta && ta === tb && !a.def.beast && !b.def.beast && !!a.def.undead === !!b.def.undead) return true;
  return KIN.some(g => g.includes(a.key) && g.includes(b.key));
}
let rallyMsgT = 0;
function rally(e) {
  if (e.ally || e.def.wild || e.rallied > elapsed - 3) return; e.rallied = elapsed; const band = [e];
  for (const o of enemies) if (o !== e && o.mesh.visible && o.mesh.position.distanceTo(e.mesh.position) < 32 && allied(e, o)) { band.push(o); o.rallied = elapsed; if (o.state !== 'chase') { o.state = 'chase'; seeEnemy(o); } }
  if (band.length < 2) return;
  band.forEach((o, i) => { o.flankA = i === 0 ? 0 : (i % 2 ? 1 : -1) * (0.6 + 0.35 * Math.floor((i - 1) / 2)); if (band.length >= 3) o.rallyT = 20; });
  if (elapsed > rallyMsgT) { rallyMsgT = elapsed + 25; const pets = band.filter(o => o.tame).length; msg(`The ${e.def.name} calls its kin: ${band.length} of them close in${pets ? `, tamed beasts at their heels` : ''}. They spread out to flank you.`); }
}
function tameFollow(e) { // tamed beasts keep close to whoever tamed them; with their masters dead they lose heart
  const m = enemies.find(o => !o.dead && !o.tame && o.camp === e.camp); if (m) { e.home.set(m.mesh.position.x + 3, m.mesh.position.z + 2); return; }
  if (!e.feral) { e.feral = true; e.fear = 4; }
}
// Members of the Wolfshead Band are safe in the bandit camps: the crews lower their bows unless you attack them,
// or the camp is the target of a job you are on (a crew that won't pay, a bounty-hunter's camp).
const BAND_KEYS = new Set(['bandit', 'banditarcher', 'marauder']);
let bandJobs = new Set(), bandJobT = 0;
function bandFriend(e) {
  if (S.guilds?.wolfshead == null || !BAND_KEYS.has(e.key) || e.angry || e.qid || e.gmark || e.watch || e.ally || e.arena || !e.camp) return false;
  return !bandJobs.has(e.camp.id);
}
function bandUpdate(dt) { if ((bandJobT -= dt) > 0) return; bandJobT = 1; bandJobs = new Set();
  for (const q of TW.QUESTS) if (S.tq[q.id]?.state === 'active' && q.place) bandJobs.add(q.place);
  for (const st of Object.values(S.gcon || {})) if (st.c?.state === 'active' && st.c.poi) bandJobs.add(st.c.poi);
  for (const [id, w] of Object.entries(S.wq || {})) if (w?.state === 'active') bandJobs.add(id);
  if (S.bounty?.state === 'active') bandJobs.add(S.bounty.poi);
  if (S.kid) bandJobs.add(S.kid.poi);
  for (const e of enemies) { if (e.dead) continue; const f = bandFriend(e);
    if (f && e.hostile) { e.hostile = false; e.bandCalm = 1; if (e.state === 'chase') e.state = 'idle'; }
    else if (!f && e.bandCalm) { e.bandCalm = 0; e.hostile = true; } }
}
function bandAnger(e) { if (!e.bandCalm) return; let n = 0; for (const o of enemies) if (!o.dead && o.camp === e.camp && BAND_KEYS.has(o.key)) { o.angry = 1; o.bandCalm = 0; o.hostile = true; o.state = 'chase'; n++; }
  if (n) msg(`You struck a Band crew. ${e.camp?.name || 'The camp'} turns on you.`, 'bad'); }
// Attacks. Every creature draws from the moves its body allows, weighted differently for each kind, so each fights its own way.
// w wind-up, s recovery, dmg and reach multipliers, then effects: step (lunge, m), knock (push back), stagger/slow, bleed, area, hits (combo).
const MOVES = {
  slash: { anim: 'slash', w: 0.45, s: 0.4, dmg: 1, reach: 1, tell: 'draws back' },
  overhead: { anim: 'overhead', w: 0.7, s: 0.4, dmg: 1.45, reach: 1.05, stagger: 0.6, tell: 'raises its weapon high' },
  thrust: { anim: 'thrust', w: 0.35, s: 0.3, dmg: 0.9, reach: 1.35, step: 1, tell: 'coils to lunge' },
  combo: { anim: 'slash', w: 0.32, s: 0.3, dmg: 0.6, reach: 1, hits: 2, cd: 1.2, tell: 'squares up' },
  bash: { anim: 'bash', w: 0.4, s: 0.35, dmg: 0.55, reach: 0.9, knock: 6, stagger: 0.5, tell: 'lowers its shoulder' },
  slam: { anim: 'slam', w: 0.85, s: 0.45, dmg: 1.6, reach: 1.4, knock: 5, area: 1, tell: 'raises both fists' },
  claw: { anim: 'claw', w: 0.3, s: 0.3, dmg: 0.8, reach: 1, bleed: 1, tell: 'bares its claws' },
  bite: { anim: 'bite', w: 0.35, s: 0.35, dmg: 1, reach: 1, tell: 'bares its teeth' },
  pounce: { anim: 'pounce', w: 0.6, s: 0.45, dmg: 1.35, reach: 2.4, step: 4, knock: 3, stagger: 0.5, tell: 'crouches to spring' },
  maul: { anim: 'maul', w: 0.75, s: 0.45, dmg: 1.6, reach: 1.05, stagger: 0.7, tell: 'rears up' },
  rear: { anim: 'rear', w: 0.75, s: 0.45, dmg: 1.5, reach: 1.1, stagger: 0.7, tell: 'rears up' },
  kick: { anim: 'kick', w: 0.5, s: 0.4, dmg: 1.35, reach: 1.1, knock: 7, tell: 'shifts its weight' },
  fang: { anim: 'bite', w: 0.4, s: 0.35, dmg: 1, reach: 1, poison: 3, tell: 'bares its fangs' },
  legstab: { anim: 'legstab', w: 0.45, s: 0.3, dmg: 0.7, reach: 1.25, hits: 2, cd: 1.2, tell: 'lifts its forelegs' },
  peck: { anim: 'bite', w: 0.28, s: 0.3, dmg: 0.85, reach: 1, tell: 'cocks its head' },
  talon: { anim: 'talon', w: 0.55, s: 0.4, dmg: 1.4, reach: 1.7, step: 3, bleed: 1, tell: 'drops talons first' },
  buffet: { anim: 'reach', w: 0.5, s: 0.4, dmg: 0.55, reach: 1.4, knock: 8, tell: 'spreads its wings' },
  strike: { anim: 'strike', w: 0.3, s: 0.25, dmg: 1.1, reach: 1.45, step: 1.5, tell: 'draws its head back' },
  coil: { anim: 'coil', w: 0.7, s: 0.5, dmg: 1.45, reach: 0.95, slow: 2.5, tell: 'coils' },
  reach: { anim: 'reach', w: 0.5, s: 0.4, dmg: 1, reach: 1.15, dtype: 'frost', slow: 1.2, tell: 'reaches for you' },
  surge: { anim: 'reach', w: 0.6, s: 0.4, dmg: 1.3, reach: 2.2, step: 4, tell: 'gathers itself' },
  ram: { anim: 'ram', w: 0.55, s: 0.4, dmg: 1.2, reach: 1.6, step: 3, knock: 5, tell: 'lowers its head' },
};
const KIT_MOVES = {
  man: ['slash', 'overhead', 'thrust', 'combo', 'bash'], skel: ['slash', 'overhead', 'thrust', 'combo'], elem: ['slam', 'overhead', 'bash'],
  beast: ['bite', 'pounce', 'claw', 'maul'], horse: ['bite', 'kick', 'rear', 'ram'], rider: ['slash', 'overhead', 'kick', 'rear'], centaur: ['slash', 'thrust', 'overhead', 'kick', 'rear'],
  spider: ['fang', 'legstab', 'pounce'], centipede: ['strike', 'coil', 'fang'], snake: ['strike', 'coil', 'bite'], bird: ['peck', 'talon', 'buffet'],
  spirit: ['reach', 'surge', 'combo'], orb: ['ram', 'surge'], sack: ['slam', 'bash', 'ram'], ribbon: ['coil', 'strike'],
};
function kitOf(e) {
  const d = e.def, p = e.mesh.userData.parts || {}; if (d.kit && KIT_MOVES[d.kit]) return d.kit;
  if (p.legs?.length >= 6) return 'spider'; if (p.legs?.length) return /kelpie|horse|hest/.test(d.key || '') ? 'horse' : p.armR ? 'centaur' : 'beast';
  if (p.wings && p.legL && !p.armR) return 'bird'; if (p.legL && p.armR) return /golem|gashadokuro/.test(d.key || '') ? 'elem' : 'man';
  if (p.armR) return 'spirit'; return d.spirit ? 'orb' : 'snake';
}
function hashS(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
function movesOf(e) {
  if (e.moves) return e.moves; const kit = kitOf(e), list = [...KIT_MOVES[kit]], d = e.def, h = hashS(d.key || d.name || 'x'), big = (d.boss || e.mesh.scale.y > 1.3 || (d.reach ?? 2) >= 3);
  if (big && (kit === 'man' || kit === 'beast') && !list.includes('slam')) list.push(kit === 'man' ? 'slam' : 'kick');
  if (d.behav?.charge && !list.includes('ram')) list.push('ram'); if (d.behav?.poison && kit === 'beast') list[0] = 'fang';
  // a signature move this kind favours, and a weight for each of the rest
  const sig = list[h % list.length], w = list.map((k, i) => (k === sig ? 3 : 1) * (0.5 + ((h >>> (i * 3)) & 7) / 7) * (k === list[0] ? 1.5 : 1));
  return (e.moves = { list, w, sum: w.reduce((a, b) => a + b, 0), sig });
}
function pickMove(e) {
  const M_ = movesOf(e); let r = Math.random() * M_.sum, k = M_.list[0];
  for (let i = 0; i < M_.list.length; i++) { r -= M_.w[i]; if (r <= 0) { k = M_.list[i]; break; } }
  if (k === e.lastMove && Math.random() < 0.5) k = M_.list[(M_.list.indexOf(k) + 1) % M_.list.length]; e.lastMove = k; return MOVES[k];
}
function moveEffect(e, MV, dmg, nd) {
  if (MV.knock && !P.dead) { const kx = (P.pos.x - e.mesh.position.x) / Math.max(0.1, nd), kz = (P.pos.z - e.mesh.position.z) / Math.max(0.1, nd), f = MV.knock * (P.blocking ? 0.4 : 1) / 0.25; P.knockV = new THREE.Vector3(kx * f, 0, kz * f); P.knockT = 0.25; }
  if (MV.stagger && !P.blocking) P.slow = Math.max(P.slow || 0, MV.stagger); if (MV.slow) P.slow = Math.max(P.slow || 0, MV.slow);
  if (MV.bleed && !P.blocking) { P.poison = Math.max(P.poison || 0, dmg * 0.12); P.poisonT = Math.max(P.poisonT || 0, 3); }
  if (MV.poison && !D.fx.poisonRes) { P.poison = Math.max(P.poison || 0, MV.poison); P.poisonT = 4; }
}
function updateEnemies(dt) {
  bandUpdate(dt);
  const night = rig.dayF < 0.35; wildHerds(dt); flushWounds(dt); while (gone.length) removeEnemy(gone.pop());
  for (const e of enemies) {
    const m = e.mesh, def = e.def, bh = def.behav || {};
    const far = m.position.distanceTo(P.pos);
    if (e.dead) {
      e.deathT += dt; if (e.deathT < 2) { const fall = Math.min(1, e.deathT / 0.7), fe = fall * fall * (3 - 2 * fall) * (1 + 0.08 * Math.sin(fall * Math.PI)); m.rotation.z = 1.5 * fe; if (!def.beast) m.rotation.x = -1.3 * fe; }
      const cp = corpses.find(c => c.e === e);
      if (cp?.glow) { cp.glow.position.set(m.position.x, H(m.position.x, m.position.z), m.position.z); cp.glow.children[0].material.opacity = 0.25 + Math.sin(elapsed * 3) * 0.1; cp.glow.children[0].rotation.y += dt; }
      if (e.deathT > (cp && hasLoot(cp) ? 300 : 90) && m.visible) { m.visible = false; if (cp) { cp.done = true; if (cp.glow) { scene.remove(cp.glow); cp.glow = null; } } }
      if (def.wild) { if (far > 170) gone.push(e); continue; }
      e.respawnT -= dt;
      if (e.respawnT <= 0 && far > 70) { const ci = corpses.findIndex(c => c.e === e); if (ci >= 0) { if (corpses[ci].glow) scene.remove(corpses[ci].glow); corpses.splice(ci, 1); } const [x, z] = e.camp?.water ? W.waterSpot(e.camp.x, e.camp.z, e.camp.r) : W.spotNear(e.home.x, e.home.y, 10); m.position.set(x, H(x, z), z); m.rotation.set(0, 0, 0); m.visible = true; Object.assign(e, { dead: false, state: 'idle', deathT: 0, hostile: !def.peaceful, fear: 0, slow: 0, poisonT: 0, summoned: false }); reset(e); }
      continue;
    }
    if (far > 150 && e.state !== 'chase') { m.visible = false; continue; }
    const asleep = bh.nocturnal && !night && !wxNow().wakes && e.state !== 'chase';
    m.visible = far < 135 && !asleep; if (asleep) continue;
    const dx = P.pos.x - m.position.x, dz = P.pos.z - m.position.z, dist = Math.max(0.01, Math.hypot(dx, dz)), homeD = Math.hypot(m.position.x - e.home.x, m.position.z - e.home.y);
    let mv = 0; const slowK = e.slow > 0 ? 0.45 : 1, enr = bh.enrage && e.hp < e.mhp * 0.4 ? 1.4 : 1, sp = def.speed * slowK * enr;
    if (e.rallyT > 0) e.rallyT -= dt; if (e.tame && e.state === 'idle') tameFollow(e);
    if (e.elder && far < 90 && !e.warned) { e.warned = true; msg(`A terrible presence: ${e.def.name}, level ${e.L}. ${e.rematch ? 'An elder beast risen for a rematch.' : 'An elder beast, far beyond you.'} It can be beaten, slowly.`, 'gold'); }
    if (e.slow > 0) e.slow -= dt; if (e.burnT > 0) { e.burnT -= dt; if (e.burnD) { e.hp -= e.burnD * dt; if (e.burnT <= 0) e.burnD = 0; if (e.hp <= 0) { kill(e); continue; } } } if (e.frailT > 0) e.frailT -= dt;
    if (e.poisonT > 0) { e.poisonT -= dt; e.hp -= e.poison * dt; if (e.hp <= 0) { kill(e); continue; } }
    if (bh.regen && e.burnT <= 0) e.hp = Math.min(e.mhp, e.hp + bh.regen * dt);
    if (e.stun > 0) { e.stun -= dt; continue; }
    const face = a => (m.rotation.y = a);
    if (e.fear > 0) { e.fear -= dt; face(Math.atan2(-dx, -dz)); if (def.wild ? dist < 60 : dist < 14 && homeD < 40) { m.position.x -= (dx / dist) * sp * 0.75 * dt; m.position.z -= (dz / dist) * sp * 0.75 * dt; mv = 1.1; } else { e.fear = Math.min(e.fear, 0.8); mv = 0; } }
    else if (e.state === 'idle') {
      if (e.camp && e.hostile && !def.wild && (e.bodyT = (e.bodyT || 0) - dt) <= 0) { e.bodyT = 1; for (const c of corpses) if (c.e?.silentKO && !c.hidden && !c.found && c.e !== e && c.e.camp === e.camp && c.e.mesh.visible && c.pos.distanceTo(m.position) < 11) { c.found = 1; e.state = 'chase'; rally(e); msg(`The ${def.name} finds a body and raises the alarm! Hide the bodies of those you take down.`); break; } if (e.state === 'chase') continue; }
      e.wt -= dt; if (e.wt <= 0) { e.wt = 3 + Math.random() * 5; e.tx = e.home.x + (Math.random() - 0.5) * 16; e.tz = e.home.y + (Math.random() - 0.5) * 16; }
      const tx = e.tx - m.position.x, tz = e.tz - m.position.z, td = Math.hypot(tx, tz);
      if (td > 0.5) { m.position.x += (tx / td) * sp * 0.25 * dt; m.position.z += (tz / td) * sp * 0.25 * dt; face(Math.atan2(tx, tz)); mv = 0.4; }
      if (def.prey && !e.hostile && !P.dead && dist < detectRange(e)) { e.fear = 5 + Math.random() * 3; continue; }
      if (e.hostile && !P.dead && dist < detectRange(e) && !disguiseCheck(e, dist, dt)) { if (!e.fearRoll && mark('dark', 2) && !e.def.boss && !e.elder && !e.rival && e.L <= C().lvl - 3) { e.fearRoll = 1; if (Math.random() < 0.35) { e.fear = 8; e.state = 'idle'; msg(`The ${e.def.name} knows your name, and flees.`); continue; } } e.state = 'chase'; enemySound(e, 'alert'); seeEnemy(e); rally(e); if (bh.pack) for (const o of enemies) if (o !== e && !o.dead && o.camp === e.camp && o.key === e.key) o.state = 'chase'; }
    } else if (e.state === 'chase') {
      face(Math.atan2(dx, dz)); e.cd -= dt; e.rcd -= dt;
      const reach = def.reach + 0.3;
      if (e.charge > 0) { e.charge -= dt; m.position.x += e.cvx * dt; m.position.z += e.cvz * dt; mv = 2; if (dist < reach) { e.charge = 0; hurtPlayer(def.dmg * e.dmgK * 1.5, 'blunt', e); e.cd = 1.5; } }
      else {
        if (bh.charge && dist > 6 && dist < 16 && e.cd <= 0 && Math.random() < 0.02) { e.charge = 1.0; e.cvx = (dx / dist) * sp * 2.6; e.cvz = (dz / dist) * sp * 2.6; }
        if (bh.ranged && e.rcd <= 0 && dist < bh.ranged.range && dist > 3) { e.rcd = bh.ranged.cd * (0.8 + Math.random() * 0.4); const R = bh.ranged, from = m.position.clone().setY(m.position.y + e.cy * 1.3), aim = P.pos.clone().setY(P.pos.y + 1.1).sub(from);
          if (R.speed >= 40) { beam(from, P.pos.clone().setY(P.pos.y + 1), R.color); hurtPlayer(R.dmg * e.dmgK, R.dtype, e, 'gaze'); if (R.petrify && !D.fx.stoneRes) { P.slow = R.petrify; msg(`The ${def.name}\u2019s gaze turns your limbs to stone!`); } }
          else shoot(from, aim, { color: R.color, speed: R.speed, enemy: e, dmg: R.dmg * e.dmgK, dtype: R.dtype, arrow: R.arrow, rock: R.rock, slow: R.slow, poison: R.poison, gravity: R.rock ? 3 : 0 }); }
        const holdOff = bh.keepAway && dist < Math.min(bh.keepAway, 8) && homeD < 30;
        if (holdOff) { m.position.x -= (dx / dist) * sp * 0.45 * dt; m.position.z -= (dz / dist) * sp * 0.45 * dt; mv = 1; }
        else if (dist > def.reach * 0.85 && !(bh.keepAway && dist < bh.ranged.range * 0.8)) { const fa = (e.flankA || 0) * clamp((dist - def.reach) / 8, 0, 1), fc = Math.cos(fa), fs = Math.sin(fa); m.position.x += ((dx * fc - dz * fs) / dist) * sp * dt; m.position.z += ((dx * fs + dz * fc) / dist) * sp * dt; mv = 1.3 * slowK; }
        e.nm ??= pickMove(e); const mvR = reach * e.nm.reach;
        if (dist < mvR && e.cd <= 0 && e.wind <= 0) { e.mv = e.nm; e.nm = null; e.wind = e.windMax = e.elder ? Math.max(1.0, e.mv.w * 1.8) : e.mv.w; if (Math.random() < 0.5) enemySound(e, 'grunt'); if (e.elder) msg(`${e.def.name} ${e.mv.tell}. Block or dodge!`); }
        const MV = e.mv || MOVES.slash;
        if (e.wind > 0 && MV.step && e.wind < e.windMax * 0.45 && dist > def.reach * 0.55) { const st = MV.step / (e.windMax * 0.45) * dt * Math.min(1, e.dmgK > 0 ? 1 : 1); m.position.x += (dx / dist) * st; m.position.z += (dz / dist) * st; mv = 1.6; }
        if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) { e.swingT = e.swingMax = MV.s; e.cd = (def.boss ? 1.6 : 1.2) * (MV.cd ?? 1) / DF().aggro; if (MV.hits > 1) { e.nm = { ...MV, w: 0.2, hits: 1 }; e.cd = 0.12; }
          const nd = Math.hypot(P.pos.x - m.position.x, P.pos.z - m.position.z), mreach = def.reach * MV.reach + 0.7; const mate = allies.find(a => (a.kind === 'companion' || a.kind === 'pet') && !(a.down > 0) && a.mesh.position.distanceTo(m.position) < reach + 0.6); if (mate && (dist > reach + 0.4 || (a => a.cdef?.style === 'heavy')(mate) || Math.random() < 0.4)) hurtAlly(mate, def.dmg * e.dmgK * enr * (0.8 + Math.random() * 0.4)); else if (nd < mreach) { const dmg = def.dmg * e.dmgK * enr * (e.rallyT > 0 ? 1.15 : 1) * (0.8 + Math.random() * 0.4) * MV.dmg, hp0 = P.hp; hurtPlayer(dmg, MV.dtype || def.dtype || (def.beast ? 'pierce' : 'slash'), e);
          if (bh.poison && !D.fx.poisonRes) { P.poison = bh.poison; P.poisonT = 4; } if (bh.drain) e.hp = Math.min(e.mhp, e.hp + dmg * bh.drain); if (P.hp < hp0) moveEffect(e, MV, dmg, nd); }
          if (MV.area) for (const a of allies) if (a.mesh && !(a.down > 0) && a !== mate && a.mesh.position.distanceTo(m.position) < mreach + 0.5) hurtAlly(a, def.dmg * e.dmgK * MV.dmg * 0.6); } }
        if (bh.wail && e.rcd <= 0 && dist < 9) { e.rcd = 6; burst(m.position.clone().setY(m.position.y + 1.5), 0xb8e8ff, 4); hurtPlayer(def.dmg * e.dmgK * 0.8, 'frost', e, 'wail'); msg('The banshee keens. Your blood runs cold.'); }
        if (bh.blink && e.cd <= 0 && Math.random() < 0.01) { const a = Math.random() * 6.28; m.position.x = P.pos.x + Math.cos(a) * 7; m.position.z = P.pos.z + Math.sin(a) * 7; burst(m.position.clone().setY(m.position.y + 1), 0xa0ffe0, 1.5); }
      }
      if (bh.summon && e.hp < e.mhp * 0.5 && !e.summoned) { e.summoned = true; msg('The Warden calls the dead to its side!'); for (let i = 0; i < 2; i++) { const w = spawn('wight', m.position.x + (i ? 3 : -3), m.position.z + 2, e.camp); w.state = 'chase'; w.respawnT = 1e9; } }
      if (bh.fleeLow && e.hp < e.mhp * 0.2 && !e.fled) { e.fled = 1; e.fear = 1.6; }
      if ((homeD > 75 && dist > 16) || homeD > 120 || P.dead) e.state = 'return';
    } else {
      const tx = e.home.x - m.position.x, tz = e.home.y - m.position.z, td = Math.hypot(tx, tz);
      if (td > 1.5) { m.position.x += (tx / td) * sp * dt; m.position.z += (tz / td) * sp * dt; face(Math.atan2(tx, tz)); mv = 1; } else { e.state = 'idle'; }
      if (e.hostile && dist < detectRange(e) * 0.6 && !P.dead && !disguiseCheck(e, dist, dt)) e.state = 'chase';
    }
    W.collide(m.position, Math.min(1, e.rad * 0.6));
    const gy = Math.max(H(m.position.x, m.position.z), bh.water ? WATER - 0.4 : -1e9);
    let alt = 0;
    if (bh.fly) alt = e.state === 'chase' ? (dist < 5 ? 0.6 : 3.5) : 4.5 + Math.sin(elapsed + e.walk) * 0.5;
    else if (bh.float) alt = bh.float + Math.sin(elapsed * 2 + e.walk) * 0.15;
    else if (bh.hop && mv) alt = Math.abs(Math.sin(e.walk * 3)) * 0.6;
    e.alt = lerp(e.alt, alt, Math.min(1, dt * 3)); m.position.y = gy + e.alt;
    e.walk += dt * (mv || 0); if (e.swingT > 0) e.swingT -= dt;
    if (far < 140) M.animate(m, dt, { speed: bh.hop || bh.fly ? 0 : (mv || 0) * (e.state === 'chase' ? 1.6 : 0.9), atk: e.wind > 0 ? (1 - e.wind / (e.windMax || 0.45)) * 0.4 : e.swingT > 0 ? 0.4 + (1 - e.swingT / (e.swingMax || 0.4)) * 0.6 : -1, move: (e.wind > 0 || e.swingT > 0) ? (e.mv || MOVES.slash).anim : undefined });
    const p = m.userData.parts;
    if (p?.wings) { const fl = Math.sin(elapsed * (bh.fly ? 9 : 3)) * 0.6; p.wings[0].rotation.z = fl; p.wings[1].rotation.z = -fl; }
    if (e.hitT > 0) { e.hitT -= dt; m.scale.setScalar(1 + e.hitT * 0.4); } else m.scale.setScalar(1);
  }
  for (let i = allies.length - 1; i >= 0; i--) {
    const a = allies[i]; a.t -= dt; if (a.t <= 0) { if (a.kind === 'raised') { a.mesh.visible = false; a.e.deathT = 999; burst(a.mesh.position.clone().setY(a.mesh.position.y + 1), 0x60ff90, 1.5); } else scene.remove(a.mesh); allies.splice(i, 1); if (a.kind !== 'raider') msg(`Your ${a.name} crumbles away.`); continue; }
    const pers = a.kind === 'companion' || a.kind === 'pet' || a.kind === 'follower', st = a.cdef?.style ? STYLE[a.cdef.style] : null;
    if (pers && a.down > 0) { a.down -= dt; if (a.down <= 0) { a.hp = a.mhp * 0.35; a.mesh.rotation.z = 0; msg(`${a.name} is back on their feet.`); } continue; }
    if (pers && !inCombat() && a.hp < a.mhp) a.hp = Math.min(a.mhp, a.hp + a.mhp * 0.04 * dt);
    let tgt = null, td = pers && a.wait ? 14 : 25; for (const e of enemies) if (!e.dead && e.hostile && e.mesh.visible) { const d = e.mesh.position.distanceTo(a.mesh.position); if (d < td) { td = d; tgt = e; } }
    if (pers && dun?.arena && !tgt) { const e = dun.ents.find(x => !x.dead); if (e) tgt = e; }
    const goal = tgt ? tgt.mesh.position : a.wait ? a.mesh.position : P.pos, gx = goal.x - a.mesh.position.x, gz = goal.z - a.mesh.position.z, gd = Math.hypot(gx, gz); let mv = 0;
    if (st?.ranged && tgt) { // archers and mages keep their distance and shoot
      a.mesh.rotation.y = Math.atan2(gx, gz); if (gd > st.reach) { a.mesh.position.x += (gx / gd) * a.speed * dt; a.mesh.position.z += (gz / gd) * a.speed * dt; mv = 1.3; } else if (gd < 6) { a.mesh.position.x -= (gx / gd) * a.speed * 0.6 * dt; a.mesh.position.z -= (gz / gd) * a.speed * 0.6 * dt; mv = 1; }
      a.cd -= dt; if (gd < st.reach + 2 && a.cd <= 0) { a.cd = st.cd; const from = a.mesh.position.clone().setY(a.mesh.position.y + 1.5), aim = tgt.mesh.position.clone().setY(tgt.mesh.position.y + tgt.cy).sub(from);
        shoot(from, aim, st.ranged === 'arrow' ? { arrow: true, speed: 45, player: true, fromAlly: true, dmg: a.dmg, dtype: 'pierce', gravity: 1 } : { color: 0xff7020, speed: 28, player: true, fromAlly: true, dmg: a.dmg * 1.1, dtype: st.dtype }); }
      if (gd > 60) a.mesh.position.set(P.pos.x + 2, P.pos.y, P.pos.z + 2);
      a.mesh.position.y = H(a.mesh.position.x, a.mesh.position.z); M.animate(a.mesh, dt, { speed: mv, atk: a.cd > st.cd - 0.35 ? (st.cd - a.cd) / 0.35 : -1 }); continue; }
    if (gd > (tgt ? a.reach * 0.8 : a.wait ? 0.5 : 3)) { a.mesh.position.x += (gx / gd) * a.speed * dt; a.mesh.position.z += (gz / gd) * a.speed * dt; a.mesh.rotation.y = Math.atan2(gx, gz); mv = 1.3; }
    a.cd -= dt; if (tgt && gd < a.reach && a.cd <= 0) { a.cd = st ? st.cd : 1.1; hitEnemy(tgt, a.dmg, st ? st.dtype : a.kind === 'wolf' || a.kind === 'pet' ? 'pierce' : 'slash', 'ally'); if (!pers && a.kind !== 'raider') train('conj', 0.3); }
    if (gd > 60 && !(pers && a.wait)) a.mesh.position.set(P.pos.x + 2, P.pos.y, P.pos.z + 2);
    a.mesh.position.y = H(a.mesh.position.x, a.mesh.position.z); a.walk += dt * mv; M.animate(a.mesh, dt, { speed: mv, atk: a.cd > 0.75 ? (1.1 - a.cd) / 0.35 : -1 });
  }
}
const tmpShot = new THREE.Vector3();
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const b = shots[i]; b.life -= dt; if (b.gravity) b.v.y -= b.gravity * dt; const a0 = tmpShot.copy(b.m.position); b.m.position.addScaledVector(b.v, dt); if (b.arrow) b.m.lookAt(b.m.position.clone().add(b.v));
    let hit = b.life <= 0 || b.m.position.y < H(b.m.position.x, b.m.position.z);
    if (b.player) for (const e of enemies) { if (e.dead || !e.mesh.visible) continue; if (shotHits(e, a0, b.m.position)) { const hp0 = e.hp; hitEnemy(e, b.dmg * (b.drain && e.def.undead ? 0.3 : 1), b.dtype, b.guard ? 'guard' : b.fromAlly ? 'ally' : b.arrow ? 'arrow' : 'spell', { slow: b.slow, stun: b.stun, root: b.root, unravel: b.unravel, push: b.push, mana: b.mana, burn: b.burn, fright: b.fright, mend: b.mend, chain: b.chain }); if (b.drain) P.hp = Math.min(D.mhp, P.hp + Math.max(0, hp0 - Math.max(0, e.hp)) * 0.5); train(b.skill, 1); hit = true; break; } }
    if (b.enemy) { tmp.copy(P.pos); tmp.y += 1; if (tmp.distanceTo(b.m.position) < 0.9) { hurtPlayer(b.dmg, b.dtype, b.enemy, 'ranged'); if (b.slow) P.slow = b.slow; if (b.poison && !D.fx.poisonRes) { P.poison = b.poison; P.poisonT = 4; } hit = true; } }
    if (hit) { if (!b.arrow && !b.rock) burst(b.m.position, b.color, 2); scene.remove(b.m); shots.splice(i, 1); }
  }
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt * 3; if (!f.line) f.m.scale.setScalar(1 + f.t * f.size * 3); f.m.material.opacity = 0.9 * (1 - f.t); if (f.t >= 1) { scene.remove(f.m); if (!f.keepGeo) f.m.geometry.dispose(); f.m.material.dispose(); fx.splice(i, 1); } }
}
function updateCamera(moveF, dt) {
  const bob = P.ground ? Math.sin(elapsed * 9) * 0.04 * moveF : 0, eyeH = P.crouch ? 1.15 : 1.65;
  const head = tmp.set(P.pos.x, P.pos.y + eyeH + bob, P.pos.z);
  camera.rotation.set(P.pitch, S.yaw, 0, 'YXZ');
  if (S.third) { const back = new THREE.Vector3(0, 0.3, 4.2).applyEuler(camera.rotation); camera.position.copy(head).add(back).add(rightV().multiplyScalar(0.6)); camera.position.y = Math.max(camera.position.y, H(camera.position.x, camera.position.z) + 0.4); }
  else camera.position.copy(head);
  if (shake > 0) { shake -= dt; camera.position.x += (Math.random() - 0.5) * shake * 0.3; camera.position.y += (Math.random() - 0.5) * shake * 0.3; }
  if (body) { body.visible = S.third; body.position.copy(P.pos); body.rotation.y = S.yaw + Math.PI; P.walk = (P.walk || 0) + dt * moveF;
    const B = IT.wstat(W_()); M.animate(body, dt, { speed: moveF * (P.sprinting && moveF > 0.1 ? 1.8 : 1), atk: P.atkT > 0 ? 1 - P.atkT / B.time : -1, block: P.blocking, cast: P.castT, crouch: P.crouch }); }
}
function nearestUse() {
  const f = fwdV(), near = (p, d) => { const v = tmp.copy(p).sub(P.pos); v.y = 0; const l = v.length(); return l < d && (l < 1.2 || v.normalize().dot(f) > 0.2); };
  { const cu = curioUse(near); if (cu) return cu; }
  // quest items first, so a body, a plant or a companion standing by never hides them
  for (const q of TW.QUESTS) { if (q.kind !== 'fetch' || q.id === 'tablet' || S.tq[q.id]?.state !== 'active') continue; const it = fetchItem(q); if (it && near(it.position, 2.8)) return { t: `Take ${q.item}`, f: () => { scene.remove(it); fetchItems.delete(q.id); S.tq[q.id].state = 'ready'; msg(`You take ${q.item}. Return to ${TW.npcName(q.giver)}.`, 'gold'); sfx('pick'); } }; }
  const tb = WD.fetch.tablet; if (tb.mesh.visible && S.tq.tablet?.state === 'active' && near(tb.pos, 2.6)) return { t: 'Take the Tablet of the Deluge', f: () => { tb.mesh.visible = tb.glow.visible = false; S.tq.tablet.state = 'ready'; msg('You lift the clay tablet. Return it to Ishme in Karum Sahr.', 'gold'); sfx('pick'); } };
  for (const c of corpses) if (!c.done && near(c.pos, 2.8)) { if (P.crouch && c.e.silentKO && !c.hidden) return { t: `Hide the ${c.e.def.name}\u2019s body (Assassination)`, f: () => hideBody(c) }; if (hasLoot(c)) return { t: `Search the ${c.e.def.name}${c.loot.rank >= 0 ? ` (${IT.RANKS[c.loot.rank].name.toLowerCase()} loot)` : ''}`, f: () => lootCorpse(c) }; if (c.beast && !c.harvested) return { t: `Harvest the ${c.e.def.name} (Hunting)`, f: () => harvest(c) }; }
  for (const f of famM) if (near(f.mesh.position, 2.2)) return { t: `Talk to ${f.kid.name}`, f: () => kidTalk(f) };
  for (const c of CARAVANS) if (c.mesh && near(c.pos, 3)) return { t: `Trade with ${c.name} (caravan from ${RG.REGIONS.find(r => r.key === c.region)?.name})`, f: () => caravanTalk(c) };
  for (const g of GUARDS) if (g.mesh && !g.fight && near(g.pos, 2.6)) return { t: g.kind === 'patrol' ? 'Talk to the road warden' : 'Talk to the guard', f: () => guardTalk(g) };
  for (const e of enemies) if (tameable(e) && near(e.mesh.position, 3.2)) return { t: `Tame the ${e.def.name} (Hunting)`, f: () => tryTame(e) };
  for (const a of allies) if ((a.kind === 'companion' || a.kind === 'pet' || a.kind === 'follower') && near(a.mesh.position, 2.6) && !inCombat()) return { t: a.down > 0 ? `Help ${a.name} up` : `Talk to ${a.name}`, f: () => { if (a.down > 0) { a.down = 0.01; } else if (a.kind === 'follower') followerTalk(a); else compTalk(a); } };
  if (!dun) { for (const [id, m] of compStand) if (near(m.position, 3)) { const cd = compDef(id); return { t: `Talk to ${cd.name}`, f: () => compRecruitTalk(cd) }; } if (arenaMaster && near(arenaMaster.position, 3)) return { t: 'Talk to Seti, Master of the Bloodsand Arena', f: arenaTalk }; }
  let bp = null, bd = 2.4; for (const sp of WD.plants.spots) if (sp.shown && (!AL.INGREDIENTS[sp.k].night || rig.dayF < 0.35)) { const v = tmp.copy(sp.pos).sub(P.pos); v.y = 0; const l = v.length(); if (l < bd && (l < 1.2 || v.normalize().dot(f) > 0.2)) { bd = l; bp = sp; } }
  if (bp) return { t: `Harvest ${ingName(bp.k)}`, f: () => harvestPlant(bp) };
  if (dun) { if (near(dun.exit, 3)) return { t: `Leave ${dun.d.name}`, f: exitDungeon }; if (dun.bld) { if (dun.resident && near(dun.resident.mesh.position, 3)) return { t: dun.resident.asleep ? `Wake ${dun.resident.n.name.split(',')[0]}` : `Talk to ${dun.resident.n.name}`, f: () => { if (dun.resident.asleep) { dun.resident.asleep = false; dun.watch = 'awake'; dun.resident.mesh.rotation.set(0, -Math.PI / 2, 0); dun.resident.mesh.position.copy(dun.B.standAt); } talk(dun.resident.n); } };
      for (const c of dun.B.chests) if (!c.open && near(c.pos, 2.6)) { const own = dun.bld.shop ? 'the shop\'s stock chest' : dun.bld.owner ? 'the household chest' : 'a chest'; return { t: c.lock ? `Pick the ${LOCKS[c.lock].name} lock on ${own} (${lockChance(c.lock)}%)${dun.watch ? ' \u2014 watched!' : ''}` : `Open ${own}${dun.bld.owner ? ' (steal)' : ''}`, f: () => openHouseChest(c) }; } return null; }
    for (const c of dun.B.chests) if (!c.open && near(c.pos, 2.6)) return { t: c.lock ? `Pick the ${LOCKS[c.lock].name} lock on the ${c.big ? 'great chest' : 'chest'} (${lockChance(c.lock)}%)` : c.big ? 'Open the great chest' : 'Open the chest', f: () => openDungeonChest(c) }; }
  for (const o of WD.places.live.values()) { const p = o.p;
    if (o.door && near(o.door, 3.6)) return { t: `Enter ${p.name}${S.dun[p.dungeon]?.cleared ? ' (cleared)' : ''}`, f: () => enterDungeon(p) };
    if (o.chest && (S.opened2[p.id] == null || S.days - S.opened2[p.id] > 4) && near(o.chest.position, 2.4)) { const lv = worldLock(String(p.id).length * 31 + Math.round(p.x)); return { t: `Pick the ${LOCKS[lv].name} lock (${lockChance(lv)}%)`, f: () => openPlaceChest(o) }; }
    if (p.kind === 'shrine' && near(new THREE.Vector3(p.x, 0, p.z), 3.6)) return { t: `Pray at ${p.name}`, f: () => { P.hp = D.mhp; P.mp = D.mmp; P.sp = D.msp; P.poisonT = 0; applyEffect({ e: 'regen', mag: 3, dur: 120 }, 'Wayshrine blessing'); msg('You feel restored.', 'gold'); } }; }
  for (const c of WD.chests) if (!c.open && near(c.pos, 2.4)) { const lv = worldLock(WD.chests.indexOf(c) * 7 + 3); return { t: `Pick the ${LOCKS[lv].name} lock (${lockChance(lv)}%)`, f: () => pickLock(c) }; }
  for (const n of WD.npcs) if (!n.atHome && near(n.mesh.position, 3.4)) return { t: `Talk to ${n.name}`, f: () => talk(n) };
  if (!dun) for (const b of WD.buildings) if (near(b.door, 2.2)) return { t: `Enter ${b.label}`, f: () => enterBuilding(b) };
  for (const s of WD.stations) if (near(s.pos, 2.8)) return { t: s.label, f: () => openCraft(s.kind) };
  if (!dun) for (const v of WD.stream.veins.spots) if (v.shown && near(v.pos, 3)) return { t: v.gem ? 'Mine the gem vein (Mining)' : `Mine the ${IT.MATS[v.k].name.toLowerCase()} vein`, f: () => mineVein(v) };
  for (const s of WD.shrines) if (near(s.pos, 3.4)) return { t: `Pray at the shrine of ${s.god.god}`, f: () => talkGod(s) };
  const co = enemies.find(e => e.key === 'coatl' && !e.dead && !e.hostile && near(e.mesh.position, 7));
  if (co && S.gq.quetzalcoatl?.state === 'active') return { t: 'Offer three herbs to the Coatl', f: () => { const own = AL.PLANTS.filter(k => S.mats[k] > 0).sort((a, b) => (b === 'marigold') - (a === 'marigold')); let n = 0; for (const k of own) while (n < 3 && S.mats[k] > 0) { addMat(k, -1); n++; }
    if (n >= 3) { godProgress(null, 'offer'); msg('The Coatl lowers its feathered head and accepts your offering.'); } else msg('You need three herbs or flowers. Cempas\u00fachil pleases it most.'); } };
  if (!dun) for (const mk of liveMarks.keys()) if (near(mk.pos, 2.8)) { const rd = markRead(mk); if (!rd) { const need = markNeed(mk); return { t: SV('hunt') >= need ? `Read the signs: ${ENEMIES[mk.key].name} territory` : `Strange marks (Hunting ${need} to read)`, f: () => readMark(mk) }; } }
  if (!dun && !mapOpen) { const t = WD.stream.treeNear(P.pos.x, P.pos.z, 1.6); if (t && !(S.chopped?.[t.id] != null && nowDay() - S.chopped[t.id] < 2)) return { t: 'Chop wood', f: () => chopTree(t) }; }
  if (!dun && !mapOpen) { const rk = WD.stream.rockNear?.(P.pos.x, P.pos.z, 1.2); if (rk && !(S.rocks?.[rk.id] != null && nowDay() - S.rocks[rk.id] < 5)) return { t: 'Mine the rock (Mining)', f: () => mineRock(rk) }; }
  { const sb = sabotageTarget(); if (sb && sb.list.some(e => e.mesh.position.distanceTo(P.pos) < 6)) return { t: `Sabotage the camp (Disguise, ${Math.round((1 - Math.min(0.95, seeThrough(Math.max(...sb.list.map(e => e.L)), 2) * 1.4)) * 100)}% unseen)`, f: sabotageCamp }; }
  return null;
}
// Items that fetch quests send you for glow where they lie.
const fetchItems = new Map();
function fetchItem(q) {
  let m = fetchItems.get(q.id); if (m) return m; const pl = TW.PLACES[q.place]; if (!pl || Math.hypot(pl.x - P.pos.x, pl.z - P.pos.z) > 300) return null;
  const [x, z] = W.spotNear(pl.x + 5, pl.z + 3, 5); m = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.4), E.mat('bark', 0x6a4a2a, { rep: 1 })); box.position.y = 0.18; m.add(box);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.y = 0.3; m.add(glow);
  m.position.set(x, H(x, z), z); scene.add(m); fetchItems.set(q.id, m); return m;
}
// ---------- curiosities (Dec 26): odd things from the old stories, hidden around Aurenth ----------
const CU = []; let cuInit = false, henHits = [], henWrathT = 0;
const CURIO_IDS = ['sword', 'horse', 'sisyphus', 'ratatoskr', 'icarus', 'rabbit', 'pandora', 'maker', 'hens', 'diogenes', 'narcissus', 'fisherking'];
const curioCount = () => CURIO_IDS.filter(k => S.eggs?.found?.[k]).length;
function curioFound(id) { S.eggs ??= {}; const F = (S.eggs.found ??= {}); if (F[id] || !CURIO_IDS.includes(id)) return; F[id] = 1; const n = curioCount();
  msg(`A curiosity of Aurenth: ${n} of ${CURIO_IDS.length} found.`, 'skill'); if (n >= CURIO_IDS.length && !S.eggs.prize) setTimeout(curioPrize, 2500); }
function curioPrize() { if (S.eggs.prize) return; S.eggs.prize = 1; const g = IT.makeAccessory('amulet', 9); g.name = 'The Medallion of Absurdity'; g.henify = 1; g.lvl = 1; g.bon = [{ t: 'attr', k: 'lck', v: 12 }, { t: 'attr', k: 'prs', v: 6 }]; S.gear.push(g); sfx('level');
  burst(P.pos.clone().setY(P.pos.y + 1.5), 0xffe060, 3); msg('Every curiosity in Aurenth, found! Somewhere a hen clucks approvingly. A medallion drops from the sky and bonks you on the head: the Medallion of Absurdity. Wear it, and see what your enemies become.', 'gold'); }
// the medallion: now and then a foe struck by its wearer becomes a hen (it counts as slain)
function henify(e, kind) { if (e.dead || e.hen || e.def.boss || e.elder || e.rival || e.arena || e.arenaFoe || e.qid || e.egg || kind === 'ally' || kind === 'wx' || !gearById(S.eq?.amulet)?.henify || Math.random() > 0.03) return false;
  const p = e.mesh.position.clone(); kill(e); e.mesh.visible = false; const h = spawn('hen', p.x, p.z, null); h.respawnT = 1e9; h.hen = 1; burst(p.clone().setY(p.y + 1), 0xfff0c0, 1.5); msg(`The ${e.def.name} turns into a hen. Bok.`, 'gold'); return true; }
const cuSpot = (x, z, r = 4) => { const [a, b] = W.spotNear(x, z, r, rng(Math.floor(Math.abs(x * 13.1 + z * 7.3)) + 1)); return { x: a, z: b, y: H(a, b) }; };
const nearestPoi = (kind, x, z, min = 0) => { let best = null, bd = 1e12; for (const p of W.POIS) { if (p.kind !== kind) continue; const d = Math.hypot(p.x - x, p.z - z); if (d > min && d < bd) { bd = d; best = p; } } return best; };
const cuMat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.8, metalness: o.m ?? 0, emissive: o.e ?? 0, emissiveIntensity: o.ei ?? 1 });
function cuAdd(id, at, mesh, r, use) { mesh.position.set(at.x, at.y, at.z); scene.add(mesh); if (r) W.addCircle(at.x, at.z, r); const c = { id, at, mesh, use }; CU.push(c); return c; }
function carved(text, w = 1.2, h = 0.5) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 200; const x = cv.getContext('2d'); x.fillStyle = '#6a5a48'; x.fillRect(0, 0, 512, 200); x.fillStyle = '#2a2018'; x.textAlign = 'center'; x.font = 'bold 44px serif';
  const L = text.split('\n'); L.forEach((l, i) => x.fillText(l, 256, 100 + (i - (L.length - 1) / 2) * 56)); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); }
function curioInit() { cuInit = true; S.eggs ??= {}; { const E0 = S.eggs, F = (E0.found ??= {}); if (E0.sword) F.sword = 1; if (E0.horse) F.horse = 1; if (E0.sis != null) F.sisyphus = 1; if (E0.rat) F.ratatoskr = 1; if (E0.icarus) F.icarus = 1; if (E0.rabbit === 'dead') F.rabbit = 1; if (E0.pandora) F.pandora = 1; if (E0.maker) F.maker = 1; } const E_ = S.eggs, T = TW.TOWNS, box = (w, h, d, m, p, g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(...p); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  const stoneM = E.mat('stone', 0x8e8a80, { rep: 1, bump: 4 }), woodM = E.mat('plank', 0x9a7048, { rep: 1 }), darkWood = E.mat('plank', 0x5a3c26, { rep: 1 }), boneM = cuMat(0xe8e0cc, { r: 0.6 });
  // 1. a sword in a stone
  { const st = nearestPoi('stones', T.harrowmere.x, T.harrowmere.z), at = cuSpot(st.x + 16, st.z + 6), g = new THREE.Group(); const rock = AS.prop('namaqualand_boulder_02', 2.8, 0x9a968c) ?? new THREE.Mesh(new THREE.DodecahedronGeometry(1.3), stoneM); g.add(rock); const rh = rock.geometry.boundingBox ? (rock.geometry.boundingBox.max.y * rock.scale.y) : 1.3;
    const sw = M.sword(1.1); sw.scale.setScalar(1.5); sw.rotation.x = Math.PI; sw.position.y = rh + 1.0; g.add(sw); cuAdd('sword', at, g, 1.2, () => {
      if (E_.sword) return msg('Only a hole in the stone, the shape of a blade.');
      if (C().lvl < SK.MAX_LEVEL && !Object.keys(S.lord || {}).length) return msg('You pull until your hands bleed. It does not move. Words on the stone: WHOSO PULLETH OUT THIS SWORD IS RIGHTWISE KING. Not you. Not yet.');
      E_.sword = 1; sw.visible = false; const g2 = IT.makeGear('weapon', 'sword', 9, 3, null, null, {}); g2.name = 'Caliburn, the Sword from the Stone'; S.gear.push(g2); sfx('level'); msg('The sword slides out as if the stone had been waiting for you. Caliburn is yours.', 'gold'); } ); }
  // 2. a wooden horse outside Millbrook
  { const M0 = T.millbrook, a = Math.atan2(T.harrowmere.z - M0.z, T.harrowmere.x - M0.x) + 0.5, at = cuSpot(M0.x + Math.cos(a) * 80, M0.z + Math.sin(a) * 80, 6), g = new THREE.Group();
    box(4.6, 2.2, 1.8, woodM, [0, 3.2, 0], g); box(1.0, 2.4, 1.0, woodM, [2.3, 4.6, 0], g).rotation.z = -0.45; box(1.9, 0.95, 0.95, woodM, [3.3, 5.7, 0], g); box(0.25, 0.6, 0.25, darkWood, [2.8, 6.4, 0.3], g); box(0.25, 0.6, 0.25, darkWood, [2.8, 6.4, -0.3], g);
    for (const [lx, lz] of [[-1.8, 0.6], [-1.8, -0.6], [1.8, 0.6], [1.8, -0.6]]) box(0.45, 2.2, 0.45, woodM, [lx, 1.1, lz], g); box(0.2, 1.6, 0.2, darkWood, [-2.4, 3.6, 0], g).rotation.z = 0.5;
    box(5.2, 0.25, 2.4, darkWood, [0, 0.12, 0], g); for (const [wx, wz] of [[-2.2, 1.3], [2.2, 1.3], [-2.2, -1.3], [2.2, -1.3]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 14), darkWood); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.5, wz); g.add(w); }
    W.tileUV(g, 0.6); g.rotation.y = -a; const lines = ['A voice inside whispers: "Go away."', 'Silence. Then: "There is nobody in here."', '"Shh!" Several voices.', 'A whisper: "Is it them? Is it time?" Another: "No. Go away."', '"We are a gift. Gifts do not talk."'];
    cuAdd('horse', at, g, 2.6, () => { E_.horse = (E_.horse || 0) + 1; msg(`You knock on the wooden horse. ${lines[(E_.horse - 1) % lines.length]}`); if (E_.horse === 12) { S.gold += 120; msg('A small purse drops out of a hatch in its belly. "Now GO AWAY."', 'gold'); } }); }
  // 3. Sisyphus and his stone, on the hills above Ravensholm
  { const R0 = T.ravensholm; let best = null, bh = -1e9; for (let i = 0; i < 24; i++) { const a = i * 0.2618, x = R0.x + Math.cos(a) * 240, z = R0.z + Math.sin(a) * 240, h = H(x, z); if (h > bh && h > WATER + 4) { bh = h; best = [x, z, a]; } }
    const top = cuSpot(best[0], best[1]), dx = R0.x - top.x, dz = R0.z - top.z, dl = Math.hypot(dx, dz), bot = cuSpot(top.x + dx / dl * 45, top.z + dz / dl * 45);
    const man = M.buildRace('theronai', M.personLook('sisyphus', 'theronai', 'm')), rock = AS.prop('namaqualand_boulder_02', 2.0) ?? new THREE.Mesh(new THREE.DodecahedronGeometry(1), stoneM); scene.add(man, rock);
    const c = cuAdd('sisyphus', bot, new THREE.Group(), 0, () => { if (c.t < 0.96 && !c.down) { c.t = 0.999; msg('You put your shoulder beside his. Together you heave the stone to the very top...', 'gold'); setTimeout(() => { msg('...and it rolls all the way back down. "Thank you," says Sisyphus, smiling. "Nobody ever helps."'); if (E_.sis !== Math.floor(S.days || 0)) { E_.sis = Math.floor(S.days || 0); S.pots.sp = (S.pots.sp || 0) + 2; train('athletics', 6); msg('He gives you two stamina draughts. "For the walk down."', 'gold'); } }, 1600); } else msg('"Not now, friend. It is going down again."'); });
    Object.assign(c, { t: 0, down: false, top, bot, man, rock, near: () => c.man.position }); }
  // 4. Ratatoskr, the gossiping squirrel, on a stump outside Ravensholm
  { const R0 = T.ravensholm, at = cuSpot(R0.x + 58, R0.z - 34, 4), g = new THREE.Group(), fu = cuMat(0xa8521e), stump = AS.prop('tree_stump_01', 1.4); if (stump) g.add(stump);
    const sq = new THREE.Group(); sq.position.y = stump ? 0.75 : 0; g.add(sq); const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), fu); b.scale.set(1, 1.2, 1); b.position.y = 0.15; sq.add(b); const hd = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), fu); hd.position.set(0, 0.32, 0.06); sq.add(hd);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 6), fu); e.position.set(s * 0.04, 0.4, 0.04); sq.add(e); } const tl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), fu); tl.scale.set(0.8, 2.0, 0.8); tl.position.set(0, 0.3, -0.15); tl.rotation.x = -0.4; sq.add(tl);
    const gos = ['"The dragon at the root says you smell like a wet goat. I said I would tell you. I am telling you."', '"The eagle at the top says the dragon is a worm with ideas. Pass it on? No? I will."', '"Did you hear? The eagle says you walk like a duck in boots."', '"Nidhogg says your mother was a hamster. I did not say it. Nidhogg said it."'];
    const c = cuAdd('ratatoskr', at, g, 0.6, () => dialog('Ratatoskr, messenger of the World-Ash', gos[Math.floor(Math.random() * gos.length)], [['Tell the dragon it chews roots because it has no friends.', () => { msg('Ratatoskr gasps with delight and is gone up the tree in a red blur. Somewhere far below, something enormous roars.'); E_.rat = (E_.rat || 0) + 1; if (E_.rat === 3) { addMat('feather', 3); msg('He comes back with three eagle feathers. "From the top. The eagle likes you."', 'gold'); } }], ['Tell the eagle it is only a big pigeon.', () => msg('"Oh, oh, OH. I am telling. I am telling right now."')], ['I want no part of this.', null]]));
    c.sq = sq; }
  // 5. Icarus: feathers and melted wax on the summit of Ymir's Tooth
  { const pk_ = TW.PLACES?.ymirpeak ?? W.POIS.find(p => p.id === 'ymirpeak'); if (pk_) { let best = [pk_.x, pk_.z], bh = -1e9; for (let i = 0; i < 60; i++) { const a = i * 0.7, r = (i % 6) * 12, x = pk_.x + Math.cos(a) * r, z = pk_.z + Math.sin(a) * r, h = H(x, z); if (h > bh) { bh = h; best = [x, z]; } }
    const at = { x: best[0], z: best[1], y: bh }, g = new THREE.Group(), wax = new THREE.Mesh(new THREE.CircleGeometry(0.7, 18), cuMat(0xe8d070, { r: 0.4 })); wax.rotation.x = -Math.PI / 2; wax.position.y = 0.16; g.add(wax);
    for (let i = 0; i < 14; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.45), cuMat(0xf6f2ea)); f.rotation.set(-Math.PI / 2, 0, i * 1.7); f.position.set(Math.cos(i * 2.3) * (0.3 + i * 0.07), 0.18, Math.sin(i * 2.3) * (0.3 + i * 0.07)); if (i % 3 === 0) { f.rotation.set(-0.5, i, 0.3); f.position.y = 0.35; } f.material.side = THREE.DoubleSide; g.add(f); }
    cuAdd('icarus', at, g, 0, () => { if (E_.icarus) return msg('Feathers and old wax. Someone flew too near the sun from here.'); E_.icarus = 1; const b = IT.makeGear('boots', 'light', 6, 0, null, null, {}); b.name = 'Waxwing Sandals'; b.icarus = 1; S.gear.push(b); msg('Among the feathers lie a pair of sandals with wings of wax and down. Waxwing Sandals: you jump far higher, but you land hard.', 'gold'); }); } }
  // 6. a small white rabbit, by a cave full of bones, near Liathmore
  { const L0 = T.liathmore, p = nearestPoi('lair', L0.x, L0.z, 150), at = cuSpot(p.x + 28, p.z - 20, 4), g = new THREE.Group();
    for (let i = 0; i < 26; i++) { const r = 0.6 + (i % 7) * 0.55, a = i * 2.4, bn = new THREE.Mesh(i % 5 ? new THREE.CylinderGeometry(0.04, 0.05, 0.5 + (i % 3) * 0.2, 6) : new THREE.SphereGeometry(0.14, 10, 8), boneM); bn.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r); bn.rotation.set(Math.PI / 2, 0, a); g.add(bn); }
    const sg = carved('BEWARE', 0.9, 0.35); sg.position.set(-2.2, 1.0, 0); sg.rotation.y = Math.PI / 2; g.add(sg); box(0.12, 1.2, 0.12, darkWood, [-2.2, 0.5, 0.1], g);
    cuAdd('rabbitden', at, g, 0, null); }
  // 7. Pandora's jar, beside the shrine of a Greek god
  { const s = WD.shrines.find(x => x.god.land === 'Greek'); if (s) { const at = cuSpot(s.pos.x + 4, s.pos.z + 3, 2), pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.18 + Math.sin(t * Math.PI) * 0.32 - (t > 0.85 ? 0.1 : 0), t * 1.1)); }
    const jar = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), cuMat(0xb0623a, { r: 0.7 })); jar.castShadow = true; const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.08, 16), cuMat(0x8a4a2a)); lid.position.y = 1.12; const g = new THREE.Group(), plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.5, 18), stoneM); plinth.position.y = 0.25; jar.position.y = 0.5; lid.position.y += 0.5; g.add(plinth, jar, lid); g.scale.setScalar(1.25);
    cuAdd('pandora', at, g, 0.5, () => { if (E_.pandora) return msg('The jar is empty now, but for a faint warmth at the bottom.'); dialog('A sealed jar', 'An old clay jar, sealed with wax. Someone has scratched on it: DO NOT OPEN.', [['Open it.', () => { E_.pandora = 1; lid.visible = false; burst(at.x ? new THREE.Vector3(at.x, at.y + 1.3, at.z) : P.pos, 0x302030, 4); msg('Everything bad in the world pours out in a buzzing black cloud: sickness, spite, toil and envy. They scatter on the wind.'); setTimeout(() => { P.hp = D.mhp; S.pots.hp = (S.pots.hp || 0) + 3; msg('At the bottom one small light is left: Hope. It warms you through. (Healed, and three healing tinctures.)', 'gold'); }, 1500); }], ['Leave it shut.', null]]); }); } }
  // 8. the maker's room: a hidden hall in the deep forest south of Tollan
  { const T0 = T.tollan, wM0 = stoneM; let at = null; for (let i = 0; i < 24 && !at; i++) { const a = 2.4 + i * 0.5, s0 = cuSpot(T0.x + Math.cos(a) * (240 + i * 8), T0.z + Math.sin(a) * (240 + i * 8), 8); if (s0.y > WATER + 3 && Math.abs(H(s0.x + 4, s0.z) - s0.y) < 1.5 && Math.abs(H(s0.x, s0.z + 4) - s0.y) < 1.5) at = s0; } at ??= cuSpot(T0.x - 210, T0.z + 160, 8); const g = new THREE.Group(), wM = wM0, gold = cuMat(0xd8b040, { m: 0.8, r: 0.3, e: 0x302008 });
    box(7, 3.4, 0.5, wM, [0, 1.7, -3.5], g); box(0.5, 3.4, 7, wM, [-3.5, 1.7, 0], g); box(0.5, 3.4, 7, wM, [3.5, 1.7, 0], g); box(2.9, 3.4, 0.5, wM, [-2.3, 1.7, 3.5], g); box(2.9, 3.4, 0.5, wM, [2.3, 1.7, 3.5], g); box(7.4, 0.4, 7.4, wM, [0, 3.6, 0], g);
    box(6.6, 0.12, 6.6, wM, [0, 0.06, 0], g); W.tileUV(g, 0.5); box(1.4, 0.5, 1.0, gold, [0, 0.45, -2.6], g); box(1.4, 2.0, 0.25, gold, [0, 1.6, -3.1], g); const cv = carved('THE MAKER\nOF AURENTH', 1.3, 0.55); cv.position.set(0, 1.9, -2.96); g.add(cv);
    const seg = (x, z, w, d) => W.addBox({ x: at.x + x, z: at.z + z, hw: w / 2, hd: d / 2, rot: 0 }); seg(0, -3.5, 7, 0.5); seg(-3.5, 0, 0.5, 7); seg(3.5, 0, 0.5, 7); seg(-2.3, 3.5, 2.9, 0.5); seg(2.3, 3.5, 2.9, 0.5);
    const c = cuAdd('maker', at, g, 0, () => { if (!E_.maker) { E_.maker = 1; const r = IT.makeAccessory('ring', 9); r.name = 'The Maker\u2019s Signet'; r.bon = [{ t: 'attr', k: 'lck', v: 15 }, { t: 'attr', k: 'prs', v: 10 }]; S.gear.push(r); msg('You sit on the Maker\u2019s throne. For a moment the whole of Aurenth feels small enough to hold. Under the seat: the Maker\u2019s Signet.', 'gold'); sfx('level'); }
      else msg('Carved into the throne: THE MAKER OF AURENTH. You sit a while.'); }); c.useAt = new THREE.Vector3(at.x, at.y, at.z - 2.2); }
  // 9. Diogenes in his barrel, by the jeweler in Sahrun
  { const n = WD.npcs.find(x => x.id === 'diogenes'); if (n) { const br = AS.prop('wine_barrel_01', 1.3); if (br) { br.rotation.z = Math.PI / 2; br.position.set(n.mesh.position.x + 0.9, n.mesh.position.y + 0.45, n.mesh.position.z); scene.add(br); } } }
}
const cuNear = c => c.useAt ?? (c.near?.() ?? new THREE.Vector3(c.at.x, c.at.y, c.at.z));
function curioUse(near) { if (!cuInit || dun) return null; for (const c of CU) { if (!c.use) continue; const p = cuNear(c);
  if (near(p, c.id === 'horse' ? 4.5 : c.id === 'maker' ? 2.2 : 2.6)) return { t: { sword: 'Pull the sword from the stone', horse: 'Knock on the wooden horse', sisyphus: 'Help Sisyphus push his stone', ratatoskr: 'Listen to the squirrel', icarus: 'Look among the feathers', pandora: 'Look at the jar', maker: 'Sit on the throne' }[c.id], f: () => { curioFound(c.id); c.use(); } }; } return null; }
let rabbitE = null, hens = [];
function curioUpdate(dt) {
  if (!C() || dun) return; if (!cuInit) { if (WD.shrines?.length) try { curioInit(); } catch (e) { console.warn('curiosities', e); cuInit = true; } return; }
  const sis = CU.find(c => c.id === 'sisyphus'); if (sis && Math.hypot(sis.bot.x - P.pos.x, sis.bot.z - P.pos.z) < 220) { if (!sis.down) { sis.t += dt / 45; if (sis.t >= 1) { sis.down = true; } } else { sis.t -= dt / 3.5; if (sis.t <= 0) { sis.t = 0; sis.down = false; } }
    const k = clamp(sis.t, 0, 1), x = lerp(sis.bot.x, sis.top.x, k), z = lerp(sis.bot.z, sis.top.z, k), yaw = Math.atan2(sis.top.x - sis.bot.x, sis.top.z - sis.bot.z);
    sis.rock.position.set(x, H(x, z), z); const bx = x - Math.sin(yaw) * 1.6, bz = z - Math.cos(yaw) * 1.6; if (!sis.down) { sis.man.position.set(bx, H(bx, bz), bz); sis.man.rotation.y = yaw; M.animate(sis.man, dt, { speed: 0.4 }); } else M.animate(sis.man, dt, { speed: 0 }); }
  const rat = CU.find(c => c.id === 'ratatoskr'); if (rat) rat.sq.rotation.y = Math.sin(elapsed * 0.7) * 1.2;
  // the rabbit
  const den = CU.find(c => c.id === 'rabbitden'); if (den && S.eggs.rabbit !== 'dead') { const d = Math.hypot(den.at.x - P.pos.x, den.at.z - P.pos.z);
    if (d < 25) curioFound('rabbit');
    if (!rabbitE && d < 90) { rabbitE = spawn('whiterabbit', den.at.x + 2, den.at.z + 2, null); rabbitE.respawnT = 1e9; rabbitE.hostile = true; rabbitE.egg = 'rabbit'; rabbitE.mhp = rabbitE.hp = Math.round(rabbitE.mhp * 3); rabbitE.dmgK *= 1.6; }
    else if (rabbitE && rabbitE.dead) { S.eggs.rabbit = 'dead'; const r = IT.makeAccessory('amulet', 8); r.name = 'Lucky Rabbit\u2019s Foot'; r.bon = [{ t: 'attr', k: 'lck', v: 20 }]; S.gear.push(r); msg('It is dead. It was only a rabbit. You take its foot, for luck. You will need it less now. (Lucky Rabbit\u2019s Foot)', 'gold'); rabbitE = null; }
    else if (rabbitE && d > 160 && rabbitE.state !== 'chase') { removeEnemy(rabbitE); rabbitE = null; } }
  // the hens of Millbrook
  const MB = TW.TOWNS.millbrook, dm = Math.hypot(MB.x - P.pos.x, MB.z - P.pos.z);
  if (dm < 110 && !hens.length) for (let i = 0; i < 4; i++) { const [x, z] = W.spotNear(MB.x + Math.cos(i * 1.6) * 14, MB.z + Math.sin(i * 1.6) * 14, 5), e = spawn('hen', x, z, null); e.respawnT = 1e9; e.hen = 1; hens.push(e); }
  else if (dm > 200 && hens.length) { for (const e of hens) removeEnemy(e); hens = []; }
  if (henWrathT > 0 && (henWrathT -= dt) <= 0) { for (const e of hens.filter(e => e.wrath)) removeEnemy(e); hens = hens.filter(e => !e.wrath); msg('The hens lose interest. You have been warned.'); } }
function henHit(e) { if (!e.hen || e.wrath) return; henHits = henHits.filter(t => elapsed - t < 60); henHits.push(elapsed); if (henHits.length < 6 || henWrathT > 0) return; henHits = []; henWrathT = 35;
  curioFound('hens'); msg('Every hen in Millbrook stops. Turns. Looks at you.', 'gold'); for (let i = 0; i < 16; i++) { const a = i * 0.39, [x, z] = W.spotNear(P.pos.x + Math.cos(a) * 9, P.pos.z + Math.sin(a) * 9, 3), h = spawn('hen', x, z, null); h.respawnT = 1e9; h.hen = 1; h.wrath = 1; h.def = { ...h.def, prey: 0, aggro: 80, dmg: 3, speed: 8, name: 'Furious Hen' }; h.hostile = true; h.state = 'chase'; hens.push(h); } }
function interact() { const u = nearestUse(); if (u) u.f(); }
function hideBody(c) { if (hasLoot(c)) lootCorpse(c, true); if (c.beast && !c.harvested) harvest(c, true); c.hidden = 1; c.done = true; c.e.mesh.visible = false; if (c.glow) c.glow.visible = false; train('assassin', 1.5); sfx('pick'); msg(`You drag the ${c.e.def.name} into the shadows. No one will find it.`); }
// ---------- mining and woodcutting ----------
const nowDay = () => S.days + S.hour / 24;
const veinMined = id => S.mined?.[id] != null && nowDay() - S.mined[id] < 3; // veins return after three days
// Mining: veins give more ore, richer seams and more gems as the skill rises; plain rocks rarely hide anything, less rarely with skill.
const mineGemP = () => 0.08 * (1 + SV('polearm') / 50) * (1 + pk('gemX')) * (1 + D.luck / 200);
const rockP = () => Math.min(0.6, 0.06 + SV('polearm') * 0.0035 + pk('rockX'));
const geodeP = b => Math.min(0.5, b * (1 + SV('polearm') / 40));
// Crack a geode: one gem, two at Mining 75, of your land's stones, ranked by your Mining.
function crackGeode() { if (!(S.mats.geode > 0)) return msg('You have no geodes.'); S.mats.geode--; const mv = SV('polearm'), n = mv >= 75 ? 2 : 1, got = [];
  for (let q = 0; q < n; q++) { let gk = IT.regionGemKey(hereRegion(), Math.max(C().lvl, mv)); const g2 = IT.regionGemKey(hereRegion(), Math.max(C().lvl, mv)); if (IT.MATS[g2].value > IT.MATS[gk].value) gk = g2; addMat(gk, 1); got.push(IT.gemName(gk)); }
  train('polearm', 0.5); sfx('block'); msg(`The geode cracks open: ${got.join(' and ')}.`, 'gold'); renderUI(); }
function grindGem(k) { if (!(S.mats[k] > 0)) return; const d = IT.gemDustOf(k); S.mats[k]--; addMat('gemdust', d); msg(`Ground ${IT.gemName(k)} into ${d} gem dust.`); renderUI(); }
function dustGem(k, r) { const c = IT.gemDustCost(k, r); if ((S.mats.gemdust || 0) < c) return msg(`That needs ${c} gem dust.`); S.mats.gemdust -= c; const gk = IT.gemKey(k, r); addMat(gk, 1); train('enchant', 1); msg(`You press the dust into ${IT.gemName(gk)}.`, 'gold'); renderUI(); }
const dustRankCap = () => Math.max(2, Math.min(10, Math.floor(C().lvl / 10) + 2));
let dustRank = 1;
// The jeweler cuts a rough gem one rank finer, for gold (no Enchanting needed).
const cutCost = k => { const g = IT.gemOf(k); return g && !g.fused && g.r < 10 ? Math.round(IT.MATS[IT.gemKey(g.kinds[0], g.r + 1)].value * 0.8) : 0; };
function cutGem(k) { const c = cutCost(k); if (!c || !(S.mats[k] > 0)) return; if (S.gold < c) return msg('You cannot pay the jeweler.'); const g = IT.gemOf(k); S.gold -= c; S.mats[k]--; const nk = IT.gemKey(g.kinds[0], g.r + 1); addMat(nk, 1); msg(`The jeweler cuts it into ${IT.gemName(nk)}.`, 'gold'); renderUI(); }
function cutHTML() { const gl = gemList().filter(k => cutCost(k)); return `<h4>The jeweler's bench</h4><p class="note">Have a gem cut one rank finer. The stones on sale change every three days.</p>` + (gl.length ? gl.map(k => `<div class="row"><div><b>${esc(IT.gemName(k))} \u00d7${S.mats[k]}</b></div><div class="acts"><button data-act="cutgem" data-arg="${k}" ${S.gold >= cutCost(k) ? '' : 'disabled'}>Cut: ${cutCost(k)} gold</button></div></div>`).join('') : '<p class="note">You carry no gems the jeweler can cut.</p>'); }
function dustHTML() { const d = S.mats.gemdust || 0; dustRank = Math.min(dustRank, dustRankCap());
  return `<h4>Gem dust: ${d}</h4><p class="note">Grind gems you do not want, then press the dust into the gem you do. No Enchanting needed. Rank <button data-act="dustrank" data-arg="-1">\u2212</button> <b>${dustRank}</b> <button data-act="dustrank" data-arg="1">+</button> (up to ${dustRankCap()} at your level)${S.mats.geode > 0 ? ` \u00b7 <button data-act="crackgeode">Crack a geode (${S.mats.geode})</button>` : ''}</p><div class="center subtabs">${Object.entries(IT.GEMS).map(([k, G]) => { const c = IT.gemDustCost(k, dustRank); return `<button data-act="dustgem" data-arg="${k}:${dustRank}" ${d >= c ? '' : 'disabled'} title="${esc(G.skill ? 'raises ' + (SK.SKILL[G.skill]?.name ?? G.skill) : G.text)}">${esc(G.name)} (${c})</button>`; }).join('')}</div>`; }
const pickCost = () => Math.round(8 * (1 - SV('polearm') / 250));
function mineVein(v) {
  const sc = pickCost(); if (P.sp < sc) return msg('You are too tired to swing a pick.'); P.sp -= sc;
  if (v.gem) { const mv = SV('polearm'), n = 1 + (mv >= 50 ? 1 : 0) + (Math.random() < mv / 200 ? 1 : 0), got = []; for (let q = 0; q < n; q++) { const gk = IT.regionGemKey(v.reg, Math.max(C().lvl, mv / 1.5)); addMat(gk, 1); got.push(IT.gemName(gk)); }
    if (Math.random() < 0.25 + mv / 400) { addMat('geode', 1); got.push('a geode'); }
    (S.mined ??= {})[v.id] = nowDay(); WD.stream.veins.setShown(v, false); train('polearm', 2); sfx('block'); return msg(`The gem vein gives up ${got.join(', ')}.`, 'gold'); }
  const mv = SV('polearm'), n = 1 + Math.floor(Math.random() * 2) + Math.floor(mv / 34) + (Math.random() < pk('oreX') ? 1 : 0), got = [`${n} ${IT.MATS[v.k].name}`]; addMat(v.k, n);
  const ti = IT.ORES.find(o => o.key === v.k)?.t ?? 0;
  if (Math.random() < mv / 250) { const up = IT.ORES.find(o => o.t === ti + 1 && o.ingot); if (up) { addMat(up.key, 1); got.push(`a richer seam of ${up.name.toLowerCase()}`); } }
  if (Math.random() < mineGemP()) { const gk = IT.regionGemKey(hereRegion(), Math.max(C().lvl, ti * 10, mv / 2)); addMat(gk, 1); got.push(IT.gemName(gk)); }
  if (Math.random() < geodeP(0.06)) { addMat('geode', 1); got.push('a geode'); }
  (S.mined ??= {})[v.id] = nowDay(); WD.stream.veins.setShown(v, false); train('polearm', 1.2); train('smithing', 0.2); sfx('block'); msg(`Mined ${got.join(', ')}.`, got.length > 1 ? 'gold' : '');
}
function mineRock(rk) {
  const sc = pickCost(); if (P.sp < sc) return msg('You are too tired to swing a pick.'); P.sp -= sc;
  (S.rocks ??= {})[rk.id] = nowDay(); sfx('block'); const mv = SV('polearm');
  if (Math.random() >= rockP()) { train('polearm', 0.4); return msg('Nothing in this one but stone.'); }
  const cap = Math.min(IT.ORES.length - 1, Math.floor(mv / 18)), pool = IT.ORES.filter(o => o.t <= Math.max(0, cap - 1) || o.key === 'coal');
  const o = pool[Math.floor(Math.pow(Math.random(), 1.6) * pool.length)] ?? IT.ORES[0], n = 1 + (Math.random() < mv / 200 ? 1 : 0), got = [`${n} ${o.name}`]; addMat(o.key, n);
  if (Math.random() < mineGemP() * 0.5) { const gk = IT.regionGemKey(hereRegion(), Math.max(C().lvl, mv / 2)); addMat(gk, 1); got.push(IT.gemName(gk)); }
  if (Math.random() < geodeP(0.15)) { addMat('geode', 1); got.push('a geode'); }
  train('polearm', 1); msg(`The rock breaks open: ${got.join(' and ')}.`, 'gold');
}
function chopTree(t) {
  if (P.sp < 6) return msg('You are too tired to chop.'); P.sp -= 6;
  const n = 1 + Math.floor(Math.random() * 2) + (W_().base === 'axe' ? 1 : 0); addMat('wood', n); (S.chopped ??= {})[t.id] = nowDay(); train('athletics', 0.5); sfx('block');
  msg(`You cut ${n} heartwood${W_().base === 'axe' ? '' : ' (an axe in hand cuts more)'}.`);
}
function harvestPlant(sp) {
  const I = AL.INGREDIENTS[sp.k], n = 1 + (Math.random() < SV('alchemy') / 120 + bless('learn') * 0.5 ? 1 : 0) + (sp.k === 'peach' ? 1 : 0) + (Math.random() < pk('herbs') ? 1 : 0);
  addMat(sp.k, n); WD.plants.setShown(sp, false); S.picked[sp.id] = S.days + S.hour / 24; train('alchemy', 0.4); godProgress(null, 'harvest');
  msg(`Harvested ${n} ${I.name}.${known(sp.k).length ? '' : ' Taste it from the Alchemy tab to learn what it does.'}`); sfx('pick');
}
function pickLock(c) {
  const L = Math.max(1, C().lvl + Math.floor(Math.random() * 3)), lv = worldLock(WD.chests.indexOf(c) * 7 + 3);
  if (!tryLock(lv)) return;
  c.open = true; S.opened.push(WD.chests.indexOf(c));
  const t = IT.tierForLevel(L), got = [], gold = 10 + L * 6; S.gold += gold; got.push(`${gold} gold`);
  if (Math.random() < 0.75 * Math.min(1.3, IT.rarityBoost(C().lvl, D.luck))) { const gg = IT.randomGear(L, Math.random, 0.4 + Math.min(0.5, C().lvl * 0.025)); S.gear.push(gg); got.push(rankSpan(IT.rankOfGear(gg), IT.gearName(gg))); }
  const ing = IT.TIERS[t].key; addMat(ing, 1 + Math.floor(Math.random() * 2)); got.push(IT.MATS[ing].name);
  if (Math.random() < 0.5) { S.pots.hp++; got.push('healing tincture'); }
  c.mesh.children[1].rotation.x = -1; msg(`The lock clicks open. Found: ${got.join(', ')}.`); sfx('pick');
}

// ---------- HUD ----------
const compass = $('compass'), cmarks = [];
for (const [l, a] of [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]]) { const s = document.createElement('span'); s.textContent = l; if (l.length > 1) s.className = 'minor'; compass.append(s); cmarks.push({ el: s, b: (a * Math.PI) / 180 }); }
const qMark = document.createElement('i'); qMark.className = 'q'; compass.append(qMark);
const pinMark = document.createElement('i'); pinMark.className = 'pin'; compass.append(pinMark);
// Place icons on the compass: solid once discovered, hollow while still unknown and close.
const CICON = { camp: 'M1 14.5 8 2 15 14.5H10L8 9.5 6 14.5Z', lair: 'M2.6 2 6.4 14.4H4.8L1.2 2.5ZM7 1H9V15H7ZM13.4 2 14.8 2.5 11.2 14.4H9.6Z', ruin: 'M1.5 15V6H4.5V15ZM6.5 15V3.5L9.5 2.5V15ZM11.5 15V8.5L14.5 7.5V15ZM1 15H15V16H1Z', tower: 'M4 15 5 6H4V1.5H6V3H7.2V1.5H8.8V3H10V1.5H12V6H11L12 15Z', shrine: 'M3 15V12.5H13V15ZM5 12.5V10.5H11V12.5ZM8 9.6C5.4 7.8 6.6 4.6 8 1.2 9.4 4.6 10.6 7.8 8 9.6Z', stones: 'M3 14V7H6V14M7 14V4H10V14M11 14V8H14V14',
  dungeon: 'M2 14V7A6 6 0 0 1 14 7V14H10V9A2 2 0 0 0 6 9V14Z', peak: 'M1 14 6 5 9 10 11 7 15 14Z', town: 'M2 14V7L8 2 14 7V14H10V10H6V14Z', castle: 'M3 15V6H1.5V1.5H4V3H6.5V1.5H9.5V3H12V1.5H14.5V6H13V15H9.8V11.5A1.8 1.8 0 0 0 6.2 11.5V15Z', village: 'M1 10.5 8 1.5 15 10.5H12.8V15H9.4V12H6.6V15H3.2V10.5Z', pick: 'M1.6 4.6Q8 .2 14.4 4.6L13.6 5.6Q8 2.6 2.4 5.6ZM7.1 3.4H8.9L9.6 15H6.4Z', god: 'M8 .5 9.6 5 14.5 4.4 11.2 8 14.5 11.6 9.6 11 8 15.5 6.4 11 1.5 11.6 4.8 8 1.5 4.4 6.4 5Z' };
const pMarks = Array.from({ length: 18 }, () => { const i = document.createElement('b'); i.innerHTML = '<svg viewBox="0 0 16 16"><path/></svg>'; compass.append(i); return i; });
const q2Marks = Array.from({ length: 4 }, () => { const i = document.createElement('i'); i.className = 'q2'; compass.append(i); return i; });
function setIcon(el, kind, known) { if (el.dataset.k !== kind + known) { el.dataset.k = kind + known; el.firstChild.firstChild.setAttribute('d', CICON[kind === 'pickgem' ? 'pick' : kind] || CICON.ruin); el.className = (known ? 'pk' : 'pu') + (kind === 'god' ? ' god' : kind === 'pick' ? ' pick' : kind === 'pickgem' ? ' pick gemv' : ''); } }
const townKind = T => (T.capital ? 'castle' : T.size === 'town' ? 'town' : 'village');
function mapPoiIcon(x, p, mx, my, q, fill) { const kind = p.kind === 'dungeon' || p.dungeon ? 'dungeon' : p.kind, pa = P2D[kind] ??= new Path2D(CICON[kind] || CICON.ruin); x.save(); x.translate(mx - q, my - q); const k = (q * 2) / 16; x.scale(k, k); x.fillStyle = fill; x.fill(pa); x.strokeStyle = '#f0e0c0'; x.lineWidth = 1 / k; x.stroke(pa); x.restore(); }
const P2D = {}; function mapTownIcon(x, T, mx, my, q) { const p = P2D[townKind(T)] ??= new Path2D(CICON[townKind(T)]); x.save(); x.translate(mx - q, my - q); const k = (q * 2) / 16; x.scale(k, k); x.fillStyle = '#5a1a08'; x.fill(p); x.strokeStyle = '#f0e0c0'; x.lineWidth = 1.2 / k; x.stroke(p); x.restore(); }
const eMarks = Array.from({ length: 12 }, () => { const i = document.createElement('i'); i.className = 'e'; compass.append(i); return i; });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const placeMark = (el, bearing) => { const rel = wrap(bearing + S.yaw); if (Math.abs(rel) > Math.PI / 2) { el.style.display = 'none'; return; } el.style.display = ''; el.style.left = 50 + (rel / (Math.PI / 2)) * 50 + '%'; };
const bearingTo = (x, z) => Math.atan2(x - P.pos.x, -(z - P.pos.z));
let hudT = 0, q2T = 0, q2Pos = [];
// ---------- mini map ----------
// A small local map in the top left: land and water, roads, walls, places you know, quest marks, your marker, foes
// hunting you and your allies. North is up; the arrow is you. Redrawn a few times a second; the land layer only when
// you have moved some way, so it costs little.
const MINI_R = 160; // metres from centre to edge
let miniT = 0, miniLand = null, miniLandAt = null;
function miniLandDraw(cx, cz) { const N = 56, c = miniLand ?? (miniLand = document.createElement('canvas')); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N), span = MINI_R * 2.6;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = cx + (i / (N - 1) - 0.5) * span, wz = cz + (j / (N - 1) - 0.5) * span, h = H(wx, wz), o = (j * N + i) * 4;
    let r, g, b; if (h < WATER) { r = 40; g = 70; b = 110; } else { const k = Math.min(1, Math.max(0, (h - WATER) / 140)), rk = RG.regionKeyAt(wx, wz), snow = rk === 'jotunfell' || h > 150, sand = rk === 'sahrun';
      if (snow) { r = 190 + 40 * k; g = 196 + 40 * k; b = 206 + 30 * k; } else if (sand) { r = 176 + 30 * k; g = 150 + 25 * k; b = 100 + 20 * k; } else { r = 74 + 70 * k; g = 96 + 50 * k; b = 54 + 40 * k; } }
    img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255; }
  x.putImageData(img, 0, 0); miniLandAt = { x: cx, z: cz, span }; }
function drawMini(dt) { const cv = $('minimap'); if (!cv) return; if (dun || !C() || OPT.mini === false) { cv.hidden = true; return; } cv.hidden = false; if ((miniT -= dt) > 0) return; miniT = 0.2;
  const W0 = cv.width, k = W0 / 2 / MINI_R, x = cv.getContext('2d'), px = P.pos.x, pz = P.pos.z, to = (wx, wz) => [W0 / 2 + (wx - px) * k, W0 / 2 + (wz - pz) * k];
  if (!miniLandAt || Math.hypot(px - miniLandAt.x, pz - miniLandAt.z) > MINI_R * 0.25) miniLandDraw(px, pz);
  x.save(); x.clearRect(0, 0, W0, W0); x.beginPath(); x.arc(W0 / 2, W0 / 2, W0 / 2 - 1, 0, 6.283); x.clip();
  { const s = miniLandAt.span * k, [lx, ly] = to(miniLandAt.x, miniLandAt.z); x.imageSmoothingEnabled = true; x.drawImage(miniLand, lx - s / 2, ly - s / 2, s, s); }
  x.fillStyle = 'rgba(20,14,6,.18)'; x.fillRect(0, 0, W0, W0);
  x.strokeStyle = 'rgba(150,120,70,.9)'; x.lineWidth = Math.max(1.5, W0 / 90); for (const R of RG.ROADS) { let on = false; x.beginPath(); for (const [rx, rz] of R) { const [a, b] = to(rx, rz); if (!on) { x.moveTo(a, b); on = true; } else x.lineTo(a, b); } x.stroke(); }
  for (const t of Object.keys(TW.TOWNS)) { const T = TW.TOWNS[t], F = T.fort, d = Math.hypot(T.x - px, T.z - pz); if (d > MINI_R * 1.5) continue;
    if (F) { const [a, b] = to(F.cx, F.cz); x.strokeStyle = S.held?.[t] ? 'rgba(180,30,30,.9)' : 'rgba(60,40,20,.9)'; x.lineWidth = Math.max(1.5, W0 / 70); x.beginPath(); x.arc(a, b, F.R * k, 0, 6.283); x.stroke(); }
    const [a, b] = to(T.x, T.z); x.fillStyle = '#f0dca8'; x.fillRect(a - 3, b - 3, 6, 6); }
  for (const p of W.POIS) { if (!S.found?.[p.id] || Math.hypot(p.x - px, p.z - pz) > MINI_R * 1.2) continue; const [a, b] = to(p.x, p.z); x.fillStyle = poiCleared(p) ? 'rgba(200,200,200,.8)' : 'rgba(230,150,60,.95)'; x.beginPath(); x.arc(a, b, Math.max(2.5, W0 / 45), 0, 6.283); x.fill(); }
  for (const e of enemies) if (!e.dead && e.hostile && e.state === 'chase' && e.mesh.visible) { const [a, b] = to(e.mesh.position.x, e.mesh.position.z); x.fillStyle = '#ff3a2a'; x.fillRect(a - 2, b - 2, 4, 4); }
  for (const a0 of allies) { const [a, b] = to(a0.mesh.position.x, a0.mesh.position.z); x.fillStyle = '#7ae070'; x.fillRect(a - 2, b - 2, 4, 4); }
  const edge = (wx, wz, col, size) => { let [a, b] = to(wx, wz); const dx = a - W0 / 2, dy = b - W0 / 2, dd = Math.hypot(dx, dy), lim = W0 / 2 - 7; if (dd > lim) { a = W0 / 2 + dx / dd * lim; b = W0 / 2 + dy / dd * lim; }
    x.fillStyle = col; x.strokeStyle = '#1a1008'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(a, b - size); x.lineTo(a + size, b); x.lineTo(a, b + size); x.lineTo(a - size, b); x.closePath(); x.fill(); x.stroke(); };
  try { for (const q of questTargets()) edge(q.x, q.z, q.tracked ? '#ffd040' : 'rgba(255,220,120,.6)', q.tracked ? W0 / 22 : W0 / 32); } catch (e) { /* no targets */ }
  if (S.pin) edge(S.pin.x, S.pin.z, '#60c0ff', W0 / 24);
  x.restore();
  x.strokeStyle = '#b89a60'; x.lineWidth = 2; x.beginPath(); x.arc(W0 / 2, W0 / 2, W0 / 2 - 1, 0, 6.283); x.stroke();
  x.fillStyle = '#f0dca8'; x.font = `bold ${Math.round(W0 / 11)}px Georgia, serif`; x.textAlign = 'center'; x.fillText('N', W0 / 2, W0 / 10 + 2);
  const f = fwdV(), ang = Math.atan2(f.x, -f.z); x.save(); x.translate(W0 / 2, W0 / 2); x.rotate(ang); x.fillStyle = '#fff'; x.strokeStyle = '#1a1008'; x.lineWidth = 1.5; const s = W0 / 16;
  x.beginPath(); x.moveTo(0, -s * 1.4); x.lineTo(s, s); x.lineTo(0, s * 0.45); x.lineTo(-s, s); x.closePath(); x.fill(); x.stroke(); x.restore(); }
function hud(dt) {
  drawMini(dt);
  drawLock();
  if (!C() || !D) return;
  $('bhp').style.width = (P.hp / D.mhp) * 100 + '%'; $('bmp').style.width = (P.mp / D.mmp) * 100 + '%'; $('bsp').style.width = (P.sp / D.msp) * 100 + '%';
  for (const c of cmarks) placeMark(c.el, c.b);
  const qt = questTarget(); if (qt) placeMark(qMark, bearingTo(qt.x, qt.z)); else qMark.style.display = 'none';
  if (S.pin && !dun) { placeMark(pinMark, bearingTo(S.pin.x, S.pin.z)); if (Math.hypot(S.pin.x - P.pos.x, S.pin.z - P.pos.z) < 8) { S.pin = null; msg('You reach your marker.'); } } else pinMark.style.display = 'none';
  { let k = 0; const near = [];
    if (!dun) { for (const p of W.POIS) { const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z), known = !!S.found[p.id]; if (d < (known ? 450 : 220) && d > 12) if (!WD.shrines.some(s => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 20)) near.push([d, p.x, p.z, p.kind === 'dungeon' || p.dungeon ? 'dungeon' : p.kind, known]); }
      for (const s of WD.shrines) { const d = Math.hypot(s.pos.x - P.pos.x, s.pos.z - P.pos.z); if (d < 900 && d > 6) near.push([d, s.pos.x, s.pos.z, 'god', !!S.gq?.[s.god.key]]); }
      for (const T of Object.values(TW.TOWNS)) { const d = Math.hypot(T.x - P.pos.x, T.z - P.pos.z); if (d < 700 && d > 40) near.push([d, T.x, T.z, townKind(T), true]); }
      { const mv = SV('polearm'), R_ = 45 + mv * 1.6; let nv = 0; for (const v of [...WD.stream.veins.spots].filter(v => v.shown && (!v.gem || mv >= 50 || Math.hypot(v.x - P.pos.x, v.z - P.pos.z) < 40)).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))) { const d = Math.hypot(v.x - P.pos.x, v.z - P.pos.z); if (d > R_ || nv >= 3) break; if (d > 4) { near.push([d, v.x, v.z, v.gem ? 'pickgem' : 'pick', true]); nv++; } } } }
    near.sort((a, b) => a[0] - b[0]);
    for (const [d, x, z, kind, known] of near) { if (k >= pMarks.length) break; const el = pMarks[k++]; setIcon(el, kind, known); placeMark(el, bearingTo(x, z)); el.style.opacity = Math.max(0.45, 1 - d / 700); }
    for (; k < pMarks.length; k++) pMarks[k].style.display = 'none';
    // other active quests, dimmer than the tracked one
    if ((q2T -= dt) <= 0) { q2T = 0.6; q2Pos = []; const tracked = S.tracked; for (const q of TW.QUESTS) { if (q2Pos.length >= q2Marks.length) break; if (S.tq[q.id]?.state !== 'active' || 'tq:' + q.id === tracked) continue; S.tracked = 'tq:' + q.id; const t = questTarget(); S.tracked = tracked; if (t) q2Pos.push([t.x, t.z]); } }
    let j = 0; for (const [x, z] of q2Pos) placeMark(q2Marks[j++], bearingTo(x, z));
    for (; j < q2Marks.length; j++) q2Marks[j].style.display = 'none'; }
  let k = 0; const trk = trackRange(); for (const e of enemies) { if (k >= eMarks.length) break; if (e.dead || !e.mesh.parent) continue; const d = e.mesh.position.distanceTo(P.pos);
    const foe = e.mesh.visible && e.hostile && (e.state === 'chase' || (P.sightT > 0 && d < 80)), game = !foe && (e.def.wild || e.quarry) && d < trk;
    if (foe || game) { const el = eMarks[k++]; el.className = foe ? 'e' : 'e trk'; placeMark(el, bearingTo(e.mesh.position.x, e.mesh.position.z)); } }
  for (const [mk] of liveMarks) { if (k >= eMarks.length) break; if (!markRead(mk) && Math.hypot(mk.x - P.pos.x, mk.z - P.pos.z) < trk) { const el = eMarks[k++]; el.className = 'e mk'; placeMark(el, bearingTo(mk.x, mk.z)); } }
  for (; k < eMarks.length; k++) eMarks[k].style.display = 'none';
  if (targetE && targetT > 0 && !targetE.dead) { $('target').hidden = false; $('tname').textContent = `${targetE.def.name} \u00b7 level ${targetE.L}`; $('thp').style.width = Math.max(0, targetE.hp / targetE.mhp) * 100 + '%'; } else $('target').hidden = true;
  hudT -= dt; if (hudT > 0) return; hudT = 0.2;
  $('lhp').textContent = `${Math.ceil(P.hp)}/${D.mhp}`; $('lmp').textContent = `${Math.floor(P.mp)}/${D.mmp}`; $('lsp').textContent = `${Math.floor(P.sp)}/${D.msp}`;
  $('slvl').textContent = `Level ${C().lvl}${SK.canLevel(C()) ? (TOUCH ? ' (level up in menu)' : ' (press L)') : ''}`; $('xp').style.width = Math.min(100, C().lvlPts / SK.lvlNeed(C().lvl) * 100) + '%';
  $('sgold').textContent = `${S.gold} gold \u00b7 ${S.pots.hp + S.brews.filter(b => b.kind === 'potion' && b.fx.some(f => f.e === 'heal')).reduce((a, b) => a + b.n, 0)} healing`;
  $('qtext').textContent = questText();
  { const wi = wIcon(W_()), si = sIcon(SPELLS[S.spell]); if ($('iweap').dataset.s !== wi) { $('iweap').src = wi; $('iweap').dataset.s = wi; } if ($('ispell').dataset.s !== si) { $('ispell').src = si; $('ispell').dataset.s = si; } $('ispell').style.opacity = cdLeft(S.spell) > 0 ? 0.45 : 1; }
  if (TOUCH) document.querySelector('#touch [data-t="jump"]')?.classList.toggle('on', !!P.crouch);
  $('wline').textContent = `${IT.gearName(W_())}  \u00b7  ${SPELLS[S.spell].name}${cdLeft(S.spell) > 0 ? ` (${Math.ceil(cdLeft(S.spell))} s)` : ''}${P.ward > 0 ? `  \u00b7  Ward ${Math.ceil(P.ward)}` : ''}`;
  let st = ''; if (P.crouch) st += enemies.some(e => !e.dead && e.state === 'chase') ? 'Seen  ' : 'Hidden  '; if (P.slow > 0) st += 'Petrified  '; if (P.poisonT > 0) st += 'Poisoned  '; if (P.sightT > 0) st += 'Soul Sight  '; if (P.blocking) st += 'Blocking  '; for (const b of P.buffs) st += `${b.label} ${Math.ceil(b.t)}s  `; if (S.coat) st += `Poisoned blade \u00d7${S.coat.hits}  `; if (allies.length) st += allies.map(a => a.name).join(', ');
  $('status').textContent = st;
  const u = nearestUse(); $('prompt').hidden = !u; if (u) $('prompt').textContent = (TOUCH ? '' : 'E  ') + u.t;
  if (TOUCH) { const ub = document.querySelector('#touch [data-t="use"]'), uk = u ? IC.useKind(u.t) : 'none'; if (ub && ub.dataset.k !== uk) { ub.dataset.k = uk; ub.innerHTML = u ? `${IC.USE_ICON[uk]}<small>${{ talk: 'Talk', grab: 'Take', use: 'Use' }[uk]}</small>` : 'Use'; ub.classList.toggle('on', !!u); } }
}

// ---------- map ----------
// The whole of Aurenth (zoom 1) or the 1.5 km around you (zoom 2). Towns and places you have found can be travelled to.
let mapBase = null, mapZoom = 1, mapHits = [], mapSel = null, mapCur = null;
const mapK = () => { const w = $('mapc').getBoundingClientRect().width || MAPN; return clamp(MAPN / w * 0.45, 1, 2.6); }; // marks stay tappable on a small screen
const MAPN = 768;
// Every active quest's target (for both maps), cached; the tracked one is flagged.
let qAllT = 0, qAll = [];
function questTargets() {
  if (elapsed - qAllT < 1 && qAll.length) return qAll; qAllT = elapsed; const keys = ['main'], keep = S.tracked;
  for (const g of SK.GODS) { const q = S.gq?.[g.key]; if (q && q.state !== 'blessed') keys.push(g.key); }
  for (const q of TW.QUESTS) { const st = S.tq?.[q.id]; if (st && st.state !== 'complete') keys.push('tq:' + q.id); }
  if (S.bounty && S.bounty.state !== 'complete') keys.push('bounty'); for (const [g, st] of Object.entries(S.gcon || {})) if (st.c) keys.push('gcon:' + g);
  for (const id of Object.keys(S.wq || {})) keys.push('wq:' + id); if (S.hunt) keys.push('hunt'); for (const [id, q] of Object.entries(S.compQ || {})) if (q.state !== 'joined') keys.push('comp:' + id);
  if (S.kid) keys.push('kidnap'); if (rivalOf() && !S.rivalBeaten && S.rivalNote) keys.push('rival');
  qAll = []; for (const k of keys) { S.tracked = k; let t = null; try { t = questTarget(); } catch (_) {} if (t) qAll.push({ x: t.x, z: t.z, tracked: k === keep }); }
  S.tracked = keep; return qAll;
}
function drawPin(x, mx, my, k = 1) { x.save(); x.translate(mx, my); x.scale(k, k); x.fillStyle = '#1a7ad0'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(-7, -12); x.arc(0, -14, 7.5, Math.PI * 0.8, Math.PI * 0.2, false); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, -14, 2.6, 0, 7); x.fill(); x.restore(); }
function drawQuestDots(x, toM, k, clampTo) { for (const t of questTargets()) { let [mx, my] = toM(t.x, t.z); if (clampTo) { mx = clamp(mx, 12, clampTo - 12); my = clamp(my, 12, clampTo - 12); } x.fillStyle = t.tracked ? '#e0a020' : 'rgba(224,160,32,.75)'; x.strokeStyle = '#3a2410'; x.lineWidth = 2; x.beginPath(); x.arc(mx, my, (t.tracked ? 7 : 5) * k, 0, 7); x.fill(); x.stroke(); } }
// Zoom: 1x shows the whole continent; up to 8x, centred on mapC, which you drag (or pan with the right stick) to move.
const MAP_ZOOMS = [1, 1.5, 2, 3, 4, 6, 8]; let mapC = null;
const MAP_SPAN = 8000, MAP_H = MAP_SPAN / 2;
function mapView() { const span = MAP_SPAN / mapZoom; if (mapZoom === 1 || !mapC) mapC = mapZoom === 1 ? null : { x: P.pos.x, z: P.pos.z }; const c = mapC || { x: RG.LAND_X, z: RG.LAND_Z };
  if (mapC) { const lim = MAP_H - span / 2; c.x = clamp(c.x, RG.LAND_X - lim, RG.LAND_X + lim); c.z = clamp(c.z, RG.LAND_Z - lim, RG.LAND_Z + lim); } return { span, x0: c.x - span / 2, z0: c.z - span / 2 }; }
function setMapZoom(z, mx = MAPN / 2, my = MAPN / 2) { // zoom about a point on the map (the tap, cursor or centre)
  const i = MAP_ZOOMS.indexOf(mapZoom), nz = typeof z === 'number' && z < 0 ? MAP_ZOOMS[Math.max(0, i - 1)] : z === '+' ? MAP_ZOOMS[Math.min(MAP_ZOOMS.length - 1, i + 1)] : z === '-' ? MAP_ZOOMS[Math.max(0, i - 1)] : z;
  if (nz === mapZoom) return; const w = mapToWorld(mx, my), V0 = mapView(); mapZoom = nz;
  if (nz === 1) mapC = null; else { const span = MAP_SPAN / nz; mapC = { x: w.x - (mx / MAPN - 0.5) * span, z: w.z - (my / MAPN - 0.5) * span }; }
  drawMap(); const zl = $('mapzl'); if (zl) zl.textContent = mapZoom + '\u00d7';
}
function panMap(dmx, dmy) { if (mapZoom === 1) return; const V = mapView(); mapC.x -= dmx / MAPN * V.span; mapC.z -= dmy / MAPN * V.span; drawMap(); }
let mapBaseCv = null, mapDetail = null, mapDetailT = 0;
function mapDetailFor(V) { // a sharp render of the current view, made once the view has settled
  const key = `${V.x0.toFixed(0)},${V.z0.toFixed(0)},${V.span}`; if (mapDetail?.key === key) return mapDetail.cv;
  clearTimeout(mapDetailT); mapDetailT = setTimeout(() => { if (!mapOpen) return; const V2 = mapView(), k2 = `${V2.x0.toFixed(0)},${V2.z0.toFixed(0)},${V2.span}`; if (k2 !== key) return; const cv = document.createElement('canvas'); cv.width = cv.height = MAPN; cv.getContext('2d').putImageData(renderMapBase(V2), 0, 0); mapDetail = { key, cv }; drawMap(); }, 260);
  return null;
}
function renderMapBase(V) {
  const img = new ImageData(MAPN, MAPN), d = img.data, st = V.span / MAPN, col = [0, 0, 0];
  for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) {
    const wx = V.x0 + i * st, wz = V.z0 + j * st, h = H(wx, wz), sh = clamp((H(wx - st, wz - st) - h) * (0.06 * Math.min(2.5, Math.sqrt(mapZoom))) + 0.5, 0, 1), k = (j * MAPN + i) * 4;
    if (h < WATER) { const dp = clamp((WATER - h) / 30, 0, 1); d[k] = 70 - dp * 30; d[k + 1] = 100 - dp * 30; d[k + 2] = 120 - dp * 20; d[k + 3] = 255; continue; }
    RG.groundColor(wx, h, wz, 0.95, W.roadD(wx, wz) < st * 0.9 + 1.5 ? 0.9 : 0, col);
    const f = 0.55 + sh * 0.8, g = c => Math.min(255, Math.pow(c, 1 / 2.2) * 255 * f);
    d[k] = 0.55 * g(col[0]) + 0.45 * 200; d[k + 1] = 0.55 * g(col[1]) + 0.45 * 186; d[k + 2] = 0.55 * g(col[2]) + 0.45 * 150; d[k + 3] = 255;
  }
  return img;
}
function drawMap() {
  const c = $('mapc'), x = c.getContext('2d'), V = mapView();
  if (!mapBase) { const z0 = mapZoom; mapZoom = 1; mapBase = renderMapBase(mapView()); mapZoom = z0; mapBaseCv = document.createElement('canvas'); mapBaseCv.width = mapBaseCv.height = MAPN; mapBaseCv.getContext('2d').putImageData(mapBase, 0, 0); }
  if (mapZoom === 1) x.putImageData(mapBase, 0, 0);
  else { const det = mapDetailFor(V); if (det) x.drawImage(det, 0, 0); else { const s0 = MAPN / MAP_SPAN, sx = (V.x0 - (RG.LAND_X - MAP_H)) * s0, sy = (V.z0 - (RG.LAND_Z - MAP_H)) * s0, sw = V.span * s0; x.imageSmoothingEnabled = true; x.drawImage(mapBaseCv, sx, sy, sw, sw, 0, 0, MAPN, MAPN); } }
  const toM = (wx, wz) => [((wx - V.x0) / V.span) * MAPN, ((wz - V.z0) / V.span) * MAPN];
  mapHits = []; x.textAlign = 'center';
  if (mapZoom === 1) { x.font = 'italic 600 15px Cinzel, serif'; x.fillStyle = 'rgba(40,24,10,.55)'; for (const R of RG.REGIONS) { const i = RG.REGIONS.indexOf(R), cx = ((i % 3) - 1) * RG.CELL, cz = (Math.floor(i / 3) - 1) * RG.CELL, [mx, my] = toM(cx, cz + (R.key === 'vale' ? 420 : 0)); x.fillText(R.name, mx, my); } }
  x.font = '600 11px Cinzel, serif';
  for (const p of W.POIS) { if (!S.found[p.id] && !p.core) continue; const [mx, my] = toM(p.x, p.z); if (mx < 0 || my < 0 || mx > MAPN || my > MAPN) continue;
    const cl = poiCleared(p); x.fillStyle = p.kind === 'dungeon' ? '#3a1a4a' : p.kind === 'shrine' ? '#1a4a6a' : cl ? '#6a6a5a' : '#6a2010'; mapPoiIcon(x, p, mx, my, (p.landmark ? 5.5 : 4.2) * mapK(), x.fillStyle);
    if (mapZoom >= 2 || p.landmark) { x.fillStyle = '#2a1808'; x.fillText(p.name, mx, my - 7); } mapHits.push({ mx, my, name: p.name, x: p.x, z: p.z, kind: p.kind }); }
  x.font = '700 13px Cinzel, serif';
  for (const T of Object.values(TW.TOWNS)) { const [mx, my] = toM(T.x, T.z); if (mx < 0 || my < 0 || mx > MAPN || my > MAPN) continue; { const q = 6 * mapK(); const fs = x.fillStyle; mapTownIcon(x, T, mx, my, q); x.fillStyle = fs; } x.fillText(T.name, mx, my - 10); mapHits.push({ mx, my, name: T.name, x: T.x + 3, z: T.z + 8, town: 1 }); }
  for (const [k, pl] of EXTRA_PLACES) { if (!S.found['pl:' + k]) continue; const [mx, my] = toM(pl.x, pl.z); x.fillStyle = '#4a3a1a'; x.beginPath(); x.arc(mx, my, 3.5, 0, 7); x.fill(); if (mapZoom >= 2) { x.fillStyle = '#2a1808'; x.fillText(pl.name, mx, my - 7); } mapHits.push({ mx, my, name: pl.name, x: pl.x, z: pl.z }); }
  const [rx, ry] = toM(RING.x, RING.z); mapHits.push({ mx: rx, my: ry, name: 'the Pantheon Ring', x: RING.x, z: RING.z + 26 });
  const mk = mapK(); drawQuestDots(x, toM, mk); if (S.pin) { const [mx, my] = toM(S.pin.x, S.pin.z); drawPin(x, mx, my, mk); }
  if (mapSel) { const [mx, my] = toM(mapSel.x, mapSel.z); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(mx, my, 11 * mk, 0, 7); x.stroke(); }
  if (mapCur) { x.strokeStyle = '#1a1008'; x.lineWidth = 2; x.beginPath(); x.moveTo(mapCur.mx - 14, mapCur.my); x.lineTo(mapCur.mx + 14, mapCur.my); x.moveTo(mapCur.mx, mapCur.my - 14); x.lineTo(mapCur.mx, mapCur.my + 14); x.stroke(); }
  mapList();
  const pp = dun ? dun.back : P.pos, [px, py] = toM(pp.x, pp.z); x.save(); x.translate(px, py); x.rotate(-S.yaw); x.fillStyle = '#c01818'; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 8); x.lineTo(-7, 8); x.closePath(); x.fill(); x.strokeStyle = '#fff'; x.stroke(); x.restore();
}
// ---------- fog of war: 512 x 512 cells of 12 m; a cell clears when you come within about 70 m ----------
const FOGN = 512, FOGC = (HALF * 2) / FOGN; let FOG = new Uint8Array(FOGN * FOGN / 8), fogT = 0;
const fogGet = (i, j) => (FOG[(j * FOGN + i) >> 3] >> ((j * FOGN + i) & 7)) & 1;
function revealFog(x, z, r = 70) { const ci = Math.floor((x + HALF) / FOGC), cj = Math.floor((z + HALF) / FOGC), n = Math.ceil(r / FOGC);
  for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { if (i < 0 || j < 0 || i >= FOGN || j >= FOGN || (i - ci) ** 2 + (j - cj) ** 2 > n * n) continue; const b = j * FOGN + i; FOG[b >> 3] |= 1 << (b & 7); } }
function fogExplored() { let n = 0; for (const v of FOG) { let x = v; while (x) { n += x & 1; x >>= 1; } } return n / (FOGN * FOGN); }
const fogPack = () => { let s = ''; for (let i = 0; i < FOG.length; i += 8192) s += String.fromCharCode(...FOG.subarray(i, i + 8192)); return btoa(s); };
function fogUnpack(b) { FOG = new Uint8Array(FOGN * FOGN / 8); if (!b) return; try { const s = atob(b); for (let i = 0; i < Math.min(s.length, FOG.length); i++) FOG[i] = s.charCodeAt(i); } catch (e) { /* old or damaged save: start unexplored */ } }
// fog drawn over a map view: dark parchment where unexplored, soft at the edges
function drawFog(x, V, N, dark = 'rgba(46,34,20,0.94)') {
  const fc = document.createElement('canvas'), cells = Math.max(8, Math.ceil(V.span / FOGC)); fc.width = fc.height = cells; const fx = fc.getContext('2d'), img = fx.createImageData(cells, cells);
  const i0 = (V.x0 + HALF) / FOGC, j0 = (V.z0 + HALF) / FOGC, k = V.span / FOGC / cells;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const gi = Math.floor(i0 + i * k), gj = Math.floor(j0 + j * k), o = (j * cells + i) * 4, seen = !(gi >= 0 && gj >= 0 && gi < FOGN && gj < FOGN) || fogGet(gi, gj); img.data[o + 3] = seen ? 0 : 255; }
  fx.putImageData(img, 0, 0); const mc = document.createElement('canvas'); mc.width = mc.height = N; const mx = mc.getContext('2d'); mx.imageSmoothingEnabled = true; mx.filter = `blur(${Math.max(2, N / cells * 0.6)}px)`; mx.drawImage(fc, 0, 0, N, N);
  mx.globalCompositeOperation = 'source-in'; mx.fillStyle = dark; mx.fillRect(0, 0, N, N); x.drawImage(mc, 0, 0);
}
function drawLocalMap() {
  const c = $('lmap'); if (!c) return; const x = c.getContext('2d'), N = 320, span = 400;
  if (dun) { x.fillStyle = '#2a2016'; x.fillRect(0, 0, 640, 640); x.fillStyle = '#e8d8b0'; x.font = '600 20px Cinzel, serif'; x.textAlign = 'center'; x.fillText(`Inside ${dun.d.name}`, 320, 300); x.font = '15px Georgia, serif'; x.fillText('No light to map by. Find the way out.', 320, 330); return; }
  const V = { span, x0: P.pos.x - span / 2, z0: P.pos.z - span / 2 }, img = new ImageData(N, N), d = img.data, st = span / N, col = [0, 0, 0];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = V.x0 + i * st, wz = V.z0 + j * st, h = H(wx, wz), k = (j * N + i) * 4, sh = clamp((H(wx - st, wz - st) - h) * 0.35 + 0.5, 0, 1);
    if (h < WATER) { d[k] = 66; d[k + 1] = 96; d[k + 2] = 118; d[k + 3] = 255; continue; }
    RG.groundColor(wx, h, wz, 0.95, W.roadD(wx, wz) < 2.5 ? 0.95 : 0, col); const f = 0.5 + sh * 0.9, g = c2 => Math.min(255, Math.pow(c2, 1 / 2.2) * 255 * f);
    d[k] = 0.6 * g(col[0]) + 0.4 * 200; d[k + 1] = 0.6 * g(col[1]) + 0.4 * 186; d[k + 2] = 0.6 * g(col[2]) + 0.4 * 150; d[k + 3] = 255; }
  const base = document.createElement('canvas'); base.width = base.height = N; base.getContext('2d').putImageData(img, 0, 0);
  x.imageSmoothingEnabled = true; x.drawImage(base, 0, 0, 640, 640);
  const toM = (wx, wz) => [((wx - V.x0) / span) * 640, ((wz - V.z0) / span) * 640], vis = (mx, my) => mx > -20 && my > -20 && mx < 660 && my < 660;
  x.textAlign = 'center'; x.font = '600 12px Cinzel, serif';
  for (const p of W.POIS) { if (!S.found[p.id] && !p.core) continue; const [mx, my] = toM(p.x, p.z); if (!vis(mx, my)) continue; x.fillStyle = p.kind === 'dungeon' ? '#3a1a4a' : p.kind === 'shrine' ? '#1a4a6a' : poiCleared(p) ? '#6a6a5a' : '#6a2010'; mapPoiIcon(x, p, mx, my, 7, x.fillStyle); x.fillStyle = '#2a1808'; x.fillText(p.name, mx, my - 10); }
  for (const s of WD.shrines) { const [mx, my] = toM(s.pos.x, s.pos.z); if (!vis(mx, my)) continue; mapPoiIcon(x, { kind: 'god' }, mx, my, 7, S.gq?.[s.god.key] ? '#ffc830' : 'rgba(255,200,48,.45)'); }
  for (const T of Object.values(TW.TOWNS)) { const [mx, my] = toM(T.x, T.z); if (!vis(mx, my)) continue; mapTownIcon(x, T, mx, my, 9); x.fillStyle = '#2a1808'; x.font = '700 14px Cinzel, serif'; x.fillText(T.name, mx, my - 12); x.font = '600 12px Cinzel, serif'; }
  for (const n of TW.NPCS || []) { if (!n.pos) continue; }
  for (const e of enemies) { if (e.dead || !e.mesh.visible || !e.hostile) continue; const [mx, my] = toM(e.mesh.position.x, e.mesh.position.z); if (!vis(mx, my) || e.mesh.position.distanceTo(P.pos) > 60) continue; x.fillStyle = '#b02010'; x.beginPath(); x.arc(mx, my, 3, 0, 7); x.fill(); }
  drawFog(x, V, 640);
  drawQuestDots(x, toM, 1, 640); if (S.pin) { const [mx, my] = toM(S.pin.x, S.pin.z); drawPin(x, clamp(mx, 12, 628), clamp(my, 26, 628)); }
  const qt = questTarget(); if (qt) { let [mx, my] = toM(qt.x, qt.z); const off = !vis(mx, my); mx = clamp(mx, 14, 626); my = clamp(my, 14, 626); x.fillStyle = '#e0a020'; x.beginPath(); x.arc(mx, my, off ? 6 : 8, 0, 7); x.fill(); x.strokeStyle = '#3a2410'; x.lineWidth = 2; x.stroke(); }
  x.save(); x.translate(320, 320); x.rotate(-S.yaw); x.fillStyle = '#c01818'; x.beginPath(); x.moveTo(0, -13); x.lineTo(8, 9); x.lineTo(-8, 9); x.closePath(); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); x.restore();
  x.fillStyle = '#2a1808'; x.font = '700 16px Cinzel, serif'; x.fillText('N', 620, 24); x.strokeStyle = 'rgba(42,24,8,.6)'; x.lineWidth = 2; x.strokeRect(1, 1, 638, 638);
  x.fillStyle = 'rgba(240,224,192,.85)'; x.fillRect(12, 606, 150, 22); x.fillStyle = '#2a1808'; x.font = '12px Georgia, serif'; x.textAlign = 'left'; x.fillText(`${RG.regionAt(P.pos.x, P.pos.z).name ?? ''}`, 18, 621);
}
function drawWorldMapTab() {
  const c = $('wmap'); if (!c) return; const z0 = mapZoom; mapZoom = 1; drawMap(); mapZoom = z0;
  const x = c.getContext('2d'); x.drawImage($('mapc'), 0, 0); drawFog(x, mapView(), 768, 'rgba(70,52,30,0.55)');
  c.onclick = e => { e.stopPropagation(); closeUI(); toggleMap(); };
}
function statsHTML() { return statsHTML0() + repHTML(); }
function repHTML() { // standing with each town, bounties, the arena and your companions
  const rows = TOWN_KEYS().filter(t => repOf(t) || S.crime?.[t]).map(t => { const v = repOf(t); return `<div class="sk"><span>${esc(TW.TOWNS[t].name)}${S.crime?.[t] ? ` <em style="color:#c03020">bounty ${S.crime[t]} gold</em>` : ''}</span><b>${v >= 100 ? 'Hero' : v >= 50 ? 'Friend' : v <= -40 ? 'Hated' : v < 0 ? 'Distrusted' : 'Known'} (${v})</b></div>`; }).join('');
  const ar = S.arena?.wins ? `<div class="sk"><span>Bloodsand Arena</span><b>${S.arena.rank >= ARENA_RANKS.length ? 'the Undying' : S.arena.rank ? ARENA_RANKS[S.arena.rank - 1] : 'unranked'} \u00b7 ${S.arena.wins} wins</b></div>` : '';
  const fm = S.fam && (S.fam.spouses.length || S.fam.kids.length) ? `<div class="sk"><span>Household${S.fam.home ? ` in ${esc(TW.TOWNS[S.fam.home]?.name || '')}` : ''}</span><b>${S.fam.spouses.map(x => esc(x.name)).join(', ') || 'no spouse'}${S.fam.kids.length ? `; children: ${S.fam.kids.map(k => esc(k.name)).join(', ')}` : ''}</b></div>` : '';
  const held = Object.keys(S.held || {}).length ? `<div class="sk"><span>Held by the Wolfshead Band</span><b>${Object.keys(S.held).map(k => esc(TW.TOWNS[k]?.name || k)).join(', ')}</b></div>` : '';
  const crownRow = S.dark ? `<div class="sk"><span><b style="color:#a01818">${darkTitle()}</b></span><b>took the throne on day ${S.dark.day}</b></div>` : S.crown ? `<div class="sk"><span><b>${royalTitle()} of Aurenth</b></span><b>crowned on day ${S.crown.day}</b></div>` : (Object.keys(S.lord || {}).length ? `<div class="sk"><span>Road to the crown</span><b>lands ${crownCheck().lords}/${RG.REGIONS.length} \u00b7 renown ${crownRenown()}/${CROWN_NEED.king}</b></div>` : '');
  const lords = Object.values(S.lord || {}).map(l => `<div class="sk"><span>${lordTitle()} of ${esc(TW.TOWNS[l.seat]?.name || '')}</span><b>taxes ${['low', 'fair', 'high'][l.tax]} \u00b7 walls ${l.up.walls}, guard ${l.up.guards}, market ${l.up.market}</b></div>`).join('');
  const caps = capList().length ? `<div class="sk"><span>Captives in the Wolfshead pens</span><b>${capList().length}</b></div>` : '', kid = S.kid ? `<div class="sk"><span style="color:#c03020">${esc(S.kid.who.name)} is held for ransom</span><b>${S.kid.ransom} gold</b></div>` : '';
  const cp = crownRow + kid + lords + caps + fm + held + (S.comp ? `<div class="sk"><span>Companion</span><b>${esc(compDef(S.comp.id).name)}</b></div>` : '') + (S.pet ? `<div class="sk"><span>Tamed beast</span><b>${esc(S.pet.name)}</b></div>` : '');
  return `<h4>Reputation and companions</h4><p class="note">Quests and camp contracts raise a town's opinion of you; crimes lower it and set a bounty that the watch will collect. Friends (50) and Heroes (100) of a town pay less; the hated pay more and some shops refuse them. Weather now: ${esc(wxNow().name)}.</p>${rows || '<p class="note">No town knows you well yet.</p>'}${ar}${cp}`;
}
function statsHTML0() {
  const c = C(), gs = gearStats(), w = W_(), st = S.stats || {}, fx = D.fx || {}, pc = v => `${Math.round((v || 0) * 100)}%`;
  const found = W.POIS.filter(p => !p.core && S.found[p.id]).length, total = W.POIS.filter(p => !p.core).length, done = Object.values(S.tq || {}).filter(q => q.state === 'complete').length;
  const row = (a, b) => `<div class="sk"><span>${a}</span><b>${b}</b></div>`;
  return `<h4>${esc(c.name)} the ${lvlTitle(c.lvl)}, level ${c.lvl} ${esc(M.RACES[c.race].name)} \u00b7 ${esc(DF().name)} difficulty</h4><p class="note">Next level: ${(Math.floor(c.lvlPts * 4) / 4).toFixed(2)} of ${SK.lvlNeed(c.lvl)} points. Endurance and Strength raise health; Intelligence and Willpower raise magicka; Endurance, Agility and Strength raise stamina; Willpower and Intelligence speed magicka; Endurance and Agility speed stamina; Luck raises crits and the quality of loot.</p><div class="attrs">` +
    row('Curiosities found', `${curioCount()} of ${CURIO_IDS.length}`) + row('Health', `${Math.round(P.hp)} / ${D.mhp}`) + row('Magicka', `${Math.round(P.mp)} / ${D.mmp}`) + row('Stamina', `${Math.round(P.sp)} / ${D.msp}`) + row('Health regeneration', `${(0.4 + bless('regen') * 0.3 + (fx.regen || 0)).toFixed(1)} / s`) + row('Magicka regeneration', `${D.mregen.toFixed(1)} / s`) + row('Stamina regeneration', `${D.sregen.toFixed(1)} / s`) + row('Luck for loot', Math.round(D.luck)) + row('Armor rating', Math.round(gs.armor)) +
    row(`Weapon damage (${esc(w.name)})`, Math.round(weaponDamage(w))) + row('Critical chance', pc(D.crit)) + row('Move speed', D.speed.toFixed(1)) + row('Carried gold', S.gold) +
    row('Fire / frost / shock resist', `${pc(fx.fireRes)} / ${pc(fx.frostRes)} / ${pc(fx.shockRes)}`) + row('Poison resist', pc(fx.poisonRes)) + row('Blessings', (c.blessings || []).length) + row('Spells cost', pc(1 - (fx.spellCost || 0))) +
    `</div><h4>Attributes</h4><div class="attrs">`;
}
function statsTail() {
  const st = S.stats || {}, found = W.POIS.filter(p => !p.core && S.found[p.id]).length, total = W.POIS.filter(p => !p.core).length, done = Object.values(S.tq || {}).filter(q => q.state === 'complete').length, row = (a, b) => `<div class="sk"><span>${a}</span><b>${b}</b></div>`;
  const pks = SK.perksOf(C());
  return `<h4>Perks earned (${pks.length} of ${SK.SKILLS.length * 4})</h4>${pks.length ? `<div class="attrs">${pks.map(p => `<div class="sk"><span>${esc(p.name)}<small>${esc(SK.SKILL[p.skill].name)} ${p.at}: ${esc(p.text)}</small></span></div>`).join('')}</div>` : '<p class="note">Raise any skill to 25 for its first perk.</p>'}<h4>Records</h4><div class="attrs">${row('Experience from battle', Math.round((st.bxp || 0) * 100) / 100 + ' points')}${row('Days in Aurenth', S.days || 0)}${row('Quests completed', done)}${row('Places found', `${found} of ${total}`)}${row('Land explored', Math.round(fogExplored() * 1000) / 10 + '%')}${row('Foes slain', st.kills || 0)}${row('Bosses and named foes slain', st.named || 0)}${row('Dungeons cleared', Object.values(S.dun || {}).filter(d => d.cleared).length)}${row('Items crafted', st.crafted || 0)}</div>`;
}
// A spot near (x, z) with no awake foe within 45 m and no elder within 150 m; tries rings further out.
function safeNear(x, z) {
  const bad = (px, pz) => H(px, pz) < W.WATER + 0.5 || enemies.some(e => !e.dead && e.hostile && Math.hypot(e.mesh.position.x - px, e.mesh.position.z - pz) < (e.elder ? 150 : 45)) || W.POIS.some(p => p.elder && !S.elders?.[p.id] && Math.hypot(p.x - px, p.z - pz) < 160);
  if (!bad(x, z)) return [x, z];
  for (let r = 30; r <= 300; r += 30) for (let a = 0; a < 8; a++) { const px = x + Math.sin(a * 0.785) * r, pz = z + Math.cos(a * 0.785) * r; if (!bad(px, pz)) return [px, pz]; }
  return null;
}
function inCombat() { return enemies.some(e => !e.dead && e.state === 'chase' && e.mesh.position.distanceTo(P.pos) < 60); }
// Arrive on dry, open ground outside any camp or lair that is still held, and well clear of an elder beast.
function travelSpot(h) {
  const held = W.POIS.filter(p => p.types?.length && !poiCleared(p) && Math.hypot(p.x - h.x, p.z - h.z) < 400);
  const ok = (x, z) => { const y = H(x, z); if (y < W.WATER + 0.6 || !RG.onLand(x, z)) return false; let s = 0; for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) s = Math.max(s, Math.abs(H(x + dx, z + dz) - y)); if (s > 2.2) return false;
    return !held.some(p => Math.hypot(p.x - x, p.z - z) < (p.elder ? 170 : 45)); };
  for (const r of [6, 20, 50, 80, 120, 180, 240, 300]) for (let i = 0; i < 16; i++) { const a = i * 0.3927 + r, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r; if (ok(x, z)) return [x, z]; }
  return W.spotNear(h.x, h.z, 6);
}
function fastTravel(h) {
  if (dun) return msg('You cannot travel from inside a dungeon.');
  if (inCombat()) return msg('You cannot travel while enemies are near.');
  const dist = Math.hypot(h.x - P.pos.x, h.z - P.pos.z), hours = Math.min(30, dist / 4.5 / 60); // a brisk walk, with stops
  const [x, z] = travelSpot(h); P.pos.set(x, H(x, z) + 0.3, z); P.vy = 0; mapSel = null;
  S.hour += hours; while (S.hour >= 24) { S.hour -= 24; S.days++; regrow(); }
  for (const [k, ents] of live) for (const e of ents) removeEnemy(e); live.clear();
  WD.stream.update(x, z, 0, true); WD.places.update(x, z); WD.updateTowns(x, z); lastGrass.set(1e9, 1e9); envClock = 0;
  msg(`You travel to ${h.name}. ${Math.max(1, Math.round(hours))} hours pass.`); if (mapOpen) toggleMap(); autoSave('travel');
}
function mapClick(ev) {
  const c = $('mapc'), r = c.getBoundingClientRect(); mapAt((ev.clientX - r.left) / r.width * MAPN, (ev.clientY - r.top) / r.height * MAPN, Math.max(14, 18 * MAPN / r.width));
}
function mapToWorld(mx, my) { const V = mapView(); return { x: V.x0 + mx / MAPN * V.span, z: V.z0 + my / MAPN * V.span }; }
function mapAt(mx, my, rad = 20) { // pick the nearest place within reach of the tap; otherwise offer a marker there
  let best = null, bd = rad; for (const h of mapHits) { const d = Math.hypot(h.mx - mx, h.my - my); if (d < bd) { bd = d; best = h; } }
  if (best) return mapSelect(best);
  const w = mapToWorld(mx, my); mapSel = null; $('mapinfo').innerHTML = `Mark this spot? <button id="mappin">Place marker</button>${S.pin ? ' <button id="mapunpin">Remove marker</button>' : ''} <button id="mapclose">Close</button>`;
  $('mappin').onclick = e => { e.stopPropagation(); S.pin = { x: w.x, z: w.z }; msg('Marker placed. It shows on both maps and your compass.'); drawMap(); mapIdle(); }; bindMapButtons(); padFocus = 0; drawMap(); focusMapBtn('mappin');
}
function mapSelect(h) {
  mapSel = h; const d = Math.hypot(h.x - P.pos.x, h.z - P.pos.z);
  $('mapinfo').innerHTML = `${esc(h.name)} (${d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'}) <button id="mapgo">Travel</button> <button id="mappin">Mark</button>${S.pin ? ' <button id="mapunpin">Remove marker</button>' : ''} <button id="mapclose">Close</button>`;
  $('mapgo').onclick = e => { e.stopPropagation(); fastTravel(h); }; $('mappin').onclick = e => { e.stopPropagation(); S.pin = { x: h.x, z: h.z }; msg(`Marker placed on ${h.name}.`); drawMap(); mapSelect(h); };
  bindMapButtons(); padFocus = 0; drawMap(); focusMapBtn('mapgo');
}
function focusMapBtn(id) { const bs = [...$('map').querySelectorAll('button:not([disabled])')].filter(b => b.offsetParent); const i = bs.indexOf($(id)); if (i >= 0) padFocus = i; }
function mapIdle() { const pad = [...(navigator.getGamepads?.() || [])].some(Boolean); $('mapinfo').innerHTML = `${pad ? 'Pick a place from the list with the d-pad and A, or move the cross with the left stick and press X. ' : ''}Tap a place or pick one from the list to travel. Tap empty ground to place a marker.${S.pin ? ' <button id="mapunpin">Remove marker</button>' : ''} <button id="mapclose">Close</button>`; bindMapButtons(); }
// The list beside the map: every place you can travel to, nearest first, big enough to tap or pick with a controller.
let mapListKey = '';
function mapList() {
  const el = $('maplist'); if (!el) return; const seen = new Set(), L = mapHits.filter(h => !seen.has(h.name) && seen.add(h.name)).map(h => [Math.hypot(h.x - P.pos.x, h.z - P.pos.z), h]).sort((a, b) => a[0] - b[0]);
  const key = L.map(([, h]) => h.name).join('|') + mapZoom; if (key === mapListKey) return; mapListKey = key;
  el.innerHTML = `<b>Places (${L.length})</b>` + L.map(([d, h], i) => `<button data-mi="${i}">${esc(h.name.replace(/^the /, 'The '))}<small>${d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'}</small></button>`).join('');
  el.querySelectorAll('[data-mi]').forEach(b => b.onclick = e => { e.stopPropagation(); mapSelect(L[+b.dataset.mi][1]); });
}
function bindMapButtons() { const u = $('mapunpin'); if (u) u.onclick = e => { e.stopPropagation(); S.pin = null; msg('Marker removed.'); drawMap(); mapIdle(); };  $('mapclose').onclick = e => { e.stopPropagation(); toggleMap(); }; }

// ---------- world update ----------
let dunLT = 0, visitT = 0, lastTown = null, poiT = 0, lastRegion = null;
// Hide static scenery groups that are far past the fog (they would still cost draw calls).
const _cb = new THREE.Box3(), CULL_FAR = 950, CULL_NEAR = 880;
function cullFar() {
  const dyn = new Set(); for (const e of enemies) dyn.add(e.mesh); for (const a of allies) if (a.e) dyn.add(a.e.mesh); for (const n of WD.npcs) dyn.add(n.mesh);
  for (const ch of scene.children) {
    if (!ch.isGroup || ch === WD.stream.group || ch.userData.ccSkip || dyn.has(ch)) continue;
    let c = ch.userData.cc;
    if (!c) { if (!ch.visible) continue; _cb.setFromObject(ch); if (_cb.isEmpty()) continue; c = _cb.getBoundingSphere(new THREE.Sphere()); if (c.radius > 500) { ch.userData.ccSkip = 1; continue; } ch.userData.cc = c; }
    const d = Math.hypot(c.center.x - P.pos.x, c.center.z - P.pos.z) - c.radius;
    if (d > CULL_FAR && ch.visible) { ch.visible = false; ch.userData.cfHidden = 1; }
    else if (d < CULL_NEAR && ch.userData.cfHidden) { ch.visible = true; ch.userData.cfHidden = 0; }
  }
}
function regrow() { for (const [i, t] of Object.entries(S.picked)) if (S.days + S.hour / 24 - t >= 2) { delete S.picked[i]; const sp = WD.plants.spots.find(s => s.id === i); if (sp) WD.plants.setShown(sp, true); } }
// ---------- lamplight ----------
// Every lamp, fire and glowing creature is a glow source. The nearest twelve paint warm pools on the ground (a few
// uniforms in the ground shader); the nearest few also get one of the four real lights, which dungeons use for torches.
// Lanterns are lit from dusk to dawn; fires burn always but show most at night. (Lighting after The Hollow Crown II.)
const GL_CAND = [], glowLitK = () => clamp((0.45 - (rig.dayF ?? 1)) / 0.3, 0, 1);
let glowPick = 0, glowSel = [];
function glowCandidates() {
  GL_CAND.length = 0; const px = P.pos.x, pz = P.pos.z, take = (g, f = 1) => { const d = Math.hypot(g.x - px, g.z - pz); if (d < 110 && g.k > 0) GL_CAND.push({ g, d, f }); };
  for (const g of W.GLOWS) take(g);
  for (const o of WD.places.live.values()) for (const g of o.glows || []) take(g);
  for (const e of enemies) if (e.glow && !e.dead && e.mesh.visible) { const p = e.mesh.position; take({ x: p.x, y: p.y + e.cy, z: p.z, c: e.glow.c, r: e.glow.r, k: e.glow.k, mob: e }); }
  GL_CAND.sort((a, b) => a.d - b.d); return GL_CAND;
}
function updateGlow(dt) {
  const night = glowLitK(); W.LAMP_GLASS.emissiveIntensity = 0.25 + night * 5.5;
  const U = E.GLOW, n = E.GLOW_N;
  if (dun) { for (let i = 0; i < n; i++) U.p.value[i].set(0, -1e5, 0, 1); for (const L of torchLights) { L.distance = 26; L.decay = 1.6; } return; }
  if ((glowPick -= dt) <= 0) { glowPick = 0.25; glowSel = glowCandidates().slice(0, n); }
  for (const s of glowSel) if (s.g.mob) { const e = s.g.mob; if (e.dead || !e.mesh.visible) s.g.k = 0; else { const p = e.mesh.position; s.g.x = p.x; s.g.y = p.y + e.cy; s.g.z = p.z; } }
  for (let i = 0; i < n; i++) { const s = glowSel[i]; if (!s) { U.p.value[i].set(0, -1e5, 0, 1); continue; } const g = s.g;
    const fl = g.fire ? 0.85 + Math.sin(elapsed * 13 + g.x) * 0.1 + Math.sin(elapsed * 7.3 + g.z) * 0.07 : 1, k = g.k * fl * (g.mob ? 0.35 + night * 0.65 : g.fire ? 0.25 + night * 0.75 : night);
    U.p.value[i].set(g.x, g.y, g.z, g.r); U.c.value[i].set(g.c[0] * k, g.c[1] * k, g.c[2] * k); }
  // the real lights: the nearest four sources within 45 m (outside dungeons only)
  for (let i = 0; i < torchLights.length; i++) { const L = torchLights[i], s = glowSel[i]; if (!s || s.d > 45) { L.intensity = 0; continue; } const g = s.g;
    const fl = g.fire ? 0.85 + Math.sin(elapsed * 13 + g.x) * 0.1 : 1, k = g.k * fl * (g.mob ? 0.35 + night * 0.65 : g.fire ? 0.3 + night * 0.7 : night);
    L.position.set(g.x, g.y + 0.3, g.z); L.color.setRGB(g.c[0], g.c[1], g.c[2]); L.distance = g.r * 2; L.decay = 1.8; L.intensity = 9 * k * clamp(1.3 - s.d / 45, 0, 1); }
}
function updateWorld(dt) {
  curioUpdate(dt);
  updateMarks(dt); updateCompanionsWorld(dt); updateWatch(dt); updateGuards(dt); updateNameTags(dt); updateFamily(dt); updateSiege(dt); outlawUpdate(); updateArenaWorld(); updateArena();
  if (!dun && (fogT -= dt) <= 0) { fogT = 0.4; revealFog(P.pos.x, P.pos.z); }
  const h0 = S.hour; S.hour = (S.hour + dt * (24 / 720)) % 24; if (S.hour < h0) { S.days = (S.days || 0) + 1; regrow(); }
  rig.setHour(S.hour); rig.follow(P.pos);
  if (dun) { scene.environment = null; rig.sun.intensity = 0; rig.hemi.intensity = 1.0; rig.hemi.color.set(0xa8a0a0); scene.fog.color.set(dun.B.look.fog); scene.fog.density = 0.03; rig.sky.visible = rig.clouds.visible = rig.stars.visible = false; water.visible = false; handLight.position.set(P.pos.x, P.pos.y + 2.2, P.pos.z); handLight.intensity = 70;
    if ((dunLT -= dt) <= 0) { dunLT = 0.4; dun.B.torches.map(t => [t, t.distanceToSquared(P.pos)]).sort((a, b) => a[1] - b[1]).slice(0, 4).forEach(([t], i) => { torchLights[i].position.copy(t); torchLights[i].intensity = dun.arena ? 55 : dun.bld ? 16 : 60; }); } }
  else { if (!scene.environment) scene.environment = envTex; scene.fog.density = 0.0014; rig.sky.visible = rig.clouds.visible = rig.stars.visible = true; water.visible = true; }
  updateWeather(dt);
  water.position.x = Math.round(P.pos.x / 48) * 48; water.position.z = Math.round(P.pos.z / 48) * 48; seabed.position.x = water.position.x; seabed.position.z = water.position.z;
  envClock -= dt; if (envClock <= 0 && !dun) { envClock = 8; envTex = rig.updateEnv(); scene.environment = envTex; water.material.envMap = envTex; }
  WD.stream.update(P.pos.x, P.pos.z, TOUCH ? 4 : 6);
  poiT -= dt; if (poiT <= 0) { poiT = 0.5; if (!dun) { WD.places.update(P.pos.x, P.pos.z); WD.updateTowns(P.pos.x, P.pos.z); WD.rests?.update(P.pos.x, P.pos.z); } updatePOIs(); cullFar(); }
  for (const o of WD.places.live.values()) { if (o.flame) o.flame.scale.y = 1 + Math.sin(elapsed * 11 + o.p.x) * 0.15; if (o.orb) o.orb.rotation.y += dt; }
  for (const T of WD.townPlans) if (T.flame) T.flame.scale.y = 1 + Math.sin(elapsed * 10 + T.T.x) * 0.15;
  for (let i = 0; i < W.FLAMES.length; i++) W.FLAMES[i].scale.y = 1 + Math.sin(elapsed * 10.5 + i * 1.7) * 0.15;
  updateGlow(dt);
  water.material.normalMap.offset.set(elapsed * 0.01, elapsed * 0.006);
  if (Math.hypot(P.pos.x - lastGrass.x, P.pos.z - lastGrass.y) > 6) { lastGrass.set(P.pos.x, P.pos.z); grass.place(P.pos.x, P.pos.z, TOUCH ? 30 : 42, H, grassOk, TOUCH ? 0.8 : 0.6, grassTint); }
  grass.tick(elapsed);
  for (const f of [WD.fire, ...(WD.fires || [])]) { f.light.intensity = 16 + Math.sin(elapsed * 13) * 3 + Math.sin(elapsed * 7.3) * 2; f.flame.scale.y = 1 + Math.sin(elapsed * 11) * 0.12; }
  const fern = WD.plants.types.fernflower; if (fern) for (const im of fern) im.visible = rig.dayF < 0.35;
  const tb = WD.fetch.tablet; if (tb.glow.visible) tb.glow.material.opacity = 0.15 + Math.sin(elapsed * 2.5) * 0.1;
  visitT -= dt; if (visitT <= 0) { visitT = 1; for (const q of TW.QUESTS) { const st = S.tq[q.id]; if (q.kind !== 'visit' || st?.state !== 'active') continue;
    for (const pk of q.places) { const pl = TW.PLACES[pk]; if (!st.v.includes(pk) && Math.hypot(P.pos.x - pl.x, P.pos.z - pl.z) < (pl.landmark ? 30 : 18)) { st.v.push(pk); msg(`${q.title}: you take in ${pl.name}.`, 'gold'); } }
    if (q.places.every(pk => st.v.includes(pk))) { st.state = 'ready'; msg(`${q.title}: return to ${TW.npcName(q.giver)}.`, 'gold'); } }
    if (!dun) { const rk = RG.regionKeyAt(P.pos.x, P.pos.z); if (rk !== lastRegion) { if (lastRegion) { const R = RG.REGIONS.find(r => r.key === rk); msg(`${R.name}. ${R.blurb}`, 'gold'); } lastRegion = rk; } }
    for (const T of Object.values(TW.TOWNS)) { const inside = Math.hypot(P.pos.x - T.x, P.pos.z - T.z) < (T.size ? 45 : 32); if (inside && lastTown !== T.name) { lastTown = T.name; msg(`${T.name}. ${T.blurb}`); } else if (!inside && lastTown === T.name) lastTown = null; } }
  for (const m of WD.ringMarks) { const lit = !!S.found['pl:god_' + m.god.key]; m.orb.rotation.y += dt * (lit ? 1 : 0.2); const om = m.orb.material; om.color.copy(lit ? m.col : m.dim); if (m.em) om.emissive.copy(lit ? m.em : m.dim); if (om.emissiveIntensity !== undefined) om.emissiveIntensity = lit ? m.base * (1 + Math.sin(elapsed * 2 + m.god.key.length) * 0.15) : 0.05; m.glow.intensity = lit ? 2.2 : 0; if (m.glow.g) m.glow.g.k = lit ? 1.1 : 0; m.orb.scale.setScalar(lit ? 1 : 0.7); }
  for (const s of WD.shrines) { s.orb.rotation.y += dt; const q = S.gq[s.god.key]; s.orb.scale.setScalar(q?.state === 'done' ? 1.3 + Math.sin(elapsed * 4) * 0.2 : q?.state === 'blessed' ? 1.2 : 0.8); }
  { const night = isNight(); for (const n of WD.npcs) { const home = n.house === undefined ? (n.house = homeOf(n.id) ?? null) : n.house; const away = (!!home && night) || awayId(n.id); if (away !== !!n.atHome) { n.atHome = away; n.mesh.visible = !away; } } }
  for (const n of WD.npcs) { if (!n.mesh.visible) continue; const d = n.mesh.position.distanceTo(P.pos);
    if (n.home == null) n.home = n.mesh.rotation.y;
    const want = d < 8 && !P.crouch ? Math.atan2(P.pos.x - n.mesh.position.x, P.pos.z - n.mesh.position.z) : n.home, diff = Math.atan2(Math.sin(want - n.mesh.rotation.y), Math.cos(want - n.mesh.rotation.y));
    n.mesh.rotation.y += diff * Math.min(1, dt * 4); // turn to face you, smoothly
    if (d < 60) { const m = n.mesh.userData.parts ? n.mesh : n.mesh.children.find(c => c.userData.parts); if (m) M.animate(m, dt, { speed: Math.min(1, Math.abs(diff) * 1.5) * 0.35 }); } }
  if (targetT > 0) targetT -= dt;
}

// ---------- save across republish ----------
function snapshot() { if (!S.char) return {}; return JSON.parse(JSON.stringify({ ...S, ver: SAVE_VER, fogB: fogPack(), pos: [P.pos.x, P.pos.y, P.pos.z], hp: P.hp, mp: P.mp, sp: P.sp })); }
const SAVE_KEY = 'hc_save1';
let saveT = 0, lastSaveAt = 0;
const SAVE_VER = 2;
try { if (+localStorage.getItem('hc_savever') !== SAVE_VER) { for (const k of Object.keys(localStorage)) if (k === 'hc_saves' || k === 'hc_save1' || k.startsWith('hc_save:')) localStorage.removeItem(k); localStorage.setItem('hc_savever', SAVE_VER); } } catch (e) { /* storage refused */ }
function saveList() { let L = []; try { L = JSON.parse(localStorage.getItem('hc_saves')) || []; } catch (e) { L = []; }
  try { const old = localStorage.getItem(SAVE_KEY); if (old) { const d = JSON.parse(old); if (d?.char) { d.char.sid ??= 'c' + Date.now().toString(36); localStorage.setItem('hc_save:' + d.char.sid, JSON.stringify(d)); L.push(slotMeta(d)); localStorage.setItem('hc_saves', JSON.stringify(L)); } localStorage.removeItem(SAVE_KEY); } } catch (e) { /* storage refused */ }
  return L.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0)); }
function slotMeta(d) { const c = d.char; return { id: c.sid, name: c.name || 'Wanderer', race: c.race, lvl: c.lvl, savedAt: d.savedAt ?? Date.now(), playT: d.playT ?? 0 }; }
function readSave(id) { try { if (!id) id = (C()?.sid && playing) ? C().sid : saveList()[0]?.id; if (!id) return null; const d = JSON.parse(localStorage.getItem('hc_save:' + id)); return d && d.char ? d : null; } catch (e) { return null; } }
function promoteBak(sid, at) { // loading an earlier save makes it the latest; the save it replaces is kept as an earlier save
  const d = readBak(sid, at); if (!d) return false; bakPush(sid, true); const L = bakList(sid), m = L.find(x => x.savedAt === at);
  d.savedAt = Date.now(); d.why = 'loaded an earlier save'; const js = JSON.stringify(d);
  for (;;) { try { localStorage.setItem('hc_save:' + sid, js); break; } catch (e) { const rest = L.filter(x => x !== m); if (!rest.length) return false; bakDrop(sid, L, rest[rest.length - 1]); } }
  if (m) bakDrop(sid, L, m); try { localStorage.setItem('hc_saves', JSON.stringify([slotMeta(d), ...saveList().filter(x => x.id !== sid)])); } catch (e) { /* storage refused */ } return true; }
function bakLine(m, latest) { const mins = Math.round((m.playT ?? 0) / 60), ago = Math.max(0, Math.round((Date.now() - m.savedAt) / 60000));
  const when = new Date(m.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `<b>${latest ? 'Latest save' : 'Earlier save'}</b>, level ${m.lvl}${m.where ? ' \u00b7 ' + esc(m.where) : ''}<small>${when} (${ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : ago < 1440 ? Math.round(ago / 60) + ' h ago' : Math.round(ago / 1440) + ' days ago'})${mins ? ` \u00b7 ${mins >= 60 ? Math.floor(mins / 60) + ' h ' : ''}${mins % 60} min played` : ''}${m.why ? ' \u00b7 ' + esc(m.why) : ''}</small>`; }
function openLoads(sid, back) { // list a character's latest save and its earlier saves; Load reopens the game there
  const cur = readSave(sid), L = bakList(sid); $('loadsub').textContent = cur ? `${cur.char.name || 'Wanderer'}: pick a save to go back to. Your current progress is kept as an earlier save.` : 'No saves yet.';
  const rows = []; if (cur) rows.push(`<div class="slot cur"><span>${bakLine({ savedAt: cur.savedAt, lvl: cur.char.lvl, playT: cur.playT, where: cur.where, why: cur.why }, true)}</span><button data-lat="1">Load</button></div>`);
  for (const m of L) rows.push(`<div class="slot"><span>${bakLine(m, false)}</span><button data-at="${m.savedAt}">Load</button></div>`);
  if (cur && !L.length) rows.push('<p class="note">Earlier saves appear here as you play: the game keeps up to 6, a few minutes apart.</p>');
  $('loadlist').innerHTML = rows.join(''); $('loadov').hidden = false;
  const go = at => { try { sessionStorage.setItem('hc_load', sid); if (at) sessionStorage.setItem('hc_bak', at); sessionStorage.setItem('hc_go', '1'); } catch (e) { /* no storage */ } noSave = true; location.reload(); };
  $('loadlist').querySelectorAll('button').forEach(b => b.onclick = () => { b.disabled = true; b.textContent = 'Loading\u2026'; go(b.dataset.at || null); });
  $('loadclose').onclick = () => { $('loadov').hidden = true; back?.(); }; }
// earlier saves: each character keeps up to BAK_MAX older copies, at least BAK_GAP apart, so a bad turn can be undone
const BAK_MAX = 6, BAK_GAP = 4 * 60e3; let bakForce = false;
function bakList(sid) { try { return (JSON.parse(localStorage.getItem('hc_baks:' + sid)) || []).sort((a, b) => b.savedAt - a.savedAt); } catch (e) { return []; } }
function bakSet(sid, L) { try { if (L.length) localStorage.setItem('hc_baks:' + sid, JSON.stringify(L)); else localStorage.removeItem('hc_baks:' + sid); } catch (e) { /* storage refused */ } }
function bakDrop(sid, L, m) { try { localStorage.removeItem('hc_bak:' + sid + ':' + m.savedAt); } catch (e) { /* storage refused */ } L.splice(L.indexOf(m), 1); bakSet(sid, L); }
function readBak(sid, at) { try { const d = JSON.parse(localStorage.getItem('hc_bak:' + sid + ':' + at)); return d && d.char ? d : null; } catch (e) { return null; } }
function bakPush(sid, force) { // copy the current save of this character into its earlier saves before it is overwritten
  let raw = null; try { raw = localStorage.getItem('hc_save:' + sid); } catch (e) { return; } if (!raw) return;
  let d; try { d = JSON.parse(raw); } catch (e) { return; } if (!d?.char || !d.savedAt) return;
  const L = bakList(sid); if (L.some(m => m.savedAt === d.savedAt)) return; if (!force && L[0] && d.savedAt - L[0].savedAt < BAK_GAP) return;
  const m = { savedAt: d.savedAt, lvl: d.char.lvl, playT: d.playT ?? 0, why: d.why || '', where: d.where || '' };
  while (L.length >= BAK_MAX) bakDrop(sid, L, L[L.length - 1]);
  for (;;) { try { localStorage.setItem('hc_bak:' + sid + ':' + d.savedAt, raw); break; } catch (e) { if (!L.length) return; bakDrop(sid, L, L[L.length - 1]); } }
  L.unshift(m); bakSet(sid, L); }
function deleteSave(id) { try { for (const m of bakList(id)) localStorage.removeItem('hc_bak:' + id + ':' + m.savedAt); localStorage.removeItem('hc_baks:' + id); localStorage.removeItem('hc_save:' + id); localStorage.setItem('hc_saves', JSON.stringify(saveList().filter(x => x.id !== id))); } catch (e) { /* storage refused */ } }
let pendSave = null;
function autoSave(why = '', force = false) {
  if (noSave) return; // the save was just deleted: do not write it back on the way out
  if (!playing || !S.char || P.dead || (dun && !force)) return false;
  if (!force && OPT.autoSave === false) return false;
  if (!force && (inCombat() || P.combatT > 0)) { pendSave = why || 'after the fight'; return false; } // never auto save mid-fight; it happens once the fight is over
  pendSave = null;
  let d; try { d = snapshot(); if (dun) { const p = dun.p ?? dun.poi; if (p) d.pos = [p.x + 4, H(p.x + 4, p.z + 4) + 0.3, p.z + 4]; } S.char.sid ??= 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e4); d.char.sid = S.char.sid; d.savedAt = Date.now(); S.savePos = d.pos.slice(); d.savePos = d.pos.slice(); d.playT = (S.playT ?? 0); d.ver = SAVE_VER; d.why = why || ''; d.where = (() => { try { if (dun) return dun.p?.name ?? dun.poi?.name ?? ''; const k = townAt(d.pos[0], d.pos[2]); if (k) return TW.TOWNS[k].name; return RG.regionAt(d.pos[0], d.pos[2])?.name ?? ''; } catch (e) { return ''; } })();
    bakPush(S.char.sid, bakForce); bakForce = false; const js = JSON.stringify(d);
    for (;;) { try { localStorage.setItem('hc_save:' + S.char.sid, js); break; } catch (e) { const L = bakList(S.char.sid); if (!L.length) throw e; bakDrop(S.char.sid, L, L[L.length - 1]); } } localStorage.setItem('hc_saves', JSON.stringify([slotMeta(d), ...saveList().filter(x => x.id !== S.char.sid)])); } catch (e) { if (force) msg('Could not save: this browser is refusing storage.'); return false; }
  saveT = 0; lastSaveAt = Date.now(); const el = $('saveind'); if (el) { el.textContent = why ? `Saved (${why})` : 'Saved'; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); }
  return true;
}
function saveInfo(d) { if (!d) return ''; const c = d.char ?? d, mins = Math.round((d.playT ?? 0) / 60), ago = d.savedAt ? Math.max(0, Math.round((Date.now() - d.savedAt) / 60000)) : null;
  const c2 = c ?? d; return `${esc(c2.name || 'Wanderer')}, level ${c2.lvl}${M.RACES[c2.race] && c2.name !== M.RACES[c2.race].name ? ' ' + M.RACES[c2.race].name : ''}${mins ? ` \u00b7 ${mins >= 60 ? Math.floor(mins / 60) + ' h ' : ''}${mins % 60} min played` : ''}${ago !== null ? ` \u00b7 saved ${ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : ago < 1440 ? Math.round(ago / 60) + ' h ago' : Math.round(ago / 1440) + ' days ago'}` : ''}`; }
addEventListener('visibilitychange', () => { if (document.hidden) autoSave(); });
addEventListener('pagehide', () => autoSave());
// Death: load your last save right where you are playing, without going back to the title menu.
function reloadInPlace(sid) { const d = readSave(sid); if (!d) return false;
  try { if (dun) exitDungeon(); } catch (_) { /* leave the dungeon state to the save */ }
  if (!restore(d)) return false;
  P.dead = false; P.vy = 0; P.poisonT = 0; P.poison = 0; P.slow = 0; P.atkT = 0; P.castT = 0; P.blocking = false; P.disgBlown = 0; P.knockT = 0;
  for (const e of enemies) if (!e.dead) { e.state = 'idle'; e.seenThrough = false; e.hp = e.mhp; if (e.home && !e.watch) e.mesh.position.set(e.home.x, H(e.home.x, e.home.y), e.home.y); }
  for (const a of allies) if (a.mhp) a.hp = a.mhp;
  WD.stream.update(P.pos.x, P.pos.z, 0, true); WD.places.update(P.pos.x, P.pos.z); WD.updateTowns(P.pos.x, P.pos.z); rig.setHour(S.hour); rig.follow(P.pos);
  gearDirty(); D = derived(); setHandWeapon(); if (body) M.dress(body, wornArmor()); quickLabels();
  $('death').hidden = true; $('rise').disabled = false; msg('You wake at your last save.', 'gold'); lock(); return true; }
function restore(d) {
  if (!d || !d.char || !d.char.primaries || d.ver !== SAVE_VER) return false;
  Object.assign(S, d); if (S.siege) S.siege.state = 'march'; famRebuild = true; S.savePos = d.savePos ?? d.pos; fogUnpack(d.fogB); delete S.fogB; if (!d.fogB) for (const p of W.POIS) if (S.found[p.id] && !p.core) revealFog(p.x, p.z, 120); P.pos.set(...d.pos); D = derived(); P.hp = d.hp ?? D.mhp; P.mp = d.mp ?? D.mmp; P.sp = d.sp ?? D.msp;
  if (S.Q.boss) { warden.dead = true; warden.deathT = 99; warden.mesh.visible = false; warden.respawnT = 1e9; if (!S.Q.crown && S.Q.stage === 3) { const c = { e: warden, pos: warden.mesh.position, loot: { mats: {}, gear: [], gold: 0, rank: 4 }, crown: true }; corpses.push(c); setGlow(c); } }
  for (const i of S.opened) if (WD.chests[i]) { WD.chests[i].open = true; WD.chests[i].mesh.children[1].rotation.x = -1; }
  // older saves: one armor slot and one trinket slot become the new equipment slots
  for (const k of Object.keys(S.mats || {})) IT.registerGem(k); for (const g of S.gear || []) if (g.gem) IT.registerGem(g.gem.key);
  S.eq = { ...Object.fromEntries(IT.EQUIP.map(k => [k, null])), ...(d.eq || {}) }; S.tq ??= {}; S.diff ??= 'normal'; S.picked ??= {}; S.brews ??= []; S.known ??= {}; S.days ??= 0;
  for (const g of S.gear) { g.bon ??= []; if (g.slot === 'armor') { g.slot = 'chest'; g.name = g.name; } if (g.slot === 'trinket') { const r = IT.rareOf(g); g.slot = r?.slot ?? 'amulet'; } }
  if (S.eq.armor) S.eq.chest = S.eq.armor; if (S.eq.trinket) { const g = gearById(S.eq.trinket); if (g) S.eq[g.slot === 'ring' ? 'ring1' : g.slot] = g.id; } delete S.eq.armor; delete S.eq.trinket;
  if (S.mats.herb) { addMat('yarrow', S.mats.herb); delete S.mats.herb; }
  { const c = S.char; if (c.skills.pyro != null) { c.skills.elem = Math.max(c.skills.pyro, c.skills.cryo, c.skills.storm); c.sxp.elem = 0; const had = ['pyro', 'cryo', 'storm'].filter(k => c.primaries.includes(k));
      c.primaries = c.primaries.filter(k => !['pyro', 'cryo', 'storm'].includes(k)); const add = ['elem', 'blood', 'rune'].slice(0, had.length); c.primaries.push(...add);
      for (const k of ['blood', 'rune']) { c.skills[k] = c.primaries.includes(k) ? 25 : 5; c.sxp[k] = 0; } for (const k of ['pyro', 'cryo', 'storm']) { delete c.skills[k]; delete c.sxp[k]; } }
    if (!c.skV2) { c.skV2 = 1; const o = { blade: c.skills.blade ?? 5, blunt: c.skills.blunt ?? 5, axe: c.skills.axe ?? 5, short: c.skills.short ?? 5 }; // weapon skills became One-Handed, Two-Handed, Dual Wielding and Disguise
      const rb = SK.RACE_BONUS[c.race]?.skills ?? {}, base = k => (c.primaries.includes(k) ? 25 : 5) + (rb[k] || 0);
      c.skills.blade = Math.max(o.blade, o.blunt, o.axe, o.short); c.skills.axe = Math.max(o.blade, o.blunt, o.axe); c.skills.blunt = Math.max(base('blunt'), Math.round(o.blunt / 2)); c.skills.short = Math.max(base('short'), Math.round(o.short / 2));
      for (const k of ['blunt', 'short']) c.sxp[k] = 0;
      for (const g of S.gear || []) for (const b of g.bon || []) if (b.t === 'skill' && (b.k === 'short' || b.k === 'blunt')) b.k = 'blade'; }
    if (!c.skV3) { c.skV3 = 1; // Dec 26: polearms joined Two-Handed, and the old Polearm skill became Mining
      const rb = SK.RACE_BONUS[c.race]?.skills ?? {}, base = k => (c.primaries.includes(k) ? 25 : 5) + (rb[k] || 0);
      c.skills.axe = Math.max(c.skills.axe ?? 5, c.skills.polearm ?? 5); c.skills.polearm = base('polearm'); c.sxp.polearm = 0;
      for (const g of S.gear || []) for (const b of g.bon || []) if (b.t === 'skill' && b.k === 'polearm') b.k = 'axe';
      // element mastery starts from what you already know of each school (up to half way); great foes you already felled count
      S.emx ??= {}; const sch = { fire: 'elem', frost: 'elem', storm: 'elem', earth: 'elem', light: 'resto', dark: 'illusion' };
      for (const [f, k] of Object.entries(sch)) S.emx[f] = Math.max(S.emx[f] || 0, Math.round(Math.min(100, c.skills[k] ?? 5) * 3));
      S.bossEl ??= {}; for (const p of W.POIS) if (p.elder && S.elders?.[p.id]) for (const f of BOSS_EL[p.elder.key] || []) S.bossEl[f] ??= p.elder.name;
      for (const k of ['warden', 'apeth']) if (S.bseen?.[k]?.k > 0) for (const f of BOSS_EL[k]) S.bossEl[f] ??= ENEMIES[k].name; }
    if (!c.skV4) { c.skV4 = 1; // Dec 26: skills merged (each keeps the higher level) and five new ones
      const MERGE = { athletics: ['acro', 'evasion'], speech: ['merc'], lock: ['pick'], resto: ['ward'] };
      for (const [t, from] of Object.entries(MERGE)) for (const f of from) { if (c.skills[f] == null) continue; if (c.skills[f] > (c.skills[t] ?? 0)) { c.skills[t] = c.skills[f]; c.sxp[t] = c.sxp[f] || 0; } }
      const REPL = { acro: 'survival', evasion: 'assassin', merc: 'leadership', pick: 'assassin', ward: 'transmute' }, NEW = ['survival', 'assassin', 'leadership', 'crafting', 'transmute'];
      const prim = []; for (const k of c.primaries) { const t = SK.sk(k); if (SK.SKILL[t] && !prim.includes(t)) prim.push(t); else if (SK.ALIAS[k]) { const r = [REPL[k], ...NEW].find(x => !prim.includes(x) && !c.primaries.includes(x)); if (r) prim.push(r); } }
      for (const x of NEW) if (prim.length < 10 && !prim.includes(x)) prim.push(x); c.primaries = prim.slice(0, 10);
      for (const k of Object.keys(SK.ALIAS)) { delete c.skills[k]; delete c.sxp[k]; }
      const rb = SK.RACE_BONUS[c.race]?.skills ?? {}; for (const k of NEW) if (c.skills[k] == null) { c.skills[k] = (c.primaries.includes(k) ? 25 : 5) + (rb[k] || 0); c.sxp[k] = 0; }
      for (const g of S.gear || []) for (const b of g.bon || []) if (b.t === 'skill') b.k = SK.sk(b.k); }
    for (const [k] of SK.SKILLS) { c.skills[k] ??= 5; c.sxp[k] ??= 0; } } // any skill added later starts at 5
  for (const k of Object.keys(S.picked)) if (!k.includes(',')) delete S.picked[k];
  S.found ??= {}; S.cleared ??= {}; S.guilds ??= {}; S.gcon ??= {}; S.dun ??= {}; S.opened2 ??= {}; S.bounty ??= null;
  if (W.inDungeonSpace(P.pos.x)) P.pos.set(VIL.x + 2, VIL.h, VIL.z + 12);
  WD.stream.setPicked(S.picked); WD.stream.setMined(veinMined); WD.stream.update(P.pos.x, P.pos.z, 0, true); WD.places.update(P.pos.x, P.pos.z); WD.updateTowns(P.pos.x, P.pos.z);
  if (S.tq.tablet && S.tq.tablet.state !== 'active') WD.fetch.tablet.mesh.visible = WD.fetch.tablet.glow.visible = false;
  gearDirty(); D = derived();
  for (const e of enemies) reset(e);
  return true;
}
window.claude?.hot?.snapshot?.(snapshot);

// ---------- loop ----------
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05); pollPad(dt);
  if (playing && C() && !paused && !uiOpen && !mapOpen && !P.dead) { elapsed += dt; S.playT = (S.playT ?? 0) + dt; saveT += dt; if ((saveT > (OPT.saveEvery ?? 3) * 60 || (pendSave && P.combatT <= 0)) && !inCombat()) autoSave(pendSave || ''); const mf = updatePlayer(dt); updateEnemies(dt); updateShots(dt); updateRunes(dt); updateLock(dt); updateCamera(mf, dt); updateWorld(dt); }
  else if (cine) { elapsed += dt; updateCine(dt); updateWorld(0); }
  else if (!C()) { elapsed += dt; S.yaw += dt * 0.05; updateCamera(0, dt); updateWorld(0); }
  hud(dt); post.composer.render();
}
// ---------- opening cutscene: why you are here ----------
let cine = null;
function playCine(race, done) {
  const home = homeTown(race), T = TW.TOWNS[home], HM = TW.TOWNS.harrowmere, SR = TW.TOWNS.sahrun ?? HM, name = S.char?.name || 'traveller', at = (x, z, up) => [x, H(x, z) + up, z];
  const shots = [
    { hour: 17.3, from: at(HM.x - 260, HM.z + 220, 70), to: at(HM.x - 120, HM.z + 120, 45), look: at(HM.x, HM.z, 0), text: 'This is Aurenth, built from the body of the Deep-Mother, Tehomet, when the gods were young.' },
    { hour: 17.9, from: at(SR.x - 90, SR.z + 120, 40), to: at(SR.x + 60, SR.z + 80, 28), look: at(SR.x, SR.z, 4), text: 'Each night the sun sails the Underriver in the Sun Barque, and each dawn it returns. But the Helmsman who rowed it is gone. The sun limps, and the days grow short.' },
    { hour: 23.5, from: at(BAR.x + 70, BAR.z + 60, 24), to: at(BAR.x + 25, BAR.z + 25, 9), look: at(BAR.x, BAR.z - 6, 3), text: 'In the dark, the dead stir. In the barrow north of Harrowmere, the Hollow Warden walks again, wearing the crown it was buried with.' },
    { hour: 2.5, from: [HM.x + 120, 160, -3150], to: [HM.x - 60, 120, -3350], look: [HM.x - 200, 0, -4200], text: 'Beneath it all, Apeth, the Coil of Night, waits for the sun to fail, so that the world can be unmade.' },
    { hour: 7.2, from: at(T.x + 70, T.z + 90, 30), to: at(P.pos.x + 4, P.pos.z + 6, 3), look: [P.pos.x, P.pos.y + 1.2, P.pos.z], text: `${home === 'harrowmere' ? 'In Harrowmere' : `In ${T.name}, your home,`} word comes that Elder Maren of Harrowmere is gathering anyone with the nerve to answer. You are ${name}. Take the crown from the dead, find a new hand for the Sun Barque's oar, and keep the dawn coming.` }];
  const el = $('cine'), tx = $('cinetext'), p0 = P.pos.clone(), h0 = S.hour;
  const go = i => { const s = shots[i]; if (!s) return end(); cine.i = i; cine.t = 0; S.hour = s.hour; rig.setHour(s.hour); const x = s.look[0], z = s.look[2]; P.pos.set(s.to[0], s.to[1], s.to[2]); WD.stream.update(s.to[0], s.to[2], 0, true); WD.places.update(s.to[0], s.to[2]); WD.updateTowns(s.to[0], s.to[2]); rig.follow(P.pos); tx.classList.remove('on'); tx.textContent = s.text; setTimeout(() => cine && cine.i === i && tx.classList.add('on'), 250); };
  const end = () => { if (!cine) return; cine = null; el.hidden = true; for (const c of hid) c.visible = true; P.pos.copy(p0); S.hour = h0; rig.setHour(h0); WD.stream.update(p0.x, p0.z, 0, true); WD.places.update(p0.x, p0.z); WD.updateTowns(p0.x, p0.z); rig.follow(P.pos); removeEventListener('keydown', key); done(); };
  const key = e => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') end(); };
  const hid = []; camera.traverse(c => { if (c !== camera && !c.isLight && c.visible) { c.visible = false; hid.push(c); } }); // no hands or weapon in the shots
  cine = { shots, i: 0, t: 0, go, end }; el.hidden = false; $('cineskip').onclick = end; addEventListener('keydown', key); go(0);
}
function updateCine(dt) {
  const s = cine.shots[cine.i], D = Math.max(7, s.text.length * 0.065); cine.t += dt; const k = Math.min(1, cine.t / D), e = k * k * (3 - 2 * k);
  camera.position.set(s.from[0] + (s.to[0] - s.from[0]) * e, s.from[1] + (s.to[1] - s.from[1]) * e, s.from[2] + (s.to[2] - s.from[2]) * e); camera.lookAt(s.look[0], s.look[1], s.look[2]);
  S.hour = s.hour + cine.t * 0.02; rig.setHour(S.hour);
  $('cinefade').style.opacity = cine.t < 0.6 ? 1 - cine.t / 0.6 : cine.t > D - 0.6 ? Math.min(1, (cine.t - D + 0.6) / 0.6) : 0;
  if (cine.t >= D) cine.go(cine.i + 1);
}
function begin(fresh) {
  playing = true; $('title').hidden = true; $('hud').hidden = false; if (TOUCH) { $('touch').hidden = false; applyTHide(); }
  buildBody(); lock(); quickLabels();
  if (fresh) setTimeout(() => autoSave('new character'), 1500);
  if (fresh) { const hk = S.home0 ?? 'harrowmere'; if (hk === 'harrowmere') { msg('Harrowmere, in the Vale of Harrow. The days are growing shorter.'); msg(TOUCH ? 'Tap Use near Elder Maren by the well.' : 'Speak with Elder Maren by the well (E). Tab opens your skills.'); }
    else { msg(`${TW.TOWNS[hk].name}, your home. The days are growing shorter.`); msg(`Elder Maren of Harrowmere has sent for you. Follow the compass marker to the Vale.${TOUCH ? '' : ' Tab opens your skills, M the world map.'}`); } }
}
async function landscape() {
  if (!TOUCH) return;
  try { await document.documentElement.requestFullscreen?.(); } catch (e) { /* the frame may refuse fullscreen */ }
  try { await screen.orientation?.lock?.('landscape'); } catch (e) { /* the portrait overlay asks the player to turn the phone */ }
}
function audioOn() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } if (actx) { SND.init(actx); SND.setOptions(OPT); SND.resume(); } }
for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, () => { if (playing) audioOn(); }, { passive: true });
function start(data) {
  let fresh = false, want = null, bakAt = null; try { fresh = sessionStorage.getItem('hc_new') === '1'; want = sessionStorage.getItem('hc_load'); bakAt = sessionStorage.getItem('hc_bak'); sessionStorage.removeItem('hc_new'); sessionStorage.removeItem('hc_load'); sessionStorage.removeItem('hc_bak'); } catch (e) { /* no storage */ }
  if (want && bakAt) promoteBak(want, +bakAt);
  const saved = readSave(want); if (fresh) data = {}; else if (saved && (want || !data?.char)) data = saved;
  const resumed = restore(data);
  const relaunch = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* no storage */ } location.reload(); };
  const slots = () => { const L = saveList(), cur = resumed ? S.char.sid : null;
    $('slots').innerHTML = L.length ? `<b>Your characters</b>` + L.map(m => `<div class="slot${m.id === cur ? ' cur' : ''}"><span>${saveInfo(m)}</span><button data-load="${m.id}">${m.id === cur ? 'Continue' : 'Play'}</button>${bakList(m.id).length ? `<button data-old="${m.id}">Earlier saves</button>` : ''}<button data-del="${m.id}" class="del">Delete</button></div>`).join('') : '';
    $('slots').querySelectorAll('[data-load]').forEach(b => b.onclick = () => b.dataset.load === cur ? $('play').click() : relaunch('hc_load', b.dataset.load));
    $('slots').querySelectorAll('[data-old]').forEach(b => b.onclick = () => openLoads(b.dataset.old));
    $('slots').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (b.dataset.armed) { deleteSave(b.dataset.del); if (b.dataset.del === cur) relaunch('hc_new', '1'); else slots(); return; } b.dataset.armed = 1; b.textContent = 'Tap again to delete'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Delete'; } }, 4000); }); };
  slots();
  // the opening menu: New Game, Load Game, Options (Continue first when there is a character to go back to)
  const ng = $('newg'), tl = $('tload'), to = $('topts'), tab = w => { tl.classList.toggle('on', w === 'load'); $('slots').hidden = w !== 'load' || !saveList().length; $('noslots').hidden = w !== 'load' || !!saveList().length; };
  ng.hidden = !resumed; ng.onclick = () => relaunch('hc_new', '1');
  tl.onclick = () => tab(tl.classList.contains('on') ? null : 'load'); tab(null);
  to.onclick = () => { $('title').hidden = true; openSheet('Options'); }; if (!resumed) { WD.stream.setPicked(S.picked); WD.stream.setMined(veinMined); }
  rig.setHour(S.hour); rig.follow(P.pos);
  grass.place(P.pos.x, P.pos.z, TOUCH ? 30 : 42, H, grassOk, TOUCH ? 0.8 : 0.6, grassTint); lastGrass.set(P.pos.x, P.pos.z);
  const btn = $('play'); btn.disabled = false; btn.textContent = resumed ? 'Continue' : 'New Game';
  try { if (sessionStorage.getItem('hc_go') === '1') { sessionStorage.removeItem('hc_go'); if (resumed) setTimeout(() => btn.click(), 50); } } catch (_) {}
  $('load').textContent = TOUCH ? 'Touch controls are on. Play with your phone sideways.' : 'Keyboard and mouse. Sound plays after you click.';
  btn.onclick = () => { landscape(); audioOn();
    if (resumed) begin(false); else { $('title').hidden = true; creation((race, prim, armor, extra) => { startCharacter(race, prim, armor, extra); placeAtHome(race); if (OPT.cine === false || navigator.webdriver) begin(true); else playCine(race, () => begin(true)); }); } };
  $('resume').onclick = () => { setPause(false); lock(); };
  $('psave').onclick = () => { if (autoSave('', true)) $('psaveinfo').textContent = 'Saved. ' + saveInfo(readSave()); };
  $('pload').onclick = () => { if (S.char?.sid) { autoSave('', true); $('pause').hidden = true; openLoads(S.char.sid, () => { $('pause').hidden = false; $('psaveinfo').textContent = 'Last save: ' + saveInfo(readSave()); }); } };
  $('riseold').onclick = () => { const sid = S.char?.sid; if (sid && readSave(sid)) openLoads(sid); else msg('There is no save to load yet.'); };
  $('pmenu').onclick = () => { setPause(false); openSheet('Inventory'); };
  $('pdel').onclick = () => { setPause(false); openSheet('Options'); setTimeout(() => [...document.querySelectorAll('#menu h3')].find(h => h.textContent === 'Save files')?.scrollIntoView({ block: 'start' }), 30); };
  $('pquit').onclick = () => { autoSave('', true); location.reload(); };
  $('rise').onclick = () => { // death reloads your last save; with none yet, you wake at the nearest safe spot
    const sid = S.char?.sid; if (sid && readSave(sid) && reloadInPlace(sid)) return; $('death').hidden = true; P.dead = false; P.hp = D.mhp; P.sp = D.msp; P.poisonT = 0; P.slow = 0; S.gold = Math.floor(S.gold * 0.9); if (dun) exitDungeon(); for (const e of enemies) if (e.state === 'chase') e.state = 'return'; { const sp = S.savePos ? safeNear(S.savePos[0], S.savePos[2]) : null;
    if (sp) { P.pos.set(sp[0], H(sp[0], sp[1]) + 0.5, sp[1]); msg('You wake near where you last saved.'); }
    else { let best = TW.TOWNS.harrowmere, bd = 1e18; for (const T of Object.values(TW.TOWNS)) { const d = (T.x - P.pos.x) ** 2 + (T.z - P.pos.z) ** 2; if (d < bd) { bd = d; best = T; } } P.pos.set(best.x + 3, (best.h ?? H(best.x, best.z)) + 0.5, best.z + 6); }
    WD.stream.update(P.pos.x, P.pos.z, 0, true); } for (const e of enemies) if (e.state === 'chase') e.state = 'return'; lock(); };
  $('mclose').onclick = closeUI;
  if (TOUCH) $('mclose').textContent = 'Close \u2715';
  const qb = $('quest'); qb.classList.toggle('min', !!OPT.questMin); qb.onclick = () => { OPT.questMin = !OPT.questMin; qb.classList.toggle('min', OPT.questMin); saveOpt(); };
  frame();
}
window.__game = { stepCine: dt => { if (cine) { updateCine(dt); if (cine) updateWorld(0); post.composer.render(); } }, playCine, get cine() { return cine; }, placeAtHome, homeTown, OPT, saveOpt, applyTouch, darkRen, lightRen, playerPath, followOpts, retList, retDay, followerTalk, lightOpts, rivalUpdate, rivalOf, renownHTML, mark, compAlign, darkCheck, darkOpts, darkCoronation, darkTitle, darkK, crownCheck, crownOpts, coronation, crownRenown, royalTitle, repHTML, ENEMIES, SND, get actx() { return actx; }, audioOn, surfaceAt, capFighter, capSeize, capFree, capOpts, pensTalk, captiveTalk, capDay, kidDay, kidHome, kidChoices, updateKidnap, outlawOpts, lordPetition, lordReport, lordDay, lordOpts, stewardOf, outlawUpdate, lovedOnes, famous, isCaptive, tqReward, kill, questOpts, npcTalk, famOpts, famWed, famAddKid, updateFamily, get famM() { return famM; }, siegeOpts, siegeEnd, updateSiege, siegeOk, wornArmor, get body() { return body; }, priceBuy, priceSell, get uiOpen() { return uiOpen; }, CARAVANS, caravanTalk, caravanAt, GUARDS, updateGuards, guardHome, watchAsk, COMPANIONS, compDef, compRecruitTalk, compKill, spawnCompanion, tryTame, tameable, addCrime, addRep, repOf, townAt, updateWatch, jail, enterArena, arenaTalk, updateArena, updateWeather, wxNow, wxMul, get compStand() { return compStand; }, rescaleEnemies, removeEnemy, skillNow, wildHerds, get TMARKS() { return TMARKS; }, buildMarks, readMark, updateMarks, autoSave, activatePOI, inCombat, reset, rally, warbandOpts, safeNear, get pendSave() { return pendSave; }, enterBuilding, openHouseChest, mineVein, chopTree, setGem, combineGems, fuseGems, tryLock, lockChance, spellCost, detectRange, sightK, chestLoot, openDungeonChest, gemCap, addMat, spellCD, get dunB() { return dun && dun.B; }, godProgress, hitEnemy, killXp, lvlNeed: SK.lvlNeed, talkGod2: s => talkGod(s), questOpts, fetchItem, pickpocket, gconOpts, gconNew, gconCheck, npcTalk2: npcTalk, snapshot, restore, questText, questTarget, ending, dungeonCleared, poiCleared, bountyOpts, mapHits: () => mapHits, drawMap, enterDungeon, exitDungeon, fastTravel, updatePOIs, live, CT, RG, W, canOffer, tqStart, toggleMap, get dun() { return dun; }, renderer, post, scene, TW, AL, IT, SPELLS, gearStats, equip, unequip, talk, npcTalk, tqReward, useBrew, brewNow, taste, buy, openTrade, shopStock, harvestPlant, applyEffect, setSel: v => (brewSel = v), allies, raiseCorpse, lookCorpse, rig, THREE, S, P, enemies, H, VIL, BAR, RING, WD, camera, attack, cast, interact, quick, hitEnemy, kill, lootCorpse, corpses, openCraft, openSheet, openLevel, forge, startCharacter, begin, talkGod, closeUI, derived: () => (D = derived()),
  pollPad, runes, toggleLock, switchLock, lockState: () => lockT, spawn, weaponDamage, hurtPlayer, reset, setD: () => (D = derived()), DIFF, IT, SPELLS, cast, openSheet, step: (dt, r = false) => { const mf = updatePlayer(dt); updateEnemies(dt); updateShots(dt); updateRunes(dt); updateLock(dt); updateCamera(mf, dt); updateWorld(dt); if (r) { hud(dt); post.composer.render(); } }, render: () => post.composer.render(), msg };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
Object.assign(window.__game, { curioFound, curioCount, curioPrize, CU, curioInit, curioUpdate, curioUse, henHit, hensNow: () => hens, rabbitNow: () => rabbitE, packList, packSpot, questPacks, packTarget, giverAt, skillNow, hurtPlayer, nearestUse, trickNow, tmOre, tmSupply, tmGem, transmuteHTML, hideBody, frisk, gearSell, isHot, lastStandP, allyDmgK, allyHurtK, craftPay, keepP, craftB, trackPrints, trackNow: () => trackTgt, detectRange, SPELLS, staffCast, staffCasts, castNow, cast, mineVein, mineRock, crackGeode, grindGem, dustGem, cutGem, cutCost, smRank, wmRank, emPct, primOK, noteBoss, elemBonus, invShow, invTabs, masteryHTML, dustHTML, cutHTML, ENEMIES, WD, get inv() { return inv; }, set inv(v) { inv = v; }, SK, IT, weaponDamage, power, equipOff, offHand, offMult, mainDualMult, atkTime, mast, mastText, seeThrough, disguiseCheck, sabotageTarget, sabotageCamp, spawn, gearStats, SV, setHandWeapon, attack, skillNow, gearStatText, get D() { return D; } });
