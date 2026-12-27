// The wider world: regional towns and villages, their people, the four guilds, the rest of the main quest,
// side quests, landmarks and named dungeons. Adds to the tables in towns.js.
import { TOWNS, NPCS, SHOPS, QUESTS, PLACES } from './towns.js';
import { rawH, WATER, REGIONS, regionAt, addSite, addRoad, inWorld, HALF, CELL, onLand, toDisc, ROADS, SITES, shapeCoast } from './regions.js';
import { rng, hash } from './engine.js';
import { GODS } from './skills.js';

// Find dry, fairly level ground near a point (towns and landmarks are placed by hand, then settled).
export function settle(x, z, maxH = 60) {
  const ok = (a, b) => { const h = rawH(a, b); if (h < WATER + 3 || h > maxH) return false; let v = 0; for (const [dx, dz] of [[25, 0], [-25, 0], [0, 25], [0, -25]]) v = Math.max(v, Math.abs(rawH(a + dx, b + dz) - h)); return v < 9; };
  if (ok(x, z)) return [x, z];
  for (let r = 30; r < 700; r += 30) for (let a = 0; a < 12; a++) { const px = x + Math.cos(a * 0.5236 + r) * r, pz = z + Math.sin(a * 0.5236 + r) * r; if (inWorld(px, pz) && Math.max(Math.abs(px), Math.abs(pz)) < HALF - 350 && ok(px, pz)) return [px, pz]; }
  return [x, z];
}

// ---------- towns ----------
const NEW_TOWNS = {
  jarnvik: { name: 'Jarnvik', x: -1950, z: 120, style: 'norse', size: 'town', blurb: 'The iron bay of the Hrimborn, seat of the High Jarl and hall of the Shield-Oath.' },
  kaldheim: { name: 'Kaldheim', x: -1850, z: -1800, style: 'frost', size: 'town', maxH: 90, blurb: 'A frost-bitten outpost under the glaciers, where giant-bones are used as rafters.' },
  brannoc: { name: 'Brannoc', x: 40, z: -1880, style: 'fen', size: 'town', blurb: 'A causeway town on black water, where the Silent Scale meets behind the drowned chapel.' },
  kitsugawa: { name: 'Kitsugawa', x: 1850, z: -1820, style: 'eastern', size: 'town', maxH: 80, blurb: 'Fox-river town of red gates and paper lanterns. The Nine Tails take their tea here.' },
  sahrun: { name: 'Sahrun', x: 1950, z: 80, style: 'desert', size: 'town', blurb: 'City of the empty dock, where the Sun Barque used to berth. The Ibis Lyceum keeps its scrolls here.' },
  bhogavati: { name: 'Bhogavati', x: 1850, z: 1820, style: 'coast', size: 'town', blurb: 'Stilt city of the serpent-folk on the lagoons, where jewels are paid for in pearls.' },
  tollan: { name: 'Tollan', x: -30, z: 1900, style: 'jungle', size: 'town', maxH: 80, blurb: 'Stepped city of the cloud forest, raised under the Wind Pyramid.' },
  liathmore: { name: 'Liathmore', x: -1850, z: 1820, style: 'celtic', size: 'town', blurb: 'Round-houses on a green hill, with a door in the hill that no one opens.' },
  millbrook: { name: 'Millbrook', x: -950, z: 260, style: 'vale', size: 'village', blurb: 'A mill village on the western road, halfway to the Hrimborn highlands.' },
  ashford: { name: 'Ashford', x: 900, z: -800, style: 'vale', size: 'village', blurb: 'A river crossing on the north-eastern road, famous for its eels and its quarrels.' },
  saltmere: { name: 'Saltmere', x: 950, z: 950, style: 'vale', size: 'village', blurb: 'Salt pans and fishing boats where the south-eastern road meets the lagoons.' },
  whitecairn: { name: 'Whitecairn', x: -950, z: -900, style: 'norse', size: 'village', blurb: 'A herders\u2019 steading below a white cairn that marks a giant\u2019s grave.' },
};
for (const [k, t] of Object.entries(NEW_TOWNS)) { [t.x, t.z] = toDisc(t.x, t.z); [t.x, t.z] = settle(t.x, t.z, t.maxH ?? 50); t.region = regionAt(t.x, t.z).key; TOWNS[k] = t; }
for (const t of Object.values(TOWNS)) if (!t.region) t.region = 'vale';

// ---------- landmarks (named places quests send you to) ----------
// kind: ruin, camp, lair, stones, shrine, dungeon, tower, peak. enemies listed are spawned there.
const LM = {
  leystone_w: { name: 'the Hrimmark Ley Stone', x: -1500, z: -300, kind: 'stones' },
  leystone_s: { name: 'the Sidhe Ley Stone', x: -1300, z: 1350, kind: 'stones' },
  leystone_e: { name: 'the Sahrun Ley Stone', x: 1400, z: 500, kind: 'stones' },
  redcamp: { name: 'Hrolf\u2019s Camp', x: -1450, z: 450, kind: 'camp', enemies: ['bandit', 'bandit', 'banditarcher', 'marauder'] },
  labyrinth: { name: 'the Sunken Labyrinth', x: 2350, z: -350, kind: 'ruin', enemies: ['golem', 'harpy'] },
  thrymhall: { name: 'the Hall of Thrym', x: -2100, z: -1300, kind: 'dungeon' },
  ymirpeak: { name: 'Ymir\u2019s Tooth', x: -2350, z: -2200, kind: 'peak', maxH: 400 },
  necrotower: { name: 'the Leaning Tower', x: -500, z: -1550, kind: 'tower', enemies: ['wight', 'wight', 'revenant'] },
  onifort: { name: 'Oni-ga-shiro', x: 2300, z: -2250, kind: 'ruin', maxH: 300, enemies: ['oni', 'oni', 'tengu', 'tengu'] },
  moonshrine: { name: 'the Moon-Viewing Shrine', x: 1450, z: -1350, kind: 'shrine', enemies: ['tengu', 'tengu', 'kappa'] },
  windpyramid: { name: 'the Wind Pyramid', x: 300, z: 2250, kind: 'dungeon', maxH: 120 },
  brassprison: { name: 'the Brass Prison', x: 2400, z: 600, kind: 'dungeon' },
  drownedtemple: { name: 'the Drowned Temple', x: 2250, z: 2250, kind: 'dungeon' },
  helmsman: { name: 'the Tomb of the Helmsman', x: 2250, z: -100, kind: 'dungeon' },
  kharos: { name: 'Kharos\u2019s Landing', x: -350, z: -2350, kind: 'dungeon' },
  underriver: { name: 'the Gate of the Underriver', x: 2050, z: 300, kind: 'dungeon' },
  rimeheart: { name: 'the Rime Cave', x: -2400, z: -1700, kind: 'dungeon', maxH: 400 },
  shamash: { name: 'the Library of Ashes', x: 1600, z: 900, kind: 'dungeon' },
  jadetomb: { name: 'the Jade Emperor\u2019s Tomb', x: 1100, z: -2100, kind: 'dungeon', maxH: 200 },
  nagavault: { name: 'the Serpent Vault', x: 1450, z: 2350, kind: 'dungeon' },
  oathbarrow: { name: 'the Oathbreaker\u2019s Barrow', x: -1650, z: -500, kind: 'dungeon' },
  sidhemound: { name: 'the Hollow Hill', x: -2200, z: 2100, kind: 'dungeon' },
  fennhaven: { name: 'Mire-Queen\u2019s Barrow', x: 600, z: -1600, kind: 'dungeon' },
  kumocave: { name: 'the Spider-Silk Caves', x: 2000, z: -1350, kind: 'dungeon', maxH: 200 },
  tlaloc: { name: 'the Rain Cenote', x: -700, z: 2200, kind: 'dungeon' },
  banditkeep: { name: 'Greyhook Keep', x: 600, z: 400, kind: 'camp', enemies: ['bandit', 'bandit', 'bandit', 'banditarcher', 'banditarcher', 'marauder'] },
  smugglers: { name: 'Smugglers\u2019 Cove', x: 1450, z: 1500, kind: 'camp', enemies: ['bandit', 'banditarcher', 'bandit', 'marauder'] },
  wolfden: { name: 'the Wolf-Mother\u2019s Den', x: -800, z: -350, kind: 'lair', enemies: ['fenwolf', 'fenwolf', 'fenwolf', 'fenwolf', 'fenwolf'] },
  lionrock: { name: 'Lion Rock', x: 450, z: 1300, kind: 'lair', enemies: ['goldenlion', 'griffin'] },
  greenknight: { name: 'the Green Chapel', x: -1150, z: 1700, kind: 'shrine', enemies: ['leshen', 'cusith'] },
  serpentisle: { name: 'Serpent Isle', x: 2550, z: 1600, kind: 'ruin', enemies: ['lamia', 'lamia', 'gorgon'] },
  nightmarket: { name: 'the Night Market', x: 1200, z: -1700, kind: 'ruin', enemies: ['jorogumo', 'nue'] },
  giantscairn: { name: 'the White Cairn', x: -1050, z: -1000, kind: 'stones', enemies: ['troll'] },
  oasis: { name: 'the Oasis of Nekh', x: 2550, z: -800, kind: 'shrine', enemies: ['lamia', 'basilisk'] },
  dragonfen: { name: 'the Wyrm-Mere', x: -600, z: -2000, kind: 'lair', enemies: ['lindworm'] },
  quarry: { name: 'the Old Quarry', x: 650, z: -500, kind: 'camp', enemies: ['bandit', 'bandit', 'banditarcher'] },
};
for (const [k, p] of Object.entries(LM)) { [p.x, p.z] = toDisc(p.x, p.z); [p.x, p.z] = settle(p.x, p.z, p.maxH ?? 70); p.region = regionAt(p.x, p.z).key; p.landmark = true; PLACES[k] = p; }

// ---------- named dungeons ----------
// theme: barrow, cave, tomb, temple, ice, hill. boss: enemy key (with a name). item: a quest item in the last room.
export const DUNGEONS = {
  thrymhall: { place: 'thrymhall', theme: 'ice', rooms: 10, boss: ['troll', 'Thrym\u2019s Thane'], extra: 3 },
  windpyramid: { place: 'windpyramid', theme: 'temple', rooms: 11, boss: ['chimera', 'The Pyramid Guardian'], extra: 3 },
  brassprison: { place: 'brassprison', theme: 'tomb', rooms: 10, boss: ['ifrit', 'Shamhat the Bound Flame'], extra: 3 },
  drownedtemple: { place: 'drownedtemple', theme: 'temple', rooms: 11, boss: ['gorgon', 'The Drowned Priestess'], extra: 3 },
  helmsman: { place: 'helmsman', theme: 'tomb', rooms: 9, boss: ['revenant', 'Neb-Ra the Helmsman'], extra: 2 },
  kharos: { place: 'kharos', theme: 'barrow', rooms: 9, boss: ['strigoi', 'The Lantern Thief'], extra: 2 },
  underriver: { place: 'underriver', theme: 'cave', rooms: 16, boss: ['apeth', 'Apeth, the Coil of Night'], extra: 5 },
  rimeheart: { place: 'rimeheart', theme: 'ice', rooms: 10, boss: ['lindworm', 'Hrimfaxi the White Wyrm'], extra: 3 },
  shamash: { place: 'shamash', theme: 'tomb', rooms: 10, boss: ['golem', 'The Ash Librarian'], extra: 3 },
  jadetomb: { place: 'jadetomb', theme: 'temple', rooms: 10, boss: ['gashadokuro', 'The Jade Emperor\u2019s Bones'], extra: 3 },
  nagavault: { place: 'nagavault', theme: 'temple', rooms: 10, boss: ['lamia', 'Ulupi of the Vault'], extra: 3 },
  oathbarrow: { place: 'oathbarrow', theme: 'barrow', rooms: 9, boss: ['wight', 'Eirik Oathbreaker'], extra: 2 },
  sidhemound: { place: 'sidhemound', theme: 'hill', rooms: 10, boss: ['leshen', 'The Hollow King\u2019s Huntsman'], extra: 3 },
  fennhaven: { place: 'fennhaven', theme: 'barrow', rooms: 9, boss: ['banshee', 'The Mire-Queen'], extra: 2 },
  kumocave: { place: 'kumocave', theme: 'cave', rooms: 10, boss: ['jorogumo', 'Jorogumo Matriarch'], extra: 3 },
  tlaloc: { place: 'tlaloc', theme: 'cave', rooms: 9, boss: ['basilisk', 'The Rain-Eater'], extra: 2 },
};

// ---------- roads and flattened ground ----------
const T = TOWNS;
const P = k => [T[k].x, T[k].z];
addRoad([[0, 40], [-60, 30], [-130, 45], [-195, 55]], 0); addRoad([[0, 40], [10, -10], [30, -80], [40, -150]], 0); addRoad([[0, 40], [0, 118]], 0); addRoad([[10, -10], [50, -8], [85, -5]], 0);
addRoad([[-195, 55], [-500, 120], P('millbrook'), [-1400, 180], P('jarnvik')]);
addRoad([P('jarnvik'), [-1950, -600], P('whitecairn')]); addRoad([P('whitecairn'), [-1300, -1400], P('kaldheim')]);
addRoad([P('millbrook'), [-950, -300], P('whitecairn')]);
addRoad([[40, -150], [60, -800], [40, -1400], P('brannoc')]);
addRoad([P('brannoc'), [700, -1800], [1300, -1850], P('kitsugawa')]);
addRoad([[85, -5], [500, -200], P('ashford')]); addRoad([P('ashford'), [1400, -1300], P('kitsugawa')]);
addRoad([[85, -5], [700, 40], [1400, 60], P('sahrun')]); addRoad([P('sahrun'), [1950, -900], P('kitsugawa')]);
addRoad([P('sahrun'), [1900, 900], P('bhogavati')]);
addRoad([[0, 118], [400, 500], P('saltmere'), [1400, 1500], P('bhogavati')]);
addRoad([[0, 118], [-20, 900], P('tollan')]); addRoad([P('tollan'), [-900, 1900], P('liathmore')]);
addRoad([P('liathmore'), [-1900, 1000], P('millbrook')]);
addRoad([P('whitecairn'), [-400, -1300], P('brannoc')]);
for (const [k, t] of Object.entries(TOWNS)) { if (['harrowmere', 'ravensholm', 'karumsahr'].includes(k)) continue; t.h = addSite(t.x, t.z, t.size === 'village' ? 28 : 44, t.size === 'village' ? 70 : 105).h; }

// ---------- people ----------
const lore = (...a) => a;
const N = (id, town, name, race, at, o = {}) => NPCS.push({ id, town, name, race, at, greet: o.greet ?? 'Well met.', lore: o.lore ?? [], ...o });
// Jarnvik
N('highjarl', 'jarnvik', 'High Jarl Gunnhild of Jarnvik', 'hrimborn', [0, -16], { greet: 'Jarnvik stands. It always stands. What do you want of it?',
  lore: lore(['Jarnvik', 'Iron bay. The first Hrimborn hauled bog-iron out of these shallows and beat it into the axes that cut the frost giants down. We still smelt it, and we still use the axes.'], ['The giants', 'North, in Jotunfell, their halls are only fallen, not empty. Thrym\u2019s thanes still wait for a king who will not come back.']) });
N('thyra', 'jarnvik', 'Thyra Shieldbreaker, Harbinger of the Shield-Oath', 'hrimborn', [-14, 6], { guild: 'shieldoath', greet: 'You have the hands of someone who has held a weapon. Have you held an oath?',
  lore: lore(['The Shield-Oath', 'We swear on a shield, not a god. Gods change their minds. A shield only asks to be held. Sell your sword to the Oath and you sell it to whoever needs defending, at a fair price.']) });
N('bersi', 'jarnvik', 'Bersi Coal-Beard, smith', 'midfolk', [12, -6], { shop: 'bersi', station: 'anvil', greet: 'Bog-iron, mountain steel, and silver for the barrows. Pick.' });
N('ragna', 'jarnvik', 'Ragna, alewife of the Gull and Anchor', 'hrimborn', [10, 10], { shop: 'ragna', inn: 1, greet: 'Sit. Drink. Pay. In that order.', lore: lore(['News', 'Hrolf the Red has a camp east of here and has been taking tolls on the road. The Shield-Oath will want that seen to.']) });
N('skuli', 'jarnvik', 'Skuli the rune-carver', 'midfolk', [-8, -8], { station: 'enchant', greet: 'A rune is a word that does not need you to say it.' });
// Kaldheim
N('haldor', 'kaldheim', 'Haldor Ice-Eye, warden of Kaldheim', 'hrimborn', [0, -12], { greet: 'Few come up the ice road on purpose.', lore: lore(['Ymir', 'The first giant. The gods killed him and built the world from his corpse, his skull the sky, his bones the mountains. Some say Ymir and the Deep-Mother are two names for one body.']) });
N('frida', 'kaldheim', 'Frida, furrier and trader', 'kitsunari', [10, 6], { shop: 'frida', inn: 1, greet: 'Fur keeps the cold out. Coin keeps me in fur.' });
N('orm', 'kaldheim', 'Orm the frost-smith', 'hrimborn', [-10, 6], { shop: 'orm', station: 'anvil', greet: 'Steel tempered in glacier-melt holds an edge like nothing else.' });
// Brannoc
N('mathra', 'brannoc', 'Reeve Mathra of Brannoc', 'volkari', [0, -12], { greet: 'Mind the causeway. The water on either side is deeper than it looks, and some of it looks back.',
  lore: lore(['The Greyfen', 'When the Underriver floods, it floods here first. The drowned come up with the reeds. We burn them with rowan and say the old words.']) });
N('ammet', 'brannoc', 'Mother Ammet of the Silent Scale', 'anubari', [-15, 10], { guild: 'silentscale', greet: 'Your heart is heavy, stranger. Heavier than a feather. That interests me.',
  lore: lore(['The Silent Scale', 'Below, the dead are weighed against a feather. Some escape the scale by living too well guarded to die. We correct that. For a price, and only for the heavy-hearted.']) });
N('dervla', 'brannoc', 'Dervla, bog-herb woman', 'sidhe', [12, 6], { shop: 'dervla', station: 'cauldron', greet: 'Asphodel, mandrake, and things that grow only where the dead lie down.' });
N('cormac', 'brannoc', 'Cormac of the Drowned Bell, innkeeper', 'volkari', [8, -10], { shop: 'cormac', inn: 1, greet: 'Dry beds, mostly.' });
N('ferry', 'brannoc', 'Old Nettle, ferry-keeper', 'anubari', [-6, -12], { greet: 'Kharos built a landing in the far north of the fen, before the fen was a fen.', lore: lore(['Kharos', 'The ferryman of the Underriver. He carries the lantern that finds the way between the living and the dead. If anyone could sail the Sun Barque down and back, it is someone holding that lantern.']) });
// Kitsugawa
N('kesta', 'wolfshead', 'Kesta Wolfshead, chief of the Band', 'volkari', [-12, 6], { guild: 'wolfshead', greet: 'You walked in here on your own feet. Most people are carried in, tied up. What do you want?',
  lore: lore(['The Band', 'Every outlaw is a wolf\u2019s head: anyone may kill them and no court will ask why. So we stopped asking courts for anything. We take tolls on the roads, we rob the fat and we leave the poor alone, mostly.'], ['The camps', 'The crews in the hills pay a tithe to this hall. Wear our token and they will lower their bows. Hit one and the whole crew remembers.']) });
N('pell', 'wolfshead', 'Pell the Fence', 'midfolk', [10, -6], { shop: 'pell', greet: 'I don\u2019t ask where it came from. You don\u2019t ask where it goes.' });
N('ostap', 'wolfshead', 'Ostap One-Ear, lookout', 'volkari', [4, 14], { greet: 'Keep your voice down. Sound carries in the hollow.', lore: lore(['The ear', 'A watchman of Harrowmere took it. I took his horse. We are even, I say. He disagrees.']) });
N('kuzunoha', 'kitsugawa', 'Madam Kuzunoha of the Nine Tails', 'kitsunari', [14, 8], { guild: 'ninetails', greet: 'Such heavy footsteps. Let us fix that.',
  lore: lore(['The Nine Tails', 'A fox grows a tail for every century of cleverness. Nine tails, nine hundred years. The guild is older. We take from those who hoard, and we never take a life. Taking a life is lazy.']) });
N('daimyo', 'kitsugawa', 'Lord Tadamori of Kitsugawa', 'longwei', [0, -16], { greet: 'Bow, please. Thank you.', lore: lore(['The oni', 'The oni of Oni-ga-shiro come down each autumn for rice and sake. Shuten, their lord, drinks a barrel a night and has never once been drunk.']) });
N('hanzo', 'kitsugawa', 'Masako the sword-polisher, smith', 'kitsunari', [-12, -6], { shop: 'masako', station: 'anvil', greet: 'A blade is a mirror. Polish it until you can see your own intent.' });
N('oyuki', 'kitsugawa', 'Oyuki of the Lantern Teahouse', 'sidhe', [10, -10], { shop: 'oyuki', inn: 1, greet: 'Tea, rice, and rumours. The rumours are free.' });
N('ryo', 'kitsugawa', 'Ryo, herbalist of the mountain', 'longwei', [-10, 8], { shop: 'ryo', station: 'cauldron', greet: 'Lingzhi for long life. Ginseng for strong life. Fugu for short life. Choose well.' });
// Sahrun
N('ankhuret', 'sahrun', 'Ankhuret, High Lector of the Barque', 'anubari', [0, -20], { greet: 'The dock is empty, and the sun rows itself across the sky with no hand on the oar. You feel it too.',
  lore: lore(['The Sun Barque', 'Each dusk the sun sails into the Underriver and each dawn it comes back, rowed by the Helmsman. Each night the serpent Apeth tries to swallow it. The Helmsman is gone. The sun limps. One night it will not come back.'], ['Apeth', 'The Coil of Night, older than the gods, a piece of the Deep-Mother that would not be built into anything. It wants the world unmade back into water.']) });
N('thothmes', 'sahrun', 'Magister Thothmes of the Ibis Lyceum', 'anubari', [-16, 10], { guild: 'ibis', greet: 'Ibis-headed Thoth wrote the first word. We have been copying it out ever since.',
  lore: lore(['The Ibis Lyceum', 'A school, a library and a quarrel, in that order. We study every magic from every land, and we argue about all of it. Bring curiosity. Leave your certainty at the door.']) });
N('sabu', 'sahrun', 'Sabu, merchant of the empty dock', 'lamassi', [12, 8], { shop: 'sabu', greet: 'Everything from every road. Some of it is even what I say it is.' });
N('nefret', 'sahrun', 'Nefret, smith of the sun-forge', 'djinnari', [-12, -10], { shop: 'nefret', station: 'anvil', greet: 'Bronze for show, steel for war, orichalcum for kings.' });
N('hapu', 'sahrun', 'Hapu, keeper of the House of Beer', 'anubari', [14, -8], { shop: 'hapu', inn: 1, greet: 'Beer, bread and a roof. What else does a person need?' });
// Bhogavati
N('vasuki', 'bhogavati', 'Rani Vasuki of Bhogavati', 'nagari', [0, -14], { greet: 'Few land-walkers come so far down the coast. Fewer leave without trading.',
  lore: lore(['The nagas', 'We keep the jewels of the deep and the rains of the land. When the world was churned for the nectar of immortality, Vasuki of the old days was the rope. We do not forget favours, or debts.']) });
N('mani', 'bhogavati', 'Mani, pearl-trader', 'nagari', [10, 8], { shop: 'mani', inn: 1, greet: 'Pearls, coral, and the odd drowned ring.' });
N('kadru', 'bhogavati', 'Kadru, alchemist of the lagoon', 'nagari', [-10, 8], { shop: 'kadru', station: 'cauldron', greet: 'Every serpent is half poison, half medicine. So is every plant.' });
N('arjun', 'bhogavati', 'Arjun, bow-maker', 'midfolk', [-12, -8], { shop: 'arjun', station: 'bench', greet: 'Bamboo, horn and sinew. A bow is a living thing.' });
// Tollan
N('itzel', 'tollan', 'Itzel, speaker of the Wind Pyramid', 'itzari', [0, -16], { greet: 'The wind has stopped singing in the pyramid. Something sits in its throat.',
  lore: lore(['The Feathered Serpent', 'Quetzal, the plumed wind, gave us maize and the calendar and the reed boats. He sailed east on a raft of snakes and promised to return. The Coatl you may meet are his children.']) });
N('tezca', 'tollan', 'Tezca, obsidian-smith', 'itzari', [-12, -6], { shop: 'tezca', station: 'anvil', greet: 'Obsidian cuts finer than steel and breaks sooner than pride.' });
N('xochi', 'tollan', 'Xochi, flower-seller', 'itzari', [10, 8], { shop: 'xochi', station: 'cauldron', greet: 'Marigolds for the dead. Cacao for the living.' });
N('cuauh', 'tollan', 'Cuauh, keeper of the ball-court tavern', 'itzari', [12, -8], { shop: 'cuauh', inn: 1, greet: 'Chocolate, maize beer, and no betting on the ball game. Officially.' });
// Liathmore
N('nuala', 'liathmore', 'Queen Nuala of Liathmore', 'sidhe', [0, -14], { greet: 'Mortal. You smell of iron and hurry. Both are rude here, but we forgive guests once.',
  lore: lore(['The hollow hills', 'Every green mound is a door. Under them the Sidhe courts feast for a night that lasts a hundred of your years. Never eat what you are offered there.'], ['The Wild Hunt', 'It rides out of the Hollow Hill when a king dies. It has been riding a great deal lately.']) });
N('goibniu', 'liathmore', 'Goibniu, smith of the hill', 'sidhe', [-12, -6], { shop: 'goibniu', station: 'anvil', greet: 'Three blows and a spear is made. The fourth is for luck.' });
N('aine', 'liathmore', 'Aine, keeper of the mead-hall', 'midfolk', [10, -8], { shop: 'aine', inn: 1, greet: 'Mead, honey-cakes, and a harper on feast nights.' });
N('fiadh', 'liathmore', 'Fiadh, druid and herb-gatherer', 'sidhe', [10, 8], { shop: 'fiadh', station: 'cauldron', greet: 'Mistletoe cut with a gold sickle on the sixth night of the moon. Or a knife, if you are in a hurry.' });
// villages
N('miller', 'millbrook', 'Edda the miller', 'midfolk', [6, -8], { shop: 'edda', inn: 1, greet: 'Flour, bread, and a bed by the wheel.' });
N('aldo', 'millbrook', 'Aldo, reeve of Millbrook', 'theronai', [-8, 4], { greet: 'Trouble on the western road? There is always trouble on the western road.' });
N('ferrywoman', 'ashford', 'Marta the ferrywoman', 'nagari', [6, -8], { shop: 'marta', inn: 1, greet: 'Toll is two coins. Or a good story.' });
N('ewan', 'ashford', 'Ewan the eel-man', 'midfolk', [-8, 6], { greet: 'Eels! Eels for sale! Or eels for free, if you will help me with the river.' });
N('salter', 'saltmere', 'Brine-Wife Holla', 'hrimborn', [6, -8], { shop: 'holla', inn: 1, greet: 'Salt fish, salt pork, salt everything.' });
N('pip', 'saltmere', 'Pip, fisher-child', 'kitsunari', [-6, 6], { greet: 'Have you seen the lady in the water? She sings at night.' });
N('herdsman', 'whitecairn', 'Ketil the herdsman', 'hrimborn', [-6, 6], { greet: 'Mind the goats. They bite.' });
N('cairnwife', 'whitecairn', 'Asa of the steading', 'midfolk', [6, -8], { shop: 'asa', inn: 1, greet: 'Cheese, hides and hot broth.' });

// ---------- shops ----------
Object.assign(SHOPS, {
  pell: { title: 'Pell\u2019s back room', blurb: 'Stolen goods, bought and sold, no questions.', sells: ['goods', 'jewels', 'pots', 'weapons'], fence: 1 },
  bersi: { title: 'Bersi\u2019s forge', blurb: 'Axes, swords and heavy plate.', sells: ['weapons', 'heavy', 'ingots'] },
  ragna: { title: 'The Gull and Anchor', blurb: 'Food, drink and travelling goods.', sells: ['pots', 'goods'] },
  frida: { title: 'Frida\u2019s furs', blurb: 'Light armor and trade goods.', sells: ['light', 'goods', 'pots'] },
  orm: { title: 'Orm\u2019s ice-forge', blurb: 'Heavy plate and spears.', sells: ['heavy', 'weapons', 'ingots'], bases: ['spear', 'axe', 'sword'] },
  dervla: { title: 'Dervla\u2019s bog-herbs', blurb: 'Grave herbs and tinctures.', sells: ['ingredients', 'pots'], plants: ['asphodel', 'mandrake', 'wolfsbane', 'belladonna', 'waterlily', 'mistletoe'] },
  cormac: { title: 'The Drowned Bell', blurb: 'General goods.', sells: ['pots', 'goods', 'jewels'] },
  masako: { title: 'Masako\u2019s polishing house', blurb: 'Blades and light armor.', sells: ['weapons', 'light'], bases: ['sword', 'dagger', 'spear', 'bow'] },
  oyuki: { title: 'The Lantern Teahouse', blurb: 'Teas, charms and goods.', sells: ['pots', 'goods', 'jewels'] },
  ryo: { title: 'Ryo\u2019s mountain herbs', blurb: 'Rare roots and mushrooms.', sells: ['ingredients', 'pots'], plants: ['lingzhi', 'ginseng', 'edelweiss', 'soma', 'peach', 'flyagaric'] },
  sabu: { title: 'The dock market', blurb: 'Goods from every road.', sells: ['goods', 'ingots', 'jewels', 'pots'] },
  nefret: { title: 'The sun-forge', blurb: 'Weapons and both weights of armor.', sells: ['weapons', 'heavy', 'light'] },
  hapu: { title: 'The House of Beer', blurb: 'Food and drink.', sells: ['pots', 'goods'] },
  mani: { title: 'Mani\u2019s pearls', blurb: 'Jewels and trade goods.', sells: ['jewels', 'goods'] },
  kadru: { title: 'Kadru\u2019s lagoon apothecary', blurb: 'Water herbs and poisons.', sells: ['ingredients', 'pots'], plants: ['bluelotus', 'waterlily', 'moly', 'belladonna', 'marigold', 'soma'] },
  arjun: { title: 'Arjun\u2019s bows', blurb: 'Bows, daggers and light armor.', sells: ['light', 'weapons'], bases: ['bow', 'dagger'] },
  tezca: { title: 'The obsidian workshop', blurb: 'Weapons and heavy armor.', sells: ['weapons', 'heavy', 'ingots'] },
  xochi: { title: 'Xochi\u2019s flowers', blurb: 'Flowers, roots and tinctures.', sells: ['ingredients', 'pots'], plants: ['marigold', 'silphium', 'yarrow', 'bluelotus', 'peach', 'mugwort'] },
  cuauh: { title: 'The ball-court tavern', blurb: 'Food, drink and goods.', sells: ['pots', 'goods'] },
  goibniu: { title: 'Goibniu\u2019s forge', blurb: 'Spears, swords and plate.', sells: ['weapons', 'heavy', 'ingots'] },
  aine: { title: 'Aine\u2019s mead-hall', blurb: 'Mead and goods.', sells: ['pots', 'goods', 'jewels'] },
  fiadh: { title: 'The druid\u2019s stores', blurb: 'Forest herbs.', sells: ['ingredients', 'pots'], plants: ['mistletoe', 'rowan', 'fernflower', 'wolfsbane', 'flyagaric', 'yarrow'] },
  edda: { title: 'The mill', blurb: 'Food and tinctures.', sells: ['pots', 'goods'] },
  marta: { title: 'The ferry house', blurb: 'Goods.', sells: ['pots', 'goods'] },
  holla: { title: 'The salt house', blurb: 'Goods.', sells: ['pots', 'goods'] },
  asa: { title: 'The steading', blurb: 'Goods and light armor.', sells: ['pots', 'goods', 'light'] },
});

// ---------- guilds ----------
export const GUILDS = {
  shieldoath: { name: 'The Shield-Oath', kind: 'warriors', leader: 'thyra', town: 'jarnvik', ranks: ['Oath-Thrall', 'Sworn', 'Shieldbearer', 'Spear-Sister or Spear-Brother', 'Hearth-Guard', 'Housecarl', 'Champion', 'Oathkeeper'],
    blurb: 'Sell-swords who swear on a shield. Contracts against beasts, bandits and worse.', join: 'Hold out your hand. Swear to defend who pays you, and never to break a shield you were paid to hold. Good. You are Oath-Thrall now. Ask me for work.' },
  ibis: { name: 'The Ibis Lyceum', kind: 'mages', leader: 'thothmes', town: 'sahrun', ranks: ['Initiate', 'Copyist', 'Scribe', 'Adept', 'Lector', 'Magus', 'Master', 'Archmagus'],
    blurb: 'Scholars of every magic, keepers of the great library of Sahrun.', join: 'Write your name here, in the book. Not that one, that one eats names. Welcome, Initiate.' },
  ninetails: { name: 'The Nine Tails', kind: 'thieves', leader: 'kuzunoha', town: 'kitsugawa', ranks: ['Pawprint', 'Whisker', 'One-Tail', 'Three-Tails', 'Five-Tails', 'Seven-Tails', 'Eight-Tails', 'Nine-Tails'],
    blurb: 'Fox-spirit thieves who rob hoarders and never kill.', join: 'You took my teacup while I was talking. Good. Keep it. You are a Pawprint now. Crouch and keep your hands quick; most of our work is lifting things from purses and pockets.' },
  wolfshead: { name: 'The Wolfshead Band', kind: 'raiders', leader: 'kesta', town: 'wolfshead', ranks: ['Hanger-On', 'Footpad', 'Roadman', 'Raider', 'Reaver', 'Wolf-Blade', 'Wolf-Captain', 'Wolfshead'],
    blurb: 'Outlaws who toll the roads and raid the rich. Members are safe in the bandit camps.', join: 'Take this wolf-tooth and wear it where the crews can see it. They will not shoot you now, unless you give them a reason. You are a Hanger-On. Ask me for work.' },
  silentscale: { name: 'The Silent Scale', kind: 'assassins', leader: 'ammet', town: 'brannoc', ranks: ['Feather', 'Reed', 'Knife', 'Shade', 'Weigher', 'Hand of the Scale', 'Devourer', 'Mother\u2019s Voice'],
    blurb: 'Anubari judges who weigh the hearts of the guarded and the guilty.', join: 'Every contract is a heart we have weighed and found heavy. You do not choose who. You choose how. Welcome, Feather.' },
};

// ---------- quests ----------
// New kinds: slay (place, foe [key, name]), clear (dungeon), steal (from, item), and fetch/visit using PLACES or DUNGEONS.
// after: quest id that must be complete. guild: you must belong. main: part of the main story, gated by needLvl.
const Q = q => QUESTS.push(q);
// Main quest, Acts II and III
Q({ id: 'm_barque', main: 1, giver: 'maren', title: 'The Empty Barque', kind: 'deliver', to: 'ankhuret', needMain: 4, needLvl: 4, item: 'Maren\u2019s letter',
  text: 'The Hollow Crown spoke of a boat with no rower. Maren sends you east, past Karum Sahr, to the city of Sahrun and the High Lector of the Barque.', done: 'A crown cut from the skull of the Deep-Mother, and it speaks to you. Then you are the one the dead whisper about. Sit. I will tell you what has happened to the sun.', reward: { gold: 150, xp: 1 } });
Q({ id: 'm_helmsman', main: 1, after: 'm_barque', giver: 'ankhuret', title: 'The Helmsman Below', kind: 'clear', dungeon: 'helmsman', item: 'the Helmsman\u2019s Ankh', needLvl: 5,
  text: 'The Helmsman who rowed the Sun Barque was dragged into his own tomb, west of Sahrun. Enter the Tomb of the Helmsman, put what is left of him to rest, and bring back his ankh.', done: 'Neb-Ra\u2019s ankh. He is at rest, then. Now the Barque needs a new hand on the oar, and new strength to sail down. Four things the old songs name: the wind, the fire, the water and the cold.', reward: { gold: 300, gear: 1 } });
Q({ id: 'm_feather', main: 1, after: 'm_helmsman', giver: 'ankhuret', title: 'The Feather of the Wind', kind: 'clear', dungeon: 'windpyramid', item: 'the Feather of the Wind', needLvl: 7,
  text: 'Far to the south, in Quetzal Heights, the Wind Pyramid has fallen silent. Speak with Itzel in Tollan if you need guidance, then take the Feather of the Wind from the pyramid\u2019s heart.', done: 'The feather of the plumed serpent. The Barque will fly with the wind again. Next, the fire.', reward: { gold: 350, jewel: 1 } });
Q({ id: 'm_fire', main: 1, after: 'm_feather', giver: 'ankhuret', title: 'The Bound Flame', kind: 'clear', dungeon: 'brassprison', item: 'the Ember of Shamhat', needLvl: 9,
  text: 'East of Sahrun a brass ifrit has been bound in a prison for an Age. Its fire is the only fire hot enough to light the Barque\u2019s lamp in the Underriver. Take its ember.', done: 'Smokeless fire, in a brass cage the size of a fist. Careful. It is still angry. Now the water.', reward: { gold: 400, gear: 1 } });
Q({ id: 'm_pearl', main: 1, after: 'm_fire', giver: 'vasuki', title: 'The Pearl of the Deep', kind: 'clear', dungeon: 'drownedtemple', item: 'the Pearl of the Deep', needLvl: 11, gate: 'm_fire',
  text: 'Rani Vasuki of Bhogavati keeps the oldest bargain with the sea. The Pearl of the Deep lies in the Drowned Temple, guarded by a priestess turned to stone and malice. Bring it out, and the Barque will float on any water, even the Underriver.', done: 'The Pearl. The sea gave it to us at the churning, and now we lend it to the sun. Take it to Sahrun with my blessing, and do not lose it.', reward: { gold: 450, jewel: 1 } });
Q({ id: 'm_rime', main: 1, after: 'm_pearl', giver: 'haldor', title: 'The Rime-Heart', kind: 'clear', dungeon: 'rimeheart', item: 'the Rime-Heart', needLvl: 13, gate: 'm_pearl',
  text: 'The Barque\u2019s hull cracked when the Helmsman fell. Only ice from Ymir\u2019s own heart, kept in the Rime Cave high in Jotunfell, can seal it against the heat of the Underriver. A white wyrm sleeps on it.', done: 'You came back down the ice road with the Rime-Heart. The old giant would be proud, or hungry. Go back to the Lector.', reward: { gold: 500, gear: 1 } });
Q({ id: 'm_lantern', main: 1, after: 'm_rime', giver: 'ferry', title: 'The Ferryman\u2019s Lantern', kind: 'clear', dungeon: 'kharos', item: 'Kharos\u2019s Lantern', needLvl: 15, gate: 'm_rime',
  text: 'No boat finds its way through the Underriver without Kharos\u2019s lantern, and a strigoi stole it from his landing in the far north of the Greyfen. Take it back.', done: 'The lantern. It is lit, and it is pointing south and east, toward Sahrun. Kharos will want it back when you are done. Kharos always gets things back.', reward: { gold: 500, jewel: 1 } });
Q({ id: 'm_descent', main: 1, after: 'm_lantern', giver: 'ankhuret', title: 'The Descent', kind: 'clear', dungeon: 'underriver', item: 'the Sun-Disk', needLvl: 18, final: 1,
  text: 'Wind, fire, water, cold and the lantern. The Barque is ready. Enter the Gate of the Underriver, follow the dark water down to the place where the sun is swallowed, and face Apeth.', done: 'The Coil of Night is broken, and the sun-disk is in your hands. Now choose. The crown on your head could make you king of the dead. The disk in your hands could rekindle the sun. Or you could let this tired Age end, and let the next one begin.', reward: { gold: 2000, gear: 1, jewel: 1 } });

// Shield-Oath (warriors)
const G1 = 'shieldoath';
Q({ id: 'so1', guild: G1, giver: 'thyra', title: 'Toll-Takers', kind: 'kill', target: 'bandit', n: 4, text: 'Bandits are taking tolls on every road out of Jarnvik. Kill four of them, anywhere, and the Oath gets paid by the farmers.', done: 'Four fewer toll-takers. The farmers paid, and so do I.', reward: { gold: 120, rank: 1 } });
Q({ id: 'so2', guild: G1, after: 'so1', giver: 'thyra', title: 'Hrolf the Red', kind: 'slay', place: 'redcamp', foe: ['marauder', 'Hrolf the Red'], text: 'Hrolf the Red leads them, from a camp east of Jarnvik. Kill him and break the camp.', done: 'Hrolf\u2019s axe on my wall. That will do.', reward: { gold: 200, rank: 1, gearOf: ['weapon', 'axe'] } });
Q({ id: 'so3', guild: G1, after: 'so2', giver: 'thyra', title: 'Bridge Trolls', kind: 'kill', target: 'troll', n: 2, needLvl: 7, text: 'Two trolls have taken the bridges of Hrimmark. Fire stops their healing. Kill them.', done: 'Two trolls. You smell like them. Take your coin and take a bath.', reward: { gold: 260, rank: 1 } });
Q({ id: 'so4', guild: G1, after: 'so3', giver: 'thyra', title: 'The Oathbreaker', kind: 'clear', dungeon: 'oathbarrow', item: 'the Broken Shield', needLvl: 8, text: 'Eirik broke the first oath and was buried with the shield he broke, south-east of the White Cairn. The barrow has woken. End him and bring the shield home.', done: 'The broken shield. We will hang it in the hall so every new sword sees it.', reward: { gold: 320, rank: 1, gearOf: ['shield', 'heavy'] } });
Q({ id: 'so5', guild: G1, after: 'so4', giver: 'thyra', title: 'Riders of the Storm', kind: 'kill', target: 'wildhunt', n: 2, needLvl: 11, text: 'The Wild Hunt has ridden through two Hrimmark steadings. Unhorse two of its riders.', done: 'Two riders of the Hunt. They will remember your name, which is not entirely good news.', reward: { gold: 380, rank: 1 } });
Q({ id: 'so6', guild: G1, after: 'so5', giver: 'thyra', title: 'The Bull of the Labyrinth', kind: 'slay', place: 'labyrinth', foe: ['bull', 'Asterion the Bull-King'], needLvl: 13, text: 'Sahrun\u2019s merchants pay well to have the bull-king of the sunken labyrinth killed. He has eaten too many caravans.', done: 'You walked into the labyrinth and walked out. Most do not. Housecarl, you are.', reward: { gold: 450, rank: 1, jewel: 1 } });
Q({ id: 'so7', guild: G1, after: 'so6', giver: 'thyra', title: 'Thrym\u2019s Thane', kind: 'clear', dungeon: 'thrymhall', item: 'Thrym\u2019s Horn', needLvl: 15, text: 'In the Hall of Thrym a frost-thane gathers trolls for a war on the lowlands. Break his hall.', done: 'The thane\u2019s horn. Blow it and every troll in Jotunfell will know who killed him. Do not blow it.', reward: { gold: 550, rank: 1 } });
Q({ id: 'so8', guild: G1, after: 'so7', giver: 'thyra', title: 'The Wyrm of Ymir\u2019s Tooth', kind: 'slay', place: 'ymirpeak', foe: ['lindworm', 'Nidhogg\u2019s Get'], needLvl: 18, text: 'A wyrm of Nidhogg\u2019s brood nests on Ymir\u2019s Tooth, the highest peak in Jotunfell. Kill it, and you are the Oath.', done: 'Oathkeeper. The shield is yours to hold now, and the Oath with it.', reward: { gold: 900, rank: 1, unique: 'oathshield' } });
// Ibis Lyceum (mages)
const G2 = 'ibis';
Q({ id: 'ib1', guild: G2, giver: 'thothmes', title: 'Shards for the Lamps', kind: 'bring', need: { soul: 3 }, text: 'The library lamps burn soul shards. Bring three.', done: 'Light to read by. Thank you, Initiate.', reward: { gold: 100, rank: 1, train: ['elem', 10] } });
Q({ id: 'ib2', guild: G2, after: 'ib1', giver: 'thothmes', title: 'The Three Ley Stones', kind: 'visit', places: ['leystone_e', 'leystone_w', 'leystone_s'], text: 'Stand at the three great ley stones of Sahrun, Hrimmark and Tir Sidhe and listen. Report what they sing.', done: 'All three are singing in a minor key. Interesting. Worrying, but interesting.', reward: { gold: 220, rank: 1, train: ['myst', 15] } });
Q({ id: 'ib3', guild: G2, after: 'ib2', giver: 'thothmes', title: 'The Library of Ashes', kind: 'clear', dungeon: 'shamash', item: 'the Tablet of Shamash', needLvl: 7, text: 'Our old library south of the city burned three centuries ago and was never emptied. Something still guards the Tablet of Shamash there.', done: 'The sun-god\u2019s own law, in his own clay. Scribe, you are.', reward: { gold: 300, rank: 1, jewel: 1 } });
Q({ id: 'ib4', guild: G2, after: 'ib3', giver: 'thothmes', title: 'Walking Clay', kind: 'kill', target: 'golem', n: 3, needLvl: 9, text: 'Three of our clay servants walked out of the workshop and into the desert. Unmake them.', done: 'Three golems. The word on their brows was spelled wrong. No wonder.', reward: { gold: 320, rank: 1, train: ['ward', 15] } });
Q({ id: 'ib5', guild: G2, after: 'ib4', giver: 'thothmes', title: 'The Necromancer of the Leaning Tower', kind: 'slay', place: 'necrotower', foe: ['necromancer', 'Neferkaset'], needLvl: 10, text: 'Neferkaset was expelled for raising the dead in the reading room. He has a tower in the Greyfen now, and an army. End his studies.', done: 'Neferkaset. A gifted student. A terrible person. Lector, you are.', reward: { gold: 400, rank: 1, gearOf: ['amulet', null] } });
Q({ id: 'ib6', guild: G2, after: 'ib5', giver: 'thothmes', title: 'The Drink of the Gods', kind: 'bring', need: { soma: 2, lingzhi: 2 }, needLvl: 12, text: 'For a ritual of seeing, bring two soma from the high peaks and two lingzhi mushrooms.', done: 'Soma and the mushroom of immortality. I saw a great deal. Most of it was about you.', reward: { gold: 420, rank: 1, train: ['alchemy', 20] } });
Q({ id: 'ib7', guild: G2, after: 'ib6', giver: 'thothmes', title: 'The Moon Mirror', kind: 'fetch', place: 'moonshrine', item: 'the Moon Mirror', needLvl: 14, text: 'At the Moon-Viewing Shrine in Kumohara the tengu guard a mirror that shows the true shape of spells. Borrow it.', done: 'Look into it. No, not too long. Master, you are.', reward: { gold: 500, rank: 1, jewel: 1 } });
Q({ id: 'ib8', guild: G2, after: 'ib7', giver: 'thothmes', title: 'The Star-Reed', kind: 'clear', dungeon: 'jadetomb', item: 'the Star-Reed', needLvl: 17, text: 'Thoth\u2019s first reed pen, which wrote the first word, was buried with the Jade Emperor in Kumohara. Bring it home.', done: 'The Star-Reed. With it, every spell you write writes itself a little better. Archmagus.', reward: { gold: 900, rank: 1, unique: 'starreed' } });
// Nine Tails (thieves)
const G3 = 'ninetails';
Q({ id: 'nt1', guild: G3, giver: 'kuzunoha', title: 'The Daimyo\u2019s Comb', kind: 'steal', from: 'daimyo', item: 'a jade comb', text: 'Lord Tadamori wears a jade comb he took in taxes. Crouch, get close and lift it from him.', done: 'A jade comb, and no one screamed. A Whisker, you are.', reward: { gold: 120, rank: 1, train: ['sneak', 10] } });
Q({ id: 'nt2', guild: G3, after: 'nt1', giver: 'kuzunoha', title: 'The Toll Ledger', kind: 'fetch', place: 'quarry', item: 'the toll ledger', text: 'Bandits at the Old Quarry keep a ledger of who pays them. The ledger is worth more than their gold. Fetch it.', done: 'Ah, look who has been paying bandits. Lovely.', reward: { gold: 200, rank: 1, train: ['lock', 15] } });
Q({ id: 'nt3', guild: G3, after: 'nt2', giver: 'kuzunoha', title: 'The Merchant\u2019s Seal', kind: 'steal', from: 'sabu', item: 'Sabu\u2019s seal ring', needLvl: 6, text: 'Sabu of Sahrun stamps false weights with a seal ring. Lift it.', done: 'His scales will be honest for a week. One-Tail.', reward: { gold: 260, rank: 1 } });
Q({ id: 'nt4', guild: G3, after: 'nt3', giver: 'kuzunoha', title: 'Spider Silk', kind: 'clear', dungeon: 'kumocave', item: 'a bolt of jorogumo silk', needLvl: 8, text: 'The finest silk in the world is spun by spider-women in the caves east of here. They do not sell it.', done: 'Silk that turns a blade. You will want armor of it. Three-Tails.', reward: { gold: 320, rank: 1, gearOf: ['chest', 'light'] } });
Q({ id: 'nt5', guild: G3, after: 'nt4', giver: 'kuzunoha', title: 'The Jarl\u2019s Purse', kind: 'steal', from: 'highjarl', item: 'the High Jarl\u2019s signet', needLvl: 10, text: 'Gunnhild of Jarnvik owes the guild. She knows why. Lift her signet so she remembers.', done: 'Now she will remember. Five-Tails.', reward: { gold: 380, rank: 1 } });
Q({ id: 'nt6', guild: G3, after: 'nt5', giver: 'kuzunoha', title: 'Night Market Pearls', kind: 'fetch', place: 'nightmarket', item: 'a box of black pearls', needLvl: 12, text: 'At the Night Market spider-women trade black pearls with the nue. Help yourself to the box.', done: 'Black pearls! I will wear one and sell the rest twice.', reward: { gold: 450, rank: 1, jewel: 1 } });
Q({ id: 'nt7', guild: G3, after: 'nt6', giver: 'kuzunoha', title: 'The Serpent Vault', kind: 'clear', dungeon: 'nagavault', item: 'the Naga Jewel', needLvl: 14, text: 'The nagas keep their jewel of the deep in a vault on the southern coast. The Rani will never notice one is missing. She has a great many.', done: 'It glows when it is near water. Eight-Tails.', reward: { gold: 550, rank: 1 } });
Q({ id: 'nt8', guild: G3, after: 'nt7', giver: 'kuzunoha', title: 'The Star-Ball', kind: 'slay', place: 'onifort', foe: ['oni', 'Shuten the Oni Lord'], needLvl: 17, text: 'Every fox carries a star-ball, its soul. Shuten, lord of the oni, stole mine a century ago and wears it on his belt. It is the only time I will ask you to fight. Bring it back.', done: 'My star-ball. Thank you. Wear my ninth tail, Nine-Tails.', reward: { gold: 900, rank: 1, unique: 'foxcape' } });
// Silent Scale (assassins)
const G4 = 'silentscale';
Q({ id: 'ss1', guild: G4, giver: 'ammet', title: 'The Toll-Keeper', kind: 'slay', place: 'quarry', foe: ['bandit', 'Gorm Two-Purses'], text: 'Gorm Two-Purses hangs debtors from the quarry crane. His heart is heavy. Make it still.', done: 'Light as a feather now. Reed, you are.', reward: { gold: 150, rank: 1, train: ['sneak', 10] } });
Q({ id: 'ss2', guild: G4, after: 'ss1', giver: 'ammet', title: 'The Smuggler Queen', kind: 'slay', place: 'smugglers', foe: ['marauder', 'Red Ottilie'], needLvl: 5, text: 'Red Ottilie sells children to the slave-boats at Smugglers\u2019 Cove. Weighed, and found wanting.', done: 'The boats will find another cove. Then we will find them.', reward: { gold: 230, rank: 1 } });
Q({ id: 'ss3', guild: G4, after: 'ss2', giver: 'ammet', title: 'The Mire-Queen', kind: 'clear', dungeon: 'fennhaven', item: 'the Mire-Queen\u2019s veil', needLvl: 7, text: 'A banshee queen has made a barrow in the Greyfen into a court of drowned. She has been weighed before, and escaped. Not this time.', done: 'Her veil. Burn it on the rowan fire. Knife, you are.', reward: { gold: 300, rank: 1, gearOf: ['weapon', 'dagger'] } });
Q({ id: 'ss4', guild: G4, after: 'ss3', giver: 'ammet', title: 'Keeper of Greyhook', kind: 'slay', place: 'banditkeep', foe: ['marauder', 'Captain Vane'], needLvl: 9, text: 'Captain Vane holds Greyhook Keep south-east of the Vale and taxes every road with a gallows. His guards are many. Be quieter than they are.', done: 'Shade, you are. Your footsteps are getting lighter. So is your heart.', reward: { gold: 360, rank: 1 } });
Q({ id: 'ss5', guild: G4, after: 'ss4', giver: 'ammet', title: 'The Wolf-Mother', kind: 'slay', place: 'wolfden', foe: ['fenwolf', 'Grisla the Wolf-Mother'], needLvl: 10, text: 'Not every heavy heart is a person. The Wolf-Mother has eaten three shepherds this winter, west of the Vale.', done: 'Even the wolves will sleep easier. Weigher.', reward: { gold: 400, rank: 1 } });
Q({ id: 'ss6', guild: G4, after: 'ss5', giver: 'ammet', title: 'The Green Knight', kind: 'slay', place: 'greenknight', foe: ['leshen', 'The Green Knight of the Chapel'], needLvl: 12, text: 'At the Green Chapel in Tir Sidhe a forest-lord in green armor beheads any who come to bargain. He cannot be killed by a blow he sees coming.', done: 'He never saw it. Hand of the Scale.', reward: { gold: 480, rank: 1, jewel: 1 } });
Q({ id: 'ss7', guild: G4, after: 'ss6', giver: 'ammet', title: 'The Serpent of the Isle', kind: 'slay', place: 'serpentisle', foe: ['lamia', 'Mother of Lamiae'], needLvl: 14, text: 'On Serpent Isle off the eastern coast the first lamia eats children she lures from Bhogavati. Weigh her.', done: 'Devourer. We devour the devourers.', reward: { gold: 560, rank: 1 } });
Q({ id: 'ss8', guild: G4, after: 'ss7', giver: 'ammet', title: 'The Hollow Huntsman', kind: 'clear', dungeon: 'sidhemound', item: 'the Huntsman\u2019s heart', needLvl: 17, text: 'The Huntsman of the Hollow Hill leads the Wild Hunt for a dead king. His heart has been heavy for a thousand years. Bring it to me and the scale will finally tip.', done: 'A thousand years of weight. You are the Mother\u2019s Voice now, and this blade is yours.', reward: { gold: 900, rank: 1, unique: 'maatknife' } });

// Wolfshead Band (raiders and outlaws)
const G5 = 'wolfshead';
Q({ id: 'wh1', guild: G5, giver: 'kesta', title: 'The Reeve\u2019s Purse', kind: 'steal', from: 'aldo', item: 'Millbrook\u2019s tax purse', text: 'Aldo, the reeve of Millbrook, carries the village tax to Harrowmere once a month. This month he will carry it to us. Crouch close and lift the purse.', done: 'Light fingers and no blood. Footpad, then.', reward: { gold: 120, rank: 1, train: ['pick', 10] } });
Q({ id: 'wh2', guild: G5, after: 'wh1', giver: 'kesta', title: 'A Crew That Won\u2019t Pay', kind: 'slay', place: 'p8_8', foe: ['marauder', 'Black Osric'], needLvl: 4, text: 'Black Osric runs Oakford Hold and has stopped paying his tithe to the hall. He thinks the hills are his now. Show his crew who they answer to. Only Osric needs to die; his crew will fight for him while he lives.', done: 'Osric\u2019s crew pays again, and they pay double. Roadman.', reward: { gold: 200, rank: 1, train: ['axe', 10] } });
Q({ id: 'wh3', guild: G5, after: 'wh2', giver: 'kesta', title: 'Winter Stores', kind: 'bring', need: { pelt: 6, iron: 4 }, needLvl: 5, text: 'Winter comes to the hollow before it comes to the towns. Bring six pelts and four iron ore, and nobody here freezes or goes without a blade.', done: 'Warm and armed. Raider.', reward: { gold: 240, rank: 1, gearOf: ['chest', 'light'] } });
Q({ id: 'wh4', guild: G5, after: 'wh3', giver: 'kesta', title: 'The Jarl\u2019s Tribute', kind: 'steal', from: 'jarl', item: 'the tribute ring of Ravensholm', needLvl: 7, text: 'The jarl of Ravensholm wears the ring his karls kiss when they pay him. Let them kiss an empty finger.', done: 'He will be counting his fingers for a week. Reaver.', reward: { gold: 320, rank: 1 } });
Q({ id: 'wh5', guild: G5, after: 'wh4', giver: 'kesta', title: 'The Thief-Taker', kind: 'slay', place: 'p10_6', foe: ['marauder', 'Bjarka the Thief-Taker'], needLvl: 9, text: 'Bjarka takes Harrowmere\u2019s silver to hang outlaws, and she has hanged three of ours. She has camped at Lethfen with her hired swords to hunt for this hollow. Find her first.', done: 'No more ropes for us this year. Wolf-Blade.', reward: { gold: 400, rank: 1, jewel: 1 } });
Q({ id: 'wh6', guild: G5, after: 'wh5', giver: 'kesta', title: 'The Wyrm\u2019s Hoard', kind: 'slay', place: 'dragonfen', foe: ['lindworm', 'the Wyrm of the Mere'], needLvl: 12, text: 'A lindworm sleeps on a toll-house\u2019s worth of gold at the Wyrm-Mere. The towns call that a monster. We call it a bank with one guard.', done: 'Gold, and a wyrm\u2019s tooth for the hall. Wolf-Captain.', reward: { gold: 520, rank: 1, gearOf: ['weapon', 'axe'] } });
Q({ id: 'wh7', guild: G5, after: 'wh6', giver: 'kesta', title: 'The Salt Road Toll', kind: 'fetch', place: 'smugglers', item: 'the smugglers\u2019 strongbox', needLvl: 14, text: 'The smugglers of the southern cove run the salt road without paying the Band a coin. Take their strongbox from the cove. That is the toll, with interest.', done: 'Heavier than it looks. They will pay the toll from now on.', reward: { gold: 600, rank: 0 } });
Q({ id: 'wh8', guild: G5, after: 'wh7', giver: 'kesta', title: 'The Bandit-King', kind: 'slay', place: 'wb14', foe: ['yaoguai', 'Huang the Bandit-King'], needLvl: 17, text: 'In the east a yaoguai calls himself the king of all bandits and taxes our crews on the eastern roads. There is only one head of the wolves. Bring me his crown, and that head is yours after me.', done: 'A demon\u2019s crown. Keep it; I have no use for a crown. From today the Band answers to you as much as to me. Wolfshead.', reward: { gold: 900, rank: 1, unique: 'wolfcrown' } });

// Side quests in the regions
Q({ id: 'jv_wolves', giver: 'ragna', title: 'Wolves at the Herd', kind: 'kill', target: 'fenwolf', n: 6, text: 'Fenwolves are taking Jarnvik\u2019s goats on the high pastures. Kill six.', done: 'Six! The goatherds will drink to you tonight.', reward: { gold: 140, pots: { hp: 2 } } });
Q({ id: 'jv_runes', giver: 'skuli', title: 'The Rune Stones', kind: 'visit', places: ['leystone_w', 'giantscairn'], text: 'Skuli wants rubbings of the runes on the Hrimmark Ley Stone and the White Cairn.', done: 'These runes say \u201cHere lies a giant, do not wake him\u201d. Good advice. Take this for your trouble.', reward: { gold: 160, train: ['enchant', 15] } });
Q({ id: 'kh_giant', giver: 'haldor', title: 'The Cairn Troll', kind: 'slay', place: 'giantscairn', foe: ['troll', 'Old Cairn-Back'], needLvl: 6, text: 'A troll older than Kaldheim sleeps on the White Cairn and wakes hungry each spring. It is spring.', done: 'Old Cairn-Back is dead? My grandfather would not believe it. Neither do I. Take this.', reward: { gold: 260, gearOf: ['helmet', 'heavy'] } });
Q({ id: 'kh_furs', giver: 'frida', title: 'Furs for the Ice Road', kind: 'bring', need: { pelt: 8 }, text: 'Frida needs eight pelts to clothe the ice-road wardens.', done: 'Warm wardens are awake wardens. Here, a cloak for you too.', reward: { gold: 120, gearOf: ['cape', null] } });
Q({ id: 'br_drowned', giver: 'mathra', title: 'The Drowned Walk', kind: 'kill', target: 'wight', n: 6, text: 'The drowned are walking up the causeway at night. Put six of them down.', done: 'Six fewer drowned at my door. The fen thanks you, in its way.', reward: { gold: 180, mats: { silver: 2 } } });
Q({ id: 'br_herbs', giver: 'dervla', title: 'Grave Herbs', kind: 'bring', need: { asphodel: 3, mandrake: 2 }, text: 'Dervla needs three asphodel and two mandrake for the burial rites.', done: 'The dead will sleep well on these. Let me show you their secrets.', reward: { gold: 120, learn: ['asphodel', 'mandrake'] } });
Q({ id: 'br_banshee', giver: 'cormac', title: 'The Keening at Night', kind: 'kill', target: 'banshee', n: 2, needLvl: 7, text: 'Two banshees keen outside the Drowned Bell every night. No one sleeps. Kill them.', done: 'Silence! Beautiful silence. Your bed is free for a year.', reward: { gold: 240, pots: { hp: 3 } } });
Q({ id: 'kg_kappa', giver: 'daimyo', title: 'Kappa in the Rice', kind: 'kill', target: 'kappa', n: 4, text: 'Kappa are drowning horses in the paddies. Kill four. Bow to them first; they will bow back and spill their head-water.', done: 'The paddies are safe. A gift from my armory.', reward: { gold: 200, gearOf: ['weapon', 'sword'] } });
Q({ id: 'kg_herbs', giver: 'ryo', title: 'Roots of Long Life', kind: 'bring', need: { ginseng: 3, lingzhi: 1 }, text: 'Ryo needs three ginseng and one lingzhi for the daimyo\u2019s mother.', done: 'She will live to a hundred and complain the whole time. Thank you.', reward: { gold: 160, learn: ['ginseng', 'lingzhi'] } });
Q({ id: 'kg_tengu', giver: 'oyuki', title: 'The Long-Nosed Thieves', kind: 'kill', target: 'tengu', n: 3, needLvl: 9, text: 'Tengu steal the teahouse\u2019s lanterns. Kill three.', done: 'My lanterns are safe. Have some tea, and this.', reward: { gold: 260, jewel: 1 } });
Q({ id: 'sh_lamia', giver: 'sabu', title: 'The Oasis Road', kind: 'kill', target: 'lamia', n: 3, needLvl: 8, text: 'Lamiae lure caravan drivers off the oasis road. Kill three.', done: 'The caravans will move again. Business!', reward: { gold: 280, mats: { silk: 3 } } });
Q({ id: 'sh_scarab', giver: 'hapu', title: 'Beer for the Gods', kind: 'bring', need: { silphium: 3, bluelotus: 2 }, text: 'Hapu brews the temple beer with silphium and lotus. Bring three and two.', done: 'The gods will be very relaxed this year.', reward: { gold: 150, pots: { hp: 2, mp: 2 } } });
Q({ id: 'sh_hounds', giver: 'nefret', title: 'Hounds of the Waste', kind: 'kill', target: 'hellhound', n: 3, needLvl: 9, text: 'Hellhounds are fouling the sun-forge\u2019s ore pits. Kill three.', done: 'The pits are clear. Let me temper something for you.', reward: { gold: 240, gearOf: ['greaves', 'heavy'] } });
Q({ id: 'bh_rusalka', giver: 'mani', title: 'The Singing Waters', kind: 'kill', target: 'rusalka', n: 3, text: 'Rusalki are drowning pearl-divers in the lagoons. Kill three.', done: 'The divers can dive again. A pearl for you.', reward: { gold: 200, jewel: 1 } });
Q({ id: 'bh_lotus', giver: 'kadru', title: 'The Lotus Eaters', kind: 'bring', need: { bluelotus: 4, waterlily: 2 }, text: 'Kadru needs four blue lotus and two rusalka lilies.', done: 'Lovely. I will try not to eat them all myself.', reward: { gold: 160, learn: ['bluelotus', 'waterlily'] } });
Q({ id: 'bh_isle', giver: 'vasuki', title: 'Serpent Isle', kind: 'visit', places: ['serpentisle', 'smugglers'], needLvl: 8, text: 'The Rani wants to know who is landing boats on Serpent Isle and at Smugglers\u2019 Cove. Go and look.', done: 'Lamiae and smugglers. As I feared. Take this for your eyes.', reward: { gold: 220, gear: 1 } });
Q({ id: 'tl_basilisk', giver: 'tezca', title: 'The Stone-Eyed', kind: 'kill', target: 'basilisk', n: 2, needLvl: 10, text: 'Basilisks are turning maize-farmers to stone. Kill two. Do not look them in the eye.', done: 'Two basilisks. And you are not a statue. Take this blade.', reward: { gold: 300, gearOf: ['weapon', 'spear'] } });
Q({ id: 'tl_cenote', giver: 'itzel', title: 'The Rain Cenote', kind: 'clear', dungeon: 'tlaloc', item: 'the Rain-Jade', needLvl: 9, text: 'The rain has stopped falling on the western terraces. Something in the Rain Cenote is drinking it. Kill it and bring back the Rain-Jade.', done: 'Rain! You can smell it already. The god of rain owes you a favour, and so do I.', reward: { gold: 350, jewel: 1 } });
Q({ id: 'tl_marigold', giver: 'xochi', title: 'Flowers for the Dead', kind: 'bring', need: { marigold: 6 }, text: 'Xochi needs six marigolds for the Day of the Dead altars.', done: 'Now the dead will find their way home. Some of them owe me money.', reward: { gold: 140, learn: ['marigold', 'peach'] } });
Q({ id: 'lm_hunt', giver: 'nuala', title: 'The Huntsman\u2019s Hounds', kind: 'kill', target: 'cusith', n: 3, text: 'Three cu-sith hounds of the Hunt are loose on the green hills. Bring them down.', done: 'You have killed fairy hounds and lived. The Queen is impressed, which she will deny.', reward: { gold: 220, jewel: 1 } });
Q({ id: 'lm_mistletoe', giver: 'fiadh', title: 'The Golden Sickle', kind: 'bring', need: { mistletoe: 3, rowan: 3 }, text: 'Fiadh needs three mistletoe and three rowan for the midwinter rite.', done: 'Rowan to keep them out, mistletoe to let the right ones in. Thank you.', reward: { gold: 140, learn: ['mistletoe', 'rowan'] } });
Q({ id: 'lm_kelpie', giver: 'aine', title: 'The Water-Horse', kind: 'kill', target: 'kelpie', n: 2, needLvl: 6, text: 'Kelpies have been taking riders into the loughs. Kill two.', done: 'Free mead for a month. And this.', reward: { gold: 200, gear: 1 } });
Q({ id: 'mb_bandits', giver: 'aldo', title: 'The Western Road', kind: 'kill', target: 'bandit', n: 3, text: 'Bandits are robbing millers on the western road. Kill three.', done: 'The road is safer. Thank you.', reward: { gold: 100, pots: { hp: 2 } } });
Q({ id: 'af_eels', giver: 'ewan', title: 'Something in the River', kind: 'kill', target: 'kappa', n: 2, text: 'Kappa are eating Ewan\u2019s eels. Kill two.', done: 'My eels are safe! Have an eel. Have several.', reward: { gold: 110, mats: { scale: 2 } } });
Q({ id: 'sm_song', giver: 'pip', title: 'The Lady in the Water', kind: 'kill', target: 'rusalka', n: 1, text: 'Pip says a lady sings in the salt-marsh at night, and that Pip\u2019s uncle walked into the water to find her.', done: 'She will not sing any more? Good. I will tell my aunt.', reward: { gold: 90, jewel: 1 } });
Q({ id: 'wc_goats', giver: 'herdsman', title: 'Missing Goats', kind: 'kill', target: 'troll', n: 1, needLvl: 6, text: 'A troll is eating Ketil\u2019s goats one a night. Kill it before he runs out of goats.', done: 'You killed it! I have three goats left. Take one. No? Take coin then.', reward: { gold: 200, gearOf: ['boots', 'heavy'] } });

// ---------- unique guild rewards ----------
export const UNIQUES = {
  oathshield: { slot: 'shield', base: 'heavy', name: 'Oathkeeper', bon: [{ t: 'attr', k: 'end', v: 12 }, { t: 'fx', k: 'block', v: 0.25 }, { t: 'fx', k: 'health', v: 40 }] },
  starreed: { slot: 'amulet', base: null, name: 'The Star-Reed', bon: [{ t: 'attr', k: 'int', v: 15 }, { t: 'fx', k: 'magicka', v: 60 }, { t: 'fx', k: 'spellCost', v: -0.15 }] },
  foxcape: { slot: 'cape', base: null, name: 'The Ninth Tail', bon: [{ t: 'skill', k: 'sneak', v: 20 }, { t: 'skill', k: 'lock', v: 15 }, { t: 'attr', k: 'agi', v: 10 }] },
  sundisk: { slot: 'amulet', base: null, name: 'The Sun-Disk', bon: [{ t: 'fx', k: 'regen', v: 2 }, { t: 'fx', k: 'health', v: 60 }, { t: 'attr', k: 'wil', v: 12 }] },
  hollowcrown: { slot: 'helmet', base: 'light', name: 'The Hollow Crown', bon: [{ t: 'skill', k: 'conj', v: 25 }, { t: 'attr', k: 'int', v: 12 }, { t: 'fx', k: 'magicka', v: 60 }] },
  wolfcrown: { slot: 'helmet', base: 'light', name: 'The Bandit-King\u2019s Crown', bon: [{ t: 'skill', k: 'axe', v: 15 }, { t: 'skill', k: 'speech', v: 15 }, { t: 'attr', k: 'str', v: 10 }, { t: 'fx', k: 'health', v: 40 }] },
  maatknife: { slot: 'weapon', base: 'dagger', name: 'Feather of Ma\u2019at', bon: [{ t: 'fx', k: 'crit', v: 0.1 }, { t: 'fx', k: 'dmgAll', v: 0.25 }, { t: 'skill', k: 'sneak', v: 10 }] },
};

// ---------- procedural places to explore ----------
// Camps, ruins, lairs, shrines, standing stones and dungeons scattered on a jittered 300 m grid.
export const POIS = [];
const KINDS = [['camp', 0.34], ['ruin', 0.16], ['lair', 0.12], ['dungeon', 0.16], ['shrine', 0.1], ['stones', 0.06], ['tower', 0.06]];
const WORDS = { camp: ['Camp', 'Hold', 'Den'], ruin: ['Ruins', 'Fallen Keep', 'Broken Hall'], lair: ['Lair', 'Nest', 'Hollow'], dungeon: ['Barrow', 'Cave', 'Tomb', 'Crypt'], shrine: ['Shrine', 'Wayshrine'], stones: ['Stones', 'Ring'], tower: ['Tower', 'Watch'] };
const THEME = { jotunfell: 'ice', greyfen: 'barrow', kumohara: 'cave', hrimmark: 'barrow', vale: 'barrow', sahrun: 'tomb', tirsidhe: 'hill', quetzal: 'temple', nagaloka: 'temple' };
{
  const r = rng(424242), STEP = 300, used = new Set();
  for (let gx = -10; gx <= 9; gx++) for (let gz = -10; gz <= 9; gz++) {
    const x0 = (gx + 0.2 + r() * 0.6) * STEP, z0 = (gz + 0.2 + r() * 0.6) * STEP;
    if (Math.max(Math.abs(x0), Math.abs(z0)) < 480 || Math.max(Math.abs(x0), Math.abs(z0)) > HALF - 380) continue;
    const [x, z] = toDisc(x0, z0);
    const h = rawH(x, z); if (h < WATER + 2 || h > 140) continue;
    if (Object.values(TOWNS).some(t => Math.hypot(t.x - x, t.z - z) < 260) || Object.values(PLACES).some(p => p.landmark && Math.hypot(p.x - x, p.z - z) < 180)) continue;
    let s = 0; for (const [dx, dz] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) s = Math.max(s, Math.abs(rawH(x + dx, z + dz) - h)); if (s > 7) continue;
    let pick = r(), kind = 'camp'; for (const [k, p] of KINDS) { if (pick < p) { kind = k; break; } pick -= p; }
    const R = regionAt(x, z), nm = R.namesA[Math.floor(r() * R.namesA.length)] + R.namesB[Math.floor(r() * R.namesB.length)];
    const name = `${nm} ${WORDS[kind][Math.floor(r() * WORDS[kind].length)]}`; if (used.has(name)) continue; used.add(name);
    const ros = R.enemies, n = kind === 'lair' ? 1 + Math.floor(r() * 2) : kind === 'camp' ? 3 + Math.floor(r() * 3) : kind === 'shrine' || kind === 'stones' ? Math.floor(r() * 2) : 2 + Math.floor(r() * 3);
    let base = ros[Math.floor(r() * ros.length)]; const types = [];
    const men = R.danger >= 5 ? ['marauder', 'marauder', 'banditarcher', 'bandit'] : ['bandit', 'bandit', 'banditarcher', 'marauder'];
    for (let i = 0; i < n; i++) types.push(kind === 'camp' ? (r() < 0.8 ? men[Math.floor(r() * (R.danger >= 3 ? 4 : 3))] : base) : kind === 'tower' && i === 0 ? 'necromancer' : ros[Math.floor(r() * ros.length)]);
    if (kind === 'lair') types.sort(() => 0); // one tough beast and maybe a friend
    const id = `p${gx + 10}_${gz + 10}`;
    const poi = { id, name, kind, x, z, region: R.key, types, danger: R.danger, seed: Math.floor(r() * 1e9) };
    if (kind === 'dungeon') { poi.dungeon = id; DUNGEONS[id] = { place: id, theme: THEME[R.key], rooms: 6 + Math.floor(r() * 5), boss: [ros[Math.floor(r() * ros.length)], null], extra: 1 + Math.floor(r() * 2), generic: 1 }; }
    POIS.push(poi); PLACES[id] = { name, x, z, kind, region: R.key, poi: 1 };
  }
}
// The round coast leaves the outer lands smaller: make sure every region still has dungeons to clear and every one of its creatures somewhere to be met.
for (const R of REGIONS) {
  const mine = POIS.filter(p => p.region === R.key), dun = mine.filter(p => p.kind === 'dungeon');
  const spare = mine.filter(p => ['ruin', 'tower', 'camp', 'stones'].includes(p.kind)).sort((a, b) => ['ruin', 'tower', 'stones', 'camp'].indexOf(a.kind) - ['ruin', 'tower', 'stones', 'camp'].indexOf(b.kind));
  while (dun.length < 4 && spare.length) { const p = spare.shift(), w = WORDS.dungeon[dun.length % WORDS.dungeon.length], h = Math.floor(hash(p.x, p.z) * 1e9);
    p.name = p.name.replace(/ [^ ]+( [^ ]+)?$/, '') + ' ' + w; p.kind = 'dungeon'; p.dungeon = p.id; PLACES[p.id].name = p.name; PLACES[p.id].kind = 'dungeon';
    p.types = p.types.filter(t => !['bandit', 'banditarcher', 'marauder'].includes(t)); if (!p.types.length) p.types = [R.enemies[h % R.enemies.length], R.enemies[(h >> 3) % R.enemies.length]];
    DUNGEONS[p.id] = { place: p.id, theme: THEME[R.key], rooms: 6 + (h % 5), boss: [R.enemies[(h >> 5) % R.enemies.length], null], extra: 1 + (h % 2), generic: 1 }; dun.push(p); }
  const hosts = mine.filter(p => p.kind !== 'shrine'); let j = 0;
  for (const e of new Set([...R.enemies, 'bandit', 'banditarcher', 'marauder'])) { let have = mine.reduce((n, p) => n + p.types.filter(t => t === e).length, 0); while (hosts.length && have < 4) { const p = hosts[j++ % hosts.length]; p.types.push(e); have++; } }
}
// Landmarks join the list of places to explore.
for (const [k, p] of Object.entries(LM)) { const R = REGIONS.find(r => r.key === p.region); const poi = { id: k, name: p.name.replace(/^the /, 'The '), kind: p.kind, x: p.x, z: p.z, region: p.region, types: p.enemies || [], danger: R.danger, landmark: 1, seed: Math.floor(hash(p.x, p.z) * 1e9) }; if (p.kind === 'dungeon') poi.dungeon = k; POIS.push(poi); }
for (const p of POIS) addSite(p.x, p.z, p.kind === 'dungeon' ? 7 : 10, p.kind === 'dungeon' ? 18 : 26);
for (const d of Object.values(DUNGEONS)) { const p = PLACES[d.place]; d.name = p.name.replace(/^the /, 'The '); d.region = p.region; d.danger = REGIONS.find(r => r.key === p.region).danger; }

// Guild quests: keep each line on its guild's theme and send it through different regions.
{
  const pick = (region, pred, salt) => { const c = POIS.filter(p => !p.landmark && !p.core && p.region === region && pred(p)).sort((a, b) => a.id < b.id ? -1 : 1); return c.length ? c[Math.floor(hash(salt, 7.7) * c.length)] : null; };
  const re = (id, o) => Object.assign(QUESTS.find(q => q.id === id), o);
  const nm = p => p.name.replace(/^the /, 'The ');
  // The Shield-Oath (warriors): honest fighting work across the north, the jungle and the fair-folk hills.
  re('so3', { title: 'The Lion of Lion Rock', kind: 'slay', place: 'lionrock', foe: ['goldenlion', 'The Lion of Lion Rock'], target: undefined, n: undefined, text: 'Tollan has paid the Oath for a lion whose hide turns blades. It hunts from Lion Rock, in Quetzal Heights far to the south. Blunt weapons, fists or fire. Kill it.', done: 'A hide no sword can cut, and you brought it back on your shoulders. Spear-Sister or Spear-Brother, you are.' });
  re('so5', { region: 'tirsidhe', text: 'The Wild Hunt rides out of the hollow hills of Tir Sidhe and the steadings have sent to us. Go into Tir Sidhe and unhorse two of its riders there.' });
  // The Ibis Lyceum (mages): study, relics and things magic got wrong, from the jungle to the coast.
  re('ib4', { region: 'quetzal', text: 'Three of our clay servants walked south to the old builders\u2019 clay pits in Quetzal Heights, where the clay still answers. Unmake three golems there and bring back their words.' });
  { const d = pick('nagaloka', p => p.kind === 'dungeon', 3); if (d) { DUNGEONS[d.id].boss = ['rusalka', 'The Drowned Scribe']; re('ib8', { dungeon: d.id, text: `Thoth\u2019s first reed pen, which wrote the first word, was carried over the sea by a naga scholar and sunk with her in ${nm(d)}, on the Nagaloka Coast. She is still writing. Bring it home.` }); } }
  // The Nine Tails (thieves): they take, they do not kill.
  { const p = pick('tirsidhe', p => p.kind === 'ruin' || p.kind === 'tower', 5); if (p) re('nt4', { title: 'The Sleeping Harp', kind: 'fetch', place: p.id, dungeon: undefined, item: 'the Sleeping Harp', text: `A sidhe lord keeps a harp at ${nm(p)} in Tir Sidhe that plays its listeners to sleep. Take it from under the guards\u2019 noses. Nobody needs to die for a harp.`, done: 'Do not pluck it indoors. Three-Tails.' }); }
  re('nt8', { kind: 'fetch', foe: undefined, item: 'the Star-Ball', text: 'Every fox carries a star-ball, its soul. Shuten, lord of the oni, stole mine a century ago and keeps it in his fortress, Oni-ga-shiro. Steal it back. Do not wake him if you can help it; we take, we do not kill.' });
  // The Silent Scale (assassins): one judged heart at a time, in every land.
  { const p = pick('kumohara', p => p.kind === 'camp', 9); if (p) re('ss2', { title: 'The Pass-Lord', place: p.id, foe: ['marauder', 'Kurozame the Pass-Lord'], text: `Kurozame sells safe passage over the Kumohara passes, then sells the travellers to the oni. He keeps to ${nm(p)}. Weighed, and found wanting.`, done: 'The passes are a little safer. Then we will find who buys from the oni.' }); }
  re('ss5', { title: 'The Well-Poisoner', place: 'oasis', foe: ['necromancer', 'Nekh-Ra the Well-Poisoner'], text: 'A priest named Nekh-Ra poisons the wells of the Oasis of Nekh in Sahrun Reach and sells the cure. Caravans die so he can get rich. His heart has been weighed.', done: 'The wells will run sweet again. Weigher.' });
}

// Haunts: lairs of the wider bestiary (roster.js), spread through every region so each of its creatures can be met.
// Added last so the places and quests above keep their picks. Each region also hands one of its own creatures to its ruins, towers and dungeon mouths.
{
  const r = rng(515151), STEP = 300, names = new Set(POIS.map(p => p.name)), WORD = ['Haunt', 'Lair', 'Nest', 'Den', 'Hollow', 'Lurk'];
  const order = {}, next = key => { const R = REGIONS.find(x => x.key === key), o = order[key] ??= { i: 0, list: [...R.wild] }; return o.list.length ? o.list[o.i++ % o.list.length] : null; };
  const haunts = [];
  for (let gx = -10; gx <= 9; gx++) for (let gz = -10; gz <= 9; gz++) {
    const x0 = (gx + 0.7 + r() * 0.6) * STEP, z0 = (gz + 0.7 + r() * 0.6) * STEP, roll = r(), pick = r(), wv = r();
    if (Math.max(Math.abs(x0), Math.abs(z0)) < 520 || Math.max(Math.abs(x0), Math.abs(z0)) > HALF - 360) continue;
    const [x, z] = toDisc(x0, z0);
    const h = rawH(x, z); if (h < WATER + 2 || h > 150) continue;
    if (Object.values(TOWNS).some(t => Math.hypot(t.x - x, t.z - z) < 280) || Object.values(PLACES).some(p => Math.hypot(p.x - x, p.z - z) < (p.landmark ? 190 : 130))) continue;
    let s = 0; for (const [dx, dz] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) s = Math.max(s, Math.abs(rawH(x + dx, z + dz) - h)); if (s > 8) continue;
    const R = regionAt(x, z); if (!R.wild?.length) continue;
    const name = `${R.namesA[Math.floor(pick * R.namesA.length)]}${R.namesB[Math.floor(wv * R.namesB.length)]} ${WORD[Math.floor(roll * WORD.length)]}`; if (names.has(name)) continue; names.add(name);
    const id = `h${gx + 10}_${gz + 10}`, n = 1 + (roll < 0.65 ? 1 : 0) + (roll < 0.25 ? 1 : 0), types = [];
    for (let i = 0; i < n; i++) { const k = next(R.key); if (k && !types.includes(k)) types.push(k); }
    if (types.length === 1) types.push(types[0]); // nothing hunts alone in a haunt
    const poi = { id, name, kind: 'lair', x, z, region: R.key, types, danger: R.danger, haunt: 1, seed: Math.floor(wv * 1e9) };
    haunts.push(poi); PLACES[id] = { name, x, z, kind: 'lair', region: R.key, poi: 1 }; addSite(x, z, 10, 24);
  }
  for (const p of POIS) if (!p.landmark && !p.core && p.kind !== 'camp' && p.kind !== 'shrine' && p.kind !== 'stones') { const k = next(p.region); if (k) p.types.push(k); }
  // Crowded regions (the desert holds three mythologies) top up their haunts until every creature has a home.
  for (const R of REGIONS) { const o = order[R.key], mine = [...haunts, ...POIS.filter(p => !p.landmark && !p.core && ['lair', 'ruin', 'dungeon', 'tower'].includes(p.kind))].filter(h => h.region === R.key); if (!o || !mine.length) continue; let j = 0;
    while (o.i < o.list.length) { const h = mine[j++ % mine.length], k = next(R.key); if (!h.types.includes(k)) h.types.push(k); } }
  POIS.push(...haunts);
}

// ---------- the gods' own shrines ----------
// Each god's shrine stands in the land of its mythology; the Pantheon Ring keeps a light for every one you find.
export const GOD_LAND = { Greek: 'vale', Roman: 'vale', Norse: ['hrimmark', 'jotunfell'], Egyptian: 'sahrun', Sumerian: 'sahrun', Babylonian: 'sahrun', Persian: 'sahrun', Irish: 'tirsidhe', Gaulish: 'tirsidhe', Slavic: 'greyfen',
  Aztec: 'quetzal', Maya: 'quetzal', Japanese: 'kumohara', Chinese: 'kumohara', Vedic: 'nagaloka', Hindu: 'nagaloka' };
export const GOD_SITES = {};
{
  const byReg = {}; let norse = 0;
  for (const g of GODS) { let k = GOD_LAND[g.land] ?? 'vale'; if (Array.isArray(k)) k = k[norse++ % k.length]; (byReg[k] ??= []).push(g); }
  const taken = [...Object.values(TOWNS), ...POIS, ...Object.values(PLACES).filter(p => p.landmark)];
  for (const [rk, gods] of Object.entries(byReg)) {
    const i = REGIONS.findIndex(r => r.key === rk), cx = ((i % 3) - 1) * CELL, cz = (Math.floor(i / 3) - 1) * CELL, corner = cx && cz;
    const bx = rk === 'vale' ? 0 : cx * (corner ? 0.6 : 0.72), bz = rk === 'vale' ? 118 : cz * (corner ? 0.6 : 0.72), rad = rk === 'vale' ? 900 : 480;
    gods.forEach((g, n) => {
      let best = null;
      for (let t = 0; t < 24 && !best; t++) {
        const a = (n / gods.length) * Math.PI * 2 + hash(n, i) * 0.6 + t * 0.37, rr = rad * (1 + (t % 3) * 0.18);
        const [x, z] = settle(bx + Math.cos(a) * rr, bz + Math.sin(a) * rr, 90);
        if (!onLand(x, z) || rawH(x, z) < WATER + 3 || regionAt(x, z).key !== rk && rk !== 'vale') continue;
        if (Math.hypot(x, z - 118) < 520 || taken.some(p => Math.hypot(p.x - x, p.z - z) < 140)) continue;
        best = [x, z];
      }
      if (!best) best = settle(bx + Math.cos(n) * rad, bz + Math.sin(n) * rad, 90);
      const [x, z] = best; taken.push({ x, z }); addSite(x, z, 9, 22);
      GOD_SITES[g.key] = { x, z, region: rk };
      PLACES['god_' + g.key] = { name: `Shrine of ${g.god}`, x, z, kind: 'shrine', region: rk, godShrine: g.key };
    });
  }
}

// ---------- warbands: camps of thinking monsters that live and fight together ----------
// Each band is folk of one mythology who would plausibly share a fire, with the weaker beasts they have tamed. Innkeepers post work to clear them.
export const WARBANDS = [
  ['vale', 'Satyr Revel-Camp', ['satyr', 'satyr', 'centaur', 'faun'], ['boar'], 'gr'], ['vale', 'Centaur Steppe-Camp', ['centaur', 'centaur', 'centaur', 'satyr'], ['teumessian'], 'gr'],
  ['greyfen', 'Hobgoblin Warren', ['hobgoblin', 'hobgoblin', 'kobold', 'ogre'], ['tatzelwurm'], 'ro'], ['greyfen', 'Chort Rout', ['chort', 'chort', 'bies', 'likho'], ['pricolici'], 'sl'],
  ['tirsidhe', 'Redcap Holdfast', ['redcap', 'redcap', 'firbolg', 'fachan'], ['gwyllgi', 'gwyllgi'], 'ce'], ['tirsidhe', 'Firbolg Fastness', ['firbolg', 'firbolg', 'knocker', 'wulver'], ['catsith'], 'ce'],
  ['quetzal', 'Jaguar War-Camp', ['jaguarwarrior', 'jaguarwarrior', 'sisimite', 'chaneque'], ['cadejo'], 'ma'], ['quetzal', 'Sisimite Den-Camp', ['sisimite', 'sisimite', 'alux', 'jaguarwarrior'], ['xolotl'], 'ma'],
  ['nagaloka', 'Rakshasa Encampment', ['rakshasa', 'yaksha', 'yaksha', 'daitya'], ['nagini'], 'in'], ['nagaloka', 'Naga War-Band', ['nagawarrior', 'nagawarrior', 'yaksha', 'tikbalang'], ['nagini'], 'in'],
  ['sahrun', 'Jackal-Warden Camp', ['jackalwarden', 'jackalwarden', 'sobekite', 'sethreaver'], ['serpopard', 'serpopard'], 'eg'], ['sahrun', 'Div Encampment', ['div', 'ghaddar', 'silat', 'nasnas'], ['shadhavar'], 'ar'],
  ['sahrun', 'Ugallu Storm-Camp', ['ugallu', 'ugallu', 'kulullu', 'uridimmu'], ['bashmu'], 'me'],
  ['kumohara', 'Oni Camp', ['amanojaku', 'yamauba', 'hannya', 'amanojaku'], ['kamaitachi'], 'jp'], ['kumohara', 'Yaoguai Bandit-Camp', ['yaoguai', 'yaoguai', 'yecha', 'niutou'], ['pixiu'], 'cn'],
  ['hrimmark', 'Berserker Steading', ['berserker', 'berserker', 'ulfhednar', 'seidwitch'], ['fenwolf', 'fenwolf'], 'no'], ['jotunfell', 'Troll-Fire Camp', ['rimetroll', 'gygr', 'rimetroll', 'dvergr'], ['warg'], 'no'],
];
{
  const r = rng(424242), names = new Set(POIS.map(p => p.name));
  WARBANDS.forEach(([reg, name, types, tame, trad], i) => {
    for (let t = 0; t < 5000; t++) {
      const x = (r() * 2 - 1) * (HALF - 400), z = (r() * 2 - 1) * (HALF - 400); if (!onLand(x, z) || regionAt(x, z).key !== reg) continue;
      const h = rawH(x, z); if (h < WATER + 2 || h > 120) continue;
      if (Object.values(TOWNS).some(T => Math.hypot(T.x - x, T.z - z) < 300) || Object.values(PLACES).some(p => Math.hypot(p.x - x, p.z - z) < 150)) continue;
      let s = 0; for (const [dx, dz] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) s = Math.max(s, Math.abs(rawH(x + dx, z + dz) - h)); if (s > 7) continue;
      const id = 'wb' + i, nm = names.has(name) ? name + ' II' : name; names.add(nm);
      const poi = { id, name: nm, kind: 'camp', x, z, region: reg, types: [...types, ...tame], tame, danger: REGIONS.find(R => R.key === reg).danger, warband: trad, seed: Math.floor(r() * 1e9) };
      POIS.push(poi); PLACES[id] = { name: nm, x, z, kind: 'camp', region: reg, poi: 1 }; addSite(x, z, 12, 26); break;
    }
  });
}

// ---------- elder beasts: one ancient terror per land, far above any traveller, beatable with patience ----------
export const ELDERS = [
  ['vale', 'hydra', 'The Elder Hydra'], ['jotunfell', 'jotun', 'Hrimgrim, Eldest of Jotuns'], ['greyfen', 'zmey', 'Gorynych the Thrice-Headed'],
  ['kumohara', 'orochi', 'Yamata, the Eight-Fold'], ['hrimmark', 'garm', 'Garm of the Gnipa Cave'], ['sahrun', 'sphinx', 'The Riddler of the Sands'],
  ['tirsidhe', 'fomorian', 'Bres, King of the Fomori'], ['quetzal', 'cipactli', 'Cipactli the Earth-Maw'], ['nagaloka', 'vritra', 'Vritra the Coiled Drought'],
];
{
  const r = rng(909090);
  ELDERS.forEach(([reg, key, name], i) => {
    for (let t = 0; t < 8000; t++) { const lax = t > 4000;
      const x = (r() * 2 - 1) * (HALF - 380), z = (r() * 2 - 1) * (HALF - 380); if (!onLand(x, z) || regionAt(x, z).key !== reg) continue;
      const h = rawH(x, z); if (h < WATER + 2 || h > 140) continue;
      if (Object.values(TOWNS).some(T => Math.hypot(T.x - x, T.z - z) < (lax ? 380 : 550)) || Object.values(PLACES).some(p => Math.hypot(p.x - x, p.z - z) < (lax ? 110 : 160))) continue;
      const id = 'elder' + i, poi = { id, name: name.split(',')[0] + '\u2019s Lair', kind: 'lair', x, z, region: reg, types: [key], danger: 0, elder: { key, name }, seed: Math.floor(r() * 1e9) };
      POIS.push(poi); PLACES[id] = { name: poi.name, x, z, kind: 'lair', region: reg, poi: 1 }; addSite(x, z, 14, 30); break;
    }
  });
}

// Added after every other place is laid out, so nothing older moves.
// The Wolfshead Band's hidden village, in the empty hills north-west of Harrowmere. It has no watch, and a fence who asks no questions.
{ const t = { name: 'Wolfshead Hollow', style: 'vale', size: 'village', outlaw: 1, blurb: 'A hidden village of outlaws in the hills south of Harrowmere. The Wolfshead Band keeps its hall and its fence here.' };
  [t.x, t.z] = settle(-100, -350, 50); t.region = regionAt(t.x, t.z).key; TOWNS.wolfshead = t; t.h = addSite(t.x, t.z, 28, 70).h; }

// ---------- regional villages (Dec 23): two to each land, in its own style, added last so nothing older moves ----------
{ const segD = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1))); return [Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t), a[0] + dx * t, a[1] + dz * t]; };
  const roadsNow = ROADS.slice(), V = [
    ['isvik', 'Isvik', -1820, -1180, 'frost', 'A frost-village of whalebone and turf under the glaciers, where the ice-fishers wait out the long night.'],
    ['bergholm', 'Bergholm', -1060, -1540, 'frost', 'A walled hamlet of herders on the giant-road, who leave a cup of mead out for the mountain.'],
    ['ulfstead', 'Ulfstead', -1900, -340, 'norse', 'A longhouse steading on the western fjords, proud of its wolf-headed prows.'],
    ['sigrholm', 'Sigrholm', -1380, 540, 'norse', 'A holm in the pine hills where the old warriors go to grow old.'],
    ['rusalkin', 'Rusalkin Ford', 60, -1340, 'fen', 'A ford village of stilted huts on black water, where nobody swims after dusk.'],
    ['mirecross', 'Mirecross', 660, -1860, 'fen', 'A crossroads hamlet on a causeway of oak piles, with a chapel half sunk in the bog.'],
    ['kirinosato', 'Kiri-no-Sato', 1220, -1940, 'eastern', 'A misty mountain village of tea terraces and paper lanterns.'],
    ['tsukimura', 'Tsukimura', 1860, -1180, 'eastern', 'A moon-viewing village on a high ridge, famous for its festival lanterns.'],
    ['permedjet', 'Per-Medjet', 1900, 900, 'desert', 'A walled oasis village of date palms and mudbrick, on the southern caravan road.'],
    ['wadianqa', 'Wadi Anqa', 1420, -20, 'desert', 'A village in a dry river valley where a giant bird is said to have nested.'],
    ['dunbreac', 'Dun Breac', -1900, 1660, 'celtic', 'A ringfort of roundhouses inside an earthen bank, with a sacred well.'],
    ['glenmorra', 'Glenmorra', -1180, 2260, 'celtic', 'A glen village of crofters and harpers, where the fair folk come to the dances.'],
    ['coyolcan', 'Coyolcan', -20, 900, 'jungle', 'A village of thatched huts on the road south, under a small stepped shrine to the rain.'],
    ['itzmalli', 'Itzmalli', -1020, 1780, 'jungle', 'A cloud-forest village of obsidian knappers in the high trees.'],
    ['ratnadvipa', 'Ratnadvipa', 1140, 1140, 'coast', 'A stilted pearl-diving village on a lagoon island.'],
    ['jalakund', 'Jalakund', 1100, 1820, 'coast', 'A temple-tank village on the southern coast, where the naga priests bless the boats.'],
  ];
  for (const [k, name, x0, z0, style, blurb] of V) { const t = { name, style, size: 'village', blurb, newVillage: 1 }; [t.x, t.z] = settle(x0, z0, 60); t.region = regionAt(t.x, t.z).key; t.h = addSite(t.x, t.z, 28, 70).h; TOWNS[k] = t;
    let best = [1e9]; for (const R of roadsNow) for (let i = 1; i < R.length; i++) { const d = segD(t.x, t.z, R[i - 1], R[i]); if (d[0] < best[0]) best = d; } if (best[0] > 40 && best[0] < 700) addRoad([[t.x, t.z], [best[1], best[2]]], 0.5); } }
N('isvik_inn', 'isvik', 'Hallveig the ice-fisher', 'hrimborn', [8, -6], { gender: 'f', shop: 'isvik_inn', inn: 1, greet: 'Fish stew and a fire. Take your boots off; you will lose a toe otherwise.' });
N('isvik_old', 'isvik', 'Gudmund Rime-Beard', 'hrimborn', [-7, 5], { gender: 'm', greet: 'The ice gives and the ice takes. Mostly it takes.', lore: lore(['The giants', 'When the glacier groans at night, we say Ymir is turning in his sleep. Nobody laughs when we say it.']) });
SHOPS['isvik_inn'] = { title: 'The Whalebone Hearth', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('berg_inn', 'bergholm', 'Thorkatla Goat-Wife', 'hrimborn', [8, -6], { gender: 'f', shop: 'berg_inn', inn: 1, greet: 'Mead, cheese, a bed. The goats are not for sale.' });
N('berg_old', 'bergholm', 'Old Arnbjorn', 'midfolk', [-7, 5], { gender: 'm', greet: 'Mind the road at night. The stones on it move.', lore: lore(['The mountain', 'We pour a cup for the mountain every evening. The one year we forgot, the pass came down.']) });
SHOPS['berg_inn'] = { title: 'The Mead-Cup', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('ulf_inn', 'ulfstead', 'Bodvar of the Grey Prow', 'hrimborn', [8, -6], { gender: 'm', shop: 'ulf_inn', inn: 1, greet: 'Sit by the long fire. Ale is ale; ours is better.' });
N('ulf_old', 'ulfstead', 'Ragnfrid the seeress', 'hrimborn', [-7, 5], { gender: 'f', greet: 'The runes said you would come. They did not say why.', lore: lore(['Seidr', 'Seidr is listening to what the land wants. It mostly wants to be left alone.']) });
SHOPS['ulf_inn'] = { title: 'The Grey Prow', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('sigr_inn', 'sigrholm', 'Ingrid Ale-Maker', 'hrimborn', [8, -6], { gender: 'f', shop: 'sigr_inn', inn: 1, greet: 'Old warriors drink here. Do not ask them about their wars unless you have all night.' });
N('sigr_old', 'sigrholm', 'Old Starkad', 'hrimborn', [-7, 5], { gender: 'm', greet: 'I fought for three jarls. All of them are dead and I am still here. Make of that what you will.', lore: lore(['The old wars', 'We fought the giants at the Cairn and the draugr at the barrows. Now we fight boredom.']) });
SHOPS['sigr_inn'] = { title: 'The Shield-Wall Inn', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('rus_inn', 'rusalkin', 'Zlata of the Ford', 'volkari', [8, -6], { gender: 'f', shop: 'rus_inn', inn: 1, greet: 'Stew, beds, and a rope to the far bank. Do not let go of the rope.' });
N('rus_old', 'rusalkin', 'Grandfather Vodan', 'volkari', [-7, 5], { gender: 'm', greet: 'The water-maidens sing on summer nights. Stop your ears with wax.', lore: lore(['The rusalki', 'Drowned girls become rusalki. Give them a ribbon on the shore at midsummer and they let the fishermen be.']) });
SHOPS['rus_inn'] = { title: 'The Ferry-Rope', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('mire_inn', 'mirecross', 'Ewin the peat-cutter', 'sidhe', [8, -6], { gender: 'm', shop: 'mire_inn', inn: 1, greet: 'Peat fire, bog-ale and a dry bed. Dry-ish.' });
N('mire_old', 'mirecross', 'Mother Grainne', 'sidhe', [-7, 5], { gender: 'f', greet: 'The bog keeps what it takes. Bodies, swords, butter. All of it, forever.', lore: lore(['The bog', 'We find old dead in the peat sometimes, with their last meal still in them. We bury them again, politely.']) });
SHOPS['mire_inn'] = { title: 'The Sunken Chapel', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('kiri_inn', 'kirinosato', 'Sayo of the Mist Inn', 'kitsunari', [8, -6], { gender: 'f', shop: 'kiri_inn', inn: 1, greet: 'Tea, rice and a quiet room. The mist is free.' });
N('kiri_old', 'kirinosato', 'Old Master Genkai', 'longwei', [-7, 5], { gender: 'm', greet: 'Sit. Breathe. The mountain will still be there.', lore: lore(['The mist', 'On some mornings the mist hides a second village. The tea there is better, they say. No one comes back to compare.']) });
SHOPS['kiri_inn'] = { title: 'The Mist Inn', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('tsuki_inn', 'tsukimura', 'Haru the lantern-maker', 'kitsunari', [8, -6], { gender: 'm', shop: 'tsuki_inn', inn: 1, greet: 'Rice wine and a lantern to light your road. Two coins.' });
N('tsuki_old', 'tsukimura', 'Grandmother Kaguya', 'longwei', [-7, 5], { gender: 'f', greet: 'On the full moon we leave rice cakes for the moon-rabbit.', lore: lore(['The moon', 'The rabbit in the moon pounds the elixir of life. We have asked him to share. He has not answered.']) });
SHOPS['tsuki_inn'] = { title: 'The Moon Lantern', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('per_inn', 'permedjet', 'Tiye of the Date Palms', 'anubari', [8, -6], { gender: 'f', shop: 'per_inn', inn: 1, greet: 'Dates, cool water and shade. Shade costs extra in summer.' });
N('per_old', 'permedjet', 'Old Imhotep the well-keeper', 'anubari', [-7, 5], { gender: 'm', greet: 'The well never runs dry. I make sure of it.', lore: lore(['The well', 'The well was dug by a god, they say. I dug it out again after the sandstorm, and I am no god.']) });
SHOPS['per_inn'] = { title: 'The Palm Court', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('wadi_inn', 'wadianqa', 'Farid the caravanserai keeper', 'djinnari', [8, -6], { gender: 'm', shop: 'wadi_inn', inn: 1, greet: 'Every caravan sleeps here. Every caravan pays.' });
N('wadi_old', 'wadianqa', 'Old Shirin', 'lamassi', [-7, 5], { gender: 'f', greet: 'The Anqa nested in the cliffs once. Its feathers still turn up after storms.', lore: lore(['The Anqa', 'A bird so large it carried off elephants. Then it flew past the edge of the world, and good riddance.']) });
SHOPS['wadi_inn'] = { title: 'The Feather Caravanserai', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('dun_inn', 'dunbreac', 'Orlaith the brewer', 'sidhe', [8, -6], { gender: 'f', shop: 'dun_inn', inn: 1, greet: 'Heather ale and a place by the fire. The hound is friendly. Mostly.' });
N('dun_old', 'dunbreac', 'Druid Cathbad', 'sidhe', [-7, 5], { gender: 'm', greet: 'Tie a rag at the well and make your wish. Only one.', lore: lore(['The well', 'The well is the door to the otherworld. Do not lean in too far.']) });
SHOPS['dun_inn'] = { title: 'The Speckled Hound', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('glen_inn', 'glenmorra', 'Ruairi the harper', 'sidhe', [8, -6], { gender: 'm', shop: 'glen_inn', inn: 1, greet: 'Music every night, whether you want it or not.' });
N('glen_old', 'glenmorra', 'Old Morna', 'sidhe', [-7, 5], { gender: 'f', greet: 'If a stranger asks you to dance, ask their name first.', lore: lore(['The fair folk', 'They dance in rings in the glen at night. Join them and a night is a hundred years.']) });
SHOPS['glen_inn'] = { title: 'The Harper\u2019s Rest', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('coy_inn', 'coyolcan', 'Nenetl the cacao-seller', 'itzari', [8, -6], { gender: 'f', shop: 'coy_inn', inn: 1, greet: 'Chocolate with chili, maize cakes, a hammock. Sleep well.' });
N('coy_old', 'coyolcan', 'Old Tlacaelel', 'itzari', [-7, 5], { gender: 'm', greet: 'We sweep the shrine every morning so the rain god does not forget us.', lore: lore(['The rain', 'When the rain god is angry he breaks his jars and the storms come. We bring him new jars.']) });
SHOPS['coy_inn'] = { title: 'The Cacao House', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('itz_inn', 'itzmalli', 'Atl the knapper', 'itzari', [8, -6], { gender: 'm', shop: 'itz_inn', inn: 1, greet: 'Obsidian blades, cool water and a bed. Watch your fingers.' });
N('itz_old', 'itzmalli', 'Grandmother Citlal', 'itzari', [-7, 5], { gender: 'f', greet: 'The jaguar walks the forest at night. Do not walk with him.', lore: lore(['The obsidian', 'Black glass is the mirror of the smoking god. Look into it too long and he looks back.']) });
SHOPS['itz_inn'] = { title: 'The Black Glass', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('ratna_inn', 'ratnadvipa', 'Lalita the pearl-diver', 'nagari', [8, -6], { gender: 'f', shop: 'ratna_inn', inn: 1, greet: 'Rice, fish and coconut, and a hammock over the water.' });
N('ratna_old', 'ratnadvipa', 'Old Takshak', 'nagari', [-7, 5], { gender: 'm', greet: 'The serpents of the deep are our cousins. We bow when they surface.', lore: lore(['The pearls', 'Every pearl is a tear of the sea-mother. We take only what she gives.']) });
SHOPS['ratna_inn'] = { title: 'The Pearl House', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
N('jala_inn', 'jalakund', 'Mohan the boat-builder', 'nagari', [8, -6], { gender: 'm', shop: 'jala_inn', inn: 1, greet: 'Lentils, rice, and a dry mat. The frogs sing all night.' });
N('jala_old', 'jalakund', 'Priestess Ulupi', 'nagari', [-7, 5], { gender: 'f', greet: 'Bathe in the tank before you sail and the sea will know you.', lore: lore(['The tank', 'The tank was dug in a single night by the serpent kings. The water has never once gone stale.']) });
SHOPS['jala_inn'] = { title: 'The Lotus Tank', blurb: 'Food, drink, beds and local goods.', sells: ['pots', 'goods', 'ingredients'] };
// Each land's capital is walled, with gates where the roads come in; villages get palisades and watchtowers.
for (const k of ['harrowmere', 'jarnvik', 'kaldheim', 'brannoc', 'kitsugawa', 'sahrun', 'liathmore', 'tollan', 'bhogavati']) if (TOWNS[k]) TOWNS[k].capital = 1;
// Now that every town, road and site is placed, give the continent its real coastline (bays and peninsulas keep clear of all of them).
{ const pts = []; for (const t of Object.values(TOWNS)) pts.push([t.x, t.z, 420]); for (const p of POIS) pts.push([p.x, p.z, 300]); for (const s of SITES) pts.push([s.x, s.z, s.r1 + 260]); for (const rd of ROADS) for (let i = 0; i < rd.length; i += 4) pts.push([rd[i][0] ?? rd[i].x, rd[i][1] ?? rd[i].z, 200]);
  shapeCoast(pts); }
// Dec 26: a few sites were levelled before the coast was shaped, and the land around them rose afterwards, leaving them at
// the bottom of a steep pit (up to 60 m deep). Raise any site that sits well below the ground ringing it, so nothing is a trap.
for (const s of SITES) { let sum = 0, n = 0; for (let a = 0; a < 16; a++) { sum += rawH(s.x + Math.cos(a * 0.3927) * (s.r1 + 8), s.z + Math.sin(a * 0.3927) * (s.r1 + 8)); n++; }
  const ring = sum / n; if (ring - s.h > 6 && ring > WATER + 2.5) s.h = Math.max(s.h, ring - 2); }
// Jewelers (Dec 26): one in every capital. They sell a few gems that change every three days, uncut geodes and gem dust,
// and cut your gems a rank finer for gold. Added last, in open ground on each town square, so nothing older moves.
for (const [id, town, name, race, at, gender, greet] of [
  ['jw_harrow', 'harrowmere', 'Mirelle Goldwire, jeweler', 'midfolk', [6, -10.4], 'f', 'Rough stones in, bright stones out. Bring me what the hills give you.'],
  ['jw_jarnvik', 'jarnvik', 'Ketil Amberhand, jeweler', 'hrimborn', [3.1, -8.5], 'm', 'Amber from the bay, garnet from the fells. I cut both, for a price.'],
  ['jw_kaldheim', 'kaldheim', 'Svala Rime-Eye, jeweler', 'hrimborn', [-11.8, -2.1], 'f', 'The glacier spits out sapphires if you know where to look. I know.'],
  ['jw_brannoc', 'brannoc', 'Orlaith Jetwright, jeweler', 'volkari', [-6.9, 5.8], 'f', 'Jet and bloodstone from the black water. Mind your fingers on the bench.'],
  ['jw_kitsu', 'kitsugawa', 'Hisui the Stone-Polisher, jeweler', 'kitsunari', [0, 9], 'f', 'A stone is only a stone until it is polished. Then it is a promise.'],
  ['jw_sahrun', 'sahrun', 'Nebet of the Lapis Stall, jeweler', 'anubari', [-1.6, -8.9], 'f', 'Lapis for the dead, carnelian for the living, sunstone for whoever pays.'],
  ['jw_bhoga', 'bhogavati', 'Ratna Pearl-Diver, jeweler', 'nagari', [-9, 0], 'f', 'Pearls from the lagoon floor and rubies from the serpent hills. Look closely.'],
  ['jw_tollan', 'tollan', 'Chalchiuh Jade-Cutter, jeweler', 'itzari', [3.1, -8.5], 'm', 'Jade is worth more than gold here. Obsidian, I give away to friends.'],
  ['jw_liath', 'liathmore', 'Eithne Torc-Maker, jeweler', 'sidhe', [12, 0], 'f', 'Opal and moonstone, cut by moonlight. It matters, whatever the smiths say.'],
]) if (TOWNS[town]) { const key = 'jeweler_' + town; SHOPS[key] = { title: `${name.split(',')[0]}\u2019s gems`, blurb: 'Gems that change every three days, uncut geodes and gem dust; she or he will cut your stones finer for gold.'.replace('she or he', gender === 'f' ? 'she' : 'he'), sells: ['jewels'], region: TOWNS[town].region };
  NPCS.push({ id, town, name, race, at, gender, shop: key, greet, lore: [['Gems of this land', 'Every land\u2019s rock favours its own stones: what you mine and crack open here will lean toward them. A gem vein glows; a geode looks like nothing until it breaks.']] }); }
// Black markets (Dec 26): a hooded dealer beside each capital's jeweler. Fences like Pell: they buy stolen goods, and Thievery
// raises what they pay. They will not deal with you until your Thievery reaches 25. Added last, so nothing older moves.
for (const [id, town, name, race, gender, greet] of [
  ['bm_harrow', 'harrowmere', 'Crake, a hooded dealer', 'midfolk', 'm', 'Keep walking unless you have something worth my time.'],
  ['bm_jarnvik', 'jarnvik', 'Gudrun No-Name, a hooded dealer', 'hrimborn', 'f', 'Furs that fell off a sledge. Silver that fell out of a hall. Things fall.'],
  ['bm_kaldheim', 'kaldheim', 'Ulf the Quiet, a hooded dealer', 'hrimborn', 'm', 'Speak softly. The ice carries voices.'],
  ['bm_brannoc', 'brannoc', 'Mirka Grey-Hand, a hooded dealer', 'volkari', 'f', 'What the bog gives back, I sell. What you take, I buy.'],
  ['bm_kitsu', 'kitsugawa', 'Kage, a hooded dealer', 'kitsunari', 'm', 'Nine tails, nine pockets. All of them empty, if the magistrate asks.'],
  ['bm_sahrun', 'sahrun', 'Seti of the Back Alley, a hooded dealer', 'anubari', 'm', 'Tomb gold spends like any other gold. Better, even.'],
  ['bm_bhoga', 'bhogavati', 'Nila Low-Tide, a hooded dealer', 'nagari', 'f', 'The tide brings things in at night. I buy what it brings.'],
  ['bm_tollan', 'tollan', 'Itzcoatl the Shade, a hooded dealer', 'itzari', 'm', 'Jade without a temple mark. Feathers without a tax. Ask me nothing.'],
  ['bm_liath', 'liathmore', 'Fenella Under-Hill, a hooded dealer', 'sidhe', 'f', 'Fair folk trade fair. Mostly.'],
]) { const jw = NPCS.find(n => n.id === 'jw_' + id.slice(3)); if (!TOWNS[town] || !jw) continue; const key = 'black_' + town;
  const [ax, az] = jw.at, l = Math.hypot(ax, az) || 1; // stand 2.4 m to the side of the jeweler, along the edge of the square
  SHOPS[key] = { title: `${name.split(',')[0]}\u2019s black market`, blurb: 'Stolen goods bought at fair prices, no questions. Foreign wares, rare gems and poisons sold.', sells: ['goods', 'jewels', 'pots', 'weapons', 'ingredients'], fence: 1, black: 1 };
  NPCS.push({ id, town, name, race, at: [ax - az / l * 2.4, az + ax / l * 2.4], gender, shop: key, black: 1, greet }); }
// Three old souls (Dec 26), standing on the other side of a jeweler's stall.
for (const [id, jw, town, name, race, gender, greet, lore] of [
  ['diogenes', 'jw_sahrun', 'sahrun', 'Diogenes, who lives in a barrel', 'theronai', 'm', 'You are standing in my sunlight. A little to the left. There.', [['his lamp', 'Looking for an honest man. I have a lamp for it, at noon. No luck yet. Do not take it personally.'], ['what he wants', 'What do I want? Only this: stand out of my sun. Kings have offered me cities. I asked them the same.']]],
  ['narcissus', 'jw_liath', 'liathmore', 'Narcissus, by the water-trough', 'theronai', 'm', 'Shh. Do not move. Do not ripple the water. Look at him. Have you ever seen anyone so lovely?', [['the man in the water', 'You tell him it is his own reflection. "Then the water is very wise, to keep him. I will stay here until he speaks to me."'], ['food', 'Eaten? While he is right there?']]],
  ['fisherking', 'jw_brannoc', 'brannoc', 'The Fisher King, wounded and patient', 'midfolk', 'm', 'I fish because I cannot ride, and I cannot ride because of the wound. The land is sick with me. It has been a long time.', [['the Grail', 'You ask him the old question: whom does the Grail serve? He looks at you a long while, and for the first time in years he smiles. "No one has asked. Not in all these years. It serves the king, and the king serves the land." The air smells of rain on dry fields.'], ['his wound', 'Ask the right question. Most never do.']]],
]) { const j = NPCS.find(n => n.id === jw); if (!TOWNS[town] || !j) continue; const [ax, az] = j.at, l = Math.hypot(ax, az) || 1;
  NPCS.push({ id, town, name, race, at: [ax + az / l * 2.4, az - ax / l * 2.4], gender, greet, lore }); }
