/* ============================================================
   ELEMENTAL LEGENDS 3 — website interactions
   No dependencies. Everything degrades gracefully without JS.
   ============================================================ */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var canObserve = typeof IntersectionObserver === 'function';

  /* ------------------------------------------------------------
     Header state + mobile navigation
     ------------------------------------------------------------ */
  var header = $('#site-header');
  var navToggle = $('#nav-toggle');
  var navLinks = $('#nav-links');

  function onScroll() {
    if (header) header.classList.toggle('scrolled', window.scrollY > 24);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function closeNav() {
    if (!navLinks || !navToggle) return;
    navLinks.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'Open menu');
  }
  if (navToggle && navLinks) {
    navToggle.addEventListener('click', function () {
      var open = navLinks.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    navLinks.addEventListener('click', function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest('a')) closeNav();
    });
    document.addEventListener('click', function (ev) {
      if (!navLinks.classList.contains('open')) return;
      if (ev.target === navToggle || navToggle.contains(ev.target)) return;
      if (navLinks.contains(ev.target)) return;
      closeNav();
    });
    window.addEventListener('resize', function () { if (window.innerWidth > 860) closeNav(); });
  }

  /* active nav link while scrolling */
  if (canObserve && navLinks) {
    var sectionIds = ['world', 'features', 'play', 'screenshots', 'download', 'faq'];
    var linkFor = {};
    $$('a[href^="#"]', navLinks).forEach(function (a) { linkFor[a.getAttribute('href').slice(1)] = a; });
    var navObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        $$('a', navLinks).forEach(function (a) { a.classList.remove('active'); });
        var a = linkFor[en.target.id];
        if (a) a.classList.add('active');
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    sectionIds.forEach(function (id) { var el = document.getElementById(id); if (el) navObs.observe(el); });
  }

  /* ------------------------------------------------------------
     Reveal on scroll
     ------------------------------------------------------------ */
  var revealEls = $$('.reveal');
  if (!canObserve || reduceMotion) {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  } else {
    var revealObs = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); obs.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' });
    revealEls.forEach(function (el) { revealObs.observe(el); });
  }

  /* ------------------------------------------------------------
     Stats count-up (final numbers are already in the HTML)
     ------------------------------------------------------------ */
  (function () {
    var grid = $('#stats-grid');
    if (!grid || !canObserve || reduceMotion) return;
    var nums = $$('[data-count]', grid);
    var obs = new IntersectionObserver(function (entries, o) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        o.unobserve(en.target);
        var t0 = performance.now(), dur = 1100;
        var tick = function (t) {
          var k = Math.min(1, (t - t0) / dur);
          var e = 1 - Math.pow(1 - k, 3);
          nums.forEach(function (n) { n.textContent = String(Math.round(Number(n.getAttribute('data-count')) * e)); });
          if (k < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    obs.observe(grid);
  })();

  /* ------------------------------------------------------------
     Ember particle background (canvas, DPR-capped, pauses when hidden)
     ------------------------------------------------------------ */
  (function () {
    var canvas = $('#embers');
    if (!canvas) return;
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx || reduceMotion) { canvas.style.display = 'none'; return; }
    var COLORS = ['245,214,123', '255,122,47', '143,227,255', '176,108,255', '125,255,155', '255,154,60'];
    var w = 0, h = 0, parts = [], raf = 0, running = false;

    function spawn(anywhere) {
      var big = Math.random() < 0.22;
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : h + 12 + Math.random() * 50,
        r: big ? 1.5 + Math.random() * 1.7 : 0.7 + Math.random() * 1.0,
        vy: -(0.12 + Math.random() * (big ? 0.32 : 0.48)),
        vx: (Math.random() - 0.5) * 0.16,
        a: 0.22 + Math.random() * 0.5,
        phase: Math.random() * 6.2832,
        tw: 0.4 + Math.random() * 1.6,
        c: COLORS[(Math.random() * COLORS.length) | 0]
      };
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth || document.documentElement.clientWidth || 360;
      h = window.innerHeight || document.documentElement.clientHeight || 640;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.max(16, Math.min(60, Math.round((w * h) / 26000)));
      parts = [];
      for (var i = 0; i < count; i++) parts.push(spawn(true));
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.y += p.vy;
        p.x += p.vx + Math.sin(t * 0.0006 + p.phase) * 0.12;
        if (p.y < -24) { parts[i] = spawn(false); continue; }
        if (p.x < -24) p.x = w + 12; else if (p.x > w + 24) p.x = -12;
        var flick = 0.62 + 0.38 * Math.sin(t * 0.002 * p.tw + p.phase);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 6.2832);
        ctx.fillStyle = 'rgba(' + p.c + ',' + (p.a * flick).toFixed(3) + ')';
        if (p.r > 1.4) { ctx.shadowColor = 'rgba(' + p.c + ',0.85)'; ctx.shadowBlur = p.r * 5; } else { ctx.shadowBlur = 0; }
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    function loop(t) {
      if (!running) return;
      draw(t);
      raf = requestAnimationFrame(loop);
    }
    function start() { if (running) return; running = true; raf = requestAnimationFrame(loop); }
    function stop() { running = false; cancelAnimationFrame(raf); }

    resize();
    start();
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  })();

  /* ------------------------------------------------------------
     Play Online — real game embedded via iframe
     ------------------------------------------------------------ */
  var play = { launched: false, loaded: false, timer: 0 };
  var shell = $('#play-shell');
  var iframe = $('#game-iframe');
  var poster = $('#play-poster');
  var playStatus = $('#play-status');
  var btnFullscreen = $('#btn-fullscreen');
  var btnExitCinema = $('#btn-exit-cinema');
  var btnLaunch = $('#btn-launch');

  function setPlayStatus(text, state) {
    if (!playStatus) return;
    playStatus.textContent = text;
    playStatus.className = 'play-status' + (state ? ' ' + state : '');
    playStatus.setAttribute('data-state', state || 'idle');
  }

  function onGameLoaded() {
    play.loaded = true;
    window.clearTimeout(play.timer);
    setPlayStatus('Game loaded — click inside the game once to capture the keyboard.', 'live');
  }

  function launchGame() {
    if (!iframe) return;
    if (!play.launched) {
      play.launched = true;
      setPlayStatus('Loading the game…', 'loading');
      iframe.addEventListener('load', onGameLoaded, { once: true });
      iframe.src = iframe.getAttribute('data-src') || 'game/index.html';
      window.clearTimeout(play.timer);
      play.timer = window.setTimeout(function () {
        if (!play.loaded) setPlayStatus('Still loading — slower devices can take a little longer. The game will appear here as soon as it is ready.', 'loading');
      }, 12000);
    }
    if (poster && !poster.hidden) poster.hidden = true;
    try { iframe.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
  }

  function scrollToPlay() {
    var section = $('#play');
    if (!section) return;
    var r = shell ? shell.getBoundingClientRect() : section.getBoundingClientRect();
    var offscreen = r.top < 0 || r.bottom > (window.innerHeight || 0);
    if (offscreen || !shell) section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  $$('[data-launch]').forEach(function (el) {
    el.addEventListener('click', function (ev) {
      ev.preventDefault();
      closeNav();
      launchGame();
      scrollToPlay();
    });
  });
  if (btnLaunch) btnLaunch.addEventListener('click', function () { launchGame(); });

  /* ---- fullscreen + CSS cinema fallback (iOS Safari etc.) ---- */
  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || null;
  }
  function enterCinema() {
    if (!shell) return;
    shell.classList.add('cinema');
    document.documentElement.style.overflow = 'hidden';
    if (btnExitCinema) { try { btnExitCinema.focus({ preventScroll: true }); } catch (e) {} }
  }
  function exitCinema() {
    if (!shell || !shell.classList.contains('cinema')) return;
    shell.classList.remove('cinema');
    document.documentElement.style.overflow = '';
    if (btnFullscreen) { try { btnFullscreen.focus({ preventScroll: true }); } catch (e) {} }
  }
  function toggleFullscreen() {
    if (!shell) return;
    if (shell.classList.contains('cinema')) { exitCinema(); return; }
    if (fsElement()) {
      var exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
      if (exit) { try { var p = exit.call(document); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
      return;
    }
    var req = shell.requestFullscreen || shell.webkitRequestFullscreen || shell.msRequestFullscreen;
    if (req) {
      try {
        var res = req.call(shell);
        if (res && res.then) {
          res.catch(function () { enterCinema(); });
          return;
        }
        return;
      } catch (e) { /* fall through to cinema mode */ }
    }
    enterCinema();
  }
  if (btnFullscreen) btnFullscreen.addEventListener('click', toggleFullscreen);
  if (btnExitCinema) btnExitCinema.addEventListener('click', exitCinema);
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (evt) {
    document.addEventListener(evt, function () {
      var on = fsElement() === shell;
      if (btnFullscreen) btnFullscreen.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) {
        // native fullscreen active — make sure the CSS fallback is not stacked on top
        shell.classList.remove('cinema');
        document.documentElement.style.overflow = '';
        try { iframe.focus({ preventScroll: true }); } catch (e) {}
      }
    });
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && shell && shell.classList.contains('cinema')) exitCinema();
  });

  /* ------------------------------------------------------------
     APK download — streaming fetch with real progress + fallback
     ------------------------------------------------------------ */
  var dlBtn = $('#btn-download');
  var dlProgress = $('#dl-progress');
  var dlBar = $('#dl-bar');
  var dlTrack = $('#dl-track');
  var dlStatus = $('#dl-status');
  var dlPct = $('#dl-pct');
  var dlLabel = $('#dl-btn-label');
  var dlNote = $('#dl-note');
  var dlError = $('#dl-error');
  var dlSuccess = $('#dl-success');
  var dl = { busy: false };

  function fmtBytes(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(2) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }

  function setProgress(pct, text, bytes) {
    pct = Math.max(0, Math.min(100, pct));
    if (dlBar) dlBar.style.width = pct.toFixed(1) + '%';
    if (dlPct) dlPct.textContent = Math.round(pct) + '%';
    if (dlTrack) dlTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
    if (dlStatus && text) dlStatus.textContent = text;
    if (dlProgress) dlProgress.setAttribute('data-bytes', String(bytes || 0));
  }

  function saveBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function showDownloadError(err) {
    if (dlProgress) dlProgress.hidden = true;
    if (dlNote) dlNote.hidden = false;
    if (dlLabel) dlLabel.textContent = 'DOWNLOAD FOR ANDROID';
    if (!dlError) return;
    dlError.textContent = '';
    dlError.hidden = false;
    dlError.appendChild(document.createTextNode('Automatic download failed (' + ((err && err.message) || 'network error') + '). '));
    var a = document.createElement('a');
    a.href = dlBtn ? dlBtn.getAttribute('data-apk') || 'ElementalLegends3.apk' : 'ElementalLegends3.apk';
    a.download = 'ElementalLegends3.apk';
    a.textContent = 'Tap here to download directly';
    dlError.appendChild(a);
    dlError.appendChild(document.createTextNode(' or use the GitHub Release mirror below.'));
  }

  function startDownload() {
    if (!dlBtn || dl.busy) return;
    var url = dlBtn.getAttribute('data-apk') || 'ElementalLegends3.apk';
    var expected = Number(dlBtn.getAttribute('data-size')) || 532405;
    dl.busy = true;
    dlBtn.classList.add('is-busy');
    dlBtn.setAttribute('aria-busy', 'true');
    if (dlError) dlError.hidden = true;
    if (dlSuccess) dlSuccess.hidden = true;
    if (dlNote) dlNote.hidden = true;
    if (dlProgress) dlProgress.hidden = false;
    if (dlLabel) dlLabel.textContent = 'DOWNLOADING';
    setProgress(0, 'Connecting to the download…', 0);

    (function run() {
      var total = expected;
      var got = 0;
      var lastPaint = 0;
      var supported = typeof window.fetch === 'function' && typeof window.Blob === 'function';
      if (!supported) { showDownloadError(new Error('this browser is too old for in-page downloads')); dl.busy = false; dlBtn.classList.remove('is-busy'); dlBtn.removeAttribute('aria-busy'); return; }

      window.fetch(url + '?t=' + Date.now(), { cache: 'no-store' }).then(function (res) {
        if (!res.ok) throw new Error('server responded HTTP ' + res.status);
        var len = Number(res.headers.get('content-length'));
        if (len > 0) total = len;
        if (res.body && typeof res.body.getReader === 'function') {
          var reader = res.body.getReader();
          var chunks = [];
          var pump = function () {
            return reader.read().then(function (r) {
              if (r.done) {
                if (got === 0) throw new Error('the download was empty');
                return new Blob(chunks, { type: 'application/vnd.android.package-archive' });
              }
              chunks.push(r.value);
              got += r.value.length;
              var now = (window.performance && performance.now) ? performance.now() : Date.now();
              if (now - lastPaint > 60 || got >= total) {
                lastPaint = now;
                var pct = Math.min(100, (got / total) * 100);
                setProgress(pct, 'Downloading… ' + fmtBytes(got) + ' of ' + fmtBytes(total), got);
              }
              return pump();
            });
          };
          return pump();
        }
        return res.blob().then(function (b) { got = b.size; return b; });
      }).then(function (blob) {
        got = got || blob.size;
        saveBlob(blob, 'ElementalLegends3.apk');
        setProgress(100, 'Download complete · ' + fmtBytes(got), got);
        if (dlLabel) dlLabel.textContent = 'DOWNLOAD AGAIN';
        if (dlSuccess) {
          dlSuccess.textContent = '';
          dlSuccess.hidden = false;
          dlSuccess.appendChild(document.createTextNode('Downloaded ' + fmtBytes(got) + ' (' + got.toLocaleString() + ' bytes). Open ElementalLegends3.apk from your Downloads to install. '));
          var again = document.createElement('a');
          again.href = url;
          again.download = 'ElementalLegends3.apk';
          again.textContent = 'Save it again';
          dlSuccess.appendChild(again);
        }
        dlBtn.classList.remove('is-busy');
        dlBtn.removeAttribute('aria-busy');
        dl.busy = false;
      }).catch(function (err) {
        showDownloadError(err);
        dlBtn.classList.remove('is-busy');
        dlBtn.removeAttribute('aria-busy');
        dl.busy = false;
      });
    })();
  }
  if (dlBtn) dlBtn.addEventListener('click', startDownload);

  /* ------------------------------------------------------------
     Screenshot lightbox
     ------------------------------------------------------------ */
  (function () {
    var box = $('#lightbox');
    var img = $('#lightbox-img');
    var cap = $('#lightbox-cap');
    var closeBtn = $('#lightbox-close');
    if (!box || !img) return;
    var opener = null;

    function open(btn) {
      opener = btn;
      var src = btn.getAttribute('data-full');
      var inner = btn.querySelector('img');
      img.src = src;
      img.alt = inner ? inner.alt : '';
      if (cap) cap.textContent = btn.getAttribute('data-caption') || '';
      box.classList.add('open');
      box.setAttribute('aria-hidden', 'false');
      document.documentElement.style.overflow = 'hidden';
      if (closeBtn) { try { closeBtn.focus(); } catch (e) {} }
    }
    function close() {
      if (!box.classList.contains('open')) return;
      box.classList.remove('open');
      box.setAttribute('aria-hidden', 'true');
      document.documentElement.style.overflow = '';
      if (opener) { try { opener.focus(); } catch (e) {} opener = null; }
      window.setTimeout(function () { if (!box.classList.contains('open')) img.removeAttribute('src'); }, 300);
    }
    $$('[data-lightbox]').forEach(function (btn) {
      btn.addEventListener('click', function () { open(btn); });
    });
    if (closeBtn) closeBtn.addEventListener('click', close);
    box.addEventListener('click', function (ev) { if (ev.target === box) close(); });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && box.classList.contains('open')) close();
    });
    // If the cinema shell is open, Esc should only exit cinema (handled above);
    // the lightbox cannot be open at the same time.
  })();

  /* ------------------------------------------------------------
     Small QA / debug surface (harmless in production)
     ------------------------------------------------------------ */
  window.__SITE = {
    version: '1.0.0',
    launchGame: launchGame,
    startDownload: startDownload,
    toggleFullscreen: toggleFullscreen,
    play: play
  };
})();
