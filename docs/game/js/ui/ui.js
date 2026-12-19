// ============================================================
// ui.js — every DOM surface: screens, HUD, damage numbers,
//          minimap, boss bars, modals (inventory / skills /
//          quests / settings / pause), toasts.
// ============================================================
import * as THREE from '../../vendor/three.module.js';
import { clamp, clamp01, lerp, fmt, roman, TAU } from '../core/util.js';
import { PRESETS, PRESET_ORDER } from '../core/quality.js';
import { HEROES, HERO_BY_ID, heroStatsAt, isHeroUnlocked } from '../data/heroes.js';
import { ELEMENTS } from '../data/elements.js';
import { KINGDOMS } from '../data/kingdoms.js';
import { QUESTS } from '../data/quests.js';
import { ENEMIES } from '../data/enemies.js';
import { BOSSES } from '../data/bosses.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

const ELEMENT_CSS = {
  fire: 'var(--fire)', ice: 'var(--ice)', lightning: 'var(--thunder)', water: 'var(--ocean)',
  wind: '#9fffe0', earth: '#d8b878', nature: 'var(--nature)', shadow: 'var(--shadow)',
  light: 'var(--light)', plasma: 'var(--plasma)', crystal: 'var(--crystal)',
  gravity: 'var(--gravity)', bloodmoon: 'var(--bloodmoon)', cosmic: 'var(--cosmic)',
  dragon: 'var(--dragon)', physical: '#dfe3ee',
};

const STATUS_COLOR = {
  freeze: '#8fe3ff', root: '#7dff9b', slow: '#a78bfa', dot: '#ff7a8a',
  burn: '#ff7a2f', shock: '#ffe45c', pull: '#c07dff', lift: '#9fffe0',
};

export class UI {
  constructor(ctx) {
    this.ctx = ctx;
    this.doms = {};
    this.screen = 'loading';
    this.modalOpen = false;
    this.modalTab = null;
    this.modalTabs = [];
    this.modalRender = null;
    this.announceTimer = 0;
    this.hintTimer = 0;
    this.comboShown = 0;
    this.lockTarget = null;
    this.boss = null;
    this.dnums = [];
    this.toasts = [];
    this.minimapT = 0;
    this.charSel = null;
    this.mapSel = 'fire';
    this.settingsOpen = false;
    this._lastHudT = 0;

    const ids = [
      'screen-loading', 'screen-menu', 'screen-chars', 'screen-map', 'screen-modes', 'screen-game',
      'load-fill', 'load-msg', 'menu-list', 'menu-continue-hint', 'menu-particles',
      'char-grid', 'char-detail', 'char-progress', 'map-canvas', 'map-side', 'map-progress', 'modes-grid',
      'hud-portrait', 'hud-name', 'hud-level', 'hud-hp', 'hud-hp-txt', 'hud-mp', 'hud-mp-txt', 'hud-xp',
      'quest-tracker', 'combo', 'combo-x', 'target-info', 'target-name', 'target-hp',
      'boss-bar', 'boss-name', 'boss-hp', 'boss-phase', 'announce', 'announce-title', 'announce-sub',
      'dmg-layer', 'status-row', 'hint-bar', 'crosshair', 'fps', 'minimap', 'minimap-zone',
      'modal', 'modal-card', 'modal-title', 'modal-close', 'modal-tabs', 'modal-body', 'modal-foot',
      'wipe', 'wipe-text', 'toasts', 'kill-flash', 'controls', 'btn-lock', 'btn-lock2',
      'cd-layer', 'action-cluster',
    ];
    for (const id of ids) this.doms[id] = $(id);
    this.D = this.doms;

    this._bindMenu();
    this._bindBack();
    this._bindModal();
    this._buildMenuParticles();
  }

  // =======================================================
  //  screens
  // =======================================================
  setScreen(name) {
    this.screen = name;
    for (const s of ['loading', 'menu', 'chars', 'map', 'modes', 'game']) {
      const n = $('screen-' + s);
      if (n) n.classList.toggle('active', s === name);
    }
    if (name !== 'game') this.closeModal();
  }

  loading(pct, msg) {
    if (this.D['load-fill']) this.D['load-fill'].style.width = Math.round(pct * 100) + '%';
    if (msg && this.D['load-msg']) this.D['load-msg'].textContent = msg;
  }

  _bindMenu() {
    const list = this.D['menu-list'];
    if (list) list.addEventListener('click', (e) => {
      const b = e.target.closest('.menu-btn');
      if (!b) return;
      this.ctx.audio.play('uiClick');
      this.ctx.onMenuAction?.(b.dataset.act);
    });
  }

  _bindBack() {
    document.querySelectorAll('[data-back]').forEach((b) => {
      b.addEventListener('click', () => {
        this.ctx.audio.play('uiBack');
        this.ctx.onMenuAction?.('back:' + b.dataset.back);
      });
    });
  }

  _bindModal() {
    const c = this.D['modal-close'];
    if (c) c.addEventListener('click', () => { this.ctx.audio.play('uiBack'); this.closeModal(); });
    const m = this.D.modal;
    if (m) m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); });
    const tabs = this.D['modal-tabs'];
    if (tabs) tabs.addEventListener('click', (e) => {
      const b = e.target.closest('.mtab');
      if (!b) return;
      this.ctx.audio.play('uiClick');
      this.showModalTab(b.dataset.tab);
    });
  }

  _buildMenuParticles() {
    const box = this.D['menu-particles'];
    if (!box) return;
    for (let i = 0; i < 26; i++) {
      const s = document.createElement('i');
      s.style.left = Math.random() * 100 + '%';
      s.style.animationDuration = (5 + Math.random() * 8) + 's';
      s.style.animationDelay = (-Math.random() * 10) + 's';
      s.style.opacity = 0;
      box.appendChild(s);
    }
  }

  refreshMenu(save) {
    const hint = this.D['menu-continue-hint'];
    if (hint) hint.textContent = save?.exists() ? 'Level ' + (save.state.level || 1) + ' · ' + (HERO_BY_ID[save.state.hero]?.name || 'Hero') : 'No save found';
    const cont = document.querySelector('.menu-btn[data-act="continue"]');
    if (cont) cont.disabled = !save?.exists();
  }

  // =======================================================
  //  character select
  // =======================================================
  buildCharSelect(state) {
    const grid = this.D['char-grid'];
    const detail = this.D['char-detail'];
    if (!grid) return;
    if (!this.charSel) this.charSel = state.hero || 'kael';
    grid.innerHTML = '';
    let unlocked = 0;
    for (const h of HEROES) {
      const ok = isHeroUnlocked(h, state);
      if (ok) unlocked++;
      const c = el('button', 'char-card' + (ok ? '' : ' locked') + (h.id === this.charSel ? ' sel' : ''));
      c.style.setProperty('--cc', ELEMENT_CSS[h.element] || '#f5d67b');
      c.dataset.id = h.id;
      c.innerHTML = `<div class="glyph">${h.glyph || '✦'}</div><b>${h.name}</b><small>${h.title}</small>` +
        (ok ? '' : '<span class="lock">🔒 ' + (h.unlock?.level ? 'Lv ' + h.unlock.level : '??') + '</span>');
      c.addEventListener('click', () => {
        this.ctx.audio.play('uiClick');
        if (!ok) { this.toast('Locked — reach level ' + (h.unlock?.level || '?'), 'err'); return; }
        this.charSel = h.id;
        this.buildCharSelect(state);
      });
      grid.appendChild(c);
    }
    const prog = this.D['char-progress'];
    if (prog) prog.textContent = unlocked + ' / ' + HEROES.length + ' UNLOCKED';

    const h = HERO_BY_ID[this.charSel] || HEROES[0];
    const lv = state.heroLevels?.[h.id] || state.level || 1;
    const s = heroStatsAt(h, lv);
    const el1 = ELEMENTS[h.element];
    detail.style.setProperty('--cc', ELEMENT_CSS[h.element]);
    detail.innerHTML = `
      <div class="cd-top">
        <div class="cd-avatar">${h.glyph || '✦'}</div>
        <div style="min-width:0">
          <div class="cd-name">${h.name}</div>
          <div class="cd-role">${h.title} · ${h.role}</div>
          <div class="cd-quote">“${h.quote}”</div>
        </div>
      </div>
      <div class="cd-stats">
        <div class="stat"><span>HP</span><b>${s.hp}</b></div>
        <div class="stat"><span>MP</span><b>${s.mp}</b></div>
        <div class="stat"><span>ATK</span><b>${s.atk}</b></div>
        <div class="stat"><span>DEF</span><b>${s.def}</b></div>
        <div class="stat"><span>SPD</span><b>${s.spd}</b></div>
        <div class="stat"><span>CRIT</span><b>${Math.round(s.crit * 100)}%</b></div>
        <div class="stat"><span>CRIT DMG</span><b>${Math.round(s.critDmg * 100)}%</b></div>
        <div class="stat"><span>LEVEL</span><b>${lv}</b></div>
      </div>
      <div class="cd-elems">
        <span class="chip" style="color:${ELEMENT_CSS[h.element]}">${el1?.icon || ''} ${el1?.name || h.element}</span>
        ${h.element2 ? `<span class="chip" style="color:${ELEMENT_CSS[h.element2]}">${ELEMENTS[h.element2]?.icon || ''} ${ELEMENTS[h.element2]?.name || h.element2}</span>` : ''}
        <span class="chip" style="color:var(--gold)">${h.weapon}</span>
      </div>
      <div class="cd-abilities">${Object.values(el1?.abilities || {}).map((a) =>
        `<div class="ab-card" style="--cc:${ELEMENT_CSS[h.element]}"><b>${a.name}</b><small>${a.desc || ''}</small></div>`).join('')}</div>
      <div class="cd-actions">
        <button class="big-btn" id="cd-select">SELECT HERO</button>
        <button class="big-btn ghost" id="cd-lore">LORE</button>
      </div>
      <div id="cd-lore-body" style="display:none;font-size:11.5px;line-height:1.65;color:#cfcbf0;margin-top:12px">${h.lore}</div>`;
    detail.querySelector('#cd-select')?.addEventListener('click', () => {
      this.ctx.audio.play('confirm');
      this.ctx.onHeroChosen?.(h.id);
    });
    detail.querySelector('#cd-lore')?.addEventListener('click', () => {
      const b = detail.querySelector('#cd-lore-body');
      b.style.display = b.style.display === 'none' ? 'block' : 'none';
      this.ctx.audio.play('uiClick');
    });
  }

  // =======================================================
  //  world map
  // =======================================================
  buildWorldMap(state) {
    const canvas = this.D['map-canvas'];
    const side = this.D['map-side'];
    if (!canvas) return;
    const prog = this.D['map-progress'];
    if (prog) prog.textContent = (state.unlockedKingdoms?.length || 1) + ' / 8 KINGDOMS';

    // fixed decorative layout for the 8 kingdoms
    const POS = {
      fire: [24, 62], ice: [70, 20], thunder: [46, 34], nature: [20, 32],
      ocean: [74, 68], shadow: [52, 74], sky: [86, 42], dragon: [40, 88],
    };
    canvas.innerHTML = '';
    // decorative background
    const bg = el('div', '', '');
    bg.style.cssText = 'position:absolute;inset:0;background:radial-gradient(ellipse at 40% 40%,rgba(245,214,123,.09),transparent 60%),repeating-linear-gradient(60deg,rgba(255,255,255,.02) 0 2px,transparent 2px 26px);border-radius:10px;border:1px solid var(--line)';
    canvas.appendChild(bg);
    // connecting lines
    const order = ['fire', 'thunder', 'ice', 'nature', 'sky', 'ocean', 'shadow', 'dragon'];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none');
    for (let i = 0; i < order.length - 1; i++) {
      const a = POS[order[i]], b = POS[order[i + 1]];
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', a[0] + '%'); line.setAttribute('y1', a[1] + '%');
      line.setAttribute('x2', b[0] + '%'); line.setAttribute('y2', b[1] + '%');
      line.setAttribute('stroke', 'rgba(245,214,123,.3)');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('stroke-dasharray', '5 6');
      svg.appendChild(line);
    }
    canvas.appendChild(svg);

    for (const id of Object.keys(KINGDOMS)) {
      const k = KINGDOMS[id];
      const unlocked = (state.unlockedKingdoms || ['fire']).includes(id);
      const cleared = (state.clearedKingdoms || []).includes(id);
      const n = el('div', 'map-node' + (unlocked ? '' : ' locked') + (id === this.mapSel ? ' sel' : ''));
      n.style.left = POS[id][0] + '%';
      n.style.top = POS[id][1] + '%';
      n.style.setProperty('--nc', k.palette?.accent || '#f5d67b');
      n.innerHTML = `<div class="disc">${unlocked ? (cleared ? '✔' : k.icon || '◈') : '🔒'}</div>
        <b>${k.name.replace('Kingdom of ', '')}</b>
        <small>Lv ${k.unlockLevel}+</small>
        ${cleared ? '<span class="prog">CLEARED</span>' : ''}`;
      n.addEventListener('click', () => {
        this.ctx.audio.play('uiClick');
        this.mapSel = id;
        this.buildWorldMap(state);
      });
      canvas.appendChild(n);
    }

    const k = KINGDOMS[this.mapSel] || KINGDOMS.fire;
    const unlocked = (state.unlockedKingdoms || ['fire']).includes(k.id);
    const mainQ = Object.values(QUESTS).find((q) => q.type === 'main' && q.kingdom === k.id);
    side.innerHTML = `
      <div class="ms-name">${k.name}</div>
      <div class="ms-tag">${k.tagline}</div>
      <div class="ms-desc">${k.desc}</div>
      <div class="ms-rows">
        <div class="ms-row"><span>Recommended level</span><b>${k.unlockLevel}+</b></div>
        <div class="ms-row"><span>Biome</span><b>${k.biome}</b></div>
        <div class="ms-row"><span>Enemies</span><b>${(k.enemies || []).length}</b></div>
        <div class="ms-row"><span>Boss</span><b>${BOSSES[k.boss]?.name || k.boss}</b></div>
        <div class="ms-row"><span>Structure</span><b>${(k.structures || [])[0] || '—'}</b></div>
        <div class="ms-row"><span>Main quest</span><b>${mainQ ? mainQ.title : '—'}</b></div>
      </div>
      <div class="ms-weather">☁ ${k.weather} · ${k.hasWater ? 'water' : 'arid'}</div>
      <div class="cd-actions">
        <button class="big-btn" id="map-go" ${unlocked ? '' : 'disabled'}>${unlocked ? 'TRAVEL' : 'LOCKED'}</button>
      </div>`;
    side.querySelector('#map-go')?.addEventListener('click', () => {
      this.ctx.audio.play('portal');
      this.ctx.onTravel?.(k.id);
    });
  }

  // =======================================================
  //  game modes
  // =======================================================
  buildModes(state) {
    const grid = this.D['modes-grid'];
    if (!grid) return;
    const MODES = [
      { id: 'story', icon: '📖', name: 'Story Campaign', desc: 'Eight kingdoms, one falling god. Follow the main quest chain from the Ashen Caldera to the Hoard Vault.', tag: '8 CHAPTERS' },
      { id: 'bossRush', icon: '👑', name: 'Boss Rush', desc: 'All ten bosses back to back with no healing between them. Your build is the only thing you carry.', tag: '10 BOSSES' },
      { id: 'arena', icon: '⚔', name: 'Endless Arena', desc: 'Wave after wave in the Ashen Coliseum. Every five waves an elite arrives. How long can you hold?', tag: 'ENDLESS' },
      { id: 'survival', icon: '🔥', name: 'Survival', desc: 'Ten minutes, one life, escalating enemy levels. Loot drops are doubled.', tag: '10 MIN' },
      { id: 'dungeon', icon: '🗝', name: 'Kingdom Dungeons', desc: 'Procedural interiors beneath each kingdom — traps, puzzles, a chest and a mini-boss.', tag: 'ROGUELITE' },
      { id: 'challenge', icon: '🌟', name: 'Elemental Challenge', desc: 'Fixed loadout, one element only, modifiers stacked against you. Pure skill check.', tag: 'DAILY' },
      { id: 'training', icon: '🎯', name: 'Training Grounds', desc: 'Practice every ability against passive dummies with cooldowns reset on demand.', tag: 'SAFE' },
    ];
    grid.innerHTML = '';
    for (const m of MODES) {
      const rec = state.modeRecords?.[m.id];
      const c = el('button', 'mode-card');
      c.innerHTML = `<div class="mi">${m.icon}</div><b>${m.name}</b><p>${m.desc}</p>
        <span class="badge">${m.tag}</span>
        ${rec ? `<div class="ms-rows"><div class="ms-row"><span>Best</span><b>${rec}</b></div></div>` : ''}`;
      c.addEventListener('click', () => {
        this.ctx.audio.play('confirm');
        this.ctx.onModeChosen?.(m.id);
      });
      grid.appendChild(c);
    }
  }

  // =======================================================
  //  HUD
  // =======================================================
  setHeroChip(hero) {
    if (!hero) return;
    const d = this.D;
    const col = ELEMENT_CSS[hero.element] || '#f5d67b';
    if (d['hud-portrait']) {
      d['hud-portrait'].textContent = hero.def?.glyph || hero.glyph || '✦';
      d['hud-portrait'].style.setProperty('--cc', col);
    }
    if (d['hud-name']) d['hud-name'].textContent = hero.name;
    // colour the skill buttons by element
    document.querySelectorAll('.ab-s1,.ab-s2,.ab-s3').forEach((b) => b.style.borderColor = col);
    const ult = document.querySelector('.ab-ult');
    if (ult) ult.style.borderColor = col;
    this.refreshAbilities(hero);
  }

  refreshAbilities(hero) {
    // put the ability name + cost on each button
    const map = { skill1: 's1', skill2: 's2', skill3: 's3' };
    const el1 = ELEMENTS[hero.element];
    if (!el1) return;
    for (const [key, slot] of Object.entries(map)) {
      const btn = document.querySelector(`.ab[data-key="${key}"]`);
      const ab = el1.abilities[slot];
      if (btn && ab) {
        let cost = btn.querySelector('.cost');
        if (ab.cost) {
          if (!cost) { cost = el('span', 'cost'); btn.appendChild(cost); }
          cost.textContent = ab.cost;
        } else if (cost) cost.remove();
        btn.title = ab.name + ' — ' + (ab.desc || '');
      }
    }
    const uBtn = document.querySelector('.ab[data-key="ultimate"]');
    if (uBtn) uBtn.title = el1.abilities.ult.name + ' — ' + (el1.abilities.ult.desc || '');
    // cooldown overlays
    for (const btn of document.querySelectorAll('.ab')) {
      if (!btn.querySelector('.cd')) btn.appendChild(el('span', 'cd'));
      const cd = btn.querySelector('.cd');
      cd.style.display = 'none';
    }
  }

  updateHud(dt) {
    const ctx = this.ctx;
    const p = ctx.player;
    const d = this.D;
    if (!p) return;
    const hpK = clamp01(p.hp / p.maxHp);
    const mpK = clamp01(p.mp / p.maxMp);
    const xpK = clamp01((ctx.state.xp || 0) / ctx.xpToNext);
    if (d['hud-hp']) d['hud-hp'].style.width = (hpK * 100).toFixed(1) + '%';
    if (d['hud-hp-txt']) d['hud-hp-txt'].textContent = Math.ceil(p.hp) + '/' + p.maxHp;
    if (d['hud-mp']) d['hud-mp'].style.width = (mpK * 100).toFixed(1) + '%';
    if (d['hud-mp-txt']) d['hud-mp-txt'].textContent = Math.floor(p.mp) + '/' + p.maxMp;
    if (d['hud-xp']) d['hud-xp'].style.width = (xpK * 100).toFixed(1) + '%';
    if (d['hud-level']) d['hud-level'].textContent = 'Lv ' + ctx.state.level;
    if (d.fps) d.fps.textContent = (ctx.engine?.fps || 60) + ' fps';

    // ability cooldowns
    const abilities = ELEMENTS[p.element]?.abilities;
    if (abilities) {
      const slots = { attack: abilities.basic, heavy: abilities.heavy, skill1: abilities.s1, skill2: abilities.s2, skill3: abilities.s3, ultimate: abilities.ult };
      for (const [key, ab] of Object.entries(slots)) {
        const btn = document.querySelector(`.ab[data-key="${key}"]`);
        if (!btn) continue;
        let cd = btn.querySelector('.cd');
        if (!cd) { cd = el('span', 'cd'); btn.appendChild(cd); }
        const cdT = key === 'attack' || key === 'heavy' ? 0 : (p.cds[ab.id] || 0);
        const ready = cdT <= 0;
        cd.style.display = ready ? 'none' : 'grid';
        if (!ready) cd.textContent = cdT > 9.9 ? Math.ceil(cdT) : cdT.toFixed(1);
        btn.classList.toggle('ready', key === 'ultimate' && p.ultCharge >= 100);
        if (key === 'ultimate') {
          btn.style.setProperty('--charge', p.ultCharge + '%');
          btn.style.filter = p.ultCharge >= 100 ? 'none' : `grayscale(${(1 - p.ultCharge / 100).toFixed(2)}) brightness(${(0.6 + p.ultCharge / 250).toFixed(2)})`;
        }
        // mana affordability
        if (ab && ab.cost) btn.style.opacity = p.mp < ab.cost ? '0.5' : '1';
      }
    }

    // target info
    const t = ctx.combat?.lockTarget;
    if (d['target-info']) {
      if (t && t.alive && !t.boss) {
        d['target-info'].classList.add('on');
        if (d['target-name']) d['target-name'].textContent = t.name;
        if (d['target-hp']) d['target-hp'].style.width = (clamp01(t.hp / t.maxHp) * 100).toFixed(1) + '%';
      } else d['target-info'].classList.remove('on');
    }

    // boss bar
    if (this.boss && d['boss-bar']) {
      const b = this.boss;
      if (d['boss-hp']) d['boss-hp'].style.width = (clamp01(b.hp / b.maxHp) * 100).toFixed(2) + '%';
      if (d['boss-phase']) d['boss-phase'].textContent = (b.phase?.name || 'Phase I') + (b.enraged ? ' · ENRAGED' : '');
      d['boss-bar'].classList.toggle('on', b.alive && b.active);
    }

    // combo
    const combo = ctx.combat?.combo || 0;
    if (combo !== this.comboShown) {
      this.comboShown = combo;
      if (d['combo-x']) d['combo-x'].textContent = combo;
      if (d.combo) d.combo.classList.toggle('on', combo >= 3);
    }

    // status chips
    this.refreshStatus();

    // quest tracker
    this.updateQuestTracker();

    // cooldown / announce timers
    if (this.announceTimer > 0) {
      this.announceTimer -= dt;
      if (this.announceTimer <= 0) this.D.announce?.classList.remove('on');
    }
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) this.D['hint-bar']?.classList.remove('on');
    }

    // damage numbers
    this.updateDnums(dt);

    // minimap (throttled)
    this.minimapT -= dt;
    if (this.minimapT <= 0) { this.minimapT = 0.1; this.drawMinimap(); }

    // low hp vignette
    ctx.engine?.lowHp(hpK < 0.32 ? (0.32 - hpK) / 0.32 : 0);
  }

  updateQuestTracker() {
    const box = this.D['quest-tracker'];
    if (!box) return;
    const ctx = this.ctx;
    const q = ctx.activeQuest;
    if (!q) { box.innerHTML = ''; return; }
    const def = q.def || q;
    const steps = def.steps || [];
    const step = steps[q.stepIndex || 0] || steps[steps.length - 1];
    const done = q.progress || 0;
    const need = (step && step.count) || 1;
    box.innerHTML = `<b>${def.type === 'main' ? '✦ MAIN QUEST' : '◈ SIDE QUEST'} · ${def.title}</b>
      <s>${step ? step.text : def.summary || ''}</s>${need > 1 ? ` <em>${Math.min(done, need)}/${need}</em>` : ''}`;
  }

  // =======================================================
  //  damage numbers
  // =======================================================
  damageNumber(target, amount, color = '#fff', crit = false, heal = false) {
    const layer = this.D['dmg-layer'];
    if (!layer || !target) return;
    if (this.ctx.settings && this.ctx.settings.dmgNums === false) return;
    const cam = this.ctx.camera;
    if (!cam) return;
    const v = new THREE.Vector3(
      target.pos.x + (Math.random() - 0.5) * (target.radius || 0.6) * 1.6,
      target.pos.y + (target.height || 1.8) * (0.55 + Math.random() * 0.35),
      target.pos.z + (Math.random() - 0.5) * (target.radius || 0.6) * 1.6
    );
    v.project(cam);
    if (v.z > 1) return;
    const w = layer.clientWidth, h = layer.clientHeight;
    const x = (v.x * 0.5 + 0.5) * w;
    const y = (-v.y * 0.5 + 0.5) * h;
    if (x < -80 || x > w + 80 || y < -60 || y > h + 60) return;

    const n = el('div', 'dnum' + (crit ? ' crit' : '') + (heal ? ' heal' : '') + (target === this.ctx.player ? ' player' : ''));
    n.textContent = heal ? '+' + amount : (crit ? amount + '!' : amount);
    n.style.left = x + 'px';
    n.style.top = y + 'px';
    if (color && color !== '#ffffff') n.style.color = color;
    layer.appendChild(n);
    const dx = (Math.random() - 0.5) * 70;
    const anim = n.animate([
      { transform: 'translate(-50%,-50%) translate(0,0) scale(.6)', opacity: 0 },
      { transform: `translate(-50%,-50%) translate(${dx * 0.35}px,-38px) scale(1.15)`, opacity: 1, offset: 0.22 },
      { transform: `translate(-50%,-50%) translate(${dx}px,-88px) scale(${crit ? 1.05 : 0.92})`, opacity: 0 },
    ], { duration: crit ? 1050 : 780, easing: 'cubic-bezier(.2,.7,.3,1)' });
    anim.onfinish = () => n.remove();
    // hard cap
    if (layer.childElementCount > 70) layer.firstChild?.remove();
  }

  updateDnums() { /* handled by WAAPI */ }

  // =======================================================
  //  announce / status / hint / toasts
  // =======================================================
  announce(title, sub = '', dur = 1.6) {
    const a = this.D.announce;
    if (!a) return;
    if (this.D['announce-title']) this.D['announce-title'].textContent = title;
    if (this.D['announce-sub']) this.D['announce-sub'].textContent = sub;
    a.classList.remove('on');
    void a.offsetWidth;
    a.classList.add('on');
    this.announceTimer = dur;
    this.ctx.audio.play('announce', { vol: 0.55 });
  }

  status(text) {
    if (!text) return;
    const row = this.D['status-row'];
    if (!row) return;
    const key = text.toLowerCase();
    let chip = [...row.children].find((c) => c.dataset.k === key);
    if (!chip) {
      chip = el('div', 'status-chip', text);
      chip.dataset.k = key;
      row.appendChild(chip);
      setTimeout(() => chip.remove(), 2600);
      if (row.children.length > 5) row.firstChild.remove();
    } else {
      chip.style.animation = 'none';
      void chip.offsetWidth;
      chip.style.animation = '';
    }
  }

  refreshStatus() {
    const row = this.D['status-row'];
    const p = this.ctx.player;
    if (!row || !p) return;
    if (!p.statuses) { if (row.childElementCount) row.innerHTML = ''; return; }
    const want = new Set();
    for (const s of p.statuses) {
      const label = s.type.toUpperCase() + (s.power && s.type === 'slow' ? ' ' + Math.round(s.power * 100) + '%' : '');
      want.add(label + '|' + s.type);
    }
    // keep non-status chips (handled by status()) — only prune our own
    for (const c of [...row.children]) {
      if (c.dataset.st && !want.has(c.dataset.st)) c.remove();
    }
    for (const key of want) {
      const [label, type] = key.split('|');
      if ([...row.children].some((c) => c.dataset.st === key)) continue;
      const chip = el('div', 'status-chip', label);
      chip.dataset.st = key;
      chip.style.color = STATUS_COLOR[type] || '#fff';
      row.appendChild(chip);
      if (row.children.length > 6) row.firstChild.remove();
    }
  }

  hint(text, dur = 2.2) {
    const h = this.D['hint-bar'];
    if (!h) return;
    h.textContent = text;
    h.classList.add('on');
    this.hintTimer = dur;
  }

  toast(text, cls = '') {
    const box = this.D.toasts;
    if (!box) return;
    const t = el('div', 'toast ' + cls, text);
    box.appendChild(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 380); }, 2400);
  }

  setCombo(n) {
    if (this.D['combo-x']) this.D['combo-x'].textContent = n;
    if (this.D.combo) this.D.combo.classList.toggle('on', n >= 3);
    this.comboShown = n;
  }

  setLock(t) {
    this.lockTarget = t;
    this.D['btn-lock']?.classList.toggle('on', !!t);
    this.D['btn-lock2']?.classList.toggle('on', !!t);
    this.D.crosshair?.classList.toggle('on', !!t);
    if (t) this.hint('Locked on: ' + t.name, 1.2);
  }

  hitFlash() {
    const v = document.querySelector('.hit-vignette') || (() => {
      const n = el('div', 'hit-vignette');
      document.body.appendChild(n);
      return n;
    })();
    v.classList.add('on');
    clearTimeout(this._hitTo);
    this._hitTo = setTimeout(() => v.classList.remove('on'), 140);
  }

  killFlash(gold) {
    const k = this.D['kill-flash'];
    if (!k) return;
    k.classList.toggle('gold', !!gold);
    k.classList.add('on');
    clearTimeout(this._killTo);
    this._killTo = setTimeout(() => k.classList.remove('on'), 220);
  }

  // =======================================================
  //  boss UI
  // =======================================================
  showBoss(b) {
    this.boss = b;
    if (this.D['boss-name']) this.D['boss-name'].textContent = b.name.toUpperCase();
    this.D['boss-bar']?.classList.add('on');
  }
  hideBoss() {
    this.boss = null;
    this.D['boss-bar']?.classList.remove('on');
  }
  bossIntro(intro) {
    this.announce(intro.title, intro.sub || '', intro.duration || 3.2);
  }
  bossIntroEnd() { /* announce already fading */ }

  // =======================================================
  //  minimap
  // =======================================================
  drawMinimap() {
    const cv = this.D.minimap;
    const ctx = this.ctx;
    if (!cv || !ctx.player) return;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const R = W / 2;
    const range = 78;
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath(); g.arc(R, R, R, 0, TAU); g.clip();

    // background disc
    const grad = g.createRadialGradient(R, R, 0, R, R, R);
    grad.addColorStop(0, 'rgba(16,18,32,.95)');
    grad.addColorStop(1, 'rgba(5,6,12,.95)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    const yaw = ctx.cameraRig?.yaw || 0;
    const px = ctx.player.pos.x, pz = ctx.player.pos.z;
    const rot = (dx, dz) => {
      // rotate world so the player's facing points up
      const c = Math.cos(-yaw), s = Math.sin(-yaw);
      return [dx * c - dz * s, dx * s + dz * c];
    };
    const toMap = (wx, wz) => {
      const [rx, rz] = rot(wx - px, wz - pz);
      const k = (range * 2) / (range * 2); // 1:1 world-to-map within `range`
      return [R + (rx / range) * R, R + (rz / range) * R];
    };

    // grid
    g.strokeStyle = 'rgba(245,214,123,.10)';
    g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      const a = toMap(px + i * 40, pz - 200), b = toMap(px + i * 40, pz + 200);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      const c = toMap(px - 200, pz + i * 40), d = toMap(px + 200, pz + i * 40);
      g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.stroke();
    }

    // terrain hint: sample a few points for water / structures
    if (ctx.terrain) {
      g.fillStyle = 'rgba(60,120,190,.25)';
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        for (let r = 10; r < range; r += 14) {
          const wx = px + Math.cos(a) * r, wz = pz + Math.sin(a) * r;
          if (ctx.terrain.heightAt(wx, wz) < (ctx.terrain.waterLevel ?? -99)) {
            const [mx, my] = toMap(wx, wz);
            g.fillRect(mx - 5, my - 5, 10, 10);
          }
        }
      }
    }

    // structures
    if (ctx.environment) {
      for (const s of ctx.environment.structures || []) {
        const [mx, my] = toMap(s.pos.x, s.pos.z);
        if (mx < -10 || mx > W + 10 || my < -10 || my > H + 10) continue;
        g.fillStyle = 'rgba(200,200,215,.8)';
        g.fillRect(mx - 4, my - 4, 8, 8);
      }
      for (const p of ctx.environment.portals || []) {
        const [mx, my] = toMap(p.pos.x, p.pos.z);
        if (mx < -10 || mx > W + 10 || my < -10 || my > H + 10) continue;
        g.strokeStyle = '#f5d67b'; g.lineWidth = 2;
        g.beginPath(); g.arc(mx, my, 5, 0, TAU); g.stroke();
      }
    }

    // enemies
    for (const e of ctx.enemies || []) {
      if (!e.alive) continue;
      const [mx, my] = toMap(e.pos.x, e.pos.z);
      if (mx < -6 || mx > W + 6 || my < -6 || my > H + 6) continue;
      g.fillStyle = e.boss ? '#ff3b5a' : e.tier === 'common' ? '#ff8a5c' : '#ffd76a';
      const r = e.boss ? 5 : e.tier === 'common' ? 2.5 : 3.6;
      g.beginPath(); g.arc(mx, my, r, 0, TAU); g.fill();
      if (e.boss) { g.strokeStyle = 'rgba(255,59,90,.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(mx, my, r + 3 + Math.sin(Date.now() / 160) * 2, 0, TAU); g.stroke(); }
    }

    // pickups
    for (const p of ctx.environment?.pickups || []) {
      if (!p.visible) continue;
      const [mx, my] = toMap(p.position.x, p.position.z);
      if (mx < -4 || mx > W + 4 || my < -4 || my > H + 4) continue;
      g.fillStyle = '#7dff9b';
      g.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }

    g.restore();

    // player arrow (always centred, pointing up)
    g.save();
    g.translate(R, R);
    g.fillStyle = '#f5d67b';
    g.strokeStyle = 'rgba(0,0,0,.8)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6);
    g.closePath(); g.fill(); g.stroke();
    g.restore();

    // north marker
    const [nx, ny] = (() => { const [a, b] = rot(0, -range); return [R + (a / range) * R, R + (b / range) * R]; })();
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center';
    g.fillText('N', nx, ny + 3);

    const zone = this.D['minimap-zone'];
    if (zone) zone.textContent = (KINGDOMS[ctx.state.lastKingdom]?.name || 'Kingdom').replace('Kingdom of ', '');
  }

  // =======================================================
  //  modal system
  // =======================================================
  openPause() {
    this.openModal({
      title: 'PAUSED',
      tabs: [],
      body: `<div class="pause-list">
        <button data-p="resume">▶ Resume</button>
        <button data-p="inventory">🎒 Inventory</button>
        <button data-p="skills">✦ Skills</button>
        <button data-p="quests">📖 Quests</button>
        <button data-p="settings">⚙ Settings</button>
        <button data-p="map">◈ World Map</button>
        <button data-p="save">💾 Save &amp; Quit to Menu</button>
        <button data-p="restart" class="danger">↻ Restart Kingdom</button>
      </div>`,
      foot: '',
      onClick: (e) => {
        const b = e.target.closest('[data-p]');
        if (!b) return;
        this.ctx.audio.play('uiClick');
        this.ctx.onPauseAction?.(b.dataset.p);
      },
    });
  }

  openModal(cfg) {
    this.modalOpen = true;
    this.modalTabs = cfg.tabs || [];
    this.modalRender = cfg.render || null;
    this.modalOnClick = cfg.onClick || null;
    this.modalFoot = cfg.foot || '';
    this.modalTab = cfg.active || (this.modalTabs[0]?.id ?? null);
    if (this.D['modal-title']) this.D['modal-title'].textContent = cfg.title || '';
    const tabsEl = this.D['modal-tabs'];
    if (tabsEl) {
      tabsEl.innerHTML = '';
      for (const t of this.modalTabs) {
        const b = el('button', 'mtab' + (t.id === this.modalTab ? ' on' : ''), t.label);
        b.dataset.tab = t.id;
        tabsEl.appendChild(b);
      }
      tabsEl.style.display = this.modalTabs.length ? 'flex' : 'none';
    }
    const body = this.D['modal-body'];
    if (body) {
      body.innerHTML = cfg.body || '';
      body.onclick = this.modalOnClick || null;
    }
    const foot = this.D['modal-foot'];
    if (foot) {
      foot.innerHTML = this.modalFoot;
      foot.onclick = cfg.onFoot || null;
    }
    this.D.modal?.classList.add('on');
    this.ctx.paused = true;
  }

  showModalTab(id) {
    this.modalTab = id;
    document.querySelectorAll('.mtab').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
    if (this.modalRender) {
      const body = this.D['modal-body'];
      body.innerHTML = this.modalRender(id);
      body.onclick = this.modalOnClick || null;
      const foot = this.D['modal-foot'];
      if (foot) foot.innerHTML = typeof this.modalFoot === 'function' ? this.modalFoot(id) : this.modalFoot;
      if (id === 'settings') this.bindRanges(body);
    }
  }

  closeModal() {
    if (!this.modalOpen) return;
    this.modalOpen = false;
    this.D.modal?.classList.remove('on');
    this.ctx.paused = false;
  }

  /** NPC conversation: shows one line at a time, then hands back to the game. */
  openDialogue(cfg) {
    const lines = cfg.lines || [];
    const esc = (v) => String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let i = 0;
    const paint = () => {
      const body = this.D['modal-body'];
      const line = lines[i] || { who: cfg.name, text: '' };
      if (body) {
        body.innerHTML =
          '<div class="dlg-who">' + esc(line.who || cfg.name) +
          (cfg.title ? '<em>' + esc(cfg.title) + '</em>' : '') + '</div>' +
          '<p class="dlg-line">' + esc(line.text) + '</p>';
      }
      const foot = this.D['modal-foot'];
      const btn = foot && foot.querySelector('button');
      if (btn) btn.textContent = i >= lines.length - 1 ? 'FAREWELL' : 'CONTINUE ▸';
    };
    this.openModal({
      title: '💬 CONVERSATION',
      body: '',
      foot: '<button class="big-btn">CONTINUE ▸</button>',
      onFoot: (e) => {
        if (!e.target.closest('button')) return;
        i++;
        if (i >= lines.length) {
          this.closeModal();
          this.ctx.audio?.play('uiBack');
          cfg.onDone?.();
          return;
        }
        this.ctx.audio?.play('uiClick');
        paint();
      },
    });
    paint();
  }

  // ---------- in-game tabs ----------
  openGameMenu() {
    const ctx = this.ctx;
    this.openModal({
      title: 'PAUSED',
      active: 'inventory',
      tabs: [
        { id: 'inventory', label: '🎒 INVENTORY' },
        { id: 'skills', label: '✦ SKILLS' },
        { id: 'quests', label: '📖 QUESTS' },
        { id: 'stats', label: '📊 STATS' },
        { id: 'settings', label: '⚙ SETTINGS' },
      ],
      render: (id) => this.renderTab(id),
      foot: (id) => (id === 'settings' ? '<button class="big-btn" data-f="apply">APPLY</button>' : '<button class="big-btn ghost" data-f="resume">RESUME</button>'),
      onFoot: (e) => {
        const b = e.target.closest('[data-f]');
        if (!b) return;
        this.ctx.audio.play('uiClick');
        if (b.dataset.f === 'resume') this.closeModal();
        else this.applySettings(true);
      },
      onClick: (e) => this.modalClick(e),
    });
  }

  renderTab(id) {
    const ctx = this.ctx;
    const state = ctx.state;
    if (id === 'inventory') {
      const inv = state.inventory || [];
      if (!inv.length) return '<div style="color:var(--dim);font-size:12px;padding:20px;text-align:center">Your pack is empty.<br>Enemies and chests drop materials and gear.</div>';
      return `<div class="grid-items">${inv.map((it) => `
        <div class="item-card rarity-${it.rarity || 'Common'}" data-item="${it.id}">
          <div class="ic">${it.icon || '◈'}</div><b>${it.name}</b>
          <small>${it.rarity || 'Common'}${it.type ? ' · ' + it.type : ''}</small>
          <span class="qty">×${it.qty || 1}</span>
        </div>`).join('')}</div>
        <div style="margin-top:14px" class="stat"><span>GOLD</span><b>${state.gold || 0} ✦</b></div>`;
    }
    if (id === 'skills') {
      const hero = HERO_BY_ID[state.hero] || HEROES[0];
      const el1 = ELEMENTS[hero.element];
      const pts = state.skillPoints || 0;
      const learned = state.skills?.[hero.id] || [];
      const nodes = [
        { id: 'power', name: 'Elemental Power', desc: '+8% damage with ' + el1.name, cost: 1 },
        { id: 'mastery', name: 'Deep Mastery', desc: '-15% cooldowns on all abilities', cost: 1 },
        { id: 'vitality', name: 'Titan Vitality', desc: '+12% maximum health', cost: 1 },
        { id: 'focus', name: 'Arcane Focus', desc: '+20% maximum mana and regen', cost: 1 },
        { id: 'critical', name: 'Killing Edge', desc: '+6% critical chance', cost: 1 },
        { id: 'reaction', name: 'Reactionalist', desc: 'Elemental reactions deal +40% damage', cost: 2 },
        { id: 'ultimate', name: 'Godslayer', desc: 'Ultimate charges 30% faster', cost: 2 },
        { id: 'survival', name: 'Undying Will', desc: 'Once per life, survive a fatal blow', cost: 3 },
      ];
      return `<div style="font-size:11.5px;color:var(--dim);margin-bottom:10px">Skill points available: <b style="color:var(--gold)">${pts}</b></div>
        <div class="skill-tree">${nodes.map((n) => {
          const has = learned.includes(n.id);
          const can = !has && pts >= n.cost;
          return `<div class="node ${has ? 'unlocked' : can ? '' : 'locked'}" data-skill="${n.id}" data-cost="${n.cost}">
            <b>${n.name}</b><small>${n.desc}</small>
            <small style="color:var(--gold);margin-top:6px">${has ? 'UNLOCKED' : n.cost + ' point' + (n.cost > 1 ? 's' : '')}</small>
          </div>`;
        }).join('')}</div>
        <div class="cd-abilities" style="margin-top:16px">${Object.values(el1.abilities).map((a) =>
          `<div class="ab-card" style="--cc:${ELEMENT_CSS[hero.element]}"><b>${a.name}</b><small>${a.type} · ${a.desc || ''}</small></div>`).join('')}</div>`;
    }
    if (id === 'quests') {
      const active = ctx.activeQuest;
      const done = state.completedQuests || [];
      const rows = [];
      if (active) {
        const adef = active.def || active;
        const steps = adef.steps || [];
        const step = steps[active.stepIndex || 0] || steps[0] || { text: adef.summary || '', count: 1 };
        rows.push(`<div class="list-row" style="border-color:var(--line)">
          <div class="lr-i">✦</div>
          <div class="lr-main"><b>${adef.title} <span style="color:var(--gold);font-size:10px">· IN PROGRESS</span></b>
          <small>${step.text} — ${Math.min(active.progress || 0, step.count || 1)}/${step.count || 1}</small></div>
          <div class="lr-r">+${adef.rewards?.xp || 0} XP</div></div>`);
      }
      for (const q of Object.values(QUESTS)) {
        if (active && q.id === active.id) continue;
        const isDone = done.includes(q.id);
        rows.push(`<div class="list-row ${isDone ? 'done' : ''}">
          <div class="lr-i">${q.type === 'main' ? '📖' : '◈'}</div>
          <div class="lr-main"><b>${q.title}</b><small>${q.summary || ''}</small></div>
          <div class="lr-r">${isDone ? 'DONE' : 'Lv ' + (q.recommendedLevel || 1)}</div></div>`);
      }
      return rows.join('');
    }
    if (id === 'stats') {
      const s = state.stats || {};
      const st = [
        ['Kills', s.kills], ['Bosses defeated', s.bosses], ['Deaths', s.deaths],
        ['Best combo', s.combo], ['Chests opened', s.chests], ['Reactions triggered', state.reactions || 0],
        ['Level', state.level], ['Gold', state.gold], ['Playtime', Math.round((state.playtime || 0) / 60) + ' min'],
        ['Kingdoms cleared', (state.clearedKingdoms || []).length + ' / 8'],
        ['Quests completed', (state.completedQuests || []).length + ' / ' + Object.keys(QUESTS).length],
        ['Heroes unlocked', (state.unlockedHeroes || []).length + ' / ' + HEROES.length],
      ];
      return `<div class="cd-stats">${st.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v ?? 0}</b></div>`).join('')}</div>`;
    }
    if (id === 'settings') return this.renderSettings();
    return '';
  }

  modalClick(e) {
    const ctx = this.ctx;
    const state = ctx.state;
    const skill = e.target.closest('[data-skill]');
    if (skill) {
      const id = skill.dataset.skill;
      const cost = +skill.dataset.cost;
      const hero = state.hero;
      state.skills = state.skills || {};
      const list = state.skills[hero] || (state.skills[hero] = []);
      if (list.includes(id)) { this.toast('Already unlocked', 'err'); return; }
      if ((state.skillPoints || 0) < cost) { this.toast('Not enough skill points', 'err'); ctx.audio.play('error'); return; }
      state.skillPoints -= cost;
      list.push(id);
      ctx.audio.play('unlock');
      ctx.applySkills?.();
      this.showModalTab('skills');
      this.toast('Skill unlocked', 'xp');
      ctx.save?.markDirty();
      return;
    }
    const item = e.target.closest('[data-item]');
    if (item) {
      ctx.audio.play('uiClick');
      ctx.onItemClick?.(item.dataset.item);
      return;
    }
    const set = e.target.closest('[data-set]');
    if (set) {
      this.ctx.audio.play('uiClick');
      this.setSetting(set.dataset.set, set.dataset.val);
      this.showModalTab('settings');
    }
  }

  // ---------- settings ----------
  renderSettings() {
    const s = this.ctx.settings;
    const row = (label, control, key) => `<div class="set-row"><label>${label}</label>${control}<span class="val" data-v="${key}">${this.settingLabel(key)}</span></div>`;
    const seg = (key, opts) => `<div class="seg">${opts.map((o) =>
      `<button data-set="${key}" data-val="${o.v}" class="${String(s[key]) === String(o.v) ? 'on' : ''}">${o.l}</button>`).join('')}</div>`;
    const toggle = (key) => `<div class="switch ${s[key] ? 'on' : ''}" data-set="${key}" data-val="${s[key] ? '0' : '1'}"></div>`;

    return `
      <div class="set-group"><h4>GRAPHICS</h4>
        ${row('Quality preset', seg('preset', PRESET_ORDER.map((p) => ({ v: p, l: PRESETS[p].label }))), 'preset')}
        ${row('Frame rate target', seg('fps', [{ v: 30, l: '30' }, { v: 60, l: '60' }, { v: 0, l: 'Uncapped' }]), 'fps')}
        ${row('Adaptive resolution', toggle('adaptive'), 'adaptive')}
        ${row('Damage numbers', toggle('dmgNums'), 'dmgNums')}
        ${row('Camera shake', toggle('shake'), 'shake')}
      </div>
      <div class="set-group"><h4>CONTROLS</h4>
        ${row('Look sensitivity', `<input type="range" min="0.3" max="2.5" step="0.05" value="${s.sensitivity}" data-range="sensitivity">`, 'sensitivity')}
        ${row('Invert Y', toggle('invertY'), 'invertY')}
        ${row('Button size', `<input type="range" min="0.75" max="1.35" step="0.05" value="${s.btnScale}" data-range="btnScale">`, 'btnScale')}
        ${row('Joystick size', `<input type="range" min="0.75" max="1.3" step="0.05" value="${s.joyScale}" data-range="joyScale">`, 'joyScale')}
        ${row('Lock-on mode', seg('lockMode', [{ v: 'auto', l: 'Auto' }, { v: 'manual', l: 'Manual' }]), 'lockMode')}
      </div>
      <div class="set-group"><h4>AUDIO</h4>
        ${row('Master volume', `<input type="range" min="0" max="1" step="0.05" value="${s.master}" data-range="master">`, 'master')}
        ${row('Music', `<input type="range" min="0" max="1" step="0.05" value="${s.music}" data-range="music">`, 'music')}
        ${row('Sound effects', `<input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-range="sfx">`, 'sfx')}
        ${row('Weather ambience', toggle('ambience'), 'ambience')}
      </div>
      <div class="set-group"><h4>GAMEPLAY</h4>
        ${row('Difficulty', seg('difficulty', [{ v: 'easy', l: 'Story' }, { v: 'normal', l: 'Hero' }, { v: 'hard', l: 'Legend' }, { v: 'nightmare', l: 'God' }]), 'difficulty')}
        ${row('Auto lock-on', toggle('autoLock'), 'autoLock')}
        ${row('Show FPS', toggle('showFps'), 'showFps')}
      </div>`;
  }

  settingLabel(key) {
    const s = this.ctx.settings;
    const v = s[key];
    if (key === 'preset') return PRESETS[v]?.label || v;
    if (key === 'fps') return v === 0 ? 'Off' : v;
    if (key === 'difficulty') return { easy: 'Story', normal: 'Hero', hard: 'Legend', nightmare: 'God' }[v] || v;
    if (typeof v === 'boolean') return v ? 'On' : 'Off';
    if (typeof v === 'number') return (v <= 1 && key !== 'sensitivity' && key !== 'btnScale' && key !== 'joyScale') ? Math.round(v * 100) + '%' : String(v);
    return String(v);
  }

  setSetting(key, raw) {
    const s = this.ctx.settings;
    if (key === 'preset') s.preset = raw;
    else if (key === 'fps') s.fps = +raw;
    else if (key === 'difficulty') s.difficulty = raw;
    else if (['adaptive', 'dmgNums', 'shake', 'invertY', 'ambience', 'autoLock', 'showFps'].includes(key)) s[key] = raw === '1';
    else s[key] = raw;
    this.applySettings();
  }

  bindRanges(root) {
    root.querySelectorAll('[data-range]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.range;
        this.ctx.settings[k] = +inp.value;
        const v = root.querySelector(`.val[data-v="${k}"]`);
        if (v) v.textContent = this.settingLabel(k);
      });
      inp.addEventListener('change', () => this.applySettings());
    });
  }

  applySettings(notify = false) {
    const ctx = this.ctx;
    ctx.applySettings?.();
    if (this.modalTab === 'settings') {
      const foot = this.D['modal-foot'];
      if (foot) foot.innerHTML = '<button class="big-btn" data-f="apply">APPLY</button>';
    }
    if (notify) this.toast('Settings applied', 'xp');
  }

  // =======================================================
  //  wipe transition
  // =======================================================
  wipe(text = 'Traveling…', show = true) {
    const w = this.D.wipe;
    if (!w) return Promise.resolve();
    if (!show) { w.classList.remove('on'); return Promise.resolve(); }
    if (this.D['wipe-text']) this.D['wipe-text'].textContent = text;
    w.classList.add('on');
    return new Promise((r) => setTimeout(r, 620));
  }
  wipeOut() {
    const w = this.D.wipe;
    if (w) w.classList.remove('on');
    return new Promise((r) => setTimeout(r, 460));
  }

  // =======================================================
  //  per-frame
  // =======================================================
  update(dt) {
    if (this.screen === 'game') this.updateHud(dt);
  }
}
