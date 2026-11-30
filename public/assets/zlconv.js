/*!
 * ZL1 -> ZL2 control layout engine
 * Dipakai di browser (window.ZLConv) dan di server Vercel (require).
 *
 * ZL1  = ZalithLauncher 1 / PojavLauncher (mControlDataList, mDrawerDataList, mJoystickDataList, dynamicX/Y)
 * ZL2  = ZalithLauncher 2 (info, layers[], styles[], editorVersion)
 *
 * Posisi ZL1 berupa ekspresi yang dihitung saat runtime, posisi ZL2 berupa pecahan statis,
 * jadi layout "dipanggang" untuk satu layar referensi.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ZLConv = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /*  Expression evaluator (tanpa eval)                                  */
  /* ------------------------------------------------------------------ */

  function evalExpr(src, vars, density) {
    const s = String(src == null ? '' : src);
    let i = 0;
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };

    const getVar = (name) => {
      switch (name) {
        case 'screen_width': return vars.screen_width;
        case 'screen_height': return vars.screen_height;
        case 'margin': return vars.margin;
        case 'preferred_scale': return vars.preferred_scale;
        case 'width': return vars.width;
        case 'height': return vars.height;
        case 'top': case 'left': return 0;
        case 'right': return vars.screen_width - vars.width;
        case 'bottom': return vars.screen_height - vars.height;
        default: throw new Error('variabel tidak dikenal: ${' + name + '}');
      }
    };

    function expression() {
      let v = term(); ws();
      while (i < s.length && (s[i] === '+' || s[i] === '-')) {
        const op = s[i++]; const r = term();
        v = op === '+' ? v + r : v - r; ws();
      }
      return v;
    }
    function term() {
      let v = unary(); ws();
      while (i < s.length && (s[i] === '*' || s[i] === '/')) {
        const op = s[i++]; const r = unary();
        v = op === '*' ? v * r : v / r; ws();
      }
      return v;
    }
    function unary() {
      ws();
      if (s[i] === '-') { i++; return -unary(); }
      if (s[i] === '+') { i++; return unary(); }
      return power();
    }
    function power() {
      const b = primary(); ws();
      if (s[i] === '^') { i++; return Math.pow(b, unary()); }
      return b;
    }
    function primary() {
      ws();
      if (s[i] === '(') {
        i++; const v = expression(); ws();
        if (s[i] !== ')') throw new Error('kurung tutup hilang');
        i++; return v;
      }
      if (s[i] === '$' && s[i + 1] === '{') {
        const j = s.indexOf('}', i);
        if (j < 0) throw new Error('${ tidak ditutup');
        const name = s.slice(i + 2, j).trim(); i = j + 1;
        return getVar(name);
      }
      const num = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (num) { i += num[0].length; return parseFloat(num[0]); }
      const id = /^[A-Za-z_]\w*/.exec(s.slice(i));
      if (id) {
        const name = id[0]; i += name.length; ws();
        if (s[i] !== '(') throw new Error('fungsi tanpa kurung: ' + name);
        i++; const arg = expression(); ws();
        if (s[i] !== ')') throw new Error('kurung tutup hilang setelah ' + name + '(');
        i++;
        // Pojav: px(dp) -> pixels, dp(px) -> dp
        if (name === 'px') return arg * density;
        if (name === 'dp') return arg / density;
        throw new Error('fungsi tidak dikenal: ' + name + '()');
      }
      throw new Error('karakter tak terduga "' + (s[i] || 'EOF') + '" pada posisi ' + i);
    }

    const out = expression(); ws();
    if (i < s.length) throw new Error('sisa ekspresi: "' + s.slice(i) + '"');
    if (!isFinite(out)) throw new Error('hasil bukan angka');
    return out;
  }

  /* ------------------------------------------------------------------ */
  /*  Key tables                                                         */
  /* ------------------------------------------------------------------ */

  const GLFW_NAMES = {
    32: 'SPACE', 39: 'APOSTROPHE', 44: 'COMMA', 45: 'MINUS', 46: 'PERIOD', 47: 'SLASH',
    59: 'SEMICOLON', 61: 'EQUAL', 91: 'LEFT_BRACKET', 92: 'BACKSLASH', 93: 'RIGHT_BRACKET',
    96: 'GRAVE_ACCENT', 161: 'WORLD_1', 162: 'WORLD_2',
    256: 'ESCAPE', 257: 'ENTER', 258: 'TAB', 259: 'BACKSPACE', 260: 'INSERT', 261: 'DELETE',
    262: 'RIGHT', 263: 'LEFT', 264: 'DOWN', 265: 'UP', 266: 'PAGE_UP', 267: 'PAGE_DOWN',
    268: 'HOME', 269: 'END', 280: 'CAPS_LOCK', 281: 'SCROLL_LOCK', 282: 'NUM_LOCK',
    283: 'PRINT_SCREEN', 284: 'PAUSE',
    330: 'KP_DECIMAL', 331: 'KP_DIVIDE', 332: 'KP_MULTIPLY', 333: 'KP_SUBTRACT',
    334: 'KP_ADD', 335: 'KP_ENTER', 336: 'KP_EQUAL',
    340: 'LEFT_SHIFT', 341: 'LEFT_CONTROL', 342: 'LEFT_ALT', 343: 'LEFT_SUPER',
    344: 'RIGHT_SHIFT', 345: 'RIGHT_CONTROL', 346: 'RIGHT_ALT', 347: 'RIGHT_SUPER', 348: 'MENU'
  };
  function glfwName(code) {
    if (code >= 48 && code <= 57) return 'GLFW_KEY_' + String.fromCharCode(code);
    if (code >= 65 && code <= 90) return 'GLFW_KEY_' + String.fromCharCode(code);
    if (code >= 290 && code <= 314) return 'GLFW_KEY_F' + (code - 289);
    if (code >= 320 && code <= 329) return 'GLFW_KEY_KP_' + (code - 320);
    return GLFW_NAMES[code] ? 'GLFW_KEY_' + GLFW_NAMES[code] : null;
  }

  /**
   * Tombol khusus ZL1 (Pojav) = keycode negatif.
   *  -1 keyboard, -2 GUI toggle, -3 mouse kiri, -4 mouse kanan, -5 virtual mouse,
   *  -6 mouse tengah, -7 scroll up, -8 scroll down, -9 menu
   * Entri `guess` belum dicocokkan dengan source ZL2 - bisa diubah dari UI.
   */
  const DEFAULT_SPECIAL = {
    '-1': { type: 'launcher_event', key: 'launcher.event.switch_ime', label: 'Keyboard (-1)' },
    '-2': { type: '__toggle_gui__', key: '', label: 'GUI toggle (-2)' },
    '-3': { type: 'launcher_event', key: 'GLFW_MOUSE_BUTTON_LEFT', label: 'Mouse kiri (-3)' },
    '-4': { type: 'launcher_event', key: 'GLFW_MOUSE_BUTTON_RIGHT', label: 'Mouse kanan (-4)' },
    '-5': null,
    '-6': { type: 'launcher_event', key: 'GLFW_MOUSE_BUTTON_MIDDLE', label: 'Mouse tengah (-6)', guess: true },
    '-7': { type: 'launcher_event', key: 'launcher.event.scroll_up', label: 'Scroll up (-7)', guess: true },
    '-8': { type: 'launcher_event', key: 'launcher.event.scroll_down', label: 'Scroll down (-8)', guess: true },
    '-9': null
  };
  /** Penanda internal: virtual mouse tidak ada di ZL2, tapi ZL1 (-5) dan DroidBridge punya; dibawa lewat perantara ZL2. */
  const VMOUSE = 'zcontrol.virtual_mouse';
  const SPECIAL_LABELS = {
    '-5': 'Virtual mouse (-5) — tidak ada padanan di ZL2',
    '-9': 'Menu (-9) — tidak ada padanan yang diketahui'
  };

  const SCREEN_PRESETS = [
    { id: 'p2400', label: '2400 × 1080 · 420 dpi (HP 20:9 umum)', w: 2400, h: 1080, dpi: 420 },
    { id: 'p2408', label: '2408 × 1080 · 420 dpi', w: 2408, h: 1080, dpi: 420 },
    { id: 'p2340', label: '2340 × 1080 · 400 dpi (19.5:9)', w: 2340, h: 1080, dpi: 400 },
    { id: 'p1612', label: '1612 × 720 · 320 dpi (HP entry-level)', w: 1612, h: 720, dpi: 320 },
    { id: 'p1600', label: '1600 × 720 · 320 dpi', w: 1600, h: 720, dpi: 320 },
    { id: 'p3200', label: '3200 × 1440 · 560 dpi', w: 3200, h: 1440, dpi: 560 },
    { id: 'p2560', label: '2560 × 1600 · 280 dpi (tablet)', w: 2560, h: 1600, dpi: 280 }
  ];

  const DEFAULT_OPTIONS = {
    screenW: 2400,
    screenH: 1080,
    dpi: 420,
    scale: null,          // null -> pakai zl1.scaledAt (atau 100)
    border: 'auto',       // 'auto' | 'none' | integer dp
    blankDots: false,
    keepUnsupported: false,
    special: null,
    pressedBg: 3012069512,   // 0xB3888888, sama dengan style bawaan ZL2
    editorVersion: 12
  };

  /* Layar referensi untuk pratinjau perpustakaan & thumbnail */
  const PREVIEW_SCREEN = { w: 2400, h: 1080, dpi: 420 };

  /* ------------------------------------------------------------------ */
  /*  Helpers                                                            */
  /* ------------------------------------------------------------------ */

  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : (d === undefined ? 0 : d));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const u32 = (v) => (num(v) >>> 0);
  const round1 = (v) => Math.round(v * 10) / 10;
  const round2 = (v) => Math.round(v * 100) / 100;

  function makeIdFactory() {
    const used = new Set();
    const hex = () => {
      let a;
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        a = new Uint8Array(1); crypto.getRandomValues(a); return a[0].toString(16).padStart(2, '0');
      }
      return Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
    };
    return function (bytes) {
      for (;;) {
        let id = ''; for (let k = 0; k < bytes; k++) id += hex();
        if (!used.has(id)) { used.add(id); return id; }
      }
    };
  }

  const tstr = (s) => ({ default: String(s == null ? '' : s), matchQueue: [] });

  /* ------------------------------------------------------------------ */
  /*  Converter ZL1 -> ZL2                                               */
  /* ------------------------------------------------------------------ */

  /** Pintu konversi: memilih jalur ZL1/Pojav atau DroidBridge dari isi file. */
  function convert(data, userOpts) {
    if (!data || typeof data !== 'object') throw new Error('File kosong atau bukan JSON object.');
    if (isDroidBridge(data)) return convertDroidBridge(data, userOpts);
    return convertZL1(data, userOpts);
  }

  function convertZL1(zl1, userOpts) {
    if (!zl1 || typeof zl1 !== 'object') throw new Error('File kosong atau bukan JSON object.');
    if (Array.isArray(zl1.layers) && zl1.info) throw new Error('File ini sudah berformat ZL2, tidak perlu dikonversi.');
    if (!Array.isArray(zl1.mControlDataList)) throw new Error('Bukan control ZL1/Pojav: "mControlDataList" tidak ditemukan.');

    const o = Object.assign({}, DEFAULT_OPTIONS, userOpts || {});
    const special = Object.assign({}, DEFAULT_SPECIAL, (userOpts && userOpts.special) || {});
    const SW = num(o.screenW, 2400), SH = num(o.screenH, 1080);
    if (SW <= 0 || SH <= 0 || num(o.dpi) <= 0) throw new Error('Ukuran layar / dpi harus lebih dari 0.');
    const density = o.dpi / 160;
    const scale = o.scale == null || o.scale === '' ? num(zl1.scaledAt, 100) : num(o.scale, 100);

    const warnings = [];
    const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
    const newId = makeIdFactory();
    const stats = { buttons: 0, drawers: 0, drawerButtons: 0, joysticks: 0, dropped: 0, clamped: 0, exprErrors: 0 };

    /* ---- geometry ---- */
    function geometry(c, label) {
      const wDp = num(c.width, 50) * scale / 100;
      const hDp = num(c.height, 50) * scale / 100;
      const wPx = wDp * density, hPx = hDp * density;
      const vars = { screen_width: SW, screen_height: SH, margin: 2 * density, preferred_scale: scale, width: wPx, height: hPx };
      const ev = (expr, axis) => {
        try { return evalExpr(expr, vars, density); }
        catch (e) { stats.exprErrors++; warn('Ekspresi ' + axis + ' tombol "' + label + '" gagal dibaca (' + e.message + ') → dipakai 0.'); return 0; }
      };
      return { wDp, hDp, wPx, hPx, xPx: ev(c.dynamicX, 'X'), yPx: ev(c.dynamicY, 'Y') };
    }
    function toPosition(g) {
      const rx = SW - g.wPx, ry = SH - g.hPx;
      let fx = rx > 0 ? g.xPx / rx : 0, fy = ry > 0 ? g.yPx / ry : 0;
      // hanya dilaporkan bila tombol benar-benar keluar layar (>1% tinggi layar)
      const over = Math.max(-g.xPx, g.xPx - rx, -g.yPx, g.yPx - ry);
      if (over > SH * 0.01) stats.clamped++;
      return { x: Math.round(clamp(fx, 0, 1) * 10000), y: Math.round(clamp(fy, 0, 1) * 10000) };
    }
    function toSize(g) {
      return {
        type: 'percentage',
        widthDp: round2(g.wDp), heightDp: round2(g.hDp),
        widthPercentage: Math.max(1, Math.round(g.wPx / SH * 10000)),
        heightPercentage: Math.max(1, Math.round(g.hPx / SH * 10000)),
        widthReference: 'screen_height', heightReference: 'screen_height'
      };
    }

    /* ---- styles ---- */
    const styleMap = new Map(); const styles = [];
    function styleFor(c, g) {
      const bg = u32(c.bgColor), stroke = u32(c.strokeColor);
      let bw;
      if (o.border === 'none') bw = 0;
      else if (typeof o.border === 'number') bw = (stroke >>> 24) === 0 ? 0 : Math.max(0, Math.round(o.border));
      else bw = ((stroke >>> 24) === 0 || num(c.strokeWidth) <= 0) ? 0 : Math.max(1, Math.round(num(c.strokeWidth)));
      const r = round1(Math.min(g.wDp, g.hDp) / 2 * clamp(num(c.cornerRadius), 0, 100) / 100);
      const alpha = clamp(num(c.opacity, 1), 0, 1);
      const key = [bg, stroke, bw, r, alpha].join('|');
      if (styleMap.has(key)) return styleMap.get(key);
      const radius = { topStart: r, topEnd: r, bottomEnd: r, bottomStart: r };
      const side = () => ({
        alpha, pressedAlpha: alpha,
        backgroundColor: bg, pressedBackgroundColor: o.pressedBg,
        contentColor: 4294967295, pressedContentColor: 4294967295,
        borderWidth: bw, pressedBorderWidth: bw,
        borderColor: stroke, pressedBorderColor: stroke,
        borderRadius: Object.assign({}, radius), pressedBorderRadius: Object.assign({}, radius)
      });
      const uuid = newId(6);
      styles.push({ name: 'ZL1 style ' + (styles.length + 1), uuid, animateSwap: false, commonStyle: false, lightStyle: side(), darkStyle: side() });
      styleMap.set(key, uuid);
      return uuid;
    }

    /* ---- events ---- */
    const layerIds = { main: newId(6), gui: newId(6), move: newId(6) };

    function eventsFor(keycodes, label) {
      const events = []; let unsupported = 0, total = 0, needsGuiLayer = false;
      for (const k of (Array.isArray(keycodes) ? keycodes : [])) {
        if (!k) continue; total++;
        if (k < 0) {
          if (k === -5 && o.hubExtras) { events.push({ type: 'launcher_event', key: VMOUSE }); continue; }
          const sp = special[String(k)];
          if (!sp) { unsupported++; warn('Tombol "' + label + '": kode khusus ' + k + ' (' + (SPECIAL_LABELS[String(k)] || 'tidak dikenal') + ') tidak punya padanan ZL2.'); continue; }
          if (sp.type === '__toggle_gui__') { events.push({ __toggle: true }); needsGuiLayer = true; continue; }
          events.push({ type: sp.type, key: sp.key });
          if (sp.guess) warn('Event "' + sp.key + '" (' + sp.label + ') belum terverifikasi dengan source ZL2 — tes di game, kalau tidak jalan ganti manual di editor ZL2.');
        } else {
          const name = glfwName(k);
          if (!name) { unsupported++; warn('Tombol "' + label + '": keycode ' + k + ' tidak dikenal.'); continue; }
          events.push({ type: 'key', key: name });
        }
      }
      return { events, unsupported, total, needsGuiLayer };
    }
    function visibilityOf(c, label) {
      const g = c.displayInGame !== false, m = c.displayInMenu !== false;
      if (g && m) return 'always';
      if (g) return 'in_game';
      if (m) return 'in_menu';
      warn('Tombol "' + label + '" tidak tampil di game maupun menu di ZL1 — diset "always".');
      return 'always';
    }
    function labelOf(c) { return (o.blankDots && String(c.name).trim() === '.') ? '' : c.name; }

    /* ---- buttons ---- */
    const guiButtons = [];     // tombol yang mengalihkan GUI (masuk layer gui yang selalu tampil)
    const mainButtons = [];
    const drawerLayers = [];

    function makeButton(c, labelOverride, fixedEvents) {
      const label = String(c.name == null ? '' : c.name).replace(/\n/g, ' ');
      const g = geometry(c, label);
      let ev = fixedEvents ? { events: fixedEvents, unsupported: 0, total: fixedEvents.length, needsGuiLayer: false } : eventsFor(c.keycodes, label);
      if (!fixedEvents && ev.total > 0 && ev.events.length === 0 && !o.keepUnsupported) { stats.dropped++; return null; }
      const btn = {
        text: tstr(labelOverride !== undefined ? labelOverride : labelOf(c)),
        uuid: newId(9),
        position: toPosition(g),
        buttonSize: toSize(g),
        buttonStyle: styleFor(c, g),
        visibilityType: visibilityOf(c, label),
        clickEvents: ev.events,
        isSwipple: !!c.isSwipeable,
        isPenetrable: !!c.passThruEnabled,
        isToggleable: !!c.isToggle
      };
      return { btn, needsGuiLayer: ev.needsGuiLayer };
    }

    for (const c of zl1.mControlDataList) {
      const r = makeButton(c);
      if (!r) continue;
      stats.buttons++;
      (r.needsGuiLayer ? guiButtons : mainButtons).push(r.btn);
    }

    /* ---- drawers -> tombol handle + layer tersembunyi berisi anak-anaknya ---- */
    for (const d of (zl1.mDrawerDataList || [])) {
      const p = d.properties || {};
      const kids = d.buttonProperties || [];
      const orient = String(d.orientation || 'FREE').toUpperCase();
      stats.drawers++;
      const layerUuid = newId(6);

      const hg = geometry(p, p.name);
      const handle = makeButton(p, undefined, [{ type: 'switch_layer', key: layerUuid }]);
      mainButtons.push(handle.btn);

      const layerBtns = [];
      kids.forEach((kc, idx) => {
        let child = kc;
        if (orient !== 'FREE') {
          // Pojav memaksa anak seukuran drawer dan menumpuknya menjauhi handle.
          child = Object.assign({}, kc, { width: p.width, height: p.height });
        }
        const r = makeButton(child);
        if (!r) return;
        if (orient !== 'FREE') {
          const g = geometry(child, kc.name);
          const step = (idx + 1);
          let xPx = hg.xPx, yPx = hg.yPx;
          if (orient === 'RIGHT') xPx += step * g.wPx;
          else if (orient === 'LEFT') xPx -= step * g.wPx;
          else if (orient === 'DOWN') yPx += step * g.hPx;
          else if (orient === 'UP') yPx -= step * g.hPx;
          r.btn.position = toPosition({ wPx: g.wPx, hPx: g.hPx, xPx, yPx });
          warn('Drawer "' + p.name + '" berorientasi ' + orient + ': posisi anak dihitung perkiraan (hanya FREE yang persis).');
        }
        stats.drawerButtons++;
        layerBtns.push(r.btn);
      });
      drawerLayers.push({
        name: String(p.name || 'Drawer'), uuid: layerUuid, hide: true,
        visibilityType: 'always', normalButtons: layerBtns
      });
    }

    /* ---- joystick (dasar) ---- */
    const joyBtns = [];
    for (const j of (zl1.mJoystickDataList || [])) {
      const g = geometry(j, j.name || 'joystick');
      const size = Math.max(g.wPx, g.hPx);
      const pos = toPosition({ wPx: size, hPx: size, xPx: g.xPx, yPx: g.yPx });
      joyBtns.push({
        uuid: newId(9), position: pos,
        sizePercentage: Math.max(1, Math.round(size / SH * 10000)),
        lockEvents: [{ type: 'key', key: 'GLFW_KEY_LEFT_CONTROL' }]
      });
      stats.joysticks++;
    }
    if (joyBtns.length) warn('Joystick dikonversi versi dasar (posisi + ukuran, lock = Ctrl).');

    /* ---- layers ---- */
    const layers = [];
    const contentLayerIds = [];
    layers.push({ name: 'main', uuid: layerIds.main, hide: false, visibilityType: 'always', normalButtons: mainButtons });
    contentLayerIds.push(layerIds.main);
    if (joyBtns.length) {
      layers.push({ name: 'move', uuid: layerIds.move, hide: false, visibilityType: 'in_game', joystickButtons: joyBtns });
      contentLayerIds.push(layerIds.move);
    }
    for (const dl of drawerLayers) layers.push(dl);

    if (guiButtons.length) {
      for (const b of guiButtons) b.clickEvents = b.clickEvents.flatMap((e) => e.__toggle ? contentLayerIds.map((id) => ({ type: 'switch_layer', key: id })) : [e]);
      layers.push({ name: 'gui', uuid: layerIds.gui, hide: false, visibilityType: 'always', normalButtons: guiButtons });
    }

    const info = zl1.mControlInfoDataList || {};
    const verStr = info.version != null ? String(info.version) : '1.0';
    const zl2 = {
      info: {
        name: tstr(info.name || 'Converted layout'),
        author: tstr(info.author || ''),
        description: tstr(info.desc || ''),
        versionCode: Math.max(0, Math.floor(parseFloat(verStr)) || 0),
        versionName: verStr
      },
      layers,
      styles,
      editorVersion: o.editorVersion
    };

    if (stats.dropped) warn(stats.dropped + ' tombol dilewati karena fungsinya tidak ada di ZL2.');
    if (stats.clamped) warn(stats.clamped + ' tombol berada di luar layar referensi dan ditempel ke tepi.');

    return {
      zl2, warnings, stats: Object.assign(stats, { styles: styles.length, layers: layers.length }),
      meta: { screenW: SW, screenH: SH, dpi: o.dpi, density, scale }
    };
  }


  /* ------------------------------------------------------------------ */
  /*  Converter DroidBridge Launcher -> ZL2                              */
  /* ------------------------------------------------------------------ */

  const DB_FORMAT = 'DroidBridgeTouchControls';
  function isDroidBridge(d) {
    return !!d && typeof d === 'object' && !Array.isArray(d) && d.format === DB_FORMAT && Array.isArray(d.controls);
  }

  /**
   * DroidBridge menyimpan posisi/ukuran dalam piksel pada kanvas sumber (sourceWidth x sourceHeight),
   * lengkap dengan jangkar tepi layar per tombol (positionAnchorX/Y). ZL2 memakai pecahan 0..10000
   * dari ruang gerak tombol dan ukuran relatif terhadap tinggi layar. Jadi:
   *  - ukuran  = piksel sumber, diskalakan dengan tinggi layar / sourceHeight (sama seperti ZL2),
   *  - posisi  = mengikuti jangkar (left/right/center, top/bottom/center); tanpa jangkar diregangkan proporsional.
   */
  function convertDroidBridge(db, userOpts) {
    if (!isDroidBridge(db)) throw new Error('Bukan control DroidBridge: format \"' + DB_FORMAT + '\" tidak ditemukan.');

    const o = Object.assign({}, DEFAULT_OPTIONS, userOpts || {});
    const special = Object.assign({}, DEFAULT_SPECIAL, (userOpts && userOpts.special) || {});
    const SW = num(o.screenW, 2400), SH = num(o.screenH, 1080);
    if (SW <= 0 || SH <= 0 || num(o.dpi) <= 0) throw new Error('Ukuran layar / dpi harus lebih dari 0.');
    const density = o.dpi / 160;

    const srcW = Math.max(1, num(db.sourceWidth, 1920)), srcH = Math.max(1, num(db.sourceHeight, 1080));
    const srcDen = Math.max(0.1, num(db.sourceDensity, 1));
    const coordMul = String(db.coordinateUnit).toLowerCase() === 'dp' ? srcDen : 1;
    const sizeMul = String(db.controlSizeUnit).toLowerCase() === 'dp' ? srcDen : 1;
    const k = SH / srcH;                                   // skala seragam berbasis tinggi layar
    const ps = isObj(db.profileSettings) ? db.profileSettings : {};
    const globalScale = clamp(num(ps.globalButtonScalePercent, 100), 1, 1000) / 100;
    const globalAlpha = clamp(num(ps.globalOpacity, 1), 0, 1);

    const warnings = [];
    const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
    const newId = makeIdFactory();
    const stats = { buttons: 0, drawers: 0, drawerButtons: 0, joysticks: 0, dropped: 0, clamped: 0, exprErrors: 0 };

    if (num(db.preferredScale, 100) !== 100) warn('preferredScale ' + db.preferredScale + '% di file DroidBridge tidak dipakai — cek ukuran tombol di ZL2.');
    if (db.profileSettings && db.profileSettings.virtualMouseEnabled) warn('Virtual mouse DroidBridge aktif di file ini, tetapi ZL2 tidak punya padanannya.');

    const layerIds = { main: newId(6), gui: newId(6), move: newId(6) };

    /* ---- geometri ---- */
    function geometry(c) {
      const mult = clamp(num(c.sizePercent, 100), 1, 1000) / 100 * globalScale;
      const w0 = Math.max(1, num(c.width, 100) * sizeMul), h0 = Math.max(1, num(c.height, 100) * sizeMul);
      const x0 = num(c.x) * coordMul, y0 = num(c.y) * coordMul;
      const wPx = w0 * mult * k, hPx = h0 * mult * k;
      const ax = String(c.positionAnchorX || '').toLowerCase(), ay = String(c.positionAnchorY || '').toLowerCase();
      let xPx, yPx;
      if (ax === 'left') xPx = x0 * k;
      else if (ax === 'right') xPx = SW - (srcW - x0) * k + (w0 - w0 * mult) * k;
      else if (ax === 'center') xPx = SW / 2 + (x0 + w0 / 2 - srcW / 2) * k - wPx / 2;
      else xPx = x0 / srcW * SW;
      if (ay === 'top') yPx = y0 * k;
      else if (ay === 'bottom') yPx = SH - (srcH - y0) * k + (h0 - h0 * mult) * k;
      else if (ay === 'center') yPx = SH / 2 + (y0 + h0 / 2 - srcH / 2) * k - hPx / 2;
      else yPx = y0 / srcH * SH;
      return { wPx, hPx, wDp: wPx / density, hDp: hPx / density, xPx, yPx, w0: w0 * mult, h0: h0 * mult };
    }
    function toPosition(g) {
      const rx = SW - g.wPx, ry = SH - g.hPx;
      const fx = rx > 0 ? g.xPx / rx : 0, fy = ry > 0 ? g.yPx / ry : 0;
      const over = Math.max(-g.xPx, g.xPx - rx, -g.yPx, g.yPx - ry);
      if (over > SH * 0.01) stats.clamped++;
      return { x: Math.round(clamp(fx, 0, 1) * 10000), y: Math.round(clamp(fy, 0, 1) * 10000) };
    }
    function toSize(g) {
      return {
        type: 'percentage',
        widthDp: round2(g.wDp), heightDp: round2(g.hDp),
        widthPercentage: Math.max(1, Math.round(g.wPx / SH * 10000)),
        heightPercentage: Math.max(1, Math.round(g.hPx / SH * 10000)),
        widthReference: 'screen_height', heightReference: 'screen_height'
      };
    }

    /* ---- style ---- */
    const styleMap = new Map(); const styles = [];
    function styleFor(c, g) {
      const bg = u32(c.backgroundColor), stroke = u32(c.strokeColor);
      const sw = num(c.strokeWidth) * sizeMul;
      let bw;
      if (o.border === 'none') bw = 0;
      else if (typeof o.border === 'number') bw = (stroke >>> 24) === 0 ? 0 : Math.max(0, Math.round(o.border));
      else bw = ((stroke >>> 24) === 0 || sw <= 0) ? 0 : Math.max(1, Math.round(sw * k / density));
      const r = round1(Math.max(0, Math.min(num(c.cornerRadius) * sizeMul * k / density, Math.min(g.wDp, g.hDp) / 2)));
      const alpha = clamp(num(c.opacity, 1) * globalAlpha, 0, 1);
      const pressed = c.toggle && c.toggleActiveColor != null ? u32(c.toggleActiveColor) : o.pressedBg;
      const key = [bg, stroke, bw, r, alpha, pressed].join('|');
      if (styleMap.has(key)) return styleMap.get(key);
      const radius = { topStart: r, topEnd: r, bottomEnd: r, bottomStart: r };
      const side = () => ({
        alpha, pressedAlpha: alpha,
        backgroundColor: bg, pressedBackgroundColor: pressed,
        contentColor: 4294967295, pressedContentColor: 4294967295,
        borderWidth: bw, pressedBorderWidth: bw,
        borderColor: stroke, pressedBorderColor: stroke,
        borderRadius: Object.assign({}, radius), pressedBorderRadius: Object.assign({}, radius)
      });
      const uuid = newId(6);
      styles.push({ name: 'DroidBridge style ' + (styles.length + 1), uuid, animateSwap: false, commonStyle: false, lightStyle: side(), darkStyle: side() });
      styleMap.set(key, uuid);
      return uuid;
    }

    /* ---- aksi -> clickEvents ---- */
    const MOUSE_BTN = { 0: 'GLFW_MOUSE_BUTTON_LEFT', 1: 'GLFW_MOUSE_BUTTON_RIGHT', 2: 'GLFW_MOUSE_BUTTON_MIDDLE' };
    function specialEvent(code, label) {
      const sp = special[String(code)];
      if (!sp) return null;
      if (sp.guess) warn('Event \"' + sp.key + '\" (' + sp.label + ') belum terverifikasi dengan source ZL2 — tes di game, kalau tidak jalan ganti manual di editor ZL2.');
      return { type: sp.type, key: sp.key };
    }
    // return { events, needsGui, drop, joystick } ; drop = alasan tombol dilewati
    function eventsFor(c, label) {
      const action = String(c.action || '').toLowerCase();
      const events = [];
      if (action === 'key') {
        const codes = (Array.isArray(c.keyCodes) && c.keyCodes.length ? c.keyCodes : (Array.isArray(c.keySlots) ? c.keySlots : [c.keyCode])).filter((v) => typeof v === 'number' && v > 0);
        const uniq = Array.from(new Set(codes.length ? codes : [num(c.keyCode)].filter((v) => v > 0)));
        if (!uniq.length) return { drop: 'tidak punya key code.' };
        for (const code of uniq) {
          const name = glfwName(code);
          if (!name) { warn('Tombol \"' + label + '\": keycode ' + code + ' tidak dikenal.'); continue; }
          events.push({ type: 'key', key: name });
        }
        if (!events.length) return { drop: 'semua key code-nya tidak dikenal.' };
        return { events };
      }
      if (action === 'mouse') {
        const name = MOUSE_BTN[num(c.mouseButton)];
        if (!name) return { drop: 'tombol mouse ' + c.mouseButton + ' tidak dikenal.' };
        if (num(c.mouseButton) === 2) warn('Tombol \"' + label + '\": klik tengah belum terverifikasi dengan source ZL2.');
        return { events: [{ type: 'launcher_event', key: name }] };
      }
      if (action === 'scroll') {
        const e = specialEvent(num(c.scrollY) >= 0 ? -7 : -8, label);
        return e ? { events: [e] } : { drop: 'scroll tidak punya padanan.' };
      }
      if (action === 'keyboard') {
        const e = specialEvent(-1, label);
        return e ? { events: [e] } : { drop: 'keyboard layar tidak punya padanan.' };
      }
      if (action === 'toggle_controls') return { events: [{ __toggle: true }], needsGui: true };
      if (action === 'virtual_mouse') return o.hubExtras ? { events: [{ type: 'launcher_event', key: VMOUSE }] } : { drop: 'virtual mouse tidak ada padanan di ZL2.' };
      if (/joystick/.test(action)) return { joystick: true };
      return { drop: 'aksi \"' + c.action + '\" belum didukung.' };
    }
    function visibilityOf(c, label) {
      const g = c.visibleInGame !== false, m = c.visibleInMenu !== false;
      if (g && m) return 'always';
      if (g) return 'in_game';
      if (m) return 'in_menu';
      warn('Tombol \"' + label + '\" tidak tampil di game maupun menu di DroidBridge — diset \"always\".');
      return 'always';
    }

    /* ---- tombol ---- */
    const mainButtons = [], guiButtons = [], joyBtns = [];
    let repeatCount = 0, hasImage = 0;
    for (const c of db.controls) {
      if (!isObj(c)) continue;
      const label = String(c.label == null ? '' : c.label).replace(/\n/g, ' ');
      const ev = eventsFor(c, label || String(c.action));
      const g = geometry(c);

      if (ev.joystick) {
        const size = Math.max(g.wPx, g.hPx);
        joyBtns.push({
          uuid: newId(9), position: toPosition({ wPx: size, hPx: size, xPx: g.xPx, yPx: g.yPx }),
          sizePercentage: Math.max(1, Math.round(size / SH * 10000)),
          lockEvents: c.joystickForwardLock ? [{ type: 'key', key: 'GLFW_KEY_LEFT_CONTROL' }] : []
        });
        stats.joysticks++;
        continue;
      }
      if (ev.drop) {
        stats.dropped++;
        warn('Tombol \"' + (label || c.action) + '\" dilewati: ' + ev.drop);
        continue;
      }
      if (c.repeatOnHold) repeatCount++;
      if (c.imageMode && c.imageMode !== 'background' && c.imageMode !== 'none') hasImage++;

      const btn = {
        text: tstr(label),
        uuid: newId(9),
        position: toPosition(g),
        buttonSize: toSize(g),
        buttonStyle: styleFor(c, g),
        visibilityType: visibilityOf(c, label),
        clickEvents: ev.events,
        isSwipple: !!c.swipeGesture,
        isPenetrable: !!c.mousePassThrough,
        isToggleable: !!c.toggle
      };
      stats.buttons++;
      // tombol GUI & tombol yang harus tetap tampil saat kontrol disembunyikan -> layer 'gui' yang selalu tampil
      (ev.needsGui || c.visibleWhenControlsHidden ? guiButtons : mainButtons).push(btn);
    }
    if (joyBtns.length) warn('Joystick dikonversi versi dasar (posisi + ukuran) — jenis aksi \"joystick\" DroidBridge diperkirakan, cek hasilnya di ZL2.');
    if (repeatCount) warn(repeatCount + ' tombol memakai \"repeatOnHold\" yang tidak ada di ZL2 — tombol ini jadi tombol biasa.');
    if (hasImage) warn(hasImage + ' tombol memakai gambar kustom yang tidak ikut terkonversi.');

    /* ---- layer ---- */
    const layers = [], contentLayerIds = [];
    layers.push({ name: 'main', uuid: layerIds.main, hide: false, visibilityType: 'always', normalButtons: mainButtons });
    contentLayerIds.push(layerIds.main);
    if (joyBtns.length) {
      layers.push({ name: 'move', uuid: layerIds.move, hide: false, visibilityType: 'in_game', joystickButtons: joyBtns });
      contentLayerIds.push(layerIds.move);
    }
    if (guiButtons.length) {
      for (const b of guiButtons) b.clickEvents = b.clickEvents.flatMap((e) => e.__toggle ? contentLayerIds.map((id) => ({ type: 'switch_layer', key: id })) : [e]);
      layers.push({ name: 'gui', uuid: layerIds.gui, hide: false, visibilityType: 'always', normalButtons: guiButtons });
    }

    const name = cleanName(db.name, 60) || cleanName(String(db.importedFileName || '').replace(/\.json$/i, ''), 60) || 'Converted layout';
    const zl2 = {
      info: {
        name: tstr(name),
        author: tstr(cleanName(db.author, 40)),
        description: tstr(cleanName(db.description, 200) || 'Dikonversi dari DroidBridge Launcher'),
        versionCode: 1,
        versionName: '1.0'
      },
      layers,
      styles,
      editorVersion: o.editorVersion
    };

    if (stats.clamped) warn(stats.clamped + ' tombol berada di luar layar referensi dan ditempel ke tepi.');

    return {
      zl2, warnings, stats: Object.assign(stats, { styles: styles.length, layers: layers.length }),
      meta: { screenW: SW, screenH: SH, dpi: o.dpi, density, scale: 100 }
    };
  }

  /* ------------------------------------------------------------------ */
  /*  Konversi ke semua arah: sumber -> ZL2 (hub) -> target              */
  /* ------------------------------------------------------------------ */

  const CREDIT = { name: 'zcontrol.', url: 'https://zcontrol.vercel.app' };
  const TARGETS = {
    zl2: { id: 'zl2', label: 'Zalith Launcher 2', compat: ['zl2'] },
    zl1: { id: 'zl1', label: 'Zalith Launcher 1 / PojavLauncher', compat: ['pojav', 'zl1'] },
    droidbridge: { id: 'droidbridge', label: 'DroidBridge Launcher', compat: ['droidbridge'] }
  };
  const TARGET_ORDER = ['zl2', 'zl1', 'droidbridge'];

  const CREDIT_RE = /\s*-\s*Convert by:\s*zcontrol\.?\s*$/i;
  /** "Farzx ZL2 Control V1" -> "Farzx ZL2 Control V1 - Convert by: zcontrol." (tidak dobel kalau sudah ada). */
  function withCredit(name) {
    const n = String(name == null ? '' : name).trim();
    return CREDIT_RE.test(n) ? n : (n ? n + ' - ' : '') + 'Convert by: ' + CREDIT.name;
  }

  const GLFW_CODE = (() => {
    const m = {};
    for (let c = 32; c <= 348; c++) { const n = glfwName(c); if (n) m[n] = c; }
    return m;
  })();
  const SPECIAL_CODE = (() => {
    const m = {};
    Object.keys(DEFAULT_SPECIAL).forEach((code) => {
      const sp = DEFAULT_SPECIAL[code];
      if (sp && sp.type === 'launcher_event') m[sp.key] = Number(code);
    });
    return m;
  })();

  SPECIAL_CODE[VMOUSE] = -5;

  function uuid4() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    const h = (n) => { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 16).toString(16); return s; };
    return h(8) + '-' + h(4) + '-4' + h(3) + '-' + '89ab'[Math.floor(Math.random() * 4)] + h(3) + '-' + h(12);
  }

  /**
   * ZL2 -> model datar: semua ukuran sudah dalam piksel layar (SW x SH), event sudah dibaca,
   * layer tersembunyi yang dibuka lewat tombol "switch_layer" dijadikan anak tombol itu (drawer).
   */
  function normalizeZL2(zl2, SW, SH, density, warn) {
    const scr = { w: SW, h: SH, density };
    const styles = {};
    (zl2.styles || []).forEach((s) => { if (s && s.uuid) styles[s.uuid] = s; });
    const layers = Array.isArray(zl2.layers) ? zl2.layers.filter(isObj) : [];
    const byId = {};
    layers.forEach((L) => { if (L.uuid) byId[L.uuid] = L; });

    const lvis = (v) => (v === 'in_game' || v === 'in_menu' ? v : 'always');
    const merge = (a, b) => {                       // irisan visibilitas layer & tombol
      a = lvis(a); b = lvis(b);
      if (a === 'always') return b;
      if (b === 'always') return a;
      return a === b ? a : null;
    };
    const model = { buttons: [], joysticks: [], unreachable: 0, toggled: new Set(), hasGui: false };
    const referenced = new Set();
    const labelOf = (b) => (b.text && b.text.default != null ? String(b.text.default) : '').replace(/\n/g, ' ');

    const record = (b, L) => {
      const sz = b.buttonSize || {}, p = b.position || {};
      const w = dimPx(sz, 'width', scr), h = dimPx(sz, 'height', scr);
      const st = styles[b.buttonStyle], ls = st && isObj(st.lightStyle) ? st.lightStyle : {};
      const vis = merge(L.visibilityType, b.visibilityType);
      return {
        label: labelOf(b), w, h,
        x: num(p.x) / 10000 * Math.max(0, SW - w), y: num(p.y) / 10000 * Math.max(0, SH - h),
        bg: u32(ls.backgroundColor), stroke: u32(ls.borderColor), bw: num(ls.borderWidth),
        r: isObj(ls.borderRadius) ? num(ls.borderRadius.topStart) : 0,
        alpha: clamp(num(ls.alpha, 1), 0, 1),
        pressed: ls.pressedBackgroundColor == null ? DEFAULT_OPTIONS.pressedBg : u32(ls.pressedBackgroundColor),
        game: vis !== 'in_menu', menu: vis !== 'in_game',
        toggle: !!b.isToggleable, swipe: !!b.isSwipple, pass: !!b.isPenetrable,
        events: Array.isArray(b.clickEvents) ? b.clickEvents.filter(isObj) : [],
        kind: 'normal', layer: L, children: null
      };
    };

    layers.forEach((L) => {
      if (L.hide) return;                           // layer tersembunyi dibuka lewat tombol drawer-nya
      (L.normalButtons || []).filter(isObj).forEach((b) => {
        const r = record(b, L);
        const targets = r.events.filter((e) => e.type === 'switch_layer').map((e) => e.key);
        const hiddenId = targets.find((id) => byId[id] && byId[id].hide);
        if (hiddenId) {
          const D = byId[hiddenId];
          referenced.add(hiddenId);
          r.kind = 'drawer';
          r.children = (D.normalButtons || []).filter(isObj).map((c) => record(c, D));
        } else if (targets.length) {
          r.kind = 'gui';
          targets.forEach((id) => model.toggled.add(id));
          model.hasGui = true;
        }
        model.buttons.push(r);
      });
      (L.joystickButtons || []).filter(isObj).forEach((j) => {
        const size = typeof j.sizePercentage === 'number' ? j.sizePercentage / 10000 * SH : 0.2 * SH, p = j.position || {};
        const v = lvis(L.visibilityType);
        model.joysticks.push({
          w: size, h: size,
          x: num(p.x) / 10000 * Math.max(0, SW - size), y: num(p.y) / 10000 * Math.max(0, SH - size),
          game: v !== 'in_menu', menu: v !== 'in_game', layer: L,
          lock: (Array.isArray(j.lockEvents) ? j.lockEvents : []).some((e) => e && e.key === 'GLFW_KEY_LEFT_CONTROL')
        });
      });
    });
    layers.forEach((L) => { if (L.hide && L.uuid && !referenced.has(L.uuid)) model.unreachable += (L.normalButtons || []).length; });
    if (model.unreachable) warn(model.unreachable + ' tombol di layer tersembunyi tidak punya tombol pembuka, jadi dilewati.');
    return model;
  }

  const sInt = (v) => v | 0;                         // u32 -> int bertanda (format Gson/Android)

  /* ---- ZL2 -> ZL1 / PojavLauncher ---- */
  function writeZL1(model, g, info, warn) {
    const { SW, SH, density } = g;
    const stats = { buttons: 0, drawers: 0, joysticks: 0, dropped: 0 };
    const f4 = (v) => Math.round(v * 10000) / 10000;
    // ekspresi mengikuti pecahan ZL2: x = pecahan * (lebar layar - lebar tombol) = ${right} * pecahan
    const exprX = (x, w) => { const free = SW - w, f = free > 0 ? clamp(x / free, 0, 1) : 0; return f <= 0 ? '0' : f >= 1 ? '${right}' : '${right} * ' + f4(f); };
    const exprY = (y, h) => { const free = SH - h, f = free > 0 ? clamp(y / free, 0, 1) : 0; return f <= 0 ? '0' : f >= 1 ? '${bottom}' : '${bottom} * ' + f4(f); };

    const codesOf = (b) => {
      if (b.kind === 'gui') return [-2];
      const out = [];
      b.events.forEach((e) => {
        const c = e.type === 'key' ? GLFW_CODE[e.key] : (e.type === 'launcher_event' ? SPECIAL_CODE[e.key] : undefined);
        if (c === undefined) { warn('Tombol "' + b.label + '": aksi ' + e.type + (e.key ? ' ' + e.key : '') + ' tidak punya padanan di ZL1/Pojav.'); return; }
        out.push(c);
      });
      if (out.length > 4) { warn('Tombol "' + b.label + '" punya lebih dari 4 aksi; ZL1/Pojav hanya mendukung 4, sisanya dibuang.'); out.length = 4; }
      return out;
    };
    const ctl = (b, codes) => {
      const wDp = round2(b.w / density), hDp = round2(b.h / density), minDp = Math.min(wDp, hDp);
      return {
        name: b.label, isDynamicBtn: true,
        dynamicX: exprX(b.x, b.w), dynamicY: exprY(b.y, b.h),
        width: wDp, height: hDp,
        keycodes: [codes[0] || 0, codes[1] || 0, codes[2] || 0, codes[3] || 0],
        opacity: round2(b.alpha), bgColor: sInt(b.bg), strokeColor: sInt(b.stroke),
        strokeWidth: b.bw > 0 ? b.bw : 0,
        cornerRadius: minDp > 0 ? round1(clamp(b.r / (minDp / 2) * 100, 0, 100)) : 0,
        isSwipeable: b.swipe, passThruEnabled: b.pass, isToggle: b.toggle,
        displayInGame: b.game, displayInMenu: b.menu
      };
    };
    const usable = (b, codes) => !(b.events.length && !codes.length);   // punya aksi tapi semuanya tak terpetakan -> buang

    const list = [], drawers = [], joys = [];
    model.buttons.forEach((b) => {
      if (b.kind === 'drawer') {
        const kids = [];
        b.children.forEach((c) => {
          const codes = codesOf(c);
          if (!usable(c, codes)) { stats.dropped++; return; }
          kids.push(ctl(c, codes)); stats.buttons++;
        });
        drawers.push({ orientation: 'FREE', properties: ctl(b, []), buttonProperties: kids });
        stats.drawers++; stats.buttons++;
        return;
      }
      const codes = codesOf(b);
      if (!usable(b, codes)) { stats.dropped++; return; }
      list.push(ctl(b, codes)); stats.buttons++;
    });
    model.joysticks.forEach((j) => {
      const minDp = j.w / density;
      joys.push({
        name: 'joystick', isDynamicBtn: true, dynamicX: exprX(j.x, j.w), dynamicY: exprY(j.y, j.h),
        width: round2(minDp), height: round2(j.h / density), keycodes: [87, 65, 83, 68],
        opacity: 1, bgColor: sInt(0x4D000000), strokeColor: 0, strokeWidth: 0, cornerRadius: 100,
        isSwipeable: false, passThruEnabled: false, isToggle: false, displayInGame: j.game, displayInMenu: j.menu,
        forwardLock: j.lock, absolute: false
      });
      stats.joysticks++;
    });
    if (drawers.length) warn(drawers.length + ' drawer dibuat dari layer tersembunyi (orientasi FREE).');
    if (stats.dropped) warn(stats.dropped + ' tombol dilewati karena aksinya tidak ada di ZL1/Pojav.');
    warn('Struktur ZL1/Pojav ditulis dari format umumnya (version 6) — tes impor di launcher; kalau ditolak, kirim contoh file aslinya biar disesuaikan.');
    return {
      stats,
      out: {
        version: 6, scaledAt: 100,
        mControlDataList: list, mDrawerDataList: drawers, mJoystickDataList: joys,
        mControlInfoDataList: { name: info.name, author: info.author, version: info.version, desc: info.desc }
      }
    };
  }

  /* ---- ZL2 -> DroidBridge ---- */
  function writeDroidBridge(model, g, info, warn) {
    const { SW, SH, density } = g;
    const k = 1080 / SH, W0 = Math.max(1, Math.round(SW * k));       // kanvas sumber: tinggi 1080, lebar mengikuti rasio layar
    const stats = { buttons: 0, drawers: 0, joysticks: 0, dropped: 0 };
    const pad4 = (a) => [a[0] || 0, a[1] || 0, a[2] || 0, a[3] || 0];
    const blank = (label) => ({
      id: uuid4(), label, action: 'key', keyCode: 32, keyCodes: [32], keySlots: [32, 0, 0, 0], mouseButton: 0, scrollY: 0,
      x: 0, y: 0, width: 100, height: 100, sizePercent: 100, opacity: 0.85, cornerRadius: 10, strokeWidth: 1,
      strokeColor: 1442840575, backgroundColor: -1940493688, toggleActiveColor: -867389616,
      imageMode: 'background', imageScalePercent: 100, imageOffsetXPercent: 0, imageOffsetYPercent: 0,
      toggle: false, repeatOnHold: false, visibleInGame: true, visibleInMenu: true, visibleWhenControlsHidden: false,
      mousePassThrough: false, swipeGesture: false, joystickAbsolute: false, joystickForwardLock: false, joystickDeadzonePercent: 16
    });
    // anchor hanya memakai nilai yang ada di file contoh: X = left/right, Y = top/center/bottom
    const place = (c, r) => {
      const x = r.x * k, y = r.y * k, w = Math.max(1, r.w * k), h = Math.max(1, r.h * k);
      c.x = round2(x); c.y = round2(y); c.width = round2(w); c.height = round2(h);
      c.positionAnchorX = (x + w / 2) / W0 < 0.5 ? 'left' : 'right';
      const cy = (y + h / 2) / 1080;
      c.positionAnchorY = cy < 1 / 3 ? 'top' : cy > 2 / 3 ? 'bottom' : 'center';
    };
    const look = (c, b) => {
      c.opacity = round2(b.alpha); c.backgroundColor = sInt(b.bg); c.strokeColor = sInt(b.stroke);
      c.strokeWidth = (b.stroke >>> 24) && b.bw > 0 ? Math.max(1, round1(b.bw * density * k)) : 0;
      c.cornerRadius = Math.max(0, round1(b.r * density * k));
      c.toggleActiveColor = sInt(b.pressed);
      c.toggle = b.toggle; c.swipeGesture = b.swipe; c.mousePassThrough = b.pass;
      c.visibleInGame = b.game; c.visibleInMenu = b.menu;
    };
    const hiddenWhenOff = (b) => model.hasGui && !(b.layer && b.layer.uuid && model.toggled.has(b.layer.uuid));

    // aksi ZL2 -> aksi DroidBridge; false = tidak ada padanan
    const setAction = (c, b) => {
      if (b.kind === 'gui') { c.action = 'toggle_controls'; c.visibleWhenControlsHidden = true; return true; }
      const keys = b.events.filter((e) => e.type === 'key').map((e) => GLFW_CODE[e.key]).filter((v) => v !== undefined);
      const lau = b.events.filter((e) => e.type === 'launcher_event').map((e) => e.key);
      if (lau.length) {
        const key = lau[0];
        if (keys.length) warn('Tombol "' + b.label + '" mencampur tombol keyboard dan aksi launcher; DroidBridge hanya satu aksi, dipakai aksi launcher.');
        if (key === 'GLFW_MOUSE_BUTTON_LEFT') { c.action = 'mouse'; c.mouseButton = 0; return true; }
        if (key === 'GLFW_MOUSE_BUTTON_RIGHT') { c.action = 'mouse'; c.mouseButton = 1; return true; }
        if (key === 'GLFW_MOUSE_BUTTON_MIDDLE') { c.action = 'mouse'; c.mouseButton = 2; return true; }
        if (key === 'launcher.event.scroll_up') { c.action = 'scroll'; c.scrollY = 1; return true; }
        if (key === 'launcher.event.scroll_down') { c.action = 'scroll'; c.scrollY = -1; return true; }
        if (key === 'launcher.event.switch_ime') { c.action = 'keyboard'; return true; }
        if (key === VMOUSE) { c.action = 'virtual_mouse'; return true; }
        warn('Tombol "' + b.label + '": aksi ' + key + ' tidak punya padanan di DroidBridge.');
        return false;
      }
      if (!keys.length) return false;
      const codes = keys.slice(0, 4);
      if (keys.length > 4) warn('Tombol "' + b.label + '" punya lebih dari 4 tombol; DroidBridge hanya mendukung 4, sisanya dibuang.');
      c.action = 'key'; c.keyCode = codes[0]; c.keyCodes = codes; c.keySlots = pad4(codes);
      return true;
    };

    const controls = [];
    let droppedInDrawers = 0;
    model.buttons.forEach((b) => {
      if (b.kind === 'drawer') { stats.drawers++; droppedInDrawers += 1 + b.children.length; return; }
      const c = blank(b.label);
      if (!setAction(c, b)) { stats.dropped++; return; }
      place(c, b); look(c, b);
      if (b.kind !== 'gui') c.visibleWhenControlsHidden = hiddenWhenOff(b);
      controls.push(c); stats.buttons++;
    });
    if (droppedInDrawers) { stats.dropped += droppedInDrawers; warn('DroidBridge tidak punya drawer / layer tersembunyi — ' + droppedInDrawers + ' tombol (handle drawer + isinya) dilewati.'); }

    // joystick ZL2 -> pad WASD 3x3 (pola yang sama dengan file contoh DroidBridge)
    const PAD = [
      ['AW', [87, 65], 0, 0], ['W', [87], 1, 0], ['WD', [87, 68], 2, 0],
      ['A', [65], 0, 1], ['D', [68], 2, 1],
      ['AS', [83, 65], 0, 2], ['S', [83], 1, 2], ['SD', [83, 68], 2, 2]
    ];
    model.joysticks.forEach((j) => {
      const cell = j.w / 3;
      PAD.forEach((p) => {
        const c = blank(p[0]);
        c.action = 'key'; c.keyCode = p[1][0]; c.keyCodes = p[1].slice(); c.keySlots = pad4(p[1]);
        place(c, { x: j.x + p[2] * cell, y: j.y + p[3] * cell, w: cell, h: cell });
        c.visibleInGame = j.game; c.visibleInMenu = j.menu;
        c.visibleWhenControlsHidden = hiddenWhenOff(j);
        controls.push(c);
      });
      stats.joysticks++; stats.buttons += PAD.length;
    });
    if (model.joysticks.length) warn('Joystick ZL2 diubah jadi pad WASD (8 tombol) karena DroidBridge tidak punya joystick yang diketahui formatnya.');
    if (stats.dropped && !droppedInDrawers) warn(stats.dropped + ' tombol dilewati karena aksinya tidak ada di DroidBridge.');
    warn('Hasil DroidBridge mengikuti struktur file contoh DroidBridge (version 8) — tes impor di launcher.');
    return {
      stats,
      out: {
        format: DB_FORMAT, version: 8, name: info.name,
        importedFileName: String(info.base || 'control').replace(/[\\/:*?"<>|]+/g, '_') + '.json',
        preferredScale: 100, coordinateUnit: 'px', coordinateProfile: 'droidbridge', controlSizeUnit: 'px',
        sourceWidth: W0, sourceHeight: 1080, sourceDensity: 1, responsiveCanvas: true,
        profileSettings: { globalOpacity: 1, globalButtonScalePercent: 100, edgePaddingDp: 8, buttonTextCase: 'first_letter', virtualMouseEnabled: false, snapControlsEnabled: true },
        controls
      }
    };
  }

  /**
   * Pintu konversi semua arah. target: 'zl2' | 'zl1' (= PojavLauncher / Zalith 1, formatnya sama) | 'droidbridge'.
   * Sumber ZL1 / DroidBridge dibaca ke ZL2 dulu (hub), lalu ditulis ke target.
   * opts: screenW/screenH/dpi (layar acuan), credit (default true -> nama diberi suffix "Convert by").
   * return: { target, via, output, warnings, stats, preview: {zl2, meta} } — preview dibaca ulang dari output asli.
   */
  function convertTo(data, target, userOpts) {
    const det = detect(data);
    if (!det.ok) throw new Error(det.reason);
    const tgt = target === 'pojav' ? 'zl1' : target;
    if (!TARGETS[tgt]) throw new Error('Target tidak dikenal: ' + target);
    if (det.format === tgt) throw new Error('File ini sudah berformat ' + TARGETS[tgt].label + ' — tidak perlu dikonversi ke format yang sama.');

    const o = Object.assign({}, DEFAULT_OPTIONS, userOpts || {});
    const useCredit = !userOpts || userOpts.credit !== false;
    const SW = num(o.screenW, 2400), SH = num(o.screenH, 1080);
    if (SW <= 0 || SH <= 0 || num(o.dpi) <= 0) throw new Error('Ukuran layar / dpi harus lebih dari 0.');
    const density = o.dpi / 160;

    const hub = det.format === 'zl2'
      ? { zl2: JSON.parse(JSON.stringify(data)), warnings: [], stats: null, meta: { screenW: SW, screenH: SH, dpi: o.dpi, density, scale: 100 } }
      : convert(data, Object.assign({}, userOpts, { hubExtras: tgt !== 'zl2' }));
    // peringatan khusus ZL2 (event yang belum terverifikasi) tidak relevan kalau targetnya bukan ZL2
    const warnings = hub.warnings.filter((m) => tgt === 'zl2' || !/^Event "/.test(m));
    const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };

    const zi = isObj(hub.zl2.info) ? hub.zl2.info : {};
    const textOfInfo = (t) => (t && t.default != null ? String(t.default) : (typeof t === 'string' ? t : ''));
    const baseName = cleanName(textOfInfo(zi.name), 60) || 'Converted layout';
    const credited = useCredit ? withCredit(baseName) : baseName;
    const info = { name: credited, base: baseName, author: textOfInfo(zi.author), desc: textOfInfo(zi.description), version: zi.versionName != null ? String(zi.versionName) : '1.0' };

    let output, stats;
    if (tgt === 'zl2') {
      output = hub.zl2;
      if (!isObj(output.info)) output.info = {};
      output.info.name = Object.assign({}, isObj(output.info.name) ? output.info.name : {}, { default: credited });
      stats = hub.stats || {};
    } else {
      const model = normalizeZL2(hub.zl2, SW, SH, density, warn);
      const w = tgt === 'zl1' ? writeZL1(model, { SW, SH, density }, info, warn) : writeDroidBridge(model, { SW, SH, density }, info, warn);
      output = w.out; stats = w.stats;
    }

    let preview = { zl2: hub.zl2, meta: hub.meta };
    if (tgt !== 'zl2') {
      try {
        const back = tgt === 'zl1'
          ? convertZL1(output, { screenW: SW, screenH: SH, dpi: o.dpi, hubExtras: true })
          : convertDroidBridge(output, { screenW: SW, screenH: SH, dpi: o.dpi, hubExtras: true });
        preview = { zl2: back.zl2, meta: back.meta };
      } catch (e) { warn('Pratinjau dari hasil akhir gagal dibuat ulang (' + e.message + '); ditampilkan dari data perantara.'); }
    }
    return { target: tgt, targetLabel: TARGETS[tgt].label, via: det.format, output, warnings, stats, preview, meta: preview.meta };
  }

  /** Teks file hasil. comment=true -> baris pertama "// Convert by: <link>" (BUKAN JSON baku; parser ketat menolaknya). */
  function serialize(obj, opts) {
    const body = JSON.stringify(obj, null, 2);
    return opts && opts.comment ? '// Convert by: ' + CREDIT.url + '\n' + body + '\n' : body;
  }

  /** JSON.parse yang memaafkan BOM dan komentar baris (//) atau blok di awal file (mis. hasil serialize di atas). */
  function parseLoose(text) {
    let s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    for (;;) {
      const t = s.replace(/^\s+/, '');
      if (t.startsWith('//')) { const nl = t.indexOf('\n'); s = nl < 0 ? '' : t.slice(nl + 1); continue; }
      if (t.startsWith('/*')) { const e = t.indexOf('*/'); if (e < 0) break; s = t.slice(e + 2); continue; }
      s = t; break;
    }
    return JSON.parse(s);
  }

  /* ------------------------------------------------------------------ */
  /*  Deteksi launcher                                                   */
  /* ------------------------------------------------------------------ */

  const MAX_ITEMS = 3000;
  const isObj = (d) => !!d && typeof d === 'object' && !Array.isArray(d);

  /**
   * Daftar format yang dikenali. Urutan penting: yang lebih spesifik taruh di atas.
   * `format` menentukan jalur pemrosesan: 'zl1' / 'droidbridge' (dikonversi dulu) atau 'zl2' (dipakai langsung).
   * Untuk launcher baru yang strukturnya mirip salah satunya, cukup tambah entri
   * lewat registerLauncher() / langsung di array ini.
   */
  const LAUNCHERS = [
    {
      id: 'zl2', label: 'Zalith Launcher 2', format: 'zl2',
      test: (d) => isObj(d) && isObj(d.info) && Array.isArray(d.layers)
    },
    {
      id: 'zl1', label: 'Zalith Launcher 1 / PojavLauncher', format: 'zl1',
      test: (d) => isObj(d) && Array.isArray(d.mControlDataList)
    },
    {
      id: 'droidbridge', label: 'DroidBridge Launcher', format: 'droidbridge',
      test: (d) => isDroidBridge(d)
    }
  ];
  /**
   * Launcher yang dikenal & siapa saja yang bisa memakai satu format APA ADANYA (tanpa konversi).
   *  - format ZL1  = format kontrol PojavLauncher, dipakai juga Zalith Launcher 1
   *  - format ZL2  = hanya Zalith Launcher 2
   *  - DroidBridge = hanya DroidBridge Launcher
   *  - other       = JSON dari launcher yang belum dikenali (boleh diunggah, tanpa pratinjau/konversi)
   */
  const LAUNCHER_META = {
    pojav: { id: 'pojav', label: 'PojavLauncher', short: 'PJ' },
    zl1: { id: 'zl1', label: 'Zalith Launcher 1', short: 'ZL1' },
    zl2: { id: 'zl2', label: 'Zalith Launcher 2', short: 'ZL2' },
    droidbridge: { id: 'droidbridge', label: 'DroidBridge Launcher', short: 'DB' },
    other: { id: 'other', label: 'Launcher lain', short: '?' }
  };
  const COMPAT = { zl1: ['pojav', 'zl1'], zl2: ['zl2'], droidbridge: ['droidbridge'], other: [] };
  const compatFor = (id) => (COMPAT[id] || []).slice();
  const labelOfLauncher = (id) => (LAUNCHER_META[id] ? LAUNCHER_META[id].label : String(id));

  /** 'global' = bisa dipakai beberapa launcher, 'launcher' = khusus satu launcher, 'unknown' = format belum dikenali. */
  function scopeOf(compat) {
    const c = Array.isArray(compat) ? compat.filter((x) => LAUNCHER_META[x] && x !== 'other') : [];
    const names = c.map(labelOfLauncher);
    if (c.length > 1) return { scope: 'global', text: 'Global · bisa dipakai di ' + names.join(', ') };
    if (c.length === 1) return { scope: 'launcher', text: 'Khusus ' + names[0] };
    return { scope: 'unknown', text: 'Launcher lain · format belum dikenali, tanpa pratinjau & konversi' };
  }

  function registerLauncher(def) {
    if (!def || !def.id || !def.label || typeof def.test !== 'function' || (def.format !== 'zl1' && def.format !== 'zl2' && def.format !== 'droidbridge')) {
      throw new Error('registerLauncher: butuh {id, label, format: "zl1"|"zl2"|"droidbridge", test(fn)}');
    }
    LAUNCHERS.unshift(def);
  }

  const otherDet = () => ({ ok: true, launcher: 'other', label: LAUNCHER_META.other.label, format: 'other', compat: [] });

  /** opts.loose = true: JSON object/array berisi apa pun lolos sebagai launcher 'other' (dipakai upload, bukan converter). */
  function detect(data, opts) {
    const loose = !!(opts && opts.loose);
    if (!isObj(data)) {
      if (loose && Array.isArray(data)) {
        return data.length ? otherDet() : { ok: false, launcher: 'unknown', label: 'Tidak dikenali', format: null, reason: 'File JSON kosong — tidak ada data untuk disimpan.' };
      }
      return { ok: false, launcher: 'unknown', label: 'Tidak dikenali', format: null, reason: 'Isi file harus berupa JSON object.' };
    }
    for (const L of LAUNCHERS) {
      let hit = false;
      try { hit = !!L.test(data); } catch (e) { hit = false; }
      if (!hit) continue;
      const count = L.format === 'zl1' ? (data.mControlDataList || []).length : (L.format === 'droidbridge' ? (data.controls || []).length : 0);
      if (count > MAX_ITEMS) {
        return { ok: false, launcher: L.id, label: L.label, format: L.format, reason: 'Jumlah tombol terlalu banyak (maks ' + MAX_ITEMS + ').' };
      }
      return { ok: true, launcher: L.id, label: L.label, format: L.format, compat: L.compat ? L.compat.slice() : compatFor(L.id) };
    }
    if (loose) {
      return Object.keys(data).length ? otherDet() : { ok: false, launcher: 'unknown', label: 'Tidak dikenali', format: null, reason: 'File JSON kosong — tidak ada data untuk disimpan.' };
    }
    return { ok: false, launcher: 'unknown', label: 'Tidak dikenali', format: null, reason: 'Format tidak dikenali. Yang didukung: ' + LAUNCHERS.map((l) => l.label).join(', ') + '.' };
  }

  /* ------------------------------------------------------------------ */
  /*  Metadata: nama, pembuat, ringkasan, deskripsi otomatis             */
  /* ------------------------------------------------------------------ */

  const PLACEHOLDER = /^(|-|--|\.|unknown|none|null|n\/a|anonymous|anonim|tanpa nama)$/i;
  const isPlaceholder = (v) => PLACEHOLDER.test(String(v == null ? '' : v).trim());

  function cleanName(v, max) {
    if (v == null) return '';
    if (typeof v === 'object') v = v.default;
    v = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
    return v.slice(0, max || 40).trim();
  }
  function infoOf(data) {
    if (isDroidBridge(data)) return { name: data.name, author: data.author };
    if (isObj(data.info)) return data.info;
    if (isObj(data.mControlInfoDataList)) return data.mControlInfoDataList;
    // launcher lain: coba field umum
    return isObj(data) ? { name: data.name || data.title, author: data.author || data.creator } : {};
  }
  function findAuthor(data) {
    const a = cleanName(infoOf(data).author, 40);
    return isPlaceholder(a) ? '' : a;
  }
  function findTitle(data, filename) {
    let t = cleanName(infoOf(data).name, 60);
    if (isPlaceholder(t)) t = cleanName(String(filename || '').replace(/\.json$/i, '').replace(/_+/g, ' '), 60);
    return t || 'Control tanpa nama';
  }

  /**
   * Versi dari isi file (dibaca di halaman detail, jadi file lama di database tidak perlu dimigrasi).
   *  name   = versi control buatan pembuatnya (ZL2: info.versionName, ZL1: mControlInfoDataList.version)
   *  format = versi format file (ZL2: editorVersion, ZL1/Pojav: version di level atas)
   */
  function findVersion(data) {
    if (!isObj(data)) return { name: '', format: null };
    const info = infoOf(data);
    let name = cleanName(info.versionName != null ? info.versionName : info.version, 20);
    if (isPlaceholder(name)) name = '';
    if (!name && typeof info.versionCode === 'number' && isFinite(info.versionCode)) name = String(info.versionCode);
    const f = isObj(data.info) ? data.editorVersion : data.version;
    return { name, format: typeof f === 'number' && isFinite(f) ? f : null };
  }

  function summarize(zl2) {
    const s = { layers: 0, buttons: 0, joysticks: 0, hiddenLayers: 0, styles: (zl2.styles || []).length, swipe: 0, toggle: 0, keys: [], events: [] };
    const keys = new Set(), evs = new Set();
    (zl2.layers || []).forEach((L) => {
      s.layers++;
      if (L.hide) s.hiddenLayers++;
      (L.normalButtons || []).forEach((b) => {
        s.buttons++;
        if (b.isSwipple) s.swipe++;
        if (b.isToggleable) s.toggle++;
        (b.clickEvents || []).forEach((e) => {
          if (!e) return;
          if (e.type === 'key') keys.add(String(e.key).replace(/^GLFW_KEY_/, ''));
          else if (e.type === 'launcher_event') evs.add(String(e.key));
        });
      });
      s.joysticks += (L.joystickButtons || []).length;
    });
    s.keys = Array.from(keys);
    s.events = Array.from(evs);
    return s;
  }

  const EVENT_WORDS = {
    GLFW_MOUSE_BUTTON_LEFT: 'klik kiri', GLFW_MOUSE_BUTTON_RIGHT: 'klik kanan', GLFW_MOUSE_BUTTON_MIDDLE: 'klik tengah',
    'launcher.event.scroll_up': 'scroll atas', 'launcher.event.scroll_down': 'scroll bawah', 'launcher.event.switch_ime': 'keyboard layar'
  };

  function describe(det, s, extra) {
    extra = extra || {};
    const out = [];
    out.push('Layout kontrol untuk ' + det.label + ' dengan ' + s.buttons + ' tombol' + (s.joysticks ? ' dan ' + s.joysticks + ' joystick' : '') +
      ', tersusun dalam ' + s.layers + ' layer' + (s.hiddenLayers ? ' (' + s.hiddenLayers + ' layer tersembunyi yang dibuka lewat tombol drawer)' : '') + '.');
    const K = new Set(s.keys), f = [];
    if (['W', 'A', 'S', 'D'].every((k) => K.has(k))) f.push('gerak (W A S D)');
    if (K.has('SPACE')) f.push('lompat');
    if (K.has('LEFT_SHIFT')) f.push('jongkok');
    if (K.has('LEFT_CONTROL')) f.push('lari');
    if (K.has('E')) f.push('inventori');
    if (K.has('Q')) f.push('buang item');
    if (K.has('T') || K.has('ENTER')) f.push('chat');
    if (K.has('ESCAPE')) f.push('jeda');
    if (['1', '2', '3', '4', '5', '6', '7', '8', '9'].filter((k) => K.has(k)).length >= 5) f.push('hotbar angka');
    if (s.keys.some((k) => /^F\d+$/.test(k))) f.push('tombol F');
    if (f.length) out.push('Mencakup ' + f.join(', ') + '.');
    const ev = s.events.map((e) => EVENT_WORDS[e]).filter(Boolean);
    if (ev.length) out.push('Aksi launcher: ' + ev.join(', ') + '.');
    if (s.swipe || s.toggle) out.push((s.swipe ? s.swipe + ' tombol bisa digeser' : '') + (s.swipe && s.toggle ? ' dan ' : '') + (s.toggle ? s.toggle + ' tombol bersifat toggle' : '') + '.');
    if (extra.noConvertHint) { /* converter sendiri yang menjelaskan hasilnya */ }
    else if (det.format !== 'zl2') {
      out.push('File ini berformat ' + (det.format === 'droidbridge' ? 'DroidBridge' : 'ZL1/Pojav') + ', jadi perlu dikonversi dulu ke ZL2 lewat Converter sebelum diimpor ke Zalith Launcher 2.' +
        (extra.dropped ? ' ' + extra.dropped + ' tombol tanpa padanan di ZL2 akan dilewati saat konversi.' : ''));
    } else {
      out.push('File sudah berformat ZL2 dan bisa langsung diimpor lewat pengelola layout kontrol.');
    }
    return out.join(' ');
  }

  /* ------------------------------------------------------------------ */
  /*  Tata letak untuk pratinjau & thumbnail                             */
  /* ------------------------------------------------------------------ */

  const layerKey = (L, i) => (L && L.uuid) || ('layer-' + i);

  function dimPx(sz, axis, scr) {
    const pct = sz[axis + 'Percentage'], ref = sz[axis + 'Reference'], dp = sz[axis + 'Dp'];
    if (typeof pct === 'number' && isFinite(pct) && (sz.type === 'percentage' || typeof dp !== 'number')) {
      return pct / 10000 * (ref === 'screen_width' ? scr.w : scr.h);
    }
    if (typeof dp === 'number' && isFinite(dp)) return dp * scr.density;
    return 0.08 * scr.h;
  }

  /** scr = {w,h,density}; layerOn = {[layerKey]: bool} atau null (-> semua layer yang tidak hide). */
  function layout(zl2, scr, mode, layerOn) {
    const styles = {};
    (zl2.styles || []).forEach((s) => { if (s && s.uuid) styles[s.uuid] = s; });
    const vis = (v) => !v || v === 'always' || v === mode;
    const out = [];
    (zl2.layers || []).forEach((L, i) => {
      const on = layerOn ? !!layerOn[layerKey(L, i)] : !L.hide;
      if (!on || !vis(L.visibilityType)) return;
      (L.normalButtons || []).forEach((b) => {
        if (!b || !vis(b.visibilityType)) return;
        const sz = b.buttonSize || {};
        const w = dimPx(sz, 'width', scr), h = dimPx(sz, 'height', scr), p = b.position || {};
        const st = styles[b.buttonStyle];
        out.push({
          kind: 'btn', w, h,
          x: num(p.x) / 10000 * Math.max(0, scr.w - w), y: num(p.y) / 10000 * Math.max(0, scr.h - h),
          text: b.text && b.text.default != null ? String(b.text.default) : '',
          style: st && st.lightStyle ? st.lightStyle : null,
          events: Array.isArray(b.clickEvents) ? b.clickEvents : []
        });
      });
      (L.joystickButtons || []).forEach((j) => {
        const size = typeof j.sizePercentage === 'number' ? j.sizePercentage / 10000 * scr.h : 0.2 * scr.h, p = j.position || {};
        out.push({ kind: 'joy', w: size, h: size, x: num(p.x) / 10000 * Math.max(0, scr.w - size), y: num(p.y) / 10000 * Math.max(0, scr.h - size) });
      });
    });
    return out;
  }

  /** Kotak mini (per-mil) untuk kartu daftar: [x, y, w, h, isJoystick]. */
  function thumbOf(zl2) {
    const scr = { w: PREVIEW_SCREEN.w, h: PREVIEW_SCREEN.h, density: PREVIEW_SCREEN.dpi / 160 };
    return layout(zl2, scr, 'in_game', null).slice(0, 120).map((it) => [
      Math.round(it.x / scr.w * 1000), Math.round(it.y / scr.h * 1000),
      Math.max(4, Math.round(it.w / scr.w * 1000)), Math.max(4, Math.round(it.h / scr.h * 1000)), it.kind === 'joy' ? 1 : 0
    ]);
  }

  /** ZL1 -> hasil konversi, ZL2 -> apa adanya; selalu {zl2, warnings, stats, meta} untuk layar pratinjau. */
  function toZL2(data, det) {
    det = det || detect(data);
    if (!det.ok) throw new Error(det.reason);
    if (det.format === 'zl2') {
      return { zl2: data, warnings: [], stats: null, meta: { screenW: PREVIEW_SCREEN.w, screenH: PREVIEW_SCREEN.h, dpi: PREVIEW_SCREEN.dpi, density: PREVIEW_SCREEN.dpi / 160, scale: 100 } };
    }
    return convert(data, { screenW: PREVIEW_SCREEN.w, screenH: PREVIEW_SCREEN.h, dpi: PREVIEW_SCREEN.dpi });
  }

  /** Satu pintu untuk server & form unggah: deteksi + metadata + ringkasan + deskripsi + thumbnail. */
  function analyze(data, opts) {
    opts = opts || {};
    const det = detect(data, { loose: true });
    if (!det.ok) throw new Error(det.reason);

    if (det.format === 'other') {
      const keys = (isObj(data) ? Object.keys(data) : []).map((k) => cleanName(k, 24)).filter(Boolean).slice(0, 8);
      return {
        detect: det, compat: det.compat, scope: scopeOf(det.compat),
        title: findTitle(data, opts.filename),
        author: findAuthor(data),
        stats: { buttons: 0, layers: 0, hiddenLayers: 0, joysticks: 0, styles: 0, swipe: 0, toggle: 0, keyCount: 0, keys: [], events: [], dropped: 0 },
        description: 'File JSON dari launcher lain — formatnya belum dikenali, jadi pratinjau dan konversi ke ZL2 tidak tersedia. File tetap bisa diunduh apa adanya dan dipakai di launcher asalnya.' +
          (keys.length ? ' Isi utama: ' + keys.join(', ') + '.' : ''),
        thumb: []
      };
    }

    const conv = toZL2(data, det);
    const s = summarize(conv.zl2);
    const dropped = conv.stats ? conv.stats.dropped : 0;
    return {
      detect: det, compat: det.compat, scope: scopeOf(det.compat),
      title: findTitle(data, opts.filename),
      author: findAuthor(data),
      stats: {
        buttons: s.buttons, layers: s.layers, hiddenLayers: s.hiddenLayers, joysticks: s.joysticks, styles: s.styles,
        swipe: s.swipe, toggle: s.toggle, keyCount: s.keys.length, keys: s.keys.slice(0, 30), events: s.events, dropped
      },
      description: describe(det, s, { dropped }),
      thumb: thumbOf(conv.zl2)
    };
  }

  return {
    convert, convertZL1, convertDroidBridge, isDroidBridge, evalExpr, glfwName,
    convertTo, serialize, parseLoose, withCredit, TARGETS, TARGET_ORDER, CREDIT,
    LAUNCHER_META, compatFor, scopeOf, labelOfLauncher, DEFAULT_SPECIAL, SPECIAL_LABELS, DEFAULT_OPTIONS, SCREEN_PRESETS, PREVIEW_SCREEN,
    LAUNCHERS, registerLauncher, detect, analyze, toZL2, layout, layerKey, thumbOf, summarize, describe,
    cleanName, isPlaceholder, findAuthor, findTitle, findVersion
  };
});
