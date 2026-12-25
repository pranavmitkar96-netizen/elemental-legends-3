// ============================================================
// engine.js — renderer, scene graph, camera rig, post-processing
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { EffectComposer } from '../../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/addons/postprocessing/RenderPass.js';
import { ShaderPass } from '../../vendor/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/addons/postprocessing/OutputPass.js';
import { clamp, lerp, damp } from './util.js';

// ---- fullscreen grade / vignette / hit-flash shader ----
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.42 },
    uSat: { value: 1.08 },
    uContrast: { value: 1.06 },
    uLift: { value: 0.0 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uHurt: { value: 0 },
    uHurtColor: { value: new THREE.Color(1, 0.1, 0.15) },
    uLowHp: { value: 0 },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uAberr: { value: 0.0016 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette, uSat, uContrast, uLift, uHurt, uLowHp, uTime, uFlash, uAberr;
    uniform vec3 uTint, uHurtColor, uFlashColor;
    varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c,c);
      // chromatic aberration grows with vignette radius and hurt
      float ab = uAberr * (1.0 + uHurt*4.0);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c*ab).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c*ab).b;

      // grade
      float l = dot(col, vec3(0.2126,0.7152,0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uContrast + 0.5 + uLift;
      col *= uTint;

      // low-hp heartbeat vignette
      float beat = 0.75 + 0.25*sin(uTime*7.0);
      float vig = uVignette + uLowHp*0.42*beat;
      float v = smoothstep(0.85, 0.18, r2*vig*2.6);
      col *= mix(1.0, v, clamp(vig,0.0,1.0));

      // damage / flash overlays
      col = mix(col, col + uHurtColor*0.55, uHurt);
      col = mix(col, uFlashColor, uFlash*0.85);

      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Engine {
  constructor(canvas, preset) {
    this.canvas = canvas;
    this.preset = preset;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: preset.aa !== 'none',
      powerPreference: 'high-performance',
      stencil: false,
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.id === 'ultra' ? 2.5 : 1.75));
    this.renderer.shadowMap.enabled = preset.shadow;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.info.autoReset = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.25, 1200);
    this.camera.position.set(0, 4, 8);

    // ---- lighting rig ----
    this.sun = new THREE.DirectionalLight(0xffffff, 2.1);
    this.sun.position.set(48, 78, 34);
    this.sun.castShadow = preset.shadow;
    this.sun.shadow.mapSize.set(preset.shadowMap, preset.shadowMap);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = preset.shadowDist > 0 ? preset.shadowDist * 2.6 : 200;
    const s = preset.shadowDist > 0 ? preset.shadowDist * 0.75 : 60;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x3b2f26, 0.55);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.22);
    this.scene.add(this.hemi, this.ambient);

    // ---- composer ----
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.62, 0.72, 0.78);
    this.bloom.enabled = preset.bloom;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.outPass = new OutputPass();
    this.composer.addPass(this.outPass);

    // ---- state ----
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.timeScale = 1;
    this._hitstop = 0;
    this._hitstopScale = 1;
    this.shakeAmt = 0;
    this.shakeDecay = 3.4;
    this._shakeOff = new THREE.Vector3();
    this.fps = 60;
    this._fpsAcc = 0;
    this._fpsN = 0;
    this.renderScale = preset.resScale;
    this.onUpdate = null;
    this._running = false;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    this.resize();
  }

  resize() {
    // The canvas is constrained to a horizontal 16:9 area (see css),
    // so size the renderer to the canvas element box. Fall back to the
    // largest 16:9 rect that fits the window.
    let w = this.canvas.clientWidth || 0;
    let h = this.canvas.clientHeight || 0;
    if (!w || !h) {
      w = Math.min(window.innerWidth || 1, (window.innerHeight || 1) * (16 / 9));
      h = Math.min(window.innerHeight || 1, (window.innerWidth || 1) * (9 / 16));
    }
    const dpr = Math.min(window.devicePixelRatio || 1, this.preset.id === 'ultra' ? 2.5 : 1.75);
    const pr = dpr * this.renderScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    // keep a usable FOV on tall/narrow phones
    const aspect = w / h;
    this.camera.fov = aspect < 0.62 ? 70 : aspect < 0.8 ? 64 : aspect < 1.1 ? 60 : 56;
    this.camera.updateProjectionMatrix();
    if (this.bloom) this.bloom.setSize(w * pr, h * pr);
    this.width = w;
    this.height = h;
  }

  setRenderScale(s) {
    s = clamp(s, 0.4, 1.6);
    if (Math.abs(s - this.renderScale) < 0.01) return;
    this.renderScale = s;
    this.resize();
  }

  /** screen-space camera shake */
  shake(amount, decay = 3.4) {
    this.shakeAmt = Math.min(1.4, this.shakeAmt + amount);
    this.shakeDecay = decay;
  }
  hitstop(scale = 0.12, dur = 0.08) {
    this._hitstopScale = scale;
    this._hitstop = Math.max(this._hitstop, dur);
  }
  flash(color = 0xffffff, amount = 0.5) {
    this.grade.uniforms.uFlashColor.value.set(color);
    this.grade.uniforms.uFlash.value = amount;
  }
  hurt(amount) {
    this.grade.uniforms.uHurt.value = Math.min(1, this.grade.uniforms.uHurt.value + amount);
  }
  lowHp(v) {
    this.grade.uniforms.uLowHp.value = v;
  }
  tint(hex) {
    this.grade.uniforms.uTint.value.set(hex);
  }
  applyPreset(p) {
    this.preset = p;
    this.renderer.shadowMap.enabled = p.shadow;
    this.sun.castShadow = p.shadow;
    this.sun.shadow.mapSize.set(p.shadowMap, p.shadowMap);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.camera.far = p.shadowDist > 0 ? p.shadowDist * 2.6 : 200;
    const s = p.shadowDist > 0 ? p.shadowDist * 0.75 : 60;
    const c = this.sun.shadow.camera;
    c.left = -s; c.right = s; c.top = s; c.bottom = -s;
    c.updateProjectionMatrix();
    this.bloom.enabled = p.bloom;
    this.grade.uniforms.uSat.value = p.grade ? 1.08 : 1.0;
    this.grade.uniforms.uVignette.value = p.grade ? 0.42 : 0.18;
    this.grade.uniforms.uAberr.value = p.grade ? 0.0016 : 0;
    this.setRenderScale(p.resScale);
  }

  start() {
    if (this._running) return;
    this._running = true;
    this.clock.start();
    const loop = () => {
      if (!this._running) return;
      this._raf = requestAnimationFrame(loop);
      this.tick();
    };
    this._raf = requestAnimationFrame(loop);
  }
  stop() {
    this._running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
  }

  tick() {
    let dt = this.clock.getDelta();
    if (dt > 0.06) dt = 0.06; // clamp big hitches
    this._fpsAcc += dt;
    this._fpsN++;
    if (this._fpsAcc >= 0.5) {
      this.fps = Math.round(this._fpsN / this._fpsAcc);
      this._fpsAcc = 0;
      this._fpsN = 0;
    }

    // hitstop
    let scale = this.timeScale;
    if (this._hitstop > 0) {
      this._hitstop -= dt;
      scale *= this._hitstopScale;
    }
    const sdt = dt * scale;
    this.elapsed += sdt;

    if (this.onUpdate) this.onUpdate(sdt, dt);

    // camera shake
    const gu = this.grade.uniforms;
    gu.uTime.value = this.elapsed;
    if (this.shakeAmt > 0.001) {
      this.shakeAmt = Math.max(0, this.shakeAmt - this.shakeDecay * dt);
      const a = this.shakeAmt * this.shakeAmt;
      this._shakeOff.set(
        (Math.random() * 2 - 1) * a * 0.42,
        (Math.random() * 2 - 1) * a * 0.42,
        (Math.random() * 2 - 1) * a * 0.2
      );
    } else this._shakeOff.set(0, 0, 0);

    gu.uHurt.value = Math.max(0, gu.uHurt.value - dt * 1.9);
    gu.uFlash.value = Math.max(0, gu.uFlash.value - dt * 3.6);

    this.renderer.render(this.scene, this.camera);
    if (this.preset.post) this.composer.render();
  }

  /** call before camera.lookAt each frame */
  applyShake(camera, target) {
    if (this.shakeAmt <= 0.001) return;
    camera.position.addScaledVector(
      new THREE.Vector3().copy(this._shakeOff).applyQuaternion(camera.quaternion),
      1
    );
    if (target) camera.lookAt(target);
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    this.composer.dispose?.();
    this.renderer.dispose();
  }
}

export { THREE };
