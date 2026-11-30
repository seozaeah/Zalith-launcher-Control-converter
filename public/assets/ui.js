/* Helper UI bersama untuk semua halaman (butuh zlconv.js; GSAP/Lenis/Motion opsional). */
(function (root) {
  'use strict';
  var Z = root.ZLConv;
  var $ = function (id) { return document.getElementById(id); };
  var docEl = document.documentElement;
  var reduce = !!(root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var G = root.gsap, ST = root.ScrollTrigger, LN = root.Lenis, M = root.Motion;
  var hasGsap = !!(G && ST) && !reduce;
  var hasMotion = !!(M && M.animate && M.inView) && !reduce;
  if (G && ST) { try { G.registerPlugin(ST); } catch (e) { hasGsap = false; } }
  if (!hasMotion) docEl.classList.remove('js');   // tanpa Motion: semua konten langsung tampil

  /* ---------- DOM helper (selalu textContent, tidak pernah innerHTML) ---------- */
  function h(tag, props) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i]; if (c == null) continue;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return e;
  }

  /* ---------- Icon launcher ----------
   * Ganti URL di sini untuk mengubah icon. Kosong / gagal dimuat -> tampil singkatan 2 huruf berwarna. */
  var ICONS = {
    pojav: 'https://github.com/PojavLauncherTeam.png?size=64',
    zl1: 'https://files.catbox.moe/3mwx82.png',   // ikon kubus
    zl2: 'https://files.catbox.moe/ngw2nr.jpeg',  // ikon "2"
    droidbridge: 'https://files.catbox.moe/39mfag.webp',
    other: ''
  };
  var safeId = function (id) { return String(id == null ? 'other' : id).replace(/[^A-Za-z0-9_-]/g, '') || 'other'; };

  function launcherIcon(id) {
    id = safeId(id);
    var meta = (Z && Z.LAUNCHER_META && Z.LAUNCHER_META[id]) || { label: id, short: '?' };
    var el = h('span', { class: 'lico ' + id, role: 'img', 'aria-label': meta.label, title: meta.label },
      h('span', { class: 'fb', 'aria-hidden': 'true', text: meta.short }));
    if (ICONS[id]) {
      var img = h('img', { src: ICONS[id], alt: '', decoding: 'async', loading: 'lazy', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', function () { el.classList.add('err'); });
      el.appendChild(img);
    }
    return el;
  }

  /** Daftar launcher yang cocok untuk satu control (dokumen lama tanpa `compat` diturunkan dari `launcher`). */
  function compatOf(item) {
    if (item && Array.isArray(item.compat) && item.compat.length) return item.compat;
    return (Z && Z.compatFor && item) ? Z.compatFor(item.launcher) : [];
  }

  /** Deretan icon: satu launcher -> satu icon; global -> beberapa icon; tidak dikenal -> icon 'other'. */
  function launcherTags(compat, size) {
    var list = compat && compat.length ? compat : ['other'];
    var names = list.map(function (i) { return Z && Z.labelOfLauncher ? Z.labelOfLauncher(i) : String(i); }).join(', ');
    var box = h('span', { class: 'ltags' + (size === 'lg' ? ' lg' : ''), role: 'group', 'aria-label': 'Launcher: ' + names });
    list.forEach(function (i) { box.appendChild(launcherIcon(i)); });
    return box;
  }

  /* ---------- Lenis (smooth scroll) ---------- */
  var lenis = null;
  function initLenis() {
    if (!LN || reduce) return;
    try {
      lenis = new LN({ lerp: 0.1, smoothWheel: true });
      if (hasGsap) {
        lenis.on('scroll', ST.update);
        G.ticker.add(function (t) { lenis.raf(t * 1000); });
        G.ticker.lagSmoothing(0);
      } else {
        (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(0);
      }
    } catch (e) { lenis = null; }
  }
  function scrollTo(el) {
    var off = window.innerWidth < 1100 ? -68 : -20;
    if (lenis) lenis.scrollTo(el, { offset: off, duration: 1.1 });
    else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }
  function onAnchor(e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    var id = a.getAttribute('href').slice(1), t = id && $(id);
    if (!t || t.hidden) return;
    e.preventDefault(); scrollTo(t);
  }
  function refresh() { if (hasGsap) ST.refresh(); }

  /* ---------- judul muncul per kata ---------- */
  function splitWords(el) {
    if (el.dataset.split) return [];
    el.dataset.split = '1';
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 1) { walk(n); return; }
        if (n.nodeType !== 3) return;
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
          var w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
          var i = document.createElement('span'); i.className = 'wi'; i.textContent = p;
          w.appendChild(i); frag.appendChild(w);
        });
        n.replaceWith(frag);
      });
    })(el);
    var sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = text; el.appendChild(sr);
    return el.querySelectorAll('.wi');
  }
  function revealHeadings(scope) {
    if (!hasGsap) return;
    scope.querySelectorAll('.split').forEach(function (el) {
      if (el.closest('[hidden]')) return;
      var words = splitWords(el); if (!words.length) return;
      G.set(words, { yPercent: 120 });
      G.to(words, { yPercent: 0, duration: 0.9, ease: 'power3.out', stagger: 0.075,
        scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
    });
  }

  /* ---------- animasi masuk + hover ---------- */
  function enter(el) {
    if (!hasMotion) return;
    var done = false;
    M.inView(el, function () {
      if (done) return; done = true;
      var a = M.animate(el, { opacity: [0, 1], y: [30, 0] }, { duration: 0.75, ease: [0.22, 1, 0.36, 1] });
      var fin = function () { el.classList.add('in'); };
      if (a && a.finished) a.finished.then(fin, fin); else fin();
    }, { amount: 0.1 });
  }
  function bindHover() {
    if (!hasMotion || !M.hover) return;
    M.hover('.panel', function (el) {
      M.animate(el, { y: -3 }, { duration: 0.25 });
      return function () { M.animate(el, { y: 0 }, { duration: 0.35 }); };
    });
    M.hover('.btn', function (el) {
      if (el.disabled) return;
      M.animate(el, { x: 3, y: 3 }, { duration: 0.12 });
      return function () { M.animate(el, { x: 0, y: 0 }, { duration: 0.18 }); };
    });
    M.hover('.tile', function (el) {
      M.animate(el, { scale: 1.05, y: -4 }, { duration: 0.25 });
      return function () { M.animate(el, { scale: 1, y: 0 }, { duration: 0.3 }); };
    });
  }

  /* ---------- accordion ---------- */
  function setupAcc(id) {
    var p = $(id), btn = p.querySelector('.acc-btn'), body = p.querySelector('.acc-body');
    if ('inert' in body) body.inert = true;
    btn.addEventListener('click', function () {
      var open = !p.classList.contains('open');
      p.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      if ('inert' in body) body.inert = !open;
    });
    body.addEventListener('transitionend', function (e) {
      if (e.propertyName === 'grid-template-rows') refresh();
    });
  }

  /* ---------- pemutar musik: dimuat dari satu tempat supaya tiap halaman tidak perlu diedit ---------- */
  function loadMusic() {
    if (window.ZCMusic || document.getElementById('zcMusicJs')) return;
    var sc = document.createElement('script');
    sc.id = 'zcMusicJs'; sc.src = '/assets/music.js'; sc.defer = true;
    document.body.appendChild(sc);
  }

  /* ---------- boot: dipanggil sekali per halaman, di akhir ---------- */
  function boot() {
    initLenis();
    loadMusic();
    document.addEventListener('click', onAnchor);
    document.querySelectorAll('.tile img, .scard img').forEach(function (img) {
      var fail = function () { img.parentNode.classList.add('err'); };
      img.addEventListener('error', fail);
      if (img.complete && img.naturalWidth === 0) fail();
    });
    revealHeadings(document);
    document.querySelectorAll('.panel:not([hidden]), .hero-copy, .rig').forEach(enter);
    bindHover();
    if (window.matchMedia && matchMedia('(hover: hover)').matches && !reduce) {
      document.addEventListener('pointermove', function (e) {
        var c = e.target && e.target.closest ? e.target.closest('.panel') : null; if (!c) return;
        var r = c.getBoundingClientRect();
        c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      }, { passive: true });
    }
    if (hasGsap && document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
  }

  /* ---------- pratinjau layar ---------- */
  function argb(u) {
    return 'rgba(' + ((u >>> 16) & 255) + ',' + ((u >>> 8) & 255) + ',' + (u & 255) + ',' + (((u >>> 24) & 255) / 255).toFixed(3) + ')';
  }
  var pct = function (v, of) { return (v / of * 100).toFixed(4) + '%'; };

  /** Gambar tombol ke elemen .stage. meta = {screenW, screenH, density}. Mengembalikan jumlah kontrol yang tampil. */
  function renderStage(stage, zl2, meta, opts) {
    var scr = { w: meta.screenW, h: meta.screenH, density: meta.density };
    var items = Z.layout(zl2, scr, opts.mode, opts.layerOn);
    var fs = (13 * scr.density / scr.w * 100).toFixed(4) + 'cqw';
    stage.replaceChildren();
    stage.dataset.mode = opts.mode;
    stage.style.aspectRatio = scr.w + ' / ' + scr.h;
    items.forEach(function (it) {
      var el = document.createElement('div');
      el.style.left = pct(it.x, scr.w); el.style.top = pct(it.y, scr.h);
      el.style.width = pct(it.w, scr.w); el.style.height = pct(it.h, scr.h);
      if (it.kind === 'joy') { el.className = 'pjoy'; stage.appendChild(el); return; }
      el.className = 'pbtn'; el.style.fontSize = fs;
      var s = it.style;
      if (s) {
        el.style.background = argb(s.backgroundColor >>> 0);
        if (typeof s.alpha === 'number') el.style.opacity = s.alpha;
        el.style.border = s.borderWidth ? (s.borderWidth * scr.density / scr.w * 100).toFixed(4) + 'cqw solid ' + argb(s.borderColor >>> 0) : '0';
        var r = (s.borderRadius && s.borderRadius.topStart) || 0;
        el.style.borderRadius = (r * scr.density / scr.w * 100).toFixed(4) + 'cqw';
      }
      el.textContent = it.text;
      el.title = it.text.replace(/\n/g, ' ') + (it.events.length ? ' → ' + it.events.map(function (e) { return String(e.key || '').replace(/^GLFW_KEY_/, ''); }).join(' + ') : '');
      stage.appendChild(el);
    });
    return items.length;
  }

  /** Thumbnail kartu dari kotak per-mil [x,y,w,h,isJoy]. */
  function thumb(rects) {
    var t = h('div', { class: 'thumb', 'aria-hidden': 'true' });
    (rects || []).forEach(function (r) {
      var i = h('i', r[4] ? { class: 'j' } : null);
      i.style.cssText = 'left:' + (+r[0] / 10) + '%;top:' + (+r[1] / 10) + '%;width:' + (+r[2] / 10) + '%;height:' + (+r[3] / 10) + '%';
      t.appendChild(i);
    });
    return t;
  }

  function stars(avg) {
    var n = Math.round(avg || 0);
    var s = h('span', { class: 'stars', role: 'img', 'aria-label': (avg ? Number(avg).toFixed(1) : '0') + ' dari 5' });
    for (var i = 1; i <= 5; i++) s.appendChild(h('i', { class: i <= n ? 'on' : null, text: '★' }));
    return s;
  }
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; }
  }

  /* ---------- API ---------- */
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: Object.assign({ Accept: 'application/json' }, opts.headers || {}) };
    if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(path, init).then(function (r) {
      return r.text().then(function (t) {
        var data = null; try { data = t ? JSON.parse(t) : null; } catch (e) { /* bukan JSON */ }
        if (!r.ok) { var err = new Error((data && data.error) || ('Permintaan gagal (' + r.status + ').')); err.status = r.status; throw err; }
        return data;
      });
    });
  }

  /* id anonim per-browser untuk rating (kemudahan; boleh gagal bila storage diblokir) */
  var memVoter = null;
  function voterId() {
    try { var v = localStorage.getItem('zlconv.voter'); if (v) return v; } catch (e) { /* abaikan */ }
    if (memVoter) return memVoter;
    var id = (root.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('v' + Math.random().toString(36).slice(2) + Date.now().toString(36));
    memVoter = id;
    try { localStorage.setItem('zlconv.voter', id); } catch (e) { /* abaikan */ }
    return id;
  }

  root.ZLUI = {
    $: $, h: h, boot: boot, scrollTo: scrollTo, refresh: refresh, revealHeadings: revealHeadings, enter: enter, setupAcc: setupAcc,
    launcherIcon: launcherIcon, launcherTags: launcherTags, compatOf: compatOf, ICONS: ICONS,
    renderStage: renderStage, thumb: thumb, stars: stars, fmtDate: fmtDate, api: api, voterId: voterId
  };
})(window);
