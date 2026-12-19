// ============================================================
// validate.mjs — cross-reference every data table and verify
//                the whole import graph resolves.
// Run: node tools/validate.mjs
// ============================================================
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let errors = 0;
let warnings = 0;
const err = (m) => { errors++; console.log('  ✗ ' + m); };
const warn = (m) => { warnings++; console.log('  ⚠ ' + m); };
const ok = (m) => console.log('  ✓ ' + m);

// -----------------------------------------------------------
// 1. data tables
// -----------------------------------------------------------
const { ELEMENTS, ELEMENT_IDS, abilitiesOf } = await import('../js/data/elements.js');
const { HEROES, HERO_BY_ID, isHeroUnlocked, heroStatsAt } = await import('../js/data/heroes.js');
const { ENEMIES } = await import('../js/data/enemies.js');
const { KINGDOMS, KINGDOM_ORDER } = await import('../js/data/kingdoms.js');
const { QUESTS } = await import('../js/data/quests.js');
const { NPCS } = await import('../js/data/npc.js');
// ITEMS lives inside js/main.js (not exported) — parse it for cross-refs
const MAIN_SRC = readFileSync(join(ROOT, 'js', 'main.js'), 'utf8');
const ITEMS_BLOCK = MAIN_SRC.slice(MAIN_SRC.indexOf('const ITEMS = {'), MAIN_SRC.indexOf('\n};', MAIN_SRC.indexOf('const ITEMS = {')));
const hasItem = (id) => new RegExp('^\\s*' + id + ':\\s*\\{', 'm').test(ITEMS_BLOCK);
const { BOSSES, BOSS_ORDER, BOSS_IDS } = await import('../js/data/bosses.js');

console.log('\n== counts ==');
const expect = (label, got, want) => (got === want ? ok(`${label}: ${got}`) : err(`${label}: ${got}, expected ${want}`));
expect('elements', ELEMENT_IDS.length, 15);
expect('heroes', HEROES.length, 12);
expect('enemies', Object.keys(ENEMIES).length, 30);
expect('kingdoms', Object.keys(KINGDOMS).length, 8);
expect('bosses', BOSS_IDS.length, 10);
expect('quests', Object.keys(QUESTS).length, 24);

// -----------------------------------------------------------
console.log('\n== abilities (15 x 6, all executor-supported) ==');
const SUPPORTED = new Set(['melee', 'meleeDash', 'projectile', 'spread', 'beam', 'charge', 'aoe',
  'groundAoe', 'field', 'dash', 'blink', 'buff', 'shield', 'heal', 'summon', 'clone', 'wall',
  'turret', 'meteor', 'pull', 'chain', 'transform']);
let abCount = 0;
for (const id of ELEMENT_IDS) {
  const a = ELEMENTS[id].abilities;
  for (const slot of ['basic', 'heavy', 's1', 's2', 's3', 'ult']) {
    const ab = a[slot];
    if (!ab) { err(`${id}.${slot} missing`); continue; }
    abCount++;
    if (!SUPPORTED.has(ab.type)) err(`${id}.${slot} (${ab.id}) unsupported type "${ab.type}"`);
    if (ab.dmg == null && !['buff', 'shield', 'heal'].includes(ab.type)) warn(`${id}.${slot} has no dmg`);
    if (ab.cd == null) warn(`${id}.${slot} has no cd`);
  }
}
expect('total abilities', abCount, 90);

// -----------------------------------------------------------
console.log('\n== heroes ==');
for (const h of HEROES) {
  if (!ELEMENTS[h.element]) err(`hero ${h.id}: unknown element "${h.element}"`);
  if (h.element2 && !ELEMENTS[h.element2]) err(`hero ${h.id}: unknown element2 "${h.element2}"`);
  if (!h.stats || !h.growth) err(`hero ${h.id}: missing stats/growth`);
  else {
    const s = heroStatsAt(h, 10);
    if (!(s.hp > 0 && s.atk > 0 && s.mp > 0)) err(`hero ${h.id}: bad stats at lv10`);
  }
  const st = { level: 1, unlockedHeroes: [] };
  if (!isHeroUnlocked(h, st) && !h.unlock) err(`hero ${h.id}: locked with no unlock rule`);
  for (const k of ['id', 'name', 'title', 'role', 'glyph', 'weapon', 'build', 'lore', 'quote']) {
    if (!h[k]) warn(`hero ${h.id}: missing "${k}"`);
  }
}
// default hero must be unlocked at level 1
const def = { level: 1, unlockedHeroes: ['kael'] };
if (!isHeroUnlocked(HERO_BY_ID.kael, def)) err('default hero kael not unlocked');

// -----------------------------------------------------------
console.log('\n== kingdoms ==');
for (const id of Object.keys(KINGDOMS)) {
  const k = KINGDOMS[id];
  for (const e of k.enemies || []) if (!ENEMIES[e]) err(`kingdom ${id}: unknown enemy "${e}"`);
  if (!BOSSES[k.boss]) err(`kingdom ${id}: unknown boss "${k.boss}"`);
  else if (!BOSS_ORDER.includes(k.boss)) warn(`kingdom ${id}: boss "${k.boss}" not in BOSS_ORDER`);
  if (!k.structures || !k.structures.length) warn(`kingdom ${id}: no structures`);
  if (!k.palette) err(`kingdom ${id}: no palette`);
}
// every enemy referenced by some kingdom?
const usedEnemies = new Set(Object.values(KINGDOMS).flatMap((k) => k.enemies || []));
for (const id of Object.keys(ENEMIES)) if (!usedEnemies.has(id)) warn(`enemy "${id}" not placed in any kingdom`);
// every boss is a kingdom boss or in BOSS_ORDER
for (const b of BOSS_IDS) {
  const inKingdom = Object.values(KINGDOMS).some((k) => k.boss === b);
  if (!inKingdom && !BOSS_ORDER.includes(b)) warn(`boss "${b}" appears nowhere`);
}
expect('kingdom order', KINGDOM_ORDER.length, 8);

// -----------------------------------------------------------
console.log('\n== quests ==');
const AI_ARCH = new Set(['rusher', 'brute', 'caster', 'shielded', 'flyer', 'sniper', 'ranged', 'swarm']);
for (const id of Object.keys(QUESTS)) {
  const q = QUESTS[id];
  if (!q.steps || !q.steps.length) { err(`quest ${id}: no steps`); continue; }
  if (q.type === 'main' && !KINGDOMS[q.kingdom]) err(`quest ${id}: unknown kingdom`);
  if (q.type === 'side' && !KINGDOMS[q.kingdom]) warn(`quest ${id}: side quest without kingdom`);
  for (const s of q.steps) {
    if (s.type === 'kill' && !ENEMIES[s.target]) err(`quest ${id}: kill unknown enemy "${s.target}"`);
    if (s.type === 'boss' && !BOSSES[s.target]) err(`quest ${id}: boss "${s.target}" not a boss`);
    if (s.type === 'collect') {
      if (!s.target) err(`quest ${id}: collect with no target`);
      else if (!hasItem(s.target)) err(`quest ${id}: collect item "${s.target}" is not defined in ITEMS`);
      else if (!s.count || s.count < 1) err(`quest ${id}: collect step with bad count`);
    }
    if (s.type === 'reach') {
      const k = KINGDOMS[q.kingdom];
      if (k && !(k.structures || []).includes(s.target)) err(`quest ${id}: reach target "${s.target}" not in kingdom structures`);
    }
    if (s.type === 'talk') {
      const npc = NPCS[s.target];
      if (!npc) err(`quest ${id}: talk target "${s.target}" has no NPC in npc.js`);
      else {
        if (npc.quest !== id) err(`quest ${id}: NPC "${s.target}" is bound to quest "${npc.quest}"`);
        if (npc.kingdom !== q.kingdom) err(`quest ${id}: NPC "${s.target}" lives in "${npc.kingdom}", quest kingdom is "${q.kingdom}"`);
        if (!KINGDOMS[npc.kingdom]) err(`quest ${id}: NPC "${s.target}" kingdom "${npc.kingdom}" does not exist`);
        for (const stg of ['idle', 'open', 'ready', 'done']) {
          const lines = npc.dialogue && npc.dialogue[stg];
          if (!Array.isArray(lines) || !lines.length) err(`quest ${id}: NPC "${s.target}" missing "${stg}" dialogue`);
          else if (lines.some((l) => !l || typeof l.text !== 'string' || !l.text.trim())) err(`quest ${id}: NPC "${s.target}" "${stg}" dialogue has an empty line`);
        }
      }
    }
  }
  if (!q.rewards) warn(`quest ${id}: no rewards`);
}

// -----------------------------------------------------------
console.log('\n== enemies ==');
const MODEL_KINDS = new Set(['humanoid', 'beast', 'serpent', 'blob', 'flyer']);
for (const id of Object.keys(ENEMIES)) {
  const e = ENEMIES[id];
  if (!AI_ARCH.has(e.ai)) err(`enemy ${id}: unknown ai "${e.ai}"`);
  if (!e.stats) { err(`enemy ${id}: no stats`); continue; }
  for (const s of ['hp', 'dmg', 'speed', 'xp', 'gold']) {
    if (!(e.stats[s] >= 0)) err(`enemy ${id}: bad stats.${s}`);
  }
  if (!e.model) err(`enemy ${id}: no model`);
  else if (e.model.kind && !MODEL_KINDS.has(e.model.kind)) warn(`enemy ${id}: unusual model kind "${e.model.kind}"`);
  if (!['common', 'elite', 'miniboss'].includes(e.tier)) err(`enemy ${id}: bad tier "${e.tier}"`);
}

// -----------------------------------------------------------
console.log('\n== bosses ==');
const PHASE_FIELDS = ['hpFrom', 'hpTo', 'atkMul', 'speedMul', 'banner'];
const MOVE_TYPES = new Set(['melee', 'charge', 'volley', 'beam', 'slam', 'zone', 'summon', 'meteor', 'wave', 'laser', 'clone']);
for (const id of BOSS_IDS) {
  const b = BOSSES[id];
  if (!b.phases || b.phases.length < 2) warn(`boss ${id}: fewer than 2 phases`);
  else {
    let prev = 1;
    for (const [i, p] of b.phases.entries()) {
      for (const f of ['hpFrom', 'hpTo', 'atkMul', 'speedMul']) if (p[f] == null) err(`boss ${id} phase ${i}: missing ${f}`);
      if (i > 0 && !p.banner) warn(`boss ${id} phase ${i}: no banner`);
      if (p.hpTo > prev + 1e-6) err(`boss ${id} phase ${i}: hpTo ${p.hpTo} > previous ${prev}`);
      prev = p.hpTo;
    }
    if (b.phases[0].hpFrom !== 1) warn(`boss ${id}: phase 0 hpFrom = ${b.phases[0].hpFrom}`);
    if (b.phases[b.phases.length - 1].hpTo !== 0) warn(`boss ${id}: last phase hpTo = ${b.phases[b.phases.length - 1].hpTo}`);
  }
  for (const [name, mv] of Object.entries(b.moves || {})) {
    if (!MOVE_TYPES.has(mv.type)) err(`boss ${id} move "${name}": unknown type "${mv.type}"`);
  }
  if (!b.moves || !Object.keys(b.moves).length) err(`boss ${id}: no moves`);
  if (!b.intro) warn(`boss ${id}: no intro`);
  if (!b.stats) err(`boss ${id}: no stats`);
}

// -----------------------------------------------------------
console.log('\n== enemy AI archetype coverage ==');
const archCount = {};
for (const e of Object.values(ENEMIES)) archCount[e.ai] = (archCount[e.ai] || 0) + 1;
for (const a of AI_ARCH) if (!archCount[a]) warn(`archetype "${a}" used by no enemy`);
ok('archetypes: ' + Object.entries(archCount).map(([k, v]) => `${k}(${v})`).join(', '));

// -----------------------------------------------------------
// 2. import graph
// -----------------------------------------------------------
console.log('\n== import graph ==');
const jsFiles = [];
const SKIP_DIRS = new Set(['docs', '.git', 'node_modules', '.godot']);
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    if (SKIP_DIRS.has(f)) continue; // the website is validated as its own page below
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f.endsWith('.js') || f.endsWith('.mjs') || f.endsWith('.html')) jsFiles.push(p);
  }
})(ROOT);

let imports = 0;
let broken = 0;
for (const file of jsFiles) {
  const src = readFileSync(file, 'utf8');
  const re = /(?:import|export)[^'"\n]*from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    const spec = m[1] || m[2];
    if (!spec || !spec.startsWith('.')) continue;
    imports++;
    const target = resolve(dirname(file), spec);
    if (!existsSync(target)) { broken++; err(`broken import in ${file.replace(ROOT + '/', '')}: ${spec}`); }
  }
}
if (!broken) ok(`${imports} relative imports all resolve`);

// html references
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const u = m[1];
  if (u.startsWith('http') || u.startsWith('#') || u.startsWith('data:')) continue;
  if (!existsSync(resolve(ROOT, u))) err(`index.html references missing file: ${u}`);
}
ok('index.html references checked');

// -----------------------------------------------------------
// 3a. DOM ids referenced from JS exist in index.html
// -----------------------------------------------------------
console.log('\n== dom id coverage ==');
const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
const jsIdRefs = new Set();
for (const file of jsFiles.filter((f) => f.endsWith('.js') && !f.includes('tools'))) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/getElementById\(\s*'([^']+)'\s*\)/g)) jsIdRefs.add(m[1]);
  for (const m of src.matchAll(/\$\(\s*'([^']+)'\s*\)/g)) jsIdRefs.add(m[1]);
  for (const m of src.matchAll(/(?:this\.)?D\[\s*'([^']+)'\s*\]/g)) jsIdRefs.add(m[1]);
}
// ids listed in the UI constructor array
const uiSrc2 = readFileSync(join(ROOT, 'js/ui/ui.js'), 'utf8');
const idsBlock = uiSrc2.match(/const ids = \[([\s\S]*?)\];/);
if (idsBlock) for (const m of idsBlock[1].matchAll(/'([^']+)'/g)) jsIdRefs.add(m[1]);
const missingIds = [...jsIdRefs].filter((i) => !htmlIds.has(i) && !i.includes('$') && !i.includes('{'));
if (missingIds.length) err('JS references ids missing from index.html: ' + missingIds.join(', '));
else ok(`${jsIdRefs.size} dom ids all present in index.html`);

// -----------------------------------------------------------
// 3. css classes used by ui.js exist in style.css
// -----------------------------------------------------------
console.log('\n== css class coverage ==');const css = readFileSync(join(ROOT, 'css/style.css'), 'utf8');
const uiSrc = readFileSync(join(ROOT, 'js/ui/ui.js'), 'utf8');
const cssClasses = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
// fragments that come from splitting template expressions, not real classes
const JS_TOKENS = new Set(['can', 'has', 'ok', 'unlocked', 'locked', 'sel', 'on', 'done', 'ghost', 'danger', 'str']);
const usedClasses = new Set();
for (const m of uiSrc.matchAll(/class="([^"]+)"/g)) {
  for (const c of m[1].split(/\s+/)) if (c && !c.includes('${') && !c.includes('+')) usedClasses.add(c);
}
for (const m of uiSrc.matchAll(/el\('[a-z]+',\s*'([^']+)'/g)) {
  for (const c of m[1].split(/\s+/)) if (c && !c.includes('$')) usedClasses.add(c);
}
const missing = [...usedClasses].filter((c) => /^[a-zA-Z][\w-]*$/.test(c) && !cssClasses.has(c) && !JS_TOKENS.has(c));
const junk = [...usedClasses].filter((c) => !/^[a-zA-Z][\w-]*$/.test(c));if (missing.length) warn('classes used in ui.js with no CSS rule: ' + missing.join(', '));
else ok(`all ${usedClasses.size - junk.length} ui.js classes have CSS`);

// -----------------------------------------------------------
// 3b. website (docs/) — its own page: refs, ids, embedded game
// -----------------------------------------------------------
console.log('\n== website (docs/) ==');
const docsIndex = join(ROOT, 'docs', 'index.html');
if (!existsSync(docsIndex)) {
  warn('docs/index.html not found — website checks skipped');
} else {
  const dhtml = readFileSync(docsIndex, 'utf8');
  const docsRoot = join(ROOT, 'docs');
  let docRefs = 0, docBroken = 0;
  for (const m of dhtml.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = m[1];
    if (u.startsWith('http') || u.startsWith('#') || u.startsWith('data:')) continue;
    docRefs++;
    if (!existsSync(resolve(docsRoot, u.split('?')[0]))) { docBroken++; err(`docs/index.html references missing file: ${u}`); }
  }
  if (!docBroken) ok(`${docRefs} docs/index.html references checked`);

  const dIds = new Set([...dhtml.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const siteJs = join(ROOT, 'docs', 'js', 'site.js');
  const missingSite = [];
  if (existsSync(siteJs)) {
    const src = readFileSync(siteJs, 'utf8');
    const refs = new Set();
    for (const m of src.matchAll(/getElementById\(\s*'([^']+)'\s*\)/g)) refs.add(m[1]);
    for (const m of src.matchAll(/\$\(\s*'#([A-Za-z0-9_-]+)'\s*\)/g)) refs.add(m[1]);
    for (const id of refs) if (!dIds.has(id)) missingSite.push('#' + id);
  }
  if (missingSite.length) err('site.js references ids missing from docs/index.html: ' + missingSite.join(', '));
  else ok(`site.js dom ids all present (${dIds.size} ids on the page)`);

  const gameIndex = join(ROOT, 'docs', 'game', 'index.html');
  if (!existsSync(gameIndex)) err('docs/game/index.html missing — the Play Online embed has no game');
  else {
    const ghtml = readFileSync(gameIndex, 'utf8');
    let gBroken = 0;
    for (const m of ghtml.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const u = m[1];
      if (u.startsWith('http') || u.startsWith('#') || u.startsWith('data:')) continue;
      if (!existsSync(resolve(join(ROOT, 'docs', 'game'), u.split('?')[0]))) { gBroken++; err(`docs/game/index.html references missing file: ${u}`); }
    }
    if (!gBroken) ok('embedded game references checked');
    if (!existsSync(join(ROOT, 'index.html')) || readFileSync(join(ROOT, 'index.html'), 'utf8') !== ghtml)
      err('docs/game/index.html is out of sync with the game at index.html — re-copy the game into docs/game/');
    else ok('embedded game matches the tested source build');
  }

  const siteCss = join(ROOT, 'docs', 'css', 'site.css');
  if (existsSync(siteCss)) {
    const cssSrc = readFileSync(siteCss, 'utf8');
    const cls = new Set([...cssSrc.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
    const used = new Set();
    for (const m of dhtml.matchAll(/class="([^"]+)"/g)) for (const c of m[1].split(/\s+/)) if (c && !c.includes('${')) used.add(c);
    const missCls = [...used].filter((c) => /^[a-zA-Z][\w-]*$/.test(c) && !cls.has(c));
    if (missCls.length) warn('classes used in docs/index.html with no site.css rule: ' + missCls.join(', '));
    else ok(`all ${used.size} site classes have CSS`);
  }
}

// -----------------------------------------------------------
console.log(`\n${errors} errors, ${warnings} warnings\n`);
process.exit(errors ? 1 : 0);
