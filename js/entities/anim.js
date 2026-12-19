// ============================================================
// anim.js — procedural keyframe-ish animation driver.
// Poses are computed mathematically each frame (no clips),
// which keeps the download tiny and lets us blend freely.
// ============================================================
import { TAU, lerp, clamp, ease, sign } from '../core/util.js';

const STATES = ['idle', 'run', 'sprint', 'jump', 'fall', 'land', 'attack1', 'attack2', 'attack3', 'heavy', 'cast', 'dodge', 'hit', 'block', 'ult', 'dead', 'victory', 'taunt', 'swim', 'climb', 'glide'];

export class Animator {
  constructor(parts, opt = {}) {
    this.p = parts;
    this.o = Object.assign({ scale: 1, twoHanded: true, heavy: false }, opt);
    this.state = 'idle';
    this.prev = 'idle';
    this.t = 0;
    this.dur = 1;
    this.loop = true;
    this.phase = 0;         // locomotion cycle
    this.speed = 0;         // 0..1 normalized
    this.airborne = false;
    this.facing = 0;
    this.blend = 1;
    this.attackDir = 0;     // -1 left, 0 down, 1 right
    this.onEnd = null;
    this.time = 0;
    this.rootTilt = 0;

    // cached rest transforms so we always write absolute values
    this._rest = {};
    for (const k of ['hips', 'torso', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR', 'footL', 'footR', 'cape', 'wings']) {
      const n = parts[k];
      if (n) this._rest[k] = { rx: n.rotation.x, ry: n.rotation.y, rz: n.rotation.z, y: n.position.y };
    }
    this._baseY = parts.hips ? parts.hips.position.y : 0;
  }

  play(state, opt = {}) {
    if (!STATES.includes(state)) state = 'idle';
    if (this.state === state && opt.restart === false) return;
    this.prev = this.state;
    this.state = state;
    this.t = 0;
    this.dur = opt.dur || defaultDur(state, this.o);
    this.loop = opt.loop != null ? opt.loop : ['idle', 'run', 'sprint', 'jump', 'fall', 'block', 'swim', 'glide', 'climb'].includes(state);
    if (opt.dir != null) this.attackDir = opt.dir;
    this.blend = 0;
    if (opt.onEnd) this.onEnd = opt.onEnd;
    else this.onEnd = null;
  }

  get done() { return !this.loop && this.t >= this.dur; }

  update(dt, ctx = {}) {
    this.time += dt;
    this.t += dt;
    this.blend = Math.min(1, this.blend + dt * 14);
    if (!this.loop && this.t >= this.dur) {
      const cb = this.onEnd;
      this.onEnd = null;
      if (cb) cb();
      if (!this.onEnd && this.state !== 'dead') this.play('idle');
    }

    const sp = ctx.speed != null ? ctx.speed : this.speed;
    this.speed = sp;
    this.airborne = !!ctx.airborne;
    const cycleSpeed = ctx.runCycle || lerp(3.4, 11.5, clamp(sp, 0, 1));
    this.phase = (this.phase + dt * cycleSpeed * (0.35 + sp * 0.85)) % 1;

    const P = this.p;
    const out = {
      hipY: 0, hipRX: 0, hipRY: 0, hipRZ: 0,
      tRX: 0, tRY: 0, tRZ: 0,
      hRX: 0, hRY: 0, hRZ: 0,
      aLX: 0, aLY: 0, aLZ: 0, aRX: 0, aRY: 0, aRZ: 0,
      eLX: 0, eRX: 0,
      lLX: 0, lRX: 0, kLX: 0, kRX: 0, fLX: 0, fRX: 0,
      capeX: 0, wingF: 0, tilt: 0,
    };

    switch (this.state) {
      case 'idle': poseIdle(out, this); break;
      case 'run': case 'sprint': poseRun(out, this, this.state === 'sprint'); break;
      case 'jump': poseJump(out, this); break;
      case 'fall': poseFall(out, this); break;
      case 'land': poseLand(out, this); break;
      case 'attack1': case 'attack2': case 'attack3': poseAttack(out, this); break;
      case 'heavy': poseHeavy(out, this); break;
      case 'cast': poseCast(out, this); break;
      case 'dodge': poseDodge(out, this); break;
      case 'hit': poseHit(out, this); break;
      case 'block': poseBlock(out, this); break;
      case 'ult': poseUlt(out, this); break;
      case 'dead': poseDead(out, this); break;
      case 'victory': poseVictory(out, this); break;
      case 'taunt': poseTaunt(out, this); break;
      case 'swim': poseSwim(out, this); break;
      case 'glide': poseGlide(out, this); break;
      case 'climb': poseClimb(out, this); break;
      default: poseIdle(out, this);
    }

    const b = this.blend;
    const set = (node, rx, ry, rz) => {
      if (!node) return;
      node.rotation.x = lerp(node.rotation.x, rx, b);
      node.rotation.y = lerp(node.rotation.y, ry, b);
      node.rotation.z = lerp(node.rotation.z, rz, b);
    };
    if (P.hips) {
      P.hips.position.y = this._baseY + out.hipY;
      set(P.hips, out.hipRX, out.hipRY, out.hipRZ);
    }
    set(P.torso, out.tRX, out.tRY, out.tRZ);
    set(P.head, out.hRX, out.hRY, out.hRZ);
    set(P.armL, out.aLX, out.aLY, out.aLZ);
    set(P.armR, out.aRX, out.aRY, out.aRZ);
    set(P.elbowL, out.eLX, 0, 0);
    set(P.elbowR, out.eRX, 0, 0);
    set(P.legL, out.lLX, 0, 0);
    set(P.legR, out.lRX, 0, 0);
    set(P.kneeL, out.kLX, 0, 0);
    set(P.kneeR, out.kRX, 0, 0);
    set(P.footL, out.fLX, 0, 0);
    set(P.footR, out.fRX, 0, 0);

    if (P.cape) P.cape.rotation.x = lerp(P.cape.rotation.x, -0.15 - this.speed * 0.55 + out.capeX, b);
    if (P.wings) {
      const flap = Math.sin(this.time * (this.airborne ? 7 : 2.4)) * (this.airborne ? 0.55 : 0.16) + 0.1;
      P.wings.children.forEach((w) => {
        w.rotation.z = (w.userData.side || 1) * (flap + out.wingF);
        w.rotation.y = (w.userData.side || 1) * 0.1;
      });
      P.wings.rotation.x = out.wingF * 0.4;
    }
    // weapon glow pulse handled elsewhere
  }
}

function defaultDur(s, o) {
  switch (s) {
    case 'attack1': return .34;
    case 'attack2': return .36;
    case 'attack3': return .48;
    case 'heavy': return .7;
    case 'cast': return .5;
    case 'dodge': return .5;
    case 'hit': return .38;
    case 'ult': return 1.4;
    case 'land': return .3;
    case 'victory': return 2.4;
    case 'taunt': return 1.6;
    default: return .5;
  }
}

const sin = (x) => Math.sin(x * TAU);
const cos = (x) => Math.cos(x * TAU);

// -------------------------------------------------------
function poseIdle(o, a) {
  const t = a.time;
  const br = Math.sin(t * 1.9);
  o.hipY = br * 0.018;
  o.tRX = -0.045 + br * 0.02;
  o.tRZ = Math.sin(t * 0.9) * 0.02;
  o.hRX = -0.02 - br * 0.02;
  o.hRY = Math.sin(t * 0.55) * 0.14;
  o.aLX = -0.1 + br * 0.04; o.aLZ = 0.16 + Math.sin(t * 1.3) * 0.03;
  o.aRX = -0.06 + br * 0.04; o.aRZ = -0.2 - Math.sin(t * 1.3) * 0.03;
  o.eLX = -0.42 + br * 0.05;
  o.eRX = -0.5 - br * 0.05;
  o.lLX = 0.02; o.lRX = -0.03;
  o.kLX = -0.05; o.kRX = -0.07;
  o.hipRY = Math.sin(t * 0.4) * 0.05;
}
function poseRun(o, a, sprint) {
  const p = a.phase;
  const amp = lerp(0.75, 1.25, a.speed) * (sprint ? 1.2 : 1);
  const sw = sin(p), sw2 = sin(p + 0.5);
  o.hipY = Math.abs(cos(p)) * 0.075 * (sprint ? 1.35 : 1);
  o.tRX = (sprint ? 0.42 : 0.18) + Math.abs(sw) * 0.03;
  o.tRY = -sw * 0.16;
  o.tRZ = sw * 0.05;
  o.hRX = (sprint ? -0.32 : -0.12);
  o.hRY = sw * 0.12;
  o.lLX = sw * amp; o.lRX = sw2 * amp;
  o.kLX = -Math.max(0, -sw) * (sprint ? 1.9 : 1.25) - 0.1;
  o.kRX = -Math.max(0, -sw2) * (sprint ? 1.9 : 1.25) - 0.1;
  o.fLX = clamp(sw * 0.5 - 0.2, -0.6, 0.6);
  o.fRX = clamp(sw2 * 0.5 - 0.2, -0.6, 0.6);
  // arms counter-swing (weapon arm keeps a guard)
  o.aLX = -sw2 * amp * 0.85; o.aLZ = 0.2;
  o.aRX = sw * amp * 0.5 - (sprint ? 0.5 : 0.2); o.aRZ = -0.3;
  o.eLX = -0.7 - Math.max(0, sw2) * 0.7;
  o.eRX = -1.0 - Math.max(0, -sw) * 0.5;
  o.capeX = -0.25 - a.speed * 0.6;
}
function poseJump(o, a) {
  const t = clamp(a.t / 0.4, 0, 1);
  o.hipY = 0.05;
  o.tRX = -0.16;
  o.lLX = -0.7 + t * 0.5; o.lRX = -0.35;
  o.kLX = -1.5 + t * 0.6; o.kRX = -0.9;
  o.aLX = -1.5; o.aLZ = 0.5;
  o.aRX = -1.2; o.aRZ = -0.5;
  o.eLX = -0.5; o.eRX = -0.7;
  o.hRX = 0.14;
  o.capeX = -0.7;
}
function poseFall(o, a) {
  o.tRX = 0.1;
  o.lLX = -0.3; o.lRX = -0.1;
  o.kLX = -0.6; o.kRX = -0.4;
  o.aLX = -0.4; o.aLZ = 0.9;
  o.aRX = -0.4; o.aRZ = -0.9;
  o.eLX = -0.5; o.eRX = -0.5;
  o.capeX = -1.0;
  o.wingF = 0.3;
}
function poseLand(o, a) {
  const t = clamp(a.t / 0.3, 0, 1);
  const k = Math.pow(1 - t, 2);
  o.hipY = -0.22 * k;
  o.tRX = 0.34 * k;
  o.lLX = -0.7 * k; o.lRX = -0.7 * k;
  o.kLX = -1.4 * k; o.kRX = -1.4 * k;
  o.aLX = 0.5 * k; o.aRX = 0.5 * k;
  o.eLX = -0.9 * k; o.eRX = -0.9 * k;
}
function poseAttack(o, a) {
  const t = clamp(a.t / a.dur, 0, 1);
  const dir = a.attackDir;
  const wind = clamp(t / 0.3, 0, 1);
  const strike = clamp((t - 0.24) / 0.34, 0, 1);
  const rec = clamp((t - 0.66) / 0.34, 0, 1);
  const w = ease.outCubic(wind), s = ease.outCubic(strike), r = ease.inOutCubic(rec);

  const variant = a.state === 'attack1' ? 0 : a.state === 'attack2' ? 1 : 2;
  let armX, armY, armZ, elbow, torsoY, torsoX;

  if (variant === 0) {
    // overhead diagonal slash
    armX = lerp(lerp(-2.4, -0.4, s), 0.1, r);
    armZ = lerp(dir * 0.7, -dir * 1.5, s) + dir * 0.4;
    armY = lerp(0.5, -0.6, s);
    elbow = lerp(-1.7, -0.3, s);
    torsoY = lerp(dir * 0.5, -dir * 0.7, s);
    torsoX = lerp(-0.2, 0.24, s);
  } else if (variant === 1) {
    // horizontal sweep
    armX = lerp(-1.3, -1.5, s);
    armZ = lerp(-dir * 1.7, dir * 1.7, s);
    armY = lerp(-dir * 0.9, dir * 0.9, s);
    elbow = lerp(-1.3, -0.35, s);
    torsoY = lerp(-dir * 0.8, dir * 0.85, s);
    torsoX = 0.1;
  } else {
    // rising upper / thrust
    armX = lerp(0.4, -2.6, s);
    armZ = lerp(dir * 0.4, -dir * 0.3, s);
    armY = lerp(0.2, -0.2, s);
    elbow = lerp(-1.9, -0.2, s);
    torsoY = lerp(dir * 0.4, -dir * 0.3, s);
    torsoX = lerp(0.3, -0.25, s);
  }

  o.aRX = armX; o.aRY = armY; o.aRZ = armZ;
  o.eRX = elbow;
  o.tRY = torsoY; o.tRX = torsoX;
  o.hRY = -torsoY * 0.45;
  // off-hand balances
  o.aLX = -armX * 0.35 - 0.3; o.aLZ = 0.7 + dir * 0.3;
  o.eLX = -1.0;
  o.lLX = -0.25 + s * 0.35; o.lRX = 0.2 - s * 0.3;
  o.kLX = -0.45; o.kRX = -0.35;
  o.hipY = -0.06 + s * 0.05;
  o.hipRY = torsoY * 0.4;
  o.capeX = -0.3 - s * 0.4;
}
function poseHeavy(o, a) {
  const t = clamp(a.t / a.dur, 0, 1);
  const wind = ease.outCubic(clamp(t / 0.42, 0, 1));
  const strike = ease.outCubic(clamp((t - 0.4) / 0.3, 0, 1));
  const rec = ease.inOutCubic(clamp((t - 0.72) / 0.28, 0, 1));

  o.aRX = lerp(lerp(-0.6, -3.0, wind), -0.6, strike) + rec * 0.4;
  o.aRZ = lerp(0.4, -0.2, wind) + strike * 0.2;
  o.eRX = lerp(-0.6, -2.3, wind) + strike * 2.0;
  o.aLX = lerp(-0.5, -2.6, wind) + strike * 2.4;
  o.aLZ = lerp(0.5, -0.4, wind);
  o.eLX = lerp(-0.8, -2.2, wind) + strike * 1.9;
  o.tRX = lerp(-0.25, -0.5, wind) + strike * 0.85;
  o.tRY = lerp(0.2, 0.4, wind) - strike * 0.6;
  o.hRX = lerp(0.1, 0.3, wind) - strike * 0.5;
  o.hipY = -0.1 * wind + strike * 0.16;
  o.lLX = -0.5 * wind + strike * 0.5;
  o.lRX = 0.35 * wind - strike * 0.4;
  o.kLX = -1.1 * wind + strike * 0.9;
  o.kRX = -0.5 * wind + strike * 0.3;
  o.capeX = -0.2 - wind * 0.6 + strike * 0.5;
}
function poseCast(o, a) {
  const t = clamp(a.t / a.dur, 0, 1);
  const wind = ease.outCubic(clamp(t / 0.35, 0, 1));
  const rel = ease.outCubic(clamp((t - 0.4) / 0.3, 0, 1));
  const rec = ease.inOutCubic(clamp((t - 0.7) / 0.3, 0, 1));

  o.aRX = lerp(lerp(-0.4, -2.2, wind), -1.5, rel) + rec * 0.9;
  o.aRZ = lerp(-0.3, -0.7, wind);
  o.eRX = lerp(-0.6, -1.4, wind) + rel * 0.9;
  o.aLX = lerp(-0.4, -2.0, wind) + rel * 0.3 + rec * 0.8;
  o.aLZ = lerp(0.4, 0.8, wind);
  o.eLX = lerp(-0.6, -1.5, wind) + rec * 0.9;
  o.tRX = lerp(-0.1, -0.3, wind) + rel * 0.2;
  o.hRX = lerp(0, 0.25, wind) - rel * 0.15;
  o.hipY = -0.05 * wind;
  o.kLX = -0.4 * wind; o.kRX = -0.3 * wind;
  o.lLX = -0.25 * wind; o.lRX = 0.2 * wind;
  o.capeX = -0.3 - rel * 0.4;
}
function poseDodge(o, a) {
  const t = clamp(a.t / a.dur, 0, 1);
  const k = Math.sin(t * Math.PI);
  o.hipY = -0.28 * k;
  o.tRX = 0.5 * k;
  o.hRX = 0.3 * k;
  o.lLX = -1.2 * k; o.lRX = -0.5 * k;
  o.kLX = -1.9 * k; o.kRX = -1.1 * k;
  o.aLX = -1.4 * k; o.aLZ = 0.6 * k;
  o.aRX = -1.2 * k; o.aRZ = -0.5 * k;
  o.eLX = -1.6 * k; o.eRX = -1.4 * k;
  o.capeX = -0.9 * k;
}
function poseHit(o, a) {
  const t = clamp(a.t / a.dur, 0, 1);
  const k = Math.pow(1 - t, 1.6);
  o.tRX = -0.45 * k;
  o.tRZ = 0.2 * k;
  o.hRX = -0.5 * k;
  o.hRY = 0.3 * k;
  o.hipY = -0.08 * k;
  o.aLX = -0.6 * k; o.aLZ = 0.9 * k;
  o.aRX = -0.5 * k; o.aRZ = -0.8 * k;
  o.eLX = -1.0 * k; o.eRX = -0.9 * k;
  o.lLX = -0.3 * k; o.kLX = -0.6 * k;
  o.capeX = -0.5 * k;
}
function poseBlock(o, a) {
  o.tRX = 0.1;
  o.aRX = -1.7; o.aRZ = 0.7; o.eRX = -1.9;
  o.aLX = -1.5; o.aLZ = -0.5; o.eLX = -1.9;
  o.tRY = 0.35;
  o.lLX = -0.35; o.kLX = -0.6;
  o.lRX = 0.3; o.kRX = -0.5;
  o.hipY = -0.08;
  o.hRX = 0.08;
}
function poseUlt(o, a) {
  const t = clamp(a.t / a.dur, 0, 1);
  const rise = ease.outCubic(clamp(t / 0.35, 0, 1));
  const hold = t < 0.75 ? 1 : 1 - ease.inOutCubic((t - 0.75) / 0.25);
  const k = rise * hold;
  o.hipY = 0.35 * k + Math.sin(a.time * 8) * 0.03 * k;
  o.tRX = -0.45 * k;
  o.hRX = -0.45 * k;
  o.aLX = -2.6 * k; o.aLZ = 1.35 * k;
  o.aRX = -2.6 * k; o.aRZ = -1.35 * k;
  o.eLX = -0.35 * k; o.eRX = -0.35 * k;
  o.lLX = -0.25 * k; o.lRX = -0.25 * k;
  o.kLX = -0.5 * k; o.kRX = -0.5 * k;
  o.capeX = -1.1 * k;
  o.wingF = 0.5 * k;
  o.tRZ = Math.sin(a.time * 3) * 0.05 * k;
}
function poseDead(o, a) {
  const t = clamp(a.t / 1.1, 0, 1);
  const k = ease.inQuad(t);
  o.tRX = 1.35 * k; o.tRZ = 0.4 * k;
  o.hRX = 0.7 * k;
  o.hipY = -0.55 * k;
  o.aLX = 0.7 * k; o.aLZ = 1.1 * k;
  o.aRX = 0.6 * k; o.aRZ = -1.0 * k;
  o.eLX = -0.3 * k; o.eRX = -0.3 * k;
  o.lLX = -0.5 * k; o.lRX = -0.3 * k;
  o.kLX = -0.9 * k; o.kRX = -0.7 * k;
}
function poseVictory(o, a) {
  const t = a.t;
  const k = Math.min(1, t / 0.5);
  const b = Math.sin(t * 2.2);
  o.hipY = 0.06 * k + b * 0.02;
  o.tRX = -0.16 * k;
  o.aRX = -2.8 * k; o.aRZ = -0.5 * k;
  o.eRX = -0.3 * k;
  o.aLX = -0.3; o.aLZ = 0.4 + b * 0.05;
  o.eLX = -0.7;
  o.hRY = Math.sin(t * 1.1) * 0.2;
  o.capeX = -0.4;
}
function poseTaunt(o, a) {
  const t = clamp(a.t / a.dur, 0, 1);
  const k = Math.sin(t * Math.PI);
  o.aLX = -2.4 * k; o.aLZ = 0.6 * k;
  o.aRX = -2.4 * k; o.aRZ = -0.6 * k;
  o.eLX = -1.6 * k; o.eRX = -1.6 * k;
  o.tRX = -0.3 * k;
  o.hRX = -0.3 * k;
  o.hipY = -0.05 * k;
}
function poseSwim(o, a) {
  const p = a.phase;
  o.tRX = 1.3;
  o.lLX = sin(p) * 0.6; o.lRX = sin(p + 0.5) * 0.6;
  o.kLX = -0.5 - Math.max(0, sin(p)) * 0.6;
  o.kRX = -0.5 - Math.max(0, sin(p + 0.5)) * 0.6;
  o.aLX = sin(p + .25) * 1.2; o.aRX = sin(p + .75) * 1.2;
  o.eLX = -0.5; o.eRX = -0.5;
  o.hRX = -1.0;
}
function poseGlide(o, a) {
  o.tRX = 0.7;
  o.lLX = 0.2; o.lRX = -0.2;
  o.kLX = -0.25; o.kRX = -0.25;
  o.aLX = -0.2; o.aLZ = 1.5;
  o.aRX = -0.2; o.aRZ = -1.5;
  o.eLX = -0.2; o.eRX = -0.2;
  o.hRX = -0.55;
  o.capeX = -1.2;
  o.wingF = 0.15;
}
function poseClimb(o, a) {
  const p = a.phase * 2;
  o.tRX = -0.35;
  o.aLX = -2.6 + sin(p) * 0.5;
  o.aRX = -2.6 + sin(p + 0.5) * 0.5;
  o.eLX = -0.6; o.eRX = -0.6;
  o.lLX = -0.7 + sin(p + .5) * 0.4;
  o.lRX = -0.7 + sin(p) * 0.4;
  o.kLX = -1.3; o.kRX = -1.3;
  o.hRX = 0.3;
}

export { STATES };
