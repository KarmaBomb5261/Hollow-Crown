// Character progression: 10 attributes, 30 skills in 3 schools, races, gods and their blessings.
export const ATTRS = [
  ['str', 'Strength', 'Melee damage, some health and stamina'],
  ['end', 'Endurance', 'Health (more each level), stamina and stamina regeneration'],
  ['agi', 'Agility', 'Stamina, stamina regeneration, archery and dodging'],
  ['spd', 'Speed', 'Movement speed'],
  ['int', 'Intelligence', 'Magicka (more each level), a little magicka regeneration'],
  ['wil', 'Willpower', 'Magicka regeneration and some magicka'],
  ['spi', 'Spirit', 'Spell power'],
  ['per', 'Perception', 'Critical aim and spotting the hidden'],
  ['prs', 'Personality', 'Prices and persuasion'],
  ['lck', 'Luck', 'Critical hits, lockpicking and better loot'],
];
// key, name, school, governing attribute, what it does
export const SKILLS = [
  ['blade', 'One-Handed', 'Combat', 'str', 'Swords, axes, maces and daggers held in one hand'],
  ['blunt', 'Dual Wielding', 'Combat', 'agi', 'A one-handed weapon in each hand: off-hand damage and attack speed'],
  ['axe', 'Two-Handed', 'Combat', 'str', 'Great swords, great axes, war clubs and polearms'],
  ['leadership', 'Leadership', 'Combat', 'prs', 'Your followers, pets and summons hit harder and last longer'],
  ['block', 'Block', 'Combat', 'end', 'Hold right mouse to block'],
  ['heavy', 'Heavy Armor', 'Combat', 'end', 'Protection in heavy armor'],
  ['brawl', 'Brawling', 'Combat', 'str', 'Fists (7)'],
  ['smithing', 'Smithing', 'Combat', 'end', 'Improve weapons at the anvil'],
  ['polearm', 'Mining', 'Combat', 'end', 'Break ore veins and rocks: more ore, better finds and gems as it rises'],
  ['crafting', 'Crafting', 'Combat', 'int', 'Makes all your crafting (smithing, brewing, enchanting, transmuting) cheaper and stronger'],
  ['elem', 'Elemental', 'Magic', 'spi', 'Fire, Frost, Lightning and Earth spells'],
  ['blood', 'Blood Magic', 'Magic', 'end', 'Spells paid in your own health'],
  ['rune', 'Runecraft', 'Magic', 'int', 'Lay rune traps that fire when foes step near'],
  ['resto', 'Restoration', 'Magic', 'wil', 'Healing, Light, and the wards that absorb damage'],
  ['conj', 'Conjuration', 'Magic', 'int', 'Summon a spirit wolf'],
  ['illusion', 'Illusion', 'Magic', 'prs', 'Terror, Dark and Shadow'],
  ['myst', 'Mysticism', 'Magic', 'int', 'Soul Sight, Moon and the soul'],
  ['alchemy', 'Alchemy', 'Magic', 'int', 'Brew tinctures at the cauldron'],
  ['enchant', 'Enchanting', 'Magic', 'int', 'Bind soul shards to weapons'],
  ['transmute', 'Transmutation', 'Magic', 'wil', 'Change ores, gems and supplies into others with magicka (Transmute tab)'],
  ['sneak', 'Sneak', 'Stealth', 'agi', 'Crouch (C) to stay unseen'],
  ['light', 'Light Armor', 'Stealth', 'spd', 'Protection in light armor'],
  ['archery', 'Archery', 'Stealth', 'agi', 'Bows (5)'],
  ['short', 'Disguise', 'Stealth', 'prs', 'Pass a foe\u2019s perception check: walk through camps, sabotage them, slip past the watch'],
  ['lock', 'Thievery', 'Stealth', 'lck', 'Pick locks and pockets; fences and black markets pay you more, and the watch rarely finds what you stole'],
  ['speech', 'Speech', 'Stealth', 'prs', 'Persuasion and better prices'],
  ['hunt', 'Hunting', 'Stealth', 'per', 'Harvest trophies from beasts, follow tracks and blood trails, and strike at a beast\u2019s weak points'],
  ['athletics', 'Athletics', 'Stealth', 'spd', 'Run faster for longer, jump higher, dodge roll (X) for less stamina, and take less from falls (none at 100)'],
  ['survival', 'Survival', 'Stealth', 'end', 'A chance to live through a killing blow; tougher against falls, poison and the wild'],
  ['assassin', 'Assassination', 'Stealth', 'agi', 'Silent takedowns, deadlier sneak attacks, hidden bodies, and tricks: a thrown stone, smoke, playing dead and a shadow double'],
];
// Skills merged on Dec 26: their old keys still work everywhere (saves, gear, gods) and count toward the skill they joined.
export const ALIAS = { acro: 'athletics', evasion: 'athletics', merc: 'speech', pick: 'lock', ward: 'resto' };
export const sk = k => ALIAS[k] || k;
const viaAlias = (o, k) => { if (!o) return 0; let v = o[k] ?? 0; for (const [a, t] of Object.entries(ALIAS)) if (t === k && o[a]) v += o[a]; return v; };
export { viaAlias };
export const SKILL = Object.fromEntries(SKILLS.map(s => [s[0], { key: s[0], name: s[1], school: s[2], attr: s[3], desc: s[4] }]));
for (const [a, t] of Object.entries(ALIAS)) SKILL[a] = SKILL[t]; // old keys (quest rewards, gems in old saves) name the skill they joined
// Background: who you were before the story starts. Small attribute nudges and a starting kit.
export const BACKGROUNDS = {
  soldier: { name: 'Soldier', note: 'Served a jarl\u2019s shield-wall.', attrs: { str: 5, end: 5 }, kit: { mats: { iron: 3 }, gold: 0 } },
  scholar: { name: 'Scholar', note: 'Copied scrolls at a temple school.', attrs: { int: 5, wil: 5 }, kit: { mats: { soul: 2 }, gold: 20 } },
  hunter: { name: 'Hunter', note: 'Lived off the forest.', attrs: { agi: 5, per: 5 }, kit: { mats: { pelt: 3, fang: 2 }, gold: 0 } },
  noble: { name: 'Noble', note: 'Born to a minor house, now fallen.', attrs: { prs: 5, lck: 5 }, kit: { mats: {}, gold: 175 } },
  outlaw: { name: 'Outlaw', note: 'Ran with road-thieves.', attrs: { spd: 5, agi: 5 }, kit: { mats: { silk: 2 }, gold: 60 }, skills: { lock: 5, survival: 5 } },
  pilgrim: { name: 'Pilgrim', note: 'Walked from shrine to shrine.', attrs: { spi: 5, wil: 5 }, kit: { mats: { yarrow: 3, mugwort: 2 }, gold: 10, pots: 2 } },
};
// Guiding star: the constellation you were born under. A lasting gift.
export const STARS = {
  bear: { name: 'The Bear', note: '+20 health', health: 20 },
  owl: { name: 'The Owl', note: '+30 magicka', magicka: 30 },
  stag: { name: 'The Stag', note: '+25 stamina', stamina: 25 },
  fox: { name: 'The Fox', note: '+5% critical chance', crit: 0.05 },
  hearth: { name: 'The Hearth', note: 'Magicka returns 50% faster', mregen: 0.5 },
  wanderer: { name: 'The Wanderer', note: 'Move 6% faster', speed: 0.06 },
};
export const PRESETS = {
  Warrior: ['blade', 'axe', 'blunt', 'block', 'heavy', 'athletics', 'smithing', 'polearm', 'leadership', 'hunt'],
  Mage: ['elem', 'rune', 'blood', 'resto', 'transmute', 'conj', 'illusion', 'myst', 'alchemy', 'enchant'],
  Thief: ['sneak', 'short', 'archery', 'light', 'athletics', 'assassin', 'lock', 'survival', 'speech', 'hunt'],
  Ranger: ['archery', 'hunt', 'sneak', 'light', 'athletics', 'alchemy', 'blade', 'short', 'survival', 'resto'],
  Assassin: ['short', 'sneak', 'archery', 'light', 'athletics', 'blunt', 'alchemy', 'assassin', 'lock', 'survival'],
  Paladin: ['blade', 'block', 'heavy', 'resto', 'leadership', 'athletics', 'smithing', 'speech', 'axe', 'enchant'],
  Battlemage: ['elem', 'rune', 'blood', 'conj', 'resto', 'axe', 'heavy', 'myst', 'athletics', 'enchant'],
  Bard: ['speech', 'leadership', 'illusion', 'light', 'blade', 'athletics', 'lock', 'resto', 'alchemy', 'archery'],
  Artisan: ['smithing', 'crafting', 'polearm', 'alchemy', 'enchant', 'transmute', 'speech', 'hunt', 'survival', 'blade'],
  Spellsword: ['blade', 'block', 'light', 'athletics', 'elem', 'blood', 'resto', 'crafting', 'enchant', 'speech'],
};
// race: skill bonuses and attribute changes; key matches models.RACES
export const RACE_BONUS = {
  midfolk: { skills: { blade: 10, speech: 10, block: 5, leadership: 5, athletics: 5 }, attrs: { prs: 5, lck: 5 }, note: 'Balanced. Good with swords and words.' },
  hrimborn: { skills: { axe: 10, heavy: 10, blade: 5, elem: 5, block: 5 }, attrs: { str: 10, end: 10, spd: -5, prs: -5 }, note: 'Huge and hardy. Great axes, heavy armor, frost.' },
  nagari: { skills: { alchemy: 10, resto: 10, blood: 5, hunt: 5, short: 5 }, attrs: { int: 5, wil: 5, end: 5, spd: -5 }, note: 'Serpent-folk healers and brewers.' },
  sidhe: { skills: { illusion: 10, sneak: 10, myst: 5, archery: 5, conj: 5 }, attrs: { int: 10, agi: 5, end: -10, str: -5 }, note: 'Fae of the hollow hills. Illusion and stealth.' },
  kitsunari: { skills: { athletics: 10, short: 10, lock: 5, survival: 5, elem: 5 }, attrs: { spd: 10, agi: 10, str: -5, end: -5 }, note: 'Fox-spirits. Quick, sly, masters of disguise, fond of fire.' },
  anubari: { skills: { conj: 10, myst: 10, rune: 5, axe: 5, speech: 5 }, attrs: { wil: 10, spi: 5, per: 5, str: -5 }, note: 'Jackal-headed guides of the dead.' },
  theronai: { skills: { blade: 10, block: 10, axe: 5, speech: 5, athletics: 5 }, attrs: { str: 5, prs: 5 }, note: 'Hero-blooded. Spear, shield and glory.' },
  itzari: { skills: { archery: 10, hunt: 10, survival: 5, blood: 5, alchemy: 5 }, attrs: { agi: 5, spi: 5 }, note: 'Feathered people of the cloud-forest plateaus.' },
  volkari: { skills: { hunt: 10, axe: 10, sneak: 5, light: 5, resto: 5 }, attrs: { end: 5, per: 5 }, note: 'Wolf-cloaked forest folk of the eastern marches.' },
  longwei: { skills: { blade: 10, resto: 10, enchant: 5, athletics: 5, rune: 5 }, attrs: { wil: 5, agi: 5 }, note: 'Dragon-blooded scholars of the Jade Court.' },
  lamassi: { skills: { blade: 10, enchant: 10, resto: 5, speech: 5, transmute: 5 }, attrs: { per: 5, wil: 5, end: 5, spd: -5 }, note: 'Bull-crowned scribes of the river cities.' },
  djinnari: { skills: { elem: 10, illusion: 10, rune: 5, transmute: 5, athletics: 5 }, attrs: { int: 5, spi: 10, end: -5, str: -5 }, note: 'Born of smokeless fire. Flame and trickery.' },
};
// Which mythology each race comes from.
export const RACE_MYTH = { midfolk: 'Roman and old European folklore', hrimborn: 'Norse and Germanic', nagari: 'Indian and Southeast Asian', sidhe: 'Celtic: Irish and Scottish', kitsunari: 'Japanese', anubari: 'Egyptian', theronai: 'Greek', itzari: 'Mesoamerican: Aztec and Maya', volkari: 'Slavic and Romanian', longwei: 'Chinese', lamassi: 'Mesopotamian: Sumerian and Babylonian', djinnari: 'Arabian and Persian' };

// Gods and goddesses who grant blessings for their quests.
// quest kinds: kill (n of target types), use (count of an action), visit
export const GODS = [
  { key: 'apollo', god: 'Apollo', land: 'Greek', domain: 'archery, light and prophecy', color: 0xffd86a,
    quest: { title: 'The Serpent of Delphi', text: 'As I slew the Python at Delphi, slay the Basilisk coiled in the eastern ruins.', kind: 'kill', types: ['basilisk'], n: 1 },
    blessing: 'Archery damage +30% and arrows fly faster. Sun damage +25%.', fx: { sunDmg: 0.25, archeryDmg: 0.3, arrowSpeed: 0.4 } },
  { key: 'artemis', god: 'Artemis', land: 'Greek', domain: 'the hunt and the wild', color: 0xd8e8ff,
    quest: { title: 'The Kalydonian Hunt', text: 'My boar was sent to punish the proud. Its kin run wild east of Harrowmere. Bring down three.', kind: 'kill', types: ['boar'], n: 3 },
    blessing: 'Hunting +15, Sneak +10, and every trophy is doubled. Moon damage +30%.', fx: { moonDmg: 0.3, skills: { hunt: 15, sneak: 10 }, trophies: 2 } },
  { key: 'athena', god: 'Athena', land: 'Greek', domain: 'wisdom and the shield', color: 0xc0d0e0,
    quest: { title: 'The Gorgon\u2019s Head', text: 'Perseus carried my mirrored shield against Medusa. Face the Gorgon in the eastern ruins.', kind: 'kill', types: ['gorgon'], n: 1 },
    blessing: 'Blocking stops 20% more damage and Wards are 50% stronger.', fx: { block: 0.2, ward: 0.5 } },
  { key: 'hephaestus', god: 'Hephaestus', land: 'Greek', domain: 'the forge', color: 0xff8a40,
    quest: { title: 'Work of the Forge', text: 'A god of the forge honours only the work. Improve your weapons at the anvil three times.', kind: 'use', action: 'smith', n: 3 },
    blessing: 'Smithing +15 and weapons can be improved two tiers higher. Metal damage +30% and magma damage +20%.', fx: { metalDmg: 0.3, magmaDmg: 0.2, skills: { smithing: 15 }, tierCap: 2 } },
  { key: 'hermes', god: 'Hermes', land: 'Greek', domain: 'speed, thieves and trade', color: 0xf0f0a0,
    quest: { title: 'The Light-Fingered God', text: 'On the day I was born I stole Apollo\u2019s cattle. Lift a purse from two people in Harrowmere without being caught.', kind: 'use', action: 'pick', n: 2 },
    blessing: 'Speed +10%, Thievery and Speech +10.', fx: { speed: 0.1, skills: { lock: 10, speech: 10 } } },
  { key: 'thor', god: 'Thor', land: 'Norse', domain: 'thunder and the hammer', color: 0x7ab8ff,
    quest: { title: 'Giant-Breaker', text: 'Mjolnir cracked the skulls of trolls and giants. Slay the Troll and the Cyclops in the western hills.', kind: 'kill', types: ['troll', 'cyclops'], n: 2 },
    blessing: 'Lightning damage +40% (all Lightning: base, thunder and wind spells, enchantments and gems) and mace and club damage +20%.', fx: { stormDmg: 0.4, blunt: 0.2 } },
  { key: 'odin', god: 'Odin', land: 'Norse', domain: 'wisdom, magic and the Wild Hunt', color: 0x9fb0ff,
    quest: { title: 'Rider of the Wild Hunt', text: 'My riders test all who walk the western passes at night. Unhorse two of them.', kind: 'kill', types: ['wildhunt'], n: 2 },
    blessing: 'Magicka +40 and Mysticism +15. Every kill yields an extra soul shard. Void damage +20% and wind damage +20%.', fx: { voidDmg: 0.2, windDmg: 0.2, magicka: 40, skills: { myst: 15 }, shards: 1 } },
  { key: 'freyja', god: 'Freyja', land: 'Norse', domain: 'love, seidr magic and healing', color: 0xffa0c8,
    quest: { title: 'Gifts of the Vanir', text: 'Seidr begins with herbs and patience. Brew three tinctures at the village cauldron.', kind: 'use', action: 'brew', n: 3 },
    blessing: 'Healing spells +40% and you slowly regenerate health in battle.', fx: { heal: 0.4, regen: 1.5 } },
  { key: 'anubis', god: 'Anubis', land: 'Egyptian', domain: 'the dead and their guidance', color: 0xd8a840,
    quest: { title: 'Lay the Dead to Rest', text: 'The dead of the barrow wander unweighed. Return five of them to the Underriver.', kind: 'kill', types: ['wight', 'wightarcher', 'revenant', 'jiangshi', 'strigoi', 'gashadokuro'], n: 5 },
    blessing: 'Your weapons and spells deal +50% damage to the undead. Dark damage +20% (all Dark: base, shadow and void).', fx: { darkDmg: 0.2, undead: 0.5 } },
  { key: 'sekhmet', god: 'Sekhmet', land: 'Egyptian', domain: 'the lioness of war', color: 0xff6040,
    quest: { title: 'The Golden Lion', text: 'A lion whose hide turns blades prowls the south-western meadows. Prove you are fiercer.', kind: 'kill', types: ['goldenlion'], n: 1 },
    blessing: 'All melee damage +15% and fire hurts you half as much. Flame damage +20%.', fx: { flameDmg: 0.2, melee: 0.15, fireRes: 0.5 } },
  { key: 'ra', god: 'Ra', land: 'Egyptian', domain: 'the sun', color: 0xffc040,
    quest: { title: 'Apep\u2019s Brood', text: 'Each night I fight the serpent Apep. Its kin, the Lindworm, nests in the north-east peaks. Burn it.', kind: 'kill', types: ['lindworm'], n: 1 },
    blessing: 'Fire damage +40% (all Fire: base, flame and magma spells, enchantments and gems) and magicka regenerates twice as fast in daylight. Sun damage +30%.', fx: { sunDmg: 0.3, fireDmg: 0.4, sunRegen: 1 } },
  { key: 'morrigan', god: 'The Morr\u00edgan', land: 'Irish', domain: 'war, fate and crows', color: 0x8a60c0,
    quest: { title: 'The Washer at the Ford', text: 'My heralds keen for those about to die. Silence two Banshees before they keen for you.', kind: 'kill', types: ['banshee'], n: 2 },
    blessing: 'Critical hit chance +10% and Terror lasts twice as long. Shadow damage +25%.', fx: { shadowDmg: 0.25, crit: 0.1, fear: 1 } },
  { key: 'veles', god: 'Veles', land: 'Slavic', domain: 'forests, beasts and the underworld', color: 0x60c080,
    quest: { title: 'Lord of the Greywood', text: 'The Leshen guards my forest and has gone mad with the long nights. Slay it, and its webs with it: kill the Leshen and the Jor\u014dgumo.', kind: 'kill', types: ['leshen', 'jorogumo'], n: 2 },
    blessing: 'Spirit wolves last twice as long and hit 50% harder. Conjuration +10. Water damage +25%.', fx: { waterDmg: 0.25, summon: 1, skills: { conj: 10 } } },
  { key: 'quetzalcoatl', god: 'Quetzalcoatl', land: 'Aztec', domain: 'wind, learning and the morning star', color: 0x40e0b0,
    quest: { title: 'Offering to the Feathered Serpent', text: 'Bring three herbs to the Coatl on the eastern hill as an offering. Do not raise a hand to it.', kind: 'use', action: 'offer', n: 1 },
    blessing: 'All skills improve 15% faster and Intelligence +10. Wind damage +30%.', fx: { windDmg: 0.3, learn: 0.15, attrs: { int: 10 } } },
  { key: 'inanna', god: 'Inanna', land: 'Sumerian', domain: 'love, war and the descent', color: 0xff80a0,
    quest: { title: 'The Descent', text: 'I gave up seven treasures at seven gates. Win two arguments with your words in Harrowmere.', kind: 'use', action: 'persuade', n: 2 },
    blessing: 'Personality +10, Speech +15 and better prices everywhere. Moon damage +15% and shadow damage +15%.', fx: { moonDmg: 0.15, shadowDmg: 0.15, attrs: { prs: 10 }, skills: { speech: 15 }, prices: 0.15 } },
  // ---- the wider pantheon: at least three gods for every mythology in Aurenth ----
  { key: 'lugh', god: 'Lugh', land: 'Irish', domain: 'every skill, the spear and the long arm of light', color: 0xffd060,
    quest: { title: 'Balor\u2019s Kin', text: 'I slew my grandfather Balor of the evil eye. His Fomorian kin still stalk the fair-folk hills. Bring down two of the one-eyed giants.', kind: 'kill', types: ['fomorian', 'fachan'], n: 2 },
    blessing: 'Two-Handed +15 and every skill improves 10% faster.', fx: { skills: { axe: 15 }, learn: 0.1 } },
  { key: 'brigid', god: 'Brigid', land: 'Irish', domain: 'the forge, healing wells and poetry', color: 0xffa060,
    quest: { title: 'The Wells of Imbolc', text: 'My wells heal and my forge shapes. Gather six herbs from the wild for my wells.', kind: 'use', action: 'harvest', n: 6 },
    blessing: 'Restoration +10, Smithing +10, and you slowly regenerate health. Metal damage +20% and flame damage +15%.', fx: { metalDmg: 0.2, flameDmg: 0.15, skills: { resto: 10, smithing: 10 }, regen: 1 } },
  { key: 'cernunnos', god: 'Cernunnos', land: 'Gaulish', domain: 'the horned lord of beasts and the wild', color: 0x8ac060,
    quest: { title: 'The Horned Lord\u2019s Herd', text: 'Beasts of the hills have gone savage and kill for no hunger. Put down three of them: water-horses, afancs, fairy cats or the dogs of darkness.', kind: 'kill', types: ['eachuisge', 'afanc', 'catsith', 'gwyllgi', 'pooka'], n: 3 },
    blessing: 'You deal 25% more damage to beasts. Hunting +10. Wood damage +30%.', fx: { woodDmg: 0.3, beastDmg: 0.25, skills: { hunt: 10 } } },
  { key: 'perun', god: 'Perun', land: 'Slavic', domain: 'thunder, oaks and the warrior\u2019s axe', color: 0x9ac0ff,
    quest: { title: 'Thunder Against the Serpent', text: 'Each storm I strike the serpent that steals into my oak. Strike down a many-headed Balaur or Zmey of the Greyfen depths.', kind: 'kill', types: ['balaur', 'zmey'], n: 1 },
    blessing: 'Lightning damage +30% (all Lightning: base, thunder and wind spells, enchantments and gems) and Two-Handed +15. Thunder damage +15% more.', fx: { thunderDmg: 0.15, stormDmg: 0.3, skills: { axe: 15 } } },
  { key: 'mokosh', god: 'Mokosh', land: 'Slavic', domain: 'moist earth, weaving and fate', color: 0xa08a60,
    quest: { title: 'Threads of the Moist Earth', text: 'Everything that grows is a thread I spin. Gather six plants from the earth and I will weave them into your fate.', kind: 'use', action: 'harvest', n: 6 },
    blessing: 'Alchemy +15 and maximum health +25. Earth damage +25% (all Earth: base, wood and metal).', fx: { earthDmg: 0.25, skills: { alchemy: 15 }, health: 25 } },
  { key: 'dazhbog', god: 'Dazhbog', land: 'Slavic', domain: 'the giving sun', color: 0xffd040,
    quest: { title: 'Night\u2019s End', text: 'The blood-drinking dead hate my light. Destroy three of them: upyr, moroi, strigoi, pricolici or vukodlak.', kind: 'kill', types: ['upyr', 'moroi', 'strigoi', 'pricolici', 'vukodlak'], n: 3 },
    blessing: 'Your weapons and spells deal +30% damage to the undead, and traders give 10% better prices. Sun damage +30%.', fx: { sunDmg: 0.3, undead: 0.3, prices: 0.1 } },
  { key: 'huitzilopochtli', god: 'Huitzilopochtli', land: 'Aztec', domain: 'the sun and war', color: 0x40a0ff,
    quest: { title: 'Against the Star-Demons', text: 'Every dawn I drive the star-demons from the sky. Slay three of their kind in the jungle: tzitzimitl, the Obsidian Butterfly or the cihuateteo.', kind: 'kill', types: ['tzitzimitl', 'itzpapalotl', 'cihuateteo'], n: 3 },
    blessing: 'All melee damage +15% and stamina +30. Sun damage +20%.', fx: { sunDmg: 0.2, melee: 0.15, stamina: 30 } },
  { key: 'tlaloc', god: 'Tlaloc', land: 'Aztec', domain: 'rain, storms and the waters', color: 0x60c0d0,
    quest: { title: 'The Drowner\u2019s Hand', text: 'The ahuizotl drowns my fishermen in its hand-tipped tail. Kill two of them in the jungle waters.', kind: 'kill', types: ['ahuizotl'], n: 2 },
    blessing: 'Lightning hurts you 40% less, frost 30% less, and Elemental +10. Water damage +40%.', fx: { waterDmg: 0.4, shockRes: 0.4, frostRes: 0.3, skills: { elem: 10 } } },
  { key: 'itzamna', god: 'Itzamna', land: 'Maya', domain: 'writing, healing and the sky', color: 0xc0e0a0,
    quest: { title: 'The House of Bats', text: 'The lords of the underworld send their death-bats to the living. Kill two of Camazotz\u2019s kind.', kind: 'kill', types: ['camazotz', 'zotz', 'kisin'], n: 2 },
    blessing: 'Magicka +25, healing spells +20% and Mysticism +10. Moon damage +20%.', fx: { moonDmg: 0.2, magicka: 25, heal: 0.2, skills: { myst: 10 } } },
  { key: 'marduk', god: 'Marduk', land: 'Babylonian', domain: 'the city, kingship and the slaying of chaos', color: 0xd0a040,
    quest: { title: 'Spawn of the Chaos-Sea', text: 'I split the chaos-mother in two and built the world from her. Her serpent-dragons still crawl the desert. Slay two.', kind: 'kill', types: ['mushussu', 'ushumgallu', 'bashmu', 'mushmahhu', 'umudabrutu'], n: 2 },
    blessing: 'One-Handed +15 and all weapon damage +10%. Wind damage +25%.', fx: { windDmg: 0.25, skills: { blade: 15 }, dmgAll: 0.1 } },
  { key: 'enki', god: 'Enki', land: 'Sumerian', domain: 'the sweet waters, craft and magic', color: 0x60b0e0,
    quest: { title: 'Words of Power', text: 'I gave the arts of civilisation to people. Show me you can use them: carve three runes.', kind: 'use', action: 'rune', n: 3 },
    blessing: 'Enchanting +15 and Runecraft +15. Water damage +30%.', fx: { waterDmg: 0.3, skills: { enchant: 15, rune: 15 } } },
  { key: 'mars', god: 'Mars', land: 'Roman', domain: 'war and the defence of the fields', color: 0xc04030,
    quest: { title: 'The Thief of the Aventine', text: 'The fire-breathing giant Cacus stole cattle and hid them in his cave. Kill him where he lairs in the Greyfen.', kind: 'kill', types: ['cacus'], n: 1 },
    blessing: 'Melee damage +10%, maximum health +20 and Heavy Armor +10.', fx: { melee: 0.1, health: 20, skills: { heavy: 10 } } },
  { key: 'fortuna', god: 'Fortuna', land: 'Roman', domain: 'luck and the turning wheel', color: 0xf0e0a0,
    quest: { title: 'The Turning Wheel', text: 'Fortune favours the bold. Lift three purses without being caught.', kind: 'use', action: 'pick', n: 3 },
    blessing: 'Luck +15 and critical hit chance +5%.', fx: { attrs: { lck: 15 }, crit: 0.05 } },
  { key: 'janus', god: 'Janus', land: 'Roman', domain: 'doors, gates and beginnings', color: 0xb0b0c0,
    quest: { title: 'Close the Gates of the Dead', text: 'At the Lemuria the restless dead slip through my doors. Send three lemures or larvae back.', kind: 'kill', types: ['lemure', 'larva'], n: 3 },
    blessing: 'Thievery +15 and Restoration +10.', fx: { skills: { lock: 15, resto: 10 } } },
  { key: 'amaterasu', god: 'Amaterasu', land: 'Japanese', domain: 'the sun and the imperial mirror', color: 0xffe080,
    quest: { title: 'Light from the Cave', text: 'When I hid in the cave, ghosts filled the dark. Banish three of them: onryo, gaki, onibi or the fire-cat kasha.', kind: 'kill', types: ['onryo', 'gaki', 'onibi', 'kasha'], n: 3 },
    blessing: 'Fire damage +30% (all Fire: base, flame and magma spells, enchantments and gems) and you deal 25% more damage to spirits. Sun damage +30%.', fx: { sunDmg: 0.3, fireDmg: 0.3, spiritDmg: 0.25 } },
  { key: 'susanoo', god: 'Susanoo', land: 'Japanese', domain: 'storms, the sea and the sword', color: 0x5070b0,
    quest: { title: 'The Eight-Headed Serpent', text: 'I made Orochi drunk and cut it to pieces. Slay Orochi, or the giant centipede that kin to it, in the eastern mountains.', kind: 'kill', types: ['orochi', 'omukade'], n: 1 },
    blessing: 'One-Handed +15 and lightning damage +25% (all Lightning: base, thunder and wind spells, enchantments and gems). Water damage +20%.', fx: { waterDmg: 0.2, skills: { blade: 15 }, stormDmg: 0.25 } },
  { key: 'inari', god: 'Inari', land: 'Japanese', domain: 'rice, foxes and prosperity', color: 0xff7040,
    quest: { title: 'The Rice Offering', text: 'My foxes carry offerings from the fields. Gather five plants and leave the field richer than you found it.', kind: 'use', action: 'harvest', n: 5 },
    blessing: 'Speech +15, Illusion +10 and 15% better prices. Wood damage +20%.', fx: { woodDmg: 0.2, skills: { speech: 15, illusion: 10 }, prices: 0.15 } },
  { key: 'guandi', god: 'Guan Di', land: 'Chinese', domain: 'loyalty, war and the guandao', color: 0xc03020,
    quest: { title: 'The Oath of the Peach Garden', text: 'A sworn brother does not let demons rob the roads. Kill three yaoguai, chimei or yecha in the eastern mountains.', kind: 'kill', types: ['yaoguai', 'chimei', 'yecha', 'shanxiao'], n: 3 },
    blessing: 'Two-Handed +15 and blocking stops 10% more damage. Metal damage +20%.', fx: { metalDmg: 0.2, skills: { axe: 15 }, block: 0.1 } },
  { key: 'zhongkui', god: 'Zhong Kui', land: 'Chinese', domain: 'the queller of ghosts and demons', color: 0x6a2a8a,
    quest: { title: 'The Demon Queller', text: 'I hunt the ghosts that prey on the living. Lay three to rest: gui, hanged ghosts, water ghosts or hopping corpses.', kind: 'kill', types: ['gui', 'hangingghost', 'shuigui', 'jiangshi'], n: 3 },
    blessing: 'You deal 30% more damage to spirits and 20% more to the undead. Light damage +20% (all Light: base, sun and moon).', fx: { lightDmg: 0.2, spiritDmg: 0.3, undead: 0.2 } },
  { key: 'shennong', god: 'Shennong', land: 'Chinese', domain: 'farming and the hundred herbs', color: 0x80c040,
    quest: { title: 'Tasting the Hundred Herbs', text: 'I tasted every herb to learn which heals and which kills. Gather six of them.', kind: 'use', action: 'harvest', n: 6 },
    blessing: 'Alchemy +20 and poison cannot take hold of you. Wood damage +25%.', fx: { woodDmg: 0.25, skills: { alchemy: 20 }, poisonRes: 1 } },
  { key: 'indra', god: 'Indra', land: 'Vedic', domain: 'thunder, rain and the vajra', color: 0x80a0ff,
    quest: { title: 'Vritra\u2019s Coils', text: 'With my thunderbolt I split the serpent who swallowed the waters. Slay two of the serpents of the naga lands: Vritra, the makara or the nagini.', kind: 'kill', types: ['vritra', 'makara', 'nagini'], n: 2 },
    blessing: 'Lightning damage +30% (all Lightning: base, thunder and wind spells, enchantments and gems) and Two-Handed +15.', fx: { stormDmg: 0.3, skills: { axe: 15 } } },
  { key: 'durga', god: 'Durga', land: 'Hindu', domain: 'the invincible warrior goddess', color: 0xff5050,
    quest: { title: 'The Buffalo Demon', text: 'I rode my lion against the buffalo-demon no man could kill. Slay two of the demon host: Mahisha, a daitya, an asura or a rakshasa.', kind: 'kill', types: ['mahisha', 'daitya', 'asura', 'rakshasa'], n: 2 },
    blessing: 'Melee damage +15%, One-Handed +10 and Block +10. Metal damage +15%.', fx: { metalDmg: 0.15, melee: 0.15, skills: { blade: 10, block: 10 } } },
  { key: 'saraswati', god: 'Saraswati', land: 'Hindu', domain: 'knowledge, speech and music', color: 0xf0f0ff,
    quest: { title: 'The Flowing Word', text: 'Knowledge flows like my river. Win two arguments with words alone.', kind: 'use', action: 'persuade', n: 2 },
    blessing: 'Every skill improves 10% faster, Speech +10 and Enchanting +10.', fx: { learn: 0.1, skills: { speech: 10, enchant: 10 } } },
  { key: 'mithra', god: 'Mithra', land: 'Persian', domain: 'oaths, light and the covenant', color: 0xffc070,
    quest: { title: 'The Oath-Keeper', text: 'Demons break every covenant. Slay three of them in the desert: divs, Aeshma\u2019s kind, pairika or shaytan.', kind: 'kill', types: ['div', 'aeshma', 'pairika', 'shaytan', 'bakhtak'], n: 3 },
    blessing: 'Blocking stops 10% more damage and Wards are 30% stronger. Light damage +30% (all Light: base, sun and moon).', fx: { lightDmg: 0.3, block: 0.1, ward: 0.3 } },
  { key: 'anahita', god: 'Anahita', land: 'Persian', domain: 'the waters, healing and fertility', color: 0x80d0ff,
    quest: { title: 'The Pure Waters', text: 'Every spring is mine. Gather five plants from the riverbanks and fields.', kind: 'use', action: 'harvest', n: 5 },
    blessing: 'Healing spells +30%, frost hurts you 30% less and you slowly regenerate health. Frost damage +25% (all Frost: base, ice and water).', fx: { frostDmg: 0.25, heal: 0.3, frostRes: 0.3, regen: 1 } },
  { key: 'verethragna', god: 'Verethragna', land: 'Persian', domain: 'victory over evil', color: 0xe0a030,
    quest: { title: 'Victory Over the Dragon', text: 'I am the striking-down of resistance. Slay one of the great foes of the desert: Azhi Dahaka, the White Div or the Akvan Div.', kind: 'kill', types: ['azhidahaka', 'whitediv', 'akvandiv'], n: 1 },
    blessing: 'Critical hit chance +8% and melee damage +10%. Earth damage +20% (all Earth: base, wood and metal).', fx: { earthDmg: 0.2, crit: 0.08, melee: 0.1 } },
];

// ---------- character model ----------
export function newCharacter(race, primaries, armor, extra = {}) {
  const c = { race, primaries: [...primaries], armor, bg: extra.bg, star: extra.star, look: extra.look, name: extra.name, skills: {}, sxp: {}, attrs: {}, lvl: 1, lvlPts: 0, blessings: [], skV2: 1, skV3: 1, skV4: 1 };
  for (const [k] of SKILLS) { c.skills[k] = primaries.includes(k) ? 25 : 5; c.sxp[k] = 0; }
  for (const [k] of ATTRS) c.attrs[k] = 40;
  const rb = RACE_BONUS[race];
  for (const [k, v] of Object.entries(rb.skills)) c.skills[sk(k)] += v;
  for (const [k, v] of Object.entries(rb.attrs)) c.attrs[k] += v;
  const bg = BACKGROUNDS[extra.bg]; if (bg) { for (const [k, v] of Object.entries(bg.attrs)) c.attrs[k] += v; for (const [k, v] of Object.entries(bg.skills || {})) c.skills[sk(k)] += v; }
  return c;
}
export const skillNeed = v => 3 + v * 0.22;   // uses needed for the next point
// Train a skill; returns number of points gained. Primary skill-ups count fully toward the next level, others a quarter.
export function train(c, key, uses, onUp, learn = 0) {
  if (!c) return 0; key = sk(key); c.skills[key] ??= 5; c.sxp[key] ??= 0;
  const prim = c.primaries.includes(key);
  c.sxp[key] += uses * (prim ? 1.25 : 1) * (1 + learn);
  let n = 0, need;
  while (c.skills[key] < 100 && c.sxp[key] >= (need = skillNeed(c.skills[key]))) {
    c.sxp[key] -= need; c.skills[key]++; n++; c.lvlPts += prim ? 1 : 0.25; onUp?.(key, c.skills[key], prim);
  }
  return n;
}
export const MAX_LEVEL = 100;
export const canLevel = c => c && c.lvl < MAX_LEVEL && c.lvlPts >= lvlNeed(c.lvl);
export function levelUp(c, alloc) {
  c.lvlPts -= lvlNeed(c.lvl); c.lvl++;
  for (const [k, v] of Object.entries(alloc)) c.attrs[k] = Math.min(100, c.attrs[k] + v);
}
export function blessFx(c, key) { let s = 0; for (const g of GODS) if (c.blessings.includes(g.key) && g.fx[key]) s += g.fx[key]; return s; }
export function skillVal(c, k) { k = sk(k); let v = c.skills[k] ?? 5; for (const g of GODS) if (c.blessings.includes(g.key)) v += viaAlias(g.fx.skills, k); return Math.min(125, v); }
export function attrVal(c, k) { let v = c.attrs[k]; for (const g of GODS) if (c.blessings.includes(g.key)) v += g.fx.attrs?.[k] ?? 0; return v; }

// ---------- Skill milestones ----------
// At 25, 50, 75 and 100 in a skill you earn its perks: abilities, bonuses to loot, and new spells (spells list their own req).
// fx keys are read in game.js through pk(): dmg_<skill>, pow_<skill>, cost_<skill>, health, magicka, stamina, regen, mregenMult, sregen,
// crit, speed, armorPct, block, lootLuck, gold, trophies, herbs, prices, lock, pick, speech, sneak, sneakDmg, jump, run, dodgeCost, potion, ench, xpKill.
export const PERK_AT = [25, 50, 75, 100];
export const PERKS = {
  blade: [['Steady Grip', 'One-handed weapons deal 10% more damage.', { dmg_blade: 0.1 }], ['Duellist', 'One-handed weapons deal 15% more damage; +3% crit.', { dmg_blade: 0.15, crit: 0.03 }], ['Weapon Master', 'One-handed weapons deal 20% more damage.', { dmg_blade: 0.2 }], ['Hero of the Single Hand', 'One-handed weapons deal 25% more damage; +25 stamina.', { dmg_blade: 0.25, stamina: 25 }]],
  blunt: [['Ambidextrous', 'Dual-wielded attacks are 5% faster.', { dualSpeed: 0.05 }], ['Twin Fangs', 'Off-hand hits deal 10% more damage (up to full strength).', { offDmg: 0.1 }], ['Whirlwind', 'Dual-wielded attacks are another 8% faster.', { dualSpeed: 0.08 }], ['Storm of Steel', 'Both hands hit for 125%; dual attacks another 5% faster.', { dualSpeed: 0.05 }]],
  axe: [['Heavy Swing', 'Two-handed weapons deal 10% more damage.', { dmg_axe: 0.1 }], ['Sweeping Blows', 'Two-handed weapons deal 15% more damage.', { dmg_axe: 0.15 }], ['Earthshaker', 'Two-handed weapons deal 20% more damage; +5% crit.', { dmg_axe: 0.2, crit: 0.05 }], ['Titan\'s Grip', 'Two-handed weapons deal 25% more damage; +25 health.', { dmg_axe: 0.25, health: 25 }]],
  polearm: [['Prospector', 'Veins give an extra ore 25% of the time.', { oreX: 0.25 }], ['Gem Eye', 'Gems turn up 50% more often when you mine.', { gemX: 0.5 }], ['Deep Seams', 'Another 35% chance of an extra ore; plain rocks hide finds more often.', { oreX: 0.35, rockX: 0.08 }], ['Heart of the Mountain', 'Gems turn up twice as often; +25 stamina.', { gemX: 0.5, stamina: 25 }]],
  archery: [['Steady Aim', 'Bows deal 10% more damage.', { dmg_archery: 0.1 }], ['Eagle Eye', 'Bows deal 15% more damage; +3% crit.', { dmg_archery: 0.15, crit: 0.03 }], ['Hunter\'s Draw', 'Bows deal 20% more damage; beasts drop 20% more trophies.', { dmg_archery: 0.2, trophies: 0.2 }], ['Far-Shooter', 'Bows deal 25% more damage; +5% crit.', { dmg_archery: 0.25, crit: 0.05 }]],
  block: [['Shield Wall', 'Blocking stops 5% more damage.', { block: 0.05 }], ['Iron Guard', 'Blocking stops 8% more damage; +20 stamina.', { block: 0.08, stamina: 20 }], ['Bulwark', 'Blocking stops 10% more damage; +5% armor.', { block: 0.1, armorPct: 0.05 }], ['Unbreakable', 'Blocking stops 12% more damage; +30 health.', { block: 0.12, health: 30 }]],
  heavy: [['Plate Wearer', '+5% armor.', { armorPct: 0.05 }], ['Juggernaut', '+10% armor; +15 health.', { armorPct: 0.1, health: 15 }], ['Fortress', '+15% armor.', { armorPct: 0.15 }], ['Walking Castle', '+20% armor; +40 health.', { armorPct: 0.2, health: 40 }]],
  brawl: [['Hard Knuckles', 'Fists deal 15% more damage.', { dmg_brawl: 0.15 }], ['Pit Fighter', 'Fists deal 25% more damage; +20 health.', { dmg_brawl: 0.25, health: 20 }], ['Iron Fist', 'Fists deal 35% more damage.', { dmg_brawl: 0.35 }], ['Hands of Heracles', 'Fists deal 50% more damage; +5% crit.', { dmg_brawl: 0.5, crit: 0.05 }]],
  athletics: [['Light Feet', 'Stamina returns 15% faster, you jump higher and dodge rolls cost 15% less.', { sregen: 0.15, jump: 0.6, dodgeCost: 0.15 }], ['Second Wind', '+40 stamina, +2% crit; dodge rolls cost another 20% less.', { stamina: 40, crit: 0.02, dodgeCost: 0.2 }], ['Spring-Heeled', 'Sprint faster, walk 3% faster, jump much higher; dodge rolls cost another 20% less.', { run: 0.08, speed: 0.03, jump: 1.2, dodgeCost: 0.2 }], ['Pheidippides', 'Stamina returns 55% faster; +30 stamina; move 5% faster.', { sregen: 0.55, stamina: 30, speed: 0.05 }]],
  smithing: [['Scrapper', 'Corpses and chests give a little better loot (+5 luck for loot).', { lootLuck: 5 }], ['Edge-Keeper', 'Every weapon you hold deals 5% more damage.', { dmgAll: 0.05 }], ['Armorer', '+8% armor.', { armorPct: 0.08 }], ['Hephaestus\'s Heir', 'Every weapon deals 8% more damage; +10 luck for loot.', { dmgAll: 0.08, lootLuck: 10 }]],
  elem: [['Kindler', 'Elemental spells 10% stronger. Unlocks Flame Wave.', { pow_elem: 0.1 }], ['Stormcaller', 'Elemental spells cost 10% less. Unlocks Ice Storm.', { cost_elem: 0.1 }], ['Archmage of the Elements', 'Elemental spells 20% stronger. Unlocks Thunderhead.', { pow_elem: 0.2 }], ['Living Tempest', 'Elemental spells 30% stronger and cost 15% less.', { pow_elem: 0.3, cost_elem: 0.15 }]],
  blood: [['Thick Blood', '+15 health.', { health: 15 }], ['Hemomancer', 'Blood spells 15% stronger. Unlocks Hemorrhage.', { pow_blood: 0.15 }], ['Vampiric', '+0.5 health per second.', { regen: 0.5 }], ['Blood Sovereign', 'Blood spells 30% stronger; +30 health.', { pow_blood: 0.3, health: 30 }]],
  rune: [['Carver', 'Runes 10% stronger.', { pow_rune: 0.1 }], ['Glyph-Wright', 'Runes cost 15% less.', { cost_rune: 0.15 }], ['Runemaster', 'Runes 25% stronger.', { pow_rune: 0.25 }], ['Odin\'s Eye', 'Runes 35% stronger; +30 magicka.', { pow_rune: 0.35, magicka: 30 }]],
  resto: [['Mender', 'Healing and wards 15% stronger.', { pow_resto: 0.15, pow_ward: 0.15 }], ['Physician', 'Unlocks Greater Heal and Aegis; +0.3 health per second; +5% armor.', { regen: 0.3, armorPct: 0.05 }], ['Asclepian', 'Healing and wards 30% stronger; restoration costs 15% less.', { pow_resto: 0.3, pow_ward: 0.3, cost_resto: 0.15 }], ['Hand of Eir', 'Healing and wards 45% stronger; +30 health and +30 magicka.', { pow_resto: 0.45, pow_ward: 0.45, health: 30, magicka: 30 }]],
  conj: [['Summoner', 'Conjured allies and drains 10% stronger.', { pow_conj: 0.1 }], ['Necromancer', 'Conjuration costs 15% less. Unlocks Soul Drain.', { cost_conj: 0.15 }], ['Lord of the Dead', 'Conjuration 25% stronger.', { pow_conj: 0.25 }], ['Psychopomp', 'Conjuration 35% stronger; +30 magicka.', { pow_conj: 0.35, magicka: 30 }]],
  illusion: [['Unsettling', 'Illusion 15% stronger.', { pow_illusion: 0.15 }], ['Dread Lord', 'Illusion costs 20% less. Unlocks Dread.', { cost_illusion: 0.2 }], ['Mind-Thief', 'Illusion 30% stronger; prices 5% better.', { pow_illusion: 0.3, prices: 0.05 }], ['Master of Masks', 'Illusion 45% stronger; Sneak +15.', { pow_illusion: 0.45, sneak: 15 }]],
  myst: [['Seer', 'Magicka returns 15% faster.', { mregenMult: 0.15 }], ['Soul Reader', '+20 magicka; +5 luck for loot. Unlocks Soul Lance.', { magicka: 20, lootLuck: 5 }], ['Far-Sight', 'Magicka returns 30% faster.', { mregenMult: 0.3 }], ['Thrice-Great', 'Every spell costs 10% less; +40 magicka.', { cost_all: 0.1, magicka: 40 }]],
  alchemy: [['Herbalist', '35% chance of an extra herb when you harvest.', { herbs: 0.35 }], ['Apothecary', 'Potions restore 20% more.', { potion: 0.2 }], ['Green Thumb', 'Another 35% chance of an extra herb.', { herbs: 0.35 }], ['Panacea', 'Potions restore 40% more; +20 health.', { potion: 0.4, health: 20 }]],
  enchant: [['Soul Binder', 'Enchantments +3 damage.', { ench: 3 }], ['Soul Harvester', 'Slain foes drop better loot (+5 luck for loot).', { lootLuck: 5 }], ['Arcane Smith', 'Enchantments +6 damage.', { ench: 6 }], ['Weaver of Fates', 'Enchantments +10 damage; +10 luck for loot.', { ench: 10, lootLuck: 10 }]],
  sneak: [['Shadow Step', 'Sneak +10.', { sneak: 10 }], ['Assassin\'s Patience', 'Sneak attacks deal 25% more.', { sneakDmg: 0.25 }], ['Unseen', 'Sneak +15.', { sneak: 15 }], ['Nightwalker', 'Sneak attacks deal 50% more.', { sneakDmg: 0.5 }]],
  light: [['Supple Leather', '+5% armor; move 2% faster.', { armorPct: 0.05, speed: 0.02 }], ['Skirmisher', '+20 stamina.', { stamina: 20 }], ['Windrunner', '+10% armor; move 3% faster.', { armorPct: 0.1, speed: 0.03 }], ['Mercury\'s Grace', '+15% armor; +30 stamina.', { armorPct: 0.15, stamina: 30 }]],
  short: [['Borrowed Face', 'Your disguise counts as 10 points better in perception checks.', { disguise: 10 }], ['Saboteur', 'Sabotage weakens a camp another 10%.', { sabotage: 0.1 }], ['Many Faces', 'Your disguise counts as another 15 points better.', { disguise: 15 }], ['Ghost in the Ranks', 'Bounties you earn are 25% lower; the watch forgets you sooner.', { bountyCut: 0.25 }]],
  lock: [['Light Fingers', 'Locks and pockets 10% easier.', { lock: 10, pick: 10 }], ['Treasure Hunter', 'Chests give better loot (+10 luck for loot); foes carry 15% more gold; fences pay 10% more.', { lootLuck: 10, gold: 0.15, smuggle: 0.1 }], ['Locksmith', 'Locks and pockets 15% easier; prices 5% better.', { lock: 15, pick: 15, prices: 0.05 }], ['Prince of Thieves', 'Chests, corpses and foes hold 25% more gold; +10 luck for loot; fences pay 15% more.', { gold: 0.25, lootLuck: 10, smuggle: 0.15 }]],
  speech: [['Silver Tongue', 'Persuasion 10% easier; prices 4% better.', { speech: 10, prices: 0.04 }], ['Haggler', 'Prices 5% better; foes carry 10% more gold.', { prices: 0.05, gold: 0.1 }], ['Orator', 'Persuasion 15% easier; prices 6% better.', { speech: 15, prices: 0.06 }], ['Voice of Hermes', 'Prices 8% better, persuasion 10% easier; gold found +20%.', { prices: 0.08, speech: 10, gold: 0.2 }]],
  assassin: [['Cutthroat', 'Sneak attacks 25% stronger.', { assDmg: 0.25 }], ['Quiet Work', 'Silent takedowns 10% more likely.', { takedown: 0.1 }], ['Trickster', 'Tricks cost 30% less stamina.', { trickCost: 0.3 }], ['Death from Above', 'Sneak attacks another 50% stronger; takedowns another 10% more likely.', { assDmg: 0.5, takedown: 0.1 }]],
  survival: [['Hardy', '10% more chance to live through a killing blow; poison wears off 30% faster.', { lastStand: 0.1, poisonFast: 0.3 }], ['Weatherworn', '+20 health; falls hurt 25% less.', { health: 20, fallRes: 0.25 }], ['Deathless', 'Another 10% to live through a killing blow, and you get back 25% of your health when you do.', { lastStand: 0.1, lastHeal: 0.25 }], ['Unbroken', '+40 health; health returns 0.5 a second.', { health: 40, regen: 0.5 }]],
  leadership: [['Captain', 'Followers, pets and summons hit 10% harder.', { allyDmg: 0.1 }], ['Warband', 'Followers, pets and summons take 20% less damage; hiring costs 20% less.', { allyHp: 0.2, hireCost: 0.2 }], ['Commander', 'They hit another 15% harder; summons last 25% longer.', { allyDmg: 0.15, summonT: 0.25 }], ['Warlord', 'They hit 25% harder and take 25% less damage.', { allyDmg: 0.25, allyHp: 0.25 }]],
  crafting: [['Thrifty', '15% chance to keep your materials when you forge, craft, brew, enchant or transmute.', { saveMat: 0.15 }], ['Fine Work', 'What you make is 10% stronger.', { craftPow: 0.1 }], ['Master Thrift', 'Another 15% chance to keep your materials.', { saveMat: 0.15 }], ['Masterwork', 'What you make is another 15% stronger.', { craftPow: 0.15 }]],
  transmute: [['Transmuter', 'Transmutation costs 20% less magicka.', { tmCost: 0.2 }], ['Philosopher', 'Ores and supplies change two for one instead of three.', { tmRatio: 1 }], ['Gem Shaper', 'Changing gems costs 30% less magicka.', { tmGem: 0.3 }], ['Great Work', 'Ore can rise two tiers at once; +30 magicka.', { tmTwo: 1, magicka: 30 }]],
  hunt: [['Tracker', 'Beasts give 20% more trophies.', { trophies: 0.2 }], ['Skinner', 'Beasts give another 30% more trophies; +5 luck for loot.', { trophies: 0.3, lootLuck: 5 }], ['Beastslayer', 'Every weapon deals 5% more damage.', { dmgAll: 0.05 }], ['Artemis\'s Chosen', 'Beasts give 50% more trophies; +10 luck for loot.', { trophies: 0.5, lootLuck: 10 }]],
};
export function perksOf(c) { const out = []; if (!c) return out; for (const [k] of SKILLS) (PERKS[k] || []).forEach((p, i) => { if (c.skills[k] >= PERK_AT[i]) out.push({ skill: k, at: PERK_AT[i], name: p[0], text: p[1], fx: p[2] }); }); return out; }
export function perkFx(c, key) { let s = 0; if (!c) return 0; for (const [k] of SKILLS) (PERKS[k] || []).forEach((p, i) => { if (c.skills[k] >= PERK_AT[i] && p[2][key]) s += p[2][key]; }); return s; }
// Level curve: points needed grow with level (10 at level 1, about 20 at 30, about 45 at 99).
export const lvlNeed = lvl => Math.round((10 + Math.max(0, lvl - 1) * 0.36) * 4) / 4;
