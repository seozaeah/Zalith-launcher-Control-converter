/* Pemutar musik (dock). Mekanika diport dari seozaeah.vercel.app: kartu lagu bertumpuk yang digulir
   atas/bawah, bar seek, mute, Media Session, auto-tutup. Daftar lagu: /music.json
   State (lagu, posisi, putar/jeda, mute) dibawa antar halaman lewat sessionStorage. */
(function () {
  'use strict';
  if (window.ZCMusic) return;
  window.ZCMusic = true;

  var CONF = { url: '/music.json', volume: 0.6, idleMs: 8000, key: 'zc-music' };
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var mk = function (tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  var NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';

  var norm = function (t) {
    return t && {
      title: t.title || t.name || '',
      artist: Array.isArray(t.artist || t.artists) ? (t.artist || t.artists).join(', ') : (t.artist || t.artists || ''),
      cover: t.cover || t.photo || t.image || '',
      src: t.mp3 || t.src || t.url || ''
    };
  };
  var clean = function (d) { return (Array.isArray(d) ? d : (d && d.tracks) || []).map(norm).filter(function (t) { return t && t.src; }); };

  function readState() { try { return JSON.parse(sessionStorage.getItem(CONF.key) || 'null'); } catch (e) { return null; } }
  function writeState(s) { try { sessionStorage.setItem(CONF.key, JSON.stringify(s)); } catch (e) { /* mode privat */ } }

  fetch(CONF.url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { var tr = clean(d); if (tr.length) start(tr); })
    .catch(function (e) { console.warn('music.json gagal dimuat:', e); });

  function start(tracks) {
    var N = tracks.length;

    /* ---------- DOM ---------- */
    var dock = mk('div', 'mdock');
    dock.innerHTML =
      '<aside class="mplayer" id="zcPlayer" aria-label="Pemutar musik" inert>' +
        '<div class="mctrl">' +
          '<button class="mbtn" data-a="prev" type="button" aria-label="Lagu sebelumnya"><svg viewBox="0 0 24 24"><path d="M11 6.2v11.6a.6.6 0 0 1-.95.5L2.5 12.5a.6.6 0 0 1 0-1l7.55-5.8a.6.6 0 0 1 .95.5zM21 6.2v11.6a.6.6 0 0 1-.95.5L12.5 12.5a.6.6 0 0 1 0-1l7.55-5.8a.6.6 0 0 1 .95.5z"/></svg></button>' +
          '<button class="mbtn main" data-a="play" type="button" aria-label="Putar"><svg class="i-play" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M7 4.5h3.4v15H7zM13.6 4.5H17v15h-3.4z"/></svg></button>' +
          '<button class="mbtn" data-a="next" type="button" aria-label="Lagu berikutnya"><svg viewBox="0 0 24 24"><path d="M13 6.2v11.6a.6.6 0 0 0 .95.5l7.55-5.8a.6.6 0 0 0 0-1l-7.55-5.8a.6.6 0 0 0-.95.5zM3 6.2v11.6a.6.6 0 0 0 .95.5l7.55-5.8a.6.6 0 0 0 0-1L3.95 5.7a.6.6 0 0 0-.95.5z"/></svg></button>' +
        '</div>' +
        '<div class="mdeck" tabindex="0" role="group" data-lenis-prevent aria-label="Daftar lagu. Geser ke atas untuk lagu berikutnya, ke bawah untuk sebelumnya"></div>' +
        '<div class="mtail"><button class="mbtn" data-a="mute" type="button" aria-label="Bisukan">' +
          '<svg class="i-vol" viewBox="0 0 24 24"><path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
          '<svg class="i-mute" viewBox="0 0 24 24"><path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z"/><path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
        '</button></div>' +
      '</aside>' +
      '<button class="mpeek" type="button" aria-label="Buka pemutar musik" aria-expanded="false" aria-controls="zcPlayer">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>' +
      '</button>' +
      '<div class="mtoast" role="status" aria-live="polite"></div>';
    document.body.appendChild(dock);

    var box = dock.querySelector('.mplayer'), peek = dock.querySelector('.mpeek'), deck = dock.querySelector('.mdeck');
    var toastEl = dock.querySelector('.mtoast');
    var btn = function (a) { return dock.querySelector('[data-a="' + a + '"]'); };

    var toastT = 0;
    function toast(msg) {
      toastEl.textContent = msg; toastEl.classList.add('on');
      clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
    }

    /* ---------- audio ---------- */
    var audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = clamp(CONF.volume, 0, 1);
    audio.loop = N === 1;

    var saved = readState();
    var idx = 0, open = false, dragging = false, dragP = 0, raf = 0, errStreak = 0, started = false, sw = null;

    /* ---------- buka / tutup ---------- */
    var idleT = 0;
    function armIdle() {
      clearTimeout(idleT);
      if (open) idleT = setTimeout(function () { (dragging || sw) ? armIdle() : setOpen(false); }, CONF.idleMs);
    }
    function setOpen(v) {
      open = v;
      dock.classList.toggle('open', v);
      peek.setAttribute('aria-expanded', String(v));
      box.inert = !v;
      armIdle();
    }
    peek.addEventListener('click', function (e) { setOpen(true); if (e.detail === 0) btn('play').focus({ preventScroll: true }); });
    ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'wheel', 'focusin'].forEach(function (ev) { box.addEventListener(ev, armIdle, { passive: true }); });
    document.addEventListener('pointerdown', function (e) { if (open && !dock.contains(e.target)) setOpen(false); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) { setOpen(false); peek.focus(); } });

    /* ---------- tumpukan kartu ---------- */
    var SLOT = {
      '0': { t: 'none', z: 3, o: 1 },
      '1': { t: 'translateY(-7px) scale(.93,.9)', z: 2, o: 1 },
      '-1': { t: 'translateY(7px) scale(.93,.9)', z: 2, o: 1 },
      'h': { t: 'translateY(0px) scale(.86)', z: 1, o: 0 }
    };
    function slotOf(i) {
      var d = (i - idx + N) % N, r = d <= N / 2 ? d : d - N;
      return r === 0 ? '0' : r === 1 ? '1' : r === -1 ? '-1' : 'h';
    }

    var cards = tracks.map(function (t) {
      var c = mk('div', 'mcard'); c.dataset.slot = 'h';
      var cv = mk('div', 'mcover'); cv.innerHTML = NOTE;
      var meta = mk('div', 'mmeta');
      meta.appendChild(mk('span', 'mtitle', t.title || 'Tanpa judul'));
      meta.appendChild(mk('div', 'martist', t.artist || ''));
      var eq = mk('span', 'meq'); eq.setAttribute('aria-hidden', 'true'); eq.innerHTML = '<i></i><i></i><i></i><i></i>';
      var sk = mk('div', 'mseek');
      sk.setAttribute('role', 'slider'); sk.tabIndex = 0; sk.setAttribute('aria-label', 'Posisi lagu');
      sk.setAttribute('aria-valuemin', '0'); sk.setAttribute('aria-valuemax', '100'); sk.setAttribute('aria-valuenow', '0');
      sk.innerHTML = '<div class="mrail"><div class="mfill"></div></div>';
      c.appendChild(cv); c.appendChild(meta); c.appendChild(eq); c.appendChild(sk);
      c._cv = cv; c._cover = t.cover; c._seek = sk;
      deck.appendChild(c);
      bindSeek(sk);
      return c;
    });

    function showCover(c) {
      if (!c._cover || c._shown) return;
      c._shown = true;
      c._cv.style.backgroundImage = 'url("' + c._cover.replace(/"/g, '%22') + '")';
      c._cv.classList.add('has-img');
    }
    function applySlots() {
      cards.forEach(function (c, i) {
        var s = slotOf(i);
        c.dataset.slot = s;
        c.setAttribute('aria-hidden', String(s !== '0'));
        if (s !== 'h') showCover(c);
      });
    }

    // kartu depan melompat ke atas (atau bawah), lalu masuk ke belakang tumpukan
    function fly(card, dir, y0) {
      if (reduceMotion || !card.animate) { card.classList.remove('fly'); return; }
      card.getAnimations().forEach(function (a) { a.cancel(); });
      var dest = SLOT[card.dataset.slot], hop = dir > 0 ? -34 : 34;
      var a = card.animate([
        { offset: 0, transform: 'translateY(' + y0 + 'px) scale(1)', zIndex: 4, opacity: 1, easing: 'cubic-bezier(.2,.9,.3,1)' },
        { offset: 0.36, transform: 'translateY(' + hop + 'px) scale(1.07)', zIndex: 4, opacity: 1 },
        { offset: 0.361, transform: 'translateY(' + hop + 'px) scale(1.07)', zIndex: 1, opacity: 1, easing: 'cubic-bezier(.3,1.25,.5,1)' },
        { offset: 1, transform: dest.t === 'none' ? 'translateY(0) scale(1)' : dest.t, zIndex: dest.z, opacity: dest.o }
      ], { duration: 720 });
      a.onfinish = a.oncancel = function () { card.classList.remove('fly'); };
    }

    function go(dir, fromY) {
      if (N < 2) return;
      var old = cards[idx];
      old.classList.add('fly');
      load(idx + dir, true);
      applySlots();
      fly(old, dir, fromY || 0);
    }

    /* geser kartu dengan jari / mouse */
    var SPAN = 40;
    deck.addEventListener('pointerdown', function (e) {
      if (N < 2 || (e.button || 0) > 0 || (e.target.closest && e.target.closest('.mseek'))) return;
      sw = { id: e.pointerId, y0: e.clientY, t0: performance.now(), dy: 0, moved: false, card: cards[idx] };
      deck.setPointerCapture(e.pointerId);
    });
    deck.addEventListener('pointermove', function (e) {
      if (!sw || e.pointerId !== sw.id) return;
      sw.dy = e.clientY - sw.y0;
      if (!sw.moved) { if (Math.abs(sw.dy) < 5) return; sw.moved = true; sw.card.classList.add('drag'); }
      var y = clamp(sw.dy * 0.6, -SPAN, SPAN);
      sw.card.style.transform = 'translateY(' + y + 'px) scale(' + (1 + Math.abs(y) / SPAN * 0.04) + ')';
    });
    function endSwipe(e, cancel) {
      if (!sw || e.pointerId !== sw.id) return;
      var s = sw; sw = null;
      if (!s.moved) return;
      var v = Math.abs(s.dy) / Math.max(1, performance.now() - s.t0);
      var commit = !cancel && (Math.abs(s.dy) > 34 || (v > 0.45 && Math.abs(s.dy) > 14));
      var y = clamp(s.dy * 0.6, -SPAN, SPAN);
      if (commit) { s.card.classList.add('fly'); s.card.classList.remove('drag'); s.card.style.transform = ''; go(s.dy < 0 ? 1 : -1, y); }
      else { s.card.classList.remove('drag'); s.card.style.transform = ''; }
    }
    deck.addEventListener('pointerup', function (e) { endSwipe(e, false); });
    deck.addEventListener('pointercancel', function (e) { endSwipe(e, true); });

    var wheelLock = 0;
    deck.addEventListener('wheel', function (e) {
      e.preventDefault();
      var now = performance.now();
      if (N < 2 || now < wheelLock || Math.abs(e.deltaY) < 8) return;
      wheelLock = now + 520;
      go(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
    deck.addEventListener('keydown', function (e) {
      if (e.target !== deck) return;
      if (e.key === 'ArrowUp') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); go(-1); }
    });

    /* ---------- progres & ikon ---------- */
    function paint(forceP) {
      var sk = cards[idx]._seek, d = audio.duration;
      var p = forceP != null ? forceP : (d ? audio.currentTime / d : 0);
      sk.style.setProperty('--p', (p * 100).toFixed(2) + '%');
      sk.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    }
    function loop() { if (!dragging) paint(); raf = audio.paused ? 0 : requestAnimationFrame(loop); }
    function setUI(playing) {
      box.classList.toggle('playing', playing);
      btn('play').setAttribute('aria-label', playing ? 'Jeda' : 'Putar');
      peek.classList.toggle('playing', playing);
    }
    function setVolUI() {
      var m = audio.muted || audio.volume === 0;
      box.classList.toggle('muted', m);
      btn('mute').setAttribute('aria-label', m ? 'Suarakan' : 'Bisukan');
    }

    function mediaSession(t) {
      if (!('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title || '', artist: t.artist || '', artwork: t.cover ? [{ src: t.cover }] : [] });
        navigator.mediaSession.setActionHandler('play', function () { audio.play(); });
        navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
        navigator.mediaSession.setActionHandler('previoustrack', function () { go(-1); });
        navigator.mediaSession.setActionHandler('nexttrack', function () { go(1); });
      } catch (e) { /* tidak didukung */ }
    }

    function load(i, autoplay) {
      idx = (i + N) % N;
      audio.src = tracks[idx].src;
      paint(0);
      mediaSession(tracks[idx]);
      if (autoplay) audio.play().catch(function () { setUI(false); });
    }

    /* ---------- tombol ---------- */
    btn('play').addEventListener('click', function () { audio.paused ? audio.play().catch(function () {}) : audio.pause(); });
    btn('prev').addEventListener('click', function () { audio.currentTime > 4 ? (audio.currentTime = 0) : go(-1); });
    btn('next').addEventListener('click', function () { go(1); });
    btn('mute').addEventListener('click', function () {
      audio.muted = !audio.muted;
      if (!audio.muted && audio.volume === 0) audio.volume = 0.6;
      setVolUI();
    });

    audio.addEventListener('play', function () { started = true; setUI(true); if (!raf) raf = requestAnimationFrame(loop); });
    audio.addEventListener('pause', function () { setUI(false); if (!dragging) paint(); });
    audio.addEventListener('playing', function () { errStreak = 0; });
    audio.addEventListener('loadedmetadata', function () { paint(); });
    audio.addEventListener('timeupdate', function () { if (!dragging && audio.paused) paint(); });
    audio.addEventListener('ended', function () { go(1); });
    audio.addEventListener('error', function () {
      toast('Gagal memuat "' + (tracks[idx].title || 'lagu') + '"');
      setUI(false);
      if (N > 1 && started && ++errStreak < N) go(1);
    });

    function bindSeek(seek) {
      var pFromEvent = function (e) { var r = seek.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
      seek.addEventListener('pointerdown', function (e) {
        dragging = true; seek.classList.add('seeking'); seek.setPointerCapture(e.pointerId);
        dragP = pFromEvent(e); paint(dragP);
      });
      seek.addEventListener('pointermove', function (e) { if (dragging) { dragP = pFromEvent(e); paint(dragP); } });
      var endDrag = function () {
        if (!dragging) return;
        dragging = false; seek.classList.remove('seeking');
        if (audio.duration) audio.currentTime = dragP * audio.duration;
        paint();
      };
      seek.addEventListener('pointerup', endDrag);
      seek.addEventListener('pointercancel', endDrag);
      seek.addEventListener('keydown', function (e) {
        if (!audio.duration) return;
        var step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key];
        if (step) { e.preventDefault(); audio.currentTime = clamp(audio.currentTime + step, 0, audio.duration); paint(); }
        if (e.key === 'Home') { audio.currentTime = 0; paint(); }
        if (e.key === 'End') { audio.currentTime = audio.duration - 0.1; paint(); }
      });
    }

    /* ---------- bawa state antar halaman ---------- */
    function persist() {
      writeState({ i: idx, t: audio.currentTime || 0, p: !audio.paused, m: audio.muted });
    }
    addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', function () { if (document.hidden) persist(); });

    audio.muted = !!(saved && saved.m);
    setVolUI();
    load(saved && typeof saved.i === 'number' ? saved.i : 0, false);
    applySlots();                                    // sesudah load(), supaya kartu depan = lagu yang dipulihkan
    if (saved && saved.t > 0) {
      var resume = function () {
        audio.removeEventListener('loadedmetadata', resume);
        try { audio.currentTime = saved.t; } catch (e) { /* belum bisa seek */ }
        paint();
        if (saved.p) audio.play().catch(function () { setUI(false); });   // bisa ditolak browser sebelum ada interaksi
      };
      audio.addEventListener('loadedmetadata', resume);
    } else if (saved && saved.p) {
      audio.play().catch(function () { setUI(false); });
    }
  }
})();
