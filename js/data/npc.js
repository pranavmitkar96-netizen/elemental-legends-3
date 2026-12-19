// ============================================================
//  npc.js — quest NPCs
//  One NPC per `talk` quest step. They stand beside a structure
//  in their kingdom; walking up and interacting runs a short
//  conversation that completes the talk step.
//
//  dialogue stages (chosen by main.js):
//    idle  — quest not active
//    open  — quest active, but earlier steps are not finished yet
//    ready — the talk step is the current step (talk now)
//    done  — the talk step is finished
// ============================================================

export const NPCS = {
  // ---- fire: first step of "Whispers Beneath the Ash" ----
  ashWardenKorv: {
    id: 'ashWardenKorv',
    name: 'Ash-Warden Korv',
    title: 'Watcher of the Caldera Rim',
    kingdom: 'fire',
    quest: 'q_fire_side_2',
    structure: 1, // stands beside the kingdom's second structure
    build: {
      height: 1.04, bulk: 1.12, headScale: 1, skin: '#c98a5f',
      hair: 'hood', hairColor: '#2a1a12',
      primary: '#6d2b1c', secondary: '#2b130c', accent: '#ff8a3c', trim: '#d8b78a',
      armor: 'plate', shoulders: 'pauldrons', cape: true, capeColor: '#4a1d12',
      horns: false, glow: '#ff8a3c', wings: false,
    },
    weapon: 'spear',
    dialogue: {
      idle: [
        { who: 'Korv', text: 'The ash fell all night. It spells things, if you watch long enough.' },
        { who: 'Korv', text: 'Sister Melith sent you, did she? The congregation is praying the wrong way again.' },
      ],
      open: [
        { who: 'Korv', text: 'Melith heard names in the falling ash. So did I — and I do not scare easy.' },
        { who: 'Korv', text: 'They are not spirits. Something under the caldera is reading the dead aloud.' },
        { who: 'Korv', text: 'Bring me five ember blooms from the scorched flats. They grow where the ash settles thickest — and where the reading is loudest.' },
      ],
      ready: [
        { who: 'Korv', text: 'You came back. Good. The blooms — do you have them?' },
        { who: 'Korv', text: 'Hold them to the light before you hand them over. If a petal whispers, we are further gone than I thought.' },
      ],
      done: [
        { who: 'Korv', text: 'Still warm. Still singing. I will take these to Melith myself.' },
        { who: 'Korv', text: 'Whatever is reading our dead, it is reading forward now. Walk carefully, outlander.' },
      ],
    },
  },

  // ---- ice: second step of "Ledger of the Frozen Dead" ----
  cryptScribeEdrin: {
    id: 'cryptScribeEdrin',
    name: 'Crypt Scribe Edrin',
    title: 'Keeper of Burial Records',
    kingdom: 'ice',
    quest: 'q_ice_side_2',
    structure: 2,
    build: {
      height: 0.96, bulk: 0.82, headScale: 1.04, skin: '#e9d6c6',
      hair: 'bald', hairColor: '#cfd8e2',
      primary: '#3b5878', secondary: '#141d2c', accent: '#9fe0ff', trim: '#dfeaf5',
      armor: 'robe', shoulders: 'mantle', cape: true, capeColor: '#26374f',
      horns: false, glow: '#9fe0ff', wings: false,
    },
    weapon: 'tome',
    dialogue: {
      idle: [
        { who: 'Edrin', text: 'Three ledgers. Three glaciers. One very tired scribe.' },
        { who: 'Edrin', text: 'Fenwick wants them read in the shrine. I want them found first.' },
      ],
      open: [
        { who: 'Edrin', text: 'The ledgers are out on the ice — the glacier spat them up with the bones.' },
        { who: 'Edrin', text: 'Names that still walk the citadel halls, written by dead hands. Bring me all three and I will read them properly.' },
      ],
      ready: [
        { who: 'Edrin', text: 'All three ledgers? Here. Let me see the bindings… yes, this is the same hand.' },
        { who: 'Edrin', text: 'A name spoken twice cannot stay buried. That is the old rule — and I intend to abuse it.' },
      ],
      done: [
        { who: 'Edrin', text: 'It is done. The shrine has heard its own names, and the ice has gone quiet.' },
        { who: 'Edrin', text: 'You have my thanks, and Fenwick\'s too — though he will deny he was ever worried.' },
      ],
    },
  },

  // ---- nature: third step of "The Sleeping Warden" ----
  groveOracleSyla: {
    id: 'groveOracleSyla',
    name: 'Grove Oracle Syla',
    title: 'Voice of the Heartwood',
    kingdom: 'nature',
    quest: 'q_nature_side_2',
    structure: 3,
    build: {
      height: 1.0, bulk: 0.9, headScale: 1, skin: '#d8b48c',
      hair: 'braids', hairColor: '#cfe6a8',
      primary: '#3f6b3a', secondary: '#16261a', accent: '#a8ff8a', trim: '#e4f2c8',
      armor: 'robe', shoulders: 'mantle', cape: false, capeColor: '#2c4a2a',
      horns: false, glow: '#a8ff8a', wings: false,
    },
    weapon: 'staff',
    dialogue: {
      idle: [
        { who: 'Syla', text: 'The grove counts its own wounds. Three wardens have turned.' },
        { who: 'Syla', text: 'Ranger Odalys speaks well of you. That is rare.' },
      ],
      open: [
        { who: 'Syla', text: 'The corruption does not start in the wardens. It starts in the roots beneath the sanctum.' },
        { who: 'Syla', text: 'Reach the Heartwood Sanctum, break the rogue wardens, and I will tell you what the roots are dreaming.' },
      ],
      ready: [
        { who: 'Syla', text: 'You have walked the sanctum and the wardens are quieter. Now — listen.' },
        { who: 'Syla', text: 'Something below is sleeping with our voices. When it wakes, it will wear them.' },
      ],
      done: [
        { who: 'Syla', text: 'The grove remembers your steps. So do I.' },
        { who: 'Syla', text: 'Take the deep path west, outlander. The roots will hold it a while longer — but only a while.' },
      ],
    },
  },

  // ---- ocean: first step of "Songs of the Sirens" ----
  reefHermit: {
    id: 'reefHermit',
    name: 'The Reef Hermit',
    title: 'Singer Below the Tide',
    kingdom: 'ocean',
    quest: 'q_ocean_side_2',
    structure: 1,
    build: {
      height: 0.94, bulk: 0.95, headScale: 1.06, skin: '#b98f6e',
      hair: 'wild', hairColor: '#7fd8d0',
      primary: '#1f5f6e', secondary: '#0c2530', accent: '#6ff0e6', trim: '#cfeff0',
      armor: 'robe', shoulders: 'mantle', cape: true, capeColor: '#13414c',
      horns: false, glow: '#6ff0e6', wings: false,
    },
    weapon: 'staff',
    dialogue: {
      idle: [
        { who: 'Hermit', text: 'Shh. The reef is rehearsing. It does not like an audience.' },
        { who: 'Hermit', text: 'Corvin wants a verse no siren can improve. Ha. No such verse exists.' },
      ],
      open: [
        { who: 'Hermit', text: 'You want the choir? Then earn the quiet it sings in.' },
        { who: 'Hermit', text: 'Four kelp serpents are fouling the reef mouth, and the sirens will not sing over them. Clear them and the water opens.' },
      ],
      ready: [
        { who: 'Hermit', text: 'The serpents are gone. Hear that? No — you would not yet. Silence has a sound here.' },
        { who: 'Hermit', text: 'The choir will sing for you now. Stand still and let it finish one verse.' },
      ],
      done: [
        { who: 'Hermit', text: 'You heard it. Most surface-folk only hear water.' },
        { who: 'Hermit', text: 'Take the coral shards — the siren who carved them will want them back, and that is her problem.' },
      ],
    },
  },

  // ---- shadow: third step of "Debts of the Bone Knight" ----
  paleConfessor: {
    id: 'paleConfessor',
    name: 'Pale Confessor Mourn',
    title: 'Absolver of Unpaid Debts',
    kingdom: 'shadow',
    quest: 'q_shadow_side_2',
    structure: 2,
    build: {
      height: 1.08, bulk: 0.86, headScale: 1, skin: '#cfc8d6',
      hair: 'hood', hairColor: '#1a1622',
      primary: '#2c2438', secondary: '#100c18', accent: '#b48aff', trim: '#8f86ad',
      armor: 'robe', shoulders: 'mantle', cape: true, capeColor: '#1b1626',
      horns: false, glow: '#b48aff', wings: false,
    },
    weapon: 'scythe',
    dialogue: {
      idle: [
        { who: 'Mourn', text: 'A contract written before the kingdom lost its dawn. It is still being collected.' },
        { who: 'Mourn', text: 'The bone knight walks the crypt. I confess the dead; it collects from them.' },
      ],
      open: [
        { who: 'Mourn', text: 'Five of the ghouls still carry their master\'s ledger. Put them down and the ink stops moving.' },
        { who: 'Mourn', text: 'Then walk to the Crypt of Echoes and read the ledger aloud. Debts spoken aloud are debts forgiven.' },
      ],
      ready: [
        { who: 'Mourn', text: 'The ghouls are silent and you have stood in the crypt. Now the ledger — read it, and let the echoes finish it.' },
        { who: 'Mourn', text: 'Whatever name you find at the bottom, do not whisper it. Say it like you mean to owe it.' },
      ],
      done: [
        { who: 'Mourn', text: 'The debt is settled. The knight will walk no more — tonight, at least.' },
        { who: 'Mourn', text: 'You have a confessor\'s thanks, outlander. It is worth less than gold and lasts considerably longer.' },
      ],
    },
  },
};

export const NPC_LIST = Object.values(NPCS);

/** All talk-step targets that belong to a kingdom. */
export function npcsForKingdom(kingdomId) {
  return NPC_LIST.filter((n) => n.kingdom === kingdomId);
}
