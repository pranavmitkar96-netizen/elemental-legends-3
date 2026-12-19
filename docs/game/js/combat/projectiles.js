// ============================================================
// projectiles.js — pooled glowing projectiles with homing,
//                  piercing, AOE bursts and elemental trails
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp01, lerp, makeRng } from '../core/util.js';

const SPH_GEO = new THREE.SphereGeometry(1, 12, 9);
const RING_GEO = new THREE.RingGeometry(0.45, 0.5, 26);
const rng = makeRng(4242);

function glowMat(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color), transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
}

export class Projectiles {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.pool = [];
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
  }

  _make() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(SPH_GEO, glowMat('#ffffff'));
    const halo = new THREE.Mesh(SPH_GEO, glowMat('#ffffff', 0.4));
    halo.scale.setScalar(2.1);
    const ring = new THREE.Mesh(RING_GEO, glowMat('#ffffff', 0.75));
    ring.rotation.x = Math.PI / 2;
    g.add(core, halo, ring);
    g.visible = false;
    this.group.add(g);
    return { g, core, halo, ring, data: null };
  }

  spawn(cfg) {
    let p = this.pool.pop();
    if (!p) p = this._make();
    p.g.visible = true;
    p.g.position.copy(cfg.pos);
    p.g.scale.setScalar(cfg.radius || 0.5);
    const c1 = cfg.color || '#ffffff';
    const c2 = cfg.color2 || c1;
    p.core.material.color.set(c1);
    p.halo.material.color.set(c2);
    p.halo.material.opacity = 0.42;
    p.ring.material.color.set(c2);
    p.ring.material.opacity = 0.7;
    if (cfg.ring === false) p.ring.visible = false;
    else { p.ring.visible = true; p.ring.scale.setScalar(2.4); }

    p.data = {
      pos: p.g.position,
      vel: new THREE.Vector3().copy(cfg.vel || new THREE.Vector3(0, 0, 0)),
      speed: cfg.speed || 30,
      dir: new THREE.Vector3().copy(cfg.dir || new THREE.Vector3(0, 0, 1)),
      target: cfg.target || null,
      homing: cfg.homing || 0,
      gravity: cfg.gravity || 0,
      life: cfg.life || 3.5,
      age: 0,
      radius: cfg.radius || 0.5,
      dmg: cfg.dmg || 10,
      element: cfg.element || 'physical',
      owner: cfg.owner || 'player',
      source: cfg.source || null,
      pierce: cfg.pierce || 0,
      hits: new Set(),
      aoe: cfg.aoe || 0,
      aoeColor: cfg.aoeColor || c1,
      onHit: cfg.onHit || null,
      trail: cfg.trail !== false,
      trailT: 0,
      wobble: cfg.wobble || 0,
      spin: cfg.spin || 0,
      scalePulse: cfg.scalePulse || 0,
      stick: cfg.stick || false,
      wave: cfg.wave || null,
      knock: cfg.knock || 0,
      freeze: cfg.freeze || 0,
      dot: cfg.dot || null,
      root: cfg.root || 0,
      slow: cfg.slow || 0,
      heal: cfg.heal || 0,
      reflect: false,
      dead: false,
    };
    if (cfg.vel && cfg.vel.lengthSq() > 0) p.data.dir.copy(cfg.vel).normalize();
    this.list.push(p);
    return p;
  }

  _release(p) {
    p.g.visible = false;
    p.data = null;
    const i = this.list.indexOf(p);
    if (i >= 0) this.list.splice(i, 1);
    if (this.pool.length < 80) this.pool.push(p);
  }

  update(dt) {
    const ctx = this.ctx;
    const targets = ctx.combatTargets;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      const d = p.data;
      d.age += dt;
      if (d.age >= d.life) { this._burst(p); this._release(p); continue; }

      // homing
      if (d.homing > 0) {
        const t = d.target && d.target.alive ? d.target : ctx.findNearest(d.pos, d.owner === 'player' ? 'enemy' : 'player', 60, d.pos);
        if (t) {
          this._v.copy(t.pos).add(new THREE.Vector3(0, t.height ? t.height * 0.55 : 1, 0)).sub(d.pos);
          const sp = d.speed;
          const desired = this._v.normalize().multiplyScalar(sp);
          const rate = Math.min(1, d.homing * dt);
          d.vel.lerp(desired, rate);
          d.dir.copy(d.vel).normalize();
        } else if (d.vel.lengthSq() === 0) d.vel.copy(d.dir).multiplyScalar(d.speed);
      } else {
        if (d.vel.lengthSq() === 0) d.vel.copy(d.dir).multiplyScalar(d.speed);
      }

      if (d.gravity) d.vel.y -= d.gravity * dt;
      if (d.wobble) {
        d.vel.x += Math.sin(d.age * 9 + d.pos.y) * d.wobble * dt;
        d.vel.y += Math.cos(d.age * 7) * d.wobble * 0.5 * dt;
      }
      d.pos.addScaledVector(d.vel, dt);

      // visuals
      const pulse = d.scalePulse ? 1 + Math.sin(d.age * 18) * d.scalePulse : 1;
      p.g.scale.setScalar(d.radius * pulse * (1 - clamp01(d.age / d.life) * 0.25));
      if (d.spin) p.ring.rotation.z += d.spin * dt;
      p.halo.material.opacity = 0.42 * (1 - clamp01(d.age / d.life));

      // trail
      if (d.trail) {
        d.trailT -= dt;
        if (d.trailT <= 0) {
          d.trailT = 0.03;
          ctx.vfx.burst(d.pos, {
            count: 2, color: ctx.vfx._rgb(d.aoeColor), color2: ctx.vfx._rgb('#ffffff', 0.4),
            speed: 0.5, life: 0.3, size: d.radius * 0.9, sizeEnd: 0.02, drag: 4, alpha: 0.9, shape: 0,
          });
        }
      }

      // ground
      if (d.pos.y < (ctx.terrain ? ctx.terrain.heightAt(d.pos.x, d.pos.z) : 0) + 0.15) {
        d.pos.y = (ctx.terrain ? ctx.terrain.heightAt(d.pos.x, d.pos.z) : 0) + 0.15;
        this._hit(p, null);
        continue;
      }

      // collision
      let consumed = false;
      if (targets) {
        for (const t of targets) {
          if (!t || !t.alive || t === d.source) continue;
          if (d.owner === 'player' && t.friendly) continue;
          if (d.owner === 'enemy' && t === ctx.player && !ctx.player.alive) continue;
          if (d.hits.has(t)) continue;
          const tr = (t.radius || 0.6) + d.radius;
          const dy = (t.height || 1.8) * 0.5;
          const dx = d.pos.x - t.pos.x;
          const dy2 = d.pos.y - (t.pos.y + dy);
          const dz = d.pos.z - t.pos.z;
          if (dx * dx + dy2 * dy2 + dz * dz <= tr * tr) {
            d.hits.add(t);
            this._hit(p, t);
            if (d.pierce > 0) { d.pierce--; }
            else { consumed = true; break; }
          }
        }
      }
      if (consumed) this._release(p);
    }
  }

  _hit(p, target) {
    const d = p.data;
    const ctx = this.ctx;
    const col = d.aoeColor;
    if (target) {
      ctx.combat.applyHit(target, {
        dmg: d.dmg, element: d.element, source: d.source, knock: d.knock,
        freeze: d.freeze, dot: d.dot, root: d.root, slow: d.slow, heal: d.heal,
        position: d.pos,
      });
    }
    if (d.aoe > 0) {
      ctx.combat.areaDamage(d.pos, d.aoe, {
        dmg: d.dmg * (target ? 0.75 : 1), element: d.element, source: d.source,
        color: col, knock: d.knock, freeze: d.freeze, dot: d.dot, root: d.root, slow: d.slow,
      });
      ctx.vfx.explosion(d.pos, col, d.aoe * 1.4, {});
    } else {
      ctx.vfx.impact(d.pos, col, { count: 16, radius: 1.6, speed: 5 });
    }
    if (d.onHit) d.onHit(target, d);
  }

  _burst(p) {
    const d = p.data;
    if (d.aoe > 0) {
      this.ctx.combat.areaDamage(d.pos, d.aoe, {
        dmg: d.dmg, element: d.element, source: d.source, color: d.aoeColor, knock: d.knock,
      });
      this.ctx.vfx.explosion(d.pos, d.aoeColor, d.aoe * 1.3);
    }
  }

  clear() {
    for (const p of this.list.slice()) this._release(p);
  }
}
