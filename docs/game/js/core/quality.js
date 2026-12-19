// ============================================================
// quality.js — 4 graphics presets + adaptive performance
// ============================================================
export const PRESETS = {
  low: {
    id: 'low', label: 'Low',
    resScale: 0.62, shadow: false, shadowMap: 512, shadowDist: 0,
    post: false, bloom: false, ssao: false,
    particleMul: 0.35, vegDensity: 0.25, viewDist: 90, propDist: 60,
    anisotropy: 1, aa: 'none', waterDetail: 0, weather: 'light',
    terrainSeg: 64, charLOD: true, reflections: false, dof: false, grade: false,
  },
  medium: {
    id: 'medium', label: 'Medium',
    resScale: 0.78, shadow: true, shadowMap: 1024, shadowDist: 42,
    post: true, bloom: true, ssao: false,
    particleMul: 0.6, vegDensity: 0.5, viewDist: 140, propDist: 100,
    anisotropy: 2, aa: 'fxaa-lite', waterDetail: 1, weather: 'full',
    terrainSeg: 96, charLOD: true, reflections: false, dof: false, grade: true,
  },
  high: {
    id: 'high', label: 'High',
    resScale: 1.0, shadow: true, shadowMap: 2048, shadowDist: 70,
    post: true, bloom: true, ssao: false,
    particleMul: 1.0, vegDensity: 0.85, viewDist: 210, propDist: 160,
    anisotropy: 4, aa: 'fxaa', waterDetail: 2, weather: 'full',
    terrainSeg: 128, charLOD: false, reflections: true, dof: false, grade: true,
  },
  ultra: {
    id: 'ultra', label: 'Ultra',
    resScale: 1.25, shadow: true, shadowMap: 4096, shadowDist: 110,
    post: true, bloom: true, ssao: true,
    particleMul: 1.6, vegDensity: 1.25, viewDist: 320, propDist: 240,
    anisotropy: 8, aa: 'msaa', waterDetail: 3, weather: 'full',
    terrainSeg: 160, charLOD: false, reflections: true, dof: true, grade: true,
  },
};
export const PRESET_ORDER = ['low', 'medium', 'high', 'ultra'];

/** Auto-picks a starting preset from device hints. */
export function detectPreset() {
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  let score = (mem >= 8 ? 2 : mem >= 6 ? 1 : 0) + (cores >= 8 ? 2 : cores >= 4 ? 1 : 0);
  if (isMobile) score -= 1;
  if (score >= 3) return 'high';
  if (score >= 1) return 'medium';
  return 'low';
}

/**
 * Adaptive resolution: keeps frame time near target by nudging render scale.
 */
export class Adaptive {
  constructor() {
    this.targetFps = 60;
    this.enabled = true;
    this.scale = 1;
    this.ema = 16.7;
    this.cool = 0;
    this.min = 0.55;
    this.max = 1.45;
  }
  update(dtMs, presetScale) {
    this.ema = this.ema * 0.9 + dtMs * 0.1;
    this.cool -= dtMs;
    if (!this.enabled || this.cool > 0) return;
    const targetMs = 1000 / this.targetFps;
    if (this.ema > targetMs * 1.22 && this.scale > this.min) {
      this.scale = Math.max(this.min, this.scale - 0.08);
      this.cool = 700;
    } else if (this.ema < targetMs * 0.72 && this.scale < this.max) {
      this.scale = Math.min(this.max, this.scale + 0.05);
      this.cool = 1400;
    }
  }
  get effective() { return Math.min(this.max, this.scale); }
}
