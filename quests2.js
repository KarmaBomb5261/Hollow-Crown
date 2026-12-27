// The Hollow Crown: the wider book of side quests. Every town has its own people and its own troubles,
// written as one line each: giver | kind | target | title | offer | thanks | options.
// Targets name a kind of place ("camp", "ruin", "lair", "tower", "shrine", "stones") and the quest picks one
// in the giver's own region, so the text can say {p} for its name, {d} for a dungeon, {r} for the region.
import { NPCS, QUESTS, PLACES, TOWNS } from './towns.js';
import { POIS, DUNGEONS } from './content.js';
import { REGIONS, regionKeyAt } from './regions.js';

// ---------- new people ----------
const ADD = [
  // Jarnvik
  ['asgerd', 'jarnvik', 'Asgerd Ash-Arm, shield-maiden', 'hrimborn', 'If you are looking for a fight, I know three. If you are looking for a drink, ask Ragna.'],
  ['torvald', 'jarnvik', 'Torvald, harbourmaster of Jarnvik', 'midfolk', 'Every ship in this bay pays me, and every ship in this bay complains.'],
  ['kolbein', 'jarnvik', 'Kolbein the fur-trader', 'volkari', 'Wolf, fox, bear. I buy all of them. Some of them I even buy dead.'],
  // Kaldheim
  ['sigvor', 'kaldheim', 'Sigvor, ice-road warden', 'hrimborn', 'The ice road kills one traveller a week. Help me make it fewer.'],
  ['hallgrim', 'kaldheim', 'Hallgrim the old skald', 'midfolk', 'I have outlived three kings and two wives. Sit; I have a story about each.'],
  ['eira', 'kaldheim', 'Eira, keeper of the frost shrine', 'sidhe', 'The mountain listens. Mind what you say near it.'],
  // Brannoc
  ['morwen', 'brannoc', 'Morwen the eel-wife', 'midfolk', 'The fen gives eels and takes children. I keep a count of both.'],
  ['radomir', 'brannoc', 'Radomir, bog-priest of the old gods', 'volkari', 'Leave bread at the water\u2019s edge, stranger. Something is always hungry here.'],
  ['tamsin', 'brannoc', 'Tamsin, lamplighter', 'theronai', 'I light the causeway lamps every dusk. Some nights, something blows them out.'],
  // Kitsugawa
  ['ume', 'kitsugawa', 'Ume, keeper of the shrine of the fox god', 'kitsunari', 'Ring the bell twice and bow once. The god is particular.'],
  ['jinhai', 'kitsugawa', 'Jinhai, Longwei scholar of the Jade Court', 'longwei', 'I came to copy one scroll. I have stayed eleven years.'],
  ['kenta', 'kitsugawa', 'Kenta the ronin', 'midfolk', 'My lord is dead and my sword is for hire. Do not tell the daimyo I said so.'],
  // Sahrun
  ['iltani', 'sahrun', 'Iltani, Lamassi tablet-keeper', 'lamassi', 'Every contract since the first flood is in my cellar. Mind the steps.'],
  ['rashid', 'sahrun', 'Rashid of the smokeless lamp', 'djinnari', 'Three wishes? No. One job, fairly paid. I am a modern djinn.'],
  ['khepri', 'sahrun', 'Khepri, embalmer', 'anubari', 'The dead come to me in pieces. I send them on whole.'],
  // Bhogavati
  ['sita', 'bhogavati', 'Sita, pearl-diver', 'nagari', 'I can hold my breath for a song and a half. The rusalki can hold theirs forever.'],
  ['bao', 'bhogavati', 'Bao, junk-captain from the Jade Court', 'longwei', 'My ship is the fastest on the coast. My crew is the laziest.'],
  ['devika', 'bhogavati', 'Devika, temple dancer', 'nagari', 'Every step of the dance is a prayer. Some of them are complaints.'],
  // Tollan
  ['cipac', 'tollan', 'Cipac, ball-court champion', 'itzari', 'Hips, not hands. That is the whole secret of the game, and of life.'],
  ['ixchel', 'tollan', 'Ixchel, midwife and healer', 'itzari', 'I bring them into the world. The jungle tries to take them out again.'],
  ['tozi', 'tollan', 'Tozi, feather-worker', 'itzari', 'A green quetzal plume is worth more than gold here. Gold does not shimmer.'],
  // Liathmore
  ['brigid', 'liathmore', 'Brigid the hearth-keeper', 'sidhe', 'The fire in this hall has not gone out in four hundred years. Do not be the one.'],
  ['fergus', 'liathmore', 'Fergus, drover', 'midfolk', 'The fair folk borrow my cattle. They rarely bring them back.'],
  ['niamh', 'liathmore', 'Niamh of the golden harp', 'sidhe', 'A song for your road? It will cost you a story for mine.'],
  // Villages
  ['corin', 'millbrook', 'Corin, Theronai veteran', 'theronai', 'I held a shield line at the Hot Gates of the south. Now I hold a hoe.'],
  ['ysolde', 'ashford', 'Ysolde, ford-warden', 'midfolk', 'Nobody crosses the ford without paying, except the things in the water.'],
  ['nikolai', 'saltmere', 'Nikolai, Volkari net-mender', 'volkari', 'Every net has a hole. The trick is to choose where.'],
  ['ulla', 'whitecairn', 'Ulla, cairn-builder', 'hrimborn', 'One stone for every traveller who did not come home. The cairn is very tall.'],
];
// Find each newcomer a free place around the square: clear of other folk, their workbenches and the town's centrepiece.
for (const [id, town, name, race, greet] of ADD) {
  const T = TOWNS[town], here = NPCS.filter(n => n.town === town), busy = [];
  for (const n of here) { busy.push(n.at); if (n.station) { const a = Math.atan2(-n.at[0], -n.at[1]) + Math.PI / 2; for (const s of [1, -1]) busy.push([n.at[0] + Math.sin(a) * 2.6 * s, n.at[1] + Math.cos(a) * 2.6 * s]); } }
  const R = T.size === 'village' ? 11 : 15; let best = null, bd = -1;
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2, at = [Math.round(Math.cos(a) * R * 10) / 10, Math.round(Math.sin(a) * R * 10) / 10];
    if (T.style === 'eastern' && Math.abs(at[0]) < 6 && at[1] > 8) continue; if (T.style === 'jungle' && at[1] < -12) continue; if (Math.abs(at[0] - 5) < 3 && Math.abs(at[1] - 5) < 3) continue;
    const d = Math.min(...busy.map(b => Math.hypot(b[0] - at[0], b[1] - at[1]))); if (d > bd) { bd = d; best = at; } }
  NPCS.push({ id, town, name, race, at: best, greet, lore: [] });
}

// ---------- the quest book ----------
const BOOK = {
// ===== Hrimmark: Jarnvik =====
jarnvik: { lvl: 4, lines: `
asgerd | kill | bandit 5 | The Road to Jarnvik | Bandits sit on the coast road like gulls on a wreck. Kill five of them in Hrimmark and the fish-carts will roll again. | Five! The fishwives will name a herring after you. A small one.
asgerd | slay | camp|marauder|Skarp Half-Hand | Skarp Half-Hand lost the other half to my axe. He holds {p} now, and he wants the rest of me. Finish what I started. | You brought back the other half of his hand? No. Keep it. Here is your coin.
asgerd | kill | wightarcher 3 | Arrows from the Mounds | Dead archers in the barrow mounds shoot at anyone who walks the ridge. Put three of them back in the ground. | Three. My shield has fewer holes in it already.
asgerd | clear | dungeon | The Shield Under the Hill | My mother\u2019s shield was buried in {d} with a king who was not her husband. Clear the barrow and the shield is yours. | So it was real. Keep the coin, too; the shield stays with the dead.
asgerd | slay | lair|troll|Gulp the Bridge-Eater | A troll called Gulp eats travellers whole at {p}. Asgerd wants him dead before the spring fairs. | He was bigger than the bridge. And you are still here. Good.
torvald | bring | pelt 4, fang 3 | Ropes and Hooks | Torvald needs four pelts for the dock ropes and three fangs for gaff hooks. Hunting is cheaper than buying. | Strong ropes and sharp hooks. The harbour thanks you.
torvald | deliver | thyra|Torvald\u2019s manifest | Cargo for the Oath | A shipment of shields came in for the Shield-Oath. Take the manifest to Thyra before someone \u201closes\u201d it. | Thank you. Tell Torvald I counted twice.
torvald | fetch | camp|a sealed sea-chest | The Drowned Chest | A ship broke on the rocks in autumn and its strongbox washed up near {p}. Wreckers took it. Take it back. | The owner will weep. So will the wreckers.
torvald | kill | barghest 3 | Black Dogs on the Quay | Black dogs with burning eyes have been seen on the quay at night. Barghests. Hunt three of them in Hrimmark. | No more howling under my window. I may finally sleep.
torvald | visit | stones ruin camp | Beacon Watch | Three old beacon sites on the cliffs went dark. Walk to {p}, and the two others, and tell me which still stand. | Only one beacon standing? I will send masons. Take this for your boots.
kolbein | bring | pelt 6 | Winter Furs | Kolbein\u2019s customers in Kaldheim are freezing and paying double. Bring six pelts. | Six good pelts. My customers will be warm and I will be rich.
kolbein | kill | fenwolf 4 | The Grey Pack | A grey pack follows the fur-wagons into Hrimmark. Kill four wolves and the wagons can stop running. | The pack is broken. My drivers can walk again.
kolbein | steal | bersi|Bersi\u2019s tally-stick | The Smith\u2019s Tally | Bersi swears Kolbein owes him for forty nails. Kolbein swears he paid. Lift the smith\u2019s tally-stick so they can count it together. | Forty notches, thirty paid. Hm. Perhaps I owe him a little.
kolbein | slay | lair|fenwolf|Old Silvermuzzle | The oldest wolf in Hrimmark has a silver muzzle and a den at {p}. His pelt would make a king\u2019s cloak. | A king\u2019s cloak, and a king\u2019s fee. Here.
skuli | visit | stones shrine | The Singing Stones | Skuli wants to hear the runes at {p} and the shrine beyond. Stand by them; he says you will know when they sing. | You heard it too. Good. I thought I was going mad.
skuli | bring | bone 4, soul 2 | Rune-Bones | Runes cut into bone hold a word longer. Skuli needs four bones and two soul shards. | These will hold a word for a hundred winters. Perhaps two.
skuli | slay | tower|necromancer|Hela\u2019s Scribe | A necromancer who calls himself Hela\u2019s Scribe is cutting death-runes at {p}. Runes should not be used that way. | His runes are broken. Skuli breathes again.
ragna | bring | mugwort 3, yarrow 2 | The Gruit Ale | The Gull and Anchor\u2019s ale needs mugwort and yarrow. Three and two, and you drink free tonight. | Smell that. That is the smell of a good winter.
ragna | kill | marauder 4 | Unpaid Tabs | Marauders drank the inn dry and rode off without paying. Find four of them in Hrimmark. Ragna is not fussy about which four. | The tab is settled. One way or another.
ragna | deliver | haldor|a cask of Ragna\u2019s best | A Cask for Kaldheim | Haldor Ice-Eye ordered a cask of the good ale, and he will not come down the mountain for it. | Ragna\u2019s best. She remembered. Tell her I said thank you.
highjarl | slay | camp|marauder|Ulf Oath-Seller | Ulf Oath-Seller swore to the Jarl and then sold the oath to raiders. He camps at {p}. The Jarl wants his head. | Oaths cost something in Jarnvik. He paid. You are owed.
highjarl | kill | wildhunt 2 | Riders on the Wind | Riders of the Wild Hunt cross the Jarl\u2019s lands on storm nights. Unhorse two of them and the Jarl will remember your name. | Two riders. The Jarl remembers. So, I fear, does the Hunt.
` },
// ===== Jotunfell: Kaldheim =====
kaldheim: { lvl: 12, lines: `
sigvor | kill | troll 3 | Trolls on the Ice Road | Three trolls have taken toll-stations on the ice road. Fire stops their healing. Kill them. | The road is open. Drink something hot.
sigvor | slay | camp|marauder|Frost-Jaw Bjarke | Bjarke Frost-Jaw robs the salt-sledges from {p}. He wears the furs of the men he killed. | Bring the furs home to the widows. The coin is yours.
sigvor | kill | wight 5 | The Frozen Dead | Men who froze on the passes are walking again. Put five of them down in Jotunfell. | They can sleep now. So can I.
sigvor | clear | dungeon | The Cave of Lost Sledges | Three sledges went into {d} to shelter from a storm and never came out. Find out what is in there. | So that is where they went. Not what I hoped, but now I know.
sigvor | bring | pelt 5, bone 3 | Snow-Shoes for the Wardens | The wardens need snow-shoes: five pelts and three bones. | Light and strong. The wardens will walk on top of the snow, not in it.
sigvor | slay | lair|lindworm|Hvitserk the Pale Coil | A pale lindworm called Hvitserk nests at {p} and swallows whole sledges. | A worm that size, dead. The skalds will lie about it forever.
hallgrim | visit | ruin shrine | The Old Halls | Hallgrim wants to hear if the old giant-halls still stand. Walk to {p} and the shrine nearby. | Still standing. Then my song is still true.
hallgrim | fetch | ruin|the Horn of Hvergelmir | The Skald\u2019s Horn | Hallgrim\u2019s horn was stolen by his own apprentice and hidden at {p}. A skald without a horn is just an old man. | Ahh. Now I can be loud again.
hallgrim | kill | revenant 3 | The Unsung Dead | Three revenants walk the passes because nobody sang their names. Hallgrim will sing them, once they are dead again. | I have their names. Tonight they get their song.
hallgrim | deliver | ulfrun|a verse for Ulfrun | A Verse for Ravensholm | Take Hallgrim\u2019s newest verse to Ulfrun the skald in Ravensholm. He wants her to know who is the better poet. | He rhymed \u201cfrost\u201d with \u201cfrost\u201d. I will write him back.
hallgrim | slay | camp|bandit|Grimkel the Thief of Songs | Grimkel robbed Hallgrim on the road and stole his song-book. He hides at {p}. | My book! Every word of it. Even the bad ones.
eira | bring | edelweiss 3, soma 1 | Flowers for the Mountain | The frost shrine needs three edelweiss and a stalk of soma for the midwinter rite. | The mountain will be quiet this winter. Thank you.
eira | visit | shrine stones | The Listening Places | Eira asks you to stand at {p} and at the old stones beyond, and listen to the mountain. | You heard it breathing. Yes. It does that.
eira | kill | golem 3 | Ice That Walks | Ice has come alive on the high slopes and walks like men. Break three of these frost-golems. | They melt back into the mountain. It will make more. But not today.
eira | slay | shrine|necromancer|The Rime-Witch | A rime-witch has taken {p} and freezes pilgrims into statues. Eira wants her gone. | The statues are thawing. Some of them are even alive.
eira | clear | dungeon | The Frozen Throne | Something wears a crown of ice in {d}. Eira says it is not a king, and must be unmade. | The cold lifts a little. The mountain thanks you.
frida | bring | pelt 8, horn 2 | The Great Coat | A Hrimborn chieftain wants a coat of eight pelts with horn toggles. Frida needs two horns as well. | That is a coat a giant would envy.
frida | kill | fenwolf 2 | The Pelt-Thieves | Wolves keep raiding Frida\u2019s drying racks. Kill two in Jotunfell. | My racks are safe again. Thank you.
orm | bring | orichalcum 2, ember 3 | Frost-Forged | Orm wants to try quenching orichalcum in snow-melt. Bring two orichalcum and three embers. | Hiss! Listen to it. That is a blade that will never break.
orm | kill | cyclops 1 | The One-Eyed Smith | A cyclops has set up a forge in Jotunfell and steals Orm\u2019s ore. Kill it. | Its hammer is mine now. Its forge too.
haldor | kill | wildhunt 2 | The Hunt on the Heights | Wild Hunt riders gallop over Kaldheim\u2019s walls on storm nights. Bring two of them down. | Two riders. Kaldheim will sleep through the next storm.
haldor | kill | lindworm 2 | Wyrm-Hunt | Two young lindworms are nesting too close to the walls. Haldor wants them dead before they grow. | Good. Their mother will be angry. We will deal with that later.
` },
// ===== Greyfen: Brannoc =====
brannoc: { lvl: 5, lines: `
morwen | kill | kelpie 3 | Horses in the Water | Kelpies drag children under the black water. Kill three of them in the Greyfen. | Three less. The children can play on the bank again.
morwen | bring | waterlily 3 | Lilies for the Drowned | Morwen lays a rusalka lily on the water for every drowned child. She needs three more. | Every one has a flower now. Thank you.
morwen | slay | camp|bandit|Old Nettle-Hand | Nettle-Hand runs a gang of eel-thieves out of {p}. Morwen wants him gone. | My eels! Well, someone else\u2019s now. But not his.
morwen | kill | wisp 1 | The Lantern on the Fen | A wisp has been leading eel-fishers into the deep mud. Put it out. | It was pretty. They usually are.
morwen | fetch | ruin|Morwen\u2019s wedding ring | The Ring in the Mud | Morwen dropped her wedding ring when the drowned chased her from {p}. Find it. | Oh. My husband never noticed it was gone. I did.
radomir | kill | revenant 4 | The Restless Barrow | Radomir\u2019s barrow-dead are walking. Four revenants must be laid back down. | Their bread is on the water again. They will stay down.
radomir | bring | bone 3, ecto 2 | Offerings for Veles | Radomir needs three bones and two ectoplasms for the god of the underworld. | Veles is pleased. I think. He is hard to read.
radomir | visit | shrine tower | The Old Gods\u2019 Places | Visit {p} and the old tower beyond, and see whether the old gods\u2019 marks are still on their stones. | Still marked. The old gods have not left.
radomir | slay | tower|strigoi|The Strigoi of the Watch-Tower | A strigoi has made a nest at {p}. Its victims walk back to Brannoc pale and empty. | Burn the heart. Always burn the heart. Here.
radomir | clear | dungeon | What Sleeps in the Mire | Something old wakes in {d}. Radomir fears it. Fear is the right answer. Go anyway. | It sleeps again. Forever, I hope.
tamsin | kill | banshee 2 | Keening at Dusk | Two banshees blow out the causeway lamps with their screaming. Tamsin wants them silenced. | The lamps burn all night now. Thank you.
tamsin | bring | ember 3 | Lamp Oil | The causeway lamps need ember-oil. Bring three embers. | Bright as noon. Well, bright as dusk.
tamsin | deliver | ferry|a lamp for the landing | A Lamp for Old Nettle | Take a new lamp to Old Nettle at the ferry landing. Fog is coming. | A lamp. Kharos will like it. Tell Tamsin thank you.
tamsin | slay | camp|marauder|Black Gerd | Black Gerd smashes the lamps so his men can rob the causeway in the dark. He camps at {p}. | No more darkness on the causeway. Not from him.
mathra | kill | barghest 2 | Dogs at the Door | Black dogs sit at Brannoc\u2019s gate every night. Barghests. Kill two. | They are gone. The night-watch can stop shaking.
mathra | slay | lair|kelpie|The Kelpie of the Causeway | The worst kelpie in the fen lives under {p}. It has taken eleven horses this year. | Eleven horses. I will pay for each one.
mathra | kill | necromancer 2 | Robes in the Reeds | Two necromancers raise the drowned against Brannoc. Find them in the Greyfen. | No new drowned walking. Only the old ones.
dervla | bring | belladonna 2, flyagaric 2 | The Dream Draught | Dervla needs two belladonna and two fly agaric for a draught that lets her talk to the drowned. | Do not drink this. I mean it.
dervla | kill | wight 4 | Bog-Wights | Bog-wights are tearing up Dervla\u2019s herb beds. Kill four in the Greyfen. | My mandrakes are screaming with joy.
cormac | kill | strigoi 2 | The Pale Guests | Two pale guests drank more than ale at the Drowned Bell. Strigoi. Hunt them down. | Garlic on every table now. Just in case.
cormac | fetch | camp|the Drowned Bell | The Bell Itself | The inn\u2019s namesake bell was stolen by bandits and hung at {p} as a joke. Bring it home. | It rings! Drinks for everyone. Not you; you get gold.
ammet | kill | wightarcher 2 | The Dead Watch | Two dead archers watch the roads to Brannoc. The Scale does not like being watched. | Unwatched again. Good.
` },
// ===== Kumohara: Kitsugawa =====
kitsugawa: { lvl: 9, lines: `
ume | kill | nue 3 | The Chimera of Night | The nue cries on the shrine roof every night and the priests are sick from its voice. Kill three nue in Kumohara. | The roof is quiet. The fox god sleeps.
ume | bring | feather 3, silk 2 | Shimenawa | The sacred rope over the shrine gate needs new silk and three white feathers. | The rope is hung. The gate is closed to evil again.
ume | visit | shrine shrine | The Fox Pilgrimage | Every pilgrim walks to two fox shrines in a year. Ume asks you to go: {p}, and the next. | You smell of incense. The fox god knows your face now.
ume | slay | shrine|tengu|The False Priest | A tengu has dressed as a priest at {p} and takes offerings meant for the god. | The offerings are returned. The god is amused.
ume | clear | dungeon | The Hidden Hall | Under {d} lies a hall the fox god sealed. The seal has broken. Go in and close it from the inside. | Sealed again. You came out. Not everyone does.
ume | kill | gashadokuro 2 | The Starving Bones | Giant skeletons made from the starved dead walk the rice-roads at night. Two of them must fall. | Pray for them. They were hungry long before they were bones.
jinhai | visit | stones ruin | The Stars Over Kumohara | Jinhai\u2019s star-maps need checking at {p} and the ruin beyond, where the old astronomers worked. | The stars have moved one hair. I must rewrite everything. Thank you.
jinhai | fetch | ruin|the Jade Abacus | The Jade Abacus | A scholar of the Jade Court left an abacus at {p} a hundred years ago. Jinhai wants to know what it was counting. | Days. It was counting days until something. I wonder what.
jinhai | bring | ginseng 3, peach 1 | Long Life | The Jade Court\u2019s old master is ill. Jinhai needs three ginseng and one peach of immortality. | He will live to see another hundred springs. He will complain about each one.
jinhai | slay | camp|oni|Iron-Club Gozu | Gozu the oni wears the robe of a murdered magistrate and holds {p}. Jinhai wants justice. | Justice in Kumohara. It happens sometimes.
jinhai | deliver | thothmes|a scroll of the Jade Court | Scroll for the Lyceum | Jinhai has copied a scroll the Ibis Lyceum wants. Take it to Magister Thothmes in Sahrun. | The Jade Court\u2019s hand. Beautiful. Please thank him.
jinhai | kill | jorogumo 2 | The Spinners | Spider-women weave nets over the Jade Road. Kill two. | The road is open. The silk I will keep.
kenta | kill | bandit 5 | Ronin\u2019s Work | Bandits pretend to be samurai on the hill roads. Kenta finds that insulting. Kill five in Kumohara. | They will not wear the crest again. Here.
kenta | slay | camp|marauder|Lord Kurogane | Kurogane killed Kenta\u2019s lord and calls himself a lord now. He holds {p}. | It is done. My lord can rest. Take his sword. No, take the coin; the sword is mine.
kenta | kill | oni 2 | Demon-Breaker | Two oni stride down from the mountain every full moon. Kenta wants to fight them, but he is getting old. | Two oni. I will tell the story as if I did it. You do not mind.
kenta | steal | daimyo|the Daimyo\u2019s war-fan | The War-Fan | The daimyo carries Kenta\u2019s old lord\u2019s war-fan. Kenta only wants to hold it one more time. Lift it. | It is lighter than I remember. I will give it back. One day.
hanzo | bring | steel 3, wood 2 | The Folded Blade | Masako needs three steel and two wood for a blade folded a thousand times. | A thousand folds. You can see your future in it.
hanzo | kill | kappa 3 | Kappa at the Whetstone | Kappa steal Masako\u2019s whetstones from the river. Kill three. | They wanted to sharpen their beaks. Not anymore.
oyuki | bring | lingzhi 2, bluelotus 2 | Tea of the Moon | Oyuki brews a tea that tastes of moonlight. Two lingzhi and two blue lotus. | Try it. No? More for me.
oyuki | slay | lair|nue|Raiko\u2019s Bane | A nue as big as a horse sleeps at {p} and screams at the teahouse. | Quiet. Lovely quiet. Your tea is free forever.
daimyo | kill | marauder 4 | The Daimyo\u2019s Peace | Marauders mock the daimyo\u2019s peace on the border roads. Four must die. | The border is quiet. The daimyo is pleased with you.
daimyo | slay | camp|bandit|Shiro the Smiling | Shiro the Smiling robs the tax-carts with a smile and a knife at {p}. The daimyo wants his smile ended. | He is not smiling now. A gift from the armoury.
` },
// ===== Sahrun Reach: Sahrun =====
sahrun: { lvl: 6, lines: `
iltani | fetch | ruin|the Flood Tablet | The Flood Tablet | The oldest tablet in Sahrun tells of the first flood. Robbers took it to {p}. Bring it back unbroken. | Unbroken! The gods are kind. Or you are careful.
iltani | visit | ruin shrine stones | The Ziggurat Roads | Iltani wants to know if the old roads still lead to {p}, a shrine and the stones. Walk them. | All three still there. The old builders built well.
iltani | bring | clay 4 | Wet Clay | Every contract in Sahrun is pressed into clay. Iltani has run out. Bring four clay. | Contracts for a year. Thank you, friend.
iltani | slay | ruin|golem|The Walking Ledger | A clay golem with a ledger carved on its chest walks {p} and kills anyone who owes it money. | The debts are cancelled. Lucky for half of Sahrun.
iltani | deliver | ishme|a copied tablet | Tablets for Karum Sahr | Ishme in Karum Sahr needs a copy of an old boundary tablet. Take it to her. | The boundary! The farmers will stop fighting. Thank Iltani.
iltani | kill | bull 2 | Bulls of Heaven | Two great bulls have come down from the desert hills. In the old tales they were sent by an angry goddess. Kill them. | Whatever goddess sent them will need to try harder.
rashid | kill | ifrit 2 | Cousins of Fire | Two ifrit have broken their bottles and burn the caravan roads. Rashid says they give djinn a bad name. | My cousins are back in their bottles. Thank you.
rashid | bring | ember 4, scale 2 | A New Lamp | Rashid needs four embers and two scales to forge a new lamp to live in. | A palace! A palace for one. Thank you.
rashid | slay | camp|ifrit|Marid the Unbottled | Marid swears no oath and keeps no bargain. He has taken {p}. Rashid wants him bottled, or worse. | He chose worse. Here is your reward.
rashid | steal | sabu|Sabu\u2019s brass lamp | The Merchant\u2019s Lamp | Sabu bought a brass lamp at market. Rashid\u2019s sister lives in it. Lift it, please. | Sister! You owe this person a wish. Well, a reward.
rashid | visit | shrine shrine | The Smokeless Places | Djinn gather at two shrines in the desert. Go to {p} and the next, and leave a coin at each. | They saw you. They liked you. That is rare.
khepri | kill | revenant 4 | Unwrapped | Four of Khepri\u2019s clients walked out of the embalming house. Bring them back. Dead. | Back in their wrappings. Thank you.
khepri | bring | linen 4, venom 1 | The Seven Oils | Khepri needs four linen and one venom to finish the seven oils. | Seven oils, seven days, one very still pharaoh.
khepri | clear | dungeon | The Restless Tomb | A whole tomb has woken in {d}. Khepri wants it put back to sleep. | The tomb is quiet. The dead are grateful, I think.
khepri | slay | camp|revenant|The Walking Vizier | A dead vizier commands robbers at {p}. He thinks he is still in office. | His term is over. Forever.
khepri | kill | lamia 3 | The Child-Takers | Lamiae take children from the edge of the city. Khepri buries the ones they leave. Kill three. | No more small coffins. Thank you.
nefret | bring | iron 4, ember 2 | Sun-Iron | Nefret needs four iron and two embers to forge sun-iron. | It glows. That is a good sign.
nefret | kill | basilisk 2 | The Gaze in the Pit | Two basilisks have taken the ore pits. Do not look at their eyes. | You looked, didn\u2019t you? You are lucky.
hapu | bring | silphium 2, marigold 2 | The Festival Brew | The Festival of Drunkenness needs a special brew. Two silphium and two marigold. | Hathor herself would get tipsy on this.
hapu | kill | hellhound 2 | Hounds at the Brewery | Hellhounds smell the barley and come to the brewery at night. Kill two. | The barley is safe. Beer for all.
sabu | slay | camp|bandit|Khaldun the Weigher | Khaldun the Weigher takes a tax on every caravan at {p}. Sabu takes the taxes. Kill him. | Business is good again. For me.
sabu | kill | harpy 2 | Snatchers in the Sky | Harpies snatch goods off the caravans. Kill two. | Nothing falls from the sky now except sand.
ankhuret | visit | stones shrine | Sun-Watch | The High Lector wants to know if the sun-stones still cast shadows. Go to {p} and the shrine. | They do. Weak, but they do.
thothmes | bring | soul 4, scale 2 | Ink for the Library | The library\u2019s ink needs soul shards and scales. Four and two. | Ink that remembers what it wrote. Lovely.
` },
// ===== Nagaloka: Bhogavati =====
bhogavati: { lvl: 9, lines: `
sita | kill | rusalka 3 | The Divers\u2019 Grief | Three rusalki sing pearl-divers down to the bottom. Kill them. | The divers sing on the way down now. Happier songs.
sita | fetch | ruin|the Black Pearl | The Black Pearl | Sita found a black pearl as big as an egg near {p} and dropped it when a gorgon came. Fetch it. | Not one gorgon? Two? You are braver than me.
sita | bring | scale 3, waterlily 2 | Diving Charms | Sita makes charms of scales and lilies so the sea gives divers back. Three scales and two lilies. | Every diver will wear one. Thank you.
sita | slay | ruin|rusalka|The Pale Bride | The Pale Bride sings at {p} every new moon. Seven divers have married her. | No more weddings. I will tell their mothers.
sita | kill | kelpie 3 | Sea-Horses | Kelpies hunt the shallows. Kill three on the Nagaloka coast. | The shallows are safe. For now.
bao | slay | camp|marauder|Captain Red-Sail | Red-Sail\u2019s pirates hold {p}. Bao wants his cargo back and Red-Sail at the bottom of the sea. | My cargo! My silk, my tea, my lucky cat. Thank you.
bao | kill | marauder 3 | Pirate Season | Pirates raid the coast every monsoon. Kill three marauders on the Nagaloka coast. | My crew can stop hiding below deck.
bao | deliver | daimyo|Bao\u2019s cargo papers | Papers for Kitsugawa | Bao\u2019s cargo papers must reach Lord Tadamori in Kitsugawa before his silk does. | Very well. The silk may land. Thank Bao.
bao | visit | ruin shrine ruin | The Lighthouses | Bao needs to know which lighthouses still burn. Go to {p}, the shrine and the ruin. | Only one burns? I will take the long way round.
bao | bring | silk 3, wood 3 | Sail-Mending | Bao\u2019s sails were torn by harpies. He needs three silk and three wood. | She will fly again. My ship, I mean.
devika | bring | bluelotus 3, peach 1 | The Dance of the Churning | Devika dances the churning of the ocean every year. She needs three lotus and a peach of immortality. | The gods will watch. Thank you.
devika | kill | nue 2 | The Monster on the Temple | Two nue have nested on the temple roof. Their cries ruin every dance. | We can dance again. Will you watch?
devika | slay | shrine|gorgon|The Stone Dancer | A gorgon turned a whole troupe of dancers to stone at {p}. Devika wants her dead. | The statues are still dancing. In stone. But she is dead.
devika | clear | dungeon | The Sunken Stage | The old temple stage sank into {d} a hundred years ago. Something dances there now. | It was dancing. With the dead. Not anymore.
devika | visit | shrine shrine | Offerings on the Shore | Leave offerings at two shore shrines: {p} and the next. | The sea saw you. It will be kind.
vasuki | kill | lamia 3 | The Serpent Rivals | Lamiae pretend to be nagas and steal worship. The Rani wants three dead. | There is only one serpent queen. Me.
vasuki | slay | lair|basilisk|The Crowned Basilisk | A basilisk with a crown of horns nests at {p}. The Rani takes this personally. | Crowns are for queens. Thank you.
mani | bring | scale 4 | Scales for the Temple | The temple roof is tiled with naga scales. Mani needs four more. | The roof gleams. Thank you.
mani | kill | gorgon 2 | Gorgons in the Reef | Two gorgons hide in the reef and turn divers to coral. Kill them. Use a mirror. | Mirrors work! I always said they did.
kadru | slay | lair|kelpie|The Tide-Mare | A great kelpie called the Tide-Mare lives at {p}. Kadru wants its bridle. | The bridle! Now I can ride the tide myself.
kadru | kill | kappa 2 | Kappa on the Ghats | Even here the kappa come. Kill two. | They bowed. You bowed. Then you killed them. Very polite.
arjun | kill | basilisk 2 | The Petrified Path | Two basilisks block the old temple path. Arjun wants it open. | Open, and full of statues. We will move them.
` },
// ===== Quetzal Heights: Tollan =====
tollan: { lvl: 8, lines: `
cipac | kill | goldenlion 3 | The Jaguar Game | Cipac\u2019s team wants jaguar pelts for the champions\u2019 cloaks, but there are only great golden cats here. Kill three. | We will look like gods on the court.
cipac | slay | camp|marauder|Xolo the Cheat | Xolo threw a game and fled to {p} with the wagers. Cipac wants him found. | The wagers are back. The game is fair again.
cipac | bring | horn 2, pelt 3 | A New Ball | The ball-court ball is made of hide and horn. Two horns and three pelts. | Bounce it! See? Perfect.
cipac | visit | ruin ruin | The Old Courts | Cipac wants to play on the old ball-courts at {p} and the next ruin. Go and see if they still stand. | Still standing! The gods will watch us play there.
cipac | kill | griffin 2 | Thieves of the Sky | Griffins snatch balls from the court. Kill two. | Now we can play without looking up.
ixchel | bring | marigold 3, yarrow 3 | Birthing Herbs | Ixchel needs three marigold and three yarrow for the births this season. | Many babies this year. Thank you.
ixchel | kill | jorogumo 2 | The Spider Mothers | Two spider-women steal newborns. Ixchel is afraid. Kill them. | The babies sleep safe. Thank you.
ixchel | slay | lair|hellhound|The Dog of the Dead | A hellhound prowls near {p} and follows the dead home. Ixchel says it has started following the sick. | It is gone. The sick will heal.
ixchel | fetch | shrine|the Moon Jar | The Moon Jar | The moon goddess\u2019s jar was left at {p} after the last ritual. Ixchel needs it for the next. | The moon will be happy. Thank you.
ixchel | deliver | ilaya|Ixchel\u2019s herb list | Herbs for the Vale | Take Ixchel\u2019s list of jungle herbs to Ilaya in Harrowmere. They trade remedies. | Oh, she has marigold to spare. Wonderful.
tozi | bring | feather 5 | Plumes for the Crown | Tozi is making a feather crown for the speaker. Bring five feathers. | Look at it shimmer! Like a feathered serpent.
tozi | kill | harpy 2 | Feathers and Claws | Harpies have the brightest feathers in Quetzal. Kill two and bring Tozi what is left. | Mm. Bright. And smelly. I will wash them.
tozi | slay | tower|griffin|The Gold-Eater | A griffin lines its nest with gold at {p}. Tozi wants the feathers; you can keep the gold. | What gold? Oh. Never mind.
tozi | visit | stones shrine | The Painted Places | Tozi\u2019s grandmother painted the stones at {p} and the shrine nearby. Go and see if the paint holds. | Still bright. She used good paint.
itzel | kill | chimera 1 | The Three-Headed Wind | A chimera nests in the Heights and burns the corn. Kill it. | The corn will grow. The wind is happy.
itzel | clear | dungeon | The Pyramid Below | Beneath {d} is an older pyramid. Something wakes in it. Itzel wants it put to rest. | Asleep again. The feathered serpent thanks you.
itzel | bring | soul 3, feather 3 | The Feather Offering | The Wind Pyramid needs feathers and souls for the festival. Three of each. | The wind will carry these to the sky.
tezca | bring | iron 3, horn 1 | Obsidian Edges | Tezca needs three iron and a horn to set obsidian in a macuahuitl. | Sharp enough to shave the wind.
tezca | kill | golem 3 | Stone That Walks | Stone guardians have walked off the old temples. Break three. | Good stone. I will use it.
xochi | bring | marigold 4 | Petals on the Path | The Day of the Dead is near. Xochi needs four marigolds. | The dead will find their way home. Thank you.
cuauh | slay | camp|bandit|Tlaco Quick-Fingers | A thief called Tlaco robs the ball-court tavern and hides at {p}. Cuauh wants his money. | Every coin! You are better than the city guard.
cuauh | kill | basilisk 1 | The Stone Lizard | A basilisk has turned the tavern\u2019s cook to stone. Kill it. | He is thawing. Slowly. Thank you.
` },
// ===== Tir Sidhe: Liathmore =====
liathmore: { lvl: 6, lines: `
brigid | bring | wood 4, ember 2 | Fire-Wood | Brigid\u2019s fire must never go out. She needs four wood and two embers. | Burning bright. Four hundred years and one day.
brigid | kill | wisp 2 | False Lights | Wisps lead travellers from the road into the bog. Brigid wants two of them put out. | Only one fire matters. Mine.
brigid | slay | shrine|banshee|The Keening Woman | A banshee sits at {p} and screams at the hearth-fires. Brigid wants her silent. | Silent. The fires burn steady now.
brigid | visit | stones stones | The Sacred Wells | Brigid\u2019s wells are marked by stones. Visit {p} and the next. | The wells are clean. Thank you.
brigid | fetch | ruin|the Hearth-Stone | The First Hearth | The first hearth-stone of Liathmore lies at {p}. Brigid wants it home. | It is warm. After all these years.
fergus | kill | cusith 3 | The Green Hounds | Great green hounds of the fair folk chase Fergus\u2019s cattle. Kill three. | My cows can graze in peace.
fergus | slay | lair|cusith|The Hound of the Hill | The biggest of the green hounds sleeps at {p}. If it barks three times, someone dies. | It barked twice. Lucky.
fergus | bring | rowan 3 | Rowan for the Byres | Rowan keeps the fair folk out of the cow-byres. Three sprigs. | My cows will stay my cows.
fergus | kill | satyr 3 | The Goat-Men | Satyrs drink Fergus\u2019s milk and chase his daughters. Kill three. | No more goat-men. My daughters thank you. My milk too.
fergus | deliver | hollis|a calf for Hollis | A Calf for Harrowmere | Fergus promised Hollis a calf. Well, a bill of sale for one. Take it to Hollis in Harrowmere. | A calf from Tir Sidhe! I hope it is not a changeling.
niamh | visit | ruin stones | The Hollow Hill Songs | Niamh wants to hear the old songs at {p} and the stones beyond. | The hills sang to you. Good.
niamh | fetch | tower|the Silver Strings | The Silver Strings | Niamh\u2019s harp strings were stolen by a satyr and taken to {p}. | Listen! Better than before.
niamh | kill | banshee 2 | Songs of Death | Two banshees out-sing Niamh every night. She is jealous. Kill them. | Now only I sing at night. Lovely.
niamh | slay | ruin|leshen|The Antlered King | A forest-lord with antlers like a crown claims {p} and eats anyone who enters. | His antlers will be a harp. A very big harp.
nuala | kill | leshen 2 | The Angry Woods | Two leshen have woken and walk on the villages. Kill them. | The forest sleeps again.
nuala | bring | mistletoe 3, fernflower 1 | The Midsummer Rite | Nuala needs three mistletoe and one fern flower for midsummer. | The fair folk will dance on the hill. Watch, but do not join.
nuala | clear | dungeon | The Changeling Hill | Children taken by the fair folk are kept in {d}. Bring them home. | Some of them came home. Some of them did not want to.
goibniu | bring | silver 3, horn 1 | The Fair Folk\u2019s Silver | The fair folk pay Goibniu in silver for spear-heads. He needs three silver and one horn. | Silver for a fairy spear. Good.
goibniu | kill | wildhunt 2 | The Hunt in the Hills | Riders of the Wild Hunt steal Goibniu\u2019s horses. Kill two. | My horses will not run with ghosts anymore.
aine | bring | yarrow 2, mugwort 2 | Mead for the Feast | Aine\u2019s midsummer mead needs yarrow and mugwort. Two of each. | Taste it. It tastes of summer.
aine | slay | camp|bandit|Seanan the Liar | Seanan stole Aine\u2019s mead and lies about it at {p}. | The mead is back. Seanan is not.
fiadh | kill | satyr 2 | The Druid\u2019s Grove | Satyrs trample the druid\u2019s grove. Kill two. | The oaks can grow in peace.
` },
// ===== The Vale and its villages =====
harrowmere: { lvl: 1, lines: `
osric | kill | fenwolf 3 | Wolves at the Ferry | Wolves follow travellers to the Ferryman\u2019s Rest. Kill three in the Vale. | The Rest is safe again. Drink up.
osric | slay | camp|bandit|Mad Haskel | Mad Haskel robbed Osric\u2019s guests on the road and boasts of it at {p}. | Haskel is quiet now. Your room is free tonight.
osric | bring | mugwort 2 | Ale-Herbs | Osric\u2019s ale needs mugwort. Two sprigs. | Good ale needs good herbs. Thank you.
osric | deliver | ragna|a recipe | The Alewife\u2019s Recipe | Osric is trading recipes with Ragna in Jarnvik. Take her his. | Ha! He uses mugwort. Tell him I use more.
hollis | kill | boar 2 | Tusks in the Turnips | Two boars are rooting in Hollis\u2019s barley. Kill them. | My barley! Saved.
hollis | bring | pelt 2 | A Coat for Winter | Hollis\u2019s coat has more holes than coat. Bring two pelts. | Warm at last.
hollis | slay | lair|fenwolf|Greyback | A great wolf called Greyback killed Hollis\u2019s dog. It lives at {p}. | My poor dog. Thank you.
hollis | visit | stones ruin | The Boundary Stones | Hollis needs to know if the old boundary stones still stand. Go to {p} and the ruin beyond. | My land is still my land. Good.
ilaya | bring | yarrow 2, marigold 1 | Wound-Salve | Ilaya needs two yarrow and a marigold for a wound-salve. | This will heal any cut. Almost any.
ilaya | kill | wisp 1 | The Ghost-Light | A wisp has been leading children into the marsh. Put it out. | The children are safe. Thank you.
trader | bring | fang 3 | Ivory Trade | Sehkat wants three fangs to sell as ivory. Do not ask. | Ivory! Well. Close enough.
trader | slay | camp|banditarcher|Tolly Long-Bow | Tolly shot Sehkat\u2019s camel from {p}. Sehkat wants him dead. | My camel is avenged.
` },
ravensholm: { lvl: 2, lines: `
jarl | kill | bandit 4 | The Jarl\u2019s Roads | The Jarl wants his roads safe. Kill four bandits in the Vale. | The roads are safe. Good.
jarl | slay | camp|marauder|Haki the Burner | Haki burned two farms and camps at {p}. The Jarl wants him dead. | Haki is dead. The farms will be rebuilt.
hrafna | bring | wolfsbane 2, mistletoe 1 | The V\u00f6lva\u2019s Herbs | Hrafna needs wolfsbane and mistletoe for a seeing. | I see... you. Doing a good job.
hrafna | visit | stones shrine | Where the Ravens Go | Hrafna\u2019s ravens fly to {p} and a shrine every day. She wants to know why. | They go to listen. As should you.
ulfrun | fetch | ruin|the Saga-Staff | The Saga-Staff | Ulfrun\u2019s saga-staff was lost at {p}. A skald needs her staff. | My staff! The sagas can be told again.
ulfrun | kill | satyr 2 | Rival Singers | Two satyrs mock Ulfrun\u2019s songs in the woods. Kill them. | Now my songs are the only songs.
eyvind | kill | griffin 1 | The Great Bird | A griffin has taken Eyvind\u2019s best hunting ground. Kill it. | The ground is mine again. Take a bow.
eyvind | bring | feather 4 | Fletching | Eyvind needs four feathers for arrows. | Good arrows. Thank you.
sigrid | bring | iron 3 | Iron for the Forge | Sigrid needs three iron. | A good smith needs good iron.
sigrid | kill | goldenlion 1 | The Lion of the Vale | A golden lion attacks the forge at night. Kill it. | Its hide will make a good apron.
` },
karumsahr: { lvl: 3, lines: `
ninsar | kill | banditarcher 3 | Arrows on the Caravan Road | Archers shoot at Ninsar\u2019s camels from the hills. Kill three in the Vale. | My camels thank you. So do I.
ninsar | slay | camp|bandit|Dust-Eye Ruma | Ruma robs Ninsar\u2019s caravans from {p}. | Ruma is dead. My caravans can move.
ninsar | deliver | sabu|Ninsar\u2019s price list | A Price List for Sahrun | Take Ninsar\u2019s price list to Sabu in Sahrun. | Ha! Too cheap. I will undercut him anyway.
meret | bring | silphium 2 | Silphium | Meret needs two silphium for her remedies. | Good. This will heal many.
meret | kill | harpy 1 | The Snatching Bird | A harpy steals Meret\u2019s herbs. Kill it. | My herbs are safe.
ishme | visit | ruin ruin | Old Tablets | Ishme wants rubbings from {p} and another ruin. | Old words! Wonderful.
ishme | fetch | tower|the Star-Tablet | The Star-Tablet | Ishme\u2019s star-tablet was stolen and taken to {p}. | My tablet! Thank you.
tahir | bring | silver 2 | Silver for Rings | Tahir needs two silver for rings. | Beautiful rings. One is yours.
tahir | kill | cusith 2 | The Green Dogs | Green hounds chase Tahir\u2019s horses. Kill two. | My horses are calm again.
tahir | slay | lair|griffin|The Griffin of the Ridge | A griffin hoards gold at {p}. Tahir wants the gold. | Gold! Half for you.
` },
millbrook: { lvl: 2, lines: `
corin | kill | bandit 3 | The Old Soldier\u2019s Fight | Bandits burned Corin\u2019s barn. He is too old to fight them all. Kill three in the Vale. | Thank you. I would have done it myself, twenty years ago.
corin | bring | iron 2, pelt 1 | A Shield for the Farm | Corin wants to make a shield for his son. Two iron and a pelt. | A good shield. He will need it.
corin | slay | camp|banditarcher|Eel-Eye Brom | Brom shot Corin\u2019s mule from {p}. | My mule is avenged. Thank you.
corin | visit | ruin stones | The Old Battle-Field | Corin wants to know if the old battle-field markers stand at {p} and the stones. | Still there. My friends rest well.
miller | bring | yarrow 2 | Bread-Herbs | Edda bakes yarrow into her bread. Two sprigs, please. | Fresh bread for you.
aldo | kill | fenwolf 2 | Wolves at the Mill | Wolves are at the mill. Kill two. | The mill is safe.
aldo | slay | lair|boar|The Tusked One | A great boar tears up the fields near {p}. | The fields are safe.
aldo | deliver | osric|a letter for Osric | Letter to the Rest | Aldo needs a letter taken to Osric at the Ferryman\u2019s Rest. | Ah, Aldo. Thank you.
` },
ashford: { lvl: 2, lines: `
ysolde | kill | bandit 3 | The Ford Toll | Bandits take tolls at the ford. Only Ysolde takes tolls. Kill three in the Vale. | The ford is mine again. Thank you.
ysolde | slay | camp|bandit|Pike the Ferryman | Pike sinks boats at the ford and hides at {p}. | No more sinking boats. Thank you.
ysolde | bring | wood 2 | Ford Posts | Ysolde needs two wood for ford-posts. | The ford is marked again.
ysolde | visit | ruin camp | The Old Crossings | Visit the old crossings at {p} and the camp beyond. | Still there. Good.
ewan | bring | fang 2 | Eel Hooks | Ewan needs two fangs for eel hooks. | Eels! Many eels!
ewan | kill | wisp 1 | The Eel-Light | A wisp scares the eels away. Kill it. | The eels are back.
ferrywoman | kill | harpy 1 | The Ferry Snatcher | A harpy snatches goods off Marta\u2019s ferry. Kill it. | My ferry is safe.
ferrywoman | deliver | salter|Marta\u2019s letter | Letter to Saltmere | Take Marta\u2019s letter to Holla in Saltmere. | Ah, Marta. Thank you.
` },
saltmere: { lvl: 2, lines: `
nikolai | kill | banditarcher 3 | Arrows at the Nets | Archers shoot holes in Nikolai\u2019s nets. Kill three in the Vale. | My nets are whole again.
nikolai | bring | silk 1, pelt 1 | Strong Nets | Nikolai needs silk and a pelt for strong nets. | Strong nets! Many fish.
nikolai | slay | lair|fenwolf|The Net-Wolf | A wolf tears Nikolai\u2019s nets at {p}. | No more torn nets. Thank you.
nikolai | visit | ruin stones | The Fish-Stones | Nikolai wants to know if the old fish-stones still stand at {p} and the stones. | Still standing. The fish will come.
salter | bring | waterlily 1 | Salt Lilies | Holla needs a lily for her salt-pans. | The salt will be sweet.
salter | kill | wisp 1 | The Salt-Light | A wisp scares Holla\u2019s customers. Kill it. | Customers again!
pip | fetch | ruin|Pip\u2019s lost toy | The Lost Toy | Pip lost a toy at {p}. | My toy! Thank you!
pip | kill | cusith 1 | The Green Dog | A green dog chased Pip. Kill it. | Thank you!
` },
whitecairn: { lvl: 3, lines: `
ulla | kill | fenwolf 3 | The Cairn Wolves | Wolves dig at the cairn. Kill three in the Vale. | The cairn is safe.
ulla | bring | bone 2 | Bones for the Cairn | Ulla needs two bones for the cairn. | The cairn grows.
ulla | slay | ruin|necromancer|The Cairn-Robber | A necromancer steals bones from the cairn and hides at {p}. | The cairn is safe again.
ulla | visit | stones ruin | The Old Cairns | Visit the old cairns at {p} and the ruin beyond. | Still there. Good.
herdsman | kill | goldenlion 1 | The Lion at the Herd | A golden lion takes Whitecairn\u2019s sheep. Kill it. | My sheep are safe.
herdsman | bring | pelt 2 | Sheep-Coats | The herdsman needs two pelts. | Warm sheep.
cairnwife | deliver | hrafna|a cairn-stone | A Stone for the V\u00f6lva | Take a cairn-stone to Hrafna in Ravensholm. | A stone from the cairn. Thank you.
cairnwife | slay | camp|bandit|Sorley the Grave-Robber | Sorley robs graves and hides at {p}. | The dead can rest.
` },
};

// ---------- build ----------
const regionOf = t => regionKeyAt(TOWNS[t].x, TOWNS[t].z);
const near = {}; // region -> kind -> places, nearest the town first
function placesFor(town, kind) {
  const R = regionOf(town), T = TOWNS[town], key = town + ':' + kind;
  return near[key] ??= POIS.filter(p => p.region === R && p.kind === kind && !p.landmark && PLACES[p.id])
    .sort((a, b) => Math.hypot(a.x - T.x, a.z - T.z) - Math.hypot(b.x - T.x, b.z - T.z));
}
const used = {};
function pick(town, kind, avoid = []) {
  let L = placesFor(town, kind); if (!L.length) L = placesFor(town, 'ruin'); if (!L.length) L = placesFor(town, 'camp');
  const k = town + ':' + kind; let i = used[k] ?? 0, p; do { p = L[i % L.length]; i++; } while (avoid.includes(p.id) && i < (used[k] ?? 0) + L.length);
  used[k] = i; return p;
}
function dungeonFor(town) {
  const R = regionOf(town), L = Object.entries(DUNGEONS).filter(([k, d]) => d.generic && POIS.find(p => p.id === d.place)?.region === R).map(([k]) => k);
  const k = town + ':dun', i = used[k] ?? 0; used[k] = i + 1; return L[i % L.length];
}
const SKILLS = { kill: ['blade', 'axe', 'blunt', 'archery', 'block'], slay: ['blade', 'heavy', 'archery', 'athletics', 'sneak'], clear: ['heavy', 'light', 'lock', 'resto', 'survival'], fetch: ['sneak', 'lock', 'athletics'], visit: ['athletics', 'survival', 'myst'], bring: ['alchemy', 'hunt', 'smithing', 'crafting', 'transmute'], deliver: ['speech', 'leadership'], steal: ['lock', 'sneak'] };
const GEAR = [['weapon', null], ['helmet', null], ['boots', null], ['greaves', null], ['chest', null], ['ring', null], ['amulet', null], ['cape', null]];
let seq = 0;
export const EXTRA_COUNT = { before: QUESTS.length };
for (const [town, { lvl, lines }] of Object.entries(BOOK)) {
  const R = REGIONS.find(r => r.key === regionOf(town)), byGiver = {};
  for (const raw of lines.trim().split('\n')) {
    const f = raw.split(' | ').map(s => s.trim()); if (f[1] === 'slay' && f.length === 5) f.splice(3, 0, f[2].split('|')[2]); // a named foe is its own title
    const [giver, kind, arg, title, text, done, opts] = f;
    const mine = (byGiver[giver] ??= []), i = mine.length, id = `x_${town}_${giver}_${i}`;
    const q = { id, giver, title, kind, text, done, side: 1 };
    const L = Math.round(lvl + i * 1.2 + (opts?.match(/lvl=(\d+)/)?.[1] | 0)); if (L > 1) q.needLvl = L;
    let p = null;
    if (kind === 'kill') { const [t, n] = arg.split(' '); q.target = t; q.n = +n; q.region = R.key; }
    else if (kind === 'slay') { const [pk, foe, name] = arg.split('|'); p = pick(town, pk); q.place = p.id; q.foe = [foe, name]; }
    else if (kind === 'fetch') { const [pk, item] = arg.split('|'); p = pick(town, pk); q.place = p.id; q.item = item; }
    else if (kind === 'visit') { const got = []; for (const pk of arg.split(' ')) got.push(pick(town, pk, got.map(g => g.id))); p = got[0]; q.places = [...new Set(got.map(g => g.id))]; }
    else if (kind === 'clear') { q.dungeon = arg === 'dungeon' ? dungeonFor(town) : arg; q.item = 'proof of the deed'; }
    else if (kind === 'bring') { q.need = Object.fromEntries(arg.split(',').map(s => s.trim().split(' ')).map(([k, n]) => [k, +n])); }
    else if (kind === 'deliver' || kind === 'steal') { const [who, item] = arg.split('|'); q[kind === 'deliver' ? 'to' : 'from'] = who; q.item = item; }
    const sub = s => s.replace(/\{p\}/g, p ? PLACES[p.id].name : 'the place').replace(/\{d\}/g, q.dungeon ? DUNGEONS[q.dungeon].name : '').replace(/\{r\}/g, R.name);
    q.text = sub(q.text); q.done = sub(q.done);
    if (i >= 2) q.after = mine[i - 2].id; // two threads per person, each opening the next
    const gold = Math.round((50 + q.needLvl * 18 || 70) * ({ kill: 1, slay: 1.4, clear: 1.6, fetch: 1.1, visit: 0.9, bring: 0.8, deliver: 0.6, steal: 1 }[kind]) / 5) * 5;
    const r = { gold }, s = seq++ % 6, sk = SKILLS[kind];
    if (s === 0) r.pots = { hp: 2 }; else if (s === 1) r.train = [sk[seq % sk.length], 5]; else if (s === 2) r.gearOf = GEAR[seq % GEAR.length]; else if (s === 3) r.jewel = 1; else if (s === 4) r.mats = { soul: 2 }; else r.pots = { mp: 2, hp: 1 };
    if (kind === 'bring') r.learn = Object.keys(q.need).filter(k => !['pelt', 'fang', 'bone', 'horn', 'scale', 'silk', 'feather', 'ecto', 'linen', 'ember', 'clay', 'wood', 'venom', 'soul', 'iron', 'steel', 'silver', 'orichalcum', 'adamant', 'brassheart'].includes(k)).slice(0, 2);
    if (r.learn && !r.learn.length) delete r.learn;
    q.reward = r; mine.push(q); QUESTS.push(q);
  }
}
EXTRA_COUNT.after = QUESTS.length;
// Dec 26: a quest from a townsperson stays near home. Guild and main quests may still send you anywhere; any other quest
// whose place lies more than QMAX from the giver's town is moved to the nearest fitting place in that region, and its text
// follows. (Kill quests get a local pack of their quarry in game.js.) Deterministic, so a quest in a save points the same way.
{ const QMAX = 450, at = id => { const n = NPCS.find(x => x.id === id); return n && TOWNS[n.town]; }, P_ = id => POIS.find(p => p.id === id);
  const dist = (T, p) => Math.hypot(p.x - T.x, p.z - T.z), taken = new Set();
  for (const q of QUESTS) if (!q.guild && !q.main) for (const id of [q.place, q.dungeon && DUNGEONS[q.dungeon]?.place, ...(q.places || [])]) if (id) taken.add(id);
  const nearest = (T, ok, avoid) => nearest0(T, ok, avoid) || nearest0(T, ok, new Set()) || nearest0(T, ok, avoid, 0, 650) || nearest0(T, ok, new Set(), 0, 650);
  const nearest0 = (T, ok, avoid, any, lim = QMAX) => { let best = null, bd = lim; const R = regionKeyAt(T.x, T.z); for (const p of POIS) { if (!PLACES[p.id] || p.landmark || (!any && p.region !== R) || avoid.has(p.id) || !ok(p)) continue; const d = dist(T, p); if (d < bd) { bd = d; best = p; } } return best; };
  for (const q of QUESTS) { if (q.guild || q.main || q.id === 'tablet') continue; const T = at(q.giver); if (!T) continue;
    const rename = (a, b) => { if (!a || !b || a === b) return; for (const f of ['text', 'done', 'title']) if (typeof q[f] === 'string') q[f] = q[f].split(a).join(b); };
    if ((q.kind === 'slay' || q.kind === 'fetch') && q.place && P_(q.place) && dist(T, P_(q.place)) > QMAX) { const o = P_(q.place), n = nearest(T, p => p.kind === o.kind, taken) || nearest(T, p => ['camp', 'ruin', 'lair'].includes(p.kind), taken);
      if (n) { taken.add(n.id); rename(PLACES[o.id].name, PLACES[n.id].name); q.place = n.id; } }
    if (q.kind === 'visit' && q.places) q.places = q.places.map(id => { const o = P_(id); if (!o || dist(T, o) <= QMAX) return id; const n = nearest(T, p => p.kind === o.kind, new Set([...taken, ...q.places])) || nearest(T, p => !['dungeon'].includes(p.kind), new Set([...taken, ...q.places]));
      if (!n) return id; taken.add(n.id); rename(PLACES[o.id].name, PLACES[n.id].name); return n.id; });
    if (q.kind === 'deliver' && q.to) { const n0 = NPCS.find(x => x.id === q.to), T2 = n0 && TOWNS[n0.town]; if (T2 && Math.hypot(T2.x - T.x, T2.z - T.z) > QMAX * 1.4) {
      const R = regionKeyAt(T.x, T.z), giverTown = NPCS.find(x => x.id === q.giver)?.town; let best = null, bd = Math.hypot(T2.x - T.x, T2.z - T.z) * 0.7;
      for (const n of NPCS) { const Tn = TOWNS[n.town]; if (!Tn || n.town === giverTown || n.guild || n.black) continue; const d = Math.hypot(Tn.x - T.x, Tn.z - T.z); if (d < bd) { bd = d; best = n; } }
      if (best) { const a0 = n0.name.split(',')[0], b0 = best.name.split(',')[0]; if (q.text.includes(a0)) rename(a0, b0); else { const w = a0.split(/[ ,]+/).filter(x => x.length > 2 && /^[A-Z]/.test(x) && q.text.includes(x)).sort((x, y) => y.length - x.length)[0]; if (w) rename(w, b0); } rename(T2.name, TOWNS[best.town].name); q.to = best.id; } } }
    if (q.kind === 'clear' && q.dungeon && DUNGEONS[q.dungeon]) { const o = P_(DUNGEONS[q.dungeon].place); if (o && dist(T, o) > QMAX) {
      const ok = new Set(Object.entries(DUNGEONS).filter(([, d]) => d.generic).map(([, d]) => d.place)); let n = nearest(T, p => ok.has(p.id), new Set());
      if (!n) { let bd = dist(T, o) * 0.8; for (const p of POIS) if (ok.has(p.id) && PLACES[p.id] && dist(T, p) < bd) { bd = dist(T, p); n = p; } }
      if (n) { const nk = Object.keys(DUNGEONS).find(k => DUNGEONS[k].place === n.id && DUNGEONS[k].generic); rename(DUNGEONS[q.dungeon].name, DUNGEONS[nk].name); rename(PLACES[o.id]?.name, PLACES[n.id]?.name); q.dungeon = nk; } } } } }
