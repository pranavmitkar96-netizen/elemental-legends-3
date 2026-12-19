// ============================================================
// abilities.js — executes every ability `type` defined in
//                 data/elements.js (90 abilities across 15 elements)
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp, clamp01, lerp, makeRng, TAU, ease } from '../core/util.js';
import { ELEMENTS } from '../data/elements.js';

export class Abilities {
  constructor(ctx) {
    this.ctx = ctx;
    this.rng = makeRng(555);
    this.fields = [];      // persistent AOE fields
    this.turrets = [];     // orbiting auto-attackers
    this.walls = [];       // blocking/damaging walls
    this.clones = [];      // shadow clones / summons
    this.pending = [];     // delayed actions (meteors, ground AOEs)
    this._v = new THREE.Vector3();
  }

  // =======================================================
  //  casting
  // =======================================================
  canCast(hero, ab) {
    if (!hero || !hero.alive) return { ok: false, reason: 'Down' };
    if (ab.type === 'transform' && hero.ultCharge < 100) return { ok: false, reason: 'Ultimate not ready' };
    if (ab.type !== 'transform' && hero.mp < (ab.cost || 0)) return { ok: false, reason: 'Not enough mana' };
    const cd = hero.cds[ab.id] || 0;
    if (cd > 0) return { ok: false, reason: cd.toFixed(1) + 's' };
    if (hero.busy && hero.busyLock) return { ok: false, reason: 'Busy' };
    return { ok: true };
  }

  cast(hero, ab, elementId) {
    const ctx = this.ctx;
    const chk = this.canCast(hero, ab);
    if (!chk.ok) {
      if (hero === ctx.player) {
        ctx.audio.play('error');
        ctx.ui?.hint?.(chk.reason);
      }
      return false;
    }

    const el = ELEMENTS[elementId] || ELEMENTS.fire;
    const color = el.color, color2 = el.color2;

    // pay
    if (ab.type === 'transform') hero.ultCharge = 0;
    else hero.mp = Math.max(0, hero.mp - (ab.cost || 0));
    hero.cds[ab.id] = ab.cd || 0;
    if (elementId === 'plasma') for (const k in hero.cds) hero.cds[k] *= 1; // cooldown reduction applied at read time

    // animation + audio
    const animState = ab.type === 'melee' || ab.type === 'meleeDash' ? 'attack2'
      : ab.type === 'dash' || ab.type === 'blink' ? 'dodge'
        : ab.type === 'transform' ? 'ult' : 'cast';
    const dur = ab.type === 'melee' || ab.type === 'meleeDash' ? .4 : ab.type === 'transform' ? 1.3 : .55;
    hero.anim?.play(animState, { dur, dir: hero.lastMoveX || 0 });
    hero.busy = true;
    hero.busyLock = ab.type === 'meleeDash' || ab.type === 'transform' || ab.type === 'charge';
    ctx.timers.add(dur * (ab.type === 'melee' || ab.type === 'meleeDash' ? .8 : 1), () => { hero.busy = false; hero.busyLock = false; }, 'busy');

    ctx.audio.cast(elementId, ab.type === 'transform' ? 'ultimate' : ab.type === 'heavy' ? 'heavy' : 'basic');
    if (ab.type === 'transform') {
      ctx.audio.play('ultReady');
      ctx.audio.voice(hero.voicePitch || 1, .7, 1);
      ctx.engine.flash(color, .6);
      ctx.engine.shake(.7, 2.6);
      ctx.announce(ab.name.toUpperCase(), hero.name + ' transforms', 1.6);
    } else if ((ab.cd || 0) >= 8) {
      ctx.engine.shake(.25, 4);
    }

    // execute
    const origin = hero.pos.clone();
    const dir = hero.forward.clone();
    const at = hero.targetPoint ? hero.targetPoint.clone() : null;

    switch (ab.type) {
      case 'melee': this.doMelee(hero, ab, elementId, color, false); break;
      case 'meleeDash': this.doMelee(hero, ab, elementId, color, true); break;
      case 'projectile': this.doProjectile(hero, ab, elementId, color, color2); break;
      case 'spread': this.doSpread(hero, ab, elementId, color, color2); break;
      case 'beam': this.doBeam(hero, ab, elementId, color, color2); break;
      case 'charge': this.doBeam(hero, ab, elementId, color, color2); break;
      case 'aoe': this.doAoe(hero, ab, elementId, color); break;
      case 'groundAoe': this.doGroundAoe(hero, ab, elementId, color); break;
      case 'field': this.doField(hero, ab, elementId, color, color2); break;
      case 'dash': this.doDash(hero, ab, elementId, color); break;
      case 'blink': this.doBlink(hero, ab, elementId, color); break;
      case 'buff': this.doBuff(hero, ab, elementId, color); break;
      case 'shield': this.doShield(hero, ab, elementId, color); break;
      case 'heal': this.doHeal(hero, ab, elementId, color); break;
      case 'summon': case 'clone': this.doSummon(hero, ab, elementId, color); break;
      case 'wall': this.doWall(hero, ab, elementId, color); break;
      case 'turret': this.doTurret(hero, ab, elementId, color); break;
      case 'meteor': this.doMeteor(hero, ab, elementId, color); break;
      case 'pull': this.doPull(hero, ab, elementId, color); break;
      case 'chain': this.doChain(hero, ab, elementId, color); break;
      case 'transform': this.doTransform(hero, ab, elementId, color); break;
      default: this.doAoe(hero, ab, elementId, color);
    }
    return true;
  }

  // ---------------- individual types ----------------
  doMelee(hero, ab, el, color, dash) {
    const ctx = this.ctx;
    const range = (ab.range || 2.5) * (hero.reach || 1);
    const arc = ab.arc || 1.8;

    if (dash && ab.dash) {
      const target = ctx.combat.nearestEnemy(hero.pos, 26, hero.team === 'player' ? 'player' : 'enemy');
      const dir = target ? this._v.copy(target.pos).sub(hero.pos).setY(0).normalize().clone() : hero.forward.clone();
      hero.dashVelocity = dir.multiplyScalar(ab.dash);
      hero.iframes = Math.max(hero.iframes || 0, .35);
      ctx.vfx.ring(hero.pos.clone(), { color, end: 4, dur: .35 });
    }

    const swingAt = () => {
      const origin = hero.pos.clone().setY(hero.pos.y + hero.height * .55);
      const dir = hero.forward.clone();
      // arc vfx
      const yaw = Math.atan2(dir.x, dir.z);
      ctx.vfx.slash(origin, yaw + Math.PI, { color, size: range * .95, dur: .26, grow: 1.4, opacity: .95 });
      if (ab.dmg > 1.8) ctx.vfx.slash(origin, yaw + Math.PI + .5, { color: '#ffffff', size: range * .8, dur: .3, grow: 1.5, opacity: .7 });
      ctx.audio.play(ab.sfx || 'swing');

      const hits = ctx.combat.inCone(origin, dir, range, arc, hero.team === 'player' ? 'enemy' : 'player', 12);
      for (const t of hits) {
        ctx.combat.applyHit(t, {
          dmg: ab.dmg * (hero.atk || 10), element: el, source: hero,
          stagger: ab.stagger, knock: ab.knock, dot: ab.dot, critChance: hero.crit, critMul: hero.critDmg,
        });
      }
      if (!hits.length) ctx.audio.play('swing', { vol: .5 });
    };

    ctx.timers.add((ab.windup || .12), swingAt, 'melee');
  }

  doProjectile(hero, ab, el, color, color2) {
    const ctx = this.ctx;
    const count = ab.count || 1;
    for (let i = 0; i < count; i++) {
      const spread = (ab.spread || 0) * (count > 1 ? (i - (count - 1) / 2) : 0);
      const dir = hero.forward.clone();
      if (spread) dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
      const origin = hero.pos.clone().setY(hero.pos.y + hero.height * .6);
      origin.addScaledVector(dir, 1.1);
      ctx.projectiles.spawn({
        pos: origin, dir, speed: ab.speed || 30, radius: ab.radius || .6,
        dmg: ab.dmg * (hero.atk || 10), element: el, owner: hero.team === 'player' ? 'player' : 'enemy',
        source: hero, color, color2, homing: ab.homing || 0, pierce: ab.pierce ? 99 : 0,
        aoe: ab.aoe || 0, life: 3.2, knock: ab.knock || 0, freeze: ab.freeze || 0,
        heal: ab.heal || 0, dot: ab.dot || null, spin: 6, scalePulse: .12,
        wobble: ab.homing ? 0 : 1.4,
      });
      if (count > 1) ctx.timers.add(i * .06, () => {}, 'spread');
    }
    ctx.vfx.burst(hero.pos.clone().setY(hero.pos.y + hero.height * .6), {
      count: 10, color: ctx.vfx._rgb(color), speed: 3, life: .35, size: .5,
    });
  }

  doSpread(hero, ab, el, color, color2) {
    const ctx = this.ctx;
    const n = ab.count || 4;
    const spread = ab.spread || .34;
    const origin = hero.pos.clone().setY(hero.pos.y + hero.height * .6);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : (i / (n - 1) - .5);
      const dir = hero.forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), t * spread * 2);
      ctx.projectiles.spawn({
        pos: origin.clone().addScaledVector(dir, 1), dir, speed: ab.speed || 36, radius: ab.radius || .8,
        dmg: ab.dmg * (hero.atk || 10), element: el, owner: hero.team === 'player' ? 'player' : 'enemy',
        source: hero, color, color2, pierce: ab.pierce ? 99 : 0, life: 2.4, spin: 8, scalePulse: .2,
      });
    }
    ctx.audio.play('swing', { vol: .7 });
  }

  doBeam(hero, ab, el, color, color2) {
    const ctx = this.ctx;
    const range = ab.range || 40;
    const radius = ab.radius || 1.6;
    const origin = hero.pos.clone().setY(hero.pos.y + hero.height * .6);
    const dir = hero.forward.clone();

    const fire = () => {
      const to = origin.clone().addScaledVector(dir, range);
      ctx.vfx.beam(origin, to, { color, radius, dur: ab.charge ? .5 : .3, opacity: 1 });
      ctx.vfx.beam(origin, to, { color: color2, radius: radius * .5, dur: ab.charge ? .5 : .3, opacity: .9 });
      ctx.audio.play('thunder', { vol: .5 });
      // damage along the line
      const hits = ctx.combat.inCone(origin, dir, range, .28, hero.team === 'player' ? 'enemy' : 'player', 24);
      for (const t of hits) {
        ctx.combat.applyHit(t, {
          dmg: ab.dmg * (hero.atk || 10), element: el, source: hero,
          stagger: 1, knock: ab.knock || 0, critChance: hero.crit, critMul: hero.critDmg,
        });
      }
      if (ab.split) {
        for (let i = 0; i < ab.split; i++) {
          const a = (i - (ab.split - 1) / 2) * .3;
          const d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
          const to2 = origin.clone().addScaledVector(d2, range * .8);
          ctx.vfx.beam(origin, to2, { color, radius: radius * .55, dur: .45, opacity: .85 });
          const h2 = ctx.combat.inCone(origin, d2, range * .8, .2, hero.team === 'player' ? 'enemy' : 'player', 16);
          for (const t of h2) ctx.combat.applyHit(t, { dmg: ab.dmg * (hero.atk || 10) * .6, element: el, source: hero, critChance: hero.crit });
        }
      }
      ctx.engine.shake(.4, 3);
      ctx.engine.flash(color, .3);
    };

    if (ab.charge) {
      ctx.vfx.sphere(origin, { color, end: 1.6, dur: ab.charge, opacity: .7 });
      ctx.timers.add(ab.charge, fire, 'beam');
    } else fire();
  }

  doAoe(hero, ab, el, color) {
    const ctx = this.ctx;
    const pos = hero.pos.clone();
    const radius = ab.radius || 8;
    ctx.timers.add(.12, () => {
      ctx.vfx.explosion(pos.clone().setY(pos.y + .4), color, radius);
      ctx.vfx.ring(pos.clone(), { color, end: radius, dur: .5 });
      ctx.combat.areaDamage(pos, radius, {
        dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, color,
        knock: ab.knock || 0, stagger: 1.4, launch: ab.launch || 0,
        team: hero.team === 'player' ? 'enemy' : 'player',
      });
      ctx.engine.shake(.5, 3.2);
      ctx.engine.flash(color, .32);
    });
  }

  doGroundAoe(hero, ab, el, color) {
    const ctx = this.ctx;
    const range = ab.range || 20;
    const target = ctx.combat.nearestEnemy(hero.pos, range, hero.team === 'player' ? 'player' : 'enemy');
    let point;
    if (target) point = target.pos.clone();
    else point = hero.pos.clone().addScaledVector(hero.forward, Math.min(range * .5, 12));
    point.y = ctx.terrain.heightAt(point.x, point.z);

    const radius = ab.radius || 4;
    const delay = ab.delay || .45;
    ctx.vfx.groundMark(point, color, radius * 1.1, delay + .35, { y: point.y, opacity: .6, spin: 1.5 });
    ctx.audio.play('spawn', { vol: .6 });

    this.pending.push({
      t: delay, fn: () => {
        if (ab.launch) {
          const hits = ctx.combat.inRadius(point, radius, hero.team === 'player' ? 'enemy' : 'player');
          for (const e of hits) {
            e.knockVel = (e.knockVel || new THREE.Vector3()).set(0, ab.launch, 0);
            ctx.combat.applyHit(e, { dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, stagger: 2, critChance: hero.crit });
          }
        } else {
          ctx.combat.areaDamage(point, radius, {
            dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, color,
            knock: ab.knock || 0, stagger: 1.6, root: ab.root || 0, freeze: ab.freeze || 0,
            team: hero.team === 'player' ? 'enemy' : 'player',
          });
        }
        // vertical pillar vfx
        const top = point.clone().setY(point.y + (ab.launch ? 14 : 8));
        ctx.vfx.beam(point, top, { color, radius: radius * .55, dur: .5, opacity: .95 });
        ctx.vfx.burst(point.clone().setY(point.y + .5), { count: 26, color: ctx.vfx._rgb(color), speed: 8, life: .7, size: 1, grav: -6 });
        ctx.engine.shake(.45, 3);
      },
    });
  }

  doField(hero, ab, el, color, color2) {
    const ctx = this.ctx;
    const duration = ab.duration || 5;
    const pos = hero.pos.clone();
    // moving fields advance in facing direction
    const field = {
      pos, radius: ab.radius || 6, duration, t: 0, tick: ab.tick || .4, acc: 0,
      dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, color, color2,
      move: ab.move || 0, dir: hero.forward.clone(), pull: ab.pull || 0, push: ab.push || 0,
      slow: ab.slow || 0, root: ab.root || 0, heal: ab.heal || 0, lift: ab.lift || 0,
      bolts: ab.bolts || 0, team: hero.team === 'player' ? 'enemy' : 'player',
      groundMark: ctx.vfx.groundMark(pos.clone(), color, (ab.radius || 6) * 1.05, duration, { y: ctx.terrain.heightAt(pos.x, pos.z), opacity: .5, spin: .8 }),
      obj: null,
    };
    // visible volume
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.1, 1, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    mesh.scale.set(field.radius, 7, field.radius);
    mesh.position.copy(pos).setY(pos.y + 3.5);
    mesh.renderOrder = 9;
    ctx.scene.add(mesh);
    field.obj = mesh;
    this.fields.push(field);
    ctx.vfx.ring(pos.clone(), { color, end: field.radius, dur: .5 });
    ctx.audio.play('spawn');
  }

  doDash(hero, ab, el, color) {
    const ctx = this.ctx;
    const dist = ab.distance || 14;
    const target = ctx.combat.nearestEnemy(hero.pos, 40, hero.team === 'player' ? 'player' : 'enemy');
    let dir = hero.forward.clone();
    if (target) dir = this._v.copy(target.pos).sub(hero.pos).setY(0).normalize().clone();
    hero.dashVelocity = dir.multiplyScalar(dist / .4);
    hero.iframes = Math.max(hero.iframes || 0, ab.iFrames || .4);
    hero.anim?.play('dodge', { dur: .45 });
    const from = hero.pos.clone();
    // damage along path handled on a timer
    const hitsDone = new Set();
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      ctx.timers.add((i / steps) * .4, () => {
        const p = hero.pos.clone();
        ctx.vfx.burst(p, { count: 6, color: ctx.vfx._rgb(color), speed: 3, life: .4, size: .55, shape: 1 });
        for (const e of ctx.combat.inRadius(p, ab.radius || 2.6, hero.team === 'player' ? 'enemy' : 'player')) {
          if (hitsDone.has(e)) continue;
          hitsDone.add(e);
          ctx.combat.applyHit(e, { dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, stagger: 1, critChance: hero.crit });
        }
      }, 'dash');
    }
    ctx.vfx.ring(from, { color, end: dist * .5, dur: .4 });
  }

  doBlink(hero, ab, el, color) {
    const ctx = this.ctx;
    const dist = ab.distance || 16;
    const target = ctx.combat.nearestEnemy(hero.pos, 44, hero.team === 'player' ? 'player' : 'enemy');
    const from = hero.pos.clone();
    let dest;
    if (target) {
      const dir = this._v.copy(hero.pos).sub(target.pos).setY(0).normalize();
      dest = target.pos.clone().addScaledVector(dir, 1.8);
    } else dest = hero.pos.clone().addScaledVector(hero.forward, dist);
    dest.y = ctx.terrain.heightAt(dest.x, dest.z);

    ctx.vfx.explosion(from.clone().setY(from.y + 1), color, 3.5);
    hero.teleportTo(dest);
    hero.iframes = Math.max(hero.iframes || 0, .5);
    ctx.vfx.explosion(dest.clone().setY(dest.y + 1), color, ab.radius || 4);
    ctx.combat.areaDamage(dest, ab.radius || 4, {
      dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, color, knock: 6, stagger: 1.4,
      team: hero.team === 'player' ? 'enemy' : 'player',
    });
    ctx.engine.shake(.35, 3.5);
    ctx.audio.play('portal');
  }

  doBuff(hero, ab, el, color) {
    const ctx = this.ctx;
    hero.buffs = hero.buffs || [];
    hero.buffs.push({ type: 'stat', atkMul: ab.atkMul || 1, speedMul: ab.speedMul || 1, duration: ab.duration || 8, t: 0 });
    ctx.vfx.ring(hero.pos.clone(), { color, end: 6, dur: .6 });
    ctx.vfx.burst(hero.pos.clone().setY(hero.pos.y + 1), { count: 24, color: ctx.vfx._rgb(color), speed: 4, life: .8, size: .6, vy: 3, shape: 2 });
    ctx.ui?.status?.(ab.name + ' active');
    ctx.audio.play('heal');
  }

  doShield(hero, ab, el, color) {
    const ctx = this.ctx;
    hero.shieldHp = (ab.absorb || 100) + (hero.level || 1) * 6;
    hero.shieldReflect = ab.reflect || 0;
    hero.shieldUntil = ctx.time + (ab.duration || 7);
    const ring = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: .17, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    ring.scale.setScalar(2.2);
    hero.attachEffect('shield', ring, ab.duration || 7);
    ctx.vfx.ring(hero.pos.clone(), { color, end: 6, dur: .5 });
    ctx.ui?.status?.('Ward up');
    ctx.audio.play('parry', { vol: .5 });
  }

  doHeal(hero, ab, el, color) {
    const ctx = this.ctx;
    const pos = hero.pos.clone();
    this.fields.push({
      pos: pos.clone(), radius: ab.radius || 7, duration: ab.duration || 4, t: 0,
      tick: ab.tick || 1, acc: 0, heal: ab.heal || 30, element: el, source: hero,
      color, team: 'ally', groundMark: ctx.vfx.groundMark(pos, color, ab.radius || 7, ab.duration || 4, { y: ctx.terrain.heightAt(pos.x, pos.z), opacity: .45, spin: -.6 }),
      obj: null, friendly: true,
    });
    ctx.vfx.burst(pos.clone().setY(pos.y + .5), { count: 30, color: ctx.vfx._rgb(color), speed: 3, life: 1.1, size: .7, vy: 4, shape: 2 });
    ctx.audio.play('heal');
  }

  doSummon(hero, ab, el, color) {
    const ctx = this.ctx;
    const n = ab.count || 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const p = hero.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3, 0, Math.sin(a) * 3));
      p.y = ctx.terrain.heightAt(p.x, p.z);
      const minion = ctx.spawnMinion({
        kind: ab.kind || (ab.type === 'clone' ? 'clone' : 'treant'),
        pos: p, owner: hero, duration: ab.duration || 10,
        dmgMul: ab.dmg || 1.2, hp: ab.hp || 60, color, element: el, isClone: ab.type === 'clone',
      });
      this.clones.push(minion);
      ctx.vfx.explosion(p.clone().setY(p.y + 1), color, 3);
    }
    ctx.audio.play('spawn');
  }

  doWall(hero, ab, el, color) {
    const ctx = this.ctx;
    const dir = hero.forward.clone();
    const center = hero.pos.clone().addScaledVector(dir, 5);
    center.y = ctx.terrain.heightAt(center.x, center.z);
    const width = ab.width || 7, height = ab.height || 4;
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color), transparent: true, opacity: .82,
      emissive: new THREE.Color(color), emissiveIntensity: .5, roughness: .25, metalness: .1,
    });
    for (let i = 0; i < 6; i++) {
      const t = (i / 5 - .5) * width;
      const h = height * (.7 + Math.random() * .5);
      const shard = new THREE.Mesh(new THREE.ConeGeometry(.9, h, 5), mat);
      shard.position.set(t, h / 2, 0);
      shard.castShadow = true;
      g.add(shard);
    }
    g.position.copy(center);
    g.rotation.y = Math.atan2(dir.x, dir.z);
    ctx.scene.add(g);
    this.walls.push({
      obj: g, pos: center.clone(), width, height, duration: ab.duration || 6, t: 0,
      dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, color, hit: new Set(),
    });
    ctx.vfx.burst(center.clone().setY(center.y + 1), { count: 24, color: ctx.vfx._rgb(color), speed: 5, life: .7, size: .8 });
    ctx.audio.play('freeze');
  }

  doTurret(hero, ab, el, color) {
    const ctx = this.ctx;
    const n = ab.count || 4;
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(.5, 0),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      mesh.castShadow = false;
      ctx.scene.add(mesh);
      this.turrets.push({
        obj: mesh, angle: (i / n) * TAU, hero, duration: ab.duration || 8, t: 0,
        acc: 0, interval: ab.interval || .8, range: ab.range || 26,
        dmg: ab.dmg * (hero.atk || 10), element: el, color,
      });
    }
    ctx.vfx.ring(hero.pos.clone(), { color, end: 7, dur: .5 });
    ctx.audio.play('spawn');
  }

  doMeteor(hero, ab, el, color) {
    const ctx = this.ctx;
    const n = ab.count || 6;
    const radius = ab.radius || 3.4;
    const spread = ab.spread || 9;
    const base = ctx.combat.nearestEnemy(hero.pos, 34, hero.team === 'player' ? 'player' : 'enemy');
    const center = base ? base.pos.clone() : hero.pos.clone().addScaledVector(hero.forward, 10);
    ctx.audio.play('meteor');
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, TAU), r = this.rng.range(0, spread);
      const p = center.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      p.y = ctx.terrain.heightAt(p.x, p.z);
      const delay = (ab.delay || .5) + i * .16;
      ctx.vfx.groundMark(p, color, radius, delay + .2, { y: p.y, opacity: .65, spin: 2 });
      this.pending.push({
        t: delay, fn: () => {
          const from = p.clone().setY(p.y + 60);
          const to = p.clone().setY(p.y + .4);
          ctx.vfx.beam(from, to, { color, radius: 1.6, dur: .18, opacity: 1 });
          ctx.vfx.explosion(to, color, radius * 1.5);
          ctx.combat.areaDamage(p, radius, {
            dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, color,
            knock: 9, stagger: 2, launch: ab.launch || 0,
            team: hero.team === 'player' ? 'enemy' : 'player',
          });
          ctx.engine.shake(.4, 3.5);
          ctx.engine.flash(color, .18);
        },
      });
    }
  }

  doPull(hero, ab, el, color) {
    const ctx = this.ctx;
    const radius = ab.radius || 10;
    const center = hero.pos.clone();
    const hits = ctx.combat.inRadius(center, radius, hero.team === 'player' ? 'enemy' : 'player');
    for (const e of hits) {
      ctx.combat.applyStatus(e, { type: 'pull', duration: ab.duration || 2.5, power: ab.lift ? 6 : 9, target: center.clone().setY(e.pos.y) });
      if (ab.lift) ctx.combat.applyStatus(e, { type: 'lift', duration: ab.duration || 2.5 });
      ctx.combat.applyHit(e, { dmg: ab.dmg * (hero.atk || 10), element: el, source: hero, stagger: 1.2 });
      e.knockVel = (e.knockVel || new THREE.Vector3()).set(0, ab.lift || 4, 0);
    }
    ctx.vfx.ring(center, { color, end: radius, dur: .6 });
    ctx.vfx.sphere(center.clone().setY(center.y + 1.4), { color, end: radius * .7, dur: .5, opacity: .5 });
    ctx.engine.shake(.4, 3);
    ctx.audio.play('gravity' === el ? 'portal' : 'spawn');
  }

  /** chain lightning — arcs between up to `bounces` foes with damage falloff */
  doChain(hero, ab, el, color) {
    const ctx = this.ctx;
    const team = hero.team === 'player' ? 'enemy' : 'player';
    const maxB = ab.bounces || 4;
    const range = ab.range || 12;
    const falloff = ab.falloff ?? 0.85;
    let prev = hero.pos.clone().setY(hero.pos.y + 1.3);
    const hit = new Set();
    let mul = 1;
    let cur = ctx.combat.nearestEnemy(hero.pos, range, team);
    for (let i = 0; i < maxB && cur; i++) {
      hit.add(cur);
      const tgt = cur.pos.clone().setY(cur.pos.y + (cur.height || 1.8) * 0.6);
      ctx.vfx.beam(prev, tgt, { color, width: .17, dur: .3 });
      ctx.vfx.burst(tgt, { count: 14, color: ctx.vfx._rgb(color), speed: 6.5, life: .38, size: .5, shape: 1 });
      ctx.combat.applyHit(cur, {
        dmg: ab.dmg * (hero.atk || 10) * mul, element: el, source: hero,
        stagger: .8, critChance: hero.crit,
      });
      prev = tgt;
      mul *= falloff;
      let best = null, bd = range * range;
      for (const h of ctx.combat.inRadius(cur.pos, range, team)) {
        if (hit.has(h.e)) continue;
        if (h.d < bd) { bd = h.d; best = h.e; }
      }
      cur = best;
    }
    ctx.audio.play('thunder');
    ctx.engine.shake(.22, 4);
  }

  doTransform(hero, ab, el, color) {
    const ctx = this.ctx;
    const duration = ab.duration || 10;
    hero.transform = {
      t: 0, duration, atkMul: ab.atkMul || 1.6, speedMul: ab.speedMul || 1.4,
      radius: ab.radius || 6, healOnHit: ab.healOnHit || 0, element: el, color,
      dmg: ab.dmg * (hero.atk || 10),
    };
    hero.lifeSteal = Math.max(hero.lifeSteal || 0, ab.healOnHit || 0);
    hero.staggerImmune = true;

    // aura
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    aura.scale.setScalar(ab.radius || 6);
    aura.position.y = hero.height * .5;
    hero.attachEffect('transform', aura, duration);

    ctx.vfx.explosion(hero.pos.clone().setY(hero.height * .6), color, ab.radius || 8);
    ctx.vfx.ring(hero.pos.clone(), { color, end: (ab.radius || 8) * 1.6, dur: .7 });
    ctx.engine.shake(.8, 2.4);
    ctx.engine.flash(color, .7);
    ctx.combat.areaDamage(hero.pos, (ab.radius || 8) * 1.2, {
      dmg: ab.dmg * (hero.atk || 10) * .5, element: el, source: hero, color, knock: 14, stagger: 2.5,
      team: hero.team === 'player' ? 'enemy' : 'player',
    });
  }

  // =======================================================
  //  per-frame
  // =======================================================
  update(dt) {
    const ctx = this.ctx;

    // pending delayed actions
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (p.t <= 0) { this.pending.splice(i, 1); p.fn(); }
    }

    // fields
    for (let i = this.fields.length - 1; i >= 0; i--) {
      const f = this.fields[i];
      f.t += dt;
      if (f.t >= f.duration) {
        if (f.groundMark) ctx.vfx._releaseByKind?.(f.groundMark);
        if (f.obj) { ctx.scene.remove(f.obj); f.obj.geometry?.dispose?.(); f.obj.material?.dispose?.(); }
        this.fields.splice(i, 1);
        continue;
      }
      if (f.move) {
        f.pos.addScaledVector(f.dir, f.move * dt);
        if (f.obj) { f.obj.position.copy(f.pos).setY(f.pos.y + 3.5); f.obj.lookAt(ctx.camera.position.x, f.obj.position.y, ctx.camera.position.z); }
      } else if (f.obj) {
        f.obj.position.y = f.pos.y + 3.5 + Math.sin(ctx.time * 2) * .2;
        f.obj.rotation.y += dt * .5;
      }
      if (f.groundMark) { f.groundMark.position.x = f.pos.x; f.groundMark.position.z = f.pos.z; }

      f.acc += dt;
      if (f.acc >= (f.tick || .4)) {
        f.acc = 0;
        if (f.heal && f.friendly !== false) {
          // healing field
          const allies = [ctx.player].filter((a) => a && a.alive && a.pos.distanceTo(f.pos) <= f.radius);
          for (const a of allies) ctx.combat.heal(a, f.heal, false);
          ctx.vfx.burst(f.pos.clone().setY(f.pos.y + .4), { count: 6, color: ctx.vfx._rgb(f.color), speed: 2, life: .8, size: .5, vy: 3, shape: 2 });
        } else if (f.dmg) {
          const team = f.team || 'enemy';
          const hits = ctx.combat.inRadius(f.pos, f.radius, team, 20);
          for (const e of hits) {
            const info = { dmg: f.dmg * (f.tick || .4), element: f.element, source: f.source, stagger: .35, critChance: f.source?.crit || 0 };
            if (f.pull) info.pull = { dur: .4, power: f.pull, target: f.pos.clone() };
            if (f.push) info.knock = f.push;
            if (f.slow) info.slow = f.slow;
            if (f.root) info.root = f.root;
            if (f.lift) { e.knockVel = (e.knockVel || new THREE.Vector3()).set(0, f.lift, 0); }
            ctx.combat.applyHit(e, info);
          }
          if (f.bolts) {
            for (let b = 0; b < f.bolts; b++) {
              const t = hits[this.rng.int(0, Math.max(0, hits.length - 1))];
              if (t) {
                const top = t.pos.clone().setY(t.pos.y + 40);
                ctx.vfx.beam(top, t.pos.clone().setY(t.pos.y + .5), { color: f.color, radius: .5, dur: .2, opacity: 1 });
                ctx.engine.shake(.18, 5);
              }
            }
          }
          ctx.vfx.burst(f.pos.clone().setY(f.pos.y + .5), { count: 4, color: ctx.vfx._rgb(f.color), speed: f.radius * .5, life: .5, size: .7, shape: 1, alpha: .7 });
        }
      }
    }

    // turrets
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.t += dt;
      if (t.t >= t.duration || !t.hero.alive) {
        ctx.scene.remove(t.obj);
        this.turrets.splice(i, 1);
        continue;
      }
      t.angle += dt * 1.6;
      const r = 3.2;
      const p = new THREE.Vector3(
        t.hero.pos.x + Math.cos(t.angle) * r,
        t.hero.pos.y + 1.8 + Math.sin(t.t * 3) * .3,
        t.hero.pos.z + Math.sin(t.angle) * r
      );
      t.obj.position.copy(p);
      t.obj.rotation.y += dt * 3;
      t.obj.scale.setScalar(1 + Math.sin(t.t * 8) * .12);
      t.acc += dt;
      if (t.acc >= t.interval) {
        t.acc = 0;
        const target = ctx.combat.nearestEnemy(p, t.range, 'player');
        if (target) {
          const dir = target.pos.clone().setY(target.pos.y + target.height * .55).sub(p).normalize();
          ctx.projectiles.spawn({
            pos: p.clone(), dir, speed: 44, radius: .55, dmg: t.dmg, element: t.element,
            owner: 'player', source: t.hero, color: t.color, life: 2, spin: 9, scalePulse: .2,
          });
        }
      }
    }

    // walls
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.t += dt;
      if (w.t >= w.duration) {
        ctx.scene.remove(w.obj);
        w.obj.traverse((o) => o.material?.dispose?.());
        this.walls.splice(i, 1);
        continue;
      }
      const op = w.t < .3 ? w.t / .3 : Math.min(1, (w.duration - w.t) / .8);
      w.obj.traverse((o) => { if (o.material) { o.material.transparent = true; o.material.opacity = op * .85; } });
      // damage enemies that touch it
      const fwd = new THREE.Vector3(Math.sin(w.obj.rotation.y), 0, Math.cos(w.obj.rotation.y));
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
      for (const e of ctx.combat.inRadius(w.pos, w.width * .7, 'enemy', 8)) {
        if (w.hit.has(e)) continue;
        const rel = e.pos.clone().sub(w.pos);
        if (Math.abs(rel.dot(side)) < 1.6 && Math.abs(rel.dot(fwd)) < 2.4) {
          w.hit.add(e);
          ctx.combat.applyHit(e, { dmg: w.dmg, element: w.element, source: w.source, stagger: 1.5, knock: 6 });
        }
      }
    }

    // transform timers
    const heroes = [ctx.player, ...ctx.enemies].filter((h) => h && h.transform);
    for (const h of heroes) {
      const tr = h.transform;
      tr.t += dt;
      if (h.team === 'player') {
        // pulsing damage aura
        tr.auraAcc = (tr.auraAcc || 0) + dt;
        if (tr.auraAcc > .5) {
          tr.auraAcc = 0;
          const hits = ctx.combat.inRadius(h.pos, tr.radius, 'enemy', 16);
          for (const e of hits) ctx.combat.applyHit(e, { dmg: tr.dmg * .22, element: tr.element, source: h, stagger: .5 });
          ctx.vfx.burst(h.pos.clone().setY(h.height * .5), { count: 6, color: ctx.vfx._rgb(tr.color), speed: tr.radius * .5, life: .5, size: .8, shape: 1 });
        }
      }
      if (tr.t >= tr.duration) {
        h.transform = null;
        h.staggerImmune = false;
        h.lifeSteal = h.baseLifeSteal || 0;
        h.detachEffect?.('transform');
        ctx.ui?.status?.('Transformation ended');
      }
    }
  }

  clear() {
    const ctx = this.ctx;
    for (const f of this.fields) {
      if (f.obj) { ctx.scene.remove(f.obj); f.obj.geometry?.dispose?.(); f.obj.material?.dispose?.(); }
    }
    for (const t of this.turrets) ctx.scene.remove(t.obj);
    for (const w of this.walls) ctx.scene.remove(w.obj);
    this.fields.length = 0; this.turrets.length = 0; this.walls.length = 0;
    this.pending.length = 0; this.clones.length = 0;
  }
}
