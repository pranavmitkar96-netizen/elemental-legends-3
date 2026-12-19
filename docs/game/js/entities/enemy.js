// ============================================================
// enemy.js — enemy entity + 8 AI archetypes:
//             rusher, brute, caster, shielded, flyer,
//             sniper, ranged, swarm
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp, clamp01, lerp, damp, approach, angleDelta, makeRng, TAU } from '../core/util.js';
import { buildCreature } from './characterBuilder.js';
import { Animator } from './anim.js';
import { ELEMENTS } from '../data/elements.js';

const UP = new THREE.Vector3(0, 1, 0);
const rng = makeRng(1337);

export class Enemy {
  constructor(ctx, def, pos, opt = {}) {
    this.ctx = ctx;
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.kind = def.ai || 'rusher';
    this.tier = def.tier || 'common';
    this.element = def.element || 'physical';
    this.team = 'enemy';
    this.friendly = !!opt.friendly;
    this.summonedBy = opt.summonedBy || null;
    this.lifespan = opt.lifespan || 0;
    this.lifetime = 0;

    const s = def.stats;
    const hpMul = opt.hpMul || 1;
    this.maxHp = Math.round(s.hp * hpMul);
    this.hp = this.maxHp;
    this.atk = s.dmg * (opt.dmgMul || 1);
    this.defense = s.def || 0;
    this.baseSpeed = s.speed;
    this.attackRange = s.attackRange;
    this.aggroRange = s.aggroRange;
    this.xp = Math.round(s.xp * (opt.xpMul || 1));
    this.gold = Math.round(s.gold * (opt.goldMul || 1));
    this.loot = def.loot;

    this.alive = true;
    this.radius = clamp(0.5 * (def.model.scale || 1), 0.45, 2.2);
    this.height = clamp(1.7 * (def.model.scale || 1), 1.2, 6.5);
    this.facing = rng.range(0, TAU);
    this.velocity = new THREE.Vector3();
    this.knockVel = new THREE.Vector3();
    this.grounded = true;
    this.jumpVel = 0;
    this.flying = this.kind === 'flyer';
    this.hoverHeight = this.flying ? rng.range(2.6, 4.2) : 0;

    // combat bookkeeping
    this.statuses = [];
    this.staggerGauge = 0;
    this.staggerMax = this.tier === 'miniboss' ? 18 : this.tier === 'elite' ? 12 : 7;
    this.staggered = 0;
    this.shieldHp = 0;
    this.buffArmor = 0;
    this.iframes = 0;
    this.parryWindow = 0;
    this.blocking = false;
    this.staggerable = this.tier !== 'common' ? true : true;
    this.knockbackable = !['brute', 'shielded'].includes(this.kind) || this.tier === 'common';
    this.slowMul = 1;
    this.rooted = false;
    this.frozen = false;
    this.deathHandled = false;
    this.lastHitTime = -99;
    this.vfxColor = def.vfx?.tint || '#ffffff';
    this.voice = def.voice;

    // ai state
    this.state = 'idle';
    this.stateT = 0;
    this.cooldowns = {};
    this.home = pos.clone();
    this.target = null;
    this.aggroT = 0;
    this.wanderT = 0;
    this.wanderDir = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    this.strafeSide = rng.range(0, 1) < 0.5 ? -1 : 1;
    this.strafeT = 0;
    this.attackWindup = 0;
    this.pendingAttack = null;
    this.telegraph = null;
    this.patrolAngle = rng.range(0, TAU);
    this.blockUntil = 0;
    this.evadeT = 0;
    this.flankOffset = rng.range(-1, 1);

    // ---- mesh ----
    const built = buildCreature(Object.assign({}, def.model, { scale: def.model.scale || 1 }));
    this.group = built.group;
    this.parts = built.parts;
    this.anim = new Animator(this.parts, {});
    this.anim.play('idle');
    this.group.position.copy(pos);
    ctx.scene.add(this.group);
    this.pos = this.group.position;

    // soft blob shadow
    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(this.radius * 1.5, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.renderOrder = 2;
    ctx.scene.add(this.shadowBlob);

    // elite/miniboss ground ring
    if (this.tier === 'elite' || this.tier === 'miniboss') {
      const c = new THREE.Color(this.vfxColor);
      this.eliteRing = new THREE.Mesh(
        new THREE.RingGeometry(this.radius * 1.3, this.radius * 1.55, 26),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      this.eliteRing.rotation.x = -Math.PI / 2;
      this.eliteRing.renderOrder = 3;
      this.group.add(this.eliteRing);
    }
  }

  get forward() { return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)); }

  // =======================================================
  //  damage feedback
  // =======================================================
  onHit(dmg, source, info) {
    if (!this.alive) return;
    // ranged types scatter when hit
    if ((this.kind === 'ranged' || this.kind === 'sniper' || this.kind === 'caster') && this.evadeT <= 0 && rng.next() < 0.28) {
      this.evadeT = 1.4;
      this.strafeSide = rng.next() < 0.5 ? -1 : 1;
    }
    this.aggroT = Math.max(this.aggroT, 4);
    if (!this.target || !this.target.alive) this.target = source && source.alive ? source : this.ctx.player;
    if (this.voice?.hit && rng.next() < 0.12) this.ctx.audio.play(this.voice.hit, { vol: 0.5, pitch: rng.range(0.9, 1.2) });
  }

  stagger() {
    if (!this.alive || this.frozen) return;
    this.staggered = 0.9;
    this.state = 'stagger';
    this.stateT = 0;
    this.anim.play('hit', { dur: 0.5 });
    this.ctx.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.7), {
      count: 10, color: this.ctx.vfx._rgb('#fff2a0'), speed: 4, life: 0.5, size: 0.5,
    });
    this.ctx.audio.play('stagger', { vol: 0.6 });
    this.ctx.ui?.status?.(this.name + ' staggered!');
  }

  onDeath() {
    if (!this.alive) return;
    this.alive = false;
    this.anim.play('dead', { dur: 0.9, loop: false });
    this.ctx.audio.play('enemyDie', { pitch: rng.range(0.9, 1.15) });
    // corpse fade
    const g = this.group;
    const ctx = this.ctx;
    const start = ctx.time;
    ctx.timers.add(2.4, () => {
      ctx.scene.remove(g);
      ctx.scene.remove(this.shadowBlob);
      this._disposed = true;
    }, 'enemyFade');
    this._fadeStart = start;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.ctx.scene.remove(this.group);
    this.ctx.scene.remove(this.shadowBlob);
  }

  // =======================================================
  //  target acquisition
  // =======================================================
  findTarget() {
    const ctx = this.ctx;
    if (this.friendly) {
      // friendly summons hunt enemies
      let best = null, bd = 40 * 40;
      for (const e of ctx.enemies) {
        if (!e.alive || e.friendly) continue;
        const d = e.pos.distanceToSquared(this.pos);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }
    const p = ctx.player;
    if (!p || !p.alive) return null;
    const d = this.pos.distanceTo(p.pos);
    const leash = this.home.distanceTo(p.pos);
    if (d <= this.aggroRange && leash < this.aggroRange * 3.4) return p;
    if (this.target && this.target.alive && d < this.aggroRange * 1.7) return p;
    return null;
  }

  // =======================================================
  //  helpers
  // =======================================================
  faceTowards(x, z, dt, rate = 7) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.facing = approach(this.facing, want, rate * dt);
  }

  moveToward(x, z, dt, mul = 1) {
    if (this.rooted || this.frozen) return;
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const sp = this.baseSpeed * mul * this.slowMul;
    this.velocity.x = damp(this.velocity.x, (dx / d) * sp, 9, dt);
    this.velocity.z = damp(this.velocity.z, (dz / d) * sp, 9, dt);
    this.pos.x += this.velocity.x * dt;
    this.pos.z += this.velocity.z * dt;
  }

  moveAway(x, z, dt, mul = 1) {
    if (this.rooted || this.frozen) return;
    const dx = this.pos.x - x, dz = this.pos.z - z;
    const d = Math.hypot(dx, dz) || 1;
    const sp = this.baseSpeed * mul * this.slowMul;
    this.velocity.x = damp(this.velocity.x, (dx / d) * sp, 9, dt);
    this.velocity.z = damp(this.velocity.z, (dz / d) * sp, 9, dt);
    this.pos.x += this.velocity.x * dt;
    this.pos.z += this.velocity.z * dt;
  }

  stopMoving(dt) {
    this.velocity.x = damp(this.velocity.x, 0, 12, dt);
    this.velocity.z = damp(this.velocity.z, 0, 12, dt);
    this.pos.x += this.velocity.x * dt;
    this.pos.z += this.velocity.z * dt;
  }

  strafeAround(target, dt, mul = 0.85) {
    if (this.rooted || this.frozen) return;
    const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    // perpendicular
    const px = (-dz / d) * this.strafeSide, pz = (dx / d) * this.strafeSide;
    const sp = this.baseSpeed * mul * this.slowMul;
    this.velocity.x = damp(this.velocity.x, px * sp, 8, dt);
    this.velocity.z = damp(this.velocity.z, pz * sp, 8, dt);
    this.pos.x += this.velocity.x * dt;
    this.pos.z += this.velocity.z * dt;
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = rng.range(1.2, 2.6); this.strafeSide *= -1; }
  }

  canAttack(key, cd) {
    return (this.cooldowns[key] || 0) <= 0;
  }
  setCooldown(key, cd) { this.cooldowns[key] = cd; }

  /** melee swing in front — returns true if it hit */
  meleeSwing(range, arc, dmgMul = 1) {
    const ctx = this.ctx;
    const origin = this.pos.clone().setY(this.pos.y + this.height * 0.55);
    const dir = this.forward;
    const yaw = Math.atan2(dir.x, dir.z);
    ctx.vfx.slash(origin, yaw + Math.PI, { color: this.vfxColor, size: range * 0.9, dur: 0.24, grow: 1.4 });
    ctx.audio.play('swing', { vol: 0.55, pitch: rng.range(0.85, 1.1) });
    const hits = ctx.combat.inCone(origin, dir, range, arc, this.friendly ? 'enemy' : 'player', 6);
    let any = false;
    for (const t of hits) {
      ctx.combat.applyHit(t, {
        dmg: this.atk * dmgMul, element: this.element, source: this,
        stagger: 0.6, knock: this.tier === 'common' ? 3 : 7,
      });
      any = true;
    }
    return any;
  }

  /** fire a projectile at the target */
  shootAt(target, opt = {}) {
    const ctx = this.ctx;
    const from = this.pos.clone().setY(this.pos.y + this.height * 0.62);
    const aim = target.pos.clone().setY(target.pos.y + (target.height || 1.8) * 0.55);
    const dir = aim.sub(from).normalize();
    const el = ELEMENTS[this.element] || ELEMENTS.physical;
    const count = opt.count || 1;
    const spread = opt.spread || 0.16;
    for (let i = 0; i < count; i++) {
      const d = dir.clone();
      if (count > 1) d.applyAxisAngle(UP, (i / (count - 1) - 0.5) * spread * 2);
      else if (spread) d.applyAxisAngle(UP, rng.range(-spread, spread));
      ctx.projectiles.spawn({
        pos: from.clone().addScaledVector(d, 1.1), dir: d,
        speed: opt.speed || 26, radius: opt.radius || 0.55,
        dmg: this.atk * (opt.dmgMul || 1), element: this.element,
        owner: this.friendly ? 'player' : 'enemy', source: this,
        color: el.color, color2: el.color2,
        homing: opt.homing || 0, life: opt.life || 3.2,
        aoe: opt.aoe || 0, spin: 7, scalePulse: 0.14, wobble: opt.homing ? 0 : 1.2,
        freeze: opt.freeze || 0, knock: opt.knock || 0, dot: opt.dot || null,
      });
    }
    ctx.vfx.burst(from, { count: 8, color: ctx.vfx._rgb(el.color), speed: 3, life: 0.3, size: 0.45 });
    ctx.audio.play(opt.sfx || 'cast', { vol: 0.5, pitch: rng.range(0.9, 1.15) });
  }

  /** telegraphed ground AOE at a point */
  groundAoe(point, radius, delay, dmgMul = 1, extra = {}) {
    const ctx = this.ctx;
    const p = point.clone();
    p.y = ctx.terrain.heightAt(p.x, p.z);
    ctx.vfx.groundMark(p, this.vfxColor, radius, delay + 0.3, { y: p.y, opacity: 0.6, spin: 1.6 });
    ctx.audio.play('spawn', { vol: 0.5 });
    ctx.timers.add(delay, () => {
      if (!this.alive && !extra.always) return;
      ctx.vfx.explosion(p.clone().setY(p.y + 0.4), this.vfxColor, radius * 1.3);
      ctx.combat.areaDamage(p, radius, {
        dmg: this.atk * dmgMul, element: this.element, source: this,
        color: this.vfxColor, knock: extra.knock || 6, stagger: 1.4,
        team: this.friendly ? 'enemy' : 'player',
        freeze: extra.freeze || 0, root: extra.root || 0, slow: extra.slow || 0,
      });
      ctx.engine.shake(0.35, 4);
    }, 'enemyAoe');
  }

  // =======================================================
  //  per-frame
  // =======================================================
  update(dt, inputIgnored) {
    const ctx = this.ctx;
    if (!this.alive) { this.updateDead(dt); return; }

    this.lifetime += dt;
    if (this.lifespan && this.lifetime > this.lifespan) { this.hp = 0; this.onDeath(); return; }

    // timers
    for (const k in this.cooldowns) if (this.cooldowns[k] > 0) this.cooldowns[k] -= dt;
    if (this.iframes > 0) this.iframes -= dt;
    if (this.staggered > 0) this.staggered -= dt;
    if (this.aggroT > 0) this.aggroT -= dt;
    if (this.evadeT > 0) this.evadeT -= dt;
    this.stateT += dt;

    // movement physics (knockback + gravity)
    this.applyPhysics(dt);

    if (this.frozen) {
      this.anim.update(dt, { speed: 0 });
      this.finishTransform();
      return;
    }

    // acquire target
    const t = this.findTarget();
    if (t !== this.target) {
      if (t && !this.target) {
        // just aggroed
        if (this.voice?.aggro) ctx.audio.play(this.voice.aggro, { vol: 0.6, pitch: rng.range(0.9, 1.2) });
        ctx.vfx.ring(this.pos.clone(), { color: this.vfxColor, end: 3.5, dur: 0.4 });
        this.state = 'chase';
        this.stateT = 0;
      }
      this.target = t;
    }

    if (this.staggered > 0) {
      this.stopMoving(dt);
      this.anim.update(dt, { speed: 0 });
      this.finishTransform();
      return;
    }

    if (!this.target || !this.target.alive) {
      this.idleBehaviour(dt);
    } else {
      this.combatBehaviour(dt, this.target);
    }

    // separation from other enemies (cheap, sampled)
    this.separate(dt);

    // animation
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const norm = clamp01(hSpeed / Math.max(1, this.baseSpeed));
    this.pickAnim(norm, dt);

    this.finishTransform();
  }

  updateDead(dt) {
    // sink + fade after death anim
    this.anim.update(dt, { speed: 0 });
    if (this._fadeStart != null) {
      const age = this.ctx.time - this._fadeStart;
      if (age > 1.6) {
        const k = clamp01((age - 1.6) / 0.8);
        this.group.position.y = this.pos.y - k * 2.2;
        this.group.traverse((o) => {
          const m = o.material;
          if (!m || typeof m !== 'object') return;   // never touch a non-material
          if (m.transparent !== undefined && !m.__faded) {
            o.material = m.clone();
            o.material.__faded = true;
            o.material.transparent = true;
          }
          if (o.material && typeof o.material === 'object') o.material.opacity = 1 - k;
        });
      }
    }
    if (this.shadowBlob) this.shadowBlob.visible = false;
  }

  applyPhysics(dt) {
    const ctx = this.ctx;
    // knockback
    if (this.knockVel.lengthSq() > 0.01) {
      this.pos.x += this.knockVel.x * dt;
      this.pos.z += this.knockVel.z * dt;
      this.pos.y += this.knockVel.y * dt;
      this.knockVel.multiplyScalar(Math.exp(-6 * dt));
      if (this.knockVel.lengthSq() < 0.05) this.knockVel.set(0, 0, 0);
    }
    // gravity / flight
    const ground = ctx.terrain.heightAt(this.pos.x, this.pos.z);
    if (this.flying) {
      const wantY = ground + this.hoverHeight + Math.sin(ctx.time * 2 + this.patrolAngle) * 0.35;
      this.pos.y = damp(this.pos.y, wantY, 4, dt);
      this.grounded = false;
    } else if (this.pos.y > ground + 0.02) {
      this.jumpVel -= 32 * dt;
      this.pos.y += this.jumpVel * dt;
      if (this.pos.y <= ground) { this.pos.y = ground; this.jumpVel = 0; this.grounded = true; }
      this.grounded = false;
    } else {
      this.pos.y = ground;
      this.jumpVel = 0;
      this.grounded = true;
    }
    // world bounds
    const bd = Math.hypot(this.pos.x, this.pos.z);
    const limit = ctx.terrain.size * 0.47;
    if (bd > limit) { this.pos.x *= limit / bd; this.pos.z *= limit / bd; }
    // separation from the player's body
    const p = ctx.player;
    if (p && p.alive) {
      const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
      const min = this.radius + p.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
      }
    }
  }

  separate(dt) {
    const list = this.ctx.enemies;
    const min = this.radius * 1.6;
    let n = 0;
    for (const o of list) {
      if (o === this || !o.alive) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.35;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
        if (++n > 3) break;
      }
    }
  }

  finishTransform() {
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facing;
    if (this.shadowBlob) {
      const g = this.ctx.terrain.heightAt(this.pos.x, this.pos.z);
      this.shadowBlob.position.set(this.pos.x, g + 0.05, this.pos.z);
      const air = Math.max(0, this.pos.y - g);
      this.shadowBlob.scale.setScalar(clamp(1 - air * 0.07, 0.3, 1));
      this.shadowBlob.material.opacity = clamp(0.3 - air * 0.03, 0.04, 0.3);
      this.shadowBlob.visible = this.alive;
    }
    if (this.eliteRing) this.eliteRing.rotation.z += 0.02;
  }

  pickAnim(norm, dt) {
    const a = this.anim;
    if (this.state === 'attack' || this.state === 'cast' || this.state === 'stagger' || this.state === 'windup') {
      // hold the action pose until the animator finishes
      if (!a.done) { a.update(dt, { speed: 0 }); return; }
    }
    if (!this.grounded && !this.flying) a.play(this.jumpVel > 0 ? 'jump' : 'fall', { dur: 0.3 });
    else if (this.flying) a.play(norm > 0.15 ? 'run' : 'idle', { dur: 0.4 });
    else if (norm > 0.08) a.play(norm > 0.7 ? 'sprint' : 'run', { dur: 0.3 });
    else if (!['idle', 'dead', 'victory'].includes(a.state)) a.play('idle', { dur: 0.4 });
    a.update(dt, { speed: norm, airborne: !this.grounded, runCycle: norm > 0.7 ? 11 : 7 });
  }

  // =======================================================
  //  behaviours
  // =======================================================
  idleBehaviour(dt) {
    // drift back home, wander
    const dHome = this.pos.distanceTo(this.home);
    if (dHome > 6) {
      this.moveToward(this.home.x, this.home.z, dt, 0.6);
      this.faceTowards(this.home.x, this.home.z, dt, 5);
      this.state = 'return';
    } else {
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = rng.range(2, 5);
        this.patrolAngle += rng.range(-1.4, 1.4);
        this.wanderDir.set(Math.sin(this.patrolAngle), 0, Math.cos(this.patrolAngle));
      }
      if (this.tier === 'common' && !this.flying) {
        this.moveToward(this.home.x + this.wanderDir.x * 3, this.home.z + this.wanderDir.z * 3, dt, 0.28);
        this.faceTowards(this.pos.x + this.wanderDir.x, this.pos.z + this.wanderDir.z, dt, 3);
      } else {
        this.stopMoving(dt);
      }
      this.state = 'idle';
    }
    // ambient bob for flyers handled in physics
  }

  combatBehaviour(dt, target) {
    // dispatch by archetype
    switch (this.kind) {
      case 'rusher': this.aiRusher(dt, target); break;
      case 'brute': this.aiBrute(dt, target); break;
      case 'caster': this.aiCaster(dt, target); break;
      case 'shielded': this.aiShielded(dt, target); break;
      case 'flyer': this.aiFlyer(dt, target); break;
      case 'sniper': this.aiSniper(dt, target); break;
      case 'ranged': this.aiRanged(dt, target); break;
      case 'swarm': this.aiSwarm(dt, target); break;
      default: this.aiRusher(dt, target);
    }
  }

  /** closes distance and spams light melee */
  aiRusher(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    const range = this.attackRange;
    this.faceTowards(target.pos.x, target.pos.z, dt, 11);
    if (d > range * 0.85) {
      this.state = 'chase';
      const lead = this.evadeT > 0 ? 0 : 0;
      this.moveToward(target.pos.x, target.pos.z, dt, 1 + (this.evadeT > 0 ? 0.35 : 0));
    } else if (this.evadeT > 0) {
      // weave out after being hit
      this.strafeAround(target, dt, 1.1);
      this.state = 'weave';
    } else {
      this.stopMoving(dt);
      if (this.canAttack('melee')) {
        this.setCooldown('melee', rng.range(1.0, 1.6));
        this.state = 'attack';
        this.stateT = 0;
        this.anim.play('attack1', { dur: 0.42 });
        this.ctx.timers.add(0.2, () => { if (this.alive) this.meleeSwing(range, 1.7, 1); }, 'atk');
      }
    }
    // berserk at low hp
    if (this.hp < this.maxHp * 0.3 && !this._berserk) {
      this._berserk = true;
      this.baseSpeed *= 1.25;
      this.ctx.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.6), {
        count: 18, color: this.ctx.vfx._rgb('#ff4a4a'), speed: 5, life: 0.6, size: 0.6,
      });
    }
  }

  /** slow, heavy, telegraphed smashes; resists knockback */
  aiBrute(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    this.faceTowards(target.pos.x, target.pos.z, dt, 4.5);
    const windup = this.tier === 'miniboss' ? 0.95 : 0.7;

    if (this.state === 'windup') {
      this.stopMoving(dt);
      // red flash while winding up
      const k = clamp01(this.stateT / windup);
      this.group.traverse((o) => { if (o.material && o.material.emissive) o.material.emissiveIntensity = 1 + k * 3; });
      if (this.stateT >= windup) {
        this.group.traverse((o) => { if (o.material && o.material.emissive) o.material.emissiveIntensity = 1.5; });
        this.state = 'attack';
        this.stateT = 0;
        this.anim.play('heavy', { dur: 0.55 });
        const range = this.attackRange * 1.35;
        this.ctx.timers.add(0.24, () => {
          if (!this.alive) return;
          this.meleeSwing(range, 2.1, 1.6);
          this.ctx.engine.shake(0.4, 4);
          this.ctx.vfx.burst(this.pos.clone().setY(0.4), {
            count: 20, color: this.ctx.vfx._rgb(this.vfxColor), speed: 6, life: 0.5, size: 0.8, shape: 3,
          });
          this.ctx.audio.play('slam', { vol: 0.7 });
        }, 'bruteSmash');
      }
      return;
    }

    if (d > this.attackRange) {
      this.state = 'chase';
      this.moveToward(target.pos.x, target.pos.z, dt, 0.85);
    } else {
      this.stopMoving(dt);
      if (this.canAttack('smash')) {
        this.setCooldown('smash', rng.range(2.6, 4.0));
        this.state = 'windup';
        this.stateT = 0;
      }
    }
  }

  /** keeps mid range, casts bolts / ground AOEs / self buffs */
  aiCaster(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    const preferred = clamp(this.attackRange * 0.75, 7, 16);
    this.faceTowards(target.pos.x, target.pos.z, dt, 6);

    if (this.state === 'cast') {
      this.stopMoving(dt);
      if (this.anim.done) { this.state = 'chase'; }
      return;
    }

    if (d > preferred + 4) {
      this.moveToward(target.pos.x, target.pos.z, dt, 0.9);
      this.state = 'chase';
    } else if (d < preferred - 5) {
      this.moveAway(target.pos.x, target.pos.z, dt, 0.85);
      this.state = 'retreat';
    } else {
      this.strafeAround(target, dt, 0.55);
      this.state = 'strafe';
      if (this.canAttack('cast')) {
        const roll = rng.next();
        if (roll < 0.55) {
          this.setCooldown('cast', rng.range(1.8, 2.8));
          this.state = 'cast';
          this.stateT = 0;
          this.anim.play('cast', { dur: 0.55 });
          this.ctx.timers.add(0.3, () => {
            if (!this.alive) return;
            this.shootAt(target, { count: rng.next() < 0.35 ? 3 : 1, spread: 0.14, speed: 30, dmgMul: 1, homing: rng.next() < 0.4 ? 1.2 : 0 });
          }, 'castBolt');
        } else if (roll < 0.82) {
          this.setCooldown('aoe', rng.range(3.4, 5.2));
          this.state = 'cast';
          this.stateT = 0;
          this.anim.play('cast', { dur: 0.6 });
          this.groundAoe(target.pos.clone(), rng.range(4, 5.5), rng.range(0.7, 1.0), 1.3, {});
        } else {
          // self shield / heal
          this.setCooldown('guard', rng.range(6, 9));
          this.state = 'cast';
          this.stateT = 0;
          this.anim.play('cast', { dur: 0.5 });
          this.shieldHp = Math.round(this.maxHp * 0.35);
          this.ctx.vfx.ring(this.pos.clone(), { color: this.vfxColor, end: 4.5, dur: 0.5 });
          this.ctx.vfx.burst(this.pos.clone().setY(this.pos.y + 1), {
            count: 20, color: this.ctx.vfx._rgb(this.vfxColor), speed: 3, life: 0.7, size: 0.55, vy: 2.5, shape: 2,
          });
          this.ctx.audio.play('heal', { vol: 0.6 });
        }
      }
    }
  }

  /** walks up with a shield up, bashes, raises guard on cooldown */
  aiShielded(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    this.faceTowards(target.pos.x, target.pos.z, dt, 6);

    // guard: high frontal mitigation while not attacking
    const guarding = this.cooldowns.guardDown <= 0 && d < this.attackRange * 2;
    this.blocking = guarding;
    this.buffArmor = guarding ? 0.45 : 0;

    if (this.state === 'windup') {
      this.stopMoving(dt);
      if (this.stateT >= 0.55) {
        this.state = 'attack';
        this.stateT = 0;
        this.anim.play('attack2', { dur: 0.5 });
        this.ctx.timers.add(0.22, () => { if (this.alive) this.meleeSwing(this.attackRange * 1.2, 1.9, 1.25); }, 'bash');
        // shield bash knock
        this.ctx.vfx.ring(this.pos.clone(), { color: this.vfxColor, end: 4, dur: 0.4 });
        this.ctx.audio.play('block', { vol: 0.8 });
        this.setCooldown('guardDown', 3.2);
        this.blocking = false;
        this.buffArmor = 0;
      }
      return;
    }

    if (d > this.attackRange * 0.9) {
      this.moveToward(target.pos.x, target.pos.z, dt, guarding ? 0.7 : 0.95);
      this.state = 'chase';
    } else {
      this.stopMoving(dt);
      if (this.canAttack('bash')) {
        this.setCooldown('bash', rng.range(2.0, 3.0));
        this.state = 'windup';
        this.stateT = 0;
        this.anim.play('block', { dur: 0.5 });
      }
    }
  }

  /** dives in, attacks, retreats repeatedly */
  aiFlyer(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    this.faceTowards(target.pos.x, target.pos.z, dt, 9);

    if (this.state === 'dive') {
      // rush through the target
      this.moveToward(target.pos.x, target.pos.z, dt, 1.9);
      if (d < this.attackRange * 1.1) {
        this.meleeSwing(this.attackRange * 1.2, 2.2, 1.1);
        this.state = 'climb';
        this.stateT = 0;
        // pop upward
        this.knockVel.y = 0;
        this.hoverHeight = clamp(this.hoverHeight + 1.4, 2.4, 7);
        this.ctx.audio.play('swing', { vol: 0.7 });
      } else if (this.stateT > 1.6) { this.state = 'circle'; this.stateT = 0; }
      return;
    }
    if (this.state === 'climb') {
      this.hoverHeight = damp(this.hoverHeight, 4.2, 2.5, dt);
      this.strafeAround(target, dt, 0.9);
      if (this.stateT > 1.1) { this.state = 'circle'; this.stateT = 0; }
      return;
    }

    if (d > 16) {
      this.moveToward(target.pos.x, target.pos.z, dt, 1.15);
      this.state = 'approach';
    } else if (d > this.attackRange * 1.5) {
      this.strafeAround(target, dt, 1.0);
      this.state = 'circle';
      if (this.canAttack('dive') && rng.next() < 0.02) {
        this.setCooldown('dive', rng.range(3.2, 5));
        this.state = 'dive';
        this.stateT = 0;
      }
    } else {
      // in range: mix of dive and ranged chip damage
      if (this.canAttack('dive')) {
        this.setCooldown('dive', rng.range(3.4, 5.4));
        this.state = 'dive';
        this.stateT = 0;
      } else if (this.canAttack('chip')) {
        this.setCooldown('chip', rng.range(1.6, 2.6));
        this.shootAt(target, { speed: 28, dmgMul: 0.85 });
        this.strafeAround(target, dt, 1.1);
      } else {
        this.strafeAround(target, dt, 1.05);
        this.state = 'circle';
      }
    }
  }

  /** long-range single shots with a visible charge telegraph */
  aiSniper(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    const ideal = clamp(this.attackRange * 0.85, 14, 30);
    this.faceTowards(target.pos.x, target.pos.z, dt, 4);

    if (this.state === 'charge') {
      this.stopMoving(dt);
      const k = clamp01(this.stateT / 1.1);
      // charge orb between hands
      if (!this._orb) {
        const c = new THREE.Color(this.vfxColor);
        this._orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.4, 10, 8),
          new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        this._orb.position.set(0, this.height * 0.6, this.radius * 1.4);
        this.group.add(this._orb);
      }
      this._orb.visible = true;
      this._orb.scale.setScalar(0.5 + k * 2.2);
      this._orb.material.opacity = 0.4 + k * 0.6;
      this.ctx.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.6), {
        count: 1, color: this.ctx.vfx._rgb(this.vfxColor), speed: 0.6, life: 0.3, size: 0.5 * k + 0.2,
      });
      if (this.stateT >= 1.1) {
        if (this._orb) { this.group.remove(this._orb); this._orb = null; }
        this.state = 'attack';
        this.stateT = 0;
        this.anim.play('cast', { dur: 0.5 });
        this.shootAt(target, { speed: 58, dmgMul: 2.0, radius: 0.9, aoe: 3.4, sfx: 'thunder', homing: 0.35 });
        this.ctx.engine.shake(0.25, 5);
        this.setCooldown('shot', rng.range(3.4, 5.0));
      }
      return;
    }

    if (d > ideal + 6) {
      this.moveToward(target.pos.x, target.pos.z, dt, 0.9);
      this.state = 'reposition';
    } else if (d < ideal - 8) {
      this.moveAway(target.pos.x, target.pos.z, dt, 1.0);
      this.state = 'kite';
    } else {
      this.strafeAround(target, dt, 0.5);
      this.state = 'aim';
      if (this.canAttack('shot')) {
        this.state = 'charge';
        this.stateT = 0;
        this.setCooldown('shot', rng.range(3.4, 5.0));
        this.anim.play('cast', { dur: 1.2, loop: true });
      }
    }
  }

  /** keeps distance, strafes, fires fast light bolts */
  aiRanged(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    const ideal = clamp(this.attackRange * 0.8, 8, 20);
    this.faceTowards(target.pos.x, target.pos.z, dt, 8);

    if (d > ideal + 5) {
      this.moveToward(target.pos.x, target.pos.z, dt, 1.0);
      this.state = 'chase';
    } else if (d < ideal - 6) {
      this.moveAway(target.pos.x, target.pos.z, dt, 1.1);
      this.state = 'kite';
    } else {
      this.strafeAround(target, dt, 0.9);
      this.state = 'strafe';
      if (this.canAttack('shoot')) {
        this.setCooldown('shoot', rng.range(1.3, 2.0));
        this.state = 'attack';
        this.stateT = 0;
        this.anim.play('attack1', { dur: 0.38 });
        this.ctx.timers.add(0.14, () => {
          if (!this.alive) return;
          this.shootAt(target, { speed: 34, dmgMul: 0.95, count: rng.next() < 0.3 ? 2 : 1, spread: 0.12 });
        }, 'shoot');
      }
      // occasional dodge roll when pressured
      if (d < 7 && this.canAttack('roll') && rng.next() < 0.008) {
        this.setCooldown('roll', 4);
        this.evadeT = 1.0;
        this.strafeSide = rng.next() < 0.5 ? -1 : 1;
      }
    }
  }

  /** packs of small enemies that swarm and lunge */
  aiSwarm(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    this.faceTowards(target.pos.x, target.pos.z, dt, 13);
    // keep a small offset so they don't stack
    const slot = this.patrolAngle;
    const ox = Math.cos(slot) * this.radius * 2.4, oz = Math.sin(slot) * this.radius * 2.4;

    if (d > this.attackRange * 0.9) {
      this.moveToward(target.pos.x + ox, target.pos.z + oz, dt, 1.25);
      this.state = 'swarm';
      // leap attack
      if (d < this.attackRange * 3.4 && this.canAttack('leap') && this.grounded && rng.next() < 0.02) {
        this.setCooldown('leap', rng.range(2.2, 3.6));
        this.jumpVel = 9.5;
        this.grounded = false;
        this.state = 'leap';
      }
    } else {
      this.stopMoving(dt);
      if (this.canAttack('bite')) {
        this.setCooldown('bite', rng.range(0.75, 1.25));
        this.state = 'attack';
        this.stateT = 0;
        this.anim.play('attack1', { dur: 0.34 });
        this.ctx.timers.add(0.15, () => { if (this.alive) this.meleeSwing(this.attackRange, 1.9, 0.9); }, 'bite');
      }
    }
    // leap lands into a bite
    if (this.state === 'leap' && this.grounded && Math.abs(this.jumpVel) < 0.01 && this.stateT > 0.3) {
      if (d < this.attackRange * 1.6) {
        this.meleeSwing(this.attackRange * 1.3, 2.4, 1.15);
        this.ctx.vfx.burst(this.pos.clone().setY(0.3), { count: 10, color: this.ctx.vfx._rgb(this.vfxColor), speed: 4, life: 0.4, size: 0.5, shape: 3 });
      }
      this.state = 'swarm';
      this.stateT = 0;
    }
  }
}
