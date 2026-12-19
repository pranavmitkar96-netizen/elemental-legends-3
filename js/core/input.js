// ============================================================
// input.js — virtual joystick, camera look, action buttons,
//            plus keyboard/mouse fallback for desktop testing
// ============================================================
const ACTIONS = ['attack', 'heavy', 'dodge', 'jump', 'skill1', 'skill2', 'skill3', 'ultimate', 'lock', 'switch', 'map', 'pause', 'block'];

export class Input {
  constructor(opts = {}) {
    this.move = { x: 0, y: 0 };          // -1..1 (y = forward)
    this.look = { x: 0, y: 0 };          // accumulated delta, consumed each frame
    this.moveActive = false;
    this.lookActive = false;
    this.sensitivity = opts.sensitivity ?? 1;
    this.invertY = false;
    this.joystickScale = 1;
    this.buttonsHidden = false;

    this._held = Object.create(null);
    this._queue = [];

    this._joyId = null;
    this._joyOrigin = { x: 0, y: 0 };
    this._lookId = null;
    this._lookLast = { x: 0, y: 0 };

    this.el = {
      joy: document.getElementById('joystick'),
      knob: document.getElementById('joy-knob'),
      look: document.getElementById('look-zone'),
      cluster: document.getElementById('action-cluster'),
    };
    this._bind();
  }

  // ---------- public API ----------
  pressed(action) {
    const i = this._queue.indexOf(action);
    if (i >= 0) { this._queue.splice(i, 1); return true; }
    return false;
  }
  consumeQueue() { return this._queue; }
  held(action) { return !!this._held[action]; }
  /** returns and clears the accumulated look delta */
  takeLook() {
    const l = { x: this.look.x * this.sensitivity, y: this.look.y * this.sensitivity };
    this.look.x = 0; this.look.y = 0;
    return l;
  }
  clear() {
    this._queue.length = 0;
    this.look.x = this.look.y = 0;
    this.move.x = this.move.y = 0;
    this.moveActive = false;
    this._held = Object.create(null);
  }
  setButtonScale(s) {
    if (this.el.cluster) this.el.cluster.style.transform = s === 1 ? '' : `scale(${s})`;
  }
  setJoystickScale(s) {
    this.joystickScale = s;
    if (this.el.joy) this.el.joy.style.transform = s === 1 ? '' : `scale(${s})`;
  }
  hideButtons(hide) {
    this.buttonsHidden = hide;
    const c = document.getElementById('controls');
    if (c) c.classList.toggle('hidden', hide);
  }

  // ---------- binding ----------
  _bind() {
    const { joy, look, cluster } = this.el;

    // --- joystick ---
    const joyStart = (e) => {
      if (this._joyId !== null) return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      this._joyId = t.identifier ?? 'mouse';
      const r = joy.getBoundingClientRect();
      this._joyOrigin.x = r.left + r.width / 2;
      this._joyOrigin.y = r.top + r.height / 2;
      this.moveActive = true;
      this._joyMove(t.clientX, t.clientY, r.width / 2);
      e.preventDefault();
      e.stopPropagation();
    };
    const joyMove = (e) => {
      if (this._joyId === null) return;
      const list = e.changedTouches || [e];
      for (const t of list) {
        if ((t.identifier ?? 'mouse') === this._joyId) this._joyMove(t.clientX, t.clientY, joy.getBoundingClientRect().width / 2);
      }
      e.preventDefault();
    };
    const joyEnd = (e) => {
      if (this._joyId === null) return;
      const list = e.changedTouches || [e];
      for (const t of list) {
        if ((t.identifier ?? 'mouse') === this._joyId) {
          this._joyId = null;
          this.moveActive = false;
          this.move.x = this.move.y = 0;
          if (this.el.knob) this.el.knob.style.transform = 'translate(0px,0px)';
        }
      }
    };
    if (joy) {
      joy.addEventListener('touchstart', joyStart, { passive: false });
      joy.addEventListener('touchmove', joyMove, { passive: false });
      joy.addEventListener('touchend', joyEnd, { passive: false });
      joy.addEventListener('touchcancel', joyEnd, { passive: false });
      joy.addEventListener('mousedown', (e) => { joyStart(e); window.addEventListener('mousemove', joyMove); window.addEventListener('mouseup', function up(ev) { joyEnd(ev); window.removeEventListener('mousemove', joyMove); window.removeEventListener('mouseup', up); }); });
    }

    // --- look zone ---
    const lookStart = (e) => {
      if (this._lookId !== null) return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      this._lookId = t.identifier ?? 'mouse';
      this._lookLast.x = t.clientX;
      this._lookLast.y = t.clientY;
      this.lookActive = true;
      e.preventDefault();
    };
    const lookMove = (e) => {
      if (this._lookId === null) return;
      const list = e.changedTouches || [e];
      for (const t of list) {
        if ((t.identifier ?? 'mouse') === this._lookId) {
          this.look.x += t.clientX - this._lookLast.x;
          this.look.y += t.clientY - this._lookLast.y;
          this._lookLast.x = t.clientX;
          this._lookLast.y = t.clientY;
        }
      }
      e.preventDefault();
    };
    const lookEnd = (e) => {
      if (this._lookId === null) return;
      const list = e.changedTouches || [e];
      for (const t of list) if ((t.identifier ?? 'mouse') === this._lookId) { this._lookId = null; this.lookActive = false; }
    };
    if (look) {
      look.addEventListener('touchstart', lookStart, { passive: false });
      look.addEventListener('touchmove', lookMove, { passive: false });
      look.addEventListener('touchend', lookEnd, { passive: false });
      look.addEventListener('touchcancel', lookEnd, { passive: false });
      look.addEventListener('mousedown', (e) => { lookStart(e); window.addEventListener('mousemove', lookMove); window.addEventListener('mouseup', function up(ev) { lookEnd(ev); window.removeEventListener('mousemove', lookMove); window.removeEventListener('mouseup', up); }); });
    }

    // --- action buttons ---
    if (cluster) {
      cluster.querySelectorAll('.ab').forEach((btn) => {
        const key = btn.dataset.key;
        const down = (e) => {
          e.preventDefault(); e.stopPropagation();
          if (!this._held[key]) this._queue.push(key);
          this._held[key] = true;
          btn.classList.add('press');
          btn.dispatchEvent(new CustomEvent('abdown', { bubbles: true }));
        };
        const up = (e) => {
          if (e) { e.preventDefault(); e.stopPropagation(); }
          this._held[key] = false;
          btn.classList.remove('press');
        };
        btn.addEventListener('touchstart', down, { passive: false });
        btn.addEventListener('touchend', up, { passive: false });
        btn.addEventListener('touchcancel', up, { passive: false });
        btn.addEventListener('mousedown', (e) => { down(e); const u = () => { up(); window.removeEventListener('mouseup', u); }; window.addEventListener('mouseup', u); });
      });
    }
    this._bindExtras();
    this._bindKeyboard();
  }

  _bindExtras() {
    const lock = document.getElementById('btn-lock');
    const lock2 = document.getElementById('btn-lock2');
    const sw = document.getElementById('btn-switch');
    const mp = document.getElementById('btn-map');
    const pz = document.getElementById('btn-pause');
    const on = (el, key) => el && el.addEventListener('click', (e) => { e.stopPropagation(); this._queue.push(key); });
    on(lock, 'lock'); on(lock2, 'lock'); on(sw, 'switch'); on(mp, 'map'); on(pz, 'pause');
  }

  _joyMove(cx, cy, radius) {
    let dx = (cx - this._joyOrigin.x) / radius;
    let dy = (cy - this._joyOrigin.y) / radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    const dead = 0.16;
    const m = Math.hypot(dx, dy);
    if (m < dead) { this.move.x = 0; this.move.y = 0; }
    else {
      const k = (m - dead) / (1 - dead) / m;
      this.move.x = dx * k;
      this.move.y = -dy * k;
    }
    if (this.el.knob) {
      const max = radius * 0.62;
      const cl = Math.min(1, m);
      this.el.knob.style.transform = `translate(${(dx / (m || 1)) * cl * max}px, ${(dy / (m || 1)) * cl * max}px)`;
    }
  }

  _bindKeyboard() {
    const keyMap = {
      KeyJ: 'attack', KeyK: 'heavy', Space: 'jump', ShiftLeft: 'dodge', ShiftRight: 'dodge',
      Digit1: 'skill1', Digit2: 'skill2', Digit3: 'skill3', KeyR: 'ultimate',
      KeyQ: 'lock', Tab: 'switch', Escape: 'pause', KeyM: 'map', KeyE: 'interact',
    };
    this._keys = Object.create(null);
    const heldOnly = { KeyF: 'block' };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const a = keyMap[e.code];
      if (a) { e.preventDefault(); if (!this._held[a]) this._queue.push(a); this._held[a] = true; }
      const h = heldOnly[e.code];
      if (h) { e.preventDefault(); this._held[h] = true; }
      this._keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      const a = keyMap[e.code];
      if (a) { this._held[a] = false; }
      const h = heldOnly[e.code];
      if (h) { this._held[h] = false; }
      this._keys[e.code] = false;
    });
    window.addEventListener('blur', () => { this._keys = Object.create(null); this._held = Object.create(null); });

    // mouse-look on the canvas itself (desktop)
    const canvas = document.getElementById('gl');
    if (canvas) {
      canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0) { this._queue.push('attack'); this._held.attack = true; }
        if (e.button === 2) { this._queue.push('heavy'); this._held.heavy = true; }
      });
      window.addEventListener('mouseup', () => { this._held.attack = false; this._held.heavy = false; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  /** keyboard WASD added into the move vector each frame */
  pollKeyboard() {
    const k = this._keys;
    if (!k) return;
    let x = 0, y = 0;
    if (k.KeyW || k.ArrowUp) y += 1;
    if (k.KeyS || k.ArrowDown) y -= 1;
    if (k.KeyA || k.ArrowLeft) x -= 1;
    if (k.KeyD || k.ArrowRight) x += 1;
    if (x || y) {
      const l = Math.hypot(x, y);
      this.move.x = x / l; this.move.y = y / l; this.moveActive = true;
    } else if (this._joyId === null) {
      this.move.x = 0; this.move.y = 0; this.moveActive = false;
    }
    // mouse delta look
    if (this._mouseLook) { this.look.x += this._mouseLook.x; this.look.y += this._mouseLook.y; this._mouseLook = null; }
  }
}

export { ACTIONS };
