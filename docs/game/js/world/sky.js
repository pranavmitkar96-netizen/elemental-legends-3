// ============================================================
// sky.js — gradient sky dome, sun/moon, stars, clouds,
//          volumetric-ish god rays and per-kingdom weather
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { makeRng, clamp, lerp, TAU } from '../core/util.js';

function softTex(size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Sky {
  constructor(ctx, kingdom) {
    this.ctx = ctx;
    this.k = kingdom;
    this.rng = makeRng(31);
    this.group = new THREE.Group();
    this.time = 0;
    this.dayPhase = 0.28;

    const pal = kingdom.palette;
    const day = kingdom.dayCycle || { sunColor: '#fff2d8', sunIntensity: 1.2, ambient: '#9fb6d8', ambientIntensity: 0.5, starDensity: 0.2 };

    // ---------- sky dome ----------
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(pal.skyTop) },
        uHorizon: { value: new THREE.Color(pal.skyHorizon) },
        uSunColor: { value: new THREE.Color(day.sunColor) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
        uTime: { value: 0 },
        uStars: { value: day.starDensity },
        uNight: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uHorizon, uSunColor, uSunDir;
        uniform float uTime, uStars, uNight;
        varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y*0.5+0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(clamp(d.y,0.0,1.0), 0.55));
          // sun glow
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sd, 90.0) * 2.4;
          col += uSunColor * pow(sd, 8.0) * 0.35;
          // horizon haze
          col += uHorizon * (1.0 - abs(d.y)) * 0.16;
          // stars
          if (uStars > 0.01 && d.y > -0.05) {
            vec3 g = floor(d * 190.0);
            float s = hash(g);
            if (s > 1.0 - uStars*0.06) {
              float tw = 0.6 + 0.4*sin(uTime*2.4 + s*90.0);
              col += vec3(1.0,0.96,0.9) * pow((s - (1.0-uStars*0.06))/(uStars*0.06), 3.0) * tw * (0.5+uNight);
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), this.skyMat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.group.add(this.dome);

    // ---------- sun / moon disc ----------
    const sunTex = softTex(128);
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sunTex, color: new THREE.Color(day.sunColor), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.95,
    }));
    this.sunSprite.scale.setScalar(120);
    this.sunSprite.renderOrder = -9;
    this.group.add(this.sunSprite);

    this.moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sunTex, color: new THREE.Color('#cfe0ff'), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0,
    }));
    this.moonSprite.scale.setScalar(64);
    this.moonSprite.renderOrder = -9;
    this.group.add(this.moonSprite);

    // ---------- stars (world-space points, extra density) ----------
    const starCount = Math.round(900 * clamp(day.starDensity + 0.25, 0.2, 1.4));
    const sg = new THREE.BufferGeometry();
    const sp = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = this.rng.range(0, TAU), v = this.rng.range(0.05, 1);
      const r = 860;
      const th = Math.acos(v);
      sp[i * 3] = r * Math.sin(th) * Math.cos(u);
      sp[i * 3 + 1] = Math.abs(r * Math.cos(th)) * 0.9 + 30;
      sp[i * 3 + 2] = r * Math.sin(th) * Math.sin(u);
    }
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 3.4, sizeAttenuation: false, color: 0xffffff, transparent: true,
      opacity: clamp(day.starDensity, 0, 1), depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, map: softTex(32),
    });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -8;
    this.group.add(this.stars);

    // ---------- clouds ----------
    const cloudCount = this.ctx.quality.vegDensity > 0.6 ? 26 : 14;
    const cloudTex = this._cloudTexture();
    this.clouds = new THREE.Group();
    for (let i = 0; i < cloudCount; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, depthWrite: false, fog: false,
        opacity: this.rng.range(0.18, 0.42), color: new THREE.Color(pal.skyHorizon).lerp(new THREE.Color('#ffffff'), 0.55),
      }));
      const a = this.rng.range(0, TAU), r = this.rng.range(120, 560);
      m.position.set(Math.cos(a) * r, this.rng.range(70, 190), Math.sin(a) * r);
      const s = this.rng.range(130, 340);
      m.scale.set(s, s * 0.42, 1);
      m.userData.speed = this.rng.range(1.4, 5.2);
      m.userData.baseOpacity = m.material.opacity;
      this.clouds.add(m);
    }
    this.clouds.renderOrder = -7;
    this.group.add(this.clouds);

    // ---------- weather ----------
    this.buildWeather(kingdom.weather);

    // ---------- god rays (cheap fake shafts) ----------
    if (this.ctx.quality.post) this.buildGodRays(day);
  }

  _cloudTexture() {
    const size = 128;
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const x = this.rng.range(size * 0.1, size * 0.9);
      const y = this.rng.range(size * 0.3, size * 0.75);
      const r = this.rng.range(size * 0.08, size * 0.24);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,.42)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  buildWeather(kind) {
    this.weatherKind = kind;
    const rng = this.rng;
    if (!kind || kind === 'clear') { this.weather = null; return; }

    const isRain = kind === 'rain' || kind === 'storm';
    const isSnow = kind === 'blizzard' || kind === 'snow';
    const count = this.ctx.quality.weather === 'full' ? (isRain ? 900 : 620) : (isRain ? 320 : 220);

    if (isRain) {
      const g = new THREE.BufferGeometry();
      const p = new Float32Array(count * 6);
      this.wData = [];
      for (let i = 0; i < count; i++) {
        const x = rng.range(-60, 60), y = rng.range(0, 55), z = rng.range(-60, 60);
        const len = rng.range(1.2, 2.6);
        p.set([x, y, z, x + 0.25, y - len, z + 0.1], i * 6);
        this.wData.push({ x, y, z, len, sp: rng.range(38, 62) });
      }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.weather = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
        color: new THREE.Color(this.k.palette.skyHorizon).lerp(new THREE.Color('#ffffff'), 0.7),
        transparent: true, opacity: kind === 'storm' ? 0.55 : 0.4, depthWrite: false,
      }));
      this.weather.userData.rain = true;
    } else {
      const g = new THREE.BufferGeometry();
      const p = new Float32Array(count * 3);
      this.wData = [];
      const col = kind === 'ashfall' || kind === 'emberGale' ? '#ff9a4a' : kind === 'pollen' ? '#d8ff9a' : '#ffffff';
      for (let i = 0; i < count; i++) {
        const x = rng.range(-55, 55), y = rng.range(0, 50), z = rng.range(-55, 55);
        p.set([x, y, z], i * 3);
        this.wData.push({ x, y, z, sp: rng.range(1.4, 5.5), ph: rng.range(0, TAU), sway: rng.range(0.4, 2.2) });
      }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.weather = new THREE.Points(g, new THREE.PointsMaterial({
        color: new THREE.Color(col), size: kind === 'ashfall' || kind === 'emberGale' ? 0.42 : 0.3,
        transparent: true, opacity: 0.85, depthWrite: false, map: softTex(32),
        blending: kind === 'ashfall' || kind === 'emberGale' ? THREE.AdditiveBlending : THREE.NormalBlending,
        sizeAttenuation: true,
      }));
      this.weather.userData.rain = false;
    }
    this.weather.frustumCulled = false;
    this.weather.renderOrder = 8;
    this.group.add(this.weather);
  }

  buildGodRays(day) {
    this.rays = new THREE.Group();
    const tex = softTex(64);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(60, 320),
        new THREE.MeshBasicMaterial({
          map: tex, transparent: true, opacity: 0.06, depthWrite: false,
          blending: THREE.AdditiveBlending, color: new THREE.Color(day.sunColor), side: THREE.DoubleSide, fog: false,
        })
      );
      m.rotation.z = this.rng.range(-0.4, 0.4);
      m.position.set(this.rng.range(-160, 160), 120, this.rng.range(-160, 160));
      m.userData.phase = this.rng.range(0, TAU);
      m.renderOrder = -6;
      this.rays.add(m);
    }
    this.group.add(this.rays);
  }

  setSunDirection(v) {
    this.sunDir = v.clone().normalize();
    this.skyMat.uniforms.uSunDir.value.copy(this.sunDir);
  }

  update(dt, camera) {
    this.time += dt;
    this.skyMat.uniforms.uTime.value = this.time;
    if (camera) {
      this.dome.position.copy(camera.position);
      this.sunSprite.position.copy(camera.position).addScaledVector(this.sunDir || new THREE.Vector3(0, 1, 0), 820);
      this.moonSprite.position.copy(camera.position).addScaledVector((this.sunDir || new THREE.Vector3(0, 1, 0)).clone().negate(), 800);
      this.stars.position.copy(camera.position);
      this.stars.rotation.y += dt * 0.004;
      if (this.weather) this.weather.position.set(camera.position.x, 0, camera.position.z);
    }
    // clouds drift
    for (const c of this.clouds.children) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 640) c.position.x = -640;
      c.material.opacity = c.userData.baseOpacity * (0.75 + 0.25 * Math.sin(this.time * 0.3 + c.position.z));
    }
    if (this.rays) for (const r of this.rays.children) {
      r.material.opacity = 0.05 + 0.035 * Math.sin(this.time * 0.5 + r.userData.phase);
      r.lookAt(camera.position.x, r.position.y, camera.position.z);
    }
    // weather
    if (this.weather) {
      const pos = this.weather.geometry.attributes.position;
      const arr = pos.array;
      const cam = camera.position;
      if (this.weather.userData.rain) {
        for (let i = 0; i < this.wData.length; i++) {
          const d = this.wData[i];
          d.y -= d.sp * dt;
          d.x += dt * 6;
          if (d.y < -4) { d.y = 55; d.x = cam.x + this.rng.range(-60, 60); d.z = cam.z + this.rng.range(-60, 60); }
          if (d.x < cam.x - 65) d.x = cam.x + 62;
          arr[i * 6] = d.x; arr[i * 6 + 1] = d.y; arr[i * 6 + 2] = d.z;
          arr[i * 6 + 3] = d.x + 0.3; arr[i * 6 + 4] = d.y - d.len; arr[i * 6 + 5] = d.z + 0.12;
        }
      } else {
        for (let i = 0; i < this.wData.length; i++) {
          const d = this.wData[i];
          d.y -= d.sp * dt;
          d.ph += dt * d.sway;
          d.x += Math.sin(d.ph) * dt * 2.2 + dt * 3;
          d.z += Math.cos(d.ph * 0.7) * dt * 1.6;
          if (d.y < -3) { d.y = 50; d.x = cam.x + this.rng.range(-55, 55); d.z = cam.z + this.rng.range(-55, 55); }
          if (d.x > cam.x + 58) d.x = cam.x - 56;
          if (d.x < cam.x - 58) d.x = cam.x + 56;
          if (d.z > cam.z + 58) d.z = cam.z - 56;
          if (d.z < cam.z - 58) d.z = cam.z + 56;
          arr[i * 3] = d.x; arr[i * 3 + 1] = d.y; arr[i * 3 + 2] = d.z;
        }
      }
      pos.needsUpdate = true;
    }
  }

  applyPreset(q) {
    if (this.rays) this.rays.visible = q.grade;
    if (this.weather) this.weather.visible = q.weather !== 'off';
  }
}
