// Offline renderer for creature/race portraits and storyboard panels.
import * as E from './engine.js';
import * as M from './models.js';
import { ENEMIES } from './bestiary.js';
import { ROSTER } from './roster.js';
const RKIT = Object.fromEntries(ROSTER.map(c => [c.key, c])), REG_ENV = { sahrun: 'desert', jotunfell: 'snow', hrimmark: 'snow', quetzal: 'jungle', nagaloka: 'jungle', kumohara: 'jungle', greyfen: 'dusk', vale: 'vale', tirsidhe: 'vale' };
const THREE = E.THREE, { smooth, fbm, rng, hash } = E;
const W = 1280, HH = 760;
const canvas = document.getElementById('c');
const renderer = E.makeRenderer(canvas, W, HH, { preserve: true, pixelRatio: 1 });

const heights = {
  vale: (x, z) => { const d = Math.hypot(x, z); return (fbm(x * 0.012, z * 0.012) - 0.5) * 16 * smooth(8, 45, d) + smooth(70, 190, d) * 34 * fbm(x * 0.006 + 3, z * 0.006); },
  desert: (x, z) => { const d = Math.hypot(x, z); return (Math.sin(x * 0.045 + fbm(x * 0.01, z * 0.01) * 5) * 4 + fbm(x * 0.02, z * 0.02) * 6) * smooth(10, 50, d) + smooth(80, 190, d) * 20 * fbm(x * 0.01, z * 0.01); },
  jungle: (x, z) => { const d = Math.hypot(x, z); return (fbm(x * 0.015, z * 0.015) - 0.45) * 22 * smooth(10, 45, d) + smooth(50, 170, d) * 55 * E.ridge(x * 0.01, z * 0.01); },
  snow: (x, z) => { const d = Math.hypot(x, z); return 50 + (fbm(x * 0.012, z * 0.012) - 0.5) * 12 * smooth(8, 40, d) + smooth(40, 170, d) * 90 * E.ridge(x * 0.008, z * 0.008); },
};
function world(preset, o = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x8fb2d8, o.fog ?? 0.0028);
  const cam = new THREE.PerspectiveCamera(o.fov ?? 35, W / HH, 0.1, 6000);
  const rig = E.makeSkyRig(scene, renderer); rig.setHour(o.hour ?? 15.5, { azimuth: o.az ?? 0.4 });
  renderer.toneMappingExposure = o.exposure ?? 0.5;
  let H = () => 0;
  if (preset !== 'none') {
    H = heights[preset];
    const pal = preset === 'desert' ? 'desert' : preset === 'jungle' ? 'jungle' : 'vale';
    E.buildTerrain(scene, { size: 420, seg: 180, H, palette: pal, water: o.water ?? null, dirtFn: o.dirtFn });
    const list = [], r = rng(o.seed ?? 4);
    const treeType = preset === 'desert' ? 'palm' : preset === 'snow' ? 'pine' : null;
    const n = preset === 'desert' ? 60 : preset === 'jungle' ? 1600 : 900;
    for (let i = 0; i < n * 4 && list.length < n; i++) {
      const a = r() * 6.283, d = (o.clear ?? 24) + r() * 180, x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z);
      if (o.water != null && y < o.water + 0.8) continue;
      if (preset !== 'jungle' && fbm(x * 0.02 + 9, z * 0.02) < 0.45) continue;
      if (o.keepOut && o.keepOut(x, z)) continue;
      list.push({ x, y, z, s: 0.8 + r() * 0.7, r: r() * 6.28, type: treeType ?? (preset === 'jungle' ? (r() < 0.25 ? 'palm' : 'oak') : (r() < 0.55 ? 'oak' : 'pine')) });
    }
    for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = 6 + r() * 120, x = Math.cos(a) * d, z = Math.sin(a) * d; if (o.keepOut && o.keepOut(x, z)) continue; list.push({ x, y: H(x, z), z, s: 0.4 + r() * 1.4, r: r() * 6, type: 'rock' }); }
    E.placeFoliage(scene, list);
    if (preset !== 'desert' && preset !== 'snow' && o.grass !== false) {
      const gr = E.makeGrass(scene, 14000, preset === 'jungle' ? 0x4a8030 : 0x6a8a38);
      gr.place(0, 0, o.grassR ?? 40, H, (x, z) => (!o.keepOut || !o.keepOut(x, z)) && (o.water == null || H(x, z) > o.water + 0.4), 0.8);
      gr.tick(1.3);
    }
    if (o.water != null) E.buildWater(scene, 420, o.water, rig.updateEnv());
  }
  rig.follow(new THREE.Vector3(0, H(0, 0), 0));
  scene.environment = rig.updateEnv();
  const post = E.makePost(renderer, scene, cam, W, HH);
  if (o.bloom) post.bloom.strength = o.bloom;
  return { scene, cam, rig, H, post };
}
function frame(cam, obj, { yaw = 0.5, pitch = 0.08, fill = 0.72, lookY = 0.55, dist = null } = {}) {
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const h = Math.max(size.y, size.x * 0.62, size.z * 0.62);
  const d = dist ?? (h / fill / 2) / Math.tan((cam.fov * Math.PI) / 360);
  const target = new THREE.Vector3(c.x, box.min.y + size.y * lookY, c.z);
  cam.position.set(target.x + Math.sin(yaw) * d, target.y + Math.sin(pitch) * d, target.z + Math.cos(yaw) * d);
  cam.lookAt(target);
}
const shot = w => { w.post.composer.render(); return canvas.toDataURL('image/jpeg', 0.9); };

const PORTRAIT_ENV = {
  midfolk: ['vale', {}], hrimborn: ['snow', { hour: 14, fog: 0.0015, exposure: 0.42 }], nagari: ['jungle', { hour: 10, fog: 0.008, water: -1 }],
  sidhe: ['vale', { hour: 17.2, fog: 0.004 }], theronai: ['vale', { hour: 11 }], itzari: ['jungle', { hour: 10.5, fog: 0.008, water: -1 }], volkari: ['vale', { hour: 15.5, fog: 0.005 }], longwei: ['vale', { hour: 16.8 }], lamassi: ['desert', { hour: 15 }], djinnari: ['desert', { hour: 18.6, fog: 0.002 }], kitsunari: ['vale', { hour: 16.5 }], anubari: ['desert', { hour: 16, fog: 0.0015 }],
  fenwolf: ['vale', { hour: 14 }], wight: ['vale', { hour: 22, fog: 0.006, fill: 2.5 }], warden: ['vale', { hour: 23, fog: 0.006, fill: 2.5 }],
  leshen: ['vale', { hour: 17.5, fog: 0.009, clear: 9 }], oni: ['snow', { hour: 15, fog: 0.0015, exposure: 0.42 }], bull: ['desert', { hour: 9 }],
  coatl: ['jungle', { hour: 9.5, fog: 0.01 }], ifrit: ['desert', { hour: 19.1, fog: 0.002 }],
};
window.portrait = (key) => {
  const def = M.RACES[key] ?? M.CREATURES[key];
  const [preset, o] = PORTRAIT_ENV[key];
  const w = world(preset, o);
  const m = M.RACES[key] ? M.buildRace(key, M.personLook('portrait_' + key, key, 'm')) : def.build(); m.position.y = w.H(0, 0); w.scene.add(m);
  const p = m.userData.parts;
  if (p?.armR) { p.armR.rotation.x = -0.35; }
  if (p?.armL) { p.armL.rotation.x = -0.2; }
  if (key === 'coatl') frame(w.cam, m, { yaw: 0.9, fill: 0.62, lookY: 0.5 });
  else if (key === 'fenwolf') frame(w.cam, m, { yaw: 1.0, fill: 0.5, pitch: 0.05 });
  else { const mh = p?.body?.userData.mh; if (mh) { M.animate(m, 0.016, {}); m.updateMatrixWorld(true); } frame(w.cam, mh ? mh.sm : m, { yaw: 0.45, fill: mh ? 0.68 : 0.9, lookY: 0.56 }); }
  const fill = new THREE.DirectionalLight(0xc8d8ff, o.fill ?? 0.9); fill.position.copy(w.cam.position).add(new THREE.Vector3(0, 2, 0)); fill.target = m; w.scene.add(fill);
  return shot(w);
};

const BEAST_ENV = { desert: ['ifrit', 'basilisk', 'gorgon', 'lamia', 'goldenlion', 'chimera', 'bull', 'hellhound', 'barghest'], snow: ['lindworm', 'gashadokuro', 'golem', 'oni', 'tengu', 'troll', 'cyclops', 'wildhunt', 'griffin'], jungle: ['coatl', 'jorogumo', 'nue', 'kappa'], dusk: ['wight', 'wightarcher', 'warden', 'banshee', 'jiangshi', 'strigoi', 'revenant', 'wisp', 'rusalka', 'kelpie'] };
window.beast = (key) => {
  const rc = RKIT[key], env = Object.keys(BEAST_ENV).find(k => BEAST_ENV[k].includes(key)) || (rc ? (rc.o.noct && REG_ENV[rc.region] === 'vale' ? 'dusk' : REG_ENV[rc.region]) : 'vale');
  const o = env === 'snow' ? { hour: 14, fog: 0.0015, exposure: 0.42 } : env === 'desert' ? { hour: 16, fog: 0.0015 } : env === 'jungle' ? { hour: 10, fog: 0.008 } : env === 'dusk' ? { hour: 17.7, fog: 0.004, fill: 1.4, exposure: 0.6 } : { hour: 14.5 };
  const w = world(env === 'dusk' ? 'vale' : env, o);
  const def = ENEMIES[key], m = def.build(); m.position.y = w.H(0, 0) + (def.behav?.fly ? 0.6 : 0); w.scene.add(m);
  const p = m.userData.parts; if (p?.armR) p.armR.rotation.x = -0.35; if (p?.armL) p.armL.rotation.x = -0.2;
  const quad = rc ? ['beast', 'horse', 'spider', 'centaur', 'rider', 'centipede', 'sack'].includes(rc.kit) : def.beast && !['coatl', 'lindworm'].includes(key);
  frame(w.cam, m, key === 'wisp' ? { fill: 0.2, lookY: 0.4 } : quad ? { yaw: 1.0, fill: 0.55, pitch: 0.06 } : { yaw: 0.5, fill: 0.8, lookY: 0.5 });
  const fill = new THREE.DirectionalLight(0xc8d8ff, o.fill ?? 0.9); fill.position.copy(w.cam.position).add(new THREE.Vector3(0, 2, 0)); fill.target = m; w.scene.add(fill);
  return shot(w);
};
window.SHOTS = { portrait: window.portrait, beast: window.beast };

window.ready = true;

// ---------- storyboard panels ----------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function underworld(w, fogCol = 0x0a2a30, dens = 0.035) {
  w.rig.sky.visible = false; w.rig.stars.visible = false; w.rig.clouds.visible = false;
  w.scene.fog.color.set(fogCol); w.scene.fog.density = dens; w.scene.background = new THREE.Color(fogCol);
  w.rig.hemi.intensity = 0.8; w.rig.hemi.color.set(0x70b0c0); w.rig.sun.intensity = 1.2; w.rig.sun.color.set(0x80c0d0);
  const wat = E.buildWater(w.scene, 600, 0, w.rig.updateEnv()); wat.material.color.set(0x06181c); wat.material.envMapIntensity = 0.3;
  const r = rng(9);
  for (let i = 0; i < 14; i++) {
    const x = (r() - 0.5) * 60, z = -10 - r() * 60;
    const root = new THREE.Mesh(M.taperTube(new THREE.CatmullRomCurve3([V3(x, 30, z), V3(x + (r() - 0.5) * 8, 14, z + 4), V3(x + (r() - 0.5) * 10, 4, z - 3), V3(x + (r() - 0.5) * 12, -1, z + 2)]), 40, 1.6, 0.2, 10), E.mat('bark', 0x2a2420, { rep: 2, bump: 4 }));
    w.scene.add(root);
  }
  const wisp = new THREE.MeshStandardMaterial({ color: 0x9ff0ff, emissive: 0x6fe0ff, emissiveIntensity: 5 });
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06 + r() * 0.08, 8, 6), wisp); m.position.set((r() - 0.5) * 30, 0.5 + r() * 5, -3 - r() * 40); w.scene.add(m); }
  return wat;
}
function place(w, obj, x, z, rotY = 0, dy = 0) { obj.position.set(x, w.H(x, z) + dy, z); obj.rotation.y = rotY; w.scene.add(obj); return obj; }
function pose(m, armR = -0.4, armL = -0.2) { const p = m.userData.parts; if (p?.armR) p.armR.rotation.x = armR; if (p?.armL) p.armL.rotation.x = armL; return m; }
const PANELS = {
  p01_ferry() {
    const w = world('none', { hour: 0, bloom: 0.9 });
    underworld(w, 0x0c2a32, 0.018);
    const key = new THREE.PointLight(0x9fe8ff, 25, 20, 1.5); key.position.set(3, 4, 3); w.scene.add(key);
    const b = M.boat(5); b.position.set(0, -0.15, 0); b.rotation.y = 0.3; w.scene.add(b);
    const f = M.ferryman(); f.position.set(0, 0.35, -1.7); f.rotation.y = 0.3; b.add(f); f.position.set(0, 0.3, -1.8); f.rotation.y = 0;
    const hero = M.RACES.midfolk.build(); hero.position.set(0, 0.0, 1.3); hero.rotation.y = Math.PI; hero.scale.setScalar(0.9); b.add(hero);
    w.cam.position.set(3.6, 1.9, 4.4); w.cam.lookAt(0, 1.1, 0);
    return shot(w);
  },
  p02_harrowmere() {
    const w = world('vale', { hour: 7.2, fog: 0.006, clear: 30, grassR: 20 });
    const ang = [0.3, 1.5, 2.6, 3.8, 5.0];
    ang.forEach((a, i) => { const h = M.house(6 + (i % 2), 5); place(w, h, Math.cos(a) * 16, Math.sin(a) * 16 - 6, Math.atan2(-Math.cos(a), -(Math.sin(a) * 16 - 6) / 16)); });
    const el = place(w, pose(M.elder(), -0.6), 1.5, 0, -0.6);
    const hero = place(w, pose(M.RACES.midfolk.build()), -1.2, 2.2, 2.4);
    w.cam.position.set(-4, w.H(-4, 7) + 2.2, 7); w.cam.lookAt(0.3, w.H(0, 0) + 1.5, 0);
    return shot(w);
  },
  p03_greywood() {
    const w = world('vale', { hour: 16.8, fog: 0.012, clear: 12, grassR: 25, seed: 8 });
    const hero = place(w, pose(M.RACES.midfolk.build(), -1.6), 0, 3, Math.PI);
    [[-2.2, -2.5, 0.4], [0.6, -3.5, -0.1], [3, -1.5, -0.9]].forEach(([x, z, r]) => { const wf = M.CREATURES.fenwolf.build(); place(w, wf, x, z, r + Math.PI * 0.05); wf.userData.parts.head.position.y = 0.92; M.animateWalk(wf, 0.25, 1); });
    w.cam.position.set(1.6, w.H(1.6, 6.5) + 1.9, 6.5); w.cam.lookAt(0, w.H(0, -2) + 0.8, -2);
    return shot(w);
  },
  p04_barrow() {
    const w = world('vale', { hour: 23, fog: 0.012, fill: 0, clear: 20, grassR: 25 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; place(w, M.pillar(i % 3 === 1 ? 2 : 4.5, i % 3 === 1), Math.cos(a) * 9, Math.sin(a) * 9 - 6, a); }
    const l = new THREE.PointLight(0x60d0ff, 30, 30, 1.4); l.position.set(0, w.H(0, -6) + 3, -6); w.scene.add(l);
    [[-2, -6, 0.3], [2.5, -7, -0.3], [0, -10, 0]].forEach(([x, z, r]) => place(w, pose(M.CREATURES.wight.build(), -1.2), x, z, r));
    const hero = place(w, pose(M.RACES.midfolk.build(), -0.3), 0.5, 4, Math.PI);
    const lan = new THREE.PointLight(0xffa050, 6, 10, 1.5); lan.position.set(0.5, w.H(0.5, 4) + 1.6, 4.4); w.scene.add(lan);
    w.cam.position.set(1.8, w.H(1.8, 9) + 2.2, 9); w.cam.lookAt(0, w.H(0, -6) + 1.4, -6);
    return shot(w);
  },
  p05_warden() {
    const w = world('none', { hour: 0, bloom: 0.9 });
    underworld(w, 0x0a1218, 0.05);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 40), E.mat('stone', 0x5a5a56, { rep: 8, bump: 4 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; floor.receiveShadow = true; w.scene.add(floor);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const p = M.pillar(6); p.position.set(Math.cos(a) * 8, 0, Math.sin(a) * 8 - 2); w.scene.add(p); }
    const wd = pose(M.CREATURES.warden.build(), -2.2, -0.6); wd.position.set(0, 0, -3); w.scene.add(wd);
    const hero = pose(M.RACES.midfolk.build(), -1.3, -0.8); hero.position.set(-0.8, 0, 2.2); hero.rotation.y = Math.PI + 0.2; w.scene.add(hero);
    const t = new THREE.PointLight(0xffa050, 10, 14, 1.5); t.position.set(-3, 2.5, 3); w.scene.add(t);
    w.cam.position.set(-2.8, 1.4, 5.6); w.cam.lookAt(0, 2, -2.5);
    return shot(w);
  },
  p06_crown() {
    const w = world('none', { hour: 0, bloom: 1.1 });
    underworld(w, 0x060c10, 0.06);
    const altar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 0.9), E.mat('stone', 0x6a6a66, { rep: 1, bump: 5 })); altar.position.set(0, 0.5, 0); w.scene.add(altar);
    const c = M.hollowCrown(); c.scale.setScalar(2.2); c.position.set(0, 1.12, 0); w.post.bloom.strength = 0.5; c.rotation.set(0.15, 0.4, 0); w.scene.add(c);
    const hand = new THREE.Group(); const sk = E.mat('skin', 0xd8a888);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 4, 8), sk); f.position.set(-0.08 + i * 0.055, 0, 0.12); f.rotation.x = 1.2; hand.add(f); }
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), sk); palm.scale.set(1, 0.45, 1.1); hand.add(palm);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.6, 4, 10), E.mat('cloth', 0x5a6e8a)); arm.rotation.x = Math.PI / 2; arm.position.z = -0.45; hand.add(arm);
    hand.position.set(0.15, 1.42, -0.55); hand.rotation.set(0.45, 0.2, 0); w.scene.add(hand);
    w.cam.position.set(0.5, 1.7, 1.6); w.cam.lookAt(0, 1.2, 0);
    return shot(w);
  },
  p07_barque() {
    const w = world('desert', { hour: 16.8, fog: 0.002, water: 0.6, clear: 40 });
    const dock = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 22), E.mat('stone', 0xc8a878, { rep: 3, bump: 3 })); dock.position.set(-5, w.H(-5, 0) + 0.3, 0); w.scene.add(dock);
    const bq = M.sunBarque(); bq.position.set(2, 0.75, 0); w.scene.add(bq);
    const sd = M.sunDisk(false); sd.position.set(2, 5.2, 0); sd.scale.setScalar(1.3); w.scene.add(sd);
    for (const z of [-8, 8]) { const p = M.pillar(7); p.position.set(-6.5, w.H(-6.5, z) + 0.2, z); w.scene.add(p); }
    const an = pose(M.RACES.anubari.build(), -0.3, -0.5); an.position.set(-3.5, dock.position.y + 0.6, 4); an.rotation.y = 1.9; w.scene.add(an);
    const hero = pose(M.RACES.midfolk.build()); hero.position.set(-4.5, dock.position.y + 0.6, 6); hero.rotation.y = 2.4; w.scene.add(hero);
    w.cam.position.set(-6, dock.position.y + 2.8, 15); w.cam.lookAt(0, 3, 0);
    return shot(w);
  },
  p08_coatl() {
    const w = world('jungle', { hour: 8.8, fog: 0.009, clear: 26, grassR: 22, keepOut: (x, z) => Math.hypot(x, z + 40) < 22 });
    const py = M.pyramid(30); place(w, py, 0, -40, 0, -1);
    const c = M.CREATURES.coatl.build(); c.scale.setScalar(2.4); place(w, c, 1, -12, 0.2, 0);
    const hero = place(w, pose(M.RACES.kitsunari.build(), -0.8), -1.5, 4, Math.PI);
    const n = place(w, pose(M.RACES.nagari.build(), -0.3, -0.6), 1.5, 4.5, Math.PI + 0.3);
    w.cam.position.set(0, w.H(0, 12) + 2.4, 12); w.cam.lookAt(0, w.H(0, -12) + 6, -16);
    return shot(w);
  },
  p09_ifrit() {
    const w = world('desert', { hour: 18.3, fog: 0.003, clear: 18, bloom: 0.8 });
    for (let i = 0; i < 7; i++) { const a = -0.8 + i * 0.3; place(w, M.pillar(i % 2 ? 3 : 6, i % 2 === 1), Math.sin(a) * 10, -6 - Math.cos(a) * 6, a); }
    const ifr = place(w, pose(M.CREATURES.ifrit.build(), -2.0, -1.4), 0, -6, 0);
    const hero = place(w, pose(M.RACES.hrimborn.build(), -0.6), -1.6, 2, Math.PI + 0.3);
    const sh = place(w, pose(M.RACES.sidhe.build(), -1.4), 1.8, 2.6, Math.PI - 0.3);
    w.cam.position.set(0.5, w.H(0.5, 9) + 2.3, 9); w.cam.lookAt(0, w.H(0, -6) + 2.2, -6);
    return shot(w);
  },
  p10_descent() {
    const w = world('none', { hour: 0, bloom: 1.0 });
    underworld(w, 0x101828, 0.011); w.post.bloom.strength = 0.55;
    const bq = M.sunBarque(); bq.position.set(0, -0.1, 0); bq.rotation.y = 0.15; w.scene.add(bq);
    const sd = M.sunDisk(true); sd.position.set(0, 4.6, 0); w.scene.add(sd);
    const hero = pose(M.RACES.midfolk.build(), -0.2); hero.position.set(0, 0.5, 4.5); hero.rotation.y = 0.15; bq.add(hero);
    const ap = M.serpent(1, 0x3a2050); ap.position.set(10, -2, -26); ap.rotation.y = -0.4; w.scene.add(ap);
    w.cam.position.set(-9, 4, 14); w.cam.lookAt(2, 3, -8);
    return shot(w);
  },
  p11_choice() {
    const w = world('none', { hour: 0, bloom: 1.1 });
    underworld(w, 0x140c1c, 0.012); w.post.bloom.strength = 0.55;
    const ap = M.serpent(0.6, 0x3a2050); ap.position.set(-1, -3, -12); ap.rotation.y = 0; w.scene.add(ap);
    const sd = M.sunDisk(true); sd.scale.setScalar(2.2); sd.position.set(5, 6, -22); w.scene.add(sd);
    const hero = pose(M.RACES.midfolk.build(), -2.6, -0.1); hero.position.set(0, 0.6, 2); hero.rotation.y = Math.PI; w.scene.add(hero);
    const c = M.hollowCrown(); c.scale.setScalar(1.2); hero.userData.parts.armR.add(c); c.position.set(0, -0.75, 0.05);
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3, 1.2, 12), E.mat('stone', 0x3a3438, { rep: 2, bump: 4 })); rock.position.set(0, 0, 2); w.scene.add(rock);
    w.cam.position.set(2.6, 2.6, 8); w.cam.lookAt(0, 3.5, -6);
    return shot(w);
  },
};
window.SHOTS.board = k => PANELS[k]();
