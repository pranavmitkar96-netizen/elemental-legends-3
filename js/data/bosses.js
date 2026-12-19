// ============================================================
// bosses.js — 10 unique bosses: multi-phase patterns, weakness,
//              cinematic intro and loot. Patterns are executed
//              by entities/boss.js.
// ============================================================
// move types understood by the boss brain:
//   melee      – sweeping arc in front
//   charge     – telegraphed dash through the player
//   volley     – radial or aimed projectile spray
//   beam       – channeled line/cone breath
//   slam       – ground AOE that erupts after a delay
//   zone       – persistent damaging field placed at a point
//   summon     – spawns minions
//   meteor     – sky strikes around a point
//   wave       – travelling ground ring
//   laser      – rotating sweep beam
//   clone      – spawns illusion copies

const M = (o) => o;

export const BOSSES = {
  ancientFireDragon: {
    id: 'ancientFireDragon', name: 'Vharos', title: 'Ancient Fire Dragon', kingdom: 'fire',
    element: 'fire', weakness: 'ice', resist: 'fire', tier: 'boss',
    stats: { hp: 2600, dmg: 26, speed: 5.4, attackRange: 6.5, aggroRange: 60, xp: 1400, gold: 700 },
    model: { scale: 5.6, body: 'drake', color1: '#a8341b', color2: '#2b0f07', glow: '#ff7a2f', horns: true, wings: true, tail: true, weapon: 'none' },
    vfx: { tint: '#ff7a2f', projectile: 'fire' },
    loot: { materials: { fireEssence: 3, dragonScale: 2 }, chance: 1 },
    intro: { title: 'VHAROS', sub: 'Ancient Fire Dragon · Keeper of the First Seal', duration: 3.4, camera: 'orbit' },
    desc: 'The dragon who burned the first kingdom and has regretted it for ten thousand years. His flames now mostly keep the seal shut.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.66, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'breath', 'slam', 'volley'] },
      { name: 'Phase II', hpFrom: 0.66, hpTo: 0.33, atkMul: 1.22, speedMul: 1.15, moves: ['sweep', 'breath', 'charge', 'meteor', 'volley'], banner: 'THE SKY IGNITES' },
      { name: 'Phase III', hpFrom: 0.33, hpTo: 0, atkMul: 1.5, speedMul: 1.3, moves: ['breath', 'laser', 'meteor', 'charge', 'slam'], banner: 'Vharos Unbound', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.5, windup: 0.75, dur: 0.55, range: 8.5, arc: 2.5, cd: 4.5, knock: 12, tele: 'arc' }),
      breath: M({ type: 'beam', dmg: 1.15, tick: 0.3, windup: 0.9, dur: 2.4, range: 34, radius: 4.2, cd: 8, sweep: 0.7, tele: 'cone' }),
      volley: M({ type: 'volley', dmg: 1.0, windup: 0.6, dur: 0.4, count: 7, speed: 26, radius: 2.4, cd: 6, tele: 'markers' }),
      slam: M({ type: 'slam', dmg: 1.9, windup: 1.0, dur: 0.5, radius: 11, delay: 0.35, cd: 9, knock: 16, tele: 'circle' }),
      charge: M({ type: 'charge', dmg: 2.4, windup: 1.1, dur: 0.9, distance: 44, width: 5, cd: 10, knock: 20, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 2.0, windup: 1.2, dur: 2.2, count: 7, radius: 4.5, delay: 0.6, cd: 12, tele: 'markers' }),
      laser: M({ type: 'laser', dmg: 1.6, tick: 0.25, windup: 1.0, dur: 4.0, range: 60, radius: 3.2, rotate: 1.5, cd: 14, tele: 'line' }),
    },
  },

  frozenTitan: {
    id: 'frozenTitan', name: 'Ymira', title: 'Frozen Titan', kingdom: 'ice',
    element: 'ice', weakness: 'fire', resist: 'ice', tier: 'boss',
    stats: { hp: 3100, dmg: 30, speed: 3.9, attackRange: 7.5, aggroRange: 55, xp: 1600, gold: 800 },
    model: { scale: 6.4, body: 'golem', color1: '#bfe9ff', color2: '#2c5f80', glow: '#8fe3ff', horns: false, wings: false, tail: false, weapon: 'none' },
    vfx: { tint: '#8fe3ff', projectile: 'ice' },
    loot: { materials: { frostShard: 3, crystalShard: 2 }, chance: 1 },
    intro: { title: 'YMIRA', sub: 'Frozen Titan · She Who Buried A Kingdom', duration: 3.4, camera: 'low' },
    desc: 'A titan who froze her own people to save them from the Shadow Dimension, then stood guard over the ice for four millennia without moving.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.6, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'slam', 'volley'] },
      { name: 'Phase II', hpFrom: 0.6, hpTo: 0.28, atkMul: 1.25, speedMul: 1.2, moves: ['sweep', 'slam', 'charge', 'zone', 'volley'], banner: 'THE VEIL CRACKS' },
      { name: 'Phase III', hpFrom: 0.28, hpTo: 0, atkMul: 1.55, speedMul: 1.35, moves: ['slam', 'meteor', 'zone', 'charge', 'laser'], banner: 'Absolute Zero', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.4, windup: 0.8, dur: 0.6, range: 9.5, arc: 2.6, cd: 4.8, knock: 14, tele: 'arc' }),
      slam: M({ type: 'slam', dmg: 2.0, windup: 1.1, dur: 0.6, radius: 13, delay: 0.4, cd: 8.5, knock: 18, freeze: 1.4, tele: 'circle' }),
      volley: M({ type: 'volley', dmg: 1.0, windup: 0.7, dur: 0.5, count: 9, speed: 30, radius: 2.0, cd: 6, tele: 'markers' }),
      charge: M({ type: 'charge', dmg: 2.2, windup: 1.2, dur: 1.0, distance: 36, width: 6, cd: 11, knock: 22, tele: 'line' }),
      zone: M({ type: 'zone', dmg: 1.1, tick: 0.5, windup: 0.9, dur: 6, radius: 8, cd: 12, slow: 0.5, tele: 'circle' }),
      meteor: M({ type: 'meteor', dmg: 1.9, windup: 1.0, dur: 2.4, count: 9, radius: 4.0, delay: 0.5, cd: 13, freeze: 1.0, tele: 'markers' }),
      laser: M({ type: 'laser', dmg: 1.4, tick: 0.3, windup: 1.1, dur: 3.6, range: 55, radius: 2.8, rotate: 1.2, cd: 15, tele: 'line' }),
    },
  },

  thunderGod: {
    id: 'thunderGod', name: 'Raijin Voss', title: 'Thunder God', kingdom: 'thunder',
    element: 'lightning', weakness: 'earth', resist: 'lightning', tier: 'boss',
    stats: { hp: 2400, dmg: 24, speed: 7.2, attackRange: 5.5, aggroRange: 70, xp: 1700, gold: 850 },
    model: { scale: 4.4, body: 'knight', color1: '#3a3f7a', color2: '#12142e', glow: '#ffe45c', horns: true, wings: false, tail: false, weapon: 'spear' },
    vfx: { tint: '#ffe45c', projectile: 'lightning' },
    loot: { materials: { stormCore: 3, starFragment: 1 }, chance: 1 },
    intro: { title: 'RAIJIN VOSS', sub: 'Thunder God · He Who Splits The Sky', duration: 3.2, camera: 'fastOrbit' },
    desc: 'A god who was defeated once and has spent every century since turning his humiliation into speed. He never uses the same attack twice in a row.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.62, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'charge', 'volley'] },
      { name: 'Phase II', hpFrom: 0.62, hpTo: 0.3, atkMul: 1.3, speedMul: 1.3, moves: ['charge', 'laser', 'slam', 'volley'], banner: 'THE STORM ANSWERS' },
      { name: 'Phase III', hpFrom: 0.3, hpTo: 0, atkMul: 1.6, speedMul: 1.55, moves: ['laser', 'meteor', 'charge', 'clone', 'sweep'], banner: 'Divine Judgment', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.35, windup: 0.45, dur: 0.4, range: 7, arc: 2.4, cd: 3.2, knock: 10, tele: 'arc' }),
      charge: M({ type: 'charge', dmg: 2.3, windup: 0.7, dur: 0.7, distance: 52, width: 4.5, cd: 7, knock: 18, tele: 'line' }),
      volley: M({ type: 'volley', dmg: 1.05, windup: 0.5, dur: 0.35, count: 5, speed: 52, radius: 1.6, cd: 4.5, tele: 'markers' }),
      slam: M({ type: 'slam', dmg: 1.8, windup: 0.7, dur: 0.45, radius: 12, delay: 0.25, cd: 8, knock: 14, tele: 'circle' }),
      laser: M({ type: 'laser', dmg: 1.5, tick: 0.22, windup: 0.8, dur: 3.0, range: 65, radius: 2.4, rotate: 2.4, cd: 11, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 1.8, windup: 0.8, dur: 2.0, count: 8, radius: 3.6, delay: 0.4, cd: 12, tele: 'markers' }),
      clone: M({ type: 'clone', dmg: 1.0, windup: 0.9, dur: 0.5, count: 2, cd: 14, tele: 'none' }),
    },
  },

  shadowDemonKing: {
    id: 'shadowDemonKing', name: 'Malachar', title: 'Shadow Demon King', kingdom: 'shadow',
    element: 'shadow', weakness: 'light', resist: 'shadow', tier: 'boss',
    stats: { hp: 2900, dmg: 28, speed: 6.4, attackRange: 6.0, aggroRange: 60, xp: 1900, gold: 950 },
    model: { scale: 5.0, body: 'demon', color1: '#2b1145', color2: '#0b0416', glow: '#b06cff', horns: true, wings: true, tail: true, weapon: 'scythe' },
    vfx: { tint: '#b06cff', projectile: 'shadow' },
    loot: { materials: { shadowDust: 3, voidShard: 2 }, chance: 1 },
    intro: { title: 'MALACHAR', sub: 'Shadow Demon King · He Who Ate A Kingdom', duration: 3.6, camera: 'creep' },
    desc: 'Malachar did not conquer the Shadow Dimension — he consumed it. Every shadow in the world is a piece of him, and he wants the rest back.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.64, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'volley', 'zone'] },
      { name: 'Phase II', hpFrom: 0.64, hpTo: 0.32, atkMul: 1.28, speedMul: 1.2, moves: ['clone', 'sweep', 'charge', 'zone', 'volley'], banner: 'THE DARK REMEMBERS' },
      { name: 'Phase III', hpFrom: 0.32, hpTo: 0, atkMul: 1.6, speedMul: 1.4, moves: ['clone', 'laser', 'meteor', 'slam', 'charge'], banner: 'Night Unending', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.5, windup: 0.55, dur: 0.45, range: 8, arc: 2.5, cd: 3.8, knock: 12, tele: 'arc' }),
      volley: M({ type: 'volley', dmg: 1.1, windup: 0.6, dur: 0.4, count: 6, speed: 34, radius: 2.2, cd: 5.5, homing: 1.2, tele: 'markers' }),
      zone: M({ type: 'zone', dmg: 1.2, tick: 0.45, windup: 0.8, dur: 7, radius: 9, cd: 11, pull: 4, tele: 'circle' }),
      charge: M({ type: 'charge', dmg: 2.3, windup: 0.8, dur: 0.75, distance: 40, width: 5, cd: 9, knock: 16, tele: 'line' }),
      clone: M({ type: 'clone', dmg: 1.1, windup: 1.0, dur: 0.5, count: 3, cd: 13, tele: 'none' }),
      slam: M({ type: 'slam', dmg: 2.0, windup: 0.9, dur: 0.5, radius: 14, delay: 0.35, cd: 10, knock: 18, tele: 'circle' }),
      laser: M({ type: 'laser', dmg: 1.55, tick: 0.26, windup: 0.9, dur: 3.8, range: 58, radius: 3.0, rotate: 1.8, cd: 13, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 1.9, windup: 1.0, dur: 2.2, count: 7, radius: 4.2, delay: 0.5, cd: 12, tele: 'markers' }),
    },
  },

  crystalColossus: {
    id: 'crystalColossus', name: 'Praxil', title: 'Crystal Colossus', kingdom: 'ice',
    element: 'crystal', weakness: 'gravity', resist: 'crystal', tier: 'boss',
    stats: { hp: 3400, dmg: 32, speed: 3.4, attackRange: 8.0, aggroRange: 50, xp: 1800, gold: 900 },
    model: { scale: 6.8, body: 'golem', color1: '#7ffff2', color2: '#123f42', glow: '#d9fffb', horns: false, wings: false, tail: false, weapon: 'none' },
    vfx: { tint: '#7ffff2', projectile: 'crystal' },
    loot: { materials: { crystalShard: 4, starFragment: 1 }, chance: 1 },
    intro: { title: 'PRAXIL', sub: 'Crystal Colossus · The Living Prism', duration: 3.2, camera: 'low' },
    desc: 'A mountain that learned to walk and to refract. Every blow it takes is split into seven smaller blows a moment later.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.6, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'slam', 'volley'] },
      { name: 'Phase II', hpFrom: 0.6, hpTo: 0.28, atkMul: 1.25, speedMul: 1.15, moves: ['sweep', 'zone', 'volley', 'charge'], banner: 'Refraction' },
      { name: 'Phase III', hpFrom: 0.28, hpTo: 0, atkMul: 1.55, speedMul: 1.3, moves: ['laser', 'meteor', 'slam', 'zone'], banner: 'Total Internal Reflection', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.45, windup: 0.85, dur: 0.6, range: 10, arc: 2.7, cd: 5, knock: 15, tele: 'arc' }),
      slam: M({ type: 'slam', dmg: 2.1, windup: 1.2, dur: 0.6, radius: 15, delay: 0.45, cd: 9, knock: 20, tele: 'circle' }),
      volley: M({ type: 'volley', dmg: 1.1, windup: 0.75, dur: 0.5, count: 12, speed: 36, radius: 1.8, cd: 6.5, tele: 'markers' }),
      zone: M({ type: 'zone', dmg: 1.15, tick: 0.5, windup: 1.0, dur: 6, radius: 10, cd: 12, tele: 'circle' }),
      charge: M({ type: 'charge', dmg: 2.4, windup: 1.3, dur: 1.1, distance: 32, width: 7, cd: 12, knock: 24, tele: 'line' }),
      laser: M({ type: 'laser', dmg: 1.5, tick: 0.3, windup: 1.1, dur: 4.2, range: 50, radius: 3.4, rotate: 1.0, cd: 14, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 2.0, windup: 1.1, dur: 2.6, count: 10, radius: 4.5, delay: 0.5, cd: 13, tele: 'markers' }),
    },
  },

  oceanLeviathan: {
    id: 'oceanLeviathan', name: 'Thalassor', title: 'Ocean Leviathan', kingdom: 'ocean',
    element: 'water', weakness: 'lightning', resist: 'water', tier: 'boss',
    stats: { hp: 3200, dmg: 29, speed: 5.8, attackRange: 7.0, aggroRange: 65, xp: 2000, gold: 1000 },
    model: { scale: 6.0, body: 'serpent', color1: '#0f7fa8', color2: '#062f42', glow: '#39c9ff', horns: true, wings: false, tail: true, weapon: 'none' },
    vfx: { tint: '#39c9ff', projectile: 'water' },
    loot: { materials: { abyssPearl: 3, stormCore: 1 }, chance: 1 },
    intro: { title: 'THALASSOR', sub: 'Ocean Leviathan · The Drowned Cathedral\'s Heart', duration: 3.6, camera: 'rise' },
    desc: 'The leviathan did not sink the Ocean Kingdom — it swallowed it, cathedral and all, and has been digesting a civilisation for three thousand years.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.62, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'volley', 'wave'] },
      { name: 'Phase II', hpFrom: 0.62, hpTo: 0.3, atkMul: 1.26, speedMul: 1.2, moves: ['wave', 'charge', 'zone', 'volley'], banner: 'The Tide Turns' },
      { name: 'Phase III', hpFrom: 0.3, hpTo: 0, atkMul: 1.55, speedMul: 1.4, moves: ['wave', 'laser', 'meteor', 'charge', 'slam'], banner: 'Abyssal Wrath', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.45, windup: 0.7, dur: 0.5, range: 9, arc: 2.6, cd: 4.2, knock: 14, tele: 'arc' }),
      volley: M({ type: 'volley', dmg: 1.05, windup: 0.6, dur: 0.4, count: 8, speed: 30, radius: 2.2, cd: 5.5, tele: 'markers' }),
      wave: M({ type: 'wave', dmg: 1.6, windup: 0.9, dur: 3.2, speed: 16, radius: 7, width: 26, cd: 8, knock: 16, tele: 'line' }),
      charge: M({ type: 'charge', dmg: 2.3, windup: 0.9, dur: 0.8, distance: 46, width: 6, cd: 9.5, knock: 20, tele: 'line' }),
      zone: M({ type: 'zone', dmg: 1.15, tick: 0.5, windup: 0.9, dur: 6, radius: 9, cd: 11, pull: 5, tele: 'circle' }),
      slam: M({ type: 'slam', dmg: 2.0, windup: 1.0, dur: 0.55, radius: 13, delay: 0.35, cd: 10, knock: 18, tele: 'circle' }),
      laser: M({ type: 'laser', dmg: 1.5, tick: 0.28, windup: 1.0, dur: 3.6, range: 56, radius: 3.2, rotate: 1.4, cd: 13, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 1.85, windup: 1.0, dur: 2.4, count: 8, radius: 4.2, delay: 0.5, cd: 12, tele: 'markers' }),
    },
  },

  natureBehemoth: {
    id: 'natureBehemoth', name: 'Ossuar', title: 'Nature Behemoth', kingdom: 'nature',
    element: 'nature', weakness: 'fire', resist: 'nature', tier: 'boss',
    stats: { hp: 3600, dmg: 31, speed: 4.2, attackRange: 7.5, aggroRange: 55, xp: 1900, gold: 950 },
    model: { scale: 6.6, body: 'treant', color1: '#2f7a3f', color2: '#1b3320', glow: '#7dff9b', horns: false, wings: false, tail: false, weapon: 'none' },
    vfx: { tint: '#7dff9b', projectile: 'nature' },
    loot: { materials: { vineFiber: 3, elderHeartseed: 2 }, chance: 1 },
    intro: { title: 'OSSUAR', sub: 'Nature Behemoth · The Grove That Walked', duration: 3.4, camera: 'rise' },
    desc: 'A thousand years of forest compacted into one furious body. It is not defending the Kingdom of Nature; it is grieving it.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.63, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'slam', 'summon'] },
      { name: 'Phase II', hpFrom: 0.63, hpTo: 0.3, atkMul: 1.24, speedMul: 1.18, moves: ['sweep', 'zone', 'summon', 'volley'], banner: 'The Roots Rise' },
      { name: 'Phase III', hpFrom: 0.3, hpTo: 0, atkMul: 1.55, speedMul: 1.32, moves: ['slam', 'meteor', 'zone', 'charge', 'summon'], banner: 'Elder Wrath', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.5, windup: 0.9, dur: 0.6, range: 9.5, arc: 2.7, cd: 5, knock: 16, tele: 'arc' }),
      slam: M({ type: 'slam', dmg: 2.1, windup: 1.1, dur: 0.6, radius: 14, delay: 0.4, cd: 8.5, knock: 18, tele: 'circle' }),
      summon: M({ type: 'summon', dmg: 1.0, windup: 1.2, dur: 0.6, count: 3, kind: 'brambleStalker', cd: 14, tele: 'none' }),
      zone: M({ type: 'zone', dmg: 1.2, tick: 0.5, windup: 0.9, dur: 7, radius: 10, cd: 12, root: 1.0, tele: 'circle' }),
      volley: M({ type: 'volley', dmg: 1.1, windup: 0.7, dur: 0.5, count: 9, speed: 28, radius: 2.4, cd: 6.5, tele: 'markers' }),
      charge: M({ type: 'charge', dmg: 2.3, windup: 1.1, dur: 0.9, distance: 34, width: 7, cd: 11, knock: 22, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 1.9, windup: 1.1, dur: 2.6, count: 9, radius: 4.4, delay: 0.5, cd: 13, tele: 'markers' }),
    },
  },

  celestialPhoenix: {
    id: 'celestialPhoenix', name: 'Solvane', title: 'Celestial Phoenix', kingdom: 'sky',
    element: 'light', weakness: 'shadow', resist: 'light', tier: 'boss',
    stats: { hp: 2700, dmg: 27, speed: 8.0, attackRange: 6.0, aggroRange: 80, xp: 2200, gold: 1100 },
    model: { scale: 4.8, body: 'bird', color1: '#fff2c4', color2: '#c98a2a', glow: '#ffd76a', horns: false, wings: true, tail: true, weapon: 'none' },
    vfx: { tint: '#ffd76a', projectile: 'light' },
    loot: { materials: { featherStrand: 3, starFragment: 2 }, chance: 1 },
    intro: { title: 'SOLVANE', sub: 'Celestial Phoenix · She Who Burns And Returns', duration: 3.2, camera: 'fastOrbit' },
    desc: 'Solvane has died forty-one times above the Celestial Sky Kingdom. Each death she remembers, and each return she is angrier about it.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.65, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'volley', 'charge'] },
      { name: 'Phase II', hpFrom: 0.65, hpTo: 0.34, atkMul: 1.3, speedMul: 1.25, moves: ['charge', 'laser', 'meteor', 'volley'], banner: 'Rebirth' },
      { name: 'Phase III', hpFrom: 0.34, hpTo: 0, atkMul: 1.65, speedMul: 1.5, moves: ['laser', 'meteor', 'clone', 'sweep', 'charge'], banner: 'Forty-Second Death', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.4, windup: 0.5, dur: 0.42, range: 7.5, arc: 2.4, cd: 3.6, knock: 12, tele: 'arc' }),
      volley: M({ type: 'volley', dmg: 1.05, windup: 0.55, dur: 0.4, count: 8, speed: 40, radius: 1.8, cd: 5, tele: 'markers' }),
      charge: M({ type: 'charge', dmg: 2.3, windup: 0.75, dur: 0.7, distance: 55, width: 4.5, cd: 8, knock: 17, tele: 'line' }),
      laser: M({ type: 'laser', dmg: 1.5, tick: 0.24, windup: 0.85, dur: 3.4, range: 70, radius: 2.6, rotate: 2.2, cd: 11, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 1.9, windup: 0.9, dur: 2.2, count: 9, radius: 3.8, delay: 0.4, cd: 11, tele: 'markers' }),
      clone: M({ type: 'clone', dmg: 1.0, windup: 0.8, dur: 0.5, count: 2, cd: 14, tele: 'none' }),
    },
  },

  voidDestroyer: {
    id: 'voidDestroyer', name: 'Nihil', title: 'Void Destroyer', kingdom: 'shadow',
    element: 'cosmic', weakness: 'dragon', resist: 'cosmic', tier: 'boss',
    stats: { hp: 3800, dmg: 34, speed: 5.6, attackRange: 7.5, aggroRange: 70, xp: 2600, gold: 1300 },
    model: { scale: 6.2, body: 'wraith', color1: '#160b2e', color2: '#05020d', glow: '#9d7bff', horns: true, wings: true, tail: false, weapon: 'none' },
    vfx: { tint: '#9d7bff', projectile: 'cosmic' },
    loot: { materials: { voidShard: 4, starFragment: 2 }, chance: 1 },
    intro: { title: 'NIHIL', sub: 'Void Destroyer · The Hole Where A Kingdom Was', duration: 3.8, camera: 'creep' },
    desc: 'Nihil is not a creature. It is the absence left behind when the Void Dimension was destroyed — and it has been growing ever since.',
    phases: [
      { name: 'Phase I', hpFrom: 1.0, hpTo: 0.6, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'zone', 'volley'] },
      { name: 'Phase II', hpFrom: 0.6, hpTo: 0.3, atkMul: 1.3, speedMul: 1.2, moves: ['zone', 'clone', 'laser', 'charge'], banner: 'Event Horizon' },
      { name: 'Phase III', hpFrom: 0.3, hpTo: 0, atkMul: 1.7, speedMul: 1.45, moves: ['laser', 'meteor', 'clone', 'slam', 'zone'], banner: 'Unmaking', enraged: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.6, windup: 0.6, dur: 0.48, range: 9, arc: 2.6, cd: 4, knock: 14, tele: 'arc' }),
      zone: M({ type: 'zone', dmg: 1.3, tick: 0.4, windup: 0.85, dur: 7, radius: 11, cd: 10, pull: 7, tele: 'circle' }),
      volley: M({ type: 'volley', dmg: 1.15, windup: 0.6, dur: 0.4, count: 10, speed: 34, radius: 2.4, cd: 5.5, homing: 1.5, tele: 'markers' }),
      clone: M({ type: 'clone', dmg: 1.15, windup: 1.0, dur: 0.5, count: 3, cd: 13, tele: 'none' }),
      laser: M({ type: 'laser', dmg: 1.7, tick: 0.25, windup: 0.9, dur: 4.0, range: 66, radius: 3.0, rotate: 2.0, cd: 12, tele: 'line' }),
      charge: M({ type: 'charge', dmg: 2.5, windup: 0.85, dur: 0.8, distance: 44, width: 6, cd: 9.5, knock: 20, tele: 'line' }),
      slam: M({ type: 'slam', dmg: 2.2, windup: 0.95, dur: 0.55, radius: 16, delay: 0.35, cd: 11, knock: 20, tele: 'circle' }),
      meteor: M({ type: 'meteor', dmg: 2.0, windup: 1.0, dur: 2.4, count: 10, radius: 4.6, delay: 0.45, cd: 12, tele: 'markers' }),
    },
  },

  fallenElementalGod: {
    id: 'fallenElementalGod', name: 'Aetherion', title: 'The Fallen Elemental God', kingdom: 'dragon',
    element: 'dragon', weakness: 'physical', resist: 'all', tier: 'final',
    stats: { hp: 5200, dmg: 38, speed: 6.0, attackRange: 8.0, aggroRange: 90, xp: 4000, gold: 2500 },
    model: { scale: 7.2, body: 'elemental', color1: '#8a2f6b', color2: '#1a0a20', glow: '#ff5cf0', horns: true, wings: true, tail: false, weapon: 'none' },
    vfx: { tint: '#ff5cf0', projectile: 'cosmic' },
    loot: { materials: { starFragment: 4, dragonScale: 3, voidShard: 2 }, chance: 1 },
    intro: { title: 'AETHERION', sub: 'The Fallen Elemental God · He Who Wrote The Seals', duration: 4.2, camera: 'epic' },
    desc: 'The god who divided the elements and sealed them across eight kingdoms — not to protect the world, but to keep it from ever being whole again. The final seal is his own heart.',
    phases: [
      { name: 'Phase I · The Seals', hpFrom: 1.0, hpTo: 0.7, atkMul: 1.0, speedMul: 1.0, moves: ['sweep', 'volley', 'slam', 'summon'] },
      { name: 'Phase II · The Fracture', hpFrom: 0.7, hpTo: 0.4, atkMul: 1.3, speedMul: 1.2, moves: ['laser', 'zone', 'charge', 'meteor', 'clone'], banner: 'EIGHT ELEMENTS, ONE GOD' },
      { name: 'Phase III · The Fall', hpFrom: 0.4, hpTo: 0.18, atkMul: 1.6, speedMul: 1.4, moves: ['laser', 'meteor', 'clone', 'slam', 'wave'], banner: 'Aetherion Unmade' },
      { name: 'Phase IV · Last Light', hpFrom: 0.18, hpTo: 0, atkMul: 2.0, speedMul: 1.6, moves: ['meteor', 'laser', 'charge', 'volley', 'zone'], banner: 'THE GOD FALLS', enraged: true, enrageVfx: true },
    ],
    moves: {
      sweep: M({ type: 'melee', dmg: 1.55, windup: 0.55, dur: 0.45, range: 10, arc: 2.7, cd: 3.6, knock: 16, tele: 'arc' }),
      volley: M({ type: 'volley', dmg: 1.2, windup: 0.6, dur: 0.4, count: 12, speed: 38, radius: 2.4, cd: 5, tele: 'markers' }),
      slam: M({ type: 'slam', dmg: 2.2, windup: 0.9, dur: 0.55, radius: 17, delay: 0.35, cd: 9, knock: 22, tele: 'circle' }),
      summon: M({ type: 'summon', dmg: 1.0, windup: 1.1, dur: 0.6, count: 4, kind: 'emberveilOracle', cd: 15, tele: 'none' }),
      laser: M({ type: 'laser', dmg: 1.75, tick: 0.24, windup: 0.85, dur: 4.2, range: 75, radius: 3.4, rotate: 2.4, cd: 11, tele: 'line' }),
      zone: M({ type: 'zone', dmg: 1.35, tick: 0.4, windup: 0.85, dur: 7, radius: 12, cd: 10, pull: 8, tele: 'circle' }),
      charge: M({ type: 'charge', dmg: 2.6, windup: 0.8, dur: 0.8, distance: 50, width: 7, cd: 9, knock: 24, tele: 'line' }),
      meteor: M({ type: 'meteor', dmg: 2.1, windup: 0.9, dur: 2.6, count: 12, radius: 4.8, delay: 0.4, cd: 11, tele: 'markers' }),
      clone: M({ type: 'clone', dmg: 1.2, windup: 0.9, dur: 0.5, count: 3, cd: 13, tele: 'none' }),
      wave: M({ type: 'wave', dmg: 1.8, windup: 0.85, dur: 3.4, speed: 18, radius: 8, width: 34, cd: 12, knock: 18, tele: 'line' }),
    },
  },
};

/** the 10-boss rotation used by Boss Rush mode */
export const BOSS_ORDER = [
  'ancientFireDragon', 'frozenTitan', 'thunderGod', 'natureBehemoth', 'oceanLeviathan',
  'shadowDemonKing', 'celestialPhoenix', 'crystalColossus', 'voidDestroyer', 'fallenElementalGod',
];

export const BOSS_IDS = Object.keys(BOSSES);
