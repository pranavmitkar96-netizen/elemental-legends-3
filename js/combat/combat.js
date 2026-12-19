// ============================================================
// combat.js — central authority for damage, criticals, status
//              effects, elemental reactions, combos, lock-on,
//              XP/loot and floating damage numbers.
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp, clamp01, lerp, makeRng, roman } from '../core/util.js';
import { ELEMENTS, reactionOf } from '../data/elements.js';

const ELEMENT_EASE = {
  // multiplier applied to damage when the TARGET's element meets the attack element
  fire: { ice: 1.5, water: 0.7, fire: 0.6, earth: 1.1 },
  ice: { fire: 1.5, water: 0.7, ice: 0.6, lightning: 1.2 },
  lightning: { water: 1.5, earth: 0.7, lightning: 0.6, ice: 1.15 },
  water: { fire: 1.5, earth: 0.7, water: 0.6, lightning: 1.25 },
  earth: { water: 1.5, nature: 1.3, earth: 0.6, fire: 0.85 },
  nature: { fire: 1.6, earth: 1.2, nature: 0.6, ice: 0.8 },
  shadow: { light: 1.5, shadow: 0.6, cosmic: 1.2 },
  light: { shadow: 1.6, light: 0.6, bloodmoon: 1.25 },
  plasma: { lightning: 1.3, ice: 1.2, plasma: 0.7 },
  crystal: { gravity: 1.4, plasma: 1.2, crystal: 0.7 },
  gravity: { crystal: 1.3, cosmic: 1.3, gravity: 0.7 },
  bloodmoon: { light: 1.3, bloodmoon: 0.7, nature: 1.2 },
  cosmic: { gravity: 1.3, shadow: 1.15, cosmic: 0.75 },
  dragon: { cosmic: 1.2, dragon: 0.75, fire: 1.1 },
  physical: {},
};

const REACTION_BONUS = 1.45;

export class Combat {
  constructor(ctx) {
    this.ctx = ctx;
    this.rng = makeRng(77);
    this.lockTarget = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.comboMax = 0;
    this._dmgPool = [];
    this._elState = new Map();     // target -> {element, t}
    this._proj = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this.hitQueue = [];
    this.killCount = 0;
  }

  // =======================================================
  //  target helpers
  // =======================================================
  enemiesOf(team) {
    return team === 'player' ? this.ctx.enemies.filter((e) => e.alive && !e.friendly) : [this.ctx.player].filter((p) => p && p.alive);
  }

  nearestEnemy(pos, maxDist = 40, fromTeam = 'player', exclude = null) {
    let best = null, bd = maxDist * maxDist;
    for (const e of this.ctx.enemies) {
      if (!e.alive || e === exclude) continue;
      if (fromTeam === 'player' && e.friendly) continue;
      if (fromTeam === 'enemy' && e.team !== 'enemy') continue;
      const d = e.pos.distanceToSquared(pos);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** entities in a radius, sorted by distance */
  inRadius(pos, radius, team = 'enemy', limit = 32) {
    const out = [];
    const r2 = radius * radius;
    const list = team === 'enemy' ? this.ctx.enemies : [this.ctx.player];
    for (const e of list) {
      if (!e || !e.alive) continue;
      if (team === 'enemy' && e.friendly) continue;
      const d = e.pos.distanceToSquared(pos);
      if (d <= r2) out.push({ e, d });
    }
    out.sort((a, b) => a.d - b.d);
    return out.slice(0, limit).map((o) => o.e);
  }

  /** enemies in a forward cone */
  inCone(origin, dir, range, arc, team = 'enemy', limit = 12) {
    const out = [];
    const cosA = Math.cos(arc * 0.5);
    for (const e of this.ctx.enemies) {
      if (!e || !e.alive) continue;
      if (team === 'enemy' && e.friendly) continue;
      const dx = e.pos.x - origin.x, dz = e.pos.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d > range + (e.radius || 0.5)) continue;
      if (d < 0.001) { out.push(e); continue; }
      const dot = (dx / d) * dir.x + (dz / d) * dir.z;
      if (dot >= cosA) out.push(e);
    }
    return out.slice(0, limit);
  }

  // =======================================================
  //  damage
  // =======================================================
  computeDamage(base, element, target, opts = {}) {
    let mult = 1;
    const te = target && target.element;
    if (te && element && ELEMENT_EASE[element] && ELEMENT_EASE[element][te] != null) mult *= ELEMENT_EASE[element][te];
    if (target && target.resistElement === element) mult *= 0.6;
    if (target && target.weaknessElement === element) mult *= 1.45;
    if (opts.terrainBonus) mult *= opts.terrainBonus;
    let crit = false;
    if (!opts.noCrit && this.rng.next() < (opts.critChance || 0)) { crit = true; mult *= opts.critMul || 1.8; }
    let dmg = base * mult;
    // defence curve (diminishing)
    const def = target ? target.defense || 0 : 0;
    dmg *= 100 / (100 + def * 2.2);
    if (target && target.buffArmor) dmg *= target.buffArmor;
    if (target && target.phaseDefMul) dmg *= target.phaseDefMul;
    return { dmg: Math.max(1, dmg), crit, mult };
  }

  applyHit(target, info = {}) {
    if (!target || !target.alive) return 0;
    const ctx = this.ctx;
    const source = info.source && info.source.alive ? info.source : ctx.player;
    if (!source) return 0;
    if (target.team === 'player' && target.invuln > 0) return 0;
    if (target.iframes > 0 && target.team === 'player') return 0;
    if (target.parryWindow > 0) {
      target.parryWindow = 0;
      this.onParry(target, source);
      return 0;
    }
    if (target.blocking && target.canBlock && this.isFrontal(target, source)) {
      const reduced = (info.dmg || 0) * 0.18;
      this.spawnNumber(target, reduced, '#8fd8ff');
      target.stamina -= 6;
      ctx.audio.play('block');
      ctx.vfx.impact(this._v.copy(target.pos).setY(target.pos.y + target.height * .6), '#8fd8ff', { count: 10, radius: 1.4 });
      if (target.stamina <= 0) {
        target.blocking = false;
        target.stamina = 0;
        target.stagger?.();
      }
      return reduced;
    }

    const { dmg, crit } = this.computeDamage(info.dmg || 10, info.element, target, info);
    let final = dmg;

    // damage absorbed by shields
    if (target.shieldHp > 0) {
      const absorbed = Math.min(target.shieldHp, final);
      target.shieldHp -= absorbed;
      final -= absorbed;
      this.spawnNumber(target, absorbed, '#7ffff2');
      ctx.vfx.burst(target.pos.clone().setY(target.pos.y + target.height * .6), {
        count: 8, color: ctx.vfx._rgb('#7ffff2'), speed: 4, life: .4, size: .5,
      });
      if (target.shieldHp <= 0) {
        target.shieldHp = 0;
        ctx.ui?.status?.(target === ctx.player ? 'Ward broken' : '');
        ctx.audio.play('shatter');
      }
      if (final <= 0) { this.checkKill(target, source, info); return 0; }
    }

    target.hp -= final;
    target.lastHitTime = ctx.time;
    target.lastHitBy = source;

    // lifesteal
    if (source.lifeSteal && source.alive) this.heal(source, final * source.lifeSteal, false);
    if (source.onHitHeal) this.heal(source, final * source.onHitHeal, false);

    // numbers + fx
    this.spawnNumber(target, final, crit ? '#ffd76a' : target.team === 'player' ? '#ff7a8a' : '#ffffff', crit);
    const hitPos = this._v.copy(target.pos).setY(target.pos.y + target.height * (info.headshot ? .85 : .55));
    const col = (info.element && ELEMENTS[info.element]?.color) || '#ffffff';
    ctx.vfx.impact(hitPos.clone(), col, { count: crit ? 26 : 14, radius: crit ? 2.4 : 1.5, speed: crit ? 8 : 5 });

    if (target.team === 'player') {
      ctx.engine.hurt(Math.min(.75, final / Math.max(40, target.maxHp) * 2.4));
      ctx.engine.shake(Math.min(.5, final / 260), 4.5);
      ctx.audio.play('hurt');
      ctx.ui?.hitFlash?.();
      if (target.hp <= 0) target.onDeath();
    } else {
      ctx.audio.play(crit ? 'hitCrit' : 'hit');
      if (crit) { ctx.engine.hitstop(.06, .07); ctx.engine.shake(.35, 5); }
      else if (final > target.maxHp * .18) { ctx.engine.hitstop(.12, .05); ctx.engine.shake(.22, 5); }
      target.onHit?.(final, source, info);
      // stagger
      if (target.staggerable !== false) {
        target.staggerGauge = (target.staggerGauge || 0) + (info.stagger || .4) * (crit ? 1.6 : 1);
        if (target.staggerGauge >= (target.staggerMax || 8)) {
          target.staggerGauge = 0;
          target.stagger();
        }
      }
      // knockback
      if (info.knock && target.knockbackable !== false) {
        const dir = this._v.copy(target.pos).sub(source.pos).setY(0);
        if (dir.lengthSq() < .001) dir.set(0, 0, 1);
        dir.normalize();
        target.knockVel = (target.knockVel || new THREE.Vector3()).addScaledVector(dir, info.knock);
      }
      this.addCombo();
    }

    // statuses
    if (info.freeze) this.applyStatus(target, { type: 'freeze', duration: info.freeze });
    if (info.root) this.applyStatus(target, { type: 'root', duration: info.root });
    if (info.slow) this.applyStatus(target, { type: 'slow', duration: 3, power: info.slow });
    if (info.dot) this.applyStatus(target, { type: 'dot', duration: info.dot.dur, power: info.dot.dmg, element: info.element });
    if (info.pull) this.applyStatus(target, { type: 'pull', duration: info.pull.dur, power: info.pull.power, target: info.pull.target });
    if (info.element) this.registerElement(target, info.element, source);

    this.checkKill(target, source, info);
    return final;
  }

  isFrontal(target, source) {
    const dx = source.pos.x - target.pos.x, dz = source.pos.z - target.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const fx = Math.sin(target.facing || 0), fz = Math.cos(target.facing || 0);
    return (dx / len) * fx + (dz / len) * fz > 0.25;
  }

  onParry(target, source) {
    const ctx = this.ctx;
    ctx.audio.play('parry');
    ctx.engine.hitstop(.02, .18);
    ctx.engine.flash('#fff6d0', .45);
    ctx.vfx.ring(target.pos.clone().setY(target.pos.y + target.height * .6), { color: '#fff6d0', end: 7, dur: .4 });
    this.addCombo();
    ctx.ui?.announce?.('PARRY!', 'Perfect timing', .7);
    if (source && source.alive) {
      source.staggerGauge = (source.staggerGauge || 0) + 5;
      if (source.staggerGauge >= (source.staggerMax || 8)) { source.staggerGauge = 0; source.stagger(); }
      this.applyHit(source, { dmg: (target.atk || 20) * 1.4, element: 'physical', source: target, stagger: 3, noCrit: false });
    }
    if (target.team === 'player') target.mp = Math.min(target.maxMp, target.mp + 12);
  }

  areaDamage(pos, radius, opts = {}) {
    const team = opts.team || 'enemy';
    const hits = this.inRadius(pos, radius, team, 24);
    const dir = new THREE.Vector3();
    for (const e of hits) {
      const d = Math.max(.6, e.pos.distanceTo(pos));
      const falloff = opts.falloff === false ? 1 : clamp01(1.15 - d / (radius * 1.3));
      const info = Object.assign({}, opts, { dmg: (opts.dmg || 10) * Math.max(.35, falloff) });
      this.applyHit(e, info);
      if (opts.knock) {
        dir.copy(e.pos).sub(pos).setY(0);
        if (dir.lengthSq() < .001) dir.set(0, 0, 1);
        dir.normalize();
        e.knockVel = (e.knockVel || new THREE.Vector3()).addScaledVector(dir, opts.knock * (1 - d / (radius * 1.6)));
      }
      if (opts.pull) {
        dir.copy(pos).sub(e.pos).setY(0).normalize();
        e.knockVel = (e.knockVel || new THREE.Vector3()).addScaledVector(dir, opts.pull * .5);
      }
    }
    if (opts.color) this.ctx.vfx.explosion(pos, opts.color, radius);
    return hits.length;
  }

  heal(entity, amount, showNumber = true) {
    if (!entity || !entity.alive || amount <= 0) return;
    const before = entity.hp;
    entity.hp = Math.min(entity.maxHp, entity.hp + amount);
    const healed = entity.hp - before;
    if (healed > 0 && showNumber) this.spawnNumber(entity, healed, '#7dff9b', false, true);
    if (healed > 0 && entity.team === 'player') this.ctx.vfx.burst(entity.pos.clone().setY(entity.pos.y + 1), {
      count: 12, color: this.ctx.vfx._rgb('#7dff9b'), speed: 2.4, life: .7, size: .5, vy: 2.4, shape: 0,
    });
  }

  // =======================================================
  //  elemental reactions
  // =======================================================
  registerElement(target, element, source) {
    if (!element) return;
    const prev = this._elState.get(target);
    const now = this.ctx.time;
    if (prev && now - prev.t < 3.5 && prev.element !== element) {
      const rx = reactionOf(prev.element, element);
      if (rx) this.triggerReaction(target, rx, prev.element, element, source);
      this._elState.delete(target);
    } else {
      this._elState.set(target, { element, t: now });
    }
  }

  triggerReaction(target, name, a, b, source) {
    const ctx = this.ctx;
    ctx.ui?.announce?.(name, 'ELEMENTAL REACTION', .85);
    ctx.audio.play('ultimate', { vol: .35, pitch: 1.4 });
    ctx.engine.flash('#ffffff', .32);
    ctx.engine.shake(.4, 4);
    const pos = target.pos.clone().setY(target.pos.y + target.height * .55);
    const col = ELEMENTS[a]?.color || '#fff';
    const col2 = ELEMENTS[b]?.color || '#fff';
    ctx.vfx.explosion(pos, col, 6, { color2: col2 });
    ctx.vfx.ring(pos, { color: 0xffffff, end: 9, dur: .5 });
    const bonus = (target.maxHp || 100) * .06 + 40;
    this.applyHit(target, {
      dmg: bonus * REACTION_BONUS, element: a, source: source || ctx.player,
      crit: true, noCrit: false, stagger: 2, color: col2,
    });
    ctx.state.reactions = (ctx.state.reactions || 0) + 1;
    this.addCombo();
  }

  // =======================================================
  //  status effects
  // =======================================================
  applyStatus(target, st) {
    if (!target || !target.alive) return;
    if (!target.statuses) target.statuses = [];
    const existing = target.statuses.find((s) => s.type === st.type);
    if (existing) { existing.duration = Math.max(existing.duration, st.duration); existing.power = Math.max(existing.power || 0, st.power || 0); return; }
    target.statuses.push(Object.assign({ t: 0 }, st));
    if (target.team === 'player') this.ctx.ui?.refreshStatus?.();
  }

  updateStatuses(dt) {
    const ctx = this.ctx;
    const list = [ctx.player, ...ctx.enemies].filter(Boolean);
    for (const e of list) {
      if (!e.statuses || !e.statuses.length || !e.alive) { if (e.statuses) e.statuses.length = 0; continue; }
      for (let i = e.statuses.length - 1; i >= 0; i--) {
        const s = e.statuses[i];
        s.t += dt;
        if (s.type === 'dot') {
          s.tick = (s.tick || 0) + dt;
          if (s.tick >= .75) {
            s.tick -= .75;
            const dmg = s.power * .75;
            e.hp -= dmg;
            this.spawnNumber(e, dmg, ELEMENTS[s.element]?.color || '#ff5c8a');
            ctx.vfx.burst(e.pos.clone().setY(e.pos.y + e.height * .6), { count: 4, color: ctx.vfx._rgb(ELEMENTS[s.element]?.color || '#ff5c8a'), speed: 1.6, life: .5, size: .34 });
            if (e.team === 'player') { e.hp -= 0; ctx.engine.hurt(.12); }
            if (e.hp <= 0) this.checkKill(e, ctx.player, {});
          }
        } else if (s.type === 'pull' && s.target) {
          const dir = s.target.clone().sub(e.pos).setY(0);
          const d = dir.length();
          if (d > .5) { dir.normalize(); e.pos.addScaledVector(dir, s.power * dt); }
        }
        if (s.t >= s.duration) {
          e.statuses.splice(i, 1);
          if (e.team === 'player') ctx.ui?.refreshStatus?.();
        }
      }
      // derived modifiers
      let slowMul = 1, rooted = false, frozen = false;
      for (const s of e.statuses) {
        if (s.type === 'slow') slowMul *= (1 - s.power);
        if (s.type === 'root') rooted = true;
        if (s.type === 'freeze') frozen = true;
      }
      e.slowMul = slowMul;
      e.rooted = rooted;
      e.frozen = frozen;
      e.staggerable = !frozen;
    }
  }

  // =======================================================
  //  combos
  // =======================================================
  addCombo() {
    this.combo++;
    this.comboTimer = 2.4;
    if (this.combo > this.comboMax) this.comboMax = this.combo;
    this.ctx.ui?.setCombo?.(this.combo);
    if (this.combo === 10) this.ctx.ui?.announce?.('10 HITS', 'Relentless', .7);
    if (this.combo === 25) this.ctx.ui?.announce?.('25 HITS', 'DEVASTATING', .8);
    if (this.combo === 50) this.ctx.ui?.announce?.('50 HITS', 'LEGENDARY', 1);
  }

  // =======================================================
  //  kill / rewards
  // =======================================================
  checkKill(target, source, info) {
    if (target.hp > 0 || target.deathHandled) return;
    target.deathHandled = true;
    const ctx = this.ctx;
    if (target === ctx.player) { target.onDeath(); return; }

    ctx.audio.play('enemyDie', { pitch: target.boss ? .6 : 1 });
    ctx.vfx.explosion(target.pos.clone().setY(target.pos.y + target.height * .5), target.vfxColor || '#ffffff', target.boss ? 8 : 3.4);
    ctx.state.stats.kills++;
    this.killCount++;

    // XP + gold
    const xp = target.xp || 10;
    const gold = target.gold || 4;
    ctx.addXp(xp);
    ctx.addGold(gold);
    if (target.boss) {
      ctx.state.stats.bosses++;
      ctx.engine.flash('#ffd76a', .55);
      ctx.engine.hitstop(.02, .5);
      ctx.ui?.announce?.('VICTORY', target.name + ' has fallen', 2.4);
      ctx.killFlash(true);
    } else {
      ctx.killFlash(false);
    }

    // loot
    if (target.loot && this.rng.next() < (target.loot.chance ?? .3)) {
      for (const [mat, n] of Object.entries(target.loot.materials || {})) ctx.addItem(mat, n);
    }

    // quest progress
    ctx.onEnemyKilled(target);

    // combo timer keeps going
    this.addCombo();
    target.onDeath?.();
  }

  // =======================================================
  //  lock-on
  // =======================================================
  toggleLock() {
    if (this.lockTarget && this.lockTarget.alive) { this.lockTarget = null; this.ctx.ui?.setLock?.(null); return null; }
    const p = this.ctx.player;
    const t = this.nearestEnemy(p.pos, 42, 'player');
    this.lockTarget = t;
    this.ctx.ui?.setLock?.(t);
    if (t) this.ctx.audio.play('uiClick');
    return t;
  }
  updateLock() {
    if (this.lockTarget && (!this.lockTarget.alive)) { this.lockTarget = null; this.ctx.ui?.setLock?.(null); }
    if (this.lockTarget) {
      const p = this.ctx.player;
      const d = p.pos.distanceTo(this.lockTarget.pos);
      if (d > 60) { this.lockTarget = null; this.ctx.ui?.setLock?.(null); }
    }
  }

  // =======================================================
  //  damage numbers (DOM, projected)
  // =======================================================
  spawnNumber(target, amount, color = '#fff', crit = false, heal = false) {
    const ui = this.ctx.ui;
    if (!ui) return;
    ui.damageNumber(target, Math.round(amount), color, crit, heal);
  }

  update(dt) {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) { this.combo = 0; this.ctx.ui?.setCombo?.(0); }
    }
    this.updateStatuses(dt);
    this.updateLock();
  }
}
