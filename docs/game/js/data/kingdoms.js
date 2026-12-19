// Kingdoms of Elemental Legends — static world data (ES module, no dependencies).

/** Progression order — also the order of the eight main quests. */
export const KINGDOM_ORDER = ['fire', 'ice', 'thunder', 'nature', 'ocean', 'shadow', 'sky', 'dragon'];

export const KINGDOMS = {
  fire: {
    id: 'fire',
    name: 'Kingdom of Eternal Fire',
    tagline: 'Where embers never die',
    unlockLevel: 1,
    biome: 'volcanic',
    palette: {
      skyTop: '#1a0503',
      skyHorizon: '#ff6a1f',
      fog: '#3a120a',
      ground: '#2b1410',
      rock: '#4a2018',
      accent: '#ffb347',
      water: '#ff4d00'
    },
    terrain: { amplitude: 30, roughness: 0.7, waterLevel: -4, plateaus: 0.35 },
    hasWater: true,
    weather: 'ashfall',
    dayCycle: {
      sunColor: '#ff7a3c',
      sunIntensity: 1.4,
      ambient: '#3a1508',
      ambientIntensity: 0.4,
      starDensity: 0.05
    },
    music: { scale: 'phrygian', tempo: 104, mood: 'ominous', root: 43 },
    props: ['obsidianSpire', 'lavaFissure', 'emberVent', 'charredPillar', 'boneTotem'],
    enemies: ['emberImp','ashenMauler','emberveilOracle','moltenWarden'],
    boss: 'ancientFireDragon',
    structures: ['ashenKeep', 'emberSanctum', 'pyreRuins', 'catacombOfCinders'],
    hazards: ['lavaGeyser', 'flameJet', 'emberStormField'],
    desc: 'The caldera at the heart of the kingdom never sleeps, and its rivers of fire are said to be the blood of the world-egg that first burned. Every tower here is raised from cooled lava, every blade quenched in ember pits, and the ash that falls like grey snow is believed to carry the names of the dead. To rule the Kingdom of Eternal Fire is to rule a people who do not fear ending, only stillness.'
  },

  ice: {
    id: 'ice',
    name: 'Kingdom of the Frozen Veil',
    tagline: 'Silence rules the pale snow',
    unlockLevel: 3,
    biome: 'glacial',
    palette: {
      skyTop: '#0b1c33',
      skyHorizon: '#cfe9ff',
      fog: '#b9d4e8',
      ground: '#dfeaf5',
      rock: '#8fa8bf',
      accent: '#7fd4ff',
      water: '#2e6f9e'
    },
    terrain: { amplitude: 34, roughness: 0.5, waterLevel: -8, plateaus: 0.6 },
    hasWater: true,
    weather: 'blizzard',
    dayCycle: {
      sunColor: '#dff2ff',
      sunIntensity: 0.9,
      ambient: '#4a6b8a',
      ambientIntensity: 0.6,
      starDensity: 0.2
    },
    music: { scale: 'aeolian', tempo: 76, mood: 'serene', root: 50 },
    props: ['iceSpike', 'frozenFalls', 'glacierShard', 'rimeArch', 'frostObelisk'],
    enemies: ['frostbiteWraith','glacierspineYeti','rimeglassSentinel','paleAuroraSorceress'],
    boss: 'frozenTitan',
    structures: ['frozenCitadel', 'rimeShrine', 'collapsedIceTemple', 'polarWatchtower'],
    hazards: ['iceCrevasse', 'avalanche', 'frozenGeyser'],
    desc: 'A thousand years ago a sorcerer-king froze his own capital mid-feast to preserve it, and the cold spread from that single act until it swallowed the whole land. The people who remain live in glacier-carved halls where sound travels strangely and every footstep is judged. Beneath the Veil the preserved city still stands, its lanterns lit, waiting for a thaw that has never come.'
  },

  thunder: {
    id: 'thunder',
    name: 'Kingdom of Iron Thunder',
    tagline: 'Where the storm never rests',
    unlockLevel: 5,
    biome: 'stormpeaks',
    palette: {
      skyTop: '#1b1a2e',
      skyHorizon: '#a89be8',
      fog: '#4b4670',
      ground: '#3a3748',
      rock: '#5a566e',
      accent: '#c4f04a',
      water: '#5d59a8'
    },
    terrain: { amplitude: 48, roughness: 0.8, waterLevel: -14, plateaus: 0.5 },
    hasWater: false,
    weather: 'storm',
    dayCycle: {
      sunColor: '#cfd6ff',
      sunIntensity: 1.0,
      ambient: '#3d3a63',
      ambientIntensity: 0.45,
      starDensity: 0.15
    },
    music: { scale: 'mixolydian', tempo: 138, mood: 'wild', root: 46 },
    props: ['stormPylon', 'chargedMonolith', 'ironBell', 'arcTotem', 'thunderStone'],
    enemies: ['stormcrownHarrier','stormmaneWolf','arcwispSkimmer','skyforgedJusticar'],
    boss: 'thunderGod',
    structures: ['stormSpire', 'thunderForge', 'cloudBreakRuins', 'lightningObelisk'],
    hazards: ['staticSurge', 'arcFlash', 'galeLance'],
    desc: 'The peaks of Iron Thunder are pierced by metal spires that were built, so the ballad says, to pin the sky to the earth. Lightning strikes them without pause, and the forge-clans hammer that captured fury into weapons that hum for days after they leave the anvil. The kingdom has never known a quiet night; its people simply learned to sleep through the thunder, or be broken by it.'
  },

  nature: {
    id: 'nature',
    name: 'Kingdom of the Elder Grove',
    tagline: 'Where every leaf remembers',
    unlockLevel: 7,
    biome: 'primevalForest',
    palette: {
      skyTop: '#0f2f22',
      skyHorizon: '#c9e07a',
      fog: '#3f6b45',
      ground: '#1e3d24',
      rock: '#4a5f3a',
      accent: '#e8c14a',
      water: '#2f9e8f'
    },
    terrain: { amplitude: 22, roughness: 0.45, waterLevel: -5, plateaus: 0.55 },
    hasWater: true,
    weather: 'pollen',
    dayCycle: {
      sunColor: '#ffe9a8',
      sunIntensity: 1.2,
      ambient: '#2e5138',
      ambientIntensity: 0.55,
      starDensity: 0.08
    },
    music: { scale: 'lydian', tempo: 84, mood: 'mysterious', root: 47 },
    props: ['worldTreeRoot', 'mossStone', 'goldenBloom', 'thornHedge', 'standingStone', 'mushroomGrove'],
    enemies: ['brambleStalker','mossbackGrizzly','sporebellWitch','elderrootColossus'],
    boss: 'natureBehemoth',
    structures: ['druidicCircle', 'rootboundTemple', 'mossCoveredRuins', 'heartwoodSanctum'],
    hazards: ['venomSpore', 'thornWhipVine', 'quagmire'],
    desc: 'The Elder Grove grew from a single seed planted over the grave of the first druid, and it has not stopped growing since. Villages here are built on living wood that shifts each season, and the gold pollen that drifts through the canopy carries memories of every tree it has ever touched. The druids keep an old bargain with the forest: shelter for reverence, and silence for those who break it.'
  },

  ocean: {
    id: 'ocean',
    name: 'Kingdom of the Drowned Tide',
    tagline: 'Beneath the waves, a crown',
    unlockLevel: 9,
    biome: 'archipelago',
    palette: {
      skyTop: '#0a2b45',
      skyHorizon: '#7fd4e8',
      fog: '#2e6f86',
      ground: '#0e4a5e',
      rock: '#1d5f72',
      accent: '#4ff0d8',
      water: '#0f6fa8'
    },
    terrain: { amplitude: 16, roughness: 0.3, waterLevel: -2, plateaus: 0.2 },
    hasWater: true,
    weather: 'rain',
    dayCycle: {
      sunColor: '#cfeeff',
      sunIntensity: 1.05,
      ambient: '#1f5a72',
      ambientIntensity: 0.5,
      starDensity: 0.12
    },
    music: { scale: 'dorian', tempo: 88, mood: 'heroic', root: 41 },
    props: ['coralTower', 'shipwreck', 'tidalRock', 'kelpForest', 'pearlShrine'],
    enemies: ['abyssalLantern','tidecrushBrute','coralRipper','drownedCantor'],
    boss: 'oceanLeviathan',
    structures: ['sunkenCathedral', 'tideTemple', 'drownedPalace', 'coralBastion'],
    hazards: ['ripCurrent', 'tidalSurge', 'pressureVent'],
    desc: 'When the sea rose to swallow the old empire, its people did not drown; they learned to breathe the water and kept their coronations underwater. The archipelago above is only the rooftop of a city that stretches for leagues along the seabed, lit by lanternfish and guarded by siren choirs. Sailors trade with both courts of the kingdom and are warned never to answer a voice that calls them by name from below.'
  },

  shadow: {
    id: 'shadow',
    name: 'Kingdom of the Hollow Dusk',
    tagline: 'Where light fears to tread',
    unlockLevel: 12,
    biome: 'shadowlands',
    palette: {
      skyTop: '#07040f',
      skyHorizon: '#4a2b6e',
      fog: '#1b1030',
      ground: '#120b1f',
      rock: '#2a1c3f',
      accent: '#a45cff',
      water: '#2b1a4a'
    },
    terrain: { amplitude: 38, roughness: 0.6, waterLevel: -18, plateaus: 0.45 },
    hasWater: false,
    weather: 'mist',
    dayCycle: {
      sunColor: '#b9a8ff',
      sunIntensity: 0.7,
      ambient: '#241638',
      ambientIntensity: 0.35,
      starDensity: 0.5
    },
    music: { scale: 'locrian', tempo: 70, mood: 'eerie', root: 38 },
    props: ['voidObelisk', 'graveSpire', 'shadowWell', 'bonePillar', 'nightBloom', 'cursedStatue'],
    enemies: ['umbralRavager','bloodmoonHuntress','gravemarrowGhoul','nocturneVeilweaver'],
    boss: 'shadowDemonKing',
    structures: ['cryptOfEchoes', 'blackenedTower', 'shadowAltar', 'mausoleumGate'],
    hazards: ['voidRift', 'shadowSnare', 'lifeDrainPool'],
    desc: 'No sunrise has reached the hollow lands in living memory, only a dusk that deepens by degrees as the centuries pass. Its nobility rule from tombs they built while still breathing, and the mist that pools in the streets remembers every foot that has ever passed through it. The people here do not speak of death as an ending; in the Hollow Dusk it is merely a change of address.'
  },

  sky: {
    id: 'sky',
    name: 'Kingdom Above the Clouds',
    tagline: 'The horizon has no end',
    unlockLevel: 15,
    biome: 'skyIslands',
    palette: {
      skyTop: '#3f8fe0',
      skyHorizon: '#ffe9b0',
      fog: '#dfeaff',
      ground: '#cfd8e6',
      rock: '#9fb0c6',
      accent: '#ffd166',
      water: '#63b8ef'
    },
    terrain: { amplitude: 40, roughness: 0.35, waterLevel: -10, plateaus: 0.7 },
    hasWater: true,
    weather: 'aurora',
    dayCycle: {
      sunColor: '#fff3c4',
      sunIntensity: 1.6,
      ambient: '#bcd4f0',
      ambientIntensity: 0.65,
      starDensity: 0.35
    },
    music: { scale: 'ionian', tempo: 96, mood: 'regal', root: 52 },
    props: ['sunObelisk', 'windmillTower', 'featherBanner', 'floatingBell', 'cloudSpire'],
    enemies: ['nimbusSylph','aetherstormManta','sunpiercerSentinel','voidwingSeraph'],
    boss: 'celestialPhoenix',
    structures: ['sunspirePalace', 'cloudTemple', 'aerieRuins', 'celestialObservatory'],
    hazards: ['gustShear', 'sunflare', 'thunderArc'],
    desc: 'The isles of the upper air drift on currents no chart can pin, held aloft by bells whose ringing keeps the stone from falling. At their centre stands the Sunspire Palace, where the court holds session with the horizon on every side and no wall has ever needed a gate. Those born above the clouds look down on the lower kingdoms as a map looks down on the road it describes.'
  },

  dragon: {
    id: 'dragon',
    name: 'Kingdom of the First Wyrm',
    tagline: 'Where dragons rule the ash',
    unlockLevel: 18,
    biome: 'dragonRoost',
    palette: {
      skyTop: '#2a0810',
      skyHorizon: '#d94f36',
      fog: '#4a1620',
      ground: '#38121a',
      rock: '#6e3a2a',
      accent: '#e8a33c',
      water: '#8c1f2f'
    },
    terrain: { amplitude: 44, roughness: 0.75, waterLevel: -8, plateaus: 0.6 },
    hasWater: true,
    weather: 'emberGale',
    dayCycle: {
      sunColor: '#ffb066',
      sunIntensity: 1.3,
      ambient: '#4a1e26',
      ambientIntensity: 0.4,
      starDensity: 0.25
    },
    music: { scale: 'pentatonic', tempo: 118, mood: 'triumphant', root: 45 },
    props: ['dragonBoneArch', 'bronzeStatue', 'hoardMound', 'scalePillar', 'ashenNest'],
    enemies: ['ridgeclawDrake','astralWyrmSovereign'],
    boss: 'fallenElementalGod',
    structures: ['wyrmThroneHall', 'dragonsRoost', 'hoardVault', 'ashenColiseum'],
    hazards: ['dragonfireVent', 'moltenTide', 'wingGust'],
    desc: 'Long before the other kingdoms drew their borders, the First Wyrm made a throne of the caldera and dared the world to object. Its descendants still hold the high roosts, trading counsel for tribute and burning, without ceremony, anything that refuses both. The bronze statues scattered across the ash plains were once kings who came to negotiate; the dragons remember every one of them.'
  }
};
