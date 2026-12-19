// ============================================================
// audio.js — fully procedural WebAudio: SFX, generative music,
//            weather ambience and character voice blips.
//            No audio files are shipped; everything is synthesised.
// ============================================================
import { clamp, makeRng, TAU } from './util.js';

const SCALES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
};

const ELEMENT_COLOR = {
  fire: '#ff7a2f', ice: '#8fe3ff', lightning: '#ffe45c', water: '#39c9ff', wind: '#c9ffe6',
  earth: '#d2a46a', nature: '#7dff9b', shadow: '#b06cff', light: '#fff4c2', plasma: '#ff5cf0',
  crystal: '#7ffff2', gravity: '#a78bfa', bloodmoon: '#ff3b6b', cosmic: '#9d7bff', dragon: '#ff9a3c',
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Aliases so gameplay code can use intent-named cues.
const SFX_ALIAS = {
  confirm: 'uiConfirm', open: 'uiOpen', announce: 'quest', unlock: 'levelUp',
  stagger: 'hitCrit', bossDie: 'bossRoar', bossWindup: 'swingHeavy', bossCharge: 'swingHeavy',
  breath: 'thunder', slam: 'meteor', wave: 'portal', summon: 'spawn', cast: 'swing',
  interact: 'uiClick', victory: 'levelUp', equip: 'uiConfirm',
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.masterVol = 0.8;
    this.musicVol = 0.55;
    this.sfxVol = 0.8;
    this.ambVol = 0.5;
    this._music = null;
    this._amb = null;
    this._step = 0;
    this._nextNote = 0;
    this._rng = makeRng(7);
    this._voices = 0;
    this.enabled = true;
  }

  init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.masterVol;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.ratio.value = 4;
    this.comp.knee.value = 20;
    this.master.connect(this.comp);
    this.comp.connect(c.destination);

    this.musicBus = c.createGain(); this.musicBus.gain.value = this.musicVol; this.musicBus.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.sfxVol; this.sfxBus.connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.gain.value = this.ambVol; this.ambBus.connect(this.master);

    this._noiseBuf = this._makeNoise(2);
    this.ready = true;
    if (c.state === 'suspended') c.resume();
    return c;
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  _makeNoise(sec) {
    const c = this.ctx;
    const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _noise(dur = 0.3, rate = 1) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this._noiseBuf;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(c.currentTime, Math.random() * 1.5);
    s.stop(c.currentTime + dur + 0.05);
    return s;
  }

  setVolumes({ master, music, sfx, amb }) {
    if (!this.ready) return;
    if (master != null) this.masterVol = master, this.master.gain.setTargetAtTime(master, this.ctx.currentTime, 0.05);
    if (music != null) this.musicVol = music, this.musicBus.gain.setTargetAtTime(music, this.ctx.currentTime, 0.05);
    if (sfx != null) this.sfxVol = sfx, this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
    if (amb != null) this.ambVol = amb, this.ambBus.gain.setTargetAtTime(amb, this.ctx.currentTime, 0.05);
  }

  // =======================================================
  //  low level helpers
  // =======================================================
  _env(node, t0, a, d, peak = 1, sustain = 0, rel = 0.1) {
    const g = node.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.max(0.001, a));
    if (sustain > 0) {
      g.exponentialRampToValueAtTime(Math.max(0.0002, peak * sustain), t0 + a + d);
      g.exponentialRampToValueAtTime(0.0001, t0 + a + d + rel);
    } else {
      g.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    }
  }
  _osc(type, f0, f1, dur, gainVal, bus, destFilter) {
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 != null && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain();
    this._env(g, t, 0.006, dur, gainVal);
    let node = o;
    if (destFilter) { o.connect(destFilter); node = destFilter; }
    node.connect(g);
    g.connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.15);
    return o;
  }
  _noiseHit(dur, f0, f1, gainVal, type = 'bandpass', q = 1) {
    const c = this.ctx;
    const t = c.currentTime;
    const s = this._noise(dur + 0.1);
    const flt = c.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(f0, t);
    if (f1) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    flt.Q.value = q;
    const g = c.createGain();
    this._env(g, t, 0.004, dur, gainVal);
    s.connect(flt); flt.connect(g); g.connect(this.sfxBus);
  }

  // =======================================================
  //  SFX library
  // =======================================================
  play(name, opts = {}) {
    if (!this.ready || !this.enabled) return;
    const v = opts.vol ?? 1;
    const p = opts.pitch ?? 1;
    try { this._sfx(SFX_ALIAS[name] || name, v, p, opts); } catch (e) { /* never break gameplay on audio */ }
  }

  _sfx(name, v, p, opts) {
    const c = this.ctx;
    switch (name) {
      case 'uiClick': this._osc('square', 660 * p, 440 * p, 0.06, 0.12 * v); break;
      case 'uiConfirm':
        this._osc('triangle', 520, 780, 0.1, 0.16 * v);
        setTimeout(() => this._osc('triangle', 780, 1040, 0.12, 0.14 * v), 70);
        break;
      case 'uiBack': this._osc('triangle', 500, 300, 0.12, 0.14 * v); break;
      case 'uiOpen': this._noiseHit(0.18, 300, 2400, 0.1 * v, 'bandpass', 2); break;

      case 'swing':
        this._noiseHit(0.17, 900 * p, 2600 * p, 0.18 * v, 'bandpass', 1.4);
        this._osc('sawtooth', 180 * p, 90 * p, 0.12, 0.05 * v);
        break;
      case 'swingHeavy':
        this._noiseHit(0.3, 420, 1900, 0.24 * v, 'bandpass', 1.1);
        this._osc('sawtooth', 120, 55, 0.24, 0.1 * v);
        break;
      case 'hit':
        this._noiseHit(0.1, 1800, 400, 0.3 * v, 'lowpass');
        this._osc('square', 240 * p, 90 * p, 0.09, 0.22 * v);
        break;
      case 'hitCrit':
        this._noiseHit(0.16, 2600, 300, 0.36 * v, 'lowpass');
        this._osc('square', 420, 70, 0.16, 0.3 * v);
        this._osc('sawtooth', 880, 220, 0.12, 0.14 * v);
        break;
      case 'block':
        this._osc('square', 320, 210, 0.08, 0.2 * v);
        this._noiseHit(0.1, 2400, 1200, 0.18 * v, 'highpass');
        break;
      case 'parry':
        this._osc('triangle', 1400, 2600, 0.1, 0.26 * v);
        this._osc('sine', 2100, 3400, 0.16, 0.2 * v);
        this._noiseHit(0.14, 3000, 6000, 0.16 * v, 'highpass');
        break;
      case 'dodge': this._noiseHit(0.24, 1800, 520, 0.16 * v, 'bandpass', 0.8); break;
      case 'jump': this._osc('sine', 260, 620, 0.14, 0.12 * v); break;
      case 'land': this._noiseHit(0.13, 700, 120, 0.2 * v, 'lowpass'); break;
      case 'hurt':
        this._osc('sawtooth', 200, 70, 0.22, 0.24 * v);
        this._noiseHit(0.16, 900, 200, 0.2 * v, 'lowpass');
        break;
      case 'heal':
        [660, 880, 1174].forEach((f, i) => setTimeout(() => this._osc('sine', f, f * 1.01, 0.3, 0.14 * v), i * 70));
        break;
      case 'levelUp':
        [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => this._osc('triangle', f, f, 0.28, 0.16 * v), i * 85));
        break;
      case 'ultReady': this._osc('sawtooth', 110, 880, 0.55, 0.16 * v); break;
      case 'ultimate':
        this._noiseHit(1.1, 140, 5200, 0.3 * v, 'lowpass');
        this._osc('sawtooth', 60, 900, 0.7, 0.24 * v);
        this._osc('sine', 1200, 90, 0.9, 0.2 * v);
        break;
      case 'pickup':
        this._osc('sine', 880, 1500, 0.1, 0.16 * v);
        setTimeout(() => this._osc('sine', 1500, 2100, 0.1, 0.13 * v), 70);
        break;
      case 'quest':
        [392, 523, 659, 784].forEach((f, i) => setTimeout(() => this._osc('triangle', f, f, 0.24, 0.15 * v), i * 110));
        break;
      case 'enemyDie':
        this._osc('sawtooth', 320 * p, 50, 0.4, 0.2 * v);
        this._noiseHit(0.3, 1200, 160, 0.2 * v, 'lowpass');
        break;
      case 'bossRoar':
        this._osc('sawtooth', 70, 34, 1.2, 0.34 * v);
        this._osc('square', 105, 52, 1.1, 0.2 * v);
        this._noiseHit(1.0, 900, 90, 0.3 * v, 'lowpass');
        break;
      case 'bossHit':
        this._noiseHit(0.2, 700, 120, 0.32 * v, 'lowpass');
        this._osc('square', 150, 60, 0.2, 0.24 * v);
        break;
      case 'portal':
        this._osc('sine', 200, 1400, 0.7, 0.16 * v);
        this._noiseHit(0.7, 400, 3400, 0.14 * v, 'bandpass', 3);
        break;
      case 'spawn': this._noiseHit(0.3, 200, 3000, 0.16 * v, 'bandpass', 1.2); break;
      case 'error': this._osc('square', 220, 160, 0.16, 0.16 * v); break;
      case 'switch':
        this._osc('sawtooth', 400, 1200, 0.2, 0.16 * v);
        this._noiseHit(0.2, 1200, 4200, 0.14 * v, 'bandpass', 2);
        break;
      case 'crit': this._osc('square', 1200, 300, 0.14, 0.2 * v); break;
      case 'meteor': this._noiseHit(1.4, 300, 60, 0.3 * v, 'lowpass'); break;
      case 'thunder':
        this._noiseHit(0.5, 6000, 200, 0.34 * v, 'lowpass');
        this._osc('square', 90, 40, 0.5, 0.26 * v);
        break;
      case 'freeze': this._noiseHit(0.4, 5200, 900, 0.2 * v, 'highpass'); break;
      case 'shatter':
        for (let i = 0; i < 5; i++) setTimeout(() => this._osc('triangle', 3000 + Math.random() * 3000, 1200, 0.12, 0.12 * v), i * 35);
        break;
      default: {
        // generic element cast
        this._osc('sawtooth', 300 * p, 900 * p, 0.24, 0.14 * v);
        this._noiseHit(0.2, 700, 3000, 0.12 * v, 'bandpass', 2);
      }
    }
  }

  /** element-flavoured cast sound */
  cast(element, kind = 'basic') {
    if (!this.ready || !this.enabled) return;
    const p = kind === 'ultimate' ? 0.7 : kind === 'heavy' ? 0.85 : 1;
    try {
      switch (element) {
        case 'fire':
          this._noiseHit(0.45, 700, 160, 0.26, 'lowpass');
          this._osc('sawtooth', 220 * p, 70, 0.4, 0.16); break;
        case 'ice':
          this._noiseHit(0.3, 6000, 1800, 0.2, 'highpass');
          this._osc('triangle', 1400 * p, 2400, 0.2, 0.12); break;
        case 'lightning':
          this._noiseHit(0.22, 8000, 900, 0.3, 'highpass');
          this._osc('square', 1800, 240, 0.16, 0.16); break;
        case 'water':
          this._osc('sine', 420 * p, 900, 0.4, 0.16);
          this._noiseHit(0.35, 1400, 500, 0.16, 'bandpass', 1.2); break;
        case 'wind':
          this._noiseHit(0.6, 500, 3200, 0.2, 'bandpass', 0.7); break;
        case 'earth':
          this._osc('sine', 70, 38, 0.6, 0.3);
          this._noiseHit(0.5, 400, 80, 0.26, 'lowpass'); break;
        case 'nature':
          this._osc('triangle', 500, 900, 0.3, 0.14);
          this._noiseHit(0.3, 2600, 900, 0.12, 'bandpass', 3); break;
        case 'shadow':
          this._osc('sawtooth', 130, 45, 0.5, 0.2);
          this._noiseHit(0.4, 900, 120, 0.18, 'lowpass'); break;
        case 'light':
          [880, 1320, 1760].forEach((f, i) => setTimeout(() => this._osc('sine', f, f, 0.3, 0.11), i * 55)); break;
        case 'plasma':
          this._osc('sawtooth', 1400, 260, 0.3, 0.18);
          this._noiseHit(0.25, 4200, 1200, 0.16, 'bandpass', 4); break;
        case 'crystal':
          [1568, 2093, 2637].forEach((f, i) => setTimeout(() => this._osc('triangle', f, f, 0.26, 0.1), i * 60)); break;
        case 'gravity':
          this._osc('sine', 40, 260, 0.7, 0.28);
          this._osc('sawtooth', 90, 400, 0.5, 0.1); break;
        case 'bloodmoon':
          this._osc('sawtooth', 160, 60, 0.55, 0.22);
          this._noiseHit(0.4, 600, 140, 0.18, 'lowpass'); break;
        case 'cosmic':
          this._osc('sine', 300, 1800, 0.6, 0.16);
          this._osc('triangle', 620, 140, 0.5, 0.12); break;
        case 'dragon':
          this._osc('sawtooth', 90, 220, 0.7, 0.26);
          this._noiseHit(0.6, 1800, 260, 0.22, 'lowpass'); break;
        default: this.play('swing');
      }
    } catch (e) {}
  }

  /** short formant-ish "voice line" blip so heroes sound voiced */
  voice(pitch = 1, dur = 0.42, tone = 0) {
    if (!this.ready || !this.enabled) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator();
      o.type = tone ? 'sawtooth' : 'square';
      const base = 150 * pitch;
      o.frequency.setValueAtTime(base, t);
      const syll = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < syll; i++) {
        const st = t + (i * dur) / syll;
        o.frequency.linearRampToValueAtTime(base * (0.75 + Math.random() * 0.85), st + 0.02);
        o.frequency.linearRampToValueAtTime(base * (0.7 + Math.random() * 0.7), st + dur / syll - 0.01);
      }
      const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 4;
      f1.frequency.setValueAtTime(base * 3.2, t);
      f1.frequency.linearRampToValueAtTime(base * 5.4, t + dur * 0.5);
      f1.frequency.linearRampToValueAtTime(base * 2.8, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.12, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f1); f1.connect(g); g.connect(this.sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }

  // =======================================================
  //  generative music
  // =======================================================
  startMusic(cfg) {
    if (!this.ready) return;
    this.stopMusic();
    this._music = {
      cfg: Object.assign({ scale: 'aeolian', tempo: 96, mood: 'ominous', root: 45 }, cfg || {}),
      playing: true,
      intensity: 0,
      target: 0,
    };
    this._step = 0;
    this._nextNote = this.ctx.currentTime + 0.1;
    this._timer = setInterval(() => this._schedMusic(), 90);
  }
  stopMusic() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
    if (this._music) this._music.playing = false;
    this._music = null;
  }
  setIntensity(v) {
    if (this._music) this._music.target = clamp(v, 0, 1);
  }

  _schedMusic() {
    const m = this._music;
    if (!m || !m.playing) return;
    const c = this.ctx;
    const spb = 60 / m.cfg.tempo;
    const step = spb / 2; // eighth notes
    while (this._nextNote < c.currentTime + 0.25) {
      this._playStep(this._step, this._nextNote, m);
      this._nextNote += step;
      this._step++;
    }
    m.intensity += (m.target - m.intensity) * 0.05;
  }

  _playStep(step, when, m) {
    const c = this.ctx;
    const scale = SCALES[m.cfg.scale] || SCALES.aeolian;
    const root = m.cfg.root;
    const mood = m.cfg.mood;
    const bar = step % 16;
    const beat = Math.floor(step / 2) % 4;
    const barIdx = Math.floor(step / 16);
    const inten = m.intensity;
    const rng = this._rng;

    const note = (deg, oct = 0) => {
      const n = scale[((deg % scale.length) + scale.length) % scale.length];
      const o = Math.floor(deg / scale.length) + oct;
      return root + n + o * 12;
    };
    const tone = (midi, dur, vol, type = 'triangle', dest = this.musicBus) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = mtof(midi);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(g); g.connect(dest);
      o.start(when); o.stop(when + dur + 0.05);
    };
    const pad = (midi, dur, vol) => {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(500, when);
      lp.frequency.linearRampToValueAtTime(1600 + inten * 1400, when + dur * 0.5);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol, when + dur * 0.35);
      g.gain.linearRampToValueAtTime(0.0001, when + dur);
      lp.connect(g); g.connect(this.musicBus);
      [0, 7, 12].forEach((iv, i) => {
        const o = c.createOscillator();
        o.type = i === 1 ? 'sawtooth' : 'triangle';
        o.frequency.value = mtof(midi + iv) * (1 + (i - 1) * 0.004);
        o.connect(lp);
        o.start(when); o.stop(when + dur + 0.1);
      });
    };
    const drum = (kind, vol = 1) => {
      if (kind === 'kick') {
        const o = c.createOscillator(); const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, when);
        o.frequency.exponentialRampToValueAtTime(42, when + 0.13);
        g.gain.setValueAtTime(0.5 * vol, when);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
        o.connect(g); g.connect(this.musicBus); o.start(when); o.stop(when + 0.25);
      } else if (kind === 'snare' || kind === 'hat') {
        const s = c.createBufferSource(); s.buffer = this._noiseBuf; s.loop = true;
        const f = c.createBiquadFilter();
        f.type = kind === 'hat' ? 'highpass' : 'bandpass';
        f.frequency.value = kind === 'hat' ? 7000 : 1900;
        f.Q.value = kind === 'hat' ? 0.7 : 1.1;
        const g = c.createGain();
        const d = kind === 'hat' ? 0.045 : 0.16;
        g.gain.setValueAtTime((kind === 'hat' ? 0.1 : 0.22) * vol, when);
        g.gain.exponentialRampToValueAtTime(0.0001, when + d);
        s.connect(f); f.connect(g); g.connect(this.musicBus);
        s.start(when, Math.random()); s.stop(when + d + 0.05);
      }
    };

    // --- harmony: one chord per bar ---
    if (bar === 0) {
      const prog = {
        heroic: [0, 3, 4, 0], ominous: [0, 5, 1, 6], serene: [0, 4, 3, 4],
        mysterious: [0, 6, 3, 5], wild: [0, 6, 4, 5], regal: [0, 3, 4, 4],
        eerie: [0, 1, 6, 1], triumphant: [0, 4, 5, 3],
      }[mood] || [0, 3, 4, 0];
      const deg = prog[barIdx % prog.length];
      m._chord = deg;
      pad(note(deg, -1), (60 / m.cfg.tempo) * 4, 0.075 + inten * 0.04);
      pad(note(deg + 2, -1), (60 / m.cfg.tempo) * 4, 0.05 + inten * 0.03);
      pad(note(deg + 4, -1), (60 / m.cfg.tempo) * 4, 0.045 + inten * 0.03);
      // bass
      tone(note(deg, -2), (60 / m.cfg.tempo) * 1.6, 0.16, 'sawtooth');
    }
    if (bar === 8) tone(note((m._chord ?? 0) + 4, -2), (60 / m.cfg.tempo) * 1.4, 0.13, 'sawtooth');

    // --- drums ---
    const heavy = inten > 0.45;
    if (bar % 4 === 0 || (heavy && bar % 4 === 2)) drum('kick', 1);
    if (heavy && (bar === 4 || bar === 12)) drum('snare', 0.9);
    if (mood === 'heroic' || mood === 'triumphant' || heavy) drum('hat', bar % 2 === 0 ? 0.8 : 0.5);

    // --- lead melody ---
    const melodic = bar % 2 === 0;
    if (melodic) {
      const pat = {
        heroic: [0, 4, 2, 4, 0, 2, 4, 6],
        ominous: [0, 1, 0, -1, 0, 1, 3, 1],
        serene: [0, 2, 4, 2, 0, 4, 2, 0],
        mysterious: [0, 3, 1, 4, 2, 5, 3, 1],
        wild: [0, 4, 5, 4, 2, 6, 5, 4],
        regal: [0, 4, 4, 2, 0, 2, 4, 4],
        eerie: [0, 1, 4, 1, 0, 6, 1, 0],
        triumphant: [0, 4, 7, 4, 2, 4, 7, 9],
      }[mood] || [0, 2, 4, 2];
      const idx = (step / 2) % pat.length;
      if (step % 2 === 0 && rng.next() < (heavy ? 0.85 : 0.6)) {
        const d = pat[Math.floor(idx)];
        const oct = rng.next() < 0.2 ? 12 : 0;
        tone(note(d, 1 + (oct ? 1 : 0)), step % 8 === 0 ? 0.55 : 0.3, 0.085 + inten * 0.05,
          mood === 'ominous' || mood === 'eerie' ? 'sawtooth' : 'triangle');
      }
      // counter arpeggio
      if (bar % 4 === 3 && rng.chance(0.6)) {
        tone(note((m._chord ?? 0) + 2, 1), 0.22, 0.06, 'triangle');
        setTimeout(() => {}, 0);
      }
    }
  }

  // =======================================================
  //  ambience
  // =======================================================
  setWeather(kind) {
    if (!this.ready) return;
    this.clearWeather();
    if (!kind || kind === 'clear') return;
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf; src.loop = true;
    const f = c.createBiquadFilter();
    const g = c.createGain();
    let freq = 900, type = 'lowpass', vol = 0.06, rate = 0.4;
    if (kind === 'rain') { freq = 2400; type = 'bandpass'; vol = 0.09; rate = 1; }
    else if (kind === 'snow' || kind === 'blizzard') { freq = 600; type = 'lowpass'; vol = 0.12; rate = 0.55; }
    else if (kind === 'embers' || kind === 'ashfall' || kind === 'emberGale') { freq = 1400; type = 'bandpass'; vol = 0.05; rate = 0.7; }
    else if (kind === 'storm') { freq = 400; type = 'lowpass'; vol = 0.14; rate = 0.35; }
    else if (kind === 'mist' || kind === 'aurora') { freq = 700; type = 'lowpass'; vol = 0.05; rate = 0.3; }
    else if (kind === 'pollen') { freq = 3000; type = 'highpass'; vol = 0.03; rate = 0.25; }
    f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
    src.playbackRate.value = rate;
    g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.ambBus);
    src.start(c.currentTime, Math.random() * 1.5);
    this._amb = { src, g, kind };
    // low rumble bed
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 46;
    const og = c.createGain(); og.gain.value = vol * 0.5;
    o.connect(og); og.connect(this.ambBus); o.start();
    this._ambRumble = { o, og };
  }
  clearWeather() {
    if (this._amb) { try { this._amb.src.stop(); this._amb.g.disconnect(); } catch (e) {} this._amb = null; }
    if (this._ambRumble) { try { this._ambRumble.o.stop(); } catch (e) {} this._ambRumble = null; }
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resumeCtx() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
}

export { ELEMENT_COLOR };
