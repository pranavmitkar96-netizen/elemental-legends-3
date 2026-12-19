// Quests of Elemental Legends — static quest data (ES module, no dependencies).

export const QUESTS = {
  // ==================== MAIN QUESTS (one per kingdom, chained fire -> dragon) ====================

  q_fire_main_1: {
    id: 'q_fire_main_1',
    type: 'main',
    kingdom: 'fire',
    title: 'Ashes of the First Flame',
    giver: 'Emberkeeper Vash',
    recommendedLevel: 1,
    summary:
      'The caldera has begun to breathe again, and the ash-wind carries words in a tongue no living priest remembers. Emberkeeper Vash believes the First Flame is guttering toward death, and that only a soul tempered in its heat can rekindle it before every hearth in the kingdom goes dark.',
    steps: [
      { type: 'kill', target: 'emberImp', count: 6, text: 'Slay 6 Ember Imps' },
      { type: 'reach', target: 'ashenKeep', count: 1, text: 'Reach the Ashen Keep' },
      { type: 'boss', target: 'ancientFireDragon', count: 1, text: 'Defeat the Ancient Fire Dragon' }
    ],
    rewards: { xp: 450, gold: 220, items: ['emberBlade'], unlock: 'Kingdom of the Frozen Veil' },
    prerequisite: null
  },

  q_ice_main_1: {
    id: 'q_ice_main_1',
    type: 'main',
    kingdom: 'ice',
    title: 'The Veil That Hungers',
    giver: 'Warden Ysalde',
    recommendedLevel: 3,
    summary:
      'A pale hunger is moving beneath the glacier, drinking the warmth from the bones of the land. Warden Ysalde has watched whole caravans vanish between one snowfall and the next, leaving only rings of frost where their fires stood.',
    steps: [
      { type: 'kill', target: 'frostbiteWraith', count: 8, text: 'Slay 8 Frost Wraiths' },
      { type: 'collect', target: 'rimeCrystal', count: 5, text: 'Gather 5 Rime Crystals' },
      { type: 'boss', target: 'frozenTitan', count: 1, text: 'Defeat the Blizzard Lich' }
    ],
    rewards: { xp: 520, gold: 260, items: ['frostBrand'], unlock: 'Kingdom of Iron Thunder' },
    prerequisite: 'q_fire_main_1'
  },

  q_thunder_main_1: {
    id: 'q_thunder_main_1',
    type: 'main',
    kingdom: 'thunder',
    title: 'When the Sky Broke',
    giver: 'Stormcaller Rhen',
    recommendedLevel: 5,
    summary:
      'The thunder-peaks have never fallen silent in living memory, yet three days ago the lightning turned inward and began striking the forges themselves. Stormcaller Rhen reads doom in every forked bolt, and warns that something beneath the peaks is waking and angry enough to unmake the clouds.',
    steps: [
      { type: 'kill', target: 'stormmaneWolf', count: 7, text: 'Slay 7 Volt Hounds' },
      { type: 'reach', target: 'thunderForge', count: 1, text: 'Reach the Thunder Forge' },
      { type: 'boss', target: 'thunderGod', count: 1, text: 'Defeat the Storm Titan' }
    ],
    rewards: { xp: 640, gold: 310, items: ['stormEdge'], unlock: 'Kingdom of the Elder Grove' },
    prerequisite: 'q_ice_main_1'
  },

  q_nature_main_1: {
    id: 'q_nature_main_1',
    type: 'main',
    kingdom: 'nature',
    title: 'The Heartwood Wakes',
    giver: 'Druid Anwen',
    recommendedLevel: 7,
    summary:
      'For a thousand years the Elder Grove slept with its roots wrapped around the world, and the land slept with it. Now the sap runs gold and bitter, the trees have begun to move against the villages that shade themselves beneath them, and Druid Anwen fears the old bargain has been broken.',
    steps: [
      { type: 'kill', target: 'brambleStalker', count: 8, text: 'Slay 8 Thorn Sprites' },
      { type: 'collect', target: 'elderHeartseed', count: 4, text: 'Gather 4 Elder Heartseeds' },
      { type: 'boss', target: 'natureBehemoth', count: 1, text: 'Defeat the Elder Treant' }
    ],
    rewards: { xp: 780, gold: 360, items: ['heartwoodBow'], unlock: 'Kingdom of the Drowned Tide' },
    prerequisite: 'q_thunder_main_1'
  },

  q_ocean_main_1: {
    id: 'q_ocean_main_1',
    type: 'main',
    kingdom: 'ocean',
    title: 'What the Tide Concealed',
    giver: 'Tidewalker Miri',
    recommendedLevel: 9,
    summary:
      'The tide has been going out for weeks, farther than any chart records, and it has left a drowned cathedral standing bare in the moonlight. Tidewalker Miri swears she heard bells ringing from beneath the wet sand, and that something deep below rang an answer.',
    steps: [
      { type: 'kill', target: 'drownedCantor', count: 6, text: 'Slay 6 Drowned Sirens' },
      { type: 'reach', target: 'sunkenCathedral', count: 1, text: 'Reach the Sunken Cathedral' },
      { type: 'boss', target: 'oceanLeviathan', count: 1, text: 'Defeat the Tide Leviathan' }
    ],
    rewards: { xp: 950, gold: 440, items: ['tideCaller'], unlock: 'Kingdom of the Hollow Dusk' },
    prerequisite: 'q_nature_main_1'
  },

  q_shadow_main_1: {
    id: 'q_shadow_main_1',
    type: 'main',
    kingdom: 'shadow',
    title: 'A Kingdom Without Dawn',
    giver: 'Seer Nyx',
    recommendedLevel: 12,
    summary:
      'Dusk settled over the hollow lands three months ago and has not lifted since, and the mist now moves with purpose of its own. Seer Nyx reads the coming of permanent night in the shadows, which have grown teeth and begun to hunt anything that carries a lantern.',
    steps: [
      { type: 'kill', target: 'umbralRavager', count: 7, text: 'Slay 7 Umbra Stalkers' },
      { type: 'collect', target: 'voidShard', count: 5, text: 'Gather 5 Void Shards' },
      { type: 'boss', target: 'shadowDemonKing', count: 1, text: 'Defeat the Umbra Sovereign' }
    ],
    rewards: { xp: 1200, gold: 560, items: ['duskEdge'], unlock: 'Kingdom Above the Clouds' },
    prerequisite: 'q_ocean_main_1'
  },

  q_sky_main_1: {
    id: 'q_sky_main_1',
    type: 'main',
    kingdom: 'sky',
    title: 'The Crown Above the Clouds',
    giver: 'Windkeeper Thal',
    recommendedLevel: 15,
    summary:
      'The floating isles drift a little farther from the sun each night, and the winds that hold them aloft are thinning to a whisper. Windkeeper Thal believes a great roc has nested on the highest spire and is stealing the breath from the sky itself.',
    steps: [
      { type: 'kill', target: 'sunpiercerSentinel', count: 6, text: 'Slay 6 Zephyr Knights' },
      { type: 'reach', target: 'sunspirePalace', count: 1, text: 'Reach the Sunspire Palace' },
      { type: 'boss', target: 'celestialPhoenix', count: 1, text: 'Defeat the Tempest Roc' }
    ],
    rewards: { xp: 1550, gold: 720, items: ['galeCrown'], unlock: 'Kingdom of the First Wyrm' },
    prerequisite: 'q_shadow_main_1'
  },

  q_dragon_main_1: {
    id: 'q_dragon_main_1',
    type: 'main',
    kingdom: 'dragon',
    title: 'The Last Wyrm Ascendant',
    giver: 'Oldscale Khar',
    recommendedLevel: 18,
    summary:
      'Every dragon in the kingdom has turned toward the ashen colosseum, and the oldest prophecies speak of one wyrm rising there to wear the sky as a cloak. Oldscale Khar has waited his whole life for this hour, and finds now that he is not entirely glad it came.',
    steps: [
      { type: 'kill', target: 'ridgeclawDrake', count: 8, text: 'Slay 8 Ash Wyverns' },
      { type: 'collect', target: 'wyrmSigil', count: 3, text: 'Gather 3 Wyrm Sigils' },
      { type: 'boss', target: 'fallenElementalGod', count: 1, text: 'Defeat the Elder Dragon Sovereign' }
    ],
    rewards: { xp: 2200, gold: 1100, items: ['wyrmCrown'], unlock: 'The Ashen Throne' },
    prerequisite: 'q_sky_main_1'
  },

  // ==================== SIDE QUESTS (two per kingdom) ====================

  q_fire_side_1: {
    id: 'q_fire_side_1',
    type: 'side',
    kingdom: 'fire',
    title: 'The Quarry Runs Cold',
    giver: 'Foreman Dagh',
    recommendedLevel: 1,
    summary:
      'The obsidian quarry beneath the Ashen Keep has gone strangely quiet, and the crews refuse to descend past the third ledge. Foreman Dagh needs the seams broken open again before the forge-fires starve, and he is paying double for anyone foolhardy enough to go.',
    steps: [
      { type: 'kill', target: 'moltenWarden', count: 4, text: 'Slay 4 Cinder Golems' },
      { type: 'collect', target: 'obsidianShard', count: 6, text: 'Gather 6 Obsidian Shards' }
    ],
    rewards: { xp: 220, gold: 120, items: [], unlock: null },
    prerequisite: null
  },

  q_fire_side_2: {
    id: 'q_fire_side_2',
    type: 'side',
    kingdom: 'fire',
    title: 'Whispers Beneath the Ash',
    giver: 'Sister Melith',
    recommendedLevel: 2,
    summary:
      'Sister Melith has heard voices in the falling ash, and they are reciting the names of the dead in perfect order. She means to learn who is speaking before the congregation does, because fear in this kingdom spreads faster than fire.',
    steps: [
      { type: 'talk', target: 'ashWardenKorv', count: 1, text: 'Speak with Ash-Warden Korv' },
      { type: 'collect', target: 'emberBloom', count: 5, text: 'Gather 5 Ember Blooms' }
    ],
    rewards: { xp: 300, gold: 160, items: ['ashenCharm'], unlock: null },
    prerequisite: 'q_fire_main_1'
  },

  q_ice_side_1: {
    id: 'q_ice_side_1',
    type: 'side',
    kingdom: 'ice',
    title: 'Fangs in the Snowfield',
    giver: 'Hunter Baalric',
    recommendedLevel: 3,
    summary:
      'The rime wolves have changed their hunting grounds and now circle the outer farms instead of the high passes. Hunter Baalric has tracked their pack for six nights and wants their lead animal stopped before the thaw-less winter takes another family.',
    steps: [
      { type: 'kill', target: 'rimeglassSentinel', count: 8, text: 'Slay 8 Rime Wolves' },
      { type: 'reach', target: 'polarWatchtower', count: 1, text: 'Reach the Polar Watchtower' }
    ],
    rewards: { xp: 320, gold: 170, items: ['rimeFang'], unlock: null },
    prerequisite: null
  },

  q_ice_side_2: {
    id: 'q_ice_side_2',
    type: 'side',
    kingdom: 'ice',
    title: 'Ledger of the Frozen Dead',
    giver: 'Archivist Fenwick',
    recommendedLevel: 4,
    summary:
      'Three burial ledgers have surfaced from the glacier, each naming people who are still walking the halls of the frozen citadel. Archivist Fenwick wants them recovered and read aloud in the shrine, because a name spoken twice in the Veil is said to set it free.',
    steps: [
      { type: 'collect', target: 'frozenLedger', count: 3, text: 'Recover 3 Frozen Ledgers' },
      { type: 'talk', target: 'cryptScribeEdrin', count: 1, text: 'Speak with Crypt Scribe Edrin' }
    ],
    rewards: { xp: 380, gold: 210, items: [], unlock: null },
    prerequisite: 'q_ice_main_1'
  },

  q_thunder_side_1: {
    id: 'q_thunder_side_1',
    type: 'side',
    kingdom: 'thunder',
    title: 'A Blade for the Storm',
    giver: 'Smith Orla',
    recommendedLevel: 5,
    summary:
      'Smith Orla claims she can forge a blade that drinks lightning, but her ore ran out the day the spires began to ring wrong. Bring her storm iron from the high outcrops and she will make you something that hums when enemies draw near.',
    steps: [
      { type: 'collect', target: 'stormIron', count: 5, text: 'Gather 5 Storm Iron' },
      { type: 'kill', target: 'arcwispSkimmer', count: 6, text: 'Slay 6 Arc Wisps' }
    ],
    rewards: { xp: 400, gold: 230, items: ['stormEdge'], unlock: null },
    prerequisite: null
  },

  q_thunder_side_2: {
    id: 'q_thunder_side_2',
    type: 'side',
    kingdom: 'thunder',
    title: 'Thunder Above the Pass',
    giver: 'Lookout Cassiel',
    recommendedLevel: 6,
    summary:
      'Every beacon on the northern pass has gone dark in a single night, and Lookout Cassiel will not climb those heights alone again. Relight the old obelisk and clear the hounds that now den where the sentries once stood watch.',
    steps: [
      { type: 'reach', target: 'lightningObelisk', count: 1, text: 'Reach the Lightning Obelisk' },
      { type: 'kill', target: 'stormmaneWolf', count: 7, text: 'Slay 7 Volt Hounds' }
    ],
    rewards: { xp: 460, gold: 250, items: ['beaconLens'], unlock: null },
    prerequisite: 'q_thunder_main_1'
  },

  q_nature_side_1: {
    id: 'q_nature_side_1',
    type: 'side',
    kingdom: 'nature',
    title: 'Seeds for a Burned Grove',
    giver: 'Sapkeeper Linne',
    recommendedLevel: 7,
    summary:
      'A fire that no rain will touch has eaten the western stand, and Sapkeeper Linne carries the last living seeds of it in a hollow gourd. She needs rich sap to wake them and a clear path through the mire that has grown up around the burn.',
    steps: [
      { type: 'collect', target: 'elderSap', count: 4, text: 'Gather 4 Measures of Elder Sap' },
      { type: 'kill', target: 'sporebellWitch', count: 5, text: 'Slay 5 Mire Lurkers' }
    ],
    rewards: { xp: 500, gold: 270, items: ['seedSatchel'], unlock: null },
    prerequisite: null
  },

  q_nature_side_2: {
    id: 'q_nature_side_2',
    type: 'side',
    kingdom: 'nature',
    title: 'The Sleeping Warden',
    giver: 'Ranger Odalys',
    recommendedLevel: 8,
    summary:
      'One of the grove wardens has turned on the boundary stones and begun striking at the villages it was grown to protect. Ranger Odalys suspects the corruption runs deeper than one tree, and wants the heart of the sanctuary walked before the druids act on it.',
    steps: [
      { type: 'reach', target: 'heartwoodSanctum', count: 1, text: 'Reach the Heartwood Sanctum' },
      { type: 'kill', target: 'mossbackGrizzly', count: 3, text: 'Slay 3 Rogue Wardens' },
      { type: 'talk', target: 'groveOracleSyla', count: 1, text: 'Speak with Grove Oracle Syla' }
    ],
    rewards: { xp: 560, gold: 300, items: [], unlock: null },
    prerequisite: 'q_nature_main_1'
  },

  q_ocean_side_1: {
    id: 'q_ocean_side_1',
    type: 'side',
    kingdom: 'ocean',
    title: 'The Diver and the Deep',
    giver: 'Diver Hesh',
    recommendedLevel: 9,
    summary:
      'Diver Hesh has held his breath for the Abyssal Pearls since his brother vanished on the same reef, and the crabs have grown bold around the wreck. He will trade you the coordinates of a dry vault for a harvest no one else will risk.',
    steps: [
      { type: 'collect', target: 'abyssPearl', count: 5, text: 'Gather 5 Abyssal Pearls' },
      { type: 'kill', target: 'tidecrushBrute', count: 6, text: 'Slay 6 Tide Crabs' }
    ],
    rewards: { xp: 620, gold: 330, items: ['pearlDagger'], unlock: null },
    prerequisite: null
  },

  q_ocean_side_2: {
    id: 'q_ocean_side_2',
    type: 'side',
    kingdom: 'ocean',
    title: 'Songs of the Sirens',
    giver: 'Balladeer Corvin',
    recommendedLevel: 10,
    summary:
      'Balladeer Corvin means to write a verse that no siren can improve upon, and he needs to hear the reef choir from closer than any sane singer would stand. Calm the waters, quiet the serpents, and bring back a chorus he can actually hear above the tide.',
    steps: [
      { type: 'talk', target: 'reefHermit', count: 1, text: 'Speak with the Reef Hermit' },
      { type: 'kill', target: 'coralRipper', count: 4, text: 'Slay 4 Kelp Serpents' },
      { type: 'collect', target: 'coralShard', count: 4, text: 'Gather 4 Coral Shards' }
    ],
    rewards: { xp: 700, gold: 370, items: ['sirenCharm'], unlock: null },
    prerequisite: 'q_ocean_main_1'
  },

  q_shadow_side_1: {
    id: 'q_shadow_side_1',
    type: 'side',
    kingdom: 'shadow',
    title: 'Lanterns for the Lightless',
    giver: 'Lamplighter Sera',
    recommendedLevel: 12,
    summary:
      'Lamplighter Sera keeps the last lit streets of the hollow lands, and her oil is running thin as the mist closes in. She needs night oil rendered from the blooming dark, and the shades that gather where it grows driven off before they learn her route.',
    steps: [
      { type: 'collect', target: 'nightOil', count: 4, text: 'Gather 4 Vials of Night Oil' },
      { type: 'kill', target: 'nocturneVeilweaver', count: 6, text: 'Slay 6 Nightmare Shades' }
    ],
    rewards: { xp: 820, gold: 420, items: ['lanternWard'], unlock: null },
    prerequisite: null
  },

  q_shadow_side_2: {
    id: 'q_shadow_side_2',
    type: 'side',
    kingdom: 'shadow',
    title: 'Debts of the Bone Knight',
    giver: 'Pale Confessor Mourn',
    recommendedLevel: 13,
    summary:
      'A bone knight still patrols the crypt on a contract written before the kingdom lost its dawn, and it has begun collecting on debts no living person owes. The Pale Confessor wants the ledger inside the crypt read, so the knight can finally be released from service.',
    steps: [
      { type: 'kill', target: 'gravemarrowGhoul', count: 5, text: 'Slay 5 Bone Knights' },
      { type: 'reach', target: 'cryptOfEchoes', count: 1, text: 'Reach the Crypt of Echoes' },
      { type: 'talk', target: 'paleConfessor', count: 1, text: 'Speak with the Pale Confessor' }
    ],
    rewards: { xp: 900, gold: 470, items: [], unlock: null },
    prerequisite: 'q_shadow_main_1'
  },

  q_sky_side_1: {
    id: 'q_sky_side_1',
    type: 'side',
    kingdom: 'sky',
    title: 'A Bell for the Wind',
    giver: 'Bellringer Iyari',
    recommendedLevel: 15,
    summary:
      'The lowest of the great bells has cracked, and with it the current that keeps the western isle from sagging toward the cloud-sea. Bellringer Iyari needs feather strands from the high aeries to bind the crack, and a witness to climb the observatory and read the wind.',
    steps: [
      { type: 'reach', target: 'celestialObservatory', count: 1, text: 'Reach the Celestial Observatory' },
      { type: 'collect', target: 'featherStrand', count: 4, text: 'Gather 4 Feather Strands' }
    ],
    rewards: { xp: 1050, gold: 540, items: ['windChime'], unlock: null },
    prerequisite: null
  },

  q_sky_side_2: {
    id: 'q_sky_side_2',
    type: 'side',
    kingdom: 'sky',
    title: 'Raiders of the High Aerie',
    giver: 'Aerie Marshal Dun',
    recommendedLevel: 16,
    summary:
      'Harpy raiders and wind raptors have formed an uneasy alliance and are stripping the upper nests of their young. Aerie Marshal Dun has grounded every rider he can spare and asks that the ruined aerie be cleared before the flock scatters for good.',
    steps: [
      { type: 'kill', target: 'nimbusSylph', count: 7, text: 'Slay 7 Gust Harpies' },
      { type: 'kill', target: 'aetherstormManta', count: 5, text: 'Slay 5 Wind Raptors' },
      { type: 'reach', target: 'aerieRuins', count: 1, text: 'Reach the Aerie Ruins' }
    ],
    rewards: { xp: 1150, gold: 600, items: ['riderGoggles'], unlock: null },
    prerequisite: 'q_sky_main_1'
  },

  q_dragon_side_1: {
    id: 'q_dragon_side_1',
    type: 'side',
    kingdom: 'dragon',
    title: 'Scales for the Smith',
    giver: 'Bronzesmith Kettil',
    recommendedLevel: 18,
    summary:
      'Bronzesmith Kettil can arm a dozen of the Ashen Coliseum guards, if only he had scales shed by a wyrm instead of hammered bronze. The hatchlings moult along the eastern ridge, and they do not surrender their skins politely.',
    steps: [
      { type: 'kill', target: 'ridgeclawDrake', count: 6, text: 'Slay 6 Wyrm Hatchlings' },
      { type: 'collect', target: 'wyrmScale', count: 5, text: 'Gather 5 Wyrm Scales' }
    ],
    rewards: { xp: 1400, gold: 700, items: ['wyrmEdge'], unlock: null },
    prerequisite: null
  },

  q_dragon_side_2: {
    id: 'q_dragon_side_2',
    type: 'side',
    kingdom: 'dragon',
    title: 'The Hoard That Counted Itself',
    giver: 'Tomb Robber Wilha',
    recommendedLevel: 19,
    summary:
      'Wilha swears the vault beneath the roost counts its own coins each night and finds one missing by morning, which makes her either a liar or the only thief in the kingdom outdone by a ghost. Either way, the golems have begun sealing the entrance, and the trail will be lost by dawn.',
    steps: [
      { type: 'reach', target: 'hoardVault', count: 1, text: 'Reach the Hoard Vault' },
      { type: 'kill', target: 'astralWyrmSovereign', count: 4, text: 'Slay 4 Hoard Golems' },
      { type: 'collect', target: 'ancientCoin', count: 8, text: 'Collect 8 Ancient Coins' }
    ],
    rewards: { xp: 1600, gold: 820, items: [], unlock: null },
    prerequisite: 'q_dragon_main_1'
  }
};
