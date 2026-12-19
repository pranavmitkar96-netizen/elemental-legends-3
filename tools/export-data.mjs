// ============================================================
// export-data.mjs — dumps every data table to JSON so other
// runtimes (Godot 4 / Android build, tooling, translators)
// consume the exact same content the game runs on.
//
//   node tools/export-data.mjs        →  data/*.json
// ============================================================
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ELEMENTS, ELEMENT_IDS, REACTIONS } from '../js/data/elements.js';
import { HEROES, DEFAULT_HERO } from '../js/data/heroes.js';
import { ENEMIES } from '../js/data/enemies.js';
import { BOSSES, BOSS_ORDER } from '../js/data/bosses.js';
import { KINGDOMS, KINGDOM_ORDER } from '../js/data/kingdoms.js';
import { QUESTS } from '../js/data/quests.js';
import { NPCS } from '../js/data/npc.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'data');
mkdirSync(outDir, { recursive: true });

const bundle = {
  meta: {
    game: "ELEMENTAL LEGENDS: RISE OF THE GODS",
    exported: new Date().toISOString().slice(0, 10),
    counts: {
      elements: ELEMENT_IDS.length,
      abilities: ELEMENT_IDS.reduce((n, k) => n + Object.keys(ELEMENTS[k].abilities).length, 0),
      heroes: HEROES.length,
      enemies: Object.keys(ENEMIES).length,
      bosses: BOSS_ORDER.length,
      kingdoms: KINGDOM_ORDER.length,
      quests: Object.keys(QUESTS).length,
      npcs: Object.keys(NPCS).length,
    },
  },
  elements: ELEMENTS,
  reactions: REACTIONS,
  heroes: HEROES,
  defaultHero: DEFAULT_HERO,
  enemies: ENEMIES,
  bosses: BOSSES,
  bossOrder: BOSS_ORDER,
  kingdoms: KINGDOMS,
  kingdomOrder: KINGDOM_ORDER,
  quests: QUESTS,
  npcs: NPCS,
};

const file = join(outDir, 'game-data.json');
writeFileSync(file, JSON.stringify(bundle, null, 1));
console.log('wrote', file);
console.log('counts:', JSON.stringify(bundle.meta.counts));
