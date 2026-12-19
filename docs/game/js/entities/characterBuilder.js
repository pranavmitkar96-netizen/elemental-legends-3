// ============================================================
// characterBuilder.js — procedural anime-style humanoid rigs
// Every hero/enemy/boss is built from primitives at runtime,
// so the game ships zero external model files.
// ============================================================
import * as THREE from '../../vendor/three.module.js';

// ---------- shared geometry cache ----------
const G = {};
const geo = (k, f) => (G[k] || (G[k] = f()));
const BOX = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const SPH = () => geo('sph', () => new THREE.SphereGeometry(0.5, 16, 12));
const SPH_LO = () => geo('sphLo', () => new THREE.SphereGeometry(0.5, 9, 7));
const CAP = () => geo('cap', () => new THREE.CapsuleGeometry(0.5, 1, 4, 10));
const CAP_LO = () => geo('capLo', () => new THREE.CapsuleGeometry(0.5, 1, 3, 7));
const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
const CYL_LO = () => geo('cylLo', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 7));
const CONE = () => geo('cone', () => new THREE.ConeGeometry(0.5, 1, 12));
const CONE_LO = () => geo('coneLo', () => new THREE.ConeGeometry(0.5, 1, 7));
const TOR = () => geo('tor', () => new THREE.TorusGeometry(0.5, 0.1, 8, 20));
const PLANE = () => geo('plane', () => new THREE.PlaneGeometry(1, 1, 1, 1));
const RING = () => geo('ring', () => new THREE.RingGeometry(0.42, 0.5, 24));

function mat(color, opt = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: opt.rough != null ? opt.rough : 0.62,
    metalness: opt.metal != null ? opt.metal : 0.12,
    emissive: new THREE.Color(opt.emissive || '#000000'),
    emissiveIntensity: opt.emissiveIntensity != null ? opt.emissiveIntensity : 1,
    flatShading: !!opt.flat,
    side: opt.side || THREE.FrontSide,
    transparent: !!opt.transparent,
    opacity: opt.opacity != null ? opt.opacity : 1,
  });
}

function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const g = new THREE.Mesh(BOX(), m);
  g.scale.set(w, h, d);
  g.position.set(x, y, z);
  g.castShadow = true; g.receiveShadow = true;
  return g;
}
function shape(geoFn, sx, sy, sz, m, x = 0, y = 0, z = 0) {
  const g = new THREE.Mesh(geoFn(), m);
  g.scale.set(sx, sy, sz);
  g.position.set(x, y, z);
  g.castShadow = true; g.receiveShadow = true;
  return g;
}

// ============================================================
// WEAPONS
// ============================================================
export function buildWeapon(kind, mats, scale = 1) {
  const grp = new THREE.Group();
  const { trim, accent, secondary, primary } = mats;
  const bladeMat = mat(trim, { metal: 0.92, rough: 0.22 });
  const glowMat = mat(accent, { emissive: accent, emissiveIntensity: 1.6, rough: 0.3, metal: 0.2 });
  const woodMat = mat(secondary, { rough: 0.85, metal: 0.05 });
  const darkMat = mat('#1b1b22', { rough: 0.7, metal: 0.4 });

  const add = (m) => { grp.add(m); return m; };

  switch (kind) {
    case 'greatsword': {
      add(box(0.13, 2.5, 0.045, bladeMat, 0, 1.5, 0));
      add(box(0.055, 2.4, 0.06, glowMat, 0, 1.5, 0));
      add(box(0.55, 0.11, 0.11, trim2(mats), 0, 0.24, 0));
      add(shape(CYL, 0.09, 0.42, 0.09, darkMat, 0, 0.0, 0));
      add(shape(SPH, 0.14, 0.14, 0.14, glowMat, 0, -0.23, 0));
      add(box(0.16, 0.3, 0.03, glowMat, 0, 2.4, 0));
      break;
    }
    case 'sword': {
      add(box(0.1, 1.7, 0.04, bladeMat, 0, 1.0, 0));
      add(box(0.035, 1.6, 0.05, glowMat, 0, 1.0, 0));
      add(box(0.42, 0.09, 0.09, trim2(mats), 0, 0.15, 0));
      add(shape(CYL, 0.07, 0.34, 0.07, darkMat, 0, -0.03, 0));
      add(shape(SPH, 0.1, 0.1, 0.1, glowMat, 0, -0.22, 0));
      break;
    }
    case 'dualBlades': case 'katar': {
      const long = kind === 'dualBlades' ? 1.15 : 0.7;
      add(box(0.09, long, 0.035, bladeMat, 0, long * 0.55, 0));
      add(box(0.03, long * 0.9, 0.045, glowMat, 0, long * 0.55, 0));
      add(box(0.26, 0.08, 0.08, trim2(mats), 0, 0.05, 0));
      add(shape(CYL, 0.06, 0.24, 0.06, darkMat, 0, -0.09, 0));
      break;
    }
    case 'spear': {
      add(shape(CYL, 0.055, 3.0, 0.055, woodMat, 0, 1.1, 0));
      add(shape(CONE, 0.16, 0.62, 0.16, bladeMat, 0, 2.85, 0));
      add(shape(CONE, 0.09, 0.3, 0.09, glowMat, 0, 2.6, 0));
      add(box(0.3, 0.06, 0.06, glowMat, 0, 2.3, 0));
      add(shape(CONE, 0.1, 0.3, 0.1, darkMat, 0, -0.42, 0));
      break;
    }
    case 'staff': {
      add(shape(CYL, 0.06, 2.7, 0.06, woodMat, 0, 1.0, 0));
      const orb = shape(SPH, 0.34, 0.34, 0.34, glowMat, 0, 2.5, 0);
      orb.userData.orb = true;
      add(orb);
      add(shape(TOR, 0.44, 0.44, 0.44, trim2(mats), 0, 2.5, 0));
      add(shape(CONE, 0.1, 0.34, 0.1, trim2(mats), 0, 2.1, 0));
      break;
    }
    case 'tome': {
      const b = box(0.55, 0.7, 0.16, mat(primary, { rough: 0.75 }), 0, 0, 0);
      b.userData.orb = true;
      add(b);
      add(box(0.5, 0.62, 0.03, glowMat, 0, 0, 0.1));
      add(box(0.08, 0.72, 0.2, trim2(mats), -0.24, 0, 0));
      break;
    }
    case 'orb': {
      const o = shape(SPH, 0.5, 0.5, 0.5, glowMat, 0, 1.2, 0);
      o.userData.orb = true;
      add(o);
      const ring = shape(TOR, 0.72, 0.72, 0.72, trim2(mats), 0, 1.2, 0);
      ring.rotation.x = 1.1; ring.userData.spin = true;
      add(ring);
      break;
    }
    case 'bow': {
      const arc = shape(TOR, 1.5, 1.5, 1.5, trim2(mats), 0, 1.0, 0);
      arc.rotation.y = Math.PI / 2;
      arc.scale.set(1.5, 1.5, 1.5);
      // cut to a half torus by scaling a box isn't possible; use a thin arc via scaled torus
      add(arc);
      add(box(0.04, 2.0, 0.02, mat('#e8e8f2', { rough: 0.4 }), 0.0, 1.0, 0));
      add(box(0.1, 0.3, 0.1, glowMat, 0, 1.0, 0));
      break;
    }
    case 'scythe': {
      add(shape(CYL, 0.06, 2.6, 0.06, woodMat, 0, 1.0, 0));
      const bl = box(1.35, 0.16, 0.05, bladeMat, 0.62, 2.3, 0);
      bl.rotation.z = -0.5;
      add(bl);
      const bl2 = box(1.0, 0.07, 0.06, glowMat, 0.5, 2.2, 0);
      bl2.rotation.z = -0.5;
      add(bl2);
      add(shape(SPH, 0.18, 0.18, 0.18, glowMat, 0, 2.3, 0));
      break;
    }
    case 'hammer': {
      add(shape(CYL, 0.075, 2.2, 0.075, woodMat, 0, 0.85, 0));
      add(box(0.85, 0.5, 0.5, trim2(mats), 0, 1.95, 0));
      add(box(0.9, 0.12, 0.54, glowMat, 0, 1.95, 0));
      add(shape(CONE, 0.2, 0.4, 0.2, bladeMat, 0.55, 1.95, 0));
      add(shape(CONE, 0.2, 0.4, 0.2, bladeMat, -0.55, 1.95, 0));
      break;
    }
    case 'claws': case 'rapier': default: {
      if (kind === 'rapier') {
        add(box(0.045, 1.5, 0.045, bladeMat, 0, 0.9, 0));
        add(box(0.018, 1.4, 0.05, glowMat, 0, 0.9, 0));
        add(shape(TOR, 0.3, 0.3, 0.3, trim2(mats), 0, 0.14, 0));
        add(shape(CYL, 0.055, 0.3, 0.055, darkMat, 0, -0.05, 0));
      } else {
        for (let i = -1; i <= 1; i++) {
          const c = box(0.06, 0.7, 0.03, bladeMat, i * 0.12, 0.34, 0);
          c.rotation.z = i * 0.16;
          add(c);
          const c2 = box(0.02, 0.6, 0.04, glowMat, i * 0.12, 0.32, 0);
          c2.rotation.z = i * 0.16;
          add(c2);
        }
        add(box(0.3, 0.16, 0.16, darkMat, 0, 0, 0));
      }
    }
  }
  grp.scale.setScalar(scale);
  return grp;
}
function trim2(mats) {
  const t = mats.trim;
  if (t && t.isMaterial) return t;            // buildCharacter passes a material
  return mat(t || '#cccccc', { metal: 0.9, rough: 0.3 });  // buildCreature passes a colour
}

// ============================================================
// HUMANOID
// ============================================================
/**
 * buildCharacter(cfg) → { group, parts, materials, height }
 * cfg = { build:{...}, scale, lod, ghost, tintColor }
 * parts = { root, hips, torso, head, armL, armR, legL, legR, handR, handL, weapon, cape, wings, eyes, hair }
 */
export function buildCharacter(cfg = {}) {
  const b = cfg.build || {};
  const lod = cfg.lod || 0;               // 0 = full, 1 = reduced
  const H = b.height || 1;
  const bulk = b.bulk || 1;
  const skin = b.skin || '#e8b48c';
  const primary = b.primary || '#8a2f2f';
  const secondary = b.secondary || '#241a2a';
  const accent = b.accent || '#ffcc66';
  const trim = b.trim || '#d8d8e2';
  const glow = b.glow || accent;
  const hairColor = b.hairColor || '#2b2b33';
  const armor = b.armor || 'plate';

  const mats = {
    skin: mat(skin, { rough: 0.72, metal: 0.02 }),
    primary: mat(primary, { rough: armor === 'plate' || armor === 'scale' || armor === 'crystal' ? 0.34 : 0.7, metal: armor === 'plate' || armor === 'scale' ? 0.68 : 0.12 }),
    secondary: mat(secondary, { rough: 0.8, metal: 0.06 }),
    accent: mat(accent, { emissive: glow, emissiveIntensity: 1.25, rough: 0.4, metal: 0.25 }),
    trim: mat(trim, { rough: 0.26, metal: 0.9 }),
    hair: mat(hairColor, { rough: 0.55, metal: 0.05 }),
    glow: mat(glow, { emissive: glow, emissiveIntensity: 1.8, rough: 0.35 }),
    eye: mat('#ffffff', { emissive: b.eyeColor || glow, emissiveIntensity: 2.4, rough: 0.2 }),
    dark: mat('#15151d', { rough: 0.6, metal: 0.35 }),
  };

  const root = new THREE.Group();
  const parts = { root, materials: mats };

  const hipY = 0.98 * H;
  const hips = new THREE.Group();
  hips.position.y = hipY;
  root.add(hips);
  parts.hips = hips;

  // ---- pelvis / torso ----
  const pelvis = box(0.44 * bulk, 0.24, 0.28 * bulk, mats.secondary, 0, 0.02, 0);
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.16 * H;
  hips.add(torso);
  parts.torso = torso;

  const chestW = 0.5 * bulk, chestH = 0.52 * H, chestD = 0.3 * bulk;
  const chest = box(chestW, chestH, chestD, mats.primary, 0, chestH * 0.4, 0);
  torso.add(chest);
  // chest plate accent
  const plate = box(chestW * 0.72, chestH * 0.42, 0.06, mats.trim, 0, chestH * 0.52, chestD * 0.5);
  torso.add(plate);
  const core = shape(SPH_LO, 0.16, 0.16, 0.16, mats.glow, 0, chestH * 0.5, chestD * 0.54);
  torso.add(core);
  parts.core = core;
  // belt
  torso.add(box(chestW * 1.02, 0.1, 0.3 * bulk, mats.trim, 0, 0.02, 0));
  // abdominal
  torso.add(box(chestW * 0.8, 0.22, chestD * 0.9, mats.secondary, 0, 0.14, 0));

  // ---- neck + head ----
  const neck = new THREE.Group();
  neck.position.y = chestH * 0.86;
  torso.add(neck);
  neck.add(shape(CYL_LO, 0.16, 0.16, 0.16, mats.skin, 0, 0.06, 0));

  const head = new THREE.Group();
  head.position.y = 0.16;
  neck.add(head);
  parts.head = head;
  const hs = 0.44 * (b.headScale || 1);
  const skull = shape(lod ? SPH_LO : SPH, hs, hs * 1.12, hs * 1.02, mats.skin, 0, hs * 0.5, 0);
  head.add(skull);
  // anime jaw taper
  const jaw = shape(SPH_LO, hs * 0.78, hs * 0.6, hs * 0.8, mats.skin, 0, hs * 0.2, 0.03);
  head.add(jaw);

  // eyes (large anime eyes on the +Z face)
  const eyeW = hs * 0.34, eyeH = hs * 0.34;
  for (const s of [-1, 1]) {
    const e = shape(PLANE, eyeW, eyeH, 1, mats.eye, s * hs * 0.3, hs * 0.52, hs * 0.5);
    e.castShadow = false; e.receiveShadow = false;
    head.add(e);
    const pupil = shape(PLANE, eyeW * 0.5, eyeH * 0.72, 1, mats.dark, s * hs * 0.3, hs * 0.5, hs * 0.52);
    pupil.castShadow = false;
    head.add(pupil);
    const brow = box(eyeW * 1.1, hs * 0.07, 0.02, mats.hair, s * hs * 0.3, hs * 0.74, hs * 0.49);
    brow.castShadow = false;
    head.add(brow);
  }

  // ---- hair ----
  const hairG = new THREE.Group();
  head.add(hairG);
  parts.hair = hairG;
  buildHair(hairG, b.hair || 'spiky', hs, mats, lod, hairColor);

  // horns / crown / hood extras
  if (b.horns) {
    for (const s of [-1, 1]) {
      const h = shape(CONE_LO, 0.1, 0.42, 0.1, mats.dark, s * hs * 0.42, hs * 1.1, -hs * 0.05);
      h.rotation.z = -s * 0.5;
      h.rotation.x = -0.3;
      head.add(h);
      const tip = shape(CONE_LO, 0.05, 0.16, 0.05, mats.glow, s * hs * 0.52, hs * 1.28, -hs * 0.14);
      tip.rotation.z = -s * 0.5; tip.rotation.x = -0.3;
      head.add(tip);
    }
  }
  if (b.crown) head.add(shape(TOR, hs * 0.9, hs * 0.9, hs * 0.9, mats.trim, 0, hs * 0.98, 0));

  // ---- arms ----
  const mkArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (chestW * 0.56 + 0.04), chestH * 0.78, 0);
    torso.add(shoulder);
    // pauldron
    if (b.shoulders === 'pauldrons' || b.shoulders === 'spikes') {
      const p = shape(SPH_LO, 0.3 * bulk, 0.26, 0.3 * bulk, mats.trim, side * 0.05, 0.06, 0);
      shoulder.add(p);
      if (b.shoulders === 'spikes') {
        for (let i = 0; i < 3; i++) {
          const sp = shape(CONE_LO, 0.07, 0.3, 0.07, mats.accent, side * (0.06 + i * 0.02), 0.2 + i * 0.05, -0.06 + i * 0.07);
          sp.rotation.z = -side * 0.4;
          shoulder.add(sp);
        }
      }
    } else if (b.shoulders === 'mantle') {
      shoulder.add(box(0.36 * bulk, 0.1, 0.34 * bulk, mats.secondary, side * 0.04, 0.1, 0));
    }

    const upperLen = 0.44 * H;
    const upper = shape(lod ? CAP_LO : CAP, 0.15 * bulk, upperLen * 0.62, 0.15 * bulk, mats.primary, 0, -upperLen * 0.42, 0);
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -upperLen * 0.86;
    shoulder.add(elbow);

    const lowerLen = 0.42 * H;
    const fore = shape(lod ? CAP_LO : CAP, 0.13 * bulk, lowerLen * 0.6, 0.13 * bulk, armor === 'plate' || armor === 'scale' ? mats.trim : mats.secondary, 0, -lowerLen * 0.4, 0);
    elbow.add(fore);
    if (armor === 'plate' || armor === 'scale') elbow.add(box(0.2 * bulk, 0.16, 0.2 * bulk, mats.primary, 0, -lowerLen * 0.72, 0));

    const hand = new THREE.Group();
    hand.position.y = -lowerLen * 0.86;
    elbow.add(hand);
    hand.add(shape(SPH_LO, 0.16, 0.18, 0.14, armor === 'plate' ? mats.trim : mats.skin, 0, 0, 0));

    return { shoulder, elbow, hand };
  };

  const armL = mkArm(-1), armR = mkArm(1);
  parts.armL = armL.shoulder; parts.armR = armR.shoulder;
  parts.elbowL = armL.elbow; parts.elbowR = armR.elbow;
  parts.handL = armL.hand; parts.handR = armR.hand;

  // ---- legs ----
  const mkLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.16 * bulk, -0.06, 0);
    hips.add(hip);
    const thighLen = 0.5 * H;
    hip.add(shape(lod ? CAP_LO : CAP, 0.19 * bulk, thighLen * 0.6, 0.19 * bulk, mats.secondary, 0, -thighLen * 0.42, 0));
    const knee = new THREE.Group();
    knee.position.y = -thighLen * 0.86;
    hip.add(knee);
    const shinLen = 0.48 * H;
    knee.add(shape(lod ? CAP_LO : CAP, 0.16 * bulk, shinLen * 0.6, 0.16 * bulk, armor === 'plate' || armor === 'scale' ? mats.primary : mats.secondary, 0, -shinLen * 0.4, 0));
    const foot = new THREE.Group();
    foot.position.y = -shinLen * 0.86;
    knee.add(foot);
    foot.add(box(0.2 * bulk, 0.14, 0.36 * bulk, mats.dark, 0, -0.05, 0.07));
    if (armor === 'plate') foot.add(box(0.22 * bulk, 0.08, 0.2, mats.trim, 0, 0.03, 0));
    return { hip, knee, foot };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  parts.legL = legL.hip; parts.legR = legR.hip;
  parts.kneeL = legL.knee; parts.kneeR = legR.knee;
  parts.footL = legL.foot; parts.footR = legR.foot;

  // ---- skirt / coat tails ----
  if (armor === 'robe' || armor === 'royal' || b.cape || armor === 'dark') {
    const skirt = new THREE.Group();
    hips.add(skirt);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const panel = box(0.26 * bulk, 0.5, 0.08, mats.secondary, Math.cos(a) * 0.26 * bulk, -0.26, Math.sin(a) * 0.2 * bulk);
      panel.rotation.y = -a;
      panel.rotation.x = 0.1;
      skirt.add(panel);
    }
    parts.skirt = skirt;
  }

  // ---- cape ----
  if (b.cape) {
    const capeG = new THREE.Group();
    capeG.position.set(0, chestH * 0.8, -chestD * 0.5);
    torso.add(capeG);
    const capeMat = mat(b.capeColor || primary, { rough: 0.85, metal: 0.02, side: THREE.DoubleSide });
    const cape = shape(PLANE, 0.72 * bulk, 1.5 * H, 1, capeMat, 0, -0.72 * H, -0.02);
    cape.castShadow = true;
    capeG.add(cape);
    // shoulder mantle
    capeG.add(box(0.6 * bulk, 0.16, 0.1, capeMat, 0, 0.04, -0.04));
    parts.cape = capeG;
    parts.capeMesh = cape;
  }

  // ---- wings ----
  if (b.wings) {
    const wings = new THREE.Group();
    wings.position.set(0, chestH * 0.66, -chestD * 0.42);
    torso.add(wings);
    const wm = b.wings === 'energy' ? mats.glow : b.wings === 'feathered' ? mat('#fffdf2', { rough: 0.7, metal: 0.05, side: THREE.DoubleSide }) : mat(primary, { rough: 0.6, metal: 0.3, side: THREE.DoubleSide, emissive: b.wings === 'energy' ? glow : '#000' });
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 0.14, 0, 0);
      wings.add(w);
      if (b.wings === 'dragon') {
        for (let i = 0; i < 4; i++) {
          const f = box(0.9 - i * 0.14, 0.07, 0.16, wm, s * (0.5 + i * 0.32), 0.32 - i * 0.2, -i * 0.06);
          f.rotation.z = s * (0.34 + i * 0.1);
          w.add(f);
        }
        const mem = shape(PLANE, 1.5, 0.8, 1, wm, s * 1.0, 0.06, -0.08);
        mem.rotation.z = s * 0.3; mem.rotation.y = s * 0.2;
        w.add(mem);
      } else {
        for (let i = 0; i < 5; i++) {
          const f = box(1.0 - i * 0.12, 0.06, 0.2, wm, s * (0.55 + i * 0.2), 0.28 - i * 0.16, -i * 0.04);
          f.rotation.z = s * (0.3 + i * 0.12);
          w.add(f);
        }
      }
      w.userData.side = s;
    }
    parts.wings = wings;
  }

  // ---- weapon ----
  const weapon = buildWeapon(cfg.weapon || 'sword', mats, cfg.weaponScale || 1);
  weapon.position.set(0, -0.06, 0.06);
  weapon.rotation.set(-Math.PI * 0.5, 0, 0);
  armR.hand.add(weapon);
  parts.weapon = weapon;
  // off-hand weapon for dual wielders
  if (cfg.weapon === 'twinDaggers' || cfg.weapon === 'dualBlades') {
    const w2 = buildWeapon(cfg.weapon, mats, cfg.weaponScale || 1);
    w2.position.set(0, -0.06, 0.06);
    w2.rotation.set(-Math.PI * 0.5, 0, 0);
    armL.hand.add(w2);
    parts.weapon2 = w2;
  }

  // ---- rest pose bookkeeping ----
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.userData.baseEmissive = o.material.emissiveIntensity || 0;
    }
  });
  root.scale.setScalar(cfg.scale || 1);
  root.userData.parts = parts;
  root.userData.height = H * (cfg.scale || 1);
  return { group: root, parts, materials: mats, height: H * (cfg.scale || 1) };
}

function buildHair(g, style, hs, mats, lod, color) {
  const M = mats.hair;
  const add = (m) => g.add(m);
  const cap = () => shape(lod ? SPH_LO : SPH, hs * 1.1, hs * 1.14, hs * 1.1, M, 0, hs * 0.56, -hs * 0.04);
  const fringe = (n = 5, len = 0.5, spread = 1.0) => {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const x = (t - 0.5) * hs * spread;
      const l = len * hs * (0.75 + Math.sin(t * Math.PI) * 0.55);
      const s = shape(CONE_LO, hs * 0.2, l, hs * 0.14, M, x, hs * 0.72 - l * 0.4, hs * 0.42);
      s.rotation.x = Math.PI + 0.28;
      s.rotation.z = (t - 0.5) * 0.5;
      add(s);
    }
  };
  switch (style) {
    case 'bald':
      break;
    case 'spiky':
      add(cap());
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const sp = shape(CONE_LO, hs * 0.19, hs * (0.5 + (i % 3) * 0.24), hs * 0.19, M,
          Math.cos(a) * hs * 0.4, hs * 1.02, Math.sin(a) * hs * 0.38 - hs * 0.05);
        sp.rotation.z = -Math.cos(a) * 0.7;
        sp.rotation.x = Math.sin(a) * 0.7;
        add(sp);
      }
      fringe(5, .5, 1.05);
      break;
    case 'wild':
      add(cap());
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const sp = shape(CONE_LO, hs * 0.2, hs * (0.7 + Math.random() * 0.6), hs * 0.2, M,
          Math.cos(a) * hs * 0.5, hs * (0.7 + Math.random() * 0.5), Math.sin(a) * hs * 0.48 - hs * 0.1);
        sp.rotation.z = -Math.cos(a) * 1.1;
        sp.rotation.x = Math.sin(a) * 1.1;
        add(sp);
      }
      fringe(6, .55, 1.15);
      break;
    case 'long':
      add(cap());
      fringe(6, .46, 1.05);
      for (const s of [-1, 1]) {
        const side = box(hs * 0.26, hs * 1.5, hs * 0.3, M, s * hs * 0.56, hs * 0.1, -hs * 0.06);
        side.rotation.z = s * 0.06;
        add(side);
      }
      add(box(hs * 1.0, hs * 1.7, hs * 0.3, M, 0, hs * 0.0, -hs * 0.42));
      break;
    case 'braids':
      add(cap());
      fringe(6, .44, 1.0);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const seg = shape(SPH_LO, hs * 0.2, hs * 0.2, hs * 0.2, M, s * hs * 0.52, hs * 0.35 - i * hs * 0.3, -hs * 0.14);
          add(seg);
        }
        add(shape(CONE_LO, hs * 0.14, hs * 0.3, hs * 0.14, mats.accent, s * hs * 0.52, hs * 0.35 - 5 * hs * 0.3, -hs * 0.14));
      }
      break;
    case 'ponytail':
      add(cap());
      fringe(5, .46, 1.0);
      const tie = shape(TOR, hs * 0.3, hs * 0.3, hs * 0.3, mats.accent, 0, hs * 0.9, -hs * 0.42);
      tie.rotation.x = 1.2;
      add(tie);
      for (let i = 0; i < 5; i++) {
        const seg = shape(SPH_LO, hs * (0.32 - i * 0.04), hs * 0.36, hs * (0.32 - i * 0.04), M, 0, hs * 0.75 - i * hs * 0.32, -hs * (0.5 + i * 0.12));
        add(seg);
      }
      break;
    case 'bun':
      add(cap());
      fringe(5, .42, 1.0);
      add(shape(SPH_LO, hs * 0.5, hs * 0.5, hs * 0.5, M, 0, hs * 1.1, -hs * 0.3));
      add(shape(TOR, hs * 0.36, hs * 0.36, hs * 0.36, mats.accent, 0, hs * 1.1, -hs * 0.3));
      break;
    case 'topknot':
      add(cap());
      fringe(5, .4, .95);
      add(shape(CYL_LO, hs * 0.2, hs * 0.4, hs * 0.2, M, 0, hs * 1.1, -hs * 0.12));
      add(shape(SPH_LO, hs * 0.24, hs * 0.36, hs * 0.24, M, 0, hs * 1.34, -hs * 0.14));
      break;
    case 'mohawk':
      for (let i = 0; i < 7; i++) {
        const s = shape(CONE_LO, hs * 0.16, hs * (0.5 + Math.sin(i * 0.7) * 0.2), hs * 0.3, M, 0, hs * 1.0, hs * 0.4 - i * hs * 0.14);
        s.rotation.x = -0.2 + i * 0.05;
        add(s);
      }
      fringe(3, .34, .5);
      break;
    case 'hood':
      add(shape(lod ? SPH_LO : SPH, hs * 1.3, hs * 1.34, hs * 1.3, mats.secondary, 0, hs * 0.56, -hs * 0.1));
      add(box(hs * 1.1, hs * 0.5, hs * 0.3, mats.secondary, 0, hs * 0.95, hs * 0.3));
      break;
    case 'crest':
      add(cap());
      for (let i = 0; i < 6; i++) {
        const s = shape(CONE_LO, hs * 0.2, hs * (0.6 + i * 0.1), hs * 0.34, M, 0, hs * (0.95 + i * 0.06), hs * 0.34 - i * hs * 0.16);
        s.rotation.x = -0.5;
        add(s);
      }
      fringe(5, .5, 1.0);
      break;
    case 'crown': default:
      add(cap());
      fringe(6, .46, 1.05);
      for (const s of [-1, 1]) {
        const side = box(hs * 0.2, hs * 1.1, hs * 0.26, M, s * hs * 0.54, hs * 0.35, -hs * 0.04);
        add(side);
      }
      add(box(hs * 0.9, hs * 0.3, hs * 0.9, M, 0, hs * 0.92, -hs * 0.04));
      break;
  }
}

// ============================================================
// simple non-humanoid creature builder (imps, beasts, golems)
// ============================================================
export function buildCreature(cfg) {
  const c = cfg || {};
  const scale = c.scale || 1;
  const c1 = c.color1 || '#884422';
  const c2 = c.color2 || '#221108';
  const glow = c.glow || c1;
  const bodyStyle = c.body || 'wolf';

  const m1 = mat(c1, { rough: 0.7, metal: 0.12 });
  const m2 = mat(c2, { rough: 0.75, metal: 0.25 });
  const mg = mat(glow, { emissive: glow, emissiveIntensity: 1.5, rough: 0.4 });
  const md = mat('#14141c', { rough: 0.6, metal: 0.3 });

  const root = new THREE.Group();
  const parts = { root };

  const heavy = ['golem', 'statue', 'treant', 'brute'].includes(bodyStyle);
  const flyer = ['bird', 'bat', 'wraith', 'phantom', 'spirit', 'ray'].includes(bodyStyle);
  const serp = ['serpent', 'drake', 'lizard', 'scorpion'].includes(bodyStyle);
  const blob = ['slime', 'jelly', 'elemental'].includes(bodyStyle);

  const body = new THREE.Group();
  body.position.y = heavy ? 1.15 : flyer ? 1.5 : 0.95;
  root.add(body);
  parts.body = body;

  if (blob) {
    const b = shape(SPH, 1.5, 1.3, 1.5, m1, 0, 0, 0);
    b.material = m1;
    body.add(b);
    body.add(shape(SPH, 0.9, 0.8, 0.9, mg, 0, 0.1, 0));
    for (const s of [-1, 1]) {
      const e = shape(SPH_LO, 0.3, 0.34, 0.3, md, s * 0.4, 0.3, 0.68);
      body.add(e);
    }
  } else if (serp) {
    const segs = 7;
    for (let i = 0; i < segs; i++) {
      const r = 0.55 * (1 - i / (segs + 3));
      const seg = shape(SPH_LO, r * 2, r * 1.8, r * 2, i % 2 ? m1 : m2, 0, -i * 0.05, -i * 0.55);
      body.add(seg);
    }
    const head = new THREE.Group();
    head.position.set(0, 0.1, 0.5);
    body.add(head);
    parts.head = head;
    head.add(shape(SPH, 1.0, 0.9, 1.2, m1, 0, 0, 0));
    head.add(box(0.7, 0.3, 0.6, m2, 0, -0.2, 0.5));
    for (const s of [-1, 1]) head.add(shape(SPH_LO, 0.2, 0.2, 0.2, mg, s * 0.32, 0.2, 0.5));
    if (c.horns) for (const s of [-1, 1]) { const h = shape(CONE_LO, 0.14, 0.5, 0.14, md, s * 0.3, 0.5, -0.1); h.rotation.z = -s * 0.5; head.add(h); }
  } else {
    // torso
    const tw = heavy ? 1.5 : flyer ? 1.0 : 1.15;
    const th = heavy ? 1.5 : flyer ? 0.9 : 1.1;
    const torso = shape(lodCapsule(), tw, th, tw * 0.8, m1, 0, 0, 0);
    body.add(torso);
    parts.torso = torso;
    // chest glow
    body.add(shape(SPH_LO, 0.4, 0.4, 0.4, mg, 0, heavy ? 0.1 : 0.1, tw * 0.4));

    // head
    const head = new THREE.Group();
    head.position.set(0, th * 0.62, flyer ? 0.1 : 0.15);
    body.add(head);
    parts.head = head;
    const hw = heavy ? 0.85 : 0.72;
    head.add(shape(SPH, hw, hw * 0.95, hw * 1.05, m1, 0, 0, 0));
    // snout / face
    if (heavy) head.add(box(hw * 0.9, hw * 0.5, hw * 0.5, m2, 0, -0.1, hw * 0.5));
    else head.add(shape(SPH_LO, hw * 0.55, hw * 0.45, hw * 0.6, m2, 0, -0.14, hw * 0.44));
    for (const s of [-1, 1]) head.add(shape(SPH_LO, 0.17, 0.19, 0.17, mg, s * hw * 0.34, hw * 0.14, hw * 0.46));
    if (c.horns) for (const s of [-1, 1]) { const h = shape(CONE_LO, 0.15, 0.6, 0.15, md, s * hw * 0.42, hw * 0.6, -0.05); h.rotation.z = -s * 0.55; h.rotation.x = -0.25; head.add(h); }
    if (c.wings) {
      const wings = new THREE.Group();
      wings.position.set(0, th * 0.3, -tw * 0.4);
      body.add(wings);
      parts.wings = wings;
      for (const s of [-1, 1]) {
        const w = new THREE.Group();
        w.userData.side = s;
        wings.add(w);
        for (let i = 0; i < 4; i++) {
          const f = box(0.8 - i * 0.12, 0.06, 0.26, m2, s * (0.5 + i * 0.3), 0.15 - i * 0.14, -i * 0.05);
          f.rotation.z = s * (0.32 + i * 0.1);
          w.add(f);
        }
        const mem = shape(PLANE, 1.6, 0.9, 1, m1, s * 1.05, -0.1, -0.06);
        mem.material = m1;
        mem.rotation.z = s * 0.28;
        w.add(mem);
      }
    }

    // limbs
    const mk = (side, isLeg) => {
      const g = new THREE.Group();
      g.position.set(side * (heavy ? 0.7 : 0.5), isLeg ? -th * 0.5 : th * 0.34, 0);
      body.add(g);
      const len = isLeg ? (heavy ? 0.75 : 0.7) : (heavy ? 0.85 : 0.72);
      g.add(shape(lodCapsule(), heavy ? 0.32 : 0.24, len * 0.6, heavy ? 0.32 : 0.24, isLeg ? m2 : m1, 0, -len * 0.42, 0));
      const k = new THREE.Group();
      k.position.y = -len * 0.86;
      g.add(k);
      k.add(shape(lodCapsule(), heavy ? 0.28 : 0.19, len * 0.5, heavy ? 0.28 : 0.19, m2, 0, -len * 0.38, 0));
      if (isLeg) k.add(box(0.34, 0.16, 0.5, md, 0, -len * 0.7, 0.08));
      else k.add(shape(SPH_LO, 0.24, 0.24, 0.24, md, 0, -len * 0.72, 0));
      return { g, k };
    };
    parts.legL = mk(-1, true).g; parts.legR = mk(1, true).g;
    parts.armL = mk(-1, false).g; parts.armR = mk(1, false).g;
    parts.kneeL = null;

    // tail
    if (c.tail) {
      const tail = new THREE.Group();
      tail.position.set(0, -th * 0.1, -tw * 0.55);
      body.add(tail);
      for (let i = 0; i < 5; i++) tail.add(shape(SPH_LO, 0.3 - i * 0.045, 0.3 - i * 0.045, 0.3 - i * 0.045, i % 2 ? m1 : m2, 0, i * 0.06, -i * 0.34));
      parts.tail = tail;
    }
    if (c.wings) parts.wings.rotation.y = 0;
  }

  // weapon for humanoid-ish enemies
  if (c.weapon && c.weapon !== 'none' && !blob) {
    const w = buildWeapon(c.weapon === 'fist' || c.weapon === 'claw' ? 'claws' : c.weapon, { trim: m2, accent: mg, secondary: m1, primary: m1 }, c.weaponScale || 1);
    w.position.set(0, -0.1, 0.05);
    w.rotation.set(-Math.PI * 0.5, 0, 0);
    if (parts.armR) parts.armR.add(new THREE.Group());
    if (parts.armR) {
      const hand = new THREE.Group();
      hand.position.y = -0.7;
      parts.armR.add(hand);
      hand.add(w);
      parts.handR = hand;
    }
  }

  root.scale.setScalar(scale);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.userData.parts = parts;
  return { group: root, parts, materials: { m1, m2, mg, md }, height: scale * 2 };
}

function lodCapsule() { return CAP_LO; }

// ---------- shared helpers used elsewhere ----------
export function disposeObject(obj) {
  const seen = new Set();
  obj.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); }
      if (o.material && !Array.isArray(o.material)) o.material.dispose?.();
    }
  });
}
