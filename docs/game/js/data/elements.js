// ============================================================
// elements.js — 15 elements x 6 abilities (basic, heavy, 3 specials, ultimate)
// Ability `type` values are consumed by combat/abilities.js:
//   melee, meleeDash, projectile, spread, beam, aoe, groundAoe,
//   dash, buff, summon, wall, turret, meteor, chain, heal, clone,
//   pull, field, transform, shield, blink, rain, charge
// ============================================================

export const ELEMENTS = {
  fire: {
    id: 'fire', name: 'Fire', color: '#ff7a2f', color2: '#ffd76a', icon: '🔥',
    desc: 'Raw combustion. Burns, explodes and engulfs.',
    passive: 'Burn: damaging hits apply a damage-over-time scorch.',
    comboWith: { wind: 'Firestorm', earth: 'Magma Rupture', ice: 'Steam Burst', plasma: 'Solar Flare' },
    abilities: {
      basic: { id: 'fire_basic', name: 'Flame Slash', type: 'melee', dmg: 1.0, cost: 0, cd: 0, range: 2.5, arc: 1.9, windup: .1, dur: .2, recover: .16, stagger: .4, sfx: 'swing', desc: 'A burning horizontal sweep.' },
      heavy: { id: 'fire_heavy', name: 'Ember Cleave', type: 'meleeDash', dmg: 2.1, cost: 0, cd: 1.6, range: 3.2, arc: 2.2, dash: 3.4, windup: .26, dur: .3, recover: .3, stagger: 1.3, knock: 7, sfx: 'swingHeavy', desc: 'Lunge forward and split the ground with fire.' },
      s1: { id: 'fire_s1', name: 'Fireball', type: 'projectile', dmg: 1.5, cost: 14, cd: 3.5, speed: 30, radius: 2.6, pierce: false, homing: 0, count: 1, sfx: 'cast', desc: 'Hurl a rolling ball of flame that detonates.' },
      s2: { id: 'fire_s2', name: 'Flame Tornado', type: 'field', dmg: .55, tick: .35, cost: 24, cd: 8, radius: 5, duration: 5, move: 5, pull: 3.2, sfx: 'cast', desc: 'A spinning column of fire that drags enemies in and burns.' },
      s3: { id: 'fire_s3', name: 'Meteor Shower', type: 'meteor', dmg: 2.4, cost: 34, cd: 11, radius: 3.4, count: 6, delay: .55, spread: 9, sfx: 'meteor', desc: 'Call down six meteors around your target area.' },
      ult: { id: 'fire_ult', name: 'Inferno Dragon', type: 'transform', dmg: 3.6, cost: 100, cd: 40, duration: 10, radius: 7, speed: 1.6, atkMul: 1.75, sfx: 'ultimate', desc: 'Become an avatar of flame. Melee strikes explode and you gain immense power.' },
    },
  },

  ice: {
    id: 'ice', name: 'Ice', color: '#8fe3ff', color2: '#e8fbff', icon: '❄️',
    desc: 'Absolute cold. Shatters, slows and entombs.',
    passive: 'Frostbite: every 3rd hit freezes the enemy briefly.',
    comboWith: { lightning: 'Stormcry', wind: 'Whiteout', water: 'Glacier', shadow: 'Frost Void' },
    abilities: {
      basic: { id: 'ice_basic', name: 'Frost Bite', type: 'melee', dmg: .95, cost: 0, cd: 0, range: 2.4, arc: 1.7, windup: .1, dur: .19, recover: .15, stagger: .4, sfx: 'swing', desc: 'A cutting arc of razor ice.' },
      heavy: { id: 'ice_heavy', name: 'Glacial Smash', type: 'melee', dmg: 2.0, cost: 0, cd: 1.7, range: 3.0, arc: 2.4, windup: .3, dur: .32, recover: .34, stagger: 1.5, knock: 5, sfx: 'swingHeavy', desc: 'Slam the ground and erupt a shelf of ice.' },
      s1: { id: 'ice_s1', name: 'Ice Spear', type: 'projectile', dmg: 1.6, cost: 12, cd: 3, speed: 44, radius: 1.1, pierce: true, homing: 0, count: 1, freeze: .3, sfx: 'cast', desc: 'A piercing lance of condensed frost.' },
      s2: { id: 'ice_s2', name: 'Frozen Wall', type: 'wall', dmg: .8, cost: 20, cd: 9, width: 7, height: 4.5, duration: 6, sfx: 'cast', desc: 'Raise a wall of ice that blocks and damages on contact.' },
      s3: { id: 'ice_s3', name: 'Blizzard', type: 'field', dmg: .5, tick: .4, cost: 26, cd: 9, radius: 8, duration: 6, slow: .45, sfx: 'cast', desc: 'A swirling storm that slows and shreds everything inside.' },
      ult: { id: 'ice_ult', name: 'Absolute Zero', type: 'aoe', dmg: 4.2, cost: 100, cd: 42, radius: 14, freeze: 2.5, sfx: 'ultimate', desc: 'Collapse all heat into a single point — everything nearby is frozen solid.' },
    },
  },

  lightning: {
    id: 'lightning', name: 'Lightning', color: '#ffe45c', color2: '#fffbe0', icon: '⚡',
    desc: 'Instant fury. Speed, chains and paralytic strikes.',
    passive: 'Overcharge: dodging perfectly restores 6 mana.',
    comboWith: { ice: 'Stormcry', water: 'Voltaic Tide', wind: 'Tempest', plasma: 'Supernova' },
    abilities: {
      basic: { id: 'lightning_basic', name: 'Spark Jab', type: 'melee', dmg: .85, cost: 0, cd: 0, range: 2.4, arc: 1.5, windup: .07, dur: .15, recover: .11, stagger: .3, sfx: 'swing', desc: 'A blistering electrified thrust.' },
      heavy: { id: 'lightning_heavy', name: 'Thunder Break', type: 'meleeDash', dmg: 2.0, cost: 0, cd: 1.4, range: 3.4, arc: 2.0, dash: 6, windup: .2, dur: .26, recover: .28, stagger: 1.2, knock: 6, sfx: 'swingHeavy', desc: 'Dash through the enemy in a crack of thunder.' },
      s1: { id: 'lightning_s1', name: 'Thunder Strike', type: 'groundAoe', dmg: 2.2, cost: 18, cd: 5, radius: 4.5, delay: .5, range: 26, sfx: 'thunder', desc: 'Mark the ground and call a bolt from the sky.' },
      s2: { id: 'lightning_s2', name: 'Chain Lightning', type: 'chain', dmg: 1.4, cost: 20, cd: 6, bounces: 5, range: 12, falloff: .82, sfx: 'cast', desc: 'Lightning arcs between up to five foes.' },
      s3: { id: 'lightning_s3', name: 'Lightning Dash', type: 'dash', dmg: 1.3, cost: 14, cd: 4.5, distance: 14, radius: 2.6, iFrames: .45, sfx: 'dodge', desc: 'Become lightning and reappear far ahead, shocking everything crossed.' },
      ult: { id: 'lightning_ult', name: 'Judgment Storm', type: 'field', dmg: 1.15, tick: .3, cost: 100, cd: 45, radius: 13, duration: 8, bolts: 3, sfx: 'ultimate', desc: 'The sky opens. Bolts fall continuously on every foe in range.' },
    },
  },

  water: {
    id: 'water', name: 'Water', color: '#39c9ff', color2: '#d6f6ff', icon: '🌊',
    desc: 'The endless tide. Flowing strikes, surges and restoration.',
    passive: 'Tidecalling: healing effects are 20% stronger.',
    comboWith: { ice: 'Glacier', lightning: 'Voltaic Tide', nature: 'Tsunami', shadow: 'Abyss' },
    abilities: {
      basic: { id: 'water_basic', name: 'Tide Slash', type: 'melee', dmg: .95, cost: 0, cd: 0, range: 2.6, arc: 1.8, windup: .09, dur: .19, recover: .14, stagger: .35, sfx: 'swing', desc: 'A flowing crescent of pressurised water.' },
      heavy: { id: 'water_heavy', name: 'Riptide', type: 'meleeDash', dmg: 2.0, cost: 0, cd: 1.5, range: 3.2, arc: 2.1, dash: 4.5, windup: .22, dur: .3, recover: .3, stagger: 1.2, knock: 6, sfx: 'swingHeavy', desc: 'Surge forward like a breaking wave.' },
      s1: { id: 'water_s1', name: 'Water Dragon', type: 'projectile', dmg: 1.9, cost: 20, cd: 6, speed: 24, radius: 3.2, pierce: true, homing: 3.4, count: 1, sfx: 'cast', desc: 'A coiling dragon of water seeks the nearest foe.' },
      s2: { id: 'water_s2', name: 'Tidal Wave', type: 'field', dmg: .8, tick: .4, cost: 24, cd: 8, radius: 5, duration: 3.5, move: 14, push: 8, sfx: 'cast', desc: 'A wall of water surges forward, hurling enemies back.' },
      s3: { id: 'water_s3', name: 'Healing Rain', type: 'heal', dmg: 0, heal: 34, tick: 1, cost: 30, cd: 12, radius: 8, duration: 6, sfx: 'heal', desc: 'Rain falls on you and allies, mending wounds over time.' },
      ult: { id: 'water_ult', name: 'Maelstrom', type: 'field', dmg: 1.3, tick: .35, cost: 100, cd: 44, radius: 12, duration: 7, pull: 9, sfx: 'ultimate', desc: 'Tear the sea into a vortex that drags every foe to the centre.' },
    },
  },

  wind: {
    id: 'wind', name: 'Wind', color: '#c9ffe6', color2: '#ffffff', icon: '🌪️',
    desc: 'Unseen blades. Unmatched speed and air control.',
    passive: 'Tailwind: movement speed +8%, dodge costs less stamina.',
    comboWith: { fire: 'Firestorm', ice: 'Whiteout', lightning: 'Tempest', nature: 'Pollen Storm' },
    abilities: {
      basic: { id: 'wind_basic', name: 'Gale Cut', type: 'melee', dmg: .8, cost: 0, cd: 0, range: 2.7, arc: 2.0, windup: .07, dur: .14, recover: .1, stagger: .3, sfx: 'swing', desc: 'Three near-invisible slashes in one breath.' },
      heavy: { id: 'wind_heavy', name: 'Cyclone Kick', type: 'melee', dmg: 1.9, cost: 0, cd: 1.3, range: 3.0, arc: 3.0, windup: .2, dur: .28, recover: .26, stagger: 1.1, knock: 8, sfx: 'swingHeavy', desc: 'A spinning kick that releases a shockwave.' },
      s1: { id: 'wind_s1', name: 'Air Blades', type: 'spread', dmg: 1.15, cost: 12, cd: 3.2, count: 4, spread: .34, speed: 38, radius: 1.4, pierce: true, sfx: 'cast', desc: 'Fan of crescent blades scything forward.' },
      s2: { id: 'wind_s2', name: 'Tornado', type: 'field', dmg: .6, tick: .3, cost: 20, cd: 7.5, radius: 5, duration: 5, move: 8, pull: 4.5, lift: 3, sfx: 'cast', desc: 'A travelling tornado that lifts foes off their feet.' },
      s3: { id: 'wind_s3', name: 'Aerial Step', type: 'dash', dmg: .9, cost: 10, cd: 3.5, distance: 16, radius: 1.8, iFrames: .4, air: true, sfx: 'dodge', desc: 'Ride the wind — a long dash that can cross gaps.' },
      ult: { id: 'wind_ult', name: 'Tempest God', type: 'transform', dmg: 3.0, cost: 100, cd: 40, duration: 11, radius: 6, speed: 1.9, atkMul: 1.6, sfx: 'ultimate', desc: 'Ascend into living wind — extreme speed and cutting aura.' },
    },
  },

  earth: {
    id: 'earth', name: 'Earth', color: '#d2a46a', color2: '#ffe6c4', icon: '🪨',
    desc: 'Unbreakable stone. Pillars, quakes and living armour.',
    passive: 'Bedrock: +15% defence while standing still.',
    comboWith: { fire: 'Magma Rupture', nature: 'Overgrowth', ice: 'Permafrost', shadow: 'Canyon' },
    abilities: {
      basic: { id: 'earth_basic', name: 'Stone Fist', type: 'melee', dmg: 1.1, cost: 0, cd: 0, range: 2.3, arc: 1.6, windup: .12, dur: .22, recover: .18, stagger: .6, sfx: 'swing', desc: 'A weighty haymaker of compacted rock.' },
      heavy: { id: 'earth_heavy', name: 'Fissure', type: 'groundAoe', dmg: 2.2, cost: 0, cd: 2.2, radius: 2.4, delay: .35, range: 16, line: true, stagger: 1.4, sfx: 'swingHeavy', desc: 'A crack races outward and erupts beneath the foe.' },
      s1: { id: 'earth_s1', name: 'Rock Pillar', type: 'groundAoe', dmg: 2.0, cost: 16, cd: 5.5, radius: 3.4, delay: .45, range: 20, launch: 9, sfx: 'cast', desc: 'A monolith bursts from the earth, launching foes.' },
      s2: { id: 'earth_s2', name: 'Stone Armour', type: 'shield', dmg: 0, absorb: 120, cost: 22, cd: 12, duration: 8, reflect: .25, sfx: 'cast', desc: 'Encase yourself in living granite that absorbs damage.' },
      s3: { id: 'earth_s3', name: 'Earthquake', type: 'aoe', dmg: 1.7, cost: 26, cd: 9, radius: 11, stagger: 1.6, knock: 6, sfx: 'cast', desc: 'The ground rejects everything standing on it.' },
      ult: { id: 'earth_ult', name: "Mountain's Wrath", type: 'meteor', dmg: 3.4, cost: 100, cd: 46, radius: 4.5, count: 7, delay: .4, spread: 12, launch: 7, sfx: 'ultimate', desc: 'Seven continent-shards rain down and shatter the battlefield.' },
    },
  },

  nature: {
    id: 'nature', name: 'Nature', color: '#7dff9b', color2: '#e5ffe9', icon: '🌿',
    desc: 'Wild growth. Roots, thorns and relentless renewal.',
    passive: 'Verdant: regenerate 1.5% HP every 5 seconds.',
    comboWith: { earth: 'Overgrowth', water: 'Tsunami', wind: 'Pollen Storm', light: 'Sanctuary' },
    abilities: {
      basic: { id: 'nature_basic', name: 'Vine Whip', type: 'melee', dmg: .9, cost: 0, cd: 0, range: 3.2, arc: 1.7, windup: .1, dur: .2, recover: .15, stagger: .4, sfx: 'swing', desc: 'A barbed vine lashes out from range.' },
      heavy: { id: 'nature_heavy', name: 'Thorn Slam', type: 'melee', dmg: 2.05, cost: 0, cd: 1.7, range: 3.0, arc: 2.3, windup: .28, dur: .3, recover: .32, stagger: 1.4, knock: 5, dot: { dmg: 6, dur: 4 }, sfx: 'swingHeavy', desc: 'Drive a fistful of thorns into the ground.' },
      s1: { id: 'nature_s1', name: 'Root Snare', type: 'groundAoe', dmg: 1.1, cost: 16, cd: 6, radius: 5, delay: .4, range: 22, root: 2.4, sfx: 'cast', desc: 'Roots erupt and hold the enemy in place.' },
      s2: { id: 'nature_s2', name: 'Plant Monster', type: 'summon', dmg: 1.4, cost: 26, cd: 14, duration: 14, count: 1, kind: 'treant', hp: 120, sfx: 'cast', desc: 'Awaken a ferocious guardian from the soil.' },
      s3: { id: 'nature_s3', name: 'Healing Bloom', type: 'heal', heal: 42, tick: 1, cost: 24, cd: 11, radius: 7, duration: 4, sfx: 'heal', desc: 'A flower opens at your feet and knits you whole.' },
      ult: { id: 'nature_ult', name: 'Ancient Forest', type: 'field', dmg: 1.1, tick: .5, cost: 100, cd: 46, radius: 13, duration: 9, root: 1.2, heal: 3, sfx: 'ultimate', desc: 'A primordial grove erupts, rooting and reclaiming the land.' },
    },
  },

  shadow: {
    id: 'shadow', name: 'Shadow', color: '#b06cff', color2: '#f0dcff', icon: '🌑',
    desc: 'The space between light. Clones, portals and the void.',
    passive: 'Umbral: +12% damage when striking from behind.',
    comboWith: { ice: 'Frost Void', water: 'Abyss', light: 'Eclipse', bloodmoon: 'Nightshade' },
    abilities: {
      basic: { id: 'shadow_basic', name: 'Dark Slash', type: 'melee', dmg: 1.0, cost: 0, cd: 0, range: 2.5, arc: 1.8, windup: .09, dur: .18, recover: .13, stagger: .4, sfx: 'swing', desc: 'A cut that leaves no light behind it.' },
      heavy: { id: 'shadow_heavy', name: 'Void Cut', type: 'meleeDash', dmg: 2.15, cost: 0, cd: 1.5, range: 3.6, arc: 2.0, dash: 5.5, windup: .2, dur: .26, recover: .3, stagger: 1.3, knock: 6, sfx: 'swingHeavy', desc: 'Step through shadow and emerge mid-swing.' },
      s1: { id: 'shadow_s1', name: 'Shadow Clone', type: 'clone', dmg: 1.25, cost: 22, cd: 9, duration: 8, count: 2, hp: 60, sfx: 'cast', desc: 'Two copies of you fight alongside you.' },
      s2: { id: 'shadow_s2', name: 'Dark Portal', type: 'blink', dmg: 1.5, cost: 16, cd: 6, distance: 18, radius: 3.2, sfx: 'portal', desc: 'Fold space — reappear behind your prey with a void burst.' },
      s3: { id: 'shadow_s3', name: 'Void Rip', type: 'aoe', dmg: 2.3, cost: 24, cd: 8, radius: 8, sfx: 'cast', desc: 'Tear a hole in the world around you.' },
      ult: { id: 'shadow_ult', name: 'Shadow Monarch', type: 'transform', dmg: 3.8, cost: 100, cd: 44, duration: 12, radius: 7, speed: 1.5, atkMul: 1.85, sfx: 'ultimate', desc: 'Rule the dark. Every strike is a domain expansion.' },
    },
  },

  light: {
    id: 'light', name: 'Light', color: '#fff4c2', color2: '#ffffff', icon: '✨',
    desc: 'Judgement made visible. Shields, beams and divine fire.',
    passive: 'Radiance: healing received +15%, XP +5%.',
    comboWith: { nature: 'Sanctuary', shadow: 'Eclipse', plasma: 'Corona', cosmic: 'Ascension' },
    abilities: {
      basic: { id: 'light_basic', name: 'Holy Strike', type: 'melee', dmg: 1.05, cost: 0, cd: 0, range: 2.6, arc: 1.8, windup: .1, dur: .2, recover: .16, stagger: .5, sfx: 'swing', desc: 'A radiant arc that sears the wicked.' },
      heavy: { id: 'light_heavy', name: 'Radiant Smash', type: 'melee', dmg: 2.2, cost: 0, cd: 1.8, range: 3.1, arc: 2.3, windup: .3, dur: .3, recover: .34, stagger: 1.5, knock: 7, sfx: 'swingHeavy', desc: 'Bring down a pillar of daylight.' },
      s1: { id: 'light_s1', name: 'Holy Beam', type: 'beam', dmg: 2.0, cost: 20, cd: 6, range: 40, radius: 1.6, charge: .45, sfx: 'cast', desc: 'A searing lance of light fires straight ahead.' },
      s2: { id: 'light_s2', name: 'Light Shield', type: 'shield', dmg: 0, absorb: 140, cost: 20, cd: 11, duration: 7, reflect: .4, sfx: 'cast', desc: 'A dome of daylight absorbs harm and returns it.' },
      s3: { id: 'light_s3', name: 'Divine Explosion', type: 'aoe', dmg: 2.5, cost: 26, cd: 9, radius: 10, sfx: 'cast', desc: 'Purity detonates outward in every direction.' },
      ult: { id: 'light_ult', name: 'Judgment', type: 'beam', dmg: 4.6, cost: 100, cd: 45, range: 70, radius: 4.5, charge: .9, pierce: true, sfx: 'ultimate', desc: 'A column of judgement falls and sweeps the horizon.' },
    },
  },

  plasma: {
    id: 'plasma', name: 'Plasma', color: '#ff5cf0', color2: '#ffd9fb', icon: '💥',
    desc: 'Ionised matter. Cannons, arcs and annihilation.',
    passive: 'Superconductor: skill cooldowns -6%.',
    comboWith: { lightning: 'Supernova', light: 'Corona', fire: 'Solar Flare', crystal: 'Prism' },
    abilities: {
      basic: { id: 'plasma_basic', name: 'Plasma Whip', type: 'melee', dmg: .95, cost: 0, cd: 0, range: 3.0, arc: 1.9, windup: .09, dur: .18, recover: .13, stagger: .4, sfx: 'swing', desc: 'A lash of superheated ionised gas.' },
      heavy: { id: 'plasma_heavy', name: 'Energy Cannon', type: 'charge', dmg: 3.0, cost: 0, cd: 2.6, range: 45, radius: 2.4, charge: .55, sfx: 'swingHeavy', desc: 'Charge and release a searing plasma lance.' },
      s1: { id: 'plasma_s1', name: 'Plasma Bolt', type: 'projectile', dmg: 1.5, cost: 12, cd: 2.8, speed: 40, radius: 2.2, count: 2, spread: .12, sfx: 'cast', desc: 'Twin bolts of compressed plasma.' },
      s2: { id: 'plasma_s2', name: 'Plasma Explosion', type: 'aoe', dmg: 2.4, cost: 24, cd: 8, radius: 9, sfx: 'cast', desc: 'Your aura destabilises into a spherical blast.' },
      s3: { id: 'plasma_s3', name: 'Overcharge', type: 'buff', dmg: 0, cost: 18, cd: 13, duration: 8, atkMul: 1.5, speedMul: 1.2, sfx: 'cast', desc: 'Run hot: attack and speed surge, defence drops.' },
      ult: { id: 'plasma_ult', name: 'Stellar Ray', type: 'beam', dmg: 4.4, cost: 100, cd: 44, range: 80, radius: 3.6, charge: .8, pierce: true, sweep: true, sfx: 'ultimate', desc: 'A stellar-scale beam that sweeps the entire battlefield.' },
    },
  },

  crystal: {
    id: 'crystal', name: 'Crystal', color: '#7ffff2', color2: '#ffffff', icon: '💎',
    desc: 'Living mineral. Spears, prisms and mirrored wards.',
    passive: 'Resonance: 20% chance to reflect 15% of blocked damage.',
    comboWith: { plasma: 'Prism', earth: 'Geode', ice: 'Shatterpoint', light: 'Aurora' },
    abilities: {
      basic: { id: 'crystal_basic', name: 'Crystal Edge', type: 'melee', dmg: 1.0, cost: 0, cd: 0, range: 2.5, arc: 1.7, windup: .1, dur: .2, recover: .16, stagger: .5, sfx: 'swing', desc: 'A shard of grown crystal used like a blade.' },
      heavy: { id: 'crystal_heavy', name: 'Shard Burst', type: 'spread', dmg: 1.7, cost: 0, cd: 2.0, count: 7, spread: .8, speed: 32, radius: 1.3, pierce: true, sfx: 'swingHeavy', desc: 'Detonate your armour into a shotgun of shards.' },
      s1: { id: 'crystal_s1', name: 'Crystal Spikes', type: 'groundAoe', dmg: 2.1, cost: 18, cd: 6, radius: 4.2, delay: .4, range: 22, launch: 7, sfx: 'cast', desc: 'A ridge of spikes erupts along the ground.' },
      s2: { id: 'crystal_s2', name: 'Reflective Barrier', type: 'shield', dmg: 0, absorb: 110, cost: 20, cd: 11, duration: 7, reflect: .6, sfx: 'cast', desc: 'A faceted ward that bounces projectiles back.' },
      s3: { id: 'crystal_s3', name: 'Prism Beam', type: 'beam', dmg: 2.2, cost: 22, cd: 7, range: 36, radius: 1.4, charge: .35, split: 3, sfx: 'cast', desc: 'A beam that refracts into three lances.' },
      ult: { id: 'crystal_ult', name: 'Crystal Cataclysm', type: 'aoe', dmg: 4.0, cost: 100, cd: 45, radius: 15, launch: 10, sfx: 'ultimate', desc: 'The battlefield itself crystallises and detonates.' },
    },
  },

  gravity: {
    id: 'gravity', name: 'Gravity', color: '#a78bfa', color2: '#efe9ff', icon: '🌀',
    desc: 'The weight of worlds. Wells, crush and weightlessness.',
    passive: 'Mass: knockback taken -30%.',
    comboWith: { cosmic: 'Event Horizon', shadow: 'Singularity', earth: 'Falling Star', plasma: 'Collapse' },
    abilities: {
      basic: { id: 'gravity_basic', name: 'Gravity Punch', type: 'melee', dmg: 1.15, cost: 0, cd: 0, range: 2.6, arc: 1.6, windup: .13, dur: .23, recover: .19, stagger: .7, sfx: 'swing', desc: 'A blow that carries ten times its weight.' },
      heavy: { id: 'gravity_heavy', name: 'Crush', type: 'aoe', dmg: 2.3, cost: 0, cd: 2.4, radius: 8, stagger: 1.6, sfx: 'swingHeavy', desc: 'Double the local gravity in an instant.' },
      s1: { id: 'gravity_s1', name: 'Gravity Field', type: 'field', dmg: .7, tick: .5, cost: 22, cd: 9, radius: 9, duration: 6, pull: 7, slow: .35, sfx: 'cast', desc: 'A well that drags everything toward its centre.' },
      s2: { id: 'gravity_s2', name: 'Float', type: 'pull', dmg: 1.2, cost: 16, cd: 6, radius: 12, lift: 7, duration: 2.6, sfx: 'cast', desc: 'Strip the ground from beneath every foe nearby.' },
      s3: { id: 'gravity_s3', name: 'Gravity Well', type: 'groundAoe', dmg: 2.6, cost: 26, cd: 10, radius: 6, delay: .5, range: 26, pull: 12, sfx: 'cast', desc: 'Collapse space at range and implode anything caught.' },
      ult: { id: 'gravity_ult', name: 'Singularity', type: 'field', dmg: 1.8, tick: .3, cost: 100, cd: 48, radius: 14, duration: 7, pull: 16, sfx: 'ultimate', desc: 'Create a black hole. Nothing escapes, nothing survives.' },
    },
  },

  bloodmoon: {
    id: 'bloodmoon', name: 'Blood Moon', color: '#ff3b6b', color2: '#ffd0da', icon: '🌕',
    desc: 'Crimson omen. Curse, drain and sacrificial power.',
    passive: 'Bloodletter: 8% of damage dealt returns as health.',
    comboWith: { shadow: 'Nightshade', fire: 'Crimson Pyre', light: 'Heretic Sun', cosmic: 'Red Shift' },
    abilities: {
      basic: { id: 'bloodmoon_basic', name: 'Blood Slash', type: 'melee', dmg: 1.05, cost: 0, cd: 0, range: 2.5, arc: 1.8, windup: .1, dur: .2, recover: .15, stagger: .5, sfx: 'swing', desc: 'A crescent of condensed blood.' },
      heavy: { id: 'bloodmoon_heavy', name: 'Crimson Rend', type: 'meleeDash', dmg: 2.3, cost: 0, cd: 1.7, range: 3.5, arc: 2.2, dash: 5, windup: .24, dur: .3, recover: .32, stagger: 1.5, knock: 6, dot: { dmg: 9, dur: 5 }, sfx: 'swingHeavy', desc: 'Tear open a wound that will not close.' },
      s1: { id: 'bloodmoon_s1', name: 'Curse Mark', type: 'groundAoe', dmg: .9, cost: 16, cd: 6, radius: 7, delay: .4, range: 24, dot: { dmg: 12, dur: 6 }, sfx: 'cast', desc: 'Brand the ground — cursed foes take rising damage.' },
      s2: { id: 'bloodmoon_s2', name: 'Blood Drain', type: 'projectile', dmg: 1.7, heal: 60, cost: 20, cd: 7, speed: 28, radius: 1.8, homing: 4, sfx: 'cast', desc: 'A crimson tendril drinks from your victim and feeds you.' },
      s3: { id: 'bloodmoon_s3', name: 'Red Moon Pulse', type: 'aoe', dmg: 2.4, cost: 24, cd: 9, radius: 11, sfx: 'cast', desc: 'The moon answers with a pulse of crimson.' },
      ult: { id: 'bloodmoon_ult', name: 'Blood Moon Eclipse', type: 'transform', dmg: 3.7, cost: 100, cd: 46, duration: 12, radius: 9, speed: 1.4, atkMul: 1.8, healOnHit: .12, sfx: 'ultimate', desc: 'The sky turns red. Every wound you deal becomes a wound you heal.' },
    },
  },

  cosmic: {
    id: 'cosmic', name: 'Cosmic', color: '#9d7bff', color2: '#ffe9c7', icon: '🌌',
    desc: 'Starfire from the void. Novae, orbits and extinction.',
    passive: 'Stardust: ultimate charges 10% faster.',
    comboWith: { gravity: 'Event Horizon', light: 'Ascension', bloodmoon: 'Red Shift', dragon: 'World Serpent' },
    abilities: {
      basic: { id: 'cosmic_basic', name: 'Star Edge', type: 'melee', dmg: 1.1, cost: 0, cd: 0, range: 2.7, arc: 1.8, windup: .1, dur: .2, recover: .16, stagger: .5, sfx: 'swing', desc: 'A blade condensed from a dying star.' },
      heavy: { id: 'cosmic_heavy', name: 'Nebula Crash', type: 'groundAoe', dmg: 2.5, cost: 0, cd: 2.4, radius: 6, delay: .45, range: 20, sfx: 'swingHeavy', desc: 'Drop a fragment of nebula on their position.' },
      s1: { id: 'cosmic_s1', name: 'Star Explosion', type: 'aoe', dmg: 2.6, cost: 24, cd: 8.5, radius: 11, sfx: 'cast', desc: 'Ignite a pocket supernova around you.' },
      s2: { id: 'cosmic_s2', name: 'Cosmic Beam', type: 'beam', dmg: 2.3, cost: 22, cd: 7, range: 50, radius: 1.8, charge: .4, pierce: true, sfx: 'cast', desc: 'A beam of pure background radiation.' },
      s3: { id: 'cosmic_s3', name: 'Orbit Shards', type: 'turret', dmg: 1.4, cost: 20, cd: 10, duration: 8, count: 4, interval: .8, range: 26, sfx: 'cast', desc: 'Four stellar shards orbit you and fire on sight.' },
      ult: { id: 'cosmic_ult', name: 'Big Bang', type: 'aoe', dmg: 5.0, cost: 100, cd: 50, radius: 20, sfx: 'ultimate', desc: 'Recreate the first moment. Everything within range is unmade.' },
    },
  },

  dragon: {
    id: 'dragon', name: 'Dragon', color: '#ff9a3c', color2: '#ffe0b8', icon: '🐉',
    desc: 'The oldest blood. Claws, breath and godhood.',
    passive: 'Wyrmhide: damage taken -8%, stagger immunity while transformed.',
    comboWith: { fire: 'Eternal Flame', cosmic: 'World Serpent', bloodmoon: 'Ancient Hunger', earth: 'Worldbreaker' },
    abilities: {
      basic: { id: 'dragon_basic', name: 'Dragon Claw', type: 'melee', dmg: 1.2, cost: 0, cd: 0, range: 2.9, arc: 2.0, windup: .12, dur: .22, recover: .17, stagger: .6, sfx: 'swing', desc: 'Rake with talons that split steel.' },
      heavy: { id: 'dragon_heavy', name: 'Tail Sweep', type: 'melee', dmg: 2.4, cost: 0, cd: 1.9, range: 4.2, arc: 3.0, windup: .3, dur: .34, recover: .34, stagger: 1.7, knock: 10, sfx: 'swingHeavy', desc: 'A sweeping tail that clears an entire ring.' },
      s1: { id: 'dragon_s1', name: 'Dragon Breath', type: 'beam', dmg: 2.4, cost: 24, cd: 7, range: 32, radius: 3.4, charge: .4, cone: true, sfx: 'cast', desc: 'A cone of annihilating wyrmfire.' },
      s2: { id: 'dragon_s2', name: 'Wyrm Transformation', type: 'transform', dmg: 3.2, cost: 30, cd: 18, duration: 7, radius: 6, speed: 1.5, atkMul: 1.7, sfx: 'cast', desc: 'Take your true form for a short, devastating time.' },
      s3: { id: 'dragon_s3', name: 'Wing Gust', type: 'field', dmg: 1.0, tick: .4, cost: 18, cd: 8, radius: 8, duration: 3, push: 14, lift: 5, sfx: 'cast', desc: 'One beat of the wings and the world is thrown back.' },
      ult: { id: 'dragon_ult', name: 'God Dragon Awakening', type: 'transform', dmg: 4.6, cost: 100, cd: 52, duration: 14, radius: 10, speed: 1.7, atkMul: 2.1, sfx: 'ultimate', desc: 'Awaken the god-blood. The sky itself bows to your roar.' },
    },
  },
};

export const ELEMENT_IDS = Object.keys(ELEMENTS);
export const ELEMENT_LIST = ELEMENT_IDS.map((k) => ELEMENTS[k]);

/** All six ability slots in HUD order. */
export function abilitiesOf(elementId) {
  const e = ELEMENTS[elementId];
  if (!e) return [];
  return ['basic', 'heavy', 's1', 's2', 's3', 'ult'].map((k) => e.abilities[k]);
}

/** elemental reaction lookup */
export function reactionOf(a, b) {
  if (!a || !b || a === b) return null;
  const ea = ELEMENTS[a], eb = ELEMENTS[b];
  if (!ea || !eb) return null;
  return ea.comboWith[b] || eb.comboWith[a] || null;
}

export const REACTIONS = (() => {
  const out = {};
  for (const a of ELEMENT_LIST)
    for (const b of ELEMENT_LIST)
      if (a.id < b.id) {
        const n = reactionOf(a.id, b.id);
        if (n) out[a.id + '+' + b.id] = { name: n, elements: [a.id, b.id] };
      }
  return out;
})();
