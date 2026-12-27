// Towns of the Vale: who lives where, what they sell, what they ask of you, and what they know.

export const TOWNS = {
  harrowmere: { name: 'Harrowmere', x: 0, z: 40, style: 'vale', blurb: 'A Midfolk farming village around an old well. The road north leads to the barrow, the road south to the Pantheon Ring.' },
  ravensholm: { name: 'Ravensholm', x: -195, z: 55, style: 'norse', blurb: 'A Hrimborn hold of longhouses behind a timber wall, under the western hills.' },
  karumsahr: { name: 'Karum Sahr', x: 85, z: -5, style: 'desert', blurb: 'A caravanserai of sun-baked brick where Anubari and Nagari traders meet the eastern road.' },
};

// Places that quests send you to.
export const PLACES = {
  ring: { name: 'the Pantheon Ring', x: 0, z: 118 }, barrow: { name: 'the Barrow of Aurek', x: 40, z: -150 }, lake: { name: 'Mirrorlake', x: 110, z: 120 },
  ruins: { name: 'the eastern ruins', x: 125, z: -60 }, peaks: { name: 'the north-east peaks', x: 125, z: -205 },
};

// at: offset from the town centre. race picks the body. shop names a SHOPS entry; station opens a crafting station.
export const NPCS = [
  // Harrowmere (Elder Maren and Tobin keep their own dialogue in the game code)
  { id: 'trader', town: 'harrowmere', name: 'Sehkat, Anubari trader', race: 'anubari', at: [-9, 8], shop: 'sehkat', greet: 'I buy anything a beast or a barrow gives up, and I sell what keeps you alive.',
    lore: [['The Anubari', 'My people guide the dead down the Underriver. Lately the dead come to us unguided, and in numbers. Someone has stopped weighing hearts below.']] },
  { id: 'smith', town: 'harrowmere', name: 'Brynja, Hrimborn smith', race: 'hrimborn', at: [-10.5, -6.5], shop: 'brynja', station: 'anvil', greet: 'Anvil for metal weapons and plate, workbench for bows, leathers, rings and capes. Better metal needs your level and your Smithing both. Bring me the spoils of great beasts and we make legends.',
    lore: [['Metals of the Vale', 'Iron and steel from the hills. Silver burns the dead, so the barrow-wights hate it. Orichalcum the old island-kings traded in; it sings when struck. Adamant comes only from the bones of the world, the deep roots of the World-Ash. I have held it twice.'], ['Sets of armor', 'Wear helm, chest, greaves and boots of one metal and they move as one. You will feel it. And the old heroes\u2019 harness, the lion hide, the troll plate, those want their brothers beside them.']] },
  { id: 'ilaya', town: 'harrowmere', name: 'Ilaya, Nagari herbalist', race: 'nagari', at: [10, 9], shop: 'ilaya', station: 'cauldron', quests: ['yarrow'], greet: 'Every leaf in the Vale hides four secrets. Taste carefully. Brew more carefully.',
    lore: [['How alchemy works', 'Each ingredient carries four virtues. Taste one and you learn the first of them; skill lets you taste deeper. Two ingredients that share a virtue will lend it to a brew. Share a poison and you have a blade-coat instead.'], ['Where things grow', 'Yarrow, silphium, mugwort and the marigold of the dead in the open meadows. Wolfsbane, fly agaric, rowan and mistletoe under the Greywood. Lotus and lily at the water\u2019s edge. Edelweiss, ginseng, lingzhi and soma up in the high north. Asphodel and mandrake among the graves. And they say the fern flower blooms only in the dark.']] },
  { id: 'osric', town: 'harrowmere', name: 'Osric, keeper of the Ferryman\u2019s Rest', race: 'midfolk', at: [-14, 16], quests: ['letter'], greet: 'Mead, bread and gossip, traveller. The first two cost coin.',
    lore: [['The Ferryman\u2019s Rest', 'Named for Kharos the ferryman. My grandmother swore he drank here once, paid with a coin from under his own tongue, and left before the cock crowed.'], ['The failing sun', 'The days shorten every year, and not with the seasons. The old songs say the sun is a boat, the Sun Barque, rowed through the underworld each night. If the rower is gone, who brings it back?'], ['Rumours', 'A one-eyed giant in the western hills. A lion in the south-west meadows that arrows will not pierce. And Ravensholm has not sent its tithe of furs this winter.']] },
  { id: 'hollis', town: 'harrowmere', name: 'Hollis, farmer', race: 'midfolk', at: [24, -10], quests: ['boars'], greet: 'Mind the furrows.',
    lore: [['The harvest', 'Barley comes up pale and thin. Even the crows look hungry.']] },
  // Ravensholm
  { id: 'jarl', town: 'ravensholm', name: 'Jarl \u00c1svor of Ravensholm', race: 'hrimborn', at: [0, -10], quests: ['troll'], greet: 'Speak, stranger. The hall is warm and my patience is short.',
    lore: [['Ravensholm', 'My grandfather\u2019s grandfather raised this wall from the first frost-giant he killed. We keep the western passes. When the Wild Hunt rides, we bar the doors and sing loud.'], ['The World-Ash', 'Ashveldr\u2019s roots run beneath the Vale. Our seeresses hear it groan at night. A tree that old does not groan for nothing.']] },
  { id: 'hrafna', town: 'ravensholm', name: 'Hrafna the v\u00f6lva', race: 'sidhe', at: [9, 4], shop: 'hrafna', quests: ['mistletoe'], greet: 'I saw you coming three nights ago. You were taller in the vision.',
    lore: [['Seidr', 'Seeing is a craft like any other. Herbs open the eye, songs steady the hand. Freyja taught it first, and Odin begged her to teach him too.'], ['Tehomet', 'Before the gods there was only the Deep-Mother, the salt and sweet waters tangled together. The young gods cut her apart and built the world from her body. She is not dead. She is dreaming. Your crown remembers her.']] },
  { id: 'ulfrun', town: 'ravensholm', name: 'Ulfrun the skald', race: 'midfolk', at: [-8, 6], quests: ['verses'], greet: 'A new face! A new verse, perhaps.',
    lore: [['The Wild Hunt', 'Storm-riders with antlered helms, hounds of smoke. Some say the Hunt is led by a one-eyed god; some say by a drowned king. All agree you should not answer if they call your name.'], ['Old heroes', 'Sigurd who tasted dragon blood, Herakles in his lion skin, Gilgamesh who sought the plant of life. Smiths still name their best work for them. Look for those names on rings and blades.']] },
  { id: 'eyvind', town: 'ravensholm', name: 'Eyvind, hunter and fletcher', race: 'kitsunari', at: [12, -8], shop: 'eyvind', quests: ['pelts'], greet: 'Quiet feet, sharp arrows. That is all hunting is.',
    lore: [['Tracking', 'Fenwolves run in packs and flee when bloodied. Boars charge. Harpies come from above. Kill clean, then take the hide yourself; a trader pays less for a ragged pelt.']] },
  { id: 'sigrid', town: 'ravensholm', name: 'Sigrid Hammer-Hand, smith', race: 'hrimborn', at: [-12, -6], shop: 'sigrid', station: 'anvil', greet: 'Axes are honest. Swords are for people who talk a lot.',
    lore: [['Troll-hide', 'Bring me a troll\u2019s heart and I will show you plate that heals its own dents. Wear the whole of it and you will heal with it.']] },
  // Karum Sahr
  { id: 'ninsar', town: 'karumsahr', name: 'Ninsar, caravan master', race: 'anubari', at: [6, 8], shop: 'ninsar', quests: ['harpies'], greet: 'Every road is a river of coin. Mine has harpies in it.',
    lore: [['Karum Sahr', '\u201cKarum\u201d is the old word for a merchants\u2019 quay. Tin from the west, lapis from the east, and now and then a jar that should not be opened.'], ['Sahrun Reach', 'Beyond the eastern hills the desert begins, and the dock where the Sun Barque berths each dawn. It is empty now. The sun still rises, but nobody is rowing it.']] },
  { id: 'meret', town: 'karumsahr', name: 'Meret, apothecary', race: 'nagari', at: [-8, 7], shop: 'meret', station: 'cauldron', quests: ['lotus'], greet: 'Lotus for the mind, lingzhi for the long life, moly for the cursed. What ails you?',
    lore: [['The blue lotus', 'Each morning the sun was born from a lotus on the first waters. We still float them in the temple pools. Brewed right, they quicken magicka and hide you in shadow.'], ['Peaches of immortality', 'A peach tree grows by the Pantheon Ring, from a stone dropped by the Queen Mother of the West. One bite will not make you immortal. It will make you very healthy.']] },
  { id: 'ishme', town: 'karumsahr', name: 'Ishme, scribe of tablets', race: 'midfolk', at: [-4, -9], quests: ['tablet'], greet: 'Mind the clay. It remembers fingerprints for four thousand years.',
    lore: [['The Deluge', 'Every land tells it: the gods grew tired of the noise of mortals and sent the flood. One family built a boat. The tablet that tells it truest was lost in the eastern ruins when the gorgons came.'], ['Aurenth', 'The world is the body of the Deep-Mother: her ribs the mountains, her blood the rivers, her skull the dome of the sky. Gods from every land came to sit on her bones. That is why their shrines stand side by side at the Ring.']] },
  { id: 'tahir', town: 'karumsahr', name: 'Tahir, armorer and jeweller', race: 'kitsunari', at: [10, -6], shop: 'tahir', station: 'enchant', greet: 'Scale for the quick, plate for the stubborn, rings for the vain. I am a little of all three.',
    lore: [['The jinn', 'Made of smokeless fire, older than mortals. A brass ifrit bound for an Age burns in the far south. Its heart, they say, can be set in a ring that commands fire.']] },
];
export const npcName = id => (id === 'maren' ? 'Elder Maren' : NPCS.find(n => n.id === id)?.name.split(',')[0] ?? id);

// sells: pots, ingots, goods, ingredients, weapons, heavy, light, jewels. plants limits ingredients.
export const SHOPS = {
  sehkat: { title: 'Sehkat\u2019s wares', blurb: 'General goods.', sells: ['pots', 'goods', 'ingots'] },
  brynja: { title: 'Brynja\u2019s forge', blurb: 'Weapons, plate and ingots.', sells: ['weapons', 'heavy', 'ingots'] },
  ilaya: { title: 'Ilaya\u2019s herbs', blurb: 'Meadow and forest herbs, tinctures.', sells: ['pots', 'ingredients'], plants: ['yarrow', 'silphium', 'mugwort', 'marigold', 'wolfsbane', 'flyagaric', 'rowan', 'belladonna'] },
  hrafna: { title: 'The v\u00f6lva\u2019s stores', blurb: 'Herbs of the forest and the heights, and charms.', sells: ['ingredients', 'jewels'], plants: ['mistletoe', 'flyagaric', 'rowan', 'edelweiss', 'ginseng', 'wolfsbane', 'fernflower'] },
  eyvind: { title: 'Eyvind\u2019s bows and leathers', blurb: 'Bows, light armor and pelts.', sells: ['light', 'goods'], bases: ['bow', 'dagger'] },
  sigrid: { title: 'Sigrid\u2019s smithy', blurb: 'Axes, spears and heavy plate.', sells: ['weapons', 'heavy', 'ingots'], bases: ['axe', 'spear', 'mace'] },
  ninsar: { title: 'The caravan market', blurb: 'Goods from every road, and the odd jewel.', sells: ['pots', 'goods', 'ingots', 'jewels'] },
  meret: { title: 'Meret\u2019s apothecary', blurb: 'Rare reagents from river, temple and tomb.', sells: ['pots', 'ingredients'], plants: ['bluelotus', 'waterlily', 'lingzhi', 'soma', 'asphodel', 'mandrake', 'moly', 'peach'] },
  tahir: { title: 'Tahir\u2019s armory', blurb: 'Armor of both weights, rings, amulets and capes.', sells: ['light', 'heavy', 'jewels'] },
};

// kind: kill (target, n), bring (need), deliver (to), visit (places), fetch (place, item).
// reward: gold, pots, mats, train [skill, uses], gear (random piece of your level, better rank), learn [ingredients].
export const QUESTS = [
  { id: 'boars', giver: 'hollis', title: 'Boars in the Barley', kind: 'kill', target: 'boar', n: 4, text: 'Boars from the thickets east of the village are tearing up Hollis\u2019s fields. Kill four.', done: 'Four! My barley thanks you, and so do I. Take this, it was my father\u2019s.', reward: { gold: 90, gear: 1 } },
  { id: 'yarrow', giver: 'ilaya', title: 'Yarrow for the Wounded', kind: 'bring', need: { yarrow: 5 }, text: 'Ilaya needs five yarrow, the white meadow flower, for poultices. It grows in the open fields.', done: 'Achilles\u2019 herb, fresh and whole. Let me show you a few things about brewing in return.', reward: { gold: 60, pots: { hp: 2 }, train: ['alchemy', 12], learn: ['yarrow', 'mugwort'] } },
  { id: 'letter', giver: 'osric', title: 'The Missing Tithe', kind: 'deliver', to: 'jarl', text: 'Carry Osric\u2019s letter to Jarl \u00c1svor in Ravensholm, far to the west, and ask why the fur tithe has not come.', done: 'A troll sits on the western pass and eats my wagons. That is why. Here is coin for your trouble, and if you want more, kill the beast.', reward: { gold: 120 } },
  { id: 'troll', giver: 'jarl', title: 'The Troll of the Pass', kind: 'kill', target: 'troll', n: 1, text: 'A troll squats in the western hills and eats Ravensholm\u2019s wagons. Fire stops its healing. Kill it.', done: 'The pass is open! Take this axe from my own wall, and my thanks.', reward: { gold: 250, gearOf: ['weapon', 'axe'] }, needLvl: 6 },
  { id: 'mistletoe', giver: 'hrafna', title: 'Mistletoe and Fly Agaric', kind: 'bring', need: { mistletoe: 2, flyagaric: 2 }, text: 'Hrafna wants two sprigs of mistletoe and two fly agaric from the deep Greywood for a seeing.', done: 'Good. Now I will see further, and you will carry this. It was in the vision too.', reward: { gold: 80, jewel: 1, learn: ['mistletoe', 'flyagaric'] } },
  { id: 'verses', giver: 'ulfrun', title: 'Verses of the Vale', kind: 'visit', places: ['ring', 'barrow', 'lake'], text: 'Ulfrun is composing a saga of the Vale and needs someone to stand at the Pantheon Ring, the Barrow of Aurek and Mirrorlake and tell what they saw.', done: 'The ring of gods, the barrow of the king, the lake that shows the other side. Yes! The saga writes itself. Take this, and a skald\u2019s trick or two.', reward: { gold: 100, train: ['speech', 15] } },
  { id: 'pelts', giver: 'eyvind', title: 'Furs for the Winter', kind: 'bring', need: { pelt: 6 }, text: 'Eyvind needs six pelts to make the hold\u2019s winter tithe.', done: 'Six good hides. Here, wear these. Leather I stitched myself.', reward: { gold: 40, gearOf: ['chest', 'light'] } },
  { id: 'harpies', giver: 'ninsar', title: 'Harpies over the Road', kind: 'kill', target: 'harpy', n: 3, text: 'Harpies from Eagle Rocks dive on Ninsar\u2019s caravans. Kill three.', done: 'The sky is quieter. A ring for the road, from my own strongbox.', reward: { gold: 160, jewel: 1 } },
  { id: 'lotus', giver: 'meret', title: 'Lotus of the Dawn', kind: 'bring', need: { bluelotus: 3 }, text: 'Meret needs three blue lotus from the shallows of Mirrorlake for the temple pools.', done: 'Three perfect blooms. Let me teach you what they and their cousins can do.', reward: { gold: 100, learn: ['bluelotus', 'lingzhi', 'moly'], mats: { lingzhi: 2 } } },
  { id: 'tablet', giver: 'ishme', title: 'The Tablet of the Deluge', kind: 'fetch', place: 'ruins', item: 'Tablet of the Deluge', text: 'Ishme believes the truest tablet of the flood story lies in the eastern ruins, among the gorgons. Bring it back.', done: 'You found it! Look, the boat, the birds, the mountain. Every land\u2019s flood, in one hand of clay. Take gold, and these shards; the tablet hummed with them.', reward: { gold: 200, mats: { soul: 3 } } },
];

// Who is a woman among the townsfolk (everyone else is a man unless their entry says gender: 'f').
export const FEMALE_NPCS = new Set(['smith', 'ilaya', 'hrafna', 'ulfrun', 'sigrid', 'ninsar', 'meret', 'highjarl', 'thyra', 'ragna', 'frida', 'mathra', 'ammet', 'dervla', 'ferry', 'kesta', 'kuzunoha', 'hanzo', 'oyuki', 'ankhuret', 'nefret', 'vasuki', 'kadru', 'itzel', 'xochi', 'nuala', 'aine', 'fiadh', 'miller', 'ferrywoman', 'salter', 'cairnwife', 'asgerd', 'sigvor', 'eira', 'morwen', 'tamsin', 'ume', 'iltani', 'khepri', 'sita', 'devika', 'ixchel', 'tozi', 'brigid', 'niamh', 'ysolde', 'ulla', 'pip', 'maren']);
export const npcGender = n => n?.gender ?? (FEMALE_NPCS.has(n?.id) ? 'f' : 'm');
