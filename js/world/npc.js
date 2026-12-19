// ============================================================
//  npc.js — quest NPCs in the world
//  Spawns one standing NPC per `talk` quest step of the current
//  kingdom, beside one of its structures. They idle, turn toward
//  the player when approached and carry a floating quest marker.
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { buildCharacter } from '../entities/characterBuilder.js';
import { Animator } from '../entities/anim.js';
import { npcsForKingdom } from '../data/npc.js';

const TAU = Math.PI * 2;

export class NPCs {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    this.group.name = 'npcs';
    this.list = [];
  }

  /** Spawn this kingdom's NPCs beside their structures. */
  build(kingdomId, environment) {
    const ctx = this.ctx;
    const defs = npcsForKingdom(kingdomId);
    const structures = environment?.structures || [];

    defs.forEach((def, i) => {
      // anchor beside a structure (never the dungeon entrance at index 0
      // unless it is the only one left)
      const st = structures.length
        ? structures[(def.structure || 1) % structures.length]
        : null;
      const base = st ? st.pos : new THREE.Vector3(0, 0, 0);
      const ang = (i * 2.4) + 0.8;
      const r = st ? 7 + (i % 3) * 2.5 : 12 + i * 4;
      const x = base.x + Math.cos(ang) * r;
      const z = base.z + Math.sin(ang) * r;
      const y = ctx.terrain ? ctx.terrain.heightAt(x, z) : 0;

      const built = buildCharacter({
        build: def.build,
        weapon: def.weapon,
        scale: 1,
        lod: ctx.quality?.charLOD ? 1 : 0,
      });
      built.group.position.set(x, y, z);
      built.group.rotation.y = Math.atan2(-x, -z);   // face world origin
      built.group.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
      ctx.scene.add(built.group);

      const anim = new Animator(built.parts, {});
      anim.play('idle');

      // floating quest marker (diamond + soft glow ring)
      const marker = new THREE.Group();
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.95, depthWrite: false })
      );
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.52, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      halo.rotation.x = -Math.PI / 2;
      marker.add(gem, halo);
      marker.position.set(x, y + 2.6, z);
      ctx.scene.add(marker);

      this.list.push({
        def, group: built.group, parts: built.parts, anim, marker, gem, halo,
        pos: built.group.position, faceT: Math.random() * TAU, t: Math.random() * 10,
        talked: false,
      });
    });
    return this.list;
  }

  /** Nearest NPC within `maxDist` of `pos`, or null. */
  nearest(pos, maxDist = 5) {
    let best = null, bd = maxDist;
    for (const n of this.list) {
      const d = Math.hypot(n.pos.x - pos.x, n.pos.z - pos.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** True while the given NPC's talk step is the current quest step. */
  isReady(npc) {
    const q = this.ctx.questLog?.find((x) => x.id === npc.def.quest && !x.done);
    if (!q) return false;
    const step = q.def.steps[q.stepIndex];
    return !!step && step.type === 'talk' && step.target === npc.def.id;
  }

  update(dt) {
    const p = this.ctx.player;
    for (const n of this.list) {
      n.t += dt;
      // idle sway + breathing via the shared animator
      n.anim.update(dt, { speed: 0 });

      // turn toward the player when they come close, else face home
      if (p && p.alive) {
        const d = Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z);
        if (d < 9) n.faceT = Math.atan2(p.pos.x - n.pos.x, p.pos.z - n.pos.z);
      }
      const want = n.faceT;
      let cur = n.group.rotation.y;
      let diff = ((want - cur + Math.PI * 3) % TAU) - Math.PI;
      n.group.rotation.y = cur + diff * Math.min(1, dt * 6);

      // marker bob + spin, colour depends on quest state
      n.marker.position.y = n.pos.y + 2.6 + Math.sin(n.t * 2.2) * 0.12;
      n.marker.rotation.y += dt * 1.6;
      const ready = this.isReady(n);
      const col = ready ? 0xffd76a : 0x9fb4d8;
      n.gem.material.color.setHex(col);
      n.halo.material.color.setHex(col);
      n.gem.material.opacity = ready ? 0.95 : 0.4;
      n.halo.material.opacity = (ready ? 0.55 : 0.22) * (0.8 + Math.sin(n.t * 3) * 0.2);
      n.marker.visible = true;
    }
  }

  dispose() {
    const ctx = this.ctx;
    for (const n of this.list) {
      ctx.scene?.remove(n.group);
      ctx.scene?.remove(n.marker);
      n.group.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          const m = o.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose?.());
          else m.dispose?.();
        }
      });
      n.marker.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) o.material.dispose?.();
      });
    }
    this.list.length = 0;
  }
}
