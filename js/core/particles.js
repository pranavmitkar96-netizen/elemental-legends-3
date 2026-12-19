// ============================================================
// particles.js — pooled additive particle field + mesh FX pools
//                (rings, shockwaves, slashes, beams, auras)
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp01, lerp, makeRng } from './util.js';

// ---------------- procedural sprite textures ----------------
function makeTexture(kind, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  if (kind === 'soft') {
    const grd = g.createRadialGradient(h, h, 0, h, h, h);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
  } else if (kind === 'spark') {
    const grd = g.createRadialGradient(h, h, 0, h, h, h);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.18, 'rgba(255,255,255,.85)');
    grd.addColorStop(0.5, 'rgba(255,255,255,.16)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, size / 32);
    g.beginPath(); g.moveTo(h, size * 0.08); g.lineTo(h, size * 0.92); g.stroke();
    g.beginPath(); g.moveTo(size * 0.08, h); g.lineTo(size * 0.92, h); g.stroke();
  } else if (kind === 'star') {
    g.translate(h, h);
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? h * 0.95 : h * 0.24;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.closePath(); g.fill();
    g.globalCompositeOperation = 'lighter';
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, h);
    grd.addColorStop(0, 'rgba(255,255,255,.9)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(-h, -h, size, size);
  } else if (kind === 'smoke') {
    for (let i = 0; i < 14; i++) {
      const x = h + (Math.random() - 0.5) * size * 0.5;
      const y = h + (Math.random() - 0.5) * size * 0.5;
      const r = size * (0.14 + Math.random() * 0.22);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,.30)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === 'rune') {
    g.translate(h, h);
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, size / 26);
    g.beginPath(); g.arc(0, 0, h * 0.72, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(0, 0, h * 0.5, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * h * 0.5, Math.sin(a) * h * 0.5);
      g.lineTo(Math.cos(a) * h * 0.72, Math.sin(a) * h * 0.72);
      g.stroke();
    }
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * h * 0.5, y = Math.sin(a) * h * 0.5;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.closePath(); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------- particle field ----------------
const PARTICLE_VS = /* glsl */ `
  attribute vec3 aColor;
  attribute vec3 aColor2;
  attribute vec3 aData;   // x: size, y: sizeEnd, z: alphaMul
  attribute float aT;     // normalized age 0..1
  attribute float aShape; // 0 soft, 1 spark, 2 star, 3 smoke, 4 rune
  uniform float uScale;
  varying vec3 vCol;
  varying float vT;
  varying float vA;
  varying float vShape;
  void main(){
    vT = aT; vShape = aShape;
    vCol = mix(aColor, aColor2, clamp(aT,0.0,1.0));
    float grow = mix(aData.y, aData.x, clamp(aT*1.6,0.0,1.0));
    float fade = min(1.0, aT*10.0) * pow(1.0-aT, 1.25);
    vA = fade * aData.z;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(1.0, grow * uScale / max(0.15, -mv.z));
    gl_Position = projectionMatrix * mv;
  }`;
const PARTICLE_FS = /* glsl */ `
  uniform sampler2D uTex0;
  uniform sampler2D uTex1;
  uniform sampler2D uTex2;
  uniform sampler2D uTex3;
  uniform sampler2D uTex4;
  varying vec3 vCol;
  varying float vT;
  varying float vA;
  varying float vShape;
  void main(){
    vec2 uv = gl_PointCoord;
    vec4 s;
    if (vShape < 0.5) s = texture2D(uTex0, uv);
    else if (vShape < 1.5) s = texture2D(uTex1, uv);
    else if (vShape < 2.5) s = texture2D(uTex2, uv);
    else if (vShape < 3.5) s = texture2D(uTex3, uv);
    else s = texture2D(uTex4, uv);
    float a = s.a * vA;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vCol * s.rgb * (1.0 + vT*0.0), a);
  }`;

export class ParticleField {
  constructor(scene, capacity = 5000) {
    this.cap = capacity;
    this.count = 0;
    this.rng = makeRng(99);

    // CPU state
    this.px = new Float32Array(capacity);
    this.py = new Float32Array(capacity);
    this.pz = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.sizeEnd = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.col = new Float32Array(capacity * 3);
    this.col2 = new Float32Array(capacity * 3);
    this.shape = new Float32Array(capacity);
    this.swirl = new Float32Array(capacity);

    const geo = new THREE.BufferGeometry();
    this.aPos = new Float32Array(capacity * 3);
    this.aCol = new Float32Array(capacity * 3);
    this.aCol2 = new Float32Array(capacity * 3);
    this.aData = new Float32Array(capacity * 3);
    this.aT = new Float32Array(capacity);
    this.aShape = new Float32Array(capacity);
    geo.setAttribute('position', new THREE.BufferAttribute(this.aPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.aCol, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor2', new THREE.BufferAttribute(this.aCol2, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aData', new THREE.BufferAttribute(this.aData, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aT', new THREE.BufferAttribute(this.aT, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aShape', new THREE.BufferAttribute(this.aShape, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VS,
      fragmentShader: PARTICLE_FS,
      uniforms: {
        uTex0: { value: makeTexture('soft') },
        uTex1: { value: makeTexture('spark') },
        uTex2: { value: makeTexture('star') },
        uTex3: { value: makeTexture('smoke') },
        uTex4: { value: makeTexture('rune') },
        uScale: { value: 400 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 12;
    scene.add(this.points);
    this.geo = geo;
    this.scene = scene;
  }

  spawn(o) {
    if (this.count >= this.cap) return -1;
    const i = this.count++;
    this.px[i] = o.x; this.py[i] = o.y; this.pz[i] = o.z;
    this.vx[i] = o.vx || 0; this.vy[i] = o.vy || 0; this.vz[i] = o.vz || 0;
    this.age[i] = 0;
    this.life[i] = o.life || 0.6;
    this.size[i] = o.size || 0.5;
    this.sizeEnd[i] = o.sizeEnd != null ? o.sizeEnd : (o.size || 0.5) * 0.2;
    this.drag[i] = o.drag != null ? o.drag : 1.6;
    this.grav[i] = o.grav != null ? o.grav : 0;
    this.alpha[i] = o.alpha != null ? o.alpha : 1;
    this.swirl[i] = o.swirl || 0;
    this.shape[i] = o.shape || 0;
    const c = o.color, c2 = o.color2 || o.color;
    this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
    this.col2[i * 3] = c2[0]; this.col2[i * 3 + 1] = c2[1]; this.col2[i * 3 + 2] = c2[2];
    return i;
  }

  _swapKill(i) {
    const j = --this.count;
    if (i !== j) {
      this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pz[i] = this.pz[j];
      this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
      this.age[i] = this.age[j]; this.life[i] = this.life[j];
      this.size[i] = this.size[j]; this.sizeEnd[i] = this.sizeEnd[j];
      this.drag[i] = this.drag[j]; this.grav[i] = this.grav[j];
      this.alpha[i] = this.alpha[j]; this.swirl[i] = this.swirl[j]; this.shape[i] = this.shape[j];
      for (let k = 0; k < 3; k++) {
        this.col[i * 3 + k] = this.col[j * 3 + k];
        this.col2[i * 3 + k] = this.col2[j * 3 + k];
      }
    }
  }

  update(dt) {
    const n = this.count;
    for (let i = 0; i < n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this._swapKill(i); i--; continue; }
      const d = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= d; this.vz[i] *= d;
      this.vy[i] = this.vy[i] * d + this.grav[i] * dt;
      if (this.swirl[i] !== 0) {
        const s = this.swirl[i] * dt;
        const x = this.vx[i], z = this.vz[i];
        this.vx[i] = x * Math.cos(s) - z * Math.sin(s);
        this.vz[i] = x * Math.sin(s) + z * Math.cos(s);
      }
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
    }
    // upload
    const c = this.count;
    for (let i = 0; i < c; i++) {
      this.aPos[i * 3] = this.px[i]; this.aPos[i * 3 + 1] = this.py[i]; this.aPos[i * 3 + 2] = this.pz[i];
      this.aCol[i * 3] = this.col[i * 3]; this.aCol[i * 3 + 1] = this.col[i * 3 + 1]; this.aCol[i * 3 + 2] = this.col[i * 3 + 2];
      this.aCol2[i * 3] = this.col2[i * 3]; this.aCol2[i * 3 + 1] = this.col2[i * 3 + 1]; this.aCol2[i * 3 + 2] = this.col2[i * 3 + 2];
      this.aData[i * 3] = this.size[i]; this.aData[i * 3 + 1] = this.sizeEnd[i]; this.aData[i * 3 + 2] = this.alpha[i];
      this.aT[i] = this.age[i] / this.life[i];
      this.aShape[i] = this.shape[i];
    }
    this.geo.setDrawRange(0, c);
    for (const k of ['position', 'aColor', 'aColor2', 'aData', 'aT', 'aShape']) this.geo.attributes[k].needsUpdate = true;
  }
  clear() { this.count = 0; this.geo.setDrawRange(0, 0); }
}

// ---------------- mesh FX pools ----------------
class MeshPool {
  constructor(scene, factory, size = 24) {
    this.scene = scene;
    this.items = [];
    this.free = [];
    for (let i = 0; i < size; i++) {
      const o = factory();
      o.visible = false;
      o.userData.__t = -1;
      o.userData.__dur = 0;
      o.userData.__active = false;
      scene.add(o);
      this.items.push(o);
      this.free.push(o);
    }
  }
  get() {
    const o = this.free.pop() || this.items[Math.floor(Math.random() * this.items.length)];
    o.userData.__active = true;
    o.userData.__t = 0;
    o.visible = true;
    return o;
  }
  release(o) {
    if (!o) return;
    o.userData.__active = false;
    o.visible = false;
    if (this.free.indexOf(o) < 0) this.free.push(o);
  }
  each(fn) {
    for (const o of this.items) if (o.userData.__active) fn(o);
  }
}

function additiveMat(color, opacity = 1, map = null) {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, map, toneMapped: false,
  });
}

export class Vfx {
  constructor(scene, qualityMul = 1) {
    this.scene = scene;
    this.rng = makeRng(2024);
    this.qualityMul = qualityMul;
    const cap = Math.round(6000 * qualityMul);
    this.field = new ParticleField(scene, Math.max(1500, cap));
    this.time = 0;
    this._tmpC = new THREE.Color();

    // --- pools ---
    this.rings = new MeshPool(scene, () => {
      const g = new THREE.RingGeometry(0.55, 1, 48);
      const m = additiveMat(0xffffff, 1);
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 11;
      return mesh;
    }, 20);

    this.spheres = new MeshPool(scene, () => {
      const g = new THREE.SphereGeometry(1, 20, 14);
      const m = additiveMat(0xffffff, 0.5);
      m.depthWrite = false;
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 11;
      return mesh;
    }, 16);

    this.arcs = new MeshPool(scene, () => {
      const g = new THREE.RingGeometry(0.6, 1.0, 28, 1, -0.9, 1.8);
      const m = additiveMat(0xffffff, 1);
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 12;
      return mesh;
    }, 24);

    this.beams = new MeshPool(scene, () => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
      g.translate(0, 0.5, 0);
      const m = additiveMat(0xffffff, 1);
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 12;
      return mesh;
    }, 14);

    this.quads = new MeshPool(scene, () => {
      const g = new THREE.PlaneGeometry(1, 1);
      const m = additiveMat(0xffffff, 1);
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 11;
      return mesh;
    }, 24);

    this.decals = new MeshPool(scene, () => {
      const g = new THREE.CircleGeometry(1, 40);
      const m = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 6;
      return mesh;
    }, 18);
  }

  setQuality(mul) {
    this.qualityMul = mul;
  }

  // ------------------------------------------------------
  //  emitters
  // ------------------------------------------------------
  burst(pos, opt = {}) {
    const n = Math.max(1, Math.round((opt.count || 20) * this.qualityMul));
    const col = opt.color || [1, 0.6, 0.2];
    const col2 = opt.color2 || col;
    const spd = opt.speed || 5;
    const shape = opt.shape || 0;
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const e = opt.sphere ? Math.acos(this.rng.range(-1, 1)) : this.rng.range(-0.55, 1.1);
      const s = spd * this.rng.range(0.35, 1.15);
      const ce = Math.cos(e);
      this.field.spawn({
        x: pos.x, y: pos.y, z: pos.z,
        vx: Math.cos(a) * ce * s + (opt.vx || 0),
        vy: Math.sin(e) * s + (opt.vy || 0),
        vz: Math.sin(a) * ce * s + (opt.vz || 0),
        life: this.rng.range((opt.life || 0.6) * 0.6, (opt.life || 0.6) * 1.3),
        size: this.rng.range((opt.size || 0.5) * 0.6, opt.size || 0.5),
        sizeEnd: opt.sizeEnd != null ? opt.sizeEnd : 0.04,
        drag: opt.drag != null ? opt.drag : 2.4,
        grav: opt.grav || 0,
        alpha: opt.alpha != null ? opt.alpha : 1,
        color: col, color2: col2, shape,
        swirl: opt.swirl || 0,
      });
    }
  }

  /** continuous emitter helper — call each frame */
  stream(pos, opt = {}) {
    const n = Math.max(0, Math.round((opt.count || 1) * this.qualityMul * (opt.dt || 0.016) * 60));
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const s = (opt.speed || 2) * this.rng.range(0.3, 1);
      this.field.spawn({
        x: pos.x + this.rng.range(-0.2, 0.2),
        y: pos.y + this.rng.range(-0.1, 0.1),
        z: pos.z + this.rng.range(-0.2, 0.2),
        vx: Math.cos(a) * s + (opt.vx || 0),
        vy: (opt.vy || 0) + this.rng.range(-0.4, 0.9),
        vz: Math.sin(a) * s + (opt.vz || 0),
        life: opt.life || 0.7,
        size: this.rng.range((opt.size || 0.4) * 0.5, opt.size || 0.4),
        sizeEnd: 0.02,
        drag: opt.drag != null ? opt.drag : 1.4,
        grav: opt.grav || 0,
        alpha: opt.alpha != null ? opt.alpha : 1,
        color: opt.color || [1, 0.6, 0.2],
        color2: opt.color2 || opt.color || [1, 0.6, 0.2],
        shape: opt.shape || 0,
        swirl: opt.swirl || 0,
      });
    }
  }

  ring(pos, opt = {}) {
    const m = this.rings.get();
    m.position.copy(pos);
    if (opt.normal) m.quaternion.copy(opt.normal);
    else m.rotation.set(-Math.PI / 2 + (opt.tilt || 0), 0, opt.spin || 0);
    m.material.color.set(opt.color || 0xffffff);
    m.material.opacity = opt.opacity != null ? opt.opacity : 1;
    m.material.blending = THREE.AdditiveBlending;
    m.scale.setScalar(opt.start || 0.5);
    m.userData.__dur = opt.dur || 0.5;
    m.userData.__t = 0;
    m.userData.__kind = 'ring';
    m.userData.__end = opt.end || 6;
    m.userData.__fadeIn = opt.fadeIn || 0;
    m.userData.__spin = opt.spinSpeed || 0;
    m.userData.__flat = opt.flat !== false;
    return m;
  }

  shockwave(pos, color, radius = 6, dur = 0.55) {
    const m = this.ring(pos, { color, end: radius, dur, opacity: 1, start: 0.4 });
    m.userData.__kind = 'shock';
    return m;
  }

  sphere(pos, opt = {}) {
    const m = this.spheres.get();
    m.position.copy(pos);
    m.material.color.set(opt.color || 0xffffff);
    m.material.opacity = opt.opacity != null ? opt.opacity : 0.5;
    m.scale.setScalar(opt.start || 0.3);
    m.userData.__dur = opt.dur || 0.4;
    m.userData.__t = 0;
    m.userData.__kind = 'sphere';
    m.userData.__end = opt.end || 3;
    m.userData.__baseOpacity = opt.opacity != null ? opt.opacity : 0.5;
    return m;
  }

  slash(pos, yaw, opt = {}) {
    const m = this.arcs.get();
    m.position.copy(pos);
    m.rotation.set(0, yaw, opt.roll || 0);
    if (opt.tiltX != null) m.rotation.x = opt.tiltX;
    m.material.color.set(opt.color || 0xffffff);
    m.material.opacity = opt.opacity != null ? opt.opacity : 1;
    const s = opt.size || 1.6;
    m.scale.setScalar(s);
    m.userData.__dur = opt.dur || 0.22;
    m.userData.__t = 0;
    m.userData.__kind = 'slash';
    m.userData.__start = s;
    m.userData.__end = s * (opt.grow || 1.35);
    return m;
  }

  beam(from, to, opt = {}) {
    const m = this.beams.get();
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz) || 0.001;
    m.position.copy(from);
    m.scale.set(opt.radius || 0.3, len, opt.radius || 0.3);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    m.material.color.set(opt.color || 0xffffff);
    m.material.opacity = opt.opacity != null ? opt.opacity : 1;
    m.userData.__dur = opt.dur || 0.35;
    m.userData.__t = 0;
    m.userData.__kind = 'beam';
    m.userData.__baseOpacity = opt.opacity != null ? opt.opacity : 1;
    return m;
  }

  groundMark(pos, color, radius = 4, dur = 1.2, opt = {}) {
    const m = this.decals.get();
    m.position.set(pos.x, (opt.y != null ? opt.y : pos.y) + 0.06, pos.z);
    m.material.color.set(color);
    m.material.opacity = opt.opacity != null ? opt.opacity : 0.55;
    m.scale.setScalar(opt.start || radius * 0.2);
    m.userData.__dur = dur;
    m.userData.__t = 0;
    m.userData.__kind = 'decal';
    m.userData.__end = radius;
    m.userData.__spin = opt.spin || 0;
    return m;
  }

  quad(pos, opt = {}) {
    const m = this.quads.get();
    m.position.copy(pos);
    if (opt.lookAt) m.lookAt(opt.lookAt);
    else m.rotation.set(opt.rx || 0, opt.ry || 0, opt.rz || 0);
    m.material.color.set(opt.color || 0xffffff);
    m.material.opacity = opt.opacity != null ? opt.opacity : 1;
    if (opt.map) { m.material.map = opt.map; m.material.needsUpdate = true; }
    m.scale.set(opt.w || 1, opt.h || 1, 1);
    m.userData.__dur = opt.dur || 0.6;
    m.userData.__t = 0;
    m.userData.__kind = 'quad';
    m.userData.__endScale = opt.endScale || 1;
    m.userData.__fade = opt.fade !== false;
    return m;
  }

  // ---- composite effects ----
  impact(pos, colorHex, opt = {}) {
    const col = this._rgb(colorHex);
    const col2 = this._rgb(opt.color2 || colorHex, 0.25);
    this.burst(pos, {
      count: opt.count || 18, color: col, color2: col2,
      speed: opt.speed || 6, life: opt.life || 0.45, size: opt.size || 0.42, shape: opt.shape || 1,
    });
    this.ring(pos, { color: colorHex, end: opt.radius || 2.4, dur: 0.35, start: 0.3 });
    this.sphere(pos, { color: colorHex, end: (opt.radius || 2.4) * 0.5, dur: 0.25, opacity: 0.55 });
  }

  explosion(pos, colorHex, radius = 6, opt = {}) {
    const col = this._rgb(colorHex);
    const col2 = this._rgb(opt.color2 || '#ffffff', 0.4);
    this.burst(pos, { count: 46, color: col, color2: col2, speed: radius * 1.6, life: 0.85, size: radius * 0.28, shape: 0, grav: -3, drag: 2.2 });
    this.burst(pos, { count: 26, color: col, color2: col, speed: radius * 0.7, life: 1.2, size: radius * 0.5, shape: 3, drag: 1.1, alpha: 0.55 });
    this.ring(pos, { color: colorHex, end: radius, dur: 0.5, start: 0.5 });
    this.ring(pos, { color: 0xffffff, end: radius * 0.7, dur: 0.32, start: 0.2, opacity: 0.85 });
    this.sphere(pos, { color: colorHex, end: radius * 0.55, dur: 0.32, opacity: 0.7 });
  }

  trail(pos, colorHex, size = 0.3, life = 0.4) {
    this.burst(pos, { count: 3, color: this._rgb(colorHex), speed: 0.6, life, size, shape: 0, drag: 4, alpha: 0.85 });
  }

  _rgb(hex, mul = 1) {
    if (Array.isArray(hex)) return [hex[0] * mul, hex[1] * mul, hex[2] * mul];
    this._tmpC.set(hex);
    return [this._tmpC.r * mul, this._tmpC.g * mul, this._tmpC.b * mul];
  }

  update(dt) {
    this.time += dt;
    this.field.update(dt);
    const step = (o) => {
      const u = o.userData;
      u.__t += dt;
      const t = clamp01(u.__t / u.__dur);
      switch (u.__kind) {
        case 'ring':
        case 'shock': {
          const e = 1 - Math.pow(1 - t, 3);
          o.scale.setScalar(lerp(u.__end * 0.05, u.__end, e));
          o.material.opacity = (u.__fadeIn > 0 ? Math.min(1, u.__t / u.__fadeIn) : 1) * (1 - t) * (u.__kind === 'shock' ? 1 : 1);
          if (u.__spin) o.rotation.z += u.__spin * dt;
          break;
        }
        case 'sphere': {
          const e = 1 - Math.pow(1 - t, 2.4);
          o.scale.setScalar(lerp(0.05, u.__end, e));
          const base = u.__baseOpacity != null ? u.__baseOpacity : 0.5;
          o.material.opacity = base * Math.min(1, t * 6) * Math.pow(1 - t, 1.3);
          break;
        }
        case 'slash': {
          const e = 1 - Math.pow(1 - t, 2);
          o.scale.setScalar(lerp(u.__start, u.__end, e));
          o.material.opacity = Math.pow(1 - t, 1.4);
          break;
        }
        case 'beam': {
          o.material.opacity = u.__baseOpacity * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
          break;
        }
        case 'decal': {
          const e = 1 - Math.pow(1 - t, 2);
          o.scale.setScalar(lerp(u.__end * 0.25, u.__end, e));
          o.material.opacity = (1 - t * t) * 0.65;
          if (u.__spin) o.rotation.z += u.__spin * dt;
          break;
        }
        case 'quad': {
          const e = 1 - Math.pow(1 - t, 2);
          o.scale.multiplyScalar(1 + (u.__endScale - 1) * (e - (o.userData.__lastE || 0)));
          o.userData.__lastE = e;
          if (u.__fade) o.material.opacity = Math.pow(1 - t, 1.3);
          break;
        }
      }
      if (t >= 1) this._releaseByKind(o);
    };
    for (const p of [this.rings, this.spheres, this.arcs, this.beams, this.quads, this.decals]) p.each(step);
  }

  _releaseByKind(o) {
    o.userData.__lastE = 0;
    if (o.material.map) { o.material.map = null; o.material.needsUpdate = true; }
    if (o === undefined) return;
    for (const p of [this.rings, this.spheres, this.arcs, this.beams, this.quads, this.decals]) {
      if (p.items.indexOf(o) >= 0) { p.release(o); return; }
    }
  }

  clear() {
    this.field.clear();
    for (const p of [this.rings, this.spheres, this.arcs, this.beams, this.quads, this.decals]) {
      for (const o of p.items) if (o.userData.__active) p.release(o);
    }
  }
}
