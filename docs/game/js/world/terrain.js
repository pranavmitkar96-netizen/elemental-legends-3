// ============================================================
// terrain.js — analytic heightfield (visual mesh matches the
//              collision query exactly), vertex-coloured by
//              kingdom palette, plus the animated water plane.
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { fbm, ridge, clamp, lerp, makeRng, noise2, hexToInt, smoothstep } from '../core/util.js';

const WORLD_SIZE = 620;

export class Terrain {
  constructor(ctx, kingdom, opt = {}) {
    this.ctx = ctx;
    this.k = kingdom;
    this.t = kingdom.terrain || { amplitude: 24, roughness: 0.5, waterLevel: -6, plateaus: 0.3 };
    this.size = opt.size || WORLD_SIZE;
    this.flats = [];       // {x,z,r,h} areas forced flat (spawn, arenas, boss rings)
    this.seed = opt.seed || 1;
    this.rng = makeRng(this.seed);
    this.group = new THREE.Group();
    this._n = new THREE.Vector3();
  }

  addFlat(x, z, r, h) { this.flats.push({ x, z, r, h }); this._dirty = true; }

  /** analytic height — must match what the mesh was built from */
  heightAt(x, z) {
    const t = this.t;
    const s = 0.0075;
    const amp = t.amplitude;
    const rough = t.roughness;
    let h;
    if (rough > 0.75) {
      h = ridge(x * s * 1.6, z * s * 1.6, 4) * amp * 1.15 - amp * 0.45;
      h += fbm(x * s * 3.1, z * s * 3.1, 3) * amp * 0.32 * rough;
    } else if (rough > 0.45) {
      h = fbm(x * s * 1.35, z * s * 1.35, 5) * amp;
      h += ridge(x * s * 2.4, z * s * 2.4, 3) * amp * 0.3 * rough;
    } else {
      h = fbm(x * s, z * s, 4) * amp * 0.72;
      h += fbm(x * s * 4.2, z * s * 4.2, 2) * amp * 0.1;
    }
    // rolling meadows / plateaus
    const p = t.plateaus || 0;
    if (p > 0) {
      const band = fbm(x * 0.004 + 11, z * 0.004 - 7, 2);
      const step = Math.round(band * 3) / 3;
      h = lerp(h, h * 0.4 + step * amp * 0.9, p * 0.65);
    }
    // world border rises into an impassable ring
    const d = Math.hypot(x, z);
    const border = this.size * 0.44;
    if (d > border) h += Math.pow((d - border) / (this.size * 0.12), 2) * amp * 3.2;

    // forced flats
    for (const f of this.flats) {
      const fd = Math.hypot(x - f.x, z - f.z);
      if (fd < f.r) {
        const k = smoothstep(clamp(fd / f.r, 0, 1));
        h = lerp(f.h, h, k * k);
      }
    }
    return h;
  }

  normalAt(x, z, out) {
    const e = 0.6;
    const hL = this.heightAt(x - e, z), hR = this.heightAt(x + e, z);
    const hD = this.heightAt(x, z - e), hU = this.heightAt(x, z + e);
    const v = out || new THREE.Vector3();
    v.set(hL - hR, 2 * e, hD - hU).normalize();
    return v;
  }

  /** slope in radians (0 = flat) */
  slopeAt(x, z) {
    const n = this.normalAt(x, z, this._n);
    return Math.acos(clamp(n.y, -1, 1));
  }

  build() {
    const segs = this.ctx.quality.terrainSeg;
    const geo = new THREE.PlaneGeometry(this.size, this.size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const pal = this.k.palette;
    const cGround = new THREE.Color(pal.ground);
    const cRock = new THREE.Color(pal.rock);
    const cAccent = new THREE.Color(pal.accent);
    const cWater = new THREE.Color(pal.water);
    const cTmp = new THREE.Color();

    const wl = this.t.waterLevel;
    let minY = 1e9, maxY = -1e9;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = this.heightAt(x, z);
      pos.setY(i, h);
      minY = Math.min(minY, h); maxY = Math.max(maxY, h);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ny = nrm.getY(i);
      const slope = 1 - clamp(ny, 0, 1);
      const alt = clamp((y - minY) / Math.max(1, maxY - minY), 0, 1);

      cTmp.copy(cGround);
      // rocky on steep slopes
      cTmp.lerp(cRock, clamp(slope * 2.1, 0, 1));
      // high altitude lightening / snow
      cTmp.lerp(new THREE.Color('#ffffff'), clamp((alt - 0.72) * 2.4, 0, 0.75));
      // below waterline: darker & wetter
      if (y < wl) cTmp.lerp(cWater, clamp((wl - y) * 0.4, 0, 0.85));
      // accent patches (mineral/flower veins)
      const v = noise2(x * 0.05 + 3, z * 0.05 - 4);
      if (v > 0.42 && slope < 0.4) cTmp.lerp(cAccent, (v - 0.42) * 1.5);
      // subtle large-scale tonal variation
      const tone = fbm(x * 0.012 + 9, z * 0.012 + 4, 2);
      cTmp.offsetHSL(0, 0, tone * 0.07);

      colors[i * 3] = cTmp.r; colors[i * 3 + 1] = cTmp.g; colors[i * 3 + 2] = cTmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.03,
      dithering: true,
      flatShading: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.position.y = 0;
    this.group.add(this.mesh);

    // --- water ---
    if (this.k.hasWater) this.buildWater(wl);

    return this.group;
  }

  buildWater(level) {
    const size = this.size * 1.05;
    const segs = this.ctx.quality.waterDetail > 1 ? 48 : 24;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const c = new THREE.Color(this.k.palette.water);
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(c) },
        uDeep: { value: new THREE.Color(c).multiplyScalar(0.35) },
        uSun: { value: new THREE.Color('#ffffff') },
        uOpacity: { value: 0.86 },
        uDetail: { value: this.ctx.quality.waterDetail },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uDetail;
        varying vec3 vW; varying vec3 vN; varying float vFoam;
        void main(){
          vec3 p = position;
          float w = sin(p.x*0.09 + uTime*1.1) * 0.28 + cos(p.z*0.11 - uTime*0.9) * 0.24;
          if (uDetail > 0.5) w += sin((p.x+p.z)*0.24 + uTime*2.1) * 0.11;
          if (uDetail > 1.5) w += cos((p.x-p.z)*0.42 - uTime*3.0) * 0.05;
          p.y += w;
          vFoam = w;
          vec4 wp = modelMatrix * vec4(p,1.0);
          vW = wp.xyz;
          vN = normalize(vec3(-cos(p.x*0.09+uTime*1.1)*0.025, 1.0, sin(p.z*0.11-uTime*0.9)*0.026));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform vec3 uDeep; uniform vec3 uSun; uniform float uOpacity;
        varying vec3 vW; varying vec3 vN; varying float vFoam;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(dot(vN, V), 0.0), 2.2);
          vec3 col = mix(uDeep, uColor, 0.55 + fres*0.45);
          float spec = pow(max(dot(reflect(-normalize(vec3(0.5,0.8,0.3)), vN), V), 0.0), 60.0);
          col += uSun * spec * 1.4;
          col += uColor * max(vFoam, 0.0) * 0.5;
          gl_FragColor = vec4(col, uOpacity * (0.55 + fres*0.45));
        }`,
    });
    this.water = new THREE.Mesh(geo, this.waterMat);
    this.water.position.y = level;
    this.water.renderOrder = 4;
    this.group.add(this.water);
    this.waterLevel = level;
  }

  update(dt) {
    if (this.waterMat) this.waterMat.uniforms.uTime.value += dt;
  }
}

export { WORLD_SIZE };
