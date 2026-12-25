// ============================================================
// main.js — boot, world loading, game loop, quest/progression
//            glue, game modes, hero switching, settings.
// ============================================================
import * as THREE from '../vendor/three.module.js';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { Save } from './core/save.js';
import { PRESETS, PRESET_ORDER, detectPreset, Adaptive } from './core/quality.js';
import { Timers, makeRng, clamp, clamp01, TAU, uid } from './core/util.js';
import { Vfx } from './core/particles.js';
import { UI } from './ui/ui.js';
import { Terrain, WORLD_SIZE } from './world/terrain.js';
import { Sky } from './world/sky.js';
import { Environment } from './world/environment.js';
import { NPCs } from './world/npc.js';
import { Hero, CameraRig } from './entities/player.js';
import { Enemy } from './entities/enemy.js';
import { Boss } from './entities/boss.js';
import { Combat } from './combat/combat.js';
import { Abilities } from './combat/abilities.js';
import { Projectiles } from './combat/projectiles.js';
import { HEROES, HERO_BY_ID, isHeroUnlocked, heroStatsAt } from './data/heroes.js';
import { ELEMENTS } from './data/elements.js';
import { KINGDOMS, KINGDOM_ORDER } from './data/kingdoms.js';
import { QUESTS } from './data/quests.js';
import { ENEMIES } from './data/enemies.js';
import { BOSSES, BOSS_ORDER } from './data/bosses.js';

// ----------------------------------------------------------
//  item database (materials, gear, quest items)
// ----------------------------------------------------------
const ITEMS = {
  fireEssence: { name: 'Fire Essence', icon: '🔥', type: 'material', rarity: 'Uncommon' },
  frostShard: { name: 'Frost Shard', icon: '❄', type: 'material', rarity: 'Uncommon' },
  stormCore: { name: 'Storm Core', icon: '⚡', type: 'material', rarity: 'Rare' },
  vineFiber: { name: 'Vine Fiber', icon: '🌿', type: 'material', rarity: 'Common' },
  abyssPearl: { name: 'Abyss Pearl', icon: '🫧', type: 'material', rarity: 'Rare' },
  shadowDust: { name: 'Shadow Dust', icon: '🌑', type: 'material', rarity: 'Uncommon' },
  featherStrand: { name: 'Feather Strand', icon: '🪶', type: 'material', rarity: 'Uncommon' },
  dragonScale: { name: 'Dragon Scale', icon: '🐉', type: 'material', rarity: 'Epic' },
  crystalShard: { name: 'Crystal Shard', icon: '💠', type: 'material', rarity: 'Rare' },
  starFragment: { name: 'Star Fragment', icon: '⭐', type: 'material', rarity: 'Epic' },
  voidShard: { name: 'Void Shard', icon: '🕳', type: 'material', rarity: 'Epic' },
  elderHeartseed: { name: 'Elder Heartseed', icon: '🌰', type: 'material', rarity: 'Epic' },
  rimeCrystal: { name: 'Rime Crystal', icon: '🔷', type: 'quest', rarity: 'Rare' },
  wyrmSigil: { name: 'Wyrm Sigil', icon: '印记', type: 'quest', rarity: 'Epic' },
  obsidianShard: { name: 'Obsidian Shard', icon: '🖤', type: 'material', rarity: 'Uncommon' },
  emberBloom: { name: 'Ember Bloom', icon: '🌺', type: 'quest', rarity: 'Rare' },
  frozenLedger: { name: 'Frozen Ledger', icon: '📕', type: 'quest', rarity: 'Rare' },
  stormIron: { name: 'Storm Iron', icon: '⛓', type: 'material', rarity: 'Rare' },
  elderSap: { name: 'Elder Sap', icon: '🍯', type: 'material', rarity: 'Uncommon' },
  coralShard: { name: 'Coral Shard', icon: '🪸', type: 'material', rarity: 'Uncommon' },
  nightOil: { name: 'Night Oil', icon: '🧴', type: 'material', rarity: 'Uncommon' },
  wyrmScale: { name: 'Wyrm Scale', icon: '🐉', type: 'material', rarity: 'Epic' },
  ancientCoin: { name: 'Ancient Coin', icon: '🪙', type: 'currency', rarity: 'Common' },
  emberBlade: { name: 'Ember Blade', icon: '🗡', type: 'weapon', rarity: 'Legendary' },
  rimeSpear: { name: 'Rime Spear', icon: '🔱', type: 'weapon', rarity: 'Legendary' },
  thunderAxe: { name: 'Thunder Axe', icon: '🪓', type: 'weapon', rarity: 'Legendary' },
  groveBow: { name: 'Grove Bow', icon: '🏹', type: 'weapon', rarity: 'Legendary' },
  tideStaff: { name: 'Tide Staff', icon: '🪄', type: 'weapon', rarity: 'Legendary' },
  umbraScythe: { name: 'Umbra Scythe', icon: '⚔', type: 'weapon', rarity: 'Legendary' },
  zephyrWing: { name: 'Zephyr Wing', icon: '🪽', type: 'weapon', rarity: 'Legendary' },
  wyrmFang: { name: 'Wyrm Fang', icon: '🦷', type: 'weapon', rarity: 'Mythic' },
};
function itemDef(id) {
  return ITEMS[id] || { name: id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), icon: '◈', type: 'material', rarity: 'Common' };
}

const DIFFICULTY = {
  easy: { hp: 0.8, dmg: 0.7, xp: 1.25, label: 'Story' },
  normal: { hp: 1, dmg: 1, xp: 1, label: 'Hero' },
  hard: { hp: 1.35, dmg: 1.4, xp: 0.95, label: 'Legend' },
  nightmare: { hp: 1.8, dmg: 1.9, xp: 0.9, label: 'God' },
};

/** friendly aliases used by summon abilities -> bestiary ids */
const SUMMON_KINDS = {
  treant: 'elderrootColossus', clone: 'umbralRavager', imp: 'emberImp',
  wraith: 'frostbiteWraith', wolf: 'stormmaneWolf', golem: 'moltenWarden',
  knight: 'skyforgedJusticar', wisp: 'arcwispSkimmer', ghoul: 'gravemarrowGhoul',
};

const DEFAULT_SETTINGS = () => ({
  preset: detectPreset(),
  fps: 60,
  adaptive: true,
  dmgNums: true,
  shake: true,
  sensitivity: 1,
  invertY: false,
  btnScale: 1,
  joyScale: 1,
  lockMode: 'auto',
  master: 0.9,
  music: 0.55,
  sfx: 0.85,
  ambience: true,
  difficulty: 'normal',
  autoLock: false,
  showFps: false,
});

// ============================================================
class Game {
  constructor() {
    this.ctx = {};
    this.inGame = false;
    // Let the Android shell know a run is active, so its back button opens the
    // pause menu instead of leaving the app. (No-op outside the app shell.)
    Object.defineProperty(this, 'inGame', {
      get() { return this._inGame === true; },
      set(v) {
        this._inGame = v === true;
        try { if (window.ElAndroid) window.ElAndroid.setInGame(this._inGame); }
        catch (e) { /* not running inside the Android shell */ }
      },
      configurable: true,
      enumerable: true,
    });
    this.inGame = false;
    this.presetId = null;
    this.mode = 'story';
    this.rng = makeRng(Date.now() & 0xffff);
    this.hpMul = 1;
    this.dmgMul = 1;
    this.xpMul = 1;
    this.wave = 0;
    this.waveEnemies = [];
    this.waveTimer = 0;
    this.bossRushIndex = 0;
    this.survivalT = 0;
    this.reachT = 0;
    this._dodgeDown = false;
    this._dodgeT = 0;
    this._blocking = false;
    this._worldToken = 0;
    this.adaptive = new Adaptive();
    this._frameMs = 16.7;
  }

  // =======================================================
  //  boot
  // =======================================================
  async boot() {
    const ctx = this.ctx;
    const ui0 = document.getElementById('load-fill');
    const setLoad = (p, m) => {
      if (ui0) ui0.style.width = Math.round(p * 100) + '%';
      const msg = document.getElementById('load-msg');
      if (msg && m) msg.textContent = m;
    };
    setLoad(0.05, 'Forging the engine…');
    await frame();

    // ---- settings + save ----
    const save = ctx.save = new Save();
    save.load();
    const settings = ctx.settings = Object.assign(DEFAULT_SETTINGS(), save.loadSettings(DEFAULT_SETTINGS()));
    this.presetId = settings.preset;
    if (!PRESETS[settings.preset]) { settings.preset = detectPreset(); this.presetId = settings.preset; }
    ctx.state = save.state;
    ctx.paused = false;
    ctx.time = 0;
    ctx.timers = new Timers();
    ctx.rng = this.rng;
    ctx.THREE = THREE;
    ctx.enemies = [];
    ctx.xpToNext = this.xpToNext(ctx.state.level);
    ctx.respawnPoint = new THREE.Vector3(0, 0, 0);
    ctx.lastKingdom = ctx.state.lastKingdom || 'fire';
    ctx.activeQuest = null;
    ctx.questLog = [];

    setLoad(0.15, 'Tuning the orchestra…');
    await frame();

    // ---- audio / input ----
    ctx.audio = new Audio();
    ctx.input = new Input({ sensitivity: settings.sensitivity, invertY: settings.invertY });
    ctx.input.invertY = settings.invertY;

    setLoad(0.25, 'Summoning the interface…');
    await frame();

    // ---- ui ----
    ctx.ui = new UI(ctx);

    // ---- engine ----
    const preset = PRESETS[settings.preset];
    ctx.quality = preset;
    ctx.engine = new Engine(document.getElementById('gl'), preset);
    ctx.scene = ctx.engine.scene;
    ctx.camera = ctx.engine.camera;
    ctx.vfx = new Vfx(ctx.scene, preset.particleMul);
    ctx.cameraRig = new CameraRig(ctx.camera, ctx.input);
    ctx.combat = new Combat(ctx);
    ctx.projectiles = new Projectiles(ctx);
    ctx.abilities = new Abilities(ctx);

    // ---- context callbacks used by subsystems ----
    ctx.announce = (t, s, d) => ctx.ui.announce(t, s, d);
    ctx.killFlash = (g) => ctx.ui.killFlash(g);
    ctx.addXp = (n) => this.addXp(n);
    ctx.addGold = (n) => this.addGold(n);
    ctx.addItem = (id, n) => this.addItem(id, n);
    ctx.spawnMinion = (o) => this.spawnMinion(o);
    ctx.onEnemyKilled = (t) => this.onEnemyKilled(t);
    ctx.onPlayerDeath = () => this.onPlayerDeath();
    ctx.findNearest = (pos, team, maxDist, from) => ctx.combat.nearestEnemy(pos, maxDist, team === 'enemy' ? 'player' : 'enemy', from);
    Object.defineProperty(ctx, 'combatTargets', { get: () => ctx.enemies, configurable: true });
    ctx.onMenuAction = (a) => this.onMenuAction(a);
    ctx.onHeroChosen = (id) => this.onHeroChosen(id);
    ctx.onTravel = (id) => this.onTravel(id);
    ctx.onModeChosen = (id) => this.onModeChosen(id);
    ctx.onPauseAction = (a) => this.onPauseAction(a);
    ctx.onItemClick = (id) => this.onItemClick(id);
    ctx.applySkills = () => this.applySkills();
    ctx.applySettings = () => this.applySettings();

    // ---- wire menu buttons ----
    setLoad(0.45, 'Lighting the eight kingdoms…');
    await frame();

    ctx.ui.refreshMenu(save);
    ctx.ui.buildCharSelect(ctx.state);
    ctx.ui.buildWorldMap(ctx.state);
    ctx.ui.buildModes(ctx.state);
    this.bindHudButtons();

    setLoad(0.7, 'Raising the terrain…');
    await frame();

    // pre-build a background world so the menu has scenery behind it
    try {
      await this.buildWorld(ctx.lastKingdom, { menu: true });
    } catch (e) { console.warn('menu world failed', e); }

    setLoad(0.92, 'Binding the controls…');
    await frame();

    // ---- audio unlock on first gesture ----
    const unlock = () => {
      ctx.audio.init();
      ctx.audio.resume();
      ctx.audio.setVolumes({ master: settings.master, music: settings.music, sfx: settings.sfx, amb: settings.ambience ? 0.55 : 0 });
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });

    // ---- start loop ----
    ctx.engine.onUpdate = (sdt, dt) => this.frame(sdt, dt);
    ctx.engine.start();

    setLoad(1, 'Ready');
    await frame();
    await wait(280);
    ctx.ui.setScreen('menu');
    ctx.ui.refreshMenu(save);
    this.applySettings(true);

    // expose for debugging / testing
    window.__EL = this;
    window.__EL_DATA = { ELEMENTS, HEROES, ENEMIES, BOSSES, KINGDOMS, QUESTS, ITEMS: null };
  }

  bindHudButtons() {
    // handled by Input._bindExtras; here we only sync visual state
    const fps = document.getElementById('fps');
    if (fps) fps.style.display = this.ctx.settings.showFps ? '' : 'none';
  }

  // =======================================================
  //  progression helpers
  // =======================================================
  xpToNext(level) { return Math.round(70 * Math.pow(level, 1.34) + 60); }

  addXp(n) {
    const ctx = this.ctx;
    const st = ctx.state;
    n = Math.round(n * this.xpMul);
    if (n <= 0) return;
    st.xp += n;
    ctx.ui.toast('+' + n + ' XP', 'xp');
    let leveled = false;
    while (st.xp >= ctx.xpToNext) {
      st.xp -= ctx.xpToNext;
      st.level++;
      st.skillPoints = (st.skillPoints || 0) + 1;
      st.heroLevels = st.heroLevels || {};
      st.heroLevels[st.hero] = st.level;
      ctx.xpToNext = this.xpToNext(st.level);
      leveled = true;
    }
    if (leveled) {
      ctx.audio.play('levelUp');
      ctx.ui.announce('LEVEL ' + st.level, '+' + (st.skillPoints || 0) + ' skill point available', 2);
      ctx.engine.flash('#ffd76a', 0.5);
      ctx.vfx.ring(ctx.player.pos.clone(), { color: '#ffd76a', end: 12, dur: 1 });
      ctx.vfx.burst(ctx.player.pos.clone().setY(1), { count: 50, color: ctx.vfx._rgb('#ffd76a'), speed: 7, life: 1.1, size: 0.8, vy: 5, shape: 2 });
      if (ctx.player) { ctx.player.applyLevel(st.level); ctx.player.hp = ctx.player.maxHp; ctx.player.mp = ctx.player.maxMp; }
      ctx.save.markDirty();
    }
    ctx.save.markDirty();
  }

  addGold(n) {
    const st = this.ctx.state;
    st.gold = (st.gold || 0) + Math.round(n);
    this.ctx.save.markDirty();
  }

  addItem(id, qty = 1) {
    const ctx = this.ctx;
    const st = ctx.state;
    if (!id) return;
    const inv = st.inventory || (st.inventory = []);
    let it = inv.find((x) => x.id === id);
    if (it) it.qty += qty;
    else { const d = itemDef(id); inv.push({ id, name: d.name, icon: d.icon, type: d.type, rarity: d.rarity, qty }); }
    if (id === 'ancientCoin') { /* counted in inventory */ }
    ctx.ui.toast(qty > 1 ? `${d0(id)} ×${qty}` : `${d0(id)} acquired`, 'xp');
    ctx.audio.play('pickup');
    this.onItemAdded(id, qty);
    ctx.save.markDirty();
  }

  applySkills() {
    const ctx = this.ctx;
    const st = ctx.state;
    const p = ctx.player;
    if (!p) return;
    const learned = st.skills?.[st.hero] || [];
    p.skillMods = { atk: 1, cd: 1, hp: 1, mp: 1, crit: 0, ultRate: 1, reaction: 1, cheatDeath: false };
    if (learned.includes('power')) p.skillMods.atk *= 1.08;
    if (learned.includes('mastery')) p.skillMods.cd *= 0.85;
    if (learned.includes('vitality')) p.skillMods.hp *= 1.12;
    if (learned.includes('focus')) p.skillMods.mp *= 1.2;
    if (learned.includes('critical')) p.skillMods.crit += 0.06;
    if (learned.includes('reaction')) p.skillMods.reaction = 1.4;
    if (learned.includes('ultimate')) p.skillMods.ultRate = 1.3;
    if (learned.includes('survival')) p.skillMods.cheatDeath = true;
    const base = heroStatsAt(HERO_BY_ID[st.hero] || HEROES[0], st.level);
    p.atk = base.atk * p.skillMods.atk;
    p.maxHp = Math.round(base.hp * p.skillMods.hp);
    p.maxMp = Math.round(base.mp * p.skillMods.mp);
    p.crit = clamp(base.crit + p.skillMods.crit, 0, 0.75);
    p.hp = Math.min(p.hp, p.maxHp);
    p.mp = Math.min(p.mp, p.maxMp);
  }

  // =======================================================
  //  world
  // =======================================================
  async buildWorld(kingdomId, opt = {}) {
    const ctx = this.ctx;
    const token = ++this._worldToken;

    // ---- tear down previous world ----
    this.disposeWorld();

    const k = KINGDOMS[kingdomId] || KINGDOMS.fire;
    ctx.kingdom = k;
    ctx.state.lastKingdom = k.id;

    const q = ctx.quality;
    ctx.terrain = new Terrain(ctx, k, { seed: k.unlockLevel * 137 + 7, size: WORLD_SIZE });
    ctx.terrain.build();
    ctx.scene.add(ctx.terrain.group);

    ctx.sky = new Sky(ctx, k);
    const sunDir = new THREE.Vector3(0.42, 0.62, 0.32).normalize();
    ctx.sky.setSunDirection(sunDir);
    ctx.engine.sun.position.copy(sunDir).multiplyScalar(90);
    ctx.engine.sun.target.position.set(0, 0, 0);
    ctx.engine.sun.color.set(k.dayCycle?.sunColor || '#ffffff');
    ctx.engine.sun.intensity = (k.dayCycle?.sunIntensity ?? 1.2) * 1.6;
    ctx.engine.hemi.color.set(k.dayCycle?.ambient || '#9fb6d8');
    ctx.engine.hemi.intensity = k.dayCycle?.ambientIntensity ?? 0.5;
    const fogCol = new THREE.Color(k.palette.fog || '#0a0c16');
    ctx.scene.fog = new THREE.Fog(fogCol, q.viewDist * 0.35, q.viewDist);
    ctx.scene.background = new THREE.Color(k.palette.skyTop || '#05060c');
    ctx.scene.add(ctx.sky.group);

    ctx.environment = new Environment(ctx, k, ctx.terrain);
    ctx.environment.build();
    ctx.scene.add(ctx.environment.group);

    ctx.npcs = new NPCs(ctx);
    ctx.npcs.build(kingdomId, ctx.environment);

    if (token !== this._worldToken) return;   // superseded

    // ---- audio ----
    ctx.audio.startMusic(k.music || {});
    ctx.audio.setWeather(k.weather);

    if (opt.menu) {
      // menu backdrop: camera slowly orbits the spawn
      ctx.cameraRig.yaw = 0.5;
      ctx.cameraRig.pitch = 0.34;
      ctx.cameraRig.targetDist = 26;
      ctx.cameraRig.dist = 26;
      ctx.cameraRig._init = false;
      return;
    }

    // ---- player ----
    const spawn = new THREE.Vector3(0, ctx.terrain.heightAt(0, 0), 0);
    ctx.respawnPoint = spawn.clone();
    this.createPlayer(spawn);

    // ---- quest log ----
    this.buildQuestLog();

    // ---- spawns ----
    this.spawnKingdomEnemies(k);
    this.spawnBossForKingdom(k);

    ctx.ui.setHeroChip(ctx.player);
    ctx.ui.hint('Joystick to move · drag to look · ⚔ to attack', 4);
    ctx.save.markDirty();
  }

  disposeWorld() {
    const ctx = this.ctx;
    if (!ctx.scene) return;
    this.clearWave();
    for (const e of (ctx.enemies || []).slice()) { try { e.dispose?.(); } catch (err) {} }
    ctx.enemies.length = 0;
    if (ctx.abilities) ctx.abilities.clear();
    if (ctx.projectiles) ctx.projectiles.clear();
    if (ctx.combat) { ctx.combat.lockTarget = null; ctx.ui?.setLock(null); }
    if (ctx.terrain) { ctx.scene.remove(ctx.terrain.group); ctx.terrain.group.traverse(disposeDeep); }
    if (ctx.sky) { ctx.scene.remove(ctx.sky.group); ctx.sky.group.traverse(disposeDeep); }
    if (ctx.environment) { ctx.scene.remove(ctx.environment.group); ctx.environment.group.traverse(disposeDeep); }
    if (ctx.npcs) { try { ctx.npcs.dispose(); } catch (err) {} ctx.npcs = null; }
    if (ctx.vfx) ctx.vfx.clear();
    ctx.timers.clearTag('reach');
    ctx.terrain = ctx.sky = ctx.environment = null;
    ctx.ui?.hideBoss();
  }

  createPlayer(pos) {
    const ctx = this.ctx;
    const st = ctx.state;
    if (ctx.player) { this.disposePlayer(ctx.player); }
    const def = HERO_BY_ID[st.hero] || HEROES[0];
    const hero = new Hero(ctx, def, st.level);
    hero.abilities = ctx.abilities;
    hero.applyLevel(st.level);
    hero.teleportTo(pos);
    hero.facing = 0;
    ctx.player = hero;
    st.heroLevels = st.heroLevels || {};
    st.heroLevels[st.hero] = st.level;
    this.applySkills();
    hero.hp = hero.maxHp;
    hero.mp = hero.maxMp;
    ctx.cameraRig._init = false;
    ctx.cameraRig.target = null;
    ctx.ui.setHeroChip(hero);
  }

  disposePlayer(h) {
    const ctx = this.ctx;
    if (!h) return;
    ctx.scene.remove(h.group);
    ctx.scene.remove(h.shadowBlob);
    h.group.traverse(disposeDeep);
    h.shadowBlob.geometry?.dispose?.();
    h.shadowBlob.material?.dispose?.();
  }

  // -------------------------------------------------------
  //  spawning
  // -------------------------------------------------------
  spawnKingdomEnemies(k) {
    const ctx = this.ctx;
    const size = ctx.terrain.size;
    const counts = { common: 9, elite: 4, miniboss: 2 };
    for (const id of k.enemies || []) {
      const def = ENEMIES[id];
      if (!def) continue;
      const n = counts[def.tier] || 6;
      for (let i = 0; i < n; i++) {
        const a = this.rng.range(0, TAU);
        const r = this.rng.range(55, size * 0.42);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const y = ctx.terrain.heightAt(x, z);
        if (y < (ctx.terrain.waterLevel ?? -1e9) + 0.5) continue;
        this.spawnEnemy(id, new THREE.Vector3(x, y, z));
      }
    }
  }

  spawnEnemy(defId, pos, opt = {}) {
    const ctx = this.ctx;
    const def = ENEMIES[defId];
    if (!def) return null;
    const d = DIFFICULTY[ctx.state.difficulty] || DIFFICULTY.normal;
    const e = new Enemy(ctx, def, pos, opt);
    e.maxHp = Math.round(e.maxHp * d.hp * (opt.hpMul || 1));
    e.hp = e.maxHp;
    e.atk = e.atk * d.dmg * (opt.dmgMul || 1);
    e.xp = Math.round(e.xp * d.xp);
    ctx.enemies.push(e);
    return e;
  }

  spawnBossForKingdom(k) {
    const ctx = this.ctx;
    const def = BOSSES[k.boss];
    if (!def) return null;
    const a = this.rng.range(0, TAU);
    const r = 210;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = ctx.terrain.heightAt(x, z);
    ctx.terrain.addFlat(x, z, 52, y);
    return this.spawnBossAt(k.boss, new THREE.Vector3(x, ctx.terrain.heightAt(x, z), z));
  }

  spawnBossAt(id, pos) {
    const ctx = this.ctx;
    const def = BOSSES[id];
    if (!def) return null;
    const d = DIFFICULTY[ctx.state.difficulty] || DIFFICULTY.normal;
    const b = new Boss(ctx, def, pos);
    b.maxHp = Math.round(b.maxHp * d.hp * (this.mode === 'bossRush' ? 0.8 : 1));
    b.hp = b.maxHp;
    b.atk *= d.dmg;
    b.xp = Math.round(b.xp * d.xp);
    ctx.enemies.push(b);
    ctx.ui.showBoss(b);
    return b;
  }

  spawnMinion(o) {
    const ctx = this.ctx;
    // "kind" is a friendly alias — map it onto a real bestiary entry
    const kindId = SUMMON_KINDS[o.kind] || (ENEMIES[o.kind] ? o.kind : null) || 'emberImp';
    const def = ENEMIES[kindId] || ENEMIES.emberImp;
    const pos = o.pos.clone();
    pos.y = ctx.terrain.heightAt(pos.x, pos.z);
    const friendly = !!(o.owner && o.owner.team === 'player');
    const e = new Enemy(ctx, def, pos, { friendly, summonedBy: o.owner, lifespan: o.duration || 12 });
    if (o.isClone) {
      e.name = (o.owner?.name || 'Shadow') + ' Clone';
      if (o.color) {
        e.group.traverse((c) => {
          if (c.material && c.material.color) {
            c.material = c.material.clone();
            c.material.color.set(o.color);
            if (c.material.emissive) c.material.emissive.set(o.color);
          }
        });
        e.vfxColor = o.color;
      }
    }
    e.maxHp = Math.round(o.hp || e.maxHp);
    e.hp = e.maxHp;
    e.atk = e.atk * (o.dmgMul || 1);
    if (o.element) e.element = o.element;
    if (o.color) e.vfxColor = o.color;
    e.xp = Math.round(e.xp * 0.35);
    e.home = pos.clone();
    ctx.enemies.push(e);
    return e;
  }

  // -------------------------------------------------------
  //  game modes
  // -------------------------------------------------------
  async startGame(kingdomId, mode = 'story') {
    const ctx = this.ctx;
    // suppress wave/mode ticking while the world is still being built —
    // otherwise survival ends instantly (survivalT starts at 0) and other
    // modes spawn orphan waves mid-build
    this._starting = true;
    this.mode = mode;
    this.wave = 0;
    this.waveEnemies = [];
    this.bossRushIndex = 0;
    this.survivalT = 0;

    await ctx.ui.wipe(mode === 'story' ? 'Traveling to ' + KINGDOMS[kingdomId].name + '…' : 'Preparing ' + mode + '…');
    this.inGame = true;
    ctx.paused = false;

    await this.buildWorld(kingdomId, {});
    ctx.ui.setScreen('game');
    await ctx.ui.wipeOut();

    ctx.state.lastKingdom = kingdomId;
    ctx.audio.setIntensity?.(0.4);

    if (mode === 'story') {
      ctx.ui.announce(KINGDOMS[kingdomId].name.toUpperCase(), 'Chapter begins', 2.4);
      const q = ctx.questLog.find((x) => x.id === ctx.state.mainQuest);
      if (q) ctx.ui.hint('Quest: ' + q.def.title, 3.5);
    } else if (mode === 'arena' || mode === 'dungeon' || mode === 'challenge') {
      this.startWaves(mode === 'challenge' ? 1 : 1, mode);
      ctx.ui.announce(mode.toUpperCase(), mode === 'challenge' ? 'One element. No mercy.' : 'Survive the waves', 2.2);
    } else if (mode === 'survival') {
      this.survivalT = 600;
      this.startWaves(1, mode);
      ctx.ui.announce('SURVIVAL', 'Ten minutes · one life', 2.2);
    } else if (mode === 'bossRush') {
      this.clearWave();
      for (const e of ctx.enemies.slice()) { e.dispose?.(); }
      ctx.enemies.length = 0;
      this.bossRushIndex = 0;
      this.spawnRushBoss();
      ctx.ui.announce('BOSS RUSH', '10 bosses · no rest', 2.4);
    } else if (mode === 'training') {
      this.clearWave();
      for (const e of ctx.enemies.slice()) { e.dispose?.(); }
      ctx.enemies.length = 0;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const p = ctx.player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 12, 0, Math.sin(a) * 12));
        p.y = ctx.terrain.heightAt(p.x, p.z);
        const e = this.spawnEnemy('moltenWarden', p, { hpMul: 0.6, dmgMul: 0.05, xpMul: 0 });
        if (e) { e.tier = 'common'; e.aggroRange = 0; e.staggerMax = 999; e.xp = 0; e.gold = 0; e.loot = null; }
      }
      ctx.ui.announce('TRAINING GROUNDS', 'Cooldowns reset on demand', 2.2);
      ctx.ui.hint('Open pause → Settings to reset cooldowns', 3);
    }
    this._starting = false;
  }

  spawnRushBoss() {
    const ctx = this.ctx;
    const id = BOSS_ORDER[this.bossRushIndex % BOSS_ORDER.length];
    const p = ctx.player.pos.clone().add(new THREE.Vector3(0, 0, -46));
    p.y = ctx.terrain.heightAt(p.x, p.z);
    ctx.terrain.addFlat(p.x, p.z, 46, p.y);
    this.rushBoss = this.spawnBossAt(id, p);
    ctx.ui.announce('BOSS ' + (this.bossRushIndex + 1) + ' / 10', BOSSES[id].name, 2);
  }

  startWaves(n, mode) {
    this.wave = n;
    this.waveMode = mode;
    this.waveTimer = 0.8;
    this.waveEnemies = [];
  }

  clearWave() {
    this.waveEnemies = [];
    this.waveTimer = 0;
  }

  updateWaves(dt) {
    const ctx = this.ctx;
    if (!this.inGame || this._starting) return;

    if (this.mode === 'survival') {
      this.survivalT -= dt;
      if (this.survivalT <= 0) {
        this.survivalT = 0;
        ctx.ui.announce('SURVIVAL COMPLETE', 'You held the line', 3);
        ctx.state.modeRecords.survival = Math.max(ctx.state.modeRecords.survival || 0, this.wave);
        this.mode = 'story';
        ctx.save.markDirty();
        return;
      }
      if (Math.floor(this.survivalT) % 30 === 0 && this._lastSec !== Math.floor(this.survivalT)) {
        this._lastSec = Math.floor(this.survivalT);
        ctx.ui.hint('Time left: ' + Math.ceil(this.survivalT) + 's', 1.4);
      }
    }

    if (this.mode === 'bossRush') {
      const alive = ctx.enemies.some((e) => e.alive && e.boss);
      if (!alive && !this.rushPending) {
        this.rushPending = true;
        ctx.timers.add(2.4, () => {
          this.rushPending = false;
          this.bossRushIndex++;
          if (this.bossRushIndex >= BOSS_ORDER.length) {
            ctx.ui.announce('BOSS RUSH CLEARED', 'All ten have fallen', 3.5);
            ctx.state.modeRecords.bossRush = (ctx.state.modeRecords.bossRush || 0) + 1;
            ctx.state.modeUnlocks.challenge = true;
            this.mode = 'story';
            ctx.save.markDirty();
            this.startGame(ctx.state.lastKingdom, 'story');
            return;
          }
          this.spawnRushBoss();
        }, 'rush');
      }
      return;
    }

    if (this.mode !== 'arena' && this.mode !== 'survival' && this.mode !== 'dungeon' && this.mode !== 'challenge') return;

    const live = this.waveEnemies.filter((e) => e.alive).length;
    if (live === 0) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.wave++;
        this.waveTimer = 3;
        this.spawnWave();
      }
    }
  }

  spawnWave() {
    const ctx = this.ctx;
    const k = ctx.kingdom;
    const n = Math.min(4 + Math.floor(this.wave * 1.3), 16);
    const pool = (k.enemies || []).filter((id) => ENEMIES[id]);
    if (!pool.length) return;
    const centre = this.mode === 'dungeon'
      ? ctx.player.pos.clone().add(new THREE.Vector3(0, 0, -30))
      : ctx.player.pos.clone();
    this.waveEnemies = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.rng.range(-0.3, 0.3);
      const r = this.rng.range(22, 40);
      const p = centre.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      p.y = ctx.terrain.heightAt(p.x, p.z);
      const id = pool[this.rng.int(0, pool.length - 1)];
      const def = ENEMIES[id];
      const eliteWave = this.wave % 5 === 0 && i === 0;
      const e = this.spawnEnemy(id, p, { hpMul: 1 + this.wave * 0.12, dmgMul: 1 + this.wave * 0.08, xpMul: 1 + this.wave * 0.15 });
      if (e) {
        if (eliteWave) { e.tier = 'miniboss'; e.maxHp = Math.round(e.maxHp * 2.4); e.hp = e.maxHp; e.atk *= 1.5; e.xp *= 3; e.gold *= 3; }
        this.waveEnemies.push(e);
      }
    }
    if (this.wave % 5 === 0) ctx.ui.announce('WAVE ' + this.wave, 'ELITE INCOMING', 1.6);
    else ctx.ui.announce('WAVE ' + this.wave, this.waveEnemies.length + ' enemies', 1.2);
    ctx.audio.play('quest');
    if (this.mode === 'dungeon' && this.wave % 4 === 0) {
      // chest reward each 4 waves
      this.addItem(this.rng.pick(['obsidianShard', 'crystalShard', 'ancientCoin', 'starFragment']), 2);
      ctx.ui.toast('Dungeon chest opened', 'xp');
    }
    if (this.mode === 'challenge') ctx.state.modeRecords.challenge = Math.max(ctx.state.modeRecords.challenge || 0, this.wave);
    else if (this.mode === 'arena') ctx.state.modeRecords.arena = Math.max(ctx.state.modeRecords.arena || 0, this.wave);
  }

  // -------------------------------------------------------
  //  quests
  // -------------------------------------------------------
  buildQuestLog() {
    const ctx = this.ctx;
    const st = ctx.state;
    const log = [];
    const done = st.completedQuests || [];
    const saved = st.questState || {};
    for (const q of Object.values(QUESTS)) {
      if (done.includes(q.id)) continue;
      if (q.type === 'main') {
        if (q.id !== st.mainQuest) continue;
      } else {
        if (q.kingdom !== ctx.kingdom.id) continue;    // side quests local to this kingdom
      }
      const sv = saved[q.id];
      log.push({
        id: q.id, def: q,
        stepIndex: sv ? (sv.stepIndex | 0) : 0,
        progress: sv ? (sv.progress | 0) : 0,
        done: false,
      });
    }
    ctx.questLog = log;
    ctx.activeQuest = log.find((x) => x.id === st.mainQuest) || log[0] || null;
    if (ctx.activeQuest) ctx.ui.hint('Quest: ' + ctx.activeQuest.def.title, 3);
  }

  onEnemyKilled(target) {
    const ctx = this.ctx;
    if (!target) return;
    // quest item drops — every collect step must be reachable from real kills
    // (several quest items drop from nothing else in the data tables)
    for (const q of ctx.questLog) {
      if (q.done) continue;
      const step = q.def.steps[q.stepIndex];
      if (!step || step.type !== 'collect') continue;
      const inv = ctx.state.inventory || [];
      const have = (inv.find((x) => x.id === step.target) || {}).qty || 0;
      const need = step.count || 1;
      if (have >= need) continue;
      const chance = target.boss ? 1 : (target.elite || target.tier === 'elite' ? 0.85 : 0.5);
      if (this.rng.next() < chance) {
        this.addItem(step.target, 1);
        ctx.ui.toast('+1 ' + itemDef(step.target).name, 'xp');
        ctx.audio.play('pickup');
        q.progress = Math.min(need, have + 1);
        this.syncQuest(q);
        if (q.progress >= need) this.advanceQuest(q);
        else if (q === ctx.activeQuest) ctx.ui.hint(step.text + ' — ' + q.progress + '/' + need, 1.8);
      }
    }
    for (const q of ctx.questLog) {
      if (q.done) continue;
      const step = q.def.steps[q.stepIndex];
      if (!step) continue;
      if ((step.type === 'kill' || step.type === 'boss') && step.target === target.id) {
        q.progress++;
        this.syncQuest(q);
        if (q.progress >= (step.count || 1)) this.advanceQuest(q);
        else if (q === ctx.activeQuest) ctx.ui.hint(step.text + ' — ' + q.progress + '/' + (step.count || 1), 1.6);
      }
    }
  }

  onItemAdded(id, qty) {
    const ctx = this.ctx;
    for (const q of ctx.questLog) {
      if (q.done) continue;
      const step = q.def.steps[q.stepIndex];
      if (step && step.type === 'collect' && step.target === id) {
        q.progress += qty;
        this.syncQuest(q);
        if (q.progress >= (step.count || 1)) this.advanceQuest(q);
      }
    }
  }

  checkReachQuests() {
    const ctx = this.ctx;
    if (!ctx.player || !ctx.environment) return;
    for (const q of ctx.questLog) {
      if (q.done) continue;
      const step = q.def.steps[q.stepIndex];
      if (!step || step.type !== 'reach') continue;
      const s = ctx.environment.structures.find((x) => x.id === step.target);
      if (s && ctx.player.pos.distanceTo(s.pos) < 34) { q.progress = 1; this.syncQuest(q); this.advanceQuest(q); }
    }
  }

  syncQuest(q) {
    const st = this.ctx.state;
    if (!st.questState) st.questState = {};
    st.questState[q.id] = { stepIndex: q.stepIndex, progress: q.progress };
  }

  // -------------------------------------------------------
  //  NPC dialogue (talk quest steps)
  // -------------------------------------------------------
  openDialogue(npc) {
    const ctx = this.ctx;
    const def = npc.def;
    const st = ctx.state;
    const q = (ctx.questLog || []).find((x) => x.id === def.quest && !x.done);
    let stage = 'idle';
    if (q) {
      const talkIdx = q.def.steps.findIndex((s) => s.type === 'talk' && s.target === def.id);
      if (talkIdx < 0) stage = 'idle';
      else if (q.stepIndex > talkIdx) stage = 'done';
      else if (q.stepIndex === talkIdx) stage = 'ready';
      else stage = 'open';
    } else if ((st.completedQuests || []).includes(def.quest)) {
      stage = 'done';
    }
    const lines = def.dialogue[stage] || def.dialogue.idle;
    ctx.audio.play('uiOpen');
    ctx.ui.openDialogue({
      name: def.name, title: def.title, lines,
      onDone: () => this.onDialogueTalk(def.id),
    });
  }

  onDialogueTalk(npcId) {
    const ctx = this.ctx;
    let advanced = false;
    for (const q of ctx.questLog || []) {
      if (q.done) continue;
      const step = q.def.steps[q.stepIndex];
      if (step && step.type === 'talk' && step.target === npcId) {
        q.progress = 1;
        this.syncQuest(q);
        this.advanceQuest(q);
        advanced = true;
      }
    }
    if (advanced) { ctx.save.markDirty(); ctx.save.write(true); }
  }

  advanceQuest(q) {
    const ctx = this.ctx;
    q.stepIndex++;
    q.progress = 0;
    if (q.stepIndex >= q.def.steps.length) { this.completeQuest(q); return; }
    const step = q.def.steps[q.stepIndex];
    this.syncQuest(q);
    ctx.ui.announce('OBJECTIVE UPDATED', step.text, 1.8);
    ctx.audio.play('quest');
    if (q === ctx.activeQuest) ctx.ui.hint('New objective: ' + step.text, 3);
    ctx.save.markDirty();
  }

  completeQuest(q) {
    const ctx = this.ctx;
    const st = ctx.state;
    q.done = true;
    if (!st.questState) st.questState = {};
    delete st.questState[q.id];
    if (!st.completedQuests.includes(q.id)) st.completedQuests.push(q.id);
    const r = q.def.rewards || {};
    ctx.ui.announce('QUEST COMPLETE', q.def.title, 2.6);
    ctx.audio.play('levelUp');
    ctx.engine.flash('#ffd76a', 0.45);
    if (r.xp) this.addXp(r.xp);
    if (r.gold) this.addGold(r.gold);
    for (const it of r.items || []) this.addItem(it, 1);
    ctx.questLog = ctx.questLog.filter((x) => x !== q);
    if (q === ctx.activeQuest) ctx.activeQuest = ctx.questLog.find((x) => x.def.type === 'main') || ctx.questLog[0] || null;

    if (q.def.type === 'main') {
      const order = KINGDOM_ORDER || Object.keys(KINGDOMS);
      const idx = order.indexOf(ctx.kingdom.id);
      const nextId = order[idx + 1];
      if (nextId && !st.unlockedKingdoms.includes(nextId)) {
        st.unlockedKingdoms.push(nextId);
        ctx.ui.announce('KINGDOM UNLOCKED', KINGDOMS[nextId].name, 2.6);
        ctx.ui.toast(KINGDOMS[nextId].name + ' is now reachable', 'xp');
      }
      if (!st.clearedKingdoms.includes(ctx.kingdom.id)) st.clearedKingdoms.push(ctx.kingdom.id);
      const nextMain = Object.values(QUESTS).find((x) => x.type === 'main' && x.id !== q.id && !(st.completedQuests || []).includes(x.id) && order.indexOf(x.kingdom) > idx);
      if (nextMain) st.mainQuest = nextMain.id;
      st.skillPoints = (st.skillPoints || 0) + 2;
      this.buildQuestLog();
    } else {
      this.buildQuestLog();
    }
    ctx.save.markDirty();
  }

  // -------------------------------------------------------
  //  death / respawn
  // -------------------------------------------------------
  onPlayerDeath() {
    const ctx = this.ctx;
    const st = ctx.state;
    st.stats.deaths = (st.stats.deaths || 0);
    ctx.ui.announce('YOU DIED', st.difficulty === 'nightmare' ? 'The gods are watching' : 'Rise again', 2.6);
    ctx.audio.play('enemyDie', { pitch: 0.5 });
    ctx.save.markDirty();
    ctx.timers.add(2.4, () => {
      if (ctx.player.alive) return;
      ctx.ui.openModal({
        title: 'YOU DIED',
        tabs: [],
        body: `<div style="text-align:center;padding:18px 6px">
            <div style="font-size:44px">☠</div>
            <div style="font-size:13px;letter-spacing:.2em;color:var(--gold);margin-top:8px">${st.stats.kills} kills · best combo ${st.stats.combo || 0}</div>
            <div style="font-size:11.5px;color:var(--dim);margin-top:10px;line-height:1.6">Gold lost: ${Math.min(120, Math.round((st.gold || 0) * 0.1))}</div>
          </div>
          <div class="pause-list">
            <button data-p="respawn">✦ Respawn at the waystone</button>
            <button data-p="quit" class="danger">↩ Return to menu</button>
          </div>`,
        foot: '',
        onClick: (e) => {
          const b = e.target.closest('[data-p]');
          if (!b) return;
          ctx.audio.play('uiClick');
          this.onPauseAction(b.dataset.p);
        },
      });
    }, 'death');
  }

  // -------------------------------------------------------
  //  menu / screen actions
  // -------------------------------------------------------
  onMenuAction(act) {
    const ctx = this.ctx;
    if (act === 'back:menu') { ctx.ui.setScreen('menu'); ctx.ui.refreshMenu(ctx.save); return; }
    switch (act) {
      case 'continue':
        // A hero may already be chosen via Character Selection; start the
        // story game in that case even if no save has been flushed yet.
        if (!ctx.save.exists() && !ctx.state.hero) { ctx.ui.toast('No save found — start a new game', 'err'); return; }
        this.startGame(ctx.state.lastKingdom || 'fire', 'story');
        break;
      case 'new':
        ctx.ui.buildCharSelect(ctx.state);
        ctx.ui.setScreen('chars');
        break;
      case 'chars': ctx.ui.buildCharSelect(ctx.state); ctx.ui.setScreen('chars'); break;
      case 'map': ctx.ui.buildWorldMap(ctx.state); ctx.ui.setScreen('map'); break;
      case 'modes': ctx.ui.buildModes(ctx.state); ctx.ui.setScreen('modes'); break;
      case 'settings':
        ctx.ui.openModal({
          title: 'SETTINGS', active: 'settings',
          tabs: [{ id: 'settings', label: '⚙ SETTINGS' }, { id: 'credits', label: '✧ CREDITS' }],
          render: (id) => (id === 'settings' ? ctx.ui.renderSettings() : this.creditsHtml()),
          foot: '<button class="big-btn" data-f="apply">APPLY</button>',
          onFoot: (e) => { if (e.target.closest('[data-f]')) ctx.ui.applySettings(true); },
          onClick: (e) => ctx.ui.modalClick(e),
        });
        ctx.ui.bindRanges(ctx.ui.D['modal-body']);
        break;
      case 'credits':
        ctx.ui.openModal({ title: 'CREDITS', tabs: [], body: this.creditsHtml(), foot: '', onClick: () => {} });
        break;
      default: break;
    }
    ctx.audio.play('uiClick');
  }

  creditsHtml() {
    return `<div style="font-size:12px;line-height:1.85;color:#d7d4f2">
      <b style="color:var(--gold);letter-spacing:.2em">ELEMENTAL LEGENDS: RISE OF THE GODS</b><br><br>
      A complete action RPG built entirely in code.<br><br>
      <b style="color:var(--gold)">World</b> — 8 kingdoms, procedural terrain, sky and weather.<br>
      <b style="color:var(--gold)">Heroes</b> — 12 playable characters across 15 elements.<br>
      <b style="color:var(--gold)">Combat</b> — 90 abilities, elemental reactions, combos, parries.<br>
      <b style="color:var(--gold)">Enemies</b> — 30 bestiary entries with 8 AI archetypes.<br>
      <b style="color:var(--gold)">Bosses</b> — 10 multi-phase bosses with telegraphed patterns.<br>
      <b style="color:var(--gold)">Audio</b> — original procedurally-synthesised music and SFX.<br>
      <b style="color:var(--gold)">Graphics</b> — four presets from Low to Ultra with adaptive resolution.<br><br>
      <span style="color:var(--dim)">Offline play · Auto-save · No external assets required</span>
    </div>`;
  }

  onHeroChosen(id) {
    const ctx = this.ctx;
    const h = HERO_BY_ID[id];
    if (!h || !isHeroUnlocked(h, ctx.state)) { ctx.ui.toast('Locked', 'err'); return; }
    ctx.state.hero = id;
    ctx.save.markDirty();
    ctx.ui.buildCharSelect(ctx.state);
    ctx.ui.toast(h.name + ' selected', 'xp');
    if (this.inGame) {
      ctx.ui.setScreen('game');
      this.createPlayer(ctx.respawnPoint.clone());
    } else {
      ctx.ui.setScreen('menu');
    }
  }

  onTravel(kingdomId) {
    const ctx = this.ctx;
    if (!(ctx.state.unlockedKingdoms || []).includes(kingdomId)) { ctx.ui.toast('That kingdom is still sealed', 'err'); return; }
    if (!this.inGame) {
      this.startGame(kingdomId, 'story');
      return;
    }
    ctx.ui.closeModal();
    this.startGame(kingdomId, 'story');
  }

  onModeChosen(id) {
    const ctx = this.ctx;
    ctx.audio.play('confirm');
    const locked = { challenge: !ctx.state.modeUnlocks.challenge };
    if (locked[id]) { ctx.ui.toast('Clear Boss Rush to unlock', 'err'); return; }
    const k = ctx.state.lastKingdom || 'fire';
    this.startGame(k, id);
  }

  onPauseAction(a) {
    const ctx = this.ctx;
    switch (a) {
      case 'resume': ctx.ui.closeModal(); break;
      case 'inventory': ctx.ui.showModalTab('inventory'); break;
      case 'skills': ctx.ui.showModalTab('skills'); break;
      case 'quests': ctx.ui.showModalTab('quests'); break;
      case 'settings':
        if (ctx.ui.modalTab !== 'settings') { ctx.ui.showModalTab('settings'); ctx.ui.bindRanges(ctx.ui.D['modal-body']); }
        break;
      case 'map': this.openTravelModal(); break;
      case 'save':
        ctx.save.write(true);
        ctx.ui.closeModal();
        this.returnToMenu();
        break;
      case 'restart':
        ctx.ui.closeModal();
        this.startGame(ctx.kingdom.id, this.mode);
        break;
      case 'respawn': {
        ctx.ui.closeModal();
        const lost = Math.min(120, Math.round((ctx.state.gold || 0) * 0.1));
        ctx.state.gold = Math.max(0, (ctx.state.gold || 0) - lost);
        ctx.player.respawn();
        ctx.save.markDirty();
        break;
      }
      case 'quit':
        ctx.ui.closeModal();
        this.returnToMenu();
        break;
      default: break;
    }
  }

  openTravelModal() {
    const ctx = this.ctx;
    const st = ctx.state;
    const rows = (KINGDOM_ORDER || Object.keys(KINGDOMS)).map((id) => {
      const k = KINGDOMS[id];
      const ok = (st.unlockedKingdoms || []).includes(id);
      const cleared = (st.clearedKingdoms || []).includes(id);
      return `<button class="big-btn ${ok ? '' : 'ghost'}" data-travel="${id}" ${ok ? '' : 'disabled style="opacity:.45"'}
        style="display:block;width:100%;margin-bottom:8px;text-align:left">
        ${cleared ? '✔' : ok ? '◈' : '🔒'} ${k.name} <span style="float:right;font-weight:600">Lv ${k.unlockLevel}+</span>
      </button>`;
    }).join('');
    ctx.ui.openModal({
      title: 'TRAVEL', tabs: [],
      body: `<div style="font-size:11px;color:var(--dim);margin-bottom:10px">Fast travel between unlocked kingdoms.</div>${rows}`,
      foot: '<button class="big-btn ghost" data-f="resume">CLOSE</button>',
      onFoot: (e) => { if (e.target.closest('[data-f]')) ctx.ui.closeModal(); },
      onClick: (e) => {
        const b = e.target.closest('[data-travel]');
        if (!b) return;
        ctx.audio.play('portal');
        this.onTravel(b.dataset.travel);
      },
    });
  }

  async returnToMenu() {
    const ctx = this.ctx;
    await ctx.ui.wipe('Returning to the menu…');
    this.inGame = false;
    this.mode = 'story';
    ctx.paused = false;
    ctx.player = null;
    this.disposeWorld();
    await this.buildWorld(ctx.state.lastKingdom || 'fire', { menu: true });
    ctx.ui.setScreen('menu');
    ctx.ui.refreshMenu(ctx.save);
    await ctx.ui.wipeOut();
    ctx.save.write(true);
  }

  onItemClick(id) {
    const ctx = this.ctx;
    const it = (ctx.state.inventory || []).find((x) => x.id === id);
    if (!it) return;
    ctx.audio.play('uiClick');
    ctx.ui.toast(it.name + ' — ' + (itemDef(id).desc || itemDef(id).type), '');
  }

  // -------------------------------------------------------
  //  hero switching
  // -------------------------------------------------------
  switchHero() {
    const ctx = this.ctx;
    const st = ctx.state;
    const list = HEROES.filter((h) => isHeroUnlocked(h, st));
    if (list.length < 2) { ctx.ui.toast('Unlock more heroes first', 'err'); return; }
    const idx = list.findIndex((h) => h.id === st.hero);
    const next = list[(idx + 1) % list.length];
    if (next.id === st.hero) return;

    const old = ctx.player;
    const hpK = clamp01(old.hp / old.maxHp);
    const mpK = clamp01(old.mp / old.maxMp);
    const ult = old.ultCharge;
    const pos = old.pos.clone();
    const facing = old.facing;

    this.disposePlayer(old);
    st.hero = next.id;
    const hero = new Hero(ctx, next, st.level);
    hero.abilities = ctx.abilities;
    hero.applyLevel(st.level);
    hero.teleportTo(pos);
    hero.facing = facing;
    ctx.player = hero;
    st.heroLevels[st.hero] = st.level;
    this.applySkills();
    hero.hp = Math.max(1, Math.round(hero.maxHp * hpK));
    hero.mp = Math.round(hero.maxMp * mpK);
    hero.ultCharge = ult;
    hero.iframes = 0.8;
    ctx.cameraRig._init = false;
    ctx.ui.setHeroChip(hero);
    ctx.audio.play('switch');
    ctx.vfx.explosion(pos.clone().setY(1.2), ELEMENTS[next.element]?.color || '#ffffff', 5);
    ctx.ui.announce(next.name.toUpperCase(), next.title, 1.4);
    ctx.save.markDirty();
  }

  // -------------------------------------------------------
  //  settings
  // -------------------------------------------------------
  applySettings(silent = false) {
    const ctx = this.ctx;
    const s = ctx.settings;
    if (!s) return;

    if (ctx.audio?.ready) ctx.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx, amb: s.ambience ? 0.55 : 0 });

    if (ctx.input) {
      ctx.input.sensitivity = s.sensitivity;
      ctx.input.invertY = s.invertY;
      ctx.input.setButtonScale(s.btnScale);
      ctx.input.setJoystickScale(s.joyScale);
    }
    if (ctx.cameraRig) {
      ctx.cameraRig.sensitivity = s.sensitivity;
      ctx.cameraRig.invertY = s.invertY;
    }
    this.adaptive.enabled = s.adaptive;
    this.adaptive.targetFps = s.fps || 60;

    const fpsEl = document.getElementById('fps');
    if (fpsEl) fpsEl.style.display = s.showFps ? '' : 'none';

    // quality preset (rebuilds the world if already playing)
    if (s.preset !== this.presetId) {
      this.presetId = s.preset;
      const p = PRESETS[s.preset];
      ctx.quality = p;
      ctx.engine.applyPreset(p);
      ctx.vfx.setQuality(p.particleMul);
      if (this.inGame && ctx.terrain) {
        const k = ctx.kingdom.id;
        ctx.ui.toast('Rebuilding world for ' + p.label + '…', '');
        this.startGame(k, this.mode);
      }
    }

    const d = DIFFICULTY[s.difficulty] || DIFFICULTY.normal;
    this.hpMul = d.hp; this.dmgMul = d.dmg; this.xpMul = d.xp;

    ctx.save.saveSettings(s);
    ctx.save.markDirty();
    if (!silent) { /* toast handled by caller */ }
  }

  // -------------------------------------------------------
  //  main frame
  // -------------------------------------------------------
  frame(sdt, dt) {
    const ctx = this.ctx;
    if (!ctx.engine) return;
    const t0 = performance.now();

    ctx.time += sdt;

    const playing = this.inGame && !ctx.paused;

    if (playing) {
      ctx.input.pollKeyboard();
      this.handleActions(sdt);

      // simulation
      ctx.timers.update(sdt);
      ctx.cameraRig.update(sdt, ctx.player, ctx.terrain);
      if (ctx.player) ctx.player.update(sdt, ctx.input);

      for (const e of ctx.enemies) e.update(sdt);
      // cull the dead
      for (let i = ctx.enemies.length - 1; i >= 0; i--) {
        const e = ctx.enemies[i];
        if (e._disposed) {
          if (e.boss && this.mode === 'bossRush' && e === this.rushBoss) this.rushBoss = null;
          ctx.enemies.splice(i, 1);
        }
      }

      ctx.combat.update(sdt);
      ctx.abilities.update(sdt);
      ctx.projectiles.update(sdt);
      ctx.vfx.update(sdt);
      ctx.terrain?.update(sdt);
      ctx.environment?.update(sdt, ctx.camera);
      ctx.npcs?.update(sdt);
      this.updateWaves(sdt);
      this.updateHazards(sdt);
      this.updateInteract(sdt);

      this.reachT -= sdt;
      if (this.reachT <= 0) { this.reachT = 0.5; this.checkReachQuests(); }

      // adaptive resolution
      this._frameMs = this._frameMs * 0.9 + dt * 1000 * 0.1;
      if (this.adaptive.enabled) {
        this.adaptive.update(dt * 1000, ctx.quality.resScale);
        const target = ctx.quality.resScale * this.adaptive.effective;
        if (Math.abs(target - ctx.engine.renderScale) > 0.04) ctx.engine.setRenderScale(target);
      }
      if (!ctx.settings.shake) ctx.engine.shakeAmt = 0;

      // camera shake applied after the rig has posed the camera
      ctx.engine.applyShake(ctx.camera, ctx.cameraRig.lookAt);

      // low combo decay handled inside combat
      ctx.save.autosave(sdt);
    } else if (this.inGame && ctx.paused) {
      // paused: keep the frame alive but freeze the world
      ctx.vfx.update(dt * 0.2);
    } else {
      // menu backdrop — slow orbit
      ctx.cameraRig.yaw += dt * 0.055;
      ctx.cameraRig.update(dt * 0.35, ctx.menuFocus || dummyHero(ctx), ctx.terrain);
      ctx.terrain?.update(dt);
      ctx.sky?.update(dt, ctx.camera);
      ctx.environment?.update(dt, ctx.camera);
      ctx.npcs?.update(dt);
      ctx.vfx.update(dt);
      ctx.engine.applyShake(ctx.camera, ctx.cameraRig.lookAt);
    }

    // sky always follows the camera
    ctx.sky?.update(playing ? 0 : dt, ctx.camera);

    if (ctx.ui) ctx.ui.update(dt);
  }

  handleActions(dt) {
    const ctx = this.ctx;
    const inp = ctx.input;
    const p = ctx.player;
    if (!p || !p.alive) { inp.consumeQueue(); return; }

    // ---- pause / map / lock / switch ----
    if (inp.pressed('pause')) { ctx.audio.play('uiOpen'); ctx.ui.openGameMenu(); return; }
    if (ctx.ui.modalOpen) return;
    if (inp.pressed('map')) { ctx.audio.play('uiOpen'); this.openTravelModal(); return; }
    if (inp.pressed('lock')) { ctx.combat.toggleLock(); }
    if (inp.pressed('switch')) this.switchHero();

    // ---- block: hold dodge (tap = dodge, hold = guard) ----
    const heldDodge = inp.held('dodge');
    const rawBlock = inp.held('block');
    if (heldDodge && !this._dodgeDown) { this._dodgeDown = true; this._dodgeT = 0; }
    if (heldDodge && this._dodgeDown) this._dodgeT += dt;
    const wantsBlock = rawBlock || (this._dodgeDown && this._dodgeT > 0.3);
    if (wantsBlock && !this._blocking) { this._blocking = true; p.toggleBlock(true); }
    if (!wantsBlock && this._blocking) {
      this._blocking = false;
      p.toggleBlock(false);
      if (this._dodgeDown && this._dodgeT <= 0.3 && !rawBlock) p.tryDodge();
    }
    if (!heldDodge && this._dodgeDown && this._dodgeT <= 0.3 && !this._blocking) {
      // released quickly without ever blocking
      p.tryDodge();
    }
    if (!heldDodge) this._dodgeDown = false;
    if (inp.pressed('dodge') && this._dodgeT > 0.3) { /* consumed by block */ }

    // ---- combat ----
    if (inp.pressed('attack')) p.tryAttack();
    if (inp.pressed('heavy')) p.tryHeavy();
    if (inp.pressed('skill1')) p.trySkill(1);
    if (inp.pressed('skill2')) p.trySkill(2);
    if (inp.pressed('skill3')) p.trySkill(3);
    if (inp.pressed('ultimate')) p.tryUltimate();

    // ---- jump ----
    if (inp.pressed('jump')) {
      if (p.grounded && !p.busy && !p.blocking) {
        p.grounded = false;
        p.jumpVel = 12.6;
        p.anim.play('jump', { dur: 0.35 });
        ctx.audio.play('jump');
        ctx.vfx.burst(p.pos.clone().setY(0.2), { count: 8, color: ctx.vfx._rgb('#c9bda8'), speed: 3, life: 0.35, size: 0.4, shape: 3, alpha: 0.6 });
      }
    }

    // ---- auto lock-on ----
    if (ctx.settings.autoLock && !ctx.combat.lockTarget) {
      const t = ctx.combat.nearestEnemy(p.pos, 24, 'player');
      if (t) ctx.combat.toggleLock();
    }
    // keep the lock pointed at the nearest threat when it dies
    if (ctx.settings.lockMode === 'auto' && !ctx.combat.lockTarget) {
      this._autoLockT = (this._autoLockT || 0) + dt;
      if (this._autoLockT > 0.6) {
        this._autoLockT = 0;
        const t = ctx.combat.nearestEnemy(p.pos, 18, 'player');
        if (t) { ctx.combat.lockTarget = t; ctx.ui.setLock(t); }
      }
    }

    inp.consumeQueue();
  }

  updateHazards(dt) {
    const ctx = this.ctx;
    const p = ctx.player;
    if (!p || !p.alive || !ctx.environment) return;
    this._hazT = (this._hazT || 0) + dt;
    if (this._hazT < 0.5) return;
    this._hazT = 0;
    for (const h of ctx.environment.hazards || []) {
      if (p.pos.distanceTo(h.pos) < h.radius) {
        ctx.combat.applyHit(p, { dmg: h.dmg, element: h.element || 'fire', source: null, noCrit: true });
        ctx.ui.status('Hazard damage!');
        break;
      }
    }
    // water / lava drowning proxy: standing below the waterline for long
    const wl = ctx.terrain.waterLevel ?? -1e9;
    if (ctx.terrain.heightAt(p.pos.x, p.pos.z) < wl - 1.5 && p.pos.y < wl) {
      this._drownT = (this._drownT || 0) + dt;
      if (this._drownT > 3) {
        this._drownT = 0;
        ctx.combat.applyHit(p, { dmg: p.maxHp * 0.06, element: 'water', source: null, noCrit: true });
        ctx.ui.status('You are swimming');
      }
    } else this._drownT = 0;
  }

  updateInteract(dt) {
    const ctx = this.ctx;
    const p = ctx.player;
    if (!p || !p.alive || !ctx.environment) return;
    // pickups
    for (const pk of ctx.environment.pickups) {
      if (!pk.visible) continue;
      if (p.pos.distanceTo(pk.position) < 3.2) {
        pk.visible = false;
        const u = pk.userData.pickup;
        if (u.kind === 'gold') { this.addGold(u.amount); ctx.ui.toast('+' + u.amount + ' gold', 'xp'); }
        else if (u.kind === 'essence') { this.addItem(this.rng.pick(['fireEssence', 'frostShard', 'stormCore', 'crystalShard', 'shadowDust']), 1); }
        else { this.addItem(this.rng.pick(['ancientCoin', 'obsidianShard', 'elderSap', 'coralShard']), 2); ctx.state.stats.chests++; }
        ctx.audio.play('pickup');
        ctx.vfx.burst(pk.position.clone(), { count: 22, color: ctx.vfx._rgb(u.color || '#ffd76a'), speed: 5, life: 0.7, size: 0.6, vy: 3, shape: 2 });
        ctx.save.markDirty();
      }
    }
    // quest NPCs
    const talkBtn = document.getElementById('btn-talk');
    const npc = ctx.npcs ? ctx.npcs.nearest(p.pos, 5) : null;
    if (talkBtn) talkBtn.classList.toggle('on', !!npc);
    if (npc) {
      const ready = ctx.npcs.isReady(npc);
      ctx.ui.hint((ready ? '💬 ' : '👋 ') + npc.def.name + (ready ? ' has something for you' : ' — greet them'), 0.7);
      if (ctx.input.pressed('interact')) this.openDialogue(npc);
    }
    // portals
    this._portalT = (this._portalT || 0) + dt;
    if (this._portalT < 0.4) return;
    this._portalT = 0;
    for (const pt of ctx.environment.portals) {
      if (p.pos.distanceTo(pt.pos) < 5) {
        ctx.ui.hint('Waystone — hold to travel (tap ◈ to open the map)', 1.6);
        break;
      }
    }
  }
}

// ----------------------------------------------------------
//  helpers
// ----------------------------------------------------------
function d0(id) { return itemDef(id).name; }
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
function frame() { return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }
function disposeDeep(o) {
  if (o.geometry) o.geometry.dispose?.();
  if (o.material) {
    const m = o.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose?.());
    else m.dispose?.();
  }
}
const _dummy = {
  pos: new THREE.Vector3(0, 0, 0), height: 1.8, radius: 0.6, alive: true, group: null,
};
function dummyHero() { return _dummy; }

// ----------------------------------------------------------
//  go
// ----------------------------------------------------------
const game = new Game();
game.boot().catch((e) => {
  console.error(e);
  const m = document.getElementById('load-msg');
  if (m) m.textContent = 'Failed to start: ' + (e && e.message ? e.message : e);
});

export default game;
