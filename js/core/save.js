// ============================================================
// save.js — versioned localStorage persistence + autosave
// ============================================================
const KEY = 'elemental_legends_save_v1';
const SETTINGS_KEY = 'elemental_legends_settings_v1';
export const SAVE_VERSION = 3;

export function defaultState() {
  return {
    v: SAVE_VERSION,
    createdAt: Date.now(),
    playtime: 0,
    hero: 'kael',
    unlockedHeroes: ['kael'],
    level: 1,
    xp: 0,
    gold: 500,
    elementalMastery: {},
    heroLevels: {},
    heroXp: {},
    skillPoints: 1,
    skills: {},            // heroId -> [nodeId]
    inventory: [],         // {id,name,rarity,qty,type,icon,stats}
    equipment: {},         // heroId -> {weapon,armor,accessory}
    artifacts: [],
    quests: {},            // questId -> {step, done, accepted}
    mainQuest: 'q_fire_main_1',
    completedQuests: [],
    unlockedKingdoms: ['fire'],
    clearedKingdoms: [],
    visited: [],
    modeUnlocks: { bossRush: false, survival: true, dungeon: true, training: true, challenge: false },
    modeRecords: { bossRush: 0, survival: 0, dungeon: 0, challenge: 0 },
    stats: { kills: 0, bosses: 0, deaths: 0, damage: 0, combo: 0, playtime: 0, chests: 0, mounts: 0 },
    achievements: [],
    settings: null,
    lastKingdom: 'fire',
    lastPos: null,
    flags: {},
    daily: { date: '', quests: [], claimed: [] },
    difficulty: 'normal',
    tutorialsSeen: [],
  };
}

export class Save {
  constructor() {
    this.state = null;
    this.available = true;
    try {
      localStorage.setItem('__el_test', '1');
      localStorage.removeItem('__el_test');
    } catch (e) { this.available = false; }
    this._autosaveT = 0;
    this.dirty = false;
  }

  exists() { return this.available && !!localStorage.getItem(KEY); }

  load() {
    if (!this.available) { this.state = defaultState(); return this.state; }
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) { this.state = defaultState(); return this.state; }
      const data = JSON.parse(raw);
      this.state = this.migrate(data);
    } catch (e) {
      console.warn('save corrupt, starting fresh', e);
      this.state = defaultState();
    }
    return this.state;
  }

  migrate(data) {
    const base = defaultState();
    if (!data || typeof data !== 'object') return base;
    const merged = Object.assign(base, data);
    // forward-only field restoration for older saves
    if ((data.v || 0) < 2) {
      merged.modeRecords = Object.assign(base.modeRecords, data.modeRecords || {});
      merged.daily = base.daily;
    }
    if ((data.v || 0) < 3) {
      merged.artifacts = [];
      merged.achievements = [];
    }
    merged.v = SAVE_VERSION;
    // arrays must stay arrays
    for (const k of ['unlockedHeroes', 'inventory', 'artifacts', 'completedQuests', 'unlockedKingdoms', 'visited', 'achievements', 'tutorialsSeen']) {
      if (!Array.isArray(merged[k])) merged[k] = base[k];
    }
    if (!merged.stats) merged.stats = base.stats;
    return merged;
  }

  write(force = false) {
    if (!this.available || !this.state) return false;
    if (!force && !this.dirty) return false;
    try {
      this.state.v = SAVE_VERSION;
      this.state.savedAt = Date.now();
      localStorage.setItem(KEY, JSON.stringify(this.state));
      this.dirty = false;
      return true;
    } catch (e) {
      console.warn('save failed (storage full?)', e);
      return false;
    }
  }

  markDirty() { this.dirty = true; }

  autosave(dt) {
    if (!this.state) return;
    this.state.playtime += dt;
    this._autosaveT += dt;
    if (this._autosaveT >= 20) {
      this._autosaveT = 0;
      this.write(true);
    }
  }

  wipe() {
    if (!this.available) return;
    localStorage.removeItem(KEY);
    this.state = defaultState();
  }

  // ---------- settings (separate key, survives save wipes) ----------
  loadSettings(fallback) {
    if (!this.available) return { ...fallback };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...fallback };
      return Object.assign({}, fallback, JSON.parse(raw));
    } catch (e) { return { ...fallback }; }
  }
  saveSettings(s) {
    if (!this.available) return;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) {}
  }
}
