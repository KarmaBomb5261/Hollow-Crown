// Regional weapons and armor styles, one set per mythology. Every one is made at the anvil or workbench.
// A regional weapon keeps its family (sword, mace, axe, spear, bow, dagger, staff) for skill, animation and quick keys,
// and changes damage, speed, reach, materials, look and one perk. An armor style renames the five pieces,
// adds a small bonus to each piece, and a full suit of one style adds a regional bonus.

// key: [name, trad, family, dmg mult, time mult, reach add, extra cost, perk text, perk, model]
// perk: { fx: hit effects (stagger, poison, frost, drain, undead, bleed), bon: worn bonuses [t, k, v] }
const W = {
  // Greek
  xiphos: ['Xiphos', 'gr', 'sword', 0.92, 0.82, -0.25, { pelt: 1 }, 'Quick leaf-bladed hoplite sword: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'leaf'],
  kopis: ['Kopis', 'gr', 'sword', 1.12, 1.1, 0, { wood: 1 }, 'Forward-curved chopping blade: blows stagger', { fx: { stagger: 1 } }, 'kopis'],
  dory: ['Dory', 'gr', 'spear', 1.05, 1, 0.2, { wood: 1 }, 'Hoplite thrusting spear with a bronze butt-spike: block 10% stronger', { bon: [['fx', 'block', 0.1]] }, 'dory'],
  labrys: ['Labrys', 'gr', 'axe', 1.15, 1.12, 0, { horn: 1 }, 'Double-headed Cretan axe: +4% critical chance', { bon: [['fx', 'crit', 0.04]] }, 'labrys'],
  // Roman and European
  gladius: ['Gladius', 'ro', 'sword', 0.95, 0.85, -0.2, { wood: 1 }, 'Short legion stabbing sword: +10 stamina', { bon: [['fx', 'stamina', 10]] }, 'gladius'],
  pilum: ['Pilum', 'ro', 'spear', 1.1, 1.05, 0.1, { wood: 1 }, 'Heavy javelin with a long iron shank: blows stagger', { fx: { stagger: 1 } }, 'pilum'],
  morningstar: ['Morning Star', 'ro', 'mace', 1.1, 1.05, 0, { wood: 1 }, 'Spiked mace of the frontier: +15% against the undead', { fx: { undead: 0.15 } }, 'morningstar'],
  longsword: ['Longsword', 'ro', 'sword', 1.12, 1.08, 0.3, { pelt: 1 }, 'Cross-hilted knightly sword: +5 Block', { bon: [['skill', 'block', 5]] }, 'longsword'],
  // Norse
  skeggox: ['Bearded Axe', 'no', 'axe', 1.05, 0.95, 0, { wood: 1 }, 'Hooked axe that pulls shields aside: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'bearded'],
  daneaxe: ['Dane Axe', 'no', 'axe', 1.3, 1.3, 0.6, { wood: 2 }, 'Long two-handed axe: blows stagger', { fx: { stagger: 1 }, two: 1 }, 'daneaxe'],
  seax: ['Seax', 'no', 'dagger', 1.1, 1, 0.05, { bone: 1 }, 'Broken-back long knife: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'seax'],
  atgeir: ['Atgeir', 'no', 'spear', 1.12, 1.05, 0.25, { wood: 1 }, 'Hewing spear of the saga heroes: +4% critical chance', { bon: [['fx', 'crit', 0.04]] }, 'atgeir'],
  // Celtic
  claymore: ['Claymore', 'ce', 'sword', 1.3, 1.3, 0.55, { pelt: 1 }, 'Great two-handed Highland sword: blows stagger', { fx: { stagger: 1 }, two: 1 }, 'claymore'],
  latene: ['La Tene Longsword', 'ce', 'sword', 1.05, 1, 0.2, { horn: 1 }, 'Iron longsword in a bronze scabbard: +10 health', { bon: [['fx', 'health', 10]] }, 'latene'],
  gae: ['Leaf Spear', 'ce', 'spear', 1.05, 0.95, 0.1, { wood: 1 }, 'Broad-bladed spear of the war-bands: +5 Two-Handed', { bon: [['skill', 'axe', 5]] }, 'leafspear'],
  sgian: ['Sgian Dubh', 'ce', 'dagger', 0.95, 0.85, 0, { horn: 1 }, 'The black hidden knife: sneak attacks deal more', { bon: [['skill', 'sneak', 5]] }, 'sgian'],
  // Slavic
  shashka: ['Shashka', 'sl', 'sword', 1.02, 0.9, 0.1, { pelt: 1 }, 'Guardless curved riding sword: +4% critical chance', { bon: [['fx', 'crit', 0.04]] }, 'shashka'],
  bardiche: ['Bardiche', 'sl', 'axe', 1.28, 1.28, 0.6, { wood: 2 }, 'Crescent pole-axe of the streltsy: blows stagger', { fx: { stagger: 1 }, two: 1 }, 'bardiche'],
  shestopyor: ['Shestopyor', 'sl', 'mace', 1.08, 1, 0, { horn: 1 }, 'Six-flanged commander\u2019s mace: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'flanged'],
  kistien: ['Kistien', 'sl', 'mace', 0.95, 0.8, 0.1, { pelt: 1 }, 'Weight on a chain: +10 stamina', { bon: [['fx', 'stamina', 10]] }, 'flail'],
  // Egyptian
  khopesh: ['Khopesh', 'eg', 'sword', 1.08, 1, 0, { horn: 1 }, 'Sickle-sword of the pharaohs: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'khopesh'],
  epsilon: ['Epsilon Axe', 'eg', 'axe', 1.05, 0.95, 0, { wood: 1 }, 'Crescent-bladed bronze axe: +10 health', { bon: [['fx', 'health', 10]] }, 'epsilon'],
  wasstaff: ['Was Staff', 'eg', 'mace', 1.02, 1, 0.3, { wood: 1 }, 'Forked staff of dominion, swung in two hands: +15 magicka', { bon: [['fx', 'magicka', 15]], two: 1 }, 'was'],
  nilebow: ['Nile Composite Bow', 'eg', 'bow', 1.08, 1, 0, { horn: 1 }, 'Horn-and-sinew chariot bow: arrows fly faster', { bon: [['fx', 'arrowSpeed', 0.15]] }, 'recurve'],
  // Mesopotamian
  sapara: ['Sapara', 'me', 'sword', 1.05, 1, 0, { horn: 1 }, 'Assyrian sickle-sword: +4% critical chance', { bon: [['fx', 'crit', 0.04]] }, 'sapara'],
  pearmace: ['Pear Mace', 'me', 'mace', 1.12, 1.05, 0, { clay: 1 }, 'Stone-headed mace of Sumer: blows stagger', { fx: { stagger: 1 } }, 'pearmace'],
  akkadspear: ['Akkadian Spear', 'me', 'spear', 1.02, 0.95, 0.1, { wood: 1 }, 'Phalanx spear of the first empire: +10 health', { bon: [['fx', 'health', 10]] }, 'spearhead'],
  assyrbow: ['Assyrian Bow', 'me', 'bow', 1.1, 1.05, 0, { horn: 1 }, 'Angular composite bow: +5 Archery', { bon: [['skill', 'archery', 5]] }, 'angular'],
  // Arabian and Persian
  shamshir: ['Shamshir', 'ar', 'sword', 1.05, 0.92, 0.1, { pelt: 1 }, 'Deeply curved Persian sabre: +4% critical chance', { bon: [['fx', 'crit', 0.04]] }, 'shamshir'],
  tabarzin: ['Tabarzin', 'ar', 'axe', 1.05, 0.95, 0, { wood: 1 }, 'Saddle-axe of the horsemen: +5% speed', { bon: [['fx', 'speed', 0.05]] }, 'tabarzin'],
  gurz: ['Gurz', 'ar', 'mace', 1.15, 1.05, 0, { horn: 1 }, 'Ox-headed mace of the hero-kings: blows stagger', { fx: { stagger: 1 } }, 'gurz'],
  khanjar: ['Khanjar', 'ar', 'dagger', 1.05, 0.95, 0, { horn: 1 }, 'Curved desert dagger: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'khanjar'],
  // Japanese
  katana: ['Katana', 'jp', 'sword', 1.12, 0.95, 0.15, { wood: 1 }, 'Folded curved sword: +6% critical chance', { bon: [['fx', 'crit', 0.06]] }, 'katana'],
  naginata: ['Naginata', 'jp', 'spear', 1.12, 1, 0.2, { wood: 1 }, 'Curved-blade glaive: +5 Two-Handed', { bon: [['skill', 'axe', 5]] }, 'naginata'],
  yumi: ['Yumi', 'jp', 'bow', 1.12, 1.05, 0, { wood: 1 }, 'Tall asymmetric longbow: +5 Archery', { bon: [['skill', 'archery', 5]] }, 'yumi'],
  kanabo: ['Kanabo', 'jp', 'mace', 1.28, 1.25, 0.3, { wood: 2 }, 'Iron-studded oni club, two hands: blows stagger', { fx: { stagger: 1 }, two: 1 }, 'kanabo'],
  tanto: ['Tanto', 'jp', 'dagger', 1, 0.9, 0, { wood: 1 }, 'Short samurai knife: +5 Sneak', { bon: [['skill', 'sneak', 5]] }, 'tanto'],
  // Chinese
  jian: ['Jian', 'cn', 'sword', 1, 0.85, 0.1, { silk: 1 }, 'Straight double-edged gentleman\u2019s sword: +15 magicka', { bon: [['fx', 'magicka', 15]] }, 'jian'],
  dao: ['Dao', 'cn', 'sword', 1.08, 0.95, 0, { pelt: 1 }, 'Single-edged broadsword: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'dao'],
  guandao: ['Guandao', 'cn', 'spear', 1.25, 1.2, 0.3, { wood: 1 }, 'Crescent-moon glaive of the war-god: blows stagger', { fx: { stagger: 1 } }, 'guandao'],
  qiang: ['Qiang', 'cn', 'spear', 1, 0.85, 0.3, { feather: 1 }, 'Red-tasseled spear, king of weapons: +5% speed', { bon: [['fx', 'speed', 0.05]] }, 'qiang'],
  // Indian
  talwar: ['Talwar', 'in', 'sword', 1.05, 0.95, 0, { pelt: 1 }, 'Curved sword with a disc pommel: +4% critical chance', { bon: [['fx', 'crit', 0.04]] }, 'talwar'],
  khanda: ['Khanda', 'in', 'sword', 1.18, 1.12, 0.1, { horn: 1 }, 'Broad straight sword with a spatulate tip: blows stagger', { fx: { stagger: 1 } }, 'khanda'],
  gada: ['Gada', 'in', 'mace', 1.25, 1.2, 0.1, { horn: 1 }, 'The great globe-mace of the hero-god, two hands: +10 health', { bon: [['fx', 'health', 10]], two: 1 }, 'gada'],
  katar: ['Katar', 'in', 'dagger', 1.1, 0.95, 0, { pelt: 1 }, 'Punch-dagger that splits armor: +5 One-Handed', { bon: [['skill', 'blade', 5]] }, 'katar'],
  chakram: ['Chakram', 'in', 'dagger', 0.95, 0.85, 0.2, { silk: 1 }, 'Sharpened war-quoit: +5% speed', { bon: [['fx', 'speed', 0.05]] }, 'chakram'],
  // Mesoamerican
  macuahuitl: ['Macuahuitl', 'ma', 'sword', 1.15, 1.05, 0.1, { wood: 1, fang: 1 }, 'Wooden blade edged with obsidian teeth: wounds bleed', { fx: { poison: 4 } }, 'macuahuitl'],
  tepoztopilli: ['Tepoztopilli', 'ma', 'spear', 1.08, 1, 0.2, { wood: 1, fang: 1 }, 'Obsidian-edged thrusting spear: +5 Two-Handed', { bon: [['skill', 'axe', 5]] }, 'tepoz'],
  atlatl: ['Atlatl', 'ma', 'bow', 1.18, 1.15, 0, { wood: 1, feather: 1 }, 'Spear-thrower and darts: hits stagger', { fx: { stagger: 1 } }, 'atlatl'],
  // Staves, one for each culture (and the people who call it home): weak in melee, they strengthen spells,
  // most of all the school named here. Spell power grows with the metal of the fittings, like any weapon's damage.
  kerykeion: ['Kerykeion', 'gr', 'staff', 1, 1, 0, { feather: 1 }, 'Herald\u2019s staff with twin serpents: illusion spells stronger', { school: 'illusion' }, 'kerykeion'],
  lituus: ['Lituus', 'ro', 'staff', 0.95, 0.95, 0, { horn: 1 }, 'The augur\u2019s curled wand of office: mysticism stronger', { school: 'myst' }, 'lituus'],
  seidstafr: ['Seidstafr', 'no', 'staff', 1, 1, 0, { bone: 1 }, 'Iron distaff of the seeress: illusion spells stronger', { school: 'illusion' }, 'seidstafr'],
  druidrod: ['Druid\u2019s Rod', 'ce', 'staff', 1, 1, 0.1, { wood: 1 }, 'Rowan rod hung with mistletoe: restoration stronger', { school: 'resto' }, 'druidrod'],
  posokh: ['Volkhv Posokh', 'sl', 'staff', 1.05, 1.05, 0, { pelt: 1 }, 'Carved oak staff of the pagan priests: elemental spells stronger', { school: 'elem' }, 'posokh'],
  hekastaff: ['Heka Staff', 'eg', 'staff', 1, 1, 0, { clay: 1 }, 'Serpent-headed staff of the lector-priest: conjuration stronger', { school: 'conj' }, 'heka'],
  gidru: ['Gidru Reed', 'me', 'staff', 0.95, 0.95, 0, { clay: 1 }, 'Measuring-reed of the temple scribes: runes stronger', { school: 'rune' }, 'gidru'],
  asa: ['Asa of the Djinn', 'ar', 'staff', 1, 1, 0, { silk: 1 }, 'Brass-capped wanderer\u2019s staff: elemental spells stronger', { school: 'elem' }, 'asa'],
  shakujo: ['Shakujo', 'jp', 'staff', 1.05, 1, 0, { wood: 1 }, 'Ringed pilgrim\u2019s staff: wards stronger', { school: 'resto' }, 'shakujo'],
  ruyi: ['Ruyi Sceptre', 'cn', 'staff', 0.95, 0.95, 0, { silk: 1 }, 'Cloud-headed sceptre of the sages: mysticism stronger', { school: 'myst' }, 'ruyi'],
  danda: ['Danda', 'in', 'staff', 1, 1, 0.1, { wood: 1 }, 'The ascetic\u2019s bamboo staff: restoration stronger', { school: 'resto' }, 'danda'],
  xiuhcoatl: ['Xiuhcoatl Staff', 'ma', 'staff', 1.05, 1, 0, { feather: 1 }, 'Fire-serpent staff of the priests: blood magic stronger', { school: 'blood' }, 'xiuhcoatl'],
  tecpatl: ['Tecpatl', 'ma', 'dagger', 1.05, 0.9, 0, { fang: 1 }, 'Obsidian sacrificial knife: steals a little life', { fx: { drain: 0.05 } }, 'tecpatl'],
};
export const ARMS = {};
for (const [k, [name, trad, fam, dmg, time, reach, cost, perk, p, model]] of Object.entries(W))
  ARMS[k] = { key: k, name, trad, fam, dmg, time, reach, cost, perk, fx: p.fx || null, bon: (p.bon || []).map(([t, kk, v]) => ({ t, k: kk, v })), model, two: !!p.two || fam === 'staff', school: p.school || null };

// Armor styles. [style name, helmet, chest, greaves, boots, shield] for heavy then light; piece bonus; full-suit bonus.
const A = {
  gr: { heavy: ['Hoplite', 'Corinthian Helm', 'Muscle Cuirass', 'Bronze Greaves', 'Hoplite Sandals', 'Hoplon'], light: ['Linothorax', 'Pilos Cap', 'Linen Linothorax', 'Pteruges Kilt', 'Leather Sandals', 'Pelte'],
    piece: ['fx', 'block', 0.02], suit: { fx: { block: 0.15, health: 20 }, text: 'Phalanx: block 15% stronger, +20 health' } },
  ro: { heavy: ['Legionary', 'Galea', 'Segmented Lorica', 'Ocreae', 'Caligae', 'Scutum'], light: ['Gambeson', 'Arming Cap', 'Quilted Gambeson', 'Padded Chausses', 'Turnshoes', 'Heater Buckler'],
    piece: ['fx', 'stamina', 4], suit: { fx: { armorMult: 0.1, stamina: 20 }, text: 'Testudo: +10% armor, +20 stamina' } },
  no: { heavy: ['Hird', 'Spangenhelm', 'Mail Byrnie', 'Mail Leggings', 'Wrapped Boots', 'Linden Round Shield'], light: ['Hunter\u2019s Fur', 'Fur Hood', 'Fur Tunic', 'Leg Wraps', 'Fur Boots', 'Hide Round Shield'],
    piece: ['fx', 'frostRes', 0.04], suit: { fx: { frostRes: 0.3, dmgAll: 0.05 }, text: 'Saga-born: frost hurts 30% less, +5% weapon damage' } },
  ce: { heavy: ['Gallic', 'Horned Bronze Helm', 'Ring-Mail Shirt', 'Mail Trews', 'Leather Brogues', 'Long Oval Shield'], light: ['Woad', 'Bronze Cap', 'Plaid Brat', 'Checked Trews', 'Brogues', 'Targe'],
    piece: ['fx', 'health', 4], suit: { fx: { stamina: 25, regen: 0.5 }, text: 'Battle-fury: +25 stamina, regenerate health faster' } },
  sl: { heavy: ['Druzhina', 'Shishak Helm', 'Kolchuga', 'Mail Chausses', 'Sapogi Boots', 'Teardrop Shield'], light: ['Kaftan', 'Kolpak Cap', 'Quilted Tegilyai', 'Quilted Trousers', 'Bast Lapti', 'Wicker Shield'],
    piece: ['fx', 'frostRes', 0.04], suit: { fx: { frostRes: 0.25, health: 25 }, text: 'Steppe-guard: frost hurts 25% less, +25 health' } },
  eg: { heavy: ['Medjay', 'Bronze Khat Helm', 'Scale Corselet', 'Bronze Shin Guards', 'Reed Sandals', 'Cowhide Shield'], light: ['Shendyt', 'Nemes Headcloth', 'Leather Harness', 'Linen Shendyt', 'Papyrus Sandals', 'Hide Shield'],
    piece: ['fx', 'poisonRes', 0.04], suit: { fx: { poisonRes: 0.4, magicka: 20 }, text: 'Blessed of the Two Lands: poison hurts 40% less, +20 magicka' } },
  me: { heavy: ['Assyrian', 'Conical Helm', 'Lamellar Coat', 'Scale Leggings', 'Laced Boots', 'Wicker Tower Shield'], light: ['Sumerian', 'Felt Cap', 'Fleece Kaunakes', 'Fringed Kilt', 'Sandals', 'Wicker Buckler'],
    piece: ['fx', 'shockRes', 0.04], suit: { fx: { armorMult: 0.08, shockRes: 0.25 }, text: 'Lamassu-guard: +8% armor, shock hurts 25% less' } },
  ar: { heavy: ['Immortal', 'Kulah Khud', 'Char-Aina Cuirass', 'Mail Leggings', 'Riding Boots', 'Sipar'], light: ['Desert Rider', 'Keffiyeh', 'Quilted Jubbah', 'Sirwal', 'Desert Boots', 'Daraqa'],
    piece: ['fx', 'fireRes', 0.04], suit: { fx: { fireRes: 0.3, speed: 0.04 }, text: 'Sand-strider: fire hurts 30% less, +4% speed' } },
  jp: { heavy: ['O-Yoroi', 'Kabuto', 'Do Cuirass', 'Haidate', 'Suneate', 'Tate'], light: ['Shinobi', 'Zukin Hood', 'Kusari Shirt', 'Hakama', 'Tabi', 'Tekko Guard'],
    piece: ['fx', 'crit', 0.01], suit: { fx: { crit: 0.06, dmgAll: 0.05 }, text: 'Bushido: +6% critical chance, +5% weapon damage' } },
  cn: { heavy: ['Mingguang', 'Lion Helm', 'Mingguang Cuirass', 'Scale Skirt', 'Cloud Boots', 'Rattan Shield'], light: ['Wuxia', 'Silk Futou', 'Silk Robe', 'Silk Trousers', 'Cloth Shoes', 'Rattan Buckler'],
    piece: ['fx', 'stamina', 4], suit: { fx: { stamina: 30, speed: 0.04 }, text: 'Flowing water: +30 stamina, +4% speed' } },
  in: { heavy: ['Rajput', 'Khula Khud', 'Zirah Bagtar', 'Plated Leggings', 'Mojari Boots', 'Rajput Dhal'], light: ['Kalari', 'Pagri Turban', 'Cotton Angarkha', 'Dhoti Wraps', 'Leather Juttis', 'Hide Dhal'],
    piece: ['fx', 'magicka', 4], suit: { fx: { magicka: 30, spellCost: 0.08 }, text: 'Dharma: +30 magicka, spells cost 8% less' } },
  ma: { heavy: ['Jaguar Warrior', 'Jaguar Helm', 'Feathered Tlahuiztli', 'Jaguar Leggings', 'Cactli Sandals', 'Chimalli'], light: ['Eagle Scout', 'Eagle Crest', 'Ichcahuipilli', 'Cotton Leggings', 'Cactli', 'Small Chimalli'],
    piece: ['skill', 'sneak', 1], suit: { fx: { dmgAll: 0.08, sneak: 10 }, text: 'Flower war: +8% weapon damage, +10 Sneak' } },
};
const SLOTS = ['helmet', 'chest', 'greaves', 'boots', 'shield'];
// Extra regional materials each style asks for (on top of the usual ingot and pelt).
const STYLE_MAT = { gr: 'horn', ro: 'pelt', no: 'pelt', ce: 'horn', sl: 'pelt', eg: 'linen', me: 'clay', ar: 'silk', jp: 'silk', cn: 'silk', in: 'silk', ma: 'feather' };
export const STYLES = {};
for (const [t, s] of Object.entries(A)) STYLES[t] = { trad: t, mat: STYLE_MAT[t], suit: s.suit, piece: { t: s.piece[0], k: s.piece[1], v: s.piece[2] },
  heavy: { name: s.heavy[0], pieces: Object.fromEntries(SLOTS.map((sl, i) => [sl, s.heavy[i + 1]])) }, light: { name: s.light[0], pieces: Object.fromEntries(SLOTS.map((sl, i) => [sl, s.light[i + 1]])) } };
export const armsOf = trad => Object.values(ARMS).filter(a => a.trad === trad);
export const TRAD_SHORT = { gr: 'Greek', ro: 'Roman', no: 'Norse', ce: 'Celtic', sl: 'Slavic', eg: 'Egyptian', me: 'Mesopotamian', ar: 'Persian', jp: 'Japanese', cn: 'Chinese', in: 'Indian', ma: 'Mesoamerican' };
