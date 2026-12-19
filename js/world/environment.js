// ============================================================
// environment.js — procedural vegetation, architecture, kingdom
//                  props, floating islands, waterfalls, portals
//                  and dungeon entrances. Everything is built
//                  from primitives and instanced for mobile.
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { makeRng, TAU, lerp, clamp, fbm, noise2 } from '../core/util.js';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({
  color: new THREE.Color(c), roughness: o.rough != null ? o.rough : 0.82,
  metalness: o.metal != null ? o.metal : 0.05,
  emissive: new THREE.Color(o.emissive || '#000000'),
  emissiveIntensity: o.glow || 1, flatShading: !!o.flat, side: o.side || THREE.FrontSide,
});
const G = {};
const box = () => G.box || (G.box = new THREE.BoxGeometry(1, 1, 1));
const sph = () => G.sph || (G.sph = new THREE.SphereGeometry(0.5, 12, 9));
const cyl = () => G.cyl || (G.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
const cone = () => G.cone || (G.cone = new THREE.ConeGeometry(0.5, 1, 9));
const tor = () => G.tor || (G.tor = new THREE.TorusGeometry(0.5, 0.1, 7, 16));

function mk(geo, mat, sx, sy, sz, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export class Environment {
  constructor(ctx, kingdom, terrain) {
    this.ctx = ctx;
    this.k = kingdom;
    this.terrain = terrain;
    this.rng = makeRng(9001 + kingdom.unlockLevel * 17);
    this.group = new THREE.Group();
    this.portals = [];
    this.dungeons = [];
    this.hazards = [];
    this.structures = [];
    this.pickups = [];
    this.movers = [];
    this.pal = kingdom.palette;
    this.biome = kingdom.biome;
  }

  build() {
    this.buildVegetation();
    this.buildRocks();
    this.buildProps();
    this.buildStructures();
    this.buildFeatures();
    this.buildPortals();
    this.buildPickups();
    return this.group;
  }

  // ---------------------------------------------------------
  //  vegetation (instanced)
  // ---------------------------------------------------------
  buildVegetation() {
    const biome = this.biome;
    const q = this.ctx.quality;
    const density = q.vegDensity;
    if (density <= 0.02) return;

    const pal = this.pal;
    const isForest = ['primevalForest', 'shadowlands', 'volcanic'].includes(biome);
    const isIsland = biome === 'skyIslands';
    const isIce = biome === 'glacial';
    const isDesertish = ['volcanic', 'dragonRoost', 'stormpeaks'].includes(biome);

    // ---- trees / tall flora ----
    const treeCount = Math.round((isForest ? 520 : isDesertish ? 70 : 260) * density);
    if (treeCount > 0) {
      const trunkGeo = cyl();
      const trunkMat = M(isIce ? '#5b6b78' : isDesertish ? '#2e2018' : '#4a3524', { rough: 0.95 });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
      trunks.castShadow = true; trunks.receiveShadow = true;

      const canopyGeo = isIce || isDesertish ? cone() : sph();
      const canopyMat = M(isIce ? '#dff3ff' : isDesertish ? '#5a4a2a' : pal.ground, {
        rough: 0.9, emissive: isIce ? '#9fd8ff' : '#000000', glow: isIce ? 0.25 : 1,
        flat: !isForest,
      });
      const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
      canopies.castShadow = true; canopies.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const size = this.terrain.size;
      let placed = 0;
      for (let i = 0; i < treeCount * 4 && placed < treeCount; i++) {
        const x = this.rng.range(-size * 0.42, size * 0.42);
        const z = this.rng.range(-size * 0.42, size * 0.42);
        const y = this.terrain.heightAt(x, z);
        if (y < (this.terrain.waterLevel ?? -1e9) + 0.4) continue;
        if (this.terrain.slopeAt(x, z) > 0.62) continue;
        if (Math.hypot(x, z) < 26) continue;                 // keep spawn clear
        const s = this.rng.range(0.75, 1.6) * (isIce ? 1.15 : 1);
        const h = this.rng.range(3.2, 7.4) * s;

        dummy.position.set(x, y + h * 0.34, z);
        dummy.rotation.set(0, this.rng.range(0, TAU), 0);
        dummy.scale.set(0.42 * s, h * 0.7, 0.42 * s);
        dummy.updateMatrix();
        trunks.setMatrixAt(placed, dummy.matrix);

        const cw = (isIce || isDesertish ? 2.4 : 3.4) * s;
        dummy.position.set(x, y + h * 0.78, z);
        dummy.rotation.set(0, this.rng.range(0, TAU), 0);
        if (isIce || isDesertish) dummy.scale.set(cw, h * 0.62, cw);
        else dummy.scale.set(cw, cw * this.rng.range(0.7, 1.1), cw);
        dummy.updateMatrix();
        canopies.setMatrixAt(placed, dummy.matrix);
        placed++;
      }
      trunks.count = placed; canopies.count = placed;
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      this.group.add(trunks, canopies);
    }

    // ---- grass / ground clutter ----
    const grassCount = Math.round(1400 * density);
    if (grassCount > 0 && !isIce) {
      const gGeo = cone();
      const gMat = M(pal.accent, { rough: 0.95, flat: true });
      const grass = new THREE.InstancedMesh(gGeo, gMat, grassCount);
      const dummy = new THREE.Object3D();
      const size = this.terrain.size;
      let placed = 0;
      for (let i = 0; i < grassCount * 3 && placed < grassCount; i++) {
        const x = this.rng.range(-size * 0.4, size * 0.4);
        const z = this.rng.range(-size * 0.4, size * 0.4);
        const y = this.terrain.heightAt(x, z);
        if (y < (this.terrain.waterLevel ?? -1e9) + 0.3) continue;
        if (this.terrain.slopeAt(x, z) > 0.5) continue;
        const s = this.rng.range(0.4, 1.1);
        dummy.position.set(x, y + 0.25 * s, z);
        dummy.rotation.set(this.rng.range(-0.2, 0.2), this.rng.range(0, TAU), this.rng.range(-0.2, 0.2));
        dummy.scale.set(0.34 * s, 0.9 * s, 0.34 * s);
        dummy.updateMatrix();
        grass.setMatrixAt(placed++, dummy.matrix);
      }
      grass.count = placed;
      grass.instanceMatrix.needsUpdate = true;
      grass.receiveShadow = true;
      this.group.add(grass);
    }
  }

  // ---------------------------------------------------------
  //  rocks / boulders (instanced)
  // ---------------------------------------------------------
  buildRocks() {
    const count = Math.round(340 * clamp(this.ctx.quality.vegDensity + 0.3, 0.3, 1.4));
    const geo = sph();
    const mat = M(this.pal.rock, { rough: 0.95, flat: true });
    const rocks = new THREE.InstancedMesh(geo, mat, count);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const size = this.terrain.size;
    let placed = 0;
    for (let i = 0; i < count * 3 && placed < count; i++) {
      const x = this.rng.range(-size * 0.44, size * 0.44);
      const z = this.rng.range(-size * 0.44, size * 0.44);
      const y = this.terrain.heightAt(x, z);
      const s = this.rng.range(0.5, 3.4);
      dummy.position.set(x, y + s * 0.2, z);
      dummy.rotation.set(this.rng.range(0, TAU), this.rng.range(0, TAU), this.rng.range(0, TAU));
      dummy.scale.set(s * this.rng.range(0.8, 1.5), s * this.rng.range(0.5, 1.0), s * this.rng.range(0.8, 1.5));
      dummy.updateMatrix();
      rocks.setMatrixAt(placed++, dummy.matrix);
    }
    rocks.count = placed;
    rocks.instanceMatrix.needsUpdate = true;
    this.group.add(rocks);
  }

  // ---------------------------------------------------------
  //  kingdom props (43 named prop ids across 8 kingdoms)
  // ---------------------------------------------------------
  propGen(id) {
    const pal = this.pal;
    const rock = M(pal.rock, { rough: 0.9, flat: true });
    const dark = M('#1a1a22', { rough: 0.85, flat: true });
    const glow = (c, i = 1.6) => M(c, { emissive: c, glow: i, rough: 0.4 });
    const accent = glow(pal.accent);

    const table = {
      // FIRE
      obsidianSpire: () => { const g = new THREE.Group(); g.add(mk(cone(), dark, 3, 18, 3, 0, 9, 0)); g.add(mk(cone(), glow('#ff5a1f', .5), 1.2, 12, 1.2, 0, 6, 0)); return g; },
      lavaFissure: () => { const g = new THREE.Group(); const m = mk(box(), glow('#ff7a2f', 2.4), 16, .4, 2.4, 0, .1, 0); g.add(m); g.userData.pulse = m; return g; },
      emberVent: () => { const g = new THREE.Group(); g.add(mk(cyl(), rock, 3, 2, 3, 0, 1, 0)); const e = mk(cone(), glow('#ffb054', 2), 2.2, 4, 2.2, 0, 3, 0); g.add(e); g.userData.ember = true; return g; },
      charredPillar: () => { const g = new THREE.Group(); g.add(mk(box(), dark, 2.2, 11, 2.2, 0, 5.5, 0)); g.add(mk(box(), dark, 3, .8, 3, 0, 11.2, 0)); g.add(mk(box(), dark, 3, .8, 3, 0, .4, 0)); return g; },
      boneTotem: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#d8cfbc', { rough: .9 }), 1.4, 8, 1.4, 0, 4, 0)); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; g.add(mk(box(), M('#e8dfcc'), .5, 3.2, .5, Math.cos(a) * 1.6, 7.5, Math.sin(a) * 1.6)); } return g; },
      // ICE
      iceSpike: () => { const g = new THREE.Group(); g.add(mk(cone(), M('#cfeaff', { emissive: '#7fc8ff', glow: .45, rough: .25, metal: .1 }), 3.2, 13, 3.2, 0, 6.5, 0)); return g; },
      frozenFalls: () => { const g = new THREE.Group(); g.add(mk(box(), M('#e9f7ff', { emissive: '#9fd8ff', glow: .35, rough: .3 }), 14, 22, 3, 0, 11, 0)); g.add(mk(box(), M('#ffffff', { emissive: '#cfeeff', glow: .6, rough: .2 }), 9, 24, 1.2, 0, 12, 1.6)); return g; },
      glacierShard: () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.add(mk(cone(), M('#bfe4ff', { emissive: '#6fb8ff', glow: .5, rough: .25 }), 1.8, this.rng.range(6, 14), 1.8, Math.cos(a) * 3, 4, Math.sin(a) * 3)); } return g; },
      rimeArch: () => { const g = new THREE.Group(); g.add(mk(box(), M('#dff3ff', { rough: .35 }), 2, 12, 2, -6, 6, 0)); g.add(mk(box(), M('#dff3ff', { rough: .35 }), 2, 12, 2, 6, 6, 0)); const a = mk(tor(), M('#eaf8ff', { emissive: '#9fd8ff', glow: .4, rough: .3 }), 14, 14, 14, 0, 12, 0); a.rotation.y = Math.PI / 2; a.scale.set(14, 14, 2); g.add(a); return g; },
      frostObelisk: () => { const g = new THREE.Group(); g.add(mk(box(), M('#cfe9ff', { emissive: '#6fb8ff', glow: .5, rough: .35 }), 2.6, 14, 2.6, 0, 7, 0)); g.add(mk(cone(), accent, 2.6, 3, 2.6, 0, 15.4, 0)); return g; },
      // THUNDER
      stormPylon: () => { const g = new THREE.Group(); g.add(mk(box(), M('#4a4f6b', { metal: .7, rough: .4 }), 1.4, 16, 1.4, 0, 8, 0)); for (let i = 0; i < 4; i++) g.add(mk(box(), accent, 3.4, .4, .4, 0, 4 + i * 3.4, 0)); g.add(mk(sph(), glow('#ffe45c', 2.4), 1.6, 1.6, 1.6, 0, 16.6, 0)); return g; },
      chargedMonolith: () => { const g = new THREE.Group(); g.add(mk(box(), M('#2d3350', { rough: .6 }), 4, 12, 2.4, 0, 6, 0)); const c = mk(box(), glow('#ffe45c', 2), 3.2, .5, .2, 0, 8, 1.3); g.add(c); g.userData.pulse = c; return g; },
      ironBell: () => { const g = new THREE.Group(); g.add(mk(box(), M('#3a3f4f', { metal: .8, rough: .35 }), 1, 12, 1, -5, 6, 0)); g.add(mk(box(), M('#3a3f4f', { metal: .8, rough: .35 }), 1, 12, 1, 5, 6, 0)); g.add(mk(box(), M('#3a3f4f'), 12, 1, 1, 0, 12, 0)); g.add(mk(cone(), M('#b98a3a', { metal: .85, rough: .3 }), 5, 6, 5, 0, 8.5, 0)); return g; },
      arcTotem: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#2a2f4a', { metal: .5, rough: .5 }), 2, 10, 2, 0, 5, 0)); g.add(mk(sph(), glow('#ffe45c', 2.6), 2.6, 2.6, 2.6, 0, 11, 0)); return g; },
      thunderStone: () => { const g = new THREE.Group(); g.add(mk(sph(), M(pal.rock, { flat: true }), 5, 4, 5, 0, 1.6, 0)); const s = mk(box(), glow('#fff2a0', 2), .6, 6, .6, 0, 5, 0); s.rotation.z = .4; g.add(s); g.userData.pulse = s; return g; },
      // NATURE
      worldTreeRoot: () => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const r = mk(box(), M('#3d2a18', { rough: .95 }), 3, 4 + i % 3 * 2, 12, Math.cos(a) * 5, 2, Math.sin(a) * 5); r.rotation.y = -a; r.rotation.x = .2; g.add(r); } g.add(mk(cyl(), M('#4a3524'), 7, 26, 7, 0, 13, 0)); return g; },
      mossStone: () => { const g = new THREE.Group(); g.add(mk(sph(), M('#6b7a5a', { flat: true, rough: .95 }), 5, 3.4, 5, 0, 1.4, 0)); g.add(mk(sph(), M('#4f7a3f', { rough: .95 }), 4.4, 1.4, 4.4, 0, 2.9, 0)); return g; },
      goldenBloom: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#2f6b3a'), .4, 3, .4, 0, 1.5, 0)); g.add(mk(sph(), glow('#ffd76a', 2), 2.2, 1.4, 2.2, 0, 3.4, 0)); g.userData.pulse = true; return g; },
      thornHedge: () => { const g = new THREE.Group(); for (let i = 0; i < 7; i++) g.add(mk(sph(), M('#2f4a2a', { flat: true }), 3, 3.4, 3, -9 + i * 3, 1.6, Math.sin(i) * 1.4)); return g; },
      standingStone: () => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.add(mk(box(), M('#7c7c72', { flat: true }), 2, 9, 1.4, Math.cos(a) * 9, 4.5, Math.sin(a) * 9)); } return g; },
      mushroomGrove: () => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const x = this.rng.range(-7, 7), z = this.rng.range(-7, 7), h = this.rng.range(1.5, 5); g.add(mk(cyl(), M('#e8e0d0'), .5, h, .5, x, h / 2, z)); g.add(mk(sph(), M(this.rng.pick(['#ff6a8a', '#7dd6ff', '#ffd76a']), { emissive: '#ffffff', glow: .18 }), 2.6, 1.4, 2.6, x, h + .5, z)); } return g; },
      // OCEAN
      coralTower: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; g.add(mk(cone(), M(this.rng.pick(['#ff7f9f', '#ffb46a', '#7fd6ff']), { emissive: '#ff9fbf', glow: .3 }), 2.6, 14 + i * 3, 2.6, Math.cos(a) * 3, 7, Math.sin(a) * 3)); } return g; },
      shipwreck: () => { const g = new THREE.Group(); const hull = mk(box(), M('#4a3524', { rough: .95 }), 18, 5, 6, 0, 2, 0); hull.rotation.z = .18; g.add(hull); g.add(mk(cyl(), M('#3a2a1a'), .6, 16, .6, -3, 9, 0)); g.add(mk(box(), M('#cfc6b0', { side: THREE.DoubleSide }), 8, 6, .2, 1, 10, 0)); return g; },
      tidalRock: () => { const g = new THREE.Group(); g.add(mk(sph(), M(pal.rock, { flat: true }), 7, 4, 7, 0, 1.6, 0)); g.add(mk(sph(), M(pal.rock, { flat: true }), 4, 3, 4, 3, 3.4, 2)); return g; },
      kelpForest: () => { const g = new THREE.Group(); for (let i = 0; i < 12; i++) { const x = this.rng.range(-8, 8), z = this.rng.range(-8, 8), h = this.rng.range(5, 14); const k = mk(box(), M('#1f6b52', { side: THREE.DoubleSide, emissive: '#2fa88a', glow: .25 }), .5, h, 2.4, x, h / 2, z); k.userData.sway = this.rng.range(0, TAU); g.add(k); } return g; },
      pearlShrine: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#cfd8e0', { rough: .4, metal: .3 }), 7, 1.6, 7, 0, .8, 0)); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.add(mk(box(), M('#e6edf2'), 1, 6, 1, Math.cos(a) * 5.4, 3, Math.sin(a) * 5.4)); } g.add(mk(sph(), glow('#bfeaff', 2.4), 3, 3, 3, 0, 7, 0)); return g; },
      // SHADOW
      voidObelisk: () => { const g = new THREE.Group(); g.add(mk(box(), M('#160b2e', { rough: .5, metal: .3 }), 3, 18, 3, 0, 9, 0)); g.add(mk(box(), glow('#b06cff', 2.6), 1.4, 16, .4, 0, 9, 1.6)); g.add(mk(sph(), glow('#b06cff', 3), 2, 2, 2, 0, 19, 0)); return g; },
      graveSpire: () => { const g = new THREE.Group(); g.add(mk(cone(), M('#241a33', { flat: true }), 4, 16, 4, 0, 8, 0)); g.add(mk(box(), M('#2e2440'), 6, 1.6, 6, 0, .8, 0)); return g; },
      shadowWell: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#2a2138', { rough: .9 }), 5, 3, 5, 0, 1.5, 0)); const w = mk(cyl(), glow('#3a1a5a', 2), 4.4, .3, 4.4, 0, 3, 0); g.add(w); g.userData.pulse = w; return g; },
      bonePillar: () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.add(mk(cyl(), M('#ddd4c2', { rough: .85 }), 1.2, this.rng.range(8, 15), 1.2, Math.cos(a) * 3, 6, Math.sin(a) * 3)); } return g; },
      nightBloom: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#241a33'), .4, 3.4, .4, 0, 1.7, 0)); g.add(mk(sph(), glow('#c77dff', 2.4), 2.4, 1.2, 2.4, 0, 3.6, 0)); g.userData.pulse = true; return g; },
      cursedStatue: () => { const g = new THREE.Group(); g.add(mk(box(), M('#3a3448', { flat: true }), 5, 3, 5, 0, 1.5, 0)); g.add(mk(cyl(), M('#4a4458', { flat: true }), 2.4, 9, 2.4, 0, 7, 0)); g.add(mk(sph(), M('#4a4458', { flat: true }), 2.6, 2.6, 2.6, 0, 12.4, 0)); g.add(mk(box(), glow('#ff3b6b', 2), 1.4, .5, .4, 0, 12.6, 1.3)); return g; },
      // SKY
      sunObelisk: () => { const g = new THREE.Group(); g.add(mk(box(), M('#e8dcc0', { rough: .5, metal: .2 }), 3, 18, 3, 0, 9, 0)); g.add(mk(sph(), glow('#ffd76a', 3), 3.4, 3.4, 3.4, 0, 20, 0)); return g; },
      windmillTower: () => { const g = new THREE.Group(); g.add(mk(cone(), M('#d8cbb0', { flat: true }), 7, 14, 7, 0, 7, 0)); const sails = new THREE.Group(); sails.position.set(0, 12, 4); for (let i = 0; i < 4; i++) { const b = mk(box(), M('#b9a988'), .8, 11, .3, 0, 5.5, 0); const arm = new THREE.Group(); arm.rotation.z = i / 4 * TAU; arm.add(b); sails.add(arm); } sails.userData.spin = true; g.add(sails); return g; },
      featherBanner: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#c9bda0'), .4, 12, .4, 0, 6, 0)); const f = mk(box(), M('#fff6dc', { side: THREE.DoubleSide, emissive: '#ffe9b0', glow: .3 }), 5, 3, .2, 2.6, 10, 0); f.userData.flutter = true; g.add(f); return g; },
      floatingBell: () => { const g = new THREE.Group(); g.add(mk(cone(), M('#d8b45a', { metal: .7, rough: .3 }), 5, 6, 5, 0, 4, 0)); g.add(mk(sph(), M('#b98a3a', { metal: .8 }), 1.4, 1.4, 1.4, 0, 1, 0)); g.position.y = 4; g.userData.float = true; return g; },
      cloudSpire: () => { const g = new THREE.Group(); g.add(mk(cone(), M('#eef4ff', { emissive: '#cfe4ff', glow: .3, rough: .6 }), 6, 30, 6, 0, 15, 0)); g.add(mk(sph(), M('#ffffff', { emissive: '#e8f2ff', glow: .4 }), 10, 4, 10, 0, 30, 0)); return g; },
      // DRAGON
      dragonBoneArch: () => { const g = new THREE.Group(); for (let i = 0; i < 8; i++) { const t = i / 7; const a = Math.PI * t; const r = mk(cyl(), M('#e0d5bd', { rough: .85 }), 1.2, 10, 1.2, Math.cos(a) * 10, Math.sin(a) * 10, 0); r.rotation.z = -a + Math.PI / 2; g.add(r); } return g; },
      bronzeStatue: () => { const g = new THREE.Group(); g.add(mk(box(), M('#6b5a3a', { metal: .8, rough: .35 }), 7, 3, 7, 0, 1.5, 0)); g.add(mk(cyl(), M('#8a7040', { metal: .85, rough: .3 }), 3, 10, 3, 0, 8, 0)); g.add(mk(cone(), M('#8a7040', { metal: .85, rough: .3 }), 5, 8, 5, 0, 17, 0)); return g; },
      hoardMound: () => { const g = new THREE.Group(); g.add(mk(sph(), M('#c9a13a', { metal: .85, rough: .28, flat: true }), 12, 4, 12, 0, 1.4, 0)); g.add(mk(sph(), glow('#ffd76a', .8), 3, 2, 3, 3, 3, 2)); return g; },
      scalePillar: () => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) g.add(mk(box(), M('#8a2f18', { metal: .4, rough: .5 }), 5, 1.4, 5, 0, i * 1.6 + .7, 0)); g.add(mk(cone(), M('#f2c14e', { metal: .8, rough: .3 }), 4, 5, 4, 0, 11, 0)); return g; },
      ashenNest: () => { const g = new THREE.Group(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.add(mk(box(), M('#3a2a1c', { rough: .95 }), 6, .8, 1.4, Math.cos(a) * 7, 1 + Math.sin(i) * .5, Math.sin(a) * 7)); } return g; },
    };
    return table[id] || (() => { const g = new THREE.Group(); g.add(mk(sph(), rock, 4, 3, 4, 0, 1.4, 0)); return g; });
  }

  buildProps() {
    const ids = this.k.props || [];
    if (!ids.length) return;
    const size = this.terrain.size;
    const perKind = Math.round(9 * clamp(this.ctx.quality.vegDensity + 0.4, 0.4, 1.5));
    for (const id of ids) {
      const gen = this.propGen(id);
      for (let i = 0; i < perKind; i++) {
        let x, z, y, ok = false, tries = 0;
        while (!ok && tries++ < 24) {
          const a = this.rng.range(0, TAU);
          const r = this.rng.range(34, size * 0.42);
          x = Math.cos(a) * r; z = Math.sin(a) * r;
          y = this.terrain.heightAt(x, z);
          ok = y > (this.terrain.waterLevel ?? -1e9) + 0.2 && this.terrain.slopeAt(x, z) < 0.5;
        }
        if (!ok) continue;
        const o = gen();
        o.position.set(x, y - 0.2, z);
        o.rotation.y = this.rng.range(0, TAU);
        o.scale.setScalar(this.rng.range(0.8, 1.5));
        this.group.add(o);
        if (o.userData.ember || o.userData.pulse || o.userData.float || o.userData.spin || o.userData.sway != null || o.userData.flutter) this.movers.push(o);
        if (id.includes('Fissure') || id.includes('Vent') || id.includes('Pool')) this.hazards.push({ obj: o, pos: new THREE.Vector3(x, y, z), radius: 7, dmg: 12, element: 'fire' });
      }
    }
  }

  // ---------------------------------------------------------
  //  architecture
  // ---------------------------------------------------------
  structureGen(id) {
    const pal = this.pal;
    const glow = (c, i = 1.6) => M(c, { emissive: c, glow: i, rough: 0.4 });
    const stone = M('#6f6a63', { rough: .92, flat: true });
    const darkStone = M('#413d47', { rough: .9, flat: true });
    const roofM = M(pal.accent, { rough: .7, metal: .25 });
    const gold = M('#d8b45a', { metal: .85, rough: .3 });
    const windowM = M(pal.accent, { emissive: pal.accent, glow: 1.8, rough: .4 });

    const keep = (h = 26, w = 16) => {
      const g = new THREE.Group();
      g.add(mk(box(), stone, w, h, w * .8, 0, h / 2, 0));
      for (const s of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        g.add(mk(cyl(), darkStone, 5, h * 1.25, 5, s[0] * w * .5, h * .62, s[1] * w * .4));
        g.add(mk(cone(), roofM, 6.5, 7, 6.5, s[0] * w * .5, h * 1.25 + 3.4, s[1] * w * .4));
      }
      for (let i = 0; i < 6; i++) g.add(mk(box(), windowM, 1.6, 2.6, .3, -w * .3 + i * (w * .6 / 5), h * .55, w * .4 + .1));
      g.add(mk(box(), darkStone, w * .35, h * .3, w * .35, 0, h * 1.1, 0));
      g.add(mk(cone(), roofM, w * .5, 8, w * .5, 0, h * 1.1 + 7, 0));
      return g;
    };
    const temple = () => {
      const g = new THREE.Group();
      g.add(mk(box(), stone, 30, 3, 30, 0, 1.5, 0));
      g.add(mk(box(), stone, 24, 3, 24, 0, 4.5, 0));
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.add(mk(cyl(), M('#cfc7b8', { rough: .8 }), 2.2, 16, 2.2, Math.cos(a) * 10, 14, Math.sin(a) * 10)); }
      g.add(mk(box(), stone, 22, 4, 22, 0, 23, 0));
      g.add(mk(cone(), roofM, 24, 12, 24, 0, 31, 0));
      g.add(mk(sph(), gold, 4, 4, 4, 0, 38, 0));
      return g;
    };
    const ruins = () => {
      const g = new THREE.Group();
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU;
        const h = this.rng.range(4, 13);
        const c = mk(cyl(), stone, 2.4, h, 2.4, Math.cos(a) * 12, h / 2, Math.sin(a) * 12);
        c.rotation.z = this.rng.range(-.1, .1);
        g.add(c);
      }
      for (let i = 0; i < 5; i++) g.add(mk(box(), darkStone, this.rng.range(3, 7), 2, 3, this.rng.range(-14, 14), 1, this.rng.range(-14, 14)));
      return g;
    };
    const tower = (h = 40) => {
      const g = new THREE.Group();
      g.add(mk(cyl(), stone, 10, h, 10, 0, h / 2, 0));
      g.add(mk(cone(), roofM, 13, 14, 13, 0, h + 7, 0));
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.add(mk(box(), windowM, 1.4, 3, .4, Math.cos(a) * 5, h * .7, Math.sin(a) * 5)); }
      g.add(mk(box(), stone, 14, 3, 14, 0, h - 4, 0));
      return g;
    };
    const cathedral = () => {
      const g = new THREE.Group();
      g.add(mk(box(), stone, 26, 24, 44, 0, 12, 0));
      const roof = mk(cone(), roofM, 34, 18, 52, 0, 33, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.add(mk(box(), windowM, .4, 6, 3, s * 13.2, 14, -18 + i * 7));
      g.add(mk(cyl(), darkStone, 7, 40, 7, 0, 20, -24));
      g.add(mk(cone(), roofM, 9, 16, 9, 0, 48, -24));
      return g;
    };
    const palace = () => {
      const g = new THREE.Group();
      g.add(mk(box(), M('#f0e6d0', { rough: .6 }), 46, 22, 30, 0, 11, 0));
      for (let i = 0; i < 9; i++) g.add(mk(box(), windowM, 2.4, 5, .4, -20 + i * 5, 14, 15.2));
      for (const s of [-1, 1]) { g.add(mk(cyl(), stone, 9, 44, 9, s * 24, 22, -14)); g.add(mk(cone(), roofM, 12, 16, 12, s * 24, 52, -14)); }
      g.add(mk(box(), stone, 16, 34, 16, 0, 17, -8));
      g.add(mk(cone(), gold, 20, 20, 20, 0, 44, -8));
      return g;
    };
    const observatory = () => {
      const g = new THREE.Group();
      g.add(mk(cyl(), stone, 20, 20, 20, 0, 10, 0));
      const dome = mk(sph(), M('#8fa8c9', { metal: .6, rough: .35 }), 42, 30, 42, 0, 20, 0); g.add(dome);
      g.add(mk(box(), darkStone, 4, 12, 30, 0, 30, 0));
      g.add(mk(sph(), glow('#ffd76a', 1.6), 5, 5, 5, 0, 34, 0));
      return g;
    };
    const mausoleum = () => {
      const g = new THREE.Group();
      g.add(mk(box(), darkStone, 28, 14, 36, 0, 7, 0));
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.add(mk(box(), stone, 3, 10, 3, -12 + i * 6, 5, s * 20));
      const roof = mk(cone(), M('#2b2436', { flat: true }), 40, 14, 48, 0, 21, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
      g.add(mk(box(), glow('#b06cff', 1.6), 8, 10, .6, 0, 6, 18.4));
      return g;
    };
    const coliseum = () => {
      const g = new THREE.Group();
      for (let i = 0; i < 26; i++) {
        const a = i / 26 * TAU;
        const h = this.rng.range(14, 22);
        g.add(mk(box(), i % 2 ? stone : darkStone, 6, h, 5, Math.cos(a) * 34, h / 2, Math.sin(a) * 34));
      }
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.add(mk(box(), stone, 7, 3, 5, Math.cos(a) * 34, 20, Math.sin(a) * 34)); }
      g.add(mk(cyl(), M('#8a7a5a', { rough: .95 }), 62, 1, 62, 0, .5, 0));
      return g;
    };
    const forge = () => {
      const g = new THREE.Group();
      g.add(mk(box(), darkStone, 34, 20, 26, 0, 10, 0));
      g.add(mk(box(), stone, 12, 34, 12, 14, 17, -6));
      g.add(mk(cone(), M('#3a3f4f', { metal: .6 }), 15, 10, 15, 14, 39, -6));
      const fire = mk(box(), glow('#ff7a2f', 2.6), 10, 4, 6, -6, 2, 0); g.add(fire);
      g.userData.pulse = fire;
      for (let i = 0; i < 4; i++) g.add(mk(box(), gold, 3, 6, 3, -14 + i * 9, 3, 14));
      return g;
    };
    const shrine = () => {
      const g = new THREE.Group();
      g.add(mk(cyl(), stone, 16, 2, 16, 0, 1, 0));
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.add(mk(box(), stone, 1.6, 12, 1.6, Math.cos(a) * 7, 7, Math.sin(a) * 7)); }
      g.add(mk(cone(), roofM, 18, 8, 18, 0, 16, 0));
      g.add(mk(sph(), glow(pal.accent, 2.2), 4, 4, 4, 0, 6, 0));
      return g;
    };
    const gate = () => {
      const g = new THREE.Group();
      g.add(mk(box(), stone, 6, 26, 6, -12, 13, 0));
      g.add(mk(box(), stone, 6, 26, 6, 12, 13, 0));
      g.add(mk(box(), stone, 32, 5, 7, 0, 27, 0));
      g.add(mk(cone(), roofM, 36, 9, 10, 0, 34, 0));
      g.add(mk(box(), glow(pal.accent, 1.4), 20, 1.4, .4, 0, 24, 3.6));
      return g;
    };

    const table = {
      // fire
      ashenKeep: () => keep(30, 20), emberSanctum: temple, pyreRuins: ruins, catacombOfCinders: () => { const g = gate(); g.scale.set(1.4, 1.4, 1.4); return g; },
      // ice
      frozenCitadel: () => keep(34, 22), rimeShrine: shrine, collapsedIceTemple: ruins, polarWatchtower: () => tower(46),
      // thunder
      stormSpire: () => tower(58), thunderForge: forge, cloudBreakRuins: ruins, lightningObelisk: () => { const g = new THREE.Group(); g.add(mk(box(), M('#2d3350'), 8, 40, 8, 0, 20, 0)); g.add(mk(box(), glow('#ffe45c', 2.4), 3, 38, .6, 0, 20, 4.2)); return g; },
      // nature
      druidicCircle: () => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.add(mk(box(), M('#6b6a5a', { flat: true }), 3, 14, 2.4, Math.cos(a) * 14, 7, Math.sin(a) * 14)); } return g; },
      rootboundTemple: temple, mossCoveredRuins: ruins, heartwoodSanctum: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#4a3524'), 22, 40, 22, 0, 20, 0)); g.add(mk(sph(), M('#3f7a45', { flat: true }), 62, 44, 62, 0, 48, 0)); return g; },
      // ocean
      sunkenCathedral: cathedral, tideTemple: temple, drownedPalace: palace, coralBastion: () => keep(24, 18),
      // shadow
      cryptOfEchoes: mausoleum, blackenedTower: () => tower(54), shadowAltar: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#1c1526'), 20, 4, 20, 0, 2, 0)); g.add(mk(box(), M('#160b2e'), 12, 8, 12, 0, 8, 0)); g.add(mk(sph(), glow('#b06cff', 3), 6, 6, 6, 0, 15, 0)); return g; }, mausoleumGate: gate,
      // sky
      sunspirePalace: palace, cloudTemple: temple, aerieRuins: ruins, celestialObservatory: observatory,
      // dragon
      wyrmThroneHall: () => keep(38, 26), dragonsRoost: () => { const g = new THREE.Group(); g.add(mk(cyl(), M('#5a4a3a', { flat: true }), 40, 6, 40, 0, 3, 0)); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.add(mk(box(), M('#e0d5bd'), 4, 2, 14, Math.cos(a) * 22, 6, Math.sin(a) * 22)); } return g; },
      hoardVault: () => { const g = new THREE.Group(); g.add(mk(box(), darkStone, 30, 18, 30, 0, 9, 0)); g.add(mk(sph(), M('#c9a13a', { metal: .85, rough: .28, flat: true }), 26, 8, 26, 0, 4, 0)); return g; },
      ashenColiseum: coliseum,
    };
    return table[id] || ruins;
  }

  buildStructures() {
    const ids = this.k.structures || [];
    const size = this.terrain.size;
    ids.forEach((id, i) => {
      const gen = this.structureGen(id);
      const a = (i / ids.length) * TAU + this.rng.range(-.3, .3);
      const r = this.rng.range(150, size * 0.4);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = this.terrain.heightAt(x, z);
      this.terrain.addFlat(x, z, 46, y);
      const o = gen();
      o.position.set(x, this.terrain.heightAt(x, z) - 0.5, z);
      o.rotation.y = this.rng.range(0, TAU);
      this.group.add(o);
      this.structures.push({ id, obj: o, pos: new THREE.Vector3(x, y, z), name: id });
      if (o.userData.pulse) this.movers.push(o);
      if (i === 0) this.dungeon = { id, pos: new THREE.Vector3(x, y, z), name: id };
    });
  }

  // ---------------------------------------------------------
  //  floating islands / waterfalls / dungeon mouths
  // ---------------------------------------------------------
  buildFeatures() {
    const pal = this.pal;
    const size = this.terrain.size;
    const isSky = this.biome === 'skyIslands';

    // floating islands (sky kingdom + always a few for depth)
    const islandCount = isSky ? 14 : 4;
    const rockMat = M(pal.rock, { flat: true, rough: .9 });
    const grassMat = M(pal.ground, { rough: .95, flat: true });
    for (let i = 0; i < islandCount; i++) {
      const g = new THREE.Group();
      const r = this.rng.range(14, 44);
      g.add(mk(cone(), rockMat, r, r * 1.5, r, 0, -r * .7, 0));
      const top = mk(cyl(), grassMat, r * 2, 4, r * 2, 0, r * .1, 0);
      g.add(top);
      if (isSky) {
        for (let t = 0; t < 4; t++) {
          const a = this.rng.range(0, TAU), rr = this.rng.range(0, r * .7);
          g.add(mk(cyl(), M('#4a3524'), 1.4, 10, 1.4, Math.cos(a) * rr, 6, Math.sin(a) * rr));
          g.add(mk(sph(), M(pal.accent, { flat: true }), 8, 7, 8, Math.cos(a) * rr, 13, Math.sin(a) * rr));
        }
      }
      const a = this.rng.range(0, TAU);
      const rr = isSky ? this.rng.range(80, size * 0.45) : this.rng.range(140, size * 0.45);
      g.position.set(Math.cos(a) * rr, this.rng.range(isSky ? 55 : 75, isSky ? 150 : 190), Math.sin(a) * rr);
      g.userData.floatPhase = this.rng.range(0, TAU);
      g.userData.baseY = g.position.y;
      this.group.add(g);
      this.movers.push(g);
    }

    // waterfalls on tall cliffs
    if (this.biome === 'glacial' || this.biome === 'archipelago' || this.biome === 'primevalForest') {
      const wfMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(pal.water).lerp(new THREE.Color('#ffffff'), .55),
        transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
      for (let i = 0; i < 4; i++) {
        const a = this.rng.range(0, TAU), r = this.rng.range(110, size * 0.36);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const y = this.terrain.heightAt(x, z);
        const g = new THREE.Group();
        const h = this.rng.range(18, 34);
        const w = this.rng.range(5, 11);
        const sheet = mk(new THREE.PlaneGeometry(1, 1, 1, 8), wfMat, w, h, 1, 0, h / 2, 0);
        sheet.castShadow = false;
        g.add(sheet);
        g.add(mk(sph(), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }), w * 1.4, 2.4, 4, 0, 1, 0));
        g.position.set(x, y, z);
        g.lookAt(0, y, 0);
        g.userData.waterfall = true;
        this.group.add(g);
        this.movers.push(g);
      }
    }
  }

  // ---------------------------------------------------------
  //  fast-travel portals (one per kingdom + local shrines)
  // ---------------------------------------------------------
  buildPortals() {
    const mkPortal = (x, z, color, label) => {
      const y = this.terrain.heightAt(x, z);
      const g = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(4, .34, 8, 40), ringMat);
      r1.position.y = 5.4; r1.castShadow = false;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.2, .18, 8, 36), ringMat.clone());
      r2.position.y = 5.4; r2.castShadow = false;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(3.1, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      disc.position.y = 5.4;
      g.add(r1, r2, disc);
      // base
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.add(mk(box(), M('#4a4550', { flat: true }), 2, 2, 2, Math.cos(a) * 5, 1, Math.sin(a) * 5)); }
      g.add(mk(cyl(), M('#5a5560', { flat: true }), 11, 1.6, 11, 0, .8, 0));
      g.position.set(x, y - .4, z);
      g.userData.spin = true;
      this.group.add(g);
      this.movers.push(g);
      const p = { obj: g, pos: new THREE.Vector3(x, y, z), label, color, r1, r2, disc };
      this.portals.push(p);
      return p;
    };
    // spawn portal + 3 kingdom shrines
    mkPortal(0, 0, this.pal.accent, 'Kingdom Gate');
    const size = this.terrain.size;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 1.1, r = this.rng.range(90, size * 0.3);
      mkPortal(Math.cos(a) * r, Math.sin(a) * r, '#f5d67b', 'Waystone ' + (i + 1));
    }
    this.terrain.addFlat(0, 0, 30, this.terrain.heightAt(0, 0));
  }

  // ---------------------------------------------------------
  //  collectibles scattered around the map
  // ---------------------------------------------------------
  buildPickups() {
    const count = Math.round(46 * clamp(this.ctx.quality.vegDensity + .5, .5, 1.6));
    const size = this.terrain.size;
    const colors = ['#ffd76a', '#7dff9b', '#6fb8ff', '#c07dff', '#ff7a8a'];
    const geo = new THREE.OctahedronGeometry(1, 0);
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, TAU), r = this.rng.range(30, size * 0.42);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = this.terrain.heightAt(x, z);
      if (y < (this.terrain.waterLevel ?? -1e9) + .3) continue;
      const c = colors[this.rng.int(0, colors.length - 1)];
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(c), transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.scale.setScalar(.9);
      m.position.set(x, y + 1.5, z);
      m.castShadow = false;
      const lightRing = new THREE.Mesh(new THREE.TorusGeometry(1.4, .08, 6, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(c), transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false }));
      lightRing.rotation.x = Math.PI / 2;
      lightRing.position.y = -1.2;
      m.add(lightRing);
      m.userData.pickup = { kind: this.rng.pick(['gold', 'essence', 'chest']), amount: this.rng.int(20, 140), color: c };
      m.userData.baseY = y + 1.5;
      m.userData.phase = this.rng.range(0, TAU);
      this.group.add(m);
      this.pickups.push(m);
    }
  }

  // ---------------------------------------------------------
  update(dt, camera) {
    const t = performance.now() * 0.001;
    for (const o of this.movers) {
      const u = o.userData;
      if (u.spin) { o.rotation.y += dt * 0.9; if (o.children[1]) o.children[1].rotation.z -= dt * 1.5; }
      if (u.floatPhase != null) o.position.y = u.baseY + Math.sin(t * 0.4 + u.floatPhase) * 2.4;
      if (u.float) o.position.y = 4 + Math.sin(t * 1.2 + o.position.x) * .5;
      if (u.pulse && o.material) o.material.emissiveIntensity = 1.6 + Math.sin(t * 3) * .7;
      if (u.pulse && o.children) for (const c of o.children) if (c.material && c.material.emissive) c.material.emissiveIntensity = 1.6 + Math.sin(t * 3 + c.position.x) * .7;
      if (u.waterfall) for (const c of o.children) if (c.material && c.material.opacity != null) c.material.opacity = .4 + Math.sin(t * 4 + o.position.x) * .1;
      if (u.sway != null) o.rotation.z = Math.sin(t * 1.1 + u.sway) * .12;
      if (u.flutter) o.rotation.y = Math.sin(t * 2.4 + o.position.x) * .3;
    }
    // pickups bob + spin
    for (const p of this.pickups) {
      if (!p.visible) continue;
      p.rotation.y += dt * 2.2;
      p.position.y = p.userData.baseY + Math.sin(t * 1.8 + p.userData.phase) * .35;
      const d = camera.position.distanceTo(p.position);
      p.scale.setScalar(d < 40 ? 1.15 : .95);
    }
    // portal rings
    for (const p of this.portals) {
      p.r1.rotation.z += dt * 1.1;
      p.r2.rotation.z -= dt * 1.7;
      p.disc.material.opacity = .24 + Math.sin(t * 2.4) * .1;
      p.disc.scale.setScalar(1 + Math.sin(t * 1.6) * .06);
    }
  }
}
