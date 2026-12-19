// ============================================================
// player.js — third-person hero controller: movement, camera
//              rig, lock-on, combo attacks, dodge/block/parry,
//              jumping, swimming, gliding and climbing.
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp, clamp01, lerp, damp, approach, angleDelta, ease, TAU, makeRng } from '../core/util.js';
import { buildCharacter } from './characterBuilder.js';
import { Animator } from './anim.js';
import { ELEMENTS } from '../data/elements.js';

const UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------
//  camera rig (orbit + lock-on + shake + auto-adjust)
// ---------------------------------------------------------
export class CameraRig {
  constructor(camera, input) {
    this.cam = camera;
    this.input = input;
    this.yaw = 0;
    this.pitch = 0.26;
    this.dist = 7.4;
    this.targetDist = 7.4;
    this.minDist = 2.6;
    this.maxDist = 14;
    this.sensitivity = 1;
    this.invertY = false;
    this.smoothPos = new THREE.Vector3(0, 4, 8);
    this.lookAt = new THREE.Vector3();
    this.target = null;         // lock-on
    this.shoulder = new THREE.Vector3(0.6, 0, 0);
    this.cinematic = null;
    this.intro = null;
    this._init = false;
  }

  setTarget(t) { this.target = t; }

  update(dt, player, terrain) {
    const inp = this.input;
    const look = inp.takeLook();

    if (this.cinematic) { this.updateCinematic(dt); return; }

    // lock-on orbit: keep both in frame
    if (this.target && this.target.alive) {
      const tp = this.target.pos.clone().setY(this.target.pos.y + (this.target.height || 1.8) * .55);
      const pp = player.pos.clone().setY(player.pos.y + 1.4);
      const want = Math.atan2(tp.x - pp.x, tp.z - pp.z);
      this.yaw = damp(this.yaw, want, 9, dt);
      const dx = tp.x - pp.x, dz = tp.z - pp.z;
      const flat = Math.hypot(dx, dz);
      const wantPitch = clamp(Math.atan2(tp.y - pp.y, flat) * -0.6 + 0.2, -0.35, 0.8);
      this.pitch = damp(this.pitch, wantPitch, 5, dt);
      this.targetDist = clamp(6.4 + flat * 0.16, 6, 13);
    } else if (look.x || look.y) {
      this.yaw -= look.x * 0.0055 * this.sensitivity;
      this.pitch += (this.invertY ? look.y : -look.y) * 0.0042 * this.sensitivity;
      this.pitch = clamp(this.pitch, -0.42, 1.15);
    }

    // smoothing the yaw when the player runs (keeps motion readable)
    this.dist = damp(this.dist, this.targetDist, 6, dt);

    const pivot = player.pos.clone().setY(player.pos.y + player.height * 0.72);
    const off = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch) + 0.34,
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).multiplyScalar(this.dist);

    let desired = pivot.clone().add(off);
    // keep camera above terrain
    if (terrain) {
      const ground = terrain.heightAt(desired.x, desired.z) + 1.4;
      if (desired.y < ground) desired.y = ground;
    }
    if (!this._init) { this.smoothPos.copy(desired); this._init = true; }
    this.smoothPos.x = damp(this.smoothPos.x, desired.x, 16, dt);
    this.smoothPos.y = damp(this.smoothPos.y, desired.y, 13, dt);
    this.smoothPos.z = damp(this.smoothPos.z, desired.z, 16, dt);

    this.cam.position.copy(this.smoothPos);
    const lookTarget = this.target && this.target.alive
      ? player.pos.clone().lerp(this.target.pos, 0.28).setY(player.pos.y + player.height * 0.7)
      : pivot;
    this.lookAt.lerp(lookTarget, 1 - Math.exp(-18 * dt));
    this.cam.lookAt(this.lookAt);
  }

  playCinematic(kind, focusPos, duration, onDone) {
    // a second boss (or a cutscene) interrupting an active cinematic must not
    // swallow the running one's callback — otherwise that boss never finishes
    // its intro (introDone stays false forever). Complete it, then take over.
    if (this.cinematic && this.cinematic.onDone) {
      const prev = this.cinematic.onDone;
      this.cinematic = null;
      try { prev(); } catch (e) { console.warn('cinematic handoff failed', e); }
    }
    this.cinematic = { kind, focus: focusPos.clone(), t: 0, duration, onDone, start: this.cam.position.clone() };
  }
  updateCinematic(dt) {
    const c = this.cinematic;
    c.t += dt;
    const t = clamp01(c.t / c.duration);
    const e = ease.inOutCubic(t);
    const f = c.focus;
    let pos;
    if (c.kind === 'orbit' || c.kind === 'fastOrbit') {
      const speed = c.kind === 'fastOrbit' ? 2.4 : 1.2;
      const a = e * Math.PI * 1.6 * speed;
      const r = lerp(26, 16, e);
      pos = new THREE.Vector3(f.x + Math.cos(a) * r, f.y + lerp(16, 9, e), f.z + Math.sin(a) * r);
    } else if (c.kind === 'low') {
      pos = new THREE.Vector3(f.x + lerp(24, 12, e), f.y + lerp(1.5, 5, e), f.z + lerp(14, 8, e));
    } else if (c.kind === 'rise') {
      pos = new THREE.Vector3(f.x + lerp(6, 18, e), f.y + lerp(-4, 22, e), f.z + lerp(30, 20, e));
    } else if (c.kind === 'creep') {
      pos = new THREE.Vector3(f.x + lerp(40, 16, e), f.y + lerp(4, 10, e), f.z + lerp(6, 14, e));
    } else { // epic
      const a = e * Math.PI * 1.2;
      pos = new THREE.Vector3(f.x + Math.cos(a) * lerp(46, 22, e), f.y + lerp(30, 12, e), f.z + Math.sin(a) * lerp(46, 22, e));
    }
    this.cam.position.copy(pos);
    this.cam.lookAt(f.x, f.y + 3, f.z);
    this.smoothPos.copy(pos);
    this.yaw = Math.atan2(this.cam.position.x - f.x, this.cam.position.z - f.z);
    if (t >= 1) {
      const cb = c.onDone;
      this.cinematic = null;
      this._init = false;
      if (cb) cb();
    }
  }
}

// ---------------------------------------------------------
//  hero
// ---------------------------------------------------------
export class Hero {
  constructor(ctx, heroDef, level = 1) {
    this.ctx = ctx;
    this.abilities = ctx.abilities;
    this.def = heroDef;
    this.id = heroDef.id;
    this.name = heroDef.name;
    this.element = heroDef.element;
    this.element2 = heroDef.element2;
    this.weaponKind = heroDef.weapon;
    this.team = 'player';
    this.friendly = false;
    this.level = level;

    // stats
    const s = heroDef.stats;
    this.maxHp = s.hp; this.hp = s.hp;
    this.maxMp = s.mp; this.mp = s.mp;
    this.maxStamina = s.stamina; this.stamina = s.stamina;
    this.atk = s.atk; this.defense = s.def;
    this.baseSpeed = s.spd;
    this.crit = s.crit; this.critDmg = s.critDmg;
    this.mpRegen = s.mpRegen; this.stamRegen = s.stamRegen;
    this.reach = s.reach;

    this.alive = true;
    this.facing = 0;
    this.radius = 0.62;
    this.height = 1.85;
    this.velocity = new THREE.Vector3();
    this.dashVelocity = null;
    this.grounded = true;
    this.jumpVel = 0;
    this.iframes = 0;
    this.invuln = 0;
    this.busy = false;
    this.busyLock = false;
    this.blocking = false;
    this.parryWindow = 0;
    this.staggerGauge = 0;
    this.staggerMax = 12;
    this.shieldHp = 0;
    this.statuses = [];
    this.buffs = [];
    this.cds = {};
    this.ultCharge = 0;
    this.comboIndex = 0;
    this.comboWindow = 0;
    this.lifeSteal = 0;
    this.baseLifeSteal = 0;
    this.transform = null;
    this.deathHandled = false;
    this.staggered = 0;
    this.lastMoveX = 0;
    this.voicePitch = 1;
    this.baseAtk = s.atk;
    this.baseSpeedMul = 1;
    this.swimming = false;
    this.gliding = false;
    this.climbing = false;
    this.staminaLock = 0;

    // mesh
    const built = buildCharacter({
      build: heroDef.build, weapon: heroDef.weapon, lod: ctx.quality.charLOD ? 1 : 0,
      scale: 1, weaponScale: heroDef.weapon === 'greatsword' ? 1.15 : 1,
    });
    this.group = built.group;
    this.parts = built.parts;
    this.anim = new Animator(this.parts, { twoHanded: heroDef.weapon === 'greatsword' || heroDef.weapon === 'hammer' });
    this.anim.play('idle');
    ctx.scene.add(this.group);
    this.pos = this.group.position;
    this.effects = new Map();

    // soft ground glow under the hero
    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.renderOrder = 2;
    ctx.scene.add(this.shadowBlob);
  }

  get forward() { return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)); }
  get targetPoint() {
    const t = this.ctx.combat.lockTarget;
    return t ? t.pos.clone() : null;
  }

  // ---------------- progression ----------------
  applyLevel(l) {
    this.level = l;
    const g = this.def.growth;
    const L = l - 1;
    const base = this.def.stats;
    this.maxHp = Math.round(base.hp + g.hp * L);
    this.maxMp = Math.round(base.mp + g.mp * L);
    this.atk = +(base.atk + g.atk * L).toFixed(1);
    this.defense = +(base.def + g.def * L).toFixed(1);
    this.hp = this.maxHp; this.mp = this.maxMp;
  }

  // ---------------- helpers ----------------
  attachEffect(key, obj, duration) {
    obj.position.y = this.height * 0.5;
    this.group.add(obj);
    this.effects.set(key, { obj, duration, t: 0 });
  }
  detachEffect(key) {
    const e = this.effects.get(key);
    if (!e) return;
    this.group.remove(e.obj);
    e.obj.geometry?.dispose?.();
    e.obj.material?.dispose?.();
    this.effects.delete(key);
  }
  teleportTo(p) {
    this.pos.copy(p);
    this.pos.y = this.ctx.terrain.heightAt(p.x, p.z);
    this.velocity.set(0, 0, 0);
  }
  stagger() {
    if (this.staggerImmune || this.iframes > 0) return;
    this.staggered = Math.max(this.staggered, 0.75);
    this.busy = true;
    this.blocking = false;
    this.anim.play('hit', { dur: 0.5 });
    this.ctx.timers.add(0.75, () => { this.staggered = 0; this.busy = false; }, 'stagger');
  }

  onDeath() {
    if (!this.alive) return;
    this.alive = false;
    this.hp = 0;
    this.anim.play('dead', { dur: 1.2, loop: false });
    this.ctx.state.stats.deaths++;
    this.ctx.onPlayerDeath();
  }

  respawn() {
    this.alive = true;
    this.hp = this.maxHp;
    this.mp = this.maxMp;
    this.stamina = this.maxStamina;
    this.deathHandled = false;
    this.statuses.length = 0;
    this.shieldHp = 0;
    this.transform = null;
    this.staggered = 0;
    this.busy = false;
    this.iframes = 1.2;
    this.anim.play('idle');
    const p = this.ctx.respawnPoint || new THREE.Vector3(0, 0, 0);
    this.teleportTo(p);
    this.ctx.vfx.explosion(this.pos.clone().setY(1.4), '#fff4c2', 7);
  }

  // ---------------- input actions ----------------
  tryAttack() {
    const ctx = this.ctx;
    if (!this.alive || this.staggered > 0) return;
    if (this.blocking) return;
    const element = this.element;
    const E = ELEMENTS[element].abilities;

    if (this.comboWindow > 0) this.comboIndex = (this.comboIndex + 1) % 3;
    else this.comboIndex = 0;
    this.comboWindow = 0.65;

    const key = ['basic', 'basic', 'basic'][this.comboIndex];
    // third hit uses the heavy finisher animation but light cost
    const ab = this.comboIndex === 2
      ? Object.assign({}, E.basic, { name: E.basic.name, dmg: E.basic.dmg * 1.45, stagger: E.basic.stagger * 1.6 })
      : E.basic;

    this.abilities.cast(this, ab, element);
    // combo chain finisher vfx
    if (this.comboIndex === 2) {
      ctx.timers.add(0.2, () => {
        ctx.vfx.slash(this.pos.clone().setY(this.pos.y + 1), this.facing + Math.PI, { color: ELEMENTS[element].color2, size: 3.2, dur: 0.3, grow: 1.7 });
      }, 'combo');
    }
  }

  tryHeavy() {
    if (!this.alive || this.staggered > 0 || this.blocking) return;
    const ab = ELEMENTS[this.element].abilities.heavy;
    this.abilities.cast(this, ab, this.element);
  }

  trySkill(n) {
    if (!this.alive || this.staggered > 0) return;
    const ab = ELEMENTS[this.element].abilities['s' + n];
    this.abilities.cast(this, ab, this.element);
  }

  tryUltimate() {
    if (!this.alive || this.staggered > 0) return;
    const ab = ELEMENTS[this.element].abilities.ult;
    this.abilities.cast(this, ab, this.element);
    this.ultCharge = 0;
  }

  tryDodge() {
    if (!this.alive || this.staggered > 0) return;
    if (this.stamina < 22 || this.iframes > 0) { this.ctx.audio.play('error', { vol: .5 }); return; }
    this.stamina -= 22;
    this.iframes = 0.55;
    this.busy = true;
    this.blocking = false;
    const ctx = this.ctx;
    const dir = this.moveDir.lengthSq() > 0.01 ? this.moveDir.clone() : this.forward.clone().multiplyScalar(-1);
    this.dashVelocity = dir.multiplyScalar(17);
    this.anim.play('dodge', { dur: 0.5 });
    ctx.audio.play('dodge');
    ctx.vfx.ring(this.pos.clone(), { color: ELEMENTS[this.element].color, end: 3.4, dur: 0.35 });
    ctx.vfx.burst(this.pos.clone().setY(0.9), { count: 14, color: ctx.vfx._rgb(ELEMENTS[this.element].color), speed: 4, life: 0.4, size: 0.4, shape: 1 });
    ctx.timers.add(0.5, () => { this.busy = false; }, 'dodge');
    // perfect dodge reward
    if (ctx.combat.lockTarget && ctx.combat.lockTarget.alive) {
      const d = ctx.combat.lockTarget.pos.distanceTo(this.pos);
      if (d < 8) this.ultCharge = Math.min(100, this.ultCharge + 4);
    }
  }

  toggleBlock(on) {
    if (!this.alive || this.staggered > 0) return;
    this.blocking = on;
    if (on) { this.parryWindow = 0.22; this.anim.play('block', { dur: 0.4, loop: true }); }
    else if (this.anim.state === 'block') this.anim.play('idle');
  }

  // ---------------- main update ----------------
  update(dt, input) {
    const ctx = this.ctx;
    if (!this.group) return;

    // timers
    for (const k in this.cds) if (this.cds[k] > 0) this.cds[k] = Math.max(0, this.cds[k] - dt);
    if (this.iframes > 0) this.iframes -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.parryWindow > 0) this.parryWindow -= dt;
    if (this.comboWindow > 0) this.comboWindow -= dt;
    for (const e of this.effects.values()) { e.t += dt; if (e.t > e.duration) this.detachEffect([...this.effects.entries()].find(([, v]) => v === e)[0]); }

    // regen
    if (this.alive) {
      this.mp = Math.min(this.maxMp, this.mp + this.mpRegen * dt * (this.transform ? 1.6 : 1));
      const stamMul = ELEMENTS[this.element].id === 'wind' ? 1.25 : 1;
      if (!this.blocking) this.stamina = Math.min(this.maxStamina, this.stamina + this.stamRegen * stamMul * dt);
      else this.stamina = Math.max(0, this.stamina - 8 * dt);
      // ultimate charges from combat
      if (this.ultCharge < 100 && ctx.combo > 0) this.ultCharge = Math.min(100, this.ultCharge + dt * 1.6);
      // nature passive
      if (this.element === 'nature' || this.element2 === 'nature') {
        this.natureAcc = (this.natureAcc || 0) + dt;
        if (this.natureAcc >= 5) { this.natureAcc = 0; ctx.combat.heal(this, this.maxHp * 0.015); }
      }
      // shield expiry
      if (this.shieldUntil && ctx.time > this.shieldUntil && this.shieldHp > 0) {
        this.shieldHp = 0; this.detachEffect('shield');
      }
      // buff expiry
      for (let i = this.buffs.length - 1; i >= 0; i--) {
        const b = this.buffs[i]; b.t += dt;
        if (b.t >= b.duration) this.buffs.splice(i, 1);
      }
    }

    if (!this.alive) {
      this.anim.update(dt, { speed: 0 });
      this.group.position.copy(this.pos);
      this.shadowBlob.position.set(this.pos.x, this.ctx.terrain.heightAt(this.pos.x, this.pos.z) + 0.05, this.pos.z);
      return;
    }

    // ---- movement input ----
    const move = input.move;
    const camYaw = ctx.cameraRig.yaw;
    let wishX = 0, wishZ = 0;
    if (move.x || move.y) {
      const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
      wishX = move.x * cos - move.y * sin;
      wishZ = -move.x * sin - move.y * cos;
      const len = Math.hypot(wishX, wishZ);
      if (len > 1) { wishX /= len; wishZ /= len; }
    }
    this.moveDir = this.moveDir || new THREE.Vector3();
    this.moveDir.set(wishX, 0, wishZ);
    const moving = this.moveDir.lengthSq() > 0.02;

    // ---- speed ----
    let speed = this.baseSpeed * this.baseSpeedMul;
    for (const b of this.buffs) if (b.speedMul) speed *= b.speedMul;
    if (this.transform) speed *= this.transform.speedMul;
    if (ELEMENTS[this.element].id === 'wind') speed *= 1.08;
    if (this.slowMul) speed *= this.slowMul;
    if (this.blocking) speed *= 0.5;
    if (this.busy && !this.dashVelocity) speed *= 0.42;
    if (this.swimming) speed *= 0.62;
    if (this.gliding) speed *= 1.15;

    // ---- facing ----
    let wantFacing = this.facing;
    if (ctx.combat.lockTarget && ctx.combat.lockTarget.alive) {
      const t = ctx.combat.lockTarget.pos;
      wantFacing = Math.atan2(t.x - this.pos.x, t.z - this.pos.z);
      if (!moving) this.facing = approach(this.facing, wantFacing, 14 * dt);
    }
    if (moving) {
      wantFacing = Math.atan2(this.moveDir.x, this.moveDir.z);
      const turnRate = this.busy ? 7 : 15;
      this.facing = approach(this.facing, wantFacing, turnRate * dt);
      this.lastMoveX = Math.sign(angleDelta(this.facing, wantFacing)) * 0.6;
    } else this.lastMoveX = 0;

    // ---- velocity ----
    const ground = ctx.terrain.heightAt(this.pos.x, this.pos.z);
    const waterLevel = ctx.terrain.waterLevel ?? -1e9;
    this.swimming = ground < waterLevel - 0.4 && this.pos.y < waterLevel + 0.2;

    if (this.dashVelocity) {
      this.pos.x += this.dashVelocity.x * dt;
      this.pos.z += this.dashVelocity.z * dt;
      this.dashVelocity.multiplyScalar(Math.exp(-7 * dt));
      if (this.dashVelocity.lengthSq() < 4) this.dashVelocity = null;
    } else {
      const accel = this.grounded ? 16 : 6;
      this.velocity.x = damp(this.velocity.x, this.moveDir.x * speed, accel, dt);
      this.velocity.z = damp(this.velocity.z, this.moveDir.z * speed, accel, dt);
      this.pos.x += this.velocity.x * dt;
      this.pos.z += this.velocity.z * dt;
    }

    // ---- vertical ----
    if (this.swimming) {
      this.pos.y = damp(this.pos.y, waterLevel - 0.35, 8, dt);
      this.velocity.y = 0; this.grounded = false;
      this.jumpVel = 0;
      if (this.anim.state !== 'swim') this.anim.play('swim', { dur: 0.4 });
    } else {
      if (this.grounded) {
        this.pos.y = ground;
        this.jumpVel = 0;
        this.velocity.y = 0;
      } else {
        this.jumpVel -= 34 * dt;
        this.pos.y += this.jumpVel * dt;
        if (this.pos.y <= ground) {
          this.pos.y = ground;
          if (this.jumpVel < -8) {
            ctx.audio.play('land');
            ctx.vfx.burst(this.pos.clone().setY(0.2), { count: 12, color: ctx.vfx._rgb('#c9bda8'), speed: 3, life: 0.4, size: 0.5, shape: 3, alpha: 0.7 });
            ctx.engine.shake(0.16, 6);
            this.anim.play('land', { dur: 0.3 });
          }
          this.jumpVel = 0;
          this.grounded = true;
        }
      }
    }

    // world bounds
    const bd = Math.hypot(this.pos.x, this.pos.z);
    const limit = ctx.terrain.size * 0.47;
    if (bd > limit) {
      this.pos.x *= limit / bd;
      this.pos.z *= limit / bd;
    }

    // ---- animation state ----
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const norm = clamp01(hSpeed / Math.max(1, this.baseSpeed));
    if (this.staggered > 0) { /* keep hit pose */ }
    else if (!this.grounded) this.anim.play(this.jumpVel > 0 ? 'jump' : 'fall', { dur: 0.3 });
    else if (this.busy && ['attack1', 'attack2', 'attack3', 'heavy', 'cast', 'dodge', 'ult'].includes(this.anim.state) && !this.anim.done) { /* hold */ }
    else if (this.blocking) this.anim.play('block', { loop: true, dur: 0.3 });
    else if (norm > 0.06) this.anim.play(norm > 0.72 ? 'sprint' : 'run', { dur: 0.3 });
    else if (this.anim.state !== 'idle' && !['attack1', 'attack2', 'attack3', 'heavy', 'cast', 'ult', 'victory'].includes(this.anim.state)) this.anim.play('idle', { dur: 0.4 });
    else if (['run', 'sprint'].includes(this.anim.state)) this.anim.play('idle', { dur: 0.4 });

    this.anim.update(dt, { speed: norm, airborne: !this.grounded, runCycle: norm > 0.72 ? 12.5 : 7.5 });

    // ---- apply transform ----
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facing;

    // shadow blob follows terrain
    this.shadowBlob.position.set(this.pos.x, ground + 0.05, this.pos.z);
    const airH = Math.max(0, this.pos.y - ground);
    this.shadowBlob.scale.setScalar(clamp(1 - airH * 0.06, 0.35, 1));
    this.shadowBlob.material.opacity = clamp(0.36 - airH * 0.03, 0.05, 0.36);

    // glow pulse while transformed
    if (this.transform) {
      const p = 0.5 + Math.sin(ctx.time * 9) * 0.4;
      this.parts.core.material.emissiveIntensity = 2.4 + p * 2;
    } else {
      this.parts.core.material.emissiveIntensity = 1.8;
    }
    // weapon orb spin
    if (this.parts.weapon) this.parts.weapon.rotation.z = Math.sin(ctx.time * 1.2) * 0.06;
  }
}
