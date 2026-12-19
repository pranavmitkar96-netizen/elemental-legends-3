// ============================================================
// boss.js — boss entity: cinematic intro, phase transitions,
//            telegraphed attack patterns, enrage, loot.
// Move types: melee, charge, volley, beam, slam, zone,
//             summon, meteor, wave, laser, clone
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp, clamp01, lerp, damp, approach, makeRng, TAU } from '../core/util.js';
import { buildCreature } from './characterBuilder.js';
import { Animator } from './anim.js';
import { ELEMENTS } from '../data/elements.js';

const UP = new THREE.Vector3(0, 1, 0);
const rng = makeRng(90210);

const TELE_COLORS = {
  danger: '#ff3b4e',
  cone: '#ff7a3c',
  safe: '#7dff9b',
};

export class Boss {
  constructor(ctx, def, pos) {
    this.ctx = ctx;
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.title = def.title;
    this.element = def.element;
    this.team = 'enemy';
    this.friendly = false;
    this.boss = true;
    this.tier = def.tier || 'boss';

    const s = def.stats;
    this.maxHp = s.hp;
    this.hp = s.hp;
    this.atk = s.dmg;
    this.defense = s.def || 0;
    this.baseSpeed = s.speed;
    this.attackRange = s.attackRange;
    this.aggroRange = s.aggroRange;
    this.xp = s.xp;
    this.gold = s.gold;
    this.loot = def.loot;
    this.weaknessElement = def.weakness;
    this.resistElement = def.resist;

    this.alive = true;
    this.radius = clamp(1.5 * (def.model.scale / 5), 1.4, 3.4);
    this.height = clamp(3.4 * (def.model.scale / 5), 3, 7);
    this.facing = 0;
    this.velocity = new THREE.Vector3();
    this.knockVel = new THREE.Vector3();
    this.grounded = true;
    this.jumpVel = 0;
    this.flying = ['bird', 'wraith', 'phantom', 'spirit', 'ray', 'serpent', 'drake'].includes(def.model.body);

    this.statuses = [];
    this.staggerGauge = 0;
    this.staggerMax = 46;
    this.staggered = 0;
    this.shieldHp = 0;
    this.iframes = 0;
    this.parryWindow = 0;
    this.blocking = false;
    this.staggerable = false;
    this.knockbackable = false;
    this.slowMul = 1;
    this.rooted = false;
    this.frozen = false;
    this.deathHandled = false;
    this.lastHitTime = -99;
    this.vfxColor = def.vfx?.tint || '#ffffff';
    this.projectileElement = def.vfx?.projectile || this.element;

    // phases
    this.phaseIndex = 0;
    this.phase = def.phases[0];
    this.atkMul = 1;
    this.speedMul = 1;
    this.enraged = false;

    // ai
    this.state = 'intro';
    this.stateT = 0;
    this.target = null;
    this.aggroT = 0;
    this.active = false;            // becomes true after the intro
    this.cooldowns = {};
    this.currentMove = null;
    this.movePhase = null;          // 'windup' | 'active' | 'recover'
    this.moveT = 0;
    this.lastMove = null;
    this.strafeSide = rng.next() < 0.5 ? -1 : 1;
    this.strafeT = 0;
    this.telegraphObjs = [];
    this.pendingHits = [];
    this.zones = [];
    this.clones = [];
    this.sweepAngle = 0;
    this.introDone = false;

    // ---- mesh ----
    const built = buildCreature(Object.assign({}, def.model, { scale: def.model.scale }));
    this.group = built.group;
    this.parts = built.parts;
    this.anim = new Animator(this.parts, {});
    this.anim.play('idle');
    this.group.position.copy(pos);
    ctx.scene.add(this.group);
    this.pos = this.group.position;
    this.home = pos.clone();

    // boss aura ring
    const c = new THREE.Color(this.vfxColor);
    this.auraRing = new THREE.Mesh(
      new THREE.RingGeometry(this.radius * 1.4, this.radius * 1.62, 40),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.renderOrder = 3;
    this.group.add(this.auraRing);

    // shadow blob
    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(this.radius * 1.7, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false })
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.renderOrder = 2;
    ctx.scene.add(this.shadowBlob);

    // health bar is registered by the spawner (clones must not steal it)
  }

  get forward() { return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)); }

  // =======================================================
  //  cinematic intro
  // =======================================================
  startIntro() {
    const ctx = this.ctx;
    const def = this.def;
    this.state = 'intro';
    this.stateT = 0;
    this.active = true;          // fight is running (bar shows during the cinematic)
    ctx.ui?.bossIntro?.(def.intro || { title: def.name, sub: def.title, duration: 3, camera: 'orbit' });
    ctx.audio.play('bossRoar', { vol: 1 });
    ctx.cameraRig?.playCinematic(def.intro?.camera || 'orbit', this.pos.clone().setY(this.pos.y + this.height * 0.5),
      def.intro?.duration || 3.2, () => {
        this.introDone = true;
        this.active = true;
        this.state = 'chase';
        ctx.ui?.bossIntroEnd?.();
        ctx.announce?.(def.name.toUpperCase(), def.title, 1.8);
        ctx.vfx.explosion(this.pos.clone().setY(this.pos.y + this.height * 0.5), this.vfxColor, this.radius * 4);
        ctx.engine.shake(0.8, 2.2);
      });
    // roar vfx
    ctx.vfx.ring(this.pos.clone(), { color: this.vfxColor, end: this.radius * 5, dur: 1.2 });
    ctx.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.6), {
      count: 40, color: ctx.vfx._rgb(this.vfxColor), speed: 9, life: 1, size: 1.2,
    });
    this.anim.play('ult', { dur: 1.6 });
  }

  // =======================================================
  //  damage feedback
  // =======================================================
  onHit(dmg, source) {
    if (!this.alive) return;
    if (!this.active) {
      // damage during the intro is pooled but the fight starts
      this.active = true;
      this.introDone = true;
      this.ctx.ui?.bossIntroEnd?.();
    }
    if (!this.target && source && source.alive) this.target = source;
    this.aggroT = 6;
  }

  stagger() {
    if (!this.alive) return;
    this.staggered = 1.4;
    this.state = 'stagger';
    this.movePhase = null;
    this.clearTelegraphs();
    this.anim.play('hit', { dur: 0.7 });
    this.ctx.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.7), {
      count: 30, color: this.ctx.vfx._rgb('#fff2a0'), speed: 7, life: 0.7, size: 1,
    });
    this.ctx.audio.play('stagger', { vol: 0.9 });
    this.ctx.engine.hitstop(0.03, 0.16);
    this.ctx.ui?.announce?.('STAGGERED', this.name, 1.1);
  }

  onDeath() {
    if (!this.alive) return;
    this.alive = false;
    this.active = false;
    this.clearTelegraphs();
    this.clearZones();
    this.clearClones();
    this.anim.play('dead', { dur: 1.6, loop: false });
    const ctx = this.ctx;
    ctx.audio.play('bossDie', { vol: 1 });
    ctx.engine.hitstop(0.02, 0.7);
    ctx.engine.shake(1, 2);
    // slow-mo explosion sequence
    for (let i = 0; i < 6; i++) {
      ctx.timers.add(i * 0.35, () => {
        const p = this.pos.clone().add(new THREE.Vector3(rng.range(-4, 4), rng.range(0, this.height), rng.range(-4, 4)));
        ctx.vfx.explosion(p, i % 2 ? this.vfxColor : '#ffffff', rng.range(5, 9));
        ctx.engine.shake(0.4, 3);
      }, 'bossDeath');
    }
    ctx.timers.add(2.6, () => {
      ctx.scene.remove(this.group);
      ctx.scene.remove(this.shadowBlob);
      this._disposed = true;
    }, 'bossFade');
    this._fadeStart = ctx.time;
    if (ctx.ui?.boss === this) ctx.ui.hideBoss();
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.clearTelegraphs();
    this.clearZones();
    this.clearClones();
    this.ctx.scene.remove(this.group);
    this.ctx.scene.remove(this.shadowBlob);
  }

  // =======================================================
  //  phases
  // =======================================================
  checkPhase() {
    const frac = clamp01(this.hp / this.maxHp);
    const phases = this.def.phases;
    let idx = this.phaseIndex;
    for (let i = phases.length - 1; i >= 0; i--) {
      if (frac <= phases[i].hpFrom && frac > phases[i].hpTo) { idx = i; break; }
      if (i === 0 && frac > phases[0].hpFrom) idx = 0;
    }
    if (idx !== this.phaseIndex) {
      this.phaseIndex = idx;
      this.phase = phases[idx];
      this.atkMul = this.phase.atkMul || 1;
      this.speedMul = this.phase.speedMul || 1;
      this.enraged = !!this.phase.enraged;
      this.onPhaseChange();
    }
  }

  onPhaseChange() {
    const ctx = this.ctx;
    const ph = this.phase;
    this.movePhase = null;
    this.clearTelegraphs();
    this.state = 'roar';
    this.stateT = 0;
    this.anim.play('ult', { dur: 1.3 });
    ctx.audio.play('bossRoar', { vol: 1, pitch: 0.9 + this.phaseIndex * 0.06 });
    ctx.ui?.announce?.(ph.banner || ph.name, this.name + ' · Phase ' + (this.phaseIndex + 1), 1.9);
    ctx.engine.shake(0.9, 2.4);
    ctx.engine.flash(this.vfxColor, 0.45);
    ctx.vfx.ring(this.pos.clone(), { color: this.vfxColor, end: this.radius * 8, dur: 0.9 });
    ctx.vfx.explosion(this.pos.clone().setY(this.pos.y + this.height * 0.5), this.vfxColor, this.radius * 5);
    // shockwave damage
    ctx.combat.areaDamage(this.pos, this.radius * 6, {
      dmg: this.atk * 0.8, element: this.element, source: this,
      color: this.vfxColor, knock: 16, stagger: 2, team: 'player',
    });
    // clear lingering zones from the old phase
    this.clearZones();
    // reset cooldowns so the new phase opens with a big move
    this.cooldowns = {};
    this.currentMove = null;
    if (this.enraged) {
      this.group.traverse((o) => {
        if (o.material && o.material.emissive) { o.material.__baseEmi = o.material.__baseEmi ?? o.material.emissiveIntensity; }
      });
    }
  }

  // =======================================================
  //  movement helpers
  // =======================================================
  faceTowards(x, z, dt, rate = 5) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.facing = approach(this.facing, want, rate * dt);
  }

  chase(dt, target, mul = 1) {
    if (this.rooted || this.frozen || this.state === 'windupActive') return;
    const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const sp = this.baseSpeed * this.speedMul * this.slowMul * mul;
    this.velocity.x = damp(this.velocity.x, (dx / d) * sp, 6, dt);
    this.velocity.z = damp(this.velocity.z, (dz / d) * sp, 6, dt);
    this.pos.x += this.velocity.x * dt;
    this.pos.z += this.velocity.z * dt;
  }

  stopMoving(dt) {
    this.velocity.x = damp(this.velocity.x, 0, 10, dt);
    this.velocity.z = damp(this.velocity.z, 0, 10, dt);
    this.pos.x += this.velocity.x * dt;
    this.pos.z += this.velocity.z * dt;
  }

  strafe(dt, target, mul = 0.6) {
    if (this.rooted || this.frozen) return;
    const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const px = (-dz / d) * this.strafeSide, pz = (dx / d) * this.strafeSide;
    const sp = this.baseSpeed * this.speedMul * this.slowMul * mul;
    this.velocity.x = damp(this.velocity.x, px * sp, 7, dt);
    this.velocity.z = damp(this.velocity.z, pz * sp, 7, dt);
    this.pos.x += this.velocity.x * dt;
    this.pos.z += this.velocity.z * dt;
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = rng.range(1.4, 3); this.strafeSide *= -1; }
  }

  // =======================================================
  //  telegraph visuals
  // =======================================================
  addTelegraph(obj) { this.telegraphObjs.push(obj); this.ctx.scene.add(obj); return obj; }

  clearTelegraphs() {
    for (const o of this.telegraphObjs) {
      this.ctx.scene.remove(o);
      o.traverse?.((c) => { c.geometry?.dispose?.(); c.material?.dispose?.(); });
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    }
    this.telegraphObjs.length = 0;
  }

  teleArc(range, arc, dur, color) {
    // wedge on the ground in front of the boss
    const geo = new THREE.CircleGeometry(range, 28, -arc / 2 + Math.PI / 2, arc);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || TELE_COLORS.danger), transparent: true, opacity: 0.3,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(this.pos).setY(this.ctx.terrain.heightAt(this.pos.x, this.pos.z) + 0.12);
    m.rotation.z = -this.facing + Math.PI;
    m.renderOrder = 5;
    m.userData.pulse = dur;
    m.userData.baseOpacity = 0.3;
    this.addTelegraph(m);
    return m;
  }

  teleCircle(center, radius, dur, color) {
    const geo = new THREE.CircleGeometry(radius, 40);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || TELE_COLORS.danger), transparent: true, opacity: 0.32,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(center).setY(this.ctx.terrain.heightAt(center.x, center.z) + 0.12);
    m.renderOrder = 5;
    m.userData.pulse = dur;
    m.userData.baseOpacity = 0.32;
    this.addTelegraph(m);
    return m;
  }

  teleLine(from, to, width, dur, color) {
    const len = from.distanceTo(to);
    const geo = new THREE.PlaneGeometry(width, len, 1, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || TELE_COLORS.danger), transparent: true, opacity: 0.3,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    const mid = from.clone().lerp(to, 0.5);
    m.position.copy(mid).setY(this.ctx.terrain.heightAt(mid.x, mid.z) + 0.14);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(to.x - from.x, to.z - from.z);
    m.renderOrder = 5;
    m.userData.pulse = dur;
    m.userData.baseOpacity = 0.3;
    this.addTelegraph(m);
    return m;
  }

  teleMarkers(center, count, radius, dur, color) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rng.range(-0.2, 0.2);
      const r = rng.range(radius * 0.25, radius);
      const p = center.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      this.teleCircle(p, 2.6, dur, color);
    }
  }

  updateTelegraphs(dt) {
    const t = this.ctx.time;
    for (const o of this.telegraphObjs) {
      const base = o.userData.baseOpacity ?? 0.3;
      o.material.opacity = base * (0.6 + 0.55 * Math.abs(Math.sin(t * 7)));
      if (o.userData.spin) o.rotation.z += dt * o.userData.spin;
    }
  }

  // =======================================================
  //  move execution
  // =======================================================
  pickMove() {
    const moves = this.phase.moves || [];
    let pool = moves.filter((m) => m !== this.lastMove);
    if (!pool.length) pool = moves;
    if (!pool.length) return null;
    // weight by cooldown readiness
    const ready = pool.filter((m) => (this.cooldowns[m] || 0) <= 0);
    const list = ready.length ? ready : pool;
    return list[rng.int(0, list.length - 1)];
  }

  beginMove(name, target) {
    const move = this.def.moves[name];
    if (!move) return;
    this.currentMove = { name, def: move };
    this.movePhase = 'windup';
    this.moveT = 0;
    this.lastMove = name;
    this.setCooldown(name, (move.cd || 6) / Math.max(0.6, this.speedMul));
    this.state = 'move';
    this.stopMoving(0.016);

    const ctx = this.ctx;
    ctx.audio.play('bossWindup', { vol: 0.7 });
    const color = TELE_COLORS.danger;

    // telegraph per move type
    switch (move.type) {
      case 'melee': {
        this.teleArc(move.range || 8, move.arc || 2.4, move.windup, color);
        this.anim.play('attack1', { dur: (move.windup || 0.7) + (move.dur || 0.5) });
        break;
      }
      case 'charge': {
        const to = target.pos.clone();
        const dir = to.sub(this.pos).setY(0).normalize();
        const end = this.pos.clone().addScaledVector(dir, move.distance || 40);
        this.teleLine(this.pos, end, (move.width || 5) * 2, move.windup, color);
        this._chargeDir = dir;
        this.anim.play('dodge', { dur: move.windup + 0.4 });
        break;
      }
      case 'volley': {
        this.teleMarkers(target.pos.clone(), move.count || 6, 7, move.windup, color);
        this.anim.play('cast', { dur: (move.windup || 0.6) + 0.3 });
        break;
      }
      case 'beam': case 'laser': {
        if (move.type === 'beam') {
          const dir = this.forward;
          const end = this.pos.clone().addScaledVector(dir, move.range || 34);
          this.teleLine(this.pos, end, (move.radius || 3) * 2, move.windup, TELE_COLORS.cone);
        } else {
          this._laserAngle = this.facing;
          this._laserSweep = 0;
        }
        this.anim.play('cast', { dur: (move.windup || 0.9) + (move.dur || 3) });
        break;
      }
      case 'slam': {
        this.teleCircle(this.pos, move.radius || 12, (move.windup || 1) + (move.delay || 0.35), color);
        this.anim.play('heavy', { dur: (move.windup || 1) + 0.6 });
        break;
      }
      case 'zone': {
        this.teleCircle(target.pos.clone(), move.radius || 9, move.windup, color);
        this.anim.play('cast', { dur: move.windup + 0.4 });
        break;
      }
      case 'meteor': {
        this.teleMarkers(target.pos.clone(), move.count || 7, move.spread || 11, (move.windup || 1) + (move.delay || 0.5), color);
        this.anim.play('cast', { dur: (move.windup || 1) + 0.5 });
        break;
      }
      case 'wave': {
        const dir = this.forward;
        const end = this.pos.clone().addScaledVector(dir, move.width || 30);
        this.teleLine(this.pos, end, (move.radius || 7) * 2, move.windup, color);
        this.anim.play('heavy', { dur: move.windup + 0.6 });
        break;
      }
      case 'summon': case 'clone': {
        this.anim.play('ult', { dur: (move.windup || 1) + 0.5 });
        break;
      }
      default:
        this.teleCircle(this.pos, 8, move.windup || 0.8, color);
    }
  }

  executeMove(target) {
    const m = this.currentMove;
    if (!m) return;
    const move = m.def;
    const ctx = this.ctx;
    const el = ELEMENTS[this.projectileElement] || ELEMENTS.physical;
    const dmgBase = this.atk * this.atkMul;

    switch (move.type) {
      case 'melee': {
        const origin = this.pos.clone().setY(this.pos.y + this.height * 0.55);
        const dir = this.forward;
        const yaw = Math.atan2(dir.x, dir.z);
        ctx.vfx.slash(origin, yaw + Math.PI, { color: this.vfxColor, size: (move.range || 8) * 0.95, dur: 0.3, grow: 1.6 });
        ctx.audio.play('swing', { vol: 0.9, pitch: 0.8 });
        ctx.engine.shake(0.35, 5);
        const hits = ctx.combat.inCone(origin, dir, move.range || 8, move.arc || 2.4, 'player', 6);
        for (const t of hits) {
          ctx.combat.applyHit(t, {
            dmg: dmgBase * (move.dmg || 1.4), element: this.element, source: this,
            knock: move.knock || 12, stagger: 2,
          });
        }
        break;
      }
      case 'charge': {
        const dist = move.distance || 40;
        const dir = this._chargeDir || this.forward;
        const speed = dist / Math.max(0.2, move.dur || 0.8);
        this._charging = { dir, speed, width: (move.width || 5), dmg: dmgBase * (move.dmg || 2.2), hit: new Set(), dist: 0, total: dist };
        ctx.audio.play('bossCharge', { vol: 0.9 });
        break;
      }
      case 'volley': {
        const count = move.count || 7;
        const from = this.pos.clone().setY(this.pos.y + this.height * 0.65);
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + rng.range(-0.15, 0.15);
          const p = target.pos.clone().add(new THREE.Vector3(Math.cos(a) * rng.range(1, 6), 0, Math.sin(a) * rng.range(1, 6)));
          p.y = ctx.terrain.heightAt(p.x, p.z);
          const delay = rng.range(0.35, 0.85);
          ctx.vfx.groundMark(p, this.vfxColor, 2.6, delay + 0.25, { y: p.y, opacity: 0.6, spin: 2.4 });
          ctx.timers.add(delay, () => {
            if (!this.alive) return;
            ctx.vfx.beam(p.clone().setY(p.y + 40), p.clone().setY(p.y + 0.4), { color: el.color, radius: 1.1, dur: 0.2, opacity: 1 });
            ctx.combat.areaDamage(p, 3.4, {
              dmg: dmgBase * (move.dmg || 1.05), element: this.projectileElement, source: this,
              color: el.color, knock: 7, stagger: 1.4, team: 'player',
            });
            ctx.vfx.explosion(p.clone().setY(p.y + 0.4), el.color, 4);
          }, 'volleyHit');
        }
        ctx.audio.play('cast', { vol: 0.9 });
        break;
      }
      case 'beam': {
        const dir = this.forward.clone();
        const origin = this.pos.clone().setY(this.pos.y + this.height * 0.6);
        const range = move.range || 34;
        const radius = move.radius || 3.5;
        const dur = move.dur || 2.2;
        const tick = move.tick || 0.3;
        ctx.audio.play('breath', { vol: 0.95 });
        // sweeping cone breath
        const ticks = Math.ceil(dur / tick);
        for (let i = 0; i < ticks; i++) {
          ctx.timers.add(i * tick, () => {
            if (!this.alive) return;
            const sweep = Math.sin((i / ticks) * Math.PI) * (move.sweep || 0.6) * this.strafeSide;
            const d = this.forward.clone().applyAxisAngle(UP, sweep);
            const to = origin.clone().addScaledVector(d, range);
            ctx.vfx.beam(origin, to, { color: el.color, radius, dur: tick + 0.08, opacity: 0.95 });
            ctx.vfx.beam(origin, to, { color: '#ffffff', radius: radius * 0.45, dur: tick + 0.08, opacity: 0.85 });
            const hits = ctx.combat.inCone(origin, d, range, 0.3, 'player', 8);
            for (const t of hits) {
              ctx.combat.applyHit(t, {
                dmg: dmgBase * (move.dmg || 1.15) * tick, element: this.projectileElement,
                source: this, stagger: 0.5, knock: 2,
              });
            }
            ctx.engine.shake(0.16, 6);
          }, 'beamTick');
        }
        break;
      }
      case 'slam': {
        const radius = move.radius || 12;
        const delay = move.delay || 0.35;
        ctx.audio.play('slam', { vol: 1 });
        ctx.timers.add(delay, () => {
          if (!this.alive) return;
          ctx.vfx.explosion(this.pos.clone().setY(this.pos.y + 0.4), this.vfxColor, radius * 1.4);
          ctx.vfx.ring(this.pos.clone(), { color: this.vfxColor, end: radius * 1.3, dur: 0.6 });
          ctx.combat.areaDamage(this.pos, radius, {
            dmg: dmgBase * (move.dmg || 2), element: this.element, source: this,
            color: this.vfxColor, knock: move.knock || 18, stagger: 2.4,
            freeze: move.freeze || 0, team: 'player',
          });
          ctx.engine.shake(0.8, 2.6);
          ctx.engine.flash(this.vfxColor, 0.3);
          // dust ring
          ctx.vfx.burst(this.pos.clone().setY(0.4), {
            count: 46, color: ctx.vfx._rgb(this.vfxColor), speed: 14, life: 0.9, size: 1.3, shape: 3,
          });
        }, 'slamHit');
        break;
      }
      case 'zone': {
        const center = target.pos.clone();
        center.y = ctx.terrain.heightAt(center.x, center.z);
        const radius = move.radius || 9;
        const dur = move.dur || 6;
        ctx.vfx.groundMark(center, this.vfxColor, radius, dur, { y: center.y, opacity: 0.55, spin: 0.7 });
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1, 1.08, 1, 30, 1, true),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(this.vfxColor), transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        mesh.scale.set(radius, 8, radius);
        mesh.position.copy(center).setY(center.y + 4);
        mesh.renderOrder = 9;
        ctx.scene.add(mesh);
        this.zones.push({
          obj: mesh, pos: center.clone(), radius, t: 0, duration: dur,
          tick: move.tick || 0.5, acc: 0, dmg: dmgBase * (move.dmg || 1.15),
          element: this.projectileElement, source: this, color: this.vfxColor,
          pull: move.pull || 0, slow: move.slow || 0, root: move.root || 0,
        });
        ctx.audio.play('spawn', { vol: 0.85 });
        break;
      }
      case 'meteor': {
        const count = move.count || 7;
        const radius = move.radius || 4.4;
        const spread = move.spread || 11;
        const base = target.pos.clone();
        ctx.audio.play('meteor', { vol: 0.95 });
        for (let i = 0; i < count; i++) {
          const a = rng.range(0, TAU), r = rng.range(0, spread);
          const p = base.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
          p.y = ctx.terrain.heightAt(p.x, p.z);
          const delay = (move.delay || 0.5) + i * 0.17;
          ctx.vfx.groundMark(p, el.color, radius, delay + 0.25, { y: p.y, opacity: 0.65, spin: 2.6 });
          ctx.timers.add(delay, () => {
            if (!this.alive) return;
            const from = p.clone().setY(p.y + 70);
            ctx.vfx.beam(from, p.clone().setY(p.y + 0.4), { color: el.color, radius: 1.8, dur: 0.2, opacity: 1 });
            ctx.vfx.explosion(p.clone().setY(p.y + 0.4), el.color, radius * 1.6);
            ctx.combat.areaDamage(p, radius, {
              dmg: dmgBase * (move.dmg || 1.9), element: this.projectileElement, source: this,
              color: el.color, knock: 10, stagger: 2, freeze: move.freeze || 0, team: 'player',
            });
            ctx.engine.shake(0.4, 3.5);
          }, 'meteorHit');
        }
        break;
      }
      case 'wave': {
        const dir = this.forward.clone();
        const width = move.width || 30;
        const radius = move.radius || 7;
        const speed = move.speed || 16;
        const origin = this.pos.clone();
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(el.color), transparent: true, opacity: 0.75,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.7, radius, 34), mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(origin).setY(origin.y + 0.6);
        ring.renderOrder = 7;
        ctx.scene.add(ring);
        this.zones.push({
          obj: ring, pos: origin.clone(), t: 0, duration: width / speed, travelling: true,
          dir, speed, radius, dmg: dmgBase * (move.dmg || 1.6), element: this.projectileElement,
          source: this, color: el.color, knock: move.knock || 16, hit: new Set(),
        });
        ctx.audio.play('wave', { vol: 0.9 });
        break;
      }
      case 'summon': {
        const n = move.count || 3;
        const kind = move.kind || 'emberImp';
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          const p = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6));
          p.y = ctx.terrain.heightAt(p.x, p.z);
          ctx.spawnMinion({ kind, pos: p, owner: this, duration: 26, hpMul: 0.7, xpMul: 0.4 });
          ctx.vfx.explosion(p.clone().setY(p.y + 1), this.vfxColor, 3.5);
        }
        ctx.audio.play('summon', { vol: 0.9 });
        ctx.ui?.status?.(this.name + ' summons reinforcements');
        break;
      }
      case 'clone': {
        const n = move.count || 3;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rng.range(0, 1);
          const p = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 10, 0, Math.sin(a) * 10));
          p.y = ctx.terrain.heightAt(p.x, p.z);
          const cloneDef = Object.assign({}, this.def, {
            stats: Object.assign({}, this.def.stats, { hp: this.maxHp * 0.12, dmg: this.atk * 0.5 }),
          });
          const c = new Boss(ctx, cloneDef, p);
          c.isIllusion = true;
          c.active = true;
          c.introDone = true;
          c.state = 'chase';
          c.hp = this.maxHp * 0.12;
          c.maxHp = c.hp;
          c.phaseIndex = this.phaseIndex;
          c.phase = this.phase;
          c.atkMul = this.atkMul * 0.6;
          c.speedMul = this.speedMul;
          c.disposable = true;
          c.parent = this;
          ctx.enemies.push(c);
          this.clones.push(c);
          ctx.vfx.explosion(p.clone().setY(p.y + 2), this.vfxColor, 5);
        }
        ctx.audio.play('summon', { vol: 0.9, pitch: 1.2 });
        break;
      }
    }
  }

  clearZones() {
    for (const z of this.zones) {
      if (z.obj) {
        this.ctx.scene.remove(z.obj);
        z.obj.geometry?.dispose?.();
        z.obj.material?.dispose?.();
      }
    }
    this.zones.length = 0;
  }

  clearClones() {
    for (const c of this.clones) {
      if (c.alive) { c.hp = 0; c.alive = false; c.dispose(); }
      const i = this.ctx.enemies.indexOf(c);
      if (i >= 0) this.ctx.enemies.splice(i, 1);
    }
    this.clones.length = 0;
  }

  setCooldown(key, cd) { this.cooldowns[key] = cd; }

  // =======================================================
  //  main update
  // =======================================================
  update(dt) {
    const ctx = this.ctx;
    if (!this.alive) { this.updateDead(dt); return; }

    this.stateT += dt;
    for (const k in this.cooldowns) if (this.cooldowns[k] > 0) this.cooldowns[k] -= dt;
    if (this.staggered > 0) this.staggered -= dt;
    if (this.iframes > 0) this.iframes -= dt;

    this.applyPhysics(dt);
    this.updateTelegraphs(dt);
    this.updateZones(dt);
    this.updateCharge(dt);

    if (this.frozen) { this.anim.update(dt, { speed: 0 }); this.finish(); return; }

    // ---- intro ----
    if (this.state === 'intro') {
      this.stopMoving(dt);
      if (this.introDone) { this.state = 'chase'; this.stateT = 0; }
      else if (!this._introStarted && ctx.player && ctx.player.alive &&
               this.pos.distanceTo(ctx.player.pos) < 44) {
        // the hero has reached the arena — roll the cinematic
        this._introStarted = true;
        this.startIntro();
      }
      this.anim.update(dt, { speed: 0 });
      this.finish();
      return;
    }

    if (this.staggered > 0) {
      this.stopMoving(dt);
      this.anim.update(dt, { speed: 0 });
      this.finish();
      return;
    }

    // phase transition roar
    if (this.state === 'roar') {
      this.stopMoving(dt);
      if (this.stateT > 1.3) { this.state = 'chase'; this.stateT = 0; }
      this.anim.update(dt, { speed: 0 });
      this.finish();
      return;
    }

    const target = (this.target && this.target.alive) ? this.target : ctx.player;
    if (!target || !target.alive) {
      this.stopMoving(dt);
      this.anim.play('idle', { dur: 0.5 });
      this.anim.update(dt, { speed: 0 });
      this.finish();
      return;
    }
    this.target = target;

    if (!this.active) {
      // waiting for the cinematic to finish
      this.stopMoving(dt);
      this.anim.update(dt, { speed: 0 });
      this.finish();
      return;
    }

    this.checkPhase();

    // ---- move state machine ----
    if (this.currentMove) {
      this.updateMove(dt, target);
    } else if (this.state === 'stagger') {
      this.stopMoving(dt);
      if (this.staggered <= 0) { this.state = 'chase'; this.stateT = 0; }
    } else {
      this.decide(dt, target);
    }

    // animation bookkeeping
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const norm = clamp01(hSpeed / Math.max(1, this.baseSpeed));
    if (['move', 'stagger', 'roar', 'intro'].includes(this.state)) {
      if (this.anim.done && !['move'].includes(this.state)) this.anim.play('idle', { dur: 0.4 });
    } else if (norm > 0.1) this.anim.play(norm > 0.7 ? 'sprint' : 'run', { dur: 0.4 });
    else if (!['idle', 'dead'].includes(this.anim.state)) this.anim.play('idle', { dur: 0.5 });
    this.anim.update(dt, { speed: norm, airborne: !this.grounded, runCycle: norm > 0.7 ? 9 : 6 });

    this.finish();
  }

  decide(dt, target) {
    const d = this.pos.distanceTo(target.pos);
    const range = this.attackRange;

    // pick a move when off cooldown and reasonably close (or always for ranged types)
    const wantAttack = d < range * 7 || this.enraged;
    if (wantAttack && rng.next() < 0.035 * (this.enraged ? 1.8 : 1)) {
      const name = this.pickMove();
      if (name && (this.cooldowns[name] || 0) <= 0) {
        this.beginMove(name, target);
        return;
      }
    }

    // positioning
    const preferred = clamp(range * 1.6, 7, 26);
    if (d > preferred + 6) {
      this.chase(dt, target, 1);
      this.state = 'chase';
    } else if (d < preferred - 6) {
      // back off a little, then re-engage
      if (rng.next() < 0.5) { this.strafe(dt, target, 0.55); this.state = 'strafe'; }
      else { this.stopMoving(dt); this.state = 'hold'; }
    } else {
      if (rng.next() < 0.72) { this.strafe(dt, target, this.enraged ? 0.75 : 0.55); this.state = 'strafe'; }
      else { this.stopMoving(dt); this.state = 'hold'; }
    }
    this.faceTowards(target.pos.x, target.pos.z, dt, this.enraged ? 7 : 5);
  }

  updateMove(dt, target) {
    const m = this.currentMove;
    const move = m.def;
    this.moveT += dt;

    if (this.movePhase === 'windup') {
      this.stopMoving(dt);
      this.faceTowards(target.pos.x, target.pos.z, dt, move.type === 'charge' ? 3 : 6);
      // keep the telegraph aimed at the player for tracking moves
      if (move.type === 'melee' && this.telegraphObjs[0]) {
        this.telegraphObjs[0].rotation.z = -this.facing + Math.PI;
        this.telegraphObjs[0].position.set(this.pos.x, this.ctx.terrain.heightAt(this.pos.x, this.pos.z) + 0.12, this.pos.z);
      }
      if (this.moveT >= (move.windup || 0.7)) {
        this.movePhase = 'active';
        this.moveT = 0;
        this.clearTelegraphs();
        this.executeMove(target);
      }
      return;
    }

    if (this.movePhase === 'active') {
      const dur = move.dur || 0.6;
      // continuous moves (charge / laser) update here
      if (move.type === 'laser') this.updateLaser(dt, target, move);
      if (this.moveT >= dur && !this._charging) {
        this.movePhase = 'recover';
        this.moveT = 0;
        this.currentMove = null;
      }
      if (this._charging && this.moveT > dur + 0.6) {
        this._charging = null;
        this.movePhase = 'recover';
        this.moveT = 0;
        this.currentMove = null;
      }
      return;
    }
  }

  updateLaser(dt, target, move) {
    const ctx = this.ctx;
    const el = ELEMENTS[this.projectileElement] || ELEMENTS.physical;
    const range = move.range || 60;
    const radius = move.radius || 3;
    const rotate = move.rotate || 1.5;
    this._laserAngle += rotate * dt * this.strafeSide;
    const dir = new THREE.Vector3(Math.sin(this._laserAngle), 0, Math.cos(this._laserAngle));
    const origin = this.pos.clone().setY(this.pos.y + this.height * 0.62);
    const to = origin.clone().addScaledVector(dir, range);
    ctx.vfx.beam(origin, to, { color: el.color, radius, dur: 0.12, opacity: 0.95 });
    ctx.vfx.beam(origin, to, { color: '#ffffff', radius: radius * 0.4, dur: 0.12, opacity: 0.9 });
    // damage
    const hits = ctx.combat.inCone(origin, dir, range, 0.14, 'player', 8);
    for (const t of hits) {
      ctx.combat.applyHit(t, {
        dmg: this.atk * this.atkMul * (move.dmg || 1.5) * (move.tick || 0.25),
        element: this.projectileElement, source: this, stagger: 0.6, knock: 1.5,
      });
    }
    this.faceTowards(target.pos.x, target.pos.z, dt, 0); // boss doesn't turn during laser
    ctx.engine.shake(0.14, 7);
    if (this.moveT % 0.5 < 0.03) ctx.audio.play('thunder', { vol: 0.4, pitch: 0.7 });
  }

  updateCharge(dt) {
    const c = this._charging;
    if (!c) return;
    const ctx = this.ctx;
    const step = c.speed * dt;
    this.pos.x += c.dir.x * step;
    this.pos.z += c.dir.z * step;
    c.dist += step;
    this.facing = Math.atan2(c.dir.x, c.dir.z);
    // dust + impact along the path
    ctx.vfx.burst(this.pos.clone().setY(0.5), { count: 5, color: ctx.vfx._rgb(this.vfxColor), speed: 6, life: 0.5, size: 1, shape: 3, alpha: 0.8 });
    ctx.engine.shake(0.3, 6);
    // hit the player
    const p = ctx.player;
    if (p && p.alive && !c.hit.has(p)) {
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < c.width + p.radius) {
        c.hit.add(p);
        ctx.combat.applyHit(p, { dmg: c.dmg, element: this.element, source: this, knock: 24, stagger: 3 });
        ctx.engine.shake(0.9, 3);
        ctx.engine.flash(this.vfxColor, 0.4);
      }
    }
    if (c.dist >= c.total) {
      this._charging = null;
      ctx.vfx.explosion(this.pos.clone().setY(0.6), this.vfxColor, 8);
      ctx.combat.areaDamage(this.pos, 7, {
        dmg: c.dmg * 0.6, element: this.element, source: this, color: this.vfxColor, knock: 16, stagger: 2, team: 'player',
      });
      ctx.engine.shake(0.7, 3);
    }
  }

  updateZones(dt) {
    const ctx = this.ctx;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      if (z.t >= z.duration) {
        ctx.scene.remove(z.obj);
        z.obj.geometry?.dispose?.();
        z.obj.material?.dispose?.();
        this.zones.splice(i, 1);
        continue;
      }
      if (z.travelling) {
        z.pos.addScaledVector(z.dir, z.speed * dt);
        z.obj.position.copy(z.pos).setY(z.pos.y + 0.6);
        // damage anything the wave passes through
        const hits = ctx.combat.inRadius(z.pos, z.radius, 'player', 6);
        for (const t of hits) {
          if (z.hit.has(t)) continue;
          z.hit.add(t);
          ctx.combat.applyHit(t, { dmg: z.dmg, element: z.element, source: z.source, knock: z.knock || 14, stagger: 2 });
        }
        // fade out at the end of its travel
        const k = 1 - clamp01(z.t / z.duration);
        z.obj.material.opacity = 0.75 * k;
        continue;
      }
      // static zone tick
      z.acc += dt;
      if (z.acc >= (z.tick || 0.5)) {
        z.acc = 0;
        const hits = ctx.combat.inRadius(z.pos, z.radius, 'player', 8);
        for (const t of hits) {
          const info = { dmg: z.dmg * (z.tick || 0.5), element: z.element, source: z.source, stagger: 0.4 };
          if (z.pull) info.pull = { dur: 0.5, power: z.pull, target: z.pos.clone() };
          if (z.slow) info.slow = z.slow;
          if (z.root) info.root = z.root;
          ctx.combat.applyHit(t, info);
        }
        ctx.vfx.burst(z.pos.clone().setY(z.pos.y + 0.6), {
          count: 5, color: ctx.vfx._rgb(z.color), speed: z.radius * 0.5, life: 0.5, size: 0.9, shape: 1, alpha: 0.7,
        });
      }
      if (z.obj) { z.obj.rotation.y += dt * 0.5; z.obj.position.y = z.pos.y + 4 + Math.sin(ctx.time * 2) * 0.2; }
    }
  }

  applyPhysics(dt) {
    const ctx = this.ctx;
    if (this.knockVel.lengthSq() > 0.01) {
      this.pos.x += this.knockVel.x * dt;
      this.pos.z += this.knockVel.z * dt;
      this.pos.y += this.knockVel.y * dt;
      this.knockVel.multiplyScalar(Math.exp(-6 * dt));
      if (this.knockVel.lengthSq() < 0.05) this.knockVel.set(0, 0, 0);
    }
    const ground = ctx.terrain.heightAt(this.pos.x, this.pos.z);
    if (this.flying) {
      const wantY = ground + this.height * 0.55 + Math.sin(ctx.time * 1.4) * 0.5;
      this.pos.y = damp(this.pos.y, wantY, 3, dt);
      this.grounded = false;
    } else {
      this.pos.y = ground;
      this.grounded = true;
    }
    const bd = Math.hypot(this.pos.x, this.pos.z);
    const limit = ctx.terrain.size * 0.45;
    if (bd > limit) { this.pos.x *= limit / bd; this.pos.z *= limit / bd; }
    // gentle push so the player can't stand inside the boss
    const p = ctx.player;
    if (p && p.alive) {
      const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
      const min = this.radius + p.radius + 0.4;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.35;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
      }
    }
  }

  updateDead(dt) {
    this.anim.update(dt, { speed: 0 });
    if (this._fadeStart != null) {
      const age = this.ctx.time - this._fadeStart;
      if (age > 1.6) {
        const k = clamp01((age - 1.6) / 1.4);
        this.group.position.y = this.pos.y - k * 4;
        this.group.traverse((o) => {
          const m = o.material;
          if (!m || typeof m !== 'object') return;   // never touch a non-material
          if (!m.__faded) {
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

  finish() {
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facing;
    if (this.auraRing) {
      this.auraRing.rotation.z += 0.03;
      this.auraRing.material.opacity = 0.55 + Math.sin(this.ctx.time * 3) * 0.25;
    }
    if (this.shadowBlob) {
      const g = this.ctx.terrain.heightAt(this.pos.x, this.pos.z);
      this.shadowBlob.position.set(this.pos.x, g + 0.05, this.pos.z);
      const air = Math.max(0, this.pos.y - g);
      this.shadowBlob.scale.setScalar(clamp(1 - air * 0.04, 0.4, 1));
      this.shadowBlob.material.opacity = clamp(0.36 - air * 0.02, 0.08, 0.36);
      this.shadowBlob.visible = this.alive;
    }
    // enraged glow
    if (this.enraged) {
      const pulse = 2 + Math.sin(this.ctx.time * 7) * 1.2;
      this.group.traverse((o) => {
        if (o.material && o.material.emissive && o.material.emissiveIntensity !== undefined && o.material.__glow !== false) {
          if (o.material.__baseEmi == null) o.material.__baseEmi = o.material.emissiveIntensity;
          o.material.emissiveIntensity = o.material.__baseEmi + pulse;
        }
      });
    }
  }
}
